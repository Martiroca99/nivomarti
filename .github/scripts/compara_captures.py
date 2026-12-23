"""Abans i després: fa la mateixa captura de cada pàgina amb el web d'abans i el d'ara, i ensenya només el que ha canviat.

python3 .github/scripts/compara_captures.py                       (origin/main contra la carpeta de treball)
python3 .github/scripts/compara_captures.py --abans origin/main~3 --pagines index.html,clima.html --idiomes ca,es,en

Deixa a comparacio/ (o a --sortida) un index.html amb cada zona canviada, abans i després de costat, i un resum.md.
No diu si un canvi està bé o malament: serveix per veure els que no s'esperaven. Per això surt sempre amb 0 si ha pogut mirar-ho tot.

Perquè dues captures del mateix codi siguin iguals: hora fixa, atzar fix, sense animacions i sense cap font externa (mapes
de fons, XEMA, ICGC…), que es tallen. El mapa 3D queda fora: necessita targeta gràfica.
(cal: pip install playwright pillow numpy && playwright install chromium; variable CHROMIUM si és en un altre lloc)
"""
import argparse
import datetime as dt
import functools
import html
import http.server
import json
import os
import subprocess
import sys
import tempfile
import threading
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright

ARREL = Path(__file__).resolve().parents[2]
PAGINES = ['index.html', 'muntanya.html', 'muntanya.html#pica-estats', 'clima.html', 'hidrologia.html', 'laboratori.html', 'validacio.html',
           'cronica.html', 'com-funciona.html', 'postals.html', 'premsa.html', 'sobre.html', 'sortida.html', 'panell.html', 'butlleti.html',
           'widget.html', 'cims/pica-estats.html', 'refugis/colomers.html', 'estacions/baqueira.html', 'rutes/pica-estats-vallferrera.html', 'gruix/bonaigua.html']
NOMES_CA = {'panell.html', 'butlleti.html', 'widget.html'}
PANTALLES = {'mòbil': (390, 844), 'ordinador': (1366, 860)}
MAX_ZONES = 8            # zones que s'ensenyen per pàgina; si n'hi ha més, es diu
LLINDAR = 12             # diferència de color (0-255) a partir de la qual un punt compta com a canviat

FIXA = """(() => { let s = 7; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
  try { sessionStorage.setItem('portada-vista', '1'); localStorage.setItem('app-avis', 'no'); } catch (e) {} })()"""
RECORRE = """async () => { document.querySelectorAll('details').forEach(d => d.open = true);
  for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo({ top: y, behavior: 'instant' }); await new Promise(r => setTimeout(r, 80)); }
  window.scrollTo({ top: 0, behavior: 'instant' }); }"""


class Silenci(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def captura(feina):
    """Totes les pàgines d'una versió en una pantalla. Torna {pàgina: fitxer, o None si no hi era}."""
    carpeta, on, pagines, ara, (ample, alt) = feina
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Silenci, directory=carpeta))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base, fet = f'http://127.0.0.1:{srv.server_port}/', {}
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None)
        for i, pag in enumerate(pagines):
            if not (Path(carpeta) / pag.split('#')[0]).exists():
                fet[pag] = None
                continue
            ctx = br.new_context(viewport={'width': ample, 'height': alt}, is_mobile=ample < 700, has_touch=ample < 700, reduced_motion='reduce',
                                 service_workers='block', locale='ca-ES', timezone_id='Europe/Madrid')
            ctx.add_init_script(FIXA)
            ctx.route(lambda u: not u.startswith(base), lambda r: r.abort())
            p = ctx.new_page()
            p.clock.set_fixed_time(ara)
            p.goto(base + pag, wait_until='load', timeout=60000)
            p.wait_for_timeout(1200)
            p.evaluate(RECORRE)
            try:
                p.wait_for_load_state('networkidle', timeout=8000)
            except Exception:  # noqa: BLE001  (una pàgina que no para de demanar coses es captura igualment)
                pass
            p.wait_for_timeout(1500)
            fet[pag] = os.path.join(on, f'{i}.png')
            p.screenshot(path=fet[pag], full_page=True, animations='disabled')
            ctx.close()
        br.close()
    srv.shutdown()
    return fet


def files_canviades(a, b, tmp):
    """Trams de files diferents, [(a0, a1, b0, b1)]. Alinea les files: si un bloc creix, el que hi ha a sota no compta com a canvi."""
    noms = []
    for k, m in enumerate((a, b)):
        noms.append(os.path.join(tmp, f'files{k}'))
        with open(noms[-1], 'w') as fh:
            fh.writelines(f'{hash(fila.tobytes())}\n' for fila in m)
    sortida = subprocess.run(['diff', '--speed-large-files', *noms], capture_output=True, text=True).stdout
    trams = []
    for linia in sortida.splitlines():
        if linia[0] not in '0123456789':
            continue
        op = next(c for c in linia if c in 'acd')
        (a0, a1), (b0, b1) = ([int(x) for x in (t.split(',') * 2)[:2]] for t in linia.split(op))
        trams.append((a0 if op == 'a' else a0 - 1, a1, b0 if op == 'd' else b0 - 1, b1))
    return trams


def zones(fa, fb, tmp):
    """[(a0, a1, b0, b1)] amb canvis que es veuen, ajuntant els que es toquen."""
    a, b = (np.asarray(Image.open(f).convert('RGB')) for f in (fa, fb))
    if a.shape[1] != b.shape[1]:
        return a, b, [(0, a.shape[0], 0, b.shape[0])]
    fora = []
    for a0, a1, b0, b1 in files_canviades(a, b, tmp):
        if a1 - a0 == b1 - b0 and (np.abs(a[a0:a1].astype(np.int16) - b[b0:b1]).max(2) > LLINDAR).sum() < 4:
            continue             # un matís de l'antialiàsing no es veu
        if fora and (a0 - fora[-1][1] < 60 or b0 - fora[-1][3] < 60):
            fora[-1] = (fora[-1][0], a1, fora[-1][2], b1)
        else:
            fora.append((a0, a1, b0, b1))
    return a, b, fora


def difereix(fa, fb, tmp):
    """Alçada que ha canviat, en píxels (0: són iguals, o la pàgina no hi és en alguna de les dues versions)."""
    return sum(max(a1 - a0, b1 - b0, 1) for a0, a1, b0, b1 in zones(fa, fb, tmp)[2]) if fa and fb else 0


def retall(m, y0, y1, desti):
    y0, y1 = max(0, y0 - 40), min(m.shape[0], max(y1, y0 + 1) + 40)
    Image.fromarray(m[y0:min(y1, y0 + 2600)]).save(desti)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--abans', default='origin/main')
    ap.add_argument('--ara', default='', help='un commit; per defecte, la carpeta de treball')
    ap.add_argument('--pagines', default='')
    ap.add_argument('--idiomes', default='ca')
    ap.add_argument('--sortida', default='comparacio')
    o = ap.parse_args()
    pagines = o.pagines.split(',') if o.pagines else PAGINES
    pagines = [('' if i == 'ca' else i + '/') + p for i in o.idiomes.split(',') for p in pagines if i == 'ca' or p.split('#')[0] not in NOMES_CA]
    sortida = Path(o.sortida).resolve()
    sortida.mkdir(parents=True, exist_ok=True)
    tmp = tempfile.mkdtemp()
    carpetes = {}
    for nom, ref in (('abans', o.abans), ('ara', o.ara)):
        carpetes[nom] = str(ARREL)
        if ref:
            carpetes[nom] = os.path.join(tmp, nom)
            subprocess.run(['git', '-C', str(ARREL), 'worktree', 'add', '-q', '--detach', carpetes[nom], ref], check=True)
    try:
        ara = dt.datetime.now().replace(minute=0, second=0, microsecond=0)
        feines, claus = [], []
        for nom, carpeta in carpetes.items():
            for pant, mida in PANTALLES.items():
                on = os.path.join(tmp, f'{nom}-{pant}')
                os.makedirs(on)
                feines.append((carpeta, on, pagines, ara, mida))
                claus.append((nom, pant))
        with ProcessPoolExecutor(min(4, os.cpu_count() or 1)) as ex:
            fetes = dict(zip(claus, ex.map(captura, feines)))
            difs = {(pag, pant): difereix(fetes['abans', pant][pag], fetes['ara', pant][pag], tmp) for pag in pagines for pant in PANTALLES}
            # Una pàgina pot quedar diferent només perquè un gràfic ha arribat tard. Les que han canviat es tornen a capturar, i de
            # les quatre parelles d'abans i després compta la que s'assembla més: un canvi de debò hi és a totes
            dubtoses = [p for p in pagines if any(difs[p, q] for q in PANTALLES)]
            if dubtoses:
                segones = [(c, on + '-2', dubtoses, ara, m) for c, on, _, _, m in feines]
                for f in segones:
                    os.makedirs(f[1])
                noves = dict(zip(claus, ex.map(captura, segones)))
                for pag in dubtoses:
                    for pant in PANTALLES:
                        if difs[pag, pant]:
                            parelles = [(x[pag], y[pag]) for x in (fetes['abans', pant], noves['abans', pant]) for y in (fetes['ara', pant], noves['ara', pant])]
                            difs[pag, pant], millor = min(((difereix(*p, tmp), p) for p in parelles), key=lambda d: d[0])
                            fetes['abans', pant][pag], fetes['ara', pant][pag] = millor
    finally:
        for nom, ref in (('abans', o.abans), ('ara', o.ara)):
            if ref:
                subprocess.run(['git', '-C', str(ARREL), 'worktree', 'remove', '--force', carpetes[nom]], check=False)

    cos, resum, informe = [], [], {}
    for pag in pagines:
        for pant in PANTALLES:
            fa, fb = fetes['abans', pant][pag], fetes['ara', pant][pag]
            nom = f'{pag} · {pant}'
            if not fa or not fb:
                if fa or fb:
                    resum.append(f'- **{nom}**: {"pàgina nova" if fb else "la pàgina ja no hi és"}')
                continue
            a, b, z = zones(fa, fb, tmp)
            informe[nom] = {'zones': len(z), 'abans': a.shape[0], 'ara': b.shape[0]}
            if not z:
                continue
            px = sum(max(a1 - a0, b1 - b0) for a0, a1, b0, b1 in z)
            text = f'{len(z)} {"zona canviada" if len(z) == 1 else "zones canviades"}, {px} px d\'alçada' + (
                f' (la pàgina passa de {a.shape[0]} a {b.shape[0]} px)' if a.shape[0] != b.shape[0] else '')
            resum.append(f'- **{nom}**: {text}')
            cos.append(f'<h2>{html.escape(nom)}</h2><p>{text}</p>')
            for k, (a0, a1, b0, b1) in enumerate(z[:MAX_ZONES]):
                arxius = [f'{len(resum)}-{k}-{q}.png' for q in ('abans', 'ara')]
                retall(a, a0, a1, sortida / arxius[0])
                retall(b, b0, b1, sortida / arxius[1])
                cos.append(f'<div class="z"><figure><figcaption>Abans, a {a0} px</figcaption><img loading="lazy" src="{arxius[0]}"></figure>'
                           f'<figure><figcaption>Després, a {b0} px</figcaption><img loading="lazy" src="{arxius[1]}"></figure></div>')
            if len(z) > MAX_ZONES:
                cos.append(f'<p>I {len(z) - MAX_ZONES} zones més.</p>')
    cap = f'{len(resum)} de {len(informe)} captures han canviat' if resum else f'Cap de les {len(informe)} captures no ha canviat'
    (sortida / 'resum.md').write_text(f'### Abans i després: {cap}\n\n' + '\n'.join(resum) + '\n', encoding='utf-8')
    (sortida / 'informe.json').write_text(json.dumps(informe, ensure_ascii=False, indent=1), encoding='utf-8')
    (sortida / 'index.html').write_text(f'''<!doctype html><html lang="ca"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Abans i després</title><style>body{{font:16px system-ui;margin:24px;background:#eef2f7;color:#1d2330}} .z{{display:flex;gap:16px;margin:0 0 28px;align-items:flex-start}}
figure{{margin:0;flex:0 1 auto;min-width:0}} img{{max-width:100%;border:1px solid #9aabc2;background:#fff}} figcaption{{font-weight:600;margin:0 0 6px}}</style>
<h1>{cap}</h1>{"".join(cos)}</html>''', encoding='utf-8')
    print((sortida / 'resum.md').read_text(encoding='utf-8'))


if __name__ == '__main__':
    sys.exit(main())
