#!/usr/bin/env python3
"""Relleu fi del mapa 3D: la malla del terreny de prop i la llum de la neu i de les roques (neu3d-tesseles.js, neu3d.js).

Peces pròpies fetes amb els models oficials de 5 m, cadascun allà on és el bo:
  · Catalunya: ICGC, model d'elevacions del terreny de 5 m, per tessel·les (geoserveis.icgc.cat). CC BY 4.0
  · Aragó, Navarra i Andorra: IGN Espanya, MDT05, per WCS (servicios.idee.es). CC BY 4.0, scne.es
  · França: IGN França, RGE ALTI, per WMS (data.geopf.fr). Licence Ouverte 2.0
On s'acaba un model es passa al següent en uns 85 m. Les altituds, els pendents i les orientacions que es llegeixen al web no en surten:
continuen sent les de dades/relleu (30 m).

Tres coses que es corregeixen, i per què:
  · Les tessel·les de l'ICGC són 6 m massa a l'est respecte de l'ortofoto i dels altres dos models: es llegeixen 6 m més enllà (EST).
  · A la banda francesa, el MDT05 surt de punts molt separats i en uns quants blocs té graons i forats (SOROLL): allà, dins de França, hi va
    primer el RGE ALTI, 175 m endins de la frontera i amb 140 m de transició.
  · Tots tres tenen algun error puntual que en 3D es veu com un pou o una agulla: es tapen els pous tancats de més de 15 m de fondària i fins a
    300 píxels, i les punxes de més de 30 m i fins a 9 píxels (neteja). Els estanys i les agulles de debò no hi entren: són més grans o més baixos.

Fa dades/relleu/fi/{zoom}_{x}_{y}.bin (zoom 13, 7 m per píxel, i zoom 12, 14 m; tessel·les web de 512 píxels) i index.json. Cada fitxer:
  float32  pas, en metres
  int16    32 × 32 altituds de referència (m), una per quadre de 16 × 16 píxels
  WebP     gris de 512 × 512: altitud = referència interpolada (bilineal) + (gris - 128) · pas
Totes les peces de les zones i les regions del web amb més d'un 5 % del terreny a 1.200 m o més. S'executa a mà, un sol cop (una hora, i 3 GB a la
carpeta de feina); el terreny no canvia, no cal refer-ho:
  pip install rasterio pyproj shapely scipy scikit-image pillow numpy ; python3 scripts/relleu_fi.py CARPETA_DE_FEINA
"""
import io
import json
import math
import os
import struct
import subprocess
import sys
import time
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image
from pyproj import Transformer
from rasterio.features import rasterize
from rasterio.transform import from_bounds, from_origin
from rasterio.warp import Resampling, reproject
from scipy.ndimage import binary_dilation, distance_transform_edt, find_objects, gaussian_filter, label, map_coordinates
from shapely.geometry import box, shape
from shapely.ops import transform, unary_union
from shapely.prepared import prep
from skimage.morphology import reconstruction

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SORTIDA = os.path.join(ARREL, 'dades', 'relleu', 'fi')
FEINA = sys.argv[1] if len(sys.argv) > 1 else '/tmp/relleu_fi'
R0 = 20037508.342789244
COTA, PART = 1200, 0.05
T, N = 512, 32
QUALITAT = 60
EST = 6.0   # metres
SOROLL = {(2033, 1504), (2034, 1504), (2035, 1504), (2036, 1504), (2037, 1505), (2038, 1505), (2039, 1505), (2040, 1505), (2040, 1506)}
V8 = np.ones((3, 3))
CAT = 'https://geoserveis.icgc.cat/servei/catalunya/contextmaps-terreny-5m-rgb/wmts/13/{}/{}.png'
ES = ('https://servicios.idee.es/wcs-inspire/mdt?SERVICE=WCS&REQUEST=GetCoverage&VERSION=2.0.1&COVERAGEID=Elevacion25830_5'
      '&SUBSET=x({},{})&SUBSET=y({},{})&FORMAT=application/asc')   # en text porta mil·límetres; en TIFF, metres sencers
FR = ('https://data.geopf.fr/wms-r/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES&STYLES=normal'
      '&CRS=EPSG:3857&BBOX={},{},{},{}&WIDTH=2048&HEIGHT=2048&FORMAT=image/x-bil;bits=32')
DEP = ('https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=ADMINEXPRESS-COG-CARTO.LATEST:departement'
       "&SRSNAME=EPSG:4326&OUTPUTFORMAT=application/json&CQL_FILTER=code_insee%20IN%20('09','11','31','64','65','66')")
AWS = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/10/{}/{}.png'   # només per triar les peces


def limits(z, x, y):
    s = 2 * R0 / 2 ** z
    return -R0 + x * s, R0 - (y + 1) * s, -R0 + (x + 1) * s, R0 - y * s


def baixa(url, absent=()):
    """Els octets, o None si el servidor respon amb un dels codis d'«absent» (allà no hi ha dades)."""
    for k in range(5):
        r = subprocess.run(['curl', '-s', '--compressed', '-m', '120', '-w', '%{http_code}', '-o', '-', url], capture_output=True)
        cos, codi = r.stdout[:-3], r.stdout[-3:].decode('latin1')
        if r.returncode == 0 and codi == '200' and cos:
            return cos
        if codi in absent:
            return None
        time.sleep(2 * 2 ** k)
    raise OSError('no es pot baixar ' + url)


def poligons(nom):
    a_web = Transformer.from_crs(4326, 3857, always_xy=True).transform
    with open(nom, encoding='utf-8') as f:
        return transform(a_web, unary_union([shape(q['geometry']).buffer(0) for q in json.load(f)['features']]))


def tria():
    """Les peces de zoom 13 que calen."""
    zona = unary_union([poligons(os.path.join(ARREL, 'dades', 'zones.geojson')).buffer(200), poligons(os.path.join(ARREL, 'dades', 'regions.geojson'))])
    o, s, e, n = zona.bounds
    m, dins, alt, peces = 2 * R0 / 2 ** 13, prep(zona), {}, []
    for x in range(int((o + R0) // m), int((e + R0) // m) + 1):
        for y in range(int((R0 - n) // m), int((R0 - s) // m) + 1):
            if not dins.intersects(box(*limits(13, x, y))):
                continue
            k = (x >> 3, y >> 3)
            if k not in alt:
                p = np.asarray(Image.open(io.BytesIO(baixa(AWS.format(*k)))).convert('RGB')).astype(float)
                alt[k] = p[..., 0] * 256 + p[..., 1] - 32768
            i, j = (x & 7) * 32, (y & 7) * 32
            if (alt[k][j:j + 32, i:i + 32] >= COTA).mean() > PART:
                peces.append((x, y))
    return peces


# ---------------------------------------------------------------- els tres models, a la quadrícula d'una peça de zoom 12 (1024 × 1024, 7 m); NaN on no n'hi ha

def rajola(x, y):
    f = os.path.join(FEINA, 'icgc', '{}_{}.png'.format(x, y))
    if not os.path.exists(f):
        d = baixa(CAT.format(x, y), ('400', '404', '500'))   # fora de Catalunya el servei no en té, o respon amb un error
        with open(f, 'wb') as h:
            h.write(d or b'')
    if not os.path.getsize(f):
        return np.full((T, T), np.nan, np.float32)
    p = np.asarray(Image.open(f).convert('RGBA')).astype(np.float64)
    h = (p[..., 0] * 65536 + p[..., 1] * 256 + p[..., 2]) / 10 - 10000
    h[(h < -100) | (p[..., 3] < 128)] = np.nan
    return h.astype(np.float32)


def catalunya(a, b):
    m = np.concatenate([np.concatenate([rajola(2 * a + i, 2 * b + j) for i in range(3)], 1) for j in range(2)], 0)
    v = np.isfinite(m)
    if not v[:, :2 * T].any():
        return None
    if not v.all():   # els forats, amb el veí més proper: si no, interpolar n'escamparia el valor cap endins
        k = distance_transform_edt(~v, return_distances=False, return_indices=True)
        m = m[k[0], k[1]]
    d = EST / (2 * R0 / 2 ** 13 / T * math.cos(math.atan(math.sinh(math.pi * (1 - 2 * (b + 0.5) / 2 ** 12)))))
    j, i = np.mgrid[0:2 * T, 0:2 * T].astype(float)
    r = map_coordinates(m, [j, i + d], order=3, mode='nearest')
    r[map_coordinates(v.astype(float), [j, i + d], order=1, mode='nearest') <= 0.999] = np.nan
    return r.astype(np.float32)


def espanya(z, x, y, mida):
    o, s, e, n = limits(z, x, y)
    xs, ys = Transformer.from_crs(3857, 25830, always_xy=True).transform([o, o, e, e, (o + e) / 2, (o + e) / 2], [s, n, s, n, s, n])
    x0, x1 = math.floor((min(xs) - 60) / 5) * 5, math.ceil((max(xs) + 60) / 5) * 5
    y0, y1 = math.floor((min(ys) - 60) / 5) * 5, math.ceil((max(ys) + 60) / 5) * 5
    cos = baixa(ES.format(x0, x1, y0, y1)).split(b'\r\n\r\n', 1)[1].split(b'\r\n--wcs')[0].decode('latin1').split('\n')
    cap, k = {}, 0
    while cos[k].split()[0][0].isalpha():
        cap[cos[k].split()[0].lower()] = float(cos[k].split()[1])
        k += 1
    if abs(cap['cellsize'] - 5) > 0.01:
        raise ValueError('el servei ha canviat el pas: {}'.format(cap))
    m = np.loadtxt(cos[k:k + int(cap['nrows'])], dtype=np.float32)
    m[m <= 0] = np.nan
    d = np.full((mida, mida), np.nan, np.float32)
    reproject(m, d, src_transform=from_origin(x0, y1, 5, 5), src_crs='EPSG:25830', dst_transform=from_bounds(o, s, e, n, mida, mida), dst_crs='EPSG:3857',
              resampling=Resampling.cubic, src_nodata=np.nan, dst_nodata=np.nan)
    return d


def franca(z, x, y):
    f = os.path.join(FEINA, 'rge', '{}_{}.npy'.format(x, y))
    if not os.path.exists(f):
        m = np.frombuffer(baixa(FR.format(*limits(z, x, y))), '<f4').reshape(2048, 2048)
        m = gaussian_filter(m, 0.8).reshape(1024, 2, 1024, 2).mean((1, 3))   # el servei repeteix files: al doble de mida i fent-ne la mitjana, no es noten
        np.save(f, m)
    m = np.load(f)
    return np.where(m < 1, np.nan, m)


def suau(w):
    w = np.clip(w, 0, 1)
    return w * w * (3 - 2 * w)


def endins(v):   # píxels fins on s'acaba el model; la vora de la peça no hi compta
    return distance_transform_edt(np.pad(v, 1, mode='edge'))[1:-1, 1:-1]


def funde(m, a, n=12):
    """m, i on no n'hi ha, a."""
    v = np.isfinite(m)
    if not v.any():
        return a
    w = suau(endins(v) / n)
    return np.where(v, np.where(np.isfinite(a), np.nan_to_num(m) * w + np.nan_to_num(a) * (1 - w), m), a)


# ---------------------------------------------------------------- errors puntuals

def pous(m):
    s = np.full_like(m, m.max())
    s[0], s[-1], s[:, 0], s[:, -1] = m[0], m[-1], m[:, 0], m[:, -1]
    return reconstruction(s, m, method='erosion') - m


def taques(q, h, alt, mida):
    """De les taques de q, les que arriben a «alt» (en h) i no passen de «mida» píxels."""
    k, n = label(q, V8)
    c, mx = np.bincount(k.ravel()), np.zeros(n + 1)
    np.maximum.at(mx, k.ravel(), h.ravel())
    return (k > 0) & (mx[k] > alt) & (c[k] <= mida)


def tapa(m, q):
    """Hi posa la superfície més llisa que lliga amb la vora."""
    k, _ = label(q, V8)
    for i, o in enumerate(find_objects(k), 1):
        a = tuple(slice(max(0, s.start - 2), min(m.shape[0], s.stop + 2)) for s in o)
        w, z = m[a].copy(), k[a] == i
        w[z] = np.median(w[binary_dilation(z, V8) & ~z])
        for _ in range(60 + 4 * max(z.shape)):
            p = np.pad(w, 1, mode='edge')
            w[z] = ((p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:]) / 4)[z]
        m[a] = np.where(z, w, m[a])


def neteja(m):
    m = m.astype(float)
    for _ in range(4):
        d, e = pous(m), m - reconstruction(m - 40, m, method='dilation')
        q = taques(d > 3, d, 15, 300) | taques(e > 8, e, 30, 9)
        if not q.any():
            break
        tapa(m, binary_dilation(q, V8))
    return m


# ---------------------------------------------------------------- blocs i peces

def bloc(p):
    """Una peça de zoom 12 a 7 m per píxel (les quatre de zoom 13 de cop)."""
    f = os.path.join(FEINA, 'blocs', '{}_{}.npy'.format(*p))
    if os.path.exists(f):
        return p
    m = catalunya(*p)
    if m is None:
        m = np.full((2 * T, 2 * T), np.nan, np.float32)
    if np.isnan(m).any():
        m = funde(m, espanya(12, *p, 2 * T))
    if np.isnan(m).any():
        m = funde(m, franca(12, *p))
    if np.isnan(m).any():
        raise ValueError('{}: hi ha terreny sense cap font'.format(p))
    if p in SOROLL:
        dins = rasterize([(poligons(os.path.join(FEINA, 'franca.geojson')), 1)], out_shape=m.shape, transform=from_bounds(*limits(12, *p), 2 * T, 2 * T), fill=0, dtype='u1') > 0
        w = suau((endins(dins) - 25) / 20)
        m = franca(12, *p) * w + m * (1 - w)
    np.save(f, neteja(m).astype(np.float32))
    return p


def interpola(b):
    c = (np.arange(T) + 0.5) / (T // N) - 0.5
    return map_coordinates(b, np.meshgrid(c, c, indexing='ij'), order=1, mode='nearest')


def referencia(h):
    """La mitjana de cada quadre, moguda perquè el terreny en surti tant per dalt com per baix. Als últims vuit píxels de la peça la referència és plana, i a
    les parets el terreny se n'allunyava tant que no hi cabia: es retallava, i entre dues peces hi quedaven graons falsos de fins a 138 m."""
    n = T // N
    b = h.reshape(N, n, N, n).mean((1, 3))
    for _ in range(6):
        r = (h - interpola(b)).reshape(N, n, N, n)
        b = b + 0.3 * (r.max((1, 3)) + r.min((1, 3)))
    return np.round(b).astype('<i2')


def codifica(h, qualitat=QUALITAT):
    b = referencia(h)
    r = h - interpola(b.astype(float))
    pas = max(0.25, float(np.abs(r).max()) / 127)   # hi ha de cabre tot, sense retallar res
    o = io.BytesIO()
    Image.fromarray((np.round(r / pas) + 128).astype(np.uint8)).convert('RGB').save(o, 'WEBP', quality=qualitat, method=6)
    return struct.pack('<f', pas) + b.tobytes() + o.getvalue()


def peces_del_bloc(p, m, tria):
    m, r = m.astype(float), []
    for i, j in ((0, 0), (1, 0), (0, 1), (1, 1)):
        x, y = 2 * p[0] + i, 2 * p[1] + j
        if (x, y) in tria:
            r.append((13, x, y, codifica(m[j * T:(j + 1) * T, i * T:(i + 1) * T])))
    r.append((12, p[0], p[1], codifica(m.reshape(T, 2, T, 2).mean((1, 3)))))
    return r


def desa(a):
    p, tria = a
    fets = peces_del_bloc(p, np.load(os.path.join(FEINA, 'blocs', '{}_{}.npy'.format(*p))), tria)
    for z, x, y, dades in fets:
        with open(os.path.join(SORTIDA, '{}_{}_{}.bin'.format(z, x, y)), 'wb') as f:
            f.write(dades)
    return [(z, x, y, len(d)) for z, x, y, d in fets]


def trams(peces):
    """{fila: [[primera columna, última], …]}"""
    r = {}
    for x, y in sorted(peces, key=lambda q: (q[1], q[0])):
        l = r.setdefault(str(y), [])
        if l and l[-1][1] == x - 1:
            l[-1][1] = x
        else:
            l.append([x, x])
    return r


def main():
    for d in ('icgc', 'rge', 'blocs'):
        os.makedirs(os.path.join(FEINA, d), exist_ok=True)
    os.makedirs(SORTIDA, exist_ok=True)
    f = os.path.join(FEINA, 'franca.geojson')
    if not os.path.exists(f):
        with open(f, 'wb') as h:
            h.write(baixa(DEP))
    peces = tria()
    blocs = sorted({(x >> 1, y >> 1) for x, y in peces})
    print(len(peces), 'peces de zoom 13 i', len(blocs), 'de zoom 12')
    with ProcessPoolExecutor(3) as ex:   # de tres en tres, per no carregar els servidors
        for k, p in enumerate(ex.map(bloc, blocs)):
            print(k + 1, p, flush=True)
    trets = set(peces)
    with ProcessPoolExecutor() as ex:
        fets = [q for l in ex.map(desa, [(p, trets) for p in blocs]) for q in l]
    index = {'font': 'ICGC, model d’elevacions del terreny de 5 m (CC BY 4.0), a Catalunya; IGN Espanya, MDT05 (CC BY 4.0, scne.es), i IGN França, '
                     'RGE ALTI (Licence Ouverte 2.0), a la resta',
             'peces': {z: trams([(x, y) for q, x, y, _ in fets if q == int(z)]) for z in ('12', '13')}}
    with open(os.path.join(SORTIDA, 'index.json'), 'w', encoding='utf-8') as f:
        json.dump(index, f, ensure_ascii=False, separators=(',', ':'))
    print(len(fets), 'peces,', round(sum(q[3] for q in fets) / 1e6, 1), 'MB')


if __name__ == '__main__':
    main()
