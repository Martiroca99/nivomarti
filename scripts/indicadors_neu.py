#!/usr/bin/env python3
"""Indicadors climàtics de la neu (sense Earth Engine): escriu dades/clima/indicadors.json.

Llegeix només fitxers que ja són al repositori (dades/clima/temporada_*.json, dades/clima/resum.json,
dades/serie.json, dades/modis_diari.json i dades/validacio_productes.json). Tot el càlcul és aquí, amb numpy i la
biblioteca estàndard (p-valors i distribució t implementats a mà, sense scipy): el navegador només pinta.

Temporada = de l'1 d'octubre al 31 de juliol (any d'inici); «completa» = marcada complet al fitxer de la temporada.
El 29 de febrer s'omet per alinear els dies de temporada (304 dies), com a la climatologia de clima_neu.py.
MODIS i ERA5-Land són CONTEXT (des del 2000); la xifra de referència del web és Sentinel-2.

A) SEQUERA DE NEU (MODIS, superfície; NO és aigua)
   Per zona i dia de temporada: el % nevat MODIS del dia (sèrie ja suavitzada, la mateixa del gràfic de context de Clima; abans era una
   mitjana de 15 dies, però deia una altra cosa que el gràfic del costat), ignorant dies sense
   dada (cal ≥ 7 dies amb dada a la finestra; a l'últim dia de la temporada en curs la finestra queda tallada pel
   final i n'hi ha 8). Referència: la mateixa finestra, el mateix dia de temporada, a totes les temporades completes
   tret de la que es classifica (temporada en curs: les 26 completes 2000-2025; una de passada: les altres 25).
   Percentil empíric = 100 · (nombre de temporades de referència amb valor estrictament més baix) / n.
   Classes fixes: normal ≥ p30; S0 «una mica sec» < p30; S1 «sequera moderada» < p20; S2 «severa» < p10;
   S3 «extrema» < p5; S4 «rècord» per sota de totes. No es classifica («sense temporada») si la mediana de la
   referència aquell dia és < 10 %. Segueix l'esperit dels índexs de sequera de neu estandarditzats per percentils
   (Huning, L. S. i AghaKouchak, A. 2020. Global snow drought hot spots and characteristics. PNAS 117(33):
   19753-19759, doi:10.1073/pnas.1915921117, que classifica D0-D4 a l'estil del US Drought Monitor), però amb
   superfície nevada MODIS en lloc d'equivalent en aigua (SWE): diu «menys terreny blanc que l'habitual», no
   «menys aigua».
   Per temporada: dies en S1 o pitjor i la tirada seguida més llarga. Temporada en curs: classe de l'últim dia clar de
   la zona (els de després, tapats, repeteixen el seu valor i no es classifiquen), des de quan dura (mateixa classe) i
   des de quan dura la sequera (S1 o pitjor), si n'hi ha.
   Format compacte per pintar: una cadena per zona i temporada, un caràcter per dia
   ('.' sense dada, '-' sense temporada, 'n' normal, '0'..'4' = S0..S4). Els dies de VIIRS (novembre-febrer des del
   2024-25) la classe més alta és S3: del 2018-19 al 2023-24, un de cada tres rècords de VIIRS de novembre i desembre no
   ho era amb MODIS.

B) QUANT COSTA CADA GRAU (MODIS × ERA5-Land, temporades completes)
   Regressió OLS de dies_neu (resum.json; MODIS) contra t_hivern (mitjana desembre-febrer, ERA5-Land).
   Pendent (dies/°C), r de Pearson, p-valor bilateral del test t (t = r·√((n−2)/(1−r²)), n−2 graus de llibertat),
   IC 95 % del pendent per bootstrap de parelles (2.000 rèpliques, llavor 20001, percentils 2,5 i 97,5), n.
   El web només ho mostra si p < 0,05 («mostra»). Secundàries amb el mateix mètode: sup_max_km2 (km²/°C) i data de
   fusió (dia de temporada; dies/°C). És sensibilitat del passat, no una projecció: la temperatura i la
   precipitació van lligades (els hiverns càlids sovint són també secs) i aquí no se separen.

C) EL DESEMBRE NO MANA (MODIS)
   Per zona i temporada completa: mitjana del % nevat de cada mes de novembre a maig (mes vàlid si ≥ 20 dies amb
   dada). Matriu de correlacions de Spearman mes × mes (rangs amb empats mitjans; p-valor amb l'aproximació t,
   n−2 g. ll.). Taula de transició per tercils (quantils 1/3 i 2/3 de les temporades, ≤ q1 baix, > q2 alt): dels
   desembres del terç baix, quants abrils van ser baixos / mitjans / alts. La frase automàtica diu que el desembre
   prediu l'abril només si la correlació desembre-abril és positiva i p < 0,05.

D) ÍNDEX SOLANA-OBAGA (Sentinel-2, serie.json)
   Per imatge i zona: cota S − cota N (m) quan totes dues existeixen i la r2 de l'ajust de la zona és ≥ 0,7.
   Climatologia: mediana i p10-p90 de totes les imatges (temporades completes i en curs). Valor de l'última imatge
   i el seu percentil dins la climatologia. Dies des de l'última nevada: mateixa regla que el web («Nevades i
   fusions», index.html): imatges seguides amb ≤ 50 % de núvols; nevada si la superfície creix ≥ p90 del soroll de
   la zona (validacio_productes.json → soroll_superficie) i ERA5-Land hi té ≥ 0,5 mm de neu algun dia; data de la
   nevada = dia de màxima neu ERA5-Land de l'interval. Spearman entre l'asimetria i els dies sense nevar; el web
   només ho diu si p < 0,05.
   VIIRS (modis_diari.json, graella de 500 m): mateixa diferència S − N del dia més recent, valor BETA.
"""
import datetime as dt
import glob
import json
import math
import os

import numpy as np

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CLIMA = os.path.join(ARREL, 'dades', 'clima')
SORTIDA = os.path.join(CLIMA, 'indicadors.json')
TOTA = "Tota l'àrea"

FINESTRA = 0            # el valor del dia: la sèrie MODIS ja ve suavitzada (σ = 2 dies) de clima_neu.py, la mateixa del gràfic de context
MIN_DIES = 1            # dies amb dada a la finestra
MIN_MEDIANA = 10.0      # % nevat: per sota, «sense temporada»
CLASSES = [             # (codi, llindar superior exclusiu del percentil, nom)
    ('4', None, 'rècord'), ('3', 5, 'extrema'), ('2', 10, 'severa'), ('1', 20, 'moderada'), ('0', 30, 'una mica sec')]
MESOS = ['11', '12', '01', '02', '03', '04', '05']
NOM_MES = ['nov', 'des', 'gen', 'feb', 'mar', 'abr', 'mai']
MIN_DIES_MES = 20
BOOT = 2000
LLAVOR = 20001
R2_MIN = 0.7
EPISODI_ERA5_MM = 0.5
EPISODI_MAX_NUVOLS = 50


def llegeix(*cami):
    with open(os.path.join(ARREL, *cami), encoding='utf-8') as f:
        return json.load(f)


def arrod(x, n=2):
    return None if x is None or (isinstance(x, float) and not math.isfinite(x)) else round(float(x), n)


# ---------------------------------------------------------------- estadística sense scipy
def _betacf(a, b, x):
    """Fracció contínua de la beta incompleta (Numerical Recipes, mètode de Lentz)."""
    tiny = 1e-300
    qab, qap, qam = a + b, a + 1, a - 1
    c, d = 1.0, 1 - qab * x / qap
    d = 1 / (d if abs(d) > tiny else tiny)
    h = d
    for m in range(1, 300):
        m2 = 2 * m
        aa = m * (b - m) * x / ((qam + m2) * (a + m2))
        d = 1 + aa * d; d = 1 / (d if abs(d) > tiny else tiny)
        c = 1 + aa / c; c = c if abs(c) > tiny else tiny
        h *= d * c
        aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2))
        d = 1 + aa * d; d = 1 / (d if abs(d) > tiny else tiny)
        c = 1 + aa / c; c = c if abs(c) > tiny else tiny
        dl = d * c; h *= dl
        if abs(dl - 1) < 1e-14:
            break
    return h


def beta_inc(a, b, x):
    """Beta incompleta regularitzada I_x(a, b)."""
    if x <= 0:
        return 0.0
    if x >= 1:
        return 1.0
    lb = math.lgamma(a + b) - math.lgamma(a) - math.lgamma(b) + a * math.log(x) + b * math.log(1 - x)
    if x < (a + 1) / (a + b + 2):
        return math.exp(lb) * _betacf(a, b, x) / a
    return 1 - math.exp(lb) * _betacf(b, a, 1 - x) / b


def p_t(t, gl):
    """p-valor bilateral d'una t de Student amb gl graus de llibertat."""
    return beta_inc(gl / 2, 0.5, gl / (gl + t * t))


def p_r(r, n):
    if n < 4 or r is None:
        return None
    if abs(r) >= 1:
        return 0.0
    return p_t(r * math.sqrt((n - 2) / (1 - r * r)), n - 2)


def rangs(v):
    v = np.asarray(v, float)
    ordre = np.argsort(v, kind='mergesort')
    r = np.empty(len(v)); r[ordre] = np.arange(1, len(v) + 1)
    for x in np.unique(v):                      # empats: rang mitjà
        m = v == x
        if m.sum() > 1:
            r[m] = r[m].mean()
    return r


def spearman(x, y):
    x, y = np.asarray(x, float), np.asarray(y, float)
    if len(x) < 4 or np.std(x) == 0 or np.std(y) == 0:
        return None, None
    r = float(np.corrcoef(rangs(x), rangs(y))[0, 1])
    return r, p_r(r, len(x))


def ols(x, y, boot=True):
    x, y = np.asarray(x, float), np.asarray(y, float)
    n = len(x)
    if n < 5 or np.std(x) == 0:
        return None
    b, a = np.polyfit(x, y, 1)
    r = float(np.corrcoef(x, y)[0, 1])
    p = p_r(r, n)
    res = {'pendent': arrod(b, 2), 'ordenada': arrod(a, 2), 'r': arrod(r, 2), 'r2': arrod(r * r, 2),
           'p': arrod(p, 4), 'n': n}
    if boot:
        rng = np.random.default_rng(LLAVOR)
        bs = []
        for _ in range(BOOT):
            i = rng.integers(0, n, n)
            if np.std(x[i]) > 0:
                bs.append(np.polyfit(x[i], y[i], 1)[0])
        res['ic95'] = [arrod(np.percentile(bs, 2.5), 2), arrod(np.percentile(bs, 97.5), 2)]
        res['bootstrap'] = {'repliques': BOOT, 'llavor': LLAVOR}
    res['mostra'] = bool(p is not None and p < 0.05)
    return res


# ---------------------------------------------------------------- dades de temporada
def sense_29f(t, serie):
    ini = dt.date.fromisoformat(t['inici'])
    return [x for i, x in enumerate(serie) if (ini + dt.timedelta(days=i)).strftime('%m-%d') != '02-29']


def carrega_temporades():
    temps = {}
    for f in sorted(glob.glob(os.path.join(CLIMA, 'temporada_*.json'))):
        with open(f, encoding='utf-8') as fh:
            t = json.load(fh)
        temps[t['temporada']] = t
    return temps


def data_temporada(any_ini, i):
    """Data del dia i de temporada (sense 29 de febrer)."""
    d = dt.date(any_ini, 10, 1); k = 0
    while True:
        if d.strftime('%m-%d') != '02-29':
            if k == i:
                return d.isoformat()
            k += 1
        d += dt.timedelta(days=1)


def mitjana_mobil(v, ndies=304):
    out = [None] * ndies
    for d in range(ndies):
        w = [x for x in v[max(0, d - FINESTRA):d + FINESTRA + 1] if x is not None]
        if len(w) >= MIN_DIES:
            out[d] = sum(w) / len(w)
    return out


def classe(v, ref):
    """(codi, percentil, mediana) d'un valor respecte a la referència."""
    ref = [x for x in ref if x is not None]
    if v is None or len(ref) < 10:
        return '.', None, None
    med = float(np.median(ref))
    if med < MIN_MEDIANA:
        return '-', None, med
    if v < min(ref):
        return '4', 0.0, med
    pct = 100.0 * sum(1 for x in ref if x < v) / len(ref)
    for codi, llindar, _ in CLASSES[1:]:
        if pct < llindar:
            return codi, pct, med
    return 'n', pct, med


def dies_clars(t, z):
    """Dies de la temporada en curs fins a l'últim que es va veure almenys la meitat de la zona (clima_viirs.py, ultim_clar;
    si no hi és, el de tota l'àrea: «clar»). Els de després repeteixen el valor d'aquell dia i no són cap observació."""
    d = (t['modis'].get('ultim_clar') or {}).get(z)
    if d:
        return (dt.date.fromisoformat(d) - dt.date.fromisoformat(t['inici'])).days + 1
    clar = t['modis'].get('clar') or []
    return max((i for i, x in enumerate(clar) if x is not None and x >= 50), default=-1) + 1


def sequera(temps, zones, completes, actual):
    mob = {}
    for a, t in temps.items():
        for z in zones:
            v = sense_29f(t, ((t['modis']['zones'].get(z) or {}).get('total')) or [])
            mob[(a, z)] = mitjana_mobil(v)
    res = {'temporades': {}, 'actual': {}}
    for a in sorted(temps):
        ref_anys = [c for c in completes if c != a]
        corr = temps[a]['modis'].get('correccio')     # hiverns amb VIIRS (clima_viirs.py)
        per_z = {}
        for z in zones:
            m = mob[(a, z)]
            serie = (temps[a]['modis']['zones'].get(z) or {}).get('total') or []
            if a == actual and not temps[a].get('complet'):   # després de l'últim dia clar la sèrie només repeteix valor
                serie = serie[:dies_clars(temps[a], z)]
            n_dies = len(sense_29f(temps[a], serie))
            codis, pcts, meds = [], [], []
            for d in range(304):
                if d >= n_dies:          # cap classe més enllà de l'últim dia amb dada
                    codis.append('.'); pcts.append(None); meds.append(None); continue
                c, p, md = classe(m[d], [mob[(r, z)][d] for r in ref_anys])
                if c == '4' and corr and corr['des_de'] <= data_temporada(a, d) <= corr['fins']:
                    c = '3'              # VIIRS contra una referència de MODIS: un rècord just no és segur
                codis.append(c); pcts.append(p); meds.append(md)
            cad = ''.join(codis)
            # dies en S1 o pitjor i tirada més llarga
            sec = [c in '1234' for c in cad]
            llarga, act, fi_ll = 0, 0, None
            for d, s in enumerate(sec):
                act = act + 1 if s else 0
                if act > llarga:
                    llarga, fi_ll = act, d
            e = {'classes': cad.rstrip('.'), 'dies_s1': sum(sec), 'tirada_max': llarga}
            if llarga:
                e['tirada_max_dates'] = [data_temporada(a, fi_ll - llarga + 1), data_temporada(a, fi_ll)]
            if a == actual:
                e['mitjana15'] = [arrod(x, 1) for x in m[:n_dies]]
                e['percentil'] = [arrod(x, 0) for x in pcts[:n_dies]]
                e['mediana'] = [arrod(x, 1) for x in meds[:n_dies]]
                ult = max((d for d in range(n_dies) if cad[d] not in '.'), default=None)
                if ult is not None:
                    c = cad[ult]; ini = ult
                    while ini > 0 and cad[ini - 1] == c:
                        ini -= 1
                    av = {'data': data_temporada(a, ult), 'classe': c, 'des_de': data_temporada(a, ini),
                          'dies': ult - ini + 1, 'percentil': arrod(pcts[ult], 0), 'mitjana15': arrod(m[ult], 1),
                          'mediana': arrod(meds[ult], 1)}
                    if c in '1234':
                        s0 = ult
                        while s0 > 0 and cad[s0 - 1] in '1234':
                            s0 -= 1
                        av['sequera_des_de'] = data_temporada(a, s0)
                        av['sequera_dies'] = ult - s0 + 1
                    res['actual'][z] = av
            per_z[z] = e
        res['temporades'][str(a)] = per_z
    tota = [(res['temporades'][str(a)][TOTA]['dies_s1'], a) for a in completes]
    res['mes_seques'] = [a for _, a in sorted(tota, reverse=True)[:5]]
    res['n_referencia'] = {'actual': len([c for c in completes if c != actual]), 'passades': len(completes) - 1}
    return res


# ---------------------------------------------------------------- B
def dia_temp(any_ini, data):
    return (dt.date.fromisoformat(data) - dt.date(any_ini, 10, 1)).days


def grau(resum, zones, completes, actual, temps):
    out = {}
    for z in zones:
        files = []
        for a in completes:
            r = (resum['indicadors'].get(str(a)) or {}).get(z) or {}
            if r.get('t_hivern') is None:
                continue
            files.append((a, r['t_hivern'], r.get('dies_neu'), r.get('sup_max_km2'),
                          dia_temp(a, r['fusio']) if r.get('fusio') else None))
        e = {}
        for k, nom in ((2, 'dies_neu'), (3, 'sup_max_km2'), (4, 'fusio')):
            f = [x for x in files if x[k] is not None]
            reg = ols([x[1] for x in f], [x[k] for x in f], boot=True)
            if reg:
                if nom == 'dies_neu':
                    reg['punts'] = [[x[0], x[1], x[k]] for x in f]
                e[nom] = reg
        # temporada en curs: temperatura de l'hivern fins ara (des de l'1 de desembre) i dies de neu acumulats
        t = temps.get(actual)
        if t:
            tt = [x for i, x in enumerate(((t.get('era5') or {}).get(z) or {}).get('t') or [])
                  if x is not None and data_temporada(actual, i)[5:7] in ('12', '01', '02')]
            v = [x for x in ((t['modis']['zones'].get(z) or {}).get('total') or []) if x is not None]
            e['actual'] = {'temporada': actual, 't_hivern_fins_ara': arrod(sum(tt) / len(tt), 2) if tt else None,
                           'dies_t': len(tt), 'dies_neu_fins_ara': round(sum(v) / 100) if v else None}
        out[z] = e
    return out


# ---------------------------------------------------------------- C
def desembre(temps, zones, completes):
    out = {}
    for z in zones:
        mens = {}
        for a in completes:
            t = temps[a]; ini = dt.date.fromisoformat(t['inici'])
            v = (t['modis']['zones'].get(z) or {}).get('total') or []
            acc = {m: [] for m in MESOS}
            for i, x in enumerate(v):
                mm = (ini + dt.timedelta(days=i)).strftime('%m')
                if mm in acc and x is not None:
                    acc[mm].append(x)
            mens[a] = [sum(acc[m]) / len(acc[m]) if len(acc[m]) >= MIN_DIES_MES else None for m in MESOS]
        mat_r, mat_p, mat_n = [], [], []
        for i in range(len(MESOS)):
            fr, fp, fn = [], [], []
            for j in range(len(MESOS)):
                parells = [(mens[a][i], mens[a][j]) for a in completes if mens[a][i] is not None and mens[a][j] is not None]
                r, p = spearman([x for x, _ in parells], [y for _, y in parells]) if i != j else (1.0, 0.0)
                fr.append(arrod(r, 2)); fp.append(arrod(p, 4)); fn.append(len(parells))
            mat_r.append(fr); mat_p.append(fp); mat_n.append(fn)
        # tercils desembre → abril
        di, ai = MESOS.index('12'), MESOS.index('04')
        anys = [a for a in completes if mens[a][di] is not None and mens[a][ai] is not None]

        def ter(vals):
            q1, q2 = np.quantile(vals, 1 / 3), np.quantile(vals, 2 / 3)
            return {a: ('baix' if x <= q1 else 'alt' if x > q2 else 'mig') for a, x in zip(anys, vals)}
        td = ter([mens[a][di] for a in anys]); ta = ter([mens[a][ai] for a in anys])
        trans = {f: {c: [a for a in anys if td[a] == f and ta[a] == c] for c in ('baix', 'mig', 'alt')}
                 for f in ('baix', 'mig', 'alt')}
        r_da, p_da = mat_r[di][ai], mat_p[di][ai]
        baixos = trans['baix']; nb = sum(len(x) for x in baixos.values())
        if r_da is not None and p_da is not None and p_da < 0.05 and r_da > 0:
            frase = ('Aquí el desembre sí que dona pistes: els desembres amb poca neu solen anar seguits d\'abrils '
                     'amb poca neu (correlació de Spearman %s, p = %s).' % (fmt(r_da), fmt(p_da, 3)))
            mana = True
        else:
            nb_b, nb_a = len(baixos['baix']), len(baixos['alt'])
            frase = ('El desembre no mana: de %d desembres amb poca neu, %s%d %s amb un abril pobre i %d '
                     'amb un abril dels més nevats.' % (nb, 'només ' if nb_b <= nb / 3 else '', nb_b, 'va acabar' if nb_b == 1 else 'van acabar', nb_a))
            mana = False
        # Mes (novembre-març) que més s'assembla a l'abril, si la correlació és positiva i significativa
        cand = [(mat_r[i][ai], mat_p[i][ai], NOM_MES[i]) for i in range(ai)
                if mat_r[i][ai] is not None and mat_p[i][ai] is not None and mat_p[i][ai] < 0.05 and mat_r[i][ai] > 0]
        millor = max(cand) if cand else None
        out[z] = {'mesos': NOM_MES, 'r': mat_r, 'p': mat_p, 'n': mat_n,
                  'mensual': {str(a): [arrod(x, 1) for x in mens[a]] for a in completes},
                  'desembre_abril': {'r': r_da, 'p': p_da, 'n': len(anys), 'prediu': mana},
                  'tercils': {f: {c: len(v) for c, v in d.items()} for f, d in trans.items()},
                  'tercils_anys': {f: {c: v for c, v in d.items()} for f, d in trans.items()},
                  'frase': frase,
                  'millor_abril': {'mes': millor[2], 'r': millor[0], 'p': millor[1]} if millor else None}
    return out


def fmt(x, n=2):
    return ('%.*f' % (n, x)).replace('-', '−').replace('.', ',')


# ---------------------------------------------------------------- D
def temporada_de(data):
    d = dt.date.fromisoformat(data)
    return d.year if d.month >= 8 else d.year - 1


def nevades(serie, z, soroll, temps):
    s = (soroll.get(z) or {}).get('p90_km2')
    if not s:
        return []
    dies = [d for d in serie['dies'] if (d['zones'].get(z) or {}).get('neu_est_ha') is not None
            and ((d['zones'][z].get('pct_sense_dades') is None) or d['zones'][z]['pct_sense_dades'] <= EPISODI_MAX_NUVOLS)]
    out = []
    for a, b in zip(dies, dies[1:]):
        if temporada_de(a['data']) != temporada_de(b['data']):
            continue
        t = temps.get(temporada_de(a['data']))
        if not t:
            continue
        neu = ((t.get('era5') or {}).get(z) or {}).get('neu') or []
        ini = dt.date.fromisoformat(t['inici'])
        dv = (b['zones'][z]['neu_est_ha'] - a['zones'][z]['neu_est_ha']) / 100
        if dv < s:
            continue
        i0 = (dt.date.fromisoformat(a['data']) - ini).days + 1
        i1 = (dt.date.fromisoformat(b['data']) - ini).days
        mx, dmx = 0, None
        for i in range(max(0, i0), min(len(neu) - 1, i1) + 1):
            if neu[i] is not None and neu[i] > mx:
                mx, dmx = neu[i], i
        if mx >= EPISODI_ERA5_MM:
            out.append((ini + dt.timedelta(days=dmx)).isoformat())
    return sorted(out)


def dif_sn(zz):
    if not zz or zz.get('r2') is None or zz['r2'] < R2_MIN:
        return None
    o = zz.get('orient') or {}
    s, n = (o.get('S') or {}).get('cota'), (o.get('N') or {}).get('cota')
    return None if s is None or n is None else s - n


def solana(serie, zones, soroll, temps, viirs):
    out = {}
    for z in zones:
        punts = [(d['data'], dif_sn(d['zones'].get(z))) for d in serie['dies']]
        punts = [(a, x) for a, x in punts if x is not None]
        if len(punts) < 10:
            out[z] = {'n': len(punts)}
            continue
        vals = np.array([x for _, x in punts], float)
        e = {'n': len(punts), 'mediana': int(round(np.median(vals))),
             'p10': int(round(np.percentile(vals, 10))), 'p90': int(round(np.percentile(vals, 90)))}
        ult = punts[-1]
        e['ultima'] = {'data': ult[0], 'valor': int(ult[1]),
                       'percentil': int(round(100 * float((vals < ult[1]).sum() + 0.5 * (vals == ult[1]).sum()) / len(vals)))}
        nev = nevades(serie, z, soroll, temps)
        xs, ys = [], []
        for a, x in punts:
            ant = [n for n in nev if n <= a and temporada_de(n) == temporada_de(a)]
            if ant:
                xs.append((dt.date.fromisoformat(a) - dt.date.fromisoformat(ant[-1])).days); ys.append(x)
        r, p = spearman(xs, ys)
        e['dies_sense_nevar'] = {'n': len(xs), 'rho': arrod(r, 2), 'p': arrod(p, 4),
                                 'significatiu': bool(p is not None and p < 0.05)}
        if nev:
            darrera = [n for n in nev if n <= ult[0]]
            if darrera:
                e['ultima']['dies_sense_nevar'] = (dt.date.fromisoformat(ult[0]) - dt.date.fromisoformat(darrera[-1])).days
        out[z] = e
    # VIIRS (BETA): dia més recent amb N i S
    for d in reversed((viirs or {}).get('dies') or []):
        if d.get('dubtos'):
            continue
        fet = False
        for z in zones:
            x = dif_sn((d.get('zones') or {}).get(z))
            if x is not None and z in out and 'viirs' not in out[z]:
                out[z]['viirs'] = {'data': d['data'], 'valor': int(x)}; fet = True
        if fet:
            break
    return out


def main():
    resum = llegeix('dades', 'clima', 'resum.json')
    serie = llegeix('dades', 'serie.json')
    try:
        viirs = llegeix('dades', 'modis_diari.json')
    except (OSError, ValueError):
        viirs = None
    soroll = llegeix('dades', 'validacio_productes.json')['soroll_superficie']['zones']
    temps = carrega_temporades()
    zones = resum['zones']
    completes = sorted(a for a, t in temps.items() if t.get('complet'))
    actual = max(temps)
    out = {
        'actualitzat': max(resum.get('actualitzat') or '', serie.get('actualitzat') or ''),   # determinista: només canvia si canvien les dades
        'font': 'MODIS i ERA5-Land (context, des del 2000) · Sentinel-2 (solana-obaga) · VIIRS (BETA)',
        'metode': 'scripts/indicadors_neu.py (docstring) i com-funciona.html#indicadors',
        'zones': zones, 'temporades_completes': completes, 'temporada_actual': actual,
        'parametres': {'finestra_dies': 2 * FINESTRA + 1, 'min_dies': MIN_DIES, 'min_mediana_pct': MIN_MEDIANA,
                       'classes': {'n': 'normal (≥ p30)', '0': 'una mica sec (< p30)', '1': 'sequera moderada (< p20)',
                                   '2': 'sequera severa (< p10)', '3': 'sequera extrema (< p5)',
                                   '4': 'rècord (per sota de totes)', '-': 'sense temporada (mediana < 10 %)',
                                   '.': 'sense dada'},
                       'bootstrap': BOOT, 'llavor': LLAVOR, 'min_dies_mes': MIN_DIES_MES, 'r2_min': R2_MIN},
        'referencia_sequera': 'Huning, L. S. i AghaKouchak, A. (2020). Global snow drought hot spots and '
                              'characteristics. PNAS 117(33): 19753-19759. doi:10.1073/pnas.1915921117',
        'sequera': sequera(temps, zones, completes, actual),
        'grau': grau(resum, zones, completes, actual, temps),
        'desembre': desembre(temps, zones, completes),
        'solana': solana(serie, zones, soroll, temps, viirs),
    }
    with open(SORTIDA, 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    print('Escrit', os.path.relpath(SORTIDA, ARREL), '(%d kB)' % (os.path.getsize(SORTIDA) // 1024))


if __name__ == '__main__':
    main()
