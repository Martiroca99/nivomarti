"""«Ha nevat»: quant ha pujat el gruix de neu a les estacions del Meteocat (XEMA), per als avisos del racó (scripts/avisos.py).

És una observació, mai una previsió. Es prova amb els hiverns passats a qualitat/avisos/prova_neu_mesurada.py, que fa servir
aquest mateix fitxer.

GUANYAT   Gruix d'ara menys el més baix de les últimes 24 hores, tots dos com a mediana de tres hores: un pic d'una o dues
          lectures no hi compta. No és la suma de la neu caiguda: la que s'assenta mentre neva no s'hi veu.
HI HA NEVAT  si una estació de la zona ha guanyat MIN_CM o més i, a més,
          - la temperatura mentre pujava era de T_MAX o menys (si no, és herba, un objecte o el sensor que balla);
          - cap lectura no puja més de SALT cm respecte de l'anterior (això ja no és neu, és el sensor);
          - una altra estació, a menys de VEINA_KM, també ha guanyat VEINA_CM o més. Un sensor sol no fa saltar mai cap avís.
ESTACIONS Les de 1.500 m o més de cada zona. A Espot i a Salòria, les dues de la Pallaresa, el vent s'emporta la neu: no fan
          saltar avisos, però sí que confirmen els d'una altra. Per a la Pallaresa compten Bonaigua i Certascan, que són just
          al límit (a 2 i 3 km); per a la Ribagorçana, a més de Boí, Lac Redon (a 2,5 km i de la mateixa conca). La resta de
          veïnes no es presten: amb vent del nord neva a un vessant i a l'altre no.
UN AVÍS PER NEVADA  Després d'un avís, la zona calla ESPERA hores, si no és que una estació guanya MES_CM més que quan es va avisar.
TOT EL PIRINEU  Quan hi ha neu nova a TOT_ESTACIONS estacions o més.
SENSE LECTURES  Una estació que fa més de tres hores que calla no compta. Si les seves lectures arriben tard, com va passar a Malniu el
          desembre del 2026, la nevada es queda sense avís: val més això que avisar amb dades velles.
"""
import datetime as dt
import json
import math
import statistics
import urllib.parse
import urllib.request

H = 3600
MIN_CM, T_MAX, SALT = 10, 2, 15
VEINA_CM, VEINA_KM = 3, 60
ESPERA, MES_CM = 48, 30
TOT_ESTACIONS = 3
FINESTRA, TRAM, MIN_LECTURES = 24 * H, 3 * H, 4      # quatre de les sis lectures de cada tres hores
MAX_CM = 400
API = 'https://analisi.transparenciacatalunya.cat/resource/nzvn-apee.json?'
GRUIX, TEMP = '38', '32'

ARAN, RIBAGORCANA, PALLARESA = 'Aran - Franja Nord de la Pallaresa', 'Ribagorçana - Vall Fosca', 'Pallaresa'
PERAFITA, CADI, TER, PREPIRINEU = 'Perafita - Puigpedrós', 'Vessant Nord del Cadí - Moixeró', 'Ter - Freser', 'Prepirineu'
TOTA = "Tota l'àrea"
# codi: (nom, altitud, latitud, longitud, zones on fa saltar avisos)
ESTACIONS = {
    'Z6': ('Sasseuva', 2226, 42.7701, 0.732, (ARAN,)),
    'VS': ('Lac Redon', 2245, 42.6384, 0.7789, (ARAN, RIBAGORCANA)),
    'Z1': ('Bonaigua', 2262, 42.6469, 0.9849, (ARAN, PALLARESA)),
    'Z5': ('Certascan', 2398, 42.7003, 1.272, (ARAN, PALLARESA)),
    'YT': ('Bonabé', 1691, 42.7509, 1.0753, (ARAN,)),
    'Z2': ('Boí', 2537, 42.466, 0.884, (RIBAGORCANA,)),
    'Z7': ('Espot', 2519, 42.5341, 1.0547, ()),
    'ZB': ('Salòria', 2451, 42.5194, 1.366, ()),
    'Z3': ('Malniu', 2229, 42.4661, 1.7785, (PERAFITA,)),
    'Z9': ('Cadí Nord', 2145, 42.2927, 1.715, (CADI,)),
    'ZE': ('Port del Comte', 2288, 42.1908, 1.5321, (PREPIRINEU,)),
    'DG': ('Núria', 1971, 42.3985, 2.1552, (TER,)),
    'ZC': ('Ulldeter', 2413, 42.421, 2.2459, (TER,)),
}


def km(a, b):
    a, b = ESTACIONS[a], ESTACIONS[b]
    return math.hypot((a[2] - b[2]) * 111.3, (a[3] - b[3]) * 82.1)


def segons(text):
    return int(dt.datetime.fromisoformat(text[:19]).replace(tzinfo=dt.timezone.utc).timestamp())


def baixa(ara):
    """{codi: {'g': [(segons, cm)], 't': [(segons, °C)]}} de les últimes hores."""
    iso = dt.datetime.fromtimestamp(ara - FINESTRA - 2 * TRAM, dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%S')
    q = {'$select': 'codi_estacio,codi_variable,data_lectura,valor_lectura', '$order': 'data_lectura', '$limit': 20000,
         '$where': "codi_estacio in ('%s') AND codi_variable in ('%s','%s') AND data_lectura > '%s'" % ("','".join(ESTACIONS), GRUIX, TEMP, iso)}
    req = urllib.request.Request(API + urllib.parse.urlencode(q), headers={'User-Agent': 'neu-en-xifres-avisos'})
    with urllib.request.urlopen(req, timeout=60) as r:
        files = json.load(r)
    out = {}
    for f in files:
        try:
            v = float(f['valor_lectura'])
        except (KeyError, TypeError, ValueError):
            continue
        out.setdefault(f['codi_estacio'], {'g': [], 't': []})['g' if f['codi_variable'] == GRUIX else 't'].append((segons(f['data_lectura']), v))
    if not any(s['g'] for s in out.values()):
        raise ValueError('cap lectura de gruix')
    return out


def neteja(lectures):
    """Sense valors impossibles ni pics: una lectura que se separa cap al mateix costat de les tres hores d'abans i de les tres
    de després (la regla de netejaGruix, comu.js)."""
    p = [(t, max(0.0, y)) for t, y in lectures if math.isfinite(y) and y <= MAX_CM]
    out = []
    for i, (t, y) in enumerate(p):
        a = [v for u, v in p[max(0, i - 6):i] if t - u <= TRAM]
        d = [v for u, v in p[i + 1:i + 7] if u - t <= TRAM]
        a, d = (statistics.median(x) if len(x) > 1 else None for x in (a, d))
        if a is not None and d is not None:
            m = 8 + 0.1 * max(a, d)
            dolenta = min(y - a, y - d) > m or max(y - a, y - d) < -m
        else:
            r = d if a is None else a
            dolenta = r is not None and abs(y - r) > 20 + 0.1 * r
        if not dolenta:
            out.append((t, y))
    return out


def guany(s, ara):
    """{'cm' guanyats, 'ara' gruix, 't' última lectura, 'temp', 'salt'} d'una estació, o None si li falten massa lectures."""
    ini = ara - FINESTRA
    p = neteja([x for x in s['g'] if ini - TRAM < x[0] <= ara])
    if not p or ara - p[-1][0] > TRAM:
        return None
    trams, j = [], 0
    for i, (t, _) in enumerate(p):
        while p[j][0] <= t - TRAM:
            j += 1
        if t >= ini and i - j + 1 >= MIN_LECTURES:
            trams.append((t, statistics.median(v for _, v in p[j:i + 1])))
    # Cal saber el gruix d'ara i el d'abans de la primera meitat de la finestra
    if not trams or trams[-1][0] != p[-1][0] or trams[0][0] > ini + FINESTRA / 2:
        return None
    t0, base = min(trams, key=lambda x: (x[1], -x[0]))      # l'últim moment amb el gruix més baix: quan comença a pujar
    temps = [v for t, v in s['t'] if t0 - TRAM < t <= ara]
    return {'cm': trams[-1][1] - base, 'ara': trams[-1][1], 't': p[-1][0], 'temp': statistics.median(temps) if temps else None,
            'salt': max([b[1] - a[1] for a, b in zip(p, p[1:]) if a[0] >= t0 - TRAM], default=0)}


def nevant(G):
    """Les estacions on ha nevat: {codi: guany}, a partir de {codi: guany o None} de totes."""
    be = {c: g for c, g in G.items() if g and g['temp'] is not None and g['temp'] <= T_MAX and g['salt'] <= SALT}
    return {c: g for c, g in be.items() if g['cm'] >= MIN_CM and ESTACIONS[c][4]
            and any(d != c and be[d]['cm'] >= VEINA_CM and km(c, d) <= VEINA_KM for d in be)}


def zona_nova(zona, G, neva, abans, ara):
    """L'avís d'una zona, o None: {'mes': si és un segon avís, 'est': [(cm, codi)] de més a menys, 'gruix': {codi: cm}, 'quan'}.
    abans: el que es va desar amb l'últim avís de la zona, {'quan', 'gruix'}."""
    est = [(g['cm'], c) for c, g in neva.items() if zona == TOTA or zona in ESTACIONS[c][4]]
    if len(est) < (TOT_ESTACIONS if zona == TOTA else 1):
        return None
    mes = bool(abans) and ara - abans['quan'] < ESPERA * H
    if mes:
        est = [(G[c]['ara'] - abans['gruix'][c], c) for _, c in est if c in abans['gruix']]
        est = [x for x in est if x[0] >= MES_CM]
        if not est:
            return None
    return {'mes': mes, 'est': sorted(est, reverse=True), 'quan': ara,
            'gruix': {c: g['ara'] for c, g in G.items() if g and (zona == TOTA or zona in ESTACIONS[c][4])}}
