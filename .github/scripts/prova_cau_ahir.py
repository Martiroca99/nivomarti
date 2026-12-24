#!/usr/bin/env python3
"""Qui torna al web amb l'app ja instal·lada i la memòria cau d'ahir ha de rebre les dades refetes.

El 23 de desembre de 2026 es van refer els mapes d'Andorra, l'Aragó i Catalunya Nord amb la mateixa data. L'adreça no
canviava (…/mapa_neu.jpg?v=data) i el service worker donava per immutable tot el que porta ?v=: els mòbils que ja tenien
la imatge vella no la tornaven a demanar mai, i amb un navegador net no es veia.

Aquí el servidor refà una imatge i un JSON de cada carpeta de dades (les de les regions es busquen soles, també les futures)
sense canviar-ne l'adreça, amb la cau HTTP de 10 minuts de GitHub Pages, i es torna a entrar:
  - a l'ordinador, surt la versió nova a la primera;
  - a l'app, surt la desada de seguida, la pàgina rep l'avís «dades-noves» i la petició següent ja dona la nova;
  - qui ve de la versió anterior de sw.js, amb la còpia vella a neu-estatic-…, també acaba amb la nova;
  - si un servidor de GitHub Pages encara té la publicació anterior (Last-Modified més antiga), el seu CSS o JS no es desa
    per sempre amb el ?v= nou, i les seves dades no substitueixen les desades, que són més noves;
  - just després d'una publicació ja es tenen tots els fitxers menys comu.js: encara que arribi l'últim, la portada surt sencera
    (el 23-12-2026 deia «No s'han pogut carregar les dades d'avui» fins que es tornava a obrir);
  - si la versió nova de sw.js entra mentre la pàgina és oberta, la recàrrega ja ho porta tot de la xarxa.

python3 .github/scripts/prova_cau_ahir.py   (cal: pip install playwright && playwright install chromium)
"""
import datetime as dt
import functools
import glob
import http.server
import json
import os
import re
import sys
import threading

from playwright.sync_api import sync_playwright

ARREL = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
CARPETES = ['dades'] + sorted(os.path.relpath(d, ARREL) for d in glob.glob(os.path.join(ARREL, '*', 'dades')))
FITXERS = ['%s/%s?v=2026-12-20' % (d, f) for d in CARPETES for f in ('mapa_neu.jpg', 'mapa_neu_capa.png', 'actual.json')]
FITXERS += [d + '/timelapse/setmana.webp' for d in CARPETES]   # timelapse.js demana els mapes setmanals sense ?v=
ESTAT = {'cos': b'"vell"', 'js': None, 'sw': ''}   # js: (cos, publicació); sw: text afegit a sw.js perquè sembli una versió nova
COMU = threading.Event()   # tancat, el servidor reté comu.js
COMU.set()
VELLA, NOVA = 'Tue, 22 Dec 2026 20:00:00 GMT', 'Wed, 23 Dec 2026 20:00:00 GMT'
PAGINA = b'<!doctype html><title>prova</title><script>window.rebuts = []; navigator.serviceWorker.addEventListener("message", (e) => rebuts.push(e.data.tipus)); navigator.serviceWorker.startMessages();</script>'
REGISTRA = """() => new Promise((ok) => {
  const c = () => navigator.serviceWorker.controller && navigator.serviceWorker.controller.state === 'activated' && ok();
  navigator.serviceWorker.addEventListener('controllerchange', () => setInterval(c, 50)); setInterval(c, 50);
  navigator.serviceWorker.register('sw.js'); })"""
DEMANA = """(fs) => Promise.all(fs.map((f) => fetch(f).then((r) => r.text()).then((t) => [f, t])))
  .then((x) => Object.fromEntries(x))"""
SEMBRA = """async (fs) => { for (const f of fs) for (const c of ['neu-estatic-v0', 'neu-dades-v0']) {
  await (await caches.open(c)).put(f, new Response('"vell"')); } }"""


class Servidor(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        cami = self.path.split('?')[0].lstrip('/')
        cos = PAGINA if cami == 'prova-cau.html' else ESTAT['cos'] if any(cami == f.split('?')[0] for f in FITXERS) else None
        if cami.endswith('comu.js'):
            COMU.wait(20)
        pub = ESTAT.get('pub')
        if cami == 'prova-cau.js':
            cos, pub = ESTAT['js']
        if cami == 'sw.js' and ESTAT['sw']:
            with open(os.path.join(ARREL, 'sw.js'), encoding='utf-8') as f:
                cos = re.sub(r"var VERSIO = '\w+'", "var VERSIO = '%s'" % ESTAT['sw'], f.read()).encode()
        if cos is None:
            return super().do_GET()
        self.send_response(200)
        if pub:
            self.send_header('Last-Modified', NOVA if cos is PAGINA else pub)
        self.send_header('Content-Type', 'text/html' if cos is PAGINA else 'text/javascript' if cami.endswith('.js') else 'application/octet-stream')
        self.send_header('Cache-Control', 'max-age=600')
        self.send_header('Content-Length', str(len(cos)))
        self.end_headers()
        self.wfile.write(cos)


def cas(br, base, nom, app, sembra):
    problemes = []
    ctx = br.new_context()
    p = ctx.new_page()
    p.goto(base + 'prova-cau.html')
    if sembra:
        p.evaluate(SEMBRA, FITXERS)
    ESTAT['cos'] = b'"vell"'
    p.evaluate(REGISTRA)
    p.evaluate("(si) => navigator.serviceWorker.controller.postMessage({ tipus: 'mode-app', si })", app)
    if not sembra:   # ahir
        p.evaluate(DEMANA, FITXERS)
        p.wait_for_timeout(500)
    ESTAT['cos'] = b'"nou"'   # el servidor refa les dades amb la mateixa adreça
    p.goto(base + 'prova-cau.html')   # avui
    dades = p.evaluate(DEMANA, FITXERS)
    # Si sw.js acaba de canviar de versió, l'app ja porta les noves a la primera i no cal cap avís
    if app and not (sembra and all(t == '"nou"' for t in dades.values())):
        try:
            p.wait_for_function("rebuts.includes('dades-noves')", timeout=8000)
        except Exception:
            problemes.append('%s: la pàgina no rep cap avís que hi ha dades noves' % nom)
        p.wait_for_timeout(1000)
        dades = p.evaluate(DEMANA, FITXERS)
    velles = [f for f, t in dades.items() if t != '"nou"']
    if velles:
        problemes.append('%s: es queda la còpia vella de %s' % (nom, ', '.join(velles)))
    ctx.close()
    return problemes


LLEGEIX = "(f) => fetch(f).then((r) => r.text())"


def servidor_endarrerit(br, base):
    # La pàgina ja és de la publicació nova, però el JS i les dades vénen d'un servidor que encara té l'anterior
    problemes = []
    ctx = br.new_context()
    p = ctx.new_page()
    ESTAT.update(cos=b'"nou"', js=(b'vell', VELLA), pub=NOVA)
    p.goto(base + 'prova-cau.html')
    p.evaluate(REGISTRA)
    p.evaluate("navigator.serviceWorker.controller.postMessage({ tipus: 'mode-app', si: true })")
    p.goto(base + 'prova-cau.html')
    p.evaluate(LLEGEIX, 'prova-cau.js?v=2')
    p.evaluate(LLEGEIX, 'dades/actual.json')
    p.wait_for_timeout(500)
    if not p.evaluate("(f) => caches.match(f).then((r) => !!r)", 'prova-cau.js?v=2'):
        problemes.append('servidor endarrerit: el JS no queda desat i sense cobertura la pàgina no funcionaria')
    ESTAT.update(cos=b'"vell"', js=(b'nou', NOVA), pub=VELLA)
    if p.evaluate(LLEGEIX, 'prova-cau.js?v=2') != 'nou':
        problemes.append('servidor endarrerit: el JS de la publicació anterior es queda desat per sempre amb el ?v= nou')
    p.evaluate(LLEGEIX, 'dades/actual.json')
    p.wait_for_timeout(500)
    ESTAT['pub'] = None
    if p.evaluate("(f) => caches.match(f).then((r) => r.text())", 'dades/actual.json') != '"nou"':
        problemes.append('servidor endarrerit: unes dades de la publicació anterior substitueixen les desades')
    ctx.close()
    return problemes


def versio_nova_oberta(br, base):
    # La versió nova de sw.js entra amb la pàgina oberta: la recàrrega que ve no pot barrejar la pàgina nova amb dades desades
    ctx = br.new_context()
    p = ctx.new_page()
    ESTAT.update(cos=b'"vell"', js=(b'x', NOVA), pub=None, sw='')
    p.goto(base + 'prova-cau.html')
    p.evaluate(REGISTRA)
    p.evaluate("navigator.serviceWorker.controller.postMessage({ tipus: 'mode-app', si: true })")
    p.evaluate(DEMANA, FITXERS)
    p.wait_for_timeout(500)
    ESTAT.update(cos=b'"nou"', sw='vprova')
    p.evaluate("""() => new Promise((ok) => { navigator.serviceWorker.addEventListener('controllerchange', ok);
      navigator.serviceWorker.getRegistration().then((r) => r.update()); })""")
    p.goto(base + 'prova-cau.html')
    velles = [f for f, t in p.evaluate(DEMANA, FITXERS).items() if t != '"nou"']
    ESTAT['sw'] = ''
    ctx.close()
    return ['versió nova de sw.js amb la pàgina oberta: la recàrrega barreja dades desades (%s)' % ', '.join(velles[:3])] if velles else []


def comu_tard(br, base):
    problemes = []
    ESTAT.update(cos=None, pub=None)   # les dades de debò
    ctx = br.new_context(service_workers='block', viewport={'width': 390, 'height': 800})
    # Una lectura de fa una hora a cada estació: el gruix d'«Observació en directe» no pot dependre de la xarxa de la prova
    fa1h = (dt.datetime.now(dt.timezone.utc) - dt.timedelta(hours=1)).strftime('%Y-%m-%dT%H:00:00.000')
    ctx.route('**/resource/nzvn-apee.json*', lambda r: r.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'},
                                                                 body=json.dumps([{'data_lectura': fa1h, 'valor_lectura': '50', 'codi_estat': 'V'}])))
    for pag in ['index.html'] + [os.path.dirname(d) + '/index.html' for d in CARPETES if '/' in d]:
        p, errors = ctx.new_page(), []
        p.on('pageerror', lambda e: errors.append(str(e)))
        COMU.clear()   # el servidor reté comu.js
        try:
            p.goto(base + pag, wait_until='commit')
            try:
                p.wait_for_function('window.Chart && window.L', timeout=6000)   # tota la resta ja hi és
            except Exception:
                pass   # les regions esperen comu.js abans de demanar el mapa i els gràfics
            p.wait_for_timeout(1500)
        finally:
            COMU.set()
        try:
            p.wait_for_selector('#mapa-int .leaflet-pane', state='attached', timeout=15000)
        except Exception:
            errors.append('no surt el mapa')
        p.wait_for_timeout(500)
        if p.query_selector('#g-ara') and '50' not in p.text_content('#g-ara'):
            errors.append('el gruix d\'«Observació en directe» no surt: «%s»' % p.text_content('#g-ara-d'))
        if errors or p.query_selector('.estat-error'):
            problemes.append('%s amb comu.js arribant l\'últim: %s' % (pag, '; '.join(errors) or 'avís d\'error a la portada'))
        p.close()
    ctx.close()
    return problemes


def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Servidor, directory=ARREL))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = 'http://127.0.0.1:%d/' % srv.server_address[1]
    problemes = []
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None)
        for nom, app, sembra in (('ordinador', False, False), ('app', True, False),
                                 ('ordinador amb el sw.js anterior', False, True), ('app amb el sw.js anterior', True, True)):
            problemes += cas(br, base, nom, app, sembra)
        problemes += servidor_endarrerit(br, base) + versio_nova_oberta(br, base) + comu_tard(br, base)
        br.close()
    if problemes:
        print('\n'.join('ERROR  ' + x for x in problemes))
        sys.exit(1)
    print('ok     memòria cau d\'ahir: %d fitxers de %d carpetes de dades es renoven' % (len(FITXERS), len(CARPETES)))


if __name__ == '__main__':
    main()
