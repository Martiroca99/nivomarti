"""El web al Safari d'un iPhone i al Chrome d'un Android simulats (els navegadors de debò de cada sistema, no una finestra estreta).

python3 .github/scripts/prova_mobils.py iphone|android     (workflow mobils.yml; cal: pip install selenium)

Obre cada pàgina, la recorre i falla si hi ha un error de JavaScript, si la pàgina és més ampla que la pantalla o si un
gràfic o un mapa que es veu és buit. Desa captures a mobils/. Les fonts externes funcionen com per a qualsevol visitant; si
una no respon no compta. No és un mòbil físic: la velocitat, la memòria i la pantalla sota el sol no es proven aquí.
"""
import atexit
import functools
import http.server
import json
import os
import re
import subprocess
import sys
import threading
import time
import urllib.request
import zipfile
from pathlib import Path

from selenium import webdriver
from selenium.common.exceptions import InvalidSessionIdException, WebDriverException

ARREL = Path(__file__).resolve().parents[2]
SORTIDA = ARREL / 'mobils'
PAGINES = ['index.html', 'muntanya.html#pica-estats', 'clima.html', 'hidrologia.html', 'laboratori.html', 'cronica.html', 'validacio.html', 'com-funciona.html',
           'postals.html', 'sortida.html', 'panell.html', 'cims/pica-estats.html', 'refugis/colomers.html', 'estacions/baqueira.html', 'rutes/pica-estats-vallferrera.html', 'es/index.html', 'en/muntanya.html']
IPHONE, IOS = 'iPhone SE (3rd generation)', '18'
CAPTURA = []          # l'ordre que treu una captura de la pantalla per la sortida: la posa cada sistema
IGNORA = ('ViewTransition', 'Transition was', 'ResizeObserver loop', 'Script error', 'Failed to fetch', 'Load failed', 'AbortError', 'NetworkError')

# S'afegeix al principi de cada pàgina: el WebDriver no veu els errors que passen mentre es carrega
RECULL = b'''<script>window.__errors=[];try{sessionStorage.setItem('portada-vista','1');localStorage.setItem('app-avis','no');}catch(e){}
addEventListener('error',function(e){if(e.filename&&e.filename.indexOf(location.origin)===0)__errors.push(e.message+' ('+e.filename.split('/').pop()+':'+e.lineno+')');
else if(e.target&&(e.target.src||e.target.href)&&String(e.target.src||e.target.href).indexOf(location.origin)===0)__errors.push('no es baixa '+(e.target.src||e.target.href));},true);
addEventListener('unhandledrejection',function(e){var r=e.reason;__errors.push(String(r&&r.stack||r).slice(0,300));});</script>'''
# checkVisibility i no offsetParent: el que hi ha dins d'un plec tancat no es veu, i un gràfic allà no té mida fins que s'obre
MIRA = '''var fora = [], vw = document.documentElement.clientWidth;
if (document.documentElement.scrollWidth > vw + 1) { fora.push('la pàgina fa ' + document.documentElement.scrollWidth + ' px i la pantalla ' + vw); }
document.querySelectorAll('.leaflet-container, .maplibregl-map').forEach(function (m) { if (m.checkVisibility() && (m.clientHeight < 100 || m.clientWidth < 100)) { fora.push('mapa sense mida: #' + m.id); } });
if (window.Chart && Chart.getChart) { document.querySelectorAll('canvas').forEach(function (c) { var g = Chart.getChart(c); if (g && c.checkVisibility() && (!c.width || !c.height)) { fora.push('gràfic sense mida: #' + c.id); } }); }
return { errors: window.__errors || ['no s\\'ha pogut escoltar els errors'], fora: fora, alt: document.body.scrollHeight, agent: navigator.userAgent };'''


class Web(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        f = ARREL / self.path.split('?')[0].lstrip('/')
        if f.suffix == '.html' and f.is_file():
            cos = re.sub(rb'<head[^>]*>', lambda m: m.group(0) + RECULL, f.read_bytes(), count=1)
            self.send_response(200)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Content-Length', str(len(cos)))
            self.end_headers()
            self.wfile.write(cos)
        else:
            super().do_GET()


def executa(*a):
    return subprocess.run(a, capture_output=True, text=True, check=True).stdout


def engega(*a):
    # Sense heretar la sortida: si el controlador quedés viu amb ella oberta, el pas de GitHub no s'acabaria mai
    p = subprocess.Popen(a, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    atexit.register(p.kill)


def espera_port(url):
    for _ in range(60):
        try:
            return urllib.request.urlopen(url, timeout=10)
        except OSError:
            time.sleep(1)
    raise SystemExit(f'{url} no respon')


def iphone(port):
    """Safari d'un iPhone petit i amb un iOS que la màquina gratuïta de GitHub pot moure (amb el 17 Pro i l'iOS 26 s'ofegava)."""
    entorns = [r for r in json.loads(executa('xcrun', 'simctl', 'list', 'runtimes', '-j'))['runtimes'] if r['isAvailable'] and r['platform'] == 'iOS']
    entorn = max((r for r in entorns if r['version'].startswith(IOS + '.')), key=lambda r: [int(x) for x in r['version'].split('.')])
    udid = executa('xcrun', 'simctl', 'create', 'prova', IPHONE, entorn['identifier']).strip()
    print(f'{IPHONE}, iOS {entorn["version"]}', flush=True)
    inici = time.time()
    pas = lambda que: print(f'{time.time() - inici:4.0f} s · càrrega {os.getloadavg()[0]:.0f} de {os.cpu_count()} · {que}', flush=True)
    CAPTURA[:] = ['xcrun', 'simctl', 'io', udid, 'screenshot', '-']
    executa('xcrun', 'simctl', 'boot', udid)
    executa('xcrun', 'simctl', 'bootstatus', udid, '-b')
    pas('engegat')
    # Un iPhone acabat de crear es passa uns minuts indexant i ofega la màquina de GitHub: fins que no afluixa, ni safaridriver respon
    subprocess.run(['xcrun', 'simctl', 'openurl', udid, f'http://127.0.0.1:{port}/404.html'], timeout=300)
    pas('Safari obert')
    while os.getloadavg()[0] > 2 * os.cpu_count() and time.time() < inici + 420:
        time.sleep(10)
    pas('a punt')
    engega('safaridriver', '-p', '4444')
    espera_port('http://127.0.0.1:4444/status')
    op = webdriver.SafariOptions()
    op.set_capability('platformName', 'iOS')
    op.set_capability('safari:useSimulator', True)
    op.set_capability('safari:deviceUDID', udid)
    for intent in range(4):
        try:
            d = webdriver.Remote('http://127.0.0.1:4444', options=op)
            break
        except WebDriverException as e:
            print(f'El Safari encara no respon (intent {intent + 1}): {str(e.msg)[:200]}', flush=True)
            if intent == 3:
                raise
            time.sleep(15)
    return d, f'http://127.0.0.1:{port}/'


def android(port):
    """Chrome de l'emulador, amb el chromedriver de la seva mateixa versió."""
    versio = re.search(r'versionName=([\d.]+)', executa('adb', 'shell', 'dumpsys', 'package', 'com.android.chrome')).group(1)
    print(f'Android {executa("adb", "shell", "getprop", "ro.build.version.release").strip()}, Chrome {versio}', flush=True)
    CAPTURA[:] = ['adb', 'exec-out', 'screencap', '-p']
    executa('adb', 'reverse', f'tcp:{port}', f'tcp:{port}')
    with urllib.request.urlopen('https://googlechromelabs.github.io/chrome-for-testing/latest-versions-per-milestone-with-downloads.json', timeout=60) as r:
        baixades = json.load(r)['milestones'][versio.split('.')[0]]['downloads']['chromedriver']
    zip_ = SORTIDA / 'chromedriver.zip'
    urllib.request.urlretrieve(next(b['url'] for b in baixades if b['platform'] == 'linux64'), zip_)
    with zipfile.ZipFile(zip_) as z:
        z.extractall('/tmp/chromedriver')
    zip_.unlink()
    prog = next(Path('/tmp/chromedriver').rglob('chromedriver'))
    prog.chmod(0o755)
    engega(str(prog), '--port=9515')
    espera_port('http://127.0.0.1:9515/status')
    op = webdriver.ChromeOptions()
    op.add_experimental_option('androidPackage', 'com.android.chrome')
    op.add_argument('--disable-fre')
    op.add_argument('--no-first-run')
    return webdriver.Remote('http://127.0.0.1:9515', options=op), f'http://127.0.0.1:{port}/'


def main():
    quin = sys.argv[1]
    SORTIDA.mkdir(exist_ok=True)
    # Si el simulador va caure a mitges, es continua per la pàgina on s'havia quedat (mobils.yml en torna a engegar un)
    caigut = SORTIDA / 'caigut'
    abans = json.loads(caigut.read_text(encoding='utf-8')) if caigut.exists() else {'files': [], 'problemes': 0}
    caigut.unlink(missing_ok=True)
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Web, directory=str(ARREL)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    d, base = {'iphone': iphone, 'android': android}[quin](srv.server_port)
    d.set_page_load_timeout(90)
    d.set_script_timeout(60)
    problemes, files = abans['problemes'], abans['files']
    for pag in PAGINES[len(files):]:
        def captura(nom):
            # La fa el sistema i no pas el navegador: la del navegador el deixava aturat 10 segons o més i tombava la prova
            try:
                foto = subprocess.run(CAPTURA, capture_output=True, timeout=40).stdout
                if foto:
                    (SORTIDA / nom).write_bytes(foto)
            except subprocess.TimeoutExpired:
                print(f'{nom}: sense captura', flush=True)

        def obre():
            d.get('about:blank')
            d.get(base + pag)
            time.sleep(3)
            nom = f'{quin}-{re.sub("[^a-z0-9]+", "-", pag.replace(".html", ""))}'
            captura(f'{nom}.png')
            alt = d.execute_script('return document.body.scrollHeight')
            for y in range(0, min(alt, 16000), 700):
                d.execute_script(f'window.scrollTo(0, {y})')
                time.sleep(.12)
            time.sleep(1)
            r = d.execute_script(MIRA)
            captura(f'{nom}-baix.png')
            return [e for e in r['errors'] if not any(i in e for i in IGNORA)] + r['fora']
        for intent in (1, 2):           # un simulador carregat pot fallar un cop: només compta si torna a passar
            try:
                mals = obre()
            except InvalidSessionIdException:
                # No és cap error del web: es diu i s'acaba, perquè les pàgines que falten sortirien totes malament
                print(f'::warning::{quin}: el simulador ha caigut a {pag}. Queden {len(PAGINES) - len(files)} pàgines sense provar.')
                caigut.write_text(json.dumps({'files': files, 'problemes': problemes}), encoding='utf-8')
                return 2
            except WebDriverException as e:
                mals = ['no carrega: ' + str(e.msg).splitlines()[0][:200]]
            if not mals:
                break
            print(f'{pag}, intent {intent}: {"; ".join(mals)[:400]}', flush=True)
        mals = list(dict.fromkeys(mals))
        problemes += len(mals)
        for m in mals:
            print(f'::error::{quin} · {pag}: {m}')
        files.append(f'| {pag} | {"; ".join(mals) or "bé"} |')
        print(('ERROR ' if mals else 'ok    ') + pag, flush=True)
    agent = d.execute_script('return navigator.userAgent')
    d.quit()
    (SORTIDA / f'{quin}.md').write_text(f'### {quin}: {len(PAGINES)} pàgines, {problemes} problemes\n\n{agent}\n\n| Pàgina | Resultat |\n|---|---|\n' + '\n'.join(files) + '\n', encoding='utf-8')
    return 1 if problemes else 0


if __name__ == '__main__':
    sys.exit(main())
