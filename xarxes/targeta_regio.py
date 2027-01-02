"""Targeta per compartir la pàgina d'una altra regió (og:image): img/og/<regió>.jpg, _es i _en.

A l'esquerra, les mateixes xifres que la portada de la regió (<regió>/dades/avui.json); a la dreta, la regió tal com la
veia Sentinel-2 aquell dia, retallada pel límit de les zones. La lletra i les comprovacions són les de
targeta.py: si dos textos es trepitgen o surten del lloc, la targeta no es desa i el programa acaba amb error.

Ús: python xarxes/targeta_regio.py arago            (la fa .github/workflows/andorra.yml)
     python xarxes/targeta_regio.py arago --prova [carpeta]   (casos extrems, sense tocar res del web)
"""
import json
import math
import os
import sys
import tempfile

from PIL import Image, ImageChops, ImageDraw, ImageFilter

import targeta as T
import nota_est  # noqa: E402  (de scripts/: el camí l'afegeix targeta.py)
from targeta import ALT, AMPLE, E, MARGE, e, font

TXT = {
    'ca': {'img': 'Imatge Sentinel-2 del {d}', 'temp': 'temporades, de més a menys neu', 'hab': "de l'habitual per aquesta data", 'cota': 'cota de neu', 'web': 'laneuenxifres.cat/'},
    'es': {'img': 'Imagen Sentinel-2 del {d}', 'temp': 'temporadas, de más a menos nieve', 'hab': 'de lo habitual para esta fecha', 'cota': 'cota de nieve', 'web': 'laneuenxifres.cat/es/'},
    'en': {'img': 'Sentinel-2 image from {d}', 'temp': 'seasons, most to least snow', 'hab': 'of normal for this date', 'cota': 'snow line', 'web': 'laneuenxifres.cat/en/'},
}
PER_SOBRE = {'ca': 'de neu · {p} % per sobre de 1.000 m', 'es': 'de nieve · {p} % por encima de 1.000 m', 'en': 'of snow · {p} % above 1,000 m'}
# De cada regió: el títol, el que diu el % i la superfície total (km²), per als casos extrems
REGIONS = {
    'andorra': ({'ca': 'La neu a Andorra', 'es': 'La nieve en Andorra', 'en': 'Snow in Andorra'},
                {'ca': 'de neu · {p} % del país', 'es': 'de nieve · {p} % del país', 'en': 'of snow · {p} % of the country'}, 467),
    'arago': ({'ca': 'La neu al Pirineu aragonès', 'es': 'La nieve en el Pirineo aragonés', 'en': 'Snow in the Aragonese Pyrenees'}, PER_SOBRE, 2567),
    'luchon-navarra': ({'ca': 'La neu de Luchon a Navarra', 'es': 'La nieve de Luchon a Navarra', 'en': 'Snow from Luchon to Navarre'}, PER_SOBRE, 3340),
    'catalunya-nord-arieja': ({'ca': 'La neu a la Catalunya Nord i l\'Arieja', 'es': 'La nieve en la Cataluña Norte y el Ariège', 'en': 'Snow in Northern Catalonia and Ariège'}, PER_SOBRE, 3587),
}
REGIO = None                   # la tria main()
MAPA = (640, 40, 1120, 530)    # caixa del mapa (punts)
TEXT_MAX = 610                 # els textos no passen d'aquí cap a la dreta (punts)


def dades(*f):
    return os.path.join(T.ARREL, REGIO, 'dades', *f)


def llegeix():
    with open(dades('avui.json'), encoding='utf-8') as f:
        avui = json.load(f)
    with open(dades('actual.json'), encoding='utf-8') as f:
        mapa = json.load(f)['mapa']
    if mapa['data'] != avui['data']:
        raise SystemExit("targeta_regio.py: el mapa és del %s i les xifres del %s" % (mapa['data'], avui['data']))
    return avui, mapa


def fons(mapa):
    """Cel de nit amb la regió a la dreta, vista pel satèl·lit i amb el contorn blanc."""
    dalt, baix = (9, 24, 52), (30, 68, 120)
    im = Image.new('RGB', (1, ALT))
    for y in range(ALT):
        im.putpixel((0, y), tuple(round(a + (b - a) * y / ALT) for a, b in zip(dalt, baix)))
    im = im.resize((AMPLE, ALT))
    foto = Image.open(os.path.join(T.ARREL, REGIO, mapa['capes']['rgb'])).convert('RGB')
    with open(dades('zones.geojson'), encoding='utf-8') as f:
        zones = json.load(f)['features']
    (lat0, lon0), (lat1, lon1) = mapa['limits']
    merc = lambda lat: math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))  # noqa: E731  (els mapes del web són en Mercator)

    def px(p):
        return ((p[0] - lon0) / (lon1 - lon0) * foto.width, (merc(lat1) - merc(p[1])) / (merc(lat1) - merc(lat0)) * foto.height)
    masc = Image.new('L', foto.size, 0)
    dm = ImageDraw.Draw(masc)
    for z in zones:
        g = z['geometry']
        for poli in ([g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']):
            dm.polygon([px(p) for p in poli[0]], fill=255)
            dm.line([px(p) for p in poli[0]], fill=255, width=5)      # sense escletxes entre zones
    # On la passada del satèl·lit no arriba la foto és negra: es deixa del color del cel, amb el contorn
    r, g, b = foto.split()
    foto.paste((26, 50, 94), mask=ImageChops.lighter(ImageChops.lighter(r, g), b).point(lambda v: 255 if v < 3 else 0))
    caixa = masc.getbbox()
    foto, masc = foto.crop(caixa), masc.crop(caixa)
    x0, y0, x1, y1 = (e(v) for v in MAPA)
    k = min((x1 - x0) / foto.width, (y1 - y0) / foto.height)
    mida = (round(foto.width * k), round(foto.height * k))
    foto, masc = foto.resize(mida, Image.LANCZOS), masc.resize(mida, Image.LANCZOS)
    on = (x0 + (x1 - x0 - mida[0]) // 2, y0 + (y1 - y0 - mida[1]) // 2)
    vora = Image.new('L', im.size, 0)
    vora.paste(masc, on)
    fosc = im.copy()
    im.paste((255, 255, 255), (0, 0), vora.filter(ImageFilter.MaxFilter(7)))
    im.paste(fosc, (0, 0), vora)          # on la passada no arriba, el fons de la targeta en lloc d'un tros negre: no s'ha vist
    r, g, b = foto.split()
    vist = ImageChops.lighter(ImageChops.lighter(r, g), b).point(lambda v: 255 if v > 0 else 0)
    im.paste(foto, on, ImageChops.multiply(masc, vist.filter(ImageFilter.MinFilter(3))))
    return im


def pinta(ll, avui, base):
    t, z = TXT[ll], avui['zones'][T.ZONA]
    titol, neu_txt = REGIONS[REGIO][0][ll], REGIONS[REGIO][1][ll]
    im = base.copy()
    dr = ImageDraw.Draw(im)
    reg, x, ample = [], e(MARGE), e(TEXT_MAX - MARGE)
    blanc, suau, neu = (255, 255, 255), (198, 216, 240), (143, 193, 255)
    T.marca(im, dr, reg, x, e(56), ll)
    T.escriu(dr, reg, (x - e(2), e(84)), titol, T.encongeix(dr, titol, 'b', 62, ample), blanc)
    sub = T.del_dia(t['img'], avui['data'], ll)
    T.escriu(dr, reg, (x + e(2), e(166)), sub, T.encongeix(dr, sub, 'm', 25, ample), suau)
    n = nota_est.nota(avui, ll, regio=True)      # les zones que ja tenen una imatge més nova que la del total
    if n and len(n['frase']) > 54:
        n = dict(n, frase={'ca': 'Dades locals més recents fins al ', 'es': 'Datos locales más recientes hasta el ',
                           'en': 'Newer local data through '}[ll] + nota_est.curta(n['data'], ll))
    if n:
        T.escriu(dr, reg, (x + e(2), e(196)), n['frase'], T.encongeix(dr, n['frase'], 'm', 21, ample, 15), suau)
    pct = str(z['pct_nevat']) if ll == 'en' else str(z['pct_nevat']).replace('.', ',')
    files = [(T.num(z['km2'], ll) + ' km²', neu_txt.format(p=pct))]
    if z.get('posicio'):
        files.append((T.text_posicio(z['posicio'], ll), t['temp']))
    if avui.get('habitual') is not None:
        files.append(('%d %%' % avui['habitual'], t['hab']))
    if z.get('cota') and len(files) < 3:
        files.append((T.num(round(z['cota'] / 50) * 50, ll) + ' m', t['cota']))
    y = e(238 if n else 226)
    for v, et in files:
        T.escriu(dr, reg, (x, y), v, T.encongeix(dr, v, 'b', 50, ample), blanc)
        T.escriu(dr, reg, (x + e(2), y + e(60)), et, T.encongeix(dr, et, 'm', 24, ample), neu)
        y += e(106)
    err = ['fora del lloc: «%s»' % s for s, (_, _, x1, y1) in reg if x1 > e(TEXT_MAX) + e(6) or y1 > ALT - e(70)]
    err += [x for x in T.comprova(reg) if not x.startswith('sobre les muntanyes')]    # aquí no n'hi ha
    return T.web(im, t['web'] + REGIO), err


def desa(avui, base, carpeta):
    os.makedirs(carpeta, exist_ok=True)
    errors = []
    for ll in TXT:
        im, err = pinta(ll, avui, base)
        nom = '%s%s.jpg' % (REGIO, '' if ll == 'ca' else '_' + ll)
        errors += [nom + ': ' + x for x in err]
        if not err:
            im.save(os.path.join(carpeta, nom), quality=84, optimize=True, progressive=True)
    return errors


def main():
    global REGIO
    if len(sys.argv) < 2 or sys.argv[1] not in REGIONS:
        raise SystemExit('Digues una regió: ' + ', '.join(REGIONS))
    REGIO = sys.argv[1]
    avui, mapa = llegeix()
    base = fons(mapa)
    if '--prova' in sys.argv:
        i = sys.argv.index('--prova')
        carpeta = sys.argv[i + 1] if len(sys.argv) > i + 1 else tempfile.mkdtemp(prefix='targetes-regio-')
        errors = []
        for nom, hab, canvis in (('avui', avui['habitual'], {}), ('maxims', 1250, {'km2': REGIONS[REGIO][2], 'pct_nevat': 100.0, 'posicio': {'lloc': 28, 'de': 30}}),
                                 ('sense-neu', None, {'km2': 0, 'pct_nevat': 0.0, 'posicio': None}), ('cota', None, {'cota': 2125, 'posicio': None})):
            cas = dict(avui, habitual=hab, zones={T.ZONA: dict(avui['zones'][T.ZONA], **canvis)}, data=avui['data'] if nom == 'avui' else '2027-09-30')
            errors += [nom + ' · ' + x for x in desa(cas, base, os.path.join(carpeta, nom))]
        print('\n'.join(errors) or 'Targeta de %s: cap text trepitjat (%s)' % (REGIO, carpeta))
    else:
        errors = desa(avui, base, os.path.join(T.ARREL, 'img', 'og'))
        print('\n'.join('ERROR (no desada): ' + x for x in errors) or 'Targeta de %s feta: %s' % (REGIO, avui['data']))
    return 1 if errors else 0


if __name__ == '__main__':
    sys.exit(main())
