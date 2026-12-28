#!/usr/bin/env python3
"""El relleu del web (dades/relleu/, regions/ i oest/) és al seu lloc: cada altitud, al mateix segon d'arc que a la fulla original.

    python .github/scripts/prova_relleu.py            # les dades publicades (numpy i Pillow; sense xarxa)
    python .github/scripts/prova_relleu.py --prova    # comprova que la prova sap trobar un relleu mogut d'un píxel o de mig
    python .github/scripts/prova_relleu.py --control DIR_TIFS   # refà relleu_control.json de les fulles del Copernicus DEM GLO-30

Fins al 27-XII-2026 tot el relleu del web era mig píxel (15 m) massa al nord i mig píxel (11 m) massa a l'est o a l'oest, i hi faltava la
columna del meridià 1° E (scripts/relleu_dem.py diu per què). No es veia en cap mapa; sí en comparar-lo amb la neu i l'ortofoto.
relleu_control.json guarda quadres de 7 x 7 altituds de les fulles originals, triats on es podria trencar: a banda i banda dels canvis de
fulla i al mig de cada una. Si es canvia res del relleu, cal refer tot el que en surt: docs/relleu.md.
"""
import json
import os
import re
import sys

import numpy as np
from PIL import Image

AQUI = os.path.dirname(os.path.abspath(__file__))
ARREL = os.path.dirname(os.path.dirname(AQUI))
CONTROL = os.path.join(AQUI, 'relleu_control.json')
MIG = 3         # el quadre va de -3 a +3 píxels
# (carpeta, lat, lon). 0°, 1° i 2° E i 43° N són canvis de fulla
LLOCS = [('', 42.65, 1.0), ('', 42.47, 1.0), ('', 42.78, 1.0), ('', 42.5, 2.0), ('', 42.4, 2.0), ('', 42.6321, 0.6567), ('', 42.58, 0.86), ('', 42.667, 1.398),
         ('', 42.383, 2.118), ('', 42.42, 2.23), ('regions', 42.62, 0.0), ('regions', 42.93, 1.0), ('regions', 42.6, 0.4), ('regions', 42.52, 2.457), ('regions', 42.88, 1.7),
         ('oest', 43.0, 0.0), ('oest', 42.9, 0.0), ('oest', 43.05, -0.35), ('oest', 43.0, -0.6), ('oest', 43.05, -1.0)]


class Relleu:
    def __init__(self, carpeta, mou=(0, 0)):
        self.dir = os.path.join(ARREL, 'dades', 'relleu', carpeta)
        self.i = json.load(open(os.path.join(self.dir, 'index.json'), encoding='utf-8'))
        self.peces = {}
        self.mou = mou      # píxels (files, columnes), per a --prova

    def alt(self, lat, lon):
        """Com el web (ruta.js, punt.js…): el píxel que conté el punt. None si no hi ha peça."""
        i = self.i
        y, x = int((i['nord'] - lat) / i['pas_lat'] + self.mou[0]), int((lon - i['oest']) / i['pas_lon'] + self.mou[1])
        k = '%d_%d' % (y // i['peca'], x // i['peca'])
        if k not in i['peces'] or not (0 <= x < i['ample'] and 0 <= y < i['alt']):
            return None
        if k not in self.peces:
            self.peces[k] = Image.open(os.path.join(self.dir, 'r_%s.webp' % k)).convert('RGB').load()
        r, g, _ = self.peces[k][x % i['peca'], y % i['peca']]
        return r * 256 + g


def quadre(R, f, c):
    """7 x 7 altituds al voltant del segon d'arc (f, c), de nord a sud i d'oest a est."""
    return [[R.alt((f - y) / 3600, (c + x) / 3600) for x in range(-MIG, MIG + 1)] for y in range(-MIG, MIG + 1)]


def errors(mou=(0, 0), desfas=0):
    """mou i desfas, només per a --prova: píxels sencers i píxels que es mou l'índex."""
    out, rel = [], {}
    for carpeta in ('', 'regions', 'oest'):
        R = rel[carpeta] = Relleu(carpeta, mou)
        R.i['oest'] += desfas / 3600
        for eix, pas in (('oest', 'pas_lon'), ('nord', 'pas_lat')):
            s = R.i[eix] * 3600
            if abs(R.i[pas] * 3600 - 1) > 1e-9 or abs(s - np.floor(s) - 0.5) > 1e-4:
                out.append('%sindex.json: %s = %r no és la vora d\'un píxel del GLO-30 (mig segon d\'arc)' % (carpeta and carpeta + '/', eix, R.i[eix]))
    for q in json.load(open(CONTROL, encoding='utf-8'))['quadres']:
        v = quadre(rel[q['carpeta']], q['lat_s'], q['lon_s'])
        n = sum(a != b for x, y in zip(v, q['m']) for a, b in zip(x, y))
        if n:
            out.append('%s %.4f, %.4f: %d de 49 altituds no són les de la fulla original' % (q['carpeta'] or 'principal', q['lat_s'] / 3600, q['lon_s'] / 3600, n))
    # Els camins del planificador van en peces de la mateixa graella: ruta-capes.js la té escrita
    g = re.search(r'var GRAELLA = \{ oest: ([^,]+), nord: ([^,]+),', open(os.path.join(ARREL, 'ruta-capes.js'), encoding='utf-8').read())
    val = [sum(float(t.split('/')[0]) / float((t.split('/') + ['1'])[1]) for t in x.replace(' ', '').replace('-', '+-').split('+')) for x in g.groups()]
    if abs(val[0] - rel[''].i['oest'] + desfas / 3600) > 1e-9 or abs(val[1] - rel[''].i['nord']) > 1e-9:
        out.append('ruta-capes.js: GRAELLA no és la de dades/relleu/index.json')
    # El pendent (p_*.webp) surt de les mateixes altituds: Horn 3 x 3, amb 1° d'arrodoniment
    i = rel[''].i
    for k in i['peces'][::9]:
        P = lambda pre: np.asarray(Image.open(os.path.join(ARREL, 'dades', 'relleu', pre + '_' + k + '.webp')).convert('RGB')).astype(np.float32)
        r = P('r')
        z = np.roll(r[..., 0] * 256 + r[..., 1], mou, (0, 1))
        lat = i['nord'] - (int(k.split('_')[0]) * i['peca'] + np.arange(1, z.shape[0] - 1) + .5) * i['pas_lat']
        a, b, c, d, f, g_, h, j = z[:-2, :-2], z[:-2, 1:-1], z[:-2, 2:], z[1:-1, :-2], z[1:-1, 2:], z[2:, :-2], z[2:, 1:-1], z[2:, 2:]
        x = (c + 2 * f + j - a - 2 * d - g_) / (8 * i['pas_lon'] * 111320 * np.cos(np.radians(lat)))[:, None]
        y = (a + 2 * b + c - g_ - 2 * h - j) / (8 * i['pas_lat'] * 110574)
        dif = np.abs(np.clip(np.degrees(np.arctan(np.hypot(x, y))), 25, 55) - 25 - P('p')[1:-1, 1:-1, 0])
        if dif.max() > 2:
            out.append('p_%s.webp: el pendent no surt de r_%s.webp (fins a %.0f° de diferència)' % (k, k, dif.max()))
    return out


def control(dir_tifs):
    sys.path.insert(0, os.path.join(ARREL, 'scripts'))
    from relleu_dem import llegeix_dem
    out = []
    for carpeta, lat, lon in LLOCS:
        f, c = round(lat * 3600), round(lon * 3600)
        d, _ = llegeix_dem(dir_tifs, ((c - MIG) / 3600, (f - MIG) / 3600, (c + MIG + 1) / 3600, (f + MIG + 1) / 3600))
        out.append({'carpeta': carpeta, 'lat_s': f, 'lon_s': c, 'm': np.round(d).astype(int).tolist()})
    with open(CONTROL, 'w', encoding='utf-8') as h:
        h.write('{"font": "Copernicus DEM GLO-30, fulles originals: altitud (m) de 7 x 7 píxels al voltant del segon d\'arc (lat_s, lon_s), de nord a sud i d\'oest a est",\n "quadres": [\n  '
                + ',\n  '.join(json.dumps(q, separators=(',', ':')) for q in out) + '\n]}\n')
    print(len(out), 'quadres')


if __name__ == '__main__':
    if '--control' in sys.argv:
        control(sys.argv[sys.argv.index('--control') + 1])
    elif '--prova' in sys.argv:
        casos = {'un píxel al nord': dict(mou=(1, 0)), 'un píxel a l\'est': dict(mou=(0, 1)), 'mig píxel': dict(desfas=.5)}
        cecs = [n for n, c in casos.items() if not errors(**c)]
        if cecs:
            sys.exit('La prova no veu el relleu mogut: ' + ', '.join(cecs))
        print('La prova troba el relleu mogut:', ', '.join(casos))
    else:
        e = errors()
        if e:
            sys.exit('El relleu no és al seu lloc:\n  ' + '\n  '.join(e))
        print('El relleu és al seu lloc: 3 graelles, %d quadres de control i el pendent' % len(json.load(open(CONTROL, encoding='utf-8'))['quadres']))
