"""Canviar de zona de pressa a la portada: les xifres que hi queden han de ser les de l'última zona triada.

El dia 22-12-2026 l'animació dels km² continuava pujant després de triar una altra zona i hi tornava a escriure els de la
zona d'abans (532 km², tot el Pirineu, amb una zona de 8 km² triada). «Avui al Pirineu» també ha de parlar de la zona triada
(títol i grau d'allaus, amb un butlletí simulat) i tornar a tot el Pirineu quan se'n surt.

python3 .github/scripts/prova_canvi_zona.py   (cal: pip install playwright && playwright install chromium)
"""
import datetime as dt
import functools
import http.server
import json
import os
import re
import sys
import threading
import time

from playwright.sync_api import sync_playwright

ARREL = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
ESPERES = (0, 60, 350, 900)   # ms entre canvi i canvi: abans que comenci l'animació, mentre puja i quan s'acaba

GRAUS = {'Pallaresa': 3}   # la resta, 1


class Silenci(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def comu_tard(br, base):
    """Amb comu.js lent (mòbil amb poca cobertura), el canvi de gruix d'«Avui» ha de sortir igualment (el 23-12-2026 de vegades no sortia)."""
    ara = dt.datetime.now(dt.timezone.utc)
    actual = json.load(open(os.path.join(ARREL, 'dades', 'actual.json'), encoding='utf-8'))
    actual.pop('est', None)     # les zones de l'est amb una imatge més nova: prova_est_web.py
    actual['data'] = str(ara.date() - dt.timedelta(5))
    estacions = [{'codi_estacio': c, 'nom_estacio': n, 'altitud': '2200', 'latitud': '42.6', 'longitud': '0.95'} for c, n in (('Z1', 'U'), ('Z2', 'Dos'), ('Z3', 'Tres'))]
    ini = dt.datetime.fromisoformat(actual['data'] + 'T11:00:00+00:00')
    lectures = []
    h = 0
    while ini + dt.timedelta(hours=h) <= ara:
        for e in estacions:
            lectures.append({'codi_estacio': e['codi_estacio'], 'codi_variable': '38', 'codi_estat': 'V', 'valor_lectura': str(50 + h // 10),
                             'data_lectura': (ini + dt.timedelta(hours=h)).strftime('%Y-%m-%dT%H:%M:%S.000')})
        h += 1

    def fora(r):
        u = r.request.url
        cos = lectures if 'nzvn-apee' in u else estacions if 'yqwd-vj5e' in u else None
        if cos is None:
            r.abort()
        else:
            r.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps(cos))

    def tard(r):
        time.sleep(1.5)
        r.continue_()
    ctx = br.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
    ctx.add_init_script("try { sessionStorage.setItem('portada-vista', '1'); } catch (e) {}")
    ctx.route(lambda u: not u.startswith(base), fora)
    ctx.route('**/dades/actual.json*', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps(actual)))
    ctx.route('**/comu.js*', tard)
    p = ctx.new_page()
    p.goto(base + 'index.html', wait_until='load', timeout=45000)
    try:
        p.wait_for_function("(() => { const e = document.getElementById('rd-desde'); return !e.hidden && /cm/.test(e.querySelector('.rd-v').textContent); })()", timeout=10000)
        return []
    except Exception:
        return ['«Avui al Pirineu»: amb comu.js lent no surt el canvi de gruix']
    finally:
        ctx.close()


def velocitat(br, base):
    """La portada demana les dades del dia, i Muntanya també la capa de neu, sense esperar els fulls d'estil (si no, el mapa
    surt mig segon més tard al mòbil)."""
    mals = []
    for pagina, calen in (('index.html', {'dades'}), ('muntanya.html', {'dades', 'neu'})):
        ctx = br.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True, service_workers='block')
        ctx.add_init_script("try { sessionStorage.setItem('portada-vista', '1'); } catch (e) {}")
        ctx.route(lambda u: not u.startswith(base), lambda r: r.abort())
        p = ctx.new_page()
        vist, estils = set(), []
        p.on('request', lambda r, v=vist: v.add('dades' if 'dades/actual.json' in r.url else 'neu' if 'mapa_neu_capa' in r.url else ''))
        ctx.route('**/estil.min.css*', estils.append)   # el full d'estil no arriba mentre es mira què s'ha demanat
        p.goto(base + pagina, wait_until='commit', timeout=45000)
        p.wait_for_timeout(1500)
        if not estils or not calen <= vist:
            mals.append(pagina + ': les dades del dia o la capa de neu esperen que arribin els fulls d\'estil')
        for r in estils:
            r.abort()
        ctx.close()
    return mals


def menys_d_un(br, base):
    """Una zona amb 0,56 km² de neu: totes les pàgines han de dir «< 1», com la portada (el 23-12-2026 el panell deia «1»)."""
    problemes = []
    ctx = br.new_context(viewport={'width': 1300, 'height': 900}, service_workers='block')
    ctx.route(lambda u: not u.startswith(base), lambda r: r.abort())

    def poca(r):
        d = r.fetch().json()
        d.pop('est', None)      # sense cap zona amb una imatge més nova: la fila surt de la imatge de tot el Pirineu
        d['zones']['Ter - Freser'].update({'neu_est_ha': 56, 'neu_obs_ha': 56, 'pct_nevat': 0.1})
        r.fulfill(json=d)
    ctx.route('**/dades/actual.json*', poca)

    def sense_est(r):
        d = r.fetch().json()
        if isinstance(d, dict):
            d.get('xifres', {}).pop('est', None)
        r.fulfill(json=d)
    ctx.route('**/dades/croniques/*.json*', sense_est)
    p = ctx.new_page()
    for nom in ('panell.html', 'butlleti.html'):
        p.goto(base + nom, wait_until='load', timeout=45000)
        p.wait_for_function("[...document.querySelectorAll('tr')].some(r => /Ter.*Freser/.test(r.innerText))", timeout=20000)
        diu = p.evaluate("[...document.querySelectorAll('tr')].find(r => /Ter.*Freser/.test(r.innerText)).cells[1].innerText.trim()")
        if diu.replace('\xa0', ' ') != '< 1':
            problemes.append(f'{nom}: amb 0,56 km² diu «{diu}» i la portada «< 1»')
    ctx.close()
    return problemes


def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Silenci, directory=ARREL))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = 'http://127.0.0.1:%d/' % srv.server_port
    actual = json.load(open(os.path.join(ARREL, 'dades', 'actual.json'), encoding='utf-8'))
    zones = dict(actual['zones'], **(actual.get('est') or {}).get('zones', {}))     # cada zona, amb la seva imatge (scripts/est.py)
    avui = dt.date.today()
    bpa = json.dumps([{'nom_zona': z, 'databutlleti': str(avui - dt.timedelta(1)), 'datavalidesabutlleti': str(avui + dt.timedelta(2)), 'problems': [],
                       'grau_perill_primari': str(GRAUS.get(z, 1)), 'grau_perill_secundari': None, 'perill_text': ''} for z in zones if z != "Tota l'àrea"])
    problemes = []
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None)
        for espera in ESPERES:
            ctx = br.new_context(viewport={'width': 1280, 'height': 900}, service_workers='block')
            ctx.add_init_script("try { sessionStorage.setItem('portada-vista', '1'); } catch (e) {}")
            ctx.route(lambda u: not u.startswith(base), lambda r: r.abort())
            p = ctx.new_page()
            p.goto(base + 'index.html', wait_until='load', timeout=45000)
            p.wait_for_function("document.querySelector('#sel-zona').options.length > 5 && /\\d/.test(document.getElementById('e-sup').textContent)", polling=20)
            triada = p.evaluate("""async (ms) => { const s = document.querySelector('#sel-zona');
              for (const i of [2, 5, 3, 6, 4]) { s.selectedIndex = i; s.dispatchEvent(new Event('change', { bubbles: true })); await new Promise(r => setTimeout(r, ms)); }
              return s.value; }""", espera)
            p.wait_for_timeout(2500)
            km2 = {i: p.evaluate("i => { const e = document.querySelector('#' + i); return e && e.textContent; }", i) for i in ('e-sup', 'ra-km')}
            # La frase de sobre del gràfic de superfície (grafics-diu.js) també: la primera xifra en negreta amb km². Si l'última imatge no ha vist
            # prou la zona (el 30-12-2026, més de la meitat del Perafita, el Cadí i la Pallaresa), abans diu quina part no es veia
            frase, km2['diu-sup'] = p.evaluate("() => { const f = document.getElementById('diu-sup'), b = [...f.querySelectorAll('b')].find((e) => /km²/.test(e.textContent)); return [f.textContent, b && b.textContent]; }")
            cec = zones[triada].get('pct_sense_dades') or 0
            if (cec > 50) != ('no es veia el' in frase):
                problemes.append(f'canvis cada {espera} ms, {triada}: la imatge no veu el {cec} % de la zona i la frase del gràfic diu «{frase}»')
            bo = zones[triada]['neu_est_ha'] / 100
            for i, t in km2.items():
                x = re.search(r'\d[\d.]*', t or '')
                if not x or abs(float(x.group().replace('.', '')) - bo) > 0.51:
                    problemes.append(f'canvis cada {espera} ms, {triada}: #{i} diu «{t}» i són {bo:.1f} km²')
            cota = p.evaluate("[/^Cota/.test(document.getElementById('e-cota-et').textContent) && document.getElementById('e-cota').textContent, (document.querySelector('#diu-cota b') || {}).textContent, document.getElementById('diu-perfil').textContent]")
            if cota[0] and re.match(r'\d', cota[0]) and (cota[1] != cota[0] or cota[0] not in cota[2]):
                problemes.append(f'canvis cada {espera} ms, {triada}: la targeta dona una cota de {cota[0]}, el gràfic diu «{cota[1]}» i el perfil «{cota[2]}»')
            ctx.close()
        ctx = br.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
        ctx.add_init_script("try { sessionStorage.setItem('portada-vista', '1'); } catch (e) {}")
        ctx.route(lambda u: not u.startswith(base), lambda r: r.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=bpa) if 'bpa.icgc.cat' in r.request.url else r.abort())
        p = ctx.new_page()
        p.goto(base + 'index.html', wait_until='load', timeout=45000)
        p.evaluate("document.getElementById('resposta-dia').scrollIntoView()")
        try:
            p.wait_for_function("document.querySelector('#rd-allaus .rd-grau')", timeout=20000)
        except Exception:
            problemes.append('«Avui al Pirineu»: el grau d\'allaus de tota l\'àrea no surt')
        titol = p.evaluate("document.querySelector('#resposta-dia h3').textContent")
        for z, grau, t in (('Pallaresa', '3', 'Avui · Pallaresa'), ('Ter - Freser', '1', 'Avui · Ter - Freser'), ("Tota l'àrea", '3', titol)):
            p.select_option('#sel-zona', z)
            p.wait_for_timeout(400)
            diu = p.evaluate("[document.querySelector('#resposta-dia h3').textContent, (document.querySelector('#rd-allaus .rd-grau') || {}).textContent]")
            if diu != [t, grau]:
                problemes.append(f'«Avui al Pirineu» amb {z}: diu {diu} i havia de dir {[t, grau]}')
        ctx.close()
        problemes += comu_tard(br, base)
        problemes += velocitat(br, base)
        problemes += menys_d_un(br, base)
        br.close()
    srv.shutdown()
    for x in problemes:
        print('::error::' + x)
    print(f'{len(ESPERES)} ritmes de canvi i «Avui» per zona, {len(problemes)} problemes')
    return 1 if problemes else 0


if __name__ == '__main__':
    sys.exit(main())
