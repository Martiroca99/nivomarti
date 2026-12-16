"""Reels diaris per a Instagram: vídeos verticals (1080x1920, 30 fps, sense so) fets amb les mateixes dades del web.

  python xarxes/instagram_reels.py [--dia AAAA-MM-DD] [--out carpeta] [--nomes hivern|zones|mateix_dia|corba]

Quatre menes de reel, que roten pel número de dia (reels_del_dia):
  · hivern      «Un hivern sencer»: totes les setmanes clares d'una temporada passada, amb la corba de km².
  · zones       «La neu, zona a zona»: l'última imatge clara, zona per zona, amb les xifres de dades/avui.json.
  · mateix_dia  «El mateix dia, cada hivern»: la mateixa setmana de cada temporada des del 2017.
  · corba       «Cada hivern, una corba»: la corba de totes les temporades i la d'aquest hivern al damunt.
No fa servir Earth Engine: només llegeix dades/ (avui.json, timelapse/). Totes les xifres surten dels mateixos fitxers
que fa servir el web. Cada text que surt al vídeo passa la mateixa revisió que les imatges (instagram_revisio.py).
El contingut important queda entre y=180 i y=1500: Instagram tapa la part de dalt i la de baix amb els seus botons.
"""
import argparse
import datetime as dt
import json
import os
import subprocess
import sys

from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import instagram as I  # noqa: E402
import instagram_revisio as R  # noqa: E402

W, H, FPS = 1080, 1920, 30
T = I.TOT
BLAU, BLANC, SUAU, TENUE, LINIA = (90, 170, 255), (255, 255, 255), (200, 215, 240), (150, 170, 205), (36, 54, 90)
MX, MY, MW, MH = 20, 500, 1040, 596          # caixa del mapa (tot l'àmbit hi cap sencer)
MES_NOM = ['gener', 'febrer', 'març', 'abril', 'maig', 'juny', 'juliol', 'agost', 'setembre', 'octubre', 'novembre', 'desembre']


def ease(t):
    t = min(1, max(0, t))
    return t * t * (3 - 2 * t)


def fons_fosc():
    g = Image.new('RGB', (1, H))
    for y in range(H):
        t = y / H
        g.putpixel((0, y), (int(6 + 10 * t), int(14 + 22 * t), int(30 + 40 * t)))
    return g.resize((W, H))


def capca(d, eyebrow, lines):
    I.signatura(d, y=186)
    return I.titol_dalt(d, 240, eyebrow, lines, 84)


def arrodonit(mida, r=28):
    mk = Image.new('L', mida, 0)
    ImageDraw.Draw(mk).rounded_rectangle((0, 0, mida[0] - 1, mida[1] - 1), r, fill=255)
    return mk


class Video:
    """Codifica els fotogrames amb ffmpeg i revisa els textos de cada un (ortografia sempre; maquetació cada mig segon)."""

    def __init__(self, cami, base, noms=()):
        self.cami, self.noms, self.n = cami, noms, 0
        self.fixos = list(R._REG.get(id(base), []))
        self.textos, self.errors = {t for t, _ in self.fixos}, []
        self.p = subprocess.Popen(
            ['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', '%dx%d' % (W, H), '-r', str(FPS),
             '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-crf', '20', '-movflags', '+faststart', cami],
            stdin=subprocess.PIPE)

    def fotograma(self, im, repeteix=1):
        propis = R._REG.get(id(im), [])
        self.textos.update(t for t, _ in propis)
        if self.n % (FPS // 2) == 0 or repeteix > 1:
            R._REG[id(im)] = self.fixos + propis
            self.errors += R.maquetacio(im)
        R.oblida(im)
        b = im.convert('RGB').tobytes()
        for _ in range(repeteix):
            self.p.stdin.write(b)
        self.n += repeteix

    def tanca(self):
        self.p.stdin.close()
        if self.p.wait():
            self.errors.append('ffmpeg ha fallat')
        for t in sorted(self.textos):
            self.errors += R.revisa_text(t, I.AVUI_IMG[0], self.noms)
        return list(dict.fromkeys(self.errors))


def mes_any(d):
    m = MES_NOM[int(d[5:7]) - 1]
    return ("d'" if m[0] in 'aeiou' else 'de ') + m + ' del ' + d[:4]


def clares(D, a):
    return [w for w in D.tl['temporades'][a] if w.get('hd') and w.get('vist', 0) >= .9 and w.get('neu_ha') is not None]


def mapa(D, capa):
    return D.mapa_neu(capa).resize((MW, MH), Image.LANCZOS)


# ---------------------------------------------------------------- 1. Un hivern sencer
def reel_hivern(D, cami, a):
    S = clares(D, a)
    temp = I.temporada(S[0]['d'])
    o = dt.date(int(a), 11, 1)
    dies = [(dt.date.fromisoformat(w['d']) - o).days for w in S]
    km = [w['neu_ha'] / 100 for w in S]
    imax = km.index(max(km))
    base = fons_fosc()
    d = ImageDraw.Draw(base)
    capca(d, 'SENTINEL-2 · TEMPORADA %s' % temp, ['Un hivern sencer,', 'setmana a setmana'])
    x0, x1, y0, y1 = 200, 1010, 1300, 1460
    vmax = max(1000, -(-max(km) // 1000) * 1000)
    X = lambda i: x0 + (x1 - x0) * i / 212
    Y = lambda v: y1 - (y1 - y0) * v / vmax
    fs = I.F('Inter-Regular', 26)
    for v in (vmax / 2, vmax):
        d.line((x0, Y(v), x1, Y(v)), fill=LINIA, width=1)
        d.text((x0 - 14, Y(v)), '%s km²' % I.num(v), font=fs, fill=TENUE, anchor='rm')
    d.line((x0, y1, x1, y1), fill=LINIA, width=2)
    for i, m in [(0, 'nov.'), (30, 'des.'), (61, 'gen.'), (92, 'febr.'), (120, 'març'), (151, 'abr.'), (181, 'maig')]:
        d.text((X(i) + 4, y1 + 12), m, font=fs, fill=TENUE)
    mk = arrodonit((MW, MH))
    M = [mapa(D, w['hd']) for w in S]
    seg = max(17, min(24, int(FPS * 18 / len(S))))        # fotogrames per setmana: uns 18 s en total
    v = Video(cami, base)
    fn, fk = I.F('InterDisplay-SemiBold', 84), I.F('Inter-Regular', 48)
    for i in range(len(S)):
        for f in range(seg):
            u = f / seg
            im = base.copy()
            im.paste(Image.blend(M[i - 1], M[i], ease(u / .5)) if i and u < .5 else M[i], (MX, MY), mk)
            dd = ImageDraw.Draw(im)
            dd.text((70, 1110), I.dllarga(S[i]['d']), font=fn, fill=BLANC)
            k = km[i - 1] + (km[i] - km[i - 1]) * ease(u / .5) if i else km[i]
            dd.text((70, 1212), '%s km² de neu' % I.num(k), font=fk, fill=SUAU)
            pts = [(X(dies[j]), Y(km[j])) for j in range(i)] + [(X(dies[i - 1] + (dies[i] - dies[i - 1]) * ease(u / .5)), Y(k)) if i else (X(dies[0]), Y(km[0]))]
            if len(pts) > 1:
                dd.line(pts, fill=BLAU, width=7)
            ex, ey = pts[-1]
            dd.ellipse((ex - 11, ey - 11, ex + 11, ey + 11), fill=BLANC)
            v.fotograma(im)
    # tancament: el màxim de la temporada
    fi = base.copy()
    fi.paste(M[imax], (MX, MY), mk)
    dd = ImageDraw.Draw(fi)
    dd.text((70, 1110), 'El màxim: %s km²' % I.num(km[imax]), font=fn, fill=BLAU)
    dd.text((70, 1212), 'el %s' % I.dllarga(S[imax]['d']), font=fk, fill=SUAU)
    pts = [(X(dies[j]), Y(km[j])) for j in range(len(S))]
    dd.line(pts, fill=BLAU, width=7)
    ex, ey = pts[imax]
    dd.ellipse((ex - 14, ey - 14, ex + 14, ey + 14), fill=BLANC)
    v.fotograma(fi, FPS * 3)
    ara = D.z[T]['km2']
    text = ("Un hivern sencer en menys de mig minut: la temporada %s.\n\n"
            "Cada fotograma és una setmana amb imatge clara del satèl·lit Sentinel-2, de novembre a maig. La primera neu de la tardor, "
            "les nevades que omplen el mapa i la fosa de primavera, que s'enfila muntanya amunt fins que només queda neu als cims més alts.\n\n"
            "El màxim d'aquella temporada va arribar el %s, amb %s km² de neu al Pirineu de Catalunya. Per comparar: a l'última imatge "
            "clara d'aquest hivern (%s) n'hi ha %s km².\n\n"
            "Com ho mesurem: imatges Sentinel-2 (programa Copernicus) a 10 m de resolució, classificades amb l'índex de neu NDSI. "
            "Només hi surten les setmanes amb el 90 %% del terreny visible o més; les setmanes de núvols no hi són, i per això el pas "
            "del temps no és del tot regular.\n\n"
            "Al web pots veure qualsevol setmana de cada hivern des del 2017: enllaç a la bio."
            % (temp, I.dllarga(S[imax]['d']), I.num(km[imax]), I.dllarga(D.img, False), I.num(ara)))
    return v.tanca(), text, ('abansiara', None)


# ---------------------------------------------------------------- 2. La neu, zona a zona
def reel_zones(D, cami):
    A, B = 3000, 1719
    fons = D.mapa_neu('dades/mapa_neu_capa_blanc.png')
    gran = fons.resize((A, B), Image.LANCZOS) if fons.size != (A, B) else fons
    zones = sorted([z for z in I.CURT if z in D.z and D.z[z].get('km2') is not None], key=lambda z: -D.z[z]['km2'])
    cw, ch = MW, 640                                     # finestra del mapa
    caixes, anells = {}, {}
    for z in zones:
        an = [[D.xy(la, lo, A, B) for lo, la in r] for r in D.anells(z)]
        xs, ys = [p[0] for r in an for p in r], [p[1] for r in an for p in r]
        w = max((max(xs) - min(xs)) * 1.18, (max(ys) - min(ys)) * 1.18 * cw / ch, 620)
        w = min(w, A)
        h = w * ch / cw
        cx = min(max((min(xs) + max(xs)) / 2, w / 2), A - w / 2)
        cy = min(max((min(ys) + max(ys)) / 2, h / 2), B - h / 2)
        caixes[z], anells[z] = (cx, cy, w), an
    tot = (A / 2, B / 2, A)                              # vista general (amb marges foscos a dalt i a baix)

    def vista(c, zona=None, al=1.0):
        cx, cy, w = c
        h = w * ch / cw
        x0, y0 = cx - w / 2, cy - h / 2
        src = Image.new('RGB', (int(w), int(h)), (8, 16, 32))
        src.paste(gran, (-int(x0), -int(y0)))
        im = src.resize((cw, ch), Image.BICUBIC)
        if zona and al > 0:
            ov = Image.new('RGBA', (cw, ch), (0, 0, 0, 0))
            od = ImageDraw.Draw(ov)
            s = cw / w
            for r in anells[zona]:
                pts = [((x - x0) * s, (y - y0) * s) for x, y in r]
                od.line(pts + [pts[0]], fill=(120, 190, 255, int(255 * al)), width=4)
            im.paste(ov, (0, 0), ov)
        return im

    def barreja(a, b, t):
        t = ease(t)
        # el zoom s'interpola en logaritme perquè la velocitat es vegi constant
        w = a[2] ** (1 - t) * b[2] ** t
        return a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, w

    base = fons_fosc()
    d = ImageDraw.Draw(base)
    capca(d, D.etiqueta(), ['La neu,', 'zona a zona'])
    mk = arrodonit((cw, ch))
    v = Video(cami, base, I.NOMS[0])
    fn, fk, fp = I.F('InterDisplay-SemiBold', 84), I.F('Inter-Regular', 48), I.F('Inter-Regular', 38)
    maxkm = max(D.z[z]['km2'] for z in zones) or 1

    def fitxa(im, z, al=1.0):
        dd = ImageDraw.Draw(im)
        zz = D.z[z]
        c = lambda col: tuple(int(8 + (x - 8) * al) for x in col)
        dd.text((70, 1170), I.CURT[z], font=fn, fill=c(BLANC))
        dd.text((70, 1272), '%s km² de neu' % I.num(zz['km2']), font=fk, fill=c(SUAU))
        ex = 'El %s %% del terreny' % I.coma(zz['pct_nevat'])
        if zz.get('cota'):
            ex += ' · neu contínua cap als %s m' % I.num(zz['cota'])
        dd.text((70, 1340), ex, font=fp, fill=c(TENUE))
        dd.rounded_rectangle((70, 1420, 1010, 1436), 8, fill=LINIA)
        dd.rounded_rectangle((70, 1420, 70 + max(16, 940 * zz['km2'] / maxkm * al), 1436), 8, fill=c(BLAU))

    # obertura: tot l'àmbit
    im = base.copy()
    im.paste(vista(tot), (MX, MY), mk)
    dd = ImageDraw.Draw(im)
    dd.text((70, 1170), 'Tot el Pirineu', font=fn, fill=BLANC)
    dd.text((70, 1272), '%s km² de neu' % I.num(D.z[T]['km2']), font=fk, fill=SUAU)
    dd.text((70, 1340), 'El %s %% del terreny' % I.coma(D.z[T]['pct_nevat']), font=fp, fill=TENUE)
    v.fotograma(im, int(FPS * 1.6))
    ant = tot
    vol, pausa = int(FPS * 1.0), int(FPS * 2.3)
    for z in zones:
        for f in range(vol):
            u = (f + 1) / vol
            im = base.copy()
            im.paste(vista(barreja(ant, caixes[z], u), z, ease((u - .5) * 2)), (MX, MY), mk)
            fitxa(im, z, ease((u - .35) / .5))
            v.fotograma(im)
        im = base.copy()
        im.paste(vista(caixes[z], z), (MX, MY), mk)
        fitxa(im, z)
        v.fotograma(im, pausa)
        ant = caixes[z]
    for f in range(vol):
        im = base.copy()
        im.paste(vista(barreja(ant, tot, (f + 1) / vol)), (MX, MY), mk)
        v.fotograma(im)
    im = base.copy()
    im.paste(vista(tot), (MX, MY), mk)
    dd = ImageDraw.Draw(im)
    z1 = zones[0]
    dd.text((70, 1170), '%s km² en total' % I.num(D.z[T]['km2']), font=fn, fill=BLANC)
    if D.z[T]['km2']:
        dd.text((70, 1272), 'El %d %% és %s' % (round(100 * D.z[z1]['km2'] / D.z[T]['km2']), I.de_zona(z1)), font=fk, fill=SUAU)
    v.fotograma(im, int(FPS * 2.5))
    quan = "avui" if D.img == D.dia else "a l'última imatge clara (%s)" % I.dllarga(D.img, False)
    llista = '\n'.join('· %s: %s km² (el %s %% del seu terreny)' % (I.CURT[z], I.num(D.z[z]['km2']), I.coma(D.z[z]['pct_nevat'])) for z in zones)
    text = ("On és la neu del Pirineu? Un vol per les set zones.\n\n"
            "El satèl·lit Sentinel-2 veu %s km² de neu al Pirineu de Catalunya %s. Però no està repartida igual:\n\n%s\n\n"
            "%s\n\n"
            "Les set zones són les nivoclimàtiques de l'ICGC, les mateixes del butlletí de perill d'allaus. Cada píxel del mapa fa "
            "10 m de costat i es classifica amb l'índex de neu NDSI; només fem servir imatges sense núvols.\n\n"
            "El mapa sencer, zona per zona: enllaç a la bio."
            % (I.num(D.z[T]['km2']), quan, llista, I.zones_frase(D)))
    return v.tanca(), text, ('neu', I.LLOC_ZONA.get(z1))


# ---------------------------------------------------------------- 3. El mateix dia, cada hivern
def reel_mateix_dia(D, cami):
    ara_a = max(D.tl['temporades'])
    P = []
    for a in sorted(D.tl['temporades']):
        w = D.setmana_passada(a) if a != ara_a else None
        if w and w.get('neu_ha') is not None:
            P.append((I.temporada(w['d']), w['neu_ha'] / 100, mapa(D, w['hd'])))
    P.append(('Aquest hivern', D.z[T]['km2'], mapa(D, 'dades/mapa_neu_capa_blanc.png')))
    ep = I.epoca(D.dia)
    ep = ep[0].lower() + ep[1:]
    base = fons_fosc()
    d = ImageDraw.Draw(base)
    capca(d, 'SENTINEL-2 · A %s' % ep.upper(), ['El mateix dia,', 'cada hivern'])
    mk = arrodonit((MW, MH))
    mx = max(k for _, k, _ in P)
    seg = int(FPS * 1.6)
    v = Video(cami, base)
    fn, fk, fb = I.F('InterDisplay-SemiBold', 84), I.F('Inter-Regular', 48), I.F('Inter-Regular', 24)
    bx, bw = 70, 940 / len(P)

    def pinta(i, u, final=0.0):
        im = base.copy()
        im.paste(Image.blend(P[i - 1][2], P[i][2], ease(u / .25)) if i and u < .25 else P[i][2], (MX, MY), mk)
        dd = ImageDraw.Draw(im)
        nom, km, _ = P[i]
        ara = i == len(P) - 1
        dd.text((70, 1110), nom, font=fn, fill=BLAU if ara else BLANC)
        k = P[i - 1][1] + (km - P[i - 1][1]) * ease(u / .4) if i else km
        dd.text((70, 1212), '%s km² de neu' % I.num(k), font=fk, fill=SUAU)
        for j in range(i + 1):
            hg = 150 * P[j][1] / mx * (ease(u / .4) if j == i else 1)
            c = BLAU if j == len(P) - 1 else (BLANC if j == i else (90, 110, 150))
            dd.rounded_rectangle((bx + j * bw + 8, 1450 - max(4, hg), bx + (j + 1) * bw - 8, 1450), 6, fill=c)
            dd.text((bx + (j + .5) * bw, 1462), 'ara' if j == len(P) - 1 else P[j][0][2:], font=fb, fill=(170, 190, 225), anchor='mt')
        return im

    for i in range(len(P)):
        for f in range(seg):
            v.fotograma(pinta(i, f / seg))
    v.fotograma(pinta(len(P) - 1, 1), FPS * 3)
    rang = I.rang_hiverns(D, D.z[T]['km2'])
    text = ("El mateix dia, cada hivern.\n\n"
            "Què hi havia al Pirineu de Catalunya a %s de cada any? Cada mapa és la setmana amb imatge clara de Sentinel-2 més propera "
            "a la data d'avui, des que hi ha imatges (2017).\n\n"
            "%s\n\n"
            "Una precisió: un sol hivern no fa tendència. Per parlar de clima calen sèries de trenta anys o més; aquesta comparació "
            "explica com va la temporada, no si el clima canvia.\n\n"
            "Com ho mesurem: imatges Sentinel-2 (programa Copernicus) a 10 m, classificades amb l'índex de neu NDSI. Només setmanes "
            "amb el 90 %% del terreny visible o més.\n\n"
            "Al web pots comparar qualsevol setmana de cada hivern: enllaç a la bio." % (ep, rang))
    return v.tanca(), text, ('abansiara', None)


# ---------------------------------------------------------------- 4. Cada hivern, una corba
def reel_corba(D, cami):
    TL = D.tl['temporades']
    ara = max(TL)
    S = {}
    for a in TL:
        o = dt.date(int(a), 11, 1)
        S[a] = [((dt.date.fromisoformat(w['d']) - o).days, w['neu_ha'] / 100) for w in TL[a] if w.get('vist', 0) >= .9 and w.get('neu_ha') is not None]
    anys = [a for a in sorted(TL) if a != ara and len(S[a]) > 1]
    vmax = max(1000, -(-max(v for a in S for _, v in S[a]) // 500) * 500)
    x0, x1, y0, y1 = 200, 1010, 620, 1300
    X = lambda i: x0 + (x1 - x0) * i / 212
    Y = lambda v: y1 - (y1 - y0) * v / vmax
    base = fons_fosc()
    d = ImageDraw.Draw(base)
    capca(d, 'SENTINEL-2 · TOT EL PIRINEU DE CATALUNYA', ['Cada hivern,', 'una corba'])
    fs = I.F('Inter-Regular', 28)
    for v_ in range(1000, int(vmax) + 1, 1000):
        d.line((x0, Y(v_), x1, Y(v_)), fill=LINIA, width=1)
        d.text((x0 - 14, Y(v_)), '%s km²' % I.num(v_), font=fs, fill=TENUE, anchor='rm')
    d.line((x0, y1, x1, y1), fill=LINIA, width=2)
    for i, m in [(0, 'nov.'), (30, 'des.'), (61, 'gen.'), (92, 'febr.'), (120, 'març'), (151, 'abr.'), (181, 'maig')]:
        d.text((X(i) + 4, y1 + 16), m, font=fs, fill=TENUE)
    d.text((70, 1380), 'Superfície nevada setmana a setmana,', font=I.F('Inter-Regular', 34), fill=SUAU)
    d.text((70, 1426), 'de novembre a maig, des del 2017.', font=I.F('Inter-Regular', 34), fill=SUAU)
    v = Video(cami, base)
    capa = base.copy()
    gd = ImageDraw.Draw(capa, 'RGBA')
    fets = 0
    fa = I.F('InterDisplay-SemiBold', 60)
    for f in range(FPS * 13):
        t = f / FPS
        k = int(len(anys) * ease((t - .6) / 4.5))
        while fets < k:
            gd.line([(X(i), Y(v_)) for i, v_ in S[anys[fets]]], fill=(160, 185, 230, 110), width=4)
            fets += 1
        im = capa.copy()
        dd = ImageDraw.Draw(im)
        if .6 < t < 5.6 and k:
            dd.text((x1, y0 - 20), I.temporada('%s-11-01' % anys[k - 1]), font=fa, fill=(220, 230, 248), anchor='rs')
        if t >= 6 and S[ara]:
            s_ = S[ara]
            n = max(1, round(len(s_) * ease((t - 6) / 3)))
            pts = [(X(i), Y(v_)) for i, v_ in s_[:n]]
            if len(pts) > 1:
                dd.line(pts, fill=(6, 14, 30), width=16)
                dd.line(pts, fill=BLAU, width=9)
            ex, ey = pts[-1]
            dd.ellipse((ex - 14, ey - 14, ex + 14, ey + 14), fill=BLANC)
            tx = min(ex + 26, 700)
            dd.rounded_rectangle((tx - 16, ey - 124, tx + 300, ey - 14), 16, fill=(10, 22, 46))
            dd.text((tx, ey - 112), 'Aquest hivern', font=I.F('Inter-SemiBold', 40), fill=BLANC)
            dd.text((tx, ey - 64), '%s km²' % I.num(s_[n - 1][1]), font=I.F('Inter-Regular', 36), fill=SUAU)
        v.fotograma(im)
    rang = I.rang_hiverns(D, D.z[T]['km2'])
    text = ("Cada hivern, una corba.\n\n"
            "Cada línia és una temporada: els quilòmetres quadrats de neu al Pirineu de Catalunya, setmana a setmana, de novembre a maig. "
            "La blava és la d'aquest hivern.\n\n"
            "%s\n\n"
            "Fixa't com s'obren les línies: al mateix punt del calendari, entre un hivern i un altre hi pot haver el doble o el triple "
            "de neu. Aquesta variabilitat d'un any a l'altre és normal al Pirineu, i és el motiu pel qual un sol hivern no diu res del clima.\n\n"
            "Com ho mesurem: imatges Sentinel-2 (programa Copernicus) a 10 m, classificades amb l'índex de neu NDSI. Només setmanes "
            "amb el 90 %% del terreny visible o més.\n\n"
            "Totes les temporades, al web: enllaç a la bio." % rang)
    return v.tanca(), text, ('abansiara', None)


# ---------------------------------------------------------------- tria i paquet
def reels_del_dia(D):
    """Dos reels diferents cada dia. El de zones surt quan arriba una imatge nova; la resta roten pel número de dia."""
    ara = max(D.tl['temporades'])
    anys = [a for a in sorted(D.tl['temporades']) if a != ara and len(clares(D, a)) >= 12]
    torn = [('hivern', anys[(D.n // 2) % len(anys)])] if anys else []
    torn += [('mateix_dia', None)] if len(I.hiverns(D)) >= 4 else []
    torn += [('corba', None)]
    if anys:
        torn += [('hivern', anys[(D.n // 2 + len(anys) // 2) % len(anys)])]
    primer = ('zones', None) if D.nova else torn[D.n % len(torn)]
    # el segon és sempre d'una altra mena que el primer
    altres = [x for x in torn[(D.n + 1) % len(torn):] + torn[:(D.n + 1) % len(torn)] if x[0] != primer[0]]
    return [primer] + altres[:1]


def fes(D, out, quin, arg=None, nom=None):
    """Fa un reel. Retorna (fitxer, text del peu, errors de la revisió)."""
    nom = nom or 'reel_%s%s.mp4' % (quin, '_' + I.temporada('%s-11-01' % arg) if arg else '')
    cami = os.path.join(out, nom)
    r = {'hivern': lambda: reel_hivern(D, cami, arg), 'zones': lambda: reel_zones(D, cami),
         'mateix_dia': lambda: reel_mateix_dia(D, cami), 'corba': lambda: reel_corba(D, cami)}[quin]()
    errors, text, etq = r
    errors = errors + ['peu del reel: ' + x for x in R.revisa_text(text, I.AVUI_IMG[0], I.NOMS[0])]
    return nom, text.strip() + '\n.\n' + I.etiquetes(D.n + len(quin), *etq), errors


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--dia', default=dt.datetime.now(dt.timezone(dt.timedelta(hours=1))).date().isoformat())
    ap.add_argument('--out', default=os.path.join(I.ARREL, 'xarxes', 'ig'))
    ap.add_argument('--nomes')
    ap.add_argument('--any')
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    D = I.Dades(a.dia)
    I.AVUI_IMG[0] = D.img == a.dia
    I.NOMS[0] = I.noms_propis(D)
    llista = [(a.nomes, a.any)] if a.nomes else reels_del_dia(D)
    ko = 0
    for quin, arg in llista:
        nom, text, errors = fes(D, a.out, quin, arg)
        print(nom, 'ERRORS:' if errors else 'correcte', *errors, sep='\n  ')
        open(os.path.join(a.out, nom.replace('.mp4', '.txt')), 'w', encoding='utf-8').write(text + '\n')
        ko += bool(errors)
    sys.exit(1 if ko else 0)
