#!/usr/bin/env python3
"""Contrasta el model de «Gruix de neu» amb estacions franceses, que no entren al càlcul. No fa servir Earth Engine.

  python qualitat/gruix/valida_franca.py CARPETA_CAU      (la mateixa de calibra_gruix.py, que s'ha d'haver executat abans; +150 MB)

Font: Météo-France, dades climatològiques de base horàries (Llicència Oberta 2.0), departaments 09, 31, 65 i 66, camp NEIGETOT (cm).
Estacions entre 0,4° i 2,6° E, de 1.000 m o més. Un valor per dia: la mediana de les 6 a les 14 h UTC (les manuals d'esquí llegeixen al
matí). Fora queden les lectures dubtoses (codi 2) i els punts «-S-», que repeteixen el gruix del punt de baix a una altitud més alta.
Cada dia de desembre a abril s'estima el gruix de l'estació francesa només amb les nostres (XEMA i Andorra), sense orientació.
També prova d'afegir al càlcul les automàtiques franceses (AUT) i mira si baixa l'error a les nostres, amagades d'una en una.
Escriu qualitat/gruix/franca.json.
"""
import json
import os
import sys
import urllib.request

import numpy as np
import pandas as pd

ARREL = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ARREL, 'qualitat', 'gruix'))
import calibra_gruix as cg  # noqa: E402

FONT = 'https://meteofrance.s3.sbg.io.cloud.ovh.net/data/synchro_ftp/BASE/HOR/'
FITXERS = [f'H_{d}_{k}.csv.gz' for d in ('09', '31', '65', '66') for k in ('previous-2020-2024', 'latest-2025-2026')]   # els noms canvien cada any
COLS = ['NUM_POSTE', 'NOM_USUEL', 'LAT', 'LON', 'ALTI', 'AAAAMMJJHH', 'NEIGETOT', 'QNEIGETOT']
AUT = ['09024004', '09285400', '31123400', '65283001', '66067402', '66082004', '66202001', '66204400']


def llegeix(cau):
    parts = []
    for f in FITXERS:
        desti = os.path.join(cau, f)
        if not os.path.exists(desti):
            urllib.request.urlretrieve(FONT + f, desti)
        for d in pd.read_csv(desti, sep=';', usecols=lambda c: c.strip() in COLS, dtype={'NUM_POSTE': str, 'AAAAMMJJHH': str}, chunksize=500_000):
            d.columns = [c.strip() for c in d.columns]
            parts.append(d[d.NEIGETOT.between(0, 600) & (d.ALTI >= cg.Z_MIN) & d.LON.between(.4, 2.6)])
    d = pd.concat(parts)
    d['t'] = pd.to_datetime(d.AAAAMMJJHH, format='%Y%m%d%H')
    d = d[(d.t >= pd.Timestamp(cg.INICI)) & (d.QNEIGETOT != 2) & d.t.dt.hour.between(6, 14) & ~d.NOM_USUEL.str.contains('-S-')]
    est = {c: (n, float(z), la, lo) for c, n, z, la, lo in d.groupby('NUM_POSTE')[COLS[1:2] + ['ALTI', 'LAT', 'LON']].last().reset_index().values}
    p = d.assign(dia=d.t.dt.normalize()).pivot_table(index='dia', columns='NUM_POSTE', values='NEIGETOT', aggfunc='median')
    med = p.rolling(7, center=True, min_periods=3).median()
    return est, p.mask((p - med).abs() > np.maximum(35, 0.5 * med))


def main(cau):
    d = json.load(open(os.path.join(cau, 'lectures.json'), encoding='utf-8'))
    p = cg.diari(d)
    est = {c: tuple(d['estacions'][c]) for c in p}
    fr, q = llegeix(cau)
    est.update(fr)
    M = json.load(open(os.path.join(ARREL, 'dades/gruix_model.json'), encoding='utf-8'))
    P = pd.concat([p, q.reindex(p.index)], axis=1)
    P = P[P.index.month.isin(cg.MESOS)]
    codis, nord = list(P), {c: M['nord'].get(c, 0) for c in P}
    mo = cg.Model(est, codis, nord, M['salt_m'])
    nostres = {codis.index(c) for c in set(M['vent']) | set(fr)}
    x = []
    for dia, g in zip(P.index, P.values):
        for c in fr:
            t = codis.index(c)
            if np.isfinite(g[t]):
                m, sd = mo.banda(g, t, nostres)
                x.append((c, g[t], m ** 2, max(m + M['marge']['q10'] * sd, 0) ** 2, (m + M['marge']['q90'] * sd) ** 2))
    x = pd.DataFrame(x, columns=['c', 'obs', 'est', 'lo', 'hi']).dropna()
    x['z'], x['dins'] = x.c.map(lambda c: est[c][1]), (x.obs >= x.lo - .5) & (x.obs <= x.hi + .5)
    nota = lambda r: {k: float(v) for k, v in cg.notes(r).items()} | {'dins': round(float(r.dins.mean()), 2), 'estacions': int(r.c.nunique())}
    out = {'estacions': {c: {'nom': est[c][0], 'z': est[c][1], 'lat': est[c][2], 'lon': est[c][3], **nota(r)} for c, r in x.groupby('c') if len(r) >= 30},
           'de 1400 m o més': nota(x[x.z >= 1400]), 'de 1400 a 2000 m': nota(x[x.z.between(1400, 1999.9)]), 'de 2000 m o més': nota(x[x.z >= 2000]),
           'automàtiques de 2000 m o més': nota(x[(x.z >= 2000) & x.c.isin(AUT)])}
    H, prova = P.iloc[::4], {}
    for nom, fora in (('sense', set(fr)), ('amb', set(fr) - set(AUT))):
        r = mo.loso(H[list(H)], set(M['vent']) | fora)
        prova[nom] = r[~r.c.isin(fr) & r.c.map(lambda c: est[c][1] >= 1400)]
    out['error a les nostres'] = {k: float(cg.notes(r)['mae']) for k, r in prova.items()}
    json.dump(out, open(os.path.join(ARREL, 'qualitat/gruix/franca.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print({k: v for k, v in out.items() if k != 'estacions'})


if __name__ == '__main__':
    main(sys.argv[1])
