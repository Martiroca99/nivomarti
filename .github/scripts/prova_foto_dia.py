"""La capa «Foto del satèl·lit» dels mapes (26-12-2026: «quan posem imatge sentinel del dia només surt el Pirineu català»).

Era una sola imatge rectangular del Pirineu català, amb una falca negra a l'est, tota del mateix dia encara que la neu de cada
regió fos d'un altre, i amb la neu pintada a sobre que la tapava. Es comprova:
  --dades   les rajoles d'img/foto-dia/ (scripts/foto_dia.py): totes les zones de totes les regions hi surten, sense negre, sense
            cap vora recta, amb la data de cada zona; i les regles que trien el dia (si hi ha rasterio i scipy)
  --web     al navegador, mòbil i ordinador: no es baixa res fins que s'activa; surt a totes les regions; la neu s'amaga i torna;
            es diuen les dates, també en castellà i anglès; i si falla la xarxa, el mapa queda com estava i es pot tornar a provar
Sense cap opció, tot.

python3 .github/scripts/prova_foto_dia.py [--dades | --web]   (cal: pip install pillow numpy; per a --web, playwright)
"""
import base64
import functools
import http.server
import json
import math
import os
import sys
import threading

ARREL = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
FOTO = os.path.join(ARREL, 'img', 'foto-dia')
REGIONS = {'Pirineu català': '', 'andorra': 'andorra', 'arago': 'arago', 'catalunya-nord-arieja': 'catalunya-nord-arieja', 'luchon-navarra': 'luchon-navarra'}
MAX_MB = 6
mals = []


def cal(be, text):
    if not be:
        mals.append(text)
        print('::error::' + text)


def llegeix(*cami):
    with open(os.path.join(ARREL, *cami), encoding='utf-8') as f:
        return json.load(f)


def dades():
    import numpy as np
    from PIL import Image, ImageDraw
    ll = llegeix('img', 'foto-dia', 'llista.json')
    diu = {'%s/%s.webp' % (z, t) for z, ts in ll['rajoles'].items() for t in ts}
    hi_ha = {os.path.relpath(os.path.join(c, f), FOTO).replace(os.sep, '/') for c, _, fs in os.walk(FOTO) for f in fs if f.endswith('.webp')}
    cal(diu == hi_ha, 'la llista i les rajoles no quadren: %s' % sorted(diu ^ hi_ha)[:5])
    mb = sum(os.path.getsize(os.path.join(FOTO, f)) for f in hi_ha) / 1e6
    cal(mb <= MAX_MB, 'la foto pesa %.1f MB (màxim %d)' % (mb, MAX_MB))

    # La foto sencera al nivell 9 (110 m per píxel), i cada zona a sobre
    z, n = 9, 512
    xy = [tuple(map(int, t.split('/'))) for t in ll['rajoles'][str(z)]]
    x0, y0 = min(x for x, _ in xy), min(y for _, y in xy)
    a = np.zeros(((max(y for _, y in xy) - y0 + 3) * n, (max(x for x, _ in xy) - x0 + 3) * n, 4), 'uint8')     # amb un marc buit
    for x, y in xy:
        i, j = (x - x0 + 1) * n, (y - y0 + 1) * n
        with Image.open(os.path.join(FOTO, str(z), str(x), '%d.webp' % y)) as im:
            a[j:j + n, i:i + n] = im.convert('RGBA')
    alfa = a[..., 3].astype('int16')

    def px(lon, lat):
        k = 2 ** z * n
        return ((lon + 180) / 360 * k - (x0 - 1) * n, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * k - (y0 - 1) * n)
    fora = {'País Basc Nord': 50}       # la punta de ponent és sempre fora de la passada del satèl·lit, i la foto s'hi va esvaint
    for regio, carpeta in REGIONS.items():
        dies = ll['dies'].get(regio, {})
        amb_data = [nom for noms in dies.values() for nom in noms]
        for f in llegeix(carpeta, 'dades', 'zones.geojson')['features']:
            nom, g = f['properties']['nom'], f['geometry']
            cal(amb_data.count(nom) == 1, '%s (%s) ha de tenir una data i una de sola' % (nom, regio))
            m = Image.new('1', a.shape[1::-1])
            d = ImageDraw.Draw(m)
            for pol in (g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]):
                d.polygon([px(*c[:2]) for c in pol[0]], fill=1)
            m = np.asarray(m)
            ple = 100 * (alfa[m] >= 250).mean()
            cal(ple >= fora.get(nom, 98), '%s (%s): la foto només en cobreix el %d %%' % (nom, regio, ple))
    negre = (a[..., :3].max(-1) < 4) & (alfa > 60)
    cal(negre.sum() < 50, 'hi ha %d píxels negres: és el «sense imatge» de Sentinel-2' % negre.sum())
    salt = max(np.abs(np.diff(alfa, axis=0)).max(), np.abs(np.diff(alfa, axis=1)).max())
    cal(salt <= 60, 'la foto s\'acaba de cop en algun lloc (salt de %d en la transparència)' % salt)

    try:
        sys.path.insert(0, os.path.join(ARREL, 'scripts'))
        import foto_dia
    except ImportError as e:
        print('Sense %s: no es proven les regles que trien el dia' % e.name)
    else:
        for vist, seu, bo, que in (
                ([99, 80], 1, 1, 'amb quatre núvols, el dia de la seva neu'),
                ([99, 95], 0, 0, 'una imatge més nova que la de la seva neu no es fa servir si la seva es veu'),
                ([95, 90, 12], 2, 1, 'si el dia de la neu és ennuvolat, la més nova que es vegi bé'),
                ([40, 70, 5], 2, 1, 'si cap no es veu bé, la més clara'),
                ([0, 0, 0], 1, 1, 'si no se\'n veu cap, la de la neu')):
            cal(foto_dia.tria_dia(vist, seu) == bo, 'tria_dia: ' + que)
        # Una foto endarrerida no atura mai la publicació de la neu: diu les seves dates. Només s'avisa
        if ll['signatura'] != json.loads(json.dumps(foto_dia.signatura(foto_dia.peces()))):
            print('::notice::Hi ha imatges més noves que la foto: la refarà foto-dia.yml')
    print('Dades: %d rajoles, %.1f MB' % (len(hi_ha), mb))


TESELA = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=')
LLOCS = {'Aragó': (42.66, 0.05), 'Navarra': (42.95, -1.0), 'Luchon': (42.72, 0.55), 'Andorra': (42.55, 1.55), 'Canigó': (42.52, 2.45), 'Ter': (42.35, 2.2), 'Aran': (42.72, 0.85)}
PAGINES = [('index.html', 390, 844, True), ('index.html', 1440, 900, False), ('es/index.html', 360, 740, True), ('en/arago/index.html', 390, 844, True), ('andorra/index.html', 412, 915, True)]
DIU = {'ca': ('Foto del satèl·lit:', "No s'ha pogut carregar"), 'es': ('Foto del satélite:', 'No se ha podido cargar'), 'en': ('Satellite photo:', 'could not be loaded')}
GANXO = """(() => { let v; Object.defineProperty(window, 'L', { configurable: true, get: () => v, set: (x) => { v = x;
  if (x && x.Map && !x.vist) { x.vist = 1; x.Map.addInitHook(function () { if (this.getContainer().id === 'mapa-int') { window.MAPA = this; } }); } } }); })();
try { sessionStorage.setItem('portada-vista', '1'); localStorage.setItem('app-avis', 'no'); } catch (e) {}
// Casella d'una capa pel seu lloc a la llista: 0, la foto; 1, la neu; o pel text
window.CAPA = (q) => { const ls = [...document.querySelectorAll('#mapa-int .leaflet-control-layers-overlays label')];
  return (typeof q === 'number' ? ls[q] : ls.find((l) => new RegExp(q).test(l.textContent))).querySelector('input'); };
window.ESTAT = () => ({ neu: CAPA(1).checked, foto: CAPA(0).checked, pintada: !!document.querySelector('#mapa-int .capa-neu'), peu: document.getElementById('mapa-foto-dia').hidden ? '' : document.getElementById('mapa-foto-dia').innerText });
// La rajola de la foto que hi ha al mig del mapa, si ja és baixada, i el que es passa del seu lloc
window.RAJOLA = () => { const r = MAPA.getContainer().getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
  for (const i of MAPA.getPane('foto-dia').querySelectorAll('img')) { const b = i.getBoundingClientRect();
    if (b.left <= x && b.right >= x && b.top <= y && b.bottom >= y && i.complete && i.naturalWidth === 512) { return { url: i.src, mes: b.width - 256 * Math.pow(2, MAPA.getZoom() - i.src.match(/foto-dia\\/(\\d+)/)[1]) }; } }
  return null; };"""


class Silenci(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def una(pw, base, cas):
    pag, w, h, mobil = cas
    idioma = pag[:2] if pag[:3] in ('es/', 'en/') else 'ca'
    nom = '%s %d px' % (pag, w)
    exe = os.environ.get('CHROMIUM')
    br = pw.chromium.launch(**({'executable_path': exe} if exe else {}))
    ctx = br.new_context(viewport={'width': w, 'height': h}, has_touch=mobil, is_mobile=mobil, service_workers='block')
    ctx.set_default_timeout(20000)
    ctx.add_init_script(GANXO)
    ctx.route(lambda u: not u.startswith(base), lambda r: r.fulfill(status=200, content_type='image/png', body=TESELA) if r.request.resource_type == 'image' else r.abort())
    p, baixat, trencat = ctx.new_page(), [], [True]
    p.on('pageerror', lambda e: cal(False, '%s: error de JavaScript: %s' % (nom, e)))
    p.on('response', lambda r: cal(r.status < 400 or trencat[0], '%s: %d a %s' % (nom, r.status, r.url)) if 'img/foto-dia/' in r.url else None)
    p.on('request', lambda r: baixat.append(r.url) if 'img/foto-dia/' in r.url else None)
    p.route('**/img/foto-dia/llista.json', lambda r: r.abort() if trencat[0] else r.continue_())
    p.goto(base + pag, wait_until='load')
    p.evaluate("document.getElementById('mapa-neu').scrollIntoView()")
    p.wait_for_selector('path.zona-contorn', state='attached')
    p.wait_for_function('() => window.MAPA && ESTAT().pintada')

    def toca(q):
        p.evaluate('(q) => CAPA(q).click()', q)
        p.wait_for_timeout(250)

    def estat(neu, foto, que):
        e = p.evaluate('() => ESTAT()')
        cal((e['neu'], e['pintada'], e['foto']) == (neu, neu, foto), '%s: %s (%s)' % (nom, que, e))
        return e['peu']
    cal(not baixat, '%s: la foto es baixa sense que ningú l\'hagi demanada' % nom)
    # Sense xarxa: s'avisa, la casella es destria i la neu torna. I quan torna la xarxa, va
    toca(0)
    p.wait_for_function('() => !CAPA(0).checked && CAPA(1).checked')
    p.wait_for_timeout(250)
    cal(DIU[idioma][1] in estat(True, False, 'si la foto falla, el mapa ha de quedar com estava'), nom + ': no diu que la foto ha fallat')
    trencat[0] = False
    toca(0)
    p.wait_for_function("() => document.querySelector('#mapa-int .capa-dies')")
    p.wait_for_timeout(300)
    peu = estat(False, True, 'amb la foto, la neu pintada s\'ha d\'amagar')
    dies = {d for r in llegeix('img', 'foto-dia', 'llista.json')['dies'].values() for d in r}
    cal(DIU[idioma][0] in peu, '%s: el peu no parla de la foto: %s' % (nom, peu))
    panell = p.evaluate("() => document.querySelector('#mapa-int .capa-dies').textContent")
    for d in dies:
        dia = '%d ' % int(d[8:])
        cal(dia in peu and dia in panell, '%s: no diu que hi ha foto del dia %s («%s», «%s»)' % (nom, d, peu, panell))
    for lloc, c in LLOCS.items():
        for z in (8, 13) if lloc in ('Luchon', 'Ter') else (11,):
            p.evaluate('([c, z]) => MAPA.setView(c, z, { animate: false })', [c, z])
            try:
                p.wait_for_function('() => RAJOLA()', timeout=8000)
            except Exception:
                cal(False, '%s: la foto no surt a %s (zoom %d)' % (nom, lloc, z))
                continue
            mes = p.evaluate('() => RAJOLA().mes')
            cal(0 <= mes <= 1.01, '%s: a zoom %d les rajoles se sobreposen %.1f px i s\'hi veu un graó' % (nom, z, mes))
    toca(1)
    estat(True, True, 'la neu s\'ha de poder tornar a posar sobre la foto')
    toca(0)
    cal(not estat(True, False, 'en treure la foto, la neu es queda'), nom + ': el peu encara parla de la foto')
    toca(1)
    toca(0)
    toca(0)
    estat(False, False, 'si la neu ja era apagada, en treure la foto no s\'ha d\'encendre')
    toca(1)
    if pag == 'index.html':     # les hores de sol també amaguen la neu: entre totes dues no l'han de tornar a pintar sobre la foto
        toca(0)
        toca('[Hh]ores de sol')
        toca('[Hh]ores de sol')
        estat(False, True, 'en treure el sol, la neu no ha de tapar la foto')
        toca(0)
        p.wait_for_timeout(200)
        estat(True, False, 'en treure la foto, la neu ha de tornar')
    br.close()
    print('Web:', nom)


def web():
    from concurrent.futures import ThreadPoolExecutor
    from playwright.sync_api import sync_playwright
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Silenci, directory=ARREL))
    threading.Thread(target=srv.serve_forever, daemon=True).start()

    def fil(cas):
        with sync_playwright() as pw:
            una(pw, 'http://127.0.0.1:%d/' % srv.server_port, cas)
    with ThreadPoolExecutor(3) as ex:
        list(ex.map(fil, PAGINES))


if '--web' not in sys.argv:
    dades()
if '--dades' not in sys.argv:
    web()
print('Foto del satèl·lit: %d problemes' % len(mals))
sys.exit(1 if mals else 0)
