#!/usr/bin/env python3
"""Quan alguna zona té una imatge més nova que la de tot el Pirineu (actual.est), la portada diu sempre de quina imatge és cada cosa.

El total, amb la seva data i la nota de l'est (window.notaEst); cada zona, cim o estació, amb la seva imatge i res més: entrada,
resposta, «Abans i ara», fitxa, origen de la xifra, presentació, racó, giny i marca «des de la teva última visita». A les regions, el
mateix, i una zona que es veu bé a la imatge nova es compara amb la nova. Sense «est», ni rastre de res d'això.

Ús:  python .github/scripts/prova_imatge_recent.py     (cal playwright)
"""
import datetime as dt, functools, http.server, json, os, re, sys, threading, time  # noqa: E401
from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from prova_est_web import ALTRA, MESOS, NOU, VELL, cas, dies_a, text  # noqa: E402
from prova_estats import ACTUAL, ARREL, AVUI, CHROMIUM, TER, Pagina, Silenci, llegeix, migdia  # noqa: E402
import prova_parcials_web as parcials  # noqa: E402
sys.path.insert(0, os.path.join(ARREL, 'scripts'))
import nota_est, xifra_portada  # noqa: E401, E402

TOT = "Tota l'àrea"
ARA = migdia(NOU + dt.timedelta(days=2))
SENCERA = {'ca': 'Última imatge de tot el Pirineu', 'es': 'Última imagen de todo el Pirineo', 'en': 'Latest image of the whole Pyrenees'}
# L'entrada es pinta amb dades/avui.json
ENTRADA = {'dades/actual.json': json.dumps(cas()), 'dades/avui.json': json.dumps(dict(AVUI, est={'data': str(NOU), 'zones': {TER: {'data': str(NOU), 'km2': 77}}}))}
res = []


def ok(be, nom, detall=''):
    res.append(bool(be))
    print(('  bé   ' if be else '  MAL  ') + nom + ('' if be else ' · «%s»' % str(detall)[:400]), flush=True)


def tria(pg, zona):
    parcials.tria(pg, zona)
    pg.p.wait_for_timeout(1200)


def obre(br, B, ruta, dades, ara=ARA, errors=None, ample=390, abans=''):
    ctx = br.new_context(viewport={'width': ample, 'height': 844}, service_workers='block', locale='ca-ES', timezone_id='Europe/Madrid')
    ctx.add_init_script("try{sessionStorage.setItem('portada-vista','1')}catch(e){}" + abans)
    pg = Pagina(br, B, ruta, ara, dades={k: v if isinstance(v, str) else json.dumps(v) for k, v in dades.items()}, ctx=ctx)
    pg.p.on('pageerror', lambda e: errors is not None and errors.append(str(e)))
    return pg


def carregada(pg):
    pg.p.wait_for_function("() => window.racoHabZona && document.querySelector('#ra-km').textContent && /\\d/.test(document.querySelector('#e-data').textContent) && document.querySelector('#ra-detall').textContent", timeout=30000)
    pg.p.wait_for_timeout(1500)


MES_NETA = {'ca': 'Imatge més neta', 'es': 'Imagen más limpia', 'en': 'Clearest image'}


def series(vist):
    """Les sèries de la portada amb la imatge del total vista en un «vist» %: «Abans i ara» només la compara si és prou clara (ABANS_MIN_VISIBLE)."""
    out = {f: llegeix(f) for f in ('dades/web/serie_ara.json', 'dades/serie.json')}
    for s in out.values():
        for d in s['dies']:
            if d['data'] == str(VELL):
                d['visible'] = vist
    return out


def portada(br, B, l):
    pre, errors = '' if l == 'ca' else l + '/', []
    pg = Pagina(br, B, pre + 'index.html', ARA, dades=ENTRADA, entrada=True)
    pg.p.wait_for_function("() => /\\d/.test(document.getElementById('pt-data').textContent)")
    t = text(pg, '.pt-im')
    ok(SENCERA[l] in t and dies_a(t) == [VELL, NOU], l + ': l\'entrada diu que la xifra és de tot el Pirineu i que a l\'est n\'hi ha una de més nova', t)
    pg.ctx.close()
    pg = obre(br, B, pre + 'index.html', dict(series(100), **{'dades/actual.json': cas()}), errors=errors)
    carregada(pg)
    t = text(pg, '.bs-data')
    ok(SENCERA[l] in t and dies_a(t)[:2] == [VELL, NOU], l + ': «Última imatge», la del total i la nota de l\'est', t)
    t = text(pg, '#ra-detall')
    ok(dies_a(t)[:2] == [VELL, NOU], l + ': els detalls també', t)
    t = text(pg, '#comp-tria-b option')
    ok(dies_a(t)[:1] == [VELL] and re.search('sencera|completa|full', t), l + ': «Abans i ara» no diu «última imatge clara» d\'una imatge que no és l\'última', (t, text(pg, '#comp-et-ara')))
    t = text(pg, '#tl-nota-ara') + text(pg, '#tl-ara')
    ok(not re.search(r'clara|despejada|clear|recent|recient', t), l + ': el timelapse acaba amb l\'última imatge sencera', t)
    pg.p.evaluate("(z) => window.obreZona(z)", TOT)
    pg.p.wait_for_function("() => /\\d/.test(document.getElementById('fz-data').textContent)")
    ok(dies_a(text(pg, '#fz-data')) == [VELL, NOU], l + ': la fitxa del total, amb la nota', text(pg, '#fz-data'))
    pg.p.evaluate("() => document.getElementById('fz-tanca').click()")
    pg.p.evaluate("() => document.querySelector('[data-origen=data]').click()")
    pg.p.wait_for_selector('.or-full .or-dl')
    ok(dies_a(text(pg, '.or-full .or-dl')) == [VELL, NOU], l + ': «D\'on surt aquesta xifra», les dues dates', text(pg, '.or-full .or-dl'))
    pg.p.keyboard.press('Escape')
    pg.p.wait_for_timeout(400)
    pg.p.evaluate("() => window.presenta ? window.presenta() : document.getElementById('rd-presenta').click()")
    pg.p.wait_for_selector('.pr-mapa-peu', state='attached')
    d = pg.p.evaluate("() => [...document.querySelectorAll('.pr-dia')].map((e) => e.textContent.replace(/\\s+/g, ' '))")
    ok(dies_a(d[0]) == [VELL, NOU] and dies_a(text(pg, '.pr-mapa-peu')) == [VELL], l + ': la presentació posa la nota al total i, a la foto, la data de la foto', (d[0], text(pg, '.pr-mapa-peu')))
    pg.p.keyboard.press('Escape')
    pg.p.wait_for_timeout(400)
    # Una zona de l'est i una de l'oest: una sola imatge i cap nota
    for zona, dia, no in ((TER, NOU, VELL), (ALTRA, VELL, NOU)):
        tria(pg, zona)
        t = text(pg, '.bs-data > .etiqueta') + ' ' + text(pg, '#e-data') + ' ' + text(pg, '#e-est')
        ok(SENCERA[l] not in t and dies_a(t) == [dia], '%s: %s, només la seva imatge' % (l, zona), t)
    tria(pg, TOT)
    ok(dies_a(text(pg, '.bs-data'))[:2] == [VELL, NOU], l + ': en tornar al total, torna la nota', text(pg, '.bs-data'))
    ok(not errors, l + ': sense errors de JavaScript', errors)
    pg.ctx.close()


def sense(br, B, l):
    errors = []
    a = {k: v for k, v in ACTUAL.items() if k != 'est'}
    pg = obre(br, B, ('' if l == 'ca' else l + '/') + 'index.html', {'dades/actual.json': a}, errors=errors)
    carregada(pg)
    ok(SENCERA[l] not in text(pg, '#ra-detall'), l + ': sense imatge més nova, els detalls de sempre', text(pg, '#ra-detall'))
    t = ' '.join(text(pg, s) for s in ('.bs-data', '#comp-tria-b option', '#comp-et-ara', '#tl-ara', '#fz-data', '#dd-est'))
    ok(SENCERA[l] not in t and NOU not in dies_a(t) and not text(pg, '#e-est') and not errors, l + ': sense imatge més nova, cap rastre', (t, errors))
    pg.ctx.close()
    pg = Pagina(br, B, ('' if l == 'ca' else l + '/') + 'index.html', ARA, dades={k: json.dumps({c: v for c, v in json.loads(x).items() if c != 'est'}) for k, x in ENTRADA.items()}, entrada=True)
    pg.p.wait_for_function("() => /\\d/.test(document.getElementById('pt-data').textContent)")
    ok('Sentinel-2' in text(pg, '.pt-im') and dies_a(text(pg, '.pt-im')) == [VELL], l + ': l\'entrada, com sempre', text(pg, '.pt-im'))
    pg.ctx.close()


def estacions(br, B):
    """«El gruix ha pujat a N estacions: ara hi pot haver més neu…» i l'avís de dada vella: a l'est, amb imatge nova, no hi pinten res."""
    # nom, altitud, lat, lon i si és d'una zona amb la imatge vella (Pallaresa) o amb la nova (Ter-Freser)
    st = [('P%d' % i, 'Oest %d' % i, 2300, 42.52 + i / 100, 1.1, 0) for i in range(4)] + [('T%d' % i, 'Est %d' % i, 2100, 42.39 + i / 100, 2.15, 1) for i in range(5)]
    for nom, puja, vol in (('només a l\'est', 1, None), ('a l\'oest', 0, '4 de 4')):
        r, t = [], dt.datetime.combine(VELL, dt.time(6))
        while t <= ARA.astimezone(dt.timezone.utc).replace(tzinfo=None):
            r += [{'codi_estacio': c, 'codi_variable': '38', 'valor_lectura': str(40 if e == puja and t.date() > VELL + dt.timedelta(days=3) else 10), 'data_lectura': t.strftime('%Y-%m-%dT%H:%M:%S.000'), 'codi_estat': 'V'} for c, _, _, _, _, e in st]
            t += dt.timedelta(hours=2)
        x = {'nzvn-apee': r, 'yqwd-vj5e': [{'codi_estacio': c, 'nom_estacio': '%s (%d m)' % (n, h), 'altitud': str(h), 'latitud': str(la), 'longitud': str(lo)} for c, n, h, la, lo, _ in st]}
        pg = obre(br, B, 'index.html', {'dades/actual.json': cas(), **x}, ample=1280)
        pg.p.wait_for_function("() => { const g = document.querySelector('#rd-gruix'); return g && !g.hidden && /cm/.test(document.querySelector('#zones-avui tbody').textContent); }", timeout=20000)
        pg.p.wait_for_timeout(1500)
        t = text(pg, '#rd-desfas')
        ok(vol in t and dies_a(t) == [VELL] if vol else not t, 'neu nova %s: l\'avís compta les estacions de les zones amb la imatge vella' % nom, t)
        tria(pg, ALTRA)
        t = text(pg, '[data-avis-dada]')
        ok('aquesta zona' in t and dies_a(t) == [VELL], 'l\'avís de dada vella parla de la zona triada, no de l\'última imatge de totes', t)
        pg.ctx.close()


def ennuvolada(br, B, l):
    """Amb l'última imatge plena de núvols, «Abans i ara» compara les dues últimes de clares i no diu que cap sigui l'última."""
    a, s = json.loads(json.dumps(ACTUAL)), series(52)
    a.pop('est', None)
    clars = [d['data'] for d in s['dades/serie.json']['dies'] if d['data'] < str(VELL) and (d.get('visible') or 0) >= 90][-2:]
    m = a['mapa']
    m['clara'], m['anterior'] = dict(m.get('clara') or m['anterior'], data=clars[1]), dict(m['anterior'], data=clars[0])
    pg = obre(br, B, ('' if l == 'ca' else l + '/') + 'index.html', dict(s, **{'dades/actual.json': a}))
    carregada(pg)
    t, et, d = text(pg, '#comp-tria-b option'), text(pg, '#comp-et-ara'), dt.date.fromisoformat(clars[1])
    ok(MES_NETA[l] in t and MES_NETA[l] in et and re.search(r'(?<!\d)%d (%s)' % (d.day, MESOS[d.month]), t, re.I) and not re.search('[úÚ]ltima|[Ll]atest', t + et),
       l + ': amb núvols, «Abans i ara» compara la més neta, amb la seva data, i no en diu «última»', (t, et))
    pg.ctx.close()


def giny(br, B, l):
    """El giny d'una pantalla de mòbil i a la mida més petita (300 × 150): les dues dates, la confiança i les tres xifres hi caben senceres.
    Amb la cota de neu, la tercera xifra passava a una altra fila i el peu, amb la data, quedava tallat (30-12-2026)."""
    a = json.loads(ENTRADA['dades/avui.json'])
    a['habitual'] = 108
    a['zones'][TOT].update(km2=2138, pct_nevat=57.4, cota=2050, visible=52, posicio={'lloc': 8, 'de': 10})
    for ample in (300, 320, 360, 390):
        pg = obre(br, B, 'widget.html?zona=tot&idioma=' + l, dict(ENTRADA, **{'dades/avui.json': a}), ample=ample)
        pg.p.set_viewport_size({'width': ample, 'height': 150})
        pg.p.wait_for_function("() => /km²/.test(document.getElementById('w').textContent)")
        peu, sobra, x = pg.p.evaluate("""() => { const w = document.getElementById('w'), W = w.getBoundingClientRect(), p = w.querySelector('.peu'), c = w.querySelector('.xifres').getBoundingClientRect();
          return [p.textContent, p.getBoundingClientRect().bottom - W.bottom, [...w.querySelectorAll('.xifres div')].map((e) => { const r = e.getBoundingClientRect(); return [e.innerText, r.bottom <= c.bottom + 1 && r.right <= W.right]; })]; }""")
        ok(dies_a(peu) == [VELL, NOU] and sobra < 0 and len(x) == 3 and all(b for _, b in x), '%s, %d px: el giny diu les dues dates i les tres xifres, i no es talla' % (l, ample), (peu, sobra, x))
        pg.ctx.close()


def raco(br, B):
    """El racó, encara que comu.js arribi tard: raco.js és async i en feia servir la cota abans d'hora."""
    ll = llegeix('dades/llocs.json')
    ll.pop('est', None)
    ll.update(data=str(VELL), est={'data': str(NOU), 'cims': {'puigmal': {'pct': 77, 'data': str(NOU)}}, 'estacions': {}, 'refugis': {}, 'rutes': {}})
    dd = {'dades/actual.json': cas(), 'dades/llocs.json': ll}
    for r, xifra, dia in (({'t': 'zona', 'id': TER, 'nom': TER}, '17,7', NOU), ({'t': 'zona', 'id': ALTRA, 'nom': ALTRA}, None, VELL),
                          ({'t': 'lloc', 'tipus': 'cim', 'id': 'puigmal', 'nom': 'Puigmal'}, '77', NOU), ({'t': 'lloc', 'tipus': 'cim', 'id': 'pica-estats', 'nom': "Pica d'Estats"}, None, VELL)):
        errors = []
        ctx = br.new_context(viewport={'width': 390, 'height': 844}, service_workers='block', locale='ca-ES', timezone_id='Europe/Madrid')
        ctx.add_init_script("try{sessionStorage.setItem('portada-vista','1');localStorage.setItem('raco',%s)}catch(e){}" % json.dumps(json.dumps(r)))
        pg = Tard(br, B, 'index.html', ARA, dades={k: json.dumps(v) for k, v in dd.items()}, ctx=ctx)
        pg.p.on('pageerror', lambda e: errors.append(str(e)))
        try:
            pg.p.wait_for_function("() => /\\d/.test((document.getElementById('rd-raco') || {}).textContent || '')", timeout=20000)
        except Exception:
            pass
        pg.p.wait_for_timeout(800)
        t = text(pg, '#rd-raco')
        ok('%' in t and (not xifra or xifra in t) and dies_a(t) == [dia] and not errors, 'el racó de %s, amb la xifra i la data de la seva imatge' % r['nom'], (t, errors))
        pg.ctx.close()


class Tard(Pagina):
    """comu.js arriba mig segon més tard que la resta."""

    def respon(self, r):
        if '/comu.js' in r.request.url:
            time.sleep(.5)
        return super().respon(r)


def visita(br, B):
    """«des de la teva última visita»: cada regió amb la seva clau, i una imatge que només renova l'est també es nota."""
    vell = {'d': str(VELL), 'km': 1, 'hab': 1}
    pg = obre(br, B, 'index.html', {'dades/actual.json': cas()}, abans="localStorage.setItem('app-xifres-catala',%s);localStorage.setItem('app-xifres',%s);" % (json.dumps(json.dumps(
        {'d': str(VELL), 'km': round(ACTUAL['zones'][TOT]['neu_est_ha'] / 100), 'hab': 31})), json.dumps(json.dumps(dict(vell, d='2020-01-01')))))
    carregada(pg)
    d = pg.p.evaluate("() => [localStorage.getItem('app-xifres-catala'), localStorage.getItem('app-xifres-catala:marca')].map((x) => JSON.parse(x || 'null'))")
    vol = round(7700 / 100 - ACTUAL['zones'][TER]['neu_est_ha'] / 100)
    ok(d[0] and d[0].get('e') == str(NOU) and (d[1] or {}).get('km') == vol and d[1].get('est'), 'la marca diu quant ha canviat l\'est (%d km²), no el total' % vol, d)
    pg.ctx.close()
    pg = obre(br, B, 'andorra/index.html', {})
    pg.p.wait_for_function("() => Object.keys(localStorage).some((k) => /^app-xifres/.test(k))", timeout=30000)
    k = pg.p.evaluate("() => Object.keys(localStorage).filter((k) => /^app-xifres/.test(k))")
    ok('app-xifres' not in k and 'app-xifres-catala' not in k, 'Andorra es desa a part i no es compara amb el Pirineu català', k)
    pg.ctx.close()


def regions(br, B):
    for l in ('ca', 'es', 'en'):
        errors, pre = [], '' if l == 'ca' else l + '/'
        dd = {'arago/dades/est/prova.png': parcials.png((255, 255, 255)), 'arago/dades/actual.json': json.dumps(parcials.cas())}
        s = llegeix('arago/dades/serie.json')
        s['passades'] = {'2026-12-20': 40, str(parcials.D1): 44, str(parcials.D2): 40}
        s['dies'] = [d for d in s['dies'] if d['data'] <= str(parcials.VELL)]
        dd['arago/dades/serie.json'] = json.dumps(s)
        ctx = br.new_context(viewport={'width': 390, 'height': 844}, service_workers='block', locale='ca-ES', timezone_id='Europe/Madrid')
        ctx.add_init_script("try{sessionStorage.setItem('portada-vista','1')}catch(e){}")
        pg = Pagina(br, B, pre + 'arago/index.html', migdia(parcials.ARA), dades=dd, ctx=ctx)
        pg.p.on('pageerror', lambda e: errors.append(str(e)))
        carregada(pg)
        t = text(pg, '.bs-data')
        ok(re.search('aragon[eèé]', t.lower()) and re.search(r'(?<!\d)15(?!\d)', t) and re.search(r'(?<!\d)25(?!\d)', t), l + ': Aragó, l\'última imatge de tot el Pirineu aragonès i la nota', t)
        t = text(pg, '#ra-detall')
        desc = ' '.join(f for f in re.split(r'(?<=\.) ', t) if re.search(r'descart|discard|\b20\b', f, re.I))
        ok(re.search(r'\b20\b', desc) and not re.search(r'\b(23|25)\b', desc), l + ': Aragó, els dies que han donat xifra a una zona no són «descartats»', t)
        ok(not errors, l + ': Aragó sense errors de JavaScript', errors)
        pg.ctx.close()
    # Una regió que cap imatge no veu sencera: la zona que es veu bé a la nova es compara amb la nova
    carpeta, zona, altra = 'catalunya-nord-arieja', 'Cerdanya - Canigó', 'Coserans'
    a, s = llegeix(carpeta + '/dades/actual.json'), llegeix(carpeta + '/dades/serie.json')
    a.pop('est', None)  # la imatge simulada no porta les parcials de producció
    m = a['mapa']
    if not m.get('clara') or not m.get('anterior') or m['clara'].get('fitxer') is None:
        print('  --   sense imatge sencera anterior a %s: no es prova la comparació per zona' % carpeta)
        return
    a['data'] = m['data'] = '2026-12-24'
    m['clara']['data'], m['anterior']['data'] = '2026-12-15', '2026-12-07'
    s['dies'] = [d for d in s['dies'] if d['data'] < '2026-12-07']
    base = json.loads(json.dumps(a['zones']))
    for dia, tot, z, o in (('2026-12-07', 0, 0, 0), ('2026-12-15', 6, 5, 0), ('2026-12-24', 25, 1, 81)):
        zs = json.loads(json.dumps(base))
        zs[TOT]['pct_sense_dades'], zs[zona]['pct_sense_dades'], zs[altra]['pct_sense_dades'] = tot, z, o
        s['dies'].append({'data': dia, 'zones': zs})
    a['zones'] = zs
    pg = obre(br, B, carpeta + '/index.html', {carpeta + '/dades/actual.json': a, carpeta + '/dades/serie.json': s}, ara=migdia(dt.date(2026, 12, 26)))
    carregada(pg)
    for z, dia in ((zona, '24'), (altra, '15')):
        tria(pg, z)
        t = [text(pg, '#comp-et-ara'), text(pg, '#comp-tria-b option')]
        ok(any(re.search(r'\b%s\b' % dia, x) for x in t) and not any(re.search(r'\b%s\b' % ('15' if dia == '24' else '24'), x) for x in t), '%s: «Abans i ara» amb la imatge del %s' % (z, dia), t)
    pg.ctx.close()


def frases():
    """xifra_portada.py: la descripció i la frase escrita a l'HTML."""
    net = lambda t: str(t).replace('\u00a0', ' ')      # noqa: E731
    for l in ('ca', 'es', 'en'):
        est = {'data': str(NOU), 'zones': {TER: {'data': str(NOU), 'km2': 77}}}
        x, n = xifra_portada.textos(dict(AVUI, est=est), l), nota_est.nota({'data': str(VELL), 'est': est}, l)
        ok(net(n['frase']) in net(x['frase']) and net(n['curta']).lower() in net(x['desc']).lower(), l + ": la descripció i la frase escrites porten la nota de l'est", (n, x['frase'], x['desc']))
        x = xifra_portada.textos({k: v for k, v in AVUI.items() if k != 'est'}, l)
        ok(net(n['curta']).lower() not in net(x['desc']).lower() and net(n['frase']) not in net(x['frase']), l + ': sense imatge més nova, la frase de sempre', x)


def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Silenci, directory=ARREL))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    B = 'http://127.0.0.1:%d/' % srv.server_port
    frases()
    with sync_playwright() as pw:
        br = pw.chromium.launch(**({'executable_path': CHROMIUM} if os.path.exists(CHROMIUM) else {}))
        for l in ('ca', 'es', 'en'):
            portada(br, B, l)
            sense(br, B, l)
            ennuvolada(br, B, l)
            giny(br, B, l)
        estacions(br, B)
        raco(br, B)
        visita(br, B)
        regions(br, B)
        br.close()
    print('%d de %d proves bé.' % (sum(res), len(res)))
    return 0 if all(res) else 1


if __name__ == '__main__':
    sys.exit(main())
