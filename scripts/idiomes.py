#!/usr/bin/env python3
"""Genera les versions en castellà (es/) i anglès (en/) del web a partir de les pàgines en català.

Ús:  python scripts/idiomes.py            (genera es/ i en/, i actualitza català i sitemap)
     python scripts/idiomes.py --falten   (a més, escriu i18n/falten.json amb els textos sense traduir)

Les traduccions són a i18n/es.json i i18n/en.json (clau = text en català, valor = traducció).
Si un text no hi és, la pàgina traduïda el deixa en català: mai es trenca res.
Els textos que creen els scripts (gràfics, fitxes, taules...) els tradueix i18n/idioma.js
al navegador amb el mateix diccionari.
"""
import functools, json, os, re, sys, hashlib, html as htmlmod

import glaceres_idiomes
import credits           # el text de cada font de dades sota els gràfics (i18n/credits.json)
import xifra_portada   # la xifra del dia, escrita a la portada en cada idioma
import unitats           # número i unitat, sempre a la mateixa línia
import cronica_portada # última crònica, escrita a cronica.html en cada idioma
import dates_pagines   # data real de l'últim canvi de cada pàgina (lastmod del sitemap)

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = 'https://laneuenxifres.cat/'
IDIOMES = {'es': {'nom': 'Español', 'locale': 'es_ES', 'app': 'Nieve en cifras'}, 'en': {'nom': 'English', 'locale': 'en_GB', 'app': 'Snow in Numbers'}}
STORY = {'es': 'nieve-pirineo-story.jpg', 'en': 'snow-pyrenees-story.jpg'}   # nom del fitxer de la story en baixar-la
EXCLOSES = re.compile(r'^(google[0-9a-f]+|404|offline|widget|butlleti|panell|full-sortida)\.html$')
INLINE = {'a', 'b', 'i', 'strong', 'em', 'span', 'code', 'sub', 'sup', 'br', 'abbr', 'small', 'u', 'mark', 'time', 'kbd', 'q', 's', 'wbr'}
ATRIBUTS = ('title', 'alt', 'aria-label', 'placeholder')
META_TEXT = re.compile(r'^(description|og:title|og:description|og:image:alt|og:site_name|twitter:title|twitter:description)$')
LLETRES = re.compile(r'[A-Za-zÀ-ÿ]{2}')
TOKEN = re.compile(r'(<script\b.*?</script\s*>|<style\b.*?</style\s*>|<!--.*?-->|<svg\b.*?</svg\s*>|<[^>]+>)', re.S | re.I)


REGIONS = ('andorra/', 'arago/', 'luchon-navarra/', 'catalunya-nord-arieja/')   # portades d'altres regions: les escriu scripts/regions.py en els tres idiomes


def pagines():
    return sorted(f for f in os.listdir(ARREL) if f.endswith('.html') and not EXCLOSES.match(f))


def nom_tag(t):
    m = re.match(r'</?\s*([a-zA-Z0-9]+)', t)
    return m.group(1).lower() if m else ''


def norm(s):
    return re.sub(r'\s+', ' ', s).strip()


class Traductor:
    def __init__(self, dic):
        self.dic = dic
        self.falten = []
        self.idioma = None

    def t(self, s, origen=True):
        k = norm(s)
        if not k or not LLETRES.search(re.sub(r'<[^>]+>', '', k)):
            return s
        if k in self.dic and self.dic[k]:
            return self.dic[k]
        if origen and k not in self.falten:
            self.falten.append(k)
        return s

    def atributs(self, tag, origen=True):
        def rep(m):
            nom, q, val = m.group(1), m.group(2), m.group(3)
            if nom.lower() in ATRIBUTS:
                return '%s=%s%s%s' % (nom, q, htmlmod.escape(self.t(htmlmod.unescape(val), origen), quote=False).replace(q, '&quot;' if q == '"' else '&#39;'), q)
            return m.group(0)
        tag = re.sub(r'([a-zA-Z-]+)=(["\'])(.*?)\2', rep, tag)
        if nom_tag(tag) == 'meta':
            p = re.search(r'(?:name|property)=["\']([^"\']+)["\']', tag)
            if p and META_TEXT.match(p.group(1)):
                tag = re.sub(r'content=(["\'])(.*?)\1', lambda m: 'content=%s%s%s' % (m.group(1), htmlmod.escape(self.t(htmlmod.unescape(m.group(2)), origen), quote=False).replace('"', '&quot;'), m.group(1)), tag)
        return tag


def tradueix_html(src, tr):
    """Tradueix el text visible (agrupat per blocs, amb les etiquetes en línia dins) i els atributs."""
    peces = TOKEN.split(src)
    out, run = [], []

    def buida():
        if not run:
            return
        txt = ''.join(run)
        run.clear()
        out.append(tradueix_run(txt, tr))

    cap = True
    for i, p in enumerate(peces):
        if not p:
            continue
        es_tag = i % 2 == 1
        if not es_tag:
            run.append(p)
            continue
        low = p[:8].lower()
        if low.startswith('<script') or low.startswith('<style') or low.startswith('<!--') or low.startswith('<svg'):
            buida()
            if 'application/ld+json' in p[:60]:
                p = tradueix_jsonld(p, tr)
            out.append(p)
            continue
        nom = nom_tag(p)
        if nom in INLINE:
            run.append(tr.atributs(p))
        else:
            buida()
            out.append(tr.atributs(p))
    buida()
    return ''.join(out)


def trossos(txt):
    """Divideix un tros de HTML en línia en elements de primer nivell i text. None si està desequilibrat."""
    parts = TOKEN.split(txt)
    res, prof, act = [], 0, ''
    for i, p in enumerate(parts):
        if not p:
            continue
        if i % 2 == 0:
            if prof == 0:
                res.append(('t', p))
            else:
                act += p
            continue
        nom = nom_tag(p)
        tanca = p.startswith('</')
        sol = nom in ('br', 'wbr') or p.endswith('/>')
        if prof == 0 and sol:
            res.append(('e', p))
            continue
        if not tanca and not sol:
            prof += 1
            act += p
        elif tanca:
            prof -= 1
            act += p
            if prof < 0:
                return None
            if prof == 0:
                res.append(('e', act))
                act = ''
        else:
            act += p
    return res if prof == 0 else None


def tradueix_run(txt, tr):
    m = re.match(r'^(\s*)(.*?)(\s*)$', txt, re.S)
    cos = m.group(2)
    if not cos or not LLETRES.search(re.sub(r'<[^>]+>', ' ', cos)):
        return txt
    tr_ = trossos(cos)
    if tr_ and not any(k == 't' and LLETRES.search(v) for k, v in tr_):
        # Només elements (separats per espais): es tradueix l'interior de cadascun
        nou = ''
        for k, v in tr_:
            if k == 't':
                nou += v
                continue
            mm = re.match(r'^(<[^>]+>)(.*)(</[^>]+>)$', v, re.S)
            if not mm:
                nou += v
                continue
            nou += tr.atributs(mm.group(1)) + tradueix_run(mm.group(2), tr) + mm.group(3)
        return m.group(1) + nou + m.group(3)
    return m.group(1) + tr.t(cos) + m.group(3)


def tradueix_jsonld(bloc, tr):
    m = re.match(r'(<script[^>]*>)(.*)(</script\s*>)', bloc, re.S)
    try:
        dades = json.loads(m.group(2))
    except Exception:
        return bloc

    def rec(o):
        if isinstance(o, dict):
            for k, v in o.items():
                if k in ('name', 'description', 'alternateName', 'jobTitle', 'measurementTechnique') and isinstance(v, str):
                    o[k] = tr.t(v)
                elif k in ('keywords', 'knowsAbout', 'variableMeasured', 'measurementTechnique') and isinstance(v, list):
                    o[k] = [tr.t(x) if isinstance(x, str) else x for x in v]
                elif k == 'contentUrl' and isinstance(v, str) and tr.idioma and v.startswith(URL + 'dades/csv/ca/'):
                    o[k] = v.replace('/dades/csv/ca/', '/dades/csv/%s/' % tr.idioma)   # els CSV tenen la capçalera en cada idioma
                elif k in ('url', 'item') and isinstance(v, str) and tr.idioma and v.startswith(URL) and not v.startswith(URL + 'dades/'):
                    o[k] = url_idioma(v, tr.idioma)    # la pàgina en l'idioma de la pàgina (les dades són les mateixes)
                else:
                    rec(v)
        elif isinstance(o, list):
            for x in o:
                rec(x)
    rec(dades)
    return m.group(1) + '\n  ' + json.dumps(dades, ensure_ascii=False) + '\n  ' + m.group(3)


def url_idioma(u, idioma):
    resta = u[len(URL):]
    if any(resta.startswith(i + '/') for i in IDIOMES) or idioma == 'ca':
        return u
    return URL + idioma + '/' + resta


def jsonld_pagina(src, pag, idioma):
    """WebPage + BreadcrumbList (Inici › pàgina) per a les pàgines que no en porten de pròpies, fet amb el títol i la
    descripció ja traduïts de la mateixa pàgina: així Google entén l'estructura del web en els tres idiomes."""
    if pag == 'index.html' or re.search(r'<meta name="robots" content="noindex', src):
        return ''
    cap = src.split('</head>')[0]
    if re.search(r'"@type":\s*"(WebPage|AboutPage|CollectionPage)"', cap):
        return ''
    nom = re.search(r'<meta property="og:title" content="([^"]*)"', cap) or re.search(r'<title>(.*?)</title>', cap, re.S)
    desc = re.search(r'<meta name="description" content="([^"]*)"', cap)
    if not nom:
        return ''
    nom = htmlmod.unescape(nom.group(1)).split(' · ')[0].strip()
    web = {'ca': 'La neu en xifres', 'es': 'La nieve en cifras', 'en': 'Snow in Numbers'}[idioma]
    inici = {'ca': 'Inici', 'es': 'Inicio', 'en': 'Home'}[idioma]
    url = url_pagina(pag, idioma)
    og = re.search(r'<meta property="og:image" content="([^"]*)"', cap)
    pg = {'@type': 'WebPage', '@id': url + '#pagina', 'url': url, 'name': nom, 'inLanguage': idioma,
          'isPartOf': {'@type': 'WebSite', '@id': URL + '#web', 'name': web, 'url': url_pagina('index.html', idioma)},
          'breadcrumb': {'@id': url + '#molla'}}
    if desc:
        pg['description'] = htmlmod.unescape(desc.group(1))
    if og:
        pg['primaryImageOfPage'] = {'@type': 'ImageObject', 'url': og.group(1), 'width': 2400, 'height': 1260}
    ld = {'@context': 'https://schema.org', '@graph': [pg, {'@type': 'BreadcrumbList', '@id': url + '#molla', 'itemListElement': [
        {'@type': 'ListItem', 'position': 1, 'name': inici, 'item': url_pagina('index.html', idioma)},
        {'@type': 'ListItem', 'position': 2, 'name': nom, 'item': url}]}]}
    return '\n  <script type="application/ld+json">' + json.dumps(ld, ensure_ascii=False).replace('</', '<\\/') + '</script>'


def url_pagina(pag, idioma):
    camí = '' if pag == 'index.html' else pag
    return URL + ('' if idioma == 'ca' else idioma + '/') + camí


def bloc_cap(pag, idioma='ca', src=''):
    l = ['<!-- idiomes:inici (generat per scripts/idiomes.py) -->' + jsonld_pagina(src, pag, idioma)]
    for idi in ['ca'] + list(IDIOMES):
        l.append('  <link rel="alternate" hreflang="%s" href="%s">' % (idi, url_pagina(pag, idi)))
    l.append('  <link rel="alternate" hreflang="x-default" href="%s">' % url_pagina(pag, 'ca'))
    l.append('  <style>.idiomes{position:absolute;top:0;right:0;z-index:3;display:flex;gap:2px;font-size:.82rem;font-weight:600}'
             '.idiomes a{color:#fff;text-decoration:none;padding:3px 7px;border-radius:6px;opacity:.75;letter-spacing:.03em}'
             '.idiomes a:hover{opacity:1;background:rgba(255,255,255,.15)}'
             '.idiomes a[aria-current]{opacity:1;background:rgba(255,255,255,.22)}'
             'header .contingut{padding-right:0}@media(max-width:600px){.idiomes{font-size:.75rem}}</style>')
    l.append('  <!-- idiomes:fi -->')
    return '\n'.join(l)


def selector(pag, actual):
    """Enllaços CA · ES · EN. A les pàgines traduïdes hi ha <base href="../">, per això els camins són des de l'arrel."""
    cami = './' if pag == 'index.html' else pag
    noms = {'ca': 'Català', 'es': 'Español', 'en': 'English'}
    l = []
    for idi in ['ca'] + list(IDIOMES):
        href = cami if idi == 'ca' else idi + '/' + ('' if pag == 'index.html' else pag)
        cur = ' aria-current="true"' if idi == actual else ''
        l.append('<a href="%s" hreflang="%s" lang="%s" title="%s"%s>%s</a>' % (href, idi, idi, noms[idi], cur, idi.upper()))
    return '<!-- idiomes:selector --><div class="idiomes" role="navigation" aria-label="Idioma · Language">' + ''.join(l) + '</div><!-- /idiomes:selector -->'


def posa_blocs(src, pag, idioma):
    src = re.sub(r'\s*<!-- idiomes:inici.*?<!-- idiomes:fi -->', '', src, flags=re.S)
    src = re.sub(r'\n[ \t]*<!-- idiomes:selector -->.*?<!-- /idiomes:selector -->', '', src, flags=re.S)
    cap = bloc_cap(pag, idioma, src)
    src = re.sub(r'(</head>)', lambda m: cap + '\n' + m.group(1), src, count=1)
    src = re.sub(r'(<header\b[^>]*>.*?<div class="contingut">)(?:\n[ \t]*(?=\n))+', r'\1', src, count=1, flags=re.S)
    src = re.sub(r'(<header\b[^>]*>.*?<div class="contingut">)', lambda m: m.group(1) + '\n    ' + selector(pag, idioma), src, count=1, flags=re.S)
    return src


def enllacos(src, pag, idioma, pags):
    """Amb <base href="../"> els enllaços a pàgines i a #àncores han d'apuntar a la carpeta de l'idioma."""
    prop = '' if pag == 'index.html' else pag

    def rep(m):
        pre, q, href = m.group(1), m.group(2), m.group(3)
        if href.startswith('#'):
            return '%s%s%s/%s%s%s' % (pre, q, idioma, prop, href, q)
        base, _, frag = href.partition('#')
        if base in ('./', '', 'index.html') and not href.startswith('#'):
            if base == '' and not frag:
                return m.group(0)
            return '%s%s%s/%s%s' % (pre, q, idioma, ('#' + frag) if frag else '', q)
        if base in pags or base in REGIONS or re.match(r'^(cims|estacions|refugis|rutes|gruix)/[\w-]+\.html$', base):   # també les pàgines de scripts/llocs.py
            return '%s%s%s/%s%s' % (pre, q, idioma, href, q)
        return m.group(0)
    return re.sub(r'(<a\b[^>]*?\shref=)(["\'])([^"\']*)\2', rep, src)


def genera(idioma, dic, falten):
    tr = Traductor(dic)
    tr.idioma = idioma
    pags = pagines()
    os.makedirs(os.path.join(ARREL, idioma), exist_ok=True)
    for pag in pags:
        src = open(os.path.join(ARREL, pag), encoding='utf-8').read()
        src = re.sub(r'\s*<!-- idiomes:inici.*?<!-- idiomes:fi -->', '', src, flags=re.S)
        src = re.sub(r'\n[ \t]*<!-- idiomes:selector -->.*?<!-- /idiomes:selector -->', '', src, flags=re.S)
        if pag == 'index.html':
            src = xifra_portada.neutre(src)   # la xifra del dia no es tradueix: es torna a escriure, sencera, en cada idioma
        if pag == 'cronica.html':
            src = cronica_portada.neutre(src)   # ídem amb l'última crònica
        src = credits.buida(src)
        nou = (glaceres_idiomes.tradueix(src, idioma) if pag == 'glaceres.html'
               else credits.posa(tradueix_html(src, tr), idioma))
        nou = enllacos(nou, pag, idioma, pags)
        nou = re.sub(r'<html lang="ca"', '<html lang="%s"' % idioma, nou, count=1)
        nou = nou.replace('content="ca_ES"', 'content="%s"' % IDIOMES[idioma]['locale'])
        nou = nou.replace('"inLanguage": "ca"', '"inLanguage": "%s"' % idioma)
        nou = nou.replace('"@id": "%s#pagina"' % url_pagina(pag, 'ca'), '"@id": "%s#pagina"' % url_pagina(pag, idioma))   # dades estructurades escrites a mà (sobre.html)
        for prop in ('canonical', ):
            nou = re.sub(r'(<link rel="canonical" href=")[^"]*', lambda m: m.group(1) + url_pagina(pag, idioma), nou)
        nou = nou.replace('/img/og.jpg"', '/img/og_%s.jpg"' % idioma)
        # Botó «Story» de la portada: la imatge vertical en l'idioma de la pàgina (xarxes/story.py fa story_es/story_en)
        nou = nou.replace('id="rd-story" href="img/story.jpg" download="neu-pirineu-story.jpg"',
                          'id="rd-story" href="img/story_%s.jpg" download="%s"' % (idioma, STORY[idioma]))   # targeta per a xarxes en l'idioma (xarxes/targeta.py)
        # Premsa: la targeta i la story que s'ensenyen són les de l'idioma de la pàgina (els enllaços de sota ja donen les tres)
        nou = re.sub(r'<a href="img/(og|story)\.jpg"( download(?:="[^"]*")?)><img src="img/\1\.jpg"',
                     lambda m: '<a href="img/{0}_{1}.jpg"{2}><img src="img/{0}_{1}.jpg"'.format(m.group(1), idioma, m.group(2)), nou)
        nou = nou.replace('<a href="img/story_%s.jpg" download="neu-pirineu-story.jpg">' % idioma, '<a href="img/story_%s.jpg" download="%s">' % (idioma, STORY[idioma]))
        nou = re.sub(r'/img/og/([\w-]+)\.jpg"', lambda m: '/img/og/%s_%s.jpg"' % (m.group(1), idioma), nou)   # targeta pròpia de la pàgina
        # App instal·lable: manifest de l'idioma (es/manifest.webmanifest) i nom a la pantalla d'inici
        nou = nou.replace('<link rel="manifest" href="manifest.webmanifest">', '<link rel="manifest" href="%s/manifest.webmanifest">' % idioma)
        nou = nou.replace('<meta name="apple-mobile-web-app-title" content="Neu en xifres">', '<meta name="apple-mobile-web-app-title" content="%s">' % IDIOMES[idioma]['app'])
        nou = re.sub(r'(<meta property="og:url" content=")[^"]*', lambda m: m.group(1) + url_pagina(pag, idioma), nou)
        nou = nou.replace('href="cronica.xml"', 'href="%s/cronica.xml"' % idioma)   # canal RSS de la crònica en l'idioma
        nou = re.sub(r'(<meta charset="utf-8">)', '\\1\n  <base href="../">\n  <script src="i18n/%s.js?v=%s"></script>\n  <script src="i18n/idioma.js?v=%s"></script>' % (*dic_pagina(idioma, pag, src, dic), V_IDIOMA), nou, count=1)
        if pag == 'index.html':
            nou = xifra_portada.aplica(nou, idioma, xifra_portada.llegeix_avui())
        if pag == 'cronica.html':
            nou = cronica_portada.aplica(nou, idioma)
        nou = posa_blocs(unitats.html(nou), pag, idioma)
        nou = '<!-- Pàgina generada automàticament per scripts/idiomes.py a partir de ../%s. No l\'editis a mà. -->\n' % pag + nou
        open(os.path.join(ARREL, idioma, pag), 'w', encoding='utf-8').write(nou)
    falten[idioma] = tr.falten


_FONTS = None


# Versió d'i18n/idioma.js: un resum del contingut, com la dels diccionaris. Amb un número pujat a mà, dues branques hi van posar el
# mateix el 26-12-2026 i qui ja havia vist el web es va quedar amb el fitxer vell
V_IDIOMA = hashlib.md5(open(os.path.join(ARREL, 'i18n', 'idioma.js'), 'rb').read()).hexdigest()[:8]
# Pàgines que porten a la capçalera només els textos que necessiten per arrencar (i18n/<idioma>-<pàgina>.js, ~5 KB comprimit
# en lloc de ~50): al mòbil lent, el diccionari general endarreria més de mig segon el mapa de la crònica
DIC_CURT = ('cronica.html',)


def neteja(t):
    """Codi JS o JSON sense escapades ni espais durs, per buscar-hi textos."""
    t = re.sub(r'\\u([0-9a-fA-F]{4})', lambda m: chr(int(m.group(1), 16)), t)
    t = t.replace("\\'", "'").replace('\\"', '"').replace('\\n', ' ')
    return t.replace('\u00a0', ' ').replace('\u202f', ' ')


def trossos_html(h):
    """El que un script pot escriure des d'una pàgina: els scripts de dins i els atributs data-*."""
    return re.findall(r'<script\b[^>]*>(.*?)</script\s*>', h, re.S | re.I) + [htmlmod.unescape(x) for x in re.findall(r'\sdata-[\w-]+="([^"]*)"', h)]


def dic_pagina(idioma, pag, src, dic):
    """(nom, versió) del diccionari que la pàgina carrega a la capçalera. El general, o el curt si és a DIC_CURT: els textos
    dels scripts que la pàgina demana i els d'inicials.json que hi surten. La resta arriba després (idioma.js, secció 6):
    primer el general i després i18n/<idioma>-resta.js."""
    ini = inicials()
    if pag not in DIC_CURT or ini is None:
        return idioma, VERSIO_DIC[idioma]
    # app.js el demana comu.js a totes les pàgines; vendor/ no té textos en català
    js = [f for f in re.findall(r'<script\b[^>]*\ssrc="([\w-]+\.js)\b', src)] + ['app.js']
    fonts = neteja('\n'.join([open(os.path.join(ARREL, f), encoding='utf-8').read() for f in js] + trossos_html(src)))
    fix = neteja(htmlmod.unescape(re.sub(r'<(script|style)\b.*?</\1\s*>|<[^>]+>', '\n', src, flags=re.S | re.I)))
    t = {k: v for k, v in curts(dic).items() if surt_dels_scripts(k, fonts) or (k in ini and k in fix)}
    nom = '%s-%s' % (idioma, pag[:-5])
    cos = '/* Generat per scripts/idiomes.py a partir de i18n/%s.json: només els textos que %s necessita per arrencar */\nwindow.I18N=%s;\n' % (
        idioma, pag, json.dumps({'idioma': idioma, 't': t, 'resta': 'i18n/%s.js?v=%s' % (idioma, VERSIO_DIC[idioma])}, ensure_ascii=False, separators=(',', ':')))
    open(os.path.join(ARREL, 'i18n', nom + '.js'), 'w', encoding='utf-8').write(cos)
    return nom, hashlib.md5(cos.encode()).hexdigest()[:8]


def curts(dic):
    """Els textos curts sense etiquetes: són els que poden sortir dels scripts."""
    return {k: v for k, v in dic.items() if v and '<' not in k and len(k) < 400}


def fonts_execucio():
    """Tot el text que poden escriure els scripts al navegador: codi JS, dades JSON, scripts de dins de les pàgines
    i atributs data-* (que alguns scripts copien a la pàgina). Normalitzat (sense escapades) per poder-hi buscar."""
    global _FONTS
    if _FONTS is not None:
        return _FONTS
    trossos, textos = [], set()
    salta = re.compile(r'^\./(?:\.git|node_modules|i18n|es|en)(?:/|$)')
    for d, dirs, fs in os.walk(ARREL):
        rel = './' + os.path.relpath(d, ARREL).replace(os.sep, '/')
        if rel == './.':
            rel = '.'
        if salta.match(rel + '/'):
            dirs[:] = []
            continue
        for f in fs:
            p = os.path.join(d, f)
            if f.endswith(('.js', '.mjs')):
                trossos.append(open(p, encoding='utf-8', errors='ignore').read())
            elif f.endswith(('.json', '.geojson')) and os.path.getsize(p) < 30e6:
                # De les dades només calen els textos amb lletres (sense coordenades ni números): molt més curt per buscar-hi
                for x in re.findall(r'"((?:[^"\\]|\\.)*)"', open(p, encoding='utf-8', errors='ignore').read()):
                    if x not in textos and LLETRES.search(x):
                        textos.add(x)
            elif f.endswith('.html'):
                trossos += trossos_html(open(p, encoding='utf-8', errors='ignore').read())
    _FONTS = neteja('\n'.join(trossos) + '\n' + '\n'.join(sorted(textos)))
    return _FONTS


# Trossos d'un text tal com els pot escriure un script: entre números, {n} i els signes que separen
# (els mateixos que fa servir i18n/idioma.js per traduir a trossos)
TALL = re.compile(r'\{\d+\}|[-−+]?\d[\d.,:]*|[·:;,()|—–/=→←↑↓«»"\[\]]|\s-\s')


PARAULA = re.compile(r'[^\W\d_]+')


class Cercador:
    """«t in fonts», molt més de pressa (la recerca directa són uns 40 s per execució): els textos no tenen salts de línia i,
    per tant, només cal mirar les línies on surten les seves paraules."""
    def __init__(self, fonts):
        self.linies = list(dict.fromkeys(fonts.split('\n')))
        self.on = {}                       # paraula -> línies on surt
        for i, l in enumerate(self.linies):
            for p in set(PARAULA.findall(l)):
                self.on.setdefault(p, []).append(i)
        self.juntes = '\n'.join(self.on)

    def linies_amb(self, tros):
        """Línies on surt una paraula que conté aquest tros de paraula."""
        res, i = set(), self.juntes.find(tros)
        while i >= 0:
            ini, fi = self.juntes.rfind('\n', 0, i) + 1, self.juntes.find('\n', i)
            fi = len(self.juntes) if fi < 0 else fi
            res.update(self.on[self.juntes[ini:fi]])
            i = self.juntes.find(tros, fi)
        return res

    def __contains__(self, t):
        ps = PARAULA.findall(t)
        if not ps:
            return any(t in l for l in self.linies)
        # Les paraules de dins hi han de ser senceres; la primera i l'última poden ser només un tros d'una altra
        dins = ps[1:-1]
        if any(p not in self.on for p in dins):
            return False
        candidates = min((self.on[p] for p in dins), key=len) if dins else self.linies_amb(max(ps, key=len))
        return any(t in self.linies[i] for i in candidates)


@functools.lru_cache(maxsize=4)
def cercador(fonts):
    return Cercador(fonts)


@functools.lru_cache(maxsize=None)
def surt_dels_scripts(k, fonts):
    """Cert si cada tros amb lletres del text català surt en algun script o dada: llavors el navegador el pot
    necessitar per als textos que escriuen els scripts en arrencar."""
    kk = k.replace('\u00a0', ' ').replace('\u202f', ' ')
    for tros in TALL.split(kk):
        tros = tros.strip(' .!?…\'')
        if len(tros) < 3 or not LLETRES.search(tros):
            continue
        if tros not in cercador(fonts):
            return False
    return True


def inicials():
    """Textos que el navegador tradueix mentre es carrega alguna pàgina (registrats amb scripts/i18n_inicials.py):
    trossos fixos de l'HTML que la traducció de la pàgina no cobreix i que idioma.js arregla en arribar."""
    p = os.path.join(ARREL, 'i18n', 'inicials.json')
    return set(json.load(open(p, encoding='utf-8'))) if os.path.exists(p) else None


def dic_navegador(idioma, dic):
    """Només els textos curts sense etiquetes: són els que poden sortir dels scripts.
    Es parteix en dos fitxers: i18n/<idioma>.js (el que poden escriure els scripts; es carrega a la capçalera) i
    i18n/<idioma>-resta.js (textos que només surten fixos a l'HTML, que ja arriba traduït; idioma.js el demana
    quan la pàgina ja s'ha carregat, per si de cas). Al mòbil lent, el diccionari sencer (~90 KB comprimit)
    endarreria mig segon el primer dibuix de les pàgines en castellà i en anglès."""
    d = curts(dic)
    fonts = fonts_execucio()
    ini = inicials()
    if ini is None:   # sense la llista de textos d'arrencada no es parteix: tot el diccionari a la capçalera, com abans
        prim = d
    else:
        prim = {k: v for k, v in d.items() if k in ini or surt_dels_scripts(k, fonts)}
    resta = {k: v for k, v in d.items() if k not in prim}
    if not resta:
        js = '/* Generat per scripts/idiomes.py a partir de i18n/%s.json */\nwindow.I18N=%s;\n' % (idioma, json.dumps({'idioma': idioma, 't': prim}, ensure_ascii=False, separators=(',', ':')))
        open(os.path.join(ARREL, 'i18n', idioma + '.js'), 'w', encoding='utf-8').write(js)
        return hashlib.md5(js.encode()).hexdigest()[:8]
    jr = '/* Generat per scripts/idiomes.py a partir de i18n/%s.json: textos que només surten fixos a l\'HTML */\nwindow.I18N_AFEGEIX&&I18N_AFEGEIX(%s);\n' % (idioma, json.dumps(resta, ensure_ascii=False, separators=(',', ':')))
    open(os.path.join(ARREL, 'i18n', idioma + '-resta.js'), 'w', encoding='utf-8').write(jr)
    vr = hashlib.md5(jr.encode()).hexdigest()[:8]
    js = '/* Generat per scripts/idiomes.py a partir de i18n/%s.json */\nwindow.I18N=%s;\n' % (idioma, json.dumps({'idioma': idioma, 't': prim, 'resta': 'i18n/%s-resta.js?v=%s' % (idioma, vr)}, ensure_ascii=False, separators=(',', ':')))
    open(os.path.join(ARREL, 'i18n', idioma + '.js'), 'w', encoding='utf-8').write(js)
    return hashlib.md5(js.encode()).hexdigest()[:8]


def sitemap():
    p = os.path.join(ARREL, 'sitemap.xml')
    src = open(p, encoding='utf-8').read()
    urls = re.findall(r'<url>.*?</url>', src, re.S)
    nous, fets = [], set()
    urls += ['<url><loc>%s%s</loc><changefreq>daily</changefreq><priority>0.8</priority></url>' % (URL, reg) for reg in REGIONS]     # si ja hi són, no es repeteixen
    urls.append('<url><loc>%sglaceres.html</loc><lastmod>2027-01-01</lastmod><changefreq>monthly</changefreq><priority>0.8</priority></url>' % URL)
    for u in urls:
        loc = re.search(r'<loc>(.*?)</loc>', u).group(1)
        if loc in fets or any(loc.startswith(URL + i + '/') for i in IDIOMES):
            continue
        fets.add(loc)
        pag = loc[len(URL):] or 'index.html'
        resta = re.sub(r'<loc>.*?</loc>|<xhtml:link[^>]*/>', '', u)
        resta = re.sub(r'^<url>\s*|\s*</url>$', '', resta.strip()).strip()
        alt = ''.join('<xhtml:link rel="alternate" hreflang="%s" href="%s"/>' % (i, url_pagina(pag, i)) for i in ['ca'] + list(IDIOMES))
        for idi in ['ca'] + list(IDIOMES):
            nous.append('  <url><loc>%s</loc>%s%s</url>' % (url_pagina(pag, idi), resta, alt))
    out = ('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n'
           + '\n'.join(nous) + '\n</urlset>\n')
    open(p, 'w', encoding='utf-8').write(dates_pagines.posa(out))


VERSIO_DIC = {}

if __name__ == '__main__':
    falten = {}
    dics = {}
    for idi in IDIOMES:
        f = os.path.join(ARREL, 'i18n', idi + '.json')
        dics[idi] = json.load(open(f, encoding='utf-8')) if os.path.exists(f) else {}
        VERSIO_DIC[idi] = dic_navegador(idi, dics[idi])
    for idi in IDIOMES:
        genera(idi, dics[idi], falten)
    for pag in pagines():
        p = os.path.join(ARREL, pag)
        src = open(p, encoding='utf-8').read()
        nou = posa_blocs(src, pag, 'ca')
        if nou != src:
            open(p, 'w', encoding='utf-8').write(nou)
    sitemap()
    # Les fitxes de cims/, estacions/ i rutes/ (scripts/llocs_pagines.py) copien les etiquetes del diccionari un cop al
    # dia: aquí es posen al dia les versions, perquè cap pàgina demani un diccionari vell
    for idi in IDIOMES:
        for d, _, fs in os.walk(os.path.join(ARREL, idi)):
            for f in fs:
                if not f.endswith('.html'):
                    continue
                p = os.path.join(d, f)
                src = open(p, encoding='utf-8').read()
                nou = re.sub(r'i18n/%s\.js\?v=[0-9a-z]+' % idi, 'i18n/%s.js?v=%s' % (idi, VERSIO_DIC[idi]), src)
                nou = re.sub(r'i18n/idioma\.js\?v=[0-9a-z]+', 'i18n/idioma.js?v=' + V_IDIOMA, nou)
                if nou != src:
                    open(p, 'w', encoding='utf-8').write(nou)
    for idi in IDIOMES:
        print('%s: %d textos sense traduir' % (idi, len(falten[idi])))
    if '--falten' in sys.argv:
        json.dump(falten, open(os.path.join(ARREL, 'i18n', 'falten.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
