"""Vista des del cim: panoràmica de 360° del relleu tal com es veu des de dalt de cada cim de cims/, amb la neu d'avui.

Dues parts:

  python scripts/panorama.py estatic [id ...]
      Una sola vegada (o si canvien els cims): traça els raigs des de cada cim sobre el relleu i desa a dades/panorama/
        ID_terra.webp   el relleu sense neu (fora de les zones nivoclimàtiques, en gris: allà no hi ha dada de neu)
        ID_blanc.webp   el mateix relleu tot nevat (es mostra només on la capa de neu d'avui diu neu)
        ID_k.png        per a cada píxel (a mitja resolució), quin punt del terreny es veu (índex de distància al llarg del raig; 16 bits)
        ID.json         mida, escala, noms dels cims veïns visibles (posició a la imatge) i direcció inicial
      Relleu: Copernicus GLO-30 de dades/relleu (fins on arriba) i, més enllà, AWS Terrain Tiles (z11, ~55 m).
      Necessita xarxa per a les AWS Terrain Tiles (es desen a --cache). Sense Earth Engine.

  python scripts/panorama.py
      Cada dia (actualitza.yml, després de llocs.py): amb la capa de neu de 20 m d'avui (dades/neu, la mateixa de la
      fitxa i de muntanya.html) escriu dades/panorama/ID_m.webp, una màscara de 2 franges (dalt neu, baix núvol) que la
      pàgina aplica amb CSS mask-image damunt les dues imatges fixes. Sense Earth Engine i sense xarxa.

Geometria: rajos des de l'ull (altitud OSM del cim + 1,7 m) cada 360/AMPLE graus, amb curvatura terrestre i refracció
estàndard (k = 0,13). L'eix vertical està exagerat EXAG vegades (s'explica a la pàgina), com totes les panoràmiques
dibuixades, perquè si no el relleu llunyà queda en una ratlla.
"""
import json
import math
import os
import sys
import urllib.request
import concurrent.futures as cf

import numpy as np
from PIL import Image, ImageDraw

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SORTIDA = os.path.join(ARREL, 'dades', 'panorama')
sys.path.insert(0, os.path.join(ARREL, 'scripts'))
import llocs  # noqa: E402

AMPLE, ALT = 4800, 520          # píxels de la imatge final (360° d'amplada)
SS = 2                          # supermostreig per suavitzar les vores
EXAG = 2.0                      # exageració vertical
PX_GRAU = AMPLE / 360.0
SPAN = ALT / (PX_GRAU * EXAG)   # graus reals que cobreix l'alçada
CEL_DALT = 0.12                 # els noms van en una franja de cel a part (estil.css --lv-banda)                 # part de dalt de la imatge reservada al cel (per als noms dels cims)
DMAX = 130000.0                 # m
R_TERRA = 6371000.0
K_REFR = 0.13
ULL = 1.7

# distàncies de mostra al llarg de cada raig (m): fines a prop, proporcionals lluny
def distancies():
    d, out = 35.0, []
    while d < DMAX:
        out.append(d)
        d += max(9.0, 0.0022 * d)
    return np.array(out, dtype=np.float64)


D = distancies()
SENSE = 65535                   # valor de cel a ID_k.png
KFR = 32                        # ID_k.png desa l'índex de mostra amb 1/32 de fracció (k * KFR)


def ruta(*c):
    return os.path.join(ARREL, *c)


# =============================== RELLEU ===============================
class Relleu:
    """GLO-30 de dades/relleu + AWS Terrain Tiles al voltant. alt(lat, lon) i pendents, bilineals i vectorials."""
    Z = 11

    def __init__(self, cache):
        I = json.load(open(ruta('dades', 'relleu', 'index.json'), encoding='utf-8'))
        self.I = I
        P = I['peca']
        A = np.full((I['alt'], I['ample']), np.nan, np.float32)
        for k in I['peces']:
            f, c = map(int, k.split('_'))
            im = np.asarray(Image.open(ruta('dades', 'relleu', 'r_%s.webp' % k)).convert('RGB')).astype(np.float32)
            v = im[..., 0] * 256 + im[..., 1]
            v[v <= 0] = np.nan
            h, w = v.shape
            A[f * P:f * P + h, c * P:c * P + w] = v
        self.g = A
        self.g_gx, self.g_gy = self._grad(A, I['pas_lon'] * 111320 * math.cos(math.radians(42.5)), I['pas_lat'] * 110574)
        # Terrain Tiles
        self.tx0, self.tx1 = self._tx(-0.95), self._tx(3.95)
        self.ty0, self.ty1 = self._ty(43.95), self._ty(41.15)
        nx, ny = self.tx1 - self.tx0 + 1, self.ty1 - self.ty0 + 1
        T = np.zeros((ny * 256, nx * 256), np.float32)
        os.makedirs(cache, exist_ok=True)

        def baixa(xy):
            x, y = xy
            f = os.path.join(cache, '%d_%d.png' % (x, y))
            if not (os.path.exists(f) and os.path.getsize(f) > 100):
                urllib.request.urlretrieve('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/%d/%d/%d.png' % (self.Z, x, y), f)
            return xy, f
        with cf.ThreadPoolExecutor(12) as ex:
            for (x, y), f in ex.map(baixa, [(x, y) for x in range(self.tx0, self.tx1 + 1) for y in range(self.ty0, self.ty1 + 1)]):
                a = np.asarray(Image.open(f).convert('RGB')).astype(np.float32)
                T[(y - self.ty0) * 256:(y - self.ty0 + 1) * 256, (x - self.tx0) * 256:(x - self.tx0 + 1) * 256] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
        T = np.maximum(T, 0)
        self.t = T
        mpx = 40075016.686 * math.cos(math.radians(42.5)) / (2 ** self.Z * 256)
        self.t_gx, self.t_gy = self._grad(T, mpx, mpx)

    def _tx(self, lon):
        return int((lon + 180) / 360 * 2 ** self.Z)

    def _ty(self, lat):
        r = math.radians(lat)
        return int((1 - math.log(math.tan(r) + 1 / math.cos(r)) / math.pi) / 2 * 2 ** self.Z)

    @staticmethod
    def _grad(A, dx, dy):
        B = np.where(np.isnan(A), 0, A)
        gx = np.zeros_like(B)
        gy = np.zeros_like(B)
        gx[:, 1:-1] = (B[:, 2:] - B[:, :-2]) / (2 * dx)
        gy[1:-1, :] = (B[:-2, :] - B[2:, :]) / (2 * dy)        # cap al nord positiu
        return gx, gy

    @staticmethod
    def _bil(A, x, y):
        h, w = A.shape
        x = np.clip(x, 0, w - 1.001)
        y = np.clip(y, 0, h - 1.001)
        x0 = x.astype(np.int32)
        y0 = y.astype(np.int32)
        fx = (x - x0).astype(np.float32)
        fy = (y - y0).astype(np.float32)
        a = A[y0, x0]
        b = A[y0, x0 + 1]
        c = A[y0 + 1, x0]
        d = A[y0 + 1, x0 + 1]
        return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy

    def _xy_g(self, lat, lon):
        I = self.I
        return (lon - I['oest']) / I['pas_lon'] - 0.5, (I['nord'] - lat) / I['pas_lat'] - 0.5

    def _xy_t(self, lat, lon):
        n = 2 ** self.Z
        x = ((lon + 180) / 360 * n - self.tx0) * 256 - 0.5
        r = np.radians(lat)
        y = ((1 - np.log(np.tan(r) + 1 / np.cos(r)) / math.pi) / 2 * n - self.ty0) * 256 - 0.5
        return x, y

    def mostra(self, lat, lon, grad=False):
        xg, yg = self._xy_g(lat, lon)
        h, w = self.g.shape
        dins = (xg >= 0) & (yg >= 0) & (xg < w - 1) & (yg < h - 1)
        hg = self._bil(self.g, xg, yg)
        bo = dins & ~np.isnan(hg)
        xt, yt = self._xy_t(lat, lon)
        ht = self._bil(self.t, xt, yt)
        alt = np.where(bo, hg, ht)
        if not grad:
            return alt
        gx = np.where(bo, self._bil(self.g_gx, xg, yg), self._bil(self.t_gx, xt, yt))
        gy = np.where(bo, self._bil(self.g_gy, xg, yg), self._bil(self.t_gy, xt, yt))
        return alt, gx, gy


def desti(lat0, lon0, az, d):
    """Punt a distància d (m) i rumb az (rad) des de (lat0, lon0), en graus. Vectorial."""
    p1, l1 = math.radians(lat0), math.radians(lon0)
    dr = d / R_TERRA
    p2 = np.arcsin(np.sin(p1) * np.cos(dr) + np.cos(p1) * np.sin(dr) * np.cos(az))
    l2 = l1 + np.arctan2(np.sin(az) * np.sin(dr) * np.cos(p1), np.cos(dr) - np.sin(p1) * np.sin(p2))
    return np.degrees(p2), np.degrees(l2)


def dist_k(v):
    """Distància (m) d'un valor de ID_k.png (índex de mostra amb fracció)."""
    f = v.astype(np.float64) / KFR
    i = np.minimum(f.astype(np.int64), len(D) - 2)
    return D[i] + (D[i + 1] - D[i]) * (f - i)


def caiguda(d):
    return d * d / (2 * R_TERRA) * (1 - K_REFR)


# =============================== ZONES ===============================
class ZonesRaster:
    """dades/zones.geojson en una graella de 0,0003° (~30 m) per saber de pressa si un punt cau dins les zones."""
    PAS = 0.0003

    def __init__(self):
        self.o, self.n, self.e, self.s = 0.55, 42.95, 2.75, 42.05
        w = int((self.e - self.o) / self.PAS)
        h = int((self.n - self.s) / self.PAS)
        im = Image.new('L', (w, h), 0)
        dr = ImageDraw.Draw(im)
        for f in json.load(open(ruta('dades', 'zones.geojson'), encoding='utf-8'))['features']:
            g = f['geometry']
            pols = [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']
            for p in pols:
                dr.polygon([((x - self.o) / self.PAS, (self.n - y) / self.PAS) for x, y in p[0]], fill=255)
                for forat in p[1:]:
                    dr.polygon([((x - self.o) / self.PAS, (self.n - y) / self.PAS) for x, y in forat], fill=0)
        self.a = np.asarray(im).astype(np.float32) / 255

    def fraccio(self, lat, lon):
        """0 fora, 1 dins, entremig a la ratlla (bilineal: la vora no fa esglaons a tocar del cim)."""
        x = (lon - self.o) / self.PAS - 0.5
        y = (self.n - lat) / self.PAS - 0.5
        h, w = self.a.shape
        ok = (x >= 0) & (y >= 0) & (x < w - 1) & (y < h - 1)
        r = np.zeros(lat.shape, np.float32)
        r[ok] = Relleu._bil(self.a, x[ok], y[ok])
        return r

    def dins(self, lat, lon):
        return self.fraccio(lat, lon) >= 0.5


# =============================== TRAÇAT ===============================
def angles_files(top, n):
    """Angle real (graus) del centre de cada fila d'una imatge de n files."""
    return top - (np.arange(n) + 0.5) / n * SPAN


def traça(rel, lat0, lon0, h0, ncol, nfil, top=None, cims=None):
    """Per a cada píxel, l'índex k de la mostra de terreny que s'hi veu (SENSE = cel). Retorna k, top, horitzó i cims visibles."""
    az = (np.arange(ncol) + 0.5) / ncol * 2 * math.pi
    K = np.full((nfil, ncol), SENSE, np.uint16)
    horitzo = np.zeros(ncol)
    tall = D[None, :]
    cau = caiguda(D)[None, :]
    maxims, crus = [], []
    bloc = 400
    for c0 in range(0, ncol, bloc):
        a = az[c0:c0 + bloc, None]
        lat, lon = desti(lat0, lon0, a, tall)
        h = rel.mostra(lat, lon)
        ang = np.degrees(np.arctan2(h - cau - h0, tall)).astype(np.float32)
        crus.append(ang)
        maxims.append(np.maximum.accumulate(ang, axis=1))
    M = np.concatenate(maxims, axis=0)              # ncol x nD
    A = np.concatenate(crus, axis=0)
    horitzo = M[:, -1]
    if top is None:
        top = float(np.percentile(horitzo, 99.5)) + SPAN * CEL_DALT
    files = angles_files(top, nfil)[::-1]          # de baix a dalt: angle creixent
    nD = len(D)
    for c in range(ncol):
        k = np.searchsorted(M[c], files, side='left')
        cel = k >= nD
        k = np.minimum(k, nD - 1)
        # fracció dins el tram k-1 .. k on el raig toca el terreny (sense això, a tocar del cim, una sola mostra
        # ocupa moltes files i surten franges)
        ka = np.maximum(k - 1, 0)
        a0, a1 = A[c, ka], A[c, k]
        t = np.where((k > 0) & (a1 > a0), (files - a0) / np.maximum(a1 - a0, 1e-6), 1.0)
        t = np.clip(t, 0, 1)
        v = np.round((ka + np.where(k > 0, t, 0)) * KFR).astype(np.int64)
        v = np.where(cel, SENSE, np.minimum(v, SENSE - 1))
        K[:, c] = v[::-1]
    vis = []
    if cims:
        for nom, la, lo, ele, extra in cims:
            p1 = math.radians(lat0)
            dlat, dlon = math.radians(la - lat0), math.radians(lo - lon0)
            aa = math.sin(dlat / 2) ** 2 + math.cos(p1) * math.cos(math.radians(la)) * math.sin(dlon / 2) ** 2
            d = 2 * R_TERRA * math.asin(math.sqrt(aa))
            if d < 700 or d > DMAX * 0.97:
                continue
            y_ = math.sin(math.radians(lo - lon0)) * math.cos(math.radians(la))
            x_ = math.cos(p1) * math.sin(math.radians(la)) - math.sin(p1) * math.cos(math.radians(la)) * math.cos(math.radians(lo - lon0))
            azp = (math.degrees(math.atan2(y_, x_)) + 360) % 360
            angp = math.degrees(math.atan2(ele - caiguda(d) - h0, d))
            c = int(azp / 360 * ncol) % ncol
            kk = int(np.searchsorted(D, d - max(80.0, 0.015 * d)))
            if kk <= 0:
                continue
            tapa = M[c, kk - 1]
            # també les columnes veïnes (el cim OSM pot no caure just a la cresta del DEM)
            if angp < tapa - 0.03:
                continue
            vis.append({'nom': nom, 'alt': ele, 'az': azp, 'ang': angp, 'd': d, **extra})
    return K, top, horitzo, vis


# =============================== COLOR ===============================
def suau(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


SOL_AZ, SOL_ALT = math.radians(160), math.radians(30)
SOL = np.array([math.sin(SOL_AZ) * math.cos(SOL_ALT), math.cos(SOL_AZ) * math.cos(SOL_ALT), math.sin(SOL_ALT)])
BOIRA = np.array([205, 216, 230], np.float32)


def pinta(rel, zr, lat0, lon0, K, top, nfil, ncol):
    """Les dues imatges (terra i nevada) a partir de l'índex k de cada píxel."""
    sky = K == SENSE
    d = dist_k(np.where(sky, 0, K))
    az = ((np.arange(ncol) + 0.5) / ncol * 2 * math.pi)[None, :].repeat(nfil, 0)
    lat, lon = desti(lat0, lon0, az, d)
    h, gx, gy = rel.mostra(lat, lon, grad=True)
    n = np.stack([-gx, -gy, np.ones_like(gx)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    lamb = np.clip(n @ SOL.astype(np.float32), 0, 1)
    nz = n[..., 2]
    pend = np.degrees(np.arccos(np.clip(nz, -1, 1)))
    # terra sense neu: bosc, prat d'hivern i roca segons altitud i pendent
    bosc = np.array([62, 76, 56], np.float32)
    prat = np.array([150, 136, 108], np.float32)
    roca = np.array([132, 128, 124], np.float32)
    t1 = suau(1800, 2150, h)[..., None]
    t2 = np.maximum(suau(2450, 2800, h), suau(34, 44, pend))[..., None]
    base = bosc * (1 - t1) + prat * t1
    base = base * (1 - t2) + roca * t2
    llum = (0.30 + 0.80 * lamb) * (0.80 + 0.20 * nz)
    terra = base * llum[..., None]
    # neu: blanca al sol, blava a l'ombra
    ll = np.clip(0.18 + 0.85 * lamb, 0, 1.05)[..., None]
    neu = np.array([150, 166, 198], np.float32) * (1 - ll) + np.array([252, 253, 255], np.float32) * ll
    neu = np.minimum(neu, 255)
    # perspectiva aèria
    f = (1 - np.exp(-d / 42000.0))[..., None] * 0.92
    terra = terra * (1 - f) + BOIRA * f
    neu = neu * (1 - f) + BOIRA * f
    # fora de les zones: gris (no hi ha dada de neu)
    dins = zr.fraccio(lat, lon)[..., None]
    lum = (terra @ np.array([0.30, 0.55, 0.15], np.float32))[..., None]
    gris = lum * 0.78 + np.array([190, 194, 201], np.float32) * 0.22
    terra = terra * dins + gris * (1 - dins)
    # línies de carena: on el píxel de dalt és molt més lluny (o cel)
    dd = np.vstack([np.full((1, ncol), 1e9), d[:-1]])
    dd = np.where(np.vstack([np.ones((1, ncol), bool), sky[:-1]]), 1e9, dd)
    vora = (dd > d * 1.18 + 150)
    fosc = np.where(vora, 0.80 + 0.12 * (d / DMAX), 1.0)[..., None]
    terra *= fosc
    neu *= fosc
    # cel
    files = angles_files(top, nfil)[:, None]
    t = np.clip((files - (top - SPAN)) / SPAN, 0, 1)
    cel = np.array([214, 226, 240], np.float32)[None, None, :] * (1 - t[..., None] ** 0.8) + np.array([126, 164, 212], np.float32) * (t[..., None] ** 0.8)
    cel = np.broadcast_to(cel, terra.shape)
    terra = np.where(sky[..., None], cel, terra)
    neu = np.where(sky[..., None], cel, neu)
    return np.clip(terra, 0, 255).astype(np.uint8), np.clip(neu, 0, 255).astype(np.uint8)


# =============================== CIMS ===============================
def llista_cims():
    c = json.load(open(ruta('dades', 'cims.json'), encoding='utf-8'))['cims']
    return c


def fitxes():
    r = json.load(open(ruta('dades', 'llocs.json'), encoding='utf-8'))
    return r['cims']


def tria_noms(vis, idd_propi, nmax=48, sep=50):
    """Els noms que caben: primer els cims amb fitxa, després els més alts i propers; separats sep píxels."""
    def punts(v):
        p = v['alt'] - 0.004 * v['d']
        if v.get('fitxa'):
            p += 600
        return p
    tri = []
    for v in sorted(vis, key=punts, reverse=True):
        x = v['az'] / 360 * AMPLE
        if any(min(abs(x - t['x']), AMPLE - abs(x - t['x'])) < sep for t in tri):
            continue
        if v['alt'] < 1800 and not v.get('fitxa'):
            continue
        v = dict(v, x=x)
        tri.append(v)
        if len(tri) >= nmax:
            break
    return sorted(tri, key=lambda t: t['x'])


def finestra(col, graus=90):
    """Centre (en % de l'amplada) de la finestra circular de 'graus' amb més suma de col."""
    n = len(col)
    w = int(n * graus / 360)
    c = np.concatenate([col, col[:w]]).cumsum()
    s = c[w:] - c[:-w] if len(c) > w else c
    i = int(np.argmax(s[:n]))
    return ((i + w / 2) % n) / n * 100


def estatic(ids, cache):
    os.makedirs(SORTIDA, exist_ok=True)
    rel = Relleu(cache)
    zr = ZonesRaster()
    fx = fitxes()
    osm = llista_cims()
    pos_fitxa = {(round(c['lat'], 3), round(c['lon'], 3)): i for i, c in fx.items()}
    cand = []
    for nom, la, lo, ele in osm:
        if ele is None:
            continue
        cand.append((nom.replace('\u2019', "'"), la, lo, ele, {}))
    for i, c in fx.items():
        cand.append((c['nom'], c['lat'], c['lon'], c['alt'], {'fitxa': i}))
    for idd in ids:
        c = fx[idd]
        lat0, lon0 = c['lat'], c['lon']
        h0 = float(c['alt']) + ULL
        # supermostrejat: imatge
        Ks, top, hor, vis = traça(rel, lat0, lon0, h0, AMPLE * SS, ALT * SS, cims=cand)
        terra, neu = pinta(rel, zr, lat0, lon0, Ks, top, ALT * SS, AMPLE * SS)
        Image.fromarray(terra).resize((AMPLE, ALT), Image.LANCZOS).save(os.path.join(SORTIDA, idd + '_terra.webp'), quality=84, method=6)
        Image.fromarray(neu).resize((AMPLE, ALT), Image.LANCZOS).save(os.path.join(SORTIDA, idd + '_blanc.webp'), quality=84, method=6)
        # resolució final: índex k per a la màscara diària
        # a mitja resolució (la màscara també ho és; el navegador l'estira suau): 4 vegades menys pes
        K, _, _, _ = traça(rel, lat0, lon0, h0, AMPLE // 2, ALT // 2, top=top)
        # fora de les zones no hi ha dada de neu: no cal desar-ne el punt (el fitxer queda molt més petit)
        fy, fx_ = np.nonzero(K != SENSE)
        la, lo = desti(lat0, lon0, (fx_ + 0.5) / (AMPLE // 2) * 2 * math.pi, dist_k(K[fy, fx_]))
        fora = ~zr.dins(la, lo)
        K[fy[fora], fx_[fora]] = SENSE
        Image.fromarray(K.astype(np.uint16)).save(os.path.join(SORTIDA, idd + '_k.png'), optimize=True)
        # noms: no el mateix cim ni duplicats de la fitxa (OSM i fitxa a menys de 300 m)
        net = []
        for v in vis:
            if v.get('fitxa') == idd:
                continue
            if not v.get('fitxa') and any(w.get('fitxa') and abs(w['az'] - v['az']) < 0.6 and abs(w['d'] - v['d']) < 400 for w in vis):
                continue
            net.append(v)
        noms = tria_noms(net, idd)
        files = angles_files(top, ALT)
        out = []
        for v in noms:
            y = (top - v['ang']) / SPAN * ALT
            o = {'n': v['nom'], 'a': int(round(v['alt'])), 'x': round(v['x'] / AMPLE * 100, 3), 'y': round(y / ALT * 100, 2),
                 'km': round(v['d'] / 1000, 1)}
            if v.get('fitxa'):
                o['f'] = v['fitxa']
            out.append(o)
        # direcció inicial: on hi ha més terreny dins les zones (on hi ha dada de neu) en 90°
        millor = finestra(((K != SENSE).sum(axis=0)).astype(np.float64))
        json.dump({'id': idd, 'w': AMPLE, 'h': ALT, 'exag': EXAG, 'top': round(top, 3), 'span': round(SPAN, 3),
                   'inici': round(float(millor), 1), 'noms': out,
                   'relleu': 'Copernicus GLO-30 + AWS Terrain Tiles'},
                  open(os.path.join(SORTIDA, idd + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
        print(idd, 'top %.2f' % top, len(out), 'noms', flush=True)


# =============================== MÀSCARA DIÀRIA ===============================
def merc(lat):
    return np.log(np.tan(np.pi / 4 + np.radians(lat) / 2))


def suavitza(a, n=2):
    """Filtre [1 2 1] separable n vegades: a prop del cim un píxel de 20 m ocupa molts píxels de la vista i, sense
    suavitzar, la neu hi surt en esglaons quadrats. No canvia la neu de lloc (el centre de cada píxel conserva el pes)."""
    for _ in range(n):
        b = a.copy()
        b[:, 1:-1] = (a[:, :-2] + 2 * a[:, 1:-1] + a[:, 2:]) / 4
        a = b.copy()
        a[1:-1, :] = (b[:-2, :] + 2 * b[1:-1, :] + b[2:, :]) / 4
    return a


def capes_neu(mapa):
    parts = []
    for p in mapa['capes']['neu_parts']:
        a = np.asarray(Image.open(ruta(p['fitxer'])).convert('RGBA')).astype(np.int16)
        r, g, b, al = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
        op = al > 40
        blau = op & (b > r + 40)
        neu = (blau & (r < 100)).astype(np.float32) + 0.5 * (blau & (r >= 100))
        nuv = (op & (r > 150) & (g > 120) & (b < 140)).astype(np.float32)
        parts.append((p['limits'], suavitza(neu), suavitza(nuv)))
    return parts


def mascara(idd, parts, lat0, lon0):
    K = np.asarray(Image.open(os.path.join(SORTIDA, idd + '_k.png'))).astype(np.int64)
    nfil, ncol = K.shape
    terra = K != SENSE
    fy, fx = np.nonzero(terra)
    d = dist_k(K[fy, fx])
    az = (fx + 0.5) / ncol * 2 * math.pi
    lat, lon = desti(lat0, lon0, az, d)
    sn = np.zeros(len(d), np.float32)
    nv = np.zeros(len(d), np.float32)
    for l, neu, nuv in parts:
        h, w = neu.shape
        s = (l[0][0] <= lat) & (lat <= l[1][0]) & (l[0][1] <= lon) & (lon <= l[1][1])
        if not s.any():
            continue
        x = (lon[s] - l[0][1]) / (l[1][1] - l[0][1]) * w - 0.5
        y = (merc(l[1][0]) - merc(lat[s])) / (merc(l[1][0]) - merc(l[0][0])) * h - 0.5
        sn[s] = Relleu._bil(neu, x, y)
        nv[s] = Relleu._bil(nuv, x, y)
    # contrast: vores nítides però sense esglaons
    sn = np.clip((sn - 0.5) * 2.2 + 0.5, 0, 1) * np.minimum(1, sn * 4)
    nv = np.clip((nv - 0.5) * 2.2 + 0.5, 0, 1)
    M = np.zeros((2 * nfil, ncol), np.uint8)
    M[fy, fx] = np.round(sn * 255).astype(np.uint8)
    M[nfil + fy, fx] = np.round(nv * 255).astype(np.uint8)
    # 16 nivells: ~20 kB per cim i dia
    a = M.astype(np.float32)
    m = Image.fromarray((np.round(a / 17) * 17).astype(np.uint8), 'L')
    im = Image.merge('RGBA', (Image.new('L', m.size, 0),) * 3 + (m,))   # CSS mask-image llegeix l'alfa
    return im, float(sn.mean()) if len(sn) else 0.0


def diari():
    a = json.load(open(ruta('dades', 'actual.json'), encoding='utf-8'))
    vista = llocs.Vista(a)
    # Un cim de les zones de l'est, amb el mapa que té aquelles zones de la imatge més nova; els altres, tot de la mateixa data
    parts = capes_neu(vista.base)
    parts_est = capes_neu(vista.mapa) if vista.est else parts
    fx = fitxes()
    idx = {'data': a.get('data') or vista.data, 'cims': {}}
    for idd, c in fx.items():
        if not os.path.exists(os.path.join(SORTIDA, idd + '_k.png')):
            continue
        im, frac = mascara(idd, parts_est if c.get('zona') in vista.est else parts, c['lat'], c['lon'])
        im.save(os.path.join(SORTIDA, idd + '_m.webp'), lossless=True, method=6)
        # la vista s'obre cap on hi ha més neu avui (si n'hi ha prou), si no cap on hi ha més terreny amb dada
        A = np.asarray(im)[: im.size[1] // 2, :, 3].astype(np.float64)
        P = json.load(open(os.path.join(SORTIDA, idd + '.json'), encoding='utf-8'))
        if A.mean() > 2:
            idx['cims'][idd] = round(finestra(A.sum(axis=0)), 1)
        else:   # sense neu: cap on hi ha més terreny amb dada, comptant més el llunyà (si no, guanya el primer pla)
            K = np.asarray(Image.open(os.path.join(SORTIDA, idd + '_k.png'))).astype(np.int64)
            w = np.where(K != SENSE, np.minimum(dist_k(np.where(K == SENSE, 0, K)), 30000.0), 0)
            idx['cims'][idd] = round(finestra(w.sum(axis=0)), 1)
        print(idd, 'màscara', flush=True)
    json.dump(idx, open(os.path.join(SORTIDA, 'index.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))


if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] == 'estatic':
        args = sys.argv[2:]
        cache = '/tmp/pano/terr'
        if '--cache' in args:
            i = args.index('--cache')
            cache = args[i + 1]
            del args[i:i + 2]
        estatic(args or list(fitxes().keys()), cache)
    else:
        diari()
