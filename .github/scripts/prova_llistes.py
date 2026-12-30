"""Les llistes de refugis i de rutes, i el traçat sobre la neu.

El 26-12-2026 les fitxes ensenyaven al mòbil els primers refugis i rutes per ordre alfabètic («Refugi d'…», 40 cops), quasi mai els del
costat, i el traçat blau es perdia sobre la neu blava. Es comprova:
  1. «Altres refugis» i «Altres rutes» van de més a prop a més lluny, i hi són tots els altres, un sol cop.
  2. Lliscar d'una fitxa a l'altra (app.js) segueix el mateix ordre que la llista d'A la muntanya (clau_nom).
  3. Cada percentatge de les llistes és el que diu la fitxa del lloc.
  4. L'altitud on es calcen els esquís va al 10 més proper i és la mateixa a la frase, al perfil i al mapa.
  5. El perfil i el mapa parlen dels mateixos punts, i el traçat té la vora blanca.
  6. Les fitxes de cims i d'estacions d'esquí: les dues llistes («Altres cims», «Estacions d'esquí»…) també de més a prop a més lluny
     (el 30-12-2026 la de La Molina començava per Aransa, i Masella quedava plegada), senceres i amb el % de cada fitxa.
"""
import html
import json
import re
import sys
from pathlib import Path

ARREL = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ARREL / 'scripts'))
from llocs_pagines import PREFIX_REFUGI, PREFIX_RUTA, clau_nom, elisio, km_entre  # noqa: E402

mal = []
llegeix = lambda p: (ARREL / p).read_text(encoding='utf-8')
ENLLAC = re.compile(r'<a href="(?:es/|en/)?%s/([\w-]+)\.html"[^>]*><span>([^<]*)</span><b[^>]*>([^<]*)</b>')


def lloc(pag):
    return json.JSONDecoder().raw_decode(pag, pag.index('window.LLOC = ') + len('window.LLOC = '))[0]


app = llegeix('app.js')
for clau, regla in (('refugis', PREFIX_REFUGI), ('rutes', PREFIX_RUTA)):
    if '%s: /%s/' % (clau, regla.pattern) not in app:
        mal.append('app.js: la regla del nom de %s no és la de scripts/llocs_pagines.py (/%s/)' % (clau, regla.pattern))

for clau in ('refugis', 'rutes'):
    enllac = re.compile(ENLLAC.pattern % clau)
    pagines = {f.stem: f.read_text(encoding='utf-8') for f in sorted((ARREL / clau).glob('*.html'))}
    dades = {k: lloc(p) for k, p in pagines.items()}
    pct = {k: re.search(r'class="m-pct">([^<]*)<', p).group(1).replace('\u00a0', ' ') for k, p in pagines.items()}
    for idioma in ('', 'es/', 'en/'):
        for k in pagines:
            p = llegeix('%s%s/%s.html' % (idioma, clau, k))
            llista = enllac.findall(p[p.index('id="altres"'):])
            on = '%s%s/%s.html' % (idioma, clau, k)
            if sorted(x[0] for x in llista) != sorted(set(pagines) - {k}):
                mal.append(on + ': a la llista no hi ha tots els altres, un sol cop')
                continue
            # Les coordenades de la pàgina van arrodonides: 0,2 km de marge
            km = [km_entre(*[(dades[q]['lat'], dades[q]['lon']) for q in (k, x[0])]) for x in llista]
            if any(b < a - 0.2 for a, b in zip(km, km[1:])):
                mal.append(on + ': la llista no va de més a prop a més lluny')
            for q, nom, v in llista:
                if v.replace('\u00a0', ' ') != pct[q]:
                    mal.append('%s: %s hi surt amb %s i la seva fitxa diu %s' % (on, q, v, pct[q]))
                if clau == 'refugis' and re.match(r'Refugi[o]? |Masia ', html.unescape(nom)) and idioma == '':
                    mal.append('%s: «%s» repeteix la paraula «Refugi»' % (on, nom))
    for idioma in ('', 'es/', 'en/'):
        m = enllac.findall(llegeix(idioma + 'muntanya.html'))
        ordre = [x[0] for x in m]
        vol = sorted(pagines, key=lambda k: clau_nom(clau, dades[k]['nom']))
        if ordre != vol:
            mal.append('%smuntanya.html: %s fora d\'ordre o incompleta (%d de %d)' % (idioma, clau, len(ordre), len(vol)))

fitxes = {c: {f.stem: f.read_text(encoding='utf-8') for f in sorted((ARREL / c).glob('*.html'))} for c in ('cims', 'estacions')}
on_es = {c: {k: lloc(p) for k, p in v.items()} for c, v in fitxes.items()}
pct = {c: {k: re.search(r'class="m-pct">(.*?)</text>', p).group(1).replace('\u00a0', ' ') for k, p in v.items()} for c, v in fitxes.items()}
for clau in fitxes:
    for k in fitxes[clau]:
        for idioma in ('', 'es/', 'en/'):
            on = '%s%s/%s.html' % (idioma, clau, k)
            p = llegeix(on)
            p = p[p.index('id="altres"'):]
            for altra in fitxes:
                llista = re.findall(ENLLAC.pattern % altra, p)
                if sorted(x[0] for x in llista) != sorted(set(fitxes[altra]) - ({k} if altra == clau else set())):
                    mal.append('%s: a la llista de %s no hi són tots, un sol cop' % (on, altra))
                    continue
                aqui = on_es[clau][k]
                km = [km_entre((aqui['lat'], aqui['lon']), (on_es[altra][x[0]]['lat'], on_es[altra][x[0]]['lon'])) for x in llista]
                if any(b < a - 0.2 for a, b in zip(km, km[1:])):
                    mal.append('%s: la llista de %s no va de més a prop a més lluny' % (on, altra))
                mal += ['%s: %s hi surt amb %s i la seva fitxa diu %s' % (on, q, v, pct[altra][q]) for q, _, v in llista if v.replace('\u00a0', ' ') != pct[altra][q]]

for f in sorted((ARREL / 'rutes').glob('*.html')):
    p, on = f.read_text(encoding='utf-8'), 'rutes/' + f.name
    d = lloc(p)
    if not len(d['m']) == len(d['a']) == len(d['p']) == len(d['e']) == len(d['pas']):
        mal.append(on + ': el perfil i el mapa no tenen els mateixos punts')
    if not re.search(r'class="rt-perfil"[^>]*data-eix="\d+ \d+ \d+ \d+ \d+ \d+"', p) or 'class="rt-cursor"' not in p:
        mal.append(on + ': el perfil no es pot resseguir')
    if d.get('calca') and d['calca']['d'] > 100:
        alt = '{:,}'.format(d['calca']['alt']).replace(',', '.')
        if d['calca']['alt'] % 10 or p.count(alt + ' m') + p.count(alt + '\u00a0m') < 2:
            mal.append('%s: on es calcen els esquís (%s m) no és igual a la frase, al perfil i al mapa, o no va al 10 més proper' % (on, alt))

for dit, vol in (('Imatge del 1 de gener de 2027', "Imatge de l'1 de gener de 2027"), ('El 11 d&#x27;abril', "L'11 d&#x27;abril"), ('al 11 %', "a l'11 %"),
                 ('del 21 de maig, el 11 refugis', 'del 21 de maig, el 11 refugis')):
    if elisio(dit) != vol:
        mal.append('elisio(): «%s» surt com a «%s»' % (dit, elisio(dit)))

regla = re.compile(r"replace\((/\(\^\|.*?/g), function \(m, p, a, b, n\)")
if len({regla.search(llegeix(x)).group(1) if regla.search(llegeix(x)) else x for x in ('comu.js', 'resposta.js')}) != 1:
    mal.append("resposta.js: dies11() no fa la mateixa regla que elsDies() de comu.js («de l'1 de gener»)")

js = llegeix('llocs.js')
if not re.search(r"polyline\(L0\.m, \{ color: '#fff', weight: 8, opacity: 1", js):
    mal.append('llocs.js: el traçat ha perdut la vora blanca')

if mal:
    print('\n'.join(mal[:30]))
    print('%d errors' % len(mal))
    sys.exit(1)
print('Llistes de refugis, rutes, cims i estacions, i perfil amb mapa: bé')
