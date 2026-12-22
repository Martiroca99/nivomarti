"""Revisió automàtica del paquet d'Instagram abans que surti.

Cada text que es dibuixa a una imatge queda registrat (text, caixa, imatge). Abans de desar cada peça es comprova:
  · que cap text surti de la imatge ni dels marges (3 % de l'ample),
  · que cap text caigui sobre la silueta de muntanyes del peu (zona marcada per cel()),
  · que dos textos no es trepitgin,
  · l'ortografia en català (hunspell + diccionari ca) dels textos de la imatge i del peu de foto,
  · regles d'estil del projecte: «avui» només si la imatge és d'avui, abreviatures de mes amb punt,
    «a mitjans de», espais dobles, majúscula després de punt.
Les peces amb errors no surten al paquet i queden escrites a revisio.txt.
"""
import re
import shutil
import subprocess

from PIL import ImageDraw

_REG = {}          # id(imatge) -> [(text, (x0, y0, x1, y1))]
_PROHIBIT = {}     # id(imatge) -> y a partir de la qual hi ha la silueta (cap text)
_MUT = [0]         # >0 mentre spaced() dibuixa lletra a lletra (ja s'ha registrat la paraula sencera)
_text_original = ImageDraw.ImageDraw.text


def _text(self, xy, text, fill=None, font=None, anchor=None, *a, **k):
    if not _MUT[0] and isinstance(text, str) and text.strip() and getattr(self, '_image', None) is not None:
        try:
            bb = self.textbbox(xy, text, font=font, anchor=anchor)
        except (ValueError, TypeError):
            bb = None
        if bb:
            _REG.setdefault(id(self._image), []).append((text, bb))
    return _text_original(self, xy, text, fill, font, anchor, *a, **k)


ImageDraw.ImageDraw.text = _text


def registra(d, text, bb):
    """Per a textos dibuixats lletra a lletra (spaced): registra la paraula sencera un sol cop."""
    _REG.setdefault(id(d._image), []).append((text, bb))


class muda:
    def __enter__(self):
        _MUT[0] += 1

    def __exit__(self, *a):
        _MUT[0] -= 1


def silueta(im, y):
    _PROHIBIT[id(im)] = y
    return im


def textos(im):
    return [t for t, _ in _REG.get(id(im), [])]


def oblida(im):
    _REG.pop(id(im), None)
    _PROHIBIT.pop(id(im), None)


def trasllada(de, a):
    """Quan una imatge es converteix (convert, resize…) els textos passen a la nova."""
    if id(de) in _REG:
        _REG[id(a)] = _REG.pop(id(de))
    if id(de) in _PROHIBIT:
        _PROHIBIT[id(a)] = _PROHIBIT.pop(id(de))


# ---------------------------------------------------------------- comprovacions de les imatges
def maquetacio(im):
    W, H = im.size
    m = round(W * .03)
    err = []
    caixes = _REG.get(id(im), [])
    yp = _PROHIBIT.get(id(im))
    for t, (x0, y0, x1, y1) in caixes:
        if x0 < m - 2 or x1 > W - m + 2 or y0 < 0 or y1 > H:
            err.append('text fora de la imatge o del marge: «%s»' % t)
        elif yp is not None and y1 > yp:
            err.append('text sobre les muntanyes del peu: «%s»' % t)
    for i, (t, a) in enumerate(caixes):
        for u, b in caixes[i + 1:]:
            ix = min(a[2], b[2]) - max(a[0], b[0])
            iy = min(a[3], b[3]) - max(a[1], b[1])
            if ix > 4 and iy > 4 and ix * iy > .15 * min((a[2] - a[0]) * (a[3] - a[1]), (b[2] - b[0]) * (b[3] - b[1])):
                err.append('textos trepitjats: «%s» i «%s»' % (t, u))
    return err


# ---------------------------------------------------------------- ortografia i estil
MESOS_ABR = r'(?:gen|febr|abr|jul|ag|set|oct|nov|des)'
PROPIS = {'Sentinel', 'Copernicus', 'Landsat', 'MODIS', 'NASA', 'ESA', 'NDSI', 'XEMA', 'BPA', 'ICGC', 'OpenStreetMap', 'Meteocat',
          'Meteomuntanya', 'BETA', 'ERA5', 'km', 'cm', 'nivològiques', 'nivològica', 'nivològic', 'nivoclimàtiques',
          'laneuenxifres', 'story', 'stories', 'martiroca99', 'nivomarti', 'Generalitat', 'Pirineu', 'Prepirineu', 'Aran', 'Ribagorçana',
          'Pallaresa', 'Cadí', 'Moixeró', 'Freser', 'Ter', 'Perafita', 'Puigpedrós', 'raquetes', 'skimo', 'freeride'}
_hun = {}


def _dicc():
    return shutil.which('hunspell') is not None


def mal_escrites(paraules, extra=()):
    """Paraules que el diccionari català no coneix (sense noms propis de les dades)."""
    if not _dicc():
        return []
    noves = [p for p in paraules if p not in _hun]
    if noves:
        r = subprocess.run(['hunspell', '-i', 'utf-8', '-d', 'ca', '-l'], input='\n'.join(noves), capture_output=True, text=True)
        dolentes = set(r.stdout.split())
        for p in noves:
            _hun[p] = p not in dolentes
    return sorted({p for p in paraules if not _hun[p] and p not in PROPIS and p not in extra})


def paraules(t):
    t = re.sub(r'https?://\S+|\S+\.github\.io\S*|#\w+|@\w+', ' ', t)
    out = []
    for w in re.findall(r"[A-Za-zÀ-ÿ·'’-]+", t):
        w = w.replace('’', "'").strip("'-·")
        w = re.sub(r"^(?:[dlnsmt]|qu)'", '', w, flags=re.I)        # d'aquest, l'àmbit
        w = re.sub(r"'(?:l|ls|n|s|m|t|ns|us|hi|ho)$", '', w)        # dona'l
        for p in w.split('-'):
            if len(p) > 1 and not p.isupper():
                out.append(p)
    return out


def estil(t, img_avui):
    err = []
    t_ = re.sub(r"tal dia com avui|d'avui", '', t, flags=re.I)
    if not img_avui and re.search(r'\bavui\b', t_, re.I):
        err.append('diu «avui» però la imatge no és d\'avui: «%s»' % t[:80])
    if re.search(r'\b\d{1,2} %s\b(?!\.)' % MESOS_ABR, t):
        err.append('abreviatura de mes sense punt: «%s»' % t[:80])
    if re.search(r'\b[Mm]itjan (?:de )?(?:gener|febrer|març|abril|maig|juny|juliol|agost|setembre|octubre|novembre|desembre)', t):
        err.append('cal «a mitjans de»: «%s»' % t[:80])
    if any('  ' in ln.strip() for ln in t.split('\n')) or re.search(r' [,.;:]', t):
        err.append('espais mal posats: «%s»' % t[:80])
    if re.search(r'[.!?] [a-zà-ÿ]', re.sub(r'\b%s\.' % MESOS_ABR, 'X', t)):
        err.append('minúscula després de punt: «%s»' % t[:80])
    return err


def revisa_text(t, img_avui, extra=()):
    e = estil(t, img_avui)
    m = mal_escrites(paraules(t), extra)
    if m:
        e.append('ortografia: %s' % ', '.join(m))
    return e
