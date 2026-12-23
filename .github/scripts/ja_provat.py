"""Una proposta que només s'ha posat al dia amb main no cal tornar-la a passar per les proves informatives (Android i captures).

python3 .github/scripts/ja_provat.py COMMIT "$GITHUB_WORKFLOW_REF"     (cal GH_TOKEN i GITHUB_REPOSITORY)

Escriu si=si a GITHUB_OUTPUT si el commit és una fusió de main feta per scripts/fusiona.py sense tocar res a mà i el commit de la branca d'abans ja va passar aquest mateix
workflow. Si no es pot saber, no escriu res i la prova es fa. No s'ha de fer servir en cap prova que aturi la publicació.
"""
import json
import os
import re
import subprocess
import sys

REPO = os.environ.get('GITHUB_REPOSITORY', '')


def api(cami):
    return json.loads(subprocess.run(['gh', 'api', f'repos/{REPO}/{cami}'], capture_output=True, text=True, check=True).stdout)


def ja_provat(cap, fitxer, api=api):
    commit = api(f'commits/{cap}')
    pares = [p['sha'] for p in commit['parents']]
    if len(pares) != 2 or commit['commit']['message'].strip() != 'Al dia amb main':
        return False
    if api(f'compare/main...{pares[1]}')['ahead_by'] != 0:      # el segon pare ha de ser un commit de main, no una altra branca
        return False
    runs = api(f'actions/workflows/{fitxer}/runs?head_sha={pares[0]}&event=pull_request&status=success&per_page=1')
    return runs['total_count'] > 0


if __name__ == '__main__':
    fitxer = re.search(r'([^/]+\.ya?ml)@', sys.argv[2]).group(1)
    try:
        si = ja_provat(sys.argv[1], fitxer)
    except (subprocess.CalledProcessError, KeyError, ValueError) as e:
        print(f"No s'ha pogut mirar ({e}): es prova")
        si = False
    if si:
        print("::notice::Només s'hi ha portat main i el canvi ja havia passat aquesta prova: no es repeteix")
        with open(os.environ['GITHUB_OUTPUT'], 'a') as f:
            f.write('si=si\n')
    else:
        print('Cal provar-ho')
