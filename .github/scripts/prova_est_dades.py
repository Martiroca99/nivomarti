#!/usr/bin/env python3
"""Clima, Hidrologia, laboratori, Sobre i Premsa, quan les zones de l'est tenen una imatge més nova (actual.est, scripts/est.py).

Amb un cas fabricat (les quatre zones de l'est, 9 dies més noves): a Clima, cada zona porta la mateixa xifra, posició, % i dia que
avui.json (la portada); l'avís, la cota i el màxim la segueixen; «Tot» i l'oest no canvien. Les xifres clau de Sobre i Premsa, l'aigua
de la neu i la frase del laboratori diuen que l'est en té una de més nova. Sense «est», res de nou. En els tres idiomes.

Ús:  python .github/scripts/prova_est_dades.py     (cal playwright)
"""
import datetime as dt, functools, http.server, json, os, re, sys, threading
from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from prova_estats import ACTUAL, ARREL, AVUI, CHROMIUM, Pagina, Silenci, llegeix, migdia  # noqa: E402
sys.path.insert(0, os.path.join(ARREL, 'scripts'))
from serie_s2 import avui_est  # noqa: E402

VELL = dt.date.fromisoformat(ACTUAL['data'])
NOU = VELL + dt.timedelta(days=9)
TOT, OEST = "Tota l'àrea", 'Pallaresa'
# km² nevats (ha), % i cota de cada zona a la imatge fabricada: a Perafita, el màxim de la temporada
EST = {'Perafita - Puigpedrós': (30000, 90, 1500), 'Vessant Nord del Cadí - Moixeró': (2845, 21.3, 2047), 'Ter - Freser': (6641, 15.3, 2158), 'Prepirineu': (5113, 10, 2135)}
HAB = {'ca': "de l'habitual", 'es': 'de lo habitual', 'en': 'of normal'}
MES_NOVA = {'ca': 'més nova', 'es': 'más reciente', 'en': 'newer'}
ANTERIOR = {'ca': "anterior a la imatge de l'est", 'es': 'anterior a la imagen del este', 'en': 'in the east'}
res = []


def ok(be, nom, detall=''):
    res.append(bool(be))
    print(('  bé   ' if be else '  MAL  ') + nom + ('' if be else ' · «%s»' % str(detall)[:500]), flush=True)


def net(s):
    return ' '.join((s or '').split())


def sense_est():
    a = json.loads(json.dumps(ACTUAL))
    a.pop('est', None)
    return a


def cas():
    a = sense_est()
    zz = {}
    for z, (ha, pct, cota) in EST.items():
        zz[z] = json.loads(json.dumps(a['zones'][z]))
        zz[z].update(neu_est_ha=ha, neu_obs_ha=ha, pct_nevat=pct, pct_sense_dades=1.0, cota=cota, cota_text='%d m' % cota, r2=0.99)
    a['est'] = {'data': str(NOU), 'zones': zz, 'mapa': {'data': str(NOU), 'v': str(NOU) + '-prova', 'limits': a['mapa']['limits'], 'capes': a['mapa']['capes']}}
    return a


def aigua():
    """L'aigua a la neu, només fins abans de la imatge fabricada: així la nota «anterior a la imatge» hi ha de ser sempre."""
    d = llegeix('dades/swe_alta.json')
    t = d['temporades'][max(d['temporades'])]
    n = sum(x < str(NOU) for x in t['dies'])
    t['dies'], t['ref_cm'] = t['dies'][:n], t['ref_cm'][:n]
    for z in t['zones'].values():
        z.update({k: v[:n] for k, v in z.items() if isinstance(v, list)})
    return d


def dies_a(t):
    return [d for d in (VELL, NOU) if re.search(r'(?<![\d.,])%d (de )?[a-zç]{3}' % d.day, t, re.I)]


def text(pg, sel):
    return net(pg.p.evaluate('(s) => { const e = document.querySelector(s); return e && !e.hidden ? e.textContent : ""; }', sel))


def tria(pg, sel, z):
    pg.p.evaluate("([s, z]) => { const e = document.getElementById(s); e.value = z; e.dispatchEvent(new Event('change', { bubbles: true })); }", [sel, z])


class Obre:
    def __init__(self, br, B, ruta, ara, a):
        self.pg = Pagina(br, B, ruta, ara, dades={'dades/actual.json': json.dumps(a), 'dades/avui.json': json.dumps(AVUI), 'dades/swe_alta.json': json.dumps(aigua())}, ample=1280)
        self.errors = []
        self.pg.p.on('pageerror', lambda e: self.errors.append(str(e)))

    def __enter__(self):
        return self.pg

    def __exit__(self, tipus, *_):
        if not tipus:
            ok(not self.errors, 'sense errors de JavaScript', self.errors)
        self.pg.ctx.close()


CLIMA = "() => /Sentinel-2/.test(document.getElementById('k-sup-d').textContent) && !/Carregant/.test(document.getElementById('k-swe-d').textContent)"


def clima(br, B, pre, ara, a, zones):
    """{zona: (superfície, detall, aigua, avís, nota del màxim, cotes del gràfic)}, canviant de zona sense recarregar."""
    r = {}
    with Obre(br, B, pre + 'clima.html', ara, a) as pg:
        pg.p.wait_for_function(CLIMA, timeout=30000)
        for z in zones:
            tria(pg, 'c-zona', z)
            pg.p.wait_for_timeout(1200)
            pg.p.evaluate("document.getElementById('g-iso').scrollIntoView()")
            pg.p.wait_for_timeout(1500 if z == zones[0] else 800)     # les xifres pugen soles en carregar
            def llegit():
                cotes = pg.p.evaluate("() => { const g = window.Chart && Chart.getChart('g-iso'), d = g && g.data.datasets.find((x) => x.pointRadius === 3); return d ? d.data.map((p) => p.y) : g ? [] : null; }")
                return [text(pg, s) for s in ('#k-sup', '#k-sup-d', '#k-swe-d', '[data-avis-dada]', '#r-s2')] + [cotes]
            r[z] = llegit()
            for _ in range(20):     # en un servidor lent les xifres encara pugen o el gràfic encara no hi és: es llegeix quan ja no canvia
                pg.p.wait_for_timeout(400)
                abans, r[z] = r[z], llegit()
                if abans == r[z] and r[z][5] is not None:
                    break
    return r


def prova_clima(br, B, l, ara, a, nou):
    pre = '' if l == 'ca' else l + '/'
    zz = [TOT, OEST] + list(EST)
    r, s = clima(br, B, pre, ara, a, zz), clima(br, B, pre, ara, sense_est(), zz)
    for z in EST:
        v, (sup, det, swe, avis, _, cotes) = nou['zones'][z], r[z]
        ok(re.match(r'%d ?km²' % v['km2'], sup), '%s: Clima, %s: els km² de la portada' % (l, z), (sup, v))
        ok(dies_a(det) == [NOU] and (not v['posicio'] or det.startswith(str(v['posicio']['lloc']))), '%s: Clima, %s: la posició i el dia de la seva imatge' % (l, z), (det, v))
        ok(avis == '', '%s: Clima, %s: cap avís de dada vella' % (l, z), avis)
        ok(NOU in dies_a(swe), '%s: Clima, %s: l\'aigua diu que és anterior a la imatge' % (l, z), swe)
        ok(EST[z][2] in cotes, '%s: Clima, %s: la cota de la imatge nova és al gràfic' % (l, z), cotes)
    ok('300' in r['Perafita - Puigpedrós'][4], l + ': Clima, el màxim de Sentinel-2 compta la imatge nova', r['Perafita - Puigpedrós'][4])
    for z in (TOT, OEST):
        ok(r[z][:2] == s[z][:2] and r[z][4:] == s[z][4:] and dies_a(r[z][1]) == [VELL], '%s: Clima, %s: cap xifra canvia' % (l, z), (r[z], s[z]))
    ok(dies_a(r[TOT][3]) == [VELL, NOU] and dies_a(r[OEST][3]) == [VELL], l + ': Clima, l\'avís de «Tot» diu les dues dates; el d\'una zona de l\'oest, la seva', (r[TOT][3], r[OEST][3]))
    ok(ANTERIOR[l] in r[TOT][2] and NOU not in dies_a(r[OEST][2]), l + ': Clima, l\'aigua de «Tot» diu que és anterior a la imatge de l\'est; la de l\'oest, res', (r[TOT][2], r[OEST][2]))
    ok(not any(NOU in dies_a(' · '.join(x[1:4])) for x in s.values()), l + ': Clima sense «est», res de nou', s)


def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Silenci, directory=ARREL))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    B = 'http://127.0.0.1:%d/' % srv.server_port
    ara, a = migdia(NOU + dt.timedelta(days=4)), cas()
    nou = avui_est(a, llegeix('dades/serie.json')['dies'])
    km = AVUI['zones'][TOT]['km2']
    with sync_playwright() as pw:
        br = pw.chromium.launch(**({'executable_path': CHROMIUM} if os.path.exists(CHROMIUM) else {}))
        for l in ('ca', 'es', 'en'):
            pre = '' if l == 'ca' else l + '/'
            prova_clima(br, B, l, ara, a, nou)
            for x, hi_es in ((a, True), (sense_est(), False)):
                q = l + (': ' if hi_es else ', sense «est»: ')
                for f in ('sobre', 'premsa'):
                    with Obre(br, B, pre + f + '.html', ara, x) as pg:
                        # avui.json és qui porta la xifra: el bloc «est» hi és o no, com a actual.json
                        av = {k: v for k, v in AVUI.items() if k != 'est'}
                        if hi_es:
                            av['est'] = nou
                        pg.p.route('**/dades/avui.json*', lambda r, _q, av=av: r.fulfill(body=json.dumps(av), content_type='application/json'))
                        pg.p.reload()
                        pg.p.wait_for_function("() => /\\d{4}/.test(document.getElementById('px-data').textContent)")
                        t = net(pg.p.evaluate("() => document.getElementById('px-km2').closest('.xifra').textContent"))
                        ok(str(km) in re.sub(r'[.,](?=\d{3})', '', t) and dies_a(t) == ([VELL, NOU] if hi_es else [VELL]) and (MES_NOVA[l] in t) == hi_es
                           and re.search('tot el Pirineu|todo el Pirineo|whole Catalan', t), q + f + ': de quina imatge és el total, i si l\'est en té una de més nova', t)
                with Obre(br, B, pre + 'hidrologia.html', ara, x) as pg:
                    pg.p.wait_for_function("() => /\\d/.test(document.getElementById('k-anom').textContent) && /\\d/.test(document.getElementById('n-barres').textContent)")
                    for s in ('#k-alta-d', '#n-barres'):
                        ok((ANTERIOR[l] in text(pg, s)) == hi_es, q + 'Hidrologia, l\'aigua de «Tot» i la imatge de l\'est (%s)' % s, text(pg, s))
                    tria(pg, 'h-zona', OEST)
                    pg.p.wait_for_timeout(1000)
                    ok(ANTERIOR[l] not in text(pg, '#k-alta-d') and NOU not in dies_a(text(pg, '[data-avis-dada]')), q + 'Hidrologia, l\'oest no en parla', text(pg, '#k-alta-d'))
                with Obre(br, B, pre + 'laboratori.html', ara, x) as pg:
                    pg.p.wait_for_function("(k) => document.getElementById('s-frase').textContent.replace(/[.,](?=\\d{3})/g, '').includes(k)", arg=str(km))
                    t = text(pg, '#s-frase')
                    ok((MES_NOVA[l] in t) == hi_es and (not hi_es or dies_a(t)[:1] == [VELL]) and HAB[l] in t, q + 'el laboratori, la frase de «Tot»', t)
                # «Gruix per cota»: el dia és l'últim que mesuren les estacions, a totes les zones; al detall, la imatge de satèl·lit
                # més propera, que a l'est (només a les seves zones) és la més nova
                with Obre(br, B, pre + 'laboratori.html#m=g', ara, x) as pg:
                    IM = '() => { const e = document.getElementById("g-imatge"), m = document.getElementById("mode-g"); return /\\d/.test(e.textContent) && !m.querySelector(".lab-espera"); }'
                    d = lambda: (pg.p.wait_for_function(IM, timeout=30000), [pg.p.evaluate("() => document.getElementById('g-dia').value"), dies_a(text(pg, '#g-imatge'))])[1]
                    i = lambda z: str((llegeix('dades/serie.json')['zones']).index(z))
                    r = [d()]
                    for z in ('Ter - Freser', OEST):
                        tria(pg, 'g-zona', i(z))
                        pg.p.wait_for_timeout(300)
                        r.append(d())
                    ahir = str((ara - dt.timedelta(days=1)).date())
                    ok([y[0] for y in r] == [ahir] * 3 and [y[1] for y in r] == [[VELL], [NOU if hi_es else VELL], [VELL]], q + 'el laboratori, el dia de les estacions i la imatge de cada zona', r)
        br.close()
    print('%d de %d proves bé.' % (sum(res), len(res)))
    return 0 if all(res) else 1


if __name__ == '__main__':
    sys.exit(main())
