#!/usr/bin/env python3
"""Estacions de la XEMA amb lectures estranyes. El guardià (revisio/guardia.py) ho mira cada matí.

    python3 revisio/estacions.py                      # fins avui a les 3 h UTC
    python3 revisio/estacions.py 2026-12-20           # com si fos aquell dia

Mira les estacions del mapa (1.400 m o més, Pirineu i Prepirineu, amb sensor de gruix) i només avisa del que un sensor sa
no fa. No diu mai quin valor seria el bo ni toca cap dada del web. Les regles es van provar amb 14 estacions i les lectures
de novembre a maig del 2024-25 i el 2025-26 i les de novembre i desembre del 2026:

  mut      menys d'una quarta part de les lectures de gruix de les últimes 72 hores
  vent     anemòmetre a zero exacte 48 hores seguides o més. Unes hores glaçat és normal a l'hivern: el mapa ja hi posa
           «sense dada» i no cal avisar ningú
  fixa     la mateixa temperatura, a la dècima, 12 hores seguides o més
  salt     el gruix canvia 15 cm o més en unes dues hores i a més es dobla o es redueix a la meitat
  pics     tres lectures de gruix o més en 24 hores que se'n van i tornen (la regla de netejaGruix, comu.js)
  calor    el gruix puja 10 cm o més en 24 hores sense baixar de 3 °C (herba o un objecte sota el sensor)
  valor    un valor impossible: gruix de més de 400 cm, temperatura fora de -35 a 35 °C o vent de més de 250 km/h

Un 0 cm estable no és cap avís, encara que al voltant hi hagi neu: a Espot (2.519 m) i a Salòria el vent escombra la neu.
Tampoc un gruix que no es mou durant dies: a l'hivern n'hi ha de bons de més de set dies.

Un avís és nou si avui es compleix i ahir a la mateixa hora no. L'hora és fixa perquè cap episodi no quedi entre dos dies ni
surti dues vegades, i és a les 3 h UTC perquè el Meteocat publica les lectures amb fins a 50 minuts de retard.
"""
import datetime as dt
import json
import statistics
import sys
import time
import urllib.parse
import urllib.request

BASE = 'https://analisi.transparenciacatalunya.cat/resource/'
ALT_MIN, LAT_MIN = 1400, 42.0          # com xema-mapa.js
GRUIX, TEMP = '38', '32'
VENTS, RATXES = ('30', '48', '46'), ('50', '53', '56')   # a 10, 6 i 2 m
HORA = 3600
DIES = 5                               # 72 hores i un dia més per comparar amb ahir
UTC = dt.timezone.utc


def socrata(taula, **params):
    url = BASE + taula + '.json?' + urllib.parse.urlencode({'$' + k: v for k, v in params.items()})
    for intent in range(3):
        try:
            with urllib.request.urlopen(url, timeout=60) as r:
                return json.load(r)
        except (OSError, ValueError):
            if intent == 2:
                raise
            time.sleep(5)


def segons(text):
    return int(dt.datetime.fromisoformat(text[:19]).replace(tzinfo=UTC).timestamp())


def baixa(ara):
    """({codi: nom}, {codi: {variable: [(segons, valor)]}}) dels últims dies. Una estació sense cap lectura també hi surt."""
    iso = lambda s: dt.datetime.fromtimestamp(s, UTC).strftime('%Y-%m-%dT%H:%M:%S')   # noqa: E731
    # Les que han donat gruix en els últims 30 dies: si una calla del tot, encara hi és
    codis = [r['codi_estacio'] for r in socrata('nzvn-apee', select='distinct codi_estacio', limit=500,
             where=f"codi_variable='{GRUIX}' AND data_lectura >= '{iso(ara - 30 * 24 * HORA)}' AND data_lectura <= '{iso(ara)}'")]
    noms = {}
    for e in socrata('yqwd-vj5e', select='codi_estacio, nom_estacio, altitud, latitud', limit=1000):
        if e['codi_estacio'] in codis and float(e['altitud']) >= ALT_MIN and float(e['latitud']) >= LAT_MIN:
            noms[e['codi_estacio']] = f"{e['nom_estacio'].split(' (')[0]} ({float(e['altitud']):,.0f} m)".replace(',', '.')
    if len(noms) < 5:
        raise RuntimeError(f'només {len(noms)} estacions amb gruix')
    series = {c: {} for c in noms}
    files = socrata('nzvn-apee', select='codi_estacio, codi_variable, data_lectura, valor_lectura', order='data_lectura', limit=100000,
                    where="codi_estacio in ('%s') AND codi_variable in ('%s') AND data_lectura > '%s' AND data_lectura <= '%s'" % (
                        "','".join(noms), "','".join((GRUIX, TEMP) + VENTS + RATXES), iso(ara - DIES * 24 * HORA), iso(ara)))
    if not files:
        raise RuntimeError('cap lectura')
    for f in files:
        series[f['codi_estacio']].setdefault(f['codi_variable'], []).append((segons(f['data_lectura']), float(f['valor_lectura'])))
    return noms, series


def tirada_igual(s):
    """(hores, valor) de les últimes lectures seguides amb el mateix valor. Un forat de més de 6 hores talla la tirada."""
    if not s:
        return 0, None
    i = len(s) - 1
    while i and s[i - 1][1] == s[-1][1] and s[i][0] - s[i - 1][0] <= 6 * HORA:
        i -= 1
    return (s[-1][0] - s[i][0]) / HORA, s[-1][1]


def pics(s, des_de):
    """Lectures posteriors a des_de que s'allunyen cap al mateix costat de les 3 hores d'abans i de les 3 de després."""
    n = 0
    for i, (t, y) in enumerate(s):
        abans = [v for u, v in s[max(0, i - 8):i] if t - u <= 3 * HORA]
        despres = [v for u, v in s[i + 1:i + 9] if u - t <= 3 * HORA]
        if t <= des_de or len(abans) < 2 or len(despres) < 2:
            continue
        a, d = statistics.median(abans), statistics.median(despres)
        marge = 8 + 0.1 * max(a, d)
        n += min(y - a, y - d) > marge or max(y - a, y - d) < -marge
    return n


def salt(s, des_de):
    """(abans, després) del canvi de cop més gran posterior a des_de: medianes de quatre lectures a cada banda."""
    millor = None
    for i in range(4, len(s) - 3):
        if s[i][0] <= des_de or s[i + 3][0] - s[i - 4][0] > 6 * HORA:
            continue
        a, d = (statistics.median(v for _, v in s[k:k + 4]) for k in (i - 4, i))
        if abs(d - a) >= 15 and max(a, d) >= 2 * min(a, d) and (not millor or abs(d - a) > abs(millor[1] - millor[0])):
            millor = a, d
    return millor


def mira(series, ara):
    """{regla: text} d'una estació amb les lectures fins a `ara` (segons)."""
    v = {k: [p for p in s if p[0] <= ara] for k, s in series.items()}
    dia, avis = ara - 24 * HORA, {}
    cm = lambda x: f'{x:.0f} cm'   # noqa: E731

    gruix = v.get(GRUIX, [])
    n = sum(t > ara - 72 * HORA for t, _ in gruix)
    if n < 36:                                       # de 144
        avis['mut'] = f'gairebé no dona gruix de neu: {n} lectures de 144 en tres dies'
    bones = [(t, max(0, y)) for t, y in gruix if y <= 400]
    if any(t > dia and y > 400 for t, y in gruix):
        avis['valor'] = 'gruix impossible, de més de 4 metres'
    s = salt(bones, dia)
    if s:
        avis['salt'] = f'el gruix ha passat de {cm(s[0])} a {cm(s[1])} en unes dues hores'
    p = pics(bones, dia)
    if p >= 3:
        avis['pics'] = f'el gruix puja i baixa de cop: {p} lectures soltes en un dia'

    temp = v.get(TEMP, [])
    if any(t > dia and not -35 <= y <= 35 for t, y in temp):
        avis['valor'] = 'temperatura impossible'
    h, valor = tirada_igual(temp)
    if h >= 12:
        avis['fixa'] = f"la temperatura no es mou de {str(valor).replace('.', ',')} °C des de fa {h:.0f} hores"
    calor = [y for t, y in temp if t > dia]
    primeres, ultimes = [y for t, y in bones if dia < t <= dia + 2 * HORA], [y for t, y in bones if t > ara - 2 * HORA]
    if len(calor) >= 36 and min(calor) > 3 and primeres and ultimes:
        puja = statistics.median(ultimes) - statistics.median(primeres)
        if puja >= 10:
            avis['calor'] = f"el gruix ha pujat {cm(puja)} en un dia sense baixar de {str(min(calor)).replace('.', ',')} °C"

    vent = next((v[k] for k in VENTS if v.get(k)), [])
    h, valor = tirada_igual(vent)
    if valor == 0 and h >= 48:
        avis['vent'] = f'el vent marca zero des de fa {h:.0f} hores: anemòmetre glaçat o aturat'
    if any(t > dia and y > 70 for k in VENTS + RATXES for t, y in v.get(k, [])):
        avis['valor'] = 'vent impossible, de més de 250 km/h'
    return avis


def informe(ara=None):
    """{'fins': hora, 'noves': [text], 'en_curs': [text]} de totes les estacions."""
    ara = ara or dt.datetime.now(UTC)
    tall = ara.replace(hour=3, minute=0, second=0, microsecond=0)
    if tall > ara:
        tall -= dt.timedelta(days=1)
    t = int(tall.timestamp())
    noms, series = baixa(t)
    out = {'fins': tall.strftime('%Y-%m-%dT%H:%MZ'), 'estacions': len(noms), 'noves': [], 'en_curs': []}
    for codi, nom in sorted(noms.items(), key=lambda x: x[1]):
        ahir = mira(series[codi], t - 24 * HORA)
        for regla, text in mira(series[codi], t).items():
            out['en_curs' if regla in ahir else 'noves'].append(f'{nom}: {text}')
    return out


if __name__ == '__main__':
    quan = dt.datetime.fromisoformat(sys.argv[1] + 'T04:00:00+00:00') if len(sys.argv) > 1 else None
    print(json.dumps(informe(quan), ensure_ascii=False, indent=1))
