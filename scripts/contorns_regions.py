#!/usr/bin/env python3
"""Contorn de les altres regions, per veure-les i entrar-hi des del mapa de la portada (index.html, capa «regions»).

    dades/regions.geojson            a la portada del Pirineu català: totes les altres regions, amb la seva neu (camp «neu»)
    <regió>/dades/regions.geojson    a la de cada regió: el Pirineu català, amb el botó per tornar, i les altres, només el contorn

A cada fitxer, «features» és la forma de cada regió per tocar-la (no es pinta) i «linies», el que es dibuixa: cada frontera una sola
vegada i amb tot el detall de zones.geojson, que és amb què es calcula la neu. Ho vigila .github/scripts/prova_limits.py.
S'ha de tornar a executar només si canvien aquests límits o s'afegeix una regió. Cal shapely.
"""
import json
import os

from shapely.geometry import Polygon, shape
from shapely.ops import linemerge, unary_union

import regions

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# Cada regió: el lloc on aniria el botó (lat, lon; el fan servir les pàgines desades al mòbil amb el codi d'abans del 22-XII-2026)
# i on surt, a la seva pàgina, el botó «Pirineu català» (a la vora més propera, perquè es vegi)
PUNTS = {
    'andorra': ((42.652, 1.575), (42.60, 1.29)),
    'arago': ((42.62, 0.02), (42.26, 0.80)),
    'luchon-navarra': ((42.95, -0.10), (42.42, 0.88)),       # prou al sud perquè el botó no tapi les estacions de Luchon i de l'Aura
    'catalunya-nord-arieja': ((42.75, 1.75), (42.36, 1.2)),
}


# A l'Aragó i de Luchon a Navarra, Catalunya cau a la vora dreta del mapa: el botó va cap a l'esquerra del lloc on apunta, perquè no es talli
PUNTA = {'arago': {'punta': '88%'}, 'luchon-navarra': {'punta': '88%'}, 'catalunya-nord-arieja': {'punta': '64%'}}


# Les fronteres ja venen encaixades de zones_regions.py: aquí no se simplifiquen ni es tornen a tancar, perquè cada tros de línia
# es dibuixi una sola vegada (prova_limits.py). La forma per tocar, invisible, sí que va una mica simplificada.
JUNTS = 5e-5        # graus (uns 4 m): dues línies més juntes que això són la mateixa
ESCLETXA = 4e-4     # graus (uns 40 m)
_cossos = {}


def cos(carpeta):
    """La regió sencera, sense els buits minúsculs que hi pot haver entre les seves zones."""
    if carpeta not in _cossos:
        with open(os.path.join(ARREL, carpeta, 'dades', 'zones.geojson'), encoding='utf-8') as f:
            u = unary_union([shape(x['geometry']).buffer(0) for x in json.load(f)['features']])
        _cossos[carpeta] = unary_union([Polygon(p.exterior) for p in getattr(u, 'geoms', [u]) if p.area > 1e-6])
    return _cossos[carpeta]


def rodona(c, n=5):
    return [[round(x, n), round(y, n)] for x, y in c]


def feature(carpeta, **p):
    u = cos(carpeta).simplify(0.0002)
    return {'type': 'Feature', 'properties': p, 'geometry': {'type': 'MultiPolygon', 'coordinates': [[rodona(q.exterior.coords, 4)] for q in getattr(u, 'geoms', [u])]}}


def linies(propia, altres):
    """Les línies que es dibuixen a la pàgina de «propia» (que ja pinta la vora de les seves zones): les vores de les altres regions
    que no siguin ja dibuixades. Així, a cada frontera n'hi ha una."""
    fet, features = cos(propia).boundary, []
    for k in altres:
        vora = cos(k).boundary
        g = vora.difference(fet.buffer(JUNTS))
        g = g.difference(cos(k).buffer(ESCLETXA).buffer(-1.1 * ESCLETXA))      # les dues vores d'una escletxa entre zones no són cap frontera
        g = linemerge(g) if g.geom_type == 'MultiLineString' else g
        trossos = [t for t in getattr(g, 'geoms', [g]) if t.length > 5e-4]
        features.append({'type': 'Feature', 'properties': {'retol': k == '.'}, 'geometry': {
            'type': 'MultiLineString', 'coordinates': [rodona(t.coords) for t in trossos]}})
        fet = unary_union([fet, vora])
    return features


def desa(desti, features, linies):
    with open(os.path.join(ARREL, desti), 'w', encoding='utf-8') as f:
        json.dump({'type': 'FeatureCollection', 'features': features, 'linies': linies}, f, ensure_ascii=False, separators=(',', ':'))
    print(desti, os.path.getsize(os.path.join(ARREL, desti)), 'bytes')


def altra(k, **p):
    r = regions.REGIONS[k]
    return feature(k, nom=r['nom'], href=k + '/', frase='Mira la neu ' + r['a'], punt=PUNTS[k][0], retol=False, **p)


if __name__ == '__main__':
    fetes = [k for k, r in regions.REGIONS.items() if not r.get('en_revisio')]
    # «allaus»: la font oficial del perill de la regió, per al globus d'un punt (punt.js)
    desa('dades/regions.geojson', [altra(k, neu=True, allaus=regions.REGIONS[k]['allaus']) for k in fetes], linies('.', fetes))
    for k in regions.REGIONS:
        torna = feature('.', nom='Pirineu català', href='./', frase='Torna al Pirineu català', punt=PUNTS[k][1], retol=True, **PUNTA.get(k, {}))
        veines = [x for x in fetes if x != k]
        desa(k + '/dades/regions.geojson', [torna] + [altra(x) for x in veines], linies(k, ['.'] + veines))
