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
if not ACTUAL.get('est') or ZONA not in ACTUAL['est']['zones']:
    ACTUAL['est'] = {'data': '', 'zones': {ZONA: ACTUAL['zones'][ZONA]}, 'mapa': ACTUAL['mapa']}
ACTUAL['est']['data'] = '2026-12-24'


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
        pg.wait_for_function("(nom) => { const e = document.querySelector('.rosa-nival .peu'); return document.querySelector('#al-zona-t').textContent === nom && e && /24 de? ?des/.test(e.textContent); }", arg=ZONA, timeout=8000)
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
        for nom, errors in ex.map(fes, [c for c in (ruta, gran, desti, tornada, lent, cerca, compartida, dates) if len(sys.argv) < 2 or c.__name__ in sys.argv[1:]]):
            print(('ERROR ' if errors else 'ok    ') + nom)
            for e in errors:
                print('      ' + e)
            mal += len(errors)
    sys.exit(1 if mal else 0)


main()
