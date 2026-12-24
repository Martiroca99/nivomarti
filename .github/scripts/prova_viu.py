#!/usr/bin/env python3
"""Obre el web PUBLICAT amb un mòbil que ja hi havia entrat abans, després de cada publicació.

Les altres proves miren el codi abans de publicar, amb un navegador net. El 23 de desembre de 2026 no van veure errors que
només surten al web en viu i a qui hi torna: fitxers vells i nous barrejats, o la portada dient «No s'han pogut carregar les
dades d'avui» perquè tot era desat menys el fitxer que havia canviat.

  1. Espera que laneuenxifres.cat serveixi el commit de la branca «publicat».
  2. Hi entra com l'app instal·lada, amb el perfil de navegador de la publicació anterior (el guarda prova-viu.yml), dos cops.
     Al segon, el full d'estil, els scripts i les dades han de ser, byte a byte, els publicats.
  3. Hi entra com algú nou a qui comu.js arriba 7 s més tard que la resta.
A cada pàgina: cap error de JavaScript, cap fitxer del web que falti, el mapa hi és i cap frase de «no s'ha pogut carregar».
Si parla d'una font de fora (Meteocat, ICGC…) i és aquella font que falla, només s'anota.

python3 .github/scripts/prova_viu.py PERFIL    (PERFIL: carpeta; es crea si no hi és. Cal playwright i la branca origin/publicat)
"""
import functools
import hashlib
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.parse
import urllib.request

from playwright.sync_api import sync_playwright

WEB = os.environ.get('VIU_WEB', 'https://laneuenxifres.cat/')   # VIU_WEB i VIU_SHA: per provar la prova amb un servidor local i una versió espatllada
ESPERA = 20 * 60   # GitHub Pages sol trigar 1-2 minuts
CLAUS = ['index.html', 'es/index.html', 'en/index.html', 'sw.js', 'comu.js', 'estil.min.css', 'dades/actual.json']
TORNA = [('', '#mapa-int .leaflet-pane'), ('muntanya.html#pica-estats', '.leaflet-pane'), ('clima.html', 'canvas'), ('hidrologia.html', 'canvas'),
         ('cronica.html', 'main'), ('arago/', '#mapa-int .leaflet-pane'), ('es/', '#mapa-int .leaflet-pane'), ('en/', '#mapa-int .leaflet-pane')]
TARD = [('', '#mapa-int .leaflet-pane'), ('muntanya.html', '.leaflet-pane'), ('arago/', '#mapa-int .leaflet-pane'), ('es/', '#mapa-int .leaflet-pane')]
# El que ve de fora: si aquella font falla, la frase és la que toca. «Les dades d'avui» són nostres i no tenen excusa
DE_FORA = re.compile(r'XEMA|ICGC|butllet|bolet[ií]n|bulletin|previsi|forecast|relleu|relieve|terrain|mapa?\b|estaci|station|(obtenir|obtener|get) (les|los|the) da', re.I)
APP = """() => { Object.defineProperty(navigator, 'standalone', { get: () => true });
  try { sessionStorage.setItem('portada-vista', '1'); localStorage.setItem('app-avis', 'no'); } catch (e) {} }"""
BAIXA = """async () => { const dorm = (ms) => new Promise((ok) => setTimeout(ok, ms));
  for (let y = 0; y < document.documentElement.scrollHeight && y < 30000; y += 600) { scrollTo(0, y); await dorm(120); } }"""
FRASES = r"""() => { const re = /No s['’]han? pogut (carregar|obtenir)|No se han? podido (cargar|obtener)|(Could not|Couldn['’]t) (load|get)|could not be loaded/i;
  return [...new Set([...document.querySelectorAll('body *')].filter((e) => !e.children.length && !/^(SCRIPT|STYLE|TEMPLATE)$/.test(e.tagName) &&
    re.test(e.textContent) && e.checkVisibility()).map((e) => e.textContent.trim().slice(0, 120)))]; }"""
# El que té la pàgina, llegit com ho fa ella (amb el service worker i la memòria cau pel mig)
EMPREMTES = """async () => { const o = {};
  const us = [...document.querySelectorAll('script[src], link[rel=stylesheet]')].map((e) => e.src || e.href).concat(new URL('/dades/actual.json', location).href);
  for (const u of new Set(us.filter((u) => u.startsWith(location.origin)))) {
    const h = await crypto.subtle.digest('SHA-256', await (await fetch(u)).arrayBuffer());
    o[u] = [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join(''); }
  return o; }"""


def git(*a):
    return subprocess.run(['git', *a], capture_output=True, check=True).stdout


def publicat():
    if os.environ.get('VIU_SHA'):
        return os.environ['VIU_SHA']
    git('fetch', '-q', '--depth=1', 'origin', '+publicat:refs/remotes/origin/publicat')
    return git('rev-parse', 'origin/publicat').decode().strip()


@functools.lru_cache(None)
def empremta(sha, fitxer):
    return hashlib.sha256(git('show', f'{sha}:{fitxer}')).hexdigest()


def serveix(sha):
    """Els fitxers que el web en viu encara no serveix com a la branca."""
    falten = []
    for f in CLAUS:
        try:
            with urllib.request.urlopen(WEB + f, timeout=30) as r:
                igual = hashlib.sha256(r.read()).hexdigest() == empremta(sha, f)
        except OSError:
            igual = False
        if not igual:
            falten.append(f)
    return falten


def obre(ctx, cami, qui, retard=0, sha=None):
    """Una visita a una pàgina. Torna els problemes."""
    p, errors, fora = ctx.new_page(), [], set()
    amfitrio = urllib.parse.urlsplit(WEB).netloc

    def falla(url, que):
        u = urllib.parse.urlsplit(url)
        if u.netloc == amfitrio:
            errors.append(f'{que}: {u.path}')
        elif u.scheme.startswith('http'):
            fora.add(u.netloc)
    p.on('pageerror', lambda e: errors.append('error de JavaScript: ' + e.message[:160]))
    p.on('response', lambda r: r.status >= 400 and falla(r.url, f'respon {r.status}'))
    p.on('requestfailed', lambda r: 'ERR_ABORTED' not in (r.failure or '') and falla(r.url, 'no arriba'))
    if retard:
        def tard(r):
            time.sleep(retard)
            r.continue_()
        p.route(re.compile(r'/comu\.js'), tard)

    def mira():
        trobats = []
        p.wait_for_timeout(4000)
        p.evaluate(BAIXA)
        p.wait_for_timeout(5000)
        if not p.query_selector(cami[1]):
            trobats.append('no hi ha ' + cami[1])
        for f in p.evaluate(FRASES):
            if fora and DE_FORA.search(f):
                print(f'::notice::{qui}, /{cami[0]}: «{f}», però fallava {", ".join(sorted(fora))}')
            else:
                trobats.append(f'diu «{f}»')
        if sha:
            for u, h in p.evaluate(EMPREMTES).items():
                fitxer = urllib.parse.unquote(urllib.parse.urlsplit(u).path).lstrip('/')
                if h != empremta(sha, fitxer):
                    trobats.append(f'té una versió vella de {fitxer}')
        return trobats
    try:
        p.goto(WEB + cami[0], wait_until='load', timeout=60000)
        for volta in range(3):
            try:
                errors += mira()
                break
            except Exception as e:
                # Si arriben dades noves de seguida, la pàgina es recarrega sola un cop (comu.js, «dades-noves»): es torna a mirar
                if 'context was destroyed' not in str(e) or volta == 2:
                    raise
                p.wait_for_load_state('load', timeout=60000)
    except Exception as e:   # una pàgina que no s'obre és un problema més, no el final de la prova
        errors.append('no s\'ha pogut mirar: ' + str(e).split('\n')[0][:160])
    p.close()
    return [f'{qui}, /{cami[0]}: {e}' for e in dict.fromkeys(errors)]


def prova(pw, perfil, sha):
    proxy = os.environ.get('HTTPS_PROXY')
    nav = {'proxy': {'server': proxy, 'bypass': '127.0.0.1'}} if proxy else {}
    if os.environ.get('CHROMIUM'):
        nav['executable_path'] = os.environ['CHROMIUM']
    mobil = dict(pw.devices['Pixel 7'], device_scale_factor=1, locale='ca-ES', timezone_id='Europe/Madrid', ignore_https_errors=bool(proxy))
    mobil.pop('default_browser_type', None)
    problemes = []
    torna = os.path.isdir(os.path.join(perfil, 'Default'))
    ctx = pw.chromium.launch_persistent_context(perfil, **nav, **mobil)
    ctx.add_init_script('(%s)()' % APP)
    for volta in (1, 2):
        qui = ('qui torna' if torna else 'primera visita') + (', segon cop' if volta == 2 else '')
        for cami in TORNA:
            # Al primer cop l'app pot ensenyar el que tenia desat; al segon, ja ha de ser tot nou
            problemes += obre(ctx, cami, qui, sha=sha if volta == 2 else None)
    ctx.close()
    br = pw.chromium.launch(**nav)
    for cami in TARD:
        # Amb «route», Playwright no fa servir la memòria cau: sense service worker, que és el cas d'una visita nova
        ctx = br.new_context(**mobil, service_workers='block')
        ctx.add_init_script('(%s)()' % APP)
        problemes += obre(ctx, cami, 'comu.js tard', retard=7)
        ctx.close()
    br.close()
    return problemes


def main():
    perfil = os.path.abspath(sys.argv[1])
    marca = os.path.join(perfil, 'publicat.txt')   # el commit amb què es va desar el perfil
    sha = publicat()
    if os.path.exists(marca) and open(marca).read().strip() == sha and os.environ.get('GITHUB_EVENT_NAME') == 'workflow_run':
        print('No s\'ha publicat res de nou des de l\'última prova.')
        return
    limit = time.time() + ESPERA
    while falten := serveix(sha):
        if time.time() > limit:
            print(f'::error::Al cap de {ESPERA // 60} minuts el web encara no serveix la versió publicada: {", ".join(falten)}')
            sys.exit(1)
        time.sleep(20)
        sha = publicat()
    print(f'El web serveix {sha[:8]}.', 'Perfil de ' + open(marca).read()[:8] if os.path.exists(marca) else 'Sense perfil anterior.')
    copia = perfil + '-abans'
    shutil.rmtree(copia, ignore_errors=True)
    if os.path.isdir(perfil):
        shutil.copytree(perfil, copia, symlinks=True)
    with sync_playwright() as pw:
        problemes = prova(pw, perfil, sha)
        if problemes and publicat() == sha:
            # Un tall de xarxa no és cap error del web: es repeteix des del mateix punt, amb el perfil d'abans de la visita
            print('\n'.join(problemes), '\nEs torna a provar d\'aquí a 2 minuts.')
            time.sleep(120 if not os.environ.get('VIU_SHA') else 1)
            shutil.rmtree(perfil, ignore_errors=True)
            if os.path.isdir(copia):
                shutil.copytree(copia, perfil, symlinks=True)
            problemes = prova(pw, perfil, sha)
    shutil.rmtree(copia, ignore_errors=True)
    if problemes and publicat() != sha:
        print('\n'.join(problemes), '\nMentrestant s\'ha publicat una altra versió: la mirarà la prova següent.')
        return
    with open(marca, 'w') as f:
        f.write(sha)
    for x in problemes:
        print('::error::' + x)
    if problemes:
        sys.exit(1)
    print(f'{len(TORNA)} pàgines dos cops i {len(TARD)} amb comu.js tard: tot bé.')


if __name__ == '__main__':
    main()
