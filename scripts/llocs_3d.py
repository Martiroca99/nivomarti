#!/usr/bin/env python3
"""Noms de lloc del mapa 3D (neu3d.html): pobles, estanys, colls i valls de tot el Pirineu -> dades/llocs-3d.json

El cercador hi troba el que no és cap cim ni cap refugi, i el mapa n'escriu els principals. No és cap dada de neu.

Fonts, per ordre de preferència quan un lloc surt a més d'una:
  1. ICGC, tessel·les vectorials ContextMaps: toponímia 1:5.000, 1:50.000 i 1:250.000 (CC BY 4.0). Fora de Catalunya, a la mateixa
     tessel·la, els pobles d'OpenStreetMap (ODbL)
  2. IGN França, BD TOPO: colls, circs, valls i estanys de la banda francesa (Licence Ouverte 2.0)

S'executa a mà quan calgui (els noms no canvien): python3 scripts/llocs_3d.py  (cal mapbox-vector-tile i shapely, que el web no fa servir)
"""
import gzip, json, math, os, re, sys, time, unicodedata, urllib.parse, urllib.request
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import mapbox_vector_tile as mvt
from shapely.geometry import LineString, Point, shape
from shapely.ops import unary_union
from shapely.strtree import STRtree

ARREL = Path(__file__).resolve().parent.parent
CAU = Path(os.environ.get('CAU_LLOCS', '/tmp/llocs_3d'))   # el que ja s'ha baixat no es torna a demanar
Z, OEST, EST, SUD, NORD = 12, -1.12, 3.2, 42.02, 43.12
TES = 'https://geoserveis.icgc.cat/servei/catalunya/mapa-base2/vt/{z}/{x}/{y}.pbf'
WFS = 'https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&SRSNAME=EPSG:4326&OUTPUTFORMAT=application/json&TYPENAMES={capa}&PROPERTYNAME={camps}&BBOX={s},{o},{n},{e},urn:ogc:def:crs:EPSG::4326&COUNT=5000&STARTINDEX={i}'
WFS_66 = 'https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&SRSNAME=EPSG:4326&OUTPUTFORMAT=application/json&TYPENAMES=BDTOPO_V3:departement&CQL_FILTER=code_insee=%2766%27'
KX, KY = 111320 * math.cos(math.radians(42.6)), 110574
# Valls i comarques conegudes que cap de les fonts porta amb aquest nom. Hi van a mà, al fons de la vall segons el relleu (comprovat al mapa)
A_MA = [("Val d'Aran", "Valle de Arán", 42.7480, 0.7080), ('Cerdanya', 'Cerdaña', 42.4000, 1.8550), ('Capcir', 'Capcir', 42.6050, 2.0850),
        ("Vall d'Ordesa", 'Valle de Ordesa', 42.6497, -0.0300), ('Vall de Pineta', 'Valle de Pineta', 42.6630, 0.1300), ("Canó d'Añisclo", 'Cañón de Añisclo', 42.6050, 0.0480),
        ('Vall de Bujaruelo', 'Valle de Bujaruelo', 42.6950, -0.1080), ('Vall de Tena', 'Valle de Tena', 42.7450, -0.3150), ('Vall de Canfranc', 'Valle de Canfranc', 42.7350, -0.5190)]
# Quins noms surten de més lluny. Les fonts en diuen «vall» de tot, de la Vall Fosca a la Cometa de Barruera: es tria a mà
VALLS = ("Val d'Aran|Cerdanya|Vall de Camprodon|Capcir|Vall d'Ordesa|Vall de Pineta|Canó d'Añisclo|Vall de Tena|Vall de Canfranc|Vallée d'Aspe|Vallée d'Ossau|Vallée d'Aure|Vallée du Louron|Vallée de Luchon|"
         "Vall de Benasc|Vall de Barravés|Vall de Boí|Vall Fosca|Vall d'Àneu|Vall de Cardós|Vall Ferrera|Vallée d'Ustou|Vallée du Biros|Vallée de Bethmale|Vallée d'Orlu|Vallée de Campan|Vall de Lord|Vall de Querol|Vall de Ribes|Vall de la Vansa").split('|')
# Les viles que també es veuen de lluny, amb el lloc: hi ha dos Biescas i tres Vernet
VILES = [('Jaca', 42.570, -0.550), ('Sabiñánigo', 42.518, -0.365), ('Biescas', 42.628, -0.321), ('Sallent de Gállego', 42.771, -0.333), ('Torla', 42.628, -0.112), ('Bielsa', 42.634, 0.219), ('Benasc', 42.604, 0.523),
         ('Laruns', 42.988, -0.425), ('Cauterets', 42.889, -0.115), ('Gavarnie', 42.735, -0.009), ('Argelès-Gazost', 43.003, -0.098), ('Bagnères-de-Bigorre', 43.065, 0.150), ('Saint-Lary-Soulan', 42.818, 0.323),
         ('Bagnères-de-Luchon', 42.790, 0.593), ('Bossòst', 42.785, 0.692), ("Esterri d'Àneu", 42.629, 1.124), ('la Pobla de Segur', 42.247, 0.968), ('Saint-Girons', 42.985, 1.146), ('Tarascon-sur-Ariège', 42.847, 1.606),
         ('Ax-les-Thermes', 42.719, 1.838), ('Llívia', 42.464, 1.981), ('Font-Romeu', 42.504, 2.039), ('Mont-Louis', 42.509, 2.119), ('Prades', 42.617, 2.422), ('Vernet-les-Bains', 42.548, 2.388), ('Camprodon', 42.313, 2.365), ('Olot', 42.182, 2.489)]
VALL = re.compile(r"(?i)(vall?|vath|valada|vall?eta|vall?ona|vall[ée]e|circ|cirque|cercle|can[óy]on?|canó|gorges?|ribera|cerdanya|capcir|vall-.+)\b")
ALTRES = {'Sent Lari': 'Saint-Lary-Soulan', 'Banhèras de Luishon': 'Bagnères-de-Luchon'}   # el mateix poble, amb un nom massa diferent per veure-ho sol
PROP_CIM = 11000   # m: només hi ha els llocs que són a menys d'11 km d'un cim de 1.900 m


def baixa(url, nom):
    f = CAU / nom
    if f.exists():
        return f.read_bytes()
    for k in range(5):
        try:
            b = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=60).read()
            break
        except Exception as e:
            if getattr(e, 'code', 0) == 404:
                b = b''
                break
            if k == 4:
                raise
            time.sleep(2 ** k)
    b = gzip.decompress(b) if b[:2] == b'\x1f\x8b' else b
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_bytes(b)
    return b


def tessella(t):
    x, y = t
    b = baixa(TES.format(z=Z, x=x, y=y), f'vt/{x}_{y}.pbf')
    if not b:
        return [], []
    d, punts, aigua, n = mvt.decode(b), [], [], 2 ** Z

    def ll(px, py, ext):
        return (x + px / ext) / n * 360 - 180, math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * (y + 1 - py / ext) / n))))
    for capa in ('place', 'mountain_peak', 'water_name'):
        for f in d.get(capa, {}).get('features', []):
            p, g, ext = f['properties'], f['geometry'], d[capa]['extent']
            if not p.get('name'):
                continue
            c = g['coordinates']
            q = c if g['type'] == 'Point' else c[0] if g['type'] == 'MultiPoint' else c[len(c) // 2] if g['type'] == 'LineString' else None
            if q is None or not (0 <= q[0] < ext and 0 <= q[1] < ext):
                continue
            lon, lat = ll(*q, ext)
            punts.append((capa, p['name'].strip(), lat, lon, p.get('codigeo'), p.get('capa'), p.get('class')))
    for f in d.get('water', {}).get('features', []):
        if f['geometry']['type'] in ('Polygon', 'MultiPolygon'):
            g = f['geometry']
            cs = [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']
            ext = d['water']['extent']
            for c in cs:
                try:
                    s = shape({'type': 'Polygon', 'coordinates': [[(lambda q: (q[0] * KX, q[1] * KY))(ll(*p, ext)) for p in anell] for anell in c]}).buffer(0)
                except Exception:
                    continue
                if not s.is_empty:
                    aigua.append(s)
    return punts, aigua


def norma(s):
    s = unicodedata.normalize('NFD', s)
    s = ''.join(c for c in s if not unicodedata.combining(c)).lower().replace('·', '')
    return ' '.join(w for w in re.sub(r'[^a-z0-9]+', ' ', s).split() if w not in ('de', 'd', 'del', 'dels', 'des', 'du', 'la', 'le', 'el', 'l', 'les', 'els', 'los', 'las', 'era', 'eth', 'es', 'dera', 'deth', 'da', 'o', 'a'))


def lletres(a, b):
    """Quina part de les parelles de lletres tenen en comú, de 0 a 1: Benasc i Benasque, 0,67"""
    A, B = {a[i:i + 2] for i in range(len(a) - 1)}, {b[i:i + 2] for i in range(len(b) - 1)}
    return 2 * len(A & B) / max(1, len(A) + len(B))


# Paraules que diuen quina mena de lloc és: comptant-les, l'Estany Llong i l'Estany Redó, que es toquen, semblaven el mateix nom escrit de dues maneres
GENERIC = {'coll', 'colls', 'collet', 'collada', 'colladeta', 'col', 'collado', 'cuello', 'coret', 'corets', 'coth', 'port', 'portet', 'portella', 'portilh', 'puerto', 'pas', 'hourquette', 'horqueta', 'hourque', 'estany',
           'estanyol', 'estanyet', 'estanys', 'estanyols', 'estanh', 'estanhs', 'estanhot', 'lac', 'lacs', 'laquet', 'laquets', 'etang', 'etangs', 'ibon', 'ibones', 'ibonet', 'gorg', 'gourg', 'bassa', 'basses', 'panta', 'embassament',
           'embalse', 'vall', 'val', 'valle', 'vallee', 'vath', 'circ', 'cirque', 'circo'}


def propi(s):
    s = norma(s)
    return ' '.join(w for w in s.split() if w not in GENERIC) or s


def semblen(a, b, dist=0):
    """El mateix nom, o el mateix en una altra llengua. «Estany Negre» i «Estany Negre de Dalt» només ho són si cauen al mateix punt"""
    a, b = propi(a), propi(b)
    if not a or not b:
        return False
    if a == b:
        return True
    if set(a.split()) <= set(b.split()) or set(b.split()) <= set(a.split()):
        return dist < 150
    return lletres(a, b) >= 0.55


def so(s):
    """El nom propi, sense les diferències d'ortografia entre l'occità i el francès: Pèira-sorda i Peyresourde"""
    s = propi(s).replace(' ', '')
    for a, b in (('lh', 'll'), ('nh', 'gn'), ('tz', 's'), ('z', 's'), ('ss', 's'), ('y', 'i'), ('ou', 'o'), ('au', 'o'), ('ch', 'x'), ('sh', 'x'), ('qu', 'k'), ('c', 'k')):
        s = s.replace(a, b)
    return s


def vila(noms, lat, lon):
    """Quina de les viles conegudes és, si n'és cap"""
    for i, (v, la, lo) in enumerate(VILES):
        if math.hypot((lat - la) * KY, (lon - lo) * KX) < 2600 and any(lletres(norma(ALTRES.get(u, u)), norma(v)) >= 0.6 or norma(u) in norma(v).split() for u in noms):
            return i


BUITS = {'coll', 'colls', 'collet', 'collada', 'port', 'estany', 'estanyol', 'estanyols', 'estanys', 'gorg', 'bassa', 'basses', 'lac', 'lacs', 'portella', 'pas', 'vall', 'coma', 'laquet', 'laquets'}


MINUSCULES = {'de', 'del', 'dels', 'la', 'les', 'el', 'els', 'i', 'y', 'e', 'las', 'los', 'des', 'du', 'sur', 'sus', 'dera', 'deth', 'der', 'eth', 'era', 'es', 'en'}


def forma(q):
    """Els noms escrits en majúscules al mapa (les valls), a la forma normal: VALL D'ÀNEU -> Vall d'Àneu"""
    q = ' '.join(q.replace('’', "'").split())
    if q != q.upper() or len(q) < 4:
        return q
    paraules = []
    for k, w in enumerate(q.lower().split()):
        m = re.match(r"^([dlsn])'(.+)$", w)
        paraules.append(m.group(1) + "'" + m.group(2).capitalize() if m else w if k and w in MINUSCULES else '-'.join(t.capitalize() for t in w.split('-')))
    return ' '.join(paraules)


def neteja(nom):
    """«Benasc (Benasque)» -> Benasc, i l'oficial Benasque. «Benasque / Benás» -> Benasque, i també Benás"""
    nom = re.sub(r'\s*\((deshabitad[oa]|abandonad[oa]|abandonat|despoblad[oa]|ruines?|ruinas?)\)|\s*[-–/]\s*(deshabitad[oa]|abandonad[oa]|ruines?)\b', '', nom, flags=re.I)
    m = re.match(r'^(.+?)\s*\((.+)\)\s*$', nom)
    if m:
        a, o = forma(m.group(1).strip()), forma(m.group(2).strip())
        return [a, o], o
    q = [forma(q.strip()) for q in re.split(r'\s*/\s*|\s+[-–]\s+|\s+ou\s+', nom.strip('() ')) if q.strip()]
    return [q[0].split()[0] + ' ' + x if re.match("(des?|du|d'|la|le|les)\\b", x) else x for x in q] if ' ou ' in nom else q, None   # «Lac de Bastan ou de Port Bielh»


def main():
    n = 2 ** Z
    tx = lambda lon: int((lon + 180) / 360 * n)
    ty = lambda lat: int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)
    T = [(x, y) for x in range(tx(OEST), tx(EST) + 1) for y in range(ty(NORD), ty(SUD) + 1)]
    with ProcessPoolExecutor(4) as ex:
        R = list(ex.map(tessella, T, chunksize=20))
    punts, aigua = [p for r in R for p in r[0]], [a for r in R for a in r[1]]
    print(len(T), 'tessel·les', len(punts), 'noms', len(aigua), 'trossos d\'aigua')
    cims = [c for f in ('cims.json', 'cims_regions.json') for c in json.loads((ARREL / 'dades' / f).read_text())['cims'] if c[3] and c[3] >= 1900]
    prop_cims = STRtree([Point(c[2] * KX, c[1] * KY) for c in cims])
    muntanya = lambda lat, lon: bool(len(prop_cims.query(Point(lon * KX, lat * KY).buffer(PROP_CIM), predicate='intersects')))

    # (preferència, tipus, nivell 1-4, nom, lat, lon). El nivell diu si surt escrit al mapa (1 a 3) o només al cercador (4)
    cand = []
    P = {('place', 10100, 'place_div_admin'): ('p', 0, 1), ('place', 10000, 'place_div_admin'): ('p', 1, 2), ('place', 10100, 'tp050mp'): ('p', 2, 1), ('place', 10000, 'tp050mp'): ('p', 2, 2),
         ('place', 10000, 'toponimia250mp'): ('p', 3, 2), ('place', 10104, 'place5m2'): ('p', 4, 3), ('place', 10104, 'tp050mp'): ('p', 5, 3), ('place', 10104, 'toponimia250mp'): ('p', 6, 3),
         ('mountain_peak', 50302, 'place5m2'): ('c', 1, 3), ('mountain_peak', 50302, 'tp050mp'): ('c', 2, 2), ('mountain_peak', 50302, 'toponimia250mp'): ('c', 3, 1), ('mountain_peak', 50401, 'tp050mp'): ('c', 4, 3),
         ('water_name', 60105, 'place5m2'): ('e', 2, 3), ('water_name', 60105, 'tp050mp'): ('e', 0, 3), ('water_name', 60105, 'toponimia250mp'): ('e', 1, 3), ('water_name', 60203, 'place5m2'): ('e', 2, 3),
         ('water_name', 60203, 'tp050mp'): ('e', 0, 3), ('water_name', 60203, 'toponimia250mp'): ('e', 1, 3),
         ('mountain_peak', 50305, 'tp050ml'): ('v', 1, 1), ('mountain_peak', 50305, 'mtc50m'): ('v', 1, 1), ('mountain_peak', 50305, 'tp050mp'): ('v', 2, 2), ('mountain_peak', 50305, 'place5m2'): ('v', 3, 4),
         ('mountain_peak', 50305, 'place5m2_along'): ('v', 3, 4), ('mountain_peak', 50301, 'tp050ml'): ('v', 1, 2), ('mountain_peak', 50301, 'tp050mp'): ('v', 1, 2), ('mountain_peak', 50602, 'tp050mp'): ('l', 1, 4),
         ('place', 40824, 'tp050mp'): ('l', 1, 4), ('place', 40824, 'toponimia250mp'): ('l', 2, 4), ('place', 40825, 'tp050mp'): ('l', 1, 4)}
    for capa, nom, lat, lon, codi, origen, classe in punts:
        k = P.get((capa, codi, origen)) or (('p', 8, {'town': 1, 'village': 2, 'hamlet': 4}[classe]) if capa == 'place' and codi is None and origen is None and classe in ('town', 'village', 'hamlet') else None)
        if k and (muntanya(lat, lon) or (k[0] == 'p' and vila([nom], lat, lon) is not None)):
            cand.append((k[1], k[0], k[2], nom, lat, lon, 'toponimia250' if origen == 'toponimia250mp' else origen))
    # Banda francesa: hi mana el nom oficial, que és el dels rètols i els mapes; a la Catalunya Nord (departament 66), el català. A la mateixa carena, el de l'ICGC
    G = [shape(f['geometry']) for f in json.loads((ARREL / 'dades' / 'regions.geojson').read_text())['features'] if 'Luchon' in f['properties']['nom'] or 'Nord' in f['properties']['nom']]
    U = unary_union([g.buffer(0) for g in G])
    d66 = shape(json.loads(baixa(WFS_66, 'departement_66.json'))['features'][0]['geometry']).buffer(0.01)   # amb els colls del límit

    def francesa(lat, lon):
        t = U.intersection(LineString([(lon, 41), (lon, 44)]))
        return not t.is_empty and lat > t.bounds[1] + 0.006 and not d66.contains(Point(lon, lat))
    for capa, camps in (('BDTOPO_V3:detail_orographique', 'nature,toponyme,importance,geometrie'), ('BDTOPO_V3:plan_d_eau', 'nature,toponyme,importance,geometrie')):
        i = 0
        while True:
            d = json.loads(baixa(WFS.format(capa=capa, camps=camps, s=42.3, o=OEST, n=NORD, e=EST, i=i), f"{capa.split(':')[1]}_{i}.json"))
            for f in d['features']:
                p, g = f['properties'], f['geometry']
                if not p.get('toponyme') or not g:
                    continue
                s, imp = shape(g), int(p.get('importance') or 6)
                q = s.representative_point() if s.geom_type != 'Point' else s
                nat = p['nature']
                if capa.endswith('orographique'):
                    k = ('c', max(1, min(4, imp - 1))) if nat == 'Col' else ('v', 2 if imp <= 3 else 4) if nat == 'Cirque' else ('v', 1 if imp <= 2 else 2) if nat == 'Vallée' and imp <= 3 and re.match(r'(?i)vall[ée]e|val\b|vath', p['toponyme']) else None
                else:
                    ha = s.area * KX * KY / 1e4
                    k = ('e', 1 if ha >= 25 else 2 if ha >= 6 else 3) if nat in ('Lac', 'Retenue', 'Retenue-barrage', 'Marais') and ha >= 0.4 else None
                if k and muntanya(q.y, q.x):
                    cand.append((7 if k[0] != 'e' else 3, k[0], k[1], p['toponyme'][:1].upper() + p['toponyme'][1:] if k[0] != 'p' else p['toponyme'], q.y, q.x, 'bdtopo'))
            i += len(d['features'])
            if not d['features'] or i >= d['numberMatched']:
                break
        print(capa, i)
    cand += [(0, 'v', 1, f'{a} ({o})', lat, lon, 'a mà') for a, o, lat, lon in A_MA]
    arbre = STRtree(aigua)
    aigua_ha = [a.area / 1e4 for a in aigua]
    fets, celes, usada = [], {}, {}
    RADI = {'p': 3500, 'e': 450, 'c': 900, 'v': 2500, 'l': 2500}
    for pref, tip, niv, nom, lat, lon, org in sorted(cand, key=lambda c: (c[0], c[2], c[3])):
        noms, oficial = neteja(nom)
        if not noms or not norma(noms[0]) or norma(noms[0]) in BUITS or re.match(r'\d|(gelera|glaciar?|ventisquer|congesta)\b', noms[0].lower()):
            continue
        x, y = lon * KX, lat * KY
        j, dj, mateixa = None, 999, None
        if pref == 8 and noms:   # a OpenStreetMap, el primer nom és l'oficial
            oficial = noms[0]
        if tip == 'e':   # al mig de l'aigua, i la mida diu quins surten abans: 25 hectàrees, 6 o menys
            j = arbre.query_nearest(Point(x, y), max_distance=350)
            j = int(max(j, key=lambda i: aigua_ha[int(i)])) if len(j) else None
            dj = aigua[j].distance(Point(x, y)) if j is not None else 999
            if j is not None and j in usada and not any(semblen(u, v, 999) for u in noms for v in usada[j]['noms']):
                if org == 'bdtopo' and dj < 20 and usada[j]['dj'] < 60 and usada[j]['org'] != org:
                    mateixa = usada[j]   # el mateix llac amb dos noms que no s'assemblen (Lac d'Oô, Estanh d'Òl): tots dos rètols cauen a la mateixa aigua
                else:
                    j, niv = None, niv if pref == 3 else 4   # l'aigua més propera ja té un altre nom: aquest estanyol no hi surt dibuixat
            if j is not None:
                q = aigua[j].representative_point()
                x, y, niv = q.x, q.y, 1 if aigua_ha[j] >= 25 else 2 if aigua_ha[j] >= 6 else 3
        if noms[0] in ALTRES:
            noms = [ALTRES[noms[0]]] + noms
        if tip == 'v':
            niv = 1 if noms[0] in VALLS else 2 if noms[0] == 'Vall de Núria' else 4 if niv == 4 or not VALL.match(noms[0]) else 2
        quina = vila(noms, lat, lon) if tip == 'p' else None
        if quina is not None:
            niv = 1
        cx, cy, mateix = int(x // 6000), int(y // 6000), None
        for a in range(-1, 2):
            for b in range(-1, 2):
                for f in celes.get((tip, cx + a, cy + b), ()):
                    dist = math.hypot(f['x'] - x, f['y'] - y)
                    if quina is not None or f.get('vila') is not None:
                        es = quina == f.get('vila')
                    elif tip == 'p':   # dos pobles veïns es poden assemblar molt (Broto i Oto): igual, o quasi igual i a tocar
                        es = any(norma(u) == norma(v) for u in noms for v in f['noms']) or (dist < 800 and not f.get('osm') and any(lletres(norma(u), norma(v)) >= 0.6 for u in noms for v in f['noms']))
                    else:
                        igual = any(norma(u) == norma(v) for u in noms for v in f['noms'][:1])
                        es = igual or any(semblen(u, v, dist) for u in noms for v in f['noms'])
                        # Un nom idèntic: els rètols de l'escala 1:250.000 són fins a 5 km fora de lloc, i un pantà llarg en porta uns quants
                        if igual and dist < (6000 if (tip in 'ce' and 'toponimia250' in (org, f['org'])) or re.match('panta |embassament |embalse ', norma(noms[0])) else 1700 if tip in 'ce' else 0):
                            dist = min(dist, RADI[tip] - 1)
                    if es and dist < RADI[tip] and (mateix is None or dist < mateix[0]):
                        mateix = (dist, f)
        if mateixa:
            mateix = (0, mateixa)
        if mateix:   # el mateix lloc d'una altra font: se'n guarden els altres noms, i mana el nivell més alt
            f = mateix[1]
            if tip == 'e' and (niv, j is None) < (f['niv'], f['j'] is None):   # el rètol era a la vora i aquest és al mig de l'aigua
                f['x'], f['y'], f['j'] = x, y, j
            f['niv'], f['osm'] = min(f['niv'], niv), f.get('osm') or pref == 8
            if org == 'bdtopo' and f['org'] != org and francesa(lat, lon):
                noms, f['noms'], f['o'], f['org'] = f['noms'], noms, None, org
            for u in noms:
                if norma(u) not in {norma(v) for v in f['noms']}:
                    f['noms'].append(u)
            if not (f.get('vila') is not None and set(norma(f['noms'][0]).split()) < set(norma(oficial or '').split())):   # El Puente de Sabiñánigo és un barri
                f['o'] = f['o'] or (oficial if oficial and oficial != f['noms'][0] else None)
            continue
        if tip == 'v' and niv == 1 and any(g['t'] == 'v' and g['noms'][0] == noms[0] for g in fets):   # una vall llarga porta el nom escrit més d'un cop
            continue
        f = {'t': tip, 'niv': niv, 'noms': noms, 'o': oficial if oficial != noms[0] else None, 'x': x, 'y': y, 'osm': pref == 8, 'vila': quina, 'org': org, 'j': j, 'dj': dj}
        if j is not None:
            usada[j] = f
        fets.append(f)
        celes.setdefault((tip, cx, cy), []).append(f)
    # Un altre cop a la banda francesa: els rètols occitans de l'ICGC cauen fins a 2 km lluny del lloc. El que IGN França no porta enlloc només surt de prop
    for f in fets:
        if f['t'] == 'p' and f['o'] and francesa(f['y'] / KY, f['x'] / KX):
            f['noms'], f['o'] = [f['o']] + [u for u in f['noms'] if u != f['o']], None
    oficials = [f for f in fets if f['org'] == 'bdtopo']
    for f in [f for f in fets if f['org'] != 'bdtopo' and f['t'] in 'cev' and francesa(f['y'] / KY, f['x'] / KX)]:
        m = [(lletres(so(u), so(g['noms'][0])) - d / 6000, g) for g in oficials if g['t'] == f['t'] for d in [math.hypot(f['x'] - g['x'], f['y'] - g['y'])] if d < 2200 for u in f['noms']]
        s, g = max(m, key=lambda x: x[0], default=(0, None))
        if s >= 0.33:
            g['noms'] += [u for u in f['noms'] if norma(u) not in {norma(v) for v in g['noms']}]
            g['niv'] = min(g['niv'], f['niv'])
            fets.remove(f)
        else:
            f['niv'] = max(f['niv'], 3)
    fets.sort(key=lambda f: (f['niv'], f['t'], f['noms'][0]))
    llocs = [[f['noms'][0], round(f['y'] / KY, 4), round(f['x'] / KX, 4), f['t'], f['niv']] + ([f['o'] or 0, [n for n in f['noms'][1:5] if n != f['o']]] if len(f['noms']) > 1 else []) for f in fets]
    llocs = [l[:-1] if l[-1] == [] else l for l in llocs]
    import collections
    print(len(llocs), collections.Counter((f['t'], f['niv']) for f in fets))
    s = json.dumps({'font': "Toponímia: ICGC (CC BY 4.0), IGN França BD TOPO (Licence Ouverte 2.0) i © col·laboradors d'OpenStreetMap (ODbL). Fet amb scripts/llocs_3d.py",
                    'camps': ['nom', 'lat', 'lon', 'tipus: p poble, e estany, c coll, v vall, l paratge', 'nivell: 1 a 3 surten al mapa, 4 només al cercador', 'nom oficial, si és un altre', 'més noms'], 'llocs': llocs}, ensure_ascii=False, separators=(',', ':'))
    (ARREL / 'dades' / 'llocs-3d.json').write_text(s, encoding='utf8')
    print(len(s.encode()) // 1024, 'kB,', len(gzip.compress(s.encode())) // 1024, 'kB gzip')


if __name__ == '__main__':
    main()
