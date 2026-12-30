#!/usr/bin/env python3
"""La lectura d'ara i el gràfic de les fitxes d'estació (gruix/*.html, fitxa-gruix.js), amb un Meteocat simulat.

Casos trobats a la revisió del 30-12-2026:
  - el vent penjat (o la llista d'estacions, amb un error) no fa esperar el gruix que ja ha arribat;
  - en tornar a la pàgina, cap temperatura, vent o canvi d'abans al costat del gruix nou;
  - una estació callada des de fa més de 12 h ensenya la mateixa última lectura que la finestra del mapa, amb la seva hora;
  - callada des de fa més de quatre dies, un pic del sensor no passa per última lectura;
  - una font que no contesta es diu, sense tocar la xifra (pot estar comptant des de zero), i la lectura entra sola quan torna; «cap lectura recent» no es repeteix;
  - gràfic: l'hivern triat surt a la llegenda i hi cap sencer; una etiqueta tancada no es torna a obrir sola, i un dia sense res ho diu.

Ús:  python .github/scripts/prova_fitxa_viva.py      (cal playwright; CHROMIUM=/camí/al/navegador, opcional)
"""
import datetime as dt
import functools
import http.server
import json
import os
import sys
import threading
import urllib.parse
from zoneinfo import ZoneInfo

from playwright.sync_api import sync_playwright

ARREL = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
UTC, H = dt.timezone.utc, dt.timedelta(hours=1)
CODI = 'Z1'                      # Bonaigua
mal = []


def ok(be, que, detall=''):
    print('  %s  %s%s' % ('bé ' if be else 'MAL', que, '' if be else ' · «%s»' % str(detall)[:300]))
    if not be:
        mal.append(que)


class Silenci(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def ultim_dia():
    """L'últim dia amb lectura que porta la pàgina, i l'hivern."""
    t = open(os.path.join(ARREL, 'gruix', 'bonaigua.html'), encoding='utf-8').read()
    f = json.JSONDecoder().raw_decode(t, t.index('{', t.index('window.FITXA')))[0]
    g = f['H'][str(f['any'])]
    k = max(i for i, v in enumerate(g) if v is not None)
    return dt.datetime(f['any'], 11, 1, tzinfo=UTC) + dt.timedelta(days=k), f


class Font:
    """gruix(t) -> cm o None. mode: per consulta («gruix», «temps», «llista»), «be», «500», «penja»."""
    def __init__(self, gruix):
        self.gruix, self.mode, self.crides = gruix, {}, 0

    def ruta(self, page):
        page.route('**/analisi.transparenciacatalunya.cat/**', self.respon)

    def respon(self, r):
        ara = self.ara
        q = {k: v[0] for k, v in urllib.parse.parse_qs(urllib.parse.urlparse(r.request.url).query).items()}
        on = q.get('$where', '')
        que = 'llista' if 'yqwd-vj5e' in r.request.url else 'gruix' if "codi_variable='38'" in on else 'temps'
        self.crides += 1
        m = self.mode.get(que, 'be')
        if m == 'penja':
            return None
        if m == '500':
            return r.fulfill(status=500, body='x')
        if que == 'llista':
            f = [{'codi_estacio': CODI, 'nom_estacio': 'Bonaigua (2.266 m)', 'altitud': '2266', 'latitud': '42.66', 'longitud': '0.98'}]
        elif m == 'buit':
            f = []
        elif que == 'gruix':
            f, t = [], ara - (240 if 'DESC' in q.get('$order', '') else 96) * H
            t = t.replace(minute=0, second=0, microsecond=0)
            while t <= ara:
                v = self.gruix(t)
                if v is not None:
                    f.append({'codi_estacio': CODI, 'valor_lectura': str(v), 'data_lectura': t.strftime('%Y-%m-%dT%H:%M:%S.000'), 'codi_estat': ' '})
                t += H / 2
            if 'DESC' in q.get('$order', ''):
                f = f[::-1][:int(q['$limit'])]
        else:
            h = ara.replace(minute=0, second=0, microsecond=0).strftime('%Y-%m-%dT%H:%M:%S.000')
            f = [{'codi_estacio': CODI, 'codi_variable': c, 'valor_lectura': v, 'data_lectura': h} for c, v in (('32', '-3.4'), ('30', '5'), ('31', '270'), ('50', '9'))]
        return r.fulfill(status=200, content_type='application/json', headers={'access-control-allow-origin': '*'}, body=json.dumps(f))


def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Silenci, directory=ARREL))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = 'http://127.0.0.1:%d/' % srv.server_address[1]
    mig, F = ultim_dia()
    ARA = mig + dt.timedelta(days=1) + 12 * H + H / 3                # l'endemà de l'últim migdia que porta la pàgina, a les 12.20 h UTC
    with sync_playwright() as p:
        exe = os.environ.get('CHROMIUM') or ('/opt/pw-browsers/chromium' if os.path.exists('/opt/pw-browsers/chromium') else None)
        br = p.chromium.launch(executable_path=exe)

        def obre(ruta, font, ara=ARA, **mode):
            ctx = br.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, service_workers='block', locale='ca-ES', timezone_id='Europe/Madrid')
            ctx.route(lambda u: not u.startswith(base) and 'transparenciacatalunya' not in u, lambda r: r.abort())
            pg = ctx.new_page()
            pg.errors = []
            pg.on('pageerror', lambda e: pg.errors.append(str(e)))
            pg.clock.install(time=ara)
            font.ara, font.mode = ara, mode
            font.ruta(pg)
            pg.goto(base + ruta, wait_until='load', timeout=45000)
            return pg

        def llegeix(pg):
            return pg.evaluate("""() => Object.fromEntries(['fg-ara', 'fg-canvi', 'fg-temp', 'fg-vent'].map((i) => { const c = document.getElementById(i);
              return [i.slice(3), c.hidden || c.querySelector('.valor').textContent === '–' ? null : (c.querySelector('.valor').textContent + ' | ' + c.querySelector('.detall').innerText).replace(/\\s+/g, ' ').replace(/’/g, "'")]; }))""")

        def espera(pg, cond, que, avanca=0):
            for _ in range(60):
                x = llegeix(pg)
                if cond(x):
                    break
                if avanca:
                    pg.clock.run_for(avanca)
                pg.wait_for_timeout(50)
            ok(cond(x), que, x)
            return x

        dia_txt = lambda t: '%d %s' % (t.day, ['de gener', 'de febrer', 'de març', "d'abril", 'de maig', 'de juny', 'de juliol', "d'agost", 'de setembre', "d'octubre", 'de novembre', 'de desembre'][t.month - 1])
        pla = lambda t: 39

        f = Font(pla)
        pg = obre('gruix/bonaigua.html', f, temps='penja')
        espera(pg, lambda x: x['ara'].startswith('39 cm | ' + dia_txt(ARA)), 'amb el vent penjat, el gruix d\'ara hi és de seguida')
        pg.context.close()
        pg = obre('gruix/bonaigua.html', f, llista='500')
        espera(pg, lambda x: x['ara'].startswith('39 cm | ' + dia_txt(ARA)) and not x['temp'], 'amb la llista d\'estacions caiguda, el gruix d\'ara hi és')
        pg.context.close()

        # Es torna a la pàgina al cap de tres hores: ha nevat, i el vent ja no arriba
        f = Font(pla)
        pg = obre('gruix/bonaigua.html', f)
        x = espera(pg, lambda x: x['temp'], 'lectura completa')
        ok(x == dict(x, canvi='igual | ', temp='−3,4 °C | ', vent='18 km/h | O · ratxa 32 km/h'), 'lectura completa: les quatre xifres', x)
        f.ara, f.mode, f.gruix = ARA + 3 * H, {'temps': 'penja'}, lambda t: 51 if t > ARA + H else 39
        pg.clock.fast_forward(3 * 3600000)
        espera(pg, lambda x: x['ara'].startswith('51 cm') and not x['canvi'] and not x['temp'] and not x['vent'], 'mentre el vent no arriba, el gruix nou no surt al costat del canvi, la temperatura i el vent d\'abans')
        f.mode = {'temps': 'buit'}
        pg.clock.run_for(6000)      # el segon intent
        espera(pg, lambda x: x['ara'].startswith('51 cm') and x['canvi'] == '+12 cm | ' and not x['temp'] and not x['vent'], 'en tornar-hi, cap temperatura ni vent d\'abans al costat del gruix nou')
        ok(not pg.errors, 'sense errors de codi', pg.errors)
        pg.context.close()

        # Callada des de la nevada de la matinada
        nit = (mig + dt.timedelta(days=1)).replace(hour=0)
        f = Font(lambda t: None if t > nit else 55 if t > nit - 3 * H else 39)
        pg = obre('gruix/bonaigua.html', f, ara=nit + 14 * H)
        espera(pg, lambda x: x['ara'].startswith('55 cm | ' + dia_txt(nit) + nit.astimezone(ZoneInfo('Europe/Madrid')).strftime(', %H:%M')) and x['ara'].count('cap lectura recent') == 1 and not x['canvi'], 'una estació callada: la seva última lectura, amb l\'hora')
        pg.context.close()
        f = Font(lambda t: None)
        pg = obre('gruix/bonaigua.html', f)
        espera(pg, lambda x: 'al migdia' in x['ara'] and x['ara'].count('cap lectura recent') == 1, 'cap lectura: el migdia que porta la pàgina, i es diu')
        n, f.ara = f.crides, ARA + H
        pg.clock.fast_forward(3600000)
        for _ in range(40):
            if f.crides >= n + 4:      # el gruix, les dades del temps, la llista i l'última lectura
                break
            pg.wait_for_timeout(50)
        pg.wait_for_timeout(200)
        espera(pg, lambda x: f.crides > n and x['ara'].count('cap lectura recent') == 1, 'en tornar-hi, no es diu dues vegades')
        pg.context.close()
        fi = ARA.replace(minute=0)
        f = Font(lambda t: None if t > fi else 240 if t == fi else 39)
        pg = obre('gruix/bonaigua.html', f, ara=ARA + 120 * H)
        espera(pg, lambda x: x['ara'].startswith('39 cm | ' + dia_txt(fi)) and 'cap lectura recent' in x['ara'], 'callada des de fa cinc dies: l\'últim pic del sensor no hi surt')
        pg.context.close()

        # Hi era tot i tot falla: el gruix es queda amb la seva hora, i la resta se'n va
        f = Font(pla)
        pg = obre('gruix/bonaigua.html', f)
        espera(pg, lambda x: x['temp'], 'lectura completa, abans de l\'error')
        f.ara, f.mode = ARA + 3 * H, {'gruix': '500', 'llista': '500', 'temps': '500'}
        pg.clock.fast_forward(3 * 3600000)
        espera(pg, lambda x: x['ara'].startswith('39 cm | ' + dia_txt(ARA)) and not (x['canvi'] or x['temp'] or x['vent']), 'si la font cau, cap temperatura ni vent d\'abans', avanca=1000)
        pg.context.close()

        # Un error, i la font torna
        for ruta, text in (('gruix/bonaigua.html', "La lectura d'ara no s'ha pogut carregar."), ('es/gruix/bonaigua.html', 'No se ha podido cargar la lectura de ahora.'), ('en/gruix/bonaigua.html', 'The current reading could not be loaded.')):
            f = Font(pla)
            pg = obre(ruta, f, gruix='penja', llista='penja', temps='penja')
            pg.evaluate("() => { document.querySelector('#fg-ara .valor').firstChild.meva = 1; }")
            f.mode = {'gruix': '500', 'llista': '500', 'temps': '500'}
            espera(pg, lambda x: text in x['ara'] and not x['temp'], ruta + ': un error es diu', avanca=1000)
            ok(pg.evaluate("() => document.querySelector('#fg-ara .valor').firstChild.meva === 1"), ruta + ': i la xifra no es torna a escriure')
            f.mode = {}
            espera(pg, lambda x: x['ara'].startswith('39 cm') and text not in x['ara'] and x['temp'], ruta + ': la lectura entra sola quan la font torna', avanca=5000)
            pg.context.close()

        # El gràfic
        pg = obre('gruix/bonaigua.html', Font(pla))
        pg.evaluate("document.getElementById('fg-graf').scrollIntoView({ block: 'center', behavior: 'instant' })")
        pg.wait_for_timeout(300)
        b = pg.locator('#fg-graf').bounding_box()
        tip = "() => document.querySelector('#fg-graf').parentNode.querySelector('.ll-tip').hidden"
        pg.touchscreen.tap(b['x'] + 200, b['y'] + 100)
        ok(not pg.evaluate(tip), 'un toc obre l\'etiqueta del dia')
        pg.evaluate("document.getElementById('fg-graf').dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerType: 'touch' }))")
        ok(pg.evaluate(tip), 'el dit que mou la pàgina la tanca')
        altre = pg.evaluate("() => document.querySelector('#fg-altre').options[2].value")
        pg.select_option('#fg-altre', altre)
        ok(pg.evaluate(tip), 'triar un hivern no la torna a obrir')
        ok(pg.evaluate("() => { const q = document.getElementById('fg-q-alt'); return !q.hidden && q.offsetWidth > 0 && q.textContent; }") == '%s-%02d' % (altre, (int(altre) + 1) % 100), 'l\'hivern triat surt a la llegenda')
        pg.select_option('#fg-altre', '')
        ok(pg.evaluate("() => document.getElementById('fg-q-alt').offsetWidth") == 0, 'i se\'n va en treure\'l')
        pg.context.close()
        pg = obre('gruix/bonabe.html', Font(lambda t: None))
        for v in pg.evaluate("() => [...document.querySelector('#fg-altre').options].map((o) => o.value).filter(Boolean)"):
            pg.select_option('#fg-altre', v)
            ok(pg.evaluate("() => [...document.querySelectorAll('#fg-graf .fg-alt')].every((l) => l.getAttribute('points').split(' ').every((q) => +q.split(',')[1] >= 0))"), 'Bonabé: l\'hivern %s cap al gràfic' % v)
        pg.select_option('#fg-altre', '')
        pg.evaluate("document.getElementById('fg-graf').focus()")
        for _ in range(3):
            pg.keyboard.press('ArrowRight')
        t = pg.evaluate("() => document.querySelector('#fg-graf').parentNode.querySelector('.ll-tip').innerHTML")
        ok('<br>' in t, 'un dia que ningú ha mesurat ho diu', t)
        br.close()
    srv.shutdown()
    print('%d problemes' % len(mal))
    return 1 if mal else 0


if __name__ == '__main__':
    sys.exit(main())
