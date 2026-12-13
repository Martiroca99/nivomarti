"""Silueta del Pirineu per al peu de totes les pàgines (img/peu-silueta.svg): la mateixa de la capçalera
(scripts/skyline.py), en tons de nit molt suaus, perquè la pàgina comenci i acabi amb les mateixes muntanyes.
Ús: python xarxes/peu.py (només cal tornar-ho a fer si canvia la silueta de la capçalera)."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from silueta import llegeix_svg, vora_neu  # noqa: E402

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# Opacitat del blau clar de la capçalera (#8fc1ff) per a cada franja (fons, mig, davant) i de la neu dels cims
TONS = [(.07, .22), (.10, .16), (.14, .10)]


def main():
    esc, franges, _ = llegeix_svg()
    y0 = min(min(f['ys']) for f in franges) - 2
    peces = []
    def rel(xs, ys):   # ordres relatives amb enters: el fitxer pesa poc
        ys = [round(y) for y in ys]
        return 'M%d %d l' % (xs[0], ys[0] - y0) + ' '.join('%d %d' % (xs[i] - xs[i - 1], ys[i] - ys[i - 1]) for i in range(1, len(xs))).replace(' -', '-')
    for (op, opn), f in zip(TONS, franges):
        peces.append('<path d="%s V%d H0 Z" fill="#8fc1ff" fill-opacity="%.2f"/>' % (rel(f['xs'], f['ys']), 220 - y0, op))
        vora = [max(v, y) for v, y in zip(vora_neu(f, 2500, esc), f['ys'])]
        xs = f['xs'] + f['xs'][::-1]
        ys = f['ys'] + vora[::-1]
        if any(v - y >= 1 for v, y in zip(vora, f['ys'])):
            peces.append('<path d="%sZ" fill="#fff" fill-opacity="%.2f"/>' % (rel(xs, ys), opn))
    svg = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 %d" preserveAspectRatio="none">%s</svg>\n'
           % (220 - y0, ''.join(peces)))
    with open(os.path.join(ARREL, 'img', 'peu-silueta.svg'), 'w', encoding='utf-8') as fh:
        fh.write(svg)
    print('img/peu-silueta.svg: %d bytes' % len(svg))


if __name__ == '__main__':
    main()
