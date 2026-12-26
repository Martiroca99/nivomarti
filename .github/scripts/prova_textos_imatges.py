#!/usr/bin/env python3
"""Textos de les imatges per compartir: «de l'1» i «de l'11» en català, i el terreny no vist dit amb paraules (xarxes/targeta.py i
targeta.js). Ús: python3 .github/scripts/prova_textos_imatges.py"""
import os
import re
import sys

ARREL = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path[:0] = [os.path.join(ARREL, 'xarxes'), os.path.join(ARREL, 'scripts')]
import targeta as T  # noqa: E402

errors = 0


def mira(nom, surt, espera):
    global errors
    be = surt == espera
    errors += not be
    print(('ok    ' if be else 'ERROR ') + nom + ('' if be else ': surt %r i ha de ser %r' % (surt, espera)))


for dia, llengua, espera in (('2027-01-01', 'ca', "Imatge de l'1 de gener"), ('2027-01-11', 'ca', "Imatge de l'11 de gener"), ('2027-04-10', 'ca', "Imatge del 10 d'abril"),
                             ('2027-01-21', 'ca', 'Imatge del 21 de gener'), ('2027-01-11', 'es', 'Imatge del 11 de enero')):
    mira('%s en %s' % (dia, llengua), T.del_dia('Imatge del {d}', dia, llengua).startswith(espera), True)
js = open(os.path.join(ARREL, 'targeta.js'), encoding='utf-8').read()
mira('targeta.js: els tres idiomes diuen que una part no es veu', len(re.findall(r"\bnovist: '", js)), 3)
mira('targeta.js: només si és un 5 % o més, com al mapa', 'pct_sense_dades >= 5' in js, True)
print('%d errors' % errors)
sys.exit(1 if errors else 0)
