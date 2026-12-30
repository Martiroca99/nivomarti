#!/usr/bin/env python3
"""iPhone de costat, amb osca o illa (Dynamic Island), i textos retallats que només fa Safari.

El 24-12-2026, provant el web amb el motor de Safari, es van trobar errors que cap prova mirava, perquè Chromium no té
osca: en horitzontal, els botons del mapa gran quedaven a sota de l'illa, la llista de capes sortia per dalt, el visor
sortia per la dreta, l'atribució tapava l'escala i les stories de la crònica no deixaven marge. I el requadre «Destacat»
de la crònica ensenyava mitja línia, perquè Safari hi té regles pròpies (-webkit-touch-callout).
Aquí Chromium fa veure que té els marges d'un iPhone, i el servidor li activa les regles de Safari del CSS.

python3 .github/scripts/prova_iphone.py [carpeta del web]   (cal: pip install playwright && playwright install chromium)
"""
import functools
import http.server
import os
import sys
import threading

from playwright.sync_api import sync_playwright

ARREL = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..', '..'))
OSCA = {'top': 0, 'left': 59, 'right': 59, 'bottom': 21}     # iPhone 15/16 de costat
INICI = "try { sessionStorage.setItem('portada-vista', '1'); localStorage.setItem('app-avis', 'no'); } catch (e) {}"

# Cap targeta de la pàgina surt dels marges, i l'atribució dels mapes hi cap i no tapa l'escala
PAGINA = """() => { const mal = [], L = 59, R = innerWidth - 59;
  document.querySelectorAll('main > section, .cos-pagina > section, body > section').forEach((e) => { const r = e.getBoundingClientRect();
    if (r.width && (r.left < L - 1 || r.right > R + 1)) { mal.push((e.id || e.className) + ' surt dels marges: ' + Math.round(r.left) + '-' + Math.round(r.right)); } });
  document.querySelectorAll('.leaflet-container').forEach((m) => { const M = m.getBoundingClientRect(); if (!M.width) { return; }
    const a = m.querySelector('.leaflet-control-attribution'), s = m.querySelector('.leaflet-control-scale'), A = a && a.getBoundingClientRect(), S = s && s.getBoundingClientRect();
    if (A && A.width && A.left < M.left - 1) { mal.push(m.id + ': l\\'atribució surt del mapa'); }
    if (A && S && A.width && S.width && A.left < S.right && A.top < S.bottom) { mal.push(m.id + ': l\\'atribució tapa l\\'escala'); } });
  return mal; }"""

# Al mapa gran, cap control sota l'illa ni fora de la pantalla
GRAN = """() => { const m = document.querySelector('.mapa-gran'); if (!m) { return ['el mapa no s\\'ha obert']; }
  return [...m.querySelectorAll('.leaflet-control, .mg-tanca')].filter((e) => e.offsetWidth && getComputedStyle(e).visibility !== 'hidden').map((e) => { const r = e.getBoundingClientRect();
    return r.left < 59 || r.right > innerWidth - 59 || r.top < 0 || r.bottom > innerHeight - 21 ? 'mapa gran: ' + e.className + ' a ' + [r.left, r.top, r.right, r.bottom].map(Math.round) : null; }).filter(Boolean); }"""

LLISTA = """() => { const s = document.querySelector('.mapa-gran .leaflet-control-layers-expanded .leaflet-control-layers-list'); if (!s) { return 'la llista de capes no s\\'obre'; }
  s.scrollTop = 1e4; const u = [...s.querySelectorAll('label')].pop().getBoundingClientRect(), r = s.getBoundingClientRect(); s.scrollTop = 0;
  return u.bottom > r.bottom + 2 ? 'no es pot arribar a l\\'última capa' : null; }"""

STORY = """() => { const s = document.querySelector('.cr-st-sl'); if (!s) { return ['no hi ha story']; } const mal = [];
  // El text canvia cada setmana: només bloqueja si se'n perd una línia
  if (s.scrollHeight > s.clientHeight + 18) { mal.push('no hi cap: en sobren ' + (s.scrollHeight - s.clientHeight) + ' px'); }
  document.querySelectorAll('.cr-st-barres, .cr-st-x, .cr-st-cap, .cr-st-text, .cr-st-zb').forEach((e) => { const r = e.getBoundingClientRect();
    if (r.width && (r.left < 59 || r.right > innerWidth - 59)) { mal.push(e.className + ' passa per sota l\\'illa'); } });
  return mal; }"""

# Textos plegats: el que es veu són línies senceres
LINIES = """() => [...document.querySelectorAll('.plega-p:not(.plega-obert), .pl-tallat')].filter((e) => e.offsetParent && e.scrollHeight > e.clientHeight + 2).map((e) => {
  const s = getComputedStyle(e), n = (e.clientHeight - parseFloat(s.paddingTop)) / parseFloat(s.lineHeight);
  return Math.abs(n - Math.round(n)) > 0.08 ? '«' + e.textContent.trim().slice(0, 40) + '…» ensenya ' + n.toFixed(2) + ' línies' : null; }).filter(Boolean)"""


class Safari(http.server.SimpleHTTPRequestHandler):
    """Serveix el web amb les regles «només Safari de l'iPhone» del CSS activades."""

    def do_GET(self):
        cami = self.translate_path(self.path)
        if not cami.endswith('.css') or not os.path.isfile(cami):
            return super().do_GET()
        cos = open(cami, encoding='utf-8').read()
        for r in ('(-webkit-touch-callout: none)', '(-webkit-touch-callout:none)'):
            cos = cos.replace(r, '(display:block)')
        cos = cos.encode('utf-8')
        self.send_response(200)
        self.send_header('Content-Type', 'text/css; charset=utf-8')
        self.send_header('Content-Length', str(len(cos)))
        self.end_headers()
        self.wfile.write(cos)

    def log_message(self, *a):
        pass


def obre(br, base, pag, w, h, osca=None):
    ctx = br.new_context(viewport={'width': w, 'height': h}, is_mobile=True, has_touch=True, service_workers='block')
    ctx.add_init_script(INICI)
    ctx.route(lambda u: not u.startswith(base), lambda r: r.abort())
    p = ctx.new_page()
    if osca:
        ctx.new_cdp_session(p).send('Emulation.setSafeAreaInsetsOverride', {'insets': osca})
    p.goto(base + pag, wait_until='load', timeout=45000)
    p.wait_for_timeout(1500)
    return ctx, p


def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Safari, directory=ARREL))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base, errors = 'http://127.0.0.1:%d/' % srv.server_address[1], []
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None)
        for pag in ('index.html', 'arago/index.html', 'muntanya.html', 'cims/pica-estats.html'):
            ctx, p = obre(br, base, pag, 844, 390, OSCA)
            for y in range(0, p.evaluate('document.documentElement.scrollHeight'), 390):     # els mapes es creen en acostar-s'hi
                p.evaluate('window.scrollTo(0, %d)' % y)
                p.wait_for_timeout(60)
            p.wait_for_timeout(800)
            errors += ['%s de costat: %s' % (pag, e) for e in p.evaluate(PAGINA)]
            if pag.endswith('index.html'):
                p.evaluate("document.getElementById('mapa-int').scrollIntoView({ block: 'center', behavior: 'instant' })")
                p.wait_for_selector('#mapa-int .mg-obre', state='visible', timeout=15000)
                p.evaluate("document.querySelector('#mapa-int .mg-obre').click()")
                p.wait_for_timeout(700)
                errors += ['%s de costat: %s' % (pag, e) for e in p.evaluate(GRAN)]
                p.tap('.mapa-gran .leaflet-control-layers-toggle')
                p.wait_for_timeout(500)
                errors += ['%s de costat, llista de capes: %s' % (pag, e) for e in p.evaluate(GRAN) + [p.evaluate(LLISTA)] if e]
            ctx.close()
        for pag in ('cronica.html', 'en/cronica.html'):
            ctx, p = obre(br, base, pag, 844, 390, OSCA)
            p.wait_for_selector('.cr-st-obre', state='visible', timeout=15000)
            p.evaluate("document.querySelector('.cr-st-obre').click()")
            p.wait_for_selector('.cr-st-sl > *', timeout=15000)
            for i in range(1, p.evaluate("document.querySelectorAll('.cr-st-barres i').length") + 1):
                p.wait_for_timeout(450)
                errors += ['%s de costat, story %d: %s' % (pag, i, e) for e in p.evaluate(STORY)]
                p.keyboard.press('ArrowRight')
            ctx.close()
        for pag in ('cronica.html', 'es/cronica.html', 'cims/pica-estats.html', 'hidrologia.html'):
            ctx, p = obre(br, base, pag, 390, 844)
            errors += ['%s: %s' % (pag, e) for e in p.evaluate(LINIES)]
            ctx.close()
        br.close()
    srv.shutdown()
    for e in errors:
        print('::error::' + e)
    print('iPhone (osca de costat i regles de Safari): %d problemes' % len(errors))
    return 1 if errors else 0


if __name__ == '__main__':
    sys.exit(main())
