#!/usr/bin/env python3
"""
Contrast de les xifres i els mapes de neu publicats al web amb el producte oficial de Copernicus:
Fractional Snow Cover (FSC) V2, 20 m, del Copernicus Land Monitoring Service (CLMS, HR-WSI).

NO és una validació independent: tots dos productes parteixen de les mateixes imatges Sentinel-2 L1C i de l'NDSI.
Contrasta el processament (correcció atmosfèrica i màscara de núvols MAJA + algorisme LIS, davant de Cloud Score+ i
la nostra regla), no el sensor. L'única referència independent és el gruix de neu de la XEMA (apartat b).

No recalcula res del web ni fa servir Earth Engine: llegeix el que ja hi ha publicat.
  a) xifres: % nevat per zona i franja (dades/serie.json, dades/perfils.json), els dies >= VIST_MIN % visibles
  b) estacions: els mateixos dies i estacions de la validació (dades/validacio/temporada_*.json)
  c) mapa: la capa de neu de 20 m del mapa interactiu (dades/neu/), píxel a píxel

Criteri de neu de Copernicus: FSC > 0, el que recomana el seu manual per tenir un mapa binari (HR-WSI PUM Snow v1.3,
apartat 4.2.1). També es dona amb FSC >= 50 %. La FSC surt de l'NDSI: 1,45 · NDSI − 0,01.

Es pot repetir quan canviï la nostra regla: el que ve de Copernicus es desa a qualitat/copernicus/ i només es baixa
el que falta; les xifres del web es tornen a llegir cada vegada.

Ús:  python qualitat/copernicus/compara.py [--segons N]   (N: temps màxim baixant dades; el que falti, a la propera)
"""
import argparse
import datetime as dt
import glob
import io
import json
import math
import os
import re
import subprocess
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import boto3
import numpy as np
import rasterio
from botocore.config import Config
from PIL import Image
from pyproj import Transformer
from rasterio.enums import Resampling
from rasterio.features import rasterize
from rasterio.io import MemoryFile
from rasterio.transform import from_origin
from rasterio.warp import reproject, transform_geom

os.environ.setdefault('GDAL_DISABLE_READDIR_ON_OPEN', 'EMPTY_DIR')

AQUI = os.path.dirname(os.path.abspath(__file__))
ARREL = os.path.dirname(os.path.dirname(AQUI))
F_FRANGES = os.path.join(AQUI, 'franges.json')        # Copernicus, per dia, zona i franja
F_ESTACIONS = os.path.join(AQUI, 'estacions.json')    # Copernicus, per dia i estació
F_MAPES = os.path.join(AQUI, 'mapes.json')            # resultat píxel a píxel de cada mapa publicat
F_SORTIDA = os.path.join(ARREL, 'dades', 'validacio_copernicus.json')

TESSELES = ('31TCH', '31TDH', '31TCG', '31TDG')       # cobreixen les set zones i totes les estacions
CRS, RES = 'EPSG:32631', 20
VIST_MIN = 98          # % mínim visible al web: les dues màscares de núvols són diferents i aquí no s'han de barrejar
CLAR_MIN = 0.8         # part mínima d'una cel·la zona × franja que Copernicus ha de veure per comparar-la
COBERT_MIN = 0.9       # part mínima de l'àrea que han de sumar aquestes cel·les perquè el dia compti
COTA_MIN, N_FRANGES, PAS = 1000, 22, 100
TOTAL = "Tota l'àrea"
# El client oficial (Agència Europea de Medi Ambient) publica l'adreça i la clau de lectura, comuna a tothom.
# Es llegeixen d'allà cada vegada: no es copien al nostre codi i, si canvien, continua funcionant.
CLIENT = 'https://raw.githubusercontent.com/eea/clms-hrwsi-api-client-python/main/s3_hrwsi_downloader.py'
BUCKET = 'HRWSI'


def llegeix(f, defecte=None):
    if defecte is not None and not os.path.exists(f):
        return defecte
    with open(f, encoding='utf-8') as h:
        return json.load(h)


def desa(f, d):
    with open(f + '.tmp', 'w', encoding='utf-8') as h:
        json.dump(d, h, ensure_ascii=False, separators=(',', ':'), sort_keys=False)
    os.replace(f + '.tmp', f)


# ---------------------------------------------------------------- Copernicus
class Copernicus:
    def __init__(self):
        with urllib.request.urlopen(CLIENT, timeout=60) as r:
            codi = r.read().decode('utf-8')

        def valor(nom):
            m = re.search(nom + r'\s*=\s*["\'](.+?)["\']', codi)
            if not m:
                raise SystemExit('El client oficial de HR-WSI ha canviat: no hi trobo %s' % nom)
            return m.group(1)
        self.s3 = boto3.client('s3', endpoint_url=valor('ENDPOINT_URL').lower(), region_name='us-east-1',
                               aws_access_key_id=valor('ACCESS_KEY'), aws_secret_access_key=valor('SECRET_KEY'),
                               verify=os.environ.get('REQUESTS_CA_BUNDLE') or None,
                               config=Config(max_pool_connections=32, retries={'max_attempts': 5}))

    def productes(self, tessela, data):
        """Carpetes FSC V2 d'una tessel·la i un dia."""
        p = 'FSC/%s/%s/' % (tessela, data.replace('-', '/'))
        r = self.s3.list_objects_v2(Bucket=BUCKET, Prefix=p, Delimiter='/')
        return sorted(x['Prefix'] for x in r.get('CommonPrefixes', []) if x['Prefix'].rstrip('/').endswith('_V200'))

    def capa(self, producte, capa):
        nom = producte.rstrip('/').split('/')[-1]
        return self.s3.get_object(Bucket=BUCKET, Key='%s%s_%s.tif' % (producte, nom, capa))['Body'].read()


# ---------------------------------------------------------------- graella comuna de 20 m
class Graella:
    def __init__(self):
        z = llegeix(os.path.join(ARREL, 'dades', 'zones.geojson'))
        self.noms = [f['properties']['nom'] for f in z['features']]
        geoms = [transform_geom('EPSG:4326', CRS, f['geometry']) for f in z['features']]
        xy = np.array([p for g in geoms for p in _punts(g['coordinates'])])
        self.x0 = math.floor(xy[:, 0].min() / RES) * RES
        self.y1 = math.ceil(xy[:, 1].max() / RES) * RES
        self.w = math.ceil((xy[:, 0].max() - self.x0) / RES)
        self.h = math.ceil((self.y1 - xy[:, 1].min()) / RES)
        self.t = from_origin(self.x0, self.y1, RES, RES)
        self.zona = rasterize(((g, i) for i, g in enumerate(geoms, 1)), out_shape=(self.h, self.w),
                              transform=self.t, dtype='uint8')
        dem = np.zeros((self.h, self.w), 'float32')
        for e in ('000', '001', '002'):
            n = 'Copernicus_DSM_COG_10_N42_00_E%s_00_DEM' % e
            d = self.porta('https://copernicus-dem-30m.s3.amazonaws.com/%s/%s.tif' % (n, n), Resampling.bilinear, 'float32')
            dem = np.where(d > 0, d, dem)
        franja = np.ceil((dem - COTA_MIN) / PAS).astype('int32') - 1
        self.dins = (self.zona > 0) & (franja >= 0) & (franja < N_FRANGES)
        # cel·la = (zona - 1) * 22 + franja; fora de l'àmbit, -1
        self.cella = np.where(self.dins, (self.zona.astype('int32') - 1) * N_FRANGES + franja, -1)
        self.bosc = self.porta('https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/'
                               'ESA_WorldCover_10m_2021_v200_N42E000_Map.tif', Resampling.mode, 'uint8') == 10
        self.franja = franja
        self.n = np.bincount(self.cella[self.dins], minlength=7 * N_FRANGES)

    def porta(self, url, remostreig, dtype):
        out = np.zeros((self.h, self.w), dtype)
        with rasterio.open('/vsicurl/' + url) as s:
            reproject(rasterio.band(s, 1), out, dst_transform=self.t, dst_crs=CRS, resampling=remostreig)
        return out

    def fsc(self, cop, data):
        """Mosaic FSCTOC del dia (0-100; 205 núvol, 210 aigua, 255 sense dada)."""
        out = np.full((self.h, self.w), 255, 'uint8')
        prods = [p for t in TESSELES for p in cop.productes(t, data)]
        with ThreadPoolExecutor(4) as ex:
            fitxers = list(ex.map(lambda p: cop.capa(p, 'FSCTOC'), prods))
        for cos in fitxers:
            with MemoryFile(cos) as m, m.open() as s:
                l, b, r, t = s.bounds
                L, R = max(l, self.x0), min(r, self.x0 + self.w * RES)
                B, T = max(b, self.y1 - self.h * RES), min(t, self.y1)
                if L >= R or B >= T:
                    continue
                a = s.read(1, window=rasterio.windows.from_bounds(L, B, R, T, s.transform).round_offsets().round_lengths())
                r0, c0 = round((self.y1 - T) / RES), round((L - self.x0) / RES)
                d = out[r0:r0 + a.shape[0], c0:c0 + a.shape[1]]
                # On se solapen dues tessel·les val la primera observació clara
                m_ = (a <= 100) & (d > 100) | (d == 255)
                d[m_] = a[m_]
        return out, [p.rstrip('/').split('/')[-1] for p in prods]


def _punts(c):
    if isinstance(c[0], (int, float)):
        yield c[:2]
    else:
        for x in c:
            yield from _punts(x)


# ---------------------------------------------------------------- baixada (només el que falta)
def dies_clars():
    s = llegeix(os.path.join(ARREL, 'dades', 'serie.json'))
    return [d for d in s['dies'] if d['visible'] >= VIST_MIN]


def baixa_franges(cop, g, limit):
    desat = llegeix(F_FRANGES, {'dies': {}})
    falten = [d['data'] for d in dies_clars() if d['data'] not in desat['dies']]
    print('Franges: %d dies desats, %d per baixar' % (len(desat['dies']), len(falten)), flush=True)
    c = g.cella[g.dins]
    n = 7 * N_FRANGES
    for i, data in enumerate(falten):
        if time.time() > limit:
            print('  temps esgotat: en falten %d' % (len(falten) - i))
            break
        fsc, prods = g.fsc(cop, data)
        f = fsc[g.dins]
        clar = f <= 100
        desat['dies'][data] = {
            'productes': len(prods),
            'clar': np.bincount(c[clar], minlength=n).tolist(),
            'neu': np.bincount(c[clar & (f > 0)], minlength=n).tolist(),
            'neu50': np.bincount(c[clar & (f >= 50)], minlength=n).tolist(),
            'suma': [round(x / 100, 1) for x in np.bincount(c[clar], weights=f[clar], minlength=n).tolist()]}
        if i % 10 == 9:
            desa(F_FRANGES, desat)
    desat['total'] = g.n.tolist()
    desat['dies'] = dict(sorted(desat['dies'].items()))
    desa(F_FRANGES, desat)
    return desat


def parelles():
    """Parelles Sentinel-2 / XEMA ja publicades que el web veu clares: (codi, data, gruix, neu, bosc)."""
    est, par = {}, []
    for f in sorted(glob.glob(os.path.join(ARREL, 'dades', 'validacio', 'temporada_*.json'))):
        t = llegeix(f)
        est.update(t['estacions'])
        i = {k: j for j, k in enumerate(t['camps_s2'])}
        par += [(r[i['codi']], r[i['data']], r[i['gruix_cm']], r[i['neu']], r[i['bosc']]) for r in t['s2'] if r[i['clar']]]
    return est, par


def baixa_estacions(cop, limit):
    est, par = parelles()
    desat = llegeix(F_ESTACIONS, {'camps': ['fsctoc', 'fscog'], 'valors': {}})
    v = desat['valors']
    a_utm = Transformer.from_crs('EPSG:4326', CRS, always_xy=True)
    xy = {k: a_utm.transform(e['lon'], e['lat']) for k, e in est.items()}
    # Cada estació, a la primera tessel·la que la conté (vèrtex nord-oest; fan 109,8 km de costat)
    vertex = {'31TCH': (300000, 4800000), '31TDH': (399960, 4800000), '31TCG': (300000, 4700040), '31TDG': (399960, 4700040)}
    tes = {k: next(t for t in TESSELES if vertex[t][0] <= x < vertex[t][0] + 109800 and vertex[t][1] - 109800 < y <= vertex[t][1])
           for k, (x, y) in xy.items()}
    feina = {}
    for k, data, *_ in par:
        if data + '|' + k not in v:
            feina.setdefault((data, tes[k]), set()).add(k)
    print('Estacions: %d valors desats, %d imatges per baixar' % (len(v), len(feina)), flush=True)

    def una(item):
        (data, t), codis = item
        if time.time() > limit:
            return None
        r = {data + '|' + k: None for k in codis}        # None: Copernicus no té producte clar aquell dia
        for p in cop.productes(t, data):
            vals = {}
            for capa in ('FSCTOC', 'FSCOG'):
                with MemoryFile(cop.capa(p, capa)) as m, m.open() as s:
                    for k in codis:
                        vals.setdefault(k, []).append(int(next(s.sample([xy[k]]))[0]))
            for k, x in vals.items():
                a = r[data + '|' + k]
                if a is None or (a[0] > 100 >= x[0]):
                    r[data + '|' + k] = x
        return r
    with ThreadPoolExecutor(8) as ex:
        for i, r in enumerate(ex.map(una, sorted(feina.items()))):
            if r:
                v.update(r)
            if i % 100 == 99:
                desa(F_ESTACIONS, dict(desat, valors=dict(v)))
    desat['valors'] = dict(sorted(v.items()))
    desa(F_ESTACIONS, desat)
    falten = sum(1 for k, data, *_ in par if data + '|' + k not in desat['valors'])
    print('  en falten %d' % falten)
    return desat


# ---------------------------------------------------------------- mapa publicat, píxel a píxel
def publicat(ruta, commit=None):
    """Contingut d'un fitxer del repositori, d'ara o d'un commit antic (els mapes vells només són a l'historial)."""
    if commit:
        return subprocess.run(['git', '-C', ARREL, 'show', '%s:%s' % (commit, ruta)], check=True, capture_output=True).stdout
    with open(os.path.join(ARREL, ruta), 'rb') as h:
        return h.read()


def mapa_publicat(g, commit=None):
    """(data, versió de la regla, classes a la graella de 20 m): 1 neu, 0 sense neu, 2 clapes, 3 sense veure, 255 fora."""
    m = json.loads(publicat('dades/actual.json', commit))['mapa']
    out = np.full((g.h, g.w), 255, 'uint8')
    colors = {(29, 78, 216): 1, (147, 197, 253): 2, (250, 204, 21): 3}
    rad = math.pi / 180 * 6378137

    def my(lat):
        return math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)) * 6378137
    for p in m['capes']['neu_parts']:
        (s_, w_), (n_, e_) = p['limits']
        im = np.array(Image.open(io.BytesIO(publicat(p['fitxer'], commit))).convert('RGBA'))
        cl = np.zeros(im.shape[:2], 'uint8')
        for rgb, k in colors.items():
            cl[(np.abs(im[..., :3].astype(int) - rgb).max(-1) <= 3) & (im[..., 3] > 0)] = k
        if ((im[..., 3] > 0) & (cl == 0)).any():
            raise SystemExit('Color desconegut a %s: %s' % (p['fitxer'], np.unique(im[(im[..., 3] > 0) & (cl == 0)], axis=0)[:5]))
        tr = rasterio.transform.from_bounds(w_ * rad, my(s_), e_ * rad, my(n_), im.shape[1], im.shape[0])
        tros = np.full_like(out, 255)
        reproject(cl, tros, src_transform=tr, src_crs='EPSG:3857', dst_transform=g.t, dst_crs=CRS,
                  src_nodata=None, dst_nodata=255, init_dest_nodata=True, resampling=Resampling.nearest)
        out[tros != 255] = tros[tros != 255]
    return m['data'], m.get('mm'), out


def compara_mapa(cop, g, commit=None):
    data, regla, nostre = mapa_publicat(g, commit)
    desat = llegeix(F_MAPES, {'mapes': {}})
    fsc, prods = g.fsc(cop, data)
    if not prods:
        print('Mapa %s: Copernicus encara no té el producte' % data)
        return desat
    ok = g.dins & (fsc <= 100) & (nostre <= 2)

    def matriu(m, llindar):
        a, b = nostre[m] == 1, fsc[m] >= llindar
        return [int((a & b).sum()), int((a & ~b).sum()), int((~a & b).sum()), int((~a & ~b).sum())]
    desat['mapes'][data] = {
        'regla': regla, 'comparable': round(float(ok.sum() / g.dins.sum()), 4),
        'camps': ['tots dos neu', 'només el web', 'només Copernicus', 'cap'],
        'tot': {'fsc0': matriu(ok, 1), 'fsc50': matriu(ok, 50)},
        'bosc': {'fsc0': matriu(ok & g.bosc, 1), 'fsc50': matriu(ok & g.bosc, 50)},
        'obert': {'fsc0': matriu(ok & ~g.bosc, 1), 'fsc50': matriu(ok & ~g.bosc, 50)},
        'nomes_cop_clapes': int((ok & (nostre == 2) & (fsc > 0)).sum()),
        'nomes_cop_fsc': np.histogram(fsc[ok & (nostre != 1) & (fsc > 0)], [1, 25, 50, 75, 101])[0].tolist()}
    desat['mapes'] = dict(sorted(desat['mapes'].items()))
    desa(F_MAPES, desat)
    return desat


# ---------------------------------------------------------------- mètriques
def metriques(vp, fp, fn, vn):
    n = vp + fp + fn + vn
    if not n:
        return None
    oa = (vp + vn) / n
    pe = ((vp + fp) * (vp + fn) + (fn + vn) * (fp + vn)) / n ** 2
    r = {'n': n, 'vp': vp, 'fp': fp, 'fn': fn, 'vn': vn, 'exactitud': oa, 'kappa': (oa - pe) / (1 - pe) if pe < 1 else None,
         'pod': vp / (vp + fn) if vp + fn else None, 'far': fp / (vp + fp) if vp + fp else None}
    return {k: round(x, 4) if isinstance(x, float) else x for k, x in r.items()}


def met_xifres(fr):
    """a) % nevat del web i de Copernicus, sobre exactament les mateixes cel·les zona × franja."""
    per = llegeix(os.path.join(ARREL, 'dades', 'perfils.json'))
    noms = [z for z in per['dies'][max(per['dies'])] if z != TOTAL]
    zg = [f['properties']['nom'] for f in llegeix(os.path.join(ARREL, 'dades', 'zones.geojson'))['features']]
    tot = np.array(fr['total'], float).reshape(7, N_FRANGES)
    files, exclosos = [], []
    sw, sc, s50, sa = (np.zeros(N_FRANGES) for _ in range(4))
    zones = {z: [] for z in noms}
    for d in dies_clars():
        data = d['data']
        c = fr['dies'].get(data)
        p = per['dies'].get(data)
        if not c or not p:
            exclosos.append([data, 'sense producte' if not c else 'sense perfil'])
            continue
        clar, neu, neu50, suma = (np.array(c[k], float).reshape(7, N_FRANGES) for k in ('clar', 'neu', 'neu50', 'suma'))
        web = np.array([[np.nan if x is None else x for x in (p.get(z) or [[None] * N_FRANGES])[0]] for z in zg], float)
        ok = (clar >= CLAR_MIN * tot) & (tot > 0) & ~np.isnan(web)
        if tot[ok].sum() < COBERT_MIN * tot.sum():
            exclosos.append([data, 'Copernicus no veu prou terreny'])
            continue
        q = np.divide(1, clar, out=np.zeros_like(clar), where=clar > 0)
        km2 = tot * RES * RES / 1e6
        W, C, C5, F = web / 100 * km2, neu * q * km2, neu50 * q * km2, suma * q * km2
        A = km2[ok].sum()
        files.append([data] + [round(float(x[ok].sum()), 1) for x in (W, C, C5, F)] + [round(float(A), 1)])
        for acc, x in ((sw, W), (sc, C), (s50, C5), (sa, km2)):
            acc += np.where(ok, x, 0).sum(0)
        for j, z in enumerate(zg):
            if km2[j][ok[j]].sum() >= COBERT_MIN * km2[j].sum():
                a = km2[j][ok[j]].sum()
                zones[z].append((100 * W[j][ok[j]].sum() / a, 100 * C[j][ok[j]].sum() / a, 100 * C5[j][ok[j]].sum() / a))
    M = np.array([f[1:] for f in files])
    pct = 100 * M[:, :4] / M[:, 4:5]

    def resum(a, b):
        dif = a - b
        return {'biaix_pp': round(float(dif.mean()), 2), 'mae_pp': round(float(np.abs(dif).mean()), 2),
                'max_pp': round(float(np.abs(dif).max()), 1), 'r': round(float(np.corrcoef(a, b)[0, 1]), 3)}
    return {
        'n_dies': len(files), 'primer': files[0][0], 'ultim': files[-1][0], 'exclosos': exclosos,
        'camps': ['data', 'web_km2', 'cop_km2', 'cop50_km2', 'cop_fraccio_km2', 'area_km2'], 'dies': files,
        'camps_franges': ['cota_min', 'web_pct', 'cop_pct', 'cop50_pct', 'km2'],
        'mitjana_pct': dict(zip(('web', 'cop', 'cop50', 'cop_fraccio'), [round(float(x), 1) for x in pct.mean(0)])),
        'suma_relativa': {'cop': round(float(M[:, 0].sum() / M[:, 1].sum()), 3), 'cop50': round(float(M[:, 0].sum() / M[:, 2].sum()), 3)},
        'fsc0': resum(pct[:, 0], pct[:, 1]), 'fsc50': resum(pct[:, 0], pct[:, 2]),
        'franges': [[COTA_MIN + PAS * i, round(100 * sw[i] / sa[i], 1), round(100 * sc[i] / sa[i], 1), round(100 * s50[i] / sa[i], 1),
                     round(float(sa[i]) / len(files), 1)]
                    for i in range(N_FRANGES) if sa[i] > 0],
        'zones': {z: dict(n=len(v), web=round(float(np.mean([x[0] for x in v])), 1), cop=round(float(np.mean([x[1] for x in v])), 1),
                          cop50=round(float(np.mean([x[2] for x in v])), 1)) for z, v in zones.items() if v}}


def met_estacions(es, llindar_cm):
    """b) els dos productes contra el gruix de la XEMA, només els dies i estacions que tots dos veuen clars."""
    est, par = parelles()
    v, files = es['valors'], []
    sense = nuvol = 0
    for k, data, gruix, neu, bosc in par:
        x = v.get(data + '|' + k)
        if x is None:
            sense += 1
        elif x[0] > 100:
            nuvol += 1
        else:
            files.append((k, data, gruix >= llindar_cm, neu == 1, x[0] > 0, x[0] >= 50))

    def m(col, sel=None):
        f = [r for r in files if sel is None or r[0] in sel]
        return metriques(sum(r[2] and r[col] for r in f), sum((not r[2]) and r[col] for r in f),
                         sum(r[2] and not r[col] for r in f), sum((not r[2]) and not r[col] for r in f))
    web_be = sum((r[3] == r[2]) and (r[4] != r[2]) for r in files)
    cop_be = sum((r[3] != r[2]) and (r[4] == r[2]) for r in files)
    # Interval de la diferència d'exactitud remostrejant estacions senceres: els dies d'una estació no són independents
    codis = sorted({r[0] for r in files})
    per = np.array([[sum(r[3] == r[2] for r in files if r[0] == k), sum(r[4] == r[2] for r in files if r[0] == k),
                     sum(1 for r in files if r[0] == k)] for k in codis])
    rng = np.random.default_rng(20261222)
    b = per[rng.integers(0, len(codis), (10000, len(codis)))].sum(1)
    dif = 100 * (b[:, 0] - b[:, 1]) / b[:, 2]
    return {'n': len(files), 'n_estacions': len(codis), 'cop_sense_producte': sense, 'cop_nuvol': nuvol,
            'web': m(3), 'cop': m(4), 'cop50': m(5),
            'acord': metriques(sum(r[3] and r[4] for r in files), sum(r[3] and not r[4] for r in files),
                               sum(r[4] and not r[3] for r in files), sum(not r[3] and not r[4] for r in files)),
            # Les regles d'ombra i de bosc del web es van ajustar en part amb Cadí Nord (Z9): el resultat sense aquesta estació
            'sense_cadi_nord': {'web': m(3, set(codis) - {'Z9'}), 'cop': m(4, set(codis) - {'Z9'})},
            'desacords': {'encerta_web': web_be, 'encerta_cop': cop_be},
            'dif_exactitud_pp_ic95': [round(float(x), 1) for x in np.percentile(dif, [2.5, 97.5])],
            'estacions': [{'codi': k, 'nom': est[k]['nom'], 'alt': est[k]['alt'], 'web': m(3, {k}), 'cop': m(4, {k})} for k in codis]}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--segons', type=int, default=3000)
    ap.add_argument('--part', choices=('franges', 'estacions', 'mapa'), help='baixa només una part')
    ap.add_argument('--commit', help='amb --part mapa: compara el mapa publicat en aquest commit')
    a = ap.parse_args()
    limit = time.time() + a.segons
    cop = Copernicus()
    if a.part != 'estacions':
        g = Graella()
        if a.part != 'mapa':
            baixa_franges(cop, g, limit)
        if a.part != 'franges':
            compara_mapa(cop, g, a.commit)
    if a.part in (None, 'estacions'):
        baixa_estacions(cop, limit)
    if a.part:
        return
    val = llegeix(os.path.join(ARREL, 'dades', 'validacio.json'))
    par = llegeix(os.path.join(ARREL, 'dades', 'serie.json'))['parametres']
    mapes = llegeix(F_MAPES)['mapes']
    for m in mapes.values():
        for t in ('tot', 'bosc', 'obert'):
            m[t] = {k: metriques(*x) for k, x in m[t].items()}
    desa(F_SORTIDA, {
        'versio': 1, 'generat': dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'),
        'producte': 'CLMS HR-WSI Fractional Snow Cover V2 (FSCTOC, 20 m)',
        'regla_web': {k: par[k] for k in ('ndsi', 'ndsiBosc')},
        'criteris': {'vist_min_pct': VIST_MIN, 'clar_min': CLAR_MIN, 'cobert_min': COBERT_MIN},
        'xifres': met_xifres(llegeix(F_FRANGES)),
        'estacions': met_estacions(llegeix(F_ESTACIONS), val['parametres']['llindar_cm']),
        'mapes': mapes})
    print('Desat', F_SORTIDA)


if __name__ == '__main__':
    main()
