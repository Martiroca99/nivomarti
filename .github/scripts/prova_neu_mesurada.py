"""Avisos «Ha nevat» del racó: la regla (scripts/neu_mesurada.py) i els missatges (scripts/avisos.py). Sense xarxa i sense enviar res.

Una nevada de debò ha d'avisar un sol cop; un pic, un salt, un sensor que balla o un sensor sol, mai.

python3 .github/scripts/prova_neu_mesurada.py
"""
import json
import sys
from pathlib import Path

ARREL = Path(__file__).resolve().parents[2]
sys.dont_write_bytecode = True
sys.path.insert(0, str(ARREL / 'scripts'))
import avisos as A  # noqa: E402
import neu_mesurada as N  # noqa: E402

ARA, MITJA = N.segons('2027-01-15T11:17:00'), 1800
errors = []


def mira(nom, bo, detall=''):
    print(('ok    ' if bo else 'ERROR ') + nom + ('' if bo else ': %r' % (detall,)))
    if not bo:
        errors.append(nom)


def estacio(gruix, temp=lambda h: -4, ara=ARA):
    """30 hores de lectures cada mitja hora, l'última fa 47 minuts. gruix(h) i temp(h) reben les hores que falten per arribar
    a ara; None és una lectura que no arriba."""
    ts = [ara - 47 * 60 - i * MITJA for i in range(60, -1, -1)]
    return {k: [(t, float(f((ara - t) / 3600))) for t in ts if f((ara - t) / 3600) is not None] for k, f in (('g', gruix), ('t', temp))}


def puja(cm, base=40, hores=12):
    """Neu que cau a poc a poc de fa `hores` fins a fa cinc hores."""
    return lambda h: base + cm * min(1, max(0, (hores - h) / (hores - 5)))


def quieta(h):
    return 60


def avisa(sensors, estat=None, ara=ARA, altres=quieta):
    """Zones avisades, {zona: avís}, amb els sensors donats i la resta d'estacions en calma."""
    S = {c: sensors[c] if c in sensors else estacio(altres, ara=ara) for c in N.ESTACIONS}
    N.baixa = lambda _: S
    return {a['zona']: a for a in A.ha_nevat({'neu_mesurada': {}} if estat is None else estat, ara)}


VEINA = estacio(puja(6))            # la veïna també ho nota, però no prou per fer saltar un avís ella sola

# --- Neu de debò
mira('nevada de 20 cm a Núria, amb Ulldeter a 6', list(avisa({'DG': estacio(puja(20)), 'ZC': VEINA})) == [6])
mira('Bonaigua fa saltar l\'Aran i la Pallaresa, i Espot la confirma', sorted(avisa({'Z1': estacio(puja(15)), 'Z7': VEINA})) == [1, 3])
mira('una nevada molt forta, 60 cm en 7 hores', 6 in avisa({'DG': estacio(puja(60)), 'ZC': estacio(puja(30))}))
mira('amb un pic enmig, la nevada es veu igual', 6 in avisa({'DG': estacio(lambda h: 150 if 8 < h < 8.6 else puja(20)(h)), 'ZC': VEINA}))
mira('tres estacions: també tot el Pirineu', 0 in avisa({c: estacio(puja(14)) for c in ('Z1', 'Z3', 'DG')}, altres=puja(6)))
mira('dues estacions: tot el Pirineu, encara no', 0 not in avisa({c: estacio(puja(14)) for c in ('Z3', 'DG')}))

# --- El que no és neu nova
RES = [
    ('9 cm, per sota del mínim', {'DG': estacio(puja(9)), 'ZC': VEINA}),
    ('un pic de mitja hora', {'DG': estacio(lambda h: 140 if 4 < h < 4.6 else 40), 'ZC': VEINA}),
    ('un pic a l\'última lectura', {'DG': estacio(lambda h: 140 if h < 1 else 40), 'ZC': VEINA}),
    ('un salt de 40 cm que s\'hi queda', {'DG': estacio(lambda h: 80 if h < 8 else 40), 'ZC': VEINA}),
    ('un salt just abans de la primera lectura del tram', {'DG': estacio(lambda h: 58 if h < 4 else 40), 'ZC': VEINA}),
    ('un sensor que balla entre 40 i 70', {'DG': estacio(lambda h: 70 if round(h * 2) % 2 else 40), 'ZC': VEINA}),
    ('un sensor que balla a estones llargues', {'DG': estacio(lambda h: 65 if int(h / 5) % 2 == 0 else 40), 'ZC': VEINA}),
    ('una lectura de 326 cm', {'DG': estacio(lambda h: 326 if h < 6 else 40), 'ZC': VEINA}),
    ('valors impossibles', {'DG': estacio(lambda h: 999 if h < 6 else 40), 'ZC': VEINA}),
    ('puja, però a 9 °C: herba o sensor', {'DG': estacio(puja(20), lambda h: 9), 'ZC': VEINA}),
    ('puja, però sense temperatura', {'DG': estacio(puja(20), lambda h: None), 'ZC': VEINA}),
    ('un sensor sol, cap veïna no ho nota', {'DG': estacio(puja(20))}),
    ('la veïna que ho nota és a més de 60 km', {'DG': estacio(puja(20)), 'Z6': VEINA}),
    ('Espot i Salòria, on el vent mana, no fan saltar res', {'Z7': estacio(puja(20)), 'ZB': estacio(puja(20))}),
    ('l\'estació ha callat fa cinc hores', {'DG': estacio(lambda h: None if h < 5 else puja(30, hores=20)(h)), 'ZC': VEINA}),
    ('falten les lectures d\'abans de nevar', {'DG': estacio(lambda h: None if h > 10 else puja(20, hores=10)(h)), 'ZC': VEINA}),
    ('neu que es fon', {'DG': estacio(lambda h: 40 + h), 'ZC': VEINA}),
]
for nom, s in RES:
    r = avisa(s)
    mira('cap avís: ' + nom, r == {}, sorted(r))
r = avisa({c: estacio(lambda h: None) for c in N.ESTACIONS})
mira('cap avís: cap estació no té lectures', r == {}, sorted(r))

# --- En estrenar-se no avisa de la neu que ja hi havia, però sí de la que caigui després
e = {}
mira('la primera execució només desa', avisa({'DG': estacio(puja(20)), 'ZC': VEINA}, e) == {} and e['neu_mesurada']['Ter - Freser']['callat'], e)
d = ARA + 5 * 3600
mira('i la següent no treu la mateixa neu', avisa({'DG': estacio(puja(20, hores=17), ara=d), 'ZC': estacio(puja(6, hores=17), ara=d)}, e, d) == {})
e = {}
mira('primera execució en calma: cap avís', avisa({}, e) == {} and e == {'neu_mesurada': {}}, e)
d = ARA + 24 * 3600
mira('i la primera nevada de després sí que avisa', 6 in avisa({'DG': estacio(puja(20), ara=d), 'ZC': estacio(puja(6), ara=d)}, e, d))

# --- Un avís per nevada
e = {'neu_mesurada': {}}
avisa({'DG': estacio(puja(20)), 'ZC': VEINA}, e)
mira('el que s\'ha avisat es pot desar', json.loads(json.dumps(e))['neu_mesurada']['Ter - Freser']['gruix']['DG'] == 60, e)
d = ARA + 5 * 3600
mira('cinc hores després, no hi torna', avisa({'DG': estacio(puja(26), ara=d), 'ZC': estacio(puja(6), ara=d)}, e, d) == {})
d = ARA + 24 * 3600
r = avisa({'DG': estacio(puja(35, 60), ara=d), 'ZC': estacio(puja(6), ara=d)}, e, d)
mira('si en cauen 35 més, segon avís, amb el que ha pujat des del primer', 6 in r and r[6]['titol']['ca'] == 'Més neu al Ter-Freser: fins a 35 cm més', r)
d = ARA + 25 * 3600
mira('i després torna a callar', avisa({'DG': estacio(puja(35, 60), ara=d), 'ZC': estacio(puja(6), ara=d)}, e, d) == {})
d = ARA + 80 * 3600
mira('una altra nevada, passades 48 hores, sí', 6 in avisa({'DG': estacio(puja(12), ara=d), 'ZC': estacio(puja(6), ara=d)}, e, d))

# --- Missatges
r = avisa({c: estacio(puja(cm)) for c, cm in (('Z1', 24), ('Z6', 21), ('VS', 18), ('YT', 12), ('Z5', 11), ('Z2', 13), ('Z3', 15), ('Z9', 16), ('ZE', 17), ('DG', 14))})
mira('nevada general: les set zones i tot el Pirineu', sorted(r) == list(range(8)), sorted(r))
for l, titols in {
    'ca': ['Ha nevat al Pirineu: fins a 24 cm', 'Ha nevat a l\'Aran: fins a 24 cm', 'Ha nevat a la Ribagorçana: fins a 18 cm', 'Ha nevat a la Pallaresa: fins a 24 cm'],
    'es': ['Ha nevado en el Pirineo: hasta 24 cm', 'Ha nevado en Arán: hasta 24 cm'],
    'en': ['It has snowed in the Pyrenees: up to 24 cm', 'It has snowed in Aran: up to 24 cm'],
}.items():
    v = [r[k]['titol'][l] for k in range(len(titols))]
    mira('títols en ' + l, v == titols, v)
mira('text en català', r[1]['text']['ca'] == 'Neu nova en 24 h: Bonaigua (2.262 m) 24 cm, Sasseuva (2.226 m) 21 cm, Lac Redon (2.245 m) 18 cm i 2 més. '
     'Mesurat a les estacions del Meteocat fins a les 11:30. Abans de sortir, mira el butlletí d\'allaus: bpa.icgc.cat', r[1]['text']['ca'])
tots = [t for a in r.values() for q in ('titol', 'text') for t in a[q].values()]
mira('cap forat ni «a el» als textos', not [t for t in tots if '{' in t or ' a el ' in t or 'None' in t])
mira('cap text parla de previsió', not [t for t in tots if any(p in t.lower() for p in ('previs', 'forecast', 'nevarà', 'nevará'))])
temes = [m['tema'] for m in A.cua(r[6])]
mira('cada zona, al seu tema', temes == ['%s-z6-%s' % (A.TEMA, l) for l in A.IDI], temes)
mira('el missatge cap en una notificació', max(len(json.dumps(m['missatge'])) for a in r.values() for m in A.cua(a)) < 1500)

# --- Les fonts fallen
def cau(_):
    raise OSError('XEMA caiguda')


N.baixa = cau
e = {}
mira('sense XEMA, cap avís i cap error, i la primera execució bona continua pendent', A.ha_nevat(e, ARA) == [] and e == {}, e)

# --- El satèl·lit no repeteix una nevada que les estacions ja han avisat
A.ha_nevat = lambda estat: []
A.llegeix_json = lambda *cami: {'dies': [], 'data': '2020-01-01', 'soroll_superficie': {'zones': {N.TER: {'p90_km2': 5}}}}
model = [{'zona': A.ZONES[5], 'dies': {A.dt.date.today().isoformat(): 9}}]


def satellit(quan, **mes):
    avui = A.dt.date.today()
    A.imatges_s2 = lambda serie, zona, *_: (((avui - A.dt.timedelta(5)).isoformat(), {'neu_est_ha': 10000}), (avui.isoformat(), {'neu_est_ha': 90000, 'pct_nevat': 80.0})) if zona == N.TER else None
    e = {'enviats': {}, 'raco_s2': {N.TER: '2020-01-01'}}
    if quan is not None:
        e['neu_mesurada'] = {N.TER: {'quan': N.segons(avui.isoformat() + 'T06:00:00') - quan * 86400, 'gruix': {}, **mes}}
    return [a['zona'] for a in A.racons(e, model)]


mira('Sentinel-2 avisa si les estacions no ho han fet', satellit(None) == [6], satellit(None))
mira('Sentinel-2 avisa si l\'avís de les estacions era d\'una nevada anterior', satellit(9) == [6], satellit(9))
mira('Sentinel-2 avisa si les estacions ho van desar sense dir-ho', satellit(2, callat=True) == [6])
mira('Sentinel-2 calla si les estacions ja ho han dit', satellit(2) == [], satellit(2))


# --- Les estacions són on diem: dins de la zona o, si es presten, a tocar
def dins(x, y, anells):
    n = False
    for a in anells:
        for (x1, y1), (x2, y2) in zip(a, a[1:]):
            if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
                n = not n
    return n


def a_tocar(x, y, anells, km=4):
    return any(((x - q[0]) * 82.1) ** 2 + ((y - q[1]) * 111.3) ** 2 <= km ** 2 for a in anells for q in a)


zones = {f['properties']['nom']: f['geometry']['coordinates'] for f in json.loads((ARREL / 'dades' / 'zones.geojson').read_text(encoding='utf-8'))['features']}
lluny = [(c, z) for c, e in N.ESTACIONS.items() for z in e[4] if not (dins(e[3], e[2], zones[z]) or a_tocar(e[3], e[2], zones[z]))]
mira('cada estació és a la seva zona o a menys de 4 km', not lluny, lluny)
mira('les zones es diuen igual que als avisos i totes tenen estació', {z for e in N.ESTACIONS.values() for z in e[4]} == {z[0] for z in A.ZONES} == set(zones))

print('Tot bé.' if not errors else '%d errors' % len(errors))
sys.exit(bool(errors))
