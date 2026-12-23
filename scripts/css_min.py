#!/usr/bin/env python3
"""Fa estil.min.css (el full d'estil que baixen les pàgines) a partir d'estil.css (el que s'edita).

Només treu comentaris i espais: hi ha les mateixes regles, en el mateix ordre, amb els mateixos valors. Una línia per
regla, perquè git pugui fusionar branques. També posa a totes les pàgines l'enllaç amb l'empremta del contingut
(estil.min.css?v=…): no cal pujar cap número a mà.

Després de tocar estil.css:  python scripts/css_min.py
Per comprovar-ho:            python scripts/css_min.py --comprova   (surt amb error si estil.min.css o algun enllaç és vell)

No es parteix per pàgines: mesurat el 22-XII-2026 (Pixel 7, CPU ×4), servir només les regles de cada pàgina no fa ni la
primera pintada ni el recàlcul d'estils més ràpids, i en canviar de pàgina es tornaria a baixar la part comuna.
"""
import glob, hashlib, os, re, sys

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENLLAC = re.compile(r'(<link rel="stylesheet" href="(?:\.\./)*)estil(?:\.min)?\.css\?v=\w+(")')
PECA = re.compile(r'''/\*.*?\*/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|url\(\s*[^"'\s)][^)]*\)|\s+|.''', re.S)


def compacta(css):
    peces = []
    for p in PECA.findall(css):
        if p.startswith('/*') or p.isspace():     # un comentari separa com un espai
            if peces and peces[-1] != ' ':
                peces.append(' ')
        else:
            peces.append(p)
    out, nivell = [], 0
    for i, p in enumerate(peces):
        if p == ' ':
            abans = out[-1] if out else '{'
            despres = peces[i + 1] if i + 1 < len(peces) else '}'
            # Al voltant d'aquests signes l'espai no vol dir res; a la resta (selectors, calc(), and (…)) es deixa
            if abans[-1] in '{};,\n' or despres in ('{', '}', ';', ','):
                continue
        if p == '}':
            if out and out[-1] == ';':
                out.pop()
            nivell -= 1
            out.append('}\n' if nivell == 0 else '}')
            continue
        if p == '{':
            nivell += 1
        out.append(p)
    if nivell:
        raise SystemExit('estil.css: claus desaparellades')
    return ''.join(out)


def pagines():
    return sorted(f for d in ('', 'es/', 'en/') for g in ('*.html', 'cims/*.html', 'estacions/*.html', 'refugis/*.html', 'rutes/*.html', 'gruix/*.html')
                  for f in glob.glob(os.path.join(ARREL, d + g)))


def main():
    comprova = '--comprova' in sys.argv
    with open(os.path.join(ARREL, 'estil.css'), encoding='utf-8') as f:
        cos = compacta(f.read())
    desti = os.path.join(ARREL, 'estil.min.css')
    vells = []
    if not os.path.exists(desti) or open(desti, encoding='utf-8').read() != cos:
        vells.append('estil.min.css')
        if not comprova:
            with open(desti, 'w', encoding='utf-8') as f:
                f.write(cos)
    nou = r'\g<1>estil.min.css?v=%s\2' % hashlib.sha256(cos.encode()).hexdigest()[:8]
    for p in pagines():
        with open(p, encoding='utf-8') as f:
            s = f.read()
        t = ENLLAC.sub(nou, s)
        if t != s:
            vells.append(os.path.relpath(p, ARREL))
            if not comprova:
                with open(p, 'w', encoding='utf-8') as f:
                    f.write(t)
    if comprova and vells:
        print('::error::El full d\'estil compactat no és al dia (%d fitxers: %s). Executa: python scripts/css_min.py'
              % (len(vells), ', '.join(vells[:5])))
        sys.exit(1)
    print('estil.min.css: %s' % ('al dia' if not vells else '%d fitxers actualitzats' % len(vells)))


if __name__ == '__main__':
    main()
