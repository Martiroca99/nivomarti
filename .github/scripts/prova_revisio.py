"""Errors trobats a la revisió del 24-12-2026: que no tornin.

  - «Hores de sol a l'hivern»: cap color fora d'on hi ha dada (en pintava 9 hores al sud), i la capa no s'ofereix a les regions que no en tenen;
  - «On falta la neu»: si està feta amb una altra imatge que la del mapa, no es pinta i es diu;
  - la llista de capes oberta, a pantalla completa, no té res a sobre;
  - sota el mapa, amb el gruix en marxa, cap text de la imatge amagada;
  - el CSV d'un gràfic dona el mateix dia que el gràfic (en sortia el d'abans);
  - «l'11 de gener», no «el 11», i «del 11» a la versió en castellà;
  - el planificador no diu «continuada» si més amunt torna a faltar neu;
  - «D'on surt aquesta xifra» diu el model del terreny de cada pàgina;
  - «Estat actual», a les pàgines d'altres regions, es queda a la regió;
  - Hidrologia avisa si no arriben les zones del mapa;
  - sense cota de neu, els 3.100 m del sostre del gràfic no es diuen enlloc (ⓘ de la capçalera, globus, text del gràfic i CSV);
  - els km² de «Les grans nevades» d'aquesta temporada són els de la sèrie que dibuixa Clima;
  - amb menys de 10 km² de mitjana per a aquella data, cap % ni judici («33 km² de neu, un 1123 % de la mitjana»);
  - Clima diu quanta neu va veure Sentinel-2 si el màxim de la temporada en curs, de MODIS i VIIRS, es queda curt;
  - «≈» vol dir «on comença la neu»: mai davant de la cota del 50 %.
Les fonts externes es tallen.

python3 .github/scripts/prova_revisio.py   (cal: pip install playwright && playwright install chromium)
"""
import functools
import http.server
import json
import os
import re
import sys
import threading
import time

from playwright.sync_api import sync_playwright

ARREL = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
problemes = []


def ok(cond, text):
    if not cond:
        problemes.append(text)


class Silenci(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def llegeix(*p):
    with open(os.path.join(ARREL, *p), encoding='utf-8') as f:
        return f.read()


def pagina(br, base, adreca, mida=(1280, 900), canvis=None):
    ctx = br.new_context(viewport={'width': mida[0], 'height': mida[1]}, service_workers='block', timezone_id='Europe/Madrid')
    ctx.add_init_script("try { sessionStorage.setItem('portada-vista', '1'); } catch (e) {}")
    ctx.route(lambda u: not u.startswith(base), lambda r: r.abort())
    for patro, fes in (canvis or {}).items():
        ctx.route(patro, fes)
    p = ctx.new_page()
    p.goto(base + adreca, wait_until='load', timeout=45000)
    return p


# Tessel·la z 11 que passa per un punt: píxels amb color a la fila d'aquella latitud
SOL = """async ([lat, lon]) => {
  if (!window.Terreny) { await new Promise((f, k) => { const s = document.createElement('script'); s.src = 'terreny.js?prova'; s.onload = f; s.onerror = k; document.head.appendChild(s); }); }
  const z = 11, T = 256, n = 2 ** z, r = lat * Math.PI / 180, fx = (lon + 180) / 360 * n, fy = (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n;
  const im = await Terreny.tessela('sol', z, Math.floor(fx), Math.floor(fy), T);
  return im.data[(Math.floor((fy % 1) * T) * T + Math.floor((fx % 1) * T)) * 4 + 3];
}"""


def portada(br, base):
    p = pagina(br, base, 'index.html')
    p.wait_for_function("document.querySelector('#mapa-int .leaflet-control-layers')", timeout=30000)
    ix = json.loads(llegeix('dades', 'relleu', 'index.json'))
    sud, est, oest = ix['nord'] - ix['alt'] * ix['pas_lat'], ix['oest'] + ix['ample'] * ix['pas_lon'], ix['oest']
    ok(p.evaluate(SOL, [42.6, 1.0]) == 255, 'hores de sol: no es pinta on hi ha dada')
    for lat, lon, on in ((sud - 0.02, 1.5, 'al sud'), (42.4, est + 0.02, "a l'est"), (42.6, oest - 0.02, "a l'oest")):
        ok(p.evaluate(SOL, [lat, lon]) == 0, 'hores de sol: hi ha color %s de la zona amb dades' % on)
    ok([p.evaluate("([a, d]) => window.elDia(a, d)", x) for x in (['del', '11 gen. 2027'], ['El', '1 de febrer'], ['al', '11/1'], ['el', '15 des.'], ['del', '10 gen.'])]
       == ["de l'11 gen. 2027", "L'1 de febrer", "a l'11/1", 'el 15 des.', 'del 10 gen.'], "l'article davant de l'1 i de l'11 no s'apostrofa bé")
    # El gruix en marxa: ni la data ni la llegenda de la imatge amagada
    veu = "s => { const e = document.querySelector(s); return !!e && getComputedStyle(e).display !== 'none'; }"
    p.evaluate("document.getElementById('mapa-cercles').hidden = false")
    ok(p.evaluate(veu, '#mapa-llegenda') and not p.evaluate(veu, '.gx-canvi-peu'), 'sota el mapa: els textos de sempre no hi són')
    p.evaluate("document.getElementById('mapa-neu').classList.add('gruix-es-veu', 'gruix-canvi')")
    ok(not p.evaluate(veu, '#mapa-llegenda') and not p.evaluate(veu, '#mapa-rodones') and p.evaluate(veu, '.gx-canvi-peu'), 'sota el mapa: amb el canvi de 24 h, el text encara parla del gruix total')
    p.close()
    # Capa feta amb una altra imatge que la del mapa
    vell = json.loads(llegeix('dades', 'neu_punt', 'index.json'))
    vell['anomalia']['data'] = '2020-01-01'
    p = pagina(br, base, 'index.html', canvis={'**/dades/neu_punt/index.json*': lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps(vell))})
    p.wait_for_function("[...document.querySelectorAll('#mapa-int .leaflet-control-layers-overlays label')].some(l => /On falta/.test(l.textContent))", timeout=30000)
    p.evaluate("[...document.querySelectorAll('#mapa-int .leaflet-control-layers-overlays label')].find(l => /On falta/.test(l.textContent)).querySelector('input').click()")
    try:
        p.wait_for_function("[...document.querySelectorAll('.anom-caixa')].some(e => /encara no està feta/.test(e.textContent))", timeout=10000)
    except Exception:
        problemes.append('«On falta la neu» feta amb una altra imatge: no ho diu')
    ok(not p.evaluate("[...document.querySelectorAll('#mapa-int img')].some(i => /anomalia/.test(i.src))"), '«On falta la neu» es pinta amb una data que no és la del mapa')
    p.close()


def csv(br, base):
    p = pagina(br, base, 'clima.html')
    p.evaluate("document.getElementById('g-sca').scrollIntoView()")
    p.wait_for_function("window.Chart && Object.values(Chart.instances || {}).some(c => c.scales.x && /time/.test(c.scales.x.type) && c.canvas.closest('.grafic') && c.data.datasets.some(d => d.data.length > 5))", timeout=40000)
    r = p.evaluate("""async () => {
      const c = Object.values(Chart.instances).find(c => c.scales.x && /time/.test(c.scales.x.type) && c.canvas.closest('.grafic') && c.data.datasets.some(d => d.data.length > 5));
      const vis = c.data.datasets.filter((d, i) => c.isDatasetVisible(i) && Array.isArray(d.data));
      let min = Infinity; vis.forEach(d => d.data.forEach((v, j) => { const x = v && typeof v === 'object' ? v.x : c.data.labels[j], y = v && typeof v === 'object' ? v.y : v; if (typeof x === 'number' && typeof y === 'number') { min = Math.min(min, x); } }));
      let blob = null; const o = URL.createObjectURL; URL.createObjectURL = b => { if (/csv/.test(b.type)) { blob = b; } return o.call(URL, b); };
[...c.canvas.closest('.grafic').querySelectorAll('button')].find(b => /Comparteix aquest gr/.test(b.getAttribute('aria-label') || b.title || b.textContent)).click();
      await new Promise(r => setTimeout(r, 300)); const m = document.querySelector('[data-acc="csv"]'); if (m) { m.click(); }
      await new Promise(r => setTimeout(r, 500));
      if (!blob) { return { falta: true }; }
      const d = new Date(min);
      return { csv: (await blob.text()).split('\\n').filter(l => !l.startsWith('#'))[1], dia: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') };
    }""")
    ok(not r.get('falta') and r['csv'].replace('"', '').startswith(r['dia'] + ','), 'CSV de Clima: la primera fila no és el primer dia del gràfic: %s' % r)
    p.close()


def cota(br, base):
    """3.100 m (i 3.300) és on es dibuixa «sense cota»: no és cap altitud i no s'ha de dir."""
    ctx = br.new_context(viewport={'width': 1280, 'height': 900}, service_workers='block', timezone_id='Europe/Madrid')
    ctx.route(lambda u: not u.startswith(base), lambda r: r.abort())
    ctx.route('**/dades/actual.json*', lambda r: r.abort())   # que no torni a desar la cota d'avui
    p = ctx.new_page()
    for idi, diu in (('', 'sense cota'), ('es/', 'sin cota'), ('en/', 'no snow line')):
        for desat, sense in (({'cota': 3100, 'data': '2026-11-20', 'sense': True}, True), ({'cota': 3100, 'data': '2026-11-20'}, True), ({'cota': 3300, 'data': '2026-11-20'}, True),
                             ({'cota': 1700, 'data': '2026-12-15', 'sense': False}, False), ({'cota': 1700, 'data': '2026-12-15'}, False)):
            p.goto(base + idi + 'sobre.html', wait_until='domcontentloaded')
            p.evaluate("d => localStorage.setItem('cap-cota-v1', JSON.stringify(d))", desat)
            p.reload(wait_until='domcontentloaded')
            p.wait_for_selector('.cel-info', state='attached', timeout=15000)
            p.evaluate("document.querySelector('.cel-info').click()")
            t = p.evaluate("document.getElementById('cel-real').textContent").replace('\xa0', ' ')
            ok((diu in t) == sense and not re.search(r'3[.,\s]?[13]00 m', t) and (sense or re.search(r'1[.,]?700 m', t)), 'ⓘ de la capçalera (%s, %s): %s' % (idi or 'ca', desat, t[:260]))
    ctx.close()
    # El gràfic: temporada amb dies sense cota
    p = pagina(br, base, 'index.html')
    p.evaluate("document.getElementById('g-cota').scrollIntoView()")
    p.wait_for_function("window.Chart && Object.values(Chart.instances || {}).some(c => c.canvas.id === 'g-cota' && c.data.datasets.some(d => d.data.length > 3))", timeout=40000)
    p.wait_for_timeout(1500)
    r = p.evaluate("""async () => {
      const c = Object.values(Chart.instances).find(c => c.canvas.id === 'g-cota');
      const pts = []; c.data.datasets.forEach((d, i) => c.isDatasetVisible(i) && d.data.forEach((v, j) => { if (v && v.y != null) { pts.push([i, j, v]); } }));
      const diu = ([i, j]) => { c.tooltip.setActiveElements([{ datasetIndex: i, index: j }], { x: 50, y: 50 }); c.update('none'); return c.tooltip.body.map(b => b.lines.concat(b.after).join(' ')).concat(c.tooltip.afterBody).join(' '); };
      let blob = null; const u = URL.createObjectURL; URL.createObjectURL = b => { if (/csv/.test(b.type)) { blob = b; } return u.call(URL, b); };
      [...c.canvas.closest('.grafic').querySelectorAll('button')].find(b => /Comparteix aquest gr/.test(b.getAttribute('aria-label') || b.title || b.textContent)).click();
      await new Promise(r => setTimeout(r, 300)); const m = document.querySelector('[data-acc="csv"]'); if (m) { m.click(); }
      await new Promise(r => setTimeout(r, 500));
      return { sostre: pts.filter(x => x[2].y === 3100 && x[2].nota).map(diu), alt: c.canvas.getAttribute('aria-label') || '', csv: blob ? await blob.text() : '' };
    }""")
    ok(r['sostre'] and all('sense cota' in t for t in r['sostre']), 'gràfic de cota: el globus no diu «sense cota»: %s' % r['sostre'][:3])
    ok(not any(re.search(r'3\.?100', t) for t in r['sostre'] + [r['alt'], r['csv'].replace(';', ',')]), 'gràfic de cota: encara diu 3.100: %s · %s' % (r['alt'][:300], r['csv'][:600]))
    ok(r['alt'] and 'Cel·la buida' in r['csv'], 'gràfic de cota: falta el text alternatiu o la nota del CSV: %s · %s' % (r['alt'][:200], r['csv'][:300]))
    p.close()


def nevades(br, base):
    """Cada episodi de la temporada en curs, amb la mateixa superfície que la sèrie que dibuixa la pàgina."""
    import datetime as dt
    eps = [e for e in json.loads(llegeix('dades', 'episodis.json'))['episodis'] if e['temporada'] >= 2026]
    for e in eps:
        t = json.loads(llegeix('dades', 'clima', 'temporada_%d.json' % e['temporada']))
        area = json.loads(llegeix('dades', 'clima', 'resum.json'))['arees_km2']["Tota l'àrea"]['total']
        for dia, km2 in ((e['abans'], e['km2_abans']), (e['despres'], e['km2_despres'])):
            v = t['modis']['zones']["Tota l'àrea"]['total'][(dt.date.fromisoformat(dia) - dt.date.fromisoformat(t['inici'])).days] / 100 * area
            ok(abs(v - km2) <= 0.51, 'Les grans nevades, %s: %s km², i la sèrie de Clima diu %.1f' % (dia, km2, v))


def comparacio(br, base):
    for idi, diu in (('', 'no arriba a 10'), ('es/', 'no llega a 10'), ('en/', 'is below 10')):
        p = pagina(br, base, idi + 'index.html')
        p.wait_for_function("document.getElementById('sel-temporada').options.length > 5", timeout=30000)
        p.evaluate("document.getElementById('comp-text').scrollIntoView()")
        t = {}
        for temp, zona in (('2017-2018', 'Prepirineu'), ('2017-2018', "Tota l'àrea")):
            p.evaluate("""([t, z]) => { for (const [id, v] of [['sel-temporada', t], ['sel-zona', z]]) { const s = document.getElementById(id); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); } }""", [temp, zona])
            p.wait_for_function("document.getElementById('comp-text').textContent.includes('2018')", timeout=20000)
            p.wait_for_timeout(700)
            t[zona] = p.evaluate("document.getElementById('comp-text').textContent").replace('\u00a0', ' ')
        ok('33 km²' in t['Prepirineu'] and '%' not in t['Prepirineu'] and diu in t['Prepirineu'], '%sportada, Prepirineu 2017-18: %s' % (idi, t['Prepirineu']))
        ok('%' in t["Tota l'àrea"] and diu not in t["Tota l'àrea"], '%sportada, tota l\'àrea 2017-18: hi falta el %%: %s' % (idi, t["Tota l'àrea"]))
        p.close()


def maxim_clima(br, base):
    """Amb un màxim de 929 km² a la sèrie i 1.658 km² a Sentinel-2 el 27-11-2026. Es fixen les dades: les de cada dia canvien."""
    def json_amb(nom, fes):
        d = json.loads(llegeix(*nom.split('/')))
        fes(d)
        return lambda r: r.fulfill(json=d)

    def talla(d):
        d['dies'] = [x for x in d['dies'] if x['data'] <= '2026-12-15']

    def en_curs(d):
        d['temporades'] = [a for a in d['temporades'] if a <= 2026]
        d['indicadors']['2026']["Tota l'àrea"].update(sup_max_km2=929, complet=False)
    canvis = {'**/dades/serie.json*': json_amb('dades/serie.json', talla), '**/dades/clima/resum.json*': json_amb('dades/clima/resum.json', en_curs)}
    for idi, diu in (('', 'Sentinel-2, que té més detall, en va veure 1.658 km² el 27 nov. La sèrie'), ('es/', 'vio 1.658 km² el 27 nov. La serie'), ('en/', 'saw 1,658 km² on 27 Nov. The MODIS')):
        p = pagina(br, base, idi + 'clima.html', canvis=canvis)
        try:
            p.wait_for_function("document.getElementById('r-s2').textContent.length > 20", timeout=25000)
            p.wait_for_timeout(800)
        except Exception:  # noqa: BLE001
            pass
        t = p.evaluate("document.getElementById('r-s2').textContent").replace('\u00a0', ' ')
        ok(diu in t, '%sClima: la nota del màxim diu «%s»' % (idi, t))
        p.close()


def aproximat(br, base):
    for f in ('muntanya.js', 'raco.js', 'simulador.js', 'sortida.js', 'laboratori.js', 'llocs.js', 'widget.html', 'panell.html', 'butlleti.html', 'index.html', 'resposta.js',
              'scripts/llocs_pagines.py', 'xarxes/story.py', 'xarxes/targeta.py', 'xarxes/targeta_regio.py', 'xarxes/tuit.py', 'xarxes/instagram.py'):
        for n, linia in enumerate(llegeix(*f.split('/')).split('\n'), 1):
            ok(not re.search(r"≈[^,;]{0,30}(?:cota50|round\(z\[.cota|z\.cota|mn\(cota)", linia), '%s:%d: «≈» davant de la cota del 50 %%' % (f, n))


def regions(br, base):
    for r in ('arago', 'luchon-navarra', 'catalunya-nord-arieja', 'andorra'):
        for idi in ('', 'es/', 'en/'):
            h = llegeix(*(idi + r + '/index.html').split('/'))
            ok(set(re.findall(r'href="([^"]*#estat)"', h)) == {idi + r + '/#estat'}, '%s%s: «Estat actual» no es queda a la regió' % (idi, r))
            ok(r == 'andorra' or not re.search(r'name="description" content="[^"]*(gruix|espesor|depth)', h), '%s%s: la descripció promet un gruix que no hi és' % (idi, r))
    p = pagina(br, base, 'arago/index.html')
    p.wait_for_function("document.querySelectorAll('#mapa-int .leaflet-control-layers-overlays label').length > 1", timeout=30000)
    ok('Hores de sol' not in p.evaluate("document.querySelector('#mapa-int .leaflet-control-layers').textContent"), "Aragó: s'ofereixen les hores de sol, que no hi estan calculades")
    p.evaluate("document.querySelector('#e-cota').closest('[data-origen]').querySelector('.or-b-dins').click()")
    p.wait_for_selector('dialog.or-dialeg[open]', timeout=8000)
    t = p.evaluate("document.querySelector('dialog.or-dialeg').textContent")
    ok('Copernicus GLO-30' in t and '{' not in t, "Aragó: «D'on surt» no diu el model del terreny d'aquí")
    p.close()


# Una estació de cada racó on el botó «Pirineu català» podria caure, amb dades d'ara: (regió, nom, latitud, longitud)
VEINES = [('luchon-navarra', n, a, o) for n, a, o in (('Le Mourtis', 42.911, .766), ('Superbagnères', 42.7705, .5763), ('Loudervielle', 42.802, .443), ('Val Louron', 42.7912, .388), ('Nistos', 42.94, .45), ('La Mongie', 42.909, .172))] \
    + [('catalunya-nord-arieja', n, a, o) for n, a, o in (('Guzet', 42.787, 1.30), ('Ax · Saquet', 42.6742, 1.7913))] + [('', 'Cerler', 42.55, .55), ('', "Port Ainé", 42.42, 1.21)]


def boto_catala(br, base):
    """Al mapa d'una regió, el botó «Pirineu català» es llegeix sencer i no tapa cap estació de la regió (26-XII-2026: a la de
    Luchon a Navarra, els números de cinc estacions li quedaven a sobre)."""
    ara = int(time.time())
    cos = json.dumps({'quan': ara, 'estacions': [{'codi': 'mf%d' % i, 'nom': n, 'alt': 1700, 'lat': a, 'lon': o, 'font': 'mf', 'manual': True, 'gruix': [[ara - 7200, 50]]} for i, (_, n, a, o) in enumerate(VEINES)]})
    for r in ('luchon-navarra', 'catalunya-nord-arieja'):
        for mida in ((320, 640), (390, 844), (1440, 900)):
            p = pagina(br, base, r + '/index.html', mida, {'**/veines-ara/estacions.json*': lambda x: x.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=cos)})
            p.evaluate("document.getElementById('mapa-neu').scrollIntoView({block: 'center'})")
            try:
                p.wait_for_function("document.querySelector('#mapa-int .regio-nom a') && [...document.querySelectorAll('#mapa-int .leaflet-marker-icon')].some(e => /^50/.test(e.textContent.trim()))", timeout=30000)
            except Exception:
                problemes.append('%s %d px: no surten el botó «Pirineu català» i les estacions' % (r, mida[0]))
                p.close()
                continue
            p.wait_for_timeout(1200)
            sobre, tapades = p.evaluate("""() => {
              const a = document.querySelector('#mapa-int .regio-nom a'), b = a.getBoundingClientRect();
              const mig = [.06, .2, .35, .5, .65, .8, .94].every(x => a.contains(document.elementFromPoint(b.left + b.width * x, b.top + b.height / 2)));
              return [mig, [...document.querySelectorAll('#mapa-int .leaflet-marker-icon:not(.regio-nom)')].filter(e => { const q = e.getBoundingClientRect(), x = (q.left + q.right) / 2, y = (q.top + q.bottom) / 2;
                return q.width && x > b.left - 6 && x < b.right + 6 && y > b.top - 6 && y < b.bottom + 6; }).map(e => e.title || e.getAttribute('aria-label') || e.textContent)]; }""")
            ok(sobre, '%s %d px: el botó «Pirineu català» queda tapat' % (r, mida[0]))
            dins = [t for t in tapades if any(q == r and n in t for q, n, _, _ in VEINES)]
            ok(not dins, '%s %d px: el botó «Pirineu català» tapa %s' % (r, mida[0], ', '.join(dins)))
            p.close()


def hidrologia(br, base):
    p = pagina(br, base, 'hidrologia.html', canvis={'**/dades/zones.geojson*': lambda r: r.abort()})
    p.evaluate("document.getElementById('c-mapa').scrollIntoView()")
    try:
        p.wait_for_selector('#c-mapa .mapa-falla', timeout=15000)
    except Exception:
        problemes.append('Hidrologia: sense les zones, el mapa queda buit i no ho diu')
    p.close()


def planificador(br, base):
    """tallsDe (ruta.js) amb els mateixos llindars que te_talls (scripts/llocs_pagines.py)."""
    f = re.search(r'  function tallsDe\(m\) \{.*?\n  \}\n', llegeix('ruta.js'), re.S)
    p = br.new_page()
    mostra = lambda s: [{'neu': {'n': 'neu', 's': 'sense', 'c': 'clapes', 'x': 'nuvol'}[c], 'd': 25 * i} for i, c in enumerate(s)]  # noqa: E731
    for s, bo in (('n' * 100, 0), ('n' * 95 + 's' * 5, 0), ('n' * 80 + 's' * 20, 20), ('n' * 300 + 's' * 11, 4), ('x' * 10, 0), ('nnnnnnns' * 20, 0), ('nnnnns' * 20, 17)):
        r = p.evaluate('([m]) => { %s return tallsDe(m); }' % f[0], [mostra(s)])
        ok(r == bo, 'planificador: «%s…» dona %s i havia de donar %s' % (s[:12], r, bo))
    p.close()
    t = llegeix('ruta.js')
    ok("r.talls ? 'Primer tram llarg de neu des de'" in t, 'planificador: diu «continuada» encara que hi hagi talls')


def tapats(br, base):
    """Amb la llista de capes oberta a pantalla completa, cap quadre a sobre."""
    for w, h in ((844, 390), (360, 640)):
        ctx = br.new_context(viewport={'width': w, 'height': h}, service_workers='block', has_touch=True, is_mobile=True)
        ctx.add_init_script("try { sessionStorage.setItem('portada-vista', '1'); } catch (e) {}")
        ctx.route(lambda u: not u.startswith(base), lambda r: r.abort())
        p = ctx.new_page()
        p.goto(base + 'index.html', wait_until='load', timeout=45000)
        # El mapa només es munta quan s'hi arriba (400 px de marge). Amb el mòbil de costat queda just al límit: cal baixar-hi
        p.evaluate("document.getElementById('mapa-neu').scrollIntoView()")
        p.wait_for_function("window.mapaGran && document.querySelector('#mapa-int .leaflet-control-layers')", timeout=30000)
        n = p.evaluate("""() => { const m = document.getElementById('mapa-int'); m.classList.add('mapa-gran'); m.querySelector('.leaflet-control-layers').classList.add('leaflet-control-layers-expanded');
          const c = document.createElement('div'); c.className = 'gx-caixa'; m.appendChild(c); const v = getComputedStyle(c).visibility; c.remove(); return v; }""")
        ok(n == 'hidden', '%d x %d: la llista de capes té el quadre del gruix a sobre' % (w, h))
        ctx.close()


def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Silenci, directory=ARREL))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = 'http://127.0.0.1:%d/' % srv.server_port
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None)
        proves = (planificador, regions, boto_catala, hidrologia, portada, csv, cota, nevades, comparacio, maxim_clima, aproximat, tapats)
        for prova in [f for f in proves if not sys.argv[1:] or f.__name__ in sys.argv[1:]]:
            try:
                prova(br, base)
            except Exception as e:  # noqa: BLE001
                problemes.append('%s: %s' % (prova.__name__, str(e).split('\n')[0]))
        br.close()
    srv.shutdown()
    for x in problemes:
        print('::error::' + x)
    print('%d problemes' % len(problemes))
    return 1 if problemes else 0


if __name__ == '__main__':
    sys.exit(main())
