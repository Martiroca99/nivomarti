#!/usr/bin/env python3
"""Properes passades de Sentinel-2 que poden donar una imatge nova: camp «properes» de dades/actual.json.

L'àrea la fotografien dues òrbites relatives. La R051 la cobreix tota; la R008 només en veu la meitat est (cap a un 47 %),
per sota del mínim visible que cal per desar un dia (actualitza_neu.py MIN_VISIBLE), i per tant no pot renovar la xifra:
aquí no compta.

Cada satèl·lit repeteix exactament la mateixa òrbita cada 10 dies (ESA, SentiWiki, «S2 Mission»). Per això no hi ha cap
calendari escrit a mà: es miren les passades reals dels últims 10 dies a l'arxiu públic (bucket sentinel-cogs) i s'hi sumen
10 i 20 dies. Si l'ESA canvia les òrbites o retira un satèl·lit, les dates s'hi adapten soles en 10 dies.
També desa «parcials»: els dies, des de l'última imatge clara, en què només hi ha passat la R008. El web hi diu que el
satèl·lit només va veure la part est, i no que ho tapaven els núvols.
És una previsió: l'ESA pot anul·lar una adquisició, i els núvols poden tapar la imatge. No fa servir Earth Engine.
"""
import datetime as dt
import json
import os
import re
import sys
import urllib.request

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
F_ACTUAL = os.path.join(ARREL, 'dades', 'actual.json')
BUCKET = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com'
QUADRAT = 'CH'                   # rajola 31TCH: les dues òrbites hi passen
ORBITA = 'R051'                  # l'única òrbita que cobreix tota l'àrea
CICLE = 10                       # dies que triga cada satèl·lit a repetir l'òrbita
MAX_DIES = 60                    # com a molt, es mira aquest temps enrere si fa molt que no hi ha cap imatge clara


def baixa(url):
    with urllib.request.urlopen(url, timeout=30) as r:
        return r.read().decode('utf-8')


def orbites(des, avui):
    """{dia: {òrbites}} de les passades arxivades entre «des» i avui (inclosos)."""
    dies = {}
    for a, m in sorted({(d.year, d.month) for d in (des + dt.timedelta(days=i) for i in range((avui - des).days + 1))}):
        base = 'sentinel-s2-l2a-cogs/31/T/%s/%d/%d/' % (QUADRAT, a, m)
        for granul, dia in re.findall(r'/(S2[A-Z]_31T%s_(\d{8})_\d+_L2A)/<' % QUADRAT,
                                      baixa('%s/?list-type=2&delimiter=/&prefix=%s' % (BUCKET, base))):
            d = dt.datetime.strptime(dia, '%Y%m%d').date()
            if not des <= d <= avui:
                continue
            producte = json.loads(baixa('%s/%s%s/%s.json' % (BUCKET, base, granul, granul)))['properties'].get('s2:product_uri')
            orbita = re.search(r'_(R\d{3})_', producte or '')
            if orbita:
                dies.setdefault(d, set()).add(orbita.group(1))
    return dies


def properes(dies):
    return sorted({(d + dt.timedelta(days=CICLE * k)).isoformat() for d in dies for k in (1, 2)})


def main():
    avui = dt.datetime.now(dt.timezone.utc).date()
    with open(F_ACTUAL, encoding='utf-8') as f:
        actual = json.load(f)
    imatge, cicle = dt.date.fromisoformat(actual['data']), avui - dt.timedelta(days=CICLE)
    vistes = orbites(max(min(imatge, cicle), avui - dt.timedelta(days=MAX_DIES)), avui)
    dates = properes({d for d, o in vistes.items() if ORBITA in o and cicle <= d < avui})
    actual['parcials'] = sorted(d.isoformat() for d, o in vistes.items() if ORBITA not in o and d > imatge)
    actual['properes'] = dates        # buit si no se'n troba cap: el web no diu res
    with open(F_ACTUAL, 'w', encoding='utf-8') as f:
        json.dump(actual, f, ensure_ascii=False, separators=(',', ':'))
    print('Properes passades completes: %s' % (', '.join(dates) or 'cap'))
    print('Passades parcials des de la imatge: %s' % (', '.join(actual['parcials']) or 'cap'))


if __name__ == '__main__':
    sys.exit(main())
