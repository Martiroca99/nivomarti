"""Noms i frases de les fitxes de cims, refugis, estacions i rutes que es contradeien (repàs del 26-12-2026).

  1. «Vista des del cim»: cada etiqueta és un cim de dades/cims.json (o amb fitxa) amb la mateixa altitud. Hi havia un «Puig d'en Vidal
     2.392 m» que en fa 1.297: s'havia corregit a cims.json i no a dades/panorama. I cap etiqueta talla un nom que hi cap.
  2. Els noms corregits (NOMS de scripts/cims_osm.py) no tornen amb la forma d'OpenStreetMap.
  3. «Neu de cap a peus» només amb el 95 % o més de la ruta nevada i sense trams pelats més amunt: sortia amb un 70 %. Si els núvols
     tapaven una part de la ruta, mai: el veredicte només parla del que es veu i diu quina part no es veia (30-12-2026).
  4. La posició entre temporades: al terç de baix es compta des de baix, i amb un 0 % igual que altres anys no es diu «la 4a amb més neu».
  5. Cap títol amb dos parèntesis seguits.
  6. Si els núvols tapaven el cim, ho diuen el veredicte, la foto del mòbil i el peu del mapa: el 30-12-2026 el Pedraforca només ho
     deia a l'ordinador, i al mòbil el mapa sense gens de blau semblava dir que no hi havia neu.
  7. La fletxa d'un botó va enganxada a l'última paraula (espai dur): si no, al mòbil quedava sola en una altra línia.
  8. «Com ho calculem» no explica gràfics que la pàgina no té (Lles i Aransa parlaven de «Neu per altitud»).
  9. Als cims de la ratlla, la llegenda del mapa diu què és la part grisa (fora de l'àmbit).

python3 .github/scripts/prova_textos_llocs.py
"""
import html
import json
import re
import sys
from pathlib import Path

ARREL = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ARREL / 'scripts'))
from cims_osm import NOMS  # noqa: E402
from llocs_pagines import NOM_CURT, NUVOL_PART, RUTA_SENCERA, T, TR, TV, classe, etiqueta_cim, frase_posicio, te_talls  # noqa: E402

mal = []
llegeix = lambda p: (ARREL / p).read_text(encoding='utf-8')
recte = lambda t: t.replace('’', "'")


def ok(cond, txt):
    if not cond:
        mal.append(txt)


def frases():
    base = {'n': 7, 'des_de': 2018, 'mitjana': 60, 'max': [100, 2024], 'min': [5, 2023]}
    for h, vol in (({'posicio': 1, 'avui': 100}, 'és la temporada amb més neu'), ({'posicio': 2, 'avui': 90}, 'la 2a temporada amb més neu'),
                   ({'posicio': 4, 'avui': 60}, 'la 4a temporada amb més neu'), ({'posicio': 5, 'avui': 50}, 'la 5a temporada amb més neu'),
                   ({'posicio': 7, 'avui': 10}, 'la 2a temporada amb menys neu'), ({'posicio': 8, 'avui': 1}, 'és la temporada amb menys neu'),
                   ({'posicio': 4, 'avui': 0, 'iguals': 4, 'min': [0, 2018]}, 'tan poca neu com en 4 de les altres 7')):
        t = frase_posicio(dict(base, **h), 'ca', '2026-12-15')
        ok(vol in t, 'posició %s: ha de dir «%s» i diu «%s»' % (h, vol, t))


# 1 i 2: noms
cims = {(recte(c[0]), c[3]) for c in json.loads(llegeix('dades/cims.json'))['cims']}
fitxes = {(m[0].replace("\\'", "'"), int(m[1])) for m in re.findall(r"""\['[\w-]+', ['"](.+?)['"], 'cim', [\d.]+, [\d.]+, (\d+),""", llegeix('muntanya.js'))}
ok(len(fitxes) >= 20, 'només %d cims llegits de muntanya.js' % len(fitxes))
vells = {recte(n) for n in NOMS}
ok(not vells & {n for n, _ in cims}, 'dades/cims.json: noms sense corregir: %s' % sorted(vells & {n for n, _ in cims}))
etiquetes = 0
for p in sorted((ARREL / 'dades' / 'panorama').glob('*.json')):
    for n in json.loads(p.read_text(encoding='utf-8')).get('noms', []):
        etiquetes += 1
        ok((n['n'], n['a']) in cims | fitxes, 'dades/panorama/%s: «%s» (%d m) no és a dades/cims.json amb aquesta altitud' % (p.name, n['n'], n['a']))
        curt = etiqueta_cim(n['n'])
        ok(len(curt) <= NOM_CURT + 1 and (curt == n['n'] or len(n['n']) > NOM_CURT) and len(curt) > 2, '«%s» queda en «%s»' % (n['n'], curt))
ok(etiquetes > 500, 'només %d etiquetes a dades/panorama' % etiquetes)

# 3: veredicte de les rutes, a les pàgines publicades
rutes, tapades = 0, 0
nuvols = {k: r['parts']['nuvol'] for k, r in json.loads(llegeix('dades/llocs.json'))['rutes'].items()}
for l, d in (('ca', ''), ('es', 'es/'), ('en', 'en/')):
    for p in sorted((ARREL / d / 'rutes').glob('*.html')):
        s = p.read_text(encoding='utf-8')
        L = json.JSONDecoder().raw_decode(s, s.index('window.LLOC = ') + len('window.LLOC = '))[0]
        if L['pct'] is None:
            continue
        rutes += 1
        v = s[s.index('<div class="m-veredicte"'):][:2500]
        tall = L['calca'] and te_talls(L['calca'])
        plena = L['pct'] >= RUTA_SENCERA and not tall
        nuvol = nuvols[p.stem] >= NUVOL_PART
        tot, bona_part = TR[l]['fr_part'][:2] if nuvol else (TR[l]['fr'][0], TR[l]['fr_gairebe'])
        if classe(L['pct']) == 0:
            ok((tot in v) == plena and (bona_part in v) != plena, '%srutes/%s: %d %% nevada%s%s i el veredicte no hi quadra' % (d, p.name, L['pct'], ', amb trams pelats' if tall else '', ', amb núvols' if nuvol else ''))
        if nuvol:
            tapades += 1
            ok(TR[l]['fr'][0] not in v and TR[l]['fr_gairebe'] not in v and re.search(r'\b%d\s?%%' % round(nuvols[p.stem]), html.unescape(v)), '%srutes/%s: els núvols tapaven un %s %% de la ruta i el veredicte no ho diu' % (d, p.name, nuvols[p.stem]))
ok(rutes >= 60, 'només %d rutes llegides' % rutes)

# 4 i 5
frases()
tapats = 0
cims = json.loads(llegeix('dades/llocs.json'))['cims']
for d in ('cims', 'refugis', 'estacions', 'rutes'):
    for pre in ('', 'es/', 'en/'):
        for p in (ARREL / pre / d).glob('*.html'):
            s = p.read_text(encoding='utf-8')
            # La capçalera ve de muntanya.html, però sense la petició avançada de la capa de neu (100 kB): aquí es demana quan t'acostes al mapa (27-12-2026)
            ok('.capes.neu' not in s[:s.index('</head>')], '%s%s/%s: la capçalera demana la capa de neu abans d\'hora, com muntanya.html' % (pre, d, p.name))
            t = re.search(r'<title>(.*?)</title>', s).group(1)
            ok(') (' not in t, '%s%s/%s: «%s»' % (pre, d, p.name, t))
            on = '%s%s/%s' % (pre, d, p.name)
            soles = re.findall(r'class="v3d-obre"[^>]*>([^<]*) →<|class="ll-sortir">.*?</i>([^<]*) →<', s)
            ok(d in ('rutes', 'refugis') or not soles, '%s: la fletxa es pot quedar sola en una línia: %s' % (on, soles[:2]))
            for est, txt in re.findall(r'</div><b([^>]*)>([^<]*)</b></div>', s):   # barres per altitud sense xifra
                ok('%' in txt or ('white-space:normal' in est and 'overflow-wrap:normal' in est), '%s: «%s» es trenca per dins de la paraula o surt de la targeta' % (on, txt))
            osm = T[(pre or 'ca').strip('/')]['com_of_osm'].strip()[:40]      # «Les franges de «Neu per altitud» només…»
            ok(osm not in s or 'class="ll-barres"' in s, '%s: «Com ho calculem» explica «Neu per altitud», que la pàgina no té' % on)
            if d == 'estacions':   # pistes sota els núvols: «No se sap», i cap xifra del tros que es veia (31-12-2026)
                frase, expl = re.search(r'<p class="m-frase">(.*?)</p>(.*?)</div>', s, re.S).groups()
                ok(frase != '–', '%s: no diu si hi ha neu ni per què no se sap' % on)
                ok(frase != T[(pre or 'ca').strip('/')]['fr_tapat'] or len(re.findall(r'\d+\u00a0%', expl)) == 1, '%s: dona xifres de neu amb les pistes tapades pels núvols' % on)
            if d == 'cims':
                ok(not cims[p.stem].get('ratlla') or TV[(pre or 'ca').strip('/')]['fora'] in html.unescape(s[s.index('id="ll-mapa"'):][:900]), '%s: cim a la ratlla, i la llegenda del mapa no diu què és el gris' % on)
                nuvol = T[(pre or 'ca').strip('/')]['expl_tapat'].split('{0}')[0].strip()
                if nuvol in s[s.index('<p class="m-explica">'):][:900]:
                    tapats += 1
                    foto, mapa = re.search(r'<p class="lh-expl">(.*?)</p>', s), s[s.index('id="ll-mapa"'):][:1500]
                    ok(not foto or nuvol in foto.group(1), '%s: la foto del mòbil no diu que els núvols tapaven el cim' % on)
                    ok(T[(pre or 'ca').strip('/')]['g_mapa_tapat'].split('{0}')[0].strip() in mapa, '%s: el peu del mapa no diu que els núvols tapaven el cim' % on)

for x in mal:
    print('::error::' + x)
print('%d etiquetes, %d rutes, %d fitxes de cim amb núvols, %d problemes' % (etiquetes, rutes, tapats, len(mal)))
sys.exit(1 if mal else 0)
