#!/usr/bin/env python3
"""La temporada en curs s'atura a l'últim dia clar de cada zona (sense Earth Engine).

El 30-12-2026 el monitor de sequera de Clima donava com a dada del 23 de desembre un valor que MODIS i VIIRS havien vist per
últim cop el 16: els dies tapats de després només el repetien, i es comparaven amb els mateixos dies d'altres temporades.
1) scripts/clima_viirs.py, ultims_clars: l'últim dia que es va veure almenys la meitat de cada zona.
2) scripts/indicadors_neu.py, dies_clars: quants dies de la temporada compten.
3) Les dades publicades: cap zona no té una classe de sequera posterior al seu últim dia clar.

python3 .github/scripts/prova_ultim_clar.py
"""
import datetime as dt
import json
import os
import sys
import types

ARREL = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.join(ARREL, 'scripts'))
try:
    import ee  # noqa: F401
except ImportError:      # aquí no es calcula res amb Earth Engine
    sys.modules['ee'] = types.ModuleType('ee')
import clima_viirs as V  # noqa: E402
import indicadors_neu as I  # noqa: E402

errors = []


def mira(nom, val, esperat):
    ok = val == esperat
    print(('ok    ' if ok else 'ERROR ') + nom + ('' if ok else ': %r, i havia de ser %r' % (val, esperat)))
    if not ok:
        errors.append(nom)


TOT = V.cn.ZONA_TOTA
# Dues zones: la B té un sol grup i l'A, dos. Cada dia desat: [neu, clar] per grup; de novembre a febrer compta VIIRS («v»)
G = types.SimpleNamespace(claus=[11, 12, 21], noms=['A', 'B'], tot=[100, 100, 200])
dies = ['2026-12-%02d' % d for d in range(14, 21)]


def dia(a1, a2, b, sat='v'):
    return {sat: [[0, 0, 0], [a1, a2, b]]}


desats = {'2026-12-14': dia(100, 100, 200), '2026-12-15': dia(90, 90, 0), '2026-12-16': dia(60, 40, 120), '2026-12-17': dia(99, 0, 90),
          '2026-12-18': dia(0, 0, 100), '2026-12-19': dia(0, 0, 20)}
mira('l\'últim dia amb la meitat de la zona vista', V.ultims_clars(dies, desats, G, [100] * 5 + [5, 5]), {TOT: '2026-12-16', 'A': '2026-12-16', 'B': '2026-12-18'})
mira('un dia sense dades de VIIRS a l\'hivern no compta com a vist', V.ultims_clars(dies[:2], {dies[0]: dia(100, 100, 200), dies[1]: dia(100, 100, 200, 'm')}, G, [100, 100]),
     {TOT: dies[0], 'A': dies[0], 'B': dies[0]})
mira('sense les sumes del dia, val la fracció clara de tota l\'àrea', V.ultims_clars(['2027-05-01', '2027-05-02'], {}, G, [80, 30]), {TOT: '2027-05-01', 'A': '2027-05-01', 'B': '2027-05-01'})
mira('cap dia clar: cap data', V.ultims_clars(dies[:1], {dies[0]: dia(0, 0, 0)}, G, [0]), {})

t = {'inici': '2026-10-01', 'modis': {'clar': [90, 20, 50, 10, None], 'ultim_clar': {'A': '2026-10-02'}, 'zones': {}}}
mira('la zona amb data pròpia', I.dies_clars(t, 'A'), 2)
mira('sense data pròpia, l\'últim dia clar de tota l\'àrea', I.dies_clars(t, 'B'), 3)
mira('cap dia clar: cap dia compta', I.dies_clars({'inici': '2026-10-01', 'modis': {'clar': [10, None]}}, 'A'), 0)

ind = json.load(open(os.path.join(ARREL, 'dades/clima/indicadors.json'), encoding='utf-8'))
any_ = ind['temporada_actual']
temp = json.load(open(os.path.join(ARREL, 'dades/clima/temporada_%s.json' % any_), encoding='utf-8'))
if temp.get('complet'):
    print('La temporada %s és completa: res a comprovar a les dades publicades.' % any_)
else:
    fi = lambda z: str(dt.date.fromisoformat(temp['inici']) + dt.timedelta(I.dies_clars(temp, z) - 1))
    mira('publicat: cap classe de sequera passat l\'últim dia clar', {z: x['data'] for z, x in ind['sequera']['actual'].items() if x.get('data') and x['data'] > fi(z)}, {})

print('%d errors' % len(errors))
sys.exit(1 if errors else 0)
