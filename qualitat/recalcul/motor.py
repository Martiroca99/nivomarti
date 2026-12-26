"""Superfície nevada d'un dia de Sentinel-2 sense Google Earth Engine.

Aplica la mateixa regla de neu que scripts/actualitza_neu.py (els llindars es llegeixen d'allà, no es copien), però amb un
altre programa, una altra màscara de núvols i un altre model del terreny. Les imatges surten d'arxius públics:

  l2a  reflectància a la superfície (Element 84 / AWS). És la via independent: ni tan sols parteix de la mateixa imatge.
  l1c  reflectància a dalt de l'atmosfera (arxiu públic de Google Cloud, sense Earth Engine). És la que fa servir el web i,
       per tant, la que serveix de reserva.

Cloud Score+ només existeix dins d'Earth Engine: aquí els núvols són els de la classificació SCL del producte L2A.
"""
import concurrent.futures as cf
import json
import os
import re
import sys
import tempfile
import time
import types
import urllib.parse
import urllib.request

import numpy as np
import rasterio
import rasterio.warp
from rasterio.features import rasterize
from rasterio.transform import from_origin
from rasterio.warp import Resampling, reproject, transform_geom

ARREL = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ARREL, 'scripts'))
# Només se'n fan servir els llindars i l'anàlisi per franges. Un mòdul `ee` buit garanteix que res d'aquí es connecti a Earth Engine
sys.modules['ee'] = types.ModuleType('ee')
import actualitza_neu as web  # noqa: E402

CRS, RES = 'EPSG:32631', 20
F_ZONES = os.path.join(ARREL, 'dades', 'zones.geojson')     # scripts/neu_regio.py hi posa les d'una altra regió
MARGE = 4000                # m que la graella s'estén al voltant de les zones
FUS = '31'                                          # fus UTM de les tessel·les; CRS ha de ser el mateix
TESSELES = ('CH', 'DH', 'CG', 'DG')                 # tessel·les 31T que cobreixen totes les zones
ORBITES = None              # òrbites relatives que es fan servir ('R051', …); None: totes
AWS = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/'
GCS = 'https://storage.googleapis.com/gcp-public-data-sentinel-2/'
GCS_LLISTA = 'https://storage.googleapis.com/storage/v1/b/gcp-public-data-sentinel-2/o?'
SCL_NUVOL = (8, 9, 10)                              # núvol probable, núvol segur i cirrus
NUVOL_VERD = 0.18                                   # reflectància de B03: per sota, el terreny es veu encara que l'SCL hi digui núvol
BOSC_CLAR = 0.25                                    # vermell (B04) del bosc dens: per sobre, el que es veu és un núvol de glaç
BOSC_DENS = 2                                       # bosc dens: tot de bosc fins a 2 píxels al voltant (100 x 100 m)
MIN_BOSC_VIST = 0.45                                # part del bosc dens que s'ha de veure per jutjar-ho: amb menys, només en queda el tros amb vel
SCL_OMBRA = 3
SATELLIT_SENSE_L1C = False   # True: si d'un satèl·lit no n'hi ha l'L1C (Sentinel-2C, tardor del 2024), es calcula amb els altres
DEM = 'https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_{0}_00_{1}_00_DEM/Copernicus_DSM_COG_10_{0}_00_{1}_00_DEM.tif'
WORLDCOVER = 'https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N42{0}_Map.tif'
AIGUA = 'https://storage.googleapis.com/global-surface-water/downloads2021/occurrence/occurrence_{0}_50Nv1_4_2021.tif'

os.environ.setdefault('GDAL_DISABLE_READDIR_ON_OPEN', 'EMPTY_DIR')
os.environ.setdefault('GDAL_HTTP_MAX_RETRY', '5')
os.environ.setdefault('GDAL_HTTP_RETRY_DELAY', '3')


class SenseImatge(Exception):
    """No hi ha la imatge (sencera) a l'arxiu públic."""


def baixa(url, intents=4):
    for i in range(intents):
        try:
            with urllib.request.urlopen(url, timeout=180) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code in (403, 404) or i == intents - 1:
                raise
        except OSError:
            if i == intents - 1:
                raise
        time.sleep(5 * 2 ** i)


# ---------------------------------------------------------------- graella i capes que no canvien
def graella():
    z = json.load(open(F_ZONES, encoding='utf-8'))
    geoms = [transform_geom('EPSG:4326', CRS, f['geometry']) for f in z['features']]
    xs, ys = [], []

    def recorre(c):
        if isinstance(c[0], (int, float)):
            xs.append(c[0]); ys.append(c[1])
        else:
            for x in c:
                recorre(x)
    for g in geoms:
        recorre(g['coordinates'])
    # Alineada amb els píxels de 20 m de Sentinel-2. El marge és per als mapes, que ensenyen també el voltant de l'àrea
    x0, y1 = np.floor(min(xs) / RES) * RES - MARGE, np.ceil(max(ys) / RES) * RES + MARGE
    forma = int(np.ceil((y1 - min(ys) + MARGE) / RES)), int(np.ceil((max(xs) + MARGE - x0) / RES))
    return geoms, [f['properties']['nom'] for f in z['features']], from_origin(x0, y1, RES, RES), forma


def capa(url, T, forma, metode, dtype):
    out = np.zeros(forma, dtype)
    with rasterio.open('/vsicurl/' + url) as s:
        reproject(rasterio.band(s, 1), out, dst_transform=T, dst_crs=CRS, resampling=metode)
    return out


def capes_fixes(cau=None):
    """Zona, altitud, orientació, bosc i aigua de cada píxel. Amb `cau`, es desen per no tornar-les a baixar."""
    geoms, noms, T, forma = graella()
    fitxer = cau and os.path.join(cau, 'capes_%d_%d.npz' % forma)
    if fitxer and os.path.exists(fitxer):
        c = dict(np.load(fitxer))
    else:
        zona = rasterize([(g, i) for i, g in enumerate(geoms, 1)], out_shape=forma, transform=T, dtype='uint8')
        dem = np.zeros(forma, 'float32')
        w, s, e, n = rasterio.warp.transform_bounds(CRS, 'EPSG:4326', *rasterio.transform.array_bounds(*forma, T))
        for p in range(int(np.floor(s)), int(np.floor(n)) + 1):
            for g in range(int(np.floor(w)), int(np.floor(e)) + 1):
                d = capa(DEM.format('N%02d' % p, '%s%03d' % ('W' if g < 0 else 'E', abs(g))), T, forma, Resampling.bilinear, 'float32')
                dem = np.where(d > 0, d, dem)
        gy, gx = np.gradient(dem, RES)
        pendent = np.degrees(np.arctan(np.hypot(gx, gy)))
        aspecte = np.degrees(np.arctan2(-gx, gy)) % 360          # cap on mira el vessant, des del nord
        orient = (((aspecte + 45) % 360) // 90 + 1).astype('uint8')
        orient[pendent < web.PENDENT_PLA] = 0
        c = {'zona': zona, 'dem': dem, 'orient': orient,
             'bosc': np.zeros(forma, bool), 'aigua': np.zeros(forma, bool)}
        for bosc, aigua in ([('W003', '10W')] if w < 0 else []) + ([('E000', '0E')] if e > 0 else []):     # fulls a banda i banda de Greenwich
            c['bosc'] |= capa(WORLDCOVER.format(bosc), T, forma, Resampling.mode, 'uint8') == 10
            oc = capa(AIGUA.format(aigua), T, forma, Resampling.nearest, 'uint8')
            c['aigua'] |= (oc > 50) & (oc <= 100)
        if fitxer:
            os.makedirs(cau, exist_ok=True)
            np.savez(fitxer, **c)
    c['rang'] = (c['dem'] > web.COTA_MIN) & (c['dem'] <= web.COTA_MAX) & (c['zona'] > 0)
    c['franja'] = np.clip(np.ceil((c['dem'] - web.COTA_MIN) / web.PAS).astype('int16') - 1, 0, web.N_FRANGES - 1)
    c.update(noms=noms, T=T, forma=forma)
    return c


# ---------------------------------------------------------------- imatges
def escenes_l2a(data, tessela, fus=None):
    a, m, d = data.split('-')
    fus = fus or FUS
    prefix = 'sentinel-s2-l2a-cogs/%s/T/%s/%s/%d/' % (fus, tessela, a, int(m))
    xml = baixa(AWS + '?list-type=2&delimiter=/&prefix=' + urllib.parse.quote(prefix)).decode()
    ids = sorted(set(re.findall(r'/(S2[A-Z]_%sT%s_%s%s%s_\d+_L2A)/' % (fus, tessela, a, m, d), xml)))
    return [(i[2], AWS + prefix + i + '/') for i in ids]


def ordena_passades(urls):
    """Satèl·lits per ordre de pas. L'hora només es demana si aquell dia n'hi ha més d'un."""
    if len(urls) < 2:
        return list(urls)
    hora = {k: json.loads(baixa(u + u.split('/')[-2] + '.json'))['properties']['datetime'] for k, u in urls.items()}
    return sorted(urls, key=hora.get)


def llista_gcs(**p):
    r = json.loads(baixa(GCS_LLISTA + urllib.parse.urlencode(p)))
    return r.get('prefixes', []), [i['name'] for i in r.get('items', [])]


def primera_versio(carpetes):
    """De les carpetes SAFE d'una tessel·la i un dia, les de la primera versió de cada passada: és la que té Earth Engine.
    N'hi pot haver més d'una de la mateixa passada i versió: l'ESA de vegades la reparteix en dos trossos (dues estacions de
    recepció) i cada carpeta només porta una part de la imatge. Per ordre de generació, perquè el resultat sigui sempre igual."""
    out = {}
    for safe in carpetes:
        _, _, passada, versio, _, _, generada = safe.split('/')[-2].split('.')[0].split('_')
        out.setdefault((passada, int(versio[1:])), []).append((generada, safe))
    primera = {p: min(v for q, v in out if q == p) for p, _ in out}
    return [(safe, v) for (p, v), trossos in out.items() if v == primera[p] for _, safe in sorted(trossos)]


def escenes_l1c(data, tessela, fus=None):
    """Satèl·lit, bandes de cada escena i el valor que cal restar als números (1000 des de la versió 04.00).
    Un satèl·lit hi surt més d'una vegada si la seva passada està repartida en trossos: qui ho llegeix els ha d'ajuntar."""
    dia, r, fus = data.replace('-', ''), [], fus or FUS
    for sat in 'ABCD':
        p = 'tiles/%s/T/%s/S2%s_MSIL1C_%sT' % (fus, tessela, sat, dia)
        carpetes = [x for x in llista_gcs(prefix=p, delimiter='/')[0] if not ORBITES or x.split('_')[4] in ORBITES]
        for safe, versio in primera_versio(carpetes):
            for g in llista_gcs(prefix=safe + 'GRANULE/', delimiter='/')[0]:
                noms = llista_gcs(prefix=g + 'IMG_DATA/', fields='items(name)')[1]
                r.append((sat, {n[-7:-4]: GCS + n for n in noms if n.endswith('.jp2')}, 1000 if versio >= 400 else 0))
    return r


def finestra(s, T, forma):
    """Tros d'una tessel·la que cau dins la graella: (files, columnes) d'origen i de destí, a la resolució de la tessel·la."""
    k = int(round(RES / s.transform.a)) if s.transform.a <= RES else 1
    n = s.height // k if s.transform.a <= RES else int(s.height * s.transform.a / RES)
    f0, c0 = int(round((T.f - s.transform.f) / RES)), int(round((s.transform.c - T.c) / RES))
    r0, r1 = max(0, f0), min(forma[0], f0 + n)
    q0, q1 = max(0, c0), min(forma[1], c0 + n)
    return k, (r0 - f0, r1 - f0, q0 - c0, q1 - c0), (r0, r1, q0, q1)


def llegeix_banda(url, T, forma, classes=False):
    """Banda a 20 m: les de 10 m es redueixen amb la mitjana de 2 x 2 píxels, com fa Earth Engine."""
    with tempfile.NamedTemporaryFile(suffix=url[-4:]) as f:
        f.write(baixa(url)); f.flush()
        with rasterio.open(f.name) as s:
            k, o, d = finestra(s, T, forma)
            if o[0] >= o[1] or o[2] >= o[3]:
                return None, d
            if s.transform.a > RES:                 # bandes de 60 m
                a = s.read(1, out_shape=(int(s.height * s.transform.a / RES),) * 2, resampling=Resampling.nearest)
                return a[o[0]:o[1], o[2]:o[3]], d
            w = rasterio.windows.Window(o[2] * k, o[0] * k, (o[3] - o[2]) * k, (o[1] - o[0]) * k)
            a = s.read(1, window=w)
    if k > 1:
        buit = (a == 0).reshape(a.shape[0] // k, k, a.shape[1] // k, k).any((1, 3))
        a = a.reshape(a.shape[0] // k, k, a.shape[1] // k, k).mean((1, 3), dtype='float32')
        a = np.where(buit, 0, np.rint(a)).astype('uint16')
    return a, d


def imatge(data, font, c, extres=(), fils=6):
    """{satèl·lit, per ordre de pas: {'B03', 'B04', 'B08', 'B11': reflectància x 10.000 (0 = sense imatge), 'SCL'}} de tota l'àrea.
    Dos satèl·lits poden passar el mateix dia per òrbites diferents: cada passada es guarda amb els seus núvols."""
    T, forma = c['T'], c['forma']
    bandes = ('B03', 'B04', 'B08', 'B11') + tuple(extres)
    feines, passades = [], {}                   # feines: (satèl·lit, banda, url, valor a restar)
    for t in TESSELES:
        l2a = escenes_l2a(data, t)
        l1c = escenes_l1c(data, t) if font == 'l1c' else []
        if SATELLIT_SENSE_L1C and l1c:
            l2a = [x for x in l2a if x[0] in {y[0] for y in l1c}]
        if not l2a or (font == 'l1c' and {x[0] for x in l1c} != {x[0] for x in l2a}):
            raise SenseImatge('%sT%s del %s: L2A %s, L1C %s' % (FUS, t, data, [x[0] for x in l2a], [x[0] for x in l1c]))
        passades.update(l2a)
        for sat, u in l2a:
            feines.append((sat, 'SCL', u + 'SCL.tif', 0))
            if font == 'l2a':
                feines += [(sat, b, u + b + '.tif', 0) for b in bandes]
        for sat, urls, menys in l1c:
            feines += [(sat, b, urls[b], menys) for b in bandes]
    out = {k: dict({b: np.zeros(forma, 'uint16') for b in bandes}, SCL=np.zeros(forma, 'uint8')) for k in ordena_passades(passades)}
    with cf.ThreadPoolExecutor(fils) as ex:
        fets = ex.map(lambda f: (f, llegeix_banda(f[2], T, forma)), feines)
        for (sat, b, _, menys), (a, (r0, r1, q0, q1)) in fets:
            if a is None:
                continue
            if menys:
                a = np.where(a > 0, np.maximum(a.astype('int32') - menys, 1), 0).astype('uint16')
            dst = out[sat][b][r0:r1, q0:q1]
            m = (dst == 0) & (a > 0)
            dst[m] = a[m]
    return out


# ---------------------------------------------------------------- regla de neu i recompte
def ndsi_de(im):
    v, s = im['B03'].astype('float32'), im['B11'].astype('float32')
    return (v - s) / np.maximum(v + s, 1)


def es_nuvol(im):
    """Núvol: l'SCL ho diu i, a més, el píxel és clar com un núvol. L'SCL dona per núvol valls senceres cobertes només per un vel
    prim, on el terreny es veu bé. Tapar-les en deixava a la vista només els píxels nevats (RESCAT_NEU), que inflaven l'estimació
    (24-XII-2026: a la Catalunya Nord, 2.002 km² en lloc de 1.960). Un núvol de debò és clar; si el píxel és fosc, el que es veu
    és el terreny. Validació: LLEGEIX-ME.md, «El vel prim»."""
    return np.isin(im['SCL'], SCL_NUVOL) & (im['B03'] >= NUVOL_VERD * 1e4)


def visible(im, ndsi, nuvol=None):
    """Píxels amb imatge i sense núvol, o amb aspecte inequívoc de neu (RESCAT_NEU), com al web."""
    if nuvol is None:
        nuvol = es_nuvol(im)
    R = web.RESCAT_NEU
    rescat = (ndsi >= R['ndsi']) & (im['B03'] > R['verd'] * 1e4) & (im['B11'] < R['swir_max'] * 1e4)
    return (im['B03'] > 0) & (im['B11'] > 0) & (~nuvol | rescat)


def es_neu(im, ndsi, c):
    v, r, n, s = (im[b] for b in ('B03', 'B04', 'B08', 'B11'))
    terra = ~c['aigua']
    O, P, B = web.NEU_OMBRA, web.NEU_OMBRA_PROFUNDA, web.NEU_BARREJA
    llindar = np.where(c['bosc'], np.float32(min(web.PAR['ndsiBosc'], web.PAR['ndsi'])), np.float32(web.PAR['ndsi']))
    return (((ndsi >= llindar) & (n > web.LLINDAR_NIR * 1e4))
            | ((ndsi >= B['ndsi']) & (r > B['vermell'] * 1e4))
            | ((ndsi >= O['ndsi']) & (n > O['nir'] * 1e4) & (v > O['verd'] * 1e4) & terra)
            | ((ndsi >= P['ndsi']) & (s <= P['swir_max'] * 1e4) & (v >= P['verd'] * 1e4) & terra))


def grups(neu, vis, c):
    """El mateix recompte que `decodifica(estadistiques(...))` del web: hectàrees per zona, bosc, orientació i franja."""
    m, n_f = c['rang'], web.N_FRANGES
    clau = (((c['zona'][m].astype('int32') * 2 + c['bosc'][m]) * 5 + c['orient'][m]) * n_f + c['franja'][m])
    mida = (len(c['noms']) + 1) * 2 * 5 * n_f
    ha = RES * RES / 1e4
    tot, obs, sn = (np.bincount(clau, None if p is None else p[m], mida) * ha for p in (None, vis, neu & vis))
    return [{'zona': k // (10 * n_f), 'bosc': k // (5 * n_f) % 2, 'orient': k // n_f % 5, 'franja': k % n_f,
             'neu': float(sn[k]), 'obs': float(obs[k]), 'tot': float(tot[k])} for k in np.flatnonzero(tot)]


def bosc_dens(c):
    """Bosc de dins de les zones amb tot de bosc al voltant: ni clarianes ni vores, on la neu del terra es veu des de dalt."""
    b = c['bosc'].copy()
    for eix in (0, 1):
        b &= np.logical_and.reduce([np.roll(c['bosc'], k, eix) for k in range(-BOSC_DENS, BOSC_DENS + 1)])
    return b & c['rang']


def nuvol_de_glac(im, c):
    """(la imatge és d'un núvol de glaç, part del bosc dens més clara del que pot ser un bosc).
    Un núvol gruixut de glaç té el mateix aspecte que la neu en totes les bandes que es fan servir (blanc, i fosc a l'infraroig), i
    l'SCL sovint el dona per neu: el dia sortia amb el 90-100 % del terreny nevat. Però les capçades d'un bosc dens són fosques fins i tot
    just després d'una nevada. Si, on es dona per vist, el bosc és tan clar com la neu, el que es veu és el núvol que té a sobre.
    Validació: LLEGEIX-ME.md, «Els núvols de glaç»."""
    vermell, vist, dens = np.zeros(c['forma'], 'float32'), np.zeros(c['forma'], bool), bosc_dens(c)
    for sat in im:
        v = visible(im[sat], ndsi_de(im[sat]))
        vermell = np.where(v, im[sat]['B04'], vermell)
        vist |= v
    v = vermell[dens & vist] / 1e4
    if not v.size:
        return False, 0.0
    return bool(v.size >= MIN_BOSC_VIST * dens.sum() and np.median(v) > BOSC_CLAR), float((v > BOSC_CLAR).mean())


def calcula(im, c, nuvol=None):
    """(recompte, píxels vistos, píxels amb neu) d'un dia. Si hi ha dues passades, compta l'última que veu el terreny
    sense núvols, com al web."""
    vist, neu = np.zeros(c['forma'], bool), np.zeros(c['forma'], bool)
    for sat in im:
        ndsi = ndsi_de(im[sat])
        v = visible(im[sat], ndsi, nuvol and nuvol[sat])
        neu = np.where(v, es_neu(im[sat], ndsi, c), neu)
        vist |= v
    return grups(neu, vist, c), vist, neu
