"""Extreu l'arxiu MODIS de NASA GIBS per validar la neu diària (scripts/modis_diari.py).

Per a cada dia amb imatge Sentinel-2 vàlida (dades/serie.json) i els dies d'abans i de després,
baixa les tessel·les de MODIS NDSI Snow Cover (Aqua i Terra) i desa a validacio/modis_diari/:
  dies.npz      matriu (dies x píxels de la graella) amb el valor d'Aqua (NDSI 0-100, -1 no vist)
  estacions.csv valor d'Aqua i de Terra al píxel de cada estació XEMA (dades/validacio.json)
No fa servir Earth Engine. S'executa a mà (dura uns minuts):
  python validacio/extreu_modis_diari.py
"""
import csv
from concurrent.futures import ThreadPoolExecutor
import datetime as dt
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'scripts'))
import modis_diari as md  # noqa: E402

DIR = os.path.join(md.ARREL, 'validacio', 'modis_diari')


def main():
    g = dict(np.load(md.F_GRAELLA))
    pal = md.paleta(md.PALETA)
    serie = json.load(open(os.path.join(md.ARREL, 'dades', 'serie.json'), encoding='utf-8'))
    s2 = sorted(d['data'] for d in serie['dies'])
    dies = sorted({(dt.date.fromisoformat(d) + dt.timedelta(days=k)).isoformat() for d in s2 for k in (-1, 0, 1)})
    est = json.load(open(os.path.join(md.ARREL, 'dades', 'validacio.json'), encoding='utf-8'))['estacions']
    f0, c0, amp, res = int(g['fila0']), int(g['col0']), int(g['amplada']), float(g['res'])
    alt = int(g['px'].max()) // amp + 1
    pos = []
    for e in est:
        f = int((90 - e['lat']) // res) - f0
        c = int((e['lon'] + 180) // res) - c0
        pos.append((e['codi'], f, c) if 0 <= f < alt and 0 <= c < amp else None)
    os.makedirs(DIR, exist_ok=True)
    mat, fets, files = [], [], []

    VIIRS = {'snpp': 'VIIRS_SNPP_NDSI_Snow_Cover', 'n20': 'VIIRS_NOAA20_NDSI_Snow_Cover', 'n21': 'VIIRS_NOAA21_NDSI_Snow_Cover'}
    extra = {k: [] for k in VIIRS}

    def un_dia(d):
        r = {k: md.mosaic(c, d, g, pal) for k, c in VIIRS.items()}
        return d, md.mosaic(md.CAPES['Aqua'], d, g, pal), md.mosaic(md.CAPES['Terra'], d, g, pal), r

    with ThreadPoolExecutor(6) as ex:
        for i, (d, a, t, r) in enumerate(ex.map(un_dia, dies)):
            if a is None:
                continue
            mat.append(a.ravel()[g['px']].astype('int8'))
            buit = np.full(len(g['px']), -1, 'int8')
            for k, m in r.items():
                extra[k].append(m.ravel()[g['px']].astype('int8') if m is not None else buit)
            fets.append(d)
            for p in pos:
                if p:
                    files.append([d, p[0], int(a[p[1], p[2]]), int(t[p[1], p[2]]) if t is not None else ''])
            if i % 50 == 0:
                print('%d/%d %s' % (i, len(dies), d), flush=True)
    np.savez_compressed(os.path.join(DIR, 'dies.npz'), dies=np.array(fets), aqua=np.array(mat), **{k: np.array(v) for k, v in extra.items()})
    with open(os.path.join(DIR, 'estacions.csv'), 'w', newline='') as fh:
        w = csv.writer(fh)
        w.writerow(['data', 'codi', 'aqua', 'terra'])
        w.writerows(files)
    print('Desat: %d dies, %d valors d\'estació' % (len(fets), len(files)))


if __name__ == '__main__':
    main()
