"""Rècords automàtics: frases curtes quan la neu d'ara és realment excepcional.

Escriu dades/records.json, que mostren la portada (Avui al Pirineu), la crònica i la story diària.
No fa cap crida a Earth Engine: només llegeix dades/serie.json (Sentinel-2) i dades/clima/temporada_*.json (MODIS).

Regles (conservadores a propòsit; si no es compleixen, no es diu res):
  1. Sentinel-2 (sèrie des de la temporada 2017-18). Superfície nevada de l'última imatge de "Tota l'àrea" contra
     la de les altres temporades el mateix dia, interpolada entre imatges com el % de l'habitual de la portada.
     Només compten les temporades amb una imatge a menys de 8 dies d'aquell dia (interpolació curta), i se'n
     necessiten com a mínim 6. Només es diu si és la més alta o la més baixa de totes, i amb un marge de més
     del 10 % sobre la següent (la interpolació i el núvol donen soroll). Una "més baixa" només
     té sentit si normalment n'hi ha: la mediana de les altres ha de passar de 100 km² (i la "més alta" també).
  2. MODIS (sèrie des del 2000, context climàtic). % nevat de "Tota l'àrea" l'últim dia amb dada i el 50 % de l'àrea vista (no interpolat) contra el
     mateix dia del calendari de les 26 temporades 2000-2025. Es diu si és el valor més alt o més baix de la
     sèrie, o "des del AAAA" si les 10 temporades anteriors o més hi queden totes per sota (o per sobre).
     No es diu res si la mediana d'aquell dia és inferior al 10 % (a la tardor tot és gairebé zero).
     Les set zones només surten si baten el rècord de tota la sèrie.
  3. MODIS, data de cobertura: el dia que la neu cobreix per primer cop el 25 % i el 50 % de l'àrea. Si ha
     passat en els últims 21 dies, i abans que en cap temporada des de fa 10 o més, es diu. Si encara no ha
     passat i ja fa 14 dies que ha passat la data mitjana, es diu que no passava tan tard des de l'any X.
Mai es barregen xifres: Sentinel-2 dona km² i MODIS dona % (són productes diferents, s2-vs-modis a validacio.html).

Ús: python xarxes/records.py
"""
import glob
import json
import os
import statistics
import sys
from datetime import date, timedelta

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from targeta import ZONA, PAS, N, temporada, dies_des_1nov, interpolada, MESOS  # noqa: E402
from serie_s2 import js_round, km2  # noqa: E402

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
S2_FINESTRA, S2_MIN_TEMP, S2_MIN_KM2, S2_MARGE = 8, 6, 100, 0.10
MODIS_SALT, MODIS_MIN_MED = 10, 10
MODIS_CLAR_MIN = 50      # % mínim de l'àrea sense núvols perquè un dia MODIS pugui donar un rècord
LLINDARS, FRESC, RETARD = (25, 50), 21, 14
ZONES_CURT = {
    'Aran - Franja Nord de la Pallaresa': {'ca': "a l'Aran", 'es': 'en Arán', 'en': 'in Aran'},
    'Ribagorçana - Vall Fosca': {'ca': 'a la Ribagorçana', 'es': 'en la Ribagorzana', 'en': 'in Ribagorçana'},
    'Pallaresa': {'ca': 'a la Pallaresa', 'es': 'en la Pallaresa', 'en': 'in Pallaresa'},
    'Perafita - Puigpedrós': {'ca': 'a Perafita-Puigpedrós', 'es': 'en Perafita-Puigpedrós', 'en': 'in Perafita-Puigpedrós'},
    'Vessant Nord del Cadí - Moixeró': {'ca': 'al Cadí-Moixeró', 'es': 'en el Cadí-Moixeró', 'en': 'in Cadí-Moixeró'},
    'Ter - Freser': {'ca': 'al Ter-Freser', 'es': 'en el Ter-Freser', 'en': 'in Ter-Freser'},
    'Prepirineu': {'ca': 'al Prepirineu', 'es': 'en el Prepirineo', 'en': 'in the Pre-Pyrenees'},
}
F = {
    'ca': {
        's2_max': '{e}, la superfície nevada més gran per a aquesta època de les {n} temporades comparables amb Sentinel-2 (des del 2017): <b>{v} km²</b>.',
        's2_min': '{e}, la superfície nevada més petita per a aquesta època de les {n} temporades comparables amb Sentinel-2 (des del 2017): <b>{v} km²</b>.',
        'm_max': 'Segons MODIS, és la cobertura de neu més alta per a un {d} de tota la sèrie (des del 2000).',
        'm_min': 'Segons MODIS, és la cobertura de neu més baixa per a un {d} de tota la sèrie (des del 2000).',
        'm_max_des': 'Segons MODIS, és la cobertura de neu més alta per a un {d} des del {a}.',
        'm_min_des': 'Segons MODIS, és la cobertura de neu més baixa per a un {d} des del {a}.',
        'z_max': 'Segons MODIS, rècord de cobertura de neu per a un {d} {z} (sèrie des del 2000).',
        'z_min': 'Segons MODIS, la cobertura de neu més baixa per a un {d} {z} (sèrie des del 2000).',
        'aviat': 'La neu ja cobreix el {p} % del Pirineu des del {d}: tan aviat no passava des del {a} (MODIS).',
        'aviat_mai': 'La neu ja cobreix el {p} % del Pirineu des del {d}: mai tan aviat des del 2000 (MODIS).',
        'tard': 'La neu encara no ha cobert el {p} % del Pirineu: tan tard no passava des del {a} (MODIS).',
        'tard_mai': 'La neu encara no ha cobert el {p} % del Pirineu: mai tan tard des del 2000 (MODIS).',
        'i': ' i ',
    },
    'es': {
        's2_max': '{e}, la mayor superficie nevada para esta época de las {n} temporadas comparables con Sentinel-2 (desde 2017): <b>{v} km²</b>.',
        's2_min': '{e}, la menor superficie nevada para esta época de las {n} temporadas comparables con Sentinel-2 (desde 2017): <b>{v} km²</b>.',
        'm_max': 'Según MODIS, es la cobertura de nieve más alta para un {d} de toda la serie (desde 2000).',
        'm_min': 'Según MODIS, es la cobertura de nieve más baja para un {d} de toda la serie (desde 2000).',
        'm_max_des': 'Según MODIS, es la cobertura de nieve más alta para un {d} desde {a}.',
        'm_min_des': 'Según MODIS, es la cobertura de nieve más baja para un {d} desde {a}.',
        'z_max': 'Según MODIS, récord de cobertura de nieve para un {d} {z} (serie desde 2000).',
        'z_min': 'Según MODIS, la cobertura de nieve más baja para un {d} {z} (serie desde 2000).',
        'aviat': 'La nieve ya cubre el {p} % del Pirineo desde el {d}: tan pronto no pasaba desde {a} (MODIS).',
        'aviat_mai': 'La nieve ya cubre el {p} % del Pirineo desde el {d}: nunca tan pronto desde 2000 (MODIS).',
        'tard': 'La nieve aún no ha cubierto el {p} % del Pirineo: tan tarde no pasaba desde {a} (MODIS).',
        'tard_mai': 'La nieve aún no ha cubierto el {p} % del Pirineo: nunca tan tarde desde 2000 (MODIS).',
        'i': ' y ',
    },
    'en': {
        's2_max': '{e}, the largest snow-covered area for this time of year in the {n} comparable Sentinel-2 seasons (since 2017): <b>{v} km²</b>.',
        's2_min': '{e}, the smallest snow-covered area for this time of year in the {n} comparable Sentinel-2 seasons (since 2017): <b>{v} km²</b>.',
        'm_max': 'According to MODIS, the highest snow cover for {d} in the whole record (since 2000).',
        'm_min': 'According to MODIS, the lowest snow cover for {d} in the whole record (since 2000).',
        'm_max_des': 'According to MODIS, the highest snow cover for {d} since {a}.',
        'm_min_des': 'According to MODIS, the lowest snow cover for {d} since {a}.',
        'z_max': 'According to MODIS, record snow cover for {d} {z} (record since 2000).',
        'z_min': 'According to MODIS, the lowest snow cover for {d} {z} (record since 2000).',
        'aviat': 'Snow has covered {p} % of the Pyrenees since {d}: the earliest since {a} (MODIS).',
        'aviat_mai': 'Snow has covered {p} % of the Pyrenees since {d}: the earliest since 2000 (MODIS).',
        'tard': 'Snow has not yet covered {p} % of the Pyrenees: the latest since {a} (MODIS).',
        'tard_mai': 'Snow has not yet covered {p} % of the Pyrenees: the latest since 2000 (MODIS).',
        'i': ' and ',
    },
}


def dia_mes(d, ll):
    if ll == 'en':
        return f'{d.day} {MESOS["en"][d.month - 1]}'
    return f'{d.day} {MESOS[ll][d.month - 1]}'


def el_dia(iso, ll):
    """«El 15 de desembre», «L'11 de desembre», «On 15 December»: la data de la imatge, dins la frase, perquè el rècord és d'aquell dia."""
    d = date.fromisoformat(iso)
    return ("On " if ll == 'en' else "L'" if ll == 'ca' and d.day in (1, 11) else 'El ') + dia_mes(d, ll)


def num(n, ll):
    s = f'{js_round(n):,}'
    return s if ll == 'en' else s.replace(',', '.')


def frase(clau, ll, **k):
    return F[ll][clau].format(**k)


def totes(clau, **k):
    """La frase en els tres idiomes; els valors que depenen de l'idioma es passen com a funcions."""
    return {ll: frase(clau, ll, **{n: (v(ll) if callable(v) else v) for n, v in k.items()}) for ll in ('ca', 'es', 'en')}


# ---------------------------------------------------------------- 1. Sentinel-2
def record_s2(serie, data):
    actual = temporada(data)
    k = round(dies_des_1nov(data, actual) / PAS)
    if not 0 <= k <= N:
        return None
    meva = interpolada(serie, actual)
    if not meva or meva[k] is None:
        return None
    dia = k * PAS
    altres = {}
    for a in sorted(a for a in {temporada(d['data']) for d in serie['dies']} if a < actual):
        s = interpolada(serie, a)
        dates = [dies_des_1nov(d['data'], a) for d in serie['dies'] if temporada(d['data']) == a
                 and d['zones'].get(ZONA, {}).get('neu_est_ha') is not None]
        if s and s[k] is not None and any(abs(x - dia) <= S2_FINESTRA for x in dates):
            altres[a] = s[k]
    if len(altres) < S2_MIN_TEMP:
        return None
    v, med = meva[k] / 100, statistics.median(altres.values()) / 100   # ha -> km²
    n = len(altres) + 1
    if v * 100 > max(altres.values()) * (1 + S2_MARGE) and v >= S2_MIN_KM2:
        clau = 's2_max'
    elif v * 100 < min(altres.values()) * (1 - S2_MARGE) and med >= S2_MIN_KM2:
        clau = 's2_min'
    else:
        return None
    # Rècord anterior (la temporada que s'hi acostava més), per a la barra animada de la portada
    a_ant = (max if clau == 's2_max' else min)(altres, key=altres.get)
    return {'id': clau, 'font': 'Sentinel-2', 'data': data, 'valor_km2': js_round(v), 'temporades': n,
            'compara': {'ara': js_round(v), 'abans': km2(altres[a_ant]), 'abans_temp': f'{a_ant}-{str(a_ant + 1)[2:]}',
                        'unitat': 'km²', 'tipus': 'record'},
            'text': totes(clau, e=lambda ll: el_dia(data, ll), n=n, v=lambda ll: num(v, ll))}


# ---------------------------------------------------------------- 2-3. MODIS
def carrega_modis():
    temp = {}
    for f in glob.glob(os.path.join(ARREL, 'dades', 'clima', 'temporada_*.json')):
        t = json.load(open(f, encoding='utf-8'))
        temp[t['temporada']] = t
    return temp


def index_dia(a, d):
    """Posició del dia del calendari d (mes, dia) a la temporada a (des de l'1 d'octubre)."""
    m, dd = d
    any_ = a if m >= 10 else a + 1
    if (m, dd) == (2, 29):
        dd = 28
    return (date(any_, m, dd) - date(a, 10, 1)).days


def valor(t, zona, i):
    v = t['modis']['zones'].get(zona, {}).get('total') or []
    return v[i] if 0 <= i < len(v) else None


def any_cal(a, d):
    return a if d[0] >= 10 else a + 1


def record_nivell(temp, actual, zona, dia, absolut):
    """Rècord de % nevat d'un dia: ('max'|'min', any des de o None si és de tota la sèrie) o None."""
    i = index_dia(actual, dia)
    cur = valor(temp[actual], zona, i)
    if cur is None:
        return None
    vals = {a: valor(temp[a], zona, index_dia(a, dia)) for a in temp if a < actual}
    vals = {a: v for a, v in vals.items() if v is not None}
    if len(vals) < 20 or statistics.median(vals.values()) < MODIS_MIN_MED and cur < MODIS_MIN_MED:
        return None
    med = statistics.median(vals.values())
    for sentit, millor in (('max', lambda x, y: x > y), ('min', lambda x, y: x < y)):
        if sentit == 'min' and med < MODIS_MIN_MED:
            continue
        if sentit == 'max' and cur < MODIS_MIN_MED:
            continue
        if all(millor(cur, v) for v in vals.values()):
            a_ant = (max if sentit == 'max' else min)(vals, key=vals.get)
            return sentit, None, {'ara': cur, 'abans': vals[a_ant], 'abans_any': any_cal(a_ant, dia), 'unitat': '%', 'tipus': 'record'}
        if absolut:
            continue
        iguals = [a for a, v in vals.items() if not millor(cur, v)]     # temporades que hi arriben (o el superen)
        ult = max(iguals)
        if actual - ult >= MODIS_SALT and millor(cur, med):
            return sentit, any_cal(ult, dia), {'ara': cur, 'abans': vals[ult], 'abans_any': any_cal(ult, dia), 'unitat': '%', 'tipus': 'des'}
    return None


def primer_dia(t, zona, p, fins=None):
    v = t['modis']['zones'].get(zona, {}).get('total') or []
    for i, x in enumerate(v[:None if fins is None else fins + 1]):
        if x is not None and x >= p:
            return i
    return None


def records_modis(temp, actual=None, i=None):
    actual = max(temp) if actual is None else actual
    t = temp[actual]
    v = t['modis']['zones'][ZONA]['total']
    if i is None:
        # L'últim dia amb dada i almenys el 50 % de l'àrea vista: un rècord no pot sortir d'un dia interpolat sota els núvols
        clar = t['modis'].get('clar') or []
        ult = max((k for k, x in enumerate(v) if x is not None), default=None)
        vist = lambda k: not clar or (k < len(clar) and clar[k] is not None and clar[k] >= MODIS_CLAR_MIN)
        i = max((k for k, x in enumerate(v) if x is not None and vist(k) and ult - k <= 7), default=None) if ult is not None else None
    if i is None:
        return []
    d = date(actual, 10, 1) + timedelta(days=i)
    # Els hiverns des del 2024-25 són de VIIRS (scripts/clima_viirs.py): amb un altre satèl·lit, un rècord just no es pot donar per segur
    c = t['modis'].get('correccio')
    if c and c['des_de'] <= d.isoformat() <= c['fins']:
        return []
    dia = (d.month, d.day)
    out = []
    r = record_nivell(temp, actual, ZONA, dia, absolut=False)
    if r:
        sentit, des, comp = r
        clau = ('m_' + sentit) + ('_des' if des else '')
        out.append({'id': clau, 'font': 'MODIS', 'data': d.isoformat(), 'valor_pct': v[i], 'des_de': des, 'compara': comp,
                    'text': totes(clau, d=lambda ll: dia_mes(d, ll), a=des)})
    else:
        for sentit in ('max', 'min'):
            zs = [z for z in ZONES_CURT if (record_nivell(temp, actual, z, dia, absolut=True) or [None])[0] == sentit]
            if zs:
                def noms(ll, zs=zs):
                    n = [ZONES_CURT[z][ll] for z in zs]
                    return n[0] if len(n) == 1 else ', '.join(n[:-1]) + F[ll]['i'] + n[-1]
                out.append({'id': 'z_' + sentit, 'font': 'MODIS', 'data': d.isoformat(), 'zones': zs,
                            'text': totes('z_' + sentit, d=lambda ll: dia_mes(d, ll), z=noms)})
    # data de cobertura (el llindar més alt que doni frase)
    for p in sorted(LLINDARS, reverse=True):
        c = primer_dia(t, ZONA, p, fins=i)
        altres = {a: primer_dia(temp[a], ZONA, p) for a in temp if a < actual}
        arribades = [x for x in altres.values() if x is not None]
        if len(altres) < 20 or not arribades:
            continue
        if c is not None and i - c <= FRESC:
            abans = [a for a, x in altres.items() if x is not None and x <= c]
            dc = date(actual, 10, 1) + timedelta(days=c)
            if not abans:
                out.append({'id': 'aviat_mai', 'font': 'MODIS', 'data': dc.isoformat(), 'llindar': p,
                            'text': totes('aviat_mai', p=p, d=lambda ll: dia_mes(dc, ll))})
                break
            if actual - max(abans) >= MODIS_SALT:
                a = any_cal(max(abans), (dc.month, dc.day))   # l'any de la data, no el d'inici de la temporada
                out.append({'id': 'aviat', 'font': 'MODIS', 'data': dc.isoformat(), 'llindar': p, 'des_de': a,
                            'text': totes('aviat', p=p, d=lambda ll: dia_mes(dc, ll), a=a)})
                break
        elif c is None and i - statistics.median(arribades) >= RETARD:
            tard = [a for a, x in altres.items() if x is None or x > i]
            if not tard:
                out.append({'id': 'tard_mai', 'font': 'MODIS', 'data': d.isoformat(), 'llindar': p,
                            'text': totes('tard_mai', p=p)})
                break
            if actual - max(tard) >= MODIS_SALT:
                a = any_cal(max(tard), dia)
                out.append({'id': 'tard', 'font': 'MODIS', 'data': d.isoformat(), 'llindar': p, 'des_de': a,
                            'text': totes('tard', p=p, a=a)})
                break
    return out


def calcula(serie, act, temp):
    out = []
    r = record_s2(serie, act['data'])
    if r:
        out.append(r)          # Sentinel-2 sempre primer
    if temp:
        m = records_modis(temp)
        if r:     # si Sentinel-2 i MODIS diuen coses contràries (un rècord alt i l'altre baix), mana Sentinel-2
            alt = r['id'] == 's2_max'
            m = [x for x in m if not any(k in x['id'] for k in (('min', 'tard') if alt else ('max', 'aviat')))]
        out.extend(m)
    return out


def main():
    act = json.load(open(os.path.join(ARREL, 'dades', 'actual.json'), encoding='utf-8'))
    serie = json.load(open(os.path.join(ARREL, 'dades', 'serie.json'), encoding='utf-8'))
    serie['dies'] = [d for d in serie['dies'] if int(d['data'][5:7]) >= 11 or int(d['data'][5:7]) <= 5 or d['data'][5:10] == '06-01']
    temp = carrega_modis()
    recs = calcula(serie, act, temp)
    res = {'actualitzat': date.today().isoformat(), 'imatge': act['data'], 'records': recs}
    with open(os.path.join(ARREL, 'dades', 'records.json'), 'w', encoding='utf-8') as fh:
        json.dump(res, fh, ensure_ascii=False, indent=1)
    print('Rècords:', len(recs))
    for r in recs:
        print(' ·', r['text']['ca'])


if __name__ == '__main__':
    main()
