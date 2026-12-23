"""Tot workflow que escriu a main ha de ser a la llista de publica.yml: els commits dels robots no disparen cap «push»
a GitHub Actions, i si el robot no hi és, el que desa no es publicaria fins a la comprovació de cada hora."""
import re
import sys
from pathlib import Path

DIR = Path(__file__).resolve().parents[1] / 'workflows'
ALTRES = {'publica.yml', 'instagram.yml', 'estacions-andorra.yml', 'estacions-veines.yml', 'meteo-diari.yml'}     # escriuen en una altra branca (publicat, instagram-diari, andorra-ara, veines-ara, meteo-diari)
llista = set(re.findall(r'^      - "(.+)"$', (DIR / 'publica.yml').read_text(encoding='utf-8'), re.M))
falten, noms = [], set()
for f in sorted(DIR.glob('*.yml')):
    text = f.read_text(encoding='utf-8')
    nom = re.search(r'^name: (.+)$', text, re.M).group(1).strip()
    noms.add(nom)
    if re.search(r'\bgit push\b', text) and f.name not in ALTRES and nom not in llista:
        falten.append(f'{f.name} («{nom}») escriu al repositori i no és a la llista de publica.yml')
falten += [f'publica.yml espera «{n}», que no existeix' for n in sorted(llista - noms)]
for x in falten:
    print('::error::' + x)
print(f'{len(llista)} robots a la llista, {len(falten)} problemes')
sys.exit(1 if falten else 0)
