"""Pistes d'esquí (alpí i nòrdic) de les estacions del Pirineu català, d'OpenStreetMap (per a les fitxes d'estacions).

Fa una sola consulta a Overpass: pistes d'esquí alpí i nòrdic (piste:type=downhill|nordic, línies i àrees) i dominis
esquiables (landuse=winter_sports) dins el rectangle del mapa de neu, i desa dades/pistes_osm.json:
  {"font": ..., "pistes": [[nom, 'd:'|'n:' + dificultat, [[lat,lon],...]], ...], "dominis": [[nom, [[lat,lon],...]], ...]}
Les estacions (scripts/llocs.py) agrupen les pistes per domini; la neu es mira a sobre de les pistes.
Dades © OpenStreetMap contributors (ODbL). S'executa a mà (workflow pistes.yml): les pistes gairebé no canvien.
"""
import json, os, sys, time, urllib.parse, urllib.request

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CAIXA = (42.10, 0.63, 42.87, 2.42)   # sud, oest, nord, est (el rectangle del mapa de neu)
CONSULTA = ('[out:json][timeout:180];('
            'way["piste:type"~"^(downhill|nordic)$"](%s,%s,%s,%s);'
            'relation["piste:type"~"^(downhill|nordic)$"](%s,%s,%s,%s);'
            'way["landuse"="winter_sports"](%s,%s,%s,%s);'
            'relation["landuse"="winter_sports"](%s,%s,%s,%s);'
            ');out geom;') % (CAIXA * 4)
SERVIDORS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']


def baixa():
    dades = urllib.parse.urlencode({'data': CONSULTA}).encode()
    for intent in range(3):
        for s in SERVIDORS:
            try:
                req = urllib.request.Request(s, data=dades, headers={'User-Agent': 'neu-en-xifres/1.0'})
                return json.load(urllib.request.urlopen(req, timeout=240))
            except Exception as e:  # noqa: BLE001
                print('Error a', s, e, file=sys.stderr)
        time.sleep(20)
    raise SystemExit('Overpass no respon')


def coords(g):
    return [[round(p['lat'], 5), round(p['lon'], 5)] for p in g if p]


def main():
    pistes, dominis = [], []
    for e in baixa()['elements']:
        t = e.get('tags', {})
        nom = t.get('name') or t.get('name:ca') or t.get('piste:name') or ''
        if e['type'] == 'way':
            linies = [coords(e.get('geometry', []))]
        else:
            linies = [coords(m.get('geometry', [])) for m in e.get('members', []) if m.get('type') == 'way' and m.get('role') in ('outer', '')]
        linies = [l for l in linies if len(l) >= 2]
        if t.get('landuse') == 'winter_sports':
            for l in linies:
                dominis.append([nom, l])
        if t.get('piste:type') in ('downhill', 'nordic'):
            for l in linies:
                pistes.append([nom, t['piste:type'][0] + ':' + t.get('piste:difficulty', ''), l])
    out = os.path.join(ARREL, 'dades', 'pistes_osm.json')
    json.dump({'font': '© OpenStreetMap contributors (ODbL)', 'pistes': pistes, 'dominis': dominis},
              open(out, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(len(pistes), 'trams de pista;', len(dominis), 'dominis:', sorted(set(d[0] for d in dominis)))


if __name__ == '__main__':
    main()
