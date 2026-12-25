#!/usr/bin/env python3
"""Posa una branca al dia amb main i resol sol els conflictes dels fitxers que es generen.

Quan dues propostes toquen alhora comu.js o una traducció, xoquen unes 150 pàgines, però gairebé mai per res escrit a mà:
són les còpies en castellà i anglès i els números ?v=. Aquest script ho resol i deixa per a una persona només la resta.

    python3 scripts/fusiona.py               # porta origin/main a la branca actual, ho torna a generar tot i ho comprova
    python3 scripts/fusiona.py --continua    # després de resoldre a mà els conflictes que hagi dit (i de fer-ne git add)

Què fa:
  · es/, en/, i18n/<idioma>*.js, estil.min.css i <regió>/index.html (andorra, arago…): es tornen a generar;
  · ?v=: si només l'ha pujat una banda, val el seu; si l'han pujat totes dues, el més alt + 1 (el contingut és nou), a tot arreu;
  · i18n/es.json i en.json: s'ajunten per clau; si les dues bandes han canviat el mateix text, ho diu.
Una branca vella que encara no té l'script el pot agafar de main:
    git fetch origin main && git show origin/main:scripts/fusiona.py > /tmp/fusiona.py && python3 /tmp/fusiona.py

No puja res a GitHub. Surt amb 0 si la fusió és desada, 2 si queden conflictes de debò, 1 si falla una comprovació.
"""
import json
import os
import re
import subprocess
import sys
import tempfile

ARREL = subprocess.run(['git', 'rev-parse', '--show-toplevel'], capture_output=True, text=True, check=True).stdout.strip()
SOL = 'Al dia amb main'      # fusió feta sense que ningú toqui res: .github/scripts/ja_provat.py la reconeix per aquest text
GENERATS = re.compile(r'^((es|en)/[^/]+\.html|(es|en)/(andorra|arago|luchon-navarra|catalunya-nord-arieja)/.*|i18n/(es|en)(-\w+)?\.js|estil\.min\.css|(andorra|arago|luchon-navarra|catalunya-nord-arieja)/index\.html)$')
REF = re.compile(r'((?<![\w./-])[\w./-]+\.(?:js|mjs|css)\?v=)([0-9A-Za-z]+(?:\.[0-9]+)*)')
V_IDIOMA = re.compile(r"(\bV_IDIOMA = ')([0-9]+)")
CODI = ('*.html', '*.js', '*.mjs', '*.py', ':!.github', ':!vendor', ':!docs')


def git(*a, be=True, entrada=None):
    r = subprocess.run(['git', *a], cwd=ARREL, capture_output=True, input=entrada)
    if be and r.returncode:
        sys.exit('git %s: %s' % (' '.join(a), r.stderr.decode(errors='replace').strip()))
    return r


def text(*a):
    return git(*a).stdout.decode('utf-8').strip()


def recurs(ref):
    """«../comu.js?v=» -> «comu.js»."""
    return re.sub(r'^(\.{0,2}/)+', '', ref[:-3])


def versions(rev):
    """{fitxer: número ?v= més alt} d'un commit."""
    v = {}
    for l in git('grep', '-hE', r'\.(js|mjs|css)\?v=[0-9]|V_IDIOMA = ', rev, '--', *CODI, be=False).stdout.decode('utf-8', 'replace').splitlines():
        for ref, n in REF.findall(l):
            if n.isdigit():
                v[recurs(ref)] = max(int(n), v.get(recurs(ref), 0))
        m = V_IDIOMA.search(l)
        if m:
            v['i18n/idioma.js'] = max(int(m.group(2)), v.get('i18n/idioma.js', 0))
    return v


def tria(b, o, t):
    """Número ?v= que toca: b = abans de separar-se, o = la branca, t = main (0 si no hi era)."""
    if o == b or t == b:
        return max(o, t)
    return max(o, t) + 1


def posa_versions(s, finals):
    def rep(m):
        n = finals.get(recurs(m.group(1)))
        return m.group(1) + (str(n) if n and m.group(2).isdigit() else m.group(2))
    s = REF.sub(rep, s)
    return V_IDIOMA.sub(lambda m: m.group(1) + str(finals.get('i18n/idioma.js', m.group(2))), s)


def ajunta_claus(b, o, t):
    """Fusió per clau de dos diccionaris. Torna (resultat, claus que han canviat diferent a cada banda)."""
    res, xoc = {}, []
    for k in list(t) + [k for k in o if k not in t]:
        vb, vo, vt = b.get(k), o.get(k), t.get(k)
        if vo != vt and vo != vb and vt != vb:
            xoc.append(k)
        v = vt if vo == vb else vo
        if v is not None:
            res[k] = v
    return res, xoc


def ajunta_text(b, o, t):
    """Fusió de tres textos sense mirar els ?v=. None si queda algun conflicte de debò."""
    seves = {}
    for s in (o, t):          # els que no són números (resums del contingut) els refan els generadors: de moment, els de main
        seves.update({r: v for r, v in REF.findall(s)})
    neutre = lambda s: V_IDIOMA.sub(r'\g<1>0', REF.sub(r'\g<1>@', s))
    with tempfile.TemporaryDirectory() as d:
        noms = []
        for n, s in zip('obt', (o, b, t)):
            noms.append(os.path.join(d, n))
            open(noms[-1], 'w', encoding='utf-8', newline='').write(neutre(s))
        r = subprocess.run(['git', 'merge-file', '-p', *noms], capture_output=True)
    if r.returncode:
        return None
    return re.sub(r'((?<![\w./-])[\w./-]+\.(?:js|mjs|css)\?v=)@', lambda m: m.group(1) + seves[m.group(1)], r.stdout.decode('utf-8'))


def resol(fitxer):
    """Escriu la versió resolta d'un fitxer en conflicte (sense git add). Torna None, o el motiu pel qual cal mirar-lo a mà."""
    costats = {n: git('show', ':%d:%s' % (n, fitxer), be=False) for n in (1, 2, 3)}
    hi_es = {n: r.returncode == 0 for n, r in costats.items()}
    p = os.path.join(ARREL, fitxer)
    if GENERATS.match(fitxer):
        if hi_es[3] or hi_es[2]:
            os.makedirs(os.path.dirname(p), exist_ok=True)
            open(p, 'wb').write(costats[3 if hi_es[3] else 2].stdout)
        elif os.path.exists(p):
            os.remove(p)
        return None
    if not (hi_es[2] and hi_es[3]):
        return "una banda l'ha esborrat i l'altra l'ha canviat"
    try:
        b, o, t = (costats[n].stdout.decode('utf-8') if hi_es[n] else '' for n in (1, 2, 3))
    except UnicodeDecodeError:
        return 'no és un fitxer de text'
    if re.fullmatch(r'i18n/(es|en)\.json', fitxer):
        res, xoc = ajunta_claus(*(json.loads(x or '{}') for x in (b, o, t)))
        if xoc:
            return 'traduït diferent a cada banda: ' + ' | '.join(x[:70] for x in xoc[:5])
        nou = json.dumps(res, ensure_ascii=False, indent=1)
    else:
        nou = ajunta_text(b, o, t)
        if nou is None:
            return 'les dues bandes han canviat les mateixes línies'
    open(p, 'w', encoding='utf-8', newline='').write(nou)
    return None


def en_conflicte():
    return [f for f in git('diff', '--name-only', '--diff-filter=U', '-z').stdout.decode('utf-8').split('\0') if f]


def main():
    if not os.path.exists(os.path.join(ARREL, text('rev-parse', '--git-path', 'MERGE_HEAD'))):
        if '--continua' in sys.argv:
            sys.exit('No hi ha cap fusió a mitges.')
        if text('status', '--porcelain', '--untracked-files=no'):
            sys.exit('Hi ha canvis sense desar: fes-ne un commit abans.')
        git('fetch', '-q', 'origin', '+main:refs/remotes/origin/main')
        if git('merge-base', '--is-ancestor', 'origin/main', 'HEAD', be=False).returncode == 0:
            print('La branca ja és al dia amb main.')
            return 0
        r = git('merge', '--no-commit', '--no-ff', 'origin/main', be=False)
        if git('rev-parse', '-q', '--verify', 'MERGE_HEAD', be=False).returncode:
            sys.exit("La fusió no ha pogut començar (si el clon és parcial, fes abans «git fetch --unshallow»): " + r.stderr.decode(errors='replace').strip())
        tots = en_conflicte()
        pendents = {f: m for f in tots for m in [resol(f)] if m}
        resolts = [f for f in tots if f not in pendents]
        if resolts:     # tots de cop: un git add per fitxer triga molt en un repositori gros
            git('add', '-A', '--', *resolts)
        print('%d fitxers en conflicte, %d resolts sols.' % (len(tots), len(tots) - len(pendents)))
    else:
        pendents = {f: 'encara marcat com a conflicte (falta el git add)' for f in en_conflicte()}
    if pendents:
        print('\nAquests els has de resoldre tu (treu-ne les marques i fes-ne git add), i després: python3 scripts/fusiona.py --continua')
        for f, m in sorted(pendents.items()):
            print('  %s: %s' % (f, m))
        return 2

    nostre, main_ = text('rev-parse', 'HEAD'), text('rev-parse', 'MERGE_HEAD')
    b, o, t = (versions(r) for r in (text('merge-base', nostre, main_), nostre, main_))
    finals = {f: tria(b.get(f, 0), o.get(f, 0), t.get(f, 0)) for f in {*o, *t}}
    for f in text('ls-files', '--', *CODI).splitlines():
        p = os.path.join(ARREL, f)
        s = open(p, encoding='utf-8', newline='').read()
        nou = posa_versions(s, finals)
        if nou != s:
            open(p, 'w', encoding='utf-8', newline='').write(nou)
    pujades = sorted('%s?v=%d' % (f, n) for f, n in finals.items() if n > max(o.get(f, 0), t.get(f, 0)))
    if pujades:
        print("Pujats perquè les dues bandes els havien canviat: " + ', '.join(pujades))

    # regions.py parteix de les pàgines i idiomes.py del que deixa regions.py; al final, regions.py agafa el diccionari nou
    for ordre in ('css_min', 'regions', 'idiomes', 'regions'):
        r = subprocess.run([sys.executable, 'scripts/%s.py' % ordre], cwd=ARREL, capture_output=True, text=True)
        if r.returncode:
            print('scripts/%s.py ha fallat:\n%s%s' % (ordre, r.stdout[-1500:], r.stderr[-1500:]))
            return 1
    git('add', '-u')
    git('add', '--', *[x for x in ('es', 'en', 'andorra', 'arago', 'luchon-navarra', 'catalunya-nord-arieja', 'i18n') if os.path.isdir(x)])

    # La mateixa vista que tindrà la proposta a GitHub: main primer i la branca després
    prova = text('commit-tree', text('write-tree'), '-p', main_, '-p', nostre, '-m', 'prova de fusió')
    proves = {
        'versions ?v=': ['scripts/comprova_versions.py', prova], "full d'estil": ['scripts/css_min.py', '--comprova'],
        'sintaxi': ['.github/scripts/comprova_sintaxi.py'], 'enllaços': ['.github/scripts/comprova_enllacos.py'],
        'Andorra': ['scripts/regions.py', '--comprova']}
    engegades = {n: subprocess.Popen([sys.executable, *a], cwd=ARREL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True) for n, a in proves.items()}
    malament = 0
    for n, p in engegades.items():
        sortida = p.communicate()[0]
        print(('ok     ' if p.returncode == 0 else 'ERROR  ') + n)
        if p.returncode:
            malament += 1
            print(sortida[-2000:])
    if malament:
        print("\nLa fusió no s'ha desat. Arregla-ho i torna-hi amb: python3 scripts/fusiona.py --continua")
        return 1
    git('commit', '-q', '-m', 'Al dia amb main (amb canvis a mà)' if '--continua' in sys.argv else SOL)
    print('\nFet. Puja-ho amb: git push origin HEAD')
    return 0


if __name__ == '__main__':
    sys.exit(main())
