#!/usr/bin/env python3
"""Validació: els dies que el sensor de gruix fallava (dades/validacio/sensors_descartats.json) no compten a les xifres d'encert
(encara hi són a la comprovació del gruix de scripts/neu_punt.py i a scripts/persistencia.py).

  · cada dia descartat és de la temporada que diu el fitxer. Si el Meteocat n'ha corregit o tret la lectura només s'avisa: la
    llista es revisa a mà i un recàlcul automàtic no ha d'aturar la publicació del web;
  · la columna sensor_descartat de validacio_parelles.csv són exactament aquests dies (els que encara tenen parella), i no hi falta cap parella;
  · les xifres de validacio.json surten de la resta de parelles, i qualitat/valida_productes.py fa servir les mateixes;
  · la pàgina diu els mateixos dies, estacions i temporades que el fitxer.
"""
import csv
import glob
import json
import os
import re
import sys

ARREL = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ARREL, 'qualitat'))
from valida_productes import parelles_clares  # noqa: E402
D = lambda *p: os.path.join(ARREL, 'dades', *p)
mal, avisos = [], []


def llegeix(*p):
    with open(D(*p), encoding='utf-8') as fh:
        return json.load(fh)


hiverns = llegeix('validacio', 'sensors_descartats.json')['hiverns']
fora = {(h['codi'], d) for h in hiverns for d in h['dies']}
gruix, n = {}, 0
for f in glob.glob(D('validacio', 'temporada_*.json')):
    with open(f, encoding='utf-8') as fh:
        t = json.load(fh)
    n += len(t['s2']) + len(t['modis'])
    gruix.update({(x[0], x[1]): (x[2], t['temporada']) for x in t['modis'] + t['s2']})
for h in hiverns:
    for d in h['dies']:
        cm, temp = gruix.get((h['codi'], d), (None, h['temporada']))
        if temp != h['temporada']:
            mal.append('%s %s: és de la temporada %s i no de la %s' % (h['nom'], d, temp, h['temporada']))
        if cm is None or cm < 2:
            avisos.append('%s %s: %s' % (h['nom'], d, 'ja no hi ha cap parella' if cm is None else 'ara el sensor hi té %s cm' % cm))

with open(D('validacio_parelles.csv'), encoding='utf-8') as fh:
    files = list(csv.DictReader(fh))
if len(files) != n:
    mal.append('validacio_parelles.csv: %d files i %d parelles' % (len(files), n))
if {(r['codi_estacio'], r['data']) for r in files if r['sensor_descartat'] == '1'} != fora & set(gruix) or any((r['codi_estacio'], r['data']) in fora for r in files if r['sensor_descartat'] != '1'):
    mal.append('validacio_parelles.csv: la columna sensor_descartat no són els dies del fitxer')

val = llegeix('validacio.json')
for sensor, clau in (('Sentinel-2', 's2'), ('MODIS Terra', 'modis')):
    ps = [r for r in files if r['sensor'] == sensor and r['satel_lit_clar'] == '1']
    bons = [r for r in ps if r['sensor_descartat'] == '0']
    g, encerts = val[clau]['global'], sum(r['satel_lit_neu'] == r['neu_terreny'] for r in bons)
    if (g['n'], g['vp'] + g['vn']) != (len(bons), encerts):
        mal.append('%s: validacio.json diu %d parelles i %d encerts; del CSV en surten %d i %d' % (sensor, g['n'], g['vp'] + g['vn'], len(bons), encerts))
    if sum(h[clau] for h in val['sensors_descartats']) != len(ps) - len(bons):
        mal.append('%s: les parelles descartades de validacio.json no quadren' % sensor)
# validacio_productes.json es refà l'endemà de validacio.json (dia 5 i dia 4): es comprova la funció i no la xifra, que pot anar un dia endarrerida
if len(parelles_clares()) != sum(val[k]['global']['n'] for k in ('s2', 'modis')):
    mal.append('qualitat/valida_productes.py no fa servir les mateixes parelles que validacio.json')

with open(os.path.join(ARREL, 'validacio.html'), encoding='utf-8') as fh:
    li = re.sub(r'\s+', ' ', re.search(r'<li id="sensors">(.*?)</li>', fh.read(), re.S).group(1))
for que in ['%d dies' % len(fora)] + [h['nom'].split(' - ')[0] for h in hiverns] + ['%d-%02d' % (h['temporada'], (h['temporada'] + 1) % 100) for h in hiverns]:
    if que not in li:
        mal.append('validacio.html#sensors no diu «%s»' % que)

if avisos:
    print('::warning::%d dies de sensors_descartats.json han canviat a les dades: cal tornar a passar qualitat/auditoria/sensors_validacio.py --desa. %s' % (len(avisos), '; '.join(avisos[:5])))
print('\n'.join(mal) if mal else 'Bé: %d dies de sensor descartats, fora de les xifres d\'encert' % len(fora))
sys.exit(1 if mal else 0)
