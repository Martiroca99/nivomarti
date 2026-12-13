"""Prepara la graella de relleu per a la neu diària MODIS (scripts/modis_diari.py).

S'executa una sola vegada (el relleu no canvia) i no fa servir Earth Engine:
  pip install rasterio shapely numpy scipy
  python scripts/modis_graella.py DIR_TIFS

DIR_TIFS ha de tenir les fulles del Copernicus DEM GLO-30 N42 E000, E001 i E002
(https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N42_00_E00X_00_DEM/...).

Cada píxel de 30 m dins de les zones i entre COTA_MIN i COTA_MAX s'assigna al píxel MODIS que el conté
(graella geogràfica de NASA GIBS, EPSG:4326, conjunt «500m», nivell 7: 0,5625/2^7 graus per píxel)
i es classifica igual que a Sentinel-2 (scripts/actualitza_neu.py): zona, orientació (N, E, S, O o pla
si el pendent és < 5°) i franja de 100 m. Desa la superfície (ha) de cada combinació a
dades/modis/graella.npz: així cada dia només cal saber si cada píxel MODIS és neu, terra o núvol.
"""
import glob
import json
import os
import sys

import numpy as np
import rasterio
from rasterio.features import rasterize
from rasterio.merge import merge
from scipy.ndimage import gaussian_filter
from shapely.geometry import shape

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SORTIDA = os.path.join(ARREL, 'dades', 'modis', 'graella.npz')
LIMITS = (0.63, 42.11, 2.42, 42.87)   # W S E N, com el simulador de cota
COTA_MIN, COTA_MAX, PAS = 1000, 3200, 100   # els mateixos que Sentinel-2
PENDENT_PLA = 5
SUAVITZAT = 3                        # píxels (≈90 m), com el simulador: orientació del vessant
RES_MODIS = 0.5625 / 2 ** 7          # graus per píxel MODIS a GIBS (EPSG:4326, «500m», nivell 7)


def main(dir_tifs):
    zones = json.load(open(os.path.join(ARREL, 'dades', 'zones.geojson'), encoding='utf-8'))
    fonts = [rasterio.open(f) for f in sorted(glob.glob(os.path.join(dir_tifs, '*.tif')))]
    dem, tr = merge(fonts, bounds=LIMITS)
    dem = dem[0].astype('float32')
    zid = rasterize([(shape(f['geometry']), i + 1) for i, f in enumerate(zones['features'])],
                    out_shape=dem.shape, transform=tr, fill=0, dtype='uint8')

    files = np.arange(dem.shape[0])
    cols = np.arange(dem.shape[1])
    lat = tr.f + (files + 0.5) * tr.e
    lon = tr.c + (cols + 0.5) * tr.a
    dy = abs(tr.e) * 111320.0
    dx = tr.a * 111320.0 * np.cos(np.radians(lat))[:, None]
    gy, gx = np.gradient(gaussian_filter(dem, SUAVITZAT))
    dzdx = gx / dx
    dzdn = -gy / dy
    pendent = np.degrees(np.arctan(np.hypot(dzdx, dzdn)))
    aspecte = (np.degrees(np.arctan2(-dzdx, -dzdn)) + 360) % 360
    orient = np.zeros(dem.shape, 'uint8')                 # 0 pla, 1 N, 2 E, 3 S, 4 O (com Sentinel-2)
    orient[(aspecte >= 315) | (aspecte < 45)] = 1
    orient[(aspecte >= 45) & (aspecte < 135)] = 2
    orient[(aspecte >= 135) & (aspecte < 225)] = 3
    orient[(aspecte >= 225) & (aspecte < 315)] = 4
    orient[pendent < PENDENT_PLA] = 0
    area_ha = np.broadcast_to(dx * dy / 1e4, dem.shape)

    dins = (zid > 0) & (dem > COTA_MIN) & (dem <= COTA_MAX)
    franja = (np.ceil((dem - COTA_MIN) / PAS) - 1).astype('int32')

    fila_m = np.floor((90 - lat) / RES_MODIS).astype('int64')
    col_m = np.floor((lon + 180) / RES_MODIS).astype('int64')
    F = np.broadcast_to(fila_m[:, None], dem.shape)[dins]
    C = np.broadcast_to(col_m[None, :], dem.shape)[dins]
    f0, c0 = int(F.min()), int(C.min())
    amp = int(C.max()) - c0 + 1
    px = (F - f0) * amp + (C - c0)
    clau = ((px * 8 + zid[dins].astype('int64')) * 5 + orient[dins]) * 32 + franja[dins]
    u, inv = np.unique(clau, return_inverse=True)
    ha = np.bincount(inv, weights=area_ha[dins])

    fr = (u % 32).astype('uint8'); r = u // 32
    orr = (r % 5).astype('uint8'); r //= 5
    zo = (r % 8).astype('uint8'); pxu = (r // 8).astype('int32')
    os.makedirs(os.path.dirname(SORTIDA), exist_ok=True)
    np.savez_compressed(SORTIDA, px=pxu, zona=zo, orient=orr, franja=fr, ha=ha.astype('float32'),
                        fila0=f0, col0=c0, amplada=amp, res=RES_MODIS,
                        noms=np.array([f['properties']['nom'] for f in zones['features']]))
    print('%d combinacions, %d píxels MODIS, %.0f km², %d kB' % (
        len(u), len(np.unique(pxu)), ha.sum() / 100, os.path.getsize(SORTIDA) // 1024))


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else '.')
