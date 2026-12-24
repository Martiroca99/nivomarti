"""L'avís de publicació aturada: una issue que s'obre quan una prova falla i es tanca sola quan es torna a publicar.

python3 .github/scripts/avis_publicacio.py obre|tanca        (dins de publica.yml)
python3 .github/scripts/avis_publicacio.py obre|tanca viu    (dins de prova-viu.yml: el web ja és publicat i hi falla alguna cosa)
"""
import json
import os
import subprocess
import sys

REPO, RUN = os.environ['GITHUB_REPOSITORY'], os.environ['GITHUB_RUN_ID']
VIU = sys.argv[2:] == ['viu']
TITOL = 'El web publicat té un error' if VIU else 'Publicació del web aturada'
ENLLAC = f'https://github.com/{REPO}/actions/runs/{RUN}'


def api(cami, **camps):
    dades = json.dumps(camps) if camps else None
    metode = camps and (['-X', 'PATCH'] if 'state' in camps else ['-X', 'POST']) or []
    r = subprocess.run(['gh', 'api', f'repos/{REPO}/{cami}', *metode, *(['--input', '-'] if camps else [])],
                       input=dades, capture_output=True, text=True, check=True)
    return json.loads(r.stdout)


obertes = [i for i in api('issues?state=open&creator=github-actions%5Bbot%5D&per_page=100') if i['title'] == TITOL]
if sys.argv[1] == 'tanca':
    for i in obertes:
        api(f'issues/{i["number"]}/comments', body=('El web en viu torna a anar bé' if VIU else 'Les proves tornen a passar i el web s\'ha publicat') + f': {ENLLAC}')
        api(f'issues/{i["number"]}', state='closed')
        print(f'Tancada la issue {i["number"]}')
elif VIU:
    if obertes:
        print(f'Ja hi ha l\'avís obert: issue {obertes[0]["number"]}')
    else:
        api('issues', title=TITOL, assignees=[REPO.split('/')[0]],
            body='La prova que obre laneuenxifres.cat després de cada publicació hi ha trobat un error dos cops seguits. El web és en línia.\n\n'
                 f'Què falla: {ENLLAC}\nSi és greu, es pot tornar a la versió anterior: docs/publicacio.md\n\nAquest avís es tanca sol quan la prova torna a anar bé.')
elif api('pages')['source']['branch'] != 'publicat':
    print('El web encara surt de main (GitHub › Settings › Pages): una prova que falla no atura res i no cal avisar')
elif os.environ.get('SHA') and api('git/ref/heads/main')['object']['sha'] != os.environ['SHA']:
    print('main ja té un commit més nou: ja avisarà la prova següent, si també falla')
elif obertes:
    print(f'Ja hi ha l\'avís obert: issue {obertes[0]["number"]}')
else:
    fallades = [j['name'] for j in api(f'actions/runs/{RUN}/jobs?per_page=100')['jobs'] if j['conclusion'] == 'failure']
    api('issues', title=TITOL, assignees=[REPO.split('/')[0]],
        body='Una prova ha fallat i els últims canvis no s\'han publicat. El web continua ensenyant l\'última versió que les va passar.\n\n'
             f'Ha fallat: {", ".join(fallades) or "la publicació"}\nDetall: {ENLLAC}\n\nAquest avís es tanca sol quan es torna a publicar.')
