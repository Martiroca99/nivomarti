#!/usr/bin/env python3
"""Fotos Landsat del Pirineu, totes de la mateixa setmana de l'any, per al comparador de Clima -> img/landsat/

Color natural (vermell, verd i blau), arxiu públic de Google com passades.py, sense Earth Engine. Totes amb la mateixa
graella (60 m), el mateix ajust de llum i la mateixa òrbita, perquè només canviï el que hi havia a terra.
La línia groga és el límit de les set zones. El % nevat surt de passades.csv.

    pip install numpy rasterio shapely pillow scipy
    python qualitat/landsat/fotos.py
"""
import collections
import csv
import json
import os
import re
import urllib.request
from multiprocessing import Pool

import numpy as np
import passades as P
import rasterio
import shapely.geometry as sg
from PIL import Image
from rasterio.enums import Resampling
from rasterio.features import rasterize
from rasterio.transform import from_origin
from rasterio.vrt import WarpedVRT
from rasterio.warp import transform_geom
from scipy.ndimage import binary_dilation

SORTIDA = os.path.join(P.ARREL, 'img', 'landsat')
# Tots els dies entre el 2 i el 9 de febrer amb tot l'àmbit a la vista (95 % o més), un per hivern
DIES = ('LT05_198_19850205', 'LT05_198_19910206', 'LT05_198_19920209', 'LT05_198_19970206', 'LT05_198_19980209',
        'LT05_198_20070202', 'LC08_198_20150208', 'LC08_198_20200206')
RES, MARGE = 60, 3000
BLANC, GAMMA = 0.62, 1.7      # reflectància que es pinta blanca i corba de llum, iguals per a totes


def graella():
    with open(os.path.join(P.ARREL, 'dades', 'zones.geojson'), encoding='utf-8') as f:
        geoms = [transform_geom('EPSG:4326', P.CRS, z['geometry']) for z in json.load(f)['features']]
    v = np.array([sg.shape(g).bounds for g in geoms])
    x0, y0, x1, y1 = v[:, 0].min() - MARGE, v[:, 1].min() - MARGE, v[:, 2].max() + MARGE, v[:, 3].max() + MARGE
    forma, T = (int((y1 - y0) / RES), int((x1 - x0) / RES)), from_origin(x0, y1, RES, RES)
    dins = rasterize([(g, 1) for g in geoms], out_shape=forma, transform=T, dtype='uint8') > 0
    return forma, T, binary_dilation(dins, iterations=2) & ~dins


def foto(arg):
    clau, camins = arg
    (alt, ample), T, vora = GRAELLA
    a = np.zeros((3, alt, ample), 'float32')
    for c in camins:
        n = c.split('/')[-2]
        with urllib.request.urlopen(P.G + c + n + '_MTL.txt', timeout=60) as r:
            mtl = r.read().decode()

        def valor(camp):
            return float(re.search(r'\b%s = (\S+)' % camp, mtl)[1])
        sol = np.sin(np.radians(valor('SUN_ELEVATION')))
        for j, b in enumerate((4, 3, 2) if clau.startswith('LC08') else (3, 2, 1)):
            with rasterio.open('/vsicurl/%s%s%s_B%d.TIF' % (P.G, c, n, b)) as s, \
                    WarpedVRT(s, src_nodata=0, nodata=0, crs=P.CRS, transform=T, width=ample, height=alt,
                              resampling=Resampling.average) as v:
                d = v.read(1)
            q = (d * valor('REFLECTANCE_MULT_BAND_%d' % b) + valor('REFLECTANCE_ADD_BAND_%d' % b)) / sol
            a[j] = np.where((a[j] == 0) & (d > 0), q, a[j])
    # La llum que afegeix l'aire (sobretot al blau): es resta el valor dels punts més foscos de cada banda
    fosc = np.percentile(a.reshape(3, -1), 1, axis=1)[:, None, None]
    im = (np.clip((a - fosc) / (BLANC - fosc), 0, 1) ** (1 / GAMMA) * 255).astype('uint8').transpose(1, 2, 0)
    im[vora] = (255, 212, 59)
    dia = '-'.join((clau[-8:-4], clau[-4:-2], clau[-2:]))
    im = Image.fromarray(im)
    im.save(os.path.join(SORTIDA, dia + '.webp'), quality=80, method=6)
    im.resize((1250, round(1250 * alt / ample)), Image.LANCZOS).save(os.path.join(SORTIDA, dia + '_1250.webp'), quality=78, method=6)
    return dia


def main():
    global GRAELLA
    GRAELLA = graella()
    os.makedirs(SORTIDA, exist_ok=True)
    totes = P.escenes()
    with Pool(4) as p:
        dies = sorted(p.map(foto, [(k, totes[k]) for k in DIES]))
    with open(os.path.join(P.ARREL, 'dades', 'clima', 'resum.json'), encoding='utf-8') as f:
        area = {z: v['total'] for z, v in json.load(f)['arees_km2'].items()}
    neu = collections.defaultdict(dict)
    with open(P.F_CSV, encoding='utf-8') as f:
        for r in csv.DictReader(f):
            neu[r['data']][r['zona']] = float(r['pct_nevat'])
    fotos = [{'data': d, 'pct': round(sum(v * area[z] for z, v in neu[d].items()) / sum(area[z] for z in neu[d]))} for d in dies]
    with open(os.path.join(SORTIDA, 'fotos.json'), 'w', encoding='utf-8') as f:
        json.dump(fotos, f)
        f.write('\n')
    print(fotos)


if __name__ == '__main__':
    main()
