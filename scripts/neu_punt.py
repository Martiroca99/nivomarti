#!/usr/bin/env python3
"""
Motor de neu per píxel: el calendari habitual de la neu a cada punt i el mapa «On falta la neu».

No fa servir Earth Engine: només llegeix els fotogrames setmanals del timelapse que el web ja té
(dades/timelapse/index.json i dades/timelapse/AAAA/<diumenge>_hd.png, 2000 x 1146 px, EPSG:3857).
Cal numpy i Pillow (requirements.txt). Tarda uns 10-20 s.

Ús: python scripts/neu_punt.py            (no reescriu res si els fotogrames setmanals no han canviat)
    python scripts/neu_punt.py --forca    (ho torna a calcular igualment)

ENTRADA I CLASSIFICACIÓ DE CADA PÍXEL
  Cada fotograma setmanal (diumenge, de novembre a maig) és l'última observació clara (sense núvol, Cloud Score+)
  de cada píxel Sentinel-2 dels 14 dies anteriors, classificada com a neu amb NDSI >= 0,5 (el mateix criteri que
  el mapa del dia, scripts/actualitza_neu.py). Els fotogrames «ara» (scripts/timelapse_ara.py) no es fan servir per al
  calendari; per a «On falta la neu» s'usa el de la imatge del mapa de la portada (dades/actual.json), perquè les dues
  coincideixin, comparat amb el fotograma setmanal més proper (±4 dies) de cada temporada completa.
  Colors del PNG:  neu = (29, 78, 216) amb alfa >= 128  ·  no vist (núvol tots 14 dies) = groc (250, 204, 21) amb
  alfa >= 70 (l'alfa normal és 140)  ·  qualsevol altra cosa = sense neu (dins l'àmbit) o fora de l'àmbit.
  L'àmbit són les 7 zones de dades/zones.geojson (rasteritzades a la mateixa graella).
  Si un fotograma no té versió HD, es fa servir la normal (1000 px) ampliada x2 (veí més proper).
  Per a la graella de 1000 x 573 (calendari), cada píxel agrupa 2 x 2 píxels HD per majoria; en cas d'empat,
  neu > no vist > sense neu (2 de 4 píxels amb neu = neu, com el llindar del 50 %).

1) CALENDARI (dades/neu_punt/calendari.png i calendari_rang.png, 1000 x 573, RGB opac, PNG sense pèrdua)
  Setmanes comptades des de l'1 de novembre: setmana i = del (1-nov + 7·i) als 6 dies següents (0..30). Cada
  fotograma va a la setmana de la seva data. Només temporades completes (de l'1-oct a l'1-juny ja passat).
  Per a cada píxel i temporada:
    · els forats de «no vist» (o setmanes sense fotograma) entre dues setmanes amb neu compten com a neu si
      fan <= 2 setmanes; si són més llargs, no compten (ni com a neu ni com a sense neu);
    · temporada vàlida si el píxel es veu (neu o sense neu) en >= 60 % dels fotogrames d'aquella temporada;
    · primera neu = primera setmana amb neu; última = última setmana amb neu; durada = setmanes amb neu.
  calendari.png:  R = mediana de la primera setmana amb neu, G = mediana de l'última (totes dues només entre les
    temporades vàlides que van tenir neu), B = mediana de setmanes amb neu (totes les temporades vàlides, amb els
    zeros). Medianes arrodonides a l'enter (,5 cap amunt).
    254 als tres canals = menys de 5 temporades vàlides («poques dades»).
    255 als tres canals = cap temporada vàlida amb neu, o fora de l'àmbit.
  calendari_rang.png: R = mínim de setmanes amb neu, G = màxim (entre les temporades vàlides; 254 si n'hi ha < 5),
    B = nombre de temporades vàlides. Fora de l'àmbit, 255 als tres canals.

2) ON FALTA LA NEU (dades/neu_punt/anomalia_hd.png 2000 x 1146 i anomalia.png 1000 x 573, PNG de paleta transparent)
  d = l'últim fotograma setmanal de la temporada en curs. Per a cada temporada completa, el fotograma amb el dia
  de temporada (dies des de l'1-oct) més proper al de d, dins de ±4 dies. Freqüència de neu en aquell píxel =
  setmanes amb neu / setmanes vist en aquests fotogrames (cal haver-lo vist >= 5 vegades; sense omplir forats).
    falta neu        = sense neu a d (vist) i freqüència >= 0,75 (7 de 9 temporades)        taronja #f97316
    neu poc habitual = neu a d i freqüència <= 0,25                                       lila    #a855f7
    neu com sempre   = neu a d i freqüència >= 0,5                                        blau    #1d4ed8
    no vist avui     = núvol a d (dins l'àmbit)                                           gris semitransparent
    la resta         = transparent
  index.json desa els km² de cada classe per zona i per a tot l'àmbit (píxels HD; mida del píxel en Web Mercator
  multiplicada per cos²(latitud) de la fila), i també «habitual_km2»: on hi sol haver neu (freqüència >= 0,75) i avui
  es veu el terra, perquè es pugui dir «hi falta neu a X km² dels Y on gairebé sempre n'hi ha».

3) VALIDACIÓ (dades/neu_punt/validacio.json) amb el gruix de neu de les estacions XEMA
  (dades/validacio_parelles.csv i coordenades a dades/validacio.json). Per a cada estació dins l'àmbit i temporada
  completa: les setmanes amb fotograma on l'estació té gruix aquell mateix dia (o a ±1 dia); setmana amb neu a
  l'estació = gruix >= 5 cm; al píxel = neu (amb els forats curts omplerts, com al calendari) al píxel de 1000 px de
  l'estació. Cal >= 80 % de les setmanes amb dada de l'estació i temporada vàlida al píxel. Es comparen les dues
  durades sobre les mateixes setmanes: biaix (píxel - estació), error absolut mitjà i correlació de Pearson.

LIMITACIONS (escrites també a com-funciona.html#neu-punt)
  · Només 9 temporades (2017-18 a 2025-26): «habitual» vol dir «en aquestes 9», no una climatologia de 30 anys.
  · Resolució setmanal: cada setmana és l'última observació clara de 14 dies, així que la data d'una nevada o d'una
    fusió té un error de fins a ±7 dies (o més si va estar ennuvolat), i la neu d'un sol dia es pot perdre.
  · Els fotogrames comencen cap al 5-12 de novembre i acaben a finals de maig: una primera neu a la setmana 0-1 o
    una última neu a la setmana 29-30 poden ser anteriors o posteriors (dada tallada).
  · Núvol persistent: els forats de més de 2 setmanes no es compten, i la durada pot quedar curta.
  · El llindar de neu és NDSI 0,5 (fotogrames de scripts/timelapse_neu.py). Si mai es canvia el llindar, s'han de
    refer tots els fotogrames del timelapse (timelapse.yml amb «forca») abans de tornar a calcular això.
  · Bosc dens, ombres de muntanya a l'hivern i neu molt prima poden no detectar-se; píxel de ~145 m (calendari) i
    ~72 m (anomalia): no és la neu d'un punt exacte.
  · L'anomalia compara una sola setmana amb 9 setmanes (una per temporada): és descriptiva, no una prova estadística.
"""
import argparse
import csv
import datetime as dt
import hashlib
import json
import math
import os
import sys
import warnings

import numpy as np
from PIL import Image, ImageDraw

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
F_INDEX = os.path.join(ARREL, 'dades', 'timelapse', 'index.json')
F_ZONES = os.path.join(ARREL, 'dades', 'zones.geojson')
F_PARELLES = os.path.join(ARREL, 'dades', 'validacio_parelles.csv')
F_VALIDACIO = os.path.join(ARREL, 'dades', 'validacio.json')
DIR = os.path.join(ARREL, 'dades', 'neu_punt')
VERSIO = 1                 # augmenta-la per tornar-ho a calcular tot encara que els fotogrames no hagin canviat
SETMANES = 31              # 0..30 des de l'1 de novembre
FORAT_MAX = 2              # setmanes no vistes entre dues amb neu que compten com a neu
VIST_MIN = 0.6             # fracció de fotogrames vistos perquè una temporada compti per al píxel
TEMP_MIN = 5               # temporades vàlides per donar una mediana
ANOM_DIES = 4              # ± dies de temporada per triar el fotograma comparable de cada temporada
ANOM_VIST_MIN = 5
FALTA_MIN = 0.75
POC_MAX = 0.25
SEMPRE_MIN = 0.5
GRUIX_CM = 5
VAL_COBERTURA = 0.8
NEU_RGB = (29, 78, 216)
POC, CAP = 254, 255
TOT = "Tota l'àrea"
COLORS = {  # índex de paleta: (R, G, B, alfa)
    0: (0, 0, 0, 0),
    1: (249, 115, 22, 235),    # falta neu (#f97316)
    2: (168, 85, 247, 235),    # neu poc habitual (#a855f7)
    3: (29, 78, 216, 215),     # neu com sempre (#1d4ed8, el blau de la neu del web)
    4: (100, 116, 139, 110),   # no vist avui (gris semitransparent)
}
CLASSES = {1: 'falta', 2: 'poc_habitual', 3: 'com_sempre', 4: 'no_vist'}
NEU, NV, SENSE = 1, -1, 0


def llegeix(f):
    try:
        with open(f, encoding='utf-8') as fh:
            return json.load(fh)
    except (OSError, ValueError):
        return None


def temporada_de(data):
    d = dt.date.fromisoformat(data)
    return d.year if d.month >= 10 else d.year - 1


def setmana(data, t):
    return (dt.date.fromisoformat(data) - dt.date(t, 11, 1)).days // 7


def dia_temporada(data, t):
    return (dt.date.fromisoformat(data) - dt.date(t, 10, 1)).days


def merc_y(lat):
    return math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))


def lat_de_y(y):
    return math.degrees(2 * math.atan(math.exp(y)) - math.pi / 2)


# ------------------------------------------------------------------ lectura dels fotogrames
def classes_png(ruta, mida_hd):
    """Classe de cada píxel HD: 1 neu, -1 no vist, 0 sense neu o fora. Si el PNG és de 1000 px, s'amplia x2."""
    im = Image.open(ruta)
    if im.mode == 'P':
        idx = np.asarray(im)
        pal = np.array((im.getpalette() or [])[:768] + [0] * (768 - len((im.getpalette() or [])[:768])), dtype=np.int16).reshape(256, 3)
        tr = im.info.get('transparency')
        alfa = np.full(256, 255, dtype=np.int16)
        if isinstance(tr, (bytes, bytearray)):
            alfa[:len(tr)] = np.frombuffer(bytes(tr), dtype=np.uint8)
        elif isinstance(tr, int):
            alfa[tr] = 0
        es_neu = (pal[:, 0] == NEU_RGB[0]) & (pal[:, 1] == NEU_RGB[1]) & (pal[:, 2] == NEU_RGB[2]) & (alfa >= 128)
        es_nv = (pal[:, 0] > 200) & (pal[:, 1] > 170) & (pal[:, 2] < 90) & (alfa >= 70)
        lut = np.zeros(256, dtype=np.int8)
        lut[es_nv] = NV
        lut[es_neu] = NEU
        c = lut[idx]
    else:
        a = np.asarray(im.convert('RGBA')).astype(np.int16)
        c = np.zeros(a.shape[:2], dtype=np.int8)
        c[(a[..., 0] > 200) & (a[..., 1] > 170) & (a[..., 2] < 90) & (a[..., 3] >= 70)] = NV
        c[(a[..., 0] == NEU_RGB[0]) & (a[..., 1] == NEU_RGB[1]) & (a[..., 2] == NEU_RGB[2]) & (a[..., 3] >= 128)] = NEU
    W, H = mida_hd
    if c.shape != (H, W):
        if c.shape[0] * 2 == H and c.shape[1] * 2 == W:
            c = np.repeat(np.repeat(c, 2, axis=0), 2, axis=1)
        else:
            c = np.asarray(Image.fromarray(c.view(np.uint8)).resize((W, H), Image.NEAREST)).view(np.int8)
    return c


def majoria(c):
    """2 x 2 píxels HD -> 1 píxel. Empat: neu > no vist > sense neu."""
    H, W = c.shape
    b = c.reshape(H // 2, 2, W // 2, 2)
    n_neu = (b == NEU).sum(axis=(1, 3))
    n_nv = (b == NV).sum(axis=(1, 3))
    n_sn = 4 - n_neu - n_nv
    out = np.zeros(n_neu.shape, dtype=np.int8)
    out[(n_nv >= n_sn) & (n_nv > 0)] = NV
    out[n_neu >= np.maximum(n_nv, n_sn)] = NEU
    return out


def ruta_fotograma(f):
    hd = f.get('hd')
    if hd and os.path.exists(os.path.join(ARREL, hd)):
        return os.path.join(ARREL, hd)
    return os.path.join(ARREL, f['f'])


# ------------------------------------------------------------------ zones
def rasteritza_zones(zones, limits, mida):
    """Matriu (H, W) amb 0 = fora i k+1 = zona k (ordre de zones.geojson)."""
    W, H = mida
    (s, w), (n, e) = limits
    yn, ys = merc_y(n), merc_y(s)
    im = Image.new('L', (W, H), 0)
    dr = ImageDraw.Draw(im)

    def px(c):
        lon, lat = c[0], c[1]
        return ((lon - w) / (e - w) * W, (yn - merc_y(lat)) / (yn - ys) * H)

    noms = []
    for k, f in enumerate(zones['features']):
        noms.append(f['properties']['nom'])
        g = f['geometry']
        pols = [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']
        for pol in pols:
            dr.polygon([px(c) for c in pol[0]], fill=k + 1)
            for forat in pol[1:]:
                dr.polygon([px(c) for c in forat], fill=0)
    return np.asarray(im), noms


def area_fila_km2(limits, mida):
    """Superfície real (km²) d'un píxel de cada fila: costat en Web Mercator x cos(latitud) als dos eixos."""
    W, H = mida
    (s, w), (n, e) = limits
    R = 6378137.0
    yn, ys = merc_y(n), merc_y(s)
    dx = math.radians(e - w) * R / W
    dy = (yn - ys) * R / H
    files = np.arange(H) + 0.5
    lat = np.array([lat_de_y(yn - (yn - ys) * f / H) for f in files])
    return dx * dy * np.cos(np.radians(lat)) ** 2 / 1e6


# ------------------------------------------------------------------ calendari
def omple_forats(st):
    """st: (31, H, W) amb 1 neu, 0 sense neu, -1 no vist/sense fotograma. Forats <= FORAT_MAX entre neu -> neu."""
    out = st.copy()
    S = st.shape[0]
    neu = st == NEU
    nv = st == NV
    for L in range(1, FORAT_MAX + 1):
        for w in range(0, S - L - 1):
            m = neu[w] & neu[w + L + 1]
            for k in range(1, L + 1):
                m = m & nv[w + k]
            if m.any():
                for k in range(1, L + 1):
                    out[w + k][m] = NEU
    return out


def temporada_pixels(fotos, t, mida_hd, ambit):
    """Resum d'una temporada a 1000 px: vàlida, durada, primera i última setmana, i l'estat setmanal omplert."""
    W, H = mida_hd[0] // 2, mida_hd[1] // 2
    st = np.full((SETMANES, H, W), NV, dtype=np.int8)
    n = 0
    for f in fotos:
        i = setmana(f['d'], t)
        if not 0 <= i < SETMANES:
            continue
        st[i] = majoria(classes_png(ruta_fotograma(f), mida_hd))
        n += 1
    st[:, ~ambit] = NV
    vist = (st != NV).sum(axis=0)
    om = omple_forats(st)
    neu = om == NEU
    durada = neu.sum(axis=0).astype(np.uint8)
    te = durada > 0
    primera = np.where(te, neu.argmax(axis=0), CAP).astype(np.uint8)
    ultima = np.where(te, SETMANES - 1 - neu[::-1].argmax(axis=0), CAP).astype(np.uint8)
    valida = (vist >= VIST_MIN * n) & ambit if n else np.zeros_like(ambit)
    return {'valida': valida, 'durada': durada, 'primera': primera, 'ultima': ultima, 'estat': om, 'n': n}


def mediana_arrod(v, m):
    """Mediana per píxel de v (T, H, W) on m és cert; NaN on no n'hi ha cap. Arrodoniment ,5 amunt."""
    x = np.where(m, v.astype(np.float32), np.nan)
    with warnings.catch_warnings():
        warnings.simplefilter('ignore', RuntimeWarning)
        med = np.nanmedian(x, axis=0)
    return np.floor(med + 0.5)


def calendari(resums, ambit):
    V = np.stack([r['valida'] for r in resums])
    D = np.stack([r['durada'] for r in resums])
    P = np.stack([r['primera'] for r in resums])
    U = np.stack([r['ultima'] for r in resums])
    nval = V.sum(axis=0)
    amb_neu = V & (D > 0)
    R = mediana_arrod(P, amb_neu)
    G = mediana_arrod(U, amb_neu)
    B = mediana_arrod(D, V)
    H, W = ambit.shape
    cal = np.full((H, W, 3), CAP, dtype=np.uint8)
    ok = ambit & (nval >= TEMP_MIN) & amb_neu.any(axis=0)
    cal[ok, 0] = R[ok]
    cal[ok, 1] = G[ok]
    cal[ok, 2] = B[ok]
    poques = ambit & (nval < TEMP_MIN)
    cal[poques] = POC
    rang = np.full((H, W, 3), CAP, dtype=np.uint8)
    Dm = np.where(V, D, 255).min(axis=0)
    DM = np.where(V, D, 0).max(axis=0)
    rang[ambit, 0] = np.where(nval[ambit] >= TEMP_MIN, Dm[ambit], POC)
    rang[ambit, 1] = np.where(nval[ambit] >= TEMP_MIN, DM[ambit], POC)
    rang[ambit, 2] = nval[ambit]
    return cal, rang, nval


# ------------------------------------------------------------------ anomalia
def anomalia(avui, passats, ambit):
    """avui: classes (H, W); passats: llista de classes dels fotogrames comparables. Retorna índexs de paleta."""
    vist = np.zeros(avui.shape, dtype=np.int16)
    neu = np.zeros(avui.shape, dtype=np.int16)
    for c in passats:
        vist += c != NV
        neu += c == NEU
    with np.errstate(divide='ignore', invalid='ignore'):
        freq = np.where(vist > 0, neu / np.maximum(vist, 1), np.nan)
    prou = vist >= ANOM_VIST_MIN
    out = np.zeros(avui.shape, dtype=np.uint8)
    out[prou & (avui == SENSE) & (freq >= FALTA_MIN)] = 1
    out[prou & (avui == NEU) & (freq <= POC_MAX)] = 2
    out[prou & (avui == NEU) & (freq >= SEMPRE_MIN)] = 3
    out[avui == NV] = 4
    out[~ambit] = 0
    habitual = prou & (avui != NV) & (freq >= FALTA_MIN) & ambit
    return out, habitual


def desa_anomalia(cls, ruta):
    im = Image.frombytes('P', (cls.shape[1], cls.shape[0]), cls.tobytes())
    pal = []
    alfa = []
    for i in range(len(COLORS)):
        r, g, b, a = COLORS[i]
        pal += [r, g, b]
        alfa.append(a)
    im.putpalette(pal)
    im.save(ruta, format='PNG', optimize=True, transparency=bytes(alfa))


# ------------------------------------------------------------------ validació
def pearson(a, b):
    n = len(a)
    if n < 3:
        return None
    ma, mb = sum(a) / n, sum(b) / n
    sa = math.sqrt(sum((x - ma) ** 2 for x in a))
    sb = math.sqrt(sum((y - mb) ** 2 for y in b))
    if not sa or not sb:
        return None
    return sum((x - ma) * (y - mb) for x, y in zip(a, b)) / (sa * sb)


def valida(resums, temporades, fotos_t, limits, mida, ambit):
    est = (llegeix(F_VALIDACIO) or {}).get('estacions') or []
    gruix = {}
    try:
        with open(F_PARELLES, encoding='utf-8') as fh:
            files_csv = csv.DictReader(fh)
            if 'codi_estacio' not in (files_csv.fieldnames or []):   # a les altres regions la comparació es fa a part, amb un altre format
                return None
            for r in files_csv:
                if r.get('gruix_cm') in ('', None):
                    continue
                gruix.setdefault(r['codi_estacio'], {})[r['data']] = float(r['gruix_cm'])
    except OSError:
        return None
    W, H = mida
    (s, w), (n, e) = limits
    yn, ys = merc_y(n), merc_y(s)
    parelles, per_est = [], []
    for es in est:
        X = int((es['lon'] - w) / (e - w) * W)
        Y = int((yn - merc_y(es['lat'])) / (yn - ys) * H)
        if not (0 <= X < W and 0 <= Y < H) or not ambit[Y, X]:
            continue
        g = gruix.get(es['codi']) or {}
        files = []
        for r, t in zip(resums, temporades):
            if not r['valida'][Y, X]:
                continue
            setm = []
            for f in fotos_t[t]:
                i = setmana(f['d'], t)
                if not 0 <= i < SETMANES:
                    continue
                d0 = dt.date.fromisoformat(f['d'])
                v = None
                for k in (0, -1, 1):
                    v = g.get((d0 + dt.timedelta(days=k)).isoformat())
                    if v is not None:
                        break
                if v is not None:
                    setm.append((i, v))
            if not fotos_t[t] or len(setm) < VAL_COBERTURA * len(fotos_t[t]):
                continue
            s_est = sum(1 for _, v in setm if v >= GRUIX_CM)
            s_pix = sum(1 for i, _ in setm if r['estat'][i, Y, X] == NEU)
            coinc = sum(1 for i, v in setm if (v >= GRUIX_CM) == (r['estat'][i, Y, X] == NEU))
            files.append({'temporada': t, 'setmanes': len(setm), 'estacio': s_est, 'pixel': s_pix,
                          'coincidencia': round(coinc / len(setm), 3)})
            parelles.append((s_est, s_pix, es['alt']))
        if files:
            per_est.append({'codi': es['codi'], 'nom': es['nom'], 'alt': es['alt'], 'lat': es['lat'], 'lon': es['lon'],
                            'pixel': [X, Y], 'temporades': files,
                            'biaix_setmanes': round(sum(f['pixel'] - f['estacio'] for f in files) / len(files), 2)})
    if not parelles:
        return None
    a = [p[0] for p in parelles]
    b = [p[1] for p in parelles]
    r = pearson(a, b)
    alt = [p for p in parelles if p[2] >= 2000]
    baix = [p for p in parelles if p[2] < 2000]

    def resum(ps):
        if not ps:
            return None
        x = [p[0] for p in ps]
        y = [p[1] for p in ps]
        rr = pearson(x, y)
        return {'n': len(ps), 'biaix_setmanes': round(sum(q - p for p, q in zip(x, y)) / len(ps), 2),
                'mae_setmanes': round(sum(abs(q - p) for p, q in zip(x, y)) / len(ps), 2),
                'r': round(rr, 3) if rr is not None else None,
                'mitjana_estacio': round(sum(x) / len(x), 1), 'mitjana_pixel': round(sum(y) / len(y), 1)}

    return {
        'versio': VERSIO,
        'metode': ("Setmanes amb neu al píxel de 1000 px de l'estació (forats <= %d setmanes omplerts) vs setmanes amb "
                   "gruix XEMA >= %d cm el dia del fotograma (o a ±1 dia), sobre les mateixes setmanes; temporades amb "
                   ">= %d %% de setmanes amb dada i vàlides al píxel.") % (FORAT_MAX, GRUIX_CM, round(VAL_COBERTURA * 100)),
        'global': resum(parelles),
        'estacions_2000m_o_mes': resum(alt),
        'estacions_sota_2000m': resum(baix),
        'r': round(r, 3) if r is not None else None,
        'estacions': per_est,
    }


# ------------------------------------------------------------------ principal
def data_mapa():
    """El dia de la imatge del mapa de la portada (dades/actual.json), o None."""
    return (llegeix(os.path.join(ARREL, 'dades', 'actual.json')) or {}).get('data')


def ruta_dia(data):
    """Què veia la imatge d'aquell dia i què no. Només a les altres regions (scripts/neu_regio.py)."""
    return os.path.join(ARREL, 'dades', 'timelapse', 'dies', '%s.png' % data)


def signatura(idx, completes, actual_t, dia=None):
    """Empremta del que fa canviar el resultat. dia: la imatge del mapa (data_mapa), perquè l'anomalia es refaci quan canvia."""
    fot, avui = [], []
    for t in completes + [actual_t]:
        for f in idx['temporades'].get(str(t), []):
            if f.get('ara'):        # el d'avui només compta per a la comparació de la temporada en curs, i s'hi ha de refer
                if dia and t == actual_t:
                    avui.append([f['d'], f.get('f'), f.get('hd'), f.get('neu_ha'), f.get('vist')])
                continue
            fot.append([f['d'], f.get('f'), f.get('hd'), f.get('neu_ha'), f.get('vist')])
    clau = [VERSIO, idx.get('limits'), idx.get('mida_hd'), fot] + ([avui, dia] if dia else [])
    if idx.get('v'):        # altres regions (scripts/neu_regio.py): un fotograma es pot refer amb el mateix nom, i cal mirar què hi ha a dins
        h = hashlib.md5()
        for f in fot + avui:
            with open(os.path.join(ARREL, f[2] or f[1]), 'rb') as fh:
                h.update(fh.read())
        if os.path.exists(ruta_dia(dia)):
            with open(ruta_dia(dia), 'rb') as fh:
                h.update(fh.read())
            clau.append('classes de la imatge')     # d'on surt la neu que es compara: si canvia, el web ha de baixar el mapa nou (?v=)
        clau.append(h.hexdigest())
    txt = json.dumps(clau, sort_keys=True)
    return hashlib.sha1(txt.encode('utf-8')).hexdigest()[:16]


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[1])
    ap.add_argument('--forca', action='store_true')
    arg = ap.parse_args()
    idx = llegeix(F_INDEX)
    zones = llegeix(F_ZONES)
    if not idx or not zones:
        print('Falta dades/timelapse/index.json o dades/zones.geojson: res a fer.')
        return 0
    avui = dt.date.today()
    tots = sorted(int(t) for t in idx['temporades'])
    completes = [t for t in tots if dt.date(t + 1, 6, 1) <= avui]
    actual_t = max(tots)
    if actual_t in completes:
        actual_t = None
    if len(completes) < TEMP_MIN:
        print('Calen almenys %d temporades completes.' % TEMP_MIN)
        return 0
    sig = signatura(idx, completes, actual_t, data_mapa() if actual_t is not None else None)
    vell = llegeix(os.path.join(DIR, 'index.json')) or {}
    if not arg.forca and vell.get('signatura') == sig:
        print('Els fotogrames setmanals no han canviat (%s): res a fer.' % sig)
        return 0

    limits = idx['limits']
    mida_hd = tuple(idx.get('mida_hd') or (idx['mida'][0] * 2, idx['mida'][1] * 2))
    mida = (mida_hd[0] // 2, mida_hd[1] // 2)
    zona_hd, noms = rasteritza_zones(zones, limits, mida_hd)
    zona_1k, _ = rasteritza_zones(zones, limits, mida)
    ambit_hd = zona_hd > 0
    ambit = zona_1k > 0
    fotos_t = {t: [f for f in idx['temporades'][str(t)] if not f.get('ara')] for t in completes}

    # 1) Calendari
    resums = [temporada_pixels(fotos_t[t], t, mida_hd, ambit) for t in completes]
    cal, rang, nval = calendari(resums, ambit)
    os.makedirs(DIR, exist_ok=True)
    Image.fromarray(cal, 'RGB').save(os.path.join(DIR, 'calendari.png'), format='PNG', optimize=True)
    Image.fromarray(rang, 'RGB').save(os.path.join(DIR, 'calendari_rang.png'), format='PNG', optimize=True)

    # 2) Anomalia de l'últim fotograma setmanal de la temporada en curs
    info_anom = None
    if actual_t is not None:
        # El mapa d'avui ha de ser el MATEIX que el de la portada (una sola veritat): el fotograma «ara» de la
        # imatge Sentinel-2 del dia (dades/actual.json), si n'hi ha; si no, l'últim fotograma visible (no «amaga»).
        dm = data_mapa()
        visibles = sorted([f for f in idx['temporades'][str(actual_t)] if not f.get('amaga')], key=lambda f: f['d'])
        del_dia = [f for f in visibles if f['d'] == dm]
        ara = sorted(del_dia, key=lambda f: not f.get('ara')) or [f for f in visibles if f['d'] <= (dm or '9999')]
        if ara:
            fd = ara[0] if del_dia else ara[-1]
            dd = dia_temporada(fd['d'], actual_t)
            triats, passats = {}, []
            for t in completes:
                millor = min(fotos_t[t], key=lambda f: abs(dia_temporada(f['d'], t) - dd), default=None)
                if millor and abs(dia_temporada(millor['d'], t) - dd) <= ANOM_DIES:
                    triats[str(t)] = millor['d']
                    passats.append(classes_png(ruta_fotograma(millor), mida_hd))
            # Altres regions: les classes de la imatge mateixa, amb la mateixa regla que les setmanes d'abans. El fotograma «ara» porta la
            # neu de la setmana anterior on la imatge no veia el terra i, en reduir-lo, els empats hi surten com a neu
            dia = ruta_dia(fd['d']) if fd.get('ara') else None
            avui_c = classes_png(dia if dia and os.path.exists(dia) else ruta_fotograma(fd), mida_hd)
            cls, habitual = anomalia(avui_c, passats, ambit_hd)
            desa_anomalia(cls, os.path.join(DIR, 'anomalia_hd.png'))
            cls1, _ = anomalia(majoria(avui_c), [majoria(c) for c in passats], ambit)
            desa_anomalia(cls1, os.path.join(DIR, 'anomalia.png'))
            af = area_fila_km2(limits, mida_hd)[:, None] * np.ones((1, mida_hd[0]))
            km2 = {}
            for k, nom in enumerate([TOT] + noms):
                m = ambit_hd if k == 0 else (zona_hd == k)
                fila = {CLASSES[c]: round(float(af[m & (cls == c)].sum()), 1) for c in CLASSES}
                fila['habitual'] = round(float(af[m & habitual].sum()), 1)
                fila['neu_avui'] = round(float(af[m & (avui_c == NEU)].sum()), 1)
                fila['ambit'] = round(float(af[m].sum()), 1)
                km2[nom] = fila
            info_anom = {'data': fd['d'], 'temporada': actual_t, 'dia_temporada': dd, 'comparats': triats,
                         'n_temporades': len(passats), 'km2': km2}

    # 3) Validació amb XEMA
    val = valida(resums, completes, fotos_t, limits, mida, ambit)
    if val:
        with open(os.path.join(DIR, 'validacio.json'), 'w', encoding='utf-8') as fh:
            json.dump(val, fh, ensure_ascii=False, indent=1)

    ref = dt.date(2025, 11, 1)
    out = {
        'versio': VERSIO,
        'generat': dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
        'signatura': sig,
        'limits': limits,
        'projeccio': 'EPSG:3857',
        'mida': list(mida),
        'mida_hd': list(mida_hd),
        'setmanes': [(ref + dt.timedelta(days=7 * i)).strftime('%m-%d') for i in range(SETMANES)],
        'temporades': completes,
        'fotogrames': {str(t): len(fotos_t[t]) for t in completes},
        'fotograma_actual': info_anom['data'] if info_anom else None,
        'regla': {
            'neu': 'NDSI >= 0,5 a l\'última observació clara dels 14 dies anteriors (fotogrames del timelapse)',
            'setmana': 'dies des de l\'1 de novembre / 7 (0..30)',
            'forats': 'setmanes no vistes entre dues amb neu compten com a neu si el forat és <= %d setmanes' % FORAT_MAX,
            'temporada_valida': 'píxel vist en >= %d %% dels fotogrames de la temporada' % round(VIST_MIN * 100),
            'temporades_min': TEMP_MIN,
            'agregacio': '2 x 2 píxels HD per majoria (empat: neu > no vist > sense neu)',
            'calendari': 'R = mediana primera setmana amb neu, G = mediana última, B = mediana de setmanes amb neu; '
                         '254 = poques dades (< %d temporades vàlides); 255 = cap temporada amb neu o fora de l\'àmbit' % TEMP_MIN,
            'calendari_rang': 'R = mínim de setmanes amb neu, G = màxim (254 si < %d temporades), B = temporades vàlides; '
                              '255 = fora de l\'àmbit' % TEMP_MIN,
            'anomalia': ('freqüència = setmanes amb neu / vist en el fotograma més proper (±%d dies de temporada) de cada '
                         'temporada completa (>= %d vist); falta = sense neu i freq >= %.2f; poc habitual = neu i freq <= %.2f; '
                         'com sempre = neu i freq >= %.2f') % (ANOM_DIES, ANOM_VIST_MIN, FALTA_MIN, POC_MAX, SEMPRE_MIN),
        },
        'colors_anomalia': {CLASSES[c]: '#%02x%02x%02x' % COLORS[c][:3] for c in CLASSES},
        'pixels_calendari': {
            'amb_mediana': int(((cal[..., 2] < POC)).sum()),
            'poques_dades': int((cal[..., 0] == POC).sum()),
            'ambit': int(ambit.sum()),
        },
        'anomalia': info_anom,
        'validacio': ({'r': val['r'], 'global': val['global']} if val else None),
    }
    with open(os.path.join(DIR, 'index.json'), 'w', encoding='utf-8') as fh:
        json.dump(out, fh, ensure_ascii=False, indent=1)
    print('Calendari: %d píxels amb mediana, %d amb poques dades.' % (out['pixels_calendari']['amb_mediana'], out['pixels_calendari']['poques_dades']))
    if info_anom:
        k = info_anom['km2'][TOT]
        print('Anomalia %s: falta neu %.0f km² (de %.0f on gairebé sempre n\'hi ha), poc habitual %.0f km², com sempre %.0f km².' % (
            info_anom['data'], k['falta'], k['habitual'], k['poc_habitual'], k['com_sempre']))
    if val:
        print('Validació XEMA: %s' % json.dumps(val['global']))
    return 0


if __name__ == '__main__':
    sys.exit(main())
