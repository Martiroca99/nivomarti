#!/usr/bin/env python3
"""Versions reduïdes del relleu per al mapa 3D (neu3d-tesseles.js).

El relleu del web (dades/relleu/r_FILA_COL.webp, Copernicus GLO-30, ~30 m) és en 69 peces. De lluny, una sola tessel·la
del mapa les tapa gairebé totes: en obrir «Neu en 3D» es baixaven totes (7,6 MB). Aquest script en fa tres nivells
reduïts (1/2, 1/4 i 1/16), amb la mitjana de cada bloc de píxels i la mateixa codificació (altitud = R*256 + G).

  dades/relleu/nF_FILA_COL.webp   F = factor de reducció; peces de 512 px, com les originals
  dades/relleu/index.json         clau «nivells»: {"2": [peces], "4": [...], "16": [...]}

El mateix per a les peces de més enllà, a dades/relleu/regions/ i dades/relleu/oest/ (scripts/relleu_regions.py): el mapa 3D hi omple el que
queda fora del primer rectangle.

Només serveixen per dibuixar el relleu de lluny. Els perfils de ruta, els pendents i les altituds fan servir sempre
les peces originals. Cal tornar-lo a executar si canvien les peces r_*.webp. Necessita numpy i Pillow.

  python scripts/relleu_nivells.py              escriu els fitxers
  python scripts/relleu_nivells.py --comprova   només mira que siguin els que tocarien (surt amb error si no)
"""
import json
import os
import sys

import numpy as np
from PIL import Image

ARREL = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dades', 'relleu')
FACTORS = (2, 4, 16)
CARPETES = ('', 'regions', 'oest')


def llegeix(cami):
    a = np.asarray(Image.open(cami).convert('RGB'), dtype=np.int32)
    return a[..., 0] * 256 + a[..., 1]


def graella(idx, carpeta):
    """Tota la graella de 30 m; 0 on no hi ha dada."""
    p = idx['peca']
    g = np.zeros((idx['alt'], idx['ample']), dtype=np.int32)
    for k in idx['peces']:
        f, c = (int(x) for x in k.split('_'))
        a = llegeix(os.path.join(carpeta, 'r_' + k + '.webp'))
        d = g[f * p:f * p + a.shape[0], c * p:c * p + a.shape[1]]
        d[...] = a[:d.shape[0], :d.shape[1]]
    return g


def redueix(g, f):
    """Mitjana de cada bloc de f × f, només amb els píxels que tenen dada; 0 si en tenen menys de la meitat."""
    h, w = -(-g.shape[0] // f), -(-g.shape[1] // f)
    e = np.zeros((h * f, w * f), dtype=np.int64)
    e[:g.shape[0], :g.shape[1]] = g
    b = e.reshape(h, f, w, f)
    n = (b > 0).sum(axis=(1, 3))
    s = b.sum(axis=(1, 3))
    return np.where(n * 2 >= f * f, np.rint(s / np.maximum(n, 1)), 0).astype(np.int32)


def fes(nom, comprova):
    """Els nivells d'una carpeta. Torna els noms dels fitxers que no coincideixen (si només es comprova)."""
    carpeta = os.path.join(ARREL, nom)
    cami = os.path.join(carpeta, 'index.json')
    with open(cami, encoding='utf-8') as fi:
        idx = json.load(fi)
    g, p = graella(idx, carpeta), idx['peca']
    nivells, malament, total = {}, [], 0
    for f in FACTORS:
        r = redueix(g, f)
        nivells[str(f)] = []
        for y in range(0, r.shape[0], p):
            for x in range(0, r.shape[1], p):
                t = r[y:y + p, x:x + p]
                if not t.any():
                    continue
                k = '%d_%d' % (y // p, x // p)
                nivells[str(f)].append(k)
                desti = os.path.join(carpeta, 'n%d_%s.webp' % (f, k))
                if comprova:
                    if not os.path.exists(desti) or not np.array_equal(llegeix(desti), t):
                        malament.append(os.path.join(nom, os.path.basename(desti)))
                    continue
                im = np.zeros(t.shape + (3,), dtype=np.uint8)
                im[..., 0], im[..., 1] = t >> 8, t & 255
                Image.fromarray(im).save(desti, 'WEBP', lossless=True, quality=100, method=6, exact=True)
                total += os.path.getsize(desti)
    if comprova:
        if idx.get('nivells') != nivells:
            malament.append(os.path.join(nom, 'index.json'))
        return malament
    idx['nivells'] = nivells
    with open(cami, 'w', encoding='utf-8') as fo:
        json.dump(idx, fo, ensure_ascii=False, separators=(',', ':'))
    print('Relleu reduït %s: %d fitxers, %.2f MB' % (nom or 'principal', sum(len(v) for v in nivells.values()), total / 1e6))
    return []


def main():
    comprova = '--comprova' in sys.argv
    malament = [m for nom in CARPETES for m in fes(nom, comprova)]
    if comprova:
        print('Relleu reduït: ' + ('correcte' if not malament else 'NO coincideix: ' + ', '.join(malament)))
    sys.exit(1 if malament else 0)


if __name__ == '__main__':
    main()
