"""El «món» dels reels: un pla en EPSG:3857 amb les rajoles senceres de NASA GIBS (nivell 9, 2.560 px d'ample) on cauen al seu
lloc les fotos diàries, el mapa Sentinel-2 del web i el relleu. Totes les imatges són les originals: no se n'inventa cap."""
import io
import os
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image, ImageFilter

ARREL = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ARREL, 'xarxes'))
R0 = 20037508.342789244
T = 2 * R0 / 512
C0, C1, F0, F1 = 256, 260, 185, 193         # columnes i files de les rajoles
FOTO = ('https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_NOAA20_CorrectedReflectance_TrueColor/default/'
        '%s/GoogleMapsCompatible_Level9/9/%d/%d.jpg')


def _rajola(a):
    d, c, f = a
    for i in range(4):
        try:
            with urllib.request.urlopen(FOTO % (d, f, c), timeout=60) as r:
                return a, Image.open(io.BytesIO(r.read())).convert('RGB')
        except OSError:
            if i == 3:
                raise
            time.sleep(5 * (i + 1))


def fotos(dies, carpeta):
    """Una foto en color real del NOAA-20 (VIIRS) per dia: carpeta/dia_<DD>.jpg."""
    caixes = [(d, c, f) for d in dies for c in range(C0, C1 + 1) for f in range(F0, F1 + 1)]
    with ThreadPoolExecutor(12) as ex:
        rajoles = dict(ex.map(_rajola, caixes))
    for d in dies:
        im = Image.new('RGB', ((C1 - C0 + 1) * 256, (F1 - F0 + 1) * 256))
        for c in range(C0, C1 + 1):
            for f in range(F0, F1 + 1):
                im.paste(rajoles[d, c, f], ((c - C0) * 256, (f - F0) * 256))
        im.resize((im.width * 2, im.height * 2), Image.LANCZOS).save(os.path.join(carpeta, 'dia_%s.jpg' % d[8:]), quality=93, subsampling=0)


def sentinel(dia, imatge, carpeta):
    """El mapa Sentinel-2 del web (s2.webp) i la neu que hi pinta (s2_neu.webp). La imatge del web ha de ser la del dia que diu el reel."""
    import instagram as I
    import instagram_carena as C
    D = I.Dades(dia, None)
    if D.img != imatge:
        raise SystemExit("la imatge del web és del %s i el reel parla del %s" % (D.img, imatge))
    rgb = D.rgb().convert('RGB')
    m = C.to_mapa(rgb)
    # el que cau fora de la passada queda transparent
    dins = Image.fromarray((np.asarray(rgb).max(2) > 6).astype('uint8') * 255).filter(ImageFilter.MinFilter(9)).filter(ImageFilter.MedianFilter(5))
    neu = Image.open(os.path.join(ARREL, 'dades', 'mapa_neu_capa_blanc.webp')).convert('RGBA').resize(m.size, Image.LANCZOS)
    m.putalpha(dins)
    m.save(os.path.join(carpeta, 's2.webp'), quality=92)
    neu.save(os.path.join(carpeta, 's2_neu.webp'), quality=95)
