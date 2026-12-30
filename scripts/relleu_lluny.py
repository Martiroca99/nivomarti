#!/usr/bin/env python3
"""Relleu llunyà del mapa 3D (neu3d-tesseles.js): el terreny de tot el que es veu fins a l'horitzó, en peces petites.

Per obrir el mapa calia baixar 1,4 MB de versions reduïdes del relleu propi i 1,4 MB més de les Terrain Tiles d'AWS (125 kB cada peça), gairebé
tot per dibuixar muntanyes que són a desenes de quilòmetres. Aquí hi ha el mateix terreny en peces d'uns 10 kB, amb el format del relleu fi.

Dades: el relleu fi (scripts/relleu_fi.py) on n'hi ha i, a la resta, el Copernicus GLO-30 (AWS Open Data), el mateix dels altres mapes del web.
Només serveix per dibuixar: les altituds i els pendents que es llegeixen surten de dades/relleu/r_*.webp.

Fa dades/relleu/fi/{zoom}_{x}_{y}.bin dels zooms 4 a 11 (tessel·les web de 512 píxels: 28 m per píxel a zoom 11, 56 m a 10…) i n'afegeix les llistes a
dades/relleu/fi/index.json. Com més lluny, més ample l'àmbit (AMBIT). S'executa a mà després de relleu_fi.py; el terreny no canvia, no cal refer-ho:
  pip install rasterio pyproj shapely scipy scikit-image pillow numpy ; python3 scripts/relleu_lluny.py CARPETA_DE_FEINA
"""
import io
import json
import math
import os
import struct
import sys
import time
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor

import numpy as np
import rasterio
from PIL import Image
from scipy.ndimage import map_coordinates

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ARREL, 'scripts'))
from relleu_fi import FEINA, N, SORTIDA, T, interpola, trams  # noqa: E402

QUALITAT = {11: 75, 10: 75}   # la resta, 60: a 10 i 11 el relleu també fa la llum de la neu, i amb menys s'hi veien quadrets en ampliar-la
# Oest, est, sud, nord. De prop (11), les zones del web i uns 25 km més; a partir de 9, tot el que pot sortir a l'horitzó
AMBIT = {11: (-1.93, 3.33, 41.88, 43.46), 10: (-3.3, 4.7, 41.0, 44.3), 9: (-5.0, 6.4, 40.0, 45.5), 8: (-7.0, 8.4, 38.6, 47.0), 7: (-8.4, 8.4, 38.0, 47.9),
         6: (-11.2, 11.2, 36.7, 48.9), 5: (-11.2, 11.2, 36.0, 48.9), 4: (-11.2, 11.2, 36.0, 48.9)}
# D'on surt cada zoom: (reducció del GLO-30, graus). Els altres es fan amb la mitjana del de sobre
BASES = {11: (1, (-2, 4, 41, 44)), 10: (2, (-4, 5, 40, 45)), 9: (4, (-6, 8, 39, 46)), 8: (8, (-12, 12, 36, 49))}
VORA = 24   # píxels en què el relleu fi passa al de 30 m on s'acaba (com al treballador)
COP = '/vsicurl/https://copernicus-dem-30m.s3.amazonaws.com/{0}/{0}.tif'


def xy(lon, lat, z):
    n = 2 ** z
    return (lon + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n


def peces(z):
    o, e, s, n = AMBIT[z]
    (x0, y0), (x1, y1) = xy(o, n, z), xy(e, s, z)
    return [(x, y) for y in range(int(y0), int(y1) + 1) for x in range(int(x0), int(x1) + 1)]


def grau(a):
    """Un grau del GLO-30, reduït r vegades; zeros al mar. Es desa a la carpeta de feina."""
    lat, lon, r = a
    nom = 'Copernicus_DSM_COG_10_N{:02d}_00_{}{:03d}_00_DEM'.format(lat, 'E' if lon >= 0 else 'W', abs(lon))
    f = os.path.join(FEINA, 'cop', '{}_{}.npy'.format(nom, r))
    if os.path.exists(f):
        return np.load(f)
    for k in range(6):
        try:
            with rasterio.open(COP.format(nom)) as d:
                m = d.read(1, out_shape=(3600 // r, 3600 // r), resampling=rasterio.enums.Resampling.average).astype(np.float32)
            break
        except rasterio.errors.RasterioIOError as e:
            if '404' in str(e) or 'not recognized' in str(e) or 'does not exist' in str(e):
                m = np.zeros((3600 // r, 3600 // r), np.float32)   # tot mar
                break
            if k == 5:
                raise
            time.sleep(2 ** k)
    np.save(f, m)
    return m


def base(z):
    r, (o, e, s, n) = BASES[z]
    c = 3600 // r
    M = np.zeros(((n - s) * c, (e - o) * c), np.float32)
    feines = [(la, lo, r) for la in range(s, n) for lo in range(o, e)]
    with ThreadPoolExecutor(8) as ex:
        for (la, lo, _), m in zip(feines, ex.map(grau, feines)):
            M[(n - 1 - la) * c:(n - la) * c, (lo - o) * c:(lo - o + 1) * c] = m
    np.save(os.path.join(FEINA, 'cop', 'base{}.npy'.format(z)), M)
    return M.shape


def mostra(M, b, x, y, z=None):
    """Altituds d'una tessel·la. Al GLO-30 cada valor és al centre del seu píxel, i el primer píxel de cada grau té el centre a la vora."""
    z = z or b
    r, (o, _, _, n) = BASES[b]
    t = (np.arange(T) + 0.5) / T
    lon = (x + t) / 2 ** z * 360 - 180
    lat = np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * (y + t) / 2 ** z))))
    d = (r - 1) / 2   # en reduir r × r píxels, el centre del bloc és (r - 1) / 2 píxels més enllà
    u, v = ((lon - o) * 3600 - d) / r, ((n - lat) * 3600 - d) / r
    return map_coordinates(M, np.meshgrid(v, u, indexing='ij'), order=1, mode='constant')


def fi11(h, x, y, I):
    """El relleu fi, de 14 m, a sobre: la mitjana de cada 2 × 2 píxels, i a la vora passa de mica en mica al de 30 m."""
    hi = set((a, int(f)) for f, l in I['12'].items() for p, q in l for a in range(p, q + 1))
    for i, j in ((0, 0), (1, 0), (0, 1), (1, 1)):
        X, Y = 2 * x + i, 2 * y + j
        if (X, Y) not in hi:
            continue
        m = descodifica(os.path.join(SORTIDA, '12_{}_{}.bin'.format(X, Y)))
        k = np.arange(T)
        p = np.ones((T, T))
        for falta, w in (((X - 1, Y), k[None, :]), ((X + 1, Y), (T - 1 - k)[None, :]), ((X, Y - 1), k[:, None]), ((X, Y + 1), (T - 1 - k)[:, None])):
            if falta not in hi:
                p = np.minimum(p, w / VORA)
        d = h[j * T // 2:(j + 1) * T // 2, i * T // 2:(i + 1) * T // 2]
        m2, p2 = (q.reshape(T // 2, 2, T // 2, 2).mean((1, 3)) for q in (m, np.minimum(p, 1)))
        d += (m2 - d) * p2
    return h


def descodifica(cami):
    with open(cami, 'rb') as f:
        d = f.read()
    c = 4 + 2 * N * N
    g = np.asarray(Image.open(io.BytesIO(d[c:])).convert('RGB'))[..., 0].astype(float)
    return interpola(np.frombuffer(d[4:c], '<i2').reshape(N, N).astype(float)) + (g - 128) * struct.unpack('<f', d[:4])[0]


def codifica(h, z):
    n = T // N
    b = np.round(h.reshape(N, n, N, n).mean((1, 3))).astype('<i2')
    r = h - interpola(b.astype(float))
    pas = max(0.25, float(np.quantile(np.abs(r), 0.9995)) / 127)
    g = np.clip(np.round(r / pas) + 128, 0, 255).astype(np.uint8)
    o = io.BytesIO()
    Image.fromarray(g).convert('RGB').save(o, 'WEBP', quality=QUALITAT.get(z, 60), method=6)
    return struct.pack('<f', pas) + b.tobytes() + o.getvalue()


def fes(a):
    z, x, y, I = a
    f = os.path.join(FEINA, 'lluny', '{}_{}_{}.npy'.format(z, x, y))
    fills = [os.path.join(FEINA, 'lluny', '{}_{}_{}.npy'.format(z + 1, 2 * x + i, 2 * y + j)) for j in (0, 1) for i in (0, 1)]
    if z < 11 and all(os.path.exists(q) for q in fills):
        a, b, c, d = (np.load(q) for q in fills)
        h = np.block([[a, b], [c, d]]).astype(float).reshape(T, 2, T, 2).mean((1, 3))
    elif z in BASES:
        h = mostra(np.load(os.path.join(FEINA, 'cop', 'base{}.npy'.format(z)), mmap_mode='r'), z, x, y)
        if z == 11:
            h = fi11(h, x, y, I)
    else:   # on el zoom de sobre no arriba, de la base del 8
        h = np.zeros((T, T))
        for k, q in enumerate(fills):
            i, j = k % 2, k // 2
            m = np.load(q) if os.path.exists(q) else mostra(np.load(os.path.join(FEINA, 'cop', 'base8.npy'), mmap_mode='r'), 8, 2 * x + i, 2 * y + j, z + 1)
            h[j * T // 2:(j + 1) * T // 2, i * T // 2:(i + 1) * T // 2] = m.astype(float).reshape(T // 2, 2, T // 2, 2).mean((1, 3))
    np.save(f, h.astype(np.float32))
    d = codifica(h, z)
    with open(os.path.join(SORTIDA, '{}_{}_{}.bin'.format(z, x, y)), 'wb') as s:
        s.write(d)
    return len(d)


def main():
    for d in ('cop', 'lluny'):
        os.makedirs(os.path.join(FEINA, d), exist_ok=True)
    for z in BASES:
        if not os.path.exists(os.path.join(FEINA, 'cop', 'base{}.npy'.format(z))):
            print('base', z, base(z), flush=True)
    cami = os.path.join(SORTIDA, 'index.json')
    with open(cami, encoding='utf-8') as f:
        index = json.load(f)
    total = 0
    with ProcessPoolExecutor(3) as ex:
        for z in sorted(AMBIT, reverse=True):
            l = peces(z)
            m = sum(ex.map(fes, [(z, x, y, index['peces']) for x, y in l], chunksize=8))
            total += m
            index['peces'][str(z)] = trams(l)
            print('zoom', z, len(l), 'peces', round(m / 1e6, 2), 'MB', flush=True)
    index['peces'] = {z: index['peces'][z] for z in sorted(index['peces'], key=int)}
    if 'Copernicus' not in index['font']:
        index['font'] += '; de lluny i fora de l’alta muntanya, Copernicus DEM GLO-30 (© DLR e.V. 2010-2014 i © Airbus Defence and Space GmbH 2014-2018)'
    with open(cami, 'w', encoding='utf-8') as f:
        json.dump(index, f, ensure_ascii=False, separators=(',', ':'))
    print(round(total / 1e6, 1), 'MB')


if __name__ == '__main__':
    main()
