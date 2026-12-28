"""Reels i carrusels d'Instagram a pantalla completa, amb fotos de satèl·lit en color real.

  python xarxes/instagram_foto.py --dia AAAA-MM-DD [--out carpeta]                     les tres peces d'aquell dia
  python xarxes/instagram_foto.py --nomes cim [--arg pedraforca] [--out carpeta]       una sola peça

  · hiverns           totes les fotos Landsat (1985-2021) en deu segons, i quines tenen més neu.
  · cortina           dues fotos Landsat del mateix lloc, amb la cortina d'abans i ara.
  · cim               zoom des de tot el Pirineu fins a un cim, amb pistes i resposta (un episodi per cim de dades/cims_foto/).
  · carrusel_cims     quatre cims vistos des de dalt i la solució al final.
  · carrusel_hiverns  el mateix enquadrament a cada pantalla, de menys a més neu.
  · carrusel_zones    les set zones amb les xifres de l'última imatge clara (dades/avui.json); surt quan n'arriba una de nova.
Tots els carrusels tenen MIDA_CARRUSEL imatges: és el nombre que espera el mòdul de Make. peces_del_dia() decideix què toca.
No fa servir Earth Engine. Les xifres surten d'img/landsat/fotos.json i de dades/llocs.json. Els textos passen la mateixa
revisió que la resta de peces (instagram_revisio.py). Al vídeo, tot el text queda entre y=180 i y=1500.
Les fotos Landsat són de dies concrets: cap text no en pot treure una tendència.
"""
import argparse
import csv
import datetime as dt
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import instagram as I  # noqa: E402
import instagram_reels as V  # noqa: E402
import instagram_revisio as R  # noqa: E402

W, H, FPS = V.W, V.H, V.FPS
GROC, BLANC, SUAU, FONS = (255, 214, 90), (255, 255, 255), (222, 232, 246), (8, 20, 42)
LANDSAT = os.path.join(I.ARREL, 'img', 'landsat')
MIDA_CARRUSEL = 6
INICI = dt.date(2026, 12, 23)       # primer dia de la sèrie: a partir d'aquí es compten els episodis
# Enquadraments verticals de les fotos Landsat: caixa en píxels, nom, zona de la xifra (None = tot l'àmbit) i com es diu
REGIONS = {
    'centre': ((700, 180, 1347, 1330), 'el Pirineu català', None, 'del Pirineu català'),
    'oest': ((120, 120, 767, 1270), "l'Aran i l'Alta Ribagorça", 'Ribagorçana - Vall Fosca', 'de la zona Ribagorçana-Vall Fosca'),
    'est': ((1450, 330, 2097, 1480), 'la Cerdanya i el Cadí', 'Vessant Nord del Cadí - Moixeró', 'del vessant nord del Cadí-Moixeró'),
}
CAIXA = REGIONS['centre'][0]
# Fotos amb núvols, boira o ratlles que, de prop, es poden confondre amb neu: no surten a les cortines ni als carrusels
NO_NETES = {'1992-02-09', '1993-01-26', '1997-02-06', '2000-01-22', '2007-02-02', '2015-02-08'}
R_TERRA = 6378137.0


# ---------------------------------------------------------------- peces comunes
def landsat(regio='centre'):
    """{dia: % nevat} de cada foto, de la zona de la regió."""
    tot, zona = {f['data']: f['pct'] for f in I.J('img/landsat/fotos.json')['fotos']}, REGIONS[regio][2]
    if zona is None:
        return tot
    with open(os.path.join(I.ARREL, 'qualitat', 'landsat', 'passades.csv'), encoding='utf-8') as f:
        z = {r['data']: round(float(r['pct_nevat'])) for r in csv.DictReader(f) if r['zona'] == zona and r['data'] in tot and r['pct_nevat']}
    return {d: z[d] for d in tot if d in z}


def dia_de_l_any(d):
    return dt.date(2001, *map(int, d.split('-')[1:])).timetuple().tm_yday


def parelles():
    """Episodis de la cortina: (regió, dia, dia) amb dates de l'any semblants i molta diferència de neu, alternant regions."""
    per_regio = []
    for reg in REGIONS:
        p, us, tria = landsat(reg), {}, []
        dies = [d for d in sorted(p) if d not in NO_NETES]
        possibles = [(abs(p[a] - p[b]), a, b) for n, a in enumerate(dies) for b in dies[n + 1:]
                     if abs(dia_de_l_any(a) - dia_de_l_any(b)) <= 10 and abs(p[a] - p[b]) >= 25]
        for _, a, b in sorted(possibles, reverse=True):
            if us.get(a, 0) < 3 and us.get(b, 0) < 3:       # cap foto surt més de tres cops per regió
                us[a], us[b] = us.get(a, 0) + 1, us.get(b, 0) + 1
                tria.append((reg, a, b))
        per_regio.append(tria)
    # cada regió comença la llista en un punt diferent: si no, els mateixos dos anys sortirien tres dies seguits
    per_regio = [t[n:] + t[:n] for t, n in zip(per_regio, (0, 5, 2))]
    return [t[i] for i in range(max(map(len, per_regio))) for t in per_regio if i < len(t)]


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
def hiverns_nets():
    """({dia: % nevat} de les fotos netes, els dies que guanyen: a un punt o menys del màxim, que és massa poc per triar)."""
    p = {d: v for d, v in landsat().items() if d not in NO_NETES}
    return p, sorted(d for d in p if p[d] >= max(p.values()) - 1)


def text_guanya(dies):
    return ('Empat: %s i %s' % (', '.join(d[:4] for d in dies[:-1]), dies[-1][:4])) if len(dies) > 1 else 'Guanya el %s' % dies[0][:4]


def reel_hiverns(D, cami):
    pcts, millors = hiverns_nets()
    dies, N = sorted(pcts), len(millors)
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
    # resposta: les fotos amb més neu, de costat
    tires = []
    for d in millors:
        w = 647 // N
        x0 = (CAIXA[0] + CAIXA[2] - w) // 2
        tires.append(foto_landsat(d, W // N, H, (x0, CAIXA[1], x0 + w, CAIXA[3])))
    for k in range(N + 1):
        im = Image.new('RGB', (W, H), (5, 12, 26))
        for j, t in enumerate(tires[:k]):
            im.paste(t, (j * W // N, 0))
        im = fosc(im, msk)
        dr = ImageDraw.Draw(im)
        for j in range(1, N):
            dr.line((j * W // N, 0, j * W // N, H), fill=(5, 12, 26), width=6)
        I.signatura(dr, y=190)
        titular(dr, 236, [text_guanya(millors) if k == N else 'Doncs…'], 128, colors=(GROC,))
        for j, d in enumerate(millors[:k]):
            cx = j * W // N + W // N // 2
            dr.text((cx, 1180), d[:4], font=lletra('InterDisplay-ExtraBold', 124), fill=BLANC, anchor='ma')
            dr.text((cx, 1312), '%d %%' % pcts[d], font=lletra('InterDisplay-Bold', 84), fill=GROC, anchor='ma')
            dr.text((cx, 1420), '%d %s' % (int(d[8:]), I.MES[int(d[5:7]) - 1]), font=lletra('InterDisplay-SemiBold', 42), fill=SUAU, anchor='ma')
        if k == N:
            dr.text((76, 392), 'Terreny amb neu a cada foto', font=lletra('InterDisplay-SemiBold', 50), fill=BLANC)
        v.fotograma(im, round(.375 * FPS) if k < N else round(3.4 * FPS))
    return v.tanca()


# ---------------------------------------------------------------- reel: la cortina
def cami_cortina(t):
    """Posició de la cortina (0 = tot és la segona foto, 1 = tot és la primera) a cada segon."""
    punts = [(0, 1), (.7, 1), (3.0, .04), (4.0, .04), (5.8, .96), (6.4, .96), (8.0, .5), (99, .5)]
    for (t0, a), (t1, b) in zip(punts, punts[1:]):
        if t < t1:
            return a + (b - a) * V.ease((t - t0) / (t1 - t0))
    return .5


def anys_despres(a, b):
    n = int(b[:4]) - int(a[:4])
    return 'Un any després.' if n == 1 else '%d anys després.' % n


def reel_cortina(D, cami, regio='centre', a='1989-01-31', b='1994-01-29'):
    pcts, caixa = landsat(regio), REGIONS[regio][0]
    msk = degradat(W, H, 600, 1060)
    A, B = (fosc(foto_landsat(d, caixa=caixa), msk) for d in (a, b))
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
    titular(dr, 236, ['Mateix lloc.', anys_despres(a, b)], 116)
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

    def __init__(self, D, cid, foto=None, marge=90):
        c = D.llocs['cims'][cid]
        self.mapa = Image.open(os.path.join(I.ARREL, 'dades/mapa_rgb.jpg')).convert('RGB')
        self.foto = foto or aclareix(Image.open(os.path.join(I.ARREL, 'dades/cims_foto/%s.webp' % cid)).convert('RGB'))
        self.px, self.py = D.xy(c['lat'], c['lon'], *self.mapa.size)
        (_, oest), (_, est) = D.lim
        self.m_mapa = math.radians(est - oest) * R_TERRA * math.cos(math.radians(c['lat'])) / self.mapa.width
        pf = I.J('dades/cims_foto.json')[cid]
        self.fx, self.fy = pf['x'] * self.foto.width, pf['y'] * self.foto.height
        # les fotos de cim són en UTM 31N i el mapa en Mercator: el nord difereix de l'angle de convergència
        self.gir = math.radians(3 - c['lon']) * math.sin(math.radians(c['lat']))
        q = 10 / self.m_mapa
        caixa = (self.px - self.fx * q, self.py - self.fy * q, self.px + (self.foto.width - self.fx) * q, self.py + (self.foto.height - self.fy) * q)
        caixa = (max(0, caixa[0]), max(0, caixa[1]), min(self.mapa.width, caixa[2]), min(self.mapa.height, caixa[3]))     # sense la part que surt del mapa
        self.mapa = self.mapa.point(lut_igualada(self.mapa.crop([round(k) for k in caixa]), self.foto))
        m = Image.new('L', self.foto.size, 0)
        ImageDraw.Draw(m).rectangle((marge, marge, m.width - marge, m.height - marge), fill=255)
        self.vora = m.filter(ImageFilter.GaussianBlur(marge * 4 // 9))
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


def on_es(cid, c):
    """On és el cim, per a les pistes i les respostes. El Vulturó és a la carena del Cadí, just al costat sud del límit entre
    zones: la seva zona és el Prepirineu, però la solució en diu «Vulturó (Cadí)» i la pista ha de portar al mateix lloc. El
    Puigpedrós dona nom a la seva zona, i dir-la seria dir la resposta."""
    return {'vulturo': 'a la serra del Cadí', 'puigpedros': 'a la Cerdanya, tocant a França'}.get(cid) or nom_zona(c['zona'])


def nom_zona(z):
    return {'Aran - Franja Nord de la Pallaresa': "a l'Aran o al nord del Pallars", 'Ribagorçana - Vall Fosca': 'a la Ribagorçana o a la Vall Fosca',
            'Pallaresa': 'a la Pallaresa', 'Perafita - Puigpedrós': 'entre Perafita i el Puigpedrós', 'Ter - Freser': 'al Ter-Freser',
            'Vessant Nord del Cadí - Moixeró': 'al Cadí-Moixeró', 'Prepirineu': 'al Prepirineu'}[z]


GANXO = {'pedraforca': ["L'has vist mil cops.", "I des de l'espai?"]}
GANXOS = [['Quin cim és?', 'Tens 9 segons.'], ['Reconeixes', 'aquest cim?'], ['Quin cim és?', 'Hi ha dues pistes.']]


def ordre_cims(D):
    """Els cims amb foto, primer els més coneguts i després la resta."""
    fotos = I.J('dades/cims_foto.json')
    hi_ha = [c for c in sorted(D.llocs['cims']) if c in fotos and os.path.exists(os.path.join(I.ARREL, 'dades/cims_foto/%s.webp' % c))]
    primers = [c for c in ('pedraforca', 'pica-estats', 'puigmal', 'montardo', 'bastiments', 'besiberri', 'tossa-alp', 'taga') if c in hi_ha]
    return primers + [c for c in hi_ha if c not in primers]


def reel_cim(D, cami, cid='pedraforca'):
    ganxo = GANXO.get(cid) or GANXOS[ordre_cims(D).index(cid) % len(GANXOS)]
    c = D.llocs['cims'][cid]
    z = Zoom(D, cid)
    data = I.J('dades/cims_foto.json')[cid]['data']
    msk = degradat(W, H, 600, 1060)
    v = V.Video(cami, Image.new('RGB', (W, H)), I.NOMS[0])
    fi, fin_zoom, resposta = 13.5, 8.0, 9.0
    pistes = [(0, None), (2.6, 'Pista 1: és %s.' % on_es(cid, c)), (5.4, 'Pista 2: fa %s m.' % I.num(c['alt']))]

    def text(t):
        im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        I.signatura(d, y=190)
        if t < resposta:
            titular(d, 236, ganxo, 112)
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
    errors += desa(im, out, 'carrusel_1.jpg')
    for i, cid in enumerate(cims):
        c = D.llocs['cims'][cid]
        im = fosc(foto_cim(cid, w, h), msk)
        d = ImageDraw.Draw(im)
        d.ellipse((540 - 52, 675 - 52, 540 + 52, 675 + 52), outline=GROC, width=8)
        d.text((66, 56), str(i + 1), font=lletra('InterDisplay-ExtraBold', 230), fill=GROC)
        d.text((76, 1180), 'Fa %s m' % I.num(c['alt']), font=lletra('InterDisplay-ExtraBold', 76), fill=BLANC)
        z = on_es(cid, c)
        d.text((76, 1272), 'És %s' % z, font=lletra('InterDisplay-SemiBold', 42), fill=SUAU)
        errors += desa(im, out, 'carrusel_%d.jpg' % (i + 2))
    im = Image.new('RGB', (w, h), FONS)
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
    d.text((70, 1210), 'Envia-ho a qui diu que se\'ls sap tots.', font=lletra('InterDisplay-Bold', 46), fill=GROC)
    d.text((70, 1280), 'Copernicus Sentinel-2 · %s' % ', '.join(I.dcurta(x) for x in sorted(dates)), font=lletra('Inter-Medium', 32), fill=SUAU)
    return errors + desa(im, out, 'carrusel_6.jpg')


def tria_hiverns(k):
    """(regió, cinc dies de menys a més neu) de l'episodi k."""
    regio = list(REGIONS)[k % len(REGIONS)]
    p = landsat(regio)
    dies = sorted((d for d in p if d not in NO_NETES), key=lambda d: (p[d], d))
    n, salt = len(dies), k // len(REGIONS) % 4
    tria = []
    for i in range(5):
        for d in dies[min(n - 1, i * (n - 1) // 4 + (salt if i < 4 else -(salt % 2))):]:
            if not tria or p[d] >= p[tria[-1]] + 4:
                tria.append(d)
                break
    return regio, tria


def carrusel_hiverns(D, out, k=0):
    regio, dies = tria_hiverns(k)
    assert len(dies) == MIDA_CARRUSEL - 1, 'falten fotos per al carrusel: %s' % dies
    errors, w, h, pcts = [], 1080, 1350, landsat(regio)
    x0, y0, x1, y1 = REGIONS[regio][0]
    caixa = (max(0, x0 - 110), y0, min(2501, x0 - 110 + 880), y0 + 1100)
    for i, dia in enumerate(dies):
        im = fosc(foto_landsat(dia, w, h, caixa), degradat(w, h, 560 if i == 0 else 200, 860))
        d = ImageDraw.Draw(im)
        I.signatura(d)
        if i == 0:
            titular(d, 116, ['Mateix lloc.', 'Cada foto, més neu.'], 116)
        d.text((62, 940), dia[:4], font=lletra('InterDisplay-ExtraBold', 230), fill=BLANC)
        d.text((76, 1190), '%d %% del terreny amb neu' % pcts[dia], font=lletra('InterDisplay-Bold', 54), fill=GROC)
        d.text((76, 1266), I.dllarga(dia), font=lletra('InterDisplay-SemiBold', 40), fill=SUAU)
        errors += desa(im, out, 'carrusel_%d.jpg' % (i + 1))
    im = Image.new('RGB', (w, h), FONS)
    d = ImageDraw.Draw(im)
    I.signatura(d)
    ordre, mx = sorted(pcts), max(pcts.values())
    titular(d, 116, ['%d hiverns,' % len(ordre), '%d fotos' % len(ordre)], 120)
    pas = 940 / len(ordre)
    for i, x in enumerate(ordre):
        alt = max(8, 520 * pcts[x] / mx)
        x0 = 70 + i * pas
        d.rounded_rectangle((x0, 1040 - alt, x0 + pas - 8, 1040), min(8, alt / 2), fill=GROC if x in dies else (92, 128, 186))
        if x in dies:                   # l'any i el %, girats: dins de la barra o, si és massa curta, a sobre
            etiqueta, f = '%s · %d %%' % (x[:4], pcts[x]), lletra('InterDisplay-Bold', 25)
            t = Image.new('L', (170, 26), 0)
            dins = alt > 190
            ImageDraw.Draw(t).text((170 if dins else 0, 13), etiqueta, font=f, fill=255, anchor='rm' if dins else 'lm')
            R.oblida(t)
            t = t.rotate(90, expand=True)
            im.paste(FONS if dins else GROC, (round(x0 + (pas - 8 - 26) / 2), round(1040 - alt) + (12 if dins else -182)), t)
    d.text((70, 1056), ordre[0][:4], font=lletra('Inter-Medium', 32), fill=SUAU)
    d.text((1010, 1056), ordre[-1][:4], font=lletra('Inter-Medium', 32), fill=SUAU, anchor='ra')
    y = I.paragraf(d, 70, 1112, "Cada barra és el terreny nevat %s en un sol dia, entre el gener i el març. No és la mitjana de l'hivern ni "
                   'marca cap tendència.' % REGIONS[regio][3], lletra('Inter-Medium', 33), 940, BLANC, 43)
    d.text((70, y + 10), 'Fotos Landsat (USGS/NASA)', font=lletra('Inter-Medium', 28), fill=SUAU)
    return errors + desa(im, out, 'carrusel_%d.jpg' % MIDA_CARRUSEL)


def pct_text(v):
    return ('%.0f' % v if v >= 10 else ('%.1f' % v).replace('.', ',')) + ' %'


def zones_ordenades(D):
    return sorted((z for z in D.z if z != I.TOT and D.z[z].get('pct_nevat') is not None), key=lambda z: -D.z[z]['pct_nevat'])


def carrusel_zones(D, out, k=0):
    """Portada amb el total, dues zones per pantalla (de més a menys nevada) i el rànquing sencer."""
    errors, w, h, Z = [], 1080, 1350, zones_ordenades(D)
    D._rgb = ImageOps.autocontrast(D.rgb(), cutoff=(4, 3))       # treu el vel blau de la imatge
    im = D.rgb()
    im = fosc(I.cover(im.crop((300, 0, 1676, im.height)), w, h), degradat(w, h, 720, 800, 235))
    d = ImageDraw.Draw(im)
    I.signatura(d)
    titular(d, 116, ['Quanta neu hi ha', 'a la teva zona?'], 124)
    d.text((70, 1010), '%s km²' % I.num(D.z[I.TOT]['km2']), font=lletra('InterDisplay-ExtraBold', 150), fill=BLANC)
    d.text((76, 1176), 'nevats a tot el Pirineu català', font=lletra('InterDisplay-SemiBold', 44), fill=SUAU)
    llisca(d, 'Busca la teva')
    errors += desa(im, out, 'carrusel_1.jpg')
    meitats = [Z[i:i + 2] for i in range(0, len(Z), 2)]
    for n, grup in enumerate(meitats):
        im = Image.new('RGB', (w, h), FONS)
        alt = h // len(grup)
        for j, z in enumerate(grup):
            c, _ = D.retall(*centre_zona(D, z), 1080, alt, D.anells(z))
            c = fosc(c, degradat(w, alt, 10, alt * .42, 235))
            im.paste(c, (0, j * alt))
        d = ImageDraw.Draw(im)
        for j, z in enumerate(grup):
            y = (j + 1) * alt - 230
            d.text((70, y), I.CURT[z], font=lletra('InterDisplay-ExtraBold', 76), fill=BLANC)
            d.text((74, y + 104), '%s del terreny amb neu' % pct_text(D.z[z]['pct_nevat']), font=lletra('InterDisplay-Bold', 50), fill=GROC)
            d.text((1010, y + 110), '%s km²' % I.num(D.z[z]['km2']), font=lletra('InterDisplay-SemiBold', 44), fill=SUAU, anchor='ra')
        errors += desa(im, out, 'carrusel_%d.jpg' % (n + 2))
    im = Image.new('RGB', (w, h), FONS)
    d = ImageDraw.Draw(im)
    I.signatura(d)
    titular(d, 116, ['De més a menys', 'nevada'], 112)
    mx = max(D.z[z]['pct_nevat'] for z in Z)
    for i, z in enumerate(Z):
        y, v = 400 + i * 108, D.z[z]['pct_nevat']
        d.text((70, y), I.CURT[z], font=lletra('InterDisplay-Bold', 42), fill=BLANC)
        d.text((1010, y), pct_text(v), font=lletra('InterDisplay-Bold', 42), fill=GROC, anchor='ra')
        d.rounded_rectangle((70, y + 60, 1010, y + 74), 7, fill=(30, 50, 88))
        d.rounded_rectangle((70, y + 60, 70 + max(14, 940 * v / max(mx, 1)), y + 74), 7, fill=GROC)
    I.paragraf(d, 70, 1180, 'Part del terreny de cada zona que es veu nevat a la imatge Sentinel-2 del %s.' % I.dllarga(D.img),
               lletra('Inter-Medium', 34), 940, SUAU, 46)
    return errors + desa(im, out, 'carrusel_%d.jpg' % MIDA_CARRUSEL)


def centre_zona(D, z):
    p = [q for an in D.anells(z) for q in an]
    return (min(q[1] for q in p) + max(q[1] for q in p)) / 2, (min(q[0] for q in p) + max(q[0] for q in p)) / 2


# ---------------------------------------------------------------- peus
def dia_(d):
    return I.dllarga(d)


def text_hiverns():
    p, dies = hiverns_nets()
    menys = min(p, key=p.get)
    return ("Quina foto té més neu? Para el vídeo quan creguis que l'has trobada. 👇\n\n"
            'Són %d fotos de satèl·lit del mateix tros de Pirineu, del 1985 al 2021. Una per hivern, menys els hiverns en què no hi ha cap foto prou '
            'neta.\n\nI la resposta: %s.\n%s\n\n'
            "%sA l'altre extrem hi ha el %s, amb un %d %%.\n\n"
            'Compte: cada foto és un sol dia, no tot l\'hivern, i per això no serveix per dir si ara neva més o menys que abans. El percentatge és '
            "de les set zones que seguim, i el vídeo n'ensenya un tros.\n\nQuin d'aquests hiverns recordes tu?\n\n📷 Landsat (USGS/NASA)"
            % (len(p), text_guanya(dies)[0].lower() + text_guanya(dies)[1:], '\n'.join('· %s: %d %%' % (dia_(d), p[d]) for d in dies),
               'Un punt de diferència és massa poc per triar un guanyador. ' if len(dies) > 1 else '', dia_(menys), p[menys]))


def text_cortina(k, regio, a, b):
    p, n = landsat(regio), int(b[:4]) - int(a[:4])
    ganxo = ["El mateix lloc, gairebé les mateixes dates. I no sembla la mateixa serralada.",
             'Mateixa muntanya, mateixa època. Què ha canviat?',
             'Dues fotos des de l\'espai i %s entremig.' % ('un any' if n == 1 else '%d anys' % n)][k % 3]
    fi = ["Envia-ho a algú que ja pujava a la neu el %s." % a[:4], 'Quin dels dos hiverns recordes?', 'Quins dos anys vols que comparem?'][k // 3 % 3]
    return ('%s\n\nAixò és %s, vist des del satèl·lit.\n\n%s: %d %% del terreny amb neu.\n%s: %d %%.\n\n'
            "No és cap tendència: són dos dies concrets de dos hiverns diferents, i ensenyen com pot canviar el Pirineu d'un any a l'altre. "
            'El percentatge és %s.\n\n%s\n\n📷 Landsat (USGS/NASA)'
            % (ganxo, REGIONS[regio][1], dia_(a).capitalize(), p[a], dia_(b).capitalize(), p[b], REGIONS[regio][3], fi))


def text_cim(D, k, cid):
    c, data = D.llocs['cims'][cid], I.J('dades/cims_foto.json')[cid]['data']
    ganxo = ["L'has vist mil cops. Però segur que no des d'aquí. 🛰️" if cid == 'pedraforca' else 'Quin cim és? Tens 9 segons i dues pistes. ⏱️',
             "Des de baix el reconeixeries. I des de l'espai? 🛰️", "Un cim, dues pistes i 9 segons. L'encertes? ⛰️"][0 if cid == 'pedraforca' else k % 3]
    fi = ["Quantes pistes t'han calgut? Digues-ho als comentaris: 0, 1 o 2.", "Hi has pujat? Explica'ns per on.",
          "Envia-ho a qui diu que se'ls sap tots."][k % 3]
    # la pista pot ser vaga («a l'Aran o al nord del Pallars»); la resposta, no
    zona = 'a la zona %s' % c['zona'].replace(' - ', '-') if ' o ' in nom_zona(c['zona']) else on_es(cid, c)
    return ('%s\n\n%s\n\nLa resposta: %s, de %s m, %s. La foto és del satèl·lit Sentinel-2, del %s, amb el nord a dalt. '
            "La neu que es veu blava és a l'ombra.\n\nQuin cim vols que busquem a la pròxima?\n\n📷 Copernicus Sentinel-2"
            % (ganxo, fi, c['nom'], I.num(c['alt']), zona, dia_(data)))


def text_carrusel_cims(D, cims):
    dates = sorted({I.J('dades/cims_foto.json')[c]['data'] for c in cims})
    quan = 'Totes les fotos són del %s' % dia_(dates[0]) if len(dates) == 1 else 'Les fotos són del %s al %s' % (dia_(dates[0]), dia_(dates[-1]))
    return ("4 cims, 4 fotos des de l'espai. Quants n'encertes sense mirar la solució? 👀\n\n"
            'Apunta les respostes i llisca fins al final. Si en fas quatre de quatre, digues-ho als comentaris.\n\n'
            "%s, amb el nord a dalt. La neu que es veu blava és a l'ombra.\n\nEnvia-ho a qui diu que se'ls sap tots.\n\n📷 Copernicus Sentinel-2" % quan)


def text_carrusel_hiverns(k):
    regio, dies = tria_hiverns(k)
    p = landsat(regio)
    return ('El mateix lloc, cinc hiverns. Cada cop que llisques, més neu. ❄️\n\nAixò és %s:\n%s\n\n'
            "Les fotos van de menys a més neu, no per ordre d'anys. A l'última imatge tens les %d fotos que hem mesurat, com a molt una per hivern.\n\n"
            "Cada foto és un sol dia, no la mitjana de l'hivern, i no marca cap tendència. El percentatge és %s.\n\n"
            'Quin any vols veure de prop?\n\n📷 Landsat (USGS/NASA)'
            % (REGIONS[regio][1], '\n'.join('· %s: %d %%' % (dia_(d), p[d]) for d in dies), len(p), REGIONS[regio][3]))


def text_carrusel_zones(D):
    Z = zones_ordenades(D)
    return ('Quanta neu hi ha a la teva zona? Llisca i busca-la. 👇\n\n%s\n\n'
            'El percentatge és la part del terreny de cada zona amb neu, i per això una zona petita pot quedar per davant d\'una de gran. En total, '
            '%s km² nevats a la imatge Sentinel-2 del %s.\n\n'
            'És superfície nevada, no gruix: no diu quants centímetres hi ha.\n\nDesa-ho per comparar-ho amb la pròxima imatge clara.\n\n'
            '📷 Copernicus Sentinel-2'
            % ('\n'.join('· %s: %s (%s km²)' % (I.CURT[z], pct_text(D.z[z]['pct_nevat']), I.num(D.z[z]['km2'])) for z in Z),
               I.num(D.z[I.TOT]['km2']), dia_(D.img)))


# ---------------------------------------------------------------- què toca cada dia
def quatre_cims(D, k):
    c = ordre_cims(D)
    pas = next(p for p in (5, 4, 2, 1) if math.gcd(p, len(c)) == 1)
    return tuple(c[(k * 4 + i) * pas % len(c)] for i in range(4))


def peces_del_dia(D):
    """[(clau, argument)]: el cim del migdia, el carrusel i el reel del vespre. Tot surt del dia, no es guarda cap estat."""
    k = (dt.date.fromisoformat(D.dia) - INICI).days
    cims, P = ordre_cims(D), parelles()
    carrusel = ('carrusel_zones', 0) if D.nova and not D.est else [('carrusel_cims', quatre_cims(D, k // 2)), ('carrusel_hiverns', k // 2)][k % 2]
    vespre = ('hiverns', None) if k % 30 == 0 else ('cortina', P[(k - 1 - k // 30) % len(P)])
    return [('cim', cims[k % len(cims)]), carrusel, vespre]


PORTADA_MS = {'cim': 6500, 'hiverns': 3200, 'cortina': 1800}


def fes(D, out, clau, arg, nom=None, dibuix=None):
    """Fa una peça. Retorna (fitxers, text del peu amb etiquetes, errors de la revisió).
    dibuix: un altre estil amb les mateixes funcions (instagram_carena_dades.Estil)."""
    X = dibuix or sys.modules[__name__]
    k = (dt.date.fromisoformat(D.dia) - INICI).days
    cami = os.path.join(out, nom or 'reel_%s.mp4' % clau)
    V.LLAVOR[0] = 1 if clau == 'hiverns' else abs(k) * 2 + (clau == 'cortina')      # la 1 va a 80 ppm, com els canvis de foto
    if clau == 'hiverns':
        errors, text = X.reel_hiverns(D, cami), text_hiverns()
    elif clau == 'cortina':
        errors, text = X.reel_cortina(D, cami, *arg), text_cortina(k, *arg)
    elif clau == 'cim':
        errors, text = X.reel_cim(D, cami, arg), text_cim(D, k, arg)
    elif clau == 'carrusel_cims':
        errors, text = X.carrusel_cims(D, out, arg), text_carrusel_cims(D, arg)
    elif clau == 'carrusel_hiverns':
        errors, text = X.carrusel_hiverns(D, out, arg), text_carrusel_hiverns(arg)
    else:
        errors, text = X.carrusel_zones(D, out), text_carrusel_zones(D)
    errors = errors + ['peu: ' + x for x in R.revisa_text(text, I.AVUI_IMG[0], I.NOMS[0])]
    text += '\n\n#LaNeuEnXifres #Pirineu #Muntanya ' + ('#Cims #Endevina' if 'cim' in clau else '#Neu #Sentinel2' if clau == 'carrusel_zones' else '#Neu #Landsat')
    fitxers = ['carrusel_%d.jpg' % (i + 1) for i in range(MIDA_CARRUSEL)] if clau.startswith('carrusel') else [os.path.basename(cami)]
    return fitxers, text, list(dict.fromkeys(errors))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default=os.path.join(I.ARREL, 'xarxes', 'ig'))
    ap.add_argument('--dia', default=I.J('dades/avui.json')['data'])
    ap.add_argument('--nomes')
    ap.add_argument('--arg', help='id del cim, número de parella de la cortina o número del carrusel')
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    D = I.Dades(a.dia)
    I.AVUI_IMG[0] = D.img == a.dia
    I.NOMS[0] = I.noms_propis(D)
    peces = peces_del_dia(D)
    if a.nomes:
        n = int(a.arg) if (a.arg or '').isdigit() else 0
        peces = [(a.nomes, {'cim': a.arg or 'pedraforca', 'cortina': parelles()[n], 'carrusel_cims': quatre_cims(D, n)}.get(a.nomes, n))]
    ko = 0
    for clau, arg in peces:
        f, text, errors = fes(D, a.out, clau, arg)
        print(clau, arg, f[0], 'ERRORS:' if errors else 'correcte', *errors, sep='\n  ')
        open(os.path.join(a.out, clau + '.txt'), 'w', encoding='utf-8').write(text + '\n')
        ko += bool(errors)
    sys.exit(1 if ko else 0)


if __name__ == '__main__':
    main()
