#!/usr/bin/env python3
"""Les fitxes de cims, refugis, estacions i rutes (scripts/llocs.py), amb zones que tenen una imatge més nova (actual.est).

Cada lloc porta la data de la imatge de la seva zona, també les estacions sense circuits a OpenStreetMap (Lles i Aransa, 28-12-2026: les
seves pàgines deien la imatge vella). Amb totes les zones de l'est, amb una de sola i sense cap. Si no n'hi ha cap, es fabrica.

Ús:  python3 .github/scripts/prova_est_llocs.py     (cal pillow i numpy; sense xarxa)
"""
import contextlib, datetime as dt, io, json, os, sys

ARREL = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ARREL, 'scripts'))
import llocs, llocs_pagines  # noqa: E402

PERAFITA, TER = 'Perafita - Puigpedrós', 'Ter - Freser'
mal = []


def ok(be, text, detall=''):
    print(('  bé   ' if be else '  MAL  ') + text + ('' if be else ' · %s' % str(detall)[:400]))
    if not be:
        mal.append(text)


def cas(zones):
    a = llocs.llegeix('dades', 'actual.json')
    est = a.pop('est', None) or {'data': str(dt.date.fromisoformat(a['data']) + dt.timedelta(days=9)), 'zones': {}, 'mapa': a['mapa']}
    if zones:
        a['est'] = {**est, 'zones': {z: est['zones'].get(z) or a['zones'][z] for z in zones}}
    return a


for nom, zones in (('dues zones', (PERAFITA, TER)), ('una zona', (TER,)), ('cap zona', ())):
    a = cas(zones)
    with contextlib.redirect_stderr(io.StringIO()):
        r = llocs.calcula(a)
    n = 0
    for k in ('cims', 'refugis', 'estacions', 'rutes'):
        dolents = []
        for i, c in r[k].items():
            zs = c.get('zones') or [c['zona']]
            toca = a['est']['data'] if zones and all(z in zones for z in zs) else a['data']
            n += toca != a['data']
            # Unes pistes en dues zones amb dates diferents surten senceres de la imatge vella: aquí només compta la zona principal
            if (c.get('data') or a['data']) != toca and not (k == 'estacions' and c['pct'] is not None):
                dolents.append((i, c.get('data'), toca))
        ok(not dolents, '%s: %s, cada un amb la data de la seva zona' % (nom, k), dolents)
    ok(bool(n) == bool(zones), '%s: hi ha llocs amb la imatge nova només si toca' % nom, n)
    for i in ('lles', 'aransa'):
        c = r['estacions'].get(i)
        if c and c['pct'] is None:
            ok(c.get('data') == (a['est']['data'] if PERAFITA in zones else None), '%s: %s, sense xifra però amb la data del seu mapa' % (nom, i), c.get('data'))

for l, vol in (('ca', 'A la del 24 de desembre'), ('es', 'En la del 24 de diciembre'), ('en', 'from 24 December')):
    ok(vol in llocs_pagines.tapada({'_tapada': '2026-12-24'}, l) and llocs_pagines.tapada({}, l) == '', l + ': una ruta tapada a la imatge nova diu per què surt amb la d\'abans')
print('%d errors.' % len(mal))
sys.exit(1 if mal else 0)
