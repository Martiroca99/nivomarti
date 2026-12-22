"""Prova de torna_enrere.py i del pas que mou «publicat» a publica.yml, amb un repositori i un GitHub de mentida.

python3 .github/scripts/prova_torna_enrere.py     (no necessita xarxa ni toca el web)
"""
import datetime as dt
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ACI = Path(__file__).resolve().parent
TMP = Path(tempfile.mkdtemp())
REMOT, LOCAL, ESTAT = TMP / 'remot.git', TMP / 'local', TMP / 'estat.json'
ARA = dt.datetime.now(dt.timezone.utc)
errors = 0

# Un «gh» que respon des d'un fitxer
(TMP / 'bin').mkdir()
gh = TMP / 'bin' / 'gh'
gh.write_text('''#!/usr/bin/env python3
import json, sys
F = %r
e = json.load(open(F)); a = sys.argv[1:]
metode, cami = a[a.index('-X') + 1], next(x for x in a if x.startswith('repos/')).split('/', 3)[3]
if e.get('cau'): sys.exit('HTTP 503')
if 'cru' in e: print(e['cru']); sys.exit()
cos = json.load(sys.stdin) if '--input' in a else {}
out = {}
if cami == 'pages': out = {'source': {'branch': e['pages']}}
elif cami.startswith('activity'): out = e['activitat']
elif cami.startswith('issues?'): out = [i for i in e['issues'] if i['state'] == 'open' and i['bot']]
elif cami == 'issues': e['issues'].append(dict(cos, number=len(e['issues']) + 1, state='open', bot=True))
elif cami.startswith('issues/'): e['issues'][int(cami.split('/')[1]) - 1].update(cos)
elif 'dispatches' in cami: e['llancades'] += 1
else: sys.exit('ruta desconeguda ' + cami)
json.dump(e, open(F, 'w')); print(json.dumps(out))
''' % str(ESTAT))
gh.chmod(0o755)


def mira(nom, bo, detall=''):
    global errors
    print(('ok    ' if bo else 'ERROR ') + nom + ('' if bo else f': {detall}'))
    errors += not bo


def git(*a, on=LOCAL, **env):
    return subprocess.run(['git', *a], cwd=on, capture_output=True, text=True, check=True, env={**os.environ, **env}).stdout.strip()


def commit(missatge, hores, robot=False, **fitxers):
    for nom, text in fitxers.items():
        (LOCAL / nom).write_text(text)
    git('add', '-A')
    qui = ('robot', '41898282+github-actions[bot]@users.noreply.github.com') if robot else ('Persona', 'persona@exemple.org')
    quan = (ARA - dt.timedelta(hours=hores)).isoformat()
    git('commit', '-qm', missatge, GIT_AUTHOR_NAME=qui[0], GIT_AUTHOR_EMAIL=qui[1], GIT_COMMITTER_NAME=qui[0], GIT_COMMITTER_EMAIL=qui[1],
        GIT_AUTHOR_DATE=quan, GIT_COMMITTER_DATE=quan)
    sha = git('rev-parse', 'HEAD')
    git('push', '-q', 'origin', 'main')
    return sha


def publica(sha, hores):
    git('push', '-q', '-f', 'origin', f'{sha}:refs/heads/publicat')
    e = json.loads(ESTAT.read_text())
    e['activitat'].insert(0, {'after': sha, 'timestamp': (ARA - dt.timedelta(hours=hores)).strftime('%Y-%m-%dT%H:%M:%SZ')})
    ESTAT.write_text(json.dumps(e))


def clon():
    """Com actions/checkout: tot l'historial, sense fitxers."""
    on = Path(tempfile.mkdtemp(dir=TMP)) / 'c'
    git('clone', '-q', '--filter=blob:none', '--no-checkout', f'file://{REMOT}', str(on), on=TMP)
    return on


ENTORN = {'PATH': f'{TMP / "bin"}:{os.environ["PATH"]}', 'GITHUB_REPOSITORY': 'algu/web', 'ESPERA': '0', 'GITHUB_STEP_SUMMARY': ''}


def executa(ordre, **env):
    r = subprocess.run([sys.executable, str(ACI / 'torna_enrere.py'), ordre], cwd=clon(), capture_output=True, text=True, env={**os.environ, **ENTORN, **env})
    return r.returncode, r.stdout + r.stderr


def estat(**canvis):
    e = {**json.loads(ESTAT.read_text()), **canvis}
    ESTAT.write_text(json.dumps(e))
    return e


def web(f):
    return git('show', f'publicat:{f}', on=REMOT)


# El pas de publica.yml tal com és, no una còpia
PAS = re.search(r'- name: Mou «publicat» al commit provat\n        run: \|\n(.*?)\n      - name:', (ACI.parent / 'workflows' / 'publica.yml').read_text(encoding='utf-8'), re.S).group(1)
PAS = re.sub(r'^ {10}', '', PAS, flags=re.M).replace('.github/scripts/torna_enrere.py', str(ACI / 'torna_enrere.py')).replace('sleep 15', 'sleep 0')


def mou(sha):
    return subprocess.run(['bash', '-e', '-c', PAS], cwd=clon(), capture_output=True, text=True, env={**os.environ, **ENTORN, 'SHA': sha})


git('init', '-q', '--bare', '-b', 'main', str(REMOT), on=TMP)
git('config', 'uploadpack.allowFilter', 'true', on=REMOT)
git('clone', '-q', str(REMOT), str(LOCAL), on=TMP)
git('checkout', '-qb', 'main')
ESTAT.write_text(json.dumps({'pages': 'publicat', 'activitat': [], 'issues': [], 'llancades': 0}))
(LOCAL / '.github').mkdir()
a = commit('Portada nova', 50, **{'index.html': 'v1', 'dades.json': 'dia 1', '.github/w.yml': 'workflow 1'})
b = commit('Neu del dia 2', 30, robot=True, **{'dades.json': 'dia 2'})
c = commit('Canvi que no s\'arriba a publicar sol', 6, **{'nou.js': 'x'})
d = commit('Canvi dolent', 5, **{'index.html': 'trencat', '.github/w.yml': 'workflow 2'})
f = commit('Neu del dia 3', 1, robot=True, **{'dades.json': 'dia 3'})
for sha, hores in ((a, 49), (b, 29), (d, 4), (f, 0.5)):
    publica(sha, hores)

codi, text = executa('en-pausa'); mira('sense avís no està en pausa', codi == 3, text)
estat(cau=1); codi, text = executa('en-pausa'); mira('si GitHub no respon, es diu que no se sap', codi == 2, (codi, text)); estat(cau=0)
for cru in ('<html>', '', '{}', '[{}]'):       # si la consulta peta, no es pot confondre amb «no hi ha pausa»
    estat(cru=cru); codi, text = executa('en-pausa'); mira(f'una resposta estranya ({cru or "buida"}) atura la publicació', codi not in (0, 3), (codi, text))
e = estat(); del e['cru']; ESTAT.write_text(json.dumps(e))
estat(issues=[{'title': 'Web tornat enrere', 'number': 1, 'state': 'open', 'bot': False}])
codi, text = executa('en-pausa'); mira('un avís obert per un desconegut no atura res', codi == 3, text); estat(issues=[])

estat(pages='main'); codi, text = executa('torna'); mira('si el web surt de main, ho diu i no fa res', codi == 2 and web('index.html') == 'trencat', text); estat(pages='publicat')
codi, text = executa('torna', PROVA='true')
mira('la prova explica què faria i no toca res', codi == 0 and b[:7] in text and 'Canvi dolent' in text and git('rev-parse', 'publicat', on=REMOT) == f and not estat()['issues'], text)

codi, text = executa('torna')
mira('automàtic: torna a abans de l\'últim canvi d\'una persona, encara que un robot hagi publicat després', codi == 0 and web('index.html') == 'v1', text)
mira('l\'arbre és el d\'aquella versió, amb els workflows d\'ara', web('dades.json') == 'dia 2' and web('.github/w.yml') == 'workflow 2'
     and 'nou.js' not in git('ls-tree', '--name-only', 'publicat', on=REMOT), git('ls-tree', '-r', 'publicat', on=REMOT))
mira('no es perd l\'historial', git('rev-parse', 'publicat^', on=REMOT) == f)
mira('s\'obre l\'avís', [i['title'] for i in estat()['issues']] == ['Web tornat enrere'], estat())

codi, text = executa('en-pausa'); mira('ara està en pausa', codi == 0, text)
r = mou(f); mira('una publicació que ja anava pel mig no hi torna a posar la versió dolenta', r.returncode == 0 and web('index.html') == 'v1', r.stderr)
codi, text = executa('torna', QUE='anterior'); mira('prémer-lo un altre cop va una versió més enrere', codi == 0 and web('dades.json') == 'dia 1', text)
mira('amb un sol avís obert', len(estat()['issues']) == 1, estat())
codi, text = executa('torna', QUE='anterior'); mira('quan ja no n\'hi ha cap més, ho diu', codi == 2 and 'No hi ha cap versió' in text and web('dades.json') == 'dia 1', text)

g = commit('Arreglat', 0, **{'index.html': 'v2'})
codi, text = executa('repren'); mira('torna a la normalitat: tanca l\'avís i llança la publicació', codi == 0 and estat()['issues'][0]['state'] == 'closed' and estat()['llancades'] == 1, text)
r = mou(g); mira('i publica.yml hi pot posar la versió arreglada', r.returncode == 0 and git('rev-parse', 'publicat', on=REMOT) == g, r.stdout + r.stderr)
publica(g, 0)
codi, text = executa('torna', QUE='ahir'); mira('ahir: el que es veia fa 24 hores', codi == 0 and web('dades.json') == 'dia 2' and web('index.html') == 'v1', text)

# Un canvi de fa dies no és el sospitós: es desfà l'última publicació
executa('repren')
git('push', '-q', '-f', 'origin', f'{b}:refs/heads/publicat')
codi, text = executa('torna'); mira('si l\'últim canvi del web és de fa dies, torna a la publicació anterior', codi == 0 and web('dades.json') == 'dia 1' and 'la publicació anterior' in text, text)

# publica.yml mai no trepitja una branca «publicat» que hagi canviat pel seu compte
executa('repren')
git('checkout', '-q', '--detach', a); git('commit', '-q', '--allow-empty', '-m', 'Estrany', GIT_AUTHOR_NAME='x', GIT_AUTHOR_EMAIL='x@x', GIT_COMMITTER_NAME='x', GIT_COMMITTER_EMAIL='x@x')
git('push', '-q', '-f', 'origin', 'HEAD:refs/heads/publicat'); estrany = git('rev-parse', 'HEAD')
r = mou(g); mira('publica.yml no força mai una branca que no s\'hagi tornat enrere', r.returncode != 0 and git('rev-parse', 'publicat', on=REMOT) == estrany, r.stderr)

print(f'{errors} errors')
sys.exit(1 if errors else 0)
