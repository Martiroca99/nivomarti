#!/usr/bin/env python3
"""Posa al dia el bloc «est» de dades/avui.json (el giny de cada zona) quan canvia el d'actual.json (scripts/est.py).

avui.json l'escriu xarxes/targeta.py després de cada imatge de tota l'àrea. La de l'est arriba per un altre camí (la feina «est»
d'andorra.yml): aquí només es canvia el bloc, amb el mateix càlcul (serie_s2.avui_est). La resta del fitxer no es toca.

A una altra regió l'avui.json l'escriu scripts/neu_regio.py i les zones amb una imatge més nova, scripts/parcials_regio.py: aquí es fa el
mateix amb els fitxers de la regió, i cada zona hi porta la seva data.

Ús: python scripts/avui_est.py [regió]
"""
import json
import os
import sys

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ARREL, 'scripts'))
from serie_s2 import avui_est  # noqa: E402


DADES = os.path.join(ARREL, *sys.argv[1:2], 'dades')


def llegeix(f):
    with open(os.path.join(DADES, f), encoding='utf-8') as g:
        return json.load(g)


def main():
    act, avui = llegeix('actual.json'), llegeix('avui.json')
    if avui.get('data') != act.get('data'):
        print('avui.json encara és d\'una altra imatge: el refarà %s.' % ('scripts/neu_regio.py' if sys.argv[1:] else 'xarxes/targeta.py'))
        return
    bloc = avui_est(act, llegeix('serie.json')['dies'])
    if bloc and sys.argv[1:]:
        for nom, resum in bloc['zones'].items():
            z = act['est']['zones'][nom]
            resum.update({k: z[k] for k in ('neu_obs_ha', 'neu_est_ha', 'pct_sense_dades', 'sense_suport_ha') if k in z})
    nova_versio = bool(sys.argv[1:] and act.get('versio_nival') and avui.get('versio_nival') != act['versio_nival'])
    if nova_versio:
        avui['versio_nival'] = act['versio_nival']
    if not nova_versio and bloc == avui.get('est'):
        print('avui.json ja va amb la imatge de les zones més noves.' if bloc else 'avui.json: cap zona amb una imatge més nova.')
        return
    avui.pop('est', None)
    if bloc:
        avui['est'] = bloc
    with open(os.path.join(DADES, 'avui.json'), 'w', encoding='utf-8') as g:
        json.dump(avui, g, ensure_ascii=False, separators=(',', ':'))
    print('avui.json:', '%d zones amb una imatge més nova, fins al %s' % (len(bloc['zones']), bloc['data']) if bloc else 'cap zona amb una imatge més nova')


if __name__ == '__main__':
    main()
