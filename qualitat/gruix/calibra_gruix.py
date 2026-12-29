#!/usr/bin/env python3
"""Calibra i valida el mapa «Gruix de neu estimat» de la portada (gruix.js). No fa servir Earth Engine.

  python qualitat/gruix/calibra_gruix.py CARPETA_CAU      (numpy, pandas, scipy i Pillow; uns 5 min el primer cop)

  python qualitat/gruix/calibra_gruix.py --relleu         si canvia dades/relleu: refà relleu_*.webp i l'índex d'orientació de cada estació,
                                                          sense tornar a ajustar res (docs/relleu.md)

CARPETA_CAU: on es desen les lectures baixades (uns 40 MB), fora del repositori.
Escriu dades/gruix_model.json i dades/gruix/relleu_*.webp (el que llegeix gruix.js) i qualitat/gruix/proves.json (casos per comprovar que gruix.js
dona el mateix que aquest fitxer: .github/scripts/prova_gruix.js).

DADES   Gruix de les estacions XEMA (Meteocat, variable 38) i del Servei Meteorològic Nacional d'Andorra, de 1.000 m o més,
        des del 15-11-2021 (abans la XEMA és en mil·límetres i les lectures altes no són fiables). Un valor per dia: la mediana
        de les 8 a les 14 h UTC, sense valors impossibles ni salts respecte de la mediana de 7 dies.
MODEL   arrel(gruix / f) = a + b · min(z', cap) + c · latitud + S(x, y)     krigatge amb deriva externa, cada vegada de nou
        S té covariància exp(-distància / abast) i un soroll propi de cada estació (pepita).
ORIENTACIÓ  n = cos(orientació) · sin(pendent) / sin(30°), entre -1 (solana de 30° o més) i 1 (obaga de 30° o més).
        Per sota del cap mou l'altitud: z' = z + salt · n. El salt surt de Sentinel-2: la diferència mediana de cota de neu entre
        cara sud i cara nord (dades/perfils.json) repartida entre la n mitjana dels vessants nord i sud (relleu, 1.800 m o més).
        Per sobre del cap, on l'altitud ja no canvia res, multiplica el gruix: f = 1 + 0,10 n (obaga) o 1 + 0,20 n (solana),
        les diferències a 30° d'Izas que donen López-Moreno et al. (2014, Theor. Appl. Climatol., doi 10.1007/s00704-013-0991-0) amb un model de
        neu. Entre els dos trams el canvi és gradual (funció orienta).
VENT    Queden fora de l'ajust les estacions de 2.000 m o més que, calculades a partir de les veïnes, tenen de mitjana menys de la meitat
        del gruix que els tocaria: són carenes on el vent s'emporta la neu i no representen el voltant.
MARGE   On cauen 8 de cada 10 mesures: arrel(gruix / f) + q10 · sd i + q90 · sd, amb sd² = v · (s² + S0). v és la variància del krigatge al punt
        (creix lluny de les estacions) i s², la que surt de les lectures d'aquell dia (creix els dies que les estacions s'assemblen poc).
        q10 i q90 surten de la prova. Comparat amb un marge fix per a cada classe de gruix, encerta igual (8 de cada 10) i s'ajusta més
        («pinball», més baix és millor). La distància hi compta poc: sense cap estació a 30 km, l'error mitjà puja de 23,6 a 24,8 cm.
FRANÇA  valida_franca.py el contrasta amb estacions de Météo-France que no hi entren.
PROVA   Cada estació es calcula sense fer servir les seves dades (LOSO) i es compara amb el que va mesurar. També les excloses.
"""
import datetime as dt
import json
import os
import sys
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import pandas as pd
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, uniform_filter

ARREL = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ARREL, 'scripts'))
import estacions_andorra as andorra  # noqa: E402
from altitud_xema import corregeix  # noqa: E402

SOCRATA = 'https://analisi.transparenciacatalunya.cat/resource/'
INICI = dt.date(2021, 11, 15)
Z_MIN, LAT_MIN = 1000, 42.0
CAP, ABAST_KM, PEPITA = 2200, 60, 0.5
OBAGA, SOLANA = 0.10, 0.20
LAT_0 = 42.5
S0 = 5          # variància que se suma a la del dia (cm): amb 0, el marge és massa estret els dies que les estacions s'assemblen molt
Z_VENT = 2000   # les carenes escombrades pel vent són altes: una estació de vall amb poca neu no ho és
with open(os.path.join(ARREL, 'andorra/dades/actual.json'), encoding='utf-8') as _f:
    LIMITS_AND = json.load(_f)['mapa']['limits']     # els del mapa d'Andorra: gruix.js hi estira relleu_andorra.webp i patro_andorra.webp
MESOS = (12, 1, 2, 3, 4)
CLASSES = [0, 3, 10, 25, 50, 75, 100, 150, 400]


def socrata(taula, **p):
    u = SOCRATA + taula + '.json?' + urllib.parse.urlencode({'$' + k: v for k, v in p.items()})
    with urllib.request.urlopen(u, timeout=300) as r:
        return json.load(r)


def baixa(cau):
    """Lectures en brut: {codi: [(temps, cm)]} i {codi: (nom, z, lat, lon)}."""
    fitxer = os.path.join(cau, 'lectures.json')
    if os.path.exists(fitxer):
        return json.load(open(fitxer, encoding='utf-8'))
    avui, est, lect = dt.date.today(), {}, {}
    for e in corregeix(socrata('yqwd-vj5e', select='codi_estacio,nom_estacio,altitud,latitud,longitud', limit=1000)):
        z, la, lo = float(e['altitud']), float(e['latitud']), float(e['longitud'])
        if z >= Z_MIN and la >= LAT_MIN:
            est[e['codi_estacio']] = (e['nom_estacio'], z, la, lo)
    talls = pd.date_range(INICI, avui + dt.timedelta(1), periods=2 + (avui - INICI).days // 120).date
    for a, b in zip(talls, talls[1:]):
        for r in socrata('nzvn-apee', select='codi_estacio,data_lectura,valor_lectura', limit=500000,
                         where=f"codi_variable='38' AND data_lectura>='{a}' AND data_lectura<'{b}' AND date_extract_hh(data_lectura) in (9,11,13)"):
            if r['codi_estacio'] in est:
                lect.setdefault(r['codi_estacio'], []).append((r['data_lectura'][:16], float(r['valor_lectura'])))

    def mes(j):
        c, a = j
        b = min((a + dt.timedelta(32)).replace(day=1) - dt.timedelta(1), avui)
        for intent in range(3):
            try:
                return c, andorra.llegeix_hores(andorra.baixa('/climatologia/list2', [
                    ('estacio', c), ('dia_desde', a.day), ('mes_desde', a.month), ('any_desde', a.year), ('mesura', 1),
                    ('dia_hasta', b.day), ('mes_hasta', b.month), ('any_hasta', b.year), ('dades', 'gruix_neu'), ('dades', 'temp')]))
            except OSError:
                time.sleep(5)
        raise SystemExit('meteo.ad no respon')
    feines = [(c, m.date()) for c in andorra.ESTACIONS for m in pd.date_range(INICI.replace(day=1), avui, freq='MS') if m.month in (11, 12, 1, 2, 3, 4, 5)]
    with ThreadPoolExecutor(3) as ex:
        for c, files in ex.map(mes, feines):
            est[c] = andorra.ESTACIONS[c]
            lect.setdefault(c, []).extend((dt.datetime.fromtimestamp(f['t'], dt.timezone.utc).strftime('%Y-%m-%dT%H:%M'), f['g']) for f in files)
    d = {'estacions': est, 'lectures': lect}
    json.dump(d, open(fitxer, 'w', encoding='utf-8'))
    return d


def diari(d):
    series = {}
    for c, l in d['lectures'].items():
        s = pd.DataFrame(l, columns=['t', 'g']).drop_duplicates('t')
        s['t'] = pd.to_datetime(s.t)
        s = s[s.t >= pd.Timestamp(INICI)].sort_values('t')
        if c in andorra.ESTACIONS:   # meteo.ad escriu 0 quan falta la lectura
            s = s[~((s.g == 0) & (s.g.rolling(7, center=True, min_periods=1).median() >= 3))]
        s = s[(s.g >= 0) & (s.g <= 400) & s.t.dt.hour.between(8, 14)]
        if len(s):
            series[c] = s.groupby(s.t.dt.normalize()).g.median()
    p = pd.DataFrame(series)
    p = p.reindex(pd.date_range(p.index[0], p.index[-1]))
    med = p.rolling(7, center=True, min_periods=3).median()
    p = p.mask((p - med).abs() > np.maximum(35, 0.5 * med))
    return p[[c for c in p if p[c].notna().sum() > 30]]


def relleu():
    """Altitud i índex d'orientació n de dades/relleu (30 m, suavitzat ≈90 m)."""
    ix = json.load(open(os.path.join(ARREL, 'dades/relleu/index.json'), encoding='utf-8'))
    D = np.zeros((ix['alt'], ix['ample']), np.float32)
    for k in ix['peces']:
        a, b = map(int, k.split('_'))
        im = np.asarray(Image.open(os.path.join(ARREL, f'dades/relleu/r_{k}.webp')).convert('RGB')).astype(np.float32)
        q = D[a * 512:(a + 1) * 512, b * 512:(b + 1) * 512]
        q[:] = (im[..., 0] * 256 + im[..., 1])[:q.shape[0], :q.shape[1]]
    lat = ix['nord'] - (np.arange(ix['alt']) + .5) * ix['pas_lat']
    gy, gx = np.gradient(gaussian_filter(D, 3))
    e, n = gx / (ix['pas_lon'] * 111320 * np.cos(np.radians(lat)))[:, None], -gy / (ix['pas_lat'] * 111320)
    g = np.hypot(e, n)
    # cos(orientació) = -n / g i sin(pendent) = g / arrel(1 + g²)
    N = np.clip(-n / np.sqrt(1 + g * g) / 0.5, -1, 1)
    return ix, D, N, g


def index_nord(rel, est):
    ix, D, N, _ = rel
    out = {}
    for c, (_, z, la, lo) in est.items():
        i, j = int((ix['nord'] - la) / ix['pas_lat']), int((lo - ix['oest']) / ix['pas_lon'])
        dins = 15 <= i < D.shape[0] - 15 and 15 <= j < D.shape[1] - 15 and (D[i - 15:i + 16, j - 15:j + 16] > 0).all()
        out[c] = round(float(N[i, j]), 2) if dins else 0.0
    return out


def n_vessants(rel):
    """n mitjana dels vessants nord i sud (±45°, 5° o més, 1.800 m o més): el que representa «cara N» i «cara S» als perfils."""
    ix, D, N, g = rel
    m, c = (D >= 1800) & (g >= np.tan(np.radians(5))), N * 0.5 * np.sqrt(1 + g * g) / np.maximum(g, 1e-6)
    lliure = np.abs(N) < 1
    q = np.cos(np.radians(45))
    gy = c   # cos(orientació); on N està retallada (vessants de més de 30°) el signe i el quadrant es treuen de N
    nord, sud = m & np.where(lliure, gy >= q, N > 0), m & np.where(lliure, gy <= -q, N < 0)
    return float((N[nord].mean() - N[sud].mean()) / 2)


def mapes_relleu(rel):
    """dades/gruix/relleu_{1000,2000}.webp (la mateixa graella que dades/cota/relleu_*) i relleu_andorra.webp (la del mapa d'Andorra).
    R = altitud (570 + 10·(v - 1) m; 0 fora), G = 128 + 100·n, B = 1-7 zones del Pirineu català, 8-14 parròquies d'Andorra."""
    ix, D, N, _ = rel
    merc, inv = lambda l: np.log(np.tan(np.pi / 4 + np.radians(l) / 2)), lambda y: np.degrees(2 * np.arctan(np.exp(y)) - np.pi / 2)
    zones = json.load(open(os.path.join(ARREL, 'dades/zones.geojson'), encoding='utf-8'))['features']
    parr = json.load(open(os.path.join(ARREL, 'andorra/dades/zones.geojson'), encoding='utf-8'))['features']
    lim = json.load(open(os.path.join(ARREL, 'dades/cota/hipsometria.json'), encoding='utf-8'))['limits']
    os.makedirs(os.path.join(ARREL, 'dades/gruix'), exist_ok=True)
    for nom, W, ((s, w), (n, e)), llista in (('1000', 1000, lim, zones + parr), ('2000', 2000, lim, zones + parr), ('andorra', 1200, LIMITS_AND, [None] * 7 + parr)):
        H = round(W * (merc(n) - merc(s)) / np.radians(e - w))
        la, lo = inv(merc(n) - (np.arange(H) + .5) / H * (merc(n) - merc(s))), w + (np.arange(W) + .5) / W * (e - w)
        zid = Image.new('L', (W, H))
        d = ImageDraw.Draw(zid)
        for k in reversed(range(len(llista))):   # les zones catalanes, a sobre
            if llista[k]:
                g = llista[k]['geometry']
                for pol in (g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]):
                    pts = lambda r: [((x[0] - w) / (e - w) * W - .5, (merc(n) - merc(x[1])) / (merc(n) - merc(s)) * H - .5) for x in r]
                    m = Image.new('L', (W, H))
                    dm = ImageDraw.Draw(m)
                    dm.polygon(pts(pol[0]), fill=255)
                    for forat in pol[1:]:
                        dm.polygon(pts(forat), fill=0)
                    zid.paste(k + 1, mask=m)
        # mitjana del relleu de 30 m dins de cada píxel gros; al d'Andorra (≈26 m), el valor del punt
        q = max(1, round((e - w) / W / ix['pas_lon'] / 1.0))
        A, B = (uniform_filter(D, q), uniform_filter(N, q)) if q > 1 else (D, N)
        I = np.clip(((ix['nord'] - la) / ix['pas_lat']).astype(int), 0, D.shape[0] - 1)
        J = np.clip(((lo - ix['oest']) / ix['pas_lon']).astype(int), 0, D.shape[1] - 1)
        alt, nn, z = A[np.ix_(I, J)], B[np.ix_(I, J)], np.asarray(zid)
        if ((z > 0) & (D[np.ix_(I, J)] <= 0)).mean() > 0.001:
            raise SystemExit(f'{nom}: falta relleu dins de les zones')
        out = np.dstack([np.clip(np.round((alt - 570) / 10) + 1, 1, 255), np.round(nn * 10) * 10 + 128, z]).astype(np.uint8)
        out[z == 0] = 0
        Image.fromarray(out).save(os.path.join(ARREL, f'dades/gruix/relleu_{nom}.webp'), lossless=True, quality=100, method=6)
        print(nom, out.shape, os.path.getsize(os.path.join(ARREL, f'dades/gruix/relleu_{nom}.webp')) // 1024, 'kB')


def desnivell_vessants():
    """Diferència de cota de neu (50 % nevat) sud - nord de cada imatge, sobre tot l'àmbit."""
    P = json.load(open(os.path.join(ARREL, 'dades/perfils.json'), encoding='utf-8'))
    alt = [int(f.split('-')[0]) + 50 for f in P['franges']]

    def cota(v):
        for i in range(1, len(v)):
            if v[i] is not None and v[i - 1] is not None and v[i - 1] < 50 <= v[i]:
                return alt[i - 1] + (50 - v[i - 1]) / (v[i] - v[i - 1]) * 100
    dif = []
    for z in P['dies'].values():
        v = z["Tota l'àrea"]
        n, s = cota(v[P['ordre'].index('N')]), cota(v[P['ordre'].index('S')])
        if n and s:
            dif.append(s - n)
    return round(float(np.median(dif))), len(dif)


def orienta(z, n, salt, cap=CAP):
    """Altitud corregida per l'orientació (per sota del cap) i factor del gruix (on el cap no deixa que l'altitud compti)."""
    d = salt * n
    w = np.clip(np.where(d > 0, z + d - cap, z - cap) / np.maximum(np.abs(d), 1e-9), 0, 1)
    return np.minimum(z + d, cap), 1 + np.where(n > 0, OBAGA, SOLANA) * n * w


class Model:
    def __init__(self, est, codis, nord, salt, cap=CAP, abast=ABAST_KM, pepita=PEPITA, latitud=True, orientacio=1):
        z, la = np.array([est[c][1] for c in codis], float), np.array([est[c][2] for c in codis])
        self.codis, self.z, self.pepita, self.abast = codis, z, pepita, abast
        zef, self.f = orienta(z, orientacio * np.array([nord[c] for c in codis]), salt, cap)
        self.F = np.c_[(np.ones(len(z)), zef / 1000) + ((la - LAT_0,) if latitud else ())]
        x = np.array([[est[c][3] * 111.32 * np.cos(np.radians(42.5)), est[c][2] * 111.32] for c in codis])
        self.C = np.exp(-np.hypot(*(x[:, None] - x[None]).transpose(2, 0, 1)) / abast)

    def sense(self, g, t, fora):
        """Gruix a l'estació t a partir de les altres."""
        o = np.array([i for i in range(len(g)) if i != t and np.isfinite(g[i]) and i not in fora])
        if len(o) < 12:
            return np.nan
        A, f, y = np.linalg.inv(self.C[np.ix_(o, o)] + self.pepita * np.eye(len(o))), self.F[o], np.sqrt(g[o] / self.f[o])
        b = np.linalg.solve(f.T @ A @ f, f.T @ A @ y)
        return max(self.F[t] @ b + self.C[t, o] @ A @ (y - f @ b), 0) ** 2 * self.f[t]

    def banda(self, g, t, fora, lluny=0):
        """Arrel del gruix a l'estació t a partir de les que són a «lluny» km o més, i la seva desviació (sd)."""
        o = np.array([i for i in range(len(g)) if i != t and np.isfinite(g[i]) and i not in fora and self.C[t, i] <= np.exp(-lluny / self.abast)])
        if len(o) < 12:
            return np.nan, np.nan
        A, f, y = np.linalg.inv(self.C[np.ix_(o, o)] + self.pepita * np.eye(len(o))), self.F[o], np.sqrt(g[o] / self.f[o])
        Q = np.linalg.inv(f.T @ A @ f)
        b, c = Q @ (f.T @ A @ y), self.C[t, o]
        e, u = y - f @ b, self.F[t] - c @ A @ f
        v = 1 + self.pepita - c @ A @ c + u @ Q @ u
        return max(self.F[t] @ b + c @ A @ e, 0), np.sqrt(v * (e @ A @ e / (len(o) - f.shape[1]) + S0))

    def loso(self, p, fora=()):
        fora = {self.codis.index(c) for c in fora}
        return pd.DataFrame([(d, self.codis[t], g[t], self.sense(g, t, fora)) for d, g in zip(p.index, p.values)
                             for t in range(len(g)) if np.isfinite(g[t])], columns=['d', 'c', 'obs', 'est']).dropna()


def notes(r):
    e = r.est - r.obs
    return {'n': len(r), 'obs': round(r.obs.mean(), 1), 'biaix': round(e.mean(), 1), 'mae': round(e.abs().mean(), 1), 'medae': round(e.abs().median(), 1),
            'r': round(float(np.corrcoef(r.est, r.obs)[0, 1]), 2), 'nse': round(float(1 - (e ** 2).sum() / ((r.obs - r.obs.mean()) ** 2).sum()), 2)}


def ventades(r, est):
    m = r.groupby('c')[['obs', 'est']].mean()
    m = m[(m.est >= 10) & (m.index.map(lambda c: est[c][1]) >= Z_VENT)]
    return sorted(m.index[m.obs < 0.5 * m.est])


def marge(mo, p, fora, est):
    """Quantils q10 i q90 del marge, i la prova: cada hivern amb els quantils dels altres."""
    fora = {mo.codis.index(c) for c in fora}

    def taula(lluny):
        x = [(d, mo.codis[t], g[t], mo.f[t], *mo.banda(g, t, fora, lluny)) for d, g in zip(p.index, p.values)
             for t, c in enumerate(mo.codis) if np.isfinite(g[t]) and est[c][1] >= 1400]
        x = pd.DataFrame(x, columns=['d', 'c', 'obs', 'f', 'm', 'sd']).dropna()
        return x.assign(h=x.d.map(lambda d: d.year - (d.month < 8)), k=(np.sqrt(x.obs / x.f) - x.m) / x.sd, est=x.m ** 2 * x.f)

    def nota(x, lo, hi):
        pin = lambda q, t: np.where(x.obs >= q, t * (x.obs - q), (1 - t) * (q - x.obs))
        return {'dins': round(float(((x.obs >= lo) & (x.obs <= hi)).mean()), 2), 'pinball': round(float((pin(lo, .1) + pin(hi, .9)).mean()), 2)}

    def limits(x, q):
        return [np.maximum(x.m + k * x.sd, 0) ** 2 * x.f for k in q]
    x, y = taula(0), taula(30)
    quantils = lambda a: [round(float(a.k[a.est >= 10].quantile(k)), 3) for k in (.1, .9)]   # amb menys de 10 cm, el límit de baix sempre és 0
    q = quantils(x)
    parts = []
    for h, b in x.groupby('h'):
        a = x[x.h != h]
        g = a.groupby(pd.cut(a.est, CLASSES, right=False), observed=False).obs
        i = pd.cut(b.est, CLASSES, right=False)
        lo, hi = limits(b, quantils(a))
        parts.append(b.assign(lo=lo, hi=hi, lo0=i.map(g.quantile(.1)).astype(float), hi0=i.map(g.quantile(.9)).astype(float)))
    b = pd.concat(parts)
    j = y.merge(x[['d', 'c', 'est']], on=['d', 'c'], suffixes=('', '_0'))
    return {'q10': q[0], 'q90': q[1], 's0': S0, 'z_max': max(est[c][1] for c in mo.codis), 'proves': {
        'per classes': nota(b, b.lo0, b.hi0), 'marge': nota(b, b.lo, b.hi), 'marge, 25 cm o més': nota(b[b.est >= 25], b.lo[b.est >= 25], b.hi[b.est >= 25]), 'estacions a 30 km o més': nota(y, *limits(y, q)),
        'mae a 30 km o més': [round(float((j[k] - j.obs).abs().mean()), 1) for k in ('est_0', 'est')]}}


def satellit(mo, p, fora):
    """On la imatge no veu neu: 0 aquell dia i, després, només el que han guanyat les altres estacions des d'aleshores."""
    q = pd.read_csv(os.path.join(ARREL, 'dades/validacio_parelles.csv'))
    q = q[(q.sensor == 'Sentinel-2') & (q.satel_lit_clar == 1) & (q.satel_lit_neu == 0) & (q.altitud_m >= 1400) & q.codi_estacio.isin(mo.codis)]
    out, fora = {}, {mo.codis.index(c) for c in fora}
    for k in (0, 5, 10):
        x = []
        for c, d in zip(q.codi_estacio, pd.to_datetime(q.data)):
            d1, t = d + pd.Timedelta(days=k), mo.codis.index(c)
            if d in p.index and d1 in p.index and np.isfinite(p.loc[d1].values[t]):
                g0, g1 = p.loc[d].values, p.loc[d1].values
                x.append((g1[t], mo.sense(g1, t, fora), mo.sense(np.maximum(0, g1 - g0), t, fora) if k else 0))
        x = pd.DataFrame(x, columns=['obs', 'sense', 'amb']).dropna()
        out[k] = {'n': len(x), 'mae_sense_imatge': round((x.sense - x.obs).abs().mean(), 1), 'mae_amb_imatge': round((x.amb - x.obs).abs().mean(), 1)}
    return out


def main(cau):
    os.makedirs(cau, exist_ok=True)
    d = baixa(cau)
    p = diari(d)
    est = {c: tuple(d['estacions'][c]) for c in p}
    rel = relleu()
    nord, (desn, n_img), n_mig = index_nord(rel, est), desnivell_vessants(), n_vessants(rel)
    salt = round(desn / 2 / n_mig)
    print('n mitjana dels vessants', round(n_mig, 3), '· salt', salt, 'm')
    mapes_relleu(rel)
    codis = list(p)
    hiv = p[p.index.month.isin(MESOS)].iloc[::4]
    mo = Model(est, codis, nord, salt)
    tot = mo.loso(hiv)
    fora = ventades(tot, est)
    talls = {'fins al 2024': ventades(tot[tot.d < '2024-08'], est), 'des del 2024': ventades(tot[tot.d >= '2024-08'], est)}
    print('fora de l\'ajust pel vent:', [(c, est[c][0]) for c in fora], '· per meitats:', talls)
    r = mo.loso(hiv, fora)
    alt = lambda x: x[x.c.map(lambda c: est[c][1] >= 1400)]
    print('desnivell sud - nord', desn, 'm de', n_img, 'imatges · estacions', len(codis))
    proves = {'final': notes(alt(r)), 'totes les estacions': notes(alt(tot)),
              'sense orientació': notes(alt(Model(est, codis, nord, salt, orientacio=0).loso(hiv, fora))),
              'orientació al revés': notes(alt(Model(est, codis, nord, salt, orientacio=-1).loso(hiv, fora))),
              'sense latitud': notes(alt(Model(est, codis, nord, salt, latitud=False).loso(hiv, fora))),
              'altitud fins a 2.100 m': notes(alt(Model(est, codis, nord, salt, cap=2100).loso(hiv, fora))),
              'altitud fins a 2.300 m': notes(alt(Model(est, codis, nord, salt, cap=2300).loso(hiv, fora))),
              'altitud fins a 2.500 m': notes(alt(Model(est, codis, nord, salt, cap=2500).loso(hiv, fora))),
              'sense Andorra': notes(alt(mo.loso(hiv, set(fora) | {c for c in codis if c in andorra.ESTACIONS}))),
              'només a Andorra': notes(alt(r[r.c.isin(list(andorra.ESTACIONS))]))}
    for lo, hi in ((1400, 1800), (1800, 2100), (2100, 2300), (2300, 2700)):
        proves[f'de {lo} a {hi} m'] = notes(r[r.c.map(lambda c: lo <= est[c][1] < hi)])
    for h, x in alt(r).groupby(alt(r).d.map(lambda d: d.year - (d.month < 8))):
        proves[f'hivern {h}-{(h + 1) % 100}'] = notes(x)
    m = hiv[[c for c in codis if est[c][1] >= 1400]]
    fila = m.sum(axis=1).values[:, None] - m.fillna(0).values
    simple = pd.DataFrame({'obs': m.values.ravel(), 'est': (fila / (m.notna().sum(axis=1).values[:, None] - 1)).ravel()}).dropna()
    proves['mitjana de les altres'] = notes(simple)
    for k, v in proves.items():
        print(f'{k:26s}', v)
    a = alt(r)
    marges = []
    for i, (lo, hi) in enumerate(zip(CLASSES, CLASSES[1:])):
        x = a[(a.est >= lo) & (a.est < hi)]
        marges.append({'de': lo, 'a': hi, 'n': len(x), 'est': round(x.est.mean()), 'obs': round(x.obs.mean()), 'p10': round(x.obs.quantile(.1)), 'p90': round(x.obs.quantile(.9))})
        print(marges[-1])
    mrg = marge(mo, hiv, fora, est)
    print('marge', mrg)
    sat = satellit(mo, p, fora)
    print(sat)
    fitxer = os.path.join(ARREL, 'dades/gruix_model.json')
    dia = json.load(open(fitxer, encoding='utf-8')).get('dia')   # el calcula calibra_24h.py
    json.dump({'versio': 2, 'calibrat': dt.date.today().isoformat(), 'des_de': INICI.isoformat(), 'cap_m': CAP, 'abast_km': ABAST_KM, 'pepita': PEPITA,
               'desnivell_m': desn, 'salt_m': salt, 'obaga': OBAGA, 'solana': SOLANA, 'lat_0': LAT_0, 'z_min': Z_MIN, 'min_estacions': 12,
               'nord': nord, 'vent': fora,      # totes, també les que tenen índex 0,0 (Das): gruix_dies.py en treu la llista d'estacions
               'marges': marges, 'marge': mrg, 'proves': proves, 'satellit': sat, 'dia': dia},
              open(fitxer, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    casos = []
    for dia in ('2022-02-10', '2024-03-15', '2025-04-10'):
        g = p.loc[dia].values
        casos.append({'dia': dia, 'estacions': [{'codi': c, 'alt': est[c][1], 'lat': est[c][2], 'lon': est[c][3], 'gruix': float(g[i])} for i, c in enumerate(codis) if np.isfinite(g[i])],
                      'sd': {c: round(float(mo.banda(g, i, {codis.index(x) for x in fora})[1]), 4) for i, c in enumerate(codis) if np.isfinite(g[i])},
                      'esperat': {c: round(float(mo.sense(g, i, {codis.index(x) for x in fora})), 2) for i, c in enumerate(codis) if np.isfinite(g[i])}})
    json.dump(casos, open(os.path.join(ARREL, 'qualitat/gruix/proves.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))


def nomes_relleu():
    """El que surt del relleu i prou: ni l'ajust, ni el marge, ni les proves es toquen. S'atura si el salt ja no fos el mateix."""
    fitxer = os.path.join(ARREL, 'dades/gruix_model.json')
    m = json.load(open(fitxer, encoding='utf-8'))
    lloc = json.load(open(os.path.join(ARREL, 'dades/gruix_v6.json'), encoding='utf-8'))['est']
    rel = relleu()
    salt = round(m['desnivell_m'] / 2 / n_vessants(rel))
    if salt != m['salt_m']:
        raise SystemExit(f"El salt passaria de {m['salt_m']} a {salt} m: cal tornar a calibrar")
    mapes_relleu(rel)
    m['nord'] = index_nord(rel, {c: (None, None, lloc[c]['lat'], lloc[c]['lon']) for c in m['nord']})
    json.dump(m, open(fitxer, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)


if __name__ == '__main__':
    nomes_relleu() if sys.argv[1] == '--relleu' else main(sys.argv[1])
