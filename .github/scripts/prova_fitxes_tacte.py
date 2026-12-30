"""Fitxes de rutes i refugis al navegador: el que es toca, el que falla i el que s'envia (revisió del 30-12-2026).

  - la imatge per compartir d'una ruta deia «99 % de les pistes amb neu» i «perill d'allaus avui» sense cap data;
  - resseguir les setmanes amb el dit obria una altra ruta;
  - la casella del perill d'allaus no portava al butlletí de l'ICGC, i si no arribava no deia on mirar-lo;
  - si «dades/actual.json» no arribava, el mapa sortia sense neu i sense dir res, com si no n'hi hagués;
  - el perfil i la graella de setmanes no es podien llegir amb el teclat;
  - al mòbil, l'avís del bosc quedava plegat, i «A la muntanya» deia «sense neu» on la fitxa del refugi deia que no es veu;
  - al paper, la graella de setmanes i les llegendes sortien en blanc;
  - «laneuenxifres.cat/rutes/» i «/refugis/» acabaven a la pàgina d'error.
El butlletí és inventat i la resta de fonts externes es tallen.

python3 .github/scripts/prova_fitxes_tacte.py   (cal: pip install playwright && playwright install chromium)
"""
import datetime as dt
import functools
import http.server
import json
import os
import re
import sys
import threading
import zoneinfo

from playwright.sync_api import sync_playwright

from prova_imatges_compartir import ESPIA
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'scripts'))
from llocs_pagines import TR  # noqa: E402
from prova_mapa_gran import TESELA, Silenci

ARREL = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
RUTA = 'rutes/gran-tuc-colomers.html'       # dues zones del butlletí, i un nom llarg
AVUI = dt.datetime.now(zoneinfo.ZoneInfo('Europe/Madrid')).date()
TEXTOS = {'ca': ('de la ruta amb neu', r"^PERILL D'ALLAUS (EL |L['’])\d+ (DE |D['’])", 'emès'), 'es': ('de la ruta con nieve', r'^PELIGRO DE ALUDES EL \d+ DE ', 'emitido'),
          'en': ('of the route with snow', r'^AVALANCHE DANGER, \d+ ', 'issued')}
mal = []


def ok(be, text, detall=''):
    print(('  bé   ' if be else '::error::') + text + ('' if be else ' · %s' % str(detall)[:500]))
    if not be:
        mal.append(text)


def butlleti(emes, fins):
    z = lambda nom, a, b, t: {'nom_zona': nom, 'databutlleti': str(emes), 'datavalidesabutlleti': str(fins), 'problems': [], 'grau_perill_primari': a, 'grau_perill_secundari': b, 'perill_text': t}
    return [z('Aran - Franja Nord de la Pallaresa', '3', None, 'MARCAT (3) a tot el sector.'), z('Ribagorçana - Vall Fosca', '2', '3', 'MODERAT (2) per sota de 2400 m, MARCAT (3) per sobre.')]


def obre(br, base, pag, ample=390, bpa=None, tapa=(), mobil=True):
    ctx = br.new_context(viewport={'width': ample, 'height': 844 if mobil else 900}, is_mobile=mobil, has_touch=mobil, service_workers='block', locale='ca-ES', timezone_id='Europe/Madrid')

    def respon(r):
        u = r.request.url
        if u.startswith((base, 'blob:', 'data:')):
            if any(t in u for t in tapa):
                r.abort()
            else:
                r.continue_()
        elif 'bpa.icgc.cat/api' in u and bpa is not None:
            r.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps(bpa))
        elif r.request.resource_type == 'image':
            r.fulfill(status=200, content_type='image/png', body=TESELA)
        else:
            r.abort()
    ctx.route('**/*', respon)
    ctx.add_init_script(ESPIA)
    ctx.add_init_script("const f = CanvasRenderingContext2D.prototype.fillText; window.__t = []; CanvasRenderingContext2D.prototype.fillText = function (t) { window.__t.push(String(t)); return f.apply(this, arguments); };")
    # window.__ample: separació entre lletres, per imitar un mòbil o un servidor amb una lletra de sistema més ampla
    ctx.add_init_script("for (const m of ['measureText', 'fillText']) { const f = CanvasRenderingContext2D.prototype[m]; CanvasRenderingContext2D.prototype[m] = function () { this.letterSpacing = window.__ample || '0px'; return f.apply(this, arguments); }; }")
    pg = ctx.new_page()
    pg.errors = []
    pg.on('pageerror', lambda e: pg.errors.append(str(e)))
    pg.goto(base + pag, wait_until='load', timeout=45000)
    return ctx, pg


CASELLA = "() => { const e = document.getElementById('rt-bpa'), a = e.querySelector('a[href*=\"bpa.icgc.cat\"]'); return { valor: e.querySelector('.valor').textContent.trim(), detall: e.querySelector('.detall').textContent, enllac: !!a && a.getBoundingClientRect().height > 0, grau: !!e.querySelector('.rt-grau') }; }"
net = lambda t: t.replace('\u00a0', ' ')


def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Silenci, directory=ARREL))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = 'http://127.0.0.1:%d/' % srv.server_address[1]
    dema = AVUI + dt.timedelta(days=1)
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None)
        for l, (neu, titol, emes) in TEXTOS.items():
            ctx, pg = obre(br, base, ('' if l == 'ca' else l + '/') + RUTA, bpa=butlleti(AVUI, dema))
            pg.wait_for_selector('#rt-bpa .rt-grau', timeout=20000)
            c = pg.evaluate(CASELLA)
            ok(c['enllac'] and emes in c['detall'], l + ': el perill d\'allaus porta l\'enllaç al butlletí i diu quan és', c)
            pg.wait_for_selector('.tg-obre', state='attached', timeout=20000)
            pg.wait_for_timeout(1500)
            pg.evaluate("() => { window.__imatge = null; window.__t = []; document.querySelector('.tg-obre').click(); }")
            pg.wait_for_function('window.__imatge', timeout=30000)
            t, im = [net(x) for x in pg.evaluate('window.__t')], pg.evaluate('window.__imatge')
            ok(neu in t and not any(re.search(r'pistes|pistas', x) for x in t), l + ': la imatge d\'una ruta parla de la ruta, no de pistes', t)
            ok(any(re.search(titol, x) for x in t) and any(emes in x for x in t), l + ': el perill d\'allaus de la imatge porta el dia i el butlletí', t)
            ok(not im['errors'], l + ': cap text de la imatge no en trepitja un altre', im['errors'])
            # Amb una part de la ruta tapada pels núvols, els titulars són més llargs i també hi han de cabre
            for frase, ample in [(f, None) for f in TR[l]['fr_part']] + [(max(TR[l]['fr_part'], key=len), '1.5px')]:
                pg.evaluate("([f, a]) => { window.__imatge = null; window.__t = []; window.__ample = a; document.querySelector('.m-frase').textContent = f; document.querySelector('.tg-obre').click(); }", [frase, ample])
                pg.wait_for_function('window.__imatge', timeout=30000)
                t, im = net(' '.join(pg.evaluate('window.__t'))), pg.evaluate('window.__imatge')
                ok(net(frase) in t and not im['errors'], l + ': el titular «%s» cap a la imatge%s' % (frase, ' amb una lletra més ampla' if ample else ''), im['errors'] or t)
            ok(not pg.errors, l + ': cap error de JavaScript', pg.errors)
            ctx.close()

        # Resseguir les setmanes amb el dit
        ctx, pg = obre(br, base, RUTA)
        pg.wait_for_timeout(1500)
        cel = pg.evaluate("""async () => { const g = document.querySelector('.lh-g[role=img]'); g.scrollIntoView({ block: 'center', behavior: 'instant' }); await new Promise(ok => setTimeout(ok, 400));
          const f = [...g.querySelectorAll('.lh-c')].slice(30, 60).map(c => { const r = c.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, c.dataset.t || '']; }); return f; }""")
        cdp = ctx.new_cdp_session(pg)
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': cel[4][0], 'y': cel[4][1]}]})
        for x, y, _ in cel[5:25]:
            cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x, 'y': y}]})
            pg.wait_for_timeout(16)
        tip = pg.evaluate("() => { const t = document.querySelector('.lh-tip'); return t.hidden ? '' : t.textContent; }")
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        pg.wait_for_timeout(900)
        ok(tip == cel[24][2] and pg.url.endswith(RUTA), 'resseguir les setmanes amb el dit en canvia l\'etiqueta i no la pàgina', (tip, cel[24][2], pg.url))
        ctx.close()

        # El butlletí que no arriba, i el caducat
        ctx, pg = obre(br, base, RUTA)
        pg.wait_for_function("document.querySelector('#rt-bpa .valor').textContent.includes('carregar')", timeout=40000)
        c = pg.evaluate(CASELLA)
        ok(c['enllac'] and not c['grau'], 'si el butlletí no arriba, ho diu i en deixa l\'enllaç', c)
        ctx.close()
        ctx, pg = obre(br, base, RUTA, bpa=butlleti(AVUI - dt.timedelta(days=4), AVUI - dt.timedelta(days=3)))
        pg.wait_for_function("document.querySelector('#rt-bpa .detall').textContent.includes('caducar')", timeout=20000)
        c = pg.evaluate(CASELLA)
        ok(c['enllac'] and not c['grau'] and c['valor'] == '–', 'un butlletí caducat no dona cap grau, i l\'enllaç hi és', c)
        ctx.close()

        # Teclat
        ctx, pg = obre(br, base, RUTA, ample=1280, mobil=False)
        pg.wait_for_timeout(1200)
        tip = lambda q: pg.evaluate("(q) => { const t = document.querySelector(q); return t && !t.hidden ? t.textContent : ''; }", q)
        pg.focus('svg.rt-perfil')
        for _ in range(3):
            pg.keyboard.press('ArrowRight')
        a = net(tip('.rt-perfil-caixa .ll-tip'))
        pg.keyboard.press('End')
        b = net(tip('.rt-perfil-caixa .ll-tip'))
        # Alt + fletxa i Cmd + fletxa són del navegador (enrere): la pàgina no se les ha de quedar
        pg.evaluate("window.addEventListener('keydown', (e) => { if (e.key.startsWith('Arrow')) { (window.__k = window.__k || []).push(e.defaultPrevented); } })")
        for q in ('svg.rt-perfil', '.lh-g[role=img]'):
            pg.focus(q)
            pg.keyboard.press('ArrowRight')
            pg.keyboard.press('Alt+ArrowLeft')
            pg.keyboard.press('Meta+ArrowLeft')
        ok(pg.evaluate('window.__k') == [True, False, False] * 2, 'les fletxes amb Alt o Cmd es deixen al navegador', pg.evaluate('window.__k'))
        pg.focus('svg.rt-perfil')
        pg.keyboard.press('Escape')
        ok(a.startswith('km 0,3') and b.startswith('km 11,') and not tip('.rt-perfil-caixa .ll-tip'), 'el perfil es llegeix amb les fletxes', (a, b))
        pg.focus('.lh-g[role=img]')
        pg.keyboard.press('ArrowRight')
        a = tip('.lh-tip')
        pg.keyboard.press('ArrowDown')
        b = tip('.lh-tip')
        ok(a and b and a != b, 'les setmanes es llegeixen amb les fletxes', (a, b))
        # Paper
        pg.emulate_media(media='print')
        paper = pg.evaluate("""() => { const c = document.querySelector('.lh-c.k0, .lh-c.k1'), l = document.querySelector('.llegenda-neu i'), f = getComputedStyle(document.querySelector('footer'));
          return [getComputedStyle(c).printColorAdjust, getComputedStyle(l).printColorAdjust, f.backgroundImage, f.backgroundColor]; }""")
        ok(paper == ['exact', 'exact', 'none', 'rgba(0, 0, 0, 0)'], 'al paper, la graella i les llegendes surten pintades i el peu sense fons', paper)
        ctx.close()

        # El mapa sense la capa de neu
        tapa = ['dades/actual.json']
        ctx, pg = obre(br, base, 'refugis/restanca.html', tapa=tapa)
        pg.evaluate("document.getElementById('ll-mapa').scrollIntoView({ block: 'center' })")
        pg.wait_for_selector('#ll-mapa > .fons-ko', timeout=25000)
        avis = pg.evaluate("document.querySelector('#ll-mapa > .fons-ko span').textContent")
        del tapa[:]
        pg.evaluate("document.querySelector('#ll-mapa > .fons-ko button').click()")
        pg.wait_for_timeout(2500)
        ok('neu' in avis and pg.evaluate("!!document.querySelector('#ll-mapa .capa-neu')"), 'si la capa de neu no arriba, el mapa ho diu i es pot tornar a provar', avis)
        ctx.close()

        # Una adreça retallada: GitHub Pages hi serveix 404.html, i d'allà a la llista
        with open(os.path.join(ARREL, '404.html'), encoding='utf-8') as f:
            pagina = f.read()
        for tros, on in (('rutes/', 'muntanya.html#llocs-rutes'), ('es/refugis', 'es/muntanya.html#llocs-refugis'), ('en/cims/', 'en/muntanya.html#llocs-cims')):
            ctx, pg = obre(br, base, 'com-funciona.html')
            ctx.route(base + tros, lambda r: r.fulfill(status=404, content_type='text/html', body=pagina))
            pg.goto(base + tros, wait_until='commit')
            try:
                pg.wait_for_url(base + on, timeout=15000)
                ok(pg.locator('#' + on.split('#')[1]).count() == 1, '/%s porta a la llista' % tros)
            except Exception:
                ok(False, '/%s porta a la llista' % tros, pg.url)
            ctx.close()

        # Un refugi dins del bosc: la mateixa frase a la fitxa i a «A la muntanya», i l'avís sense plegar
        with open(os.path.join(ARREL, 'dades', 'llocs.json'), encoding='utf-8') as f:
            d = json.load(f)
        idd = next((k for k, c in d['refugis'].items() if c['bosc'] >= 50 and c['pct'] is not None and c['pct'] < 15 and k not in (d.get('est') or {}).get('refugis', {})), None)
        if idd:
            for pre in ('', 'es/', 'en/'):
                ctx, pg = obre(br, base, pre + 'refugis/%s.html' % idd)
                pg.wait_for_timeout(1500)
                frase, plegat = pg.evaluate("() => [document.querySelector('.m-frase').textContent, document.querySelector('.m-explica').classList.contains('pl-tallat')]")
                ctx.close()
                ctx, pg = obre(br, base, pre + 'muntanya.html#ref-' + idd)
                try:
                    pg.wait_for_function("(t) => document.getElementById('f-frase').textContent === t", arg=frase, timeout=20000)
                    pg.wait_for_timeout(500)
                except Exception:
                    pass
                m = pg.evaluate("() => [document.getElementById('f-frase').textContent, document.getElementById('f-explica').textContent]")
                ok(m[0] == frase and not plegat and '%d\u00a0%%' % d['refugis'][idd]['bosc'] in m[1], '%s%s: el bosc es diu igual a la fitxa i a «A la muntanya»' % (pre, idd), (frase, plegat, m))
                ctx.close()
        br.close()
    srv.shutdown()
    print('%d errors.' % len(mal))
    return 1 if mal else 0


if __name__ == '__main__':
    sys.exit(main())
