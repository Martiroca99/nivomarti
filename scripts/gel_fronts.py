#!/usr/bin/env python3
"""Desplaçament horitzontal del límit inferior del gel sobre el perfil A–B.

Ús des de l'arrel del web: python scripts/gel_fronts.py [--check]
Requereix Python >= 3.10, Shapely >= 2.1, pyproj >= 3.5 i NumPy.
Llegeix les mateixes geometries de glaceres.html que la vista Canvis i els
perfils de dades/gel-seccio/perfils.json. No modifica cap dada d'entrada.

Fonts de la cartografia
  2000 GLIMS          https://doi.org/10.7265/N5V98602
  2011 RGI 6.0        https://doi.org/10.7265/N5-RGI-60
  2023 CryoPyr        https://doi.org/10.5281/zenodo.24463239
       Izagirre et al. (2024), https://doi.org/10.1007/s10113-024-02333-1
       CC BY 4.0, https://creativecommons.org/licenses/by/4.0/
Perfils A–B de La neu en xifres, amb el relleu de referència
  MDT05, IGN España, scne.es, CC BY 4.0, https://centrodedescargas.cnig.es/
  RGE ALTI, IGN France, Licence Ouverte 2.0, https://geoservices.ign.fr/rgealti

L'eix és una secció del relleu fixa, no una línia de flux mesurada. La darrera
sortida del gel en direcció a B identifica el límit local aigües avall, fins
i tot en una secció amb buits o amb dos pisos. Les distàncies estan en planta.
La diferència és positiva cap a A. Es repeteix el càlcul en dues paral·leles a
10 m per banda. El rang indica sensibilitat lateral, no un interval de confiança.

Controls cartogràfics propis, sense validació de camp: només es parla de
retrocés estimat sobre l'eix en llengües identificades en revisar els mapes,
amb direcció, pendent, contorns terminals i coherència lateral compatibles.
Els llindars prudencials següents són filtres de presentació, no la precisió
dels inventaris. Ni una diferència cap a B ni dos límits coincidents proven
un avanç o estabilitat. Els mètodes, la neu estacional i la delimitació de
cada inventari poden alterar les distàncies.
"""
import argparse
from collections import Counter
import json
from pathlib import Path
import re

import numpy as np
from pyproj import Transformer
from shapely import LineString, Point, Polygon, get_parts, transform, union_all


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'dades/gel-analisi/fronts.json'
PERIODS = [(2000, 2023), (2011, 2023), (2000, 2011)]
BEARING = {'E': 90, 'N': 0, 'NE': 45, 'NNE': 22.5, 'NNO': -22.5, 'NO': -45}

# Revisió visual de les interseccions i els límits sobre els perfils actuals.
# Mont Perdut i Oulettes, només el cos inferior. Maladeta, només l'oriental.
# A la resta es conserva la mesura local amb reserves, en particular si
# l'eix talla un marge lateral o un apèndix estret (p. ex. Arcouzan).
REVIEWED = {
    'Aneto', 'Mont Perdut', 'Ossoue', 'Maladeta', 'Gabiétous', 'Taillon',
    'Oulettes de Gaube', 'Pailla Est', 'La Múnia', 'Petit Vignemale',
}


def inventory(html):
    """Llegeix només les matrius JSON, sense executar codi del web."""
    tables = {}
    for key in ('sites', 'glaciers', 'groups', 'rgi', 'second', 'cryo'):
        start = re.search(r'\b' + key + r'\s*=\s*(?=\[)', html)
        if not start:
            raise ValueError(f'Falta {key}')
        values, _ = json.JSONDecoder().raw_decode(html[start.end():])
        for extra in re.findall(r'\b' + key + r'\.push\((\[[\d, ]+\])\)', html):
            values.append(json.loads(extra))
        tables[key] = values
    return tables


def layers(db, i):
    def older(rows, groups):
        for j in db[groups][i]:
            name, _, polygon = db[rows][j]
            if i != 3 or name == 'Maladeta E':
                yield polygon

    yield 2000, list(older('glaciers', 'groups'))
    yield 2011, list(older('rgi', 'second'))
    if db['cryo'][i]:
        yield 2023, db['cryo'][i][4]


def intervals(ice, line, u):
    """Trams continus sobre la línia ordenats per distància projectada des d'A."""
    spans = []
    for part in get_parts(ice.intersection(line)):
        if part.length > 0:
            s = np.asarray(part.coords) @ u
            spans.append((float(s.min()), float(s.max())))
    return sorted(spans)


def status(name, angle_error, check, pairs, values):
    """Calen trams terminals compartits, no simples coincidències laterals."""
    if len(values) != 3 or angle_error > 30.1:
        return 'uncertain'
    # L'eix central ha de compartir almenys 50 m continus als trams finals.
    # A les dues paral·leles es comprova el mateix cos i el solapament
    # dins d'aquest cos, tot admetent petites entrades laterals de la vora.
    (a, b), (c, d) = pairs[0][0][-1], pairs[0][1][-1]
    if min(b, d) - max(a, c) < 50:
        return 'uncertain'
    for left, right in pairs[1:]:
        shared = max(min(b, d) - max(a, c) for a, b in left for c, d in right)
        if shared < 50:
            return 'uncertain'
    # En cadascuna de les tres línies, mateix signe i almenys 20 m de canvi.
    # L'amplitud del rang no pot superar la meitat del canvi central.
    if max(values) - min(values) > .5 * abs(values[0]):
        return 'uncertain'
    if max(values) <= -20:
        return 'shift'  # Límit més avall, sense inferència glaciològica.
    if min(values) >= 20 and name in REVIEWED and all(check):
        return 'retreat'
    return 'uncertain'


def sector(db, i, p):
    name, _, _, aspect, *_ = db['sites'][i]
    if p['name'] != name:
        raise ValueError(f'Perfil incorrecte {name}')
    # Projecció azimutal equidistant centrada a A sobre l'el·lipsoide WGS84.
    lon, lat = p['a']
    tf = Transformer.from_crs(4326, f'+proj=aeqd +ellps=WGS84 +lat_0={lat} +lon_0={lon}',
                              always_xy=True)
    b = np.array(tf.transform(*p['b']))
    length = np.linalg.norm(b)
    if abs(length - p['length']) > 1:
        raise ValueError(f'Longitud A–B incoherent {name}')
    u = b / length
    v = np.array([-u[1], u[0]])
    angle_error = abs(np.degrees(np.arctan2(*u)) - BEARING[aspect])
    relief = np.linspace(0, length, len(p['elevation']))

    def height(s):
        return np.interp(s, relief, p['elevation'])

    def point(s):
        return [round(x, 7) for x in tf.transform(*(s*u), direction='INVERSE')]

    final, check = {}, {}
    for y, polygons in layers(db, i):
        parts = [transform(Polygon(q[0], q[1:]), tf.transform,
                           interleaved=False).buffer(0) for q in polygons]
        ice = union_all(parts)
        tracks = []
        for offset in (0, -10, 10):
            # Prolongació de control per descartar coincidències a l'extrem.
            axis = LineString([offset*v - 100*u, offset*v + b + 100*u])
            spans = intervals(ice, axis, u)
            if offset == 0:
                ref = p['stretches'][str(y)]
                if (not spans or spans[-1][1] >= length or spans[0][0] <= 0 or
                        abs(spans[-1][1] - ref[-1][1]) > 1 or
                        abs(sum(z-a for a, z in spans) - sum(z-a for a, z in ref)) > 3):
                    raise ValueError(f'Intersecció inconsistent {name} {y}')
                start, end = spans[-1]
                body = next(g for g in get_parts(ice) if g.covers(Point((start + end)/2*u)))
            local = intervals(body, axis, u)
            # La sortida més allunyada en direcció a B ha de pertànyer al
            # mateix cos a totes tres línies. Si no, descartem el rang.
            tracks.append(local if local and abs(spans[-1][1] - local[-1][1]) < .01 else None)
        final[y] = tracks
        limits = np.asarray(body.exterior.coords) @ u
        # El límit ha de ser al cinquè inferior longitudinal del mateix cos.
        # Desnivell de 10 m o més, sense contrapendent final de 50 m.
        check[y] = (end >= limits.min() + .80 * np.ptp(limits) and
                    height(start) - height(end) >= 10 and height(end-50) > height(end))

    results = []
    for y0, y1 in PERIODS:
        if y0 not in final or y1 not in final:
            results.append(None)
            continue
        tracks = [(a, b) for a, b in zip(final[y0], final[y1]) if a and b]
        values = [a[-1][1] - b[-1][1] for a, b in tracks]
        m = round(values[0])
        spread = [round(min(values)), round(max(values))] if len(values) == 3 else None
        flag = status(name, angle_error, (check[y0], check[y1]), tracks, values)
        results.append({'m': m, 'from': point(final[y0][0][-1][1]), 'to': point(final[y1][0][-1][1]),
                        'status': flag, 'spread': spread})
    return {'name': name, 'a': p['a'], 'b': p['b'], 'pairs': results}


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--check', action='store_true', help='Comprova la versió publicada')
    args = parser.parse_args()
    db = inventory((ROOT / 'glaceres.html').read_text(encoding='utf-8'))
    profiles = json.loads((ROOT / 'dades/gel-seccio/perfils.json').read_text(encoding='utf-8'))
    if len(profiles) != len(db['sites']):
        raise ValueError('Falten perfils A–B')
    results = [sector(db, i, p) for i, p in enumerate(profiles)]
    counts = Counter(q['status'] for r in results for q in r['pairs'] if q)
    print(f'{len(results)} sectors, {sum(counts.values())} comparacions', dict(counts))
    if args.check:
        if results != json.loads(OUT.read_text(encoding='utf-8')):
            raise SystemExit('Cal revisar les dades del front.')
    else:
        OUT.parent.mkdir(exist_ok=True, parents=True)
        OUT.write_text(json.dumps(results, ensure_ascii=False, separators=(',', ':')) + '\n',
                       encoding='utf-8')


if __name__ == '__main__':
    main()
