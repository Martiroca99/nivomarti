#!/usr/bin/env python3
"""La crònica quan arriba més d'una imatge clara la mateixa setmana (assaig del 23-XII-2026).

  - Si entre la imatge nova i la que es compara n'hi ha una altra de clara, no es pot dir «la imatge clara anterior».
  - El rànquing MODIS no surt si és d'abans de la imatge o si diu el contrari que Sentinel-2.
  - Gruix: on puja i on baixa a les estacions (mesurat) i als cims (estimat), sense barrejar-ho ni dir-ne el sentit quan no és clar.
"""
import copy, datetime as dt, json, os, re, subprocess, sys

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
# --- Gruix ---
import gruix_estacions as G  # noqa: E402
ZONES = list(C.ZONA_CURT)
CODIS = [('Z5', 'Certascan'), ('Z2', 'Boí'), ('Z1', 'Bonaigua'), ('Z9', 'Cadí Nord'), ('ZE', 'el Port del Comte'), ('Z7', 'Espot')]


def mesurat(*canvis, abans=20):
    e = sorted(([c, n, abans, abans + d] for (c, n), d in zip(CODIS, canvis)), key=lambda x: (x[2] - x[3], -x[3], x[1]))
    g = {'dia0': '2026-12-20', 'dia': '2026-12-27', 'n': len(e), 'cm0': abans, 'cm': round(sum(x[3] for x in e) / len(e)), 'est': e}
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
bo, G.subprocess.run = G.subprocess.run, lambda *a, **k: subprocess.CompletedProcess(a, 1, '', 'prova: no hi ha node')
mira('si el càlcul falla, la crònica surt sense l\'estimació', G.compara_cims(dt.date(2026, 12, 20)), None)
G.subprocess.run = bo
# --- Zones de l'est amb una imatge més nova que la de tot el Pirineu (actual.est, scripts/est.py) ---
import nota_est  # noqa: E402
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
mira('sense «est», la crònica és la de sempre', [C.T[l]['sense'] in abans['titol'][l] for l in C.IDI], [True] * 3)
mira('els mesos, com els de nota_est.py', [C.data_txt('2026-04-11', l) in nota_est.del_dia('2026-04-11', l) for l in C.IDI], [True] * 3)
print('%d errors' % len(errors))
sys.exit(1 if errors else 0)
