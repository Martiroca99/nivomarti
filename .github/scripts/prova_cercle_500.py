#!/usr/bin/env python3
"""El «% nevat en 500 m» dels cims i dels refugis surt del lloc que toca.

La capa de neu és en Web Mercator i les files no fan totes els mateixos graus: comptar-les com si ho fossin desplaçava el cercle fins a
120 m cap al nord o cap al sud, i canviava la xifra fins a 10 punts (30-12-2026). Aquí es torna a calcular per un altre camí, sense fer
servir el codi del web: cada píxel es passa a latitud i longitud amb la inversa de la projecció i es mira la distància real sobre l'esfera.
També mira que «A la muntanya» (muntanya.js, neuLocal) triï els mateixos píxels.

Ús:  python3 .github/scripts/prova_cercle_500.py     (cal pillow, numpy i node; sense xarxa)
"""
import json, math, os, re, subprocess, sys, tempfile

import numpy as np
from PIL import Image

ARREL = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
MAX = 1.5       # punts: el que es pot moure per un píxel de la vora i per l'arrodoniment
json_de = lambda *a: json.load(open(os.path.join(ARREL, *a), encoding='utf-8'))
mal = []


def ok(be, text, detall=''):
    print(('  bé   ' if be else '  MAL  ') + text + ('' if be else ' · %s' % str(detall)[:600]))
    if not be:
        mal.append(text)


def capa(mapa):
    im = np.asarray(Image.open(os.path.join(ARREL, mapa['capes']['neu'].split('?')[0])).convert('RGBA')).astype(int)
    (s, w), (n, e) = mapa['limits']
    alt, ample = im.shape[:2]
    y = lambda la: math.asinh(math.tan(math.radians(la)))
    lat = np.degrees(np.arctan(np.sinh(y(n) - (np.arange(alt) + 0.5) * (y(n) - y(s)) / alt)))
    lon = w + (np.arange(ample) + 0.5) * (e - w) / ample
    R, G, B, A = (im[..., i] for i in range(4))
    blau = (A > 40) & (B > R + 40)
    nuvol = (A > 40) & ~blau & (R > 150) & (G > 120) & (B < 110)
    val = np.where(blau & (R < 100), 1.0, np.where((A > 40) & ~nuvol, 0.5, 0.0))
    return lat, lon, val, nuvol, (im.astype(np.uint8), mapa['limits'])


def cercle(c, la, lo):
    lat, lon, val, nuvol, _ = c
    i, j = np.where(abs(lat - la) < 0.006)[0], np.where(abs(lon - lo) < 0.008)[0]
    A, O = np.meshgrid(np.radians(lat[i]), np.radians(lon[j]), indexing='ij')
    h = np.sin((A - math.radians(la)) / 2) ** 2 + np.cos(A) * math.cos(math.radians(la)) * np.sin((O - math.radians(lo)) / 2) ** 2
    dins = 2 * 6371008.8 * np.arcsin(np.sqrt(h)) <= 500
    v, nu = val[np.ix_(i, j)][dins], nuvol[np.ix_(i, j)][dins]
    return 100 * v[~nu].mean() if (~nu).any() else None, 100 * nu.mean()


act, ll = json_de('dades', 'actual.json'), json_de('dades', 'llocs.json')
casos = [('tota l\'àrea', capa(act['mapa']), ll)]
if act.get('est') and ll.get('est') and ll['est'].get('data') == act['est']['data']:
    casos.append(('imatge nova de l\'est', capa(act['est']['mapa']), ll['est']))
punts = []
for nom, c, d in casos:
    fora, n = [], 0
    for k in ('cims', 'refugis'):
        for i, x in d.get(k, {}).items():
            la, lo, x = ll[k][i]['lat'], ll[k][i]['lon'], dict(ll[k][i], **x)       # «est» només porta el que canvia
            if x.get('local') is None:
                continue
            n += 1
            bo, nu = cercle(c, la, lo)
            if bo is None or abs(bo - x['local']) > MAX:
                fora.append((i, x['local'], bo and round(bo, 1)))
            if nom == casos[0][0]:
                punts.append((i, la, lo, bo))
    ok((n > 10 or nom != casos[0][0]) and not fora, '%s: el %% en 500 m de %d cims i refugis, igual que calculat a part' % (nom, n), fora)

# muntanya.js: la seva funció, amb la mateixa imatge i als mateixos llocs
js = open(os.path.join(ARREL, 'muntanya.js'), encoding='utf-8').read()
funcio = re.search(r'\n  function neuLocal\(.*?\n  \}\n', js, re.S).group(0)
im, lim = casos[0][1][4]
with tempfile.NamedTemporaryFile(suffix='.rgba') as f:
    f.write(im.tobytes())
    f.flush()
    prog = """const pixels = { d: require('fs').readFileSync(%s), w: %d, h: %d, lim: %s };
%s
console.log(JSON.stringify(%s.map((p) => neuLocal(p[1], p[2], 500).neu)));""" % (json.dumps(f.name), im.shape[1], im.shape[0], json.dumps(lim), funcio, json.dumps(punts))
    x = subprocess.run(['node', '-'], input=prog, capture_output=True, text=True)
r = json.loads(x.stdout) if x.returncode == 0 else None
ok(r and all(abs(a - p[3]) <= MAX for a, p in zip(r, punts)), 'A la muntanya: neuLocal dona el mateix als %d llocs' % len(punts),
   x.stderr if r is None else [(p[0], round(p[3], 1), round(a, 1)) for a, p in zip(r, punts) if abs(a - p[3]) > MAX])
print('%d errors.' % len(mal))
sys.exit(1 if mal else 0)
