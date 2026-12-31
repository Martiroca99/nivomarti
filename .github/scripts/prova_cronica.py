#!/usr/bin/env python3
"""La crònica quan arriba més d'una imatge clara la mateixa setmana (assaig del 23-XII-2026).

  - Si entre la imatge nova i la que es compara n'hi ha una altra de clara, no es pot dir «la imatge clara anterior».
  - El rànquing MODIS no surt si és d'abans de la imatge o si diu el contrari que Sentinel-2.
  - Gruix: on puja i on baixa a les estacions (mesurat) i als cims (estimat), sense barrejar-ho ni dir-ne el sentit quan no és clar.
  - Setmana sense cap imatge clara nova: el titular i l'avís del mòbil diuen el que han mesurat les estacions.
  - Canal RSS: n'hi ha un per idioma, amb els textos i els enllaços d'aquell idioma, i cada pàgina apunta al seu.
"""
import copy, datetime as dt, json, os, re, subprocess, sys
import xml.etree.ElementTree as ET

ARREL = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ARREL, 'scripts'))
import cronica as C  # noqa: E402

errors = []


def mira(nom, surt, espera):
    print(('ok    ' if surt == espera else 'ERROR ') + nom + ('' if surt == espera else ': surt %r' % (surt,)))
    if surt != espera:
        errors.append(nom)


D = C.Dades()
D.s2 = [d for d in D.s2 if d['data'] <= '2026-12-15']      # sempre les mateixes dades, encara que n'arribin de noves
base = D.s2[-1]
# Els cims, també del 15 de desembre: llocs.json només té l'última imatge, i un cim que ella no veu (núvols) no té cap xifra
D.llocs = dict(D.llocs, data=base['data'], est=None, cims={k: dict(c, pct=50 if c.get('pct') is None else c['pct']) for k, c in D.llocs['cims'].items()})


def imatge(data, factor):
    d = copy.deepcopy(base)
    d['data'] = data
    for z in d['zones'].values():
        z['neu_est_ha'] = round(z['neu_est_ha'] * factor)
    return d


frase = {'ca': 'imatge clara anterior', 'es': 'imagen despejada anterior', 'en': 'previous clear image'}
for nom, extra, espera in (('una sola imatge nova', [imatge('2026-12-27', 3)], True),
                           ('dues imatges noves en una setmana', [imatge('2026-12-25', 2), imatge('2026-12-27', 3)], False)):
    E = copy.copy(D)
    E.s2 = D.s2 + extra
    c = C.cronica(E, dt.date(2026, 12, 28), True)
    for l in C.T:
        text = ' '.join(c['paragrafs'][l])
        mira('%s, %s: diu «%s»' % (nom, l, frase[l]), frase[l] in text, espera)
        mira('%s, %s: cap forat per omplir' % (nom, l), '{' in text, False)

h = {'lloc': 2, 'de': 7}
mira('MODIS d\'abans de la imatge: no surt', C.modis_encaixa({'dia': '2026-12-17', 'rang': 5, 'n': 27}, h, '2026-12-27'), False)
mira('MODIS diu el contrari: no surt', C.modis_encaixa({'dia': '2026-12-28', 'rang': 26, 'n': 27}, h, '2026-12-27'), False)
mira('MODIS hi encaixa: surt', C.modis_encaixa({'dia': '2026-12-28', 'rang': 5, 'n': 27}, h, '2026-12-27'), True)
mira('sense posició de Sentinel-2: surt', C.modis_encaixa({'dia': '2026-12-28', 'rang': 26, 'n': 27}, {}, '2026-12-27'), True)
# --- Dies tapats de MODIS i VIIRS: repeteixen l'últim valor vist i no són cap dada d'aquell dia (30-12-2026) ---
E = copy.copy(D)
E.temp = dict(D.temp)
N = 84                                             # de l'1 d'octubre al 23 de desembre
en_curs = {'temporada': 2026, 'inici': '2026-10-01', 'complet': False, 'modis': {'clar': [90] * (N - 7) + [24, 38, 39, 32, 5, 45, 37], 'zones': {C.TOT: {'total': [20.0] * (N - 7) + [24.8] * 7}}}}
E.temp[2026] = en_curs
mira('MODIS tapat: s\'atura a l\'últim dia clar', [E.modis(dt.date(2026, 12, 28))[k] for k in ('dia', 'pct')], ['2026-12-16', 20.0])
mira('MODIS tapat: un dia d\'abans no canvia', E.modis(dt.date(2026, 12, 7))['dia'], '2026-12-07')
en_curs['modis']['ultim_clar'] = {C.TOT: '2026-12-15'}
mira('MODIS tapat: si el fitxer porta l\'últim dia clar, mana', E.modis(dt.date(2026, 12, 28))['dia'], '2026-12-15')
en_curs['complet'] = True
mira('MODIS: una temporada acabada no es talla', E.modis(dt.date(2026, 12, 28))['dia'], '2026-12-23')
en_curs['complet'], en_curs['modis']['clar'] = False, [5] * N
del en_curs['modis']['ultim_clar']
mira('MODIS: cap dia clar encara, cap xifra', E.modis(dt.date(2026, 12, 28)), None)
cr = C.cronica(D, dt.date(2026, 12, 14), False)['xifres']
mira('MODIS: el rànquing és del dia que diu el paràgraf, no del dilluns', cr['modis']['dia'], cr['habitual']['dia'])
# --- Gruix ---
import gruix_estacions as G  # noqa: E402
ZONES = list(C.ZONA_CURT)
CODIS = [('Z5', 'Certascan'), ('Z2', 'Boí'), ('Z1', 'Bonaigua'), ('Z9', 'Cadí Nord'), ('ZE', 'el Port del Comte'), ('Z7', 'Espot')]


def lectures(*canvis, abans=20):
    e = sorted(([c, n, abans, abans + d] for (c, n), d in zip(CODIS, canvis)), key=lambda x: (x[2] - x[3], -x[3], x[1]))
    g = {'dia0': '2026-12-20', 'dia': '2026-12-27', 'n': len(e), 'cm0': abans, 'cm': round(sum(x[3] for x in e) / len(e)), 'est': e}
    return g


def mesurat(*canvis):
    g = lectures(*canvis)
    return {l: G.frase_mesurat(g, l, C.data_txt).replace('\u00a0', ' ') for l in C.IDI}


def cims(v, llindar=10):
    """v: canvi de cada cim (None = no prou clar)."""
    ids = list(C.CIM_NOM)
    c = {ids[i]: {'v': x, 'p10': x - 25, 'p90': x + 25, 'zona': ZONES[i % 7]} if x is not None else {'v': None, 'zona': ZONES[i % 7]} for i, x in enumerate(v)}
    return {l: G.frase_cims({'llindar': llindar, 'encert': .83, 'cims': c}, l, C.a_cim, C.on_zona, ZONES).replace('\u00a0', ' ') for l in C.IDI}


t = mesurat(31, 18, 5, 0, 2, -8)
mira('estacions: els que pugen', 'Ha pujat a 3 estacions: a Certascan (+31 cm), a Boí (+18 cm) i a la Bonaigua (+5 cm).' in t['ca'], True)
mira('estacions: el que baixa', 'Ha baixat a Espot (−8 cm).' in t['ca'] and 'no vol dir sempre que es fongui' in t['ca'], True)
mira('estacions: menys de 3 cm no és un canvi', 'A les altres 2 ha canviat menys de 3 cm' in t['ca'], True)
mira('estacions: en anglès, la preposició un sol cop', 'at Certascan (+31 cm), Boí (+18 cm) and Bonaigua (+5 cm)' in t['en'], True)
t = mesurat(5, 9, 12, 7, 6, 8)
mira('estacions: puja a totes', 'Ha pujat a totes, sobretot a la Bonaigua (+12 cm)' in t['ca'] and 'baixat' not in t['ca'] and 'altres' not in t['ca'], True)
t2 = mesurat(-5, -9, -12, -7, -6, -8)
mira('estacions: baixa a totes', 'Ha baixat a totes, sobretot a la Bonaigua (−12 cm)' in t2['ca'] and 'pujat' not in t2['ca'], True)
t3 = mesurat(1, -2, 0, 2, -1, 0)
mira('estacions: cap canvi', 'A cap no ha canviat 3 cm o més' in t3['ca'] and 'Ha pujat' not in t3['ca'], True)
u = cims([25, 20, None, -10] + [None] * 17)
mira('cims: puja i baixa', "Dels 21 cims amb fitxa, puja a 2, a l'Aran i a la Ribagorçana, i baixa a un, a Perafita-Puigpedrós; als altres 18" in u['ca'], True)
mira('cims: el màxim, amb el marge', "On més puja és a la Pica d'Estats: uns +25 cm, i 8 de cada 10 vegades el canvi real és entre 0 i +50 cm." in u['ca'], True)
mira('cims: el mínim, amb el marge', 'entre −35 i +15 cm' in u['ca'], True)
u2, u3, u4 = cims([None] * 21), cims([20] * 21), cims([-20, -20] + [None] * 19)
mira('cims: cap de clar', 'A cap dels 21 cims' in u2['ca'] and 'puja a ' not in u2['ca'], True)
mira('cims: tots iguals', 'totes les zones' in u3['ca'] and 'El que més puja són uns +20 cm' in u3['ca'] and 'altres' not in u3['ca'], True)
mira('cims: només baixa, dos d\'empatats', "On més baixa és a la Pica d'Estats i al Montardo: uns −20 cm" in u4['ca'] and 'no puja a cap' in u4['ca'], True)
for nom, x in (('estacions', (t, t2, t3)), ('cims', (u, u2, u3, u4))):
    mira(nom + ': cap forat per omplir', any('{' in v[l] or '  ' in v[l] for v in x for l in v), False)
    if nom == 'cims':
        mira('cims: sempre diu que és una estimació BETA', all('BETA' in v[l] for v in x for l in v), True)
        mira('cims: el text no parla mai de mesures', any(re.search('mesura|medid|measured', v[l]) for v in x for l in v), False)
# Cims empatats al 100 % o al 0 %: se'n diu el nombre; triar-ne dos a l'atzar no voldria dir res (25-12-2026)
def empat(pcts):
    ids = list(C.CIM_NOM)[:len(pcts)]
    x = {k: {'pct': p, 'alt': 3000 - i} for i, (k, p) in enumerate(zip(ids, pcts))}
    ck = sorted(x, key=lambda k: (-x[k]['pct'], -x[k]['alt']))
    return {l: C.frase_cims(C.T[l], l, ck, lambda k, l=l: C.CIM_NOM[k][C.IDI.index(l)], x) for l in C.IDI}


e1, e2, e3 = empat([100] * 4 + [80, 40, 20]), empat([90, 70, 50, 10, 0, 0, 0]), empat([100] * 7)
primer = C.CIM_NOM[list(C.CIM_NOM)[0]][0]
mira('cims: quatre empatats al 100 %, el nombre i cap nom', '4' in e1['ca'] and primer not in e1['ca'] and '20' in e1['ca'], True)
mira('cims: tres al 0 %, el nombre', '3' in e2['ca'] and primer in e2['ca'], True)
mira('cims: tots al 100 %, sense part de baix', '7' in e3['ca'] and primer not in e3['ca'], True)
mira('cims empatats: cap forat per omplir', any('{' in v[l] or '  ' in v[l] or '()' in v[l] for v in (e1, e2, e3) for l in v), False)
mira('cims: fora de desembre-abril, res', G.compara_cims(dt.date(2026, 11, 29)), None)
font = [open(os.path.join(ARREL, *f), encoding='utf-8').read() for f in (('gruix.js',), ('scripts', 'gruix_cims.js'))]
mira('fitxes i crònica treuen la xifra i el marge de la mateixa funció (gruix.js «xifraCanvi»)', ['return xifraCanvi(C[quin], ' in font[0], 'G.xifraCanvi(C, ' in font[1], 'marge' in re.sub('//.*', '', font[1])], [True, True, False])
if C.llegeix('dades', 'gruix', 'llocs.json')['temporada'] == 2026:      # només hi ha la vista del satèl·lit de la temporada en curs
    c = G.compara_cims(dt.date(2026, 12, 20))
    v = [e['v'] for e in c['cims'].values() if e['v'] is not None]
    mira('20-12-2026: els 21 cims, i cap número per sota del llindar', len(c['cims']) == 21 and v and all(abs(x) >= c['llindar'] and x % 5 == 0 for x in v), True)
    for primera, espera in ((C.PRIMERA_ON, ['gruix']), ('2026-12-21', ['gruix', 'gruix_cims'])):      # la del 21-XII, ja publicada, no canvia
        C.PRIMERA_ON = primera
        c = C.cronica(D, dt.date(2026, 12, 21), True)
        mira('crònica del 21-12-2026, amb el text nou des del %s' % primera, [x for x in c['tipus'] if x.startswith('gruix')], espera)
# --- Titular d'una setmana sense cap imatge clara nova: el que han mesurat les estacions ---
for nom, g, espera in (('pugen', lectures(17, 16, 10, 2, 0, -1), 'més neu: de 20 a 27'), ('baixen', lectures(-9, -8, -4, 0, 0, -1), 'menys neu: de 20 a 16'),
                       ('canvi petit', lectures(4, 2, 1, 0, 0, -1), 'gairebé igual'), ('sense neu', lectures(1, 0, 0, 0, 0, 0, abans=0), 'gairebé no mesuren neu')):
    mira('titular, les estacions %s' % nom, espera in G.titol(g, 'ca').replace('\xa0', ' '), True)
    mira('titular, les estacions %s: cap forat per omplir' % nom, any('{' in G.titol(g, l) for l in C.IDI), False)
# 17,4 -> 19,6 cm s'escriuen 17 i 20, però el canvi és de 2,2 cm: no arriba al llindar
mira('titular: el canvi es mira amb les lectures senceres', 'gairebé igual' in G.titol({'cm0': 17, 'cm': 20, 'est': [['A', 'a', 17, 19], ['B', 'b', 17, 19], ['C', 'c', 18, 20], ['D', 'd', 17, 20], ['E', 'e', 18, 20]]}, 'ca'), True)
import avisos  # noqa: E402
bo = G.compara
# L'última imatge clara de D és del 15-XII: sense les zones de l'est, la crònica del 28 no en té cap de nova
D.est = None
for nom, est, espera in (('amb mesures', lectures(17, 16, 10, 2, 0, -1), 'gruix'), ('sense mesures', None, None)):
    G.compara = lambda *a, est=est, **k: est
    c = C.cronica(D, dt.date(2026, 12, 28), True)
    mira('setmana sense imatge, %s: d\'on surt el titular' % nom, c.get('titol_de'), espera)
    mira('setmana sense imatge, %s: titular' % nom, c['titol']['ca'] == (G.titol(est, 'ca') if est else C.T['ca']['sense']), True)
    avisos.llegeix_json = lambda *a, c=c: c
    for l in C.IDI:
        mira('setmana sense imatge, %s, %s: l\'avís cita el mateix paràgraf' % (nom, l),
             c['paragrafs'][l][c['tipus'].index(espera) if espera else 0].startswith(avisos.primera_frase('2026-12-28', l) or '?'), True)
G.compara = bo
E = copy.copy(D)
E.s2 = D.s2 + [imatge('2026-12-27', 3)]
mira('setmana amb imatge clara nova: el titular continua sent la superfície nevada', C.cronica(E, dt.date(2026, 12, 28), True).get('titol_de'), None)
bo, G.subprocess.run = G.subprocess.run, lambda *a, **k: subprocess.CompletedProcess(a, 1, '', 'prova: no hi ha node')
mira('si el càlcul falla, la crònica surt sense l\'estimació', G.compara_cims(dt.date(2026, 12, 20)), None)
G.subprocess.run = bo
# --- Zones de l'est amb una imatge més nova que la de tot el Pirineu (actual.est, scripts/est.py) ---
import nota_est  # noqa: E402
import cronica_portada as P  # noqa: E402
sys.path.insert(0, os.path.join(ARREL, 'xarxes'))
import tuit  # noqa: E402
TER, CADI = 'Ter - Freser', 'Vessant Nord del Cadí - Moixeró'
DL = dt.date(2026, 12, 28)


def est(factor, *zones, data='2026-12-24'):
    v = copy.deepcopy({z: base['zones'][z] for z in zones})
    for z in v.values():
        z.update(neu_est_ha=round(z['neu_est_ha'] * factor + (6600 if factor > 1 else 0)), neu_obs_ha=round(z['neu_obs_ha'] * factor + (6600 if factor > 1 else 0)), pct_nevat=15.3, cota=2150, r2=.95)
    return {'data': data, 'zones': v}


def amb(e):
    E = copy.copy(D)
    E.est, E.llocs = e, dict(D.llocs or {}, est=None)
    return E


SENSE = {'ca': ('sense imatges noves', 'cap imatge clara més nova'), 'es': ('sin imágenes nuevas', 'ninguna imagen despejada más'), 'en': ('no new satellite images', 'no newer clear image')}
D.est = None
abans = C.cronica(D, DL, True)
for nom, e, puja in (('dues zones que guanyen neu', est(2, TER, CADI), True), ('una sola zona', est(1, TER), False)):
    c = C.cronica(amb(e), DL, True)
    for l in C.IDI:
        t = c['titol'][l] + ' ' + ' '.join(c['paragrafs'][l]).replace('\u00a0', ' ')
        mira('%s, %s: no diu que no hi ha imatges noves' % (nom, l), any(x in t for x in SENSE[l]), False)
        mira('%s, %s: diu el dia de les dues imatges' % (nom, l), all(C.data_txt(d, l) in t for d in ('2026-12-15', '2026-12-24')), True)
        mira('%s, %s: cap forat per omplir' % (nom, l), '{' in t or '  ' in t or 'None' in t, False)
        mira('%s, %s: el titular dona la xifra només si el canvi és clar' % (nom, l), 'km²' in c['titol'][l], puja)
    mira(nom + ': els km² nevats de tot el Pirineu no canvien', (c['xifres']['imatge'], c['xifres']['km2'], c['xifres']['zones']), (abans['xifres']['imatge'], abans['xifres']['km2'], abans['xifres']['zones']))
    mira(nom + ': quan «est» desapareix d\'actual.json, la crònica ja escrita diu el mateix', C.cronica(amb(None), DL, True, c) == c, True)
    mira(nom + ': i si «est» passa a ser d\'un dia posterior al dilluns, també', C.cronica(amb(est(3, TER, data='2026-12-29')), DL, True, c) == c, True)
c = C.cronica(amb(est(2, TER)), dt.date(2026, 12, 21), True)
mira('una imatge posterior al dilluns no entra a la crònica', 'est' in c['xifres'] or '24 de desembre' in ' '.join(c['paragrafs']['ca']), False)
mira('sense «est», el titular és el de les estacions', [abans['titol'][l] for l in C.IDI], [G.titol(abans['xifres']['gruix'], l) for l in C.IDI])
mira('els mesos, com els de nota_est.py', [C.data_txt('2026-04-11', l) in nota_est.del_dia('2026-04-11', l) for l in C.IDI], [True] * 3)
# --- El que podia confondre qui llegeix (auditoria del 30-12-2026) ---
def passos(d, **p):
    E = copy.copy(D)
    E.passades = dict({k: v for k, v in D.passades.items() if k <= '2026-12-15'}, **{k.replace('_', '-')[1:]: v for k, v in p.items()})
    return C.cronica(E, d, True)


def net(c, l='ca'):
    return ' '.join(c['paragrafs'][l]).replace('\u00a0', ' ')


t = net(passos(DL, d2026_12_17=2, d2026_12_20=28, d2026_12_25=4, d2026_12_27=0))
mira('passades ennuvolades: quatre es resumeixen amb la millor', '4 passades més' in t and 'la del 20 de desembre, deixava veure el 28 %' in t and '17 de desembre (2 %' not in t, True)
mira('passades ennuvolades: dues es diuen una per una', 'el 17 de desembre (2 % visible) i el 20 de desembre (28 % visible)' in net(passos(DL, d2026_12_17=2, d2026_12_20=28)), True)
mira('ha nevat després de la imatge: es diu', 'Després del 15 de desembre ha nevat' in net(abans), True)
mira('no ha nevat després de la imatge: no es diu', 'ha nevat' in net(C.cronica(D, dt.date(2026, 12, 14), True)), False)
avui = {q: C.gruix_estacions.compara(dt.date(2026, 12, 15), dt.date(2026, 12, 27))[q] for q in ('cm0', 'cm')}
compara, C.gruix_estacions.compara = C.gruix_estacions.compara, lambda i, f, a=False: dict(lectures(0, 0, 0, 0, 0, 0), cm0=66, cm=22) if i.isoformat() == '2026-12-15' else compara(i, f, a)
mira('ha nevat després de la imatge, però ja s\'ha fos més neu que la que va caure: no es diu', ['ha nevat, i ara' in net(C.cronica(D, DL, True)), avui['cm'] >= avui['cm0']], [False, True])
C.gruix_estacions.compara = compara
# Una imatge més nova mig tapada mou el dia de l'habitual, però el % de cada zona va al costat de la xifra de la imatge del text
E = copy.copy(D)
E.serie_tota = [d for d in D.serie_tota if d['data'] <= '2026-12-15']
bona = C.cronica(E, DL, True)
E.serie_tota, E.passades = E.serie_tota + [dict(imatge('2026-12-26', 2), visible=65)], dict(D.passades, **{'2026-12-26': 65})
mig = C.cronica(E, DL, True)
mira('imatge nova mig tapada: el % de l\'habitual de cada zona és del dia de la imatge', [mig['xifres']['imatge'], mig['xifres']['zones']], [bona['xifres']['imatge'], bona['xifres']['zones']])
mira('imatge nova mig tapada: la prova en mou el dia', [x['xifres']['habitual']['dia'] for x in (bona, mig)], ['2026-12-15', '2026-12-26'])
# L'est té imatge nova, però encara no els seus cims: els de l'altra imatge porten la data
E = amb(est(2, TER, CADI))
c = C.cronica(E, DL, True)
for l in C.IDI:
    mira('cims d\'una altra imatge que la del titular, %s: en diu el dia' % l, C.data_txt('2026-12-15', l) in c['paragrafs'][l][c['tipus'].index('cims')], True)
    mira('cims de la mateixa imatge, %s: no cal' % l, C.data_txt('2026-12-15', l) in bona['paragrafs'][l][bona['tipus'].index('cims')], False)
c = C.cronica(D, dt.date(2026, 12, 21), True)
mira('titular amb una imatge de fa sis dies: diu fins a quin dia', c['titol']['ca'], 'La neu recula fins al 15 de desembre: −234 km²')
mira('el canvi de superfície es diu amb paraules, sense el signe', 'ha minvat 234 km²' in net(c) and 'ha variat' not in net(c), True)
c = C.cronica(amb(est(2, TER, CADI)), dt.date(2027, 1, 4), True)
for l, x in (('ca', 'Cap de les dues imatges és nova'), ('es', 'Ninguna de las dos imágenes es nueva'), ('en', 'Neither image is new')):
    mira('una setmana després, les mateixes dues imatges, %s: ho diu' % l, x in net(c, l), True)
    mira('i la primera setmana, %s: no' % l, x in net(C.cronica(amb(est(2, TER, CADI)), DL, True), l), False)
# Dues setmanes seguides amb imatge nova només a l'est: el canvi és respecte a la de la crònica passada, no a la del 15 de desembre
primera = C.cronica(amb(est(2, TER, CADI)), DL, True)
DL2 = dt.date(2027, 1, 4)
for nom, fac, diu in (('recula', .3, 'recula'), ('guanya', 4, 'guanya terreny')):
    e = est(2 * fac, TER, CADI, data='2027-01-03')
    c = C.cronica(amb(e), DL2, True, None, False, primera)
    a, b = primera['xifres']['est']['km2'], c['xifres']['est']['km2']
    mira('dues setmanes d\'est, %s: la comparació és amb la imatge anterior de l\'est' % nom, [c['xifres']['est'].get(k) for k in ('ref', 'km2_ant', 'dif_km2')], ['2026-12-24', a, b - a])
    mira('dues setmanes d\'est, %s: el text ho diu' % nom, 'El 24 de desembre n\'hi havia %s.' % C.nf(a, 'ca') in net(c), True)
    mira('dues setmanes d\'est, %s: el titular no diu el contrari' % nom, diu in c['titol']['ca'] or c['titol']['ca'] == C.T['ca']['est_nou'], True)
e = est(2, TER, CADI, ZONES[0], data='2027-01-03')
c = C.cronica(amb(e), DL2, True, None, False, primera)
mira('dues setmanes d\'est amb zones diferents: no es compara', ['km2_ant' in c['xifres']['est'], c['titol']['ca']], [False, C.T['ca']['est_nou']])
c = C.cronica(amb(est(2, TER, CADI)), DL2, True, None, False, primera)
mira('la mateixa imatge de l\'est dues setmanes: la mateixa comparació', [c['xifres']['est'][k] for k in ('km2_ant', 'dif_km2')], [primera['xifres']['est'][k] for k in ('km2_ant', 'dif_km2')])
# L'etiqueta de la setmana, també quan canvia l'any
for d, l, x in (('2026-12-28', 'ca', 'Setmana del 21 al 28 de desembre del 2026'), ('2027-01-04', 'ca', 'Setmana del 28 de desembre del 2026 al 4 de gener del 2027'),
                ('2027-01-04', 'es', 'Semana del 28 de diciembre de 2026 al 4 de enero de 2027'), ('2027-01-04', 'en', 'Week of 28 December 2026 – 4 January 2027'),
                ('2029-01-01', 'ca', "Setmana del 25 de desembre del 2028 a l'1 de gener del 2029"), ('2027-05-03', 'ca', "Setmana del 26 d'abril al 3 de maig del 2027")):
    mira('setmana de la crònica, %s %s' % (d, l), P.setmana(d, l), x)
# La piulada de la crònica: sempre amb alguna frase, encara que el titular i la primera frase siguin llargs
obre = tuit.llegeix
for nom, c in (('l\'est guanya neu', primera), ('sense imatge nova', abans), ('una setmana normal', C.cronica(D, dt.date(2026, 12, 14), True))):
    tuit.llegeix = lambda *cami: [{'data': c['data']}] if cami[-1] == 'index.json' else c
    t = tuit.tuit_cronica()['text']
    primera_frase = tuit.frases(c['paragrafs']['ca'][c['tipus'].index(c['titol_de']) if c.get('titol_de') else 0])[0]
    mira('la piulada de la crònica, %s: el titular i la primera frase, sencers' % nom, [c['titol']['ca'] in t, primera_frase in t, '\n\n\n' in t, tuit.longitud(t) <= 280], [True, True, False, True])
tuit.llegeix = obre
# La mitjana de les estacions pot haver fet un pic entremig: la nevada del 17 al 23 va arribar a 27 cm, i de diumenge a diumenge només es veu de 17 a 20
if G.nevades(2026):
    g = G.compara(dt.date(2026, 12, 20), dt.date(2026, 12, 27), True)
    mira('gruix: el màxim de la setmana i la nevada que l\'hi ha portat', g.get('pic'), {'dia': '2026-12-23', 'cm': 27, 'nevada': ['2026-12-17', '2026-12-23']})
    mira('gruix: la frase', 'Entremig, el 23 de desembre, havia arribat a 27 cm amb la nevada del 17 al 23 de desembre.' in G.frase_mesurat(g, 'ca', C.data_txt, C.dates_ep).replace('\u00a0', ' '), True)
    mira('gruix: sense pic, cap frase', 'pic' in G.compara(dt.date(2026, 12, 13), dt.date(2026, 12, 20), True), False)
# L'encert del canvi estimat només s'ha comprovat fins a 2.700 m
def alts(*z):
    c = {k: {'v': 10, 'p10': -5, 'p90': 30, 'zona': ZONES[0], 'alt': a} for k, a in zip(C.CIM_NOM, z)}
    return G.frase_cims({'llindar': 10, 'encert': .86, 'cims': c}, 'ca', C.a_cim, C.on_zona, ZONES).replace('\u00a0', ' ')


mira('cims: tots per sobre de 2.700 m, cap percentatge d\'encert', '86 %' in alts(2880, 2914) or 'Tots dos passen dels 2.700 m' not in alts(2880, 2914), False)
mira('cims: un per sobre i un per sota, l\'encert i quants en queden fora', '86 %' in alts(2880, 2500) and 'i un d\'aquests 2 cims hi és' in alts(2880, 2500), True)
mira('cims: tots per sota, només l\'encert', '86 %' in alts(2600, 2500) and 'aquests' not in alts(2600, 2500), True)
e4, e5 = empat([100] * 5 + [97]), empat([12] + [0] * 5)
mira('cims: tots nevats menys un, només se\'n diu un', 'surten del tot nevats (100 %), i l\'altre és' in e4['ca'] and '(97 %)' in e4['ca'] and 'els que tenen menys' not in e4['ca'], True)
mira('cims: només un amb neu', 'només se\'n veu a' in e5['ca'] and '(12 %)' in e5['ca'] and 'els més blancs' not in e5['ca'], True)
mira('cims de sobre: cap forat per omplir', any('{' in v[l] or '  ' in v[l] or '()' in v[l] for v in (e4, e5) for l in v), False)
# Totes les temporades: cap forat, cap «de el», i cap posició comptada des de dalt a la meitat de baix
dolents, d = [], dt.date(2017, 11, 6)
E = C.Dades()
while d <= dt.date(2026, 12, 28):
    c = C.cronica(E, d, False) if d.month > 9 or d.month < 7 else None
    for l in C.IDI if c else ():
        t = c['titol'][l] + ' ' + net(c, l)
        if re.search(r'[{}]|  |None|\bnan\b|\.\.|\bde el\b', t) or re.search(r'(\d+)a temporada amb més neu (?:en aquesta data, de|de les) (\d+)', t) and (lambda m: 2 * int(m[1]) > int(m[2]) + 1)(re.search(r'(\d+)a temporada amb més neu (?:en aquesta data, de|de les) (\d+)', t)):
            dolents.append((d.isoformat(), l))
    d += dt.timedelta(days=7)
mira('totes les temporades: cap frase mal feta', dolents, [])
# --- Canal RSS ---
ix = C.llegeix('dades', 'croniques', 'index.json')[:3]
cr = {e['data']: C.llegeix('dades', 'croniques', e['data'] + '.json') for e in ix}
cr[ix[0]['data']]['correccio'] = {l: 'Prova <%s> & prova' % l for l in C.IDI}      # la nota de correcció, també en cada idioma
guids = set()
for l in C.IDI:
    canal = ET.fromstring(C.rss(ix, cr, l).encode()).find('channel')
    carpeta = C.URL + ('' if l == 'ca' else l + '/')
    notes = canal.findall('item')
    guids |= {n.findtext('guid') for n in notes}
    mira('RSS %s: idioma, pàgina i títols' % l, [canal.findtext('language'), canal.findtext('link')] + [n.findtext('title') for n in notes],
         [l, carpeta + 'cronica.html'] + [cr[e['data']]['titol'][l] for e in ix])
    mira('RSS %s: cada crònica enllaça a la pàgina del seu idioma' % l, [n.findtext('link') for n in notes], [carpeta + 'cronica.html#' + e['data'] for e in ix])
    mira('RSS %s: el text i la correcció' % l, C.escape(cr[ix[0]['data']]['paragrafs'][l][0]) in notes[0].findtext('description')
         and 'Prova &lt;%s&gt; &amp; prova' % l in notes[0].findtext('description'), True)
    cami = '' if l == 'ca' else l + '/'
    pagina = open(os.path.join(ARREL, cami + 'cronica.html'), encoding='utf-8').read()
    mira('RSS %s: la pàgina apunta al seu canal (capçalera i botó)' % l, re.findall(r'href="([^"]*cronica\.xml)"', pagina), [cami + 'cronica.xml'] * 2)
    mira('RSS %s: el fitxer hi és' % l, ET.parse(os.path.join(ARREL, cami + 'cronica.xml')).getroot().find('channel').findtext('language'), l)
mira('RSS: cap identificador repetit entre idiomes, i el català és el de sempre', [len(guids), 'cronica-' + ix[0]['data'] in guids], [3 * len(ix), True])
print('%d errors' % len(errors))
sys.exit(1 if errors else 0)
