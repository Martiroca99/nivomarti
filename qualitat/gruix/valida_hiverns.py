"""Comprova les dues peces de gruix-evolucio.js. No canvia el càlcul del mapa: el fa servir tal com és (gruix.js).

  python3 qualitat/gruix/valida_hiverns.py        (mig minut, sense xarxa; Pillow, numpy i Node)

1. hiverns: es pot comparar el gruix estimat d'un hivern amb el d'un altre? Amagant cada estació, si el càlcul diu que un
   any en tenia LLINDAR cm més que un altre el mateix dia, és el que hi va mesurar l'estació?
2. xarxa: quant canvien els hiverns passats si es refan només amb les estacions que hi ha ara?
3. altituds: el marge que surt al costat del gruix mitjà d'una franja de 100 m conté 8 de cada 10 mesures? A la franja de
   la zona de l'estació, sí; a la de totes les zones alhora, no: per això el web no hi posa marge, sinó la zona que en té
   menys i la que en té més.

Dades: del 2021-11-15 al 2026-12-23. Ni abans (XEMA en mil·límetres i estacions reservades per provar el càlcul) ni després.
Escriu qualitat/gruix/hiverns.json, d'on surten les xifres de com-funciona.html i el LLINDAR de gruix-evolucio.js.
"""
import collections
import datetime as dt
import json
import os
import random
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image

AQUI = os.path.dirname(os.path.abspath(__file__))
os.chdir(os.path.join(AQUI, '..', '..'))
sys.path.insert(0, 'scripts')
import gruix_encert as ge  # noqa: E402

INICI, FINS = dt.date(2021, 11, 15), dt.date(2026, 12, 23)
HIVERNS = range(2021, 2027)
HIVERN = ('12', '01', '02', '03', '04')   # els mesos de l'encert publicat
LLINDAR, FRANJA = 10, 50
V = ge.llegeix('dades', 'gruix_v6.json')['est']


def temporada(d):
    return int(d[:4]) - (int(d[5:7]) < 8)


def node(ordre, entrada):
    with tempfile.NamedTemporaryFile('w', suffix='.json') as f:
        json.dump(entrada, f)
        f.flush()
        return json.loads(subprocess.run(['node', os.path.join(AQUI, 'valida_hiverns.js'), ordre, f.name], check=True, capture_output=True, text=True).stdout)


# ---------- 1. Un hivern contra un altre ----------
def amagades(a):
    ge.MESOS = (11, 12, 1, 2, 3, 4, 5)
    H = ge.llegeix('dades', 'gruix', 'dies', '%d.json' % a)
    return a, ge.calcula(H, ge.dies_entre(max(dt.date(a, 11, 1), INICI), min(dt.date(a + 1, 5, 31), FINS)))


def hiverns():
    with ThreadPoolExecutor(4) as p:
        T = {(c, a, x['d'][5:]): (m, g) for a, dies in p.map(amagades, HIVERNS) for x in dies
             for c, (m, g, _) in x['est'].items() if not V[c]['fr'] and x['d'][5:7] in HIVERN}
    biaix = collections.defaultdict(list)
    for (c, a, _), (m, g) in T.items():
        biaix[c, a].append(g - m)
    comunes = [c for c in V if all(len(biaix.get((c, a), ())) > (15 if a == 2026 else 60) for a in HIVERNS)]
    P = [(V[c]['z'], a, b, g - T[c, b, k][1], m - T[c, b, k][0]) for (c, a, k), (m, g) in T.items() for b in range(2021, a) if (c, b, k) in T]
    z, a, _, est, mes = (np.array(x) for x in zip(*P))

    def encert(s):
        q = s & (np.abs(est) >= LLINDAR)
        r = np.sign(est[q]) * mes[q]
        return {'casos': int(q.sum()), 'be': round(float((r >= 1).mean()), 3), 'contrari': round(float((r <= -1).mean()), 3)}
    return {'llindar': LLINDAR, 'estacions_comunes': len(comunes),
            'biaix_per_hivern': {str(t): round(float(np.mean([np.mean(biaix[c, t]) for c in comunes])), 1) for t in HIVERNS},
            'parelles': len(P), 'error_diferencia': round(float(np.abs(est - mes).mean()), 1), 'diferencia_mesurada': round(float(np.abs(mes).mean()), 1),
            'tot': encert(z > 0), 'fins_2300': encert(z < 2300), 'des_de_2300': encert(z >= 2300), 'hivern_2026_27': encert(a == 2026)}


# ---------- Punts del mapa ----------
GRAELLA = {'2000': ge.llegeix('dades', 'cota', 'hipsometria.json')['limits'], 'andorra': ge.llegeix('andorra', 'dades', 'actual.json')['mapa']['limits']}
IMATGE = {f: [np.asarray(Image.open('dades/gruix/%s_%s.webp' % (p, f)).convert('RGB')).astype(int) for p in ('relleu', 'patro')] for f in GRAELLA}


def punts(f, dins, n, atzar):
    """n punts a l'atzar de la màscara: [lat, lon, altitud, nord, patró (3)]"""
    R, P = IMATGE[f]
    (s, w), (no, e) = GRAELLA[f]
    H, W = R.shape[:2]
    yy, xx = np.where(dins)
    out = []
    for i in atzar.sample(range(len(yy)), min(len(yy), n)):
        y, x = int(yy[i]), int(xx[i])
        lat = np.degrees(2 * np.arctan(np.exp(ge.merc(no) - (y + .5) / H * (ge.merc(no) - ge.merc(s)))) - np.pi / 2)
        out.append([float(lat), w + (x + .5) / W * (e - w), 570 + 10 * (int(R[y, x, 0]) - 1), (int(R[y, x, 1]) - 128) / 100] + P[y, x].tolist())
    return out


# ---------- 2. Les estacions que hi ha ara ----------
def xarxa():
    R = IMATGE['2000'][0]
    z, atzar, P = 570 + 10 * (R[..., 0] - 1), random.Random(1), []
    for zona in range(1, 8):
        for a in (1800, 2100, 2400):
            P += punts('2000', (R[..., 2] == zona) & (abs(z - a) <= 100), 30, atzar)
    return node('xarxa', {'punts': P, 'fins': str(FINS), 'hiverns': list(HIVERNS)})


# ---------- 3. El marge d'una franja ----------
def franges():
    fotos, atzar, E = (ge.Fotos('dades'), ge.Fotos('andorra/dades')), random.Random(2), {}
    for c, x in V.items():
        if x['fr'] or x['z'] < 1400:
            continue
        and_ = len(c) > 2
        f = 'andorra' if and_ else '2000'
        R = IMATGE[f][0]
        (s, w), (n, e) = GRAELLA[f]
        y, xx = int((ge.merc(n) - ge.merc(x['lat'])) / (ge.merc(n) - ge.merc(s)) * R.shape[0]), int((x['lon'] - w) / (e - w) * R.shape[1])
        zona, franja = R[y, xx, 2], abs(570 + 10 * (R[..., 0] - 1) - x['z']) <= FRANJA
        if not and_ and not zona:
            continue
        F = fotos[and_]
        (s2, w2), (n2, e2) = F.j['limits']
        # «zona»: la franja de la seva zona (a Andorra, de tot el país); «tot»: la de totes les zones catalanes alhora
        for nom, dins in (('zona', R[..., 2] >= 8 if and_ else R[..., 2] == zona), ('tot', None if and_ else (R[..., 2] >= 1) & (R[..., 2] <= 7))):
            if dins is None:
                continue
            P = punts(f, dins & franja, 120, atzar)
            la, lo = np.array([p[0] for p in P]), np.array([p[1] for p in P])
            vist = {}
            for t in HIVERNS:
                for g in F.j['temporades'][str(t)]:
                    if g.get('amaga') or not g.get('f'):
                        continue
                    im = np.asarray(Image.open(('andorra/' if and_ else '') + g['f']).convert('RGBA'))
                    iy = np.floor((ge.merc(n2) - np.array([ge.merc(v) for v in la])) / (ge.merc(n2) - ge.merc(s2)) * im.shape[0]).astype(int).clip(0, im.shape[0] - 1)
                    ix = np.floor((lo - w2) / (e2 - w2) * im.shape[1]).astype(int).clip(0, im.shape[1] - 1)
                    vist[g['d']] = ''.join('1' if q > 40 else '0' for q in im[iy, ix, 3])
            E[c + ' ' + nom] = {'punts': P, 'vist': vist}
    claus = list(E)   # quatre processos de Node alhora
    with ThreadPoolExecutor(4) as p:
        L = [r for t in p.map(lambda k: node('franja', {'est': {c: E[c] for c in claus[k::4]}, 'inici': str(INICI), 'fins': str(FINS), 'hiverns': list(HIVERNS)}), range(4)) for r in t]
    L = [r for r in L if r[1][5:7] in HIVERN and r[2] > 0 and r[3] >= .1]   # on el resum dona un gruix; compten també els dies que l'estació no en té

    def resum(s):
        dins = collections.defaultdict(list)
        for c, d, g, _, m, a, b in s:
            dins[c].append(a <= m <= b)
        return {'casos': len(s), 'estacions': len(dins), 'dins': round(sum(map(sum, dins.values())) / max(1, len(s)), 3), 'dins_mitjana_estacions': round(float(np.mean([np.mean(v) for v in dins.values()])), 3),
                'error': round(float(np.mean([abs(r[2] - r[4]) for r in s])), 1), 'mesura': round(float(np.mean([r[4] for r in s])), 1)}
    out = {}
    for nom in ('zona', 'tot'):
        q = [[r[0].split()[0]] + r[1:] for r in L if r[0].endswith(' ' + nom)]
        out[nom] = {'tot': resum(q)}
        for lo, hi in ((1650, 1980), (1900, 2300), (2300, 2550)):
            out[nom]['%d-%d' % (lo, hi)] = resum([r for r in q if lo <= V[r[0]]['z'] < hi])
        out[nom]['per_hivern'] = {str(t): resum([r for r in q if temporada(r[1]) == t])['dins'] for t in HIVERNS}
    return out


if __name__ == '__main__':
    with ThreadPoolExecutor(2) as p:
        h, x = p.submit(hiverns), p.submit(xarxa)
        J = {'que': 'Comprovació de gruix-evolucio.js (valida_hiverns.py)', 'dades': '%s a %s, desembre a abril' % (INICI, FINS), 'hiverns': h.result(), 'xarxa': x.result()}
    J['altituds'] = franges()
    with open('qualitat/gruix/hiverns.json', 'w', encoding='utf-8') as f:
        json.dump(J, f, ensure_ascii=False, indent=1)
        f.write('\n')
    print(json.dumps(J, ensure_ascii=False, indent=1))
