"""Silueta del Pirineu per al giny (widget) d'Android: les mateixes franges reals de la capçalera del web
(xarxes/silueta.py, colors de nit) sobre fons transparent, amb la neu als cims fins a 2500 m.

Ús: python3 android/eines/serra_giny.py  ->  android/app/src/main/res/drawable-nodpi/giny_serra.png
"""
import os
import sys

from PIL import Image, ImageChops, ImageDraw

ARREL = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ARREL, 'xarxes'))
from silueta import FRANGES, NEU, degradat, llegeix_svg, rgb, vora_neu  # noqa: E402

W = 1800                        # prou per a un giny ample en una pantalla xxxhdpi
S = 2                           # es pinta al doble i es redueix: vores suaus


def serra(w=W, cota=2500):
    esc, franges, _ = llegeix_svg()
    top = min(min(f['ys']) for f in franges) - 4
    h = round(w * (220 - top) / 1440)
    Wd, Hd = w * S, h * S
    sx = Wd / 1440
    P = lambda x, y: (x * sx, (y - top) * sx)
    im = Image.new('RGBA', (Wd, Hd), (0, 0, 0, 0))
    for i, f in enumerate(franges):
        a, b, op, opn = FRANGES[i]
        pts = [P(x, y) for x, y in zip(f['xs'], f['ys'])]
        cos = [P(f['xs'][-1], 222), P(0, 222)]
        capa = Image.new('RGBA', (Wd, Hd), (0, 0, 0, 0))
        mask = Image.new('L', (Wd, Hd), 0)
        ImageDraw.Draw(mask).polygon(pts + cos, fill=255)
        ytop = int(P(0, min(f['ys']))[1])
        capa.paste(degradat(Wd, Hd, [a, b], ytop, Hd).convert('RGBA'), (0, 0), mask)
        mn = Image.new('L', (Wd, Hd), 0)
        vora = vora_neu(f, cota, esc)
        ImageDraw.Draw(mn).polygon(pts + [P(x, v) for x, v in zip(f['xs'][::-1], vora[::-1])], fill=round(255 * opn))
        capa.paste(Image.new('RGBA', (Wd, Hd), rgb(NEU) + (255,)), (0, 0), mn)
        # opacitat de la franja (les del fons, més transparents: s'hi veu el cel)
        capa.putalpha(capa.getchannel('A').point(lambda v: round(v * op)))
        im = Image.alpha_composite(im, capa)
    im = im.resize((w, h), Image.LANCZOS)
    # Es fon cap avall (la meitat de baix) perquè les cantonades arrodonides del giny quedin netes a tots els telèfons
    fos = Image.new('L', (1, h))
    for y in range(h):
        t = max(0.0, (y / h - 0.45) / 0.55)
        fos.putpixel((0, y), round(255 * (1 - t) ** 1.6))
    im.putalpha(ImageChops.multiply(im.getchannel('A'), fos.resize((w, h))))
    return im


if __name__ == '__main__':
    desti = os.path.join(ARREL, 'android', 'app', 'src', 'main', 'res', 'drawable-nodpi', 'giny_serra.png')
    os.makedirs(os.path.dirname(desti), exist_ok=True)
    im = serra()
    im.save(desti)
    print(desti, im.size)
