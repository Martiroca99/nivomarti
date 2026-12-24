"""Captures diàries del web al mòbil (català, castellà i anglès) per veure si alguna cosa s'ha trencat.

Per a cada pàgina publicada:
  1. L'obre com un mòbil (Pixel 7), la recorre de dalt a baix (perquè apareguin les seccions i els gràfics
     que es carreguen en fer scroll) i en fa una captura sencera.
  2. Busca, a la pàgina, problemes visuals:
     - la pàgina és més ampla que la pantalla (scroll horitzontal) i quins elements en sobresurten;
     - text tallat: text que surt per la dreta o per l'esquerra de la pantalla, o que no cap a la seva caixa
       (overflow amagat sense punts suspensius);
     - imatges trencades (visibles però sense carregar);
     - text trepitjat: dues línies de text d'elements diferents una damunt de l'altra (p. ex. una píndola
       sobre un paràgraf), comprovat amb el navegador al punt exacte perquè no compti el que està retallat o tapat;
     - menú incomplet: una pàgina del menú que no es pot obrir (amagada i sense desplegable visible);
     - text en català a les versions es/ i en/ (paraules que no existeixen en castellà ni en anglès).
     Abans de mirar obre tots els plecs (<details>), perquè el que hi ha a dins també s'ha de veure bé.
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
WEB = os.environ.get('WEB_URL', 'https://laneuenxifres.cat/').rstrip('/') + '/'
SORTIDA = Path(os.environ.get('CAPTURES_DIR', ARREL / 'captures'))
# Pàgines publicades (neu3d.html queda fora: és un mapa 3D WebGL que en un navegador sense GPU surt en blanc)
PAGINES = ['', 'clima.html', 'muntanya.html', 'hidrologia.html', 'laboratori.html', 'cronica.html',
           'com-funciona.html', 'validacio.html', 'sobre.html', 'sortida.html', 'postals.html', 'premsa.html',
           'cims/pica-estats.html', 'estacions/baqueira.html', 'rutes/pica-estats-vallferrera.html', 'gruix/bonaigua.html']
# A més del mòbil, les pàgines en català també a l'ordinador (menús desplegables, columnes, taules amples)
ORDINADOR = {'width': 1366, 'height': 860}
IDIOMES = ['', 'es/', 'en/']
JPG_MAX = 60000          # px d'alt per fitxer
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
    if (r.width <= 1 && r.height <= 1) { continue; }   // text només per a lectors de pantalla (caixa d'1 px)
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


# Text trepitjat, menú incomplet i text sense traduir (s'executa al navegador; rep l'idioma: '', 'es' o 'en')
JS_REVISA = r'''(idioma) => {
  const out = { solapats: [], menu: [], catala: [] };
  // Els plecs (<details>) també es llegeixen: els obrim tots abans de mirar
  document.querySelectorAll('details').forEach(d => { d.open = true; });
  // Transicions CSS a mig fer (p. ex. la píndola «Sol als cims» del mòbil, que fon un cim amb el següent): les acabem
  document.getAnimations().forEach(a => { if (a instanceof CSSTransition) try { a.finish(); } catch (e) {} });
  const desc = el => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') +
    (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '') +
    ' «' + (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40) + '»';
  const visible = el => { const r = el.getBoundingClientRect(), c = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && c.display !== 'none' && Number(c.opacity) > 0.05; };
  const FORA = 'svg, canvas, .leaflet-container, .maplibregl-map, script, style, noscript, [hidden], [aria-hidden="true"], #portada, .sr-only';
  // Elements fixos o enganxosos (capçaleres, avisos) tapen contingut a propòsit en fer scroll: fora
  const flotant = el => { for (let p = el; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p).position; if (s === 'fixed') return true; } return false; };
  // Un menú desplegable fet amb <details> (p. ex. «Altres regions») s'obre a propòsit damunt del que hi ha a sota
  const desplegable = el => { const d = el.closest('details'); if (!d || el.closest('summary')) return false;
    for (let p = el; p && p !== d; p = p.parentElement) { if (getComputedStyle(p).position === 'absolute') return true; } return false; };
  // Dins d'un <details> tancat (fora del summary) o d'un avantpassat transparent: no es veu
  const amagat = el => { const d = el.closest('details:not([open])'); if (d && !el.closest('summary')) return true;
    for (let p = el; p && p !== document.body; p = p.parentElement) { const c = getComputedStyle(p); if (Number(c.opacity) < 0.05 || c.visibility === 'hidden') return true; } return false; };
  // Dues línies es trepitgen de debò: més d'un terç de l'alçada de la més baixa i més de 4 px d'ample
  const trepitja = (a, b) => { const w = Math.min(a.r, b.r) - Math.max(a.l, b.l), h = Math.min(a.b, b.b) - Math.max(a.t, b.t);
    return w >= 4 && h >= 4 && h >= 0.34 * Math.min(a.b - a.t, b.b - b.t); };
  // 1) Text sobre text: línies de text de dos elements diferents que es trepitgen (p. ex. una píndola damunt d'un paràgraf)
  const linies = [];
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    if (n.textContent.trim().length < 2) continue;
    const el = n.parentElement;
    if (!el || el.closest(FORA) || !visible(el) || flotant(el) || desplegable(el) || amagat(el)) continue;
    const rg = document.createRange(); rg.selectNodeContents(n);
    for (const q of rg.getClientRects()) if (q.width > 2 && q.height > 4) linies.push({ n, el, l: q.left, r: q.right, t: q.top + scrollY, b: q.bottom + scrollY });
  }
  linies.sort((a, b) => a.t - b.t);
  const vistos = new Set();
  for (let i = 0; i < linies.length; i++) {
    const a = linies[i];
    for (let j = i + 1; j < linies.length && linies[j].t < a.b; j++) {
      const b = linies[j];
      if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el)) continue;
      if (!trepitja(a, b)) continue;
      // Ho tornem a mirar amb la pàgina portada fins allà (en fer scroll poden aparèixer seccions i moure-ho tot)
      window.scrollTo({ top: Math.max(0, a.t - innerHeight / 2), behavior: 'instant' });
      const ara = (x) => { const rg = document.createRange(); rg.selectNodeContents(x.n); return [...rg.getClientRects()].filter(q => q.width > 2 && q.height > 4).map(q => ({ el: x.el, l: q.left, r: q.right, t: q.top, b: q.bottom })); };
      let real = false;
      for (const qa of ara(a)) { for (const qb of ara(b)) { if (!trepitja(qa, qb)) continue;
        const cx = (Math.min(qa.r, qb.r) + Math.max(qa.l, qb.l)) / 2, cy = (Math.min(qa.b, qb.b) + Math.max(qa.t, qb.t)) / 2;
        const pila = cy >= 0 && cy < innerHeight ? document.elementsFromPoint(cx, cy) : [];
        const hi = el => pila.some(e => e === el || el.contains(e));
        if (hi(a.el) && hi(b.el)) { real = true; break; } } if (real) break; }
      if (!real) continue;
      const k = desc(a.el) + ' ⟷ ' + desc(b.el);
      if (!vistos.has(k)) { vistos.add(k); out.solapats.push(k + ' (a ' + Math.round(Math.max(a.t, b.t)) + ' px)'); }
    }
  }
  // 2) Menú: cada pàgina del menú s'ha de poder obrir (visible, o dins d'un desplegable amb el botó visible)
  // Mode app del mòbil: el menú de la capçalera s'amaga i les pàgines són a la barra de baix o al full «Més»
  const fitx = h => { try { return new URL(h, location.href).pathname.replace(/index\.html$/, ''); } catch (e) { return h; } };
  const app = new Set(), barra = document.querySelector('nav.barra-app');
  if (barra && visible(barra)) {
    barra.querySelectorAll('a[href]').forEach(x => app.add(fitx(x.getAttribute('href'))));
    const mes = barra.querySelector('button');
    if (mes) { mes.click(); document.querySelectorAll('.fa-mes a[href]').forEach(x => app.add(fitx(x.getAttribute('href')))); if (window.fullApp) window.fullApp.tanca(); }
  }
  for (const a of document.querySelectorAll('nav .pagines a[href]')) {
    if (visible(a) || app.has(fitx(a.getAttribute('href')))) continue;
    const g = a.closest('.grup'), b = g && g.querySelector('.grup-boto');
    if (b && visible(b)) continue;
    out.menu.push(a.getAttribute('href') + ' «' + a.textContent.trim() + '»');
  }
  // 3) Text en català a les versions es/en (paraules que no existeixen en castellà ni en anglès)
  if (idioma) {
    const CAT = /(^|[\s(«"'])(amb|també|només|però|perquè|aquest|aquesta|aquests|avui|ahir|demà|setmana|dilluns|dimarts|dimecres|dijous|divendres|dissabte|diumenge|gener|febrer|juny|juliol|setembre|desembre|neu|gruix|allaus?|carregant|tanca|mostra'?l|on és|sense dades|encara|també|d'aquí|l'última|l'any)(?=[\s.,;:!?)»"']|$)/i;
    const NOM = /La neu en xifres|nivomarti|InfoGruixNEU|Sant |Vall |Puig|Tossa|Pic |Coll |Port |Estany|Refugi/;
    const tw2 = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const set = new Set();
    for (let n = tw2.nextNode(); n; n = tw2.nextNode()) {
      const el = n.parentElement, t = n.textContent.replace(/\s+/g, ' ').trim();
      if (t.length < 3 || !el || el.closest('script, style, code, pre, [lang="ca"], .idiomes, [translate="no"]') || !visible(el)) continue;
      const net = t.replace(NOM, '');
      if (CAT.test(net)) set.add(desc(el));
    }
    for (const el of document.querySelectorAll('[title], [aria-label], [placeholder], img[alt]')) {
      if (el.closest('[lang="ca"], .idiomes')) continue;
      for (const at of ['title', 'aria-label', 'placeholder', 'alt']) {
        const v = el.getAttribute(at); if (v && CAT.test(v.replace(NOM, ''))) set.add(at + '="' + v.slice(0, 60) + '"');
      }
    }
    out.catala = [...set];
  }
  window.scrollTo({ top: 0, behavior: 'instant' });
  out.solapats = out.solapats.slice(0, 10); out.catala = out.catala.slice(0, 10);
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


def nom_fitxer(idioma, pag, ordinador=False):
    return (idioma.strip('/') or 'ca') + '_' + (pag.replace('.html', '').replace('/', '-') or 'portada') + ('_ordinador' if ordinador else '')


def main():
    from playwright.sync_api import sync_playwright
    SORTIDA.mkdir(parents=True, exist_ok=True)
    resultats = []
    with sync_playwright() as p:
        nav = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None)
        mobil = {**p.devices['Pixel 7'], 'device_scale_factor': 1}   # 1x: n'hi ha prou per veure-hi i pesa poc
        ctxs = {False: nav.new_context(**mobil), True: nav.new_context(viewport=ORDINADOR, device_scale_factor=1)}
        for ctx in ctxs.values():
            # Sense la portada d'entrada ni l'avís d'instal·lar l'app, i sense obrir el visor d'Earth Engine (gasta quota)
            ctx.add_init_script("try { sessionStorage.setItem('portada-vista', '1'); localStorage.setItem('app-avis', 'no'); } catch (e) {}")
            ctx.route(re.compile(r'https://[^/]*earthengine\.(app|googleapis\.com)/'), lambda r: r.abort())
        tirades = [(False, i, pa) for i in IDIOMES for pa in PAGINES] + [(True, '', pa) for pa in PAGINES]
        for ordinador, idioma, pag in tirades:
            ctx = ctxs[ordinador]
            url = WEB + idioma + pag
            nom = nom_fitxer(idioma, pag, ordinador)
            res = {'pagina': idioma + (pag or 'index.html') + (' (ordinador)' if ordinador else ''), 'url': url,
                   'fitxer': nom + '.jpg', 'problemes': []}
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
                # Obre els plecs i recorre la pàgina perquè apareguin les seccions («revela») i es dibuixin els gràfics
                pg.evaluate("document.querySelectorAll('details').forEach(d => { d.open = true; })")
                alt = pg.evaluate('window.innerHeight')
                total = pg.evaluate('document.documentElement.scrollHeight')
                y = 0
                while y < total and y < 120000:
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
                w = pg.evaluate('(' + JS_REVISA + ')(' + json.dumps(idioma.strip('/')) + ')')
                for x in w['solapats']:
                    res['problemes'].append('text trepitjat: ' + x)
                for x in w['menu']:
                    res['problemes'].append('menú: no es pot obrir ' + x)
                for x in w['catala']:
                    res['problemes'].append('sense traduir: ' + x)
                pg.evaluate("window.scrollTo({ top: 0, behavior: 'instant' })")
                pg.wait_for_timeout(300)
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
                # Un JPG no pot fer més de 65.500 px d'alt (com-funciona amb tots els plecs oberts hi arriba): la resta va en un altre fitxer
                for k, dalt in enumerate(range(0, im.height, JPG_MAX)):
                    tros = im.crop((0, dalt, im.width, min(im.height, dalt + JPG_MAX)))
                    tros.save(SORTIDA / (res['fitxer'] if k == 0 else f'{nom}_{k + 1}.jpg'), quality=72, optimize=True, progressive=True)
                sencera.unlink()
            except Exception as e:
                res['problemes'].append(f'no s\'ha pogut capturar: {str(e)[:200]}')
            finally:
                pg.close()
            resultats.append(res)
            print(f'{res["pagina"]}: ' + ('bé' if not res['problemes'] else f'{len(res["problemes"])} problemes'), flush=True)
        for ctx in ctxs.values():
            ctx.close()
        nav.close()

    informe = {'data': AVUI.strftime('%Y-%m-%dT%H:%MZ'), 'web': WEB, 'pagines': resultats}
    (SORTIDA / 'informe.json').write_text(json.dumps(informe, ensure_ascii=False, indent=1), encoding='utf-8')
    escriu_full(informe)

    amb = [r for r in resultats if r['problemes']]
    linies = ['', f'# Captures al mòbil · {informe["data"]}', '',
              f'{len(resultats)} captures (mòbil en ca, es, en; ordinador en ca). ' + ('**Cap problema visual** ✅' if not amb else f'**{len(amb)} pàgines amb avisos**'),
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
        for idioma, ordin in [(i, False) for i in IDIOMES] + [('', True)]:
            r = next((x for x in informe['pagines'] if x['fitxer'] == nom_fitxer(idioma, pag, ordin) + '.jpg'), None)
            if not r:
                cel.append('<td></td>')
                continue
            probs = ''.join(f'<li>{html.escape(x)}</li>' for x in r['problemes'])
            cel.append(f'<td><h3 class="{"mal" if r["problemes"] else "be"}">{html.escape(r["pagina"])}</h3>'
                       + (f'<ul>{probs}</ul>' if probs else '<p class="ok">Cap problema</p>')
                       + f'<a href="{r["fitxer"]}" target="_blank"><img loading="lazy" src="{r["fitxer"]}" alt="{html.escape(r["pagina"])}"></a></td>')
        files.append('<tr>' + ''.join(cel) + '</tr>')
    doc = f'''<!DOCTYPE html><html lang="ca"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Captures al mòbil · {informe["data"]}</title>
<style>body{{font-family:system-ui,sans-serif;margin:16px;background:#f6f8fb;color:#1a2433}}table{{border-collapse:collapse}}
td{{vertical-align:top;padding:8px;width:25%}}img{{width:100%;max-width:300px;max-height:1600px;object-fit:cover;object-position:top;border:1px solid #ccd;border-radius:6px}}
h3{{font-size:.95rem;margin:0 0 4px}}.mal{{color:#c92a2a}}.be{{color:#2b8a3e}}ul{{font-size:.8rem;margin:0 0 6px;padding-left:18px;color:#c92a2a}}.ok{{font-size:.8rem;margin:0 0 6px;color:#2b8a3e}}</style></head>
<body><h1>Captures al mòbil · {informe["data"]}</h1><p>{html.escape(informe["web"])} · Pixel 7 (català, castellà i anglès) i ordinador 1366 px (català). Clica una captura per veure-la sencera.</p>
<table><tr><th>Català</th><th>Castellano</th><th>English</th><th>Ordinador (català)</th></tr>{"".join(files)}</table></body></html>'''
    (SORTIDA / 'index.html').write_text(doc, encoding='utf-8')


if __name__ == '__main__':
    sys.exit(main())
