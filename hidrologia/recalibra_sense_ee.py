#!/usr/bin/env python3
"""
Torna a calibrar l'aigua a la neu i en refà les temporades ja calculades, sense Earth Engine.

La calibració és la de swe_alta.py. Només canvia d'on surt ERA5: de l'arxiu obert d'Open-Meteo a AWS (precipitació
d'ERA5, que és la que força ERA5-Land, i gruix d'ERA5-Land), interpolat a cada estació.

Les temporades no necessiten tornar a mirar cap imatge: on hi ha neu no canvia, només quin gruix s'hi posa. De cada zona
i franja se'n desa el gruix mitjà amb neu (gruix_cm) i la referència del dia (ref_cm). Com que el factor de cota és
h = h_baix + (1 − h_baix)·t, amb t entre 0 i 1 segons la cota, del gruix desat en surt la t mitjana de la neu i, amb
l'h_baix nou, el gruix mitjà nou (exacte). La referència només canvia abans del 15-11-2021, quan el gruix de la XEMA es
llegia deu vegades massa gran (gruix_cm). La densitat s'aplica al gruix mitjà i no a cada píxel: per
això les zones s'ajusten perquè sumin el que donen les franges de 200 m, on el gruix gairebé no varia.

Ús (cal: pip install omfiles s3fs):
  python hidrologia/recalibra_sense_ee.py            # calibra, refà les temporades i el resum
  python hidrologia/recalibra_sense_ee.py --prova    # no desa res; ensenya els màxims d'abans i d'ara
"""
import argparse
import datetime as dt
import glob
import json
import math
import os
import sys
import types
from concurrent.futures import ThreadPoolExecutor

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ARREL, 'hidrologia'))
import swe_alta as sa  # noqa: E402

CUBELL = 'openmeteo/data/'
HORES_TROS = 504                # hores de cada fitxer chunk_N.om (N = hores des de 1970 / 504)
MAX_AJUST = 0.03                # si les zones i les franges difereixen més que això, alguna cosa no quadra


def hora(any_):
    return int(dt.datetime(any_, 1, 1, tzinfo=dt.timezone.utc).timestamp() // 3600)


def dia_de(h):
    return dt.datetime.fromtimestamp(h * 3600, dt.timezone.utc).date().isoformat()


def era5_estacions(est, conjunt, variable, pas, des_de):
    """{codi: {hora des de 1970: valor}}, bilineal a cada estació, des de l'any `des_de`."""
    import numpy as np
    import omfiles
    import s3fs
    fs = s3fs.S3FileSystem(anon=True, client_kwargs={'region_name': 'us-west-2'})
    dins = '%s%s/%s' % (CUBELL, conjunt, variable)
    noms = [x.rsplit('/', 1)[1] for x in fs.ls(dins)]
    anys = [int(n[5:9]) for n in noms if n.startswith('year')]
    tria = [n for n in noms if n.startswith('year') and int(n[5:9]) >= des_de]
    tria += [n for n in noms if n.startswith('chunk') and (int(n[6:-3]) + 1) * HORES_TROS > hora(max(anys) + 1)]
    fila = {k: (v['lat'] + 90) / pas for k, v in est.items()}
    col = {k: (v['lon'] + 180) / pas for k, v in est.items()}
    y0, y1 = int(min(fila.values())), int(max(fila.values())) + 2
    x0, x1 = int(min(col.values())), int(max(col.values())) + 2

    def baixa(nom):
        for intent in range(4):
            try:
                f = omfiles.OmFileReader.from_fsspec(fs, dins + '/' + nom)
                return (hora(int(nom[5:9])) if nom[0] == 'y' else int(nom[6:-3]) * HORES_TROS), np.asarray(f[y0:y1, x0:x1, :])
            except OSError:
                if intent == 3:
                    raise
    sortida = {k: {} for k in est}
    with ThreadPoolExecutor(8) as ex:
        for h0, a in ex.map(baixa, tria):
            for k in est:
                fy, fx = fila[k] - y0, col[k] - x0
                i, j = int(fy), int(fx)
                u, w = fy - i, fx - j
                pes = np.array([[(1 - u) * (1 - w), (1 - u) * w], [u * (1 - w), u * w]])[:, :, None]
                c = a[i:i + 2, j:j + 2]
                val = ~np.isnan(c)
                s = np.where(val, c, 0) * pes
                den = (val * pes).sum((0, 1))
                for q, (n, d) in enumerate(zip(s.sum((0, 1)), den)):
                    if d > 0:
                        sortida[k][h0 + q] = float(n / d)
    return sortida


def gruix_xema(codis, dates):
    """Com swe_alta.gruix_xema, amb quatre trossos alhora (tot seguit són uns deu minuts de consultes)."""
    anys = range(int(min(dates)[:4]), int(max(dates)[:4]) + 1)
    trossos = [[max(min(dates), '%d-01-01' % a), min(max(dates), '%d-12-31' % a)] for a in anys]
    sortida = {}
    with ThreadPoolExecutor(4) as ex:
        for q in ex.map(lambda t: gruix_original(codis, t), trossos):
            for d, v in q.items():
                sortida.setdefault(d, {}).update(v)
    return sortida


gruix_original = sa.gruix_xema


def lectures_antigues(est):
    """{data: {codi: cm}} de les estacions d'alta muntanya fins al canvi d'unitat, amb el filtre de salts."""
    fi = dt.date.fromisoformat(sa.CALIBRA_DES_DE) - dt.timedelta(days=1)
    q = gruix_xema(list(est), ['2016-10-01', fi.isoformat()])
    return sa.filtra_per_dia(q, nevada_era5(est, dt.date.fromisoformat(min(q)) - dt.timedelta(days=sa.REINICI), fi))


def nevada_era5(est, ini, fi):
    """Com swe_alta.nevada_era5: mm de precipitació per dia (cada hora és l'acumulat de l'hora anterior)."""
    sortida = {}
    for k, s in era5_estacions(est, 'copernicus_era5', 'precipitation', 0.25, ini.year).items():
        q = sortida.setdefault(k, {})
        for h, x in s.items():
            q[dia_de(h - 1)] = q.get(dia_de(h - 1), 0.0) + x
    return sortida


def mostreja_era5(est, files):
    """Com swe_alta.mostreja_era5: gruix mitjà del dia d'ERA5-Land (cm)."""
    des_de = int(min(f['data'] for f in files)[:4])
    per_dia = {}
    for k, s in era5_estacions(est, 'copernicus_era5_land', 'snow_depth', 0.1, des_de).items():
        for h, x in s.items():
            per_dia.setdefault((k, dia_de(h)), []).append(100 * x)
    return {(f['codi'], f['data']): (sum(v) / len(v) if (v := per_dia.get((f['codi'], f['data']))) else None) for f in files}


def densitat(gruix, data):
    s = sa.STURM
    return max(sa.RHO_MIN, (s['rho_max'] - s['rho_0']) *
               (1 - math.exp(-s['k1'] * gruix - s['k2'] * sa.doy_sturm(data))) + s['rho_0'])


def refa(x, ref0, ref1, h0, h1, data):
    """Una zona o franja amb la referència i el factor de cota nous."""
    if not x or not x.get('gruix_cm') or x.get('hm3') is None:
        return x
    t = min(1.0, max(0.0, (x['gruix_cm'] / ref0 - h0) / (1 - h0)))
    g = ref1 * (h1 + (1 - h1) * t)
    k = g * densitat(g, data) / (x['gruix_cm'] * densitat(x['gruix_cm'], data))
    return dict(x, gruix_cm=g, hm3=x['hm3'] * k, swe_mm=x['swe_mm'] * k)


def factor_desat(t):
    """h_baix amb què es va calcular una temporada: gruix / referència de la franja de 1.000-1.200 m del dia amb més gruix.
    Les temporades de 2016 a 2020 (només surten a les dades per descarregar) són d'una calibració anterior."""
    q = [(v['ref_cm'], v['franges']['1000']['gruix_cm']) for v in t['dies'].values()
         if (v.get('franges') or {}).get('1000') and v['franges']['1000'].get('gruix_cm')]
    return max(q)[1] / max(q)[0] if q else None


def arrodoneix(x):
    return x and dict(x, gruix_cm=sa.r(x['gruix_cm']), hm3=sa.r(x['hm3'], 2), swe_mm=sa.r(x['swe_mm']))


def refa_dia(v, data, ref1, n1, h0, h1):
    """El dia sencer. Retorna (dia nou, diferència relativa entre zones i franges abans d'ajustar-les)."""
    if v.get('buit') or 'zones' not in v:
        return v, 0.0
    base = {'ref_cm': sa.r(ref1), 'n_ref': n1}
    if ref1 < 1:
        return dict(base, buit=True), 0.0
    a = (v['ref_cm'], ref1, h0, h1, data)
    franges = {k: refa(x, *a) for k, x in v['franges'].items()}
    zones = {k: refa(x, *a) for k, x in v['zones'].items()}
    tot = sum(x['hm3'] for x in franges.values() if x)
    suma = sum(x['hm3'] for k, x in zones.items() if x and k != sa.ZONA_TOTA)
    k = tot / suma if suma else 1.0
    zones = {z: x and dict(x, hm3=x['hm3'] * k, swe_mm=x['swe_mm'] * k) for z, x in zones.items()}
    t = zones[sa.ZONA_TOTA]
    zones[sa.ZONA_TOTA] = dict(t, hm3=tot, swe_mm=1000 * tot / t['km2'])
    return dict(v, **base, zones={z: arrodoneix(x) for z, x in zones.items()},
                franges={z: arrodoneix(x) for z, x in franges.items()}), (abs(k - 1) if tot > 1 else 0.0)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--prova', action='store_true')
    a = ap.parse_args()
    # calibra() importa inicia_ee d'actualitza_neu, que carrega Earth Engine: aquí no en cal
    sys.modules['actualitza_neu'] = types.SimpleNamespace(inicia_ee=lambda: None)
    sa.nevada_era5, sa.mostreja_era5 = nevada_era5, mostreja_era5
    vell = sa.llegeix(sa.F_CALIB, {})
    desti = sa.F_CALIB
    if a.prova:
        sa.F_CALIB = os.devnull
    calib = sa.calibra(forca=True)
    sa.F_CALIB = desti
    alt = {k: v['alt'] for k, v in calib['estacions'].items()}
    lectures = lectures_antigues({k: v for k, v in calib['estacions'].items() if v['alt'] >= sa.ALT_REF})
    h1 = calib['model']['h_baix']
    for f in sorted(glob.glob(os.path.join(sa.DIR, 'temporada_*.json'))):
        t = sa.llegeix(f, {})
        h0 = factor_desat(t)
        if t.get('versio') != vell['versio'] or h0 is None:
            continue
        nous, difs = {}, []
        for d, v in t['dies'].items():
            ref, n = v['ref_cm'], v['n_ref']
            if d < sa.CALIBRA_DES_DE:
                ref, n = sa.referencia(lectures.get(d, {}), alt)
                if ref is None:                 # amb les unitats bones no hi ha prou estacions: el dia no es pot refer
                    continue
            nous[d], dif = refa_dia(v, d, ref, n, h0, h1)
            difs.append(dif)
        if max(difs) > MAX_AJUST:
            sys.exit('%s: les zones i les franges difereixen un %.1f %%' % (f, 100 * max(difs)))

        def maxim(dies):
            q = [(x['zones'][sa.ZONA_TOTA]['hm3'], d) for d, x in dies.items()
                 if 'zones' in x and x['zones'][sa.ZONA_TOTA]['vist'] >= sa.MIN_VIST]
            return max(q) if q else (0, '-')
        print('%d-%d: màxim %.0f hm³ (%s) -> %.0f hm³ (%s) · ajust zones/franges ≤ %.1f %%'
              % ((t['temporada'], t['temporada'] + 1) + maxim(t['dies']) + maxim(nous) + (100 * max(difs),)))
        if not a.prova:
            sa.desa(f, dict(t, versio=sa.VERSIO, model=calib['generat'], dies=nous,
                            recalibrat=dt.date.today().isoformat()))
    if not a.prova:
        sa.resum()


if __name__ == '__main__':
    main()
