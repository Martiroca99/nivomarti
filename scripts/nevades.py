#!/usr/bin/env python3
"""Una fitxa per a cada nevada de l'hivern (cronica.html, «Les nevades d'aquest hivern»; fitxa-nevada.js). No fa servir Earth Engine.

  python scripts/nevades.py            la temporada en curs (actualitza.yml, cada matí, després de gruix_dies.py)
  python scripts/nevades.py --tot      totes les temporades des del 2021 (les passades no canvien: només cal si canvia el càlcul)
  python scripts/nevades.py --prova    torna a mesurar l'error del mapa i el desa a qualitat/gruix/prova_nevades.json

Llegeix dades/gruix/dies/AAAA.json (gruix del migdia de cada estació). Escriu
  dades/nevades/AAAA.json              les nevades, de la primera a l'última, amb el que ha guanyat cada estació catalana
  dades/nevades/AAAA-MM-DD.webp        mapa del gruix guanyat en aquella nevada (transparent on no hi ha neu nova)
  dades/nevades/relleu.webp            ombra del relleu i límits de les zones, que es dibuixa a sobre (un sol cop)

NEVADA. Un dia hi neva si almenys MIN_DIA estacions catalanes tenen, al migdia, MIN_CM més de gruix que el migdia d'abans. Els dies
seguits, o amb un sol dia de pausa, són la mateixa nevada. Hi entra si almenys MIN_ESTACIONS estacions han guanyat MIN_CM en total.
Per decidir-ho no compten les estacions on el vent s'emporta la neu (dades/gruix_v6.json, «vent»): hi pot créixer el gruix sense nevar.
GUANYAT. Gruix més gran al migdia durant la nevada, menys el del migdia d'abans. No és la suma de la neu caiguda: la que s'assenta o es
fon mentre neva no s'hi suma. Una estació hi entra si té lectura el primer i l'últim migdia i almenys el 60 % dels altres.
MAPA. El mateix repartiment que la neu nova de 24 h (gruix.js, qualitat/gruix/calibra_24h.py): krigatge amb deriva d'altitud, amb les
estacions catalanes, andorranes i franceses. Error amagant cada estació, a prova(). A les nevades grosses es queda curt: manen les mesures.
"""
import datetime as dt
import hashlib
import io
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIES, SORTIDA = os.path.join(ARREL, 'dades', 'gruix', 'dies'), os.path.join(ARREL, 'dades', 'nevades')
PROVA = os.path.join(ARREL, 'qualitat', 'gruix', 'prova_nevades.json')
MIN_CM, MIN_DIA, MIN_ESTACIONS, PAUSA = 5, 2, 3, 1
Z_DETECTA, Z_ALTA = 1600, 2000      # estacions per trobar les nevades; estacions de la mitjana (com la crònica, gruix_estacions.py)
KM, COS = 111.32, np.cos(np.radians(42.5))      # com a gruix.js
# Els mateixos colors que «Neu nova 24 h» (gruix.js, NOVA; fitxa-nevada.js, CLASSES)
CLASSES = [(3, '#e3f5ff'), (5, '#bfe5fd'), (10, '#8fcdf8'), (15, '#5aaef0'), (20, '#2f86e3'), (30, '#2560cc'), (40, '#3f3fb8'), (50, '#6a2fae'), (75, '#94229f')]


def llegeix(*p):
    with open(os.path.join(ARREL, *p), encoding='utf-8') as f:
        return json.load(f)


M, V = llegeix('dades', 'gruix_model.json'), llegeix('dades', 'gruix_v6.json')['est']


def temporada(any_):
    """(primer dia, {codi: gruix de cada dia}, noms)"""
    H = llegeix('dades', 'gruix', 'dies', '%d.json' % any_)
    n = max(len(e['g']) for e in H['est'].values())
    G = {}
    for grup in ('est', 'fr'):
        for c, e in H.get(grup, {}).items():
            if c in V:
                G[c] = np.array([np.nan if x is None else x for x in e['g']] + [np.nan] * (n - len(e['g'])), float)
    return dt.date.fromisoformat(H['inici']), n, G, {c: e['n'] for c, e in H['est'].items()}


def catalana(c):
    return len(c) == 2      # codis de dues lletres: XEMA


def guany(g, a, b):
    """(gruix abans, gruix màxim) entre els migdies a i b, o None."""
    s = g[a + 1:b + 1]
    if np.isnan(g[a]) or np.isnan(g[b]) or np.isfinite(s).mean() < 0.6:
        return None
    return g[a], max(g[a], np.nanmax(s))


def troba(n, G):
    """[(a, b)]: migdia d'abans i últim migdia de cada nevada."""
    C = [c for c in G if catalana(c) and not V[c]['vent'] and V[c]['z'] >= Z_DETECTA]
    if not C:
        return []
    X = np.array([G[c] for c in C])
    puja = (np.diff(X, axis=1) >= MIN_CM).sum(0)      # posició k: del migdia k al k + 1
    trams = []
    for k in np.where(puja >= MIN_DIA)[0]:
        if trams and k - trams[-1][1] <= PAUSA:
            trams[-1][1] = int(k) + 1
        else:
            trams.append([int(k), int(k) + 1])
    out = []
    for a, b in trams:
        v = [guany(G[c], a, b) for c in C]
        if sum(x is not None and x[1] - x[0] >= MIN_CM for x in v) >= MIN_ESTACIONS:
            out.append((a, b))
    return out


def donants(G, a, b, sense=None):
    d = {}
    for c, g in G.items():
        e, v = V[c], guany(g, a, b)
        if v and c not in M['vent'] and not e['vent'] and e['z'] >= M['z_min'] and not (sense and sense(c)):
            d[c] = v[1] - v[0]
    return d


def ajusta(d):
    """Krigatge amb deriva: 1, altitud (fins a cap_m) i latitud. Torna una funció (lat, lon, z) -> cm; sense z, la part sense altitud."""
    if len(d) < M['min_estacions']:
        return None
    C, n = list(d), len(d)
    x, y = np.array([V[c]['lon'] * KM * COS for c in C]), np.array([V[c]['lat'] * KM for c in C])
    F = np.c_[np.ones(n), [min(V[c]['z'], M['cap_m']) / 1000 for c in C], [V[c]['lat'] - M['lat_0'] for c in C]]
    A = np.zeros((n + 3, n + 3))
    A[:n, :n] = np.exp(-np.hypot(x[:, None] - x, y[:, None] - y) / M['abast_km']) + M['pepita'] * np.eye(n)
    A[:n, n:], A[n:, :n] = F, F.T
    s = np.linalg.solve(A, np.r_[[d[c] for c in C], 0, 0, 0])

    def f(lat, lon, z=None):
        v = s[n] + s[n + 2] * (lat - M['lat_0'])
        for i in range(n):
            v = v + s[i] * np.exp(-np.hypot(lon * KM * COS - x[i], lat * KM - y[i]) / M['abast_km'])
        return v if z is None else np.maximum(v + s[n + 1] * np.minimum(z, M['cap_m']) / 1000, 0)
    f.b = s[n + 1]
    return f


# --- Mapa ---
def merc(lat):
    return np.log(np.tan(np.pi / 4 + np.radians(lat) / 2))


class Graella:
    """La del gruix (relleu_2000.webp), retallada a les set zones (de la 8 en amunt són les parròquies d'Andorra, que té la seva pàgina)."""
    def __init__(self):
        a = np.asarray(Image.open(os.path.join(ARREL, 'dades', 'gruix', 'relleu_2000.webp')).convert('RGB')).copy()
        a[a[..., 2] > 7] = 0
        (s, w), (n, e) = llegeix('dades', 'cota', 'hipsometria.json')['limits']
        H, W = a.shape[:2]
        i, j = np.where(a[..., 2] > 0)
        self.i0, self.j0 = max(0, i.min() - 6), max(0, j.min() - 6)
        i1, j1 = min(H, i.max() + 7), min(W, j.max() + 7)
        a = a[self.i0:i1, self.j0:j1]
        self.h, self.w = a.shape[:2]
        self.dins, self.z = a[..., 2] > 0, 570.0 + 10 * (a[..., 0].astype(float) - 1)
        self.k = (merc(n), (merc(n) - merc(s)) / H, w, (e - w) / W)
        self.lat = np.degrees(2 * np.arctan(np.exp(self.k[0] - (np.arange(self.i0, i1) + .5) * self.k[1])) - np.pi / 2)
        self.lon = w + (np.arange(self.j0, j1) + .5) * self.k[3]

    def punt(self, lat, lon):
        """Posició en % de l'amplada i de l'alçada."""
        x, y = (lon - self.k[2]) / self.k[3] - self.j0, (self.k[0] - merc(lat)) / self.k[1] - self.i0
        return 100 * x / self.w, 100 * y / self.h


def webp(im, **k):
    b = io.BytesIO()
    im.save(b, 'WEBP', **k)
    return b.getvalue()


def desa(nom, cont):
    f = os.path.join(SORTIDA, nom)
    if not (os.path.exists(f) and open(f, 'rb').read() == cont):
        with open(f, 'wb') as h:
            h.write(cont)


def relleu(Q):
    """Ombra del relleu (llum del nord-oest), en gris, i els límits de les zones."""
    pas_y, pas_x = 111320 * abs(Q.lat[0] - Q.lat[-1]) / (Q.h - 1), 111320 * COS * (Q.lon[1] - Q.lon[0])
    z = np.where(Q.dins, Q.z, np.nan)
    gy, gx = np.gradient(z, pas_y, pas_x)
    gx, gy = np.nan_to_num(gx), np.nan_to_num(-gy)
    alt, az = np.radians(45), np.radians(315)
    n = np.sqrt(1 + gx ** 2 + gy ** 2)
    ombra = (np.sin(alt) - gx * np.sin(az) * np.cos(alt) - gy * np.cos(az) * np.cos(alt)) / n / np.sin(alt)
    g = np.clip(252 * (0.55 + 0.45 * ombra), 90, 255)
    k = 3
    linia = Image.new('L', (Q.w * k, Q.h * k), 0)
    d = ImageDraw.Draw(linia)
    for f in llegeix('dades', 'zones.geojson')['features']:
        for anell in (f['geometry']['coordinates'] if f['geometry']['type'] == 'Polygon' else [r for p in f['geometry']['coordinates'] for r in p]):
            d.line([(x * Q.w * k / 100, y * Q.h * k / 100) for x, y in (Q.punt(q[1], q[0]) for q in anell)], fill=255, width=6, joint='curve')
    c = np.asarray(linia.resize((Q.w, Q.h), Image.BOX), float) / 255
    g = g * (1 - 0.6 * c)
    o = np.dstack([g, g, g, np.where(Q.dins, 255, 255 * c)]).round().astype(np.uint8)
    return webp(Image.fromarray(o), quality=82, method=6)


def mapa(Q, f):
    # La part que depèn de la distància canvia a poc a poc: es calcula cada 8 píxels (mig quilòmetre) i s'interpola. L'altitud, a cada píxel
    i, j = np.r_[0:Q.h - 1:8, Q.h - 1], np.r_[0:Q.w - 1:8, Q.w - 1]
    v = f(Q.lat[i][:, None], Q.lon[j][None])
    v = np.array([np.interp(np.arange(Q.w), j, r) for r in v])
    k = np.minimum(np.searchsorted(i, np.arange(Q.h), side='right') - 1, len(i) - 2)
    t = ((np.arange(Q.h) - i[k]) / (i[k + 1] - i[k]))[:, None]
    v = np.maximum(v[k] * (1 - t) + v[k + 1] * t + f.b * np.minimum(Q.z, M['cap_m']) / 1000, 0)
    # Colors seguits d'un graó a l'altre: amb classes, les ratlles rectes del càlcul semblarien límits reals. Per sota de 3 cm no es pinta
    x = [c[0] for c in CLASSES]
    rgb = [np.interp(v, x, [int(c[1][i:i + 2], 16) for c in CLASSES]) for i in (1, 3, 5)]
    o = np.dstack(rgb + [np.where(Q.dins & (Q.z >= M['z_min']) & (v >= x[0]), 255, 0)]).round().astype(np.uint8)
    return webp(Image.fromarray(o), quality=80, method=4)


# --- Fitxes ---
def fitxa(ini, n, G, noms, Q, a, b):
    dia = lambda k: (ini + dt.timedelta(days=k)).isoformat()  # noqa: E731
    files = []
    for c in G:
        v = guany(G[c], a, b) if catalana(c) else None
        if v:
            x, y = Q.punt(V[c]['lat'], V[c]['lon'])
            files.append({'codi': c, 'nom': noms[c], 'z': round(V[c]['z']), 'abans': int(v[0]), 'max': int(v[1]), 'cm': int(v[1] - v[0]),
                          'x': round(float(x), 2), 'y': round(float(y), 2), **({'vent': 1} if V[c]['vent'] else {})})
    files.sort(key=lambda e: (-e['cm'], -e['z']))
    altes = [e for e in files if e['z'] >= Z_ALTA]
    # El dia que més: mitjana, a les mateixes estacions altes, del que puja de migdia a migdia
    X = np.array([G[e['codi']][a:b + 1] for e in altes])
    X = X[np.isfinite(X).all(1)] if len(X) else X
    puja = np.diff(X, axis=1).mean(0) if len(X) >= 5 else None
    r = {'id': dia(a), 'inici': dia(a), 'fi': dia(b), 'dies': b - a, 'en_curs': b >= n - 1 - PAUSA and dt.date.today() <= ini + dt.timedelta(days=n + 7), 'est': files}
    if len(altes) >= 5:
        r['altes'] = {'n': len(altes), 'cm': round(float(np.mean([e['cm'] for e in altes]))), 'abans': round(float(np.mean([e['abans'] for e in altes])))}
    if puja is not None and b - a > 1:
        k = int(np.argmax(puja))
        r['mes'] = {'dia0': dia(a + k), 'dia': dia(a + k + 1), 'cm': round(float(puja[k]))}
    f = ajusta(donants(G, a, b))
    if f:
        cont = mapa(Q, f)
        desa(dia(a) + '.webp', cont)
        r['mapa'] = 'dades/nevades/%s.webp?v=%s' % (dia(a), hashlib.sha1(cont).hexdigest()[:8])
    return r


def main():
    anys = sorted(int(f[:4]) for f in os.listdir(DIES))
    os.makedirs(SORTIDA, exist_ok=True)
    Q = Graella()
    for any_ in anys if '--tot' in sys.argv else anys[-1:]:
        fes(any_, Q)


def fes(any_, Q):
    ini, n, G, noms = temporada(any_)
    f = os.path.join(SORTIDA, 'relleu.webp')
    if not os.path.exists(f):
        desa('relleu.webp', relleu(Q))
    ombra = open(f, 'rb').read()
    N = [fitxa(ini, n, G, noms, Q, a, b) for a, b in troba(n, G)]
    p = json.load(open(PROVA, encoding='utf-8'))
    out = {'temporada': any_, 'fins': (ini + dt.timedelta(days=n - 1)).isoformat(), 'relleu': 'dades/nevades/relleu.webp?v=' + hashlib.sha1(ombra).hexdigest()[:8],
           'mida': [Q.w, Q.h], 'min_cm': MIN_CM, 'min_estacions': MIN_ESTACIONS, 'prova': p, 'nevades': N}
    desa('%d.json' % any_, json.dumps(out, ensure_ascii=False, separators=(',', ':')).encode())
    # Una nevada que ja no hi és (lectures corregides) no hi ha de deixar el mapa
    bons = {e['id'] + '.webp' for e in N}
    for f in os.listdir(SORTIDA):
        if f.endswith('.webp') and f != 'relleu.webp' and '%d-08' % any_ < f[:7] < '%d-08' % (any_ + 1) and f not in bons:
            os.remove(os.path.join(SORTIDA, f))
    print('%d: %d nevades fins al %s' % (any_, len(N), out['fins']))


def prova():
    """Cada estació catalana i andorrana, en cada nevada, sense les seves lectures (ni cap a menys de 300 m)."""
    R, nev = [], 0
    for any_ in range(2021, 2026):      # cinc hiverns sencers
        _, n, G, _ = temporada(any_)
        for a, b in troba(n, G):
            nev += 1
            D = donants(G, a, b)
            for c, real in D.items():
                e = V[c]
                if e['fr'] or e['z'] < 1400:
                    continue
                f = ajusta({k: v for k, v in D.items() if k != c and np.hypot((V[k]['lat'] - e['lat']) * 111.3, (V[k]['lon'] - e['lon']) * 82.1) >= 0.3})
                if f:
                    altres = [v for k, v in D.items() if k != c and not V[k]['fr'] and V[k]['z'] >= Z_DETECTA]
                    R.append((real, float(f(e['lat'], e['lon'], e['z'])), np.mean(altres)))
    R = np.array(R)
    q, g = R[R[:, 0] >= MIN_CM], R[R[:, 0] >= 30]
    err = lambda t, k: round(float(np.abs(t[:, k] - t[:, 0]).mean()), 1)  # noqa: E731
    p = {'hiverns': '2021-22 a 2025-26', 'nevades': nev, 'casos': len(R), 'error': err(R, 1), 'casos_5': len(q), 'mesura_5': round(float(q[:, 0].mean()), 1), 'error_5': err(q, 1),
         'error_5_mitjana': err(q, 2), 'casos_30': len(g), 'mesura_30': round(float(g[:, 0].mean())), 'mapa_30': round(float(g[:, 1].mean()))}
    with open(PROVA, 'w', encoding='utf-8') as f:
        json.dump(p, f, ensure_ascii=False, indent=1)
        f.write('\n')
    print(p)


if __name__ == '__main__':
    prova() if '--prova' in sys.argv else main()
