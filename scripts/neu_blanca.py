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

Ús: python scripts/neu_blanca.py   (després d'actualitza_neu.py)
"""
import json
import os

from PIL import Image

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LLUNY_PX_GRAU = 850     # píxels per grau de longitud: 1.500 al Pirineu català. Amb la portada sencera a la vista, cada píxel de la pantalla en
                        # recull entre 1,3 i 2: per sota d'1 es veuria borrós, i a partir de 2 el navegador en fa una de la meitat i també


def blanca(rel):
    """Escriu la versió blanca d'un PNG de paleta. Torna el camí relatiu o None si no es pot."""
    orig = os.path.join(ARREL, rel)
    if not os.path.exists(orig):
        return None
    im = Image.open(orig)
    if im.mode != 'P':
        return None
    pal = im.getpalette()[:768]
    n = len(pal) // 3
    t = im.info.get('transparency')
    if isinstance(t, int):
        alfa = [0 if i == t else 255 for i in range(n)]
    elif isinstance(t, (bytes, bytearray)):
        alfa = [t[i] if i < len(t) else 255 for i in range(n)]
    else:
        alfa = [255] * n
    canvi = False
    for i in range(n):
        r, g, b = pal[i * 3:i * 3 + 3]
        if alfa[i] < 20:
            continue
        if b > 150 and r < 90:                       # neu (mateixa regla que comu.js)
            pal[i * 3:i * 3 + 3] = [255, 255, 255]; alfa[i] = 255; canvi = True
        elif b > 200 and 120 < r < 180:              # clapes
            pal[i * 3:i * 3 + 3] = [255, 255, 255]; alfa[i] = 150; canvi = True
        elif r > 150 and g > 120 and b < 140:        # no vist (núvol o fora de la imatge): sense color, s'hi veu l'ortofoto
            alfa[i] = 0; canvi = True
    if not canvi:
        return None
    im.putpalette(pal)
    im.info['transparency'] = bytes(alfa)
    desti = rel[:-4] + '_blanc.webp'
    im.convert('RGBA').save(os.path.join(ARREL, desti), lossless=True, method=6)
    return desti


def lluny(rel_blanc, limits):
    """Escriu la versió reduïda d'una capa blanca. Torna {'neu_lluny': camí, 'lluny_px': amplada} o {} si no val la pena."""
    if not rel_blanc or not limits:
        return {}
    ample = round((limits[1][1] - limits[0][1]) * LLUNY_PX_GRAU)
    with Image.open(os.path.join(ARREL, rel_blanc)) as im:
        if ample < 1 or ample * 1.5 > im.width:
            return {}
        alfa = im.convert('RGBA').getchannel('A').resize((ample, max(1, round(im.height * ample / im.width))), Image.Resampling.BOX)
    alfa = alfa.point([round(round(v * 31 / 255) * 255 / 31) for v in range(256)])     # 32 graus d'opacitat: no es distingeixen i pesa menys
    petita = Image.new('RGBA', alfa.size, (255, 255, 255, 0))
    petita.putalpha(alfa)
    desti = rel_blanc.replace('_blanc.webp', '_lluny.webp')
    petita.save(os.path.join(ARREL, desti), lossless=True, method=6, exact=True)
    return {'neu_lluny': desti, 'lluny_px': ample}


def main():
    cami = os.path.join(ARREL, 'dades', 'actual.json')
    with open(cami, encoding='utf-8') as f:
        actual = json.load(f)
    capes = (actual.get('mapa') or {}).get('capes')
    if not capes:
        print('Sense capes al mapa: res a fer.')
        return
    for k in ('neu_blanc', 'neu_lluny', 'lluny_px'):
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
