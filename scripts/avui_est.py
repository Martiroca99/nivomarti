#!/usr/bin/env python3
"""Posa al dia el bloc «est» de dades/avui.json (el giny de cada zona) quan canvia el d'actual.json (scripts/est.py).

avui.json l'escriu xarxes/targeta.py després de cada imatge de tota l'àrea. La de l'est arriba per un altre camí (la feina «est»
d'andorra.yml): aquí només es canvia el bloc, amb el mateix càlcul (serie_s2.avui_est). La resta del fitxer no es toca.

Ús: python scripts/avui_est.py
"""
import json
import os
import sys

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ARREL, 'scripts'))
from serie_s2 import avui_est  # noqa: E402


def llegeix(f):
    with open(os.path.join(ARREL, 'dades', f), encoding='utf-8') as g:
        return json.load(g)


def main():
    act, avui = llegeix('actual.json'), llegeix('avui.json')
    if avui.get('data') != act.get('data'):
        print('avui.json encara és d\'una altra imatge: el refarà xarxes/targeta.py.')
        return
    bloc = avui_est(act, llegeix('serie.json')['dies'])
    if bloc == avui.get('est'):
        print('avui.json ja va amb la imatge de l\'est.')
        return
    avui.pop('est', None)
    if bloc:
        avui['est'] = bloc
    with open(os.path.join(ARREL, 'dades', 'avui.json'), 'w', encoding='utf-8') as g:
        json.dump(avui, g, ensure_ascii=False, separators=(',', ':'))
    print('avui.json:', 'zones de l\'est del ' + bloc['data'] if bloc else 'sense imatge de l\'est')


if __name__ == '__main__':
    main()
