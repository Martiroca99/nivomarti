"""Pàgines dels cims, les estacions d'esquí i els refugis (cims/*.html, estacions/*.html, refugis/*.html, en català, castellà i anglès)
i dades/llocs.json amb la neu d'avui de cada lloc. Sense Earth Engine: només fitxers que ja hi ha al repositori.

Fonts (totes ja al web):
  muntanya.js -> LLOCS         llista de cims i estacions (una sola llista per a tot el web)
  dades/actual.json            última imatge Sentinel-2: perfils de % nevat per zona, franja i orientació, cota
  dades/mapa_neu_capa.png      capa de neu de vista general (la mateixa xifra que muntanya.html, funció avalua)
  dades/neu/neu_F_C.png        capa de neu de 20 m (Web Mercator): neu, clapes, núvol
  dades/relleu/                relleu Copernicus GLO-30 (~30 m): altitud i orientació de cada punt de les pistes
  dades/perfils.json           perfils de totes les imatges Sentinel-2 des del 2017 (per a «l'habitual»)
  dades/pistes_osm.json        pistes d'esquí d'OpenStreetMap (scripts/pistes_osm.py)

Mètode (documentat a la pàgina, BETA):
  Cim: xifra principal = exactament la de muntanya.html (mitjana del % nevat de la franja i orientació de la ruta
       a la zona i dels píxels nevats a 500 m). Estat del cim = la mateixa regla que punt.js (3 x 3 píxels de 20 m).
  Refugi: exactament com un cim, al punt del refugi (l'adreça és l'id de muntanya.js sense «ref-»).
  Estació: % de neu sobre les pistes = píxels de 20 m que toquen una pista (neu = 1, clapes = 0,5; núvol a part).
  Habitual: el % nevat de la zona a l'altitud i orientació del lloc (o de cada punt de les pistes) a cada imatge
       Sentinel-2 des del 2017, interpolat al mateix dia de la temporada; mitjana i terç central de les altres
       temporades, i la mateixa regla de judici que la portada (index.html, judiciHabitual).
"""
import datetime as dt, html, json, math, os, re, sys
from PIL import Image
from serie_s2 import judici

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = 'https://laneuenxifres.cat/'
IDIOMES = ['ca', 'es', 'en']
LOCALE = {'ca': 'ca_ES', 'es': 'es_ES', 'en': 'en_GB'}
TOT = "Tota l'àrea"
# Màxim de dies entre dues imatges clares per interpolar (el mateix que index.html MAX_FORAT i la resta de còpies)
MAX_FORAT = 15
ORDRE = ['total', 'N', 'E', 'S', 'O']

# Estacions amb domini esquiable a OpenStreetMap (landuse=winter_sports): les pistes de dins el domini són de l'estació.
# Les altres agafen les pistes a menys de RADI_KM del punt de LLOCS que no són de cap domini.
DOMINIS = {
    'baqueira': 'Baqueira/Beret', 'boi-taull': "Estació d'esquí Boí-Taüll", 'espot': 'Espot Esquí', 'port-aine': 'Port Ainé',
    'tavascan': "Estació d'esquí Tavascan", 'port-comte': "Estació d'esquí Port del Comte", 'masella': "Estació d'esquí de Masella",
    'la-molina': "Estació d'esquí de la Molina", 'vallter': 'Vallter 2000'
}
RADI_KM = 4.0
# Estacions amb pàgina encara que OpenStreetMap no en tingui els circuits, o només un tros: {id: km oficials (llocs_pagines.py,
# OFICIAL)}. Si n'hi ha dibuixats menys de la meitat surten sense %: 2,5 dels 31 km d'Aransa (desembre del 2026), tots a tocar
# de la base, no diuen com està l'estació. Quan OpenStreetMap els tingui, el % surt sol. Lles: els que hi ha a prop són els d'Aransa.
SENSE_PISTES = {'lles': 25, 'aransa': 31}


def ruta(*c):
    return os.path.join(ARREL, *c)


def llegeix(*c):
    return json.load(open(ruta(*c), encoding='utf-8'))


# =============================== LLOCS (de muntanya.js) ===============================
def llocs():
    src = open(ruta('muntanya.js'), encoding='utf-8').read()
    bloc = src[src.index('var LLOCS = ['):src.index('].map(function (l)')]
    out = []
    for m in re.finditer(r"\['([\w-]+)', (\"[^\"]*\"|'(?:[^'\\]|\\.)*'), '(cim|estacio|refugi)', ([\d.]+), ([\d.]+), (\d+), '(\w)'\]", bloc):
        nom = m.group(2)[1:-1].replace("\\'", "'")
        out.append({'id': m.group(1), 'nom': nom, 'tipus': m.group(3), 'lat': float(m.group(4)), 'lon': float(m.group(5)),
                    'alt': int(m.group(6)), 'or': m.group(7)})
    return out


# =============================== GEOMETRIA ===============================
def dins_anell(x, y, a):
    dins, j = False, len(a) - 1
    for i in range(len(a)):
        if (a[i][1] > y) != (a[j][1] > y) and x < (a[j][0] - a[i][0]) * (y - a[i][1]) / (a[j][1] - a[i][1]) + a[i][0]:
            dins = not dins
        j = i
    return dins


def km(a, b, c, d):
    return math.hypot((a - c) * 110.574, (b - d) * 111.320 * math.cos(math.radians((a + c) / 2)))


class Zones:
    def __init__(self):
        self.f = []
        for f in llegeix('dades', 'zones.geojson')['features']:
            g = f['geometry']
            pols = [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']
            anells = [p[0] for p in pols]
            caixes = [(min(c[0] for c in a), min(c[1] for c in a), max(c[0] for c in a), max(c[1] for c in a)) for a in anells]
            self.f.append((f['properties']['nom'], anells, caixes))

    def de(self, lat, lon):
        """Com muntanya.js zonaDe: la zona que el conté o, si cap, la més propera (dins=False)."""
        millor, dmin = None, 1e9
        for nom, anells, caixes in self.f:
            for a, cx in zip(anells, caixes):
                if cx[0] <= lon <= cx[2] and cx[1] <= lat <= cx[3] and dins_anell(lon, lat, a):
                    return {'nom': nom, 'dins': True}
        for nom, anells, _ in self.f:
            for a in anells:
                for c in a:
                    d = km(lat, lon, c[1], c[0])
                    if d < dmin:
                        dmin, millor = d, {'nom': nom, 'dins': False, 'km': d}
        return millor


def toca_limit(lat, lon, zones, m):
    """Cert si a `m` metres del punt (nord, sud, est o oest) ja s'és fora de les zones."""
    dy, dx = m / 110574, m / (111320 * math.cos(math.radians(lat)))
    return any(not zones.de(lat + a * dy, lon + b * dx)['dins'] for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1)))


# =============================== CAPES DE NEU ===============================
def merc(lat):
    r = math.radians(lat)
    return math.log(math.tan(math.pi / 4 + r / 2))


class Neu20:
    """Capa de 20 m (peces Web Mercator). Classe d'un píxel: 'neu', 'clapes', 'nuvol' o None (sense neu o fora)."""

    def __init__(self, mapa):
        self.parts = []
        for p in mapa['capes']['neu_parts']:
            im = Image.open(ruta(p['fitxer'])).convert('RGBA')
            self.parts.append((p['limits'], im.size, im.load()))

    def pixel(self, lat, lon):
        for l, (w, h), px in self.parts:
            if l[0][0] <= lat <= l[1][0] and l[0][1] <= lon <= l[1][1]:
                x = (lon - l[0][1]) / (l[1][1] - l[0][1]) * w
                y = (merc(l[1][0]) - merc(lat)) / (merc(l[1][0]) - merc(l[0][0])) * h
                return px, w, h, x, y
        return None

    @staticmethod
    def classe(c):
        r, g, b, a = c
        if a <= 40:
            return None
        if b > r + 40:
            return 'neu' if r < 100 else 'clapes'
        if r > 150 and g > 120 and b < 140:
            return 'nuvol'
        return None

    def estat(self, lat, lon):
        """La mateixa regla que punt.js (finestra de 3 x 3 píxels)."""
        q = self.pixel(lat, lon)
        if not q:
            return None
        px, w, h, x, y = q
        n = cl = nv = tot = 0
        for j in (-1, 0, 1):
            for i in (-1, 0, 1):
                X, Y = int(math.floor(x)) + i, int(math.floor(y)) + j
                if X < 0 or Y < 0 or X >= w or Y >= h:
                    continue
                tot += 1
                k = self.classe(px[X, Y])
                n += k == 'neu'
                cl += k == 'clapes'
                nv += k == 'nuvol'
        if not tot:
            return None
        if n / tot >= 0.45:
            return 'neu'
        if (n + cl) / tot >= 0.3:
            return 'clapes'
        if nv / tot >= 0.45:
            return 'nuvol'
        return 'sense'

    def clau(self, lat, lon):
        q = self.pixel(lat, lon)
        if not q:
            return None
        px, w, h, x, y = q
        X, Y = int(x), int(y)
        if X < 0 or Y < 0 or X >= w or Y >= h:
            return None
        return (id(px), X, Y), self.classe(px[X, Y])


class NeuGeneral:
    """dades/mapa_neu_capa.png amb la mateixa lectura que muntanya.js (neuLocal): així la xifra és idèntica."""

    def __init__(self, mapa):
        im = Image.open(ruta(mapa['capes']['neu'])).convert('RGBA')
        self.w, self.h = im.size
        self.px = im.load()
        self.lim = mapa['limits']

    def local(self, lat, lon, radi):
        s, w, n, e = self.lim[0][0], self.lim[0][1], self.lim[1][0], self.lim[1][1]
        if lat < s or lat > n or lon < w or lon > e:
            return None
        # La capa és en Web Mercator (com Gruix i Neu20): la fila no va amb la latitud. Comptada en línia recta, el cercle queia
        # fins a 122 m massa al nord del que es dibuixa al mapa (.github/scripts/prova_cercle_500.py)
        alt = (merc(n) - merc(s)) / self.h
        px, py = (lon - w) / (e - w) * self.w, (merc(n) - merc(lat)) / alt
        rx = radi / (111320 * math.cos(math.radians(lat))) / ((e - w) / self.w)
        ry = math.radians(radi / 110574) / math.cos(math.radians(lat)) / alt
        tot = neu = dubte = 0
        for y in range(math.floor(py - ry), math.ceil(py + ry) + 1):
            for x in range(math.floor(px - rx), math.ceil(px + rx) + 1):
                if x < 0 or y < 0 or x >= self.w or y >= self.h:
                    continue
                dx, dy = (x + 0.5 - px) / rx, (y + 0.5 - py) / ry      # des del centre del píxel
                if dx * dx + dy * dy > 1 and (x, y) != (math.floor(px), math.floor(py)):      # el píxel del punt, sempre: en una imatge gruixuda pot ser l'únic
                    continue
                r, g, b, a = self.px[x, y]
                tot += 1
                if a > 40:
                    if b > r + 40:
                        neu += 1 if r < 100 else 0.5
                    elif r > 150 and g > 120 and b < 110:
                        dubte += 1
                    else:
                        neu += 0.5
        # El % de neu és de la part vista: el que tapen els núvols no és terra sense neu
        return {'neu': 100 * neu / (tot - dubte) if tot > dubte else 0, 'dubte': 100 * dubte / tot} if tot else None


class Punts(list):
    """Llista de punts de la graella; on: (lat, lon) de cadascun, per saber què hi veien els mapes setmanals (gruix_llocs)."""
    on = ()


class ZonesNoves:
    """Si un punt surt de la imatge més nova de les zones de l'est (scripts/est.py): el seu píxel i els vuit del voltant són dins
    d'aquelles zones. La mateixa regla, i la mateixa graella, que deZonesNoves a gruix.js (.github/scripts/prova_gruix_est.py)."""

    W, H = 3000, 1720       # mapa_neu_capa.png

    def __init__(self, zones, limits):
        (s, self.w), (n, e) = limits
        self.kx, self.y1, self.pols, self.files = self.W / (e - self.w), merc(n), [], {}
        self.ky = self.H / (self.y1 - merc(s))
        for f in llegeix('dades', 'zones.geojson')['features']:
            if f['properties']['nom'] in zones:
                g = f['geometry']
                for p in [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']:
                    self.pols.append([[((c[0] - self.w) * self.kx, (self.y1 - merc(c[1])) * self.ky) for c in a] for a in p])

    def fila(self, y):
        if y not in self.files:
            r, c = bytearray(self.W), y + .5
            for p in self.pols:
                t = sorted(a[0] + (c - a[1]) / (b[1] - a[1]) * (b[0] - a[0]) for l in p for a, b in zip(l, l[1:]) if (a[1] <= c) != (b[1] <= c))
                for x0, x1 in zip(t[::2], t[1::2]):
                    i, j = max(0, math.ceil(x0 - .5)), min(self.W, max(0, math.ceil(x1 - .5)))
                    r[i:j] = b'\1' * max(0, j - i)
            self.files[y] = r
        return self.files[y]

    def te(self, lat, lon):
        x, y = math.floor((lon - self.w) * self.kx), math.floor((self.y1 - merc(lat)) * self.ky)
        return 1 <= x < self.W - 1 and 1 <= y < self.H - 1 and all(all(self.fila(j)[x - 1:x + 2]) for j in (y - 1, y, y + 1))


class Gruix:
    """Punts per al gruix estimat de cada fitxa (gruix.js, funció llocs): altitud, índex d'orientació x 100, què hi veia la
    imatge (1 neu; 0 sense neu; 2 sense neu, a la imatge més nova de les zones de l'est) i el píxel de patro_2000.webp (qualitat/gruix/v6/mapa_web.py), de la mateixa graella i amb la mateixa lectura que el mapa «Gruix de neu» de la portada."""

    MAX = 36     # punts per grup: prou per a la mitjana d'uns 500 m

    def __init__(self, mapa, zones_est=()):
        self.nou = ZonesNoves(zones_est, mapa['limits']) if zones_est else None
        self.rel = Image.open(ruta('dades', 'gruix', 'relleu_2000.webp')).convert('RGB').load()
        self.w, self.h = Image.open(ruta('dades', 'gruix', 'relleu_2000.webp')).size
        self.patro = Image.open(ruta('dades', 'gruix', 'patro_2000.webp')).convert('RGB').load()
        self.lim = llegeix('dades', 'cota', 'hipsometria.json')['limits']
        im = Image.open(ruta(mapa['capes']['neu'])).convert('RGBA')
        self.neu, self.nw, self.nh, self.nl = im.load(), im.size[0], im.size[1], mapa['limits']

    def xy(self, lat, lon, l, w, h):
        return int((lon - l[0][1]) / (l[1][1] - l[0][1]) * w), int((merc(l[1][0]) - merc(lat)) / (merc(l[1][0]) - merc(l[0][0])) * h)

    def centre(self, x, y):
        l = self.lim
        my = merc(l[1][0]) - (y + .5) / self.h * (merc(l[1][0]) - merc(l[0][0]))
        return math.degrees(2 * math.atan(math.exp(my)) - math.pi / 2), l[0][1] + (x + .5) / self.w * (l[1][1] - l[0][1])

    def punt(self, x, y):
        r, g, b = self.rel[x, y]
        if not 1 <= b <= 7:
            return None
        c = self.centre(x, y)
        X, Y = self.xy(*c, self.nl, self.nw, self.nh)
        vist = 0 <= X < self.nw and 0 <= Y < self.nh and self.neu[X, Y][3] > 40
        return [570 + 10 * (r - 1), g - 128, 1 if vist else 2 if self.nou and self.nou.te(*c) else 0, *self.patro[x, y]]

    def tria(self, claus):
        """Punts únics de la graella, repartits si n'hi ha massa."""
        ps = [(p, self.centre(*c)) for p, c in ((self.punt(x, y), (x, y)) for x, y in dict.fromkeys(claus) if 0 <= x < self.w and 0 <= y < self.h) if p]
        if len(ps) > self.MAX:
            ps = [ps[int((k + .5) * len(ps) / self.MAX)] for k in range(self.MAX)]
        q = Punts(p for p, _ in ps)
        q.on = [c for _, c in ps]
        return q

    def voltant(self, lat, lon, radi=500):
        x0, y0 = self.xy(lat, lon, self.lim, self.w, self.h)
        m = (self.lim[1][1] - self.lim[0][1]) / self.w * 111320 * math.cos(math.radians(lat))      # metres per píxel
        k = int(radi / m) + 1
        g = self.tria([(x0 + i, y0 + j) for j in range(-k, k + 1) for i in range(-k, k + 1) if math.hypot(i, j) * m <= radi])
        return [g] if g else None

    def baix_dalt(self, punts):
        """punts: [(alt, lat, lon)]. El quart més baix i el quart més alt."""
        p = sorted(q for q in punts if q[0])
        n = len(p) // 4
        if n < 3:
            return None
        g = [self.tria([self.xy(la, lo, self.lim, self.w, self.h) for _, la, lo in q]) for q in (p[:n], p[-n:])]
        return g if all(g) else None


class Bosc:
    """Part de l'entorn d'un lloc dins del bosc dens (dades/bosc/, scripts/bosc.py), on sovint no es veu la neu de terra."""

    def __init__(self):
        self.peces = [(p['limits'], Image.open(ruta(p['fitxer'])).convert('RGBA')) for p in llegeix('dades', 'bosc', 'index.json')['peces']]

    def dens(self, lat, lon):
        for l, im in self.peces:
            if l[0][0] <= lat <= l[1][0] and l[0][1] <= lon <= l[1][1]:
                w, h = im.size
                x = int((lon - l[0][1]) / (l[1][1] - l[0][1]) * w)
                y = int((merc(l[1][0]) - merc(lat)) / (merc(l[1][0]) - merc(l[0][0])) * h)
                return im.getpixel((min(x, w - 1), min(y, h - 1)))[3] > 0
        return False

    def voltant(self, lat, lon, radi=500, pas=25):
        k, dx = radi // pas, 111320 * math.cos(math.radians(lat))
        v = [self.dens(lat + j * pas / 110574, lon + i * pas / dx) for j in range(-k, k + 1) for i in range(-k, k + 1) if math.hypot(i, j) * pas <= radi]
        return js_round(100 * sum(v) / len(v))


# =============================== RELLEU ===============================
class Relleu:
    def __init__(self):
        self.idx = llegeix('dades', 'relleu', 'index.json')
        self.peces = {}

    def _peca(self, k):
        if k not in self.peces:
            if k not in self.idx['peces']:
                self.peces[k] = None
            else:
                im = Image.open(ruta('dades', 'relleu', 'r_%s.webp' % k)).convert('RGB')
                self.peces[k] = (im.size[0], im.load())
        return self.peces[k]

    def alt_pix(self, x, y):
        I = self.idx
        if x < 0 or y < 0 or x >= I['ample'] or y >= I['alt']:
            return None
        P = I['peca']
        p = self._peca('%d_%d' % (y // P, x // P))
        if not p:
            return None
        r, g, _ = p[1][x % P, y % P]
        v = r * 256 + g
        return v if v > 0 else None

    def punt(self, lat, lon):
        """Altitud (píxel més proper) i orientació de 4 sectors (Horn), o None."""
        I = self.idx
        X, Y = int((lon - I['oest']) / I['pas_lon']), int((I['nord'] - lat) / I['pas_lat'])
        z = [self.alt_pix(X + i, Y + j) for j in (-1, 0, 1) for i in (-1, 0, 1)]
        if any(v is None for v in z):
            a = self.alt_pix(X, Y)
            return (a, None) if a else None
        ddx = I['pas_lon'] * 111320 * math.cos(math.radians(lat))
        ddy = I['pas_lat'] * 110574
        gx = ((z[2] + 2 * z[5] + z[8]) - (z[0] + 2 * z[3] + z[6])) / (8 * ddx)
        gn = ((z[0] + 2 * z[1] + z[2]) - (z[6] + 2 * z[7] + z[8])) / (8 * ddy)
        pend = math.degrees(math.atan(math.hypot(gx, gn)))
        az = (math.degrees(math.atan2(-gx, -gn)) + 360) % 360
        return z[4], (None if pend < 4 else ['N', 'E', 'S', 'O'][int(round(az / 90)) % 4])


# =============================== PERFILS I HABITUAL ===============================
def franja(alt):
    return max(0, min(21, int(math.floor((alt - 1000) / 100))))


def franja_perfil(fila, i):
    """Com muntanya.js pctFranja: si la franja no té dada en aquesta orientació, la de sota més propera."""
    return next((k for k in range(i, -1, -1) if fila[k] is not None), None)


def valor_perfil(fila, i):
    k = franja_perfil(fila, i)
    return None if k is None else fila[k]


MAX_TAPAT = 50        # si els núvols tapen més d'aquest % de l'entorn, el que se'n veu no el representa (muntanya.js, MAX_TAPAT)


def valor_cim(fila, i, loc):
    """Com muntanya.js avalua: (% nevat, franja usada o None, valor de la franja, entorn o None, % tapat o 0).
    Si els núvols tapaven més de la meitat de l'entorn no se'n sap prou (no és un 0 %) i només val la franja del cim, no la de sota."""
    tapat = loc['dubte'] if loc is not None and loc['dubte'] > MAX_TAPAT else 0
    if tapat:
        loc = None
    k = None if not fila else (i if fila[i] is not None else None) if tapat else franja_perfil(fila, i)
    pf = None if k is None else fila[k]
    pct = pf if loc is None else loc['neu'] if pf is None else 0.5 * pf + 0.5 * loc['neu']
    return pct, k, pf, loc, tapat


def temporada(d):
    return d.year if d.month >= 8 else d.year - 1


class Habitual:
    def __init__(self, vista=None):
        p = llegeix('dades', 'perfils.json')
        self.ordre = p['ordre']
        dies = p['dies']
        if vista and vista.est and vista.data_est not in dies:      # la temporada de les zones de l'est arriba fins a la seva imatge
            dies = {**dies, vista.data_est: vista.perfils()}
        self.dies = sorted(dies.items())

    def serie(self, zona, mostres):
        """mostres: [(franja, orientació o None, pes)] -> [(data, % nevat ponderat)] a cada imatge."""
        out = []
        for d, zs in self.dies:
            z = zs.get(zona)
            if not z:
                continue
            sv = sp = 0
            for i, o, pes in mostres:
                fila = z[self.ordre.index(o)] if o and o in self.ordre else z[0]
                v = valor_perfil(fila, i)
                if v is None and fila is not z[0]:
                    v = valor_perfil(z[0], i)
                if v is not None:
                    sv += v * pes
                    sp += pes
            if sp:
                out.append((dt.date.fromisoformat(d), sv / sp))
        return out

    @staticmethod
    def dia_temporada(d):
        return (d - dt.date(temporada(d), 11, 1)).days

    @staticmethod
    def interpola(pts, x, forat=None):
        """pts = [(dia de temporada, valor)] ordenats; None si x cau fora o entre imatges massa separades."""
        forat = MAX_FORAT if forat is None else forat
        for (xa, va), (xb, vb) in zip(pts, pts[1:]):
            if xa <= x <= xb:
                if xb - xa > forat:
                    return None
                return va if xb == xa else va + (vb - va) * (x - xa) / (xb - xa)
        for xa, va in pts:
            if xa == x:
                return va
        return None

    def compara(self, serie, avui):
        """% d'avui (de la mateixa sèrie) vs mitjana i terç central de les altres temporades al mateix dia."""
        per = {}
        for d, v in serie:
            if -10 <= self.dia_temporada(d) <= 225:
                per.setdefault(temporada(d), []).append((self.dia_temporada(d), v))
        t0 = temporada(avui)
        x = self.dia_temporada(avui)
        meva = per.get(t0, [])
        v_avui = self.interpola(meva, x) if meva else None
        altres = {t: self.interpola(p, x) for t, p in per.items() if t != t0}
        vals = sorted(v for v in altres.values() if v is not None)
        if v_avui is None or len(vals) < 3:
            return None
        mitj = sum(vals) / len(vals)
        terc = None
        if len(vals) >= 5:
            terc = [vals[js_round((len(vals) - 1) / 3)], vals[js_round(2 * (len(vals) - 1) / 3)]]
        if mitj < 10:
            jud = 'poca_base'      # habitualment gairebé sense neu: un % de l'habitual no té sentit
        else:
            jud = judici(100 * v_avui / mitj, [100 * t / mitj for t in terc] if terc else None)
        # Posició d'aquesta temporada entre totes (1 = la que té més neu en aquesta data)
        posicio = 1 + sum(1 for v in vals if v > v_avui)
        iguals = sum(1 for v in vals if round(v) == round(v_avui))      # amb la mateixa xifra que hi posem: dir-ne «la 4a» enganyaria
        return {'avui': round(v_avui), 'iguals': iguals, 'mitjana': round(mitj), 'terc': [round(t) for t in terc] if terc else None,
                'posicio': posicio, 'max': [round(max(vals)), max(altres, key=lambda k: -1 if altres[k] is None else altres[k])],
                'min': [round(min(vals)), min(altres, key=lambda k: 1e9 if altres[k] is None else altres[k])],
                # quantes temporades tenen el màxim i el mínim (amb la xifra que s'escriu): si són més d'una, no se'n tria cap
                'max_n': sum(1 for v in vals if round(v) == round(max(vals))), 'min_n': sum(1 for v in vals if round(v) == round(min(vals))),
                'n': len(vals), 'des_de': min(t for t, v in altres.items() if v is not None),
                'fins': max(t for t, v in altres.items() if v is not None), 'judici': jud}

    def corba(self, serie, avui):
        """Per al gràfic: aquesta temporada (punts a cada imatge) i les altres (mitjana, terç central, mínim i màxim
        cada 4 dies, i la corba de cada temporada anterior, per veure aquesta contra totes)."""
        t0 = temporada(avui)
        per = {}
        for d, v in serie:
            per.setdefault(temporada(d), []).append((self.dia_temporada(d), v))
        meva = [(x, round(v, 1)) for x, v in per.get(t0, []) if 0 <= x <= 212]
        banda, rang, anys = [], [], {}
        for x in range(0, 213, 4):
            per_t = {t: v for t, p in per.items() if t != t0 for v in [self.interpola(p, x)] if v is not None}
            vals = sorted(per_t.values())
            for t, v in per_t.items():
                anys.setdefault(t, []).append((x, round(v, 1)))
            if len(vals) >= 3:
                lo = vals[js_round((len(vals) - 1) / 3)] if len(vals) >= 5 else vals[0]
                hi = vals[js_round(2 * (len(vals) - 1) / 3)] if len(vals) >= 5 else vals[-1]
                banda.append((x, round(sum(vals) / len(vals), 1), round(lo, 1), round(hi, 1)))
                rang.append((x, round(vals[0], 1), round(vals[-1], 1)))
        return {'meva': meva, 'banda': banda, 'rang': rang, 'anys': {str(t): v for t, v in sorted(anys.items())}}


def js_round(x):
    return int(math.floor(x + 0.5))


# =============================== CÀLCUL PER LLOC ===============================
def mostres_pistes(pistes_lloc, neu, rel, zones):
    """Punts cada ~15 m al llarg de cada pista; un sol cop per píxel de 20 m."""
    vist, out = set(), []
    for _, _, l in pistes_lloc:
        for (a, b), (c, d) in zip(l, l[1:]):
            n = max(1, int(km(a, b, c, d) * 1000 / 15))
            for k in range(n + 1):
                lat, lon = a + (c - a) * k / n, b + (d - b) * k / n
                q = neu.clau(lat, lon)
                if not q or q[0] in vist:
                    continue
                vist.add(q[0])
                z = zones.de(lat, lon)
                if not z or not z['dins']:
                    continue
                r = rel.punt(lat, lon)
                out.append({'lat': lat, 'lon': lon, 'neu': q[1], 'zona': z['nom'], 'alt': r[0] if r else None, 'or': r[1] if r else None})
    return out


def assigna_pistes(estacions, osm, zones):
    dominis = {}
    for nom, anell in osm['dominis']:
        dominis.setdefault(nom, []).append([[p[1], p[0]] for p in anell])

    def de_domini(lat, lon):
        for nom, anells in dominis.items():
            if any(dins_anell(lon, lat, a) for a in anells):
                return nom
        return None
    per = {e['id']: [] for e in estacions}
    for nom, tip, l in osm['pistes']:
        if len(l) < 2:
            continue
        m = l[len(l) // 2]
        dom = de_domini(m[0], m[1])
        if dom is not None:
            for e in estacions:
                if DOMINIS.get(e['id']) == dom:
                    per[e['id']].append((nom, tip, l))
            continue
        # Pista fora de cap domini d'OSM (a OSM molts dominis no tanquen tot el sector: Tavascan, Masella...):
        # a l'estació més propera, si és a menys de RADI_KM, i només a una (abans podia comptar a dues)
        d, e = min((km(e['lat'], e['lon'], m[0], m[1]), e['id']) for e in estacions)
        if d < RADI_KM:
            per[e].append((nom, tip, l))
    # Una estació d'alpí compta les pistes d'alpí; si només en té de nòrdic, aquestes
    out = {}
    for k, ps in per.items():
        alpi = [p for p in ps if p[1].startswith('d')]
        out[k] = (alpi, 'alpi') if alpi else ([p for p in ps if p[1].startswith('n')], 'nordic')
    return out


class Vista:
    """actual.json tal com l'ha de llegir cada lloc. Si una imatge més nova només cobreix l'est (actual['est'], scripts/est.py), els
    llocs d'aquelles zones en porten la neu, el perfil i la data; els altres, els de la imatge de tota l'àrea. La mateixa regla que
    window.vistaZona (comu.js). El mapa de «est» és el sencer amb els píxels d'aquelles zones canviats."""

    def __init__(self, actual):
        est = actual.get('est') or {}
        self.base, self.data = actual['mapa'], actual['mapa']['data']
        self.est, self.data_est = est.get('zones') or {}, est.get('data')
        self.mapa = est['mapa'] if self.est else self.base
        self.zones = {**actual['zones'], **self.est}

    def dia(self, *zones):
        """La data de la imatge d'un lloc o d'una ruta: la de l'est només si totes les zones per on passa en són."""
        return self.data_est if zones and all(z in self.est for z in zones) else self.data

    def perfils(self):
        """{zona: files} de les zones de l'est, com un dia de dades/perfils.json (% enters: total, N, E, S, O)."""
        return {z: [[None if v is None else js_round(v) for v in p[o]] for o in ('total', 'N', 'E', 'S', 'O')]
                for z, p in ((z, r.get('perfil')) for z, r in self.est.items()) if p}


def calcula(actual=None):
    actual = actual or llegeix('dades', 'actual.json')
    vista = Vista(actual)
    mapa = vista.mapa
    zones, rel, hab = Zones(), Relleu(), Habitual(vista)
    # El gruix es retalla punt per punt amb la imatge de cada zona, com el mapa de gruix de la portada (gruix.js)
    neu, gen, gx = Neu20(mapa), NeuGeneral(mapa), Gruix(mapa, vista.est)
    L = llocs()
    res = {'data': vista.data, 'generat': dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'), 'cims': {}, 'estacions': {}, 'refugis': {}}
    if vista.est:
        res['data_est'] = vista.data_est
    bosc, webs = Bosc(), llegeix('dades', 'refugis.json')['refugis']

    for ll in [x for x in L if x['tipus'] in ('cim', 'refugi')]:      # els refugis, amb la mateixa regla que els cims
        lat, lon = ll['lat'], ll['lon']
        z = zones.de(ll['lat'], ll['lon'])
        if not z or (not z['dins'] and z['km'] > 1.5):     # cims de la ratlla (Pica d'Estats...): la zona tocant
            print('Fora de les zones:', ll['nom'], file=sys.stderr)
            continue
        dia = vista.dia(z['nom'])
        data = dt.date.fromisoformat(dia)
        perf = vista.zones.get(z['nom'], {}).get('perfil')
        i = franja(ll['alt'])
        fila = (perf.get(ll['or']) or perf['total']) if perf else None
        pct, k, pf, loc, tapat = valor_cim(fila, i, gen.local(ll['lat'], ll['lon'], 500) if z['dins'] else None)
        zon = vista.zones[z['nom']]
        orz = zon.get('orient', {}).get(ll['or'], {})
        serie = hab.serie(z['nom'], [(i, ll['or'], 1)])
        c = {'nom': ll['nom'], 'alt': ll['alt'], 'lat': round(lat, 5), 'lon': round(lon, 5), 'or': ll['or'], 'zona': z['nom'],
             'pct': None if pct is None else js_round(pct), 'franja': pf, 'franja_de': 1000 + 100 * (i if k is None else k), 'local': None if loc is None else round(loc['neu']),
             'cim': neu.estat(lat, lon), 'ratlla': not z['dins'], 'cota_or': orz.get('cota'), 'cota_or_text': orz.get('cota_text'),
             'cota_zona': zon.get('cota'),
             'habitual': hab.compara(serie, data), 'corba': hab.corba(serie, data)}
        if tapat:       # només hi és si passa
            c['tapat'] = js_round(tapat)
        elif loc is not None and loc['dubte'] >= 10 and ll['tipus'] == 'refugi':       # tapat en part: la xifra val, però es diu
            c['nuvol'] = js_round(loc['dubte'])
        if dia != vista.data:       # només si és d'una altra imatge que la de tota l'àrea (res['data'])
            c['data'] = dia
        c['_gx'] = gx.voltant(lat, lon)
        if ll['tipus'] == 'cim':
            res['cims'][ll['id']] = c
            continue
        c['bosc'] = bosc.voltant(lat, lon)
        prop = min(webs, key=lambda w: km(lat, lon, w[1], w[2]))      # web i predicció del Meteocat (scripts/refugis_osm.py)
        if km(lat, lon, prop[1], prop[2]) < 0.4:
            c['web'], c['meteocat'] = prop[4], prop[5]
        res['refugis'][ll['id'].replace('ref-', '', 1)] = c

    osm = llegeix('dades', 'pistes_osm.json')
    ests = [x for x in L if x['tipus'] == 'estacio']
    assig = assigna_pistes(ests, osm, zones)
    for e in ests:
        ps, mena = assig[e['id']]
        mostres = mostres_pistes(ps, neu, rel, zones)
        if vista.dia(*{m['zona'] for m in mostres}) == vista.data and any(m['zona'] in vista.est for m in mostres):
            mostres = mostres_pistes(ps, Neu20(vista.base), rel, zones)      # pistes en dues zones amb dates diferents: tot de la mateixa imatge
        km_osm = sum(km(a, b, c, d) for _, _, l in ps for (a, b), (c, d) in zip(l, l[1:]))
        if km_osm < SENSE_PISTES.get(e['id'], 0) / 2:
            z = zones.de(e['lat'], e['lon'])
            desa_pistes(e['id'], [])
            res['estacions'][e['id']] = {
                'nom': e['nom'], 'lat': e['lat'], 'lon': e['lon'], 'zona': z['nom'], 'mena': mena, 'pct': None, 'neu': None, 'clapes': None,
                'nuvol': 0, 'alt_min': None, 'alt_max': None, 'ha_pistes': 0, 'n_pistes': 0, 'orient': {}, 'bandes': [], 'habitual': None,
                'corba': None, 'contorn': [[round(e['lat'] - 0.012, 4), round(e['lon'] - 0.016, 4)], [round(e['lat'] + 0.012, 4), round(e['lon'] + 0.016, 4)]]}
            if vista.dia(z['nom']) != vista.data:       # sense %, però el mapa i la data de la pàgina són els de la seva zona
                res['estacions'][e['id']]['data'] = vista.dia(z['nom'])
            continue
        if len(mostres) < 30:
            print('Sense prou pistes a OSM:', e['nom'], len(mostres), file=sys.stderr)
            continue
        vis = [m for m in mostres if m['neu'] != 'nuvol']
        val = sum(1 if m['neu'] == 'neu' else 0.5 if m['neu'] == 'clapes' else 0 for m in vis)
        alts = sorted(m['alt'] for m in mostres if m['alt'])
        zc = {}
        for m in mostres:
            zc[m['zona']] = zc.get(m['zona'], 0) + 1
        zona = max(zc, key=zc.get)
        dia = vista.dia(*zc)
        data = dt.date.fromisoformat(dia)
        # Habitual: la sèrie de perfils ponderada amb les franges i orientacions dels punts de les pistes
        pes = {}
        for m in mostres:
            if m['alt'] and m['zona'] == zona:
                k = (franja(m['alt']), m['or'])
                pes[k] = pes.get(k, 0) + 1
        serie = hab.serie(zona, [(k[0], k[1], v) for k, v in pes.items()])
        ors = {}
        for m in mostres:
            if m['or']:
                ors[m['or']] = ors.get(m['or'], 0) + 1
        def pct_banda(lo, hi):
            b = [m for m in vis if m['alt'] and lo <= m['alt'] < hi]
            if len(b) < 15:
                return None
            return js_round(100 * sum(1 if m['neu'] == 'neu' else 0.5 if m['neu'] == 'clapes' else 0 for m in b) / len(b))
        bandes = []
        if alts:
            a0 = int(alts[0] // 100 * 100)
            for lo in range(a0, int(alts[-1]) + 1, 200):
                bandes.append([lo, lo + 200, pct_banda(lo, lo + 200)])
        noms = sorted({p[0] for p in ps if p[0]})
        desa_pistes(e['id'], ps)
        res['estacions'][e['id']] = {
            'nom': e['nom'], 'lat': e['lat'], 'lon': e['lon'], 'zona': zona, 'mena': mena,
            'pct': js_round(100 * val / len(vis)) if len(vis) >= 0.3 * len(mostres) else None,
            'neu': js_round(100 * sum(m['neu'] == 'neu' for m in vis) / len(vis)) if vis else None,
            'clapes': js_round(100 * sum(m['neu'] == 'clapes' for m in vis) / len(vis)) if vis else None,
            'nuvol': js_round(100 * (len(mostres) - len(vis)) / len(mostres)),
            'alt_min': int(round(alts[int(0.02 * len(alts))], -1)) if alts else None,
            'alt_max': int(round(alts[int(0.98 * len(alts)) - 1], -1)) if alts else None,
            'ha_pistes': round(len(mostres) * 0.04),     # píxels de 20 m (0,04 ha) que toquen una pista
            'n_pistes': len(noms), 'orient': {k: round(100 * v / sum(ors.values())) for k, v in ors.items()} if ors else {},
            'bandes': bandes, 'habitual': hab.compara(serie, data), 'corba': hab.corba(serie, data),
            'contorn': contorn(mostres), '_gx': gx.baix_dalt([(m['alt'], m['lat'], m['lon']) for m in mostres])}
        if dia != vista.data:
            res['estacions'][e['id']]['data'] = dia
    res['rutes'] = calcula_rutes(neu, zones, gx, vista)
    # Un sol valor per cim: si la ruta acaba en un cim amb pàgina, l'altitud és la de la pàgina del cim
    # (rutes.json la treu de l'OSM i a vegades difereix 1 m: Puigmal 2909/2910, Puigpedrós, Maubèrme)
    for rid, rr in res['rutes'].items():
        cid = rr.pop('_cim', None)
        if cid in res.get('cims', {}):
            rr['cim_alt'] = res['cims'][cid]['alt']
    return res


VORA_M = 30          # abast de la finestra de 3 x 3 píxels de 20 m (el mateix valor que a ruta.js)


def neu_de_fora(dia_de):
    """{id de ruta: capa} de la neu dels trossos que surten de les zones (scripts/neu_rutes.py). dia_de(id): la data de la imatge de la
    ruta; un tros d'un altre dia no hi surt."""
    if not os.path.exists(ruta('dades', 'rutes', 'neu_fora.json')):
        return {}
    d = llegeix('dades', 'rutes', 'neu_fora.json')
    return {p['ruta']: Neu20({'capes': {'neu_parts': [p]}}) for b in (d, d.get('est')) if b for p in b['peces'] if b['data'] == dia_de(p['ruta'])}


def porteig(ms, cl, calca):
    """Quant s'haurien de dur els esquís a l'esquena, segons la imatge: {m, puja} de la sortida fins on comença la neu continuada
    (mostra `calca`), {dalt} metres sense neu més amunt i {tapat} metres d'abans que la imatge no veu (hi podria haver neu:
    llavors el porteig és «com a molt»). None si no hi ha cap tram llarg de neu. Estimació: la neu canvia des del dia de la imatge."""
    if calca is None:
        return None
    alt = [m[3] for m in ms]
    suau = [sum(alts) / len(alts) for alts in (alt[max(0, k - 2):k + 3] for k in range(len(alt)))]     # com «puja» de rutes_traca.py
    return {'m': ms[calca][0], 'puja': js_round(sum(max(0, b - a) for a, b in zip(suau[:calca], suau[1:calca + 1]))),
            'dalt': 25 * cl[calca:].count('sense'), 'tapat': 25 * sum(k in ('nuvol', 'fora') for k in cl[:calca])}


def calcula_rutes(neu_vista, zones, gx, vista):
    """Rutes clàssiques d'esquí de muntanya (dades/rutes/rutes.json, scripts/rutes_traca.py): la neu d'avui a cada mostra
    de 25 m, amb les mateixes regles que el planificador de muntanya.html#ruta (ruta.js): estat de 3 x 3 píxels de 20 m,
    terreny de 30° o més a ~60 m, i «neu continuada» des del primer punt on almenys el 70 % dels 400 m següents és neu."""
    p = ruta('dades', 'rutes', 'rutes.json')
    if not os.path.exists(p):
        return {}
    rutes = llegeix('dades', 'rutes', 'rutes.json')['rutes']
    # Una ruta que també passa per una zona sense la imatge nova es queda sencera amb la de tota l'àrea: mai dues dates en un traçat
    dies = {r['id']: vista.dia(*{m[6] for m in r['mostres'] if m[6]}) for r in rutes}
    neu_base = Neu20(vista.base) if vista.est else neu_vista
    out, capes_fora = {}, neu_de_fora(dies.get)
    for r in rutes:
        ms, neu = r['mostres'], neu_vista if dies[r['id']] != vista.data else neu_base
        cl, n_apart = [], 0
        for d, lat, lon, alt, pm, om, zona in ms:
            # Com el planificador (ruta.js): fora de les zones el mapa de neu és buit, i un píxel buit no vol dir «sense neu».
            # Allà (vessant francès de la Pica d'Estats, últims metres de Molières…) mana la capa de scripts/neu_rutes.py, si n'hi ha
            dins = bool(zona and zones.de(lat, lon)['dins'])
            fora = capes_fora.get(r['id'])
            # Arran del límit, part de la finestra de 3 x 3 píxels del mapa ja és buida: també hi mana la capa a part, si hi arriba
            vora = dins and fora and fora.pixel(lat, lon) and toca_limit(lat, lon, zones, VORA_M)
            cl.append((vora and fora.estat(lat, lon)) or (neu.estat(lat, lon) if dins else fora and fora.estat(lat, lon)) or 'fora')
            n_apart += not dins and cl[-1] != 'fora'
        n = len(ms)
        compta = {k: 0 for k in ('neu', 'clapes', 'sense', 'nuvol', 'fora')}
        for k in cl:
            compta[k] += 1
        vis = compta['neu'] + compta['clapes'] + compta['sense']
        dret = [i for i in range(n) if ms[i][4] >= 30]
        dret_vis = [i for i in dret if cl[i] in ('neu', 'clapes', 'sense')]
        dret_neu = [i for i in dret if cl[i] in ('neu', 'clapes')]
        fin = round(400 / 25)
        calca = None
        for a in range(n - 1):
            if cl[a] != 'neu':
                continue
            t = min(n, a + fin) - a
            if t >= min(fin, n - a) and sum(cl[b] in ('neu', 'clapes') for b in range(a, a + t)) / t >= 0.7:
                calca = a
                break
        # Què hi ha més amunt d'aquest punt: % de mostres vistes sense neu i el tros seguit sense neu més llarg
        dalt = [k for k in cl[calca:] if k in ('neu', 'clapes', 'sense')] if calca is not None else []
        nu = 100 * dalt.count('sense') / len(dalt) if dalt else 0
        tall = max((len(x) for x in ''.join('s' if k == 'sense' else '.' for k in cl[calca or 0:]).split('.')), default=0) * 25
        zc = {}
        for m in ms:
            if m[6]:
                zc[m[6]] = zc.get(m[6], 0) + 1
        out[r['id']] = {
            'nom': r['nom'], 'zona': r['zona'], 'zones': sorted(zc, key=lambda k: -zc[k]), 'alt_ini': r['alt_ini'], 'cim_alt': r['cim_alt'], 'dist': r['dist'], '_cim': r.get('cim_id'),
            'pct': js_round(100 * (compta['neu'] + 0.5 * compta['clapes']) / vis) if vis >= 0.3 * n else None,
            'parts': {k: round(100 * v / n) for k, v in compta.items()}, 'apart': round(100 * n_apart / n),
            'calca': None if calca is None else {'d': ms[calca][0], 'alt': ms[calca][3], 'nu_pct': js_round(nu), 'tall_m': tall},
            'porteig': porteig(ms, cl, calca),
            'dret_m': len(dret) * 25, 'dret_neu_m': len(dret_neu) * 25,
            'dret_pct': js_round(100 * len(dret_neu) / len(dret_vis)) if dret_vis and len(dret_vis) >= 0.3 * len(dret) else None,
            '_gx': gx.baix_dalt([(m[3], m[1], m[2]) for m in ms if m[6]]),
            'estat': ''.join({'neu': 'n', 'clapes': 'c', 'sense': 's', 'nuvol': 'v', 'fora': 'f'}[k] for k in cl)}
        if dies[r['id']] != vista.data:
            out[r['id']]['data'] = dies[r['id']]
    return out


def desa_pistes(idd, ps):
    """Traçat de les pistes per al mapa de la pàgina de l'estació (dades/pistes/ID.json), a 4 decimals (~10 m)."""
    d = ruta('dades', 'pistes')
    os.makedirs(d, exist_ok=True)
    linies = []
    for _, _, l in ps:
        q = []
        for a, b in l:
            p = [round(a, 4), round(b, 4)]
            if not q or q[-1] != p:
                q.append(p)
        if len(q) >= 2:
            linies.append(q)
    json.dump(linies, open(os.path.join(d, idd + '.json'), 'w'), separators=(',', ':'))


def contorn(mostres):
    """Caixa de les pistes, per centrar el mapa."""
    la = [m['lat'] for m in mostres]
    lo = [m['lon'] for m in mostres]
    return [[round(min(la), 4), round(min(lo), 4)], [round(max(la), 4), round(max(lo), 4)]]


def gruix_llocs(r):
    """dades/gruix/llocs.json: el que cal per refer al navegador el gruix de cada dia de la temporada a un cim o a la part alta de
    les pistes (gruix.js «evolucio», per comparar dos llocs al laboratori), amb la mateixa regla que el mapa d'un dia passat.
    llocs[id]: p, els punts de la fitxa; v, per a cada mapa setmanal d'«imatges», 1 si hi veia neu (o núvol) i 0 si no, punt per punt."""
    t = llegeix('dades', 'timelapse', 'index.json')
    any_ = int(r['data'][:4]) - (int(r['data'][5:7]) < 8)
    fotos = [f for f in t['temporades'].get(str(any_), []) if f.get('f') and not f.get('amaga')]
    out = {'data': r['data'], **({'est': r['data_est']} if r.get('data_est') else {}), 'temporada': any_, 'imatges': [f['d'] for f in fotos], 'llocs': {}}
    triats = [(i, 'cim', c, c['_gx'][-1]) for i, c in r['cims'].items() if c.get('_gx')]
    triats += [(i, 'estacio', c, c['_gx'][-1]) for i, c in r['estacions'].items() if c.get('_gx')]
    for i, tipus, c, p in triats:
        out['llocs'][i] = {'nom': c['nom'], 'tipus': tipus, 'alt': c['alt'] if tipus == 'cim' else round(sum(q[0] for q in p) / len(p)),
                           'lat': c['lat'], 'lon': c['lon'], 'zona': c['zona'], 'p': list(p), 'v': []}
    l = t['limits']
    for f in fotos:
        im = Image.open(ruta(f.get('hd') or f['f'])).convert('RGBA')
        w, h, px = im.size[0], im.size[1], im.load()
        for i, _, _, p in triats:
            xy = [(int((lo - l[0][1]) / (l[1][1] - l[0][1]) * w), int((merc(l[1][0]) - merc(la)) / (merc(l[1][0]) - merc(l[0][0])) * h)) for la, lo in p.on]
            out['llocs'][i]['v'].append(''.join('1' if 0 <= x < w and 0 <= y < h and px[x, y][3] > 40 else '0' for x, y in xy))
    return out


def lleuger(r):
    """llocs.json el llegeixen al navegador muntanya, el cercador, el racó i l'app: només hi van les dades d'avui i la
    corba d'aquesta temporada amb la banda habitual. Les línies de cada temporada anterior i el rang (corba 'anys' i 'rang')
    només serveixen per dibuixar el gràfic estàtic de cada fitxa (llocs_pagines.py, que les rep en memòria): fora del JSON
    el fitxer passa de ~60 kB a ~17 kB comprimit i els mapes del mòbil no l'esperen."""
    import copy
    q = copy.deepcopy(r)
    for k in ('cims', 'estacions', 'refugis', 'rutes'):
        for l in (q.get(k) or {}).values():
            c = l.get('corba') if isinstance(l, dict) else None
            if isinstance(l, dict):
                l.pop('_gx', None)      # només el fan servir les fitxes
                if k == 'refugis':      # el gràfic només és a la seva fitxa: amb les 43 corbes, llocs.json pesava el doble
                    l.pop('corba', None)
            if isinstance(c, dict):
                c.pop('anys', None)
                c.pop('rang', None)
    return q


GRUPS = ('cims', 'estacions', 'refugis', 'rutes')


def amb_est(tot, r):
    """El llocs.json publicat: tots els llocs amb la imatge de tota l'àrea (tot) i, a 'est', el que canvia als que en porten una de més
    nova (r), amb la seva data. Qui no coneix 'est' (l'app d'Android, la crònica, les targetes d'Instagram) continua llegint una sola
    data; les pàgines hi posen 'est' a sobre amb window.llocsVista (comu.js)."""
    est = {}
    for k in GRUPS:
        for i, c in r[k].items():
            if c.get('data'):
                v = tot[k][i]
                d = {q: c.get(q) for q in {**v, **c} if c.get(q) != v.get(q)}
                if c.get('corba') and v.get('corba') and 'corba' in d:
                    d['corba'] = {q: x for q, x in c['corba'].items() if x != v['corba'].get(q)}
                est.setdefault(k, {})[i] = d
    return {**tot, 'est': {'data': next(c['data'] for k in est for c in est[k].values()), **est}} if est else tot


if __name__ == '__main__':
    r = calcula()
    actual = llegeix('dades', 'actual.json')
    if actual.pop('est', None):
        tot = calcula(actual)
        for k in ('estacions', 'rutes'):       # núvols a la imatge nova: val més la xifra d'abans, amb la seva data (ruta.js, igual)
            for i, c in r[k].items():
                if c.get('data') and c['pct'] is None and tot[k][i]['pct'] is not None:
                    r[k][i] = {**tot[k][i], '_gx': c['_gx'], '_tapada': c['data']}       # el gruix, sempre com el mapa
        public = amb_est(lleuger(tot), lleuger(r))
    else:
        public = lleuger(r)
    # De les pàgines, cada una amb la imatge de la seva zona; el JSON, vegeu amb_est
    json.dump(public, open(ruta('dades', 'llocs.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    json.dump(gruix_llocs(r), open(ruta('dades', 'gruix', 'llocs.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    from llocs_pagines import escriu
    escriu(r)
