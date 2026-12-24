#!/usr/bin/env python3
"""Encert del mapa de gruix (scripts/gruix_encert.py) i «On és més fiable» (dades/gruix/fiable.*).

  - cap estació no pot fer servir la seva lectura ni la d'una bessona: si es canvien, el seu càlcul ha de quedar igual;
  - els dies de fa més de sis dies no es tornen a escriure mai, encara que canviïn les lectures;
  - el fitxer publicat quadra: els resums surten de les seves xifres i no hi ha cap dia d'abans del 24-12-2026;
  - les fraccions que diu el web (la meitat, una quarta part) i les xifres de com-funciona.html són les que s'han mesurat.
"""
import copy
import datetime as dt
import json
import os
import sys
import tempfile

import numpy as np
from PIL import Image

ARREL = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.join(ARREL, 'scripts'))
import gruix_encert as ge  # noqa: E402

mal = []


def ok(be, que):
    print('bé  ' if be else 'MAL ', que)
    if not be:
        mal.append(que)


H = ge.llegeix('dades', 'gruix', 'dies', '2025.json')
V = ge.llegeix('dades', 'gruix_v6.json')['est']
dia = dt.date(2026, 2, 15)
k = (dia - dt.date.fromisoformat(H['inici'])).days
base = ge.calcula(H, [dia])[0]
ok(base['n'] >= 30 and base['franca'] > 0, f"{base['n']} estacions el {dia}, {base['franca']} de franceses")

# 1. La lectura pròpia, i la de les bessones, no hi entren
pitjor, mou = 0, 0
for c in ('Z1', 'Z6', '99130014', '09024004'):
    grup = 'est' if c in H['est'] else 'fr'
    G = copy.deepcopy(H)
    if c not in base['est']:
        ok(False, c + ' no té lectura el dia de la prova')
        continue
    for x, e in list(G['est'].items()) + list(G['fr'].items()):
        if x == c or (x in V and np.hypot((V[x]['lat'] - V[c]['lat']) * 111.3, (V[x]['lon'] - V[c]['lon']) * 82.1) < 0.3):
            e['g'] = [None if v is None else 5 * v + 40 for v in e['g']]
    nou = ge.calcula(G, [dia])[0]['est']
    pitjor = max(pitjor, abs(nou[c][1] - base['est'][c][1]))
    mou = max(mou, max(abs(nou[x][1] - base['est'][x][1]) for x in base['est'] if x != c))
ok(pitjor == 0, 'el càlcul de cada estació no canvia si es canvia la seva lectura')
ok(mou > 3, 'i a les altres sí que hi arriba (la prova no és buida)')

# 2. Els dies vells no es toquen, i els últims sis es refan
with tempfile.TemporaryDirectory() as d:
    os.makedirs(os.path.join(d, 'dades', 'gruix', 'dies'))
    for f in ('dades/timelapse', 'dades/gruix_v6.json', 'andorra', 'scripts', 'gruix.js'):
        os.symlink(os.path.join(ARREL, f), os.path.join(d, f))
    vell = ge.ARREL, ge.PRIMER, ge.dt.date

    class Avui(dt.date):
        @classmethod
        def today(cls):
            return cls(2026, 2, 16)

    def passa(lectures):
        json.dump(lectures, open(os.path.join(d, 'dades/gruix/dies/2025.json'), 'w'))
        ge.al_dia()
        return {x['d']: x for x in json.load(open(os.path.join(d, 'dades/gruix/encert/2025.json')))['dies']}
    ge.ARREL, ge.PRIMER = d, '2026-02-01'
    ge.dt.date = Avui
    try:
        a = passa({**H, 'est': {c: {**e, 'g': e['g'][:k + 1]} for c, e in H['est'].items()}, 'fr': {c: {**e, 'g': e['g'][:k + 1]} for c, e in H['fr'].items()}})
        G = copy.deepcopy(H)
        for e in G['est'].values():
            e['g'] = [None if v is None else v + 30 for v in e['g'][:k + 1]]
        b = passa(G)
    finally:
        ge.ARREL, ge.PRIMER, ge.dt.date = vell
ok(len(a) == 15 and max(a) == '2026-02-15', f'{len(a)} dies desats')
ok({x for x in a if a[x] != b[x]} == {f'2026-02-{i}' for i in range(10, 16)}, 'només es refan els últims sis dies')

# 3. El que hi ha publicat
for nom in sorted(os.listdir(os.path.join(ARREL, 'dades', 'gruix', 'encert'))):
    J = ge.llegeix('dades', 'gruix', 'encert', nom)
    dies = J['dies']
    be = all(x['d'] >= ge.PRIMER and dt.date.fromisoformat(x['d']).month in ge.MESOS for x in dies) and [x['d'] for x in dies] == sorted({x['d'] for x in dies})
    for x in dies:
        v = np.array([e[:2] for e in x['est'].values()], float)
        be &= len(v) == x['n'] and abs(np.abs(v[:, 1] - v[:, 0]).mean() - x['error']) < 0.06 and abs(v[:, 0].mean() - x['mesura']) < 0.06 and x['dins'] == sum(e[2] for e in x['est'].values())
        be &= bool((v >= 0).all() and (v <= 500).all())
    if dies:
        be &= J['temporada'] == ge.de_temporada(dies) and J['fins'] == dies[-1]['d']
    ok(be, f'{nom}: {len(dies)} dies, i els resums quadren')

# 4. «On és més fiable»
F = ge.llegeix('dades', 'gruix', 'fiable.json')
e = F['error_2021_2026']
m = e['segons_mapa']
ok(0.44 <= m['30'] <= 0.56, f"on el mapa ensenya de 30 a 60 cm, «la meitat»: {m['30']}")
ok(0.21 <= m['100'] <= 0.29, f"on en passa de 100, «una quarta part»: {m['100']}")
ok(e['2_vent']['part'] > 1 and e['2_sense_vent']['part'] < 0.42, f"a dalt, el vent: {e['2_vent']['part']} a les carenes ventoses i {e['2_sense_vent']['part']} a les altres")
text = open(os.path.join(ARREL, 'com-funciona.html'), encoding='utf-8').read()
text = text[text.index('id="gruix-fiable"'):text.index('id="gruix-encert"')]
falten = [x for x in [e[k]['part'] for k in ('1', '2', '2_sense_vent')] + list(m.values()) if f'{100 * x:.0f}&nbsp;%' not in text]
ok(not falten, f'com-funciona.html diu les mateixes xifres que fiable.json {falten or ""}')
ok(max(x['pend'] for x in V.values() if x['z'] >= F['altituds'][0]) < F['pendent'], 'cap estació no és en un pendent com els que surten sense comprovar')
K = np.asarray(Image.open(os.path.join(ARREL, 'dades/gruix/fiable.webp')).convert('RGB'))[..., 0]
R = np.asarray(Image.open(os.path.join(ARREL, 'dades/gruix/relleu_2000.webp')).convert('RGB')).astype(int)
z, dins = 570 + 10 * (R[..., 0] - 1), (R[..., 2] > 0)
ok(K.shape == z.shape and set(np.unique(K)) == {40 * i for i in range(7)}, 'fiable.webp: la mateixa graella que el relleu i set valors')
ok(bool((K[dins & (z >= 1000)] > 0).all() and (z[K == 40] >= 1400).all() and (z[K == 40] < 2300).all() and (z[K == 200] > 2700).all()), 'cada color és a la seva altitud')
if mal:
    print('::error::' + '; '.join(mal))
    sys.exit(1)
