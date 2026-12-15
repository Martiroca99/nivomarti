"""Captures per a la fitxa de Google Play (1080x1920, 9:16) de la web publicada, en ca/es/en.

S'executa al workflow android.yml (la xarxa del runner arriba als mapes i a les fonts externes).
"""
import os
import re
from pathlib import Path

WEB = 'https://martiroca99.github.io/nivomarti/'
SORTIDA = Path('captures-play')
IDIOMES = ['', 'es/', 'en/']
# (nom, pàgina, element on fer scroll o None)
PANTALLES = [
    ('1_avui', '', None),
    ('2_mapa', '', '#mapa-neu'),
    ('3_muntanya', 'muntanya.html', None),
    ('4_cim', 'cims/pica-estats.html', None),
    ('5_cronica', 'cronica.html', None),
    ('6_clima', 'clima.html', None),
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
            for nom, pag, element in PANTALLES:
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
                if element:
                    pg.evaluate(f"document.querySelector('{element}').scrollIntoView({{block: 'start', behavior: 'instant'}})")
                    pg.evaluate('window.scrollBy(0, -60)')
                else:
                    pg.evaluate("window.scrollTo({ top: 0, behavior: 'instant' })")
                pg.wait_for_timeout(3000)
                fitxer = SORTIDA / f"{(idioma.strip('/') or 'ca')}_{nom}.png"
                pg.screenshot(path=str(fitxer))
                print('desada', fitxer)
                pg.close()
        nav.close()


if __name__ == '__main__':
    main()
