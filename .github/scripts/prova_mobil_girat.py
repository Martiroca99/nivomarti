"""El mòbil girat i els mòbils petits: la capçalera deixa veure la pàgina i res no queda tallat ni tapat (26-12-2026).

Amb el mòbil girat, la capçalera feia 440-470 px en una pantalla de 320-390: en obrir qualsevol pestanya només es veia el cel. A Clima i
Hidrologia, la barra de zona i temporada desapareixia en baixar i deixava un forat, i el menú de compartir s'obria per sota de la pantalla.
Es comprova:
  - girat: la capçalera ocupa com a molt el 72 % de la part lliure i en dues files, sense res fora d'amplada;
  - girat: la barra de zona i temporada no s'amaga mai (allà no és enganxosa);
  - girat: els mapes i els gràfics caben sencers entre la vora de dalt i la barra de pestanyes;
  - girat: amb un dit a sobre d'un mapa de Muntanya es baixa la pàgina, i el mapa té el botó de pantalla completa;
  - amb el mapa gran obert, en girar les zones es continuen veient senceres;
  - girat: la fitxa d'una zona surt sota el mapa, no a sobre;
  - dret i girat: els menús de compartir i d'«Altres regions» s'obren dins de la pantalla;
  - en girar el mòbil, el mapa o el gràfic que hi havia al mig de la pantalla hi continua;
  - a 320 px: les pistes d'«Abans i ara» no se solapen i les fletxes de la presentació no tapen els punts.

python3 .github/scripts/prova_mobil_girat.py   (cal: pip install playwright && playwright install chromium)
"""
import functools
import http.server
import os
import sys
import threading

from playwright.sync_api import sync_playwright

ARREL = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
GIRATS = [(844, 390), (740, 340), (568, 320)]
PAGINES = ['index.html', 'clima.html', 'hidrologia.html', 'muntanya.html', 'neu3d.html', 'cims/pica-estats.html', 'andorra/index.html',
           'es/index.html', 'en/clima.html']
GANXO = "try { sessionStorage.setItem('portada-vista', '1'); localStorage.setItem('app-avis', 'no'); } catch (e) {}"

CAPCALERA = """() => { const h = document.querySelector('header'), b = document.querySelector('.barra-app').getBoundingClientRect().top, r = h.getBoundingClientRect();
  const y = (s) => { const e = h.querySelector(s); return e && e.getBoundingClientRect().height ? e.getBoundingClientRect() : null; };
  const t = y('h1'), n = y('.seccions'), i = y('.idiomes'), sub = y('.subtitol'), mal = [];
  if (r.height > .72 * b) { mal.push('la capçalera fa ' + Math.round(r.height) + ' px dels ' + Math.round(b) + ' lliures'); }
  if (document.documentElement.scrollWidth > innerWidth) { mal.push('la pàgina surt ' + (document.documentElement.scrollWidth - innerWidth) + ' px per la dreta'); }
  if (t && n && n.top < t.bottom - 6) { mal.push('els apartats topen amb el títol'); }
  if (i && [t, sub].some((x) => x && x.right > i.left && x.bottom > i.top && x.top < i.bottom)) { mal.push('el títol topa amb els idiomes'); }
  return mal; }"""
# Mapes, comparadors i gràfics més alts que la part lliure
ALTS = """() => { const b = document.querySelector('.barra-app').getBoundingClientRect().top, mal = [];
  document.querySelectorAll('.mapa-int, .m-mapa-tria, .m-mapa-lloc, .ruta-mapa, .n3-escena-caixa, .comparador, .visor .marc, .lloc-alt, .lloc-des, .ll-postal-tall').forEach((e) => {
    const r = e.getBoundingClientRect(); if (r.width && r.height > b) { mal.push((e.id || e.className) + ' fa ' + Math.round(r.height) + ' px i en caben ' + Math.round(b)); } });
  return mal; }"""
BARRA_TRIA = """async () => { const t = (ms) => new Promise((r) => setTimeout(r, ms)), e = document.querySelector('.tria-clima');
  if (!e) { return 'no hi ha la barra'; }
  for (let y = 0; y <= 700; y += 50) { scrollTo({ top: y, behavior: 'instant' }); await t(30); } await t(400);
  const c = getComputedStyle(e), m = new DOMMatrix(c.transform); return c.visibility === 'hidden' || Number(c.opacity) < .9 || Math.abs(m.m42) > 2 ? 'opacitat ' + c.opacity + ', desplaçada ' + m.m42 + ' px' : ''; }"""
DINS = """(s) => { const e = document.querySelector(s); if (!e) { return 'no s\\'obre'; } const r = e.getBoundingClientRect(), b = document.querySelector('.barra-app').getBoundingClientRect().top;
  return r.top < -1 || r.bottom > b + 1 || r.left < -1 || r.right > innerWidth + 1 ? 'surt de la pantalla: ' + [r.left, r.top, r.right, r.bottom].map(Math.round) + ' (hi ha ' + innerWidth + ' × ' + Math.round(b) + ')' : ''; }"""
CENTRA = "(e) => e.scrollIntoView({ block: 'center', behavior: 'instant' })"
CENTRE = "(e) => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; }"


class Silenci(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        try:
            super().do_GET()
        except ConnectionError:
            pass


def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Silenci, directory=ARREL))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = 'http://127.0.0.1:%d/' % srv.server_port
    errors = []

    with sync_playwright() as pw:
        nav = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None)
        ctx = nav.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, service_workers='block', reduced_motion='reduce')
        ctx.route(lambda u: not u.startswith(base) and not u.startswith(('data:', 'blob:')), lambda r: r.abort())
        ctx.add_init_script(GANXO)

        def obre(pagina, w, h):
            p = ctx.new_page()
            p.set_viewport_size({'width': w, 'height': h})
            p.goto(base + pagina, wait_until='load')
            p.wait_for_selector('.barra-app', timeout=20000)
            p.wait_for_timeout(900)
            return p

        def menu(p, boto, caixa, on):
            b = p.locator(boto).locator('visible=true').first
            b.evaluate(CENTRA)
            p.wait_for_timeout(300)
            b.tap()
            p.wait_for_timeout(900)   # el menú de regions puja la pàgina suaument
            mal = p.evaluate(DINS, caixa)
            if mal:
                errors.append('%s: %s' % (on, mal))

        for pagina in PAGINES:
            p = obre(pagina, *GIRATS[0])
            for w, h in GIRATS:
                on = '%s a %d × %d' % (pagina, w, h)
                p.set_viewport_size({'width': w, 'height': h})
                p.evaluate("scrollTo({ top: 0, behavior: 'instant' })")
                p.wait_for_timeout(500)
                mal = p.evaluate(CAPCALERA) + p.evaluate(ALTS)
                for _ in range(16):     # en un servidor lent, en girar, les mides noves poden trigar: només compta el que continua malament
                    if not mal:
                        break
                    p.wait_for_timeout(500)
                    mal = p.evaluate(CAPCALERA) + p.evaluate(ALTS)
                errors += ['%s: %s' % (on, m) for m in mal]
                if pagina in ('clima.html', 'hidrologia.html'):
                    mal = p.evaluate(BARRA_TRIA)
                    if mal:
                        errors.append('%s: la barra de zona i temporada desapareix en baixar (%s)' % (on, mal))
            p.close()

        for w, h in ((740, 340), (568, 320), (320, 568)):
            p = obre('index.html', w, h)
            menu(p, '#regions summary', '.regions-menu', '«Altres regions» a %d × %d' % (w, h))
            p.close()
            p = obre('clima.html', w, h)
            menu(p, '.grafic .boto-comparteix', '.menu-comparteix', 'menú de compartir a %d × %d' % (w, h))
            p.close()

        # La fitxa de la zona, sota el mapa
        p = obre('index.html', 740, 340)
        pos = p.evaluate("() => { const f = document.getElementById('fitxa-zona'); f.hidden = false; return [f.getBoundingClientRect().top, document.getElementById('mapa-int').getBoundingClientRect().bottom]; }")
        if pos[0] < pos[1] - 1:
            errors.append('la fitxa de la zona tapa el mapa amb el mòbil girat')
        p.close()

        # Els mapes de Muntanya no fan de paret: amb un dit passa la pàgina, i s'amplien amb el botó
        p = obre('muntanya.html', 740, 340)
        for sel in ('#m-mapa', '#ruta-mapa'):
            p.locator(sel).evaluate(CENTRA)
            try:
                p.wait_for_function("(s) => { const e = document.querySelector(s); return e.classList.contains('mg-pot') && !e.classList.contains('leaflet-touch-drag') && e.querySelector('.mg-obre').getBoundingClientRect().width >= 40; }", arg=sel, timeout=10000)
            except Exception:
                errors.append('%s amb el mòbil girat: el mapa s\'enduu el dit i no es pot passar de llarg, o no té el botó de pantalla completa' % sel)
        # Girant amb el mapa gran obert, les zones es continuen veient senceres
        b = p.locator('#ruta-mapa .mg-obre')
        p.locator('#ruta-mapa').evaluate(CENTRA)
        p.wait_for_timeout(400)
        b.tap()
        p.wait_for_selector('#ruta-mapa.mapa-gran', timeout=5000)
        p.wait_for_timeout(700)
        for w, h in ((340, 740), (740, 340)):
            p.set_viewport_size({'width': w, 'height': h})
            p.wait_for_timeout(1200)
            q = p.evaluate("() => { const r = [...document.querySelectorAll('#ruta-mapa path.zona-contorn')].map((e) => e.getBoundingClientRect()).filter((x) => x.width); return [r.length, Math.min(...r.map((x) => x.left)), Math.max(...r.map((x) => x.right)), Math.min(...r.map((x) => x.top)), Math.max(...r.map((x) => x.bottom))]; }")
            if not q[0] or q[1] < 0 or q[2] > w or q[3] < 0 or q[4] > h:
                errors.append('mapa gran del planificador girat a %d × %d: les zones queden tallades %s' % (w, h, [round(x or 0) for x in q]))
        p.close()

        # Girar el mòbil no fa marxar el que mires
        for pagina, sel in (('index.html', '#mapa-int'), ('index.html', '.comparador'), ('clima.html', '.grafic canvas')):
            p = obre(pagina, 390, 800)
            e = p.locator(sel).locator('visible=true').first
            e.evaluate(CENTRA)
            p.wait_for_timeout(1500)
            e.evaluate(CENTRA)
            p.wait_for_timeout(1500)
            for w, h in ((800, 390), (390, 800)):
                p.set_viewport_size({'width': w, 'height': h})
                p.wait_for_timeout(1400)
                c = e.evaluate(CENTRE)
                if not 0 < c < h:
                    errors.append('%s: en girar a %d × %d, %s marxa de la pantalla (centre a %d px)' % (pagina, w, h, sel, c))
            p.close()

        # 320 px: pistes d'«Abans i ara» i punts de la presentació
        p = obre('index.html', 320, 568)
        b = p.locator('.comp-amplia').locator('visible=true').first
        b.evaluate(CENTRA)
        p.wait_for_timeout(300)
        b.tap()
        p.wait_for_selector('.cg-pista', timeout=10000)
        p.wait_for_timeout(600)
        if p.evaluate("() => { const a = document.querySelector('.cg-gira'), b = document.querySelector('.cg-pista').getBoundingClientRect(); return !a.hidden && a.getBoundingClientRect().bottom > b.top; }"):
            errors.append('«Abans i ara» a 320 px: les dues pistes se solapen')
        p.close()
        p = obre('index.html', 320, 568)
        p.wait_for_function("document.getElementById('resposta-curta').textContent.length > 20", timeout=20000)
        b = p.locator('button', has_text='Pantalla completa').locator('visible=true').first
        b.evaluate(CENTRA)
        p.wait_for_timeout(300)
        b.tap()
        p.wait_for_selector('.pr-punts', timeout=10000)
        p.wait_for_timeout(600)
        if p.evaluate("() => { const f = [...document.querySelectorAll('.pr-fl')].map((e) => e.getBoundingClientRect()), q = [...document.querySelectorAll('.pr-punt')].map((e) => e.getBoundingClientRect()); return !q.length || q[0].left < f[0].right - 1 || q[q.length - 1].right > f[1].left + 1; }"):
            errors.append('presentació a 320 px: les fletxes tapen els punts')
        nav.close()
    srv.shutdown()
    if errors:
        print('ERRORS:\n  ' + '\n  '.join(errors))
        sys.exit(1)
    print('Mòbil girat i mòbils petits: %d pàgines a %d mides, menús, gir i pantalles completes, bé.' % (len(PAGINES), len(GIRATS)))


if __name__ == '__main__':
    main()
