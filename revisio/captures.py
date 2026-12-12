"""Captures diàries del web al mòbil (català, castellà i anglès) per veure si alguna cosa s'ha trencat.

Per a cada pàgina publicada:
  1. L'obre com un mòbil (Pixel 7), la recorre de dalt a baix (perquè apareguin les seccions i els gràfics
     que es carreguen en fer scroll) i en fa una captura sencera.
  2. Busca, a la pàgina, problemes visuals:
     - la pàgina és més ampla que la pantalla (scroll horitzontal) i quins elements en sobresurten;
     - text tallat: text que surt per la dreta o per l'esquerra de la pantalla, o que no cap a la seva caixa
       (overflow amagat sense punts suspensius);
     - imatges trencades (visibles però sense carregar).
  3. Busca, a la captura, zones en blanc: franges de més d'una pantalla i mitja d'un sol color (secció buida,
     gràfic que no s'ha dibuixat...).

Deixa a captures/:
  - un JPG per pàgina i idioma (sencer) i un PNG de la primera pantalla;
  - informe.json amb els problemes trobats;
  - index.html: full de contactes per mirar-les totes d'un cop d'ull (s'obre amb el navegador).
Al resum del workflow hi surten els problemes. Tot són avisos: no fa fallar la revisió.

Ús:  python revisio/captures.py                (web publicat)
     WEB_URL=http://localhost:8000/ python revisio/captures.py    (prova en local)
"""
import datetime as dt
import html
import json
import os
import re
import sys
from pathlib import Path

from PIL import Image

ARREL = Path(__file__).resolve().parent.parent
WEB = os.environ.get('WEB_URL', 'https://martiroca99.github.io/nivomarti/').rstrip('/') + '/'
SORTIDA = Path(os.environ.get('CAPTURES_DIR', ARREL / 'captures'))
# Pàgines publicades (neu3d.html queda fora: és un mapa 3D WebGL que en un navegador sense GPU surt en blanc)
PAGINES = ['', 'clima.html', 'muntanya.html', 'hidrologia.html', 'laboratori.html', 'cronica.html',
           'com-funciona.html', 'validacio.html', 'sobre.html', 'sortida.html']
IDIOMES = ['', 'es/', 'en/']
BLANC_MIN = 1.5          # franja d'un sol color més alta que 1,5 pantalles = zona en blanc
AVUI = dt.datetime.now(dt.timezone.utc)

# Problemes dins la pàgina (s'executa al navegador)
JS_PROBLEMES = r'''() => {
  const vw = window.innerWidth, out = { ample: document.documentElement.scrollWidth, vw, surten: [], tallats: [], imatges: [] };
  const desc = el => {
    let s = el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') +
            (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
    const t = (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 50);
    return t ? s + ' «' + t + '»' : s;
  };
  const visible = el => { const r = el.getBoundingClientRect(), c = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && c.display !== 'none' && Number(c.opacity) > 0.05; };
  // Dins d'un contenidor amb scroll propi (taules amples, carrusels) sortir de la pantalla és normal
  const dinsScroll = el => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const c = getComputedStyle(p); if (/(auto|scroll)/.test(c.overflowX) && p.scrollWidth > p.clientWidth + 1) { return true; } } return false; };
  const ambText = el => [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 1);
  for (const el of document.body.querySelectorAll('*')) {
    if (el.closest('svg, canvas, .leaflet-container, .maplibregl-map, script, style, [hidden], [aria-hidden="true"]')) { continue; }
    if (!visible(el)) { continue; }
    const r = el.getBoundingClientRect(), c = getComputedStyle(el);
    if (c.position === 'fixed' && (r.right <= 0 || r.left >= vw)) { continue; }   // menús amagats fora de pantalla
    // On és el text de veritat (una caixa pot cabre i el text sortir-ne, p. ex. amb white-space: nowrap)
    if (ambText(el) && !dinsScroll(el)) {
      let esq = Infinity, dre = -Infinity;
      for (const n of el.childNodes) {
        if (n.nodeType !== 3 || !n.textContent.trim()) { continue; }
        const rg = document.createRange(); rg.selectNodeContents(n);
        for (const q of rg.getClientRects()) { if (q.width > 0) { esq = Math.min(esq, q.left); dre = Math.max(dre, q.right); } }
      }
      if (dre > vw + 2 || esq < -2) { out.surten.push(desc(el) + ' (' + Math.round(esq) + '–' + Math.round(dre) + ' px)'); }
    }
    if (ambText(el) && /(hidden|clip)/.test(c.overflowX) && c.textOverflow !== 'ellipsis' && el.scrollWidth > el.clientWidth + 4) {
      out.tallats.push(desc(el) + ' (' + el.scrollWidth + ' > ' + el.clientWidth + ' px)');
    }
  }
  for (const im of document.images) {
    if (im.closest('[hidden]') || !visible(im) || !im.getAttribute('src')) { continue; }
    if (im.complete && im.naturalWidth === 0) { out.imatges.push(im.getAttribute('src').slice(0, 120)); }
  }
  out.surten = [...new Set(out.surten)].slice(0, 8);
  out.tallats = [...new Set(out.tallats)].slice(0, 8);
  return out;
}'''


def franges_blanques(im, alt_pantalla):
    """Franges horitzontals d'un sol color més altes que BLANC_MIN pantalles (en px CSS, de dalt a baix).
    im: captura sencera a 1x, ja retallada a l'amplada de la pantalla."""
    im = im.convert('L')
    petit = im.resize((100, im.height))   # 1 fila = 1 px CSS
    w, h = petit.size
    px = petit.load()
    franges, inici = [], None
    for y in range(h):
        fila = [px[x, y] for x in range(8, w - 8)]   # sense els marges (vores de targeta, fons de la pàgina)
        uniforme = max(fila) - min(fila) <= 8
        if uniforme and inici is None:
            inici = y
        if (not uniforme or y == h - 1) and inici is not None:
            if y - inici >= BLANC_MIN * alt_pantalla:
                franges.append((inici, y))
            inici = None
    return franges


def nom_fitxer(idioma, pag):
    return (idioma.strip('/') or 'ca') + '_' + (pag.replace('.html', '') or 'portada')


def main():
    from playwright.sync_api import sync_playwright
    SORTIDA.mkdir(parents=True, exist_ok=True)
    resultats = []
    with sync_playwright() as p:
        nav = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None)
        mobil = {**p.devices['Pixel 7'], 'device_scale_factor': 1}   # 1x: n'hi ha prou per veure-hi i pesa poc
        ctx = nav.new_context(**mobil)
        # Sense la portada d'entrada ni l'avís d'instal·lar l'app, i sense obrir el visor d'Earth Engine (gasta quota)
        ctx.add_init_script("try { sessionStorage.setItem('portada-vista', '1'); localStorage.setItem('app-avis', 'no'); } catch (e) {}")
        ctx.route(re.compile(r'https://[^/]*earthengine\.(app|googleapis\.com)/'), lambda r: r.abort())
        for idioma in IDIOMES:
            for pag in PAGINES:
                url = WEB + idioma + pag
                nom = nom_fitxer(idioma, pag)
                res = {'pagina': idioma + (pag or 'index.html'), 'url': url, 'fitxer': nom + '.jpg', 'problemes': []}
                pg = ctx.new_page()
                try:
                    resp = pg.goto(url + '?captura=' + AVUI.strftime('%Y%m%d%H'), wait_until='load', timeout=60000)
                    try:   # vídeos de webcams i fonts externes lentes poden no deixar mai la xarxa quieta
                        pg.wait_for_load_state('networkidle', timeout=20000)
                    except Exception:
                        pass
                    if not resp or resp.status >= 400:
                        res['problemes'].append(f'la pàgina respon {resp.status if resp else "res"}')
                        resultats.append(res)
                        continue
                    # Recorre la pàgina perquè apareguin les seccions («revela») i es dibuixin els gràfics
                    alt = pg.evaluate('window.innerHeight')
                    total = pg.evaluate('document.documentElement.scrollHeight')
                    y = 0
                    while y < total and y < 60000:
                        pg.evaluate(f'window.scrollTo(0, {y})')
                        pg.wait_for_timeout(250)
                        y += int(alt * 0.8)
                        total = pg.evaluate('document.documentElement.scrollHeight')
                    pg.wait_for_timeout(1500)
                    pg.evaluate('window.scrollTo(0, 0)')
                    pg.wait_for_timeout(800)
                    v = pg.evaluate(JS_PROBLEMES)
                    if v['ample'] > v['vw'] + 2:
                        res['problemes'].append(f'la pàgina és més ampla que la pantalla ({v["ample"]} px de {v["vw"]})')
                    for x in v['surten']:
                        res['problemes'].append('text que surt de la pantalla: ' + x)
                    for x in v['tallats']:
                        res['problemes'].append('text tallat: ' + x)
                    for x in v['imatges']:
                        res['problemes'].append('imatge trencada: ' + x)
                    primera = SORTIDA / (nom + '_inici.png')
                    pg.screenshot(path=str(primera))
                    sencera = SORTIDA / (nom + '.png')
                    pg.screenshot(path=str(sencera), full_page=True)
                    # Si alguna cosa fa la pàgina més ampla, la captura també ho és: es retalla a l'amplada de la pantalla
                    im = Image.open(sencera).convert('RGB')
                    im = im.crop((0, 0, min(im.width, v['vw']), im.height))
                    for a, b in franges_blanques(im, alt):
                        res['problemes'].append(f'zona en blanc de {b - a} px (de {a} a {b} px des de dalt)')
                    res['alt'] = im.height
                    im.save(SORTIDA / res['fitxer'], quality=72, optimize=True, progressive=True)
                    sencera.unlink()
                except Exception as e:
                    res['problemes'].append(f'no s\'ha pogut capturar: {str(e)[:200]}')
                finally:
                    pg.close()
                resultats.append(res)
                print(f'{res["pagina"]}: ' + ('bé' if not res['problemes'] else f'{len(res["problemes"])} problemes'), flush=True)
        ctx.close()
        nav.close()

    informe = {'data': AVUI.strftime('%Y-%m-%dT%H:%MZ'), 'web': WEB, 'pagines': resultats}
    (SORTIDA / 'informe.json').write_text(json.dumps(informe, ensure_ascii=False, indent=1), encoding='utf-8')
    escriu_full(informe)

    amb = [r for r in resultats if r['problemes']]
    linies = ['', f'# Captures al mòbil · {informe["data"]}', '',
              f'{len(resultats)} pàgines (ca, es, en). ' + ('**Cap problema visual** ✅' if not amb else f'**{len(amb)} pàgines amb avisos**'),
              '', 'Les captures són a l\'artefacte «captures» d\'aquesta execució (obre index.html).']
    for r in amb:
        linies += ['', f'## {r["pagina"]}'] + [f'- {x}' for x in r['problemes']]
    text = '\n'.join(linies)
    print(text)
    print('\n=====CAPTURES_JSON=====')
    print(json.dumps({'data': informe['data'], 'avisos': {r['pagina']: r['problemes'] for r in amb}}, ensure_ascii=False))
    print('=====FI_CAPTURES_JSON=====')
    if os.environ.get('GITHUB_STEP_SUMMARY'):
        with open(os.environ['GITHUB_STEP_SUMMARY'], 'a', encoding='utf-8') as f:
            f.write(text + '\n')
    return 0


def escriu_full(informe):
    """Full de contactes: totes les captures en columnes (una per idioma), amb els avisos a sobre."""
    files = []
    for pag in PAGINES:
        cel = []
        for idioma in IDIOMES:
            r = next((x for x in informe['pagines'] if x['fitxer'] == nom_fitxer(idioma, pag) + '.jpg'), None)
            if not r:
                cel.append('<td></td>')
                continue
            probs = ''.join(f'<li>{html.escape(x)}</li>' for x in r['problemes'])
            cel.append(f'<td><h3 class="{"mal" if r["problemes"] else "be"}">{html.escape(r["pagina"])}</h3>'
                       + (f'<ul>{probs}</ul>' if probs else '<p class="ok">Cap problema</p>')
                       + f'<a href="{r["fitxer"]}" target="_blank"><img loading="lazy" src="{r["fitxer"]}" alt="{html.escape(r["pagina"])}"></a></td>')
        files.append('<tr>' + ''.join(cel) + '</tr>')
    doc = f'''<!DOCTYPE html><html lang="ca"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Captures al mòbil · {informe["data"]}</title>
<style>body{{font-family:system-ui,sans-serif;margin:16px;background:#f6f8fb;color:#1a2433}}table{{border-collapse:collapse}}
td{{vertical-align:top;padding:8px;width:33%}}img{{width:100%;max-width:300px;max-height:1600px;object-fit:cover;object-position:top;border:1px solid #ccd;border-radius:6px}}
h3{{font-size:.95rem;margin:0 0 4px}}.mal{{color:#c92a2a}}.be{{color:#2b8a3e}}ul{{font-size:.8rem;margin:0 0 6px;padding-left:18px;color:#c92a2a}}.ok{{font-size:.8rem;margin:0 0 6px;color:#2b8a3e}}</style></head>
<body><h1>Captures al mòbil · {informe["data"]}</h1><p>{html.escape(informe["web"])} · Pixel 7 · català, castellà i anglès. Clica una captura per veure-la sencera.</p>
<table><tr><th>Català</th><th>Castellano</th><th>English</th></tr>{"".join(files)}</table></body></html>'''
    (SORTIDA / 'index.html').write_text(doc, encoding='utf-8')


if __name__ == '__main__':
    sys.exit(main())
