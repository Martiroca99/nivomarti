"""Reels i carrusels d'Instagram a pantalla completa, amb fotos de satèl·lit en color real.

  python xarxes/instagram_foto.py [--out carpeta] [--nomes hiverns|cortina|cim|carrusel_cims|carrusel_hiverns] [--cim pedraforca]

  · hiverns           totes les fotos Landsat (1985-2021) en deu segons, i quines tenen més neu.
  · cortina           dues fotos Landsat del mateix lloc, amb la cortina d'abans i ara.
  · cim               zoom des de tot el Pirineu fins a un cim, amb pistes i resposta (un episodi per cim de dades/cims_foto/).
  · carrusel_cims     quatre cims vistos des de dalt i la solució al final.
  · carrusel_hiverns  el mateix enquadrament a cada pantalla, de menys a més neu.
No fa servir Earth Engine. Les xifres surten d'img/landsat/fotos.json i de dades/llocs.json. Els textos passen la mateixa
revisió que la resta de peces (instagram_revisio.py). Al vídeo, tot el text queda entre y=180 i y=1500.
Les fotos Landsat són de dies concrets: cap text no en pot treure una tendència.
"""
import argparse
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import instagram as I  # noqa: E402
import instagram_reels as V  # noqa: E402
import instagram_revisio as R  # noqa: E402

W, H, FPS = V.W, V.H, V.FPS
GROC, BLANC, SUAU = (255, 214, 90), (255, 255, 255), (222, 232, 246)
LANDSAT = os.path.join(I.ARREL, 'img', 'landsat')
CAIXA = (700, 180, 1347, 1330)      # enquadrament vertical de les fotos Landsat: Pallars, Aran oriental i Andorra
R_TERRA = 6378137.0


# ---------------------------------------------------------------- peces comunes
def landsat():
    return {f['data']: f['pct'] for f in I.J('img/landsat/fotos.json')['fotos']}


def foto_landsat(data, w=W, h=H, caixa=CAIXA):
    im = Image.open(os.path.join(LANDSAT, data + '.webp')).convert('RGB')
    return I.cover(im.crop(caixa), w, h).filter(ImageFilter.UnsharpMask(2, 60, 2))


def degradat(w, h, dalt, baix, forca=200):
    """Màscara L: fosca a dalt (fins a «dalt») i a baix (des de «baix»), perquè el text es llegeixi sobre la neu."""
    g = Image.new('L', (1, h))
    for y in range(h):
        t = max(1 - y / dalt if dalt else 0, (y - baix) / (h - baix) * 1.6 if baix < h else 0, 0)
        t = min(1, t)
        g.putpixel((0, y), int(forca * t ** .9))
    return g.resize((w, h))


def fosc(im, mascara):
    im = im.copy()
    im.paste((5, 12, 26), (0, 0, *im.size), mascara)
    return im


def titular(d, y, linies, mida=112, x=70, ample=940, colors=(BLANC, GROC)):
    f = I.F('InterDisplay-ExtraBold', mida)
    while max(d.textlength(t, font=f) for t in linies) > ample:
        mida -= 4
        f = I.F('InterDisplay-ExtraBold', mida)
    for i, t in enumerate(linies):
        d.text((x, y), t, font=f, fill=colors[min(i, len(colors) - 1)])
        y += round(mida * 1.06)
    return y


def lletra(pes, mida):
    return I.F(pes, mida)


# ---------------------------------------------------------------- reel: 28 hiverns en deu segons
def reel_hiverns(D, cami):
    pcts = landsat()
    dies = sorted(pcts)
    millors = sorted(sorted(dies, key=lambda d: -pcts[d])[:3])
    msk = degradat(W, H, 620, 1040)
    fotos = [fosc(foto_landsat(d), msk) for d in dies]
    base = Image.new('RGB', (W, H))
    v = V.Video(cami, base, I.NOMS[0])
    pas = .375                                      # mitja pulsació de la música (80 ppm)
    fi = 0
    for i, (d, im) in enumerate(zip(dies, fotos)):
        dr = ImageDraw.Draw(im)
        I.signatura(dr, y=190)
        titular(dr, 236, ['Quina foto', 'té més neu?'], 128)
        dr.text((62, 1120), d[:4], font=lletra('InterDisplay-ExtraBold', 270), fill=BLANC)
        dr.text((76, 1420), I.dllarga(d, False), font=lletra('InterDisplay-SemiBold', 50), fill=SUAU)
        dr.text((930, 1420), '%d/%d' % (i + 1, len(dies)), font=lletra('InterDisplay-SemiBold', 50), fill=SUAU, anchor='ra')
        n = round((i + 1) * pas * FPS) - fi
        fi += n
        v.fotograma(im, n)
    # resposta: les tres fotos amb més neu, de costat
    marge = max(pcts.values()) - min(pcts[d] for d in millors)
    assert marge <= 1, "ja no hi ha empat: cal refer el text de la resposta"
    tires = []
    for d in millors:
        x0 = (CAIXA[0] + CAIXA[2]) // 2 - 215
        tires.append(foto_landsat(d, W // 3, H, (x0, CAIXA[1], x0 + 216, CAIXA[3])))
    for k in range(4):
        im = Image.new('RGB', (W, H), (5, 12, 26))
        for j, t in enumerate(tires[:k]):
            im.paste(t, (j * W // 3, 0))
        im = fosc(im, msk)
        dr = ImageDraw.Draw(im)
        for j in range(1, 3):
            dr.line((j * W // 3, 0, j * W // 3, H), fill=(5, 12, 26), width=6)
        I.signatura(dr, y=190)
        titular(dr, 236, ['Triple empat!' if k == 3 else 'Doncs…'], 128, colors=(GROC,))
        for j, d in enumerate(millors[:k]):
            cx = j * W // 3 + W // 6
            dr.text((cx, 1180), d[:4], font=lletra('InterDisplay-ExtraBold', 124), fill=BLANC, anchor='ma')
            dr.text((cx, 1312), '%d %%' % pcts[d], font=lletra('InterDisplay-Bold', 84), fill=GROC, anchor='ma')
            dr.text((cx, 1420), '%d %s' % (int(d[8:]), I.MES[int(d[5:7]) - 1]), font=lletra('InterDisplay-SemiBold', 42), fill=SUAU, anchor='ma')
        if k == 3:
            dr.text((76, 392), 'Terreny amb neu a cada foto', font=lletra('InterDisplay-SemiBold', 50), fill=BLANC)
        v.fotograma(im, round(.375 * FPS) if k < 3 else round(3.4 * FPS))
    return v.tanca()


# ---------------------------------------------------------------- reel: la cortina
def cami_cortina(t):
    """Posició de la cortina (0 = tot és la segona foto, 1 = tot és la primera) a cada segon."""
    punts = [(0, 1), (.7, 1), (3.0, .04), (4.0, .04), (5.8, .96), (6.4, .96), (8.0, .5), (99, .5)]
    for (t0, a), (t1, b) in zip(punts, punts[1:]):
        if t < t1:
            return a + (b - a) * V.ease((t - t0) / (t1 - t0))
    return .5


def reel_cortina(D, cami, a='1989-01-31', b='1994-01-29'):
    pcts = landsat()
    msk = degradat(W, H, 600, 1060)
    A, B = (fosc(foto_landsat(d), msk) for d in (a, b))
    v = V.Video(cami, Image.new('RGB', (W, H)), I.NOMS[0])

    def capa(d, dret):
        im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        dr = ImageDraw.Draw(im)
        x, an = (930, 'ra') if dret else (70, 'la')
        dr.text((x, 1160), d[:4], font=lletra('InterDisplay-ExtraBold', 150), fill=BLANC, anchor=an)
        dr.text((x, 1332), I.dllarga(d, False), font=lletra('InterDisplay-SemiBold', 46), fill=SUAU, anchor=an)
        return im
    ea, eb = capa(a, False), capa(b, True)
    tot = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    dr = ImageDraw.Draw(tot)
    I.signatura(dr, y=190)
    titular(dr, 236, ['Mateix lloc.', '%d anys després.' % (int(b[:4]) - int(a[:4]))], 116)
    fi = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    dr = ImageDraw.Draw(fi)
    for x, an, d in ((70, 'la', a), (930, 'ra', b)):
        dr.text((x, 1398), '%d %% nevat' % pcts[d], font=lletra('InterDisplay-Bold', 60), fill=GROC, anchor=an)
    for im in (ea, eb, tot, fi):
        v.errors += R.maquetacio(im)
        v.textos.update(R.textos(im))
        R.oblida(im)
    for im, e in ((A, ea), (B, eb)):
        im.paste(e, (0, 0), e)
    fletxa = [(-26, 0), (-8, -16), (-8, 16)]
    for n in range(round(10.5 * FPS)):
        t = n / FPS
        x = round(W * cami_cortina(t))
        im = B.copy()
        im.paste(A.crop((0, 0, x, H)), (0, 0))
        im.paste(tot, (0, 0), tot)
        if t >= 7.6:
            k = V.ease((t - 7.6) / .5)
            im.paste(fi, (0, 0), fi.getchannel('A').point(lambda q: int(q * k)))
        dr = ImageDraw.Draw(im)
        dr.line((x, 0, x, H), fill=BLANC, width=6)
        dr.ellipse((x - 44, 800 - 44, x + 44, 800 + 44), fill=BLANC)
        for s in (1, -1):
            dr.polygon([(x + s * px, 800 + py) for px, py in fletxa], fill=(10, 24, 50))
        v.fotograma(im)
    return v.tanca()


# ---------------------------------------------------------------- reel: zoom des de l'espai fins a un cim
def lut_igualada(origen, desti):
    """Taula per canal que porta les ombres i la neu d'«origen» a les de «desti» (mateix lloc, un altre processament).

    Recta entre els percentils 5 i 90: igualar l'histograma sencer deixa taques de colors falsos a la neu."""
    taula = []
    for c in range(3):
        (a0, a1), (b0, b1) = (np.percentile(np.asarray(im)[..., c], (5, 90)) for im in (origen, desti))
        taula += [int(min(255, max(0, b0 + (q - a0) * (b1 - b0) / max(1, a1 - a0)))) for q in range(256)]
    return taula


def aclareix(im):
    """Obre les ombres de les fotos de cim, molt contrastades, sense cremar la neu."""
    return im.point([round(255 * (i / 255) ** .62) for i in range(256)] * 3)


class Zoom:
    """Enquadra el Pirineu sencer (mapa_rgb, uns 48 m/px) i, a sobre, la foto del cim a 10 m amb la vora difuminada."""

    def __init__(self, D, cid):
        c = D.llocs['cims'][cid]
        self.mapa = Image.open(os.path.join(I.ARREL, 'dades/mapa_rgb.jpg')).convert('RGB')
        self.foto = aclareix(Image.open(os.path.join(I.ARREL, 'dades/cims_foto/%s.webp' % cid)).convert('RGB'))
        self.px, self.py = D.xy(c['lat'], c['lon'], *self.mapa.size)
        (_, oest), (_, est) = D.lim
        self.m_mapa = math.radians(est - oest) * R_TERRA * math.cos(math.radians(c['lat'])) / self.mapa.width
        pf = I.J('dades/cims_foto.json')[cid]
        self.fx, self.fy = pf['x'] * self.foto.width, pf['y'] * self.foto.height
        # les fotos de cim són en UTM 31N i el mapa en Mercator: el nord difereix de l'angle de convergència
        self.gir = math.radians(3 - c['lon']) * math.sin(math.radians(c['lat']))
        q = 10 / self.m_mapa
        caixa = (self.px - self.fx * q, self.py - self.fy * q, self.px + (self.foto.width - self.fx) * q, self.py + (self.foto.height - self.fy) * q)
        self.mapa = self.mapa.point(lut_igualada(self.mapa.crop([round(k) for k in caixa]), self.foto))
        m = Image.new('L', self.foto.size, 0)
        ImageDraw.Draw(m).rectangle((90, 90, m.width - 90, m.height - 90), fill=255)
        self.vora = m.filter(ImageFilter.GaussianBlur(40))
        self.inici = min(self.mapa.height / H, self.mapa.width / W) * self.m_mapa

    def fotograma(self, escala, cy=.46):
        """escala: metres per píxel del vídeo. Retorna (imatge, posició del cim)."""
        k = escala / self.m_mapa                    # píxels del mapa per píxel del vídeo
        x0 = min(max(0, self.px - W / 2 * k), self.mapa.width - W * k)
        y0 = min(max(0, self.py - H * cy * k), self.mapa.height - H * k)
        im = self.mapa.transform((W, H), Image.AFFINE, (k, 0, x0, 0, k, y0), Image.BICUBIC)
        sx, sy = (self.px - x0) / k, (self.py - y0) / k
        if escala < 16:
            q = escala / 10
            c, s = math.cos(self.gir) * q, math.sin(self.gir) * q
            af = (c, -s, self.fx - c * sx + s * sy, s, c, self.fy - s * sx - c * sy)
            f = self.foto.transform((W, H), Image.AFFINE, af, Image.BICUBIC)
            m = self.vora.transform((W, H), Image.AFFINE, af, Image.BILINEAR)
            a = min(1, (16 - escala) / 5.5)
            im.paste(f, (0, 0), m.point(lambda v: int(v * a)))
        return im, (sx, sy)


def nom_zona(z):
    return {'Aran - Franja Nord de la Pallaresa': "a l'Aran o al nord del Pallars", 'Ribagorçana - Vall Fosca': 'a la Ribagorçana o la Vall Fosca',
            'Pallaresa': 'a la Pallaresa', 'Perafita - Puigpedrós': 'entre Perafita i el Puigpedrós', 'Ter - Freser': 'al Ter-Freser',
            'Vessant Nord del Cadí - Moixeró': 'al Cadí-Moixeró', 'Prepirineu': 'al Prepirineu'}[z]


GANXO = {'pedraforca': ["L'has vist mil cops.", "I des de l'espai?"]}


def reel_cim(D, cami, cid='pedraforca'):
    c = D.llocs['cims'][cid]
    z = Zoom(D, cid)
    data = I.J('dades/cims_foto.json')[cid]['data']
    msk = degradat(W, H, 600, 1060)
    v = V.Video(cami, Image.new('RGB', (W, H)), I.NOMS[0])
    fi, fin_zoom, resposta = 13.5, 8.0, 9.0
    pistes = [(0, None), (2.6, 'Pista 1: és %s.' % nom_zona(c['zona'])), (5.4, 'Pista 2: fa %s m.' % I.num(c['alt']))]

    def text(t):
        im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        I.signatura(d, y=190)
        if t < resposta:
            titular(d, 236, GANXO.get(cid, ['Quin cim és?', 'Tens 9 segons.']), 112)
            p = [q for s, q in pistes if t >= s][-1]
            if p:
                f = lletra('InterDisplay-Bold', 54)
                L = I.parteix(d, p, f, 760)
                for i, ln in enumerate(L):
                    d.text((76, 1330 + i * 66), ln, font=f, fill=BLANC)
            q = math.ceil(resposta - t)
            if q <= 3:
                d.text((930, 1300), str(q), font=lletra('InterDisplay-ExtraBold', 190), fill=GROC, anchor='ra')
        else:
            titular(d, 236, [c['nom'], '%s m' % I.num(c['alt'])], 128)
            d.text((76, 1330), "L'has encertat?", font=lletra('InterDisplay-Bold', 64), fill=BLANC)
            d.text((76, 1420), 'Sentinel-2 · %s' % I.dllarga(data), font=lletra('InterDisplay-SemiBold', 42), fill=SUAU)
        return im
    capes = {}
    for n in range(round(fi * FPS)):
        t = n / FPS
        e = V.ease(t / fin_zoom) * .97 + .03 * t / fi
        im, (sx, sy) = z.fotograma(z.inici * (6.5 / z.inici) ** e)
        im = fosc(im, msk)
        clau = (t >= resposta, max((s for s, _ in pistes if t >= s)), min(4, math.ceil(resposta - t)) if t < resposta else 0)
        if clau not in capes:
            capes.clear()
            capes[clau] = text(t)
            v.errors += R.maquetacio(capes[clau])
            v.textos.update(R.textos(capes[clau]))
            R.oblida(capes[clau])
        d = ImageDraw.Draw(im)
        r = 64 + 6 * math.sin(t * 5)
        if t > 1.2 and sy < 1230:      # quan el cim encara és sota el text de les pistes, no es marca
            d.ellipse((sx - r, sy - r, sx + r, sy + r), outline=GROC, width=7)
        im.paste(capes[clau], (0, 0), capes[clau])
        v.fotograma(im)
    return v.tanca()


# ---------------------------------------------------------------- carrusels (1080 x 1350)
def desa(im, out, nom):
    errors = R.maquetacio(im)
    for t in R.textos(im):
        errors += R.revisa_text(t, I.AVUI_IMG[0], I.NOMS[0])
    im.convert('RGB').save(os.path.join(out, nom), quality=93, subsampling=0)
    R.oblida(im)
    return errors


def llisca(d, text='Llisca'):
    f = lletra('InterDisplay-Bold', 44)
    d.text((70, 1252), text, font=f, fill=BLANC)
    x, y = 70 + d.textlength(text, font=f) + 26, 1280
    d.line((x, y, x + 60, y), fill=GROC, width=7)
    d.line((x + 38, y - 20, x + 60, y, x + 38, y + 20), fill=GROC, width=7, joint='curve')


def foto_cim(cid, w, h):
    im = aclareix(Image.open(os.path.join(I.ARREL, 'dades/cims_foto/%s.webp' % cid)).convert('RGB'))
    y = max(0, round(im.height * .38 - h / 2))
    return I.cover(im.crop((0, y, im.width, min(im.height, y + round(im.width * h / w)))), w, h)


def carrusel_cims(D, out, cims=('pica-estats', 'puigmal', 'montardo', 'pedraforca')):
    errors, w, h = [], 1080, 1350
    msk = degradat(w, h, 620, 900)
    im = Image.new('RGB', (w, h))
    for i, c in enumerate(cims):
        im.paste(foto_cim(c, 540, 675), (i % 2 * 540, i // 2 * 675))
    im = fosc(im, degradat(w, h, 1000, 850, 235))
    d = ImageDraw.Draw(im)
    I.signatura(d)
    titular(d, 120, ['4 cims catalans', "des de l'espai.", 'Quants en saps?'], 124, colors=(BLANC, BLANC, GROC))
    llisca(d, 'Llisca i apunta')
    errors += desa(im, out, 'carrusel_cims_1.jpg')
    for i, cid in enumerate(cims):
        c = D.llocs['cims'][cid]
        im = fosc(foto_cim(cid, w, h), msk)
        d = ImageDraw.Draw(im)
        d.ellipse((540 - 52, 675 - 52, 540 + 52, 675 + 52), outline=GROC, width=8)
        d.text((66, 56), str(i + 1), font=lletra('InterDisplay-ExtraBold', 230), fill=GROC)
        d.text((76, 1180), 'Fa %s m' % I.num(c['alt']), font=lletra('InterDisplay-ExtraBold', 76), fill=BLANC)
        z = nom_zona(c['zona'])
        d.text((76, 1272), 'És %s' % z, font=lletra('InterDisplay-SemiBold', 42), fill=SUAU)
        errors += desa(im, out, 'carrusel_cims_%d.jpg' % (i + 2))
    im = Image.new('RGB', (w, h), (8, 20, 42))
    d = ImageDraw.Draw(im)
    I.signatura(d)
    titular(d, 116, ['Solució'], 120, colors=(GROC,))
    for i, cid in enumerate(cims):
        c, y = D.llocs['cims'][cid], 300 + i * 220
        q = foto_cim(cid, 190, 190)
        im.paste(q, (70, y), V.arrodonit((190, 190), 24))
        d.text((300, y + 26), '%d. %s' % (i + 1, c['nom']), font=lletra('InterDisplay-ExtraBold', 62), fill=BLANC)
        d.text((300, y + 110), '%s m' % I.num(c['alt']), font=lletra('InterDisplay-SemiBold', 48), fill=SUAU)
    dates = {I.J('dades/cims_foto.json')[c]['data'] for c in cims}
    d.text((70, 1210), 'Envia-ho a qui diu que se les sap totes.', font=lletra('InterDisplay-Bold', 46), fill=GROC)
    d.text((70, 1280), 'Copernicus Sentinel-2 · %s' % ', '.join(I.dcurta(x) for x in sorted(dates)), font=lletra('Inter-Medium', 32), fill=SUAU)
    return errors + desa(im, out, 'carrusel_cims_6.jpg')


def carrusel_hiverns(D, out, dies=('1989-01-31', '1998-02-09', '2003-01-14', '1994-01-29')):
    errors, w, h, pcts = [], 1080, 1350, landsat()
    caixa = (620, 180, 1500, 1280)
    for i, dia in enumerate(dies):
        im = fosc(foto_landsat(dia, w, h, caixa), degradat(w, h, 560 if i == 0 else 200, 860))
        d = ImageDraw.Draw(im)
        I.signatura(d)
        if i == 0:
            titular(d, 116, ['Mateix lloc.', 'Cada foto, més neu.'], 116)
        d.text((62, 940), dia[:4], font=lletra('InterDisplay-ExtraBold', 230), fill=BLANC)
        d.text((76, 1190), '%d %% del terreny amb neu' % pcts[dia], font=lletra('InterDisplay-Bold', 54), fill=GROC)
        d.text((76, 1266), I.dllarga(dia), font=lletra('InterDisplay-SemiBold', 40), fill=SUAU)
        errors += desa(im, out, 'carrusel_hiverns_%d.jpg' % (i + 1))
    im = Image.new('RGB', (w, h), (8, 20, 42))
    d = ImageDraw.Draw(im)
    I.signatura(d)
    titular(d, 116, ['28 hiverns,', '28 fotos'], 120)
    ordre, mx = sorted(pcts), max(pcts.values())
    pas = 940 / len(ordre)
    for i, x in enumerate(ordre):
        alt = 520 * pcts[x] / mx
        x0 = 70 + i * pas
        d.rounded_rectangle((x0, 1040 - alt, x0 + pas - 8, 1040), 8, fill=GROC if x in dies else (92, 128, 186))
        if x in dies:                   # l'any i el %, girats dins de la barra
            t = Image.new('L', (round(alt) - 20, 26), 0)
            ImageDraw.Draw(t).text((t.width, 13), '%s · %d %%' % (x[:4], pcts[x]), font=lletra('InterDisplay-Bold', 25), fill=255, anchor='rm')
            R.oblida(t)
            t = t.rotate(90, expand=True)
            im.paste((8, 20, 42), (round(x0 + (pas - 8 - 26) / 2), round(1040 - alt) + 12), t)
    d.text((70, 1056), ordre[0][:4], font=lletra('Inter-Medium', 32), fill=SUAU)
    d.text((1010, 1056), ordre[-1][:4], font=lletra('Inter-Medium', 32), fill=SUAU, anchor='ra')
    y = I.paragraf(d, 70, 1130, 'Cada barra és el terreny nevat en un sol dia, entre el gener i el març. No és la mitjana de l\'hivern ni '
                   'marca cap tendència.', lletra('Inter-Medium', 38), 940, BLANC, 50)
    d.text((70, y + 20), 'Fotos Landsat (USGS/NASA)', font=lletra('Inter-Medium', 30), fill=SUAU)
    return errors + desa(im, out, 'carrusel_hiverns_%d.jpg' % (len(dies) + 1))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default=os.path.join(I.ARREL, 'xarxes', 'ig'))
    ap.add_argument('--dia', default=I.J('dades/avui.json')['data'])
    ap.add_argument('--nomes')
    ap.add_argument('--cim', default='pedraforca')
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    D = I.Dades(a.dia)
    I.AVUI_IMG[0] = False
    I.NOMS[0] = I.noms_propis(D)
    peces = {'hiverns': (1, lambda: reel_hiverns(D, os.path.join(a.out, 'reel_28_hiverns.mp4'))),
             'cortina': (4, lambda: reel_cortina(D, os.path.join(a.out, 'reel_cortina_1989_1994.mp4'))),
             'cim': (6, lambda: reel_cim(D, os.path.join(a.out, 'reel_cim_%s.mp4' % a.cim), a.cim)),
             'carrusel_cims': (0, lambda: carrusel_cims(D, a.out)),
             'carrusel_hiverns': (0, lambda: carrusel_hiverns(D, a.out))}
    ko = 0
    for nom, (llavor, f) in peces.items():
        if a.nomes in (None, nom):
            V.LLAVOR[0] = llavor
            errors = list(dict.fromkeys(f()))
            print(nom, 'ERRORS:' if errors else 'correcte', *errors, sep='\n  ')
            ko += bool(errors)
    sys.exit(1 if ko else 0)


if __name__ == '__main__':
    main()
