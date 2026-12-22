#!/usr/bin/env python3
"""Contrast de la isoterma de 0 °C de la XEMA amb la d'ERA5 (atmosfera lliure), sense Earth Engine.

ERA5 (Hersbach et al., 2020) dona cada hora l'altura de la isoterma de 0 °C sobre el terreny del model
(zero_degree_level, 0,25°). Es llegeix a les 12 UTC, de desembre a març, al punt del pla de Lleida (41,75° N, 0,75° E):
allà el terreny és baix i la isoterma gairebé mai no toca a terra. L'altura del terreny del model és constant i no
afecta la tendència. Font: còpia pública d'ERA5 a Google Cloud (gcp-public-data-arco-era5).

Compara, amb el pendent de Sen i l'interval del 95 % (Gilbert, 1987):
  * XEMA (xarxa fixa, dades/clima/resum.json) i ERA5 als mateixos hiverns,
  * ERA5 a tota la sèrie, i els pendents de tots els períodes de 18 i 24 hiverns, per veure com pesa el període triat.

Ús (cal «pip install numcodecs numpy»; uns 4 minuts la primera vegada):
    python qualitat/proves/isoterma_era5.py            # només baixa els hiverns que falten a isoterma_era5.json
"""
import datetime as dt
import json
import os
import time
import urllib.request
from concurrent.futures import ProcessPoolExecutor

import numcodecs
import numpy as np

AQUI = os.path.dirname(os.path.abspath(__file__))
FITXER = os.path.join(AQUI, 'isoterma_era5.json')
RESUM = os.path.join(AQUI, '..', '..', 'dades', 'clima', 'resum.json')
URL = 'https://storage.googleapis.com/gcp-public-data-arco-era5/ar/full_37-1h-0p25deg-chunk-1.zarr-v3/zero_degree_level/%d.0.0'
LAT, LON = 41.75, 0.75
PRIMER = 1959


def valor(t):
    hora = int((t - dt.datetime(1900, 1, 1)).total_seconds() // 3600)
    for intent in range(4):
        try:
            with urllib.request.urlopen(URL % hora, timeout=60) as r:
                a = np.frombuffer(numcodecs.blosc.decompress(r.read()), '<f4').reshape(721, 1440)
            return float(a[round((90 - LAT) * 4), round(LON * 4)])
        except OSError:
            if intent == 3:
                raise
            time.sleep(1 + intent)


def dies_hivern(any_ini):
    d, fi = dt.datetime(any_ini, 12, 1, 12), dt.datetime(any_ini + 1, 4, 1)
    while d < fi:
        yield d
        d += dt.timedelta(days=1)


def sen(xs, ys):
    """Pendent de Sen per dècada, amb l'interval del 95 % i la z de Mann-Kendall (com clima.js)."""
    n = len(xs)
    p = sorted((ys[j] - ys[i]) / (xs[j] - xs[i]) for i in range(n - 1) for j in range(i + 1, n))
    s = sum(np.sign(ys[j] - ys[i]) for i in range(n - 1) for j in range(i + 1, n))
    arrel = (n * (n - 1) * (2 * n + 5) / 18) ** 0.5
    m1, m2 = int((len(p) - 1.96 * arrel) // 2), int((len(p) + 1.96 * arrel) // 2)
    return {'hiverns': n, 'm_decada': round(float(np.median(p)) * 10), 'ic95': [round(p[m1 - 1] * 10), round(p[m2] * 10)],
            'z': round(float((s - np.sign(s)) / arrel), 2)}


def main():
    try:
        with open(FITXER, encoding='utf-8') as f:
            hiverns = {int(a): v for a, v in json.load(f)['era5_m'].items()}
    except OSError:
        hiverns = {}
    with open(RESUM, encoding='utf-8') as f:
        ind = json.load(f)['indicadors']
    xema = {int(a): v["Tota l'àrea"]['isoterma_hivern'] for a, v in ind.items()
            if v["Tota l'àrea"].get('complet') and v["Tota l'àrea"].get('isoterma_hivern') is not None}
    darrer = max(xema)
    with ProcessPoolExecutor(12) as ex:
        for a in range(PRIMER, darrer + 1):
            if a not in hiverns:
                hiverns[a] = round(float(np.mean(list(ex.map(valor, dies_hivern(a), chunksize=8)))), 1)
    anys = sorted(xema)

    def finestres(n):
        v = [sen(range(a, a + n), [hiverns[k] for k in range(a, a + n)])['m_decada'] for a in range(PRIMER, darrer + 2 - n)]
        return {'periodes': len(v), 'min': min(v), 'max': max(v), 'negatius': sum(x < 0 for x in v)}
    out = {
        'font': 'ERA5 (Copernicus/ECMWF), zero_degree_level, 12 UTC, desembre a març, %.2f° N %.2f° E, metres sobre el terreny del model' % (LAT, LON),
        'xema': sen(anys, [xema[a] for a in anys]),
        'era5_mateixos_hiverns': sen(anys, [hiverns[a] for a in anys]),
        'correlacio': round(float(np.corrcoef([xema[a] for a in anys], [hiverns[a] for a in anys])[0, 1]), 2),
        'era5_tota': dict(sen(sorted(hiverns), [hiverns[a] for a in sorted(hiverns)]), des_de=PRIMER, fins=darrer + 1),
        'era5_finestres': {str(n): finestres(n) for n in (18, 24)},
        'era5_m': {str(a): hiverns[a] for a in sorted(hiverns)},
    }
    with open(FITXER, 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
        f.write('\n')
    print(json.dumps({k: v for k, v in out.items() if k != 'era5_m'}, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main()
