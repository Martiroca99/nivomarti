"""Punts de sortida per al planificador de sortides (muntanya.html#ruta, ruta-desti.js): dades/camins/sortides.json.

Entrada: un extracte d'OpenStreetMap filtrat i exportat amb osmium a GeoJSON seqüencial (vegeu .github/workflows/camins.yml):
  aparcaments (amenity=parking), pobles i llogarets (place=town/village/hamlet/locality), estacions de tren i cremallera
  (railway=station/halt) i estacions d'esquí (landuse=winter_sports amb nom). Els refugis ja són a dades/refugis.json.
  Els colls no hi entren: des d'un node d'OSM no se sap si s'hi arriba per carretera.
Sortida: {"font": "...", "data": "AAAA-MM-DD", "llocs": [[nom, lat, lon, {etiquetes}], ...]}, el mateix format que
dades/rutes/sortides_osm.json. L'altitud ("ele") és la del relleu Copernicus GLO-30 (dades/relleu), no la d'OSM, perquè
tots els punts la tinguin i es puguin comparar entre ells. Un aparcament sense nom pren el del poble o lloc amb nom més
proper (a menys de 3 km): el planificador ja hi posa «Aparcament».
Només es desen punts dins de la graella del relleu i per sota dels 2.700 m.

Ús: python scripts/sortides_osm.py f.geojsonseq [--sortida dades/camins/sortides.json]
Dades © OpenStreetMap contributors (ODbL).
"""
import argparse, datetime, json, math, os, re

from PIL import Image

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Relleu:
    def __init__(self):
        self.i = json.load(open(os.path.join(ARREL, 'dades', 'relleu', 'index.json'), encoding='utf-8'))
        self.peces = {}

    def alt(self, lat, lon):
        i = self.i
        x, y = int((lon - i['oest']) / i['pas_lon']), int((i['nord'] - lat) / i['pas_lat'])
        if x < 0 or y < 0 or x >= i['ample'] or y >= i['alt']:
            return None
        k = '%d_%d' % (y // i['peca'], x // i['peca'])
        if k not in i['peces']:
            return None
        if k not in self.peces:
            self.peces[k] = Image.open(os.path.join(ARREL, 'dades', 'relleu', 'r_%s.webp' % k)).convert('RGB').load()
        r, g, _ = self.peces[k][x % i['peca'], y % i['peca']]
        v = r * 256 + g
        return v if v > 0 else None


def centre(g):
    """Un punt representatiu de la geometria (punt, o mitjana dels vèrtexs del primer anell / línia)."""
    t, c = g['type'], g['coordinates']
    if t == 'Point':
        return c
    if t == 'LineString':
        pts = c
    elif t == 'Polygon':
        pts = c[0]
    elif t == 'MultiPolygon':
        pts = c[0][0]
    else:
        return None
    return [sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)]


def dist(a, b):
    x = (b[1] - a[1]) * math.cos(math.radians((a[0] + b[0]) / 2)) * 111320
    y = (b[0] - a[0]) * 110574
    return math.hypot(x, y)


def tipus(t):
    if t.get('amenity') == 'parking':
        return 'parking'
    if t.get('railway') in ('station', 'halt'):
        return 'tren'
    if t.get('landuse') == 'winter_sports':
        return 'esqui'
    if t.get('place') in ('town', 'village', 'hamlet', 'locality'):
        return 'place'
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('entrada')
    ap.add_argument('--sortida', default=os.path.join(ARREL, 'dades', 'camins', 'sortides.json'))
    a = ap.parse_args()
    rel, i = Relleu(), None
    i = rel.i
    sud = i['nord'] - i['alt'] * i['pas_lat']
    est = i['oest'] + i['ample'] * i['pas_lon']
    punts = []
    with open(a.entrada, encoding='utf-8') as f:
        for linia in f:
            linia = linia.strip().lstrip('\x1e')
            if not linia:
                continue
            ft = json.loads(linia)
            t = ft.get('properties') or {}
            tp = tipus(t)
            if not tp or not ft.get('geometry'):
                continue
            if t.get('access') in ('private', 'no', 'customers') or t.get('amenity') == 'parking' and t.get('parking') in ('underground', 'multi-storey'):
                continue
            c = centre(ft['geometry'])
            if not c:
                continue
            lon, lat = c
            if not (sud <= lat <= i['nord'] and i['oest'] <= lon <= est):
                continue
            alt = rel.alt(lat, lon)
            if alt is None or alt > 2700:
                continue
            nom = (t.get('name:ca') or t.get('name') or '').strip()
            if tp == 'parking':   # el planificador ja hi posa «Aparcament»: «Parking de Vallter 2000» → «Vallter 2000»
                nom = re.sub(r"^(?:aparcament|parking|pàrquing|parquing|aparcamiento)\s*(?:de la |de l'|del |dels |de |d')?\s*", '', nom, flags=re.I).strip()
            if tp in ('place', 'esqui', 'tren') and not nom:
                continue
            et = {'ele': str(alt)}
            if tp == 'parking':
                et['amenity'] = 'parking'
            elif tp == 'tren':
                et['railway'] = 'station'
            elif tp == 'esqui':
                et['landuse'] = 'winter_sports'
            else:
                et['place'] = t['place']
            punts.append([nom, round(lat, 5), round(lon, 5), et])
    # Aparcaments sense nom: el nom del lloc amb nom més proper (a menys de 3 km); si no n'hi ha cap, es descarta.
    # El planificador ja diu «Aparcament» al costat del nom (tipus), així que el nom queda «Setcases», no «Aparcament de…».
    amb_nom = [p for p in punts if p[0] and 'amenity' not in p[3]]
    for p in punts:
        if not p[0]:
            millor, dm = None, 3000
            for q in amb_nom:
                if abs(q[1] - p[1]) > 0.03 or abs(q[2] - p[2]) > 0.04:
                    continue
                d = dist(p[1:3], q[1:3])
                if d < dm:
                    millor, dm = q, d
            p[0] = millor[0] if millor else ''
    # Els paratges (place=locality: bacs, plans, obagues…) només serveixen per posar nom als aparcaments: no tenen accés
    # per carretera i n'hi ha ~11.000, que farien el fitxer cinc vegades més gran.
    punts = sorted((p for p in punts if p[0] and p[3].get('place') != 'locality'), key=lambda p: (p[0], 'amenity' not in p[3], p[1]))
    # El mateix nom i tipus a menys de 300 m: un sol punt (aparcaments de diverses àrees, nodes repetits)
    out = []
    for p in punts:
        if any(v[0] == p[0] and v[3].keys() == p[3].keys() and dist(v[1:3], p[1:3]) < 300 for v in out[-50:]):
            continue
        out.append(p)
    os.makedirs(os.path.dirname(a.sortida), exist_ok=True)
    json.dump({'font': '© OpenStreetMap contributors (ODbL)', 'data': datetime.date.today().isoformat(), 'llocs': out},
              open(a.sortida, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    n = {}
    for p in out:
        k = next(iter(k for k in ('amenity', 'railway', 'landuse', 'place') if k in p[3]))
        n[k] = n.get(k, 0) + 1
    print('%d punts de sortida (%s), %.0f kB' % (len(out), ', '.join('%s %d' % kv for kv in sorted(n.items())), os.path.getsize(a.sortida) / 1024))


if __name__ == '__main__':
    main()
