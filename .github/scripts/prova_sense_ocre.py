#!/usr/bin/env python3
"""Als mapes del dia, el terreny no vist no es pinta de cap color: ho diuen les paraules. Fins al 25-12-2026 anava en ocre (groc al 20 %
sobre un vel fosc) i, quan es va treure del web, encara quedava dins de les imatges ja fetes. Ús: python3 .github/scripts/prova_sense_ocre.py"""
import glob
import os
import re
import sys

import numpy as np
from PIL import Image

ARREL = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
MAX = 0.002      # amb l'ocre: del 0,012 al 0,16 dels píxels; sense, 0,0002 com a molt


def ocre(im):
    """Part de la imatge amb l'ocre fosc de «no s'ha vist» (a un quart de mida: el soroll del JPEG no hi compta)."""
    r, g, b = [np.asarray(c.resize((c.width // 4, c.height // 4), Image.BOX)).astype(int) for c in im.convert('RGB').split()]
    return float(((np.minimum(r, g) - b > 12) & (b > 12) & (b < 82) & (r < 113) & (g < 109)).mean())


errors = 0
fals = Image.new('RGB', (400, 400), (70, 70, 55))      # la prova també ha de saber fallar
if ocre(fals) < 0.9:
    errors += 1
    print('ERROR: la prova no reconeix l\'ocre')
fitxers = sorted(glob.glob(os.path.join(ARREL, 'dades', 'mapa_neu*.jpg')) + glob.glob(os.path.join(ARREL, 'dades', 'mapa_anterior*.jpg')))
if not fitxers:
    errors += 1
    print('ERROR: no hi ha cap mapa')
for f in fitxers:
    q = ocre(Image.open(f))
    if q > MAX:
        errors += 1
        print('ERROR: %s té un %.1f %% d\'ocre' % (os.path.basename(f), 100 * q))
for f in ('full-zona.js', 'index.html', 'panell.html', 'comu.js'):      # i cap text no parla d'un color que ja no hi és
    if re.search(r"\ben ocre\b|\bin ochre\b", open(os.path.join(ARREL, f), encoding='utf-8').read(), re.I):
        errors += 1
        print('ERROR: %s encara parla de l\'ocre' % f)
print('%d mapes, %d errors' % (len(fitxers), errors))
sys.exit(1 if errors else 0)
