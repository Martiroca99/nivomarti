#!/usr/bin/env python3
"""Historial i fiabilitat de les estacions que mesuren el gruix de neu, per a les fitxes gruix/*.html (scripts/fitxes_gruix.py).
No fa servir Earth Engine. S'executa a mà un cop l'any, quan s'acaba l'hivern (cap al setembre, quan ja hi ha les lectures de juliol i agost):

  python qualitat/gruix/historia.py CAU            (CAU: carpeta per a les baixades, uns 90 MB; el primer cop triga uns 10 minuts)

Escriu dades/gruix/historia_2009_2020.json i dades/gruix/fiabilitat.json.

HISTORIAL    El gruix de cada dia, de novembre a maig: la mediana de les 8 a les 14 h UTC, igual que dades/gruix/dies/ (gruix_dies.py). Aquí
             només hi van els hiverns del 2009-10 al 2020-21, que aquells fitxers no tenen, i només de la XEMA. Fins al 14-11-2021 la font
             dona mil·límetres. A diferència de gruix_dies.py, una lectura que el Meteocat ha validat no es descarta mai: el 9-11-2009
             al Lac Redon van caure 66 cm de cop, i a la Bonaigua n'hi va haver més de 400 el febrer del 2013.
             A Andorra les sèries d'abans del 2021 no s'hi posen: diversos sensors hi marquen 330 cm fixos durant setmanes.
FIABILITAT   Els últims cinc hiverns acabats (PERIODE), els mateixos per a les dues xarxes:
  validades    % de lectures que el Meteocat ha marcat com a vàlides (codi_estat V), i les de l'últim hivern. Andorra no ho publica.
  hiverns      els que l'estació ja mesurava: Bonabé i el Port del Comte en tenen menys de cinc.
  pics         lectures soltes per cada 1.000: s'allunyen més de 8 cm + 10 % de la mediana de les 3 hores d'abans i de les 3 de
               després, cap al mateix costat (la regla de netejaGruix, comu.js). No arriben ni al mapa ni a les fitxes.
  estiu        el gruix que el sensor no passa 9 de cada 10 dies de juliol i agost, quan no hi ha neu (la mediana dels cinc
               estius, i el pitjor).
               Hauria de ser 0: si no ho és, hi ha herba, un objecte o el zero del sensor desplaçat.
"""
import calendar
import datetime as dt
import json
import os
import pickle
import sys
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import pandas as pd

ARREL = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ARREL, 'scripts'))
import estacions_andorra as andorra  # noqa: E402
from gruix_sensors import HERBA  # noqa: E402

# Les estacions de la XEMA de 1.400 m o més, al Pirineu o al Prepirineu, amb sensor de gruix: les del mapa (xema-mapa.js)
XEMA = ('Z2', 'Z7', 'ZB', 'ZC', 'Z5', 'ZE', 'Z1', 'VS', 'Z3', 'Z6', 'Z9', 'DG', 'YT', 'CG')
FONT = 'https://analisi.transparenciacatalunya.cat/resource/nzvn-apee.csv?'
MESOS, PRIMER, CANVI = (11, 12, 1, 2, 3, 4, 5), 2009, pd.Timestamp(2021, 11, 15)
MAX_VALIDADA = 600


def temporada(d):
    return d.year - (d.month < 8)


def fi_mes(m):
    return m.replace(day=calendar.monthrange(m.year, m.month)[1])


def baixa_xema(cau, m):
    f = os.path.join(cau, 'x_%s.csv' % m.isoformat()[:7])
    if not os.path.exists(f):
        q = {'$select': 'codi_estacio,data_lectura,valor_lectura,codi_estat', '$limit': 200000, '$where': "codi_estacio in ('%s') AND codi_variable='38' "
             "AND data_lectura>='%s' AND data_lectura<'%s'" % ("','".join(XEMA), m, fi_mes(m) + dt.timedelta(1))}
        for intent in range(4):
            try:
                with urllib.request.urlopen(FONT + urllib.parse.urlencode(q), timeout=200) as r:
                    cos = r.read()
                break
            except OSError:
                if intent == 3:
                    raise
                time.sleep(10)
        with open(f, 'wb') as s:
            s.write(cos)
    d = pd.read_csv(f, dtype={'codi_estacio': str, 'codi_estat': str})
    d.columns = ['c', 't', 'g', 'e']
    return d


def baixa_andorra(cau, codi, m):
    f = os.path.join(cau, 'a_%s_%s.pkl' % (codi, m))
    if not os.path.exists(f):
        b = min(fi_mes(m), dt.date.today())
        r = andorra.llegeix_hores(andorra.baixa('/climatologia/list2', [
            ('estacio', codi), ('dia_desde', m.day), ('mes_desde', m.month), ('any_desde', m.year), ('mesura', 1),
            ('dia_hasta', b.day), ('mes_hasta', b.month), ('any_hasta', b.year), ('dades', 'gruix_neu'), ('dades', 'temp')]))
        with open(f, 'wb') as s:
            pickle.dump([(x['t'], x.get('g'), x.get('temp')) for x in r], s)
    with open(f, 'rb') as s:
        # els zeros que són lectures perdudes es treuen mes a mes: treu_perdudes compara cada lectura amb totes les altres
        return [(codi, t, g) for t, g in andorra.treu_perdudes([(t, g) for t, g, *_ in pickle.load(s) if g is not None])]


def llegeix(cau, anys):
    """(XEMA, Andorra): lectures dels mesos de neu i dels estius, en cm. Andorra, només els anys de la fiabilitat."""
    mesos = [dt.date(y + (m < 8), m, 1) for y in range(PRIMER, anys[-1] + 1) for m in MESOS]
    estius = [dt.date(y + 1, m, 1) for y in anys for m in (7, 8)]
    recents = [m for m in mesos if temporada(m) in anys] + estius
    with ThreadPoolExecutor(4) as fils:
        x = pd.concat(list(fils.map(lambda m: baixa_xema(cau, m), mesos + estius)), ignore_index=True)
        a = [r for t in fils.map(lambda j: baixa_andorra(cau, *j), [(c, m) for c in andorra.ESTACIONS for m in recents]) for r in t]
    x['t'] = pd.to_datetime(x.t, format='ISO8601')
    x = x.drop_duplicates(['c', 't']).reset_index(drop=True)
    x['g'] = x.g.astype(float).where(x.t >= CANVI, x.g / 10)
    a = pd.DataFrame(a, columns=['c', 's', 'g']).drop_duplicates(['c', 's'])
    a['t'] = pd.to_datetime(a.s, unit='s')
    return x, a


def diari(x):
    """Un gruix per dia i estació: gruix_dies.diari(), però les lectures validades no es descarten."""
    h = x[(x.t.dt.minute == 0) & x.t.dt.hour.between(8, 14) & (x.g >= 0) & (x.g <= np.where(x.e == 'V', MAX_VALIDADA, 400))]
    dia = h.t.dt.normalize().rename('dia')
    p = h.groupby([dia, 'c']).g.median().unstack()
    v = (h.e == 'V').groupby([dia, h.c]).mean().unstack().reindex_like(p) > 0.5
    p = p.reindex(pd.date_range(p.index[0], p.index[-1]))
    med = p.rolling(7, center=True, min_periods=3).median()
    return p.mask(((p - med).abs() > np.maximum(35, 0.5 * med)) & ~v.reindex(p.index).fillna(False).astype(bool))


def historial(x):
    p, out = diari(x), {}
    for c in XEMA:
        for y in range(PRIMER, 2021):
            s = p[c].reindex(pd.date_range(dt.date(y, 11, 1), dt.date(y + 1, 5, 31)))
            s = s.mask(s.index.month.isin(HERBA.get(c, ())))
            if s.notna().any():
                out.setdefault(c, {})[str(y)] = [None if pd.isna(v) else int(round(v)) for v in s]
    return out


def pics(s, n):
    """Lectures soltes d'una sèrie regular (n lectures són 3 hores)."""
    abans = s.shift(1).rolling(n, min_periods=2).median()
    despres = s[::-1].shift(1).rolling(n, min_periods=2).median()[::-1]
    marge = 8 + 0.1 * np.maximum(abans, despres)
    return int(((np.minimum(s - abans, s - despres) > marge) | (np.maximum(s - abans, s - despres) < -marge)).sum())


def fiabilitat(d, pas, anys):
    out = {}
    for c, q in d.groupby('c'):
        n = k = val = 0
        anys_est, ultim = [], None
        hivern = q[q.t.dt.month.isin(MESOS)]
        for y, w in hivern.groupby(hivern.t.map(temporada)):
            if y in anys:
                s = w.set_index('t').g
                n += len(s)
                k += pics(s.reindex(pd.date_range(s.index[0], s.index[-1], freq=pas)), 6 if pas == '30min' else 3)
                anys_est.append(int(y))
                if 'e' in w:
                    v = int((w.e == 'V').sum())
                    val, ultim = val + v, int(100 * v / len(w))
        e = q[q.t.dt.month.isin((7, 8)) & q.t.dt.hour.between(8, 14)]
        e = e.groupby(e.t.dt.normalize()).g.median()
        estiu = e.groupby(e.index.year).quantile(0.9)
        out[c] = {'hiverns': anys_est, 'lectures': n, 'pics': round(1000 * k / n, 1), 'estiu': int(round(max(0, estiu.median()))), 'estiu_pitjor': int(round(max(0, estiu.max()))), 'dies_estiu': len(e)}
        if 'e' in q:
            out[c].update(validades=int(100 * val / n), validades_ultim=ultim)
    return out


def desa(nom, d):
    with open(os.path.join(ARREL, 'dades', 'gruix', nom), 'w', encoding='utf-8') as f:
        json.dump(d, f, ensure_ascii=False, separators=(',', ':'))


def main(cau):
    avui = dt.date.today()
    ultim = temporada(avui) - 1                   # l'últim hivern acabat, amb el seu estiu
    anys = list(range(ultim - 4, ultim + 1))
    x, a = llegeix(cau, anys)
    desa('historia_2009_2020.json', historial(x))
    est = fiabilitat(x, '30min', anys)
    est.update(fiabilitat(a, 'h', anys))
    desa('fiabilitat.json', {'generat': avui.isoformat(), 'hiverns': anys, 'est': est})
    for c, e in est.items():
        print(c, e)


if __name__ == '__main__':
    main(sys.argv[1])
