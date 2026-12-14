"""Targeta per a xarxes (og:image) amb les xifres de l'última imatge.

Genera img/og.jpg (català), img/og_es.jpg i img/og_en.jpg a partir de
dades/actual.json i dades/serie.json. No fa cap crida a Earth Engine.
També fa una targeta pròpia per a cada pàgina (img/og/<pàgina>.jpg, _es, _en): el títol i la idea
de la pàgina amb una franja de l'última imatge Sentinel-2 (les mateixes xifres que la portada).
També escriu dades/avui.json (uns pocs kB), les xifres d'avui per al widget incrustable (widget.html):
les mateixes que la portada, amb el % respecte a l'habitual calculat aquí una sola vegada.
El fons és el de la capçalera del web (xarxes/silueta.py): cel de nit i la silueta real del Pirineu,
amb la neu dels cims fins a la cota de neu d'avui.

Ús: python xarxes/targeta.py
"""
import json
import os
from datetime import date

from PIL import Image, ImageDraw, ImageFont

from silueta import fons as fons_silueta

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ZONA = "Tota l'àrea"
PAS, N = 2, 106                       # com a index.html: un punt cada 2 dies de l'1 de nov. a l'1 de juny
MIN_PCT_COTA = 2
MIN_R2_COTA = 0.7          # com la portada (index.html): amb un ajust pitjor la cota no es mostra
# Les targetes es dibuixen en un llenç de 1200 × 630 punts però es desen al doble (2400 × 1260 px): nítides a les
# pantalles retina i a X/LinkedIn, que les mostren grans. Totes les mides de sota són en punts (× E en píxels).
E = 2
AMPLE, ALT = 1200 * E, 630 * E


def e(v):
    return round(v * E)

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
           'neu': 'superfície nevada', 'hab': "de l'habitual", 'cota': 'cota de neu',
           'sobre': 'per sobre', 'sota': 'per sota', 'dins': 'dins la mitjana', 'web': 'martiroca99.github.io/nivomarti'},
    'es': {'sub': 'Pirineo de Cataluña · Sentinel-2', 'img': 'Imagen del {d}',
           'neu': 'superficie nevada', 'hab': 'de lo habitual', 'cota': 'cota de nieve',
           'sobre': 'por encima', 'sota': 'por debajo', 'dins': 'dentro de la media', 'web': 'martiroca99.github.io/nivomarti/es/'},
    'en': {'sub': 'Catalan Pyrenees · Sentinel-2', 'img': 'Image from {d}',
           'neu': 'snow-covered area', 'hab': 'of usual', 'cota': 'snow line',
           'sobre': 'above usual', 'sota': 'below usual', 'dins': 'about usual', 'web': 'martiroca99.github.io/nivomarti/en/'},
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


def temporada(d):
    a, m = int(d[:4]), int(d[5:7])
    return a if m >= 11 else a - 1          # any d'inici


def dies_des_1nov(d, a0):
    return (date.fromisoformat(d) - date(a0, 11, 1)).days


def interpolada(serie, a0):
    pts = [(dies_des_1nov(d['data'], a0), d['zones'][ZONA]['neu_est_ha']) for d in serie['dies']
           if temporada(d['data']) == a0 and ZONA in d['zones'] and d['zones'][ZONA].get('neu_est_ha') is not None]
    if len(pts) < 3:
        return None
    if pts[0][0] > 0:
        pts.insert(0, (0, 0))
    out, j = [], 0
    for i in range(N + 1):
        x = i * PAS
        while j < len(pts) - 2 and pts[j + 1][0] < x:
            j += 1
        a, b = pts[j], pts[j + 1]
        if x < pts[0][0] or x > pts[-1][0]:
            out.append(None)
            continue
        out.append(a[1] if b[0] == a[0] else a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]))
    return out


def respecte_habitual(serie, data):
    """El mateix % que la portada: última data de la temporada en curs vs. mitjana de les anteriors."""
    actual = temporada(data)
    anys = sorted({temporada(d['data']) for d in serie['dies']} - {actual})
    altres = [s for s in (interpolada(serie, a) for a in anys) if s]
    meva = interpolada(serie, actual) or []
    for k in range(len(meva) - 1, -1, -1):
        v = [s[k] for s in altres if s[k] is not None]
        if meva[k] is not None and len(v) >= 3 and sum(v):
            mitj = sum(v) / len(v)
            vk = sorted(v)       # terç central de les altres temporades (index.html, tercilsPct)
            terc = ([round(100 * vk[int((len(vk) - 1) / 3 + 0.5)] / mitj), round(100 * vk[int(2 * (len(vk) - 1) / 3 + 0.5)] / mitj)]
                    if len(vk) >= 5 else None)
            return round(100 * meva[k] / mitj), terc
    return None, None


def mostra_cota(z):
    """La mateixa regla que la portada: prou neu i un ajust prou bo."""
    return (z.get('pct_nevat') or 0) >= MIN_PCT_COTA and (z.get('r2') is None or z['r2'] >= MIN_R2_COTA)


def num(n, llengua):
    s = f'{round(n):,}'
    return s.replace(',', '.') if llengua != 'en' else s


def data_llarga(d, llengua):
    dt = date.fromisoformat(d)
    if llengua == 'en':
        return f'{dt.day} {MESOS["en"][dt.month - 1]} {dt.year}'
    return f'{dt.day} {MESOS[llengua][dt.month - 1]} de {dt.year}'


def pinta(llengua, act, hab, terc, fons):
    t = TXT[llengua]
    im = fons.copy()
    dr = ImageDraw.Draw(im)
    z = act['zones'][ZONA]
    blanc, suau, neu = (255, 255, 255), (198, 216, 240), (143, 193, 255)

    dr.text((e(80), e(62)), TITOL[llengua], font=font('b', e(58)), fill=blanc)
    dr.text((e(82), e(140)), t['sub'] + ' · ' + t['img'].format(d=data_llarga(act['data'], llengua)), font=font('m', e(25)), fill=suau)

    caixes = [(num(z['neu_est_ha'] / 100, llengua) + ' km²', t['neu'] + (f" · {str(z['pct_nevat']).replace('.', ',') if llengua != 'en' else z['pct_nevat']} %" if z.get('pct_nevat') is not None else ''))]
    if hab is not None:
        lo, hi = terc if terc else (85, 115)     # la mateixa regla que la portada (judiciHabitual)
        estat = t['sobre'] if hab > hi else t['sota'] if hab < lo else t['dins']
        caixes.append((f'{hab} %', f"{t['hab']} · {estat}"))
    if mostra_cota(z):
        caixes.append((num(z['cota'], llengua) + ' m' if z.get('cota') else z.get('cota_text', '–'), t['cota']))

    x, y0 = e(80), e(205)
    fb, fe = font('b', e(60)), font('m', e(22))
    amples = [max(dr.textlength(v, font=fb), dr.textlength(et, font=fe)) for v, et in caixes]
    sep = (AMPLE - e(160) - sum(amples)) / max(len(caixes) - 1, 1)
    sep = min(sep, e(90))
    for (v, et), a in zip(caixes, amples):
        dr.text((x, y0), v, font=fb, fill=blanc)
        dr.text((x + E, y0 + e(76)), et, font=fe, fill=neu)
        x += a + sep
    return web(im, t['web'])


# Targeta pròpia de cada pàgina: títol, frase curta i una franja amb les xifres de l'última imatge.
# Els títols són els de cada pàgina; les frases, la idea de og:description en versió curta.
PAGINES = {
    'clima': {'ca': ('Clima i tendències', 'Com ha canviat la neu al Pirineu des del 2000: tendència, temporades rècord, aigua a la neu i fusió.'),
              'es': ('Clima y tendencias', 'Cómo ha cambiado la nieve en el Pirineo desde 2000: tendencia, temporadas récord, agua en la nieve y fusión.'),
              'en': ('Climate and trends', 'How snow in the Pyrenees has changed since 2000: trend, record seasons, water in the snow and melt.')},
    'muntanya': {'ca': ('A la muntanya', 'Hi haurà neu on vas? Tria un cim, una estació o un refugi i ho tens tot en una sola fitxa.'),
                 'es': ('En la montaña', '¿Habrá nieve donde vas? Elige una cumbre, una estación o un refugio y lo tienes todo en una sola ficha.'),
                 'en': ('In the mountains', "Will there be snow where you're going? Pick a summit, a resort or a hut and get everything on one card.")},
    'neu3d': {'ca': ('Neu en 3D', 'Gira les valls del Pirineu en 3D i mira on hi ha neu a cada vessant, avui i les setmanes anteriors.'),
              'es': ('Nieve en 3D', 'Gira los valles del Pirineo en 3D y mira dónde hay nieve en cada vertiente, hoy y las semanas anteriores.'),
              'en': ('Snow in 3D', 'Spin the Pyrenean valleys in 3D and see where the snow is on each slope, today and in previous weeks.')},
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
    'ca': {'img': 'Sentinel-2, {d}', 'neu': '{v} km² nevats', 'hab': "{v} % de l'habitual",
           'val': 'Sentinel-2 encerta el {p} % dels dies', 'val2': '{n} comparacions amb {e} estacions XEMA'},
    'es': {'img': 'Sentinel-2, {d}', 'neu': '{v} km² nevados', 'hab': '{v} % de lo habitual',
           'val': 'Sentinel-2 acierta el {p} % de los días', 'val2': '{n} comparaciones con {e} estaciones XEMA'},
    'en': {'img': 'Sentinel-2, {d}', 'neu': '{v} km² of snow', 'hab': '{v} % of usual',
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


def pinta_pagina(llengua, pag, act, hab, val, fons):
    titol, frase = PAGINES[pag][llengua]
    t, fr = TXT[llengua], FRANJA[llengua]
    im = fons.copy().convert('RGBA')
    capa = Image.new('RGBA', im.size, (0, 0, 0, 0))
    dr = ImageDraw.Draw(capa)
    blanc, suau, neu = (255, 255, 255), (198, 216, 240), (143, 193, 255)

    dr.text((e(82), e(64)), TITOL[llengua].upper(), font=font('b', e(22)), fill=neu)
    ft = font('b', e(72))
    while dr.textlength(titol, font=ft) > e(1040):
        ft = font('b', ft.size - e(4))
    dr.text((e(78), e(96)), titol, font=ft, fill=blanc)
    ff = font('m', e(29))
    y = e(200)
    for lin in parteix(dr, frase, ff, e(1000))[:2]:
        dr.text((e(82), y), lin, font=ff, fill=suau)
        y += e(40)

    # Franja: les xifres de l'última imatge (o, a Validació, el resultat de la validació)
    z = act['zones'][ZONA]
    if pag == 'validacio' and val:
        trossos = [fr['val'].format(p=round(100 * val['exactitud'])), fr['val2'].format(n=num(val['n'], llengua), e=val['estacions'])]
    else:
        trossos = [fr['img'].format(d=data_curta(act['data'], llengua)), fr['neu'].format(v=num(z['neu_est_ha'] / 100, llengua))]
        if hab is not None:
            trossos.append(fr['hab'].format(v=hab))
    fp = font('m', e(24))
    text = '  ·  '.join(trossos)
    w = dr.textlength(text, font=fp)
    x0, y0 = e(80), max(y + e(22), e(306))
    dr.rounded_rectangle((x0, y0, x0 + w + e(62), y0 + e(50)), radius=e(25), fill=(255, 255, 255, 34), outline=(255, 255, 255, 60), width=E)
    dr.ellipse((x0 + e(18), y0 + e(20), x0 + e(28), y0 + e(30)), fill=neu + (255,))
    dr.text((x0 + e(38), y0 + e(25)), text, font=fp, fill=blanc, anchor='lm')

    return web(Image.alpha_composite(im, capa), t['web'].rstrip('/') + '/' + pag + '.html')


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


def main():
    act = json.load(open(os.path.join(ARREL, 'dades', 'actual.json'), encoding='utf-8'))
    serie = json.load(open(os.path.join(ARREL, 'dades', 'serie.json'), encoding='utf-8'))
    # Com la portada (dinsTemporada): només 1 de novembre – 1 de juny, perquè el % sigui exactament el mateix
    serie['dies'] = [d for d in serie['dies'] if int(d['data'][5:7]) >= 11 or int(d['data'][5:7]) <= 5 or d['data'][5:10] == '06-01']
    hab, terc = respecte_habitual(serie, act['data'])
    # La neu de la silueta baixa fins a la cota d'avui (la mateixa regla que la capçalera, comu.js 1c)
    z = act['zones'][ZONA]
    cota = z['cota'] if mostra_cota(z) and z.get('cota') else 3300 if (z.get('pct_nevat') or 0) < MIN_PCT_COTA else 3100
    fons = fons_silueta(AMPLE, ALT, cota=cota, alt=e(262), font=font('m', e(15)), evita=[(e(600), e(555), AMPLE, ALT)], escala=E)
    for ll, nom in [('ca', 'og.jpg'), ('es', 'og_es.jpg'), ('en', 'og_en.jpg')]:
        pinta(ll, act, hab, terc, fons).save(os.path.join(ARREL, 'img', nom), quality=84, optimize=True, progressive=True)
    val = None
    try:
        v = json.load(open(os.path.join(ARREL, 'dades', 'validacio.json'), encoding='utf-8'))
        val = dict(v['s2']['global'], estacions=v['n_estacions'])
    except (OSError, KeyError, ValueError):
        pass
    os.makedirs(os.path.join(ARREL, 'img', 'og'), exist_ok=True)
    for pag in PAGINES:
        for ll in ('ca', 'es', 'en'):
            nom = pag + ('' if ll == 'ca' else '_' + ll) + '.jpg'
            pinta_pagina(ll, pag, act, hab, val, fons).save(os.path.join(ARREL, 'img', 'og', nom), quality=84, optimize=True, progressive=True)
    avui = {'data': act['data'], 'actualitzat': act.get('actualitzat'), 'habitual': hab, 'zones': {}}
    for nom, z in act['zones'].items():
        avui['zones'][nom] = {'km2': round(z['neu_est_ha'] / 100) if z.get('neu_est_ha') is not None else None,
                              'pct_nevat': z.get('pct_nevat'),
                              'cota': z.get('cota') if mostra_cota(z) else None,
                              # part visible de la zona (per a l'indicador de confiança, com a la portada)
                              'visible': act.get('visible') if nom == "Tota l'àrea" or z.get('pct_sense_dades') is None
                              else round(100 - z['pct_sense_dades'])}
    with open(os.path.join(ARREL, 'dades', 'avui.json'), 'w', encoding='utf-8') as fh:
        json.dump(avui, fh, ensure_ascii=False, separators=(',', ':'))
    print('Targeta feta:', act['data'], 'habitual', hab)


if __name__ == '__main__':
    main()
