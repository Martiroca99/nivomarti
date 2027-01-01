"""Reprodueix un tall de la capa blanca amb Chromium, l'app i el service worker reals.
Requereix playwright i Chromium. Indica CHROMIUM si no és al camí de Playwright.
"""
from collections import Counter
import http.server, json, os, re, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ARREL = Path(__file__).resolve().parents[2]
CAPA = '/dades/mapa_neu_capa_blanc.webp'
ACTUAL = json.loads((ARREL / 'dades/actual.json').read_text(encoding='utf-8'))
MAPA = ACTUAL.get('est',{}).get('mapa') or ACTUAL['mapa']
VERSIO = MAPA.get('v') or MAPA['data']
COMPTES = Counter()

class Local(http.server.SimpleHTTPRequestHandler):
    fase = 'inici'
    def __init__(self,*args,**kwargs):
        super().__init__(*args,directory=str(ARREL),**kwargs)
    def log_message(self,*args):
        pass
    def dona(self,cos,tipus):
        self.send_response(200)
        self.send_header('Content-Type',tipus)
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Length',str(len(cos)))
        self.end_headers()
        self.wfile.write(cos)
    def do_GET(self):
        COMPTES[self.path] += 1
        if self.fase=='fora':
            self.close_connection=True
            return
        if self.path=='/prova.html':
            self.dona(b'<!doctype html><html class="app-mobil" lang="ca"><meta charset="utf-8"><body><main></main></body></html>','text/html')
        elif self.path=='/dades/actual.json' and self.fase=='inici':
            copia=json.loads(json.dumps(ACTUAL))
            (copia.get('est',{}).get('mapa') or copia['mapa'])['v']='prova-anterior'
            copia['actualitzat']='prova-anterior'
            self.dona(json.dumps(copia).encode(),'application/json')
        elif self.fase=='tall' and self.path.startswith(CAPA+'?v='):
            self.send_error(503)
        else:
            super().do_GET()

def prova():
    srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),Local)
    threading.Thread(target=srv.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as pl:
            b=pl.chromium.launch(executable_path=os.getenv('CHROMIUM') or None)
            ctx=b.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,locale='ca-ES')
            p=ctx.new_page()
            p.on('pageerror',lambda e: print(e,flush=True))
            p.goto('http://127.0.0.1:%s/prova.html'%srv.server_port)
            p.evaluate("""async()=>{await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready}""")
            p.wait_for_function('!!navigator.serviceWorker.controller')
            p.set_default_timeout(60000)
            res=p.evaluate("""()=>new Promise(resolve=>{
              navigator.serviceWorker.addEventListener('message',e=>{if(e.data.tipus.startsWith('estat-'))resolve(e.data)},{once:true});
              navigator.serviceWorker.controller.postMessage({tipus:'desa-estat',llengua:''})
            })""")
            assert res['tipus']=='estat-desat',res
            print('Paquet anterior complet',flush=True)
            Local.fase='tall'
            p.evaluate("""() => { const iv=window.setInterval; window.setInterval=(f,t,...args)=>iv(f,t===1000?50:t,...args); }""")
            p.add_script_tag(url='/app.js')
            p.wait_for_function("""document.body.innerText.includes('Descàrrega incompleta')""")
            assert p.evaluate("localStorage.getItem('app-estat:')") is None
            assert p.evaluate('url=>caches.match(url).then(Boolean)', CAPA+'?v=prova-anterior')
            assert not p.evaluate('url=>caches.match(url).then(Boolean)', CAPA+'?v='+VERSIO)
            print('503: còpia conservada i descàrrega marcada incompleta',flush=True)
            Local.fase='fora'
            ctx.set_offline(True)
            p.wait_for_function('!navigator.onLine')
            anterior=p.evaluate("()=>fetch('/dades/actual.json').then(r=>r.json()).then(a=>a.actualitzat)")
            assert anterior=='prova-anterior', anterior
            Local.fase='xarxa'
            ctx.set_offline(False)
            p.wait_for_function("""JSON.parse(localStorage.getItem('app-estat:')||'{}').confirmat===true""")
            assert 'Descàrrega incompleta' not in p.locator('body').inner_text()
            assert COMPTES[CAPA+'?v='+VERSIO]==2
            assert not p.evaluate('url=>caches.match(url).then(Boolean)', CAPA+'?v=prova-anterior')
            assert p.evaluate('url=>caches.match(url).then(Boolean)', CAPA+'?v='+VERSIO)
            print('Reconnexió: reintent correcte, cap avís, marca confirmada',flush=True)
            Local.fase='fora'
            ctx.set_offline(True)
            comprova="""url=>fetch(url).then(r=>r.status===200).catch(()=>false)"""
            for part in MAPA['capes']['neu_parts']:
                for camp in ('fitxer','blanc'):
                    if part.get(camp):
                        assert p.evaluate(comprova, '/'+part[camp]+'?v='+VERSIO),part[camp]
            index=(ARREL/'index.html').read_text(encoding='utf-8')
            for llista in re.findall(r'window\.scripts(?:Diferits|Grafics)\s*=\s*\[([^\]]*)\]',index):
                for f in re.findall(r"""['"]([^'"]+\.js[^'"]*)['"]""",llista):
                    assert p.evaluate(comprova,'/'+f),f
            print('Sense connexió: peces PNG, WebP i scripts diferits disponibles')
            b.close()
    finally:
        srv.shutdown()
        srv.server_close()

if __name__=='__main__':
    prova()
