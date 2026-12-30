#!/usr/bin/env python3
"""
Estanys i embassaments al voltant de les rutes: dades/rutes/aigua.json. S'executa a mà, abans de scripts/rutes_traca.py, si s'hi afegeix
una ruta o canvia un traçat de lloc.

Font: Institut Cartogràfic i Geològic de Catalunya (ICGC), mapa base vectorial (CC BY 4.0), capa «water», zoom 14: a Catalunya, la làmina
d'aigua del topogràfic 1:5.000; a França i Andorra, la d'OpenStreetMap que el mateix mapa hi porta (ODbL). Només els llacs i els
embassaments: un riu es travessa per un pont.

El mapa d'aigua que hi havia abans (JRC Global Surface Water, 30 m) no veu bona part dels estanys petits ni la vora dels grans, que són
glaçats o nevats mig any: set traçats els travessaven.

Calen dos paquets que el web no fa servir enlloc més: pip install mapbox-vector-tile shapely
Ús: python scripts/aigua_rutes.py
"""
import gzip
import json
import math
import os
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import mapbox_vector_tile
from shapely import transform
from shapely.geometry import MultiPoint, box, shape
from shapely.ops import unary_union
from shapely.validation import make_valid

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = 'https://geoserveis.icgc.cat/servei/catalunya/mapa-base2/vt/%d/%d/%d.pbf'
Z = 14
R = 6378137.0
MEITAT = math.pi * R
MARGE = 1500        # m al voltant del traçat: prou per triar una altra riba
MENA = ('lake', 'reservoir', 'pond')


def mercator(la, lo):
    return math.radians(lo) * R, R * math.asinh(math.tan(math.radians(la)))


def baixa(q):
    with urllib.request.urlopen(URL % ((Z,) + q), timeout=60) as r:
        c = r.read()
    if not c:
        return []
    capa = mapbox_vector_tile.decode(gzip.decompress(c) if c[:2] == b'\x1f\x8b' else c).get('water')
    if not capa:
        return []
    mida = 2 * MEITAT / 2 ** Z
    ox, oy, k = -MEITAT + q[0] * mida, MEITAT - (q[1] + 1) * mida, mida / capa['extent']
    marc = box(ox, oy, ox + mida, oy + mida)
    return [make_valid(transform(shape(f['geometry']), lambda c: c * k + [ox, oy])).intersection(marc) for f in capa['features']
            if f['properties'].get('class') in MENA and not f['properties'].get('intermittent') and 'Polygon' in f['geometry']['type']]


def main():
    rutes = json.load(open(os.path.join(ARREL, 'dades', 'rutes', 'rutes.json'), encoding='utf-8'))['rutes']
    f = 1 / math.cos(math.radians(42.5))        # metres de Mercator per metre
    zona = unary_union([MultiPoint([mercator(m[1], m[2]) for m in r['mostres'][::4] + r['mostres'][-1:]]).buffer(MARGE * f) for r in rutes])
    mida = 2 * MEITAT / 2 ** Z
    x0, y0, x1, y1 = zona.bounds
    peces = [(x, y) for x in range(int((x0 + MEITAT) / mida), int((x1 + MEITAT) / mida) + 1) for y in range(int((MEITAT - y1) / mida), int((MEITAT - y0) / mida) + 1)
             if zona.intersects(box(-MEITAT + x * mida, MEITAT - (y + 1) * mida, -MEITAT + (x + 1) * mida, MEITAT - y * mida))]
    with ThreadPoolExecutor(6) as ex:
        trossos = [g for l in ex.map(baixa, peces) for g in l]
    g = unary_union(trossos).buffer(1).buffer(-1).simplify(3)      # ajunta els trossos de peces veïnes
    out = []
    for p in sorted(getattr(g, 'geoms', [g]), key=lambda p: p.bounds):
        if p.area * math.cos(math.radians(42.5)) ** 2 < 400 or not p.intersects(zona):     # menys de 400 m²: mitja cel·la del relleu
            continue
        out.append([[[round(math.degrees(2 * math.atan(math.exp(y / R)) - math.pi / 2), 5), round(math.degrees(x / R), 5)] for x, y in a.coords] for a in [p.exterior, *p.interiors]])
    with open(os.path.join(ARREL, 'dades', 'rutes', 'aigua.json'), 'w', encoding='utf-8') as fh:
        json.dump({'font': 'Institut Cartogràfic i Geològic de Catalunya (ICGC), mapa base vectorial, CC BY 4.0; fora de Catalunya, © OpenStreetMap contributors (ODbL)',
                   'nota': 'Llacs i embassaments a menys de %d m d\'una ruta: [[lat, lon], …] de cada vora (la primera, l\'exterior; la resta, illes).' % MARGE, 'aigua': out}, fh, ensure_ascii=False, separators=(',', ':'))
    print('%d peces, %d làmines d\'aigua' % (len(peces), len(out)))


if __name__ == '__main__':
    main()
