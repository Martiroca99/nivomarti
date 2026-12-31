"""Estil «Carena»: stories, carrusel de zones i reels de dades. La base (cel, carena, lletra) és a instagram_carena.py.

Els noms dels fitxers i els textos dels peus són els mateixos de sempre; aquí només canvia el dibuix.
"""
import datetime as dt
import os

from PIL import Image, ImageDraw

import instagram as I
import instagram_carena as C
import instagram_foto as F
import instagram_reels as V
from instagram_carena import ALBA, DIA, H, HP, MARGE, NEU, NIT, TINTA, W, T, cos, lamina, signa, titol

FPS, Y0, ALT = V.FPS, C.Y0, C.ALT
AMPLE = W - 2 * MARGE
FONS_NIT = (8, 25, 58)                               # terra dels reels de dades, on no hi ha mapa
VIA = (218, 227, 241)                                # guia de les barres sobre la neu
GRIS = (74, 90, 118)
Y1 = 184                                             # a les stories, a sobre hi va el nom del compte


def pct(v):
    return '%d %%' % v if isinstance(v, int) else F.pct_text(v)


def lletra_que_hi_cap(d, linies, mida, ample, pes=750):
    while max(d.textlength(t, font=T(mida, pes)) for t in linies) > ample:
        mida -= 2
    return T(mida, pes)


def barres_llista(d, files, y, pas):
    """Llista sobre la neu: nom, percentatge i una barra de 0 a 100 %."""
    for nom, v in files:
        d.text((W - MARGE, y), pct(v), font=T(52), fill=TINTA, anchor='ra')
        titol(d, MARGE, y, [nom], 52, TINTA, ample=AMPLE - 150, pes=650)
        d.rectangle((MARGE, y + 58, W - MARGE, y + 63), fill=VIA)
        if v:
            d.rectangle((MARGE, y + 58, MARGE + max(3, AMPLE * v / 100), y + 63), fill=TINTA)
        y += pas
    return y


def quan(D, data=None):
    return 'Imatge Sentinel-2 ' + I.nota_est.del_dia(data or D.img, 'ca')


# ---------------------------------------------------------------- stories
def story_bon_dia(D, out):
    z, p = D.z[I.TOT], D.z[I.TOT].get('posicio')
    y0 = 920 if D.avis else 840                      # l'avís que acompanya el total fa una línia més
    h = H - y0
    m = C.to_mapa(D.rgb())
    f = m.crop((60, 60, 60 + round(1500 * W / h), 1560)).resize((W, h), Image.LANCZOS)
    im, d = lamina(DIA, f, H, y0)
    signa(d, DIA, Y1)
    titol(d, MARGE, 250, ['Bon dia! Avui' if D.img == D.dia else "Bon dia! A l'última imatge", 'el Pirineu català té'], 78, TINTA, pes=700)
    t = '%s km²' % I.num(z['km2'])
    d.text((MARGE - 6, 410), t, font=T(C.mida_que_hi_cap(d, t, 250)), fill=TINTA)
    s = 'de neu, el %s %% del terreny.' % I.coma(z['pct_nevat'])
    if z.get('cota'):
        s += ' Neu contínua cap als %s m.' % I.num(int(z['cota'] / 50 + .5) * 50)
    y = I.paragraf(d, MARGE, 672, s, cos(36, 'SemiBold'), AMPLE, TINTA, 48)
    s = quan(D) + '.'
    if p:
        s = 'Lloc %d de %d temporades, de més a menys neu, per aquestes dates. ' % (p['lloc'], p['de']) + s
    if D.avis:
        s += ' ' + D.avis
    I.paragraf(d, MARGE, y + 6, s, cos(30), AMPLE, DIA[2], 42)
    return F.desa(im, out, 'story1_bon_dia.jpg')


TERRA = (44, 38, 35)                                 # terra sense imatge: fora del mapa


def enquadra(D, zona, w, h, dalt, marge=1.14):
    """La zona sencera, amb el contorn, en una imatge w x h. Els primers «dalt» píxels queden darrere de la carena: la zona va a sota."""
    m, an = D.rgb_zona(zona), D.anells(zona)
    if m is D.rgb():
        m = C.to_mapa(m)
    P = [[D.xy(la, lo, *m.size) for lo, la in a] for a in an]
    xs, ys = [q[0] for a in P for q in a], [q[1] for a in P for q in a]
    k = max((max(xs) - min(xs)) * marge / w, (max(ys) - min(ys)) * marge / (h - dalt), .8)
    k = min(k, m.width / w, m.height / h)
    x0 = min(max(0, (min(xs) + max(xs)) / 2 - w * k / 2), m.width - w * k)
    y0 = max(-dalt * k, min((min(ys) + max(ys)) / 2 - (h + dalt) * k / 2, m.height - h * k))
    y1 = int(max(0, y0))
    x0, y2 = D.dins_imatge(int(x0), y1, int(w * k), int(y0 + h * k - y1), (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, marge=200)
    y0 += y2 - y1
    dins = max(0, y0)                                # al nord de l'Aran el mapa s'acaba: la resta és terra sense imatge
    sobra = round((dins - y0) / k)
    foto = m.resize((w, h - sobra), Image.LANCZOS, (x0, dins, x0 + w * k, y0 + h * k))
    foto.paste(TERRA, (0, 0), foto.convert('L').point(lambda q: 255 if q < 2 else 0))
    im = Image.new('RGB', (w, h), TERRA)
    im.paste(foto, (0, sobra))
    S = 2                                            # contorn al doble, perquè la línia sigui neta
    ov = Image.new('L', (w * S, h * S), 0)
    for a in P:
        q = [((x - x0) / k * S, (y - y0) / k * S) for x, y in a]
        ImageDraw.Draw(ov).line(q + [q[0]], fill=255, width=4 * S, joint='curve')
    im.paste(NEU, (0, 0), ov.resize((w, h), Image.LANCZOS))
    return im


def story_zona(D, out, zona):
    z, dia, y0 = D.ultima[zona], D.dia_zona(zona), 790
    im, d = lamina(DIA, enquadra(D, zona, W, H - y0, 130), H, y0, 130)
    signa(d, DIA, Y1)
    titol(d, MARGE, 236, [I.CURT[zona]], 170, TINTA)
    d.text((MARGE - 4, 420), pct(z['pct_nevat']), font=T(150), fill=TINTA)
    x = MARGE + d.textlength(pct(z['pct_nevat']), font=T(150)) + 30
    d.text((x, 446), 'del terreny amb neu,', font=T(56, 700), fill=DIA[2])
    d.text((x, 502), '%s km² en total' % I.num(z['km2']), font=T(56, 700), fill=DIA[2])
    L = []
    if z.get('cota'):
        L.append('Neu contínua cap als %s m.' % I.num(int(z['cota'] / 50 + .5) * 50))
    hab = (D.cronica.get('zones') or {}).get(zona, {}).get('hab') if D.cronica.get('imatge') == dia else None
    if hab is not None:
        L.append('És %s de la neu habitual per aquestes dates.' % ('el %d %%' % hab if hab >= 1 else "menys de l'1 %"))
    cims = sorted([v for v in D.llocs['cims'].values() if v['zona'] == zona and v['data'] == dia and v['pct'] is not None], key=lambda v: -v['pct'])[:3]
    if len(cims) == 3:
        L.append('Els cims més nevats: %s, %s i %s.' % tuple(v['nom'] for v in cims))
    I.paragraf(d, MARGE, 596, ' '.join(L + [quan(D, dia) + '.', D.tapat(zona)]).strip(), cos(32), AMPLE, DIA[2], 44)
    return F.desa(im, out, 'story2_zona_del_dia.jpg')


def story_llista(out, nom, linia, files, nota):
    im, d = lamina(DIA, NEU, H, 380, 120)
    signa(d, DIA, Y1)
    titol(d, MARGE, 240, [linia], 124, TINTA)
    y = barres_llista(d, files, 540, 84)
    I.paragraf(d, MARGE, y + 14, nota, cos(28), AMPLE, GRIS, 40)
    return F.desa(im, out, nom)


def primers(vs, n=12):
    return sorted((v for v in vs if v['pct'] is not None), key=lambda v: -v['pct'])[:n]


def files(vs, nom=lambda v: v['nom']):
    return [(nom(v), v['pct']) for v in vs]


def story_estacions(D, out):
    vs = primers(D.llocs['estacions'].values())
    return story_llista(out, 'story3_estacions.jpg', 'Quines pistes tenen neu?', files(vs),
                        "Part de les pistes amb neu, sobre el traçat d'OpenStreetMap. Estimació BETA. %s." % I.peu_dates(vs, 'estació'))


def story_rutes(D, out):
    vs = primers(D.llocs['rutes'].values())
    return story_llista(out, 'story3_rutes.jpg', 'Les rutes més nevades', files(vs),
                        "%s. %s. Traçats aproximats: consulta sempre el butlletí de perill d'allaus (BPA) de l'ICGC."
                        % ('Part amb neu del recorregut que no tapaven els núvols' if any(v['parts']['nuvol'] >= 10 for v in vs) else 'Part del recorregut amb neu',
                           I.peu_dates(vs, 'ruta')))


def story_cims(D, out):
    vs = primers(D.llocs['cims'].values())
    return story_llista(out, 'story6_cims.jpg', 'Els cims més nevats', files(vs, lambda v: '%s, %s m' % (v['nom'], I.num(v['alt']))),
                        'Part del voltant de cada cim amb neu. %s. Cada cim té la seva fitxa al web.' % I.peu_dates(vs, 'cim'))


ESTAT = {'n': (NEU, 'neu'), 'c': ((196, 208, 224), 'clapes'), 's': ((112, 100, 92), 'sense neu')}


def story_ruta(D, out, rid, h=H, terra=1340, y1=Y1, desa=None, quin=''):
    """El perfil de la ruta fa de carena, pintat segons la neu de cada tram. Amb h, terra i y1, en un altre format (xarxes/x_dia.py)."""
    r, l = D.rutes[rid], D.llocs['rutes'][rid]
    im = Image.new('RGB', (W, h), DIA[0])
    d = ImageDraw.Draw(im)
    signa(d, DIA, y1)
    f = T(120)
    y = titol(d, MARGE, y1 + 56, I.parteix(d, r['nom'], f, AMPLE)[:3], 120, TINTA) + 16
    s = '%s km de pujada, +%s m' % (('%.1f' % (r['dist'] / 1000)).replace('.', ','), I.num(r['puja']))
    d.text((MARGE, y), s, font=T(58, 700), fill=DIA[2])
    d.text((MARGE, y + 66), quin or '%d %% del recorregut amb neu' % l['pct'], font=T(58, 700), fill=DIA[2])
    y += 150
    M, est = r['mostres'], l['estat']
    a0, a1 = min(m[3] for m in M), max(m[3] for m in M)
    dalt = max(y + 150, terra - 560)
    S = 2
    X = lambda v: W * v / M[-1][0]                   # noqa: E731
    Y = lambda a: terra - 60 - (a - a0) * (terra - 60 - dalt) / max(1, a1 - a0)      # noqa: E731
    capa = Image.new('RGBA', (W * S, h * S), (0, 0, 0, 0))
    g = ImageDraw.Draw(capa)
    for i in range(len(M) - 1):
        k = ESTAT.get(est[i] if i < len(est) else 's', ESTAT['s'])[0]
        xa, xb = X(M[i][0]) * S, X(M[i + 1][0]) * S
        g.polygon([(xa, terra * S), (xa, Y(M[i][3]) * S), (xb + 1, Y(M[i + 1][3]) * S), (xb + 1, terra * S)], fill=k + (255,))
    capa = capa.resize((W, h), Image.LANCZOS)
    im.paste(capa, (0, 0), capa)
    d.rectangle((0, terra, W, h), fill=TINTA)
    cf = D.llocs['cims'].get(r.get('cim_id') or '')  # el mateix nom i altitud que la fitxa del cim
    nom_cim, alt_cim = (cf['nom'], cf['alt']) if cf else (r['cim'], r['cim_alt'])
    f = T(42, 700)
    t0, t1 = '%s, %s m' % (r['sortida'], I.num(r['alt_ini'])), '%s, %s m' % (nom_cim, I.num(alt_cim))
    w0, w1 = d.textlength(t0, font=f), d.textlength(t1, font=f)

    def sobre(xa, xb):
        return min([Y(m[3]) for m in M if xa - 20 <= X(m[0]) <= xb + 20] or [terra]) - 26
    yb, ya = sobre(W - MARGE - w1, W), sobre(0, MARGE + w0)
    if MARGE + w0 > W - MARGE - w1 - 30 and abs(ya - yb) < 56:
        ya = yb - 56
    d.text((MARGE, ya), t0, font=f, fill=TINTA, anchor='ls')
    d.text((W - MARGE, yb), t1, font=f, fill=TINTA, anchor='rs')
    x = MARGE
    for k in 'ncs':
        d.rectangle((x, terra + 52, x + 40, terra + 80), fill=ESTAT[k][0])
        d.text((x + 54, terra + 42), ESTAT[k][1], font=T(44, 650), fill=NEU)
        x += 54 + d.textlength(ESTAT[k][1], font=T(44, 650)) + 50
    y = terra + 120
    if l.get('calca'):
        d.text((MARGE, y), 'Neu contínua a partir dels %s m' % I.num(l['calca']['alt']), font=T(54, 700), fill=NEU)
        y += 74
    I.paragraf(d, MARGE, y, "%s. Traçat aproximat: no substitueix el mapa ni el butlletí de perill d'allaus (BPA) de l'ICGC." % quan(D, l['data']),
               cos(28), AMPLE, NIT[2], 40)
    return desa(im) if desa else F.desa(im, out, 'story4_ruta_del_dia.jpg')


def story_arxiu(D, out, cid):
    ps = sorted([p for p in D.postals if p['cim'] == cid], key=lambda p: p['d'])
    per_t = {}
    for p in ps:
        per_t.setdefault(I.temporada(p['d']), []).append(p)
    bones = [t for t, v in per_t.items() if len(v) >= 3]
    if bones:                                        # un sol hivern, en ordre: és el que diu el títol
        ps, sub = per_t[max(bones)], "Des de l'espai, hivern %s" % max(bones)
    else:
        sub = "El cim des de l'espai"
    if len(ps) > 3:
        ps = [ps[round(i * (len(ps) - 1) / 2)] for i in range(3)]
    y0, tira = 470, 74
    alt = (H - y0) // len(ps)
    fotos = []
    for p in ps:
        im = Image.open(os.path.join(I.ARREL, p['f'])).convert('RGB')
        im = im.resize((W, round(im.height * W / im.width)), Image.LANCZOS)
        t = max(0, min(round(im.height * p.get('y', .3) - alt * .45), im.height - alt))
        fotos.append(im.crop((0, t, W, t + alt)))
    terra = Image.new('RGB', (W, H - y0), NIT[0])
    for i, f in enumerate(fotos):
        terra.paste(f.crop((0, 0, W, alt - (tira if i < len(ps) - 1 else 0))), (0, i * alt))
    im, d = lamina(NIT, terra, H, y0, 90)
    signa(d, NIT, Y1)
    titol(d, MARGE, 232, [ps[0]['nom']], 116, NEU)
    d.text((MARGE, 356), sub, font=T(46, 650), fill=NIT[2])
    d.text((W - MARGE, 412), I.dllarga(ps[0]['d']), font=T(46, 700), fill=NEU, anchor='ra')
    for i, p in enumerate(ps[1:], 1):
        d.text((W - MARGE, y0 + i * alt - tira / 2), I.dllarga(p['d']), font=T(46, 700), fill=NEU, anchor='rm')
    return F.desa(im, out, 'story5_arxiu.jpg')


def story_gruix(D, out):
    E, terra = I.estacions_xema(D, 7), 1330
    im = Image.new('RGB', (W, H), DIA[0])
    im.paste((146, 187, 226), (0, 0), C.mascara(W, H, 760, 170))
    im.paste(NEU, (0, terra, W, H))
    d = ImageDraw.Draw(im)
    signa(d, DIA, Y1)
    titol(d, MARGE, 246, ['Quanta neu hi ha', 'ara mateix?'], 140, TINTA)
    C.perxes(d, E, terra, 700)
    t = I.hora_xema(D)
    I.paragraf(d, MARGE, terra + 176, 'Centímetres de neu a les estacions del Meteocat amb més gruix, el %s a les %d h. Cada franja de la perxa són 10 cm.'
               % (I.dllarga(t.strftime('%Y-%m-%d'), False), t.hour), cos(30), AMPLE, GRIS, 42)
    return F.desa(im, out, 'story6_gruix_de_neu.jpg')


def story_joc(D, out, cu):
    q1, q2, a, b = cu['joc']
    im, d = lamina(ALBA, NEU, H, 1210, 170)
    signa(d, ALBA, Y1)
    y = titol(d, MARGE, 250, [q1, q2], 132, TINTA)
    f = lletra_que_hi_cap(d, [a, b], 230, AMPLE)
    y = max(y + 90, 610)
    d.text((MARGE, y), a, font=f, fill=TINTA)
    d.text((MARGE, y + f.size * 1.02), 'o ' + b if d.textlength('o ' + b, font=f) <= AMPLE else b, font=f, fill=TINTA)
    d.text((MARGE, 1480), 'La resposta, a la story següent.', font=T(56, 700), fill=TINTA)
    return F.desa(im, out, 'story7_joc.jpg')


def story_resposta(D, out, cu):
    im, d = lamina(ALBA, NEU, H, 1390, 110)
    signa(d, ALBA, Y1)
    y = titol(d, MARGE, 246, cu['resposta'], 132, TINTA)
    y = I.paragraf(d, MARGE, y + 22, cu['frase'], cos(36), AMPLE, ALBA[2], 50)
    C.barres(d, cu, 1290, 1290 - max(y + 130, 740), ALBA, (214, 146, 130))
    I.paragraf(d, MARGE, 1530, cu['nota'], cos(28), AMPLE, GRIS, 40)
    return F.desa(im, out, 'story8_resposta.jpg')


# ---------------------------------------------------------------- carrusel: zona a zona
def carrusel_zones(D, out, k=0):
    """Portada amb el total, dues zones per pantalla (de més a menys nevada) i la llista sencera."""
    errors, Z = [], F.zones_ordenades(D)
    y0 = 600
    h = HP - y0
    m = C.to_mapa(D.rgb())
    f = m.crop((60, 60, 60 + round(1500 * W / h), 1560)).resize((W, h), Image.LANCZOS)
    im, d = lamina(DIA, f, HP, y0)
    signa(d, DIA)
    titol(d, MARGE, 116, ['Quanta neu hi ha', 'a la teva zona?'], 150, TINTA)
    titol(d, MARGE, 436, ['Tot el Pirineu català: %s km²' % I.num(D.z[I.TOT]['km2'])], 72, DIA[2], pes=700)
    errors += F.desa(im, out, 'carrusel_1.jpg')
    for n in range(0, len(Z), 2):
        grup = Z[n:n + 2]
        alt, cel = HP // len(grup), 220
        im = Image.new('RGB', (W, HP))
        for j, z in enumerate(grup):
            im.paste(lamina(DIA, enquadra(D, z, W, alt - cel, 50), alt, cel, 60)[0], (0, j * alt))
        d = ImageDraw.Draw(im)
        for j, z in enumerate(grup):
            y = j * alt + 36
            fz = T(104)
            d.text((W - MARGE, y), pct(D.z[z]['pct_nevat']), font=fz, fill=TINTA, anchor='ra')
            titol(d, MARGE, y, [I.CURT[z]], 104, TINTA, ample=AMPLE - 40 - d.textlength(pct(D.z[z]['pct_nevat']), font=fz))
            d.text((MARGE, y + 114), '%s km² de neu' % I.num(D.z[z]['km2']), font=T(46, 650), fill=DIA[2])
            d.text((W - MARGE, y + 114), 'del terreny nevat', font=T(46, 650), fill=DIA[2], anchor='ra')
        errors += F.desa(im, out, 'carrusel_%d.jpg' % (n // 2 + 2))
    im, d = lamina(DIA, NEU, HP, 300, 100)
    signa(d, DIA)
    titol(d, MARGE, 116, ['De més a menys nevada'], 124, TINTA)
    y = barres_llista(d, [(I.CURT[z], D.z[z]['pct_nevat']) for z in Z], 450, 100)
    I.paragraf(d, MARGE, y + 26, 'Part del terreny de cada zona que es veu nevat. %s.' % quan(D), cos(30), AMPLE, GRIS, 42)
    return errors + F.desa(im, out, 'carrusel_%d.jpg' % F.MIDA_CARRUSEL)


# ---------------------------------------------------------------- reels de dades
def reel(D, cami):
    v = V.Video(cami, Image.new('RGB', (W, H)), I.NOMS[0])
    return v, C.Capes(v, NIT)


def terra_mapa(D, capa):
    """La neu de les set zones, retallades sobre el fons de la nit. A sota hi van els gràfics."""
    global _ZONES
    if _ZONES is None:
        S = 2
        _ZONES = Image.new('L', (W * S, 619 * S), 0)
        for z in I.CURT:
            for a in D.anells(z):
                ImageDraw.Draw(_ZONES).polygon([D.xy(la, lo, W * S, 619 * S) for lo, la in a], fill=255)
        _ZONES = _ZONES.resize((W, 619), Image.LANCZOS)
    im = Image.new('RGB', (W, H), FONS_NIT)
    im.paste(D.mapa_neu(capa).resize((W, 619), Image.LANCZOS), (0, Y0 + 90), _ZONES)
    return im


_ZONES = None


def reel_hiverns(D, cami):
    """Totes les fotos Landsat netes, una per hivern; al final, la que té més neu (o les que empaten, de costat)."""
    pcts, millors = F.hiverns_nets()
    dies, N = sorted(pcts), len(millors)
    v, K = reel(D, cami)
    h, fi, pas = H - Y0, 0, .375                     # mitja pulsació de la música (80 ppm)

    def any_(i, dia):
        def f(d):
            titol(d, MARGE, 240, ['Quina foto té més neu?'], 96, NEU, pes=700)
            d.text((MARGE - 6, 326), dia[:4], font=T(214), fill=NEU)
            d.text((W - MARGE, 476), '%d de %d' % (i + 1, len(dies)), font=T(52, 650), fill=NIT[2], anchor='rs')
            d.text((W - MARGE, 530), I.dllarga(dia, False), font=T(52, 650), fill=NIT[2], anchor='rs')
            d.text((MARGE, 556), C.FONT, font=T(40, 600), fill=NIT[2])
        return f

    def final(k):
        def f(d):
            titol(d, MARGE, 236, [F.text_guanya(millors) if k == N else 'La resposta'], 110, NEU)
            for j, x in enumerate(millors[:k]):
                cx = j * W // N + W // N // 2
                d.text((cx, 346), x[:4], font=T(140), fill=NEU, anchor='ma')
                d.text((cx, 490), '%d %% amb neu' % pcts[x], font=T(56, 700), fill=NEU, anchor='ma')
            d.text((MARGE, 558), C.FONT_PCT, font=T(40, 600), fill=NIT[2])
        return f
    for i, dia in enumerate(dies):
        im = Image.new('RGB', (W, H))
        im.paste(C.foto_landsat(dia, 'centre', h), (0, Y0))
        n = round((i + 1) * pas * FPS) - fi
        fi += n
        v.fotograma(K.posa(im, K(dia, any_(i, dia))), n)
    ample = W // N
    for k in range(N + 1):
        im = Image.new('RGB', (W, H), FONS_NIT)
        for j, x in enumerate(millors[:k]):
            x0 = (W - ample) // 2
            im.paste(C.foto_landsat(x, 'centre', h).crop((x0, 0, x0 + ample - (6 if j < N - 1 else 0), h)), (j * ample, Y0))
        v.fotograma(K.posa(im, K(('fi', k), final(k))), round(pas * FPS) if k < N else round(3.7 * FPS))
    return v.tanca()


def xifra(linia, km, sub=None):
    def f(d):
        titol(d, MARGE, 240, [linia], 96, NEU, pes=700)
        d.text((MARGE - 6, 330), '%s km²' % I.num(km), font=T(210), fill=NEU)
        if sub:
            titol(d, MARGE, 540, [sub], 50, NIT[2], pes=650)
    return f


def reel_mateix_dia(D, cami):
    ara_a, P = max(D.tl['temporades']), []
    for a in sorted(D.tl['temporades']):
        w = D.setmana_passada(a) if a != ara_a else None
        if w and w.get('neu_ha') is not None:
            P.append((I.temporada(w['d']), w['neu_ha'] / 100, terra_mapa(D, w['hd'])))
    P.append(('Aquest hivern', D.z[I.TOT]['km2'], terra_mapa(D, 'dades/mapa_neu_capa_blanc.webp')))
    ep = I.epoca(D.img)
    ep = ep[0].lower() + ep[1:]
    v, K = reel(D, cami)
    mx, ample, base = max(k for _, k, _ in P), AMPLE / len(P), 1590

    def pinta(i, u):
        im = Image.blend(P[i - 1][2], P[i][2], V.ease(u / .25)) if i and u < .25 else P[i][2].copy()
        d = ImageDraw.Draw(im)
        for j in range(i + 1):
            hg = 190 * P[j][1] / mx * (V.ease(u / .4) if j == i else 1)
            x = MARGE + j * ample
            d.rectangle((x, base - max(4, hg), x + ample - 8, base), fill=NEU if j == i else (74, 112, 176))
            d.text((x + (ample - 8) / 2, base + 12), (I.temporada(D.img) if j == len(P) - 1 else P[j][0])[2:], font=T(34, 650),
                   fill=NEU if j == i else NIT[2], anchor='ma')
        cel = K(i, xifra(P[i][0] + (', a ' + ep if i < len(P) - 1 else ', ' + V.el(D.img, False)), P[i][1], 'de neu al Pirineu català, segons Sentinel-2'))
        return K.posa(im, cel)
    seg = round(1.5 * FPS)
    for i in range(len(P)):
        for f in range(seg):
            v.fotograma(pinta(i, f / seg))
    v.fotograma(pinta(len(P) - 1, 1), FPS * 3)
    return v.tanca()


MESOS = [(0, 'nov.'), (30, 'des.'), (61, 'gen.'), (92, 'febr.'), (120, 'març'), (151, 'abr.'), (181, 'maig')]


def eixos(d, x0, x1, y0, y1, vmax, pas):
    X = lambda i: x0 + (x1 - x0) * i / 212           # noqa: E731
    Y = lambda k: y1 - (y1 - y0) * k / vmax          # noqa: E731
    for k in range(pas, int(vmax) + 1, pas):
        d.line((x0, Y(k), x1, Y(k)), fill=(38, 62, 112), width=2)
        d.text((x0 - 14, Y(k)), I.num(k), font=T(32, 600), fill=NIT[2], anchor='rm')
    d.line((x0, y1, x1, y1), fill=(74, 112, 176), width=3)
    for i, m in MESOS:
        d.text((X(i), y1 + 14), m, font=T(34, 600), fill=NIT[2])
    return X, Y


def reel_hivern(D, cami, a):
    S = V.clares(D, a)
    o = dt.date(int(a), 11, 1)
    dies, km = [(dt.date.fromisoformat(w['d']) - o).days for w in S], [w['neu_ha'] / 100 for w in S]
    imax, temp = km.index(max(km)), I.temporada(S[0]['d'])
    M = [terra_mapa(D, w['hd']) for w in S]
    v, K = reel(D, cami)
    vmax = max(1000, -(-max(km) // 1000) * 1000)
    for m in M:
        X, Y = eixos(ImageDraw.Draw(m), 190, W - MARGE, 1400, 1590, vmax, 1000 if vmax <= 3000 else 2000)
    seg = max(17, min(24, int(FPS * 18 / len(S))))   # uns 18 s en total
    for i in range(len(S)):
        for f in range(seg):
            u = V.ease(f / seg / .5)
            im = Image.blend(M[i - 1], M[i], u) if i and u < 1 else M[i].copy()
            d = ImageDraw.Draw(im)
            pts = [(X(dies[j]), Y(km[j])) for j in range(i)]
            pts.append((X(dies[i - 1] + (dies[i] - dies[i - 1]) * u), Y(km[i - 1] + (km[i] - km[i - 1]) * u)) if i else (X(dies[0]), Y(km[0])))
            corba(d, pts)
            v.fotograma(K.posa(im, K(i, xifra(I.dllarga(S[i]['d']), km[i], "de neu al Pirineu. Tot l'hivern %s, imatge a imatge" % temp))))
    im = M[imax].copy()
    corba(ImageDraw.Draw(im), [(X(q), Y(k)) for q, k in zip(dies, km)], (X(dies[imax]), Y(km[imax])))
    v.fotograma(K.posa(im, K('fi', xifra("El màxim de l'hivern %s" % temp, km[imax], V.el(S[imax]['d'])))), FPS * 3)
    return v.tanca()


def corba(d, pts, punt=None, color=NEU):
    if len(pts) > 1:
        d.line(pts, fill=color, width=8, joint='curve')
    x, y = punt or pts[-1]
    d.ellipse((x - 14, y - 14, x + 14, y + 14), fill=color)


def reel_corba(D, cami):
    TL = D.tl['temporades']
    ara, S = max(TL), {}
    for a in TL:
        o = dt.date(int(a), 11, 1)
        S[a] = [((dt.date.fromisoformat(w['d']) - o).days, w['neu_ha'] / 100) for w in TL[a] if V.compta(w)]
    anys = [a for a in sorted(TL) if a != ara and len(S[a]) > 1]
    vmax = max(1000, -(-max(k for a in S for _, k in S[a]) // 500) * 500)
    v, K = reel(D, cami)
    capa = Image.new('RGB', (W, H), FONS_NIT)
    d = ImageDraw.Draw(capa)
    X, Y = eixos(d, 190, W - MARGE, 890, 1500, vmax, 1000)
    d.text((MARGE, 1590), 'Km² de neu al Pirineu català, setmana a setmana', font=T(40, 600), fill=NIT[2])

    def cel(clau):
        def f(d):
            if clau == 'ara':
                return xifra('Aquest hivern', S[ara][-1][1], 'a la imatge del %s' % I.dllarga(D.img, False))(d)
            titol(d, MARGE, 236, ['Cap hivern és', 'igual que un altre'], 120, NEU)
            if clau:
                d.text((MARGE, 494), 'Hivern %s' % I.temporada('%s-11-01' % clau), font=T(78, 700), fill=NIT[2])
        return f
    fets = 0
    for n in range(FPS * 13):
        t = n / FPS
        k = int(len(anys) * V.ease((t + .5) / 5.6))
        while fets < k:                              # la que acaba d'entrar, clara; les d'abans, apagades
            if fets:
                ImageDraw.Draw(capa).line([(X(i), Y(q)) for i, q in S[anys[fets - 1]]], fill=(70, 106, 172), width=5, joint='curve')
            fets += 1
        if t > 5.6 and fets == len(anys) and anys:
            ImageDraw.Draw(capa).line([(X(i), Y(q)) for i, q in S[anys[-1]]], fill=(70, 106, 172), width=5, joint='curve')
            fets += 1
        im = capa.copy()
        d = ImageDraw.Draw(im)
        if 0 < k and t <= 5.6:
            d.line([(X(i), Y(q)) for i, q in S[anys[k - 1]]], fill=(190, 214, 250), width=7, joint='curve')
        clau = anys[k - 1] if k and t <= 5.6 else None
        if t >= 6 and S[ara]:
            s = S[ara]
            corba(d, [(X(i), Y(q)) for i, q in s[:max(1, round(len(s) * V.ease((t - 6) / 2.5)))]])
            clau = 'ara'
        v.fotograma(K.posa(im, K(clau, cel(clau))))
    return v.tanca()


def reel_zones(D, cami):
    """Un vol per les set zones, de la més nevada a la menys, sobre la imatge real."""
    m = C.to_mapa(D.rgb())
    zones = sorted([z for z in I.CURT if z in D.z and D.z[z].get('km2') is not None], key=lambda z: -D.z[z]['km2'])
    h = H - Y0
    A, B = m.size
    anells = {z: [[D.xy(la, lo, A, B) for lo, la in r] for r in D.anells(z)] for z in zones}

    def caixa(an):
        xs, ys = [q[0] for r in an for q in r], [q[1] for r in an for q in r]
        w = max((max(xs) - min(xs)) * 1.14, (max(ys) - min(ys)) * 1.5 * W / h, 760)
        return (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2 - w * h / W * .04, w
    tot = (A / 2, B / 2, B * W / h)
    on = {z: caixa(anells[z]) for z in zones}
    v, K = reel(D, cami)

    def vista(c, zona=None, al=1.0):
        cx, cy, w = c
        k = w / W
        x0 = min(max(0, cx - w / 2), A - w)
        y0 = min(max(-Y0 * 0, cy - h * k / 2), B - h * k)
        im = Image.new('RGB', (W, H))
        im.paste(m.transform((W, h), Image.AFFINE, (k, 0, x0, 0, k, y0), Image.BICUBIC), (0, Y0))
        if zona and al > 0:
            ov = Image.new('L', (W, H), 0)
            for r in anells[zona]:
                p = [((x - x0) / k, (y - y0) / k + Y0) for x, y in r]
                ImageDraw.Draw(ov).line(p + [p[0]], fill=int(255 * al), width=7, joint='curve')
            im.paste(NEU, (0, 0), ov)
        return im

    def entre(a, b, t):
        t = V.ease(t)
        return a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] ** (1 - t) * b[2] ** t

    def cel(z):
        zz = D.z[z]
        s = 'El %s %% del terreny' % I.coma(zz['pct_nevat'])
        if zz.get('cota'):
            s += ', neu contínua cap als %s m' % I.num(round(zz['cota'] / 50) * 50)
        return xifra(I.CURT[z], zz['km2'], s)

    def ganxo(d):
        titol(d, MARGE, 240, ['Quina zona del Pirineu', 'té més neu?'], 130, NEU)
        d.text((MARGE, 520), quan(D), font=T(46, 650), fill=NIT[2])
    v.fotograma(K.posa(vista(tot), K('ganxo', ganxo)), round(1.6 * FPS))
    ant, vol = tot, FPS
    for z in zones:
        for f in range(vol):
            u = (f + 1) / vol
            v.fotograma(K.posa(vista(entre(ant, on[z], u), z, V.ease((u - .5) * 2)), K(z, cel(z))))
        v.fotograma(K.posa(vista(on[z], z), K(z, cel(z))), round(1.9 * FPS))
        ant = on[z]
    for f in range(vol):
        v.fotograma(K.posa(vista(entre(ant, tot, (f + 1) / vol)), K('tot', cel_tot(D, zones[0]))))
    v.fotograma(K.posa(vista(tot), K('tot', cel_tot(D, zones[0]))), round(2.5 * FPS))
    return v.tanca()


def cel_tot(D, z1):
    t = D.z[I.TOT]['km2']
    return xifra('Tot el Pirineu català', t, 'El %d %% és %s' % (round(100 * D.z[z1]['km2'] / t), I.de_zona(z1)) if t else None)


# ---------------------------------------------------------------- paquet
class Estil:
    """Les mateixes funcions que fan servir instagram.py, instagram_foto.py i instagram_reels.py, dibuixades amb aquest estil."""
    PORTADA_MS = {'cim': 5500, 'hiverns': 2400, 'cortina': 8000, 'zones': 500}     # fotograma de portada de cada reel
    reel_hiverns, carrusel_zones = staticmethod(reel_hiverns), staticmethod(carrusel_zones)
    reel_cortina, reel_cim = staticmethod(C.reel_cortina), staticmethod(C.reel_cim)
    carrusel_cims, carrusel_hiverns = staticmethod(C.carrusel_cims), staticmethod(C.carrusel_hiverns)

    def __init__(self, D, errors):
        self.D, self.errors = D, errors

    def _anota(self, fitxer, e):
        if e:
            self.errors.setdefault(fitxer, []).extend(dict.fromkeys(e))
        return fitxer

    def post_neu(self, D, out):
        return self._anota('post1_neu_avui.jpg', C.post_neu(self.D, out)), I.text_neu(self.D), ('neu', '#catalunya')

    def post_gruix(self, D, out):
        return (self._anota('post1_gruix_de_neu.jpg', C.post_gruix(self.D, out)), I.text_gruix(self.D, I.estacions_xema(self.D, 5)),
                ('gruix', '#meteocat'))

    def post_sabies(self, D, out, cu):
        return self._anota('post4_sabies_que.jpg', C.post_sabies(self.D, cu, out)), cu['text'], cu['etiquetes']

    def reel_hivern(self, D, cami, a):
        S = V.clares(D, a)
        km = [w['neu_ha'] / 100 for w in S]
        return reel_hivern(D, cami, a), V.text_hivern(D, S, km, km.index(max(km)), I.temporada(S[0]['d'])), ('abansiara', None)

    def reel_zones(self, D, cami):
        zones = sorted([z for z in I.CURT if z in D.z and D.z[z].get('km2') is not None], key=lambda z: -D.z[z]['km2'])
        return reel_zones(D, cami), V.text_zones(D, zones), ('neu', I.LLOC_ZONA.get(zones[0]))

    def reel_mateix_dia(self, D, cami):
        ep = I.epoca(D.img)
        return reel_mateix_dia(D, cami), V.text_mateix_dia(D, ep[0].lower() + ep[1:]), ('abansiara', None)

    def reel_corba(self, D, cami):
        return reel_corba(D, cami), V.text_corba(D), ('abansiara', None)


def _story(funcio, fitxer):
    return lambda self, D, out, *a: self._anota(fitxer, funcio(self.D, out, *a))


for _f, _n in ((story_bon_dia, 'story1_bon_dia'), (story_zona, 'story2_zona_del_dia'), (story_estacions, 'story3_estacions'),
               (story_rutes, 'story3_rutes'), (story_ruta, 'story4_ruta_del_dia'), (story_arxiu, 'story5_arxiu'),
               (story_gruix, 'story6_gruix_de_neu'), (story_cims, 'story6_cims'), (story_joc, 'story7_joc'), (story_resposta, 'story8_resposta')):
    setattr(Estil, _f.__name__, _story(_f, _n + '.jpg'))
