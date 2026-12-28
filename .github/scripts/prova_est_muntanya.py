#!/usr/bin/env python3
"""«A la muntanya» amb zones que tenen una imatge més nova (actual.est): cada lloc, ruta i punt diu la data de la seva i cap altra.

Cas fabricat: el Ter - Freser i Perafita - Puigpedrós, 9 dies més nous que la resta. També sense «est»: cap resta de l'est enlloc.

Ús:  python .github/scripts/prova_est_muntanya.py     (cal playwright)
"""
import datetime as dt, functools, http.server, json, os, re, sys, threading
from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from prova_estats import ACTUAL, ARREL, CHROMIUM, TER, Pagina, Silenci, llegeix, migdia  # noqa: E402
from prova_est_web import NOU, VELL, cas, dies_a, text  # noqa: E402
sys.path.insert(0, os.path.join(ARREL, 'scripts'))
import nota_est  # noqa: E402

PERAFITA = 'Perafita - Puigpedrós'
res = []


def ok(be, nom, detall=''):
    res.append(bool(be))
    print(('  bé   ' if be else '  MAL  ') + nom + ('' if be else ' · «%s»' % str(detall)[:400]), flush=True)


def net(t):
    return ' '.join(str(t).split())


def dades(est):
    a = cas() if est else json.loads(json.dumps(ACTUAL))
    if est:
        a['est']['zones'][PERAFITA] = json.loads(json.dumps(ACTUAL['zones'][PERAFITA]))
        a['est']['zones'][PERAFITA]['pct_sense_dades'] = 13.0
    p = llegeix('dades/parcs.json')
    p['data'] = str(VELL)
    for x in p['parcs']:
        x.pop('est', None)
        x.pop('tapat_est', None)
        if est and x['id'] == 'ter-freser':
            x['est'] = {'data': str(NOU), 'neu_km2': 7.7}
        if est and x['id'] == 'pedraforca':
            x['tapat_est'] = str(NOU)
    ll = llegeix('dades/llocs.json')
    ll.pop('est', None)
    ll['data'] = str(VELL)
    if est:
        ll['est'] = {'data': str(NOU), 'cims': {'puigmal': {'pct': 77, 'data': str(NOU)}}}
    return a, {'dades/actual.json': json.dumps(a), 'dades/parcs.json': json.dumps(p), 'dades/llocs.json': json.dumps(ll)}


def vista(pg, sel):
    """El text que es veu de debò (res si és amagat)."""
    return net(pg.p.evaluate('(s) => { const e = document.querySelector(s); return e && e.offsetParent !== null ? e.innerText : ""; }', sel) or '')


def ves(pg, hash_, espera):
    pg.p.evaluate('(h) => { location.hash = h; }', hash_)
    pg.p.wait_for_function('(n) => document.getElementById("f-nom").textContent.includes(n)', arg=espera)
    pg.p.wait_for_timeout(900)


def pagina(br, B, l, ara, est):
    a, dd = dades(est)
    nota, curta = nota_est.nota(a, l), net(nota_est.nota(a, l)['curta']) if est else None
    pre, errors, q = '' if l == 'ca' else l + '/', [], l + (': ' if est else ', sense est: ')
    pg = Pagina(br, B, pre + 'muntanya.html', ara, dades=dd)
    pg.p.on('pageerror', lambda e: errors.append(str(e)))
    pg.p.wait_for_function("() => window.MuntanyaAPI && document.querySelector('#r-llista .m-fila')")
    AV = '[data-avis-dada]'

    # Un lloc de l'est, un de l'oest i un cim a tocar del límit, que porta la xifra de la zona del costat
    prop = pg.p.evaluate("(z) => { const x = window.MuntanyaAPI.llocs.find((x) => !x.av.zona.dins && x.av.zona.km < 1.5 && x.av.zona.nom === z); return x && [x.id, x.nom]; }", PERAFITA)
    ok(prop, q + 'hi ha un cim a tocar de ' + PERAFITA)
    for hash_, nom, dia in (('puigmal', 'Puigmal', NOU if est else VELL), ('pica-estats', 'Pica', VELL), (prop[0], prop[1], NOU if est else VELL)):
        ves(pg, hash_, nom)
        avis, conf = text(pg, AV), text(pg, '#f-confianca')
        ok(dies_a(text(pg, '#f-explica')) == [dia] and dies_a(text(pg, '#f-data-mapa')) == [dia], q + hash_ + ', una sola data', (text(pg, '#f-explica'), text(pg, '#f-data-mapa')))
        ok((dies_a(avis) == [VELL]) if dia == VELL else avis == '', q + hash_ + ', l\'avís és el de la seva imatge', avis)
        ok(re.search(r'\b%d\b' % (ara.date() - dia).days, conf), q + hash_ + ', la confiança compta els dies de la seva imatge', conf)
    if est:
        ok(re.search(r'\b87\b', conf), q + 'la part visible és la de la zona d\'on surt la xifra', conf)
        ves(pg, 'pica-estats', 'Pica')
        zona = {'ca': "d'aquesta zona", 'es': 'de esta zona', 'en': 'of this zone'}[l]
        ok(zona in text(pg, AV), q + 'l\'avís d\'un lloc parla de la seva zona, no de tot el Pirineu', text(pg, AV))

    # Fora del Pirineu català: ni xifra, ni data, ni avís; l'enllaç de la seva regió. 42.56,1.45 és a menys d'1,5 km de la Pallaresa
    for lat, lon, regio in ((42.56, 1.45, 'andorra'), (42.60, 1.60, 'andorra'), (42.63, 0.10, 'arago'), (42.80, 0.55, 'luchon-navarra'), (42.52, 2.45, 'catalunya-nord-arieja')):
        ves(pg, 'punt=%s,%s' % (lat, lon), '%.4f' % lat)
        t = net(' '.join(vista(pg, s) for s in ('#fitxa', AV)))
        cap = {'ca': 'Aquest punt queda fora', 'es': 'Este punto queda fuera', 'en': 'This point is outside'}[l]
        ok(cap in t and text(pg, '#f-pct') == '–' and not dies_a(text(pg, '#f-explica')) and vista(pg, AV) == '' and vista(pg, '#f-data-mapa') == '',
           q + '%s, %s: cap xifra ni cap data de la zona del costat' % (lat, lon), (text(pg, '#f-pct'), text(pg, '#f-explica'), vista(pg, AV), vista(pg, '#f-data-mapa')))
        e = pg.p.evaluate("() => { const e = document.querySelector('#f-explica a'); return e && [e.getAttribute('href'), e.textContent]; }")
        ok(e and e[0] == pre + regio + '/' and e[1].startswith({'ca': 'Mira la neu', 'es': 'Mira la nieve', 'en': 'See the snow'}[l]), q + 'i l\'enllaç de la regió', e)
    ves(pg, 'punt=42.39,2.13', '42.3900')
    ok(dies_a(text(pg, '#f-explica')) == [NOU if est else VELL] and not pg.p.query_selector('#f-regio'), q + 'un punt de dins, com sempre', text(pg, '#f-explica'))
    ves(pg, 'puigmal', 'Puigmal')
    ok(vista(pg, '#f-data-mapa') and not pg.p.query_selector('#f-regio'), q + 'en tornar a un lloc de dins, el mapa torna a dir la data')

    # Rànquing i llistes: cada fila, el dia de la seva imatge
    f = pg.p.evaluate("() => Array.from(document.querySelectorAll('#r-llista .m-fila')).map((b) => [b.dataset.id, b.querySelector('small').textContent])")
    if est:
        zz = pg.p.evaluate("() => Object.fromEntries(window.MuntanyaAPI.llocs.map((x) => [x.id, x.av.zona.nom]))")
        mal = [x for x in f if dies_a(net(x[1])) != [NOU if zz[x[0]] in (TER, PERAFITA) else VELL]]
        ok(f and not mal, q + 'el rànquing, cada fila amb la seva data', mal[:3])
        t = pg.p.evaluate("() => ['puigmal', 'pica-estats'].map((k) => document.querySelector('[data-ll=\"cims/' + k + '\"]').title)")
        ok(dies_a(t[0]) == [NOU] and dies_a(t[1]) == [VELL], q + 'la llista de cims, cada enllaç amb la seva data', t)
    else:
        ok(f and not [x for x in f if dies_a(net(x[1]))], q + 'el rànquing, sense dates', f[:2])

    # Parcs
    pg.p.evaluate("() => { document.getElementById('parcs').open = true; }")
    pg.p.wait_for_selector('#parcs-taula table')
    t = text(pg, '#parcs-taula > p')
    igual = {'ca': 'la mateixa que', 'es': 'la misma que', 'en': 'the same one'}[l]
    ok(dies_a(t) == ([VELL, NOU] if est else [VELL]) and (igual in t) != est and (not est or net(nota['frase']) in t), q + 'la capçalera dels parcs', t)
    fp = pg.p.evaluate("() => Array.from(document.querySelectorAll('#parcs-taula tbody small')).map((e) => e.textContent)")
    ok(sum(dies_a(x) == [NOU] for x in fp) == (2 if est else 0), q + 'els parcs de l\'est: la seva data, o que els núvols el tapaven', fp)

    # Simulador: el total és d'una sola imatge i ho diu; el mapa ensenya l'est de la seva
    pg.p.evaluate("() => { window.dispatchEvent(new Event('wheel')); document.querySelector('[data-pest=simulador]').click(); }")     # «wheel»: la fitxa ja no torna a pujar la pàgina
    pg.p.evaluate("() => { const e = document.getElementById('simulador'); for (let p = e; p; p = p.parentElement) { if (p.tagName === 'DETAILS') { p.open = true; } } e.scrollIntoView({ behavior: 'instant' }); }")
    pg.p.wait_for_function("() => /\\d/.test(document.getElementById('sim-obs-d').textContent)")
    pg.p.evaluate("() => { const b = document.getElementById('sim-real'); if (!b.checked) { b.click(); } }")
    pg.p.wait_for_timeout(500)
    o, m = text(pg, '#sim-obs-d'), text(pg, '#sim-data-real')
    ok(dies_a(o)[:1] == [VELL] and dies_a(m)[:1] == [VELL] and ((net(nota['frase']) in o and curta in m) if est else (dies_a(o) == dies_a(m) == [VELL])), q + 'el simulador de tota l\'àrea', (o, m))
    pg.p.evaluate("(z) => { const s = document.getElementById('sim-zona'); s.value = z; s.dispatchEvent(new Event('change', { bubbles: true })); }", TER)
    pg.p.wait_for_timeout(700)
    o, m = text(pg, '#sim-obs-d'), text(pg, '#sim-data-real')
    ok(dies_a(o) == dies_a(m) == [NOU if est else VELL], q + 'el simulador d\'una zona, una sola data', (o, m))

    # «Què és real en aquest paisatge?»
    pg.p.evaluate("() => { window.scrollTo(0, 0); document.querySelector('.cel-info').click(); }")
    pg.p.wait_for_timeout(300)
    t = text(pg, '#cel-real')
    ok(dies_a(t) == ([VELL, NOU] if est else [VELL]) and '{' not in t, q + 'la nota «Què és real»', t)
    ok(not errors, q + 'sense errors de JavaScript', errors)
    pg.ctx.close()


def ruta(br, B, ara, est):
    """La ruta del Puigmal (tota al Ter - Freser): la data de la seva imatge, també a l'avís de dalt i al nom del GPX."""
    _, dd = dades(est)
    dia, q = NOU if est else VELL, 'ruta' + (': ' if est else ', sense est: ')
    pg = Pagina(br, B, 'muntanya.html?gpx=puigmal-nuria#ruta', ara, dades=dd)
    pg.p.wait_for_function("() => /\\d/.test(document.getElementById('ruta-neu-d').textContent)", timeout=60000)
    pg.p.wait_for_timeout(500)
    t, avis = text(pg, '#ruta-neu-d'), text(pg, '[data-avis-dada]')
    if dies_a(t) == [dia]:
        ok((avis == '') if est else dies_a(avis) == [VELL], q + 'l\'avís de dalt és el de la seva imatge', avis)
    else:
        ok(False, q + 'la imatge de la ruta', t)
    pg.p.evaluate("() => { window.GpxNeu = { desa: (o) => { window.GPX = o; } }; document.getElementById('ruta-gpx').click(); }")
    pg.p.wait_for_function('() => window.GPX')
    g = pg.p.evaluate('() => [window.GPX.data, window.GPX.fitxer]')
    ok(g[0] == str(dia) and str(dia) in g[1], q + 'el nom del GPX porta la data de la neu que hi ha a dins', g)
    pg.ctx.close()


def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Silenci, directory=ARREL))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    B, ara = 'http://127.0.0.1:%d/' % srv.server_port, migdia(NOU + dt.timedelta(days=2))
    with sync_playwright() as pw:
        br = pw.chromium.launch(**({'executable_path': CHROMIUM} if os.path.exists(CHROMIUM) else {}))
        for l in ('ca', 'es', 'en'):
            pagina(br, B, l, ara, True)
        pagina(br, B, 'ca', ara, False)
        ruta(br, B, ara, True)
        ruta(br, B, ara, False)
        br.close()
    print('%d de %d proves bé.' % (sum(res), len(res)))
    return 0 if all(res) else 1


if __name__ == '__main__':
    sys.exit(main())
