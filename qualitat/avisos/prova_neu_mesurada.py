#!/usr/bin/env python3
"""Prova amb els hiverns passats dels avisos «Ha nevat» del racó (scripts/neu_mesurada.py). No envia res.

  python qualitat/avisos/prova_neu_mesurada.py CARPETA_CAU      (només la biblioteca estàndard; 3 min i, el primer cop, la baixada)

CARPETA_CAU: on es desen les lectures baixades (uns 100 MB), fora del repositori. Escriu qualitat/avisos/prova_neu_mesurada.json.

COM      Es torna a passar cada hivern (novembre-maig) com si fos en directe: tres mirades al dia (6.11, 11.11 i 16.11 UTC, les d'avisos.yml) i només
         amb les lectures que ja s'haurien publicat (50 minuts de retard). La regla és la del mateix fitxer que fa servir avisos.py.
DADES    Lectures de cada mitja hora de la XEMA. Les del 2023-24 i el 2024-25 són gairebé totes en brut, com en directe; les del
         2025-26, ja validades pel Meteocat. Fins al 14-11-2021 el gruix és en mil·límetres.
TRIA     La regla es va decidir amb el 2023-24, el 2024-25 i el 2025-26. Els hiverns del 2012-13 al 2022-23 no es van mirar fins que
         la regla va estar fixada («reserva»).
BO       L'avís és bo si, a més del gruix, ho diu una font que la regla no fa servir: en les 30 hores d'abans, un pluviòmetre de la
         XEMA a menys de 15 km ha recollit 5 mm o més, o ERA5-Land en dona 5 o més de neu a la zona entre aquell dia i el d'abans.
         És dubtós si només s'arriba a 3 mm (o cal anar fins a 30 km), i fals si ni això: neu que hi ha portat el vent o el sensor.
PER ATZAR  Quina part de totes les mirades de l'hivern, amb avís o sense, sortiria com a «bo»: diu quant val la comprovació.
PERDUDES Nevades de la zona que mereixien avís i no en van tenir: el gruix del migdia puja MIN_CM o més d'un dia a l'altre en una de
         les seves estacions, amb 5 mm de precipitació.
"""
import bisect
import datetime as dt
import json
import math
import os
import statistics
import sys
import time
import urllib.parse
import urllib.request
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor

ARREL = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ARREL, 'scripts'))
import neu_mesurada as N  # noqa: E402

SORTIDA = os.path.join(ARREL, 'qualitat', 'avisos', 'prova_neu_mesurada.json')
SOCRATA = 'https://analisi.transparenciacatalunya.cat/resource/nzvn-apee.json?'
PRIMER, TRIATS = 2012, (2023, 2024, 2025)      # l'hivern 2012 és el 2012-13
HORES, RETARD = (6, 11, 16), 3000
BO, DUBTE, HORES_PLUJA = (5, 15), (3, 30), 30      # (mm, km)
PLUJA = '35'
UTC = dt.timezone.utc
# Port del Comte vell, fins al 2023: l'estació d'ara és a 1 km
N.ESTACIONS['Z8'] = ('Port del Comte (fins al 2023)', 2316, 42.1825, 1.5241, (N.PREPIRINEU,))
ZONES = [N.ARAN, N.RIBAGORCANA, N.PALLARESA, N.PERAFITA, N.CADI, N.TER, N.PREPIRINEU, N.TOTA]


def baixa(j):
    cau, c, a = j
    f = os.path.join(cau, '%s_%d.json' % (c, a))
    if not os.path.exists(f):
        out = {}
        for v in (N.GRUIX, N.TEMP, PLUJA):
            q = {'$select': 'data_lectura,valor_lectura', '$limit': 50000, '$where': "codi_variable='%s' AND codi_estacio='%s' AND "
                 "data_lectura>='%d-10-28' AND data_lectura<'%d-06-01'" % (v, c, a, a + 1)}
            for intent in range(4):
                try:
                    with urllib.request.urlopen(SOCRATA + urllib.parse.urlencode(q), timeout=200) as r:
                        out[v] = [(x['data_lectura'][:16], float(x['valor_lectura'])) for x in json.load(r)]
                    break
                except OSError:
                    if intent == 3:
                        raise
                    time.sleep(5)
        with open(f + '.tmp', 'w') as h:
            json.dump(out, h)
        os.replace(f + '.tmp', f)
    with open(f) as h:
        d = json.load(h)
    s = {v: sorted((N.segons(t), y / 10 if v == N.GRUIX and t < '2021-11-15' else y) for t, y in x) for v, x in d.items()}
    return c, s


def tram(s, de, fins):
    """Lectures amb de < t <= fins."""
    return s[bisect.bisect_right(s, (de, math.inf)):bisect.bisect_right(s, (fins, math.inf))]


def hivern(cau, a, ara=None):
    S = dict(baixa((cau, c, a)) for c in N.ESTACIONS)
    S = {c: s for c, s in S.items() if s[N.GRUIX]}
    with open(os.path.join(ARREL, 'dades', 'clima', 'temporada_%d.json' % a), encoding='utf-8') as f:
        T = json.load(f)
    d0, era = dt.date.fromisoformat(T['inici']), T['era5']

    def pluja(c, t, a_km):
        return max((sum(y for _, y in tram(S[d][PLUJA], t - HORES_PLUJA * 3600, t)) for d in S if N.km(c, d) <= a_km), default=0)

    def neu_era5(z, t):
        i, n = (dt.datetime.fromtimestamp(t, UTC).date() - d0).days, era[z]['neu']
        return sum(n[k] or 0 for k in (i - 1, i) if 0 <= k < len(n))

    def confirma(z, est, t, llindar=BO):
        return max(pluja(c, t, llindar[1]) for c in est) >= llindar[0] or neu_era5(z, t) >= llindar[0]

    def nota(z, est, t):
        return 'bons' if confirma(z, est, t) else 'dubtosos' if confirma(z, est, t, DUBTE) else 'falsos'

    mirades, avisos, abans, atzar = [], {z: [] for z in ZONES}, {}, {z: [0, 0] for z in ZONES}
    dia, fi = dt.datetime(a, 11, 1, tzinfo=UTC), dt.datetime(a + 1, 6, 1, tzinfo=UTC)
    while dia < fi:
        mirades += [int(dia.timestamp()) + h * 3600 + 660 for h in HORES]
        dia += dt.timedelta(1)
    for t in mirades:
        if ara and t > ara:
            break
        vist = t - RETARD
        G = {c: N.guany({'g': tram(s[N.GRUIX], t - 28 * 3600, vist), 't': tram(s[N.TEMP], t - 28 * 3600, vist)}, t) for c, s in S.items()}
        neva = N.nevant(G)
        for z in ZONES:
            est = [c for c in S if N.ESTACIONS[c][4] and (z == N.TOTA or z in N.ESTACIONS[c][4])]
            if any(G[c] for c in est):
                atzar[z][0] += 1
                atzar[z][1] += confirma(z, est, t)
            x = N.zona_nova(z, G, neva, abans.get(z), t)
            if x:
                abans[z] = {'quan': t, 'gruix': x['gruix']}
                cm, c = x['est'][0]
                avisos[z].append({'t': t, 'c': c, 'cm': round(cm), 'mes': x['mes'], 'nota': nota(z, [q for _, q in x['est']], t),
                                  'pluja': round(pluja(c, t, BO[1]), 1), 'era5': round(neu_era5(z, t), 1)})
    # Nevades que mereixien avís: de migdia a migdia, amb totes les lectures (també les d'hores després)
    nevades, perdudes = {z: 0 for z in ZONES}, {z: [] for z in ZONES}
    for z in ZONES[:-1]:
        dies = {}
        for c in S:
            if z not in N.ESTACIONS[c][4]:
                continue
            g = {}
            for t, y in S[c][N.GRUIX]:
                if 8 <= t % 86400 / 3600 <= 14 and 0 <= y <= N.MAX_CM:
                    g.setdefault(t // 86400, []).append(y)
            g = {k: statistics.median(v) for k, v in g.items()}
            m = {k: statistics.median(g[q] for q in range(k - 3, k + 4) if q in g) for k in g}
            g = {k: v for k, v in g.items() if abs(v - m[k]) <= max(35, m[k] / 2)}
            for k in g:
                migdia = k * 86400 + 11 * 3600
                if k - 1 in g and g[k] - g[k - 1] >= N.MIN_CM and mirades[0] < migdia and pluja(c, migdia, BO[1]) >= BO[0]:
                    dies.setdefault(k, []).append((round(g[k] - g[k - 1]), c))
        grups = []
        for k in sorted(dies):
            if grups and k - grups[-1][-1] == 1:
                grups[-1].append(k)
            else:
                grups.append([k])
        for q in grups:
            nevades[z] += 1
            t0, t1 = q[0] * 86400 + 11 * 3600, q[-1] * 86400 + 11 * 3600
            if not any(t0 - 60 * 3600 <= x['t'] <= t1 + 30 * 3600 for x in avisos[z]):
                perdudes[z].append((t0, max(x for k in q for x in dies[k])))
    return {'hivern': '%d-%02d' % (a, (a + 1) % 100), 'estacions': sorted(S), 'avisos': avisos, 'nevades': nevades, 'perdudes': perdudes, 'atzar': atzar}


def compta(H, zones):
    A = [x for h in H for z in zones for x in h['avisos'][z]]
    n, v = sum(h['atzar'][z][0] for h in H for z in zones), sum(h['atzar'][z][1] for h in H for z in zones)
    r = {'hiverns': len(H), 'avisos': len(A), **{q: sum(x['nota'] == q for x in A) for q in ('bons', 'dubtosos', 'falsos')}, 'per_atzar_pct': round(100 * v / n) if n else None}
    if zones != [N.TOTA]:
        r.update(nevades=sum(h['nevades'][z] for h in H for z in zones), perdudes=sum(len(h['perdudes'][z]) for h in H for z in zones))
    return r


def quan(t):
    return dt.datetime.fromtimestamp(t, UTC).strftime('%Y-%m-%d %H:%M')


def main():
    cau = sys.argv[1]
    os.makedirs(cau, exist_ok=True)
    ara = int(time.time())
    avui = dt.datetime.fromtimestamp(ara, UTC).date()
    anys = [int(x) for x in sys.argv[2:]] or range(PRIMER, avui.year + (avui.month >= 11))
    with ThreadPoolExecutor(8) as ex:
        list(ex.map(baixa, [(cau, c, a) for a in anys for c in N.ESTACIONS]))
    with ProcessPoolExecutor() as ex:
        H = list(ex.map(hivern, [cau] * len(anys), anys, [ara] * len(anys)))
    zones = ZONES[:-1]
    for h in H:
        r, t = compta([h], zones), compta([h], [N.TOTA])
        print('%s: %d avisos, %d dubtosos i %d falsos; %d nevades, %d sense avís; tot el Pirineu: %d avisos, %d falsos' % (h['hivern'], r['avisos'], r['dubtosos'], r['falsos'], r['nevades'], r['perdudes'], t['avisos'], t['falsos']))
        for z in ZONES:
            for x in h['avisos'][z]:
                if x['nota'] != 'bons':
                    print('   %-8s %-34s %s %s +%d cm, pluja %.1f mm, ERA5 %.1f mm' % (x['nota'][:-2], z, quan(x['t']), N.ESTACIONS[x['c']][0], x['cm'], x['pluja'], x['era5']))
            for t0, (cm, c) in h['perdudes'][z]:
                print('   perduda  %-34s %s %s +%d cm' % (z, quan(t0)[:10], N.ESTACIONS[c][0], cm))
    grups = {'triats': [h for h, a in zip(H, anys) if a in TRIATS], 'reserva': [h for h, a in zip(H, anys) if a < min(TRIATS)], 'actual': [h for h, a in zip(H, anys) if a > max(TRIATS)]}
    R = {'fet': avui.isoformat(), 'regla': {'min_cm': N.MIN_CM, 't_max': N.T_MAX, 'salt': N.SALT, 'veina_cm': N.VEINA_CM, 'veina_km': N.VEINA_KM, 'espera_h': N.ESPERA, 'mes_cm': N.MES_CM},
         'zones': {k: compta(v, zones) for k, v in grups.items() if v}, 'tot_el_pirineu': {k: compta(v, [N.TOTA]) for k, v in grups.items() if v},
         'per_zona': {z: dict(compta(H, [z]), avisos_per_hivern=[len(h['avisos'][z]) for h in H]) for z in ZONES},
         'per_hivern': {h['hivern']: compta([h], zones) for h in H}}
    print(json.dumps({k: R[k] for k in ('zones', 'tot_el_pirineu', 'per_zona')}, ensure_ascii=False, indent=1))
    if len(sys.argv) == 2:
        with open(SORTIDA, 'w', encoding='utf-8') as f:
            json.dump(R, f, ensure_ascii=False, indent=1)


if __name__ == '__main__':
    main()
