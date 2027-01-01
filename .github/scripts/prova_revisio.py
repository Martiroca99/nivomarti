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
  - el mapa de cada regió dibuixa la neu de les veïnes, amb la data, i no té cap botó a sobre; al mòbil, selector, botons i titular sencers;
  - a la fitxa d'un punt d'Andorra, el % de neu és el de la seva franja (en deia una de 200 m més avall: comencen a 800 m, i no a 1.000);
  - a les altres regions, el mòbil baixa la versió petita d'«Abans i ara» i el mapa 3D del menú s'obre a la regió;
  - el cercador troba les altres regions i les seves zones, en els tres idiomes;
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
    dies = [('Imatge del 1 de gener', "Imatge de l'1 de gener"), ('del 11 gen. al 1 febr.', "de l'11 gen. a l'1 febr."), ('El 11 % del terreny', "L'11 % del terreny"),
            ('és el <b>1 de maig</b>', "és l'<b>1 de maig</b>"), ('per sobre del 1.200 m, el 1r i del 11,5 al 21 %', 'per sobre del 1.200 m, el 1r i del 11,5 al 21 %')]
    ok([p.evaluate('t => window.elsDies(t)', x) for x, _ in dies] == [y for _, y in dies], "una frase feta amb el dia 1 o l'11 no s'apostrofa bé")
    p.evaluate("document.documentElement.lang = 'es'")
    ok(p.evaluate("window.elsDies('Imagen del 11 de enero')") == 'Imagen del 11 de enero', "en castellà no s'ha d'apostrofar res")
    p.evaluate("document.documentElement.lang = 'ca'")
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
        t, cru = {}, ''
        for temp, zona in (('2017-2018', 'Prepirineu'), ('2017-2018', "Tota l'àrea")):
            p.evaluate("""([t, z]) => { for (const [id, v] of [['sel-temporada', t], ['sel-zona', z]]) { const s = document.getElementById(id); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); } }""", [temp, zona])
            # el text de la zona d'abans també diu «2018»: s'espera que canviï (28-12-2026: amb la màquina carregada es llegia el vell)
            p.wait_for_function("(v) => { const x = document.getElementById('comp-text').textContent; return x.includes('2018') && x !== v; }", arg=cru, timeout=20000)
            p.wait_for_timeout(700)
            cru = p.evaluate("document.getElementById('comp-text').textContent")
            t[zona] = cru.replace('\u00a0', ' ')
        ok('33 km²' in t['Prepirineu'] and '%' not in t['Prepirineu'] and diu in t['Prepirineu'], '%sportada, Prepirineu 2017-18: %s' % (idi, t['Prepirineu']))
        ok('%' in t["Tota l'àrea"] and diu not in t["Tota l'àrea"], '%sportada, tota l\'àrea 2017-18: hi falta el %%: %s' % (idi, t["Tota l'àrea"]))
        p.close()


def maxim_clima(br, base):
    """Amb un màxim de 929 km² a la sèrie i 1.658 km² a Sentinel-2 el 27-11-2026. Es fixen les dades: les de cada dia canvien."""
    # dades-web.js demana primer les sèries partides. La prova ha d'oferir el mateix
    # escenari per aquestes vies i pels fitxers complets, també quan 2026 ja sigui passat.
    sys.path.insert(0, ARREL)
    from scripts.dades_web import a_columnes, tall
    serie = json.loads(llegeix('dades', 'serie.json'))
    serie['dies'] = [x for x in serie['dies'] if x['data'] <= '2026-12-15']
    inici = tall(serie['dies'][-1]['data'])
    passat = a_columnes([x for x in serie['dies'] if x['data'] < inici])
    ara = dict(serie, dies=[x for x in serie['dies'] if x['data'] >= inici], passat='dades/web/serie_passat.prova.json')
    resum = json.loads(llegeix('dades', 'clima', 'resum.json'))
    resum['temporades'] = [a for a in resum['temporades'] if a <= 2026]
    resum['indicadors']['2026']["Tota l'àrea"].update(sup_max_km2=929, complet=False, dies_neu=9,
        dies_neu_precis=9.466, fins_neu='2026-12-23', ultim_clar='2026-12-16')
    resum_ara = dict(resum, passat='dades/web/resum_passat.prova.json')
    resum_passat = {'clima': resum_ara.pop('clima')}
    def resposta(d):
        return lambda r: r.fulfill(json=d)

    canvis = {'**/dades/' + nom + '*': resposta(d) for nom, d in {
        'serie.json': serie, 'web/serie_ara.json': ara, 'web/serie_passat.prova.json': passat,
        'clima/resum.json': resum, 'web/resum_ara.json': resum_ara, 'web/resum_passat.prova.json': resum_passat,
        'actual.json': {'data': '2026-12-15'},
    }.items()}
    for idi, diu in (('', 'Sentinel-2, que té més detall, en va veure 1.658 km² el 27 nov. La sèrie'), ('es/', 'vio 1.658 km² el 27 nov. La serie'), ('en/', 'saw 1,658 km² on 27 Nov. The MODIS')):
        p = pagina(br, base, idi + 'clima.html', canvis=canvis)
        try:
            p.wait_for_function("document.getElementById('r-s2').textContent.length > 20", timeout=25000)
            p.wait_for_timeout(800)
        except Exception:  # noqa: BLE001
            pass
        t = p.evaluate("document.getElementById('r-s2').textContent").replace('\u00a0', ' ')
        ok(diu in t, '%sClima: la nota del màxim diu «%s»' % (idi, t))
        nota = p.locator('#h-ara').text_content().replace('\u00a0', ' ')
        ok(('9.5 days' if idi == 'en/' else '9,5 días' if idi == 'es/' else '9,5 dies') in nota and '23 ' in nota,
           '%sClima: cal mostrar els dies amb un decimal i la data de tall, rebut «%s»' % (idi, nota))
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


REGIONS = ('andorra', 'arago', 'luchon-navarra', 'catalunya-nord-arieja')
# Línies del titular que no són l'última, i quina part de l'amplada omplen sense justificar-les
TITULAR = """() => {
  const b = document.querySelector('#resposta-curta .rc-v'), cs = getComputedStyle(b), x = document.createElement('canvas').getContext('2d'), r = document.createRange();
  x.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
  const t = document.createTreeWalker(b, NodeFilter.SHOW_TEXT), linies = {};
  for (let n; (n = t.nextNode());) { for (const m of n.data.matchAll(/\\S+/g)) { r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); const y = Math.round(r.getBoundingClientRect().top); (linies[y] = linies[y] || []).push(m[0]); } }
  const l = Object.keys(linies).map(Number).sort((a, b) => a - b).map(y => linies[y].join(' '));
  return [l.slice(0, -1).map(q => x.measureText(q).width / b.clientWidth), l];
}"""


def mapa_regions(br, base):
    """El mapa de cada regió és com el de la portada: la neu de totes les veïnes amb la data de cada imatge, i res a sobre (26-XII-2026: el botó
    blau «Pirineu català» tapava estacions i les veïnes hi sortien sense neu). Al mòbil, el selector de zona es llegeix sencer, els botons
    omplen la fila i el titular no té forats."""
    for r in REGIONS:
        for idioma, mida in (('', (320, 640)), ('es/', (390, 844)), ('en/', (1440, 900))):
            on = '%s%s %d px' % (idioma, r, mida[0])
            p = pagina(br, base, idioma + r + '/index.html', mida)
            p.evaluate("document.getElementById('mapa-neu').scrollIntoView({block: 'center'})")
            try:
                p.wait_for_function("window.regionsNeu && document.querySelector('#resposta-curta .rc-v')", timeout=30000)
            except Exception:
                problemes.append('%s: el mapa no dibuixa la neu de les regions veïnes' % on)
                p.close()
                continue
            p.wait_for_timeout(600)
            ok(p.evaluate('window.regionsNeu.length') == 4, '%s: falta la neu d\'alguna regió veïna' % on)
            ok(p.locator('#mapa-int .regio-nom').count() == 0, '%s: torna a haver-hi un botó a sobre del mapa' % on)
            # Cada veïna amb una altra data que la del mapa, dita a sota
            dates = p.evaluate("""() => fetch(new URL('dades/actual.json', document.baseURI.replace(/(es|en)\\/$/, '') + '%s/')).then(x => x.json()).then(a => [
              window.regionsNeu.filter(q => q.actual.mapa.data !== a.mapa.data).length, document.querySelectorAll('#mapa-regions .peu-mapa > span').length, document.getElementById('mapa-regions').hidden])""" % r)
            ok(not dates[0] or (not dates[2] and dates[1] >= 2 * dates[0]), '%s: sota el mapa falta la data d\'alguna regió veïna' % on)
            if mida[0] < 600:
                tall = p.evaluate("""() => { const s = document.getElementById('sel-zona'), cs = getComputedStyle(s), x = document.createElement('canvas').getContext('2d');
                  x.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily; const o = s.selectedOptions[0];
                  return [o.label, x.measureText(o.label).width, s.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 16]; }""")
                ok(tall[1] <= tall[2], '%s: «%s» no hi cap, al selector de zona' % (on, tall[0]))
                files = p.evaluate("""() => { const f = {}, c = document.querySelector('#estat .barra-mapa'), W = c.clientWidth;
                  [...c.children].filter(e => e.offsetWidth).forEach(e => { const q = e.getBoundingClientRect(), y = Math.round(q.top / 8); (f[y] = f[y] || [0, ''])[0] += q.width; f[y][1] += e.textContent.trim().slice(0, 20) + ' '; });
                  return Object.values(f).filter(q => q[0] < W * .8).map(q => q[1]); }""")
                ok(not files, '%s: al costat de «%s» queda mitja fila buida' % (on, ', '.join(files)))
                p.wait_for_function("document.fonts.status === 'loaded'", timeout=15000)
                p.wait_for_timeout(200)
                plenes, linies = p.evaluate(TITULAR)
                ok(all(q > .8 for q in plenes), '%s: el titular queda amb forats: %s' % (on, ' / '.join(linies)))
                # I a qualsevol altra amplada de mòbil: quan la frase hi cap just, el navegador la pot partir per una altra paraula
                for ample in range(325, 431, 15) if r == 'arago' else ():
                    p.set_viewport_size({'width': ample, 'height': mida[1]})
                    p.evaluate("window.dispatchEvent(new Event('resize'))")
                    plenes, linies = p.evaluate(TITULAR)
                    ok(all(q > .8 for q in plenes), '%s, a %d px: el titular queda amb forats: %s' % (on, ample, ' / '.join(linies)))
            p.close()


def punt_vei(br, base):
    """Un punt tocat en una altra regió porta la data de la imatge d'allà (la de l'est, si la zona en té una de més nova) i la font
    d'allaus del seu territori, no la de la pàgina."""
    p = pagina(br, base, 'catalunya-nord-arieja/index.html', (390, 844))
    p.evaluate("document.getElementById('mapa-neu').scrollIntoView({block: 'center'})")
    p.wait_for_function('window.regionsNeu && window.Punt', timeout=30000)
    cat = json.load(open(os.path.join(ARREL, 'dades', 'actual.json'), encoding='utf-8'))
    est = cat.get('est') or {}
    # Els dos punts han de tenir a prop un pendent clarament per sobre de 30° (37°): la font d'allaus només surt en terreny així.
    for lloc, lat, lon, zona, font in (('Puigmal', 42.375, 2.11, 'Ter - Freser', 'icgc'), ('nord d\'Andorra', 42.60, 1.50, None, 'meteo.ad')):
        data, html = p.evaluate('([a, o]) => Punt.info(a, o).then(q => [q.data, Punt.html(q)])', [lat, lon])
        vol = json.load(open(os.path.join(ARREL, 'andorra', 'dades', 'actual.json'), encoding='utf-8'))['mapa']['data'] if not zona else est['data'] if zona in est.get('zones', {}) else cat['mapa']['data']
        ok(data == vol, 'punt a %s des de la Catalunya Nord: diu la imatge del %s i és la del %s' % (lloc, data, vol))
        ok(font in html and 'meteofrance' not in html, 'punt a %s des de la Catalunya Nord: no porta la font d\'allaus d\'allà' % lloc)
    p.close()


def franja_punt(br, base):
    p = pagina(br, base, 'andorra/index.html')
    p.evaluate("document.getElementById('mapa-neu').scrollIntoView({block: 'center'})")
    p.wait_for_function('window.Punt', timeout=30000)
    zones = json.loads(llegeix('andorra', 'dades', 'actual.json'))['zones']
    punts = p.evaluate('''() => { const l = []; for (let a = 42.46; a < 42.65; a += .03) { for (let o = 1.45; o < 1.76; o += .05) { l.push([a, o]); } }
      return Promise.all(l.map(q => Punt.info(q[0], q[1]).then(i => [i.zona, i.alt, i.or4, i.pct, i.neu]))); }''')
    vistos = 0
    for zona, alt, or4, pct, neu in punts:
        if not zona or pct is None or neu == 'nuvol':
            continue
        pf = zones[zona]['perfil']
        k = next((i for i, f in enumerate(pf['franges']) if int(f.split('-')[0]) <= alt < int(f.split('-')[1])), None)
        val = None if k is None else (pf[or4] if or4 else pf['total'])[k]
        if val is not None:
            vistos += 1
            ok(abs(val - pct) < .1, "Andorra, punt a %d m (%s): diu %s %% de neu en aquella altitud i orientació, i n'hi ha %s %%" % (alt, zona, pct, val))
    ok(vistos >= 10, 'Andorra: només s\'ha pogut mirar la franja de %d punts' % vistos)
    p.close()


def regions_mobil(br, base):
    noms = {'andorra': 'Andorra', 'arago': 'Aragó', 'luchon-navarra': 'De Luchon a Navarra', 'catalunya-nord-arieja': 'Catalunya Nord i Arieja'}
    for r in REGIONS:
        p = pagina(br, base, r + '/index.html', (390, 844))
        p.wait_for_function("document.querySelector('#mapa-int .leaflet-control-layers')", timeout=30000)
        p.evaluate("document.getElementById('comparador-neu').scrollIntoView()")
        p.wait_for_function("document.getElementById('comp-img-abans').naturalWidth && document.getElementById('comp-img-ara').naturalWidth", timeout=30000)
        grans = p.evaluate("['comp-img-abans', 'comp-img-ara'].map(i => document.getElementById(i).src).filter(s => /mapa_(anterior|clara|neu)\\.jpg/.test(s)).map(s => s.split('/').pop())")
        ok(not grans, '%s: el mòbil baixa la imatge gran d\'«Abans i ara» (%s)' % (r, ', '.join(grans)))
        on = p.evaluate('''() => { const l = [...document.querySelectorAll('a[href*="neu3d.html"]')]; l.forEach(a => a.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
          return [...new Set(l.map(a => decodeURIComponent(a.hash)))]; }''')
        ok(on == ['#z=' + noms[r]], '%s: el mapa 3D del menú no s\'obre a la regió: %s' % (r, on))
        p.close()


def cerca_regions(br, base):
    # Els llocs d'aquí no han de perdre el lloc: «Cerdaña» ha de continuar donant Lles, i «Ribagorza», la zona d'aquí
    casos = {'': (('Andorra', 'andorra/'), ('canigo', 'catalunya-nord-arieja/'), ('Aragó', 'arago/'), ('Sobrarb', 'arago/#zona=Sobrarb'), ('Navarra', 'luchon-navarra/'),
                  ('Pirineu aragonès', 'arago/'), ('Pirineu francès', 'luchon-navarra/'), ('Pyrénées-Orientales', 'catalunya-nord-arieja/'), ('Cerdanya', 'estacions/lles.html')),
             'es/': (('Aragón', 'arago/'), ('Ordino', 'andorra/#zona=Ordino'), ('Pirineo aragonés', 'arago/'), ('Pirineos Orientales', 'catalunya-nord-arieja/'),
                     ('Rosellón', 'catalunya-nord-arieja/'), ('Cerdaña', 'estacions/lles.html'), ('Ribagorza', 'index.html#zona=Ribagor')),
             'en/': (('Aragon', 'arago/'), ('Luchon', 'luchon-navarra/'), ('French Pyrenees', 'luchon-navarra/'), ('Aragonese Pyrenees', 'arago/'), ('Cerdagne', 'estacions/lles.html'))}
    for idi, proves in casos.items():
        p = pagina(br, base, idi + 'cronica.html')
        p.evaluate("(src) => new Promise((f, k) => { const s = document.createElement('script'); s.src = src; s.onload = f; s.onerror = k; document.head.append(s); })", base + 'cerca.js?prova')
        for q, vol in proves:
            surt = p.evaluate("q => Cerca.cerca(q).then(l => l.slice(0, 4).map(x => x.href))", q)
            ok(any(x.startswith(base + idi + vol) for x in surt), 'cercador (%s): «%s» no troba %s, sinó %s' % (idi or 'ca', q, vol, surt))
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
        proves = (planificador, regions, mapa_regions, punt_vei, franja_punt, regions_mobil, cerca_regions, hidrologia, portada, csv, cota, nevades, comparacio, maxim_clima, aproximat, tapats)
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
