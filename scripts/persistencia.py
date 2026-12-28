#!/usr/bin/env python3
"""
Quants dies seguits dura la neu, per zona, altitud i orientació: dades/persistencia.json
(A la muntanya > «Quan es fondrà la neu?», fusio.js).

No fa servir Earth Engine: només els mapes setmanals del timelapse (els mateixos de scripts/neu_punt.py), el relleu de
30 m (dades/relleu/) i el bosc dens (dades/bosc/). Tarda menys d'un minut.

Ús: python scripts/persistencia.py            (no fa res si els mapes setmanals no han canviat)
    python scripts/persistencia.py --forca

MÈTODE
  1. Cada mapa setmanal (diumenge, de novembre a maig) és l'última observació clara de cada píxel dels 14 dies anteriors.
     Graella de 2000 x 1146 px (~72 m). Només temporades completes.
  2. Per a cada píxel i temporada, la TIRADA MÉS LLARGA de setmanes seguides amb neu. Un forat de núvol de 2 setmanes o
     menys entre dues setmanes amb neu compta com a neu; si és més llarg, talla la tirada (la mateixa regla que
     neu_punt.py). Una sola setmana vista sense neu entre dues amb neu tampoc no la talla: a les estacions XEMA, en 29 de
     56 casos (52 %) hi havia >= 5 cm de neu i era un error de detecció; amb 2 setmanes seguides o més sense neu, en
     canvi, l'estació confirma que se n'havia anat en la majoria de casos (47 de 63), i la tirada s'acaba. Dies = setmanes x 7.
     La temporada compta si el píxel es veu en >= 60 % dels mapes.
  3. Cada píxel va a una franja de 200 m i a una orientació (N, E, S, O; quadrants de 90°) segons el relleu Copernicus
     GLO-30 al centre del píxel. El terreny pla (< 4°) només compta a «total».
  4. S'exclou el bosc dens (recobriment >= 60 %, dades/bosc/): sota els arbres el satèl·lit perd neu i les tirades hi
     surten tallades. «amb_bosc» desa la mediana incloent-l'hi, per poder-ho comparar.
  5. Valor d'una temporada = mediana dels píxels, en setmanes senceres (la meitat del terreny arriba a aquests dies).
     Típic = mediana de les temporades; mínim i màxim = la temporada més curta i la més llarga. Calen >= 1 km² i >= 5 temporades.
     «obert» = nombre de temporades en què la tirada de la mediana arriba a l'últim mapa (finals de maig): llavors la neu
     hi dura més del que es pot mesurar i el valor és un mínim. Al web, «o més» si passa en la meitat o més.
  6. Validació: a cada estació XEMA, la tirada més llarga al píxel i la tirada més llarga amb >= 5 cm de gruix els dies
     dels mateixos mapes, amb la mateixa regla.

LIMITACIONS: resolució setmanal (± 1-2 setmanes); un sol dia sense neu entre dos mapes no es veu; no hi ha mapes abans de
la primera setmana de novembre ni després de finals de maig; 9 temporades no són una climatologia.
"""
import argparse
import csv
import datetime as dt
import hashlib
import json
import os
import sys

import numpy as np
from PIL import Image

import neu_punt as np_

ARREL = np_.ARREL
F_SORTIDA = os.path.join(ARREL, 'dades', 'persistencia.json')
VERSIO = 1
PAS = 200
ALT_MIN, ALT_MAX = 1000, 3000      # l'última franja és «3000 m o més» si hi ha prou terreny
PLA = 4                            # graus: per sota, sense orientació
KM2_MIN = 1.0
ORIENT = ['total', 'N', 'E', 'S', 'O']


def relleu(limits, mida):
    """Altitud (m, NaN fora) i quadrant (0 N, 1 E, 2 S, 3 O, -1 pla) al centre de cada píxel de la graella."""
    d = os.path.join(ARREL, 'dades', 'relleu')
    ix = np_.llegeix(os.path.join(d, 'index.json'))
    P = ix['peca']
    z = np.full((ix['alt'], ix['ample']), np.nan, dtype=np.float32)
    for k in ix['peces']:
        f, c = (int(x) for x in k.split('_'))
        a = np.asarray(Image.open(os.path.join(d, 'r_%s.webp' % k)).convert('RGB')).astype(np.float32)
        v = a[..., 0] * 256 + a[..., 1]
        v[v <= 0] = np.nan
        t = z[f * P:f * P + v.shape[0], c * P:c * P + v.shape[1]]
        t[:] = v[:t.shape[0], :t.shape[1]]
    W, H = mida
    (s, w), (n, e) = limits
    yn, ys = np_.merc_y(n), np_.merc_y(s)
    lat = np.array([np_.lat_de_y(yn - (yn - ys) * (j + 0.5) / H) for j in range(H)])
    lon = w + (e - w) * (np.arange(W) + 0.5) / W
    Y = np.clip(((ix['nord'] - lat) / ix['pas_lat']).astype(int), 1, ix['alt'] - 2)[:, None]
    X = np.clip(((lon - ix['oest']) / ix['pas_lon']).astype(int), 1, ix['ample'] - 2)[None, :]

    def q(dy, dx):
        return z[Y + dy, X + dx]
    # Horn (1981), com punt.js
    ddx = ix['pas_lon'] * 111320 * np.cos(np.radians(lat))[:, None]
    ddy = ix['pas_lat'] * 110574
    gx = ((q(-1, 1) + 2 * q(0, 1) + q(1, 1)) - (q(-1, -1) + 2 * q(0, -1) + q(1, -1))) / (8 * ddx)
    gn = ((q(-1, -1) + 2 * q(-1, 0) + q(-1, 1)) - (q(1, -1) + 2 * q(1, 0) + q(1, 1))) / (8 * ddy)
    az = (np.degrees(np.arctan2(-gx, -gn)) + 360) % 360
    pend = np.degrees(np.arctan(np.hypot(gx, gn)))
    quad = np.where(np.isfinite(az), np.floor((np.nan_to_num(az) + 45) / 90) % 4, -1).astype(np.int8)
    quad[~(pend >= PLA)] = -1
    return q(0, 0), quad


def bosc_dens(limits, mida):
    ix = np_.llegeix(os.path.join(ARREL, 'dades', 'bosc', 'index.json'))
    W, H = mida
    out = np.zeros((H, W), dtype=bool)
    (s, w), (n, e) = limits
    yn, ys = np_.merc_y(n), np_.merc_y(s)
    lon = w + (e - w) * (np.arange(W) + 0.5) / W
    y = yn - (yn - ys) * (np.arange(H) + 0.5) / H
    for p in ix['peces']:
        (ps, pw), (pn, pe) = p['limits']
        a = np.asarray(Image.open(os.path.join(ARREL, p['fitxer'])).convert('RGBA'))[..., 3] > 127
        h, k = a.shape
        yN, yS = np_.merc_y(pn), np_.merc_y(ps)
        ci = np.where((lon >= pw) & (lon < pe))[0]
        fi = np.where((y <= yN) & (y > yS))[0]
        cx = np.minimum(k - 1, ((lon[ci] - pw) / (pe - pw) * k).astype(int))
        fy = np.minimum(h - 1, ((yN - y[fi]) / (yN - yS) * h).astype(int))
        out[np.ix_(fi, ci)] = a[np.ix_(fy, cx)]
    return out


def tirada(st):
    """st: (setmanes, ...) amb els forats curts ja omplerts. Tirada més llarga (setmanes) i si acaba a l'última vista."""
    ara = np.zeros(st.shape[1:], dtype=np.uint8)
    mx = np.zeros_like(ara)
    fi = np.zeros_like(ara)
    for i in range(st.shape[0]):
        ara = np.where(st[i] == np_.NEU, ara + 1, 0).astype(np.uint8)
        m = ara >= np.maximum(mx, 1)
        mx = np.where(m, ara, mx)
        fi[m] = i
    return mx, fi


def mediana(setmanes):
    """Mediana en setmanes senceres. Amb un nombre parell de píxels i dues setmanes diferents al mig, la més curta:
    la mitjana de totes dues (np.median) donaria mitja setmana, que els mapes setmanals no poden dir."""
    return np.percentile(setmanes, 50, method='lower')


def omple_sola(st):
    """Una sola setmana sense neu entre dues amb neu compta com a neu (vegeu el punt 2 del mètode)."""
    out = st.copy()
    out[1:-1][(st[:-2] == np_.NEU) & (st[2:] == np_.NEU) & (st[1:-1] == np_.SENSE)] = np_.NEU
    return out


def llegeix_temporada(fotos, t, mida, ambit):
    """Estats setmanals (0..30) de la temporada, retallats a les setmanes que tenen mapa."""
    st = {}
    for f in fotos:
        i = np_.setmana(f['d'], t)
        if 0 <= i < np_.SETMANES:
            st[i] = np_.classes_png(np_.ruta_fotograma(f), mida)[ambit]
    a, b = min(st), max(st)
    buit = np.full(int(ambit.sum()), np_.NV, dtype=np.int8)
    return np.stack([st.get(i, buit) for i in range(a, b + 1)]), len(st), a


def gruixos():
    g = {}
    with open(np_.F_PARELLES, encoding='utf-8') as fh:
        for r in csv.DictReader(fh):
            if r.get('gruix_cm') not in ('', None):
                g.setdefault(r['codi_estacio'], {})[r['data']] = float(r['gruix_cm'])
    return g


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[1])
    ap.add_argument('--forca', action='store_true')
    arg = ap.parse_args()
    idx, zones = np_.llegeix(np_.F_INDEX), np_.llegeix(np_.F_ZONES)
    if not idx or not zones or not idx.get('mida_hd'):
        print("Falten els mapes setmanals o les zones: res a fer.")
        return 0
    avui = dt.date.today()
    completes = [t for t in sorted(int(x) for x in idx['temporades']) if dt.date(t + 1, 6, 1) <= avui]
    if len(completes) < np_.TEMP_MIN:
        print('Calen almenys %d temporades completes.' % np_.TEMP_MIN)
        return 0
    sig = hashlib.sha1(('%d|%s' % (VERSIO, np_.signatura(idx, completes[:-1], completes[-1]))).encode()).hexdigest()[:16]
    if not arg.forca and (np_.llegeix(F_SORTIDA) or {}).get('signatura') == sig:
        print('Els mapes setmanals de les temporades completes no han canviat (%s): res a fer.' % sig)
        return 0

    limits, mida = idx['limits'], tuple(idx['mida_hd'])
    zona, noms = np_.rasteritza_zones(zones, limits, mida)
    alt, quad = relleu(limits, mida)
    ambit = (zona > 0) & (alt >= ALT_MIN)
    area = (np_.area_fila_km2(limits, mida)[:, None] * np.ones((1, mida[0])))[ambit]
    z, q = zona[ambit], quad[ambit]
    fr = np.minimum((alt[ambit] - ALT_MIN) // PAS, (ALT_MAX - ALT_MIN) // PAS).astype(np.int8)
    bosc = bosc_dens(limits, mida)[ambit]
    n_fr = (ALT_MAX - ALT_MIN) // PAS + 1

    # píxel de cada estació XEMA dins la llista d'àmbit
    num = np.full(ambit.shape, -1, dtype=np.int32)
    num[ambit] = np.arange(int(ambit.sum()))
    (s, w), (n, e) = limits
    yn, ys = np_.merc_y(n), np_.merc_y(s)
    est = []
    for x in (np_.llegeix(np_.F_VALIDACIO) or {}).get('estacions') or []:
        X, Y = int((x['lon'] - w) / (e - w) * mida[0]), int((yn - np_.merc_y(x['lat'])) / (yn - ys) * mida[1])
        if 0 <= X < mida[0] and 0 <= Y < mida[1] and num[Y, X] >= 0:
            est.append((x, int(num[Y, X])))
    gruix, parelles = gruixos(), []

    dies, fins, valid = [], [], []
    for t in completes:
        fotos = [f for f in idx['temporades'][str(t)] if not f.get('ara')]
        cru, nf, a = llegeix_temporada(fotos, t, mida, ambit)
        om = omple_sola(np_.omple_forats(cru))
        mx, fi = tirada(om)
        dies.append(mx)
        fins.append(fi == om.shape[0] - 1)
        valid.append((cru != np_.NV).sum(axis=0) >= np_.VIST_MIN * nf)
        for x, k in est:
            if not valid[-1][k]:
                continue
            g, serie_e, serie_p = gruix.get(x['codi']) or {}, [], []
            for f in fotos:
                d0 = dt.date.fromisoformat(f['d'])
                v = next((g[c] for c in ((d0 + dt.timedelta(days=j)).isoformat() for j in (0, -1, 1)) if c in g), None)
                if v is not None:
                    serie_e.append(np_.NEU if v >= np_.GRUIX_CM else np_.SENSE)
                    serie_p.append(om[np_.setmana(f['d'], t) - a, k])
            if len(serie_e) >= np_.VAL_COBERTURA * len(fotos):
                te, tp = (int(tirada(omple_sola(np.array(v)[:, None]))[0][0]) * 7 for v in (serie_e, serie_p))
                parelles.append((x['nom'], x['alt'], t, te, tp))

    def estrat(m):
        """Resum d'una màscara de píxels: típic, mínim, màxim i valor de cada temporada."""
        anys, obert = [], 0
        for mx, fi, va in zip(dies, fins, valid):
            k = m & va
            if area[k].sum() < KM2_MIN:
                anys.append(None)
                continue
            med = float(mediana(mx[k]))
            anys.append(int(round(med * 7)))
            obert += bool(med > 0 and fi[k & (mx >= med)].mean() >= 0.5)
        v = [x for x in anys if x is not None]
        if len(v) < np_.TEMP_MIN:
            return None
        return {'tipic': int(round(float(np.median(v)))), 'min': min(v), 'max': max(v), 'anys': anys, 'obert': obert, 'km2': round(float(area[m].sum()), 1)}

    franges = ['%d-%d' % (ALT_MIN + i * PAS, ALT_MIN + (i + 1) * PAS) for i in range(n_fr - 1)] + ['%d+' % ALT_MAX]
    sortida = {}
    for i, nom in enumerate([np_.TOT] + noms):
        mz = np.ones(z.shape, bool) if i == 0 else z == i
        sortida[nom] = {}
        for o, on in enumerate(ORIENT):
            mo = mz & (q == o - 1) if o else mz
            fila = []
            for f in range(n_fr):
                m = mo & (fr == f)
                r = estrat(m & ~bosc)
                if r and i == 0:
                    b = estrat(m)
                    r['amb_bosc'] = b['tipic'] if b else None
                fila.append(r)
            sortida[nom][on] = fila

    a, b = np.array([p[3] for p in parelles], float), np.array([p[4] for p in parelles], float)
    val = {'n': len(parelles), 'estacions': len({p[0] for p in parelles}), 'biaix_dies': round(float((b - a).mean()), 1),
           'mae_dies': round(float(np.abs(b - a).mean()), 1), 'mediana_error_dies': round(float(np.median(np.abs(b - a))), 1),
           'r': round(float(np.corrcoef(a, b)[0, 1]), 2),
           'parelles': [{'estacio': p[0], 'alt': p[1], 'temporada': p[2], 'dies_estacio': p[3], 'dies_pixel': p[4]} for p in parelles]}
    out = {'versio': VERSIO, 'signatura': sig, 'generat': dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
           'temporades': completes, 'franges': franges, 'unitat': 'dies seguits amb neu (setmanes x 7)',
           'metode': 'com-funciona.html#persistencia', 'validacio': val, 'zones': sortida}
    with open(F_SORTIDA, 'w', encoding='utf-8') as fh:
        json.dump(out, fh, ensure_ascii=False, separators=(',', ':'))
    print('Persistència: %d temporades · XEMA n=%d, biaix %+.1f dies, error mitjà %.1f dies, r=%.2f' % (len(completes), val['n'], val['biaix_dies'], val['mae_dies'], val['r']))
    return 0


if __name__ == '__main__':
    sys.exit(main())
