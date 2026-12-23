#!/usr/bin/env python3
"""Contorn simplificat de les altres regions, per veure-les i entrar-hi des del mapa de la portada (index.html, capa «regions»).

    dades/regions.geojson            a la portada del Pirineu català: totes les altres regions, amb la seva neu (camp «neu»)
    <regió>/dades/regions.geojson    a la de cada regió: el Pirineu català, amb el botó per tornar, i les altres, només el contorn

Només serveix per dibuixar i clicar (vèrtexs arrodonits a uns 100 m); els càlculs fan servir els límits de zones.geojson.
S'ha de tornar a executar només si canvien aquests límits o s'afegeix una regió. Cal shapely.
"""
import json
import os

from shapely.geometry import mapping, shape
from shapely.ops import unary_union

import regions

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CAT = 'dades/zones.geojson'
# Cada regió: el lloc on aniria el botó (lat, lon; el fan servir les pàgines desades al mòbil amb el codi d'abans del 22-XII-2026)
# i on surt, a la seva pàgina, el botó «Pirineu català» (a la vora més propera, perquè es vegi)
PUNTS = {
    'andorra': ((42.652, 1.575), (42.60, 1.29)),
    'arago': ((42.62, 0.02), (42.26, 0.80)),
    'catalunya-nord-arieja': ((42.75, 1.75), (42.36, 1.2)),
}


# A l'Aragó, Catalunya cau a la vora dreta del mapa: el botó va cap a l'esquerra del lloc on apunta, perquè no es talli
PUNTA = {'arago': {'punta': '88%'}, 'catalunya-nord-arieja': {'punta': '64%'}}


def contorn(cami):
    with open(os.path.join(ARREL, cami), encoding='utf-8') as f:
        gs = [shape(x['geometry']).buffer(0) for x in json.load(f)['features']]
    # Tanca les escletxes entre zones veïnes abans d'unir-les, i treu els forats que en quedin
    u = unary_union([g.buffer(0.0015) for g in gs]).buffer(-0.0015).simplify(0.001)
    pols = getattr(u, 'geoms', [u])
    return [[[round(x, 4), round(y, 4)] for x, y in mapping(p)['coordinates'][0]] for p in pols if p.area > 1e-4]


def feature(origen, **p):
    return {'type': 'Feature', 'properties': p, 'geometry': {'type': 'MultiPolygon', 'coordinates': [[a] for a in contorn(origen)]}}


def desa(desti, features):
    with open(os.path.join(ARREL, desti), 'w', encoding='utf-8') as f:
        json.dump({'type': 'FeatureCollection', 'features': features}, f, ensure_ascii=False, separators=(',', ':'))
    print(desti, os.path.getsize(os.path.join(ARREL, desti)), 'bytes')


def altra(k, **p):
    r = regions.REGIONS[k]
    return feature(k + '/dades/zones.geojson', nom=r['nom'], href=k + '/', frase='Mira la neu ' + r['a'], punt=PUNTS[k][0], retol=False, **p)


if __name__ == '__main__':
    # «allaus»: la font oficial del perill de la regió, per al globus d'un punt (punt.js)
    desa('dades/regions.geojson', [altra(k, neu=True, allaus=r['allaus']) for k, r in regions.REGIONS.items() if not r.get('en_revisio')])
    for k in regions.REGIONS:
        torna = feature(CAT, nom='Pirineu català', href='./', frase='Torna al Pirineu català', punt=PUNTS[k][1], retol=True, **PUNTA.get(k, {}))
        desa(k + '/dades/regions.geojson', [torna] + [altra(x) for x, r in regions.REGIONS.items() if x != k and not r.get('en_revisio')])
