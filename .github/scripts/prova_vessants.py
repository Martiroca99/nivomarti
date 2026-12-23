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

# Fora de les zones no hi ha mapa de neu: cap mostra de fora no pot sortir «sense neu» (vessant francès de la Pica d'Estats)
AMBIT = r'''
import sys
sys.path.insert(0, 'scripts')
from llocs import Zones, km, llegeix
z, avui = Zones(), llegeix('dades', 'llocs.json')['rutes']
for r in llegeix('dades', 'rutes', 'rutes.json')['rutes']:
    dolentes = [m[0] for m, k in zip(r['mostres'], avui[r['id']]['estat']) if k != 'f' and not z.de(m[1], m[2])['dins']]
    assert not dolentes, '%s: mostres de fora de les zones amb dada de neu, als metres %s' % (r['id'], dolentes[:5])
    if r['id'] == 'pica-estats-vallferrera':
        a = min(km(m[1], m[2], 42.6708, 1.40223) for m in r['mostres'])
        assert a < 0.05, "la ruta de la Pica d'Estats no passa pel coll de Riufred (%d m)" % (a * 1000)
print("Rutes: cap dada de neu fora de les zones, i la Pica d'Estats pel coll de Riufred")
'''


def main():
    subprocess.run([sys.executable, '-c', AMBIT], cwd=ARREL, check=True)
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
