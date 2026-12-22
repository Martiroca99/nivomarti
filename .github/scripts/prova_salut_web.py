"""Prova del bloc «Salut del web» de comu.js: què envia el navegador i què no. I de l'informe (salut-servidor/publica.py).

python3 .github/scripts/prova_salut_web.py     (cal playwright; CHROMIUM si el navegador és en un altre lloc)
"""
import datetime as dt
import functools
import http.server
import json
import os
import sys
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

ARREL = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ARREL / 'salut-servidor'))
from publica import informe  # noqa: E402

errors, rebuts, ACTIU = 0, [], True


def mira(nom, bo, detall=''):
    global errors
    print(('ok    ' if bo else 'ERROR ') + nom + ('' if bo else f': {detall}'))
    errors += not bo


class Web(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_POST(self):
        rebuts.append(json.loads(self.rfile.read(int(self.headers['Content-Length']))))
        self.send_response(204)
        self.end_headers()

    def do_GET(self):
        if self.path.startswith('/comu.js') and ACTIU:
            cos = (ARREL / 'comu.js').read_text(encoding='utf-8').replace("var SALUT = '';", f"var SALUT = '{BASE}salut';").encode()
            self.send_response(200)
            self.send_header('Content-Type', 'text/javascript')
            self.end_headers()
            self.wfile.write(cos)
        else:
            super().do_GET()


srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Web, directory=str(ARREL)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f'http://laneuenxifres.cat:{srv.server_port}/'
IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.2 Mobile/15E148 Safari/604.1'

with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None, args=['--host-resolver-rules=MAP laneuenxifres.cat 127.0.0.1', '--no-proxy-server'])

    def visita(pag, fes='', ua=None, robot=False):
        rebuts.clear()
        ctx = br.new_context(service_workers='block', **({'user_agent': ua} if ua else {}))
        ctx.add_init_script("try { sessionStorage.setItem('portada-vista', '1'); } catch (e) {}")
        if not robot:
            ctx.add_init_script("Object.defineProperty(navigator, 'webdriver', { get: () => false })")
        ctx.route(lambda u: not u.startswith(BASE), lambda r: r.abort())
        p = ctx.new_page()
        p.goto(BASE + pag, wait_until='load')
        p.wait_for_timeout(1200)
        if fes:
            p.evaluate(fes)
            p.wait_for_timeout(300)
        p.evaluate("Object.defineProperty(document, 'visibilityState', { get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); document.dispatchEvent(new Event('visibilitychange'))")
        p.wait_for_timeout(500)
        ctx.close()
        return list(rebuts)

    r = visita('sobre.html')
    mira('una visita normal: un sol enviament, només amb notes', len(r) == 1 and r[0]['p'] == 'sobre' and r[0]['s'] == 'ordinador'
         and set(r[0]) <= {'p', 's', 'lcp', 'inp', 'cls'} and all(r[0][k] in ('be', 'regular', 'malament') for k in r[0] if k not in 'ps'), r)
    r = visita('es/cims/pica-estats.html' if (ARREL / 'es/cims/pica-estats.html').exists() else 'cims/pica-estats.html', ua=IPHONE)
    mira('en una fitxa: el tipus de pàgina i d\'aparell, no quina', r and {(x['p'], x['s']) for x in r} == {('cims', 'iphone')}, r)

    LLANCA = """const s = document.createElement('script'); s.textContent = "setTimeout(function(){ null.nom_secret; })\\n//# sourceURL=" + location.origin + "/%s"; document.head.appendChild(s)"""
    r = [x for x in visita('sobre.html', LLANCA % 'prova.js?v=12') if 'e' in x]
    mira('un error: el nom, el fitxer i la línia, sense el text', len(r) == 1 and r[0]['e'].startswith('typeerror@prova.js?v=12:') and 'secret' not in json.dumps(r), r)
    r = [x for x in visita('sobre.html', f"for (let i = 0; i < 3; i++) {{ {LLANCA % 'prova.js'} }}".replace('const s', 'let s')) if 'e' in x]
    mira('el mateix error repetit s\'envia un cop', len(r) == 1, r)
    r = [x for x in visita('sobre.html', "for (let i = 0; i < 6; i++) { const m = new Image(); m.src = 'img/no-hi-es-' + i + '.png'; document.body.appendChild(m); }") if 'e' in x]
    mira('un fitxer que falta, i com a molt tres errors per pàgina', len(r) == 3 and r[0]['e'].startswith('nobaixa@img/no-hi-es-'), r)
    r = [x for x in visita('sobre.html', "const m = new Image(); m.src = 'https://exemple.org/x.png'; document.body.appendChild(m); Promise.reject(new TypeError('Failed to fetch')); Promise.reject('res'); 1") if 'e' in x]
    mira('una font externa que falla no compta', r == [], r)
    r = visita('sobre.html#punt=42.6,1.0')
    mira('res de l\'adreça (coordenades) no surt del navegador', r and '42' not in json.dumps(r), r)
    mira('els robots i les nostres proves no compten', visita('sobre.html', robot=True) == [])
    ACTIU = False
    r = visita('sobre.html', LLANCA % 'prova.js')
    actiu = "var SALUT = '';" not in (ARREL / 'comu.js').read_text(encoding='utf-8')
    mira('amb SALUT buit no s\'envia res', actiu or r == [], r)
    br.close()
srv.shutdown()

avui = dt.date(2027, 1, 10)
R = lambda dia, clau, n: {'dia': dia, 'clau': clau, 'n': n}
text, avisos = informe([R('2027-01-09', 'error|index|iphone|typeerror@a.js:1', 2), R('2027-01-10', 'error|index|iphone|typeerror@a.js:1', 1), R('2027-01-10', 'error|clima|android|typeerror@b.js:2', 2),
                        R('2027-01-03', 'error|clima|android|vell@b.js:2', 50), R('2027-01-10', 'lcp|cims|android|be', 20), R('2027-01-10', 'lcp|cims|android|malament', 20),
                        R('2027-01-10', 'inp|cims|android|malament', 10)], avui)
mira('informe: avisa dels errors repetits i de les pàgines lentes amb prou visites', avisos == ['index (iphone): typeerror@a.js:1, 3 vegades', 'cims (android): triga a sortir massa en 50 % de 40 visites'], avisos)
mira('i no compta res de fa més de 7 dies', 'vell@' not in text, text)
mira('sense dades ho diu, en lloc de dir que tot va bé', 'Encara no hi ha cap dada' in informe([], avui)[0])
print(f'{errors} errors')
sys.exit(1 if errors else 0)
