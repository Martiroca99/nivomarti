#!/usr/bin/env python3
"""Contorn simplificat de les altres regions, per entrar-hi des del mapa de la portada (index.html, capa «regions»).

    dades/regions.geojson           a la portada del Pirineu català: Andorra
    andorra/dades/regions.geojson   a la d'Andorra: les set zones nivoclimàtiques, per tornar

Només serveix per dibuixar i clicar (vèrtexs arrodonits a uns 100 m); els càlculs fan servir els límits de zones.geojson.
S'ha de tornar a executar només si canvien aquests límits o s'afegeix una regió. Cal shapely.
"""
import json
import os

from shapely.geometry import mapping, shape
from shapely.ops import unary_union

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# origen dels límits, destí, nom, enllaç, frase, lloc on apunta el botó (lat, lon) i si en porta. Sense botó, només el contorn, destacat
# (el lloc hi ha de ser igualment: les pàgines desades al mòbil amb el codi d'abans del 22-XII-2026 el llegeixen)
REGIONS = [
    ('andorra/dades/zones.geojson', 'dades/regions.geojson', 'Andorra', 'andorra/', "Mira la neu a Andorra", (42.652, 1.575), False),
    ('dades/zones.geojson', 'andorra/dades/regions.geojson', 'Pirineu català', './', 'Torna al Pirineu català', (42.60, 1.29), True),
]


def contorn(cami):
    with open(os.path.join(ARREL, cami), encoding='utf-8') as f:
        gs = [shape(x['geometry']).buffer(0) for x in json.load(f)['features']]
    # Tanca les escletxes entre zones veïnes abans d'unir-les, i treu els forats que en quedin
    u = unary_union([g.buffer(0.0015) for g in gs]).buffer(-0.0015).simplify(0.001)
    pols = getattr(u, 'geoms', [u])
    return [[[round(x, 4), round(y, 4)] for x, y in mapping(p)['coordinates'][0]] for p in pols if p.area > 1e-4]


for origen, desti, nom, href, frase, punt, retol in REGIONS:
    gj = {'type': 'FeatureCollection', 'features': [{
        'type': 'Feature', 'properties': {'nom': nom, 'href': href, 'frase': frase, 'punt': punt, 'retol': retol},
        'geometry': {'type': 'MultiPolygon', 'coordinates': [[a] for a in contorn(origen)]}}]}
    with open(os.path.join(ARREL, desti), 'w', encoding='utf-8') as f:
        json.dump(gj, f, ensure_ascii=False, separators=(',', ':'))
    print(desti, os.path.getsize(os.path.join(ARREL, desti)), 'bytes', [len(a[0]) for a in gj['features'][0]['geometry']['coordinates']])
