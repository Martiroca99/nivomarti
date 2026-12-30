"""Postals: les fotos, el visor i els noms dels cims a les targetes per compartir (revisió del 30-12-2026).

  - cap foto de l'arxiu amb la neu cremada o les obagues negres (abans del revelat nou, fins a un 46 % i un 16 % de la foto);
  - la finestra de compartir es veu també amb el visor a pantalla completa, i en tancar-la el focus torna al botó;
  - cada foto s'anuncia a qui fa servir un lector de pantalla, i a la primera i la darrera el focus no es perd;
  - una foto que no arriba ho diu, i no deixa un requadre buit;
  - en tancar una postal oberta des d'un enllaç, la galeria queda a la mateixa postal;
  - a les targetes, la silueta fa la mateixa amplada que la de la capçalera: si no, els noms dels cims cauen en una altra muntanya.

python3 .github/scripts/prova_postals.py   (cal: pip install playwright pillow && playwright install chromium)
"""
import functools
import http.server
import json
import os
import sys
import threading

from PIL import Image
from playwright.sync_api import sync_playwright

from prova_mapa_gran import Silenci

ARREL = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.join(ARREL, 'xarxes'))
import silueta  # noqa: E402

REVISADES = '2026-12-15'    # només les ja fetes: una foto nova del robot no ha de poder aturar la publicació de les dades
POSTALS = json.load(open(os.path.join(ARREL, 'dades', 'postals.json'), encoding='utf-8'))['postals']
mal = []


def ok(be, nom, detall=''):
    print(('  bé   ' if be else '  MAL  ') + nom + ('' if be else ' · %s' % (detall,)), flush=True)
    if not be:
        mal.append(nom)


def fotos():
    pitjor = {'cremat': (0, ''), 'negre': (0, '')}
    for p in POSTALS:
        if p['d'] > REVISADES:
            continue
        h = Image.open(os.path.join(ARREL, p['p'])).convert('L').histogram()
        for k, v in (('cremat', sum(h[250:])), ('negre', sum(h[:5]))):
            pitjor[k] = max(pitjor[k], (100 * v / sum(h), p['d']))
    ok(pitjor['cremat'][0] < 4, 'la neu de les fotos no surt cremada', pitjor['cremat'])
    ok(pitjor['negre'][0] < 1, 'les obagues no surten negres', pitjor['negre'])


def targeta():
    """La carena pintada, columna per columna, contra la de l'SVG de la capçalera."""
    w, h, alt = 880, 460, 220
    im = silueta.fons(w, h, cota=9000, alt=alt, estels=False).convert('RGB')
    _, franges, (pxs, pys) = silueta.llegeix_svg()
    ample, dif = 1760, []
    for x in range(20, w - 20, 10):
        X = x * ample / w
        svg = min(ys[min(range(len(xs)), key=lambda i: abs(xs[i] - X))] for xs, ys in [(f['xs'], f['ys']) for f in franges] + [(pxs, pys)])
        # el cel és igual a tota la fila: la muntanya comença on la columna deixa de baixar de color com el cel (blau cada cop més clar)
        col = [sum(im.getpixel((x, y))) for y in range(h)]
        y = next((y for y in range(h - alt, h) if col[y] < col[y - 1] - 6), h)
        dif.append(abs(y - (h - alt + svg * alt / 220)))
    ok(sorted(dif)[len(dif) // 2] <= 3, 'la silueta de les targetes és la de la capçalera', 'mediana de %.0f px de diferència' % sorted(dif)[len(dif) // 2])


VEU = """() => { const f = document.querySelector('.tg-fons'); if (!f) return 'no hi és'; const b = f.querySelector('.tg-tanca').getBoundingClientRect();
  const e = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return f.contains(e) ? '' : 'la tapa ' + (e ? e.className || e.tagName : 'res'); }"""


def visor(br, base, pre, ample):
    n, nom = len(POSTALS), '%s a %d px: ' % (pre or 'ca', ample)
    ctx = br.new_context(viewport={'width': ample, 'height': 800}, service_workers='block', locale='ca-ES', timezone_id='Europe/Madrid')
    ctx.route(lambda u: not u.startswith((base, 'blob:', 'data:')), lambda r: r.abort())
    trencada = POSTALS[3]
    ctx.route(lambda u: trencada['f'] in u or trencada['p'] in u, lambda r: r.abort())
    pg, errors = ctx.new_page(), []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    diu = lambda: pg.evaluate("document.querySelector('.pv [role=status]').textContent")
    focus = lambda: pg.evaluate("document.activeElement.className")

    def fins(cond):         # espera que passi, i no un temps fix: amb la màquina carregada tot va més lent
        for _ in range(60):
            if cond():
                return True
            pg.wait_for_timeout(100)
        return False
    pg.goto(base + pre + 'postals.html', wait_until='load')
    pg.wait_for_selector('.postal-t')
    pg.locator('.postal-t').nth(3).scroll_into_view_if_needed()
    pg.wait_for_function("document.querySelectorAll('.postal-im[data-falla]').length === 1", timeout=8000)
    ok(True, nom + 'la foto que no arriba ho diu a la galeria')

    pg.locator('.postal-t').first.click()
    pg.wait_for_selector('.pv')
    pg.wait_for_timeout(500)
    pg.keyboard.press('ArrowRight')
    ok(fins(lambda: '2 / %d' % n in diu() and POSTALS[1]['nom'] in diu()), nom + 's\'anuncia la foto nova', diu())
    if pg.locator('.pv-ant').is_visible():      # al mòbil es passa amb el dit i no hi ha fletxes
        pg.locator('.pv-ant').focus()
        pg.keyboard.press('Enter')
        ok(fins(lambda: 'pv-seg' in focus()), nom + 'a la primera foto, el focus passa a l\'altra fletxa', focus())
        pg.keyboard.press('ArrowRight')
        pg.wait_for_timeout(450)
    for _ in range(2):
        pg.keyboard.press('ArrowRight')
        pg.wait_for_timeout(450)
    ok(fins(lambda: pg.evaluate("!!document.querySelector('.pv-zoom[data-falla], .pv [data-falla]')")), nom + 'la foto que no arriba ho diu al visor')
    pg.keyboard.press('ArrowRight')
    pg.wait_for_timeout(500)

    for mode in ('normal', 'pantalla completa'):
        if mode != 'normal':
            pg.evaluate("document.querySelector('.pv').requestFullscreen()")
            pg.wait_for_function("document.fullscreenElement")
            pg.wait_for_timeout(300)
        pg.locator('.pv-comp').click()
        pg.wait_for_selector('.tg-fons', timeout=15000)
        fins(lambda: not pg.evaluate(VEU))
        v = pg.evaluate(VEU)
        ok(not v, nom + 'la finestra de compartir es veu (%s)' % mode, v)
        if v:
            pg.evaluate("document.querySelector('.tg-tanca').click()")
        else:
            pg.locator('.tg-tanca').click()
        ok(fins(lambda: pg.evaluate("!document.querySelector('.tg-fons')") and 'pv-comp' in focus() and not pg.evaluate("[...document.querySelectorAll('.pv > *')].some(e => e.inert)")),
           nom + 'en tancar-la, el focus torna al botó (%s)' % mode, focus())
    pg.evaluate('document.exitFullscreen()')

    d = POSTALS[-2]['d']
    for com, fes in (('amb la creu', lambda: pg.locator('.pv-tanca').click()), ('amb el botó enrere', lambda: pg.go_back())):
        pg.goto('about:blank')
        pg.goto(base + pre + 'postals.html#' + d, wait_until='load')
        pg.wait_for_selector('.pv')
        pg.wait_for_timeout(500)
        fes()
        pg.wait_for_selector('.pv', state='detached')
        # el navegador hi torna a poc a poc: es mira on queda quan ja no es mou
        y = [None]
        fins(lambda: y.append(pg.evaluate('scrollY')) or len(y) > 8 and len(set(y[-6:])) == 1)
        r = pg.evaluate("(i => { const b = document.querySelectorAll('.postal-t')[i].getBoundingClientRect(); return [Math.round(b.top), Math.round(b.bottom)]; })(%d)" % (n - 2))
        ok(r[0] >= 0 and r[1] <= 800, nom + 'en tancar %s una postal oberta des d\'un enllaç, la galeria hi queda' % com, r)
    ok(not errors, nom + 'sense errors de JavaScript', errors[:2])
    ctx.close()


def main():
    fotos()
    targeta()
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Silenci, directory=ARREL))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None)
        for pre, ample in (('', 390), ('en/', 1280)):
            visor(br, 'http://127.0.0.1:%d/' % srv.server_port, pre, ample)
        br.close()
    print('%d comprovacions malament' % len(mal) if mal else 'Tot bé')
    return 1 if mal else 0


if __name__ == '__main__':
    sys.exit(main())
