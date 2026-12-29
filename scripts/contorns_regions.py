#!/usr/bin/env python3
"""Contorn de les altres regions, per veure-les i entrar-hi des del mapa de la portada (index.html, capa «regions»).

    dades/regions.geojson            a la portada del Pirineu català: totes les altres regions, amb la seva neu (camp «neu»)
    <regió>/dades/regions.geojson    a la de cada regió: el Pirineu català i les altres, també amb la seva neu
    .../dades/regions_mapa.json      el mateix, punt per punt, amb les coordenades escrites com a diferències: pesa la meitat i és el que
                                     baixa el mapa (comu.js regionsMapa el desfà). El .geojson el llegeixen les altres pàgines i el 3D

A cada fitxer, «features» és la forma de cada regió per tocar-la (no es pinta) i «linies», el que es dibuixa: cada frontera una sola
vegada i amb tot el detall de zones.geojson, que és amb què es calcula la neu. Ho vigila .github/scripts/prova_limits.py.
S'ha de tornar a executar només si canvien aquests límits o s'afegeix una regió. Cal shapely.

    python scripts/contorns_regions.py               tot
    python scripts/contorns_regions.py --compacta    només els regions_mapa.json, a partir dels .geojson que ja hi ha (sense shapely)
"""
import json
import os
import sys

if '--compacta' not in sys.argv:
    from shapely.geometry import Polygon, shape
    from shapely.ops import linemerge, unary_union

import regions

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# El lloc on aniria un botó a cada regió (lat, lon). El mapa ja no en porta cap: «punt» i «retol» només els llegeixen les pàgines
# desades al mòbil amb el codi d'abans del 26-XII-2026, que sense «retol: false» el tornarien a dibuixar
PUNTS = {
    '.': (42.60, 1.29),
    'andorra': (42.652, 1.575),
    'arago': (42.62, 0.02),
    'luchon-navarra': (42.95, -0.10),
    'catalunya-nord-arieja': (42.75, 1.75),
}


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
        features.append({'type': 'Feature', 'properties': {'retol': False}, 'geometry': {
            'type': 'MultiLineString', 'coordinates': [rodona(t.coords) for t in trossos]}})
        fet = unary_union([fet, vora])
    return features


K = 100000      # 5 decimals (un metre): els que porten els .geojson


def tira(c):
    """Un tros de línia en una cadena: cada coordenada, la diferència amb l'anterior, en base 32 (l'algorisme «polyline» de Google)."""
    o, ant = [], (0, 0)
    for x, y in c:
        p = (round(x * K), round(y * K))
        for v in (p[0] - ant[0], p[1] - ant[1]):
            v = ~(v << 1) if v < 0 else v << 1
            while v >= 32:
                o.append(chr((32 | (v & 31)) + 63))
                v >>= 5
            o.append(chr(v + 63))
        ant = p
    return ''.join(o)


def compacta(cami):
    """regions_mapa.json a partir del .geojson: {'features': [{'p': propietats, 'g': [[anell...]...]}], 'linies': [[tros...]...]}"""
    with open(os.path.join(ARREL, cami), encoding='utf-8') as f:
        d = json.load(f)
    surt = {'features': [{'p': x['properties'], 'g': [[tira(a) for a in pol] for pol in x['geometry']['coordinates']]} for x in d['features']],
            'linies': [[tira(t) for t in x['geometry']['coordinates']] for x in d['linies']]}
    desti = os.path.join(ARREL, cami.replace('regions.geojson', 'regions_mapa.json'))
    with open(desti, 'w', encoding='utf-8') as f:
        json.dump(surt, f, ensure_ascii=False, separators=(',', ':'))
    print(os.path.relpath(desti, ARREL), os.path.getsize(desti), 'bytes')


def desa(desti, features, linies):
    with open(os.path.join(ARREL, desti), 'w', encoding='utf-8') as f:
        json.dump({'type': 'FeatureCollection', 'features': features, 'linies': linies}, f, ensure_ascii=False, separators=(',', ':'))
    print(desti, os.path.getsize(os.path.join(ARREL, desti)), 'bytes')
    compacta(desti)


def altra(k, **p):
    r = regions.REGIONS[k]
    return feature(k, nom=r['nom'], href=k + '/', frase='Mira la neu ' + r['a'], punt=PUNTS[k], retol=False, neu=True, allaus=r['allaus'], **p)


if __name__ == '__main__':
    if '--compacta' in sys.argv:
        for k in ['.'] + list(regions.REGIONS):
            compacta(os.path.normpath(os.path.join(k, 'dades', 'regions.geojson')))
        sys.exit()
    fetes = [k for k, r in regions.REGIONS.items() if not r.get('en_revisio')]
    # «allaus»: la font oficial del perill de la regió, per al globus d'un punt. El Pirineu català no en porta: punt.js hi posa l'ICGC
    desa('dades/regions.geojson', [altra(k) for k in fetes], linies('.', fetes))
    for k in regions.REGIONS:
        torna = feature('.', nom='Pirineu català', href='./', frase='Torna al Pirineu català', punt=PUNTS['.'], retol=False, neu=True)
        veines = [x for x in fetes if x != k]
        desa(k + '/dades/regions.geojson', [torna] + [altra(x) for x in veines], linies(k, ['.'] + veines))
