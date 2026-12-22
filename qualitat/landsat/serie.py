#!/usr/bin/env python3
"""Neu mitjana de cada hivern (1 de novembre - 31 de maig) amb Landsat, de 1984-85 a 2020-21 -> dades/clima/landsat.json

Parteix de qualitat/landsat/passades.csv (el fa passades.py). No fa servir Earth Engine ni la xarxa.

Landsat passa cada 8-16 dies i sovint hi ha núvols: la mitjana de les imatges clares sola dependria de si han caigut al
gener o al maig. Per això es mira quant s'aparta cada imatge de la corba habitual d'aquell dia (Sentinel-2, 2017-18 a
2025-26), s'interpola aquesta diferència i se suma a la corba. Lluny de la primera i de l'última imatge, la diferència
s'esvaeix en 30 dies.

Marge: el calendari d'imatges de cada hivern s'aplica a totes les altres temporades de MODIS, que té dades diàries, i es
mira quant s'equivoca la mitjana. Es desa ±2 vegades l'error quadràtic. Només és l'error per falta d'imatges: no hi entra
la diferència entre satèl·lits.

    pip install numpy
    python qualitat/landsat/serie.py             # escriu dades/clima/landsat.json
    python qualitat/landsat/serie.py --comprova  # no desa res: surt amb error si el fitxer no és el que toca
"""
import collections
import csv
import datetime as dt
import json
import os
import sys

import numpy as np

AQUI = os.path.dirname(os.path.abspath(__file__))
DADES = os.path.join(os.path.dirname(os.path.dirname(AQUI)), 'dades')
SORTIDA = os.path.join(DADES, 'clima', 'landsat.json')
TOTA = "Tota l'àrea"
ANYS = range(1984, 2021)
ANYS_S2 = range(2017, 2026)      # temporades acabades: la corba no canvia cada dia
ANYS_MODIS = range(2000, 2026)
DIES = np.arange(212)            # de l'1 de novembre al 31 de maig
ESVAEIX = 30
SENSE_DADES_MAX = 50             # % sense dades d'una imatge Sentinel-2


def llegeix(*cami):
    with open(os.path.join(DADES, *cami), encoding='utf-8') as f:
        return json.load(f)


def hivern(data):
    """('1985-01-16') -> (1984, 76): any d'inici i dies des de l'1 de novembre."""
    d = dt.date.fromisoformat(data)
    a = d.year if d.month >= 11 else d.year - 1
    return a, (d - dt.date(a, 11, 1)).days


def suau(v, k=15):
    return np.convolve(np.pad(v, k, mode='edge'), np.ones(2 * k + 1) / (2 * k + 1), 'valid')


def corba_habitual(zona, dies):
    anys = collections.defaultdict(dict)
    for d in dies:
        a, t = hivern(d['data'])
        z = d['zones'].get(zona)
        if t < len(DIES) and z and z['pct_nevat'] is not None and (z['pct_sense_dades'] or 0) <= SENSE_DADES_MAX:
            anys[a][t] = z['pct_nevat']
    return suau(np.mean([np.interp(DIES, sorted(anys[a]), [anys[a][t] for t in sorted(anys[a])]) for a in ANYS_S2], 0))


def modis(zona, temporades):
    out = {}
    for a, r in temporades.items():
        i = (dt.date(a, 11, 1) - dt.date.fromisoformat(r['inici'])).days
        v = np.array([np.nan if x is None else x for x in r['modis']['zones'][zona]['total'][i:i + len(DIES)]], float)
        be = ~np.isnan(v)
        if len(v) == len(DIES) and be.mean() > 0.98:
            out[a] = np.interp(DIES, DIES[be], v[be])
    return out


def mitjana(obs, corba):
    """Mitjana de l'hivern a partir d'unes quantes imatges: {dia: % nevat}."""
    q = np.array(sorted(obs))
    dif = np.interp(DIES, q, np.array([obs[t] for t in q]) - corba[q])
    lluny = np.maximum(q[0] - DIES, DIES - q[-1])
    return float((corba + dif * np.clip(1 - lluny / ESVAEIX, 0, 1)).mean())


def calcula():
    imatges = collections.defaultdict(lambda: collections.defaultdict(list))
    with open(os.path.join(AQUI, 'passades.csv'), encoding='utf-8') as f:
        for r in csv.DictReader(f):
            a, t = hivern(r['data'])
            if a in ANYS and t < len(DIES):
                imatges[r['zona'], a][t].append(float(r['pct_nevat']))
    dies = llegeix('serie.json')['dies']
    temporades = {a: llegeix('clima', 'temporada_%d.json' % a) for a in ANYS_MODIS}
    arees = {z: v['total'] for z, v in llegeix('clima', 'resum.json')['arees_km2'].items()}
    zones = [z for z in arees if z != TOTA]
    pes = np.array([arees[z] for z in zones]) / sum(arees[z] for z in zones)
    s2 = {z: corba_habitual(z, dies) for z in zones}
    mo = {z: modis(z, temporades) for z in zones}
    anys_mo = sorted(set.intersection(*(set(mo[z]) for z in zones)))

    hiverns = []
    for a in ANYS:
        obs = {z: {t: np.mean(v) for t, v in imatges[z, a].items()} for z in zones}
        val = [mitjana(obs[z], s2[z]) for z in zones]
        # Error de cada altra temporada MODIS amb aquest calendari; la corba es fa sense la temporada que es prova
        err = np.array([[mitjana({t: mo[z][k][t] for t in obs[z]}, np.mean([mo[z][j] for j in anys_mo if j != k], 0)) - mo[z][k].mean()
                         for z in zones] for k in anys_mo if k != a])
        marge = 2 * np.sqrt((err ** 2).mean(0))
        fila = {z: {'pct': round(val[i], 1), 'marge': round(float(marge[i]), 1), 'imatges': len(obs[z])} for i, z in enumerate(zones)}
        fila[TOTA] = {'pct': round(float(pes @ val), 1), 'marge': round(float(2 * np.sqrt(((err @ pes) ** 2).mean())), 1),
                      'imatges': int(np.median([len(obs[z]) for z in zones]))}
        hiverns.append({'temporada': a, 'zones': fila})
    return {
        'descripcio': "Part del terreny entre 1.000 i 3.200 m coberta de neu, de mitjana, cada hivern (1 de novembre - 31 de maig). "
                      "Landsat 4, 5, 7 i 8, 30 m. Estimació BETA. No s'ha de comparar amb els percentatges de Sentinel-2 ni de MODIS: "
                      "Landsat dona uns 2 punts més de neu que Sentinel-2 en els hiverns comuns.",
        'camps': {'temporada': "any d'inici de l'hivern", 'pct': '% nevat mitjà', 'marge': "± punts, per falta d'imatges (2 vegades l'error quadràtic)",
                  'imatges': "dies amb imatge clara (a tota l'àrea, la mediana de les zones)"},
        'metode': 'qualitat/landsat/serie.py',
        'hiverns': hiverns,
    }


def main():
    text = json.dumps(calcula(), ensure_ascii=False, separators=(',', ':')).replace('{"temporada"', '\n{"temporada"') + '\n'
    if '--comprova' in sys.argv:
        with open(SORTIDA, encoding='utf-8') as f:
            igual = f.read() == text
        print('landsat.json: %s' % ('correcte' if igual else 'NO coincideix amb el càlcul'))
        sys.exit(0 if igual else 1)
    with open(SORTIDA, 'w', encoding='utf-8') as f:
        f.write(text)
    print('Desat', SORTIDA)


if __name__ == '__main__':
    main()
