"""Avisos «Avisa'm» al mòbil amb ntfy (https://ntfy.sh), sense Earth Engine ni cap clau.

Cada execució mira tres coses i, si n'hi ha alguna de nova, publica un avís als canals de ntfy
(un per idioma: TEMA-ca, TEMA-es, TEMA-en). Qui vulgui els avisos s'hi subscriu amb l'app ntfy.
  1. Nevada a la vista: >= 15 cm de neu nova a 2.000 m en les pròximes 72 h en alguna zona (Open-Meteo).
  2. Puja el perill d'allaus: el grau màxim del BPA (ICGC) d'avui arriba a 3 (marcat) o més i és més alt que l'anterior.
  3. Nova crònica setmanal (dades/croniques/index.json).
A més, els avisos del «meu racó» (raco.js, campaneta de la portada) van a un tema per zona i idioma,
TEMA-z<i>-<idioma> (z0 = tot el Pirineu, z1..z7 = ZONES), i no surten a la llista general:
  4. Nevada a la vista a la zona: la mateixa regla 1, mirant només el punt de la zona (z0: qualsevol zona).
  5. Neu nova vista per Sentinel-2 (BETA): entre dues imatges seguides amb almenys la meitat de la zona visible,
     la superfície nevada creix més que el p90 del soroll de la zona (dades/validacio_productes.json, la mateixa
     regla que les nevades del gràfic de la portada) i algun dia de l'interval Open-Meteo hi dóna >= 0,5 cm de neu
     a 2.000 m (el mateix llindar que ERA5-Land a la portada; ERA5-Land arriba amb una setmana de retard).
L'estat (què s'ha avisat) es desa a dades/avisos.json; així no es repeteix cap avís.

  python scripts/avisos.py            # comprova i envia
  python scripts/avisos.py --prova    # comprova i ensenya què enviaria, sense enviar ni desar res
"""
import datetime as dt
import json
import os
import sys
import unicodedata
import urllib.parse
import urllib.request
from zoneinfo import ZoneInfo

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = 'https://martiroca99.github.io/nivomarti/'
TEMA = os.environ.get('NTFY_TEMA', 'neu-en-xifres')
NTFY = os.environ.get('NTFY_SERVIDOR', 'https://ntfy.sh')
ESTAT = os.path.join(ARREL, 'dades', 'avisos.json')
IDI = ['ca', 'es', 'en']
NEU_MIN = 15          # cm a 2.000 m en 72 h
ALT = 2000
MARGE = 300           # cota de neu = isoterma de 0 °C − 300 m (com a la web)
GRAU_MIN = 3
S2_NEU_CM = 0.5       # cm de neu en un dia a 2.000 m (Open-Meteo) per confirmar una nevada vista per Sentinel-2
S2_MAX_NUVOLS = 50    # % de la zona sense dades com a màxim (com EPISODI_MAX_NUVOLS a la portada)
S2_DIES = 10          # només s'avisa d'imatges dels últims 10 dies
# Punt de muntanya representatiu de cada zona (els mateixos que la web)
ZONES = [
    ('Aran - Franja Nord de la Pallaresa', 42.70, 0.95, ("l'Aran", 'el Arán', 'Aran')),
    ('Ribagorçana - Vall Fosca', 42.55, 0.90, ('la Ribagorçana', 'la Ribagorçana', 'Ribagorçana')),
    ('Pallaresa', 42.60, 1.20, ('la Pallaresa', 'la Pallaresa', 'Pallaresa')),
    ('Perafita - Puigpedrós', 42.45, 1.72, ('Perafita-Puigpedrós', 'Perafita-Puigpedrós', 'Perafita-Puigpedrós')),
    ('Vessant Nord del Cadí - Moixeró', 42.31, 1.72, ('el Cadí-Moixeró', 'el Cadí-Moixeró', 'Cadí-Moixeró')),
    ('Ter - Freser', 42.38, 2.15, ('el Ter-Freser', 'el Ter-Freser', 'Ter-Freser')),
    ('Prepirineu', 42.22, 1.75, ('el Prepirineu', 'el Prepirineo', 'the Pre-Pyrenees')),
]
TOTA = ("Tota l'àrea", None, None, ('tot el Pirineu', 'todo el Pirineo', 'the whole Pyrenees'))
ZONES_RACO = [TOTA] + ZONES        # z0..z7: el mateix ordre que ZONES_AV de raco.js
GRAUS = {'ca': ['', 'feble', 'moderat', 'marcat', 'fort', 'molt fort'], 'es': ['', 'débil', 'moderado', 'notable', 'fuerte', 'muy fuerte'],
         'en': ['', 'low', 'moderate', 'considerable', 'high', 'very high']}
T = {
    'ca': {'nev_t': 'Nevada a la vista: fins a {0} cm', 'nev': 'Les pròximes 72 h poden caure fins a {0} cm de neu nova a 2.000 m a {1}, amb la cota de neu baixant fins als {2} m. Previsió orientativa (Open-Meteo).',
           'rn_t': 'Nevada a la vista a {0}: fins a {1} cm', 'rn': 'Les pròximes 72 h poden caure fins a {0} cm de neu nova a 2.000 m a {1}, amb la cota de neu baixant fins als {2} m. Previsió orientativa (Open-Meteo). Avís del teu racó.',
           'rs_t': 'Neu nova a {0}', 'rs': 'Sentinel-2 hi veu {0} km² més de neu que el {1} (imatge del {2}): ara hi ha un {3} % de la zona nevat. Estimació BETA. Avís del teu racó.',
           'mesos': ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'],
           'all_t': 'Perill d\'allaus {0} ({1})', 'all': 'El butlletí d\'allaus d\'avui puja a grau {0} ({1}) a {2}. Consulta\'l abans de sortir: bpa.icgc.cat',
           'cr_t': 'Crònica de la setmana: {0}', 'cr': 'Com ha anat la setmana per a la neu al Pirineu català.', 'i': ' i '},
    'es': {'nev_t': 'Nevada a la vista: hasta {0} cm', 'nev': 'En las próximas 72 h pueden caer hasta {0} cm de nieve nueva a 2.000 m en {1}, con la cota de nieve bajando hasta los {2} m. Previsión orientativa (Open-Meteo).',
           'rn_t': 'Nevada a la vista en {0}: hasta {1} cm', 'rn': 'En las próximas 72 h pueden caer hasta {0} cm de nieve nueva a 2.000 m en {1}, con la cota de nieve bajando hasta los {2} m. Previsión orientativa (Open-Meteo). Aviso de tu rincón.',
           'rs_t': 'Nieve nueva en {0}', 'rs': 'Sentinel-2 ve {0} km² más de nieve que el {1} (imagen del {2}): ahora hay un {3} % de la zona nevado. Estimación BETA. Aviso de tu rincón.',
           'mesos': ['ene.', 'feb.', 'mar.', 'abr.', 'may.', 'jun.', 'jul.', 'ago.', 'sept.', 'oct.', 'nov.', 'dic.'],
           'all_t': 'Peligro de aludes {0} ({1})', 'all': 'El boletín de aludes de hoy sube a grado {0} ({1}) en {2}. Consúltalo antes de salir: bpa.icgc.cat',
           'cr_t': 'Crónica de la semana: {0}', 'cr': 'Cómo ha ido la semana para la nieve en el Pirineo catalán.', 'i': ' y '},
    'en': {'nev_t': 'Snowfall ahead: up to {0} cm', 'nev': 'Up to {0} cm of new snow may fall at 2,000 m in {1} over the next 72 h, with the snow line dropping to {2} m. Indicative forecast (Open-Meteo).',
           'rn_t': 'Snowfall ahead in {0}: up to {1} cm', 'rn': 'Up to {0} cm of new snow may fall at 2,000 m in {1} over the next 72 h, with the snow line dropping to {2} m. Indicative forecast (Open-Meteo). Alert for your spot.',
           'rs_t': 'New snow in {0}', 'rs': 'Sentinel-2 sees {0} km² more snow than on {1} (image of {2}): {3} % of the zone is now snow-covered. BETA estimate. Alert for your spot.',
           'mesos': ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
           'all_t': 'Avalanche danger {0} ({1})', 'all': 'Today\'s avalanche bulletin rises to level {0} ({1}) in {2}. Check it before you go: bpa.icgc.cat',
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


def norm(s):
    s = unicodedata.normalize('NFD', s or '')
    return ''.join(c for c in s.lower() if 'a' <= c <= 'z')


def baixa(u):
    req = urllib.request.Request(u, headers={'User-Agent': 'neu-en-xifres-avisos'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def nevada(passat=0):
    """Neu nova prevista a 2.000 m a cada zona en les pròximes 72 h; amb passat > 0, també la neu de cada dia
    dels últims `passat` dies (mateixa fórmula, dades del model de les hores ja passades), a 'dies' {data: cm}."""
    u = ('https://api.open-meteo.com/v1/forecast?latitude=%s&longitude=%s&hourly=freezing_level_height,precipitation'
         '&timezone=Europe%%2FMadrid&forecast_days=4%s') % (','.join(str(z[1]) for z in ZONES), ','.join(str(z[2]) for z in ZONES),
                                                           '&past_days=%d' % min(92, passat) if passat else '')
    r = baixa(u)
    r = r if isinstance(r, list) else [r]
    ara = dt.datetime.now(ZoneInfo('Europe/Madrid')).replace(tzinfo=None)
    fins = ara + dt.timedelta(hours=72)
    res = []
    for z, d in zip(ZONES, r):
        h = d['hourly']
        neu, cota, primer, dies = 0.0, None, None, {}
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
                if fr > 0 and primer is None:
                    primer = t[:10]
        res.append({'zona': z, 'neu': neu, 'cota': cota, 'primer': primer, 'dies': dies})
    return res


def allaus():
    avui = dt.datetime.now(ZoneInfo('Europe/Madrid')).date().isoformat()
    b = baixa('https://bpa.icgc.cat/api/apiext/butlletiglobal?id=512&values=%s;1' % avui)
    graus = {}
    for z in ZONES:
        x = [q for q in b if norm(q.get('nom_zona'))[:8] == norm(z[0])[:8]]
        g = int(float(x[0].get('grau_perill_primari') or 0)) if x else 0
        if g:
            graus[z[0]] = g
    return avui, graus


def avisos(estat, n):
    """Retorna la llista d'avisos nous [{clau, tipus, titol{}, text{}, click{}}] i actualitza l'estat.
    n = nevada() (o l'excepció si no s'ha pogut llegir la previsió)."""
    nous = []
    # 1. Nevada
    try:
        if isinstance(n, Exception):
            raise n
        top = [x for x in n if x['neu'] >= NEU_MIN]
        if top:
            dia = min(x['primer'] for x in top if x['primer']) if any(x['primer'] for x in top) else dt.date.today().isoformat()
            clau = 'nevada-' + dia
            # una nevada només s'avisa un cop: també si ja s'ha avisat el dia abans pel mateix episodi
            ahir = (dt.date.fromisoformat(dia) - dt.timedelta(days=1)).isoformat()
            if clau not in estat['enviats'] and 'nevada-' + ahir not in estat['enviats']:
                maxim = round(max(x['neu'] for x in top))
                cota = min((x['cota'] for x in top if x['cota'] is not None), default=None)
                top.sort(key=lambda x: -x['neu'])
                i = lambda l: IDI.index(l)
                nous.append({'clau': clau, 'tipus': 'nevada', 'tags': 'snowflake',
                             'titol': {l: f(T[l]['nev_t'], maxim) for l in IDI},
                             'text': {l: f(T[l]['nev'], maxim, llista([x['zona'][3][i(l)] for x in top[:3]], l), nf(round((cota or ALT) / 100) * 100, l)) for l in IDI},
                             'click': {l: URL + PAG[l] + 'muntanya.html#cota-prev' for l in IDI}})
    except Exception as e:                         # una font caiguda no ha d'aturar les altres
        print('Avís: no s\'ha pogut llegir la previsió (%s)' % e)
    # 2. Allaus
    try:
        avui, graus = allaus()
        maxim = max(graus.values()) if graus else 0
        abans = estat.get('bpa', {}).get('grau', 0) if estat.get('bpa', {}).get('data') != avui else estat['bpa'].get('abans', 0)
        if maxim >= GRAU_MIN and maxim > abans and 'allaus-' + avui not in estat['enviats']:
            zs = [z for z in ZONES if graus.get(z[0]) == maxim]
            i = lambda l: IDI.index(l)
            nous.append({'clau': 'allaus-' + avui, 'tipus': 'allaus', 'tags': 'warning',
                         'titol': {l: f(T[l]['all_t'], GRAUS[l][maxim], maxim) for l in IDI},
                         'text': {l: f(T[l]['all'], maxim, GRAUS[l][maxim], llista([z[3][i(l)] for z in zs], l)) for l in IDI},
                         'click': {l: URL + PAG[l] + 'muntanya.html#allaus' for l in IDI}})
        estat['bpa'] = {'data': avui, 'grau': maxim, 'abans': abans}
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
                             'text': {l: T[l]['cr'] for l in IDI},
                             'click': {l: URL + PAG[l] + 'cronica.html' for l in IDI}})
            estat['cronica'] = c['data']
    except OSError:
        pass
    return nous


def data_curta(iso, l):
    d = dt.date.fromisoformat(iso)
    return ('%s %d' % (T[l]['mesos'][d.month - 1], d.day)) if l == 'en' else ('%d %s' % (d.day, T[l]['mesos'][d.month - 1]))


def llegeix_json(*cami):
    with open(os.path.join(ARREL, *cami), encoding='utf-8') as fh:
        return json.load(fh)


def imatges_s2(serie, zona, avui):
    """Les dues últimes imatges Sentinel-2 de la temporada amb almenys la meitat de la zona visible: (a, b) o None."""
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
    ok.sort(key=lambda x: x[0])
    return (ok[-2], ok[-1]) if len(ok) >= 2 else None


def dies_s2(estat):
    """Quants dies enrere cal la previsió (per confirmar la neu de l'interval entre les dues últimes imatges)."""
    try:
        serie = llegeix_json('dades', 'serie.json')
    except OSError:
        return 0
    avui = dt.date.today()
    mes = 0
    for z in ZONES_RACO:
        p = imatges_s2(serie, z[0], avui)
        if p and p[1][0] > estat.get('raco_s2', {}).get(z[0], ''):
            mes = max(mes, (avui - dt.date.fromisoformat(p[0][0])).days + 1)
    return mes


def racons(estat, n):
    """Avisos del «meu racó»: un per zona (tema TEMA-z<i>-<idioma>). Retorna [{clau, tema, titol{}, text{}, click{}}]."""
    nous = []
    i_ = lambda l: IDI.index(l)
    # 4. Nevada a la vista a cada zona (z0: la zona on més neu es preveu)
    if not isinstance(n, Exception):
        per = {x['zona'][0]: x for x in n}
        for k, z in enumerate(ZONES_RACO):
            cand = [x for x in n if x['neu'] >= NEU_MIN] if k == 0 else [x for x in [per.get(z[0])] if x and x['neu'] >= NEU_MIN]
            if not cand:
                continue
            x = max(cand, key=lambda q: q['neu'])
            dia = min(q['primer'] for q in cand if q['primer']) if any(q['primer'] for q in cand) else dt.date.today().isoformat()
            clau = 'raco-z%d-nevada-%s' % (k, dia)
            ahir = 'raco-z%d-nevada-%s' % (k, (dt.date.fromisoformat(dia) - dt.timedelta(days=1)).isoformat())
            if clau in estat['enviats'] or ahir in estat['enviats']:
                continue
            maxim = round(x['neu'])
            cota = min((q['cota'] for q in cand if q['cota'] is not None), default=None)
            nom = (lambda l: z[3][i_(l)]) if k else (lambda l: x['zona'][3][i_(l)])
            nous.append({'clau': clau, 'zona': k, 'tags': 'snowflake',
                         'titol': {l: f(T[l]['rn_t'], z[3][i_(l)], maxim) for l in IDI},
                         'text': {l: f(T[l]['rn'], maxim, nom(l), nf(round((cota or ALT) / 100) * 100, l)) for l in IDI},
                         'click': {l: URL + PAG[l] + 'muntanya.html#cota-prev' for l in IDI}})
    # 5. Neu nova vista per Sentinel-2 (BETA)
    try:
        serie = llegeix_json('dades', 'serie.json')
        soroll = llegeix_json('dades', 'validacio_productes.json')['soroll_superficie']['zones']
    except (OSError, KeyError, ValueError) as e:
        print('Avís: sense sèrie Sentinel-2 per als avisos del racó (%s)' % e)
        return nous
    avui = dt.date.today()
    vistes = estat.setdefault('raco_s2', {})
    for k, z in enumerate(ZONES_RACO):
        p = imatges_s2(serie, z[0], avui)
        if not p:
            continue
        (da, a), (db, b) = p
        if db <= vistes.get(z[0], ''):
            continue
        primera, abans = z[0] not in vistes, vistes.get(z[0])
        vistes[z[0]] = db
        if primera or (avui - dt.date.fromisoformat(db)).days > S2_DIES:   # la primera vegada només es desa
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
                     'titol': {l: f(T[l]['rs_t'], z[3][i_(l)]) for l in IDI},
                     'text': {l: f(T[l]['rs'], nf(dv, l), data_curta(da, l), data_curta(db, l), nf1(pct, l)) for l in IDI},
                     'click': {l: URL + PAG[l] + '#zona=' + urllib.parse.quote(z[0]) for l in IDI}})
    return nous


def envia(a):
    for l in IDI:
        cos = {'topic': ('%s-z%d-%s' % (TEMA, a['zona'], l)) if 'zona' in a else ('%s-%s' % (TEMA, l)), 'title': a['titol'][l], 'message': a['text'][l], 'tags': [a['tags']],
               'click': a['click'][l], 'icon': URL + 'img/app/icona-192.png'}
        req = urllib.request.Request(NTFY, data=json.dumps(cos).encode('utf-8'), method='POST',
                                     headers={'Content-Type': 'application/json', 'User-Agent': 'neu-en-xifres-avisos'})
        with urllib.request.urlopen(req, timeout=30) as r:
            r.read()


def main():
    prova = '--prova' in sys.argv
    try:
        with open(ESTAT, encoding='utf-8') as fh:
            estat = json.load(fh)
    except OSError:
        estat = {}
    estat.setdefault('enviats', {})
    estat.setdefault('darrers', [])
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
        envia(a)
        estat['enviats'][a['clau']] = ara
        estat['darrers'].insert(0, {'data': ara, 'tipus': a['tipus'], 'titol': a['titol'], 'click': a['click']})
    # Avisos del racó: no surten a la llista general; si ntfy en refusa un (límit de peticions), es torna a provar a la propera
    for a in racs:
        print('[racó z%d] %s · %s' % (a['zona'], a['titol']['ca'], a['text']['ca']))
        if prova:
            continue
        try:
            envia(a)
            estat['enviats'][a['clau']] = ara
        except Exception as e:
            print('Avís del racó no enviat (%s)' % e)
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
