#!/usr/bin/env python3
"""On el mapa «Gruix de neu» s'ha pogut comprovar i on no (dades/gruix/fiable.webp i fiable.json, els llegeix gruix.js).

  python qualitat/gruix/fiabilitat_mapa.py DEM [ESTIMACIONS GRUIXOS]      (numpy, pandas, Pillow, rasterio, scipy)

DEM          carpeta amb les tres tessel·les Copernicus DEM GLO-30 N42 E000, E001 i E002 (copernicus-dem-30m a AWS)
ESTIMACIONS  dia, codi, gruix_cm: cada estació calculada sense les seves lectures ni les d'aquell hivern (versió 6, 2021-2026)
GRUIXOS      gruix diari de cada estació (cm): dia i una columna per codi. Només es llegeix fins a FINS

No canvia cap gruix: només diu quant s'assembla cada punt als llocs on hi ha una estació per comprovar-lo.
  1 més comprovat     de 1.400 a 2.300 m
  2 menys fiable      de 2.300 a 2.700 m: hi ha estacions, però a les carenes ventoses (tres de catorze) l'error passa de la neu que hi
                      ha. A les altres és com més avall; el mapa no sap quines carenes són ventoses i per això es marca tota la franja
  3 pendent           més dret que el de qualsevol estació (PEND graus, el pendent suavitzat uns 90 m, igual que el de les estacions)
  4 bosc dens         dades/bosc/ (només Catalunya): cap estació no és dins del bosc i el satèl·lit no hi veu la neu
  5 més de 2.700 m    cap estació tan amunt        6 menys de 1.400 m    fora de la validació
Si n'hi ha més d'un, val el primer d'aquest ordre: 5, 6, 3, 4, 2. Un píxel és uns 73 m.
"""
import json
import os
import sys

import numpy as np
import pandas as pd
import rasterio
from PIL import Image
from scipy.ndimage import gaussian_filter

ARREL = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
BAIX, MIG, ALT, PEND = 1400, 2300, 2700, 26
FINS = '2026-12-23'      # les mesures posteriors són reservades per a la prova en directe del càlcul: aquí no es llegeixen


def merc(lat):
    return np.log(np.tan(np.pi / 4 + np.radians(lat) / 2))


def pendent(carpeta):
    """El mateix que «pend» de les estacions de dades/gruix_v6.json."""
    D = np.hstack([rasterio.open(os.path.join(carpeta, f'Copernicus_DSM_COG_10_N42_00_E00{k}_00_DEM.tif')).read(1) for k in range(3)]).astype(np.float32)
    A = gaussian_filter(D, (3, 3 / 0.737))
    gy, gx = np.gradient(A)
    return np.degrees(np.arctan(np.hypot(gy / 30.9, gx / (30.9 * np.cos(np.radians(42.5))))))


def mapa(carpeta):
    (s, w), (n, e) = json.load(open(os.path.join(ARREL, 'dades/cota/hipsometria.json'), encoding='utf-8'))['limits']
    R = np.asarray(Image.open(os.path.join(ARREL, 'dades/gruix/relleu_2000.webp')).convert('RGB')).astype(int)
    H, W = R.shape[:2]
    la = np.degrees(2 * np.arctan(np.exp(merc(n) - (np.arange(H) + .5) / H * (merc(n) - merc(s)))) - np.pi / 2)
    lo = w + (np.arange(W) + .5) / W * (e - w)
    P = pendent(carpeta)
    V = json.load(open(os.path.join(ARREL, 'dades/gruix_v6.json'), encoding='utf-8'))['est']
    for c, x in V.items():
        q = P[int((43 - x['lat']) * 3600), int(x['lon'] * 3600)]
        assert abs(q - x['pend']) < 0.1, (c, q, x['pend'])
    drets = max(x['pend'] for x in V.values() if x['z'] >= BAIX)
    assert drets < PEND, drets
    p = P[np.ix_(((43 - la) * 3600).astype(int), (lo * 3600).astype(int))]
    z, dins = 570 + 10 * (R[..., 0] - 1), R[..., 2] > 0
    bosc = np.zeros((H, W), bool)
    for q in json.load(open(os.path.join(ARREL, 'dades/bosc/index.json'), encoding='utf-8'))['peces']:
        (s1, w1), (n1, e1) = q['limits']
        B = np.asarray(Image.open(os.path.join(ARREL, q['fitxer'])).convert('RGBA'))[..., 3] > 127
        y = np.floor((merc(n1) - merc(la)) / (merc(n1) - merc(s1)) * B.shape[0]).astype(int)
        x = np.floor((lo - w1) / (e1 - w1) * B.shape[1]).astype(int)
        i, j = np.where((y >= 0) & (y < B.shape[0]))[0], np.where((x >= 0) & (x < B.shape[1]))[0]
        bosc[np.ix_(i, j)] |= B[np.ix_(y[i], x[j])]
    K = np.select([z > ALT, z < BAIX, p > PEND, bosc, z >= MIG], [5, 6, 3, 4, 2], 1) * (dins & (z >= 1000))
    f = os.path.join(ARREL, 'dades/gruix/fiable.webp')
    Image.fromarray(np.repeat((K * 40).astype(np.uint8)[..., None], 3, 2)).save(f, lossless=True, quality=100, method=6)
    w2 = np.cos(np.radians(la))[:, None] ** 2 * np.ones(W)
    t = w2[K > 0].sum()
    print(K.shape, os.path.getsize(f) // 1024, 'kB; estació més dreta', drets)
    return {str(k): round(100 * w2[K == k].sum() / t) for k in range(1, 7)}


def errors(estimacions, gruixos):
    """Error de cada estació dividit pel gruix que mesura, per franja (suma d'errors / suma de gruixos; totes les estacions pesen igual)."""
    P = pd.read_csv(estimacions, dtype={'codi': str}, parse_dates=['dia'])
    G = pd.read_csv(gruixos, index_col=0, parse_dates=True).loc[:FINS].stack().rename('mesura')
    G.index.names = ['dia', 'codi']
    P = P[P.dia.dt.month.isin([12, 1, 2, 3, 4])].join(G, on=['dia', 'codi']).dropna(subset=['gruix_cm', 'mesura'])
    P['error'] = (P.gruix_cm.where(P.gruix_cm >= 5, 0) - P.mesura).abs()
    TOT = P
    S = P.groupby('codi').agg(error=('error', 'mean'), mesura=('mesura', 'mean'), n=('mesura', 'size'))
    E = json.load(open(os.path.join(ARREL, 'dades/gruix_v6.json'), encoding='utf-8'))['est']
    C = pd.read_csv(os.path.join(ARREL, 'qualitat/gruix/v6/estacions.csv'), dtype={'codi': str}).set_index('codi')
    S['z'] = [E[c]['z'] if c in E else C.alt_m.get(c, np.nan) for c in S.index]
    S, o, atzar = S[S.n > 100], {}, np.random.default_rng(1)
    for nom, a, b in (('1', BAIX, MIG), ('2', MIG, ALT)):
        q = S[(S.z >= a) & (S.z < b)]
        r = [(lambda x: x.error.sum() / x.mesura.sum())(q.iloc[atzar.integers(0, len(q), len(q))]) for _ in range(5000)]
        o[nom] = {'estacions': len(q), 'error': round(q.error.mean(), 1), 'gruix': round(q.mesura.mean(), 1),
                  'part': round(q.error.sum() / q.mesura.sum(), 2), 'interval95': [round(float(np.percentile(r, x)), 2) for x in (2.5, 97.5)]}
    # De 2.300 a 2.700 m, les carenes ventoses a part (les que ja surten del càlcul: «vent» a gruix_v6.json)
    q = S[(S.z >= MIG) & (S.z < ALT)]
    vent = np.array([E.get(c, {}).get('vent') == 1 for c in q.index])
    for nom, x in (('2_vent', q[vent]), ('2_sense_vent', q[~vent])):
        o[nom] = {'estacions': len(x), 'part': round(x.error.sum() / x.mesura.sum(), 2)}
    # Segons el gruix que ensenya el mapa, de 1.400 a 2.700 m: error / gruix calculat
    TOT = TOT[TOT.codi.isin(S.index[(S.z >= BAIX) & (S.z < ALT)])].assign(mapa=lambda x: x.gruix_cm)
    o['segons_mapa'] = {}
    for a, b in ((5, 30), (30, 60), (60, 100), (100, 9999)):
        x = TOT[(TOT.mapa >= a) & (TOT.mapa < b)].groupby('codi')[['error', 'mapa']].mean()
        o['segons_mapa'][str(a)] = round(x.error.sum() / x.mapa.sum(), 2)
    return o


if __name__ == '__main__':
    f = os.path.join(ARREL, 'dades/gruix/fiable.json')
    J = json.load(open(f, encoding='utf-8')) if os.path.exists(f) else {}
    J.update({'altituds': [BAIX, MIG, ALT], 'pendent': PEND, 'superficie_pct': mapa(sys.argv[1])})
    if len(sys.argv) > 3:
        J['error_2021_2026'] = errors(*sys.argv[2:4])
    json.dump(J, open(f, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(json.dumps(J, ensure_ascii=False, indent=1))
