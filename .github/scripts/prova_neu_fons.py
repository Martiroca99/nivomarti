"""Prova dels càlculs de scripts/persistencia.py, scripts/parcs.py i scripts/vist.py amb casos petits de resultat conegut.

No fa servir Earth Engine ni la xarxa.   python3 .github/scripts/prova_neu_fons.py   (cal: pip install numpy pillow)
"""
import json
import os
import sys

import numpy as np

ARREL = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.join(ARREL, 'scripts'))
import neu_punt as N  # noqa: E402
import parcs as Q  # noqa: E402
import persistencia as P  # noqa: E402
import vist as V  # noqa: E402

errors = []


def mira(nom, val, esperat):
    ok = val == esperat
    print(('ok    ' if ok else 'ERROR ') + nom + ('' if ok else ': %r, i havia de ser %r' % (val, esperat)))
    if not ok:
        errors.append(nom)


def setmanes(text):
    """N = neu, s = sense neu, . = no vist; una setmana per lletra."""
    return np.array([{'N': N.NEU, 's': N.SENSE, '.': N.NV}[c] for c in text], dtype=np.int8)[:, None]


def tirada(text):
    return int(P.tirada(P.omple_sola(setmanes(text)))[0][0])


# --- Dies seguits amb neu
mira('sense neu, cap setmana', tirada('ssssss'), 0)
mira('tota la temporada', tirada('NNNNNN'), 6)
mira('una sola setmana sense neu no talla', tirada('NNsNN'), 5)
mira('dues setmanes sense neu tallen', tirada('NNNssNN'), 3)
mira('la tirada bona és la més llarga, no la primera', tirada('NssNNNNss'), 4)
mira('una setmana sense neu al principi no compta', tirada('sNNNs'), 3)
mira('mediana: mai mitja setmana, encara que els píxels siguin parells', [int(P.mediana(np.array(v, np.uint8))) for v in ([1, 1, 2, 2], [1, 2, 3], [26, 27], [4, 4])], [1, 2, 26, 4])

# --- Última vegada que es va veure el punt
dia, cls = np.zeros((1, 4), np.int16), np.full((1, 4), V.MAI, np.uint8)
M = V.MAI
V.posa(dia, cls, np.array([[1, 0, 2, M]], np.uint8), 60)
V.posa(dia, cls, np.array([[M, 1, M, M]], np.uint8), 68)      # núvols al 1r i al 3r: es queden amb l'anterior
mira('sota un núvol es conserva el dia anterior', dia.tolist(), [[60, 68, 60, 0]])
mira('i el que s\'hi va veure', cls.tolist(), [[1, 1, 2, M]])
V.posa(dia, cls, np.array([[0, 0, 0, 0]], np.uint8), 50)      # una imatge més antiga no trepitja la nova
mira('una imatge més antiga no trepitja la nova', dia.tolist(), [[60, 68, 60, 50]])

# --- Neu dels parcs
neu, vis, tot = np.array([0.0, 4.0]), np.array([5.0, 8.0]), np.array([10.0, 10.0])
mira('núvols: cada franja amb el seu %', Q.estima(neu, vis, tot).tolist(), [0.0, 5.0])
mira('més de la meitat tapat: cap xifra', Q.estima(np.array([1.0]), np.array([4.0]), np.array([10.0])), None)
mira('una franja no vista fa servir el conjunt', Q.estima(np.array([0.0, 5.0]), np.array([0.0, 10.0]), np.array([4.0, 10.0])).tolist(), [2.0, 5.0])
lim = [[0.0, 0.0], [0.01, 0.01]]                              # a l'equador Mercator i graus coincideixen
quadrat = lambda a, b: [[a, a], [b, a], [b, b], [a, b], [a, a]]  # noqa: E731
mira('polígon amb un forat', int(Q.dins({'type': 'Polygon', 'coordinates': [quadrat(0.002, 0.008), quadrat(0.004, 0.006)]}, lim, (10, 10)).sum()), 32)

# --- Coherència de les dades publicades
d = json.load(open(os.path.join(ARREL, 'dades', 'parcs.json'), encoding='utf-8'))
mira('cap parc amb més neu que superfície', [p['id'] for p in d['parcs'] if p.get('neu_km2') is not None and not 0 <= p['neu_km2'] <= p['km2_ambit'] <= p['km2'] * 1.01], [])
mira('la sèrie setmanal no passa de la superfície', [r[0] for r in d['setmanes'] if any(v is not None and not 0 <= v <= p['km2_ambit'] * 1.001 for v, p in zip(r[2], d['parcs']))], [])
d = json.load(open(os.path.join(ARREL, 'dades', 'persistencia.json'), encoding='utf-8'))
cel = [q for z in d['zones'].values() for o in z.values() for q in o if q]
mira('dies: mínim <= típic <= màxim, de set en set', [q for q in cel if not q['min'] <= q['tipic'] <= q['max'] or q['min'] % 7 or q['max'] % 7], [])

print('\n%d errors' % len(errors))
sys.exit(1 if errors else 0)
