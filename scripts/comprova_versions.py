#!/usr/bin/env python3
"""Comprova que cap CSS/JS propi ha canviat sense pujar-li el ?v=.

El service worker (sw.js) guarda per sempre els fitxers amb ?v=…: si un fitxer canvia i la
pàgina el continua demanant amb el mateix ?v=, els mòbils que ja l'havien vist (sobretot l'app
instal·lada) no veuen mai el canvi. Per a cada referència «fitxer?v=X» de les pàgines HTML,
busca el commit on va aparèixer i mira si el fitxer ha canviat després. Necessita l'historial
sencer (fetch-depth: 0). Surt amb error si en troba cap.

python3 scripts/comprova_versions.py [COMMIT]     (per defecte, HEAD; scripts/fusiona.py hi passa la fusió encara no desada)
"""
import hashlib, os, re, subprocess, sys
from collections import defaultdict

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# També les cadenes dins de scripts (scriptsDiferits, createElement('script')…), no només src=/href=, i els mòduls que es demanen amb ./ (neu3d.js)
REF = re.compile(r'(?:src=|href=)?["\'](?:\.{1,2}/)*([a-z0-9_\-/]+\.(?:js|css))\?v=([0-9a-z]+)["\']', re.I)


def git(*a):
    return subprocess.run(['git', *a], cwd=ARREL, capture_output=True, text=True, check=True).stdout


def main(rev='HEAD'):
    refs, refs_i18n = defaultdict(set), defaultdict(set)   # (fitxer, versió) -> pàgines
    for d, _, fs in os.walk(ARREL):
        if '/.git' in d or '/vendor' in d or '/node_modules' in d:
            continue
        for f in fs:
            if f.endswith(('.html', '.js')):
                p = os.path.join(d, f)
                for fit, v in REF.findall(open(p, encoding='utf-8', errors='ignore').read()):
                    if not fit.startswith('vendor/'):
                        (refs_i18n if fit.startswith('i18n/') else refs)[(fit, v)].add(os.path.relpath(p, ARREL))
    dolents = []
    for (fit, v), pags in sorted(refs.items()):
        if not os.path.exists(os.path.join(ARREL, fit)):
            continue
        ultim = git('log', '-1', '--first-parent', '--format=%H %h %s', rev, '--', fit).strip()
        if not ultim:
            continue
        h, resum = ultim.split(' ', 1)
        abans = subprocess.run(['git', 'grep', '-q', '-E', '%s\\?v=%s["\']' % (re.escape(fit), v), h + '^1', '--', '*.html', '*.js'], cwd=ARREL, stderr=subprocess.DEVNULL)
        if abans.returncode == 0:   # la mateixa versió ja hi era abans del canvi: no s'ha pujat
            dolents.append((fit, v, len(pags), resum))
    for fit, v, n, c in dolents:
        print('::error::%s ha canviat després de ?v=%s (%d pàgines encara el demanen així). Puja-li el número. Últim canvi: %s' % (fit, v, n, c))
    if not dolents:
        print('Totes les versions ?v= estan al dia (%d referències).' % len(refs))
    altres = versions_i18n(refs_i18n) + claus_css() + marques_conflicte()
    return 1 if (dolents or altres) else 0


def versions_i18n(refs):
    """Els fitxers d'i18n/ porten de versió un resum del contingut (scripts/idiomes.py): la que demanen les pàgines ha de ser la d'ara."""
    mal = 0
    for (fit, v), pags in sorted(refs.items()):
        p = os.path.join(ARREL, fit)
        ara = hashlib.md5(open(p, 'rb').read()).hexdigest()[:8] if os.path.exists(p) else None
        if v != ara:
            print('::error::%s?v=%s (%d pàgines, p. ex. %s) no és la versió del fitxer (%s). Passa scripts/idiomes.py' % (fit, v, len(pags), min(pags), ara or 'no hi és'))
            mal += 1
    return mal


def claus_css():
    """Els CSS propis han de tenir les claus { } equilibrades: una clau perduda en resoldre un conflicte
    deixa la resta del fitxer dins d'un @media i trenca l'estil sense cap error visible."""
    mal = 0
    for f in sorted(os.listdir(ARREL)):
        if not f.endswith('.css'):
            continue
        s = open(os.path.join(ARREL, f), encoding='utf-8').read()
        s = re.sub(r'/\*.*?\*/', '', s, flags=re.S)
        s = re.sub(r'"[^"\n]*"|\'[^\'\n]*\'', '""', s)
        d = s.count('{') - s.count('}')
        if d:
            print('::error::%s té les claus desequilibrades (%+d): falta o sobra alguna «}»' % (f, d))
            mal += 1
    return mal


def marques_conflicte():
    """Cap fitxer del web amb marques de conflicte de git (<<<<<<< / >>>>>>>) oblidades."""
    mal = 0
    for d, _, fs in os.walk(ARREL):
        if '/.git' in d or '/vendor' in d or '/node_modules' in d:
            continue
        for f in fs:
            if f.endswith(('.css', '.js', '.html', '.json', '.py')):
                p = os.path.join(d, f)
                for n, l in enumerate(open(p, encoding='utf-8', errors='ignore'), 1):
                    if l.startswith(('<<<<<<< ', '>>>>>>> ')):
                        print('::error::%s:%d té una marca de conflicte de git' % (os.path.relpath(p, ARREL), n))
                        mal += 1
                        break
    return mal


if __name__ == '__main__':
    sys.exit(main(*sys.argv[1:2]))

