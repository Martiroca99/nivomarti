"""Foto Sentinel-2 de cada cim (fons de la fitxa del cim a pantalla completa, al mòbil).

Per a cada cim que té pàgina a cims/, un tall vertical en color real a 10 m (la resolució nativa de les bandes
B4, B3 i B2) de la mateixa imatge Sentinel-2 que fan servir les xifres de la pàgina (dades/actual.json mapa.data; als cims de
les zones de l'est amb una imatge més nova, la d'aquella: actual.est, llocs.Vista).
Sense Earth Engine: es llegeixen només els trossos necessaris dels COG públics de Sentinel-2 L2A a l'AWS
(bucket sentinel-cogs, Element 84 / Copernicus), amb la mateixa corba de to que la postal del dia (postal.py).

  dades/cims_foto/ID.webp   1080 x 1800 px (10,8 x 18 km), nord amunt, el cim centrat i al 38 % de dalt
  dades/cims_foto/ID_p.avif 540 x 900 px, uns 30 kB: la mateixa foto, molt comprimida, que es veu mentre arriba la bona
  dades/cims_foto.json      {id: {data, x, y, provada}}: data = dia de la foto, x/y = el cim dins la foto (0-1)

Si aquell dia el cim surt tapat (SCL: núvol mitjà o alt, cirrus) o fora de la passada, es manté la foto anterior
(la pàgina diu de quin dia és). Cada imatge nova es prova un sol cop per cim (camp «provada»).
Ús: python scripts/foto_cims.py [--forca] [ids...]
"""
import json
import os
import sys
import urllib.request
import xml.etree.ElementTree as ET

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

AMPLE, ALT = 1080, 1800          # píxels de 10 m
CIM_Y = 0.38                     # el cim, a aquesta fracció de dalt (el text de la fitxa va a baix)
MAX_NUVOL = 0.20                 # part de la foto amb núvol (SCL 8, 9, 10 i clar com un núvol)
NUVOL_VERD = 0.18                # si el píxel és més fosc que això, és un vel prim: el terreny es veu (la regla de motor.py, es_nuvol)
MAX_NUVOL_CIM = 0.05             # part amb núvol a menys d'1,5 km del cim
MAX_BUIT = 0.005                 # part sense imatge (fora de la passada)
QUALITAT = 58
PREVIA = (540, 900)              # foto lleugera que surt primer al mòbil (la bona s'hi posa a sobre)
QUALITAT_PREVIA = 30
BUCKET = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com'
PREFIX = 'sentinel-s2-l2a-cogs'
F_JSON = os.path.join(ARREL, 'dades', 'cims_foto.json')
DIR = os.path.join(ARREL, 'dades', 'cims_foto')
FILES = 'ABCDEFGHJKLMNPQRSTUV'
os.environ.setdefault('GDAL_DISABLE_READDIR_ON_OPEN', 'EMPTY_DIR')   # no llistar el directori del gràdul a cada lectura   # files de 100 km de l'MGRS (zona senar: comencen a A a l'equador)


def utm31(lat, lon):
    from rasterio.warp import transform
    x, y = transform('EPSG:4326', 'EPSG:32631', [lon], [lat])
    return x[0], y[0]


def quadrats(e):
    """Rajoles Sentinel-2 (zona 31, banda T) que toquen el rectangle [e0, n0, e1, n1]; les que el contenen sencer, primer."""
    e0, n0, e1, n1 = e
    out = []
    for col in range(1, 9):                     # columnes A..H (conjunt 1 de l'MGRS: zona 31)
        for fila in range(int(n0 // 1e5) - 1, int(n1 // 1e5) + 2):
            te0, tn1 = col * 1e5, (fila + 1) * 1e5
            te1, tn0 = te0 + 109800, tn1 - 109800
            if te0 < e1 and e0 < te1 and tn0 < n1 and n0 < tn1:
                sencer = te0 <= e0 and e1 <= te1 and tn0 <= n0 and n1 <= tn1
                out.append((not sencer, 'ABCDEFGH'[col - 1] + FILES[fila % 20]))
    return [q for _, q in sorted(out)]


def granuls(quadrat, data):
    """Noms dels gràduls d'aquell dia (la versió de processament més alta primer)."""
    a, m, d = data.split('-')
    url = '%s/?list-type=2&delimiter=/&prefix=%s/31/T/%s/%s/%d/' % (BUCKET, PREFIX, quadrat, a, int(m))
    with urllib.request.urlopen(url, timeout=30) as r:
        x = ET.fromstring(r.read())
    ns = {'s': 'http://s3.amazonaws.com/doc/2006-03-01/'}
    noms = [p.text.rstrip('/').split('/')[-1] for p in x.findall('s:CommonPrefixes/s:Prefix', ns)]
    noms = [g for g in noms if g.split('_')[2] == a + m + d]
    return sorted(noms, key=lambda g: -int(g.split('_')[3]))


def llegeix(quadrat, granul, banda, finestra_utm, mida):
    import rasterio
    from rasterio.enums import Resampling
    from rasterio.windows import from_bounds
    a, m = granul.split('_')[2][:4], int(granul.split('_')[2][4:6])
    url = '/vsicurl/%s/%s/31/T/%s/%s/%d/%s/%s.tif' % (BUCKET, PREFIX, quadrat, a, m, granul, banda)
    with rasterio.open(url) as ds:
        w = from_bounds(*finestra_utm, transform=ds.transform)
        return ds.read(1, window=w, out_shape=(mida[1], mida[0]), resampling=Resampling.nearest, boundless=True, fill_value=0)


def foto(cim, data):
    """(imatge PIL, None) o (None, motiu). Si el tall cau entre dues rajoles, es fa el mosaic (mateixa passada)."""
    import numpy as np
    from PIL import Image
    import postal
    e, n = utm31(cim['lat'], cim['lon'])
    fin = (e - AMPLE * 5, n - ALT * 10 * (1 - CIM_Y), e + AMPLE * 5, n + ALT * 10 * CIM_Y)
    peces = [(q, g) for q in quadrats(fin) for g in granuls(q, data)[:1]]
    if not peces:
        return None, "cap imatge d'aquell dia"
    scl, verd = np.zeros((ALT // 2, AMPLE // 2), np.uint8), np.zeros((ALT // 2, AMPLE // 2), np.float32)
    tria = np.full(scl.shape, -1, np.int8)
    for i, (q, g) in enumerate(peces):
        s = llegeix(q, g, 'SCL', fin, (AMPLE // 2, ALT // 2))
        nou = (tria < 0) & (s > 0)
        scl[nou], tria[nou] = s[nou], i
        verd[nou] = llegeix(q, g, 'B03', fin, (AMPLE // 2, ALT // 2))[nou]
        if (tria >= 0).all():
            break
    buit = float((tria < 0).mean())
    if buit > MAX_BUIT:
        return None, 'fora de la passada (%.0f %%)' % (buit * 100)
    nuv = np.isin(scl, (8, 9, 10)) & (verd >= NUVOL_VERD * 1e4)
    yy, xx = np.mgrid[0:scl.shape[0], 0:scl.shape[1]]
    prop = (xx - AMPLE / 4) ** 2 + (yy - ALT / 2 * CIM_Y) ** 2 <= (1500 / 20) ** 2
    if nuv.mean() > MAX_NUVOL or nuv[prop].mean() > MAX_NUVOL_CIM:
        return None, 'núvol (%.0f %% foto, %.0f %% cim)' % (nuv.mean() * 100, nuv[prop].mean() * 100)
    tria10 = tria.repeat(2, 0).repeat(2, 1)
    canals = []
    for b in ('B04', 'B03', 'B02'):
        dn = np.zeros((ALT, AMPLE), np.float32)
        for i, (q, g) in enumerate(peces):
            if (tria10 == i).any():
                v = llegeix(q, g, b, fin, (AMPLE, ALT))
                dn[tria10 == i] = v[tria10 == i]
        # Igual que la miniatura de l'Earth Engine de la postal: min 0, max 12000, gamma 2,2 (aquests COG no
        # porten el desplaçament de -1000).
        v = np.clip(dn / postal.VIS['max'], 0, 1) ** (1 / postal.VIS['gamma']) * 255
        canals.append(Image.fromarray(v.round().astype(np.uint8)))
    return postal.to_postal(Image.merge('RGB', canals)), None


def previa(idd):
    """La foto lleugera (AVIF), feta a partir de la que ja és desada. Un navegador sense AVIF se la salta i espera la bona."""
    from PIL import Image
    with Image.open(os.path.join(DIR, idd + '.webp')) as im:
        im.convert('RGB').resize(PREVIA, Image.LANCZOS).save(os.path.join(DIR, idd + '_p.avif'), quality=QUALITAT_PREVIA, speed=4)


def main(args):
    forca = '--forca' in args
    ids = [a for a in args if not a.startswith('--')]
    import postal
    import llocs
    vista = llocs.Vista(json.load(open(os.path.join(ARREL, 'dades', 'actual.json'), encoding='utf-8')))
    dades_llocs = json.load(open(os.path.join(ARREL, 'dades', 'llocs.json'), encoding='utf-8'))['cims']
    try:
        estat = json.load(open(F_JSON, encoding='utf-8'))
    except (OSError, ValueError):
        estat = {}
    os.makedirs(DIR, exist_ok=True)
    canvis = 0
    for cim in postal.cims_web():
        if ids and cim['id'] not in ids:
            continue
        zona = (dades_llocs.get(cim['id']) or {}).get('zona')
        data = vista.dia(zona) if zona else vista.data
        ant = estat.get(cim['id']) or {}
        if not forca and (ant.get('provada') == data or ant.get('data', '') >= data):
            continue
        try:
            im, motiu = foto(cim, data)
        except Exception as ex:  # noqa: BLE001  (xarxa, rajola que encara no hi és...): es tornarà a provar
            print('%s: error (%s)' % (cim['id'], ex))
            continue
        ant['provada'] = data
        if im is None:
            print('%s: es manté la foto %s (%s)' % (cim['id'], ant.get('data', '—'), motiu))
        else:
            im.save(os.path.join(DIR, cim['id'] + '.webp'), quality=QUALITAT, method=6)
            previa(cim['id'])
            ant.update({'data': data, 'x': 0.5, 'y': CIM_Y})
            print('%s: foto nova del %s' % (cim['id'], data))
        estat[cim['id']] = ant
        canvis += 1
    for idd in estat:
        if os.path.exists(os.path.join(DIR, idd + '.webp')) and not os.path.exists(os.path.join(DIR, idd + '_p.avif')):
            previa(idd)
    if canvis:
        with open(F_JSON, 'w', encoding='utf-8') as fh:
            json.dump(estat, fh, ensure_ascii=False, indent=1, sort_keys=True)


if __name__ == '__main__':
    main(sys.argv[1:])
