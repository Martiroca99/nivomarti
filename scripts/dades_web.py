#!/usr/bin/env python3
"""Versió lleugera de les sèries per a les pàgines del web (dades/web/), feta a partir dels fitxers públics.

dades/serie.json, dades/perfils.json i dades/clima/resum.json són les dades obertes: no canvien de format ni de lloc.
Però cada imatge nova només hi afegeix un dia, i el navegador els havia de tornar a baixar sencers. Aquí es parteixen en:

- dades/web/serie_ara.json, perfils_ara.json, resum_ara.json: la temporada en curs i la resta de camps. Petits; canvien
  amb cada imatge. El camp «passat» diu quin fitxer té la resta.
- dades/web/<nom>_passat.<empremta>.json: les temporades anteriors, en columnes (es comprimeixen més). El nom porta
  l'empremta del contingut: mentre no es recalculi res, el navegador el baixa un sol cop.

dades-web.js ho torna a ajuntar i en surt exactament el mateix objecte que del fitxer públic. Aquest script ho comprova
abans de desar (si no quadra, falla i no escriu res); si a la pàgina li falta algun fitxer, fa servir el públic.

  python scripts/dades_web.py              escriu els fitxers que hagin canviat
  python scripts/dades_web.py --comprova   només comprova que dades/web/ quadra amb els fitxers públics (surt amb error si no)
"""
import glob, hashlib, json, os, sys

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB = 'dades/web'
FALTA = '~'     # marca de «aquest dia no té aquest camp» (diferent de null, que sí que és un valor)


def llegeix(cami):
    with open(os.path.join(ARREL, cami), encoding='utf-8') as f:
        return json.load(f)


def text(o):
    return json.dumps(o, ensure_ascii=False, separators=(',', ':'), allow_nan=False)


def tall(darrera):
    """Primer dia de la temporada en curs: l'1 d'agost anterior a l'última imatge (cap temporada no el travessa)."""
    a, m = int(darrera[:4]), int(darrera[5:7])
    return f'{a if m >= 8 else a - 1}-08-01'


# ---------- sèrie: una columna per camp
def camps(o, cami=()):
    for k, v in o.items():
        if isinstance(v, dict) and v:
            yield from camps(v, cami + (k,))
        else:
            yield cami + (k,), v


def a_columnes(dies):
    cols = {}
    for i, d in enumerate(dies):
        for cami, v in camps(d):
            cols.setdefault(cami, [FALTA] * len(dies))[i] = v
    textos = []
    out = []
    for cami, vals in cols.items():
        if cami[-1] == 'cota_text':     # gairebé sempre és la cota i « m»: 0; si no, posició a la llista de textos + 1
            cota = cols.get(cami[:-1] + ('cota',), [None] * len(dies))
            nou = []
            for v, c in zip(vals, cota):
                if v == FALTA or not isinstance(v, str):
                    nou.append(v)
                elif v == f'{c} m':
                    nou.append(0)
                else:
                    if v not in textos:
                        textos.append(v)
                    nou.append(textos.index(v) + 1)
            vals = nou
        out.append([list(cami), vals])
    return {'n': len(dies), 'textos': textos, 'cols': out}


def de_columnes(c):
    dies = [{} for _ in range(c['n'])]
    for cami, vals in c['cols']:
        for d, v in zip(dies, vals):
            if v == FALTA:
                continue
            for k in cami[:-1]:
                d = d.setdefault(k, {})
            if cami[-1] == 'cota_text' and isinstance(v, int):
                v = c['textos'][v - 1] if v else f"{d['cota']} m"
            d[cami[-1]] = v
    return dies


# ---------- perfils: per zona i orientació, la diferència de cada franja amb la de sota
def diferencies(fila):
    out, abans = [], 0
    for v in fila:
        out.append(None if v is None else v - abans)
        abans = abans if v is None else v
    return out


def sumes(fila):
    out, abans = [], 0
    for v in fila:
        abans = abans if v is None else abans + v
        out.append(None if v is None else abans)
    return out


def perfils_a_columnes(dies):
    zones = []
    for d in dies.values():
        zones += [z for z in d if z not in zones]
    n = max((len(p) for d in dies.values() for p in d.values()), default=0)
    if any(len(p) != n for d in dies.values() for p in d.values()):
        raise SystemExit('perfils.json: no tots els dies tenen les mateixes orientacions')
    return {'dies': list(dies), 'zones': zones,
            'cols': [[[diferencies(d[z][o]) if z in d else FALTA for d in dies.values()] for o in range(n)] for z in zones]}


def perfils_de_columnes(c):
    dies = {}
    for i, d in enumerate(c['dies']):
        dies[d] = {z: [sumes(o[i]) for o in c['cols'][k]] for k, z in enumerate(c['zones']) if c['cols'][k][0][i] != FALTA}
    return dies


# ---------- els tres fitxers
def parteix():
    serie, perfils = llegeix('dades/serie.json'), llegeix('dades/perfils.json')
    fora = {}
    t = tall(serie['dies'][-1]['data'])
    vells = [d for d in serie['dies'] if d['data'] < t]
    passat = a_columnes(vells)
    assert de_columnes(passat) == vells, 'serie: les columnes no tornen a donar els mateixos dies'
    fora['serie'] = (dict(serie, dies=[d for d in serie['dies'] if d['data'] >= t]), passat)

    # A perfils.json els dies han d'anar en ordre: ajuntar-los no pot canviar res
    claus = list(perfils['dies'])
    vells = {k: v for k, v in perfils['dies'].items() if k < t}
    assert claus[:len(vells)] == list(vells), "perfils.json: els dies no estan ordenats"
    passat = perfils_a_columnes(vells)
    assert perfils_de_columnes(passat) == vells, 'perfils: les columnes no tornen a donar els mateixos dies'
    fora['perfils'] = (dict(perfils, dies={k: v for k, v in perfils['dies'].items() if k >= t}, des=t), passat)

    if not os.path.exists(os.path.join(ARREL, 'dades/clima/resum.json')):      # una altra regió (andorra/): no té dades de clima
        return fora
    resum = llegeix('dades/clima/resum.json')
    # Les corbes habituals són de temporades acabades: només canvien quan se'n recalcula alguna
    fora['resum'] = ({k: v for k, v in resum.items() if k != 'clima'}, {'clima': resum['clima']})
    # Atles de la neu: només el total de cada zona, de les temporades acabades (un fitxer en lloc d'un per temporada)
    atles = {}
    for p in sorted(glob.glob(os.path.join(ARREL, 'dades/clima/temporada_*.json'))):
        d = llegeix(os.path.relpath(p, ARREL))
        if d['complet']:
            atles[str(d['temporada'])] = {'inici': d['inici'], 'complet': True, 'modis': {'zones': {z: {'total': v['total']} for z, v in d['modis']['zones'].items()}}}
    fora['atles'] = ({}, atles)
    return fora


def fitxers():
    out = {}
    for nom, (ara, passat) in parteix().items():
        cos = text(passat)
        f = f"{WEB}/{nom}_passat.{hashlib.sha256(cos.encode()).hexdigest()[:10]}.json"
        out[f] = cos
        out[f'{WEB}/{nom}_ara.json'] = text(dict(ara, passat=f))
    return out


def main():
    bons = fitxers()
    actuals = {os.path.relpath(p, ARREL).replace(os.sep, '/') for p in glob.glob(os.path.join(ARREL, WEB, '*.json'))}
    canvis = []
    for f, cos in bons.items():
        p = os.path.join(ARREL, f)
        if f not in actuals or open(p, encoding='utf-8').read() != cos:
            canvis.append(f)
    sobren = sorted(actuals - set(bons))
    if '--comprova' in sys.argv:
        if canvis or sobren:
            print('dades/web/ no quadra amb els fitxers públics (cal executar scripts/dades_web.py):', ', '.join(canvis + sobren))
            sys.exit(1)
        print('dades/web/ quadra amb serie.json, perfils.json i resum.json')
        return
    os.makedirs(os.path.join(ARREL, WEB), exist_ok=True)
    for f in canvis:
        with open(os.path.join(ARREL, f), 'w', encoding='utf-8') as fh:
            fh.write(bons[f])
    for f in sobren:
        os.remove(os.path.join(ARREL, f))
    print(f'dades/web: {len(canvis)} fitxers escrits, {len(sobren)} esborrats')


if __name__ == '__main__':
    main()
