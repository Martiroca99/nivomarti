#!/usr/bin/env python3
"""Cap regla «…:has(…) … span»: una regla amb :has() que acaba en una etiqueta sola.

El navegador, cada cop que entra o surt un element del document (per exemple cada rajola d'un mapa que es mou), torna a
calcular l'estil de tot el que hi ha al final de les regles amb :has(). Si el final és «span», «label» o «*», són tots els de
la pàgina: el 23-XII-2026 una regla d'un botó va fer un 40 % més lent canviar de zona al mapa de la portada en un mòbil modest.
El final ha de ser una classe o un id propis («.gx-obre-t», no «span»).

python3 .github/scripts/prova_css_has.py            (surt amb error si en troba cap)
python3 .github/scripts/prova_css_has.py --prova    (comprova que la prova ho detecta)
"""
import os, re, subprocess, sys

ARREL = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SOLS = {'body', 'html'}   # n'hi ha un de sol a cada pàgina: no costa res
# Fills directes d'una fila de botons que gairebé no canvia; mesurades, no pesen
PERMESES = {'.ll-botons:has(> :nth-child(5):last-child) > *', '.ll-botons:has(> :nth-child(5):last-child) > :nth-child(n+4)'}


def talla(sel, on):
    """Parteix el selector pels caràcters d'«on» que no són dins de parèntesis ni claudàtors."""
    trossos, nivell = [''], 0
    for c in sel:
        nivell += (c in '([') - (c in ')]')
        if nivell == 0 and c in on:
            trossos.append('')
        else:
            trossos[-1] += c
    return [t.strip() for t in trossos if t.strip()]


def dolentes(css):
    css = re.sub(r'/\*.*?\*/', ' ', css, flags=re.S)
    for m in re.finditer(r'([^{};]+)\{', css):
        if m[1].strip().startswith('@'):
            continue
        for sel in talla(' '.join(m[1].split()), ','):
            peces = talla(sel, ' >+~')
            if not any(':has(' in p for p in peces[:-1]) or sel in PERMESES:
                continue
            final = peces[-1]
            # :is() i :where() serveixen de clau si totes les opcions en tenen; el que hi ha dins de :not(), :nth-child()… no
            while re.search(r'\([^()]*\)', final):
                final = re.sub(r':([\w-]+)\(([^()]*)\)', lambda m: '.clau' if m[1] in ('is', 'where') and all(re.search(r'[.#\[]', o) for o in m[2].split(',')) else '', final)
            if not re.search(r'[.#\[]', final) and final not in SOLS:
                yield sel


def main():
    if '--prova' in sys.argv:
        for css, n in (('.a:has([b]) .c span { x: y }', 1), ('@media screen { #e .b:not(:has(.d)) > h2, .z { x: y } }', 1),
                       ('.a:has(> i) > * { x: y }', 1), ('.a:has(.b) :not(.c) { x: y }', 1), ('.a:has([b]) .c .d { x: y }', 0), ('.a:has([b]) :is(.c, .d):not(.e) { x: y }', 0),
                       ('.a:has([b]) :is(.c, p) { x: y }', 1),
                       ('html:has(.b) body { x: y }', 0), ('.a span:has(.b) { x: y }', 0), ('.a .b span { x: y }', 0)):
            assert len(list(dolentes(css))) == n, css
        print('La prova detecta les regles lentes.')
        return
    fitxers = subprocess.run(['git', 'ls-files', '*.css', '*.html'], cwd=ARREL, capture_output=True, text=True, check=True).stdout.split('\n')
    mals = set()
    for f in filter(None, fitxers):
        if f.startswith('vendor/') or f == 'estil.min.css' or f[:3] in ('es/', 'en/'):
            continue
        text = open(os.path.join(ARREL, f), encoding='utf-8').read()
        if f.endswith('.html'):
            text = '\n'.join(re.findall(r'<style[^>]*>(.*?)</style>', text, re.S))
        mals |= {(f, s) for s in dolentes(text)}
    for f, s in sorted(mals):
        print('::error file=%s::Regla amb :has() que acaba en una etiqueta sola: «%s». Posa-hi una classe pròpia al final.' % (f, s))
    if mals:
        sys.exit(1)
    print('Cap regla amb :has() fa recalcular totes les etiquetes de la pàgina.')


if __name__ == '__main__':
    main()
