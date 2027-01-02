"""Construeix les pàgines estàtiques dels sectors amb ortofotos i contorns.

Executa python3 scripts/gel_pagines.py després d'idiomes.py. Només cal Python.
La sèrie i els grups de polígons segueixen gel-explora.js. El text de camp,
les caixes WMS i els crèdits són els de gel-memoria.js i historia/FONTS.md.
"""
import ast
from datetime import date
import hashlib
import json
import re
from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WEB = 'https://laneuenxifres.cat/'
LANG = ('ca', 'es', 'en')
SLUG = ('aneto mont-perdut ossoue maladeta-oriental gabietous taillon llardana '
        'oulettes-de-gaube seil-de-la-baque tempestades astazou infiernos-central '
        'pailla-est la-munia barroude las-neous arcouzan petit-vignemale').split()
IMAGES = 'img/glaceres/historia/'
SOURCES = {2000: ('GLIMS', '10.7265/N5V98602'), 2011: ('RGI 6.0', '10.7265/N5-RGI-60'),
           2023: ('CryoPyr', '10.5281/zenodo.24463239')}

def prefix(lang):
    return '' if lang == 'ca' else lang + '/'

def path(lang, i):
    return prefix(lang) + 'glaceres/' + SLUG[i] + '.html'

def link(label, url):
    return f'<a href="{escape(url)}">{escape(label)}</a>'

def raw(text, name):
    return json.JSONDecoder().raw_decode(text.split(name + '=', 1)[1].lstrip())[0]

def archive():
    js = (ROOT / 'gel-memoria.js').read_text(encoding='utf8')
    stories = js.split('const stories=[', 1)[1].split('];', 1)[0]
    stories = [ast.literal_eval(m) for m in re.findall(r'\bt(\(.*?\))\s*(?:,|$)', stories, re.S)]
    boxes = raw(js, 'boxes')
    if not len(SLUG) == len(stories) == len(boxes) or not all(len(s) == 3 for s in stories):
        raise ValueError('Cal revisar les cròniques o les caixes de les ortofotos')
    return stories, boxes

def inventory(text):
    sites = raw(text, 'sites')
    cryo = raw(text, 'cryo')
    items, _, massifs = raw(text, '[items,paths,massNames]')
    groups = {}
    for year, db, label in ((2000, 'glaciers', 'groups'), (2011, 'rgi', 'second')):
        rows, indices = raw(text, db), raw(text, label)
        for extra in re.findall(r'\b' + label + r'\.push\((\[[\d, ]+\])\)', text):
            indices.append(json.loads(extra))
        groups[year] = [[rows[k] for k in keys if i != 3 or rows[k][0] == 'Maladeta E']
                        for i, keys in enumerate(indices)]
    if not len(sites) == len(cryo) == len(SLUG) == len(groups[2000]) == len(groups[2011]):
        raise ValueError('Cal revisar la correspondència dels sectors')
    for i, site in enumerate(sites):
        entries = [r for r in items if r[9] == i]
        series = {y: (sum(row[1] * 100 for row in g[i]), [row[2] for row in g[i]])
                  for y, g in groups.items()}
        if cryo[i]:
            series[2023] = (cryo[i][1], cryo[i][4])
        if not all(ha > 0 and polys for ha, polys in series.values()):
            raise ValueError('Superfícies o perímetres absents a ' + site[0])
        yield site, series, entries, massifs[entries[0][2]], cryo[i]

def outline(polys, box, year):
    # Mateix enquadrament EPSG:4326 i mida que el WMS original. Els contorns
    # només es rasteritzen al navegador, separats del recurs WebP immutable.
    south, west, north, east = box
    def point(p):
        x, y = round(960 * (p[0] - west)/(east-west)), round(640 * (north-p[1])/(north-south))
        if not (0 <= x <= 960 and 0 <= y <= 640):
            raise ValueError('La caixa no conté tot el contorn')
        return f'{x},{y}'
    def poly_path(poly):
        return ''.join('M' + ' '.join(map(point, ring)) + 'Z' for ring in poly)
    return ''.join(f'<path class="y{year}" d="{poly_path(p)}"/>' for p in polys)

def credits(fr, t):
    if fr:
        return ' · '.join([link('IGN France · BD ORTHO®', 'https://remonterletemps.ign.fr/'),
                          link('BD ORTHO® Historique', 'https://www.data.gouv.fr/datasets/bd-ortho-r-historique'),
                          link('Licence Ouverte 2.0', 'https://www.etalab.gouv.fr/licence-ouverte-open-licence/'),
                          t('Mosaic de diversos vols', 'Mosaico de varios vuelos', 'Multi-date mosaic')])
    return ' · '.join([link('IGN España · AMS 1956–1957 / PNOA 2024',
                           'https://pnoa.ign.es/pnoa-imagen/visualizadores-y-servicios-web'),
                       link('CC BY 4.0 · scne.es', 'https://www.ign.es/web/ign/portal/politica-datos')])

def pictures(i, fr, t):
    cc = lambda v: link('CC BY ' + v, 'https://creativecommons.org/licenses/by/' + v + '/')
    sa = lambda v: link('CC BY-SA ' + v, 'https://creativecommons.org/licenses/by-sa/' + v + '/')
    wc = lambda who, file: link(who, 'https://commons.wikimedia.org/wiki/File:' + file)
    pub = t('Domini públic', 'Dominio público', 'Public domain')
    photos = {
        0: ('aneto', (1982, 2022), [link('I. Vidaller et al. (2023) · Fig. 2a–b', 'https://tc.copernicus.org/articles/17/3177/2023/tc-17-3177-2023.pdf#page=7'), '1982 · Fernando Biarge, Fototeca DPH', cc('4.0')]),
        1: ('montperdut', (1981, 2011), [link('J. I. López-Moreno et al. (2016) · Fig. 4', 'https://tc.copernicus.org/articles/10/681/2016/tc-10-681-2016.pdf#page=8'), cc('3.0')]),
        2: ('ossoue', (1911, 2011), ['L. Gaurier (1911) · P. René (2011)', link('R. Marti et al. (2015) · Fig. 2', 'https://tc.copernicus.org/articles/9/1773/2015/tc-9-1773-2015.pdf#page=8'), cc('3.0')]),
        3: ('maladeta', (1892, 2006), [wc('1892 · Eugène Trutat · Bibliothèque de Toulouse · TRU B 117', 'Moraine_du_glacier_de_la_Maladetta,_Luchon_(environs),_24_ao%C3%BBt_1892_(8140994717).jpg'), pub, wc('2006 · Pablo Moratinos', 'Maladeta.jpg'), sa('2.5')]),
        4: ('gabietous', (2020, 2022), [link('E. Izagirre et al. (2024) · Fig. 4', 'https://doi.org/10.1007/s42990-024-00149-z'), cc('4.0')]),
        5: ('taillon', (2006, 2013), [wc('2006 · Tigerente', 'Pic_du_Taillon_Pyrenees_20060821b.jpg'), sa('4.0'), wc('2013 · Jesús Alba Svitil', 'Glaciar_de_Taill%C3%B3n.jpg'), sa('3.0')]),
        11: ('inferns', (2016, 2022), [link('L. Cancer-Pomar et al. (2023) · Fig. 23', 'https://doi.org/10.3390/geosciences13020040'), cc('4.0')])
    }
    if i in photos:
        file, years, refs = photos[i]
        refs.append(t('Retalls o còpies reduïdes', 'Recortes o copias reducidas', 'Cropped or resized'))
        return [(f'{file}-{y}.webp', str(y)) for y in years], ' · '.join(refs)
    years = ['1950–65', t('IGN recent', 'IGN reciente', 'IGN mosaic')] if fr else ['1956–57', '2024']
    return [(f'vol-{i}-{k}.webp', y) for k,y in enumerate(years)], credits(fr, t)

def render(lang, text, i, data, box, story, css):
    n = LANG.index(lang)
    t = lambda *texts: texts[n]
    def fmt(x, dec=2):
        s = f'{abs(x):.{dec}f}'.rstrip('0').rstrip('.')
        return ('−' if x < 0 else '') + (s if lang == 'en' else s.replace('.', ','))
    def title_name(k):
        return t('Maladeta oriental', 'Maladeta oriental', 'Eastern Maladeta') if k == 3 else data[k][0][0]
    site, series, entries, massif, recent = data[i]
    fr = site[1] == 'FR'
    first, last = 2000, max(series)
    a, b = series[first][0], series[last][0]
    delta = fmt((b-a)*100/a, 1) + ' %'
    name = escape(title_name(i))
    atlas = prefix(lang) + 'glaceres.html'
    target = atlas + '#explora-gel/'
    change = target + f'canvi/{i}?pair=' + ('0' if recent else '2')
    history = target + f'memoria/{i}?h=sector'
    title = name + ' · ' + t('Glaceres del Pirineu', 'Glaciares del Pirineo', 'Glaciers of the Pyrenees')
    brand = t('La neu en xifres', 'La nieve en cifras', 'Snow in Numbers')
    desc = name + ' · ' + t(f'La superfície de gel cartografiada passa de {fmt(a)} ha el {first} a {fmt(b)} ha el {last}. Consulta el mapa, les fotografies i les fonts.',
                              f'La superficie de hielo cartografiada pasa de {fmt(a)} ha en {first} a {fmt(b)} ha en {last}. Consulta el mapa, las fotografías y las fuentes.',
                              f'Mapped ice area changed from {fmt(a)} ha in {first} to {fmt(b)} ha in {last}. Explore the map, photographs and sources.')
    # La navegació i els recursos compartits segueixen les versions de la pàgina mare.
    match = lambda expr: re.search(expr, text, re.S).group(1)
    nav = match(r'(<div class="pagines".*?</div>\s*</div>\s*</div>)\s*<div class="seccions"')
    langs = match(r'(<div class="idiomes".*?</div>)').replace('glaceres.html', 'glaceres/'+SLUG[i]+'.html')
    i18n = ''.join(re.findall(r'<script src="i18n/[^"]+"></script>', text))
    style = match(r'href="(estil.min.css[^"]*)"')
    common = match(r'src="(comu.js[^"]*)"')
    url = WEB + path(lang, i)
    alternates = '\n'.join(f'<link rel="alternate" hreflang="{l}" href="{WEB}{path(l if l in LANG else "ca", i)}">' for l in (*LANG, 'x-default'))
    country = t('França', 'Francia', 'France') if fr else t('Espanya', 'España', 'Spain')
    aspect = site[3].replace('O','W') if lang == 'en' else site[3]
    coords = f'{site[4]:.4f}° N · {abs(site[5]):.4f}° ' + ('E' if site[5] > 0 else t('O', 'O', 'W'))
    altitude = f' · <span>{recent[2]}–{recent[3]} m (2023)</span>' if recent else ''
    extra = ''
    if i == 3:
        extra = t('La sèrie de superfície només inclou el cos oriental.', 'La serie de superficie solo incluye el cuerpo oriental.', 'The area series only includes the eastern ice body.')
    if not recent:
        extra = t('CryoPyr no en publica cap contorn del 2023. Això no implica que el gel hagi desaparegut.', 'CryoPyr no publica un contorno de 2023 para este sector. Esto no implica que el hielo haya desaparecido.', 'CryoPyr has no 2023 outline for this sector. This does not imply the ice has disappeared.')
    bars, refs = [], []
    for y, (ha, _) in series.items():
        source, doi = SOURCES[y]
        bars.append(f'<li><span>{y} · {source}</span><b>{fmt(ha)} ha</b><i aria-hidden="true" style="--width:{ha/max(v[0] for v in series.values())*100:.3f}%"></i></li>')
        refs.append(link(f'{source} ({y})', 'https://doi.org/'+doi))
    if recent:
        refs += [link('Izagirre et al. (2024) · IPE-CSIC', 'https://doi.org/10.1007/s10113-024-02333-1'),
                 link('CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/')]
    opcc = ' · '.join(link('#'+str(row[0]), 'https://criosfera.opcc-ctp.org/ca/aparato-glaciar/'+row[4]+'/') for row in entries)
    if i == 4:
        opcc += ' · ' + link('Izagirre et al. (2024)', 'https://doi.org/10.1007/s42990-024-00149-z')
    back = f'{IMAGES}vol-{i}-1.webp'
    aerial = t('Ortofoto', 'Ortofoto', 'Orthophoto')
    date = t('mosaic de l’IGN francès', 'mosaico del IGN francés', 'IGN France mosaic') if fr else 'PNOA 2024'
    photo_set, photo_ref = pictures(i, fr, t)
    for img in [back] + [IMAGES+f for f, _ in photo_set]:
        if not (ROOT / img).is_file():
            raise FileNotFoundError(img)
    ratio = {0:'389/220', 1:'470/340', 2:'391/279', 4:'482/356', 5:'4/3', 11:'5/4'}.get(i, '3/2')
    photo = ''.join(f'<a href="{history}"><img loading="lazy" src="{IMAGES}{f}" alt="{escape(site[0])} · {y}"><span>{y}</span></a>' for f, y in photo_set)
    outlines = ''.join(outline(series[y][1], box, y) for y in (first, last))
    schema = {'@context':'https://schema.org', '@type':'WebPage', 'url':url, 'name':title,
              'description':desc, 'inLanguage':lang, 'image':WEB+back,
              'isPartOf':{'@type':'CollectionPage', 'url':WEB+atlas},
              'about':{'@type':'Place', 'name':name, 'geo':{'@type':'GeoCoordinates', 'latitude':site[4], 'longitude':site[5]}},
              'citation':['https://doi.org/'+SOURCES[y][1] for y in series]}
    sectors = ''.join(f'<a href="{path(lang, k)}">{escape(title_name(k))}</a>' for k in range(len(SLUG)) if k != i)
    return f'''<!doctype html>
<html lang="{lang}">
<head>
<meta charset="utf-8">
<base href="{'../' if lang == 'ca' else '../../'}">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{title} · {brand}</title>
<meta name="description" content="{desc}">
<link rel="canonical" href="{url}">
{alternates}
<meta property="og:url" content="{url}">
<meta property="og:type" content="article">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:image" content="{WEB}{back}">
<meta name="theme-color" content="#12345f">
<link rel="manifest" href="{prefix(lang)}manifest.webmanifest">
<link rel="icon" href="img/app/icona.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="img/app/apple-touch-icon.png">
<link rel="stylesheet" href="{style}">
<link rel="stylesheet" href="gel-pagina.css?v={css}">
<script>try{{const v=localStorage.getItem('tema');if(v==='fosc'||v==='clar')document.documentElement.dataset.tema=v}}catch(e){{}}</script>
<script type="application/ld+json">{json.dumps(schema, ensure_ascii=False).replace('<', '&lt;')}</script>
{i18n}
</head>
<body>
<header class="gp"><div class="contingut">
{langs}
<a class="gp-home" href="{atlas}">‹ {t('Glaceres del Pirineu','Glaciares del Pirineo','Glaciers of the Pyrenees')}</a>
<h1>{name}</h1>
<p>{escape(massif)} · {country} · {t('Orientació','Orientación','Aspect')} {aspect}{altitude}</p>
<nav>{nav}</nav>
</div></header>
<main class="cos-pagina gp-main">
<section class="dades gp-overview">
<div class="gp-stats">
<h2>{t('Canvi de superfície','Cambio de superficie','Area change')} · {first}–{last}</h2>
<div class="gp-number"><strong>{delta}</strong> {fmt(b-a)} ha</div>
<ul>{''.join(bars)}</ul>
<a class="gp-action" href="{change}">{t('Explora els canvis', 'Explora los cambios', 'Explore changes')} →</a>
</div>
<figure>
<a href="{change}" class="gp-map">
<img src="{back}" width="960" height="640" alt="{name} · {aerial} · {date}" fetchpriority="high">
<svg viewBox="0 0 960 640" aria-hidden="true">{outlines}</svg>
<span class="gp-key"><span>{first}</span><span>{last}</span></span>
</a>
<figcaption>{t('Límits del gel', 'Límites del hielo', 'Ice margins')} · {first} / {last} · {aerial} · {date}<br>{coords}</figcaption>
</figure>
<p class="gp-note">{f'<strong>{extra}</strong> ' if extra else ''}{t('Les superfícies provenen d’inventaris amb mètodes diferents. L’any del vol pot diferir del dels límits del gel.', 'Las superficies proceden de inventarios con métodos diferentes. El año del vuelo puede diferir del de los límites del hielo.', 'Survey methods vary between inventories. The image date can differ from the dates of the ice outlines.')}</p>
</section>
<section class="dades gp-history">
<h2>{t('La memòria del gel', 'La memoria del hielo', 'Glacier history')}</h2>
<p>{escape(story[n])}</p>
<div class="gp-photos" style="--ratio:{ratio}">{photo}</div>
<p class="gp-note">{photo_ref}</p>
<div class="gp-links">{link(t('Història i fotografies','Historia y fotografías','History and photographs'), history)}{link(t('Compara ortofotos','Compara ortofotos','Compare aerials'), atlas + '#gel-' + str(i))}{link(t('Viatge en el temps','Viaje en el tiempo','Time travel'), target + 'viatge/' + str(i))}</div>
</section>
<section class="dades gp-refs">
<h2>{t('Fonts i mètode','Fuentes y método','Sources and method')}</h2>
<p><b>{t('Inventaris','Inventarios','Inventories')}</b> · {' · '.join(refs)}</p>
<p><b>{t('Relat i arxiu de camp','Relato y archivo de campo','Field history and archive')}</b> · Jordi Camins / OPCC · {opcc}. {t('Enllaços externs sense supervisió ni autorització de l’OPCC.', 'Enlaces externos sin supervisión ni autorización del OPCC.', 'External links are not supervised or authorised by the OPCC.')}</p>
<p><b>{aerial}</b> · {credits(fr, t)} · {t('Consulta del 2 de gener de 2027','Consulta del 2 de enero de 2027','Accessed 2 January 2027')}</p>
<p>{link(t('Consulta tots els crèdits i les llicències','Consulta todos los créditos y las licencias','View all credits and licences'), atlas+'#fonts')}</p>
</section>
<section class="dades gp-index">
<h2>{t('Altres sectors del Pirineu','Otros sectores del Pirineo','Other Pyrenean sectors')}</h2>
<p>{t('Aquesta selecció inclou els 18 sectors amb ortofotos i contorns comparables. L’inventari complet de l’OPCC recull 93 aparells glacials.', 'Esta selección incluye los 18 sectores con ortofotos y contornos comparables. El inventario completo del OPCC recoge 93 aparatos glaciares.', 'These 18 sectors have aerial images and comparable outlines. The full OPCC inventory covers 93 ice bodies.')}</p>
<details><summary>{t('Tria un altre sector','Elige otro sector','Choose another sector')}</summary><div>{sectors}</div></details>
<p>{link(t('Inventari complet', 'Inventario completo', 'Full inventory'), atlas+'#opcc')} · {link(brand, prefix(lang) or './')}</p>
</section></main>
<script src="{common}"></script><i id="comu-llest" hidden></i>
<script>
function marcaGlaceres() {{
  document.querySelector('.barra-app .ba-mes')?.removeAttribute('aria-current');
  document.querySelector('.barra-app .ba-dades')?.setAttribute('aria-current','page');
}}
marcaGlaceres();
window.addEventListener('pageshow', marcaGlaceres);
matchMedia('(max-width: 700px), (pointer: coarse) and (max-height: 500px)').addEventListener?.('change',marcaGlaceres);
</script>
</body></html>
'''

def build():
    stories, boxes = archive()
    css = hashlib.sha256((ROOT / 'gel-pagina.css').read_bytes()).hexdigest()[:10]
    # El robot d'idiomes conserva les pàgines ja incloses al sitemap general.
    index = ROOT / 'sitemap.xml'
    xml = index.read_text(encoding='utf8')
    existing = set(re.findall(r'<loc>([^<]+)</loc>', xml))
    entries = []
    for lang in LANG:
        text = (ROOT / prefix(lang) / 'glaceres.html').read_text(encoding='utf8')
        data = list(inventory(text))
        for i in range(len(SLUG)):
            page = render(lang, text, i, data, boxes[i], stories[i], css)
            dest = ROOT / path(lang, i)
            dest.parent.mkdir(exist_ok=True)
            previous = dest.read_text(encoding='utf8') if dest.exists() else ''
            dest.write_text(page, encoding='utf8')
            url = WEB + path(lang, i)
            changed = previous != page
            if url not in existing or changed:
                alternates = ''.join(f'<xhtml:link rel="alternate" hreflang="{l}" href="{WEB}{path(l, i)}"/>' for l in LANG)
                row = f'<url><loc>{url}</loc><lastmod>{date.today().isoformat()}</lastmod><changefreq>monthly</changefreq><priority>0.7</priority>{alternates}</url>'
                if url in existing:
                    xml = re.sub(r'<url><loc>' + re.escape(url) + r'</loc>.*?</url>', row, xml)
                else:
                    entries.append('  ' + row)
    if entries:
        xml = xml.replace('</urlset>', '\n'.join(entries) + '\n</urlset>')
    index.write_text(xml, encoding='utf8')
    print(f'{len(LANG) * len(SLUG)} URL · sitemap.xml')

if __name__ == '__main__':
    build()
