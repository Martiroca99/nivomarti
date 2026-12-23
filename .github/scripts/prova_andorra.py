"""Dades d'Andorra (andorra/dades) coherents: les parròquies sumen el país, l'última imatge és la mateixa a tot
arreu, els fitxers que demana la pàgina hi són i andorra/index.html surt d'index.html (scripts/regions.py)."""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'scripts'))
import regions  # noqa: E402
import serie_s2  # noqa: E402

A = Path(__file__).resolve().parents[2] / 'andorra'
TOTA = "Tota l'àrea"
llegeix = lambda f: json.loads((A / 'dades' / f).read_text(encoding='utf-8'))  # noqa: E731
serie, actual, zones = llegeix('serie.json')['dies'], llegeix('actual.json'), llegeix('zones.geojson')['features']
noms, mal = {z['properties']['nom'] for z in zones}, []


def exigeix(b, text):
    if not b:
        mal.append(text)


exigeix(len(noms) == 7, 'no hi ha set parròquies')
dates = [d['data'] for d in serie]
exigeix(dates == sorted(set(dates)), 'dies repetits o desordenats')
for d in serie:
    z, t = d['zones'], d['zones'][TOTA]
    exigeix(set(z) == noms | {TOTA}, '%s: falten parròquies' % d['data'])
    exigeix(all(0 <= x['pct_nevat'] <= 100 and 0 <= x['pct_sense_dades'] <= 100 for x in z.values()), '%s: %% fora de rang' % d['data'])
    # Sota els núvols, el país i cada parròquia estimen per separat: només han de quadrar exactament els dies clars
    suma = sum(z[n]['neu_est_ha'] for n in noms)
    exigeix(t['pct_sense_dades'] > 1 or abs(suma - t['neu_est_ha']) < 100, '%s: les parròquies sumen %d ha i el país %d' % (d['data'], suma, t['neu_est_ha']))
ult = serie[-1]
exigeix(actual['data'] == ult['data'], 'actual.json és del %s i la sèrie acaba el %s' % (actual['data'], ult['data']))
exigeix(all(actual['zones'][n]['neu_est_ha'] == ult['zones'][n]['neu_est_ha'] for n in ult['zones']), "actual.json i la sèrie no diuen el mateix")
perfils, tl, avui = llegeix('perfils.json')['dies'], llegeix('timelapse/index.json'), llegeix('avui.json')
exigeix(list(perfils) == dates, 'perfils.json i serie.json no tenen els mateixos dies')
exigeix(actual['mapa']['data'] == ult['data'] == avui['data'], "el mapa, la sèrie i avui.json no són de la mateixa imatge")
exigeix(avui['zones'][TOTA]['km2'] == serie_s2.km2(ult['zones'][TOTA]['neu_est_ha']), "avui.json no diu la superfície de la sèrie")
exigeix(actual['mapa']['limits'] == tl['limits'], 'el mapa i el timelapse no tenen els mateixos límits')
exigeix(len(tl['temporades']) == len({serie_s2.temporada(d) for d in dates}), 'falta alguna temporada al timelapse')
fitxers = set(re.findall(r'"(dades/[^"]+)"', json.dumps([actual, tl, llegeix('web/serie_ara.json'), llegeix('web/perfils_ara.json')])))
for f in sorted(fitxers):
    exigeix((A / f).exists(), 'falta andorra/' + f)

# La pàgina: el generador ha de trobar a index.html tot el que canvia (si no, s'atura i diu què falta)
nova = regions.genera_andorra((A.parent / 'index.html').read_text(encoding='utf-8'))
for idi in regions.idiomes.IDIOMES:   # en castellà i en anglès, la mateixa xifra
    trad = regions.tradueix(nova, 'andorra', idi)[0]
    exigeix('id="ra-km">' + regions.xifra_portada.textos(avui, idi)['km'] in trad, "%s/andorra no porta la xifra de les dades" % idi)
exigeix(regions.xifra_portada.textos(avui, 'ca')['km'] + ' km² de neu' in nova, "la xifra d'andorra/index.html no és la de les dades")
exigeix(all((A.parent / 'img/og' / ('andorra%s.jpg' % x)).exists() for x in ('', '_es', '_en')), 'falta la targeta per compartir: python xarxes/targeta_andorra.py')
# Allaus: al globus d'un punt hi ha d'anar el butlletí d'Andorra, mai les fonts de l'ICGC (només cobreixen Catalunya)
exigeix('window.regioAllaus = "<a href=\\"https://www.meteo.ad/estatneu' in nova, "andorra/index.html no porta l'enllaç al butlletí d'allaus d'Andorra")
exigeix('window.regioAllaus ||' in (A.parent / 'punt.js').read_text(encoding='utf-8'), "punt.js no fa servir l'enllaç d'allaus de la regió")
# El perfil per altituds del dia, a cada zona d'actual.json: sense ell, la portada diu «Neu dispersa» encara que n'hi hagi molta
act, pfs = (json.loads((A / 'dades' / f).read_text(encoding='utf-8')) for f in ('actual.json', 'perfils.json'))
for n, z in act['zones'].items():
    pf, dia = z.get('perfil') or {}, pfs['dies'].get(act['data'], {}).get(n)
    exigeix(pf.get('franges') == pfs['franges'], 'actual.json: %s no porta el perfil per franges' % n)
    for k, nom in enumerate(pfs['ordre']):
        a, b = pf.get(nom) or [], (dia or [[]] * 5)[k]
        exigeix(len(a) == len(b) and all((x is None) == (y is None) and (x is None or abs(x - y) <= 0.56) for x, y in zip(a, b)),
                'actual.json: el perfil de %s (%s) no quadra amb perfils.json' % (n, nom))

# El contorn per passar d'una regió a l'altra des del mapa (scripts/contorns_regions.py)
for f, href in ((A.parent / 'dades/regions.geojson', 'andorra/'), (A / 'dades/regions.geojson', './')):
    r = json.loads(f.read_text(encoding='utf-8'))['features'] if f.exists() else []
    exigeix(r and r[0]['properties']['href'] == href and r[0]['geometry']['coordinates'], '%s: falta el contorn o no porta a %s' % (f.name, href))
exigeix("carrega('dades/regions.geojson')" in nova, 'la portada ja no dibuixa les altres regions al mapa')
if '--pagina' in sys.argv:
    exigeix((A / 'index.html').read_text(encoding='utf-8') == nova, 'andorra/index.html no està al dia: python scripts/regions.py')
for x in mal[:20]:
    print('::error::Andorra: ' + x)
print('Andorra: %d dies, última imatge %s, %d problemes' % (len(serie), ult['data'], len(mal)))
sys.exit(1 if mal else 0)
