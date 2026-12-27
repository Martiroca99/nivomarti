#!/usr/bin/env python3
"""Foto de fons de fora de Catalunya, a sota de la neu: img/fons-regions/.

L'ortofoto de l'ICGC s'acaba una mica més enllà de Catalunya, en graons quadrats, i a partir d'allà el servei n'hi posa una altra
de més fosca: al mapa es veien rectangles. Aquí es fa una foto de Sentinel-2 de dies clars d'estiu, amb els colors ajustats als de
l'ortofoto, retallada exactament a la frontera: el canvi de foto cau a sota de la línia. La posa comu.js fonsRegions, en tres capes:

    regions   França, l'Aragó i Navarra, a 14 m (Sentinel-2 en té 10)
    andorra   a part, perquè molt a prop l'ortofoto de l'ICGC ja la cobreix sencera i té més detall
    entorn    la resta del voltant, a 28 m, que s'esvaeix cap a fora

    python scripts/fons_regions.py <catalunya.gml>
    python scripts/fons_regions.py --pedacos      només els núvols, sobre les rajoles que ja hi ha

El GML és el límit oficial de Catalunya (ICGC, WFS de divisions administratives, capa divisions_administratives_provincies_50000).
S'ha de tornar a fer només si canvien els límits.
"""
import io
import json
import math
import os
import re
import shutil
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import rasterio
from affine import Affine
from PIL import Image
from rasterio.features import rasterize
from rasterio.warp import Resampling, reproject, transform_geom
from scipy import ndimage

import neu_regio as n

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DESTI = os.path.join(ARREL, 'img', 'fons-regions')
# Marc (oest, sud, est, nord) i dia clar d'estiu, sense neu. El primer mana on se sobreposen; el 3-IX-2025 hi va haver dues passades
FONTS = [((0.55, 42.05, 2.95, 43.10), '2025-09-03', ('31CH', '31DH', '31CG', '31DG')),
         ((-1.45, 42.05, 0.85, 43.25), '2026-07-28', ('30YN', '30XN', '31CH', '31BG', '31CG', '30YM', '30XM')),
         # L'extrem oest del País Basc: la passada d'aquell dia no hi arriba. No toca Catalunya, i els tons són els de la foto d'abans
         ((-1.45, 42.75, -0.80, 43.25), '2026-08-12', ('30XN',))]
GRANS = ('arago', 'catalunya-nord-arieja', 'luchon-navarra')     # les regions de la capa «regions»
CAPES = {'entorn': (7, 11), 'regions': (8, 12), 'andorra': (8, 12)}     # nivells de rajola de cada capa
Z1, COSTAT = 12, 512                # rajoles de 512 píxels: nítides a les pantalles HD
FOS = 9000                          # m en què la foto s'esvaeix cap a fora
ORTO = 'https://geoserveis.icgc.cat/servei/catalunya/mapa-base/wmts/orto/MON3857NW/%d/%d/%d.png'
M = 20037508.342789244
COS = math.cos(math.radians(42.6))    # metres de Mercator a metres de debò


def geometries(carpeta):
    with open(os.path.join(ARREL, carpeta, 'dades', 'zones.geojson'), encoding='utf-8') as f:
        return [transform_geom('EPSG:4326', 'EPSG:3857', x['geometry']) for x in json.load(f)['features']]


def finestra(caixa):
    """Rajoles (x0, y0, x1, y1) del nivell més fi que cobreixen la caixa (lon/lat)."""
    k = 2 ** Z1
    def xy(lon, lat):
        return (lon + 180) / 360 * k, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * k
    a, b = xy(caixa[0], caixa[3]), xy(caixa[2], caixa[1])
    return int(a[0]), int(a[1]), int(b[0]) + 1, int(b[1]) + 1


def ortofoto(f):
    """L'ortofoto de l'ICGC al mateix marc, reduïda 4 vegades: només per mesurar-ne els colors."""
    z = Z1 - 1
    X, Y = range(f[0] // 2, (f[2] - 1) // 2 + 1), range(f[1] // 2, (f[3] - 1) // 2 + 1)
    out = np.zeros((len(Y) * 256, len(X) * 256, 3), 'uint8')

    def una(q):
        with urllib.request.urlopen(ORTO % (z, q[0], q[1]), timeout=60) as r:
            return q, np.asarray(Image.open(io.BytesIO(r.read())).convert('RGB').resize((256, 256), Image.LANCZOS))
    with ThreadPoolExecutor(8) as p:
        for (x, y), im in p.map(una, [(x, y) for x in X for y in Y]):
            out[(y - Y[0]) * 256:(y - Y[0] + 1) * 256, (x - X[0]) * 256:(x - X[0] + 1) * 256] = im
    dy, dx = (f[1] - Y[0] * 2) * 128, (f[0] - X[0] * 2) * 128
    return out[dy:dy + (f[3] - f[1]) * 128, dx:dx + (f[2] - f[0]) * 128]


def catalunya(gml):
    with open(gml, encoding='utf-8') as f:
        anells = re.findall(r'<gml:posList[^>]*>([^<]*)', f.read())
    out = []
    for a in anells:
        c = np.array(a.split(), 'float64').reshape(-1, 2)
        out.append(transform_geom('EPSG:25831', 'EPSG:3857', {'type': 'Polygon', 'coordinates': [c.tolist()]}))
    return out + geometries('')         # les zones ressegueixen la mateixa frontera amb el seu propi dibuix


def transformacio(f):
    pas = 2 * M / 2 ** Z1 / COSTAT
    return pas, Affine(pas, 0, f[0] * COSTAT * pas - M, 0, -pas, M - f[1] * COSTAT * pas), ((f[3] - f[1]) * COSTAT, (f[2] - f[0]) * COSTAT)


def baixa(t, dia, k, T, forma, out):
    """Afegeix a «out» el que hi falti de la banda k, de les passades del dia per la tessel·la t."""
    n.motor.FUS = t[:2]
    for sat, urls, menys in n.motor.escenes_l1c(dia, t[2:]):
        with rasterio.MemoryFile(n.motor.baixa(urls[k])) as m, m.open() as s:
            a = s.read(1)
            a = np.where(a > 0, np.maximum(a.astype('int32') - menys, 1), 0).astype('uint16')
            nou = np.zeros(forma, 'uint16')
            reproject(a, nou, src_transform=s.transform, src_crs=s.crs, dst_transform=T, dst_crs='EPSG:3857',
                      src_nodata=0, dst_nodata=0, resampling=Resampling.bilinear, num_threads=4)
        m = out == 0
        out[m] = nou[m]


def mosaic(caixa, dia, tesseles, cat, veina=None):
    """Finestra de rajoles i foto (RGB, on n'hi ha) del nivell més fi, amb els tons de l'ortofoto o, si es diu, d'una altra foto."""
    f = finestra(caixa)
    pas, T, forma = transformacio(f)
    n.motor.ORBITES = None
    im = np.zeros((3,) + forma, 'uint16')
    for i, k in enumerate(('B04', 'B03', 'B02')):
        for t in tesseles:
            baixa(t, dia, k, T, forma, im[i])
        print(dia, k, flush=True)
    hi = (im > 0).all(0)
    out, q = np.zeros(forma + (3,), 'uint8'), np.linspace(0, 100, 201)
    if veina:                   # els tons d'on totes dues fotos veuen el terreny
        g, foto, ple = veina
        tros = np.s_[(f[1] - g[1]) * COSTAT:(f[3] - g[1]) * COSTAT, (f[0] - g[0]) * COSTAT:(f[2] - g[0]) * COSTAT]
        orto, ref = foto[tros], hi & ple[tros]
    else:                       # els de l'ortofoto als trossos de Catalunya que surten al mateix marc
        ref = hi & (rasterize(cat, forma, transform=T, dtype='uint8') > 0)
        orto = ortofoto(f)
    for i in range(3):
        a = np.percentile(im[i][ref][::7], q)
        o = np.percentile(orto[..., i][ref][::7] if veina else orto[..., i][ref[2::4, 2::4]], q)
        taula = np.interp(np.arange(65536), np.maximum.accumulate(a) + np.arange(201) * 1e-3, o)
        out[..., i] = taula[im[i]].round().astype('uint8')
    return f, out, hi


def main(gml):
    cat = catalunya(gml)
    parts = [mosaic(c, d, t, cat) for c, d, t in FONTS[:2]]
    parts.append(mosaic(*FONTS[2], cat, parts[1]))
    f = tuple(g(p[0][i] for p in parts) for i, g in enumerate((min, min, max, max)))
    pas, T, forma = transformacio(f)
    rgb, ple = np.zeros(forma + (3,), 'uint8'), np.zeros(forma, bool)
    for g, im, hi in reversed(parts):
        y, x = (g[1] - f[1]) * COSTAT, (g[0] - f[0]) * COSTAT
        lloc = np.s_[y:y + im.shape[0], x:x + im.shape[1]]
        rgb[lloc][hi] = im[hi]
        ple[lloc] |= hi
    del parts, im, hi
    mascara = lambda gs: rasterize(gs, forma, transform=T, dtype='uint8') > 0
    m_cat, m_and = mascara(cat), mascara(geometries('andorra')) & ple
    m_reg = mascara([g for r in GRANS for g in geometries(r)]) & ple
    # Entorn: on no hi ha res més (hi entra uns píxels, perquè no quedi cap escletxa) i més transparent com més a la vora
    marge = np.zeros((forma[0] // 16 + 2, forma[1] // 16 + 2), bool)
    marge[1:-1, 1:-1] = ple[8::16, 8::16]
    lluny = np.clip(ndimage.distance_transform_edt(marge)[1:-1, 1:-1] * 16 * pas * COS / FOS, 0, 1)
    vora = np.asarray(Image.fromarray((lluny * 255).astype('uint8')).resize(forma[::-1], Image.BILINEAR))
    dins = ndimage.binary_erosion((m_reg | m_and)[::2, ::2], iterations=5).repeat(2, 0).repeat(2, 1)
    alfa = {'regions': m_reg & ~m_cat, 'andorra': m_and & ~m_cat, 'entorn': np.where(ple & ~m_cat & ~dins, vora, 0)}
    print('sense foto: %.2f %% de les regions' % (100 * (mascara([g for r in GRANS for g in geometries(r)] + geometries('andorra')) & ~ple).mean()))
    shutil.rmtree(DESTI, ignore_errors=True)
    llista = {}
    for nom, (z0, z1) in CAPES.items():
        a = alfa[nom].astype('uint8') * (1 if nom == 'entorn' else 255)
        fetes = {(Z1, f[0] + i, f[1] + j): np.dstack([rgb[t], a[t]]) for j in range(f[3] - f[1]) for i in range(f[2] - f[0])
                 for t in [np.s_[j * COSTAT:(j + 1) * COSTAT, i * COSTAT:(i + 1) * COSTAT]] if a[t].any()}
        for z in range(Z1, z0, -1):     # cada nivell es redueix del de sota, amb el color ponderat per la màscara
            for x, y in {(k[1] // 2, k[2] // 2) for k in fetes if k[0] == z}:
                g = np.zeros((COSTAT * 2, COSTAT * 2, 4), 'uint8')
                for i in (0, 1):
                    for j in (0, 1):
                        if (z, x * 2 + i, y * 2 + j) in fetes:
                            g[j * COSTAT:(j + 1) * COSTAT, i * COSTAT:(i + 1) * COSTAT] = fetes[z, x * 2 + i, y * 2 + j]
                fetes[z - 1, x, y] = np.asarray(Image.fromarray(g, 'RGBA').convert('RGBa').resize((COSTAT, COSTAT), Image.BOX).convert('RGBA'))
        pes, llista[nom] = 0, {}
        for (z, x, y), t in sorted(fetes.items()):
            if z > z1 or not t[..., 3].any():
                continue
            os.makedirs(os.path.join(DESTI, nom, str(z), str(x)), exist_ok=True)
            p = os.path.join(DESTI, nom, str(z), str(x), '%d.webp' % y)
            Image.fromarray(t, 'RGBA').save(p, quality=62 if nom != 'entorn' else 50, alpha_quality=80, method=6)
            llista[nom].setdefault(str(z), []).append('%d/%d' % (x, y))
            pes += os.path.getsize(p)
        print(nom, sum(map(len, llista[nom].values())), 'rajoles, %.1f MB' % (pes / 1e6), flush=True)
    with open(os.path.join(DESTI, 'llista.json'), 'w', encoding='utf-8') as f:
        json.dump(llista, f, separators=(',', ':'))
    pedacos()


# Núvols petits, amb la seva ombra, que hi havia el 28-VII-2026: de prop semblaven congestes sota el mapa sense neu. S'hi posa el mateix terreny
# d'un altre dia clar, amb els tons del voltant i la vora difuminada: (lat, lon, radi en m)
PEDACOS = ('30/T/YN/2023/8/S2B_30TYN_20230808_0_L2A', ((42.6586, 0.0340, 1650), (42.5450, 0.3515, 2050), (42.5085, 0.3265, 1650), (42.6500, -0.0560, 1500)))


def pedacos():
    """Tapa els núvols de PEDACOS a les rajoles ja fetes de la capa «regions». Només es tornen a desar les que en toquen algun."""
    base = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/' + PEDACOS[0] + '/'
    cami = lambda z, x, y: os.path.join(DESTI, 'regions', str(z), str(x), '%d.webp' % y)
    pas = 2 * M / 2 ** Z1 / COSTAT
    for lat, lon, radi in PEDACOS[1]:
        px = ((lon + 180) / 360 * 2 ** Z1 * COSTAT, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * 2 ** Z1 * COSTAT)
        r = radi / COS / pas
        x0, y0, x1, y1 = (int((px[0] - 2 * r) // COSTAT), int((px[1] - 2 * r) // COSTAT), int((px[0] + 2 * r) // COSTAT) + 1, int((px[1] + 2 * r) // COSTAT) + 1)
        x0, y0 = x0 // 16 * 16, y0 // 16 * 16        # alineat amb el nivell 8, per poder-lo reduir nivell a nivell
        x1, y1 = -(-x1 // 16) * 16, -(-y1 // 16) * 16
        forma = ((y1 - y0) * COSTAT, (x1 - x0) * COSTAT)
        fila, col = np.ogrid[:forma[0], :forma[1]]
        d = np.hypot(col - (px[0] - x0 * COSTAT), fila - (px[1] - y0 * COSTAT)) / r
        pes = np.clip((1 - d) / 0.25, 0, 1).astype('float32')        # sencer fins a tres quarts del radi
        vell = np.zeros(forma + (4,), 'uint8')
        for y in range(y0, y1):
            for x in range(x0, x1):
                if os.path.exists(cami(Z1, x, y)) and abs(x + .5 - px[0] / COSTAT) < 2 * r / COSTAT + 1 and abs(y + .5 - px[1] / COSTAT) < 2 * r / COSTAT + 1:
                    vell[(y - y0) * COSTAT:(y - y0 + 1) * COSTAT, (x - x0) * COSTAT:(x - x0 + 1) * COSTAT] = np.asarray(Image.open(cami(Z1, x, y)).convert('RGBA'))
        T, nou = Affine(pas, 0, x0 * COSTAT * pas - M, 0, -pas, M - y0 * COSTAT * pas), np.zeros(forma + (3,), 'float32')
        lum = vell[..., :3] @ np.array([.3, .59, .11])
        anell = (d > 1) & (d < 1.8) & (vell[..., 3] > 250) & (lum > 25) & (lum < 200)
        for i, banda in enumerate(('B04', 'B03', 'B02')):
            a = np.zeros(forma, 'float32')
            with rasterio.open('/vsicurl/' + base + banda + '.tif') as s:
                reproject(rasterio.band(s, 1), a, dst_transform=T, dst_crs='EPSG:3857', resampling=Resampling.bilinear, num_threads=4)
            q = np.linspace(0, 100, 51)
            nou[..., i] = np.interp(a, np.maximum.accumulate(np.percentile(a[anell], q)) + np.arange(51) * 1e-3, np.percentile(vell[..., i][anell], q))
        for z in range(Z1, CAPES['regions'][0] - 1, -1):
            for y in range(y0, y1):
                for x in range(x0, x1):
                    t = np.s_[(y - y0) * COSTAT:(y - y0 + 1) * COSTAT, (x - x0) * COSTAT:(x - x0 + 1) * COSTAT]
                    if not pes[t].any() or not os.path.exists(cami(z, x, y)):
                        continue
                    im = np.asarray(Image.open(cami(z, x, y)).convert('RGBA')).copy()
                    p = pes[t][..., None]
                    im[..., :3] = (im[..., :3] * (1 - p) + nou[t] * p).round().clip(0, 255).astype('uint8')
                    Image.fromarray(im, 'RGBA').save(cami(z, x, y), quality=80 if z == Z1 else 70, alpha_quality=80, method=6)
                    print('núvol tapat:', z, x, y, flush=True)
            mig = lambda a: (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4
            pes, nou = mig(pes), np.dstack([mig(nou[..., i]) for i in range(3)])
            x0, y0, x1, y1 = x0 // 2, y0 // 2, x1 // 2, y1 // 2


if __name__ == '__main__':
    pedacos() if sys.argv[1] == '--pedacos' else main(sys.argv[1])
