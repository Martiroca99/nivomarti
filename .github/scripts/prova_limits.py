#!/usr/bin/env python3
"""Els límits de les regions del web (Pirineu català, Andorra, Aragó, Catalunya Nord i Arieja) han d'encaixar com un trencaclosques:
cap forat ni cap encavalcament entre veïnes, ni a les zones amb què es calcula la neu ni a les línies del mapa.

    python .github/scripts/prova_limits.py            # les dades publicades
    python .github/scripts/prova_limits.py --prova    # comprova que la prova sap trobar un forat i un encavalcament

Martí, 23-XII-2026: la primera versió de l'Aragó i de França tallava la frontera en línia recta i hi deixava 138 km² sense neu.
"""
import json
import math
import os
import re
import sys

import shapely
from shapely.affinity import translate
from shapely.geometry import shape
from shapely.ops import unary_union

ARREL = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
REGIONS = {'Pirineu català': '', 'Andorra': 'andorra/', 'Aragó': 'arago/', 'Catalunya Nord i Arieja': 'catalunya-nord-arieja/', 'De Luchon a Navarra': 'luchon-navarra/'}
LAT = 42.6
MARGE = 2       # m: les coordenades es guarden amb 1 m de precisió; més estret que el doble d'això no és cap forat
ESCLETXA = 5    # m: un forat més estret que el doble d'això és mig píxel de neu
BUIT = 700      # m: mitja amplada dels buits que es busquen
# Llocs del vessant espanyol que han de ser dins de l'Aragó, també quan el buit és obert per un costat i la cerca de forats no el veu.
# La vall d'Astún, 14 km² al costat de la frontera, en va quedar fora fins al 25-XII-2026. (lat, lon)
DINS = {'Aragó': {'Astún': (42.812, -.503), 'Candanchú': (42.789, -.527), 'Formigal': (42.774, -.372), 'Panticosa': (42.722, -.283),
                  'Bujaruelo': (42.705, -.115), 'Cerler': (42.572, .545)},
        'De Luchon a Navarra': {'Superbagnères': (42.767, .577), 'Port de Balès': (42.872, .518), 'Saint-Lary (Pla d\'Adet)': (42.807, .294),
                                'Gavarnie': (42.735, -.010), 'La Mongie': (42.910, .180), 'Cauterets (Cirque du Lys)': (42.880, -.150),
                                'Gourette': (42.955, -.330), 'Artouste': (42.873, -.402), 'Le Somport': (42.797, -.527), 'Iraty': (43.036, -1.036),
                                'La Pierre-Saint-Martin': (42.977, -.755), 'Larra-Belagua': (42.950, -.800), 'Orhi': (42.985, -1.006)}}
KX, KY = 111320 * math.cos(math.radians(LAT)), 111130


def metres(g):
    return shapely.transform(g, lambda c: c * [KX, KY])


def llegeix(cami):
    with open(os.path.join(ARREL, cami), encoding='utf-8') as f:
        return json.load(f)


def polis(g):
    return [p for p in shapely.get_parts(shapely.make_valid(g)) if p.geom_type == 'Polygon' and not p.is_empty]


def on(p):
    return '%.4f, %.4f' % (p.centroid.y / KY, p.centroid.x / KX)


def problemes(regions):
    """regions: {nom: [zones]}. Forats i encavalcaments entre regions, i entre les zones d'una mateixa regió nova."""
    mal, u = [], {n: unary_union(z) for n, z in regions.items()}
    noms = list(u)
    for i, a in enumerate(noms):
        for b in noms[i + 1:]:
            for p in polis((u[a] & u[b]).buffer(-MARGE)):
                mal.append("%s i %s s'encavalquen: %.3f km² a %s" % (a, b, p.area / 1e6, on(p)))
    for n, z in regions.items():
        if n == noms[0]:
            continue        # les zones de l'ICGC es fan servir tal com són
        for i, a in enumerate(z):
            for b in z[i + 1:]:
                for p in polis((a & b).buffer(-MARGE)):
                    mal.append("%s: dues zones s'encavalquen: %.3f km² a %s" % (n, p.area / 1e6, on(p)))
    tot = unary_union(list(u.values()))
    tancat = tot.buffer(BUIT, quad_segs=4).buffer(-BUIT, quad_segs=4)
    for p in polis((tancat - tot).buffer(-ESCLETXA)):
        # Un forat de debò té veïnes a tot el voltant; l'angle on dues regions se separen, no: per un costat és obert
        vora = {n: (p.boundary & u[n].buffer(ESCLETXA + 3)).length / p.length for n in u if u[n].distance(p) < ESCLETXA + 3}
        toca = [n for n in vora if vora[n] > .15]
        if len(toca) > 1 and p.area > 500 and sum(vora.values()) > .75:
            mal.append('forat entre %s: %.3f km² a %s' % (' i '.join(toca), p.area / 1e6, on(p)))
    return mal


def llocs_fora(regions):
    return ['%s: %s hi ha de ser dins' % (n, lloc) for n, llocs in DINS.items() for lloc, (lat, lon) in llocs.items()
            if not any(z.covers(shapely.Point(lon * KX, lat * KY)) for z in regions[n])]


def linies(cami, zones):
    """Al mapa, cap tros de línia blanca pot anar al costat d'una altra ni de la taronja de les zones de la pàgina."""
    mal = []
    ls = [metres(shape(x['geometry'])) for x in llegeix(cami).get('linies', [])]
    if not ls:
        return ['%s: no hi ha cap línia' % cami]
    propi = unary_union(zones).boundary
    for i, a in enumerate(ls):
        for b in [propi] + ls[i + 1:]:
            for t in shapely.get_parts(a & b.buffer(60)):
                if t.length > 800:       # als extrems, on una línia acaba en una altra, sí que s'acosten
                    mal.append('%s: %.1f km de línia doble a %s' % (cami, t.length / 1000, on(t)))
    return mal


def compactes(cami):
    """regions_mapa.json (el que baixa el mapa de la portada) ha de dir el mateix que regions.geojson, punt per punt."""
    def punts(t):
        v, n, desp = [], 0, 0
        for c in t:
            b = ord(c) - 63
            n |= (b & 31) << desp
            desp += 5
            if b < 32:
                v.append(~(n >> 1) if n & 1 else n >> 1)
                n = desp = 0
        x, y, surt = 0, 0, []
        for i in range(0, len(v), 2):
            x, y = x + v[i], y + v[i + 1]
            surt.append([x, y])
        return surt
    enter = lambda c: [[round(x * 1e5), round(y * 1e5)] for x, y in c]   # noqa: E731
    d, m = llegeix(cami), llegeix(cami.replace('regions.geojson', 'regions_mapa.json'))
    iguals = [x['properties'] for x in d['features']] == [x['p'] for x in m['features']] \
        and [[[enter(a) for a in pol] for pol in x['geometry']['coordinates']] for x in d['features']] == [[[punts(a) for a in pol] for pol in x['g']] for x in m['features']] \
        and [[enter(t) for t in x['geometry']['coordinates']] for x in d['linies']] == [[punts(t) for t in x] for x in m['linies']]
    return [] if iguals else ['%s no coincideix amb regions_mapa.json: python scripts/contorns_regions.py --compacta' % cami]


def mapa_3d():
    """El mapa 3D ha de dibuixar la neu de totes les regions fins als seus límits, no només fins als del Pirineu català."""
    with open('neu3d.js', encoding='utf-8') as f:
        js = f.read()
    mal = ['el mapa 3D no coneix la regió %s' % n for n, c in REGIONS.items() if c and "carpeta: '%s'" % c.strip('/') not in js]
    if not re.search(r"\n\s+neu: \{[^\n]*bounds: boundsNeu", js) or not re.search(r'boundsNeu = E\.regions\.map', js):
        mal.append('el mapa 3D talla la neu als límits del Pirineu català')
    return mal


def main():
    regions = {n: [metres(shape(x['geometry'])).buffer(0) for x in llegeix(c + 'dades/zones.geojson')['features']] for n, c in REGIONS.items()}
    if '--prova' in sys.argv:
        for nom, dx, tros in (("l'Aragó 30 m cap a l'oest", -30, 'forat'), ("l'Aragó 30 m cap a l'est", 30, "s'encavalquen")):
            if not any(tros in x for x in problemes(dict(regions, **{'Aragó': [translate(g, dx) for g in regions['Aragó']]}))):
                print('::error::la prova no veu que he mogut ' + nom)
                return 1
        print('la prova troba un forat i un encavalcament de 30 m')
        return 0
    mal = problemes(regions) + llocs_fora(regions) + mapa_3d()
    for n, c in REGIONS.items():
        mal += linies(c + 'dades/regions.geojson', regions[n]) + compactes(c + 'dades/regions.geojson')
    for x in mal[:20]:
        print('::error::' + x)
    print('límits: %d regions, %d problemes' % (len(regions), len(mal)))
    return 1 if mal else 0


if __name__ == '__main__':
    sys.exit(main())
