#!/usr/bin/env python3
"""Hectàrees de terreny de cada franja de 100 m, per zona, i la regla «On comença la neu».

«On comença la neu» és la primera franja amb un 20 % o més de terreny nevat. Amb poca neu la franja pot ser molt amunt, on gairebé
no hi ha terreny, i quasi tota la neu ser més avall, a clapes: el 15-12-2026, al Prepirineu, sortia 2.600 m i 1.149 de les 1.152 ha
nevades eren més avall. Si més de la meitat de la neu és per sota, no es dona cap altitud. Per saber-ho cal la superfície de cada
franja: dades/cota/franges_ha.json, que posa() copia al perfil de cada zona d'actual.json (camp «ha»).

La mateixa regla és a index.html, panell.html i butlleti.html (iniciZona); .github/scripts/prova_inici_neu.py comprova que coincideixen.

Per refer la taula (només si canvien les zones o el model del terreny; sense Earth Engine):
  python scripts/franges_ha.py --cau <carpeta de motor.capes_fixes>
"""
import json
import os
import sys

ARREL = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
F_HA = os.path.join(ARREL, 'dades', 'cota', 'franges_ha.json')
LLINDAR_INICI, COTA_TOP = 20, 3100
REGIONS = ('andorra', 'arago', 'catalunya-nord-arieja', 'luchon-navarra')
CATALUNYA = 'catalunya'


def taula(regio=CATALUNYA):
    with open(F_HA, encoding='utf-8') as f:
        return json.load(f)['regions'][regio]


def posa(zones, regio=CATALUNYA):
    """Afegeix «ha» al perfil de cada zona d'un actual.json."""
    t = taula(regio)
    for n, z in zones.items():
        if z.get('perfil') and len(t.get(n) or []) == len(z['perfil']['franges']):
            z['perfil']['ha'] = t[n]
    return zones


def inici(pf, llista=None):
    """Altitud (m) on comença la neu, o None. Sense llista, la de tota la zona, que no es dona si la neu és sobretot més avall."""
    fr = [int(x.split('-')[0]) for x in pf['franges']]
    c = next((a for a, v in zip(fr, llista or pf['total']) if a < COTA_TOP and v is not None and v >= LLINDAR_INICI), None)
    if c is None or llista or not pf.get('ha'):
        return c
    neu = [(v or 0) * h for v, h in zip(pf['total'], pf['ha'])]
    return None if sum(n for a, n in zip(fr, neu) if a < c) > sum(neu) / 2 else c


def calcula(cau):
    """Catalunya, de la hipsometria del simulador de cota (franges de 10 m); les altres regions, de la graella del seu motor."""
    import numpy as np
    sys.path[:0] = [os.path.join(ARREL, 'scripts'), os.path.join(ARREL, 'qualitat', 'recalcul')]
    with open(os.path.join(ARREL, 'dades', 'cota', 'hipsometria.json'), encoding='utf-8') as f:
        h = json.load(f)
    out = {CATALUNYA: {}}
    for n, z in h['zones'].items():
        s = np.sum([z[k] for k in z], axis=0)
        a = [(lo - h['base']) // h['pas'] for lo in range(1000, 3200, 100)]
        out[CATALUNYA][n] = [round(float(s[i:i + 100 // h['pas']].sum())) for i in a]
    import motor
    import neu_regio
    for r in REGIONS:
        neu_regio.configura(r)
        c = motor.capes_fixes(cau)
        ha = motor.RES ** 2 / 1e4
        compta = lambda m: [round(float(x) * ha) for x in np.bincount(c['franja'][m & c['rang'] & ~c['aigua']], minlength=motor.web.N_FRANGES)]
        out[r] = {neu_regio.TOTA: compta(c['zona'] > 0)}
        out[r].update({n: compta(c['zona'] == i) for i, n in enumerate(c['noms'], 1)})
    return out


if __name__ == '__main__':
    dades = {'que': 'Hectàrees de terreny per franja de 100 m i zona (scripts/franges_ha.py). La primera franja és la de «franges» d\'actual.json.',
             'regions': calcula(sys.argv[sys.argv.index('--cau') + 1])}
    with open(F_HA, 'w', encoding='utf-8') as f:
        json.dump(dades, f, ensure_ascii=False, separators=(',', ':'))
    for r in (CATALUNYA,) + REGIONS:
        p = os.path.join(ARREL, '' if r == CATALUNYA else r, 'dades', 'actual.json')
        with open(p, encoding='utf-8') as f:
            brut = f.read()
        act = json.loads(brut)
        posa(act['zones'], r)
        for n, z in act['zones'].items():      # contrast: % × hectàrees ha de fer la superfície nevada publicada
            pf = z.get('perfil') or {}
            if pf.get('ha'):
                s = sum((v or 0) * x / 100 for v, x in zip(pf['total'], pf['ha']))
                print('%-24s %-36s %7.0f ha del perfil, %7s publicades, inici %s' % (r, n, s, z['neu_est_ha'], inici(pf)))
            else:
                print(r, n, 'SENSE HECTÀREES')
        json.dump(act, open('/tmp/act_%s.json' % r, 'w', encoding='utf-8'), ensure_ascii=False)
