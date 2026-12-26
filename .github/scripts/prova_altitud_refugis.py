"""L'altitud dels refugis és la mateixa a la llista d'A la muntanya (LLOCS, muntanya.js), a dades/refugis.json i a la seva fitxa.

El 26-12-2026 set refugis tenien l'altitud d'OpenStreetMap, equivocada de 18 a 54 m: corregides a scripts/refugis_osm.py
(ALT_CORREGIDA), aquesta prova vigila que la propera baixada d'OSM o un canvi a mà no les torni a espatllar."""
import json
import re
import sys
from pathlib import Path

ARREL = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ARREL / 'scripts'))
from refugis_osm import ALT_CORREGIDA as PER_OSM, NOM_CORREGIT  # noqa: E402

ALT_CORREGIDA = {NOM_CORREGIT.get(k, k): v for k, v in PER_OSM.items()}      # refugis.json ja porta el nom corregit

osm = {(r[1], r[2]): r for r in json.loads((ARREL / 'dades/refugis.json').read_text(encoding='utf-8'))['refugis']}
js = (ARREL / 'muntanya.js').read_text(encoding='utf-8')
llocs = re.findall(r"\['ref-([\w-]+)', .*?, 'refugi', ([\d.]+), ([\d.]+), (\d+),", js)
mal, iguals, fetes = [], 0, set()
# Els noms corregits (Bassa d'Oles, Cortals de l'Ingla...) són els mateixos a la llista i a refugis.json, i el d'OSM no hi torna
for vell, bo in NOM_CORREGIT.items():
    if not any(r[0] == bo for r in osm.values()) or bo not in js.replace("\\'", "'") or any(r[0] == vell for r in osm.values()):
        mal.append('%s: ha de dir «%s» a muntanya.js i a refugis.json' % (vell, bo))
for idl, lat, lon, alt in llocs:
    r = osm.get((float(lat), float(lon)))
    if r and r[0] in ALT_CORREGIDA:
        fetes.add(r[0])
        iguals += 1
        if not int(alt) == r[3] == ALT_CORREGIDA[r[0]][1]:
            mal.append('%s: %s m a muntanya.js, %s a refugis.json i %s a refugis_osm.py' % (r[0], alt, r[3], ALT_CORREGIDA[r[0]][1]))
        fitxa = ARREL / 'refugis' / (idl + '.html')
        m = re.search(r'"alt": (\d+)', fitxa.read_text(encoding='utf-8')) if fitxa.exists() else None
        if not m or m.group(1) != alt:
            mal.append('refugis/%s.html: diu %s m i la llista, %s' % (idl, m and m.group(1), alt))
if fetes != set(ALT_CORREGIDA):
    mal.append('no es troben a les dues llistes: %s' % ', '.join(sorted(set(ALT_CORREGIDA) - fetes)))
for x in mal:
    print('::error::' + x)
print('%d refugis amb l\'altitud corregida, %d problemes' % (iguals, len(mal)))
sys.exit(1 if mal else 0)
