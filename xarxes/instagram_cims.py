"""Foto Sentinel-2 d'un cim amb el to suau, per a les peces d'Instagram.

És el mateix tall i el mateix dia que dades/cims_foto/ID.webp (scripts/foto_cims.py), però fet de les bandes originals: a la foto
del web la neu al sol ja és blanca del tot i les ombres són molt blaves. Es baixa el dia que toca i es guarda a la carpeta
CIMS_SUAU; no va al repositori. Si no es pot baixar, retorna None i la peça surt amb la foto del web.
"""
import json
import os
import sys
import tempfile

import numpy as np
from PIL import Image

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CARPETA = os.environ.get('CIMS_SUAU') or os.path.join(tempfile.gettempdir(), 'cims_suau')
_FALLA = set()


def to_suau(dn):
    """Reflectància Sentinel-2 (DN / 10000, tres bandes) -> RGB. La mateixa corba als tres canals, amb les llums comprimides:
    es veu el relleu dins de la neu al sol i les ombres no surten blau elèctric."""
    r = np.clip(dn.astype(np.float32) / 10000, 0, None)
    v = np.minimum(r / .95, 1.25) ** .5
    v = np.where(v > .7, .7 + .3 * np.tanh((v - .7) / .3), v)      # llums comprimides: la neu al sol no es crema
    v = v ** np.clip(np.log(.38) / np.log(max(.05, np.median(v))), .68, 1)     # als cims amb poca neu, el bosc no queda negre
    g = v @ np.array([.3, .59, .11], np.float32)
    blau = np.clip((v[..., 2] - v[..., 0]) * 4, 0, 1)[..., None]
    v = v + (g[..., None] - v) * .35 * blau
    return Image.fromarray((np.clip(v, 0, 1) * 255).astype(np.uint8))



def menys_blau(im):
    """El mateix fre al blau de les ombres, per al mapa que envolta la foto."""
    a = np.asarray(im)
    b = np.clip((a[..., 2].astype(np.int16) - a[..., 0]) * 4, 0, 255).astype(np.uint8)
    return Image.composite(im.convert('L').convert('RGB'), im, Image.fromarray(b).point(lambda q: round(q * .35)))


def _baixa(cid, data):
    sys.path.insert(0, os.path.join(ARREL, 'scripts'))
    os.environ.setdefault('GDAL_HTTP_TIMEOUT', '30')
    os.environ.setdefault('GDAL_HTTP_MAX_RETRY', '2')
    import foto_cims as FC
    with open(os.path.join(ARREL, 'dades', 'llocs.json'), encoding='utf-8') as fh:
        c = json.load(fh)['cims'][cid]
    e, n = FC.utm31(c['lat'], c['lon'])
    fin = (e - FC.AMPLE * 5, n - FC.ALT * 10 * (1 - FC.CIM_Y), e + FC.AMPLE * 5, n + FC.ALT * 10 * FC.CIM_Y)
    dn = np.zeros((FC.ALT, FC.AMPLE, 3), np.uint16)
    for q in FC.quadrats(fin):
        for g in FC.granuls(q, data)[:1]:
            tros = np.dstack([FC.llegeix(q, g, b, fin, (FC.AMPLE, FC.ALT)) for b in ('B04', 'B03', 'B02')])
            buit = (dn == 0).any(axis=2) & (tros > 0).all(axis=2)
            dn[buit] = tros[buit]
        if (dn > 0).all():
            break
    if (dn == 0).any(axis=2).mean() > FC.MAX_BUIT:
        raise ValueError('foto incompleta')
    return to_suau(dn)


def foto(cid):
    """Camí de la foto, o None si no es pot fer."""
    with open(os.path.join(ARREL, 'dades', 'cims_foto.json'), encoding='utf-8') as fh:
        data = json.load(fh)[cid]['data']
    p = os.path.join(CARPETA, '%s_%s.webp' % (cid, data))
    if os.path.exists(p):
        return p
    if cid in _FALLA:
        return None
    try:
        im = _baixa(cid, data)
        os.makedirs(CARPETA, exist_ok=True)
        im.save(p + '.tmp', 'WEBP', quality=92)
        os.replace(p + '.tmp', p)
        return p
    except Exception as e:      # sense xarxa o sense rasterio: la peça surt amb la foto del web
        print('Foto suau de %s no disponible (%s): es fa servir la del web' % (cid, e))
        _FALLA.add(cid)
        return None
