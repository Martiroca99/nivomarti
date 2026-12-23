#!/usr/bin/env python3
"""Calibra i valida la neu nova i el canvi de gruix en 24 h del mapa «Gruix de neu» (gruix.js). No fa servir Earth Engine.

  python qualitat/gruix/calibra_24h.py CARPETA_CAU      (després de calibra_gruix.py, amb la mateixa carpeta)

Escriu «dia» a dades/gruix_model.json i qualitat/gruix/proves_24h.json (casos per a .github/scripts/prova_gruix.js).

DADES   Lectures de cada hora, de desembre a abril des del 2021, de les mateixes estacions que calibra_gruix.py. Es treuen les
        lectures que se separen més de 8 cm + 10 % de la mediana de 7 hores, com fa el web amb netejaGruix (comu.js).
CANVI   Gruix d'ara menys el de fa 24 h (medianes de 3 hores).
NOVA    La pujada més gran dins de les 24 h: màxim de (gruix - mínim fins aleshores). No s'hi suma el que la neu s'ha assentat
        mentre nevava, i el vent que porta neu hi compta com si fos neu nova.
MODEL   canvi o neu nova = a + b · min(z, 2.200) + c · latitud + S(x, y): el mateix krigatge que el gruix total, sense arrel ni orientació.
FORA    Les estacions escombrades pel vent (gruix_model.json, «vent») i les irregulars: les que els dies sense neu nova enlloc
        canvien més de SOROLL cm (desviació típica). Les irregulars tampoc no entren a la validació: no hi ha res fiable per comparar.
PROVA   Cada estació de 1.400 m o més, calculada sense les seves dades, a les 7 h UTC de cada dia en què almenys 2 estacions es mouen 3 cm.
GROSSES Quan una estació mesura 20 cm o més, el model n'hi posa menys: no sap on serà el pic, i cap mitjana de les altres no ho pot saber.
        En conjunt no surten curtes («grossos»: els dies en què les estacions en mesuren 12 cm o més de mitjana). Provat el 23-12-2026 i
        descartat: abast de 15, 30 i 120 km, pepita de 0,1 a 1, arrel quadrada, inflar l'estimació i afegir-hi la precipitació de 24 h de
        40 estacions de la XEMA amb la temperatura. Amb la precipitació, l'error de tots els casos baixa de 2,25 a 2,09 cm, però el dels
        casos de 5 cm o més puja de 5,5 a 5,6 (guany als dies grossos: 0,2 cm, interval del 95 % de 0 a 0,4).
"""
import calendar
import datetime as dt
import json
import os
import sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from calibra_gruix import ABAST_KM, ARREL, CAP, LAT_0, MESOS, PEPITA, Z_MIN, andorra, socrata  # noqa: E402

HORA, SOROLL, MIN_EST = 7, 7, 10
SALT = 20       # cm en una hora: més ja no és neu, és el sensor (Sorteny, 21-12-2026: de 6 a 53 cm). L'estació no compta aquell dia
LLINDAR = 3   # cm: per sota no es pinta (soroll dels sensors)


def en_cm(q):
    """Gruix d'una lectura de la XEMA. Fins al 14-11-2021 les dades obertes el donen en mil·límetres; després, en centímetres."""
    return float(q['valor_lectura']) / (10 if q['data_lectura'] < '2021-11-15' else 1)


def baixa(cau, est):
    fitxer = os.path.join(cau, 'hores.pkl')
    if os.path.exists(fitxer):
        return pd.read_pickle(fitxer)
    avui = dt.date.today()
    mesos = [dt.date(y + (m < 8), m, 1) for y in range(2021, avui.year + 1) for m in MESOS if dt.date(y + (m < 8), m, 1) <= avui]
    xema = ','.join(repr(c) for c in est if c not in andorra.ESTACIONS)

    def x(a):
        b = a + dt.timedelta(calendar.monthrange(a.year, a.month)[1])
        return socrata('nzvn-apee', select='codi_estacio,data_lectura,valor_lectura', limit=500000,
                       where=f"codi_variable='38' AND codi_estacio in ({xema}) "
                             f"AND data_lectura>='{a - dt.timedelta(2)}' AND data_lectura<'{b}' AND date_extract_mm(data_lectura)=0")

    def a(j):
        c, m = j
        b = min(m + dt.timedelta(calendar.monthrange(m.year, m.month)[1] - 1), avui)
        f = andorra.llegeix_hores(andorra.baixa('/climatologia/list2', [
            ('estacio', c), ('dia_desde', m.day), ('mes_desde', m.month), ('any_desde', m.year), ('mesura', 1),
            ('dia_hasta', b.day), ('mes_hasta', b.month), ('any_hasta', b.year), ('dades', 'gruix_neu'), ('dades', 'temp')]))
        return [(c, dt.datetime.fromtimestamp(q['t'], dt.timezone.utc).replace(tzinfo=None), q['g']) for q in f]
    files = []
    with ThreadPoolExecutor(3) as ex:
        for r in ex.map(x, mesos):
            files += [(q['codi_estacio'], pd.Timestamp(q['data_lectura']), en_cm(q)) for q in r]
        for r in ex.map(a, [(c, m) for c in andorra.ESTACIONS if c in est for m in mesos]):
            files += r
    t = pd.DataFrame(files, columns=['c', 't', 'g']).drop_duplicates(['c', 't']).pivot(index='t', columns='c', values='g')
    t = t.reindex(pd.date_range(t.index[0], t.index[-1], freq='h'))
    t.to_pickle(fitxer)
    return t


def en_24h(H):
    H = H.where((H >= 0) & (H <= 400))
    med = H.rolling(7, center=True, min_periods=3).median()
    H = H.mask((H - med).abs() > 8 + 0.1 * med).rolling(3, min_periods=1).median()
    nova, canvi, dies = [], [], [t for t in H.index if t.hour == HORA and t.month in MESOS]
    for t in dies:
        w = H.loc[t - pd.Timedelta(hours=24):t]
        be = (w.notna().sum() >= 20) & w.iloc[-3:].notna().any() & w.iloc[:3].notna().any()
        w = w.ffill().bfill()
        c, n = w.iloc[-1] - w.iloc[0], (w - w.cummin()).max()
        be &= (c.abs() <= 80) & (w.diff().abs().max() <= SALT)
        nova.append(n.where(be))
        canvi.append(c.where(be))
    return pd.DataFrame(nova, dies), pd.DataFrame(canvi, dies)


class Model:
    def __init__(self, est, codis, fora):
        z, la, lo = (np.array([est[c][k] for c in codis], float) for k in (1, 2, 3))
        self.F = np.c_[np.ones(len(z)), np.minimum(z, CAP) / 1000, la - LAT_0]
        x, y = lo * 111.32 * np.cos(np.radians(42.5)), la * 111.32
        self.C = np.exp(-np.hypot(x[:, None] - x, y[:, None] - y) / ABAST_KM)
        self.dins = np.array([c not in fora for c in codis])

    def sense(self, v, t):
        o = np.flatnonzero(self.dins & np.isfinite(v) & (np.arange(len(v)) != t))
        if len(o) < MIN_EST:
            return np.nan
        A, f = np.linalg.inv(self.C[np.ix_(o, o)] + PEPITA * np.eye(len(o))), self.F[o]
        b = np.linalg.solve(f.T @ A @ f, f.T @ A @ v[o])
        return self.F[t] @ b + self.C[t, o] @ A @ (v[o] - f @ b)


def main(cau):
    d = json.load(open(os.path.join(cau, 'lectures.json'), encoding='utf-8'))
    est = {c: tuple(e) for c, e in d['estacions'].items() if c in d['lectures']}
    H = baixa(cau, est)
    H = H[[c for c in H if H[c].notna().sum() > 2000]]
    nova, canvi = en_24h(H)
    codis = list(H)
    fitxer = os.path.join(ARREL, 'dades/gruix_model.json')
    M = json.load(open(fitxer, encoding='utf-8'))
    quiets = canvi[nova.median(axis=1) < 1].std()
    irregulars = sorted(c for c in codis if quiets[c] > SOROLL and c not in M['vent'])
    print('soroll els dies tranquils (cm):', quiets.round(1).sort_values().to_dict(), '\nirregulars:', [(c, est[c][0]) for c in irregulars])
    fora = set(M['vent']) | set(irregulars)
    mo = Model(est, codis, fora)
    jutges = [i for i, c in enumerate(codis) if est[c][1] >= 1400 and c not in irregulars]
    alts = np.array([est[c][1] >= 1400 and c not in fora for c in codis])
    out = {}
    for nom, P in (('nova', nova), ('canvi', canvi)):
        x = []
        for i, v in enumerate(P.values):
            if np.nansum(np.abs(v) >= LLINDAR) < 2:
                continue
            for t in jutges:
                if np.isfinite(v[t]):
                    o = alts & np.isfinite(v) & (np.arange(len(v)) != t)
                    e = mo.sense(v, t)
                    x.append((v[t], max(e, 0) if nom == 'nova' else e, v[o].mean(), i))
        x = pd.DataFrame(x, columns=['obs', 'est', 'mitj', 'dia']).dropna()
        g, e = x.obs.abs() >= 5, x.est - x.obs
        r = {'n': len(x), 'mae': round(e.abs().mean(), 1), 'n_5': int(g.sum()), 'obs_5': round(x.obs[g].abs().mean(), 1), 'mae_5': round(e[g].abs().mean(), 1),
             'mae_5_mitjana': round((x.mitj - x.obs)[g].abs().mean(), 1), 'biaix_5': round((e * np.sign(x.obs))[g].mean(), 1), 'r': round(float(np.corrcoef(x.est, x.obs)[0, 1]), 2),
             'n_20': int((x.obs.abs() >= 20).sum()), 'obs_20': round(x.obs[x.obs.abs() >= 20].abs().mean(), 1), 'mae_20': round(e[x.obs.abs() >= 20].abs().mean(), 1),
             'detecta_5': round(float((x.est.abs() >= LLINDAR)[g].mean()), 2), 'falsa_5': round(float((x.obs.abs() < 1)[x.est.abs() >= 5].mean()), 2)}
        if nom == 'nova':
            q = x[x.groupby('dia').obs.transform('mean') >= 12]
            r['grossos'] = {'dies': int(q.dia.nunique()), 'obs': round(q.obs.mean(), 1), 'est': round(q.est.mean(), 1), 'mae': round((q.est - q.obs).abs().mean(), 1)}
            r['est_20'] = round(x.est[x.obs >= 20].mean(), 1)
        talls = [3, 5, 10, 20, 400] if nom == 'nova' else [-400, -10, -5, -3, 3, 5, 10, 20, 400]
        marges = []
        for lo, hi in zip(talls, talls[1:]):
            q = x[(x.est >= lo) & (x.est < hi)]
            marges.append({'de': lo, 'a': hi, 'n': len(q), 'obs': round(q.obs.mean(), 1), 'p10': round(q.obs.quantile(.1)), 'p90': round(q.obs.quantile(.9))})
        out[nom] = dict(r, marges=marges)
        print(nom, json.dumps(out[nom], ensure_ascii=False))
    M['dia'] = {'calibrat': dt.date.today().isoformat(), 'llindar': LLINDAR, 'min_estacions': MIN_EST, 'irregulars': irregulars, **out}
    json.dump(M, open(fitxer, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    casos = []
    for nom, P in (('nova', nova), ('canvi', canvi)):
        for dia in P.abs().sum(axis=1).nlargest(400).index[[20, 150, 390]]:
            v = P.loc[dia].values
            casos.append({'dia': str(dia.date()), 'mode': nom, 'estacions': [{'codi': c, 'alt': est[c][1], 'lat': est[c][2], 'lon': est[c][3], 'v': float(v[i])} for i, c in enumerate(codis) if np.isfinite(v[i])],
                          'esperat': {c: round(float(mo.sense(v, i)), 3) for i, c in enumerate(codis) if np.isfinite(v[i])}})
    json.dump(casos, open(os.path.join(ARREL, 'qualitat/gruix/proves_24h.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))


if __name__ == '__main__':
    main(sys.argv[1])
