#!/usr/bin/env python3
"""Relleu fi de fora de Catalunya, només per a la llum de la neu del mapa 3D (llumFina, a neu3d-tesseles.js).

A Catalunya, el mapa el demana a l'ICGC (5 m). Aquí es fan peces pròpies, molt més petites, per a la resta de regions del web:
  · IGN Espanya, MDT05 (5 m; també cobreix Andorra i una franja de França), per WCS: servicios.idee.es. CC BY 4.0, scne.es
  · IGN França, RGE ALTI (WMS, uns 4-5 m), per a on no arriba l'altre: data.geopf.fr. Licence Ouverte 2.0
On s'acaba el primer es passa al segon en uns 85 m. No s'hi afegeix ni s'hi canvia cap altitud del web: la malla del 3D, els pendents i les
altituds que es llegeixen continuen sortint de dades/relleu (30 m).

Fa dades/relleu/fi/{zoom}_{x}_{y}.bin (zoom 13, 7 m per píxel, i zoom 12, 14 m; tessel·les web de 512 píxels) i index.json. Cada fitxer:
  float32  pas, en metres
  int16    32 × 32 altituds mitjanes (m), una per quadre de 16 × 16 píxels
  WebP     gris de 512 × 512: altitud = mitjana interpolada (bilineal) + (gris - 128) · pas
Només les peces de les regions amb més d'un 5 % del terreny a 1.500 m o més. S'executa a mà, un sol cop (uns 40 minuts, i 2 GB a la carpeta de feina):
  pip install rasterio pyproj shapely scipy pillow numpy ; python3 scripts/relleu_fi.py CARPETA_DE_FEINA
"""
import io
import json
import math
import os
import struct
import subprocess
import sys
import time
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image
from pyproj import Transformer
from rasterio.transform import from_bounds, from_origin
from rasterio.warp import Resampling, reproject
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates
from shapely.geometry import box, shape
from shapely.ops import transform, unary_union
from shapely.prepared import prep

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SORTIDA = os.path.join(ARREL, 'dades', 'relleu', 'fi')
FEINA = sys.argv[1] if len(sys.argv) > 1 else '/tmp/relleu_fi'
R0 = 20037508.342789244
COTA, PART = 1500, 0.05
T, N = 512, 32
QUALITAT = 60
ES = ('https://servicios.idee.es/wcs-inspire/mdt?SERVICE=WCS&REQUEST=GetCoverage&VERSION=2.0.1&COVERAGEID=Elevacion25830_5'
      '&SUBSET=x({},{})&SUBSET=y({},{})&FORMAT=application/asc')   # en text porta mil·límetres; en TIFF, metres sencers
FR = ('https://data.geopf.fr/wms-r/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES&STYLES=normal'
      '&CRS=EPSG:3857&BBOX={},{},{},{}&WIDTH=2048&HEIGHT=2048&FORMAT=image/x-bil;bits=32')
AWS = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/10/{}/{}.png'   # només per triar les peces


def limits(z, x, y):
    s = 2 * R0 / 2 ** z
    return -R0 + x * s, R0 - (y + 1) * s, -R0 + (x + 1) * s, R0 - y * s


def baixa(url):
    for k in range(5):
        r = subprocess.run(['curl', '-sf', '-m', '120', url], capture_output=True)
        if r.returncode == 0 and r.stdout:
            return r.stdout
        time.sleep(2 * 2 ** k)
    raise OSError('no es pot baixar ' + url)


def tria():
    """Les peces de zoom 13 que calen."""
    a_web = Transformer.from_crs(4326, 3857, always_xy=True).transform
    regions = json.load(open(os.path.join(ARREL, 'dades', 'regions.geojson')))['features']
    zona = transform(a_web, unary_union([shape(f['geometry']).buffer(0) for f in regions]))
    o, s, e, n = zona.bounds
    m, dins, alt, peces = 2 * R0 / 2 ** 13, prep(zona), {}, []
    for x in range(int((o + R0) // m), int((e + R0) // m) + 1):
        for y in range(int((R0 - n) // m), int((R0 - s) // m) + 1):
            if not dins.intersects(box(*limits(13, x, y))):
                continue
            k = (x >> 3, y >> 3)
            if k not in alt:
                p = np.asarray(Image.open(io.BytesIO(baixa(AWS.format(*k)))).convert('RGB')).astype(float)
                alt[k] = p[..., 0] * 256 + p[..., 1] - 32768
            i, j = (x & 7) * 32, (y & 7) * 32
            if (alt[k][j:j + 32, i:i + 32] >= COTA).mean() > PART:
                peces.append((x, y))
    return peces


def espanya(z, x, y, mida):
    """MDT05 a la quadrícula de la tessel·la; NaN on no n'hi ha."""
    o, s, e, n = limits(z, x, y)
    xs, ys = Transformer.from_crs(3857, 25830, always_xy=True).transform([o, o, e, e, (o + e) / 2, (o + e) / 2], [s, n, s, n, s, n])
    x0, x1 = math.floor((min(xs) - 60) / 5) * 5, math.ceil((max(xs) + 60) / 5) * 5
    y0, y1 = math.floor((min(ys) - 60) / 5) * 5, math.ceil((max(ys) + 60) / 5) * 5
    cos = baixa(ES.format(x0, x1, y0, y1)).split(b'\r\n\r\n', 1)[1].split(b'\r\n--wcs')[0].decode('latin1').split('\n')
    cap, k = {}, 0
    while cos[k].split()[0][0].isalpha():
        cap[cos[k].split()[0].lower()] = float(cos[k].split()[1])
        k += 1
    if abs(cap['cellsize'] - 5) > 0.01:
        raise ValueError('el servei ha canviat el pas: {}'.format(cap))
    m = np.loadtxt(cos[k:k + int(cap['nrows'])], dtype=np.float32)
    m[m <= 0] = np.nan
    d = np.full((mida, mida), np.nan, np.float32)
    reproject(m, d, src_transform=from_origin(x0, y1, 5, 5), src_crs='EPSG:25830', dst_transform=from_bounds(o, s, e, n, mida, mida), dst_crs='EPSG:3857',
              resampling=Resampling.cubic, src_nodata=np.nan, dst_nodata=np.nan)
    return d


def franca(z, x, y):
    m = np.frombuffer(baixa(FR.format(*limits(z, x, y))), '<f4').reshape(2048, 2048)
    m = gaussian_filter(m, 0.8).reshape(1024, 2, 1024, 2).mean((1, 3))   # el servei repeteix files: al doble de mida i fent-ne la mitjana, no es noten
    return np.where(m < 1, np.nan, m)


def bloc(p):
    """Una peça de zoom 12 a 7 m per píxel (les quatre de zoom 13 de cop)."""
    f = os.path.join(FEINA, '{}_{}.npy'.format(*p))
    if not os.path.exists(f):
        m = espanya(12, *p, 1024)
        v = np.isfinite(m)
        if not v.all():
            a = franca(12, *p)
            if v.any():
                w = np.clip(distance_transform_edt(np.pad(v, 1, mode='edge'))[1:-1, 1:-1] / 12, 0, 1)
                w = w * w * (3 - 2 * w)
                a = np.where(v, np.where(np.isfinite(a), np.nan_to_num(m) * w + np.nan_to_num(a) * (1 - w), m), a)
            m = a
        if np.isnan(m).any():
            raise ValueError('{}: hi ha terreny sense cap font'.format(p))
        np.save(f, m.astype(np.float32))
    return p


def interpola(b):
    c = (np.arange(T) + 0.5) / (T // N) - 0.5
    return map_coordinates(b, np.meshgrid(c, c, indexing='ij'), order=1, mode='nearest')


def codifica(h):
    n = T // N
    b = np.round(h.reshape(N, n, N, n).mean((1, 3))).astype('<i2')
    r = h - interpola(b.astype(float))
    pas = min(1.0, max(0.25, float(np.quantile(np.abs(r), 0.9995)) / 127))
    g = np.clip(np.round(r / pas) + 128, 0, 255).astype(np.uint8)
    o = io.BytesIO()
    Image.fromarray(g).convert('RGB').save(o, 'WEBP', quality=QUALITAT, method=6)
    return struct.pack('<f', pas) + b.tobytes() + o.getvalue()


def desa(a):
    p, tria = a
    m, fets = np.load(os.path.join(FEINA, '{}_{}.npy'.format(*p))).astype(float), []
    for i, j in ((0, 0), (1, 0), (0, 1), (1, 1)):
        x, y = 2 * p[0] + i, 2 * p[1] + j
        if (x, y) in tria:
            fets.append((13, x, y, codifica(m[j * T:(j + 1) * T, i * T:(i + 1) * T])))
    fets.append((12, p[0], p[1], codifica(m.reshape(T, 2, T, 2).mean((1, 3)))))
    for z, x, y, dades in fets:
        with open(os.path.join(SORTIDA, '{}_{}_{}.bin'.format(z, x, y)), 'wb') as f:
            f.write(dades)
    return [(z, x, y, len(d)) for z, x, y, d in fets]


def trams(peces):
    """{fila: [[primera columna, última], …]}"""
    r = {}
    for x, y in sorted(peces, key=lambda q: (q[1], q[0])):
        l = r.setdefault(str(y), [])
        if l and l[-1][1] == x - 1:
            l[-1][1] = x
        else:
            l.append([x, x])
    return r


def main():
    os.makedirs(FEINA, exist_ok=True)
    os.makedirs(SORTIDA, exist_ok=True)
    peces = tria()
    blocs = sorted({(x >> 1, y >> 1) for x, y in peces})
    print(len(peces), 'peces de zoom 13 i', len(blocs), 'de zoom 12')
    with ProcessPoolExecutor(3) as ex:   # de tres en tres, per no carregar els servidors
        for k, p in enumerate(ex.map(bloc, blocs)):
            print(k + 1, p, flush=True)
    trets = set(peces)
    with ProcessPoolExecutor() as ex:
        fets = [q for l in ex.map(desa, [(p, trets) for p in blocs]) for q in l]
    index = {'font': 'IGN Espanya, MDT05 (CC BY 4.0, scne.es) i IGN França, RGE ALTI (Licence Ouverte 2.0)',
             'peces': {z: trams([(x, y) for q, x, y, _ in fets if q == int(z)]) for z in ('12', '13')}}
    with open(os.path.join(SORTIDA, 'index.json'), 'w', encoding='utf-8') as f:
        json.dump(index, f, ensure_ascii=False, separators=(',', ':'))
    print(len(fets), 'peces,', round(sum(q[3] for q in fets) / 1e6, 1), 'MB')


if __name__ == '__main__':
    main()
