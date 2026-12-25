"""Mapes del càlcul de reserva: els mateixos fitxers que `mapes_neu` del web (noms, mides, colors i límits), sense Earth Engine.

Surten dels mateixos píxels que la xifra (`vist` i `neu` de motor.calcula), de manera que mapa i xifra no es poden
contradir. Els colors, les mides i el tall en peces es llegeixen de scripts/actualitza_neu.py.
"""
import json
import math
import os

import numpy as np
from PIL import Image, ImageDraw
from rasterio.enums import Resampling
from rasterio.features import rasterize
from rasterio.transform import Affine
from rasterio.warp import reproject

import motor
from motor import web

NEU, CLAPES, DUBTE, FORA = 1, 2, 3, 4            # FORA: on la passada no arriba (només a les altres regions)
# Colors amb què Earth Engine pinta les capes (capes_mapa) i els mapes estàtics (mapa_neu)
PALETA = {NEU: (0x1d, 0x4e, 0xd8, 255), CLAPES: (0x93, 0xc5, 0xfd, 255), DUBTE: (0xfa, 0xcc, 0x15, 141),
          # Valor propi que les pàgines velles, desades als mòbils, encara llegeixen com a «no es veu». DUBTE i FORA no es pinten a
          # la pantalla (scripts/neu_blanca.py, comu.js): són al fitxer perquè les pàgines ho puguin dir en tocar un punt
          FORA: (200, 170, 120, 141)}
VELS = ((CLAPES, web.COLOR_CLAPES, 0.55), (NEU, '22d3ee', 0.55))
AMPLE_CAPA = 3000
MARGE_ZONA = 1500           # m al voltant de cada zona al seu mapa


def classes(im, vist, neu, c):
    """Cada píxel: neu, clapes (NDSI baix, només al mapa), dubte (hi ha imatge però no es veu el terreny) o 0."""
    clapes, amb_imatge = np.zeros(c['forma'], bool), np.zeros(c['forma'], bool)
    K = web.CLAPES
    for b in im.values():                   # l'última passada que veu el terreny mana, com a motor.calcula
        ndsi = motor.ndsi_de(b)
        k = (ndsi >= K['ndsi']) & (b['B03'] >= K['verd'] * 1e4) & (b['B04'] > K['vermell'] * 1e4) & ~motor.es_neu(b, ndsi, c)
        clapes = np.where(motor.visible(b, ndsi), k, clapes)
        amb_imatge |= b['B03'] > 0
    out = np.zeros(c['forma'], 'uint8')
    out[amb_imatge & ~vist] = DUBTE
    out[clapes & vist] = CLAPES
    out[neu] = NEU
    return out


def color_real(im):
    """RGB de 8 bits (0-0,35 de reflectància, gamma 1,3), amb l'última passada a sobre. 0 = sense imatge."""
    taula = np.clip(np.rint(255 * (np.arange(65536) / 3500).clip(0, 1) ** (1 / 1.3)), 1, 255).astype('uint8')
    taula[0] = 0
    out = None
    for b in im.values():
        x = np.stack([taula[b[k]] for k in ('B04', 'B03', 'B02')])
        out = x if out is None else np.where((x > 0).all(0), x, out)
    return out


def _limits(coords):
    if isinstance(coords[0], (int, float)):
        return coords[0], coords[1], coords[0], coords[1]
    t = [_limits(x) for x in coords]
    return min(x[0] for x in t), min(x[1] for x in t), max(x[2] for x in t), max(x[3] for x in t)


def _anells(g):
    for pol in ([g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']):
        yield from pol


class Marc:
    """Rectangle de sortida: graus (mapes estàtics, com les miniatures d'Earth Engine) o Web Mercator (capes)."""

    def __init__(self, w, s, e, n, ample, alt=None, mercator=False):
        self.y = web.merc_y if mercator else float
        k = 6378137.0 if mercator else 1.0
        kx = math.radians(1) * k if mercator else 1.0
        x0, x1, y0, y1 = w * kx, e * kx, self.y(s) * k, self.y(n) * k
        self.crs = 'EPSG:3857' if mercator else 'EPSG:4326'
        self.forma = alt or math.ceil(ample * (y1 - y0) / (x1 - x0)), ample
        self.T = Affine((x1 - x0) / ample, 0, x0, 0, (y0 - y1) / self.forma[0], y1)
        self.kx, self.ky = kx, k

    def mostra(self, a, c, metode):
        a3 = a if a.ndim == 3 else a[None]
        out = np.zeros((a3.shape[0],) + self.forma, a.dtype)
        # La graella de `a` pot ser més fina que la de 20 m (color real a 10 m)
        T = c['T'] * Affine.scale(c['forma'][1] / a3.shape[2])
        reproject(a3, out, src_transform=T, src_crs=motor.CRS, dst_transform=self.T, dst_crs=self.crs,
                  src_nodata=0, dst_nodata=0, resampling=metode, num_threads=4)
        return out if a.ndim == 3 else out[0]

    def _projecta(self, anell):
        return [(x * self.kx, self.y(y) * self.ky) for x, y, *_ in anell]

    def dins(self, geoms):
        gs = [{'type': 'Polygon', 'coordinates': [self._projecta(a) for a in p]}
              for g in geoms for p in ([g['coordinates']] if g['type'] == 'Polygon' else g['coordinates'])]
        return rasterize(gs, out_shape=self.forma, transform=self.T, dtype='uint8').astype(bool)

    def vora(self, geoms, gruix):
        im = Image.new('1', self.forma[::-1])
        d = ImageDraw.Draw(im)
        inv = ~self.T
        for g in geoms:
            for a in _anells(g):
                d.line([inv * p for p in self._projecta(a)], fill=1, width=gruix)
        return np.array(im)


def _vel(rgb, m, color, op):
    c = np.array([int(color[i:i + 2], 16) for i in (0, 2, 4)], 'float32')
    rgb[:, m] = np.rint(rgb[:, m] * (1 - op) + c[:, None] * op).astype('uint8')


def _jpg(rgb, cami):
    # Mateixa qualitat i format que `aprima_imatge` del web
    Image.fromarray(rgb.transpose(1, 2, 0)).save(cami, format='JPEG', quality=82, optimize=True, progressive=True)


def mapa_estatic(color, cl, c, geoms, cami, zona=None, mercator=False):
    """Com `mapa_neu`: color real, neu en cian, fora de l'àmbit enfosquit i vores de zona. zona: índex 1..n o None."""
    ambit = geoms if zona is None else [geoms[zona - 1]]
    w, s, e, n = _limits([a for g in ambit for a in _anells(g)])
    if zona is not None:
        dy = MARGE_ZONA / 111195
        dx = dy / math.cos(math.radians(n))
        w, s, e, n = w - dx, s - dy, e + dx, n + dy
    m = Marc(w, s, e, n, web.MAPA_PX, mercator=mercator)
    rgb = m.mostra(color, c, Resampling.bilinear)
    k = m.mostra(cl, c, Resampling.nearest)
    for classe, to, op in VELS:
        _vel(rgb, k == classe, to, op)
    _vel(rgb, ~m.dins(ambit), '0b1424', 0.6)
    _vel(rgb, m.vora(geoms, 1), 'ffffff', 0.6)
    if zona is not None:
        _vel(rgb, m.vora(ambit, 3), 'ffffff', 1)
    _jpg(rgb, cami)
    web.versio_petita(cami, web.versio_mobil(cami), web.MAPA_PX_MOBIL)


def desa_capa(k, cami):
    """PNG de paleta amb els colors de la capa del web; una peça sense res es desa en RGBA, com fa el web."""
    if not k.any():
        Image.new('RGBA', k.shape[::-1]).save(cami)
        return
    im = Image.fromarray(k, 'P')
    colors = [(0, 0, 0, 0)] + [PALETA[i] for i in (NEU, CLAPES, DUBTE, FORA) if i <= max(DUBTE, k.max())]     # amb 4 colors, 2 bits per píxel
    im.putpalette([v for x in colors for v in x[:3]])
    im.save(cami, optimize=True, transparency=bytes(x[3] for x in colors))


def peces(w, e, s, n):
    """[(fitxer, límits, ample, alt)] de la capa a resolució completa. El tall el fa `parts_neu` del web: aquí només se
    substitueix la descàrrega d'Earth Engine per una anotació del que hauria demanat."""
    mides, vell = {}, (web.ee, web.baixa_miniatura)

    class Rectangle:
        def __init__(self, *_):
            pass

    web.ee = type('ee', (), {'Geometry': type('Geometry', (), {'Rectangle': Rectangle})})
    web.baixa_miniatura = lambda _, params, fitxer: mides.update({fitxer: [int(x) for x in params['dimensions'].split('x')]})
    try:
        parts = web.parts_neu(None, w, e, s, n)
    finally:
        web.ee, web.baixa_miniatura = vell
    return [(p['fitxer'], p['limits']) + tuple(mides[p['fitxer']]) for p in parts]


def fes_mapes(data, im, vist, neu, c, surt, f_zones=None, color=None):
    """Escriu tots els mapes d'un dia a <surt>/dades/ i retorna el bloc `mapa` com el de dades/actual.json.
    f_zones: les zones d'una altra regió (scripts/neu_regio.py). color: el color real, si ja es té a més resolució."""
    with open(f_zones or os.path.join(motor.ARREL, 'dades', 'zones.geojson'), encoding='utf-8') as f:
        geoms = [x['geometry'] for x in json.load(f)['features']]
    # Els límits exactes de l'àrea són els del mapa publicat; el geojson els té arrodonits (uns 30 m)
    lim = None if f_zones else (web.llegeix(web.F_ACTUAL, {}).get('mapa') or {}).get('limits')
    w, s, e, n = (lim[0][1], lim[0][0], lim[1][1], lim[1][0]) if lim else _limits([a for g in geoms for a in _anells(g)])
    surt = os.path.abspath(surt)
    os.makedirs(os.path.join(surt, 'dades', 'neu'), exist_ok=True)

    def cami(rel):
        return os.path.join(surt, rel)
    cl = classes(im, vist, neu, c)
    color = color_real(im) if color is None else color
    mapa = {'fitxer': 'dades/mapa_neu.jpg', 'data': data, 'origen': 'reserva', 'm': web.VERSIO_MAPA, 'mm': web.VERSIO_MASCARA,
            'px': web.MAPA_PX, 'zones': {}, 'limits': [[s, w], [n, e]]}
    # En graus (com el mapa publicat) una regió petita es veuria aixafada: les altres regions es dibuixen en Web Mercator
    mercator = bool(f_zones)
    mapa_estatic(color, cl, c, geoms, cami(mapa['fitxer']), mercator=mercator)
    web.versio_petita(cami(mapa['fitxer']), cami('dades/mapa_neu_petit.jpg'))
    for i, nom in enumerate(c['noms'], start=1):
        mapa['zones'][nom] = 'dades/mapa_neu_z%d.jpg' % i
        mapa_estatic(color, cl, c, geoms, cami(mapa['zones'][nom]), zona=i, mercator=mercator)

    dins = np.where(c['zona'] > 0, cl, 0).astype('uint8')
    if f_zones:         # on la passada no arriba tampoc s'ha vist el terreny: sense pintar, el mapa diria que no hi ha neu
        dins[(c['zona'] > 0) & ~vist & (cl == 0)] = FORA
    m = Marc(w, s, e, n, AMPLE_CAPA, mercator=True)
    _jpg(m.mostra(color, c, Resampling.bilinear), cami('dades/mapa_rgb.jpg'))
    desa_capa(m.mostra(dins, c, Resampling.nearest), cami('dades/mapa_neu_capa.png'))
    parts = []
    for fitxer, limits, ample, alt in peces(w, e, s, n):
        (ps, pw), (pn, pe) = limits
        desa_capa(Marc(pw, ps, pe, pn, ample, alt, mercator=True).mostra(dins, c, Resampling.nearest), cami(fitxer))
        parts.append({'fitxer': fitxer, 'limits': limits})
    if (dins == FORA).any():
        mapa['fora_color'] = True           # la capa distingeix «fora de la imatge» de «núvol» (punt.js, neu3d.js)
    mapa['capes'] = {'rgb': 'dades/mapa_rgb.jpg', 'neu': 'dades/mapa_neu_capa.png', 'neu_parts': parts}
    return mapa
