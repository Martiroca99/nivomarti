#!/usr/bin/env python3
"""Relleu de 30 m de les altres regions, per al globus d'un punt del mapa (punt.js): altitud, pendent i orientació.

S'executa un sol cop (el relleu no canvia):
  python scripts/relleu_regions.py DIR_TIFS       (fulles GLO-30 N42 i N43, de W001 a E002; vegeu relleu_ruta.py)

El de dades/relleu/ només cobreix el Pirineu català i Andorra. Aquest té el mateix format (peces WebP sense pèrdua, altitud =
R * 256 + G) i és a dades/relleu/regions/, amb el seu index.json. Fora de les zones de les regions i on ja arriba l'altre, val 0.
"""
import glob
import json
import os
import sys

import numpy as np
import rasterio
from PIL import Image
from rasterio.features import rasterize
from rasterio.merge import merge

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SORTIDA = os.path.join(ARREL, 'dades', 'relleu', 'regions')
REGIONS = ('arago', 'catalunya-nord-arieja')
LIMITS = (-0.95, 42.2, 2.72, 43.1)      # W S E N
PECA = 512
MARGE = 8                               # píxels de més al voltant: el pendent fa servir els veïns


def eixampla(m, n):
    for eix in (0, 1):
        for d in [2 ** i for i in range(3)] + [n - 7]:         # 1 + 2 + 4 + (n - 7) = n píxels a cada banda
            a = np.zeros_like(m)
            a[(slice(None),) * eix + (slice(d, None),)] = m[(slice(None),) * eix + (slice(None, -d),)]
            b = np.zeros_like(m)
            b[(slice(None),) * eix + (slice(None, -d),)] = m[(slice(None),) * eix + (slice(d, None),)]
            m = m | a | b
    return m


def main(dir_tifs):
    dem, tr = merge([rasterio.open(f) for f in sorted(glob.glob(os.path.join(dir_tifs, '*.tif')))], bounds=LIMITS)
    el = np.clip(np.round(dem[0]), 0, 65535).astype('uint16')
    geoms = []
    for r in REGIONS:
        with open(os.path.join(ARREL, r, 'dades', 'zones.geojson'), encoding='utf-8') as f:
            geoms += [z['geometry'] for z in json.load(f)['features']]
    dins = eixampla(rasterize(geoms, out_shape=el.shape, transform=tr).astype(bool), MARGE)
    # On ja hi ha una peça de dades/relleu/ no cal repetir-la (menys la vora, que l'altre relleu deixa sense valor)
    with open(os.path.join(ARREL, 'dades', 'relleu', 'index.json'), encoding='utf-8') as f:
        ix = json.load(f)
    ja = np.zeros(((ix['alt'] + PECA - 1) // PECA, (ix['ample'] + PECA - 1) // PECA), 'uint8')
    for k in ix['peces']:
        ja[tuple(int(x) for x in k.split('_'))] = 1
    fi, co = np.arange(el.shape[0]), np.arange(el.shape[1])
    y, x = (ix['nord'] - (tr.f + (fi + .5) * tr.e)) / ix['pas_lat'], ((tr.c + (co + .5) * tr.a) - ix['oest']) / ix['pas_lon']
    ty, tx = np.floor(y / ix['peca']).astype(int), np.floor(x / ix['peca']).astype(int)
    py, px = (y >= 0) & (y < ix['alt']), (x >= 0) & (x < ix['ample'])
    coberta = np.zeros(el.shape, bool)
    coberta[np.ix_(py, px)] = ja[np.ix_(ty[py], tx[px])] > 0
    coberta = ~eixampla(~coberta, MARGE)
    el[~dins | coberta] = 0
    os.makedirs(SORTIDA, exist_ok=True)
    (h, w), peces, mida = el.shape, [], 0
    for fy in range(0, h, PECA):
        for cx in range(0, w, PECA):
            t = el[fy:fy + PECA, cx:cx + PECA]
            if not t.any():
                continue
            k = '%d_%d' % (fy // PECA, cx // PECA)
            cami = os.path.join(SORTIDA, 'r_%s.webp' % k)
            Image.fromarray(np.dstack([(t >> 8).astype('uint8'), (t & 255).astype('uint8'), np.zeros(t.shape, 'uint8')])).save(cami, lossless=True, quality=100, method=6)
            peces.append(k)
            mida += os.path.getsize(cami)
    with open(os.path.join(SORTIDA, 'index.json'), 'w', encoding='utf-8') as f:
        json.dump({'font': ix['font'], 'oest': tr.c, 'nord': tr.f, 'pas_lon': tr.a, 'pas_lat': -tr.e, 'ample': w, 'alt': h, 'peca': PECA,
                   'codi': ix['codi'], 'peces': peces}, f, ensure_ascii=False, separators=(',', ':'))
    print(len(peces), 'peces', round(mida / 1e6, 1), 'MB', tr)


if __name__ == '__main__':
    main(sys.argv[1])
