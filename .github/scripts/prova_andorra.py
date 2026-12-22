"""Dades d'Andorra (andorra/dades) coherents: les parròquies sumen el país, cada dia té el seu mapa, l'última imatge és la
mateixa a tot arreu i el text de la pàgina diu la xifra de les dades."""
import json
import re
import sys
from pathlib import Path

A = Path(__file__).resolve().parents[2] / 'andorra'
TOTA = "Tota l'àrea"
llegeix = lambda f: json.loads((A / 'dades' / f).read_text(encoding='utf-8'))  # noqa: E731
serie, actual, zones = llegeix('serie.json')['dies'], llegeix('actual.json'), llegeix('parroquies.geojson')['features']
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
    exigeix((A / 'dades/neu' / (d['data'] + '.png')).exists(), '%s: falta el mapa' % d['data'])
ult = serie[-1]
exigeix(actual['data'] == ult['data'], 'actual.json és del %s i la sèrie acaba el %s' % (actual['data'], ult['data']))
exigeix(all(actual['zones'][n]['neu_est_ha'] == ult['zones'][n]['neu_est_ha'] for n in ult['zones']), "actual.json i la sèrie no diuen el mateix")
exigeix(abs(sum(actual['zones'][TOTA]['ha']) - 46730) < 100, "la superfície d'Andorra no surt")
html = (A / 'index.html').read_text(encoding='utf-8')
m = re.search(r'<strong>(\d+)<small>.*?datetime="([\d-]+)"', html, re.S)
exigeix(m and int(m[1]) == round(ult['zones'][TOTA]['neu_est_ha'] / 100) and m[2] == ult['data'], "la xifra d'index.html no és la de les dades")
for x in mal[:20]:
    print('::error::Andorra: ' + x)
print('Andorra: %d dies, última imatge %s, %d problemes' % (len(serie), ult['data'], len(mal)))
sys.exit(1 if mal else 0)
