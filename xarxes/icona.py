"""Icona de l'app i favicon amb la silueta real del Pirineu de la capçalera (tros de la Pica d'Estats).

Escriu img/app/icona.svg (arrodonida) i img/app/icona-mascara.svg (a sang, per a les icones «maskable»).
Els PNG (192, 512, apple-touch-icon 180, favicon 32) es fan a partir d'aquests SVG amb Playwright
(xarxes/icona_png.js). Sense Earth Engine. Ús: python xarxes/icona.py && node xarxes/icona_png.js
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from silueta import CEL, FRANGES, NEU, TERRA, llegeix_svg, vora_neu  # noqa: E402

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
X0, AMPLE = 505, 230          # tros de la silueta (unitats de l'SVG de la capçalera): Pica d'Estats al mig
Y0, ESC = 210, 2.3            # y de la icona on queda la y=40 de la silueta i escala vertical (més exagerada que la capçalera)
COTA = 2300


def camins():
    esc, franges, (pxs, pys) = llegeix_svg()
    P = lambda x, y: '%.1f %.1f' % ((x - X0) * 512 / AMPLE, Y0 + (y - 40) * ESC)
    dins = lambda xs: [i for i, x in enumerate(xs) if X0 - 10 <= x <= X0 + AMPLE + 10]
    out = []
    for k, f in enumerate(franges):
        idx = dins(f['xs'])
        a, b, op, opn = FRANGES[k]
        ytop = Y0 + (min(f['ys'][i] for i in idx) - 40) * ESC
        out.append('<linearGradient id="f%d" gradientUnits="userSpaceOnUse" x1="0" y1="%.0f" x2="0" y2="512">'
                   '<stop offset="0" stop-color="%s"/><stop offset="1" stop-color="%s"/></linearGradient>' % (k, ytop, a, b))
        cresta = ' L'.join(P(f['xs'][i], f['ys'][i]) for i in idx)
        out.append('<path d="M%s L%s L%s Z" fill="url(#f%d)" fill-opacity="%.2f"/>'
                   % (cresta, P(f['xs'][idx[-1]], 400), P(f['xs'][idx[0]], 400), k, op))
        vora = vora_neu(f, COTA, esc)
        baix = ' L'.join(P(f['xs'][i], vora[i]) for i in reversed(idx))
        out.append('<path d="M%s L%s Z" fill="%s" fill-opacity="%.2f"/>' % (cresta, baix, NEU, opn))
    idx = dins(pxs)
    terra = ' L'.join(P(pxs[i], pys[i] - 34) for i in idx)
    out.append('<path d="M%s L%s L%s Z" fill="%s"/>' % (terra, P(pxs[idx[-1]], 400), P(pxs[idx[0]], 400), TERRA))
    return out


def svg(mascara):
    defs, formes = [], []
    for c in camins():
        (defs if c.startswith('<linearGradient') else formes).append(c)
    rx = '' if mascara else ' rx="104"'
    clip = '' if mascara else ' clip-path="url(#r)"'
    # lluna creixent i uns quants estels, com la capçalera de nit (dins la zona segura de les icones «maskable»)
    lluna = '<path transform="translate(-18 16)" d="M372 118a44 44 0 1 0 38 66a36 36 0 1 1 -38 -66z" fill="#f4f1e4"/>'
    estels = ''.join('<circle cx="%d" cy="%d" r="%.1f" fill="#fff" opacity="%.2f"/>' % e for e in
                     [(126, 112, 5, .9), (196, 74, 3.5, .7), (250, 150, 3, .6), (98, 196, 3, .55), (300, 96, 2.5, .6), (450, 236, 3, .5)])
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">\n<defs>\n'
            '<linearGradient id="c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="%s"/><stop offset=".45" stop-color="%s"/>'
            '<stop offset=".78" stop-color="%s"/><stop offset="1" stop-color="%s"/></linearGradient>\n'
            '<radialGradient id="l" cx=".74" cy=".27" r=".42"><stop offset="0" stop-color="#bedcff" stop-opacity=".26"/>'
            '<stop offset="1" stop-color="#bedcff" stop-opacity="0"/></radialGradient>\n'
            '<clipPath id="r"><rect width="512" height="512"%s/></clipPath>\n%s\n</defs>\n'
            '<g%s><rect width="512" height="512" fill="url(#c)"/><rect width="512" height="512" fill="url(#l)"/>\n%s%s\n%s\n</g>\n</svg>\n'
            % (CEL[0], CEL[1], CEL[2], CEL[3], rx, '\n'.join(defs), clip, estels, lluna, '\n'.join(formes)))


def main():
    for nom, m in (('icona.svg', False), ('icona-mascara.svg', True)):
        with open(os.path.join(ARREL, 'img', 'app', nom), 'w', encoding='utf-8') as fh:
            fh.write(svg(m))
    print('icones SVG fetes')


if __name__ == '__main__':
    main()
