"""Gruix de neu entre dos dies, per a la crònica setmanal i l'informe mensual. No fa servir Earth Engine.

MESURAT (compara, frase, frase_mesurat): el gruix del migdia de cada estació de la XEMA de 2.000 m o més (dades/gruix/dies/,
scripts/gruix_dies.py). La mitjana és sempre de les mateixes estacions els dos dies: les que tenen lectura tots dos.
Una estació puja o baixa a partir de CANVI_CM. Dues lectures del migdia, en dies tranquils i amb 10 cm de neu o més, es diferencien en menys
d'1,8 cm el 95 % de les vegades (1.708 casos des del 2021, segones diferències); el web compta 1-2 cm de soroll (validacio.html).

ESTIMAT (compara_cims, frase_cims): el canvi en 7 dies als cims amb fitxa, amb el càlcul, el llindar i el marge de cada fitxa
(scripts/gruix_cims.js, gruix.js). Només de desembre a abril, els mesos amb què s'ha comprovat (qualitat/gruix/valida_canvi.js).
"""
import datetime as dt
import json
import os
import re
import subprocess

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
Z_MIN, MIN_ESTACIONS, ENRERE = 2000, 5, 2     # si aquell dia falta la lectura, la d'un o dos dies abans
CANVI_CM = 3      # el mateix llindar que el mapa «Canvi 24 h» (com-funciona.html)
MESOS_CIMS = (12, 1, 2, 3, 4)
PIC_CM = 5        # si entremig la mitjana ha passat els dos extrems de tants cm o més, es diu: «de 17 a 20 cm» no explica una setmana que ha arribat a 26
Z_PROVA = 2700    # m: més amunt no hi ha estacions i el sentit del canvi estimat als cims no s'ha pogut comprovar

T = {
    'ca': {'passa': 'A les {0} estacions de neu de 2.000 m o més, el gruix mesurat ha passat de {1} cm de mitjana ({2}) a {3} cm ({4}).',
           'igual': 'A les {0} estacions de neu de 2.000 m o més, el gruix mesurat continua a {3} cm de mitjana ({4}).',
           'cap': 'A les {0} estacions de neu de 2.000 m o més, gairebé no hi ha neu: {3} cm de mitjana ({4}).',
           'max': ' La que més en té és la {0}, amb {1} cm', 'maxs': ' Les que més en tenen són les {0}, amb {1} cm', 'puja': ', i la que més n\'ha guanyat, la {0} (+{1} cm).', 'puja_ella': ', i també és la que més n\'ha guanyat (+{1} cm).', 'baixa': ', i cap no n\'ha guanyat.', 'punt': '.'},
    'es': {'passa': 'En las {0} estaciones de nieve de 2.000 m o más, el espesor medido ha pasado de {1} cm de media ({2}) a {3} cm ({4}).',
           'igual': 'En las {0} estaciones de nieve de 2.000 m o más, el espesor medido sigue en {3} cm de media ({4}).',
           'cap': 'En las {0} estaciones de nieve de 2.000 m o más casi no hay nieve: {3} cm de media ({4}).',
           'max': ' La que más tiene es la {0}, con {1} cm', 'maxs': ' Las que más tienen son las {0}, con {1} cm', 'puja': ', y la que más ha ganado, la {0} (+{1} cm).', 'puja_ella': ', y también es la que más ha ganado (+{1} cm).', 'baixa': ', y ninguna ha ganado.', 'punt': '.'},
    'en': {'passa': 'At the {0} snow stations at 2,000 m or higher, the measured depth went from {1} cm on average ({2}) to {3} cm ({4}).',
           'igual': 'At the {0} snow stations at 2,000 m or higher, the measured depth is still {3} cm on average ({4}).',
           'cap': 'There is hardly any snow at the {0} snow stations at 2,000 m or higher: {3} cm on average ({4}).',
           'max': ' {0} has the most, with {1} cm', 'maxs': ' {0} have the most, with {1} cm', 'puja': ', and {0} gained the most (+{1} cm).', 'puja_ella': ', and it also gained the most (+{1} cm).', 'baixa': ', and none gained any.', 'punt': '.'},
}


def compara(inici, fi, amb_est=False):
    """Gruix mitjà el dia «inici» i el dia «fi» (dates de la mateixa temporada). None si no hi ha prou estacions.
    amb_est: hi afegeix cada estació, [codi, nom, cm abans, cm després], de la que més ha guanyat a la que més ha perdut."""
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
    est, codis = {}, {e['n']: c for c, e in d['est'].items()}
    for codi, e in d['est'].items():
        v0, v1 = valor(e['g'], k0), valor(e['g'], k1)
        if len(codi) == 2 and e['z'] >= Z_MIN and v0 is not None and v1 is not None:      # codis de dues lletres: XEMA
            est[e['n']] = (v0, v1)
    if len(est) < MIN_ESTACIONS:
        return None
    # El dia que la mitjana de les mateixes estacions ha estat més alta entremig, i la nevada que l'hi ha portat (scripts/nevades.py)
    pic = None
    if amb_est:
        series = [e['g'] for codi, e in d['est'].items() if len(codi) == 2 and e['n'] in est]
        mitj = {k: sum(v) / len(v) for k in range(k0 + 1, k1) for v in [[valor(g, k) for g in series]] if None not in v}
        extrems = [sum(v[i] for v in est.values()) / len(est) for i in (0, 1)]
        k = max(mitj, key=mitj.get, default=None)
        if k is not None and mitj[k] >= max(extrems) + PIC_CM:
            dia = (ini + dt.timedelta(days=k)).isoformat()
            pic = {'dia': dia, 'cm': round(mitj[k])}
            n = [e for e in nevades(a) if e[0] < dia <= e[1]]
            if n:
                pic['nevada'] = n[0]
    mes = max(est, key=lambda n: est[n][1])
    empat = sorted(n for n in est if est[n][1] == est[mes][1])      # si n'hi ha més d'una amb el màxim, es diuen totes
    puja = max(est, key=lambda n: est[n][1] - est[n][0])
    return {**({'pic': pic} if pic else {}), **({'est': sorted(([codis[n], n, v[0], v[1]] for n, v in est.items()), key=lambda e: (e[2] - e[3], -e[3], e[1]))} if amb_est else {}),
            'dia0': inici.isoformat(), 'dia': fi.isoformat(), 'n': len(est), 'cm0': round(sum(v[0] for v in est.values()) / len(est)),
            'cm': round(sum(v[1] for v in est.values()) / len(est)), 'mes': [mes, est[mes][1]], **({'mes_n': empat} if len(empat) > 1 else {}), 'puja': [puja, est[puja][1] - est[puja][0]]}


def nevades(any_):
    """[[primer migdia, últim migdia]] de les nevades mesurades a les estacions (dades/nevades/AAAA.json, scripts/nevades.py)."""
    try:
        with open(os.path.join(ARREL, 'dades', 'nevades', '%d.json' % any_), encoding='utf-8') as fh:
            return [[e['inici'], e['fi']] for e in json.load(fh)['nevades']]
    except (OSError, ValueError, KeyError):
        return []


def f(t, *v):
    for i, x in enumerate(v):
        t = t.replace('{%d}' % i, str(x))
    return t


def net(t):
    return re.sub(r'(\d) (cm|m)\b', '\\1\u00a0\\2', t)


def frase(g, l, data):
    """data(iso, l): com s'escriu el dia."""
    L = T[l]

    def nom(n):
        if n.startswith('el '):      # el Port del Comte
            return n[3:] if l == 'en' else 'd' + n
        return n if l == 'en' else ("d'" if l == 'ca' and n[0].upper() in 'AEIOUÀÈÉÍÒÓÚH' else 'de ') + n
    t = f(L['cap' if max(g['cm'], g['cm0']) < 3 else 'igual' if g['cm'] == g['cm0'] else 'passa'], g['n'], g['cm0'], data(g['dia0'], l), g['cm'], data(g['dia'], l))
    if g['mes'][1] >= 3:
        unes = g.get('mes_n') if len(g.get('mes_n') or []) <= 3 else None
        t += f(L['maxs'], enumera([nom(n) for n in unes], l), g['mes'][1]) if unes else f(L['max'], nom(g['mes'][0]), g['mes'][1])
        if g['puja'][1] >= 3:
            t += f(L['puja_ella' if not unes and g['puja'][0] == g['mes'][0] else 'puja'], nom(g['puja'][0]), g['puja'][1])
        else:
            t += L['baixa'] if g['puja'][1] <= 0 else L['punt']
    return net(t)


# ---------------------------------------------------------------- on puja i on baixa (crònica setmanal)
P = {
    'ca': {'u': 'un', 'i': ' i ', 'pic': ' Entremig, el {0}, havia arribat a {1} cm{2}.', 'pic_nevada': ' amb la nevada {0}', 'puja': ' Ha pujat a {0} estacions{1}.', 'puja1': ' Ha pujat {1}.', 'puja_tot': ' Ha pujat a totes{1}.', 'puja0': ' No ha pujat a cap.',
           'baixa': ' Ha baixat a {0} estacions{1}.', 'baixa1': ' Ha baixat {1}.', 'baixa_tot': ' Ha baixat a totes{1}.', 'baixa0': ' No ha baixat a cap.', 'mes': ', sobretot ', 'dos': ': ',
           'cap': ' A cap no ha canviat 3 cm o més, i menys pot ser soroll del sensor.',
           'poc': ' A les altres {0} ha canviat menys de 3 cm, que pot ser soroll del sensor.', 'poc1': ' A l\'altra ha canviat menys de 3 cm, que pot ser soroll del sensor.',
           'max': ' On n\'hi ha més és {0}, amb {1} cm.', 'fos': ' Que baixi no vol dir sempre que es fongui: la neu també s\'assenta i el vent se l\'emporta.',
           'est': 'On no hi ha estació, el gruix es calcula al mapa (estimació BETA). Dels {0} cims amb fitxa, ', 'e_puja': 'puja a {0}, {1}', 'e_baixa': 'baixa a {0}, {1}', 'e_i_baixa': ', i baixa a {0}, {1}',
           'e_no_baixa': ', i no baixa a cap', 'e_no_puja': ', i no puja a cap', 'e_tots': 'repartits per totes les zones', 'e_resta': '; als altres {0} el canvi no arriba a {1} cm i no se sap si puja o baixa.', 'e_resta1': '; a l\'altre el canvi no arriba a {1} cm i no se sap si puja o baixa.',
           'e_cap': 'On no hi ha estació, el gruix es calcula al mapa (estimació BETA). A cap dels {0} cims amb fitxa no hi surt un canvi prou clar, de {1} cm o més, per dir si puja o baixa.',
           'e_mes': ' On més puja és {0}: uns {1} cm', 'e_menys': ' On més baixa és {0}: uns {1} cm', 'e_mes_s': ' El que més puja són uns {1} cm', 'e_menys_s': ' El que més baixa són uns {1} cm',
           'e_marge': ', i 8 de cada 10 vegades el canvi real és entre {0} i {1} cm.', 'e_prova': ' Fins a 2.700 m, comprovat a les estacions, el sentit d\'un canvi així s\'encerta el {0} % de les vegades; més amunt no s\'ha pogut comprovar{1}.', 'e_n': (', i un d\'aquests {1} cims hi és', ', i {0} d\'aquests {1} cims hi són'),
           'e_alts': (' Aquest cim passa dels 2.700 m, on el càlcul no s\'ha pogut comprovar amb cap estació.', ' Tots dos passen dels 2.700 m, on el càlcul no s\'ha pogut comprovar amb cap estació.', ' Tots aquests cims passen dels 2.700 m, on el càlcul no s\'ha pogut comprovar amb cap estació.')},
    'es': {'u': 'una', 'i': ' y ', 'pic': ' Entre medias, el {0}, había llegado a {1} cm{2}.', 'pic_nevada': ' con la nevada {0}', 'puja': ' Ha subido en {0} estaciones{1}.', 'puja1': ' Ha subido {1}.', 'puja_tot': ' Ha subido en todas{1}.', 'puja0': ' No ha subido en ninguna.',
           'baixa': ' Ha bajado en {0} estaciones{1}.', 'baixa1': ' Ha bajado {1}.', 'baixa_tot': ' Ha bajado en todas{1}.', 'baixa0': ' No ha bajado en ninguna.', 'mes': ', sobre todo ', 'dos': ': ',
           'cap': ' En ninguna ha cambiado 3 cm o más, y menos puede ser ruido del sensor.',
           'poc': ' En las otras {0} ha cambiado menos de 3 cm, que puede ser ruido del sensor.', 'poc1': ' En la otra ha cambiado menos de 3 cm, que puede ser ruido del sensor.',
           'max': ' Donde más hay es {0}, con {1} cm.', 'fos': ' Que baje no siempre significa que se funda: la nieve también se asienta y el viento se la lleva.',
           'est': 'Donde no hay estación, el espesor se calcula en el mapa (estimación BETA). De las {0} cimas con ficha, ', 'e_puja': 'sube en {0}, {1}', 'e_baixa': 'baja en {0}, {1}', 'e_i_baixa': ', y baja en {0}, {1}',
           'e_no_baixa': ', y no baja en ninguna', 'e_no_puja': ', y no sube en ninguna', 'e_tots': 'repartidas por todas las zonas', 'e_resta': '; en las otras {0} el cambio no llega a {1} cm y no se sabe si sube o baja.', 'e_resta1': '; en la otra el cambio no llega a {1} cm y no se sabe si sube o baja.',
           'e_cap': 'Donde no hay estación, el espesor se calcula en el mapa (estimación BETA). En ninguna de las {0} cimas con ficha sale un cambio lo bastante claro, de {1} cm o más, para decir si sube o baja.',
           'e_mes': ' Donde más sube es {0}: unos {1} cm', 'e_menys': ' Donde más baja es {0}: unos {1} cm', 'e_mes_s': ' Lo que más sube son unos {1} cm', 'e_menys_s': ' Lo que más baja son unos {1} cm',
           'e_marge': ', y 8 de cada 10 veces el cambio real está entre {0} y {1} cm.', 'e_prova': ' Hasta 2.700 m, comprobado en las estaciones, el sentido de un cambio así se acierta el {0} % de las veces; más arriba no se ha podido comprobar{1}.', 'e_n': (', y una de estas {1} cimas lo supera', ', y {0} de estas {1} cimas lo superan'),
           'e_alts': (' Esta cima pasa de 2.700 m, donde el cálculo no se ha podido comprobar con ninguna estación.', ' Las dos pasan de 2.700 m, donde el cálculo no se ha podido comprobar con ninguna estación.', ' Todas estas cimas pasan de 2.700 m, donde el cálculo no se ha podido comprobar con ninguna estación.')},
    'en': {'u': 'one', 'i': ' and ', 'pic': ' In between, on {0}, it had reached {1} cm{2}.', 'pic_nevada': ' with the snowfall {0}', 'puja': ' It rose at {0} stations{1}.', 'puja1': ' It rose {1}.', 'puja_tot': ' It rose at all of them{1}.', 'puja0': ' It rose at none.',
           'baixa': ' It fell at {0} stations{1}.', 'baixa1': ' It fell {1}.', 'baixa_tot': ' It fell at all of them{1}.', 'baixa0': ' It fell at none.', 'mes': ', most of all ', 'dos': ': ',
           'cap': ' At none did it change by 3 cm or more, and less than that may be sensor noise.',
           'poc': ' At the other {0} it changed by less than 3 cm, which may be sensor noise.', 'poc1': ' At the other one it changed by less than 3 cm, which may be sensor noise.',
           'max': ' The deepest snow is {0}, with {1} cm.', 'fos': ' A fall does not always mean melting: snow also settles, and wind carries it away.',
           'est': 'Where there is no station, depth is calculated on the map (BETA estimate). Of the {0} peaks with their own page, ', 'e_puja': 'it rises at {0}, {1}', 'e_baixa': 'it falls at {0}, {1}', 'e_i_baixa': ', and falls at {0}, {1}',
           'e_no_baixa': ', and falls at none', 'e_no_puja': ', and rises at none', 'e_tots': 'spread over every zone', 'e_resta': '; at the other {0} the change is less than {1} cm, too small to tell up from down.', 'e_resta1': '; at the other one the change is less than {1} cm, too small to tell up from down.',
           'e_cap': 'Where there is no station, depth is calculated on the map (BETA estimate). At none of the {0} peaks with their own page is the change clear enough, {1} cm or more, to tell up from down.',
           'e_mes': ' It rises most {0}: about {1} cm', 'e_menys': ' It falls most {0}: about {1} cm', 'e_mes_s': ' The largest rise is about {1} cm', 'e_menys_s': ' The largest fall is about {1} cm',
           'e_marge': ', and 8 times out of 10 the real change is between {0} and {1} cm.', 'e_prova': ' Up to 2,700 m, checked at the stations, the direction of a change like this is right {0} % of the time; higher up it could not be checked{1}.', 'e_n': (', and one of these {1} peaks is above that', ', and {0} of these {1} peaks are above that'),
           'e_alts': (' This peak is above 2,700 m, where no station could check the calculation.', ' Both are above 2,700 m, where no station could check the calculation.', ' All these peaks are above 2,700 m, where no station could check the calculation.')},
}
QUANTS = 3      # estacions que es diuen pel nom


def enumera(v, l):
    if l == 'en':       # «at Boí, Espot and Certascan»: la preposició, només un cop
        v = v[:1] + [re.sub(r'^(at|in) ', '', x) for x in v[1:]]
    return v[0] if len(v) == 1 else ', '.join(v[:-1]) + P[l]['i'] + v[-1]


def sg(x):
    return ('+%d' % x) if x > 0 else ('−%d' % -x) if x < 0 else '0'


# Titular de la crònica les setmanes sense cap imatge clara nova: el que han mesurat les estacions. {0} cm abans, {1} cm després
TITOL = {
    'ca': {'puja': 'Les estacions altes mesuren més neu: de {0} a {1} cm de mitjana', 'baixa': 'Les estacions altes mesuren menys neu: de {0} a {1} cm de mitjana',
           'igual': 'Gruix gairebé igual a les estacions altes: {1} cm de mitjana', 'cap': 'Les estacions altes gairebé no mesuren neu'},
    'es': {'puja': 'Las estaciones altas miden más nieve: de {0} a {1} cm de media', 'baixa': 'Las estaciones altas miden menos nieve: de {0} a {1} cm de media',
           'igual': 'Espesor casi igual en las estaciones altas: {1} cm de media', 'cap': 'Las estaciones altas apenas miden nieve'},
    'en': {'puja': 'High stations measure more snow: from {0} to {1} cm on average', 'baixa': 'High stations measure less snow: from {0} to {1} cm on average',
           'igual': 'Snow depth almost unchanged at high stations: {1} cm on average', 'cap': 'High stations measure almost no snow'},
}


def titol(g, l):
    """g: compara(..., amb_est=True). El canvi es mira amb les lectures senceres: 17 i 20 cm arrodonits poden ser 2 cm de diferència."""
    dif = sum(b - a for _, _, a, b in g['est']) / len(g['est'])
    quin = 'cap' if max(g['cm'], g['cm0']) < 3 else 'puja' if dif >= CANVI_CM else 'baixa' if dif <= -CANVI_CM else 'igual'
    return net(f(TITOL[l][quin], g['cm0'], g['cm']))


def frase_mesurat(g, l, data, periode=None):
    """La frase de sempre (mitjana dels dos dies) i, a continuació, on ha pujat i on ha baixat. g: compara(..., amb_est=True).
    periode(dia0, dia1, l): «del 17 al 23 de desembre», per dir de quina nevada ve el màxim de la setmana."""
    from fitxes_gruix import a_lloc      # «a la Bonaigua», «al Cadí Nord»: com la pàgina de cada estació
    L, F = P[l], T[l]
    t = f(F['cap' if max(g['cm'], g['cm0']) < 3 else 'igual' if g['cm'] == g['cm0'] else 'passa'], g['n'], g['cm0'], data(g['dia0'], l), g['cm'], data(g['dia'], l))
    if g.get('pic'):
        p = g['pic']
        t += f(L['pic'], data(p['dia'], l), p['cm'], f(L['pic_nevada'], periode(*p['nevada'], l)) if periode and p.get('nevada') else '')
    dif = [(a_lloc(c, n, l), b - a) for c, n, a, b in g['est']]
    puja, baixa = [e for e in dif if e[1] >= CANVI_CM], [e for e in dif[::-1] if e[1] <= -CANVI_CM]
    poc = g['n'] - len(puja) - len(baixa)

    def llista(v):
        return enumera(['%s (%s cm)' % (on, sg(d)) for on, d in v[:QUANTS]], l)
    if not puja and not baixa:
        t += L['cap']
    else:
        for quin, v in (('puja', puja), ('baixa', baixa)):
            if len(v) == 1:
                t += f(L[quin + '1'], 1, llista(v))
            elif v:
                t += f(L[quin + ('_tot' if len(v) == g['n'] else '')], len(v), L['mes' if len(v) > QUANTS else 'dos'] + llista(v))
            elif poc:      # si no, «a totes» ja ho diu
                t += L[quin + '0']
        if poc:
            t += f(L['poc1' if poc == 1 else 'poc'], poc)
    mx = max(e[3] for e in g['est'])
    if mx >= CANVI_CM:
        t += f(L['max'], enumera([a_lloc(e[0], e[1], l) for e in g['est'] if e[3] == mx], l), mx)
    if baixa:
        t += L['fos']
    return net(t)


def compara_cims(fi):
    """Canvi estimat dels 7 dies que acaben «fi» als cims amb fitxa. None fora dels mesos comprovats o si no es pot calcular: la crònica
    surt igualment, sense aquest paràgraf."""
    if fi.month not in MESOS_CIMS:
        return None
    try:
        r = subprocess.run(['node', os.path.join(ARREL, 'scripts', 'gruix_cims.js'), fi.isoformat()], capture_output=True, text=True, timeout=120)
        c = json.loads(r.stdout) if r.returncode == 0 else None
    except (OSError, ValueError, subprocess.SubprocessError) as e:
        r, c = None, None
        print('::warning::Canvi de gruix estimat als cims: %s' % e)
    if r and r.returncode:
        print('::warning::Canvi de gruix estimat als cims: %s' % r.stderr.strip()[-300:])
    return c


def frase_cims(c, l, a_cim, a_zona, zones):
    """a_cim(id, l), a_zona(zona, l): «al Montardo», «a l'Aran». zones: totes les zones, en l'ordre en què s'escriuen."""
    L, tots = P[l], c['cims']
    puja, baixa = ([k for k, e in tots.items() if e['v'] is not None and e['v'] * s > 0] for s in (1, -1))
    if not puja and not baixa:
        return net(f(L['e_cap'], len(tots), c['llindar']))

    def quants(v):
        return L['u'] if len(v) == 1 else len(v)

    def on(v):
        z = [x for x in zones if any(tots[k]['zona'] == x for k in v)]
        return L['e_tots'] if len(z) == len(zones) else enumera([a_zona(x, l) for x in z], l)

    def extrem(v, s, clau):
        mx = max(tots[k]['v'] * s for k in v) * s
        q = [k for k in v if tots[k]['v'] == mx]      # empatats a 5 cm: tots, amb el marge més ample
        return (f(L[clau + ('_s' if len(q) > 3 else '')], enumera([a_cim(k, l) for k in q], l), sg(mx))
                + f(L['e_marge'], sg(min(tots[k]['p10'] for k in q)), sg(max(tots[k]['p90'] for k in q))))
    t = f(L['est'], len(tots))
    if puja:
        t += f(L['e_puja'], quants(puja), on(puja)) + (f(L['e_i_baixa'], quants(baixa), on(baixa)) if baixa else L['e_no_baixa'])
    else:
        t += f(L['e_baixa'], quants(baixa), on(baixa)) + L['e_no_puja']
    resta = len(tots) - len(puja) - len(baixa)
    t += f(L['e_resta1' if resta == 1 else 'e_resta'], resta, c['llindar']) if resta else '.'
    t += (extrem(puja, 1, 'e_mes') if puja else '') + (extrem(baixa, -1, 'e_menys') if baixa else '')
    # L'encert només val fins a Z_PROVA: si tots els cims que canvien són més alts, no es diu cap percentatge
    n, m = sum((tots[k].get('alt') or 0) > Z_PROVA for k in puja + baixa), len(puja) + len(baixa)
    if n == m:
        return net(t + L['e_alts'][min(m, 3) - 1])
    return net(t + f(L['e_prova'], round(100 * c['encert']), f(L['e_n'][n > 1], n, m) if n else ''))
