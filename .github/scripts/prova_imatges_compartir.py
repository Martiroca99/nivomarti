"""Imatges que es comparteixen des del web, i textos sobre les fotos i el mapa (revisió del 26-12-2026).

  - cada imatge (cim, zona, fons, racó, postal, gràfic, full de zona, gruix) porta el logo nou, dibuixat i no un «❄»;
  - cap text de la imatge no en trepitja un altre ni surt de la vora (la story del racó hi posava les fonts sobre els mesos,
    i el títol llarg d'un gràfic quedava tallat);
  - Postals: el nom i la data van a sota de la foto, no a sobre; la pista del visor no tapa la foto pel mig;
  - Crònica: el dia de la pel·lícula no tapa l'Aran i el «Destacat» va sota el mapa, sencer.

python3 .github/scripts/prova_imatges_compartir.py [nom…]   (cal: pip install playwright && playwright install chromium)
"""
import concurrent.futures
import functools
import http.server
import json
import os
import sys
import threading
import urllib.parse

from playwright.sync_api import sync_playwright

from prova_mapa_gran import TESELA, Silenci, estacions

ARREL = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
ARAN = urllib.parse.quote('Aran - Franja Nord de la Pallaresa')

# Apunta què es dibuixa a cada llenç; quan se'n fa una imatge (toBlob), mira el logo i els textos
ESPIA = r"""(() => {
  try { sessionStorage.setItem('portada-vista', '1'); localStorage.setItem('portada-vista', '1');
    localStorage.setItem('raco', JSON.stringify({ t: 'cim', tipus: 'cim', id: 'besiberri', nom: 'Besiberri Nord', lat: 42.6, lon: 0.82, alt: 3009 })); } catch (e) {}
  const P = CanvasRenderingContext2D.prototype, C = HTMLCanvasElement.prototype, reg = new WeakMap();
  const de = c => { if (!reg.has(c)) reg.set(c, { logo: 0, textos: [] }); return reg.get(c); };
  const dib = P.drawImage, tex = P.fillText, net = P.clearRect, blob = C.toBlob;
  P.drawImage = function (im) { if (/icona-192/.test(im.currentSrc || im.src || '')) de(this.canvas).logo++; return dib.apply(this, arguments); };
  P.fillText = function (t, x, y) { const m = this.measureText(t), T = this.getTransform();
    if (String(t).trim() && T.b === 0 && this.globalAlpha > .2) de(this.canvas).textos.push({ t: String(t), x0: T.a * (x - m.actualBoundingBoxLeft) + T.e, x1: T.a * (x + m.actualBoundingBoxRight) + T.e,
      y0: T.d * (y - m.actualBoundingBoxAscent) + T.f, y1: T.d * (y + m.actualBoundingBoxDescent) + T.f });
    return tex.apply(this, arguments); };
  P.clearRect = function (x, y, w, h) { if (!x && !y && w >= this.canvas.width) reg.delete(this.canvas); return net.apply(this, arguments); };
  C.toBlob = function () { const r = de(this), o = [], W = this.width, H = this.height, L = r.textos;
    if (!r.logo) o.push('no hi ha el logo');
    L.forEach((a, i) => { if (/❄/.test(a.t)) o.push('encara hi ha un «❄»');
      if (a.x0 < 0 || a.x1 > W || a.y0 < 0 || a.y1 > H) o.push('text fora de la imatge: «' + a.t + '»');
      L.slice(i + 1).forEach(b => { if (a.t !== b.t && Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 2 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 2) o.push('«' + a.t + '» trepitja «' + b.t + '»'); }); });
    const peu = L.find(a => /^(Relleu|Relieve|Real relief)/i.test(a.t)), mesos = L.filter(a => /^(oct|nov|des|dic|dec|gen|ene|jan|feb|febr)\.?$/i.test(a.t));
    if (peu && mesos.some(a => a.y1 > peu.y0 - 6)) o.push('el peu trepitja els mesos del gràfic');
    if (H === 1920 && !(peu && mesos.length)) o.push('la story ja no té els mesos o el peu que mira la prova');
    window.__imatge = { mides: W + 'x' + H, textos: L.length, errors: [...new Set(o)] };
    return blob.apply(this, arguments); };
  navigator.share = async () => {}; navigator.canShare = () => true;
})()"""

GRAFIC = """async () => { const b = [...document.querySelectorAll('.grafic .cap-grafic .boto-comparteix')][0]; b.scrollIntoView({ block: 'center' });
  await new Promise(ok => setTimeout(ok, 3500)); b.click(); await new Promise(ok => setTimeout(ok, 400)); document.querySelector('[data-acc=sistema]').click(); }"""
IMATGES = {
    'postal': ('postals.html#2026-12-15', '.pv-comp', "() => document.querySelector('.pv-comp').click()"),
    'cim': ('cims/besiberri.html', '.tg-obre', "() => document.querySelector('.tg-obre').click()"),
    'zona': ('index.html#zona=' + ARAN, '#fz-comparteix', "() => document.getElementById('fz-comparteix').click()"),
    'fons': ('index.html#zona=' + ARAN, '#fz-fons', "() => document.getElementById('fz-fons').click()"),
    'racó': ('index.html', '#rr-story', "() => document.getElementById('rr-story').click()"),
    'gràfic': ('clima.html', '.grafic .cap-grafic .boto-comparteix', GRAFIC),
    'full de zona': ('panell.html?zona=Ter-Freser', '#comparteix', "() => document.getElementById('comparteix').click()"),
    'gruix': ('index.html#gruix', '[data-envia]', "() => document.querySelector('[data-envia]').click()"),
}
IDIOMES = {'ca': lambda u: u, 'es': lambda u: u.replace('panell.html?', 'panell.html?idioma=es&') if u.startswith('panell') else 'es/' + u,
           'en': lambda u: u.replace('panell.html?', 'panell.html?idioma=en&') if u.startswith('panell') else 'en/' + u}

POSTALS = """() => { const o = []; document.querySelectorAll('.postal-t').forEach(t => { const f = t.querySelector('img').getBoundingClientRect(), x = t.querySelector('b').getBoundingClientRect();
  if (x.top < f.bottom - 1) o.push('el nom de la postal tapa la foto: ' + t.querySelector('b').textContent); }); if (!document.querySelector('.postal-t')) o.push('no hi ha cap postal'); return o; }"""
VISOR = """() => { const p = document.querySelector('.pv-pista').getBoundingClientRect(), o = []; if (p.height && p.bottom > innerHeight * .35) o.push('la pista del visor tapa el mig de la foto');
  document.querySelectorAll('.pv-titol span').forEach(s => { if (s.getBoundingClientRect().right > innerWidth) o.push('text tallat al visor: ' + s.textContent); }); return o; }"""
CRONICA = """() => { const o = [], r = s => document.querySelector(s).getBoundingClientRect(), m = r('.cr-film-marc'), d = r('.cr-film-dia'), x = r('#cr-records'), t = document.getElementById('cr-records');
  if (d.width && d.left < m.left + m.width * .22) o.push('el dia tapa l\\'Aran'); if (d.height > 34) o.push('el dia del mapa, en dues ratlles');
  if (x.height && x.top < m.bottom) o.push('el «Destacat» empeny el mapa'); if (t.scrollHeight > t.clientHeight + 2 || t.querySelector('.plega-mes')) o.push('el «Destacat» no es veu sencer');
  document.querySelectorAll('#av-darrers .av-text').forEach(e => { if (/\\d km²/.test(e.textContent)) o.push('xifra i unitat separables: ' + e.textContent.slice(0, 60)); }); return o; }"""


def fora(lectures):
    """La xarxa de fora, tallada; les estacions (el gruix les necessita), amb lectures inventades."""
    lect, est = lectures

    def respon(r):
        u = r.request.url
        cos = est if 'yqwd-vj5e' in u else (lect if '38' in u.split('codi_variable')[-1][:12] else []) if 'nzvn-apee' in u else None
        if r.request.resource_type == 'image':
            r.fulfill(status=200, content_type='image/png', body=TESELA)
        elif cos is None:
            r.abort()
        else:
            r.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps(cos))
    return respon


def prova(base, respon, cas):
    """Un cas (una imatge en un idioma, o les pàgines a una amplada), amb el seu navegador: així se'n poden passar uns quants alhora."""
    nom, on = cas
    errors, txt = [], ''
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None)
        ctx = br.new_context(viewport={'width': on if nom == 'pàgines' else 390, 'height': 844}, is_mobile=True, has_touch=True, service_workers='block', locale='ca-ES',
                             timezone_id='Europe/Madrid')
        ctx.route(lambda u: not u.startswith((base, 'blob:', 'data:')), respon)
        ctx.add_init_script(ESPIA)
        pg = ctx.new_page()
        if nom == 'pàgines':
            for u in ('postals.html', 'en/postals.html', 'cronica.html', 'es/cronica.html'):
                pg.goto(base + u, wait_until='load', timeout=45000)
                pg.wait_for_timeout(2500)
                errors += ['%s a %d px: %s' % (u, on, e) for e in pg.evaluate(CRONICA if 'cronica' in u else POSTALS)]
                if 'postals' in u:
                    pg.evaluate("document.querySelector('.postal-t').click()")
                    pg.wait_for_timeout(1200)
                    errors += ['%s a %d px: %s' % (u, on, e) for e in pg.evaluate(VISOR)]
            txt = 'postals i crònica a %d px' % on
        else:
            url, espera, fes = IMATGES[nom]
            try:
                pg.goto(base + IDIOMES[on](url), wait_until='load', timeout=45000)
                pg.wait_for_selector(espera, state='attached', timeout=25000)
                pg.wait_for_timeout(2500)
                pg.evaluate('window.__imatge = null')
                pg.evaluate(fes)
                pg.wait_for_function('window.__imatge', timeout=25000)
                r = pg.evaluate('window.__imatge')
                txt = 'imatge «%s» (%s): %s, %d textos' % (nom, on, r['mides'], r['textos'])
                if r['textos'] < 2:
                    r['errors'].append('la imatge no té textos: la prova no mira res')
                errors += ['imatge «%s» (%s): %s' % (nom, on, e) for e in r['errors']]
            except Exception as e:
                errors.append('imatge «%s» (%s): no s\'ha fet (%s)' % (nom, on, str(e).split('\n')[0]))
        br.close()
    return txt, errors


def main(tria):
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Silenci, directory=ARREL))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = 'http://127.0.0.1:%d/' % srv.server_address[1]
    respon = fora(estacions())
    casos = [(n, i) for n in IMATGES for i in IDIOMES] + [('pàgines', 320), ('pàgines', 390)]
    casos = [c for c in casos if not tria or c[0] in tria]
    with concurrent.futures.ThreadPoolExecutor(3) as fils:
        surt = list(fils.map(lambda c: prova(base, respon, c), casos))
    srv.shutdown()
    errors = [e for _, es in surt for e in es]
    print('\n'.join(t for t, _ in surt if t))
    for e in errors:
        print('::error::' + e)
    print('Imatges per compartir: %d casos, %d problemes' % (len(casos), len(errors)))
    return 1 if errors or not casos else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
