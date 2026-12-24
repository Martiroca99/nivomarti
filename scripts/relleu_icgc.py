#!/usr/bin/env python3
"""On arriba el relleu de 5 m de l'ICGC, per al mapa 3D de prop (neu3d-tesseles.js).

El relleu fi no és al repositori: el navegador el demana a l'ICGC (Model d'elevacions del terreny de 5 x 5 m, CC BY 4.0,
en tessel·les Terrain-RGB). Acaba just al límit de Catalunya, on el mapa continua amb el Copernicus GLO-30. Aquest script
baixa el nivell 11 (28 m per píxel) i en desa un sol fitxer petit amb el pes de cada lloc:

  dades/relleu/icgc.webp   gris de 0 (només GLO-30) a 255 (només ICGC), en Web Mercator, un píxel cada 1/32 de tessel·la z14
  dades/relleu/index.json  clau «icgc»: {"z": 14, "x": primera columna, "y": primera fila, "n": 32}

El pes és 0 fins a VORA metres de l'última dada de l'ICGC (les tessel·les barregen píxels sense dada amb els veïns) i puja
suaument fins a 1 en els PAS metres següents. Així no hi ha cap graó a la frontera i no es demana cap peça buida.

  pip install numpy pillow scipy
  python scripts/relleu_icgc.py      (uns 150 fitxers, 45 MB; només cal repetir-ho si l'ICGC canvia el model)
"""
import io
import json
import math
import os
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt

URL = 'https://geoserveis.icgc.cat/servei/catalunya/contextmaps-terreny-5m-rgb/wmts/%d/%d/%d.png'
ARREL = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dades', 'relleu')
Z, X0, X1, Y0, Y1 = 11, 1026, 1042, 753, 761     # del Montsec a la costa i de l'Aran a Osona
N = 32                                           # píxels del fitxer per tessel·la de zoom 14
VORA, PAS = 60, 240                              # metres


def llegeix(xy):
    x, y = xy
    try:
        with urllib.request.urlopen(URL % (Z, x, y), timeout=60) as r:
            b = r.read()
            if r.headers.get('Content-Encoding') == 'gzip':
                import gzip
                b = gzip.decompress(b)
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return xy, np.zeros((512, 512), dtype=bool)
        raise
    a = np.asarray(Image.open(io.BytesIO(b)).convert('RGB'), dtype=np.int64)
    alt = (a[..., 0] * 65536 + a[..., 1] * 256 + a[..., 2]) * 0.1 - 10000
    return xy, alt > 0                           # -9999 = sense dada; el fons del mar tampoc no interessa


def main():
    hi = np.zeros(((Y1 - Y0 + 1) * 512, (X1 - X0 + 1) * 512), dtype=bool)
    with ThreadPoolExecutor(8) as ex:
        for (x, y), m in ex.map(llegeix, [(x, y) for x in range(X0, X1 + 1) for y in range(Y0, Y1 + 1)]):
            hi[(y - Y0) * 512:(y - Y0 + 1) * 512, (x - X0) * 512:(x - X0 + 1) * 512] = m
    hi[:2], hi[-2:], hi[:, :2], hi[:, -2:] = False, False, False, False    # fora del rectangle, res
    lat = math.degrees(math.atan(math.sinh(math.pi * (1 - (Y0 + Y1 + 1) / 2 ** Z))))
    pas = 40075016.686 * math.cos(math.radians(lat)) / 2 ** Z / 512
    d = distance_transform_edt(hi) * pas
    t = np.clip((d - VORA) / PAS, 0, 1)
    w = t * t * (3 - 2 * t)
    k = 512 // (N << (14 - Z))                   # píxels del nivell 11 per píxel del fitxer
    h, a = w.shape[0] // k, w.shape[1] // k
    # El mínim de cada bloc: interpolant entre píxels mai no es passa del que toca a la vora
    w = w.reshape(h, k, a, k).min(axis=(1, 3))
    im = np.rint(w * 255).astype(np.uint8)
    desti = os.path.join(ARREL, 'icgc.webp')
    Image.fromarray(np.dstack([im] * 3)).save(desti, 'WEBP', lossless=True, quality=100, method=6)
    cami = os.path.join(ARREL, 'index.json')
    with open(cami, encoding='utf-8') as f:
        idx = json.load(f)
    idx['icgc'] = {'z': 14, 'x': X0 << (14 - Z), 'y': Y0 << (14 - Z), 'n': N,
                   'font': "Model d'elevacions del terreny de 5 x 5 m, Institut Cartogràfic i Geològic de Catalunya (CC BY 4.0)"}
    with open(cami, 'w', encoding='utf-8') as f:
        json.dump(idx, f, ensure_ascii=False, separators=(',', ':'))
    print('%s: %d x %d, %.0f kB, %.0f %% amb relleu de 5 m' % (os.path.basename(desti), a, h, os.path.getsize(desti) / 1e3, (im == 255).mean() * 100))


if __name__ == '__main__':
    main()
