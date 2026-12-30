"""Comprova la sintaxi de tot el JavaScript del web abans de publicar-lo.

Un sol error de sintaxi (p. ex. un comentari // que s'empassa el final d'una línia) fa que el
navegador no executi res d'aquell fitxer o <script>, i la funció deixa de funcionar sense avís.
Revisa els .js (fora de vendor/) i els <script> escrits dins de les pàgines .html. Cal node.
També les dades estructurades dels conjunts de dades (Dataset): Google demana nom, descripció i un autor amb tipus i nom.
"""
import json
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


def datasets(o):
    """Cada Dataset d'un bloc JSON-LD, també els que són dins d'un altre objecte."""
    if isinstance(o, dict):
        if o.get('@type') == 'Dataset':
            yield o
        for v in o.values():
            yield from datasets(v)
    elif isinstance(o, list):
        for v in o:
            yield from datasets(v)


def comprova_jsonld(codi, on):
    global mal
    try:
        dades = json.loads(codi)
    except ValueError as err:
        mal = 1
        print('::error %s::JSON-LD mal escrit: %s' % (on, err))
        return
    for d in datasets(dades):
        # Un autor que només és {"@id": …} cap a una altra pàgina no té tipus per a Google (avís de Search Console, 23-12-2026)
        autors = d.get('creator') if isinstance(d.get('creator'), list) else [d.get('creator')]
        falta = [k for k in ('name', 'description') if not d.get(k)]
        if not all(isinstance(a, dict) and a.get('@type') in ('Person', 'Organization') and a.get('name') for a in autors):
            falta.append('creator (amb @type i name)')
        if falta:
            mal = 1
            print('::error %s::Dataset sense %s' % (on, ', '.join(falta)))


def gruix_escrit(desc):
    """El gruix d'una descripció, «…Gruix de neu estimat: de 10 a 30 cm de baix a dalt (29 de desembre).»: el text i el dia, o None."""
    return re.search(r'(?:[Gg]ruix|[Ee]spesor|[Dd]epth)[^:(]*: ([^:]*?) \((\d+) [^)]*\)\.(?= |$)', desc)


def comprova_gruix(text, on):
    """Fitxes de cims, estacions i rutes: el gruix de la descripció (el que ensenya Google) és el mateix que el de la pàgina, i del mateix dia."""
    global mal
    caixa = re.search(r'id="ll-gruix" data-dia="\d{4}-\d\d-(\d\d)">(.*?)<p class="gx-peu">', text, re.S)
    if not caixa:
        return
    # Les caselles de l'estimat (.gx-e), no la del mesurat; «quasi gens» no porta número i a la descripció, si n'hi ha un altre de més gran, és un 0
    valors = [(re.findall(r'\d+', v) or ['0'])[0] for v in re.findall(r'<div class="gx-e"><span class="etiqueta">.*?</span><span class="valor">(.*?)</span>', caixa[2], re.S)]
    valors = list(dict.fromkeys(valors))
    # Cada xifra de gruix, l'estimada i la mesurada, porta el dia escrit a sota
    for mena, resta in re.findall(r'<div class="(gx-[em])">(.*?)</div>', caixa[2], re.S):
        if not re.search(r'<span class="detall">.*?\b%d\b' % int(caixa[1]), resta, re.S):
            mal = 1
            print('::error %s::Una casella del gruix (%s) no porta la data' % (on, mena))
    meta = re.search(r'<meta name="description" content="([^"]*)"', text)
    desc = gruix_escrit(meta[1] if meta else '')
    # A un refugi o una ruta, la descripció pot no dir el gruix: tot tapat pels núvols, o no hi cabia (llocs_pagines.py, descripcio)
    if not desc and re.search(r'(^|[=/])(refugis|rutes)/', on) and meta and not re.search(r'\d\s*cm\b', meta[1]):
        return
    if not desc or int(desc[2]) != int(caixa[1]) or (re.findall(r'\d+', desc[1]) or ['0']) != valors:
        mal = 1
        print('::error %s::El gruix de la descripció no és el de la pàgina: «%s» i «%s»' % (on, desc[1] if desc else 'cap', ', '.join(valors)))


fitxers = subprocess.check_output(['git', 'ls-files', '*.js', '*.html']).decode().split()
fitxers = [f for f in fitxers if not f.startswith('vendor/')]
for f in fitxers:
    text = open(f, encoding='utf-8').read()
    if f.endswith('.js'):
        comprova(text, bool(re.search(r'^\s*(import|export)\s', text, re.M)), 'file=' + f)
        continue
    comprova_gruix(text, 'file=' + f)
    for m in re.finditer(r'<script(\s[^>]*)?>(.*?)</script>', text, re.S):
        at, codi = m.group(1) or '', m.group(2)
        if 'application/ld+json' in at:
            comprova_jsonld(codi, 'file=%s,line=%d' % (f, text[:m.start()].count('\n') + 1))
        if 'src=' in at or not codi.strip() or re.search(r'type="(application/(ld\+)?json|importmap|text/template)"', at):
            continue
        comprova(codi, 'type="module"' in at, 'file=%s,line=%d' % (f, text[:m.start()].count('\n') + 1))

print('%d fitxers revisats' % len(fitxers))
sys.exit(mal)
