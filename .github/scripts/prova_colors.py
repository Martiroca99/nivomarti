"""Els colors que cal distingir en un gràfic o en un mapa es distingeixen també amb daltonisme i es veuen sobre el fons.

python3 .github/scripts/prova_colors.py     (sense dependències)

Llegeix les paletes del codi i, per a cada parella de colors que surten junts, en calcula la diferència (CIEDE2000) tal com
la veu una persona sense daltonisme i amb protanopia, deuteranopia i tritanopia (Machado et al. 2009, el cas més sever).
Els colors del perill d'allaus no hi són: són els oficials de l'escala europea i no es poden canviar. L'1 i el 2 es confonen,
i per això el grau sempre porta el número escrit (es comprova a sota).
"""
import math
import re
import sys
from pathlib import Path

ARREL = Path(__file__).resolve().parents[2]
MINIM = {'normal': 15, 'protanopia': 11, 'deuteranopia': 11, 'tritanopia': 9}   # per sota de 10, dues línies fines es confonen
CONTRAST = 2.4                       # línies de gràfic, sempre amb el nom al costat o en tocar; els textos els mira axe (prova_lectura.js)
FONS = {'clar': '#ffffff', 'fosc': '#122036'}
VISTA = {
    'normal': ((1, 0, 0), (0, 1, 0), (0, 0, 1)),
    'protanopia': ((.152286, 1.052583, -.204868), (.114503, .786281, .099216), (-.003882, -.048116, 1.051998)),
    'deuteranopia': ((.367322, .860646, -.227968), (.280085, .672501, .047413), (-.011820, .042940, .968881)),
    'tritanopia': ((1.255528, -.076749, -.178779), (-.078411, .930809, .147602), (.004733, .691367, .303900)),
}
XYZ = ((.4124564, .3575761, .1804375), (.2126729, .7151522, .0721750), (.0193339, .1191920, .9503041))


def per(m, v):
    return [sum(a * b for a, b in zip(f, v)) for f in m]


def lineal(color):
    v = [int(color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in v]


def contrast(a, b):
    x, y = sorted(per(XYZ, lineal(c))[1] for c in (a, b))
    return (y + .05) / (x + .05)


def lab(color, vista):
    v = [min(1, max(0, c)) for c in per(VISTA[vista], lineal(color))]
    f = [t ** (1 / 3) if t > .008856 else 7.787 * t + 16 / 116 for t in (c / n for c, n in zip(per(XYZ, v), (.95047, 1, 1.08883)))]
    return 116 * f[1] - 16, 500 * (f[0] - f[1]), 200 * (f[1] - f[2])


def diferencia(p, q):
    """CIEDE2000 (Sharma et al. 2005)."""
    (l1, a1, b1), (l2, a2, b2) = p, q
    g = lambda c: math.sqrt(c ** 7 / (c ** 7 + 25 ** 7))
    e = 1 + .5 * (1 - g((math.hypot(a1, b1) + math.hypot(a2, b2)) / 2))
    c1, c2 = math.hypot(a1 * e, b1), math.hypot(a2 * e, b2)
    h1, h2 = (math.degrees(math.atan2(b, a * e)) % 360 for a, b in ((a1, b1), (a2, b2)))
    dh = 0 if c1 * c2 == 0 else (h2 - h1 + 180) % 360 - 180
    hm = h1 + h2 if c1 * c2 == 0 else (h1 + dh / 2) % 360
    lm, cm = (l1 + l2) / 2, (c1 + c2) / 2
    cos = lambda k, o: math.cos(math.radians(k * hm + o))
    t = 1 - .17 * cos(1, -30) + .24 * cos(2, 0) + .32 * cos(3, 6) - .2 * cos(4, -63)
    dl = (l2 - l1) / (1 + .015 * (lm - 50) ** 2 / math.sqrt(20 + (lm - 50) ** 2))
    dc = (c2 - c1) / (1 + .045 * cm)
    dt = 2 * math.sqrt(c1 * c2) * math.sin(math.radians(dh / 2)) / (1 + .015 * cm * t)
    r = -2 * g(cm) * math.sin(math.radians(60 * math.exp(-((hm - 275) / 25) ** 2)))
    return math.sqrt(dl ** 2 + dc ** 2 + dt ** 2 + r * dc * dt)


def llegeix(fitxer, patro):
    """Els colors del tros de codi que segueix `patro`, fins al final de la línia."""
    m = re.search(patro + r'(.*)', (ARREL / fitxer).read_text(encoding='utf-8'))
    if not m:
        print(f'::error::{fitxer}: no trobo «{patro}»: si la paleta ha canviat de lloc, posa-la al dia aquí')
        sys.exit(1)
    return re.findall(r'#[0-9a-f]{6}', m.group(1))


NEU = ['#1f6feb', '#5aa2ff']         # la línia de la temporada (total), que surt amb les orientacions
paletes = []
for f in ('index.html', 'clima.js'):
    clar = llegeix(f, r'var ORIENT = ')
    nord = llegeix(f, r'function colorOr\(o\)')[0]
    paletes += [(f'{f}: orientacions', 'clar', clar + NEU[:1]), (f'{f}: orientacions', 'fosc', [nord] + clar[1:] + NEU[1:])]
for f, patro in (('fusio.js', r'var COL = '), ('grans-nevades.js', r'var COL = ')):
    c = llegeix(f, patro)
    paletes += [(f, 'clar', c[::2]), (f, 'fosc', c[1::2])]
paletes += [('laboratori.js', 'clar', llegeix('laboratori.js', r'var PAL_C = ')), ('laboratori.js', 'fosc', llegeix('laboratori.js', r'var PAL_F = '))]
c = llegeix('muntanya-seccions.js', r'var COLORS_C = ')
paletes += [('muntanya-seccions.js: estacions', 'clar', c[:6]), ('muntanya-seccions.js: estacions', 'fosc', c[6:])]
# Sobre el mapa (sense contrast amb el fons): neu, clapes, sense neu, núvol i fora de l'àmbit
mapes = [('ruta.js', None, llegeix('ruta.js', r'var COLORS = ')), ('sortida.js', None, llegeix('sortida.js', r'var COLORS = ')),
         ('neu3d.js: ruta', None, llegeix('neu3d.js', r'const COL_NEU = ')), ('estil.css: % de neu, clar', None, llegeix('estil.css', r':root \{ (?=--neu-p70)')),
         # de nit, els tres blaus de nit i el marró de dia, que no canvia
         ('estil.css: % de neu, fosc', None, llegeix('estil.css', r':root\[data-tema="fosc"\] \{ (?=--neu-p70)') + llegeix('estil.css', r'--neu-p0: ')[:1]),
         ('muntanya.js: punts', None, re.findall(r"\['(#[0-9a-f]{6})'", re.search(r"return p >= 70 \? \[.*", (ARREL / 'muntanya.js').read_text(encoding='utf-8')).group(0)))]

errors = 0
for nom, tema, colors in paletes + mapes:
    parelles = [(a, b) for i, a in enumerate(colors) for b in colors[:i]]
    pitjor = {}
    for vista, minim in MINIM.items():
        pitjor[vista], a, b = min((diferencia(lab(a, vista), lab(b, vista)), a, b) for a, b in parelles)
        if pitjor[vista] < minim:
            errors += 1
            print(f'::error::{nom} ({tema}): {a} i {b} es confonen amb visió {vista}: {pitjor[vista]:.1f}, i cal {minim}')
    for a in colors if tema else ():
        if contrast(a, FONS[tema]) < CONTRAST:
            errors += 1
            print(f'::error::{nom} ({tema}): {a} gairebé no es veu sobre el fons ({contrast(a, FONS[tema]):.1f}:1)')
    print(f'{nom}{" · " + tema if tema else ""}: ' + ', '.join(f'{v} {d:.0f}' for v, d in pitjor.items()))

# El grau de perill d'allaus, sempre amb el número: l'1 i el 2 no es distingeixen només pel color
franja = re.search(r'rd-franja.*?</span>', (ARREL / 'resposta.js').read_text(encoding='utf-8'), re.S).group(0)
if not re.search(r"'>' \+ \(z\.g \|\| ", franja):
    errors += 1
    print('::error::resposta.js: els quadrets del perill per zones han perdut el número')
print(f'{errors} errors')
sys.exit(1 if errors else 0)
