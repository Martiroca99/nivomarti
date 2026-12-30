"""Crònica setmanal de la neu (cronica.html): un resum automàtic de cada setmana, en català, castellà i anglès.

No fa servir Earth Engine: només llegeix dades que el web ja té.
  python scripts/cronica.py            # crònica del dilluns d'aquesta setmana (i les de la temporada que faltin)
  python scripts/cronica.py --totes    # torna a escriure totes les de la temporada

Escriu:
  dades/croniques/AAAA-MM-DD.json   una per dilluns (data de la crònica)
  dades/croniques/index.json        llista, la més nova primer
  cronica.xml, es/ i en/cronica.xml  canal RSS de cada idioma amb les 20 últimes
Sentinel-2 sempre per davant (com a tot el web):
  - superfície nevada, cota i «respecte a l'habitual»: Sentinel-2 (dades/serie.json), el mateix càlcul que la portada
    (index.html pintaComparacio) i la targeta per a xarxes (xarxes/targeta.py);
  - aigua a la neu: estimació experimental (Sentinel-2 + estacions, dades/swe_alta.json), només l'ordre de magnitud
    (fmt_aprox), la mateixa xifra que hidrologia.html; sense % d'ERA5-Land (no validat, mètode en revisió);
  - MODIS (dades/clima/) només com a context històric des del 2000: posició entre els hiverns acabats;
  - gruix mesurat a les estacions de 2.000 m o més (dades/gruix/dies/) i, a part i com a estimació, el canvi als cims amb fitxa
    (scripts/gruix_estacions.py i gruix_cims.js);
  - fusió (dades/fusio.json).
"""
import datetime as dt
import json
import re
import math
import os
import sys
from xml.sax.saxutils import escape

import gruix_estacions
import serie_s2
from serie_s2 import judici, MAX_FORAT as MAX_FORAT_S2, MAX_TAPAT, N_DIES as N_S2, dins_temporada as dins_temporada_s2, js_round, km2 as km2_sencers, temporada as temporada_s2

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = 'https://laneuenxifres.cat/'
TOT = "Tota l'àrea"
VISIBLE_MIN = 90      # % visible perquè una imatge Sentinel-2 compti (les ennuvolades enganyen)
DIES_MIN = 5          # la imatge de comparació ha de ser com a mínim 5 dies més antiga
DIES_VELLA = 5        # si la imatge té aquests dies o més el dilluns, el titular diu fins a quin dia arriba
CANVI = 100           # km²: per sota, la setmana es considera estable (soroll entre imatges: mediana 68, p80 104 km²; dades/validacio_productes.json)
PRIMERA_GRUIX = '2026-12-21'      # les cròniques anteriors, sense el paràgraf del gruix de les estacions, es queden com estaven
PRIMERA_ON = '2026-12-28'         # a partir d'aquesta: on puja i on baixa a les estacions, i el canvi estimat als cims
MIN_NORMAL = 5        # % nevat habitual mínim per comparar amb l'habitual (a la tardor és massa soroll)

MESOS = {
    'ca': ['de gener', 'de febrer', 'de març', "d'abril", 'de maig', 'de juny', 'de juliol', "d'agost", 'de setembre', "d'octubre", 'de novembre', 'de desembre'],
    'es': ['de enero', 'de febrero', 'de marzo', 'de abril', 'de mayo', 'de junio', 'de julio', 'de agosto', 'de septiembre', 'de octubre', 'de noviembre', 'de diciembre'],
    'en': ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
}
ZONA_CURT = {
    'Aran - Franja Nord de la Pallaresa': ("l'Aran", 'Arán', 'Aran'),
    'Ribagorçana - Vall Fosca': ('la Ribagorçana', 'la Ribagorçana', 'Ribagorçana'),
    'Pallaresa': ('la Pallaresa', 'la Pallaresa', 'Pallaresa'),
    'Perafita - Puigpedrós': ('Perafita-Puigpedrós', 'Perafita-Puigpedrós', 'Perafita-Puigpedrós'),
    'Vessant Nord del Cadí - Moixeró': ('el Cadí-Moixeró', 'el Cadí-Moixeró', 'Cadí-Moixeró'),
    'Ter - Freser': ('el Ter-Freser', 'el Ter-Freser', 'Ter-Freser'),
    'Prepirineu': ('el Prepirineu', 'el Prepirineo', 'the Pre-Pyrenees'),
}
IDI = ['ca', 'es', 'en']


def nf(x, l):
    s = '{:,.0f}'.format(round(x))
    return s.replace(',', '.') if l != 'en' else s


def nf_sig(x, l):
    return ('+' if x > 0 else '−' if x < 0 else '') + nf(abs(x), l)


def pct_txt(x, l):
    if x >= 10:
        return str(round(x))
    t = '%.1f' % x
    return t if l == 'en' else t.replace('.', ',')


def el_pc(t, l):
    """En català, «l'11 %», «l'1 %», «el 54 %»; en castellà «el 54 %» ja va al text; en anglès res."""
    if l != 'ca':
        return t
    return ("l'" if t.split(',')[0] in ('1', '11') else 'el ') + t


def mm_txt(x, l):
    """mm com hidrologia.html: un decimal per sota de 10."""
    if x >= 10:
        return nf(x, l)
    t = '%.1f' % x
    return t if l == 'en' else t.replace('.', ',')


def data_txt(iso, l):
    d = dt.date.fromisoformat(iso)
    return ('%d %s' % (d.day, MESOS[l][d.month - 1])) if l != 'en' else '%d %s' % (d.day, MESOS[l][d.month - 1])


def fins_dia(iso, l):
    """«al 15 de desembre», «a l'11 de gener»; en castellà «el 15 de diciembre»."""
    t = data_txt(iso, l)
    return t if l == 'en' else 'el ' + t if l == 'es' else ("a l'" if t.split()[0] in ('1', '11') else 'al ') + t


def dates_ep(i0, i1, l):
    """«del 14 al 16 de desembre», «del 30 de novembre al 2 de desembre», «del 14 de desembre» (i es/en)."""
    a, b = dt.date.fromisoformat(i0), dt.date.fromisoformat(i1)
    if l == 'en':
        if a == b:
            return 'of %d %s' % (a.day, MESOS[l][a.month - 1])
        if a.month == b.month:
            return 'of %d–%d %s' % (a.day, b.day, MESOS[l][b.month - 1])
        return 'of %d %s – %d %s' % (a.day, MESOS[l][a.month - 1], b.day, MESOS[l][b.month - 1])
    de = lambda d: ("de l'%d" % d) if l == 'ca' and d in (1, 11) else 'del %d' % d
    al = lambda d: ("a l'%d" % d) if l == 'ca' and d in (1, 11) else 'al %d' % d
    if a == b:
        return '%s %s' % (de(a.day), MESOS[l][a.month - 1])
    if a.month == b.month:
        return '%s %s %s' % (de(a.day), al(b.day), MESOS[l][b.month - 1])
    return '%s %s %s %s' % (de(a.day), MESOS[l][a.month - 1], al(b.day), MESOS[l][b.month - 1])


RANG_MAX_EP = 30      # fins a aquest lloc es diu el rànquing des del 2000; més avall, el de la temporada


def frase_cims(L, l, ck, nc, cims):
    """Els cims més blancs i els que menys. Amb 3 o més empatats al 100 % (o al 0 %) se'n diu el nombre: triar-ne dos no voldria dir res."""
    pct = lambda k: cims[k]['pct']
    tots, cap = sum(pct(k) >= 100 for k in ck), sum(pct(k) <= 0 for k in ck)
    base = L['cims']
    inici, resta = base[:base.index(',') + 1], base[base.index('): ') + 1:]
    dalt, baix = base[len(inici):-len(resta)].split('), ')
    y, baix = baix.split(' ', 1)
    if tots == len(ck):
        return f(L['cims_tots'], tots)
    if tots >= 3:
        dalt, baix = ' ' + f(L['cims_dalt'], tots) + ' (', L['cims_baix'] + baix[baix.index(','):][1:]
    if cap >= 3:
        baix = f(L['cims_zero'], cap)
    if tots >= 3 and tots == len(ck) - 1:      # només n'hi ha un que no hi arriba: no se'n poden dir dos
        y, baix = L['i'].strip(), f(L['cims_baix1'], nc(ck[-1]), pct(ck[-1]))
    if cap >= 3 and cap == len(ck) - 1:
        dalt = f(L['cims_dalt1'], nc(ck[0]), pct(ck[0]))[:-1]
    t = inici + (dalt[:-2] if tots >= 3 else dalt + ')') + (', ' + y + ' ' + baix if tots < len(ck) and cap < len(ck) else '') + resta
    return f(t, len(ck), nc(ck[0]), pct(ck[0]), nc(ck[1]), pct(ck[1]), nc(ck[-1]), pct(ck[-1]), nc(ck[-2]), pct(ck[-2]))


def episodi_setmana(eps, dilluns):
    """L'episode (dades/episodis.json, scripts/episodis.py) de la setmana de la crònica (els 7 dies fins al dilluns):
    si n'hi ha més d'un, el millor classificat (les nevades primer si empaten). Si Sentinel-2 no el confirma
    (confirmat = «no»), no se'n parla: mana Sentinel-2, com a la resta de la crònica."""
    ini, fi = (dilluns - dt.timedelta(days=6)).isoformat(), dilluns.isoformat()
    v = [e for e in eps or [] if e['inici'] <= fi and e['fi'] >= ini and e.get('confirmat') != 'no']
    return min(v, key=lambda e: (e['rang'], e['tipus'] != 'nevada')) if v else None


def frase_episodi(e, l):
    L = T[l]
    if e['rang'] <= RANG_MAX_EP:
        r = L['ep_1'] if e['rang'] == 1 else f(L['ep_n'], rang(e['rang'], l))
    else:
        r = L['ep_t1'] if e['rang_temporada'] == 1 else f(L['ep_tn'], rang(e['rang_temporada'], l))
    if e['tipus'] == 'nevada':
        return f(L['ep_nevada'], dates_ep(e['inici'], e['fi'], l), L['ep_' + e['classe']], nf(e['km2'], l), r)
    return f(L['ep_fusio'], dates_ep(e['inici'], e['fi'], l), '', nf(e['km2'], l), r)


def zona(z, l):
    return ZONA_CURT[z][IDI.index(l)]


# Cims amb fitxa (dades/llocs.json, la mateixa llista que muntanya.js): nom curt amb article (ca, es, en)
CIM_NOM = {
    'pica-estats': ("la Pica d'Estats", "la Pica d'Estats", "Pica d'Estats"), 'montardo': ('el Montardo', 'el Montardo', 'Montardo'),
    'besiberri': ('el Besiberri Nord', 'el Besiberri Nord', 'Besiberri Nord'), 'comaloforno': ('el Comaloforno', 'el Comaloforno', 'Comaloforno'),
    'molieres': ('el Tuc de Molières', 'el Tuc de Molières', 'Tuc de Molières'), 'mauberme': ('el Maubèrme', 'el Maubèrme', 'Maubèrme'),
    'bassiero': ('el Bassiero', 'el Bassiero', 'Bassiero'), 'peguera': ('el Peguera', 'el Peguera', 'Peguera'),
    'mont-roig': ('el Mont-roig', 'el Mont-roig', 'Mont-roig'), 'certascan': ('el Certascan', 'el Certascan', 'Certascan'),
    'monteixo': ('el Monteixo', 'el Monteixo', 'Monteixo'), 'saloria': ('el Salòria', 'el Salòria', 'Salòria'),
    'puigpedros': ('el Puigpedrós', 'el Puigpedrós', 'Puigpedrós'), 'tossa-alp': ("la Tosa d'Alp", "la Tosa d'Alp", "Tosa d'Alp"),
    'vulturo': ('el Vulturó', 'el Vulturó', 'Vulturó'), 'pedraforca': ('el Pedraforca', 'el Pedraforca', 'Pedraforca'),
    'puigmal': ('el Puigmal', 'el Puigmal', 'Puigmal'), 'bastiments': ('el Bastiments', 'el Bastiments', 'Bastiments'),
    'gra-fajol': ('el Gra de Fajol', 'el Gra de Fajol', 'Gra de Fajol'), 'balandrau': ('el Balandrau', 'el Balandrau', 'Balandrau'),
    'taga': ('el Taga', 'el Taga', 'Taga'),
}
JUDICI_3 = {'molt_menys': 'menys', 'menys': 'menys', 'normal': 'normal', 'mes': 'mes', 'molt_mes': 'mes'}


def apostrofa(t):
    """En català, «l'1 de gener», «de l'11 de gener» i «l'11a», no «el 1», «del 11» ni «la 11a». Els percentatges ja ho fan a el_pc()."""
    t = re.sub(r"\b([Ee])l (11?) (?=de |d['’])", lambda m: ("L'" if m[1] == 'E' else "l'") + m[2] + ' ', t)
    t = re.sub(r"\b(de|a)l (11?) (?=de |d['’]|al )", r"\1 l'\2 ", t)
    return re.sub(r'\bla 11a\b', "l'11a", t)


def prep(p, nom, l):
    """«de» / «a» davant d'un nom amb article: del, al, dels, als (ca); del, al (es). La resta («en», «by», «in») tal qual."""
    if p in ('de', 'a') and l in ('ca', 'es'):
        for art, (de, a) in (('el ', ('del ', 'al ')), ('els ', ('dels ', 'als '))):
            if nom.startswith(art):
                return (de if p == 'de' else a) + nom[len(art):]
    return p + ' ' + nom


def a_zona(z, l):
    """La zona darrere de «on … és»: en català amb «a» («és a l'Aran»); en castellà i anglès la preposició ja és a la plantilla."""
    return prep('a', zona(z, l), l) if l == 'ca' else zona(z, l)


EN = {'ca': 'a', 'es': 'en', 'en': 'in'}


def on_zona(z, l):
    """«a l'Aran», «en Arán», «in Aran»."""
    return prep(EN[l], zona(z, l), l)


def a_cim(k, l):
    """«al Montardo», «a la Pica d'Estats», «en el Montardo», «at Montardo»."""
    return prep('at' if l == 'en' else EN[l], CIM_NOM[k][IDI.index(l)], l)


def cap(t):
    return t[:1].upper() + t[1:]


def enumera(v, l):
    return v[0] if len(v) == 1 else ', '.join(v[:-1]) + T[l]['i'] + v[-1]


def nom_temporada(a):
    return '%d-%02d' % (a, (a + 1) % 100)


def temporada(d):
    return d.year if d.month >= 10 else d.year - 1


def interpolada_s2(dies, a0, zona_s2=TOT):
    """Sèrie Sentinel-2 dia a dia d'una zona, en km² (scripts/serie_s2.py)."""
    return serie_s2.interpola(dies, a0, zona_s2, 100)


def fmt_aprox(v, l):
    """Volum experimental: només l'ordre de magnitud (una xifra significativa), la mateixa regla que
    hidrologia.js, clima.js i butlleti.html (fmtAprox)."""
    if v < 10:
        return nf(max(1, round(v)), l)
    p = 10 ** math.floor(math.log10(v))
    return nf(round(v / p) * p, l)


def cota50(v):
    """Cota arrodonida a 50 m com comu.js (cota50): 2.125 → 2.150 (round() de Python arrodoneix al parell)."""
    return js_round(v / 50) * 50


def desenes(v):
    """km² d'una altra temporada, arrodonits a desenes (les meitats, cap amunt)."""
    return js_round(v / 10) * 10


def de_a_pct(na, nb):
    """En català, «del 51» i «a menys de l'1», «de l'11» i «al 8»."""
    de = 'de ' if na.startswith('menys') else "de l'" if na in ('1', '11') else 'del '
    a = 'a ' if nb.startswith('menys') else "a l'" if nb in ('1', '11') else 'al '
    return de + na, a + nb


def llegeix(*cami):
    with open(os.path.join(ARREL, *cami), encoding='utf-8') as f:
        return json.load(f)


# ---------------------------------------------------------------- dades
class Dades:
    def __init__(self):
        s = llegeix('dades', 'serie.json')
        self.s2 = [d for d in s['dies'] if float(d.get('visible') or 0) >= VISIBLE_MIN and d['zones'].get(TOT)]
        self.resum = llegeix('dades', 'clima', 'resum.json')
        self.temp = {}
        for a in self.resum['temporades']:
            try:
                self.temp[a] = llegeix('dades', 'clima', 'temporada_%d.json' % a)
            except OSError:
                pass
        # Passades del satèl·lit amb el % visible (també les ennuvolades que no han arribat a la sèrie)
        self.passades = dict(s.get('passades') or {})
        self.passades.update({d['data']: round(float(d.get('visible') or 0)) for d in s['dies']})
        # Dies en què només hi ha passat l'òrbita que veu la part est (scripts/passades.py): no es donen per ennuvolats
        try:
            act = llegeix('dades', 'actual.json')
        except (OSError, ValueError):
            act = {}
        self.parcials = set(act.get('parcials') or [])
        self.est = act.get('est')            # zones de l'est amb una imatge més nova que la de tota l'àrea (scripts/est.py)
        self.serie_tota = s['dies']          # totes les imatges, com la portada (per al % respecte a l'habitual)
        try:
            self.alta = llegeix('dades', 'swe_alta.json')
        except OSError:
            self.alta = None
        try:
            self.fusio = llegeix('dades', 'fusio.json')
        except OSError:
            self.fusio = None
        try:
            self.episodis = llegeix('dades', 'episodis.json').get('episodis') or []
        except (OSError, ValueError):
            self.episodis = []
        try:
            self.llocs = llegeix('dades', 'llocs.json')     # neu de cada cim amb fitxa, només de l'última imatge
        except OSError:
            self.llocs = None

    def imatge(self, fins):
        """Última imatge clara fins a la data (inclosa)."""
        c = [d for d in self.s2 if d['data'] <= fins]
        return c[-1] if c else None

    def modis(self, dia_m):
        """% nevat MODIS de la temporada a la data, el normal i la posició entre totes les temporades. Si la data encara és després
        de l'últim dia clar, el valor i el dia són els d'aquell dia (ultim_vist)."""
        t = temporada(dia_m)
        if t not in self.temp:
            return None
        serie = self.temp[t]['modis']['zones'][TOT]['total']
        i = min((dia_m - dt.date(t, 10, 1)).days, ultim_vist(self.temp[t]))
        while i >= 0 and serie[i] is None:
            i -= 1
        if i < 0:
            return None
        normal = self.resum['clima'][TOT]['neu']['mitjana'][i]
        vals = []
        for a, tt in self.temp.items():
            v = tt['modis']['zones'][TOT]['total']
            if i < len(v) and v[i] is not None:
                vals.append((v[i], a))
        rang = 1 + sum(1 for v, a in vals if v > serie[i])
        return {'dia': (dt.date(t, 10, 1) + dt.timedelta(days=i)).isoformat(), 'pct': serie[i], 'normal': normal,
                'rang': rang, 'n': len(vals)}

    def swe(self, dia_m):
        t = temporada(dia_m)
        if t not in self.temp:
            return None
        serie = self.temp[t]['era5'].get(TOT, {}).get('swe') or []
        i = min((dia_m - dt.date(t, 10, 1)).days, len(serie) - 1)
        while i >= 0 and serie[i] is None:
            i -= 1
        if i < 0:
            return None
        normal = self.resum['clima'][TOT]['swe']['mitjana'][i]
        km2 = self.resum['arees_km2'][TOT]['total']
        return {'dia': (dt.date(t, 10, 1) + dt.timedelta(days=i)).isoformat(), 'mm': serie[i], 'normal': normal,
                'hm3': serie[i] * km2 / 1000}

    def habitual(self, dia_m, zona_s2=TOT):
        """% de superfície nevada (Sentinel-2) respecte a la mitjana de les altres temporades: el MATEIX càlcul que la portada
        (scripts/serie_s2.py i serie-s2.js), amb les imatges fins al dilluns.
        'altres' = superfície de cada una de les altres temporades el mateix dia (per a «fa un any» i els extrems)."""
        fins = dia_m.isoformat()
        dies = [d for d in self.serie_tota if d['data'] <= fins and dins_temporada_s2(d['data'])]
        h = serie_s2.habitual(dies, fins, zona_s2, 100)
        return h and {'dia': h['dia'], 'km2': h['valor'], 'mitjana': h['mitjana'], 'pct': h['pct'], 'poca': h['poca'], 'terc': h['terc'],
                      'des_de': min(h['anys']), 'fins_a': max(h['anys']) + 1, 'altres': {a: round(v) for a, v in h['altres'].items()},
                      'altres_km2': list(h['altres'].values())}

    def habitual_est(self, e, zona_s2):
        """El mateix, d'una zona de l'est el dia de la seva imatge (com serie_s2.avui_est)."""
        dies = [d for d in self.serie_tota if d['data'] < e['data'] and dins_temporada_s2(d['data'])]
        return serie_s2.habitual(dies + [{'data': e['data'], 'zones': e['zones']}], e['data'], zona_s2, 100)

    def aigua(self, dia_m):
        """Millor estimació de l'aigua a la neu (Sentinel-2 + estacions), la mateixa que hidrologia.html:
        última data amb valor fins al dilluns, en hm³, amb l'interval del 80 %."""
        if not self.alta:
            return None
        t = self.alta['temporades'].get(str(temporada(dia_m)))
        z = t and t['zones'].get(TOT)
        if not z:
            return None
        for i in range(len(t['dies']) - 1, -1, -1):
            if t['dies'][i] <= dia_m.isoformat() and z['mm'][i] is not None:
                hm3 = z['mm'][i] * self.alta['arees_km2'][TOT] / 1000
                vist = z.get('vist') or []
                poc = [q for q, v in t['zones'].items() if q in ZONA_CURT and v['mm'][i] is None]      # vistes tan poc que hidrologia.html no en dona cap xifra
                return {'dia': t['dies'][i], 'mm': z['mm'][i], 'hm3': hm3, **({'vist': round(100 * vist[i])} if i < len(vist) and vist[i] is not None else {}), **({'poc': poc} if poc else {}),
                        'lo': hm3 * self.alta['factor_baix'], 'hi': hm3 * self.alta['factor_alt']}
        return None

    def serie_temporada(self, dia_m):
        t = temporada(dia_m)
        ini = dt.date(t, 10, 1).isoformat()
        return [[d['data'], km2_sencers(d['zones'][TOT]['neu_est_ha'])] for d in self.s2 if ini <= d['data'] <= dia_m.isoformat()]


# Correccions de cròniques ja publicades: surten com a nota visible a cronica.html, al butlletí i a l'RSS.
# Després d'afegir-ne una: python scripts/cronica.py --refes AAAA-MM-DD (torna a escriure només aquell dilluns).
CORRECCIONS = {
    '2026-11-23': {
        'ca': 'Corregida el 22 de desembre del 2026. La comparació amb altres temporades és ara per al 20 de novembre, el dia de la imatge, i no per al 19: canvien els km² d\'aquelles temporades i quantes se\'n comparen. El títol deia «setmana estable», però havien marxat 93 dels 113 km² nevats. Els km² nevats i el 2 % de l\'habitual són els mateixos.',
        'es': 'Corregida el 22 de diciembre de 2026. La comparación con otras temporadas es ahora para el 20 de noviembre, el día de la imagen, y no para el 19: cambian los km² de esas temporadas y cuántas se comparan. El título decía «semana estable», pero habían desaparecido 93 de los 113 km² nevados. Los km² nevados y el 2 % de lo habitual son los mismos.',
        'en': 'Corrected on 22 December 2026. The comparison with other seasons is now for 20 November, the day of the image, not the 19th: the km² of those seasons and how many are compared change. The title said “a steady week”, but 93 of the 113 km² of snow had gone. The snow-covered km² and the 2 % of normal are the same.'},
    '2026-11-30': {
        'ca': 'Corregida el 22 de desembre del 2026. La superfície nevada era el 66 % de l\'habitual, menys neu que de costum, i no el 92 % que deia aquesta crònica. El càlcul anterior agafava el dia abans de la imatge i omplia massa dies sense observació. També canvien les comparacions per zones i amb altres temporades. A les solanes no es podia donar una cota fiable; no és que la neu no hi cobrís la meitat del terreny enlloc. Els km² nevats són els mateixos. El 24 de desembre s\'ha corregit la posició des del 2000: és la 22a, no la 14a, perquè MODIS veia neu falsa a l\'ombra.',
        'es': 'Corregida el 22 de diciembre de 2026. La superficie nevada era el 66 % de lo habitual, menos nieve que de costumbre, y no el 92 % que decía esta crónica. El cálculo anterior tomaba el día previo a la imagen y rellenaba demasiados días sin observación. También cambian las comparaciones por zonas y con otras temporadas. En las solanas no se podía dar una cota fiable; no es que la nieve no cubriera la mitad del terreno en ninguna parte. Los km² nevados son los mismos. El 24 de diciembre se ha corregido la posición desde 2000: es la 22.ª, no la 14.ª, porque MODIS veía nieve falsa en la sombra.',
        'en': 'Corrected on 22 December 2026. The snow-covered area was 66 % of normal, less snow than usual, not the 92 % this report gave. The earlier calculation used the day before the image and filled in too many days without observations. The comparisons by zone and with other seasons also change. On south-facing slopes no reliable snow line could be given; it was not that snow covered less than half the ground everywhere. The snow-covered km² are the same. On 24 December the ranking since 2000 was corrected: it is the 22nd, not the 14th, because MODIS was seeing false snow in the shade.'},
    '2026-12-07': {
        'ca': 'Corregida el 22 de desembre del 2026. La setmana anterior la neu era el 66 % de l\'habitual, no el 92 %, i el Cadí-Moixeró és ara al 97 %, no al 103 %. Era la temporada amb menys neu de les 8 que es poden comparar, no de totes des del 2017, i a les solanes no es podia donar una cota fiable. Un any abans hi havia uns 1.010 km², no 1.020 (arrodoniment). La resta de xifres són les mateixes.',
        'es': 'Corregida el 22 de diciembre de 2026. La semana anterior la nieve era el 66 % de lo habitual, no el 92 %, y el Cadí-Moixeró está ahora en el 97 %, no en el 103 %. Era la temporada con menos nieve de las 8 que se pueden comparar, no de todas desde 2017, y en las solanas no se podía dar una cota fiable. Un año antes había unos 1.010 km², no 1.020 (redondeo). Las demás cifras son las mismas.',
        'en': 'Corrected on 22 December 2026. The week before, snow was 66 % of normal, not 92 %, and Cadí-Moixeró is now at 97 %, not 103 %. It was the season with least snow of the 8 that can be compared, not of all since 2017, and no reliable snow line could be given for south-facing slopes. A year earlier there were about 1,010 km², not 1,020 (rounding). All other figures are the same.'},
    '2026-12-14': {
        'ca': 'Corregida el 22 de desembre del 2026. A les solanes no es podia donar una cota fiable; el text deia que la neu no hi cobria la meitat del terreny. Un any abans hi havia uns 1.010 km², no 1.020 (arrodoniment). La resta de xifres són les mateixes.',
        'es': 'Corregida el 22 de diciembre de 2026. En las solanas no se podía dar una cota fiable; el texto decía que la nieve no cubría la mitad del terreno. Un año antes había unos 1.010 km², no 1.020 (redondeo). Las demás cifras son las mismas.',
        'en': 'Corrected on 22 December 2026. No reliable snow line could be given for south-facing slopes; the text said snow covered less than half the ground there. A year earlier there were about 1,010 km², not 1,020 (rounding). All other figures are the same.'},
    '2026-12-21': {
        'ca': 'Corregida el 22 de desembre del 2026. La cota a les obagues, 2.125 m, s\'arrodoneix a 2.150 m, no a 2.100 m. A les solanes no es pot donar una cota fiable; el text deia que la neu no hi cobria la meitat del terreny. La 2023-24 (uns 1.170 km², no 1.160) és la que menys neu tenia de les que es poden comparar, no de totes des del 2017. El 30 de desembre s\'ha corregit la neu dels cims: el segon més blanc és el Certascan (76 %), per davant de la Pica d\'Estats (74 %).',
        'es': 'Corregida el 22 de diciembre de 2026. La cota en las umbrías, 2.125 m, se redondea a 2.150 m, no a 2.100 m. En las solanas no se puede dar una cota fiable; el texto decía que la nieve no cubría la mitad del terreno. La 2023-24 (unos 1.170 km², no 1.160) es la que menos nieve tenía de las que se pueden comparar, no de todas desde 2017. El 30 de diciembre se ha corregido la nieve de las cimas: la segunda más blanca es el Certascan (76 %), por delante de la Pica d\'Estats (74 %).',
        'en': 'Corrected on 22 December 2026. The snow line on north-facing slopes, 2,125 m, rounds to 2,150 m, not 2,100 m. No reliable snow line can be given for south-facing slopes; the text said snow covered less than half the ground there. 2023-24 (about 1,170 km², not 1,160) had the least snow of the seasons that can be compared, not of all since 2017. On 30 December the snow on the peaks was corrected: the second whitest is Certascan (76 %), ahead of Pica d\'Estats (74 %).'},
    '2026-12-28': {
        'ca': 'Corregida el 30 de desembre del 2026. El cercle de 500 m on es mira la neu de cada cim quedava una mica desplaçat. Fora de l\'est, el segon cim més blanc és el Certascan (76 %), per davant de la Pica d\'Estats (74 %), i el Salòria té un 28 %, no un 32 %. A l\'est, el Taga té un 14 %, no un 16 %. La resta de xifres són les mateixes.',
        'es': 'Corregida el 30 de diciembre de 2026. El círculo de 500 m donde se mira la nieve de cada cima quedaba un poco desplazado. Fuera del este, la segunda cima más blanca es el Certascan (76 %), por delante de la Pica d\'Estats (74 %), y el Salòria tiene un 28 %, no un 32 %. En el este, el Taga tiene un 14 %, no un 16 %. Las demás cifras son las mismas.',
        'en': 'Corrected on 30 December 2026. The 500 m circle used to look at the snow on each peak was slightly off. Outside the east, the second whitest peak is Certascan (76 %), ahead of Pica d\'Estats (74 %), and Salòria has 28 %, not 32 %. In the east, Taga has 14 %, not 16 %. All other figures are the same.'},
}


# ---------------------------------------------------------------- textos
T = {
    'ca': {
        'puja': 'La neu guanya terreny: {0} km²', 'baixa': 'La neu recula: {0} km²',
        # Si la imatge ja té uns quants dies, el titular diu fins a quin dia: després pot haver nevat (21-XII-2026)
        'puja_fins': 'La neu guanya terreny fins {1}: {0} km²', 'baixa_fins': 'La neu recula fins {1}: {0} km²',
        'estable': 'Setmana estable per a la neu al Pirineu', 'primera': 'Primera crònica de la temporada', 'poca': 'Molt poca neu al Pirineu: {0} km²', 'sense': 'Setmana sense imatges noves del satèl·lit',
        'ara': 'El {0}, el satèl·lit Sentinel-2 veia {1} km² nevats al Pirineu català, {2} % del terreny per sobre dels 1.000 m.',
        'compara': ' A la imatge clara anterior, del {0}, n\'hi havia {1}: la superfície nevada {2}.', 'var': ('ha crescut {0} km²', 'ha minvat {0} km²', 'és la mateixa'),
        # Si entremig hi ha una altra imatge clara, la que es compara no és «l'anterior»
        'compara_mig': ' El {0} n\'hi havia {1}: la superfície nevada {2}.',
        'repe': ' No hi ha cap imatge clara més nova: és la mateixa que la setmana passada.',
        'est_repe': ' Cap de les dues imatges és nova: ja eren a la crònica de la setmana passada.',
        'parcials': ' Sentinel-2 també hi va passar {0}, però la passada només cobria la part est, menys de la meitat de l\'àrea.', 'dia': 'el {0}',
        'passades': ' {2}, el satèl·lit hi ha passat {0}, però amb massa núvols per fer el recompte de tot el Pirineu (cal veure almenys el {1} % del terreny).', 'pas': 'el {0} ({1} % visible)', 'i': ' i ', 'des': ('Des de llavors', 'Des del {0}'),
        # Amb tres passades ennuvolades o més, no es diuen una per una
        'passades_n': ' {4} hi ha hagut {0} passades més que cobrien tot el Pirineu, però amb massa núvols per fer el recompte: la millor, la del {1}, deixava veure {2} % del terreny, i cal veure\'n almenys el {3} %.',
        # Les zones de l'est amb una imatge més nova que la de tot el Pirineu (actual.est, scripts/est.py)
        'est_puja': "La neu guanya terreny a l'est del Pirineu: {0} km²", 'est_baixa': "La neu recula a l'est del Pirineu: {0} km²", 'est_nou': "Imatge nova només a l'est del Pirineu",
        'est': "El {0}, el satèl·lit Sentinel-2 va veure l'est del Pirineu català: {1} hi havia {2} km² nevats.", 'est_dif': ' El {0} n\'hi havia {1}.',
        'est_ara': "L'última imatge que veu tot el Pirineu català és la del {0}: {1} km² nevats, {2} % del terreny per sobre dels 1.000 m.",
        'est_zones': 'Part de terreny nevat a cada zona', 'est_zones_hab': " i, entre parèntesis, quant és respecte a l'habitual per a la data (100 % = l'habitual)", 'est_zones_dia': 'El {0}: {1}.',
        'est_cota': "El {0}, la cota de neu (on més de la meitat del terreny és nevat) era cap als {1}", 'est_cota_s_no': ', i a les solanes la neu no cobria la meitat del terreny', 'est_cota_mes': ' El {0}, sense separar obagues i solanes, era cap als {1}.',
        'est_cims': "Part de terreny nevat a l'altitud de cada cim amb fitxa i al seu voltant.", 'est_cims_est': " A l'est, el {0} ({1}): ", 'est_cims_dia': ' Són xifres de la imatge del {0}.', 'est_cims_resta': ' A la resta, el {0} ({1}): ',
        'est_cim': ('1 cim', '{0} cims'), 'est_blancs': 'els més blancs, {0}', 'est_menys': 'el que menys, {0}', 'est_dalt': '{0} del tot nevats (100 %)', 'est_zero': '{0} sense neu a la vista (0 %)',
        'est_hab': " Respecte a l'habitual per a cada data (estimació BETA), a l'est {0}; a la resta, {1}.", 'cims_v_est': ('tenia', 'tenien', 'tots'),
        'zona_mes': ' On més ha canviat és {0} ({1} km²).',
        'zona_mes2': ' On més ha canviat és {0} ({1} km²) i {2} ({3} km²).',
        'zones': 'Per zones, on hi ha més terreny nevat és {0} ({1} %); després venen {2} ({3} %) i {4} ({5} %).', 'zones_poca': ' {0} gairebé no n\'hi ha ({1} %).', 'zones_min': ' La que menys en té és {0} ({1} %).',
        'zones_hab': ' Respecte a l\'habitual per aquestes dates, la zona que en té més és {0} ({1} %) i la que en té menys, {2} ({3} %).',
        'zones_hab_tot': ' Respecte a l\'habitual per aquestes dates, totes les zones estan per sota: {0} % {1} {2} % {3}.',
        'zones_poques': ' La xifra {0} surt de comparar només {1} temporades anteriors.', 'zones_poques_n': ' Les xifres {0} surten de comparar només {1} temporades anteriors.',
        'zones_hab_sobre': ' Respecte a l\'habitual per aquestes dates, totes les zones estan per sobre: {0} % {1} {2} % {3}.',
        'hab_set': ' El {1} era {0} %.',
        'fa_any': ' Fa un any, la temporada {0}, per aquestes dates hi havia uns {1} km² nevats.', 'extrems': ' De les temporades anteriors que es poden comparar en aquesta data, la que tenia més neu era la {0} (uns {1} km²) i la que menys, la {2} (uns {3} km²).',
        'cims': 'Dels {0} cims amb fitxa al web, els més blancs són {1} ({2} %) i {3} ({4} %), i els que tenen menys neu, {5} ({6} %) i {7} ({8} %): és la part del terreny nevat a l\'altitud de cada cim i al seu voltant.',
        'cims_dalt': '{0} surten del tot nevats (100 %)', 'cims_baix': 'els que tenen menys neu són', 'cims_baix1': 'l\'altre és {0} ({1} %)', 'cims_dalt1': ' només se\'n veu a {0} ({1} %)',
        'cims_tots': 'Els {0} cims amb fitxa al web surten tots del tot nevats (100 %): és la part del terreny nevat a l\'altitud de cada cim i al seu voltant.', 'cims_zero': 'a {0} no s\'hi veu neu (0 %)',
        'cims_hab': ' Comparats amb l\'habitual per aquestes dates (estimació BETA), {0}.', 'cims_n': {'menys': '{0} en {1} menys que de costum', 'normal': '{0} en {1} una quantitat normal', 'mes': '{0} en {1} més que de costum'}, 'cims_v': ('té', 'tenen', 'tots'),
        'a': 'a',
        'pic': ' Entremig, el {0}, havia arribat a {1} km².', 'nevat': ' Després del {0} ha nevat, i ara hi pot haver més neu que la que es veia aquell dia.',
        'cota': 'La cota de neu (on més de la meitat del terreny és nevat) és cap als {0} m a les obagues', 'cota_s': ' i cap als {0} m a les solanes', 'cota_s_no': ', i a les solanes la neu encara no cobreix la meitat del terreny', 'cota_s_nf': '; a les solanes no se\'n pot donar cap de fiable',
        'cota_dif': ' ({0} m respecte a la imatge anterior)', 'cota_dif_mig': ' ({0} m respecte a la imatge del {1})', 'punt': '.',
        'pos': 'Per a la data del {0}, aquesta és la {1} temporada amb més neu de les {2} que es poden comparar. ', 'pos_menys': 'Per a la data del {0}, aquesta és la {1} temporada amb menys neu de les {2} que es poden comparar. ', 'pos1': 'Per a la data del {0}, aquesta és la temporada amb més neu de les {2} que es poden comparar. ', 'posn': 'Per a la data del {0}, aquesta és la temporada amb menys neu de les {2} que es poden comparar. ',
        'hab': 'Comparada amb la mitjana de les {0} temporades des del 2017 amb imatges clares al voltant d\'aquesta data, la superfície nevada del {1} és {2} % de l\'habitual: {3}.', 'hab_tapat': ' Aquell dia només es veia {0} % del terreny; la neu de sota els núvols és una estimació.',
        'modis': ' Amb la perspectiva més llarga dels hiverns des del 2000 (satèl·lits MODIS i VIIRS, de menys detall), és la {0} temporada amb {2} neu en aquesta data, de {1}.', 'modis_ex': ' Amb la perspectiva més llarga dels hiverns des del 2000 (satèl·lits MODIS i VIIRS, de menys detall), és la temporada amb {2} neu en aquesta data de les {1}.', 'mes_menys': ('més', 'menys'),
        'molt_mes': 'molta més neu que de costum', 'mes': 'més neu que de costum', 'normal': 'una quantitat normal', 'menys': 'menys neu que de costum', 'molt_menys': 'molta menys neu que de costum',
        'aviat': 'Encara és massa aviat per comparar amb l\'habitual: a la tardor la neu va i ve.',
        'aigua': 'L\'aigua guardada a la neu és de l\'ordre de {0} hm³ ({1}). És una estimació BETA, feta amb Sentinel-2 i les estacions de neu, que segueix bé com puja i baixa la neu però no el volum exacte (comparada amb les dades de la Confederació Hidrogràfica de l\'Ebre).',
        'aigua_vist': ' Aquella setmana el satèl·lit només va veure {0} % del terreny{1}: la neu de la resta és estimada.', 'aigua_poc': ', i molt poc {0}',
        'aigua_cap': 'Encara gairebé no hi ha aigua guardada a la neu (estimació del {0} amb Sentinel-2 i les estacions).',
        'fusio_ok': ' Amb la neu acumulada fins ara, el model de fusió (MODIS i ERA5-Land, des del 2000) calcula que la neu marxaria {0}.', 'fusio_hora': '{0} dies abans del normal', 'fusio_tard': '{0} dies més tard del normal', 'fusio_normal': 'en dates normals',
        'rang': ['1a', '2a', '3a', '4a', '5a', '6a', '7a', '8a', '9a', '10a'], 'rang_n': '{0}a',
        'ep_nevada': ' La nevada {0}, {1}, ha emblanquinat {2} km² i {3} (MODIS).', 'ep_fusio': ' La fusió ràpida {0} s\'ha endut {2} km² de neu i {3} (MODIS).',
        'ep_atlantica': "sobretot a l'oest", 'ep_mediterrania': "sobretot a l'est", 'ep_general': 'general a tot el Pirineu', 'ep_local': 'local',
        'ep_1': 'és la més gran des del 2000', 'ep_n': 'és la {0} més gran des del 2000', 'ep_t1': 'és la més gran de la temporada', 'ep_tn': 'és la {0} més gran de la temporada',
    },
    'es': {
        'puja': 'La nieve gana terreno: {0} km²', 'baixa': 'La nieve retrocede: {0} km²', 'puja_fins': 'La nieve gana terreno hasta {1}: {0} km²', 'baixa_fins': 'La nieve retrocede hasta {1}: {0} km²',
        'estable': 'Semana estable para la nieve en el Pirineo', 'primera': 'Primera crónica de la temporada', 'poca': 'Muy poca nieve en el Pirineo: {0} km²', 'sense': 'Semana sin imágenes nuevas del satélite',
        'ara': 'El {0}, el satélite Sentinel-2 veía {1} km² nevados en el Pirineo catalán, el {2} % del terreno por encima de 1.000 m.',
        'compara': ' En la imagen despejada anterior, del {0}, había {1} km²: la superficie nevada {2}.', 'var': ('ha crecido {0} km²', 'ha disminuido {0} km²', 'es la misma'),
        'compara_mig': ' El {0} había {1} km²: la superficie nevada {2}.',
        'repe': ' No hay ninguna imagen despejada más reciente: es la misma que la semana pasada.',
        'est_repe': ' Ninguna de las dos imágenes es nueva: ya estaban en la crónica de la semana pasada.',
        'parcials': ' Sentinel-2 también pasó {0}, pero el paso solo cubría la parte este, menos de la mitad del área.', 'dia': 'el {0}',
        'passades': ' {2}, el satélite ha pasado {0}, pero con demasiadas nubes para hacer el recuento de todo el Pirineo (hay que ver al menos el {1} % del terreno).', 'pas': 'el {0} ({1} % visible)', 'i': ' y ', 'des': ('Desde entonces', 'Desde el {0}'),
        'passades_n': ' {4} ha habido {0} pasos más que cubrían todo el Pirineo, pero con demasiadas nubes para hacer el recuento: el mejor, el del {1}, dejaba ver el {2} % del terreno, y hay que ver al menos el {3} %.',
        'est_puja': 'La nieve gana terreno en el este del Pirineo: {0} km²', 'est_baixa': 'La nieve retrocede en el este del Pirineo: {0} km²', 'est_nou': 'Imagen nueva solo en el este del Pirineo',
        'est': 'El {0}, el satélite Sentinel-2 vio el este del Pirineo catalán: {1} había {2} km² nevados.', 'est_dif': ' El {0} había {1}.',
        'est_ara': 'La última imagen que ve todo el Pirineo catalán es la del {0}: {1} km² nevados, el {2} % del terreno por encima de 1.000 m.',
        'est_zones': 'Parte de terreno nevado en cada zona', 'est_zones_hab': ' y, entre paréntesis, cuánto es respecto a lo habitual para la fecha (100 % = lo habitual)', 'est_zones_dia': 'El {0}: {1}.',
        'est_cota': 'El {0}, la cota de nieve (donde más de la mitad del terreno está nevado) estaba hacia los {1}', 'est_cota_s_no': ', y en las solanas la nieve no cubría la mitad del terreno', 'est_cota_mes': ' El {0}, sin separar umbrías y solanas, estaba hacia los {1}.',
        'est_cims': 'Parte de terreno nevado a la altitud de cada cima con ficha y a su alrededor.', 'est_cims_est': ' En el este, el {0} ({1}): ', 'est_cims_dia': ' Son cifras de la imagen del {0}.', 'est_cims_resta': ' En el resto, el {0} ({1}): ',
        'est_cim': ('1 cima', '{0} cimas'), 'est_blancs': 'las más blancas, {0}', 'est_menys': 'la que menos, {0}', 'est_dalt': '{0} del todo nevadas (100 %)', 'est_zero': '{0} sin nieve a la vista (0 %)',
        'est_hab': ' Respecto a lo habitual para cada fecha (estimación BETA), en el este {0}; en el resto, {1}.', 'cims_v_est': ('tenía', 'tenían', 'todas'),
        'zona_mes': ' Donde más ha cambiado es en {0} ({1} km²).',
        'zona_mes2': ' Donde más ha cambiado es en {0} ({1} km²) y en {2} ({3} km²).',
        'zones': 'Por zonas, donde hay más terreno nevado es en {0} ({1} %); después vienen {2} ({3} %) y {4} ({5} %).', 'zones_poca': ' {0} casi no hay ({1} %).', 'zones_min': ' La que menos tiene es {0} ({1} %).',
        'zones_hab': ' Respecto a lo habitual en estas fechas, la zona que más tiene es {0} ({1} %) y la que menos, {2} ({3} %).',
        'zones_hab_tot': ' Respecto a lo habitual en estas fechas, todas las zonas están por debajo: del {0} % {1} al {2} % {3}.',
        'zones_poques': ' La cifra {0} sale de comparar solo {1} temporadas anteriores.', 'zones_poques_n': ' Las cifras {0} salen de comparar solo {1} temporadas anteriores.',
        'zones_hab_sobre': ' Respecto a lo habitual en estas fechas, todas las zonas están por encima: del {0} % {1} al {2} % {3}.',
        'hab_set': ' El {1} era el {0} %.',
        'fa_any': ' Hace un año, en la temporada {0}, por estas fechas había unos {1} km².', 'extrems': ' De las temporadas anteriores que se pueden comparar en esta fecha, la que tenía más nieve era la {0} (unos {1} km²) y la que menos, la {2} (unos {3} km²).',
        'cims': 'De las {0} cimas con ficha en la web, las más blancas son {1} ({2} %) y {3} ({4} %), y las que tienen menos nieve, {5} ({6} %) y {7} ({8} %): es la parte del terreno nevado a la altitud de cada cima y a su alrededor.',
        'cims_dalt': '{0} salen del todo nevadas (100 %)', 'cims_baix': 'las que tienen menos nieve son', 'cims_baix1': 'la otra es {0} ({1} %)', 'cims_dalt1': ' solo se ve en {0} ({1} %)',
        'cims_tots': 'Las {0} cimas con ficha en la web salen todas del todo nevadas (100 %): es la parte del terreno nevado a la altitud de cada cima y a su alrededor.', 'cims_zero': 'en {0} no se ve nieve (0 %)',
        'cims_hab': ' Comparadas con lo habitual en estas fechas (estimación BETA), {0}.', 'cims_n': {'menys': '{0} {1} menos nieve de lo habitual', 'normal': '{0} {1} una cantidad normal', 'mes': '{0} {1} más nieve de lo habitual'}, 'cims_v': ('tiene', 'tienen', 'todas'),
        'a': 'en',
        'pic': ' Entre medias, el {0}, había llegado a {1} km².', 'nevat': ' Después del {0} ha nevado, y ahora puede haber más nieve que la que se veía ese día.',
        'cota': 'La cota de nieve (donde más de la mitad del terreno está nevado) está hacia los {0} m en las umbrías', 'cota_s': ' y hacia los {0} m en las solanas', 'cota_s_no': ', y en las solanas la nieve aún no cubre la mitad del terreno', 'cota_s_nf': '; en las solanas no se puede dar ninguna fiable',
        'cota_dif': ' ({0} m respecto a la imagen anterior)', 'cota_dif_mig': ' ({0} m respecto a la imagen del {1})', 'punt': '.',
        'pos': 'Para la fecha del {0}, esta es la {1} temporada con más nieve de las {2} que se pueden comparar. ', 'pos_menys': 'Para la fecha del {0}, esta es la {1} temporada con menos nieve de las {2} que se pueden comparar. ', 'pos1': 'Para la fecha del {0}, esta es la temporada con más nieve de las {2} que se pueden comparar. ', 'posn': 'Para la fecha del {0}, esta es la temporada con menos nieve de las {2} que se pueden comparar. ',
        'hab': 'Comparada con la media de las {0} temporadas desde 2017 con imágenes despejadas en torno a esta fecha, la superficie nevada del {1} es el {2} % de lo habitual: {3}.', 'hab_tapat': ' Ese día solo se veía el {0} % del terreno; la nieve bajo las nubes es una estimación.',
        'modis': ' Con la perspectiva más larga de los inviernos desde 2000 (satélites MODIS y VIIRS, de menos detalle), es la {0} temporada con {2} nieve en esta fecha, de {1}.', 'modis_ex': ' Con la perspectiva más larga de los inviernos desde 2000 (satélites MODIS y VIIRS, de menos detalle), es la temporada con {2} nieve en esta fecha de las {1}.', 'mes_menys': ('más', 'menos'),
        'molt_mes': 'mucha más nieve que de costumbre', 'mes': 'más nieve que de costumbre', 'normal': 'una cantidad normal', 'menys': 'menos nieve que de costumbre', 'molt_menys': 'mucha menos nieve que de costumbre',
        'aviat': 'Aún es demasiado pronto para comparar con lo habitual: en otoño la nieve va y viene.',
        'aigua': 'El agua guardada en la nieve es del orden de {0} hm³ ({1}). Es una estimación BETA, hecha con Sentinel-2 y las estaciones de nieve, que sigue bien cómo sube y baja la nieve pero no el volumen exacto (comparada con los datos de la Confederación Hidrográfica del Ebro).',
        'aigua_vist': ' Esa semana el satélite solo vio el {0} % del terreno{1}: la nieve del resto es estimada.', 'aigua_poc': ', y muy poco {0}',
        'aigua_cap': 'Aún casi no hay agua guardada en la nieve (estimación del {0} con Sentinel-2 y las estaciones).',
        'fusio_ok': ' Con la nieve acumulada hasta ahora, el modelo de fusión (MODIS y ERA5-Land, desde 2000) calcula que la nieve se iría {0}.', 'fusio_hora': '{0} días antes de lo normal', 'fusio_tard': '{0} días más tarde de lo normal', 'fusio_normal': 'en fechas normales',
        'rang': ['1.ª', '2.ª', '3.ª', '4.ª', '5.ª', '6.ª', '7.ª', '8.ª', '9.ª', '10.ª'], 'rang_n': '{0}.ª',
        'ep_nevada': ' La nevada {0}, {1}, ha cubierto de blanco {2} km² y {3} (MODIS).', 'ep_fusio': ' La fusión rápida {0} se ha llevado {2} km² de nieve y {3} (MODIS).',
        'ep_atlantica': 'sobre todo en el oeste', 'ep_mediterrania': 'sobre todo en el este', 'ep_general': 'generalizada en todo el Pirineo', 'ep_local': 'local',
        'ep_1': 'es la mayor desde 2000', 'ep_n': 'es la {0} mayor desde 2000', 'ep_t1': 'es la mayor de la temporada', 'ep_tn': 'es la {0} mayor de la temporada',
    },
    'en': {
        'puja': 'Snow gains ground: {0} km²', 'baixa': 'Snow retreats: {0} km²', 'puja_fins': 'Snow gains ground up to {1}: {0} km²', 'baixa_fins': 'Snow retreats up to {1}: {0} km²',
        'estable': 'A steady week for snow in the Pyrenees', 'primera': 'First weekly report of the season', 'poca': 'Very little snow in the Pyrenees: {0} km²', 'sense': 'A week with no new satellite images',
        'ara': 'On {0}, the Sentinel-2 satellite saw {1} km² of snow in the Catalan Pyrenees, {2} % of the ground above 1,000 m.',
        'compara': ' In the previous clear image, from {0}, there were {1} km²: the snow-covered area {2}.', 'var': ('has grown by {0} km²', 'has shrunk by {0} km²', 'is the same'),
        'compara_mig': ' On {0} there were {1} km²: the snow-covered area {2}.',
        'repe': ' There is no newer clear image: it is the same one as last week.',
        'est_repe': ' Neither image is new: both were already in last week\'s report.',
        'parcials': ' Sentinel-2 also flew over on {0}, but the pass covered only the eastern part, less than half of the area.', 'dia': '{0}',
        'passades': ' {2}, the satellite has flown over on {0}, but with too much cloud for a full count of the whole range (at least {1} % of the ground must be visible).', 'pas': '{0} ({1} % visible)', 'i': ' and ', 'des': ('Since then', 'Since {0}'),
        'passades_n': ' {4} there have been {0} more passes over the whole range, but with too much cloud for a full count: the best, on {1}, showed {2} % of the ground, and at least {3} % is needed.',
        'est_puja': 'Snow gains ground in the eastern Pyrenees: {0} km²', 'est_baixa': 'Snow retreats in the eastern Pyrenees: {0} km²', 'est_nou': 'New image, but only of the eastern Pyrenees',
        'est': 'On {0}, the Sentinel-2 satellite saw the east of the Catalan Pyrenees: {1} there were {2} km² of snow.', 'est_dif': ' On {0} there were {1}.',
        'est_ara': 'The latest image of the whole Catalan Pyrenees is from {0}: {1} km² of snow, {2} % of the ground above 1,000 m.',
        'est_zones': 'Share of snow-covered ground in each zone', 'est_zones_hab': ' and, in brackets, how that compares with normal for the date (100 % = normal)', 'est_zones_dia': 'On {0}: {1}.',
        'est_cota': 'On {0}, the snow line (where more than half the ground is snow-covered) was at around {1}', 'est_cota_s_no': ', while on south-facing slopes snow covered less than half the ground', 'est_cota_mes': ' On {0}, with all slopes taken together, it was at around {1}.',
        'est_cims': "Share of snow-covered ground at the altitude of each peak with its own page and around it.", 'est_cims_est': ' In the east, on {0} ({1}): ', 'est_cims_dia': ' These figures are from the image of {0}.', 'est_cims_resta': ' Elsewhere, on {0} ({1}): ',
        'est_cim': ('1 peak', '{0} peaks'), 'est_blancs': 'the whitest, {0}', 'est_menys': 'the least snowy, {0}', 'est_dalt': '{0} fully snow-covered (100 %)', 'est_zero': '{0} with no snow in sight (0 %)',
        'est_hab': ' Compared with normal for each date (BETA estimate), in the east {0}; elsewhere, {1}.', 'cims_v_est': ('had', 'had', 'all'),
        'zona_mes': ' The biggest change was in {0} ({1} km²).',
        'zona_mes2': ' The biggest changes were in {0} ({1} km²) and {2} ({3} km²).',
        'zones': 'By zone, the most snow-covered ground is in {0} ({1} %), followed by {2} ({3} %) and {4} ({5} %).', 'zones_poca': ' {0} there is hardly any ({1} %).', 'zones_min': ' The zone with the least is {0} ({1} %).',
        'zones_hab': ' Compared with what is normal for the date, the zone with the most is {0} ({1} %) and the one with the least, {2} ({3} %).',
        'zones_hab_tot': ' Compared with what is normal for the date, every zone is below: from {0} % {1} to {2} % {3}.',
        'zones_poques': ' The figure {0} is based on only {1} previous seasons.', 'zones_poques_n': ' The figures {0} are based on only {1} previous seasons.',
        'zones_hab_sobre': ' Compared with what is normal for the date, every zone is above: from {0} % {1} to {2} % {3}.',
        'hab_set': ' On {1} it was {0} %.',
        'fa_any': ' A year ago, in the {0} season, there were about {1} km² at this time of year.', 'extrems': ' Of the earlier seasons that can be compared on this date, the snowiest was {0} (about {1} km²) and the least snowy, {2} (about {3} km²).',
        'cims': 'Of the {0} peaks with their own page on the site, the whitest are {1} ({2} %) and {3} ({4} %), and those with the least snow, {5} ({6} %) and {7} ({8} %): this is the share of snow-covered ground at each peak\'s altitude and around it.',
        'cims_dalt': '{0} are fully snow-covered (100 %)', 'cims_baix': 'those with the least snow are', 'cims_baix1': 'the other is {0} ({1} %)', 'cims_dalt1': ' only {0} shows any ({1} %)',
        'cims_tots': 'All {0} peaks with their own page on the site are fully snow-covered (100 %): this is the share of snow-covered ground at each peak\'s altitude and around it.', 'cims_zero': '{0} show no snow (0 %)',
        'cims_hab': ' Compared with what is normal for the date (BETA estimate), {0}.', 'cims_n': {'menys': '{0} {1} less snow than usual', 'normal': '{0} {1} about the usual amount', 'mes': '{0} {1} more than usual'}, 'cims_v': ('has', 'have', 'all'),
        'a': 'in',
        'pic': ' In between, on {0}, it had reached {1} km².', 'nevat': ' It has snowed since {0}, so there may be more snow now than there was that day.',
        'cota': 'The snow line (where more than half the ground is snow-covered) is at around {0} m on north-facing slopes', 'cota_s': ' and around {0} m on south-facing slopes', 'cota_s_no': ', while on south-facing slopes snow still covers less than half the ground', 'cota_s_nf': '; no reliable snow line can be given for south-facing slopes',
        'cota_dif': ' ({0} m compared with the previous image)', 'cota_dif_mig': ' ({0} m compared with the image from {1})', 'punt': '.',
        'pos': 'For {0}, this is the {1} snowiest of the {2} seasons that can be compared. ', 'pos_menys': 'For {0}, this is the {1} least snowy of the {2} seasons that can be compared. ', 'pos1': 'For {0}, this is the snowiest of the {2} seasons that can be compared. ', 'posn': 'For {0}, this is the least snowy of the {2} seasons that can be compared. ',
        'hab': 'Compared with the average of the {0} seasons since 2017 with clear images around this date, the snow-covered area on {1} is {2} % of normal: {3}.', 'hab_tapat': ' Only {0} % of the ground was visible that day; the snow under the clouds is an estimate.',
        'modis': ' Over the longer view of the winters since 2000 (MODIS and VIIRS satellites, less detailed), it is the {0} {2} season on this date, out of {1}.', 'modis_ex': ' Over the longer view of the winters since 2000 (MODIS and VIIRS satellites, less detailed), it is the {2} of the {1} seasons on this date.', 'mes_menys': ('snowiest', 'least snowy'),
        'molt_mes': 'much more snow than usual', 'mes': 'more snow than usual', 'normal': 'about the usual amount', 'menys': 'less snow than usual', 'molt_menys': 'much less snow than usual',
        'aviat': 'It is still too early to compare with normal: in autumn snow comes and goes.',
        'aigua': 'The water stored in the snow is of the order of {0} hm³ ({1}). This is a BETA estimate, made with Sentinel-2 and the snow stations, which tracks the rise and fall of the snow well but not its exact volume (compared with data from the Ebro Hydrographic Confederation).',
        'aigua_vist': ' That week the satellite saw only {0} % of the ground{1}: the snow on the rest is estimated.', 'aigua_poc': ', and very little {0}',
        'aigua_cap': 'There is still hardly any water stored in the snow (estimate of {0} with Sentinel-2 and the stations).',
        'fusio_ok': ' With the snow accumulated so far, the melt model (MODIS and ERA5-Land, since 2000) puts the melt-out {0}.', 'fusio_hora': '{0} days earlier than normal', 'fusio_tard': '{0} days later than normal', 'fusio_normal': 'at the usual time',
        'rang': ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th'], 'rang_n': '{0}th',
        'ep_nevada': ' The snowfall {0}, {1}, whitened {2} km² and {3} (MODIS).', 'ep_fusio': ' The rapid melt {0} took away {2} km² of snow and {3} (MODIS).',
        'ep_atlantica': 'mostly in the west', 'ep_mediterrania': 'mostly in the east', 'ep_general': 'widespread across the Pyrenees', 'ep_local': 'local',
        'ep_1': 'is the largest since 2000', 'ep_n': 'is the {0} largest since 2000', 'ep_t1': 'is the largest of the season', 'ep_tn': 'is the {0} largest of the season',
    },
}


def f(t, *a):
    for i, v in enumerate(a):
        t = t.replace('{%d}' % i, str(v))
    return t


def rang(n, l):
    if n <= 10:
        return T[l]['rang'][n - 1]
    if l == 'en':
        return '%d%s' % (n, 'th' if 10 < n % 100 < 14 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th'))
    return f(T[l]['rang_n'], n)


def hab_txt(pct, e, l):
    """% de l'habitual d'una zona per a una frase: si hi ha neu però no arriba a l'1 %, «menys de l'1» i no «0»."""
    if pct == 0 and (e.get('km2') or e.get('pct')):
        return {'ca': "menys de l'1", 'es': 'menos del 1', 'en': 'less than 1'}[l]
    return str(pct)


def cims_de(D, imatge, previ):
    """Neu als cims amb fitxa (dades/llocs.json: la mateixa xifra i el mateix judici de l'habitual que cada pàgina cims/*.html).
    llocs.json només té l'última imatge: si la crònica és d'una imatge anterior es fa servir el que ja hi havia escrit."""
    if D.llocs and D.llocs.get('data') == imatge:
        return {k: {'pct': c['pct'], 'alt': c['alt'], 'judici': (c.get('habitual') or {}).get('judici')}
                for k, c in D.llocs['cims'].items() if c.get('pct') is not None and k in CIM_NOM}
    if previ and previ.get('xifres', {}).get('imatge') == imatge:
        return previ['xifres'].get('cims')
    return None


def est_de(D, im, dilluns, previ, passada=None):
    """Les zones de l'est (actual.est) si la seva imatge és més nova que la de tot el Pirineu i ja hi era el dilluns de la crònica; None si no.
    Es desa sencer a la crònica: quan arriba una imatge de tot el Pirineu, actual.est desapareix, i la crònica de la setmana passada es
    torna a escriure encara uns dies. Llavors es fa servir el que ja hi havia escrit.
    El canvi és respecte a la imatge de tot el Pirineu, tret que la crònica de la setmana passada (passada) ja en portés una de més nova
    de les mateixes zones: llavors és respecte a aquella («ref»), o el titular podria dir que la neu guanya terreny quan ha reculat."""
    e = D.est
    if not e or not e.get('zones') or not im['data'] < e['data'] <= dilluns.isoformat():
        x = (previ or {}).get('xifres') or {}
        return x.get('est') if x.get('imatge') == im['data'] and (x.get('est') or {}).get('data', '9') <= dilluns.isoformat() else None
    out = {'data': e['data'], 'zones': {}}
    suma = lambda zs, k: sum(zs[z][k] for z in e['zones']) / 100
    out['km2'] = js_round(suma(e['zones'], 'neu_est_ha'))
    x0 = (passada or {}).get('xifres') or {}
    e0 = (x0.get('est') if x0.get('imatge') == im['data'] else None) or {}
    abans, comparable = im['zones'], True
    if e0.get('data') == e['data']:
        out.update({k: e0[k] for k in ('ref', 'km2_ant', 'dif_km2', 'segur') if k in e0})      # la mateixa imatge: la mateixa comparació
        comparable = 'ref' not in e0
    elif e0:
        comparable = all((e0['zones'].get(z) or {}).get('neu_est_ha') is not None for z in e['zones'])
        if comparable:
            abans, out['ref'] = e0['zones'], e0['data']
    if comparable and all((abans.get(z) or {}).get('neu_est_ha') is not None and (abans[z].get('pct_sense_dades') or 0) <= MAX_TAPAT for z in e['zones']):
        a, b = suma(abans, 'neu_est_ha'), suma(e['zones'], 'neu_est_ha')
        out['km2_ant'], out['dif_km2'] = js_round(a), js_round(b) - js_round(a)
        # Guanya o perd neu de debò: la regla de la portada (index.html, «dubte»), amb el llindar d'aquesta crònica
        dubte = max(CANVI, a * .1, a - suma(abans, 'neu_obs_ha') + b - suma(e['zones'], 'neu_obs_ha')) if all(abans[z].get('neu_obs_ha') is not None for z in e['zones']) else max(CANVI, a * .1)
        out['segur'] = abs(b - a) >= dubte
    for z, v in e['zones'].items():
        q = {k: v.get(k) for k in ('neu_est_ha', 'neu_obs_ha', 'pct_nevat', 'pct_sense_dades', 'cota', 'cota_text', 'r2', 'orient')}
        if v.get('perfil'):
            q['perfil'] = {k: v['perfil'].get(k) for k in ('total', 'N', 'E', 'S', 'O')}      # les franges, a perfils.json
        h = D.habitual_est(e, z)
        area = v['neu_est_ha'] / v['pct_nevat'] if v.get('pct_nevat') else None
        if h and h['dia'] == e['data'] and not h['poca'] and area and 100 * h['mitjana'] / area >= MIN_NORMAL:
            q['hab'], q['judici'] = h['pct'], judici(h['pct'], h.get('terc'))
            if len(h['altres']) < 5:
                q['n'] = len(h['altres'])
        out['zones'][z] = q
    le = (D.llocs or {}).get('est') or {}
    if le.get('data') == e['data'] and le.get('cims'):
        out['cims'] = {k: {'pct': c['pct'], 'alt': D.llocs['cims'][k]['alt'], 'judici': (c.get('habitual') or {}).get('judici')}
                       for k, c in le['cims'].items() if c.get('pct') is not None and k in CIM_NOM}
    elif ((previ or {}).get('xifres', {}).get('est') or {}).get('data') == e['data'] and previ['xifres']['est'].get('cims'):
        out['cims'] = previ['xifres']['est']['cims']
    return out


def km_neu(v, l):
    return '< 1' if 0 < v < 1 else nf(js_round(v), l)


def zones_est(L, l, est, zs, im):
    """Zona per zona, cada una amb el dia de la seva imatge: no se'n fa cap rànquing, perquè no són del mateix dia."""
    vista = {z: {'pct': v['pct_nevat'], 'km2': v['neu_est_ha'] / 100, 'hab': v.get('hab'), 'n': v.get('n')} for z, v in est['zones'].items()}
    resta = {z: v for z, v in zs.items() if z not in vista}
    hi_ha = any(v.get('hab') is not None for v in list(vista.values()) + list(resta.values()))
    un = lambda z, v: '%s, %s %%' % (zona(z, l), pct_txt(v['pct'], l)) + (' (%s %%)' % hab_txt(v['hab'], v, l) if v.get('hab') is not None else '')
    dia = lambda d, q: ' ' + f(L['est_zones_dia'], data_txt(d, l), '; '.join(un(z, q[z]) for z in sorted(q, key=lambda z: -q[z]['pct'])))
    t = L['est_zones'] + (L['est_zones_hab'] if hi_ha else '') + '.' + dia(est['data'], vista) + (dia(im, resta) if resta else '')
    return t + zones_poques(L, l, {z: v for z, v in list(vista.items()) + list(resta.items()) if v.get('hab') is not None})


def zones_poques(L, l, zs):
    """Les zones que es comparen amb poques temporades (n), en una frase per a cada nombre de temporades."""
    per_n, t = {}, ''
    for z, v in zs.items():
        if v.get('n'):
            per_n.setdefault(v['n'], []).append(z)
    for n, v in per_n.items():
        de = [prep('de', zona(z, l), l) if l == 'ca' else ('de ' + zona(z, l)).replace('de el ', 'del ') if l == 'es' else ('' if k else 'for ') + zona(z, l) for k, z in enumerate(v)]
        t += f(L['zones_poques_n' if len(v) > 1 else 'zones_poques'], enumera(de, l), n)
    return t


def cotes_est(l, est):
    """«1.950 m a Perafita-Puigpedrós i 2.050 m al Cadí-Moixeró»: les zones de l'est amb una cota fiable (la regla de tot el web)."""
    v = {}
    for z, q in est['zones'].items():
        if q.get('cota') and (q.get('pct_nevat') or 0) >= 2 and (q.get('r2') is None or q['r2'] >= .7):
            v.setdefault(cota50(q['cota']), []).append(on_zona(z, l))
    return enumera(['%s m %s' % (nf(c, l), enumera(v[c], l)) for c in sorted(v)], l) if v else ''


def frase_cims_est(L, l, est, cims, im, amb_hab):
    """Els cims de l'est amb la imatge nova, i els altres amb la de tot el Pirineu: cada grup, amb el seu dia."""
    nom = lambda c, k: '%s (%d %%)' % (CIM_NOM[k][IDI.index(l)], c[k]['pct'])
    t, judicis = L['est_cims'], []
    for clau, dia, c in (('est_cims_est', est['data'], est['cims']), ('est_cims_resta', im, {k: v for k, v in cims.items() if k not in est['cims']})):
        if not c:
            continue
        ck = sorted(c, key=lambda k: (-c[k]['pct'], -c[k]['alt']))
        tots, cap_neu = sum(c[k]['pct'] >= 100 for k in ck), sum(c[k]['pct'] <= 0 for k in ck)
        parts = [f(L['est_dalt'], tots) if tots >= 3 else f(L['est_blancs'], enumera([nom(c, k) for k in ck[:2]], l)) if len(ck) > 2 else enumera([nom(c, k) for k in ck], l)]
        if len(ck) > 2 and tots < len(ck):
            parts.append(f(L['est_zero'], cap_neu) if cap_neu >= 3 else f(L['est_menys'], nom(c, ck[-1])))
        t += f(L[clau], data_txt(dia, l), f(L['est_cim'][len(ck) > 1], len(ck))) + '; '.join(parts) + '.'
        n3 = [(k, sum(JUDICI_3.get(v.get('judici')) == k for v in c.values())) for k in ('menys', 'normal', 'mes')]
        w = L['cims_v_est']
        judicis.append(enumera([f(L['cims_n'][k], w[2] if n == len(ck) else n, w[n > 1]) for k, n in n3 if n], l) if any(n for _, n in n3) else '')
    return t + (f(L['est_hab'], *judicis) if amb_hab and len(judicis) == 2 and all(judicis) else '')


def ultim_vist(t, zona=TOT):
    """Índex de l'últim dia que MODIS o VIIRS van veure almenys mitja zona. A la temporada en curs, els dies tapats que vénen
    després només en repeteixen el valor (scripts/clima_neu.py, omple): no són cap dada d'aquells dies. L'últim dia bo de cada
    zona és el que porten les dades (modis.ultim_clar), si hi és; si no, l'últim amb la meitat de tota l'àrea a la vista."""
    m = t['modis']
    n = len(m['zones'][zona]['total']) - 1
    if t.get('complet') or not m.get('clar'):
        return n
    d = (m.get('ultim_clar') or {}).get(zona)
    if d:
        return min(n, (dt.date.fromisoformat(d) - dt.date.fromisoformat(t['inici'])).days)
    return max([i for i, c in enumerate(m['clar'][:n + 1]) if c is not None and c >= 50], default=-1)


def modis_encaixa(m, h, imatge):
    """El rànquing MODIS només acompanya el de Sentinel-2 si parla de la mateixa neu: no pot ser d'abans de la imatge (MODIS va
    uns dies tard, o ha estat tapat, i hi podria faltar l'última nevada) ni posar la temporada a l'altra meitat de la classificació."""
    if m['dia'] < imatge:
        return False
    if 'lloc' not in h or m['n'] < 2:
        return True
    return ((h['lloc'] - 1) / (h['de'] - 1) - .5) * ((m['rang'] - 1) / (m['n'] - 1) - .5) >= 0


def cronica(D, dilluns, darrera, previ=None, amb_episodi=False, passada=None):
    """Crònica del dilluns donat (data). darrera = és la més recent (hi afegeix l'estimació de fusió).
    previ = la crònica que ja hi havia escrita per a aquest dilluns (per conservar la neu dels cims).
    passada = la crònica del dilluns d'abans (perquè el canvi de l'est es compari amb el que ja deia).
    amb_episodi = hi afegeix la frase de la gran nevada o fusió de la setmana (dades/episodis.json), si n'hi ha:
    només a les cròniques noves (les passades no es reescriuen)."""
    im = D.imatge(dilluns.isoformat())
    if not im or temporada(dt.date.fromisoformat(im['data'])) != temporada(dilluns):
        return None
    ant = D.imatge((dt.date.fromisoformat(im['data']) - dt.timedelta(days=DIES_MIN)).isoformat())
    if ant and temporada(dt.date.fromisoformat(ant['data'])) != temporada(dilluns):
        ant = None
    # La crònica de la setmana passada ja feia servir les imatges fins al seu dilluns (inclòs): una imatge d'aquell dilluns
    # o d'abans no és nova (abans hi havia «> 7» i una imatge feta en dilluns sortia dues setmanes seguides com a nova)
    repe = (dilluns - dt.date.fromisoformat(im['data'])).days >= 7
    z1 = im['zones'][TOT]
    km = z1['neu_est_ha'] / 100
    x = {'imatge': im['data'], 'km2': js_round(km), 'pct': z1['pct_nevat'],
         'cota_n': z1['orient'].get('N', {}).get('cota'), 'cota_s': z1['orient'].get('S', {}).get('cota')}
    # Per què no hi ha cota a la solana: només es diu que la neu no cobreix la meitat del terreny si és el motiu de debò
    sense_s = 'cota_s_no' if re.match(r'el % nevat|>', z1['orient'].get('S', {}).get('cota_text') or '') else 'cota_s_nf'
    mig = [d for d in D.s2 if ant and ant['data'] < d['data'] < im['data']]
    if ant:
        z0 = ant['zones'][TOT]
        x['anterior'] = ant['data']
        x['km2_ant'] = km2_sencers(z0['neu_est_ha'])
        x['dif_km2'] = x['km2'] - x['km2_ant']      # entre les xifres tal com s'escriuen: qui les resti ha de trobar el mateix
        # Cada zona només es compara entre dies en què se'n veia almenys la meitat (la mateixa regla que la portada, MAX_TAPAT)
        vista = lambda d, z: (d['zones'][z].get('pct_sense_dades') or 0) <= MAX_TAPAT
        difs = [(im['zones'][z]['neu_est_ha'] / 100 - ant['zones'][z]['neu_est_ha'] / 100, z) for z in im['zones'] if z != TOT and z in ant['zones'] and vista(im, z) and vista(ant, z)]
        if difs:
            dz = max(difs, key=lambda d: abs(d[0]))
            x['zona_mes'], x['zona_dif'] = dz[1], round(dz[0])
            x['zones_dif'] = [[z, round(d)] for d, z in sorted(difs, key=lambda d: -abs(d[0])) if abs(d) >= CANVI][:2]
        if mig:
            pic = max(mig, key=lambda d: d['zones'][TOT]['neu_est_ha'])
            kp = pic['zones'][TOT]['neu_est_ha'] / 100
            if kp >= max(km, x['km2_ant']) + CANVI:
                x['pic'], x['km2_pic'] = pic['data'], js_round(kp)
        cn0 = z0['orient'].get('N', {}).get('cota')
        if cn0 and x['cota_n']:
            x['cota_n_dif'] = x['cota_n'] - cn0
    h = D.habitual(dilluns)
    m = D.modis(dt.date.fromisoformat(h['dia']) if h else dilluns)      # «en aquesta data» és la del paràgraf, no la del dilluns
    if m:
        x['modis'] = m
    if h:
        x['habitual'] = h
        if len(h['altres']) >= 5:      # posició entre les temporades que es poden comparar (1a = més neu), com la portada
            h['lloc'], h['de'] = 1 + sum(1 for v in h['altres_km2'] if v > h['km2']), len(h['altres']) + 1
        altres_km2 = dict(zip(h['altres'], h['altres_km2']))      # sense arrodonir, per no arrodonir dues vegades
        del h['altres_km2'], h['poca']
    h_ant = D.habitual(dilluns - dt.timedelta(days=7))
    if h and h_ant and h_ant['dia'] < h['dia']:
        x['habitual_ant'] = {'dia': h_ant['dia'], 'pct': h_ant['pct']}
    # Zones: % nevat de cada zona (com la fitxa de zona de la portada) i el seu % de l'habitual (index.html, habitualZona)
    zs = {}
    for z, v in im['zones'].items():
        if z == TOT or z not in ZONA_CURT or v.get('pct_nevat') is None or v.get('neu_est_ha') is None:
            continue
        if (v.get('pct_sense_dades') or 0) > MAX_TAPAT:      # massa tapada: no entra al rànquing (com a la portada)
            continue
        e = {'pct': v['pct_nevat'], 'km2': km2_sencers(v['neu_est_ha'])}
        hz = D.habitual(dt.date.fromisoformat(im['data']), z)      # el dia de la imatge: el % va al costat de la seva xifra
        area_z = v['neu_est_ha'] / v['pct_nevat'] if v['pct_nevat'] else None     # km² de la zona
        if hz and not hz['poca'] and area_z and 100 * hz['mitjana'] / area_z >= MIN_NORMAL and hz['dia'] == im['data']:
            e['hab'], e['judici'] = hz['pct'], judici(hz['pct'], hz.get('terc'))
            if len(hz['altres']) < 5:
                e['n'] = len(hz['altres'])      # poques temporades: la crònica ho diu
        zs[z] = e
    if zs:
        x['zones'] = zs
    cims = cims_de(D, im['data'], previ)
    if cims:
        x['cims'] = cims
    est = est_de(D, im, dilluns, previ, passada)
    if est:
        x['est'] = est
    # Ha nevat després de la imatge (mesurat a les estacions): la superfície que se'n dona es pot haver quedat curta
    nevat = any(b > im['data'] and a_ < dilluns.isoformat() for a_, b in gruix_estacions.nevades(temporada(dilluns)))
    if nevat:      # si les estacions altes ja en mesuren menys que aquell dia, la nevada s'ha fos i no es pot dir que n'hi pugui haver més
        gi = gruix_estacions.compara(dt.date.fromisoformat(im['data']), dilluns - dt.timedelta(days=1))
        nevat = not (gi and gi['cm'] < gi['cm0'])
    est_nova = bool(est) and (dilluns - dt.date.fromisoformat(est['data'])).days < 7      # és d'aquesta setmana
    neu = max(km, est['km2'] if est else 0)      # amb molt poca neu no es parla de zones, cota ni cims
    a = D.aigua(dilluns)
    if a:
        x['aigua'] = a
    s = D.swe(dilluns)
    if s:
        x['swe'] = s
    area = km * 100 / z1['pct_nevat'] if z1.get('pct_nevat') else None
    # Gruix mesurat a les estacions altes: de diumenge a diumenge (dades/gruix/dies/, ja refet pel mateix workflow)
    diumenge, amb_on = dilluns - dt.timedelta(days=1), dilluns.isoformat() >= PRIMERA_ON
    g = gruix_estacions.compara(diumenge - dt.timedelta(days=7), diumenge, amb_on) if dilluns.isoformat() >= PRIMERA_GRUIX else None
    if g:
        x['gruix'] = g
    # L'estimació acompanya les mesures: sense mesures, o si no hi ha neu enlloc, no surt
    gc = gruix_estacions.compara_cims(diumenge) if g and amb_on and max(g['cm'], g['cm0']) >= 3 else None
    if gc:
        x['gruix_cims'] = gc
    ep = episodi_setmana(D.episodis, dilluns) if amb_episodi else None
    if ep:
        x['episodi'] = {k: ep.get(k) for k in ('id', 'tipus', 'inici', 'fi', 'km2', 'classe', 'rang', 'rang_temporada')}
    if darrera and D.fusio:
        e = D.fusio.get('estimacio', {}).get(TOT)
        if e and e.get('valida'):
            x['fusio'] = e['desplacament']

    out = {'data': dilluns.isoformat(), 'xifres': x, 'titol': {}, 'paragrafs': {}, 'serie': D.serie_temporada(dilluns)}
    for l in IDI:
        L = T[l]
        if repe and est_nova:
            tit = f(L['est_puja' if est['dif_km2'] > 0 else 'est_baixa'], nf_sig(est['dif_km2'], l)) if est.get('segur') else L['est_nou']
        elif repe and g and g.get('est'):      # el satèl·lit no ha vist res de nou: el titular és el que han mesurat les estacions
            tit = gruix_estacions.titol(g, l)
            out['titol_de'] = 'gruix'        # l'avís del mòbil i el tuit citen aquest paràgraf
        elif repe:
            tit = L['sense']
        elif not ant:
            tit = L['primera']
        elif abs(x['dif_km2']) >= CANVI:
            vella = (dilluns - dt.date.fromisoformat(im['data'])).days >= DIES_VELLA
            tit = f(L[('puja' if x['dif_km2'] > 0 else 'baixa') + ('_fins' if vella else '')], nf_sig(x['dif_km2'], l), fins_dia(im['data'], l))
        elif km < 100:      # amb tan poca neu, menys de 100 km² de canvi pot ser gairebé tota: no és «estable»
            tit = f(L['poca'], nf(km, l))
        else:
            tit = L['estable']
        p, tipus = [], []      # tipus de cada paragraf (el butlletí en PDF posa 'zones' i 'cims' al full 2)
        t1 = f(L['est_ara' if est and repe else 'ara'], data_txt(im['data'], l), nf(km, l), el_pc(pct_txt(z1['pct_nevat'], l), l))
        t_est = ''
        if est:
            t_est = f(L['est'], data_txt(est['data'], l), enumera([on_zona(z, l) for z in est['zones']], l), km_neu(sum(v['neu_est_ha'] for v in est['zones'].values()) / 100, l))
            if 'km2_ant' in est:
                t_est += f(L['est_dif'], data_txt(est.get('ref') or im['data'], l), km_neu(est['km2_ant'] if est.get('ref') else sum(im['zones'][z]['neu_est_ha'] for z in est['zones']) / 100, l))
        if repe:
            t1 += (L['repe'] if not est else '' if est_nova else L['est_repe'])
            pas = [(d, v) for d, v in sorted(D.passades.items()) if im['data'] < d <= dilluns.isoformat() and v < VISIBLE_MIN]
            mig = [d for d, v in pas if d in D.parcials and not (est and d <= est['data'])]
            pas = [(d, v) for d, v in pas if d not in D.parcials]
            # «Des de llavors» només si la frase d'abans acaba de dir el dia de la imatge
            des = L['des'][0] if est_nova else f(L['des'][1], data_txt(im['data'], l))
            if len(pas) > 2:
                millor = max(pas, key=lambda e: e[1])
                t1 += f(L['passades_n'], len(pas), data_txt(millor[0], l), el_pc(str(millor[1]), l), VISIBLE_MIN, des)
            elif pas:
                llista = [f(L['pas'], data_txt(d, l), v) for d, v in pas]
                t1 += f(L['passades'], (', '.join(llista[:-1]) + L['i'] + llista[-1]) if len(llista) > 1 else llista[0], VISIBLE_MIN, des)
            if mig:
                llista = [f(L['dia'], data_txt(d, l)) for d in mig]
                llista = (', '.join(llista[:-1]) + L['i'] + llista[-1]) if len(llista) > 1 else llista[0]
                t1 += f(L['parcials'], llista)
        elif ant:
            t1 += f(L['compara_mig' if mig else 'compara'], data_txt(ant['data'], l), nf(x['km2_ant'], l),
                    f(L['var'][0 if x['dif_km2'] > 0 else 1 if x['dif_km2'] < 0 else 2], nf(abs(x['dif_km2']), l)))
            if x.get('pic'):
                t1 += f(L['pic'], data_txt(x['pic'], l), nf(x['km2_pic'], l))
            zd = x.get('zones_dif') or []
            if len(zd) == 1:
                t1 += f(L['zona_mes'], a_zona(zd[0][0], l), nf_sig(zd[0][1], l))
            elif len(zd) == 2:
                t1 += f(L['zona_mes2'], a_zona(zd[0][0], l), nf_sig(zd[0][1], l), a_zona(zd[1][0], l), nf_sig(zd[1][1], l))
        if nevat:
            t1 += f(L['nevat'], data_txt(im['data'], l))
        if est:
            t1 = t_est + ' ' + t1 if repe else t1 + ' ' + t_est
        if ep:
            t1 += frase_episodi(ep, l)
        p.append(t1)
        tipus.append('setmana')
        # 2. Per zones: on hi ha més neu i on menys (% del terreny de cada zona); i respecte a l'habitual de cada zona
        if est and neu >= 100:
            p.append(zones_est(L, l, est, zs, im['data']))
            tipus.append('zones')
        elif len(zs) >= 4 and km >= 100:
            rz = sorted(zs, key=lambda z: -zs[z]['pct'])
            pc = lambda z: pct_txt(zs[z]['pct'], l)
            tz = f(L['zones'], a_zona(rz[0], l), pc(rz[0]), zona(rz[1], l), pc(rz[1]), zona(rz[2], l), pc(rz[2]))
            tz += f(L['zones_poca'], cap(prep(L['a'], zona(rz[-1], l), l)), pc(rz[-1])) if zs[rz[-1]]['pct'] < 5 else f(L['zones_min'], zona(rz[-1], l), pc(rz[-1]))
            hz = sorted([z for z in zs if 'hab' in zs[z]], key=lambda z: -zs[z]['hab'])
            if len(hz) >= 4 and h and area and 100 * h['mitjana'] / area >= MIN_NORMAL:
                alt, baix = hz[0], hz[-1]
                hb = lambda z: hab_txt(zs[z]['hab'], zs[z], l)
                ja, jb = JUDICI_3[zs[alt]['judici']], JUDICI_3[zs[baix]['judici']]
                if ja == 'menys' or jb == 'mes':
                    pa, pb = de_a_pct(hb(alt), hb(baix)) if l == 'ca' else (hb(alt), hb(baix))
                    tz += f(L['zones_hab_tot' if ja == 'menys' else 'zones_hab_sobre'], pa, prep(L['a'], zona(alt, l), l), pb, prep(L['a'], zona(baix, l), l)).replace('al menos del', 'a menos del')
                else:
                    tz += f(L['zones_hab'], zona(alt, l), hb(alt), zona(baix, l), hb(baix))
                tz += zones_poques(L, l, {z: zs[z] for z in (alt, baix)})
            p.append(tz)
            tipus.append('zones')
        c_est = cotes_est(l, est) if est and neu >= 100 else ''
        if c_est:
            if x['cota_n'] and km >= 100:
                on_n = {'ca': 'a les obagues', 'es': 'en las umbrías', 'en': 'on north-facing slopes'}[l]
                t2 = f(L['est_cota'], data_txt(im['data'], l), nf(cota50(x['cota_n']), l) + ' m ' + on_n)
                t2 += (f(L['cota_s'], nf(cota50(x['cota_s']), l)) if x['cota_s'] else L['est_cota_s_no' if sense_s == 'cota_s_no' else sense_s]) + L['punt']
                p.append(t2 + f(L['est_cota_mes'], data_txt(est['data'], l), c_est))
            else:
                p.append(f(L['est_cota'], data_txt(est['data'], l), c_est) + L['punt'])
            tipus.append('cota')
        elif x['cota_n'] and km >= 100:
            t2 = f(L['cota'], nf(cota50(x['cota_n']), l))
            if x.get('cota_n_dif') and abs(x['cota_n_dif']) >= 100 and x['km2_ant'] >= 100 and not repe:
                t2 += f(L['cota_dif_mig' if mig else 'cota_dif'], nf_sig(cota50(x['cota_n']) - cota50(x['cota_n'] - x['cota_n_dif']), l), data_txt(ant['data'], l))
            t2 += f(L['cota_s'], nf(cota50(x['cota_s']), l)) if x['cota_s'] else L[sense_s]
            p.append(t2 + L['punt'])
            tipus.append('cota')
        if g:
            p.append((gruix_estacions.frase_mesurat(g, l, data_txt, dates_ep) if amb_on else gruix_estacions.frase(g, l, data_txt)))
            tipus.append('gruix')
        if gc:
            p.append(gruix_estacions.frase_cims(gc, l, a_cim, on_zona, list(ZONA_CURT)))
            tipus.append('gruix_cims')
        # 3. Respecte a l'habitual: Sentinel-2 (la xifra de la portada); MODIS només per situar-ho entre els 25 hiverns
        if h and area and 100 * h['mitjana'] / area >= MIN_NORMAL:
            t3 = ''
            if h.get('lloc'):      # a la meitat de baix es compta des de baix: «la 2a amb menys neu», i no «la 7a amb més neu de les 8»
                baix = h['lloc'] - 1 > h['de'] - h['lloc']
                t3 = f(L['pos1' if h['lloc'] == 1 else 'posn' if h['lloc'] == h['de'] else 'pos_menys' if baix else 'pos'],
                       data_txt(h['dia'], l), rang(h['de'] + 1 - h['lloc'] if baix else h['lloc'], l), h['de'])
            t3 += f(L['hab'], len(h['altres']), data_txt(h['dia'], l), el_pc(str(h['pct']), l), L[judici(h['pct'], h.get('terc'))])
            # El % surt de l'última imatge amb mig terreny visible: si és més nova que la del text, es diu quant se'n veia
            if h['dia'] > im['data'] and D.passades.get(h['dia'], 100) < VISIBLE_MIN:
                t3 += f(L['hab_tapat'], el_pc(str(D.passades[h['dia']]), l))
            if x.get('habitual_ant'):
                t3 += f(L['hab_set'], el_pc(str(x['habitual_ant']['pct']), l) if l == 'ca' else x['habitual_ant']['pct'], data_txt(x['habitual_ant']['dia'], l))
            al = altres_km2
            extrem = False
            a_prev = temporada_s2(h['dia']) - 1
            if a_prev in al:
                t3 += f(L['fa_any'], nom_temporada(a_prev), nf(desenes(al[a_prev]), l))
            if len(al) >= 5:
                amax, amin = max(al, key=al.get), min(al, key=al.get)
                t3 += f(L['extrems'], nom_temporada(amax), nf(desenes(al[amax]), l), nom_temporada(amin), nf(desenes(al[amin]), l))
                if h['km2'] < al[amin] or h['km2'] > al[amax]:
                    extrem = True      # ja ho diu la posició, a la primera frase del paràgraf
            # Si Sentinel-2 ja la situa per sota o per sobre de totes les temporades, no s'hi afegeix el rànquing MODIS, que pot dir
            # el contrari (menys detall; el mateix criteri que xarxes/records.py: si es contradiuen, mana Sentinel-2)
            if m and m['normal'] >= MIN_NORMAL and not extrem and modis_encaixa(m, h, h['dia']):
                baix = m['rang'] - 1 > m['n'] - m['rang']
                lloc = m['n'] + 1 - m['rang'] if baix else m['rang']
                t3 += f(L['modis_ex' if lloc == 1 else 'modis'], rang(lloc, l), m['n'], L['mes_menys'][baix])
            p.append(t3)
            tipus.append('habitual')
        elif h or m:
            p.append(L['aviat'])
            tipus.append('habitual')
        # 5. Cims amb fitxa: els més blancs i els que menys, i quants estan per sota / per sobre de l'habitual (BETA)
        if est and est.get('cims') and x.get('cims') and neu >= 100:
            p.append(frase_cims_est(L, l, est, x['cims'], im['data'], bool(h and area and 100 * h['mitjana'] / area >= MIN_NORMAL)))
            tipus.append('cims')
        elif x.get('cims') and len(x['cims']) >= 6 and km >= 100:
            ck = sorted(x['cims'], key=lambda k: (-x['cims'][k]['pct'], -x['cims'][k]['alt']))
            nc = lambda k: CIM_NOM[k][IDI.index(l)]
            tc = frase_cims(L, l, ck, nc, x['cims'])
            if h and area and 100 * h['mitjana'] / area >= MIN_NORMAL:
                n3 = {'menys': 0, 'normal': 0, 'mes': 0}
                for k in ck:
                    j = x['cims'][k].get('judici')
                    if j in JUDICI_3:
                        n3[JUDICI_3[j]] += 1
                parts = [f(L['cims_n'][k], L['cims_v'][2] if v == len(ck) else v, L['cims_v'][v > 1]) for k, v in n3.items() if v]
                if parts:
                    tc += f(L['cims_hab'], enumera(parts, l))
            if est:      # els cims de la imatge nova de l'est encara no hi són, i la resta de la crònica en parla
                tc += f(L['est_cims_dia'], data_txt(im['data'], l))
            p.append(tc)
            tipus.append('cims')
        # 4. Aigua: la millor estimació (Sentinel-2 + estacions, la xifra d'hidrologia); ERA5-Land només per dir si és molt o poc
        t4 = ''
        if a:
            if a['hm3'] < 0.5:
                t4 = f(L['aigua_cap'], data_txt(a['dia'], l))
            else:
                t4 = f(L['aigua'], fmt_aprox(a['hm3'], l), data_txt(a['dia'], l))
                if l == 'ca':
                    t4 = re.sub(r"de l'ordre de (1\b|11)", r"de l'ordre d'\1", t4)
                if a.get('vist', 100) < VISIBLE_MIN:      # setmana amb núvols: quina part de l'aigua surt de neu que no s'ha vist
                    poc = f(L['aigua_poc'], enumera([on_zona(z, l) for z in ZONA_CURT if z in a.get('poc', [])], l)) if a.get('poc') else ''
                    t4 += f(L['aigua_vist'], el_pc(str(a['vist']), l), poc)
        # Sense estimació amb satèl·lit no es dona cap volum: ERA5-Land es queda molt curt i no s'ha validat.
        # Tampoc el % d'ERA5-Land: «molt o poc» ja ho diu la superfície nevada de Sentinel-2 (paràgraf anterior)
        if t4:
            if 'fusio' in x:
                d = x['fusio']
                t4 += f(L['fusio_ok'], L['fusio_normal'] if abs(d) < 4 else f(L['fusio_hora'], -d) if d < 0 else f(L['fusio_tard'], d))
            p.append(t4)
            tipus.append('aigua')
        out['titol'][l] = tit
        out['tipus'] = tipus
        nbsp = lambda q: re.sub(r'(\d) m\b', '\\1\u00a0m', q.replace(' %', '\u00a0%').replace(' km²', '\u00a0km²').replace(' hm³', '\u00a0hm³').replace(' mm', '\u00a0mm'))
        out['paragrafs'][l] = [apostrofa(nbsp(q)) if l == 'ca' else nbsp(q) for q in p]
        if out['data'] in CORRECCIONS:
            out.setdefault('correccio', {})[l] = nbsp(CORRECCIONS[out['data']][l])
    return out


RSS = {
    'ca': ('La neu en xifres · Crònica setmanal', 'Com ha anat la setmana per a la neu al Pirineu català, segons el satèl·lit. Cada dilluns.'),
    'es': ('La nieve en cifras · Crónica semanal', 'Cómo ha ido la semana para la nieve en el Pirineo catalán, según el satélite. Cada lunes.'),
    'en': ('Snow in Numbers · Weekly report', 'How the week went for snow in the Catalan Pyrenees, as seen by satellite. Every Monday.'),
}


def rss(index, cron, l='ca'):
    """Canal RSS d'un idioma: cronica.xml en català, es/cronica.xml i en/cronica.xml."""
    base = URL if l == 'ca' else URL + l + '/'
    nom, descripcio = RSS[l]
    items = []
    for e in index[:20]:
        c = cron[e['data']]
        cos = ''.join('<p>%s</p>' % escape(p) for p in ([c['correccio'][l]] if c.get('correccio') else []) + c['paragrafs'][l])
        d = dt.datetime.combine(dt.date.fromisoformat(e['data']), dt.time(8, 0), dt.timezone.utc)
        # El guid català no canvia: si canviés, els lectors tornarien a mostrar com a noves les cròniques ja llegides
        items.append('<item><title>%s</title><link>%scronica.html#%s</link><guid isPermaLink="false">cronica-%s%s</guid><pubDate>%s</pubDate><description>%s</description></item>'
                     % (escape(c['titol'][l]), base, e['data'], e['data'], '' if l == 'ca' else '-' + l,
                        d.strftime('%a, %d %b %Y %H:%M:%S +0000'), escape(cos)))
    return ('<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>'
            '<title>%s</title><link>%scronica.html</link>'
            '<atom:link href="%scronica.xml" rel="self" type="application/rss+xml"/>'
            '<description>%s</description>'
            '<language>%s</language>\n%s\n</channel></rss>\n' % (escape(nom), base, base, escape(descripcio), l, '\n'.join(items)))


def escriu_rss(index, cron):
    for l in RSS:
        with open(os.path.join(ARREL, *([] if l == 'ca' else [l]), 'cronica.xml'), 'w', encoding='utf-8') as fh:
            fh.write(rss(index, cron, l))


def main():
    totes = '--totes' in sys.argv
    refes = sys.argv[sys.argv.index('--refes') + 1:] if '--refes' in sys.argv else []
    D = Dades()
    avui = dt.date.today()
    dilluns = avui - dt.timedelta(days=avui.weekday())
    ini = dt.date(temporada(dilluns), 10, 1)
    dir_c = os.path.join(ARREL, 'dades', 'croniques')
    os.makedirs(dir_c, exist_ok=True)
    dies = []
    d = ini + dt.timedelta(days=(7 - ini.weekday()) % 7)
    while d <= dilluns:
        dies.append(d)
        d += dt.timedelta(days=7)
    for d in dies:
        if refes and d.isoformat() not in refes:
            continue
        cami = os.path.join(dir_c, d.isoformat() + '.json')
        darrera = d == dilluns
        if os.path.exists(cami) and not totes and not refes and not darrera and (dilluns - d).days > 7:
            continue                      # les antigues no es toquen (la de la setmana passada sí, per si han arribat dades)
        previ = None
        if os.path.exists(cami):
            with open(cami, encoding='utf-8') as fh:
                previ = json.load(fh)
        # La frase de l'episodi només a la crònica d'aquesta setmana (es torna a escriure cada dia fins al dilluns
        # següent, i així arriben les dades d'ERA5-Land, que van uns dies tard); les passades queden com eren
        f_abans = os.path.join(dir_c, (d - dt.timedelta(days=7)).isoformat() + '.json')
        passada = llegeix('dades', 'croniques', os.path.basename(f_abans)) if os.path.exists(f_abans) else None
        c = cronica(D, d, darrera, previ, amb_episodi=darrera, passada=passada)
        if c:
            with open(cami, 'w', encoding='utf-8') as fh:
                json.dump(c, fh, ensure_ascii=False, separators=(',', ':'))
    cron = {}
    for nom in sorted(os.listdir(dir_c)):
        if nom[:4].isdigit() and nom.endswith('.json'):
            with open(os.path.join(dir_c, nom), encoding='utf-8') as fh:
                cron[nom[:-5]] = json.load(fh)
    index = [{'data': k, 'titol': v['titol']} for k, v in sorted(cron.items(), reverse=True)]
    with open(os.path.join(dir_c, 'index.json'), 'w', encoding='utf-8') as fh:
        json.dump(index, fh, ensure_ascii=False, separators=(',', ':'))
    escriu_rss(index, cron)
    print('Cròniques: %d (última %s).' % (len(index), index[0]['data'] if index else '–'))


if __name__ == '__main__':
    main()
