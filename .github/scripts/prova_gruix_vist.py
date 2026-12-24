#!/usr/bin/env python3
"""Les peces de dades/gruix/vist/ (scripts/gruix_vist.py) han de dir el mateix que els mapes setmanals d'on surten, a cada píxel i data."""
import json
import os
import sys

import numpy as np
from PIL import Image

ARREL = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
V = os.path.join(ARREL, 'dades', 'gruix', 'vist')
J = json.load(open(os.path.join(V, 'index.json'), encoding='utf-8'))
T, mal, n = J['T'], [], 0
for regio, carpeta in (('cat', ''), ('and', 'andorra')):
    R = J['regions'][regio]
    w, h = R['mida']
    tl = json.load(open(os.path.join(ARREL, carpeta, 'dades', 'timelapse', 'index.json'), encoding='utf-8'))
    if tl['limits'] != R['limits']:
        mal.append(regio + ': límits diferents dels mapes setmanals')
    dates = [(a, d) for a in sorted(R['mapes']) for d in R['mapes'][a]]
    fitxer = {(a, x['d']): x['f'] for a in tl['temporades'] for x in tl['temporades'][a] if x.get('f') and not x.get('amaga')}
    for a in R['mapes']:
        if sorted(d for b, d in fitxer if b == a) != R['mapes'][a]:
            mal.append('%s %s: les dates no són les dels mapes setmanals; cal tornar a passar gruix_vist.py' % (regio, a))
    if mal:
        continue
    refet = np.zeros((len(dates), -(-h // T) * T, -(-w // T) * T), bool)
    for p in R['peces']:
        y, x = map(int, p.split('_'))
        refet[:, y * T:y * T + T, x * T:x * T + T] = np.asarray(Image.open(os.path.join(V, '%s_%s.png' % (regio, p))).convert('L')).reshape(len(dates), T, T) > 127
    for k, c in enumerate(dates):
        vist = np.asarray(Image.open(os.path.join(ARREL, carpeta, fitxer[c])).convert('RGBA'))[..., 3] > 40
        n += 1
        if vist.shape != (h, w) or (vist != refet[k, :h, :w]).any():
            mal.append('%s %s: píxels diferents' % (regio, c[1]))
    if len([f for f in os.listdir(V) if f.startswith(regio + '_')]) != len(R['peces']):
        mal.append(regio + ': hi ha peces que no són a l\'índex')
print('\n'.join('MAL  ' + m for m in mal) or 'bé   %d mapes setmanals, iguals a les peces' % n)
sys.exit(1 if mal or n < 100 else 0)
