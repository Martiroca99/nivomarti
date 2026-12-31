"""Story diària per a Instagram (1080×1920) amb les xifres i el mapa de l'última imatge.

Genera img/story.jpg (català), img/story_es.jpg i img/story_en.jpg. No fa cap crida a Earth Engine:
llegeix dades/actual.json, dades/serie.json, el mapa de la portada en alta resolució (dades/mapa_rgb.jpg, la imatge
Sentinel-2 en color real de 3000 px, amb la neu detectada en blanc de dades/mapa_neu_capa.png i les zones de
dades/zones.geojson, com el mapa de la portada amb la neu blanca i l'exterior enfosquit) i dades/records.json (xarxes/records.py). Les xifres són exactament les de la portada i la targeta (targeta.py).
Estil de les stories del web: nit blava amb estrelles, muntanyes de la capçalera (index.html), Inter.
Tot es dibuixa al doble de mida i es redueix al final, perquè les vores quedin nítides.

Ús: python xarxes/story.py   (després de targeta.py i records.py)
"""
import json
import math
import os
import random
import re
import sys

from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from targeta import ZONA, font, logo, num, del_dia, respecte_habitual, posicio, text_posicio, mostra_cota, amb_reserva  # noqa: E402
import nota_est  # noqa: E402
import franges_ha  # noqa: E402  (de scripts/: el camí l'afegeix targeta.py, que ha d'anar abans)
from serie_s2 import km2  # noqa: E402

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W, H, S = 1080, 1920, 2           # mida final i factor de supermostreig
ZONES_CURT = {
    'Aran - Franja Nord de la Pallaresa': 'Aran', 'Ribagorçana - Vall Fosca': 'Ribagorçana', 'Pallaresa': 'Pallaresa',
    'Perafita - Puigpedrós': 'Perafita-Puigpedrós', 'Vessant Nord del Cadí - Moixeró': 'Cadí-Moixeró',
    'Ter - Freser': 'Ter-Freser', 'Prepirineu': 'Prepirineu',
}
TXT = {
    'ca': {'marca': 'La neu en xifres', 'ull': 'La neu al Pirineu', 'img': 'Imatge Sentinel-2 del {d}',
           'neu': 'de neu · el {p} % del terreny per sobre dels 1.000 m', 'hab': "de l'habitual", 'temp': 'temporades, de més a menys neu', 'cota': 'cota de neu',
           'sobre': 'per sobre', 'sota': 'per sota', 'dins': 'dins la mitjana', 'nocota': 'poca neu per calcular-la', 'inici': 'on comença la neu', 'nocota_v': 'Poca neu',
           'mapa': 'Neu vista pel satèl·lit · zones nivològiques', 'zones': 'On n\'hi ha més', 'record': 'Destacat',
           'web': 'laneuenxifres.cat'},
    'es': {'marca': 'La nieve en cifras', 'ull': 'La nieve en el Pirineo', 'img': 'Imagen Sentinel-2 del {d}',
           'neu': 'de nieve · el {p} % del terreno sobre 1.000\u00a0m', 'hab': 'de lo habitual', 'temp': 'temporadas, de más a menos nieve', 'cota': 'cota de nieve',
           'sobre': 'por encima', 'sota': 'por debajo', 'dins': 'dentro de la media', 'nocota': 'poca nieve para calcularla', 'inici': 'donde empieza la nieve', 'nocota_v': 'Poca nieve',
           'mapa': 'Nieve vista por el satélite · zonas nivológicas', 'zones': 'Dónde hay más', 'record': 'Destacado',
           'web': 'laneuenxifres.cat/es'},
    'en': {'marca': 'Snow in Numbers', 'ull': 'Snow in the Pyrenees', 'img': 'Sentinel-2 image from {d}',
           'neu': 'of snow · {p} % of the terrain above 1,000 m', 'hab': 'of normal', 'temp': 'seasons, most to least snow', 'cota': 'snow line',
           'sobre': 'above', 'sota': 'below', 'dins': 'within the usual range', 'nocota': 'too little snow', 'inici': 'where snow starts', 'nocota_v': 'Little snow',
           'mapa': 'Snow seen by the satellite · snow zones', 'zones': 'Where there is most', 'record': 'Highlight',
           'web': 'laneuenxifres.cat/en'},
}
BLANC, SUAU, BLAU_CLAR, NAVY = (255, 255, 255), (219, 231, 247), (156, 196, 255), (11, 46, 94)


def f(pes, mida):
    return font(pes, mida * S)


def pct1(n, ll):
    """El % nevat amb els mateixos decimals que la portada i la targeta (14,2 %)."""
    return str(n) if ll == 'en' else str(n).replace('.', ',')


def dec(n, ll):
    s = f'{n:.0f}' if n >= 10 else f'{n:.1f}'
    return s if ll == 'en' else s.replace('.', ',')


# ---------------------------------------------------------------- fons
def fons():
    w, h = W * S, H * S
    parades = [(0, (11, 26, 54)), (.38, (27, 58, 107)), (.70, (43, 98, 164)), (1, (122, 174, 224))]
    col = Image.new('RGB', (1, h))
    for y in range(h):
        t = y / (h - 1)
        for (t0, c0), (t1, c1) in zip(parades, parades[1:]):
            if t <= t1:
                k = (t - t0) / (t1 - t0)
                col.putpixel((0, y), tuple(round(a + (b - a) * k) for a, b in zip(c0, c1)))
                break
    im = col.resize((w, h)).convert('RGBA')
    # resplendor suau a dalt a la dreta (com el radial-gradient de les stories)
    llum = Image.new('L', (w, h), 0)
    ImageDraw.Draw(llum).ellipse([860 * S - 700 * S, 260 * S - 520 * S, 860 * S + 700 * S, 260 * S + 520 * S], fill=70)
    llum = llum.filter(ImageFilter.GaussianBlur(160 * S))
    im = Image.composite(Image.new('RGBA', (w, h), (120, 150, 200, 255)), im, llum)
    # estrelles (sempre les mateixes)
    dr = ImageDraw.Draw(im, 'RGBA')
    rnd = random.Random(7)
    for _ in range(60):       # només on no hi ha text: franja de dalt i costat dret de la xifra gran
        x, y, r = rnd.uniform(0, w), rnd.uniform(0, 120 * S), rnd.uniform(1.0, 2.6) * S
        if rnd.random() < .55:
            x, y = rnd.uniform(700 * S, w), rnd.uniform(180 * S, 540 * S)
            if y < 340 * S:
                continue
        dr.ellipse([x - r, y - r, x + r, y + r], fill=(255, 255, 255, rnd.randint(60, 150)))
    return im


def camins(d):
    """Llista de polígons d'un camí SVG amb ordres M, L, H, V i Z (absolutes o relatives)."""
    pols, cur = [], []
    x = y = 0.0
    for cmd, xs in re.findall(r'([MmLlHhVvZz])([^MmLlHhVvZz]*)', d):
        nums = [float(v) for v in re.findall(r'-?\d*\.?\d+(?:e-?\d+)?', xs)]
        rel = cmd.islower()
        c = cmd.upper()
        if c == 'Z':
            if cur:
                pols.append(cur)
            cur = []
            continue
        if c in 'ML':
            for k, (a, b) in enumerate(zip(nums[0::2], nums[1::2])):
                x, y = (x + a, y + b) if rel else (a, b)
                if c == 'M' and k == 0:
                    if cur:
                        pols.append(cur)
                    cur = []
                cur.append((x, y))
        elif c == 'H':
            for a in nums:
                x = x + a if rel else a
                cur.append((x, y))
        elif c == 'V':
            for b in nums:
                y = y + b if rel else b
                cur.append((x, y))
    if cur:
        pols.append(cur)
    return pols


def inici_neu(z):
    """«On comença la neu» de la portada (scripts/franges_ha.py), o None."""
    return franges_ha.inici(z['perfil']) if z.get('perfil') else None


def muntanyes(im, y0, alt, cota=None):
    """Les muntanyes de la capçalera del web (index.html), estirades a l'amplada de la story,
    amb la neu dels cims fins a la cota d'avui (la mateixa regla que la capçalera, xarxes/silueta.py)."""
    svg = re.search(r'<svg class="muntanyes".*?</svg>', open(os.path.join(ARREL, 'index.html'), encoding='utf-8').read(), re.S).group()
    if cota:
        from silueta import llegeix_svg, vora_neu
        esc, franges, _ = llegeix_svg()
        def neu_avui(m):
            fr = franges[int(m.group(1))]
            vora = vora_neu(fr, cota, esc)
            d = 'M' + ' L'.join('%d %d' % (x, y) for x, y in zip(fr['xs'], fr['ys'])) + ' L' + \
                ' L'.join('%d %.1f' % (x, v) for x, v in zip(fr['xs'][::-1], vora[::-1])) + ' Z'
            return '<path class="sk-neu" data-f="%s" d="%s"' % (m.group(1), d)
        svg = re.sub(r'<path class="sk-neu" data-f="(\d+)" d="[^"]*"', neu_avui, svg)
    clips = {m.group(1): m.group(2) for m in re.finditer(r'<clipPath id="([^"]+)"><path d="([^"]+)"/></clipPath>', svg)}
    cos = re.sub(r'<clipPath.*?</clipPath>', '', svg, flags=re.S)
    w = W * S
    sx, sy = w / 1440, alt * S / 220

    def mascara(d):
        m = Image.new('L', im.size, 0)
        dm = ImageDraw.Draw(m)
        for p in camins(d):
            dm.polygon([(x * sx, y0 * S + y * sy) for x, y in p], fill=255)
        return m
    def hex_rgb(c):
        # '#abc123' o 'var(--x,#abc123)' (els colors de la capçalera són variables CSS amb valor per defecte)
        c = re.search(r'#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b', c).group(1)
        if len(c) == 3:
            c = ''.join(x * 2 for x in c)
        return tuple(int(c[k:k + 2], 16) for k in (0, 2, 4))

    # Degradats verticals (linearGradient amb userSpaceOnUse): id -> (y1, y2, color de dalt, color de baix)
    degradats = {}
    for g in re.finditer(r'<linearGradient id="([^"]+)"([^>]*)>(.*?)</linearGradient>', svg, re.S):
        at = dict(re.findall(r'([\w-]+)="([^"]*)"', g.group(2)))
        stops = re.findall(r'stop-color:([^;"]+)', g.group(3))
        if len(stops) >= 2:
            degradats[g.group(1)] = (float(at.get('y1', 0)), float(at.get('y2', 220)), hex_rgb(stops[0]), hex_rgb(stops[-1]))

    def capa_degradat(y1, y2, c0, c1):
        col = Image.new('RGB', (1, im.size[1]))
        for y in range(im.size[1]):
            t = min(1, max(0, ((y - y0 * S) / sy - y1) / max(1, y2 - y1)))
            col.putpixel((0, y), tuple(round(a + (b - a) * t) for a, b in zip(c0, c1)))
        return col.resize(im.size).convert('RGBA')

    for m in re.finditer(r'<path ([^>]*?)/?>', cos):
        at = dict(re.findall(r'([\w-]+)="([^"]*)"', m.group(1)))
        fill = at.get('fill') or (re.search(r'fill:([^;]+)', at.get('style', '')) or [None, None])[1]
        if not fill or fill.strip() == 'none' or 'd' not in at:
            continue
        a = float(at.get('fill-opacity', 1))
        forma = mascara(at['d'])
        cl = re.search(r'url\(#([^)]+)\)', at.get('clip-path', ''))
        if cl and cl.group(1) in clips:
            forma = ImageChops.multiply(forma, mascara(clips[cl.group(1)]))
        gr = re.match(r'url\(#([^)]+)\)', fill)
        if gr:
            if gr.group(1) not in degradats:
                continue
            capa = capa_degradat(*degradats[gr.group(1)])
        else:
            capa = Image.new('RGBA', im.size, hex_rgb(fill) + (0,))
        capa.putalpha(forma.point(lambda v: round(v * a)))
        im.alpha_composite(capa)


# ---------------------------------------------------------------- peces
def caixa(im, xy, radi, ple, vora=None, ombra=0):
    x0, y0, x1, y1 = [v * S for v in xy]
    if ombra:
        o = Image.new('RGBA', im.size, (0, 0, 0, 0))
        ImageDraw.Draw(o).rounded_rectangle([x0, y0 + ombra * S * .4, x1, y1 + ombra * S * .4], radi * S, fill=(5, 20, 50, 110))
        im.alpha_composite(o.filter(ImageFilter.GaussianBlur(ombra * S)))
    c = Image.new('RGBA', im.size, (0, 0, 0, 0))
    ImageDraw.Draw(c).rounded_rectangle([x0, y0, x1, y1], radi * S, fill=ple, outline=vora, width=2 * S if vora else 0)
    im.alpha_composite(c)


def text(dr, xy, t, fnt, fill, anchor='la', espai=0):
    x, y = xy[0] * S, xy[1] * S
    if not espai:
        dr.text((x, y), t, font=fnt, fill=fill, anchor=anchor)
        return dr.textlength(t, font=fnt) / S
    for ch in t:                      # lletres espaiades (com l'eyebrow de les stories)
        dr.text((x, y), ch, font=fnt, fill=fill, anchor=anchor)
        x += dr.textlength(ch, font=fnt) + espai * S
    return (x / S) - xy[0]


def parteix(dr, t, fnt, ample):
    """Parteix un text en línies que caben en `ample` píxels (finals)."""
    linies, ara = [], ''
    for p in t.split(' '):       # l'espai fix no es parteix: «1.000 m» va sencer
        prova = (ara + ' ' + p).strip()
        if dr.textlength(prova, font=fnt) / S <= ample or not ara:
            ara = prova
        else:
            linies.append(ara)
            ara = p
    return linies + ([ara] if ara else [])


def sense_html(t):
    return re.sub(r'<[^>]+>', '', t)


# ---------------------------------------------------------------- story
def mapa_hd(act):
    """Mapa d'avui en alta resolució: la imatge Sentinel-2 en color real (3000 px), la neu detectada en blanc
    (la mateixa capa que la portada: neu opaca, clapes mig transparents) i, fora de les zones, enfosquit (com la portada)."""
    (la0, lo0), (la1, lo1) = act['mapa']['limits']
    rgb = Image.open(os.path.join(ARREL, 'dades', 'mapa_rgb.jpg')).convert('RGB')
    w, h = rgb.size
    merc = lambda la: math.log(math.tan(math.pi / 4 + math.radians(la) / 2))     # capes de Leaflet: Web Mercator
    y0, y1 = merc(la1), merc(la0)
    px = lambda lo, la: ((lo - lo0) / (lo1 - lo0) * w, (y0 - merc(la)) / (y0 - y1) * h)
    r, g, b = rgb.split()      # on no arriba la passada del satèl·lit la foto és negra: es pinta del blau del fons, no de negre
    buit = ImageChops.lighter(ImageChops.lighter(r, g), b).point(lambda v: 255 if v < 3 else 0).filter(ImageFilter.MinFilter(9)).filter(ImageFilter.MaxFilter(13))
    base = ImageEnhance.Brightness(ImageEnhance.Color(rgb).enhance(0.85)).enhance(0.78)
    base.paste((22, 46, 88), (0, 0), buit)
    capa = Image.open(os.path.join(ARREL, 'dades', 'mapa_neu_capa.png'))
    if capa.size == base.size and capa.mode == 'P':
        alfa = capa.point([150, 255] + [0] * 254, 'L')       # índex 0 = clapes, 1 = neu, 2 = transparent
        base.paste(Image.new('RGB', base.size, BLANC), (0, 0), alfa)
    zones = json.load(open(os.path.join(ARREL, 'dades', 'zones.geojson'), encoding='utf-8'))
    dins = Image.new('L', base.size, 0)
    dm, vores = ImageDraw.Draw(dins), []
    for ft in zones['features']:
        g = ft['geometry']
        for pol in (g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]):
            anell = [px(*c[:2]) for c in pol[0]]
            vores.append(anell)
            dm.polygon(anell, fill=255)
            for forat in pol[1:]:
                dm.polygon([px(*c[:2]) for c in forat], fill=0)
    fora = Image.blend(base, Image.new('RGB', base.size, (10, 24, 48)), 0.55)
    out = Image.composite(base, fora, dins)
    dl = ImageDraw.Draw(out, 'RGBA')
    for anell in vores:
        dl.line(anell + [anell[0]], fill=(255, 255, 255, 170), width=max(2, round(w / 1000)), joint='curve')
    x0, y0, x1, y1 = dins.getbbox()      # només les zones, amb un marge: el mapa es veu més gran
    mg = round(w * 0.02)
    return out.crop((max(0, x0 - mg), max(0, y0 - mg), min(w, x1 + mg), min(h, y1 + mg)))


def pinta(ll, act, hab, terc, mapa, recs, base):
    t = TXT[ll]
    z = act['zones'][ZONA]
    im = base.copy()
    dr = ImageDraw.Draw(im)
    X0, X1 = 80, W - 80

    # capçalera
    logo(im, X0 * S, 150 * S, 64 * S)
    text(dr, (X0 + 82, 150), t['marca'], f('b', 34), BLANC, 'lm')
    text(dr, (X1, 150), 'Copernicus Sentinel-2', f('m', 26), SUAU, 'rm')

    text(dr, (X0, 250), t['ull'].upper(), f('b', 30), BLAU_CLAR, espai=4)
    n = nota_est.nota(act, ll)
    quan = amb_reserva(del_dia(t['img'], act['data'], ll), act, ll) + (' (%s)' % n['curta'] if n else '')
    mida = 36
    while mida > 24 and dr.textlength(quan, font=f('m', mida)) / S > X1 - X0:
        mida -= 1
    text(dr, (X0, 302), quan, f('m', mida), SUAU)

    # xifra gran
    km2 = num(z['neu_est_ha'] / 100, ll)
    w = text(dr, (X0 - 6, 360), km2, f('b', 190), BLANC)
    text(dr, (X0 + w + 18, 498), 'km²', f('b', 70), BLANC, 'ls')
    for k, lin in enumerate(parteix(dr, t['neu'].format(p=pct1(z['pct_nevat'], ll)), f('m', 36), X1 - X0)):
        text(dr, (X0, 590 + k * 48), lin, f('m', 36), SUAU)

    # dues fitxes: % de l'habitual i cota (les mateixes regles que la portada)
    y = 672
    fitxes = []
    p = (act.get('posicions') or {}).get(ZONA)
    if p:      # la posició entre temporades va davant; el % de l'habitual, a la segona línia
        fitxes.append((text_posicio(p, ll), t['temp'], f"{hab} % {t['hab']}" if hab is not None else ''))
    elif hab is not None:
        lo, hi = terc if terc else (85, 115)
        estat = t['sobre'] if hab > hi else t['sota'] if hab < lo else t['dins']
        fitxes.append((f'{hab} %', t['hab'], estat))
    if mostra_cota(z) and z.get('cota'):
        fitxes.append((num(round(z['cota'] / 50) * 50, ll) + ' m', t['cota'], ''))
    elif inici_neu(z) is not None:
        # Sense cota del 50 %: «on comença la neu» (primera franja amb un 20 % nevat), com la rajola de la portada
        fitxes.append(('≈ ' + num(inici_neu(z), ll) + ' m', t['inici'], ''))
    else:
        fitxes.append((t['nocota_v'], t['cota'], ''))
    amp = (X1 - X0 - 24 * (len(fitxes) - 1)) / len(fitxes)
    for k, (v, e, e2) in enumerate(fitxes):
        x = X0 + k * (amp + 24)
        caixa(im, (x, y, x + amp, y + 184), 30, (255, 255, 255, 26), (255, 255, 255, 60))
        dr = ImageDraw.Draw(im)
        text(dr, (x + 34, y + (20 if e2 else 30)), v, f('b', 72 if e2 else 76), BLANC)
        mida = 27
        while mida > 20 and max(dr.textlength(q, font=f('m', mida)) for q in (e, e2)) / S > amp - 60:     # que no surti de la fitxa
            mida -= 1
        if e2:   # dues línies: no hi cap en una (regla de la revisió automàtica)
            text(dr, (x + 36, y + 102), e, f('m', mida), BLAU_CLAR)
            text(dr, (x + 36, y + 135), e2, f('m', mida), BLAU_CLAR)
        else:
            text(dr, (x + 36, y + 124), e, f('m', mida), BLAU_CLAR)

    # destacat: el primer rècord (Sentinel-2 primer) o, si no n'hi ha, les zones amb més neu
    if recs:
        cos = sense_html(recs[0]['text'][ll])
        titol = t['record']
    else:
        noves = nota_est.zones(act)          # cada zona, a la seva última imatge; si no són totes del mateix dia, amb la data
        zs = sorted(((ZONES_CURT[n], v['pct_nevat'], nota_est.dia(act, n)) for n, v in {**act['zones'], **noves}.items()
                     if n in ZONES_CURT and v.get('pct_nevat') is not None), key=lambda p: -p[1])[:3]
        cos = ' · '.join(f'{n} {dec(p, ll)} %' + (f' ({nota_est.curta(d, ll)})' if noves else '') for n, p, d in zs)
        titol = t['zones']
    lins = parteix(dr, cos, f('m', 33), X1 - X0 - 68)
    if len(lins) > 3:                                  # massa llarg: tres línies i punts suspensius, mai una frase tallada
        lins = lins[:3]
        while lins[2] and dr.textlength(lins[2] + ' …', font=f('m', 33)) > (X1 - X0 - 68) * S:
            lins[2] = lins[2].rsplit(' ', 1)[0] if ' ' in lins[2] else ''
        lins[2] = lins[2].rstrip(' ,:;·') + '…'
    alt = 64 + 46 * len(lins) + 22

    # mapa (el de la portada, en alta resolució), a tota l'amplada dels textos i tan alt com hi càpiga sobre el peu (1640 px)
    y, peu_mapa = 884, 50
    mw = X1 - X0
    mh = min(round(mw * mapa.height / mapa.width), 1640 - 20 - alt - peu_mapa - y)
    mw = round(mh * mapa.width / mapa.height)         # si no hi cap a tota l'amplada, és més estret: el mapa sempre sencer
    mx = round((W - mw) / 2)
    m = mapa.resize((mw * S, mh * S), Image.LANCZOS)
    mk = Image.new('L', m.size, 0)
    ImageDraw.Draw(mk).rounded_rectangle([0, 0, m.width - 1, m.height - 1], 26 * S, fill=255)
    im.paste(m, (mx * S, y * S), mk)
    dr = ImageDraw.Draw(im)
    text(dr, (W / 2, y + mh + 26), t['mapa'], f('m', 25), SUAU, 'mm')

    y = y + mh + peu_mapa
    caixa(im, (X0, y, X1, y + alt), 30, (255, 255, 255, 26), (255, 255, 255, 60))
    dr = ImageDraw.Draw(im)
    text(dr, (X0 + 34, y + 28), titol.upper(), f('b', 24), BLAU_CLAR, espai=3)
    for k, lin in enumerate(lins):
        text(dr, (X0 + 34, y + 66 + 46 * k), lin, f('m', 33), BLANC)

    # peu: muntanyes, font i adreça (tot per sobre dels ~1750 px, on Instagram hi posa els seus botons)
    z = act['zones'][ZONA]
    muntanyes(im, 1630, 290, z['cota'] if mostra_cota(z) and z.get('cota') else 3300 if (z.get('pct_nevat') or 0) < 2 else 3100)
    dr = ImageDraw.Draw(im)
    pf = f('b', 34)
    pw = dr.textlength(t['web'], font=pf) / S
    caixa(im, (W / 2 - pw / 2 - 40, 1664, W / 2 + pw / 2 + 40, 1744), 40, NAVY + (255,), ombra=14)
    dr = ImageDraw.Draw(im)
    text(dr, (W / 2, 1704), t['web'], pf, BLANC, 'mm')
    pinta.gran = im          # el llenç gran, per a la revisió automàtica dels textos (xarxes/instagram_revisio.py)
    return im.convert('RGB').resize((W, H), Image.LANCZOS)


def dades_story():
    act = json.load(open(os.path.join(ARREL, 'dades', 'actual.json'), encoding='utf-8'))
    serie = json.load(open(os.path.join(ARREL, 'dades', 'serie.json'), encoding='utf-8'))
    serie['dies'] = [d for d in serie['dies'] if int(d['data'][5:7]) >= 11 or int(d['data'][5:7]) <= 5 or d['data'][5:10] == '06-01']
    hab, terc = respecte_habitual(serie, act['data'])
    act['posicions'] = {ZONA: posicio(serie, act['data'])}
    try:
        rec = json.load(open(os.path.join(ARREL, 'dades', 'records.json'), encoding='utf-8'))
        recs = rec['records'] if rec.get('imatge') == act['data'] else []
    except (OSError, ValueError, KeyError):
        recs = []
    return act, hab, terc, mapa_hd(act), recs


def imatge(ll='ca'):
    """La story d'un idioma, sense desar-la (la fa servir també xarxes/instagram.py)."""
    act, hab, terc, mapa, recs = dades_story()
    return pinta(ll, act, hab, terc, mapa, recs, fons())


def xifres_story(act, hab):
    """Les xifres que la story dibuixa (dades/story.json): xarxes/comprova_story.py i la revisió diària les comparen
    amb dades/avui.json, i el botó «Story» de la portada en fa servir la data i la versió."""
    z = act['zones'][ZONA]
    return {'data': act['data'], 'km2': km2(z['neu_est_ha']) if z.get('neu_est_ha') is not None else None,
            'pct_nevat': z.get('pct_nevat'), 'posicio': (act.get('posicions') or {}).get(ZONA), 'habitual': hab}


def main():
    import hashlib
    act, hab, terc, mapa, recs = dades_story()
    base = fons()
    h = hashlib.sha1()
    for ll, nom in [('ca', 'story.jpg'), ('es', 'story_es.jpg'), ('en', 'story_en.jpg')]:
        cami = os.path.join(ARREL, 'img', nom)
        pinta(ll, act, hab, terc, mapa, recs, base).save(cami, quality=90, optimize=True, progressive=True)
        with open(cami, 'rb') as fh:
            h.update(fh.read())
    # v: canvia cada vegada que canvia la imatge (img/story.jpg?v=…): cap memòria cau ni cap fitxer baixat abans no la pot tapar
    meta = dict(xifres_story(act, hab), v=h.hexdigest()[:10])
    with open(os.path.join(ARREL, 'dades', 'story.json'), 'w', encoding='utf-8') as fh:
        json.dump(meta, fh, ensure_ascii=False)
        fh.write('\n')
    print('Story feta:', act['data'], 'rècords', len(recs), meta)


if __name__ == '__main__':
    main()
