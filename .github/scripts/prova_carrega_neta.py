#!/usr/bin/env python3
"""Una pàgina no baixa dues vegades la neu ni salta sota el dit mentre arriben les dades (26-12-2026).

En una connexió lenta es va mesurar que:
  - «A la muntanya» demanava per avançat la capa de la imatge sencera i després en pintava una altra, la de les zones de l'est;
  - la portada pintava de lluny cinc capes de 3.000 píxels d'ample en un mapa de pocs centenars;
  - a Clima, la fitxa de l'última gran nevada i l'atles arribaven tard i empenyien avall tot el que hi ha a sota.

Es comprova:
  - que la portada (mòbil i ordinador) i «A la muntanya» baixen una sola capa de neu del Pirineu català, i que és la que pinten;
  - que de lluny, al mòbil, la de la portada és la reduïda (capes.neu_lluny) i, si no hi és, la sencera la supleix;
  - que a «A la muntanya» passa el mateix amb la blava (neu_lluny_blau; la sencera hi baixa igualment, per llegir la neu de cada lloc),
    i que la neu ja es veu abans que arribin els scripts, al mateix lloc on després la deixa el mapa (29-12-2026);
  - que al mòbil, de les altres regions, la portada només baixa les franges de neu que es veuen, i les altres quan s'hi arrossega el mapa;
  - que a Clima, amb les dades retingudes, res no es mou quan arriben; i que si fallen, no hi queda cap buit.

python3 .github/scripts/prova_carrega_neta.py   (cal: pip install playwright && playwright install chromium)
"""
import concurrent.futures
import functools
import http.server
import json
import os
import re
import sys
import threading

from playwright.sync_api import sync_playwright

ARREL = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
INICI = "try { sessionStorage.setItem('portada-vista', '1'); localStorage.setItem('app-avis', 'no'); } catch (e) {}"
MOBIL = {'viewport': {'width': 390, 'height': 844}, 'has_touch': True, 'is_mobile': True, 'device_scale_factor': 3}
SOBRETAULA = {'viewport': {'width': 1440, 'height': 900}}
DENSA = {'viewport': {'width': 1440, 'height': 900}, 'device_scale_factor': 2}
NEU = re.compile(r'^dades/(est/)?mapa_neu_capa[^?]*')
PINTADA = "[...document.querySelectorAll('#%s img.capa-neu, #%s .leaflet-overlay-pane img')].filter((i) => i.naturalWidth && /^blob:|\\/dades\\/(est\\/)?mapa_neu_capa/.test(i.src)).map((i) => i.src.split('?')[0])"
SALTS = """window.SALTS = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (!e.hadRecentInput) {
  SALTS.push([e.value, e.sources.map((s) => { const n = s.node && (s.node.nodeType === 1 ? s.node : s.node.parentElement); return n ? (n.closest('section') || n).id + ' ' + n.className : ''; }).join(', ')]); } })).observe({ type: 'layout-shift' });"""


class Silenci(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def capes_neu(_=None):
    with open(os.path.join(ARREL, 'dades', 'actual.json'), encoding='utf-8') as f:
        a = json.load(f)
    return ((a.get('est') or {}).get('mapa') or a['mapa'])['capes']['neu']


CAIXA = """(s) => { const m = document.getElementById('m-mapa'), i = m && m.querySelector(s); if (!i || !i.complete || !i.naturalWidth) { return null; }
  const a = m.getBoundingClientRect(), b = i.getBoundingClientRect(); return [b.left - a.left, b.top - a.top, b.width, b.height]; }"""


def previa(br, base, mals, mida, fosc):
    """Amb Leaflet retingut, la neu d'«A la muntanya» ja es veu; quan el mapa arriba, la deixa al mateix lloc, i la vista prèvia se'n va."""
    nom = 'muntanya.html %d@%s%s: ' % (mida['viewport']['width'], mida.get('device_scale_factor', 1), ' fosc' if fosc else '')
    ctx = br.new_context(service_workers='block', color_scheme='dark' if fosc else 'light', **mida)
    ctx.add_init_script(INICI)
    retingut = []
    ctx.route(lambda u: not u.startswith(base), lambda r: r.abort())
    ctx.route('**/leaflet.js*', lambda r: retingut.append(r))
    p, errors = ctx.new_page(), []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.goto(base + 'muntanya.html', wait_until='commit')
    color = "(s) => { const c = getComputedStyle(document.querySelector('#m-mapa ' + s)); return [c.filter, c.opacity]; }"
    try:
        p.wait_for_function('() => (%s)(".mapa-previa")' % CAIXA, timeout=15000)
        p.wait_for_timeout(500)
        abans, to = p.evaluate(CAIXA, '.mapa-previa'), p.evaluate(color, '.mapa-previa')
        while retingut:
            retingut.pop().continue_()
        p.wait_for_function('() => (%s)("img.capa-neu") && !document.querySelector(".mapa-previa")' % CAIXA, timeout=20000)
    except Exception:
        mals.append(nom + 'la neu no es veu abans que el mapa, o la vista prèvia no se\'n va (%s)' % '; '.join(errors)[:200])
        ctx.close()
        return
    ara, tara = p.evaluate(CAIXA, 'img.capa-neu'), p.evaluate(color, 'img.capa-neu')
    dif = max(abs(x - y) for x, y in zip(abans, ara))
    print('  %sla neu surt abans que el mapa i es mou %.1f px' % (nom, dif), flush=True)
    if dif > 2 or to != tara:
        mals.append(nom + 'la neu salta quan arriba el mapa: %s %s, i després %s %s' % (abans, to, ara, tara))
    ctx.close()


def franges(br, base, mals):
    """De les altres regions, al mòbil, només les franges de neu que es veuen; les altres, en arrossegar el mapa."""
    ctx = br.new_context(service_workers='block', **MOBIL)
    ctx.add_init_script(INICI)
    ctx.route(lambda u: not u.startswith(base), lambda r: r.abort())
    p, vistes = ctx.new_page(), set()
    p.on('request', lambda r: vistes.add(r.url[len(base):].split('?')[0]) if re.search(r'^(arago|luchon-navarra)/dades/.*mapa_neu_capa', r.url[len(base):]) else None)
    p.goto(base + 'index.html', wait_until='load')
    p.evaluate("document.getElementById('mapa-int').scrollIntoView({ block: 'center' })")
    p.wait_for_function("() => [...document.querySelectorAll('#mapa-int img')].some((i) => i.naturalWidth && /\\/arago\\/dades\\//.test(i.src))", timeout=20000)
    p.wait_for_timeout(1500)
    primeres, totes = set(vistes), 0
    for reg in ('arago', 'luchon-navarra'):
        with open(os.path.join(ARREL, reg, 'dades', 'actual.json'), encoding='utf-8') as f:
            a = json.load(f)
        parts = len(((a.get('est') or {}).get('mapa') or a['mapa'])['capes'].get('lluny_parts', []))
        seves = [v for v in primeres if v.startswith(reg + '/')]
        totes += parts
        if not parts:
            print('::warning::%s/dades/actual.json no té franges (lluny_parts, scripts/neu_blanca.py)' % reg)
        elif not seves or len(seves) >= parts or not all(re.search(r'_lluny_\d+\.webp$', v) for v in seves):
            mals.append('index.html al mòbil: de %s baixa %s, i només ha de baixar les franges que es veuen' % (reg, sorted(seves)))
    # Amb un dit, el mapa gran: la neu de ponent ha d'arribar tota sola
    c = p.evaluate("(() => { const r = document.getElementById('mapa-int').getBoundingClientRect(); return [r.left + 40, r.top + r.height / 2, r.width - 80]; })()")
    cdp = ctx.new_cdp_session(p)
    for _ in range(3):
        toc = lambda t, x: cdp.send('Input.dispatchTouchEvent', {'type': t, 'touchPoints': [] if t == 'touchEnd' else [   # noqa: E731
            {'x': x, 'y': c[1], 'id': 0}, {'x': x + 30, 'y': c[1] + 60, 'id': 1}]})
        toc('touchStart', c[0])
        for k in range(1, 11):
            toc('touchMove', c[0] + c[2] * k / 10 * 0.85)
            p.wait_for_timeout(20)
        toc('touchEnd', 0)
        p.wait_for_timeout(700)
    p.wait_for_timeout(1000)
    print('  index.html al mòbil: %d franges de neu veïna de %d, i %d després d\'arrossegar el mapa' % (len(primeres), totes, len(vistes)), flush=True)
    if totes and len(vistes) <= len(primeres):
        mals.append('index.html al mòbil: en arrossegar el mapa cap a ponent no hi arriba la neu que faltava')
    ctx.close()


def neu(br, base, mals, pag, mapa, mida, vol, talla=None):
    nom = '%s %d@%s' % (pag, mida['viewport']['width'], mida.get('device_scale_factor', 1)) + (' sense la reduïda' if talla else '')
    ctx = br.new_context(service_workers='block', **mida)
    ctx.add_init_script(INICI)
    ctx.route(lambda u: not u.startswith(base) or bool(talla and talla in u), lambda r: r.abort())
    p, baixades = ctx.new_page(), []
    p.on('request', lambda r: baixades.append(NEU.match(r.url[len(base):]).group(0)) if r.url.startswith(base) and NEU.match(r.url[len(base):]) else None)
    p.goto(base + pag, wait_until='load')
    p.evaluate("(id) => document.getElementById(id).scrollIntoView({ block: 'center' })", mapa)
    try:
        p.wait_for_function('() => %s.length > 0' % (PINTADA % (mapa, mapa)), timeout=20000)
    except Exception:
        mals.append('%s: no hi ha neu al mapa' % nom)
        ctx.close()
        return
    p.wait_for_timeout(1500)
    pintada = sorted({u[len(base):] for u in p.evaluate(PINTADA % (mapa, mapa)) if NEU.match(u[len(base):])})   # la d'aquí, no la de les regions
    baixades = sorted(set(baixades))
    if pag == 'muntanya.html' and '_lluny_blau' in vol:   # la sencera, per llegir la neu de cada lloc
        if capes_neu(pag) not in baixades:
            mals.append('%s: no baixa la capa sencera, i els llocs no poden dir la neu que tenen' % nom)
        baixades = [b for b in baixades if b != capes_neu(pag)]
    if vol in baixades and not pintada:   # amb la neu blava, la imatge pintada és un blob fet amb el PNG baixat (comu.js)
        pintada = [vol]
    if not talla and baixades != pintada:
        mals.append('%s: baixa %s i pinta %s' % (nom, baixades, pintada))
    if len(pintada) != 1 or vol not in pintada[0]:
        mals.append('%s: ha de pintar una sola capa «%s», i pinta %s' % (nom, vol, pintada))
    # La reduïda només val mentre li sobren píxels: estirada, la neu es veuria borrosa en una pantalla densa
    mida_px = p.evaluate("Math.max(0, ...[...document.querySelectorAll('img.capa-neu')].filter((i) => /_lluny/.test(i.src) && i.naturalWidth).map((i) => i.getBoundingClientRect().width * devicePixelRatio / i.naturalWidth))")
    if mida_px > 0.85:
        mals.append('%s: la capa reduïda es pinta a %.2f píxels de pantalla per píxel seu, i ja es veu borrosa' % (nom, mida_px))
    print('  %s: %s' % (nom, ', '.join(pintada)), flush=True)
    ctx.close()


def clima(br, base, mals, ample, falla):
    ctx = br.new_context(service_workers='block', viewport={'width': ample, 'height': 800}, has_touch=ample < 700, is_mobile=ample < 700)
    ctx.add_init_script(INICI)
    ctx.add_init_script(SALTS)
    retingudes, guarda = [], ['']   # només les dades de la secció que es mira: les altres ja hi són
    ctx.route(lambda u: not u.startswith(base), lambda r: r.abort())
    ctx.route(lambda u: u.startswith(base + guarda[0]) or (falla and '/clima/temporada_' in u), lambda r: retingudes.append(r) if guarda[0] in r.request.url or falla else r.continue_())
    p = ctx.new_page()
    for sec, dada, que in (('atles', '#a-frase:not(:empty)', 'web/atles_'), ('grans-nevades', '#gn-reg-peu:not(:empty)', 'episodis')):
        guarda[0] = 'dades/' + que
        p.goto(base + 'clima.html', wait_until='load')
        # El peu de la secció, a la vista: tot el que creixi a dins el mou
        p.evaluate("(s) => { const e = document.getElementById(s); e.scrollIntoView({ block: 'start', behavior: 'instant' }); }", sec)
        p.wait_for_timeout(1200)
        p.evaluate("(s) => { const e = document.getElementById(s); scrollBy({ top: e.getBoundingClientRect().bottom - innerHeight * 0.6, behavior: 'instant' }); }", sec)
        p.wait_for_timeout(600)
        abans = p.evaluate("(s) => { SALTS.length = 0; return document.getElementById(s).getBoundingClientRect().height; }", sec)
        for _ in range(8):   # les que es demanen en resposta a les primeres, també
            while retingudes:
                r = retingudes.pop(0)
                r.abort() if falla else r.continue_()
            p.wait_for_timeout(250)
        if falla:
            p.wait_for_timeout(1700)   # l'atles torna a provar cada temporada al cap d'1,5 s
            while retingudes:
                retingudes.pop(0).abort()
            p.wait_for_timeout(500)
            if p.evaluate("(s) => document.getElementById(s).matches('.espera, :has(.gn-espera)')", sec):
                mals.append('clima.html#%s a %d px: les dades fallen i queda un buit' % (sec, ample))
            continue
        p.wait_for_selector(dada, state='attached')
        p.wait_for_timeout(400)
        ara, salts = p.evaluate("(s) => [document.getElementById(s).getBoundingClientRect().height, SALTS]", sec)
        dif, pitjor = ara - abans, sum(v for v, _ in salts)
        print('  clima.html#%s a %d px: %+d px, salts %.3f' % (sec, ample, dif, pitjor), flush=True)
        if abs(dif) > 80 or pitjor > 0.1:
            mals.append('clima.html#%s a %d px: en arribar les dades canvia %+d px (salts %.3f: %s)' % (sec, ample, dif, pitjor, salts[:3]))
    ctx.close()


def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Silenci, directory=ARREL))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base, mals = 'http://127.0.0.1:%d/' % srv.server_address[1], []
    with open(os.path.join(ARREL, 'dades', 'actual.json'), encoding='utf-8') as f:
        a = json.load(f)
    capes = ((a.get('est') or {}).get('mapa') or a['mapa'])['capes']
    lluny = '_lluny' if capes.get('neu_lluny') else '_blanc'
    if lluny == '_blanc':
        print('::warning::dades/actual.json no té la capa reduïda (neu_lluny, scripts/neu_blanca.py): es baixa la sencera')
    casos = [(neu, 'index.html', 'mapa-int', MOBIL, lluny), (neu, 'index.html', 'mapa-int', SOBRETAULA, lluny), (neu, 'index.html', 'mapa-int', DENSA, '_blanc'),
             (neu, 'index.html', 'mapa-int', MOBIL, 'mapa_neu_capa', '_lluny'), (neu, 'muntanya.html', 'm-mapa', DENSA, capes['neu']),
             (neu, 'muntanya.html', 'm-mapa', MOBIL, '_lluny_blau' if capes.get('neu_lluny_blau') else capes['neu']),
             (neu, 'muntanya.html', 'm-mapa', MOBIL, capes['neu'], '_lluny_blau'), (franges,),
             (clima, 360, False), (clima, 412, False), (clima, 1280, False), (clima, 412, True)]
    if capes.get('neu_lluny_blau'):
        casos += [(previa, MOBIL, False), (previa, dict(MOBIL, viewport={'width': 360, 'height': 740}), True), (previa, SOBRETAULA, False)]
    exe = os.environ.get('CHROMIUM')

    def un(c):
        with sync_playwright() as pw:
            br = pw.chromium.launch(**({'executable_path': exe} if exe else {}))
            c[0](br, base, mals, *c[1:])
            br.close()

    with concurrent.futures.ThreadPoolExecutor(3) as ex:
        list(ex.map(un, casos))
    for m in mals:
        print('::error::' + m)
    print('Una sola capa de neu per mapa i Clima no salta.' if not mals else '%d problemes' % len(mals))
    return 1 if mals else 0


if __name__ == '__main__':
    sys.exit(main())
