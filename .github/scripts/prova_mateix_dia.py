"""«La temporada amb menys neu» ha de ser la mateixa a tot arreu: portada, crònica i textos dels reels i posts.

Els mapes setmanals (dades/timelapse) ajunten les imatges clares de 14 dies i porten la data d'un diumenge: serveixen per ensenyar
la neu, no per dir quina temporada en tenia menys un dia concret. El del 16 de desembre del 2018 (846 km²) ve de la imatge del 12,
i el 13 i el 14 va nevar. La posició i els extrems surten sempre de scripts/serie_s2.py, amb la data de la imatge.

  python3 .github/scripts/prova_mateix_dia.py
"""
import os
import re
import sys
import types

ARREL = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path[:0] = [os.path.join(ARREL, 'xarxes'), os.path.join(ARREL, 'scripts'), os.path.join(ARREL, 'xarxes', 'hf')]
import cronica  # noqa: E402
import instagram as I  # noqa: E402
import instagram_reels as V  # noqa: E402
import serie_s2  # noqa: E402

errors = []


def mira(nom, bo, detall=''):
    print(('ok    ' if bo else 'ERROR ') + nom + ('' if bo else ': %r' % (detall,)))
    if not bo:
        errors.append(nom)


def km(v):
    return I.num(cronica.desenes(v))


# ------------------------------------------------ totes les dates amb imatge clara, com si cada una fos l'última
TOTS = I.J('dades/serie.json')['dies']
TL = I.J('dades/timelapse/index.json')
dates = [d['data'] for d in TOTS if float(d.get('visible') or 0) >= 90 and serie_s2.dins_temporada(d['data'])]
dites = 0
dolents = {'altres': [], 'posicio': [], 'extrems': [], 'callar': []}
for data in dates:
    # les altres temporades hi són senceres; la d'aquella imatge, només fins aquell dia
    dies = [d for d in TOTS if d['data'] <= data or serie_s2.temporada(d['data']) != serie_s2.temporada(data)]
    dd = serie_s2.dins_dies(dies)
    p, h = serie_s2.posicio(dd, data, I.TOT), serie_s2.habitual(dd, data, I.TOT, 100)
    D = types.SimpleNamespace(img=data, z={I.TOT: {'posicio': p}}, tl=TL, dies_s2=dd)
    t = I.rang_hiverns(D, True)
    if not p:
        if t or I.mateix_dia(D):
            dolents['callar'].append((data, t))
        continue
    dites += 1
    A = h['altres']
    if I.mateix_dia(D) != A:
        dolents['altres'].append(data)
    de = 'de les %d que es poden comparar' % p['de']
    ha = 'amb menys neu ' + de if p['lloc'] == p['de'] else 'amb més neu ' + de
    if ha not in t or (1 < p['lloc'] < p['de'] and '%da temporada' % p['lloc'] not in t):
        dolents['posicio'].append((data, p, t))
    mx, mn = max(A, key=A.get), min(A, key=A.get)
    for a, quina in ((mx, 'la que tenia més neu era la %s (uns %s km²)'), (mn, 'la que menys, la %s (uns %s km²)')):
        if quina % (cronica.nom_temporada(a), km(A[a])) not in t:
            dolents['extrems'].append((data, a, t))
mira('%d dates: les temporades comparades són les de la portada' % dites, dites > 50 and not dolents['altres'], dolents['altres'][:3])
mira('la posició és la de la portada', not dolents['posicio'], dolents['posicio'][:2])
mira('els extrems són els del mateix dia, com a la crònica', not dolents['extrems'], dolents['extrems'][:2])
mira('si la portada no dona posició, no es diu res', not dolents['callar'], dolents['callar'][:2])

# ------------------------------------------------ les dades d'avui
D = I.Dades(I.J('dades/avui.json')['data'])
p = D.z[I.TOT].get('posicio')
corba, mateix = V.text_corba(D), V.text_mateix_dia(D, 'mitjans de desembre')
tal = [(a, w, I.text_tal_dia(D, w, w['neu_ha'] / 100, D.z[I.TOT]['km2'])) for a in D.tl['temporades'] for w in [D.setmana_passada(a)]
       if w and a != max(D.tl['temporades'])]
tots = [corba, mateix] + [t for _, _, t in tal]
if p:
    mira('la posició surt a tots els textos, amb la data de la imatge', all('de les %d que es poden comparar' % p['de'] in t and I.nota_est.del_dia(D.img, 'ca') in t for t in tots))
    ult = I.J('dades/croniques/%s.json' % I.J('dades/croniques/index.json')[0]['data'])
    dites_c = re.findall(r'(?:la que tenia més neu era|la que menys,) la (\d{4}-\d\d) \(uns ([\d.]+)', ' '.join(ult['paragrafs']['ca']).replace('\u00a0', ' '))
    dites_r = re.findall(r'(?:la que tenia més neu era|la que menys,) la (\d{4}-\d\d) \(uns ([\d.]+)', corba)
    if ult['xifres']['imatge'] == D.img:
        mira('el reel de les corbes i la crònica anomenen les mateixes temporades', len(dites_r) == 2 and dites_r == dites_c, (dites_r, dites_c))
mira('on hi ha la xifra d\'un mapa setmanal no s\'anomena cap extrem', not any('la que menys, la' in t for t in tots if t is not corba))
mira('cap text no diu que la posició surt de la mateixa setmana', not any("clara de la mateixa setmana de l'any" in t for t in tots))
mira('els textos caben a Instagram (2.200 caràcters)', all(len(t) < 2050 for t in tots), [len(t) for t in tots])

# ------------------------------------------------ el reel automàtic
import historia  # noqa: E402
X = types.SimpleNamespace(D=D)
H = historia.hiverns(X)
A = I.mateix_dia(D)
mira('la recta dels hiverns: els de la portada i, al final, el d\'ara', (H is None) == (not A) and (not A or H == [[cronica.nom_temporada(a), cronica.desenes(A[a])] for a in sorted(A)]
     + [[I.temporada(D.img), D.z[I.TOT]['km2']]]), H)

if errors:
    sys.exit('%d errors' % len(errors))
