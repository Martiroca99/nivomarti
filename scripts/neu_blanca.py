"""Versió blanca de les capes de neu del mapa (sense Earth Engine).

El mapa de la portada surt sobre l'ortofoto amb la neu en blanc. Fins ara el navegador canviava la paleta del PNG
(comu.js pngNeuBlanca) i això retardava el mapa al mòbil. Aquest script fa el mateix canvi de paleta un cop al dia
(mateixa regla: neu -> blanc opac, clapes -> blanc al 59 %, no vist -> transparent) i desa dades/..._blanc.webp al costat de cada capa.
WebP sense pèrdua: els mateixos píxels que el PNG i un 30 % menys de pes, que a la portada compta quatre vegades (les altres regions).
A dades/actual.json hi afegeix capes.neu_blanc i neu_parts[i].blanc; si no hi són, el navegador fa el canvi com abans.

Versió «lluny» (capes.neu_lluny, 27-12-2026): la mateixa capa blanca reduïda, per a la vista de tot el Pirineu. La sencera fa 3.000
píxels d'ample i a la portada se'n pintaven de 160 a 990: cinc regions eren 320 kB i 95 MB de memòria del mòbil. Totes les regions es
redueixen a la mateixa escala (LLUNY_PX_GRAU) i el mapa passa a la capa sencera així que una hi faria falta (comu.js capaNeu).
Cada píxel és la mitjana dels que ajunta; només és per dibuixar, cap xifra en surt.
  - capes.lluny_parts (29-12-2026): la reduïda, tallada en franges de nord a sud amb els mateixos píxels. És per al mapa d'una altra
    regió: a la portada, en un mòbil, de l'Aragó i de Luchon a Navarra només se'n veu l'extrem de llevant, i se'n baixaven 100 kB.
  - capes.neu_lluny_blau (29-12-2026): la mateixa reducció amb els blaus del mapa topogràfic. Només al Pirineu català, on
    «A la muntanya» s'obre amb la neu blava: sense ella calia baixar i repintar la sencera abans de veure-hi res.

Ús: python scripts/neu_blanca.py   (després d'actualitza_neu.py)
"""
import json
import os

import numpy as np
from PIL import Image

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LLUNY_PX_GRAU = 850     # píxels per grau de longitud: 1.500 al Pirineu català. Amb la portada sencera a la vista, cada píxel de la pantalla en
                        # recull entre 1,3 i 2: per sota d'1 es veuria borrós, i a partir de 2 el navegador en fa una de la meitat i també
FRANJA_PX = 440         # amplada aproximada de cada franja: més estretes, més peticions; més amples, més neu que no es veu
NEU, CLAPES = 1, 2      # classes de tipus()


def tipus(r, g, b, alfa):
    """Què vol dir un color de la capa de neu (mateixa regla que comu.js): NEU, CLAPES, 'no vist' o None."""
    if alfa < 20:
        return None
    if b > 150 and r < 90:
        return NEU
    if b > 200 and 120 < r < 180:
        return CLAPES
    if r > 150 and g > 120 and b < 140:          # núvol o fora de la imatge
        return 'no vist'
    return None


def paleta(im):
    """Colors i opacitats d'una imatge de paleta: ([r, g, b, r, g, b...], [alfa...])."""
    pal = im.getpalette()[:768]
    n = len(pal) // 3
    t = im.info.get('transparency')
    if isinstance(t, int):
        return pal, [0 if i == t else 255 for i in range(n)]
    if isinstance(t, (bytes, bytearray)):
        return pal, [t[i] if i < len(t) else 255 for i in range(n)]
    return pal, [255] * n


def blanca(rel):
    """Escriu la versió blanca d'un PNG de paleta. Torna el camí relatiu o None si no es pot."""
    orig = os.path.join(ARREL, rel)
    if not os.path.exists(orig):
        return None
    im = Image.open(orig)
    if im.mode != 'P':
        return None
    pal, alfa = paleta(im)
    canvi = False
    for i in range(len(alfa)):
        t = tipus(*pal[i * 3:i * 3 + 3], alfa[i])
        if t in (NEU, CLAPES):
            pal[i * 3:i * 3 + 3] = [255, 255, 255]; alfa[i] = 255 if t == NEU else 150; canvi = True
        elif t == 'no vist':                         # sense color: s'hi veu l'ortofoto
            alfa[i] = 0; canvi = True
    if not canvi:
        return None
    im.putpalette(pal)
    im.info['transparency'] = bytes(alfa)
    desti = rel[:-4] + '_blanc.webp'
    im.convert('RGBA').save(os.path.join(ARREL, desti), lossless=True, method=6)
    return desti


def graus(alfa):
    """32 graus d'opacitat (0 a 255): no es distingeixen de 256 i pesa menys."""
    return alfa.point([round(round(v * 31 / 255) * 255 / 31) for v in range(256)])


def lluny(rel_blanc, limits):
    """Escriu les versions reduïdes d'una capa blanca. Torna {'neu_lluny': camí, 'lluny_px': amplada, ...} o {} si no val la pena."""
    if not rel_blanc or not limits:
        return {}
    ample = round((limits[1][1] - limits[0][1]) * LLUNY_PX_GRAU)
    with Image.open(os.path.join(ARREL, rel_blanc)) as im:
        if ample < 1 or ample * 1.5 > im.width:
            return {}
        mida = (ample, max(1, round(im.height * ample / im.width)))
        alfa = graus(im.convert('RGBA').getchannel('A').resize(mida, Image.Resampling.BOX))
    petita = Image.new('RGBA', mida, (255, 255, 255, 0))
    petita.putalpha(alfa)
    desti = rel_blanc.replace('_blanc.webp', '_lluny.webp')
    petita.save(os.path.join(ARREL, desti), lossless=True, method=6, exact=True)
    surt = {'neu_lluny': desti, 'lluny_px': ample}
    n = round(ample / FRANJA_PX)
    if n > 1:
        (s, w), (nord, e) = limits
        talls = [round(ample * k / n) for k in range(n + 1)]
        lon = [w + (e - w) * x / ample for x in talls]
        surt['lluny_parts'] = []
        for k in range(n):
            f = desti[:-5] + '_%d.webp' % k
            petita.crop((talls[k], 0, talls[k + 1], mida[1])).save(os.path.join(ARREL, f), lossless=True, method=6, exact=True)
            surt['lluny_parts'].append({'fitxer': f, 'limits': [[s, lon[k]], [nord, lon[k + 1]]]})
    if os.path.exists(os.path.join(ARREL, 'muntanya.html')):       # només al Pirineu català
        blau = lluny_blau(rel_blanc.replace('_blanc.webp', '.png'), mida)
        if blau:
            surt['neu_lluny_blau'] = blau
    return surt


def lluny_blau(rel, mida):
    """Escriu la capa de colors (PNG de paleta) reduïda a «mida», sense els llocs que no es veien. Torna el camí o None."""
    with Image.open(os.path.join(ARREL, rel)) as im:
        if im.mode != 'P':
            return None
        pal, alfa = paleta(im)
        idx, cobert, color = np.asarray(im), np.zeros(mida[::-1]), np.zeros(mida[::-1] + (3,))
    for i in range(len(alfa)):
        rgb = pal[i * 3:i * 3 + 3]
        if tipus(*rgb, alfa[i]) not in (NEU, CLAPES):
            continue
        part = np.asarray(Image.fromarray(np.where(idx == i, 255, 0).astype('uint8')).resize(mida, Image.Resampling.BOX)) * (alfa[i] / 255)
        cobert += part
        color += part[..., None] * rgb
    # El color és el de la barreja de neu i clapes; l'opacitat, la part coberta
    a = np.asarray(graus(Image.fromarray(np.clip(cobert.round(), 0, 255).astype('uint8'))))
    color = np.where(a[..., None] > 0, color / np.maximum(cobert, 1)[..., None], 0)
    desti = rel[:-4] + '_lluny_blau.webp'
    Image.fromarray(np.dstack([color.round(), a]).astype('uint8')).save(os.path.join(ARREL, desti), lossless=True, method=6)
    return desti


def main():
    cami = os.path.join(ARREL, 'dades', 'actual.json')
    with open(cami, encoding='utf-8') as f:
        actual = json.load(f)
    capes = (actual.get('mapa') or {}).get('capes')
    if not capes:
        print('Sense capes al mapa: res a fer.')
        return
    for k in ('neu_blanc', 'neu_lluny', 'lluny_px', 'lluny_parts', 'neu_lluny_blau'):
        capes.pop(k, None)
    b = blanca(capes.get('neu', ''))
    if b:
        capes['neu_blanc'] = b
        capes.update(lluny(b, actual['mapa'].get('limits')))
    for p in capes.get('neu_parts') or []:
        p.pop('blanc', None)
        bp = blanca(p.get('fitxer', ''))
        if bp:
            p['blanc'] = bp
    with open(cami, 'w', encoding='utf-8') as f:
        json.dump(actual, f, ensure_ascii=False, separators=(',', ':'))
    print('Capes blanques:', b, sum(1 for p in capes.get('neu_parts') or [] if p.get('blanc')), 'peces')


if __name__ == '__main__':
    main()
