"""Trossos oest (l'Aneto sencer) i est (el Canigó) de la silueta de la capçalera, fora de dades/relleu (0,63-2,42 E).

Llegeix les peces Copernicus DEM GLO-30 N42 E000 i N42 E002 (AWS, sense compte) i guarda, per a cada franja de
latitud de scripts/skyline.py, l'altitud màxima de cada columna d'1": OEST_COLS columnes abans de 0,63 E i
EST_COLS després de 2,42 E. Només cal tornar-lo a executar si canvien les franges. Necessita tifffile + imagecodecs (pip).
    python scripts/skyline_est.py [carpeta/dels/tif]
"""
import json
import os
import sys
import urllib.request

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from skyline import ARREL, EST_COLS, FRANGES, OEST_COLS, PRIMER_PLA  # noqa: E402

URL = ('https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N42_00_E00{0}_00_DEM/'
       'Copernicus_DSM_COG_10_N42_00_E00{0}_00_DEM.tif')


def peca(carpeta, e):
    import tifffile
    cami = os.path.join(carpeta, 'n42e00%d.tif' % e)
    if not os.path.exists(cami):
        urllib.request.urlretrieve(URL.format(e), cami)
    return tifffile.imread(cami).astype(np.float32)   # 3600 x 3600, de 43 N i e E cap al sud-est


def trossos(a, lon0, c0, c1):
    out = {}
    for f in FRANGES + [PRIMER_PLA]:
        s = f['s']
        if f.get('tall') and lon0 + c0 / 3600 >= f['tall'][0]:
            s = f['tall'][1]
        r0, r1 = int(round((43 - f['n']) * 3600)), int(round((43 - s) * 3600))
        col = np.nanmax(a[r0:r1, c0:c1], axis=0)
        out['%.2f-%.2f' % (f['n'], f['s'])] = [int(round(v)) for v in col]
    return out


def main():
    carpeta = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
    ce = int(round(0.42 * 3600))
    co = int(round(0.63 * 3600))
    out = {'font': 'Copernicus DEM GLO-30 (© DLR e.V. 2010-2014 i © Airbus Defence and Space GmbH 2014-2018)',
           'oest': trossos(peca(carpeta, 0), 0, co - OEST_COLS, co),
           'est': trossos(peca(carpeta, 2), 2, ce, ce + EST_COLS)}
    desti = os.path.join(ARREL, 'dades', 'relleu', 'skyline_est.json')
    json.dump(out, open(desti, 'w'), separators=(',', ':'))
    print('skyline_est: %d + %d columnes, %s' % (OEST_COLS, EST_COLS, desti))


if __name__ == '__main__':
    main()
