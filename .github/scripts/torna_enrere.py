"""Tornar el web a una versió anterior, i tornar a la normalitat (workflow torna-enrere.yml, docs/publicacio.md).

python3 .github/scripts/torna_enrere.py torna       posa a «publicat» una versió que ja s'havia publicat (vegeu QUE)
python3 .github/scripts/torna_enrere.py repren      treu la pausa: publica.yml torna a publicar main
python3 .github/scripts/torna_enrere.py en-pausa    surt amb 0 si el web està en pausa i amb 3 si no (ho mira publica.yml abans de publicar)

QUE    «automatic»: abans de l'últim canvi fet per una persona, si és de fa menys de dos dies; si no, la publicació anterior
       «anterior»: la publicació d'abans, sigui un canvi del web o només dades
       «ahir»: la versió que es veia fa 24 hores
PROVA  «true»: diu què faria i no toca res

Mentre hi ha oberta la issue «Web tornat enrere» no es publica res de nou: si no, l'actualització següent hi tornaria a
posar la versió dolenta. En tancar-la es reprèn. La versió antiga es posa com un commit nou damunt de «publicat», que
conserva .github d'ara: així no es perd l'historial i el permís del workflow és suficient (no pot canviar workflows).
"""
import datetime as dt
import json
import os
import subprocess
import sys
import time

REPO = os.environ.get('GITHUB_REPOSITORY', 'martiroca99/nivomarti')
TITOL = 'Web tornat enrere'
MARCA = 'Torna-a: '
ROBOT = 'github-actions[bot]@users.noreply.github.com'
DOS_DIES = dt.timedelta(days=2)


def git(*args, entra=None):
    r = subprocess.run(['git', *args], capture_output=True, text=True, input=entra)
    if r.returncode:
        raise RuntimeError(f'git {" ".join(args)[:120]}: {r.stderr.strip()[:300]}')
    return r.stdout.strip()


def api(cami, metode='GET', **camps):
    r = subprocess.run(['gh', 'api', '-X', metode, f'repos/{REPO}/{cami}', *(['--input', '-'] if camps else [])],
                       input=json.dumps(camps) if camps else None, capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError(f'{metode} {cami.split("?")[0]}: {r.stderr.strip()[:300]}')
    return json.loads(r.stdout) if r.stdout.strip() else None


def pauses():
    """Les issues que mantenen el web en pausa. Només compten les del robot: el repositori és públic i qualsevol en pot obrir."""
    obertes = api('issues?state=open&creator=github-actions%5Bbot%5D&per_page=100')
    if not isinstance(obertes, list):
        raise RuntimeError('GitHub no ha donat la llista d\'avisos: no se sap si el web està en pausa.')
    return [i for i in obertes if i['title'] == TITOL]


def es_avantpassat(a, b):
    return subprocess.run(['git', 'merge-base', '--is-ancestor', a, b], capture_output=True).returncode == 0


def quan(sha):
    return dt.datetime.fromisoformat(git('show', '-s', '--format=%cI', sha))


def versio(cap):
    """El commit de main que es veu al web: «publicat» mateix o, si ja s'havia tornat enrere, el que s'hi va posar."""
    for linia in git('show', '-s', '--format=%B', cap).splitlines():
        if linia.startswith(MARCA):
            return linia[len(MARCA):].strip()
    return cap


def publicades(ara):
    """[(sha, hora)] de les versions que s'han publicat abans d'`ara`, de la més nova a la més antiga."""
    vistes = {}
    for a in api('activity?ref=publicat&per_page=100'):
        sha = a['after']
        if sha != ara and set(sha) != {'0'} and sha not in vistes and es_avantpassat(sha, ara):
            vistes[sha] = dt.datetime.fromisoformat(a['timestamp'].replace('Z', '+00:00'))
    return sorted(vistes.items(), key=lambda v: int(git('rev-list', '--count', f'{v[0]}..{ara}')))


def ultim_canvi(ara):
    """L'últim commit que no és d'un robot (els robots només hi desen dades)."""
    for linia in git('log', '--first-parent', '-500', '--format=%H %ae', ara).splitlines():
        sha, correu = linia.split(' ', 1)
        if not correu.endswith(ROBOT):
            return sha
    return None


def tria(que, ara, hora):
    """(sha, motiu) de la versió on s'ha de tornar."""
    abans = publicades(ara)
    if que == 'automatic':
        canvi = ultim_canvi(ara)
        if canvi and hora - quan(canvi) < DOS_DIES:
            motiu = f'la d\'abans de l\'últim canvi del web («{git("show", "-s", "--format=%s", canvi)}»)'
            for sha, _ in abans:
                if not es_avantpassat(canvi, sha):
                    return sha, motiu
            return git('rev-parse', canvi + '^1'), motiu
        que = 'anterior'
    if que == 'ahir':
        for sha, publicada in abans:
            if hora - publicada >= dt.timedelta(days=1):
                return sha, 'la que es veia fa 24 hores'
        raise RuntimeError('No hi ha cap versió publicada de fa més de 24 hores. Tria una altra opció.')
    if not abans:
        raise RuntimeError('No hi ha cap versió publicada anterior.')
    return abans[0][0], 'la publicació anterior'


def escriu(text):
    print(text)
    if os.environ.get('GITHUB_STEP_SUMMARY'):
        with open(os.environ['GITHUB_STEP_SUMMARY'], 'a', encoding='utf-8') as fh:
            fh.write(text + '\n')


def commit_enrere(cap, sha, motiu):
    """Un commit damunt de `cap` amb els fitxers de `sha`, tret de .github. Només llegeix arbres: no cal baixar cap fitxer."""
    arbre = [l for l in git('ls-tree', sha).splitlines() if not l.endswith('\t.github')]
    arbre += [l for l in git('ls-tree', cap).splitlines() if l.endswith('\t.github')]
    nou = git('mktree', '--missing', entra='\n'.join(arbre) + '\n')
    return git('-c', 'user.name=github-actions[bot]', '-c', 'user.email=41898282+' + ROBOT,
               'commit-tree', nou, '-p', cap, '-m', f'Torna enrere: {motiu}\n\n{MARCA}{sha}')


def torna():
    prova = os.environ.get('PROVA') == 'true'
    if api('pages')['source']['branch'] != 'publicat':
        text = ('El web encara surt de «main» (GitHub › Settings › Pages): tornar «publicat» enrere no canviaria el que es veu.')
        if not prova:
            raise RuntimeError(text)
        escriu(f'> {text}\n')
    cap = git('rev-parse', 'origin/publicat')
    ara = versio(cap)
    sha, motiu = tria(os.environ.get('QUE') or 'automatic', ara, dt.datetime.now(dt.timezone.utc))
    data = f'{quan(sha):%d/%m/%Y %H:%M} UTC'
    canvis = git('log', '--first-parent', '--format=- %s', f'{sha}..{ara}')
    text = f'**Versió triada:** {motiu}, del {data} (`{sha[:7]}`).\n\nDeixen de veure\'s:\n{canvis}\n'
    if prova:
        escriu('### Prova: no s\'ha tocat res\n\n' + text)
        return
    # Primer la pausa i després la versió: si no, una publicació a mig fer hi podria tornar a posar la dolenta
    if not pauses():
        api('issues', 'POST', title=TITOL, assignees=[REPO.split('/')[0]],
            body=f'{text}\nMentre aquest avís estigui obert **no es publica res de nou, tampoc la neu de cada dia**. '
                 'Quan l\'error estigui arreglat, **tanca aquest avís** i el web es torna a posar al dia sol, després de passar les proves.')
    nou = commit_enrere(cap, sha, motiu)
    for intent in range(3):
        try:
            git('push', f'--force-with-lease=refs/heads/publicat:{cap}', 'origin', f'{nou}:refs/heads/publicat')
        except RuntimeError as e:
            print(e)
        # Una publicació que ja era a l'últim pas podria haver entrat just ara: es torna a mirar
        time.sleep(float(os.environ.get('ESPERA', 20)))
        git('fetch', '-q', 'origin', '+refs/heads/publicat:refs/remotes/origin/publicat')
        cap = git('rev-parse', 'origin/publicat')
        if cap == nou:
            escriu('### Fet: el web torna a la versió anterior en un parell de minuts\n\n' + text +
                   '\nPer tornar a la normalitat, tanca la issue «' + TITOL + '».')
            return
        nou = commit_enrere(cap, sha, motiu)
    raise RuntimeError('No s\'ha pogut canviar la versió: torna-ho a provar.')


def repren():
    obertes = pauses()
    if os.environ.get('PROVA') == 'true':
        escriu(f'Prova: es tancarien {len(obertes)} avisos i es llançaria la publicació.')
        return
    for i in obertes:
        api(f'issues/{i["number"]}', 'PATCH', state='closed')
    api('actions/workflows/publica.yml/dispatches', 'POST', ref='main')
    escriu('Pausa acabada: el web es posarà al dia quan passi les proves (uns 6 minuts).')


if __name__ == '__main__':
    ordre = sys.argv[1]
    try:
        if ordre == 'en-pausa':
            obertes = pauses()
            if obertes:
                print(f'::notice::El web està en pausa (issue {obertes[0]["number"]}, «{TITOL}»): no es publica res fins que es tanqui')
            sys.exit(0 if obertes else 3)   # no pas 1: és el codi de Python quan peta, i publica.yml es pensaria que no hi ha pausa
        {'torna': torna, 'repren': repren}[ordre]()
    except RuntimeError as e:
        escriu(f'::error::{e}' if not os.environ.get('GITHUB_STEP_SUMMARY') else f'**No s\'ha fet:** {e}')
        sys.exit(2)
