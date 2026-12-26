"""Noms i altituds dels cims del Pirineu català per al mapa 3D (neu3d.js), d'OpenStreetMap.

Fa una sola consulta a Overpass (natural=peak amb nom, dins el rectangle del mapa de neu) i desa
dades/cims.json: [[nom, lat, lon, altitud_o_null], ...], ordenat per altitud, només dins les peces del
relleu de 30 m (dades/relleu, on la vista 3D pot dibuixar). Nom: l'oficial de l'etiqueta name (en la
llengua del lloc: català, aranès o castellà a l'Aragó); name:ca només si no n'hi ha. Les dades són
© OpenStreetMap contributors (ODbL). S'executa a mà (workflow cims.yml); els cims no canvien.

  python scripts/cims_osm.py --regions    # els de les altres regions (Aragó, de Luchon a Navarra, Catalunya Nord i Arieja)

va a dades/cims_regions.json, amb el mateix format: només el llegeix el mapa 3D. No s'afegeixen a cims.json perquè el
planificador de rutes, les fitxes i el cercador en treuen els llocs del Pirineu català. Només els d'altitud coneguda i de
COTA_REGIONS m en amunt (els altres el mapa no els pinta), i sense els que ja són a cims.json.
"""
import json, os, re, sys, time, urllib.parse, urllib.request

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CAIXA = (42.05, 0.55, 42.95, 2.50)   # sud, oest, nord, est (una mica més gran que el mapa de neu)
CAIXA_REGIONS = (42.30, -1.45, 43.25, 2.80)
COTA_REGIONS = 1200                  # com cimsGeo de neu3d.js
CONSULTA = '[out:json][timeout:120];node["natural"="peak"]["name"](%s,%s,%s,%s);out body;'
SERVIDORS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']


# Altituds d'OpenStreetMap que no poden ser: s'aparten més de 300 m del relleu (les altres 3.373, com a molt 206 m, i són agulles).
# (nom, altitud equivocada): altitud bona, o None si no n'hem trobat cap font (al mapa 3D no surt cap cim sense altitud).
# Si algú ho corregeix a OpenStreetMap, el valor deixa de coincidir i mana el d'allà.
CORRECCIONS = {
    ('Roc Mercadal', 1242): 1742,                   # mapa de l'IGN, segons mc2rando.fr/pyreneesorientales/1187mercadal.html; relleu, 1.731 m
    ("Puig d'en Vidal", 2392): None,                # relleu, 1.297 m
    ('Pic de la Coume d’Agnel', 2249): None,        # relleu, 2.629 m
    ("Mailh d'Ilhoun", 1908): None,                 # relleu, 894 m: el punt és al fons de la vall
}


# Noms d'OpenStreetMap en francès o mal escrits en cims que tenen nom català o aranès, segons el Nomenclàtor de l'ICGC (WMS
# noms-geografics). Els de la Cerdanya, el Conflent i el Canigó, la forma catalana. Comprovats el 26 de desembre del 2026. {nom d'OSM: el bo}
NOMS = {
    'Pic du Canigou': 'Canigó',
    'La Tour d’Eyne': "Torre d'Eina",
    'Pic d’Eyne': "Pic d'Eina",
    "Cambre d'Aze": "Cambra d'Ase",
    "Guins de l'Âne": "Guins de l'Ase",
    'Pic de Barlonguère': 'Tuc de Barlonguèra',
    'Pic de les Nou Fonts': 'Pic de Noufonts',
    'Tuc de la Tallada': 'Tuc dera Talhada',
    'Pic dera Gerbosa': 'Tuc dera Gerbosa',
    "Mall de l'Artiga": 'Malh dera Artiga',
    'Malh des Pois o era Forcanada': 'Era Forcanada',
    'Cim del Plà de Pujalts o Costa Pubilla': 'Costa Pubilla',
    'Pic de Raco Petit': 'Pic de Racó Petit',
    'Pic de Sanfons': 'Pic de Sanfonts',
    'Pic de la Soucarrane': 'Pica Roja',
    'Tuc de Vacivèr': 'Tuc de Bacivèr',
    'Cap de Vacivèr': 'Cap de Bacivèr',
}

# Els que el web ja anomena d'una altra manera (menú de llocs de neu3d.js)
NOMS_REGIONS = {'Punta de Treserols': 'Mont Perdut'}


def corregeix(nom, alt):
    return CORRECCIONS.get((nom, alt), alt)


def altitud(t):
    m = re.match(r'^\s*(\d{3,4})(?:[.,]\d+)?\s*(m)?\s*$', t.get('ele', '') or '')
    return int(m.group(1)) if m else None


def baixa(caixa=CAIXA):
    dades = urllib.parse.urlencode({'data': CONSULTA % caixa}).encode()
    for intent in range(3):
        for s in SERVIDORS:
            try:
                req = urllib.request.Request(s, data=dades, headers={'User-Agent': 'neu-en-xifres/1.0'})
                return json.load(urllib.request.urlopen(req, timeout=180))
            except Exception as e:  # noqa: BLE001
                print('Error a', s, e, file=sys.stderr)
        time.sleep(20)
    raise SystemExit('Overpass no respon')


def dins_relleu(carpeta=''):
    idx = json.load(open(os.path.join(ARREL, 'dades', 'relleu', carpeta, 'index.json'), encoding='utf-8'))
    peces, P = set(idx['peces']), idx['peca']

    def dins(lat, lon):
        x = (lon - idx['oest']) / idx['pas_lon']
        y = (idx['nord'] - lat) / idx['pas_lat']
        return x >= 0 and y >= 0 and '%d_%d' % (y // P, x // P) in peces
    return dins


def tria(els, dins):
    cims, vist = [], set()
    for e in els:
        t = e.get('tags', {})
        nom = (t.get('name') or t.get('name:ca') or '').split(';')[0].split(' / ')[0].strip()
        if not nom or not dins(e['lat'], e['lon']):
            continue
        clau = (nom, round(e['lat'], 3), round(e['lon'], 3))
        if clau in vist:
            continue
        vist.add(clau)
        cims.append([NOMS.get(nom, nom), round(e['lat'], 4), round(e['lon'], 4), corregeix(nom, altitud(t))])
    return sorted(cims, key=lambda c: -(c[3] or 0))


def desa(nom, cims):
    with open(os.path.join(ARREL, 'dades', nom), 'w', encoding='utf-8') as f:
        json.dump({'font': '© OpenStreetMap contributors (ODbL)', 'cims': cims}, f, ensure_ascii=False, separators=(',', ':'))
    print(nom + ':', len(cims), 'cims;', sum(1 for c in cims if c[3]), 'amb altitud')


def main():
    if '--regions' not in sys.argv:
        desa('cims.json', tria(baixa()['elements'], dins_relleu()))
        return
    with open(os.path.join(ARREL, 'dades', 'cims.json'), encoding='utf-8') as f:
        catalans = {(round(c[1], 3), round(c[2], 3)) for c in json.load(f)['cims']}
    peces = [dins_relleu('regions'), dins_relleu('oest')]
    cims = tria(baixa(CAIXA_REGIONS)['elements'], lambda la, lo: any(d(la, lo) for d in peces))
    desa('cims_regions.json', [[NOMS_REGIONS.get(c[0], c[0])] + c[1:] for c in cims if (c[3] or 0) >= COTA_REGIONS and (round(c[1], 3), round(c[2], 3)) not in catalans])


if __name__ == '__main__':
    main()
