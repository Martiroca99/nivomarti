"""Captures per a la fitxa de Google Play (1080x1920, 9:16) de la web publicada, en ca/es/en.

S'executa al workflow android.yml (la xarxa del runner arriba als mapes i a les fonts externes).
"""
import os
import re
from pathlib import Path

WEB = os.environ.get('WEB', 'https://martiroca99.github.io/nivomarti/')
SORTIDA = Path('captures-play')
IDIOMES = os.environ.get('IDIOMES', ',es/,en/').split(',')
# (nom, pàgina, element on fer scroll o None)
# (nom, pàgina, bloc on fer scroll, píxels per sobre del bloc: capçalera plegada + pestanyes o filtres enganxats)
PANTALLES = [
    ('1_avui', '', '#resposta-dia', 108),
    ('2_mapa', '', '#mapa-neu', 108),
    ('3_muntanya', 'muntanya.html', '#tria', 60),
    ('4_cim', 'cims/pica-estats.html', '#neu', 60),
    ('5_cronica', 'cronica.html', '#cr-film', 112),
    ('6_clima', 'clima.html', '#historia .grafic', 168),
]


def main():
    from playwright.sync_api import sync_playwright
    SORTIDA.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        nav = p.chromium.launch()
        ctx = nav.new_context(viewport={'width': 360, 'height': 640}, device_scale_factor=3, is_mobile=True,
                              has_touch=True, color_scheme='light',
                              user_agent=p.devices['Pixel 7']['user_agent'])
        # Com l'app instal·lada: sense portada d'entrada ni avís d'instal·lar, i amb el mode «standalone»
        ctx.add_init_script("""try { sessionStorage.setItem('portada-vista', '1'); localStorage.setItem('app-avis', 'no');
          localStorage.setItem('app-llisca-vist', '1'); } catch (e) {}
          try { Object.defineProperty(navigator, 'standalone', { get: () => true }); } catch (e) {}""")
        ctx.route(re.compile(r'https://[^/]*earthengine\.(app|googleapis\.com)/'), lambda r: r.abort())
        for idioma in IDIOMES:
            for nom, pag, element, marge in PANTALLES:
                pg = ctx.new_page()
                pg.goto(WEB + idioma + pag, wait_until='load', timeout=60000)
                try:
                    pg.wait_for_load_state('networkidle', timeout=20000)
                except Exception:
                    pass
                # Recorre la pàgina perquè es dibuixin les seccions i torna a dalt (o a l'element)
                alt = pg.evaluate('window.innerHeight')
                for y in range(0, 4 * alt, alt // 2):
                    pg.evaluate(f'window.scrollTo(0, {y})')
                    pg.wait_for_timeout(200)
                if element and pg.query_selector(element):
                    # Amb scrollTo i no scrollIntoView: la capçalera plegada (enganxada a dalt) no tapa el bloc
                    pg.evaluate(f"window.scrollTo({{top: document.querySelector('{element}').getBoundingClientRect().top + scrollY - {marge}, behavior: 'instant'}})")
                    pg.wait_for_timeout(600)
                    pg.evaluate(f"window.scrollTo({{top: document.querySelector('{element}').getBoundingClientRect().top + scrollY - {marge}, behavior: 'instant'}})")
                else:
                    pg.evaluate("window.scrollTo({ top: 0, behavior: 'instant' })")
                pg.wait_for_timeout(8000)   # que acabin d'arribar les tessel·les del mapa
                fitxer = SORTIDA / f"{(idioma.strip('/') or 'ca')}_{nom}.png"
                pg.screenshot(path=str(fitxer))
                print('desada', fitxer)
                pg.close()
        nav.close()


if __name__ == '__main__':
    main()
