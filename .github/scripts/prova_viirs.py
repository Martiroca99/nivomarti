"""«La neu dia a dia» de la portada (diari.js): la imatge original de VIIRS del dia triat, sola i sense xifres.

1. Dades: cada dia té el seu dades/viirs/AAAA-MM-DD.png i, a les zones, la mateixa part tapada que el JSON (el càlcul es
   continua desant, encara que la portada no l'ensenyi).
2. Navegador (mòbil i ordinador; NASA simulada): s'obre l'últim dia, canviar de dia de pressa deixa la foto de l'últim
   triat, al mòbil la pantalla completa l'omple i torna, i si la NASA no serveix la foto es diu.

python3 .github/scripts/prova_viirs.py   (cal: pip install playwright pillow numpy && playwright install chromium)
"""
import base64
import functools
import http.server
import json
import os
import sys
import threading

import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright

ARREL = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==')
TOT = "Tota l'àrea"


class Silenci(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def dades():
    D = json.load(open(os.path.join(ARREL, 'dades', 'modis_diari.json'), encoding='utf-8'))
    g = dict(np.load(os.path.join(ARREL, 'dades', 'modis', 'graella.npz')))
    (sud, oest), (nord, est) = D['mapa']['limits']
    res, amp, mals = float(g['res']), int(g['amplada']), []
    fil = g['px'] // amp + int(g['fila0']) - round((90 - nord) / res)
    col = g['px'] % amp + int(g['col0']) - round((oest + 180) / res)
    for d in D['dies']:
        f = os.path.join(ARREL, 'dades', 'viirs', d['data'] + '.png')
        if not os.path.exists(f):
            mals.append('%s: falta el mapa' % d['data'])
            continue
        im = np.asarray(Image.open(f))
        if im.shape != (round((nord - sud) / res), round((est - oest) / res)):
            mals.append('%s: el mapa no fa la mida dels límits' % d['data'])
            continue
        tapat = 100 * float(g['ha'][im[fil, col] == D['mapa']['no_vist']].sum() / g['ha'].sum())
        if abs(tapat - d['zones'][TOT]['pct_sense_dades']) > 0.2:
            mals.append('%s: tapat %.1f %% al mapa i %.1f %% a les xifres' % (d['data'], tapat, d['zones'][TOT]['pct_sense_dades']))
    return D, mals


def navegador(D):
    mals = []
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Silenci, directory=ARREL))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = 'http://127.0.0.1:%d/' % srv.server_port
    with sync_playwright() as pw:
        exe = os.environ.get('CHROMIUM')
        br = pw.chromium.launch(**({'executable_path': exe} if exe else {}))
        for nom, ample, nasa in (('mòbil', 390, True), ('ordinador', 1366, True), ('sense NASA', 390, False)):
            ctx = br.new_context(viewport={'width': ample, 'height': 844}, has_touch=ample < 700, is_mobile=ample < 700, service_workers='block')
            ctx.add_init_script("try { sessionStorage.setItem('portada-vista', '1'); } catch (e) {}")
            fotos = []

            def fora(r):
                u = r.request.url
                if 'gibs.earthdata' in u:
                    fotos.append(u)
                if ('gibs.earthdata' in u and nasa) or 'icgc.cat/servei' in u:
                    r.fulfill(status=200, content_type='image/png', body=PNG)
                else:
                    r.abort()
            ctx.route(lambda u: not u.startswith(base), fora)
            p = ctx.new_page()
            errors = []
            p.on('pageerror', lambda e: errors.append(str(e)))
            p.goto(base + 'index.html', wait_until='load', timeout=45000)
            p.evaluate("() => { for (let e = document.getElementById('dia-a-dia'); e; e = e.parentElement) { if (e.tagName === 'DETAILS') { e.open = true; } } }")
            p.wait_for_selector('#dd-dies button[aria-pressed=true]', timeout=20000)
            obert = p.inner_text('#dd-dies button[aria-pressed=true]').strip()
            if obert != p.evaluate("() => [...document.querySelectorAll('#dd-dies button')].pop().innerText.trim()"):
                mals.append('%s: no s\'obre l\'últim dia (%s)' % (nom, obert))
            # Canvis de dia de pressa: ha de quedar la foto de l'últim triat, i cap altra
            p.evaluate("() => { const b = document.querySelectorAll('#dd-dies button'); b.forEach(x => x.click()); b[0].click(); }")
            p.wait_for_timeout(1500)
            dies = p.evaluate("() => [...new Set([...document.querySelectorAll('#dd-foto img.leaflet-tile')].map(i => (i.src.match(/default\\/([0-9-]+)\\//) || [])[1]))]")
            if dies != [D['dies'][0]['data']] and nasa:
                mals.append('%s: el mapa ensenya la foto de %s i s\'esperava %s' % (nom, dies, D['dies'][0]['data']))
            if p.locator('#dd-mapa, #dd-cota, #dd-pct, .dd-ic').count():
                mals.append('%s: hi torna a haver neu detectada, xifres o icones de núvol' % nom)
            if ample < 700:
                # Pantalla completa: el mapa ha d'omplir tota la pantalla i, en tancar-lo, tornar al seu lloc
                m = p.locator('#dd-foto')
                p.evaluate("() => document.getElementById('dd-foto').scrollIntoView({ block: 'center' })")
                p.click('#dd-foto .mg-obre')
                p.wait_for_timeout(500)
                b = m.bounding_box()
                if b['height'] < 840 or b['width'] < ample:
                    mals.append('%s: a pantalla completa el mapa fa %d × %d' % (nom, b['width'], b['height']))
                p.click('#dd-foto .mg-tanca')
                p.wait_for_timeout(500)
                if m.bounding_box()['height'] > 400:
                    mals.append('%s: en tancar la pantalla completa el mapa no torna al seu lloc' % nom)
            avis = p.evaluate("() => { const a = document.querySelector('#dd-foto .dd-avis'); return a && !a.hidden ? a.textContent : ''; }")
            if bool(avis) == nasa:
                mals.append('%s: avís de la foto «%s»' % (nom, avis))
            if not fotos or not all('/VIIRS_NOAA2' in u or '/VIIRS_SNPP' in u for u in fotos):
                mals.append('%s: no es demana la foto de VIIRS' % nom)
            if p.evaluate('document.documentElement.scrollWidth > innerWidth'):
                mals.append('%s: la pàgina es desplaça de costat' % nom)
            mals += ['%s: error de JavaScript: %s' % (nom, e) for e in errors]
            ctx.close()
        br.close()
    return mals


def main():
    D, mals = dades()
    mals += navegador(D)
    for m in mals:
        print('::error::' + m)
    print('Neu dia a dia (VIIRS): ' + ('%d errors' % len(mals) if mals else 'correcte, %d dies' % len(D['dies'])))
    sys.exit(1 if mals else 0)


if __name__ == '__main__':
    main()
