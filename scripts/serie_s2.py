"""Sèrie de Sentinel-2 dia a dia i % respecte a l'habitual: l'única còpia en Python d'aquest càlcul.

La fan servir la crònica i l'informe mensual (scripts/cronica.py), la targeta, els rècords, la story i els tuits
(xarxes/targeta.py). La versió del navegador és serie-s2.js; .github/scripts/prova_serie_s2.py comprova que totes dues
donen el mateix a cada data i a cada zona. Si canvia una regla aquí, ha de canviar allà.

Regles:
- Temporada: de l'1 de novembre a l'1 de juny (dies 0 a 212).
- Un dia compta per a una zona si se'n veia almenys la meitat. L'última imatge sempre compta: és la xifra d'avui.
- Entre dues imatges clares es fa una recta, només si són a 15 dies o menys. Fora d'això el valor és desconegut
  (None), mai zero. Calen 3 imatges per tenir sèrie.
- Posició entre temporades: 1 + les altres amb més neu aquell mateix dia. Cal que sigui el dia de la imatge, 5 temporades
  més per comparar, la zona vista almenys a mitges i una mitjana del 5 % de la zona o més.
- L'habitual és la mitjana de les altres temporades el mateix dia (3 o més). «Normal» és el seu terç central (5 o més).
"""
import datetime as dt
import math

N_DIES = 212        # de l'1 de novembre (dia 0) a l'1 de juny
MAX_FORAT = 15      # dies: més enllà, entre dues imatges clares no s'interpola
MAX_TAPAT = 50      # % de la zona sense dades: més tapat, el dia no compta (auditoria del 21-XII-2026)
MIN_IMATGES = 3
MIN_TEMPORADES = 3
MIN_TERC = 5
MIN_POSICIO = 5     # altres temporades per donar la posició
MIN_PCT_COTA = 2        # % nevat: amb menys neu no es dona cota
MIN_R2_COTA = 0.7       # com la portada (index.html): amb un ajust pitjor la cota no es mostra
MIN_MITJANA = 10        # km²: amb menys de mitjana aquell dia (gairebé mai no hi ha neu), només els km², sense % ni judici


def temporada(d):
    """Any en què comença la temporada de la data d (AAAA-MM-DD)."""
    a, m = int(d[:4]), int(d[5:7])
    return a if m >= 11 else a - 1


def dins_temporada(d):
    m, dia = int(d[5:7]), int(d[8:10])
    return m >= 11 or m <= 5 or (m == 6 and dia == 1)


def dia_temporada(d, a0):
    """Dies des de l'1 de novembre de l'any a0."""
    return (dt.date.fromisoformat(d) - dt.date(a0, 11, 1)).days


def interpola(dies, a0, zona, unitats_ha=1):
    """Superfície nevada de la zona cada dia de la temporada a0, o None si hi ha menys de 3 imatges bones.
    unitats_ha: hectàrees de la unitat del resultat (1 = ha, 100 = km²)."""
    darrera = dies[-1]['data'] if dies else None
    pts = []
    for d in dies:
        z = d['zones'].get(zona)
        if temporada(d['data']) != a0 or not z or z.get('neu_est_ha') is None:
            continue
        if (z.get('pct_sense_dades') or 0) <= MAX_TAPAT or d['data'] == darrera:
            pts.append((dia_temporada(d['data'], a0), z['neu_est_ha'] / unitats_ha))
    if len(pts) < MIN_IMATGES:
        return None
    out, j = [], 0
    for x in range(N_DIES + 1):
        while j < len(pts) - 2 and pts[j + 1][0] < x:
            j += 1
        a, b = pts[j], pts[j + 1]
        if x < pts[0][0] or x > pts[-1][0]:
            out.append(None)
        elif x == a[0]:
            out.append(a[1])
        elif x == b[0]:
            out.append(b[1])
        elif b[0] - a[0] > MAX_FORAT:
            out.append(None)
        else:
            out.append(a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]))
    return out


def js_round(x):
    """Com Math.round: les meitats, cap amunt."""
    return math.floor(x + 0.5)


def km2(ha):
    """Hectàrees -> km² sencers, amb les meitats cap amunt com el navegador: round() de Python arrodoneix 502,5 a 502 i la
    portada en diu 503. Tota superfície que s'escrigui sencera ha de passar per aquí (o per js_round, si ja és en km²)."""
    return js_round(ha / 100)


def tercils_pct(v, mitj):
    """Terç central de les altres temporades a la mateixa data, en % de la mitjana, eixamplat fins al 100 % si la mitjana en queda fora."""
    vk = sorted(x for x in v if x is not None)
    if len(vk) < MIN_TERC or not mitj:
        return None
    return [min(100, round(100 * vk[js_round((len(vk) - 1) / 3)] / mitj)), max(100, round(100 * vk[js_round(2 * (len(vk) - 1) / 3)] / mitj))]


def habitual(dies, data, zona, unitats_ha=1):
    """L'últim dia de la temporada de «data» amb valor i amb 3 temporades més per comparar, o None.
    altres = {any: valor aquell mateix dia}."""
    actual = temporada(data)
    anys = sorted({temporada(d['data']) for d in dies} - {actual})
    altres = {a: s for a, s in ((a, interpola(dies, a, zona, unitats_ha)) for a in anys) if s}
    meva = interpola(dies, actual, zona, unitats_ha) or []
    for k in range(len(meva) - 1, -1, -1):
        v = {a: s[k] for a, s in altres.items() if s[k] is not None}
        if meva[k] is None or len(v) < MIN_TEMPORADES or not sum(v.values()):
            continue
        mitj = sum(v.values()) / len(v)
        return {'k': k, 'dia': (dt.date(actual, 11, 1) + dt.timedelta(days=k)).isoformat(), 'valor': meva[k], 'mitjana': mitj,
                'pct': round(100 * meva[k] / mitj), 'poca': mitj * unitats_ha / 100 < MIN_MITJANA, 'terc': tercils_pct(v.values(), mitj), 'altres': v, 'anys': anys}
    return None


def area_ha(dies, zona):
    """Superfície de la zona, deduïda del dia més nevat (index.html, areaDe)."""
    b = None
    for d in dies:
        z = d['zones'].get(zona)
        if z and (z.get('pct_nevat') or 0) >= 20 and z.get('neu_est_ha') is not None and (b is None or z['pct_nevat'] > b['pct_nevat']):
            b = z
    return 100 * b['neu_est_ha'] / b['pct_nevat'] if b else None


def judici(pc, terc=None):
    """Com és un % de l'habitual, la mateixa regla a tot el web (serie-s2.js, judici): dins del terç central de les altres temporades
    (85–115 % si n'hi ha menys de 5) sempre és «normal»; fora, «molt» si a més és el 50 % o menys o el 150 % o més de la mitjana.
    Fins al 26-12-2026 el 50 i el 150 % manaven sols, i una 4a temporada de 8 podia sortir «Molt per sobre» (Vulturó: terç, 50–158 %)."""
    lo, hi = terc if terc else (85, 115)
    return ('molt_menys' if pc <= 50 else 'menys') if pc < lo else ('molt_mes' if pc >= 150 else 'mes') if pc > hi else 'normal'


def posicio(dies, data, zona):
    """Lloc de la temporada entre les que es poden comparar el dia de la imatge «data» (1 = la que té més neu): {lloc, de} o None."""
    ara = next((d['zones'].get(zona) for d in dies if d['data'] == data), None)
    if not ara or (ara.get('pct_sense_dades') or 0) > MAX_TAPAT:
        return None
    h, area = habitual(dies, data, zona), area_ha(dies, zona)
    if not h or h['dia'] != data or len(h['altres']) < MIN_POSICIO or (area and h['mitjana'] < 0.05 * area):
        return None
    return {'lloc': 1 + sum(1 for x in h['altres'].values() if x > h['valor']), 'de': len(h['altres']) + 1}


def dins_dies(dies):
    """Els dies que compten per comparar temporades: de l'1 de novembre a l'1 de juny (index.html, dinsTemporada)."""
    return [d for d in dies if int(d['data'][5:7]) >= 11 or int(d['data'][5:7]) <= 5 or d['data'][5:10] == '06-01']


def mostra_cota(z):
    """La mateixa regla que la portada: prou neu i un ajust prou bo."""
    return (z.get('pct_nevat') or 0) >= MIN_PCT_COTA and (z.get('r2') is None or z['r2'] >= MIN_R2_COTA)


def xifres_zona(z, pos, visible=None):
    """Les xifres d'una zona a dades/avui.json. visible: % vist, si no surt de la mateixa zona (tota l'àrea)."""
    return {'km2': km2(z['neu_est_ha']) if z.get('neu_est_ha') is not None else None,
            'pct_nevat': z.get('pct_nevat'),
            'cota': z.get('cota') if mostra_cota(z) else None,
            # part visible de la zona (per a l'indicador de confiança, com a la portada)
            'visible': visible if z.get('pct_sense_dades') is None else round(100 - z['pct_sense_dades']),
            # posició entre les temporades que es poden comparar aquell dia (1a = la que té més neu)
            'posicio': pos}


def avui_est(act, dies):
    """Bloc «est» de dades/avui.json: les zones de l'est quan tenen una imatge més nova que la de tota l'àrea (actual.est,
    scripts/est.py), amb la seva data. None si no n'hi ha. La resta del fitxer no canvia: és tota de la imatge sencera.
    En una altra regió (scripts/parcials_regio.py) cada zona pot ser d'un dia: porta la seva «data», i la posició és la d'aquell dia."""
    e = act.get('est')
    if not e or not e.get('zones') or e['data'] <= act['data']:
        return None
    zones = {}
    for nom, z in e['zones'].items():
        d = z.get('data') or e['data']
        dd = dins_dies([x for x in dies if x['data'] != d] + [{'data': d, 'zones': {nom: z}}])
        zones[nom] = dict(xifres_zona(z, posicio(dd, d, nom)), **({'data': d} if z.get('data') else {}))
    return {'data': e['data'], 'zones': zones}
