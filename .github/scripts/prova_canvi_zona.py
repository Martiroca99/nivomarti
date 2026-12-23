"""Canviar de zona de pressa a la portada: les xifres que hi queden han de ser les de l'última zona triada.

El dia 22-12-2026 l'animació dels km² continuava pujant després de triar una altra zona i hi tornava a escriure els de la
zona d'abans (532 km², tot el Pirineu, amb una zona de 8 km² triada). «Avui al Pirineu» també ha de parlar de la zona triada
(títol i grau d'allaus, amb un butlletí simulat) i tornar a tot el Pirineu quan se'n surt.

python3 .github/scripts/prova_canvi_zona.py   (cal: pip install playwright && playwright install chromium)
"""
import datetime as dt
import functools
import http.server
import json
import os
import re
import sys
import threading

from playwright.sync_api import sync_playwright

ARREL = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
ESPERES = (0, 60, 350, 900)   # ms entre canvi i canvi: abans que comenci l'animació, mentre puja i quan s'acaba

GRAUS = {'Pallaresa': 3}   # la resta, 1


class Silenci(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Silenci, directory=ARREL))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = 'http://127.0.0.1:%d/' % srv.server_port
    zones = json.load(open(os.path.join(ARREL, 'dades', 'actual.json'), encoding='utf-8'))['zones']
    avui = dt.date.today()
    bpa = json.dumps([{'nom_zona': z, 'databutlleti': str(avui - dt.timedelta(1)), 'datavalidesabutlleti': str(avui + dt.timedelta(2)), 'problems': [],
                       'grau_perill_primari': str(GRAUS.get(z, 1)), 'grau_perill_secundari': None, 'perill_text': ''} for z in zones if z != "Tota l'àrea"])
    problemes = []
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None)
        for espera in ESPERES:
            ctx = br.new_context(viewport={'width': 1280, 'height': 900}, service_workers='block')
            ctx.add_init_script("try { sessionStorage.setItem('portada-vista', '1'); } catch (e) {}")
            ctx.route(lambda u: not u.startswith(base), lambda r: r.abort())
            p = ctx.new_page()
            p.goto(base + 'index.html', wait_until='load', timeout=45000)
            p.wait_for_function("document.querySelector('#sel-zona').options.length > 5 && /\\d/.test(document.getElementById('e-sup').textContent)", polling=20)
            triada = p.evaluate("""async (ms) => { const s = document.querySelector('#sel-zona');
              for (const i of [2, 5, 3, 6, 4]) { s.selectedIndex = i; s.dispatchEvent(new Event('change', { bubbles: true })); await new Promise(r => setTimeout(r, ms)); }
              return s.value; }""", espera)
            p.wait_for_timeout(2500)
            km2 = {i: p.evaluate("i => { const e = document.getElementById(i); return e && e.textContent; }", i) for i in ('e-sup', 'ra-km')}
            bo = zones[triada]['neu_est_ha'] / 100
            for i, t in km2.items():
                x = re.search(r'\d[\d.]*', t or '')
                if not x or abs(float(x.group().replace('.', '')) - bo) > 0.51:
                    problemes.append(f'canvis cada {espera} ms, {triada}: #{i} diu «{t}» i són {bo:.1f} km²')
            ctx.close()
        ctx = br.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
        ctx.add_init_script("try { sessionStorage.setItem('portada-vista', '1'); } catch (e) {}")
        ctx.route(lambda u: not u.startswith(base), lambda r: r.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=bpa) if 'bpa.icgc.cat' in r.request.url else r.abort())
        p = ctx.new_page()
        p.goto(base + 'index.html', wait_until='load', timeout=45000)
        p.evaluate("document.getElementById('resposta-dia').scrollIntoView()")
        try:
            p.wait_for_function("document.querySelector('#rd-allaus .rd-grau')", timeout=20000)
        except Exception:
            problemes.append('«Avui al Pirineu»: el grau d\'allaus de tota l\'àrea no surt')
        titol = p.evaluate("document.querySelector('#resposta-dia h3').textContent")
        for z, grau, t in (('Pallaresa', '3', 'Avui · Pallaresa'), ('Ter - Freser', '1', 'Avui · Ter - Freser'), ("Tota l'àrea", '3', titol)):
            p.select_option('#sel-zona', z)
            p.wait_for_timeout(400)
            diu = p.evaluate("[document.querySelector('#resposta-dia h3').textContent, (document.querySelector('#rd-allaus .rd-grau') || {}).textContent]")
            if diu != [t, grau]:
                problemes.append(f'«Avui al Pirineu» amb {z}: diu {diu} i havia de dir {[t, grau]}')
        ctx.close()
        br.close()
    srv.shutdown()
    for x in problemes:
        print('::error::' + x)
    print(f'{len(ESPERES)} ritmes de canvi i «Avui» per zona, {len(problemes)} problemes')
    return 1 if problemes else 0


if __name__ == '__main__':
    sys.exit(main())
