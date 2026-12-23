#!/usr/bin/env python3
"""Les tres imatges de «En dos minuts» (com-funciona.html): la foto, els núvols i la neu del mateix lloc i dia.

Un cas real, no un dibuix: vall de Boí, 22 de març del 2026, Sentinel-2A, amb la regla de neu del web (motor.es_neu). Els núvols
són els de la classificació SCL d'ESA, perquè Cloud Score+ només existeix dins d'Earth Engine. No surt cap xifra d'aquí.
Ús: python qualitat/recalcul/exemple_web.py [carpeta amb la memòria cau de les capes fixes]
"""
import os
import sys

import numpy as np
from PIL import Image
from rasterio.transform import Affine

import mapes
import motor

DIA, SATELLIT, TESSELES = '2026-03-22', 'A', ('CG', 'CH')
X, Y, MIDA = 750, 2150, 750                 # retall de la graella de 20 m: 15 x 15 km
GROC, BLAU = (244, 213, 97), (29, 78, 216)  # els mateixos colors que la llegenda del mapa
SURT = os.path.join(motor.ARREL, 'img', 'com-funciona')


def main(cau=None):
    c = motor.capes_fixes(cau)
    forma = c['forma']
    r = {k: v[Y:Y + MIDA, X:X + MIDA] if getattr(v, 'shape', None) == forma else v for k, v in c.items()}
    r.update(T=c['T'] * Affine.translation(X, Y), forma=(MIDA, MIDA))
    motor.TESSELES = TESSELES
    im = {k: b for k, b in motor.imatge(DIA, 'l1c', r, ('B02',)).items() if k == SATELLIT}
    _, vist, neu = motor.calcula(im, r)
    cl, b = mapes.classes(im, vist, neu, r), im[SATELLIT]
    foto = np.stack([np.clip(b[k] / 11000, 0, 1) ** 0.5 * 255 for k in ('B04', 'B03', 'B02')], 2)
    foto = np.clip(foto * 1.08, 0, 255)

    def pinta(x, on, color, opac):
        return np.where(on[..., None], x * (1 - opac) + np.array(color) * opac, x)
    nuvols = pinta(foto, cl == mapes.DUBTE, GROC, 0.92)
    os.makedirs(SURT, exist_ok=True)
    for nom, x in (('foto', foto), ('nuvols', nuvols), ('neu', pinta(nuvols, cl == mapes.NEU, BLAU, 0.72))):
        Image.fromarray(x.round().astype('uint8')).save(os.path.join(SURT, nom + '.webp'), quality=74, method=6)


if __name__ == '__main__':
    main(*sys.argv[1:2])
