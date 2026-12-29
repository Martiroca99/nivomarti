#!/usr/bin/env python3
"""La neu vella de l'ortofoto no surt al mapa de la portada (foto-neta.js, 29-12-2026).

L'ortofoto de l'ICGC del 2025 té neu vella a Besiberri, Colomers i la Pica d'Estats, i semblava neu del dia. S'hi posa a sobre la del 2023.
Aquí l'ortofoto vigent es fa tota blanca i la del 2023, tota marró, i es mira de quin color queda el mapa. Es comprova:
  - que de lluny i de prop, al mòbil i a l'ordinador, on hi havia neu vella ja no és blanc, i que a la vall de Boí i a Vielha no s'ha tocat res;
  - que la foto nova no es demana fins que l'ortofoto ja és pintada, i la de l'ICGC del 2023, només de prop;
  - que amb el topogràfic marxa i amb l'ortofoto torna;
  - que si no arriba (la llista, les peces o el servei de l'ICGC), el mapa continua sencer i sense errors;
  - que el treballador és la mateixa versió que al mapa 3D.

python3 .github/scripts/prova_foto_neta.py   (cal: pip install playwright pillow && playwright install chromium)
"""
import concurrent.futures
import functools
import http.server
import io
import os
import re
import sys
import threading

from PIL import Image
from playwright.sync_api import sync_playwright

ARREL = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))


def png(color):
    b = io.BytesIO()
    Image.new('RGB', (256, 256), color).save(b, 'PNG')
    return b.getvalue()


BLANC, MARRO = png((255, 255, 255)), png((110, 85, 60))
GANXO = """(() => { let v; Object.defineProperty(window, 'L', { configurable: true, get: () => v, set: (x) => { v = x;
  if (x && x.Map && !x.vist) { x.vist = 1; x.Map.addInitHook(function () { if (this.getContainer().id === 'mapa-int') { window.MAPA = this; } }); } } }); })();
try { sessionStorage.setItem('portada-vista', '1'); localStorage.setItem('app-avis', 'no'); } catch (e) {}"""
# Només les fotos de fons: sense neu, contorns, punts, vels ni botons
NET = "#mapa-int .leaflet-pane:not(.leaflet-map-pane):not(.leaflet-tile-pane), #mapa-int .leaflet-control-container { visibility: hidden !important; } #mapa-int .leaflet-tile-pane { filter: none !important; }"
NEU_VELLA = {'Besiberri': (42.597, 0.822), 'Colomers': (42.612, 0.945)}
SENSE = {'la vall de Boí': (42.52, 0.835), 'Vielha': (42.70, 0.795)}
MOBIL = {'viewport': {'width': 390, 'height': 844}, 'has_touch': True, 'is_mobile': True, 'device_scale_factor': 3}
SOBRETAULA = {'viewport': {'width': 1440, 'height': 900}}


class Silenci(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def color(p, lloc):
    """El color del mapa en un lloc (mitjana de 5 × 5 píxels)."""
    x, y = p.evaluate("(l) => { const q = MAPA.latLngToContainerPoint(l), r = MAPA.getContainer().getBoundingClientRect(); return [r.left + q.x, r.top + q.y]; }", list(lloc))
    im = Image.open(io.BytesIO(p.screenshot(clip={'x': x - 2, 'y': y - 2, 'width': 5, 'height': 5}))).convert('RGB').resize((1, 1), Image.BOX)
    return im.getpixel((0, 0))


def blanc(c):
    return min(c) > 245


def un(br, base, mals, nom, mida, falla):
    def mal(t):
        mals.append('%s: %s' % (nom, t))
    ctx, demanades, retinguda = br.new_context(service_workers='block', **mida), [], []
    ctx.set_default_timeout(20000)
    ctx.add_init_script(GANXO)

    def fora(r):
        u = r.request.url
        if 'orto-territorial' in u:
            demanades.append('wms')
            r.abort() if falla else r.fulfill(status=200, content_type='image/png', body=MARRO, headers={'Access-Control-Allow-Origin': '*'})
        elif '/orto/' in u and retinguda is not None and not retinguda:
            retinguda.append(r)      # una rajola de l'ortofoto que triga: fins llavors no es pot demanar res més
        elif r.request.resource_type == 'image' or 'geoserveis' in u:
            r.fulfill(status=200, content_type='image/png', body=BLANC, headers={'Access-Control-Allow-Origin': '*'})
        else:
            r.abort()
    ctx.route(lambda u: not u.startswith(base), fora)
    # Les fotos pròpies de fora de Catalunya, fora: només es mira l'ortofoto i la seva correcció
    ctx.route(lambda u: ('img/fons-regions/' in u and '.webp' in u) or bool(falla and falla in u), lambda r: r.abort())
    p = ctx.new_page()
    p.on('pageerror', lambda e: mal('error de JavaScript: %s' % e))
    p.on('request', lambda r: demanades.append(r.url[len(base):]) if 'foto-neta' in r.url else None)
    p.goto(base + 'index.html', wait_until='domcontentloaded')   # «load» esperaria la rajola retinguda
    p.add_style_tag(content=NET)
    p.evaluate("document.getElementById('mapa-int').scrollIntoView({ block: 'center' })")
    p.wait_for_function('window.MAPA')
    p.wait_for_timeout(1500)
    if not retinguda:
        mal('no demana l\'ortofoto')
    elif demanades:
        mal('demana %s abans que es vegi l\'ortofoto' % demanades[0])
    if retinguda:
        retinguda[0].fulfill(status=200, content_type='image/png', body=BLANC)
    if not falla:
        try:
            p.wait_for_function("document.querySelector('#mapa-int img.leaflet-tile-loaded[src*=foto-neta]')")
        except Exception:
            mal('la foto sense neu no arriba al mapa')
    for z in (9, 12, 15):
        n = demanades.count('wms')
        for llocs, vella in ((NEU_VELLA, not falla), (SENSE, False)):
            for lloc, ll in llocs.items():
                p.evaluate("([l, z]) => { MAPA.setView(l, z, { animate: false }); }", [list(ll), z])
                c = None
                for _ in range(20):      # fins que hi són les rajoles i s'han acabat d'esvair
                    p.wait_for_timeout(250)
                    c = color(p, ll)
                    if blanc(c) != vella and (not vella or z < 15 or demanades.count('wms') > n):
                        break
                if blanc(c) == vella:
                    mal('%s al zoom %d %s: %s' % (lloc, z, 'encara es veu la neu vella' if vella else 'no és l\'ortofoto vigent', c))
        if z < 13 and demanades.count('wms') > n:
            mal('al zoom %d ja demana la foto del 2023 al servei de l\'ICGC' % z)
        if z == 15 and not falla and demanades.count('wms') == n:
            mal('de prop no es demana la foto del 2023, i es veuria borrosa')
    if not falla:
        ll = list(NEU_VELLA['Besiberri'])
        p.evaluate("(l) => { MAPA.setView(l, 12, { animate: false }); }", ll)
        for capa, hi in (('Topogràfic (ICGC)', 0), ('Ortofoto (ICGC)', 1)):
            p.evaluate("(t) => { [...document.querySelectorAll('#mapa-int .leaflet-control-layers-base label')].find((l) => l.textContent.trim() === t).querySelector('input').click(); }", capa)
            p.wait_for_timeout(1200)
            n = p.evaluate("document.querySelectorAll('#mapa-int .leaflet-tile[src*=foto-neta]').length")
            if bool(n) != bool(hi):
                mal('amb «%s» hi ha %d peces de la foto sense neu' % (capa, n))
    print('  %s: fet' % nom, flush=True)
    ctx.close()


def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Silenci, directory=ARREL))
    srv.handle_error = lambda *a: None      # el navegador talla baixades quan tanca
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base, mals = 'http://127.0.0.1:%d/' % srv.server_address[1], []
    v = {f: set(re.findall(r'neu3d-tesseles\.js\?v=\d+', open(os.path.join(ARREL, f), encoding='utf-8').read())) for f in ('neu3d.js', 'foto-neta.js')}
    if v['neu3d.js'] != v['foto-neta.js'] or len(v['neu3d.js']) != 1:
        mals.append('el treballador no és la mateixa versió als dos mapes: %s' % v)
    casos = [('mòbil', MOBIL, ''), ('ordinador', SOBRETAULA, ''), ('sense la llista', MOBIL, 'neta.json'), ('sense les peces', SOBRETAULA, '.webp')]
    exe = os.environ.get('CHROMIUM')

    def fes(c):
        with sync_playwright() as pw:
            br = pw.chromium.launch(**({'executable_path': exe} if exe else {}))
            un(br, base, mals, *c)
            br.close()

    with concurrent.futures.ThreadPoolExecutor(4) as ex:
        list(ex.map(fes, casos))
    for m in mals:
        print('::error::' + m)
    print('Al mapa de la portada no hi ha neu vella.' if not mals else '%d problemes' % len(mals))
    return 1 if mals else 0


if __name__ == '__main__':
    sys.exit(main())
