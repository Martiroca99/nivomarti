#!/usr/bin/env python3
"""Foto de tot el Pirineu en un sol fitxer, per posar-la a sota del mapa 3D: img/fons-regions/pirineu.webp.

Al mapa 3D, quan et mous, l'ortofoto fina triga a arribar. Aquesta foto (uns 220 m per píxel) es baixa un cop i hi és sempre: mentre
la fina no arriba, es veu borrosa però no desapareix. Ha de ser lleugera (menys de 100 kB): es demana mentre el mapa s'obre. Dins de Catalunya és l'ortofoto de l'ICGC; a fora, la foto pròpia de Sentinel-2
de scripts/fons_regions.py, que ja és al web. On no n'hi ha cap de les dues, transparent.

    python scripts/foto_pirineu.py

Els límits (oest, sud, est, nord) que escriu són els de FOTO_PIRINEU, a neu3d.js. Només cal tornar-la a fer si canvien aquestes fotos.
"""
import io
import math
import os
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image

ARREL = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'img', 'fons-regions')
ICGC = 'https://geoserveis.icgc.cat/servei/catalunya/mapa-base/wmts/orto/MON3857NW/{}/{}/{}.png'
Z, X0, X1, Y0, Y1 = 10, 508, 521, 375, 379
# Fora de Catalunya el servei de l'ICGC hi posa una altra foto: només se n'agafa des d'aquesta columna i per sota d'aquestes files, la segona, al nord-est
OEST, NORD, EST_NORD = 1496, 256, (3106, 841)


def rajola(xy):
    with urllib.request.urlopen(ICGC.format(Z, *xy), timeout=60) as r:
        return xy, Image.open(io.BytesIO(r.read())).convert('RGB')


def main():
    mida = ((X1 - X0 + 1) * 256, (Y1 - Y0 + 1) * 256)
    totes = [(x, y) for x in range(X0, X1 + 1) for y in range(Y0, Y1 + 1)]
    icgc = Image.new('RGB', mida)
    with ThreadPoolExecutor(6) as fils:
        for (x, y), im in fils.map(rajola, totes):
            icgc.paste(im, ((x - X0) * 256, (y - Y0) * 256))
    alfa = np.full((mida[1], mida[0]), 255, np.uint8)
    alfa[:, :OEST] = 0
    alfa[:EST_NORD[1], EST_NORD[0]:] = 0
    alfa[:NORD] = 0
    foto = icgc.convert('RGBA')
    foto.putalpha(Image.fromarray(alfa))
    for nom in ('entorn', 'regions', 'andorra'):
        capa = Image.new('RGBA', mida)
        for x, y in totes:
            f = os.path.join(ARREL, nom, str(Z), str(x), f'{y}.webp')
            if os.path.exists(f):
                capa.paste(Image.open(f).convert('RGBA').resize((256, 256)), ((x - X0) * 256, (y - Y0) * 256))
        foto = Image.alpha_composite(foto, capa)
    desti = os.path.join(ARREL, 'pirineu.webp')
    foto = foto.resize((mida[0] // 2, mida[1] // 2), Image.LANCZOS)
    foto.save(desti, quality=52, method=6)
    n = 2 ** Z
    lat = lambda y: math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / n))))
    print(foto.size, os.path.getsize(desti) // 1024, 'kB', [X0 / n * 360 - 180, lat(Y1 + 1), (X1 + 1) / n * 360 - 180, lat(Y0)])


if __name__ == '__main__':
    main()
