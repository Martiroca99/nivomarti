"""Captures temporals per al kit de premsa (branca de treball, no es fusiona)."""
import os, time
from playwright.sync_api import sync_playwright
B = 'https://martiroca99.github.io/nivomarti/'
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'img')
os.makedirs(OUT, exist_ok=True)
VIST = "try{sessionStorage.setItem('portada-vista','1')}catch(e){}"


def desa(p, nom, sel=None):
    try:
        f = os.path.join(OUT, nom + '.png')
        if sel:
            e = p.locator(sel).first
            e.scroll_into_view_if_needed(); time.sleep(4)
            e.screenshot(path=f)
        else:
            p.screenshot(path=f)
        print('ok', nom)
    except Exception as ex:
        print('ERROR', nom, ex)


def baixa(p):
    for y in range(0, 12000, 700):
        p.evaluate(f'window.scrollTo(0,{y})'); time.sleep(.25)
    p.evaluate('window.scrollTo(0,0)'); time.sleep(1)


def obre(p, url, espera):
    try:
        p.goto(url, wait_until='networkidle', timeout=60000)
    except Exception as ex:
        print('avís', url, ex)
    time.sleep(espera)


with sync_playwright() as pw:
    nav = pw.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    ESC = dict(viewport={'width': 1440, 'height': 900}, device_scale_factor=2, locale='ca-ES')
    # 1. portada amb la postal (primera visita)
    c = nav.new_context(**ESC); p = c.new_page(); obre(p, B + 'index.html', 3.5); desa(p, 'portada_postal'); c.close()
    # 2. portada sense pantalla d'entrada
    c = nav.new_context(**ESC); c.add_init_script(VIST); p = c.new_page()
    obre(p, B + 'index.html', 6); desa(p, 'portada_inici')
    baixa(p)
    desa(p, 'mapa_neu_blanca', '#mapa-neu')
    desa(p, 'avui', '#resposta-dia')
    try:
        p.evaluate("document.getElementById('dia-a-dia').open=true"); time.sleep(5)
    except Exception as ex:
        print('ERROR obre dia-a-dia', ex)
    desa(p, 'dia_a_dia', '#dia-a-dia')
    desa(p, 'abans_ara', '#comp-bloc')
    # 3. mode presentació
    obre(p, B + 'index.html#presenta', 10); desa(p, 'presenta_1')
    for i in range(2, 7):
        p.keyboard.press('ArrowRight'); time.sleep(3.5); desa(p, f'presenta_{i}')
    c.close()
    # 4. 3D i fitxes de cims
    c = nav.new_context(**ESC); c.add_init_script(VIST); p = c.new_page()
    obre(p, B + 'neu3d.html', 20); desa(p, 'neu3d')
    obre(p, B + 'cims/pica-estats.html', 6); desa(p, 'cim_pica_estats')
    obre(p, B + 'cims/puigmal.html', 6); desa(p, 'cim_puigmal')
    c.close()
    # 5. mòbil
    d = dict(pw.devices['Pixel 7']); d['device_scale_factor'] = 3
    c = nav.new_context(**d, locale='ca-ES'); p = c.new_page(); obre(p, B + 'index.html', 3.5); desa(p, 'mobil_postal'); c.close()
    c = nav.new_context(**d, locale='ca-ES'); c.add_init_script(VIST); p = c.new_page()
    obre(p, B + 'index.html', 6); desa(p, 'mobil_inici')
    baixa(p); desa(p, 'mobil_avui', '#resposta-dia')
    obre(p, B + 'cims/pica-estats.html', 6); desa(p, 'mobil_cim')
    c.close()
    nav.close()
