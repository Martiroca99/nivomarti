#!/usr/bin/env python3
"""Foto sense neu dels cims de Catalunya, per al fons del mapa 3D: img/foto-neta/.

L'ortofoto vigent de l'ICGC (vol del 2025) té neu vella en molts cims (Besiberri, Colomers, Pica d'Estats...), i sota la neu del dia
semblava neu d'avui. La del 2019, també de l'ICGC i de 25 cm, es va fer gairebé sense neu i amb el sol alt (la del 2023, que hi havia abans, és de tardor i
les parets hi surten negres). Aquí es mira on la vigent en té i, només allà, es posa la del 2019 amb els tons igualats i la vora esvaïda. No es retoca res: tot són píxels d'una foto o de l'altra, i la neu del dia és una altra capa.

    img/foto-neta/{z}/{x}/{y}.webp   zooms 8 a 12, 512 píxels (14 m); l'opacitat diu on es posa
    img/foto-neta/neta.json          {"llista": {z: ["x/y"]}, "to": taules de tons R, G, B}

De més a prop, el mapa demana l'ortofoto del 2019 al servei de l'ICGC i hi aplica la mateixa taula i la mateixa opacitat (tesselaNeta, a
neu3d-tesseles.js).

    python scripts/foto_neta.py <carpeta de treball>     (uns 1.500 fitxers, 150 MB; només s'ha de refer si l'ICGC canvia l'ortofoto vigent)
"""
import json
import math
import os
import shutil
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from multiprocessing import Pool

import numpy as np
from PIL import Image
from scipy import ndimage as nd

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DESTI, RELLEU = os.path.join(ARREL, 'img', 'foto-neta'), os.path.join(ARREL, 'dades', 'relleu')
ICGC = 'https://geoserveis.icgc.cat/servei/catalunya/'
VIGENT = ICGC + 'mapa-base/wmts/orto/MON3857NW/14/%d/%d.png'
NETA = ICGC + ('orto-territorial/wms?service=WMS&version=1.1.1&request=GetMap&layers=ortofoto_25cm_color_2019&styles=&srs=EPSG:3857'
               '&bbox=%f,%f,%f,%f&width=512&height=512&format=image/png&transparent=true')
# Oest, sud, est, nord: d'Aran a la Pica d'Estats, repassat a ull. Més a l'est i al sud (Puigmal, Vallter, Cadí, Pedraforca) la foto vigent no en
# porta, i el que hi és clar és calcària
MARC = (0.64, 42.45, 1.50, 42.88)
M, N = 20037508.342789244, 2 ** 13    # es treballa per cel·les del zoom 13 de 512 píxels (7 m)
ALT_MIN = 1850                        # m: més avall el que és clar són pobles, camins i pedreres, i l'embassament de Cavallers, que el 2023 era mig buit
VOLTA = 128                           # píxels de les cel·les veïnes, perquè la màscara no faci graons a les vores


def cel(lon, lat):
    return int((lon + 180) / 360 * N), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * N)


(X0, Y0), (X1, Y1) = cel(MARC[0], MARC[3]), cel(MARC[2], MARC[1])
CEL = [(x, y) for x in range(X0, X1 + 1) for y in range(Y0, Y1 + 1)]


def baixa(feina):
    url, desti = feina
    if os.path.exists(desti):
        return
    for i in range(5):
        try:
            with urllib.request.urlopen(url, timeout=60) as r:
                b = r.read()
            break
        except OSError as e:
            if getattr(e, 'code', 0) == 404:      # fora de la cobertura
                b = b''
                break
            time.sleep(2 * (i + 1))
    else:
        raise SystemExit('sense resposta: ' + url)
    with open(desti, 'wb') as f:
        f.write(b)


def llegeix(cami, mode):
    return np.asarray(Image.open(cami).convert(mode)) if os.path.exists(cami) and os.path.getsize(cami) else None


def altituds():
    """Relleu propi a 120 m, en graus: (matriu, índex)."""
    with open(os.path.join(RELLEU, 'index.json'), encoding='utf-8') as f:
        I = json.load(f)
    A = np.zeros((I['alt'] // 4 + 512, I['ample'] // 4 + 512), 'float32')
    for k in I['nivells']['4']:
        f, c = map(int, k.split('_'))
        a = llegeix(os.path.join(RELLEU, 'n4_%s.webp' % k), 'RGB').astype('float32')
        A[f * I['peca']:f * I['peca'] + a.shape[0], c * I['peca']:c * I['peca'] + a.shape[1]] = a[..., 0] * 256 + a[..., 1]
    return A, I


def alt(x, y):
    """Altitud dels píxels de la cel·la amb la volta."""
    i = (np.arange(-VOLTA, 512 + VOLTA) + .5) / 512
    lon = (x + i) / N * 360 - 180
    lat = np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * (y + i) / N))))
    f, c = (I['nord'] - lat) / I['pas_lat'] / 4, (lon - I['oest']) / I['pas_lon'] / 4
    return ALT[np.clip(f, 0, ALT.shape[0] - 1).astype(int)][:, np.clip(c, 0, ALT.shape[1] - 1).astype(int)]


def fotos(x, y):
    """La foto vigent, la del 2019 i on hi ha totes dues, amb la volta."""
    V, B, hi = np.zeros((1536, 1536, 3), 'uint8'), np.zeros((1536, 1536, 4), 'uint8'), np.zeros((1536, 1536), bool)
    for i in range(3):
        for j in range(3):
            cx, cy = x + i - 1, y + j - 1
            b = llegeix(f'{FEINA}/neta/{cx}_{cy}.png', 'RGBA')
            if b is not None:
                B[j * 512:j * 512 + 512, i * 512:i * 512 + 512] = b
            for k in range(4):
                v = llegeix(f'{FEINA}/vigent/{2 * cx + k % 2}_{2 * cy + k // 2}.png', 'RGB')
                if v is not None:
                    t = np.s_[j * 512 + k // 2 * 256:j * 512 + k // 2 * 256 + 256, i * 512 + k % 2 * 256:i * 512 + k % 2 * 256 + 256]
                    V[t], hi[t] = v, True
    t = np.s_[512 - VOLTA:1024 + VOLTA, 512 - VOLTA:1024 + VOLTA]
    return V[t], B[t][..., :3], hi[t] & (B[t][..., 3] > 250)


def neu_vella(V, B, hi):
    """Clar i sense color a la vigent (al sol), o blavós i molt més clar que el 2019 (a l'ombra). El granit pàl·lid també hi cau: no hi fa
    res, perquè el que s'hi posa és una altra foto del mateix granit."""
    v, b = (nd.uniform_filter(a.astype('float32'), (3, 3, 1)) for a in (V, B))
    mn, mx = v.min(2), v.max(2)
    gris, dif = mx - mn <= .17 * mx, mn - b.min(2)
    k = (gris & (mn >= 150) & (dif > -40)) | (gris & (mn >= 125) & (dif > 26)) | ((v[..., 2] > v[..., 0] + 4) & (mn >= 85) & (dif > 30))
    et, n = nd.label(k & hi, np.ones((3, 3)))
    return np.isin(et, 1 + np.where(nd.sum(k, et, range(1, n + 1)) >= 8)[0]) if n else k & hi


def cella(c):
    """La foto del 2019 amb els tons de la vigent i l'opacitat, o None si no hi ha neu vella."""
    A = alt(*c)
    if A.max() < ALT_MIN:
        return c, None
    V, B, hi = fotos(*c)
    k = neu_vella(V, B, hi) & (A >= ALT_MIN)
    if not k.any():
        return c, None
    # Fins a 140 m de la neu vella, i després 90 m enrere: els forats s'omplen i queda una taca sencera, no un mosaic de dues fotos
    r = nd.distance_transform_edt(~k) <= 20
    r = nd.distance_transform_edt(r) > 13
    a = np.clip((nd.gaussian_filter(r.astype('float32'), 4) - .08) / .8, 0, 1)
    if not hi.all():
        a *= np.clip(nd.distance_transform_edt(hi) / 8, 0, 1)      # on s'acaba la foto del 2019, sense tall
    d = np.s_[VOLTA:-VOLTA, VOLTA:-VOLTA]
    a = a * np.clip((A - ALT_MIN) / 60, 0, 1)
    a = (a[d] * 255).round().astype('uint8')
    return c, np.dstack([iguala(B[d]), a]) if a.any() else None


def mostra(c):
    """Colors de les dues fotos a menys d'1 km de la neu vella, on no n'hi ha: la mateixa roca, per igualar-ne els tons."""
    A = alt(*c)
    if A.max() < ALT_MIN + 400:
        return None
    V, B, hi = fotos(*c)
    k = neu_vella(V, B, hi)
    lluny = nd.distance_transform_edt(~k)
    m = hi & (A >= ALT_MIN + 250) & (lluny > 6) & (lluny < 140) & (V.max(2) > 40)
    return (V[m][::211], B[m][::211]) if k.any() and m.any() else None


def tons(parelles):
    a, b = (np.concatenate([p[i] for p in parelles if p]) for i in (0, 1))
    q, to = np.linspace(0, 100, 101), []
    for i in range(3):
        l = np.interp(np.arange(256), np.maximum.accumulate(np.percentile(b[:, i], q)) + np.arange(101) * 1e-3, np.percentile(a[:, i], q))
        l = np.maximum.accumulate(nd.gaussian_filter1d(l, 6, mode='nearest'))
        to.append(l.round().astype('uint8'))
    print('tons mesurats en %d punts' % len(a), flush=True)
    return np.array(to)


def iguala(B):
    """Tons de la vigent. El granit molt clar semblaria neu: se li abaixa la lluminositat sense tocar-ne el color, com a tesselaFina."""
    im = np.dstack([TO[i][B[..., i]] for i in range(3)]).astype('float32')
    l = im @ np.array([.3, .59, .11], 'float32')
    return (im * np.where(l > 150, (150 + (l - 150) * .4) / np.maximum(l, 1), 1)[..., None]).round().astype('uint8')


def meitat(g):
    return np.asarray(Image.fromarray(g, 'RGBA').convert('RGBa').resize((512, 512), Image.BOX).convert('RGBA'))


def main():
    global TO
    for d in ('neta', 'vigent'):
        os.makedirs(f'{FEINA}/{d}', exist_ok=True)
    c = 2 * M / N
    feina = [(NETA % (x * c - M, M - (y + 1) * c, (x + 1) * c - M, M - y * c), f'{FEINA}/neta/{x}_{y}.png') for x, y in CEL]
    feina += [(VIGENT % (2 * x + i, 2 * y + j), f'{FEINA}/vigent/{2 * x + i}_{2 * y + j}.png') for x, y in CEL for i in (0, 1) for j in (0, 1)]
    with ThreadPoolExecutor(8) as p:
        list(p.map(baixa, feina))
    TO = None
    with Pool() as p:
        TO = tons(p.map(mostra, CEL, 8))
    with Pool() as p:                   # un altre cop, perquè els processos ja portin les taules
        fetes = {(13,) + c: im for c, im in p.imap(cella, CEL, 8) if im is not None}
    km2 = sum((im[..., 3] > 127).mean() for im in fetes.values()) * (2 * M / N * math.cos(math.radians(42.6)) / 1000) ** 2
    shutil.rmtree(DESTI, ignore_errors=True)
    llista, pes = {}, 0
    for z in range(13, 8, -1):
        for x, y in {(k[1] // 2, k[2] // 2) for k in fetes if k[0] == z}:
            g = np.zeros((1024, 1024, 4), 'uint8')
            for i in (0, 1):
                for j in (0, 1):
                    if (z, x * 2 + i, y * 2 + j) in fetes:
                        g[j * 512:j * 512 + 512, i * 512:i * 512 + 512] = fetes[z, x * 2 + i, y * 2 + j]
            im = fetes[z - 1, x, y] = meitat(g)
            if not im[..., 3].any():
                continue
            os.makedirs(f'{DESTI}/{z - 1}/{x}', exist_ok=True)
            Image.fromarray(im, 'RGBA').save(f'{DESTI}/{z - 1}/{x}/{y}.webp', quality=70, alpha_quality=80, method=6)
            llista.setdefault(str(z - 1), []).append(f'{x}/{y}')
            pes += os.path.getsize(f'{DESTI}/{z - 1}/{x}/{y}.webp')
    with open(f'{DESTI}/neta.json', 'w', encoding='utf-8') as f:
        json.dump({'llista': {z: sorted(l) for z, l in llista.items()}, 'to': TO.tolist()}, f, separators=(',', ':'))
    print('%.0f km², %d rajoles, %.1f MB' % (km2, sum(map(len, llista.values())), pes / 1e6))


FEINA = sys.argv[1] if len(sys.argv) > 1 else '.'
ALT, I = altituds()
TO = None
if __name__ == '__main__':
    main()
