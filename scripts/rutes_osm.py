"""Traçats d'esquí de muntanya d'OpenStreetMap (piste:type=skitour i route=ski) per a les rutes clàssiques (rutes/).

Una sola consulta a Overpass dins el rectangle del mapa de neu; desa dades/rutes/osm.json:
  {"font": ..., "trams": [[nom, id_osm, [[lat,lon],...]], ...]}
scripts/rutes_traça.py fa servir aquests trams quan passen per la ruta; si no n'hi ha, el traçat és aproximat (relleu).
Dades © OpenStreetMap contributors (ODbL). S'executa a mà (workflow rutes-osm.yml); els traçats gairebé no canvien.
"""
import json, os, sys, time, urllib.parse, urllib.request

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CAIXA = (42.05, 0.55, 42.95, 2.50)
CONSULTA = ('[out:json][timeout:150];(way["piste:type"="skitour"](%s,%s,%s,%s);relation["piste:type"="skitour"](%s,%s,%s,%s);'
            'relation["route"="ski"](%s,%s,%s,%s););out geom;') % (CAIXA * 3)
SERVIDORS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']


def baixa():
    dades = urllib.parse.urlencode({'data': CONSULTA}).encode()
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


if __name__ == '__main__':
    main()
