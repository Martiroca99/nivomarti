#!/usr/bin/env python3
"""Una regió amb zones de dies diferents i forats de núvol omplerts (scripts/parcials_regio.py), tal com es veu a les pàgines.

Amb un cas fabricat de l'Aragó (l'Alt Gàllego 8 dies més nou que el total i la Jacetània, 10): el total i Sobrarb es queden igual;
cada zona nova porta la seva xifra i la seva data, també canviant de pressa; el titular parla d'aquelles zones i no de «l'est»; i en
un punt que no es va veure, la fitxa diu «no es veu» i de quin dia és la neu que hi pinta el mapa, a la regió i des de la portada.

Ús:  python .github/scripts/prova_parcials_web.py     (cal playwright i Pillow)
"""
import datetime as dt, functools, http.server, io, json, os, re, sys, threading  # noqa: E401
from PIL import Image
from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from prova_estats import ARREL, CHROMIUM, Pagina, Silenci, llegeix, migdia  # noqa: E402
sys.path.insert(0, os.path.join(ARREL, 'scripts'))
import omple  # noqa: E402

R = llegeix('arago/dades/actual.json')
R.pop('est', None)
VELL = dt.date(2026, 12, 15)          # dates fixes: la prova no depèn de quina sigui l'última imatge
D1, D2, ARA = dt.date(2026, 12, 23), dt.date(2026, 12, 25), dt.date(2026, 12, 26)
GAL, JAC, SOB, TOT = 'Alt Gàllego', 'Jacetània', 'Sobrarb', "Tota l'àrea"
PUNTS = ((GAL, 42.72, -0.33, D1), (JAC, 42.75, -0.55, D2))
res = []


def ok(be, nom, detall=''):
    res.append(bool(be))
    print(('  bé   ' if be else '  MAL  ') + nom + ('' if be else ' · «%s»' % str(detall)[:400]), flush=True)


def cas(z0=(14500, 15100), z1=(38800, 36200)):
    a = json.loads(json.dumps(R))
    a.update(data=str(VELL))
    a['mapa'].update(data=str(VELL), v='prova')
    zs = {}
    for n, v0, v1, d in ((GAL, z0[0], z1[0], D1), (JAC, z0[1], z1[1], D2)):
        a['zones'][n].update(neu_est_ha=v0, neu_obs_ha=v0, pct_sense_dades=0)
        zs[n] = dict(json.loads(json.dumps(a['zones'][n])), neu_est_ha=v1, neu_obs_ha=v1, pct_sense_dades=8, data=str(d))
    capes = dict(a['mapa']['capes'], neu='dades/est/prova.png', neu_parts=[{'fitxer': 'dades/est/prova.png', 'limits': a['mapa']['limits']}], omple=[str(D1), str(VELL)])
    capes.pop('neu_blanc', None)
    a['est'] = {'data': str(D2), 'zones': zs, 'mapa': {'data': str(D2), 'v': 'prova', 'limits': a['mapa']['limits'], 'capes': capes}}
    return a


def png(rgb):
    b = io.BytesIO()
    Image.new('RGBA', (90, 60), rgb + (255,)).save(b, 'PNG')
    return b.getvalue()


def text(pg, sel):
    return ' '.join((pg.p.evaluate('(s) => { const e = document.querySelector(s); return e && !e.hidden ? e.textContent : ""; }', sel) or '').split())


def tria(pg, zona):
    pg.p.evaluate("(z) => { const s = document.getElementById('sel-zona'); s.value = z; s.dispatchEvent(new Event('change', { bubbles: true })); }", zona)


def info(pg, lat, lon):
    return pg.p.evaluate('([a, b]) => window.Punt.info(a, b).then((o) => ({ neu: o.neu, data: o.data, vist: o.vist || null, fora: !!o.foraImatge }))', [lat, lon])


def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Silenci, directory=ARREL))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    B = 'http://127.0.0.1:%d/' % srv.server_port
    ara, km = migdia(ARA), str(round(R['zones'][TOT]['neu_est_ha'] / 100))
    dades = lambda a, i, fora=False: {'arago/dades/est/prova.png': png(omple.color(i, fora)), 'arago/dades/actual.json': json.dumps(a)}      # noqa: E731
    with sync_playwright() as pw:
        br = pw.chromium.launch(**({'executable_path': CHROMIUM} if os.path.exists(CHROMIUM) else {}))
        for l, tit, falta in (('ca', 'Alt Gàllego i Jacetània van guanyar neu', "s'hi pinta la neu vista un altre dia"),
                              ('es', 'Alto Gállego y Jacetania ganaron nieve', 'se pinta la nieve vista otro día'),
                              ('en', 'Alto Gállego and Jacetania gained snow', 'snow seen on another day is shown there')):
            pg, errors = Pagina(br, B, ('' if l == 'ca' else l + '/') + 'arago/index.html', ara, dades=dades(cas(), 0)), []
            pg.p.on('pageerror', lambda e, x=errors: x.append(str(e)))
            pg.p.wait_for_function("() => document.querySelector('#ra-km').textContent && document.querySelector('#resposta-curta .rc-v') && document.querySelector('#mapa-data [translate=no]')")
            t = text(pg, '#resposta-curta')
            ok(re.sub(r'[.,\s]', '', text(pg, '#ra-km')) == km, l + ': el total no canvia', text(pg, '#ra-km'))
            ok(text(pg, '#resposta-curta .rc-v') == tit and '296' in t and '750' in t and re.search(r'\b11 (dies|días|days)', t), l + ': el titular parla de les dues zones, no de «l\'est»', t)
            ok(re.search(r'\b15 (al|to) 25\b', text(pg, '#mapa-data')), l + ': el peu diu de quin dia a quin dia', text(pg, '#mapa-data'))
            ok(falta in text(pg, '#mapa-falta'), l + ': es diu que una part no es veu i què s\'hi pinta', text(pg, '#mapa-falta'))
            av = text(pg, '[data-avis-regio]')
            ok('15/12/2026' in av and '11' in av, l + ': avís de la imatge regional, no de la darrera local', av)
            ok('15/12/2026' in text(pg, '.interval-mosaic') and '25/12/2026' in text(pg, '.interval-mosaic'), l + ': interval del mosaic')
            for z in (JAC, SOB, GAL, TOT, JAC, GAL, JAC):          # de pressa, sense esperar
                tria(pg, z)
            for z, xifra, dia in ((JAC, '362', D2), (GAL, '388', D1), (SOB, None, VELL)):
                tria(pg, z)
                pg.p.wait_for_timeout(1000)
                av = text(pg, '[data-avis-regio]')
                ok(bool(av) == (dia == VELL), l + ': avís de ' + z, av)
                v = [text(pg, s) for s in ('#ra-km', '#mapa-data', '#e-data')]
                ok((not xifra or v[0] == xifra) and all(re.search(r'\b%d\b' % dia.day, x) for x in v[1:]) and not any(re.search(r'\b%d\b' % d.day, x) for d in (VELL, D1, D2) if d != dia for x in v[1:]),
                   '%s: %s amb la seva xifra i només la seva data' % (l, z), v)
            ok('undefined' not in t and 'NaN' not in t and not errors, l + ': sense errors de JavaScript', errors)
            pg.ctx.close()
        # Mínim de visibilitat i restauració de la fitxa quan tornem al total.
        feble = cas()
        feble['zones'][SOB].update(pct_sense_dades=95, neu_obs_ha=428, neu_est_ha=6570)
        pg = Pagina(br, B, 'arago/index.html', ara, dades=dades(feble, 0))
        pg.p.wait_for_function("() => document.querySelector('#resposta-curta .rc-v')")
        tria(pg, SOB)
        pg.p.wait_for_function("() => document.querySelector('#ra-detall').textContent.includes('61,42')")
        ok(not pg.p.locator('#ra-km').is_visible() and not pg.p.locator('#e-cota').is_visible(), 'amb un 5 % visible, sense xifra ni cota destacades')
        ok('4,28' in text(pg, '#ra-detall') and 'poc fiable' in text(pg, '#ra-detall'), 'només al detall, amb avís i desglossament')
        tria(pg, TOT)
        pg.p.wait_for_function("() => document.querySelector('#resum-ara .ra-xifres').style.display !== 'none'")
        ok('15/12/2026' in text(pg, '[data-avis-regio]'), 'el total recupera el seu avís')
        pg.ctx.close()
        # La fitxa d'un punt que no es va veure
        for ruta in ('arago/index.html', 'index.html'):
            for i, fora, de in ((0, False, D1), (1, True, VELL)):
                pg = Pagina(br, B, ruta, ara, dades=dades(cas(), i, fora))
                pg.p.wait_for_function("() => document.querySelector('#ra-km').textContent")
                pg.p.evaluate("() => document.getElementById('mapa-neu').scrollIntoView()")
                pg.p.wait_for_function("(r) => window.Punt && (r || window.regionsNeu && window.regionsNeu.some((x) => x.href === 'arago/'))", arg=ruta != 'index.html')
                for zona, lat, lon, dia in PUNTS:
                    o = info(pg, lat, lon)
                    ok(o['neu'] == 'nuvol' and o['fora'] == fora and o['data'] == str(dia) and (o['vist'] or {}).get('data') == str(de), '%s, %s: no es veia, i es diu de quin dia és la neu (%s)' % (ruta, zona, de), o)
                pg.ctx.close()
        # El titular quan hi ha menys neu, i quan és gairebé la mateixa
        for nom, a, vol in (('menys neu', cas((30000, 30000), (20000, 21000)), 'Alt Gàllego i Jacetània van perdre neu'),
                            ('la mateixa neu', cas((30000, 30000), (30200, 30300)), 'Alt Gàllego i Jacetània: 605 km² de neu')):
            pg = Pagina(br, B, 'arago/index.html', ara, dades=dades(a, 0))
            pg.p.wait_for_function("() => document.querySelector('#resposta-curta .rc-v')")
            t = text(pg, '#resposta-curta .rc-v')
            ok(t == vol, 'el titular amb ' + nom, t)
            pg.ctx.close()
        br.close()
    print('%d de %d proves bé.' % (sum(res), len(res)))
    return 0 if all(res) else 1


if __name__ == '__main__':
    sys.exit(main())
