"""Gruix de neu mesurat a les estacions catalanes altes entre dos dies, per a la crònica setmanal i l'informe mensual.

Són mesures, no l'estimació del mapa: el gruix del migdia de cada estació de la XEMA de 2.000 m o més (dades/gruix/dies/,
scripts/gruix_dies.py). La mitjana és sempre de les mateixes estacions els dos dies: les que tenen lectura tots dos.
"""
import datetime as dt
import json
import os

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
Z_MIN, MIN_ESTACIONS, ENRERE = 2000, 5, 2     # si aquell dia falta la lectura, la d'un o dos dies abans

T = {
    'ca': {'passa': 'A les {0} estacions de neu de 2.000 m o més, el gruix mesurat ha passat de {1} cm de mitjana ({2}) a {3} cm ({4}).',
           'igual': 'A les {0} estacions de neu de 2.000 m o més, el gruix mesurat continua a {3} cm de mitjana ({4}).',
           'cap': 'A les {0} estacions de neu de 2.000 m o més, gairebé no hi ha neu: {3} cm de mitjana ({4}).',
           'max': ' La que més en té és la {0}, amb {1} cm', 'puja': ', i la que més n\'ha guanyat, la {0} (+{1} cm).', 'puja_ella': ', i també és la que més n\'ha guanyat (+{1} cm).', 'baixa': ', i cap no n\'ha guanyat.', 'punt': '.'},
    'es': {'passa': 'En las {0} estaciones de nieve de 2.000 m o más, el espesor medido ha pasado de {1} cm de media ({2}) a {3} cm ({4}).',
           'igual': 'En las {0} estaciones de nieve de 2.000 m o más, el espesor medido sigue en {3} cm de media ({4}).',
           'cap': 'En las {0} estaciones de nieve de 2.000 m o más casi no hay nieve: {3} cm de media ({4}).',
           'max': ' La que más tiene es la {0}, con {1} cm', 'puja': ', y la que más ha ganado, la {0} (+{1} cm).', 'puja_ella': ', y también es la que más ha ganado (+{1} cm).', 'baixa': ', y ninguna ha ganado.', 'punt': '.'},
    'en': {'passa': 'At the {0} snow stations at 2,000 m or higher, the measured depth went from {1} cm on average ({2}) to {3} cm ({4}).',
           'igual': 'At the {0} snow stations at 2,000 m or higher, the measured depth is still {3} cm on average ({4}).',
           'cap': 'There is hardly any snow at the {0} snow stations at 2,000 m or higher: {3} cm on average ({4}).',
           'max': ' {0} has the most, with {1} cm', 'puja': ', and {0} gained the most (+{1} cm).', 'puja_ella': ', and it also gained the most (+{1} cm).', 'baixa': ', and none gained any.', 'punt': '.'},
}


def compara(inici, fi):
    """Gruix mitjà el dia «inici» i el dia «fi» (dates de la mateixa temporada). None si no hi ha prou estacions."""
    a = fi.year - (fi.month < 8)
    try:
        with open(os.path.join(ARREL, 'dades', 'gruix', 'dies', '%d.json' % a), encoding='utf-8') as f:
            d = json.load(f)
    except OSError:
        return None
    ini = dt.date.fromisoformat(d['inici'])
    k0, k1 = (inici - ini).days, (fi - ini).days
    if k0 < 0 or k1 <= k0:
        return None

    def valor(g, k):
        return next((g[i] for i in range(k, max(-1, k - ENRERE - 1), -1) if i < len(g) and g[i] is not None), None)
    est = {}
    for codi, e in d['est'].items():
        v0, v1 = valor(e['g'], k0), valor(e['g'], k1)
        if len(codi) == 2 and e['z'] >= Z_MIN and v0 is not None and v1 is not None:      # codis de dues lletres: XEMA
            est[e['n']] = (v0, v1)
    if len(est) < MIN_ESTACIONS:
        return None
    mes = max(est, key=lambda n: est[n][1])
    puja = max(est, key=lambda n: est[n][1] - est[n][0])
    return {'dia0': inici.isoformat(), 'dia': fi.isoformat(), 'n': len(est), 'cm0': round(sum(v[0] for v in est.values()) / len(est)),
            'cm': round(sum(v[1] for v in est.values()) / len(est)), 'mes': [mes, est[mes][1]], 'puja': [puja, est[puja][1] - est[puja][0]]}


def frase(g, l, data):
    """data(iso, l): com s'escriu el dia."""
    L = T[l]

    def nom(n):
        if n.startswith('el '):      # el Port del Comte
            return n[3:] if l == 'en' else 'd' + n
        return n if l == 'en' else ("d'" if l == 'ca' and n[0].upper() in 'AEIOUÀÈÉÍÒÓÚH' else 'de ') + n

    def f(t, *v):
        for i, x in enumerate(v):
            t = t.replace('{%d}' % i, str(x))
        return t
    t = f(L['cap' if max(g['cm'], g['cm0']) < 3 else 'igual' if g['cm'] == g['cm0'] else 'passa'], g['n'], g['cm0'], data(g['dia0'], l), g['cm'], data(g['dia'], l))
    if g['mes'][1] >= 3:
        t += f(L['max'], nom(g['mes'][0]), g['mes'][1])
        if g['puja'][1] >= 3:
            t += f(L['puja_ella' if g['puja'][0] == g['mes'][0] else 'puja'], nom(g['puja'][0]), g['puja'][1])
        else:
            t += L['baixa'] if g['puja'][1] <= 0 else L['punt']
    return t.replace(' cm', '\u00a0cm').replace('000 m ', '000\u00a0m ')
