#!/usr/bin/env python3
"""Llindar de neu de VIIRS que dona la mateixa superfície nevada que MODIS (per a scripts/clima_viirs.py).

De les temporades 2017-18 a 2021-22, quan MODIS encara passava amb el sol prou alt: per a cada zona i cada mes de novembre
a febrer, el valor d'NDSI Snow Cover de VIIRS que, sumant tots els dies i cel·les que veuen tots dos, dona les mateixes
hectàrees nevades que MODIS (Terra o Aqua amb NDSI >= 0,4). A part per als dies amb NOAA-20 sol i amb NOAA-20 i Suomi NPP.

  python qualitat/viirs/calibra.py --arxiu /tmp/gibs     # baixa uns 3.000 mosaics de NASA GIBS i escriu llindars.json
"""
import argparse
import datetime as dt
import json
import os
import sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np

ARREL = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ARREL, 'scripts'))
import clima_viirs as cv        # noqa: E402

ANYS = range(2017, 2022)
VALORS = np.arange(12, 46)      # per sota de 12 VIIRS gairebé no distingeix la neu: és el mínim que s'admet


def dies(a):
    d, fi = dt.date(a, 11, 1), dt.date(a + 1, 2, 28)
    while d <= fi or d.month == 2:
        yield d.isoformat()
        d += dt.timedelta(days=1)


def temporada(a, G, arxiu):
    """{capa: matriu dies x cel·les} de la temporada a, de l'arxiu local o de GIBS."""
    ds, out, colors = list(dies(a)), {}, None
    for k, capa in cv.CAPES.items():
        f = os.path.join(arxiu, 'calibra_%s_%d.npz' % (k, a))
        if not os.path.exists(f):
            colors = colors or cv.taula_colors(cv.md.paleta(cv.md.PALETA))
            with ThreadPoolExecutor(8) as ex:
                r = list(ex.map(lambda d: cv.mosaic(capa, d, G, colors), ds))
            np.savez_compressed(f, m=np.stack([np.full((G.alt, G.amp), -1, 'int16') if x is None else x for x in r]).astype('int8'))
        out[k] = np.load(f)['m'].reshape(len(ds), -1)
    return ds, out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--arxiu', required=True, help='carpeta on desar els mosaics baixats')
    arxiu = ap.parse_args().arxiu
    os.makedirs(arxiu, exist_ok=True)
    G = cv.Graella()
    ha = np.bincount(G.g['px'], G.g['ha'], G.alt * G.amp)
    # [satèl·lits][mes][zona] -> hectàrees de MODIS i hectàrees de VIIRS amb cada llindar
    s = np.zeros((2, len(cv.MESOS), len(G.noms), 1 + len(VALORS)))
    for a in ANYS:
        ds, v = temporada(a, G, arxiu)
        mes = np.array([int(d[5:7]) for d in ds])
        modis = np.maximum(v['terra'], v['aqua'])
        for j, vi in enumerate((v['n20'], np.maximum(v['n20'], v['snpp']))):
            for i, m in enumerate(cv.MESOS):
                for z in range(len(G.noms)):
                    c = G.zona == z + 1
                    mo, vv = modis[mes == m][:, c], vi[mes == m][:, c]
                    tots, pes = (mo >= 0) & (vv >= 0), np.broadcast_to(ha[c], mo.shape)
                    s[j, i, z, 0] += pes[tots & (mo >= cv.cn.NDSI_MODIS)].sum()
                    h = np.bincount(vv[tots], pes[tots], 101)[::-1].cumsum()[::-1]     # hectàrees amb NDSI >= valor
                    s[j, i, z, 1:] += h[VALORS]
        print('temporada', a, 'feta')
    out = {str(j + 1): {str(m): {z: round(float(np.interp(-s[j, i, k, 0], -s[j, i, k, 1:], VALORS)), 1) for k, z in enumerate(G.noms)}
                        for i, m in enumerate(cv.MESOS)} for j in range(2)}
    with open(cv.F_LLINDARS, 'w', encoding='utf-8') as fh:
        json.dump({'temporades': ['%d-%02d' % (a, (a + 1) % 100) for a in (ANYS[0], ANYS[-1])],
                   'unitats': 'NDSI Snow Cover (0-100) a partir del qual una cel·la de VIIRS és neu; es fa servir arrodonit cap amunt',
                   'claus': 'satèl·lits VIIRS del dia (1 = NOAA-20; 2 = NOAA-20 i Suomi NPP) > mes > zona', 'llindars': out},
                  fh, ensure_ascii=False, indent=1)


if __name__ == '__main__':
    main()
