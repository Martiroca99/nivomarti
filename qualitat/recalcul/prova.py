#!/usr/bin/env python3
"""Prova del recàlcul sense Earth Engine amb imatges inventades (no baixa res)."""
import os
import sys
import tempfile

import numpy as np
import rasterio
from rasterio.transform import from_origin

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import motor  # noqa: E402
import recalcula  # noqa: E402

errors = 0


def prova(nom, cert):
    global errors
    errors += not cert
    print(('bé      ' if cert else 'MALAMENT') + ' ' + nom)


# ---- regla de neu: un píxel per cas (B03, B04, B08, B11, SCL, bosc, aigua) -> (neu, visible)
casos = {
    'neu al sol':                         ((7000, 6800, 6500, 700, 11, 0, 0), (True, True)),
    'prat sense neu':                     ((700, 600, 2500, 2000, 4, 0, 0), (False, True)),
    'neu dins el bosc (NDSI 0,45)':       ((1000, 700, 1800, 380, 4, 1, 0), (True, True)),
    'el mateix píxel fora del bosc':      ((1000, 700, 1800, 380, 4, 0, 0), (False, True)),
    'neu barrejada amb roca':             ((2600, 2400, 1000, 1000, 5, 0, 0), (True, True)),
    'neu a l\'ombra':                     ((500, 300, 450, 100, 5, 0, 0), (True, True)),
    'aigua fosca':                        ((500, 300, 450, 100, 6, 0, 1), (False, True)),
    'ombra profunda':                     ((450, 200, 200, 20, 5, 0, 0), (True, True)),
    'núvol':                              ((6000, 6000, 6200, 4500, 9, 0, 0), (False, False)),
    'neu que l\'SCL pren per núvol':      ((7000, 6800, 6500, 700, 9, 0, 0), (True, True)),
    'sense imatge':                       ((0, 0, 0, 0, 0, 0, 0), (False, False)),
}
v = np.array([x[0] for x in casos.values()]).T[:, None, :]
im = {b: v[i].astype('uint16') for i, b in enumerate(('B03', 'B04', 'B08', 'B11', 'SCL'))}
n = len(casos)
c = {'forma': (1, n), 'bosc': v[5] == 1, 'aigua': v[6] == 1, 'rang': np.ones((1, n), bool), 'zona': np.ones((1, n), 'uint8'),
     'orient': np.ones((1, n), 'uint8'), 'franja': np.zeros((1, n), 'int16'), 'noms': ['Prova']}
files, vist, neu = motor.calcula({'A': im}, c)
for i, (nom, (_, esperat)) in enumerate(casos.items()):
    prova(nom, (bool(neu[0, i]), bool(vist[0, i])) == esperat)

ha = motor.RES ** 2 / 1e4
prova('hectàrees: neu, vistes i totals', np.allclose([sum(f[k] for f in files) for k in ('neu', 'obs', 'tot')],
                                                     [neu.sum() * ha, vist.sum() * ha, n * ha]))

# ---- dues passades el mateix dia: cada píxel surt de la que el veu sense núvols
nuvol = {k: np.full_like(a, {'SCL': 9, 'B11': 4500}.get(k, 6000)) for k, a in im.items()}
_, vist2, neu2 = motor.calcula({'A': im, 'B': nuvol}, c)
prova('una segona passada ennuvolada no tapa la primera', (neu2 == neu).all() and (vist2 == vist).all())

# ---- retall i reducció de 10 m a 20 m
with tempfile.TemporaryDirectory() as d:
    f = os.path.join(d, 'b.tif')
    a = np.arange(1, 1601, dtype='uint16').reshape(40, 40)
    with rasterio.open(f, 'w', driver='GTiff', width=40, height=40, count=1, dtype='uint16', crs=motor.CRS,
                       transform=from_origin(1000, 2000, 10, 10)) as s:
        s.write(a, 1)
    motor.baixa = lambda url: open(url, 'rb').read()
    b, on = motor.llegeix_banda(f, from_origin(1040, 1960, 20, 20), (50, 50))
    mitjanes = a.reshape(20, 2, 20, 2).mean((1, 3))
    prova('retall de la tessel·la i mitjana de 2 x 2', on == (0, 18, 0, 18) and np.abs(b - mitjanes[2:, 2:]).max() <= .5)

# ---- quins dies es recalculen
def dia(data, visible, pct, m=5):
    z = {'neu_est_ha': 100 * pct, 'pct_nevat': pct, 'pct_sense_dades': 0.0, 'cota': None}
    return {'data': data, 'visible': visible, 'm': m, 'zones': {recalcula.TOTA: z}}


noms = [recalcula.TOTA]
serie = [dia('2026-12-01', 100, 20), dia('2026-12-07', 99, 25), dia('2026-12-10', 60, 40)]
fet = [{'data': d['data'], 'm': 5, 'web': recalcula.valors(d['zones'], noms)} for d in serie[:2]]
prova('tria la imatge clara més nova', recalcula.tria(serie, fet[:1], noms, 3) == ['2026-12-07'])
prova('si ja està feta, no recalcula res', recalcula.tria(serie, fet, noms, 3) == [])
serie[0] = dia('2026-12-01', 100, 22, 6)
prova('refà un dia si la xifra publicada ha canviat', recalcula.tria(serie, fet, noms, 3) == ['2026-12-01'])
prova('avisa si la diferència és massa gran',
      recalcula.fora_de_marge({k: {'pct': [p]} for k, p in (('web', 40.0), ('l1c', 43.0), ('l2a', 36.0))}) == [('l1c', 3.0)])

print('%d errors' % errors)
sys.exit(1 if errors else 0)
