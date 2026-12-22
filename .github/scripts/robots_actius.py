"""Surt amb 0 si main encara es mou: ja té un commit posterior al que es prova o hi ha en marxa un robot que hi escriu.

python3 .github/scripts/robots_actius.py SHA     (cal GH_TOKEN i GITHUB_REPOSITORY)
"""
import json
import os
import re
import subprocess
import sys
from pathlib import Path

REPO = os.environ['GITHUB_REPOSITORY']
llista = set(re.findall(r'^      - "(.+)"$', (Path(__file__).resolve().parents[1] / 'workflows' / 'publica.yml').read_text(encoding='utf-8'), re.M))


def api(cami):
    return json.loads(subprocess.run(['gh', 'api', f'repos/{REPO}/{cami}'], capture_output=True, text=True, check=True).stdout)


if api('git/ref/heads/main')['object']['sha'] != sys.argv[1]:
    print('main ja té un commit més nou')
    sys.exit(0)
actius = {r['name'] for estat in ('in_progress', 'queued') for r in api(f'actions/runs?branch=main&status={estat}&per_page=100')['workflow_runs']} & llista
print('Robots en marxa: ' + (', '.join(sorted(actius)) or 'cap'))
sys.exit(0 if actius else 1)
