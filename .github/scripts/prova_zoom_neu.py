"""En fer zoom al mapa de la portada, la neu no pot ballar ni desaparèixer (26-12-2026: «a la neu li pillen espasmos»).

Leaflet recol·locava cada imatge a cada fotograma arrodonint-la a píxels sencers, i cada peça de neu tremolava pel seu compte
respecte de la foto i dels contorns. Es fan pessics de veritat (mòbil) i zooms amb la roda (ordinador) i, a cada pas, es comprova:
  - que cada imatge de neu és al seu lloc exacte (fins a 0,1 píxels) i en acabar també, sense cap saltet;
  - que les rajoles del mapa de fons també hi són, o sigui que van juntes amb la neu;
  - que en passar de la imatge general a les peces de detall, i al revés, cap imatge no marxa fins que la que la relleva ja és pintada;
  - que de lluny la neu se suavitza (si no, espurneja) i de prop es veuen els píxels de 20 m nets.

python3 .github/scripts/prova_zoom_neu.py   (cal: pip install playwright && playwright install chromium)
"""
import base64
import functools
import http.server
import os
import sys
import threading

from playwright.sync_api import sync_playwright

ARREL = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
TESELA = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=')
MARGE = 0.1
CASOS = [('index.html', 390, 844, True), ('andorra/index.html', 360, 740, True), ('index.html', 1440, 900, False)]

# Apunta el mapa en crear-se (els scripts en desen la referència en variables internes)
GANXO = """(() => { let v; Object.defineProperty(window, 'L', { configurable: true, get: () => v, set: (x) => { v = x;
  if (x && x.Map && !x.vist) { x.vist = 1; x.Map.addInitHook(function () { if (this.getContainer().id === 'mapa-int') { window.MAPA = this; } }); } } }); })();
try { sessionStorage.setItem('portada-vista', '1'); localStorage.setItem('app-avis', 'no'); } catch (e) {}"""

# Distància en píxels de cada imatge de neu i de les rajoles al seu lloc exacte; i quines imatges de neu hi ha
MIRA = """window.MIRA = () => {
  if (MAPA._animatingZoom) { return null; }   // a mitja animació la posició la porta el navegador: es torna a mirar quan acaba
  const m = MAPA, z = m._zoom, p = m._mapPane.getBoundingClientRect(), o = m._pixelOrigin;
  const on = (ll) => { const q = m.project(L.latLng(ll), z).subtract(o); return [p.left + q.x, p.top + q.y]; };
  const r = { z, neu: 0, fons: 0, n: 0, t: 0 };
  m.eachLayer((l) => {
    if (l instanceof L.ImageOverlay && l._image && /capa-neu/.test(l.options.className)) {
      const b = l._image.getBoundingClientRect(), a = on(l._bounds.getNorthWest()), f = on(l._bounds.getSouthEast());
      // Cada peça fa mig píxel de més per tapar la vora de la del costat: en ampliar-se la imatge, aquest mig píxel també creix
      const k = b.width / parseFloat(l._image.style.width), mes = b.width - (f[0] - a[0]);
      r.n++; r.neu = Math.max(r.neu, Math.abs(b.left - a[0]), Math.abs(b.top - a[1]), Math.max(0, Math.abs(mes - 0.25 * k) - 0.25 * k));
    }
    if (l instanceof L.TileLayer && l._levels && l._tiles) {
      Object.values(l._tiles).filter((x) => x.current).slice(0, 4).forEach((x) => {
        const b = x.el.getBoundingClientRect(), a = on(l._tileCoordsToNwSe(x.coords)[0]); r.t++; r.fons = Math.max(r.fons, Math.abs(b.left - a[0]), Math.abs(b.top - a[1]));
      });
    }
  });
  return r;
};
// Cada vegada que es treu una imatge de neu, n'hi ha d'haver una altra de la mateixa regió que ja estigui pintada
window.BUITS = []; window.RELLEUS = 0;
new MutationObserver((ms) => {
  const regio = (s) => (s.match(/([a-z-]+)\\/dades\\//) || [])[1] || '', tretes = ms.flatMap((m) => [...m.removedNodes]).filter((n) => n.tagName === 'IMG' && /capa-neu/.test(n.className) && !n.isConnected);
  tretes.forEach((n) => {
    // Una imatge que ja no és a la vista pot marxar sense relleu
    let vista = false; MAPA.eachLayer((l) => { if (l instanceof L.ImageOverlay && l._image && regio(l._image.src) === regio(n.src) && MAPA.getBounds().intersects(l._bounds)) { vista = true; } });
    let pintada = !vista; RELLEUS++;
    MAPA.eachLayer((l) => { if (l instanceof L.ImageOverlay && l._image && l.pintada && regio(l._image.src) === regio(n.src)) { pintada = true; } });
    if (!pintada) { BUITS.push(n.src.split('/').slice(-3).join('/').split('?')[0]); }
  });
}).observe(MAPA.getPane('overlayPane'), { childList: true, subtree: true });"""


class Silenci(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def un(pw, base, cas):
    pag, w, h, mobil = cas
    nom, mals, pitjor = '%s %dx%d' % (pag, w, h), [], {'neu': 0, 'fons': 0}
    exe = os.environ.get('CHROMIUM')
    br = pw.chromium.launch(**({'executable_path': exe} if exe else {}))
    ctx = br.new_context(viewport={'width': w, 'height': h}, has_touch=mobil, is_mobile=mobil, device_scale_factor=2 if mobil else 1, service_workers='block')
    ctx.set_default_timeout(20000)
    ctx.add_init_script(GANXO)
    ctx.route(lambda u: not u.startswith(base), lambda r: r.fulfill(status=200, content_type='image/png', body=TESELA) if r.request.resource_type == 'image' else r.abort())
    p = ctx.new_page()
    p.on('pageerror', lambda e: mals.append('error de JavaScript: %s' % e))
    p.goto(base + pag, wait_until='load')
    p.evaluate("document.getElementById('mapa-neu').scrollIntoView()")
    p.wait_for_selector('path.zona-contorn', state='attached')
    p.wait_for_timeout(1200)
    if mobil:
        p.evaluate("document.querySelector('.mg-obre').click()")
        p.wait_for_timeout(900)
    andorra = 'andorra' in pag
    p.evaluate("([c, z]) => { MAPA.setView(c, z, { animate: false }); MAPA.scrollWheelZoom.enable(); }", [[42.54, 1.6] if andorra else [42.68, 0.95], 10 if andorra else 9.5])
    p.wait_for_function("document.querySelector('img.capa-neu') && document.querySelector('img.capa-neu').complete")
    p.wait_for_timeout(700)
    p.evaluate(MIRA)
    r = p.evaluate("(() => { const r = MAPA.getContainer().getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()")
    if not mobil:
        p.evaluate("document.getElementById('mapa-int').scrollIntoView({ block: 'center' })")
        r = p.evaluate("(() => { const r = MAPA.getContainer().getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()")
        p.mouse.move(*r)
    cdp, z0, vist = ctx.new_cdp_session(p), None, set()

    def mira(quan):
        m = p.wait_for_function('MIRA()').json_value()
        if not m['n'] or not m['t']:
            mals.append('%s, zoom %.2f: no hi ha %s' % (quan, m['z'], 'neu' if not m['n'] else 'mapa de fons'))
        for k in pitjor:
            pitjor[k] = max(pitjor[k], m[k])
        return m['z']

    def dits(tipus, d=0):
        cdp.send('Input.dispatchTouchEvent', {'type': tipus, 'touchPoints': [] if tipus == 'touchEnd' else [{'x': r[0] - d, 'y': r[1] - d / 2, 'id': 0}, {'x': r[0] + d, 'y': r[1] + d / 2, 'id': 1}]})

    for a, b in ((45, 125), (45, 125), (45, 100), (125, 45), (125, 45), (100, 45)):
        if mobil:
            dits('touchStart', a)
            for i in range(1, 13):
                dits('touchMove', a + (b - a) * i / 12)
                p.wait_for_timeout(16)
                vist.add(round(mira('durant el pessic'), 2))
            dits('touchEnd')
        else:
            # Una osca cada vegada i sempre al mig del mapa: amb la màquina carregada, si s'ajunten, el mapa marxa lluny de la neu
            x, y, z = p.evaluate("(() => { const r = MAPA.getContainer().getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, MAPA.getZoom()]; })()")
            p.mouse.move(x, y)
            p.mouse.wheel(0, -120 if b > a else 120)
            p.wait_for_function('(z) => MAPA.getZoom() !== z && !MAPA._animatingZoom', arg=z)
        p.wait_for_timeout(500)
        p.wait_for_function('!MAPA._animatingZoom')
        p.wait_for_timeout(450)
        vist.add(round(mira('en acabar'), 2))
        # Suavitzada mentre un píxel de neu no ocupa dos píxels de la pantalla; neta de més a prop. Només les que són a la vista: les de
        # les altres regions, quan en surten, no es canvien fins que hi tornen
        for ample, mode in p.evaluate("[...document.querySelectorAll('img.capa-neu')].filter((i) => { const a = i.getBoundingClientRect(), b = MAPA.getContainer().getBoundingClientRect(); return i.naturalWidth && a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom; }).map((i) => [i.getBoundingClientRect().width * devicePixelRatio / i.naturalWidth, getComputedStyle(i).imageRendering])"):
            if (ample < 1.95 and mode != 'auto') or (ample > 2.05 and mode == 'auto'):
                mals.append('un píxel de neu fa %.1f píxels de la pantalla i es pinta amb «%s»' % (ample, mode))
    buits, relleus = p.evaluate('[BUITS, RELLEUS]')
    br.close()
    if max(vist) - min(vist) < 2 or not relleus:
        mals.append('la prova no ha fet prou zoom: de %.2f a %.2f, %d relleus' % (min(vist), max(vist), relleus))
    if pitjor['neu'] > MARGE:
        mals.append('la neu balla fins a %.2f píxels' % pitjor['neu'])
    if pitjor['fons'] > MARGE:
        mals.append('el mapa de fons balla fins a %.2f píxels' % pitjor['fons'])
    if buits:
        mals.append('la neu desapareix un instant: %s' % ', '.join(sorted(set(buits))))
    print('%s: zoom %.2f-%.2f, neu a %.3f px del seu lloc, fons a %.3f px, %d relleus: %s' % (nom, min(vist), max(vist), pitjor['neu'], pitjor['fons'], relleus, 'MALAMENT' if mals else 'bé'))
    return ['%s: %s' % (nom, x) for x in dict.fromkeys(mals)]


def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Silenci, directory=os.environ.get('ARREL_WEB', ARREL)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    with sync_playwright() as pw:
        mals = [x for c in CASOS for x in un(pw, 'http://127.0.0.1:%d/' % srv.server_address[1], c)]
    for x in mals:
        print('::error::' + x)
    return 1 if mals else 0


if __name__ == '__main__':
    sys.exit(main())
