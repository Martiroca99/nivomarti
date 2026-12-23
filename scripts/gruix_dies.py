#!/usr/bin/env python3
"""Gruix de cada estació, dia a dia, per veure el mapa «Gruix de neu» d'un dia passat (gruix.js). No fa servir Earth Engine.

  python scripts/gruix_dies.py                 posa al dia els últims dies de la temporada (actualitza.yml, cada matí)
  python scripts/gruix_dies.py --tot CAU       refà totes les temporades des del novembre del 2021 (CAU: carpeta per a les baixades)

Escriu dades/gruix/dies/AAAA.json (la temporada que comença l'1 de novembre d'AAAA i acaba el 31 de maig):
  {"inici": "AAAA-11-01", "est": {codi: {"n": nom, "z": m, "lat", "lon", "g": [cm, ...], "p": [cm, ...], "c": [cm, ...]}}}
una posició per dia i null si no hi ha lectures bones.
  g  gruix del dia: la mediana de les 8 a les 14 h UTC, com a la calibració (qualitat/gruix/calibra_gruix.py)
  p  neu nova i  c  canvi en les 24 h que acaben a les 12 h UTC, com a qualitat/gruix/calibra_24h.py
Estacions: les de 1.000 m o més que surten a dades/gruix_model.json. Fonts: XEMA (Meteocat) i Servei Meteorològic Nacional d'Andorra.
"""
import datetime as dt
import json
import os
import sys

import numpy as np
import pandas as pd

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ARREL, 'qualitat', 'gruix'))
import calibra_24h as c24  # noqa: E402
import calibra_gruix as cg  # noqa: E402

SORTIDA = os.path.join(ARREL, 'dades', 'gruix', 'dies')
PRIMERA, DIES_REFES = 2021, 6      # cada matí es refan els últims dies: el Meteocat encara hi pot corregir lectures
c24.MESOS = (11, 12, 1, 2, 3, 4, 5)
c24.HORA = 12


def temporada(d):
    return d.year - (d.month < 8)


def estacions():
    """{codi: (nom, z, lat, lon)} de les que entren al model."""
    M = json.load(open(os.path.join(ARREL, 'dades', 'gruix_model.json'), encoding='utf-8'))
    codis = set(M['nord'])
    est = {c: e for c, e in cg.andorra.ESTACIONS.items() if c in codis}
    for e in cg.socrata('yqwd-vj5e', select='codi_estacio,nom_estacio,altitud,latitud,longitud', limit=1000):
        if e['codi_estacio'] in codis:
            est[e['codi_estacio']] = (e['nom_estacio'].split(' (')[0], float(e['altitud']), float(e['latitud']), float(e['longitud']))
    return est


def diari(H):
    """Un gruix per dia. Fora queden els zeros de meteo.ad que són lectures perdudes i els salts respecte dels dies del voltant."""
    H = H.where((H >= 0) & (H <= 400))
    for c in H:
        if c in cg.andorra.ESTACIONS:
            H[c] = H[c].mask((H[c] == 0) & (H[c].rolling(7, center=True, min_periods=1).median() >= 3))
    h = H[(H.index.hour >= 8) & (H.index.hour <= 14)]
    p = h.groupby(h.index.normalize()).median()
    med = p.rolling(7, center=True, min_periods=3).median()
    return p.mask((p - med).abs() > np.maximum(35, 0.5 * med))


def series(H):
    nova, canvi = c24.en_24h(H.copy())
    t = [diari(H.copy()), nova, canvi]
    for x in t:
        x.index = x.index.normalize()
    return t


def llista(s):
    return [None if pd.isna(v) else int(round(v)) for v in s]


def desa(any_, est, G, P, C):
    ini, fi = dt.date(any_, 11, 1), dt.date(any_ + 1, 5, 31)
    dies = pd.date_range(ini, min(fi, G.index[-1].date()))
    d = {'inici': ini.isoformat(), 'est': {}}
    for c, (nom, z, la, lo) in sorted(est.items()):
        if c in G and G[c].reindex(dies).notna().any():
            d['est'][c] = {'n': nom, 'z': round(z), 'lat': round(la, 4), 'lon': round(lo, 4),
                           **{k: llista(x[c].reindex(dies)) for k, x in (('g', G), ('p', P), ('c', C))}}
    os.makedirs(SORTIDA, exist_ok=True)
    with open(os.path.join(SORTIDA, '%d.json' % any_), 'w', encoding='utf-8') as f:
        json.dump(d, f, ensure_ascii=False, separators=(',', ':'))
    print(any_, len(d['est']), 'estacions,', len(dies), 'dies')


def tot(cau):
    est = estacions()
    H = c24.baixa(cau, est)
    H = H[H.index < pd.Timestamp(dt.date.today())]      # avui encara no és sencer
    t = series(H)
    for a in range(PRIMERA, temporada(dt.date.today()) + 1):
        desa(a, est, *t)


def al_dia():
    avui = dt.date.today()
    if avui.month not in c24.MESOS:
        print('Fora de temporada: res a fer')
        return
    any_, est = temporada(avui - dt.timedelta(1)), estacions()
    fitxer = os.path.join(SORTIDA, '%d.json' % any_)
    vell = json.load(open(fitxer, encoding='utf-8')) if os.path.exists(fitxer) else {'est': {}}
    ini = pd.Timestamp(any_, 11, 1)
    n = max([len(e['g']) for e in vell['est'].values()] or [0])
    des = min(pd.Timestamp(avui) - pd.Timedelta(days=DIES_REFES), ini + pd.Timedelta(days=n))
    des = max(des, ini)
    H = recents(est, (des - pd.Timedelta(days=5)).date(), avui)
    H = H[H.index < pd.Timestamp(avui)]
    nous = series(H)
    out = []
    for k, x in zip('gpc', nous):
        v = pd.DataFrame({c: pd.Series(e[k], pd.date_range(ini, periods=len(e[k])), dtype=float) for c, e in vell['est'].items()})
        x = x[x.index >= des]
        dies = pd.date_range(ini, pd.Timestamp(avui) - pd.Timedelta(days=1))
        v = v.reindex(dies) if len(v) else pd.DataFrame(index=dies)
        for c in x:
            s = x[c].dropna()             # una lectura que ja hi era no es perd si avui la font no respon
            if c not in v:
                v[c] = np.nan
            v.loc[s.index, c] = s
        out.append(v)
    if out[0].iloc[-1].notna().sum() < 12:
        print('Ahir només %d estacions amb dades' % out[0].iloc[-1].notna().sum())
    desa(any_, est, *out)


def recents(est, a, b):
    """Lectures horàries de totes les estacions entre dos dies."""
    files = []
    xema = ','.join(repr(c) for c in est if c not in cg.andorra.ESTACIONS)
    for q in cg.socrata('nzvn-apee', select='codi_estacio,data_lectura,valor_lectura', limit=50000,
                        where=f"codi_variable='38' AND codi_estacio in ({xema}) AND data_lectura>='{a}' AND date_extract_mm(data_lectura)=0"):
        files.append((q['codi_estacio'], pd.Timestamp(q['data_lectura']), float(q['valor_lectura'])))
    for c in est:
        if c in cg.andorra.ESTACIONS:
            try:
                r = cg.andorra.llegeix_hores(cg.andorra.baixa('/climatologia/list2', [
                    ('estacio', c), ('dia_desde', a.day), ('mes_desde', a.month), ('any_desde', a.year), ('mesura', 1),
                    ('dia_hasta', b.day), ('mes_hasta', b.month), ('any_hasta', b.year), ('dades', 'gruix_neu'), ('dades', 'temp')]))
            except OSError as e:
                print(c, 'sense dades:', e)
                continue
            files += [(c, pd.Timestamp(q['t'], unit='s'), q['g']) for q in r]
    t = pd.DataFrame(files, columns=['c', 't', 'g']).drop_duplicates(['c', 't']).pivot(index='t', columns='c', values='g')
    return t.reindex(pd.date_range(t.index[0], t.index[-1], freq='h'))


if __name__ == '__main__':
    if '--tot' in sys.argv:
        tot(sys.argv[sys.argv.index('--tot') + 1])
    else:
        al_dia()
