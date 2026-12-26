#!/usr/bin/env python3
"""Posició entre temporades («8a de 8 temporades, de més a menys neu»): la mateixa a tot arreu i ben calculada.

1. Refà la posició amb un càlcul escrit a part (busca, per a cada temporada, les dues imatges que envolten la data) i la compara
   amb scripts/serie_s2.py per a totes les imatges i zones de la sèrie, i amb dades/avui.json.
2. Obre les pàgines i comprova que ensenyen aquesta posició, i que va darrere dels km² i davant del % de l'habitual, en ca, es i en.

Ús:  python .github/scripts/prova_posicio.py            (cal playwright)
     python .github/scripts/prova_posicio.py --calcul   (només la part 1)
"""
import datetime as dt, functools, http.server, json, os, sys, threading
from concurrent.futures import ThreadPoolExecutor

ARREL = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path[:0] = [os.path.join(ARREL, 'scripts'), os.path.dirname(os.path.abspath(__file__))]
from serie_s2 import posicio  # noqa: E402

TOT = "Tota l'àrea"


def temporada(d):
    return d.year if d.month >= 11 else d.year - 1


def a_part(punts, area, t0, data):
    """punts: {temporada: [(data, ha)]} amb els dies que compten; t0: la temporada de la imatge."""
    def valor(t):
        ps = punts.get(t, [])
        if len(ps) < 3:
            return None
        # El calendari compta dies des de l'1 de novembre, com la sèrie del web (el 29 de febrer desplaça un dia)
        q = dt.date(t, 11, 1) + (data - dt.date(t0, 11, 1))
        abans, despres = [p for p in ps if p[0] <= q], [p for p in ps if p[0] >= q]
        if not abans or not despres:
            return None
        (da, va), (db, vb) = abans[-1], despres[0]
        if da == db:
            return va
        return va + (vb - va) * (q - da).days / (db - da).days if (db - da).days <= 15 else None
    ara = valor(t0)
    altres = [v for v in (valor(t) for t in punts if t != t0) if v is not None]
    if ara is None or len(altres) < 5 or (area and sum(altres) / len(altres) < 0.05 * area):
        return None
    return {'lloc': 1 + sum(v > ara for v in altres), 'de': len(altres) + 1}


def calcul(ok):
    with open(os.path.join(ARREL, 'dades', 'serie.json'), encoding='utf-8') as fh:
        serie = json.load(fh)
    with open(os.path.join(ARREL, 'dades', 'avui.json'), encoding='utf-8') as fh:
        avui = json.load(fh)
    dies = [dict(d, d=dt.date.fromisoformat(d['data'])) for d in serie['dies']]
    dies = [d for d in dies if d['d'].month >= 11 or (d['d'].month, d['d'].day) <= (6, 1)]
    mal, n, amb = [], 0, 0
    for x in dies:
        t0 = temporada(x['d'])
        # La sèrie tal com era el dia de la imatge: de la seva temporada, res de posterior; la imatge, al final
        ss = [d for d in dies if temporada(d['d']) != t0] + [d for d in dies if temporada(d['d']) == t0 and d['d'] <= x['d']]
        for zona, z in x['zones'].items():
            if z.get('neu_est_ha') is None:
                continue
            punts, millor = {}, None
            for d in ss:
                v = d['zones'].get(zona) or {}
                if v.get('neu_est_ha') is None:
                    continue
                if (v.get('pct_nevat') or 0) >= 20 and (not millor or v['pct_nevat'] > millor['pct_nevat']):
                    millor = v
                if (v.get('pct_sense_dades') or 0) <= 50 or d is x:
                    punts.setdefault(temporada(d['d']), []).append((d['d'], v['neu_est_ha']))
            area = 100 * millor['neu_est_ha'] / millor['pct_nevat'] if millor else None
            vol = None if (z.get('pct_sense_dades') or 0) > 50 else a_part(punts, area, t0, x['d'])
            te = posicio(ss, x['data'], zona)
            n += 1
            amb += vol is not None
            if te != vol:
                mal.append((x['data'], zona, te, vol))
            if x is dies[-1] and zona in avui['zones']:
                ok(avui['data'] != x['data'] or avui['zones'][zona].get('posicio') == vol, 'avui.json, %s: %s' % (zona, vol), avui['zones'][zona].get('posicio'))
    ok(not mal, 'càlcul a part: %d casos (imatge × zona), %d amb posició' % (n, amb), mal[:5])
    return avui


def textos(p, l):
    if not p:
        return None
    u = p['lloc']
    o = '%d%s' % (u, 'th' if 10 <= u % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(u % 10, 'th')) if l == 'en' else '%d%s' % (u, '.ª' if l == 'es' else 'a')
    return '%s %s %d' % (o, 'of' if l == 'en' else 'de', p['de'])


def main():
    res = []

    def ok(be, nom, detall=''):
        res.append(bool(be))
        print(('  bé   ' if be else '  MAL  ') + nom + ('' if be else ' · «%s»' % (detall,)), flush=True)

    avui = calcul(ok)
    if '--calcul' in sys.argv:
        return 0 if all(res) else 1
    from playwright.sync_api import sync_playwright
    from prova_estats import ACTUAL, CHROMIUM, FA3, Pagina, Silenci
    una_data = {'dades/actual.json': json.dumps(ACTUAL)}     # avui.json és tot de la mateixa imatge
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Silenci, directory=ARREL))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    B = 'http://127.0.0.1:%d/' % srv.server_port
    tot, hab = avui['zones'][TOT], avui['habitual']
    zona = next((z for z, v in avui['zones'].items() if z != TOT and v.get('posicio') and v['posicio'] != tot.get('posicio')), None) or \
        next((z for z, v in avui['zones'].items() if z != TOT and v.get('posicio')), None)

    def passa(l):
        pre = '' if l == 'ca' else l + '/'
        km = '{:,}'.format(tot['km2'])
        km = km if l == 'en' or tot['km2'] < 1000 else km.replace(',', '.')
        pos, pct = textos(tot['posicio'], l), str(hab)

        def mira(br, ruta, sel, nom, amb_pct=True, km2=km, p=pos):
            pg = Pagina(br, B, ruta, FA3)
            t = pg.cru(sel, (p or km2).split(' ')[0]).replace('\u00a0', ' ')
            pg.ctx.close()
            i = [t.find(km2) if km2 else 0, t.find(p) if p else 0, t.rfind(pct + ' %') if amb_pct else 9999]
            ok(all(x >= 0 for x in i) and (not p or i[0] <= i[1] < i[2]), '%s, %s: %s · %s · %s %%' % (l, nom, km2, p, pct if amb_pct else '–'), t[:200])
        with sync_playwright() as pw:
            br = pw.chromium.launch(**({'executable_path': CHROMIUM} if os.path.exists(CHROMIUM) else {}))
            try:
                mira(br, pre + 'index.html', '#resum-ara .ra-xifres', 'portada, km² i posició', amb_pct=False)
                mira(br, pre + 'index.html', '#resum-ara', 'portada, resum')
                mira(br, pre + 'clima.html', '#k-sup-d', 'clima', km2='')
                mira(br, pre + 'hidrologia.html', '#k-anom-d', 'hidrologia', km2='')
                mira(br, pre + 'premsa.html', '.premsa-xifres', 'premsa', amb_pct=False)
                mira(br, 'widget.html?idioma=' + l, '#w', 'giny')
                mira(br, 'panell.html?idioma=' + l, '#fulls .xifres', 'panell')
                if zona:
                    z = avui['zones'][zona]
                    pg = Pagina(br, B, pre + 'index.html#zona=' + zona.replace(' ', '%20'), FA3, dades=una_data)
                    pg.p.wait_for_function("() => window.obreZona && document.querySelector('#ra-km').textContent")
                    pg.p.evaluate('(z) => window.obreZona(z)', zona)
                    t = pg.cru('.fz-xifres', textos(z['posicio'], l).split(' ')[0]).replace('\u00a0', ' ')
                    ok(textos(z['posicio'], l) in t and t.find('%d km²' % z['km2']) < t.find(textos(z['posicio'], l)), '%s, fitxa de zona %s: %s' % (l, zona, textos(z['posicio'], l)), t)
                    # Totes les zones, amb el càlcul del navegador (comu.js) i no amb avui.json
                    js = pg.p.evaluate("(zs) => zs.map((z) => window.racoHabZona(z).posicio)", list(avui['zones']))
                    vol = [v.get('posicio') for v in avui['zones'].values()]
                    ok(js == vol, l + ', comu.js: les vuit posicions són les d\'avui.json', js)
                    pg.ctx.close()
                # Sense prou temporades (posicio null): surt el % i cap «null»
                buit = json.loads(json.dumps(avui))
                for v in buit['zones'].values():
                    v['posicio'] = None
                pg = Pagina(br, B, 'widget.html?idioma=' + l, FA3, dades={'dades/avui.json': json.dumps(buit)})
                t = pg.cru('#w', '%').replace('\u00a0', ' ')
                ok(pct + ' %' in t and 'null' not in t and 'undefined' not in t, l + ', giny sense posició', t)
                pg.ctx.close()
            except Exception as e:
                ok(False, l, repr(e)[:300])
            br.close()
    if tot.get('posicio'):
        with ThreadPoolExecutor(3) as ex:
            list(ex.map(passa, ('ca', 'es', 'en')))
    print('%d de %d proves bé.' % (sum(res), len(res)))
    return 0 if all(res) else 1


if __name__ == '__main__':
    sys.exit(main())
