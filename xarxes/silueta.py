"""Fons de les targetes per a xarxes amb la mateixa silueta real del Pirineu que la capçalera del web.

Llegeix l'SVG de la capçalera d'index.html (scripts/skyline.py: franges de relleu Copernicus GLO-30 vistes des del sud)
i el pinta amb Pillow, amb els colors de nit de la capçalera (scripts/cel.js, paleta NIT) i la neu dels cims fins a
la cota de neu d'avui, amb la mateixa regla que cel.js (vora irregular, més gruix als cims prominents).
Sense Earth Engine ni navegador: només Pillow.

Ús: from silueta import fons; fons(1200, 630, cota=2294, alt=250)
"""
import math
import os
import random
import re

from PIL import Image, ImageDraw, ImageFilter

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# Paleta NIT de scripts/cel.js: cel (dalt -> baix), franges (fons, mig, davant: dalt/baix) i neu
CEL = ['#08162e', '#12345f', '#2f6aa8', '#7fb0de']
FRANGES = [('#8ea8cf', '#5f7fae', .62, .80), ('#5f7fae', '#2f4f7f', .92, .88), ('#3a5a8a', '#1b3459', 1, .90)]
NEU = '#dbe6f7'
TERRA = '#ecf3fa'


def rgb(c):
    return tuple(int(c[i:i + 2], 16) for i in (1, 3, 5))


def llegeix_svg():
    s = open(os.path.join(ARREL, 'index.html'), encoding='utf-8').read()
    svg = re.search(r'<svg class="muntanyes"[^>]*data-esc="([^"]+)"[^>]*>(.*?)</svg>', s, re.S)
    esc = [float(v) for v in svg.group(1).split()]
    franges = []
    for m in re.finditer(r'<path class="sk-f" data-dy="(\d+)" d="M0 \d+ V(-?\d+) l([^VZ]+)', svg.group(2)):
        nums = [int(v) for v in re.findall(r'-?\d+', m.group(3))]
        x, y, xs, ys = 0, int(m.group(2)), [0], [int(m.group(2))]
        for i in range(1, len(nums), 2):
            x += nums[i - 1]
            y += nums[i]
            xs.append(x)
            ys.append(y)
        franges.append({'dy': int(m.group(1)), 'xs': xs, 'ys': ys})
    pp = re.search(r'<path d="M0 \d+ V(-?\d+) l([^VZ]+)V\d+ Z" class="primer-pla"', svg.group(2))
    nums = [int(v) for v in re.findall(r'-?\d+', pp.group(2))]
    x, y, pxs, pys = 0, int(pp.group(1)), [0], [int(pp.group(1))]
    for i in range(1, len(nums), 2):
        x += nums[i - 1]
        y += nums[i]
        pxs.append(x)
        pys.append(y)
    return esc, franges, (pxs, pys)


def llis(v, r):
    n = len(v)
    return [sum(v[max(0, min(n - 1, i + j))] for j in range(-r, r + 1)) / (2 * r + 1) for i in range(n)]


def vora_neu(f, cota, esc):
    """Límit inferior de la neu per a cada punt de la franja (la mateixa regla que scripts/cel.js)."""
    ydez = lambda z: esc[0] + (esc[1] - z) * (esc[2] - esc[0]) / (esc[1] - esc[3]) + f['dy']
    ys, n = f['ys'], len(f['ys'])
    lim, lim0 = ydez(cota), ydez(2500)
    rnd = random.Random(7 + f['dy'])
    s1 = llis([rnd.gauss(0, 3.2) for _ in range(n)], 2)
    s2 = llis([rnd.gauss(0, 2.5) for _ in range(n)], 1)
    ll = llis(ys, 14)
    mes = max(0, lim - lim0)
    mx, base = 34 + 0.5 * mes, 4 + 0.28 * mes
    gruix = llis([max(base, min(mx, 5 + 0.28 * mes + 1.7 * (ll[i] - ys[i]))) + s2[i] for i in range(n)], 2)
    return [max(min(lim + s1[i] * 1.6, ys[i] + gruix[i]), ys[i]) for i in range(n)]


def degradat(w, h, colors, y0=0, y1=None):
    """Degradat vertical (llista de colors a parts iguals) d'una imatge w x h, entre y0 i y1."""
    y1 = h if y1 is None else y1
    col = Image.new('RGB', (1, h))
    cs = [rgb(c) for c in colors]
    for y in range(h):
        t = min(1, max(0, (y - y0) / max(1, y1 - y0))) * (len(cs) - 1)
        i = min(int(t), len(cs) - 2)
        k = t - i
        col.putpixel((0, y), tuple(round(cs[i][j] + (cs[i + 1][j] - cs[i][j]) * k) for j in range(3)))
    return col.resize((w, h))


def fons(w, h, cota=2500, alt=250, terra=TERRA, estels=True, cel_baix=None, font=None, evita=(), escala=1):
    """Cel de nit de la capçalera i, a baix, la silueta real (alçada alt px) amb la neu fins a la cota d'avui.
    escala: la mateixa targeta a més resolució (2 = el doble de píxels, estrelles i etiquetes proporcionals)."""
    S = 2                                       # es pinta al doble i es redueix: vores suaus
    W, H, A = w * S, h * S, alt * S
    esc, franges, (pxs, pys) = llegeix_svg()
    # Cel: els quatre colors de la capçalera de nit, però el clar de l'horitzó just a les carenes
    im = degradat(W, H, CEL[:3] + [cel_baix or CEL[3]], 0, H - int(A * 0.55))
    dr = ImageDraw.Draw(im)
    if estels:
        rnd = random.Random(3)
        for _ in range(int(w * h / 7000 / escala ** 2)):
            x, y = rnd.random() * W, rnd.random() * (H - A) * 0.75
            r = rnd.choice([.8, 1, 1, 1.4]) * S * escala
            a = rnd.uniform(.2, .65) * (1 - y / H)
            c = tuple(round(255 * a + v * (1 - a)) for v in im.getpixel((int(x), int(y))))
            dr.ellipse((x - r, y - r, x + r, y + r), fill=c)
    sx, sy, y0 = W / franges[0]['xs'][-1], A / 220, H - A      # l'amplada de l'SVG (scripts/skyline.py): els noms dels cims van en % d'aquesta amplada
    P = lambda x, y: (x * sx, y0 + y * sy)
    for i, f in enumerate(franges):
        a, b, op, opn = FRANGES[i]
        pts = [P(x, y) for x, y in zip(f['xs'], f['ys'])]
        cos = [P(f['xs'][-1], 220), P(0, 220)]
        mask = Image.new('L', (W, H), 0)
        ImageDraw.Draw(mask).polygon(pts + cos, fill=round(255 * op))
        ytop = int(P(0, min(f['ys']))[1])
        im.paste(degradat(W, H, [a, b], ytop, H), (0, 0), mask)
        vora = vora_neu(f, cota, esc)
        mn = Image.new('L', (W, H), 0)
        ImageDraw.Draw(mn).polygon(pts + [P(x, v) for x, v in zip(f['xs'][::-1], vora[::-1])], fill=round(255 * opn))
        im.paste(Image.new('RGB', (W, H), rgb(NEU)), (0, 0), mn)
    mask = Image.new('L', (W, H), 0)
    ImageDraw.Draw(mask).polygon([P(x, y) for x, y in zip(pxs, pys)] + [P(pxs[-1], 222), P(0, 222)], fill=255)
    im.paste(Image.new('RGB', (W, H), rgb(terra)), (0, 0), mask)
    im = im.resize((w, h), Image.LANCZOS)
    if font:
        etiquetes(im, h - alt, alt, font, evita, escala)
    return im


def etiquetes(im, y0, alt, f, evita=(), k=1):
    """Noms dels cims principals sobre la silueta, com a la capçalera (no els «menor» ni els que toquen una zona a evitar)."""
    s = open(os.path.join(ARREL, 'index.html'), encoding='utf-8').read()
    bloc = re.search(r'<div class="cims-sk"[^>]*>(.*?)</div>', s, re.S).group(1)
    capa = Image.new('RGBA', im.size, (0, 0, 0, 0))
    dr = ImageDraw.Draw(capa)
    w, fets = im.size[0], []
    for cls, left, top, nom in re.findall(r'<span(?: class="([^"]*)")?[^>]*style="left:([\d.]+)%;top:([\d.]+)%">([^<]+)</span>', bloc):
        if 'menor' in cls:
            continue
        nom = nom.replace('&#x27;', "'").replace('&#39;', "'")
        x, y = float(left) / 100 * w, y0 + float(top) / 100 * alt
        tw = dr.textlength(nom, font=f)
        tx = x + 10 * k if 'vora' in cls else x - tw / 2
        caixa = (tx, y - 34 * k, tx + tw, y)
        if any(not (caixa[2] < a or caixa[0] > c or caixa[3] < b or caixa[1] > d) for a, b, c, d in list(evita) + fets):
            continue
        fets.append((caixa[0] - 8 * k, caixa[1], caixa[2] + 8 * k, caixa[3]))     # dos noms no es toquen mai
        dr.line((x, y - 4 * k, x, y - 11 * k), fill=(255, 255, 255, 140), width=k)
        for dx, dy in ((0, 1), (1, 1), (-1, 1)):
            dr.text((tx + dx * k, y - 15 * k + dy * k), nom, font=f, fill=(8, 22, 46, 90), anchor='ls')
        dr.text((tx, y - 15 * k), nom, font=f, fill=(255, 255, 255, 200), anchor='ls')
    im.paste(Image.alpha_composite(im.convert('RGBA'), capa).convert('RGB'))


if __name__ == '__main__':
    fons(1200, 630, 2294).save('/tmp/fons_prova.png')
