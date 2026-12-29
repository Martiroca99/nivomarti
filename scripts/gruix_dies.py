#!/usr/bin/env python3
"""Gruix de cada estació, dia a dia, per veure el mapa «Gruix de neu» d'un dia passat (gruix.js). No fa servir Earth Engine.

  python scripts/gruix_dies.py                 posa al dia els últims dies de la temporada (actualitza.yml, cada matí)
  python scripts/gruix_dies.py --franca CSV    hi posa les estacions franceses d'un fitxer (dia i una columna per codi, en cm)
  python scripts/gruix_dies.py --tot CAU       refà totes les temporades des del novembre del 2021 (CAU: carpeta per a les baixades)

Escriu dades/gruix/dies/AAAA.json (la temporada que comença l'1 de novembre d'AAAA i acaba el 31 de maig):
  {"inici": "AAAA-11-01", "est": {codi: {"n": nom, "z": m, "lat", "lon", "g": [cm, ...], "p": [cm, ...], "c": [cm, ...]}}}
i, amb la mateixa forma, "fr": {codi: {"g": [cm, ...]}} amb les estacions de Météo-France que entren al càlcul (dades/gruix_v6.json). No són a "est"
perquè no es dibuixen als mapes de dies passats ni surten a la crònica. Una posició per dia i null si no hi ha lectures bones.
  g  gruix del dia: la mediana de les 8 a les 14 h UTC, com a la calibració (qualitat/gruix/calibra_gruix.py)
  p  neu nova i  c  canvi en les 24 h que acaben a les 12 h UTC, com a qualitat/gruix/calibra_24h.py
Estacions: les de 1.000 m o més que surten a dades/gruix_model.json. Fonts: XEMA (Meteocat) i Servei Meteorològic Nacional d'Andorra.
"""
import datetime as dt
import json
import os
import sys
import urllib.request

import numpy as np
import pandas as pd

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ARREL, 'qualitat', 'gruix'))
import calibra_24h as c24  # noqa: E402
import calibra_gruix as cg  # noqa: E402
from altitud_xema import corregeix  # noqa: E402
from gruix_sensors import treu_no_neu  # noqa: E402

VEINES = 'https://raw.githubusercontent.com/Martiroca99/nivomarti/veines-ara/estacions.json'      # estacions-veines.yml
SORTIDA = os.path.join(ARREL, 'dades', 'gruix', 'dies')
PRIMERA, DIES_REFES = 2021, 6      # cada matí es refan els últims dies: el Meteocat encara hi pot corregir lectures
DIES_BUITS = 30                    # i s'omplen els dies sense lectura de l'últim mes: a vegades arriben més de 6 dies tard
c24.MESOS = (11, 12, 1, 2, 3, 4, 5)
c24.HORA = 12


def temporada(d):
    return d.year - (d.month < 8)


def estacions():
    """{codi: (nom, z, lat, lon)} de les que entren al model."""
    M = json.load(open(os.path.join(ARREL, 'dades', 'gruix_model.json'), encoding='utf-8'))
    codis = set(M['nord'])
    est = {c: e for c, e in cg.andorra.ESTACIONS.items() if c in codis}
    for e in corregeix(cg.socrata('yqwd-vj5e', select='codi_estacio,nom_estacio,altitud,latitud,longitud', limit=1000)):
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


def franceses():
    V = json.load(open(os.path.join(ARREL, 'dades', 'gruix_v6.json'), encoding='utf-8'))['est']
    return {c: e for c, e in V.items() if e['fr']}


def franca_recent():
    """Gruix de cada dia a les estacions franceses, dels últims dies: la mediana de les 6 a les 14 h UTC, com a la prova del càlcul."""
    with urllib.request.urlopen(VEINES, timeout=60) as r:
        llegides = json.load(r)['estacions']
    FR, out = franceses(), {}
    for e in llegides:
        if e['font'] != 'mf':
            continue
        # al mapa, algunes tenen un altre codi: es busquen per la posició (menys de 100 m)
        d, c = min((np.hypot((x['lon'] - e['lon']) * 82.1, (x['lat'] - e['lat']) * 111.3), c) for c, x in FR.items())
        s = pd.Series({pd.Timestamp(t, unit='s'): g for t, g in e['gruix']}, dtype=float)
        s = s[(s.index.hour >= 6) & (s.index.hour <= 14) & (s >= 0) & (s <= 400)] if len(s) else s
        if d < 0.1 and len(s):
            out[c] = s.groupby(s.index.normalize()).median()
    return pd.DataFrame(out)


def posa_franca(d, F):
    """Afegeix a una temporada les lectures franceses de F, sense perdre les que ja hi eren."""
    n = max(len(e['g']) for e in d['est'].values())
    dies = pd.date_range(d['inici'], periods=n)
    vell = d.get('fr', {})
    d['fr'] = {}
    for c in sorted(set(vell) | set(F)):
        s = pd.Series(vell.get(c, {'g': []})['g'], dtype=float).reindex(range(n)).set_axis(dies)
        if c in F:
            s = F[c].reindex(dies).combine_first(s)
        if s.notna().any():
            d['fr'][c] = {'g': llista(s)}


def desa(any_, est, G, P, C, F=None):
    ini, fi = dt.date(any_, 11, 1), dt.date(any_ + 1, 5, 31)
    dies = pd.date_range(ini, min(fi, G.index[-1].date()))
    d = {'inici': ini.isoformat(), 'est': {}}
    for c, (nom, z, la, lo) in sorted(est.items()):
        if c in G and G[c].reindex(dies).notna().any():
            d['est'][c] = {'n': nom, 'z': round(z), 'lat': round(la, 4), 'lon': round(lo, 4),
                           **{k: llista(x[c].reindex(dies)) for k, x in (('g', G), ('p', P), ('c', C))}}
    fitxer = os.path.join(SORTIDA, '%d.json' % any_)
    if os.path.exists(fitxer):
        d['fr'] = json.load(open(fitxer, encoding='utf-8')).get('fr', {})
    treu_no_neu(d)
    posa_franca(d, F if F is not None else pd.DataFrame())
    escriu(fitxer, d)
    print(any_, len(d['est']), 'estacions,', len(dies), 'dies')


def escriu(fitxer, d):
    os.makedirs(SORTIDA, exist_ok=True)
    with open(fitxer, 'w', encoding='utf-8') as f:
        json.dump(d, f, ensure_ascii=False, separators=(',', ':'))


def franca(csv):
    F = pd.read_csv(csv, index_col=0, parse_dates=True)
    F = F[[c for c in F if c in franceses()]]
    for nom in sorted(os.listdir(SORTIDA)):
        fitxer = os.path.join(SORTIDA, nom)
        d = json.load(open(fitxer, encoding='utf-8'))
        posa_franca(d, F)
        escriu(fitxer, d)
        print(nom, len(d['fr']), 'estacions franceses')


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
    lim = max(ini, pd.Timestamp(avui) - pd.Timedelta(days=DIES_BUITS))
    buits = [ini + pd.Timedelta(days=i) for e in vell['est'].values() for i, g in enumerate(e['g']) if g is None]
    des_buits = min([d for d in buits if lim <= d < des] or [des])
    H = recents(est, (des_buits - pd.Timedelta(days=5)).date(), avui)
    H = H[H.index < pd.Timestamp(avui)]
    nous = series(H)
    out = []
    for k, x in zip('gpc', nous):
        v = pd.DataFrame({c: pd.Series(e[k], pd.date_range(ini, periods=len(e[k])), dtype=float) for c, e in vell['est'].items()})
        x = x[x.index >= des_buits]
        dies = pd.date_range(ini, pd.Timestamp(avui) - pd.Timedelta(days=1))
        v = v.reindex(dies) if len(v) else pd.DataFrame(index=dies)
        for c in x:
            s = x[c].dropna()             # una lectura que ja hi era no es perd si avui la font no respon
            if c not in v:
                v[c] = np.nan
            s = s[(s.index >= des) | v[c].reindex(s.index).isna()]      # abans dels últims dies, només els buits
            v.loc[s.index, c] = s
        out.append(v)
    if out[0].iloc[-1].notna().sum() < 12:
        print('Ahir només %d estacions amb dades' % out[0].iloc[-1].notna().sum())
    try:
        F = franca_recent()
    except (OSError, ValueError, KeyError) as e:      # sense França el càlcul funciona igual, amb menys estacions
        print('Météo-France, sense dades:', e)
        F = None
    desa(any_, est, *out, F)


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
    elif '--franca' in sys.argv:
        franca(sys.argv[sys.argv.index('--franca') + 1])
    else:
        al_dia()
