"""Icona de l'app, favicon i insígnia amb el logo d'en Martí (desembre de 2026): lluna, carena nevada i turó fosc.

El dibuix original és un PNG; les formes de xarxes/icona_formes.json en són el calc vectorial (caixa de 512), perquè
la icona es vegi neta a qualsevol mida. Escriu:
  img/app/icona.svg          arrodonida; per sota de 48 px s'acosta a la carena i la lluna i treu els estels
  img/app/icona-mascara.svg  a sang, per a les icones «maskable»
  img/app/insignia.svg       una sola tinta, per a la barra d'estat d'Android
Els PNG (web, Android i logos de premsa) es fan a partir d'aquests SVG amb Playwright.
Ús: python xarxes/icona.py && node xarxes/icona_png.js
"""
import json
import math
import os

AQUI = os.path.dirname(os.path.abspath(__file__))
APP = os.path.join(os.path.dirname(AQUI), 'img', 'app')
with open(os.path.join(AQUI, 'icona_formes.json'), encoding='utf-8') as fh:
    F = json.load(fh)

CEL = [(0, '#03143c'), (.096, '#04143f'), (.191, '#041745'), (.287, '#041a51'), (.383, '#051f5d'), (.447, '#072464'),
       (.51, '#0a2b71'), (.558, '#0b317c'), (.606, '#0c3686'), (.638, '#0c3a8c')]
LLUNA, NEU, OMBRA, COS, TURO, ESTEL = '#fdf5e0', '#fdf9f2', '#b7cfee', '#3261a0', '#082252', '#fdf7e9'
# Mides petites: tros de 330 unitats amb el cim i la lluna, sense estels
PETITA = 'scale(1.5515) translate(-110px,-78px)'
MIDA_PETITA = 48


def dibuix():
    """Tot el dibuix sense retallar, en la caixa de 512."""
    d = F['despl']   # el calc es va fer amb un marge al voltant
    cami = lambda color, nom: '<path fill="%s" d="%s"/>' % (color, F[nom])
    estels = ''.join('<circle cx="%g" cy="%g" r="%g"/>' % tuple(e) for e in F['estels'])
    return ('<path fill="url(#c)" d="M0 0h512v512H0z"/><path fill="url(#l)" d="M0 0h512v512H0z"/>\n'
            '<g class="estels" fill="%s">%s</g>\n<g transform="translate(-%g -%g)">%s</g>'
            % (ESTEL, estels, d, d, '\n'.join([cami(LLUNA, 'lluna'), cami(NEU, 'carena'), cami(OMBRA, 'ombra'),
                                               cami(COS, 'cos'), cami(NEU, 'neu_turo'), cami(TURO, 'turo')])))


def svg(mascara=False):
    cel = ''.join('<stop offset="%g" stop-color="%s"/>' % s for s in CEL)
    # halo de la lluna: campana de Gauss que arriba a zero a la vora
    halo = ''.join('<stop offset="%g" stop-color="#9bc9b9" stop-opacity="%.3f"/>'
                   % (t, .185 * (math.exp(-(3 * t) ** 2 / 2) - math.exp(-4.5))) for t in (0, .15, .3, .45, .6, .75, .9, 1))
    estil = '' if mascara else ('<style>@media (max-width:%dpx){.estels{display:none}.d{transform:%s}}</style>\n' % (MIDA_PETITA, PETITA))
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">\n%s<defs>'
            '<linearGradient id="c" x1="0" y1="0" x2="0" y2="1">%s</linearGradient>\n'
            '<radialGradient id="l" gradientUnits="userSpaceOnUse" cx="334" cy="173.5" r="152">%s</radialGradient>\n'
            '<clipPath id="r"><rect width="512" height="512"%s/></clipPath></defs>\n'
            '<g clip-path="url(#r)"><g class="d">%s</g></g>\n</svg>\n'
            % (estil, cel, halo, '' if mascara else ' rx="104"', dibuix()))


def insignia():
    """Una sola tinta i poques formes (es veu a 24 px): els dos cims de la carena, la línia de neu i la lluna."""
    d = F['despl']
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="52 52 396 396" width="96" height="96">\n'
            '<defs><mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="512" height="512"><path fill="#fff" d="M0 0h512v512H0z"/>'
            '<path fill="none" stroke="#000" stroke-width="19" stroke-linejoin="round" d="M40 366L128 330L160 350L206 318L246 352L286 312L326 346L460 366"/></mask></defs>\n'
            '<g fill="#fff"><path transform="translate(334 170) scale(1.25) translate(-%g -%g)" d="%s"/>'
            '<path mask="url(#m)" stroke="#fff" stroke-width="8" stroke-linejoin="round" '
            'd="M64 420L140 296L176 262L206 290L228 256L252 238L284 256L436 420Z"/></g>\n</svg>\n'
            % (d + 353, d + 177, F['lluna']))


if __name__ == '__main__':
    for nom, cos in (('icona.svg', svg()), ('icona-mascara.svg', svg(True)), ('insignia.svg', insignia())):
        with open(os.path.join(APP, nom), 'w', encoding='utf-8') as fh:
            fh.write(cos)
        print(nom, len(cos), 'bytes')
