"""Silueta real del Pirineu a la capçalera de totes les pàgines, feta en local sense Earth Engine.

Parteix del mateix relleu que ja fan servir el planificador de sortides i el simulador
(dades/relleu/r_*.webp: Copernicus DEM GLO-30, 1 segon d'arc, altitud = R * 256 + G).

Mètode: vista ortogràfica des del sud. Es parteix el relleu en franges d'oest a est per latitud
(de l'eix axial al Prepirineu) i, per a cada columna de longitud, la silueta de cada franja és
l'altitud màxima de la franja. Les franges del nord queden al fons, en blau clar, i les del sud
al davant, més fosques, com quan es mira el Pirineu des de la plana. L'escala vertical està
exagerada (unes 6 vegades) perquè la serralada es llegeixi en una capçalera tan estreta.
La neu dels cims que surt a l'HTML és la de COTA_NEU; al navegador, cel.js la torna a dibuixar (amb la mateixa
regla) fins a la cota de neu del 50 % de l'última imatge Sentinel-2 (la mateixa xifra de la portada).

Escriu l'SVG (i les etiquetes dels cims, només a l'ordinador) dins de <header> de totes les
pàgines HTML del web en tots tres idiomes. Les fitxes de cims/ i estacions/ copien la capçalera
de muntanya.html (scripts/llocs_pagines.py), així que també la reben.

Ús:  python scripts/skyline.py          (silueta i cel)
     python scripts/skyline.py --cel    (només el guió de scripts/cel.js; la silueta no es toca)
"""
import glob
import json
import os
import re
import sys

import numpy as np
from PIL import Image

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RELLEU = os.path.join(ARREL, 'dades', 'relleu')

AMPLE, ALT = 1760, 220          # viewBox de l'SVG: 1440 per a dades/relleu (0,63-2,42 E) + els trossos oest i est, mateixa escala
OEST_COLS = 358                  # columnes d'1" a l'oest de dades/relleu (des de ~0,53 E: l'Aneto sencer): scripts/skyline_est.py
EST_COLS = 1074                  # columnes d'1" a l'est (fins a ~2,72 E: el Canigó i la seva baixada)
PAS = 4                          # un punt de la silueta cada 4 unitats (441 punts per franja)
COTA_NEU = 2500                  # neu decorativa als cims, per sobre d'aquesta altitud (m)

# Franges de latitud (nord -> sud), color, opacitat i desplaçament vertical (com si es mirés
# des d'una mica amunt: el que és més a prop queda més avall)
FRANGES = [
    # tall: a l'est de 2,30 E la franja acaba a 42,54 N, perquè el vessant nord del Canigó (42,52) no surti dues vegades
    {'n': 42.87, 's': 42.52, 'color': '#b9d0ec', 'fons': '#7d9fcb', 'op': .62, 'dy': 0, 'neu': .8, 'tall': (2.30, 42.54)},
    # dy_est: a l'est (Puigmal, Bastiments, Canigó) la carena fronterera baixa cap al sud però és la mateixa
    # carena principal: hi té el desplaçament de la franja del fons, perquè les altituds es comparin bé amb el Carlit
    {'n': 42.52, 's': 42.36, 'color': '#7f9fcc', 'fons': '#3f6599', 'op': .92, 'dy': 34, 'neu': .88, 'dy_est': (1.97, 2.10, 0)},
    {'n': 42.36, 's': 42.20, 'color': '#4a70a3', 'fons': '#22426e', 'op': 1, 'dy': 70, 'neu': .9},
]
# Primer pla: el Prepirineu del sud, molt suavitzat i aplanat, del color de la pàgina (var(--terra))
PRIMER_PLA = {'n': 42.20, 's': 42.11, 'y0': 208, 'y1': 186}   # baix i alt (y) del primer pla

# Escala vertical: altitud -> y
Y_SOSTRE, Z_SOSTRE = 34, 3400    # l'Aneto queda a y ~ 60
Y_BASE, Z_BASE = 200, 1000

CIMS = [  # nom, lon, lat (OpenStreetMap, dades/cims.json); classes: «menor» només a pantalles amples,
          # «mob» també al mòbil (on només es veu el tros Pica d'Estats-Puigmal), «ini» nom a la dreta del cim i «fi» amagat a ≤400 px (vora de la pantalla)
    ('Aneto', 0.6575, 42.6311),
    ('Montardo', 0.8753, 42.6333),
    ('Peguera', 1.0120, 42.5405, 'menor'),
    ('Mont-roig', 1.1768, 42.7107, 'menor'),
    ("Pica d'Estats", 1.3994, 42.6667, 'mob ini creu'),
    ("Pic de l'Estanyó", 1.5926, 42.6087, 'menor'),
    ('Carlit', 1.9314, 42.5714, 'mob'),
    ('Puigmal', 2.1167, 42.3833, 'mob fi creu'),
    ('Bastiments', 2.2329, 42.4262),
    ('Pedraforca', 1.7017, 42.2400, 'mob'),
    ('Canigó', 2.4566, 42.5189),
]

# Cims de la silueta que tenen fitxa (cims/<id>.html, dades/llocs.json): en passar-hi per sobre o tocar-los,
# una etiqueta petita diu la neu d'avui i enllaça a la fitxa (comu.js)
FITXES = {'Montardo': 'montardo', 'Peguera': 'peguera', 'Mont-roig': 'mont-roig', "Pica d'Estats": 'pica-estats',
          'Puigmal': 'puigmal', 'Pedraforca': 'pedraforca'}


def carrega():
    ix = json.load(open(os.path.join(RELLEU, 'index.json'), encoding='utf-8'))
    w, h, p = ix['ample'], ix['alt'], ix['peca']
    z = np.full((h, w), np.nan, np.float32)
    for k in ix['peces']:
        f, c = map(int, k.split('_'))
        a = np.asarray(Image.open(os.path.join(RELLEU, 'r_%s.webp' % k)).convert('RGB')).astype(np.float32)
        z[f * p:f * p + a.shape[0], c * p:c * p + a.shape[1]] = a[..., 0] * 256 + a[..., 1]
    z[z <= 0] = np.nan
    ix['vis_oest'], ix['est'], ix['oest_f'] = ix['oest'], None, None
    cami = os.path.join(RELLEU, 'skyline_est.json')
    if os.path.exists(cami):
        d = json.load(open(cami, encoding='utf-8'))
        ix['est'], ix['oest_f'] = d['est'], d['oest']
        ix['ample'] += EST_COLS + OEST_COLS
        ix['vis_oest'] = ix['oest'] - OEST_COLS * ix['pas_lon']
    return z, ix


def x_de(ix, lon):
    """Longitud -> x de l'SVG."""
    return (lon - ix['vis_oest']) / ix['pas_lon'] / ix['ample'] * AMPLE


def fila(ix, lat):
    return int(round((ix['nord'] - lat) / ix['pas_lat']))


def perfil(z, ix, n, s, tall=None):
    """Altitud màxima de la franja per a cada punt de la silueta (AMPLE / PAS punts)."""
    def maxim(n, s):
        bloc = z[fila(ix, n):fila(ix, s)]
        c = np.nanmax(np.where(np.isnan(bloc), -1, bloc), axis=0)
        c[c < 0] = np.nan
        return c
    col = maxim(n, s)
    if tall:
        c0 = int(round((tall[0] - ix['oest']) / ix['pas_lon']))
        col[c0:] = maxim(n, tall[1])[c0:]
    if ix['est']:                              # l'Aneto (oest) i el Canigó (est), fora del relleu: scripts/skyline_est.py
        def tros(d):
            clau = '%.2f-%.2f' % (n, s)
            if clau not in d:                      # franja parcial (Pedraforca): la sencera, que és lluny
                clau = next(k for k in d if k.startswith('%.2f-' % n))
            return np.array(d[clau], np.float32)
        col = np.concatenate([tros(ix['oest_f']), col, tros(ix['est'])])
    npts = AMPLE // PAS + 1
    vores = np.linspace(0, len(col), npts + 1).astype(int)
    out = np.array([np.nanmax(col[a:max(b, a + 1)]) if np.any(~np.isnan(col[a:max(b, a + 1)])) else np.nan
                    for a, b in zip(vores[:-1], vores[1:])])
    bo = ~np.isnan(out)                       # forats (peces sense dades): interpolats
    out = np.interp(np.arange(npts), np.flatnonzero(bo), out[bo])
    return out


def y_de(zv, dy):
    return Y_SOSTRE + (Z_SOSTRE - zv) * (Y_BASE - Y_SOSTRE) / (Z_SOSTRE - Z_BASE) + dy


def suavitza(v, r):
    k = np.ones(2 * r + 1) / (2 * r + 1)
    return np.convolve(np.pad(v, r, mode='edge'), k, mode='valid')


def rel(xs, ys):
    """Punts com a ordres relatives (l dx dy) amb enters: l'SVG va dins de cada pàgina i ha de pesar poc."""
    ys = np.round(ys).astype(int)
    out = []
    for i in range(1, len(xs)):
        out.append('%d %d' % (xs[i] - xs[i - 1], ys[i] - ys[i - 1]))
    return ys[0], ' '.join(out).replace(' -', '-')


def cami(ys):
    xs = np.arange(len(ys)) * PAS
    y0, r = rel(xs, ys)
    return 'M0 %d V%d l%s V%d Z' % (ALT, y0, r, ALT)


def neu(ys, ylim, opac, i):
    """Neu dels cims: entre la carena i un límit irregular per sota, només on la carena passa de ylim.
    És un sol polígon (carena endavant, límit enrere), sense clipPath, perquè pinti de pressa."""
    rng = np.random.default_rng(7 + int(ylim))
    xs = np.arange(len(ys)) * PAS
    vora = ylim + suavitza(rng.normal(0, 3.2, len(ys)), 2) * 1.6
    # els cims (més alts que el seu voltant) tenen més neu que els colls: gruix segons la prominència local
    prom = suavitza(ys, 14) - ys
    gruix = np.clip(5 + 1.7 * prom, 4, 34) + suavitza(rng.normal(0, 2.5, len(ys)), 1)
    vora = np.maximum(np.minimum(vora, ys + suavitza(gruix, 2)), ys)
    dalt = np.round(ys).astype(int)
    baix = np.maximum(np.round(vora).astype(int), dalt)
    _, r1 = rel(xs, dalt)
    _, r2 = rel(xs[::-1], baix[::-1])
    d = 'M0 %d l%s V%d l%s Z' % (dalt[0], r1, baix[-1], r2)
    return '<path class="sk-neu" data-f="%d" d="%s" style="fill:var(--mneu,#fff)" fill-opacity="%.2f"/>' % (i, d, opac)


# El Pedraforca: des del sud (com la resta de la silueta) els dos pollegons queden un darrere l'altre i
# no es veu la forca. Es dibuixa el seu perfil real nord-sud (com es veu des de Gósol, a l'oest), a la
# mateixa escala, al seu lloc i davant del Cadí; la franja del mig hi deixa de comptar-lo.
PEDRA = {'lon': 1.7050, 'n': 42.262, 's': 42.215, 'oest': 1.685, 'est': 1.730, 'dy': 54, 'eix_x': 1.6,
         'base': 1450, 'guany': 1.25}   # eix_x i guany (sobre la base, Saldes): una mica més ample i alt, com es veu des de Saldes, perquè es llegeixin les dues banyes i l'Enforcadura


def pedraforca(z, ix):
    """Perfil nord-sud del Pedraforca: x (unitats de l'SVG) i y, un punt per unitat."""
    p = PEDRA
    c0, c1 = [int(round((v - ix['oest']) / ix['pas_lon'])) for v in (p['oest'], p['est'])]
    perf = np.nanmax(z[fila(ix, p['n']):fila(ix, p['s']), c0:c1], axis=1)
    m_fila = 30.9                                      # metres per fila (1" de latitud)
    m_unitat = ix['pas_lon'] * 111320 * np.cos(np.radians(42.24)) * ix['ample'] / AMPLE
    n = int(len(perf) * m_fila / m_unitat * p['eix_x'])
    perf = banyes(perf)
    n = int(len(perf) * m_fila / m_unitat * p['eix_x'])
    # el tros de les banyes s'eixampla més que els vessants (com es veu des de Saldes): la V es llegeix
    i_s = int(np.argmax(perf))
    k = np.arange(len(perf))
    pes = 1 + 0.9 * np.exp(-0.5 * ((k - (i_s + 9)) / 8) ** 2)   # centrat a l'Enforcadura
    pos = np.concatenate([[0], np.cumsum((pes[:-1] + pes[1:]) / 2)])
    pos = pos / pos[-1] * (len(perf) - 1)
    n = int(n * 1.25)
    zv = np.interp(np.linspace(0, len(perf) - 1, n), pos, perf)
    xc = x_de(ix, p['lon'])
    xs = xc - n / 2 + np.arange(n)
    return xs, y_de(alca(zv), p['dy']), zv


def banyes(perf):
    """El relleu de 30 m arrodoneix les banyes: es porten a les altituds oficials (ICGC) del Pollegó Superior
    (2.506 m), l'Enforcadura (~2.370 m) i el Pollegó Inferior (2.445 m), amb una correcció local i suau."""
    perf = perf.astype(float).copy()
    i_s = int(np.argmax(perf))
    i_n = i_s + 3 + int(np.argmin(perf[i_s + 3:i_s + 14]))    # l'Enforcadura, al sud del Superior
    i_i = i_n + 1 + int(np.argmax(perf[i_n + 1:i_n + 8]))     # i l'Inferior, després
    ample = max(3, (i_i - i_s) // 2)
    punts = [i_s - ample, i_s, i_n, i_i, i_i + ample]
    corr = [0, 2506 - perf[i_s], min(0, 2370 - perf[i_n]), 2445 - perf[i_i], 0]
    perf = perf + np.interp(np.arange(len(perf)), punts, corr)
    # Des de Saldes (la vista clàssica) les dues banyes semblen bessones: l'Inferior és més a prop i es veu
    # gairebé tan alt i dret com el Superior. Es dibuixa com el mirall del Superior a l'altra banda de l'Enforcadura,
    # una mica més baix, i s'enganxa al vessant sud real quan el troba.
    d, m = i_n - i_s, 10
    t = np.arange(d + m + 1)
    w = np.clip(t / d, 0, 1)
    mirall = perf[i_n - t] - (2506 - 2480) * w
    resta = perf[i_i + 1:]
    j = int(np.argmax(resta <= mirall[-1])) if np.any(resta <= mirall[-1]) else len(resta) - 1
    return np.concatenate([perf[:i_n], mirall, resta[j + 1:]])


def alca(zv):
    return PEDRA['base'] + (zv - PEDRA['base']) * PEDRA['guany']


def cami_x(xs, ys, base):
    pts = ' '.join('%.0f %.1f' % (x, y) for x, y in zip(xs, ys))
    return 'M%.0f %d L%s L%.0f %d Z' % (xs[0], base, pts, xs[-1], base)


def svg_i_etiquetes(z, ix):
    peces, perfils = [], []
    for i, f in enumerate(FRANGES):
        ys = y_de(suavitza(perfil(z, ix, f['n'], f['s'], f.get('tall')), 1), f['dy'])
        if f.get('dy_est'):
            l0, l1, dy1 = f['dy_est']
            xs_ = np.arange(len(ys)) * PAS
            t = np.clip((xs_ - x_de(ix, l0)) / (x_de(ix, l1) - x_de(ix, l0)), 0, 1)
            ys = ys - (f['dy'] - dy1) * t * t * (3 - 2 * t)
        if f['s'] <= PEDRA['s'] < f['n']:          # sense el Pedraforca: darrere seu hi ha el Cadí
            sense = y_de(suavitza(perfil(z, ix, f['n'], PEDRA['n']), 1), f['dy'])
            xp = x_de(ix, PEDRA['lon']) / PAS
            pes = np.clip(1.5 - np.abs(np.arange(len(ys)) - xp) / 6, 0, 1)
            ys = ys * (1 - pes) + sense * pes
        perfils.append(ys)
        d = cami(ys)
        idc = 'sk%d' % i
        # degradat vertical: la carena més clara i la base més fosca, com la boira de la vall
        peces.append('<linearGradient id="%sg" gradientUnits="userSpaceOnUse" x1="0" y1="%d" x2="0" y2="%d">'
                     '<stop offset="0" style="stop-color:var(--m%da,%s)"/><stop offset="1" style="stop-color:var(--m%db,%s)"/></linearGradient>'
                     % (idc, ys.min(), ALT, i, f['color'], i, f['fons']))
        peces.append('<path class="sk-f" data-dy="%d" d="%s" fill="url(#%sg)" fill-opacity="%.2f"/>' % (f['dy'], d, idc, f['op']))
        # sempre hi ha un camí de neu per franja (encara que sigui buit): cel.js el redibuixa amb la cota d'avui
        peces.append(neu(ys, y_de(COTA_NEU, f['dy']), f['neu'], i))
    pxs, pys, pzv = pedraforca(z, ix)
    # el Pedraforca amb el mateix degradat que la franja de davant, sense línies: roca fosca davant del Cadí nevat
    peces.append('<linearGradient id="skpg" gradientUnits="userSpaceOnUse" x1="0" y1="%d" x2="0" y2="%d">'
                 '<stop offset="0" style="stop-color:var(--m2a,#4a70a3)"/><stop offset="1" style="stop-color:var(--m2b,#22426e)"/></linearGradient>'
                 % (pys.min(), ALT - 20))
    peces.append('<path d="%s" fill="url(#skpg)"/>' % cami_x(pxs, pys, ALT))
    cap = pzv > 2330                                   # neu només a dalt dels dos pollegons; les parets són roca
    if cap.any():
        k = np.flatnonzero(cap)
        dalt, baix = pys[k], np.minimum(pys[k] + 1.5 + (pzv[k] - 2330) / 40, y_de(alca(2330), PEDRA['dy']))
        pts = ' '.join('%.0f %.1f' % v for v in zip(pxs[k], dalt)) + ' ' + ' '.join('%.0f %.1f' % v for v in zip(pxs[k][::-1], baix[::-1]))
        peces.append('<path d="M%s Z" style="fill:var(--mneu,#fff)" fill-opacity=".85"/>' % pts)
    pp = PRIMER_PLA
    zp = suavitza(perfil(z, ix, pp['n'], pp['s']), 8)
    ys = pp['y0'] - (zp - zp.min()) / (zp.max() - zp.min()) * (pp['y0'] - pp['y1'])
    peces.append('<path d="%s" class="primer-pla" fill="#ecf3fa"/>' % cami(ys))
    # data-esc: escala altitud -> y (cel.js la fa servir per dibuixar la neu fins a la cota d'avui)
    svg = ('<svg class="muntanyes" viewBox="0 0 %d %d" preserveAspectRatio="none" aria-hidden="true" data-esc="%d %d %d %d">\n%s\n</svg>'
           % (AMPLE, ALT, Y_SOSTRE, Z_SOSTRE, Y_BASE, Z_BASE, '\n'.join(peces)))

    # Etiquetes: sobre el punt més alt de la silueta a ±8 unitats del cim, a la franja on és
    ets = []
    for nom, lon, lat, *cl in CIMS:
        if nom == 'Pedraforca':                        # sobre el pollegó superior del perfil propi
            j = int(np.argmin(pys))
            ets.append('<span class="%s" data-lloc="%s" style="left:%.2f%%;top:%.1f%%">%s</span>' % (' '.join(cl), FITXES[nom], pxs[j] / AMPLE * 100, pys[j] / ALT * 100, nom))
            continue
        fi = next(i for i, f in enumerate(FRANGES) if f['s'] <= lat <= f['n']) if lat >= FRANGES[-1]['s'] else None
        if fi is None:
            continue
        x = x_de(ix, lon)
        j0, j1 = max(0, int(x / PAS) - 2), int(x / PAS) + 3
        ys = perfils[fi]
        j = j0 + int(np.argmin(ys[j0:j1]))
        # tapat per una franja de davant? llavors no s'etiqueta
        if any(perfils[k][j] < ys[j] - 2 for k in range(fi + 1, len(FRANGES))):
            continue
        cls = (['vora'] if j * PAS < 40 else []) + cl    # l'Aneto, a la vora: el nom va a la dreta del cim
        esq = ' class="%s"' % ' '.join(cls) if cls else ''
        lloc = FITXES.get(nom)
        dl = ' data-lloc="%s"' % lloc if lloc else ''
        # amb creu, el nom i el seu pal comencen a dalt de la creu (8 unitats), a la mateixa distància que els altres del cim
        ytop = ys[j] + 1 - 8 if (cl and 'creu' in cl[0]) else ys[j]
        ets.append('<span%s%s style="left:%.2f%%;top:%.1f%%">%s</span>' % (esq, dl, j * PAS / AMPLE * 100, ytop / ALT * 100, nom))
        if 'creu' in cl[0] if cl else False:           # la creu del cim (Pica d'Estats, Puigmal), petita, les dues del mateix color fosc
            cx, cy = j * PAS, ys[j] + 1
            campana = ('<circle cx="%.1f" cy="%.0f" r=".9" style="fill:var(--m1b,#7d9fcb)"/>' % (cx + 1.2, cy - 4)) if nom == 'Puigmal' else ''
            svg = svg.replace('\n</svg>', '\n<path class="sk-creu" d="M%d %.0f v-8 M%.1f %.0f h5" fill="none" style="stroke:var(--m1b,#7d9fcb)"'
                              ' stroke-width="1.3" stroke-linecap="round" vector-effect="non-scaling-stroke"/>%s\n</svg>' % (cx, cy, cx - 2.5, cy - 6, campana))
    etiquetes = '<div class="cims-sk" aria-hidden="true">%s</div>' % ''.join(ets)
    return svg, etiquetes


PATRO = re.compile(r'(?:<div class="estels".*?</div>\s*<div class="astre".*?</div>\s*)?(?:<div class="nuvols".*?</div>\s*)?'
                   r'<svg class="muntanyes".*?</svg>(?:\s*<div class="boira".*?</div>)?'
                   r'(?:\s*<div class="cims-sk".*?</div>)?(?:\s*<script id="cel">.*?</script>)?', re.S)

# Cel segons l'hora (scripts/cel.js): estels, sol o lluna i núvols que passen, darrere de les muntanyes i el guió, compactat
CEL_HTML = ('<div class="estels" aria-hidden="true"></div>\n'
            '<div class="astre" hidden aria-hidden="true"><svg viewBox="-1 -1 2 2"><circle r="1"/><path/></svg></div>\n'
            '<div class="nuvols" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>\n')
# Boira de vall per davant de les carenes (només CSS, molt suau)
BOIRA_HTML = '<div class="boira" aria-hidden="true"><i></i><i></i></div>'


def cel_js():
    font = open(os.path.join(ARREL, 'scripts', 'cel.js'), encoding='utf-8').read()
    linies = []
    for l in font.splitlines():
        l = re.sub(r'\s+//\s.*$', '', l).strip()
        if l and not l.startswith('//'):
            linies.append(l)
    return '<script id="cel">' + '\n'.join(linies) + '</script>'


def escriu(svg, etiquetes):
    bloc = CEL_HTML + svg + '\n' + BOIRA_HTML + '\n' + etiquetes + '\n' + cel_js()
    canviats = 0
    for p in sorted(glob.glob(os.path.join(ARREL, '**', '*.html'), recursive=True)):
        if '/vendor/' in p or '/.git/' in p:
            continue
        s = open(p, encoding='utf-8').read()
        if '<svg class="muntanyes"' not in s:
            continue
        nou = PATRO.sub(lambda m: bloc, s, count=1)
        if nou != s:
            open(p, 'w', encoding='utf-8').write(nou)
            canviats += 1
    return canviats


def escriu_cel():
    """Només el guió del cel (scripts/cel.js), amb la silueta que ja hi ha a cada pàgina: python3 scripts/skyline.py --cel"""
    nou, n = cel_js(), 0
    for p in sorted(glob.glob(os.path.join(ARREL, '**', '*.html'), recursive=True)):
        s = open(p, encoding='utf-8').read()
        r = re.sub(r'<script id="cel">.*?</script>', lambda m: nou, s, count=1, flags=re.S)
        if r != s:
            open(p, 'w', encoding='utf-8').write(r)
            n += 1
    return n


def main():
    if '--cel' in sys.argv:
        print('cel: %d pàgines actualitzades' % escriu_cel())
        return
    z, ix = carrega()
    svg, etiquetes = svg_i_etiquetes(z, ix)
    n = escriu(svg, etiquetes)
    print('skyline: %d bytes, %d pàgines actualitzades' % (len(svg) + len(etiquetes), n))


if __name__ == '__main__':
    main()
