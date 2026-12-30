"""Talls al mòbil: res no surt de la seva targeta ni queda partit (el que es va trobar a ull el 23-12-2026).

  - text dels gràfics SVG fora de la targeta (altituds del perfil d'una ruta);
  - desplegables tan estrets que no es llegeix què hi ha triat (temporada, a la portada);
  - «undefined» o «NaN» en un text;
  - xips amb el text descentrat («Total»); botons de la crònica en dues ratlles; franges buides; fórmules partides;
  - pàgina més ampla que la pantalla;
  - fitxa de lloc d'«A la muntanya»: targetes i filtres dins de la pantalla, també amb el grau més llarg («Considerable»);
  - fitxa d'una estació de gruix: les quatre lectures dins de la targeta també amb 245 cm i 105 km/h, i el gràfic amb el punt d'avui;
  - menú «Altres regions» sencer, dret, girat i a l'ordinador;
  - foto dels cims al mòbil: nom i text alineats a l'esquerra, i la rodona del cim i la neu de la foto lluny del text, també amb les barres de
    Safari (390 × 664), on el 30-12-2026 la xifra quedava sobre la neu blanca i no es llegia;
  - «Neu per altitud» de les estacions: «poques dades» no es trenca per dins d'una paraula;
  - la fletxa de les rajoles d'«Avui al Pirineu» no trepitja l'etiqueta; la temporada d'Hidrologia, traduïda.

python3 .github/scripts/prova_talls_mobil.py   (cal: pip install playwright && playwright install chromium)
"""
import functools
import http.server
import os
import sys
import threading

from playwright.sync_api import sync_playwright

ARREL = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
PAGINES = ('index.html', 'rutes/puigmal-nuria.html', 'rutes/coma-forn-pleta-prat.html', 'cims/pica-estats.html', 'refugis/colomers.html', 'gruix/boi.html', 'en/gruix/coll-ordino.html', 'estacions/baqueira.html',
           'cronica.html', 'es/cronica.html', 'en/cronica.html', 'com-funciona.html')
AMPLES = (320, 360, 430)

MIRA = r"""() => {
  const o = [], r = e => e.getBoundingClientRect(), es_veu = e => { const b = r(e); return b.width > 0 && b.height > 0; };
  if (document.documentElement.scrollWidth > innerWidth + 1) o.push('la pàgina fa ' + document.documentElement.scrollWidth + ' px d\'ample');
  document.querySelectorAll('.grafic svg text').forEach(e => { if (!es_veu(e)) return; const t = r(e), c = r(e.closest('.grafic'));
    if (t.left < c.left + 1 || t.right > c.right - 1) o.push('text del gràfic fora de la targeta: «' + e.textContent + '»'); });
  document.querySelectorAll('.xip').forEach(e => { if (!es_veu(e)) return; const g = document.createRange(); g.selectNodeContents(e); const t = r(g), c = r(e);
    if (Math.abs((t.top + t.bottom) / 2 - (c.top + c.bottom) / 2) > 3) o.push('xip descentrat: «' + e.textContent.trim() + '»'); });
  const llenc = document.createElement('canvas').getContext('2d');
  document.querySelectorAll('main select, section select').forEach(e => { if (!es_veu(e) || !e.selectedOptions[0]) return; const s = getComputedStyle(e); llenc.font = s.fontWeight + ' ' + s.fontSize + ' ' + s.fontFamily;
    const cal = llenc.measureText(e.selectedOptions[0].text).width, hi_ha = e.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) - 18;
    if (hi_ha < cal * .8) o.push('desplegable massa estret: ' + (e.id || e.className) + ' «' + e.selectedOptions[0].text + '»'); });
  document.querySelectorAll('.cr-nav .m-comparteix').forEach(e => { if (es_veu(e) && r(e).height > 50) o.push('botó en dues ratlles: «' + e.textContent.trim() + '»'); });
  document.querySelectorAll('.av-peu').forEach(e => { if (es_veu(e) && !e.innerText.trim()) o.push('franja buida als avisos'); });
  document.querySelectorAll('.formula:not(.cita)').forEach(e => { if (es_veu(e) && r(e).height > 60) o.push('fórmula partida: «' + e.textContent + '»'); });
  return [...new Set(o)];
}"""


# Es mira en obrir la pàgina, quan encara hi ha la pista «Llisca per canviar de…» (el 23-12-2026 als refugis deia «undefined»)
TRENCAT = r"() => (document.body.innerText.match(/.{0,30}\b(undefined|NaN|\[object Object\]).{0,10}/) || [])[0]"


# La portada d'un cim al mòbil: (nom de la prova, x del títol, text contra la rodona del cim, fons fosc sota tot el text)
FOTO = r"""() => {
  const o = [], q = s => document.querySelector(s), r = e => e.getBoundingClientRect(), h = q('header.cap-foto'), t = q('.ll-heroi');
  if (!h || !t || !r(t).height) return ['no hi ha la foto del cim'];
  const x = r(q('header h1')).left; if (x > 28) o.push('el nom comença a ' + Math.round(x) + ' px de la vora');
  const pin = q('.ll-foto-pin'), p = r(pin);
  if (p.width && !/^circle\(0(px)?\b/.test(getComputedStyle(pin).clipPath)) { for (const e of [q('header .subtitol'), ...document.querySelectorAll('.ll-heroi > *')]) { const b = r(e);
    if (p.bottom > b.top && p.top < b.bottom) { o.push('la rodona del cim trepitja «' + e.textContent.trim().slice(0, 30) + '»'); break; } } }
  const f = getComputedStyle(t, '::before'); if (!/gradient/.test(f.backgroundImage) || parseFloat(f.top) > -40 || parseFloat(f.width) < innerWidth) o.push('el text no té el fons fosc al darrere');
  if (+getComputedStyle(q('header .contingut')).zIndex <= +getComputedStyle(t).zIndex) o.push('el fons fosc del text apaga el nom de la zona');
  if (r(q('.lh-dos')).top < r(q('header .subtitol')).bottom) o.push('la xifra trepitja el nom de la zona');
  return o;
}"""
PARTIDES = r"""() => [...document.querySelectorAll('.ll-barra b')].filter(e => { const n = e.firstChild, g = document.createRange();
  return e.getBoundingClientRect().width && [...n.data.matchAll(/\S+/g)].some(m => { g.setStart(n, m.index); g.setEnd(n, m.index + m[0].length); return g.getClientRects().length > 1; });
}).map(e => 'paraula partida: «' + e.textContent + '»')"""


# El perill d'allaus ve de l'ICGC (aquí sense xarxa): s'hi posa el grau amb la paraula més llarga de cada idioma
FITXA = r"""(grau) => {
  document.getElementById('k-bpa').innerHTML = '<span class="m-grau g3">3</span> ' + grau;
  const o = [], f = document.querySelector('.m-filtres');
  if (f.scrollWidth > f.clientWidth + 1) o.push('els filtres de llocs no hi caben: ' + f.scrollWidth + ' de ' + f.clientWidth + ' px');
  document.querySelectorAll('#f-xifres .xifra, #f-xifres .valor').forEach(e => { const b = e.getBoundingClientRect();
    if (b.width && b.right > innerWidth - 4) o.push('targeta fora de la pantalla: «' + e.textContent.trim().slice(0, 30) + '»');
    if (b.width && e.scrollWidth > e.clientWidth + 1) o.push('text fora de la targeta: «' + e.textContent.trim().slice(0, 30) + '»'); });
  return [...new Set(o)];
}"""
# Fitxa d'una estació de gruix, amb els valors més amples que pot donar (els d'avui poden ser baixos i no ho ensenyarien)
LECTURA = r"""() => {
  const N = '\u00a0', posa = (id, v, d) => { const c = document.getElementById(id); c.hidden = false; c.querySelector('.valor').textContent = v; if (d) c.querySelector('.detall').textContent = d; };
  posa('fg-ara', '245' + N + 'cm'); posa('fg-canvi', '+105' + N + 'cm'); posa('fg-temp', '−22,5' + N + '°C'); posa('fg-vent', '105' + N + 'km/h', 'SO · ratxa 180' + N + 'km/h');
  const o = [], E = document.querySelector('#estacio .estat').getBoundingClientRect();
  document.querySelectorAll('#estacio .estat .xifra, #estacio .estat .valor').forEach(e => { const b = e.getBoundingClientRect();
    if (b.right > E.right + 1 || e.scrollWidth > e.clientWidth + 1) o.push('lectura fora de la targeta: «' + e.textContent.trim().slice(0, 30) + '»'); });
  const t = document.querySelector('#fg-graf .fg-ult-t'), g = document.querySelector('#fg-graf').getBoundingClientRect(), q = t && t.getBoundingClientRect();
  if (window.FITXA.ara && (!t || q.left < g.left || q.right > g.right || q.bottom > g.bottom)) o.push('el gràfic no diu quant n\'hi ha avui, o surt del gràfic');
  return o;
}"""
MENU = r"""() => { const d = document.getElementById('regions'); d.open = false; d.scrollIntoView({ block: 'center' }); d.querySelector('summary').click();
  return new Promise(ok => setTimeout(() => { const b = d.querySelector('.regions-menu').getBoundingClientRect(); d.open = false;
    ok(b.width && b.left >= 0 && b.right <= document.documentElement.clientWidth ? null : 'el menú «Altres regions» surt de la pantalla: ' + Math.round(b.left) + '-' + Math.round(b.right)); }, 200)); }"""


# «Avui al Pirineu»: la fletxa › de cada rajola no trepitja l'etiqueta («Avalanche danger», 24-12-2026)
FLETXA = r"""() => [...document.querySelectorAll('a.rd-k')].filter(k => k.checkVisibility()).map(k => { const c = k.getBoundingClientRect(), g = document.createRange(), et = k.querySelector('.rd-et');
  g.selectNodeContents(et); return [...g.getClientRects()].some(t => t.top < c.top + 20 && t.right > c.right - 16) ? 'la fletxa trepitja «' + et.textContent.trim() + '»' : null; }).filter(Boolean)"""


class Silenci(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Silenci, directory=ARREL))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = 'http://127.0.0.1:%d/' % srv.server_address[1]
    errors = []
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None)
        ctx = br.new_context(viewport={'width': 360, 'height': 800}, is_mobile=True, has_touch=True, service_workers='block')
        ctx.add_init_script("try { sessionStorage.setItem('portada-vista', '1'); localStorage.removeItem('app-llisca-vist'); } catch (e) {}")
        ctx.route(lambda u: not u.startswith(base), lambda r: r.abort())
        pg = ctx.new_page()
        for nom in PAGINES:
            pg.goto(base + nom, wait_until='load', timeout=45000)
            pg.wait_for_timeout(1700)
            if pg.evaluate(TRENCAT):
                errors.append('%s: text trencat: «%s»' % (nom, pg.evaluate(TRENCAT)))
            pg.evaluate("document.querySelectorAll('main details').forEach(d => { d.open = true; })")
            for y in range(0, pg.evaluate('document.documentElement.scrollHeight'), 1500):   # els gràfics es dibuixen en acostar-s'hi
                pg.evaluate('window.scrollTo(0, %d)' % y)
                pg.wait_for_timeout(60)
            for w in AMPLES:
                pg.set_viewport_size({'width': w, 'height': 800})
                pg.wait_for_timeout(350)
                errors += ['%s a %d px: %s' % (nom, w, e) for e in pg.evaluate(MIRA) + (pg.evaluate(LECTURA) if 'gruix/' in nom else [])]
        for nom in ('cims/pedraforca.html', 'cims/pica-estats.html', 'es/cims/taga.html', 'en/cims/montardo.html'):
            pg.goto(base + nom, wait_until='load', timeout=45000)
            for w, h in ((320, 568), (360, 640), (390, 664), (390, 844), (430, 932)):
                pg.set_viewport_size({'width': w, 'height': h})
                pg.wait_for_timeout(250)
                errors += ['%s a %d × %d: %s' % (nom, w, h, e) for e in pg.evaluate(FOTO)]
        for nom in ('estacions/port-comte.html', 'es/estacions/port-comte.html', 'en/estacions/port-comte.html'):
            pg.goto(base + nom, wait_until='load', timeout=45000)
            for w in AMPLES:
                pg.set_viewport_size({'width': w, 'height': 800})
                errors += ['%s a %d px: %s' % (nom, w, e) for e in pg.evaluate(PARTIDES)]
        for nom, grau in (('muntanya.html', 'Molt fort'), ('es/muntanya.html', 'Muy fuerte'), ('en/muntanya.html', 'Considerable')):
            pg.goto('about:blank')
            pg.goto(base + nom + '#pica-estats', wait_until='load', timeout=45000)
            pg.wait_for_selector('#f-xifres', state='visible', timeout=15000)
            pg.wait_for_timeout(1500)
            for w in AMPLES:
                pg.set_viewport_size({'width': w, 'height': 800})
                pg.wait_for_timeout(350)
                errors += ['%s, fitxa, a %d px: %s' % (nom, w, e) for e in pg.evaluate(FITXA, grau)]
        for nom in ('index.html', 'es/index.html', 'en/index.html', 'arago/index.html'):
            pg.goto(base + nom, wait_until='load', timeout=45000)
            for w, h in ((320, 700), (390, 844), (667, 375), (844, 390), (1024, 768), (1440, 900)):
                pg.set_viewport_size({'width': w, 'height': h})
                pg.wait_for_timeout(300)
                e = pg.evaluate(MENU)
                if e:
                    errors.append('%s a %dx%d: %s' % (nom, w, h, e))
                errors += ['%s a %dx%d: %s' % (nom, w, h, x) for x in pg.evaluate(FLETXA)]
        # Els desplegables que omple el codi, traduïts també (a Hidrologia, en anglès, deia «2026-27 (actual)»)
        pg.goto(base + 'en/hidrologia.html', wait_until='load', timeout=45000)
        pg.wait_for_function("document.querySelectorAll('#h-temp option').length > 1", timeout=15000)
        pg.wait_for_timeout(1000)
        if '(actual)' in pg.evaluate("document.getElementById('h-temp').innerText"):
            errors.append('en/hidrologia.html: «(actual)» sense traduir')
        br.close()
    srv.shutdown()
    for e in errors:
        print('::error::' + e)
    print('Talls al mòbil: %d pàgines × %d amplades, %d problemes' % (len(PAGINES), len(AMPLES), len(errors)))
    return 1 if errors else 0


if __name__ == '__main__':
    sys.exit(main())
