#!/usr/bin/env python3
"""Foto de Sentinel-2 en color real de tot el Pirineu, per a la capa «Foto del satèl·lit» dels mapes: img/foto-dia/.

Cada lloc hi surt amb la imatge del mateix dia que la seva neu: les zones del Pirineu català, amb la de dades/actual.json (o la
de l'est, si és més nova, scripts/est.py) i cada regió amb la seva. Com que els dies no són els mateixos a tot arreu:

  · on es toquen dues imatges, l'una es fon amb l'altra en uns centenars de metres, perquè no s'hi vegi cap tall;
  · entre zona i zona (les valls per sota de 1.000 m) i fins a VOLTANT km enfora, hi ha la imatge de la zona més propera, i cap a
    fora la foto s'esvaeix del tot: el mapa no té cap vora recta;
  · si gairebé tota una zona és sota els núvols o fora de la passada d'aquell dia (se'n veu menys del MIN_VIST %), hi surt sencera
    amb una altra de les imatges, i llista.json ho diu («canvis»). Si se'n veu més, els núvols es deixen: és la foto d'aquell dia;
  · on no hi ha cap imatge, no s'hi pinta res i es veu el mapa de fons. Mai negre, que és el «sense imatge» de Sentinel-2.

Sense Earth Engine: la mateixa imatge que fa servir el càlcul (L1C, arxiu públic de Google Cloud). L'L2A no serveix per mirar-la: la correcció del relleu hi deixa pedaços blaus i valls negres.

    python scripts/foto_dia.py              # res a fer si cap imatge no ha canviat
    python scripts/foto_dia.py --refes
"""
import argparse
import hashlib
import io
import json
import math
import os
import sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import rasterio
from PIL import Image
from rasterio.features import rasterize
from rasterio.transform import Affine
from rasterio.warp import Resampling, reproject, transform_geom
from scipy import ndimage

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path[:0] = [os.path.join(ARREL, 'qualitat', 'recalcul'), os.path.join(ARREL, 'scripts')]
import motor  # noqa: E402

DESTI = os.path.join(ARREL, 'img', 'foto-dia')
VERSIO = 1                          # es puja si canvia res d'aquí que es vegi a la foto
CATALA = 'Pirineu català'
REGIONS = ('andorra', 'arago', 'catalunya-nord-arieja', 'luchon-navarra')
TESSELES = ('30TXN', '30TYN', '30TXM', '30TYM', '31TBG', '31TCG', '31TCH', '31TDG', '31TDH')
Z0, Z1, COSTAT = 7, 11, 512         # nivells de rajola; de 512 px, que a z11 són 28 m per píxel
QUALITAT = 62
VOLTANT = 7                         # km que la foto surt de les zones, esvaint-se
FOSA = 700                          # m en què una imatge es fon amb la del costat
VORA = 400                          # m del caire d'una passada que no es fan servir
BLANC = 11500                       # reflectància x 10.000 que ja és blanca del tot
GRA = 8                             # els pesos es calculen a una graella GRA vegades més grossa
MIN_VIST = 60                       # % d'una zona que s'ha de veure sense núvols perquè hi surti amb el dia de la seva neu
BON_VIST = 85                       # i % que basta a una altra imatge perquè no calgui buscar-ne una de més vella
M = 20037508.342789244


def llegeix(*cami):
    with open(os.path.join(ARREL, *cami), encoding='utf-8') as f:
        return json.load(f)


def peces():
    """[(data, regió, nom de la zona, geometria)]: amb quina imatge surt la neu de cada zona."""
    actual, out = llegeix('dades', 'actual.json'), []
    for regio in (None,) + REGIONS:
        a = actual if regio is None else llegeix(regio, 'dades', 'actual.json')
        data, est = a['mapa']['data'], a.get('est') or {'zones': {}}     # zones amb una imatge més nova (est.py, parcials_regio.py)
        for f in llegeix(*([regio] if regio else []), 'dades', 'zones.geojson')['features']:
            nom = f['properties']['nom']
            out.append((est['zones'][nom].get('data', est['data']) if nom in est['zones'] else data, regio or CATALA, nom,
                        transform_geom('EPSG:4326', 'EPSG:3857', f['geometry'])))
    return out


def signatura(ps):
    return [VERSIO] + sorted([d, r, n] for d, r, n, _ in ps)


def marc(ps):
    """Rajoles (x0, y0, x1, y1) de Z1, transformació i mida de la foto, amb el voltant."""
    caixes = [rasterio.features.bounds(g) for *_, g in ps]
    marge = VOLTANT * 1000 / math.cos(math.radians(42.6))
    o, s, e, n = (f(c[i] for c in caixes) + k * marge for i, (f, k) in enumerate(((min, -1), (min, -1), (max, 1), (max, 1))))
    t = 2 * M / 2 ** Z1
    r = int((o + M) // t), int((M - n) // t), int((e + M) // t) + 1, int((M - s) // t) + 1
    pas = t / COSTAT
    return r, Affine(pas, 0, r[0] * t - M, 0, -pas, M - r[1] * t), ((r[3] - r[1]) * COSTAT, (r[2] - r[0]) * COSTAT)


def escenes(data):
    """[(satèl·lit, tessel·la, {banda: adreça}, valor a restar)] del dia: les bandes de l'L1C i el mapa de núvols (SCL) de l'L2A."""
    def una(t):
        fus, nom = t[:2], t[3:]
        return ([(sat, t, urls, menys) for sat, urls, menys in motor.escenes_l1c(data, nom, fus)],
                [(sat, t, {'SCL': u + 'SCL.tif'}, 0) for sat, u in motor.escenes_l2a(data, nom, fus)])
    with ThreadPoolExecutor(8) as p:
        l1c, l2a = zip(*p.map(una, TESSELES))
    return sum(l1c, []), sum(l2a, [])


def al_marc(contingut, menys, T, forma, metode):
    """Una banda reduïda i portada al marc: (tros del marc que ocupa, reflectància x 10.000). (None, None) si no el toca."""
    with rasterio.MemoryFile(contingut) as m:
        pas_m = T.a * math.cos(math.radians(42.6))
        with m.open() as s:
            nivells = [k for k, x in enumerate(s.overviews(1)) if x * s.res[0] <= pas_m]
        with m.open(**({'overview_level': nivells[-1]} if nivells else {})) as s:
            b = rasterio.warp.transform_bounds(s.crs, 'EPSG:3857', *s.bounds)
            x0, y0 = (int(v) for v in ~T * (b[0], b[3]))
            x1, y1 = (int(v) + 1 for v in ~T * (b[2], b[1]))
            x0, y0, x1, y1 = max(0, x0), max(0, y0), min(forma[1], x1), min(forma[0], y1)
            if x0 >= x1 or y0 >= y1:
                return None, None
            a, org = np.zeros((y1 - y0, x1 - x0), 'uint16'), s.read(1)
            if menys:
                org = np.where(org > 0, np.maximum(org.astype('int32') - menys, 1), 0).astype('uint16')
            reproject(org.astype('uint16'), a, src_transform=s.transform, src_crs=s.crs, dst_transform=T * Affine.translation(x0, y0),
                      dst_crs='EPSG:3857', src_nodata=0, dst_nodata=0, resampling=metode)
    return np.s_[y0:y1, x0:x1], a


def imatge(data, T, forma):
    """(vermell, verd i blau x 10.000, 0 = sense imatge; núvol) d'un dia al marc sencer. Si aquell dia hi ha dues passades, la segona
    omple el que falta a la primera: les tres bandes de cada lloc són sempre de la mateixa."""
    l1c, l2a = escenes(data)
    if not l1c or {x[:2] for x in l1c} != {x[:2] for x in l2a}:
        raise motor.SenseImatge('%s: L1C %s, L2A %s' % (data, sorted({x[:2] for x in l1c}), sorted({x[:2] for x in l2a})))
    out, scl = np.zeros(forma + (3,), 'uint16'), np.zeros(forma, 'uint8')

    def una(f):
        i, url, menys = f
        return (i,) + al_marc(motor.baixa(url), menys, T, forma, Resampling.nearest if i == 3 else Resampling.average)
    for sat in sorted({x[0] for x in l1c}):
        im, cl = np.zeros_like(out), np.zeros_like(scl)
        feines = [(i, u[b], menys) for s, _, u, menys in l1c + l2a if s == sat for i, b in enumerate(('B04', 'B03', 'B02', 'SCL')) if b in u]
        with ThreadPoolExecutor(4) as p:
            for i, on, a in p.map(una, feines):
                if on:
                    dst = cl[on] if i == 3 else im[on][..., i]
                    np.copyto(dst, a.astype(dst.dtype), where=dst == 0)
        nou = (im > 0).all(-1) & (out[..., 1] == 0)
        out[nou], scl[nou] = im[nou], cl[nou]
    return out, np.isin(scl, motor.SCL_NUVOL) & (out[..., 1] >= motor.NUVOL_VERD * 1e4)


def tons(im):
    """Reflectància a colors de pantalla. A cada banda se li resta la llum que hi posa l'aire (el valor dels llocs més foscos del dia):
    treu el vel blau i fa que dues imatges de dies diferents s'assemblin. Després, arrel quadrada: el terreny d'hivern es veu i la
    neu no queda cremada."""
    hi, out = im[..., 1] > 0, np.zeros(im.shape, 'uint8')
    for i in range(3):
        fosc = np.percentile(im[::9, ::9, i][hi[::9, ::9]], 0.5)
        taula = np.clip(np.sqrt(np.clip((np.arange(65536) - fosc) / (BLANC - fosc), 0, None)) * 243 + 12, 1, 255).astype('uint8')
        out[..., i] = np.where(hi, taula[im[..., i]], 0)
    return out


def mitjana(a, radi):
    """Mitjana mòbil doble: un pas suau d'uns dos radis a cada banda."""
    for _ in range(2):
        a = ndimage.uniform_filter(a.astype('float32'), 2 * radi + 1, mode='nearest')
    return a


def tria_dia(vist, seu):
    """Dia amb què surt una zona. vist: % que se'n veu sense núvols a cada imatge, de la més vella a la més nova; seu: el de la neu."""
    if vist[seu] >= MIN_VIST:
        return seu
    bons = [j for j, v in enumerate(vist) if v >= BON_VIST]
    return bons[-1] if bons else max(range(len(vist)), key=lambda j: (round(float(vist[j])), j == seu, j))


def nuvol_gros(nuvol, pas):
    """Núvols de debò a la graella grossa, amb el seu voltant. Els píxels solts no compten: sovint són neu o roca clara."""
    f = nuvol[:nuvol.shape[0] // GRA * GRA, :nuvol.shape[1] // GRA * GRA].reshape(nuvol.shape[0] // GRA, GRA, -1, GRA).mean((1, 3))
    return ndimage.binary_dilation(ndimage.binary_opening(f > 0.4, iterations=2), iterations=2 + round(500 / pas))


def compon(ps, T, forma, fotos, nuvols):
    """Foto de tot el Pirineu amb transparència (RGBA) i les zones que hi surten amb un dia que no és el de la seva neu."""
    dies = sorted(fotos)
    Tg, g = T * Affine.scale(GRA), (forma[0] // GRA, forma[1] // GRA)
    pas = Tg.a * math.cos(math.radians(42.6))                       # metres de debò per cel·la
    zones = rasterize([(x[3], i) for i, x in enumerate(ps, 1)], g, transform=Tg, dtype='uint8', all_touched=True)
    lluny, (iy, ix) = ndimage.distance_transform_edt(zones == 0, return_indices=True)
    propera = zones[iy, ix]
    # On hi ha imatge de cada dia, sense el caire de la passada, i on s'hi veu el terreny
    k = max(1, round(VORA / pas))
    hi = np.stack([ndimage.binary_erosion(fotos[d][GRA // 2::GRA, GRA // 2::GRA, 1] > 0, iterations=k, border_value=1) for d in dies])
    clar = np.stack([hi[i] & ~nuvol_gros(nuvols[d], pas) for i, d in enumerate(dies)])
    # Cada zona, sencera, amb un sol dia: el de la seva neu o, si gairebé no se n'hi veu el terreny, el d'una altra imatge
    tria = [0]
    canvis = []
    for i, (d, regio, nom, _) in enumerate(ps, 1):
        vist = 100 * clar[:, zones == i].mean(1)
        j = tria_dia(vist, dies.index(d))
        tria.append(j)
        if dies[j] != d:
            canvis.append({'regio': regio, 'zona': nom, 'neu': d, 'foto': dies[j], 'vist': round(float(vist[dies.index(d)]))})
    qui = np.array(tria)[propera].astype('int8')
    # On aquesta passada no arriba, la més nova que hi arribi
    falta = ~np.take_along_axis(hi, qui[None], 0)[0]
    resta = np.full(g, -1, 'int8')
    for i in range(len(dies)):
        resta[hi[i]] = i
    qui[falta] = resta[falta]
    # Transparència: plena a les zones i als buits d'entremig, i es va perdent cap a fora
    r = max(1, round(FOSA / pas / 2))
    buit = ndimage.binary_closing(np.pad(zones > 0, 40), iterations=round(3000 / pas))[40:-40, 40:-40]
    alfa = np.clip(1.15 - ndimage.distance_transform_edt(~buit) * pas / (VOLTANT * 1000) * 1.15, 0, 1)
    alfa = (alfa * alfa * (3 - 2 * alfa)) * np.where(qui >= 0, np.clip(ndimage.distance_transform_edt(qui >= 0) * pas / 4000, 0, 1), 0)
    pesos = np.stack([mitjana(qui == i, r) * hi[i] for i in range(len(dies))])
    pesos /= np.maximum(pesos.sum(0), 1e-6)

    def gran(a, y0, y1):
        """Un tram de files d'una capa de la graella grossa, a la mida de la foto."""
        yy = np.clip((np.arange(y0, y1) + .5) / GRA - .5, 0, g[0] - 1)
        xx = np.clip((np.arange(forma[1]) + .5) / GRA - .5, 0, g[1] - 1)
        a0, a1 = int(yy[0]), min(int(yy[-1]) + 2, g[0])
        f = np.array([np.interp(xx, np.arange(g[1]), fila) for fila in a[a0:a1]], 'float32')
        i = yy.astype(int) - a0
        j = np.minimum(i + 1, len(f) - 1)
        t = (yy - yy.astype(int))[:, None].astype('float32')
        return f[i] * (1 - t) + f[j] * t
    out = np.zeros(forma + (4,), 'uint8')
    for y0 in range(0, forma[0], COSTAT):
        y1 = y0 + COSTAT
        suma, tot = np.zeros((COSTAT, forma[1], 3), 'float32'), np.zeros((COSTAT, forma[1]), 'float32')
        for i, d in enumerate(dies):
            im = fotos[d][y0:y1]
            p = gran(pesos[i], y0, y1) * (im[..., 1] > 0)
            suma += im * p[..., None]
            tot += p
        out[y0:y1, :, :3] = np.rint(suma / np.maximum(tot, 1e-6)[..., None])
        out[y0:y1, :, 3] = np.rint(255 * gran(alfa, y0, y1)) * (tot > 1e-3)
    return out, canvis


def rajoles(foto, r):
    """{(z, x, y): rajola RGBA}: cada nivell es redueix del de sota, amb el color ponderat per la transparència."""
    fetes = {}
    for j in range(r[3] - r[1]):
        for i in range(r[2] - r[0]):
            t = foto[j * COSTAT:(j + 1) * COSTAT, i * COSTAT:(i + 1) * COSTAT]
            if t[..., 3].any():
                fetes[Z1, r[0] + i, r[1] + j] = t
    for z in range(Z1, Z0, -1):
        for x, y in {(k[1] // 2, k[2] // 2) for k in fetes if k[0] == z}:
            q = np.zeros((COSTAT * 2, COSTAT * 2, 4), 'uint8')
            for i in (0, 1):
                for j in (0, 1):
                    if (z, x * 2 + i, y * 2 + j) in fetes:
                        q[j * COSTAT:(j + 1) * COSTAT, i * COSTAT:(i + 1) * COSTAT] = fetes[z, x * 2 + i, y * 2 + j]
            fetes[z - 1, x, y] = np.asarray(Image.fromarray(q, 'RGBA').convert('RGBa').resize((COSTAT, COSTAT), Image.BOX).convert('RGBA'))
    return fetes


def desa(fetes, meta):
    """Escriu les rajoles i la llista. Les que surten iguals no canvien al repositori, i les que ja no hi són s'esborren."""
    llista, bones = {}, set()
    for (z, x, y), t in sorted(fetes.items()):
        p = os.path.join(DESTI, str(z), str(x), '%d.webp' % y)
        t = np.where(t[..., 3:] > 0, t, 0).astype('uint8')
        ple = (t[..., 3] == 255).all()
        f = io.BytesIO()
        (Image.fromarray(t[..., :3], 'RGB') if ple else Image.fromarray(t, 'RGBA')).save(f, 'WEBP', quality=QUALITAT, alpha_quality=70, method=6)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, 'wb') as g:
            g.write(f.getvalue())
        llista.setdefault(str(z), []).append('%d/%d' % (x, y))
        bones.add(p)
    for carpeta, _, fs in os.walk(DESTI, topdown=False):
        for f in fs:
            if f.endswith('.webp') and os.path.join(carpeta, f) not in bones:
                os.remove(os.path.join(carpeta, f))
        if not os.listdir(carpeta):
            os.rmdir(carpeta)
    with open(os.path.join(DESTI, 'llista.json'), 'w', encoding='utf-8') as g:
        json.dump(dict(meta, rajoles=llista), g, ensure_ascii=False, separators=(',', ':'))
    print('%d rajoles, %.1f MB' % (len(bones), sum(map(os.path.getsize, bones)) / 1e6))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--refes', action='store_true', help='torna-la a fer encara que cap imatge no hagi canviat')
    a = ap.parse_args()
    ps = peces()
    sig = signatura(ps)
    try:
        vella = llegeix('img', 'foto-dia', 'llista.json')
    except (FileNotFoundError, json.JSONDecodeError):
        vella = {}
    if vella.get('signatura') == sig and not a.refes:
        print('La foto ja és la de les imatges dels mapes.')
        return
    r, T, forma = marc(ps)
    fotos, nuvols = {}, {}
    for d in sorted({p[0] for p in ps}):
        print('Imatge del %s' % d, flush=True)
        try:
            im, nuvols[d] = imatge(d, T, forma)
        except motor.SenseImatge as e:      # encara no és sencera als arxius: es deixa la foto que hi ha i es torna a provar a la propera
            print('::warning::La foto del satèl·lit no es refà encara: %s' % e)
            return
        fotos[d] = tons(im)
    foto, canvis = compon(ps, T, forma, fotos, nuvols)
    dia = {(c['regio'], c['zona']): c['foto'] for c in canvis}
    dies = {}
    for d, regio, nom, _ in ps:
        dies.setdefault(regio, {}).setdefault(dia.get((regio, nom), d), []).append(nom)
    v = hashlib.md5(json.dumps(sig).encode()).hexdigest()[:10]      # va a l'adreça de cada rajola (?v=)
    desa(rajoles(foto, r), {'v': v, 'signatura': sig, 'dies': dies, 'canvis': canvis})


if __name__ == '__main__':
    main()
