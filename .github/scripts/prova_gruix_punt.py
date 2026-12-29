"""El gruix d'un punt, i el d'una ruta, ha de ser el mateix al mòbil que a l'ordinador.

El mòbil pinta el mapa del gruix amb la meitat de detall. Fins al 24-12-2026 la xifra de la fitxa es llegia d'aquell dibuix, i al
mateix punt i el mateix dia el mòbil en podia dir 140 cm i l'ordinador, 170. Ara surt sempre de la graella sencera (puntSencer, a
gruix.js). Es comprova amb els mapes d'aquí i lectures inventades (les de prova_mapa_gran.py):
  - Gruix.imatge().punt (el mapa sol, sense la pàgina): el mateix a uns quants milers de punts, a Catalunya i a Andorra, i també a la seva pàgina;
  - Gruix.htmlPunt (la fitxa del mapa): el mateix text avui i en dies passats, en gruix total, canvi i neu nova;
  - Gruix.punt (d'on surt «Com ha evolucionat», gruix-evolucio.js): el mateix gruix, altitud, orientació i patró, i el botó a la fitxa;
  - Gruix.ruta (el gràfic del planificador): el mateix a cada punt de les rutes publicades, que hi podien diferir fins a 42 cm;
  - quan unes zones tenen una imatge més nova (actual.est, scripts/est.py), cada punt es retalla amb la de la seva zona, també a la ratlla,
    i el mapa, la ruta i el mòbil hi coincideixen. El cas és fabricat: serveix per a qualsevol dia i qualsevol zona;
  - que la fitxa oberta amb un toc no torna a dir «Calculant…» quan el mapa es recol·loca (Leaflet hi reescriu el text del principi);
  - que sense xarxa el mòbil diu el valor del píxel pintat i no es queda «Calculant…».

python3 .github/scripts/prova_gruix_punt.py   (cal: pip install playwright && playwright install chromium)
"""
import datetime as dt
import functools
import glob
import http.server
import os
import re
import sys
import threading

from playwright.sync_api import sync_playwright

from prova_mapa_gran import Silenci, estacions, pagina

ARREL = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
DIES = ('2026-04-05', '2025-01-20')     # molta neu, amb moltes clapes; i un gener normal
PUNTS = 3000                            # sorteig fix, repartit per tot el rectangle del mapa
MODES = ((None, 'total'), ('2026-04-05', 'total'), ('2026-03-16', 'canvi'), ('2026-03-06', 'nova'))

IMATGE = """async ([dia, n, regio, petit]) => {
  const m = (await (await fetch((regio ? regio + '/' : '') + 'dades/actual.json')).json()).mapa, l = m.limits, v = [];
  const im = await Gruix.imatge({ mapa: m, petit, dia }); let s = 7;
  const sort = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) { v.push(await im.punt(l[0][0] + sort() * (l[1][0] - l[0][0]), l[0][1] + sort() * (l[1][1] - l[0][1]))); }
  return v;
}"""

FITXA = """async () => {
  const surt = [], c = document.createElement('div'); document.body.append(c);
  for (let i = 0; i < 40; i++) {
    c.innerHTML = '<div>' + Gruix.htmlPunt({ lat: 42.3 + (i * 7 % 40) * 0.0125, lon: 0.7 + i * 0.04 }) + '</div>';
    for (let t = 0; t < 400 && /Calculant/.test(c.textContent); t++) { await new Promise((ok) => setTimeout(ok, 25)); }
    surt.push(c.textContent);
  }
  c.remove(); return surt;
}"""


# El píxel pintat més a prop del mig de la pantalla on un toc arriba al mapa
PINTAT = """() => {
  const cv = document.querySelector('.leaflet-gruix-pane canvas'), r = cv.getBoundingClientRect(), d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, l = [];
  for (let y = 60; y < innerHeight - 60; y += 6) { for (let x = 20; x < innerWidth - 20; x += 6) {
    const a = Math.floor((x - r.left) / r.width * cv.width), b = Math.floor((y - r.top) / r.height * cv.height);
    if (a > 0 && b > 0 && a < cv.width && b < cv.height && d[(b * cv.width + a) * 4 + 3]) { l.push([Math.hypot(x - innerWidth / 2, y - innerHeight / 2), x, y]); }
  } }
  const q = l.sort((p, q) => p[0] - q[0]).find(([, x, y]) => { const e = document.elementFromPoint(x, y); return e && e.closest('path.zona-contorn'); });
  return q && [q[1], q[2]];
}"""
FITXES = "() => [...document.querySelectorAll('.punt-pop')].map((e) => e.textContent)"

# El 27-11-2026 el 3D pinta el mapa de la setmana del 29 i el 30, la imatge d'aquell mateix dia (diesHivern, neu3d.js). Amb «foto» el gruix
# es retalla amb el mapa pintat: on hi ha neu, la fitxa no pot dir que el satèl·lit no n'hi veia; on no n'hi ha, tampoc hi pot haver
# neu vella. Sense «foto», el retall era el de l'últim diumenge d'abans i es contradeien
PINTADES = (('2026-11-27', '2026-11-29', None, 'dades/timelapse/2026/2026-11-29.png'),
            ('2026-11-30', '2026-11-30', 'dades/timelapse/2026/img_2026-11-30.png', 'dades/timelapse/2026/img_2026-11-30.png'))
PINTADA = """async ([dia, fins, url, png, n]) => {
  const m = (await (await fetch('dades/actual.json')).json()).mapa, l = (await (await fetch('dades/timelapse/index.json')).json()).limits;
  const b = await createImageBitmap(await (await fetch(png)).blob()), c = new OffscreenCanvas(b.width, b.height).getContext('2d'); c.drawImage(b, 0, 0);
  const d = c.getImageData(0, 0, b.width, b.height).data, y = (g) => Math.log(Math.tan(Math.PI / 4 + g * Math.PI / 360));
  const im = await Gruix.imatge({ mapa: m, petit: false, dia, foto: { fins, url } }), r = { neu: 0, nova: 0, sense: 0, vella: 0 }; let s = 7;
  const atzar = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) {
    const lat = l[0][0] + atzar() * (l[1][0] - l[0][0]), lon = l[0][1] + atzar() * (l[1][1] - l[0][1]), v = await im.punt(lat, lon); if (!v || typeof v === 'string') { continue; }
    const q = (Math.floor((y(l[1][0]) - y(lat)) / (y(l[1][0]) - y(l[0][0])) * b.height) * b.width + Math.floor((lon - l[0][1]) / (l[1][1] - l[0][1]) * b.width)) * 4;
    if (d[q + 3] > 40 && d[q + 2] > d[q] + 40 && d[q] < 100) { r.neu++; if (v.nou) { r.nova++; } } else if (d[q + 3] <= 40) { r.sense++; if (v.g > 0 && !v.nou) { r.vella++; } }
  }
  return r;
}"""

# El que fa servir l'evolució d'un punt per refer-ne els altres dies
PUNT = """async () => {
  const surt = [];
  for (let i = 0; i < 60; i++) {
    const o = Gruix.punt(42.3 + (i * 7 % 40) * 0.0125, 0.7 + i * 0.03);
    surt.push(o && [o.lat.toFixed(9), o.lon.toFixed(9), o.d, o.passat, await o.valor().catch(() => null)]);
  }
  return surt;
}"""

RUTES = """async (rutes) => {
  const d = (await (await fetch('dades/actual.json')).json()).mapa.data, surt = {};
  for (const k in rutes) { surt[k] = (await Gruix.ruta(d, rutes[k])).g; }
  return { surt, ample: matchMedia('(max-width: 800px)').matches };
}"""

# Tres mapes: el de tota l'àrea (vell), el mateix amb la data nova a tot arreu (nou), i el de la regla (est). Com que la capa de neu és
# la mateixa, l'únic que canvia és des de quin dia es compta el que ha nevat allà on la imatge no veia neu
ZONES_EST = ('Ter - Freser', 'Prepirineu')
EST = """async ([zones, n, petit, data, traces]) => {
  const m = (await (await fetch('dades/actual.json')).json()).mapa, l = m.limits, geo = await (await fetch('dades/zones.geojson')).json();
  const est = { data, zones: Object.fromEntries(zones.map((z) => [z, {}])), mapa: { ...m, data } }, y = (g) => Math.log(Math.tan(Math.PI / 4 + g * Math.PI / 360));
  const te = Gruix.nucli.deZonesNoves(geo, est), vell = { ...m, data: '%s' }, fet = { est: [], te: [] };
  let s = 7; const sort = () => (s = s * 16807 %% 2147483647) / 2147483647, punts = [];
  for (let i = 0; i < n; i++) { punts.push([l[0][0] + sort() * (l[1][0] - l[0][0]), 1.2 + sort() * (l[1][1] - 1.2)]); }
  for (const p of punts) { fet.te.push(te(y(p[0]), p[1])); }
  const im = await Gruix.imatge({ mapa: vell, est, petit });
  for (const p of punts) { const v = await im.punt(...p); fet.est.push(v && [v.g, v.data, v.vist]); }
  if (traces) { fet.rutes = {}; for (const k in traces) { const [a, b, c] = [await Gruix.ruta(vell.data, traces[k], est), await Gruix.ruta(vell.data, traces[k]), await Gruix.ruta(data, traces[k])]; fet.rutes[k] = [a.g, a.dates, b.g, c.g]; } }
  return fet;
}"""
SOL = """async ([n, data]) => {
  const m = (await (await fetch('dades/actual.json')).json()).mapa, l = m.limits, im = await Gruix.imatge({ mapa: { ...m, data }, petit: false }), v = [];
  let s = 7; const sort = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) { const p = [l[0][0] + sort() * (l[1][0] - l[0][0]), 1.2 + sort() * (l[1][1] - 1.2)], x = await im.punt(...p); v.push(x && [x.g, x.data, x.vist]); }
  return v;
}"""


def prova_est(p, base, dades, mal):
    # Les lectures de prova pugen 6 cm les últimes 12 hores i fa vuit dies que n'hi ha: les dates han de quedar una a cada banda de la nevada
    avui = dt.datetime.now(dt.timezone.utc).date()
    vell, nou, n = str(avui - dt.timedelta(days=6)), str(avui), 2500

    def obre(fes, arg):
        br, pg = pagina(p, base, dades, 1200, 844, mal, 'zones amb una imatge més nova')
        pg.route('**/buida.html', lambda r: r.fulfill(content_type='text/html', body='<meta charset="utf-8"><body></body>'))
        pg.goto(base + 'buida.html')
        for js in ('comu.js', 'xema-mapa.js', 'gruix.js'):   # comu.js: lecturesGruix
            pg.add_script_tag(url=base + js)
        try:
            return pg.evaluate(fes, arg)
        finally:
            br.close()
    A, B = obre(SOL, [n, vell]), obre(SOL, [n, nou])
    gran, petita = (obre(EST % vell, [list(ZONES_EST), n, petit, nou, None if petit else rutes()]) for petit in (False, True))
    esperat = [b if te else a for a, b, te in zip(A, B, gran['te'])]
    canvien = sum(1 for a, b, te in zip(A, B, gran['te']) if te and a and a[0] != b[0])
    dif, mob = [x for x in zip(esperat, gran['est']) if x[0] != x[1]], [x for x in zip(gran['est'], petita['est']) if x[0] != x[1]]
    print('zones amb una imatge més nova: %d punts, %d hi canvien; %d de diferents del que toca, %d al mòbil' % (sum(map(bool, A)), canvien, len(dif), len(mob)))
    if canvien < 30 or dif or mob:
        mal.append('zones amb una imatge més nova: %d punts hi canvien; mal calculats: %s; al mòbil: %s' % (canvien, dif[:3], mob[:3]))
    punts = [q for g, d, a, b in gran['rutes'].values() for q in zip(g, d, a, b)]
    dif = [q for q in punts if q[0] != (q[3] if q[1] == nou else q[2])]
    print('rutes amb zones de dues dates: %d punts de la nova i %d de l\'altra, %d de mal calculats' % (sum(q[1] == nou for q in punts), sum(q[1] == vell for q in punts), len(dif)))
    if dif or not any(q[1] == nou and q[2] != q[3] for q in punts) or not any(q[1] == vell for q in punts):
        mal.append('rutes amb zones de dues dates: %d punts mal calculats: %s' % (len(dif), dif[:3]))


def rutes():
    """Un de cada tres punts de les rutes publicades, com els dona ruta.js. La neu és inventada: n'hi ha a partir de 2.000 m."""
    surt = {}
    for f in sorted(glob.glob(os.path.join(ARREL, 'dades', 'rutes', 'gpx', '*.gpx'))):
        with open(f, encoding='utf-8') as g:
            p = re.findall(r'<trkpt lat="([\d.]+)" lon="([\d.]+)">\s*<ele>([\d.]+)', g.read())
        surt[os.path.basename(f)] = [{'lat': float(a), 'lon': float(b), 'alt': float(z), 'neu': int(float(z) >= 2000)} for a, b, z in p[::3]]
    return surt


def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Silenci, directory=ARREL))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base, mal, dades = 'http://127.0.0.1:%d/' % srv.server_port, [], estacions()

    with sync_playwright() as p:
        for regio in ('', 'andorra'):
            surt = []
            for petit in (False, True):     # cada mida en una pàgina: la graella es prepara un sol cop
                br, pg = pagina(p, base, dades, 1200, 844, mal, 'imatge')
                pg.route('**/buida.html', lambda r: r.fulfill(content_type='text/html', body='<meta charset="utf-8"><body></body>'))
                pg.goto(base + 'buida.html')
                pg.evaluate("(r) => { if (r) { window.regio = r; } }", regio)
                pg.add_script_tag(url=base + 'gruix.js')
                surt.append([pg.evaluate(IMATGE, [dia, PUNTS, regio, petit]) for dia in DIES])
                br.close()
            for dia, gran, petita in zip(DIES, *surt):
                neu, dif = sum(1 for v in gran if v and v['g']), [(a, b) for a, b in zip(gran, petita) if a != b]
                print('%s, %s: %d punts amb neu, %d de diferents' % (regio or 'portada', dia, neu, len(dif)))
                if neu < 200:
                    mal.append('%s, %s: només %d punts amb neu, la prova no serveix' % (regio or 'portada', dia, neu))
                if dif:
                    mal.append('%s, %s: el mòbil diu un altre gruix a %d punts: %s' % (regio or 'portada', dia, len(dif), dif[:2]))

        br, pg = pagina(p, base, dades, 1200, 844, mal, 'imatge pintada al 3D')
        pg.route('**/buida.html', lambda r: r.fulfill(content_type='text/html', body='<meta charset="utf-8"><body></body>'))
        pg.goto(base + 'buida.html')
        pg.add_script_tag(url=base + 'gruix.js')
        for cas in PINTADES:
            r = pg.evaluate(PINTADA, list(cas) + [PUNTS])
            print('3D, %s: %s' % (cas[0], r))
            # Pocs, a la vora de les clapes: les dues graelles no tenen els píxels exactament al mateix lloc
            if r['neu'] < 100 or r['nova'] > 0.1 * r['neu'] or r['vella'] > 0.1 * r['sense']:
                mal.append('3D, %s: el gruix contradiu la neu que es pinta: %s' % (cas[0], r))
        br.close()

        prova_est(p, base, dades, mal)

        surt, traces = [], rutes()
        for amplada in (1366, 390):
            br, pg = pagina(p, base, dades, amplada, 844, mal, 'rutes a %d px' % amplada)
            pg.route('**/buida.html', lambda r: r.fulfill(content_type='text/html', body='<meta charset="utf-8"><meta name="viewport" content="width=device-width"><body></body>'))
            pg.goto(base + 'buida.html')
            for js in ('comu.js', 'xema-mapa.js', 'gruix.js'):   # comu.js: lecturesGruix
                pg.add_script_tag(url=base + js)
            surt.append(pg.evaluate(RUTES, traces))
            br.close()
        (gran, petita), n = [x['surt'] for x in surt], sum(1 for x in surt[0]['surt'].values() for g in x if g)
        dif = [k for k in gran if gran[k] != petita[k]]
        print('rutes: %d, amb %d punts amb neu; %d rutes de diferents' % (len(gran), n, len(dif)))
        if n < 200 or surt[0]['ample'] or not surt[1]['ample']:
            mal.append('rutes: %d punts amb neu i pantalles %s: la prova no serveix' % (n, [x['ample'] for x in surt]))
        if dif:
            mal.append('rutes: el mòbil diu un altre gruix a %d rutes: %s' % (len(dif), dif[:3]))

        def engega(amplada, alt=844):
            br, pg = pagina(p, base, dades, amplada, alt, mal, 'fitxa a %d px' % amplada)
            pg.goto(base + 'index.html', wait_until='domcontentloaded')
            pg.evaluate("document.getElementById('mapa-neu').scrollIntoView()")
            pg.wait_for_selector('#boto-gruix', state='attached', timeout=30000)
            pg.wait_for_function("document.querySelector('path.zona-contorn')", timeout=30000)
            pg.evaluate("document.getElementById('boto-gruix').click()")
            pg.wait_for_selector('.amb-gruix', state='attached')
            return br, pg

        def tria(pg, dia, mode):
            if dia:
                pg.wait_for_function("[...document.querySelectorAll('[data-dia]')].some((e) => e.type === 'date')")
                pg.evaluate("""(d) => { const i = [...document.querySelectorAll('[data-dia]')].find((e) => e.type === 'date');
                  i.value = d; i.dispatchEvent(new Event('change', { bubbles: true })); }""", dia)
            pg.wait_for_timeout(2500)
            pg.evaluate("(m) => { const b = document.querySelector('[data-mode=' + m + ']'); if (b) { b.click(); } }", mode)
            pg.wait_for_timeout(2500)

        (br1, mobil), (br2, ordinador) = engega(390), engega(1366)
        for dia, mode in MODES:
            textos = []
            for pg in (ordinador, mobil):
                tria(pg, dia, mode)
                textos.append(pg.evaluate(FITXA))
            plens = [t for t in textos[0] if t]
            dif = [(a, b) for a, b in zip(*textos) if a != b]
            print('fitxa, %s, %s: %d punts amb text, %d de diferents' % (dia or 'avui', mode, len(plens), len(dif)))
            if len(set(plens)) < 5:
                mal.append('fitxa, %s, %s: gairebé no hi ha res per comparar (%s)' % (dia or 'avui', mode, plens[:2]))
            if dif:
                mal.append('fitxa, %s, %s: %d textos diferents: %s' % (dia or 'avui', mode, len(dif), dif[:2]))
            punts = [pg.evaluate(PUNT) for pg in (ordinador, mobil)]
            plens = sum(1 for x in punts[0] if x and x[4] and x[4]['g'])
            dif = [(a, b) for a, b in zip(*punts) if a != b]
            print('evolució, %s: %d punts amb neu, %d de diferents' % (dia or 'avui', plens, len(dif)))
            if plens < 5 or dif:
                mal.append('evolució, %s: %d punts amb neu i %d de diferents: %s' % (dia or 'avui', plens, len(dif), dif[:2]))
        br1.close()
        br2.close()

        for amplada, alt in ((390, 844), (844, 390)):
            br, pg = engega(amplada, alt)
            pg.wait_for_timeout(3000)
            pg.evaluate("""() => { const f = L.Popup.prototype.openOn; L.Popup.prototype.openOn = function (m) { window.mapaProva = m; return f.call(this, m); };
              document.getElementById('mapa-int').scrollIntoView({ block: 'center' }); }""")
            pg.wait_for_timeout(500)
            for _ in range(5):
                q = pg.evaluate(PINTAT)
                if q:
                    pg.mouse.click(*q)
                pg.wait_for_timeout(1800)
                if pg.query_selector('.punt-pop'):
                    break
            pg.wait_for_timeout(9000)       # el temps màxim d'espera d'una peça és de 8 s
            abans = pg.evaluate(FITXES)
            pg.evaluate("() => { if (window.mapaProva) { window.mapaProva.fire('moveend'); } }")
            pg.wait_for_timeout(1000)
            ara = pg.evaluate(FITXES)
            print('toc a %dx%d: %d fitxa' % (amplada, alt, len(ara)))
            if not ara or any('Calculant' in t for t in abans + ara) or abans != ara:
                mal.append('toc a %dx%d: la fitxa no queda com era quan el mapa es mou: %s -> %s' % (amplada, alt, [t[-90:] for t in abans], [t[-90:] for t in ara]))
            br.close()

        br, mobil = engega(390)
        mobil.route('**/gruix/peces/**', lambda r: r.abort())
        tria(mobil, *MODES[1])
        t = mobil.evaluate(FITXA)
        if any('Calculant' in x for x in t) or not any('Gruix estimat' in x for x in t):
            mal.append('sense xarxa, la fitxa del mòbil es queda sense gruix: %s' % [x for x in t if x][:2])
        br.close()

    for m in mal:
        print('::error::' + m)
    if not mal:
        print('El gruix d\'un punt és el mateix al mòbil i a l\'ordinador.')
    sys.exit(1 if mal else 0)


if __name__ == '__main__':
    main()
