#!/usr/bin/env python3
"""Fitxes de les estacions que mesuren el gruix (scripts/fitxes_gruix.py): cap estació del mapa sense pàgina, i les xifres de la taula
i dels rècords surten iguals tornades a comptar des dels fitxers de dades. Sense xarxa.

python3 .github/scripts/prova_fitxes_gruix.py
"""
import datetime as dt
import html
import json
import os
import re
import sys

ARREL = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ARREL, 'scripts'))
import fitxes_gruix as fg  # noqa: E402
from gruix_sensors import HERBA, NO_ES_NEU  # noqa: E402

errors = []


def mira(que, be, detall=''):
    print('  %s %s%s' % ('✓' if be else '✗', que, '' if be else ' · %s' % (detall,)))
    if not be:
        errors.append(que)


def text(s):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s))).strip()


dies = {int(f[:4]): fg.llegeix('dades', 'gruix', 'dies', f) for f in sorted(os.listdir(os.path.join(ARREL, 'dades', 'gruix', 'dies')))}
vells = fg.llegeix('dades', 'gruix', 'historia_2009_2020.json')
slugs = fg.fitxes()
mapa = {c for c, x in dies[max(dies)]['est'].items() if x['z'] >= 1400}
mira('totes les estacions del mapa tenen pàgina', mapa <= set(slugs), sorted(mapa - set(slugs)))
falten = [p for n in slugs.values() for p in ('gruix/%s.html' % n, 'es/gruix/%s.html' % n, 'en/gruix/%s.html' % n) if not os.path.exists(os.path.join(ARREL, p))]
mira('%d estacions en els tres idiomes' % len(slugs), not falten, falten[:5])

dolents = []
for codi, nom in slugs.items():
    H = {int(y): g for y, g in vells.get(codi, {}).items()}
    H.update({y: d['est'][codi]['g'] for y, d in dies.items() if codi in d['est']})
    for pre in ('', 'es/', 'en/'):
        s = open(os.path.join(ARREL, pre + 'gruix/%s.html' % nom), encoding='utf-8').read()
        vist = set()
        for fila in re.findall(r'<tr[^>]*><th scope="row">.*?</tr>', s):
            c = [text(x) for x in re.findall(r'<t[hd].*?</t[hd]>', fila)]
            y = int(c[0][:4])
            g = [v for i, v in enumerate(H[y]) if v is not None and (dt.date(y, 11, 1) + dt.timedelta(i)).month not in HERBA.get(codi, ())]
            vist.add(y)
            if int(re.sub(r'\D', '', c[1])) != max(g) or int(c[3]) != sum(v >= 10 for v in g):
                dolents.append((pre + nom, y, c, max(g), sum(v >= 10 for v in g)))
        desc = html.unescape(re.search(r'<meta name="description" content="([^"]*)"', s).group(1))
        rec = max(v for y in vist for i, v in enumerate(H[y]) if v is not None and (dt.date(y, 11, 1) + dt.timedelta(i)).month not in HERBA.get(codi, ()))
        if not re.search(r': %d\u00a0cm \(' % rec, desc.replace('.', '').replace(',', '')):
            dolents.append((pre + nom, 'rècord a la descripció', rec, desc))
        esperats = {y for y, g in H.items() if any(v is not None for v in g)}
        if vist != esperats:
            dolents.append((pre + nom, 'hiverns', sorted(esperats ^ vist)))
mira('màxims i dies amb neu, iguals que les dades', not dolents, dolents[:4])

# La XEMA dona mil·límetres fins al 14-11-2021. Del 14 al 15 el gruix no pot caure a la desena part a totes les estacions
a = [(e['g'][13], e['g'][14]) for c, e in dies[2021]['est'].items() if len(c) == 2 and e['g'][13] and e['g'][14]]
mira('novembre del 2021 en centímetres', a and all(x <= 4 * y + 10 for x, y in a), a)
queden = [(c, i, f) for c, i, f in NO_ES_NEU for y, d in dies.items() if c in d['est'] for k, v in enumerate(d['est'][c]['g'])
          if v is not None and i <= (dt.date(y, 11, 1) + dt.timedelta(k)).isoformat() <= f]
mira('els trams que no són neu són buits', not queden, queden[:3])
F = fg.llegeix('dades', 'gruix', 'fiabilitat.json')
mira('fiabilitat de totes les estacions, amb valors possibles', set(slugs) <= set(F['est']) and all(0 <= x['pics'] < 100 and 0 <= x['estiu'] < 300 and 0 <= x.get('validades', 0) <= 100 for x in F['est'].values()))

if errors:
    raise SystemExit('%d comprovacions fallen' % len(errors))
