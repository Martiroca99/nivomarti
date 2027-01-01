#!/usr/bin/env python3
"""Les zones de l'est amb una imatge més nova (actual.est, scripts/est.py), tal com es veuen a les pàgines.

Amb un cas fabricat (el Ter-Freser, 9 dies més nou): el total i les altres zones es queden igual i amb la seva data; la zona porta la
xifra i la data noves a la resposta, la fitxa, el peu del mapa i el full; canviant de pressa no es barregen; sense «est», res de nou.
«Zona per zona»: cada fila, amb la data de la seva imatge, les xifres d'actual.json i el gruix de les estacions (XEMA fabricada).
El giny, el laboratori, el panell general i l'estat de les dades diuen la mateixa xifra i el mateix dia que la portada.

Ús:  python .github/scripts/prova_est_web.py     (cal playwright)
"""
import datetime as dt, functools, http.server, json, os, re, sys, threading
from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from prova_estats import ACTUAL, ARREL, AVUI, CHROMIUM, TER, Pagina, Silenci, llegeix, migdia  # noqa: E402
sys.path.insert(0, os.path.join(ARREL, 'scripts'))
from serie_s2 import MAX_TAPAT, avui_est  # noqa: E402

VELL = dt.date.fromisoformat(ACTUAL['data'])
NOU = VELL + dt.timedelta(days=9)
ALTRA = 'Pallaresa'
# Zones de l'oest que la imatge del total veu almenys a mitges. Les altres només indiquen la visibilitat.
BEN_VISTES = tuple(z for z in ACTUAL['zones'] if z not in ("Tota l'àrea", TER) and ACTUAL['zones'][z]['pct_sense_dades'] <= MAX_TAPAT)
res = []


def ok(be, nom, detall=''):
    res.append(bool(be))
    print(('  bé   ' if be else '  MAL  ') + nom + ('' if be else ' · «%s»' % str(detall)[:400]), flush=True)


def cas():
    a = json.loads(json.dumps(ACTUAL))
    z = json.loads(json.dumps(a['zones'][TER]))
    z.update(neu_est_ha=7700, neu_obs_ha=7650, pct_nevat=17.7, pct_sense_dades=1.0)
    a['parcials'] = sorted(set(a.get('parcials') or []) | {str(NOU)})
    a['est'] = {'data': str(NOU), 'zones': {TER: z}, 'mapa': {'data': str(NOU), 'v': str(NOU) + '-prova', 'limits': a['mapa']['limits'], 'capes': a['mapa']['capes']}}
    return a


# Estacions fabricades: codi, nom, altitud, lat, lon, gruix (cm) i hores que fa de l'última lectura
XEMA = [('E1', 'Espot', 2519, 42.5341, 1.0547, 30, 0), ('E2', 'Salòria', 2451, 42.5175, 1.3637, 10, 0), ('E3', 'Núria', 1971, 42.3975, 2.1531, 12, 0),
        ('E4', 'Massa baixa', 900, 42.3975, 2.1531, 80, 0), ('E5', 'Aturada', 2100, 42.3980, 2.1540, 60, 20), ('E6', 'Molló', 1405, 42.3772, 2.4145, 12, 0)]


def xema(ara):
    """Una lectura cada dues hores des d'abans de la imatge del total, amb el gruix sempre igual."""
    r, t0 = [], dt.datetime.combine(VELL, dt.time(6))
    fi = ara.astimezone(dt.timezone.utc).replace(tzinfo=None) if ara.tzinfo else ara
    for codi, _, _, _, _, cm, fa in XEMA:
        t = t0
        while t <= fi - dt.timedelta(hours=fa):
            r.append({'codi_estacio': codi, 'codi_variable': '38', 'valor_lectura': str(cm), 'data_lectura': t.strftime('%Y-%m-%dT%H:%M:%S.000'), 'codi_estat': 'V'})
            t += dt.timedelta(hours=2)
    est = [{'codi_estacio': c, 'nom_estacio': '%s (%d m)' % (n, h), 'altitud': str(h), 'latitud': str(la), 'longitud': str(lo)} for c, n, h, la, lo, _, _ in XEMA]
    return {'nzvn-apee': json.dumps(r), 'yqwd-vj5e': json.dumps(est)}


FILES = '''() => Object.fromEntries([...document.querySelectorAll('#zones-avui tbody tr')].map((f) => [f.querySelector('.za-zona').dataset.z,
  { dia: f.cells[1].textContent, km: f.cells[2].textContent, pct: f.cells[4].textContent, gruix: f.cells[5] ? f.cells[5].textContent : null, ara: f.getAttribute('aria-current') }]))'''


def zones(br, B, l, ara, a):
    """La taula «Zona per zona» i la rajola «Gruix ara», amb la XEMA fabricada i sense XEMA."""
    ruta, net = ('' if l == 'ca' else l + '/') + 'index.html', lambda s: ' '.join((s or '').split())
    dec = lambda x: ('%g' % x).replace('.', '.' if l == 'en' else ',')
    pg = Pagina(br, B, ruta, ara, dades={'dades/actual.json': json.dumps(a), **xema(ara)}, ample=1280)
    errors = []
    pg.p.on('pageerror', lambda e: errors.append(str(e)))
    pg.p.wait_for_function("() => { const g = document.querySelector('#rd-gruix'); return g && !g.hidden && /cm/.test(document.querySelector('#zones-avui tbody').textContent); }", timeout=20000)
    pg.p.wait_for_timeout(1500)       # la xifra de la rajola puja comptant
    f = pg.p.evaluate(FILES)
    ok(len(f) == 7, l + ': una fila per zona', list(f))
    mal = []
    for z, x in f.items():
        v, dia = (a['est']['zones'][z], NOU) if z in a['est']['zones'] else (a['zones'][z], VELL)
        km = '< 1' if 0 < v['neu_est_ha'] < 100 else str(int(v['neu_est_ha'] / 100 + .5))
        if v['pct_sense_dades'] > MAX_TAPAT:
            # La visibilitat, sense confondre-la amb el percentatge de terreny nevat.
            visible = 100 - v['pct_sense_dades']
            if visible <= 0:
                estat = {'ca': 'No es veu', 'es': 'No se ve', 'en': 'Not visible'}[l]
            else:
                xifra = '< 1' if visible < 1 else '< 50' if visible >= 49.5 else str(int(visible + .5))
                estat = xifra + ' % visible'
            be = net(x['km']) == '–' and net(x['pct']) == estat
        else:
            be = net(x['km']) == km + ' km²' and (v['neu_est_ha'] < 100 or net(x['pct']) == dec(v['pct_nevat']) + ' %')
        if not net(x['dia']).startswith('%d ' % dia.day) or not be:
            mal.append((z, x))
    ok(not mal, l + ': cada zona, amb la xifra i el dia de la seva imatge', mal)
    ok(net(f[ALTRA]['gruix']).startswith('10–30 cm') and net(f[TER]['gruix']).startswith('12 cm') and all('cm' not in x['gruix'] for z, x in f.items() if z not in (ALTRA, TER)),
       l + ': gruix per zona, sense les estacions baixes ni les aturades', {z: x['gruix'] for z, x in f.items()})
    ok('Molló' in text(pg, '.za-nota') and 'Aturada' not in text(pg, '.za-nota'), l + ': es diu quina estació és fora de les zones', text(pg, '.za-nota'))
    ok(net(text(pg, '#rd-gruix .rd-v')) == '12 cm' and '4' in text(pg, '#rd-gruix .rd-s') and '10' in text(pg, '#rd-gruix .rd-s') and '30' in text(pg, '#rd-gruix .rd-s'), l + ': «Gruix ara», la mediana i de quant a quant va', text(pg, '#rd-gruix'))
    ok(all(re.search(x, text(pg, '#rd-gruix .rd-s')) for x in (r'\b1[.,]405\b', r'\b2[.,]519\b')), l + ': «Gruix ara» diu de quines altituds surt', text(pg, '#rd-gruix'))
    ok(pg.p.evaluate("document.querySelector('#zones-avui details').open"), l + ': a l\'ordinador, la taula surt oberta')
    ok(text(pg, '#rd-quan').startswith('%d ' % ara.day), l + ': el quadre d\'avui porta la data d\'avui', text(pg, '#rd-quan'))
    pg.p.click('#zones-avui .za-zona[data-z="%s"]' % TER)
    pg.p.wait_for_timeout(1500)
    f = pg.p.evaluate(FILES)
    ok(pg.p.evaluate("document.getElementById('sel-zona').value") == TER and text(pg, '#ra-km') == '77' and [z for z, x in f.items() if x['ara']] == [TER] and len(f) == 8,
       l + ': tocar una zona la tria a tota la pàgina', (text(pg, '#ra-km'), list(f)))
    ok('Núria' in text(pg, '#rd-gruix .rd-s') and net(text(pg, '#rd-gruix .rd-v')) == '12 cm', l + ': «Gruix ara» de la zona, amb el nom de l\'estació', text(pg, '#rd-gruix'))
    # La pestanya ha dormit més de 12 h i la XEMA ara falla. Cal retirar també el gruix
    # de la taula i de la frase que es llegeix en veu alta, encara que no hi hagi resposta nova.
    pg.dades = {'dades/actual.json': json.dumps(a)}
    pg.falla = 'nzvn-apee|yqwd-vj5e'
    pg.p.clock.set_system_time(ara + dt.timedelta(hours=14))
    pg.p.evaluate("window.dispatchEvent(new PageTransitionEvent('pageshow', {persisted:true}))")
    antic = {'ca': 'Sense lectures recents', 'es': 'Sin lecturas recientes', 'en': 'No recent readings'}[l]
    f = pg.p.evaluate(FILES)
    ok(text(pg, '#rd-gruix .rd-s') == antic and pg.p.get_attribute('#rd-gruix', 'data-veu') == antic
       and len(f) == 8 and all(x['gruix'] is None for x in f.values()),
       l + ': en reprendre la pestanya no es presenten els gruixos antics com a actuals', (text(pg, '#rd-gruix'), f))
    ok(not errors, l + ': zona per zona, sense errors de JavaScript', errors)
    pg.ctx.close()


def zones_casos(br, B, ara, a):
    # Sense XEMA, la visibilitat continua disponible encara que falti el gruix.
    b = json.loads(json.dumps(a))
    b['zones'][ALTRA]['pct_sense_dades'] = 80
    b['zones']['Prepirineu']['pct_sense_dades'] = 100
    b['zones']['Perafita - Puigpedrós']['pct_sense_dades'] = 99.8
    b['zones']['Ribagorçana - Vall Fosca']['pct_sense_dades'] = 50.1
    pg = Pagina(br, B, 'index.html', ara, dades={'dades/actual.json': json.dumps(b)}, falla='nzvn-apee')
    pg.p.wait_for_function("() => document.querySelectorAll('#zones-avui tbody tr').length === 7", timeout=20000)
    pg.p.clock.run_for(12000)
    pg.p.wait_for_timeout(1500)
    pg.p.clock.run_for(12000)
    pg.p.wait_for_timeout(1000)
    ok(not pg.p.evaluate("document.querySelector('#zones-avui details').open"), 'al mòbil, la taula surt plegada')
    pg.p.click('#zones-avui summary')
    pg.p.evaluate("document.getElementById('sel-zona').dispatchEvent(new Event('change', { bubbles: true }))")
    pg.p.wait_for_timeout(400)
    ok(pg.p.evaluate("document.querySelector('#zones-avui details').open"), 'oberta a mà, es queda oberta en repintar')
    f = pg.p.evaluate(FILES)
    ok(all(x['gruix'] is None for x in f.values()) and 'no responen ara' in text(pg, '#rd-gruix').replace('\u00a0', ' '),
       'sense XEMA: la rajola diu que les estacions no responen, cap gruix a la taula i la resta surt igual', (text(pg, '#rd-gruix'), f))
    for z, esperat in ((ALTRA, '20 % visible'), ('Prepirineu', 'No es veu'),
                       ('Perafita - Puigpedrós', '< 1 % visible'), ('Ribagorçana - Vall Fosca', '< 50 % visible')):
        ok(' '.join(f[z]['pct'].split()) == esperat and f[z]['km'] == '–',
           z + ' mostra «' + esperat + '» sense donar una superfície nevada', f[z])
    pg.ctx.close()


BARRA = '''() => { const t = (s) => { const e = document.querySelector(s); return e && e.offsetParent ? e.textContent.replace(/[\\s\\u00a0]+/g, ' ').trim() : ''; },
  p = (x) => { const m = /(\\d+)[ \\u00a0]%/.exec(x); return m ? Number(m[1]) : null; };
  return { surt: !!t('.avanc-emb'), frase: p(document.getElementById('avanc-s').textContent), dalt: p(t('#ra-hab')),
    fons: [...document.querySelectorAll('#mapa-neu path.zona-contorn')].filter((e) => Number(e.getAttribute('fill-opacity')) > 0).length }; }'''


def solana(br, B, ara, a):
    """La línia de solana i obaga només surt si és de la mateixa imatge que les cotes de sobre."""
    a = json.loads(json.dumps(a))
    a['est']['zones'][TER].update(cota=2150, cota_text='2150 m', r2=0.99)
    ind = llegeix('dades/clima/indicadors.json')
    for dia, surt in ((VELL, False), (NOU, True)):
        ind['solana'][TER] = {'n': 100, 'mediana': 210, 'ultima': {'data': str(dia), 'valor': 280}}
        pg = Pagina(br, B, 'index.html?zona=' + TER, ara, dades={'dades/actual.json': json.dumps(a), 'dades/clima/indicadors.json': json.dumps(ind)})
        pg.p.wait_for_function("() => window.racoHabZona && document.querySelector('#ra-km').textContent")
        pg.p.evaluate("(z) => { const s = document.getElementById('sel-zona'); s.value = z; s.dispatchEvent(new Event('change', { bubbles: true })); document.getElementById('e-orient').scrollIntoView(); }", TER)
        pg.p.wait_for_function("() => document.querySelector('#ra-km').textContent.trim() === '77'")      # ja és la zona: en un servidor lent encara hi ha el total
        pg.p.wait_for_timeout(1500)
        t = pg.p.evaluate("() => { const e = document.getElementById('e-solana'); return e.hidden ? '' : e.textContent; }")
        ok(('280' in t) == surt and bool(t) == surt, 'solana i obaga d\'una imatge ' + ('de la mateixa data: surt' if surt else 'més antiga: no surt'), t)
        pg.ctx.close()


def barra(pg, nom):
    """La barra «Comparat amb l'habitual» diu el % de dalt o no surt. Cap zona amb color de fons."""
    b = pg.p.evaluate(BARRA)
    ok(b['frase'] == b['dalt'] if b['surt'] else b['dalt'] is None, nom + ': la barra de l\'habitual, amb la mateixa xifra que a dalt', b)
    ok(b['fons'] == 0, nom + ': la zona triada no tenyeix la neu del mapa', b)
    return b


MESOS = (None, 'gen|ene|jan', 'feb', 'mar', 'abr|apr', 'mai|may', 'jun', 'jul', 'ag|aug', 'set|sep', 'oct', 'nov', 'des|dic|dec')


def dies_a(t):
    """Quins dels dos dies (VELL, NOU) diu un text: «15 des.», «15 de desembre», «15 Dec». Amb el mes: «unes 6-8 vegades» no és el 8 de gener."""
    return [d for d in (VELL, NOU) if re.search(r"(?<![\d.,])%d (de |d['’])?(%s)" % (d.day, MESOS[d.month]), t, re.I)]


def altres_pagines(br, B, ara, a):
    """La mateixa zona, fora de la portada: el giny, el laboratori, el panell general i «Estat de les dades»."""
    c = json.loads(a)
    av = dict(AVUI)
    av.pop('est', None)
    av['est'] = avui_est(c, llegeix('dades/serie.json')['dies'])
    ll = llegeix('dades/llocs.json')
    ll.pop('est', None)
    ll.update(data=str(VELL), est={'data': str(NOU), 'cims': {}, 'estacions': {}, 'refugis': {}, 'rutes': {}})
    dd = {'dades/actual.json': a, 'dades/avui.json': json.dumps(av), 'dades/llocs.json': json.dumps(ll)}
    km = AVUI['zones'][ALTRA]['km2']
    for l in ('ca', 'es', 'en'):
        pre, errors = '' if l == 'ca' else l + '/', []

        def obre(url):
            pg = Pagina(br, B, url, ara, dades=dd)
            pg.p.on('pageerror', lambda e: errors.append(str(e)))
            return pg
        # El total, amb la seva data i la nota de l'est; una zona, només amb la seva
        for zona, xifra, dies in (('ter', 77, [NOU]), ('pallaresa', km, [VELL]), ('tot', AVUI['zones']["Tota l'àrea"]['km2'], [VELL, NOU])):
            pg = obre('widget.html?zona=%s&idioma=%s' % (zona, l))
            pg.p.wait_for_function("() => /km²/.test(document.getElementById('w').textContent)")
            t = text(pg, '#w')
            ok(re.search(r'(?<!\d)%d km²' % xifra, re.sub(r'(?<=\d)[.,](?=\d{3})', '', t)) and dies_a(t) == dies, l + ': el giny de «%s», la xifra i la data de la portada' % zona, t)
            pg.ctx.close()
        # Contra una zona que en aquella imatge no es veia (si n'hi ha cap) i contra una que sí: dies diferents, o la mateixa imatge i ben vistes
        for z in dict.fromkeys((ALTRA,) + BEN_VISTES[:1]):
            pg = obre(pre + 'laboratori.html#m=z&za=6&zb=%d' % list(ACTUAL['zones']).index(z))
            pg.p.wait_for_function("() => document.querySelectorAll('#z-fitxes .lab-zona').length === 2 && document.getElementById('z-veredicte').textContent.trim()")
            f = pg.p.evaluate("() => Array.from(document.querySelectorAll('#z-fitxes .lab-zona')).map((e) => e.textContent.replace(/\\s+/g, ' '))")
            ok(re.search(r'77 km²', f[0]) and dies_a(f[0]) == [NOU] and re.search(r'(?<!\d)%d km²' % AVUI['zones'][z]['km2'], f[1]) and dies_a(f[1]) == [VELL], l + ': el laboratori, cada zona amb la seva xifra i la seva data (%s)' % z, f)
            t, compara = text(pg, '#z-veredicte'), z in BEN_VISTES and ACTUAL['zones'][TER]['pct_sense_dades'] <= MAX_TAPAT
            ok(dies_a(t) == [VELL] and re.search(r'\d [%] ', t) and not re.search(r'\b17[.,]7', t) if compara else '%' not in t and {'ca': 'no les comparem', 'es': 'no las comparamos', 'en': 'compare'}[l] in t,
               l + ': el laboratori només compara dues zones amb la mateixa imatge (%s)' % z, t)
            pg.ctx.close()
        pg = obre('panell.html?idioma=' + l)
        pg.p.wait_for_selector('.nou-est')
        files = pg.p.evaluate("() => Array.from(document.querySelectorAll('table.zones tbody tr')).map((r) => [r.cells[0].textContent.replace(/\\s/g, ' '), r.cells[1].textContent])")
        files = {n: (dies_a(n), x) for n, x in files}
        nova = [n for n, v in files.items() if v[0] == [NOU]]
        ok(len(files) == 8 and len(nova) == 1 and 'Ter' in nova[0] and files[nova[0]][1] == '77' and all(v[0] == [VELL] for n, v in files.items() if n != nova[0]),
           l + ': al panell, cada fila porta la seva imatge més recent i el seu dia', files)
        ok('{' not in text(pg, '.full') and dies_a(text(pg, '.dates b')) == [VELL, NOU], l + ': la capçalera del panell diu les dues dates', text(pg, '.dates'))
        pg.ctx.close()
        pg = obre('panell.html?zona=tot&idioma=' + l)
        pg.p.wait_for_selector('.full.fz')
        # El full és tot de la imatge que veu el Pirineu sencer; la més nova de l'est es diu al peu del mapa
        t = text(pg, '.dates b') + ' ' + ' '.join(pg.p.eval_on_selector_all('.fz-dues .peu', "e => e.map((x) => x.textContent.replace(/\\s/g, ' '))")[:1])
        ok(dies_a(text(pg, '.dates b')) == [VELL] and dies_a(t) == [VELL, NOU] and {'ca': 'de tot el Pirineu', 'es': 'de todo el Pirineo', 'en': 'of the whole'}[l] in (text(pg, '.edat') or {'ca': 'de tot el Pirineu', 'es': 'de todo el Pirineo', 'en': 'of the whole'}[l]),
           l + ': el full de tot el Pirineu diu que l\'est té una imatge més nova', (t, text(pg, '.edat')))
        pg.ctx.close()
        pg = obre(pre + 'com-funciona.html#estat-dades')
        # La tercera cel·la porta «…» fins que arriba la dada (el nom de la fila ja té una xifra: «Sentinel-2»)
        pg.p.wait_for_function("() => ['neu', 'llocs'].every((k) => { const c = document.querySelectorAll('[data-font=\"' + k + '\"] td')[2]; return c && /\\d/.test(c.textContent); })", timeout=60000)
        for k in ('neu', 'llocs'):
            ok(dies_a(text(pg, '[data-font="%s"]' % k))[:2] == [VELL, NOU], l + ': l\'estat de les dades (%s) diu les dues imatges' % k, text(pg, '[data-font="%s"]' % k))
        pg.ctx.close()
        ok(not errors, l + ': giny, laboratori, panell i estat sense errors de JavaScript', errors)
    # Sense imatge parcial, cap d'aquestes pàgines en parla
    dd = {'dades/actual.json': json.dumps(ACTUAL), 'dades/avui.json': json.dumps({k: v for k, v in AVUI.items() if k != 'est'})}
    pg = Pagina(br, B, 'widget.html?zona=ter&idioma=ca', ara, dades=dd)
    pg.p.wait_for_function("() => /km²/.test(document.getElementById('w').textContent)")
    ok(dies_a(text(pg, '#w')) == [VELL], 'sense imatge parcial, el giny de la zona és el de sempre', text(pg, '#w'))
    pg.ctx.close()
    pg = Pagina(br, B, 'panell.html', ara, dades=dd)
    pg.p.wait_for_selector('table.zones')
    ok('última imatge' not in text(pg, '.nou-est') and "a l'est" not in text(pg, '.full'), 'sense imatge parcial, el panell no parla de cap altra imatge', text(pg, '.nou-est'))
    pg.ctx.close()


def text(pg, sel):
    return ' '.join((pg.p.evaluate('(s) => { const e = document.querySelector(s); return e && !e.hidden ? e.textContent : ""; }', sel) or '').split())


def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Silenci, directory=ARREL))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    B = 'http://127.0.0.1:%d/' % srv.server_port
    ara, a = migdia(NOU + dt.timedelta(days=2)), json.dumps(cas())
    km_tot = '{:,}'.format(AVUI['zones']["Tota l'àrea"]['km2'])
    with sync_playwright() as pw:
        br = pw.chromium.launch(**({'executable_path': CHROMIUM} if os.path.exists(CHROMIUM) else {}))
        for l in ('ca', 'es', 'en'):
            pre = '' if l == 'ca' else l + '/'
            pg = Pagina(br, B, pre + 'index.html', ara, dades={'dades/actual.json': a})
            errors = []
            pg.p.on('pageerror', lambda e: errors.append(str(e)))
            pg.p.wait_for_function("() => window.racoHabZona && document.querySelector('#ra-km').textContent && document.querySelector('#mapa-data [translate=no]')")

            def tria(zona):
                pg.p.evaluate("(z) => { const s = document.getElementById('sel-zona'); s.value = z; s.dispatchEvent(new Event('change', { bubbles: true })); }", zona)
            tot = "Tota l'àrea"
            sep = km_tot if l == 'en' else km_tot.replace(',', '.')
            t = text(pg, '#resposta-curta')
            ok(sep in text(pg, '#ra-km') and '77' in t and str(NOU.day) in t, l + ': el total no canvia i la frase diu què té l\'est i de quin dia', (text(pg, '#ra-km'), t))
            ok(dies_a(text(pg, '#mapa-data')) == [VELL, NOU], l + ': el peu del mapa diu les dues dates', text(pg, '#mapa-data'))
            # El titular parla del que el mapa mostra a l'est; el judici del total, que és del dia vell, no hi surt
            tit = text(pg, '#resposta-curta .rc-v')
            ok(tit == {'ca': "L'est del Pirineu va guanyar neu", 'es': 'El este del Pirineo ganó nieve', 'en': 'The eastern Pyrenees gained snow'}[l], l + ': el titular parla de l\'est', tit)
            ok(str(VELL.day) in t and re.search(r'\b%d (dies|días|days)' % (NOU + dt.timedelta(days=2) - VELL).days, t), l + ': la frase diu de quin dia és la resta i quants dies fa', t)
            ok(text(pg, '[data-avis-dada]') == '', l + ': sense franja groga: la frase ja diu l\'antiguitat', text(pg, '[data-avis-dada]'))
            pg.p.wait_for_function("() => document.querySelector('#avanc-clima.amb-barra')")      # la barra arriba amb la comparació de temporades, després de les xifres
            b0 = barra(pg, l + ' (tot)')
            for z in (TER, ALTRA, tot, TER, ALTRA, TER):          # de pressa, sense esperar
                tria(z)
            pg.p.wait_for_timeout(1200)
            ok(text(pg, '#ra-km') == '77' and str(NOU.day) in text(pg, '#mapa-data') and str(NOU.day) in text(pg, '#e-data'), l + ': la zona porta la xifra i la data noves',
               [text(pg, s) for s in ('#ra-km', '#mapa-data', '#e-data')])
            ok(text(pg, '[data-avis-dada]') == '', l + ': cap avís de dada vella amb la zona nova', text(pg, '[data-avis-dada]'))
            barra(pg, l + ' (' + TER + ')')
            pg.p.evaluate('(z) => window.obreZona(z)', TER)
            f = text(pg, '#fitxa-zona')
            ok('77 km²' in f and str(NOU.day) in text(pg, '#fz-data') and '· %d ' % VELL.day not in f, l + ': la fitxa de la zona, una sola data', f[:300])
            tria(ALTRA)
            pg.p.wait_for_timeout(1200)
            v = str(AVUI['zones'][ALTRA]['km2'])
            ok(v in text(pg, '#ra-km') and dies_a(text(pg, '#mapa-data')) == [VELL] and ALTRA in text(pg, '#mapa-data'), l + ': una altra zona es queda amb la imatge sencera', (text(pg, '#ra-km'), text(pg, '#mapa-data')))
            barra(pg, l + ' (' + ALTRA + ')')
            tit = text(pg, '#resposta-curta .rc-v')
            ok(not re.search(r': [A-ZÀ-Ú]', tit), l + ': després dels dos punts del titular, minúscula', tit)
            tria(tot)
            pg.p.wait_for_timeout(1200)
            b = barra(pg, l + ' (tornar a tot)')
            ok(b == b0, l + ': en tornar a tota l\'àrea, la barra torna a la seva xifra', (b0, b))
            ok(not errors, l + ': sense errors de JavaScript', errors)
            pg.ctx.close()
            zones(br, B, l, ara, cas())
            pg = Pagina(br, B, 'panell.html?zona=ter-freser&idioma=' + l, ara, dades={'dades/actual.json': a})
            pg.p.wait_for_selector('.full.fz')
            t = text(pg, '.full')
            ok('77 km²' in t and str(NOU.day) in text(pg, '.dates') and 'undefined' not in t and 'NaN' not in t, l + ': el full de la zona diu el mateix', t[:300])
            pg.ctx.close()
        zones_casos(br, B, ara, cas())
        solana(br, B, ara, cas())
        # Hidrologia: la zona porta la xifra i la data de la seva imatge i l'avís de dada vella la segueix
        for l in ('ca', 'es', 'en'):
            pg = Pagina(br, B, ('' if l == 'ca' else l + '/') + 'hidrologia.html', ara, dades={'dades/actual.json': a})
            errors = []
            pg.p.on('pageerror', lambda e: errors.append(str(e)))
            pg.p.wait_for_function("() => /\\d/.test((document.getElementById('k-anom') || {}).textContent || '')")
            for z in (TER, ALTRA, TER, ALTRA, TER):
                pg.p.evaluate("(z) => { const s = document.getElementById('h-zona'); s.value = z; s.dispatchEvent(new Event('change', { bubbles: true })); }", z)
            pg.p.wait_for_timeout(1200)
            ok('77' in text(pg, '#k-anom') and str(NOU.day) in text(pg, '#k-anom-d') and text(pg, '[data-avis-dada]') == '',
               l + ': Hidrologia diu la xifra i la data noves de la zona', [text(pg, s) for s in ('#k-anom', '#k-anom-d', '[data-avis-dada]')])
            pg.p.evaluate("(z) => { const s = document.getElementById('h-zona'); s.value = z; s.dispatchEvent(new Event('change', { bubbles: true })); }", ALTRA)
            pg.p.wait_for_timeout(1200)
            # Els km² van a dalt si la zona té posició entre temporades; si no (massa tapada pels núvols), al detall
            ok(re.search(r'(?<!\d)%d km²' % AVUI['zones'][ALTRA]['km2'], text(pg, '#k-anom') + ' · ' + text(pg, '#k-anom-d')) and str(VELL.day) in text(pg, '#k-anom-d') and str(VELL.day) in text(pg, '[data-avis-dada]'),
               l + ': Hidrologia, una altra zona es queda amb la imatge sencera i el seu avís', [text(pg, s) for s in ('#k-anom', '#k-anom-d', '[data-avis-dada]')])
            ok(not errors, l + ': Hidrologia sense errors de JavaScript', errors)
            pg.ctx.close()
        # «A la muntanya»: cada lloc amb la imatge de la seva zona i la seva data (window.llocsVista, comu.js)
        ll = llegeix('dades/llocs.json')
        ll.pop('est', None)
        ll['data'] = str(VELL)
        ll['est'] = {'data': str(NOU), 'cims': {'puigmal': {'pct': 77, 'data': str(NOU)}}, 'estacions': {}, 'refugis': {}, 'rutes': {}}
        dd = {'dades/actual.json': a, 'dades/llocs.json': json.dumps(ll)}
        for l in ('ca', 'es', 'en'):
            pg = Pagina(br, B, ('' if l == 'ca' else l + '/') + 'muntanya.html', ara, dades=dd)
            errors = []
            pg.p.on('pageerror', lambda e: errors.append(str(e)))
            pg.p.wait_for_function("() => /\\d/.test((document.getElementById('m-data-sat') || {}).textContent || '')")
            t = text(pg, '#m-data-sat')
            ok(str(VELL.day) in t and str(NOU.day) in t, l + ': «A la muntanya» diu les dues dates', t)
            v = pg.p.evaluate('() => fetch("dades/llocs.json").then((r) => r.json()).then((d) => { const n = window.llocsVista(d); return [n.cims.puigmal.pct, n.cims.puigmal.data, n.cims["pica-estats"].pct === d.cims["pica-estats"].pct, n.cims["pica-estats"].data || null, d.cims.puigmal.pct === 77]; })')
            ok(v[:2] == [77, str(NOU)] and v[2] and v[3] is None, l + ': els llocs de l\'est porten la xifra i la data noves; els altres, no', v)
            for lloc, dia, no in (('puigmal', NOU, VELL), ('pica-estats', VELL, NOU), ('puigmal', NOU, VELL)):       # d'un a l'altre: no es barregen
                pg.p.evaluate('(h) => { location.hash = h; }', lloc)
                pg.p.wait_for_function("(n) => document.getElementById('f-nom').textContent.includes(n) && /\\d/.test(document.getElementById('f-data-mapa').textContent)", arg='Puigmal' if lloc == 'puigmal' else 'Pica')
                pg.p.wait_for_timeout(1500)
                t = text(pg, '#f-data-mapa')
                ok(re.search(r'\b%d\b' % dia.day, t) and not re.search(r'\b%d\b' % no.day, t), l + ': la fitxa de ' + lloc + ', amb la data de la seva imatge', t)
            ok(not errors, l + ': «A la muntanya» sense errors de JavaScript', errors)
            pg.ctx.close()
        altres_pagines(br, B, ara, a)
        pg = Pagina(br, B, 'index.html', ara, dades={'dades/actual.json': json.dumps(ACTUAL)})
        pg.p.wait_for_function("() => window.racoHabZona && document.querySelector('#ra-km').textContent")
        pg.p.wait_for_timeout(800)
        ok(dies_a(text(pg, '#mapa-data')) == [VELL] and "L'est" not in text(pg, '#resposta-curta'), 'sense imatge parcial nova, la portada és la de sempre')
        pg.ctx.close()
        # El titular de l'est quan hi ha menys neu, quan és gairebé la mateixa, quan el núvol no deixa saber-ho i quan la imatge nova també és vella
        for nom, z0, z1, dies, vol, avis in (
                ('menys neu', {'neu_est_ha': 9000, 'neu_obs_ha': 9000}, {'neu_est_ha': 5000, 'neu_obs_ha': 5000}, 2, "L'est del Pirineu va perdre neu", False),
                ('la mateixa neu', {'neu_est_ha': 9000, 'neu_obs_ha': 9000}, {'neu_est_ha': 9300, 'neu_obs_ha': 9300}, 2, "93 km² de neu a l'est del Pirineu", False),
                ('massa part estimada', {'neu_est_ha': 5000, 'neu_obs_ha': 5000}, {'neu_est_ha': 9000, 'neu_obs_ha': 4000}, 2, "90 km² de neu a l'est del Pirineu", False),
                ('imatge nova de fa 12 dies', {}, {}, 12, "L'est del Pirineu va guanyar neu", True)):
            x = cas()
            x['zones'][TER].update(z0)
            x['est']['zones'][TER].update(z1)
            pg = Pagina(br, B, 'index.html', migdia(NOU + dt.timedelta(days=dies)), dades={'dades/actual.json': json.dumps(x)})
            pg.p.wait_for_function("() => window.racoHabZona && document.querySelector('#resposta-curta .rc-v')")
            pg.p.wait_for_timeout(500)
            tit, av = text(pg, '#resposta-curta .rc-v').replace('\u00a0', ' '), text(pg, '[data-avis-dada]')
            ok(tit == vol and bool(av) == avis and (not avis or dies_a(av) == [NOU]), 'el titular amb ' + nom, (tit, av))
            pg.ctx.close()
        br.close()
    print('%d de %d proves bé.' % (sum(res), len(res)))
    return 0 if all(res) else 1


if __name__ == '__main__':
    sys.exit(main())
