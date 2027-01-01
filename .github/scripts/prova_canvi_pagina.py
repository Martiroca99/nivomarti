"""Canviar de pàgina al mòbil ha de ser net: sense vel blanc, sense salts i amb la pestanya marcada a l'instant (26-12-2026).

El fons de muntanyes tenia un nom de transició propi (view-transition-name). El navegador pinta aquestes peces per damunt de la
resta de la pàgina, i durant mig segon o més tot el contingut es veia esborrat. A més, l'avís «Dada del…» i la resposta de la
portada arribaven tard i empenyien el mapa cap avall. Amb tocs de veritat a la barra de baix es comprova:
  - que només tenen nom de transició la capçalera i la barra, que ja van per damunt del contingut;
  - que la pàgina vella no es barreja amb la nova;
  - que la portada no es pinta sense la seva capçalera;
  - que la pestanya tocada es marca al moment, sense esperar la pàgina;
  - que, a partir de la segona visita, el que surt a dalt no mou el que ja es veia;
  - que el fons del mapa de la portada no parpelleja de fosc a clar mentre s'obre;
  - que, en baixar fins al final i tornar a dalt, la fila de seccions de la capçalera ensenya la secció marcada.

python3 .github/scripts/prova_canvi_pagina.py   (cal: pip install playwright && playwright install chromium)
"""
import functools
import http.server
import os
import sys
import threading
import time

from playwright.sync_api import sync_playwright, TimeoutError as TempsEsgotat

ARREL = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
IDIOMES = ['', 'es/', 'en/']
SALT_MAX = 0.02

GANXO = """try { sessionStorage.setItem('portada-vista', '1'); localStorage.setItem('app-avis', 'no'); } catch (e) {}
window.SALTS = [];
new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (!e.hadRecentInput) { SALTS.push([e.value, e.sources.map((s) => s.node && s.node.nodeType === 1 ? s.node.tagName + '.' + (s.node.id || s.node.className) : '?').join(' ')]); } })).observe({ type: 'layout-shift', buffered: true });
window.CLAR = 0;   // fotogrames amb la imatge prèvia de la neu i el fons del mapa clar
(function mira() { const m = document.querySelector('#mapa-int'); if (m && m.querySelector('.mapa-previa') && Number(getComputedStyle(m).backgroundColor.match(/\\d+/)[0]) > 150) { CLAR++; } requestAnimationFrame(mira); })();
addEventListener('pagereveal', (e) => {
  window.REVELA = { dalt: !!document.getElementById('dalt-llest'), vt: !!e.viewTransition };
  if (!e.viewTransition) { return; }
  e.viewTransition.ready.then(() => {
    const el = document.documentElement;
    REVELA.vella = getComputedStyle(el, '::view-transition-old(root)').opacity;
    REVELA.anima = document.getAnimations().map((a) => a.effect && a.effect.pseudoElement).filter((p) => p && /(old|new)\\(root\\)/.test(p));
  }).catch(() => {});
});"""

# Els elements amb nom de transició que no són ni la capçalera ni la barra, i el fons de la pàgina
NOMS = """() => { const mal = [];
  [...document.querySelectorAll('html, body, body *')].forEach((el) => ['', '::before', '::after'].forEach((ps) => {
    const n = getComputedStyle(el, ps || null).viewTransitionName;
    if (n && n !== 'none' && !(el === document.documentElement && !ps) && !el.closest('header, .barra-app, .cap-mini')) { mal.push(n + ' a ' + el.tagName + '.' + (el.id || el.className) + ps); }
  }));
  return mal; }"""


# Baixa i torna a pujar a poc a poc, com amb el dit
BAIXA_I_PUJA = """async () => { const fi = document.documentElement.scrollHeight, n = 110, t = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let i = 1; i <= n; i++) { scrollTo({ top: fi * i / n, behavior: 'instant' }); await t(25); } await t(900);
  for (let i = n; i >= 0; i--) { scrollTo({ top: fi * i / n, behavior: 'instant' }); await t(25); } await t(1500); }"""
SECCIO_VISTA = """() => { const f = document.querySelector('header nav .seccions'), a = f.querySelector('[aria-current]'), b = f.getBoundingClientRect();
  if (!a) { return 'cap secció marcada'; } const r = a.getBoundingClientRect();
  return r.left >= b.left - 1 && r.right <= b.right + 1 ? '' : a.textContent.trim() + ' queda fora de la vista (fila desplaçada ' + Math.round(f.scrollLeft) + ' px)'; }"""


class Silenci(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        if self.path.split('?')[0].endswith('dades/actual.json'):   # les dades arriben amb la pàgina ja pintada, com amb cobertura justa
            time.sleep(0.6)
        try:
            super().do_GET()
        except ConnectionError:   # el navegador ha canviat de pàgina i ja no l'espera
            pass


def prova_espera(nav, base, errors):
    """La pàgina s'ha de poder llegir sense esperar ni la barra ni les eines del gel."""
    for pagina, fitxer in [('muntanya.html', 'comu.js'), ('glaceres.html', 'gel-explora.js')]:
        ctx = nav.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True,
                              has_touch=True, service_workers='block')
        retingudes = []
        ctx.route(lambda u: not u.startswith(base) and not u.startswith(('data:', 'blob:')), lambda r: r.abort())
        ctx.route(base + fitxer + '*', lambda r: retingudes.append(r))
        p = ctx.new_page()
        try:
            p.goto(base + pagina, wait_until='commit')
            # La petició resta pendent fins que s'han comprovat la pintura i una via de navegació.
            p.wait_for_function("""() => performance.getEntriesByName('first-contentful-paint').length &&
                document.querySelector('header h1')?.offsetHeight &&
                document.querySelector('main')?.offsetHeight""", timeout=6000)
            if fitxer == 'comu.js':
                p.wait_for_selector('header nav .pagines a', state='visible', timeout=4000)
            else:
                p.wait_for_selector('.barra-app a.ba-munt', state='visible', timeout=4000)
            if not retingudes:
                errors.append(pagina + ': no s’ha pogut retenir ' + fitxer)
            while retingudes:
                retingudes.pop().continue_()
            p.wait_for_selector('.barra-app a[aria-current="page"]', timeout=8000)
            p.wait_for_selector('header nav .pagines', state='hidden', timeout=3000)
            if pagina == 'glaceres.html':
                p.wait_for_selector('#explora-gel .gx-tab', state='attached', timeout=8000)
                if p.locator('header .seccions a[href$="#explora-gel"]').count() != 1:
                    errors.append(pagina + ': cal un únic enllaç a Glaceres al detall')
        except TempsEsgotat as exc:
            errors.append(f'{pagina} amb {fitxer} lent: {str(exc).splitlines()[0]}')
        finally:
            ctx.close()


def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Silenci, directory=ARREL))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = 'http://127.0.0.1:%d/' % srv.server_port
    errors, fetes = [], 0

    with sync_playwright() as pw:
        nav = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None)
        for idioma in IDIOMES:
            ctx = nav.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, service_workers='block')
            ctx.route(lambda u: not u.startswith(base) and not u.startswith(('data:', 'blob:')), lambda r: r.abort())
            ctx.add_init_script(GANXO)
            p = ctx.new_page()
            p.goto(base + idioma + 'index.html', wait_until='load')
            p.wait_for_function("document.querySelector('.barra-app') && document.getElementById('resposta-curta').textContent.length > 20", timeout=20000)
            p.wait_for_timeout(600)
            for volta in (1, 2):
                for desti in ('muntanya.html', 'index.html'):
                    on = '%s%s, volta %d' % (idioma, desti, volta)
                    sel = '.barra-app a.ba-munt' if desti == 'muntanya.html' else '.barra-app a.ba-avui'
                    # El toc marca la pestanya abans que el navegador marxi
                    marcada = p.evaluate("""(s) => { const a = document.querySelector(s); let r = null;
                      window.addEventListener('click', () => { r = document.querySelectorAll('.barra-app [aria-current="page"]').length === 1 && a.getAttribute('aria-current') === 'page'; }, { once: true });
                      a.click(); return r; }""", sel)
                    if not marcada:
                        errors.append(on + ': la pestanya tocada no es marca a l\'instant')
                    p.wait_for_url(lambda u: ('muntanya' in u) == (desti == 'muntanya.html'), timeout=20000)
                    p.wait_for_function("document.querySelector('.barra-app') && [...document.querySelectorAll('[data-avis-dada]')].every((a) => a.hidden || a.textContent.length > 20)", timeout=20000)
                    if desti == 'index.html':
                        p.wait_for_function("document.getElementById('resposta-curta').textContent.length > 20", timeout=20000)
                    p.wait_for_timeout(900)
                    fetes += 1
                    r = p.evaluate('window.REVELA')
                    if not r or not r['vt']:
                        errors.append(on + ': no hi ha hagut transició entre pàgines')
                    else:
                        if r.get('anima') or r.get('vella') != '0':
                            errors.append('%s: la pàgina vella es barreja amb la nova (%s)' % (on, r))
                        if desti == 'index.html' and not r['dalt']:
                            errors.append(on + ': la portada es pinta abans de tenir-ne la part de dalt')
                    if desti == 'index.html' and p.evaluate('window.CLAR'):
                        errors.append(on + ': el fons del mapa parpelleja de fosc a clar')
                    noms = p.evaluate(NOMS)
                    if noms:
                        errors.append('%s: peces que es pinten per damunt del contingut durant el canvi: %s' % (on, noms[:3]))
                    salts = p.evaluate('window.SALTS')
                    total = sum(s[0] for s in salts)
                    if volta == 2 and total > SALT_MAX:
                        errors.append('%s: el contingut salta en carregar (%.3f): %s' % (on, total, salts[:3]))
            if not idioma:
                for pagina in ('clima.html', 'hidrologia.html'):
                    p.goto(base + pagina, wait_until='load')
                    p.wait_for_timeout(1500)
                    p.evaluate(BAIXA_I_PUJA)
                    mal = p.evaluate(SECCIO_VISTA)
                    if mal:
                        errors.append('%s, tornant a dalt: %s' % (pagina, mal))
            ctx.close()
        prova_espera(nav, base, errors)
        nav.close()
    srv.shutdown()
    if errors:
        print('ERRORS:\n  ' + '\n  '.join(errors))
        sys.exit(1)
    print('Canvi de pàgina net al mòbil: %d canvis, en ca, es i en.' % fetes)


if __name__ == '__main__':
    main()
