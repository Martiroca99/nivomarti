#!/usr/bin/env python3
"""Comprova el mapa de neu d'Andorra amb el gruix de neu de les seves estacions automàtiques.

  python qualitat/valida_andorra.py --baixa CARPETA     # descarrega l'historial i classifica el píxel de cada estació (unes 2 h)
  python qualitat/valida_andorra.py                     # refà les mètriques a partir de les parelles desades

Font: Servei Meteorològic Nacional d'Andorra, dades obertes (meteo.ad/climatologia). El càlcul de la neu no les fa servir.
Mateix protocol que validacio/valida_neu.py: gruix mitjà de 9 a 12 h UTC del dia de la imatge, i neu a terra a partir de 2 cm.

Aquestes dades són «en procés de validació» i es nota: hi ha sensors que marquen de 3 a 15 cm a l'estiu, amb terra sense neu,
i d'altres que marquen 0 tot l'hivern. Per això cada hivern de cada estació es qualifica abans de comparar res, i sense mirar
el satèl·lit. És fiable si:
  · el setembre d'abans i el juliol de després (els que tinguin dades), nou de cada deu lectures són de SOROLL_MAX cm o menys;
  · i durant l'hivern el sensor ha arribat a marcar GRUIX_MIN cm.
Es treuen les lectures perdudes, que meteo.ad escriu com a 0: vegeu treu_perdudes (scripts/estacions_andorra.py) i neteja.

Escriu andorra/dades/validacio_parelles.csv (totes les parelles, també les dels sensors no fiables) i validacio.json.
"""
import argparse
import collections
import csv
import datetime as dt
import json
import os
import sys
import time

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ARREL, 'scripts'))
import estacions_andorra as est  # noqa: E402

DADES = os.path.join(ARREL, 'andorra', 'dades')
F_PARELLES = os.path.join(DADES, 'validacio_parelles.csv')
F_METRIQUES = os.path.join(DADES, 'validacio.json')
CAMPS = ('codi', 'data', 'gruix_cm', 'neu', 'fiable')
LLINDAR_CM, FINESTRA_UTC = 2, (9, 12)
SOROLL_MAX, GRUIX_MIN = 3, 10
LECTURES_MIN = 100              # d'un mes d'estiu, per jutjar el sensor
CAIGUDA_CM, CAIGUDA_H = 8, 6    # de 8 cm o més a 0 en 6 hores: el sensor ha deixat de llegir


def temporada(data):
    return int(data[:4]) - (data[5:7] < '08')


# ---------------------------------------------------------------- estacions
def neteja(serie):
    """Treu els zeros que són lectures perdudes: els solts i els que comencen amb una caiguda impossible, fins que torna a llegir."""
    out, perdut = [], False
    for t, g in est.treu_perdudes(sorted(serie)):
        if g > 0:
            perdut = False
        elif out and out[-1][1] >= CAIGUDA_CM and t - out[-1][0] <= CAIGUDA_H * 3600:
            perdut = True
        if not perdut:
            out.append((t, g))
    return out


def baixa_gruix(codi, des, fins):
    out = {}
    while des <= fins:
        a = min(des + dt.timedelta(60), fins)
        params = [('estacio', codi), ('dia_desde', des.day), ('mes_desde', des.month), ('any_desde', des.year), ('mesura', 1),
                  ('dia_hasta', a.day), ('mes_hasta', a.month), ('any_hasta', a.year), ('dades', 'gruix_neu'), ('dades', 'temp')]
        for intent in range(4):
            try:
                pagina = est.baixa('/climatologia/list2', params)
                break
            except Exception as e:                   # noqa: BLE001  (també respostes tallades a mitges)
                if intent == 3:
                    raise
                print('  %s: es torna a provar' % e)
                time.sleep(5)
        out.update((f['t'], f['g']) for f in est.llegeix_hores(pagina))
        des = a + dt.timedelta(1)
        time.sleep(0.7)
    return sorted(out.items())


def soroll(serie):
    """El valor que nou de cada deu lectures no superen, o None si n'hi ha massa poques."""
    g = sorted(x for _, x in serie)
    return g[9 * len(g) // 10] if len(g) > LECTURES_MIN else None


def es_fiable(hivern, estius):
    s = [x for x in map(soroll, estius) if x is not None]
    return bool(s) and max(s) <= SOROLL_MAX and max((g for _, g in hivern), default=0) >= GRUIX_MIN


def gruix_dia(hivern):
    dies = collections.defaultdict(list)
    for t, g in hivern:
        q = dt.datetime.fromtimestamp(t, dt.timezone.utc)
        if FINESTRA_UTC[0] <= q.hour <= FINESTRA_UTC[1]:
            dies[q.date().isoformat()].append(g)
    return {d: sum(x) / len(x) for d, x in dies.items()}


# ---------------------------------------------------------------- satèl·lit
def pixels(cau):
    """{data: {codi: 0/1}}: el píxel de 20 m de cada estació, els dies que es veu sense núvols."""
    import neu_regio as a
    from rasterio.warp import transform
    a.configura('andorra')
    c = a.motor.capes_fixes(cau)
    xs, ys = transform('EPSG:4326', a.motor.CRS, [e[3] for e in est.ESTACIONS.values()], [e[2] for e in est.ESTACIONS.values()])
    rc = [(int((c['T'].f - y) / a.motor.RES), int((x - c['T'].c) / a.motor.RES)) for x, y in zip(xs, ys)]
    out = {}
    for d in a.web.llegeix(a.F_SERIE, {})['dies']:
        _, vist, neu = a.motor.calcula(a.motor.imatge(d['data'], 'l1c', c), c)
        out[d['data']] = {k: int(neu[p]) for k, p in zip(est.ESTACIONS, rc) if vist[p]}
        print(d['data'], len(out[d['data']]), flush=True)
    return out


def parelles(px, historial, estius):
    """historial, estius: {codi_any: [(t, cm)]}; els estius, {codi_any_mes}."""
    files = []
    for clau, serie in sorted(historial.items()):
        codi, any_ = clau.split('_')
        hivern = neteja(serie)
        f = es_fiable(hivern, [estius.get('%s_%d_9' % (codi, int(any_)), []), estius.get('%s_%d_7' % (codi, int(any_) + 1), [])])
        files += [(codi, d, round(g, 1), px[d][codi], int(f)) for d, g in sorted(gruix_dia(hivern).items()) if codi in px.get(d, {})]
    return files


def baixa_tot(cau):
    os.makedirs(cau, exist_ok=True)

    def desat(nom, fes):
        f = os.path.join(cau, nom)
        if not os.path.exists(f):
            with open(f + '.tmp', 'w') as s:
                json.dump(fes(), s)
            os.replace(f + '.tmp', f)
        with open(f) as s:
            return json.load(s)

    px = desat('pixels.json', lambda: pixels(cau))
    historial, estius = {}, {}
    ahir = dt.date.today() - dt.timedelta(1)
    for codi in est.ESTACIONS:
        for a in range(temporada(min(px)), temporada(max(px)) + 1):
            k = '%s_%d' % (codi, a)
            historial[k] = desat(k + '.json', lambda: baixa_gruix(codi, dt.date(a, 11, 1), min(dt.date(a + 1, 6, 1), ahir)))
            for any_, m in ((a, 9), (a + 1, 7)):
                if dt.date(any_, m, 30) < ahir:
                    e = '%s_%d_%d' % (codi, any_, m)
                    estius[e] = desat(e + '.json', lambda: baixa_gruix(codi, dt.date(any_, m, 1), dt.date(any_, m, 30)))
    return parelles(px, historial, estius)


# ---------------------------------------------------------------- mètriques
def metriques(files, cm=LLINDAR_CM):
    n = collections.Counter((bool(f[3]), f[2] >= cm) for f in files)
    vp, fp, fn, vn = n[True, True], n[True, False], n[False, True], n[False, False]
    t = vp + fp + fn + vn
    if not t:
        return {'n': 0}
    atzar = ((vp + fp) * (vp + fn) + (fn + vn) * (fp + vn)) / t ** 2
    return {'n': t, 'vp': vp, 'fp': fp, 'fn': fn, 'vn': vn, 'exactitud': round((vp + vn) / t, 4),
            'kappa': round(((vp + vn) / t - atzar) / (1 - atzar), 4) if atzar < 1 else None}


def resum(files):
    bons = [f for f in files if f[4]]
    gruixuda = [f for f in bons if f[2] >= GRUIX_MIN]
    return {'generat': dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'),
            'font': "Servei Meteorològic Nacional d'Andorra (dades obertes)", 'periode': [min(f[1] for f in bons), max(f[1] for f in bons)],
            'parametres': {'llindar_cm': LLINDAR_CM, 'finestra_utc': FINESTRA_UTC, 'soroll_max_cm': SOROLL_MAX, 'gruix_min_cm': GRUIX_MIN},
            'fiables': dict(metriques(bons), hiverns=len({(f[0], temporada(f[1])) for f in bons}), estacions=len({f[0] for f in bons})),
            'sensibilitat': {str(cm): metriques(bons, cm) for cm in (1, 2, 5, 10)},
            'neu_10cm': {'n': len(gruixuda), 'vista': sum(f[3] for f in gruixuda)},
            'tots_els_sensors': metriques(files),
            'estacions': [dict(codi=k, nom=e[0], alt=e[1], **metriques([f for f in bons if f[0] == k])) for k, e in est.ESTACIONS.items()]}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--baixa', metavar='CARPETA', help="on es guarda el que es descarrega; si es talla, continua on era")
    args = ap.parse_args()
    if args.baixa:
        files = baixa_tot(args.baixa)
        with open(F_PARELLES, 'w', newline='', encoding='utf-8') as s:
            w = csv.writer(s, lineterminator='\n')
            w.writerow(CAMPS)
            w.writerows(files)
    with open(F_PARELLES, encoding='utf-8') as s:
        files = [(f['codi'], f['data'], float(f['gruix_cm']), int(f['neu']), int(f['fiable'])) for f in csv.DictReader(s)]
    r = resum(files)
    with open(F_METRIQUES, 'w', encoding='utf-8') as s:
        json.dump(r, s, ensure_ascii=False, separators=(',', ':'))
    print(json.dumps({k: r[k] for k in ('fiables', 'sensibilitat', 'neu_10cm', 'tots_els_sensors')}, indent=1))


if __name__ == '__main__':
    main()
