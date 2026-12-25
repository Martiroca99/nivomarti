#!/usr/bin/env python3
"""Prova del recàlcul sense Earth Engine amb imatges inventades (no baixa res)."""
import json
import os
import sys
import tempfile

import numpy as np
import rasterio
from rasterio.transform import from_origin

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mapes  # noqa: E402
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

# ---- el vel prim (cirrus, classe 10): el terreny s'hi veu, i no pot tapar només les valls (Andorra, 24-XII-2026)
# Tampoc quan l'SCL en diu «núvol» (classes 8 i 9), com a les valls de la Catalunya Nord del mateix dia
vel = {k: np.full((3, 4), x, 'uint16') for k, x in {'B03': 1100, 'B04': 1000, 'B08': 2100, 'B11': 1500}.items()}
vel['SCL'] = np.array([[8] * 4, [9] * 4, [10] * 4], 'uint8')
prova('sota un vel prim el terreny fosc es veu, digui el que digui l\'SCL', not motor.es_nuvol(vel).any() and motor.visible(vel, motor.ndsi_de(vel)).all())
vel['B03'][:, 2:] = 4000; vel['B11'][:, 2:] = 3500              # mitja imatge amb núvols de debò, clars
prova('un núvol de debò, clar, sí que tapa', motor.es_nuvol(vel)[:, 2:].all() and not motor.es_nuvol(vel)[:, :2].any())
vel['SCL'][:] = 5
prova('un terreny clar que l\'SCL no dona per núvol no ho és', not motor.es_nuvol(vel).any())

# ---- el llindar es llegeix del càlcul del web: si baixa a 0,4, la reserva el segueix sense tocar res aquí
vell = motor.web.PAR
motor.web.PAR = dict(vell, ndsi=0.4)
obert = list(casos).index('el mateix píxel fora del bosc')
_, _, neu04 = motor.calcula({'A': im}, c)
motor.web.PAR = vell
prova('segueix el llindar d\'NDSI del web (0,4)', neu04[0, obert] and (np.delete(neu04, obert) == np.delete(neu, obert)).all())

# ---- mapes: les mateixes classes que la xifra, i el mateix tall en peces que els fitxers publicats
clapa = {k: a.copy() for k, a in im.items()}
for k, x in zip(('B03', 'B04', 'B08', 'B11', 'SCL'), (3000, 2800, 3000, 2200, 5)):
    clapa[k][0, 1] = x                      # NDSI 0,15 i brillant: neu en clapes
_, vist3, neu3 = motor.calcula({'A': clapa}, c)
cl = mapes.classes({'A': clapa}, vist3, neu3, c)[0]
prova('mapa: neu on la xifra compta neu', ((cl == mapes.NEU) == neu3[0]).all())
prova('mapa: clapes, núvol i sense imatge', (cl[1], cl[list(casos).index('núvol')], cl[-1]) == (mapes.CLAPES, mapes.DUBTE, 0))
mapa = motor.web.llegeix(motor.web.F_ACTUAL, {})['mapa']
(s_, w_), (n_, e_) = mapa['limits']
peces = mapes.peces(w_, e_, s_, n_)
prova('mapa: les peces són les publicades', len(peces) == len(mapa['capes']['neu_parts']) and all(
    p[0] == q['fitxer'] and np.allclose(p[1], q['limits'], atol=1e-7)
    and mapes.Image.open(os.path.join(motor.ARREL, p[0])).size == p[2:] for p, q in zip(peces, mapa['capes']['neu_parts'])))

# Un quadrat de 2 km amb el centre a 1,5° E 42,5° N ha de caure al centre del marc, en graus i en Web Mercator
(x,), (y,) = mapes.motor.rasterio.warp.transform('EPSG:4326', motor.CRS, [1.5], [42.5])
quadrat = np.zeros((500, 500), 'uint8')
quadrat[200:300, 200:300] = mapes.NEU
g = {'T': from_origin(x - 5000, y + 5000, 20, 20), 'forma': (500, 500)}
for merc in (False, True):
    m = mapes.Marc(1.46, 42.47, 1.54, 42.53, 800, mercator=merc)
    f, k = np.nonzero(m.mostra(quadrat, g, mapes.Resampling.nearest))
    prova('mapa: posició %s' % m.crs, abs(f.mean() - m.forma[0] / 2) < 2 and abs(k.mean() - 400) < 2)

# ---- la capa d'una altra regió: on la passada no arriba s'ha de pintar com a no vist, no deixar-ho com si no hi hagués neu
with tempfile.TemporaryDirectory() as d:
    buit = {k: np.full((500, 500), v, 'uint16') for k, v in
            {'B02': 1000, 'B03': 1000, 'B04': 1000, 'B08': 2000, 'B11': 2500, 'SCL': 4}.items()}
    for v in buit.values():
        v[:, :250] = 0                      # la meitat oest queda fora de la imatge
    v5, n5 = np.zeros((500, 500), bool), np.zeros((500, 500), bool)
    v5[:, 250:] = True
    lat, lon = [42.47, 42.53], [1.46, 1.54]
    marc = [[lon[0], lat[0]], [lon[1], lat[0]], [lon[1], lat[1]], [lon[0], lat[1]], [lon[0], lat[0]]]
    f = os.path.join(d, 'zones.geojson')
    with open(f, 'w', encoding='utf-8') as s:
        json.dump({'features': [{'geometry': {'type': 'Polygon', 'coordinates': [marc]}}]}, s)
    g5 = dict(g, zona=np.ones((500, 500), 'uint8'), noms=['Prova'], bosc=np.zeros((500, 500), 'uint8'), aigua=np.zeros((500, 500), bool))
    m5 = mapes.fes_mapes('2026-12-24', {'A': buit}, v5, n5, g5, d, f_zones=f)
    k = np.array(mapes.Image.open(os.path.join(d, 'dades', 'mapa_neu_capa.png')))
    prova('mapa d\'una regió: fora de la imatge té el seu color, ni núvol ni sense neu', k[:, :1300].min() == k[:, :1300].max() == mapes.FORA
          and k[:, 1700:].max() == 0 and m5.get('fora_color') is True)
    # Les pàgines desades als mòbils encara l'han de llegir com a «no es veu» (r > 150, g > 120, b < 140), mai com a sense neu
    r5, g5_, b5, a5 = mapes.PALETA[mapes.FORA]
    prova('el color de fora encara es llegeix com a «no es veu»', r5 > 150 and g5_ > 120 and b5 < 140 and a5 > 40 and mapes.PALETA[mapes.FORA] != mapes.PALETA[mapes.DUBTE])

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

# ---- passada repartida en dos trossos de la mateixa versió: s'han de llegir tots dos (el 5-IV-2023 se'n perdia un)
def safe(versio, generada, sat='A'):
    return 'tiles/31/T/CH/S2%s_MSIL1C_20230405T105621_N%s_R094_T31TCH_%s.SAFE/' % (sat, versio, generada)


t1, t2, tard = safe('0509', '20230405T125500'), safe('0509', '20230405T143000'), safe('0510', '20240801T000000')
prova('passada en trossos: tots els de la primera versió', motor.primera_versio([tard, t2, t1]) == [(t1, 509), (t2, 509)])
prova('passada reprocessada: només la primera versió', motor.primera_versio([tard, t1]) == [(t1, 509)])

with tempfile.TemporaryDirectory() as d:
    def fitxer(nom, dades):
        with rasterio.open(os.path.join(d, nom), 'w', driver='GTiff', width=10, height=10, count=1, dtype='uint16', crs=motor.CRS,
                           transform=from_origin(1000, 2000, 20, 20)) as s:
            s.write(dades, 1)

    esq, dre = np.full((10, 10), 3000, 'uint16'), np.full((10, 10), 5000, 'uint16')
    esq[:, 6:], dre[:, :4] = 0, 0           # se superposen a les columnes 4 i 5: hi mana el primer tros
    fitxer('esq.tif', esq); fitxer('dre.tif', dre); fitxer('SCL.tif', np.full((10, 10), 4, 'uint16'))
    trossos = {t1: 'esq.tif', t2: 'dre.tif'}

    def llista(prefix, **_):
        if prefix.endswith('GRANULE/'):
            return [prefix + 'g/'], []
        if prefix.endswith('IMG_DATA/'):
            f = trossos[prefix.split('GRANULE/')[0]]
            return [], [f + '/T31TCH_20230405T105621_%s.jp2' % b for b in ('B03', 'B04', 'B08', 'B11')]
        return ([t2, t1], []) if '/S2A_' in prefix else ([], [])

    real = motor.llista_gcs, motor.escenes_l2a, motor.baixa, motor.TESSELES
    motor.llista_gcs, motor.escenes_l2a, motor.TESSELES = llista, lambda data, t: [('A', '')], ('CH',)
    motor.baixa = lambda url: open(os.path.join(d, url.replace(motor.GCS, '').split('/')[0]), 'rb').read()
    im2 = motor.imatge('2023-04-05', 'l1c', {'T': from_origin(1000, 2000, 20, 20), 'forma': (10, 10)})['A']
    motor.llista_gcs, motor.escenes_l2a, motor.baixa, motor.TESSELES = real
    prova('passada en trossos: la imatge surt sencera', all(
        (im2[b][:, :6] == 2000).all() and (im2[b][:, 6:] == 4000).all() for b in ('B03', 'B04', 'B08', 'B11')))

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
