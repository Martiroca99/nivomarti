#!/usr/bin/env python3
"""Superfícies per franja del relleu de referència i cossos cartografiats.

Des de l'arrel del projecte, amb els fitxers de dades/relleu/fi disponibles:
  python -m pip install numpy scipy pillow pyproj 'shapely>=2.1'
  python scripts/gel_cotes.py

Llegeix els polígons que fa servir Canvis a glaceres.html i les tessel·les
locals en mode de només lectura. La superfície publicada de cada inventari
es conserva al web. Aquí es calcula l'àrea dels contorns en projecció
equivalent i es retalla cada cel·la a la vora, sense adjudicar-la sencera
pel centre. El relleu és comú a totes les dates. No és la cota antiga del gel.
"""
import argparse
import io
import json
import re
import struct
from functools import lru_cache
from itertools import combinations
from pathlib import Path

import numpy as np
from PIL import Image
from pyproj import Transformer
from scipy.ndimage import map_coordinates
import shapely as sh


ROOT = Path(__file__).resolve().parents[1]
STEP = 50
MIN_HA = 0.1
TILE = 512
WORLD = (2 ** 13) * TILE
SOURCES = {
    'GLIMS / NSIDC · IPE-CSIC (2000)': 'https://doi.org/10.7265/N5V98602',
    'RGI Consortium · RGI 6.0 (2011)': 'https://doi.org/10.7265/N5-RGI-60',
    'CryoPyr / IPE-CSIC (2023)': 'https://doi.org/10.5281/zenodo.24463239',
    'Izagirre et al. (2024)': 'https://doi.org/10.1007/s10113-024-02333-1',
    'MDT05 · IGN España / scne.es': 'https://centrodedescargas.cnig.es/CentroDescargas/',
    'CC BY 4.0 · CryoPyr, MDT05': 'https://creativecommons.org/licenses/by/4.0/',
    'RGE ALTI® · IGN France': 'https://geoservices.ign.fr/rgealti',
    'Licence Ouverte 2.0 · RGE ALTI': 'https://www.etalab.gouv.fr/licence-ouverte-open-licence/',
}


def inventory(html):
    """Extreu les matrius JSON incloent-hi els índexs afegits al final."""
    data = {}
    for key in ('sites', 'glaciers', 'rgi', 'groups', 'second', 'cryo'):
        start = re.search(r'\b' + key + r'\s*=\s*(?=\[)', html)
        items, _ = json.JSONDecoder().raw_decode(html, start.end())
        for extra in re.findall(r'\b' + key + r'\.push\((\[[\d, ]+\])\)', html):
            items.append(json.loads(extra))
        data[key] = items
    n = len(data['sites'])
    if not all(len(data[key]) == n for key in ('groups', 'second', 'cryo')):
        raise ValueError('Inventaris de mida incompatible')
    for i, site in enumerate(data['sites']):
        name, _, _, _, lat, lon, *_ = site
        east = name == 'Maladeta'
        layers = {}
        for year, source, indices in ((2000, 'glaciers', 'groups'), (2011, 'rgi', 'second')):
            rows = [data[source][j] for j in data[indices][i]]
            layers[year] = [r[2] for r in rows if not east or r[0] == 'Maladeta E']
        if data['cryo'][i]:
            layers[2023] = data['cryo'][i][4]
        yield ('Maladeta oriental' if east else name), lon, lat, layers


@lru_cache(maxsize=6)
def tile(path):
    """Mateixa codificació de la quadrícula que a scripts/relleu_fi.py."""
    data = path.read_bytes()
    step, = struct.unpack_from('<f', data)
    base = np.frombuffer(data, '<i2', count=1024, offset=4).reshape(32, 32)
    with Image.open(io.BytesIO(data[2052:])) as img:
        residual = np.asarray(img.convert('RGB'), dtype=float)[:, :, 0] - 128
    ij = (np.indices((TILE, TILE)) + .5) / 16 - .5
    return map_coordinates(base.astype(float), ij, order=1, mode='nearest') + residual * step


def elevation_bands(folder, bounds, project):
    """Genera les franges [h, h+50) de la malla de relleu de prop de 7 m."""
    west, south, east, north = bounds
    x = (np.array([west, east]) + 180) * WORLD / 360
    y = (1 - np.arcsinh(np.tan(np.radians([north, south]))) / np.pi) * WORLD / 2
    x0, x1 = np.floor(x).astype(int) + [-1, 2]
    y0, y1 = np.floor(y).astype(int) + [-1, 2]
    tx, ty = x0 // TILE, y0 // TILE
    mosaic = np.block([[tile(folder / f'13_{a}_{b}.bin')
                        for a in range(tx, (x1 - 1) // TILE + 1)]
                       for b in range(ty, (y1 - 1) // TILE + 1)])
    h = mosaic[y0 - ty * TILE:y1 - ty * TILE, x0 - tx * TILE:x1 - tx * TILE]
    if not np.all((h > 1500) & (h < 3600)):
        raise ValueError('Relleu incomplet o fora de rang')
    bands = np.floor(h / STEP).astype(int) * STEP
    # Projectem els vèrtexs compartits per les cel·les i agrupem per cota.
    lon = np.arange(x0, x1 + 1) * 360 / WORLD - 180
    lat = np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * np.arange(y0, y1 + 1) / WORLD))))
    xy = np.stack(project(*np.meshgrid(lon, lat)), axis=-1)
    cells = sh.polygons(np.stack([xy[:-1, :-1], xy[1:, :-1], xy[1:, 1:], xy[:-1, 1:]], axis=-2))
    return {int(h): sh.coverage_union_all(cells[bands == h]) for h in np.unique(bands)}


def silhouette(part, center, scale):
    """La simplificació només s'aplica al dibuix de 160 × 100, mai als càlculs."""
    geom = sh.transform(part, lambda xy: (xy - center) / [scale, -scale] + [80, 50])
    geom = geom.simplify(.85)
    # Omet els forats subpíxel només al pictograma. Si arrodonir obre un
    # coll estret, conservem més decimals en lloc de partir la silueta.
    geom = sh.Polygon(geom.exterior, [r for r in geom.interiors if sh.Polygon(r).area >= 1])
    for digits in range(5):
        rounded = sh.transform(geom, lambda xy: np.round(xy, digits))
        if rounded.is_valid:
            break
    else:
        raise ValueError('Silueta no vàlida')
    paths = []
    for ring in [rounded.exterior, *rounded.interiors]:
        paths.append('M' + ' '.join(f'{x:g},{y:g}' for x, y in ring.coords[:-1]) + 'Z')
    return ''.join(paths)


def compare(first, last, bands):
    """Només inicial, només final i comuna en hectàrees cartogràfiques."""
    zones = [first - last, last - first, first & last]
    rows = []
    for h, band in bands.items():
        areas = [round((zone & band).area / 10000, 5) for zone in zones]
        if any(areas):
            rows.append([h, *areas])
    # La suma de les franges ha de recuperar cada àrea vectorial fins a
    # l'error d'arrodoniment del fitxer (0,1 m² per casella).
    for idx, polygon in enumerate((first, last), 1):
        total = sum(row[idx] + row[3] for row in rows) * 10000
        if abs(total - polygon.area) > .11 * len(bands):
            raise ValueError('Les franges no cobreixen el perímetre sencer')
    return rows


def calculate(folder, name, lon, lat, layers):
    project = Transformer.from_crs(4326, f'+proj=laea +lat_0={lat} +lon_0={lon} +ellps=WGS84',
                                   always_xy=True).transform
    polygons = {}
    for year, rings in layers.items():
        raw = [sh.Polygon(r[0], r[1:]) for r in rings]
        if not raw or not np.all(sh.is_valid(raw)):
            raise ValueError(f'Contorn invàlid a {name} ({year})')
        polygons[year] = sh.union_all(raw)

    bands = elevation_bands(folder, sh.total_bounds(list(polygons.values())), project)
    projected = {y: sh.transform(p, project, interleaved=False) for y, p in polygons.items()}
    xmin, ymin, xmax, ymax = sh.total_bounds(list(projected.values()))
    center = [(xmin + xmax) / 2, (ymin + ymax) / 2]
    scale = max((xmax - xmin) / 152, (ymax - ymin) / 92)
    parts, shapes = {}, {}
    for y, geom in projected.items():
        # El llindar és només per al recompte de peces, no per a les franges.
        pieces = sorted((p for p in sh.get_parts(geom) if p.area >= MIN_HA * 10000),
                        key=lambda p: -p.area)
        parts[y] = [round(p.area / 10000, 4) for p in pieces]
        shapes[y] = [silhouette(p, center, scale) for p in pieces]
    pairs = {f'{a}-{b}': compare(projected[a], projected[b], bands)
             for a, b in combinations(projected, 2)}
    return dict(name=name, parts=parts, shapes=shapes, pairs=pairs)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--relleu', type=Path, default=ROOT / 'dades/relleu/fi')
    parser.add_argument('--sortida', type=Path, default=ROOT / 'dades/gel-analisi/cotes.json')
    args = parser.parse_args()
    html = (ROOT / 'glaceres.html').read_text(encoding='utf-8')
    sites = [calculate(args.relleu, *sector) for sector in inventory(html)]
    result = dict(step=STEP, minHa=MIN_HA, sources=SOURCES,
                  method='LAEA local WGS84. Relleu fix del web (~7 m). Àrees dels contorns en planta.',
                  columns=['cota inferior (m)', 'només inicial (ha)', 'només final (ha)', 'comuna (ha)'],
                  viewBox='0 0 160 100', sites=sites)
    args.sortida.parent.mkdir(parents=True, exist_ok=True)
    args.sortida.write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':'),
                                      allow_nan=False) + '\n', encoding='utf-8')
    print(f"{len(sites)} sectors, {sum(len(s['pairs']) for s in sites)} parelles")


if __name__ == '__main__':
    main()
