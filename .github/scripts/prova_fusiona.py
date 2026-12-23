"""Prova de scripts/fusiona.py (un repositori de mentida, amb dues branques que toquen el mateix) i de ja_provat.py.

python3 .github/scripts/prova_fusiona.py
"""
import json
import os
import subprocess
import sys
import tempfile

ARREL = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
errors = []


def mira(nom, val, esperat):
    ok = val == esperat
    print(('ok    ' if ok else 'ERROR ') + nom + ('' if ok else ': %r, i havia de ser %r' % (val, esperat)))
    if not ok:
        errors.append(nom)


def git(*a):
    return subprocess.run(['git', *a], check=True, capture_output=True, text=True).stdout


def escriu(**fitxers):
    for nom, s in fitxers.items():
        p = {'pag': 'index.html', 'es': 'es/index.html', 'dic': 'i18n/es.json', 'css': 'estil.css', 'altra': 'altra.html'}[nom]
        os.makedirs(os.path.dirname(p) or '.', exist_ok=True)
        open(p, 'w', encoding='utf-8').write(s)
    git('add', '-A')
    git('commit', '-qm', 'canvi')


def pagina(titol, comu, peu):
    return '<h1>%s</h1>\n<p>1</p>\n<p>2</p>\n<p>3</p>\n<script src="comu.js?v=%d"></script><script src="a.js?v=3"></script>\n<p>4</p>\n<p>5</p>\n<p>6</p>\n<i>%s</i>\n' % (titol, comu, peu)


os.chdir(tempfile.mkdtemp())
git('init', '-q', '-b', 'main')
git('config', 'user.name', 'prova')
git('config', 'user.email', 'prova@exemple.cat')
# Generadors de mentida: es/index.html surt d'index.html
os.makedirs('scripts')
os.makedirs('.github/scripts')
os.makedirs('en')
os.makedirs('andorra')
open('en/x', 'w').close()
open('andorra/x', 'w').close()
for f in ('css_min', 'regions', 'comprova_versions'):
    open('scripts/%s.py' % f, 'w').close()
for f in ('comprova_sintaxi', 'comprova_enllacos'):
    open('.github/scripts/%s.py' % f, 'w').close()
open('scripts/idiomes.py', 'w').write("open('es/index.html', 'w').write('GENERAT ' + open('index.html').read())\n")
d0 = {'Neu': 'Nieve', 'Cota': 'Cota'}
escriu(pag=pagina('A', 7, 'peu'), es='GENERAT', dic=json.dumps(d0, indent=1), css='a\nb\nc\n')
git('remote', 'add', 'origin', os.getcwd())
git('checkout', '-qb', 'branca')
escriu(pag=pagina('A nova', 8, 'peu'), es='branca', dic=json.dumps({**d0, 'Vent': 'Viento'}, indent=1))
git('checkout', '-q', 'main')
escriu(pag=pagina('A', 8, 'peu nou'), es='main', dic=json.dumps({'Neu': 'La nieve', 'Cota': 'Cota', 'Sol': 'Sol'}, indent=1), altra='<script src="../comu.js?v=8"></script>')
git('checkout', '-q', 'branca')

sys.path.insert(0, os.path.join(ARREL, 'scripts'))
fusiona = [sys.executable, os.path.join(ARREL, 'scripts', 'fusiona.py')]
r = subprocess.run(fusiona, capture_output=True, text=True)
mira('fusió sola', r.returncode, 0)
if r.returncode:
    print(r.stdout, r.stderr)
mira('es queden els dos canvis, i comu.js puja a 9 perquè el tenien pujat tots dos', open('index.html').read(), pagina('A nova', 9, 'peu nou'))
mira('una pàgina que només ha tocat main també demana la 9', open('altra.html').read(), '<script src="../comu.js?v=9"></script>')
mira('es/ es torna a generar', open('es/index.html').read(), 'GENERAT ' + pagina('A nova', 9, 'peu nou'))
mira('les traduccions de totes dues bandes', json.load(open('i18n/es.json')), {'Neu': 'La nieve', 'Cota': 'Cota', 'Sol': 'Sol', 'Vent': 'Viento'})
mira('commit de fusió net', (git('log', '-1', '--format=%s').strip(), git('status', '--porcelain')), ('Al dia amb main', ''))
mira('ja és al dia', subprocess.run(fusiona, capture_output=True, text=True).stdout.strip(), 'La branca ja és al dia amb main.')

# El mateix text canviat a les dues bandes: no ho pot decidir l'script
git('checkout', '-q', 'main')
escriu(css='a\nmain\nc\n', dic=json.dumps({'Neu': 'De main'}, indent=1))
git('checkout', '-q', 'branca')
escriu(css='a\nbranca\nc\n', dic=json.dumps({'Neu': 'De la branca'}, indent=1))
r = subprocess.run(fusiona, capture_output=True, text=True)
mira('conflicte de debò: ho diu i no desa res', (r.returncode, 'estil.css' in r.stdout, 'i18n/es.json' in r.stdout, git('log', '-1', '--format=%s').strip()), (2, True, True, 'canvi'))
mira('continuar sense resoldre no passa', subprocess.run(fusiona + ['--continua'], capture_output=True).returncode, 2)
open('estil.css', 'w').write('a\nmain i branca\nc\n')
open('i18n/es.json', 'w').write('{}')
git('add', '-A')
r = subprocess.run(fusiona + ['--continua'], capture_output=True, text=True)
mira('resolt a mà, es desa', (r.returncode, git('log', '-1', '--format=%s').strip(), open('estil.css').read()), (0, 'Al dia amb main (amb canvis a mà)', 'a\nmain i branca\nc\n'))

sys.path.insert(0, os.path.join(ARREL, '.github', 'scripts'))
from ja_provat import ja_provat  # noqa: E402


def gh(pares=('branca', 'main'), missatge='Al dia amb main', endavant=0, bones=1):
    def api(cami):
        if cami.startswith('commits/'):
            return {'parents': [{'sha': p} for p in pares], 'commit': {'message': missatge}}
        return {'ahead_by': endavant} if cami.startswith('compare/') else {'total_count': bones}
    return api


mira('posada al dia i ja provada: no es repeteix', ja_provat('x', 'mobils.yml', gh()), True)
mira('un commit normal es prova', ja_provat('x', 'mobils.yml', gh(pares=('branca',))), False)
mira('una fusió amb canvis a mà es prova', ja_provat('x', 'mobils.yml', gh(missatge='Al dia amb main (amb canvis a mà)')), False)
mira('una fusió amb una altra branca es prova', ja_provat('x', 'mobils.yml', gh(endavant=2)), False)
mira("si l'última no va passar, es prova", ja_provat('x', 'mobils.yml', gh(bones=0)), False)
sys.exit(1 if errors else 0)
