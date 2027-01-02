#!/usr/bin/env python3
"""La portada per a altres regions (Andorra, Aragó, De Luchon a Navarra, Catalunya Nord i Arieja): <regió>/index.html es genera a partir d'index.html.

Tot el web és el mateix (codi, estils, mapa i gràfics); només canvien els límits d'anàlisi. Les dades de cada regió tenen el
mateix format que les de dades/ i són a <regió>/dades/ (scripts/neu_regio.py). Aquí:

  · la pàgina porta <base href="../">, com es/ i en/, i un script curt que envia les peticions de «dades/…» a la regió;
  · es canvien els textos que parlen del Pirineu català, de les zones nivoclimàtiques o dels 1.000 m;
  · es treuen els blocs que no tenen dades d'aquella regió (estacions XEMA, BPA, VIIRS, MODIS i el visor d'Earth Engine).

El que té cada regió de diferent és al diccionari REGIONS.

Si index.html canvia i un d'aquests punts ja no hi és, l'script falla i diu quin: així no es publica mai una pàgina mig feta.

Ús:
    python scripts/regions.py [regió…]     # escriu <regió>/index.html si ha canviat (sense dir-ne cap, totes)
    python scripts/regions.py --comprova   # no escriu res; falla si la pàgina no és la que toca
"""
import json
import os
import re
import sys
from urllib.parse import quote

import credits
import idiomes
import unitats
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


PROCEDENCIA_ZONES = {
    'ca': '<p class="procedencia">Font: Sentinel-2 (ESA/Copernicus), mateix mètode que al Pirineu català (<a href="com-funciona.html#parametres">tots els paràmetres</a>) '
          'però amb una altra màscara de núvols · {prova}límits de les zones: <a href="https://gitlab.com/eaws/eaws-regions" target="_blank" rel="noopener">EAWS</a>, {limits}, fins a la frontera d\'<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> · '
          '<a href="sobre.html#citar">com citar-ho</a></p>',
    'es': '<p class="procedencia">Fuente: Sentinel-2 (ESA/Copernicus), mismo método que en el Pirineo catalán (<a href="com-funciona.html#parametres">todos los parámetros</a>) '
          'pero con otra máscara de nubes · {prova}límites de las zonas: <a href="https://gitlab.com/eaws/eaws-regions" target="_blank" rel="noopener">EAWS</a>, {limits}, hasta la frontera de <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> · '
          '<a href="sobre.html#citar">cómo citarlo</a></p>',
    'en': '<p class="procedencia">Source: Sentinel-2 (ESA/Copernicus), same method as in the Catalan Pyrenees (<a href="com-funciona.html#parametres">all parameters</a>) '
          'but with a different cloud mask · {prova}zone boundaries: <a href="https://gitlab.com/eaws/eaws-regions" target="_blank" rel="noopener">EAWS</a>, {limits}, up to the border from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> · '
          '<a href="sobre.html#citar">how to cite</a></p>',
}


# El resultat de comparar el mapa amb el gruix mesurat. Sense dades/validacio.json (l'Aragó), es diu que no s'ha pogut fer
PROVA_ZONES = {
    'ca': 'contrastat amb {estacions} punts de mesura de Météo-France{menys}: el mapa i el punt coincideixen el {exactitud} % de les vegades i, '
          'quan hi ha {gruix} cm de neu o més, el mapa la veu el {vista} % (<a href="{parelles}" download>{n} comparacions</a>) · ',
    'es': 'contrastado con {estacions} puntos de medida de Météo-France{menys}: el mapa y el punto coinciden el {exactitud} % de las veces y, '
          'cuando hay {gruix} cm de nieve o más, el mapa la ve el {vista} % (<a href="{parelles}" download>{n} comparaciones</a>) · ',
    'en': 'checked against {estacions} Météo-France measuring points{menys}: map and point agree {exactitud} % of the time and, '
          'when there are {gruix} cm of snow or more, the map sees it {vista} % of the time (<a href="{parelles}" download>{n} comparisons</a>) · ',
}
SENSE_PROVA = {
    'ca': "aquí encara no s'ha contrastat amb mesures de gruix a terra · ",
    'es': 'aquí todavía no se ha contrastado con medidas de espesor en tierra · ',
    'en': 'not yet checked here against snow depth measured on the ground · ',
}


def procedencia(carpeta, idioma):
    """La línia de fonts i, si n'hi ha, el resultat de comparar el mapa amb les estacions de la regió (qualitat/valida_*.py)."""
    fitxer, xifres = os.path.join(ARREL, carpeta, 'dades', 'validacio.json'), None
    if os.path.exists(fitxer):
        with open(fitxer, encoding='utf-8') as f:
            v = json.load(f)
        f, g = v.get('fiables') or v['tots'], v['neu_10cm']
        xifres = dict(estacions=f['estacions'], exactitud=round(100 * f['exactitud']), gruix=v['parametres']['gruix_min_cm'], vista=round(100 * g['vista'] / g['n']),
                      parelles=carpeta + '/dades/validacio_parelles.csv', n=format(f['n'], ',').replace(',', ',' if idioma == 'en' else '.'))
    if carpeta == 'andorra':
        return PROCEDENCIA[idioma].format(**xifres)
    return PROCEDENCIA_ZONES[idioma].format(limits=REGIONS[carpeta]['limits'][idioma], prova=PROVA_ZONES[idioma].format(menys=REGIONS[carpeta].get('menys', {}).get(idioma, ''), **xifres) if xifres else SENSE_PROVA[idioma])


def targeta(id_, href, icona, etiqueta, valor, sota):
    return ('<a class="rd-k" id="%s" href="%s" target="_blank" rel="noopener"><span class="rd-et" data-ic="%s">%s</span><span class="rd-v">%s</span><span class="rd-s">%s</span></a>'
            % (id_, href, icona, etiqueta, valor, sota))


def enllacos_oficials(allaus, previsio, allaus2=None):
    """Les targetes del primer bloc. allaus2: l'altre butlletí, on la regió és de dos països."""
    t = [targeta(k, x[0], '⚠️', "Perill d'allaus", *x[1:]) for k, x in (('rd-allaus', allaus), ('rd-allaus2', allaus2)) if x]
    p = targeta('rd-previsio', previsio[0], '🌨', 'Previsió', *previsio[1:])
    t.append(p.replace('class="rd-k"', 'class="rd-k ample"') if allaus2 else p)      # al mòbil van de dues en dues: la tercera omple la fila
    return '<div class="rd-graella">\n      %s\n    </div>' % '\n      '.join(t)


S2_PEU = credits.linia('s2').split(': ', 1)[1]      # «conté dades modificades de Copernicus Sentinel…», com a tot el web
# De cada regió: el nom amb la preposició que toca («a», «de», article i «tot», sense la primera lletra) i el que no surt de les
# dades. «parroquies»: les zones són parròquies i els % són del país sencer (Andorra); si no, són zones per sobre de 1.000 m.
# «esborra»: on els textos del Pirineu català en castellà i en anglès s'han de canviar (vegeu CANVIS).
REGIONS = {
    'andorra': {
        'carpeta': 'andorra', 'nom': 'Andorra', 'a': 'a Andorra', 'de': "d'Andorra", 'el': 'Andorra', 'tot': 'ot Andorra', 'parroquies': True,
        'titol': 'Hi ha neu a Andorra? Superfície nevada, cota i mapa · La neu en xifres',
        'descripcio': "Superfície nevada, cota de neu i orientació a Andorra i a cada parròquia, amb cada imatge nova del satèl·lit Sentinel-2.",
        # Límits de les gràfiques de cota: el punt més baix és a uns 840 m i el més alt, a 2.942 m
        'cota_min': 800, 'cota_max': 3000, 'area': 470,
        'enllacos': enllacos_oficials(
            ('https://www.meteo.ad/estatneu', 'Butlletí oficial', "Servei Meteorològic d'Andorra, zones nord, centre i sud"),
            ('https://www.meteo.ad/', 'meteo.ad', "Predicció oficial del Servei Meteorològic d'Andorra")),
        # Al globus d'un punt amb pendent: l'ICGC no cobreix Andorra
        'allaus': '<a href="https://www.meteo.ad/estatneu" target="_blank" rel="noopener">Butlletí d\'allaus d\'Andorra (meteo.ad)</a>',
        'fonts': S2_PEU + "; Copernicus WorldDEM-30, ESA WorldCover i OpenStreetMap; gruix a les estacions, Servei Meteorològic Nacional d'Andorra; mapes de fons, ICGC",
    },
    'arago': {
        'carpeta': 'arago', 'nom': 'Aragó', 'a': 'al Pirineu aragonès', 'de': 'del Pirineu aragonès', 'el': 'el Pirineu aragonès', 'tot': 'ot el Pirineu aragonès',
        'titol': 'Hi ha neu al Pirineu aragonès? Superfície nevada, cota i mapa · La neu en xifres',
        'descripcio': "Superfície nevada, cota de neu i orientació al Pirineu aragonès: Jacetània, Alt Gàllego, Sobrarb i Ribagorça, amb cada imatge nova del satèl·lit Sentinel-2.",
        'cota_min': 1000, 'cota_max': 3400, 'area': 2640,
        'enllacos': enllacos_oficials(
            ('https://aludes.aragon.es/', 'Butlletí oficial', "Govern d'Aragó, amb 20 zones i en castellà"),
            ('https://www.aemet.es/es/eltiempo/prediccion/montana', 'AEMET', 'Predicció oficial de muntanya, en castellà')),
        'allaus': '<a href="https://aludes.aragon.es/" target="_blank" rel="noopener">Butlletí d\'allaus del Govern d\'Aragó</a>',
        'fonts': S2_PEU + "; Copernicus WorldDEM-30, ESA WorldCover, zones d'EAWS i OpenStreetMap; mapes de fons, ICGC",
        'limits': {'ca': "les quatre comarques del butlletí d'allaus fins al 2025", 'es': 'las cuatro comarcas del boletín de aludes hasta 2025',
                   'en': 'the four districts of the avalanche bulletin until 2025'},
    },
    'luchon-navarra': {
        'carpeta': 'luchon-navarra', 'nom': 'De Luchon a Navarra', 'a': 'al Pirineu de Luchon a Navarra', 'de': 'del Pirineu de Luchon a Navarra',
        'el': 'el Pirineu de Luchon a Navarra', 'tot': 'ot el Pirineu de Luchon a Navarra',
        'titol': 'Hi ha neu al Pirineu de Luchon a Navarra? Superfície nevada, cota i mapa · La neu en xifres',
        'descripcio': "Superfície nevada, cota de neu i orientació al vessant francès, de Luchon al País Basc (Aura, Bigorra, Aspa i Ossau), i a Navarra, amb cada imatge nova del satèl·lit Sentinel-2.",
        'cota_min': 1000, 'cota_max': 3400, 'area': 3340,
        'enllacos': enllacos_oficials(
            ('https://meteofrance.com/meteo-montagne/pyrenees/risques-avalanche', 'Météo-France', 'Butlletí oficial del vessant francès, en francès'),
            ('https://meteofrance.com/pyrenees', 'Météo-France', 'Predicció oficial del Pirineu francès'),
            ('https://www.aemet.es/es/eltiempo/prediccion/montana?p=nav1&amp;w=1', 'AEMET', 'Butlletí i predicció oficials de Navarra, en castellà')),
        'allaus': '<a href="https://meteofrance.com/meteo-montagne/pyrenees/risques-avalanche" target="_blank" rel="noopener">Butlletí d\'allaus de Météo-France</a> · <a href="https://www.aemet.es/es/eltiempo/prediccion/montana?p=nav1&amp;w=1" target="_blank" rel="noopener">AEMET, Navarra</a>',
        'fonts': S2_PEU + "; Copernicus WorldDEM-30, ESA WorldCover, zones d'EAWS i OpenStreetMap; gruix als punts, Météo-France; mapes de fons, ICGC",
        'limits': {'ca': "els massissos del butlletí d'allaus de Météo-France i la zona de Navarra", 'es': 'los macizos del boletín de aludes de Météo-France y la zona de Navarra',
                   'en': "the massifs of Météo-France's avalanche bulletin and the Navarre zone"},
        'menys': {'ca': ', cap a Navarra', 'es': ', ninguno en Navarra', 'en': ', none in Navarre'},      # on no hi ha cap punt per contrastar-ho
    },
    'catalunya-nord-arieja': {
        'carpeta': 'catalunya-nord-arieja', 'nom': "Catalunya Nord i Arieja", 'a': "a la Catalunya Nord i l'Arieja", 'de': "de la Catalunya Nord i l'Arieja",
        'el': "la Catalunya Nord i l'Arieja", 'tot': "ota la Catalunya Nord i l'Arieja",
        'titol': "Hi ha neu a la Catalunya Nord i l'Arieja? Superfície nevada, cota i mapa · La neu en xifres",
        'descripcio': "Superfície nevada, cota de neu i orientació als massissos de la Catalunya Nord i l'Arieja, del Canigó al Coserans, amb cada imatge nova del satèl·lit Sentinel-2.",
        'cota_min': 1000, 'cota_max': 3200, 'area': 3650,
        'enllacos': enllacos_oficials(
            ('https://meteofrance.com/meteo-montagne/pyrenees/risques-avalanche', 'Butlletí oficial', 'Météo-France, per massissos i en francès'),
            ('https://meteofrance.com/pyrenees', 'Météo-France', 'Predicció oficial del Pirineu francès')),
        'allaus': '<a href="https://meteofrance.com/meteo-montagne/pyrenees/risques-avalanche" target="_blank" rel="noopener">Butlletí d\'allaus de Météo-France</a>',
        'fonts': S2_PEU + "; Copernicus WorldDEM-30, ESA WorldCover, zones d'EAWS i OpenStreetMap; gruix als punts, Météo-France; mapes de fons, ICGC",
        'limits': {'ca': "els massissos del butlletí d'allaus de Météo-France", 'es': 'los macizos del boletín de aludes de Météo-France',
                   'en': "the massifs of Météo-France's avalanche bulletin"},
    },
}
AJUDA_SUP = ("<p><b>Què mostra.</b> La superfície nevada (km²) amb cada imatge Sentinel-2 de la temporada.</p>"
             "<p><b>Com llegir-lo.</b> Cada punt és una imatge: toca'n un per veure el perfil per altituds d'aquell dia. La línia només uneix els punts.</p>"
             "<p><b>Compte.</b> Entre dues imatges poden passar coses que no es veuen: una nevada i una fusió seguides es compensen.</p>")
AJUDA_COMP = "<p><b>Compte.</b> Aquí només hi ha temporades des del %d, així que «habitual» vol dir «habitual en els últims anys».</p>"
# Avís de dalt de la pàgina mentre es corregeix una regió («en_revisio»); la regió tampoc surt al mapa de la portada (contorns_regions.py)
EN_REVISIO = "  <p class=\"avis-revisio\" style=\"margin:14px 0;padding:10px 14px;border-left:4px solid #d9660a;background:rgba(217,102,10,.12);border-radius:0 8px 8px 0\">Estem corregint els límits d'aquesta regió. Ara hi falta terreny a la frontera i les xifres poden ser més baixes del compte.</p>\n"
MENU = [('./', 'Pirineu català')] + [(k + '/', x['nom']) for k, x in REGIONS.items()]


def menu(actual):
    """Els enllaços del botó «Altres regions»; index.html porta el de menu('./')."""
    return ''.join('<a href="%s"%s>%s</a>' % (h, ' aria-current="true"' if h == actual else '', n) for h, n in MENU)


# Fins que la regió no respon, res no ha de caure a les dades de Catalunya: per això el canvi es fa a cada petició
SCRIPT = '''<script>/* Regió: les peticions de «dades/…» van a %(carpeta)s/dades/ (el relleu és el mateix per a tot el Pirineu) */
  (function () {
    var R = '%(carpeta)s/', baixa = window.fetch, src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
    function cami(u) { return typeof u === 'string' && /^dades\\/(?!relleu\\/)/.test(u) ? R + u : u; }
    window.regio = '%(carpeta)s';
    window.regioAllaus = %(allaus)s;
    window.cotaBaixa = %(cota_min)d;      // l'altitud més baixa que s'analitza (grafics-diu.js)
    // El menú també porta al mapa 3D: que s'obri a la regió, com el botó del mapa, i no al centre de Catalunya
    ['pointerdown', 'click'].forEach(function (t) {
      document.addEventListener(t, function (e) {
        var a = e.target.closest && e.target.closest('a[href$="neu3d.html"]');
        if (a) { a.href += '#z=%(z3d)s'; }
      }, true);
    });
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
        if vell not in self.h:      # a la pàgina, número i unitat van amb espai no separable
            vell, nou = unitats.text(vell), unitats.text(nou)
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
    x = xifra_portada.textos(xifra_portada.llegeix_avui(r['carpeta']), 'ca', True)
    p.h = xifra_portada._posa(p.h, x or xifra_portada.BUIT)


def genera(html, carpeta):
    r = REGIONS[carpeta]
    parroquies, unitat = r.get('parroquies'), 'parròquia' if r.get('parroquies') else 'zona'
    base, c0, c1 = URL + r['carpeta'] + '/', r['cota_min'], r['cota_max']
    p = Pagina(html)
    xifres(r, p)

    # ---- capçalera del document
    p.canvia('<html lang="ca">', '<html lang="ca" data-regio="%s">\n%s' % (r['carpeta'], AVIS))
    p.canvia('  <meta charset="utf-8">\n', '  <meta charset="utf-8">\n  <base href="../">\n' + SCRIPT % dict(r, allaus=json.dumps(r['allaus'], ensure_ascii=False), z3d=quote(r['nom'])))
    p.patro(r'<title>.*?</title>', '<title>%s</title>' % r['titol'])
    p.patro(r'(<meta (?:property|name)="(?:og|twitter):description" content=")[^"]*', lambda m: m[1] + r['descripcio'], 2)
    p.patro(r'(<meta (?:property|name)="(?:og|twitter):title" content=")[^"]*', lambda m: m[1] + 'La neu %s en xifres' % r['a'], 2)
    p.patro(r'(<meta (?:property|name)="(?:og|twitter):image" content=")[^"]*', lambda m: m[1] + URL + 'img/og/%s.jpg' % r['carpeta'], 2)     # xarxes/targeta_regio.py
    p.patro(r'(<meta property="og:image:alt" content=")[^"]*', lambda m: m[1] + "La neu %s: superfície nevada, posició entre temporades i comparació amb l'habitual, al costat de l'última imatge clara de Sentinel-2" % r['a'])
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
    estret = "    @media (min-width: 701px) { #comp-bloc .comparador, #tl-bloc .tl-marc { max-width: 860px; margin-left: auto; margin-right: auto; } }\n"
    # Sense el botó del gruix, «Altres regions» es queda la fila sencera
    sol = "    @media (max-width: 600px) { #estat .barra.barra-mapa > .regions { grid-column: 1 / -1; } }\n"
    p.canvia("  </style>\n  <script>\n  // Les dades d'avui", (estret if parroquies else sol) +
             "    /* Sense les dades d'avui de les estacions, el quadre del satèl·lit ocupa tota l'amplada */\n"
             "    .dues-fonts .rd-k:first-child { border-top: 0; }\n"
             "    @media (min-width: 1000px) { .dues-fonts { grid-template-columns: minmax(0, 1fr); } .bloc-sat .resum-ara { grid-template-columns: repeat(4, auto); justify-content: space-between; padding-right: 34px; } }\n"
             "    /* La fitxa del punt, la targeta per compartir i el full de la zona són només de les zones del Pirineu català */\n"
             "    a[href*=\"muntanya.html#punt=\"], #fz-comparteix, #fz-full { display: none !important; }\n  </style>\n  <script>\n  // Les dades d'avui")
    # Amb <base href="../">, «#estat» sol portaria a la portada del Pirineu català
    p.canvia('href="#estat"', 'href="%s/#estat"' % r['carpeta'], 2)
    if not parroquies:      # les hores de sol (dades/relleu/s_*.webp) només estan calculades per al Pirineu català i Andorra
        p.canvia("if (window.Terreny) {", "if (window.Terreny && false) {")
        p.patro(r'(<meta (?:property|name)="(?:og:|twitter:)?description" content="[^"]*?)Mapa, cota i gruix de neu estimat\.', lambda m: m[1] + 'Mapa i cota de neu.', p.h.count('Mapa, cota i gruix de neu estimat.'))
    p.canvia('Quanta neu hi ha al Pirineu, on és i a quina cota', 'Quanta neu hi ha %s, on és i a quina cota' % r['a'])
    p.canvia(" · s'actualitza amb cada imatge nova · contrastat amb les estacions XEMA", " · s'actualitza amb cada imatge nova")

    # ---- selector de regió i textos del primer bloc
    p.canvia('<option value="Tota l\'àrea">Tot el Pirineu català</option>', '')     # les opcions les posen les dades de la regió
    p.canvia(menu('./'), menu(r['carpeta'] + '/'))
    p.canvia('Hi ha neu al Pirineu?</h2>', 'Hi ha neu %s?</h2>' % r['a'])
    if r.get('en_revisio'):     # els límits o les xifres s'estan corregint: es diu a dalt de tot
        p.canvia('  <div class="barra barra-mapa">', EN_REVISIO + '  <div class="barra barra-mapa">')
    p.canvia('Zona nivoclimàtica</span>', unitat.capitalize() + '</span>')
    if parroquies:
        p.canvia('<label>Zona: <select id="sel-zona">', '<label>Parròquia: <select id="sel-zona">')
        p.canvia('Fitxa de la zona"', 'Fitxa de la parròquia"')
        p.canvia('Estació (XEMA o Andorra): gruix ara (cm)', 'Estació: gruix ara (cm)')
        p.canvia(' <span class="ll-int" id="ll-veines" hidden><i class="m-veina"></i> Punt amb una lectura al dia (cm)</span>', '')
    else:       # el gruix estimat (gruix.js) només està calibrat i contrastat al Pirineu català i a Andorra
        p.treu('<button type="button" class="boto-gruix"')
    p.canvia('<a id="fz-clima" href="clima.html">', '<a id="fz-clima" style="display:none" href="clima.html">')     # el codi hi escriu
    p.patro(r'  <div class="resposta-dia espera" id="resposta-dia".*?(?=  <script src="resposta\.js)', '  <div class="resposta-dia" id="resposta-dia">\n    ' + r['enllacos'] + '\n  </div>\n')
    p.patro(r'  <script src="(?:resposta|raco)\.js\?v=\d+" async[^>]*></script>\n', '', 2)
    p.patro(r'  <!-- Zona per zona .*?-->\n  <div class="zones-avui"[^\n]*\n', '')
    p.patro(r'<p class="procedencia">.*?</p>', procedencia(r['carpeta'], 'ca'))
    p.patro(r'<a class="avanc-clima" id="avanc-clima" href="clima.html"', '<a class="avanc-clima" id="avanc-clima" href="%s/#t-comp"' % r['carpeta'])
    p.canvia('Com ha canviat la neu des del 2000?', "La neu d'ara i la d'altres anys")
    p.canvia("Tendència, temporades rècord, aigua a la neu i isoterma de 0 °C · a la pàgina Clima i tendències", 'Superfície nevada comparada amb la dels altres hiverns')

    # ---- ajuda dels gràfics: aquí no hi ha les franges de nevada i fusió (ERA5-Land) ni la sèrie de MODIS
    p.patro(r'(<div class="ajuda" id="aj-sup" hidden>).*?(?=<p><b>Dues dates)', lambda m: m[1] + AJUDA_SUP)
    p.patro(r'<p><b>Compte\.</b> Sentinel-2 només té temporades.*?</p>', AJUDA_COMP % (2016 if parroquies else 2017))
    # Noms llargs («Tot el Pirineu de Luchon a Navarra»): al desplegable del mòbil no hi caben. El nom sencer és al títol
    if not parroquies:
        p.canvia("selZ.add(new Option(netejaNom(z), z)); });", "var o = new Option(netejaNom(z), z); if (z === ZONA_TOTA) { o.label = window.tradueix ? window.tradueix('Tota la regió') : 'Tota la regió'; } selZ.add(o); });")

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
    p.h = credits.buida(p.h)      # si no, el patró del peu començaria a les fonts del primer gràfic
    p.patro(r'(?<=>Fonts</a>: ).*?(?= · <a href="sobre\.html#citar">)', r['fonts'])
    # Sota els gràfics: aquí no hi ha ERA5-Land, i les altituds surten del relleu Copernicus, no del de l'ICGC
    p.canvia('data-fonts="s2 era5"', 'data-fonts="s2"')
    p.canvia('data-fonts="s2 icgc"', 'data-fonts="s2 dem"', None)
    p.h = credits.posa(p.h)
    # El mapa 3D també té la regió: sense apropar-se, s'obre amb tot l'àmbit
    if parroquies:
        p.canvia("(mapaL.getZoom() >= 11 ? ", "(mapaL.getZoom() >= 12 ? ")
    p.canvia("'#z=' + encodeURIComponent(zona)", "'#z=%s'" % quote(r['nom']))
    p.patro(r"'camp\.js\?v=\d+', ", '')
    # Al mapa, només les estacions de la regió (xema-mapa.js): a Andorra, les seves; a les altres, els punts amb una lectura al dia
    p.patro(r"var gXema = window\.XemaMapa\.capa\(mapaL, ctrlCapes, \{ data: m\.data \}\), llXema = ", 'var llXema = ')
    p.patro(r"      gXema\.on\('estacions', [^\n]*\n", '')
    if parroquies:
        p.canvia('llXema.hidden = !mapaL.hasLayer(gXema) && !mapaL.hasLayer(gAndorra);', 'llXema.hidden = !mapaL.hasLayer(gAndorra);')
        p.canvia('[gXema, gAndorra].forEach', '[gAndorra].forEach')
        p.patro(r"      var gVeines = window\.XemaMapa\.capaVeines\(.*?pintaVeines\(\);\n", '      var gVeines = null;\n')
    else:
        p.patro(r"      var gAndorra = [^\n]*\n", '')
        p.canvia('llXema.hidden = !mapaL.hasLayer(gXema) && !mapaL.hasLayer(gAndorra);', 'llXema.hidden = true;')
        p.canvia('[gXema, gAndorra].forEach', '[].forEach')
    p.patro(r", 'bpa\.js\?v=\d+', 'observacio\.js\?v=\d+'", '')
    p.patro(r'<script src="diari\.js\?v=\d+" defer></script>\n', '')

    # ---- codi de la pàgina: noms, denominador i límits de cota
    p.canvia("return 'Tot el Pirineu català';", "return 'T%s';" % r['tot'].replace("'", "\\'"))
    p.canvia("var AREA_TOTA_KM2 = 3740;", 'var AREA_TOTA_KM2 = %d;' % r['area'])
    if parroquies:
        p.canvia("'\\u00a0% de ' + num(AREA_TOTA_KM2) + '\\u00a0km² per sobre de ' + num(1000) + '\\u00a0m'", "'\\u00a0% del país'")
        p.canvia("'\\u00a0% de la zona')", "'\\u00a0% de la parròquia')")
        p.canvia("la zona més nevada, amb el ' + p + ' del terreny cobert.", "la parròquia més nevada, amb el ' + p + ' del terreny cobert.")
        p.canvia("'A la zona triada '", "'A la parròquia triada '")
        p.canvia('no només de la zona triada.', 'no només de la parròquia triada.')
        p.canvia("pctNevat(z) + '\\u00a0% de la zona';", "pctNevat(z) + '\\u00a0% de la parròquia';")
        p.canvia('Tots els gràfics de la zona ↓', 'Tots els gràfics de la parròquia ↓')
    p.canvia('. Mira com ha canviat la neu des del 2000 a Clima i tendències', '. Mira-ho al gràfic amb els altres hiverns')
    p.canvia('Càlcul automàtic diari amb Google Earth Engine, quan', 'Càlcul automàtic diari, quan')
    # El laboratori només té les zones del Pirineu català
    p.patro(r'<a class="boto-lab".*?</a>', '', p.h.count('<a class="boto-lab"'))
    if parroquies:
        p.canvia("'del terreny per sobre de ' + num(1000) + '\\u00a0m' : 'de la zona'", "'del país' : 'de la parròquia'")
        p.canvia("(per sobre de ' + num(1000) + '\\u00a0m) ", "' + '", 2)
    p.patro(r'\b3100\b', str(c1), html.count('3100'))
    p.canvia('3.100', '%d.%03d' % divmod(c1, 1000), None)
    # El sostre del gràfic de la cota, on van els dies sense cota, ha de cabre a l'eix
    p.canvia('y: { min: cotaMin, max: 3200, ticks: { stepSize: 200 }', 'y: { min: cotaMin, max: %d, ticks: { stepSize: 200 }' % ((c1 // 200 + 1) * 200))
    if c0 != 1000:
        p.canvia('m(1000)', 'm(%d)' % c0, None)      # «< 800 m»: neu fins a l'altitud més baixa que s'analitza
        p.canvia('Math.max(1000, Math.min(', 'Math.max(%d, Math.min(' % c0)
        p.canvia('baix: v <= 1000 }', 'baix: v <= %d }' % c0)      # les frases de sobre dels gràfics i la del mapa, igual
        p.canvia("typeof v === 'number' && v > 1000 && v < ", "typeof v === 'number' && v > %d && v < " % c0)
        p.canvia('meitat != null && meitat > 1000', 'meitat != null && meitat > %d' % c0)
        p.canvia('iniciZona(z.perfil) > 1000', 'iniciZona(z.perfil) > %d' % c0)
    # «On falta la neu»: aquí una bona part del terreny pot quedar fora de la passada del satèl·lit, i no per núvols
    p.canvia("'<span><i class=\"a-nv\"></i>Núvol: no es veu</span>'", "'<span><i class=\"a-nv\"></i>No es veu</span>'")
    p.canvia("on gairebé sempre n\\'hi ha</span></p>'", "on gairebé sempre n\\'hi ha</span>' + (k.no_vist >= 1 ? ' <span>(sense comptar el terreny que no es veu)</span>' : '') + '</p>'")
    # Sense estacions ni sèrie MODIS, els seus gràfics no es pinten
    p.patro(r'function pintaEstacio\([^)]*\) \{', lambda m: m[0] + ' return;')
    p.canvia("var mesCtx = document.getElementById('mes-context');", 'var mesCtx = null; resumAra = function () {};')
    if c0 != 1000:
        p.canvia("return { y: 1000, nota:", 'return { y: %d, nota:' % c0)
        p.canvia('Math.max(1000, Math.floor((cotaMin - 200) / 200) * 200)) : 1000;', 'Math.max(%d, Math.floor((cotaMin - 200) / 200) * 200)) : %d;' % (c0, c0))

    # La correlació és la del conjunt del Pirineu català: no s'ha calculat a les altres regions
    p.canvia(' Al conjunt del Pirineu, la diferència sol créixer com més dies fa que no neva (correlació de Spearman 0,29): el sol fon abans les solanes.', '')

    # ---- la resta de textos (el botó de regions i la targeta del Pirineu es guarden)
    guardats = []

    def guarda(m):
        guardats.append(m[0])
        return '\x00%d\x00' % (len(guardats) - 1)
    p.h = re.sub(r'<details class="regions".*?</details>|<section class="bloc-main ample.*?</section>|<p class="procedencia">.*?</p>|<a href="\./">La neu al Pirineu català</a>|<nav>.*?</nav>', guarda, p.h, flags=re.S)
    pirineu = r"\bPirineu(?: català| de Catalunya)?\b(?! aragonès| francès| de Luchon)"
    canvis = [(r"\b([Tt])ot el " + pirineu, lambda m: m[1] + r['tot']), (r"\bdel " + pirineu, r['de']), (r"\bal " + pirineu, r['a']), (r"(?<!Tot )(?<!tot )\bel " + pirineu, r['el'])]
    if parroquies:
        canvis[:0] = [('del terreny per sobre de 1.000\u00a0m', 'del país'), ('del terreny per sobre de 1.000 m', 'del país')]
    for vell, nou in canvis:
        p.h = re.sub(vell, nou, p.h)
    # Dins del codi, l'apòstrof trencaria els textos entre cometes simples
    noms = {x for x in (r['a'], r['de'], r['el'], r['tot']) if "'" in x}
    for x in sorted(noms, key=len, reverse=True):
        p.h = re.sub(r'<script(?![^>]*ld\+json)[^>]*>.*?</script>', lambda m: re.sub(r"(?<!\\)" + re.escape(x), lambda _: x.replace("'", "\\'"), m[0]), p.h, flags=re.S)
    p.h = re.sub('\x00(\\d+)\x00', lambda m: guardats[int(m[1])], p.h)
    # La data de la regió no es rejoveneix amb una passada local. L'avís es deriva de la
    # mateixa resposta que les xifres, també quan és la còpia desada de l'app.
    p.canvia('data-avis-dada="nova"', 'data-avis-regio translate="no" role="status"')
    p.canvia("r.closest('section').querySelector('[data-avis-dada]')", "r.closest('section').querySelector('[data-avis-regio]')")
    p.canvia('return zona === ZONA_TOTA && actual.est ? actual.est.data : actual.data;', 'return actual.data;')
    p.canvia('actual.zones[k].pct_sense_dades > 50;', 'window.vistaZona(sencer(), k).zones[k].pct_sense_dades > 50;')
    p.canvia('    quines.innerHTML = tapades.length', '    mosaicRegio(sencer(), capesNeu, falta);\n    quines.innerHTML = tapades.length')
    p.canvia("    pD.textContent = det.join(' ');", "    detallRegio(zona, z, det, bons);\n    pD.textContent = det.join(' ');")
    p.canvia("if (desc.length) { det.push(L.passades(desc, desc.map(function (d) { return num(pas[d]) + '\\u00a0%'; }))); }",
             "if (desc.length) { det.push(textRegio('Passades sense total regional', 'Pasadas sin total regional', 'Passes without a regional total') + ' · ' + desc.map(diaRegio).join(', ') + '.'); }")
    p.canvia('    var hiHaOrient = c50 != null || baix || perInici;',
             '    var hiHaOrient = fitxaVisible(z) && (c50 != null || baix || perInici);')
    with open(os.path.join(ARREL, 'scripts', 'vigencia_regio.js'), encoding='utf-8') as fitxer:
        p.canvia('  function pintaResum(zona, z) {', fitxer.read() + '  function pintaResum(zona, z) {')
    return credits.anys(idiomes.posa_blocs(unitats.html(p.h), r['carpeta'] + '/', 'ca'), r['carpeta'])


# Les frases de la portada que ja venen en castellà i en anglès (xifra_portada.py i RESUM_TXT) parlen del Pirineu català
CANVIS = {'andorra': {
    'es': ((r'del terreno por encima de 1\.000[ \u00a0]m', 'del país'), (r'\bdel Pirineo(?: catalán| de Cataluña)?\b', 'de Andorra'), (r'\b([Tt])odo (?:el Pirineo(?: catalán| de Cataluña)?|Andorra)\b', r'\1oda Andorra'),
           (r'\b[Ee]l Pirineo(?: catalán| de Cataluña)?\b', 'Andorra'), ('la zona más nevada', 'la parroquia más nevada')),
    'en': ((r'of (?:the )?terrain above 1,000[ \u00a0]m', 'of the country'), (r'\bthe whole (?:Catalan )?Pyrenees\b', 'all of Andorra'),
           (r'\b[Tt]he (?:Catalan )?Pyrenees\b', 'Andorra'), ('the snowiest zone', 'the snowiest parish')),
}, 'arago': {
    'es': ((r'\b([Ee]l|[Dd]el|[Aa]l) Pirineo(?: catalán| de Cataluña)?\b(?! aragonés)', r'\1 Pirineo aragonés'), (r'Mapa, cota y espesor de nieve estimado\.', 'Mapa y cota de nieve.')),
    'en': ((r'\b([Tt]he (?:whole )?)(?:Catalan )?Pyrenees\b', r'\1Aragonese Pyrenees'), (r'Snow map, snow line and estimated snow depth\.', 'Snow map and snow line.')),
}, 'luchon-navarra': {
    'es': ((r'\b([Ee]l|[Dd]el|[Aa]l) Pirineo(?: catalán| de Cataluña)?\b(?! francés| de Luchon)', r'\1 Pirineo de Luchon a Navarra'), (r'Mapa, cota y espesor de nieve estimado\.', 'Mapa y cota de nieve.')),
    'en': ((r'\b([Tt]he (?:whole )?)(?:Catalan )?Pyrenees\b(?! from Luchon)', r'\1Pyrenees from Luchon to Navarre'), (r'Snow map, snow line and estimated snow depth\.', 'Snow map and snow line.')),
}, 'catalunya-nord-arieja': {
    'es': ((r'\b([Tt])odo el Pirineo(?: catalán| de Cataluña)?\b', r'\1oda la Cataluña Norte y el Ariège'), (r'\bdel Pirineo(?: catalán| de Cataluña)?\b(?! francés)', 'de la Cataluña Norte y el Ariège'),
           (r'\bal Pirineo(?: catalán| de Cataluña)?\b', 'a la Cataluña Norte y el Ariège'), (r'\bel Pirineo(?: catalán| de Cataluña)?\b', 'la Cataluña Norte y el Ariège'), (r'Mapa, cota y espesor de nieve estimado\.', 'Mapa y cota de nieve.')),
    'en': ((r'\bthe whole (?:Catalan )?Pyrenees\b', 'all of Northern Catalonia and Ariège'), (r'\b[Tt]he (?:Catalan )?Pyrenees\b', 'Northern Catalonia and Ariège'), (r'Snow map, snow line and estimated snow depth\.', 'Snow map and snow line.')),
}}
# Trossos que sí que parlen del Pirineu català: el selector de regió, el menú, la targeta per tornar-hi, les fonts i el peu
INTACTES = r'<details class="regions".*?</details>|<section class="bloc-main ample.*?</section>|<p class="procedencia">.*?</p>|<nav>.*?</nav>|<footer\b.*?</footer>|<head>.*?</title>'


def textos_locals(carpeta, idioma):
    # Només aquestes portades necessiten aquestes variants del nom de la regió.
    noms = {'luchon-navarra': {'es': 'todo el Pirineo de Luchon a Navarra', 'en': 'the whole Pyrenees from Luchon to Navarre'},
            'catalunya-nord-arieja': {'es': 'toda la Cataluña Norte y Ariège', 'en': 'all of Northern Catalonia and Ariège'}}
    if carpeta not in noms:
        return {}
    tot = 't' + REGIONS[carpeta]['tot']
    nom = noms[carpeta][idioma]
    return {'Imatge de ' + tot: ('Imagen de ' if idioma == 'es' else 'Image of ') + nom,
            "La imatge més nova d'aquesta zona, del 24 des. 2026, no és de " + tot + " i no es pot comparar aquí.":
                ('La imagen más nueva de esta zona, del 24 dic. 2026, no es de ' + nom + ' y no se puede comparar aquí.' if idioma == 'es' else
                 'The newest image of this zone, from 24 Dec 2026, does not cover ' + nom + ' and cannot be compared here.')}


def tradueix(ca, carpeta, idioma):
    """La pàgina de la regió en castellà o en anglès, amb el diccionari i les funcions de scripts/idiomes.py."""
    with open(os.path.join(ARREL, 'i18n', idioma + '.json'), encoding='utf-8') as f:
        tr = idiomes.Traductor(json.load(f))
    avui = xifra_portada.llegeix_avui(carpeta)
    with open(os.path.join(ARREL, idioma, 'index.html'), encoding='utf-8') as f:
        i18n = re.search(r'  <script src="i18n/%s\.js\?v=\w+"></script>\n  <script src="i18n/idioma\.js\?v=\w+"></script>\n' % idioma, f.read())[0]
    extra = textos_locals(carpeta, idioma)
    if extra:
        # Abans d'idioma.js, perquè les plantilles s'indexin sense donar per carregat el diccionari diferit.
        inici, final = i18n.split('\n', 1)
        i18n = inici + '\n  <script>if(window.I18N){Object.assign(window.I18N.t, %s)}</script>\n' % json.dumps(extra, ensure_ascii=False) + final
    tr.idioma, pag, nom = idioma, carpeta + '/', idiomes.IDIOMES[idioma]
    ca = credits.anys(ca, carpeta, torna=True)
    dins = lambda x: idiomes.norm(re.sub(r'^<p[^>]*>|</p>$', '', x))  # noqa: E731
    tr.dic[dins(procedencia(carpeta, 'ca'))] = dins(procedencia(carpeta, idioma))
    h = re.sub(r'\s*<!-- idiomes:inici.*?<!-- idiomes:fi -->|\n[ \t]*<!-- idiomes:selector -->.*?<!-- /idiomes:selector -->', '', ca, flags=re.S)
    h = credits.posa(idiomes.tradueix_html(credits.buida(xifra_portada.neutre(h)), tr), idioma)
    h = idiomes.enllacos(h, pag, idioma, idiomes.pagines())
    h = xifra_portada.aplica(h, idioma, avui, True)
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
    return credits.anys(idiomes.posa_blocs(unitats.html(h), pag, idioma), carpeta), tr.falten


def main():
    with open(os.path.join(ARREL, 'index.html'), encoding='utf-8') as f:
        html = f.read()
    mal, pagines, demanades = 0, {}, [x for x in sys.argv[1:] if not x.startswith('-')]
    if set(demanades) - set(REGIONS):
        raise SystemExit('regions.py: no és cap regió: ' + ' '.join(sorted(set(demanades) - set(REGIONS))))
    for carpeta in demanades or REGIONS:
        ca = genera(html, carpeta)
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
