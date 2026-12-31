#!/usr/bin/env python3
"""Full «Com va l'hivern» de cada zona (panell.html?zona=…, full-zona.js).

Comprova que:
  - les xifres d'avui són les de la fitxa de zona de la portada i les d'avui.json (km², % nevat, posició i % de l'habitual);
  - el «mes a mes» i les barres del mateix dia són els que surten de recalcular-ho a part amb scripts/serie_s2.py;
  - l'A4 no desborda mai: avui, al maig (set mesos, deu temporades) amb l'avís de dada vella, i amb la zona tapada;
  - al mòbil no hi ha desplaçament horitzontal, i la imatge per compartir es fa (1080 × 1350);
  - en ca, es i en no hi ha «undefined», «NaN» ni «null»;
  - una zona amb la imatge més nova que la del total té mapa, amb la neu només on n'hi ha i dins de la zona, i sense la capa hi ha l'enllaç;
  - el % de l'habitual del panell és el del full de la zona, amb la data si és d'un dia anterior a la imatge;
  - el panell general no ensenya mai núvols grocs, a l'A4 hi cap tot, al mòbil hi surten totes les estacions i, si el Meteocat no respon, la resta hi és.

Ús:  python .github/scripts/prova_full_zona.py      (cal: pip install playwright pillow && playwright install chromium)
"""
import datetime as dt, functools, http.server, io, json, os, re, sys, threading

from PIL import Image

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'scripts'))
import serie_s2
from prova_estats import ACTUAL, ARREL, AVUI, CHROMIUM, FA3, Pagina, Silenci, llegeix, migdia

TOT = "Tota l'àrea"
SLUGS = {'aran': 'Aran - Franja Nord de la Pallaresa', 'ribagorcana': 'Ribagorçana - Vall Fosca', 'pallaresa': 'Pallaresa', 'perafita': 'Perafita - Puigpedrós',
         'cadi': 'Vessant Nord del Cadí - Moixeró', 'ter-freser': 'Ter - Freser', 'prepirineu': 'Prepirineu', 'tot': TOT}
XEMA = [{'codi_estacio': 'Z%d' % i, 'nom_estacio': 'Estació de prova amb nom llarg %d' % i, 'altitud': str(2000 + i), 'latitud': '42.70', 'longitud': '0.95'} for i in range(13)]      # tantes com n'hi ha de debò: al panell no hi caben totes
res = []


def ok(be, nom, detall=''):
    res.append(bool(be))
    print(('  bé   ' if be else '  MAL  ') + nom + ('' if be else ' · «%s»' % str(detall)[:400]), flush=True)


def lectures(ara):
    return json.dumps([{'codi_estacio': e['codi_estacio'], 'valor_lectura': str(40 + i), 'codi_estat': 'V', 'data_lectura': (ara - dt.timedelta(hours=h)).strftime('%Y-%m-%dT%H:%M:%S.000')}
                       for i, e in enumerate(XEMA) for h in (30, 24, 12, 2, 1)])


def dades_del(dia, zona=None):
    """El web tal com seria amb «dia» com a última imatge (i, si es diu, amb una zona mig tapada)."""
    s = llegeix('dades/serie.json')
    s['dies'] = [d for d in s['dies'] if d['data'] <= dia]
    a = json.loads(json.dumps(ACTUAL))
    a['data'] = a['mapa']['data'] = s['dies'][-1]['data']
    for z, v in s['dies'][-1]['zones'].items():
        a['zones'][z].update(v)
    if zona:
        a['zones'][zona]['pct_sense_dades'] = 80
    # Sense els fitxers partits de dades/web la pàgina llegeix la sèrie sencera
    return {'dades/actual.json': json.dumps(a), 'dades/serie.json': json.dumps(s), 'dades/web/serie_ara.json': 'x'}


def full(br, B, slug, l, ara, dades=None, ample=1280, falla=None):
    d = {'nzvn-apee': lectures(ara), 'yqwd-vj5e': json.dumps(XEMA), 'dades/actual.json': json.dumps(ACTUAL)}     # ACTUAL, sense les zones de l'est (prova_est_web.py)
    d.update(dades or {})
    pg = Pagina(br, B, 'panell.html?zona=%s&idioma=%s' % (slug, l), ara, dades=d, ample=ample, falla=falla)
    pg.p.wait_for_selector('.full.fz')
    pg.p.wait_for_function("() => !document.querySelector('#estacions .pendent') || !/…$/.test(document.querySelector('#estacions').textContent)")
    pg.p.wait_for_timeout(150)
    pg.p.evaluate("() => Promise.all([...document.images].map((i) => i.decode().catch(() => 0)))")
    return pg


def text_km(v):
    return '< 1' if 0 < v < 1 else '{:,}'.format(serie_s2.js_round(v)).replace(',', '.')


def recalcul(z):
    """(mes a mes, barres) amb el codi de Python: el mateix que ha de dir el full en català."""
    dies = [d for d in llegeix('dades/serie.json')['dies'] if serie_s2.dins_temporada(d['data'])]
    a0 = serie_s2.temporada(ACTUAL['data'])
    meva = serie_s2.interpola(dies, a0, z, 100) or []
    altres = [s for s in (serie_s2.interpola(dies, a, z, 100) for a in sorted({serie_s2.temporada(d['data']) for d in dies} - {a0})) if s]
    mesos = {}
    for k, v in enumerate(meva):
        q = [s[k] for s in altres if s[k] is not None]
        if v is not None and len(q) >= 3:
            mesos.setdefault((dt.date(a0, 11, 1) + dt.timedelta(days=k)).month, []).append((v, sum(q) / len(q)))
    area = serie_s2.area_ha(dies, z)
    files = []
    for m, v in mesos.items():
        if len(v) >= 10:
            ara, mitj = sum(x[0] for x in v) / len(v), sum(x[1] for x in v) / len(v)
            pct = serie_s2.js_round(100 * ara / mitj)
            files.append([text_km(ara), text_km(mitj), '–' if area and mitj < 0.05 * area / 100 else ('< 1' if not pct and ara else str(pct)) + ' %'])
    # Una zona que l'última imatge no ha vist prou (més de la meitat sense dades) no es compara amb els altres hiverns: el full ho diu i no fa barres
    tapada = (ACTUAL['zones'][z].get('pct_sense_dades') or 0) > serie_s2.MAX_TAPAT
    h = None if tapada else serie_s2.habitual(dies, ACTUAL['data'], z, 100)
    return files, [text_km(v) for _, v in sorted(h['altres'].items())] + [text_km(h['valor'])] if h else []


def cap(pg, nom, paper=(733, 1060)):
    """Cap bloc no trepitja el de sota, ni surt del full, a la pantalla i imprès."""
    for mitja in ('screen', 'print'):
        pg.p.emulate_media(media=mitja)
        if mitja == 'print':      # la mida útil de l'A4 amb marges de 8 mm (el panell general va apaïsat)
            pg.p.set_viewport_size({'width': paper[0], 'height': paper[1]})
        mal = pg.p.evaluate("""() => {
          const f = document.querySelector('.full'), F = f.getBoundingClientRect(), out = [];
          if (f.scrollHeight > f.clientHeight + 1 || f.scrollWidth > f.clientWidth + 1) { out.push('full ' + f.scrollHeight + '/' + f.clientHeight); }
          const v = [...f.children];
          v.forEach((e, i) => { const b = e.getBoundingClientRect(), s = v[i + 1] && v[i + 1].getBoundingClientRect();
            const fons = Math.max(...[...e.querySelectorAll('*')].map((x) => x.getBoundingClientRect().bottom), b.bottom);
            if (s && fons > s.top + 1) { out.push(e.className + ' trepitja ' + (fons - s.top).toFixed(0) + ' px'); } });
          return out; }""")
        ok(not mal, '%s, %s: hi cap tot' % (nom, mitja), mal)
    pagines = pg.p.pdf(prefer_css_page_size=True, print_background=True).count(b'/Type /Page\n')
    ok(pagines == 1, nom + ': el PDF fa una pàgina', pagines)


def net(pg, nom):
    t = pg.p.evaluate("() => document.querySelector('.full').textContent")
    ok(not any(x in t for x in ('undefined', 'NaN', 'null', '{0}', '{1}')), nom + ': sense valors trencats', t)
    return t.replace('\u00a0', ' ')


# Píxels blaus de neu (als mapes) i grocs de núvol de cada imatge, i la mida
PIXELS = """(sel) => Promise.all([...document.querySelectorAll(sel)].map((i) => i.decode().then(() => {
  const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = i.naturalWidth; c.height = i.naturalHeight; x.drawImage(i, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height).data, r = { w: c.width, h: c.height, groc: 0, blau: [0, 0] };
  for (let k = 0; k < d.length; k += 4) { if (d[k + 3] < 40) continue;
    if (d[k] > d[k + 2] + 40 && d[k + 1] > d[k + 2] + 30) r.groc++;
    if (d[k + 2] > d[k] + 70 && d[k + 2] > 130) r.blau[(k / 4) % c.width < c.width / 2 ? 0 : 1]++; }
  return r; })))"""


def mapa_est(br, B):
    """El Ter-Freser amb una imatge més nova i una capa fabricada: neu a la meitat de ponent de la zona i res a la de llevant."""
    TER = SLUGS['ter-freser']
    g = next(f for f in llegeix('dades/zones.geojson')['features'] if f['properties']['nom'] == TER)['geometry']
    punts = [c for pl in ([g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']) for c in pl[0]]
    o, e, s, n = min(c[0] for c in punts), max(c[0] for c in punts), min(c[1] for c in punts), max(c[1] for c in punts)
    capa = Image.new('RGBA', (200, 100))
    capa.paste((31, 111, 235, 255), (0, 0, 100, 100))
    b = io.BytesIO()
    capa.save(b, 'PNG')
    a, nou = json.loads(json.dumps(ACTUAL)), str(dt.date.fromisoformat(ACTUAL['data']) + dt.timedelta(days=5))
    a['est'] = {'data': nou, 'zones': {TER: a['zones'][TER]}, 'mapa': {'data': nou, 'v': nou, 'limits': [[s, o], [n, e]], 'capes': {'neu': 'dades/est/prova_capa.png'}}}
    ara = migdia(dt.date.fromisoformat(nou) + dt.timedelta(days=1))
    for l in ('ca', 'es', 'en'):
        pg = full(br, B, 'ter-freser', l, ara, {'dades/actual.json': json.dumps(a), 'prova_capa.png': b.getvalue()})
        pg.p.wait_for_function("() => /^data:image.jpeg/.test((document.querySelector('.fz-mapa') || {}).src || '')", timeout=20000)
        m = pg.p.evaluate(PIXELS, '.fz-mapa')[0]
        ok(m['w'] == 1600 and m['blau'][0] > 20000 and m['blau'][1] < m['blau'][0] / 100 and not m['groc'], l + ': una zona amb la imatge més nova té el seu mapa, amb la neu on toca', m)
        net(pg, l + ', mapa de l\'est')
        cap(pg, l + ', mapa de l\'est')
        pg.ctx.close()
    pg = full(br, B, 'ter-freser', 'ca', ara, {'dades/actual.json': json.dumps(a), 'prova_capa.png': 'x'})
    pg.p.wait_for_function("() => !document.querySelector('.fz-mapa')", timeout=20000)
    ok(pg.p.query_selector('.fz-dues a[href*="#zona="]'), 'sense la capa de neu, l\'enllaç al mapa de la portada')
    cap(pg, 'mapa de l\'est sense capa')
    pg.ctx.close()


def panell(br, B):
    ara, d = FA3, {'nzvn-apee': lectures(FA3), 'yqwd-vj5e': json.dumps(XEMA), 'dades/actual.json': json.dumps(ACTUAL)}
    for l in ('ca', 'es', 'en'):
        for ample in (1280, 390):
            pg = Pagina(br, B, 'panell.html?idioma=' + l, ara, dades=d, ample=ample)
            errors = []
            pg.p.on('pageerror', lambda e: errors.append(str(e)))
            pg.p.wait_for_selector('#estacions table')
            pg.p.wait_for_function("() => [...document.querySelectorAll('.mapa-neu img')].every((i) => i.style.visibility !== 'hidden')")
            net(pg, '%s, panell a %d px' % (l, ample))
            m = pg.p.evaluate(PIXELS, '.mapa-neu img')
            ok(m and not sum(x['groc'] for x in m) and sum(sum(x['blau']) for x in m), '%s, %d px: el mapa del panell té neu i cap núvol groc' % (l, ample), m)
            v = pg.p.evaluate("() => [...document.querySelectorAll('#estacions tbody tr')].filter((f) => f.checkVisibility()).length")
            ok(v == len(XEMA) if ample == 390 else 0 < v <= len(XEMA), '%s, %d px: les estacions del panell' % (l, ample), v)
            w = pg.p.evaluate('() => document.documentElement.scrollWidth')
            ok(w <= ample and not errors, '%s, %d px: sense desplaçament ni errors' % (l, ample), (w, errors))
            if ample == 1280:
                cap(pg, l + ', panell', (1060, 733))
            pg.ctx.close()
    # Noms com els de debò (un de llarg, «Cadí Nord - Prat d'Aguiló») i imprès des del mòbil, on omplePanell no ha pogut mesurar res
    noms = json.dumps([dict(e, nom_estacio="Cadí Nord - Prat d'Aguiló" if i == 4 else 'Estació %d' % i) for i, e in enumerate(XEMA)])
    for l in ('ca', 'es', 'en'):
        pg = Pagina(br, B, 'panell.html?idioma=' + l, ara, dades=dict(d, **{'yqwd-vj5e': noms}), ample=390)
        pg.p.wait_for_selector('#estacions table')
        cap(pg, l + ', panell des del mòbil', (1060, 733))
        # Les lletres no fan la mateixa línia a cada mòbil: hi ha de sobrar gairebé una fila, no cabre just
        sobra = pg.p.evaluate("""() => { const b = document.querySelector('.baix-sota');
          return b.nextElementSibling.getBoundingClientRect().top - Math.max(...[...b.querySelectorAll(':scope > div *')].map((x) => x.getBoundingClientRect().bottom)); }""")
        ok(sobra >= 12, l + ', panell des del mòbil: hi sobra marge', sobra)
        pg.ctx.close()
    # El Meteocat rep la petició i no contesta mai: la resta del full hi és de seguida, i al final es diu
    ctx = br.new_context(viewport={'width': 1280, 'height': 844}, service_workers='block', locale='ca-ES', timezone_id='Europe/Madrid')
    ctx.on('page', lambda p: p.route('**/nzvn-apee*', lambda r: None))
    pg = Pagina(br, B, 'panell.html', ara, dades={'yqwd-vj5e': json.dumps(XEMA), 'dades/actual.json': json.dumps(ACTUAL)}, ctx=ctx)
    pg.p.wait_for_selector('table.zones tbody tr')
    ok(len(pg.p.query_selector_all('table.zones tbody tr')) == 8, 'Meteocat mut: les zones hi són igual')
    for _ in range(6):
        pg.p.clock.run_for(10000)
    pg.p.wait_for_function("() => { const e = document.querySelector('#estacions'); return e && !/…$/.test(e.textContent.trim()); }", timeout=15000)
    net(pg, 'Meteocat mut')
    ok(not pg.p.query_selector('#estacions table'), 'Meteocat mut: el panell ho diu', pg.p.evaluate("() => document.querySelector('#estacions').textContent"))
    cap(pg, 'Meteocat mut', (1060, 733))
    ctx.close()


def rars(br, B):
    """Poca neu, neu dispersa, el mapa que no es carrega i l'estiu (revisió del 30-12-2026)."""
    swe = llegeix('dades/swe_alta.json')
    t = swe['temporades'][sorted(swe['temporades'])[-1]]
    for q in t['zones'].values():
        q['mm'] = [None] * (len(t['dies']) - 1) + [0.02]
    poca, disp = json.loads(json.dumps(ACTUAL)), json.loads(json.dumps(ACTUAL))
    poca['zones'][TOT].update(pct_nevat=0.4, neu_est_ha=1500)
    disp['zones'][TOT].update(cota=None, cota_text='', perfil=None, pct_nevat=14)
    xifra = "(k) => [...document.querySelectorAll('.xifra')][k].textContent.replace(/\\u00a0/g, ' ')"
    for l, w in (('ca', ('setmana del', 'poca neu', 'neu dispersa')), ('es', ('semana del', 'poca nieve', 'nieve dispersa')), ('en', ('week of', 'little snow', 'patchy snow'))):
        pg = Pagina(br, B, 'panell.html?idioma=' + l, FA3, dades={'dades/actual.json': json.dumps(poca), 'dades/swe_alta.json': json.dumps(swe)}, falla='dades/(neu|est)[/_].*png|mapa', ample=1280)
        pg.p.wait_for_selector('.xifra')
        a, c = pg.p.evaluate(xifra, 5), pg.p.evaluate(xifra, 2)
        ok('80 %' not in a and '< 1 hm³' in a and w[0] in a, l + ': menys de 0,5 hm³ d\'aigua, sense rang', a)
        ok(w[1] in c and '(N)' not in c, l + ': poca neu, sense cotes per vessant', c)
        pg.p.wait_for_function("() => !document.querySelector('.mapa-neu')")
        ok(pg.p.evaluate("() => { const c = document.querySelector('.baix-sota > div'); return !!c.querySelector('a[href*=index]') && !/blau|azul|blue/.test(c.querySelector('.peu').textContent); }"), l + ': sense la capa de neu, cap mapa buit: l\'enllaç al de la portada')
        pg.ctx.close()
        pg = Pagina(br, B, 'panell.html?idioma=' + l, FA3, dades={'dades/actual.json': json.dumps(disp)}, ample=1280)
        pg.p.wait_for_selector('.xifra')
        c = pg.p.evaluate(xifra, 2)
        ok('– m' not in c and w[2] in c, l + ': sense cota del 50 %, neu dispersa', c)
        pg.ctx.close()
    # Tot el Pirineu: tot el full és de la mateixa imatge, i els números de zona no hi són enlloc
    est = json.loads(json.dumps(ACTUAL))
    nou = str(dt.date.fromisoformat(ACTUAL['data']) + dt.timedelta(days=5))
    est['est'] = {'data': nou, 'zones': {SLUGS['cadi']: est['zones'][SLUGS['cadi']]}}
    ara = migdia(dt.date.fromisoformat(nou) + dt.timedelta(days=1))
    for l, ample in (('ca', 1280), ('es', 1280), ('en', 1280), ('es', 390)):      # el peu del mapa més llarg; imprès des del mòbil, el gràfic no s'ha pogut mesurar abans
        pg = full(br, B, 'tot', l, ara, {'dades/actual.json': json.dumps(est)}, ample=ample)
        cap(pg, '%s, tot amb l\'est més nou, des de %d px' % (l, ample))
        pg.ctx.close()
    pg = full(br, B, 'tot', 'ca', ara, {'dades/actual.json': json.dumps(est)})
    ok("a l'est" not in pg.p.evaluate("() => document.querySelector('.dates').textContent") and "Les zones de l'est ja tenen una imatge del" in net(pg, 'tot'), 'tot: la capçalera diu la seva imatge, i el peu del mapa, la de l\'est')
    ok(not pg.p.evaluate("() => [...document.querySelectorAll('.estacions :is(th, td):nth-child(2)')].some((c) => c.checkVisibility())"), 'tot: cap columna de zones sense llegenda')
    pg.ctx.close()
    # A l'estiu, l'hivern de l'última imatge ja s'ha acabat
    dies = [d['data'] for d in llegeix('dades/serie.json')['dies']]
    hivern = dades_del(max(d for d in dies if d <= '2026-02-28'))      # fix: la prova no pot dependre de l'època de l'any
    for ara, hi_es in ((dt.date(2026, 3, 2), True), (dt.date(2026, 7, 15), False), (dt.date(2026, 11, 3), False)):
        pg = full(br, B, 'aran', 'ca', migdia(ara), hivern)
        x, t = pg.p.evaluate(xifra, 3), net(pg, 'aran, %s' % ara)
        ok(('fins ara' in x) == hi_es, 'el dia amb més neu, %s: %s' % (ara, 'fins ara' if hi_es else 'només el dia'), x)
        ok(('Aquest hivern' in t and 'Enguany' in t) == hi_es and ('Aquest hivern' in t or 'Enguany' in t) == hi_es, '%s: %s' % (ara, 'aquest hivern, enguany' if hi_es else 'l\'hivern pel seu nom, 2025-26'))
        pg.ctx.close()
    # Un mapa que falla tard, amb les estacions ja posades: el gràfic es torna a mesurar i no deixa un forat
    pg = full(br, B, 'cadi', 'ca', migdia(dt.date(2026, 3, 2)), hivern, falla='mapa_neu_z')
    pg.p.wait_for_timeout(300)
    buit = pg.p.evaluate("() => { const d = document.querySelector('.fz-dues'), b = (k) => d.children[k].lastElementChild.getBoundingClientRect().bottom; return d.children[2].getBoundingClientRect().top - Math.max(b(0), b(1)); }")
    ok(not pg.p.query_selector('.fz-mapa') and buit < 60, 'sense la imatge del mapa, l\'enllaç i cap forat', buit)
    pg.ctx.close()
    # Maig: el % és de l'últim dia que en té (el Cadí, un mes abans de la imatge), i amb poca mitjana (la Pallaresa) no n'hi ha, com al full i a la portada
    d, ara = dades_del('2025-05-16'), migdia(dt.date(2025, 5, 19))
    pg = Pagina(br, B, 'panell.html', ara, dades=d, ample=1280)
    pg.p.wait_for_selector('table.zones tbody tr')
    t = pg.p.evaluate("() => [...document.querySelectorAll('table.zones tbody tr')].map((f) => f.cells[6].textContent.replace(/\\u00a0/g, ' '))")
    pg.ctx.close()
    for i, slug in enumerate(('tot', 'aran', 'ribagorcana', 'pallaresa', 'perafita', 'cadi', 'ter-freser', 'prepirineu')):
        pg = full(br, B, slug, 'ca', ara, d)
        k = next((x for x in pg.p.eval_on_selector_all('.xifra', '(v) => v.map((e) => e.textContent.replace(/\\u00a0/g, " "))') if 'habitual' in x), '')
        pct = re.search(r'(\d+) %', k)
        dia = re.search(r"(\d+) (?:de |d')([a-z]{3})", k)
        ok((t[i].startswith(pct.group(0)) if pct else t[i] == '–') and (not dia or not pct or '%s %s' % dia.groups() in t[i]), '%s, maig: el mateix %% de l\'habitual al panell i al full' % slug, (t[i], k))
        pg.ctx.close()
    ok('abr.' in t[5] and t[3] == '–', 'maig: el Cadí amb la data, la Pallaresa sense %', t)
    # «de l'1 gen.», i la data dins de la seva casella amb quatre xifres de km² a 360 px
    d = dades_del('2026-01-01')
    pg = Pagina(br, B, 'panell.html', migdia(dt.date(2026, 1, 3)), dades=d, ample=1280)
    pg.p.wait_for_selector('table.zones tbody tr')
    t = net(pg, 'panell, 1 de gener')
    ok("de l'1 gen." in t and 'del 1 ' not in t, 'panell: «de l\'1 gen.»', t)
    pg.ctx.close()
    d = dades_del('2026-02-23')
    a = json.loads(d['dades/actual.json'])
    a['est'] = {'data': '2026-02-28', 'zones': {SLUGS['cadi']: a['zones'][SLUGS['cadi']]}}
    d['dades/actual.json'] = json.dumps(a)
    for l in ('ca', 'es', 'en'):
        pg = Pagina(br, B, 'panell.html?idioma=' + l, migdia(dt.date(2026, 3, 1)), dades=d, ample=360)
        pg.p.wait_for_selector('.xifra b small')
        f = pg.p.evaluate("() => { const x = document.querySelector('.xifra'), r = document.createRange(); r.selectNodeContents(x.querySelector('b')); return [x.textContent, x.getBoundingClientRect().right - r.getBoundingClientRect().right]; }")
        ok(f[1] >= 8, l + ', 360 px: la data no surt de la casella', f)
        pg.ctx.close()


def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Silenci, directory=ARREL))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    B = 'http://127.0.0.1:%d/' % srv.server_port
    with sync_playwright() as pw:
        br = pw.chromium.launch(**({'executable_path': CHROMIUM} if os.path.exists(CHROMIUM) else {}))
        # Xifres: la fitxa de zona de la portada, zona per zona
        ini = Pagina(br, B, 'index.html', FA3, dades={'dades/actual.json': json.dumps(ACTUAL)})
        ini.p.wait_for_function("() => window.obreZona && window.racoHabZona && document.querySelector('#ra-km').textContent")
        for slug, z in SLUGS.items():
            h = ini.p.evaluate('(z) => { const h = window.racoHabZona(z); return { r: h.r, poca: h.poca, posicio: h.posicio, km: h.kmMitj }; }', z)
            pg = full(br, B, slug, 'ca', FA3)
            t = net(pg, slug)
            x = [e.replace('\u00a0', ' ') for e in pg.p.eval_on_selector_all('.xifra', '(v) => v.map((e) => e.textContent)')]
            ok('ocre' not in t and 'núvols, sense color' in t and 'en negre' in t, slug + ': el peu del mapa diu què no es veu, sense parlar de l\'ocre')
            km = AVUI['zones'][z]['km2']
            ha = ACTUAL['zones'][z]['neu_est_ha']
            vol = '< 1 km²' if 0 < ha < 100 else '{:,} km²'.format(km).replace(',', '.')
            ok(vol in x[0] and str(AVUI['zones'][z]['pct_nevat']).replace('.', ',') + ' %' in x[0], '%s: %s' % (slug, vol), x[0])
            p = AVUI['zones'][z].get('posicio')
            ok(p == h['posicio'] and (('%da de %d' % (p['lloc'], p['de'])) in x[1] if p else 'a de ' not in x[1]), '%s: posició %s' % (slug, p), x[1])
            if h['r'] is not None and not h['poca']:
                pct = '< 1 %' if h['r'] == 0 and ha else '%d %%' % h['r']
                ok(pct in x[1], '%s: %s de l\'habitual, com la portada' % (slug, pct), x[1])
            else:
                ok(' %' not in x[1], '%s: sense %% de l\'habitual, com la portada' % slug, x[1])
            mesos, barres = recalcul(z)
            llegit = pg.p.evaluate("() => [[...document.querySelectorAll('.fz-mesos.mobil tbody tr')].map((t) => [...t.querySelectorAll('td')].map((c) => c.textContent.replace(/\\u00a0/g, ' '))), [...document.querySelectorAll('.fz-barres b')].map((b) => b.textContent)]")
            ok(llegit[0] == mesos, slug + ': mes a mes, recalculat a part', (llegit[0], mesos))
            ok(llegit[1] == barres, slug + ': el mateix dia de cada hivern, recalculat a part', (llegit[1], barres))
            cec = ACTUAL['zones'][z].get('pct_sense_dades') or 0
            ok(('no es veia el %d %%' % serie_s2.js_round(cec) in t) == (cec > serie_s2.MAX_TAPAT), '%s: si la imatge no ha vist prou la zona (%s %%), el full ho diu' % (slug, cec), t[:300])
            cap(pg, slug)
            pg.ctx.close()
        ini.ctx.close()
        mapa_est(br, B)
        panell(br, B)
        rars(br, B)
        # Casos difícils de maquetació
        dies = [d['data'] for d in llegeix('dades/serie.json')['dies']]
        maig = max(d for d in dies if d[5:7] == '05')
        for l in ('ca', 'es', 'en'):
            for slug in ('tot', 'aran', 'ribagorcana'):
                pg = full(br, B, slug, l, migdia(dt.date.fromisoformat(maig) + dt.timedelta(days=12)), dades_del(maig))
                net(pg, '%s, %s, %s' % (l, slug, maig))
                ok(pg.p.query_selector('.edat'), '%s, %s: avís de dada vella' % (l, slug))
                cap(pg, '%s, %s, %s' % (l, slug, maig))
                if '--captura' in sys.argv:
                    pg.p.screenshot(path='/tmp/maig_%s_%s.png' % (slug, l), full_page=True)
                pg.ctx.close()
            pg = full(br, B, 'ter-freser', l, FA3, dades_del(ACTUAL['data'], SLUGS['ter-freser']))
            t = net(pg, l + ', zona tapada')
            ok('80 %' in t and not pg.p.query_selector('.fz-barres'), l + ', zona tapada: no es compara', t)
            cap(pg, l + ', zona tapada')
            pg.ctx.close()
            for ample in (320, 390, 768):
                pg = full(br, B, 'aran', l, FA3, ample=ample)
                w = pg.p.evaluate('() => document.documentElement.scrollWidth')
                ok(w <= ample, '%s, %d px: sense desplaçament horitzontal' % (l, ample), w)
                if ample == 390:
                    pg.p.click('#comparteix')
                    pg.p.wait_for_selector('.tg-img[src]')
                    mida = pg.p.evaluate("() => { const i = document.querySelector('.tg-img'); return i.decode().then(() => [i.naturalWidth, i.naturalHeight]); }")
                    ok(mida == [1080, 1350], l + ': imatge per compartir', mida)
                pg.ctx.close()
        br.close()
    print('%d de %d proves bé.' % (sum(res), len(res)))
    return 0 if all(res) else 1


if __name__ == '__main__':
    sys.exit(main())
