#!/usr/bin/env python3
"""Comprovacions de l'auditoria de validacio.html (30-XII-2026): d'on surten les frases de la pàgina que no
vénen de validacio.json ni de validacio_productes.json. Només llegeix dades/validacio/ i, amb --temperatura,
la temperatura de les estacions (XEMA, dades obertes). No escriu res ni fa servir Earth Engine.

  python qualitat/auditoria/validacio_dec26.py [--temperatura]

Si es torna a calcular la validació (un altre llindar, més temporades), cal tornar-lo a passar i mirar si les
frases encara són certes.
"""
import collections
import concurrent.futures
import glob
import json
import os
import random
import statistics as st
import sys
import urllib.parse
import urllib.request

ARREL = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
NEU_CM, NDSI_MODIS = 2, 40      # els llindars de validacio/valida_neu.py


def llegeix():
    est, s2, md = {}, [], []
    for f in sorted(glob.glob(os.path.join(ARREL, 'dades', 'validacio', 'temporada_*.json'))):
        with open(f, encoding='utf-8') as fh:
            t = json.load(fh)
        est.update(t['estacions'])
        s2 += [dict(zip(t['camps_s2'], x), temp=t['temporada']) for x in t['s2']]
        md += [dict(zip(t['camps_modis'], x)) for x in t['modis']]
    return est, [p for p in s2 if p['clar']], {(p['codi'], p['data']): p for p in md if p['ndsi_snow_cover'] <= 100}


def terra(p):
    return p['gruix_cm'] >= NEU_CM


def encert(ps):
    return 100 * sum(bool(p['neu']) == terra(p) for p in ps) / len(ps)


def sentinel_modis(s2, md, repeticions=5000):
    """Diferència d'encert els mateixos dies, amb l'interval del 95 % remostrejant estacions senceres."""
    per = collections.defaultdict(lambda: [0, 0])
    for p in s2:
        m = md.get((p['codi'], p['data']))
        if m:
            per[p['codi']][0] += (bool(p['neu']) == terra(p)) - ((m['ndsi_snow_cover'] >= NDSI_MODIS) == terra(p))
            per[p['codi']][1] += 1
    v, rnd = list(per.values()), random.Random(20261230)
    difs = []
    for _ in range(repeticions):
        x = rnd.choices(v, k=len(v))
        difs.append(100 * sum(a for a, _ in x) / sum(n for _, n in x))
    difs.sort()
    return 100 * sum(a for a, _ in v) / sum(n for _, n in v), difs[int(.025 * repeticions)], difs[int(.975 * repeticions)], per


def temperatura(p):
    """Mitjana de 9 a 13 h UTC de la temperatura de l'estació aquell dia (XEMA, variable 32)."""
    q = {'$select': 'data_lectura,valor_lectura', '$limit': 200, '$where': "codi_estacio='%s' AND codi_variable='32' AND data_lectura "
         "between '%sT09:00:00' and '%sT12:59:59'" % (p['codi'], p['data'], p['data'])}
    u = 'https://analisi.transparenciacatalunya.cat/resource/nzvn-apee.json?' + urllib.parse.urlencode(q)
    for _ in range(3):
        try:
            with urllib.request.urlopen(u, timeout=40) as r:
                v = [float(x['valor_lectura']) for x in json.load(r)]
            return st.mean(v) if v else None
        except OSError:
            continue
    return None


def main():
    est, s2, md = llegeix()
    nom = {k: e['nom'] for k, e in est.items()}
    d, a, b, per = sentinel_modis(s2, md)
    print('Sentinel-2 menys MODIS, mateixos dies: %+.1f punts (interval del 95 %% per estacions: %+.1f a %+.1f)' % (d, a, b))
    print('  parelles de més per estació:', ', '.join('%s %+d' % (nom[k], v[0]) for k, v in sorted(per.items(), key=lambda x: -x[1][0])))

    print('Encert per mes, amb totes les estacions i sense Ulldeter ni Núria:')
    for m in ('11', '12', '01', '02', '03', '04', '05'):
        x = [p for p in s2 if p['data'][5:7] == m]
        print('  %s: %.1f %% / %.1f %%' % (m, encert(x), encert([p for p in x if not nom[p['codi']].startswith(('Ulldeter', 'Núria'))])))

    hivern = [p for p in s2 if p['data'][5:7] in ('12', '01', '02') and p['neu'] and not terra(p)]
    print('Falses alarmes de desembre a febrer: %d; d\'Ulldeter i Núria, %d' % (len(hivern), sum(nom[p['codi']].startswith(('Ulldeter', 'Núria')) for p in hivern)))
    print('Detecció a Malniu segons el gruix:')
    x = [p for p in s2 if nom[p['codi']].startswith('Malniu') and terra(p)]
    for lo, hi in ((2, 10), (10, 30), (30, 1000)):
        g = [p for p in x if lo <= p['gruix_cm'] < hi]
        print('  %d-%d cm: %d de %d' % (lo, hi, sum(bool(p['neu']) for p in g), len(g)))

    baixa = [p for p in s2 if est[p['codi']]['alt'] < 1800 and terra(p)]
    omissions = [p for p in baixa if not p['neu']]
    tres = [p for p in omissions if p['temp'] in (2023, 2024) and nom[p['codi']].startswith(('Das', 'Molló', 'Vielha - Elipòrt'))]
    modis = [md[p['codi'], p['data']]['ndsi_snow_cover'] >= NDSI_MODIS for p in tres if (p['codi'], p['data']) in md]
    print('Omissions per sota de 1.800 m: %d; %d amb menys de 10 cm; %d amb NDSI negatiu' % (
        len(omissions), sum(p['gruix_cm'] < 10 for p in omissions), sum(p['ndsi'] < 0 for p in omissions)))
    print('  de Das, Molló i Vielha - Elipòrt el 2023-24 i el 2024-25: %d; MODIS hi veia neu %d vegades de %d' % (len(tres), sum(modis), len(modis)))
    det = (len(baixa) - len(omissions)) / (len(baixa) - len(tres))
    print('  detecció sense aquestes omissions: %.0f %%' % (100 * det))
    with open(os.path.join(ARREL, 'dades', 'validacio_productes.json'), encoding='utf-8') as fh:
        franges = json.load(fh)['representativitat']['franges']      # la primera és la de sota de 1.800 m
    print('  detecció segons la superfície de cada franja: %.0f %%; sense aquestes omissions: %.0f %%' % tuple(
        100 * sum(f['superficie_pct'] * (x if i == 0 else f['pod']) for i, f in enumerate(franges)) / sum(f['superficie_pct'] for f in franges)
        for x in (franges[0]['pod'], det)))
    for m in ('04', '05'):
        x = [p for p in s2 if p['data'][5:7] == m]
        print('  encert del mes %s: %.1f %%; sense aquestes omissions: %.1f %%' % (m, encert(x), encert([p for p in x if p not in tres])))
    if '--temperatura' in sys.argv:
        vistes = [p for p in s2 if est[p['codi']]['alt'] < 1800 and terra(p) and p['neu']]
        with concurrent.futures.ThreadPoolExecutor(12) as ex:
            for et, ps in (('omissions', omissions), ('neu vista', vistes)):
                t = [x for x in ex.map(temperatura, ps) if x is not None]
                print('  temperatura de 9 a 13 h, %s: %d dies, mediana %.1f °C, %d de 10 °C o més' % (et, len(t), st.median(t), sum(x >= 10 for x in t)))


if __name__ == '__main__':
    main()
