#!/usr/bin/env python3
"""Límits de les zones de l'Aragó i de la Catalunya Nord i l'Arieja: <regió>/dades/zones.geojson.

Font: EAWS Regions (European Avalanche Warning Services, https://gitlab.com/eaws/eaws-regions, llicència CC0), els límits que
fan servir els butlletins d'allaus oficials:
  · Aragó: les quatre zones comarcals del butlletí fins al 2025. El butlletí nou del Govern d'Aragó en té vint de més petites;
    aquí es mantenen les quatre perquè s'assemblen en mida a les set del Pirineu català.
  · Catalunya Nord i Arieja: els cinc massissos de Météo-France, amb els límits vigents des de l'1-XI-2026.

Els trossos que se superposen amb una altra regió del web (uns pocs km² a la carena) es treuen, perquè cap neu no compti dos cops.
Només s'ha de tornar a executar si canvien els límits. Cal shapely i una còpia del repositori d'EAWS:

    git clone --depth 1 https://gitlab.com/eaws/eaws-regions.git /tmp/eaws && python scripts/zones_regions.py /tmp/eaws
"""
import json
import os
import sys

from shapely import set_precision
from shapely.geometry import mapping, shape
from shapely.ops import unary_union

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ZONES = {
    'catalunya-nord-arieja': ('FR', '2026-11-01', {'FR-69': 'Coserans', 'FR-70': 'Alta Arieja', 'FR-72': 'Orlu - Sant Bartomeu',
                                                   'FR-73': 'Capcir - Pimorent', 'FR-74': 'Cerdanya - Canigó'}),
    'arago': ('ES', None, {'ES-JA': 'Jacetània', 'ES-GA': 'Alt Gàllego', 'ES-SO': 'Sobrarb', 'ES-RI': 'Ribagorça'}),
}
MIN_TROS = 5e-5     # graus² (uns 0,5 km²): els trossets més petits que queden de retallar no són de cap zona


def zones_del_web(carpeta):
    with open(os.path.join(ARREL, carpeta, 'dades', 'zones.geojson'), encoding='utf-8') as f:
        return [shape(x['geometry']).buffer(0) for x in json.load(f)['features']]


def main(eaws):
    def llegeix(pais):
        with open(os.path.join(eaws, 'public/micro-regions/%s_micro-regions.geojson.json' % pais), encoding='utf-8') as f:
            return json.load(f)['features']
    # Tots els massissos francesos, també els que no són del web: a la carena, mana el límit francès (és el més recent)
    franca = [shape(x['geometry']).buffer(0) for x in llegeix('FR') if x['properties'].get('start_date')]
    ocupat = unary_union(zones_del_web('.') + zones_del_web('andorra'))
    for carpeta, (pais, inici, noms) in ZONES.items():
        fora = ocupat if pais == 'FR' else unary_union([ocupat] + franca)
        trets = {x['properties']['id']: shape(x['geometry']).buffer(0) for x in llegeix(pais)
                 if x['properties']['id'] in noms and x['properties'].get('start_date') == inici}
        fets, features = [], []
        for codi, nom in noms.items():
            g = set_precision(trets[codi].difference(unary_union([fora] + fets)), 1e-5)
            pols = [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon' and p.area > MIN_TROS]
            fets.append(unary_union(pols))
            features.append({'type': 'Feature', 'properties': {'nom': nom, 'codi': codi}, 'geometry': {
                'type': 'MultiPolygon', 'coordinates': [mapping(p)['coordinates'] for p in pols]}})
        desti = os.path.join(ARREL, carpeta, 'dades', 'zones.geojson')
        os.makedirs(os.path.dirname(desti), exist_ok=True)
        with open(desti, 'w', encoding='utf-8') as f:
            json.dump({'type': 'FeatureCollection', 'features': features}, f, ensure_ascii=False, separators=(',', ':'))
        print(desti, os.path.getsize(desti), 'bytes')


if __name__ == '__main__':
    main(sys.argv[1])
