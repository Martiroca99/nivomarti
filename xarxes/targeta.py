"""Targeta per a xarxes (og:image) amb les xifres de l'última imatge.

Genera img/og.jpg (català), img/og_es.jpg i img/og_en.jpg a partir de
dades/actual.json i dades/serie.json. No fa cap crida a Earth Engine.
També fa una targeta pròpia per a cada pàgina (img/og/<pàgina>.jpg, _es, _en): el títol i la idea
de la pàgina amb una franja de l'última imatge Sentinel-2 (les mateixes xifres que la portada).
També escriu dades/avui.json (uns pocs kB), les xifres d'avui per al widget incrustable (widget.html):
les mateixes que la portada, amb el % respecte a l'habitual calculat aquí una sola vegada.
El fons és el de la capçalera del web (xarxes/silueta.py): cel de nit i la silueta real del Pirineu,
amb la neu dels cims fins a la cota de neu d'avui.

Cada text que es dibuixa queda registrat amb la seva caixa i, abans de desar, comprova() mira que cap text en
trepitgi un altre, ni surti dels marges, ni baixi sobre les muntanyes o l'adreça. Una targeta amb errors no es
desa (es queda la del dia abans) i el programa acaba amb error perquè es vegi a GitHub.

Ús: python xarxes/targeta.py
     python xarxes/targeta.py --prova [carpeta]   (casos extrems en ca/es/en, sense tocar res del web)
"""
import copy
import json
import os
import re
import sys
import tempfile
from datetime import date

from PIL import Image, ImageDraw, ImageFont

from silueta import fons as fons_silueta

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.append(os.path.join(ARREL, 'scripts'))
import nota_est  # noqa: E402
import serie_s2  # noqa: E402
from serie_s2 import dia_temporada as dies_des_1nov, temporada  # noqa: E402

ZONA = "Tota l'àrea"
PAS, N = 1, serie_s2.N_DIES           # un punt per dia de l'1 de nov. a l'1 de juny
MIN_PCT_COTA = serie_s2.MIN_PCT_COTA
mostra_cota = serie_s2.mostra_cota     # la mateixa regla que la portada
# Les targetes es dibuixen en un llenç de 1200 × 630 punts però es desen al doble (2400 × 1260 px): nítides a les
# pantalles retina i a X/LinkedIn, que les mostren grans. Totes les mides de sota són en punts (× E en píxels).
E = 2
AMPLE, ALT = 1200 * E, 630 * E


def e(v):
    return round(v * E)


MARGE = 80                 # marge esquerre i dret dels textos (punts)
TERRA_Y = 366              # a partir d'aquí hi ha les muntanyes i els noms dels cims: cap text més avall
SEP_MIN, SEP_MAX = 44, 90  # espai entre les xifres grans de la targeta de la portada


def escriu(dr, reg, xy, text, f, fill, anchor='la'):
    """Dibuixa un text i en desa la caixa, per poder comprovar després que no en trepitja cap altre."""
    reg.append((text, dr.textbbox(xy, text, font=f, anchor=anchor)))
    dr.text(xy, text, font=f, fill=fill, anchor=anchor)


def logo(im, x, y, mida):
    """El logo del web (img/app/icona-512.png) amb la vora esquerra a x i centrat a l'alçada y. Torna la caixa ocupada."""
    l = Image.open(os.path.join(ARREL, 'img', 'app', 'icona-512.png')).convert('RGBA').resize((mida, mida), Image.LANCZOS)
    on = (round(x), round(y - mida / 2))
    if im.mode == 'RGBA':
        im.alpha_composite(l, on)
    else:
        im.paste(l, on, l)
    return (on[0], on[1], on[0] + mida, on[1] + mida)


def marca(im, dr, reg, x, y, llengua, mida=26):
    """Logo i nom del web en una línia, centrats a l'alçada y (punts del llenç)."""
    caixa = logo(im, x, y, e(mida * 1.6))
    reg.append(('(logo)', caixa))
    escriu(dr, reg, (caixa[2] + e(mida * 0.5), y), TITOL[llengua], font('b', e(mida)), (255, 255, 255), anchor='lm')


def encongeix(dr, text, pes, mida, ample, minim=12):
    """La font més gran (fins a «mida» punts) amb què el text cap en «ample» píxels."""
    f = font(pes, e(mida))
    while dr.textlength(text, font=f) > ample and mida > minim:
        mida -= 1
        f = font(pes, e(mida))
    return f


def comprova(reg, formes=()):
    """Errors de maquetació: text fora dels marges, sobre les muntanyes o trepitjant-ne un altre."""
    err = []
    x_min, x_max = e(MARGE) - e(6), AMPLE - e(MARGE) + e(6)
    for t, (x0, y0, x1, y1) in list(reg) + [('(càpsula)', c) for c in formes]:
        if x0 < x_min or x1 > x_max or y0 < e(20):
            err.append('fora del marge: «%s»' % t)
        if y1 > e(TERRA_Y):
            err.append('sobre les muntanyes: «%s»' % t)
    for i, (t, a) in enumerate(reg):
        for u, b in reg[i + 1:]:
            if min(a[2], b[2]) - max(a[0], b[0]) > 0 and min(a[3], b[3]) - max(a[1], b[1]) > 0:
                err.append('textos trepitjats: «%s» i «%s»' % (t, u))
    return err

MESOS = {
    'ca': ['de gener', 'de febrer', 'de març', "d'abril", 'de maig', 'de juny', 'de juliol', "d'agost",
           'de setembre', "d'octubre", 'de novembre', 'de desembre'],
    'es': ['de enero', 'de febrero', 'de marzo', 'de abril', 'de mayo', 'de junio', 'de julio', 'de agosto',
           'de septiembre', 'de octubre', 'de noviembre', 'de diciembre'],
    'en': ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October',
           'November', 'December'],
}
TXT = {
    'ca': {'sub': 'Pirineu de Catalunya · Sentinel-2', 'img': 'Imatge del {d}',
           'neu': 'superfície nevada', 'hab': "de l'habitual", 'temp': 'temporades, de més a menys neu', 'cota': 'cota de neu',
           'sobre': 'per sobre', 'sota': 'per sota', 'dins': 'dins la mitjana', 'web': 'laneuenxifres.cat'},
    'es': {'sub': 'Pirineo de Cataluña · Sentinel-2', 'img': 'Imagen del {d}',
           'neu': 'superficie nevada', 'hab': 'de lo habitual', 'temp': 'temporadas, de más a menos nieve', 'cota': 'cota de nieve',
           'sobre': 'por encima', 'sota': 'por debajo', 'dins': 'dentro de la media', 'web': 'laneuenxifres.cat/es/'},
    'en': {'sub': 'Catalan Pyrenees · Sentinel-2', 'img': 'Image from {d}',
           'neu': 'snow-covered area', 'hab': 'of normal', 'temp': 'seasons, most to least snow', 'cota': 'snow line',
           'sobre': 'above usual', 'sota': 'below usual', 'dins': 'about usual', 'web': 'laneuenxifres.cat/en/'},
}
TITOL = {'ca': 'La neu en xifres', 'es': 'La nieve en cifras', 'en': 'Snow in Numbers'}


def font(pes, mida):
    noms = {'b': ['Inter-Bold.otf', 'DejaVuSans-Bold.ttf'], 'm': ['Inter-Medium.otf', 'DejaVuSans.ttf'],
            'r': ['Inter-Regular.otf', 'DejaVuSans.ttf']}[pes]
    for d in ['/usr/share/fonts/opentype/inter', '/usr/share/fonts/truetype/dejavu']:
        for n in noms:
            p = os.path.join(d, n)
            if os.path.exists(p):
                return ImageFont.truetype(p, mida)
    return ImageFont.load_default(mida)


def interpolada(serie, a0):
    """Superfície nevada (ha) de tota l'àrea cada dia de la temporada a0 (scripts/serie_s2.py)."""
    return serie_s2.interpola(serie['dies'], a0, ZONA)


# Dia calculat sense Earth Engine (dades/actual.json, origen: 'reserva'): es diu al costat de la data
RESERVA = {'ca': 'càlcul de reserva', 'es': 'cálculo de reserva', 'en': 'backup calculation'}


def amb_reserva(text, act, llengua):
    return text + ' · ' + RESERVA[llengua] if act.get('origen') == 'reserva' else text


def respecte_habitual(serie, data):
    """El mateix % que la portada: última data de la temporada en curs vs. mitjana de les altres.
    Un càlcul de reserva no és a la sèrie, i no es compara."""
    if serie['dies'] and data > serie['dies'][-1]['data']:
        return None, None
    h = serie_s2.habitual(serie['dies'], data, ZONA)
    return (h['pct'], h['terc']) if h else (None, None)


def posicio(serie, data, zona=ZONA):
    """{'lloc': 8, 'de': 8} o None si no es pot dir (scripts/serie_s2.py)."""
    return serie_s2.posicio(serie['dies'], data, zona)


def ordinal(n, llengua):
    """En femení (la temporada): «8a», «8.ª», «8th»."""
    if llengua == 'en':
        return '%d%s' % (n, 'th' if 10 <= n % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th'))
    return '%d%s' % (n, '.ª' if llengua == 'es' else 'a')


def text_posicio(p, llengua):
    """«8a de 8» (com comu.js, window.posicioText)."""
    return {'ca': '%s de %d', 'es': '%s de %d', 'en': '%s of %d'}[llengua] % (ordinal(p['lloc'], llengua), p['de'])


def num(n, llengua):
    s = f'{serie_s2.js_round(n):,}'     # les meitats, com al web
    return s.replace(',', '.') if llengua != 'en' else s


def data_llarga(d, llengua):
    dt = date.fromisoformat(d)
    if llengua == 'en':
        return f'{dt.day} {MESOS["en"][dt.month - 1]} {dt.year}'
    return f'{dt.day} {MESOS[llengua][dt.month - 1]} {"del" if llengua == "ca" else "de"} {dt.year}'     # «del 2026» en català, com a tot el web


def del_dia(plantilla, d, llengua):
    """«Imatge del 15 de gener del 2027», però «de l'1» i «de l'11» en català."""
    t = plantilla.format(d=data_llarga(d, llengua))
    return re.sub(r'\bdel (11?) (?=d)', r"de l'\1 ", t) if llengua == 'ca' else t


def text_cota(z, llengua):
    """La cota per a la targeta: «2.125 m», «> 3.100 m» o res. Les frases llargues («el % nevat no arriba al 50 %»)
    no hi caben com a xifra gran i només existeixen en català: aleshores la targeta surt sense la cota."""
    if z.get('cota'):
        return num(round(z['cota'] / 50) * 50, llengua) + ' m'   # arrodonida a 50 m, com al web
    m = re.fullmatch(r'([<>])\s*(\d+)\s*m', (z.get('cota_text') or '').strip())
    return f'{m.group(1)} {num(int(m.group(2)), llengua)} m' if m else None


def pinta(llengua, act, hab, terc, fons):
    t = TXT[llengua]
    im = fons.copy()
    dr = ImageDraw.Draw(im)
    reg = []
    z = act['zones'][ZONA]
    blanc, suau, neu = (255, 255, 255), (198, 216, 240), (143, 193, 255)
    ample = AMPLE - 2 * e(MARGE)

    q = logo(im, e(MARGE), e(97), e(68))
    reg.append(('(logo)', q))
    escriu(dr, reg, (q[2] + e(20), e(97)), TITOL[llengua], font('b', e(58)), blanc, anchor='lm')
    n = nota_est.nota(act, llengua)       # el total és d'aquest dia; les zones de l'est ja en tenen una de més nova
    sub = t['sub'] + ' · ' + amb_reserva(del_dia(t['img'], act['data'], llengua), act, llengua) + (' (%s)' % n['curta'] if n else '')
    escriu(dr, reg, (e(MARGE + 2), e(140)), sub, encongeix(dr, sub, 'm', 25, ample - e(2)), suau)

    caixes = [(num(z['neu_est_ha'] / 100, llengua) + ' km²', t['neu'] + (f" · {str(z['pct_nevat']).replace('.', ',') if llengua != 'en' else z['pct_nevat']} %" if z.get('pct_nevat') is not None else ''))]
    p = (act.get('posicions') or {}).get(ZONA)
    if p:      # primer els km² i la posició entre temporades; el % de l'habitual, després
        caixes.append((text_posicio(p, llengua), t['temp']))
        if hab is not None:
            caixes.append((f'{hab} %', t['hab']))
    elif hab is not None:
        lo, hi = terc if terc else (85, 115)     # la mateixa regla que la portada (judiciHabitual)
        estat = t['sobre'] if hab > hi else t['sota'] if hab < lo else t['dins']
        caixes.append((f'{hab} %', f"{t['hab']} · {estat}"))
    if mostra_cota(z) and text_cota(z, llengua):
        caixes.append((text_cota(z, llengua), t['cota']))

    # Les xifres es reparteixen en columnes que no es toquen mai: si no hi caben amb la separació mínima,
    # s'encongeixen totes alhora; i si ni així, es treu l'última (la portada continua tenint-la).
    while True:
        k = 1.0
        while True:
            fb, fe = font('b', e(60 * k)), font('m', e(22 * k))
            amples = [max(dr.textlength(v, font=fb), dr.textlength(et, font=fe)) for v, et in caixes]
            lliure = ample - sum(amples)
            if lliure >= e(SEP_MIN) * (len(caixes) - 1) or k <= 0.6:
                break
            k -= 0.04
        if lliure >= e(SEP_MIN) * (len(caixes) - 1) or len(caixes) == 1:
            break
        caixes.pop()
    sep = min(lliure / max(len(caixes) - 1, 1), e(SEP_MAX))
    x, y0 = e(MARGE), e(205)
    for (v, et), a in zip(caixes, amples):
        escriu(dr, reg, (x, y0), v, fb, blanc)
        escriu(dr, reg, (x + E, y0 + e(76 * k)), et, fe, neu)
        x += a + sep
    return web(im, t['web']), comprova(reg)


# Targeta pròpia de cada pàgina: títol, frase curta i una franja amb les xifres de l'última imatge.
# Els títols són els de cada pàgina; les frases, la idea de og:description en versió curta.
PAGINES = {
    'clima': {'ca': ('Clima i tendències', 'Com ha canviat la neu al Pirineu des del 2000: tendència, temporades rècord, aigua a la neu i fusió.'),
              'es': ('Clima y tendencias', 'Cómo ha cambiado la nieve en el Pirineo desde 2000: tendencia, temporadas récord, agua en la nieve y fusión.'),
              'en': ('Climate and trends', 'How snow in the Pyrenees has changed since 2000: trend, record seasons, water in the snow and melt.')},
    'muntanya': {'ca': ('A la muntanya', 'Hi ha neu on vas? Tria un cim, una estació o un refugi i ho tens tot en una sola fitxa.'),
                 'es': ('En la montaña', '¿Hay nieve donde vas? Elige una cumbre, una estación o un refugio y lo tienes todo en una sola ficha.'),
                 'en': ('In the mountains', "Is there snow where you're going? Pick a summit, a resort or a hut and get everything on one card.")},
    'neu3d': {'ca': ('Neu en 3D', "Gira les valls del Pirineu en 3D i mira on hi ha neu a cada vessant, a l'última imatge clara i les setmanes anteriors."),
              'es': ('Nieve en 3D', 'Gira los valles del Pirineo en 3D y mira dónde hay nieve en cada vertiente, en la última imagen despejada y las semanas anteriores.'),
              'en': ('Snow in 3D', 'Spin the Pyrenean valleys in 3D and see where the snow is on each slope, in the latest clear image and in previous weeks.')},
    'hidrologia': {'ca': ('Hidrologia nival', "Quanta aigua guarda la neu del Pirineu? Volum, conques i embassaments."),
                   'es': ('Hidrología nival', '¿Cuánta agua guarda la nieve del Pirineo? Volumen, cuencas y embalses.'),
                   'en': ('Snow hydrology', 'How much water does the Pyrenean snowpack hold? Volume, basins and reservoirs.')},
    'laboratori': {'ca': ('Laboratori de dades', 'Superposa zones, temporades i fonts, busca temporades semblants i descarrega el teu gràfic.'),
                   'es': ('Laboratorio de datos', 'Superpone zonas, temporadas y fuentes, busca temporadas parecidas y descarga tu gráfico.'),
                   'en': ('Data lab', 'Overlay zones, seasons and sources, find similar seasons and download your own chart.')},
    'cronica': {'ca': ('Crònica setmanal', 'Com ha anat la setmana per a la neu al Pirineu català, explicat cada dilluns.'),
                'es': ('Crónica semanal', 'Cómo ha ido la semana para la nieve en el Pirineo catalán, explicado cada lunes.'),
                'en': ('Weekly report', 'How the week went for snow in the Catalan Pyrenees, told every Monday.')},
    'com-funciona': {'ca': ('Com funciona', "Com es detecta la neu amb Sentinel-2, com es calcula la cota i quines limitacions té."),
                     'es': ('Cómo funciona', 'Cómo se detecta la nieve con Sentinel-2, cómo se calcula la cota y qué limitaciones tiene.'),
                     'en': ('How it works', 'How snow is detected with Sentinel-2, how the snow line is computed and what the limitations are.')},
    'validacio': {'ca': ('Validació', 'Encerta el satèl·lit? Comparació amb el gruix de neu mesurat a les estacions XEMA.'),
                  'es': ('Validación', '¿Acierta el satélite? Comparación con el espesor de nieve medido en las estaciones XEMA.'),
                  'en': ('Validation', 'Is the satellite right? Comparison with snow depth measured at XEMA weather stations.')},
    'sobre': {'ca': ('Sobre el projecte', "Qui fa La neu en xifres, per què existeix, d'on surten les dades i com citar-lo."),
              'es': ('Sobre el proyecto', 'Quién hace La nieve en cifras, por qué existe, de dónde salen los datos y cómo citarlo.'),
              'en': ('About', 'Who makes Snow in Numbers, why it exists, where the data come from and how to cite it.')},
    'sortida': {'ca': ('Les meves sortides', 'Els teus llocs i rutes desats, amb la neu i el mapa a punt per quan no hi ha cobertura.'),
                'es': ('Mis salidas', 'Tus lugares y rutas guardados, con la nieve y el mapa listos para cuando no hay cobertura.'),
                'en': ('My saved trips', 'Your saved places and routes, with snow and map ready for when there is no signal.')},
    'premsa': {'ca': ('Premsa', 'Logo, imatges en alta resolució i xifres clau de La neu en xifres, a punt per descarregar.'),
               'es': ('Prensa', 'Logo, imágenes en alta resolución y cifras clave de La nieve en cifras, listas para descargar.'),
               'en': ('Press', 'Logo, high-resolution images and key figures from Snow in Numbers, ready to download.')},
    'postals': {'ca': ('Postals del dia', "El Pirineu nevat des de l'espai: una imatge Sentinel-2 en color real per cada dia clar."),
                'es': ('Postales del día', 'El Pirineo nevado desde el espacio: una imagen Sentinel-2 en color real por cada día despejado.'),
                'en': ('Pictures of the day', 'The snowy Pyrenees from space: one true-colour Sentinel-2 image for every clear day.')},
}
FRANJA = {
    'ca': {'img': 'Sentinel-2, {d}', 'neu': '{v} km² nevats', 'pos': '{p} temporades', 'hab': "{v} % de l'habitual",
           'val': 'Sentinel-2 encerta el {p} % dels dies', 'val2': '{n} comparacions amb {e} estacions XEMA'},
    'es': {'img': 'Sentinel-2, {d}', 'neu': '{v} km² nevados', 'pos': '{p} temporadas', 'hab': '{v} % de lo habitual',
           'val': 'Sentinel-2 acierta el {p} % de los días', 'val2': '{n} comparaciones con {e} estaciones XEMA'},
    'en': {'img': 'Sentinel-2, {d}', 'neu': '{v} km² of snow', 'pos': '{p} seasons', 'hab': '{v} % of normal',
           'val': 'Sentinel-2 is right on {p} % of days', 'val2': '{n} comparisons with {e} XEMA stations'},
}


def data_curta(d, llengua):
    dt = date.fromisoformat(d)
    return f'{dt.day} {MESOS["en"][dt.month - 1]}' if llengua == 'en' else f'{dt.day} {MESOS[llengua][dt.month - 1]}'


def parteix(dr, text, f, ample):
    linies, ara = [], ''
    for p in text.split():
        prova = (ara + ' ' + p).strip()
        if dr.textlength(prova, font=f) <= ample or not ara:
            ara = prova
        else:
            linies.append(ara)
            ara = p
    return linies + ([ara] if ara else [])


def pinta_pagina(llengua, pag, act, hab, val, fons, pagines=None):
    titol, frase = (pagines or PAGINES)[pag][llengua]
    nova = ultima_cronica(llengua) if pag == 'cronica' else None
    t, fr = TXT[llengua], FRANJA[llengua]
    im = fons.copy().convert('RGBA')
    capa = Image.new('RGBA', im.size, (0, 0, 0, 0))
    dr = ImageDraw.Draw(capa)
    reg = []
    blanc, suau, neu = (255, 255, 255), (198, 216, 240), (143, 193, 255)
    ample = AMPLE - 2 * e(MARGE)

    marca(capa, dr, reg, e(MARGE), e(62), llengua)
    escriu(dr, reg, (e(MARGE - 2), e(96)), titol, encongeix(dr, titol, 'b', 72, ample, 30), blanc)
    # La frase: dues línies com a molt. Si en calen més, la lletra es fa més petita fins que hi cap.
    mida = 29
    while True:
        ff = font('m', e(mida))
        linies = parteix(dr, frase, ff, ample - e(40))
        if len(linies) <= 2 or mida <= 19:
            break
        mida -= 1
    if len(linies) > 2:
        linies = linies[:2]
        while dr.textlength(linies[1] + '…', font=ff) > ample - e(40) and ' ' in linies[1]:
            linies[1] = linies[1].rsplit(' ', 1)[0]
        linies[1] = linies[1].rstrip(' ,;:.') + '…'
    y = e(200)
    if nova:         # la Crònica: el titular i la setmana de l'última, en lloc de la frase general
        escriu(dr, reg, (e(MARGE + 2), y - e(4)), nova[0], encongeix(dr, nova[0], 'b', 38, ample - e(40), 20), blanc)
        escriu(dr, reg, (e(MARGE + 2), y + e(48)), nova[1], encongeix(dr, nova[1], 'm', 27, ample - e(40), 18), suau)
        y += e(80)
    else:
        for lin in linies:
            escriu(dr, reg, (e(MARGE + 2), y), lin, ff, suau)
            y += e(40)

    # Franja: les xifres de l'última imatge (o, a Validació, el resultat de la validació)
    z = act['zones'][ZONA]
    if pag == 'validacio' and val:
        trossos = [fr['val'].format(p=round(100 * val['exactitud'])), fr['val2'].format(n=num(val['n'], llengua), e=val['estacions'])]
    else:
        n = nota_est.nota(act, llengua)
        trossos = [amb_reserva(fr['img'].format(d=data_curta(act['data'], llengua)), act, llengua) + (' (%s)' % n['curta'] if n else ''), fr['neu'].format(v=num(z['neu_est_ha'] / 100, llengua))]
        p = (act.get('posicions') or {}).get(ZONA)
        if p:
            trossos.append(fr['pos'].format(p=text_posicio(p, llengua)))
        if hab is not None:
            trossos.append(fr['hab'].format(v=hab))
    text = '  ·  '.join(trossos)
    fp = encongeix(dr, text, 'm', 24, ample - e(62))
    w = dr.textlength(text, font=fp)
    x0, y0 = e(MARGE), max(y + e(22), e(306))
    capsula = (x0, y0, x0 + w + e(62), y0 + e(50))
    dr.rounded_rectangle(capsula, radius=e(25), fill=(255, 255, 255, 34), outline=(255, 255, 255, 60), width=E)
    dr.ellipse((x0 + e(18), y0 + e(20), x0 + e(28), y0 + e(30)), fill=neu + (255,))
    escriu(dr, reg, (x0 + e(38), y0 + e(25)), text, fp, blanc, anchor='lm')

    return web(Image.alpha_composite(im, capa), t['web'].rstrip('/') + '/' + pag + '.html'), comprova(reg, [capsula])


def ultima_cronica(llengua):
    """(titular, «Setmana del 21 de desembre del 2026») de l'última crònica, amb les paraules de la pàgina, o None."""
    try:
        with open(os.path.join(ARREL, 'dades', 'croniques', 'index.json'), encoding='utf-8') as fh:
            c = max(json.load(fh), key=lambda x: x['data'])
        return c['titol'][llengua], del_dia({'ca': 'Setmana del {d}', 'es': 'Semana del {d}', 'en': 'Week of {d}'}[llengua], c['data'], llengua)
    except (OSError, ValueError, KeyError):
        return None


def ultima_postal():
    """L'última postal del dia (dades/postals.json) i la seva foto en HD, o (None, None)."""
    try:
        with open(os.path.join(ARREL, 'dades', 'postals.json'), encoding='utf-8') as fh:
            p = max(json.load(fh)['postals'], key=lambda x: x['d'])
        return p, Image.open(os.path.join(ARREL, p.get('h') or p['f'])).convert('RGB')
    except (OSError, ValueError, KeyError):
        return None, None


POSTAL_X = 560             # a la targeta de les postals, la foto comença aquí i el text queda net a l'esquerra (punts)


def pinta_postal(llengua, p, foto):
    """La targeta de postals.html: l'última postal, sense cap text a sobre, i quin cim i quin dia és."""
    im = Image.new('RGB', (AMPLE, ALT), (11, 31, 61))
    w = AMPLE - e(POSTAL_X)
    k = max(w / foto.width, ALT / foto.height)
    f = foto.resize((round(foto.width * k), round(foto.height * k)), Image.LANCZOS)
    x0, y0 = (f.width - w) // 2, min(f.height - ALT, max(0, round(p['y'] * f.height - ALT * 0.4)))
    im.paste(f.crop((x0, y0, x0 + w, y0 + ALT)), (e(POSTAL_X), 0))
    dr, reg, x = ImageDraw.Draw(im), [], e(60)
    ample = e(POSTAL_X - 34) - x
    blanc, suau, neu = (255, 255, 255), (198, 216, 240), (143, 193, 255)
    marca(im, dr, reg, x, e(80), llengua)
    escriu(dr, reg, (x, e(196)), PAGINES['postals'][llengua][0], encongeix(dr, PAGINES['postals'][llengua][0], 'm', 30, ample), neu)
    linies = [p['nom']]
    fn = encongeix(dr, p['nom'], 'b', 62, ample, 40)
    if dr.textlength(p['nom'], font=fn) > ample:
        fn = font('b', e(52))
        while len(linies := parteix(dr, p['nom'], fn, ample)) > 2 or max(dr.textlength(t, font=fn) for t in linies) > ample:
            fn = font('b', fn.size - 2)
    y = e(240)
    for t in linies:
        escriu(dr, reg, (x, y), t, fn, blanc)
        y += round(fn.size * 1.14)
    y += e(14)
    for t in (num(p['alt'], llengua) + ' m', data_llarga(p['d'], llengua)):
        escriu(dr, reg, (x, y), t, encongeix(dr, t, 'm', 32, ample), suau)
        y += e(44)
    adreca = TXT[llengua]['web'].rstrip('/') + '/postals.html'
    escriu(dr, reg, (x, e(566)), adreca, encongeix(dr, adreca, 'm', 23, ample), blanc, anchor='ls')
    err = ['fora del lloc: «%s»' % t for t, (a, b, c, d) in reg if a < x - e(6) or c > x + ample + e(6) or d > ALT - e(40)]
    return im, err + [t for t in comprova([(t, (a + e(MARGE), b, c + e(MARGE), d)) for t, (a, b, c, d) in reg]) if t.startswith('textos')]


def web(im, adreca):
    """L'adreça, a baix a la dreta, en una càpsula fosca damunt de les muntanyes (com els botons de la capçalera)."""
    im = im.convert('RGBA')
    capa = Image.new('RGBA', im.size, (0, 0, 0, 0))
    dr = ImageDraw.Draw(capa)
    f = font('m', e(21))
    w = dr.textlength(adreca, font=f)
    x1, y1 = AMPLE - e(34), ALT - e(26)
    dr.rounded_rectangle((x1 - w - e(36), y1 - e(40), x1, y1), radius=e(20), fill=(8, 22, 46, 150), outline=(255, 255, 255, 50), width=E)
    dr.text((x1 - w - e(18), y1 - e(20)), adreca, font=f, fill=(255, 255, 255, 240), anchor='lm')
    return Image.alpha_composite(im, capa).convert('RGB')


def llegeix():
    act = json.load(open(os.path.join(ARREL, 'dades', 'actual.json'), encoding='utf-8'))
    serie = json.load(open(os.path.join(ARREL, 'dades', 'serie.json'), encoding='utf-8'))
    # Com la portada (dinsTemporada): només 1 de novembre – 1 de juny, perquè el % sigui exactament el mateix
    serie['dies'] = serie_s2.dins_dies(serie['dies'])
    act['avui_est'] = serie_s2.avui_est(act, serie['dies'])
    hab, terc = respecte_habitual(serie, act['data'])
    act['posicions'] = {nom: posicio(serie, act['data'], nom) for nom in act['zones']}
    val = None
    try:
        v = json.load(open(os.path.join(ARREL, 'dades', 'validacio.json'), encoding='utf-8'))
        val = dict(v['s2']['global'], estacions=v['n_estacions'])
    except (OSError, KeyError, ValueError):
        pass
    return act, hab, terc, val


def fons_del_dia(act):
    # La neu de la silueta baixa fins a la cota d'avui (la mateixa regla que la capçalera, comu.js 1c)
    z = act['zones'][ZONA]
    cota = z['cota'] if mostra_cota(z) and z.get('cota') else 3300 if (z.get('pct_nevat') or 0) < MIN_PCT_COTA else 3100
    return fons_silueta(AMPLE, ALT, cota=cota, alt=e(262), font=font('m', e(15)), evita=[(e(600), e(555), AMPLE, ALT)], escala=E)


def totes(act, hab, terc, val, fons, carpeta, pagines=None):
    """Fa totes les targetes a «carpeta» (og*.jpg i og/). Torna els errors de maquetació; les que en tenen no es desen."""
    errors = []
    os.makedirs(os.path.join(carpeta, 'og'), exist_ok=True)

    def desa(resultat, nom):
        im, err = resultat
        if err:
            errors.extend(nom + ': ' + x for x in err)
        else:
            im.save(os.path.join(carpeta, nom), quality=84, optimize=True, progressive=True)

    for ll, nom in [('ca', 'og.jpg'), ('es', 'og_es.jpg'), ('en', 'og_en.jpg')]:
        desa(pinta(ll, act, hab, terc, fons), nom)
    postal, foto = ultima_postal()
    for pag in (pagines or PAGINES):
        for ll in ('ca', 'es', 'en'):
            desa(pinta_postal(ll, postal, foto) if pag == 'postals' and postal else pinta_pagina(ll, pag, act, hab, val, fons, pagines), 'og/' + pag + ('' if ll == 'ca' else '_' + ll) + '.jpg')
    return errors


def prova(carpeta):
    """Casos extrems en ca/es/en: xifres molt llargues o que falten, cota sense número, títols i frases llargs.
    Falla si en algun cas dos textos es trepitgen o surten del lloc. No toca cap fitxer del web."""
    act, hab, terc, val = llegeix()
    fons = fons_del_dia(act)

    def cas(**canvis):
        a = copy.deepcopy(act)
        a['zones'][ZONA].update(canvis)
        return a

    llarga = ' '.join(['Una frase molt llarga per veure què passa quan el text no hi cap de cap manera'] * 4)
    pagines = dict(PAGINES, llarga={ll: ('Un títol llarguíssim que no hi cabria mai de la vida sencer', llarga) for ll in ('ca', 'es', 'en')})
    casos = {
        'avui': (act, hab, terc),
        'cota-frase': (cas(cota=None, cota_text='el % nevat no arriba al 50 %', pct_nevat=14.2), 39, terc),
        'cota-alta': (cas(cota=None, cota_text='> 3100 m', pct_nevat=3.0), 8, terc),
        'cota-baixa': (cas(cota=None, cota_text='< 1000 m', pct_nevat=97.5), 1250, None),
        'maxims': (dict(cas(cota=3100, cota_text='3100 m', pct_nevat=100.0, neu_est_ha=1234567, r2=0.99), data='2027-09-30'), 1250, terc),
        'sense-habitual': (dict(cas(cota=2125, cota_text='2125 m'), posicions={}), None, None),
        'sense-posicio': (dict(cas(cota=2125, cota_text='2125 m'), posicions={}), 39, terc),
        'posicio-llarga': (dict(cas(cota=2125, cota_text='2125 m'), posicions={ZONA: {'lloc': 28, 'de': 30}}), 1250, terc),
        'reserva': (dict(cas(cota=2125, cota_text='2125 m'), posicions={}, origen='reserva', data='2027-09-30'), None, None),
        'sense-neu': (cas(cota=None, cota_text='dades insuficients', pct_nevat=0.0, neu_est_ha=0), 0, terc),
    }
    errors = []
    for nom, (a, h, tc) in casos.items():
        errors += [nom + ' · ' + x for x in totes(a, h, tc, val, fons, os.path.join(carpeta, nom), pagines)]
    print('\n'.join(errors) if errors else 'Targetes: %d casos, cap text trepitjat (%s)' % (len(casos), carpeta))
    return 1 if errors else 0


def main():
    act, hab, terc, val = llegeix()
    errors = totes(act, hab, terc, val, fons_del_dia(act), os.path.join(ARREL, 'img'))
    avui = {'data': act['data'], 'actualitzat': act.get('actualitzat'), 'habitual': hab, 'zones': {}}
    if act.get('origen') == 'reserva':
        avui['origen'] = 'reserva'
    for nom, z in act['zones'].items():
        avui['zones'][nom] = serie_s2.xifres_zona(dict(z, pct_sense_dades=None) if nom == ZONA else z, act['posicions'][nom], act.get('visible'))
    if act['avui_est']:
        avui['est'] = act['avui_est']
    with open(os.path.join(ARREL, 'dades', 'avui.json'), 'w', encoding='utf-8') as fh:
        json.dump(avui, fh, ensure_ascii=False, separators=(',', ':'))
    print('Targeta feta:', act['data'], 'habitual', hab)
    if errors:
        print('ERROR de maquetació (aquestes targetes NO s\'han desat):\n  ' + '\n  '.join(errors))
        return 1
    return 0


if __name__ == '__main__':
    if '--prova' in sys.argv:
        resta = [a for a in sys.argv[1:] if a != '--prova']
        sys.exit(prova(resta[0] if resta else tempfile.mkdtemp(prefix='targetes-')))
    sys.exit(main())
