"""Precipitació i temperatura diàries de tot l'àmbit (les set zones, Andorra i el vessant francès) per al mapa diari de neu.

Són mesures d'estacions repartides pel territori: ni previsions ni reanàlisi. No fa servir Earth Engine ni el gruix de neu.

    python3 qualitat/meteo/meteo.py baixa DIR 2026-11-15 2026-12-22      baixa les lectures a DIR
    python3 qualitat/meteo/meteo.py model DIR                            escriu model.json (mitjana de cada pluviòmetre)
    python3 qualitat/meteo/meteo.py estacions DIR LLISTA.csv SORTIDA.csv cada estació, sense les seves lectures (per validar)
    python3 qualitat/meteo/meteo.py graella DIR SORTIDA.npz 2026-12-18 2026-12-22
    python3 qualitat/meteo/meteo.py diari SORTIDA 10                     els últims dies tancats, un fitxer per dia (.github/workflows/meteo-diari.yml)

Dia D = de les 12 h UTC de D-1 a les 12 h UTC de D. Una hora sense lectura no és mai un zero.

FONTS (totes tres amb llicència oberta; cal citar-les):
- XEMA, Servei Meteorològic de Catalunya (dades obertes de la Generalitat, conjunt nzvn-apee). Mitges hores; l'hora és la d'inici.
- Météo-France, dades horàries (Etalab 2.0). L'hora és la de final. El fitxer de l'any en curs canvia de nom cada gener: es busca.
- Servei Meteorològic Nacional d'Andorra (dades obertes).

MÈTODE
- Temperatura, hora a hora: recta amb l'altitud ajustada amb les estacions de 900 m o més, amb pes segons la distància (15 km) i el
  desnivell (600 m). El gradient s'encongeix una mica cap a -5,5 °C/km.
- Precipitació: P del dia = mitjana del lloc x anomalia del dia. L'anomalia (P / mitjana de l'estació) es reparteix amb pes segons la
  distància (10 km) i el desnivell (1.000 m). La mitjana del lloc surt d'una recta del logaritme amb l'altitud (40 km), topada a 2.600 m.
- P_corr: la mateixa P dividida per la captació de Kochendorfer et al. 2017 (HESS 21, 3525, eq. 3, pantalla simple, vent a 10 m). És el
  límit alt. Per què no és la P de referència: vegeu README.md.
- f_neu: part que cau com a neu, hora a hora: 1 a 0 °C o menys, 0 a 2 °C o més, lineal entremig.
"""
import gzip
import html
import http.client
import json
import os
import re
import sys
import tempfile
import time
import urllib.parse
import urllib.request
import warnings
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from datetime import date, timedelta

import numpy as np
import pandas as pd

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.append(os.path.join(AQUI, '..', '..', 'scripts'))
from altitud_xema import corregeix  # noqa: E402

SOCRATA = 'https://analisi.transparenciacatalunya.cat/resource/'
MF = 'https://meteofrance.s3.sbg.io.cloud.ovh.net/'
AGENT = {'User-Agent': 'Mozilla/5.0 (compatible; open-data-reader)'}
DEPARTAMENTS = ('09', '11', '31', '65', '66')
MARC = (41.8, 43.2, -0.2, 3.1)                       # latitud i longitud de les estacions que hi entren
VARS_XEMA = {35: 'rr', 32: 't', 30: 'v10', 48: 'v6', 46: 'v2'}
# Estacions automàtiques d'Andorra amb precipitació, temperatura o vent (fitxes de meteo.ad): nom, altitud, latitud, longitud
ANDORRA = {
    '99130001': ('FEDA Central', 1135, 42.5156, 1.5536), '99130002': ('Engolasters', 1638, 42.5168, 1.5654),
    '99130004': ('Ransol', 1641, 42.5787, 1.6394), '99130005': ('Roc St. Pere', 1113, 42.5127, 1.5327),
    '99130006': ('Envalira', 2510, 42.5333, 1.7146), '99130007': ('Les Salines', 1445, 42.6107, 1.5382),
    '99130008': ('La Comella', 1225, 42.4967, 1.5228), '99130009': ('Borda Vidal', 864, 42.4357, 1.4739),
    '99130010': ('Perafita', 2402, 42.4689, 1.5837), '99130011': ('Aixàs', 1538, 42.4837, 1.4771),
    '99130012': ('Bony de les Neres', 2080, 42.5494, 1.5717), '99130013': ("Les Fonts d'Arinsal", 2681, 42.5992, 1.4773),
    '99130014': ('Sorteny', 2271, 42.6117, 1.5710), '99130016': ('La Margineda', 950, 42.4850, 1.4936),
    '99130019': ('Tossa Espiolets', 2446, 42.5587, 1.6573), '99130020': ('Grau Roig', 2090, 42.5488, 1.6980),
    '99130021': ('Fontverd', 1880, 42.4914, 1.5947), '99130022': ('Coll Ordino', 1901, 42.5564, 1.5686),
    '99130023': ('La Solana', 2470, 42.5789, 1.7509), '99130024': ('Caborreu', 2250, 42.4349, 1.5471),
    '99130025': ('Coll Pa', 2280, 42.5127, 1.4760), '99130026': ('Setúria', 1900, 42.5470, 1.4438),
    '99130027': ('Envalira Antenes', 2510, 42.5330, 1.7168)}
# Pluviòmetres que no hi entren. A les quatre primeres, amb neu i vent recullen entre el 2 i el 30 % del que toca pels veïns
FORA_P = ('99130006', '99130027', '99130019', '65059001', 'ZD')
FORA_T = ('99130021', '99130006')                    # Fontverd: fons de vall, 2 °C més freda que l'entorn; Envalira: repetida
FRED = {'99130002': 0, '99130020': 0, 'Z2': 5}       # amb T < 0 °C i aquest vent mitjà o més (m/s), recullen la meitat o menys
L_T, H_T, B0, K_T, ZMIN = 15., 600., -5.5, .1, 900   # temperatura: km, m, °C/km, encongiment, altitud mínima
L_P, H_P, L_M, H_M, G0, K_P, ZMAX = 10., 1000., 40., 1500., .35, 1., 2600.   # precipitació
LA, LO = np.round(np.arange(42.99, 42, -.02), 2), np.round(np.arange(.41, 2.7, .02), 2)            # graella de sortida
LA4, LO4 = np.arange(42.98, 42.0, -.04), np.arange(.42, 2.7, .04)                                  # la de càlcul, hora a hora


# ---------------------------------------------------------------- baixada

TALLS = (OSError, http.client.HTTPException)       # IncompleteRead, una resposta tallada, no és un OSError


def obre(url, intents=5, espera=300):
    for i in range(intents):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=espera) as f:
                return f.read()
        except TALLS:
            if i == intents - 1:
                raise
            time.sleep(3 * 2 ** i)


def desa(cami, dades):
    with open(cami + '.part', 'wb') as f:
        f.write(dades)
    os.replace(cami + '.part', cami)


def socrata(conjunt, **q):
    return obre(SOCRATA + conjunt + '?' + urllib.parse.urlencode({'$' + k: v for k, v in q.items()}))


def baixa(dir_, d0, d1):
    """Lectures dels dies d0 a d1. Per tancar el primer dia cal l'anterior, i ja s'hi afegeix."""
    os.makedirs(dir_, exist_ok=True)
    d0 -= timedelta(1)
    e = [x for x in corregeix(json.loads(socrata('yqwd-vj5e.json', limit=2000)))
         if MARC[0] <= float(x['latitud']) <= MARC[1] and .1 <= float(x['longitud']) <= 3.0 and x.get('data_fi', '9999') > str(d0)]
    desa(f'{dir_}/xema_est.json', json.dumps(e).encode())
    codis = ','.join("'%s'" % x['codi_estacio'] for x in e)

    def setmana(d):
        f = min(d + timedelta(7), d1 + timedelta(1))
        b = socrata('nzvn-apee.csv', select='codi_estacio,codi_variable,data_lectura,valor_lectura,codi_estat', limit=3000000,
                    where=f"data_lectura>='{d}T00:00:00' AND data_lectura<'{f}T00:00:00' AND codi_variable in "
                          f"({','.join(repr(str(v)) for v in VARS_XEMA)}) AND codi_estacio in ({codis})")
        desa(f'{dir_}/xema_{d}.csv.gz', gzip.compress(b, 3))
    with ThreadPoolExecutor(4) as ex:
        list(ex.map(setmana, [d0 + timedelta(i) for i in range(0, (d1 - d0).days + 1, 7)]))

    def franca(dep):
        claus = re.findall(r'<Key>([^<]+)</Key>', obre(MF + f'?list-type=2&prefix=data/synchro_ftp/BASE/HOR/H_{dep}_').decode())
        for c in claus:
            a = re.search(r'(\d{4})-(\d{4})\.csv\.gz$', c)
            if a and int(a[1]) <= d1.year and int(a[2]) >= d0.year:
                desa(f'{dir_}/mf_{dep}_{a[1]}.csv.gz', obre(MF + c))
    with ThreadPoolExecutor(3) as ex:
        list(ex.map(franca, DEPARTAMENTS))

    def andorra(a):
        codi, x, y = a
        q = [('estacio', codi), ('dia_desde', x.day), ('mes_desde', x.month), ('any_desde', x.year), ('mesura', 1), ('dia_hasta', y.day),
             ('mes_hasta', y.month), ('any_hasta', y.year)] + [('dades', n) for n in ('prec', 'temp', 'vel_vent_mitj10min', 'hum')]
        try:
            desa(f'{dir_}/ad_{codi}_{x}.html.gz', gzip.compress(obre('https://www.meteo.ad/climatologia/list2?' + urllib.parse.urlencode(q), 3, 60), 3))
        except TALLS as err:                       # sense Andorra el càlcul continua: les altres dues xarxes l'envolten
            print(f'Andorra {codi} {x}: {err}')
    trams = []
    x = d0
    while x <= d1:
        y = min((x.replace(day=1) + timedelta(32)).replace(day=1) - timedelta(1), d1)
        trams.append((x, y))
        x = y + timedelta(1)
    with ThreadPoolExecutor(3) as ex:
        list(ex.map(andorra, [(c, *t) for t in trams for c in ANDORRA]))


# ---------------------------------------------------------------- lectura, a hores acabades (UTC)

def _xema(p):
    d = pd.read_csv(p, dtype={'codi_estat': str})
    d = d[(d.codi_estat != 'N') & d.codi_variable.isin(VARS_XEMA)]
    d['h'] = pd.to_datetime(d.data_lectura).dt.floor('h') + pd.Timedelta('1h')
    return d.drop_duplicates(['codi_estacio', 'codi_variable', 'data_lectura'])[['codi_estacio', 'codi_variable', 'h', 'valor_lectura']]


def _franca(p):
    d = pd.read_csv(p, sep=';', usecols=['NUM_POSTE', 'NOM_USUEL', 'LAT', 'LON', 'ALTI', 'AAAAMMJJHH', 'RR1', 'T', 'FF'], dtype={'NUM_POSTE': str})
    d = d[d.LAT.between(MARC[0], MARC[1]) & d.LON.between(MARC[2], MARC[3])]
    return d.assign(codi=d.NUM_POSTE.str.strip().str.zfill(8), h=pd.to_datetime(d.AAAAMMJJHH.astype(str), format='%Y%m%d%H'))


NOMS_AD = {'Temperatura (ºC)': 't', 'Precipitació (mm)': 'rr', 'Velocitat del vent (m/s)': 'ff'}


def _andorra(p):
    s = gzip.open(p, 'rt', encoding='utf-8', errors='replace').read()
    files, cap = [], None
    for tr in s.split('<tr')[1:]:
        c = [re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', x))).strip() for x in re.findall(r'<t[dh][^>]*>(.*?)</t[dh]>', tr, re.S)]
        if c and c[0].startswith('Data'):
            cap = {i: NOMS_AD[x] for i, x in enumerate(c) if x in NOMS_AD}
        elif cap and len(c) > max(cap) and re.match(r'\d\d/\d\d/\d{4}', c[0]):
            files.append([c[0] + ' ' + c[2]] + [c[i].replace(',', '.') for i in cap])
    if not files:
        return None
    d = pd.DataFrame(files, columns=['h', *cap.values()])
    d['h'] = pd.to_datetime(d.h, format='%d/%m/%Y %H:%M', errors='coerce')
    for k in cap.values():
        d[k] = pd.to_numeric(d[k], errors='coerce')
    return d.assign(codi=os.path.basename(p).split('_')[1]).dropna(subset='h')


def llegeix(dir_):
    """Estacions i matrius hora x estació: precipitació (mm), temperatura (°C) i vent a 10 m (m/s)."""
    fitxers = sorted(os.listdir(dir_))
    un = lambda pre: [f'{dir_}/{f}' for f in fitxers if f.startswith(pre) and f.endswith('.gz')]
    with ProcessPoolExecutor(4) as ex:
        x, f, a = ([q for q in ex.map(g, un(p)) if q is not None] for g, p in ((_xema, 'xema_'), (_franca, 'mf_'), (_andorra, 'ad_')))
    x, f = pd.concat(x), pd.concat(f).drop_duplicates(['h', 'codi'])
    a = pd.concat(a).drop_duplicates(['h', 'codi']) if a else pd.DataFrame(columns=['h', 'codi', 't', 'rr', 'ff'])
    g = x.groupby(['codi_variable', 'h', 'codi_estacio']).valor_lectura.agg(['sum', 'mean', 'count'])
    X = {}
    for v, nom in VARS_XEMA.items():
        if v in g.index.get_level_values(0):
            q = g.loc[v]
            X[nom] = (q['sum'].where(q['count'] >= 2) if nom == 'rr' else q['mean']).unstack()   # l'hora de pluja vol les dues mitges hores
    vent = None
    for nom, h in (('v10', 10.), ('v6', 6.), ('v2', 2.)):
        if nom in X:
            y = X[nom] * np.log(10 / .03) / np.log(h / .03)
            vent = y if vent is None else vent.combine_first(y)
    F = {k: f.set_index(['h', 'codi'])[c].unstack() for k, c in (('rr', 'RR1'), ('t', 'T'), ('ff', 'FF'))}
    A = {k: a.set_index(['h', 'codi'])[k].unstack() for k in ('rr', 't', 'ff')}
    ix = pd.date_range(X['rr'].index.min(), X['rr'].index.max(), freq='h')
    H = {k: pd.concat([q, F[k], A[k]], axis=1, sort=True).reindex(ix).dropna(axis=1, how='all').astype('float32')
         for k, q in (('rr', X['rr']), ('t', X['t']), ('ff', vent))}
    R = [(e['codi_estacio'], e['nom_estacio'], float(e['altitud']), float(e['latitud']), float(e['longitud'])) for e in json.load(open(f'{dir_}/xema_est.json'))]
    R += [(q.codi, q.NOM_USUEL, float(q.ALTI), q.LAT, q.LON) for q in f.drop_duplicates('codi', keep='last').itertuples()]
    R += [(c, *v) for c, v in ANDORRA.items()]
    S = pd.DataFrame(R, columns=['codi', 'nom', 'alt', 'lat', 'lon']).drop_duplicates('codi').set_index('codi')
    t = H['t'].where((H['t'] > -32) & (H['t'] < 42))
    H['t'] = t.where((t - t.rolling(3, center=True, min_periods=2).median()).abs() < 8)
    # Anemòmetre glaçat: quatre hores seguides a zero o més
    v = H['ff'].where((H['ff'] >= 0) & (H['ff'] < 60))
    z = (v < .05).rolling(4, min_periods=4).sum() >= 4
    for i in (1, 2, 3):
        z |= z.shift(-1, fill_value=False)
    H['ff'] = v.where(~z)
    return S, H


# ---------------------------------------------------------------- repartiment

def dia(ix):
    return (ix + pd.Timedelta('11h')).floor('D')


def km(la, lo, LA_, LO_):
    return np.hypot(np.subtract.outer(la, LA_) * 111.2, np.subtract.outer(lo, LO_) * 111.32 * np.cos(np.radians(42.5)))


def veta(S, o, codis):
    """Estacions amagades a cada objectiu: ella mateixa i les de menys d'1 km i 100 m de desnivell."""
    return ((km(o[0], o[1], S.lat.values, S.lon.values) < 1) & (np.abs(np.subtract.outer(o[2], S.alt.values)) < 100)) \
        | np.equal.outer(np.asarray(codis), S.index.values)


def espai(X, w):
    """X temps x estació (amb buits), w objectiu x estació: mitjana ponderada temps x objectiu."""
    M = np.isfinite(X)
    n = M @ w.T
    return np.where(n > 1e-6, (np.where(M, X, 0).astype('float64') @ w.T) / np.maximum(n, 1e-9), np.nan)


def temperatura(T, S, o, vet=None, zmin=ZMIN):
    """T hora x estació a cada objectiu, i el gradient en °C per 1.000 m."""
    M, zs = np.isfinite(T), S.alt.values / 1000
    X = np.where(M, T, 0).astype('float64')
    W = np.exp(-km(o[0], o[1], S.lat.values, S.lon.values) / L_T) * np.exp(-np.abs(np.subtract.outer(o[2], S.alt.values)) / H_T)
    W = W * (S.alt.values >= zmin) * ~np.isin(S.index, FORA_T)
    if vet is not None:
        W = W * ~vet
    R, G = np.empty((len(T), len(o[0])), 'float32'), np.empty((len(T), len(o[0])), 'float32')
    with np.errstate(all='ignore'):
        for j, w in enumerate(W):
            s = M @ w
            mz, mt = (M @ (w * zs)) / s, (X @ w) / s
            b = ((X @ (w * zs)) / s - mz * mt + .1 * K_T * B0) / ((M @ (w * zs * zs)) / s - mz ** 2 + .1 * K_T)
            G[:, j] = np.clip(b, -9.8, 5)
            R[:, j] = mt + G[:, j] * (o[2][j] / 1000 - mz)
    return R, G


def diaria(rr):
    g = rr.groupby(dia(rr.index))
    return g.sum().where(g.count() >= 21)


def mitjanes(P, S):
    """Mitjana diària de cada pluviòmetre, comparable encara que no hagin mesurat els mateixos dies."""
    ok, m = np.isfinite(P), np.nanmean(P, 0)
    W = np.exp(-km(S.lat.values, S.lon.values, S.lat.values, S.lon.values) / 30)
    np.fill_diagonal(W, 0)
    for _ in range(6):
        F = espai(P / m, W)
        k = ok & np.isfinite(F)
        m = np.where(k, P, 0).sum(0) / np.maximum(np.where(k, F, 0).sum(0), 1e-6)
    return m


def mitjana_lloc(m, S, o, vet):
    """Mitjana diària a cada objectiu i canvi relatiu per 1.000 m (del logaritme)."""
    y, zs, z = np.log(m), np.minimum(S.alt.values, ZMAX) / 1000, np.minimum(o[2], ZMAX) / 1000
    W = np.exp(-km(o[0], o[1], S.lat.values, S.lon.values) / L_M) * ~vet * np.exp(-np.abs(np.subtract.outer(z, zs)) * 1000 / H_M)
    s = W.sum(1)
    mz, my = W @ zs / s, W @ y / s
    b = (W @ (zs * y) / s - mz * my + .1 * K_P * G0) / (W @ zs ** 2 / s - mz ** 2 + .1 * K_P)
    return np.exp(my + b * (z - mz)), b


def pes_pluja(S, o, vet):
    return np.exp(-km(o[0], o[1], S.lat.values, S.lon.values) / L_P) * np.exp(-np.abs(np.subtract.outer(o[2], S.alt.values)) / H_P) * ~vet


def objectius(S):
    return S.lat.values, S.lon.values, S.alt.values.astype(float)


def neteja(rr, S, m=None):
    """Treu els pluviòmetres encallats (10 o 30 dies amb menys del 8 % del que toca pels veïns) i els pics impossibles."""
    rr = rr.where((rr >= 0) & (rr <= 80))
    W = np.exp(-km(S.lat.values, S.lon.values, S.lat.values, S.lon.values) / 20)
    np.fill_diagonal(W, 0)
    P = diaria(rr)
    # Primer, els que fa un mes que no marquen res mentre els veïns en sumen 40 mm: a Andorra, «0» també vol dir sense dada
    # (hiverns sencers abans del 2020), i si es queden falsegen la mitjana amb què es comparen tots
    V = pd.DataFrame(espai(P.values, W), P.index, P.columns).where(P.notna(), 0).fillna(0)
    b = (P.fillna(0).rolling(30).sum() < 2) & (V.rolling(30).sum() > 40)
    mort = b.copy()
    for i in range(30):
        mort |= b.shift(-i, fill_value=False)
    mort &= P.notna()
    rr = rr.mask(mort.reindex(dia(rr.index)).fillna(False).astype(bool).values)
    P = P.mask(mort)
    if m is None:                                    # hiverns sencers amb menys del 35 % del que toca pel lloc: el pluviòmetre no anava bé
        hivern = P.index.year - (P.index.month < 9)
        o, cap = objectius(S), np.eye(len(S), dtype=bool)
        for _ in range(3):
            m = mitjanes(P.values, S)
            k = np.isfinite(m) & (m > 0)
            lloc = np.full(len(S), np.nan)
            lloc[k] = mitjana_lloc(m[k], S[k], tuple(q[k] for q in o), cap[k][:, k])[0]
            toca = pd.DataFrame(espai(P.values[:, k] / m[k], W[:, k]) * lloc[:, None].T, P.index, P.columns).where(P.notna())
            r = P.where(toca.notna()).groupby(hivern).sum() / toca.groupby(hivern).sum()
            dolents = (r < .35).reindex(hivern).values
            mort |= dolents & P.notna()
            P = P.mask(dolents)
        rr = rr.mask(mort.reindex(dia(rr.index)).fillna(False).astype(bool).values)
        S, P, W = S[P.count() >= 100], P.loc[:, P.count() >= 100], W[np.ix_(P.count() >= 100, P.count() >= 100)]
        rr, mort = rr[P.columns], mort[P.columns]
        m = mitjanes(P.values, S)
    F = pd.DataFrame(espai(P.values / m, W) * m, P.index, P.columns)
    ok = P.notna()
    mal = (P > 40) & (P > 10 * (F + 1))
    for n, minim in ((10, 15), (30, 25)):
        so, se = P.fillna(0).rolling(n).sum(), F.where(ok, 0).fillna(0).rolling(n).sum()
        b = (se > minim) & (so < .08 * se)
        for i in range(n):
            mal |= b.shift(-i, fill_value=False)
    mal &= ok
    return rr.mask(mal.reindex(dia(rr.index)).fillna(False).astype(bool).values), mal.sum() + mort.sum()


def neteja_t(t, S):
    """Treu els termòmetres de 1.800 m o més que es desvien dels veïns més de 2,5 °C durant quinze dies (mediana). Més avall, les inversions en farien treure de bons."""
    alts = S.index[S.alt >= 1800]
    o = objectius(S.loc[alts])
    q = t.iloc[::6]
    r = q[alts] - temperatura(q.values, S, o, veta(S, o, alts))[0]
    mal = r.rolling('15D', min_periods=20).median().abs() > 2.5
    for i in range(15):                              # la mediana mira enrere: també es treuen els dies que la fan sortir del marge
        mal |= mal.shift(-4, fill_value=False)
    mal = mal.reindex(t.index, method='ffill').fillna(False).astype(bool)
    n = mal.sum() // 24
    return t.assign(**{c: t[c].mask(mal[c]) for c in alts}), n[n > 0]


def captacio(T, U):
    """Part de la precipitació que recull un pluviòmetre amb pantalla simple (Kochendorfer et al. 2017, eq. 3, vent a 10 m, fins a 9 m/s)."""
    return np.minimum(np.where(T > 2, 1, np.exp(-.0281 * np.minimum(U, 9) * (1 - np.arctan(1.628 * T) + .837))), 1)


def prepara(S, H, model=None):
    """Neteja, treu els pluviòmetres que no recullen amb fred i calcula la P corregida. Torna l'estat que fan servir totes les sortides."""
    minim = 1000 if model is None else 48
    St = S.loc[[c for c in H['t'] if c in S.index and H['t'][c].count() > minim]]
    t, trets_t = neteja_t(H['t'][St.index], St)
    if model is None:
        c = [c for c in H['rr'] if c in S.index and H['rr'][c].count() > 4000 and (H['rr'][c] > 0).any() and c not in FORA_P]
    else:
        c = [c for c in H['rr'] if c in S.index and c in model['p'] and H['rr'][c].count() > 48]
    Sp = S.loc[c]
    mod = lambda k: None if model is None else np.array([model[k][i] for i in c])
    rr, trets = neteja(H['rr'][c], Sp, mod('p'))
    c = list(rr.columns)
    Sp = Sp.loc[c]
    o = objectius(Sp)
    T = pd.DataFrame(temperatura(t.values, St, o, zmin=0)[0], rr.index, c)
    # Vent a cada pluviòmetre: el propi o, si falta, el dels veïns a escala
    ff = H['ff'][[i for i in H['ff'] if i in S.index and H['ff'][i].count() > minim]]
    mv = ff.mean() if model is None else pd.Series(model['v']).reindex(ff.columns)
    ff, mv = ff.loc[:, mv.notna()], mv.dropna()
    Sv = S.loc[ff.columns]
    w = np.exp(-km(o[0], o[1], Sv.lat.values, Sv.lon.values) / 20) * np.exp(-np.abs(np.subtract.outer(o[2], Sv.alt.values)) / 500)
    mi = pd.Series(espai(mv.values[None], w)[0], c)
    mi.update(mv)
    U = pd.DataFrame(espai(ff.values / mv.values, w), rr.index, c) * mi
    propi = [i for i in c if i in ff]
    U[propi] = ff[propi].fillna(U[propi])
    d = dia(rr.index)
    for i, llindar in FRED.items():
        if i in c:
            mal = (T[i].groupby(d).transform('mean') < 0) & (U[i].groupby(d).transform('mean') >= llindar)
            rr[i] = rr[i].mask(mal)
    corr = rr / captacio(T.values, U.fillna(U.mean()).values)
    e = {'S': S, 'St': St, 'Sp': Sp, 't': t, 'rr': {'P': rr, 'P_corr': corr}, 'trets': trets, 'trets_t': trets_t}
    e['m'] = {k: mitjanes(diaria(r).values, Sp) if model is None else mod(q) for (k, r), q in zip(e['rr'].items(), ('p', 'pc'))}
    e['v'] = mv
    return e


# ---------------------------------------------------------------- sortides

def _tram(a):
    """Un paquet d'hores: temperatura i fase de cada dia a cada objectiu."""
    T, RR, kd, n, St, vt, m, F, w, o = a
    Th, G = temperatura(T, St, o, vt)
    Ph = np.nan_to_num(espai(RR / m, w) * F)
    R = []
    for k in range(n):
        i = kd == k
        t, p, s = Th[i], Ph[i], Ph[i].sum(0)
        with np.errstate(all='ignore'):
            q = np.where(s >= .1, 1 / s, np.nan)
            R.append((t.mean(0), t.min(0), t.max(0), G[i].mean(0), (p * t).sum(0) * q, (p * np.clip((2 - t) / 2, 0, 1)).sum(0) * q, i.sum()))
    return R


def temps_i_fase(e, D, o, vt, vp):
    ix = e['t'].index
    kd = D.get_indexer(dia(ix))
    F, _ = mitjana_lloc(e['m']['P'], e['Sp'], o, vp)
    w, T, RR = pes_pluja(e['Sp'], o, vp), e['t'].values, e['rr']['P'].values
    A = []
    for p in np.array_split(np.arange(len(D)), max(1, min(16, len(D) // 5))):
        i = (kd >= p[0]) & (kd <= p[-1])
        A.append((T[i], RR[i], kd[i] - p[0], len(p), e['St'], vt, e['m']['P'], F, w, o))
    with ProcessPoolExecutor(min(4, len(A))) as ex:
        R = [x for q in ex.map(_tram, A) for x in q]
    ple = np.array([x[6] for x in R]) >= 21
    return {k: np.where(ple[:, None], np.array([x[j] for x in R]), np.nan) for j, k in enumerate(('T', 'Tmin', 'Tmax', 'grad_t', 'Tp', 'f_neu'))}


def pluja(e, D, o, vp, nom):
    P, m = diaria(e['rr'][nom]).reindex(D).values, e['m'][nom]
    F, b = mitjana_lloc(m, e['Sp'], o, vp)
    return espai(P / m, pes_pluja(e['Sp'], o, vp)) * F, b


def estacions(e, llista, sortida, d0=None, d1=None):
    O = pd.read_csv(llista, dtype={'codi': str}).set_index('codi')
    o = (O.lat.values, O.lon.values, O.alt_m.values.astype(float))
    vt, vp = veta(e['St'], o, O.index), veta(e['Sp'], o, O.index)
    D = dies(e, d0, d1)
    R = {k: pluja(e, D, o, vp, k)[0] for k in ('P', 'P_corr')}
    R.update(temps_i_fase(e, D, o, vt, vp))
    for k in ('Tp', 'f_neu'):
        R[k] = np.where(R['P'] >= .1, R[k], np.nan)
    X = pd.concat([pd.DataFrame({'dia': D.strftime('%Y-%m-%d'), 'codi': c, **{k: R[k][:, j] for k in ('P', 'P_corr', 'T', 'Tmin', 'Tmax', 'Tp', 'f_neu')}})
                   for j, c in enumerate(O.index)])
    X = X.dropna(subset=['P', 'T'], how='all').round(2)
    X.to_csv(sortida, index=False)
    return X


def dies(e, d0=None, d1=None):
    """Dies tancats que hi ha a les dades: l'últim ha de tenir totes les hores fins a les 12 UTC."""
    ix = e['t'].index
    D = pd.DatetimeIndex(np.unique(dia(ix)))
    n = pd.Series(1, ix).groupby(dia(ix)).sum()
    D = D[(n.reindex(D).values == 24) & ~D.month.isin([7, 8])]
    return D[(D >= pd.Timestamp(d0 or D[0])) & (D <= pd.Timestamp(d1 or D[-1]))]


def bilineal(X):
    y, x = np.clip((LA4[0] - LA) / .04, 0, len(LA4) - 1), np.clip((LO - LO4[0]) / .04, 0, len(LO4) - 1)
    X = X.reshape(len(X), len(LA4), len(LO4))
    i, j = np.minimum(y.astype(int), len(LA4) - 2), np.minimum(x.astype(int), len(LO4) - 2)
    a, b = (y - i)[None, :, None], (x - j)[None, None, :]
    q = lambda u, v: X[:, i + u][:, :, j + v]
    return ((1 - a) * ((1 - b) * q(0, 0) + b * q(0, 1)) + a * ((1 - b) * q(1, 0) + b * q(1, 1))).astype('float32')


def graella(e, sortida, d0=None, d1=None, z=2000.):
    """Tot l'àmbit a 0,02°, amb P i T a z metres i com canvien amb l'altitud. FORMAT.md del mapa diari en diu els noms."""
    D = dies(e, d0, d1)
    malla = lambda a, b: (lambda g: (g[0].ravel(), g[1].ravel(), np.full(g[0].size, z)))(np.meshgrid(a, b, indexing='ij'))
    o, o4, forma = malla(LA, LO), malla(LA4, LO4), (len(LA), len(LO))
    cap = lambda q: np.zeros((len(q[0]), len(e['Sp'])), bool)
    R = {'dies': D.strftime('%Y-%m-%d').values.astype('U10'), 'lat': LA, 'lon': LO, 'z_ref': np.full(forma, z, 'float32')}
    for k in ('P', 'P_corr'):
        x, b = pluja(e, D, o, cap(o), k)
        R[k] = x.reshape(len(D), *forma).astype('float32').round(2)
        R['grad_' + k.lower()] = b.reshape(forma).astype('float32')
    for k, x in temps_i_fase(e, D, o4, None, cap(o4)).items():
        if k in ('Tp', 'f_neu'):                     # on la graella de càlcul no té pluja, el valor mitjà del dia
            with warnings.catch_warnings():
                warnings.simplefilter('ignore')
                x = np.where(np.isfinite(x), x, np.nanmean(x, 1, keepdims=True))
        y = bilineal(x).round(2)
        R[k] = np.where(R['P'] >= .1, y, np.nan).astype('float32') if k in ('Tp', 'f_neu') else y
    if sortida:
        np.savez_compressed(sortida, **R)
    return R


def diari(sortida, n, avui=None):
    """Refà els últims n dies tancats, perquè hi entrin les lectures tardanes. Un dia amb massa poques estacions no es desa.

    Météo-France publica un cop al dia, cap a les 7 UTC: el dia que es tanca a les 12 surt primer sense les seves estacions
    (provisional = 1) i es completa l'endemà al matí."""
    ara = pd.Timestamp.now('UTC').tz_localize(None) if avui is None else pd.Timestamp(avui)
    ultim = (ara - pd.Timedelta('13h')).floor('D').date()            # la lectura de les 12 UTC arriba cap a les 13
    primer = ultim - timedelta(n - 1)
    with tempfile.TemporaryDirectory() as tmp:
        baixa(tmp, primer - timedelta(35), ultim)                    # la neteja compara 30 dies
        S, H = llegeix(tmp)
    M = json.load(open(os.path.join(AQUI, 'model.json'), encoding='utf-8'))
    e = prepara(S, H, M)
    n_p = diaria(e['rr']['P']).notna().sum(axis=1) / len(M['p'])
    n_t = (e['t'].notna().groupby(dia(e['t'].index)).sum() >= 21).sum(axis=1)
    D = dies(e, primer, ultim)
    R = graella(e, None, primer, ultim) if len(D) else {'dies': []}
    os.makedirs(sortida, exist_ok=True)
    fets = []
    for i, d in enumerate(R['dies']):
        k = pd.Timestamp(str(d))
        if n_p[k] < .35 or n_t[k] < 60:
            print(f'::warning::{d}: només {n_p[k]:.0%} dels pluviòmetres i {n_t[k]} termòmetres; no es desa')
            continue
        np.savez_compressed(f"{sortida}/meteo_{d.replace('-', '')}.npz", pluviometres=int(round(n_p[k] * len(M['p']))), termometres=int(n_t[k]), provisional=int(n_p[k] < .7),
                            **{q: v[i:i + 1] if q == 'dies' or v.ndim == 3 else v for q, v in R.items()})
        fets.append(d)
    print('Dies desats:', ', '.join(fets) or 'cap', '· esperat fins al', ultim)
    if ultim.month not in (7, 8) and str(ultim) not in fets:
        raise SystemExit(f'Falta el dia {ultim}')


def desa_model(e, cami=os.path.join(AQUI, 'model.json')):
    v = lambda x: dict(zip(e['Sp'].index, np.round(x, 4).tolist()))
    M = {'des_de': str(e['t'].index[0])[:10], 'fins_a': str(e['t'].index[-1])[:10], 'unitat': 'mm/dia, setembre a juny; vent en m/s',
         'p': v(e['m']['P']), 'pc': v(e['m']['P_corr']), 'v': e['v'].round(3).to_dict()}
    with open(cami, 'w', encoding='utf-8') as f:
        json.dump(M, f, ensure_ascii=False, indent=0, sort_keys=True)


if __name__ == '__main__':
    ordre, dir_, *a = sys.argv[1:]
    if ordre == 'diari':
        diari(dir_, int(a[0]))
        raise SystemExit
    if ordre == 'baixa':
        baixa(dir_, *map(date.fromisoformat, a))
        raise SystemExit
    MODEL = os.path.join(AQUI, 'model.json')
    estat = prepara(*llegeix(dir_), None if ordre in ('model', 'estacions') else json.load(open(MODEL, encoding='utf-8')))
    print('Pluviòmetres:', len(estat['Sp']), ' termòmetres:', len(estat['St']), ' dies trets per la neteja:', int(estat['trets'].sum()))
    if ordre == 'model':
        desa_model(estat)
    elif ordre == 'estacions':
        estacions(estat, *a)
    elif ordre == 'graella':
        graella(estat, *a)
