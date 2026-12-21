"""Neu nova al mapa de la portada (sense Earth Engine).

Compara la capa de neu de l'última imatge (dades/neu/*.png) amb la de la imatge clara anterior i desa el contorn
de les zones que avui són neu i abans no ho eren: dades/neu_nova.json. La portada el dibuixa com una línia fina.

- La imatge anterior es guarda a dades/neu_previa/ (amb dades/neu_previa/previa.json): quan arriba una imatge nova,
  la d'abans (la que hi havia a l'últim commit) hi passa si era clara (>= 90 % de l'àrea visible, la mateixa regla
  que el comparador «Abans i ara» d'actualitza_neu.py). Si no era clara, es manté la clara d'abans.
- «Neu nova» = píxel de neu (neu o clapes) avui i lliure de neu, ben vist (sense núvol), a la imatge anterior.
  Es treuen els píxels a l'ombra a qualsevol de les dues dates (vessant de cara a l'ombra o ombra projectada pel
  relleu, amb el sol de l'hora de pas de Sentinel-2 i el relleu de dades/relleu): a l'ombra la detecció de neu
  canvia molt d'un dia a l'altre i donaria «neu nova» falsa als obacs. Es treuen també les franges estretes de les vores (obertura de 2 píxels, ~40 m: el desplaçament entre imatges i la
  barreja de píxels a la vora del mantell no són neu nova) i les taques de menys de MIN_HA hectàrees.
- Només si totes dues capes són de la mateixa versió de la màscara (mm) i com a molt a MAX_DIES dies.

Ús: python scripts/neu_nova.py   (després d'actualitza_neu.py; fa servir git per llegir la capa de l'últim commit)
"""
import io
import json
import math
import os
import shutil
import subprocess
from datetime import date

import numpy as np
from PIL import Image
from scipy import ndimage
from skimage import measure

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
F_ACTUAL = os.path.join(ARREL, 'dades', 'actual.json')
F_SERIE = os.path.join(ARREL, 'dades', 'serie.json')
D_PREVIA = os.path.join(ARREL, 'dades', 'neu_previa')
F_PREVIA = os.path.join(D_PREVIA, 'previa.json')
F_SORTIDA = os.path.join(ARREL, 'dades', 'neu_nova.json')
MIN_VISIBLE = 90      # % visible perquè la imatge anterior compti com a clara (ABANS_MIN_VISIBLE d'actualitza_neu.py)
MAX_DIES = 21         # separació màxima entre les dues imatges (ABANS_MAX_DIES)
MIN_HA = 10           # taques més petites no es dibuixen
OBERTURA = 2          # radi (píxels) de l'obertura que treu les franges de les vores
HORA_PAS = 10 + 40 / 60   # hora UTC aproximada de pas de Sentinel-2 pel Pirineu català
MIN_INCIDENCIA = 0.2      # cosinus de l'angle d'incidència del sol: per sota, el vessant és a l'ombra (o gairebé)
VERSIO = 1
D_RELLEU = os.path.join(ARREL, 'dades', 'relleu')


def disc(r):
    y, x = np.ogrid[-r:r + 1, -r:r + 1]
    return x * x + y * y <= r * r


def sol(data, hora_utc, lat, lon):
    """Elevació i azimut del sol (graus), fórmules de la NOAA (Spencer 1971)."""
    g = 2 * math.pi / 365 * (date.fromisoformat(data).timetuple().tm_yday - 1 + (hora_utc - 12) / 24)
    decl = (0.006918 - 0.399912 * math.cos(g) + 0.070257 * math.sin(g) - 0.006758 * math.cos(2 * g)
            + 0.000907 * math.sin(2 * g) - 0.002697 * math.cos(3 * g) + 0.00148 * math.sin(3 * g))
    eqt = 229.18 * (0.000075 + 0.001868 * math.cos(g) - 0.032077 * math.sin(g) - 0.014615 * math.cos(2 * g)
                    - 0.040849 * math.sin(2 * g))
    ha = math.radians((hora_utc * 60 + eqt + 4 * lon) / 4 - 180)
    la = math.radians(lat)
    el = 90 - math.degrees(math.acos(math.sin(la) * math.sin(decl) + math.cos(la) * math.cos(decl) * math.cos(ha)))
    az = math.degrees(math.atan2(math.sin(ha), math.cos(ha) * math.sin(la) - math.tan(decl) * math.cos(la))) + 180
    return el, az


def relleu():
    """Altituds de dades/relleu (Copernicus GLO-30, 1 segon d'arc) i l'índex de la graella."""
    idx = llegeix(os.path.join(D_RELLEU, 'index.json'))
    W, H, P = idx['ample'], idx['alt'], idx['peca']
    dem = np.zeros((H, W), np.float32)
    for k in idx['peces']:
        f, c = map(int, k.split('_'))
        a = np.asarray(Image.open(os.path.join(D_RELLEU, 'r_%s.webp' % k)).convert('RGB')).astype(np.float32)
        h, w = min(P, H - f * P), min(P, W - c * P)
        dem[f * P:f * P + h, c * P:c * P + w] = (a[..., 0] * 256 + a[..., 1])[:h, :w]
    return dem, idx


def ombra(dem, idx, data):
    """Píxels del relleu a l'ombra a l'hora de pas: vessant girat (incidència < MIN_INCIDENCIA) o ombra projectada."""
    lat = idx['nord'] - dem.shape[0] * idx['pas_lat'] / 2
    el, az = sol(data, HORA_PAS, lat, idx['oest'] + dem.shape[1] * idx['pas_lon'] / 2)
    dy = idx['pas_lat'] * 111320
    dx = idx['pas_lon'] * 111320 * math.cos(math.radians(lat))
    gy, gx = np.gradient(dem, dy, dx)                       # gy cap al sud (les files creixen cap al sud)
    se, ce = math.sin(math.radians(el)), math.cos(math.radians(el))
    sx, sy = ce * math.sin(math.radians(az)), ce * math.cos(math.radians(az))
    inc = (-gx * sx + gy * sy + se) / np.sqrt(gx * gx + gy * gy + 1)
    d2 = dem[::2, ::2]                                     # ombra projectada a 60 m (prou per a 15 km de raig)
    h2, w2 = d2.shape
    tg = math.tan(math.radians(el))
    tapat = np.zeros(d2.shape, bool)
    for k in range(1, 301):                                # raigs de 50 m en 50 m fins a 15 km
        dist = k * 50.0
        cj = int(round(dist * math.sin(math.radians(az)) / (2 * dx)))
        ci = int(round(-dist * math.cos(math.radians(az)) / (2 * dy)))
        i0, i1, j0, j1 = max(0, -ci), min(h2, h2 - ci), max(0, -cj), min(w2, w2 - cj)
        if i0 >= i1 or j0 >= j1:
            break
        tapat[i0:i1, j0:j1] |= (d2[i0 + ci:i1 + ci, j0 + cj:j1 + cj] - d2[i0:i1, j0:j1]) > dist * tg
    tapat = np.repeat(np.repeat(tapat, 2, 0), 2, 1)[:dem.shape[0], :dem.shape[1]]
    return ndimage.binary_dilation((inc < MIN_INCIDENCIA) | tapat, structure=disc(1))


def llegeix(cami, defecte=None):
    try:
        with open(cami, encoding='utf-8') as f:
            return json.load(f)
    except (OSError, ValueError):
        return defecte


def git_show(rel):
    try:
        return subprocess.run(['git', 'show', 'HEAD:' + rel], cwd=ARREL, capture_output=True, check=True).stdout
    except (subprocess.CalledProcessError, OSError):
        return None


def dies(a, b):
    return (date.fromisoformat(b) - date.fromisoformat(a)).days


def classes(font):
    """(neu, sense_dada) d'una peça: neu = neu o clapes; sense_dada = núvol / possible neu (groc)."""
    a = np.asarray(Image.open(font).convert('RGBA'))
    r, b, al = a[..., 0].astype(np.int16), a[..., 2].astype(np.int16), a[..., 3]
    vist = al >= 20
    neu = vist & (b > 150)                      # blau fosc (neu) i blau clar (clapes)
    nuvol = vist & (r > 200) & (b < 120)        # groc
    return neu, nuvol


def desa_previa(mapa_vell, serie):
    """Si l'últim commit tenia una imatge d'una altra data i era clara, les seves peces passen a ser la «prèvia»."""
    visibles = {r['data']: r.get('visible', 0) for r in (serie or {}).get('dies', [])}
    data = mapa_vell.get('data')
    parts = ((mapa_vell.get('capes') or {}).get('neu_parts')) or []
    if not data or not parts or visibles.get(data, 0) < MIN_VISIBLE:
        return False
    peces = []
    for p in parts:
        dades = git_show(p['fitxer'])
        if dades is None:
            return False
        peces.append((p, dades))
    if os.path.isdir(D_PREVIA):
        shutil.rmtree(D_PREVIA)
    os.makedirs(D_PREVIA)
    noves = []
    for p, dades in peces:
        rel = 'dades/neu_previa/' + os.path.basename(p['fitxer'])
        with open(os.path.join(ARREL, rel), 'wb') as f:
            f.write(dades)
        noves.append({'fitxer': rel, 'limits': p['limits']})
    with open(F_PREVIA, 'w', encoding='utf-8') as f:
        json.dump({'data': data, 'mm': mapa_vell.get('mm'), 'visible': visibles.get(data), 'neu_parts': noves}, f,
                  ensure_ascii=False, indent=1)
    print('Imatge prèvia per a la neu nova: %s' % data)
    return True


def mosaic(parts, obre):
    """Enganxa les peces (totes tallades en Web Mercator amb la mateixa mida) en una sola matriu, nord a dalt."""
    files = sorted({p['limits'][0][0] for p in parts})
    cols = sorted({p['limits'][0][1] for p in parts})
    graella = {}
    for p in parts:
        graella[(files.index(p['limits'][0][0]), cols.index(p['limits'][0][1]))] = obre(p['fitxer'])
    alt = {f: next(v[0].shape[0] for k, v in graella.items() if k[0] == f) for f in range(len(files))}
    ample = {c: next(v[0].shape[1] for k, v in graella.items() if k[1] == c) for c in range(len(cols))}
    res = []
    for i in range(2):
        filera = []
        for f in reversed(range(len(files))):
            filera.append(np.hstack([graella[(f, c)][i] if (f, c) in graella else np.zeros((alt[f], ample[c]), bool)
                                     for c in range(len(cols))]))
        res.append(np.vstack(filera))
    return res


def merc_y(lat):
    return math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))


def lat_merc(y):
    return math.degrees(2 * math.atan(math.exp(y)) - math.pi / 2)


def main():
    actual = llegeix(F_ACTUAL) or {}
    mapa = actual.get('mapa') or {}
    parts = (mapa.get('capes') or {}).get('neu_parts') or []
    vell = json.loads(git_show('dades/actual.json') or b'{}').get('mapa') or {}
    if vell.get('data') and mapa.get('data') and vell['data'] < mapa['data']:
        desa_previa(vell, llegeix(F_SERIE))
    previa = llegeix(F_PREVIA)
    res = {'v': VERSIO, 'data': mapa.get('data'), 'des_de': None, 'linies': []}
    feta = llegeix(F_SORTIDA) or {}
    if (feta.get('v') == VERSIO and feta.get('data') == mapa.get('data') and previa
            and feta.get('des_de') == previa.get('data')):
        print('Neu nova: ja feta per al %s.' % mapa.get('data'))
        return
    ok = (previa and parts and mapa.get('data') and previa.get('data') and previa['data'] < mapa['data']
          and dies(previa['data'], mapa['data']) <= MAX_DIES and previa.get('mm') == mapa.get('mm')
          and len(previa.get('neu_parts') or []) == len(parts))
    if not ok:
        print('Neu nova: no hi ha cap imatge clara anterior comparable.')
    else:
        try:
            ara, _ = mosaic(parts, lambda f: classes(os.path.join(ARREL, f)))
            abans, nuvol = mosaic(previa['neu_parts'], lambda f: classes(os.path.join(ARREL, f)))
        except (OSError, KeyError, ValueError, StopIteration) as e:
            print('Neu nova: no es poden llegir les capes (%s).' % e)
            ara = None
        if ara is not None and ara.shape == abans.shape:
            s, w = mapa['limits'][0]
            n, e = mapa['limits'][1]
            h, amp = ara.shape
            px_m = (e - w) * 111320 * math.cos(math.radians((s + n) / 2)) / amp      # mida del píxel (m)
            nova = ara & ~abans & ~nuvol
            if nova.any():
                dem, idx = relleu()
                om = ombra(dem, idx, previa['data']) | ombra(dem, idx, mapa['data'])
                lons = w + (e - w) * (np.arange(amp) + 0.5) / amp
                ys = merc_y(n) + (merc_y(s) - merc_y(n)) * (np.arange(h) + 0.5) / h
                lats = np.degrees(2 * np.arctan(np.exp(ys)) - np.pi / 2)
                jj = np.clip(((lons - idx['oest']) / idx['pas_lon']).astype(int), 0, dem.shape[1] - 1)
                ii = np.clip(((idx['nord'] - lats) / idx['pas_lat']).astype(int), 0, dem.shape[0] - 1)
                nova &= ~om[ii][:, jj]
            nova = ndimage.binary_opening(nova, structure=disc(OBERTURA))
            etiq, nt = ndimage.label(nova)
            if nt:
                mides = np.bincount(etiq.ravel())
                min_px = MIN_HA * 10000 / px_m ** 2
                bones = mides >= min_px
                bones[0] = False
                nova = bones[etiq]
            ha = float(nova.sum()) * px_m ** 2 / 10000
            # Contorn suau: la màscara una mica difuminada, tallada al 50 % (no fa escales de píxel)
            suau = ndimage.gaussian_filter(np.pad(nova, 2).astype(np.float32), 1.2)
            y0, y1 = merc_y(n), merc_y(s)
            linies = []
            for c in measure.find_contours(suau, 0.5):
                c = measure.approximate_polygon(c, tolerance=0.6)
                if len(c) < 4:
                    continue
                linies.append([[round(lat_merc(y0 + (y1 - y0) * (r - 2) / h), 5), round(w + (e - w) * (q - 2) / amp, 5)]
                               for r, q in c])
            res.update({'des_de': previa['data'], 'ha': round(ha), 'linies': linies})
            print('Neu nova des del %s: %d ha, %d contorns.' % (previa['data'], ha, len(linies)))
    with open(F_SORTIDA, 'w', encoding='utf-8') as f:
        json.dump(res, f, ensure_ascii=False, separators=(',', ':'))


if __name__ == '__main__':
    main()
