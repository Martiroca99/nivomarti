"""El rellotge (rellotge.yml) ha de repetir la targeta encallada un sol cop i demanar els tuits del dia només si no s'han programat.

Executa el pas de debò amb un «gh» i un «date» falsos. El 25-XII-2026 la targeta es va encallar i els tuits, que l'esperen, no van sortir.
Ús: python .github/scripts/prova_rellotge.py
"""
import os, re, stat, subprocess, sys, tempfile

import yaml

ARREL = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
PAS = yaml.safe_load(open(os.path.join(ARREL, '.github/workflows/rellotge.yml'), encoding='utf-8'))['jobs']['tic']['steps'][0]['run']

GH = '''#!/bin/bash
case "$*" in
  *"-X POST"*|"workflow run"*) echo "$*" >> "$CRIDES";;
  *xarxes.yml*) echo "$TARGETA";;
  *x.yml*) case "$*" in *"created=>=2026-12-25T04:00:00Z"*) echo "$TUITS";; *) echo "consulta inesperada" >&2; exit 1;; esac;;
  *andorra.yml*) echo "$ARA";;
  *) echo "$CREAT";;
esac
'''
DATE = '''#!/bin/bash
case "$*" in
  *-d*) exec /bin/date "$@";;
  *) exec /bin/date -d "$ARA" "$@";;
esac
'''
CASOS = [  # nom, hora UTC, última targeta (id estat final intent), tuits bons avui, repeteix la targeta?, demana els tuits?
    ('tot bé', '07:00', '9 completed success 1', '1', False, False),
    ('targeta encallada', '07:00', '9 completed cancelled 1', '0', True, True),
    ('targeta ja repetida', '07:20', '9 completed failure 2', '1', False, False),
    ('targeta en marxa', '07:00', '9 in_progress null 1', '1', False, False),
    ('de matinada encara no toca', '05:00', '9 completed success 1', '0', False, False),
    ('de nit ja no toca', '21:00', '9 completed success 1', '0', False, False),
    ('GitHub no respon', '07:00', '', '', False, False),
]
errors = 0
for nom, hora, targeta, tuits, rep, tui in CASOS:
    with tempfile.TemporaryDirectory() as d:
        for f, cos in (('gh', GH), ('date', DATE)):
            with open(os.path.join(d, f), 'w') as g:
                g.write(cos)
            os.chmod(os.path.join(d, f), stat.S_IRWXU)
        ara = f'2026-12-25T{hora}:00Z'
        crides = os.path.join(d, 'crides')
        r = subprocess.run(['bash', '-e', '-c', PAS], capture_output=True, text=True, env={
            **os.environ, 'PATH': d + ':' + os.environ['PATH'], 'CRIDES': crides, 'ARA': ara, 'CREAT': '2026-12-25T00:00:00Z', 'TARGETA': targeta,
            'TUITS': tuits, 'GH_REPO': 'a/b', 'GITHUB_RUN_ID': '1', 'TZ': 'UTC'})
        fet = open(crides).read() if os.path.exists(crides) else ''
        surt = (bool(re.search('runs/9/rerun-failed-jobs', fet)), 'workflow run x.yml' in fet)
        if r.returncode or surt != (rep, tui) or 'workflow run rellotge.yml' not in fet:
            errors += 1
            print(f'MALAMENT · {nom}: surt {surt}, havia de ser {(rep, tui)} (codi {r.returncode})\n{r.stderr[-400:]}')
        else:
            print(f'bé · {nom}')
sys.exit(1 if errors else 0)
