"""Mapa de la portada a pantalla completa al mòbil: els controls no poden tapar el mapa.

El 23-12-2026 el quadre del gruix, amb totes les opcions a dins, tapava més de la meitat del mapa i gairebé totes les zones.
Ara a sobre del mapa només hi ha una tira, i les opcions s'obren en un full des de baix. Es comprova, a cada mida i idioma:
  - que els controls (tira, botons, llegendes) no tapen més d'una part del mapa ni cap tros apreciable de les zones;
  - que les zones queden senceres a la pantalla i n'aprofiten l'amplada (o l'alçada);
  - que cap control no se superposa a un altre ni surt de la pantalla, amb cada capa engegada, amb la llista de capes oberta i sense mapa
    de fons, en tots els mapes que es poden ampliar (portada, Andorra, A la muntanya, planificador, fitxes i rutes);
  - que arrossegant amb el dit s'arriba a Navarra i a dalt de tot de França, i que el Pirineu no es pot perdre;
  - que el gruix es pinta, que totes les opcions són al full i que «enrere» el tanca sense tancar el mapa.
Les lectures de les estacions són inventades i les fonts externes es tallen.

python3 .github/scripts/prova_mapa_gran.py   (cal: pip install playwright && playwright install chromium)
"""
import base64
import concurrent.futures
import datetime as dt
import functools
import http.server
import json
import os
import sys
import threading

from playwright.sync_api import sync_playwright

ARREL = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
MAX_TAPAT = 0.32        # part de la pantalla que poden ocupar tots els controls junts (a 320 x 640, amb la temporada en marxa; a 390, uns 20)
MAX_TIRA = 0.22         # alçada de la tira, dret (amb la temporada en marxa, que hi afegeix el lliscador, 0.27)
MAX_ZONES = 0.03        # part de la superfície de les zones que poden tapar els controls
CASOS = [('index.html', 320, 640), ('index.html', 390, 844), ('index.html', 430, 932), ('index.html', 844, 390),
         ('es/index.html', 320, 640), ('en/index.html', 360, 740), ('andorra/index.html', 375, 667)]
FITXA = [('index.html', 1280, 720), ('en/index.html', 1440, 900)]

MESURA = """() => {
  const m = document.querySelector('.mapa-gran'); if (!m) { return null; }
  const W = innerWidth, H = innerHeight, zones = [...m.querySelectorAll('path.zona-contorn')], cs = [...m.querySelectorAll('.gx-caixa, .mg-tanca, .leaflet-control')]
    .map((e) => e.getBoundingClientRect()).filter((r) => r.width && r.height), t = m.querySelector('.gx-caixa'), rt = t && t.getBoundingClientRect();
  const dins = (x, y) => cs.some((r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom);
  let n = 0, tapat = 0, nz = 0, tz = 0, b = [1e9, 1e9, -1e9, -1e9];
  zones.forEach((z) => { const r = z.getBoundingClientRect(); b = [Math.min(b[0], r.left), Math.min(b[1], r.top), Math.max(b[2], r.right), Math.max(b[3], r.bottom)]; });
  const inv = zones.map((z) => z.getScreenCTM().inverse());
  for (let x = 2; x < W; x += 5) { for (let y = 2; y < H; y += 5) {
    const d = dins(x, y); n++; tapat += d;
    if (x > b[0] && x < b[2] && y > b[1] && y < b[3] && zones.some((z, i) => z.isPointInFill(new DOMPoint(x, y).matrixTransform(inv[i])))) { nz++; tz += d; }
  } }
  const cv = m.querySelector('.leaflet-gruix-pane canvas'); let pintats = 0;
  if (cv) { const p = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; for (let i = 3; i < p.length; i += 4) { pintats += p[i] > 0; } }
  const petits = t ? [...t.querySelectorAll('button')].filter((e) => e.getBoundingClientRect().width < 44 || e.getBoundingClientRect().height < 44).length : 0;
  return { W, H, tapat: tapat / n, zones: nz ? tz / nz : 1, b, tira: rt ? rt.height / H : 0, surt: rt ? Math.max(0, rt.right - W, -rt.left, t.scrollWidth - t.clientWidth - 1) : 0, pintats, petits };
}"""

# Tots els mapes que es poden ampliar, amb cada capa. Les fonts externes es tallen, i per tant hi surt també l'avís del mapa de fons
ALTRES = [('index.html', 360, 740), ('index.html', 844, 390), ('en/index.html', 430, 932), ('andorra/index.html', 390, 844), ('muntanya.html', 360, 740),
          ('cims/pica-estats.html', 390, 844), ('estacions/baqueira.html', 390, 844), ('rutes/puigmal-nuria.html', 390, 844)]
XOCS = """() => {
  const m = document.querySelector('.mapa-gran'); if (!m) { return ['el mapa no és a pantalla completa']; }
  const W = innerWidth, H = innerHeight, mal = [];
  const cs = [...m.querySelectorAll('.leaflet-control'), ...[...m.children].filter((e) => !e.matches('.leaflet-pane, .leaflet-control-container, .leaflet-proxy, .mg-avis, .mapa-previa'))]
    .filter((e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 2 && r.height > 2 && s.visibility !== 'hidden' && Number(s.opacity) > 0.05; })
    .map((e) => [e.className.split(' ').filter((c) => !/^leaflet-(bar|control|touch)$/.test(c))[0], e.getBoundingClientRect()]);
  let n = 0, t = 0;
  for (let x = 2; x < W; x += 6) { for (let y = 2; y < H; y += 6) { n++; t += cs.some(([, r]) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom); } }
  cs.forEach(([a, r], i) => {
    if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) { mal.push(a + ' surt de la pantalla'); }
    cs.slice(i + 1).forEach(([b, q]) => { if (Math.min(r.right, q.right) - Math.max(r.left, q.left) > 2 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 2) { mal.push(a + ' se superposa a ' + b); } });
  });
  if (!m.querySelector('.leaflet-control-layers-expanded') && t / n > 0.34) { mal.push('els controls tapen el ' + Math.round(100 * t / n) + ' % del mapa'); }
  return mal;
}"""


class Silenci(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


# Un píxel amb gruix pintat, com més al mig millor, dins d'una zona i sense cap botó a sobre (el contorn d'Andorra porta a la seva pàgina): [x, y] de la pantalla.
# Amb el mapa sencer a la vista, un píxel fa uns 450 m: al punt exacte pot no haver-hi neu. «n» tria el següent, a 12 px o més dels anteriors
PUNT_PINTAT = """(n) => {
  const cv = document.querySelector('.leaflet-gruix-pane canvas'), r = cv.getBoundingClientRect(), d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, l = [];
  for (let y = 60; y < innerHeight - 60; y += 6) for (let x = 20; x < innerWidth - 20; x += 6) {
    const a = Math.floor((x - r.left) / r.width * cv.width), b = Math.floor((y - r.top) / r.height * cv.height);
    if (a > 0 && b > 0 && a < cv.width && b < cv.height && d[(b * cv.width + a) * 4 + 3]) l.push([Math.hypot(x - innerWidth / 2, y - innerHeight / 2), x, y]);
  }
  l.sort((p, q) => p[0] - q[0]);
  const bons = [];
  for (const [, x, y] of l) {
    const e = document.elementFromPoint(x, y);
    if (e && e.closest('path.zona-contorn') && bons.every(([a, b]) => Math.hypot(a - x, b - y) >= 12) && bons.push([x, y]) > n) { break; }
  }
  return bons[n];
}"""


def estacions():
    """Lectures cada tres hores dels últims vuit dies: més gruix com més amunt, i uns quants centímetres de neu nova."""
    est = {c: e for c, e in json.load(open(os.path.join(ARREL, 'dades', 'gruix_v6.json'), encoding='utf-8'))['est'].items() if len(c) == 2 and not e['vent']}
    ara = dt.datetime.now(dt.timezone.utc)
    lect = [{'codi_estacio': c, 'codi_variable': '38', 'codi_estat': 'V', 'valor_lectura': str(max(0, round((e['z'] - 1100) / 22)) + (6 if h < 12 else 0)),
             'data_lectura': (ara - dt.timedelta(hours=h)).strftime('%Y-%m-%dT%H:%M:%S.000')} for h in range(192, -1, -3) for c, e in est.items()]
    return lect, [{'codi_estacio': c, 'nom_estacio': 'Estació ' + c, 'altitud': str(e['z']), 'latitud': str(e['lat']), 'longitud': str(e['lon'])} for c, e in est.items()]


TESELA = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=')     # un píxel


def punt_quiet(p, n, segons=15):
    """El punt n de PUNT_PINTAT quan el mapa ja no es mou: en un servidor lent encara s'acostava a la zona, i el clic queia en un enllaç i canviava de pàgina."""
    abans = None
    for _ in range(int(segons / 0.3)):
        ara = p.evaluate("(n) => document.querySelector('.leaflet-gruix-pane canvas') && !document.querySelector('.leaflet-zoom-anim, .leaflet-pan-anim') ? (%s)(n) || null : null" % PUNT_PINTAT, n)
        if ara and ara == abans:
            return ara
        abans = ara
        p.wait_for_timeout(300)
    raise RuntimeError('cap punt amb gruix pintat i el mapa quiet en %d s: %s' % (segons, p.evaluate("[location.pathname, !!document.querySelector('.leaflet-gruix-pane canvas'), !!document.querySelector('.leaflet-zoom-anim, .leaflet-pan-anim')].join(' ')")))


def pagina(pw, base, dades, w, h, errors, nom, mobil=True):
    lect, est = dades

    def fora(r):
        u = r.request.url
        cos = lect if 'nzvn-apee' in u and '38' in u.split('codi_variable')[-1][:12] else est if 'yqwd-vj5e' in u else [] if 'nzvn-apee' in u else None
        if r.request.resource_type == 'image':      # el mapa de fons hi és: sense, hi surt l'avís «Torna-ho a provar» (el mira prova_estats.py)
            r.fulfill(status=200, content_type='image/png', body=TESELA)
        elif cos is None:
            r.abort()
        else:
            r.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps(cos))
    exe = os.environ.get('CHROMIUM')
    br = pw.chromium.launch(**({'executable_path': exe} if exe else {}))
    ctx = br.new_context(viewport={'width': w, 'height': h}, has_touch=mobil, is_mobile=mobil, service_workers='block')
    ctx.set_default_timeout(20000)
    ctx.add_init_script("try { sessionStorage.setItem('portada-vista', '1'); localStorage.setItem('app-avis', 'no'); } catch (e) {}")
    ctx.route(lambda u: not u.startswith(base), fora)
    p = ctx.new_page()
    p.on('pageerror', lambda e: errors.append('%s: error de JavaScript: %s' % (nom, e)))
    return br, p


def fitxa(base, dades, cas):
    """A l'ordinador la fitxa del punt va dins del mapa: triar un hivern o tornar enrere no la pot tancar (24-12-2026), i hi ha de cabre."""
    pag, w, h = cas
    nom, errors = '%s %dx%d, fitxa' % cas, []
    with sync_playwright() as pw:
        br, p = pagina(pw, base, dades, w, h, errors, nom, mobil=False)
        p.goto(base + pag, wait_until='load')
        p.evaluate("document.getElementById('mapa-neu').scrollIntoView()")
        p.wait_for_selector('path.zona-contorn', state='attached')
        p.wait_for_timeout(1200)
        p.evaluate("document.getElementById('boto-gruix').click()")
        p.wait_for_selector('.anom-fora .ga')
        p.evaluate("document.getElementById('mapa-int').scrollIntoView({block: 'center'})")
        for n in range(5):     # el primer clic obre la zona, i el mapa s'hi mou; el següent, el punt
            p.mouse.click(*punt_quiet(p, n))
            p.wait_for_timeout(1500)
            if p.query_selector('.leaflet-popup [data-ge]'):
                break
        p.click('.leaflet-popup [data-ge]')
        p.wait_for_selector('.leaflet-popup .ge:not(.ge-espera) .ge-h')
        p.click('.ge [data-any="2021"]')
        p.wait_for_timeout(600)
        if not p.query_selector('.leaflet-popup .ge .ge-l.ge-res'):
            errors.append('%s: triar un hivern tanca la fitxa o no el ressalta' % nom)
        else:
            fora = p.evaluate("document.getElementById('mapa-int').getBoundingClientRect().top - document.querySelector('.leaflet-popup').getBoundingClientRect().top")
            tapat = p.evaluate("""() => { const z = document.getElementById('fitxa-zona').getBoundingClientRect(), f = document.querySelector('.leaflet-popup').getBoundingClientRect();
              return z.width ? Math.min(z.right, f.right) - Math.max(z.left, f.left) : 0; }""")
            if tapat > 1 and w >= 1200:
                errors.append('%s: la fitxa de la zona tapa %d px de l\'evolució' % (nom, tapat))
            if fora > 1:
                errors.append('%s: la fitxa surt %d px per dalt del mapa' % (nom, fora))
            p.click('.ge-torna')
            p.wait_for_timeout(600)
            if not p.query_selector('.leaflet-popup [data-ge]'):
                errors.append('%s: «Torna al punt» tanca la fitxa' % nom)
        br.close()
    return errors


def capes(base, dades, cas):
    pag, w, h = cas
    nom, errors, vistos = '%s %dx%d, capes' % cas, [], 0
    with sync_playwright() as pw:
        br, p = pagina(pw, base, dades, w, h, errors, nom)
        p.goto(base + pag, wait_until='load')
        for y in range(0, p.evaluate('document.documentElement.scrollHeight'), h):
            p.evaluate('window.scrollTo(0, %d)' % y)   # els mapes es creen quan s'hi arriba
            p.wait_for_timeout(80)
        # El mapa de la portada només es crea si és a prop de la pantalla quan arriben les zones: a Andorra, la passada de dalt pot fer tard
        p.evaluate("(document.getElementById('mapa-neu') || document.body).scrollIntoView()")
        p.wait_for_selector('.mg-obre', state='attached')
        p.wait_for_timeout(1200)
        for i in range(p.evaluate("document.querySelectorAll('.mg-obre').length")):
            if not p.evaluate("(i) => { const b = document.querySelectorAll('.mg-obre')[i]; if (!b.closest('.leaflet-container').getClientRects().length) { return false; } b.click(); return true; }", i):
                continue
            p.wait_for_timeout(500)
            mapa = p.evaluate("document.querySelector('.mapa-gran').id")
            mals = {e: 'obert' for e in p.evaluate(XOCS)}
            n = p.evaluate("document.querySelectorAll('.mapa-gran .leaflet-control-layers label input:not([type=range])').length")
            for k in range(n):
                capa = p.evaluate("""(k) => { const x = document.querySelectorAll('.mapa-gran .leaflet-control-layers label input:not([type=range])')[k]; if (!x.checked) { x.click(); }
                    return x.closest('label').textContent.trim(); }""", k)
                p.wait_for_timeout(350)
                for e in p.evaluate(XOCS):
                    mals.setdefault(e, capa)
            if n:
                p.tap('.mapa-gran .leaflet-control-layers-toggle')
                p.wait_for_selector('.mapa-gran .leaflet-control-layers-expanded')
                for e in p.evaluate(XOCS):
                    mals.setdefault(e, 'llista de capes oberta')
            errors += ['%s, %s (%s): %s' % (nom, mapa, on, e) for e, on in mals.items()]
            vistos += 1
            print('%s, %s: %d capes, %s' % (nom, mapa, n, 'bé' if not mals else 'MALAMENT'))
            p.go_back()
            p.wait_for_function("!document.querySelector('.mapa-gran')")
        br.close()
    return errors if vistos else errors + ['%s: no s\'ha obert cap mapa' % nom]


def un(base, dades, cas):
    pag, w, h = cas
    nom, errors = '%s %dx%d' % cas, []

    def mira(p, que, tira=0.0, gruix=True):
        m = p.evaluate(MESURA)
        if not m:
            errors.append('%s, %s: el mapa no és a pantalla completa' % (nom, que))
            return
        dret, b = h > w, m['b']
        ample = (b[2] - b[0]) / w if dret else max((b[2] - b[0]) / w, (b[3] - b[1]) / h)
        print('%s, %s: controls %.0f %%, zones tapades %.1f %%, tira %.0f %%, zones %.0f %% de la pantalla' % (nom, que, m['tapat'] * 100, m['zones'] * 100, m['tira'] * 100, ample * 100))
        for mal, text in ((m['tapat'] > MAX_TAPAT, 'els controls tapen el %.0f %% del mapa' % (m['tapat'] * 100)), (m['zones'] > MAX_ZONES, 'els controls tapen el %.0f %% de les zones' % (m['zones'] * 100)),
                          (dret and tira and m['tira'] > tira, 'la tira ocupa el %.0f %% de l\'alçada' % (m['tira'] * 100)), (m['surt'] > 0, 'la tira surt %d px' % m['surt']),
                          (b[0] < -2 or b[1] < -2 or b[2] > w + 2 or b[3] > h + 2, 'les zones surten de la pantalla: %s' % [round(x) for x in b]),
                          (ample < 0.6, 'les zones queden petites: %.0f %% de la pantalla' % (ample * 100)), (m['petits'], 'botons de la tira de menys de 44 px'),
                          (gruix and m['pintats'] < 500, 'el gruix no es pinta')):
            if mal:
                errors.append('%s, %s: %s' % (nom, que, text))

    with sync_playwright() as pw:
        br, p = pagina(pw, base, dades, w, h, errors, nom)
        p.goto(base + pag, wait_until='load')
        p.evaluate("document.getElementById('mapa-neu').scrollIntoView()")
        p.wait_for_selector('.mg-obre', state='attached')
        p.wait_for_selector('path.zona-contorn', state='attached')
        p.wait_for_timeout(1500)

        # Les altres llegendes de dins del mapa, sense el gruix
        p.evaluate("document.querySelector('.mg-obre').click()")
        p.wait_for_timeout(800)
        mira(p, 'mapa de neu', gruix=False)
        p.go_back()
        p.wait_for_function("!document.querySelector('.mapa-gran')")

        p.evaluate("document.getElementById('boto-gruix').click()")
        p.wait_for_selector('.amb-gruix')
        p.evaluate("document.querySelector('.mg-obre').click()")
        p.wait_for_timeout(800)
        mira(p, 'gruix', MAX_TIRA)

        def obre():
            p.click('.gx-tira [data-obre]')
            p.wait_for_selector('.fa-full.si .gx-full')
            p.wait_for_timeout(450)
        obre()
        falten = [s for s in ['[data-mode=total]', '[data-mode=nova]', '[data-mode=canvi]', '[data-dia]', '[data-tif]', '[data-envia]', '[data-fiable]', 'a[href*="gruix-estimat"]', '.ga-tres', '.ga-zones'] + ([] if 'andorra' in pag else ['[data-film]'])
                  if not p.query_selector('.gx-full ' + s)]
        if falten:
            errors.append('%s: al full hi falten opcions: %s' % (nom, ' '.join(falten)))
        if p.query_selector('.gx-tira .ga'):
            errors.append('%s: el resum per altitud és a sobre del mapa' % nom)
        text = p.inner_text('.gx-full')
        if not pag.startswith(('index', 'andorra')) and ('Gruix' in text or 'Opcions' in p.inner_text('.gx-tira')):
            errors.append('%s: textos sense traduir' % nom)
        p.go_back()
        p.wait_for_selector('.fa-full', state='detached')
        if not p.query_selector('.mapa-gran'):
            errors.append('%s: «enrere» amb el full obert també tanca el mapa' % nom)
        obre()
        p.click('.gx-full .ga-zones summary')
        p.wait_for_selector('.gx-full .ga-zones td b')
        p.go_back()
        p.wait_for_selector('.fa-full', state='detached')
        # Un punt amb neu: la seva evolució, i tornar a la fitxa (a partir de 700 px el toc també mou el mapa: ho mira fitxa())
        if w <= 700:
            for n in range(5):
                p.mouse.click(*punt_quiet(p, n))
                p.wait_for_selector('.fa-full.si .punt-neu')
                p.wait_for_function("document.querySelector('.fa-full [data-ge]') || !document.querySelector('.fa-full [data-gx-punt]')")
                # Només pot no tenir evolució un punt sense neu a la imatge ni gruix, o que cau just a l'altra banda del límit
                if p.query_selector('.fa-full [data-ge]') or not p.query_selector('.fa-full .p-sense, .fa-full .p-fora'):
                    break
                p.go_back()
                p.wait_for_selector('.fa-full', state='detached')
            p.wait_for_selector('.fa-full.si [data-ge]')
            p.wait_for_timeout(450)
            p.click('.fa-full [data-ge]')
            p.wait_for_selector('.fa-full .ge:not(.ge-espera) .ge-h b')
            e = p.evaluate("(() => { const g = document.querySelector('.ge'), f = document.querySelector('.fa-full'); return {n: g.querySelectorAll('.ge-h').length, buits: [...g.querySelectorAll('.ge-h b')].filter(b => !/\\d/.test(b.textContent)).length, linies: g.querySelectorAll('path.ge-l').length, ample: f.scrollWidth - f.clientWidth}; })()")
            if e['n'] < 6 or e['buits'] or e['linies'] != e['n'] or e['ample'] > 1:
                errors.append('%s: l\'evolució del punt no surt bé: %s' % (nom, e))
            p.click('.fa-full .ge-torna')
            p.wait_for_selector('.fa-full [data-ge]')
            p.go_back()
            p.wait_for_selector('.fa-full', state='detached')
        obre()
        p.click('.gx-full [data-fiable]')     # «On és més fiable»: tres colors en lloc del gruix, i es torna enrere igual
        p.wait_for_selector('.fa-full', state='detached')
        p.wait_for_selector('.gx-tira .gx-fiable-tira')
        mira(p, 'on és més fiable', MAX_TIRA)
        obre()
        p.click('.gx-full [data-fiable]')
        p.wait_for_selector('.fa-full', state='detached')
        p.wait_for_selector('.gx-tira .gx-escala')
        for que in ('nova', 'canvi'):
            obre()
            p.click('.gx-full [data-mode=%s]' % que)
            p.wait_for_selector('.fa-full', state='detached')
            p.wait_for_function("!/Calculant|Calculando|Calculating/.test(document.querySelector('.gx-tira').textContent)")
            mira(p, que, MAX_TIRA, gruix=que == 'nova')
        obre()
        p.click('.gx-full [data-mode=total]')
        p.wait_for_selector('.fa-full', state='detached')
        if 'andorra' not in pag:
            obre()
            p.click('.gx-full [data-film]')
            p.wait_for_selector('.fa-full', state='detached')
            p.wait_for_function("Number(document.querySelector('.gx-tira [data-film-i]').value) > 1")
            mira(p, 'temporada', 0.27, gruix=False)
            p.click('.gx-tira [data-film]')
            obre()
            p.click('.gx-full [data-ara]')
            p.wait_for_selector('.fa-full', state='detached')
        p.wait_for_function("!document.querySelector('.gx-tira [data-film-i]')")
        p.go_back()
        p.wait_for_function("!document.querySelector('.mapa-gran')")
        br.close()
    return errors


# Extrems on s'ha de poder arribar arrossegant: l'oest de Navarra, dalt de tot de França i el Canigó, amb el centre de la pantalla a sobre
# (nom, cap on va el dit, condició i des d'on se surt, ja a prop: amb menys passades la prova és més curta)
EXTREMS = [("l'oest de Navarra", 1, 0, 'c.lng < -1.3', [42.95, -0.9]), ('dalt de tot de França', 0, 1, 'c.lat > 43.15', [42.93, -0.1]),
           ("l'est de França", -1, 0, 'c.lng > 2.65', [42.55, 2.3]), ('el sud del Pirineu', 0, -1, 'c.lat < 42.15', [42.4, 1.5])]
MOU = [('index.html', 360, 740), ('index.html', 412, 915), ('index.html', 844, 390)]
TARD = [('index.html', 390, 844), ('en/index.html', 360, 740)]    # a les pàgines de les regions, Leaflet sempre espera comu.js


def mou(base, dades, cas):
    """El 23-12-2026 el mapa del mòbil dibuixava l'Aragó i França, però el límit de moviment era encara el del Pirineu català."""
    pag, w, h = cas
    nom, errors = '%s %dx%d, moure' % cas, []
    with sync_playwright() as pw:
        br, p = pagina(pw, base, dades, w, h, errors, nom)
        p.add_init_script("""(() => { let l; Object.defineProperty(window, 'L', { configurable: true, get: () => l, set: (v) => { l = v; const f = v.map;
            v.map = function (a, b) { const m = f.call(this, a, b); if (a === 'mapa-int') { window.__mapa = m; } return m; }; } }); })()""")
        p.goto(base + pag, wait_until='load')
        p.evaluate("document.getElementById('mapa-neu').scrollIntoView()")
        p.wait_for_selector('path.zona-contorn', state='attached')
        p.wait_for_timeout(2500)
        cdp = p.context.new_cdp_session(p)

        def arrossega(dx, dy):
            q = p.evaluate("(() => { const r = document.getElementById('mapa-int').getBoundingClientRect(), t = Math.max(r.top, 60), b = Math.min(r.bottom, innerHeight - 70); return [(r.left + r.right) / 2, (t + b) / 2, r.width, b - t]; })()")
            llarg = 0.3 * min(q[2], q[3])
            punt = lambda k: [{'x': q[0] + dx * llarg * k, 'y': q[1] + dy * llarg * k}]
            cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': punt(-1)})
            for i in range(-4, 6):
                cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': punt(i / 5)})
                p.wait_for_timeout(16)
            p.wait_for_timeout(120)    # sense embranzida
            cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
            p.wait_for_timeout(120)

        def passa(on):
            for apropa in (0, 2):
                p.evaluate('(z) => { __mapa.setZoom(__mapa.getMinZoom() + 0.5 + z, { animate: false }); }', apropa)
                for lloc, dx, dy, cond, des in EXTREMS:
                    p.evaluate('(c) => { __mapa.setView(c, __mapa.getZoom(), { animate: false }); }', des)
                    p.wait_for_timeout(300)
                    hi, abans, parat = False, None, 0
                    for _ in range(12):
                        arrossega(dx, dy)
                        hi = p.evaluate('(() => { const c = __mapa.getCenter(); return %s; })()' % cond)
                        ara = p.evaluate('(() => { const c = __mapa.getCenter(); return [c.lat, c.lng]; })()')
                        parat = parat + 1 if abans and max(abs(ara[0] - abans[0]), abs(ara[1] - abans[1])) < 0.004 else 0
                        abans = ara
                        if hi or parat > 1:
                            break
                    if not hi:
                        errors.append("%s, %s, zoom %+d: no s'arriba a %s" % (nom, on, apropa, lloc))
            for dx, dy in ((1, 0), (0, 1)):    # i tampoc no es pot perdre el Pirineu
                for _ in range(6):
                    arrossega(dx, dy)
            p.wait_for_timeout(500)
            if not p.evaluate("__mapa.getBounds().intersects([[42.1, -0.9], [43, 2.75]])"):
                errors.append('%s, %s: el Pirineu surt de la pantalla' % (nom, on))
        passa('mapa de la pàgina')
        p.evaluate("document.querySelector('.mg-obre').click()")
        p.wait_for_selector('.mapa-gran')
        p.wait_for_timeout(800)
        passa('mapa gran')
        p.go_back()
        p.wait_for_function("!document.querySelector('.mapa-gran')")
        p.evaluate("document.getElementById('boto-gruix').click()")
        p.wait_for_selector('.amb-gruix')
        p.evaluate("document.querySelector('.mg-obre').click()")
        p.wait_for_selector('.mapa-gran')
        p.wait_for_timeout(800)
        passa('mapa gran amb el gruix')
        print('%s: %s' % (nom, 'MALAMENT' if errors else 'bé'))
        br.close()
    return errors


def tard(base, dades, cas):
    """El 24-12-2026, si comu.js arribava just abans de crear-se el mapa de la portada (acabat de publicar, o amb poca cobertura),
    li posava els dos dits: un dit ja no el movia. Aquí comu.js arriba tard, i també abans que Leaflet, a posta."""
    pag, w, h = cas
    nom, errors = '%s %dx%d, comu.js tard' % cas, []
    with sync_playwright() as pw:
        br, p = pagina(pw, base, dades, w, h, errors, nom)
        p.add_init_script("""(() => { let l; Object.defineProperty(window, 'L', { configurable: true, get: () => l, set: (v) => { l = v; const f = v.map;
            v.map = function (a, b) { const m = f.call(this, a, b); if (a === 'mapa-int') { window.__mapa = m; window.__ganxo = !!v.Map._qaDosDits; } return m; }; } }); })()""")

        aturats = []
        p.route('**/comu.js*', aturats.append)
        p.goto(base + pag, wait_until='commit')
        p.wait_for_function('!!(window.L && window.L.map)')
        p.wait_for_timeout(300)
        for r in aturats:
            r.continue_()
        p.wait_for_load_state('load')
        p.evaluate("document.getElementById('mapa-neu').scrollIntoView()")
        p.wait_for_function('!!window.__mapa')
        p.wait_for_timeout(1500)
        r = p.evaluate("""({ ganxo: __ganxo, unDit: __mapa.dragging.enabled(), amplia: !!document.querySelector('#mapa-int.mg-pot .mg-obre') })""")
        if not r['ganxo']:
            errors.append('%s: la prova ja no fa arribar comu.js abans que el mapa' % nom)
        if not r['unDit']:
            errors.append('%s: el mapa no es mou amb un dit' % nom)
        if not r['amplia']:
            errors.append("%s: falta el botó d'ampliar" % nom)
        print('%s: %s' % (nom, 'MALAMENT' if errors else 'bé'))
        br.close()
    return errors


def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Silenci, directory=ARREL))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base, dades = 'http://127.0.0.1:%d/' % srv.server_port, estacions()
    casos = [(f, c) for f, l in ((un, CASOS), (fitxa, FITXA), (capes, ALTRES), (mou, MOU), (tard, TARD)) for c in l if len(sys.argv) < 2 or sys.argv[1] in '%s %s %dx%d' % ((f.__name__,) + c)]

    def prova(fc):
        try:
            return fc[0](base, dades, fc[1])
        except Exception as e:
            return ['%s %s %dx%d: %s' % ((fc[0].__name__,) + fc[1] + (str(e).split('\n')[0],))]
    with concurrent.futures.ThreadPoolExecutor(3) as ex:
        errors = [e for l in ex.map(prova, casos) for e in l]
    for e in errors:
        print('::error::' + e)
    if errors:
        sys.exit(1)
    print('Mapa a pantalla completa: %d casos bé.' % len(casos))


if __name__ == '__main__':
    main()
