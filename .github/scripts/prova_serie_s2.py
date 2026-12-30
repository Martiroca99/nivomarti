"""El % respecte a l'habitual ha de ser el mateix a les pàgines (serie-s2.js) i a la crònica, la targeta i els tuits
(scripts/serie_s2.py). Refà el càlcul amb la sèrie tallada a cada data que hi ha hagut, per a cada zona, i compara.
També comprova les regles amb casos petits i que la còpia de netejaGruix i gruixAra del panell sigui igual que comu.js.

Ús: python3 .github/scripts/prova_serie_s2.py   (cal node)
"""
import json
import os
import re
import subprocess
import sys

ARREL = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ARREL, 'scripts'))
import serie_s2  # noqa: E402

JS = r"""
const fs = require('fs'); global.window = global; require(process.argv[1]);
const { casos } = JSON.parse(fs.readFileSync(0, 'utf8'));
console.log(JSON.stringify(casos.map((c) => c.talls.map((n) => {
  const dies = c.dies.slice(0, n), t = neuS2.temporadaDe(dies[n - 1].data);
  return c.zones.map((z) => { const h = neuS2.habitual(dies, z, t); return { serie: neuS2.interpola(dies, z, t), h: h && [h.k, h.valor, h.mitjana, h.r, h.terc, h.vals.length, +h.poca], pos: h && h.posicio && [h.posicio.lloc, h.posicio.de] }; });
}))));
"""


def igual(a, b):
    if isinstance(a, (list, tuple)) and isinstance(b, (list, tuple)):
        return len(a) == len(b) and all(igual(x, y) for x, y in zip(a, b))
    if a is None or b is None:
        return a is b
    return abs(a - b) <= 1e-9 * max(1, abs(a))


def en_python(cas):
    out = []
    for n in cas['talls']:
        dies = cas['dies'][:n]
        data = dies[-1]['data']
        fila = []
        for z in cas['zones']:
            h = serie_s2.habitual(dies, data, z, 100)
            fila.append({'serie': serie_s2.interpola(dies, serie_s2.temporada(data), z, 100),
                         'h': h and [h['k'], h['valor'], h['mitjana'], h['pct'], h['terc'], len(h['altres']), int(h['poca'])],
                         'pos': (lambda p: p and [p['lloc'], p['de']])(serie_s2.posicio(dies, data, z))})
        out.append(fila)
    return out


def dia(data, ha, tapat=0):
    return {'data': data, 'zones': {'Z': {'neu_est_ha': ha, 'pct_sense_dades': tapat}}}


def regles():
    """Casos petits amb el resultat conegut."""
    dies = [dia('2025-11-01', 0), dia('2025-11-11', 1000), dia('2025-11-13', 9000, 51), dia('2025-11-26', 2500), dia('2025-12-12', 4000),
            dia('2025-12-20', 8000, 90)]
    s = serie_s2.interpola(dies, 2025, 'Z', 100)
    return [('recta entre imatges', s[5], 5), ('dia massa tapat fora', s[12], 12), ('forat de 15 dies', s[20] is not None, True),
            ('forat de 16 dies', s[30], None), ("l'última imatge sempre compta", s[49], 80), ('després de l\'última', s[50], None),
            ('menys de 3 imatges', serie_s2.interpola(dies[:2], 2025, 'Z'), None)], dies


def km2_sencers():
    """Els km² sencers, iguals als de la portada (toLocaleString i Math.round): 502,5 són 503, no 502 com amb round() de Python."""
    ha = [0, 49, 50, 149, 150, 250, 1650, 50249, 50250, 50350, 53170, 123450]
    js = 'const h = %s; console.log(JSON.stringify(h.map((x) => [Math.round(x / 100), Number((x / 100).toLocaleString("en-GB", { maximumFractionDigits: 0 }).replace(/,/g, ""))])))' % ha
    nav = json.loads(subprocess.run(['node', '-e', js], capture_output=True, text=True, check=True).stdout)
    err = ['%d ha: Python %d km², navegador %s' % (h, serie_s2.km2(h), n) for h, n in zip(ha, nav) if n != [serie_s2.km2(h)] * 2]
    # Cap script que escriu superfícies no ha de tornar a fer servir round() per passar d'hectàrees a km²
    for f in ('scripts/neu_regio.py', 'scripts/cronica.py', 'scripts/informe_mensual.py', 'xarxes/targeta.py', 'xarxes/story.py', 'xarxes/records.py', 'xarxes/tuit.py', 'revisio/revisio.py'):
        for n, linia in enumerate(open(os.path.join(ARREL, f), encoding='utf-8'), 1):
            if re.search(r"(?<!js_)\bround\((?:km\(|[\w\[\]']*\['neu_est_ha'\] / 100\))", linia):
                err.append('%s:%d: round() per a km²; fes servir serie_s2.km2 o js_round' % (f, n))
    return err


def funcio(fitxer, nom):
    """El codi de window.nom: una línia sola, fins al «};» que la tanca o, si és dins d'un «(function () {…})();», el bloc sencer."""
    s = open(os.path.join(ARREL, fitxer), encoding='utf-8').read()
    m = re.search(r'^( *)window\.%s = function .*' % nom, s, re.M)
    if not m or (not m.group(1) and m.group(0).endswith('};')):
        return m and m.group(0)
    ini, fi = (s.rindex('\n(function () {', 0, m.start()) + 1, '\n})();') if m.group(1) else (m.start(), '\n};')
    return s[ini:s.index(fi, m.start()) + len(fi)]


def main():
    errors = []
    sr = json.load(open(os.path.join(ARREL, 'dades', 'serie.json'), encoding='utf-8'))
    dies = [d for d in sr['dies'] if serie_s2.dins_temporada(d['data'])]
    esperats, petit = regles()
    errors += ['regla «%s»: surt %s i ha de ser %s' % (n, v, b) for n, v, b in esperats if not igual(v, b)]
    errors += km2_sencers()
    casos = [{'dies': dies, 'talls': list(range(1, len(dies) + 1)), 'zones': list(dies[-1]['zones'])},
             {'dies': petit, 'talls': list(range(1, len(petit) + 1)), 'zones': ['Z']}]
    r = subprocess.run(['node', '-e', JS, os.path.join(ARREL, 'serie-s2.js')], input=json.dumps({'casos': casos}), capture_output=True, text=True)
    if r.returncode:
        print('::error::serie-s2.js no funciona: ' + r.stderr[-600:])
        return 1
    n = 0
    for cas, js in zip(casos, json.loads(r.stdout)):
        for tall, a, b in zip(cas['talls'], en_python(cas), js):
            for z, x, y in zip(cas['zones'], a, b):
                n += 1
                if not igual(x['serie'], y['serie']) or not igual(x['h'], y['h']) or not igual(x['pos'], y['pos']):
                    errors.append('%s, %s: Python %s %s, navegador %s %s' % (cas['dies'][tall - 1]['data'], z, x['h'], x['pos'], y['h'], y['pos']))
    # La franja «Normal» ha de contenir el 100 %: amb poques temporades el terç central en podia quedar fora (Aragó, 106–114 %) i un any
    # just com la mitjana sortia «per sota», o la crònica deia «totes les zones per sobre» amb un 86 %. També a les regions
    vist = set()
    for f in ['dades/serie.json'] + ['%s/dades/serie.json' % r for r in ('andorra', 'arago', 'catalunya-nord-arieja', 'luchon-navarra')]:
        ds = [d for d in json.load(open(os.path.join(ARREL, f), encoding='utf-8'))['dies'] if serie_s2.dins_temporada(d['data'])]
        for z in ds[-1]['zones']:
            t = (serie_s2.habitual(ds, ds[-1]['data'], z, 100) or {}).get('terc')
            vist.add(bool(t))
            if t and not t[0] <= 100 <= t[1]:
                errors.append('%s, %s: la franja «Normal» va del %d al %d %% i deixa fora el 100 %%' % (f, z, t[0], t[1]))
    if True not in vist:
        errors.append('cap zona té terços: la prova del 100 % no serveix')
    # «Molt per sobre / molt per sota» només fora del terç central: el Vulturó deia «Molt per sobre» i era la 4a temporada de 8 (26-12-2026).
    # La mateixa regla al navegador i en Python, i cap altra còpia
    casos_j = [(pc, t) for t in (None, [50, 158], [0, 200], [81, 110], [35, 160], [20, 45]) for pc in range(0, 260, 5)]
    r = subprocess.run(['node', '-e', "global.window = global; require(process.argv[1]); console.log(JSON.stringify(JSON.parse(process.argv[2]).map((c) => neuS2.judici(c[0], c[1]))))",
                        os.path.join(ARREL, 'serie-s2.js'), json.dumps(casos_j)], capture_output=True, text=True)
    js = json.loads(r.stdout) if r.returncode == 0 else [None] * len(casos_j)
    for (pc, t), b in zip(casos_j, js):
        lo, hi = t or (85, 115)
        x = serie_s2.judici(pc, t)
        if x != b or (x == 'normal') != (lo <= pc <= hi) or (x.startswith('molt') and 50 < pc < 150):
            errors.append('judici del %d %% amb el terç %s: Python %s, navegador %s' % (pc, t, x, b))
    for f in ('scripts/llocs.py', 'scripts/cronica.py', 'laboratori.js', 'index.html', 'full-zona.js'):
        if re.search(r"<= 50 (\?|else) *'?molt|'molt_menys' if", open(os.path.join(ARREL, f), encoding='utf-8').read()):
            errors.append('%s torna a tenir una còpia de la regla «molt per sota»: ha de fer servir judici de serie_s2' % f)
    for nom in ('altXema', 'netejaGruix', 'gruixAra', 'insisteix', 'lecturesGruix'):
        a, b = funcio('comu.js', nom), funcio('panell.html', nom)
        if not a or a != b:
            errors.append('%s de panell.html no és igual que la de comu.js: copia-hi la de comu.js' % nom)
    for e in errors[:20]:
        print('::error::' + e)
    if not errors:
        print("%% de l'habitual i posició: navegador i Python iguals en %d casos (cada data i cada zona)" % n)
    return 1 if errors else 0


if __name__ == '__main__':
    sys.exit(main())
