#!/usr/bin/env python3
"""
Límits dels parcs del Pirineu català: dades/parcs.geojson. S'executa a mà, només si canvien els límits.

Font: Institut Cartogràfic i Geològic de Catalunya (ICGC), ContextMaps, capa «park» de les tessel·les vectorials
contextmaps-admpt_v2 (CC BY 4.0), zoom 10 (una unitat de la tessel·la són ~7 m sobre el terreny). Es baixen les tessel·les,
s'ajunten els trossos de cada parc i se simplifiquen a 10 m (el píxel de neu fa 20 m).

Calen dos paquets que el web no fa servir enlloc més: pip install mapbox-vector-tile shapely
Ús: python scripts/parcs_limits.py
"""
import gzip
import json
import math
import os
import urllib.request

import mapbox_vector_tile
from shapely import transform
from shapely.geometry import box, mapping, shape
from shapely.ops import unary_union
from shapely.validation import make_valid

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = 'https://geoserveis.icgc.cat/servei/catalunya/contextmaps-admpt_v2/vt/%d/%d/%d.pbf'
Z = 10
R = 6378137.0
MEITAT = math.pi * R
CAIXA = (42.0, 0.6, 42.95, 2.5)     # sud, oest, nord, est
# id, classe i text que ha de contenir el nom a la capa de l'ICGC
PARCS = [('aiguestortes', 'pnac', 'Aigüestortes', "Parc Nacional d'Aigüestortes i Estany de Sant Maurici"),
         ('aiguestortes-periferica', 'zpnac', 'perifèrica', "Zona perifèrica del Parc Nacional d'Aigüestortes"),
         ('alt-pirineu', 'pnat', 'Alt Pirineu', "Parc Natural de l'Alt Pirineu"),
         ('cadi-moixero', 'pnat', 'Cadí', 'Parc Natural del Cadí-Moixeró'),
         ('ter-freser', 'pnat', 'Ter i del Freser', 'Parc Natural de les Capçaleres del Ter i del Freser'),
         ('pedraforca', 'pnin', 'Pedraforca', 'Paratge Natural del Massís del Pedraforca')]


def tessela(lat, lon):
    n = 2 ** Z
    r = math.radians(lat)
    return int((lon + 180) / 360 * n), int((1 - math.asinh(math.tan(r)) / math.pi) / 2 * n)


def geografiques(p):
    out = p.copy()
    for i, (x, y) in enumerate(p):
        out[i] = (round(math.degrees(x / R), 5), round(math.degrees(2 * math.atan(math.exp(y / R)) - math.pi / 2), 5))
    return out


def main():
    s, w, n, e = CAIXA
    (x0, y0), (x1, y1) = tessela(n, w), tessela(s, e)
    mida = 2 * MEITAT / 2 ** Z
    trossos = {p[0]: [] for p in PARCS}
    for x in range(x0, x1 + 1):
        for y in range(y0, y1 + 1):
            with urllib.request.urlopen(URL % (Z, x, y), timeout=60) as resp:
                cos = resp.read()
            capa = mapbox_vector_tile.decode(gzip.decompress(cos) if cos[:2] == b'\x1f\x8b' else cos).get('park')
            if not capa:
                continue
            ox, oy, k = -MEITAT + x * mida, MEITAT - (y + 1) * mida, mida / capa['extent']
            marc = box(ox, oy, ox + mida, oy + mida)
            for f in capa['features']:
                nom, cl = f['properties'].get('name') or '', f['properties'].get('class')
                for pid, classe, text, _ in PARCS:
                    if cl == classe and text in nom:
                        g = transform(shape(f['geometry']), lambda c: c * k + [ox, oy])
                        trossos[pid].append(make_valid(g).intersection(marc))
    feats = []
    for pid, _, _, nom in PARCS:
        if not trossos[pid]:
            raise SystemExit('No s\'ha trobat «%s» a la capa de l\'ICGC.' % nom)
        g = unary_union(trossos[pid]).buffer(2).buffer(-2).simplify(14)     # 14 m de Mercator = ~10 m a 42,5° N
        cos2 = math.cos(2 * math.atan(math.exp(g.centroid.y / R)) - math.pi / 2) ** 2
        feats.append({'type': 'Feature', 'properties': {'id': pid, 'nom': nom, 'km2': round(g.area * cos2 / 1e6, 1)}, 'geometry': mapping(transform(g, geografiques))})
        print('%s: %.1f km²' % (nom, feats[-1]['properties']['km2']))
    out = {'type': 'FeatureCollection', 'font': 'Institut Cartogràfic i Geològic de Catalunya (ICGC), ContextMaps, CC BY 4.0', 'features': feats}
    with open(os.path.join(ARREL, 'dades', 'parcs.geojson'), 'w', encoding='utf-8') as fh:
        json.dump(out, fh, ensure_ascii=False, separators=(',', ':'))


if __name__ == '__main__':
    main()
