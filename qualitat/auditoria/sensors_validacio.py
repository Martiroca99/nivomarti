#!/usr/bin/env python3
"""Quins dies de sensor de gruix no poden fer de referència a la validació (dades/validacio/sensors_descartats.json).

  python qualitat/auditoria/sensors_validacio.py METEO.csv [METEO2.csv ...] [--desa]

Alguns sensors han marcat uns quants centímetres amb la terra nua (herba, zero desplaçat). Aquell dia l'error és del
sensor i no del satèl·lit. La regla s'aplica igual a totes les estacions i temporades de dades/validacio/ i NO mira què hi veia
el satèl·lit: triar els dies pel resultat faria pujar l'encert sense cap mèrit.

METEO.csv: temperatura i precipitació diàries a cada estació, estimades amb les ALTRES estacions
(python qualitat/meteo/meteo.py estacions DIR LLISTA.csv SORTIDA.csv). No fa servir cap lectura de gruix.

1. Compte de neu possible (mm d'aigua), favorable a la neu en la precipitació i en la fosa: cada dia s'hi suma tota la precipitació
   corregida pel vent si la mínima és de 3 °C o menys (si no, la part que cau com a neu) i se'n fonen 2 mm per grau i dia, la part
   baixa del que es publica. La temperatura és interpolada: a Das, de novembre a febrer, surt entre 1,5 i 3 °C massa alta.
   DIA IMPOSSIBLE: el sensor marca 2 cm o més, el compte acaba a zero aquell dia i els dos d'abans, i abans de fondre res no hi
   havia ni 2 mm (2 cm de neu nova). Sense aquesta última condició, la neu caiguda de matinada i fosa a la tarda comptava com si
   no hi hagués sigut, i el satèl·lit passa al matí.
2. HIVERN NO FIABLE d'un sensor: 20 dies impossibles o més, i almenys la meitat dels seus dies «amb neu». En una estació alta el
   compte s'equivoca algun dia (ombra, inversió): per això un dia sol no n'hi ha prou.
3. Es descarten els dies impossibles dels hiverns no fiables, i cap més. Un dia dubtós es queda.
Sense dada de temperatura o precipitació, el dia no es descarta; si en falta cap dins d'una temporada, el programa s'atura, perquè
el compte tornaria a començar de zero amb neu a terra.

Cal tornar-lo a passar amb --desa cada juny, quan s'acaba la temporada (validacio.yml ho recorda).
"""
import collections
import csv
import datetime as dt
import glob
import json
import os
import re
import sys

ARREL = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DIR = os.path.join(ARREL, 'dades', 'validacio')
SORTIDA = os.path.join(DIR, 'sensors_descartats.json')
NEU_CM = 2                      # com a validacio/valida_neu.py
MINIMA_NEU, FOSA_MM = 3, 2      # °C; mm per grau i dia
DIES_SENSE_NEU = 3              # el dia i els dos d'abans
NEU_MM = 2                      # mm d'aigua: 2 cm de neu nova, a 100 kg/m³
MIN_DIES, MIN_PART = 20, 0.5    # per dir que un hivern no és fiable
MATEIX_LLOC = {'CU': 'YN'}      # Vielha: la temperatura i la precipitació de Vielha - Elipòrt, al mateix poble


def dia(data, n):
    return (dt.date.fromisoformat(data) + dt.timedelta(n)).isoformat()


def temporada(data):
    return int(data[:4]) - (int(data[5:7]) < 8)


def llegeix_gruix():
    """Noms i gruix diari de cada estació. La columna del satèl·lit no es llegeix."""
    noms, gruix = {}, collections.defaultdict(dict)
    for f in sorted(glob.glob(os.path.join(DIR, 'temporada_*.json'))):
        with open(f, encoding='utf-8') as fh:
            t = json.load(fh)
        noms.update({k: re.sub(r'\s*\([\d.,]+ m\)', '', e['nom']).strip() for k, e in t['estacions'].items()})
        for codi, data, cm, _ in t['modis']:
            gruix[codi][data] = cm
        for fila in t['s2']:
            gruix[fila[0]].setdefault(fila[1], fila[2])
    return noms, gruix


def llegeix_meteo(fitxers):
    meteo = collections.defaultdict(dict)
    for f in fitxers:
        with open(f, encoding='utf-8') as fh:
            for r in csv.DictReader(fh):
                if r['T'] and r['Tmin'] and r['P']:
                    meteo[r['codi']][r['dia']] = [float(r[k] or 0) for k in ('T', 'Tmin', 'P', 'P_corr', 'f_neu')]
    for a, b in MATEIX_LLOC.items():
        meteo.setdefault(a, meteo[b])
    return meteo


def neu_possible(meteo, minima=MINIMA_NEU, fosa=FOSA_MM):
    """data -> mm d'aigua que hi podria haver en forma de neu, com a molt: (abans de fondre la d'aquell dia, al final del dia)."""
    compte, mm, abans = {}, 0, None
    for d in sorted(meteo):
        if abans is None or temporada(abans) != temporada(d):
            mm = 0
        elif dia(abans, 1) != d:
            sys.exit('Falten dies de temperatura o precipitació entre el %s i el %s' % (abans, d))
        t, tmin, p, p_corr, f_neu = meteo[d]
        alt = mm + max(p, p_corr) * (1 if tmin <= minima else f_neu)
        mm = max(0, alt - fosa * max(0, t))
        compte[d], abans = (alt, mm), d
    return compte


def descarta(gruix, meteo, min_dies=MIN_DIES, min_part=MIN_PART, neu_mm=NEU_MM, **k):
    """[(codi, temporada, dies amb neu segons el sensor, dies impossibles)] dels hiverns no fiables."""
    out = []
    for codi in sorted(gruix):
        compte = neu_possible(meteo.get(codi, {}), **k)
        per = collections.defaultdict(lambda: ([], []))
        for d, cm in sorted(gruix[codi].items()):
            if cm is None or cm < NEU_CM:
                continue
            per[temporada(d)][0].append(d)
            if all(compte.get(dia(d, -n), (0, 1))[1] == 0 for n in range(DIES_SENSE_NEU)) and compte[d][0] < neu_mm:
                per[temporada(d)][1].append(d)
        out += [(codi, t, neu, imp) for t, (neu, imp) in sorted(per.items()) if len(imp) >= min_dies and len(imp) >= min_part * len(neu)]
    return out


def main():
    fitxers = [a for a in sys.argv[1:] if not a.startswith('--')]
    if not fitxers:
        sys.exit(__doc__)
    noms, gruix = llegeix_gruix()
    meteo = llegeix_meteo(fitxers)
    sense = [noms[c] for c in gruix if c not in meteo]
    if sense:
        sys.exit('Sense temperatura ni precipitació: %s' % ', '.join(sense))
    res = descarta(gruix, meteo)
    for codi, t, neu, imp in res:
        print('%-22s %d-%02d  %3d dies impossibles de %3d amb neu segons el sensor' % (noms[codi], t, (t + 1) % 100, len(imp), len(neu)))
    base = {(c, t) for c, t, _, _ in res}
    print('%d dies. Amb altres valors, dies i hiverns que hi entren (+) o en surten (-):' % sum(len(imp) for *_, imp in res))
    for k in ({'minima': 1}, {'minima': 4}, {'fosa': 1.5}, {'fosa': 4}, {'min_dies': 10}, {'min_dies': 30}, {'min_part': 1 / 3}, {'min_part': 2 / 3},
              {'neu_mm': 0.1}, {'neu_mm': 4}, {'neu_mm': 1e9}):
        r = descarta(gruix, meteo, **k)
        x = {(c, t) for c, t, _, _ in r}
        print('  %s: %d dies, %s' % (k, sum(len(imp) for *_, imp in r), ' '.join(['+%s %d' % (noms[c], t) for c, t in sorted(x - base)] + ['-%s %d' % (noms[c], t) for c, t in sorted(base - x)]) or 'els mateixos'))
    if '--desa' in sys.argv:
        ultim = max(d for m in meteo.values() for d in m)
        with open(SORTIDA, 'w', encoding='utf-8') as fh:
            json.dump({'criteri': 'qualitat/auditoria/sensors_validacio.py', 'revisat_fins': ultim,
                       'hiverns': [{'codi': c, 'nom': noms[c], 'temporada': t, 'dies_neu_sensor': len(neu), 'dies': imp} for c, t, neu, imp in res]},
                      fh, ensure_ascii=False, separators=(',', ':'))
            fh.write('\n')


if __name__ == '__main__':
    main()
