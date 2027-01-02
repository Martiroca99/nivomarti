#!/usr/bin/env python3
"""La neu de les altres regions (Andorra, l'Aragó, i la Catalunya Nord i l'Arieja), amb Sentinel-2 i sense Google Earth Engine.

Fa servir el motor de qualitat/recalcul/motor.py, amb la mateixa regla de neu que la resta del web (els llindars es llegeixen
de scripts/actualitza_neu.py): si allà canvien, aquí també. De cada regió només canvien les zones, les tessel·les i òrbites de
Sentinel-2 que la cobreixen i les cotes: és el diccionari REGIONS.

  python scripts/neu_regio.py andorra                    # els dies nous i els dels últims DIES_REVISIO dies
  python scripts/neu_regio.py arago --temporada 2023     # de l'1-XI-2023 a l'1-VI-2024
  python scripts/neu_regio.py arago --mapes              # refà els mapes de l'última imatge
  python scripts/neu_regio.py arago --fons 2025-08-01    # refà el fons d'estiu del timelapse amb la imatge d'aquest dia

Escriu a <regió>/dades/ els mateixos fitxers, amb el mateix format, que la portada llegeix de dades/: serie.json, perfils.json,
web/, actual.json i els seus mapes, avui.json, timelapse/ i neu_punt/. Els camins de dins dels JSON també són «dades/…»: la
pàgina (scripts/regions.py) hi posa la regió al davant. Els fotogrames, el calendari i les capes blanques els fan els mateixos
scripts que a la portada, executats des d'una carpeta on «dades» és la de la regió.
"""
import argparse
import datetime as dt
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse

import numpy as np
import rasterio
from PIL import Image
from rasterio.enums import Resampling
from rasterio.transform import Affine

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path[:0] = [os.path.join(ARREL, 'qualitat', 'recalcul'), os.path.join(ARREL, 'scripts'), os.path.join(ARREL, 'xarxes')]
import franges_ha  # noqa: E402
import mapes  # noqa: E402
import motor  # noqa: E402
import neu_punt  # noqa: E402
import serie_s2  # noqa: E402
from motor import web  # noqa: E402

# mida_tl: px d'ample dels fotogrames del timelapse; els HD fan el doble (a Andorra, uns 21 m per píxel: la banda B11 és de 20 m)
# parcials: les òrbites que scripts/parcials_regio.py també mira per omplir el que tapen els núvols (sense dir-ho, les mateixes), i
# per_zones: si una imatge més nova en veu zones senceres, aquelles zones en porten la xifra
# px: ample dels mapes estàtics i d'«Abans i ara». A les regions grans, 1.800 en lloc de 2.400: cada imatge nova pesa la meitat al repositori
REGIONS = {
    # La tessel·la 31TCH cobreix tot Andorra, i totes les òrbites la veuen sencera. El punt més baix del país és a uns 840 m
    'andorra': {'fus': '31', 'tesseles': ('CH',), 'orbites': None, 'cotes': (800, 3000), 'mida_tl': 800, 'px': 2400},
    # L'òrbita R051 la veu sencera; la R094 només en veu la meitat oest i no es fa servir
    'arago': {'fus': '30', 'tesseles': ('XN', 'YN'), 'orbites': ('R051',), 'cotes': (1000, 3400), 'mida_tl': 1000, 'px': 1800,
              'parcials': ('R051', 'R094'), 'per_zones': True},
    # Cap òrbita la veu sencera: a la R051 li falta l'est de Cerdanya-Canigó i a la R008, l'oest del Coserans. Cada zona compta
    # els dies que se'n veu almenys la meitat, com a la resta del web (scripts/serie_s2.py)
    'catalunya-nord-arieja': {'fus': '31', 'tesseles': ('CH', 'DH', 'DG'), 'orbites': None, 'cotes': (1000, 3200), 'mida_tl': 1000, 'px': 1800, 'per_zones': True},
    # Les mateixes tessel·les i la mateixa òrbita que l'Aragó. La R051 veu senceres totes les zones menys l'extrem oest del País Basc
    # (en veu el 82-85 %); la R094 no veu ni Luchon ni l'Aura, i no es fa servir perquè el total no depengui de la passada
    'luchon-navarra': {'fus': '30', 'tesseles': ('XN', 'YN'), 'orbites': ('R051',), 'cotes': (1000, 3400), 'mida_tl': 1000, 'px': 1800,
                       'parcials': ('R051', 'R094'), 'per_zones': True},
}
TOTA = "Tota l'àrea"                    # mateix nom que a dades/serie.json
FINESTRA = 14                           # com scripts/timelapse_neu.py: dies enrere on es busca l'última observació clara
DIES_CLASSES = FINESTRA + 8             # dies que es guarden a D_DIES
DIES_FORA = 400                         # dies ennuvolats que es recorden per no tornar-los a mirar
MIN_SENSE_NUVOL = 0.25                  # per sota, no val la pena baixar la imatge (cal veure'n MIN_VISIBLE)

F_GLAC = os.path.join(ARREL, 'qualitat', 'recalcul', 'nuvols_de_glac.json')     # dies que són un núvol de glaç, mirats un per un


def configura(regio):
    """Tria la regió: on s'escriu, quines zones es miren i quines imatges es baixen."""
    global REGIO, DADES, F_ZONES, F_SERIE, F_PERFILS, F_ACTUAL, F_AVUI, F_DESCARTATS, D_TL, F_TL, D_DIES, MIDA_TL
    r = REGIONS[regio]
    MIDA_TL = r['mida_tl']
    REGIO = os.path.join(ARREL, regio)
    DADES = os.path.join(REGIO, 'dades')
    F_ZONES, F_SERIE, F_PERFILS, F_ACTUAL, F_AVUI, F_DESCARTATS = (
        os.path.join(DADES, f) for f in ('zones.geojson', 'serie.json', 'perfils.json', 'actual.json', 'avui.json', 'descartats.json'))
    D_TL = os.path.join(DADES, 'timelapse')
    F_TL = os.path.join(D_TL, 'index.json')
    D_DIES = os.path.join(D_TL, 'dies')     # classes de cada imatge recent: d'aquí surten els fotogrames setmanals
    motor.FUS, motor.CRS = r['fus'], 'EPSG:326' + r['fus']
    motor.TESSELES, motor.ORBITES = r['tesseles'], r['orbites']
    motor.F_ZONES = F_ZONES
    motor.SATELLIT_SENSE_L1C = True
    web.MAPA_PX = r['px']
    web.COTA_MIN, web.COTA_MAX = r['cotes']
    web.N_FRANGES = round((web.COTA_MAX - web.COTA_MIN) / web.PAS)


def dates_disponibles(des, fins, totes=False):
    """Descobreix dies a totes les tessel·les. Una sola peça encara no acredita cobertura."""
    return sorted({dia for t in motor.TESSELES for dia in dates_tessela(t, des, fins, totes)})


def dates_tessela(t, des, fins, totes=False):
    """Dies amb imatge L2A a l'arxiu públic entre dues dates (incloses). totes: també fora de la temporada de neu."""
    dies, (a, m) = set(), (int(des[:4]), int(des[5:7]))
    while '%d-%02d' % (a, m) <= fins[:7]:
        if motor.ORBITES:                   # l'òrbita només surt al nom de l'L1C
            noms = [n for sat in 'ABCD' for n in motor.llista_gcs(prefix='tiles/%s/T/%s/S2%s_MSIL1C_%d%02d' % (motor.FUS, t, sat, a, m), delimiter='/')[0]]
            trobats = [re.search(r'_MSIL1C_(\d{8})T', n)[1] for n in noms if n.split('_')[4] in motor.ORBITES]
        else:
            p = 'sentinel-s2-l2a-cogs/%s/T/%s/%d/%d/' % (motor.FUS, t, a, m)
            xml = motor.baixa(motor.AWS + '?list-type=2&delimiter=/&prefix=' + urllib.parse.quote(p)).decode()
            trobats = re.findall(r'/S2[A-Z]_%sT%s_(\d{8})_\d+_L2A/' % (motor.FUS, t), xml)
        dies |= {'%s-%s-%s' % (d[:4], d[4:6], d[6:]) for d in trobats}
        a, m = (a + 1, 1) if m == 12 else (a, m + 1)
    return sorted(d for d in dies if des <= d <= fins and (totes or web.dins_temporada(d)))


def fraccio_sense_nuvol(data, c, info=None):
    """Fracció de la regió amb imatge i sense núvol segur (classe 9 de l'SCL): decideix si cal baixar les bandes. Les altres classes
    de núvol poden ser un vel transparent, i això només ho diuen les bandes (motor.es_nuvol)."""
    dins, vist = c['zona'] > 0, np.zeros(c['forma'], bool)
    cobertura = np.zeros(c['forma'], bool)
    peces = {}
    for t in motor.TESSELES:
        escenes = motor.escenes_l2a(data, t)
        peces[t] = [sat for sat, _ in escenes]
        if info is not None:
            info['peces_scl'] = peces
        if not escenes:
            raise motor.SenseImatge('falta L2A/SCL de ' + t)
        te_scl = False
        for _, u in escenes:
            try:
                scl, (r0, r1, q0, q1) = motor.llegeix_banda(u + 'SCL.tif', c['T'], c['forma'])
            except urllib.error.HTTPError as e:     # a l'arxiu públic, algun dia li falta el mapa de núvols: sense, no es pot jutjar
                if e.code != 404:
                    raise
                raise motor.SenseImatge("sense el mapa de núvols de l'arxiu") from e
            if scl is not None:
                te_scl |= bool((scl > 0).any())
                cobertura[r0:r1, q0:q1] |= scl > 0
                vist[r0:r1, q0:q1] |= (scl > 0) & (scl != 9)
        if not te_scl:
            raise motor.SenseImatge('SCL buit de ' + t)
    if not cobertura[dins].any():
        raise motor.SenseImatge('SCL sense píxels vàlids')
    if info is not None:
        info['cobertura_scl'] = round(100 * float(cobertura[dins].mean()), 3)
        info['prefiltre_scl'] = round(100 * float(vist[dins].mean()), 3)
    fraccio = float(vist[dins].mean())
    if fraccio < MIN_SENSE_NUVOL:
        # Si manca la classificació d'un satèl·lit que va passar, el prefiltre pot donar un fals descart.
        for t in motor.TESSELES:
            l1c = {s for s, _, _ in motor.escenes_l1c(data, t)}
            if info is not None:
                info.setdefault('peces_l1c', {})[t] = sorted(l1c)
            if not l1c or not l1c.issubset(peces[t]):
                raise motor.SenseImatge('L1C/SCL incomplet de ' + t)
    return fraccio


def desa_classes(data, vist, neu, c):
    """Classes d'un dia al marc del timelapse: 1 neu, 3 no vist. Mateix rectangle que les capes del mapa."""
    m = marc_timelapse()
    cl = np.where(c['zona'] > 0, np.where(vist, np.where(neu, mapes.NEU, 0), mapes.DUBTE), 0).astype('uint8')
    os.makedirs(D_DIES, exist_ok=True)
    mapes.desa_capa(m.mostra(cl, c, Resampling.nearest), os.path.join(D_DIES, data + '.png'))


def limits():
    with open(F_ZONES, encoding='utf-8') as f:
        return mapes._limits([a for x in json.load(f)['features'] for a in mapes._anells(x['geometry'])])


def marc_timelapse(ample=None):
    ample = ample or 2 * MIDA_TL
    m = mapes.Marc(*limits(), ample, mercator=True)
    if m.forma[0] % 2:                      # l'alçada HD ha de ser el doble exacte de la petita
        m = mapes.Marc(*limits(), ample, m.forma[0] + 1, mercator=True)
    return m


def calcula_dia(data, c, info=None):
    """(registre, perfils) d'un dia, i les seves classes. (None, % visible) si aquell dia no es veu prou terreny.
    El registre porta el perfil per franges de cada zona, amb decimals, i el % on no arriba la imatge («fora»): només es
    desen a actual.json (vegeu actualitza)."""
    info = {} if info is None else info
    vist_scl = fraccio_sense_nuvol(data, c, info)
    if vist_scl < MIN_SENSE_NUVOL:
        info['motiu'] = 'prefiltre_scl'
        return None, round(100 * vist_scl)
    im = motor.imatge(data, 'l1c', c)
    files, vist, neu = motor.calcula(im, c)
    visible = float(vist[c['zona'] > 0].mean())
    info.update(visible=round(100 * visible, 4), visible_rang=round(100 * float(vist[c['rang']].mean()), 4),
                satellits=sorted(im), fora=fora_imatge(im, c))
    if visible < web.MIN_VISIBLE:
        info['motiu'] = 'visibilitat'
        return None, round(100 * visible)
    glac, tapat = motor.nuvol_de_glac(im, c)
    info.update(vel=bool(glac), fraccio_bosc_clar=round(float(tapat), 4))
    if glac or data in web.llegeix(F_GLAC, {'dies': {}})['dies'].get(os.path.basename(REGIO), []):                                # sembla neu, però és un núvol: el que se'n veu de debò, com a molt
        info['motiu'] = 'nuvol_glac'
        return None, round(100 * visible * (1 - tapat))
    info['motiu'] = 'admesa'
    desa_classes(data, vist, neu & vist, c)
    return dict(web.resultat_dia(files, c['noms'], data, visible, amb_perfil=True), fora=info['fora']), web.perfils_dia(files, c['noms'])


def fora_imatge(im, c):
    """% de cada zona on no arriba la passada, si n'hi ha: aquell terreny no es veu, però no per culpa dels núvols."""
    hi_es = np.any([(x['B03'] > 0) & (x['B11'] > 0) for x in im.values()], axis=0)
    pct = {TOTA: 100 * float((~hi_es[c['rang']]).mean())}
    pct.update({n: 100 * float((~hi_es[c['rang'] & (c['zona'] == i)]).mean()) for i, n in enumerate(c['noms'], 1)})
    return {n: round(p, 1) for n, p in pct.items() if p >= 1}


# ---------------------------------------------------------------- sèries
def ara():
    return dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ')


def franges():
    return ['%d-%d' % (web.COTA_MIN + i * web.PAS, web.COTA_MIN + (i + 1) * web.PAS) for i in range(web.N_FRANGES)]


def desa_series(fets, perfils, fora, noms, passades):
    web.desa(F_SERIE, {'actualitzat': ara(),
                       'parametres': dict(web.PAR, escala_m=motor.RES, min_visible=web.MIN_VISIBLE,
                                          cota_min=web.COTA_MIN, cota_max=web.COTA_MAX, pas=web.PAS),
                       'zones': [TOTA] + noms, 'passades': {d: passades[d] for d in sorted(passades) if d > max(fets)},
                       'dies': [fets[d] for d in sorted(fets)]})
    web.desa(F_PERFILS, {'franges': franges(),
                         'ordre': ['total', 'N', 'E', 'S', 'O'], 'dies': {d: perfils[d] for d in sorted(perfils)}})
    web.desa(F_DESCARTATS, sorted(fora)[-DIES_FORA:])


def properes_passades(avui):
    """Cada satèl·lit repeteix l'òrbita als 10 dies."""
    fa10 = (dt.date.fromisoformat(avui) - dt.timedelta(10)).isoformat()
    passades = [dt.date.fromisoformat(d) for d in dates_disponibles(fa10, avui, totes=True) if d < avui]
    return sorted({(d + dt.timedelta(10 * k)).isoformat() for d in passades for k in (1, 2)})


# ---------------------------------------------------------------- mapes
def bandes_10m(data, c):
    """Vermell, verd i blau a 10 m de cada passada, a la graella de `c` partida per dos."""
    T, forma, out = c['T'] * Affine.scale(.5), (c['forma'][0] * 2, c['forma'][1] * 2), {}
    caixa = rasterio.transform.array_bounds(*forma, T)
    for t in motor.TESSELES:
        for sat, urls, menys in motor.escenes_l1c(data, t):
            im = out.setdefault(sat, {b: np.zeros(forma, 'uint16') for b in ('B04', 'B03', 'B02')})
            for b in ('B04', 'B03', 'B02'):
                with rasterio.MemoryFile(motor.baixa(urls[b])) as f, f.open() as s:
                    w = rasterio.windows.from_bounds(*caixa, s.transform)
                    # Només el tros de la graella que toca la tessel·la: a les regions grans, la graella sencera no cap a la memòria
                    q0, r0 = max(0, -round(w.col_off)), max(0, -round(w.row_off))
                    q1, r1 = min(forma[1], s.width - round(w.col_off)), min(forma[0], s.height - round(w.row_off))
                    if q0 >= q1 or r0 >= r1:
                        continue
                    a = s.read(1, window=rasterio.windows.Window(round(w.col_off) + q0, round(w.row_off) + r0, q1 - q0, r1 - r0))
                dst = im[b][r0:r1, q0:q1]
                m = (dst == 0) & (a > 0)        # les tessel·les es toquen, i si la passada ve en dos trossos, cadascun omple el que falta
                dst[m] = np.maximum(a[m].astype('int32') - menys, 1)
    return out


def fes_mapes(data, c, surt):
    im = motor.imatge(data, 'l1c', c)
    _, vist, neu = motor.calcula(im, c)
    return mapes.fes_mapes(data, im, vist, neu, c, surt, f_zones=F_ZONES, color=mapes.color_real(bandes_10m(data, c)))


def dia_anterior(data, visibles):
    """L'«abans» d'«Abans i ara», amb la regla de scripts/actualitza_neu.py: el dia clar més recent d'entre 5 i 21 dies abans."""
    cands = [d for d in visibles if web.es_clara(d, visibles) and 0 < web._dies(d, data) <= web.ABANS_MAX_DIES]
    lluny = [d for d in cands if web._dies(d, data) >= web.ABANS_MIN_DIES]
    return max(lluny or cands, default=None)


def tots_els_mapes(data, visibles, c):
    mapa = fes_mapes(data, c, REGIO)
    mapa.pop('origen')
    clar = web.es_clara(data, visibles)
    if not clar:                            # el comparador només ensenya dies clars: l'«ara» és l'últim que ho sigui
        clares = [d for d in visibles if web.es_clara(d, visibles) and d < data]
        if not clares or web._dies(max(clares), data) > web.ABANS_MAX_DIES:
            return mapa
        data = max(clares)
    ant = dia_anterior(data, visibles)
    for clau, dia in (('clara', None if clar else data), ('anterior', ant)):
        if not dia:
            continue
        with tempfile.TemporaryDirectory() as t:
            m = fes_mapes(dia, c, t)
            mapa[clau] = {k: m[k] for k in ('fitxer', 'data', 'px', 'm', 'mm', 'zones')}      # px: sense, el mòbil baixa la imatge gran
            for f in [m['fitxer']] + list(m['zones'].values()):
                for g in (f, web.versio_mobil(f)):
                    shutil.copy(os.path.join(t, g), os.path.join(REGIO, g.replace('mapa_neu', 'mapa_' + clau)))
            mapa[clau]['fitxer'] = m['fitxer'].replace('mapa_neu', 'mapa_' + clau)
            mapa[clau]['zones'] = {n: f.replace('mapa_neu', 'mapa_' + clau) for n, f in m['zones'].items()}
    return mapa


# ---------------------------------------------------------------- timelapse
def classes_dia(data, mida):
    return neu_punt.classes_png(os.path.join(D_DIES, data + '.png'), mida)


def primer_dia_classes(avui, ultima):
    """Des de quin dia es guarden les classes (D_DIES): els últims DIES_CLASSES dies i sempre la finestra de l'última imatge, encara
    que faci setmanes que no n'arriba cap de clara (28-XII-2026: l'Aragó perdia el 5-XII i prova_regions.py aturava el robot)."""
    return min((dt.date.fromisoformat(avui) - dt.timedelta(DIES_CLASSES)).isoformat(),
               (dt.date.fromisoformat(ultima) - dt.timedelta(FINESTRA - 1)).isoformat())


def compta(cl, rang, area):
    """Hectàrees de neu i fracció vista d'un fotograma, només a les altituds que s'analitzen, com totes les altres xifres."""
    return {'neu_ha': round(float((area * (rang & (cl == neu_punt.NEU))).sum()) * 100),
            'vist': round(float((area * (rang & (cl != neu_punt.NV))).sum() / (area * rang).sum()), 3)}


def fotogrames(any_, avui, zona, rang, area, idx, serie):
    """Un fotograma per diumenge (com scripts/timelapse_neu.py): l'última observació clara de cada píxel en 14 dies.
    serie: tots els dies calculats. D_DIES només guarda els recents: si a una setmana ja feta li falta algun dia, no es refà,
    perquè sortiria amb menys observacions que abans."""
    os.makedirs(D_DIES, exist_ok=True)      # git no guarda carpetes buides: quan fa setmanes que no hi ha cap imatge, no hi és
    dies = sorted(f[:-4] for f in os.listdir(D_DIES))
    d = dt.date(any_, 11, 7)
    d += dt.timedelta((6 - d.weekday()) % 7)
    fets = {f['d']: f for f in idx['temporades'].get(str(any_), []) if not f.get('ara')}
    os.makedirs(os.path.join(D_TL, str(any_)), exist_ok=True)
    while d <= min(dt.date(any_ + 1, 6, 1), avui - dt.timedelta(1)):
        dia, inici = d.isoformat(), (d - dt.timedelta(FINESTRA - 1)).isoformat()
        d += dt.timedelta(7)
        finestra = [x for x in dies if inici <= x <= dia]
        if dia in fets and (not finestra or any(inici <= x <= dia and x not in dies for x in serie)):
            continue
        cl = np.where(zona > 0, neu_punt.NV, 0).astype('int8')
        for x in finestra:
            k = classes_dia(x, zona.shape[::-1])
            cl = np.where((k != neu_punt.NV) & (zona > 0), k, cl)
        rel = 'dades/timelapse/%d/%s' % (any_, dia)
        im = np.where(cl == neu_punt.NEU, mapes.NEU, np.where(cl == neu_punt.NV, mapes.DUBTE, 0)).astype('uint8')
        petit = neu_punt.majoria(cl)
        im1 = np.where(petit == neu_punt.NEU, mapes.NEU, np.where(petit == neu_punt.NV, mapes.DUBTE, 0)).astype('uint8')
        mapes.desa_capa(im, os.path.join(REGIO, rel + '_hd.png'))
        mapes.desa_capa(im1, os.path.join(REGIO, rel + '.png'))
        fets[dia] = dict({'d': dia, 'f': rel + '.png', 'hd': rel + '_hd.png', 'm': web.VERSIO_MASCARA}, **compta(cl, rang, area))
    if fets:
        idx['temporades'][str(any_)] = [fets[k] for k in sorted(fets)]


def rang_timelapse(c):
    """Els píxels dels fotogrames HD que són dins d'una zona i entre la cota mínima i la màxima de la regió."""
    return marc_timelapse().mostra(c['rang'].astype('uint8'), c, Resampling.nearest) > 0


def timelapse(anys, avui, serie, c):
    m = marc_timelapse()
    alt, ample = m.forma
    w, s, e, n = limits()
    lim = [[s, w], [n, e]]
    idx = web.llegeix(F_TL, {'temporades': {}})
    if idx['temporades'] and idx.get('limits') != lim:      # límits nous: cap fotograma dels d'abans no val, ni els de setmanes sense imatges
        falten = [d for d in serie if not os.path.exists(os.path.join(D_DIES, d + '.png'))]
        if falten:
            raise SystemExit('Els límits han canviat: per refer els fotogrames calen les classes de tots els dies (en falten %d)' % len(falten))
        idx['temporades'] = {}
        for carpeta, _, fitxers in os.walk(D_TL):
            for f in fitxers:
                if carpeta != D_DIES and f.endswith('.png'):
                    os.remove(os.path.join(carpeta, f))
        if os.path.exists(os.path.join(D_TL, 'imatges.json')):
            os.remove(os.path.join(D_TL, 'imatges.json'))
    idx.update({'v': empremta(json.dumps([lim, web.VERSIO_MASCARA, motor.NUVOL_VERD, motor.BOSC_CLAR]).encode()), 'm': web.VERSIO_MASCARA, 'finestra': FINESTRA, 'mida': [ample // 2, alt // 2], 'mida_hd': [ample, alt], 'limits': lim,
                'fons': 'dades/timelapse/fons.jpg', 'fons_hd': 'dades/timelapse/fons_hd.jpg'})
    zona, _ = neu_punt.rasteritza_zones(web.llegeix(F_ZONES, None), lim, (ample, alt))
    area = neu_punt.area_fila_km2(lim, (ample, alt))[:, None]
    rang = rang_timelapse(c) & (zona > 0)
    for a in anys:
        fotogrames(a, avui, zona, rang, area, idx, serie)
    web.desa(F_TL, idx)


def fons(dates, c):
    """Fons del timelapse: color real d'un dia clar d'estiu, enfosquit fora de la regió i amb les vores de les zones.
    Els altres dies, de qualsevol òrbita, omplen només el tros on la passada del primer no arriba."""
    with open(F_ZONES, encoding='utf-8') as f:
        geoms = [x['geometry'] for x in json.load(f)['features']]
    m = marc_timelapse(3000)
    color = mapes.color_real(bandes_10m(dates[0], c))
    motor.ORBITES = None
    for data in dates[1:]:
        color = np.where((color > 0).all(0), color, mapes.color_real(bandes_10m(data, c)))
    rgb = m.mostra(color, {'T': c['T'], 'forma': c['forma']}, Resampling.bilinear)
    mapes._vel(rgb, ~m.dins(geoms), '0b1424', 0.6)
    mapes._vel(rgb, m.vora(geoms, 2), 'ffffff', 0.6)
    os.makedirs(D_TL, exist_ok=True)
    mapes._jpg(rgb, os.path.join(D_TL, 'fons_hd.jpg'))
    gran = Image.open(os.path.join(D_TL, 'fons_hd.jpg'))
    gran.resize((gran.width // 2, gran.height // 2), Image.LANCZOS).save(os.path.join(D_TL, 'fons.jpg'), quality=82, optimize=True, progressive=True)


# ---------------------------------------------------------------- la resta de fitxers de la portada
def scripts_del_web(*noms):
    """Executa scripts de la portada amb «dades» = <regió>/dades: cadascun busca les dades a partir de la seva carpeta."""
    with tempfile.TemporaryDirectory() as t:
        for carpeta in ('scripts', 'qualitat', 'xarxes'):
            os.symlink(os.path.join(ARREL, carpeta), os.path.join(t, carpeta))
        os.symlink(DADES, os.path.join(t, 'dades'))
        for nom in noms:
            # L'import de neu_punt via un enllaç simbòlic resol el directori real.
            env = dict(os.environ, NEU_ARREL_REGIO=REGIO) if nom == 'vist.py' else None
            subprocess.run([sys.executable, os.path.join(t, 'scripts', nom)], check=True, cwd=t, env=env)
            if nom == 'vist.py':
                fitxa = web.llegeix(os.path.join(DADES, 'neu_punt', 'vist.json'), {})
                if fitxa.get('data') != web.llegeix(F_ACTUAL, {})['data'] or fitxa.get('limits') != web.llegeix(F_TL, {})['limits']:
                    raise ValueError('vist.json no correspon a la data o al territori de ' + REGIO)


def desa_avui(actual, dies):
    """Com xarxes/targeta.py: la xifra que la portada ensenya abans de llegir la sèrie."""
    from targeta import mostra_cota
    dies = [d for d in dies if serie_s2.dins_temporada(d['data'])]
    h = serie_s2.habitual(dies, actual['data'], TOTA)
    web.desa(F_AVUI, {'data': actual['data'], 'actualitzat': actual['actualitzat'], 'habitual': h['pct'] if h and not h['poca'] else None, 'zones': {
        n: {'km2': serie_s2.km2(z['neu_est_ha']), 'pct_nevat': z['pct_nevat'], 'cota': z['cota'] if mostra_cota(z) else None,
            'visible': actual['visible'] if n == TOTA else round(100 - z['pct_sense_dades']),
            'posicio': serie_s2.posicio(dies, actual['data'], n),
            **detall_neu(z, dies, n)} for n, z in actual['zones'].items()}})


def detall_neu(z, dies, nom):
    d = {k: z[k] for k in ('neu_obs_ha', 'neu_est_ha', 'pct_sense_dades', 'sense_suport_ha') if k in z}
    if z['pct_sense_dades'] > 50:
        d.update(cota=None, posicio=None, qualitat='insuficient')
        if z['pct_sense_dades'] >= 100:
            d.update(km2=None, pct_nevat=None, neu_est_ha=None, qualitat='indeterminada')
        for dia in reversed(dies):
            v = dia['zones'].get(nom)
            if v and v['pct_sense_dades'] <= 50 and v.get('neu_est_ha') is not None:
                d['darrera_valida'] = {'data': dia['data'], 'neu_est_ha': v['neu_est_ha']}
                break
    return d


def amb_perfil(dia, perfils, fi, vell):
    """El dia amb el perfil per franges de cada zona, com dades/actual.json: sense ell la portada no pot dir on comença la neu i
    escriu «Neu dispersa». Per ordre: el d'ara mateix, el que ja hi havia desat del mateix dia o, si no, el de perfils.json (enters)."""
    if not fi and vell.get('data') == dia['data'] and vell.get('m') == dia['m']:
        fi = {n: z['perfil'] for n, z in vell['zones'].items() if z.get('perfil')}
    fi = fi or {n: dict(zip(['franges', 'total', 'N', 'E', 'S', 'O'], [franges()] + p)) for n, p in perfils.items()}
    return dict(dia, zones={n: dict(z, perfil=fi[n]) for n, z in dia['zones'].items()})


def empremta(*trossos):
    return hashlib.md5(b''.join(trossos)).hexdigest()[:10]


def posa_versio(mapa):
    """«v» de cada mapa: empremta del contingut de les seves imatges. Va a l'adreça (?v=): si es refà una imatge del mateix dia, el
    mòbil que ja la tenia desada la torna a baixar. Amb la data sola, es quedava la vella (23-12-2026, límits nous amb la neu d'abans)."""
    for m in [mapa] + [mapa[k] for k in ('clara', 'anterior') if mapa.get(k)]:
        capes = m.get('capes') or {}
        fs = [m['fitxer']] + sorted(m['zones'].values()) + [x for x in capes.values() if isinstance(x, str)]
        fs += [p[k] for p in capes.get('neu_parts', []) for k in ('fitxer', 'blanc') if p.get(k)]
        m['v'] = empremta(json.dumps(m.get('limits')).encode(), *[open(os.path.join(REGIO, f), 'rb').read() for f in fs])


def acaba(fets, perfils, fins, fora_ara, c, avui, anys, refes_mapes):
    data = max(fets)
    visibles = {d: r['visible'] for d, r in fets.items()}
    vell = web.llegeix(F_ACTUAL, {})
    actual = dict(amb_perfil(fets[data], perfils[data], fins.get(data), vell), actualitzat=ara(), properes=properes_passades(avui), parcials=[])
    fora_ara = fora_ara.get(data) if data in fora_ara else vell.get('fora') if vell.get('data') == data else None
    if fora_ara:
        actual['fora'] = fora_ara
    registre = web.llegeix(os.path.join(DADES, 'revisio_s2.json'), {})
    # L'hora de cada reintent queda al registre tècnic. A la fitxa només hi arriba el diagnòstic.
    actual['revisio'] = {d: x['motiu'] for d, x in registre.items() if d > data}
    mapa = vell.get('mapa')
    if refes_mapes or not mapa or mapa['data'] != data or mapa['mm'] != web.VERSIO_MASCARA or mapa['m'] != web.VERSIO_MAPA:
        mapa = tots_els_mapes(data, visibles, c)
    franges_ha.posa(actual['zones'], os.path.basename(REGIO))      # hectàrees per franja, per a «On comença la neu»
    web.desa(F_ACTUAL, dict(actual, mapa=mapa))
    timelapse(anys, dt.date.fromisoformat(avui), sorted(fets), c)
    scripts_del_web('neu_blanca.py', 'timelapse_ara.py', 'neu_punt.py', 'vist.py', 'dades_web.py')
    a = web.llegeix(F_ACTUAL, {})
    posa_versio(a['mapa'])
    web.desa(F_ACTUAL, a)
    desa_avui(actual, [fets[d] for d in sorted(fets)])
    limit = primer_dia_classes(avui, max(fets))
    for f in os.listdir(D_DIES):
        if f[:10] < limit:
            os.remove(os.path.join(D_DIES, f))


def actualitza(dies, c, avui, refes=False, refes_mapes=False):
    """Calcula els dies que falten i, si hi ha res de nou, refà els fitxers que en depenen."""
    serie, perfils = web.llegeix(F_SERIE, {'dies': []}), web.llegeix(F_PERFILS, {'dies': {}})['dies']
    fets, fora = {d['data']: d for d in serie['dies']}, set(web.llegeix(F_DESCARTATS, []))
    nous, fins, fora_ara, passades = [], {}, {}, dict(serie.get('passades') or {})     # passades: les ennuvolades posteriors a la imatge (% visible)
    # Reintents independents de la finestra de descoberta, amb límit per als buits permanents.
    registre = os.path.join(DADES, 'revisio_s2.json')
    inici = (dt.date.fromisoformat(avui) - dt.timedelta(days=30)).isoformat()
    log = {d: x for d, x in web.llegeix(registre, {}).items() if d >= inici}
    if not refes:
        dies = sorted(set(dies) | {d for d, x in log.items() if x['motiu'] == 'pendent' and d <= avui})
    for data in dies:
        if not refes and (data in fora or fets.get(data, {}).get('m') == web.VERSIO_MASCARA):
            continue
        t = time.time()
        try:
            info = {'mascara': web.VERSIO_MASCARA, 'font': 'L1C + SCL L2A',
                    'orbites_admeses': motor.ORBITES, 'revisat': ara()}
            log[data] = info
            dia, perfil = calcula_dia(data, c, info)
        except motor.SenseImatge as e:          # encara no ha arribat sencera: es tornarà a mirar a la propera execució
            info.update(motiu='pendent', detall=str(e))
            print('%s: imatge incompleta (%s)' % (data, e), flush=True)
            continue
        if not dia:
            fora.add(data)
            fets.pop(data, None)            # recalculat (--refes): si abans comptava i ara no, no es pot quedar a la sèrie
            perfils.pop(data, None)
            passades[data] = perfil
            print('%s: descartada (%s, indicador %d %%)' % (data, info['motiu'], perfil), flush=True)
        else:
            fins[data], fora_ara[data] = {n: z.pop('perfil') for n, z in dia['zones'].items()}, dia.pop('fora')
            fets[data], perfils[data] = dia, perfil
            fora.discard(data)
            nous.append(data)
            z = dia['zones'][TOTA]
            print('%s: %.0f km² (%s %%), cota %s, visible %d %%, %.0f s' % (
                data, z['neu_est_ha'] / 100, z['pct_nevat'], z['cota'], dia['visible'], time.time() - t), flush=True)
        desa_series(fets, perfils, fora, c['noms'], passades)
    web.desa(registre, {d: log[d] for d in sorted(log) if d >= inici})
    anys = sorted({serie_s2.temporada(d) for d in nous} | {serie_s2.temporada(avui)})
    acaba(fets, perfils, fins, fora_ara, c, avui, anys, refes_mapes or max(fets) in nous)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('regio', choices=REGIONS)
    ap.add_argument('--temporada', type=int, nargs='+', help="any d'inici de cada temporada")
    ap.add_argument('--dies', nargs='+', help='dies AAAA-MM-DD')
    ap.add_argument('--cau', help='carpeta on es guarden les capes que no canvien')
    ap.add_argument('--mapes', action='store_true', help="refà els mapes de l'última imatge encara que no sigui nova")
    ap.add_argument('--fons', metavar='AAAA-MM-DD', nargs='+', help="refà el fons d'estiu del timelapse amb la imatge d'aquest dia; els altres dies omplen on no arriba")
    ap.add_argument('--refes', action='store_true')
    args = ap.parse_args()
    configura(args.regio)
    c = motor.capes_fixes(args.cau)
    avui = dt.datetime.now(dt.timezone.utc).date().isoformat()
    if args.fons:
        return fons(args.fons, c)
    if args.dies:
        dies = args.dies
    elif args.temporada:
        dies = [d for a in args.temporada for d in dates_disponibles('%d-11-01' % a, min('%d-06-01' % (a + 1), avui))]
    else:
        des = (dt.date.fromisoformat(avui) - dt.timedelta(web.DIES_REVISIO)).isoformat()
        dies = dates_disponibles(des, avui)
    actualitza(dies, c, avui, args.refes, args.mapes)


if __name__ == '__main__':
    main()
