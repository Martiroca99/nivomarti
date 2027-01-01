"""Prova del perill d'allaus: el grau i la vigència que ensenya el web, i els avisos al mòbil, amb butlletins de l'ICGC.

Cada cas és un butlletí (graus, dates i frase oficial) i un dia simulat, i es mira què diuen la portada, A la muntanya,
una ruta i el panell. També es comprova scripts/avisos.py, i que sw.js no obri mai una pàgina d'un altre web.
No surt mai a internet: tot el que no és nostre es talla.

python3 .github/scripts/prova_bpa.py   (cal: pip install playwright && playwright install chromium)
"""
import functools
import http.server
import json
import os
import re
import sys
import threading

from playwright.sync_api import sync_playwright

ARREL = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.join(ARREL, 'scripts'))
import avisos as A  # noqa: E402

NOMS = [z[0] for z in A.ZONES]
CURT = dict(zip(['aran', 'riba', 'pall', 'pera', 'cadi', 'ter', 'pre'], NOMS))
errors = []


def mira(nom, val, esperat):
    ok = esperat(val) if callable(esperat) else val == esperat
    print(('ok    ' if ok else 'ERROR ') + nom + ('' if ok else ': ' + repr(val)[:300]), flush=True)
    if not ok:
        errors.append(nom)


def butlleti(del_dia, fins, zones):
    """zones: {clau curta: (primari, secundari, frase)}; les que no hi són, sense grau."""
    return [{'nom_zona': nom, 'databutlleti': del_dia, 'datavalidesabutlleti': fins, 'problems': [],
             'grau_perill_primari': zones.get(k, (None,))[0], 'grau_perill_secundari': (zones.get(k) or (None, None))[1],
             'perill_text': (zones.get(k) or (None, None, ''))[2]} for k, nom in CURT.items()]


# Graus i frases reals (bpa.icgc.cat); les zones que no es fan servir a la prova queden sense grau
PER_DIA = butlleti('2026-12-19', '2026-12-21', {'aran': ('2', '3', 'MODERAT (2), diumenge.\nMARCAT (3), per dilluns')})
PER_ALTITUD = butlleti('2026-02-07', '2026-02-09', {
    'aran': ('3', '2', 'MARCAT (3), per damunt dels 2.000 m.\nMODERAT (2), a la resta.'),
    'riba': ('2', '3', 'Moderat (2) per sota 2400 m,\nMarcat (3) per sobre'), 'pall': ('2', '3', 'Moderat (2) per sota 2400 m,\nMarcat (3) per sobre')})
PER_HORA = butlleti('2026-01-18', '2026-01-19', {'cadi': ('3', '4', 'MARCAT (3) fins al migdia,\nFORT (4) a partir de migdia'),
                                                 'ter': ('3', '4', 'MARCAT (3) fins al migdia,\nFORT (4) a partir de migdia')})
ANY_NOU = butlleti('2026-12-31', '2027-01-01', {'aran': ('3', None, 'MARCAT (3)')})
SIMPLE = butlleti('2026-01-10', '2026-01-12', {'aran': ('4', None, 'FORT (4).'), 'riba': ('3', None, 'MARCAT (3)'), 'pre': ('2', None, 'MODERAT (2).')})


# ---------- 1. scripts/avisos.py ----------
def avisa(b, dia, estat):
    class Ara(A.dt.datetime):
        @classmethod
        def now(cls, tz=None):
            return cls.fromisoformat(dia + 'T09:00:00').replace(tzinfo=tz)
    vell, A.dt.datetime, A.baixa = (A.dt.datetime, A.baixa), Ara, lambda u: b
    try:
        return [a for a in A.avisos(estat, None) if a['tipus'] == 'allaus']
    finally:
        A.dt.datetime, A.baixa = vell


def estat0(**z):
    zones = {n: 0 for n in NOMS}
    zones.update({CURT[k]: v for k, v in z.items()})
    return {'enviats': {}, 'bpa': {'data': '2026-01-01', 'grau': max(zones.values()), 'zones': zones}}


e = estat0()
r = avisa(PER_DIA, '2026-12-21', e)
mira('avís: 2 diumenge i 3 dilluns avisa de grau 3', [a['titol']['ca'] for a in r], ["Perill d'allaus marcat (3)"])
mira('avís: el mateix butlletí no es repeteix', avisa(PER_DIA, '2026-12-21', e), [])
r = avisa(PER_ALTITUD, '2026-02-08', estat0(aran=3))
mira('avís: l\'Aran ja era a 3 i pugen dues zones més', [a['text']['ca'] for a in r], lambda v: len(v) == 1 and 'Ribagorçana' in v[0] and 'Pallaresa' in v[0] and 'Aran' not in v[0])
r = avisa(SIMPLE, '2026-01-11', estat0(aran=2, riba=2))
mira('avís: una zona a 4 i una altra a 3', [(a['prioritat'], a['text']['ca']) for a in r],
     lambda v: len(v) == 1 and v[0][0] == 4 and 'de grau 2 (moderat) a grau 4 (fort) a l\'Aran' in v[0][1] and 'També puja a grau 3 (marcat) a la Ribagorçana' in v[0][1])
e = estat0(aran=3)
abans = json.dumps(e['bpa'], sort_keys=True)
mira('avís: un butlletí caducat no avisa', avisa(PER_DIA, '2026-12-23', e), [])
mira('avís: un butlletí caducat no toca l\'estat', json.dumps(e['bpa'], sort_keys=True), abans)
e = {'enviats': {}, 'bpa': {'data': '2026-12-21', 'grau': 3, 'abans': 2}}          # l'estat d'abans, sense graus per zona
mira('avís: l\'estat antic no fa repetir l\'avís', avisa(PER_DIA, '2026-12-21', e), [])


# El Geoíndex de l'ICGC, en la llengua de cada pàgina: les traduïdes no poden enviar a la pàgina en català
GEO_CA = '/ca/Eines-i-visors/Visors/Visualitzadors-Geoindex'
mira('Geoíndex: cap pàgina en castellà o anglès enllaça amb la catalana', [os.path.relpath(os.path.join(d, f), ARREL) for i in ('es', 'en') for d, _, fs in os.walk(os.path.join(ARREL, i))
     for f in fs if f.endswith('.html') and GEO_CA in open(os.path.join(d, f), encoding='utf-8').read()][:5], [])
mira('Geoíndex: els scripts fan servir window.URL_GEOINDEX', [f for f in sorted(os.listdir(ARREL)) if f.endswith('.js') and f != 'comu.js' and GEO_CA in open(os.path.join(ARREL, f), encoding='utf-8').read()], [])


# ---------- 2. Pàgines ----------
class Silenci(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Silenci, directory=ARREL))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:%d/' % srv.server_port


def text(p, sel):
    return re.sub(r'\s+', ' ', p.locator(sel).first.inner_text()).strip()


with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None)

    def obre(pag, b, dia, llest, sel, fes=None):
        ctx = br.new_context(viewport={'width': 390, 'height': 844}, service_workers='block', timezone_id='Europe/Madrid')
        ctx.add_init_script("try { sessionStorage.setItem('portada-vista', '1'); localStorage.setItem('app-avis', 'no'); } catch (e) {}")

        def ruta(rt):
            u = rt.request.url
            if u.startswith(BASE):
                return rt.continue_()
            if 'bpa.icgc.cat/api' in u:
                return rt.fulfill(json=b, headers={'Access-Control-Allow-Origin': '*'})
            return rt.abort()
        ctx.route('**/*', ruta)
        p = ctx.new_page()
        p.clock.set_fixed_time(dia + 'T09:00:00+01:00')
        try:
            p.goto(BASE + pag, wait_until='load', timeout=45000)
            p.wait_for_function(llest, timeout=20000)
            if fes:
                return fes(ctx, p)
            return text(p, sel)
        except Exception as ex:  # noqa: BLE001
            return 'no carrega: ' + str(ex).splitlines()[0][:150]
        finally:
            ctx.close()

    PORTADA = ("() => { const v = document.querySelector('#rd-allaus .rd-v'); return v && v.textContent.trim() && !document.querySelector('#rd-allaus.esq-k'); }", '#rd-allaus')
    FITXA = ("() => { const v = document.getElementById('k-bpa').textContent.trim(); return v && v !== '…' && (v !== '–' || /bpa/.test(document.getElementById('k-bpa-d').textContent)); }", '.xifra:has(#k-bpa)')
    RUTA = ("() => { const v = document.querySelector('#rt-bpa .valor').textContent.trim(); return v && (v !== '–' || /bpa/.test(document.querySelector('#rt-bpa .detall').textContent)); }", '#rt-bpa')
    PANELL = ("() => { const v = document.querySelector('.k-allaus'), d = document.querySelector('.k-allaus-d'); return v && !/…/.test(v.textContent) && d && d.textContent.trim(); }", '.k-allaus')
    EMES = 'Butlletí de l\'ICGC emès el 19 de desembre, vàlid fins al 21.'       # el grau, sempre amb la data del butlletí
    te = lambda *t: (lambda v: all(x in v for x in t))
    mira('portada: segon dia, grau 3', obre('index.html', PER_DIA, '2026-12-21', *PORTADA), te('3', 'marcat', 'Aran'))
    mira('portada: butlletí caducat, sense grau', obre('index.html', PER_DIA, '2026-12-23', *PORTADA), lambda v: 'caducar el 21 de desembre' in v and 'marcat' not in v)
    mira('portada: caducat per Cap d\'Any', obre('index.html', ANY_NOU, '2027-01-02', *PORTADA), te("va caducar l'1 de gener"))
    mira('fitxa: caducat per Cap d\'Any', obre('muntanya.html#pica-estats', ANY_NOU, '2027-01-02', *FITXA), te("va caducar l'1 de gener"))
    mira('portada en anglès: caducat', obre('en/index.html', PER_DIA, '2026-12-23', *PORTADA), te('expired on 21 December'))
    mira('portada: una sola zona sense dades, en singular', obre('index.html', SIMPLE[:-1], '2026-01-11', *PORTADA), te("falten dades d'1 zona"))
    mira('portada en castellà: una zona sense dades', obre('es/index.html', SIMPLE[:-1], '2026-01-11', *PORTADA), te('faltan datos de 1 zona'))
    mira('portada en anglès: una zona sense dades', obre('en/index.html', SIMPLE[:-1], '2026-01-11', *PORTADA), te('no data for 1 zone'))
    mira('portada: la resta de zones, sense grau', obre('index.html', PER_DIA, '2026-12-21', *PORTADA), te('la resta, sense grau'))
    mira('portada: grau 4 a partir de migdia', obre('index.html', PER_HORA, '2026-01-18', *PORTADA), te('4', 'fort'))
    mira('fitxa: 3 per sobre de 2.400 m, amb la frase oficial', obre('muntanya.html#pica-estats', PER_ALTITUD, '2026-02-08', *FITXA),
         te('3', 'Marcat', 'per damunt dels 2.000 m'))
    mira('fitxa: butlletí caducat, sense grau', obre('muntanya.html#pica-estats', PER_DIA, '2026-12-23', *FITXA), lambda v: 'va caducar el 21 de desembre' in v and 'Marcat' not in v and 'Moderat' not in v)
    mira('fitxa en castellà: caducat', obre('es/muntanya.html#pica-estats', PER_DIA, '2026-12-23', *FITXA), te('caducó el 21 de diciembre'))

    # El grau no pot comptar de 0 a 3 en aparèixer (comu.js anima les altres xifres): s'apunta tot el que s'hi arriba a llegir
    def compta(ctx, p):
        p.evaluate("""() => { window.vist = []; window.scrollTo(0, 5); window.dispatchEvent(new Event('scroll'));
          setInterval(() => { const e = document.querySelector('#k-bpa .m-grau'); if (e && !vist.includes(e.textContent)) { vist.push(e.textContent); } }, 5); }""")
        p.wait_for_timeout(200)
        p.evaluate("() => { location.hash = '#pica-estats'; }")
        p.wait_for_selector('#k-bpa .m-grau', timeout=15000)
        p.evaluate("() => document.getElementById('k-bpa').scrollIntoView({ block: 'center' })")
        p.wait_for_timeout(1500)
        return ' '.join(p.evaluate('() => vist'))
    mira('fitxa: el grau surt directament, sense comptar', obre('muntanya.html', PER_DIA, '2026-12-21', '() => window.Bpa', 'body', fes=compta), '3')
    mira('ruta: segon dia, grau 3 i la frase oficial', obre('rutes/mauberme-bagergue.html', PER_DIA, '2026-12-21', *RUTA), te('3', 'Marcat', 'per dilluns', EMES))
    mira('ruta en castellà: de quin butlletí és', obre('es/rutes/mauberme-bagergue.html', PER_DIA, '2026-12-21', *RUTA), te('Boletín del ICGC emitido el 19 de diciembre, válido hasta el 21.'))
    mira('ruta en anglès: de quin butlletí és', obre('en/rutes/mauberme-bagergue.html', PER_DIA, '2026-12-21', *RUTA), te('ICGC bulletin issued on 19 December, valid until 21 December.'))
    mira('ruta: butlletí caducat', obre('rutes/mauberme-bagergue.html', PER_DIA, '2026-12-23', *RUTA), te('va caducar el 21 de desembre'))
    mira('panell: segon dia, grau 3', obre('panell.html', PER_DIA, '2026-12-21', *PANELL), te('3', 'arcat'))
    mira('panell: butlletí caducat', obre('panell.html', PER_DIA, '2026-12-23', *PANELL), '–')

    def repren(ctx, p):
        # L'API continua responent amb el butlletí d'ahir. El grau anterior s'ha de retirar
        # immediatament i canviar de zona no l'ha de recuperar de la memòria de la pàgina.
        abans = text(p, '#rd-allaus .rd-grau')
        p.clock.set_fixed_time('2026-12-22T09:00:00+01:00')
        retirat = p.evaluate("""() => {
          window.dispatchEvent(new PageTransitionEvent('pageshow', {persisted:true}));
          return !document.querySelector('#rd-allaus .rd-grau');
        }""")
        p.wait_for_function("() => document.getElementById('rd-allaus').textContent.includes('caducar')", timeout=10000)
        p.select_option('#sel-zona', CURT['aran'])
        return (abans, retirat, p.locator('#rd-allaus .rd-grau').count(),
                'caducar el 21 de desembre' in text(p, '#rd-allaus'), p.locator('#rd-allaus').get_attribute('href'))

    mira('portada: en reprendre la pestanya, el grau caducat desapareix i no torna en triar una zona',
         obre('index.html', PER_DIA, '2026-12-21', *PORTADA, fes=repren), ('3', True, 0, True, 'https://bpa.icgc.cat/'))

    # L'assistent («Demà»), el planificador de rutes i el full de sortida que en surt
    def dema(ctx, p):
        p.locator('#as-dies [data-k="1"]').click()
        p.wait_for_function("() => { const v = document.getElementById('k-bpa').textContent.trim(); return v && v !== '…'; }", timeout=15000)
        return text(p, FITXA[1])

    def planifica(ctx, p):
        p.evaluate("document.getElementById('ruta-exemple').click()")
        p.wait_for_function("() => document.querySelectorAll('.ruta-bpa-z').length", timeout=20000)
        return p.locator('#ruta-bpa').text_content()

    mira('assistent: diumenge per a demà dilluns, grau 3', obre('muntanya.html#pica-estats', PER_DIA, '2026-12-20', *FITXA, fes=dema), te('3', 'Marcat', 'per dilluns'))
    mira('assistent: demà el butlletí ja no hi arriba', obre('muntanya.html#pica-estats', PER_DIA, '2026-12-21', *FITXA, fes=dema), lambda v: 'grau 3' in v or 'publica' in v.lower() or 'surt' in v.lower())
    mira('planificador (Núria): grau 4 al Ter-Freser', obre('muntanya.html', PER_HORA, '2026-01-18', '() => window.Bpa && document.getElementById("ruta-exemple")', '#ruta-bpa', fes=planifica), te('4', 'fort', 'emès el 18 de gener, vàlid fins al 19.', 'a partir de migdia'))
    mira('planificador: butlletí caducat', obre('muntanya.html', PER_HORA, '2026-01-20', '() => window.Bpa && document.getElementById("ruta-exemple")', '#ruta-bpa', fes=planifica), lambda v: 'va caducar el 19 de gener' in v and 'fort' not in v)

    def full(b, dia):
        d = {'v': 1, 'nom': 'Prova', 'data': '2026-12-15', 'dist': 2000, 'puja': 300, 'baixa': 0, 'min': 1900, 'max': 2200, 'neu': 1, 'clapes': 0, 'sense': 0,
             'nuvol': 0, 'fora': 0, 'dret': 0, 'dretNeu': 0, 'zones': [CURT['aran']], 'calca': None, 'trams': [], 'pend': None, 'mapa': None,
             'm': [[42.70 + i * .001, .95, 1900 + 10 * i, 0, 10, 60 * i] for i in range(30)]}

        def fes(ctx, p):
            p.evaluate("d => localStorage.setItem('full-sortida', d)", json.dumps(d))
            p.goto(BASE + 'full-sortida.html?idioma=ca', wait_until='load')
            p.wait_for_selector('#bpa .bpa-z', timeout=15000)
            return text(p, '#bpa')
        return obre('offline.html', b, dia, '() => true', 'body', fes=fes)
    mira('full de sortida: segon dia, grau 3', full(PER_DIA, '2026-12-21'), te('3', 'per dilluns', EMES))
    mira('full de sortida: butlletí caducat', full(PER_DIA, '2026-12-23'), lambda v: 'va caducar el 21 de desembre' in v and 'arcat' not in v and 'emès' not in v)

    # Fora de les zones de l'ICGC: el butlletí oficial de cada territori, i cap grau (ni cap «butlletí de l'ICGC desat»)
    def full_fora(zones, fora, idioma='ca'):
        d = {'v': 1, 'nom': 'Prova', 'data': '2026-12-15', 'dist': 2000, 'puja': 300, 'baixa': 0, 'min': 1900, 'max': 2200, 'neu': 1, 'clapes': 0, 'sense': 0,
             'nuvol': 0, 'fora': 0, 'dret': 0, 'dretNeu': 0, 'zones': zones, 'foraZona': fora, 'calca': None, 'trams': [], 'pend': None, 'mapa': None,
             'm': [[42.70 + i * .001, .95, 1900 + 10 * i, 0, 10, 60 * i] for i in range(30)]}

        def fes(ctx, p):
            p.evaluate("d => localStorage.setItem('full-sortida', d)", json.dumps(d))
            p.goto(BASE + 'full-sortida.html?idioma=' + idioma, wait_until='load')
            p.wait_for_selector('#bpa .bpa-z, #bpa .cap-tram', timeout=15000)
            return text(p, '#bpa')
        return obre('offline.html', PER_DIA, '2026-12-21', '() => true', 'body', fes=fes)
    mira('full de sortida: tram fora de les zones', full_fora([CURT['aran']], 1040), te('1,04 km', 'el grau no hi val', 'meteo.ad', 'Météo-France', 'AEMET (Aragó)'))
    mira('full de sortida en anglès: tram fora', full_fora([CURT['aran']], 1040, 'en'), te('the level does not apply there', 'AEMET (Aragon)'))
    mira('full de sortida: tota la ruta fora', full_fora([], 2000), lambda v: 'AEMET (Aragó)' in v and 'arcat' not in v)

    def gpx(*punts):
        return {'name': 'prova.gpx', 'mimeType': 'application/gpx+xml', 'buffer': ('<?xml version="1.0"?><gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>Prova</name><trkseg>'
                + ''.join('<trkpt lat="%.5f" lon="%.5f"/>' % p for p in punts) + '</trkseg></trk></gpx>').encode()}
    recta = lambda a, b, n=40: [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for i in range(n + 1)]

    def importa(*punts):
        def fes(ctx, p):
            p.set_input_files('#ruta-fitxer', gpx(*punts))
            p.wait_for_function("() => /meteo\\.ad/.test(document.getElementById('ruta-bpa').innerHTML)", timeout=25000)
            p.set_viewport_size({'width': 320, 'height': 700})     # amb la pantalla més estreta, el paràgraf passa de 3 línies
            p.evaluate("() => document.getElementById('ruta-trams').scrollIntoView()")
            p.wait_for_timeout(1500)
            enllacos = p.evaluate("() => [...document.querySelectorAll('#ruta-bpa a')].map(a => a.textContent + '=' + a.href).join(' ')")
            # Només la classe del mateix paràgraf: el del costat (la data del butlletí) sí que es pot plegar si no hi cap
            plec = p.evaluate("() => [...document.querySelectorAll('#ruta-trams p.peu, .ruta-bpa-fora')].map(e => e.className + ' ' + e.textContent).join(' | ')")
            return p.locator('#ruta-bpa').text_content() + ' ## ' + enllacos + ' ## ' + plec
        return fes
    AEMET = 'https://www.aemet.es/es/eltiempo/prediccion/montana/boletin_peligro_aludes'
    ULLDETER, FRANCA = (42.4200, 2.2330), (42.4550, 2.2450)
    ENTRADA = '() => window.Bpa && document.getElementById("ruta-fitxer")'
    for idi, frase in (('', 'el grau de sobre no hi val'), ('es/', 'el grado de arriba no vale allí'), ('en/', 'the level above does not apply there')):
        r = obre(idi + 'muntanya.html', PER_HORA, '2026-01-18', ENTRADA, '#ruta-bpa', fes=importa(*recta(ULLDETER, FRANCA)))
        mira('planificador (%s): ruta que passa a França' % (idi or 'ca'), r, te(frase, 'AEMET', AEMET, 'meteofrance.com'))
        mira('planificador (%s): el límit del relleu i l\'avís de fora de zona no queden plegats' % (idi or 'ca'), r.split(' ## ')[-1],
             lambda v: re.search('una allau pot venir|un alud puede venir|an avalanche can come', v) and 'pl-tallat' not in v)
    mira('planificador: ruta tota a França', obre('muntanya.html', PER_HORA, '2026-01-18', ENTRADA, '#ruta-bpa', fes=importa(*recta((42.4700, 2.2450), (42.4900, 2.2500)))),
         lambda v: 'queda fora de les zones del butlletí' in v and AEMET in v and 'fort' not in v)
    mira('fitxa: lloc de l\'Aragó, sense grau i amb la font d\'allà', obre('muntanya.html#punt=42.6320,0.6500', PER_DIA, '2026-12-21', FITXA[0].replace('/bpa/', '/BPA/'), '#f-bpa',
         fes=lambda ctx, p: p.locator('#f-bpa').inner_html()), te('no en donem cap grau', AEMET, 'Aragó (AEMET)'))

    # Sortida desada: si no se'n va desar cap butlletí, no es diu que n'hi ha un de l'ICGC desat ni que ha caducat
    def desada(html, fins, dia='2026-12-21'):
        e = {'v': 2, 'id': 'prova', 'tipus': 'ruta', 'nom': 'Prova', 'desat': '2026-12-21T08:00:00Z', 'bpaFins': fins, 'bbox': [[42.4, 2.2], [42.5, 2.3]], 'mapa': None,
             'punts': [[42.42, 2.23, 2200, 1, 10, 0], [42.45, 2.24, 2400, 1, 10, 3400]], 'calca': None, 'recta': 0, 'trams': [], 'avisos': [], 'xifres': [], 'tramsHtml': '', 'bpa': html}

        def fes(ctx, p):
            p.evaluate("d => localStorage.setItem('sortides', d)", json.dumps([e]))
            p.goto(BASE + 'sortida.html#prova', wait_until='load')
            p.wait_for_selector('.ruta-bpa', state='attached', timeout=15000)
            return p.locator('.ruta-bpa').first.text_content()
        return obre('offline.html', PER_DIA, dia, '() => true', 'body', fes=fes)
    FORA = '<p><span>Aquesta ruta queda fora de les zones del butlletí de l\'ICGC.</span> <a href="https://www.meteo.ad/estatneu">Andorra (meteo.ad)</a></p>'
    zona = lambda g: '<div class="ruta-bpa-z"><span class="num">%s</span><span><b>Ter-Freser</b></span></div>' % g
    for dia in ('2026-12-21', '2026-12-24'):
        mira('sortida desada fora de les zones (%s)' % dia, desada(FORA, None, dia), lambda v: 'fora de les zones' in v and 'desat' not in v and 'caduc' not in v)
    mira('sortida desada sense butlletí', desada(zona('–'), None), lambda v: 'No s\'hi va desar cap butlletí' in v and 'ICGC desat' not in v)
    mira('sortida desada amb butlletí', desada(zona('3'), '2026-12-22'), te('3', 'Butlletí de l\'ICGC desat', 'vàlid fins'))
    mira('sortida desada, butlletí caducat', desada(zona('3'), '2026-12-22', '2026-12-24'), lambda v: 'va caducar' in v and 'Ter-Freser' not in v)

    # ---------- 3. sw.js: un avís només pot obrir pàgines nostres ----------
    p = br.new_page()
    codi = re.search(r'function propi\(.*?\n}\n', open(os.path.join(ARREL, 'sw.js'), encoding='utf-8').read(), re.S).group(0)
    p.goto(BASE + 'offline.html')
    prova = lambda u: p.evaluate('u => { ' + codi + "; return propi(u, 'DEFECTE'); }", u)
    mira('avís: enllaç nostre', prova(BASE + 'muntanya.html#allaus'), BASE + 'muntanya.html#allaus')
    for u in ['https://exemple.org/', '//exemple.org/x', 'javascript:alert(1)', 'data:text/html,x', BASE.rstrip('/') + '@exemple.org/']:
        mira('avís: enllaç de fora blocat, ' + u.split(str(srv.server_port))[-1], prova(u), 'DEFECTE')
    br.close()
srv.shutdown()
print('%d errors' % len(errors))
sys.exit(1 if errors else 0)
