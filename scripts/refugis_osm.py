"""Refugis de muntanya del Pirineu català per a la fitxa de cada lloc (muntanya.js, «Refugis a prop»), d'OpenStreetMap.

Fa una sola consulta a Overpass (tourism=alpine_hut amb nom, dins el rectangle del mapa de neu) i desa
dades/refugis.json: [[nom, lat, lon, altitud_o_null, web_o_null, slug_meteocat_o_null], ...]. Només es
desen els refugis que tenen pàgina pròpia (etiqueta website/contact:website d'OSM) o predicció del Meteocat
(llista PREDICCIO_METEOCAT, comprovada a meteo.cat/prediccio/pirineu/refugis/<slug>), i dels que no tenen
predicció, només els que són a ALT_MIN metres o més amunt (amb altitud a OSM): així cada refugi de la
fitxa porta un enllaç útil, i els refugis lliures sense informació no hi surten. Les dades són
© OpenStreetMap contributors (ODbL). S'executa a mà (workflow refugis.yml); els refugis gairebé no canvien.
"""
import json, os, re, sys, time, unicodedata, urllib.parse, urllib.request

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CAIXA = (42.05, 0.55, 42.95, 2.50)   # sud, oest, nord, est (el mateix que scripts/cims_osm.py)
CONSULTA = '[out:json][timeout:120];nwr["tourism"="alpine_hut"]["name"](%s,%s,%s,%s);out center tags;' % CAIXA
ALT_MIN = 1200                       # refugis de muntanya: fora els albergs i cases de colònies de les valls
SERVIDORS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']

# Refugis amb predicció del Meteocat (slug de https://www.meteo.cat/prediccio/pirineu/refugis/<slug>) i les
# paraules del nom que els identifiquen a OSM (sense accents, en minúscula). Comprovats el desembre del 2026.
PREDICCIO_METEOCAT = {
    'refugi-damitges': ['amitges'], 'refugi-colomers': ['colomers'], 'refugi-colomina': ['colomina'],
    'refugi-restanca': ['restanca'], 'refugi-saboredo': ['saboredo'], 'refugi-ventosa-i-calvell': ['ventosa'],
    'refugi-destany-llong': ['estany llong'], 'refugi-ernest-mallafre': ['mallafre'],
    'refugi-josep-maria-blanc': ['josep maria blanc', 'josep m. blanc'], 'refugi-de-certascan': ['certascan'],
    'refugi-vallferrera': ['vallferrera'], 'refugi-mont-roig-enric-pujol': ['mont-roig', 'montroig', 'enric pujol'],
    'baborte': ['baborte'], 'refugi-conangles': ['conangles'], 'refugi-estanys-de-la-pera': ['estanys de la pera', 'la pera'],
    'refugi-de-malniu': ['malniu'], 'refugi-cap-del-rec': ['cap del rec'], 'refugi-lluis-estasen': ['estasen'],
    'refugi-prat-daguilo': ["prat d'aguilo", 'prat aguilo'], 'refugi-serra-densija': ['ensija'],
    'refugi-de-rebost': ['rebost'], 'refugi-sant-jordi-font-del-faig': ['sant jordi'],
    'refugi-el-serrat-de-les-esposes': ['esposes'], 'refugi-niu-de-laliga': ["niu de l'aliga"],
    'refugi-dulldeter': ['ulldeter'], 'refugi-coma-de-vaca': ['coma de vaca'], 'xalet-refugi-pere-carne': ['pere carne'],
}

# Adreces d'OSM que ja no van (el domini no existeix, el certificat és d'un altre web o la pàgina no hi és) i la que
# les substitueix: web propi, del gestor o de l'oficina de turisme. None = no se n'ha trobat cap que respongui.
# Comprovades el 24 de desembre del 2026. Quan OSM es corregeixi, l'adreça deixa de coincidir i s'usa la d'OSM.
WEB_CORREGIT = {
    'http://www.santjoandelerm.com/basseta.htm': 'https://www.montferrercastellbo.cat/el-municipi/turisme/campings-i-refugis/refugi-la-basseta',
    'https://www.catalunya.com/bassa-dolles-era-piusa-17-13006-8?language=ca': None,
    'http://www.refugicertascan.cat': 'https://refugicertascan.cat/',
    'https://www.lacentralderefugis.com/refugios/conangles/': 'https://www.eraportadaran.com/refugi-de-conangles/',
    'https://www.lacentralderefugis.com/refugios/restanca/': 'https://www.visitvaldaran.com/ca/item/refugi-restanca-2/',
    'https://www.refugicomesderubio.com/': 'https://turisme.pallarssobira.cat/serveis/refugi-comes-de-rubio/',
    'http://refugidelfornet.es': None,
    'http://www.talim.cat/organitzacio/refugi-ras-de-conques': 'https://www.catalunya.com/ras-de-conques-17-13006-84?language=ca',
    'https://www.cavallsdelvent.com/en/project/refugio-el-serrat-de-les-esposes/': 'https://www.cavallsdelvent.com/ca/project/refugio-el-serrat-de-les-esposes/',
    'https://www.niudelaliga.cat/': 'https://www.cavallsdelvent.com/ca/project/refugio-niu-de-laliga',
    'http://rasosdepeguerarefugi.blogspot.com.es/': 'https://xaletrefugirasosdepeguera.wordpress.com/',
}


# Altituds d'OSM que no quadren amb l'ICGC: la de l'edifici segons el model del terreny de 2 m i la cota impresa al mapa
# topogràfic, que coincideixen a 2 m (al Niu de l'Àliga, a 6 m). {nom: (altitud d'OSM, la bona)}. Comprovades el 26 de desembre del 2026.
# Quan OSM es corregeixi, l'altitud deixa de coincidir i s'usa la d'OSM. Les mateixes que a muntanya.js (LLOCS).
ALT_CORREGIDA = {
    'Refugi del Gerdar': (1550, 1500),
    'Xalet Refugi Rasos de Peguera': (1805, 1752),
    'Refugi de Vallferrera': (1940, 1902),
    'la Basseta': (1690, 1720),
    'Refugi del Cap del Rec': (1986, 1957),
    'Refugi de les Comes de Rubió': (1980, 1956),
    "Refugi Niu de l'Àliga": (2537, 2519),
    'Refugi de Malniu': (2138, 2127),               # aquest i els dos de sota, amb la cota impresa al mapa 1:5.000 i el relleu de 30 m
    "Refugi Serra d'Ensija": (2156, 2166),
    'Refugi de Certascan': (2240, 2232),
}

# Noms d'OSM que no són els del Nomenclàtor de l'ICGC (comprovats el 26 de desembre del 2026). {nom d'OSM: el bo}
NOM_CORREGIT = {
    "Refugi Bassa d'Olles Era Piusa": "Refugi Bassa d'Oles Era Piusa",
    "Refugi de Cortals de l'Ingla": "Refugi dels Cortals de l'Ingla",
    'la Basseta': 'Refugi de la Basseta',
    'Cal Tendre Sidró': 'Refugi Cal Pere Sidró',        # a Talltendre: el nom que li dona l'oficina de turisme de la Cerdanya
}


def pla(t):
    t = unicodedata.normalize('NFD', t.lower().replace('’', "'"))
    return ''.join(c for c in t if unicodedata.category(c) != 'Mn')


def altitud(t):
    m = re.match(r'^\s*(\d{3,4})(?:[.,]\d+)?\s*(m)?\s*$', t.get('ele', '') or '')
    return int(m.group(1)) if m else None


def web(t):
    w = (t.get('website') or t.get('contact:website') or t.get('url') or '').split(';')[0].strip()
    if w and not w.startswith('http'):
        w = 'https://' + w
    return w if re.match(r'^https?://[^\s"<>]+$', w) else None


def baixa():
    dades = urllib.parse.urlencode({'data': CONSULTA}).encode()
    for intent in range(3):
        for s in SERVIDORS:
            try:
                req = urllib.request.Request(s, data=dades, headers={'User-Agent': 'neu-en-xifres/1.0'})
                return json.load(urllib.request.urlopen(req, timeout=180))
            except Exception as e:  # noqa: BLE001
                print('Error a', s, e, file=sys.stderr)
        time.sleep(20)
    raise SystemExit('Overpass no respon')


def main():
    els = baixa()['elements']
    refugis, usats = [], set()
    for e in els:
        t = e.get('tags', {})
        nom = (t.get('name') or t.get('name:ca') or '').split(';')[0].strip()
        lat, lon = e.get('lat', (e.get('center') or {}).get('lat')), e.get('lon', (e.get('center') or {}).get('lon'))
        if not nom or lat is None:
            continue
        p = pla(nom)
        slug = next((s for s, claus in PREDICCIO_METEOCAT.items() if s not in usats and any(c in p for c in claus)), None)
        w, alt = web(t), altitud(t)
        if alt == ALT_CORREGIDA.get(nom, (None,))[0]:
            alt = ALT_CORREGIDA[nom][1]
        if not slug and not w:
            continue
        if not slug and (alt is None or alt < ALT_MIN):   # sense altitud no se sap si és un refugi de muntanya
            continue
        if slug:
            usats.add(slug)
        refugis.append([NOM_CORREGIT.get(nom, nom), round(lat, 4), round(lon, 4), alt, WEB_CORREGIT.get(w, w), slug])
    refugis.sort(key=lambda r: pla(r[0]))
    out = os.path.join(ARREL, 'dades', 'refugis.json')
    json.dump({'font': '© OpenStreetMap contributors (ODbL); predicció: Servei Meteorològic de Catalunya',
               'refugis': refugis}, open(out, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(len(refugis), 'refugis;', sum(1 for r in refugis if r[5]), 'amb predicció del Meteocat')
    falten = sorted(set(PREDICCIO_METEOCAT) - usats)
    if falten:
        print('Sense refugi a OSM:', ', '.join(falten))
    for r in refugis:
        print('-', r)


if __name__ == '__main__':
    main()
