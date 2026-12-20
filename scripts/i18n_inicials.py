#!/usr/bin/env python3
"""Torna a fer i18n/inicials.json: els textos del diccionari que el navegador fa servir mentre es carrega
cada pàgina en castellà i en anglès (mòbil i ordinador, baixant fins al final).

scripts/idiomes.py posa a i18n/<idioma>.js (el diccionari que es carrega a la capçalera) aquests textos i els que
surten al codi o a les dades; la resta va a i18n/<idioma>-resta.js, que i18n/idioma.js demana quan la pàgina ja
s'ha carregat (i llavors torna a traduir el que s'hagués quedat en català). Passa-ho quan s'afegeixin pàgines o
blocs nous; sense passar-ho no es trenca res: com a molt, un text surt en català un moment fins que arriba la resta.

Ús:  python scripts/i18n_inicials.py      (cal: pip install playwright && playwright install chromium)
     després: python scripts/idiomes.py
"""
import functools, glob, http.server, json, os, threading

from playwright.sync_api import sync_playwright

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Silenci(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def diccionari_sencer(idi):
    d = json.load(open(os.path.join(ARREL, 'i18n', idi + '.json'), encoding='utf-8'))
    d = {k: v for k, v in d.items() if v and '<' not in k and len(k) < 400}
    return 'window.I18N=%s;\n' % json.dumps({'idioma': idi, 't': d}, ensure_ascii=False, separators=(',', ':'))


def idioma_que_registra():
    s = open(os.path.join(ARREL, 'i18n', 'idioma.js'), encoding='utf-8').read()
    canvis = [
        ("    if (T[s]) { return T[s]; }", "    if (T[s]) { (window.__usats = window.__usats || {})[s] = 1; return T[s]; }"),
        ("    if (m && T[m[1]]) { return T[m[1]] + m[2]; }", "    if (m && T[m[1]]) { (window.__usats = window.__usats || {})[m[1]] = 1; return T[m[1]] + m[2]; }"),
        ("    TP[pk] = pv;", "    TP[pk] = pv; (window.__tpk = window.__tpk || {})[pk] = k;"),
        ("      if (vals.length && TP[p] != null) { r = omple(TP[p], vals); }",
         "      if (vals.length && TP[p] != null) { (window.__usats = window.__usats || {})[window.__tpk[p]] = 1; r = omple(TP[p], vals); }"),
    ]
    for a, b in canvis:
        if a not in s:
            raise SystemExit('i18n/idioma.js ha canviat: actualitza els canvis de scripts/i18n_inicials.py (%s)' % a.strip())
        s = s.replace(a, b, 1)
    return s


def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Silenci, directory=ARREL))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = 'http://127.0.0.1:%d/' % srv.server_address[1]
    dic = {idi: diccionari_sencer(idi) for idi in ('es', 'en')}
    reg = idioma_que_registra()
    pags = []
    for idi in ('es', 'en'):
        pags += sorted(os.path.relpath(p, ARREL).replace(os.sep, '/') for p in glob.glob(os.path.join(ARREL, idi, '**', '*.html'), recursive=True))
        pags += [idi + '/muntanya.html#pica-estats', idi + '/muntanya.html#punt=42.6000,1.0000', idi + '/index.html#presenta']
    usats = set()
    with sync_playwright() as pw:
        br = pw.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
        for mida in ({'width': 412, 'height': 915, 'is_mobile': True, 'has_touch': True, 'device_scale_factor': 2.6}, {'width': 1440, 'height': 900}):
            mobil = mida.pop('is_mobile', False)
            ctx = br.new_context(viewport={'width': mida['width'], 'height': mida['height']}, is_mobile=mobil, has_touch=mida.get('has_touch', False),
                                 device_scale_factor=mida.get('device_scale_factor', 1), service_workers='block')
            ctx.route(lambda u: not u.startswith(base), lambda r: r.abort())
            ctx.route('**/i18n/es.js*', lambda r: r.fulfill(content_type='text/javascript', body=dic['es']))
            ctx.route('**/i18n/en.js*', lambda r: r.fulfill(content_type='text/javascript', body=dic['en']))
            ctx.route('**/i18n/idioma.js*', lambda r: r.fulfill(content_type='text/javascript', body=reg))
            for p in pags:
                pg = ctx.new_page()
                try:
                    pg.goto(base + p, wait_until='load', timeout=60000)
                    pg.wait_for_timeout(1500)
                    alt = pg.evaluate('document.documentElement.scrollHeight')
                    for y in range(0, alt, 800):
                        pg.evaluate('y => scrollTo(0, y)', y)
                        pg.wait_for_timeout(60)
                    pg.wait_for_timeout(1500)
                    usats |= set(pg.evaluate('Object.keys(window.__usats || {})'))
                except Exception as e:
                    print('ERROR', p, e)
                pg.close()
            ctx.close()
        br.close()
    srv.shutdown()
    json.dump(sorted(usats), open(os.path.join(ARREL, 'i18n', 'inicials.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    print('%d textos fets servir en arrencar (%d pàgines)' % (len(usats), len(pags)))


if __name__ == '__main__':
    main()
