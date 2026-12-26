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

# Fora de les zones el mapa de neu és buit: una mostra de fora només pot tenir dada si ve de la capa a part del mateix dia
# (scripts/neu_rutes.py). Una capa d'un altre dia no es fa servir. I cap ruta no torna als errors de traçat ja corregits: passar per
# on no toca (Riufred, Trampa…) o travessar l'embassament de Cavallers. Vegeu docs/rutes-contrast.md
AMBIT = r'''
import sys
sys.path.insert(0, 'scripts')
from llocs import Vista, Zones, km, llegeix, neu_de_fora, porteig
# El porteig: distància i pujada fins a la neu continuada, i els trams sense neu de més amunt. El que tapen els núvols no és «sense neu»
MS = [[25 * i, 0, 0, 2000 + 10 * i] for i in range(41)]
CL = ['sense'] * 8 + ['nuvol'] * 8 + ['neu'] * 16 + ['sense'] * 9
assert porteig(MS, CL, 16) == {'m': 400, 'puja': 150, 'dalt': 225, 'tapat': 200}, porteig(MS, CL, 16)
assert porteig(MS, CL, None) is None and porteig(MS, CL, 0)['m'] == 0
z, avui = Zones(), llegeix('dades', 'llocs.json')['rutes']
vista = Vista(llegeix('dades', 'actual.json'))
RUTES = {r['id']: r for r in llegeix('dades', 'rutes', 'rutes.json')['rutes']}
capes = neu_de_fora(lambda i: vista.dia(*{m[6] for m in RUTES[i]['mostres'] if m[6]}))
assert not neu_de_fora(lambda i: '1999-01-01'), 'es faria servir la neu de fora de les zones d\'un altre dia'
PASSOS = {'pica-estats-vallferrera': (42.6708, 1.40223), 'bassiero-amitges': (42.60837, 0.99211), 'gran-tuc-colomers': (42.59304, 0.9506),
          'comaloforno-cavallers': (42.5900, 0.8590), 'molieres-hospital': (42.63165, 0.69988), 'puigmal-fontalba': (42.36678, 2.15212),
          'mauberme-bagergue': (42.78496, 0.91827), 'montardo-restanca': (42.62621, 0.87546),
          'pic-dona-vallter': (42.4329, 2.2736), 'cap-verd-gosol': (42.2297, 1.6260), 'montsent-sallente': (42.4954, 1.0228),
          'campirme-gavas': (42.6572, 1.1788), 'coma-forn-pleta-prat': (42.66922, 1.19617), 'colilla-aransa': (42.4566, 1.5988),
          'moro-sant-marti': (42.4806, 0.8986), 'ratera-amitges': (42.6037, 0.9586), 'rosari-orri': (42.6989, 1.0087),
          'carabassa-campllong': (42.4489, 1.7493)}
for r in llegeix('dades', 'rutes', 'rutes.json')['rutes']:
    dolentes = [m[0] for m, k in zip(r['mostres'], avui[r['id']]['estat']) if k != 'f' and not z.de(m[1], m[2])['dins'] and r['id'] not in capes]
    assert not dolentes, '%s: mostres de fora de les zones amb dada de neu, als metres %s' % (r['id'], dolentes[:5])
    if r['id'] in PASSOS:
        a = min(km(m[1], m[2], *PASSOS[r['id']]) for m in r['mostres'])
        assert a < 0.06, 'la ruta %s no passa per on toca (%d m)' % (r['id'], a * 1000)
# Arran del límit de França: un píxel buit perquè el mapa s'hi acaba no és «sense neu». Lluny del límit, sí que ho és
import numpy as np
from llocs import toca_limit
from llocs_historia import mostres_retallades
assert list(mostres_retallades([np.array([0, 0, 0, 1]), np.array([1, 0, 0, 2])], [1, 1, 0, 1])) == [False, True, False, False]
assert toca_limit(42.4329, 2.2736, z, 5000) and not toca_limit(42.40, 1.10, z, 30)
H = llegeix('dades', 'llocs_historia.json')['rutes']
a, b = (H[k]['calendari']['mediana'] for k in ('pic-dona-vallter', 'bastiments-vallter'))
assert abs(a - b) <= 6, 'Pic de la Dona i Bastiments són veïns i tenen històries de neu massa diferents (%s i %s setmanes)' % (a, b)
print('Rutes: cap dada de neu inventada fora de les zones, i %d passos obligats al seu lloc' % len(PASSOS))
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
