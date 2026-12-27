#!/usr/bin/env python3
"""La imatge que només cobreix l'est (òrbita R008 de Sentinel-2), aprofitada zona per zona: bloc «est» de dades/actual.json.

La R008 veu menys de la meitat de l'àrea i actualitza_neu.py en descarta els dies. Però hi surten senceres quatre zones: si és
més nova que l'última imatge de tota l'àrea, aquestes zones porten la seva xifra i la seva data. El total de tota l'àrea,
dades/serie.json i els CSV no canvien. Quan arriba una imatge de tota l'àrea del mateix dia o més nova, el bloc desapareix.

Sense Earth Engine: qualitat/recalcul/motor.py, el mateix càlcul que Andorra i les altres regions (L1C, núvols de l'SCL). En dies
clars s'aparta 0,4 punts de mitjana del càlcul del web, i fins a 3,8 en una zona sola (dades/recalcul.json).

Quines zones: les que hi surten senceres (MIN_DINS) i es veuen almenys a mitges, la mateixa regla que la sèrie (MAX_TAPAT). El
vessant nord del Cadí té una condició més de novembre a gener: amb el sol baix, aquesta òrbita hi pot veure neu falsa al bosc
obac. El senyal és neu per sota de 1.600 m; si n'hi ha més del MAX_BAIX %, la zona es queda amb la imatge d'abans.

El mapa (dades/est/) és el de l'última imatge de tota l'àrea amb els píxels d'aquestes zones canviats pels nous.

Ús: python scripts/est.py [--cau carpeta]    (després d'actualitza_neu.py i passades.py)
    python scripts/est.py --local            (sense imatges: torna a posar el bloc ja calculat, o el treu si ja no toca)
"""
import argparse
import hashlib
import json
import os
import shutil
import sys

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ARREL, 'scripts'))
import franges_ha  # noqa: E402

F_ACTUAL = os.path.join(ARREL, 'dades', 'actual.json')
D_EST = os.path.join(ARREL, 'dades', 'est')
F_EST = os.path.join(D_EST, 'est.json')
VERSIO = 1                      # es puja si canvien les regles d'aquí
MIN_DINS = 0.95                 # part de la zona que ha de quedar dins la passada
MAX_TAPAT = 50                  # % sense veure (serie-s2.js)
CADI = 'Vessant Nord del Cadí - Moixeró'
MESOS_OMBRA = (11, 12, 1)
COTA_BAIX, MAX_BAIX = 1600, 3   # per sota d'aquesta cota, % nevat a partir del qual la neu del Cadí no és de fiar


def llegeix(f, defecte=None):
    try:
        with open(f, encoding='utf-8') as g:
            return json.load(g)
    except (FileNotFoundError, json.JSONDecodeError):
        return defecte


def desa(f, x):
    with open(f + '.tmp', 'w', encoding='utf-8') as g:
        json.dump(x, g, ensure_ascii=False, separators=(',', ':'), allow_nan=False)
    os.replace(f + '.tmp', f)


def base(actual):
    """De quin mapa surt el compost: si es refà, també s'ha de refer."""
    m = actual['mapa']
    return [VERSIO, m.get('v') or m['data'], m['m'], m['mm']]


def candidats(actual):
    """Dies en què només ha passat la R008, més nous que l'última imatge de tota l'àrea. El més nou, primer."""
    return sorted((d for d in actual.get('parcials') or [] if d > actual['data']), reverse=True)


def zones_bones(files, noms, dins, data, resum_zona):
    """{zona: resum amb perfil} de les zones que es poden donar amb aquesta imatge, i el motiu de les que no."""
    bones, fora = {}, {}
    for i, nom in enumerate(noms, 1):
        if dins[nom] < MIN_DINS:
            fora[nom] = 'fora de la passada (%d %% dins)' % (100 * dins[nom])
            continue
        z = resum_zona(files, lambda f, i=i: f['zona'] == i, True)
        if not z or z['pct_sense_dades'] > MAX_TAPAT:
            fora[nom] = 'massa tapada'
            continue
        if nom == CADI and int(data[5:7]) in MESOS_OMBRA:
            baix = [f for f in files if f['zona'] == i and f['franja'] < (COTA_BAIX - 1000) // 100]
            obs = sum(f['obs'] for f in baix)
            pct = 100 * sum(f['neu'] for f in baix) / obs if obs else 100
            if pct > MAX_BAIX:
                fora[nom] = 'neu dubtosa a baix (%.1f %%)' % pct
                continue
        bones[nom] = z
    return bones, fora


def calcula(data, c, actual):
    import numpy as np
    from PIL import Image
    from rasterio.enums import Resampling
    import mapes
    import motor
    import neu_blanca
    web = motor.web
    im = motor.imatge(data, 'l1c', c)
    files, vist, neu = motor.calcula(im, c)
    hi_es = np.any([(x['B03'] > 0) & (x['B11'] > 0) for x in im.values()], axis=0)
    dins = {n: float(hi_es[c['rang'] & (c['zona'] == i)].mean()) for i, n in enumerate(c['noms'], 1)}
    zones, fora = zones_bones(files, c['noms'], dins, data, web.resum_zona)
    for n, motiu in fora.items():
        print('  %s: no, %s' % (n, motiu))
    for n, z in zones.items():
        print('  %s: %.1f km² (%s %%), sense veure %s %%' % (n, z['neu_est_ha'] / 100, z['pct_nevat'], z['pct_sense_dades']))
    if not zones:
        return None
    meves = np.isin(c['zona'], [c['noms'].index(n) + 1 for n in zones])
    cl = mapes.classes(im, vist, neu, c)
    # 9 = dins d'una zona nova i sense res: ha d'esborrar la neu vella
    nou = np.where(meves, np.where(cl == 0, 9, cl), 0).astype('uint8')
    m = actual['mapa']
    shutil.rmtree(D_EST, ignore_errors=True)
    os.makedirs(D_EST)

    def compon(rel, limits):
        """Una capa publicada, amb els píxels de les zones noves canviats. Torna el camí de la nova."""
        with Image.open(os.path.join(ARREL, rel)) as im0:
            vell = np.array(im0.convert('RGBA'))
        k = np.zeros(vell.shape[:2], 'uint8')
        for classe, (r, g, b, _) in mapes.PALETA.items():
            k[(vell[..., 3] > 0) & (np.abs(vell[..., :3].astype(int) - (r, g, b)).sum(-1) < 6)] = classe
        (s, w), (n, e) = limits
        x = mapes.Marc(w, s, e, n, k.shape[1], k.shape[0], mercator=True).mostra(nou, c, Resampling.nearest)
        k = np.where(x == 9, 0, np.where(x > 0, x, k)).astype('uint8')
        desti = 'dades/est/' + os.path.basename(rel)
        mapes.desa_capa(k, os.path.join(ARREL, desti))
        return desti
    capes = {'neu': compon(m['capes']['neu'], m['limits']), 'neu_parts': []}
    b = neu_blanca.blanca(capes['neu'])
    if b:
        capes['neu_blanc'] = b
        capes.update(neu_blanca.lluny(b, m['limits']))
    for p in m['capes']['neu_parts']:
        q = {'fitxer': compon(p['fitxer'], p['limits']), 'limits': p['limits']}
        b = neu_blanca.blanca(q['fitxer'])
        if b:
            q['blanc'] = b
        capes['neu_parts'].append(q)
    h = hashlib.md5()
    for f in sorted(os.listdir(D_EST)):
        with open(os.path.join(D_EST, f), 'rb') as g:
            h.update(g.read())
    return {'data': data, 'zones': zones, 'mapa': {'data': data, 'v': data + '-' + h.hexdigest()[:8], 'limits': m['limits'], 'capes': capes}}


def vigent(est, actual):
    return bool(est) and est['data'] > actual['data'] and est['base'] == base(actual)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--cau', help='carpeta on es guarden les capes que no canvien')
    ap.add_argument('--local', action='store_true', help='no baixa cap imatge')
    a = ap.parse_args()
    actual, est = llegeix(F_ACTUAL), llegeix(F_EST)
    if not actual or not (actual.get('mapa') or {}).get('capes'):
        print('Sense mapa: res a fer.')
        return
    if not vigent(est, actual):
        est = None
    if not a.local:
        sys.path[:0] = [os.path.join(ARREL, 'qualitat', 'recalcul'), os.path.join(ARREL, 'scripts')]
        c = None
        for data in candidats(actual):
            if est and est['data'] >= data:
                break
            import motor
            c = c or motor.capes_fixes(a.cau)
            print('Imatge parcial del %s:' % data)
            try:
                x = calcula(data, c, actual)
            except motor.SenseImatge as e:
                print('  encara no ha arribat sencera (%s)' % e)
                continue
            # Una imatge més nova amb menys zones faria tornar enrere les que hi falten: es queda la que en té més
            if x and (not est or len(x['zones']) >= len(est['zones'])):
                est = dict(x, base=base(actual))
                desa(F_EST, est)
                break
    if est:
        actual['est'] = {k: est[k] for k in ('data', 'zones', 'mapa')}
        franges_ha.posa(est['zones'])       # hectàrees per franja, per a «On comença la neu», com la resta de zones
        print('Zones de l\'est amb la imatge del %s: %s' % (est['data'], ', '.join(est['zones'])))
    else:
        actual.pop('est', None)
        if not a.local:                 # en local no s'esborra: potser només cal refer-lo amb el mapa nou
            shutil.rmtree(D_EST, ignore_errors=True)
        print('Cap imatge parcial més nova que la de tota l\'àrea.')
    desa(F_ACTUAL, actual)


if __name__ == '__main__':
    main()
