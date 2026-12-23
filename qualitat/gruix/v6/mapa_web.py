#!/usr/bin/env python3
"""Prepara el que llegeix gruix.js per calcular la versió 6 al navegador, i els casos per comprovar que dona el mateix que gruix_v6.py.

  python qualitat/gruix/v6/mapa_web.py PATRO.npz PREPARA_PUNTS GRUIXOS.csv      (numpy, pandas, Pillow, rasterio, scipy)

PATRO.npz      patró d'acumulació de Sentinel-2 (reconstrucció de la neu de l'1 d'abril, primaveres 2018-2026): uint8 = 100 x patró, 255 = sense dada
PREPARA_PUNTS  carpeta amb prepara_punts.py (forma del relleu a partir de Copernicus DEM GLO-30)
GRUIXOS.csv    gruix diari de cada estació (cm): dia i una columna per codi

Escriu
  dades/gruix_v6.json                 paràmetres (els de v6/, sense tocar), estacions i error de la prova final
  dades/gruix/patro_{1000,2000,andorra}.webp   la mateixa graella que relleu_*:
        R = 0 sense patró, o 1 + 25 x patró      G = 16 x pes del vessant (0-7, de 10 a 25 graus) + relleu a 250 m      B = 13 x relleu a 1 km + relleu a 4 km
        relleu: altitud menys la mitjana del voltant, en passos de mitja desviació típica; 6 = zero, de 0 a 12
  qualitat/gruix/proves_v6.json       casos calculats amb gruix_v6.py (.github/scripts/prova_gruix.js)
gruix_v6.py i els paràmetres són els de la prova final (31,1 a 25,6 cm en sis hiverns que no s'havien fet servir): no s'han de tocar.
"""
import json
import os
import sys

import numpy as np
import pandas as pd
from PIL import Image

AQUI = os.path.dirname(os.path.abspath(__file__))
ARREL = os.path.dirname(os.path.dirname(os.path.dirname(AQUI)))
sys.path[:0] = [AQUI, os.path.dirname(AQUI)]
import calibra_gruix as cg  # noqa: E402
import gruix_v6 as v6  # noqa: E402

SD = v6.ga.TPI_SD
CASOS = ['2021-12-15', '2022-01-15', '2023-01-25', '2024-03-10', '2025-03-24', '2026-02-15', '2026-04-10']


def merc(lat):
    return np.log(np.tan(np.pi / 4 + np.radians(lat) / 2))


def graons(x, sd):
    return np.clip(np.round(np.asarray(x) / sd / 0.5) + 6, 0, 12).astype(int)


def rasters(patro, relleu):
    z = np.load(patro)
    Q, nord, oest, pas = z['tots'], float(z['nord']), float(z['oest']), float(z['pas'])
    lim = json.load(open(os.path.join(ARREL, 'dades/cota/hipsometria.json'), encoding='utf-8'))['limits']
    for nom, ((s, w), (n, e)) in (('1000', lim), ('2000', lim), ('andorra', cg.LIMITS_AND)):
        a = np.asarray(Image.open(os.path.join(ARREL, f'dades/gruix/relleu_{nom}.webp')).convert('RGB'))
        H, W = a.shape[:2]
        la = np.degrees(2 * np.arctan(np.exp(merc(n) - (np.arange(H) + .5) / H * (merc(n) - merc(s)))) - np.pi / 2)
        lo = w + (np.arange(W) + .5) / W * (e - w)
        i, j = np.where((a[..., 2] > 0) & (a[..., 0] >= 44))      # 1.000 m o més, dins de les zones
        T = relleu(pd.DataFrame({'lat': la[i], 'lon': lo[j]}))
        k = 1 if nom == '1000' else 0      # al mapa petit, cada píxel fa la mitjana del voltant
        V = []
        for di in range(-k, k + 1):
            for dj in range(-k, k + 1):
                y, x = ((nord - la[i]) / pas).astype(int) + di, ((lo[j] - oest) / pas).astype(int) + dj
                d = (y >= 0) & (y < Q.shape[0]) & (x >= 0) & (x < Q.shape[1])
                v = np.full(len(i), 255.0)
                v[d] = Q[y[d], x[d]]
                V.append(np.where(v == 255, np.nan, v / 100))
        hi_es = np.isfinite(V[len(V) // 2])
        P = np.nan_to_num(np.nanmean(np.where(hi_es, V, 0), 0))
        o = np.zeros((H, W, 3), np.uint8)
        o[i, j, 0] = np.where(hi_es, np.round(P * 25) + 1, 0)
        o[i, j, 1] = np.where(hi_es, np.round(np.clip((T.pend90 - 10) / 15, 0, 1) * 7), 0) * 16 + graons(T.tpi250, SD['tpi250'])
        o[i, j, 2] = graons(T.tpi1k, SD['tpi1k']) * 13 + graons(T.tpi4k, SD['tpi4k'])
        f = os.path.join(ARREL, f'dades/gruix/patro_{nom}.webp')
        Image.fromarray(o).save(f, lossless=True, quality=100, method=6)
        print(nom, o.shape, os.path.getsize(f) // 1024, 'kB')


def model():
    p, pa = (json.load(open(os.path.join(AQUI, f))) for f in ('parametres_v6.json', 'parametres.json'))
    E = pd.read_csv(os.path.join(AQUI, 'estacions.csv'), dtype={'codi': str}).set_index('codi')
    pat = pd.read_csv(os.path.join(AQUI, 'patro_estacions.csv'), dtype={'codi': str})
    pat = pat[pat.hivern_amagat == 2026].set_index('codi').patro_arrel      # el de totes les primaveres: la del 2027 encara no hi és
    pa.pop('marge')
    M = {'v5': {k: p[k] for k in ('cap', 'abast_km', 'pepita', 'min_est', 'k', 'b')}, 'apres': {**pa, **v6.ga.FIX, 'tpi_sd': list(SD.values())}, 'izas': v6.ga.IZAS,
         'tall_cm': p['tall_cm'], 'classes': p['classes'], 'marge': p['marge'],
         'prova': {'error': 25.6, 'error_abans': 31.1, 'gruix_mitja': 61, 'estacions': 36, 'hiverns': 6},
         'est': {c: {'z': e.alt_m, 'lat': e.lat, 'lon': e.lon, 'vent': int(e.vent), 'fr': int(e.franca), 'nord': round(e.nord90, 4), 'pend': round(e.pend90, 2),
                     't': [round(e[k], 2) for k in SD], 'p': pat.get(c)} for c, e in E.iterrows()}}
    with open(os.path.join(ARREL, 'dades/gruix_v6.json'), 'w', encoding='utf-8') as f:
        json.dump(M, f, ensure_ascii=False, separators=(',', ':'))
    return M


def proves(M, mesures):
    """Cada estació, sense les seves lectures: sense vista i amb una vista sense neu 10 dies abans. El patró és el de totes les primaveres, com al web."""
    G = pd.read_csv(mesures, index_col=0, parse_dates=True)
    pat = pd.DataFrame([(c, 2026, e['p']) for c, e in M['est'].items() if e['p'] is not None], columns=['codi', 'hivern_amagat', 'patro_arrel'])
    real, buit = pd.read_csv, pd.DataFrame({'dia': pd.to_datetime([]), 'codi': [], 'ndsi': [], 'neu': []})
    out = []
    for dia in CASOS:
        d = pd.Timestamp(dia)
        h = v6.ga.hivern(d)
        pd.read_csv = lambda f, **k: pat.assign(hivern_amagat=h) if str(f).endswith('patro_estacions.csv') else real(f, **k)
        g = G[d - pd.Timedelta(days=10):d]
        punts = pd.DataFrame({'dia': dia, 'codi': [c for c in M['est'] if M['est'][c]['z'] >= 1400]})
        vista = pd.DataFrame({'dia': d - pd.Timedelta(days=10), 'codi': punts.codi, 'ndsi': 0.0, 'neu': 0.0})
        a, b = v6.estima(g, buit, buit, punts), v6.estima(g, vista, vista, punts)
        out.append({'dia': dia, 'series': {c: [None if pd.isna(x) else round(float(x), 1) for x in g[c]] for c in g if g[c].notna().any()},
                    'esperat': {c: [None if pd.isna(x) else round(float(x), 2) for x in (a.v5_cm[i], a.apres_cm[i], a.gruix_cm[i], b.v5_cm[i], b.apres_cm[i], b.gruix_cm[i])]
                                for i, c in enumerate(punts.codi)}})
    pd.read_csv = real
    with open(os.path.join(ARREL, 'qualitat/gruix/proves_v6.json'), 'w', encoding='utf-8') as f:
        json.dump(out, f, separators=(',', ':'))


if __name__ == '__main__':
    M = model()
    proves(M, sys.argv[3])
    if '--sense-mapes' not in sys.argv:
        sys.path.insert(0, sys.argv[2])
        from prepara_punts import relleu
        rasters(sys.argv[1], relleu)
