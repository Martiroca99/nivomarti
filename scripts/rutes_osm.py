"""Traçats d'esquí de muntanya d'OpenStreetMap (piste:type=skitour i route=ski) per a les rutes clàssiques (rutes/).

Una sola consulta a Overpass dins el rectangle del mapa de neu; desa dades/rutes/osm.json:
  {"font": ..., "trams": [[nom, id_osm, [[lat,lon],...]], ...]}
scripts/rutes_traça.py fa servir aquests trams quan passen per la ruta; si no n'hi ha, el traçat és aproximat (relleu).
A més, per a cada ruta (rectangle del traçat actual de dades/rutes/rutes.json amb ~2 km de marge), desa a
dades/rutes/context_osm.json els camins i pistes (highway=path/footway/track) i els llocs amb nom (colls, cims, estanys,
refugis, aparcaments, nuclis): serveixen per comprovar i ajustar la sortida, els punts de pas i el traçat de cada ruta.
Dades © OpenStreetMap contributors (ODbL). S'executa a mà (workflow rutes-osm.yml); els traçats gairebé no canvien.
"""
import json, os, sys, time, urllib.parse, urllib.request

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CAIXA = (42.05, 0.55, 42.95, 2.50)
CONSULTA = ('[out:json][timeout:150];(way["piste:type"="skitour"](%s,%s,%s,%s);relation["piste:type"="skitour"](%s,%s,%s,%s);'
            'relation["route"="ski"](%s,%s,%s,%s););out geom;') % (CAIXA * 3)
# Punts de sortida de les rutes (aparcaments, pobles, preses): per comprovar les coordenades del fitxer de rutes
SORTIDES = ('Núria|Santuari de Núria|Coll de Pal|Pla de la Selva|Pont de Ressec|Banhs de Tredòs|Embassament de Cavallers|Presa de Cavallers|'
            'Bagergue|Pla de Beret|Hospital de Vielha|Pla de Boet|Vallter 2000|Coll de Fontalba|Bordes de Graus|Fontalba|Cavallers|Prat d.Aguiló')
CONSULTA_SORTIDES = '[out:json][timeout:120];nwr["name"~"^(%s)$",i](%s,%s,%s,%s);out center tags;' % ((SORTIDES,) + CAIXA)
SERVIDORS = ['https://overpass.private.coffee/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
             'https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']

# Alguns servidors no responen per IPv6 des dels runners de GitHub: només IPv4
import socket
_gai = socket.getaddrinfo
socket.getaddrinfo = lambda *a, **k: [x for x in _gai(*a, **k) if x[0] == socket.AF_INET] or _gai(*a, **k)


def baixa(consulta=CONSULTA):
    dades = urllib.parse.urlencode({'data': consulta}).encode()
    for intent in range(3):
        for s in SERVIDORS:
            try:
                req = urllib.request.Request(s, data=dades, headers={'User-Agent': 'neu-en-xifres/1.0'})
                return json.load(urllib.request.urlopen(req, timeout=200))
            except Exception as e:  # noqa: BLE001
                print('Error a', s, e, file=sys.stderr)
        time.sleep(20)
    raise SystemExit('Overpass no respon')


def coords(g):
    return [[round(p['lat'], 5), round(p['lon'], 5)] for p in g]


def main():
    trams = []
    for e in baixa()['elements']:
        t = e.get('tags', {})
        nom = t.get('name') or t.get('name:ca') or t.get('piste:name') or ''
        if e['type'] == 'way':
            linies = [coords(e.get('geometry', []))]
        else:
            linies = [coords(m.get('geometry', [])) for m in e.get('members', []) if m.get('type') == 'way']
        for l in linies:
            if len(l) >= 2:
                trams.append([nom, '%s/%d' % (e['type'], e['id']), l])
    os.makedirs(os.path.join(ARREL, 'dades', 'rutes'), exist_ok=True)
    json.dump({'font': '© OpenStreetMap contributors (ODbL)', 'trams': trams},
              open(os.path.join(ARREL, 'dades', 'rutes', 'osm.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(len(trams), 'trams:', sorted(set(t[0] for t in trams)))
    llocs = []
    for e in baixa(CONSULTA_SORTIDES)['elements']:
        c = e.get('center') or e
        if 'lat' in c:
            t = e.get('tags', {})
            llocs.append([t.get('name'), round(c['lat'], 5), round(c['lon'], 5), {k: v for k, v in t.items() if k in ('ele', 'natural', 'amenity', 'place', 'railway', 'tourism', 'waterway', 'water', 'highway', 'mountain_pass')}])
    json.dump({'font': '© OpenStreetMap contributors (ODbL)', 'llocs': llocs},
              open(os.path.join(ARREL, 'dades', 'rutes', 'sortides_osm.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(len(llocs), 'punts de sortida')


def context():
    """Camins i llocs amb nom al voltant de cada ruta (una consulta per ruta)."""
    rutes = json.load(open(os.path.join(ARREL, 'dades', 'rutes', 'rutes.json'), encoding='utf-8'))['rutes']
    out = {}
    for r in rutes:
        la = [p[0] for p in r['traca']]
        lo = [p[1] for p in r['traca']]
        c = (min(la) - 0.02, min(lo) - 0.027, max(la) + 0.02, max(lo) + 0.027)
        c = tuple(round(x, 4) for x in c)
        q = ('[out:json][timeout:180];way["highway"~"^(path|footway|track|bridleway)$"](%s,%s,%s,%s);out tags geom;'
             '(nwr["name"]["natural"~"^(saddle|peak|water|valley|ridge|col)$"](%s,%s,%s,%s);'
             'nwr["name"]["tourism"~"^(alpine_hut|wilderness_hut)$"](%s,%s,%s,%s);'
             'nwr["name"]["mountain_pass"](%s,%s,%s,%s);nwr["name"]["place"](%s,%s,%s,%s);'
             'nwr["name"]["amenity"="parking"](%s,%s,%s,%s);nwr["name"]["water"](%s,%s,%s,%s);'
             'nwr["name"]["waterway"="dam"](%s,%s,%s,%s););out center tags;') % (c * 9)
        camins, llocs = [], []
        for e in baixa(q)['elements']:
            t = e.get('tags', {})
            if e['type'] == 'way' and 'geometry' in e and t.get('highway') in ('path', 'footway', 'track', 'bridleway'):
                camins.append([t.get('highway'), t.get('sac_scale', ''), t.get('name', ''), coords(e['geometry'])])
                continue
            cc = e.get('center') or e
            if 'lat' in cc and t.get('name'):
                llocs.append([t.get('name'), round(cc['lat'], 5), round(cc['lon'], 5),
                              {k: v for k, v in t.items() if k in ('ele', 'natural', 'tourism', 'mountain_pass', 'place', 'amenity', 'water', 'waterway')}])
        out[r['id']] = {'caixa': c, 'camins': camins, 'llocs': llocs}
        print(r['id'], len(camins), 'camins', len(llocs), 'llocs')
        time.sleep(5)
    json.dump({'font': '© OpenStreetMap contributors (ODbL)', 'rutes': out},
              open(os.path.join(ARREL, 'dades', 'rutes', 'context_osm.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))


if __name__ == '__main__':
    if sys.argv[1:] == ['context']:
        context()
        raise SystemExit
    main()
