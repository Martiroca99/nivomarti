#!/usr/bin/env python3
"""«Estat de les dades» i «Xifres corregides» de Com funciona (transparencia.js, dades/correccions.json).

Comprova el format del registre (data, tipus i els textos en ca, es i en) i, amb el rellotge i les respostes canviats, que l'estat
diu «Al dia», «Va tard», «No respon» o «Fora de temporada» quan toca, i que un cel tapat no surt com una fallada.

Ús:  python .github/scripts/prova_correccions.py      (cal playwright)
"""
import datetime as dt, functools, http.server, json, sys, threading
from concurrent.futures import ThreadPoolExecutor

from playwright.sync_api import sync_playwright
from prova_estats import ACTUAL, ARREL, CHROMIUM, ESTIU, Pagina, Silenci, llegeix
import os

IDI = ('ca', 'es', 'en')
ARA = dt.datetime.fromisoformat(ACTUAL['actualitzat'].replace('Z', '+00:00')) + dt.timedelta(hours=2)
FET = ARA.strftime('%Y-%m-%dT%H:%MZ')


def format_registre(ok):
    r = llegeix('dades/correccions.json')['correccions']
    mal = []
    for c in r:
        dt.date.fromisoformat(c['data'])
        if c['tipus'] not in ('error', 'metode'):
            mal.append((c['data'], 'tipus'))
        mal += [(c['data'], k, l) for k in ('titol', 'abans', 'ara', 'motiu', 'abast') for l in IDI if not (c.get(k) or {}).get(l, '').strip()]
    ok(r and not mal, 'registre: %d correccions amb data, tipus i textos en ca, es i en' % len(r), mal)
    ok([c['data'] for c in r] == sorted((c['data'] for c in r), reverse=True), 'registre: la més nova, a dalt')
    return r


def fresc():
    """Tots els fitxers acabats de fer, perquè la prova no depengui de quin dia es passa."""
    v = {}
    for f, k in (('actual', 'actualitzat'), ('modis_diari', 'actualitzat'), ('llocs', 'generat'), ('swe_alta', 'actualitzat'), ('web/resum_ara', 'actualitzat'), ('validacio', 'generat')):
        d = llegeix('dades/%s.json' % f)
        d[k] = FET
        v['dades/%s.json' % f] = d
    dia = (ARA - dt.timedelta(days=2)).strftime('%Y-%m-%d')
    v['dades/timelapse/index.json'] = {'temporades': {'2026': [{'d': dia}]}}
    v['dades/croniques/index.json'] = [{'data': dia}]
    v['dades/informes/index.json'] = [{'mes': (ARA.replace(day=1) - dt.timedelta(days=1)).strftime('%Y-%m')}]
    v['nzvn-apee'] = [{'d': ARA.strftime('%Y-%m-%dT%H:00:00.000')}]
    v['butlletiglobal'] = [{'databutlleti': ARA.strftime('%Y-%m-%d'), 'datavalidesabutlleti': ARA.strftime('%Y-%m-%d'), 'grau_perill_primari': 2}]
    mes = (dt.date.fromisoformat(ACTUAL['data']).replace(day=1) + dt.timedelta(days=32)).replace(day=1)   # tres passades tapades del mateix mes: el mes es diu un cop
    v['dades/passades_s2.json'] = {mes.replace(day=d).isoformat(): {'visible': 0.02, 'pendent': False} for d in (5, 10, 12)}
    return v


def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Silenci, directory=ARREL))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    B, res = 'http://127.0.0.1:%d/' % srv.server_port, []

    def ok(be, nom, detall=''):
        res.append(bool(be))
        print(('  bé   ' if be else '  MAL  ') + nom + ('' if be else ' · «%s»' % (detall,)), flush=True)

    n = len(format_registre(ok))

    def estats(br, dades, ara=ARA, pre='', falla=None):
        pg = Pagina(br, B, pre + 'com-funciona.html#estat-dades', ara, falla=falla, dades={k: json.dumps(v) for k, v in dades.items()})
        pg.p.wait_for_function("() => { const f = document.querySelector('#ed-frase'); return f && f.textContent.length > 5; }", timeout=20000)
        e = pg.p.evaluate("() => Object.fromEntries([...document.querySelectorAll('#ed-taula tbody tr')].map((r) => [r.dataset.font, r.cells[1].textContent]))")
        return pg, e, pg.p.evaluate("document.querySelector('#ed-frase').textContent")

    def passa(k):
        with sync_playwright() as pw:
            br = pw.chromium.launch(**({'executable_path': CHROMIUM} if os.path.exists(CHROMIUM) else {}))
            try:
                if k in IDI:
                    pg, e, t = estats(br, fresc(), pre='' if k == 'ca' else k + '/')
                    be = {'ca': 'Al dia', 'es': 'Al día', 'en': 'Up to date'}[k]
                    ok(len(e) == 11 and set(e.values()) == {be}, k + ', tot fresc: tot al dia', e)
                    ok({'ca': 'no és una fallada', 'es': 'no es un fallo', 'en': 'not a failure'}[k] in t, k + ', passada tapada: es diu que no és una fallada', t)
                    ok({'ca': 'el 5, el 10 i el 12 d', 'es': 'el 5, el 10 y el 12 de', 'en': 'on 5, 10 and 12 '}[k] in t, k + ', tres passades tapades: les dates es llegeixen seguides', t)
                    pg.p.click('summary:has(#correccions)')  # l'apartat és plegat: s'obre com ho faria el lector
                    pg.p.wait_for_selector('#co-llista .correccions li', state='attached', timeout=15000)
                    m = pg.p.evaluate("() => [document.querySelectorAll('#co-llista li').length, document.querySelector('#co-llista').textContent, document.documentElement.scrollWidth - innerWidth]")
                    ok(m[0] == n and 'undefined' not in m[1] and m[2] <= 0, k + ', registre: %d fitxes, sense desbordar' % n, (m[0], m[2]))
                else:
                    d = fresc()
                    d['dades/actual.json']['actualitzat'] = (ARA - dt.timedelta(days=3)).strftime('%Y-%m-%dT%H:%MZ')
                    d.pop('dades/swe_alta.json'); d.pop('nzvn-apee')
                    d['butlletiglobal'] = [{'databutlleti': '2026-01-01', 'datavalidesabutlleti': '2026-01-02'}]
                    pg, e, t = estats(br, d, falla='swe_alta|nzvn')
                    ok((e['neu'], e['aigua'], e['xema'], e['bpa'], e['clima']) == ('Va tard', 'No respon', 'No respon', 'Sense butlletí vigent', 'Al dia'), 'retard, fallada i butlletí caducat', e)
                    ok('Superfície i cota de neu' in t and 'Aigua a la neu' in t and 'Totes' not in t, 'la frase diu què va tard i què no respon', t)
                    pg.ctx.close()
                    pg, e, t = estats(br, {k: v for k, v in fresc().items() if 'dades/actual' not in k} | {'dades/actual.json': dict(ACTUAL, actualitzat=ESTIU.strftime('%Y-%m-%dT%H:%MZ'))}, ara=ESTIU)
                    ok(e['cronica'] == e['time'] == 'Fora de temporada' and e['neu'] == 'Al dia', 'a l\'estiu, el que no es renova no va tard', e)
                pg.ctx.close()
            except Exception as x:
                ok(False, k, repr(x)[:300])
            br.close()
    with ThreadPoolExecutor(3) as ex:
        list(ex.map(passa, IDI + ('errors',)))
    print('%d de %d proves bé.' % (sum(res), len(res)))
    return 0 if all(res) else 1


if __name__ == '__main__':
    sys.exit(main())
