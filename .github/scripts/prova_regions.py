"""Dades de les altres regions (andorra/, arago/, luchon-navarra/, catalunya-nord-arieja/) coherents: les zones sumen el total, l'última imatge
és la mateixa a tot arreu, els fitxers que demana la pàgina hi són i <regió>/index.html surt d'index.html (scripts/regions.py).

Ús: python .github/scripts/prova_regions.py [regió…] [--pagina]   (sense dir-ne cap, totes)
"""
import datetime as dt
import json
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ARREL = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ARREL / 'scripts'))
import regions  # noqa: E402
import serie_s2  # noqa: E402

TOTA = "Tota l'àrea"
N_ZONES = {'andorra': 7, 'arago': 4, 'luchon-navarra': 6, 'catalunya-nord-arieja': 5}
INDEX = (ARREL / 'index.html').read_text(encoding='utf-8')


def prova(regio):
    A, mal = ARREL / regio, []

    def llegeix(f):
        return json.loads((A / 'dades' / f).read_text(encoding='utf-8'))

    def exigeix(b, text):
        if not b:
            mal.append(text)

    serie, actual, zones = llegeix('serie.json')['dies'], llegeix('actual.json'), llegeix('zones.geojson')['features']
    noms = {z['properties']['nom'] for z in zones}
    exigeix(len(noms) == N_ZONES[regio], 'hi ha %d zones i no %d' % (len(noms), N_ZONES[regio]))
    dates = [d['data'] for d in serie]
    exigeix(dates == sorted(set(dates)), 'dies repetits o desordenats')
    for d in serie:
        z, t = d['zones'], d['zones'][TOTA]
        exigeix(set(z) == noms | {TOTA}, '%s: falten zones' % d['data'])
        exigeix(all(0 <= x['pct_nevat'] <= 100 and 0 <= x['pct_sense_dades'] <= 100 for x in z.values()), '%s: %% fora de rang' % d['data'])
        # Es pot sumar la neu observada d'una mateixa passada. Cada terme està arrodonit a hectàrees.
        observada = sum(z[n]['neu_obs_ha'] for n in noms)
        exigeix(abs(observada - t['neu_obs_ha']) <= (len(noms) + 1) / 2, '%s: la neu observada no suma' % d['data'])
        # Sota els núvols, el total i cada zona estimen per separat: només han de quadrar exactament els dies clars
        suma = sum(z[n]['neu_est_ha'] for n in noms)
        exigeix(t['pct_sense_dades'] > 1 or abs(suma - t['neu_est_ha']) < max(100, 0.003 * suma), '%s: les zones sumen %d ha i el total %d' % (d['data'], suma, t['neu_est_ha']))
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
        exigeix((A / f).exists(), 'falta %s/%s' % (regio, f))

    # Sense les classes dels últims dies, el robot no pot fer el fotograma de la setmana (26-XII-2026: la regió nova s'hi va aturar)
    des_de = (dt.date.fromisoformat(dates[-1]) - dt.timedelta(13)).isoformat()      # FINESTRA de scripts/neu_regio.py
    for d in dates:
        exigeix(d < des_de or (A / 'dades/timelapse/dies' / (d + '.png')).exists(), 'falta %s/dades/timelapse/dies/%s.png' % (regio, d))

    # La pàgina: el generador ha de trobar a index.html tot el que canvia (si no, s'atura i diu què falta)
    nova = regions.genera(INDEX, regio)
    for idi in regions.idiomes.IDIOMES:   # en castellà i en anglès, la mateixa xifra
        trad = regions.tradueix(nova, regio, idi)[0]
        exigeix('id="ra-km">' + regions.xifra_portada.textos(avui, idi)['km'] in trad, "%s/%s no porta la xifra de les dades" % (idi, regio))
    exigeix(regions.xifra_portada.textos(avui, 'ca')['km'] + ' km² de neu' in nova, "la xifra de la pàgina no és la de les dades")
    exigeix(all((ARREL / 'img/og' / (regio + x + '.jpg')).exists() for x in ('', '_es', '_en')), 'falta la targeta per compartir: python xarxes/targeta_regio.py ' + regio)
    # Els dies sense cota es dibuixen al sostre del gràfic: ha de cabre a l'eix (a l'Aragó i a Luchon quedava a 3.400 m amb l'eix fins a 3.200)
    sostre, eix = re.search(r'sense: y === (\d+)', nova), re.search(r'min: cotaMin, max: (\d+), ticks: \{ stepSize: 200 \}', nova)
    exigeix(sostre and eix and int(sostre[1]) < int(eix[1]) <= int(sostre[1]) + 200, "gràfic de la cota: el sostre (%s) no cap a l'eix (%s)" % (sostre and sostre[1], eix and eix[1]))
    # Frases que només surten amb una zona que té una imatge més nova que la regió: la captura de la pàgina sencera no les veu
    tot = 'T' + regions.REGIONS[regio]['tot']
    if actual.get('est'):
        for idi in regions.idiomes.IDIOMES:
            dicc = {k.replace('\u00a0', ' ') for k in json.loads((ARREL / 'i18n' / (idi + '.json')).read_text(encoding='utf-8'))}
            dicc.update(regions.textos_locals(regio, idi))
            for frase in ("Imatge de t%s" % tot[1:], "La imatge més nova d'aquesta zona, del 24 des. 2026, no és de t%s i no es pot comparar aquí." % tot[1:]):
                exigeix(frase in dicc, 'i18n/%s.json: falta «%s»' % (idi, frase))
    # Allaus: al globus d'un punt hi ha d'anar el butlletí oficial de la regió, mai les fonts de l'ICGC (només cobreixen Catalunya)
    allaus = regions.REGIONS[regio]['allaus']
    exigeix('window.regioAllaus = ' + json.dumps(allaus.split('" ')[0])[:-1] in nova and 'icgc' not in allaus, "la pàgina no porta l'enllaç al butlletí d'allaus de la regió")
    exigeix('(o.regio ? o.regio.allaus : window.regioAllaus) ||' in (ARREL / 'punt.js').read_text(encoding='utf-8'), "punt.js no fa servir l'enllaç d'allaus de la regió del punt")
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
    for f, href in ((ARREL / 'dades/regions.geojson', regio + '/'), (A / 'dades/regions.geojson', './')):
        r = [x for x in (json.loads(f.read_text(encoding='utf-8'))['features'] if f.exists() else []) if x['properties']['href'] == href]
        if href != './' and regions.REGIONS[regio].get('en_revisio'):    # mentre es corregeix, no surt a la portada
            exigeix(not r, '%s: la regió està en revisió i encara hi surt' % f)
            continue
        exigeix(r and r[0]['geometry']['coordinates'], '%s: falta el contorn o no porta a %s' % (f, href))
        if href != './':   # a la portada s'hi dibuixa la neu de la regió, i el globus d'un punt porta la seva font oficial d'allaus
            exigeix(r and r[0]['properties'].get('neu') and r[0]['properties'].get('allaus') == allaus, '%s: la regió no porta la neu o la font d\'allaus' % f)
    veines = json.loads((A / 'dades/regions.geojson').read_text(encoding='utf-8'))['features']
    exigeix(len(veines) == len(N_ZONES) and all(x['properties'].get('neu') for x in veines if x['properties']['href'][:-1] not in regions.REGIONS or not regions.REGIONS[x['properties']['href'][:-1]].get('en_revisio')),
            'el mapa de la regió no dibuixa la neu de totes les veïnes')
    exigeix('window.regionsMapa(carrega)' in nova, 'la portada ja no dibuixa les altres regions al mapa')
    # On no es veia el terreny el mapa no hi pinta res, però s'ha de dir (25-12-2026): a la mateixa regió i a la portada
    exigeix('id="mapa-falta"' in nova and 'window.partNoVista(actual, zona)' in nova and 'window.partNoVista(r.actual) ?' in nova,
            'la pàgina no diu que una part de la imatge no es veu')
    for capa in [act['mapa']['capes'].get('neu_blanc'), act['mapa']['capes'].get('neu_lluny')] + [p['fitxer'] for p in act['mapa']['capes'].get('lluny_parts', [])] + [p.get('blanc') for p in act['mapa']['capes']['neu_parts']]:
        if capa:
            with Image.open(A / capa) as im:
                q = np.asarray(im.convert('RGBA')).astype(int)
            taca = (q[..., 3] > 20) & (q[..., :3].min(-1) < 250)
            exigeix(not taca.any(), '%s: la capa blanca pinta %d píxels que no són neu' % (capa, taca.sum()))
    if '--pagina' in sys.argv:
        exigeix((A / 'index.html').read_text(encoding='utf-8') == nova, 'index.html no està al dia: python scripts/regions.py')
    for x in mal[:20]:
        print('::error::%s: %s' % (regio, x))
    print('%s: %d dies, última imatge %s, %d problemes' % (regio, len(serie), ult['data'], len(mal)))
    return len(mal)


if __name__ == '__main__':
    sys.exit(1 if sum([prova(r) for r in ([x for x in sys.argv[1:] if not x.startswith('-')] or regions.REGIONS)]) else 0)
