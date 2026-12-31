"""Paquet diari per a Instagram: 2 posts (1080x1350), 2 reels (vídeo 1080x1920) i 8 stories (1080x1920), amb el text de cada post i reel.

  python xarxes/instagram.py [--dia AAAA-MM-DD] [--out carpeta] [--xema fitxer.json]

No fa servir Earth Engine: només llegeix dades i imatges que el web ja té (dades/, img/). El gruix de neu de les
estacions (XEMA) arriba ja calculat per xarxes/instagram_xema.js, que fa servir les mateixes funcions del web.
Cada dia canvien el cim, la ruta, la zona, l'any de «tal dia com avui» i la curiositat (rotació pel número de dia).
Regles que es mantenen: Sentinel-2 al davant, «avui» només si la imatge és d'avui, MODIS sempre com a context,
i cap xifra que no surti dels mateixos fitxers que fa servir el web.
Escriu les imatges i pla.json (hora, tipus, fitxer i text de cada peça) a la carpeta de sortida.
"""
import argparse
import datetime as dt
import glob
import json
import math
import os
import re
import shutil
import subprocess
import sys

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFont

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ARREL, 'xarxes'))
sys.path.insert(0, os.path.join(ARREL, 'scripts'))
import nota_est  # noqa: E402
import serie_s2  # noqa: E402
import silueta  # noqa: E402
import instagram_revisio as R  # noqa: E402  (registra cada text dibuixat per revisar-lo)

TOT = "Tota l'àrea"
WEB = 'https://laneuenxifres.cat/'
NAVY, FOSC, BLAU, CLAR, GRIS = (11, 32, 70), (8, 18, 36), (31, 111, 235), (246, 248, 251), (80, 95, 120)
MES = ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.']
MES_DE = ['de gener', 'de febrer', 'de març', "d'abril", 'de maig', 'de juny', 'de juliol', "d'agost", 'de setembre',
          "d'octubre", 'de novembre', 'de desembre']
CURT = {'Aran - Franja Nord de la Pallaresa': 'Aran', 'Ribagorçana - Vall Fosca': 'Ribagorçana', 'Pallaresa': 'Pallaresa',
        'Perafita - Puigpedrós': 'Perafita-Puigpedrós', 'Vessant Nord del Cadí - Moixeró': 'Cadí-Moixeró',
        'Ter - Freser': 'Ter-Freser', 'Prepirineu': 'Prepirineu'}
JUDICI = {'molt_menys': "Molta menys neu de l'habitual per aquestes dates.", 'menys': "Menys neu de l'habitual per aquestes dates.",
          'normal': 'Com és habitual per aquestes dates.', 'mes': "Més neu de l'habitual per aquestes dates.",
          'molt_mes': "Molta més neu de l'habitual per aquestes dates."}
COMARQUES_PIRINEU = ("Val d'Aran", 'Pallars Sobirà', 'Alta Ribagorça', 'Pallars Jussà', 'Alt Urgell', 'Cerdanya', 'Solsonès',
                     'Berguedà', 'Ripollès')
# Instagram només admet 5 etiquetes per post (des del desembre del 2025). Cada post en porta 5:
# 2 de grans (per arribar a gent nova), 2 del tema del post i 1 del lloc o de la font. Els grups roten cada dia.
GRANS = [['#pirineus', '#neu'], ['#pirineu', '#muntanya'], ['#pirineus', '#snow'], ['#pirineo', '#nieve'], ['#neu', '#mountains']]
TEMA = {'neu': [['#nivologia', '#satellit'], ['#Sentinel2', '#observaciodelaterra'], ['#mantellnival', '#Copernicus']],
        'gruix': [['#esquidemuntanya', '#gruixdeneu'], ['#skimo', '#freeride'], ['#esqui', '#raquetes']],
        'cim': [['#alpinisme', '#cims'], ['#muntanyisme', '#excursionisme'], ['#cimsdecatalunya', '#mountaineering']],
        'abansiara': [['#canviclimatic', '#abansiara'], ['#hivern', '#clima'], ['#climatechange', '#Sentinel2']],
        'sabies': [['#sabiesque', '#ciencia'], ['#clima', '#dades'], ['#curiositats', '#meteorologia']]}
LLOC_ZONA = {'Aran - Franja Nord de la Pallaresa': '#valdaran', 'Ribagorçana - Vall Fosca': '#altaribagorca', 'Pallaresa': '#pallarssobira',
             'Perafita - Puigpedrós': '#cerdanya', 'Vessant Nord del Cadí - Moixeró': '#cadimoixero', 'Ter - Freser': '#ripolles',
             'Prepirineu': '#prepirineu'}


def etiquetes(n, tema, lloc):
    """5 etiquetes, sense repetir-ne cap."""
    out = []
    for e in GRANS[n % len(GRANS)] + TEMA[tema][n % len(TEMA[tema])] + [lloc or '#catalunya']:
        if e.lower() not in [x.lower() for x in out]:
            out.append(e)
    return ' '.join(out[:5])


# ---------------------------------------------------------------- eines
def J(p):
    return json.load(open(os.path.join(ARREL, p), encoding='utf-8'))


def F(pes, mida):
    for n in (pes, pes.replace('InterDisplay', 'Inter')):
        p = '/usr/share/fonts/opentype/inter/%s.otf' % n
        if os.path.exists(p):
            return ImageFont.truetype(p, mida)
    p = '/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf' % ('-Bold' if 'Bold' in pes else '')
    return ImageFont.truetype(p, mida) if os.path.exists(p) else ImageFont.load_default(mida)


def num(n):
    return f'{math.floor(n + 0.5):,}'.replace(',', '.')


def dcurta(d):
    return '%d %s' % (int(d[8:10]), MES[int(d[5:7]) - 1])


def dllarga(d, amb_any=True):
    return '%d %s' % (int(d[8:10]), MES_DE[int(d[5:7]) - 1]) + (' de %s' % d[:4] if amb_any else '')


def llista_dates(dates):
    """«15 i 24 de desembre de 2026»: el mes i l'any només es repeteixen quan canvien."""
    ds, parts = sorted(set(dates)), []
    for i, d in enumerate(ds):
        seg = ds[i + 1] if i + 1 < len(ds) else ''
        parts.append(str(int(d[8:10])) if d[:7] == seg[:7] else dllarga(d, d[:4] != seg[:4]))
    return ' i '.join([', '.join(parts[:-1]), parts[-1]] if parts[1:] else parts)


def epoca(d):
    """«Mitjans de desembre», «Principis d'abril», «Finals de gener»… per a la data AAAA-MM-DD."""
    dia, m = int(d[8:10]), MES_DE[int(d[5:7]) - 1]
    return ('Principis' if dia <= 10 else 'Mitjans' if dia <= 20 else 'Finals') + ' ' + m


def cover(im, w, h, cx=.5, cy=.5):
    s = max(w / im.width, h / im.height)
    W, H = round(im.width * s), round(im.height * s)
    im = im.resize((W, H), Image.LANCZOS)
    x = min(max(0, round(W * cx - w / 2)), W - w)
    y = min(max(0, round(H * cy - h / 2)), H - h)
    return im.crop((x, y, x + w, y + h))


def ombra(im, y0, y1, amt=215):
    """Degradat fosc suau de y0 (res) a y1 (amt). Si y0 > y1 l'ombra és a dalt."""
    w, h = im.size
    g = Image.new('L', (1, h), 0)
    for y in range(h):
        t = min(1, max(0, (y - y0) / (y1 - y0)))
        g.putpixel((0, y), int(amt * (t * t * (3 - 2 * t))))
    return Image.composite(Image.new('RGB', im.size, (4, 10, 22)), im, g.resize((w, h)))


def spaced(d, x, y, s, f, fill, sp=5, anchor='l'):
    W = sum(d.textlength(ch, font=f) + sp for ch in s) - sp
    x -= W if anchor == 'r' else W / 2 if anchor == 'm' else 0
    bb = d.textbbox((x, y), s, font=f)
    R.registra(d, s, (bb[0], bb[1], x + W, bb[3]))
    with R.muda():
        for ch in s:
            d.text((x, y), ch, font=f, fill=fill)
            x += d.textlength(ch, font=f) + sp


def parteix(d, t, f, W):
    out, cur = [], ''
    for w in t.replace('\n', ' ').strip(' ').split(' '):       # els espais que no es poden partir («48\u00a0%») es respecten
        if cur and d.textlength(cur + ' ' + w, font=f) > W:
            out.append(cur)
            cur = w
        else:
            cur = (cur + ' ' + w).strip()
    return out + [cur]


def paragraf(d, x, y, t, f, W, fill, lh):
    for ln in parteix(d, t, f, W):
        d.text((x, y), ln, font=f, fill=fill)
        y += lh
    return y


def signatura(d, clar=True, y=64):
    spaced(d, 70, y, 'LA NEU EN XIFRES', F('Inter-SemiBold', 24), (255, 255, 255) if clar else (120, 140, 175))


def titol_baix(im, ybase, eyebrow, lines, sub=None, mida=96, W=940):
    """Eyebrow + titular + subtítol, ancorats a baix (ybase = final del bloc)."""
    d = ImageDraw.Draw(im)
    ft = F('InterDisplay-SemiBold', mida)
    while mida > 60 and max(d.textlength(ln, font=ft) for ln in lines) > W:
        mida -= 4
        ft = F('InterDisplay-SemiBold', mida)
    fs = F('Inter-Regular', 36)
    sl = parteix(d, sub, fs, W) if sub else []
    y = ybase - (42 + len(lines) * (mida + 8) + (26 + len(sl) * 48 if sl else 0))
    spaced(d, 76, y, eyebrow, F('Inter-SemiBold', 26), (190, 210, 240))
    y += 42
    for ln in lines:
        d.text((70, y), ln, font=ft, fill=(255, 255, 255))
        y += mida + 8
    y += 26
    for ln in sl:
        d.text((76, y), ln, font=fs, fill=(225, 232, 244))
        y += 48


def titol_dalt(d, y, eyebrow, lines, mida=92, fosc=True, W=940):
    """Eyebrow + titular a dalt; redueix la lletra si no hi cap. Retorna la y de sota."""
    ft = F('InterDisplay-SemiBold', mida)
    while mida > 56 and max(d.textlength(ln, font=ft) for ln in lines) > W:
        mida -= 4
        ft = F('InterDisplay-SemiBold', mida)
    spaced(d, 76, y, eyebrow, F('Inter-SemiBold', 26), (150, 190, 245) if fosc else BLAU)
    y += 40
    for ln in lines:
        d.text((70, y), ln, font=ft, fill=(255, 255, 255) if fosc else NAVY)
        y += mida + 8
    return y


def pin(im, sx, sy, nom, alt):
    """Marca d'un cim: anella + línia + etiqueta fosca (com les etiquetes del mapa 3D)."""
    d = ImageDraw.Draw(im)
    N = (12, 22, 40)
    f1, f2 = F('Inter-SemiBold', 38), F('Inter-Regular', 30)
    w1, w2 = d.textlength(nom, font=f1), d.textlength(alt, font=f2)
    W = w1 + w2 + 64
    dx = 1 if sx + 66 + W < im.width - 20 else -1
    d.ellipse((sx - 25, sy - 25, sx + 25, sy + 25), outline=N, width=3)
    d.ellipse((sx - 22, sy - 22, sx + 22, sy + 22), outline=(255, 255, 255), width=3)
    d.ellipse((sx - 7, sy - 7, sx + 7, sy + 7), fill=N)
    ex, ey = sx + dx * 66, sy - 66
    d.line((sx + dx * 16, sy - 16, ex, ey), fill=N, width=8)
    d.line((sx + dx * 16, sy - 16, ex, ey), fill=(255, 255, 255), width=3)
    bx = min(max(20, ex - 6 if dx > 0 else ex - W + 6), im.width - 20 - W)
    by = ey - 52
    ov = Image.new('RGBA', im.size, (0, 0, 0, 0))
    ImageDraw.Draw(ov).rounded_rectangle((bx, by, bx + W, by + 66), 33, fill=N + (215,))
    im.paste(ov, (0, 0), ov)
    d = ImageDraw.Draw(im)
    d.text((bx + 24, by + 11), nom, font=f1, fill=(255, 255, 255))
    d.text((bx + 24 + w1 + 14, by + 17), alt, font=f2, fill=(200, 212, 232))


def fila(d, x, y, W, nom, pct, h=74):
    """Fila de llista com les del web: targeta blanca, barra a sota i valor a la dreta."""
    d.rounded_rectangle((x, y, x + W, y + h), 12, fill=(255, 255, 255), outline=(218, 225, 236), width=2)
    c = (31, 111, 235) if pct >= 70 else (74, 152, 240) if pct >= 40 else (150, 190, 240) if pct >= 10 else (232, 160, 60)
    if pct > 0:
        d.rounded_rectangle((x + 3, y + h - 7, x + 3 + max(8, (W - 6) * min(pct, 100) / 100), y + h - 2), 3, fill=c)
    d.text((x + 22, y + h / 2 - 4), nom, font=F('Inter-Regular', 31), fill=(25, 35, 55), anchor='lm')
    v, fv = '%d %%' % pct, F('Inter-SemiBold', 31)
    d.text((x + W - 22, y + h / 2 - 4), v, font=fv, fill=NAVY, anchor='rm')
    wv = d.textlength(v, font=fv)
    d.ellipse((x + W - 22 - wv - 26, y + h / 2 - 11, x + W - 22 - wv - 12, y + h / 2 + 3), fill=c)


def panell(c, ptop, eyebrow, title, mida=92):
    d = ImageDraw.Draw(c)
    d.rounded_rectangle((0, ptop, c.width, c.height + 80), 48, fill=CLAR)
    return d, titol_dalt(d, ptop + 66, eyebrow, [title], mida, fosc=False) + 42


def peu(d, y, t, fosc=False):
    return paragraf(d, 72, y, t, F('Inter-Regular', 28), 936, (208, 220, 242) if fosc else GRIS, 40)


def cel(h=1920, alt=260):
    """Cel de nit amb la silueta real del Pirineu a baix (la mateixa de la capçalera del web)."""
    return R.silueta(silueta.fons(1080, h, alt=alt).convert('RGB'), h - alt)


ERRORS = {}     # fitxer -> llista d'errors de la revisió automàtica
AVUI_IMG = [True]


def revisa(im, nom, extra=()):
    e = R.maquetacio(im)
    for t in R.textos(im):
        e += R.revisa_text(t, AVUI_IMG[0], extra)
    if e:
        ERRORS.setdefault(nom, []).extend(dict.fromkeys(e))
    R.oblida(im)


def desa(im, out, nom):
    revisa(im, nom, NOMS[0])
    im.convert('RGB').save(os.path.join(out, nom), quality=91, optimize=True)
    return nom


NOMS = [set()]


def noms_propis(D):
    """Paraules dels noms de llocs, rutes i estacions: el diccionari no les coneix i no són faltes."""
    t = []
    for grup in ('cims', 'estacions', 'rutes'):
        t += [v.get('nom', '') for v in D.llocs.get(grup, {}).values()]
    t += [r.get(k, '') for r in D.rutes.values() for k in ('nom', 'sortida', 'cim')]
    t += [p.get('nom', '') for p in D.postals] + list(D.z) + list(CURT.values()) + list(COMARQUES_PIRINEU)
    if D.xema:
        t += [e['nom'] + ' ' + e['comarca'] for e in D.xema['est']]
    return set(R.paraules(' '.join(t)))


# ---------------------------------------------------------------- l'última imatge de cada lloc
def ultims(L):
    """llocs.json amb cada cim, estació, refugi i ruta tal com surt a la seva última imatge, i la data d'aquesta imatge a «data»."""
    e = L.get('est') or {}
    for g in ('cims', 'estacions', 'refugis', 'rutes'):
        nous = e.get(g) or {} if e.get('data', '') > L['data'] else {}
        for k, v in (L.get(g) or {}).items():
            v['data'] = L['data']
            if k in nous:
                v.update(nous[k], data=nous[k].get('data') or e['data'])
    return L


def peu_dates(vs, que):
    """El peu d'una llista: «Imatge Sentinel-2 del 15 de desembre» o, si els llocs que hi surten no són tots del mateix dia,
    «Cada cim, a la seva última imatge Sentinel-2: 15 o 24 de desembre»."""
    ds = sorted({v['data'] for v in vs})
    if len(ds) == 1:
        return 'Imatge Sentinel-2 ' + nota_est.del_dia(ds[0], 'ca')
    t = [dllarga(d, False) if i + 1 == len(ds) or d[:7] != ds[i + 1][:7] else str(int(d[8:10])) for i, d in enumerate(ds)]
    return 'Cada %s, a la seva última imatge Sentinel-2: %s o %s' % (que, ', '.join(t[:-1]), t[-1])


# ---------------------------------------------------------------- mapes
def my(lat):
    return math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))


VISIBLE_MIN = 90     # % vist a partir del qual una xifra surt sense avís (el mateix que xarxes/x_dia.py i scripts/cronica.py)


class Dades:
    def __init__(self, dia, xema=None):
        self.dia = dia
        self.n = dt.date.fromisoformat(dia).toordinal()
        self.avui = J('dades/avui.json')
        if self.avui.get('origen') == 'reserva':
            raise SystemExit('Les dades d\'ara són un càlcul de reserva: no es publica res sol a Instagram.')
        self.img = self.avui['data']
        self.z = self.avui['zones']             # tot de la mateixa data (img): l'únic que es pot comparar entre zones o amb el total
        self.est = nota_est.zones(self.avui)    # zones amb una imatge més nova
        self.ultima = {**self.z, **self.est}    # una zona sola: la seva última imatge, amb la data de dia_zona()
        self.nota = (nota_est.nota(self.avui) or {}).get('frase', '')       # hi ha zones amb una imatge més nova que la del total
        self.avis = ' '.join(x for x in (self.nota, self.tapat(TOT)) if x)  # la frase que acompanya qualsevol total
        # Les zones només es comparen entre elles si totes són del mateix dia i es van veure prou bé
        self.comparables = not self.est and not any(self.tapat(z) for z in CURT if z in self.z)
        self.llocs = ultims(J('dades/llocs.json'))
        self.tl = J('dades/timelapse/index.json')
        self.dies_s2 = serie_s2.dins_dies(J('dades/serie.json')['dies'])
        self.lim = self.tl['limits']
        self.rutes = {r['id']: r for r in J('dades/rutes/rutes.json')['rutes']}
        self.postals = J('dades/postals.json')['postals']
        self.records = J('dades/records.json').get('records', []) if os.path.exists(os.path.join(ARREL, 'dades/records.json')) else []
        cr = J('dades/croniques/index.json')
        self.cronica = J('dades/croniques/%s.json' % cr[0]['data'])['xifres'] if cr else {}
        self.xema = json.load(open(xema, encoding='utf-8')) if xema and os.path.exists(xema) else None
        self._rgb = self._fons = self._buit = self._fons_est = None
        self.nova = (dt.date.fromisoformat(dia) - dt.date.fromisoformat(self.img)).days <= 1

    def tapat(self, zona):
        """La frase que acompanya la xifra d'una zona (o del total) quan la imatge no la veia prou, com al web; '' si es veia bé."""
        v = (self.z if zona == TOT else self.ultima).get(zona, {}).get('visible')
        if v is None or v >= VISIBLE_MIN:
            return ''
        return "No es veia el %d\u00a0%% %s: la xifra és una estimació." % (100 - v, 'del terreny' if zona == TOT else 'de la zona')

    def dia_zona(self, zona):
        """La data de la imatge de self.ultima[zona]."""
        return nota_est.dia(self.avui, zona)

    def etiqueta(self):
        """«avui» només si la imatge és d'avui (la regla del web)."""
        return 'SENTINEL-2 · AVUI' if self.img == self.dia else 'ÚLTIMA IMATGE CLARA · SENTINEL-2 · %s' % dcurta(self.img).upper()

    def rgb(self):
        if self._rgb is None:
            self._rgb = ImageEnhance.Contrast(Image.open(os.path.join(ARREL, 'dades/mapa_rgb.jpg')).convert('RGB')).enhance(1.08)
        return self._rgb

    def rgb_zona(self, zona):
        """El mapa per ensenyar una zona amb les seves xifres. Amb una imatge més nova només n'hi ha la neu (dades/est), no pas la foto
        en color: es pinta sobre el relleu, perquè la foto de l'altra data no ensenyi una neu que no és la que diu la xifra."""
        if zona not in self.est:
            return self.rgb()
        if self._fons_est is None:
            b = Image.open(os.path.join(ARREL, 'dades/timelapse/fons_hd.jpg')).convert('RGB').resize(self.rgb().size, Image.LANCZOS)
            a = Image.open(os.path.join(ARREL, 'dades/est/mapa_neu_capa_blanc.webp')).convert('RGBA').resize(b.size, Image.LANCZOS).getchannel('A')
            m = Image.new('L', b.size, 0)           # les altres zones són d'un altre dia: queden fosques, com el que és fora de l'àmbit
            for z in self.est:
                for r in self.anells(z):
                    ImageDraw.Draw(m).polygon([self.xy(la, lo, *b.size) for lo, la in r], fill=255)
            for z in set(CURT) - set(self.est):
                for r in self.anells(z):
                    q = [self.xy(la, lo, *b.size) for lo, la in r]
                    t = Image.new('L', b.size, 0)
                    ImageDraw.Draw(t).polygon(q, fill=255)
                    b.paste(ImageEnhance.Brightness(b).enhance(.5), (0, 0), t)
            b.paste(Image.new('RGB', b.size, (238, 245, 255)), (0, 0), ImageChops.multiply(a.point(lambda v: int(v * .96)), m))
            self._fons_est = b
        return self._fons_est

    def xy(self, lat, lon, W, H):
        (s, w), (n, e) = self.lim
        return (lon - w) / (e - w) * W, (my(n) - my(lat)) / (my(n) - my(s)) * H

    def retall(self, lat, lon, w, h, contorn=None, on=(.5, .5), mapa=None):
        """Retall a mida real (sense ampliar) de la imatge en color real, amb el punt (lat, lon) a la posició «on»."""
        m = mapa or self.rgb()
        x, y = self.xy(lat, lon, *m.size)
        x0 = int(min(max(0, x - w * on[0]), m.width - w))
        y0 = int(min(max(0, y - h * on[1]), m.height - h))
        x0, y0 = self.dins_imatge(x0, y0, w, h, x, y)
        c = m.crop((x0, y0, x0 + w, y0 + h))
        if contorn:
            d = ImageDraw.Draw(c)
            for an in contorn:
                pts = [(self.xy(la, lo, *m.size)[0] - x0, self.xy(la, lo, *m.size)[1] - y0) for lo, la in an]
                d.line(pts + [pts[0]], fill=(255, 255, 255), width=3)
        return c, (x - x0, y - y0)

    def dins_imatge(self, x0, y0, w, h, x, y, marge=60):
        """El mateix requadre, desplaçat el mínim perquè no hi entri cap tros sense imatge (on s'acaba la passada del satèl·lit surt negre).
        El punt (x, y) hi ha de quedar a dins. Si no hi ha cap lloc que ho compleixi, el requadre no es mou."""
        P = 20
        if self._buit is None:      # blocs de 20 px amb més de la meitat dels píxels a zero: sense imatge, no pas ombra
            buit = self.rgb().convert('L').point(lambda v: 255 if v < 2 else 0).reduce(P).point(lambda v: 1 if v > 127 else 0)
            self._buit = np.pad(np.asarray(buit, dtype=np.int32).cumsum(0).cumsum(1), ((1, 0), (1, 0)))
        S, (W, H) = self._buit, self.rgb().size

        def net(a, b):
            i, j, k, l = a // P, b // P, min(-(-(a + w) // P), S.shape[1] - 1), min(-(-(b + h) // P), S.shape[0] - 1)
            return S[l, k] - S[j, k] - S[l, i] + S[j, i] == 0
        if net(x0, y0):
            return x0, y0
        llocs = [(abs(a - x0) + abs(b - y0), a, b) for a in range(x0 % P, W - w + 1, P) for b in range(y0 % P, H - h + 1, P)
                 if a + marge <= x <= a + w - marge and b + marge <= y <= b + h - marge and net(a, b)]
        return min(llocs)[1:] if llocs else (x0, y0)

    def anells(self, zona):
        for f in J('dades/zones.geojson')['features']:
            if f['properties']['nom'] == zona:
                g = f['geometry']
                return [p[0] for p in (g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']])]
        return []

    def mapa_neu(self, capa):
        """Mapa de tot l'àmbit: fons fosc + neu blanca d'una capa (setmana passada o imatge d'ara)."""
        if self._fons is None:
            b = Image.open(os.path.join(ARREL, 'dades/timelapse/fons_hd.jpg')).convert('RGB').resize((2000, 1146), Image.LANCZOS)
            self._fons = ImageEnhance.Brightness(b).enhance(.62)
        a = Image.open(os.path.join(ARREL, capa)).convert('RGBA').resize((2000, 1146), Image.LANCZOS).getchannel('A')
        im = self._fons.copy()
        im.paste(Image.new('RGB', im.size, (238, 245, 255)), (0, 0), a.point(lambda v: int(v * .96)))
        return im

    def setmana_passada(self, any_t):
        """La setmana d'aquell hivern més propera a la data de l'última imatge (±4 dies, amb el 90 % visible o més).
        La referència és la imatge, no el dia: es compara amb la neu d'ara, i si fa setmanes que no hi ha cap imatge clara no seria la mateixa època."""
        ref = dt.date.fromisoformat(self.img)
        millor = None
        for w in self.tl['temporades'].get(str(any_t), []):
            d = dt.date.fromisoformat(w['d'])
            # la mateixa data l'any abans, el mateix any i l'any després: així el 29 de desembre i el 2 de gener són a 4 dies
            dif = min(abs((d.replace(year=y, day=28 if (d.month, d.day) == (2, 29) else d.day) - ref).days) for y in (ref.year - 1, ref.year, ref.year + 1))
            if dif <= 4 and w.get('hd') and w.get('vist', 0) >= .9 and (not millor or dif < millor[0]):
                millor = (dif, w)
        return millor[1] if millor else None


# ---------------------------------------------------------------- tria del dia
def tria(D):
    """Què toca avui: tot surt del número de dia, així no es repeteix fins que s'acaba cada llista."""
    n = D.n
    cims, rutes, zones = sorted(D.llocs['cims']), sorted(D.llocs['rutes']), list(CURT)
    t = {'ruta': rutes[n % len(rutes)], 'zona': zones[n % len(zones)]}
    # El cim de la postal de l'última imatge té foto a 10 m: surt el dia que arriba la imatge; la resta, per torn.
    postal = D.postals[0] if D.postals and D.postals[0]['d'] == D.img else None
    t['cim'] = postal['cim'] if postal and D.nova and postal['cim'] in D.llocs['cims'] else cims[n % len(cims)]
    t['postal'] = bool(postal and postal['cim'] == t['cim'])
    anys = [a for a in sorted(D.tl['temporades']) if a != max(D.tl['temporades']) and D.setmana_passada(a)]
    t['any'] = anys[n % len(anys)] if anys else None
    per_cim = {}
    for p in D.postals:
        per_cim.setdefault(p['cim'], []).append(p)
    arxiu = sorted(c for c, ps in per_cim.items() if len(ps) >= 3)
    t['arxiu'] = arxiu[n % len(arxiu)] if arxiu else None
    cs = curiositats(D)
    t['curiositat'] = cs[n % len(cs)]
    t['joc'] = cs[(n + max(1, len(cs) // 2)) % len(cs)]
    return t


# ---------------------------------------------------------------- curiositats (gràfic de barres + frase + joc)
def curiositats(D):
    """Llista de curiositats possibles avui. Cada una: eyebrow, títol (2 línies), frase, barres, nota i joc."""
    out = []
    avui = dt.date.fromisoformat(D.dia)
    # 1. Nadal més blanc (MODIS, context climàtic): del desembre fins a Reis
    if avui.month == 12 or (avui.month == 1 and avui.day <= 6):
        N = J('dades/clima/nadal.json')
        for zona in [TOT] + list(CURT):
            r = N['resum'].get(zona)
            # Des del 2024-25 MODIS passa amb el sol baix i hi veu més neu que Sentinel-2: un rècord d'aquests anys no és fiable
            if not r or r['max'][0] >= 2024:
                continue
            an = sorted((int(a), v[zona]) for a, v in N['anys'].items() if zona in v)
            on = 'al Pirineu' if zona == TOT else de_zona(zona)
            segon = sorted(an, key=lambda x: -x[1])[1]
            out.append({
                'id': 'nadal-' + (CURT.get(zona, 'tot')), 'eyebrow': 'NADAL %s' % on.upper(),
                'titol': ['El Nadal més blanc', 'des del %d: el %d' % (an[0][0], r['max'][0])],
                'frase': 'El 25 de desembre de %d hi havia neu al %d %% del terreny. El menys blanc, el %d: un %d %%.'
                         % (r['max'][0], round(r['max'][1]), r['min'][0], round(r['min'][1])),
                'barres': [(str(a), v) for a, v in an], 'max': str(r['max'][0]), 'min': str(r['min'][0]), 'unitat': ' %',
                'mitjana': r['mitjana'], 'cada': 5,
                'nota': 'Part del terreny per sobre dels 1.000 m amb neu cada 25 de desembre. Satèl·lit MODIS (NASA), '
                        'que fem servir com a context climàtic.',
                'joc': ('Quin Nadal va ser', 'més blanc %s?' % on, str(min(segon[0], r['max'][0])), str(max(segon[0], r['max'][0]))),
                'resposta': ['El %d: el Nadal' % r['max'][0], 'més blanc des del %d' % an[0][0]],
                'text': ('Sabies que el Nadal més blanc %s des del %d va ser el del %d?\n\n'
                         'Aquell 25 de desembre hi havia neu al %d %% del terreny per sobre dels 1.000 m. El menys blanc, el %d: '
                         'només un %d %%. La mitjana de tots aquests anys és del %d %%, i %d dels %d Nadals van quedar per sota.\n\n'
                         'Les dades són del satèl·lit MODIS de la NASA, que passa cada dia però a 500 m de resolució: és una eina '
                         "per comparar molts anys, no per mirar un vessant concret. Les xifres del dia al web són de Sentinel-2, a 10 m.\n\n"
                         '%s'
                         % (on, an[0][0], r['max'][0], round(r['max'][1]), r['min'][0], round(r['min'][1]), round(r['mitjana']),
                            sum(1 for _, v in an if v < r['mitjana']), len(an),
                            'Encara falta per saber com serà aquest Nadal. Tu què hi apostes?' if avui.month == 12 and avui.day < 25
                            else 'I tu, quin Nadal recordes amb més neu?')),
                'etiquetes': ('sabies', '#nadal')})
    # 2. Fins quan dura la neu a cada altitud (Sentinel-2, dades/fusio.json)
    fu = J('dades/fusio.json')
    tip = fu['zones'][TOT]['total']['tipica']
    fr = [(f.split('-')[0], v) for f, v in zip(fu['franges'], tip) if isinstance(v, (int, float))]
    if len(fr) >= 6:
        dia_a_data = lambda v: dt.date(2001, 10, 1) + dt.timedelta(days=int(v))   # noqa: E731 (any qualsevol no de traspàs)
        for alt in ('1500', '2000', '2500'):
            v = dict(fr).get(alt)
            if v is None:
                continue
            dd, fals = dia_a_data(v), dia_a_data(v + (45 if alt != '2500' else -45))
            ep = lambda x: epoca(x.isoformat()).lower()   # noqa: E731
            a_txt = num(int(alt))
            d15, d25 = dict(fr).get('1500'), dict(fr).get('2500')
            grad = ('Entre els 1.500 i els 2.500 m hi ha una diferència de %d dies: uns %d dies més de neu per cada 100 m de desnivell.'
                    % (d25 - d15, round((d25 - d15) / 10))) if d15 is not None and d25 is not None and d25 > d15 else ''
            out.append({
                'id': 'fusio-' + alt, 'eyebrow': 'FINS QUAN DURA LA NEU',
                'titol': ['A %s m, la neu dura' % a_txt, 'fins a %s' % ep(dd)],
                'frase': "És la data típica en què la franja dels %s m deixa d'estar nevada. Cada 100 m més amunt, "
                         'la neu aguanta uns dies més.' % a_txt,
                'barres': [(a, x - 92) for a, x in fr if int(a) % 200 == 0 or a == alt], 'max': alt, 'min': None, 'unitat': None,
                'valor_max': ep(dd), 'mitjana': None, 'cada': 1, 'sufix': ' m',
                'nota': "Dia en què cada franja d'altitud baixa del 50 %% nevat, mitjana dels hiverns %d-%d. Sentinel-2."
                        % (fu['temporades'][0], fu['temporades'][-1]),
                'joc': ('Fins quan dura la neu', 'a %s m al Pirineu?' % a_txt, *sorted([ep(dd).capitalize(), ep(fals).capitalize()],
                                                                               key=lambda s: s[-3:])),
                'resposta': ['A %s m, fins a' % a_txt, ep(dd)],
                'text': ("Fins quan dura la neu? A %s m, al Pirineu de Catalunya la neu sol aguantar fins a %s.\n\n"
                         "És la data típica en què aquella franja d'altitud baixa del 50 %% de terreny nevat, mitjana dels hiverns %d-%d "
                         "amb imatges Sentinel-2. %s\n\n"
                         "Són mitjanes de tot l'àmbit: en una obaga la neu dura setmanes més que en una solana a la mateixa altitud. "
                         "Al web tens les dates per zona, orientació i altitud."
                         % (a_txt, ep(dd), fu['temporades'][0], fu['temporades'][-1], grad)),
                'etiquetes': ('sabies', '#desgel')})
    return out


def grafic(c, x0, y0, W, H, cu, fosc=False):
    d = ImageDraw.Draw(c)
    b = cu['barres']
    n, gap = len(b), 8 if len(b) > 14 else 18
    bw = (W - gap * (n - 1)) / n
    vmax = max(v for _, v in b) * 1.12
    t1 = (215, 225, 245) if fosc else GRIS
    base = (150, 180, 230) if fosc else (176, 200, 236)
    hi = (255, 255, 255) if fosc else BLAU
    lo = (255, 190, 90) if fosc else (240, 170, 70)
    marques = []
    for i, (e, v) in enumerate(b):
        x, h = x0 + i * (bw + gap), H * v / vmax
        col = hi if e == cu['max'] else lo if e == cu.get('min') else base
        d.rounded_rectangle((x, y0 + H - h, x + bw, y0 + H), 6, fill=col)
        if i % cu['cada'] == 0:
            d.text((x + bw / 2, y0 + H + 16), e, font=F('Inter-Regular', 24), fill=t1, anchor='ma')
        if e in (cu['max'], cu.get('min')):
            marques.append((x, h, col, e, v))
    for x, h, col, e, v in marques:
        v_txt = ('%d%s' % (round(v), cu['unitat'])) if cu.get('unitat') else cu.get('valor_max', '')
        fv = F('Inter-SemiBold', 30)
        wv = d.textlength(v_txt, font=fv)
        xx = min(max(x + bw / 2, x0 + wv / 2), x0 + W - wv / 2)
        if not cu.get('unitat'):   # etiqueta de text: amb fons perquè no la tapin les barres veïnes
            d.rounded_rectangle((xx - wv / 2 - 14, y0 + H - h - 62, xx + wv / 2 + 14, y0 + H - h - 12), 25, fill=(16, 44, 92) if fosc else NAVY)
            d.text((xx, y0 + H - h - 37), v_txt, font=fv, fill=(255, 255, 255), anchor='mm')
        else:
            d.text((xx, y0 + H - h - 12), v_txt, font=fv, fill=col if fosc or e == cu['max'] else (190, 120, 30), anchor='ms')
    if cu.get('sufix'):
        d.text((x0 + W, y0 + H + 52), "altitud (m)", font=F('Inter-Regular', 24), fill=t1, anchor='ra')
    if cu.get('mitjana'):
        ym = y0 + H - H * cu['mitjana'] / vmax
        for xx in range(int(x0), int(x0 + W), 18):
            d.line((xx, ym, xx + 9, ym), fill=(200, 215, 240) if fosc else NAVY, width=2)
        fm, tm = F('Inter-Medium', 24), 'mitjana %d %%' % round(cu['mitjana'])
        wm = d.textlength(tm, font=fm)
        d.rounded_rectangle((x0 + W - wm - 150, ym - 19, x0 + W - 130, ym + 19), 19, fill=(16, 44, 92) if fosc else NAVY)
        d.text((x0 + W - wm - 140, ym), tm, font=fm, fill=(255, 255, 255), anchor='lm')



# ---------------------------------------------------------------- textos dels posts
# Cada text: un ganxo que canvia segons el dia, les xifres amb context (rànquing, zones, rècords),
# una línia de mètode (d'on surt cada número i què no diu) i on trobar-ne més. Sense inventar res:
# tot surt dels mateixos fitxers que fa servir el web.
def variant(D, *ops):
    return ops[D.n % len(ops)]


def coma(x, dec=1):
    return ('%.*f' % (dec, x)).replace('.', ',')


def de_zona(z):
    """«a l'Aran», «a la Pallaresa», «al Prepirineu», «a Perafita-Puigpedrós»."""
    c = CURT.get(z, z)
    if c in ('Pallaresa', 'Ribagorçana'):
        return 'a la ' + c
    if c in ('Prepirineu', 'Cadí-Moixeró', 'Ter-Freser'):
        return 'al ' + c
    return "a l'" + c if c[0] in 'AEIOU' else 'a ' + c


def temporada(d):
    """«2023-24» per a una data AAAA-MM-DD (la temporada comença a l'octubre)."""
    y = int(d[:4]) - (0 if int(d[5:7]) >= 9 else 1)
    return '%d-%s' % (y, str(y + 1)[2:])


def hiverns(D):
    """(temporada, km²) de cada hivern al mapa setmanal més proper a la data de l'última imatge (timelapse). Són les xifres dels
    mapes que s'ensenyen; per comparar temporades, mateix_dia()."""
    out = []
    for a in sorted(D.tl['temporades']):
        if a == max(D.tl['temporades']):
            continue
        w = D.setmana_passada(a)
        if w and w.get('neu_ha') is not None:
            out.append((temporada(w['d']), w['neu_ha'] / 100))
    return out


def mateix_dia(D):
    """{any: km²} de les altres temporades el mateix dia que l'última imatge: el càlcul de la portada i de la crònica
    (scripts/serie_s2.py). {} si la portada tampoc no dona la posició. Per dir quina temporada tenia més o menys neu només val
    això: els mapes setmanals (hiverns) ajunten 14 dies d'imatges i porten la data d'un diumenge. El del 16 de desembre del
    2018 és la neu del dia 12, abans de la nevada del 13 i el 14."""
    p = D.z[TOT].get('posicio')
    h = serie_s2.habitual(D.dies_s2, D.img, TOT, 100) if p else None
    if not h or h['dia'] != D.img or len(h['altres']) + 1 != p['de'] or 1 + sum(v > h['valor'] for v in h['altres'].values()) != p['lloc']:
        return {}
    return h['altres']


def nom_hivern(a):
    return '%d-%02d' % (a, (a + 1) % 100)


def desenes(v):
    """km² d'una altra temporada, interpolats entre dues imatges: arrodonits a desenes, com a la crònica."""
    return serie_s2.js_round(v / 10) * 10


def rang_hiverns(D, extrems=False):
    """Frase amb la posició d'aquest hivern entre els que es poden comparar el dia de la imatge, com la crònica. extrems: diu també
    quines temporades en tenien més i menys. No s'ha de demanar en un text que porti les xifres dels mapes setmanals: són d'uns
    dies diferents i semblaria que es contradiuen."""
    A = mateix_dia(D)
    if not A:
        return ''
    p = D.z[TOT]['posicio']
    lloc = 'amb més neu' if p['lloc'] == 1 else 'amb menys neu' if p['lloc'] == p['de'] else None
    t = 'Per a la data %s, aquesta és la %s de les %d que es poden comparar.' % (
        nota_est.del_dia(D.img, 'ca'), 'temporada ' + lloc if lloc else '%da temporada amb més neu' % p['lloc'], p['de'])
    if extrems:
        mx, mn = max(A, key=A.get), min(A, key=A.get)
        t += ' De les anteriors, la que tenia més neu era la %s (uns %s km²) i la que menys, la %s (uns %s km²).' % (
            nom_hivern(mx), num(desenes(A[mx])), nom_hivern(mn), num(desenes(A[mn])))
    return t


def zones_frase(D):
    """Buida si alguna zona ja té una imatge més nova: l'ordre d'una data no és el d'avui."""
    zs = [(k, v) for k, v in D.z.items() if k != TOT and v.get('km2') is not None and v.get('visible', 0) >= 90]
    if D.est or len(zs) < 3 or not D.z[TOT].get('km2'):
        return ''
    zs.sort(key=lambda x: -x[1]['km2'])
    (k1, a), (k2, b) = zs[0], zs[-1]
    part = round(100 * a['km2'] / D.z[TOT]['km2'])
    t = "On n'hi ha més: %s, amb %s km² (el %s %% del seu terreny), que és el %d %% de tota la neu de l'àmbit." % (
        de_zona(k1), num(a['km2']), coma(a['pct_nevat']), part)
    if a.get('cota'):
        t += ' Allà la neu contínua comença cap als %s m.' % num(round(a['cota'] / 50) * 50)
    t += ' A l\'altre extrem, %s: %s km².' % (de_zona(k2), num(b['km2']))
    return t


def record_frase(D):
    for r in D.records:
        if r.get('data') == D.img:
            return re.sub('<[^>]+>', '', r['text']['ca'])
    return ''


METODE_S2 = ("Com ho mesurem: imatges del satèl·lit Sentinel-2 (programa Copernicus de l'ESA) a 10 m de resolució. "
             "Classifiquem cada píxel amb l'índex de neu NDSI i descartem les imatges massa tapades pels núvols; "
             "per això la data de la imatge no sempre és la d'avui.")


def pos_frase(D):
    """«la 8a de 8 temporades, de més a menys neu, per aquestes dates» o '' (dades/avui.json, com la portada)."""
    p = D.z[TOT].get('posicio')
    return 'la %da de %d temporades, de més a menys neu, per aquestes dates' % (p['lloc'], p['de']) if p else ''


def text_neu(D):
    z, hab = D.z[TOT], D.avui['habitual']
    quan = 'avui' if D.img == D.dia else "a l'última imatge clara (%s)" % dllarga(D.img, False)
    if hab < 50:
        g = variant(D, 'Hivern de poca neu, de moment.', 'El Pirineu va curt de neu.', 'Menys de la meitat de la neu habitual.')
    elif hab < 85:
        g = variant(D, 'Hi ha neu, però menys del que tocaria.', 'Un inici d\'hivern justet.')
    elif hab <= 115:
        g = variant(D, 'Un hivern dins la normalitat.', 'Neu com la d\'un any normal.')
    else:
        g = variant(D, 'Hivern generós!', 'Més neu de la que tocaria per aquestes dates.')
    p = pos_frase(D)
    t = [g, "El satèl·lit veu %s km² de neu al Pirineu de Catalunya %s, el %s %% del terreny.%s És el %d %% del que és habitual "
         "en aquesta data (mitjana de les temporades anteriors des del 2017)." % (num(z['km2']), quan, coma(z['pct_nevat']), ' És ' + p + '.' if p else '', hab)]
    for f in (D.avis, record_frase(D), zones_frase(D)):
        if f:
            t.append(f)
    t += [METODE_S2, "Mapa zona per zona, cims, estacions i rutes: enllaç a la bio."]
    return '\n\n'.join(t)


def text_gruix(D, E):
    t = hora_xema(D)
    g = variant(D, 'Quanta neu hi ha ara mateix al Pirineu?', 'Gruix de neu, en directe.', 'Centímetres de neu, estació per estació.')
    ll = '\n'.join('· %s (%s m, %s): %d cm' % (e['nom'][:1].upper() + e['nom'][1:], num(e['alt']), e['comarca'], e['gruix']) for e in E)
    z, hab = D.z[TOT], D.avui['habitual']
    return '\n\n'.join([
        g, 'Les estacions automàtiques del Meteocat a més de 1.400 m marcaven això el %s a les %d h:\n%s'
        % (dllarga(t.strftime('%Y-%m-%d'), False), t.hour, ll),
        "Compte: el gruix és una mesura d'un sol punt, presa amb un sensor d'ultrasons, i el vent pot acumular o escombrar la neu "
        "al voltant de l'estació. Per això al web el posem al costat de la superfície nevada que veu el satèl·lit Sentinel-2: "
        "%s km² a la imatge del %s, %sel %d %% de l'habitual.%s" % (num(z['km2']), dllarga(D.img, False), pos_frase(D) + ' i ' if pos_frase(D) else '', hab,
                                                                 ' ' + D.avis if D.avis else ''),
        'Totes les estacions, sobre el mapa: enllaç a la bio.'])


def text_cim(D, cim, j):
    h = cim.get('habitual') or {}
    g = variant(D, 'Cim del dia: %s.' % cim['nom'], "%s, vist des de l'espai." % cim['nom'], 'Des del satèl·lit: %s.' % cim['nom'])
    t = [g, "%s (%s m, %s). A la imatge Sentinel-2 del %s, %s. %s"
         % (cim['nom'], num(cim['alt']), CURT.get(cim['zona'], cim['zona']), dllarga(cim['data'], False),
            'els núvols tapaven el cim i no se sap quanta neu hi ha' if cim['pct'] is None else 'el %d %% del voltant del cim té neu' % cim['pct'], j)]
    if h.get('mitjana') is not None and h.get('n', 0) >= 4:
        f = 'Per aquestes dates, de mitjana, en té el %d %% (%d hiverns, %d-%d).' % (round(h['mitjana']), h['n'], h['des_de'], h['fins'])
        if h.get('max') and h.get('min'):
            f += ' El màxim, el %d %% del %d; el mínim, el %d %% del %d.' % (h['max'][0], h['max'][1], h['min'][0], h['min'][1])
        t.append(f)
    t += ["El «voltant del cim» és la franja de terreny propera a la cima, analitzada píxel a píxel a 10 m de resolució. "
          "Si la neu és poca o a clapes, el percentatge baixa encara que des de la vall el cim es vegi blanc.",
          "Cada cim té la seva fitxa al web, amb la neu d'ara i la de cada hivern: enllaç a la bio."]
    return '\n\n'.join(t)


def text_tal_dia(D, w, km_a, km_b):
    a = int(w['d'][:4])
    fa = int(D.dia[:4]) - a
    xs = ['un any', 'dos anys', 'tres anys', 'quatre anys', 'cinc anys', 'sis anys', 'set anys', 'vuit anys', 'nou anys', 'deu anys']
    g = variant(D, 'Tal dia com avui, fa %s.' % (xs[fa - 1] if 0 < fa <= 10 else '%d anys' % fa),
                'Abans i ara: la temporada %s contra aquesta.' % temporada(w['d']))
    r = km_b / km_a if km_a else 0
    pc = round(100 * r)
    comp = "%s%d %% d'aquella superfície" % ("l'" if pc in (1, 11) else 'el ', pc) if r and not .8 <= r <= 1.25 else 'una xifra semblant'
    t = [g, "A %s del %d hi havia %s km² de neu al Pirineu de Catalunya. A l'última imatge d'aquest hivern n'hi ha %s km²: %s."
         % (epoca(w['d']).lower(), a, num(km_a), num(km_b), comp)]
    rg = rang_hiverns(D)
    if rg:
        t.append(rg)
    t += ["Una precisió: un sol hivern no fa tendència. Per parlar de clima calen sèries de trenta anys o més; "
          "aquestes comparacions expliquen com va aquesta temporada, no si el clima canvia.",
          "Al web pots comparar qualsevol setmana de cada hivern des del 2017: enllaç a la bio."]
    return '\n\n'.join(t)


# ---------------------------------------------------------------- posts (1080 x 1350)
def post_neu(D, out):
    z = D.z[TOT]
    im = cover(D.rgb(), 1080, 1350, cx=.27)
    im = ombra(ombra(im, 640, 1350, 235), 200, 0, 120)
    signatura(ImageDraw.Draw(im))
    p = z.get('posicio')
    sub = ("%da de %d temporades, de més a menys neu, i el %d %% de l'habitual." % (p['lloc'], p['de'], D.avui['habitual'])
           if p else "El %d %% de l'habitual per aquestes dates." % D.avui['habitual'])
    if z.get('cota'):
        sub += ' Cota de neu cap als %s m.' % num(int(z['cota'] / 50 + .5) * 50)
    titol_baix(im, 1270, D.etiqueta(), ['%s km²' % num(z['km2']), 'de neu al Pirineu'], sub)
    text = text_neu(D)
    return desa(im, out, 'post1_neu_avui.jpg'), text, ('neu', '#catalunya')


def estacions_xema(D, n):
    return [e for e in D.xema['est'] if e['comarca'] in COMARQUES_PIRINEU and e['gruix'] > 0][:n] if D.xema else []


def hora_xema(D):
    t = dt.datetime.fromisoformat(D.xema['ara'].replace('Z', '+00:00')).astimezone(dt.timezone(dt.timedelta(hours=1)))
    return t


def llista_xema(d, E, y, pas=150):
    mx = max(e['gruix'] for e in E)
    for e in E:
        fg = F('InterDisplay-SemiBold', 84)
        d.text((70, y), '%d' % e['gruix'], font=fg, fill=(255, 255, 255))
        d.text((70 + d.textlength('%d' % e['gruix'], font=fg) + 10, y + 42), 'cm', font=F('Inter-Medium', 34), fill=(175, 195, 228))
        d.text((300, y + 8), e['nom'][:1].upper() + e['nom'][1:], font=F('Inter-SemiBold', 40), fill=(255, 255, 255))
        d.text((300, y + 60), '%s m · %s' % (num(e['alt']), e['comarca']), font=F('Inter-Regular', 28), fill=(175, 195, 228))
        d.rounded_rectangle((70, y + 112, 1010, y + 118), 3, fill=(40, 62, 104))
        d.rounded_rectangle((70, y + 112, 70 + max(10, 940 * e['gruix'] / mx), y + 118), 3, fill=(120, 180, 255))
        y += pas
    return y


NOTA_XEMA = 'Estacions automàtiques del Meteocat (XEMA) a més de 1.400 m, %s a les %d h. Dades obertes de la Generalitat de Catalunya.'


def post_gruix(D, out):
    E = estacions_xema(D, 5)
    c = cel(1350, alt=170)
    d = ImageDraw.Draw(c)
    signatura(d)
    y = titol_dalt(d, 132, 'GRUIX DE NEU · ESTACIONS DEL METEOCAT', ['Quanta neu hi ha', 'ara mateix?'], 84)
    y = llista_xema(d, E, y + 26, 128)
    t = hora_xema(D)
    peu(d, y + 10, NOTA_XEMA % (dllarga(t.strftime('%Y-%m-%d'), False), t.hour), True)
    text = text_gruix(D, E)
    return desa(c, out, 'post1_gruix_de_neu.jpg'), text, ('gruix', '#meteocat')


def post_cim(D, out, cid, postal):
    cim = D.llocs['cims'][cid]
    if postal:
        P = Image.open(os.path.join(ARREL, 'dades/postal_gran.webp')).convert('RGB')
        W = round(P.width * 1350 / P.height)
        P = P.resize((W, 1350), Image.LANCZOS)
        im, sx, sy = ImageEnhance.Contrast(P.crop((W // 2 - 540, 0, W // 2 + 540, 1350))).enhance(1.05), 540, round(1350 * .3)
    else:
        im, (sx, sy) = D.retall(cim['lat'], cim['lon'], 1080, 1350, on=(.5, .36))
    im = ombra(ombra(im, 640, 1350, 245), 200, 0, 130)
    signatura(ImageDraw.Draw(im))
    pin(im, round(sx), round(sy), cim['nom'], '%s m' % num(cim['alt']))
    j = JUDICI.get((cim.get('habitual') or {}).get('judici'), '')
    titol_baix(im, 1270, 'CIM DEL DIA · IMATGE SENTINEL-2 DEL %s' % dcurta(cim['data']).upper(), [cim['nom']],
               (('' if cim['pct'] is None else '%d %% del voltant del cim amb neu. ' % cim['pct']) + j).strip())
    text = text_cim(D, cim, j)
    return desa(im, out, 'post2_cim_del_dia.jpg'), text, ('cim', LLOC_ZONA.get(cim['zona']))


def post_tal_dia(D, out, any_t):
    w = D.setmana_passada(any_t)
    A, B = D.mapa_neu(w['hd']), D.mapa_neu('dades/mapa_neu_capa_blanc.webp')
    c = Image.new('RGB', (1080, 1350), FOSC)
    d = ImageDraw.Draw(c)
    spaced(d, 70, 64, 'LA NEU EN XIFRES', F('Inter-SemiBold', 24), (150, 175, 215))
    ep = epoca(w['d'])
    titol_dalt(d, 128, 'TAL DIA COM AVUI · SENTINEL-2', ['%s: %s i ara' % (ep, w['d'][:4])], 70)

    def mapa(m, y, a, km):
        m = m.resize((940, 539), Image.LANCZOS).crop((0, 22, 940, 517))
        mk = Image.new('L', m.size, 0)
        ImageDraw.Draw(mk).rounded_rectangle((0, 0, 939, 494), 26, fill=255)
        c.paste(m, (70, y), mk)
        f1, f2 = F('InterDisplay-SemiBold', 44), F('Inter-Regular', 32)
        dd = ImageDraw.Draw(c)
        wp = dd.textlength(a, font=f1) + dd.textlength(km, font=f2) + 70
        ov = Image.new('RGBA', c.size, (0, 0, 0, 0))
        ImageDraw.Draw(ov).rounded_rectangle((90, y + 411, 90 + wp, y + 475), 32, fill=(8, 18, 36, 225))
        c.paste(ov, (0, 0), ov)
        dd = ImageDraw.Draw(c)
        dd.text((114, y + 443), a, font=f1, fill=(255, 255, 255), anchor='lm')
        dd.text((114 + dd.textlength(a, font=f1) + 18, y + 444), km, font=f2, fill=(190, 208, 235), anchor='lm')
    km_a, km_b = w['neu_ha'] / 100, D.z[TOT]['km2']
    mapa(A, 282, w['d'][:4], '%s km² de neu' % num(km_a))
    mapa(B, 795, 'Ara', '%s km² de neu' % num(km_b))
    ImageDraw.Draw(c).text((76, 1300), 'Neu detectada pel satèl·lit. %s: setmana del %s · Ara: imatge del %s'
                           % (w['d'][:4], dcurta(w['d']), dcurta(D.img)), font=F('Inter-Regular', 24), fill=(140, 160, 195))
    text = text_tal_dia(D, w, km_a, km_b)
    return desa(c, out, 'post3_tal_dia_com_avui.jpg'), text, ('abansiara', '#catalunya')


def post_sabies(D, out, cu):
    c = Image.new('RGB', (1080, 1350), CLAR)
    d = ImageDraw.Draw(c)
    signatura(d, clar=False)
    y = titol_dalt(d, 128, 'SABIES QUE… · ' + cu['eyebrow'], cu['titol'], 88, fosc=False)
    y = paragraf(d, 76, y + 34, cu['frase'], F('Inter-Regular', 34), 928, (50, 65, 95), 48)
    grafic(c, 76, y + 90, 928, 1100 - (y + 90), cu)
    paragraf(d, 76, 1196, cu['nota'], F('Inter-Regular', 26), 928, GRIS, 38)
    return desa(c, out, 'post4_sabies_que.jpg'), cu['text'], cu['etiquetes']


# ---------------------------------------------------------------- stories (1080 x 1920)
def story_zona(D, out, zona):
    an = D.anells(zona)
    pts = [p for a in an for p in a]
    lon = (min(p[0] for p in pts) + max(p[0] for p in pts)) / 2
    lat = (min(p[1] for p in pts) + max(p[1] for p in pts)) / 2
    c = Image.new('RGB', (1080, 1920), CLAR)
    c.paste(D.retall(lat, lon, 1080, 820, an, mapa=D.rgb_zona(zona))[0], (0, 0))
    z = D.ultima[zona]
    d, y = panell(c, 740, 'ZONA DEL DIA · SENTINEL-2 · %s' % dcurta(D.dia_zona(zona)).upper(), CURT[zona])
    caps = [('%d %%' % round(z['pct_nevat']), 'del terreny amb neu'), ('%s km²' % num(z['km2']), 'de neu'),
            ('%s m' % num(int(z['cota'] / 50 + .5) * 50) if z.get('cota') else '—', 'cota de neu')]
    for i, (v, t) in enumerate(caps):
        x = 70 + i * 320
        d.rounded_rectangle((x, y, x + 300, y + 150), 20, fill=(255, 255, 255), outline=(218, 225, 236), width=2)
        d.text((x + 24, y + 22), v, font=F('InterDisplay-SemiBold', 58), fill=NAVY)
        d.text((x + 24, y + 98), t, font=F('Inter-Regular', 27), fill=GRIS)
    y += 194
    cims = sorted([v for v in D.llocs['cims'].values() if v['zona'] == zona and v['pct'] is not None], key=lambda v: -v['pct'])[:6]
    if cims:
        spaced(d, 76, y, 'ELS SEUS CIMS', F('Inter-SemiBold', 24), GRIS)
        y += 46
        for v in cims:
            fila(d, 70, y, 940, '%s · %s m' % (v['nom'], num(v['alt'])), v['pct'])
            y += 86
    hab = (D.cronica.get('zones') or {}).get(zona, {}).get('hab') if D.cronica.get('imatge') == D.dia_zona(zona) else None
    peu(d, y + 18, ('El %d %% de la neu habitual a la zona per aquestes dates. ' % hab if hab is not None else '')
        + ('Als cims, part del voltant amb neu.' if cims else ''))
    return desa(c, out, 'story2_zona_del_dia.jpg')


def story_estacions(D, out):
    e = D.llocs['estacions']
    b = e.get('baqueira') or next(iter(e.values()))
    c = Image.new('RGB', (1080, 1920), CLAR)
    c.paste(D.retall(b['lat'] - .02, b['lon'] + .03, 1080, 520)[0], (0, 0))
    d, y = panell(c, 440, "ESTACIONS D'ESQUÍ", 'Pistes amb neu')
    for v in sorted((v for v in e.values() if v['pct'] is not None), key=lambda v: -v['pct'])[:12]:
        fila(d, 70, y, 940, v['nom'], v['pct'])
        y += 81
    peu(d, y + 14, "Part de les pistes amb neu, sobre el traçat d'OpenStreetMap. Estimació BETA. %s." % peu_dates(e.values(), 'estació'))
    return desa(c, out, 'story3_estacions.jpg')


def story_rutes(D, out):
    rs = sorted(D.llocs['rutes'].values(), key=lambda v: -v['pct'])[:12]
    r0 = D.rutes[max(D.llocs['rutes'], key=lambda k: D.llocs['rutes'][k]['pct'])]['mostres'][-1]
    c = Image.new('RGB', (1080, 1920), CLAR)
    c.paste(D.retall(r0[1], r0[2], 1080, 520)[0], (0, 0))
    d, y = panell(c, 440, 'ESQUÍ DE MUNTANYA', 'Les rutes més nevades', 84)
    for v in rs:
        fila(d, 70, y, 940, v['nom'], v['pct'])
        y += 81
    peu(d, y + 14, "Part del recorregut amb neu. %s. Traçats aproximats: consulta sempre el butlletí "
                   "de perill d'allaus (BPA) de l'ICGC." % peu_dates(rs, 'ruta'))
    return desa(c, out, 'story3_rutes.jpg')


def story_ruta(D, out, rid):
    r, l = D.rutes[rid], D.llocs['rutes'][rid]
    c = cel()
    d = ImageDraw.Draw(c)
    ft = F('InterDisplay-SemiBold', 88)
    y = titol_dalt(d, 150, 'RUTA DEL DIA · ESQUÍ DE MUNTANYA', parteix(d, r['nom'], ft, 940)[:3], 88) + 26
    caps = [('%s km' % ('%.1f' % (r['dist'] / 1000)).replace('.', ','), 'de pujada'), ('+%s m' % num(r['puja']), 'de desnivell'),
            ('%d %%' % l['pct'], 'amb neu')]
    for i, (v, t) in enumerate(caps):
        d.text((70 + i * 345, y), v, font=F('InterDisplay-SemiBold', 60), fill=(255, 255, 255))
        d.text((72 + i * 345, y + 80), t, font=F('Inter-Regular', 30), fill=(175, 195, 228))
    y += 190
    M, est = r['mostres'], l['estat']
    yb = min(y + 760, 1320)   # deixa lloc a la llegenda i al peu, per sobre de les muntanyes
    alt_h = yb - y - 60
    a0, a1 = min(m[3] for m in M) - 60, max(m[3] for m in M) + 40
    X = lambda dd: 70 + 940 * dd / M[-1][0]              # noqa: E731
    Y = lambda a: yb - (a - a0) * alt_h / (a1 - a0)      # noqa: E731
    col = {'n': (244, 248, 255), 'c': (150, 190, 235), 's': (96, 84, 76)}
    for i in range(len(M) - 1):
        k = col.get(est[i] if i < len(est) else 's', (90, 100, 120))
        d.polygon([(X(M[i][0]), yb), (X(M[i][0]), Y(M[i][3])), (X(M[i + 1][0]) + 1, Y(M[i + 1][3])), (X(M[i + 1][0]) + 1, yb)],
                  fill=tuple(int(v * .9) for v in k))
        d.line((X(M[i][0]), Y(M[i][3]), X(M[i + 1][0]), Y(M[i + 1][3])), fill=k, width=9)
    f = F('Inter-Medium', 30)

    def sobre(xa, xb):     # la y per sobre del perfil en aquest tram (les etiquetes no el trepitgen)
        return min([Y(m[3]) for m in M if xa - 10 <= X(m[0]) <= xb + 10] or [yb]) - 22
    cf = D.llocs['cims'].get(r.get('cim_id') or '')          # el mateix nom i altitud que la fitxa del cim
    nom_cim, alt_cim = (cf['nom'], cf['alt']) if cf else (r['cim'], r['cim_alt'])
    t0, t1 = '%s · %s m' % (r['sortida'], num(r['alt_ini'])), '%s · %s m' % (nom_cim, num(alt_cim))
    w0, w1 = d.textlength(t0, font=f), d.textlength(t1, font=f)
    y1_ = sobre(1010 - w1, 1010)
    y0_ = sobre(70, 70 + w0)
    if 70 + w0 > 1010 - w1 - 20:          # no hi caben a la mateixa alçada: la sortida va més amunt
        y0_ = min(y0_, y1_ - 48)
    d.text((70, y0_), t0, font=f, fill=(255, 255, 255), anchor='ls')
    d.text((1010, y1_), t1, font=f, fill=(255, 255, 255), anchor='rs')
    y, xx = yb + 40, 70
    for kk, t in (('n', 'neu'), ('c', 'clapes'), ('s', 'sense neu')):
        d.rounded_rectangle((xx, y + 8, xx + 44, y + 22), 7, fill=col[kk])
        d.text((xx + 58, y - 4), t, font=F('Inter-Regular', 30), fill=(215, 225, 242))
        xx += 58 + d.textlength(t, font=F('Inter-Regular', 30)) + 50
    y += 84
    if l.get('calca'):
        d.text((70, y), 'Neu contínua a partir dels %s m' % num(l['calca']['alt']), font=F('Inter-SemiBold', 40), fill=(255, 255, 255))
        y += 70
    peu(d, y, "Neu al llarg del recorregut segons la imatge Sentinel-2 del %s. Traçat aproximat: no substitueix el mapa ni el "
              "butlletí de perill d'allaus (BPA) de l'ICGC." % dllarga(l['data'], False), True)
    return desa(c, out, 'story4_ruta_del_dia.jpg')


def story_arxiu(D, out, cid):
    ps = sorted([p for p in D.postals if p['cim'] == cid], key=lambda p: p['d'])
    per_t = {}
    for p in ps:
        per_t.setdefault(temporada(p['d']), []).append(p)
    bones = [t for t, v in per_t.items() if len(v) >= 3]
    if bones:      # un sol hivern, en ordre: és el que diu el títol
        tt = max(bones)
        ps, eyebrow = per_t[tt], "ARXIU · L'HIVERN %s DES DE L'ESPAI" % tt
    else:
        eyebrow = "ARXIU · EL CIM DES DE L'ESPAI"
    ps = [ps[round(i * (len(ps) - 1) / 3)] for i in range(4)] if len(ps) > 4 else ps
    c = Image.new('RGB', (1080, 1920), FOSC)
    d = ImageDraw.Draw(c)
    H = 392 if len(ps) == 4 else 522
    y0 = 1920 - len(ps) * H
    titol_dalt(d, 150, eyebrow, [ps[0]['nom']], 96)
    for i, p in enumerate(ps):
        im = Image.open(os.path.join(ARREL, p['f'])).convert('RGB')
        im = im.resize((1080, round(im.height * 1080 / im.width)), Image.LANCZOS)
        t = max(0, min(round(im.height * p.get('y', .3) - H * .42), im.height - H))
        c.paste(ombra(ImageEnhance.Contrast(im.crop((0, t, 1080, t + H))).enhance(1.05), H - 170, H, 170), (0, y0 + i * H))
        d = ImageDraw.Draw(c)
        d.text((1010 if i % 2 else 70, y0 + i * H + H - 26), dllarga(p['d']), font=F('InterDisplay-Medium', 46), fill=(255, 255, 255),
               anchor='rs' if i % 2 else 'ls')
        if i:
            d.line((0, y0 + i * H, 1080, y0 + i * H), fill=FOSC, width=6)
    return desa(c, out, 'story5_arxiu.jpg')


def story_gruix(D, out):
    E = estacions_xema(D, 7)
    c = cel()
    d = ImageDraw.Draw(c)
    y = titol_dalt(d, 150, 'GRUIX DE NEU · ESTACIONS DEL METEOCAT', ['Quanta neu hi ha', 'ara mateix?'])
    y = llista_xema(d, E, y + 60, 140)
    t = hora_xema(D)
    peu(d, y + 16, NOTA_XEMA % (dllarga(t.strftime('%Y-%m-%d'), False), t.hour), True)
    return desa(c, out, 'story6_gruix_de_neu.jpg')


def story_cims(D, out):
    cims = sorted((v for v in D.llocs['cims'].values() if v['pct'] is not None), key=lambda v: -v['pct'])[:12]
    c = Image.new('RGB', (1080, 1920), CLAR)
    c.paste(D.retall(cims[0]['lat'], cims[0]['lon'], 1080, 520)[0], (0, 0))
    d, y = panell(c, 440, 'CIMS · SENTINEL-2', 'Els cims més nevats')
    for v in cims:
        fila(d, 70, y, 940, '%s · %s m' % (v['nom'], num(v['alt'])), v['pct'])
        y += 81
    peu(d, y + 14, "Part del voltant de cada cim amb neu. %s. Cada cim té la seva fitxa al web." % peu_dates(cims, 'cim'))
    return desa(c, out, 'story6_cims.jpg')


def story_joc(D, out, cu):
    c = cel(alt=300)
    d = ImageDraw.Draw(c)
    spaced(d, 540, 360, 'JOC · ' + cu['eyebrow'], F('Inter-SemiBold', 28), (150, 190, 245), anchor='m')
    q1, q2, a, b = cu['joc']
    mida = 104
    while mida > 60 and max(d.textlength(q, font=F('InterDisplay-SemiBold', mida)) for q in (q1, q2)) > 960:
        mida -= 4
    for i, q in enumerate((q1, q2)):
        d.text((540, 420 + i * (mida + 8)), q, font=F('InterDisplay-SemiBold', mida), fill=(255, 255, 255), anchor='ma')
    mo = 150
    while mo > 44 and max(d.textlength(o, font=F('InterDisplay-SemiBold', mo)) for o in (a, b)) > 400:
        mo -= 6
    for i, o in enumerate((a, b)):
        x = 70 + i * 490
        ov = Image.new('RGBA', c.size, (0, 0, 0, 0))
        ImageDraw.Draw(ov).rounded_rectangle((x, 760, x + 450, 1040), 40, fill=(255, 255, 255, 34), outline=(255, 255, 255, 120), width=3)
        c.paste(ov, (0, 0), ov)
        d = ImageDraw.Draw(c)
        d.text((x + 225, 900), o, font=F('InterDisplay-SemiBold', mo), fill=(255, 255, 255), anchor='mm')
    d.text((540, 1110), 'La resposta, a la story següent', font=F('Inter-Regular', 36), fill=(190, 208, 235), anchor='ma')
    return desa(c, out, 'story7_joc.jpg')


def story_resposta(D, out, cu):
    c = cel()
    d = ImageDraw.Draw(c)
    y = titol_dalt(d, 150, 'RESPOSTA · ' + cu['eyebrow'], cu['resposta'], 92)
    y = paragraf(d, 76, y + 40, cu['frase'], F('Inter-Regular', 38), 928, (220, 230, 245), 54)
    grafic(c, 76, y + 110, 928, 1340 - (y + 110), cu, fosc=True)
    peu(d, 1440, cu['nota'], True)
    return desa(c, out, 'story8_resposta.jpg')


# ---------------------------------------------------------------- paquet
CUA = os.path.join(ARREL, 'xarxes', 'reels-marti')
BASE = 'https://raw.githubusercontent.com/Martiroca99/nivomarti/instagram-diari/'


def video_propi(dia, out):
    """Vídeos ja acabats (xarxes/reels-marti/cua.json): un cada dia des de «inici», en l'ordre de la llista."""
    try:
        cua = json.load(open(os.path.join(CUA, 'cua.json'), encoding='utf-8'))
    except OSError:
        return None
    i = (dt.date.fromisoformat(dia) - dt.date.fromisoformat(cua['inici'])).days
    if not 0 <= i < len(cua['videos']):
        return None
    v = cua['videos'][i]
    f = 'reel2_' + v['fitxer']
    shutil.copyfile(os.path.join(CUA, v['fitxer']), os.path.join(out, f))
    return {'hora': cua['hora'], 'tipus': 'reel', 'fitxer': f, 'text': v['text'], 'portada_ms': v.get('portada_ms', 0)}


def posa_reels_fets(dia, out, pla):
    """Vídeos que xarxes/hf ja ha muntat (<dia>_<HH>.mp4 i .json a les carpetes de REELS_DIA): prenen el lloc de la peça d'aquella hora.
    Els fixats a xarxes/reels-dia passen davant dels automàtics. Si no n'hi ha cap, es queda la peça de sempre."""
    fets = {}
    for carpeta in os.environ.get('REELS_DIA', '').split(':'):
        for f in glob.glob(os.path.join(carpeta, dia + '_[0-2][0-9].json')) if carpeta else []:
            if os.path.exists(f[:-5] + '.mp4'):
                fets.setdefault(f[-7:-5], f)
    for hora, f in sorted(fets.items()):
        v = json.load(open(f, encoding='utf-8'))
        nom = 'reel_%s_%s.mp4' % (hora, v['nom'])
        shutil.copyfile(f[:-5] + '.mp4', os.path.join(out, nom))
        for p in [p for p in pla['peces'] if p['hora'][:2] == hora]:
            pla['peces'].remove(p)
            for g in p.get('fitxers') or [p['fitxer']]:
                ERRORS.pop(g, None)
                os.remove(os.path.join(out, g))
        pla['peces'].append({'hora': hora + ':00', 'tipus': 'reel', 'fitxer': nom, 'text': v['text'], 'portada_ms': v['portada_ms']})


def publicables(arrel, dies):
    """Un fitxer per peça a ara/<dia>_<hora>.txt: és el que llegeix Make cada hora (tipus, adreça, mil·lisegon de la portada i text)."""
    d = os.path.join(arrel, 'ara')
    os.makedirs(d, exist_ok=True)
    for dia, pla in dies:
        for p in pla['peces']:
            ext = p['fitxer'].rsplit('.', 1)[-1].lower()
            text = p.get('text', '').strip()
            if p['tipus'] == 'story':       # només la imatge: Make la passa a Buffer, que és qui sap publicar stories
                if any(q is not p and q['hora'][:2] == p['hora'][:2] for q in pla['peces']):
                    raise ValueError('dues peces a la mateixa hora: %s %s' % (dia, p['hora']))
                with open(os.path.join(d, '%s_%s.txt' % (dia, p['hora'][:2])), 'w', encoding='utf-8') as fo:
                    fo.write('story\n%sdies/%s/%s\n0\n' % (BASE, dia, p['fitxer']))
                continue
            if p['tipus'] not in ('post', 'reel', 'carrusel') or ext != ('mp4' if p['tipus'] == 'reel' else 'jpg') or not text \
                    or len(text) > 2200 or len(re.findall(r'#\w+', text)) > 5:
                continue
            with open(os.path.join(d, '%s_%s.txt' % (dia, p['hora'][:2])), 'w', encoding='utf-8') as fo:
                adreces = '|'.join('%sdies/%s/%s' % (BASE, dia, f) for f in p.get('fitxers') or [p['fitxer']])     # un carrusel en té sis
                fo.write('%s\n%s\n%d\n%s\n' % (p['tipus'], adreces, p.get('portada_ms', 3000), text))


# Primer dia amb l'estil «Carena» (instagram_carena*.py), «AAAA-MM-DD»; None = l'estil de sempre. La variable IG_CARENA=1 el força, per provar.
CARENA_DES_DE = '2026-12-27'


def carena(dia):
    return bool(os.environ.get('IG_CARENA')) or bool(CARENA_DES_DE and dia >= CARENA_DES_DE)


def paquet(dia, out, xema=None):
    os.makedirs(out, exist_ok=True)
    D = Dades(dia, xema)
    ERRORS.clear()
    AVUI_IMG[0] = D.img == dia
    NOMS[0] = noms_propis(D)
    t = tria(D)
    pla = {'dia': dia, 'imatge': D.img, 'tria': {k: (v['id'] if isinstance(v, dict) else v) for k, v in t.items()}, 'peces': []}

    def post(hora, r):
        f, text, etq = r
        e = R.revisa_text(text, AVUI_IMG[0], NOMS[0])
        if e:
            ERRORS.setdefault(f, []).extend('peu de foto: ' + x for x in e)
        pla['peces'].append({'hora': hora, 'tipus': 'post', 'fitxer': f, 'text': text.strip() + '\n.\n' + etiquetes(D.n + len(pla['peces']), *etq)})

    def story(hora, f):
        pla['peces'].append({'hora': hora, 'tipus': 'story', 'fitxer': f})

    import instagram_foto as FF
    import instagram_reels as RR
    M = RR.I        # el mòdul «instagram» que importen els altres: té el seu propi estat quan aquest fitxer és el principal
    M.AVUI_IMG[0], M.NOMS[0] = AVUI_IMG[0], NOMS[0]
    DR = M.Dades(dia, xema)
    estil = None
    if carena(dia):
        import instagram_carena_dades as G
        estil = G.Estil(DR, ERRORS)
    X = estil or sys.modules[__name__]      # qui dibuixa les peces; la tria del dia i els textos dels peus són els mateixos
    portades = estil.PORTADA_MS if estil else FF.PORTADA_MS

    amb_xema = bool(estacions_xema(D, 3))
    # Post: la neu d'avui només el dia que arriba una imatge nova; la resta de dies, per torn, el gruix de les estacions (dada
    # del dia) i una curiositat
    post('09:00', X.post_neu(D, out) if D.nova else X.post_gruix(D, out) if amb_xema and D.n % 2 else X.post_sabies(D, out, t['curiositat']))

    def peca(hora, tipus, fitxers, text, errors, portada_ms=3000):
        if errors:
            ERRORS.setdefault(fitxers[0], []).extend(errors)
        pla['peces'].append({'hora': hora, 'tipus': tipus, 'fitxer': fitxers[0], 'fitxers': fitxers, 'text': text, 'portada_ms': portada_ms})

    # Reels i carrusel a pantalla completa (xarxes/instagram_foto.py): cim al migdia, carrusel a la tarda i Landsat al vespre.
    # A les 18 h, el vídeo ja fet que toqui (xarxes/reels-marti) o el reel de l'estat actual (xarxes/instagram_reels.py).
    for hora, (clau, arg) in zip(('13:00', '16:00', '21:00'), FF.peces_del_dia(DR)):
        f, text, errors = FF.fes(DR, out, clau, arg, 'reel%d_%s.mp4' % (1 if hora == '13:00' else 3, clau), estil)
        peca(hora, 'carrusel' if clau.startswith('carrusel') else 'reel', f, text, errors, portades.get(clau, 0))
        R._REG.clear()
    propi = video_propi(dia, out)
    if propi:
        pla['peces'].append(propi)
    else:
        quin, arg = RR.reels_del_dia(DR)[1]
        f, text, errors = RR.fes(DR, out, quin, arg, 'reel2_%s.mp4' % quin, estil)
        peca('18:00', 'reel', [f], text, errors, estil.PORTADA_MS.get(quin, 3000) if estil else 3000)
    R._REG.clear()   # els textos dels vídeos ja estan revisats: que no es barregin amb els de les stories
    # Stories: cadascuna en una hora sense post, reel ni carrusel, perquè Make llegeix un sol fitxer per hora (publicables)
    if estil:
        story('08:00', estil.story_bon_dia(D, out))
    else:
        import story as ST
        s1 = ST.imatge('ca')
        revisa(ST.pinta.gran, 'story1_bon_dia.jpg', NOMS[0])
        s1.save(os.path.join(out, 'story1_bon_dia.jpg'), quality=91, optimize=True)
        story('08:00', 'story1_bon_dia.jpg')
    story('10:00', X.story_zona(D, out, t['zona']))
    story('12:00', X.story_estacions(D, out) if D.n % 2 == 0 else X.story_rutes(D, out))
    story('14:00', X.story_ruta(D, out, t['ruta']))
    if t['arxiu']:
        story('15:00', X.story_arxiu(D, out, t['arxiu']))
    story('17:00', X.story_gruix(D, out) if amb_xema and D.nova else X.story_cims(D, out))
    story('19:00', X.story_joc(D, out, t['joc']))
    story('20:00', X.story_resposta(D, out, t['joc']))
    posa_reels_fets(dia, out, pla)
    # Revisió: les peces amb errors no surten (millor una peça menys que una peça amb faltes)
    pla['descartades'] = []
    if 'story7_joc.jpg' in ERRORS or 'story8_resposta.jpg' in ERRORS:      # la pregunta i la resposta surten juntes o no surten
        for f in ('story7_joc.jpg', 'story8_resposta.jpg'):
            ERRORS.setdefault(f, ['la parella del joc té errors'])
    for p in list(pla['peces']):
        if p['fitxer'] in ERRORS:
            pla['peces'].remove(p)
            pla['descartades'].append({'fitxer': p['fitxer'], 'errors': ERRORS[p['fitxer']]})
            os.replace(os.path.join(out, p['fitxer']), os.path.join(out, 'DESCARTADA_' + p['fitxer']))
    with open(os.path.join(out, 'revisio.txt'), 'w', encoding='utf-8') as fo:
        fo.write('Revisió automàtica del %s: %s\n' % (dia, 'tot correcte' if not ERRORS else '%d peces descartades' % len(ERRORS)))
        for f_, es in ERRORS.items():
            fo.write('\n%s\n%s\n' % (f_, '\n'.join('  · ' + x for x in es)))
    pla['peces'].sort(key=lambda p: p['hora'])
    json.dump(pla, open(os.path.join(out, 'pla.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    with open(os.path.join(out, 'textos.txt'), 'w', encoding='utf-8') as fo:
        for p in pla['peces']:
            fo.write('%s  %s  %s\n%s\n\n' % (p['hora'], p['tipus'].upper(), p['fitxer'], p.get('text', '')))
    return pla


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--dia', default=dt.datetime.now(dt.timezone(dt.timedelta(hours=1))).date().isoformat())
    ap.add_argument('--out', default=os.path.join(ARREL, 'xarxes', 'ig'))
    ap.add_argument('--xema')
    ap.add_argument('--dies', type=int, default=0, help="fa també els dies següents (dies/<dia>/) i els fitxers ara/ que llegeix Make")
    a = ap.parse_args()
    if a.dies:
        # El dia d'avui i els següents, per si l'endemà el paquet es refà tard: Make sempre troba la peça de l'hora.
        fets = []
        for i in range(a.dies):
            d = (dt.date.fromisoformat(a.dia) + dt.timedelta(days=i)).isoformat()
            o = os.path.join(a.out, 'dies', d)
            # Cada dia en un procés a part: la revisió dels textos dibuixats comença de zero
            subprocess.run([sys.executable, os.path.abspath(__file__), '--dia', d, '--out', o] + (['--xema', a.xema] if a.xema else []))
            fets.append((d, json.load(open(os.path.join(o, 'pla.json'), encoding='utf-8'))))
        publicables(a.out, fets)
        for carpeta in os.environ.get('REELS_DIA', '').split(':'):      # quina història ha sortit cada dia (xarxes/hf/automatic.py)
            if carpeta and os.path.exists(os.path.join(carpeta, 'historial.json')):
                shutil.copyfile(os.path.join(carpeta, 'historial.json'), os.path.join(a.out, 'historial.json'))
        for f in os.listdir(os.path.join(a.out, 'dies', a.dia)):   # el paquet d'avui també a l'arrel (stories i textos a mà)
            shutil.copyfile(os.path.join(a.out, 'dies', a.dia, f), os.path.join(a.out, f))
        for d, p in fets:
            print(d, [(x['hora'], x['fitxer']) for x in p['peces'] if x['tipus'] != 'story'], 'DESCARTADES: %s' % p['descartades'] if p['descartades'] else '')
        sys.exit(1 if fets[0][1]['descartades'] else 0)
    p = paquet(a.dia, a.out, a.xema)
    print(a.dia, p['tria'])
    for x in p['peces']:
        print(' ', x['hora'], x['tipus'], x['fitxer'])
    for x in p['descartades']:
        print('DESCARTADA', x['fitxer'], *x['errors'], sep='\n  ')
    sys.exit(1 if p['descartades'] else 0)
