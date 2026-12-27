#!/usr/bin/env python3
"""Quins punts es retallen amb la imatge més nova de les zones de l'est: la mateixa resposta al navegador (gruix.js, deZonesNoves) i a
les fitxes (scripts/llocs.py, ZonesNoves). Si no, el mapa i la fitxa d'un mateix cim dirien gruixos diferents.

També que és una regla i no una data: val per a qualsevol grup de zones, no hi queden ratlles entre dues zones noves que es toquen,
i a la ratlla amb les altres es manté la imatge de tota l'àrea.

python3 .github/scripts/prova_gruix_est.py   (sense navegador: cal node i pillow)
"""
import json
import os
import random
import subprocess
import sys

ARREL = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.join(ARREL, 'scripts'))
from llocs import ZonesNoves, dins_anell, llegeix  # noqa: E402

LIM = llegeix('dades', 'actual.json')['mapa']['limits']
GEO = llegeix('dades', 'zones.geojson')
NOMS = [f['properties']['nom'] for f in GEO['features']]
GRUPS = [['Perafita - Puigpedrós', 'Vessant Nord del Cadí - Moixeró', 'Ter - Freser', 'Prepirineu'], ['Ter - Freser'], NOMS]
CODI = """const N = require('./gruix.js'), fs = require('fs'), e = JSON.parse(fs.readFileSync(0)), geo = JSON.parse(fs.readFileSync('dades/zones.geojson'));
const y = (g) => Math.log(Math.tan(Math.PI / 4 + g * Math.PI / 360));
console.log(JSON.stringify(e.grups.map((g) => { const te = N.deZonesNoves(geo, { zones: Object.fromEntries(g.map((n) => [n, {}])), mapa: { limits: e.lim } }); return e.punts.map((p) => te(y(p[0]), p[1]) ? 1 : 0).join(''); })));"""

mal = []


def ok(be, nom, detall=''):
    print(('  bé   ' if be else '  MAL  ') + nom + ('' if be else ' · %s' % (detall,)))
    if not be:
        mal.append(nom)


def dins(lat, lon, noms):
    return any(f['properties']['nom'] in noms and dins_anell(lon, lat, f['geometry']['coordinates'][0]) for f in GEO['features'])


random.seed(7)
punts = [[random.uniform(LIM[0][0], LIM[1][0]), random.uniform(LIM[0][1], LIM[1][1])] for _ in range(12000)]
for f in GEO['features']:       # i a tocar de les ratlles, que és on es podrien separar
    for lon, lat in f['geometry']['coordinates'][0][::4]:
        punts.append([lat + random.uniform(-1e-3, 1e-3), lon + random.uniform(-1e-3, 1e-3)])
s = subprocess.run(['node', '-e', CODI], cwd=ARREL, input=json.dumps({'grups': GRUPS, 'punts': punts, 'lim': LIM}), capture_output=True, text=True, check=True)
for grup, js in zip(GRUPS, json.loads(s.stdout)):
    z, nom = ZonesNoves(grup, LIM), '%d zones' % len(grup)
    py = ''.join('1' if z.te(*p) else '0' for p in punts)
    ok(js == py and '1' in py and '0' in py, nom + ': el navegador i les fitxes, igual a %d punts' % len(punts), sum(a != b for a, b in zip(js, py)))
    fora = [p for p, v in zip(punts, py) if v == '1' and not dins(*p, grup)]
    ok(not fora, nom + ': cap punt de fora de les zones noves', fora[:3])
    # Un punt amb tot el quilòmetre del voltant dins de les zones ha de ser de la imatge nova
    prou = [p for p in punts[:4000] if all(dins(p[0] + a, p[1] + b, grup) for a in (-.002, 0, .002) for b in (-.003, 0, .003))]
    falta = [p for p in prou if not z.te(*p)]
    # Entre dos polígons que es toquen hi pot quedar algun píxel solt: a la capa nova tampoc no s'hi ha canviat (est.py)
    ok(len(prou) > 100 and len(falta) <= len(prou) * .005, nom + ': sense escletxes a dins (%d punts)' % len(prou), falta[:5])
if mal:
    sys.exit('\n%d errors' % len(mal))
print('\nTot bé.')
