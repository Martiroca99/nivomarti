"""Comprova la sintaxi de tot el JavaScript del web abans de publicar-lo.

Un sol error de sintaxi (p. ex. un comentari // que s'empassa el final d'una línia) fa que el
navegador no executi res d'aquell fitxer o <script>, i la funció deixa de funcionar sense avís.
Revisa els .js (fora de vendor/) i els <script> escrits dins de les pàgines .html. Cal node.
"""
import os
import re
import subprocess
import sys
import tempfile

mal = 0


def comprova(codi, modul, on):
    global mal
    with tempfile.NamedTemporaryFile('w', suffix='.mjs' if modul else '.js', delete=False, encoding='utf-8') as t:
        t.write(codi)
        nom = t.name
    r = subprocess.run(['node', '--check', nom], capture_output=True, text=True)
    os.unlink(nom)
    if r.returncode:
        mal = 1
        linies = r.stderr.strip().splitlines()
        err = next((l for l in linies if 'Error' in l), linies[0] if linies else '')[:160]
        print('::error %s::Error de sintaxi: %s' % (on, err))


fitxers = subprocess.check_output(['git', 'ls-files', '*.js', '*.html']).decode().split()
fitxers = [f for f in fitxers if not f.startswith('vendor/')]
for f in fitxers:
    text = open(f, encoding='utf-8').read()
    if f.endswith('.js'):
        comprova(text, bool(re.search(r'^\s*(import|export)\s', text, re.M)), 'file=' + f)
        continue
    for m in re.finditer(r'<script(\s[^>]*)?>(.*?)</script>', text, re.S):
        at, codi = m.group(1) or '', m.group(2)
        if 'src=' in at or not codi.strip() or re.search(r'type="(application/(ld\+)?json|importmap|text/template)"', at):
            continue
        comprova(codi, 'type="module"' in at, 'file=%s,line=%d' % (f, text[:m.start()].count('\n') + 1))

print('%d fitxers revisats' % len(fitxers))
sys.exit(mal)
