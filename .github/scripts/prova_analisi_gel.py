"""Prova el color dels píxels i la consulta de Canvis sense serveis externs.

Des de l'arrel del web, amb Pillow, Playwright i Chromium:
    python .github/scripts/prova_analisi_gel.py
Opcionalment, CHROMIUM indica el camí d'un executable local.
"""
import functools
from http.server import ThreadingHTTPServer
import io
import os
import threading

from PIL import Image, ImageStat
from playwright.sync_api import sync_playwright

from prova_historia_gel import ARREL, Silenci, comprova

# Mostres interiors triades amb GEOS a les interseccions i diferències
# dels inventaris. Els tres dígits són GLIMS 2000, RGI 2011 i CryoPyr 2023.
# El valor ? indica falta de contorn, diferent de la resposta «No».
MOSTRES = [
    (2, 42.771266, -.145643, '111'),
    (2, 42.773693, -.133218, '100'),
    (2, 42.770031, -.136551, '110'),
    (2, 42.768758, -.133124, '000'),
    (6, 42.655160, .427029, '001'),
    (8, 42.696529, .489444, '010'),
    (11, 42.784407, -.259549, '011'),
    (0, 42.634542, .654150, '101'),
    (1, 42.683062, .032640, '110'),  # Forat de roca del Mont Perdut
    (10, 42.703104, .034078, '11?'),  # Astazou
]
COLORS = {'111': '3bbaf9', '100': 'ed5a54', '110': 'ffb74a', '000': '000000', '11?': '3bbaf9'}
SENSE = {'ca': 'Sense dades', 'es': 'Sin datos', 'en': 'No data'}


def mostra(p, idioma, mobil, punt, inici):
    i, lat, lon, codi = punt
    etapes = '?' not in codi
    fragment = f'#explora-gel/canvi/{i}?pair=0&lat={lat}&lon={lon}&z=18'
    if etapes and not inici:
        fragment += '&stages=1'
    p.evaluate("""h => new Promise(resolve => {
        window.addEventListener('hashchange', () => resolve(), {once:true});
        location.hash=h;
    })""", fragment)
    boto = p.locator('.gn-toolbar button')
    if inici:
        boto.tap() if mobil else boto.click()
    actiu = boto.is_visible() and boto.get_attribute('aria-pressed') == 'true'
    comprova(actiu == etapes and boto.is_visible() == etapes, f'Control d’etapes incorrecte a {i}')
    comprova(('stages=1' in p.url) == etapes, f'Enllaç incorrecte {p.url}')
    mapa = p.locator('#gx-map')
    mapa.evaluate("m => m.scrollIntoView({block:'center',behavior:'instant'})")
    p.wait_for_function("() => !document.querySelector('#gx-map .leaflet-zoom-anim')")
    r = mapa.bounding_box()
    x, y = [round(r[k] + r[s] / 2) for k, s in [('x', 'width'), ('y', 'height')]]
    retall = p.screenshot(clip=dict(x=x - 2, y=y - 2, width=5, height=5), scale='css')
    rgb = ImageStat.Stat(Image.open(io.BytesIO(retall)).convert('RGB')).median
    # El grup SVG té opacitat 0,74. Aïllem el resultat damunt fons negre.
    esperat = [round(.74 * n) for n in bytes.fromhex(COLORS.get(codi, 'b592f1'))]
    comprova(max(abs(a - b) for a, b in zip(rgb, esperat)) <= 3,
             f'{idioma} sector {i}, {codi}, RGB {rgb} en lloc de {esperat}')
    if mobil:
        p.touchscreen.tap(x, y)
    else:
        p.mouse.click(x, y)
    popup = mapa.locator('.gn-popup')
    popup.wait_for()
    popup.locator('.gn-check span').first.wait_for()
    etiquetes = popup.locator('.gn-check span').all_text_contents()
    comprova([e[-4:] for e in etiquetes] == ['2000', '2011', '2023'], str(etiquetes))
    respostes = popup.locator('.gn-check b').all_text_contents()
    text = {'0': 'No', '1': 'Yes' if idioma == 'en' else 'Sí', '?': SENSE[idioma]}
    comprova(respostes == [text[n] for n in codi], f'{idioma} sector {i} {codi}, {respostes}')
    llat, llon = [float(n) for n in popup.locator('small').text_content().replace('°', '').split(',')]
    comprova(abs(llat - lat) < .00002 and abs(llon - lon) < .00002, f'Punt diferent {llat}, {llon}')
    mapa.locator('.leaflet-popup-close-button').click()
    popup.wait_for(state='detached')


def idioma_mida(navegador, base, idioma, amplada):
    mobil = amplada < 700
    ctx = navegador.new_context(viewport={'width': amplada, 'height': 850}, locale=idioma,
                                is_mobile=mobil, has_touch=mobil, service_workers='block',
                                reduced_motion='reduce')
    try:
        ctx.route(lambda url: not url.startswith((base, 'data:', 'blob:')), lambda r: r.abort())
        ctx.add_init_script("localStorage.setItem('app-avis','no');sessionStorage.setItem('portada-vista','1')")
        p = ctx.new_page()
        errors = []
        p.on('pageerror', lambda e: errors.append(str(e)))
        p.set_default_timeout(30000)
        p.set_default_navigation_timeout(55000)
        prefix = '' if idioma == 'ca' else idioma + '/'
        p.goto(base + prefix + 'glaceres.html#explora-gel/canvi/2', wait_until='domcontentloaded')
        p.locator('.gn-toolbar button').wait_for()
        p.add_style_tag(content="""#gx-map {background:#000 !important}
            #gx-map .leaflet-glacierPhotos-pane, #gx-map .leaflet-tile-pane {visibility:hidden}""")
        p.evaluate('document.fonts.ready')
        for n, punt in enumerate(MOSTRES):
            print(f'{idioma} · {punt[3]}', flush=True)
            mostra(p, idioma, mobil, punt, n == 0)
        comprova(not errors, str(errors))
        print(f'{idioma} {amplada}px · {len(MOSTRES)} mostres de color i de consulta correctes')
    finally:
        ctx.close()


def main():
    servei = functools.partial(Silenci, directory=str(ARREL))
    with ThreadingHTTPServer(('127.0.0.1', 0), servei) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as pw:
                navegador = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'), args=['--disable-gpu'])
                for idioma, amplada in [('es', 390), ('ca', 1366), ('en', 768)]:
                    idioma_mida(navegador, f'http://127.0.0.1:{server.server_port}/', idioma, amplada)
                navegador.close()
        finally:
            server.shutdown()


if __name__ == '__main__':
    main()
