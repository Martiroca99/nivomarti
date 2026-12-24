#!/usr/bin/env python3
"""Prova dels mapes històrics amb imatges inventades (no baixa res)."""
import io
import json
import os
import sys
import tempfile
from argparse import Namespace
from contextlib import redirect_stdout

import numpy as np
import rasterio
from rasterio.transform import from_origin

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mapes_historics as mh  # noqa: E402
from mapes_historics import motor, web  # noqa: E402

errors = 0


def prova(nom, cert):
    global errors
    errors += not cert
    print(('bé      ' if cert else 'MALAMENT') + ' ' + nom)


def crida(f, *a):
    """(retorn o missatge de sortida, text escrit)"""
    b = io.StringIO()
    with redirect_stdout(b):
        try:
            r = f(*a)
        except SystemExit as e:
            r = str(e)
    return r, b.getvalue()


# Una zona per columna de 100 píxels; la primera fila és fora de l'àrea i la segona, per sota de 1.000 m
FORMA = (102, 700)
zona = np.repeat(np.arange(1, 8, dtype='uint8'), 100)[None, :].repeat(FORMA[0], 0).copy()
zona[0] = 0
rang = zona > 0
rang[1] = False
c = {'forma': FORMA, 'T': from_origin(300000, 4750000, 20, 20), 'zona': zona, 'rang': rang, 'bosc': np.zeros(FORMA, bool),
     'aigua': np.zeros(FORMA, bool), 'orient': np.ones(FORMA, 'uint8'), 'franja': np.zeros(FORMA, 'int16'), 'noms': ['z%d' % i for i in range(1, 8)]}


def escena():
    im = {k: np.full(FORMA, v, 'uint16') for k, v in (('B03', 700), ('B04', 600), ('B08', 2500), ('B11', 2000))}     # prat
    im['SCL'] = np.full(FORMA, 4, 'uint8')
    for k, v in (('B03', 7000), ('B04', 6800), ('B08', 6500), ('B11', 700)):
        im[k][:52] = v                              # neu: 50 files comptades i les dues primeres
    im['SCL'][2:12] = 9                             # deu files de neu que l'SCL pren per núvol
    im['SCL'][92:] = 9                              # deu files de prat tapades
    return {'A': im}


def fals_l1c(data, tessela):
    d = data.replace('-', '')
    return [('A', {'B03': 'https://x/S2A_MSIL1C_%sT105451_N0511_R051_T31%s_%sT120000.SAFE/B03.jp2' % (d, tessela, d)}, 1000)]


KM2 = 400 / 1e6
PER_ZONA = 50 * 100 * KM2
dia_web = {'m': web.VERSIO_MASCARA, 'zones': {n: {'neu_est_ha': 100 * PER_ZONA / .9 * (7 if i == 0 else 1)}
                                              for i, n in enumerate([mh.recalcula.TOTA] + c['noms'])}}
motor.imatge, motor.escenes_l1c = lambda *a, **k: escena(), fals_l1c

with tempfile.TemporaryDirectory() as d:
    mh.capes(c, d)
    f = mh.fes_dia('2020-01-10', c, d, dia_web, mostra=True)
    with rasterio.open(os.path.join(d, 'pyrenees_snow_s2_2020-01-10.tif')) as s:
        a, t = s.read(1), s.tags()
        prova('graella, sistema de coordenades i «sense dades»', (s.crs.to_epsg(), s.transform, s.nodata) == (32631, c['T'], 255))
    prova('classes: fora, neu, sense neu i no vist', [int(a[i, 0]) for i in (0, 1, 5, 60, 95)] == [255, 1, 1, 0, 2])
    prova('superfície: només els píxels que compten', abs(f['zones']['aran']['snow'] - PER_ZONA) < .01
          and abs(f['zones']['all']['unseen'] - 7 * 10 * 100 * KM2) < .02)
    prova('neu recuperada de sota l\'avís de núvol', abs(f['zones']['cadi']['flagged'] - 10 * 100 * KM2) < .01)
    prova('la mostra va marcada', 'SAMPLE' in t.get('STATUS', '') and f['sample'])
    prova('etiquetes: hora, òrbita i productes', (t['DATATAKE_UTC'], t['RELATIVE_ORBIT'], t['SOURCE_PRODUCTS'].count('S2A_')) ==
          ('2020-01-10T10:54:51Z', 'R051', 4))
    prova('cap diferència amb una xifra web igual', abs(mh.diferencia(f)) < .3)      # l'àrea de prova és petita i les xifres, arrodonides
    prova('un dia ja fet no es repeteix', mh.fet(d, '2020-01-10') is not None)

    mh.fes_dia('2020-12-01', c, d, dia_web, mostra=True)
    r, text = crida(mh.empaqueta, Namespace(surt=d, versio='0.0', sense=[]))
    paq = os.path.join(d, 'paquet')
    prova('empaqueta dues temporades', r == 0 and {'snow_maps_2019-20.zip', 'snow_maps_2020-21.zip', 'maps.csv', 'README.md'} <= set(os.listdir(paq)))
    sumes = open(os.path.join(paq, 'SHA256SUMS.txt')).read()
    crida(mh.empaqueta, Namespace(surt=d, versio='0.0', sense=[]))
    prova('el mateix contingut dona les mateixes sumes', sumes == open(os.path.join(paq, 'SHA256SUMS.txt')).read())
    llegit = open(os.path.join(paq, 'README.md'), encoding='utf-8').read()
    prova('README: sense caselles per omplir i marcat com a mostra', '{{' not in llegit and 'NOT FOR DEPOSIT' in llegit)

    # ---- el paquet s'ha d'aturar si alguna cosa no quadra
    def trenca(canvi):
        cami = os.path.join(d, '2020-12-01.json')
        bo = open(cami, encoding='utf-8').read()
        x = json.loads(bo)
        canvi(x)
        web.desa(cami, x)
        r = crida(mh.empaqueta, Namespace(surt=d, versio='0.0', sense=[]))
        with open(cami, 'w', encoding='utf-8') as g:
            g.write(bo)
        return r[0] == 1

    prova('s\'atura si la taula no diu el mateix que el fitxer', trenca(lambda x: x['zones']['all'].update(snow=1)))
    prova('s\'atura si hi ha mapes de dues regles', trenca(lambda x: x['rule'].update(ndsi_open_min=.45)))
    prova('s\'atura si s\'aparta massa de la xifra del web', trenca(lambda x: x['website'].update(all=0)))
    prova('s\'atura si el web té una altra versió de la regla', trenca(lambda x: x.update(website_rule=1)))
    for dia in ('2020-01-10', '2020-12-01'):
        mh.fes_dia(dia, c, d, dia_web)
    clars = mh.dies_clars
    mh.dies_clars = lambda _: ['2020-01-10', '2020-12-01', '2021-01-05']
    r, text = crida(mh.empaqueta, Namespace(surt=d, versio='1.0', sense=[]))
    prova('la definitiva s\'atura si falta un dia clar', r == 1 and '2021-01-05' in text)
    r, _ = crida(mh.empaqueta, Namespace(surt=d, versio='1.0', sense=['2021-01-05']))
    prova('la definitiva surt sense la marca de mostra', r == 0 and 'NOT FOR DEPOSIT' not in open(os.path.join(paq, 'README.md'), encoding='utf-8').read())
    mh.dies_clars = clars

    vell = web.NEU_OMBRA_PROFUNDA
    web.NEU_OMBRA_PROFUNDA = dict(vell, verd=.06)
    prova('si canvia un llindar, el dia es torna a fer', mh.fet(d, '2020-01-10') is None)
    web.NEU_OMBRA_PROFUNDA = vell

# ---- la sèrie sencera només es pot fer amb la regla nova i amb tot el web calculat igual
llegeix, versio = web.llegeix, web.VERSIO_MASCARA
for nom, v, m in (('amb la regla d\'ara, no', 5, 5), ('amb el recàlcul a mitges, tampoc', 6, 5)):
    web.VERSIO_MASCARA = v
    web.llegeix = lambda *a: {'dies': [{'data': '2020-01-10', 'm': m}]}
    r, _ = crida(mh.fes, Namespace(tot=True, dies=None, part='1/1', surt='/dev/null/no', cau=None))
    prova('sèrie sencera: ' + nom, str(r).startswith('Encara no'))
web.llegeix, web.VERSIO_MASCARA = llegeix, versio

prova('temporades', [mh.temporada(x) for x in ('2017-11-07', '2018-05-30', '1999-12-01')] == ['2017-18', '2017-18', '1999-00'])
print('%d errors' % errors)
sys.exit(1 if errors else 0)
