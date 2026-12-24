#!/usr/bin/env python3
"""On hi havia neu a cada punt, setmana a setmana, els hiverns ja acabats (dades/gruix/vist/). El llegeix gruix-evolucio.js per refer al
navegador el gruix d'un punt en un altre hivern amb la mateixa regla que el mapa d'un dia passat. No fa servir Earth Engine.

  python scripts/gruix_vist.py            refà les peces si hi ha un hivern nou o si han canviat els mapes setmanals (actualitza.yml)

Surt dels mapes setmanals del satèl·lit (dades/timelapse/ i andorra/dades/timelapse/), a la mateixa graella que «Reprodueix la temporada».
Baixar els de cinc hiverns per mirar un sol punt serien uns 3 MB: aquí van partits en peces de T x T píxels, i per a un punt se'n baixa una de
menys de 25 kB.

  index.json          {"T", "signatura", "regions": {"cat" | "and": {"limits", "mida": [amplada, alçada], "mapes": {"2021": [dates]}, "peces": ["fila_columna"]}}}
  cat_F_C.png         un bit per píxel: 1 si el mapa hi veia neu, clapes o núvol (com «vist» de gruix.js), 0 si no. Els mapes van l'un sota
                      l'altre, en l'ordre de l'índex: el píxel (x, y) del mapa n és a la fila n·T + y
"""
import datetime as dt
import glob
import hashlib
import json
import os

import numpy as np
from PIL import Image

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SORTIDA = os.path.join(ARREL, 'dades', 'gruix', 'vist')
PRIMERA, T = 2021, 50       # abans del novembre del 2021 no hi ha gruix comparable (scripts/gruix_dies.py)
REGIONS = {'cat': '', 'and': 'andorra'}


def temporada(d):
    return d.year - (d.month < 8)


def mapes(carpeta, fins):
    """[(temporada, data, fitxer)] dels hiverns acabats, sense els que el web amaga, i els límits."""
    j = json.load(open(os.path.join(ARREL, carpeta, 'dades', 'timelapse', 'index.json'), encoding='utf-8'))
    return [(a, x['d'], os.path.join(ARREL, carpeta, x['f'])) for a in range(PRIMERA, fins) for x in j['temporades'].get(str(a), [])
            if x.get('f') and not x.get('amaga')], j['limits']


def signatura(tots):
    h = hashlib.sha1(b'1')
    for _, d, f in tots:
        h.update(d.encode() + open(f, 'rb').read())
    return h.hexdigest()[:12]


def main():
    fins = temporada(dt.date.today())
    M = {r: mapes(c, fins) for r, c in REGIONS.items()}
    sig, f = signatura([x for m, _ in M.values() for x in m]), os.path.join(SORTIDA, 'index.json')
    if os.path.exists(f) and json.load(open(f, encoding='utf-8'))['signatura'] == sig:
        print('gruix/vist: res de nou')
        return
    os.makedirs(SORTIDA, exist_ok=True)
    for vell in glob.glob(os.path.join(SORTIDA, '*_*_*.png')):
        os.remove(vell)
    out, pes = {'T': T, 'signatura': sig, 'regions': {}}, 0
    for r, (m, limits) in M.items():
        V = np.stack([np.asarray(Image.open(x[2]).convert('RGBA'))[..., 3] > 40 for x in m])
        n, h, w = V.shape
        V = np.pad(V, ((0, 0), (0, -h % T), (0, -w % T)))
        peces, dates = [], {}
        for a, d, _ in m:
            dates.setdefault(str(a), []).append(d)
        for y in range(0, h, T):
            for x in range(0, w, T):
                q = V[:, y:y + T, x:x + T]
                if q.any():
                    nom = '%d_%d' % (y // T, x // T)
                    g = os.path.join(SORTIDA, '%s_%s.png' % (r, nom))
                    Image.fromarray(q.reshape(n * T, T)).save(g, optimize=True)
                    peces.append(nom)
                    pes += os.path.getsize(g)
        out['regions'][r] = {'limits': limits, 'mida': [w, h], 'mapes': dates, 'peces': peces}
        print(r, n, 'mapes,', len(peces), 'peces')
    json.dump(out, open(f, 'w', encoding='utf-8'), separators=(',', ':'))
    print('%.1f MB' % (pes / 1e6))


if __name__ == '__main__':
    main()
