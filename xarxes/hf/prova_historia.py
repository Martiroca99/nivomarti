"""Prova les històries d'estacions (historia.py) amb els dies de l'hivern 2025-26: cap error, cap falta i cap repetició abans d'hora.

  python xarxes/hf/prova_historia.py

Les que depenen de la imatge del Sentinel-2 no hi entren: la imatge del web és la d'ara. Es proven amb el reel del dia (automatic.py --prova)."""
import collections
import datetime as dt
import json
import os
import re
import sys
import tempfile
import urllib.parse
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import historia as H  # noqa: E402
from automatic import XEMA, baixa  # noqa: E402

DES, FINS = '2025-12-20', '2026-03-29'
CLAUS = {'nevada', 'baixada', 'contrast', 'rang'}


def tram(a, b):
    q = urllib.parse.urlencode({'$select': 'codi_estacio, valor_lectura, data_lectura, codi_estat', '$order': 'data_lectura', '$limit': 100000,
                                '$where': "codi_variable='38' AND data_lectura >= '%sT00:00:00' AND data_lectura < '%sT00:00:00'" % (a, b)})
    return json.loads(baixa(XEMA + 'nzvn-apee.json?' + q))


def un_dia(d, lectures, estacions, historial):
    """Les històries que es podien explicar el matí del dia d, amb els errors de la revisió de textos."""
    J = H.I.J
    H.I.J = lambda p: {'dies': [{'data': H.dies_enrere(d, 1)}]} if p == 'dades/modis_diari.json' else J(p)      # només la data de l'última foto
    try:
        X = H.Dia(d, lectures, estacions)
    finally:
        H.I.J = J
    H.recorda(X, historial)
    H.prepara(X)
    out = []
    with tempfile.TemporaryDirectory() as t:
        for h in H.candidates(X):
            if h[1] in CLAUS:
                p = os.path.join(t, h[1])
                err = H.projecte(X, h, p)
                r = json.load(open(os.path.join(p, 'reel.json'), encoding='utf-8'))
                if h[1] == 'baixada':
                    err = err + menys_canvi(X, r['text'])
                out.append({'punts': h[0], 'clau': h[1], 'imatge': None, 'zona': None, 'codis': r['codis'], 'text': r['text'], 'durada': r['durada'], 'errors': err})
    return out


def menys_canvi(X, text):
    """«On menys ha canviat» ha de ser l'estació amb el canvi més petit, tant si puja com si baixa."""
    m = re.search(r'On menys ha canviat és .*?: (?:de (\d+) a (\d+)|continua en (\d+)) cm', text)
    if not m:
        return ['no diu on ha canviat menys']
    canvi = abs(int(m[2]) - int(m[1])) if m[1] else 0
    minim = min(abs(e['dif']) for e in X.canvis(7) if e['alt'] >= 1700 and e['abans'] >= 10)
    return [] if canvi == minim else ['diu que on menys ha canviat són %d cm i n\'hi ha una de %d' % (canvi, minim)]


def un_tram(dies):
    """Uns quants dies seguits, triant cada dia com ho fa automatic.py."""
    historial, linies, dolents = {}, [], 0
    for d, lectures, estacions in dies:
        hs = un_dia(d, lectures, estacions, historial)
        for h in hs:
            if h['errors'] or not 14 <= h['durada'] <= 30:
                dolents += 1
                linies.append('::error::%s %s (%.1f s): %s' % (d, h['clau'], h['durada'], '; '.join(h['errors'])))
        v = [h for h in hs if H.ajusta((h['punts'], h['clau']), d, None, historial) is not None]
        if v:
            historial[d] = max(v, key=lambda h: h['punts'])
            linies.append('%s %s · %s' % (d, historial[d]['clau'], historial[d]['text'].split('\n')[0]))
    parelles = [frozenset(e['codis']) for e in historial.values() if e['clau'] == 'contrast']
    if len(parelles) != len(set(parelles)):
        dolents += 1
        linies.append('::error::una comparació ha sortit dos cops')
    for d, e in historial.items():
        abans = set().union(*(historial[q]['codis'] for q in (H.dies_enrere(d, k) for k in range(1, H.DESCANS + 1)) if q in historial))
        if e['clau'] == 'contrast' and abans & set(e['codis']):
            dolents += 1
            linies.append('::error::%s: la comparació repeteix una estació dels dies abans' % d)
    return historial, linies, dolents


def main():
    talls = ['2025-11-28', '2026-01-10', '2026-02-20', '2026-04-01']
    with ThreadPoolExecutor(4) as ex:
        L = [l for t in ex.map(tram, talls, talls[1:]) for l in t]
        estacions = json.loads(baixa(XEMA + 'yqwd-vj5e.json?%24limit=1000'))
    per = collections.defaultdict(list)
    for l in L:
        per[l['data_lectura'][:10]].append(l)
    n = (dt.date.fromisoformat(FINS) - dt.date.fromisoformat(DES)).days + 1
    dies = [H.dies_enrere(DES, -i) for i in range(n)]
    lect = {d: [l for k in range(21, 0, -1) for l in per[H.dies_enrere(d, k)]] + [l for l in per[d] if l['data_lectura'][11:13] < '07'] for d in dies}
    trams = [dies[i:i + 25] for i in range(0, n, 25)]       # cada tram, amb el seu historial i en paral·lel
    malament, recompte = 0, collections.Counter()
    with ProcessPoolExecutor() as ex:
        for historial, linies, dolents in ex.map(un_tram, [[(d, lect[d], estacions) for d in t] for t in trams]):
            print('\n'.join(linies))
            malament += dolents
            recompte.update(e['clau'] for e in historial.values())
    print(dict(recompte), 'de', n, 'dies')
    if not CLAUS <= set(recompte):
        print('::error::hi ha històries que no han sortit cap dia')
        malament += 1
    return 1 if malament else 0


if __name__ == '__main__':
    sys.exit(main())
