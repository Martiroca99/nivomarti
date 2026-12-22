"""Els vessants drets de cada ruta (scripts/llocs_pagines.py orient_dret) no poden dependre de l'atzar: amb dos vessants empatats
la pàgina canviava sola d'un dia a l'altre. Ús: python3 .github/scripts/prova_vessants.py
"""
import os
import subprocess
import sys

ARREL = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CODI = r'''
import sys
sys.path.insert(0, 'scripts')
from llocs import llegeix
from llocs_pagines import orient_dret
def ruta(**n):
    return {'mostres': [[0, 0, 0, 0, 35, o] for o, k in n.items() for _ in range(k)]}
assert orient_dret(ruta(NE=31, E=9, SE=9, N=8), 'ca').endswith('NE, E i SE'), 'els vessants empatats hi han de sortir tots'
assert orient_dret(ruta(N=20, S=5), 'ca').endswith('vessants N'), 'sense empat, prou amb els que cobreixen el 60 %'
assert orient_dret(ruta(N=10, E=9, S=8, O=7), 'ca').endswith('N, E i S'), 'sense empat, com a molt tres'
r = llegeix('dades', 'rutes', 'rutes.json')
r = r.get('rutes', r)
for k, v in (r.items() if isinstance(r, dict) else [(x['id'], x) for x in r]):
    print(k, orient_dret(v, 'ca'))
'''


def main():
    # Python ordena els conjunts segons aquesta llavor: el text ha de ser el mateix amb totes
    textos = set()
    for llavor in range(1, 7):
        r = subprocess.run([sys.executable, '-c', CODI], cwd=ARREL, env=dict(os.environ, PYTHONHASHSEED=str(llavor)), capture_output=True, text=True)
        if r.returncode:
            sys.exit(r.stderr)
        textos.add(r.stdout)
    if len(textos) != 1:
        sys.exit("Els vessants d'alguna ruta canvien d'una execució a l'altra")
    print('Vessants drets de les rutes: el mateix text en 6 execucions (%d rutes)' % len(textos.pop().splitlines()))


if __name__ == '__main__':
    main()
