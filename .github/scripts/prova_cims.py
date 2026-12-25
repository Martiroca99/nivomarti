"""Altitud dels cims del mapa 3D (dades/cims.json, d'OpenStreetMap) contra el relleu de 30 m: si s'aparten més de 300 m, l'altitud
és un error de qui la va escriure (el 25-12-2026 n'hi havia tres: Puig d'en Vidal, 2.392 m on n'hi ha 1.297). Els altres 3.373 cims
s'hi aparten 206 m com a molt, i són agulles que el relleu suavitza. Es corregeix a CORRECCIONS de scripts/cims_osm.py.

python3 .github/scripts/prova_cims.py   (cal: pip install numpy Pillow)
"""
import json
import os
import sys

import numpy as np
from PIL import Image

ARREL = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
RELLEU = os.path.join(ARREL, 'dades', 'relleu')
MARGE = 300     # m
VORA = 2        # cel·les al voltant del punt: OpenStreetMap pot tenir el cim uns metres al costat

idx = json.load(open(os.path.join(RELLEU, 'index.json'), encoding='utf-8'))
peces = {}


def peca(f, c):
    if (f, c) not in peces:
        nom = os.path.join(RELLEU, 'r_%d_%d.webp' % (f, c))
        a = np.asarray(Image.open(nom).convert('RGB')).astype(int) if os.path.exists(nom) else None
        peces[f, c] = None if a is None else a[..., 0] * 256 + a[..., 1]
    return peces[f, c]


def relleu(lat, lon):
    x, y = int((lon - idx['oest']) / idx['pas_lon']), int((idx['nord'] - lat) / idx['pas_lat'])
    P, vals = idx['peca'], []
    for i in range(y - VORA, y + VORA + 1):
        for j in range(x - VORA, x + VORA + 1):
            p = peca(i // P, j // P)
            if p is not None and i % P < p.shape[0] and j % P < p.shape[1]:
                vals.append(p[i % P, j % P])
    return int(max(vals)) if vals else None


cims = [c for c in json.load(open(os.path.join(ARREL, 'dades', 'cims.json'), encoding='utf-8'))['cims'] if c[3] is not None]
mal, mirats = [], 0
for nom, lat, lon, alt in cims:
    r = relleu(lat, lon)
    if r:
        mirats += 1
        if abs(alt - r) > MARGE:
            mal.append('%s (%.4f, %.4f): %d m, i el relleu hi dona %d m' % (nom, lat, lon, alt, r))
for m in mal:
    print('::error::' + m)
print('cims: %d comparats amb el relleu, %d problemes' % (mirats, len(mal)))
sys.exit(1 if mal or mirats < 3000 else 0)
