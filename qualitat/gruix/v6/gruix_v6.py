#!/usr/bin/env python3
"""Gruix de neu, versió 6: mitjana a parts iguals de la v5 (krigatge amb patró del satèl·lit) i d'apres_v1 (gruix_apres.py, sense cap canvi).

  python gruix_v6.py MESURES VISTES_NDSI VISTES_NEU PUNTS SORTIDA [METEO]

MESURES      dia, i una columna per estació (cm), com referencia/gruix_diari_cm.csv. Buit = sense dada. Cal la sèrie diària sencera de l'hivern.
             Poden faltar estacions senceres. L'estació avaluada i les bessones han de venir buides; si no hi vénen, igualment no es fa servir
             mai l'estació pròpia ni cap a menys de 300 m.
VISTES_NDSI  dia, codi, ndsi (vistes_ndsi.csv). Si no n'hi ha per a un hivern, la v5 no es retalla.
VISTES_NEU   dia, codi, neu (el d'apres_v1). Igual.
PUNTS        dia, codi (de desembre a abril; codis d'estacions.csv)
SORTIDA      dia, codi, gruix_cm, p10_cm, p90_cm
METEO        s'accepta i no es llegeix: la meteorologia no reduïa l'error i la v6 no en fa servir.

V5, amb arrel(gruix):  y = a + b·min(altitud, 2.200 m) + c·latitud + S(x, y) + B·època·nivell·(patró - 1)
  S: krigatge, abast de 60 km i pepita 0,5. Donants: les estacions nostres i andorranes que no són de carena ventosa. nivell: mitjana de l'arrel del gruix dels donants.
  Límit: des de l'última vista d'aquell hivern sense neu (NDSI < 0,2), no pot haver-hi més de K vegades el que han guanyat els donants.
V6 = (v5 + apres_v1) / 2. Per sota de TALL cm es dona 0. Paràmetres congelats a parametres_v6.json.
"""
import json
import os
import sys

import numpy as np
import pandas as pd

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import gruix_apres as ga  # noqa: E402


def pes_dia(d):
    return (d - pd.Timestamp(ga.hivern(d), 12, 1)).days / 150


def v5(p, G, E, pat, vistes, punts):
    """Gruix (cm) de cada fila de punts, sense les mesures del lloc."""
    codis = list(E.index)
    franca, z, la = E.franca.astype(bool).values, E.alt_m.values.astype(float), E.lat.values
    don = ~franca & ~E.vent.astype(bool).values
    F = np.c_[np.ones(len(E)), np.minimum(z, p['cap']) / 1000, la - 42.5]
    X = np.c_[E.lon.values * 82.1, la * 111.3]
    dist = np.hypot(*(X[:, None] - X[None]).transpose(2, 0, 1))
    C = np.exp(-dist / p['abast_km']) + p['pepita'] * np.eye(len(E))
    g = G.values
    pt = pat.set_index(['codi', 'hivern_amagat']).patro_arrel
    nu = {c: np.sort(q.dia.values) for c, q in vistes[vistes.ndsi < p['ndsi_sol']].groupby('codi')}

    def pesos(o, t, memoria={}):
        k = (t, o.tobytes())
        if k not in memoria:
            n = len(o)
            K = np.zeros((n + 3, n + 3))
            K[:n, :n], K[:n, n:], K[n:, :n] = C[np.ix_(o, o)], F[o], F[o].T
            memoria[k] = np.linalg.solve(K, np.r_[C[t, o], F[t]])[:n]
        return memoria[k]

    out = np.full(len(punts), np.nan)
    for i, (d, c) in enumerate(zip(pd.to_datetime(punts.dia), punts.codi)):
        k = G.index.get_indexer([d])[0]
        if k < 0 or c not in E.index:
            continue
        t, h = codis.index(c), ga.hivern(d)
        bo = don & (dist[t] >= p['bessones_km'])
        bo[t] = False
        o = np.where(bo & np.isfinite(g[k]))[0]
        if len(o) < p['min_est']:
            continue
        y = np.sqrt(g[k, o])
        P = np.array([pt.get((codis[j], h), pt.get((codis[j], 2026), 1.0)) for j in o] + [pt.get((c, h), pt.get((c, 2026), 1.0))]) - 1
        W, B = pesos(o, t), p['b'] * pes_dia(d) * y.mean()
        v = max(W @ (y - B * P[:-1]) + B * P[-1], 0) ** 2
        q = nu.get(c, [])
        j = np.searchsorted(q, np.datetime64(d), side='right') - 1
        if j >= 0 and pd.Timestamp(q[j]) >= pd.Timestamp(h, 10, 1):
            t0 = max(pd.Timestamp(q[j]), G.index[0])
            if t0 == d:
                v = 0.0
            else:
                s = g[G.index.get_indexer([t0])[0]:k + 1]
                n = np.isfinite(s)
                o2 = np.where(bo & n[-1] & (n[0] | (n.mean(0) > 0.6)))[0]
                if len(o2) >= 8:
                    guany = np.sqrt(np.maximum(s[-1, o2] - np.nanmin(s[:, o2], 0), 0))
                    v = min(v, p['k'] * max(pesos(o2, t) @ guany, 0) ** 2)
        out[i] = v
    return out


def estima(mesures, v_ndsi, v_neu, punts, carpeta=AQUI):
    p = json.load(open(os.path.join(carpeta, 'parametres_v6.json')))
    pa = json.load(open(os.path.join(carpeta, 'parametres.json')))
    E = pd.read_csv(os.path.join(carpeta, 'estacions.csv'), dtype={'codi': str}).set_index('codi')
    pat = pd.read_csv(os.path.join(carpeta, 'patro_estacions.csv'), dtype={'codi': str})
    G = mesures.reindex(columns=E.index).sort_index().astype(float)
    G = G.reindex(pd.date_range(G.index[0], G.index[-1]))
    a = v5(p, G, E, pat, v_ndsi, punts)
    b = ga.amagades(pa, G, E, pat, v_neu, punts)[0] ** 2
    m = (a + b) / 2
    cl = np.searchsorted(p['classes'], m, side='right') - 1
    q = np.array(p['marge'])
    ok = np.isfinite(m)
    lo, hi = np.full(len(m), np.nan), np.full(len(m), np.nan)
    lo[ok], hi[ok] = q[cl[ok], 0], q[cl[ok], 1]
    fora = ok & (m < p['tall_cm'])
    m[fora], lo[fora] = 0, 0
    return punts[['dia', 'codi']].assign(gruix_cm=m, p10_cm=lo, p90_cm=hi, v5_cm=a, apres_cm=b)


if __name__ == '__main__':
    f = sys.argv[1:6]
    lleg = lambda x: pd.read_csv(x, dtype={'codi': str}, parse_dates=['dia'])  # noqa: E731
    R = estima(pd.read_csv(f[0], index_col=0, parse_dates=True), lleg(f[1]), lleg(f[2]), pd.read_csv(f[3], dtype={'codi': str}))
    R[['dia', 'codi', 'gruix_cm', 'p10_cm', 'p90_cm']].round(1).to_csv(f[4], index=False)
    print(f'{R.gruix_cm.notna().sum()} estimacions de {len(R)}')
