"""Avisos «Avisa'm» al mòbil, sense Earth Engine. Surten pel servidor propi (avisos-servidor/) i, mentre dura el canvi,
també per ntfy (https://ntfy.sh).

Cada execució mira dues coses i, si n'hi ha alguna de nova, envia un avís als temes generals
(un per idioma: TEMA-ca, TEMA-es, TEMA-en).
No fem avisos de previsió pròpia (desembre 2026): la previsió és la del Meteocat (Meteomuntanya).
  2. Puja el perill d'allaus: alguna zona del BPA (ICGC) vigent arriba a 3 (marcat) o més i és més alta que l'última
     vegada que es va mirar aquella zona. Un butlletí caducat no compta.
  3. Nova crònica setmanal (dades/croniques/index.json).
A més, els avisos del «meu racó» (raco.js, campaneta de la portada) van a un tema per zona i idioma,
TEMA-z<i>-<idioma> (z0 = tot el Pirineu, z1..z7 = ZONES), i no surten a la llista general:
  4. Ha nevat: el gruix mesurat a les estacions de la zona (XEMA) ha pujat 10 cm o més en 24 h. La regla i les estacions,
     a scripts/neu_mesurada.py; la prova amb els hiverns passats, a qualitat/avisos/prova_neu_mesurada.py.
  5. Neu nova vista per Sentinel-2 (BETA): entre dues imatges seguides amb almenys la meitat de la zona visible,
     la superfície nevada creix més que el p90 del soroll de la zona (dades/validacio_productes.json, la mateixa
     regla que les nevades del gràfic de la portada) i algun dia de l'interval el model (Open-Meteo, hores ja passades,
     no previsió) hi dóna >= 0,5 cm de neu a 2.000 m (el mateix llindar que ERA5-Land a la portada; ERA5-Land arriba
     amb una setmana de retard). Si les estacions ja han avisat d'aquella nevada, el satèl·lit no hi torna.
     Compta també la imatge que només veu algunes zones (el bloc «est» de dades/actual.json), per a aquelles zones.
De nit (22-7 h) no s'envia res.
L'estat (què s'ha avisat) es desa a dades/avisos.json; així no es repeteix cap avís.

  python scripts/avisos.py            # comprova i envia
  python scripts/avisos.py --prova    # comprova i ensenya què enviaria, sense enviar ni desar res
"""
import datetime as dt
import http.client
import json
import os
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.request
from zoneinfo import ZoneInfo

import avisos_servidor
import neu_mesurada
import nota_est

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = 'https://laneuenxifres.cat/'
TEMA = os.environ.get('NTFY_TEMA', 'neu-en-xifres')
NTFY = os.environ.get('NTFY_SERVIDOR', 'https://ntfy.sh')
NTFY_FINS = '9999-12-31'     # últim dia que també s'envia per ntfy.sh: es posa quan tothom ja és al servidor propi
ESPERA = 5                    # segons entre reintents
ESTAT = os.path.join(ARREL, 'dades', 'avisos.json')
IDI = ['ca', 'es', 'en']
NEU_MIN = 15          # cm a 2.000 m en 72 h
ALT = 2000
MARGE = 300           # cota de neu = isoterma de 0 °C − 300 m (com a la web)
GRAU_MIN = 3
S2_NEU_CM = 0.5       # cm de neu en un dia a 2.000 m (Open-Meteo) per confirmar una nevada vista per Sentinel-2
S2_MAX_NUVOLS = 50    # % de la zona sense dades com a màxim (com EPISODI_MAX_NUVOLS a la portada)
HORA_DE, HORA_FINS = 7, 22   # hora de Catalunya: de nit no s'envia cap avís (es guarda per a l'execució del matí)
S2_DIES = 10          # només s'avisa d'imatges dels últims 10 dies
# Punt de muntanya representatiu de cada zona (els mateixos que la web)
ZONES = [
    ('Aran - Franja Nord de la Pallaresa', 42.70, 0.95, ("l'Aran", 'Arán', 'Aran'), ('Aran', 'Arán', 'Aran')),
    ('Ribagorçana - Vall Fosca', 42.55, 0.90, ('la Ribagorçana', 'la Ribagorçana', 'Ribagorçana'), ('Ribagorçana',) * 3),
    ('Pallaresa', 42.60, 1.20, ('la Pallaresa', 'la Pallaresa', 'Pallaresa'), ('Pallaresa',) * 3),
    ('Perafita - Puigpedrós', 42.45, 1.72, ('Perafita-Puigpedrós', 'Perafita-Puigpedrós', 'Perafita-Puigpedrós'), ('Perafita-Puigpedrós',) * 3),
    ('Vessant Nord del Cadí - Moixeró', 42.31, 1.72, ('el Cadí-Moixeró', 'el Cadí-Moixeró', 'Cadí-Moixeró'), ('Cadí-Moixeró',) * 3),
    ('Ter - Freser', 42.38, 2.15, ('el Ter-Freser', 'el Ter-Freser', 'Ter-Freser'), ('Ter-Freser',) * 3),
    ('Prepirineu', 42.22, 1.75, ('el Prepirineu', 'el Prepirineo', 'the Pre-Pyrenees'), ('Prepirineu', 'Prepirineo', 'Pre-Pyrenees')),
]
TOTA = ("Tota l'àrea", None, None, ('tot el Pirineu', 'todo el Pirineo', 'the whole Pyrenees'), ('Pirineu', 'Pirineo', 'Pyrenees'))
PIRINEU = ('el Pirineu', 'el Pirineo', 'the Pyrenees')      # amb tres estacions n'hi ha prou: no vol dir que hagi nevat a «tot» el Pirineu
ZONES_RACO = [TOTA] + ZONES        # z0..z7: el mateix ordre que ZONES_AV de raco.js
GRAUS = {'ca': ['', 'feble', 'moderat', 'marcat', 'fort', 'molt fort'], 'es': ['', 'débil', 'limitado', 'notable', 'fuerte', 'muy fuerte'],
         'en': ['', 'low', 'moderate', 'considerable', 'high', 'very high']}
T = {
    'ca': {'nev_t': 'Nevada a la vista {0}: fins a {1} cm', 'mes_t': 'La nevada creix {0}: fins a {1} cm',
           'nev': '{0}, neu nova a 2.000 m: {1}. Cota de neu fins als {2} m. Previsió orientativa (Open-Meteo).',
           'rn_t': '{0}: fins a {1} cm de neu nova {2}', 'rmes_t': '{0}: la nevada creix, fins a {1} cm {2}',
           'rn': '{0}, a 2.000 m a {1}. Cota de neu fins als {2} m. Previsió orientativa (Open-Meteo). Avís del teu racó.',
           'zmes': '{0} zones més', 'zmes1': '1 zona més',
           'ne_t': 'Ha nevat a {0}: fins a {1} cm', 'nm_t': 'Més neu a {0}: fins a {1} cm més', 'ne_altres': '{0} més',
           'ne': 'Neu nova en 24 h: {0}. Mesurat a les estacions del Meteocat fins a les {1}. Abans de sortir, mira el butlletí d\'allaus: bpa.icgc.cat',
           'nm': 'Des de l\'últim avís: {0}. Mesurat a les estacions del Meteocat fins a les {1}. Abans de sortir, mira el butlletí d\'allaus: bpa.icgc.cat',
           'rs_t': 'Neu nova a {0}: +{1} km²', 'rs': 'Sentinel-2 hi veu {0} km² més de neu que el {1} (imatge del {2}): ara hi ha un {3} % de la zona nevat. Estimació BETA. Avís del teu racó.',
           'mesos': ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'],
           'dies': ['dilluns', 'dimarts', 'dimecres', 'dijous', 'divendres', 'dissabte', 'diumenge'], 'avui': 'avui', 'dema': 'demà',
           'all_t': 'Perill d\'allaus {0} ({1})', 'all_mes': 'També puja a grau {0} ({1}) a {2}.', 'all': 'El butlletí d\'allaus vigent arriba a grau {0} ({1}) a {2}. Consulta\'l abans de sortir: bpa.icgc.cat',
           'all2': 'El butlletí d\'allaus vigent puja de grau {3} ({4}) a grau {0} ({1}) a {2}. Consulta\'l abans de sortir: bpa.icgc.cat',
           'cr_t': 'Crònica de la setmana: {0}', 'cr': 'Com ha anat la setmana per a la neu al Pirineu català.', 'i': ' i '},
    'es': {'nev_t': 'Nevada a la vista {0}: hasta {1} cm', 'mes_t': 'La nevada crece {0}: hasta {1} cm',
           'nev': '{0}, nieve nueva a 2.000 m: {1}. Cota de nieve hasta los {2} m. Previsión orientativa (Open-Meteo).',
           'rn_t': '{0}: hasta {1} cm de nieve nueva {2}', 'rmes_t': '{0}: la nevada crece, hasta {1} cm {2}',
           'rn': '{0}, a 2.000 m en {1}. Cota de nieve hasta los {2} m. Previsión orientativa (Open-Meteo). Aviso de tu rincón.',
           'zmes': '{0} zonas más', 'zmes1': '1 zona más',
           'ne_t': 'Ha nevado en {0}: hasta {1} cm', 'nm_t': 'Más nieve en {0}: hasta {1} cm más', 'ne_altres': '{0} más',
           'ne': 'Nieve nueva en 24 h: {0}. Medido en las estaciones del Meteocat hasta las {1}. Antes de salir, mira el boletín de aludes: bpa.icgc.cat',
           'nm': 'Desde el último aviso: {0}. Medido en las estaciones del Meteocat hasta las {1}. Antes de salir, mira el boletín de aludes: bpa.icgc.cat',
           'rs_t': 'Nieve nueva en {0}: +{1} km²', 'rs': 'Sentinel-2 ve {0} km² más de nieve que el {1} (imagen del {2}): ahora hay un {3} % de la zona nevado. Estimación BETA. Aviso de tu rincón.',
           'mesos': ['ene.', 'feb.', 'mar.', 'abr.', 'may.', 'jun.', 'jul.', 'ago.', 'sept.', 'oct.', 'nov.', 'dic.'],
           'dies': ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'], 'avui': 'hoy', 'dema': 'mañana',
           'all_t': 'Peligro de aludes {0} ({1})', 'all_mes': 'También sube a grado {0} ({1}) en {2}.', 'all': 'El boletín de aludes vigente llega a grado {0} ({1}) en {2}. Consúltalo antes de salir: bpa.icgc.cat',
           'all2': 'El boletín de aludes vigente sube de grado {3} ({4}) a grado {0} ({1}) en {2}. Consúltalo antes de salir: bpa.icgc.cat',
           'cr_t': 'Crónica de la semana: {0}', 'cr': 'Cómo ha ido la semana para la nieve en el Pirineo catalán.', 'i': ' y '},
    'en': {'nev_t': 'Snowfall ahead {0}: up to {1} cm', 'mes_t': 'Bigger snowfall ahead {0}: up to {1} cm',
           'nev': '{0}, new snow at 2,000 m: {1}. Snow line down to {2} m. Indicative forecast (Open-Meteo).',
           'rn_t': '{0}: up to {1} cm of new snow {2}', 'rmes_t': '{0}: more snow ahead, up to {1} cm {2}',
           'rn': '{0}, at 2,000 m in {1}. Snow line down to {2} m. Indicative forecast (Open-Meteo). Alert for your spot.',
           'zmes': '{0} more zones', 'zmes1': '1 more zone',
           'ne_t': 'It has snowed in {0}: up to {1} cm', 'nm_t': 'More snow in {0}: up to {1} cm more', 'ne_altres': '{0} more',
           'ne': 'New snow in 24 h: {0}. Measured at Meteocat stations up to {1}. Before you go, check the avalanche bulletin: bpa.icgc.cat',
           'nm': 'Since the last alert: {0}. Measured at Meteocat stations up to {1}. Before you go, check the avalanche bulletin: bpa.icgc.cat',
           'rs_t': 'New snow in {0}: +{1} km²', 'rs': 'Sentinel-2 sees {0} km² more snow than on {1} (image of {2}): {3} % of the zone is now snow-covered. BETA estimate. Alert for your spot.',
           'mesos': ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
           'dies': ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], 'avui': 'today', 'dema': 'tomorrow',
           'all_t': 'Avalanche danger {0} ({1})', 'all_mes': 'It also rises to level {0} ({1}) in {2}.', 'all': 'The current avalanche bulletin reaches level {0} ({1}) in {2}. Check it before you go: bpa.icgc.cat',
           'all2': 'The current avalanche bulletin rises from level {3} ({4}) to level {0} ({1}) in {2}. Check it before you go: bpa.icgc.cat',
           'cr_t': 'This week\'s snow report: {0}', 'cr': 'How the week went for snow in the Catalan Pyrenees.', 'i': ' and '},
}
PAG = {'ca': '', 'es': 'es/', 'en': 'en/'}


def f(t, *a):
    for i, v in enumerate(a):
        t = t.replace('{%d}' % i, str(v))
    return t.replace(' a el ', ' al ')      # «a el Cadí-Moixeró» → «al Cadí-Moixeró»


def nf(x, l):
    s = '{:,.0f}'.format(x)
    return s.replace(',', '.') if l != 'en' else s


def nf1(x, l):
    """Amb un decimal com a màxim, com el % nevat de la fitxa de zona (25,3 %)."""
    v = round(x, 1)
    t = ('%d' % v) if v == int(v) else ('%.1f' % v)
    return t.replace('.', ',') if l != 'en' else t


def llista(v, l):
    return v[0] if len(v) == 1 else ', '.join(v[:-1]) + T[l]['i'] + v[-1]


def nom_dia(iso, l, avui):
    """«avui», «demà» o el dia de la setmana (sense article)."""
    d = dt.date.fromisoformat(iso)
    return T[l]['avui'] if d <= avui else T[l]['dema'] if d == avui + dt.timedelta(days=1) else T[l]['dies'][d.weekday()]


def quan(iso, l, avui):
    """Per al títol: «dimecres» / «el miércoles» / «on Wednesday» (avui i demà sense article)."""
    n = nom_dia(iso, l, avui)
    if n in (T[l]['avui'], T[l]['dema']):
        return n
    return {'ca': n, 'es': 'el ' + n, 'en': 'on ' + n}[l]


def periode(d1, d2, l, avui):
    """Per començar el text: «Dimecres», «De demà a dijous», «Del miércoles al viernes», «From today to Thursday»."""
    if not d2 or d2 <= d1:
        q = quan(d1, l, avui)
        return q[0].upper() + q[1:]
    a, b = nom_dia(d1, l, avui), nom_dia(d2, l, avui)
    if l == 'ca':
        return ("D'" if a[0] in 'aeiou' else 'De ') + a + ' a ' + b
    if l == 'es':
        ae = a if a in (T[l]['avui'], T[l]['dema']) else 'el ' + a
        be = b if b in (T[l]['avui'], T[l]['dema']) else 'el ' + b
        return ('De ' + ae + ' a ' + be).replace('De el ', 'Del ').replace(' a el ', ' al ')
    return 'From ' + a + ' to ' + b


def llista_neu(zs, l):
    """«Aran 32 cm, Pallaresa 24 cm i 2 zones més» (les zones ja ordenades de més a menys neu)."""
    v = ['%s %d cm' % (x['zona'][4][IDI.index(l)], round(x['neu'])) for x in zs[:3]]
    if len(zs) > 3:
        v.append(T[l]['zmes1'] if len(zs) == 4 else f(T[l]['zmes'], len(zs) - 3))
    return llista(v, l)


def episodi(estat, ambit, primer, ultim, maxim):
    """Una sola alerta per nevada. Si ja s'ha avisat d'aquest episodi (la nova finestra comença abans que acabés
    l'anterior o just l'endemà, i fa menys de 5 dies), només es torna a avisar si la previsió creix molt:
    almenys NEU_MIN cm més i 1,5 vegades el màxim avisat. Retorna (envia?, creix?, registre a desar si s'envia)."""
    prev = estat.setdefault('nevades', {}).get(ambit)
    nou = {'des_de': primer, 'fins': ultim, 'max': maxim, 'quan': dt.date.today().isoformat()}
    if prev:
        mateix = (dt.date.fromisoformat(primer) <= dt.date.fromisoformat(prev['fins']) + dt.timedelta(days=1)
                  and (dt.date.today() - dt.date.fromisoformat(prev['quan'])).days < 5)
        if mateix:
            nou['des_de'] = min(primer, prev.get('des_de', primer))
            nou['fins'] = max(ultim, prev['fins'])
            if maxim >= prev['max'] + NEU_MIN and maxim >= 1.5 * prev['max']:
                return True, True, nou
            prev['fins'] = nou['fins']            # el mateix temporal s'allarga: no s'avisa, però segueix sent el mateix
            return False, False, None
    return True, False, nou


def norm(s):
    s = unicodedata.normalize('NFD', s or '')
    return ''.join(c for c in s.lower() if 'a' <= c <= 'z')


def baixa(u):
    req = urllib.request.Request(u, headers={'User-Agent': 'neu-en-xifres-avisos'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def nevada(passat=0):
    """Neu de cada dia a 2.000 m a cada zona dels últims `passat` dies, a 'dies' {data: cm}, amb les dades del model
    de les hores ja passades (només per confirmar les nevades que veu Sentinel-2; no és cap previsió)."""
    u = ('https://api.open-meteo.com/v1/forecast?latitude=%s&longitude=%s&hourly=freezing_level_height,precipitation'
         '&timezone=Europe%%2FMadrid&forecast_days=1%s') % (','.join(str(z[1]) for z in ZONES), ','.join(str(z[2]) for z in ZONES),
                                                           '&past_days=%d' % min(92, passat) if passat else '')
    r = baixa(u)
    r = r if isinstance(r, list) else [r]
    ara = dt.datetime.now(ZoneInfo('Europe/Madrid')).replace(tzinfo=None)
    fins = ara + dt.timedelta(hours=72)
    res = []
    for z, d in zip(ZONES, r):
        h = d['hourly']
        neu, cota, primer, ultim, dies = 0.0, None, None, None, {}
        for t, iso, pr in zip(h['time'], h['freezing_level_height'], h['precipitation']):
            moment = dt.datetime.fromisoformat(t)
            if iso is None or not pr:
                continue
            fr = max(0.0, min(1.0, (ALT - (iso - MARGE)) / MARGE))
            if moment < ara:
                dies[t[:10]] = dies.get(t[:10], 0.0) + pr * fr
                continue
            if moment > fins:
                continue
            neu += pr * fr                      # 1 cm de neu per mm
            if pr >= 0.1:
                cota = min(cota, iso - MARGE) if cota is not None else iso - MARGE
                if fr > 0:
                    primer = primer or t[:10]
                    ultim = t[:10]
        res.append({'zona': z, 'neu': neu, 'cota': cota, 'primer': primer, 'ultim': ultim, 'dies': dies})
    return res


def bpa_grau(z):
    """El grau d'una zona: el més alt del primari i el secundari (0 = sense grau). La mateixa regla que bpa.js: l'API en
    dona dos quan el perill canvia amb l'altitud, l'hora o el dia, i el primari no és sempre el més alt."""
    def num(v):
        try:
            n = int(float(v))
        except (TypeError, ValueError):
            return 0
        return n if 1 <= n <= 5 else 0
    return max(num(z.get('grau_perill_primari')), num(z.get('grau_perill_secundari')))


def bpa_vigent(z, dia):
    """Fals si el butlletí ja ha caducat el dia (AAAA-MM-DD): sense butlletí nou, l'API torna l'últim que hi ha."""
    fins = str(z.get('datavalidesabutlleti') or z.get('databutlleti') or '')[:10]
    return bool(fins) and fins >= dia


def allaus():
    avui = dt.datetime.now(ZoneInfo('Europe/Madrid')).date().isoformat()
    b = baixa('https://bpa.icgc.cat/api/apiext/butlletiglobal?id=512&values=%s;1' % avui)
    b = [z for z in b or [] if bpa_vigent(z, avui)]
    if not b:
        raise ValueError('no hi ha cap butlletí vigent')       # l'estat no es toca: ni s'avisa ni s'oblida el grau que hi havia
    graus = {}
    for z in ZONES:
        x = [q for q in b if norm(q.get('nom_zona'))[:8] == norm(z[0])[:8]]
        if x:
            graus[z[0]] = bpa_grau(x[0])
    return avui, graus


def avisos(estat, n):
    """Retorna la llista d'avisos nous [{clau, tipus, titol{}, text{}, click{}}] i actualitza l'estat."""
    nous = []
    # 2. Allaus
    try:
        avui, graus = allaus()
        vell = estat.get('bpa', {})
        # Estat d'abans del canvi (només el màxim de totes les zones): es dona per avisat a totes, per no repetir avisos
        zones = dict(vell['zones']) if 'zones' in vell else {z[0]: vell.get('grau', 0) for z in ZONES}
        pugen = [z for z in ZONES if graus.get(z[0], 0) >= GRAU_MIN and graus[z[0]] > zones.get(z[0], 0)]
        clau = 'allaus-%s-%s' % (avui, ''.join(str(graus.get(z[0], 0)) for z in ZONES))
        if pugen and clau not in estat['enviats']:
            maxim = max(graus[z[0]] for z in pugen)
            zs = [z for z in pugen if graus[z[0]] == maxim]
            resta = [z for z in pugen if graus[z[0]] < maxim]      # també pugen, però a un grau més baix (3 quan altres són a 4)
            abans = {zones.get(z[0], 0) for z in zs}
            abans = abans.pop() if len(abans) == 1 else 0          # «puja de 2 a 3» només si totes venien del mateix grau
            noms = lambda q, l: llista([z[3][IDI.index(l)] for z in q], l)
            text = {l: f(T[l]['all2' if abans else 'all'], maxim, GRAUS[l][maxim], noms(zs, l), abans, GRAUS[l][abans]) for l in IDI}
            if resta:
                for l in IDI:
                    text[l] += ' ' + ' '.join(f(T[l]['all_mes'], g, GRAUS[l][g], noms([z for z in resta if graus[z[0]] == g], l)) for g in range(maxim - 1, GRAU_MIN - 1, -1) if any(graus[z[0]] == g for z in resta))
            nous.append({'clau': clau, 'tipus': 'allaus', 'tags': 'warning',
                         'titol': {l: f(T[l]['all_t'], GRAUS[l][maxim], maxim) for l in IDI},
                         'prioritat': 4 if maxim >= 4 else 3, 'text': text,
                         'click': {l: URL + PAG[l] + 'muntanya.html#allaus' for l in IDI}})
        zones.update(graus)
        estat['bpa'] = {'data': avui, 'grau': max(graus.values()) if graus else 0, 'zones': zones}
    except Exception as e:
        print('Avís: no s\'ha pogut llegir el BPA (%s)' % e)
    # 3. Crònica
    try:
        with open(os.path.join(ARREL, 'dades', 'croniques', 'index.json'), encoding='utf-8') as fh:
            ix = json.load(fh)
        if ix and ix[0]['data'] != estat.get('cronica'):
            c = ix[0]
            if estat.get('cronica'):              # la primera vegada només es desa, no s'avisa de cròniques velles
                nous.append({'clau': 'cronica-' + c['data'], 'tipus': 'cronica', 'tags': 'newspaper',
                             'titol': {l: f(T[l]['cr_t'], c['titol'][l]) for l in IDI},
                             'text': {l: primera_frase(c['data'], l) or T[l]['cr'] for l in IDI},
                             'click': {l: URL + PAG[l] + 'cronica.html' for l in IDI}})
            estat['cronica'] = c['data']
    except OSError:
        pass
    return nous


def primera_frase(data, l):
    """La primera frase del paràgraf d'on surt el titular (la mateixa xifra que s'hi llegeix), per al text de l'avís."""
    try:
        c = llegeix_json('dades', 'croniques', data + '.json')
        p = c['paragrafs'][l][c['tipus'].index(c['titol_de']) if c.get('titol_de') else 0]      # el paràgraf d'on surt el titular
    except (OSError, KeyError, IndexError, ValueError):
        return None
    for k in range(len(p) - 2):                   # «1.000 m.» no és un final: cal un espai i una majúscula darrere
        if p[k] == '.' and p[k + 1] == ' ' and p[k + 2].isupper():
            return p[:k + 1]
    return p if len(p) <= 220 else None


def data_curta(iso, l):
    d = dt.date.fromisoformat(iso)
    return ('%s %d' % (T[l]['mesos'][d.month - 1], d.day)) if l == 'en' else ('%d %s' % (d.day, T[l]['mesos'][d.month - 1]))


def apostrofa(t, l):
    """En català, «l'1 des.» i «de l'11 des.», no «el 1» ni «del 11»."""
    return re.sub(r'\bdel (11?) ', r"de l'\1 ", re.sub(r'\bel (11?) ', r"l'\1 ", t)) if l == 'ca' else t


def llegeix_json(*cami):
    with open(os.path.join(ARREL, *cami), encoding='utf-8') as fh:
        return json.load(fh)


def serie_amb_est():
    """dades/serie.json amb, al final, el dia de cada zona que té una imatge més nova que la de tota l'àrea (només aquelles zones)."""
    serie, act = llegeix_json('dades', 'serie.json'), llegeix_json('dades', 'actual.json')
    serie['dies'] = serie['dies'] + [{'data': nota_est.dia(act, nom), 'est': True, 'zones': {nom: z}} for nom, z in nota_est.zones(act).items()]
    return serie


def imatges_s2(serie, zona, avui, vista=None):
    """Les dues últimes imatges Sentinel-2 de la temporada amb almenys la meitat de la zona visible: (a, b) o None.
    vista: la imatge parcial de què ja es va avisar (estat['raco_est']). Quan arriba la de tota l'àrea ja no és enlloc, i sense ella la
    mateixa nevada tornaria a sortir com a nova."""
    def temporada(d):
        return d.year if d.month >= 8 else d.year - 1
    ok = []
    for d in serie.get('dies', []):
        z = (d.get('zones') or {}).get(zona)
        dia = dt.date.fromisoformat(d['data'])
        if not z or z.get('neu_est_ha') is None or temporada(dia) != temporada(avui) or not (dia.month >= 11 or dia.month <= 6):
            continue
        if z.get('pct_sense_dades') is not None and z['pct_sense_dades'] > S2_MAX_NUVOLS:
            continue
        ok.append((d['data'], z))
    if vista and temporada(dt.date.fromisoformat(vista['data'])) == temporada(avui) and vista['data'] not in [x[0] for x in ok]:
        ok.append((vista['data'], vista))
    ok.sort(key=lambda x: x[0])
    return (ok[-2], ok[-1]) if len(ok) >= 2 else None


def dies_s2(estat):
    """Quants dies enrere cal la previsió (per confirmar la neu de l'interval entre les dues últimes imatges)."""
    try:
        serie = serie_amb_est()
    except OSError:
        return 0
    avui = dt.date.today()
    mes = 0
    for z in ZONES_RACO:
        p = imatges_s2(serie, z[0], avui, estat.get('raco_est', {}).get(z[0]))
        if p and p[1][0] > estat.get('raco_s2', {}).get(z[0], ''):
            mes = max(mes, (avui - dt.date.fromisoformat(p[0][0])).days + 1)
    return mes


def llista_estacions(est, l):
    """«Bonaigua (2.262 m) 28 cm, Sasseuva (2.226 m) 18 cm i 2 més», de més a menys."""
    v = ['%s (%s m) %d cm' % (neu_mesurada.ESTACIONS[c][0], nf(neu_mesurada.ESTACIONS[c][1], l), round(cm)) for cm, c in est[:3]]
    if len(est) > 3:
        v.append(f(T[l]['ne_altres'], len(est) - 3))
    return llista(v, l)


def ha_nevat(estat, ara=None):
    """4. Avisos de neu nova mesurada a les estacions, un per zona. Desa a estat['neu_mesurada'] {zona: {quan, gruix}}.
    La primera execució només desa (amb 'callat'): en estrenar-se, ningú no rep un avís de la neu que ja hi havia."""
    ara = int(ara or time.time())
    try:
        lectures = neu_mesurada.baixa(ara)
    except (OSError, ValueError, KeyError, http.client.HTTPException) as e:
        print('::warning::Sense lectures de les estacions per als avisos del racó (%s)' % e)
        return []
    G = {c: neu_mesurada.guany(s, ara) for c, s in lectures.items() if c in neu_mesurada.ESTACIONS}
    neva = neu_mesurada.nevant(G)
    primera = 'neu_mesurada' not in estat
    vist = estat.setdefault('neu_mesurada', {})
    nous = []
    for k, z in enumerate(ZONES_RACO):
        a = neu_mesurada.zona_nova(z[0], G, neva, vist.get(z[0]), ara)
        if not a:
            continue
        vist[z[0]] = {'quan': ara, 'gruix': a['gruix']}
        if primera:
            vist[z[0]]['callat'] = True
            continue
        cm = round(a['est'][0][0])
        h = dt.datetime.fromtimestamp(max(G[c]['t'] for _, c in a['est']), ZoneInfo('Europe/Madrid'))
        hora = '%d:%02d' % (h.hour, h.minute)
        noms = PIRINEU if k == 0 else z[3]
        nous.append({'clau': 'raco-z%d-neu-%s' % (k, dt.datetime.fromtimestamp(ara, dt.timezone.utc).strftime('%Y-%m-%dT%H')), 'zona': k, 'tags': 'snowflake',
                     'titol': {l: f(T[l]['nm_t' if a['mes'] else 'ne_t'], noms[IDI.index(l)], cm) for l in IDI},
                     'text': {l: f(T[l]['nm' if a['mes'] else 'ne'], llista_estacions(a['est'], l), hora) for l in IDI},
                     'click': {l: URL + PAG[l] + '#gruix' for l in IDI}})
    return nous


def racons(estat, n):
    """Avisos del «meu racó»: un per zona (tema TEMA-z<i>-<idioma>). Retorna [{clau, zona, titol{}, text{}, click{}}]."""
    nous = ha_nevat(estat)
    i_ = lambda l: IDI.index(l)
    # 5. Neu nova vista per Sentinel-2 (BETA)
    try:
        serie = serie_amb_est()
        soroll = llegeix_json('dades', 'validacio_productes.json')['soroll_superficie']['zones']
    except (OSError, KeyError, ValueError) as e:
        print('Avís: sense sèrie Sentinel-2 per als avisos del racó (%s)' % e)
        return nous
    avui = dt.date.today()
    vistes = estat.setdefault('raco_s2', {})
    estrena = 'raco_est' not in estat       # la primera vegada que es miren les imatges parcials, la que ja hi ha només es desa
    parcials = estat.setdefault('raco_est', {})
    noves = {(d['data'], nom) for d in serie['dies'] if d.get('est') for nom in d['zones']}
    for k, z in enumerate(ZONES_RACO):
        p = imatges_s2(serie, z[0], avui, parcials.get(z[0]))
        if not p:
            continue
        (da, a), (db, b) = p
        parcial = (db, z[0]) in noves
        if db <= vistes.get(z[0], ''):
            continue
        primera, abans = z[0] not in vistes or parcial and estrena, vistes.get(z[0])
        vistes[z[0]] = db
        if parcial:
            parcials[z[0]] = {k_: b.get(k_) for k_ in ('neu_est_ha', 'pct_nevat', 'pct_sense_dades')} | {'data': db}
        if primera or (avui - dt.date.fromisoformat(db)).days > S2_DIES:   # la primera vegada només es desa
            continue
        # Si les estacions ja han avisat d'aquesta nevada (després de la primera imatge), el satèl·lit no hi torna
        dit = estat.get('neu_mesurada', {}).get(z[0], {})
        if not dit.get('callat') and dit.get('quan', 0) > neu_mesurada.segons(da + 'T12:00:00'):
            continue
        dv = (b['neu_est_ha'] - a['neu_est_ha']) / 100.0
        p90 = (soroll.get(z[0]) or {}).get('p90_km2')
        if not p90 or dv < p90:
            continue
        # Confirmació: algun dia de l'interval amb >= S2_NEU_CM de neu a 2.000 m (z0: a qualsevol zona)
        if isinstance(n, Exception):
            vistes[z[0]] = abans                         # sense previsió no es pot confirmar: es torna a mirar
            continue
        punts = n if k == 0 else [q for q in n if q['zona'][0] == z[0]]
        dies = [(dt.date.fromisoformat(da) + dt.timedelta(days=j)).isoformat() for j in range(1, (dt.date.fromisoformat(db) - dt.date.fromisoformat(da)).days + 1)]
        if not any(q['dies'].get(d, 0) >= S2_NEU_CM for q in punts for d in dies):
            continue
        pct = b.get('pct_nevat')
        clau = 'raco-z%d-s2-%s' % (k, db)
        if clau in estat['enviats'] or pct is None:
            continue
        nous.append({'clau': clau, 'zona': k, 'tags': 'satellite',
                     'titol': {l: f(T[l]['rs_t'], z[3][i_(l)], nf(dv, l)) for l in IDI},
                     'text': {l: apostrofa(f(T[l]['rs'], nf(dv, l), data_curta(da, l), data_curta(db, l), nf1(pct, l)), l) for l in IDI},
                     'click': {l: URL + PAG[l] + '#zona=' + urllib.parse.quote(z[0]) for l in IDI}})
    return nous


def cua(a):
    """Els tres missatges (un per idioma) d'un avís, amb el seu tema."""
    return [{'tema': ('%s-z%d-%s' % (TEMA, a['zona'], l)) if 'zona' in a else ('%s-%s' % (TEMA, l)),
             'missatge': {'title': a['titol'][l], 'message': a['text'][l], 'click': a['click'][l], 'priority': a.get('prioritat', 3)}} for l in IDI]


def envia_propi(m):
    """Envia un missatge pel servidor propi (avisos-servidor/), tanda a tanda. Si falla, m['despres'] diu on s'ha quedat."""
    token = os.environ.get('CLOUDFLARE_API_TOKEN', '').strip()
    if not token or not os.path.exists(avisos_servidor.FITXER):
        return 0
    srv = llegeix_json('dades', 'avisos-servidor.json')
    if not srv.get('url'):      # encara no s'ha publicat el servidor: el fitxer només diu «actiu»: false
        return 0
    n = 0
    while True:
        for intent in range(3):
            try:
                r = avisos_servidor.servidor(srv['url'], '/envia', avisos_servidor.clau_envia(token), m)
                break
            except (OSError, ValueError):
                if intent == 2:
                    raise
                time.sleep(ESPERA * (intent + 1))
        n += r['enviats']
        if r['errors']:
            print('%s: %d enviaments amb error' % (m['tema'], r['errors']))
        if not r['seguent']:
            return n
        m['despres'] = r['seguent']


def pendents(estat, nous=()):
    """Envia els missatges que toquen, cadascun per la seva via (ntfy o el servidor propi). Els que fallen es desen a
    l'estat i es tornen a provar a la propera execució, fins a m['hores'] (12 per defecte: més tard, un avís d'allaus ja
    no seria d'avui). Així un error no fa perdre cap avís ni fa repetir els que ja han sortit."""
    ara = time.time()
    tots = [m for m in estat.get('pendents', []) if ara - m['quan'] < m.get('hores', 12) * 3600] + [dict(m, quan=ara) for m in nous]
    queden = []
    for m in tots:
        ntfy = m.get('via') == 'ntfy'
        try:
            if ntfy:
                envia_ntfy(m)
            else:
                print('Servidor propi, %s: %d aparells' % (m['tema'], envia_propi(m)))
        except (OSError, ValueError, KeyError, http.client.HTTPException) as e:
            print('::warning::%s no respon (%s): %s queda pendent' % ('ntfy' if ntfy else 'El servidor d\'avisos', e, m['tema']))
            queden.append(m)
    estat['pendents'] = queden


def envia_ntfy(m):
    if dt.date.today().isoformat() > NTFY_FINS:
        return
    cos = dict(m['missatge'], topic=m['tema'], tags=[m['tags']], icon=URL + 'img/app/icona-192.png')
    req = urllib.request.Request(NTFY, data=json.dumps(cos).encode('utf-8'), method='POST',
                                 headers={'Content-Type': 'application/json', 'User-Agent': 'neu-en-xifres-avisos'})
    with urllib.request.urlopen(req, timeout=30) as r:
        r.read()


def envia(a, estat):
    hores = 12 if a.get('tipus') == 'allaus' else 48      # la crònica i la neu nova del racó encara valen l'endemà
    ms = [dict(m, hores=hores) for m in cua(a)]
    pendents(estat, [dict(m, via='ntfy', tags=a['tags']) for m in ms] + ms)


def main():
    prova = '--prova' in sys.argv
    hora = dt.datetime.now(ZoneInfo('Europe/Madrid')).hour
    if not prova and not (HORA_DE <= hora < HORA_FINS):
        # De nit no s'envia res: l'execució de les 7 del matí ho trobarà igual (l'estat no es toca)
        print('Són les %d h a Catalunya: fora de l\'horari d\'avisos (%d-%d h), no s\'envia res.' % (hora, HORA_DE, HORA_FINS))
        return
    try:
        with open(ESTAT, encoding='utf-8') as fh:
            estat = json.load(fh)
    except OSError:
        estat = {}
    estat.setdefault('enviats', {})
    estat.setdefault('darrers', [])
    if not prova:
        pendents(estat)
    try:
        prev = nevada(dies_s2(estat))
    except Exception as e:                         # una font caiguda no ha d'aturar les altres
        prev = e
    nous = avisos(estat, prev)
    racs = racons(estat, prev)
    ara = dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ')
    for a in nous:
        print('%s · %s' % (a['titol']['ca'], a['text']['ca']))
        if prova:
            continue
        envia(a, estat)
        estat['enviats'][a['clau']] = ara
        if a.get('ep'):
            estat['nevades'][a['ep'][0]] = a['ep'][1]
        estat['darrers'].insert(0, {'data': ara, 'tipus': a['tipus'], 'titol': a['titol'], 'text': a['text'], 'click': a['click']})
    # Avisos del racó: no surten a la llista general
    for a in racs:
        print('[racó z%d] %s · %s' % (a['zona'], a['titol']['ca'], a['text']['ca']))
        if prova:
            continue
        envia(a, estat)
        estat['enviats'][a['clau']] = ara
        if a.get('ep'):
            estat['nevades'][a['ep'][0]] = a['ep'][1]
    if prova:
        print('(prova: no s\'ha enviat ni desat res)')
        return
    # només es guarden els últims 60 dies de claus i els 20 últims avisos
    limit = (dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=60)).strftime('%Y-%m-%d')
    estat['enviats'] = {k: v for k, v in estat['enviats'].items() if v[:10] >= limit}
    estat['darrers'] = estat['darrers'][:20]
    estat['tema'] = TEMA
    with open(ESTAT, 'w', encoding='utf-8') as fh:
        json.dump(estat, fh, ensure_ascii=False, indent=1)
    print('Avisos nous: %d generals, %d de racons.' % (len(nous), len(racs)))


if __name__ == '__main__':
    main()
