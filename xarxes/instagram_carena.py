"""Estil «Carena» de les peces d'Instagram: cel pla, la carena real del Pirineu i, a sota, la foto de satèl·lit neta.

Tot el text va al cel; a sobre de la foto no hi ha cap ombra ni cap text. La carena és la mateixa de la capçalera del web
(silueta.py, relleu Copernicus GLO-30). El color del cel diu quina mena de peça és:
  · DIA   la neu d'ara        · NIT   l'arxiu d'altres hiverns        · ALBA  els jocs
EN PROVES: el paquet diari (instagram.py) encara no el fa servir.

  python xarxes/instagram_carena.py [--dia AAAA-MM-DD] [--out carpeta] [--xema fitxer.json] [--nomes peça]
"""
import argparse
import math
import os
import sys
from functools import lru_cache

import numpy as np
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import instagram as I  # noqa: E402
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


def post_gruix(D, out):
    E = I.estacions_xema(D, 5)
    cel, terra = DIA, 1010
    im = Image.new('RGB', (W, HP), cel[0])
    im.paste((146, 187, 226), (0, 0), mascara(W, HP, 600, 170))
    im.paste(NEU, (0, terra, W, HP))
    d = ImageDraw.Draw(im)
    signa(d, cel)
    titol(d, MARGE, 122, ['Quanta neu hi ha', 'ara mateix?'], 136, cel[1])
    ample = (W - 2 * MARGE) / len(E)
    dalt = 10 * math.ceil((max(e['gruix'] for e in E) + 5) / 10)
    k = 520 / dalt                                  # píxels per centímetre: totes les perxes a la mateixa escala
    for i, e in enumerate(E):
        cx, y = MARGE + ample * (i + .5), terra - e['gruix'] * k
        for c in range(0, dalt, 10):                # perxa de neu: una franja cada 10 cm
            d.rectangle((cx - 9, terra - (c + 10) * k, cx + 9, terra - c * k), fill=TINTA if c // 10 % 2 else (214, 64, 48))
        d.rectangle((cx - 74, y, cx + 74, terra), fill=NEU)
        d.text((cx, y + 14), '%d' % e['gruix'], font=T(104), fill=TINTA, anchor='ma')
        L = I.parteix(d, nom_curt(e['nom']), T(38, 700), ample - 14)
        for j, t in enumerate(L[:2]):
            d.text((cx, terra + 30 + j * 40), t, font=T(38, 700), fill=TINTA, anchor='ma')
        d.text((cx, terra + 34 + len(L[:2]) * 40), '%s m' % I.num(e['alt']), font=cos(28), fill=(80, 95, 120), anchor='ma')
    t = I.hora_xema(D)
    I.paragraf(d, MARGE, 1186, 'Centímetres de neu a les cinc estacions del Meteocat amb més gruix, el %s a les %d h. Cada franja de la perxa són 10 cm.'
               % (I.dllarga(t.strftime('%Y-%m-%d'), False), t.hour), cos(32), W - 2 * MARGE, (60, 76, 104), 46)
    return F.desa(im, out, 'post_gruix.jpg')


# ---------------------------------------------------------------- post: la neu a l'última imatge
def post_neu(D, out):
    z, p = D.z[I.TOT], D.z[I.TOT].get('posicio')
    y0 = 550
    h = HP - y0
    m = to_mapa(D.rgb())
    f = m.crop((60, 60, 60 + round(1500 * W / h), 1560)).resize((W, h), Image.LANCZOS)
    im, d = lamina(DIA, f, HP, y0)
    signa(d, DIA)
    t = '%s km²' % I.num(z['km2'])
    d.text((MARGE - 6, 100), t, font=T(250), fill=TINTA)
    titol(d, MARGE, 348, ['de neu al Pirineu català'], 78, TINTA, pes=700)
    s = 'Sentinel-2, %s.' % I.dllarga(D.img)
    if p:
        s = 'Lloc %d de %d temporades, de més a menys neu, per aquestes dates. ' % (p['lloc'], p['de']) + s
    I.paragraf(d, MARGE, 446, s, cos(32), W - 2 * MARGE, DIA[2], 44)
    return F.desa(im, out, 'post_neu.jpg')


def to_mapa(im):
    """Treu el vel blau de la imatge de tot el Pirineu, sense cremar la neu."""
    a = np.asarray(im)
    lo = [np.percentile(a[..., c], 2) for c in range(3)]
    lut = []
    for c in range(3):
        lut += [round(255 * min(1, max(0, (v - lo[c]) / (250 - lo[c]))) ** .8) for v in range(256)]
    return im.point(lut)


# ---------------------------------------------------------------- post: sabies que
def post_sabies(D, cu, out):
    im, d = lamina(NIT, NEU, HP, 1210, 90)
    signa(d, NIT)
    y = titol(d, MARGE, 122, cu['titol'], 120, NEU)
    I.paragraf(d, MARGE, y + 22, cu['frase'], cos(34), W - 2 * MARGE, NIT[2], 48)
    b = cu['barres']
    x0, x1, base, alt = MARGE, W - MARGE, 1010, 440
    pas, mx = (x1 - x0) / len(b), max(v for _, v in b)
    marcat = lambda e: e in (cu['max'], cu.get('min'))  # noqa: E731
    for i, (e, v) in enumerate(b):
        x, h = x0 + i * pas, alt * v / mx
        d.rectangle((x, base - h, x + pas - 7, base), fill=NEU if marcat(e) else (60, 96, 160))
    for i, (e, v) in enumerate(b):                  # les xifres, quan ja hi ha totes les barres
        x, h = x0 + i * pas, alt * v / mx
        if marcat(e):
            txt = '%d%s' % (round(v), cu['unitat']) if cu.get('unitat') else cu.get('valor_max', '')
            w = d.textlength(txt, font=T(48))
            d.text((min(max(x + pas / 2 - 3, x0 + w / 2), x1 - w / 2), base - h - 12), txt, font=T(48), fill=NEU, anchor='ms')
        if i % cu['cada'] == 0:
            d.text((x + (pas - 7) / 2, base + 14), e, font=cos(26), fill=NIT[2], anchor='ma')
    I.paragraf(d, MARGE, base + 72, cu['nota'], cos(28), W - 2 * MARGE, NIT[2], 40)
    return F.desa(im, out, 'post_sabies.jpg')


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
        errors += F.desa(im, out, 'carrusel_hiverns_%d.jpg' % (i + 1))
    y0 = 1130
    im, d = lamina(NIT, foto_landsat(dies[-1], regio, HP - y0), HP, y0, 110)
    signa(d, NIT)
    ordre, mx = sorted(pcts), max(pcts.values())
    titol(d, MARGE, 122, ['%d hiverns, %d fotos' % (len(ordre), len(ordre))], 120, NEU)
    pas, base, alt = (W - 2 * MARGE) / len(ordre), 850, 480
    for i, x in enumerate(ordre):
        a, x0 = alt * pcts[x] / mx, MARGE + i * pas
        d.rectangle((x0, base - a, x0 + pas - 7, base), fill=NEU if x in dies else (74, 112, 176))
        if x in dies:
            d.text((x0 + (pas - 7) / 2, base - a - 8), '%d' % pcts[x], font=T(38), fill=NEU, anchor='ms')
            d.text((x0 + (pas - 7) / 2, base + 12), "'" + x[2:4], font=T(34, 700), fill=NEU, anchor='ma')
    I.paragraf(d, MARGE, 920, 'Percentatge del terreny amb neu %s en un sol dia de cada hivern, entre el gener i el març. No és la mitjana de '
               "l'hivern ni marca cap tendència. Fotos Landsat (USGS/NASA)." % F.REGIONS[regio][3], cos(30), W - 2 * MARGE, NIT[2], 42)
    return errors + F.desa(im, out, 'carrusel_hiverns_6.jpg')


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
    """Foto amb el to suau si n'hi ha (carpeta CIMS_SUAU, vegeu to_suau); si no, la que ja té el web."""
    p = os.path.join(CIMS_SUAU, cid + '.webp') if CIMS_SUAU else ''
    if p and os.path.exists(p):
        return Image.open(p).convert('RGB')
    return F.aclareix(Image.open(os.path.join(I.ARREL, 'dades/cims_foto/%s.webp' % cid)).convert('RGB'))


CIMS_SUAU = os.environ.get('CIMS_SUAU', '')


def to_suau(dn):
    """Reflectància Sentinel-2 (DN / 10000, tres bandes) -> RGB. La mateixa corba als tres canals, amb les llums comprimides:
    es veu el relleu dins de la neu al sol i les ombres no surten blau elèctric."""
    r = np.clip(dn.astype(np.float32) / 10000, 0, None)
    v = np.minimum(r / .95, 1.25) ** .5
    v = np.where(v > .7, .7 + .3 * np.tanh((v - .7) / .3), v)      # llums comprimides: la neu al sol no es crema
    g = v @ np.array([.3, .59, .11], np.float32)
    blau = np.clip((v[..., 2] - v[..., 0]) * 4, 0, 1)[..., None]
    v = v + (g[..., None] - v) * .35 * blau
    return Image.fromarray((np.clip(v, 0, 1) * 255).astype(np.uint8))


def carrusel_cims(D, out, cims):
    y0, errors = 400, []
    f, _ = foto_cim(cims[-1], HP - 520, 1.0)
    im, d = lamina(ALBA, f, HP, 520)
    signa(d, ALBA)
    titol(d, MARGE, 116, ["Quatre cims catalans", "des de l'espai.", 'Quants en saps?'], 128, TINTA, salt=.94)
    errors += F.desa(im, out, 'carrusel_cims_1.jpg')
    for i, cid in enumerate(cims):
        c = D.llocs['cims'][cid]
        f, (px, py) = foto_cim(cid, HP - y0, 1.0, .56)
        im, d = lamina(ALBA, f, HP, y0)
        signa(d, ALBA, 44)
        d.text((MARGE - 4, 62), str(i + 1), font=T(310), fill=TINTA)
        d.text((300, 126), 'Fa %s m' % I.num(c['alt']), font=T(112), fill=TINTA)
        z = F.nom_zona(c['zona'])
        titol(d, 304, 246, ['i és ' + z], 62, ALBA[2], ample=W - MARGE - 304, pes=650)
        anella(d, px, y0 + py)
        errors += F.desa(im, out, 'carrusel_cims_%d.jpg' % (i + 2))
    f, _ = foto_cim(cims[0], HP - 1010, 1.0)
    im, d = lamina(ALBA, f, HP, 1010, 130)
    signa(d, ALBA)
    d.text((MARGE, 112), 'Solució', font=T(136), fill=TINTA)
    for i, cid in enumerate(cims):
        c, y = D.llocs['cims'][cid], 296 + i * 142
        d.text((MARGE, y), str(i + 1), font=T(100), fill=ALBA[2])
        titol(d, 170, y, [c['nom']], 100, TINTA, ample=560)
        d.text((W - MARGE, y + 24), '%s m' % I.num(c['alt']), font=T(72, 650), fill=ALBA[2], anchor='ra')
    dates = sorted({I.J('dades/cims_foto.json')[c]['data'] for c in cims})
    d.text((MARGE, 900), "Envia-ho a qui diu que se'ls sap tots.", font=cos(34, 'SemiBold'), fill=TINTA)
    d.text((MARGE, 952), 'Imatges Copernicus Sentinel-2, %s' % ', '.join(I.dllarga(x) for x in dates), font=cos(28), fill=ALBA[2])
    return errors + F.desa(im, out, 'carrusel_cims_6.jpg')


# ---------------------------------------------------------------- reels
Y0, ALT = 610, 170              # la carena dels reels: tot el text queda a sobre, entre y=180 i y=600


class Capes:
    """Cel amb text, dibuixat un sol cop per a cada estat i revisat; després només s'enganxa sobre la foto."""

    def __init__(self, v, cel):
        self.v, self.cel, self.fet = v, cel, {}
        self.cel_m = mascara(W, H, Y0, ALT).point(lambda q: 255 - q).crop((0, 0, W, Y0 + ALT + 6))

    def __call__(self, clau, pinta):
        if clau not in self.fet:
            im = Image.new('RGB', (W, Y0 + ALT + 6), self.cel[0])
            d = ImageDraw.Draw(im)
            signa(d, self.cel, 186)
            pinta(d)
            self.v.errors += R.maquetacio(im)
            self.v.textos.update(R.textos(im))
            R.oblida(im)
            self.fet[clau] = im
        return self.fet[clau]

    def posa(self, im, capa):
        im.paste(capa, (0, 0), self.cel_m)
        return im


def reel_cortina(D, cami, regio, a, b):
    pcts, h = F.landsat(regio), H - Y0
    A, B = (Image.new('RGB', (W, H)) for _ in 'ab')
    A.paste(foto_landsat(a, regio, h), (0, Y0))
    B.paste(foto_landsat(b, regio, h), (0, Y0))
    v = V.Video(cami, Image.new('RGB', (W, H)), I.NOMS[0])
    C = Capes(v, NIT)
    apagat = (72, 104, 160)

    def pinta(la, lb, xifra):
        def f(d):
            titol(d, MARGE, 240, ['Mateix lloc, ' + F.anys_despres(a, b).lower().rstrip('.')], 84, NEU, pes=700)
            for x, an, dia, on in ((MARGE - 4, 'la', a, la), (W - MARGE, 'ra', b, lb)):
                d.text((x, 334), dia[:4], font=T(192), fill=NEU if on else apagat, anchor=an)
                s = '%d %% nevat' % pcts[dia] if xifra else I.dllarga(dia, False)
                d.text((x + (4 if an == 'la' else 0), 534), s, font=T(58, 700), fill=NEU if on else apagat, anchor=an)
        return f
    for n in range(round(10.5 * FPS)):
        t = n / FPS
        x = round(W * F.cami_cortina(t))
        im = B.copy()
        im.paste(A.crop((0, 0, x, H)), (0, 0))
        ImageDraw.Draw(im).rectangle((x - 4, Y0, x + 4, H), fill=NEU)
        clau = (x > W * .3, x < W * .7, t >= 7.6)
        C.posa(im, C(clau, pinta(*clau)))
        d = ImageDraw.Draw(im)
        cy = 1180
        d.ellipse((x - 46, cy - 46, x + 46, cy + 46), fill=NEU)
        for s in (1, -1):
            d.polygon([(x + s * px, cy + py) for px, py in ((-28, 0), (-9, -17), (-9, 17))], fill=TINTA)
        v.fotograma(im)
    return v.tanca()


def reel_cim(D, cami, cid):
    ganxo = {'pedraforca': ["L'has vist mil cops.", "I des de l'espai?"]}.get(cid, ['Quin cim és?', 'Tens 9 segons.'])
    c, data = D.llocs['cims'][cid], I.J('dades/cims_foto.json')[cid]['data']
    z = F.Zoom(D, cid, obre_cim(cid))               # de lluny, el mapa amb el to natural; de prop, amb el de la foto del cim
    lluny = F.Zoom(D, cid, obre_cim(cid))
    lluny.mapa = to_mapa(D.rgb())
    v = V.Video(cami, Image.new('RGB', (W, H)), I.NOMS[0])
    C = Capes(v, ALBA)
    fi, fin_zoom, resposta = 13.5, 8.0, 9.0
    pistes = [(0, None), (2.6, 'És %s.' % F.nom_zona(c['zona'])), (5.4, 'Fa %s m.' % I.num(c['alt']))]

    def pinta(fet, pista, compte):
        def f(d):
            if fet:
                titol(d, MARGE, 240, [c['nom']], 168, TINTA)
                d.text((MARGE, 410), '%s m' % I.num(c['alt']), font=T(112, 700), fill=TINTA)
                d.text((MARGE, 540), "L'has encertat? Sentinel-2, %s" % I.dllarga(data), font=cos(34), fill=ALBA[2])
                return
            titol(d, MARGE, 236, ganxo, 132, TINTA, ample=760 if compte else 940)
            if pista:
                titol(d, MARGE, 512, [pista], 66, ALBA[2], pes=700)
            if compte:
                d.text((W - MARGE, 216), str(compte), font=T(300), fill=TINTA, anchor='ra')
        return f
    fin = 8.6                                       # m per píxel al final: la foto de 10 m gairebé no s'amplia
    for n in range(round(fi * FPS)):
        t = n / FPS
        e = V.ease(t / fin_zoom) * .97 + .03 * t / fi
        esc = z.inici * (fin / z.inici) ** e
        im, (sx, sy) = z.fotograma(esc, .58)
        if esc > 16:
            k = min(1, (esc - 16) / 22)
            im = Image.blend(im, lluny.fotograma(esc, .58)[0], k)
        q = math.ceil(resposta - t)
        clau = (t >= resposta, [p for s, p in pistes if t >= s][-1], q if 0 < q <= 3 else 0)
        if t > 1.2:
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
