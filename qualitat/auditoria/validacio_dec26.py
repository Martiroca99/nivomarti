#!/usr/bin/env python3
"""Comprovacions de l'auditoria de validacio.html (30-XII-2026): d'on surten les frases de la pàgina que no
vénen de validacio.json ni de validacio_productes.json, i què canvia si no compten els dies que el sensor de gruix
fallava (qualitat/auditoria/sensors_validacio.py). També compara amb les dades les xifres d'encert que altres pàgines
tenen escrites a mà. Només llegeix dades/ i les pàgines i, amb --temperatura,
la temperatura de les estacions (XEMA, dades obertes). No escriu res ni fa servir Earth Engine.

  python qualitat/auditoria/validacio_dec26.py [--temperatura]

Si es torna a calcular la validació (un altre llindar, més temporades), cal tornar-lo a passar i mirar si les
frases encara són certes.
"""
import collections
import concurrent.futures
import glob
import json
import os
import random
import re
import statistics as st
import sys
import urllib.parse
import urllib.request

ARREL = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
NEU_CM, NDSI_MODIS = 2, 40      # els llindars de validacio/valida_neu.py


def llegeix():
    """Estacions, parelles clares de Sentinel-2 i de MODIS, i què se n'ha descartat: {(codi, temporada): dies}."""
    est, s2, md = {}, [], []
    for f in sorted(glob.glob(os.path.join(ARREL, 'dades', 'validacio', 'temporada_*.json'))):
        with open(f, encoding='utf-8') as fh:
            t = json.load(fh)
        est.update(t['estacions'])
        s2 += [dict(zip(t['camps_s2'], x), temp=t['temporada']) for x in t['s2']]
        md += [dict(zip(t['camps_modis'], x), temp=t['temporada']) for x in t['modis']]
    with open(os.path.join(ARREL, 'dades', 'validacio', 'sensors_descartats.json'), encoding='utf-8') as fh:
        fora = {(h['codi'], h['temporada']): set(h['dies']) for h in json.load(fh)['hiverns']}
    return est, [p for p in s2 if p['clar']], [p for p in md if p['ndsi_snow_cover'] <= 100], fora


def terra(p):
    return p['gruix_cm'] >= NEU_CM


def encert(ps):
    return 100 * sum(bool(p['neu']) == terra(p) for p in ps) / len(ps)


def neu(p):
    return bool(p['neu']) if 'neu' in p else p['ndsi_snow_cover'] >= NDSI_MODIS


def metriques(ps):
    """(parelles, encert, kappa, detecció, falsa alarma)"""
    c = collections.Counter((neu(p), terra(p)) for p in ps)
    n, vp, fp, fn, vn = len(ps), c[True, True], c[True, False], c[False, True], c[False, False]
    oa, pe = (vp + vn) / n, ((vp + fp) * (vp + fn) + (fn + vn) * (fp + vn)) / n ** 2
    return n, 100 * oa, (oa - pe) / (1 - pe), 100 * vp / (vp + fn), 100 * fp / (vp + fp)


def efecte(est, s2, md, fora):
    """Abans, sense els dies descartats (el que es publica) i, de contrast, sense els hiverns sencers d'aquells sensors."""
    dia = lambda p: p['data'] not in fora.get((p['codi'], p['temp']), ())
    hivern = lambda p: (p['codi'], p['temp']) not in fora
    print('Dies de sensor que no compten: %d, de %d hiverns de sensor' % (sum(map(len, fora.values())), len(fora)))
    print('%-34s %7s %7s %6s %7s %7s' % ('', 'parelles', 'encert', 'kappa', 'detec.', 'falses'))
    for nom, ps in (('Sentinel-2', s2), ('MODIS', md), ('Sentinel-2, per sota de 1.800 m', [p for p in s2 if est[p['codi']]['alt'] < 1800]),
                    ('Sentinel-2, 2023-24', [p for p in s2 if p['temp'] == 2023]), ('Sentinel-2, 2024-25', [p for p in s2 if p['temp'] == 2024])):
        for que, f in (('tot', lambda p: True), ('sense els dies', dia), ('sense els hiverns sencers', hivern)):
            print('%-34s %7d %6.1f%% %6.2f %6.1f%% %6.1f%%  %s' % ((nom,) + metriques([p for p in ps if f(p)]) + (que,)))
        treta = [p for p in ps if not dia(p)]
        print('%34s dels %d dies trets, el satèl·lit hi veia neu %d vegades' % ('', len(treta), sum(map(neu, treta))))


def sentinel_modis(s2, md, repeticions=5000):
    """Diferència d'encert els mateixos dies, amb l'interval del 95 % remostrejant estacions senceres."""
    per = collections.defaultdict(lambda: [0, 0])
    for p in s2:
        m = md.get((p['codi'], p['data']))
        if m:
            per[p['codi']][0] += (bool(p['neu']) == terra(p)) - ((m['ndsi_snow_cover'] >= NDSI_MODIS) == terra(p))
            per[p['codi']][1] += 1
    v, rnd = list(per.values()), random.Random(20261230)
    difs = []
    for _ in range(repeticions):
        x = rnd.choices(v, k=len(v))
        difs.append(100 * sum(a for a, _ in x) / sum(n for _, n in x))
    difs.sort()
    return 100 * sum(a for a, _ in v) / sum(n for _, n in v), difs[int(.025 * repeticions)], difs[int(.975 * repeticions)], per


def temperatura(p):
    """Mitjana de 9 a 13 h UTC de la temperatura de l'estació aquell dia (XEMA, variable 32)."""
    q = {'$select': 'data_lectura,valor_lectura', '$limit': 200, '$where': "codi_estacio='%s' AND codi_variable='32' AND data_lectura "
         "between '%sT09:00:00' and '%sT12:59:59'" % (p['codi'], p['data'], p['data'])}
    u = 'https://analisi.transparenciacatalunya.cat/resource/nzvn-apee.json?' + urllib.parse.urlencode(q)
    for _ in range(3):
        try:
            with urllib.request.urlopen(u, timeout=40) as r:
                v = [float(x['valor_lectura']) for x in json.load(r)]
            return st.mean(v) if v else None
        except OSError:
            continue
    return None


def escrites_a_ma(s2, md, fora):
    """Les xifres d'encert que les pàgines tenen escrites a mà, al costat del que en diuen les dades. Només avisa."""
    def j(nom):
        with open(os.path.join(ARREL, 'dades', nom), encoding='utf-8') as fh:
            return json.load(fh)
    v, cota = j('validacio.json'), j('validacio_productes.json')['cota_estacions']['fiable']
    def amunt(x, d=0):                          # la meitat cap amunt, com JavaScript
        return ('%.*f' % (d, int(x * 10 ** d + 0.5 + 1e-9) / 10 ** d)).replace('.', ',')
    g, m = v['s2']['global'], v['modis']['global']
    s2p, cotap = amunt(100 * g['exactitud']), amunt(cota['encert'])
    med, sota = str(cota['mal_classificades_mediana_m']), str(-round(cota['neu_50pct_m'], -1))
    gruix = {(p['codi'], p['data']): p['gruix_cm'] for p in md + s2}
    cm = [gruix[k[0], d] for k, dies in fora.items() for d in dies if (k[0], d) in gruix]
    ara = "Sentinel-2: %s %% d'encert, kappa %s i %s %% de detecció. MODIS: %s %% i kappa %s." % (
        amunt(100 * g['exactitud'], 1), amunt(g['kappa'], 2), amunt(100 * g['pod'], 1), amunt(100 * m['exactitud'], 1), amunt(m['kappa'], 2))
    dies = str(sum(map(len, fora.values())))
    esperat = [
        ('com-funciona.html', r'>(\d+)<span class="unitat">%</span></span><span class="etiqueta">d\'encert en dir si hi ha neu', s2p),
        ('com-funciona.html', r'>(\d+)<span class="unitat">%</span></span><span class="etiqueta">d\'encert de la cota', cotap),
        ('com-funciona.html', r'Amb les estacions XEMA, (\d+) % d\'encert', cotap), ('com-funciona.html', r'Contra les estacions XEMA encerta el (\d+) %', cotap),
        ('com-funciona.html', r'l\'estació és a uns (\d+) m de la cota', med), ('com-funciona.html', r'sovint hi ha neu uns (\d+) m', sota),
        ('com-funciona.html', r'18 estacions XEMA, [\d–]+: (\d+ % d\'encert, kappa [\d,]+)', "%s %% d'encert, kappa %s" % (s2p, amunt(g['kappa'], 2))),
        ('com-funciona.html', r'Mateixes estacions: ([\d,]+ % d\'encert, kappa [\d,]+)', "%s %% d'encert, kappa %s" % (amunt(100 * m['exactitud'], 1), amunt(m['kappa'], 2))),
        ('hidrologia.html', r'Encerta el (\d+) % dels dies a 18 estacions', s2p),
        ('panell.html', r'18 (?:estacions XEMA|estaciones XEMA|XEMA stations) \((\d+) %', s2p),
        ('butlleti.html', r'(?:encerta el|acierta el|right on) (\d+) %', s2p),
        ('validacio.html', r'no compten (\d+) dies', dies), ('validacio.html', r'\(el (\d+) % dels dies, menys de 10 cm\)', amunt(100 * sum(x < 10 for x in cm) / len(cm))),
        ('dades/correccions.json', r'"ca": "(Sentinel-2: [^"]*detecció\. MODIS: [^"]*)"', ara), ('dades/correccions.json', r'van marcar neu en (\d+) dies', dies)]
    print('\nXifres escrites a mà (cal canviar-les, també a i18n/, si surten amb «!!»):')
    for f, patro, bo in esperat:
        with open(os.path.join(ARREL, f), encoding='utf-8') as fh:
            trobat = re.findall(patro, fh.read().replace('\\u00a0', ' ').replace('\u00a0', ' ')) or ['no hi és']
        print('  %s %-24s %s%s' % ('  ' if set(trobat) == {bo} else '!!', f, ', '.join(trobat), '' if set(trobat) == {bo} else '  → les dades diuen ' + bo))


def main():
    est, s2, md, fora = llegeix()
    escrites_a_ma(s2, md, fora)
    print()
    efecte(est, s2, md, fora)
    print('\nLa resta, sense els dies descartats, com la pàgina:')
    s2 = [p for p in s2 if p['data'] not in fora.get((p['codi'], p['temp']), ())]
    md = {(p['codi'], p['data']): p for p in md if p['data'] not in fora.get((p['codi'], p['temp']), ())}
    nom = {k: e['nom'] for k, e in est.items()}
    d, a, b, per = sentinel_modis(s2, md)
    print('Sentinel-2 menys MODIS, mateixos dies: %+.1f punts (interval del 95 %% per estacions: %+.1f a %+.1f)' % (d, a, b))
    print('  parelles de més per estació:', ', '.join('%s %+d' % (nom[k], v[0]) for k, v in sorted(per.items(), key=lambda x: -x[1][0])))

    print('Encert per mes, amb totes les estacions i sense Ulldeter ni Núria:')
    for m in ('11', '12', '01', '02', '03', '04', '05'):
        x = [p for p in s2 if p['data'][5:7] == m]
        print('  %s: %.1f %% / %.1f %%' % (m, encert(x), encert([p for p in x if not nom[p['codi']].startswith(('Ulldeter', 'Núria'))])))

    hivern = [p for p in s2 if p['data'][5:7] in ('12', '01', '02') and p['neu'] and not terra(p)]
    print('Falses alarmes de desembre a febrer: %d; d\'Ulldeter i Núria, %d' % (len(hivern), sum(nom[p['codi']].startswith(('Ulldeter', 'Núria')) for p in hivern)))
    print('Detecció a Malniu segons el gruix:')
    x = [p for p in s2 if nom[p['codi']].startswith('Malniu') and terra(p)]
    for lo, hi in ((2, 10), (10, 30), (30, 1000)):
        g = [p for p in x if lo <= p['gruix_cm'] < hi]
        print('  %d-%d cm: %d de %d' % (lo, hi, sum(bool(p['neu']) for p in g), len(g)))

    baixa = [p for p in s2 if est[p['codi']]['alt'] < 1800 and terra(p)]
    omissions = [p for p in baixa if not p['neu']]
    print('Omissions per sota de 1.800 m: %d; %d amb menys de 10 cm; %d amb NDSI negatiu' % (
        len(omissions), sum(p['gruix_cm'] < 10 for p in omissions), sum(p['ndsi'] < 0 for p in omissions)))
    if '--temperatura' in sys.argv:
        vistes = [p for p in s2 if est[p['codi']]['alt'] < 1800 and terra(p) and p['neu']]
        with concurrent.futures.ThreadPoolExecutor(12) as ex:
            for et, ps in (('omissions', omissions), ('neu vista', vistes)):
                t = [x for x in ex.map(temperatura, ps) if x is not None]
                print('  temperatura de 9 a 13 h, %s: %d dies, mediana %.1f °C, %d de 10 °C o més' % (et, len(t), st.median(t), sum(x >= 10 for x in t)))


if __name__ == '__main__':
    main()
