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
        vist, buits = set(), set()
        for fila in re.findall(r'<tr[^>]*><th scope="row">.*?</tr>', s):
            c = [text(x) for x in re.findall(r'<t[hd].*?</t[hd]>', fila)]
            y = int(c[0][:4])
            if y not in H or all(v is None for v in H[y]):      # un hivern sencer sense dades bones: hi surt, sense cap xifra
                buits.add(y)
                if c[1:] != ['–', '–', '–', '0 %']:
                    dolents.append((pre + nom, y, c))
                continue
            g = [v for i, v in enumerate(H[y]) if v is not None and (dt.date(y, 11, 1) + dt.timedelta(i)).month not in HERBA.get(codi, ())]
            vist.add(y)
            if int(re.sub(r'\D', '', c[1])) != max(g) or int(c[3]) != sum(v >= 10 for v in g):
                dolents.append((pre + nom, y, c, max(g), sum(v >= 10 for v in g)))
        desc = html.unescape(re.search(r'<meta name="description" content="([^"]*)"', s).group(1))
        rec = max(v for y in vist for i, v in enumerate(H[y]) if v is not None and (dt.date(y, 11, 1) + dt.timedelta(i)).month not in HERBA.get(codi, ()))
        if not re.search(r': %d\u00a0cm \(' % rec, desc.replace('.', '').replace(',', '')):
            dolents.append((pre + nom, 'rècord a la descripció', rec, desc))
        esperats = {y for y, g in H.items() if any(v is not None for v in g)}
        if vist != esperats or buits != set(range(min(esperats), max(esperats))) - esperats:
            dolents.append((pre + nom, 'hiverns', sorted(esperats ^ vist), sorted(buits)))
mira('màxims i dies amb neu, iguals que les dades', not dolents, dolents[:4])

# L'avís del vent: el fort, als punts ventats; el suau, a Ulldeter; a la resta, cap
ventats, dolents = {c for c, x in fg.llegeix('dades', 'gruix_v6.json')['est'].items() if x.get('vent')}, []
for codi, nom in slugs.items():
    for l in fg.IDIOMES:
        s = open(os.path.join(ARREL, fg.pre(l) + 'gruix/%s.html' % nom), encoding='utf-8').read()
        avis = [html.unescape(x) for x in re.findall(r'<p class="fg-vent">(.*?)</p>', s)]
        if avis != ([fg.T[l]['n_vent']] if codi in ventats else [fg.T[l]['n_vent_sovint']] if codi == fg.VENT_SOVINT else []):
            dolents.append((l, nom, avis))
mira('l\'avís del vent, només on toca', ventats and fg.VENT_SOVINT in slugs and not dolents, dolents[:4])

# Les frases, amb hiverns inventats: el que ha fallat alguna vegada (auditoria del 30-12-2026)
def pag(H, ultim, codi='99130010', l='ca'):
    """(frase de dalt, rècords, dies amb neu) d'una estació amb aquests hiverns."""
    H = {y: list(g) for y, g in H.items()}
    R = fg.resum(codi, H, ultim)
    return text(fg.frase(R, l, codi)), text(fg.bloc_records(R, l)), text(re.sub(r'<details.*', '', fg.bloc_dies(R, l, codi), flags=re.S)), R


def hivern(y, v, pic=None):
    g = [v] * fg.n_dies(y, '')
    if pic:
        g[pic[0]] = pic[1]
    return g


D, NB = dt.date, fg.NB
base = {y: hivern(y, 20 + y - 2021, (100, 100 + y - 2021)) for y in range(2021, 2026)}
_, r, d, _ = pag({**base, 2026: [60] * 59}, D(2026, 12, 29))
mira('el màxim d\'un mateix dia compta l\'hivern en curs', 'Màxim un 29 de desembre 60 cm aquest hivern' in r, r)
_, r, d, _ = pag({**base, 2026: [None] * 20 + [15] * 39}, D(2026, 12, 29))
mira('amb forats, els dies amb neu no es comparen amb els altres hiverns', 'dels 39 amb dades' in d and 'Hi falten dades de 20 dies' in d and 'mediana' not in d, d)
forat = dict(base, **{})
forat[2023] = hivern(2023, 20, (100, 101))
forat[2023][101:120] = [None] * 19
_, r, _, _ = pag({**forat, 2024: hivern(2024, 20, (100, 140)), 2025: hivern(2025, 20, (50, 90)), 2022: hivern(2022, 20), 2021: hivern(2021, 20), 2026: [0] * 59}, D(2026, 12, 29))
mira('un forat al costat del pic: «com a mínim» i sense dir quants centímetres menys', 'com a mínim. Hi falten dades del 10 al 28 de febrer de 2024' in r and 'cm menys' not in r, r)
mira('sense neu, el màxim no té dia ni percentatge', '0 cm encara no hi ha hagut neu' in r and '0 % del rècord' not in r, r)
_, r, _, _ = pag({**{y: hivern(y, 20, (90, 80)) for y in (2021, 2022)}, 2023: hivern(2023, 20, (90, 120)), 2024: hivern(2024, 20), 2026: [120] * 59}, D(2026, 12, 29))
mira('els empats es diuen tots, i el rècord igualat', 'són el 2021-22 i el 2022-23: 80 cm' in r and 'Aquest hivern l\'ha igualat' in r, r)
f, _, d, _ = pag({**{y: [11] * 11 + [5] * 201 for y in range(2021, 2026)}, 2026: [1] * 59}, D(2026, 12, 29))
mira('«d\'11 dies»', 'és d\'11 dies' in d and 'de 11' not in d + f, (f, d))
f = [pag({**base, 2026: [1] * 59}, D(2026, 12, 29), l=l)[0] for l in ('ca', 'es', 'en')]
mira('1 cm, en els tres idiomes', 'hi havia 1 cm' in f[0] and 'había 1 cm' in f[1] and 'the snow was 1 cm deep' in f[2], f)
d = [pag({**base, 2026: [15]}, D(2026, 11, 1), l=l)[2] for l in ('ca', 'es', 'en')]
mira('l\'1 de novembre: «1 dia»', '1 d\'1 dia ' in d[0] and '1 de 1 día ' in d[1] and '1 of 1 day ' in d[2], d)
f, _, _, R = pag(base, D(2026, 12, 10))
mira('sense cap lectura aquest hivern, la data porta l\'any', R['ara'] is None and 'de maig de 2026' in f, f)
_, r, _, R = pag({2024: hivern(2024, 20), 2025: hivern(2025, 30)}, D(2026, 5, 31))
mira('un hivern acabat ja compta com a acabat', R['acabats'] == 2 and 'Amb 2 hiverns de dades' in r, r)
mira('la mediana s\'arrodoneix com al gràfic', fg.mediana([36, 37]) == 37 and fg.mediana([26, 27]) == 27)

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
