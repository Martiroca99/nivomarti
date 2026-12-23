#!/usr/bin/env python3
"""Calibra i valida el mapa «Gruix de neu estimat» de la portada (gruix.js). No fa servir Earth Engine.

  python qualitat/gruix/calibra_gruix.py CARPETA_CAU      (numpy, pandas, scipy i Pillow; uns 5 min el primer cop)

CARPETA_CAU: on es desen les lectures baixades (uns 40 MB), fora del repositori.
Escriu dades/gruix_model.json (el que llegeix gruix.js) i qualitat/gruix/proves.json (casos per comprovar que gruix.js
dona el mateix que aquest fitxer: .github/scripts/prova_gruix.js).

DADES   Gruix de les estacions XEMA (Meteocat, variable 38) i del Servei Meteorològic Nacional d'Andorra, de 1.000 m o més,
        des del 15-11-2021 (abans la XEMA és en mil·límetres i les lectures altes no són fiables). Un valor per dia: la mediana
        de les 8 a les 14 h UTC, sense valors impossibles ni salts respecte de la mediana de 7 dies.
MODEL   arrel(gruix) = a + b · min(z', cap) + S(x, y)     krigatge amb deriva externa, cada vegada de nou
        z' = altitud + desnivell/2 als vessants nord i - desnivell/2 als sud. «desnivell» és la diferència mediana de cota
        de neu entre cara sud i cara nord que veu Sentinel-2 (dades/perfils.json): les estacions soles no la poden donar.
        S té covariància exp(-distància / abast) i un soroll propi de cada estació (pepita).
VENT    Queden fora de l'ajust les estacions que, calculades a partir de les veïnes, tenen de mitjana menys de la meitat
        del gruix que els tocaria: són carenes on el vent s'emporta la neu i no representen el voltant.
PROVA   Cada estació es calcula sense fer servir les seves dades (LOSO) i es compara amb el que va mesurar. També les excloses.
"""
import datetime as dt
import json
import os
import sys
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import pandas as pd
from PIL import Image
from scipy.ndimage import gaussian_filter

ARREL = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ARREL, 'scripts'))
import estacions_andorra as andorra  # noqa: E402

SOCRATA = 'https://analisi.transparenciacatalunya.cat/resource/'
INICI = dt.date(2021, 11, 15)
Z_MIN, LAT_MIN = 1000, 42.0
CAP, ABAST_KM, PEPITA = 2100, 60, 0.5
MESOS = (12, 1, 2, 3, 4)
CLASSES = [0, 3, 10, 25, 50, 75, 100, 150, 400]


def socrata(taula, **p):
    u = SOCRATA + taula + '.json?' + urllib.parse.urlencode({'$' + k: v for k, v in p.items()})
    with urllib.request.urlopen(u, timeout=300) as r:
        return json.load(r)


def baixa(cau):
    """Lectures en brut: {codi: [(temps, cm)]} i {codi: (nom, z, lat, lon)}."""
    fitxer = os.path.join(cau, 'lectures.json')
    if os.path.exists(fitxer):
        return json.load(open(fitxer, encoding='utf-8'))
    avui, est, lect = dt.date.today(), {}, {}
    for e in socrata('yqwd-vj5e', select='codi_estacio,nom_estacio,altitud,latitud,longitud', limit=1000):
        z, la, lo = float(e['altitud']), float(e['latitud']), float(e['longitud'])
        if z >= Z_MIN and la >= LAT_MIN:
            est[e['codi_estacio']] = (e['nom_estacio'], z, la, lo)
    talls = pd.date_range(INICI, avui + dt.timedelta(1), periods=2 + (avui - INICI).days // 120).date
    for a, b in zip(talls, talls[1:]):
        for r in socrata('nzvn-apee', select='codi_estacio,data_lectura,valor_lectura', limit=500000,
                         where=f"codi_variable='38' AND data_lectura>='{a}' AND data_lectura<'{b}' AND date_extract_hh(data_lectura) in (9,11,13)"):
            if r['codi_estacio'] in est:
                lect.setdefault(r['codi_estacio'], []).append((r['data_lectura'][:16], float(r['valor_lectura'])))

    def mes(j):
        c, a = j
        b = min((a + dt.timedelta(32)).replace(day=1) - dt.timedelta(1), avui)
        for intent in range(3):
            try:
                return c, andorra.llegeix_hores(andorra.baixa('/climatologia/list2', [
                    ('estacio', c), ('dia_desde', a.day), ('mes_desde', a.month), ('any_desde', a.year), ('mesura', 1),
                    ('dia_hasta', b.day), ('mes_hasta', b.month), ('any_hasta', b.year), ('dades', 'gruix_neu'), ('dades', 'temp')]))
            except OSError:
                time.sleep(5)
        raise SystemExit('meteo.ad no respon')
    feines = [(c, m.date()) for c in andorra.ESTACIONS for m in pd.date_range(INICI.replace(day=1), avui, freq='MS') if m.month in (11, 12, 1, 2, 3, 4, 5)]
    with ThreadPoolExecutor(3) as ex:
        for c, files in ex.map(mes, feines):
            est[c] = andorra.ESTACIONS[c]
            lect.setdefault(c, []).extend((dt.datetime.fromtimestamp(f['t'], dt.timezone.utc).strftime('%Y-%m-%dT%H:%M'), f['g']) for f in files)
    d = {'estacions': est, 'lectures': lect}
    json.dump(d, open(fitxer, 'w', encoding='utf-8'))
    return d


def diari(d):
    series = {}
    for c, l in d['lectures'].items():
        s = pd.DataFrame(l, columns=['t', 'g']).drop_duplicates('t')
        s['t'] = pd.to_datetime(s.t)
        s = s[s.t >= pd.Timestamp(INICI)].sort_values('t')
        if c in andorra.ESTACIONS:   # meteo.ad escriu 0 quan falta la lectura
            s = s[~((s.g == 0) & (s.g.rolling(7, center=True, min_periods=1).median() >= 3))]
        s = s[(s.g >= 0) & (s.g <= 400) & s.t.dt.hour.between(8, 14)]
        if len(s):
            series[c] = s.groupby(s.t.dt.normalize()).g.median()
    p = pd.DataFrame(series)
    p = p.reindex(pd.date_range(p.index[0], p.index[-1]))
    med = p.rolling(7, center=True, min_periods=3).median()
    p = p.mask((p - med).abs() > np.maximum(35, 0.5 * med))
    return p[[c for c in p if p[c].notna().sum() > 30]]


def vessant(est):
    """1 nord, -1 sud, 0 resta o pla: la mateixa regla que scripts/simulador_cota.py (relleu suavitzat, 5° o més)."""
    ix = json.load(open(os.path.join(ARREL, 'dades/relleu/index.json'), encoding='utf-8'))
    D = np.zeros((ix['alt'], ix['ample']), np.float32)
    for k in ix['peces']:
        a, b = map(int, k.split('_'))
        im = np.asarray(Image.open(os.path.join(ARREL, f'dades/relleu/r_{k}.webp')).convert('RGB')).astype(np.float32)
        q = D[a * 512:(a + 1) * 512, b * 512:(b + 1) * 512]
        q[:] = (im[..., 0] * 256 + im[..., 1])[:q.shape[0], :q.shape[1]]
    out = {}
    for c, (_, z, la, lo) in est.items():
        i, j = int((ix['nord'] - la) / ix['pas_lat']), int((lo - ix['oest']) / ix['pas_lon'])
        t = D[max(0, i - 15):i + 16, max(0, j - 15):j + 16]
        out[c] = 0
        if t.shape != (31, 31) or (t <= 0).any():
            continue
        gy, gx = np.gradient(gaussian_filter(t, 3))
        e, n = gx[15, 15] / (ix['pas_lon'] * 111320 * np.cos(np.radians(la))), -gy[15, 15] / (ix['pas_lat'] * 111320)
        az = (np.degrees(np.arctan2(-e, -n)) + 360) % 360
        if np.degrees(np.arctan(np.hypot(e, n))) >= 5:
            out[c] = 1 if az >= 315 or az < 45 else -1 if 135 <= az < 225 else 0
    return out


def desnivell_vessants():
    """Diferència de cota de neu (50 % nevat) sud - nord de cada imatge, sobre tot l'àmbit."""
    P = json.load(open(os.path.join(ARREL, 'dades/perfils.json'), encoding='utf-8'))
    alt = [int(f.split('-')[0]) + 50 for f in P['franges']]

    def cota(v):
        for i in range(1, len(v)):
            if v[i] is not None and v[i - 1] is not None and v[i - 1] < 50 <= v[i]:
                return alt[i - 1] + (50 - v[i - 1]) / (v[i] - v[i - 1]) * 100
    dif = []
    for z in P['dies'].values():
        v = z["Tota l'àrea"]
        n, s = cota(v[P['ordre'].index('N')]), cota(v[P['ordre'].index('S')])
        if n and s:
            dif.append(s - n)
    return round(float(np.median(dif))), len(dif)


class Model:
    def __init__(self, est, codis, ves, desnivell, cap=CAP, abast=ABAST_KM, pepita=PEPITA, signe=1):
        z = np.array([est[c][1] for c in codis], float)
        self.codis, self.z, self.pepita = codis, z, pepita
        zef = z + signe * desnivell / 2 * np.array([ves[c] for c in codis])
        self.F = np.c_[np.ones(len(z)), np.minimum(zef, cap) / 1000]
        x = np.array([[est[c][3] * 111.32 * np.cos(np.radians(42.5)), est[c][2] * 111.32] for c in codis])
        self.C = np.exp(-np.hypot(*(x[:, None] - x[None]).transpose(2, 0, 1)) / abast)

    def sense(self, g, t, fora):
        """Gruix a l'estació t a partir de les altres."""
        o = np.array([i for i in range(len(g)) if i != t and np.isfinite(g[i]) and i not in fora])
        if len(o) < 12:
            return np.nan
        A, f, y = np.linalg.inv(self.C[np.ix_(o, o)] + self.pepita * np.eye(len(o))), self.F[o], np.sqrt(g[o])
        b = np.linalg.solve(f.T @ A @ f, f.T @ A @ y)
        return max(self.F[t] @ b + self.C[t, o] @ A @ (y - f @ b), 0) ** 2

    def loso(self, p, fora=()):
        fora = {self.codis.index(c) for c in fora}
        return pd.DataFrame([(d, self.codis[t], g[t], self.sense(g, t, fora)) for d, g in zip(p.index, p.values)
                             for t in range(len(g)) if np.isfinite(g[t])], columns=['d', 'c', 'obs', 'est']).dropna()


def notes(r):
    e = r.est - r.obs
    return {'n': len(r), 'obs': round(r.obs.mean(), 1), 'biaix': round(e.mean(), 1), 'mae': round(e.abs().mean(), 1), 'medae': round(e.abs().median(), 1),
            'r': round(float(np.corrcoef(r.est, r.obs)[0, 1]), 2), 'nse': round(float(1 - (e ** 2).sum() / ((r.obs - r.obs.mean()) ** 2).sum()), 2)}


def ventades(r):
    m = r.groupby('c')[['obs', 'est']].mean()
    m = m[m.est >= 10]
    return sorted(m.index[m.obs < 0.5 * m.est])


def satellit(mo, p, fora):
    """On la imatge no veu neu: 0 aquell dia i, després, només el que han guanyat les altres estacions des d'aleshores."""
    q = pd.read_csv(os.path.join(ARREL, 'dades/validacio_parelles.csv'))
    q = q[(q.sensor == 'Sentinel-2') & (q.satel_lit_clar == 1) & (q.satel_lit_neu == 0) & (q.altitud_m >= 1400) & q.codi_estacio.isin(mo.codis)]
    out, fora = {}, {mo.codis.index(c) for c in fora}
    for k in (0, 5, 10):
        x = []
        for c, d in zip(q.codi_estacio, pd.to_datetime(q.data)):
            d1, t = d + pd.Timedelta(days=k), mo.codis.index(c)
            if d in p.index and d1 in p.index and np.isfinite(p.loc[d1].values[t]):
                g0, g1 = p.loc[d].values, p.loc[d1].values
                x.append((g1[t], mo.sense(g1, t, fora), mo.sense(np.maximum(0, g1 - g0), t, fora) if k else 0))
        x = pd.DataFrame(x, columns=['obs', 'sense', 'amb']).dropna()
        out[k] = {'n': len(x), 'mae_sense_imatge': round((x.sense - x.obs).abs().mean(), 1), 'mae_amb_imatge': round((x.amb - x.obs).abs().mean(), 1)}
    return out


def main(cau):
    os.makedirs(cau, exist_ok=True)
    d = baixa(cau)
    p = diari(d)
    est = {c: tuple(d['estacions'][c]) for c in p}
    ves, (desn, n_img) = vessant(est), desnivell_vessants()
    codis = list(p)
    hiv = p[p.index.month.isin(MESOS)].iloc[::4]
    mo = Model(est, codis, ves, desn)
    tot = mo.loso(hiv)
    fora = ventades(tot)
    talls = {'fins al 2024': ventades(tot[tot.d < '2024-08']), 'des del 2024': ventades(tot[tot.d >= '2024-08'])}
    print('fora de l\'ajust pel vent:', [(c, est[c][0]) for c in fora], '· per meitats:', talls)
    r = mo.loso(hiv, fora)
    alt = lambda x: x[x.c.map(lambda c: est[c][1] >= 1400)]
    print('desnivell sud - nord', desn, 'm de', n_img, 'imatges · estacions', len(codis))
    proves = {'final': notes(alt(r)), 'totes les estacions': notes(alt(tot)),
              'sense orientació': notes(alt(Model(est, codis, ves, 0).loso(hiv, fora))),
              'orientació al revés': notes(alt(Model(est, codis, ves, desn, signe=-1).loso(hiv, fora))),
              'sense Andorra': notes(alt(mo.loso(hiv, set(fora) | {c for c in codis if c in andorra.ESTACIONS}))),
              'altitud fins a 2.500 m': notes(alt(Model(est, codis, ves, desn, cap=2500).loso(hiv, fora)))}
    m = hiv[[c for c in codis if est[c][1] >= 1400]]
    fila = m.sum(axis=1).values[:, None] - m.fillna(0).values
    simple = pd.DataFrame({'obs': m.values.ravel(), 'est': (fila / (m.notna().sum(axis=1).values[:, None] - 1)).ravel()}).dropna()
    proves['mitjana de les altres'] = notes(simple)
    for k, v in proves.items():
        print(f'{k:26s}', v)
    a = alt(r)
    marges = []
    for i, (lo, hi) in enumerate(zip(CLASSES, CLASSES[1:])):
        x = a[(a.est >= lo) & (a.est < hi)]
        marges.append({'de': lo, 'a': hi, 'n': len(x), 'est': round(x.est.mean()), 'obs': round(x.obs.mean()), 'p10': round(x.obs.quantile(.1)), 'p90': round(x.obs.quantile(.9))})
        print(marges[-1])
    sat = satellit(mo, p, fora)
    print(sat)
    json.dump({'versio': 1, 'calibrat': dt.date.today().isoformat(), 'des_de': INICI.isoformat(), 'cap_m': CAP, 'abast_km': ABAST_KM, 'pepita': PEPITA,
               'desnivell_m': desn, 'z_min': Z_MIN, 'min_estacions': 12, 'vessant': {c: v for c, v in ves.items() if v}, 'vent': fora,
               'marges': marges, 'proves': proves, 'satellit': sat},
              open(os.path.join(ARREL, 'dades/gruix_model.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    casos = []
    for dia in ('2022-02-10', '2024-03-15', '2025-04-10'):
        g = p.loc[dia].values
        casos.append({'dia': dia, 'estacions': [{'codi': c, 'alt': est[c][1], 'lat': est[c][2], 'lon': est[c][3], 'gruix': float(g[i])} for i, c in enumerate(codis) if np.isfinite(g[i])],
                      'esperat': {c: round(float(mo.sense(g, i, {codis.index(x) for x in fora})), 2) for i, c in enumerate(codis) if np.isfinite(g[i])}})
    json.dump(casos, open(os.path.join(ARREL, 'qualitat/gruix/proves.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))


if __name__ == '__main__':
    main(sys.argv[1])
