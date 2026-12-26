"""Altitud dels cims del mapa 3D (dades/cims.json i cims_regions.json, d'OpenStreetMap) contra el relleu de 30 m: si s'aparten més de 300 m, l'altitud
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
AGULLES = {"Grande aiguille d'Ansabère"}      # 2.377 m: una agulla que el relleu de 30 m suavitza (al Pic d'Ansabère, al costat, 2.371 m)
VORA = 2        # cel·les al voltant del punt: OpenStreetMap pot tenir el cim uns metres al costat

def comparador(carpeta):
    """Funció que dona l'altitud del relleu d'una carpeta al voltant d'un punt, o None si no hi arriba."""
    dir_ = os.path.join(RELLEU, carpeta)
    idx, peces = json.load(open(os.path.join(dir_, 'index.json'), encoding='utf-8')), {}

    def peca(f, c):
        if (f, c) not in peces:
            nom = os.path.join(dir_, 'r_%d_%d.webp' % (f, c))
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
    return relleu


mal, mirats = [], {}
for fitxer, carpetes in (('cims.json', ['']), ('cims_regions.json', ['', 'regions', 'oest'])):     # el segon, els de les altres regions
    fonts = [comparador(c) for c in carpetes]
    cims = [c for c in json.load(open(os.path.join(ARREL, 'dades', fitxer), encoding='utf-8'))['cims'] if c[3] is not None]
    mirats[fitxer] = 0
    for nom, lat, lon, alt in cims:
        r = next((x for x in (f(lat, lon) for f in fonts) if x), None)
        if r:
            mirats[fitxer] += 1
            if abs(alt - r) > MARGE and nom not in AGULLES:
                mal.append('%s (%.4f, %.4f): %d m, i el relleu hi dona %d m' % (nom, lat, lon, alt, r))
for m in mal:
    print('::error::' + m)
print('cims: %s comparats amb el relleu, %d problemes' % (mirats, len(mal)))
sys.exit(1 if mal or mirats['cims.json'] < 3000 or mirats['cims_regions.json'] < 2000 else 0)
