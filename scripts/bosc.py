#!/usr/bin/env python3
"""Bosc dens: on la capçada dels arbres sovint tapa la neu del terra al satèl·lit (dades/bosc/).

S'executa a mà, un sol cop (el bosc canvia poc). No fa servir Earth Engine i NO toca cap xifra de neu: només diu
on la classe «sense neu» del mapa és menys segura.
  pip install rasterio scipy numpy pillow
  python scripts/bosc.py

FONT
  «Recobriment arbori (%)» 2016-2017 dels Mapes de variables biofísiques de l'arbrat de Catalunya (ICGC i CREAF, CC BY 4.0),
  model a partir del LiDAR de l'ICGC i les parcel·les de l'inventari forestal, píxel de 20 m, EPSG:25831. Es llegeix del WMS en gris
  (capa recobriment_arbori_2016_2017): el to de gris és el valor en % (comprovat amb GetFeatureInfo; error de ±3 punts).
  El valor pot passar del 100 % (llegenda de l'ICGC: fins a «> 150»): no és la part exacta de cel tapada.

BOSC DENS = recobriment >= LLINDAR (60 %), dins l'àmbit i per sobre de 1.000 m. Filtre de majoria de 3 x 3 píxels i fora les taques
i els forats de menys d'1 ha, perquè el mapa no quedi clapejat.

D'ON SURT EL 60 % (dades/bosc/index.json, «validacio»)
  Amb els fotogrames setmanals del timelapse (10 temporades, ~72 m): s'agrupa el terreny per zona, franja de 100 m i orientació, i
  només es miren els grups i setmanes en què almenys el 95 % del terreny obert (recobriment < 2 %) surt nevat. Allà també n'hi hauria
  d'haver sota els arbres. La part del bosc que surt nevada baixa sense salts amb el recobriment: poc per sota del 40 % i molt a
  partir del 60 %. No és una mesura a terra: part de la diferència pot ser neu que de debò no hi és (la que es queda a les
  capçades o es fon abans).

SORTIDA
  dades/bosc/b_FILA_COL.png  peces Web Mercator d'1 bit (transparent = no, opac = bosc dens), ~20 m
  dades/bosc/index.json      límits de les peces, font, llindar, validació i, per a cada ruta, el % de les mostres dins del bosc dens
"""
import io, json, math, os, sys, urllib.request
import numpy as np
from PIL import Image, ImageDraw
from rasterio.transform import from_bounds, from_origin
from rasterio.warp import Resampling, reproject
from scipy import ndimage as ndi

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ARREL, 'scripts'))
from llocs_historia import classes  # noqa: E402

LLINDAR = 60
ALT_MIN = 1000
WMS = ('https://geoserveis.icgc.cat/servei/catalunya/variables-biofisiques-arbrat/wms?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap'
       '&SRS=EPSG:25831&STYLES=&LAYERS=recobriment_arbori_2016_2017&FORMAT=image/png')
X0, Y0, X1, Y1 = 304000, 4660000, 452000, 4750000     # UTM 31N, múltiples de 20 m
PECES = (2, 4)                                        # files i columnes
RADI = 6378137.0
TRAMS = [0, 2, 20, 40, 60, 80, 100, 9999]


def ruta(*p):
    return os.path.join(ARREL, *p)


def llegeix(*p):
    return json.load(open(ruta(*p), encoding='utf-8'))


def mx(lon):
    return math.radians(lon) * RADI


def my(lat):
    return math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)) * RADI


def baixa():
    """Recobriment arbori (%) a la graella original de 20 m."""
    w, h = (X1 - X0) // 20, (Y1 - Y0) // 20
    out, t = np.zeros((h, w), 'uint8'), 1850
    for y in range(0, h, t):
        for x in range(0, w, t):
            a, b = min(t, w - x), min(t, h - y)
            u = WMS + '&WIDTH=%d&HEIGHT=%d&BBOX=%d,%d,%d,%d' % (a, b, X0 + x * 20, Y1 - (y + b) * 20, X0 + (x + a) * 20, Y1 - y * 20)
            im = np.asarray(Image.open(io.BytesIO(urllib.request.urlopen(u, timeout=180).read())).convert('RGBA'))
            out[y:y + b, x:x + a] = np.where(im[..., 3] > 0, im[..., 0], 0)
    return out


def a_mercator(a, transf, crs, lim, mida, metode=Resampling.average):
    (s, o), (n, e) = lim
    out = np.zeros((mida[1], mida[0]), 'float32')
    reproject(a.astype('float32'), out, src_transform=transf, src_crs=crs, dst_crs='EPSG:3857',
              dst_transform=from_bounds(mx(o), my(s), mx(e), my(n), *mida), resampling=metode)
    return out


def relleu():
    ix = llegeix('dades', 'relleu', 'index.json')
    z = np.zeros((ix['alt'], ix['ample']), 'float32')
    p = ix['peca']
    for k in ix['peces']:
        f, c = map(int, k.split('_'))
        a = np.asarray(Image.open(ruta('dades', 'relleu', 'r_%s.webp' % k)).convert('RGB')).astype('int32')
        q = z[f * p:(f + 1) * p, c * p:(c + 1) * p]
        q[:] = (a[..., 0] * 256 + a[..., 1])[:q.shape[0], :q.shape[1]]
    return z, from_origin(ix['oest'], ix['nord'], ix['pas_lon'], ix['pas_lat'])


def zones(lim, mida):
    (s, o), (n, e) = lim
    im = Image.new('L', mida, 0)
    d = ImageDraw.Draw(im)
    px = lambda c: ((mx(c[0]) - mx(o)) / (mx(e) - mx(o)) * mida[0], (my(n) - my(c[1])) / (my(n) - my(s)) * mida[1])
    for i, f in enumerate(llegeix('dades', 'zones.geojson')['features']):
        g = f['geometry']
        for pol in ([g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']):
            d.polygon([px(c) for c in pol[0]], fill=i + 1)
            for forat in pol[1:]:
                d.polygon([px(c) for c in forat], fill=0)
    return np.asarray(im)


def neteja(m, minim):
    """Majoria 3 x 3 i fora les taques i els forats de menys de `minim` píxels."""
    m = ndi.uniform_filter(m.astype('float32'), 3) > 0.5
    for inv in (False, True):
        q = ~m if inv else m
        et, _ = ndi.label(q)
        petit = np.bincount(et.ravel()) < minim
        petit[0] = False
        m = m | petit[et] if inv else m & ~petit[et]
    return m


def valida(fcc, z, tz):
    """% de píxels que surten nevats per tram de recobriment, on el terreny obert del mateix grup és nevat (>= 95 %)."""
    ix = llegeix('dades', 'timelapse', 'index.json')
    lim, mida = ix['limits'], tuple(ix['mida_hd'])
    f = a_mercator(np.minimum(fcc, 200), from_origin(X0, Y1, 20, 20), 'EPSG:25831', lim, mida)
    a = a_mercator(z, tz, 'EPSG:4326', lim, mida)
    zo = zones(lim, mida).astype('int32')
    gy, gx = np.gradient(a)
    orient = np.round(((np.degrees(np.arctan2(-gx, gy)) + 360) % 360) / 90).astype('int32') % 4
    ok = (zo > 0) & (a >= ALT_MIN) & (a < 2400)        # per sobre de 2.400 m gairebé no hi ha bosc
    grup = np.where(ok, (zo * 4 + orient) * 20 + ((a - ALT_MIN) // 100).astype('int32'), 0)
    ng = int(grup.max()) + 1
    tram = np.digitize(f, TRAMS) - 1
    obert = ok & (f < 2)
    per = {}
    for t, frs in ix['temporades'].items():
        s = np.zeros((2, len(TRAMS) - 1), 'int64')
        for fr in frs:
            if not fr.get('hd') or not os.path.exists(ruta(fr['hd'])):
                continue
            c = classes(fr['hd'])
            vist = ok & (c != 2)
            n = np.bincount(grup[vist & obert], minlength=ng)
            nv = np.bincount(grup[vist & obert & (c == 1)], minlength=ng)
            bo = (n >= 40) & (nv >= 0.95 * n)
            bo[0] = False
            m = vist & bo[grup]
            s[0] += np.bincount(tram[m], minlength=s.shape[1])
            s[1] += np.bincount(tram[m & (c == 1)], minlength=s.shape[1])
        per[t] = s
    tot = sum(per.values())
    i60 = TRAMS.index(LLINDAR)
    dens = {t: round(100 * float(s[1, i60:].sum() / s[0, i60:].sum())) for t, s in per.items() if s[0, i60:].sum()}
    return {
        'trams': [{'de': TRAMS[i], 'a': TRAMS[i + 1] if TRAMS[i + 1] < 999 else None, 'n': int(tot[0, i]),
                   'pct_nevat': round(100 * float(tot[1, i] / tot[0, i]))} for i in range(tot.shape[1])],
        'bosc_dens': round(100 * float(tot[1, i60:].sum() / tot[0, i60:].sum())),
        'bosc_dens_temporades': dens,
        'metode': 'Fotogrames setmanals del timelapse; grups de zona, franja de 100 m i orientació amb el terreny obert nevat >= 95 %'}


def main():
    fcc = baixa()
    assert (fcc > 0).mean() > 0.2, 'el WMS no ha tornat dades'
    tf = from_origin(X0, Y1, 20, 20)
    z, tz = relleu()
    lim = llegeix('dades', 'actual.json')['mapa']['limits']
    (s, o), (n, e) = lim
    lat = math.radians((s + n) / 2)
    W = int(round((mx(e) - mx(o)) * math.cos(lat) / 20 / PECES[1])) * PECES[1]
    H = int(round((my(n) - my(s)) * math.cos(lat) / 20 / PECES[0])) * PECES[0]
    f = a_mercator(fcc, tf, 'EPSG:25831', lim, (W, H), Resampling.nearest)
    alt = a_mercator(z, tz, 'EPSG:4326', lim, (W, H), Resampling.bilinear)
    ambit = (zones(lim, (W, H)) > 0) & (alt >= ALT_MIN)
    m = neteja(f >= LLINDAR, 25) & ambit
    pct = round(100 * float(m.sum() / ambit.sum()))
    os.makedirs(ruta('dades', 'bosc'), exist_ok=True)
    h, w = H // PECES[0], W // PECES[1]
    peces = []
    lon = lambda x: o + (e - o) * x / W
    la = lambda y: math.degrees(2 * math.atan(math.exp((my(n) - (my(n) - my(s)) * y / H) / RADI)) - math.pi / 2)
    for i in range(PECES[0]):
        for j in range(PECES[1]):
            p = m[i * h:(i + 1) * h, j * w:(j + 1) * w]
            if not p.any():
                continue
            im = Image.fromarray(p.astype('uint8'), 'P')
            im.putpalette([0, 0, 0, 22, 101, 52])
            nom = 'dades/bosc/b_%d_%d.png' % (i, j)
            im.save(ruta(nom), optimize=True, bits=1, transparency=0)
            peces.append({'fitxer': nom, 'limits': [[la((i + 1) * h), lon(j * w)], [la(i * h), lon((j + 1) * w)]]})

    def dins(la_, lo_):
        x, y = int((mx(lo_) - mx(o)) / (mx(e) - mx(o)) * W), int((my(n) - my(la_)) / (my(n) - my(s)) * H)
        return bool(m[y, x]) if 0 <= x < W and 0 <= y < H else False
    rutes = {}
    for r in llegeix('dades', 'rutes', 'rutes.json')['rutes']:
        ms = [q for q in r['mostres'] if q[6]]
        rutes[r['id']] = round(100 * sum(dins(q[1], q[2]) for q in ms) / len(ms)) if ms else 0
    v = valida(fcc, z, tz)
    json.dump({'font': 'Recobriment arbori 2016-2017, Mapes de variables biofísiques de l\'arbrat de Catalunya (ICGC i CREAF), CC BY 4.0',
               'llindar': LLINDAR, 'versio': 1, 'pct_ambit': pct, 'peces': peces, 'rutes': rutes, 'validacio': v},
              open(ruta('dades', 'bosc', 'index.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('Bosc dens: %d %% de l\'àmbit per sobre de %d m, %d x %d px' % (pct, ALT_MIN, W, H))
    print(json.dumps(v, ensure_ascii=False, indent=1))
    print(rutes)


if __name__ == '__main__':
    main()
