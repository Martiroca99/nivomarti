"""Prova de fum: obre cada pàgina (ca, es, en, mòbil) i falla si hi ha errors de JavaScript
o fitxers del web que no es troben (404). Les fonts externes es tallen: només es prova el nostre codi.

python3 .github/scripts/fum.py   (cal: pip install playwright && playwright install chromium)
"""
import functools
import http.server
import os
import sys
import threading

from playwright.sync_api import sync_playwright

ARREL = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
PAGINES = os.environ.get('FUM_PAGINES', '').split(',') if os.environ.get('FUM_PAGINES') else ['index.html', 'index.html#presenta', 'muntanya.html#pica-estats', 'muntanya.html#punt=42.6000,1.0000', 'clima.html',
           'hidrologia.html', 'neu3d.html', 'laboratori.html', 'validacio.html', 'cronica.html', 'com-funciona.html',
           'postals.html', 'premsa.html', 'sobre.html', 'sortida.html', 'cims/pica-estats.html', 'refugis/colomers.html', 'estacions/baqueira.html',
           'rutes/pica-estats-vallferrera.html', 'gruix/bonaigua.html', 'andorra/index.html', 'arago/index.html',
           'luchon-navarra/index.html', 'catalunya-nord-arieja/index.html']
# FUM_IDIOMA (ca, es o en): només aquell idioma, per repartir la prova en tres màquines
IDIOMES = {'ca': '', 'es': 'es/', 'en': 'en/'}
if os.environ.get('FUM_IDIOMA'):
    IDIOMES = {os.environ['FUM_IDIOMA']: IDIOMES[os.environ['FUM_IDIOMA']]}
NOMES_CA = ['panell.html', 'butlleti.html', 'widget.html']
# Avisos del navegador que no depenen del nostre codi
IGNORA = ('ViewTransition', 'Transition was aborted', 'ResizeObserver loop')

# Servidor local amb el web a l'arrel, com al domini publicat
web = ARREL
class Silenci(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Silenci, directory=web))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:%d/' % srv.server_port

problemes = []
with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None, args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
    dev = pw.devices['Pixel 7']
    feines = [(l, p) for l in IDIOMES.values() for p in PAGINES] + [('', p) for p in NOMES_CA if 'ca' in IDIOMES]
    def obre(lang, pag):
        ctx = br.new_context(**dict(dev, device_scale_factor=1), service_workers='block')
        ctx.add_init_script("try { sessionStorage.setItem('portada-vista', '1'); localStorage.setItem('app-avis', 'no'); } catch (e) {}")
        ctx.route(lambda u: not u.startswith(BASE[:-10]), lambda r: r.abort())
        p = ctx.new_page()
        nom = lang + pag
        errs = []
        p.on('pageerror', lambda e, errs=errs: errs.append('error JS: ' + str(e)[:200]))
        p.on('response', lambda r, errs=errs: r.status >= 400 and r.url.startswith(BASE) and errs.append('%d %s' % (r.status, r.url[len(BASE):])))
        try:
            p.goto(BASE + nom, wait_until='load', timeout=45000)
            p.wait_for_timeout(1500)
            p.evaluate("""async () => { document.querySelectorAll('details').forEach(d => d.open = true);
              for (let y = 0; y < document.body.scrollHeight; y += 700) { window.scrollTo({ top: y, behavior: 'instant' }); await new Promise(r => setTimeout(r, 60)); } }""")
            p.wait_for_timeout(1500)
        except Exception as e:  # noqa: BLE001
            errs.append('no carrega: ' + str(e).splitlines()[0][:150])
        errs = [e for e in errs if not any(i in e for i in IGNORA)]
        ctx.close()
        return nom, list(dict.fromkeys(errs))

    for lang, pag in feines:
        nom, errs = obre(lang, pag)
        if errs:      # un ordinador de GitHub carregat pot fer fallar una pàgina un cop: només compta si torna a fallar
            print('::warning::%s ha fallat i es torna a provar: %s' % (nom, '; '.join(errs)[:300]), flush=True)
            nom, errs = obre(lang, pag)
        for e in errs:
            problemes.append('%s: %s' % (nom, e))
            print('::error::%s: %s' % (nom, e))
        print(('ok    ' if not errs else 'ERROR ') + nom, flush=True)
    br.close()
srv.shutdown()
print('%d pàgines, %d problemes' % (len(feines), len(problemes)))
sys.exit(1 if problemes else 0)
