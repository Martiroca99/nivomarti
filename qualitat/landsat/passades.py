#!/usr/bin/env python3
"""Neu de cada passada Landsat (1984-2021) per zona, sense Earth Engine.

Llegeix l'arxiu públic de Google (gs://gcp-public-data-landsat, nivell 1, Col·lecció 1: acaba el 2021), només les
finestres que cauen dins l'àmbit, i desa qualitat/landsat/passades.csv: per a cada passada i zona, quina part es veu
i quina part és nevada (la part tapada de cada franja de 100 m es comporta com la part vista, com al web).

Regla de neu: la de scripts/actualitza_neu.py sobre reflectància a dalt de l'atmosfera, amb un sol canvi: el llindar
d'NDSI de la neu a l'ombra passa de 0,6 a 0,7. Amb 0,6, Landsat veia 1,6 punts més de neu que Sentinel-2 el mateix dia
(16 dies); amb 0,7, 0,6 punts.

    pip install numpy rasterio shapely
    python qualitat/landsat/passades.py                      # totes (~800 passades útils de 1.745; uns 20 min)
    python qualitat/landsat/passades.py LC08_198_20180131    # només aquestes: les compara amb el CSV i no desa res
"""
import collections
import csv
import json
import os
import re
import sys
import urllib.parse
import urllib.request
from multiprocessing import Pool

import numpy as np
import rasterio
import shapely.geometry as sg
from rasterio.features import rasterize
from rasterio.transform import from_origin
from rasterio.vrt import WarpedVRT
from rasterio.warp import Resampling, reproject, transform_geom
from rasterio.windows import Window

AQUI = os.path.dirname(os.path.abspath(__file__))
ARREL = os.path.dirname(os.path.dirname(AQUI))
F_CSV = os.path.join(AQUI, 'passades.csv')
G = 'https://storage.googleapis.com/gcp-public-data-landsat/'
LLISTA = 'https://storage.googleapis.com/storage/v1/b/gcp-public-data-landsat/o?'
# Òrbita 198: veu el 97 % de l'àmbit. 199: la part oest. La 197 només en veu un 15 % i no arriba al mínim.
ORBITES = ('198/030', '198/031', '199/030', '199/031')
SENSORS = ('LT04', 'LT05', 'LE07', 'LC08')
CRS, RES = 'EPSG:32631', 30
COTA_MIN, COTA_MAX, PAS, N_FR = 1000, 3200, 100, 22
OMBRA_NDSI = 0.7                # al web (Sentinel-2) és 0,6
MIN_DINS, MIN_VIST = 0.2, 0.15  # part de l'àmbit dins la imatge i sense núvols perquè valgui la pena baixar les bandes
MIN_ZONA = 0.5                  # part de la zona que s'ha de veure

os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif,.TIF',
                  GDAL_HTTP_MAX_RETRY='5', GDAL_HTTP_RETRY_DELAY='2', CPL_VSIL_CURL_CHUNK_SIZE='1048576')


class Base:
    """Graella de 30 m alineada amb Landsat: zona, franja, bosc i aigua de cada píxel de l'àmbit (1.000-3.200 m)."""

    def __init__(self):
        with open(os.path.join(ARREL, 'dades', 'zones.geojson'), encoding='utf-8') as f:
            z = json.load(f)
        self.noms = [f['properties']['nom'] for f in z['features']]
        geoms = [transform_geom('EPSG:4326', CRS, f['geometry']) for f in z['features']]
        v = np.array([sg.shape(g).bounds for g in geoms])
        x0, y1 = np.floor(v[:, 0].min() / RES) * RES - 15, np.ceil(v[:, 3].max() / RES) * RES + 15
        self.forma = (int((y1 - v[:, 1].min()) / RES) + 2, int((v[:, 2].max() - x0) / RES) + 2)
        self.T = from_origin(x0, y1, RES, RES)
        zona = np.zeros(self.forma, 'uint8')
        for i, g in enumerate(geoms, 1):
            zona = np.maximum(zona, rasterize([(g, i)], out_shape=self.forma, transform=self.T, dtype='uint8'))
        dem = np.zeros(self.forma, 'float32')
        for e in ('000', '001', '002'):
            n = 'Copernicus_DSM_COG_10_N42_00_E%s_00_DEM' % e
            d = self.reprojecta('https://copernicus-dem-30m.s3.amazonaws.com/%s/%s.tif' % (n, n), Resampling.bilinear, 'float32')
            dem = np.where(d > 0, d, dem)
        wc = self.reprojecta('https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/'
                             'ESA_WorldCover_10m_2021_v200_N42E000_Map.tif', Resampling.mode, 'uint8')
        self.idx = np.flatnonzero(((dem > COTA_MIN) & (dem <= COTA_MAX) & (zona > 0)).ravel())
        fr = np.clip(np.ceil((dem.ravel()[self.idx] - COTA_MIN) / PAS).astype(int) - 1, 0, N_FR - 1)
        self.clau = (zona.ravel()[self.idx].astype(int) - 1) * N_FR + fr
        self.bosc, self.aigua = wc.ravel()[self.idx] == 10, wc.ravel()[self.idx] == 80
        self.area = self.compta(np.ones(len(self.idx), bool))

    def reprojecta(self, url, metode, tipus):
        o = np.zeros(self.forma, tipus)
        with rasterio.open('/vsicurl/' + url) as s:
            reproject(rasterio.band(s, 1), o, dst_transform=self.T, dst_crs=CRS, resampling=metode)
        return o

    def compta(self, m):
        return np.bincount(self.clau[m], minlength=len(self.noms) * N_FR).reshape(len(self.noms), N_FR)

    def llegeix(self, cami):
        with rasterio.open('/vsicurl/' + G + cami) as s:
            if s.crs.to_epsg() == 32631:
                c, f = round((self.T.c - s.transform.c) / RES), round((s.transform.f - self.T.f) / RES)
                a = s.read(1, window=Window(c, f, self.forma[1], self.forma[0]), boundless=True, fill_value=0)
            else:
                with WarpedVRT(s, crs=CRS, transform=self.T, width=self.forma[1], height=self.forma[0],
                               resampling=Resampling.nearest) as v:
                    a = v.read(1)
        return a.ravel()[self.idx]


def es_neu(verd, vermell, nir, swir, bosc, aigua):
    ndsi = (verd - swir) / np.maximum(verd + swir, 1e-6)
    general = (ndsi >= np.where(bosc, 0.4, 0.5)) & (nir > 0.11)
    barreja = (ndsi >= 0.4) & (vermell > 0.2)
    ombra = (ndsi >= OMBRA_NDSI) & (nir > 0.04) & (verd > 0.03) & ~aigua
    profunda = (ndsi >= 0.88) & (swir <= 0.006) & (verd >= 0.04) & ~aigua
    return general | barreja | ombra | profunda


def escenes():
    """{'LT05_198_19950116': [camins]}: les escenes de precisió (L1TP) de novembre a maig, la versió més nova de cada una."""
    p = collections.defaultdict(dict)
    for s in SENSORS:
        for o in ORBITES:
            pagina = None
            while True:
                q = {'prefix': '%s/01/%s/' % (s, o), 'delimiter': '/', 'maxResults': 1000}
                if pagina:
                    q['pageToken'] = pagina
                with urllib.request.urlopen(LLISTA + urllib.parse.urlencode(q), timeout=60) as r:
                    r = json.load(r)
                for cami in r.get('prefixes', []):
                    n = cami.split('/')[-2].split('_')
                    mes = int(n[3][4:6])
                    if n[1] != 'L1TP' or 5 < mes < 11:
                        continue
                    k = '%s_%s_%s' % (n[0], n[2][:3], n[3])
                    if n[2] not in p[k] or n[4] > p[k][n[2]].split('/')[-2].split('_')[4]:
                        p[k][n[2]] = cami
                pagina = r.get('nextPageToken')
                if not pagina:
                    break
    return {k: [v[f] for f in sorted(v)] for k, v in p.items()}


def calcula(arg):
    clau, camins = arg
    b, n_px = BASE, len(BASE.idx)
    bandes = (3, 4, 5, 6) if clau.startswith('LC08') else (2, 3, 4, 5)       # verd, vermell, infraroig proper, SWIR
    qa, origen = np.zeros(n_px, 'uint16'), np.zeros(n_px, 'uint8')
    for i, c in enumerate(camins, 1):
        q = b.llegeix(c + c.split('/')[-2] + '_BQA.TIF')
        m = (origen == 0) & (q > 0) & ((q & 1) == 0)
        qa[m], origen[m] = q[m], i
    dins, nuvol = origen > 0, (qa >> 4) & 1 == 1
    if dins.mean() < MIN_DINS or (dins & ~nuvol).mean() < MIN_VIST:
        return clau, []
    x = np.zeros((4, n_px), 'float32')
    for i, c in enumerate(camins, 1):
        m = origen == i
        if not m.any():
            continue
        n = c.split('/')[-2]
        with urllib.request.urlopen(G + c + n + '_MTL.txt', timeout=60) as r:
            mtl = r.read().decode()

        def valor(camp):
            return float(re.search(r'\b%s = (\S+)' % camp, mtl)[1])
        sol = np.sin(np.radians(valor('SUN_ELEVATION')))
        for j, banda in enumerate(bandes):
            d = b.llegeix('%s%s_B%d.TIF' % (c, n, banda))
            dins &= ~(m & (d == 0))
            x[j][m] = (d[m] * valor('REFLECTANCE_MULT_BAND_%d' % banda) + valor('REFLECTANCE_ADD_BAND_%d' % banda)) / sol
    vist = dins & ~nuvol
    n_vist, n_neu = b.compta(vist), b.compta(vist & es_neu(*x, b.bosc, b.aigua))
    return clau, files(clau, n_vist, n_neu, b)


def files(clau, n_vist, n_neu, b):
    s, _, d = clau.split('_')
    out = []
    for i, nom in enumerate(b.noms):
        part = n_vist[i].sum() / b.area[i].sum()
        if part < MIN_ZONA:
            continue
        hi_ha = np.flatnonzero(n_vist[i])
        p = np.interp(np.arange(N_FR), hi_ha, n_neu[i][hi_ha] / n_vist[i][hi_ha])
        out.append(['%s-%s-%s' % (d[:4], d[4:6], d[6:]), s, nom, round(100 * part), round(100 * float((p * b.area[i]).sum() / b.area[i].sum()), 1)])
    return out


def main():
    global BASE
    BASE = Base()
    tot = escenes()
    demanades = sys.argv[1:]
    feina = [(k, v) for k, v in sorted(tot.items()) if not demanades or k in demanades]
    print('%d passades' % len(feina), flush=True)
    taula = []
    with Pool(min(12, len(feina))) as p:
        for i, (k, f) in enumerate(p.imap_unordered(calcula, feina), 1):
            taula += f
            if i % 50 == 0:
                print(i, flush=True)
    taula.sort()
    if demanades:
        with open(F_CSV, encoding='utf-8') as f:
            desat = {tuple(r[:3]): r[3:] for r in list(csv.reader(f))[1:]}
        malament = [(r, desat.get(tuple(r[:3]))) for r in taula if desat.get(tuple(r[:3])) != [str(r[3]), str(r[4])]]
        print('%d files comparades, %d de diferents' % (len(taula), len(malament)))
        for r in malament:
            print('  ', *r)
        sys.exit(1 if malament else 0)
    with open(F_CSV, 'w', encoding='utf-8', newline='') as f:
        w = csv.writer(f, lineterminator='\n')
        w.writerow(['data', 'satellit', 'zona', 'pct_vist', 'pct_nevat'])
        w.writerows(taula)
    print('Desat %s (%d files)' % (F_CSV, len(taula)))


if __name__ == '__main__':
    main()
