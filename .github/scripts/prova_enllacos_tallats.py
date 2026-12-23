"""Enllaços tallats i fitxers a mitges: la pàgina s'ha d'obrir igualment i un GPX incomplet ha d'avisar.

El dia 23-12-2026 un «#zona=%2» (enllaç copiat a mitges) deixava Hidrologia, el laboratori i el 3D sense carregar, i un GPX
amb la baixada interrompuda s'analitzava com si fos la ruta sencera.

python3 .github/scripts/prova_enllacos_tallats.py   (cal: pip install playwright && playwright install chromium)
"""
import functools
import http.server
import os
import sys
import threading

from playwright.sync_api import sync_playwright

ARREL = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
PAGINES = ('hidrologia.html#zona=%2', 'laboratori.html#m=s&c=%2', 'laboratori.html#m=xx', 'neu3d.html#p=%2', 'validacio.html#%2',
           'clima.html#zona=%2')
GPX = ('<?xml version="1.0"?><gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg>'
       + ''.join(f'<trkpt lat="{42.6 + i / 5000:.5f}" lon="1.4"><ele>2000</ele></trkpt>' for i in range(60)) + '</trkseg></trk></gpx>\n')


class Silenci(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Silenci, directory=ARREL))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = 'http://127.0.0.1:%d/' % srv.server_port
    problemes = []
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None)
        ctx = br.new_context(viewport={'width': 1280, 'height': 900}, service_workers='block')
        ctx.route(lambda u: not u.startswith(base), lambda r: r.abort())
        for pag in PAGINES:
            p = ctx.new_page()
            errors = []
            p.on('pageerror', lambda e: errors.append(str(e)))
            p.goto(base + pag, wait_until='load', timeout=45000)
            p.wait_for_timeout(2500)
            problemes += [f'{pag}: {e}' for e in errors if 'URI' in e]
            # Les de l'ACA són d'una altra web i aquí estan tallades expressament
            if 'No s\'han pogut carregar les dades' in p.inner_text('body').replace('les dades de l\'ACA', ''):
                problemes.append(f'{pag}: diu que no s\'han pogut carregar les dades')
            p.close()
        p = ctx.new_page()
        p.goto(base + '404.html')
        p.add_script_tag(path=os.path.join(ARREL, 'ruta-importa.js'))
        for text, tallat in ((GPX, False), (GPX[:2000], True)):
            avisos = p.evaluate("async t => (await RutaImporta.llegeix(new File([t], 'ruta.gpx'))).avisos", text)
            if any('tallat' in a for a in avisos) != tallat:
                problemes.append(f'GPX {"tallat" if tallat else "sencer"}: avisos {avisos}')
        br.close()
    srv.shutdown()
    for x in problemes:
        print('::error::' + x)
    print(f'{len(PAGINES)} enllaços i 2 fitxers, {len(problemes)} problemes')
    return 1 if problemes else 0


if __name__ == '__main__':
    sys.exit(main())
