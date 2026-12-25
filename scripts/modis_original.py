"""La sèrie de MODIS tal com surt d'Earth Engine, sense la correcció de VIIRS dels hiverns (scripts/clima_viirs.py).

És en un mòdul a part, sense dependències, perquè la puguin llegir els scripts que no fan servir Earth Engine ni numpy:
el catàleg de nevades (episodis.py) per a les temporades anteriors al 2026-27, i la validació (qualitat/valida_productes.py).
"""
import json
import os

DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'dades', 'clima', 'viirs')


def original(t):
    """La temporada t (dades/clima/temporada_AAAA.json) sense corregir. Si no està corregida, la torna igual."""
    if not t or not (t.get('modis') or {}).get('correccio'):
        return t
    with open(os.path.join(DIR, '%d.json' % t['temporada']), encoding='utf-8') as fh:
        o = json.load(fh)['original']
    zones = {z: dict(v, **o['zones'][z]) for z, v in t['modis']['zones'].items()}
    m = {k: v for k, v in t['modis'].items() if k != 'correccio'}
    return dict(t, modis=dict(m, clar=o['clar'], zones=zones))
