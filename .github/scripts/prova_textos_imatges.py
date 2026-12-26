#!/usr/bin/env python3
"""Textos de les imatges per compartir: «de l'1» i «de l'11» en català, i el terreny no vist dit amb paraules (xarxes/targeta.py i
targeta.js); l'any en català («del 2026»), i el logo nou a totes les targetes i a la story. Ús: python3 .github/scripts/prova_textos_imatges.py"""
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
for dia, llengua, espera in (('2026-12-21', 'ca', '21 de desembre del 2026'), ('2026-12-21', 'es', '21 de diciembre de 2026'), ('2026-12-21', 'en', '21 December 2026')):
    mira('%s en %s, amb l\'any com al web' % (dia, llengua), T.data_llarga(dia, llengua), espera)

# Cada targeta (la general, la de cada pàgina, la de la postal) i la story porten el logo de debò (img/app), i cap «❄» de lletra
import story as S  # noqa: E402
fets, logo, escriu = [], T.logo, T.escriu


def amb_logo(im, x, y, mida):
    fets.append('logo')
    return logo(im, x, y, mida)


T.logo = S.logo = amb_logo
act, hab, terc, val = T.llegeix()
fons = T.fons_del_dia(act)
postal, foto = T.ultima_postal()
for ll in ('ca', 'es', 'en'):
    for nom, fes in (('general', lambda: T.pinta(ll, act, hab, terc, fons)), ('crònica', lambda: T.pinta_pagina(ll, 'cronica', act, hab, val, fons)),
                     ('postal', lambda: T.pinta_postal(ll, postal, foto)), ('story', lambda: (S.imatge(ll), []))):
        fets.clear()
        _, mal = fes()
        mira('%s (%s): un logo i cap text trepitjat' % (nom, ll), (len(fets), mal), (1, []))
for f in ('targeta.py', 'story.py', 'targeta_regio.py'):
    mira('xarxes/%s: sense «❄»' % f, '❄' in open(os.path.join(ARREL, 'xarxes', f), encoding='utf-8').read(), False)
print('%d errors' % errors)
sys.exit(1 if errors else 0)
