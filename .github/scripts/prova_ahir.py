"""«Des d'ahir…», la frase que obre «Avui al Pirineu» a la portada: diu el que ha canviat i no diu mai res que no se sàpiga.

Cada cas és un dia simulat (imatge de Sentinel-2, lectures de gruix de la XEMA i butlletins d'allaus d'ahir i d'avui) i es mira
la frase sencera, o que no surti: un canvi de cada mena, cap canvi, un sensor que va amunt i avall, una lectura solta, un grau
que depèn del dia, una font caiguda i una zona triada. No surt mai a internet: tot el que no és nostre es talla.

python3 .github/scripts/prova_ahir.py   (cal: pip install playwright && playwright install chromium)
"""
import datetime as dt
import functools
import http.server
import json
import os
import re
import sys
import threading
import urllib.parse
from zoneinfo import ZoneInfo

from playwright.sync_api import sync_playwright

ARREL = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
ARA = dt.datetime.now(dt.timezone.utc)
AVUI = ARA.astimezone(ZoneInfo('Europe/Madrid')).date()
ARAN, RIBA, PALL, PERA, CADI, TER, PRE = ZONES = [
    'Aran - Franja Nord de la Pallaresa', 'Ribagorçana - Vall Fosca', 'Pallaresa', 'Perafita - Puigpedrós', 'Vessant Nord del Cadí - Moixeró', 'Ter - Freser', 'Prepirineu']
# Nom, latitud, longitud: dues a l'Aran, una a la Ribagorçana i dues al Ter-Freser (coordenades de les estacions de debò)
ESTACIONS = {'Z1': ('Bonaigua (2.262 m)', 42.6697, 0.9883), 'ZC': ('Sasseuva (2.226 m)', 42.7750, 0.7311), 'Z2': ('Boí (2.537 m)', 42.4655, 0.8713),
             'ZE': ('Ulldeter (2.413 m)', 42.4201, 2.2526), 'DG': ('Núria (1.971 m)', 42.3979, 2.1539)}
MESOS = ['de gener', 'de febrer', 'de març', "d'abril", 'de maig', 'de juny', 'de juliol', "d'agost", 'de setembre', "d'octubre", 'de novembre', 'de desembre']


def dia(n):
    return str(AVUI - dt.timedelta(n))


def del_dia(iso):
    d = dt.date.fromisoformat(iso)
    return ("de l'" if d.day in (1, 11) else 'del ') + f'{d.day} {MESOS[d.month - 1]}'


def lectures(canvis, soroll=(), solta=None, dies=10):
    """Mitja hora a mitja hora des de fa 10 dies: 60 cm fins fa 12 hores i, després, 60 + el canvi de cada estació."""
    r = []
    for codi in ESTACIONS:
        for k in range(48 * dies, 0, -1):
            t = ARA - dt.timedelta(minutes=30 * k)
            v = 60 + (canvis.get(codi, 0) if k < 24 else 0)
            if codi in soroll and k < 24 and k % 4 < 2:
                v += 15
            if codi == solta and k == 1:
                v += 9
            r.append({'codi_estacio': codi, 'valor_lectura': str(v), 'data_lectura': t.strftime('%Y-%m-%dT%H:%M:%S.000'), 'codi_estat': ' '})
    return r


def butlleti(fa, graus, frases=None, dura=1):
    return [{'nom_zona': z, 'databutlleti': dia(fa), 'datavalidesabutlleti': dia(fa - dura), 'problems': [],
             'grau_perill_primari': str(g[0] if isinstance(g, tuple) else g), 'grau_perill_secundari': str(g[1]) if isinstance(g, tuple) else None,
             'perill_text': (frases or {}).get(z, 'Plaques de vent.')} for z, g in zip(ZONES, graus)]


# Graus reals del 21 i del 22-12-2026: tres zones pugen de feble a moderat
DIA21, DIA22 = [3, (2, 1), (2, 1), 1, 1, 1, 1], [3, (2, 1), (2, 1), (2, 1), (1, 2), 1, (1, 2)]
IGUAL = 'cap estació amb 5 cm de neu més o menys i el mateix grau màxim de perill d\'allaus.'
RES = "Des d'ahir no hi ha canvis destacats: cap imatge nova del satèl·lit, " + IGUAL
PUGEN = 'el perill d\'allaus ha pujat a moderat (2) a Perafita-Puigpedrós, el Cadí-Moixeró i el Prepirineu (ICGC)'
NEVADA = "el gruix de neu ha pujat 5 cm o més a 3 de les 5 estacions comparables (fins a +24 cm a Bonaigua)"
CASOS = [   # nom, {imatge (dies), canvis, soroll, solta, ahir, avui, zona, idioma, sense}, frase esperada ('' = no surt)
    ('res de nou', {}, RES),
    ('butlletí de dos dies: és el mateix', {'mateix': True}, RES),
    ('nevada i puja el perill', {'canvis': {'Z1': 24, 'ZC': 8, 'Z2': 6}, 'ahir': DIA21, 'avui': DIA22}, "Des d'ahir, " + NEVADA + '; ' + PUGEN + '.'),
    ('puja i baixa', {'canvis': {'Z1': 9, 'ZC': 8, 'Z2': -6}}, "Des d'ahir, el gruix de neu ha pujat 5 cm o més a 2 de les 5 estacions comparables (fins a +9 cm a Bonaigua) i ha baixat a 1."),
    ("imatge d'ahir", {'imatge': 1}, "Des d'ahir, hi ha una imatge nova del satèl·lit, {ara}, amb 382 km² menys de neu que la {abans}."),
    ('imatge de fa dos dies: no se sap quan es va publicar', {'imatge': 2}, ''),
    ('una sola estació: no és un canvi del Pirineu', {'canvis': {'Z2': 12}}, ''),
    ('el sensor va amunt i avall', {'canvis': {'Z1': 8, 'ZC': 8}, 'soroll': ('Z1', 'ZC')}, ''),
    ('una lectura solta', {'canvis': {'Z1': 8}, 'solta': 'ZC'}, ''),
    ('el grau depèn del dia', {'ahir': [(2, 3)] + [1] * 6, 'avui': [2] + [1] * 6, 'frases': {ARAN: 'MODERAT (2), diumenge.\nMARCAT (3), per dilluns.'}}, ''),
    ('el mateix grau màxim, però a una altra altitud', {'ahir': [2] + [1] * 6, 'avui': [2] + [1] * 6, 'frases': {ARAN: 'MODERAT (2) per damunt dels 2.200 m.'}}, "Des d'ahir, el butlletí d'allaus ha canviat a l'Aran, amb el mateix grau màxim (ICGC)."),
    ('baixa el perill a tot arreu', {'ahir': [2] * 7, 'avui': [1] * 7}, "Des d'ahir, el perill d'allaus ha baixat a feble (1) a tot el Pirineu català (ICGC)."),
    ('una zona estrena grau', {'ahir': [2, 1, 1, 0, 1, 1, 1], 'avui': [2, 1, 1, 1, 1, 1, 1]}, "Des d'ahir, el butlletí d'allaus ja dona grau: feble (1) a Perafita-Puigpedrós (ICGC)."),
    ('sense Meteocat: el perill sí', {'sense': 'socrata', 'ahir': DIA21, 'avui': DIA22}, "Des d'ahir, " + PUGEN + '.'),
    ('sense Meteocat i res de nou', {'sense': 'socrata'}, ''),
    ('sense ICGC: el gruix sí', {'sense': 'bpa', 'canvis': {'Z1': 24, 'ZC': 8, 'Z2': 6}}, "Des d'ahir, " + NEVADA + '.'),
    ('sense ICGC i res de nou', {'sense': 'bpa'}, ''),
    ('l\'ICGC no contesta: el gruix no l\'espera més de 12 segons', {'sense': 'bpa_penja', 'canvis': {'Z1': 24, 'ZC': 8, 'Z2': 6}}, "Des d'ahir, " + NEVADA + '.'),
    ('zona amb una estació', {'zona': RIBA, 'canvis': {'Z2': 12}}, "Des d'ahir, el gruix de neu ha pujat 12 cm a Boí."),
    ('zona sense estacions', {'zona': CADI}, ''),
    ('zona on puja el perill', {'zona': CADI, 'ahir': DIA21, 'avui': DIA22}, "Des d'ahir, el perill d'allaus ha pujat a moderat (2) (ICGC)."),
    ('castellà', {'idioma': 'es/', 'canvis': {'Z1': -11, 'ZC': -7}, 'ahir': [2] + [1] * 6, 'avui': [3] + [1] * 6},
     'Desde ayer, el espesor de nieve ha bajado 5 cm o más en 2 de las 5 estaciones comparables (hasta −11 cm en Bonaigua); el peligro de aludes ha subido a notable (3) en Arán (ICGC).'),
    ('anglès', {'idioma': 'en/'}, 'No notable changes since yesterday: no new satellite image, no station up or down by 5 cm or more and the same highest avalanche danger level.'),
]


class Silenci(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def prova(br, base, op):
    real = json.load(open(os.path.join(ARREL, 'dades', 'actual.json'), encoding='utf-8'))
    serie = json.load(open(os.path.join(ARREL, 'dades', 'serie.json'), encoding='utf-8'))
    # El dia el fixa cada cas. Una passada parcial real d'avui no pot
    # afegir una imatge de l'est a un escenari simulat sense imatge nova.
    actual = dict(real, data=dia(op.get('imatge', 6)), properes=[])
    actual.pop('est', None)
    actual['mapa'] = dict(actual['mapa'], data=actual['data'])
    # La sèrie acaba amb una imatge de fa 8 dies que veia 914 km² i la d'ara, amb els km² de debò
    ara = dict(serie['dies'][-1], data=actual['data'])
    abans = json.loads(json.dumps(dict(ara, data=dia(8))))
    for z in abans['zones'].values():
        z['neu_est_ha'] = (z.get('neu_est_ha') or 0) + 38200
    ultims = json.dumps(dict(serie, dies=[abans, ara], passades={}))
    ahir, avui = op.get('ahir', DIA22), op.get('avui', DIA22)
    gruix = json.dumps(lectures(op.get('canvis', {}), op.get('soroll', ()), op.get('solta')))
    llista = json.dumps([{'codi_estacio': c, 'nom_estacio': n, 'altitud': '2000', 'latitud': str(y), 'longitud': str(x)} for c, (n, y, x) in ESTACIONS.items()])

    def fora(r):
        u, cos = r.request.url, None
        if 'bpa.icgc.cat' in u and op.get('sense') == 'bpa_penja':
            return   # ni resposta ni error
        if 'bpa.icgc.cat' in u and op.get('sense') != 'bpa':
            d_avui = butlleti(1, avui, dura=2) if op.get('mateix') else butlleti(0, avui)
            cos = json.dumps(d_avui if dia(0) in u or op.get('mateix') else butlleti(1, ahir, op.get('frases')))
        elif 'transparenciacatalunya' in u and op.get('sense') != 'socrata':
            cos = gruix if 'nzvn-apee' in u and '%2738%27' in u.replace("'", '%27') else llista if 'yqwd-vj5e' in u else None
        if cos is None:
            r.abort()
        else:
            r.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=cos)
    ctx = br.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
    ctx.add_init_script("try { sessionStorage.setItem('portada-vista', '1'); } catch (e) {}")
    ctx.route(lambda u: not u.startswith(base), fora)
    ctx.route('**/dades/actual.json*', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps(actual)))
    ctx.route('**/dades/serie.json*', lambda r: r.fulfill(status=200, content_type='application/json', body=ultims))
    ctx.route('**/dades/web/serie*', lambda r: r.abort())   # la portada llegeix llavors dades/serie.json
    p = ctx.new_page()
    p.goto(base + op.get('idioma', '') + 'index.html', wait_until='load', timeout=45000)
    if op.get('zona'):
        p.wait_for_function("document.querySelector('#sel-zona').options.length > 5", timeout=20000)
        p.evaluate("z => { const s = document.querySelector('#sel-zona'); s.value = z; s.dispatchEvent(new Event('change', { bubbles: true })); }", op['zona'])
    p.wait_for_function("!document.getElementById('rd-ahir').classList.contains('esq-l') && /\\d/.test(document.getElementById('ra-km').textContent)", timeout=20000)
    p.wait_for_timeout(600)
    t = p.evaluate("(() => { const e = document.getElementById('rd-ahir'); return e.offsetHeight ? e.innerText : ''; })()")
    ctx.close()
    return ' '.join(t.replace('\xa0', ' ').split())


def rajoles(br, base, velles, penja=0):
    """La imatge fa 16 dies i la font té una estona lenta (29-12-2026: 40-60 s per a dues setmanes de gruix; la web talla als 20 s):
    aquí no contesta cap consulta de més de 5 dies. «Gruix ara», els punts del mapa i «Canvi de gruix» han de sortir igualment.
    velles=False: tampoc no contesta les de fa més de 5 dies. Hi falta el canvi, que no se sap, però no el gruix d'ara.
    Z9, una estació fixa, no té cap lectura recent i la consulta de la darrera que va donar no contesta mai: les altres no l'han d'esperar.
    penja=n: els n primers intents de cada consulta es queden penjats, com li passa a la font de debò a estones."""
    cops, gruix, llargues, limit = {}, lectures({c: 12 for c in ESTACIONS}, dies=18), [], (ARA - dt.timedelta(5)).strftime('%Y-%m-%dT%H:%M:%S')
    llista = [{'codi_estacio': c, 'nom_estacio': n, 'altitud': '2000', 'latitud': str(y), 'longitud': str(x)} for c, (n, y, x) in dict(ESTACIONS, Z9=('Cadí Nord (2.143 m)', 42.2918, 1.7152)).items()]

    def fora(r):
        u = urllib.parse.unquote(r.request.url)
        cos = None
        if 'yqwd-vj5e' in u:
            cos = llista
        elif 'nzvn-apee' in u and "codi_variable='38'" in u and 'codi_estacio=' not in u:   # la temporada d'una sola estació no fa patir la font
            a, b = re.search(r"data_lectura >= '([^']+)'", u), re.search(r"data_lectura < '([^']+)'", u)
            a, b = a.group(1), b.group(1) if b else ARA.strftime('%Y-%m-%dT%H:%M:%S')
            if dt.datetime.fromisoformat(b[:19]) - dt.datetime.fromisoformat(a[:19]) > dt.timedelta(5):
                llargues.append(f'{a} … {b}')
                return   # ni resposta ni error
            if not velles and a < limit:
                return
            cops[a] = cops.get(a, 0) + 1
            if cops[a] <= penja:
                return
            cos = [x for x in gruix if a <= x['data_lectura'] < b]
        elif 'nzvn-apee' in u and "codi_estacio='Z9'" in u and 'data_lectura >=' not in u:
            return
        elif 'nzvn-apee' in u:
            cos = []
        if cos is None:
            r.abort()
        else:
            r.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps(cos))
    actual = dict(json.load(open(os.path.join(ARREL, 'dades', 'actual.json'), encoding='utf-8')), data=dia(16), properes=[])
    actual.pop('est', None)
    actual['mapa'] = dict(actual['mapa'], data=dia(16))
    ctx = br.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
    ctx.add_init_script("try { sessionStorage.setItem('portada-vista', '1'); } catch (e) {}")
    ctx.route(lambda u: not u.startswith(base), fora)
    ctx.route('**/dades/actual.json*', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps(actual)))
    p, mals = ctx.new_page(), []
    p.goto(base + 'index.html', wait_until='load', timeout=45000)

    def surt(que, js, ms=12000 + 6000 * penja):
        try:
            p.wait_for_function(js, timeout=ms)
        except Exception:
            mals.append(que)
    diu = "(() => { const e = document.querySelector('%s'); return !!e.offsetHeight && e.innerText.replace(/\\s+/g, ' ').includes('%s'); })()"
    surt('«Gruix ara» no diu 72 cm', diu % ('#rd-gruix', '72 cm'))
    surt('el mapa no té els punts de les estacions', "document.querySelectorAll('#mapa-neu .xm-marca').length >= 4")
    if velles:
        surt('«Canvi de gruix» no diu +12 cm', diu % ('#rd-desde', '+12 cm'))
    else:       # té el lloc guardat mentre s'esperen; quan no arriben, s'ha de treure sense haver dit cap xifra
        surt('«Canvi de gruix» es queda sense les lectures del dia de la imatge', "!document.querySelector('#rd-desde').offsetHeight", 32000)      # comu.js (insisteix) dona una consulta per perduda als 25 s
        if p.evaluate("/\\d/.test(document.querySelector('#rd-desde .rd-v').textContent)"):
            mals.append('«Canvi de gruix» dona una xifra sense les lectures del dia de la imatge')
    ctx.close()
    return mals + (['consultes de gruix de més de 5 dies: ' + '; '.join(llargues)] if llargues else [])


def main():
    global CASOS
    if '--rajoles' in sys.argv:   # només els tres últims casos
        CASOS = []
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Silenci, directory=ARREL))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base, mals = 'http://127.0.0.1:%d/' % srv.server_port, 0
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None)
        for nom, op, vol in CASOS:
            vol = vol.replace('{ara}', del_dia(dia(1))).replace('{abans}', del_dia(dia(8)))
            diu = prova(br, base, op)
            print(('ok    ' if diu == vol else 'ERROR ') + nom + ('' if diu == vol else f'\n   diu:  «{diu}»\n   vol:  «{vol}»'), flush=True)
            mals += diu != vol
        for velles, penja, nom in ((True, 0, 'imatge de fa 16 dies i font lenta: hi ha el gruix d\'ara, els punts i el canvi'), (False, 0, 'les lectures de fa dies no arriben: el gruix d\'ara i els punts sí'),
                                   (True, 2, 'els dos primers intents de cada consulta es queden penjats: el tercer porta el gruix d\'ara, els punts i el canvi')):
            r = rajoles(br, base, velles, penja)
            print(('ERROR ' if r else 'ok    ') + nom + ''.join('\n   ' + x for x in r), flush=True)
            mals += len(r)
        br.close()
    sys.exit(1 if mals else 0)


if __name__ == '__main__':
    main()
