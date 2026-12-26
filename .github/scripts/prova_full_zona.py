#!/usr/bin/env python3
"""Full «Com va l'hivern» de cada zona (panell.html?zona=…, full-zona.js).

Comprova que:
  - les xifres d'avui són les de la fitxa de zona de la portada i les d'avui.json (km², % nevat, posició i % de l'habitual);
  - el «mes a mes» i les barres del mateix dia són els que surten de recalcular-ho a part amb scripts/serie_s2.py;
  - l'A4 no desborda mai: avui, al maig (set mesos, deu temporades) amb l'avís de dada vella, i amb la zona tapada;
  - al mòbil no hi ha desplaçament horitzontal, i la imatge per compartir es fa (1080 × 1350);
  - en ca, es i en no hi ha «undefined», «NaN» ni «null».

Ús:  python .github/scripts/prova_full_zona.py      (cal: pip install playwright pillow && playwright install chromium)
"""
import datetime as dt, functools, http.server, json, os, sys, threading

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'scripts'))
import serie_s2
from prova_estats import ACTUAL, ARREL, AVUI, CHROMIUM, FA3, Pagina, Silenci, llegeix, migdia

TOT = "Tota l'àrea"
SLUGS = {'aran': 'Aran - Franja Nord de la Pallaresa', 'ribagorcana': 'Ribagorçana - Vall Fosca', 'pallaresa': 'Pallaresa', 'perafita': 'Perafita - Puigpedrós',
         'cadi': 'Vessant Nord del Cadí - Moixeró', 'ter-freser': 'Ter - Freser', 'prepirineu': 'Prepirineu', 'tot': TOT}
XEMA = [{'codi_estacio': 'Z%d' % i, 'nom_estacio': 'Estació de prova amb nom llarg %d' % i, 'altitud': str(2000 + i), 'latitud': '42.70', 'longitud': '0.95'} for i in range(6)]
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


def full(br, B, slug, l, ara, dades=None, ample=1280):
    d = {'nzvn-apee': lectures(ara), 'yqwd-vj5e': json.dumps(XEMA), 'dades/actual.json': json.dumps(ACTUAL)}     # ACTUAL, sense les zones de l'est (prova_est_web.py)
    d.update(dades or {})
    pg = Pagina(br, B, 'panell.html?zona=%s&idioma=%s' % (slug, l), ara, dades=d, ample=ample)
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
    h = serie_s2.habitual(dies, ACTUAL['data'], z, 100)
    return files, [text_km(v) for _, v in sorted(h['altres'].items())] + [text_km(h['valor'])] if h else []


def cap(pg, nom):
    """Cap bloc no trepitja el de sota, ni surt del full, a la pantalla i imprès."""
    for mitja in ('screen', 'print'):
        pg.p.emulate_media(media=mitja)
        if mitja == 'print':      # l'amplada útil de l'A4 amb marges de 8 mm
            pg.p.set_viewport_size({'width': 733, 'height': 1060})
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
            cap(pg, slug)
            pg.ctx.close()
        ini.ctx.close()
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
