#!/usr/bin/env python3
"""Les zones de l'est amb una imatge més nova (actual.est, scripts/est.py), tal com es veuen a les pàgines.

Amb un cas fabricat (el Ter-Freser, 9 dies més nou): el total i les altres zones es queden igual i amb la seva data; la zona porta la
xifra i la data noves a la resposta, la fitxa, el peu del mapa i el full; canviant de pressa no es barregen; sense «est», res de nou.
El giny, el laboratori, el panell general i l'estat de les dades diuen la mateixa xifra i el mateix dia que la portada.

Ús:  python .github/scripts/prova_est_web.py     (cal playwright)
"""
import datetime as dt, functools, http.server, json, os, re, sys, threading
from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from prova_estats import ACTUAL, ARREL, AVUI, CHROMIUM, TER, Pagina, Silenci, llegeix, migdia  # noqa: E402
sys.path.insert(0, os.path.join(ARREL, 'scripts'))
from serie_s2 import avui_est  # noqa: E402

VELL = dt.date.fromisoformat(ACTUAL['data'])
NOU = VELL + dt.timedelta(days=9)
ALTRA = 'Pallaresa'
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


def dies_a(t):
    """Quins dels dos dies (VELL, NOU) diu un text: «15 des.», «15 de desembre», «15 Dec»."""
    return [d for d in (VELL, NOU) if re.search(r'(?<![\d.,])%d (de )?[a-zç]{3}' % d.day, t, re.I)]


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
        for zona, xifra, dia in (('ter', 77, NOU), ('pallaresa', km, VELL), ('tot', AVUI['zones']["Tota l'àrea"]['km2'], VELL)):
            pg = obre('widget.html?zona=%s&idioma=%s' % (zona, l))
            pg.p.wait_for_function("() => /km²/.test(document.getElementById('w').textContent)")
            t = text(pg, '#w')
            ok(re.search(r'(?<!\d)%d km²' % xifra, re.sub(r'(?<=\d)[.,](?=\d{3})', '', t)) and dies_a(t) == [dia], l + ': el giny de «%s», la xifra i la data de la portada' % zona, t)
            pg.ctx.close()
        pg = obre(pre + 'laboratori.html#m=z&za=6&zb=3')
        pg.p.wait_for_function("() => document.querySelectorAll('#z-fitxes .lab-zona').length === 2 && /%/.test(document.getElementById('z-veredicte').textContent)")
        f = pg.p.evaluate("() => Array.from(document.querySelectorAll('#z-fitxes .lab-zona')).map((e) => e.textContent.replace(/\\s+/g, ' '))")
        ok(re.search(r'77 km²', f[0]) and dies_a(f[0]) == [NOU] and re.search(r'(?<!\d)%d km²' % km, f[1]) and dies_a(f[1]) == [VELL], l + ': el laboratori, cada zona amb la seva xifra i la seva data', f)
        t = text(pg, '#z-veredicte')
        ok(dies_a(t) == [VELL] and re.search(r'\d [%] ', t) and not re.search(r'\b17[.,]7', t), l + ': el laboratori només compara dues zones amb la mateixa imatge', t)
        pg.ctx.close()
        pg = obre('panell.html?idioma=' + l)
        pg.p.wait_for_selector('.nou-est')
        t, z = text(pg, '.nou-est'), text(pg, 'table.zones')
        ok('77 km²' in t and dies_a(t) == [NOU] and dies_a(z) == [VELL], l + ': el panell diu quines zones tenen una imatge més nova', (t, z[:200]))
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
    ok(text(pg, '.nou-est') == '', 'sense imatge parcial, el panell és el de sempre', text(pg, '.nou-est'))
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
            sep = km_tot if l == 'en' else km_tot.replace(',', '.') if len(km_tot) > 5 else km_tot.replace(',', '')
            t = text(pg, '#resposta-curta')
            ok(sep in text(pg, '#ra-km') and '77' in t and str(NOU.day) in t, l + ': el total no canvia i la frase diu què té l\'est i de quin dia', (text(pg, '#ra-km'), t))
            ok(dies_a(text(pg, '#mapa-data')) == [VELL, NOU], l + ': el peu del mapa diu les dues dates', text(pg, '#mapa-data'))
            # El titular parla del que el mapa mostra a l'est; el judici del total, que és del dia vell, no hi surt
            tit = text(pg, '#resposta-curta .rc-v')
            ok(tit == {'ca': "L'est del Pirineu guanya neu", 'es': 'El este del Pirineo gana nieve', 'en': 'Eastern Pyrenees gain snow'}[l], l + ': el titular parla de l\'est', tit)
            ok(str(VELL.day) in t and re.search(r'\b%d (dies|días|days)' % (NOU + dt.timedelta(days=2) - VELL).days, t), l + ': la frase diu de quin dia és la resta i quants dies fa', t)
            ok(text(pg, '[data-avis-dada]') == '', l + ': sense franja groga: la frase ja diu l\'antiguitat', text(pg, '[data-avis-dada]'))
            for z in (TER, ALTRA, tot, TER, ALTRA, TER):          # de pressa, sense esperar
                tria(z)
            pg.p.wait_for_timeout(1200)
            ok(text(pg, '#ra-km') == '77' and str(NOU.day) in text(pg, '#mapa-data') and str(NOU.day) in text(pg, '#e-data'), l + ': la zona porta la xifra i la data noves',
               [text(pg, s) for s in ('#ra-km', '#mapa-data', '#e-data')])
            ok(text(pg, '[data-avis-dada]') == '', l + ': cap avís de dada vella amb la zona nova', text(pg, '[data-avis-dada]'))
            pg.p.evaluate('(z) => window.obreZona(z)', TER)
            f = text(pg, '#fitxa-zona')
            ok('77 km²' in f and str(NOU.day) in text(pg, '#fz-data') and '· %d ' % VELL.day not in f, l + ': la fitxa de la zona, una sola data', f[:300])
            tria(ALTRA)
            pg.p.wait_for_timeout(1200)
            v = str(AVUI['zones'][ALTRA]['km2'])
            ok(v in text(pg, '#ra-km') and str(VELL.day) in text(pg, '#mapa-data'), l + ': una altra zona es queda amb la imatge sencera', (text(pg, '#ra-km'), text(pg, '#mapa-data')))
            ok(not errors, l + ': sense errors de JavaScript', errors)
            pg.ctx.close()
            pg = Pagina(br, B, 'panell.html?zona=ter-freser&idioma=' + l, ara, dades={'dades/actual.json': a})
            pg.p.wait_for_selector('.full.fz')
            t = text(pg, '.full')
            ok('77 km²' in t and str(NOU.day) in text(pg, '.dates') and 'undefined' not in t and 'NaN' not in t, l + ': el full de la zona diu el mateix', t[:300])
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
                ('menys neu', {'neu_est_ha': 9000, 'neu_obs_ha': 9000}, {'neu_est_ha': 5000, 'neu_obs_ha': 5000}, 2, "L'est del Pirineu perd neu", False),
                ('la mateixa neu', {'neu_est_ha': 9000, 'neu_obs_ha': 9000}, {'neu_est_ha': 9300, 'neu_obs_ha': 9300}, 2, "93 km² de neu a l'est del Pirineu", False),
                ('massa part estimada', {'neu_est_ha': 5000, 'neu_obs_ha': 5000}, {'neu_est_ha': 9000, 'neu_obs_ha': 4000}, 2, "90 km² de neu a l'est del Pirineu", False),
                ('imatge nova de fa 12 dies', {}, {}, 12, "L'est del Pirineu guanya neu", True)):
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
