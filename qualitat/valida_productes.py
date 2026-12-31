#!/usr/bin/env python3
"""Validació dels productes derivats, sense Earth Engine: només llegeix dades que el web ja té.

  python qualitat/valida_productes.py        -> dades/validacio_productes.json

Què comprova (cada bloc diu les dades que fa servir i el criteri, perquè es pugui repetir):

1. Dates de fusió (A la muntanya > Quan es fondrà la neu, scripts/fusio.py)
   a) Contra les estacions XEMA: data en què el gruix de cada estació baixa per sota de 2 cm
      per última vegada a la primavera, comparada amb la data en què la franja de 100 m de
      l'estació (mateixa zona, Sentinel-2) baixa del 50 % nevat, la mateixa temporada.
      Mesura si el mètode (franja < 50 %) marca el mateix dia que el terreny.
   b) Validació creuada deixant una temporada fora: la data típica (mediana de les altres
      temporades) com a previsió de la temporada que queda fora. Mesura l'error que pot
      esperar qui la fa servir, i quantes vegades la data real cau dins la franja p20–p80.
2. Cota de neu del 50 % contra les estacions: per a cada parella estació–dia (gruix XEMA
   a l'hora de pas, Sentinel-2 de la mateixa data), diferència entre l'altitud de l'estació
   i la cota de la seva zona, i si l'estació tenia neu. Ajust logístic P(neu | alt − cota):
   el punt del 50 % és el biaix de la cota; la distància entre el 25 % i el 75 %, la dispersió.
3. Regla «cota de neu = isoterma de 0 °C − 300 m» (cota prevista i avisos): dies amb imatge
   Sentinel-2 just després d'una nevada (ERA5-Land, ≥ 2 mm a la zona en els 3 dies d'abans) en
   què la cota ha baixat respecte de la imatge anterior (la neu nova marca la cota). Diferència
   entre la isoterma de 0 °C observada (estacions XEMA) els dies de nevada i la cota de neu.
   Comprova la regla amb la isoterma OBSERVADA: l'error de la previsió del model s'hi afegeix.
4. % de l'habitual: dispersió entre temporades a la mateixa data (terciles de les altres
   temporades Sentinel-2), per poder dir «per sota / dins / per sobre del normal» com fan els
   butlletins climàtics (terciles), en lloc de llindars fixos del 85 % i el 115 %.
5. Superfície: soroll entre imatges seguides sense nevada ni fusió apreciable, per saber quin
   canvi de km² és real (llindar de «setmana estable» de la crònica).
6. Per què Sentinel-2 i MODIS no diuen el mateix (validacio.html#s2-modis): a partir de les parelles
   de dades/validacio_parelles.csv, els dies i estacions que tots dos veuen clar: detecció de cada
   satèl·lit segons el gruix mesurat, i NDSI de MODIS els dies que Sentinel-2 veu neu i MODIS no.
   I el desnivell que hi ha dins d'una cel·la de 500 m (la mida d'un píxel de MODIS) a l'alta muntanya
   de l'àrea d'estudi (mitjana ≥ 1.500 m), amb el relleu de 30 m del web (dades/relleu).
7. Representativitat de la validació (auditoria del 21-XII-2026): les parelles estació-dia de Sentinel-2 es
   concentren a les estacions altes, però la meitat del terreny és entre 1.000 i 1.800 m. Detecció i exactitud
   per franja, ponderades per la superfície de cada franja (dades/cota/hipsometria.json), i interval del 95 %
   de l'exactitud i la kappa remostrejant estacions senceres (les parelles d'una estació no són independents).
8. Els hiverns de MODIS des del 2024-25, a part (validacio.html#modis-hiverns): de novembre a febrer, diferència
   de % nevat amb Sentinel-2 els mateixos dies (tota l'àrea i vessant nord del Cadí) i encert a les estacions,
   comparats amb les temporades 2017-18 a 2023-24. Els satèl·lits de MODIS han canviat d'hora i el sol és més baix.
"""
import csv
import datetime as dt
import json
import math
import os
import statistics as st
import sys

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ARREL, 'scripts'))
from modis_original import original  # noqa: E402
D = lambda *p: os.path.join(ARREL, 'dades', *p)
ZT = "Tota l'àrea"
LLINDAR_CM = 2          # com a la validació de la detecció (validacio.json)
LLINDAR_FRANJA = 50     # com a scripts/fusio.py
MARGE_REGLA = 300       # el que fan servir muntanya-seccions.js i scripts/avisos.py
VERSIO = 2


def llegeix(*p):
    with open(D(*p), encoding='utf-8') as fh:
        return json.load(fh)


def temporada(data):
    d = dt.date.fromisoformat(data)
    return d.year if d.month >= 8 else d.year - 1


def dia_oct(data, t):
    return (dt.date.fromisoformat(data) - dt.date(t, 10, 1)).days


def resum(v):
    v = [x for x in v if x is not None]
    if not v:
        return None
    s = sorted(v)
    q = lambda p: s[min(len(s) - 1, max(0, int(round(p * (len(s) - 1)))))]
    return {'n': len(v), 'biaix': round(st.mean(v), 1), 'mediana': round(st.median(v), 1),
            'eam': round(st.mean(abs(x) for x in v), 1),
            'eqm': round(math.sqrt(st.mean(x * x for x in v)), 1),
            'p10': round(q(0.1), 1), 'p25': round(q(0.25), 1), 'p75': round(q(0.75), 1), 'p90': round(q(0.9), 1)}


# ---------- Geometria: estació -> zona
def dins(lon, lat, anell):
    c = False
    j = len(anell) - 1
    for i in range(len(anell)):
        xi, yi = anell[i][0], anell[i][1]
        xj, yj = anell[j][0], anell[j][1]
        if (yi > lat) != (yj > lat) and lon < (xj - xi) * (lat - yi) / (yj - yi) + xi:
            c = not c
        j = i
    return c


def zona_de(lon, lat, zones):
    for f in zones['features']:
        g = f['geometry']
        polis = [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']
        for p in polis:
            if dins(lon, lat, p[0]) and not any(dins(lon, lat, forat) for forat in p[1:]):
                return f['properties']['nom']
    return None


def sensors_descartats():
    """Hiverns de sensor amb dies que no compten (qualitat/auditoria/sensors_validacio.py)."""
    return llegeix('validacio', 'sensors_descartats.json')['hiverns']


def estacions_i_gruix():
    """Estacions XEMA de la validació, amb zona, i gruix diari (de les parelles MODIS, que són diàries), sense els hiverns
    que el sensor no era fiable: amb dies de menys no se'n pot treure cap data de fusió."""
    zones = llegeix('zones.geojson')
    no_fiables = {(h['codi'], h['temporada']) for h in sensors_descartats()}
    est, gruix = {}, {}
    for f in sorted(os.listdir(D('validacio'))):
        if not f.startswith('temporada_'):
            continue
        t = llegeix('validacio', f)
        for k, e in t['estacions'].items():
            if k not in est:
                est[k] = dict(e, zona=zona_de(e['lon'], e['lat'], zones))
        for fila in t['modis']:
            codi, data, g = fila[0], fila[1], fila[2]
            if g is not None and (codi, t['temporada']) not in no_fiables:
                gruix.setdefault(codi, {})[data] = g
    return est, gruix


# ---------- 1. Fusió
def fusio_estacio(serie, t):
    """Dia (des de l'1 d'octubre) de l'última baixada per sota de LLINDAR_CM a la primavera.
    None si l'estació no tenia neu continuada a l'hivern o si falten dades a la primavera."""
    dies = sorted((dia_oct(d, t), g) for d, g in serie.items() if temporada(d) == t)
    hivern = [(d, g) for d, g in dies if 92 <= d <= 250]      # 1 de gener – 8 de juny
    if len(hivern) < 100 or max(g for _, g in hivern) < 10:
        return None
    amb_neu = [d for d, g in hivern if g >= LLINDAR_CM]
    if not amb_neu:
        return None
    ultim = max(amb_neu)
    if ultim >= hivern[-1][0] - 3:          # encara nevada al final de les dades
        return None
    return ultim + 1


def valida_fusio(est, gruix):
    f = llegeix('fusio.json')
    franges = f['franges']
    out = {'estacions': [], 'creuada': {}}
    errs = []
    for k, e in est.items():
        z = e.get('zona')
        if not z or z not in f['zones']:
            continue
        fr = next((i for i, x in enumerate(franges) if int(x.split('-')[0]) <= e['alt'] < int(x.split('-')[1])), None)
        if fr is None:
            continue
        anys = f['zones'][z]['total']['anys']
        for t in f['temporades']:
            obs = fusio_estacio(gruix.get(k, {}), t)
            sat = anys.get(str(t), [None] * len(franges))[fr]
            if obs is None or not isinstance(sat, (int, float)):
                continue
            errs.append(sat - obs)
            out['estacions'].append({'codi': k, 'nom': e['nom'], 'alt': e['alt'], 'zona': z, 'temporada': t,
                                     'estacio': obs, 'satel_lit': sat, 'diferencia': sat - obs})
    out['metode'] = resum(errs)

    # b) Validació creuada: per a cada zona, orientació i franja, la mediana de les altres temporades
    #    (amb >= 4 temporades) com a previsió de la temporada que queda fora.
    errs, dins_franja, n = [], 0, 0
    for z, oz in f['zones'].items():
        if z == ZT:
            continue
        for o, r in oz.items():
            for fr in range(len(franges)):
                vals = {t: r['anys'].get(str(t), [None] * len(franges))[fr] for t in f['temporades']}
                num = {t: v for t, v in vals.items() if isinstance(v, (int, float))}
                for t, v in num.items():
                    altres = sorted(x for u, x in num.items() if u != t)
                    if len(altres) < 4:
                        continue
                    pred = st.median(altres)
                    k20 = altres[int(round(0.2 * (len(altres) - 1)))]
                    k80 = altres[int(round(0.8 * (len(altres) - 1)))]
                    errs.append(v - pred)
                    n += 1
                    if k20 <= v <= k80:
                        dins_franja += 1
    out['creuada'] = dict(resum(errs) or {}, dins_p20_p80=round(100 * dins_franja / n) if n else None)
    return out


# ---------- 2. Cota de neu contra estacions
def logistica(xs, ys):
    """Ajust logístic P(y=1) = 1 / (1 + exp(-(x - x0) / s)) per màxima versemblança (cerca en graella de 10 m)."""
    def ll(x0, s):
        t = 0.0
        for x, y in zip(xs, ys):
            p = 1 / (1 + math.exp(-max(-40, min(40, (x - x0) / s))))
            p = min(max(p, 1e-9), 1 - 1e-9)
            t += math.log(p) if y else math.log(1 - p)
        return t
    millor = None
    for s in (25, 50, 75, 100, 150, 200, 250, 300, 400, 500):
        for x0 in range(-800, 801, 20):
            v = ll(x0, s)
            if millor is None or v > millor[0]:
                millor = (v, x0, s)
    _, x0, s = millor
    for s2 in range(max(10, s - 50), s + 51, 10):
        for x02 in range(x0 - 30, x0 + 31, 5):
            v = ll(x02, s2)
            if v > millor[0]:
                millor = (v, x02, s2)
    return millor[1], millor[2]


def valida_cota(est):
    serie = llegeix('serie.json')
    perfils = llegeix('perfils.json')
    franges = perfils['franges']
    info = {(d['data'], z): v for d in serie['dies'] for z, v in d['zones'].items()}

    def inici(data, z):        # com iniciNeu() d'index.html: primera franja amb >= 20 % nevat (per sota de 3.100 m)
        llista = ((perfils['dies'].get(data) or {}).get(z) or [None])[0]
        for i, v in enumerate(llista or []):
            if int(franges[i].split('-')[0]) >= 3100:
                break
            if v is not None and v >= 20:
                return int(franges[i].split('-')[0])
        return None

    grups = {'fiable': [], 'r2_baix': [], 'inici_20': []}
    fora = {(h['codi'], d) for h in sensors_descartats() for d in h['dies']}
    for f in sorted(os.listdir(D('validacio'))):
        if not f.startswith('temporada_'):
            continue
        t = llegeix('validacio', f)
        for fila in t['s2']:
            codi, data, g = fila[0], fila[1], fila[2]
            e = est.get(codi)
            if g is None or not e or not e.get('zona') or (codi, data) in fora:
                continue
            v = info.get((data, e['zona']))
            if not v:
                continue
            neu = 1 if g >= LLINDAR_CM else 0
            c = v.get('cota')
            fiable = c is not None and (v.get('pct_nevat') or 0) >= 2 and (v.get('r2') is None or v['r2'] >= 0.7)
            if c is not None and fiable:
                grups['fiable'].append((e['alt'] - c, neu))
            elif c is not None:
                grups['r2_baix'].append((e['alt'] - c, neu))
            if not fiable:
                ci = inici(data, e['zona'])
                if ci is not None:
                    grups['inici_20'].append((e['alt'] - ci, neu))
    out = {}
    for k, files in grups.items():
        if not files:
            continue
        xs, ys = [d for d, _ in files], [n for _, n in files]
        enc = sum(1 for d, n in files if (d >= 0) == bool(n))
        mal = sorted(abs(d) for d, n in files if (d >= 0) != bool(n))
        r = {'n': len(files), 'encert': round(100 * enc / len(files), 1),
             'mal_classificades_mediana_m': round(st.median(mal)) if mal else None}
        if len(files) >= 50:
            x0, s = logistica(xs, ys)
            r.update(neu_50pct_m=x0, transicio_25_75_m=round(2 * s * math.log(3)))
        out[k] = r
    out['nota'] = ('d = altitud de l\'estació − cota de la seva zona. neu_50pct_m: valor de d on la meitat de '
                   'les estacions tenen neu (negatiu: les estacions tenen neu per sota de la cota del satèl·lit).')
    return out


# ---------- 3. Regla isoterma − 300 m
def valida_regla():
    serie = llegeix('serie.json')
    per_t = {}
    for d in serie['dies']:
        per_t.setdefault(temporada(d['data']), []).append(d)
    marges, per_lag = [], {}
    casos = []
    for t, dies in per_t.items():
        try:
            c = llegeix('clima', 'temporada_%d.json' % t)
        except OSError:
            continue
        ini = dt.date.fromisoformat(c['inici'])
        iso = (c.get('xema') or {}).get('isoterma') or []
        dies = sorted(dies, key=lambda d: d['data'])
        for a, b in zip(dies, dies[1:]):
            db = dt.date.fromisoformat(b['data'])
            for z in serie['zones']:
                if z == ZT:
                    continue
                ca, cb = (a['zones'].get(z) or {}).get('cota'), (b['zones'].get(z) or {}).get('cota')
                if ca is None or cb is None or cb > ca - 100:
                    continue
                neu = (c['era5'].get(z) or {}).get('neu') or []
                pes, suma, lag, dies_neu = 0.0, 0.0, None, []
                for k in range(1, 4):
                    i = (db - dt.timedelta(days=k) - ini).days
                    if 0 <= i < len(neu) and i < len(iso) and neu[i] and neu[i] >= 2 and iso[i] is not None:
                        pes += neu[i]; suma += neu[i] * iso[i]
                        lag = k if lag is None else lag
                        dies_neu.append(k)
                if pes < 2:
                    continue
                m = suma / pes - cb
                marges.append(m)
                per_lag.setdefault(lag, []).append(m)
                casos.append({'data': b['data'], 'zona': z, 'cota': cb, 'isoterma': round(suma / pes), 'dies': lag, 'dies_neu': dies_neu})
    r = resum(marges) or {}
    return dict(r, regla_m=MARGE_REGLA, per_dies={str(k): resum(v) for k, v in sorted(per_lag.items())}, casos=casos)


# ---------- 3b. Cota prevista (Open-Meteo, isoterma − 300 m) contra la cota vista per Sentinel-2
def valida_previsio(casos):
    """Per a cada cas de valida_regla(): la cota prevista com la calcula el web (mínim, a les hores amb
    precipitació ≥ 0,1 mm, de la isoterma de 0 °C − 300 m, als dies de nevada) contra la cota de Sentinel-2.
    Les previsions són les de l'API de previsions històriques d'Open-Meteo (primeres hores de cada passada
    del model): és l'error mínim que es pot esperar, a més termini serà més gran."""
    om = {}
    dir_om = os.path.join(ARREL, 'qualitat', 'openmeteo')
    if not os.path.isdir(dir_om):
        return None
    for f in os.listdir(dir_om):
        with open(os.path.join(dir_om, f), encoding='utf-8') as fh:
            d = json.load(fh)
        for z, v in d['zones'].items():
            o = om.setdefault(z, {})
            for t, iso, pr in zip(v['time'], v['iso'], v['pr']):
                if iso is not None and pr is not None:
                    o.setdefault(t[:10], []).append((iso, pr))
    errs = []
    for c in casos:
        o = om.get(c['zona'])
        if not o:
            continue
        db = dt.date.fromisoformat(c['data'])
        cotes = []
        for k in c.get('dies_neu', []):
            dia = (db - dt.timedelta(days=k)).isoformat()
            cotes += [iso - MARGE_REGLA for iso, pr in o.get(dia, []) if pr >= 0.1]
        if not cotes:
            continue
        errs.append(min(cotes) - c['cota'])
    r = resum(errs)
    return dict(r, font='Open-Meteo, API de previsions històriques') if r else None


# ---------- 6. Aigua a la neu contra els parts de neu de la CHE (ERHIN, model ASTER)
NOSTRES = ['Aran - Franja Nord de la Pallaresa', 'Ribagorçana - Vall Fosca', 'Pallaresa', 'Perafita - Puigpedrós']
CHE = ['12', '13', '14', '15', '17']        # Garona (Bossòst + Torán), N. Ribagorzana, N. Pallaresa, Segre (sense Valira: Andorra)
# Superfície de cada conca (km²), de la taula dels informes ERHIN (columna «Superficie»)
AREA_CHE = {'12': 475.7, '13': 108.4, '14': 566.6, '15': 2064.3, '17': 1239.6}


def valida_erhin():
    f = os.path.join(ARREL, 'qualitat', 'erhin', 'erhin.json')
    if not os.path.exists(f):
        return None
    with open(f, encoding='utf-8') as fh:
        erhin = json.load(fh)['dies']
    nostres = {}
    for fi in sorted(os.listdir(D('swe_alta'))):
        if not fi.startswith('temporada_'):
            continue
        t = llegeix('swe_alta', fi)
        for data, v in t['dies'].items():
            z = v.get('zones') or {}
            if all(n in z and z[n].get('hm3') is not None for n in NOSTRES):
                nostres[data] = sum(z[n]['hm3'] for n in NOSTRES)
    dates = sorted(nostres)
    files = []
    for data, v in sorted(erhin.items()):
        if not all(k in v for k in CHE):
            continue
        che = sum(v[k] for k in CHE)
        d = dt.date.fromisoformat(data)
        abans = [x for x in dates if x <= data]
        despres = [x for x in dates if x >= data]
        if not abans or not despres:
            continue
        a, b = abans[-1], despres[0]
        da, db = dt.date.fromisoformat(a), dt.date.fromisoformat(b)
        if (db - da).days > 8:
            continue
        w = 0 if a == b else (d - da).days / (db - da).days
        nos = nostres[a] + w * (nostres[b] - nostres[a])
        files.append({'data': data, 'nostre_hm3': round(nos, 1), 'che_hm3': round(che, 1)})
    valides = [x for x in files if x['che_hm3'] >= 10]
    if not valides:
        return None
    rat = sorted(x['nostre_hm3'] / x['che_hm3'] for x in valides)
    q = lambda p: rat[min(len(rat) - 1, int(round(p * (len(rat) - 1))))]
    xs, ys = [x['che_hm3'] for x in valides], [x['nostre_hm3'] for x in valides]
    mx, my = st.mean(xs), st.mean(ys)
    sxy = sum((a - mx) * (b - my) for a, b in zip(xs, ys))
    r = sxy / math.sqrt(sum((a - mx) ** 2 for a in xs) * sum((b - my) ** 2 for b in ys))
    area_nostra = sum(llegeix('swe_alta.json')['arees_km2'][z] for z in NOSTRES)
    area_che = sum(AREA_CHE[k] for k in CHE)
    return {'n': len(valides), 'area_nostra_km2': round(area_nostra), 'area_che_km2': round(area_che),
            'mediana_ratio_per_km2': round(st.median(rat) * area_che / area_nostra, 2),
            'mediana_ratio': round(st.median(rat), 2),
            'ratio_per_mes': {m: round(st.median(x['nostre_hm3'] / x['che_hm3'] for x in valides if x['data'][5:7] == m), 2)
                              for m in sorted(set(x['data'][5:7] for x in valides))}, 'p25_ratio': round(q(0.25), 2), 'p75_ratio': round(q(0.75), 2),
            'r': round(r, 2), 'nostres_zones': NOSTRES, 'punts_che': CHE, 'setmanes': files,
            'font': 'CHE, parts de neu setmanals (programa ERHIN del MITECO, model ASTER)'}


# ---------- 4. Dispersió del % de l'habitual
def interpola(dies, z, t):
    ini = dt.date(t, 11, 1)
    pts = [((dt.date.fromisoformat(d['data']) - ini).days, d['zones'][z]['neu_est_ha'] / 100)
           for d in dies if d['zones'].get(z) and d['zones'][z].get('neu_est_ha') is not None]
    pts = [p for p in pts if p[0] >= 0]
    if len(pts) < 5:
        return None
    out = [None] * 213
    for (d0, v0), (d1, v1) in zip(pts, pts[1:]):
        for k in range(d0, min(d1, 212) + 1):
            out[k] = v0 + (v1 - v0) * (k - d0) / max(d1 - d0, 1)
    return out


def dispersio_habitual():
    serie = llegeix('serie.json')
    per_t = {}
    for d in serie['dies']:
        per_t.setdefault(temporada(d['data']), []).append(d)
    actual = max(per_t)
    anys = [t for t in per_t if t != actual]
    res = {}
    for z in serie['zones']:
        s = {t: interpola(per_t[t], z, t) for t in anys}
        s = {t: v for t, v in s.items() if v}
        rel = []          # amplada de la franja normal (terciles) en % de la mitjana
        for k in range(0, 213, 2):
            vals = sorted(v[k] for v in s.values() if v[k] is not None)
            if len(vals) < 5:
                continue
            m = st.mean(vals)
            if m < 5:
                continue
            t1 = vals[int(round((len(vals) - 1) / 3))]
            t2 = vals[int(round(2 * (len(vals) - 1) / 3))]
            rel.append((100 * t1 / m, 100 * t2 / m, 100 * min(vals) / m, 100 * max(vals) / m))
        if rel:
            res[z] = {'tercil_baix_pct': round(st.median(r[0] for r in rel)),
                      'tercil_alt_pct': round(st.median(r[1] for r in rel)),
                      'minim_pct': round(st.median(r[2] for r in rel)),
                      'maxim_pct': round(st.median(r[3] for r in rel)),
                      'temporades': len(s)}
    return res


# ---------- 5. Soroll de la superfície entre imatges seguides sense nevada
def soroll_superficie():
    """Canvi de superfície entre imatges seguides (<= 6 dies) sense nevada ni fusió apreciable (ERA5-Land < 0,5 mm
    cada dia), per a tota l'àrea i per a cada zona. El p90 de cada zona és el llindar de les nevades i fusions
    marcades al gràfic de superfície de la portada (index.html, episodisTemporada)."""
    serie = llegeix('serie.json')
    per_t = {}
    for d in serie['dies']:
        per_t.setdefault(temporada(d['data']), []).append(d)
    canvis = {}
    for t, dies in per_t.items():
        try:
            c = llegeix('clima', 'temporada_%d.json' % t)
        except OSError:
            continue
        ini = dt.date.fromisoformat(c['inici'])
        dies = sorted(dies, key=lambda d: d['data'])
        for z in serie.get('zones') or [ZT]:
            neu = (c['era5'].get(z) or {}).get('neu') or []
            fus = (c['era5'].get(z) or {}).get('fusio') or []
            for a, b in zip(dies, dies[1:]):
                da, db = dt.date.fromisoformat(a['data']), dt.date.fromisoformat(b['data'])
                if (db - da).days > 6:
                    continue
                ii = range((da - ini).days + 1, (db - ini).days + 1)
                if any(i >= len(neu) or neu[i] is None or neu[i] >= 0.5 for i in ii):
                    continue
                if any(i >= len(fus) or fus[i] is None or fus[i] >= 0.5 for i in ii):
                    continue
                va = (a['zones'].get(z) or {}).get('neu_est_ha')
                vb = (b['zones'].get(z) or {}).get('neu_est_ha')
                if va is None or vb is None:
                    continue
                canvis.setdefault(z, []).append(abs(vb - va) / 100)

    def estad(v):
        s = sorted(v)
        return {'n': len(s), 'mediana_km2': round(st.median(s)), 'p80_km2': round(s[int(0.8 * (len(s) - 1))]),
                'p90_km2': round(s[int(0.9 * (len(s) - 1))])}
    if not canvis.get(ZT):
        return None
    out = estad(canvis[ZT])
    out['zones'] = {z: estad(v) for z, v in canvis.items() if len(v) >= 5}
    return out


# ---------- 5b. Nevades i fusions marcades al gràfic de superfície (index.html, calculaEpisodis)
EPISODI_ERA5_MM, EPISODI_MAX_NUVOLS, EPISODI_GRUIX_CM, EPISODI_ALT_MIN = 0.5, 50, 5, 1900


def valida_episodis(est, gruix, soroll):
    """Mateixa regla que la portada: imatges seguides de la zona amb ≤ 50 % sense dades; nevada si la superfície
    creix ≥ p90 del soroll de la zona i ERA5-Land té ≥ 0,5 mm de neu caiguda algun dia; fusió si baixa el mateix i hi
    ha fusió. Per a cada interval, mira les estacions XEMA de la zona (≥ 1.900 m): nevada confirmada si alguna
    guanya ≥ 5 cm dins l'interval; fusió confirmada si alguna en perd ≥ 5 cm entre les dues dates. Compara amb els
    intervals sense marca (el que passaria per atzar)."""
    zs = (soroll or {}).get('zones') or {}
    serie = llegeix('serie.json')
    per_t = {}
    for d in serie['dies']:
        per_t.setdefault(temporada(d['data']), []).append(d)
    cnt = {k: {'n': 0, 'puja': 0, 'baixa': 0} for k in ('neu', 'fusio', 'cap')}
    for t, dies in per_t.items():
        try:
            c = llegeix('clima', 'temporada_%d.json' % t)
        except OSError:
            continue
        ini = dt.date.fromisoformat(c['inici'])
        for z in serie.get('zones') or []:
            if z == ZT or z not in zs:
                continue
            sts = [k for k, e in est.items() if e.get('zona') == z and e['alt'] >= EPISODI_ALT_MIN]
            neu = (c['era5'].get(z) or {}).get('neu') or []
            fus = (c['era5'].get(z) or {}).get('fusio') or []
            bons = [d for d in sorted(dies, key=lambda d: d['data'])
                    if (d['zones'].get(z) or {}).get('neu_est_ha') is not None
                    and (d['zones'][z].get('pct_sense_dades') or 0) <= EPISODI_MAX_NUVOLS]
            for a, b in zip(bons, bons[1:]):
                da, db = dt.date.fromisoformat(a['data']), dt.date.fromisoformat(b['data'])
                ii = range((da - ini).days + 1, (db - ini).days + 1)
                dv = (b['zones'][z]['neu_est_ha'] - a['zones'][z]['neu_est_ha']) / 100
                tipus = 'cap'
                if dv >= zs[z]['p90_km2'] and any(i < len(neu) and (neu[i] or 0) >= EPISODI_ERA5_MM for i in ii):
                    tipus = 'neu'
                elif dv <= -zs[z]['p90_km2'] and any(i < len(fus) and (fus[i] or 0) >= EPISODI_ERA5_MM for i in ii):
                    tipus = 'fusio'
                puja, baixa = [], []
                for k in sts:
                    g = gruix.get(k, {})
                    ga = g.get(da.isoformat())
                    if ga is None:
                        continue
                    dins = [g.get((da + dt.timedelta(n)).isoformat()) for n in range(1, (db - da).days + 1)]
                    dins = [v for v in dins if v is not None]
                    if dins:
                        puja.append(max(dins) - ga)
                    gb = g.get(db.isoformat())
                    if gb is not None:
                        baixa.append(gb - ga)
                if not puja and not baixa:
                    continue
                cnt[tipus]['n'] += 1
                if puja and max(puja) >= EPISODI_GRUIX_CM:
                    cnt[tipus]['puja'] += 1
                if baixa and min(baixa) <= -EPISODI_GRUIX_CM:
                    cnt[tipus]['baixa'] += 1
    pc = lambda a, b: round(100 * a / b) if b else None
    return {'gruix_cm': EPISODI_GRUIX_CM, 'alt_min': EPISODI_ALT_MIN,
            'nevades': {'n': cnt['neu']['n'], 'amb_neu_nova_pct': pc(cnt['neu']['puja'], cnt['neu']['n'])},
            'fusions': {'n': cnt['fusio']['n'], 'amb_baixada_pct': pc(cnt['fusio']['baixa'], cnt['fusio']['n'])},
            'sense_marca': {'n': cnt['cap']['n'], 'amb_neu_nova_pct': pc(cnt['cap']['puja'], cnt['cap']['n']),
                            'amb_baixada_pct': pc(cnt['cap']['baixa'], cnt['cap']['n'])}}

# ---------- 6. Sentinel-2 i MODIS: mateixos dies, gruix i desnivell dins d'un píxel de 500 m
FRANGES_GRUIX = [(2, 10), (10, 30), (30, 60), (60, None)]


def quartils(v):
    v = sorted(v)
    q = lambda f: v[min(len(v) - 1, int(round(f * (len(v) - 1))))]
    return [round(q(.25), 2), round(q(.5), 2), round(q(.75), 2)]


def desnivell_pixel_modis(mida_m=500, alt_min=1500):
    """Desnivell (màx. − mín.) dins de cel·les de ~500 m de costat, només les que són senceres dins les zones
    i amb altitud mitjana ≥ alt_min. Relleu Copernicus GLO-30 (dades/relleu, altitud = R*256 + G)."""
    try:
        from PIL import Image, ImageDraw
    except ImportError:
        return None
    idx = llegeix('relleu', 'index.json')
    W, H, P = idx['ample'], idx['alt'], idx['peca']
    fila = [None] * H
    for p in idx['peces']:
        r, c = map(int, p.split('_'))
        im = Image.open(D('relleu', 'r_%s.webp' % p)).convert('RGB')
        w, h = im.size
        px = im.load()
        for y in range(h):
            if fila[r * P + y] is None:
                fila[r * P + y] = [None] * W
            f = fila[r * P + y]
            for x in range(w):
                R, G, _ = px[x, y]
                f[c * P + x] = R * 256 + G
    zones = llegeix('zones.geojson')
    mask = Image.new('L', (W, H), 0)
    dib = ImageDraw.Draw(mask)
    for f in zones['features']:
        g = f['geometry']
        for poli in (g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]):
            dib.polygon([((x - idx['oest']) / idx['pas_lon'], (idx['nord'] - y) / idx['pas_lat']) for x, y, *_ in poli[0]], fill=1)
    mk = mask.load()
    m_lat = 111320 * idx['pas_lat']
    ry = round(mida_m / m_lat)
    rx = round(mida_m / (m_lat * math.cos(math.radians(idx['nord'] - idx['pas_lat'] * H / 2))))
    rangs = []
    for i in range(0, H - ry, ry):
        for j in range(0, W - rx, rx):
            if not all(mk[j + a, i + b] for a in (0, rx - 1) for b in (0, ry - 1)):
                continue
            v = [fila[i + b][j + a] for b in range(ry) for a in range(rx)]
            if None in v or not all(mk[j + a, i + b] for b in range(0, ry, 3) for a in range(0, rx, 3)):
                continue
            if sum(v) / len(v) < alt_min:
                continue
            rangs.append(max(v) - min(v))
    if not rangs:
        return None
    rangs.sort()
    return {'n_cel_les': len(rangs), 'mida_m': mida_m, 'alt_min': alt_min, 'mediana_m': round(st.median(rangs)),
            'p25_m': rangs[len(rangs) // 4], 'p75_m': rangs[3 * len(rangs) // 4],
            'mes_de_100m': round(sum(r > 100 for r in rangs) / len(rangs), 3)}


def parelles_clares():
    """Les parelles sense núvols de dades/validacio_parelles.csv, sense els dies que el sensor de gruix fallava."""
    with open(D('validacio_parelles.csv'), encoding='utf-8') as fh:
        return [r for r in csv.DictReader(fh) if r['satel_lit_clar'] == '1' and r['neu_terreny'] != '' and r['sensor_descartat'] != '1']


def s2_modis():
    s2, md = {}, {}
    for r in parelles_clares():
        (s2 if r['sensor'] == 'Sentinel-2' else md)[(r['codi_estacio'], r['data'])] = r
    comuns = [k for k in s2 if k in md]
    if not comuns:
        return None
    gruix = []
    for lo, hi in FRANGES_GRUIX:
        ks = [k for k in comuns if s2[k]['neu_terreny'] == '1' and float(s2[k]['gruix_cm']) >= lo and (hi is None or float(s2[k]['gruix_cm']) < hi)]
        if ks:
            gruix.append({'de_cm': lo, 'a_cm': hi, 'n': len(ks),
                          'deteccio_s2': round(sum(s2[k]['satel_lit_neu'] == '1' for k in ks) / len(ks), 3),
                          'deteccio_modis': round(sum(md[k]['satel_lit_neu'] == '1' for k in ks) / len(ks), 3)})
    nomes_s2 = [k for k in comuns if s2[k]['satel_lit_neu'] == '1' and md[k]['satel_lit_neu'] == '0']
    nomes_m = [k for k in comuns if s2[k]['satel_lit_neu'] == '0' and md[k]['satel_lit_neu'] == '1']
    ndsi = [float(md[k]['ndsi']) for k in nomes_s2 if md[k]['ndsi'] not in ('', None)]
    # Prova de McNemar (amb correcció de continuïtat) sobre els dies que no coincideixen: qui té raó segons l'estació
    a = sum(s2[k]['neu_terreny'] == '1' for k in nomes_s2) + sum(s2[k]['neu_terreny'] == '0' for k in nomes_m)
    b = len(nomes_s2) + len(nomes_m) - a
    chi2 = (abs(a - b) - 1) ** 2 / (a + b) if a + b else 0
    mcnemar = {'s2_encerta': a, 'modis_encerta': b, 'chi2': round(chi2, 1), 'p': float('%.2g' % math.erfc(math.sqrt(chi2 / 2)))}
    return {'mcnemar': mcnemar,'n_comuns': len(comuns), 'per_gruix': gruix,
            'nomes_s2': {'n': len(nomes_s2), 'amb_neu_estacio': sum(s2[k]['neu_terreny'] == '1' for k in nomes_s2),
                         'ndsi_modis_quartils': quartils(ndsi) if ndsi else None},
            'nomes_modis': {'n': len(nomes_m), 'amb_neu_estacio': sum(s2[k]['neu_terreny'] == '1' for k in nomes_m)},
            'desnivell_pixel_modis': desnivell_pixel_modis()}


FRANGES_VALIDACIO = [(1000, 1800), (1800, 2200), (2200, 3200)]     # les de validacio/valida_neu.py


def matriu_parelles(ps):
    vp = sum(1 for s, o in ps if s and o); fp = sum(1 for s, o in ps if s and not o)
    fn = sum(1 for s, o in ps if not s and o); vn = sum(1 for s, o in ps if not s and not o)
    n = vp + fp + fn + vn
    if not n:
        return None
    oa = (vp + vn) / n
    pe = ((vp + fp) * (vp + fn) + (fn + vn) * (fp + vn)) / n / n
    return {'n': n, 'exactitud': oa, 'kappa': (oa - pe) / (1 - pe) if pe < 1 else None,
            'pod': vp / (vp + fn) if vp + fn else None}


def representativitat(repeticions=2000):
    import random
    files = [r for r in parelles_clares() if r['sensor'] == 'Sentinel-2']
    if not files:
        return None
    H = llegeix('cota', 'hipsometria.json')
    z = H['zones'][ZT]
    arr = [sum(v[i] for v in z.values()) for i in range(len(next(iter(z.values()))))]
    area = lambda lo, hi: sum(a for i, a in enumerate(arr) if lo < H['base'] + H['pas'] * i <= hi)
    tot = area(1000, 3200)
    franges, pod_w, oa_w = [], 0.0, 0.0
    for lo, hi in FRANGES_VALIDACIO:
        ps = [(r['satel_lit_neu'] == '1', r['neu_terreny'] == '1') for r in files if lo <= int(r['altitud_m']) < hi]
        m = matriu_parelles(ps)
        w = area(lo, hi) / tot
        franges.append({'franja': '%d-%d m' % (lo, hi), 'superficie_pct': round(100 * w, 1),
                        'parelles_pct': round(100 * len(ps) / len(files), 1), 'n': len(ps),
                        'pod': round(m['pod'], 3), 'exactitud': round(m['exactitud'], 3)})
        pod_w += w * m['pod']; oa_w += w * m['exactitud']
    tots = [(r['satel_lit_neu'] == '1', r['neu_terreny'] == '1') for r in files]
    g = matriu_parelles(tots)
    per = {}
    for r in files:
        per.setdefault(r['codi_estacio'], []).append((r['satel_lit_neu'] == '1', r['neu_terreny'] == '1'))
    est = sorted(per)
    rnd = random.Random(20261221)          # llavor fixa: el resultat es pot repetir
    oa, kk = [], []
    for _ in range(repeticions):
        m = matriu_parelles([p for e in rnd.choices(est, k=len(est)) for p in per[e]])
        oa.append(m['exactitud']); kk.append(m['kappa'])
    oa.sort(); kk.sort()
    q = lambda v, p: round(v[int(p * (len(v) - 1))], 3)
    return {'n': len(files), 'estacions': len(est), 'franges': franges,
            'pod': round(g['pod'], 3), 'pod_ponderada': round(pod_w, 3),
            'exactitud': round(g['exactitud'], 3), 'exactitud_ponderada': round(oa_w, 3),
            'ic95_exactitud_estacions': [q(oa, 0.025), q(oa, 0.975)],
            'ic95_kappa_estacions': [q(kk, 0.025), q(kk, 0.975)],
            'nota': 'Ponderat = mitjana de les franges pesades per la seva superfície (Copernicus DEM, tota l\'àrea). '
                    'IC per estacions: remostreig amb reemplaçament de les estacions senceres (%d vegades).' % repeticions}


# ---------- 8. Els hiverns de MODIS des del 2024-25, a part (òrbites endarrerides, sol més baix)
MESOS_HIVERN = (11, 12, 1, 2)
MODIS_PRIMER, MODIS_CANVI = 2017, 2024     # primera temporada de Sentinel-2 i primera amb les òrbites endarrerides
MIN_VIST = 50                              # % de la zona que han de veure tots dos (com la sèrie de Sentinel-2)
ZONA_OMBRA = 'Vessant Nord del Cadí - Moixeró'


def modis_hiverns():
    """MODIS de novembre a febrer, fins al 2023-24 i cada temporada des del 2024-25, amb dues referències:
    - Sentinel-2: diferència en punts (MODIS - Sentinel-2) del % nevat de la zona els dies d'imatge de Sentinel-2. Amb la
      sèrie de MODIS sense corregir (Terra + Aqua, suavitzada) i amb la que surt a Clima, corregida amb VIIRS
      (scripts/clima_viirs.py). «correccio»: error absolut mitjà de totes dues a les 7 zones. Només dies que tots dos veuen almenys el 50 % (Sentinel-2, de la
      zona; MODIS, de tota l'àrea).
    - Estacions XEMA: només Terra, i només els dies i estacions que també veu clar Sentinel-2."""
    serie = llegeix('serie.json')
    dif, dif_c = {}, {}                     # zona -> temporada -> diferències (MODIS, i la sèrie corregida amb VIIRS)
    errors = {'nov_des': [], 'gen_feb': []}  # error absolut (MODIS, corregida) de cada zona i dia de les temporades corregides
    clima, originals = {}, {}
    for d in serie['dies']:
        data = dt.date.fromisoformat(d['data'])
        t = temporada(d['data'])
        if data.month not in MESOS_HIVERN or t < MODIS_PRIMER:
            continue
        if t not in clima:
            try:
                clima[t] = llegeix('clima', 'temporada_%d.json' % t)
            except OSError:
                clima[t] = None
        corr = clima[t]
        if not corr:
            continue
        c = originals.setdefault(t, original(corr))
        i = (data - dt.date.fromisoformat(c['inici'])).days
        clar = c['modis']['clar']
        if not 0 <= i < len(clar) or clar[i] is None or clar[i] < MIN_VIST:
            continue
        for z in c['modis']['zones']:
            s = d['zones'].get(z) or {}
            m = c['modis']['zones'][z]['total'][i]
            if m is None or s.get('pct_nevat') is None or (s.get('pct_sense_dades') or 0) > 100 - MIN_VIST:
                continue
            dif.setdefault(z, {}).setdefault(t, []).append(m - s['pct_nevat'])
            if corr['modis'].get('correccio'):
                m2 = corr['modis']['zones'][z]['total'][i]
                dif_c.setdefault(z, {}).setdefault(t, []).append(m2 - s['pct_nevat'])
                if z != ZT:
                    errors['nov_des' if data.month >= 11 else 'gen_feb'].append((abs(m - s['pct_nevat']), abs(m2 - s['pct_nevat'])))
    s2, md = {}, {}
    for r in parelles_clares():
        if int(r['data'][5:7]) in MESOS_HIVERN and temporada(r['data']) >= MODIS_PRIMER:
            (s2 if r['sensor'] == 'Sentinel-2' else md)[(r['codi_estacio'], r['data'])] = r
    comuns = [k for k in s2 if k in md]

    def grup(ts):
        out = {'temporades': ['%d-%02d' % (t, (t + 1) % 100) for t in (ts[0], ts[-1])], 'sentinel2': {}, 'estacions': None}
        for clau, z in (('area', ZT), ('cadi', ZONA_OMBRA)):
            per = {t: dif.get(z, {}).get(t) for t in ts}
            tots = [v for l in per.values() if l for v in l]
            if tots:
                mt = [st.mean(l) for l in per.values() if l]
                out['sentinel2'][clau] = {'dif_punts': round(st.mean(tots), 1), 'n': len(tots),
                                          'min_temporada': round(min(mt), 1), 'max_temporada': round(max(mt), 1)}
                nous = [v for t in ts for v in dif_c.get(z, {}).get(t) or []]
                if len(nous) == len(tots):
                    out['sentinel2'][clau]['dif_corregida'] = round(st.mean(nous), 1)
        ks = [k for k in comuns if temporada(k[1]) in ts]
        if ks:
            par = lambda q: matriu_parelles([(q[k]['satel_lit_neu'] == '1', q[k]['neu_terreny'] == '1') for k in ks])
            a, b = par(md), par(s2)
            fn = {}
            for k in ks:
                if s2[k]['neu_terreny'] == '1' and s2[k]['satel_lit_neu'] == '0' and md[k]['satel_lit_neu'] == '0':
                    fn[s2[k]['estacio']] = fn.get(s2[k]['estacio'], 0) + 1
            pitjor = max(sorted(fn), key=fn.get) if fn else None
            out['estacions'] = {'n': a['n'], 'exactitud_modis': round(a['exactitud'], 3), 'kappa_modis': round(a['kappa'], 2),
                                'exactitud_s2': round(b['exactitud'], 3), 'kappa_s2': round(b['kappa'], 2),
                                'cap_dels_dos_veu_neu': sum(fn.values()), 'pitjor_estacio': pitjor,
                                'pitjor_n': fn.get(pitjor, 0)}
        return out
    ultima = max((t for z in dif.values() for t in z), default=None)
    if ultima is None:
        return None
    return {'mesos': list(MESOS_HIVERN), 'min_vist_pct': MIN_VIST, 'zona_ombra': ZONA_OMBRA,
            'correccio': {k: {'n': len(v), 'error_modis': round(st.mean(a for a, _ in v), 1), 'error_corregida': round(st.mean(b for _, b in v), 1)}
                          for k, v in errors.items() if v},
            'abans': grup(list(range(MODIS_PRIMER, MODIS_CANVI))),
            'despres': [grup([t]) for t in range(MODIS_CANVI, ultima + 1)]}


def main():
    est, gruix = estacions_i_gruix()
    out = {'versio': VERSIO, 'generat': dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'),
           'estacions': {k: {'nom': e['nom'], 'alt': e['alt'], 'zona': e.get('zona')} for k, e in est.items()},
           'fusio': valida_fusio(est, gruix),
           'cota_estacions': valida_cota(est),
           'regla_isoterma': valida_regla(),
           'erhin': valida_erhin(),
           'habitual': dispersio_habitual(),
           'soroll_superficie': soroll_superficie(),
           's2_modis': s2_modis(),
           'representativitat': representativitat(),
           'modis_hiverns': modis_hiverns()}
    out['cota_prevista'] = valida_previsio(out['regla_isoterma'].get('casos', []))
    out['episodis'] = valida_episodis(est, gruix, out['soroll_superficie'])
    with open(D('validacio_productes.json'), 'w', encoding='utf-8') as fh:
        json.dump(out, fh, ensure_ascii=False, indent=1)
    sense = dict(out)
    sense['fusio'] = {k: v for k, v in out['fusio'].items() if k != 'estacions'}
    sense['regla_isoterma'] = {k: v for k, v in out['regla_isoterma'].items() if k != 'casos'}
    sense['erhin'] = {k: v for k, v in (out['erhin'] or {}).items() if k != 'setmanes'}
    sense.pop('estacions', None)
    print(json.dumps(sense, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main()
