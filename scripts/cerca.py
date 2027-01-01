#!/usr/bin/env python3
"""Índex del cercador ràpid (cerca.js): dades/cerca.json.

Hi posa, en català, castellà i anglès:
  - els cims, estacions i refugis de muntanya.js (LLOCS, la mateixa llista de tot el web), amb l'enllaç a la seva
    pàgina (cims/, estacions/) o a la fitxa de A la muntanya (muntanya.html#id);
  - les rutes d'esquí de muntanya (dades/llocs.json, pàgines rutes/);
  - les estacions automàtiques que mesuren el gruix de neu (pàgines gruix/);
  - els altres refugis i cabanes d'OpenStreetMap (dades/refugis.json) dins les zones que no són a LLOCS: obren la fitxa del punt;
  - les 7 zones nivoclimàtiques (obren la fitxa de la zona a la portada);
  - les pàgines de les altres regions (Andorra, Aragó, França i Navarra) i les seves zones;
  - les pàgines del menú, les seccions de cada pàgina («En aquesta pàgina») i els termes del glossari,
    llegits de les pàgines ja traduïdes (es/, en/), perquè els textos siguin els mateixos que es veuen.

No gasta Earth Engine. Es torna a fer cada dia després de llocs.py (actualitza.yml): si canvia la llista de llocs, de
rutes o de seccions, el cercador la segueix. El % nevat d'avui no hi és: cerca.js el llegeix de dades/llocs.json (una
sola veritat amb les fitxes).
"""
import html, json, math, os, re
from urllib.parse import quote

import fitxes_gruix
import regions

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IDIOMES = ('ca', 'es', 'en')
# Pàgines del web on es busquen seccions; postals i premsa no són al menú de dalt però també es poden trobar
PAGINES = ['index.html', 'neu3d.html', 'clima.html', 'muntanya.html', 'hidrologia.html', 'laboratori.html', 'cronica.html',
           'com-funciona.html', 'validacio.html', 'sobre.html', 'postals.html', 'premsa.html']
# Paraules amb què la gent busca una secció i que no surten al seu títol (ca, es i en juntes; sense accents ni majúscules no cal)
CLAUS = {
    'index.html': 'portada inici inicio home avui hoy today',
    'index.html#visor': 'mapa map satel·lit satelite satellite sentinel',
    'index.html#observacio': 'webcam webcams camera camara camaras meteocat xema gruix espesor depth',
    'muntanya.html#previsio': 'meteo temps tiempo weather nevada snowfall isoterma cota zero degree freezing level',
    'muntanya.html#ruta': 'planificador planner gpx track ruta route pendent pendiente slope',
    'cronica.html#avisos': 'avis avisos aviso alerta alertas alert alerts notificacions notificaciones notifications',
    'cronica.html#subscriu': 'correu correo email newsletter rss',
    'clima.html#isoterma': 'zero degree freezing level',
    'andorra/': 'principat principado principality andorra',
    'arago/': 'pirineu pirineo pyrenees aragon aragonese aragones osca huesca benasc benasque ordesa',
    'luchon-navarra/': 'pirineu pirineo pyrenees navarra navarre nafarroa bearn bigorra bigorre gavarnie pais basc vasco basque frança francia france frances french hautes',
    'catalunya-nord-arieja/': 'pirineu pirineos pyrenees orientales canigo canigou conflent capcir vallespir rossello rosellon roussillon arieja ariege coserans couserans frança francia france frances french',
}
# Zones d'altres regions que no es posen al cercador: es diuen gairebé com un lloc d'aquí i li passarien al davant (en castellà,
# «Cerdaña» deixava de trobar Lles de Cerdanya). El Canigó i el Conflent porten a la pàgina de la regió.
ZONES_FORA = ('Cerdanya - Canigó', 'Ribagorça')
# Perill d'allaus: porta al butlletí oficial (pestanya BPA d'Observació en directe); el web no en fa cap valoració
ALLAUS = {'ca': "Perill d'allaus (butlletí de l'ICGC)", 'es': 'Peligro de aludes (boletín del ICGC)', 'en': 'Avalanche danger (ICGC bulletin)'}
CLAUS_ALLAUS = 'allau allaus alud aludes avalancha avalanche avalanches bpa butlleti boletin bulletin perill peligro danger risc riesgo risk icgc'


def ruta(*p):
    return os.path.join(ARREL, *p)


def llegeix(*p):
    return open(ruta(*p), encoding='utf-8').read()


def net(t):
    t = re.sub(r'<span class="xip-nou">.*?</span>', '', t)
    t = re.sub(r'<[^>]+>', '', t)
    t = html.unescape(t).replace('→', '').replace('↗', '').strip()
    return re.sub(r'\s+', ' ', t)


def i18n(l):
    """Diccionari català -> idioma del traductor (i18n/es.js, en.js): per a noms de zona."""
    if l == 'ca':
        return {}
    s = llegeix('i18n', l + '.js')
    s = s[s.index('{'):s.rindex('}') + 1]
    try:
        return json.loads(s).get('t', {})
    except ValueError:
        return {}


# ---------- llocs ----------
def llocs_muntanya():
    src = llegeix('muntanya.js')
    bloc = src[src.index('var LLOCS = ['):src.index('].map(function (l)')]
    out = []
    for m in re.finditer(r"\['([\w-]+)', (\"[^\"]*\"|'(?:[^'\\]|\\.)*'), '(cim|estacio|refugi)', ([\d.]+), ([\d.]+), (\d+), '(\w)'\]", bloc):
        out.append({'id': m.group(1), 'nom': m.group(2)[1:-1].replace("\\'", "'"), 'tipus': m.group(3),
                    'lat': float(m.group(4)), 'lon': float(m.group(5)), 'alt': int(m.group(6))})
    return out


def dins_anell(x, y, a):
    dins, j = False, len(a) - 1
    for i in range(len(a)):
        if (a[i][1] > y) != (a[j][1] > y) and x < (a[j][0] - a[i][0]) * (y - a[i][1]) / (a[j][1] - a[i][1]) + a[i][0]:
            dins = not dins
        j = i
    return dins


def zona_de(zones, lat, lon):
    for i, f in enumerate(zones):
        g = f['geometry']
        pols = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
        for p in pols:
            if dins_anell(lon, lat, p[0]) and not any(dins_anell(lon, lat, h) for h in p[1:]):
                return i
    return None


def km(a, b, c, d):
    return math.hypot((a - c) * 111.2, (b - d) * 111.2 * math.cos(math.radians(a)))


def nom_ruta(nom, l):
    """Com llocs_pagines.nom_ruta: «Cim des de Lloc» / «Cim per Lloc», només es tradueix l'enllaç."""
    if l == 'ca':
        return nom
    parells = {'es': ((" des de l'", ' desde el '), (' des dels ', ' desde los '), (' des del ', ' desde el '), (' des de la ', ' desde la '),
                      (' des de ', ' desde '), (" des d'", ' desde '), (' per la ', ' por la '), (' per ', ' por ')),
               'en': ((" des de l'", ' from '), (' des dels ', ' from '), (' des del ', ' from '), (' des de la ', ' from '),
                      (' des de ', ' from '), (" des d'", ' from '), (' per la ', ' via '), (' per ', ' via '))}[l]
    for a, b in parells:
        if a in nom:
            return nom.replace(a, b)
    return nom


def noms(ca, es=None, en=None):
    """Un sol text si és igual en els tres idiomes; si no, [ca, es, en]."""
    es, en = es or ca, en or ca
    return ca if ca == es == en else [ca, es, en]


def main():
    zones = json.load(open(ruta('dades', 'zones.geojson'), encoding='utf-8'))['features']
    noms_zona = [f['properties']['nom'] for f in zones]
    tr = {l: i18n(l) for l in IDIOMES}
    zona_idx = {n: i for i, n in enumerate(noms_zona)}
    ll = json.load(open(ruta('dades', 'llocs.json'), encoding='utf-8'))

    llocs = []   # [tipus, nom, alt, zona, url, id]
    for x in llocs_muntanya():
        carpeta = {'cim': 'cims', 'estacio': 'estacions', 'refugi': 'refugis'}[x['tipus']]
        idp = x['id'].replace('ref-', '', 1) if x['tipus'] == 'refugi' else x['id']
        te_pagina = os.path.exists(ruta(carpeta, idp + '.html'))
        url = '%s/%s.html' % (carpeta, idp) if te_pagina else 'muntanya.html#' + x['id']
        dades = ll.get(carpeta, {}).get(idp, {})
        z = zona_idx.get(dades.get('zona')) if dades.get('zona') else zona_de(zones, x['lat'], x['lon'])
        llocs.append([x['tipus'], x['nom'], x['alt'], z, url, idp if te_pagina else None])

    for rid, r in ll.get('rutes', {}).items():
        if not os.path.exists(ruta('rutes', rid + '.html')):
            continue
        llocs.append(['ruta', noms(r['nom'], nom_ruta(r['nom'], 'es'), nom_ruta(r['nom'], 'en')), r.get('cim_alt'),
                      zona_idx.get(r.get('zona')), 'rutes/%s.html' % rid, rid])

    # Estacions que mesuren el gruix (scripts/fitxes_gruix.py)
    est, _ = fitxes_gruix.hiverns()
    for codi, nom in fitxes_gruix.fitxes().items():
        if os.path.exists(ruta('gruix', nom + '.html')):
            x = est[codi]
            llocs.append(['gruix', noms(*(fitxes_gruix.nom_l(x['nom'], l) for l in IDIOMES)), x['z'], zona_de(zones, x['lat'], x['lon']), 'gruix/%s.html' % nom, None])

    # Refugis i cabanes d'OSM que no són a LLOCS (a menys de 400 m d'un refugi de LLOCS, o amb el mateix nom a menys de 3 km = el mateix)
    propis = [x for x in llocs_muntanya() if x['tipus'] == 'refugi']
    for nom, lat, lon, alt, _web, _tel in json.load(open(ruta('dades', 'refugis.json'), encoding='utf-8'))['refugis']:
        pla = lambda t: re.sub(r'[^a-z]', '', __import__('unicodedata').normalize('NFD', t.lower()).encode('ascii', 'ignore').decode())
        if any(km(lat, lon, p['lat'], p['lon']) < 0.4 or (pla(p['nom']) == pla(nom) and km(lat, lon, p['lat'], p['lon']) < 3) for p in propis):
            continue
        z = zona_de(zones, lat, lon)
        if z is None:   # fora de les zones (França, Andorra…): el web no hi té neu calculada
            continue
        nom = nom[0].upper() + nom[1:]
        llocs.append(['refugi', nom, alt, z, 'muntanya.html#punt=%.4f,%.4f' % (lat, lon), None])

    for i, n in enumerate(noms_zona):
        llocs.append(['zona', noms(n, tr['es'].get(n), tr['en'].get(n)), None, None, 'index.html#zona=' + n.replace(' ', '%20'), str(i)])

    # Les fitxes i els àlies surten del mateix inventari que el comparador.
    gel = llegeix('glaceres.html')
    aparells, _, massissos = json.JSONDecoder().raw_decode(gel.split('const [items,paths,massNames]=', 1)[1].lstrip())[0]
    noms_alt = dict(re.findall(r"(\d+):'([^']+)'", gel.split('const aliases={', 1)[1].split('};', 1)[0]))

    # Pàgines, seccions i glossari, en cada idioma (textos de les pàgines ja traduïdes)
    pags = {}
    for l in IDIOMES:
        pre = '' if l == 'ca' else l + '/'
        llista, vistos = [], set()

        def treu_pre(u, pag):
            u = re.sub(r'^(\.\./)+', '', u)
            if pre and u.startswith(pre):
                u = u[len(pre):]
            if u in ('./', ''):
                u = 'index.html'
            if u.startswith('#'):
                u = pag + u
            return u

        for pag in PAGINES:
            p = ruta(pre, pag) if pre else ruta(pag)
            if not os.path.exists(p):
                continue
            s = open(p, encoding='utf-8').read()
            h1 = re.search(r'<h1[^>]*>(.*?)</h1>', s, re.S)
            titol = net(h1.group(1)) if h1 else pag
            m = re.search(r'<div class="pagines"[^>]*>(.*?)<div class="seccions">', s, re.S)
            if m:   # el nom de la pàgina tal com surt al menú (més curt que el títol)
                for u, t in re.findall(r'<a (?:class="[^"]*" )?href="([^"]*)"[^>]*>(.*?)</a>', m.group(1), re.S):
                    if treu_pre(u, pag) == pag:
                        titol = net(t)
            if pag not in vistos:
                vistos.add(pag)
                llista.append(['pagina', titol, pag, None] + ([CLAUS[pag]] if pag in CLAUS else []))
            m = re.search(r'<div class="seccions">(.*?)</div>', s, re.S)
            for u, t in (re.findall(r'<a href="([^"]*)"[^>]*>(.*?)</a>', m.group(1), re.S) if m else []):
                u = treu_pre(u, pag)
                if '#' not in u or u in vistos:
                    continue
                vistos.add(u)
                llista.append(['seccio', net(t), u, titol] + ([CLAUS[u]] if u in CLAUS else []))
                if u == 'index.html#observacio':
                    llista.append(['seccio', ALLAUS[l], u, titol, CLAUS_ALLAUS])
            if pag == 'com-funciona.html':
                for gid, t in re.findall(r'<dt id="(glossari-[^"]+)"[^>]*>(.*?)</dt>', s, re.S):
                    llista.append(['glossari', net(t), pag + '#' + gid, None])
        # Les altres regions (scripts/regions.py) i les seves zones, que obren la pàgina de la regió amb la zona triada
        for carpeta, r in regions.REGIONS.items():
            if r.get('en_revisio') or not os.path.exists(ruta(pre, carpeta, 'index.html') if pre else ruta(carpeta, 'index.html')):
                continue
            nom = tr[l].get(r['nom'], r['nom'])
            llista.append(['pagina', nom, carpeta + '/', None, CLAUS[carpeta + '/']])
            for f in json.load(open(ruta(carpeta, 'dades', 'zones.geojson'), encoding='utf-8'))['features']:
                z = f['properties']['nom']
                if z not in ZONES_FORA:
                    llista.append(['seccio', tr[l].get(z, z), '%s/#zona=%s' % (carpeta, quote(z)), nom])
        llista.append(['pagina', {'ca':'Glaceres del Pirineu','es':'Glaciares de los Pirineos','en':'Pyrenean glaciers'}[l],
                       'glaceres.html', None, 'glaceres glaciares glaciers OPCC'])
        for num, nom, massis, *_ in aparells:
            llista.append(['glacera', nom, 'glaceres.html#ag-' + str(num), massissos[massis], noms_alt.get(str(num), '')])
        pags[l] = llista

    sortida = {'llocs': llocs, 'zones': {l: [tr[l].get(n, n) for n in noms_zona] for l in IDIOMES}, 'pagines': pags}
    with open(ruta('dades', 'cerca.json'), 'w', encoding='utf-8') as f:
        json.dump(sortida, f, ensure_ascii=False, separators=(',', ':'))
    print('dades/cerca.json: %d llocs, %s' % (len(llocs), ', '.join('%s %d' % (l, len(pags[l])) for l in IDIOMES)))


if __name__ == '__main__':
    main()
