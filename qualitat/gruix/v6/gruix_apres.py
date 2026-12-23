#!/usr/bin/env python3
"""Gruix de neu après de totes les mesures: procés gaussià diari amb el patró d'acumulació de Sentinel-2.

  python gruix_apres.py MESURES ESTACIONS PATRO VISTES PUNTS SORTIDA [--parametres=parametres.json] [--sense-franceses]

MESURES    dia, i una columna per estació (cm). Buit = sense dada, mai 0. Cal la sèrie diària sencera de l'hivern, no només els dies demanats.
ESTACIONS  codi, alt_m, lat, lon, nord90, pend90, tpi250, tpi1k, tpi4k, vent, franca (ho escriu prepara_punts.py)
PATRO      codi, hivern_amagat, patro_arrel (fil del satèl·lit). Una estació sense patró val 1.
VISTES     dia, codi, neu: part nevada (0-1) dels píxels visibles en 60 m al voltant, cada passada clara de Sentinel-2
PUNTS      dia, codi. Cada punt es calcula sense les seves mesures ni les de cap estació a menys de 300 m.
SORTIDA    dia, codi, gruix_cm, p10_cm, p90_cm

MODEL, amb l'arrel del gruix:  y = nivell · pes(època, pendent) · (patró - 1) + camp(altitud, latitud, relleu, posició) + soroll de cada lloc
  nivell: mitjana de les estacions de 1.700 m o més aquell dia. El camp és gaussià, i es torna a calcular cada dia només amb les mesures del dia.
  El pes als llocs plans s'ha après de les estacions; als vessants (de 10 a 25 graus) puja fins al que van donar els mapes làser d'Izas.
  Si l'última imatge clara (20 dies o menys) no hi veia neu, no se'n dona més d'1,2 vegades la que han guanyat les altres estacions des d'aleshores.
"""
import json
import os
import sys

import numpy as np
import pandas as pd

AQUI = os.path.dirname(os.path.abspath(__file__))
FIX = dict(z=25.5, cap=2.2, z_min=1000, min_est=8, bessones_km=0.3, vista_dies=20, vista_k=1.2, z_nivell=1700)
TPI_SD = dict(tpi250=18.7, tpi1k=107.6, tpi4k=265.0)
IZAS = ([45, 75, 105, 135], [0.53, 0.61, 0.68, 0.72])       # pes al vessant: dies des de l'1 de desembre (gener ... abril)


def hivern(d):
    return d.year - (d.month < 9)


def epoca(d):
    return (d - pd.Timestamp(hivern(d), 12, 1)).days


def pes(p, x, pend):
    b = np.clip(p['b0'] + p['b1'] * x / 120, 0, 1.5)
    return b + max(np.interp(x, *IZAS) - b, 0) * np.clip((pend - 10) / 15, 0, 1)


def trets(p, E, pat):
    """Trets lineals i posició. pat: arrel del patró (NaN = no n'hi ha); on n'hi ha, l'orientació ja hi és i no es torna a sumar."""
    te, v, z = np.isfinite(pat), np.where(np.isfinite(pat), pat, 1.0) - 1, E.alt_m.values / 1000
    X = [FIX['z'] * (np.minimum(z + np.where(te, 0, p['salt'] * E.nord90.values), FIX['cap']) - 2), p['lat'] * (E.lat.values - 42.5), p['pat'] * v]
    X += [p['tpi'] * E[k].values / TPI_SD[k] for k in TPI_SD]
    return np.array(X).T, np.c_[E.lon.values * 82.1, E.lat.values * 111.3], z, v


def covariancia(p, a, b):
    d = np.hypot(a[1][:, None, 0] - b[1][None, :, 0], a[1][:, None, 1] - b[1][None, :, 1])
    return 1e3 + a[0] @ b[0].T + p['s'] ** 2 * np.exp(-d / p['r'] - np.abs(a[2][:, None] - b[2][None]) / p['sz'])


def resol(p, y, KA, Kab, k0):
    W = np.linalg.solve(KA + p['nug'] ** 2 * np.eye(len(y)), Kab)
    return W.T @ y, np.maximum(k0 + p['nug'] ** 2 - (W * Kab).sum(0), 1e-6)


def nivell(y, z):
    a = y[z >= FIX['z_nivell']]
    return a.mean() if len(a) else y.mean()


def quantils(m, v, Q):
    s = np.sqrt(v * (Q['a'] + Q['b'] * m))
    return np.maximum(m + Q['q10'] * s, 0) ** 2, np.maximum(m + Q['q90'] * s, 0) ** 2


def amagades(p, G, E, pat, vistes, punts, franceses=True):
    """Arrel del gruix i variància de cada fila de punts (dia, codi), sense el lloc."""
    fit = (~E.vent.astype(bool)).values & (E.alt_m >= FIX['z_min']).values & (franceses | ~E.franca.astype(bool)).values
    P = np.c_[E.lon.values * 82.1, E.lat.values * 111.3]
    prop = np.hypot(P[:, None, 0] - P[None, :, 0], P[:, None, 1] - P[None, :, 1]) < FIX['bessones_km']
    t = pd.DataFrame({'d': pd.to_datetime(punts.dia).values, 'c': E.index.get_indexer(punts.codi)})
    m_, v_ = np.full(len(t), np.nan), np.full(len(t), np.nan)
    G = G.reindex(columns=E.index).sort_index()
    G = G.reindex(pd.date_range(G.index[0], G.index[-1]))
    g, pend = G.values, E.pend90.values
    pt = pat.pivot(index='codi', columns='hivern_amagat', values='patro_arrel').reindex(E.index)
    vi = {c: q.sort_values('dia') for c, q in vistes[vistes.neu.notna()].groupby('codi')}
    for h, th in t.groupby([hivern(d) for d in t.d]):
        ph = pt[h].values if h in pt else pt.mean(axis=1).values
        T = trets(p, E, ph)
        K, v = covariancia(p, T, T), T[3]
        for (d, c), i in zip(zip(th.d, th.c), th.index):
            k = G.index.get_indexer([d])[0]
            if c < 0 or k < 0:
                continue
            bo, x = fit & ~prop[c], epoca(d)
            o = np.where(np.isfinite(g[k]) & bo)[0]
            if len(o) < FIX['min_est']:
                continue
            y = np.sqrt(g[k, o])
            L = nivell(y, E.alt_m.values[o])
            a, b = resol(p, y - L * pes(p, x, pend[o]) * v[o], K[np.ix_(o, o)], K[np.ix_(o, [c])], K[c, c])
            m_[i], v_[i] = max(a[0] + L * pes(p, x, pend[c]) * v[c], 0), b[0]
            q = vi.get(E.index[c])
            if q is None:
                continue
            j = np.searchsorted(q.dia.values, np.datetime64(d), side='right') - 1
            if j < 0 or q.neu.values[j] > 0.2:
                continue
            k0 = k - (d - q.dia.iloc[j]).days
            if k - k0 > FIX['vista_dies'] or k0 < 0:
                continue
            s = g[k0:k + 1]
            n = np.isfinite(s)
            o = np.where(bo & n[-1] & (n[0] | (n.mean(0) > 0.6)))[0]
            if len(o) >= FIX['min_est']:
                a, _ = resol(p, np.sqrt(s[-1, o] - np.nanmin(s[:, o], 0)), K[np.ix_(o, o)], K[np.ix_(o, [c])], K[c, c])
                m_[i] = min(m_[i], np.sqrt(FIX['vista_k']) * max(a[0], 0))
    return m_, v_


def mapa(p, y, d, E, pat, PT, patp, tros=20000):
    """Arrel del gruix i variància a una taula de punts qualsevol, amb totes les mesures d'un dia (y: cm per codi). Sense retallar amb la imatge."""
    o = (y.notna() & ~E.vent.astype(bool) & (E.alt_m >= FIX['z_min'])).values
    A, x, r = trets(p, E[o], pat[o]), epoca(d), []
    ya = np.sqrt(y[o].values)
    L, KA = nivell(ya, E.alt_m.values[o]), covariancia(p, A, A)
    W = np.linalg.inv(KA + p['nug'] ** 2 * np.eye(len(ya)))
    al = W @ (ya - L * pes(p, x, E.pend90.values[o]) * A[3])
    for i in range(0, len(PT), tros):
        Q = PT.iloc[i:i + tros]
        B = trets(p, Q, patp[i:i + tros])
        k = covariancia(p, A, B)
        r.append((np.maximum(al @ k + L * pes(p, x, Q.pend90.values) * B[3], 0),
                  np.maximum(1e3 + (B[0] ** 2).sum(1) + p['s'] ** 2 + p['nug'] ** 2 - ((W @ k) * k).sum(0), 1e-6)))
    return np.concatenate([a for a, _ in r]), np.concatenate([b for _, b in r])


def llegeix(mesures, estacions, patro, vistes):
    G = pd.read_csv(mesures, index_col=0, parse_dates=True)
    E = pd.read_csv(estacions, dtype={'codi': str}).set_index('codi')
    return G, E, pd.read_csv(patro, dtype={'codi': str}), pd.read_csv(vistes, dtype={'codi': str}, parse_dates=['dia'])


if __name__ == '__main__':
    a, op = [x for x in sys.argv[1:] if not x.startswith('--')], [x for x in sys.argv if x.startswith('--')]
    f = next((x.split('=', 1)[1] for x in op if x.startswith('--parametres=')), os.path.join(AQUI, 'parametres.json'))
    p = json.load(open(f))
    T = pd.read_csv(a[4], dtype={'codi': str})
    m, v = amagades(p, *llegeix(*a[:4]), T, '--sense-franceses' not in op)
    lo, hi = quantils(m, v, p['marge'])
    T.assign(gruix_cm=m ** 2, p10_cm=lo, p90_cm=hi)[['dia', 'codi', 'gruix_cm', 'p10_cm', 'p90_cm']].round(1).to_csv(a[5], index=False)
    print(f'{np.isfinite(m).sum()} estimacions de {len(T)}')
