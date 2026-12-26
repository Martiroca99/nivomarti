#!/usr/bin/env python3
"""Un núvol de glaç no pot comptar com a neu (26-12-2026): el 22 de maig del 2023, Andorra sortia amb el 99,8 % del terreny nevat.
Regla a qualitat/recalcul/motor.py (nuvol_de_glac). Ús: python3 .github/scripts/prova_nuvol_glac.py   (cal rasterio)"""
import json
import os
import sys

import numpy as np

ARREL = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.join(ARREL, 'qualitat', 'recalcul'))
import motor  # noqa: E402

N, errors = 60, 0
tot, bosc = np.ones((N, N), bool), np.zeros((N, N), bool)
bosc[:, :30] = True
C = {'forma': (N, N), 'bosc': bosc, 'rang': tot, 'aigua': ~tot, 'zona': tot.astype('uint8')}


def imatge(v_bosc, v_obert, tapat=0):
    """Tot neu per a l'NDSI, amb el vermell del bosc i del terreny obert que es demana. tapat: columnes sota un núvol segur."""
    b4 = np.where(bosc, v_bosc, v_obert) * 1e4
    im = {'B03': b4, 'B04': b4, 'B08': b4, 'B11': b4 * .15, 'SCL': np.full((N, N), 11)}
    im = {k: x.astype('uint16') for k, x in im.items()}
    im['SCL'][:, :tapat], im['B11'][:, :tapat], im['B03'][:, :tapat] = 9, 4000, 5000
    return {'A': im}


def mira(nom, surt, espera):
    global errors
    errors += surt != espera
    print(('ok    ' if surt == espera else 'ERROR ') + nom)


mira('núvol de glaç: el bosc és tan clar com la neu', motor.nuvol_de_glac(imatge(.60, .70), C)[0], True)
mira('nevada de debò: tot blanc menys el bosc (26-1-2026, mediana de 0,23)', motor.nuvol_de_glac(imatge(.23, .85), C)[0], False)
mira('dia clar amb neu', motor.nuvol_de_glac(imatge(.06, .80), C)[0], False)
mira('amb més de la meitat del bosc tapada, no es jutja', motor.nuvol_de_glac(imatge(.40, .80, 18), C)[0], False)
mira('sense bosc a la vista, no falla', motor.nuvol_de_glac(imatge(.40, .80, 30), C), (False, 0.0))
mira('el bosc dens no inclou les vores', bool(motor.bosc_dens(C)[:, 28:].any()), False)
FALSOS = json.load(open(os.path.join(ARREL, 'qualitat', 'recalcul', 'nuvols_de_glac.json'), encoding='utf-8'))
for regio, dies in FALSOS['dies'].items():
    for f, k in (('serie.json', 'data'), ('perfils.json', None)):
        d = json.load(open(os.path.join(ARREL, regio, 'dades', f), encoding='utf-8'))['dies']
        mira('%s/%s: cap dia de núvol de glaç' % (regio, f), sorted(set(dies) & {x[k] if k else x for x in d}), [])
print('%d errors' % errors)
sys.exit(1 if errors else 0)
