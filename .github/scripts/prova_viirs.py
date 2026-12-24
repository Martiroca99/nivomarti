"""«La neu dia a dia» de la portada (diari.js): el mapa ha de dir el mateix que les xifres i els dos mapes han d'anar junts.

1. Dades: cada dia té el seu dades/viirs/AAAA-MM-DD.png i, a les zones, el mapa té la mateixa part tapada que el JSON.
2. Navegador (mòbil i ordinador; NASA i ICGC simulats): canviar de dia de pressa deixa l'últim, un toc marca el punt als
   dos mapes, moure'n un mou l'altre, i si la NASA no serveix la foto es diu i el mapa de neu continua sortint.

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
            # Canvis de dia de pressa: ha de quedar l'últim triat
            ultim = p.evaluate("() => { const b = document.querySelectorAll('#dd-dies button'); b.forEach(x => x.click()); b[0].click(); return b[0].innerText.trim(); }")
            p.wait_for_timeout(1500)
            if ultim not in p.inner_text('#dd-dia-t'):
                mals.append('%s: la xifra no és del dia triat' % nom)
            pintat = p.evaluate("() => { const c = document.querySelector('canvas.dd-capa'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) { n += d[i] > 0; } return 100 * n / (d.length / 4); }")
            im = np.asarray(Image.open(os.path.join(ARREL, 'dades', 'viirs', D['dies'][0]['data'] + '.png')))
            esperat = 100 * float((im >= 40).mean())
            if abs(pintat - esperat) > 1:
                mals.append('%s: pintat %.1f %% i s\'esperava %.1f %%: el mapa no és del dia triat' % (nom, pintat, esperat))
            # Un toc marca el punt als dos mapes i en diu l'NDSI
            p.evaluate("() => document.getElementById('dd-mapa').scrollIntoView({ block: 'center' })")
            p.wait_for_timeout(300)
            m = p.locator('#dd-mapa')
            c = m.bounding_box()
            (m.tap if ample < 700 else m.click)(position={'x': c['width'] * .4, 'y': c['height'] * .5})
            p.wait_for_timeout(300)
            marques = p.evaluate("() => ['dd-foto', 'dd-mapa'].map(i => document.querySelectorAll('#' + i + ' path[stroke=\"#0f172a\"]').length)")
            if marques != [1, 1] or not p.inner_text('#dd-punt').startswith('En aquest punt:'):
                mals.append('%s: el toc no marca el punt als dos mapes (%s, «%s»)' % (nom, marques, p.inner_text('#dd-punt')))
            if ample > 700:
                p.click('#dd-mapa .leaflet-control-zoom-in')
                p.wait_for_timeout(700)
                e = p.evaluate("() => ['dd-foto', 'dd-mapa'].map(i => Math.round(document.querySelector('#' + i + ' .leaflet-overlay-pane svg path:not(.dd-fora)').getBBox().width))")
                if abs(e[0] - e[1]) > 3:
                    mals.append('%s: els dos mapes no tenen el mateix zoom (%s)' % (nom, e))
            else:
                # Pantalla completa: el mapa ha d'omplir tota la pantalla i, en tancar-lo, tornar al seu lloc
                p.click('#dd-mapa .mg-obre')
                p.wait_for_timeout(500)
                b = m.bounding_box()
                if b['height'] < 840 or b['width'] < ample:
                    mals.append('%s: a pantalla completa el mapa fa %d × %d' % (nom, b['width'], b['height']))
                p.click('#dd-mapa .mg-tanca')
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
