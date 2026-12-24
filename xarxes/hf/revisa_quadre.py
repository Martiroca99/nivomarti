"""Mira cada escena d'un reel automàtic al navegador abans de muntar el vídeo: cap text fora de la pantalla, sobre la carena o a sobre
d'un altre. Torna la llista de problemes. També desa captures, si se li dona una carpeta.

  python xarxes/hf/revisa_quadre.py <carpeta del projecte muntat> [captures]"""
import json
import os
import sys

JS = r"""() => {
  const q = [], vis = e => { for (let n = e; n && n.nodeType === 1; n = n.parentNode) { const s = getComputedStyle(n); if (s.visibility === 'hidden' || s.display === 'none' || +s.opacity < .3) return false; } return true; };
  const caixes = [];
  document.querySelectorAll('.bloc div,.data,#capes text,.est text,#marca').forEach(e => { if (!e.textContent.trim() || !vis(e)) return; const r = e.getBoundingClientRect(); if (r.width < 2) return;
    const mena = e.closest('.bloc') ? 'bloc' : e.id === 'marca' ? 'marca' : e.closest('.est') ? 'est' : e.classList.contains('data') ? 'data' : 'capa'; caixes.push([e.textContent.trim(), r.left, r.top, r.right, r.bottom, mena, e.closest('.est') ? e.closest('.est').id : '']); });
  return caixes; }"""


def problemes(caixes, protagonistes):
    p = []
    for t, x0, y0, x1, y1, mena, e in caixes:
        if mena == 'est' and e not in protagonistes:
            continue        # una estació que entra o surt amb la càmera pot quedar tallada; la protagonista, no
        if mena == 'data':
            continue        # surt per la dreta amb la cortina
        if x0 < 24 or x1 > 1060 or y1 > (1900 if mena == 'est' else 1640):
            p.append('text fora: «%s»' % t)
        if mena == 'bloc' and y1 > 700:
            p.append('text sobre la carena: «%s»' % t)
    for i, a in enumerate(caixes):
        for b in caixes[i + 1:]:
            if a[5] == b[5] == 'bloc' or a[6] and a[6] == b[6]:
                continue
            ix, iy = min(a[3], b[3]) - max(a[1], b[1]), min(a[4], b[4]) - max(a[2], b[2])
            if ix > 6 and iy > 10:
                p.append('textos trepitjats: «%s» i «%s»' % (a[0], b[0]))
    return p


def revisa(carpeta, captures=None, temps=()):
    from playwright.sync_api import sync_playwright
    D = json.loads(open(os.path.join(carpeta, 'dades.js'), encoding='utf-8').read()[len('window.DADES='):])
    P, err = D['pols'], []
    nav = os.environ.get('CHROME')
    with sync_playwright() as s:
        b = s.chromium.launch(**({'executable_path': nav} if nav else {}))
        pg = b.new_page(viewport={'width': 1080, 'height': 1920})
        pg.on('pageerror', lambda e: err.append('error a la pàgina: %s' % e))
        pg.goto('file://' + os.path.abspath(os.path.join(carpeta, 'index.html')))
        pg.evaluate('document.fonts.ready.then(() => 1)')
        pg.wait_for_function('[...document.images].every(i => i.complete)')
        n = 0
        for e in D['escenes']:
            a, f = e['inici'] * P, e['final'] * P
            prot = {'e' + e['codis'][0]} if e['tipus'] == 'estacions' else set()
            for t in (a + min(2.2, (f - a) * .5), f - .35):
                pg.evaluate('t => { window.__timelines.root.time(t); }', t)
                for x in problemes(pg.evaluate(JS), prot):
                    err.append('%.1f s: %s' % (t, x))
                if captures:
                    pg.screenshot(path=os.path.join(captures, 'q%02d.jpg' % n), type='jpeg', quality=80)
                n += 1
        b.close()
    return list(dict.fromkeys(err))


if __name__ == '__main__':
    r = revisa(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None)
    print('\n'.join(r) or 'correcte')
    sys.exit(1 if r else 0)
