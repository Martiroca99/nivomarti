#!/usr/bin/env python3
"""La neu més recent de cada tros d'una altra regió: zones amb una imatge més nova i forats de núvol omplerts, sense tocar el total.

El mapa d'una regió és el de l'última imatge que en veu almenys la meitat (scripts/neu_regio.py). Dues coses hi faltaven (26-12-2026):

1. ZONES (REGIONS[…]['per_zones'], Aragó, Luchon–Navarra i Catalunya Nord–Arieja). Una imatge més nova que en veu menys de la meitat es descarta sencera, encara
   que alguna zona s'hi vegi bé. Com les zones de l'est del Pirineu català (scripts/est.py), cada zona porta la xifra i la data de la
   imatge més nova que la veu: almenys el 95 % dins la passada i com a molt el 50 % sense veure. Bloc «est» d'actual.json (el nom és el
   de la portada, que ja el sap llegir), amb una data per zona. El total, la sèrie i els CSV no canvien. avui_est.py actualitza el bloc local d’avui.json.
2. FORATS. On el terreny no es va veure, el mapa hi deixava l'ortofoto d'estiu i semblava que no hi hagués neu. Ara hi va la neu de
   l'última imatge que sí que el va veure, dins la finestra anterior o en passades posteriors, amb la data del píxel. Només s'hi afegeix neu: si aquella imatge no n'hi veia,
   continua sent «no es veu», perquè després hi pot haver nevat. Cap xifra no en surt: les zones estimen la part tapada com sempre.
   Els píxels omplerts porten el seu dia al color (scripts/omple.py) i la fitxa del punt el diu.

Un núvol de glaç sembla neu, i en una zona sola pot no notar-se al conjunt de la regió: d'una imatge només es fan servir les zones on
el bosc dens es veu fosc (motor.BOSC_CLAR). Exemple: el 25-12-2026 a l'Alt Gàllego, amb un vel que en doblava el vermell.

Estat a <regió>/dades/parcials.json: què s'ha mirat de cada dia i per què s'ha fet servir o no. Sense Earth Engine.

Ús: python scripts/parcials_regio.py arago [--cau carpeta]      (després de neu_regio.py i abans de regions.py)
"""
import argparse
import datetime as dt
import hashlib
import json
import os
import shutil
import sys

import numpy as np
from PIL import Image
from rasterio.enums import Resampling

import neu_regio as nr
import omple
from neu_regio import mapes, motor, web

VERSIO = 3                      # es puja si canvien les regles d'aquí
MIN_DINS = 0.95                 # com scripts/est.py
MAX_TAPAT = 50
MIN_BOSC = 50                   # ha de bosc dens que s'han de veure per jutjar una zona sola; amb menys, val el que es vegi a tota la regió
PROU = 0.002                    # part del mapa que pot quedar per omplir sense buscar en un dia més
RATLLA = 120                    # m a tocar de la vora de la passada on les clapes no es pinten (sense_ratlla)
VORA = 5000                     # m: amplada de la franja on la neu d'una passada parcial s'acaba de mica en mica (suavitza_vores)


def dies_abans(data, n):
    return (dt.date.fromisoformat(data) - dt.timedelta(n)).isoformat()


def candidats(regio, des, avui):
    """Dies amb imatge a qualsevol tessel·la, de les òrbites de sempre i de les parcials. El més nou, primer."""
    motor.ORBITES = nr.REGIONS[regio].get('parcials', nr.REGIONS[regio]['orbites'])
    return sorted(nr.dates_disponibles(des, avui), reverse=True)


def zones_clares(vermell, vist, dens, zona, noms):
    """{zona: el bosc dens que s'hi veu és fosc}. On se'n veu poc no es pot jutjar sol: val el de tota la regió."""
    ha = motor.RES ** 2 / 1e4
    med = lambda m: float(np.median(vermell[m])) / 1e4 if m.sum() * ha >= MIN_BOSC else None      # noqa: E731
    tot = med(dens & vist)
    out = {}
    for i, n in enumerate(noms, 1):
        v = med(dens & vist & (zona == i))
        v = tot if v is None else v
        out[n] = v is not None and v <= motor.BOSC_CLAR
    return out


def mira(data, c, regio):
    """Què es veu en un dia: {'estat', 'zones': {nom: {dins, vist, clar}}} i, si es pot fer servir, les classes i el recompte."""
    f = nr.fraccio_sense_nuvol(data, c)
    if f < nr.MIN_SENSE_NUVOL:
        return {'estat': 'ennuvolat', 'sense_nuvol': round(100 * f)}, None
    im = motor.imatge(data, 'l1c', c)
    files, vist, neu = motor.calcula(im, c)
    if motor.nuvol_de_glac(im, c)[0] or data in web.llegeix(nr.F_GLAC, {'dies': {}})['dies'].get(regio, []):
        return {'estat': 'núvol de glaç'}, None
    vermell, hi_es = np.zeros(c['forma'], 'uint16'), np.zeros(c['forma'], bool)
    for b in im.values():
        vermell = np.where(motor.visible(b, motor.ndsi_de(b)), b['B04'], vermell)
        hi_es |= (b['B03'] > 0) & (b['B11'] > 0)
    clares, info = zones_clares(vermell, vist, motor.bosc_dens(c), c['zona'], c['noms']), {}
    for i, n in enumerate(c['noms'], 1):
        z = c['rang'] & (c['zona'] == i)
        info[n] = {'dins': 100 * float(hi_es[z].mean()), 'vist': 100 * float(vist[z].mean()), 'clar': clares[n]}
    return {'estat': 'bo', 'zones': info}, {'files': files, 'vist': vist, 'neu': neu & vist, 'cl': mapes.classes(im, vist, neu, c)}


def tria_zones(dies, data, noms):
    """{zona: dia} de les zones amb una imatge més nova que la de la regió. dies: {dia: el que torna mira}."""
    out = {}
    for d in sorted(dies, reverse=True):
        for n in noms:
            z = (dies[d].get('zones') or {}).get(n)
            if d > data and n not in out and z and z['clar'] and z['dins'] >= 100 * MIN_DINS and 100 - z['vist'] <= MAX_TAPAT:
                out[n] = d
    return out


def fonts(dies, zona_dia):
    """[(dia, zones on aquell dia pot omplir)], el més nou primer: dins la finestra de la imatge de la zona, i mai amb ella mateixa.
    Del que cau dins la passada se n'ha de veure almenys la meitat: el que s'escola entre molts núvols no és de fiar."""
    out = []
    for d in sorted(dies, reverse=True):
        zs = [n for n, z in (dies[d].get('zones') or {}).items() if z['clar'] and z['vist'] >= max(z['dins'] * (1 - MAX_TAPAT / 100), 1) and d != zona_dia[n] and d > dies_abans(zona_dia[n], nr.FINESTRA)]
        if zs:
            out.append((d, zs))
    return out


def lluny_de(m, pas=10):
    """Metres de cada píxel fins al més proper de m, fins a VORA (el que és més lluny val VORA). Es compta cada `pas` píxels i s'interpola."""
    alt, ample = m.shape
    q = m[:alt - alt % pas or None, :ample - ample % pas or None][pas // 2::pas, pas // 2::pas].copy()
    n = int(np.ceil(VORA / (motor.RES * pas)))
    d = np.where(q, 0, n).astype('float32')
    for i in range(1, n):
        p = np.pad(q, 1)
        nou = p[1:-1, 1:-1] | p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]
        if i % 2:                       # creu i quadrat alternats: un octàgon, prou rodó per a això
            nou |= p[:-2, :-2] | p[:-2, 2:] | p[2:, :-2] | p[2:, 2:]
        d[nou & ~q] = i
        q |= nou
    d = np.asarray(Image.fromarray(d).resize((ample, alt), Image.BILINEAR))
    return np.minimum(d * motor.RES * pas, VORA)


def suavitza_vores(plens, usats, c):
    """Treu el tall recte que deixa als forats una passada que no cobreix tota la regió: a una banda hi ha la neu d'un dia i a l'altra la
    d'un altre de més vell (26-12-2026: una diagonal de 30 km al costat del Mont Perdut, del 23 al 15 de desembre).

    A menys de VORA metres de la vora, la neu del dia nou que el dia vell no tenia només es pinta per sobre d'una altitud, que puja des
    d'on comença la neu del dia nou fins a on començava la del vell. El que es treu torna a ser «no es veu»: no s'inventa cap píxel, no
    es pinta res d'un dia que no toca i no canvia cap xifra. usats: [(dia + 1 o 255, on es va fer servir, el que torna mira)], per ordre."""
    for i, (num, _, v) in enumerate(usats):
        if num == 255:
            continue
        dins = v['vist'] | (v['cl'] > 0)
        meus = plens == num
        if dins[c['zona'] > 0].all() or not meus.any():
            continue
        vora = lluny_de(~dins)
        franja = meus & (vora < VORA)
        # El que hi hauria sense aquest dia: l'últim d'abans que ho va veure
        vell = np.zeros(plens.shape, 'uint8')
        for n2, m2, v2 in usats[i + 1:]:
            x = m2 & (vell == 0)
            vell[x] = np.where(v2['neu'][x], n2, 255)
        for z in np.unique(c['zona'][franja]):
            aqui = franja & (c['zona'] == z)
            abans = (vora < VORA) & (c['zona'] == z) & (vell > 0) & (vell < 255)
            if not abans.any() or not (aqui & (vell == 255)).any():
                continue
            baix, dalt = np.percentile(c['dem'][aqui], 2), np.percentile(c['dem'][abans], 25)
            if dalt > baix:
                plens[aqui & (vell == 255) & (c['dem'] < baix + (dalt - baix) * (1 - vora / VORA))] = 255
    return plens


def classes_png(im):
    """Classes de mapes.py d'una capa publicada, sense el que s'hi hagi omplert."""
    a = np.array(omple.sense_omple(im).convert('RGBA'))
    k = np.zeros(a.shape[:2], 'uint8')
    for classe, (r, g, b, _) in mapes.PALETA.items():
        k[(a[..., 3] > 0) & (np.abs(a[..., :3].astype(int) - (r, g, b)).sum(-1) < 6)] = classe
    return k


def desa_capa(k, omplert, cami):
    """k: classes; omplert: 0 o número de dia + 1. Paleta amb només els colors que hi surten."""
    if not omplert.any():
        return mapes.desa_capa(k, cami)
    colors, idx = [(0, 0, 0, 0)] + [mapes.PALETA[i] for i in (mapes.NEU, mapes.CLAPES, mapes.DUBTE, mapes.FORA)], k.copy()
    for i in range(int(omplert.max())):
        for fora in (False, True):
            m = (omplert == i + 1) & ((k == mapes.FORA) == fora)
            if m.any():
                idx[m] = len(colors)
                colors.append(omple.color(i, fora) + (255,))
    im = Image.fromarray(idx, 'P')
    im.putpalette([v for x in colors for v in x[:3]])
    im.save(cami, 'PNG', optimize=True, transparency=bytes(x[3] for x in colors))


class Capa:
    """Una imatge publicada del mapa (la general o una peça): les seves classes i on cau cada zona."""

    def __init__(self, rel, limits, c):
        with Image.open(os.path.join(nr.REGIO, rel)) as im:
            self.k = classes_png(im)
        (s, w), (n, e) = limits
        self.rel, self.c = rel, c
        self.px = (n - s) * 111320 / self.k.shape[0]
        self.marc = mapes.Marc(w, s, e, n, self.k.shape[1], self.k.shape[0], mercator=True)

    def porta(self, a):
        return self.marc.mostra(a.astype('uint8'), self.c, Resampling.nearest)


def sense_ratlla(k, px):
    """A la vora de la passada les bandes no acaben al mateix lloc, i els últims píxels, barrejats amb el buit, surten com a «clapes»: una
    ratlla recta i fina de quilòmetres (24-12-2026, Coserans). A menys de RATLLA metres de la vora les clapes passen a «no es veu»; no
    compten a cap xifra. Com a DUBTE i no com a FORA, perquè la vora no avanci cada cop que es torna a desar la capa. px: metres per píxel."""
    n = max(1, int(np.ceil(RATLLA / px)))
    prop = np.pad(k == mapes.FORA, n)
    for eix in (0, 1):
        prop = np.any([np.roll(prop, i, eix) for i in range(-n, n + 1)], axis=0)
    return np.where(prop[n:-n, n:-n] & (k == mapes.CLAPES), mapes.DUBTE, k).astype('uint8')


def compon(capa, noves, plens, cami):
    """Desa la capa amb els píxels de les zones noves canviats (9 = zona nova sense res) i els forats omplerts."""
    x = capa.porta(noves) if noves is not None else np.zeros_like(capa.k)
    k = sense_ratlla(np.where(x == 9, 0, np.where(x > 0, x, capa.k)).astype('uint8'), capa.px)
    # plens: 0 no vist enlloc, 255 vist sense neu, i dia + 1 on aquell dia hi havia neu
    p = capa.porta(plens)
    p = np.where(((k == mapes.DUBTE) | (k == mapes.FORA)) & (p != 255), p, 0).astype('uint8')
    desa_capa(k, p, cami)
    return p


def blanques(capes, limits):
    """Les versions blanques de la capa (scripts/neu_blanca.py), a la carpeta de la regió."""
    import neu_blanca
    neu_blanca.ARREL = nr.REGIO
    b = neu_blanca.blanca(capes['neu'])
    if b:
        capes['neu_blanc'] = b
        capes.update(neu_blanca.lluny(b, limits))
    for q in capes['neu_parts']:
        b = neu_blanca.blanca(q['fitxer'])
        if b:
            q['blanc'] = b


def calcula(regio, c, actual, dates, estat):
    data, mapa, noms = actual['data'], actual['mapa'], c['noms']
    vists, dies = {}, estat['dies']

    def dia(d):
        """Baixa el dia si encara no s'ha mirat en aquesta execució. False si la imatge encara no hi és tota."""
        if d not in vists:
            try:
                info, vists[d] = mira(d, c, regio)
            except motor.SenseImatge as e:
                print('  %s: encara no ha arribat sencera (%s)' % (d, e), flush=True)
                estat.setdefault('pendents', {})[d] = str(e)
                dies.pop(d, None)
                return False
            dies[d] = info
            print('  %s: %s %s' % (d, info['estat'], ' · '.join('%s %d %%%s' % (n, z['vist'], '' if z['clar'] else ' (vel)') for n, z in (info.get('zones') or {}).items())), flush=True)
        return True
    nous = [d for d in dates if d > data]
    for d in nous:
        dia(d)
    zones = tria_zones(dies, data, noms) if nr.REGIONS[regio].get('per_zones') else {}
    # Si el catàleg perd temporalment una peça no desfem una observació vàlida.
    for nom, d in estat.get('anteriors', {}).items():
        if d > data and zones.get(nom, '') < d and d not in dies:
            raise motor.SenseImatge('pendent la passada anterior de %s (%s)' % (nom, d))
    zona_dia = {n: zones.get(n, data) for n in noms}

    # Els forats, del dia més nou al més vell, fins que ja no en queden
    noves = None
    if zones:
        noves = np.zeros(c['forma'], 'uint8')
        for n, d in zones.items():
            m, cl = c['zona'] == noms.index(n) + 1, vists[d]['cl']
            fora = ~vists[d]['vist'] & (cl == 0)
            noves[m] = np.where(fora, mapes.FORA, np.where(cl == 0, 9, cl))[m]
    general = Capa(mapa['capes']['neu'], mapa['limits'], c)
    x = general.porta(noves) if zones else np.zeros_like(general.k)
    no_vist = np.isin(np.where(x > 0, x, general.k), (mapes.DUBTE, mapes.FORA))
    plens, omplen, usats = np.zeros(c['forma'], 'uint8'), [], []
    for d in dates:
        queda = no_vist & (general.porta(plens) == 0)
        if queda.mean() < PROU or len(omplen) == omple.MAX_DIES:
            break
        if d == data and not zones or not dia(d):
            continue
        f = dict(fonts({d: dies[d]}, zona_dia)).get(d)
        if not f or vists[d] is None:
            continue
        veu = np.isin(c['zona'], [noms.index(n) + 1 for n in f]) & vists[d]['vist']
        m = veu & (plens == 0)
        ara = m & vists[d]['neu']
        if not (general.porta(ara) & no_vist).any():
            plens[m] = 255
            usats.append((255, veu, vists[d]))
            continue
        omplen.append(d)
        plens[m] = np.where(ara[m], len(omplen), 255)
        usats.append((len(omplen), veu, vists[d]))
    plens = suavitza_vores(plens, usats, c)

    # Les capes: el mapa de la regió, amb els forats; i, si hi ha zones noves, una còpia amb elles a sobre
    D_EST = os.path.join(nr.DADES, 'est')
    shutil.rmtree(D_EST, ignore_errors=True)
    parts = [Capa(p['fitxer'], p['limits'], c) for p in mapa['capes']['neu_parts']]
    est = None
    if zones:
        os.makedirs(D_EST)
        cami = lambda rel: 'dades/est/' + os.path.basename(rel)      # noqa: E731
        capes = {'neu': cami(general.rel), 'neu_parts': [{'fitxer': cami(p['fitxer']), 'limits': p['limits']} for p in mapa['capes']['neu_parts']], 'omple': omplen}
        compon(general, noves, plens, os.path.join(nr.REGIO, capes['neu']))
        for q, p in zip(capes['neu_parts'], parts):
            compon(p, noves, plens, os.path.join(nr.REGIO, q['fitxer']))
        blanques(capes, mapa['limits'])
        h = hashlib.md5()
        for f in sorted(os.listdir(D_EST)):
            with open(os.path.join(D_EST, f), 'rb') as g:
                h.update(g.read())
        ultim = max(zones.values())
        est = {'data': ultim, 'zones': {}, 'mapa': {'data': ultim, 'v': ultim + '-' + h.hexdigest()[:8], 'limits': mapa['limits'], 'capes': capes}}
        if (noves == mapes.FORA).any() or mapa.get('fora_color'):
            est['mapa']['fora_color'] = True
        for n in noms:
            if n in zones:
                i = noms.index(n) + 1
                est['zones'][n] = dict(web.resum_zona(vists[zones[n]]['files'], lambda f, i=i: f['zona'] == i, True), data=zones[n])
    # Al mapa de la regió, els forats de les zones que ja en tenen un de més nou no s'omplen: aquells dies s'han triat per a l'altre
    sol = np.where(np.isin(c['zona'], [noms.index(n) + 1 for n in zones]), 0, plens).astype('uint8') if zones else plens
    for k in [general] + parts:
        compon(k, None, sol, os.path.join(nr.REGIO, k.rel))
    blanques(mapa['capes'], mapa['limits'])
    return zones, omplen, est


def vigent(estat, base, dates, mapa):
    """Res a fer: el mateix mapa de sota, amb els forats posats, i cap imatge que no s'hagi mirat ja."""
    return estat.get('base') == base and 'omple' in mapa['capes'] and set(dates) <= set(estat.get('mirats', []))


def versio_nival(actual):
    contingut = {k: v for k, v in actual.items() if k not in ('actualitzat', 'properes', 'versio_nival')}
    return nr.empremta(json.dumps(contingut, sort_keys=True, allow_nan=False).encode())


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('regio', choices=nr.REGIONS)
    ap.add_argument('--cau', help='carpeta on es guarden les capes que no canvien')
    a = ap.parse_args()
    nr.configura(a.regio)
    f_estat = os.path.join(nr.DADES, 'parcials.json')
    actual, estat = web.llegeix(nr.F_ACTUAL, {}), web.llegeix(f_estat, {})
    mapa = actual.get('mapa') or {}
    if not mapa.get('capes'):
        print('Sense mapa: res a fer.')
        return
    data, avui = actual['data'], dt.datetime.now(dt.timezone.utc).date().isoformat()
    # Una zona pot tenir una imatge més nova que la de la regió, i la finestra dels forats es compta des de la seva
    dates = [d for d in candidats(a.regio, dies_abans(data, nr.FINESTRA - 1), avui)]
    base = [VERSIO, data, mapa['m'], mapa['mm'], actual['m'], bool(nr.REGIONS[a.regio].get('per_zones')),
            MIN_DINS, MAX_TAPAT, nr.FINESTRA, motor.NUVOL_VERD, motor.BOSC_CLAR]
    dates = sorted(set(dates) | {d for d in estat.get('pendents', {}) if dies_abans(avui, 30) <= d <= avui and d > dies_abans(data, nr.FINESTRA)}, reverse=True)
    if vigent(estat, base, dates, mapa):
        print('%s: cap imatge nova per mirar.' % a.regio)
    else:
        print('%s: mapa del %s, %d dies per mirar' % (a.regio, data, len(dates)), flush=True)
        estat = {'base': base, 'dies': {}, 'anteriors': estat.get('zones', {})}
        zones, omplen, est = calcula(a.regio, motor.capes_fixes(a.cau), actual, dates, estat)
        estat.pop('anteriors', None)
        mapa['capes']['omple'] = omplen
        nr.posa_versio(mapa)
        # Els dies més vells que ja no calien també queden per mirats. Els que no han arribat sencers es tornen a mirar, però no sempre
        limit = dies_abans(avui, 30)
        estat.update(mirats=sorted(d for d in dates if d not in estat.get('pendents', {}) or d < limit), zones=zones, omple=omplen, est=est)
        web.desa(f_estat, estat)
    est = estat.get('est')
    actual.pop('est', None)
    if est:
        nr.franges_ha.posa(est['zones'], a.regio)
        actual['est'] = est
        print('Zones amb una imatge més nova: ' + ', '.join('%s (%s): %.0f km²' % (n, z['data'], z['neu_est_ha'] / 100) for n, z in est['zones'].items()))
    print('Forats omplerts amb: ' + (', '.join(mapa['capes'].get('omple') or []) or 'res'))
    actual['versio_nival'] = versio_nival(actual)
    web.desa(nr.F_ACTUAL, actual)


if __name__ == '__main__':
    sys.exit(main())
