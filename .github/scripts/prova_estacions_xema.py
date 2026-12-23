"""Lectures estranyes de les estacions (XEMA i Andorra): les regles de revisio/estacions.py i l'anemòmetre glaçat i les ratxes del mapa (xema-mapa.js). Sense xarxa.

python3 .github/scripts/prova_estacions_xema.py     (cal node)
"""
import json
import subprocess
import sys
from pathlib import Path

ARREL = Path(__file__).resolve().parents[2]
sys.dont_write_bytecode = True
sys.path.insert(0, str(ARREL / 'revisio'))
import estacions as E  # noqa: E402

ARA, MITJA = 1_800_000_000, 1800
N = 5 * 48                                             # cinc dies, cada mitja hora


def serie(valor):
    """Lectures fins a ARA; valor(i) rep les mitges hores que falten per arribar-hi, i None és una lectura que no arriba."""
    return [(ARA - i * MITJA, float(valor(i))) for i in range(N, -1, -1) if valor(i) is not None]


def regles(ara=ARA, **canvis):
    sa = {'gruix': lambda i: 40, 'temp': lambda i: -5 + (i % 7) / 10, 'vent': lambda i: 3 + i % 4, 'ratxa': lambda i: 8}
    s = {k: serie(canvis.get(k, f)) for k, f in sa.items()}
    return sorted(E.mira({'38': s['gruix'], '32': s['temp'], '30': s['vent'], '50': s['ratxa']}, ara))


CASOS = [
    ('una estació sana', [], {}),
    ('Espot: 0 cm sempre, perquè el vent escombra la neu', [], {'gruix': lambda i: 0}),
    ('una nevada forta, 60 cm en un dia', [], {'gruix': lambda i: 20 + max(0, 48 - i) * 1.25}),
    ('la neu que es fon', [], {'gruix': lambda i: 20 + i * 0.1, 'temp': lambda i: 8 + i % 3}),
    ('una nit amb l\'anemòmetre glaçat', [], {'vent': lambda i: 0 if i < 30 else 4}),
    ('dos dies i mig amb l\'anemòmetre glaçat', ['vent'], {'vent': lambda i: 0 if i < 120 else 4}),
    ('el sensor de gruix calla', ['mut'], {'gruix': lambda i: 40 if i > 130 else None}),
    ('la temperatura encallada', ['fixa'], {'temp': lambda i: -6.4 if i < 26 else -5 + i % 3}),
    ('de 32 a 1 cm de cop', ['salt'], {'gruix': lambda i: 1 if i < 20 else 32}),
    ('tres pics solts', ['pics'], {'gruix': lambda i: 120 if i in (10, 20, 30) else 40}),
    ('puja amb calor', ['calor'], {'gruix': lambda i: 5 + max(0, 48 - i) * 0.3, 'temp': lambda i: 6 + i % 5}),
    ('un gruix de 9 metres', ['valor'], {'gruix': lambda i: 999 if i == 5 else 40}),
]
for nom, esperat, canvis in CASOS:
    assert regles(**canvis) == esperat, (nom, regles(**canvis))
# El mateix episodi, l'endemà, ja no és nou; el dia abans encara no hi era
assert regles(ARA - 24 * 3600, vent=lambda i: 0 if i < 120 else 4) == [] and regles(ARA - 24 * 3600, vent=lambda i: 0 if i < 160 else 4) == ['vent']

# Sensor de gruix encallat: només si a tres veïnes o més el gruix canvia
nevada, quieta = serie(lambda i: 40 + max(0, 60 - i) * 0.4), serie(lambda i: 40)
encallada = {'38': serie(lambda i: 77 if i < 110 else 60 + i % 3)}
te = lambda altres, s=encallada: 'encallat' in E.mira(s, ARA, altres)   # noqa: E731
assert te([nevada] * 3) and te([nevada, nevada, quieta])
assert not te([quieta] * 3) and not te([nevada] * 2) and not te([nevada, quieta, quieta])
assert not te([nevada] * 3, {'38': serie(lambda i: 0 if i < 110 else 5)}), 'un 0 cm és terra escombrada'
assert not te([nevada] * 3, {'38': serie(lambda i: 77 if i < 80 else 60)}), 'encara no fa 48 hores'
assert E.veines({'a': ('', 2200, 42.5, 1), 'b': ('', 2300, 42.6, 1.1), 'c': ('', 1500, 42.5, 1), 'd': ('', 2200, 42.5, 2)}) == {'a': ['b'], 'b': ['a'], 'c': [], 'd': []}


# Andorra: una lectura cada hora
def andorra(soroll=False, **canvis):
    sa = {'gruix': lambda i: 40, 'temp': lambda i: -5 + (i % 7) / 10, 'vent': lambda i: 3 + i % 4, 'ratxa': lambda i: 8}
    s = {k: [(ARA - i * 3600, float(canvis.get(k, f)(i))) for i in range(120, -1, -1)] for k, f in sa.items()}
    return sorted(E.mira({'38': s['gruix'], '32': s['temp'], '30': s['vent'], '50': s['ratxa']}, ARA, (), 3600, soroll))


SALT = {'gruix': lambda i: 6 if i > 10 else 53}
assert andorra() == [] and andorra(**SALT) == ['salt'] and andorra(True, **SALT) == []
assert andorra(vent=lambda i: 0) == [], 'vent fluix: la mitjana és zero però la ratxa no'
assert andorra(vent=lambda i: 0, ratxa=lambda i: 0) == ['vent']
assert all(any(e[0] == n for e in E.estacions_andorra.ESTACIONS.values()) for n in E.SOROLL)

# Al mapa, cada altura de vent amb la seva ratxa
mapa = (ARREL / 'xema-mapa.js').read_text(encoding='utf-8')
assert "VENTS = [['30', '31', '50'], ['48', '49', '53'], ['46', '47', '56']]" in mapa

js = ("const fs=require('fs'),vm=require('vm'),w={};vm.runInNewContext(fs.readFileSync(process.argv[1],'utf8'),{window:w,console});"
      "console.log(JSON.stringify(JSON.parse(process.argv[2]).map(v=>w.XemaMapa.glacat(v))))")
VENTS = [([0, 0, 0, 0, 3], True), ([0, 0, 0, 3, 0], False), ([0.1, 0, 0, 0, 0, 0], False), ([0, 0, 0], False), ([], False), ([5, 4], False)]
surt = json.loads(subprocess.run(['node', '-e', js, str(ARREL / 'xema-mapa.js'), json.dumps([v for v, _ in VENTS])], check=True, capture_output=True, text=True).stdout)
assert surt == [x for _, x in VENTS], surt

# Pastuïra i el Puigmal no s'amaguen mai (SEMPRE): si una altra els tapa, s'aparten al lloc lliure més proper; si hi caben, no es mouen
assert "SEMPRE = ['pastuira', '66067402']" in mapa
js = js.replace('w.XemaMapa.glacat(v)', 'w.XemaMapa.aparta(v[0],v[1])')
P = {'x': 100, 'y': 100}
LLOCS = [[P, [{'x': 111, 'y': 95}]], [P, [P]], [P, [{'x': 111, 'y': 95}, {'x': 78, 'y': 100}]], [P, [{'x': 96, 'y': 100}, {'x': 79, 'y': 105}, {'x': 127, 'y': 110}]], [P, [{'x': 126.5, 'y': 100}]], [P, []]]
surt = json.loads(subprocess.run(['node', '-e', js, str(ARREL / 'xema-mapa.js'), json.dumps(LLOCS)], check=True, capture_output=True, text=True).stdout)
for (p, veins), r in zip(LLOCS, surt):
    assert all(((r['x'] - q['x']) ** 2 + (r['y'] - q['y']) ** 2) ** .5 >= 26 - 1e-6 for q in veins), (veins, r)
    assert ((r['x'] - p['x']) ** 2 + (r['y'] - p['y']) ** 2) ** .5 <= 45, r
assert surt[4:] == [P, P], surt
print('Lectures estranyes de les estacions: %d casos, sensors encallats, Andorra, i l\'anemòmetre glaçat del mapa, bé.' % len(CASOS))
