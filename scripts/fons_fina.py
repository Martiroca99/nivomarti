#!/usr/bin/env python3
"""On hi ha una ortofoto amb detall de debò fora de Catalunya, i on la foto pròpia ja tapa la de l'ICGC: img/fons-regions/fina.json.

El mapa 3D (neu3d.js, capa «foto-fina») hi posa el detall de l'ortofoto amb els colors de la foto pròpia (fons_regions.py). A l'Aragó i
Navarra, el de la de l'ICGC, que hi porta la de l'IGN espanyol a 25 cm; més enllà el servei estira una foto de 10 m fins al zoom 17 i a
partir del 18 torna rajoles transparents: això diu fins on n'hi ha. A França, el de la BD ORTHO de l'IGN francès, a 20 cm, que és blanca
fora del país. Tres llistes de cel·les del zoom 12, per files: {"y": [[x0, x1], ...]}, extrems inclosos.

    detall   les cinc rajoles de prova del zoom 18 de l'ICGC (el centre i els quatre quarts) hi són. I a Andorra, on la francesa no arriba a tot
             arreu, també les cel·les que l'ICGC té a mitges: la resta, amb la foto de 10 m, que val més que quedar-se de cop sense gra
    ign      la BD ORTHO hi té imatge, ni que sigui en un tros (la resta, el treballador ho veu píxel a píxel)
    opac     la foto pròpia la tapa sencera: l'ortofoto de sota no es veuria i no cal baixar-la

    python scripts/fons_fina.py        (uns 4.000 fitxers petits; s'ha de refer només si canvia fons_regions.py o l'ortofoto)
"""
import io
import json
import os
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FOTOS = os.path.join(ARREL, 'img', 'fons-regions')
ORTO = 'https://geoserveis.icgc.cat/servei/catalunya/mapa-base/wmts/orto/MON3857NW/%d/%d/%d.png'
IGN = ('https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal'
       '&TILEMATRIXSET=PM&FORMAT=image/jpeg&TILEMATRIX=%d&TILECOL=%d&TILEROW=%d')


def alfa(nom, z, x, y):
    """Alfa de la foto pròpia a la cel·la, a 512 píxels (el nivell més fi que hi hagi)."""
    f = os.path.join(FOTOS, nom, str(z), str(x), str(y) + '.webp')
    return np.asarray(Image.open(f).convert('RGBA'))[..., 3] if os.path.exists(f) else np.zeros((512, 512), np.uint8)


def hi_es(x, y):
    """La rajola del zoom 18 té imatge?"""
    for i in range(4):
        try:
            with urllib.request.urlopen(ORTO % (18, x, y), timeout=30) as r:
                b = r.read()
            return np.asarray(Image.open(io.BytesIO(b)).convert('RGBA'))[..., 3].min() > 0
        except OSError as e:
            if getattr(e, 'code', 0) == 404:
                return False
            time.sleep(2 * (i + 1))
    raise SystemExit('sense resposta: %d/%d' % (x, y))


def part_ign(x, y):
    """Quina part de la rajola del zoom 13 de la BD ORTHO té imatge? Fora de França és blanca (al zoom 12 i de més lluny, no: hi porta una altra foto)."""
    for i in range(4):
        try:
            with urllib.request.urlopen(IGN % (13, x, y), timeout=30) as r:
                b = r.read()
            return (np.asarray(Image.open(io.BytesIO(b)).convert('RGB')).min(axis=2) < 250).mean()
        except OSError as e:
            if getattr(e, 'code', 0) == 404:
                return 0
            time.sleep(2 * (i + 1))
    raise SystemExit('sense resposta de l\'IGN: %d/%d' % (x, y))


def files(cel):
    fora = {}
    for x, y in sorted(cel, key=lambda c: (c[1], c[0])):
        f = fora.setdefault(str(y), [])
        if f and f[-1][1] == x - 1:
            f[-1][1] = x
        else:
            f.append([x, x])
    return fora


def main():
    with open(os.path.join(FOTOS, 'llista.json'), encoding='utf-8') as f:
        ll = json.load(f)
    cel = {tuple(map(int, c.split('/'))) for n in ('regions', 'andorra') for c in ll[n]['12']}
    cel |= {(2 * x + i, 2 * y + j) for x, y in (map(int, c.split('/')) for c in ll['entorn']['11']) for i in (0, 1) for j in (0, 1)}
    opac = set()
    for x, y in cel:
        a = np.maximum(alfa('regions', 12, x, y), alfa('andorra', 12, x, y)).astype(int)
        e = alfa('entorn', 11, x >> 1, y >> 1)[(y & 1) * 256:(y & 1) * 256 + 256, (x & 1) * 256:(x & 1) * 256 + 256]
        if np.maximum(a, np.kron(e, np.ones((2, 2), int))).min() >= 254:
            opac.add((x, y))
    prova = {(x * 64 + i, y * 64 + j): (x, y) for x, y in cel for i, j in ((32, 32), (12, 12), (52, 12), (12, 52), (52, 52))}
    with ThreadPoolExecutor(6) as p:
        res = dict(zip(prova, p.map(lambda t: hi_es(*t), prova)))
        quarts = [(2 * x + i, 2 * y + j) for x, y in sorted(cel) for i in (0, 1) for j in (0, 1)]
        part = dict(zip(quarts, p.map(lambda c: part_ign(*c), quarts)))
    ign = {(x >> 1, y >> 1) for (x, y), v in part.items() if v > 0.002}
    coixes = {(x >> 1, y >> 1) for (x, y), v in part.items() if v < 0.998}
    detall = cel - {prova[t] for t, v in res.items() if not v} | {tuple(map(int, c.split('/'))) for c in ll['andorra']['12']} & coixes
    with open(os.path.join(FOTOS, 'fina.json'), 'w', encoding='utf-8') as f:
        json.dump({'detall': files(detall), 'ign': files(ign), 'opac': files(opac)}, f, separators=(',', ':'))
    print('cel·les', len(cel), '· amb detall de l\'ICGC', len(detall), '· de l\'IGN francès', len(ign), '· tapades', len(opac))


if __name__ == '__main__':
    main()
