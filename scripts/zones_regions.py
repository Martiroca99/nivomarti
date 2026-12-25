#!/usr/bin/env python3
"""Límits de les zones de les altres regions (Andorra, l'Aragó, la Catalunya Nord i l'Arieja, i de Luchon a Navarra):
<regió>/dades/zones.geojson.

Les zones del Pirineu català (dades/zones.geojson, ICGC) no es toquen mai: les altres regions s'hi ajusten vèrtex a vèrtex, de manera
que a cada frontera hi ha una sola línia, sense forats ni encavalcaments (ho vigila .github/scripts/prova_limits.py).

Fonts:
  · Fronteres (França, Aragó, parròquies d'Andorra): Overture Maps, amb els límits administratius d'OpenStreetMap (ODbL). A la vora
    de Catalunya, la diferència mediana amb el límit oficial de l'ICGC 1:50.000 és de 6 m.
  · Repartiment en zones: EAWS Regions (European Avalanche Warning Services, https://gitlab.com/eaws/eaws-regions, llicència CC0), els
    límits dels butlletins d'allaus oficials:
      - Aragó: les quatre zones comarcals del butlletí fins al 2025. El butlletí nou del Govern d'Aragó en té vint de més petites;
        aquí es mantenen les quatre perquè s'assemblen en mida a les set del Pirineu català.
      - Catalunya Nord i Arieja: els cinc massissos de Météo-France, amb els límits vigents des de l'1-XI-2026.
      - De Luchon a Navarra: els altres cinc massissos de Météo-France i la zona de Navarra (AEMET).

Els polígons d'EAWS tallen la frontera en línia recta: tal com són, deixaven fora 62 km² de França i 76 de l'Aragó. Per això:
  1. cada zona s'estén fins a la frontera (el terreny que queda entre la zona i la frontera, fins a 3 km), i perd el que en surt;
  2. se'n treu el que ja és d'una zona del Pirineu català;
  3. els trossets que queden entre la frontera i la línia simplificada de les zones catalanes (uns 6 km² en total) són de la zona
     veïna que hi té més vora.
Llívia queda dins del massís Capcir - Pimorent, com als límits d'EAWS: cap zona de l'ICGC no la cobreix.

Una regió nova s'afegeix amb «--afegeix»: les que ja estan publicades no es toquen (canviar-les voldria dir refer-ne totes les capes)
i la nova s'hi ajusta igual que totes s'ajusten a les zones catalanes.

Només s'ha de tornar a executar si canvien els límits; després, contorns_regions.py i tornar a calcular la neu de les tres regions
(neu_regio.py REGIÓ --refes), perquè les xifres depenen dels límits. Cal shapely, pyproj, pyarrow i una còpia d'EAWS:

    git clone --depth 1 https://gitlab.com/eaws/eaws-regions.git /tmp/eaws && python scripts/zones_regions.py /tmp/eaws [VERSIÓ_OVERTURE]
    python scripts/zones_regions.py /tmp/eaws --afegeix luchon-navarra      # només aquesta, sense tocar les altres
"""
import json
import os
import sys

import numpy as np
import pyproj
import shapely
from shapely.geometry import box, mapping, shape
from shapely.ops import unary_union

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OVERTURE = '2026-12-16.0'
FR, ES, AD, OEST = 'catalunya-nord-arieja', 'arago', 'andorra', 'luchon-navarra'
ZONES = {
    FR: ('FR', '2026-11-01', {'FR-69': 'Coserans', 'FR-70': 'Alta Arieja', 'FR-72': 'Orlu - Sant Bartomeu',
                              'FR-73': 'Capcir - Pimorent', 'FR-74': 'Cerdanya - Canigó'}),
    ES: ('ES', None, {'ES-JA': 'Jacetània', 'ES-GA': 'Alt Gàllego', 'ES-SO': 'Sobrarb', 'ES-RI': 'Ribagorça'}),
}
FONT = {AD: "© OpenStreetMap (ODbL), via Overture Maps; límits no oficials, ajustats a les zones de l'ICGC",
        ES: "EAWS Regions (CC0), fins a la frontera d'OpenStreetMap (ODbL), via Overture Maps; ajustats a les zones de l'ICGC"}
FONT[FR] = FONT[ES]
# Regió a cavall de la frontera: de cada estat, el territori i les zones
AFEGIDES = {OEST: (('France', 'country', 'FR', '2026-11-01', {'FR-68': 'Luchon', 'FR-67': 'Aura - Louron', 'FR-66': 'Alta Bigorra',
                                                             'FR-65': 'Aspa - Ossau', 'FR-64': 'País Basc Nord'}),
                   ('Navarra / Nafarroa', 'region', 'ES', None, {'ES-NA': 'Navarra'}))}
FONT[OEST] = "EAWS Regions (CC0), fins a la frontera d'OpenStreetMap (ODbL), via Overture Maps; ajustats a les regions veïnes"
UTM = 25831
SIMPLE = 6          # m: detall de les fronteres (un píxel de la neu en fa 20)
# m: mitja amplada del que es pot omplir entre una zona d'EAWS i la frontera. A l'Aragó cal més: a la vall d'Astún, la zona d'EAWS
# acaba massa avall i amb 1.500 m en quedaven fora 14 km². Amb 3.500 m ja s'hi afegia terreny que no toca.
FINS_FRONTERA = {ES: 2500, FR: 1500, OEST: 2500}
RESIDU = 700        # m: el mateix entre regions veïnes, un cop ajustades a la frontera
_anada = pyproj.Transformer.from_crs(4326, UTM, always_xy=True).transform
_tornada = pyproj.Transformer.from_crs(UTM, 4326, always_xy=True).transform


def projecta(g, f):
    return shapely.transform(g, lambda c: np.column_stack(f(c[:, 0], c[:, 1])))


def polis(g):
    return [p for p in shapely.get_parts(shapely.make_valid(g)) if p.geom_type == 'Polygon']


def net(g):
    return unary_union([p for x in shapely.get_parts(shapely.make_valid(g)) for p in polis(x)])


def tanca(g, r):
    return g.buffer(r, quad_segs=4).buffer(-r, quad_segs=4)


def overture(versio):
    """{(nom, tipus): geometria en UTM} dels límits administratius terrestres de la zona."""
    import pyarrow.compute as pc
    import pyarrow.dataset as ds
    import pyarrow.fs as fs
    proxy, ca = os.environ.get('HTTPS_PROXY'), os.environ.get('SSL_CERT_FILE')
    s3 = fs.S3FileSystem(anonymous=True, region='us-west-2', **({'proxy_options': proxy} if proxy else {}), **({'tls_ca_file_path': ca} if ca else {}))
    d = ds.dataset('overturemaps-us-west-2/release/%s/theme=divisions/type=division_area/' % versio, filesystem=s3, format='parquet')
    b = lambda k: pc.field('bbox', k)
    t = d.to_table(columns=['names', 'subtype', 'class', 'geometry'], filter=(b('xmin') < 2.7) & (b('xmax') > -1.4) & (b('ymin') < 43.3) & (
        b('ymax') > 42.0) & pc.field('subtype').isin(['country', 'region']) & (pc.field('class') == 'land'))
    finestra = box(50000, 4640000, 560000, 4820000)
    return {(r['names']['primary'], r['subtype']): net(projecta(shapely.from_wkb(r['geometry']), _anada) & finestra)
            for r in t.to_pylist() if r['names']['primary'] in ('France', 'España', 'Aragón', 'Navarra / Nafarroa', 'Catalunya') + tuple(PARROQUIES)}


def sense_punxes(g, cat, ample=35):
    """Treu les punxes de menys de 50 m d'ample: són escletxes entre dues zones catalanes, i al mapa semblaven una línia solta."""
    obert = g.buffer(-ample, join_style='mitre').buffer(ample * 1.02, join_style='mitre', mitre_limit=8)
    return net(g - unary_union([p for p in polis(g - obert) if p.length > 400 and p.area / p.length < 25
                               and (p.boundary & cat.buffer(3)).length > .7 * p.length]).buffer(.5))


def zones_del_web(carpeta):
    with open(os.path.join(ARREL, carpeta, 'dades', 'zones.geojson'), encoding='utf-8') as f:
        return json.load(f)['features']


PARROQUIES = [x['properties']['nom'] for x in zones_del_web(AD)]


def uneix(g):
    try:
        return unary_union(g)
    except shapely.errors.GEOSException:        # cel·les de Voronoi quasi degenerades: s'engreixen 5 mm
        return unary_union(shapely.buffer(g, .005, quad_segs=1))


def reparteix(g, zones, amplada=1500):
    """Parteix g entre les zones: cada punt, a la zona més propera."""
    noms = [k for k in zones if zones[k].distance(g) < 2 * amplada]
    if len(noms) == 1:
        return {noms[0]: g}
    punts = [shapely.get_coordinates(shapely.segmentize(zones[k].boundary & g.buffer(2 * amplada), 40)) for k in noms]
    de = np.repeat(np.arange(len(noms)), [len(p) for p in punts])
    punts = np.vstack(punts)
    _, un = np.unique(punts.round(2), axis=0, return_index=True)
    punts, de = punts[un], de[un]
    celles = shapely.get_parts(shapely.voronoi_polygons(shapely.MultiPoint(punts), extend_to=g))
    c, p = shapely.STRtree(shapely.points(punts)).query(celles, predicate='contains')
    trossos = {k: net(uneix(celles[c[de[p] == i]]) & g) for i, k in enumerate(noms) if (de[p] == i).any()}
    return {k: x for k, x in trossos.items() if not x.is_empty}


def fins_a_la_frontera(zones, territori, altra_banda, amplada, cues=None):
    """Afegeix a les zones el terreny del seu territori que queda entre elles i la frontera. Torna els km² afegits."""
    u = unary_union(list(zones.values()))
    tot = u | altra_banda
    g = net((tanca(tot, amplada) - tot) & territori)
    if cues:        # on la zona i la frontera se separen, el tancament hi deixa una cua estreta que no és de la zona
        g = net(g & u.convex_hull.buffer(cues))
    g = unary_union([p for p in polis(g) if p.distance(altra_banda) < 1 and p.distance(u) < 1 and p.area > 1])
    for k, x in reparteix(g, zones, amplada).items():
        zones[k] = net(zones[k] | x)
    return g.area / 1e6


def omple_residus(grups, cat):
    """Els trossets entre regions veïnes, a la regió (mai la catalana) que hi té més vora."""
    for r in (RESIDU, 300, 100, 30):
        cossos = {n: unary_union(list(z.values())) for n, z in grups.items()}
        tot = unary_union([cat] + list(cossos.values()))
        trets = {}
        for p in polis(tanca(tot, r) - tot):
            toca = [n for n in cossos if cossos[n].distance(p) < .5]
            if p.area < .5 or not toca or (len(toca) == 1 and cat.distance(p) > .5):
                continue
            trets.setdefault(max(toca, key=lambda n: (cossos[n].buffer(.5) & p.boundary).length), []).append(p)
        for n, l in trets.items():
            for k, x in reparteix(unary_union(l), grups[n]).items():
                grups[n][k] = net(grups[n][k] | x)


def zones_eaws(eaws, pais, inici):
    with open(os.path.join(eaws, 'public/micro-regions/%s_micro-regions.geojson.json' % pais), encoding='utf-8') as f:
        return {x['properties']['id']: net(projecta(shape(x['geometry']), _anada)) for x in json.load(f)['features'] if x['properties'].get('start_date') == inici}


def en_graus(g):
    """En graus, amb cinc decimals (1 m), com les zones catalanes, i sense engrunes."""
    g = shapely.set_precision(shapely.make_valid(projecta(g, _tornada)), 1e-5)
    return unary_union([p for p in polis(g) if projecta(p, _anada).area > 2000])


def desa(carpeta, features):
    desti = os.path.join(ARREL, carpeta, 'dades', 'zones.geojson')
    os.makedirs(os.path.dirname(desti), exist_ok=True)
    with open(desti, 'w', encoding='utf-8') as f:
        json.dump({'type': 'FeatureCollection', 'font': FONT[carpeta], 'features': features}, f, ensure_ascii=False, separators=(',', ':'))
    print(desti, os.path.getsize(desti), 'bytes,', '%.1f km²' % sum(projecta(shape(x['geometry']), _anada).area / 1e6 for x in features))


def feature(p, g):
    return {'type': 'Feature', 'properties': p, 'geometry': {'type': 'MultiPolygon', 'coordinates': [mapping(q)['coordinates'] for q in polis(g)]}}


def afegeix(eaws, carpeta, versio=OVERTURE):
    """Una regió nova d'AFEGIDES, ajustada a les zones catalanes i a les regions ja publicades, que no es toquen."""
    fixes = unary_union([projecta(shape(x['geometry']), _anada).buffer(0) for c in ['.'] + [k for k in (AD, *ZONES, *AFEGIDES) if k != carpeta]
                         if os.path.exists(os.path.join(ARREL, c, 'dades', 'zones.geojson')) for x in zones_del_web(c)])
    ov, parts = overture(versio), AFEGIDES[carpeta]
    # Els territoris de la regió comparteixen la mateixa línia, també un cop simplificada
    territoris = [net(x) for x in shapely.coverage_simplify(np.array([ov[nom, tipus] for nom, tipus, *_ in parts], dtype=object), SIMPLE)]
    zones, codis = {}, {}
    for propi, (nom, _, pais, inici, noms) in zip(territoris, parts):
        totes = zones_eaws(eaws, pais, inici)
        altres = unary_union([g for k, g in totes.items() if k not in noms])
        z = {n: net(totes[k] & propi) for k, n in noms.items()}
        fora = unary_union([ov['España', 'country'], ov['France', 'country']]) - propi
        print(nom, 'fins a la frontera: %.0f km² més' % fins_a_la_frontera(z, net(propi - altres - fixes), net(fora | fixes), FINS_FRONTERA[carpeta], 1000))
        zones.update({k: net(g - fixes) for k, g in z.items()})
        codis.update({n: k for k, n in noms.items()})
    grups = {carpeta: zones}
    omple_residus(grups, fixes)
    tot = unary_union(list(zones.values()))         # i els forats que quedin entre les seves pròpies zones
    forats = net(unary_union([shapely.Polygon(a) for p in polis(tot) for a in p.interiors]) - tot - fixes)
    for k, x in reparteix(forats, zones).items() if not forats.is_empty else ():
        zones[k] = net(zones[k] | x.buffer(.01))
    fets = {k: en_graus(sense_punxes(g, fixes)) for k, g in zones.items()}
    desa(carpeta, [feature({'nom': k, 'codi': codis[k]}, g) for k, g in fets.items()])


def main(eaws, versio=OVERTURE):
    cat = unary_union([projecta(shape(x['geometry']), _anada).buffer(0) for x in zones_del_web('.')])
    ov = overture(versio)
    catalunya = ov['Catalunya', 'region']
    # França, l'Aragó i les parròquies comparteixen la mateixa línia, també un cop simplificada
    parr = [ov[p, 'region'] for p in PARROQUIES]
    andorra = unary_union(parr)
    franca = ov['France', 'country'] - andorra
    s = [net(x) for x in shapely.coverage_simplify(np.array([franca, ov['Aragón', 'region'] - franca] + parr, dtype=object), SIMPLE)]
    franca, arago, grups = s[0], s[1], {AD: dict(zip(PARROQUIES, s[2:]))}
    andorra = unary_union(s[2:])
    codis = {}
    for carpeta, (pais, inici, noms) in ZONES.items():
        totes = zones_eaws(eaws, pais, inici)
        propi, fora = (franca, catalunya | arago | andorra) if carpeta == FR else (arago, catalunya | franca)
        altres = unary_union([g for k, g in totes.items() if k not in noms])
        # Llívia: envoltada pel massís i sense zona de l'ICGC
        llivia = unary_union([p for p in polis(catalunya) if p.area < 2e7 and p.within(unary_union([totes[k] for k in noms]))]) if carpeta == FR else shapely.Polygon()
        grups[carpeta] = {nom: net(totes[k] & (propi | llivia)) for k, nom in noms.items()}
        print(carpeta, 'fins a la frontera: %.0f km² més' % fins_a_la_frontera(grups[carpeta], propi - altres, fora, FINS_FRONTERA[carpeta]))
        codis.update({nom: k for k, nom in noms.items()})
    for z in grups.values():
        for k in z:
            z[k] = net(z[k] - cat)
    omple_residus(grups, cat)
    for z in grups.values():
        for k in z:
            z[k] = sense_punxes(z[k], cat)

    # Els vèrtexs compartits hi són a totes dues bandes
    for carpeta, z in grups.items():
        features = []
        for k, g in z.items():
            g = en_graus(g)
            p = {'nom': k}
            if k in codis:
                p['codi'] = codis[k]
            vell = next((x['properties'] for x in zones_del_web(carpeta) if x['properties']['nom'] == k), {}) if carpeta == AD else {}
            features.append(feature({**vell, **p}, g))
            if carpeta == AD:
                features[-1]['properties']['km2'] = round(projecta(shape(features[-1]['geometry']), _anada).area / 1e6, 1)
        desa(carpeta, features)


if __name__ == '__main__':
    if '--afegeix' in sys.argv:
        i = sys.argv.index('--afegeix')
        afegeix(sys.argv[1], sys.argv[i + 1], *sys.argv[i + 2:i + 3])
    else:
        main(*sys.argv[1:3])
