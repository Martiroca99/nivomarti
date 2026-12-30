"""A la muntanya: el planificador de rutes, el full de sortida i la data de cada zona.

Errors trobats el 26-12-2026 que no han de tornar:
  - la barra de dibuix deia un desnivell i el resultat un altre, per a la mateixa ruta;
  - els pendents de 30° o més només es pintaven en un requadre al voltant de la ruta, i en moure el mapa s'acabaven;
  - els trams del mapa no portaven el número de la llista;
  - «vall de n» no trobava Núria;
  - a 320 px, la segona columna de xifres sortia de la targeta;
  - amb poca cobertura, l'enllaç d'una ruta compartida obria el mapa sense el botó de pantalla completa i s'enduia el dit;
  - al full, l'eix del perfil no començava a 0 i els trams de 30° sortien a ratlles;
  - al full en castellà i anglès, el nom d'una ruta dibuixada i els problemes d'allaus sortien en català;
  - amb poca cobertura, el que es tocava abans que arribés ruta.js o el relleu (dibuixar, l'exemple, una traça) no feia res;
  - el destí només trobava cims (ni refugis, ni colls, ni pobles) i des d'una fitxa no es podia anar al planificador;
  - dibuixant amb el mapa a tota la pantalla no es veia la distància ni es podia desfer o analitzar, i en tancar-lo la pàgina saltava;
  - una traça pujada només donava el temps amb esquís, i el full no portava el temps;
  - les carreteres locals del topogràfic de l'ICGC es veien en verd fosforit;
  - en una anada i tornada, cada tram de 30° sortia dues vegades i la neu «deixava de ser continuada» en baixar pel mateix camí;
  - la rosa de neu d'una zona de l'est deia la data i les xifres de la imatge vella, i l'avís de dada antiga no canviava de lloc.
Trobats el 30-12-2026:
  - si es demanava una altra ruta mentre l'anterior encara es baixava, l'anterior sortia al damunt; amb «Desfés», quedava el desnivell de la ruta desfeta;
  - en esborrar el destí, la ruta es quedava dibuixada, i una ruta clàssica oberta no es podia compartir ni recarregar;
  - un GeoJSON amb el nom traduït sortia com a «[object Object]», i tres «la Molina» del cercador no es podien distingir;
  - al mòbil, amb un lloc desat, l'enllaç a un bloc de la pàgina (#ruta, #avui) portava a dalt de tot;
  - un enllaç a un lloc amb la coma codificada, amb paràmetres al darrere o en majúscules no obria res, i «Comparteix» copiava el del bloc (#avui);
  - el cercador de dalt no trobava els cims, refugis i pobles que no tenen fitxa;
  - el gruix de neu fallava si la primera petició a la font es quedava penjada;
  - sense cobertura, una sortida desada abans de la imatge nova deia «sense dades de neu», i el «Mode sortida» s'obria sense l'altitud;
  - amb una posició del GPS massa imprecisa es donaven quilòmetres, pendent i neu d'un punt qualsevol;
  - la fitxa d'un lloc i la seva pàgina deien dos gruixos, perquè triaven estacions diferents;
  - el text del butlletí d'allaus només es veia a trossos, dins d'una finestreta que es movia a part;
  - l'enllaç d'una ruta dibuixada damunt d'una de clàssica (?gpx=…#traca=…) obria la clàssica, i obrir el d'algú altre esborrava el dibuix propi;
  - si una ruta clàssica trigava o no es podia baixar, no es deia res i en recarregar ja no hi era; un enllaç enganxat a la mateixa pestanya no feia res;
  - la posició del GPS que arribava tard trepitjava la sortida que s'havia triat mentrestant;
  - a l'est, una sortida desada donava la data de la imatge nova també a les zones que hi surten amb la vella;
  - amb el GPS aturat o sense senyal, en obrir una altra sortida l'última posició passava per l'actual, i la cota de neu era la de la zona d'abans;
  - si el fitxer d'Andorra es quedava penjat, el gruix de tots els llocs trigava 20 s.
Les fonts externes es tallen: només es prova el que és nostre.

python3 .github/scripts/prova_planificador.py [cas…]   (cal: pip install playwright && playwright install chromium)
"""
import concurrent.futures
import functools
import http.server
import json
import os
import re
import sys
import threading
import time

from playwright.sync_api import sync_playwright

ARREL = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
TRACA = '#traca=%7DdlaG%7Bb%7CKuxGcI'   # del Corral Blanc cap al Puigmal
ZONA = 'Ter - Freser'

# La imatge de les zones de l'est, si avui no n'hi ha cap de més nova, és una còpia amb una altra data
ACTUAL = json.load(open(os.path.join(ARREL, 'dades', 'actual.json'), encoding='utf-8'))
ACTUAL['data'] = '2026-12-15'
ACTUAL['mapa'] = dict(ACTUAL['mapa'], data='2026-12-15', v='2026-12-15-prova')
if not ACTUAL.get('est') or ZONA not in ACTUAL['est']['zones']:
    ACTUAL['est'] = {'data': '', 'zones': {ZONA: ACTUAL['zones'][ZONA]}, 'mapa': ACTUAL['mapa']}
ACTUAL['est']['data'] = '2026-12-24'
ACTUAL['est']['mapa'] = dict(ACTUAL['est']['mapa'], data='2026-12-24', v='2026-12-24-prova')
ACTUAL['est']['zones'] = {k: {c: x for c, x in v.items() if c != 'data'} for k, v in ACTUAL['est']['zones'].items()}


class Servidor(http.server.ThreadingHTTPServer):
    def handle_error(self, *a):   # el navegador talla baixades en tancar-se
        pass


class Silenci(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):   # l'últim script arriba tard, com amb poca cobertura: el mapa de la ruta es crea abans de DOMContentLoaded
        if self.path.startswith('/assistent.js'):
            time.sleep(3)
        super().do_GET()


def obre(p, base, w, h, cap, moviment='reduce'):
    b = p.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None)
    c = b.new_context(viewport={'width': w, 'height': h}, is_mobile=w < 700, has_touch=w < 700, reduced_motion=moviment,
                      locale='ca-ES', timezone_id='Europe/Madrid', service_workers='block')
    c.route('**/*', lambda r: r.continue_() if r.request.url.startswith((base, 'data:', 'blob:')) else r.abort())
    c.route('**/dades/actual.json*', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps(ACTUAL)))
    pg = c.new_page()
    pg.clock.install(time='2026-12-26T10:00:00Z')
    pg.on('pageerror', lambda e: cap('error de JavaScript: ' + str(e)[:200]))
    return b, pg


def ruta(p, base, cap):
    """Ordinador: del dibuix al resultat, el mapa i el full."""
    b, pg = obre(p, base, 1280, 900, cap)
    pg.goto(base + 'muntanya.html' + TRACA)
    xifra = "() => (document.querySelector('#ruta-dibuix-barra').textContent.match(/\\+[\\d.]+/) || [])[0]"
    pg.wait_for_function(xifra, timeout=30000)
    if pg.locator('#ruta-res').is_hidden():
        pg.locator('#ruta-dibuix-barra button', has_text='Analitza la ruta').click()
    pg.wait_for_selector('#ruta-res:not([hidden])', timeout=30000)
    pg.wait_for_selector('img.ruta-pendents', state='attached', timeout=30000)
    barra, res = pg.evaluate(xifra), pg.evaluate("() => (document.querySelector('#ruta-dist-d').textContent.match(/\\+[\\d.]+/) || [])[0]")
    if not barra or barra != res:
        cap('el desnivell de la barra de dibuix (%s) no és el del resultat (%s)' % (barra, res))
    nums, llista = pg.evaluate("() => [[...document.querySelectorAll('.ruta-num')].map((e) => e.textContent).sort().join(), document.querySelectorAll('.ruta-trams ol li').length]")
    if not llista or nums != ','.join(str(i + 1) for i in range(llista)):
        cap('els números del mapa (%s) no són els dels %d trams de la llista' % (nums, llista))
    # Els pendents cobreixen tot el mapa, també després de moure'l
    falta = """() => { const m = document.querySelector('#ruta-mapa').getBoundingClientRect(), is = [...document.querySelectorAll('img.ruta-pendents')].map((i) => i.getBoundingClientRect());
      return is.some((r) => r.left <= m.left + 1 && r.top <= m.top + 1 && r.right >= m.right - 1 && r.bottom >= m.bottom - 1); }"""
    pg.locator('#ruta-mapa').scroll_into_view_if_needed()
    if not pg.evaluate(falta):
        cap('els pendents no cobreixen tot el mapa')
    r = pg.locator('#ruta-mapa').bounding_box()
    for _ in range(2):
        pg.mouse.move(r['x'] + r['width'] * .85, r['y'] + r['height'] * .3)
        pg.mouse.down()
        pg.mouse.move(r['x'] + r['width'] * .2, r['y'] + r['height'] * .32, steps=8)
        pg.mouse.up()
    try:
        pg.wait_for_function(falta, timeout=15000)
    except Exception:
        cap('en moure el mapa, els pendents no arriben a la part nova')
    # El temps es pot demanar a peu, i el full porta el mateix
    esqui = pg.locator('#ruta-temps').inner_text()
    pg.locator('#ruta-temps-d .ruta-act').click()
    peu, det = pg.locator('#ruta-temps').inner_text(), pg.locator('#ruta-temps-d').inner_text()
    if not det.startswith('A peu') or 'esquís' not in det:
        cap('el temps no canvia a peu (%s, %s): %s' % (esqui, peu, det))
    with pg.context.expect_page(timeout=15000) as nova:
        pg.locator('#ruta-full').click()
    f = nova.value
    f.wait_for_function("() => window.Chart && document.querySelector('.perfil canvas') && Chart.getChart(document.querySelector('.perfil canvas'))", timeout=20000)
    g = f.evaluate("() => { const c = Chart.getChart(document.querySelector('.perfil canvas')); return [c.scales.x.min, c.data.datasets.length, !!JSON.parse(localStorage.getItem('full-sortida')).pend]; }")
    t = f.locator('.xifres').inner_text()
    if peu not in t or 'a peu' not in t:
        cap('el full no porta el temps a peu (%s): %s' % (peu, t[:200]))
    files = f.evaluate("() => new Set([...document.querySelectorAll('.xifra')].map((e) => Math.round(e.getBoundingClientRect().top))).size")
    if files != 1:
        cap('les xifres del full ocupen %d files' % files)
    if g != [0, 1, True]:
        cap('full de sortida: eix des de %s, %s sèries, capa de pendents %s (han de ser 0, 1 i sí)' % tuple(g))
    bpa = [{'nom_zona': 'Ter-Freser', 'grau_perill_primari': '1', 'databutlleti': '2026-12-26', 'datavalidesabutlleti': '2026-12-28',
            'problems': [{'tipus_situacio': 'Capes febles persistents'}, {'tipus_situacio': 'Neu ventada'}]}]
    pg.context.route('https://bpa.icgc.cat/**', lambda r: r.fulfill(status=200, content_type='application/json',
                     headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps(bpa)))
    for idioma, nom, probs in (('ca', 'Ruta dibuixada', 'Capes febles persistents, Neu ventada'), ('es', 'Ruta dibujada', 'Capas débiles persistentes, Nieve venteada'),
                               ('en', 'Drawn route', 'Persistent weak layers, Wind slab')):
        f.goto(base + 'full-sortida.html?idioma=' + idioma)
        t = f.locator('h1').first.inner_text()
        if t != nom:
            cap('full de sortida (%s): la ruta es diu «%s» i ha de ser «%s»' % (idioma, t, nom))
        f.wait_for_selector('#bpa .bpa-z', timeout=10000)
        t = f.locator('#bpa').inner_text()
        if probs not in t:
            cap('full de sortida (%s): els problemes d\'allaus no diuen «%s»: %s' % (idioma, probs, t[:120]))
    b.close()


def cerca(p, base, cap):
    """Mòbil estret: cercador i xifres dins de la targeta."""
    b, pg = obre(p, base, 320, 640, cap)
    pg.goto(base + 'muntanya.html#ruta')
    camp = pg.locator('#ruta-desti input').first
    camp.click()
    camp.press_sequentially('vall de n', delay=30)
    pg.wait_for_selector('#ruta-desti [role=option]', timeout=20000)
    primer = pg.locator('#ruta-desti [role=option]').first.inner_text()
    if not primer.startswith('Núria'):
        cap('«vall de n» no proposa Núria: ' + primer[:60])
    pg.keyboard.press('Escape')
    pg.evaluate("() => document.querySelector('#ruta-exemple').click()")
    pg.wait_for_selector('#ruta-res:not([hidden])', timeout=30000)
    pg.wait_for_function("() => /\\d/.test(document.querySelector('#ruta-temps').textContent)", timeout=15000)
    fora = pg.evaluate("""() => { const d = document.querySelector('#ruta-res').getBoundingClientRect().right;
      return [...document.querySelectorAll('#ruta-res .estat .xifra')].filter((e) => e.getBoundingClientRect().right > d + 1 || e.scrollWidth > e.clientWidth + 1).map((e) => e.querySelector('.etiqueta').textContent); }""")
    if fora:
        cap('a 320 px surten de la targeta: ' + ', '.join(fora))
    b.close()


def compartida(p, base, cap):
    """Mòbil: l'enllaç d'una ruta compartida crea el mapa abans que la resta de la pàgina."""
    b, pg = obre(p, base, 390, 844, cap)
    pg.goto(base + 'muntanya.html' + TRACA)
    pg.wait_for_selector('#ruta-mapa .leaflet-control-layers', state='attached', timeout=30000)
    pg.wait_for_timeout(500)
    if not pg.evaluate("() => document.querySelector('#ruta-mapa').matches('.mg-pot') && !!document.querySelector('#ruta-mapa .mg-obre')"):
        cap('el mapa no té el botó de pantalla completa i es mou amb un dit')
    b.close()


def dates(p, base, cap):
    """Cada zona, amb la data de la seva imatge."""
    b, pg = obre(p, base, 1280, 900, cap)
    pg.goto(base + 'muntanya.html')
    pg.wait_for_function("() => window.MuntanyaAPI && window.L", timeout=30000)
    avis = "() => { const a = document.querySelector('[data-avis-dada]'); return a.hidden ? '' : a.textContent; }"
    for id_, vell in (('puigmal', False), ('pica-estats', True)):
        pg.evaluate("(id) => MuntanyaAPI.mostra(MuntanyaAPI.llocs.find((l) => l.id === id))", id_)
        t = pg.evaluate(avis)
        if ('15 de desembre' in t) != vell:
            cap('amb %s oberta, l\'avís de dada antiga diu «%s»' % (id_, t[:60]))
    et = pg.evaluate("() => [...document.querySelectorAll('#avui .quan-img')].map((e) => e.textContent)")
    if len(et) < 2 or any('15' not in e or '24' not in e for e in et):
        cap('les etiquetes de les llistes no diuen les dues dates: %s' % et)
    # En obrir un lloc, la pàgina torna sola a la fitxa durant 3 s si l'usuari no ha tocat res (muntanya.js). Aquí es fa una tecla
    # abans de baixar, com faria ell: sense, segons la velocitat de la màquina, la pàgina tornava amunt i el mapa no es carregava mai
    pg.keyboard.press('Shift')
    pg.locator('#al-mapa').scroll_into_view_if_needed()
    pg.wait_for_selector('.rosa-nival .peu', timeout=30000)
    n = pg.evaluate("(nom) => fetch('dades/zones.geojson').then((r) => r.json()).then((g) => g.features.findIndex((f) => f.properties.nom === nom))", ZONA)
    pg.evaluate("(n) => document.querySelectorAll('#al-mapa .leaflet-overlay-pane path.leaflet-interactive')[n].dispatchEvent(new MouseEvent('click', { bubbles: true }))", n)
    try:
        pg.wait_for_function("(nom) => { const e = document.querySelector('.rosa-nival .peu'); return document.querySelector('#al-zona-t').textContent === nom && e && /24 des\\. 2026/.test(e.textContent); }", arg=ZONA, timeout=8000)
    except Exception:
        cap('la rosa de %s no porta la data de la seva imatge: %s' % (ZONA, pg.evaluate("() => (document.querySelector('.rosa-nival .peu') || {}).textContent")))
    b.close()


def desti(p, base, cap):
    """Ordinador: destins que no són cims, i de la fitxa d'un cim al planificador."""
    b, pg = obre(p, base, 1280, 900, cap)
    pg.goto(base + 'muntanya.html#ruta')
    camp = pg.locator('#ruta-desti [data-camp=desti] input')
    camp.click()
    op = pg.locator('#ruta-desti [data-camp=desti] [role=option]')
    for text, nom, tipus in (('refugi de la restanca', 'Refugi de la Restanca', 'Refugi'), ('port de la bonaigua', 'Port de la Bonaigua', ''), ('queralbs', 'Queralbs', ''),
                             ('espot', 'Espot', 'Poble'), ('queralbs parking', 'Queralbs', ''), ('puigmal', 'Puigmal', 'Cim')):
        camp.fill(text)
        try:
            pg.wait_for_function("([n, t]) => { const o = document.querySelector('#ruta-desti [data-camp=desti] [role=option]'); return o && o.querySelector('.rd-nom').textContent === n && o.textContent.includes(t); }",
                                 arg=[nom, tipus], timeout=15000)
        except Exception:
            cap('el destí «%s» no troba «%s»: %s' % (text, nom, op.first.inner_text() if op.count() else 'cap resultat'))
    camp.fill('')
    pg.evaluate("() => MuntanyaAPI.mostra(MuntanyaAPI.llocs.find((x) => x.nom === 'Puigmal'))")
    a = pg.locator('#f-ruta a')
    a.wait_for(timeout=15000)
    a.click()
    pg.wait_for_selector('.rd-prop', timeout=20000)
    pg.wait_for_timeout(3500)   # la fitxa es torna a col·locar sola durant 3 s: no s'ha d'endur la pàgina amunt
    nom, dalt = pg.evaluate("() => [document.querySelector('#ruta-desti [data-camp=desti] input').value, document.querySelector('#ruta-desti').getBoundingClientRect().top]")
    if nom != 'Puigmal' or abs(dalt) > 400:
        cap('de la fitxa al planificador: destí «%s», i el cercador queda a %d px de dalt' % (nom, dalt))
    b.close()


def tornada(p, base, cap):
    """Ordinador: una anada i tornada pel mateix camí té els mateixos trams que l'anada; una llaçada no és una tornada."""
    b, pg = obre(p, base, 1280, 900, cap)
    pg.goto(base + 'muntanya.html#ruta')
    pg.wait_for_function("() => window.planificaFins", timeout=30000)
    gpx = open(os.path.join(ARREL, 'dades', 'relleu', 'exemple-nuria-puigmal.gpx'), encoding='utf-8').read()
    punts = re.findall(r'<trkpt lat="([\d.]+)" lon="([\d.]+)"', gpx)
    vist = {}
    for nom, l in (('anada', punts), ('anada i tornada', punts + punts[-2::-1])):
        cos = '<?xml version="1.0"?><gpx xmlns="http://www.topografix.com/GPX/1/1"><trk><name>%s</name><trkseg>%s</trkseg></trk></gpx>' % (
            nom, ''.join('<trkpt lat="%s" lon="%s"/>' % q for q in l))
        pg.locator('#ruta-fitxer').set_input_files({'name': 'ruta.gpx', 'mimeType': 'application/gpx+xml', 'buffer': cos.encode()})
        pg.wait_for_function("(n) => !document.querySelector('#ruta-res').hidden && document.querySelector('#ruta-nom').textContent === n", arg=nom, timeout=30000)
        vist[nom] = pg.evaluate("""() => { const r = rutaMuntanya(); return { n: r.trams.length, repetits: r.trams.filter((t) => t.torna).length, dret: r.dret, talls: r.talls, calca: r.calca && Math.round(r.calca.d),
          max: Math.max(0, ...r.trams.map((t) => t.pmax)), ultim: r.trams.length ? r.trams[r.trams.length - 1].fi.d : 0, dist: r.dist }; }""")
    a, t = vist['anada'], vist['anada i tornada']
    if a['repetits'] or not a['n']:
        cap('una anada sola té trams de tornada, o cap tram: %s' % a)
    if t['n'] != a['n'] or not t['repetits'] or abs(t['max'] - a['max']) > 1:
        cap('l\'anada i tornada no té els mateixos trams que l\'anada: %s / %s' % (a, t))
    if t['calca'] != a['calca'] or abs(t['talls'] - a['talls']) > 3:
        cap('la neu continuada canvia amb la tornada: %s / %s' % (a, t))
    if abs(t['dret'] - 2 * a['dret']) > 0.05 * t['dret'] + 60:
        cap('els km de 30° o més han de comptar els dos passos: %s / %s' % (a, t))
    b.close()


def lent(p, base, cap):
    """Mòbil amb poca cobertura: el que es toca abans d'hora es fa quan es pot."""
    b, pg = obre(p, base, 390, 844, cap)
    for accio in ('dibuixa', 'traca', 'traca-relleu'):
        aturat = []
        peca = '**/ruta.js*' if accio != 'traca-relleu' else '**/dades/relleu/index.json*'
        pg.context.route(peca, lambda r: aturat.append(r))
        pg.goto(base + 'muntanya.html', wait_until='commit')
        pg.wait_for_selector('#ruta-dibuix-barra', state='attached', timeout=30000)
        if accio == 'traca-relleu':
            pg.wait_for_function("() => window.planificaFins", timeout=30000)
        if accio == 'dibuixa':
            pg.locator('#ruta-dibuixa').click()
        else:
            pg.locator('#ruta-fitxer').set_input_files(os.path.join(ARREL, 'dades', 'relleu', 'exemple-nuria-puigmal.gpx'))
        for _ in range(100):   # fins que la pàgina demana la peça aturada
            if aturat:
                break
            pg.wait_for_timeout(100)
        if pg.locator('#ruta-rebut').is_hidden():
            cap('amb poca cobertura, «%s» no diu que s\'ha rebut' % accio)
        pg.context.unroute(peca)
        for r in aturat:
            r.continue_()
        fet = "() => document.querySelector('#ruta-dibuixa').getAttribute('aria-pressed') === 'true'" if accio == 'dibuixa' else "() => !document.querySelector('#ruta-res').hidden"
        try:
            pg.wait_for_function(fet, timeout=20000)
            pg.wait_for_function("() => document.querySelector('#ruta-rebut').hidden", timeout=5000)
        except Exception:
            cap('amb poca cobertura, «%s» tocat abans d\'hora no fa res' % accio)
    b.close()


def gran(p, base, cap):
    """Mòbil: dibuixar amb el mapa a tota la pantalla, i les carreteres del topogràfic."""
    b, pg = obre(p, base, 390, 844, cap, 'no-preference')   # amb el desplaçament suau que té tothom: amb «reduir moviment» el salt no es veu
    # En tancar-lo, amb el botó o amb una acció (Analitza, o triar un lloc del mapa), la pàgina ha de ser on era. Cada cas, amb la
    # pàgina acabada de carregar: el navegador només se'n va cap a #ruta el primer cop que es torna enrere. El tercer cop, sense que
    # la pàgina es recol·loqui: el navegador no s'ha de moure ni un moment, perquè el que ja ha començat s'escapa d'uns quants píxels
    for acc, sol in ((True, False), (False, False), (False, True)):
        pg.goto('about:blank')
        pg.goto(base + 'muntanya.html#ruta')
        pg.locator('#ruta-dibuixa').click()
        pg.wait_for_selector('#ruta-mapa.rt-dibuixant.mg-pot', timeout=30000)
        pg.wait_for_timeout(1500)
        y0 = pg.evaluate('() => scrollY')
        pg.locator('#ruta-mapa .mg-obre').click()
        pg.wait_for_selector('#ruta-mapa.mapa-gran .mg-tanca')
        pg.wait_for_timeout(500)
        if sol:
            pg.evaluate('() => { window.scrollTo = () => {}; }')
        if acc:
            pg.evaluate('() => { mapaGran.tanca(() => { window.FET = 1; }); }')
            pg.wait_for_function('() => window.FET', timeout=5000)
        else:
            pg.locator('#ruta-mapa .mg-tanca').click()
        pg.wait_for_timeout(1500)
        y1 = pg.evaluate('() => scrollY')
        if abs(y1 - y0) > 5:
            cap('en tancar el mapa gran%s, la pàgina salta de %d a %d px' % (' amb una acció' if acc else ' (el navegador se\'n va cap a #ruta)' if sol else '', y0, y1))
    pg.locator('#ruta-mapa .mg-obre').click()
    pg.wait_for_timeout(800)
    for x, y in ((150, 395), (190, 430), (190, 480)):
        pg.touchscreen.tap(x, y)
        pg.wait_for_timeout(500)
    pg.locator('.rt-tira-d').click()
    pg.wait_for_function("() => /km.*\\+[\\d.]+/.test(document.querySelector('.rt-tira-t').textContent)", timeout=20000)
    r = pg.locator('.rt-tira').bounding_box()
    if r['height'] > 60:
        cap('la tira per dibuixar fa %d px d\'alt: tapa massa mapa' % r['height'])
    n = pg.evaluate('() => RutaTraca.estat().punts')
    if n != 2:
        cap('desfés, al mapa gran, deixa %d punts (n\'han de quedar 2)' % n)
    pg.locator('.rt-tira-a').click()
    pg.wait_for_selector('#ruta-res:not([hidden])', timeout=30000)
    pg.wait_for_timeout(1500)
    obert, dalt = pg.evaluate("() => [mapaGran.obert(), document.querySelector('#ruta-mapa').getBoundingClientRect().top]")
    if obert or not -50 < dalt < 420:
        cap('després d\'analitzar des del mapa gran, el resultat no es veu (mapa gran obert: %s, mapa a %d px)' % (obert, dalt))
    # Una rajola de prop amb una carretera del verd de l'ICGC: ha de quedar pintada d'ocre, ni verda ni esborrada
    verds, ocres = pg.evaluate("""() => new Promise((fet) => {
      const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
      x.fillStyle = '#e8f0e8'; x.fillRect(0, 0, 256, 256); x.strokeStyle = '#19ff00'; x.lineWidth = 6; x.beginPath(); x.moveTo(0, 20); x.lineTo(256, 200); x.stroke();
      const d = document.createElement('div'); d.style.cssText = 'position:fixed;inset:0;z-index:9999'; document.body.appendChild(d);
      const l = new TopoNet(c.toDataURL(), { maxZoom: 18 });
      l.on('load', () => { const t = d.querySelector('canvas.topo-net'); let v = 0, o = 0;
        if (t) { const p = t.getContext('2d').getImageData(0, 0, t.width, t.height).data; for (let i = 0; i < p.length; i += 4) { if (p[i + 1] - Math.max(p[i], p[i + 2]) > 40) { v++; } if (p[i] - p[i + 2] > 80) { o++; } } }
        fet([t ? v : -1, o]); });
      l.addTo(L.map(d, { center: [42.4, 1.7], zoom: 14 })); })""")
    if verds or ocres < 500:
        cap('carreteres del topogràfic: %d píxels verds i %d d\'ocre' % (verds, ocres))
    b.close()


def nom_ruta(pg, nom, cap, que, espera=20000):
    """Espera que el resultat obert sigui el de la ruta «nom»."""
    try:
        pg.wait_for_function("(n) => { const r = document.querySelector('#ruta-res'); return r && !r.hidden && document.querySelector('#ruta-nom').textContent.includes(n); }", arg=nom, timeout=espera)
        return True
    except Exception:
        cap('%s: ha de sortir «%s» i surt «%s»' % (que, nom, pg.evaluate("() => (document.querySelector('#ruta-res') || { hidden: true }).hidden ? 'cap resultat' : document.querySelector('#ruta-nom').textContent")))


def atura(pg, peca):
    """Reté les peticions que encaixen amb «peca» fins que es crida la funció que torna."""
    aturat = []
    pg.context.route(peca, lambda r: aturat.append(r))

    def segueix():
        pg.context.unroute(peca)
        for r in aturat:
            r.continue_()
    return aturat, segueix


def fins(pg, fet, segons=15):
    for _ in range(segons * 10):
        if fet():
            return True
        pg.wait_for_timeout(100)


def curses(p, base, cap):
    """Ordinador: l'última cosa demanada és la que queda, encara que l'anterior arribi més tard."""
    b, pg = obre(p, base, 1280, 900, cap)
    pg.goto(base + 'muntanya.html#ruta')
    pg.wait_for_function("() => window.planificaFins && window.RutaTraca", timeout=30000)
    # La ruta clàssica encara es baixa i es demana l'exemple
    aturat, segueix = atura(pg, '**/dades/rutes/gpx/**')
    camp = pg.locator('#ruta-desti [data-camp=desti] input')
    camp.fill('Montardo')
    pg.locator('#ruta-desti [data-camp=desti] [role=option]').first.click()
    pg.locator('.rd-prop.rd-op-classica').first.click()
    if not fins(pg, lambda: aturat):
        cap('la ruta clàssica no demana el GPX')
    pg.locator('#ruta-exemple').click()
    nom_ruta(pg, 'Núria', cap, 'amb l\'exemple demanat després d\'una ruta clàssica')
    segueix()
    pg.wait_for_timeout(2500)
    nom_ruta(pg, 'Núria', cap, 'quan arriba tard la ruta clàssica d\'abans', 500)
    # Una ruta clàssica oberta és a l'adreça, i en esborrar el destí marxen la ruta i l'adreça
    pg.locator('.rd-prop-plec:not([open]) summary').click()
    pg.locator('.rd-prop.rd-op-classica').first.click()
    if nom_ruta(pg, 'Montardo', cap, 'ruta clàssica'):
        h = pg.evaluate('() => location.hash')
        if not h.startswith('#classica='):
            cap('l\'adreça no porta la ruta clàssica oberta: ' + h)
        b2, pg2 = obre(p, base, 1280, 900, cap)
        pg2.goto(base + 'muntanya.html' + (h if h.startswith('#classica=') else '#classica=montardo-restanca'))
        nom_ruta(pg2, 'Montardo', cap, 'en obrir l\'enllaç de la ruta clàssica')
        b2.close()
    pg.locator('.rd-camp[data-camp=desti] .rd-esborra').click()
    pg.wait_for_timeout(500)
    queda = pg.evaluate("() => [!document.querySelector('#ruta-res').hidden, !!rutaMuntanya(), location.hash]")
    if queda[0] or queda[1] or 'classica' in queda[2]:
        cap('en esborrar el destí, la ruta no marxa: %s' % queda)
    # «Desfés» mentre encara es calcula el desnivell de la ruta que es desfà
    pg.locator('#ruta-dibuixa').click()
    pg.evaluate("() => RutaTraca.posa([{ lat: 42.36, lon: 2.15 }, { lat: 42.3833, lon: 2.1168 }], { mode: 'recte' })")
    barra = "() => (document.querySelector('.rt-xifres').textContent.match(/\\+[\\d.]+/) || [''])[0]"
    pg.wait_for_function(barra, timeout=20000)
    bona = pg.evaluate(barra)
    aturat, segueix = atura(pg, '**/dades/relleu/r_*')
    pg.evaluate("() => RutaTraca.posa([{ lat: 42.36, lon: 2.15 }, { lat: 42.63, lon: 0.99 }], { mode: 'recte' })")
    fins(pg, lambda: aturat)
    if pg.evaluate(barra) == bona:
        pg.wait_for_timeout(600)
        if pg.evaluate(barra) == bona:
            cap('mentre es calcula una ruta nova, la barra encara dona el desnivell de la d\'abans (%s)' % bona)
    pg.locator('.rt-boto[aria-label^="Desfés"]').click()
    pg.wait_for_timeout(300)
    segueix()
    pg.wait_for_timeout(2500)
    if pg.evaluate(barra) != bona:
        cap('després de «Desfés», el desnivell és «%s» i ha de ser «%s»' % (pg.evaluate(barra), bona))
    # Un GeoJSON amb el nom en diversos idiomes
    geo = {'type': 'FeatureCollection', 'features': [{'type': 'Feature', 'properties': {'name': {'ca': 'Camí'}, 'title': 'Camí de prova'},
           'geometry': {'type': 'LineString', 'coordinates': [[2.15, 42.36], [2.13, 42.37], [2.1168, 42.3833]]}}]}
    pg.locator('#ruta-fitxer').set_input_files({'name': 'cami.geojson', 'mimeType': 'application/geo+json', 'buffer': json.dumps(geo).encode()})
    nom_ruta(pg, 'Camí de prova', cap, 'GeoJSON amb el nom traduït')
    b.close()


def enllacos(p, base, cap):
    """Enllaços a un bloc, a un lloc i des de «Comparteix», i el cercador de dalt."""
    b, pg = obre(p, base, 390, 844, cap)
    pg.context.add_init_script("if (location.protocol === 'http:' && !sessionStorage.fet) { sessionStorage.fet = 1; localStorage.setItem('muntanya', '#puigmal'); }")
    obert = "() => window.MuntanyaAPI && document.querySelector('#f-nom').textContent === 'Puigmal'"
    pg.goto(base + 'muntanya.html#avui')
    pg.wait_for_function(obert, timeout=30000)
    pg.wait_for_timeout(3500)   # la fitxa es torna a col·locar sola durant 3 s
    dalt, h = pg.evaluate("() => [Math.round(document.querySelector('#avui').getBoundingClientRect().top), location.hash]")
    if abs(dalt) > 400 or h != '#avui':
        cap('al mòbil i amb un lloc desat, #avui queda a %d px de dalt i l\'adreça és %s' % (dalt, h))
    # Amb un lloc obert, un clic a un enllaç de la pàgina no canvia el que es comparteix
    copiat = pg.evaluate("""async () => { MuntanyaAPI.mostra(MuntanyaAPI.llocs.find((l) => l.id === 'puigmal')); location.hash = '#avui'; await new Promise((r) => setTimeout(r, 300));
      let u = ''; const posa = (o, k, v) => Object.defineProperty(o, k, { value: v, configurable: true });
      posa(navigator, 'share', (d) => { u = d.url || d.text; return Promise.resolve(); }); posa(navigator, 'canShare', () => true);
      posa(navigator, 'clipboard', { writeText: (t) => { u = t; return Promise.resolve(); } });
      document.querySelector('#f-comparteix').click(); await new Promise((r) => setTimeout(r, 1500)); return u; }""")
    if not copiat.endswith('#puigmal'):
        cap('«Comparteix» amb el Puigmal obert no en dona l\'enllaç: ' + copiat)
    for h, nom in (('#PUIGMAL', 'Puigmal'), ('#puigmal&x=1', 'Puigmal'), ('#punt=42.3833%2C2.1168', '42.3833'), ('#punt=42.3833,2.1168?fbclid=x', '42.3833')):
        pg.evaluate("() => localStorage.setItem('muntanya', '#pica-estats')")   # l'últim lloc, si l'enllaç no s'entén
        pg.goto('about:blank')
        pg.goto(base + 'muntanya.html' + h)
        try:
            pg.wait_for_function("(n) => document.querySelector('#f-nom').textContent.includes(n)", arg=nom, timeout=15000)
        except Exception:
            cap('l\'enllaç %s no obre el lloc: %s' % (h, pg.locator('#f-nom').inner_text()))
    # El botó que es veu, «Comparteix», amb un punt del mapa obert
    pg.goto('about:blank')
    pg.goto(base + 'muntanya.html#punt=42.3833,2.1168')
    pg.wait_for_function("() => document.querySelector('#f-nom').textContent.includes('42.3833') && document.querySelector('.m-cap-botons .tg-obre')", timeout=15000)
    copiat = pg.evaluate("""async () => { location.hash = '#avui'; let u = ''; const posa = (o, k, v) => Object.defineProperty(o, k, { value: v, configurable: true });
      posa(navigator, 'share', undefined); posa(navigator, 'clipboard', { writeText: (t) => { u = t; return Promise.resolve(); } });
      document.querySelector('.m-cap-botons .tg-obre').click();
      for (let i = 0; i < 60 && !u; i++) { await new Promise((r) => setTimeout(r, 100)); const b = [...document.querySelectorAll('button')].find((x) => /Copia l.enllaç/.test(x.textContent) && x.id !== 'f-comparteix' && x.offsetWidth); if (b) { b.click(); } }
      return u; }""")
    if not copiat.endswith('#punt=42.3833,2.1168'):
        cap('«Comparteix» amb un punt obert no en dona l\'enllaç: ' + copiat)
    pg.goto('about:blank')
    pg.goto(base + 'muntanya.html#puigmal')
    pg.wait_for_function(obert, timeout=30000)
    # Amb fitxa i sense; qui es diu exactament així, abans que els que només hi comencen
    for text, nom in (('Aneto', 'Aneto'), ('Carlit', 'Pic Carlit'), ('Sort', 'Sort'), ('Vielha', 'Viella'), ('Bagà', 'Bagà'), ('Queralbs', 'Queralbs'), ('Puigmal', 'Puigmal')):
        pg.locator('#m-cerca').fill(text)
        pg.locator('#m-cerca').press('Enter')
        try:
            pg.wait_for_function("(n) => document.querySelector('#f-nom').textContent === n || n === 'Aneto' && /Aneto/.test(document.querySelector('#f-nom').textContent)", arg=nom, timeout=15000)
        except Exception:
            cap('el cercador de dalt no troba «%s»: %s' % (text, pg.locator('#f-nom').inner_text()))
        if text == 'Queralbs':   # el teu racó conserva el nom, encara que l'adreça només en porti les coordenades
            tipus = pg.locator('#f-tipus').inner_text()
            if 'triat al mapa' in tipus:
                cap('Queralbs, trobat pel nom, surt com a «%s»' % tipus)
            pg.locator('#f-raco').click()
            pg.goto('about:blank')
            pg.goto(base + 'muntanya.html')
            try:
                pg.wait_for_function("() => document.querySelector('#f-nom').textContent === 'Queralbs' && JSON.parse(localStorage.raco).nom === 'Queralbs'", timeout=15000)
            except Exception:
                cap('el racó «Queralbs» perd el nom: %s' % pg.evaluate("() => [document.querySelector('#f-nom').textContent, localStorage.raco]"))
    # Els resultats que es diuen igual es poden distingir
    pg.evaluate("() => document.querySelector('#ruta').scrollIntoView()")
    camp = pg.locator('#ruta-desti [data-camp=inici] input')
    camp.click()
    camp.fill('la Molina')
    pg.wait_for_selector('#ruta-desti [data-camp=inici] [role=option]', timeout=20000)
    ops = [' '.join(t.split()) for t in pg.locator('#ruta-desti [data-camp=inici] [role=option]').all_inner_texts()]
    if len(ops) < 2 or len(set(ops)) != len(ops):
        cap('al cercador, resultats que no es poden distingir: %s' % ops)
    b.close()


def reoberts(p, base, cap):
    """Rutes que s'obren des d'un enllaç, i coses que arriben tard al planificador."""
    b, pg = obre(p, base, 1280, 900, cap)
    pg.context.add_init_script("""Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { clearWatch() {}, watchPosition() { return 1; },
      getCurrentPosition(ok) { window.__fix = () => ok({ coords: { latitude: 42.6, longitude: 0.9, accuracy: 8, altitude: 2000, altitudeAccuracy: 5 }, timestamp: Date.now() }); } } });""")
    nou = lambda u: (pg.goto('about:blank'), pg.goto(base + u))
    adreca = lambda: pg.evaluate('() => decodeURIComponent(location.hash)')
    # Una ruta dibuixada damunt d'una de clàssica, i el dibuix propi que hi havia desat
    nou('muntanya.html')
    pg.evaluate("() => localStorage.setItem('ruta-traca', JSON.stringify({ v: 1, t: '#traca=propi' }))")
    nou('muntanya.html?gpx=montardo-restanca' + TRACA)
    nom_ruta(pg, 'Ruta dibuixada', cap, 'amb ?gpx=…#traca=…')
    if 'propi' not in (pg.evaluate("() => localStorage['ruta-traca']") or ''):
        cap('obrir l\'enllaç d\'una altra ruta esborra el dibuix propi')
    # Una ruta clàssica que no es pot baixar, i que després sí
    pg.context.route('**/dades/rutes/gpx/**', lambda r: r.abort())
    nou('muntanya.html#classica=montardo-restanca')
    try:
        pg.wait_for_function("() => /No s'ha pogut carregar la ruta/.test(document.querySelector('#ruta-estat').textContent)", timeout=20000)
    except Exception:
        cap('si no es pot baixar la ruta clàssica, no es diu')
    if adreca() != '#classica=montardo-restanca':
        cap('si no es pot baixar la ruta clàssica, l\'adreça la perd: ' + adreca())
    pg.context.unroute('**/dades/rutes/gpx/**')
    pg.reload()
    nom_ruta(pg, 'Montardo', cap, 'en recarregar una ruta clàssica que no s\'havia pogut baixar')
    # Un enllaç enganxat a la mateixa pestanya
    pg.evaluate("() => { location.hash = '#classica=puigmal-nuria'; }")
    nom_ruta(pg, 'Puigmal', cap, 'en enganxar un altre enllaç a la mateixa pestanya')
    # El GPS que arriba quan ja s'ha triat la sortida
    pg.locator('#ruta-desti [data-camp=desti] input').fill('Montardo')
    pg.locator('#ruta-desti [data-camp=desti] [role=option]').first.click()
    pg.locator('.rd-gps').click()
    pg.locator('.rd-prop.rd-op-classica').first.click()
    nom_ruta(pg, 'Montardo', cap, 'ruta clàssica triada mentre es busca el GPS')
    pg.evaluate('() => window.__fix()')
    pg.wait_for_timeout(1500)
    surt = pg.locator('#ruta-desti [data-camp=inici] input').input_value()
    if surt == 'On soc' or 'On soc' in pg.locator('#ruta-nom').inner_text():
        cap('la posició del GPS que arriba tard trepitja la sortida triada')
    # Esborrar el destí amb el teclat també treu la ruta
    pg.locator('#ruta-desti [data-camp=desti] input').fill('')
    pg.wait_for_timeout(500)
    if pg.evaluate("() => !document.querySelector('#ruta-res').hidden") or 'classica' in adreca():
        cap('en esborrar el text del destí, la ruta no marxa')
    # «Comença on soc» tocat mentre la ruta de l'enllaç encara es carrega
    aturat = []
    pg.context.route('**/dades/relleu/index.json*', lambda r: aturat.append(r))
    nou('muntanya.html?gpx=puigmal-nuria#ruta')
    pg.locator('.rd-gps').click()
    fins(pg, lambda: aturat)
    pg.context.unroute('**/dades/relleu/index.json*')
    for r in aturat:
        r.continue_()
    nom_ruta(pg, 'Puigmal', cap, 'ruta de l\'enllaç amb el GPS demanat')
    pg.evaluate('() => window.__fix()')
    try:
        pg.wait_for_function("() => document.querySelector('#ruta-desti [data-camp=inici] input').value === 'On soc'", timeout=8000)
    except Exception:
        cap('«Comença on soc», tocat mentre es carrega la ruta de l\'enllaç, es perd sense dir res')
    # Un fitxer pujat no marxa en esborrar el que s'ha escrit al cercador. La ruta que n'ha sortit, sí, encara que el text ja s'hagi retocat
    exemple = os.path.join(ARREL, 'dades', 'relleu', 'exemple-nuria-puigmal.gpx')
    cos = re.sub(r'<name>[^<]*</name>', '<name>La meva</name>', open(exemple, encoding='utf-8').read())
    puja = lambda: pg.locator('#ruta-fitxer').set_input_files({'name': 'meva.gpx', 'mimeType': 'application/gpx+xml', 'buffer': cos.encode()})
    destiC, surtida = pg.locator('#ruta-desti [data-camp=desti] input'), lambda: pg.evaluate("() => !document.querySelector('#ruta-res').hidden && document.querySelector('#ruta-nom').textContent")
    nou('muntanya.html#ruta')
    puja()
    nom_ruta(pg, 'La meva', cap, 'fitxer pujat')
    for com in ('Escape', 'la creu'):
        destiC.fill('Mont')
        pg.wait_for_selector('#ruta-desti [data-camp=desti] [role=option]')
        if com == 'Escape':
            destiC.press('Escape')
            destiC.press('Escape')
        else:
            pg.locator('#ruta-desti [data-camp=desti] .rd-esborra').click()
        pg.wait_for_timeout(400)
        if surtida() != 'La meva' or destiC.input_value():
            cap('amb %s al cercador marxa el fitxer pujat, o el text no s\'esborra: %s' % (com, surtida()))
    destiC.fill('Montardo')
    pg.locator('#ruta-desti [data-camp=desti] [role=option]').first.click()
    pg.locator('.rd-prop.rd-op-classica').first.click()
    nom_ruta(pg, 'Montardo', cap, 'ruta del cercador')
    destiC.fill('Monta')
    pg.locator('#ruta-desti [data-camp=desti] .rd-esborra').click()
    pg.wait_for_timeout(400)
    if surtida():
        cap('en retocar el destí i esborrar-lo amb la creu, la ruta del cercador no marxa')
    # Pàgina recarregada a mitja visita (o pestanya que el mòbil havia descartat) i «enrere»: no es perd ni el fitxer ni el dibuix
    nou('muntanya.html#classica=montardo-restanca')
    nom_ruta(pg, 'Montardo', cap, 'abans de recarregar')
    pg.evaluate("() => { location.hash = '#avui'; }")
    pg.reload()
    pg.wait_for_function('() => window.planificaFins', timeout=30000)
    puja()
    nom_ruta(pg, 'La meva', cap, 'fitxer pujat després de recarregar')
    pg.evaluate('() => { window.VIU = 1; history.back(); }')
    pg.wait_for_timeout(1500)
    if not pg.evaluate('() => window.VIU') or surtida() != 'La meva':
        cap('després de recarregar la pàgina, «enrere» fa perdre el fitxer pujat')
    # Una ruta que ja s'havia vist, enganxada un altre cop: s'obre
    nou('muntanya.html#classica=montardo-restanca')
    nom_ruta(pg, 'Montardo', cap, 'enllaç')
    destiC.fill('Puigmal')
    pg.locator('#ruta-desti [data-camp=desti] [role=option]').first.click()
    pg.locator('.rd-prop.rd-op-classica').first.click()
    nom_ruta(pg, 'Puigmal', cap, 'ruta triada damunt de la de l\'enllaç')
    pg.evaluate("() => { location.hash = '#classica=montardo-restanca'; }")
    nom_ruta(pg, 'Montardo', cap, 'enllaç enganxat per segona vegada a la mateixa visita')
    posa = "(p) => RutaTraca.posa(p.map((q) => ({ lat: q[0], lon: q[1] })), { mode: 'recte' })"
    punts = [[42.36, 2.15], [42.37, 2.14], [42.375, 2.13], [42.3833, 2.1168]]
    nou('muntanya.html#ruta')
    pg.wait_for_function('() => window.planificaFins', timeout=30000)
    pg.locator('#ruta-dibuixa').click()
    pg.wait_for_selector('#ruta-mapa.rt-dibuixant', timeout=30000)
    pg.evaluate(posa, punts[:2])
    pg.evaluate("() => { location.hash = '#avui'; }")
    pg.evaluate(posa, punts)
    seu = pg.evaluate('() => RutaTraca.estat().hash')
    pg.reload()
    nom_ruta(pg, 'Ruta dibuixada', cap, 'dibuix després de recarregar')
    pg.evaluate('() => { window.VIU = 1; history.back(); }')
    pg.wait_for_timeout(1500)
    if not pg.evaluate('() => window.VIU') or pg.evaluate('() => [RutaTraca.estat().hash, location.hash]') != [seu, seu]:
        cap('després de recarregar la pàgina, «enrere» torna a un dibuix més vell')
    b.close()
    # Mòbil: es retoca el dibuix amb el mapa gran i es tanca. L'adreça torna a la d'abans i no s'ha de recarregar la pàgina
    b, pg = obre(p, base, 390, 844, cap)
    pg.goto(base + 'muntanya.html' + TRACA)
    nom_ruta(pg, 'Ruta dibuixada', cap, 'enllaç al mòbil')
    pg.locator('#ruta-dibuixa').click()
    pg.wait_for_selector('#ruta-mapa.rt-dibuixant.mg-pot', timeout=30000)
    pg.evaluate('() => { window.VIU = 1; }')
    pg.locator('#ruta-mapa .mg-obre').click()
    pg.wait_for_selector('#ruta-mapa.mapa-gran .mg-tanca')
    pg.evaluate("() => RutaTraca.posa([{ lat: 42.36, lon: 2.15 }, { lat: 42.3833, lon: 2.1168 }], { mode: 'recte' })")
    seu = pg.evaluate('() => RutaTraca.estat().hash')
    pg.locator('#ruta-mapa .mg-tanca').click()
    pg.wait_for_timeout(1500)
    if not pg.evaluate("() => window.VIU") or pg.evaluate('() => [RutaTraca.estat().hash, location.hash]') != [seu, seu]:
        cap('en tancar el mapa gran, el dibuix retocat es perd o l\'adreça no el porta')
    b.close()


SOCRATA = 'https://analisi.transparenciacatalunya.cat/resource/'


def respon(r, d):
    r.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps(d))


def xema(lectures, estacions, penjades=0):
    """Dades obertes de prova: lectures {codi: (cm, hores enrere)}; les primeres peticions de lectures es queden penjades."""
    vistes = []

    def fes(r):
        u = r.request.url
        if 'yqwd-vj5e' in u:
            return respon(r, [{'codi_estacio': c, 'nom_estacio': n, 'altitud': str(a), 'latitud': str(la), 'longitud': str(lo)} for c, n, a, la, lo in estacions])
        vistes.append(u)
        if len(vistes) <= penjades:
            return None
        ara, l = 1798279200, []   # 26-12-2026, 10:00 UTC (l'hora del navegador, obre())
        for c, (cm, h) in lectures.items():
            l += [{'codi_estacio': c, 'valor_lectura': str(cm), 'codi_estat': 'V', 'data_lectura': time.strftime('%Y-%m-%dT%H:%M:%S.000', time.gmtime(ara - 1800 * k - 3600 * h))} for k in range(48)]
        return respon(r, sorted(l, key=lambda x: x['data_lectura'], reverse='DESC' in u))
    return fes


def font_lenta(p, base, cap):
    """La primera petició de gruixos es queda penjada: s'hi insisteix i el gruix surt."""
    b, pg = obre(p, base, 390, 844, cap)
    pg.context.route(SOCRATA + '**', xema({'DG': (62, 1)}, [('DG', 'Núria (1.971 m)', 1971, 42.39957, 2.15439)], penjades=1))
    pg.goto(base + 'muntanya.html#puigmal')
    try:
        pg.wait_for_function("() => /62/.test(document.querySelector('#k-gruix').textContent)", timeout=19000)
    except Exception:
        cap('amb la primera petició penjada, el gruix no surt: ' + pg.locator('#k-gruix').inner_text())
    b.close()


def estacio(p, base, cap):
    """El gruix de la fitxa surt de l'estació que diria la pàgina del lloc: 1.900 m o més, no escombrada pel vent, la més propera, també d'Andorra."""
    vent = sorted(c for c, x in json.load(open(os.path.join(ARREL, 'dades', 'gruix_v6.json'), encoding='utf-8'))['est'].items() if x.get('vent'))
    codi = re.search(r'ESCOMBRADES = \[([^\]]*)\]', open(os.path.join(ARREL, 'muntanya.js'), encoding='utf-8').read())
    if not codi or sorted(re.findall(r"'(\w+)'", codi.group(1))) != vent:
        cap('les estacions escombrades pel vent de muntanya.js no són les de dades/gruix_v6.json (%s)' % vent)
    ara = 1798279200
    andorra = {'estacions': [{'codi': '99130099', 'nom': 'Prova d\'Andorra', 'alt': 2300, 'lat': 42.42, 'lon': 1.58, 'gruix': [[ara - 1800 * k, 77] for k in range(48, 0, -1)]}]}
    est = [('Z7', 'Escombrada', 2541, 42.38, 2.11), ('AA', 'Baixa', 1500, 42.38, 2.12), ('DG', 'Alta', 1971, 42.39957, 2.15439), ('ZC', 'Lluny', 2316, 42.42, 2.23)]
    lectures = {'Z7': (3, 1), 'AA': (5, 1), 'DG': (62, 1), 'ZC': (48, 1)}
    b, pg = obre(p, base, 1280, 900, cap)
    for id_, lect, cm in (('puigmal', lectures, '62'), ('puigmal', dict(lectures, DG=(62, 7)), '48'), ('ref-estanys-pera', lectures, '77')):
        pg.context.unroute(SOCRATA + '**')
        pg.context.route(SOCRATA + '**', xema(lect, est))
        pg.context.route('**/andorra-ara/estacions.json*', lambda r: respon(r, andorra))
        pg.goto('about:blank')
        pg.goto(base + 'muntanya.html#' + id_)
        try:
            pg.wait_for_function("(v) => document.querySelector('#k-gruix').textContent.replace(/\\D/g, '') === v", arg=cm, timeout=15000)
        except Exception:
            cap('%s: el gruix ha de ser %s cm i surt «%s» (%s)' % (id_, cm, pg.locator('#k-gruix').inner_text(), pg.locator('#k-gruix-d').inner_text()))
    # El fitxer d'Andorra es queda penjat: no fa esperar, i quan arriba s'hi compta
    aturat = []
    pg.context.route('**/andorra-ara/estacions.json*', lambda r: aturat.append(r))
    pg.context.route(SOCRATA + '**', xema({'ZA': (33, 1)}, [('ZA', 'Una altra', 2300, 42.45, 1.72)]))
    pg.goto('about:blank')
    pg.goto(base + 'muntanya.html#ref-estanys-pera')
    xifra = "(v) => document.querySelector('#k-gruix').textContent.replace(/\\D/g, '') === v"
    try:
        pg.wait_for_function(xifra, arg='33', timeout=12000)
        for r in aturat:
            respon(r, andorra)
        pg.wait_for_function(xifra, arg='77', timeout=10000)
    except Exception:
        cap('amb el fitxer d\'Andorra penjat, el gruix no surt a temps o no es corregeix: «%s»' % pg.locator('#k-gruix').inner_text())
    b.close()


def butlleti(p, base, cap):
    """El text del butlletí es veu sencer, sense una finestreta que es mogui a part."""
    z = {'nom_zona': 'Ter-Freser', 'grau_perill_primari': '3', 'databutlleti': '2026-12-26', 'datavalidesabutlleti': '2026-12-28', 'problems': [{'tipus_situacio': 'Neu ventada'}],
         **{k: 'Plaques de vent als vessants obacs per damunt dels 2.200 m. ' * 8 for k in ('perill_text', 'text_estat_mantell', 'text_distribucio', 'text_tendencia')}}
    for w, h in ((390, 844), (1440, 900)):
        b, pg = obre(p, base, w, h, cap)
        pg.context.route('https://bpa.icgc.cat/**', lambda r: respon(r, [dict(z, nom_zona=n) for n in ('Ter-Freser', 'Aran', 'Ribagorçana', 'Pallaresa', 'Perafita-Puigpedrós', 'Cadí-Moixeró', 'Prepirineu')]))
        pg.goto(base + 'muntanya.html#puigmal')
        pg.wait_for_function("() => window.MuntanyaAPI && window.L", timeout=30000)
        pg.keyboard.press('Shift')
        pg.locator('#allaus').scroll_into_view_if_needed()
        pg.wait_for_selector('.m-bpa-text', timeout=30000)
        a = pg.evaluate("() => { const t = document.querySelector('.m-bpa-text'); return [t.clientHeight, t.scrollHeight, document.documentElement.scrollWidth - innerWidth]; }")
        if a[1] > a[0] + 1 or a[2] > 0:
            cap('a %d px, del text del butlletí es veuen %d px de %d (i %d px de desplaçament lateral)' % (w, a[0], a[1], a[2]))
        b.close()
    # En un portàtil, el text de la zona queda sota el mapa: en tocar-ne una s'ha de veure que ha canviat
    b, pg = obre(p, base, 1366, 768, cap)
    pg.context.route('https://bpa.icgc.cat/**', lambda r: respon(r, [dict(z, nom_zona=n) for n in ('Ter-Freser', 'Aran', 'Ribagorçana', 'Pallaresa', 'Perafita-Puigpedrós', 'Cadí-Moixeró', 'Prepirineu')]))
    pg.goto(base + 'muntanya.html#allaus')
    pg.wait_for_selector('#al-mapa path.leaflet-interactive', timeout=30000)
    pg.keyboard.press('Shift')
    pg.evaluate("() => document.querySelector('#al-mapa').scrollIntoView({ block: 'center' })")
    pg.wait_for_timeout(800)
    abans = pg.locator('#al-zona-t').inner_text()
    for k in range(pg.locator('#al-mapa path.leaflet-interactive').count()):
        pg.locator('#al-mapa path.leaflet-interactive').nth(k).click()
        if pg.locator('#al-zona-t').inner_text() != abans:
            break
    pg.wait_for_timeout(500)
    y, nom = pg.evaluate("() => [Math.round(document.querySelector('#al-zona-t').getBoundingClientRect().top), document.querySelector('#al-zona-t').textContent]")
    if nom == abans or not 0 <= y <= 700:
        cap('en tocar una zona del mapa d\'allaus, el seu nom (%s, abans %s) queda a %d px, fora de la pantalla' % (nom, abans, y))
    b.close()


GPS = """() => { const ws = {}; let n = 0; window.__ult = null;
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { clearWatch(i) { delete ws[i]; }, getCurrentPosition(ok, ko) { __ult ? ok(__ult) : ko({ code: 3 }); },
    watchPosition(ok, ko) { ws[++n] = ok; window.__perd = () => ko({ code: 2 }); window.__nega = () => ko({ code: 1 }); if (__ult) { setTimeout(() => ok(__ult), 0); } return n; } } });
  window.__gps = (lat, lon, acc, alt) => { __ult = { coords: { latitude: lat, longitude: lon, accuracy: acc, altitude: alt, altitudeAccuracy: null, heading: null, speed: null }, timestamp: Date.now() }; Object.values(ws).forEach((ok) => ok(__ult)); }; }"""


def desada(p, base, cap):
    """Mòbil: una sortida desada, oberta sense cobertura quan ja ha sortit una imatge més nova."""
    b, pg = obre(p, base, 390, 844, cap)
    c = pg.context
    c.add_init_script('(' + GPS + ')()')
    pg.goto(base + 'muntanya.html?gpx=puigmal-nuria#ruta')
    if not nom_ruta(pg, 'Puigmal', cap, 'ruta per desar', 30000):
        return
    pg.evaluate("() => document.querySelector('#ruta-desa').click()")
    pg.wait_for_function("() => /✓/.test(document.querySelector('#ruta-desa').textContent) || document.querySelector('#ruta-res .sortida-avis')", timeout=60000)
    s = json.loads(pg.evaluate('() => localStorage.sortides') or '[]')
    if not s:
        cap('la ruta no es desa: ' + pg.locator('#ruta-res .sortida-avis').inner_text())
        return
    enganxat = [k for k, v in s[0].get('xifres', {}).items() if isinstance(v, str) and re.search(r'[a-zà-ú][A-ZÀ-Ú]', v)] if isinstance(s[0].get('xifres'), dict) else \
        [x for x in s[0].get('xifres') or [] if re.search(r'[a-zà-ú)][A-ZÀ-Ú]|Calcula-ho', json.dumps(x, ensure_ascii=False))]
    if enganxat:
        cap('la sortida desada porta frases enganxades o el text d\'un botó: %s' % enganxat)
    oest = "() => Punt.info(42.45, 1.4, () => ({ mapa: JSON.parse(localStorage.sortides)[0].mapa, cau: 'sortides' })).then((o) => [o.zona, o.data])"   # Pallaresa
    def data_oest(quan):
        z, d = pg.evaluate(oest)
        if d != '2026-12-15':
            cap('%s, a %s el mapa desat és de la imatge del 15 i diu %s' % (quan, z, d))
    data_oest('acabada de desar')
    # La imatge nova: un altre número de versió, i la xarxa que ja no dona la neu
    nova = json.loads(json.dumps(ACTUAL))
    nova['est']['data'] = nova['est']['mapa']['data'] = '2026-12-29'
    nova['est']['mapa']['v'] = nova['mapa']['v'] = '2026-12-29-prova'
    c.route('**/dades/actual.json*', lambda r: respon(r, nova))
    c.route('**/*v=2026-12-*', lambda r: r.abort())
    pg.goto(base + 'sortida.html')
    pg.locator('.s-obre').first.click()
    pg.locator('#s-onsoc').click()
    q = s[0]['punts'][round(len(s[0]['punts']) * .6)]
    pg.evaluate('([a, b, c]) => __gps(a, b, 8, c)', q[:3])
    try:
        pg.wait_for_function("() => /neu/.test(document.querySelector('#s-relleu').textContent)", timeout=15000)
    except Exception:
        pass
    t = pg.locator('#s-gps').inner_text()
    if 'sense dades de neu' in t or 'neu' not in t or '24 ' not in t:
        cap('la sortida desada no dona la neu del mapa desat: ' + ' '.join(t.split()))
    data_oest('amb una imatge més nova publicada')
    pg.locator('#s-mode').click()
    pg.wait_for_timeout(800)
    alt = pg.locator('#ms-alt').inner_text()
    if re.sub(r'\D', '', alt) != str(round(q[2])):
        cap('el «Mode sortida» s\'obre amb l\'altitud «%s» i ha de dir %d m' % (alt, q[2]))
    # Una posició amb 2 km d'error no diu on ets
    pg.evaluate('([a, b, c]) => __gps(a, b, 2000, c)', q[:3])
    pg.wait_for_timeout(800)
    km, avis = pg.evaluate("() => [document.querySelector('#ms-km').textContent, document.querySelector('#ms-avis').textContent]")
    if re.search(r'\d', km) or 'imprecisa' not in avis:
        cap('amb 2 km d\'error, el «Mode sortida» encara dona quilòmetres (%s): %s' % (km, avis))
    # En sortir de les zones, la cota de neu de la zona d'on es ve no s'hi queda
    cotes = []
    for la, lo, alt in ((42.45, 1.56, 2100), (42.55, 1.55, 1300)):
        pg.evaluate('([a, b, c]) => __gps(a, b, 8, c)', [la, lo, alt])
        pg.wait_for_timeout(1200)
        cotes.append(pg.locator('#ms-cota-d').inner_text())
    if not cotes[0] or cotes[1]:
        cap('en passar de Perafita a Andorra, la cota de neu del «Mode sortida» és «%s» i després «%s»' % tuple(cotes))
    # Sense senyal: es diu de quan és la posició, també en tornar a obrir la sortida i el «Mode sortida»; amb el GPS aturat, res
    pg.evaluate("() => __perd()")
    e1 = pg.locator('#ms-estat').inner_text()
    pg.locator('.ms-tanca').click()
    pg.locator('.s-obre').first.click()
    pg.wait_for_timeout(500)
    t = pg.locator('#s-gps').inner_text()
    pg.locator('#s-mode').click()
    pg.wait_for_timeout(500)
    e2 = pg.locator('#ms-estat').inner_text()
    if not all('última posició' in x for x in (e1, t, e2)):
        cap('sense senyal, l\'última posició passa per l\'actual: %s' % [e1, ' '.join(t.split()), e2])
    pg.locator('.ms-tanca').click()
    pg.locator('#s-onsoc').click()   # l'atura
    pg.evaluate('() => { window.__ult = null; }')
    pg.locator('#s-onsoc').click()   # i es torna a engegar, encara sense posició
    pg.locator('.s-obre').first.click()
    pg.wait_for_timeout(500)
    t = pg.locator('#s-gps').inner_text()
    if 'Buscant' not in t:
        cap('amb el GPS acabat d\'engegar, la sortida ensenya la posició d\'abans: ' + ' '.join(t.split()))
    # Sense permís d'ubicació i, quan ja s'ha donat, «Buscant» (en un mòbil que no pot tenir la pantalla encesa)
    pg.evaluate('() => { delete Navigator.prototype.wakeLock; }')
    pg.locator('#s-mode').click()
    pg.evaluate('() => __nega()')
    e1 = pg.locator('#ms-estat').inner_text()
    pg.locator('.ms-tanca').click()
    pg.locator('#s-mode').click()
    pg.wait_for_timeout(500)
    e2 = pg.locator('#ms-estat').inner_text()
    if 'permís' not in e1 or 'Buscant' not in e2:
        cap('sense permís el «Mode sortida» diu «%s» i, quan ja en té, «%s»' % (e1, e2))
    b.close()


def main():
    srv = Servidor(('127.0.0.1', 0), functools.partial(Silenci, directory=ARREL))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = 'http://127.0.0.1:%d/' % srv.server_address[1]

    def fes(cas):
        errors = []
        try:
            with sync_playwright() as p:
                cas(p, base, errors.append)
        except Exception as e:
            errors.append('no s\'ha pogut provar: ' + str(e)[:300])
        return cas.__name__, errors
    mal = 0
    with concurrent.futures.ThreadPoolExecutor(4) as ex:
        for nom, errors in ex.map(fes, [c for c in (ruta, gran, desada, desti, curses, enllacos, reoberts, tornada, lent, cerca, compartida, dates, font_lenta, estacio, butlleti) if len(sys.argv) < 2 or c.__name__ in sys.argv[1:]]):
            print(('ERROR ' if errors else 'ok    ') + nom)
            for e in errors:
                print('      ' + e)
            mal += len(errors)
    sys.exit(1 if mal else 0)


main()
