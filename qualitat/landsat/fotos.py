#!/usr/bin/env python3
"""Fotos Landsat del Pirineu, una per hivern, per al comparador de Clima -> img/landsat/

Color natural (vermell, verd i blau), arxiu públic de Google com passades.py, sense Earth Engine. Totes amb la mateixa
graella (60 m), el mateix ajust de llum i la mateixa òrbita, perquè només canviï el que hi havia a terra.
fotos.json porta el % nevat de cada dia (surt de passades.csv) i els límits i els noms de les zones, en píxels de la foto:
el web els dibuixa a sobre (landsat-fotos.js).

    pip install numpy rasterio shapely pillow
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
from rasterio.transform import from_origin
from rasterio.vrt import WarpedVRT
from rasterio.warp import transform_geom

SORTIDA = os.path.join(P.ARREL, 'img', 'landsat')
# Una foto per hivern, entre l'11 de gener i el 27 de març: la més propera al 5 de febrer amb un 93 % o més de l'àmbit a
# la vista, mirada a ull per descartar núvols sobre les zones. Falten 1986, 1999, 2004, 2006, 2008, 2011-2013 i 2016.
# De Landsat 7 (LE07), només fins al maig del 2003: després les imatges tenen franges buides.
DIES = ('LT05_198_19850205', 'LT05_198_19870315', 'LT05_198_19880214', 'LT05_198_19890131', 'LT05_198_19900219',
        'LT05_198_19910206', 'LT05_198_19920209', 'LT05_198_19930126', 'LT05_198_19940129', 'LT05_198_19950201',
        'LT05_198_19960119', 'LT05_198_19970206', 'LT05_198_19980209', 'LE07_198_20000122', 'LT05_198_20010217',
        'LE07_198_20020212', 'LE07_198_20030114', 'LT05_198_20050111', 'LT05_198_20070202', 'LT05_198_20090327',
        'LT05_198_20100314', 'LC08_198_20140309', 'LC08_198_20150208', 'LC08_198_20170317', 'LC08_198_20180131',
        'LC08_198_20190219', 'LC08_198_20200206', 'LC08_198_20210224')
RES, MARGE = 60, 3000
BLANC, GAMMA = 0.62, 1.7      # reflectància que es pinta blanca i corba de llum, iguals per a totes


# Punt on va el nom de cada zona, en píxels (triats a ull perquè no se solapin al mòbil)
NOMS = {
    'Aran - Franja Nord de la Pallaresa': ('Aran', 560, 330),
    'Ribagorçana - Vall Fosca': ('Ribagorçana', 390, 700),
    'Pallaresa': ('Pallaresa', 900, 640),
    'Perafita - Puigpedrós': ('Perafita', 1510, 870),
    'Vessant Nord del Cadí - Moixeró': ('Cadí-Moixeró', 1620, 1100),
    'Ter - Freser': ('Ter-Freser', 2190, 1040),
    'Prepirineu': ('Prepirineu', 1480, 1320),
}


def graella():
    """((alt, ample), transformació, zones): cada zona amb el nom curt, on va escrit i el contorn com a camí SVG."""
    with open(os.path.join(P.ARREL, 'dades', 'zones.geojson'), encoding='utf-8') as f:
        geoms = {z['properties']['nom']: sg.shape(transform_geom('EPSG:4326', P.CRS, z['geometry'])) for z in json.load(f)['features']}
    v = np.array([g.bounds for g in geoms.values()])
    x0, y0, x1, y1 = v[:, 0].min() - MARGE, v[:, 1].min() - MARGE, v[:, 2].max() + MARGE, v[:, 3].max() + MARGE
    zones = []
    for nom, g in geoms.items():
        punts = [(round((x - x0) / RES), round((y1 - y) / RES)) for x, y in g.simplify(RES).exterior.coords]
        curt, x, y = NOMS[nom]
        zones.append({'nom': curt, 'x': x, 'y': y, 'd': 'M' + 'L'.join('%d %d' % p for p in punts[:-1]) + 'Z'})
    return (int((y1 - y0) / RES), int((x1 - x0) / RES)), from_origin(x0, y1, RES, RES), zones


def foto(arg):
    clau, camins = arg
    (alt, ample), T, _ = GRAELLA
    a = np.zeros((3, alt, ample), 'float32')
    cremat = np.zeros(a.shape, bool)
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
            nou = (a[j] == 0) & (d > 0)
            a[j] = np.where(nou, q, a[j])
            cremat[j] |= nou & (d >= 250) & (not clau.startswith('LC08'))
    # Landsat 5 i 7 no distingeixen res més clar que 255: al març la neu hi queda curta de blau i surt groga.
    # On una banda ha arribat al màxim, pren el valor de la banda més clara
    a = np.where(cremat, a.max(axis=0), a)
    # La llum que afegeix l'aire (sobretot al blau): es resta el valor dels punts més foscos de cada banda
    fosc = np.percentile(a.reshape(3, -1), 1, axis=1)[:, None, None]
    im = (np.clip((a - fosc) / (BLANC - fosc), 0, 1) ** (1 / GAMMA) * 255).astype('uint8').transpose(1, 2, 0)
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
    with Pool(6) as p:
        dies = sorted(p.map(foto, [(k, totes[k]) for k in DIES]))
    with open(os.path.join(P.ARREL, 'dades', 'clima', 'resum.json'), encoding='utf-8') as f:
        area = {z: v['total'] for z, v in json.load(f)['arees_km2'].items()}
    neu = collections.defaultdict(dict)
    with open(P.F_CSV, encoding='utf-8') as f:
        for r in csv.DictReader(f):
            neu[r['data']][r['zona']] = float(r['pct_nevat'])
    fotos = [{'data': d, 'pct': round(sum(v * area[z] for z, v in neu[d].items()) / sum(area[z] for z in neu[d]))} for d in dies]
    with open(os.path.join(SORTIDA, 'fotos.json'), 'w', encoding='utf-8') as f:
        json.dump({'mida': GRAELLA[0][::-1], 'zones': GRAELLA[2], 'fotos': fotos}, f, ensure_ascii=False)
        f.write('\n')
    print(fotos)


if __name__ == '__main__':
    main()
