#!/usr/bin/env python3
"""Sense cobertura i de nit, al mòbil: el que ha de continuar anant quan no hi ha xarxa o és fosc.

  - Clima, sense connexió i sense haver-la oberta mai, té totes les dades dels gràfics (sw.js, 'desa-estat') i cap
    selector buit a la vista; tampoc no hi falta el cercador, encara que la xarxa es perdi abans que el navegador hagi estat
    lliure per baixar-lo (el 30-12-2026 fallava segons la pressa del servidor de proves);
  - el relleu dels mapes es demana un sol cop: després surt de la còpia desada, amb xarxa o sense, i no ocupa el lloc
    de la resta de dades;
  - offline.html té la mateixa barra de pestanyes i el mateix full «Més» que la resta de l'app (noms i icones de comu.js);
  - el planificador de rutes pinta els camins d'OSM i, en mode fosc, enfosqueix el mapa topogràfic;
  - tots els mapes amb el topogràfic (fitxes, simulador, Hidrologia…) són foscos de nit i clars de dia i en imprimir, i el
    «Mode sortida», que ja l'enfosqueix sencer, no ho fa dues vegades.

python3 .github/scripts/prova_sense_xarxa.py   (cal: pip install playwright && playwright install chromium)
"""
import functools
import http.server
import os
import sys
import threading

from playwright.sync_api import sync_playwright

ARREL = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
MOBIL = {'viewport': {'width': 390, 'height': 844}, 'has_touch': True, 'is_mobile': True, 'locale': 'ca-ES'}
INICI = "try { sessionStorage.setItem('portada-vista', '1'); localStorage.setItem('app-avis', 'no'); } catch (e) {}"
# Les fotos Landsat (uns 0,5 MB cada parella) no es desen a propòsit: el bloc ensenya l'avís
SENSE_DESAR = ('img/landsat/',)
DESA = """() => new Promise((ok, ko) => {
  navigator.serviceWorker.addEventListener('message', (e) => { if (e.data.tipus === 'estat-desat') { ok(); } });
  navigator.serviceWorker.controller.postMessage({ tipus: 'desa-estat', llengua: '' });
  setTimeout(() => ko(new Error('desa-estat no ha acabat')), 60000);
})"""
MENU = """(sel) => [...document.querySelectorAll(sel)].map((e) => {
  const s = e.querySelector('svg'), t = [...e.children].filter((x) => x.tagName === 'SPAN' && !x.querySelector('svg')).pop();
  return t.textContent.trim() + '|' + s.innerHTML; })"""


PECA = 'dades/relleu/fi/12_2055_1510.bin'
DESATS = """async (peca) => { const r = []; for (const n of await caches.keys()) {
  if ((await (await caches.open(n)).keys()).some((q) => q.url.endsWith(peca))) { r.push(n.replace(/-[^-]+$/, '')); } } return r; }"""


class Silenci(http.server.SimpleHTTPRequestHandler):
    demanats = []

    def log_request(self, *a):
        self.demanats.append(self.path)

    def log_message(self, *a):
        pass


def clima(ctx, base, problemes):
    p = ctx.new_page()
    # A la portada, el navegador no està mai lliure: comu.js no hi arriba a baixar el cercador, i l'ha de desar sw.js
    p.add_init_script("if (!/clima/.test(location.pathname)) { window.requestIdleCallback = () => 0; }")
    p.goto(base, wait_until='load')
    p.wait_for_function('navigator.serviceWorker && navigator.serviceWorker.controller', timeout=30000)
    p.evaluate(DESA)
    ctx.set_offline(True)
    falten = set()
    p.on('requestfailed', lambda r: falten.add(r.url[len(base):]) if r.url.startswith(base) else None)
    p.goto(base + 'clima.html', wait_until='load')
    p.evaluate("""async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += 600) {
      scrollTo({ top: y, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 120)); } }""")
    p.wait_for_timeout(2500)
    no_hi_son = sorted(f for f in falten if not f.startswith(SENSE_DESAR))
    if no_hi_son:
        problemes.append('clima.html sense connexió: no són desats %s' % ', '.join(no_hi_son[:6]))
    buits = p.evaluate("[...document.querySelectorAll('select')].filter((s) => s.offsetParent && !s.options.length).map((s) => s.id)")
    if buits:
        problemes.append('clima.html sense connexió: selectors buits %s' % ', '.join(buits))
    # El cercador s'obre i troba un lloc: hi són el programa (cerca.js) i l'índex (dades/cerca.json)
    p.evaluate('window.obreCerca()')
    try:
        p.locator('.cr-caixa input').fill('amitges', timeout=5000)
        p.wait_for_selector('.cr-caixa a[href*="refugis/amitges"]', timeout=5000)
    except Exception:
        problemes.append('clima.html sense connexió: el cercador no troba el refugi d\'Amitges')
    ctx.set_offline(False)


def relleu(ctx, base, problemes):
    p = ctx.new_page()
    p.goto(base + 'offline.html', wait_until='load')
    p.wait_for_function('navigator.serviceWorker && navigator.serviceWorker.controller', timeout=30000)
    mida = '(u) => fetch(u).then((r) => r.arrayBuffer()).then((b) => b.byteLength, () => 0)'
    bytes_ = [p.evaluate(mida, base + PECA)]
    try:
        p.wait_for_function('(peca) => caches.match(new URL(peca, location).href).then((r) => !!r)', arg=PECA, timeout=5000)
    except Exception:
        problemes.append('relleu: la peça baixada no queda desada')
    bytes_.append(p.evaluate(mida, base + PECA))
    ctx.set_offline(True)
    bytes_.append(p.evaluate(mida, base + PECA))
    ctx.set_offline(False)
    cops, on = sum(PECA in x for x in Silenci.demanats), p.evaluate(DESATS, PECA)
    if set(bytes_) != {os.path.getsize(os.path.join(ARREL, PECA))} or cops != 1 or on != ['neu-relleu']:
        problemes.append('relleu: demanat %d cops en comptes d\'un, octets rebuts %s (amb xarxa, desat i sense xarxa), desat a %s' % (cops, bytes_, on))


def menu(ctx, base, problemes):
    with open(os.path.join(ARREL, 'offline.html'), encoding='utf-8') as fh:
        html = fh.read()
    for l in ('', 'es/', 'en/'):
        p = ctx.new_page()
        p.goto(base + l + 'validacio.html', wait_until='load')
        p.click('.barra-app .ba-mes')
        app = p.evaluate(MENU, '.barra-app a, .barra-app button') + p.evaluate(MENU, '.fa-graella a')
        p.close()
        q = ctx.new_page()
        q.route('**/validacio.html', lambda r: r.fulfill(body=html, content_type='text/html'))
        q.goto(base + l + 'validacio.html', wait_until='load')
        fora = q.evaluate(MENU, '.barra-app a, .barra-app button') + q.evaluate(MENU, '.graella a')
        q.close()
        if len(app) != 14 or app != fora:
            dif = [(a.split('|')[0], b.split('|')[0]) for a, b in zip(app, fora) if a != b]
            problemes.append('offline.html (%s): la barra o el full «Més» no són com els de comu.js: %s' % (l or 'ca', dif or (len(app), len(fora))))


def planificador(br, base, problemes):
    for esquema in ('dark', 'light'):
        ctx = br.new_context(service_workers='block', color_scheme=esquema, **MOBIL)
        ctx.add_init_script(INICI)
        ctx.add_init_script("""const i = setInterval(() => { if (window.L && !L.vist) { L.vist = 1;
          L.Map.addInitHook(function () { (window.mapes = window.mapes || []).push(this); }); } }, 5);""")
        ctx.route(lambda u: not u.startswith(base), lambda r: r.abort())
        p = ctx.new_page()
        p.goto(base + 'muntanya.html#ruta', wait_until='load')
        p.evaluate("document.getElementById('ruta-mapa').scrollIntoView()")
        p.wait_for_selector('#ruta-mapa .leaflet-control-layers', state='attached')
        p.evaluate("""() => { mapes.find((m) => m.getContainer().id === 'ruta-mapa').setView([42.4, 2.155], 14, { animate: false });
          [...document.querySelectorAll('#ruta-mapa .leaflet-control-layers-overlays label')].find((l) => /Camins/.test(l.textContent)).querySelector('input').click(); }""")
        try:
            p.wait_for_function("""() => [...document.querySelectorAll('#ruta-mapa .capa-camins canvas')].some((c) =>
              c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((x) => x))""", timeout=15000)
        except Exception:
            problemes.append('planificador (%s): la capa «Camins (OSM)» no pinta res a la vall de Núria' % esquema)
        filtre = p.evaluate("""() => { const c = document.createElement('canvas'); c.className = 'leaflet-tile topo-net';
          document.querySelector('#ruta-mapa .leaflet-tile-pane').appendChild(c); return getComputedStyle(c).filter; }""")
        if ('invert' in filtre) != (esquema == 'dark'):
            problemes.append('planificador (%s): filtre del mapa topogràfic «%s»' % (esquema, filtre))
        ctx.close()


FILTRE = """(sel) => { const m = document.querySelector(sel); if (!m) { return null; }
  const caixa = m.querySelector('.leaflet-tile-pane') || m, i = document.createElement('img');
  i.className = 'leaflet-tile'; i.setAttribute('src', 'x/topografic/x.png'); caixa.appendChild(i);
  const f = getComputedStyle(i).filter; i.remove(); return f; }"""
MAPES = (('muntanya.html#pica-estats', ('#m-mapa', '#f-mapa', '#sim-mapa', '#al-mapa')), ('cims/pedraforca.html', ('#ll-mapa',)),
         ('hidrologia.html', ('#c-mapa',)), ('sortida.html', ('body',)), ('index.html', ('#dd-foto',)))


def mapes_de_nit(br, base, problemes):
    # (tema del sistema, tema triat al web, mitjà, ha de ser fosc)
    for esquema, tema, mitja, fosc in (('dark', '', 'screen', True), ('light', 'fosc', 'screen', True), ('light', '', 'screen', False),
                                       ('dark', 'clar', 'screen', False), ('dark', '', 'print', False)):
        ctx = br.new_context(service_workers='block', color_scheme=esquema, **MOBIL)
        ctx.add_init_script(INICI)
        ctx.route(lambda u: not u.startswith(base), lambda r: r.abort())
        p = ctx.new_page()
        for pagina, mapes in MAPES:
            p.goto(base + pagina, wait_until='load')
            p.evaluate("(t) => { if (t) { document.documentElement.dataset.tema = t; } else { delete document.documentElement.dataset.tema; } }", tema)
            p.emulate_media(media=mitja)
            for sel in mapes:
                f = p.evaluate(FILTRE, sel)
                if f is None or ('invert' in f) != fosc:
                    problemes.append('%s %s (sistema %s, tema «%s», %s): filtre del topogràfic «%s»' % (pagina, sel, esquema, tema, mitja, f))
                if sel == '#ll-mapa':   # els noms sota la neu: es barreja amb el fons, i no el tapa
                    try:
                        p.evaluate("document.getElementById('ll-mapa').scrollIntoView()")
                        p.wait_for_selector('#ll-mapa .leaflet-neu-noms-pane', state='attached', timeout=15000)
                        b = p.evaluate("getComputedStyle(document.querySelector('#ll-mapa .leaflet-neu-noms-pane')).mixBlendMode")
                    except Exception:
                        b = 'no hi és'
                    if b != ('screen' if fosc else 'multiply'):
                        problemes.append('%s (sistema %s, tema «%s», %s): barreja de la neu amb el mapa «%s»' % (pagina, esquema, tema, mitja, b))
            p.emulate_media(media='screen')
        p.goto(base + 'sortida.html', wait_until='load')
        p.evaluate("""() => { const d = document.createElement('div'); d.className = 'ms-mapa'; d.innerHTML = '<div class="leaflet-container"><div class="leaflet-tile-pane"></div></div>';
          document.body.appendChild(d); }""")
        f = p.evaluate(FILTRE, '.ms-mapa')
        if 'invert' in f:
            problemes.append('Mode sortida (%s): el mapa es fosqueja dues vegades i torna a ser clar' % esquema)
        ctx.close()


def main():
    srv = http.server.ThreadingHTTPServer(('localhost', 0), functools.partial(Silenci, directory=ARREL))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = 'http://localhost:%d/' % srv.server_port
    problemes = []
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None)
        for proves, sw in (((clima, relleu), 'allow'), ((menu,), 'block')):
            ctx = br.new_context(service_workers=sw, **MOBIL)
            ctx.add_init_script(INICI)
            ctx.route(lambda u: not u.startswith(base), lambda r: r.abort())
            for prova in proves:
                prova(ctx, base, problemes)
            ctx.close()
        planificador(br, base, problemes)
        mapes_de_nit(br, base, problemes)
        br.close()
    srv.shutdown()
    for x in problemes:
        print('::error::' + x)
    print('Sense xarxa i de nit: %d problemes' % len(problemes))
    return 1 if problemes else 0


if __name__ == '__main__':
    sys.exit(main())
