#!/usr/bin/env python3
"""Talla el relleu i el patró del mapa de gruix en peces petites, perquè el mòbil pugui llegir un punt amb tot el detall sense baixar-los sencers.

  python3 scripts/gruix_peces.py               refà dades/gruix/peces/ (cal si canvia relleu_2000.webp o patro_2000.webp)
  python3 scripts/gruix_peces.py --comprova    comprova que les peces diuen el mateix que els fitxers sencers, píxel per píxel

Al mòbil, el mapa es pinta amb la meitat de detall. El gruix que es diu en tocar un punt surt sempre de la graella sencera, la de
l'ordinador (gruix.js, puntSencer). Cada peça, FILA_COLUMNA.webp, té 128 x 128 píxels i un de repetit a la dreta i a sota, perquè
l'altitud s'interpola: a dalt el relleu i a sota el patró, sense pèrdua.
"""
import os
import sys

import numpy as np
from PIL import Image

ARREL = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
GRUIX = os.path.join(ARREL, 'dades', 'gruix')
SORTIDA = os.path.join(GRUIX, 'peces')
T = 128      # també a gruix.js (GRAN)


def llegeix(nom):
    return np.asarray(Image.open(os.path.join(GRUIX, nom + '_2000.webp')).convert('RGB'))


def peces():
    """(nom, peça) de tota la graella; les de fora de les zones també hi són, buides: si en falta una, és un error de xarxa."""
    R, P = llegeix('relleu'), llegeix('patro')
    assert R.shape == P.shape == (1152, 2000, 3), 'gruix.js (GRAN) espera 2000 x 1152 píxels'
    R, P = (np.pad(a, ((0, T + 1), (0, T + 1), (0, 0))) for a in (R, P))
    for y in range(0, 1152, T):
        for x in range(0, 2000, T):
            yield '%d_%d.webp' % (y // T, x // T), np.vstack([a[y:y + T + 1, x:x + T + 1] for a in (R, P)])


def main():
    os.makedirs(SORTIDA, exist_ok=True)
    noms = set()
    for nom, a in peces():
        noms.add(nom)
        Image.fromarray(a).save(os.path.join(SORTIDA, nom), lossless=True, quality=100, method=6)
    for f in set(os.listdir(SORTIDA)) - noms:
        os.remove(os.path.join(SORTIDA, f))
    mides = [os.path.getsize(os.path.join(SORTIDA, f)) for f in noms]
    print('%d peces, %d kB en total i %.1f kB la més gran' % (len(noms), sum(mides) // 1024, max(mides) / 1024))


def comprova():
    noms, mal = set(), []
    for nom, a in peces():
        noms.add(nom)
        cami = os.path.join(SORTIDA, nom)
        if not os.path.exists(cami) or not np.array_equal(np.asarray(Image.open(cami).convert('RGB')), a):
            mal.append(nom)
    mal += sorted(set(os.listdir(SORTIDA)) - noms)
    print('::error::dades/gruix/peces/ no quadra amb relleu_2000 i patro_2000: passa scripts/gruix_peces.py (%s)' % ', '.join(mal[:5]) if mal else 'Peces del gruix: %d, iguals als fitxers sencers.' % len(noms))
    sys.exit(1 if mal else 0)


if __name__ == '__main__':
    comprova() if '--comprova' in sys.argv else main()
