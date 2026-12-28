"""Lectura comuna del Copernicus DEM GLO-30 per als scripts que preparen el relleu del web.

relleu_ruta.py, relleu_regions.py, terreny.py, simulador_cota.py i modis_graella.py llegeixen les fulles originals amb llegeix_dem().

QUADRÍCULA. Al GLO-30, els CENTRES dels píxels són als segons d'arc enters (1° E, 42° 30' N…) i les vores, a mig segon. Fins al
desembre del 2026 es demanava el rectangle per segons enters (0,63 a 2,42° E): cada límit queia al mig d'un píxel, rasterio.merge
arrodonia cada fulla cap a un costat, i tot el relleu del web va quedar mig píxel (15 m) al nord i mig píxel (11 m) a l'est o a l'oest
del seu lloc, segons la fulla, i sense la columna del meridià 1° E. Aquí els límits es porten a la vora de píxel abans de retallar i es
comprova píxel a píxel que cada fulla ha quedat on toca. La prova del web és .github/scripts/prova_relleu.py.
"""
import glob
import os
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image

PAS = 1 / 3600          # graus per píxel: 1 segon d'arc


def vores(limits):
    """(W, S, E, N) en segons enters -> les vores dels píxels que hi tenen el centre: el de l'oest i el del sud hi entren; el de l'est i el del nord, no."""
    return tuple((round(v / PAS) - 0.5) * PAS for v in limits)


def llegeix_dem(dir_tifs, limits):
    """Retall del GLO-30 (float32, files de nord a sud) i la seva transformació. limits = (W, S, E, N), en graus."""
    import rasterio
    from rasterio.merge import merge
    fonts = [rasterio.open(f) for f in sorted(glob.glob(os.path.join(dir_tifs, '*.tif')))]
    if not fonts:
        raise SystemExit('Cap fulla .tif a ' + dir_tifs)
    b = vores(limits)
    dem, tr = merge(fonts, bounds=b)
    dem = dem[0].astype('float32')
    forma = (round((b[3] - b[1]) / PAS), round((b[2] - b[0]) / PAS))
    if dem.shape != forma or abs(tr.c - b[0]) > PAS / 1000 or abs(tr.f - b[3]) > PAS / 1000:
        raise SystemExit('El retall del relleu no té la mida o la posició esperades: %s, %s' % (dem.shape, tr))
    c0, f0 = round(b[0] / PAS + 0.5), round(b[3] / PAS - 0.5)      # segon d'arc del centre del primer píxel
    for f in fonts:                                                # cada fulla, al seu lloc exacte i sense perdre cap columna
        fc, ff = round(f.transform.c / PAS + 0.5), round(f.transform.f / PAS - 0.5)
        x0, x1 = max(c0, fc), min(c0 + dem.shape[1], fc + f.width)
        y0, y1 = max(-f0, -ff), min(-f0 + dem.shape[0], -ff + f.height)
        if x1 <= x0 or y1 <= y0:
            continue
        orig = f.read(1, window=((y0 + ff, y1 + ff), (x0 - fc, x1 - fc)))
        if f.width != 3600 or not np.array_equal(dem[y0 + f0:y1 + f0, x0 - c0:x1 - c0], orig):
            raise SystemExit('El retall no coincideix amb la fulla original ' + os.path.basename(f.name))
    return dem, tr


def desa_webp(cami, a):
    """WebP sense pèrdua. Si el fitxer ja hi és amb els mateixos píxels, no es reescriu (el repositori no creix per no res). Torna True si ha canviat."""
    if os.path.exists(cami):
        with Image.open(cami) as im:
            v = np.asarray(im.convert('L' if a.ndim == 2 else 'RGB'))
        if v.shape == a.shape and np.array_equal(v, a):
            return False
    Image.fromarray(a).save(cami, 'WEBP', lossless=True, quality=100, method=6)
    return True


def desa_peces(peces):
    """desa_webp de moltes peces alhora: {camí: matriu}. Torna quantes n'han canviat."""
    with ThreadPoolExecutor() as ex:
        return sum(ex.map(lambda p: desa_webp(*p), peces.items()))
