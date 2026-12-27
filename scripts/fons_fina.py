#!/usr/bin/env python3
"""On l'ortofoto de l'ICGC té detall de debò fora de Catalunya, i on la foto pròpia ja la tapa: img/fons-regions/fina.json.

El mapa 3D (neu3d.js, capa «foto-fina») hi posa el detall de l'ortofoto amb els colors de la foto pròpia (fons_regions.py). Més enllà
d'on arriba l'ortofoto fina, el servei estira una foto de 10 m fins al zoom 17 i a partir del 18 torna rajoles transparents: això diu
fins on n'hi ha. Dues llistes de cel·les del zoom 12, per files: {"y": [[x0, x1], ...]}, extrems inclosos.

    detall   les cinc rajoles de prova del zoom 18 (el centre i els quatre quarts) hi són
    opac     la foto pròpia la tapa sencera: l'ortofoto de sota no es veuria i no cal baixar-la

    python scripts/fons_fina.py        (uns 3.000 fitxers petits; s'ha de refer només si canvia fons_regions.py o l'ortofoto)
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
    detall = cel - {prova[t] for t, v in res.items() if not v}
    with open(os.path.join(FOTOS, 'fina.json'), 'w', encoding='utf-8') as f:
        json.dump({'detall': files(detall), 'opac': files(opac)}, f, separators=(',', ':'))
    print('cel·les', len(cel), '· amb detall', len(detall), '· tapades', len(opac))


if __name__ == '__main__':
    main()
