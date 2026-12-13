"""Tros est de la silueta de la capçalera (el Canigó), fora del relleu de dades/relleu (que acaba a 2,42 E).

Llegeix la peça Copernicus DEM GLO-30 N42 E002 (AWS, sense compte) i guarda, per a cada franja de latitud
de scripts/skyline.py, l'altitud màxima de cada columna d'1" entre 2,42 E i 2,42 E + EST_COLS".
Només cal tornar-lo a executar si canvien les franges. Necessita tifffile + imagecodecs (pip).
    python scripts/skyline_est.py [camí/al/tif]
"""
import json
import os
import sys
import urllib.request

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from skyline import ARREL, EST_COLS, FRANGES, PRIMER_PLA  # noqa: E402

URL = ('https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N42_00_E002_00_DEM/'
       'Copernicus_DSM_COG_10_N42_00_E002_00_DEM.tif')


def main():
    import tifffile
    cami = sys.argv[1] if len(sys.argv) > 1 else '/tmp/n42e002.tif'
    if not os.path.exists(cami):
        urllib.request.urlretrieve(URL, cami)
    a = tifffile.imread(cami).astype(np.float32)      # 3600 x 3600, de 43 N i 2 E cap al sud-est
    c0 = int(round((2.42 - 2.0) * 3600))
    out = {'font': 'Copernicus DEM GLO-30 (© DLR e.V. 2010-2014 i © Airbus Defence and Space GmbH 2014-2018)',
           'oest': 2.42, 'cols': EST_COLS, 'franges': {}}
    for f in FRANGES + [PRIMER_PLA]:
        r0, r1 = int(round((43 - f['n']) * 3600)), int(round((43 - f['s']) * 3600))
        col = np.nanmax(a[r0:r1, c0:c0 + EST_COLS], axis=0)
        out['franges']['%.2f-%.2f' % (f['n'], f['s'])] = [int(round(v)) for v in col]
    desti = os.path.join(ARREL, 'dades', 'relleu', 'skyline_est.json')
    json.dump(out, open(desti, 'w'), separators=(',', ':'))
    print('skyline_est: %d columnes, %s' % (EST_COLS, desti))


if __name__ == '__main__':
    main()
