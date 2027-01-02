"""Comprova la pestanya Història de Glaceres en català, castellà i anglès.

Des de l'arrel del web, amb Playwright i Chromium instal·lats:
    python3 .github/scripts/prova_historia_gel.py
Es pot indicar un executable propi amb CHROMIUM. La prova no requereix xarxa externa.
"""
import functools
import http.server
import os
from pathlib import Path
import re
import sys
import threading

from playwright.sync_api import Error as ErrorNavegador, sync_playwright


ARREL = Path(__file__).resolve().parents[2]
PANELL = '#gel-eina-memoria'
SELECTOR = '#explora-gel .gx-head select'
SECTORS = range(18)


class Silenci(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        try:
            super().do_GET()
        except ConnectionError:  # En triar un altre sector es poden cancel·lar peticions.
            pass


def comprova(condicio, motiu):
    if not condicio:
        raise AssertionError(motiu)


def amplada(bloc):
    mides = bloc.evaluate("""b => {
        const r = b.getBoundingClientRect();
        return [r.left, r.right, innerWidth, b.scrollWidth, b.clientWidth];
    }""")
    esquerra, dreta, pantalla, total, visible = mides
    comprova(esquerra >= -1 and dreta <= pantalla + 1 and total <= visible + 1,
             f'Història sobresurt de la pantalla de {pantalla} px, '
             f'extrems {esquerra:g} i {dreta:g}, contingut {total} / {visible} px')


def sector(p, i):
    bloc = p.locator(PANELL)
    bloc.locator('.gm-photo').wait_for()
    comprova(bloc.get_attribute('data-sector') == str(i), 'el panell mostra un sector diferent')
    comprova(p.locator(SELECTOR).input_value() == str(i), 'el selector no coincideix amb el sector')
    fragment = f'#explora-gel/memoria/{i}'
    comprova(p.url.split('?')[0].endswith(fragment), f'URL inesperat {p.url}')
    enllacos = p.locator('.idiomes a').evaluate_all('as => as.map(a => a.hash)')
    comprova(enllacos and all(h == '#' + p.url.split('#')[-1] for h in enllacos), f'enllaços d’idioma {enllacos}')
    comprova(bloc.locator('.gm-lost').count() == 1, 'falta l’inventari o està duplicat')
    foto = bloc.locator('.gm-photo')
    control = foto.locator('.gm-wipe')
    comprova(control.count() == 1 and control.is_enabled(), 'comparador inactiu o duplicat')
    dates = foto.evaluate("""f => [...f.querySelectorAll('.gm-before, .gm-after')]
        .map(n => n.textContent.trim())""")
    comprova(len(dates) == 2 and all(dates) and dates[0] != dates[1], f'dates invàlides {dates}')
    comprova(('1911' in dates[0] and '2011' in dates[1]) == (i == 2),
             f'les dates de la comparació d’Ossoue no corresponen al sector, {dates}')
    # Les ortos remotes es bloquegen. Les fotos que el web porta incorporades sí que han de carregar.
    locals_ok = foto.evaluate("""async f => {
        const locals = [...f.querySelectorAll('img[src]')].filter(img =>
            img.src.startsWith('data:') || img.src.startsWith(location.origin + '/'));
        return Promise.all(locals.map(async img => {
            try { await img.decode(); return img.naturalWidth > 0 && img.naturalHeight > 0; }
            catch { return false; }
        }));
    }""")
    comprova(all(locals_ok) and len(locals_ok) == 2,
             f'no s’han carregat les fotografies locals, {locals_ok}')
    capes = bloc.locator('.gm-layers .gm-button[aria-pressed]')
    comprova(capes.count() >= 2, 'calen dos perímetres com a mínim')
    anys = set(re.findall(r'\b(?:18|19|20)\d{2}\b', ' '.join(capes.all_inner_texts())))
    darrer = '2011' if i in (10, 12, 14) else '2023'
    comprova(anys and max(anys) == darrer, f'el darrer contorn ha de ser del {darrer}, {anys}')
    comprova(('1850' in anys) == (i == 2), f'assignació incorrecta del límit del 1850, {anys}')
    fonts = bloc.locator('.gm-sources a[href^="https://"]')
    comprova(fonts.count() > 0, 'falten els enllaços a les fonts')
    amplada(bloc)


def guia_sud(bloc):
    bloc.locator('[data-history="sud"]').click()
    guia = bloc.locator('.gm-south .gm-guide')
    resum = guia.locator('summary')
    llista = guia.locator('.gm-guide-list')
    resum.click()
    llista.wait_for()
    sectors = llista.locator(':scope > li')
    comprova(sectors.count() == 6, 'la guia del vessant sud ha de tenir sis sectors')
    pdf = 'https://theses.hal.science/tel-01540865/document#page='
    for i, pagines in enumerate(((163, 164), (164,), (165,), (161,), (161,), (166,))):
        enllacos = sectors.nth(i).locator('a:visible')
        mapes = enllacos.evaluate_all('as => as.map(a => [a.href, a.target])')
        comprova(mapes == [[pdf + str(n), '_blank'] for n in pagines],
                 f'enllaços incorrectes al sector {i + 1} de la guia del vessant sud, {mapes}')
        if i in (3, 4):  # Mateixa pàgina del PDF, dos requadres diferents.
            comprova(re.search(rf'\s{i + 1}\b', enllacos.inner_text()),
                     f'falta la referència al requadre {i + 1} de la figura 1.2')
    amplada(llista)
    amplada(bloc)
    resum.click()
    llista.wait_for(state='hidden')
    bloc.locator('[data-history="1850"]').click()
    bloc.locator('.gp19').wait_for()


def interaccio(bloc):
    control = bloc.locator('.gm-wipe')
    control.press('Home')
    inici = control.get_attribute('aria-valuetext')
    control.press('End')
    comprova(inici and inici != control.get_attribute('aria-valuetext'),
             'la descripció accessible no canvia en moure el comparador')
    capa = bloc.locator('.gm-layers .gm-button[aria-pressed]').first
    anterior = capa.get_attribute('aria-pressed')
    poligons = bloc.locator('.gm-map:not(.gm-mini) .leaflet-overlay-pane path')
    for valor in ('false' if anterior == 'true' else 'true', anterior):
        abans = poligons.count()
        capa.click()
        comprova(capa.get_attribute('aria-pressed') == valor, 'el botó de capa no canvia d’estat')
        ara = poligons.count()
        comprova(ara > abans if valor == 'true' else ara < abans,
                 f'el canvi de capa no actualitza el mapa, {abans} → {ara} polígons')
    resum = bloc.locator('.gm-sources summary').first
    resum.click()
    comprova(bloc.locator('.gm-sources[open] a').first.is_visible(), 'no es despleguen les fonts')
    amplada(bloc)
    resum.click()
    for mode, css in [('fotos', '.gf-archive'), ('1850', '.gp19'), ('temps', '.gm-lost')]:
        bloc.locator(f'[data-mode="{mode}"]').click()
        bloc.locator(css).wait_for()
        amplada(bloc)
        if mode == '1850':
            guia_sud(bloc)
    fitxes = bloc.locator('.gm-lost .gm-list .gm-button')
    opcio = bloc.locator('.gm-only input')
    for filtre in (False, True, False):
        opcio.set_checked(filtre)
        n = fitxes.count()
        comptador = bloc.locator('.gm-counter').inner_text()
        punts = bloc.locator('.gm-extent .gm-pin').all_inner_texts()
        comprova(sum(int(s) for s in punts) == n, 'el mapa i la llista de desaparicions no coincideixen')
        comprova(0 < n < 51 if filtre else n == 51, f'inventari amb {n} fitxes, filtre {filtre}')
        comprova(re.search(rf'\b{n}\s*/\s*51\b', comptador), f'comptador incorrecte, {comptador}')
        comprova(bloc.locator('.gm-list [aria-pressed=true]').count() == 1,
                 'falta la selecció única a l’inventari')
    bloc.locator('[data-mode=sector]').click()
    bloc.locator('.gm-photo').wait_for()


def recorregut(nav, base, idioma, ample, inici, errors):
    mobil = ample < 700
    ctx = nav.new_context(viewport={'width': ample, 'height': 850}, is_mobile=mobil,
                          has_touch=mobil, service_workers='block', reduced_motion='reduce')
    ctx.route(lambda u: not u.startswith((base, 'data:', 'blob:')), lambda r: r.abort())
    ctx.add_init_script("localStorage.setItem('app-avis','no'); sessionStorage.setItem('portada-vista','1');")
    p = ctx.new_page()
    p.set_default_timeout(15000)
    p.set_default_navigation_timeout(35000)
    cas = f'{idioma} · {ample} px'
    p.on('pageerror', lambda e: errors.append(f'{cas} · {p.url} · {e}'))
    pas = f'enllaç directe al sector {inici}'
    try:
        carpeta = '' if idioma == 'ca' else idioma + '/'
        p.goto(f'{base}{carpeta}glaceres.html#explora-gel/memoria/{inici}', wait_until='domcontentloaded')
        p.locator(PANELL + '.gm').wait_for()
        selector = p.locator(SELECTOR)
        comprova(selector.is_visible(), 'el selector de sector no és visible')
        comprova(selector.locator('option').count() == len(SECTORS), 'no hi ha 18 sectors')
        sector(p, inici)
        pas = f'interacció al sector {inici}'
        interaccio(p.locator(PANELL))
        resta = [i for i in (SECTORS if mobil else (2, 0, 3, 11)) if i != inici]
        for i in resta:
            pas = f'selecció del sector {i}'
            selector.select_option(str(i))
            sector(p, i)
        pas = 'tornada des del rànquing'
        comprova(p.locator('.gx-tabs .gx-tab').count() == 5, 'calen cinc pestanyes principals')
        p.locator('[data-group="dades"]').click()
        for eina in ('ranquing', 'memoria'):
            p.locator(f'[aria-controls="gel-eina-{eina}"]').click()
            p.locator(f'#gel-eina-{eina}').wait_for()
        sector(p, resta[-1])
        pas = 'canvi del fragment sense recarregar'
        p.evaluate("i => location.hash = '#explora-gel/memoria/' + i", inici)
        p.locator(f'{PANELL}[data-sector="{inici}"]').wait_for()
        sector(p, inici)
        pas = 'viatge en el temps i connexió amb la sèrie de satèl·lit'
        p.locator('[data-group="evolucio"]').click()
        fites = p.locator('.gt-steps button')
        fites.first.wait_for()
        comprova(fites.count() >= 5, 'falten documents al viatge en el temps')
        fites.last.click()
        comprova(p.locator('.gt-year').inner_text() == '2026', 'falta la imatge de 2026')
        p.locator('.gt-more button').click()
        p.wait_for_function("() => location.hash.includes('/satellit/') && location.hash.includes('s2b=2026')")
        comprova(p.locator('.gs2-years button').count() == 10, 'calen deu estius a Sentinel-2')
        amplada(p.locator('#gel-eina-satellit'))
    except (AssertionError, ErrorNavegador) as exc:
        errors.append(f'{cas} · {pas} · {str(exc)[:650]}')
    finally:
        ctx.close()


def main():
    errors = []
    handler = functools.partial(Silenci, directory=str(ARREL))
    with http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler) as srv:
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        base = f'http://127.0.0.1:{srv.server_port}/'
        try:
            with sync_playwright() as pw:
                nav = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None)
                for cas in [('ca', 360, 2), ('es', 390, 0), ('en', 375, 11), ('ca', 1280, 6)]:
                    recorregut(nav, base, *cas, errors)
                nav.close()
        finally:
            srv.shutdown()
    if errors:
        print('ERRORS:\n  ' + '\n  '.join(errors))
        sys.exit(1)
    print('Història de les glaceres verificada als 18 sectors en ca, es i en, amb mòbil i escriptori.')


if __name__ == '__main__':
    main()
