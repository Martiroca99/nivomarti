#!/usr/bin/env python3
"""Catàleg de les grans nevades i fusions des del 2000 (cronica.html, «Les grans nevades des del 2000»).

No fa servir Earth Engine: només llegeix dades que el web ja té i escriu dades/episodis.json.
  python scripts/episodis.py

FONTS
  * MODIS (context des del 2000, 500 m): dades/clima/temporada_AAAA.json, modis.zones[z].total (% nevat diari de
    cada zona, per sobre dels 1.000 m) i modis.clar (% de tota l'àrea sense núvols aquell dia). Atenció: clima_neu.py
    ja interpola els dies ennuvolats i suavitza la sèrie (gaussiana, σ = 2 dies); per això només es comparen dies
    clars (modis.clar ≥ 50 %), on el valor és sobretot observat.
  * ERA5-Land (context, ~9 km): era5[z].neu (neu caiguda, mm d'aigua/dia) i era5[z].fusio (fusió, mm/dia).
  * XEMA: xema.isoterma (isoterma de 0 °C diària). Només es dona com a dada de l'episodi, mai per a tendències
    (la sèrie té canvis de xarxa).
  * Àrees de zona: dades/clima/resum.json arees_km2 (km² per sobre dels 1.000 m).
  * Sentinel-2 (20 m, des del 7-XI-2017): dades/serie.json, neu_est_ha de Tota l'àrea, per confirmar l'episodi.
  * Validació: gruix de neu diari de les estacions XEMA (dades/validacio/temporada_AAAA.json, files «modis»; són les
    mateixes dades que dades/validacio_parelles.csv) i zona de cada estació (dades/validacio_productes.json).

MÈTODE
  1. Superfície nevada diària S(d) = Σ_z (% nevat_z(d) / 100) × àrea_z, per a les 7 zones.
     Des de la temporada CORREGIDA_DES (2026-27), la sèrie és la corregida amb VIIRS (scripts/clima_viirs.py) i S(d) és
     la de Tota l'àrea, la mateixa que dibuixa clima.html: així els km² de l'episodi i els de la pàgina són els mateixos.
     Les temporades anteriors (també 2024-25 i 2025-26) continuen amb la de MODIS sense corregir.
  2. Soroll: canvis S(j) − S(i) entre dos dies clars separats L = 1..7 dies (de novembre a maig), en períodes en
     què cap zona té més de 0,5 mm/dia de neu caiguda ERA5-Land (del dia abans d'i fins a j). Sense nevada, la
     superfície no pot créixer de debò: el que creix és soroll (núvols mal classificats, interpolació).
       - Llindar de nevada = percentil 95 dels canvis de 3 dies (LLINDAR_NEU_KM2, el calcula l'script i el desa a
         episodis.json → metode.llindar_nevada_km2). També es desa el p95 de cada L per comprovar que no depèn de L.
       - Llindar de fusió ràpida = percentil 5 dels canvis de L dies en els mateixos períodes (sense nevada sí que
         hi ha fusió normal, i creix amb L): una fusió és «ràpida» si la neu recula més que el 95 % dels períodes
         sense nevada de la mateixa durada.
     Per zona es calcula igual el p95 dels canvis de 3 dies: una zona està «afectada» si guanya (o perd) més que el
     seu soroll.
  3. Candidats: totes les parelles de dies clars (a, b) amb 1 ≤ b − a ≤ 7 (MODIS no veu a través dels núvols: es
     compara el dia clar d'abans amb el primer dia clar de després, dins de 7 dies).
       - Nevada: S(b) − S(a) ≥ llindar de nevada i ERA5-Land ≥ 0,5 mm de neu caiguda algun dia de [a, b] en alguna zona.
       - Fusió ràpida: S(b) − S(a) ≤ llindar de fusió de L = b − a i ERA5-Land ≥ 0,5 mm de fusió algun dia, o la
         isoterma XEMA ≥ 2.500 m algun dia.
  4. Episodis solapats es fusionen: es pren el candidat més gran, es descarten tots els que se li solapen, i així
     successivament. Després la finestra s'estreny (a cap endavant, b cap enrere, sempre a dies clars) mentre
     conservi ≥ 90 % del canvi. Dates de l'episodi: els dies amb neu caiguda ERA5 ≥ 0,5 mm dins (a, b] (nevada; MODIS passa
     al matí) o de a a b (fusió); finestra d'observació: a i b.
  5. Magnitud = km² guanyats o perduts entre a i b. Neu caiguda = suma ERA5-Land de tota l'àrea a [a, b] (mm).
  6. Signatura (només nevades): guany relatiu de cada zona g_z = max(ΔS_z, 0) / àrea_z. Oest W = mitjana de g
     d'Aran i Ribagorçana; est E = mitjana de g de Ter-Freser i Perafita. Índex dipol = (W − E) / (W + E), de −1 a
     +1. Classe: «atlàntica» si dipol ≥ +1/3 (l'oest guanya almenys el doble que l'est en proporció) i alguna zona
     de l'oest està afectada; «mediterrània» si dipol ≤ −1/3 i alguna de l'est està afectada; «general» si no i
     almenys 6 de les 7 zones estan afectades; «local» la resta. Per temporada: % de km² guanyats per classe.
  7. Sentinel-2 (des del 7-XI-2017): última imatge (≤ 50 % sense dades) fins al dia abans de la neu (o a), no més
     de 10 dies abans, i primera imatge des del dia després de la neu (o b), no més de 10 dies després. «sí» si
     el canvi Sentinel-2 té el mateix signe i supera el soroll entre imatges (p90, 124 km²,
     validacio_productes.json soroll_superficie); «no» si no; «n.a.» si no hi ha parella d'imatges.
  8. Rànquing de cada episodi dins el seu tipus des del 2000 i dins la seva temporada (per km²).
  9. Validació amb la XEMA (estacions ≥ 1.900 m amb zona), temporades amb gruix diari (des del 2016):
       - de les nevades: % amb ≥ 5 cm de neu nova (màxim dins (a, b] − gruix del dia a) en alguna estació d'una
         zona afectada; i el mateix per a finestres de la mateixa durada sense episodi (atzar);
       - a l'inrevés: de les nevades de les estacions (alguna estació guanya ≥ 5 cm, o ≥ 20 cm, en ≤ 3 dies; els dies
         seguits s'ajunten), % que cauen dins d'un episodi detectat.
  Opcional no fet: correlació amb l'índex NAO d'hivern (el servidor de la NOAA no és accessible des del procés).

LIMITACIONS
  * km² guanyats ≠ quantitat de neu: una nevada molt gruixuda sobre un terreny ja blanc guanya pocs km²; una nevada
    prima i baixa a la tardor en guanya molts. Per això es dona també la neu caiguda ERA5-Land.
  * MODIS (500 m) i ERA5 (9 km) són context; les xifres principals del web són Sentinel-2.
  * El suavitzat de clima_neu.py reparteix els salts en ±5 dies: els km² poden quedar una mica curts.
"""
import datetime as dt
import glob
import json
import os

from modis_original import original

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOT = "Tota l'àrea"
OEST = ['Aran - Franja Nord de la Pallaresa', 'Ribagorçana - Vall Fosca']
EST = ['Ter - Freser', 'Perafita - Puigpedrós']
CLAR_MIN = 50          # % de l'àrea sense núvols perquè un dia MODIS compti
MAX_DIES = 7           # dies màxims entre el dia clar d'abans i el de després
ERA5_MM = 0.5          # mm/dia de neu caiguda (o fusió) ERA5-Land perquè un dia compti com a nevada (o fusió)
ISOTERMA_ALTA = 2500   # m: isoterma XEMA que també admet una fusió
P_NEU, P_FUSIO = 95, 5 # percentils del soroll
L_REF = 3              # dies de la finestra de referència del llindar de nevada
ESTRENY = 0.9          # la finestra s'estreny mentre conservi el 90 % del canvi
DIPOL = 1 / 3          # |dipol| per sobre: entrada atlàntica o mediterrània
ZONES_GENERAL = 6      # zones afectades (de 7) perquè sigui general
CORREGIDA_DES = 2026   # primera temporada amb la sèrie corregida amb VIIRS (vegeu MÈTODE, 1)
S2_DIES = 10           # dies màxims entre la neu i la imatge Sentinel-2
S2_NUVOLS = 50         # % sense dades màxim d'una imatge Sentinel-2
S2_SOROLL_KM2 = 124    # p90 del soroll entre imatges Sentinel-2 (validacio_productes.json, si no hi és)
GRUIX_CM, GRUIX_FORT_CM, ALT_MIN = 5, 20, 1900


def llegeix(*p):
    with open(os.path.join(ARREL, *p), encoding='utf-8') as f:
        return json.load(f)


def pctl(v, p):
    v = sorted(v)
    if not v:
        return None
    k = (len(v) - 1) * p / 100
    f = int(k)
    c = min(f + 1, len(v) - 1)
    return v[f] + (v[c] - v[f]) * (k - f)


def nom_temporada(a):
    return '%d-%02d' % (a, (a + 1) % 100)


class Temporada:
    def __init__(self, t, arees, zones):
        self.any = t['temporada']
        self.ini = dt.date.fromisoformat(t['inici'])
        self.clar = t['modis']['clar']
        self.n = len(self.clar)
        m = t['modis']['zones']
        self.zones = zones
        self.pz = {z: [None if x is None else x / 100 * arees[z]['total'] for x in m[z]['total']] for z in zones}
        self.S = [None if any(self.pz[z][i] is None for z in zones) else sum(self.pz[z][i] for z in zones)
                  for i in range(self.n)]
        if self.any >= CORREGIDA_DES:       # la sèrie de tota l'àrea, la de la pàgina, i no la suma de zones
            tot = m[TOT]['total']
            self.S = [None if s is None or tot[i] is None else tot[i] / 100 * arees[TOT]['total'] for i, s in enumerate(self.S)]
        self.era = t['era5']
        self.iso = (t.get('xema') or {}).get('isoterma') or []

    def data(self, i):
        return (self.ini + dt.timedelta(days=i)).isoformat()

    def es_clar(self, i):
        return 0 <= i < self.n and (self.clar[i] or 0) >= CLAR_MIN and self.S[i] is not None

    def era5(self, var, i, zona=None):
        """mm/dia ERA5-Land; sense zona, el màxim de les 7. None si encara no hi ha dada."""
        zs = [zona] if zona else self.zones
        v = []
        for z in zs:
            s = (self.era.get(z) or {}).get(var) or []
            if i >= len(s) or s[i] is None:
                return None
            v.append(s[i])
        return max(v)

    def iso_dia(self, i):
        return self.iso[i] if 0 <= i < len(self.iso) else None


def soroll(temps):
    """Canvis entre dies clars en períodes sense neu caiguda: per L i per zona."""
    per_l = {L: [] for L in range(1, MAX_DIES + 1)}
    per_z = {}
    for T in temps:
        for i in range(T.n):
            if (T.ini + dt.timedelta(days=i)).month in (6, 7, 8, 9, 10) or not T.es_clar(i):
                continue
            for L in range(1, MAX_DIES + 1):
                j = i + L
                if not T.es_clar(j):
                    continue
                neu = [T.era5('neu', k) for k in range(max(i - 1, 0), j + 1)]
                if any(x is None for x in neu) or max(neu) > ERA5_MM:
                    continue
                per_l[L].append(T.S[j] - T.S[i])
                if L == L_REF:
                    for z in T.zones:
                        per_z.setdefault(z, []).append(T.pz[z][j] - T.pz[z][i])
    return per_l, per_z


def nevant(T, a, b):
    return any((T.era5('neu', k) or 0) >= ERA5_MM for k in range(a, b + 1))


def fonent(T, a, b):
    return (any((T.era5('fusio', k) or 0) >= ERA5_MM for k in range(a, b + 1))
            or any((T.iso_dia(k) or 0) >= ISOTERMA_ALTA for k in range(a, b + 1)))


def detecta(T, llindar_neu, llindar_fusio, soroll_z):
    cand = {'nevada': [], 'fusio': []}
    for a in range(T.n):
        if not T.es_clar(a):
            continue
        for L in range(1, MAX_DIES + 1):
            b = a + L
            if not T.es_clar(b):
                continue
            d = T.S[b] - T.S[a]
            if d >= llindar_neu and nevant(T, a, b):
                cand['nevada'].append((d, a, b))
            elif d <= llindar_fusio[L] and fonent(T, a, b):
                cand['fusio'].append((d, a, b))
    out = []
    for tipus, c in cand.items():
        c.sort(key=lambda x: (-abs(x[0]), x[2] - x[1], x[1]))
        triats = []
        for d, a, b in c:
            if all(b <= a2 or a >= b2 for _, a2, b2 in triats):
                triats.append((d, a, b))
        ok = nevant if tipus == 'nevada' else fonent
        for d, a, b in triats:
            # Estreny la finestra mentre conservi el 90 % del canvi (i la neu caiguda o la fusió)
            canvi = True
            while canvi:
                canvi = False
                for k in range(a + 1, b):
                    if T.es_clar(k) and abs(T.S[b] - T.S[k]) >= ESTRENY * abs(d) and (T.S[b] - T.S[k]) * d > 0 and ok(T, k, b):
                        a, canvi = k, True
                        break
                for k in range(b - 1, a, -1):
                    if T.es_clar(k) and abs(T.S[k] - T.S[a]) >= ESTRENY * abs(d) and (T.S[k] - T.S[a]) * d > 0 and ok(T, a, k):
                        b, canvi = k, True
                        break
            out.append(episodi(T, tipus, a, b, soroll_z))
    return out


def episodi(T, tipus, a, b, soroll_z):
    d = T.S[b] - T.S[a]
    dz = {z: T.pz[z][b] - T.pz[z][a] for z in T.zones}
    signe = 1 if tipus == 'nevada' else -1
    afect = [z for z in T.zones if signe * dz[z] >= soroll_z[z]]
    rel = {z: max(signe * dz[z], 0) / area_zona(T, z) for z in T.zones}
    w = sum(rel[z] for z in OEST) / len(OEST)
    e = sum(rel[z] for z in EST) / len(EST)
    dip = (w - e) / (w + e) if w + e > 0 else 0.0
    neu = [T.era5('neu', k, TOT) for k in range(a, b + 1)]
    fus = [T.era5('fusio', k, TOT) for k in range(a, b + 1)]
    if tipus == 'nevada':
        # Dies de la nevada: els de (a, b] amb neu caiguda (el pas de MODIS és al matí); si no n'hi ha, el dia a
        dies = [k for k in range(a + 1, b + 1) if (T.era5('neu', k) or 0) >= ERA5_MM] or [a]
    else:
        dies = list(range(a, b + 1))
    iso_v = [T.iso_dia(k) for k in dies if T.iso_dia(k) is not None]
    ep = {
        'tipus': tipus, 'temporada': T.any,
        'inici': T.data(dies[0]), 'fi': T.data(dies[-1]),
        'abans': T.data(a), 'despres': T.data(b),
        'km2': round(abs(d)), 'km2_abans': round(T.S[a]), 'km2_despres': round(T.S[b]),
        'zones': afect,
        'zones_km2': {z: round(dz[z]) for z in T.zones},
        'zones_pct': {z: round(100 * dz[z] / area_zona(T, z), 1) for z in T.zones},
        'dipol': round(dip, 2),
        'neu_mm': round(sum(x or 0 for x in neu), 1) if any(x is not None for x in neu) else None,
        'fusio_mm': round(sum(x or 0 for x in fus), 1) if any(x is not None for x in fus) else None,
    }
    if iso_v:
        ep['isoterma'] = round(sum(iso_v) / len(iso_v) / 10) * 10 if tipus == 'nevada' else round(max(iso_v) / 10) * 10
    if tipus == 'nevada':
        oest = any(z in afect for z in OEST)
        est = any(z in afect for z in EST)
        if dip >= DIPOL and oest:
            ep['classe'] = 'atlantica'
        elif dip <= -DIPOL and est:
            ep['classe'] = 'mediterrania'
        elif len(afect) >= ZONES_GENERAL:
            ep['classe'] = 'general'
        else:
            ep['classe'] = 'local'
    return ep


AREES = {}


def area_zona(T, z):
    return AREES[z]


def sentinel2(ep, s2, soroll_s2):
    if ep['despres'] < '2017-11-07':
        return {'confirmat': 'n.a.'}
    if ep['tipus'] == 'nevada':
        d0 = dt.date.fromisoformat(ep['inici']) - dt.timedelta(days=1)
        d1 = dt.date.fromisoformat(ep['fi']) + dt.timedelta(days=1)
    else:
        d0, d1 = dt.date.fromisoformat(ep['abans']), dt.date.fromisoformat(ep['despres'])
    ant = [x for x in s2 if d0 - dt.timedelta(days=S2_DIES) <= x[0] <= d0]
    seg = [x for x in s2 if d1 <= x[0] <= d1 + dt.timedelta(days=S2_DIES)]
    if not ant or not seg:
        return {'confirmat': 'n.a.'}
    a, b = ant[-1], seg[0]
    dif = b[1] - a[1]
    ok = dif >= soroll_s2 if ep['tipus'] == 'nevada' else dif <= -soroll_s2
    return {'confirmat': 'sí' if ok else 'no', 's2_abans': a[0].isoformat(), 's2_despres': b[0].isoformat(),
            's2_km2': round(dif)}


def gruix_estacions():
    est = llegeix('dades', 'validacio_productes.json')['estacions']
    gruix = {}
    for f in sorted(glob.glob(os.path.join(ARREL, 'dades', 'validacio', 'temporada_*.json'))):
        with open(f, encoding='utf-8') as fh:
            t = json.load(fh)
        for fila in t.get('modis') or []:
            if fila[2] is not None:
                gruix.setdefault(fila[0], {})[fila[1]] = float(fila[2])
    sts = {k: e for k, e in est.items() if e.get('zona') and e['alt'] >= ALT_MIN and k in gruix}
    return sts, gruix


def neu_nova(g, a, b):
    """Màxim gruix dins (a, b] menys el gruix del dia a (cm); None si falta."""
    ga = g.get(a.isoformat())
    if ga is None:
        return None
    v = [g.get((a + dt.timedelta(days=n)).isoformat()) for n in range(1, (b - a).days + 1)]
    v = [x for x in v if x is not None]
    return max(v) - ga if v else None


def valida(eps, temps, sts, gruix):
    pc = lambda x, n: round(100 * x / n) if n else None
    dates_g = sorted({d for g in gruix.values() for d in g})
    if not dates_g:
        return None
    g0, g1 = dates_g[0], dates_g[-1]
    nev = [e for e in eps if e['tipus'] == 'nevada' and g0 <= e['abans'] and e['despres'] <= g1]
    n = ok = 0
    for e in nev:
        a, b = dt.date.fromisoformat(e['abans']), dt.date.fromisoformat(e['despres'])
        v = [neu_nova(gruix[k], a, b) for k, s in sts.items() if s['zona'] in e['zones']]
        v = [x for x in v if x is not None]
        if not v:
            continue
        n += 1
        ok += max(v) >= GRUIX_CM
    # Atzar: finestres de 3 dies (la durada típica) que no toquen cap episodi de nevada, de novembre a maig
    ocupat = set()
    for e in eps:
        if e['tipus'] == 'nevada':
            a, b = dt.date.fromisoformat(e['abans']), dt.date.fromisoformat(e['despres'])
            for k in range(-1, (b - a).days + 2):
                ocupat.add((a + dt.timedelta(days=k)).isoformat())
    n0 = ok0 = 0
    d = dt.date.fromisoformat(g0)
    while d.isoformat() <= g1:
        b = d + dt.timedelta(days=3)
        if d.month in (11, 12, 1, 2, 3, 4, 5) and not any((d + dt.timedelta(days=k)).isoformat() in ocupat for k in range(4)):
            v = [neu_nova(gruix[k], d, b) for k in sts]
            v = [x for x in v if x is not None]
            if v:
                n0 += 1
                ok0 += max(v) >= GRUIX_CM
        d += dt.timedelta(days=3)
    # A l'inrevés: nevades a les estacions (≥ 5 i ≥ 20 cm en ≤ 3 dies), només dies amb MODIS (temporades amb dades)
    finestres = [(dt.date.fromisoformat(e['abans']), dt.date.fromisoformat(e['despres'])) for e in eps if e['tipus'] == 'nevada']
    rev = {}
    for llindar in (GRUIX_CM, GRUIX_FORT_CM):
        dies = []
        for k in sts:
            g = gruix[k]
            for ds, x in g.items():
                dd = dt.date.fromisoformat(ds)
                if dd.month not in (11, 12, 1, 2, 3, 4, 5):
                    continue
                prev = [g.get((dd - dt.timedelta(days=m)).isoformat()) for m in (1, 2, 3)]
                prev = [p for p in prev if p is not None]
                if prev and x - min(prev) >= llindar:
                    dies.append(dd)
        dies = sorted(set(dies))
        events = []
        for dd in dies:
            if events and (dd - events[-1][1]).days <= 1:
                events[-1][1] = dd
            else:
                events.append([dd, dd])
        # Només esdeveniments que el catàleg podia veure (dins d'una temporada MODIS amb dades)
        events = [ev for ev in events if ev[0].isoformat() >= g0]
        trobat = sum(1 for e0, e1 in events if any(a - dt.timedelta(days=1) <= e1 and e0 <= b + dt.timedelta(days=1) for a, b in finestres))
        rev['%d_cm' % llindar] = {'n': len(events), 'dins_episodi_pct': pc(trobat, len(events))}
    return {'periode': [g0, g1], 'estacions': sorted(sts), 'alt_min_m': ALT_MIN, 'gruix_cm': GRUIX_CM,
            'nevades': {'n': n, 'amb_neu_nova_pct': pc(ok, n)},
            'atzar_3_dies': {'n': n0, 'amb_neu_nova_pct': pc(ok0, n0)},
            'nevades_estacions': rev}


def main():
    resum = llegeix('dades', 'clima', 'resum.json')
    AREES.update({z: v['total'] for z, v in resum['arees_km2'].items()})
    zones = [z for z in resum['zones'] if z != TOT]
    temps = []
    for f in sorted(glob.glob(os.path.join(ARREL, 'dades', 'clima', 'temporada_*.json'))):
        with open(f, encoding='utf-8') as fh:
            t = json.load(fh)
        if t.get('exemple') or not t.get('modis'):
            continue
        temps.append(Temporada(t if t['temporada'] >= CORREGIDA_DES else original(t), resum['arees_km2'], zones))
    per_l, per_z = soroll(temps)
    llindar_neu = pctl(per_l[L_REF], P_NEU)
    llindar_fusio = {L: pctl(v, P_FUSIO) for L, v in per_l.items()}
    soroll_z = {z: pctl(v, P_NEU) for z, v in per_z.items()}

    eps = []
    for T in temps:
        eps += detecta(T, llindar_neu, llindar_fusio, soroll_z)
    eps.sort(key=lambda e: (e['inici'], e['tipus']))

    try:
        vp = llegeix('dades', 'validacio_productes.json')
        soroll_s2 = ((vp.get('soroll_superficie') or {}).get('p90_km2')) or S2_SOROLL_KM2
    except OSError:
        soroll_s2 = S2_SOROLL_KM2
    serie = llegeix('dades', 'serie.json')
    s2 = sorted((dt.date.fromisoformat(d['data']), d['zones'][TOT]['neu_est_ha'] / 100) for d in serie['dies']
                if (d['zones'].get(TOT) or {}).get('neu_est_ha') is not None
                and (d['zones'][TOT].get('pct_sense_dades') or 0) <= S2_NUVOLS)
    for e in eps:
        e.update(sentinel2(e, s2, soroll_s2))

    # Rànquings i ids
    for tipus in ('nevada', 'fusio'):
        v = sorted([e for e in eps if e['tipus'] == tipus], key=lambda e: (-e['km2'], e['inici']))
        for i, e in enumerate(v):
            e['rang'] = i + 1
        for T in temps:
            vt = [e for e in v if e['temporada'] == T.any]
            for i, e in enumerate(vt):
                e['rang_temporada'] = i + 1
    for e in eps:
        e['id'] = ('N' if e['tipus'] == 'nevada' else 'F') + e['inici'].replace('-', '')

    # Resum per temporada
    temporades = {}
    for T in temps:
        nv = [e for e in eps if e['temporada'] == T.any and e['tipus'] == 'nevada']
        fs = [e for e in eps if e['temporada'] == T.any and e['tipus'] == 'fusio']
        tot = sum(e['km2'] for e in nv)
        per = {c: sum(e['km2'] for e in nv if e['classe'] == c) for c in ('atlantica', 'mediterrania', 'general', 'local')}
        temporades[str(T.any)] = {
            'nom': nom_temporada(T.any), 'nevades': len(nv), 'fusions': len(fs), 'km2_nevades': tot,
            'pct_km2': {c: (round(100 * x / tot) if tot else None) for c, x in per.items()},
            'n_classe': {c: sum(1 for e in nv if e['classe'] == c) for c in per},
            'completa': T.n >= 300,
        }

    sts, gruix = gruix_estacions()
    val = valida(eps, temps, sts, gruix)
    nev = [e for e in eps if e['tipus'] == 'nevada']
    s2v = [e for e in eps if e.get('confirmat') in ('sí', 'no')]
    out = {
        'actualitzat': dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'),
        'font': 'MODIS (context des del 2000), ERA5-Land, isoterma XEMA; Sentinel-2 per confirmar des del 2017',
        'metode': {
            'llindar_nevada_km2': round(llindar_neu),
            'llindar_nevada_per_dies_km2': {str(L): round(pctl(v, P_NEU)) for L, v in per_l.items()},
            'llindar_fusio_km2': {str(L): round(x) for L, x in llindar_fusio.items()},
            'n_soroll': {str(L): len(v) for L, v in per_l.items()},
            'soroll_zona_km2': {z: round(x, 1) for z, x in soroll_z.items()},
            'clar_min_pct': CLAR_MIN, 'max_dies': MAX_DIES, 'era5_mm': ERA5_MM, 'isoterma_alta_m': ISOTERMA_ALTA,
            'dipol': round(DIPOL, 3), 'zones_general': ZONES_GENERAL, 'oest': OEST, 'est': EST,
            's2_soroll_km2': soroll_s2, 's2_dies': S2_DIES,
        },
        'arees_km2': {z: AREES[z] for z in zones},
        'n': {'nevades': len(nev), 'fusions': len(eps) - len(nev),
              'classe': {c: sum(1 for e in nev if e['classe'] == c) for c in ('atlantica', 'mediterrania', 'general', 'local')},
              's2_confirmats_pct': round(100 * sum(1 for e in s2v if e['confirmat'] == 'sí') / len(s2v)) if s2v else None,
              's2_amb_parella': len(s2v)},
        'validacio': val,
        'temporades': temporades,
        'episodis': eps,
    }
    with open(os.path.join(ARREL, 'dades', 'episodis.json'), 'w', encoding='utf-8') as fh:
        json.dump(out, fh, ensure_ascii=False, separators=(',', ':'))
    print('Episodis: %d nevades, %d fusions (llindar de nevada %d km²).' % (len(nev), len(eps) - len(nev), round(llindar_neu)))
    if val:
        print('Validació XEMA: %s %% de les nevades amb ≥ %d cm (atzar %s %%); nevades de les estacions dins d\'un episodi: %s'
              % (val['nevades']['amb_neu_nova_pct'], GRUIX_CM, val['atzar_3_dies']['amb_neu_nova_pct'], val['nevades_estacions']))


if __name__ == '__main__':
    main()
