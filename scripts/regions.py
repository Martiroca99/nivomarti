#!/usr/bin/env python3
"""La portada per a altres regions: andorra/index.html es genera a partir d'index.html.

Tot el web és el mateix (codi, estils, mapa i gràfics); només canvien els límits d'anàlisi. Les dades de cada regió tenen el
mateix format que les de dades/ i són a <regió>/dades/ (scripts/andorra.py). Aquí:

  · la pàgina porta <base href="../">, com es/ i en/, i un script curt que envia les peticions de «dades/…» a la regió;
  · es canvien els textos que parlen del Pirineu català, de les zones nivoclimàtiques o dels 1.000 m;
  · es treuen els blocs que no tenen dades d'aquella regió (estacions XEMA, BPA, VIIRS, MODIS i el visor d'Earth Engine).

Si index.html canvia i un d'aquests punts ja no hi és, l'script falla i diu quin: així no es publica mai una pàgina mig feta.

Ús:
    python scripts/regions.py              # escriu <regió>/index.html si ha canviat
    python scripts/regions.py --comprova   # no escriu res; falla si la pàgina no és la que toca
"""
import json
import os
import re
import sys

import idiomes
import xifra_portada

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = 'https://laneuenxifres.cat/'
AVIS = '<!-- Generat per scripts/regions.py a partir d\'index.html: no l\'editis a mà -->'


PROCEDENCIA = {
    'ca': '<p class="procedencia">Font: Sentinel-2 (ESA/Copernicus), mateix mètode que al Pirineu català (<a href="com-funciona.html#parametres">tots els paràmetres</a>) '
          'però amb una altra màscara de núvols · contrastat amb {estacions} estacions d\'Andorra: el mapa i l\'estació coincideixen el {exactitud} % de les vegades i, '
          'quan hi ha {gruix} cm de neu o més, el mapa la veu el {vista} % (<a href="{parelles}" download>{n} comparacions</a>) · límits de les parròquies: '
          '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>, no oficials · <a href="sobre.html#citar">com citar-ho</a></p>',
    'es': '<p class="procedencia">Fuente: Sentinel-2 (ESA/Copernicus), mismo método que en el Pirineo catalán (<a href="com-funciona.html#parametres">todos los parámetros</a>) '
          'pero con otra máscara de nubes · contrastado con {estacions} estaciones de Andorra: el mapa y la estación coinciden el {exactitud} % de las veces y, '
          'cuando hay {gruix} cm de nieve o más, el mapa la ve el {vista} % (<a href="{parelles}" download>{n} comparaciones</a>) · límites de las parroquias: '
          '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>, no oficiales · <a href="sobre.html#citar">cómo citarlo</a></p>',
    'en': '<p class="procedencia">Source: Sentinel-2 (ESA/Copernicus), same method as in the Catalan Pyrenees (<a href="com-funciona.html#parametres">all parameters</a>) '
          'but with a different cloud mask · checked against {estacions} stations in Andorra: map and station agree {exactitud} % of the time and, '
          'when there are {gruix} cm of snow or more, the map sees it {vista} % of the time (<a href="{parelles}" download>{n} comparisons</a>) · parish boundaries: '
          '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>, not official · <a href="sobre.html#citar">how to cite</a></p>',
}


def procedencia(carpeta, idioma):
    """La línia de fonts, amb el resultat de comparar el mapa amb les estacions de la regió (qualitat/valida_andorra.py)."""
    with open(os.path.join(ARREL, carpeta, 'dades', 'validacio.json'), encoding='utf-8') as f:
        v = json.load(f)
    f, g = v['fiables'], v['neu_10cm']
    return PROCEDENCIA[idioma].format(
        estacions=f['estacions'], exactitud=round(100 * f['exactitud']), gruix=v['parametres']['gruix_min_cm'], vista=round(100 * g['vista'] / g['n']),
        parelles=carpeta + '/dades/validacio_parelles.csv', n=format(f['n'], ',').replace(',', ',' if idioma == 'en' else '.'))


ANDORRA = {
    'carpeta': 'andorra',
    'titol': 'Hi ha neu a Andorra? Superfície nevada, cota i mapa · La neu en xifres',
    'descripcio': "Superfície nevada, cota de neu i orientació a Andorra i a cada parròquia, amb cada imatge nova del satèl·lit Sentinel-2.",
    # Límits de les gràfiques de cota: el punt més baix és a uns 840 m i el més alt, a 2.942 m
    'cota_min': 800, 'cota_max': 3000,
    'enllacos': '''<div class="rd-graella">
      <a class="rd-k" id="rd-allaus" href="https://www.meteo.ad/estatneu" target="_blank" rel="noopener"><span class="rd-et" data-ic="⚠️">Perill d'allaus</span><span class="rd-v">Butlletí oficial</span><span class="rd-s">Servei Meteorològic d'Andorra, zones nord, centre i sud</span></a>
      <a class="rd-k" id="rd-previsio" href="https://www.meteo.ad/" target="_blank" rel="noopener"><span class="rd-et" data-ic="🌨">Previsió</span><span class="rd-v">meteo.ad</span><span class="rd-s">Predicció oficial del Servei Meteorològic d'Andorra</span></a>
    </div>''',
    # Al globus d'un punt amb pendent: l'ICGC no cobreix Andorra
    'allaus': '<a href="https://www.meteo.ad/estatneu" target="_blank" rel="noopener">Butlletí d\'allaus d\'Andorra (meteo.ad)</a>',
}

# Fins que la regió no respon, res no ha de caure a les dades de Catalunya: per això el canvi es fa a cada petició
SCRIPT = '''<script>/* Regió: les peticions de «dades/…» van a %(carpeta)s/dades/ (el relleu és el mateix per a tot el Pirineu) */
  (function () {
    var R = '%(carpeta)s/', baixa = window.fetch, src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
    function cami(u) { return typeof u === 'string' && /^dades\\/(?!relleu\\/)/.test(u) ? R + u : u; }
    window.regio = '%(carpeta)s';
    window.regioAllaus = %(allaus)s;
    window.fetch = function (u, op) {
      var v = cami(u);
      if (v === u) { return baixa.apply(this, arguments); }
      // Dades que la regió no té: es respon que no hi són, sense demanar-les
      if (/\\/dades\\/(clima|bosc|validacio|observacions)/.test(v)) { return Promise.resolve(new Response('', { status: 404 })); }
      return baixa.call(this, v, op).then(function (r) {
        if (!r.ok || !/\\.json(\\?|$)/.test(v)) { return r; }
        return r.text().then(function (t) { return new Response(t.replace(/"dades\\//g, '"' + R + 'dades/'), { status: 200, headers: { 'Content-Type': 'application/json' } }); });
      });
    };
    Object.defineProperty(HTMLImageElement.prototype, 'src', { configurable: true, enumerable: true, get: src.get, set: function (u) { src.set.call(this, cami(u)); } });
  })();</script>
'''


class Pagina:
    def __init__(self, html):
        self.h = html

    def canvia(self, vell, nou, n=1):
        """Canvia un text que ha de sortir exactament n vegades (n=None: almenys una)."""
        k = self.h.count(vell)
        if k != n and not (n is None and k):
            raise SystemExit('regions.py: esperava %s vegades i n\'hi ha %d: %s' % (n or 'algunes', k, vell[:120]))
        self.h = self.h.replace(vell, nou)

    def patro(self, patro, nou, n=1):
        self.h, k = re.subn(patro, nou if callable(nou) else lambda m: nou, self.h, flags=re.S)
        if k != n:
            raise SystemExit('regions.py: esperava %d vegades i n\'hi ha %d: %s' % (n, k, patro[:120]))

    def treu(self, inici, etiqueta=None):
        """Treu l'element que comença amb `inici` fins a la seva etiqueta de tancament."""
        i = self.h.find(inici)
        if i < 0 or self.h.count(inici) != 1:
            raise SystemExit('regions.py: no trobo (o surt més d\'un cop): ' + inici)
        et = etiqueta or re.match(r'<(\w+)', inici).group(1)
        fons = 0
        for m in re.compile(r'<(/?)%s\b' % et).finditer(self.h, i):
            fons += -1 if m.group(1) else 1
            if not fons:
                self.h = self.h[:i] + self.h[self.h.index('>', m.end()) + 1:]
                return
        raise SystemExit('regions.py: sense tancar: ' + inici)


def xifres(r, p):
    """La xifra del dia escrita a l'HTML, amb les mateixes frases que la portada."""
    with open(os.path.join(ARREL, r['carpeta'], 'dades', 'avui.json'), encoding='utf-8') as f:
        x = xifra_portada.textos(json.load(f), 'ca')
    p.h = xifra_portada._posa(p.h, x or xifra_portada.BUIT)


def genera_andorra(html):
    r = ANDORRA
    base, c0, c1 = URL + r['carpeta'] + '/', r['cota_min'], r['cota_max']
    p = Pagina(html)
    xifres(r, p)

    # ---- capçalera del document
    p.canvia('<html lang="ca">', '<html lang="ca" data-regio="%s">\n%s' % (r['carpeta'], AVIS))
    p.canvia('  <meta charset="utf-8">\n', '  <meta charset="utf-8">\n  <base href="../">\n' + SCRIPT % dict(r, allaus=json.dumps(r['allaus'], ensure_ascii=False)))
    p.patro(r'<title>.*?</title>', '<title>%s</title>' % r['titol'])
    p.patro(r'(<meta (?:property|name)="(?:og|twitter):description" content=")[^"]*', lambda m: m[1] + r['descripcio'], 2)
    p.patro(r'(<meta (?:property|name)="(?:og|twitter):title" content=")[^"]*', lambda m: m[1] + 'La neu a Andorra en xifres', 2)
    p.patro(r'(<meta (?:property|name)="(?:og|twitter):image" content=")[^"]*', lambda m: m[1] + URL + 'img/og/%s.jpg' % r['carpeta'], 2)     # xarxes/targeta_andorra.py
    p.patro(r'(<meta property="og:image:alt" content=")[^"]*', lambda m: m[1] + "La neu a Andorra: superfície nevada, posició entre temporades i comparació amb l'habitual, al costat de l'última imatge clara de Sentinel-2")
    p.canvia('<link rel="canonical" href="%s">' % URL, '<link rel="canonical" href="%s">' % base)
    p.canvia('<meta property="og:url" content="%s">' % URL, '<meta property="og:url" content="%s">' % base)
    p.patro(r'  <script type="application/ld\+json">.*?</script>\n', '')
    p.patro(r'\s*<link rel="alternate" hreflang="[^"]*"[^>]*>', '', 4)
    p.patro(r'<!-- idiomes:selector -->.*?<!-- /idiomes:selector -->', '')
    # La portada d'entrada és del web sencer: aquí s'entra directament
    p.treu('<div class="portada" id="portada"')
    p.patro(r"<script>\s*\(function \(\) \{\s*var p = document\.getElementById\('portada'\);.*?</script>\n", '')
    p.canvia('<a class="pag" href="./" aria-current="page">', '<a class="pag" href="./">')
    p.patro(r'\s*<a href="#(?:visor|observacio)">[^<]*</a>', '', 2)
    # Andorra és gairebé quadrada: a l'ordinador, els mapes de sota no han de fer més d'una pantalla d'alt
    p.canvia("  </style>\n  <script>\n  // Les dades d'avui", "    @media (min-width: 701px) { #comp-bloc .comparador, #tl-bloc .tl-marc { max-width: 860px; margin-left: auto; margin-right: auto; } }\n"
             "    /* La fitxa del punt, la targeta per compartir i el full de la zona són només de les zones del Pirineu català */\n"
             "    a[href*=\"muntanya.html#punt=\"], #fz-comparteix, #fz-full { display: none !important; }\n  </style>\n  <script>\n  // Les dades d'avui")
    p.canvia('Quanta neu hi ha al Pirineu, on és i a quina cota', 'Quanta neu hi ha a Andorra, on és i a quina cota')
    p.canvia(" · s'actualitza amb cada imatge nova · contrastat amb les estacions XEMA", " · s'actualitza amb cada imatge nova")

    # ---- selector de regió i textos del primer bloc
    p.canvia('<a href="./" aria-current="true">Pirineu català</a><a href="andorra/">Andorra</a>', '<a href="./">Pirineu català</a><a href="andorra/" aria-current="true">Andorra</a>')
    p.canvia('Hi ha neu al Pirineu?</h2>', 'Hi ha neu a Andorra?</h2>')
    p.canvia('<label>Zona: <select id="sel-zona">', '<label>Parròquia: <select id="sel-zona">')
    p.canvia('Zona nivoclimàtica</span>', 'Parròquia</span>')
    p.canvia('Estació (XEMA o Andorra): gruix ara (cm)', 'Estació: gruix ara (cm)')
    p.canvia(' <span class="ll-int" id="ll-veines" hidden><i class="m-veina"></i> Punt amb una lectura al dia (cm)</span>', '')
    p.canvia('<a id="fz-clima" href="clima.html">', '<a id="fz-clima" style="display:none" href="clima.html">')     # el codi hi escriu
    p.canvia('Fitxa de la zona"', 'Fitxa de la parròquia"')
    p.patro(r'  <div class="resposta-dia espera" id="resposta-dia".*?(?=  <script src="resposta\.js)', '  <div class="resposta-dia" id="resposta-dia">\n    ' + r['enllacos'] + '\n  </div>\n')
    p.patro(r'  <script src="(?:resposta|raco)\.js\?v=\d+" async></script>\n', '', 2)
    p.patro(r'<p class="procedencia">.*?</p>', procedencia(r['carpeta'], 'ca'))
    p.patro(r'<a class="avanc-clima" id="avanc-clima" href="clima.html"', '<a class="avanc-clima" id="avanc-clima" href="andorra/#t-comp"')
    p.canvia('Com ha canviat la neu des del 2000?', "La neu d'ara i la d'altres anys")
    p.canvia("Tendència, temporades rècord, aigua a la neu i isoterma de 0 °C · a la pàgina Clima i tendències", 'Superfície nevada comparada amb la dels altres hiverns')

    # ---- blocs sense dades d'aquesta regió
    p.treu('<details class="mes-context dia-a-dia" id="dia-a-dia">')
    p.patro(r'  <!-- Dia a dia entre imatges Sentinel-2.*?-->\n', '')
    p.patro(r'  <p class="rd-l" id="rd-nadal".*?</p>\n', '')     # el Nadal de MODIS (resposta.js)
    p.patro(r'<div class="grafic ample"><div class="cap-grafic"><h3>Satèl·lit vs\. gruix a l\'estació</h3>.*?(?=\n  </div>\n  <div class="grafic tendencia-portada")', '')
    p.treu('<div class="grafic tendencia-portada" id="tend-bloc" hidden>')
    p.canvia('Rànquing de temporades · Satèl·lit vs. gruix a l\'estació · La neu des del 2000', 'Rànquing de temporades')
    p.treu('<section class="visor" id="visor">')
    p.treu('<section class="dades revela" id="observacio">')
    p.patro(r'<section class="bloc-main ample amb-icones">.*?</section>', '''<section class="bloc-main ample amb-icones">
  <a class="enllac-pagina revela" href="./">
    <strong>El Pirineu català</strong>
    <span>La neu a les set zones nivoclimàtiques, amb estacions, webcams i cims.</span>
    <span class="fletxa-pagina" aria-hidden="true">→</span>
  </a>

  <a class="enllac-pagina revela" href="com-funciona.html">
    <strong>Com funciona?</strong>
    <span>Com es detecta la neu i es calcula la cota, limitacions, dades i crèdits.</span>
    <span class="fletxa-pagina" aria-hidden="true">→</span>
  </a>
</section>''')
    p.patro(r'\n  Visor fet amb <a href="https://earthengine\.google\.com/"[^>]*>Google Earth Engine</a>', '\n  <a href="./">La neu al Pirineu català</a>')
    p.canvia('Fonts: Copernicus Sentinel-2 (ESA), NASA MODIS, ECMWF ERA5-Land, Meteocat (XEMA) i ICGC', "Fonts: Copernicus Sentinel-2 i DEM (ESA), ESA WorldCover i OpenStreetMap; gruix a les estacions, Servei Meteorològic Nacional d'Andorra; mapes de fons, ICGC")
    # El mapa 3D també té Andorra: sense apropar-se, s'obre amb tot el país
    p.canvia("(mapaL.getZoom() >= 11 ? ", "(mapaL.getZoom() >= 12 ? ")
    p.canvia("'#z=' + encodeURIComponent(zona)", "'#z=Andorra'")
    p.patro(r"'camp\.js\?v=\d+', ", '')
    # Al mapa, només les estacions d'Andorra (xema-mapa.js, capaAndorra)
    p.patro(r"var gXema = window\.XemaMapa\.capa\(mapaL, ctrlCapes, \{ data: m\.data \}\), llXema = ", 'var llXema = ')
    p.canvia('llXema.hidden = !mapaL.hasLayer(gXema) && !mapaL.hasLayer(gAndorra);', 'llXema.hidden = !mapaL.hasLayer(gAndorra);')
    p.canvia('[gXema, gAndorra].forEach', '[gAndorra].forEach')
    p.patro(r"      var gVeines = window\.XemaMapa\.capaVeines\(.*?pintaVeines\(\);\n", '      var gVeines = null;\n')
    p.canvia("'Tot el Pirineu català: '", "'Tot Andorra: '")
    p.patro(r", 'bpa\.js\?v=\d+', 'observacio\.js\?v=\d+'", '')
    p.patro(r'<script src="diari\.js\?v=\d+" defer></script>\n', '')

    # ---- codi de la pàgina: noms, denominador i límits de cota
    p.canvia("return 'Tot el Pirineu català';", "return 'Tot Andorra';")
    p.canvia("var AREA_TOTA_KM2 = 3740;", 'var AREA_TOTA_KM2 = 470;')
    p.canvia("'\\u00a0% de ' + num(AREA_TOTA_KM2) + '\\u00a0km² per sobre de ' + num(1000) + '\\u00a0m'", "'\\u00a0% del país'")
    p.canvia("'\\u00a0% de la zona')", "'\\u00a0% de la parròquia')")
    p.canvia("la zona més nevada, amb el ' + p + ' del terreny cobert.", "la parròquia més nevada, amb el ' + p + ' del terreny cobert.")
    p.canvia('no només de la zona triada.', 'no només de la parròquia triada.')
    p.canvia('. Mira com ha canviat la neu des del 2000 a Clima i tendències', '. Mira-ho al gràfic amb els altres hiverns')
    p.canvia('Càlcul automàtic diari amb Google Earth Engine, quan', 'Càlcul automàtic diari, quan')
    # El laboratori només té les zones del Pirineu català
    p.patro(r'<a class="boto-lab".*?</a>', '', p.h.count('<a class="boto-lab"'))
    p.canvia("'del terreny per sobre de ' + num(1000) + '\\u00a0m' : 'de la zona'", "'del país' : 'de la parròquia'")
    p.canvia("(per sobre de ' + num(1000) + '\\u00a0m) ", "' + '", 2)
    p.patro(r'\b3100\b', str(c1), html.count('3100'))
    p.canvia('3.100', '3.000', None)
    p.canvia('m(1000)', 'm(%d)' % c0, None)      # «< 800 m»: neu fins a l'altitud més baixa que s'analitza
    p.canvia('Math.max(1000, Math.min(', 'Math.max(%d, Math.min(' % c0)
    # Sense estacions ni sèrie MODIS, els seus gràfics no es pinten
    p.patro(r'function pintaEstacio\([^)]*\) \{', lambda m: m[0] + ' return;')
    p.canvia("var mesCtx = document.getElementById('mes-context');", 'var mesCtx = null; resumAra = function () {};')
    p.canvia("return { y: 1000, nota:", 'return { y: %d, nota:' % c0)
    p.canvia('Math.max(1000, Math.floor((cotaMin - 200) / 200) * 200)) : 1000;', 'Math.max(%d, Math.floor((cotaMin - 200) / 200) * 200)) : %d;' % (c0, c0))

    # ---- la resta de textos (el botó de regions i la targeta del Pirineu es guarden)
    guardats = []

    def guarda(m):
        guardats.append(m[0])
        return '\x00%d\x00' % (len(guardats) - 1)
    p.h = re.sub(r'<details class="regions".*?</details>|<section class="bloc-main ample.*?</section>|<p class="procedencia">.*?</p>|<a href="\./">La neu al Pirineu català</a>|<nav>.*?</nav>', guarda, p.h, flags=re.S)
    for vell, nou in (
            ('del terreny per sobre de 1.000\u00a0m', 'del país'), ('del terreny per sobre de 1.000 m', 'del país'),
            (r"[Tt]ot el Pirineu(?: català| de Catalunya)?", lambda m: m[0][0] + 'ot Andorra'),
            (r"\bdel Pirineu(?: català| de Catalunya)?\b", "d'Andorra"), (r"\bal Pirineu(?: català| de Catalunya)?\b", 'a Andorra'),
            (r"\bel Pirineu(?: català| de Catalunya)?\b", 'Andorra')):
        p.h = re.sub(vell, nou, p.h)
    # Dins del codi, l'apòstrof trencaria els textos entre cometes simples
    p.h = re.sub(r'<script>.*?</script>', lambda m: re.sub(r"(?<!\\)d'Andorra", lambda _: "d\\'Andorra", m[0]), p.h, flags=re.S)
    p.h = re.sub('\x00(\\d+)\x00', lambda m: guardats[int(m[1])], p.h)
    return idiomes.posa_blocs(p.h, r['carpeta'] + '/', 'ca')


# Les frases de la portada que ja venen en castellà i en anglès (xifra_portada.py i RESUM_TXT) parlen del Pirineu català
CANVIS = {'andorra': {
    'es': ((r'del terreno por encima de 1\.000[ \u00a0]m', 'del país'), (r'\bdel Pirineo(?: catalán| de Cataluña)?\b', 'de Andorra'), (r'\b([Tt])odo (?:el Pirineo(?: catalán| de Cataluña)?|Andorra)\b', r'\1oda Andorra'),
           (r'\b[Ee]l Pirineo(?: catalán| de Cataluña)?\b', 'Andorra'), ('la zona más nevada', 'la parroquia más nevada')),
    'en': ((r'of (?:the )?terrain above 1,000[ \u00a0]m', 'of the country'), (r'\bthe whole (?:Catalan )?Pyrenees\b', 'all of Andorra'),
           (r'\b[Tt]he (?:Catalan )?Pyrenees\b', 'Andorra'), ('the snowiest zone', 'the snowiest parish')),
}}
# Trossos que sí que parlen del Pirineu català: el selector de regió, el menú, la targeta per tornar-hi, les fonts i el peu
INTACTES = r'<details class="regions".*?</details>|<section class="bloc-main ample.*?</section>|<p class="procedencia">.*?</p>|<nav>.*?</nav>|<footer\b.*?</footer>|<head>.*?</title>'


def tradueix(ca, carpeta, idioma):
    """La pàgina de la regió en castellà o en anglès, amb el diccionari i les funcions de scripts/idiomes.py."""
    with open(os.path.join(ARREL, 'i18n', idioma + '.json'), encoding='utf-8') as f:
        tr = idiomes.Traductor(json.load(f))
    with open(os.path.join(ARREL, carpeta, 'dades', 'avui.json'), encoding='utf-8') as f:
        avui = json.load(f)
    with open(os.path.join(ARREL, idioma, 'index.html'), encoding='utf-8') as f:
        i18n = re.search(r'  <script src="i18n/%s\.js\?v=\w+"></script>\n  <script src="i18n/idioma\.js\?v=\w+"></script>\n' % idioma, f.read())[0]
    tr.idioma, pag, nom = idioma, carpeta + '/', idiomes.IDIOMES[idioma]
    dins = lambda x: idiomes.norm(re.sub(r'^<p[^>]*>|</p>$', '', x))  # noqa: E731
    tr.dic[dins(procedencia(carpeta, 'ca'))] = dins(procedencia(carpeta, idioma))
    h = re.sub(r'\s*<!-- idiomes:inici.*?<!-- idiomes:fi -->|\n[ \t]*<!-- idiomes:selector -->.*?<!-- /idiomes:selector -->', '', ca, flags=re.S)
    h = idiomes.tradueix_html(xifra_portada.neutre(h), tr)
    h = idiomes.enllacos(h, pag, idioma, idiomes.pagines())
    h = xifra_portada.aplica(h, idioma, avui)
    p = Pagina(h)
    p.canvia('<html lang="ca"', '<html lang="%s"' % idioma)
    p.canvia('  <base href="../">\n', '  <base href="../../">\n' + i18n)
    p.canvia('content="ca_ES"', 'content="%s"' % nom['locale'])
    p.canvia('/img/og/%s.jpg"' % carpeta, '/img/og/%s_%s.jpg"' % (carpeta, idioma), None)
    p.canvia('<link rel="manifest" href="manifest.webmanifest">', '<link rel="manifest" href="%s/manifest.webmanifest">' % idioma)
    p.canvia('<meta name="apple-mobile-web-app-title" content="Neu en xifres">', '<meta name="apple-mobile-web-app-title" content="%s">' % nom['app'])
    p.patro(r'(<link rel="canonical" href="|<meta property="og:url" content=")[^"]*', lambda m: m[1] + idiomes.url_pagina(pag, idioma), 2)
    guardats = []

    def guarda(m):
        guardats.append(m[0])
        return '\x00%d\x00' % (len(guardats) - 1)
    h = re.sub(INTACTES, guarda, p.h, flags=re.S)
    for vell, nou in CANVIS[carpeta][idioma]:
        h = re.sub(vell, nou, h)
        guardats = [re.sub(vell, nou, g) if g.startswith('<head>') else g for g in guardats]
    h = re.sub('\x00(\\d+)\x00', lambda m: guardats[int(m[1])], h)
    return idiomes.posa_blocs(h, pag, idioma), tr.falten


REGIONS = {'andorra': genera_andorra}


def main():
    with open(os.path.join(ARREL, 'index.html'), encoding='utf-8') as f:
        html = f.read()
    mal, pagines = 0, {}
    for carpeta, genera in REGIONS.items():
        ca = genera(html)
        pagines[carpeta] = ca
        for idioma in idiomes.IDIOMES:
            pagines[idioma + '/' + carpeta], falten = tradueix(ca, carpeta, idioma)
            for x in falten:
                print('%s/%s, sense traduir: %s' % (idioma, carpeta, x[:300]))
    for carpeta, nou in pagines.items():
        cua = re.search(r"Andorra (?:de Catalu[nñ]\w+|catalán?a?\b)", nou)      # «Pirineu de Catalunya» canviat només a mitges
        if cua:
            raise SystemExit('regions.py: %s/index.html diu «%s»' % (carpeta, cua[0]))
        cami = os.path.join(ARREL, carpeta, 'index.html')
        try:
            with open(cami, encoding='utf-8') as f:
                igual = f.read() == nou
        except FileNotFoundError:
            igual = False
        if igual:
            continue
        if '--comprova' in sys.argv:
            print('::error::%s/index.html no surt de l\'index.html actual: executa python scripts/regions.py' % carpeta)
            mal = 1
            continue
        os.makedirs(os.path.dirname(cami), exist_ok=True)
        with open(cami, 'w', encoding='utf-8') as f:
            f.write(nou)
        print('%s/index.html regenerada' % carpeta)
    return mal


if __name__ == '__main__':
    sys.exit(main())
