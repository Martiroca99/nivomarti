"""Estil «Carena» de les peces d'Instagram: cel pla, la carena real del Pirineu i, a sota, la foto de satèl·lit neta.

Tot el text va al cel; a sobre de la foto no hi ha cap ombra ni cap text. La carena és la mateixa de la capçalera del web
(silueta.py, relleu Copernicus GLO-30). El color del cel diu quina mena de peça és:
  · DIA   la neu d'ara        · NIT   l'arxiu d'altres hiverns        · ALBA  els jocs
El paquet diari el fa servir a partir del dia CARENA_DES_DE d'instagram.py. Les stories, el carrusel de zones i els reels de
dades són a instagram_carena_dades.py.

  python xarxes/instagram_carena.py [--dia AAAA-MM-DD] [--out carpeta] [--xema fitxer.json] [--nomes peça]
"""
import argparse
import copy
import math
import os
import sys
from functools import lru_cache

import numpy as np
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import instagram as I  # noqa: E402
import instagram_cims  # noqa: E402
import instagram_foto as F  # noqa: E402
import instagram_reels as V  # noqa: E402
import instagram_revisio as R  # noqa: E402
import silueta  # noqa: E402

W, H, HP, FPS = V.W, V.H, 1350, V.FPS            # 1080 x 1920 (reel) i 1080 x 1350 (post)
MARGE = 70
TINTA, NEU = (11, 32, 70), (255, 255, 255)
# cel -> (fons, text, text secundari)
DIA = ((169, 205, 238), TINTA, (34, 62, 108))
NIT = ((13, 38, 84), NEU, (176, 203, 240))
ALBA = ((245, 190, 170), TINTA, (84, 46, 62))
# Lletra dels títols i de les xifres: la mateixa que es prova al web. Canviar-la és canviar aquesta línia.
LLETRA = os.path.join(I.ARREL, 'xarxes', 'lletra', 'SofiaSansSemiCondensed.ttf')


@lru_cache(None)
def T(mida, pes=750):
    f = ImageFont.truetype(LLETRA, mida)
    f.set_variation_by_axes([pes])
    return f


def mida_que_hi_cap(d, t, mida):
    """La mida demanada, o la més gran perquè el text càpiga entre els marges («1.138 km²» és més llarg que «532 km²»)."""
    while d.textlength(t, font=T(mida)) > W - 2 * MARGE:
        mida -= 2
    return mida


def cos(mida, pes='Medium'):
    return I.F('Inter-' + pes, mida)


# ---------------------------------------------------------------- carena i foto
@lru_cache(None)
def carena(w, alt):
    """y de la carena (0 = el punt més alt, alt = el més baix) a cada píxel d'ample, de la Vall d'Aran al Canigó."""
    f = silueta.llegeix_svg()[1][0]
    y = np.interp(np.linspace(0, f['xs'][-1], w), f['xs'], f['ys'])
    return (y - y.min()) / (y.max() - y.min()) * alt


@lru_cache(None)
def mascara(w, h, y0, alt):
    """L: 255 on hi ha terra (sota la carena, amb la part més alta a y0). Dibuixada al triple perquè la vora sigui neta."""
    S = 3
    m = Image.new('L', (w * S, (alt + 6) * S), 0)
    ys = carena(w * S, alt * S)
    ImageDraw.Draw(m).polygon([(x, v) for x, v in enumerate(ys)] + [(w * S, m.height), (0, m.height)], fill=255)
    m = m.resize((w, alt + 6), Image.LANCZOS)
    out = Image.new('L', (w, h), 0)
    out.paste(255, (0, y0 + alt, w, h))
    out.paste(m, (0, y0))
    return out


def lamina(cel, terra, h, y0, alt=150):
    """Cel pla i, sota la carena, «terra» (una imatge que comença a y0, o un color)."""
    im = Image.new('RGB', (W, h), cel[0])
    capa = Image.new('RGB', (W, h), terra if isinstance(terra, tuple) else NEU)
    if not isinstance(terra, tuple):
        capa.paste(terra, (0, y0))
    im.paste(capa, (0, 0), mascara(W, h, y0, alt))
    d = ImageDraw.Draw(im)
    return im, d


def signa(d, cel, y=60):
    d.text((MARGE, y), 'La neu en xifres', font=T(40, 700), fill=cel[2])


def titol(d, x, y, linies, mida, color, ample=W - 2 * MARGE, pes=750, salt=.98):
    while max(d.textlength(t, font=T(mida, pes)) for t in linies) > ample:
        mida -= 2
    for t in linies:
        d.text((x, y), t, font=T(mida, pes), fill=color)
        y += round(mida * salt)
    return y


def anella(d, x, y, r=56):
    d.ellipse((x - r - 3, y - r - 3, x + r + 3, y + r + 3), outline=TINTA, width=14)
    d.ellipse((x - r, y - r, x + r, y + r), outline=NEU, width=8)


def foto_landsat(dia, regio, h):
    """La foto Landsat enquadrada amb el mateix centre que la regió, tan ampla com es pot perquè no calgui ampliar-la gaire."""
    x0, y0, x1, y1 = F.REGIONS[regio][0]
    im = Image.open(os.path.join(F.LANDSAT, dia + '.webp')).convert('RGB')
    w = 900
    alt = round(w * h / W)
    cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
    a = min(max(0, cx - w // 2), im.width - w)
    b = min(max(0, cy - alt // 2), im.height - alt)
    return im.crop((a, b, a + w, b + alt)).resize((W, h), Image.LANCZOS)


# ---------------------------------------------------------------- post: gruix de neu
def nom_curt(n):
    return n[:1].upper() + n[1:]


def perxes(d, E, terra, alt, tinta=TINTA):
    """Una perxa de neu per estació, totes a la mateixa escala, amb el gruix, el nom i l'altitud. «alt» és l'alçada màxima en píxels.
    Si la neu fa menys que l'alçada de la xifra, la xifra va a sobre, amb el color «tinta»: a dins trepitjaria el nom."""
    ample = (W - 2 * MARGE) / len(E)
    dalt = 10 * math.ceil((max(e['gruix'] for e in E) + 5) / 10)
    k, m = alt / dalt, round(ample * .39)           # k: píxels per centímetre
    fx, fn, fa = T(round(ample * .55)), T(38 if ample > 160 else 32, 700), cos(28 if ample > 160 else 24)
    for i, e in enumerate(E):
        cx, y = MARGE + ample * (i + .5), terra - e['gruix'] * k
        curta = e['gruix'] * k < fx.size + 24
        for c in range(0, dalt, 10):                # una franja cada 10 cm
            if curta and terra - (c + 10) * k < y and terra - c * k > y - fx.size - 10:
                continue                            # la xifra hi va a sobre
            d.rectangle((cx - 9, terra - (c + 10) * k, cx + 9, terra - c * k), fill=TINTA if c // 10 % 2 else (214, 64, 48))
        d.rectangle((cx - m, y, cx + m, terra), fill=NEU)
        t, fg = '%d' % e['gruix'], fx
        if d.textlength(t, font=fg) > 2 * m - 8:    # tres xifres: que no surtin de la perxa
            fg = T(int(fx.size * (2 * m - 8) / d.textlength(t, font=fg)))
        if terra - y >= fg.size + 24:
            d.text((cx, y + 14), t, font=fg, fill=TINTA, anchor='ma')
        else:
            d.text((cx, y - 12), t, font=fg, fill=tinta, anchor='ms')
        L = [t.rstrip(' -') for t in I.parteix(d, nom_curt(e['nom']), fn, ample - 14)[:2]]
        for j, t in enumerate(L):
            d.text((cx, terra + 30 + j * (fn.size + 2)), t, font=fn, fill=TINTA, anchor='ma')
        sota = e['sota'] if 'sota' in e else '%s m' % I.num(e['alt'])
        if sota:
            d.text((cx, terra + 34 + len(L) * (fn.size + 2)), sota, font=fa, fill=(80, 95, 120), anchor='ma')


def post_gruix(D, out):
    E = I.estacions_xema(D, 5)
    cel, terra = DIA, 1010
    im = Image.new('RGB', (W, HP), cel[0])
    im.paste((146, 187, 226), (0, 0), mascara(W, HP, 600, 170))
    im.paste(NEU, (0, terra, W, HP))
    d = ImageDraw.Draw(im)
    signa(d, cel)
    titol(d, MARGE, 122, ['Quanta neu hi ha', 'ara mateix?'], 136, cel[1])
    perxes(d, E, terra, 520)
    t = I.hora_xema(D)
    I.paragraf(d, MARGE, 1186, 'Centímetres de neu a les cinc estacions del Meteocat amb més gruix, el %s a les %d h. Cada franja de la perxa són 10 cm.'
               % (I.dllarga(t.strftime('%Y-%m-%d'), False), t.hour), cos(32), W - 2 * MARGE, (60, 76, 104), 46)
    return F.desa(im, out, 'post1_gruix_de_neu.jpg')


# ---------------------------------------------------------------- post: la neu a l'última imatge
def post_neu(D, out):
    z, p = D.z[I.TOT], D.z[I.TOT].get('posicio')
    y0 = 600 if D.avis else 550
    h = HP - y0
    m = to_mapa(D.rgb())
    f = m.crop((60, 60, 60 + round(1500 * W / h), 1560)).resize((W, h), Image.LANCZOS)
    im, d = lamina(DIA, f, HP, y0)
    signa(d, DIA)
    t = '%s km²' % I.num(z['km2'])
    d.text((MARGE - 6, 100), t, font=T(mida_que_hi_cap(d, t, 250)), fill=TINTA)
    titol(d, MARGE, 348, ['de neu al Pirineu català'], 78, TINTA, pes=700)
    s = 'Sentinel-2, %s.' % I.dllarga(D.img)
    if p:
        s = 'Lloc %d de %d temporades, de més a menys neu, per aquestes dates. ' % (p['lloc'], p['de']) + s
    if D.avis:
        s += ' ' + D.avis
    I.paragraf(d, MARGE, 446, s, cos(32), W - 2 * MARGE, DIA[2], 44)
    return F.desa(im, out, 'post1_neu_avui.jpg')


def to_mapa(im):
    """Treu el vel blau de la imatge de tot el Pirineu, sense cremar la neu."""
    a = np.asarray(im)
    lo = [np.percentile(a[..., c], 2) for c in range(3)]
    lut = []
    for c in range(3):
        lut += [round(255 * min(1, max(0, (v - lo[c]) / (250 - lo[c]))) ** .8) for v in range(256)]
    return im.point(lut)


# ---------------------------------------------------------------- post: sabies que
def barres(d, cu, base, alt, cel, apagat):
    """Barres d'una curiositat: el màxim i el mínim destacats, amb la xifra a sobre."""
    b, x0, x1 = cu['barres'], MARGE, W - MARGE
    pas, mx = (x1 - x0) / len(b), max(v for _, v in b)
    marcat = lambda e: e in (cu['max'], cu.get('min'))  # noqa: E731
    for i, (e, v) in enumerate(b):
        x = x0 + i * pas
        d.rectangle((x, base - alt * v / mx, x + pas - 7, base), fill=cel[1] if marcat(e) else apagat)
    for i, (e, v) in enumerate(b):                  # les xifres, quan ja hi ha totes les barres
        x = x0 + i * pas
        if marcat(e):
            txt = '%d%s' % (round(v), cu['unitat']) if cu.get('unitat') else cu.get('valor_max', '')
            w = d.textlength(txt, font=T(48))
            cx = min(max(x + pas / 2 - 3, x0 + w / 2), x1 - w / 2)
            sota = [u for j, (_, u) in enumerate(b) if x0 + (j + 1) * pas > cx - w / 2 and x0 + j * pas < cx + w / 2]     # barres veïnes
            d.text((cx, base - alt * max(sota) / mx - 12), txt, font=T(48), fill=cel[1], anchor='ms')
        if i % cu['cada'] == 0:
            d.text((x + (pas - 7) / 2, base + 14), e, font=cos(26), fill=cel[2], anchor='ma')
    if cu.get('sufix'):
        d.text((x1, base + 50), 'altitud en metres', font=cos(26), fill=cel[2], anchor='ra')


def post_sabies(D, cu, out):
    im, d = lamina(NIT, NEU, HP, 1210, 90)
    signa(d, NIT)
    y = titol(d, MARGE, 122, cu['titol'], 120, NEU)
    I.paragraf(d, MARGE, y + 22, cu['frase'], cos(34), W - 2 * MARGE, NIT[2], 48)
    base = 960
    barres(d, cu, base, 420, NIT, (60, 96, 160))
    I.paragraf(d, MARGE, base + 96, cu['nota'], cos(28), W - 2 * MARGE, NIT[2], 40)
    return F.desa(im, out, 'post4_sabies_que.jpg')


# ---------------------------------------------------------------- carrusel: el mateix lloc, cada foto més neu
def carrusel_hiverns(D, out, k=0):
    regio, dies = F.tria_hiverns(k)
    pcts, errors, y0 = F.landsat(regio), [], 460
    for i, dia in enumerate(dies):
        im, d = lamina(NIT, foto_landsat(dia, regio, HP - y0), HP, y0)
        signa(d, NIT)
        titol(d, MARGE, 106, ['Mateix lloc, cada foto més neu'], 76, NEU, pes=700)
        d.text((MARGE - 4, 186), dia[:4], font=T(184), fill=NEU)
        d.text((W - MARGE, 186), '%d %%' % pcts[dia], font=T(184), fill=NEU, anchor='ra')
        d.text((MARGE, 382), I.dllarga(dia, False), font=cos(34), fill=NIT[2])
        d.text((W - MARGE, 382), 'del terreny amb neu', font=cos(34), fill=NIT[2], anchor='ra')
        errors += F.desa(im, out, 'carrusel_%d.jpg' % (i + 1))
    y0 = 1130
    im, d = lamina(NIT, foto_landsat(dies[-1], regio, HP - y0), HP, y0, 110)
    signa(d, NIT)
    ordre, mx = sorted(pcts), max(pcts.values())
    titol(d, MARGE, 122, ['%d hiverns, %d fotos' % (len(ordre), len(ordre))], 120, NEU)
    pas, base, alt = (W - 2 * MARGE) / len(ordre), 850, 480
    fa = T(min(34, int(pas * .92)), 700)             # dues xifres per any: els veïns no es toquen
    for i, x in enumerate(ordre):
        a, x0 = alt * pcts[x] / mx, MARGE + i * pas
        d.rectangle((x0, base - a, x0 + pas - 7, base), fill=NEU if x in dies else (74, 112, 176))
        if x in dies:
            d.text((x0 + (pas - 7) / 2, base - a - 8), '%d' % pcts[x], font=T(min(38, int(pas * 1.05))), fill=NEU, anchor='ms')
            d.text((x0 + (pas - 7) / 2, base + 12), x[2:4], font=fa, fill=NEU, anchor='ma')
    I.paragraf(d, MARGE, 920, 'Percentatge del terreny amb neu %s en un sol dia de cada hivern, entre el gener i el març. No és la mitjana de '
               "l'hivern ni marca cap tendència. Fotos Landsat (USGS/NASA)." % F.REGIONS[regio][3], cos(30), W - 2 * MARGE, NIT[2], 42)
    return errors + F.desa(im, out, 'carrusel_6.jpg')


# ---------------------------------------------------------------- carrusel: quatre cims des de l'espai
def foto_cim(cid, h, escala=1.0, cy=.5):
    """La foto del cim, amb el cim al centre de l'ample i a la fracció cy de l'alçada. Retorna (imatge, y del cim)."""
    im, pf = obre_cim(cid), I.J('dades/cims_foto.json')[cid]
    w, a = round(W / escala), round(h / escala)
    x = min(max(0, round(pf['x'] * im.width - w / 2)), im.width - w)
    y = min(max(0, round(pf['y'] * im.height - a * cy)), im.height - a)
    t = im.crop((x, y, x + w, y + a)).resize((W, h), Image.LANCZOS)
    return t, ((pf['x'] * im.width - x) * escala, (pf['y'] * im.height - y) * escala)


def obre_cim(cid):
    """Foto amb el to suau, feta de les bandes originals (instagram_cims.py); si no es pot, la que ja té el web."""
    p = instagram_cims.foto(cid)
    if p:
        return Image.open(p).convert('RGB')
    return F.aclareix(Image.open(os.path.join(I.ARREL, 'dades/cims_foto/%s.webp' % cid)).convert('RGB'))


def carrusel_cims(D, out, cims):
    y0, errors = 400, []
    f, _ = foto_cim(cims[-1], HP - 520, 1.0)
    im, d = lamina(ALBA, f, HP, 520)
    signa(d, ALBA)
    titol(d, MARGE, 116, ["Quatre cims catalans", "des de l'espai.", 'Quants en saps?'], 128, TINTA, salt=.94)
    errors += F.desa(im, out, 'carrusel_1.jpg')
    for i, cid in enumerate(cims):
        c = D.llocs['cims'][cid]
        f, (px, py) = foto_cim(cid, HP - y0, 1.0, .56)
        im, d = lamina(ALBA, f, HP, y0)
        signa(d, ALBA, 44)
        d.text((MARGE - 4, 62), str(i + 1), font=T(310), fill=TINTA)
        d.text((300, 126), 'Fa %s m' % I.num(c['alt']), font=T(112), fill=TINTA)
        z = F.on_es(cid, c)
        titol(d, 304, 246, ['i és ' + z], 62, ALBA[2], ample=W - MARGE - 304, pes=650)
        anella(d, px, y0 + py)
        errors += F.desa(im, out, 'carrusel_%d.jpg' % (i + 2))
    f, _ = foto_cim(cims[0], HP - 1010, 1.0)
    im, d = lamina(ALBA, f, HP, 1010, 130)
    signa(d, ALBA)
    d.text((MARGE, 112), 'Solució', font=T(136), fill=TINTA)
    mida = 100
    while max(d.textlength(D.llocs['cims'][x]['nom'], font=T(mida)) for x in cims) > 560:
        mida -= 2
    for i, cid in enumerate(cims):
        c, y = D.llocs['cims'][cid], 296 + i * 142
        d.text((MARGE, y + 80), str(i + 1), font=T(100), fill=ALBA[2], anchor='ls')
        d.text((170, y + 80), c['nom'], font=T(mida), fill=TINTA, anchor='ls')
        d.text((W - MARGE, y + 80), '%s m' % I.num(c['alt']), font=T(72, 650), fill=ALBA[2], anchor='rs')
    dates = 'Imatges Copernicus Sentinel-2, ' + I.llista_dates(I.J('dades/cims_foto.json')[c]['data'] for c in cims)
    mida = 28
    while d.textlength(dates, font=cos(mida)) > W - 2 * MARGE and mida > 22:
        mida -= 1
    d.text((MARGE, 900), "Envia-ho a qui diu que se'ls sap tots.", font=cos(34, 'SemiBold'), fill=TINTA)
    d.text((MARGE, 952), dates, font=cos(mida), fill=ALBA[2])
    return errors + F.desa(im, out, 'carrusel_6.jpg')


# ---------------------------------------------------------------- reels
BAIXA = 60                      # el text dels reels, 60 px més avall: al perfil la portada surt retallada a 3:4 (y = 240-1680)
Y0, ALT = 610 + BAIXA, 170      # la carena dels reels: tot el text queda a sobre


class Capes:
    """Cel amb text, dibuixat un sol cop per a cada estat i revisat; després només s'enganxa sobre la foto."""

    def __init__(self, v, cel):
        self.v, self.cel, self.fet = v, cel, {}
        self.cel_m = mascara(W, H, Y0, ALT).point(lambda q: 255 - q).crop((0, 0, W, Y0 + ALT + 6))

    def __call__(self, clau, pinta):
        if clau not in self.fet:
            t = Image.new('RGB', (W, Y0 + ALT + 6), self.cel[0])
            d = ImageDraw.Draw(t)
            signa(d, self.cel, 186)
            pinta(d)
            self.v.errors += R.maquetacio(t)
            self.v.textos.update(R.textos(t))
            R.oblida(t)
            im = self.fet[clau] = Image.new('RGB', t.size, self.cel[0])
            im.paste(t, (0, BAIXA))
        return self.fet[clau]

    def posa(self, im, capa):
        im.paste(capa, (0, 0), self.cel_m)
        return im


FONT = 'Fotos Landsat (USGS/NASA)'
FONT_PCT = 'Terreny amb neu aquell dia. Landsat (USGS/NASA)'


def cami_cortina(t):
    """Com el d'instagram_foto, però comença amb la cortina al mig: el contrast es veu al primer fotograma."""
    punts = [(0, .5), (.5, .5), (2.2, .04), (3.0, .04), (4.8, .96), (5.4, .96), (6.8, .5), (99, .5)]
    for (t0, a), (t1, b) in zip(punts, punts[1:]):
        if t < t1:
            return a + (b - a) * V.ease((t - t0) / (t1 - t0))
    return .5


def reel_cortina(D, cami, regio, a, b):
    pcts, h = F.landsat(regio), H - Y0
    A, B = (Image.new('RGB', (W, H)) for _ in 'ab')
    A.paste(foto_landsat(a, regio, h), (0, Y0))
    B.paste(foto_landsat(b, regio, h), (0, Y0))
    v = V.Video(cami, Image.new('RGB', (W, H)), I.NOMS[0])
    C = Capes(v, NIT)
    apagat = (125, 156, 206)

    def pinta(la, lb, xifra):
        def f(d):
            titol(d, MARGE, 240, ['Mateix lloc, ' + F.anys_despres(a, b).lower().rstrip('.')], 84, NEU, pes=700)
            for x, an, dia, on in ((MARGE - 4, 'la', a, la), (W - MARGE, 'ra', b, lb)):
                d.text((x, 320), dia[:4], font=T(172), fill=NEU if on else apagat, anchor=an)
                s = '%d %% amb neu' % pcts[dia] if xifra else I.dllarga(dia, False)
                d.text((x + (4 if an == 'la' else 0), 492), s, font=T(56, 700), fill=NEU if on else apagat, anchor=an)
            d.text((MARGE, 558), FONT_PCT if xifra else FONT, font=T(40, 600), fill=NIT[2])
        return f
    for n in range(round(9.5 * FPS)):
        t = n / FPS
        x = round(W * cami_cortina(t))
        im = B.copy()
        im.paste(A.crop((0, 0, x, H)), (0, 0))
        ImageDraw.Draw(im).rectangle((x - 4, Y0, x + 4, H), fill=NEU)
        clau = (x > W * .3, x < W * .7, t >= 6.4)
        C.posa(im, C(clau, pinta(*clau)))
        d = ImageDraw.Draw(im)
        cy = 1180
        d.ellipse((x - 46, cy - 46, x + 46, cy + 46), fill=NEU)
        for s in (1, -1):
            d.polygon([(x + s * px, cy + py) for px, py in ((-28, 0), (-9, -17), (-9, 17))], fill=TINTA)
        v.fotograma(im)
    return v.tanca()


def obertura(D, z, inici, minim=13):
    """Escala del primer fotograma: tan oberta com es pugui sense que la carena tapi el cim ni es vegi la part del mapa on
    s'acaba la passada del satèl·lit, que surt negra (es mira en blocs de 20 px, perquè una ombra solta no compti)."""
    sense = copy.copy(z)
    sense.mapa = D.rgb().convert('L').point(lambda v: 255 if v < 2 else 0)

    def be(esc):
        im, (_, sy) = sense.fotograma(esc, .58)
        return sy - 80 >= Y0 + ALT and im.crop((0, Y0, W, H)).reduce(20).getextrema()[1] <= 40
    while inici > minim and not be(inici):
        inici *= .94
    return inici


def reel_cim(D, cami, cid):
    ganxo = F.GANXO.get(cid) or ['Quin cim és?']
    c, data = D.llocs['cims'][cid], I.J('dades/cims_foto.json')[cid]['data']
    z = F.Zoom(D, cid, obre_cim(cid), 170)          # de prop, el mapa amb el to de la foto del cim i la vora ben fosa; de lluny, amb el natural
    z.mapa = instagram_cims.menys_blau(z.mapa)
    lluny = copy.copy(z)
    lluny.mapa = instagram_cims.menys_blau(to_mapa(D.rgb()))
    v = V.Video(cami, Image.new('RGB', (W, H)), I.NOMS[0])
    C = Capes(v, ALBA)
    fi, fin_zoom, resposta = 12.0, 8.0, 9.0
    pistes = [(0, None), (2.6, 'És %s.' % F.on_es(cid, c)), (5.4, 'Fa %s m.' % I.num(c['alt']))]

    def pinta(fet, pista, compte):
        def f(d):
            if fet:
                titol(d, MARGE, 240, [c['nom']], 168, TINTA)
                d.text((MARGE, 410), '%s m' % I.num(c['alt']), font=T(112, 700), fill=TINTA)
                d.text((W - MARGE, 446), "L'has encertat?", font=T(60, 700), fill=TINTA, anchor='ra')
                d.text((MARGE, 544), 'Imatge Sentinel-2, %s' % I.dllarga(data), font=T(42, 600), fill=ALBA[2])
                return
            titol(d, MARGE, 236, ganxo, 150, TINTA, ample=740)
            if pista:
                titol(d, MARGE, 512, [pista], 66, ALBA[2], pes=700)
            if compte:
                d.text((W - MARGE, 200), str(compte), font=T(300), fill=TINTA, anchor='ra')
        return f
    fin = 8.6                                       # m per píxel al final: la foto de 10 m gairebé no s'amplia
    inici = z.inici * (fin / z.inici) ** .21        # prou a prop perquè el cim i l'anella es vegin sencers des del primer fotograma
    inici = obertura(D, z, inici)
    for n in range(round(fi * FPS)):
        t = n / FPS
        e = V.ease(t / fin_zoom) * .97 + .03 * t / fi
        esc = inici * (fin / inici) ** e
        im, (sx, sy) = z.fotograma(esc, .58)
        if esc > 16:
            k = min(1, (esc - 16) / 22)
            im = Image.blend(im, lluny.fotograma(esc, .58)[0], k)
        q = math.ceil(resposta - t)
        clau = (t >= resposta, [p for s, p in pistes if t >= s][-1], max(q, 0))
        anella(ImageDraw.Draw(im), sx, sy, 60 + 5 * math.sin(t * 5))
        v.fotograma(C.posa(im, C(clau, pinta(*clau))))
    return v.tanca()


# ----------------------------------------------------------------
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default=os.path.join(I.ARREL, 'xarxes', 'ig_carena'))
    ap.add_argument('--dia', default=I.J('dades/avui.json')['data'])
    ap.add_argument('--xema')
    ap.add_argument('--nomes', nargs='*')
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    D = I.Dades(a.dia, a.xema)
    I.AVUI_IMG[0], I.NOMS[0] = D.img == a.dia, I.noms_propis(D)
    cu = next((c for c in I.curiositats(D) if c['id'] == 'nadal-Aran'), I.curiositats(D)[0])
    cami = lambda n: os.path.join(a.out, n)  # noqa: E731
    peces = {
        'neu': lambda: post_neu(D, a.out),
        'sabies': lambda: post_sabies(D, cu, a.out),
        'hiverns': lambda: carrusel_hiverns(D, a.out, 0),
        'cims': lambda: carrusel_cims(D, a.out, ('vulturo', 'bastiments', 'bassiero', 'molieres')),
        'reel_cortina': lambda: reel_cortina(D, cami('reel_cortina.mp4'), 'centre', '1989-01-31', '1994-01-29'),
        'reel_cim': lambda: reel_cim(D, cami('reel_cim.mp4'), 'pica-estats'),
    }
    if D.xema:
        peces['gruix'] = lambda: post_gruix(D, a.out)
    ko = 0
    for n in a.nomes or peces:
        e = peces[n]()
        ko += bool(e)
        print(n, 'ERRORS: %s' % e if e else 'correcte')
    sys.exit(1 if ko else 0)


if __name__ == '__main__':
    main()
