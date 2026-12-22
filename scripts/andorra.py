#!/usr/bin/env python3
"""La neu d'Andorra (laneuenxifres.cat/andorra), calculada amb Sentinel-2 i sense Google Earth Engine.

Fa servir el motor de qualitat/recalcul/motor.py, amb la mateixa regla de neu que la resta del web (els llindars es llegeixen
de scripts/actualitza_neu.py): si allà canvien, aquí també. Només canvien les zones (les set parròquies), la tessel·la (31TCH,
que cobreix tot Andorra) i les cotes, que comencen a 800 m perquè el punt més baix del país és a uns 840 m.

  python scripts/andorra.py                    # els dies nous i els dels últims DIES_REVISIO dies
  python scripts/andorra.py --temporada 2023   # de l'1-XI-2023 a l'1-VI-2024
  python scripts/andorra.py --pagina           # només torna a escriure els blocs d'index.html

Escriu a andorra/dades/:
  serie.json       un registre per dia amb imatge, amb els camps que llegeix serie-s2.js
  actual.json      l'última imatge: detall per altitud i orientació de cada parròquia
  neu/<dia>.png    la neu de cada dia, per al mapa i per comparar hiverns
  foto.webp        color real de l'última imatge, a 10 m
i, dins d'andorra/index.html, la frase del dia i la carena (blocs marcats), perquè es llegeixin sense JavaScript.
"""
import argparse
import datetime as dt
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse

import numpy as np
import rasterio
import rasterio.warp
from PIL import Image
from rasterio.enums import Resampling

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path[:0] = [os.path.join(ARREL, 'qualitat', 'recalcul'), os.path.join(ARREL, 'scripts')]
import mapes  # noqa: E402
import motor  # noqa: E402
from motor import web  # noqa: E402

DADES = os.path.join(ARREL, 'andorra', 'dades')
F_ZONES = os.path.join(DADES, 'parroquies.geojson')
F_SERIE = os.path.join(DADES, 'serie.json')
F_ACTUAL = os.path.join(DADES, 'actual.json')
TOTA = "Tota l'àrea"                    # mateix nom que a dades/serie.json: serie-s2.js el llegeix igual
F_PAGINA = os.path.join(ARREL, 'andorra', 'index.html')
AMPLE_NEU, AMPLE_FOTO = 1500, 3800     # px d'ample dels mapes: uns 22 i 13 m per píxel
MARGE_NEU, MARGE_FOTO = (.012, .009), (.1, .05)     # graus de més al voltant d'Andorra (est i oest, nord i sud); la foto omple una pantalla ampla
DIES_FORA = 400                         # dies ennuvolats que es recorden per no tornar-los a mirar
MIN_SENSE_NUVOL = 0.25                  # per sota, no val la pena baixar la imatge (cal veure'n MIN_VISIBLE)

motor.TESSELES = ('CH',)
motor.F_ZONES = F_ZONES
motor.SATELLIT_SENSE_L1C = True
web.COTA_MIN, web.COTA_MAX = 800, 3000
web.N_FRANGES = round((web.COTA_MAX - web.COTA_MIN) / web.PAS)


def dates_disponibles(des, fins):
    """Dies amb imatge L2A a l'arxiu públic entre dues dates (incloses)."""
    dies, (a, m) = set(), (int(des[:4]), int(des[5:7]))
    while '%d-%02d' % (a, m) <= fins[:7]:
        p = 'sentinel-s2-l2a-cogs/31/T/CH/%d/%d/' % (a, m)
        xml = motor.baixa(motor.AWS + '?list-type=2&delimiter=/&prefix=' + urllib.parse.quote(p)).decode()
        dies |= {'%s-%s-%s' % (d[:4], d[4:6], d[6:]) for d in re.findall(r'/S2[A-Z]_31TCH_(\d{8})_\d+_L2A/', xml)}
        a, m = (a + 1, 1) if m == 12 else (a, m + 1)
    return sorted(d for d in dies if des <= d <= fins and web.dins_temporada(d))


def fraccio_sense_nuvol(data, c):
    """Fracció d'Andorra amb imatge i sense núvol segons SCL: decideix si cal baixar les bandes."""
    dins, vist = c['zona'] > 0, np.zeros(c['forma'], bool)
    for _, u in motor.escenes_l2a(data, 'CH'):
        try:
            scl, (r0, r1, q0, q1) = motor.llegeix_banda(u + 'SCL.tif', c['T'], c['forma'])
        except urllib.error.HTTPError as e:     # a l'arxiu públic, algun dia li falta el mapa de núvols: sense, no es pot jutjar
            if e.code != 404:
                raise
            raise motor.SenseImatge("sense el mapa de núvols de l'arxiu") from e
        if scl is not None:
            vist[r0:r1, q0:q1] |= (scl > 0) & ~np.isin(scl, motor.SCL_NUVOL)
    return float(vist[dins].mean())


def marc(ample, marge=MARGE_NEU):
    """Rectangle dels mapes (Web Mercator, com el mapa interactiu) i els seus límits per a Leaflet."""
    with open(F_ZONES, encoding='utf-8') as f:
        w, s, e, n = mapes._limits([a for x in json.load(f)['features'] for a in mapes._anells(x['geometry'])])
    w, s, e, n = w - marge[0], s - marge[1], e + marge[0], n + marge[1]
    return mapes.Marc(w, s, e, n, ample, mercator=True), [[round(s, 5), round(w, 5)], [round(n, 5), round(e, 5)]]


def desa_neu(data, vist, neu, c):
    """La neu d'un dia, només dins d'Andorra: 1 neu, 3 núvol o sense imatge (els colors els posa la pàgina)."""
    cl = np.where(c['zona'] > 0, np.where(vist, np.where(neu, mapes.NEU, 0), mapes.DUBTE), 0).astype('uint8')
    os.makedirs(os.path.join(DADES, 'neu'), exist_ok=True)
    mapes.desa_capa(marc(AMPLE_NEU)[0].mostra(cl, c, Resampling.nearest), os.path.join(DADES, 'neu', data + '.png'))


def desa_foto(data, c):
    """Color real a 10 m de l'última imatge, amb els voltants d'Andorra."""
    m, lim = marc(AMPLE_FOTO, MARGE_FOTO)
    x0, y0, x1, y1 = rasterio.warp.transform_bounds('EPSG:4326', motor.CRS, lim[0][1], lim[0][0], lim[1][1], lim[1][0])
    T10, forma = rasterio.transform.from_origin(x0 // 10 * 10, y1 // 10 * 10, 10, 10), (int((y1 - y0) / 10) + 2, int((x1 - x0) / 10) + 2)
    out = None
    for _, urls, menys in motor.escenes_l1c(data, 'CH'):
        im = np.zeros((3,) + forma, 'uint16')
        for k, b in enumerate(('B04', 'B03', 'B02')):
            with rasterio.MemoryFile(motor.baixa(urls[b])) as f, f.open() as s:
                fin = rasterio.windows.from_bounds(*rasterio.transform.array_bounds(*forma, T10), s.transform)
                a = s.read(1, window=fin, boundless=True, fill_value=0)
            im[k] = np.where(a > 0, np.maximum(a.astype('int32') - menys, 1), 0)
        out = im if out is None else np.where((im > 0).all(0), im, out)
    # Corba suau: la neu al sol (reflectància prop d'1) no es crema i les obagues encara es veuen
    taula = np.clip(np.rint(255 * (1 - np.exp(-np.arange(65536) / 3000)) ** .72), 1, 255).astype('uint8')
    taula[0] = 0
    # La boirina de l'atmosfera tenyeix de blau les ombres: es resta el valor més fosc de cada banda (només per a la foto)
    for k in range(3):
        fosc = int(np.percentile(out[k][out[k] > 0], .3) * .6)
        out[k] = np.where(out[k] > 0, np.maximum(out[k].astype('int32') - fosc, 1), 0)
    rgb = m.mostra(taula[out], {'T': T10, 'forma': forma}, Resampling.cubic)
    foto = Image.fromarray(rgb.transpose(1, 2, 0))                 # WebP: pesa la meitat; la petita és JPG perquè també és la imatge per compartir
    foto.save(os.path.join(DADES, 'foto.webp'), quality=72, method=6)
    foto.resize((AMPLE_FOTO // 2, round(foto.height / 2)), Image.LANCZOS).save(os.path.join(DADES, 'foto_m.jpg'), quality=80, optimize=True, progressive=True)


def calcula_dia(data, c):
    """(registre, recompte) d'un dia, i el seu mapa. (None, None) si aquell dia no es veu prou terreny."""
    if fraccio_sense_nuvol(data, c) < MIN_SENSE_NUVOL:
        return None, None
    files, vist, neu = motor.calcula(motor.imatge(data, 'l1c', c), c)
    visible = float(vist[c['zona'] > 0].mean())
    if visible < web.MIN_VISIBLE:
        return None, None
    desa_neu(data, vist, neu & vist, c)
    return web.resultat_dia(files, c['noms'], data, visible), files


def aprima(dia):
    """A la sèrie només hi van els camps que fa servir la pàgina; la resta és a actual.json."""
    return dict(dia, zones={n: {k: z[k] for k in ('neu_est_ha', 'pct_nevat', 'pct_sense_dades', 'cota')} for n, z in dia['zones'].items()})


def desa_serie(fets, fora):
    web.desa(F_SERIE, {'dies': [fets[d] for d in sorted(fets)], 'descartats': sorted(fora)[-DIES_FORA:]})


def desa_actual(dia, files, c):
    """Última imatge amb el % nevat de cada franja (total, N, E, S, O) i les hectàrees de cada franja."""
    noms = [None] + c['noms']
    zones = {}
    for i, n in enumerate(noms):
        r = web.resum_zona(files, (lambda f: True) if i == 0 else (lambda f, i=i: f['zona'] == i), True)
        r['ha'] = [round(b['tot']) for b in web.perfil(files, (lambda f: True) if i == 0 else (lambda f, i=i: f['zona'] == i))]
        zones[n or TOTA] = r
    web.desa(F_ACTUAL, {'data': dia['data'], 'visible': dia['visible'], 'm': dia['m'], 'limits': marc(AMPLE_NEU)[1], 'limits_foto': marc(AMPLE_FOTO, MARGE_FOTO)[1],
                        'calculat': dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'),
                        'llindars': {'ndsi': web.PAR['ndsi'], 'ndsiBosc': web.PAR['ndsiBosc']},
                        'cota_min': web.COTA_MIN, 'pas': web.PAS, 'zones': zones})


def actualitza(dies, c, refes=False):
    """Calcula els dies que falten. Retorna True si l'última imatge és nova."""
    serie = web.llegeix(F_SERIE, {'dies': [], 'descartats': []})
    fets, fora = {d['data']: d for d in serie['dies']}, set(serie['descartats'])
    nou = False
    for data in dies:
        if not refes and (data in fora or fets.get(data, {}).get('m') == web.VERSIO_MASCARA):
            continue
        t = time.time()
        try:
            dia, files = calcula_dia(data, c)
        except motor.SenseImatge as e:          # encara no ha arribat sencera: es tornarà a mirar a la propera execució
            print('%s: imatge incompleta (%s)' % (data, e), flush=True)
            continue
        if not dia:
            fora.add(data)
            print('%s: massa núvols' % data, flush=True)
            desa_serie(fets, fora)
            continue
        fets[data] = aprima(dia)
        fora.discard(data)
        if data == max(fets):
            desa_foto(data, c)
            desa_actual(dia, files, c)
            nou = True
        desa_serie(fets, fora)
        z = dia['zones'][TOTA]
        print('%s: %.0f km² (%s %%), cota %s, visible %d %%, %.0f s' % (
            data, z['neu_est_ha'] / 100, z['pct_nevat'], z['cota'], dia['visible'], time.time() - t), flush=True)
    return nou


# ---------------------------------------------------------------- blocs d'andorra/index.html
MESOS = ('gener', 'febrer', 'març', 'abril', 'maig', 'juny', 'juliol', 'agost', 'setembre', 'octubre', 'novembre', 'desembre')


def data_llarga(d):
    a, m, j = d.split('-')
    m = MESOS[int(m) - 1]
    return '%d %s%s de %s' % (int(j), "d'" if m[0] in 'ao' else 'de ', m, a)


def carena(cota):
    """SVG de la carena real d'Andorra vista des del sud (Copernicus DEM, dades/relleu), amb neu per sobre de `cota`."""
    import skyline as sk
    z, ix = sk.carrega()
    c0, c1 = (int(round((v - ix['oest']) / ix['pas_lon'])) for v in (1.40, 1.795))
    plans, W, H, rng = [], 1600, 240, np.random.default_rng(3)
    for i, (n, s, dy) in enumerate(((42.665, 42.60, 0), (42.60, 42.54, 30), (42.54, 42.475, 62), (42.475, 42.43, 96))):
        col = np.nanmax(z[sk.fila(ix, n):sk.fila(ix, s), c0:c1], axis=0)
        alt = sk.suavitza(np.interp(np.linspace(0, len(col) - 1, W // 4 + 1), np.arange(len(col)), col), 1)

        def y(v):
            return 26 + (2950 - v) * 150 / 1450 + dy
        ys = np.minimum(y(alt), H)
        d = sk.rel(np.arange(len(ys)) * 4, ys)
        plans.append('<path class="c%d" d="M0 %d V%d l%s V%d Z"/>' % (i, H, d[0], d[1], H))
        if cota:
            vora = np.minimum(np.maximum(y(cota) + sk.suavitza(rng.normal(0, 5, len(ys)), 2), ys), ys + 20 + sk.suavitza(rng.normal(0, 9, len(ys)), 2))
            a, b = sk.rel(np.arange(len(ys)) * 4, ys), sk.rel((np.arange(len(ys)) * 4)[::-1], np.maximum(vora, ys)[::-1])
            plans.append('<path class="n" d="M0 %d l%s V%d l%s Z"/>' % (a[0], a[1], b[0], b[1]))
    return '<svg class="carena" viewBox="0 0 %d %d" preserveAspectRatio="none" aria-hidden="true">%s</svg>' % (W, H, ''.join(plans))


def desa_pagina():
    act = web.llegeix(F_ACTUAL, None)
    z = act['zones'][TOTA]
    km2, data = round(z['neu_est_ha'] / 100), data_llarga(act['data'])
    pct = ('%.0f' % z['pct_nevat']) if z['pct_nevat'] >= 1 else 'menys de l\'1'
    # Neu del dibuix de la capçalera: per sobre de l'altitud que deixa a dalt tant terreny com terreny nevat hi ha
    acum, total, cota = 0, sum(z['ha']), None
    for i in range(len(z['ha']) - 1, -1, -1):
        if acum + z['ha'][i] >= total * z['pct_nevat'] / 100:
            cota = act['cota_min'] + act['pas'] * (i + 1 - (total * z['pct_nevat'] / 100 - acum) / max(z['ha'][i], 1))
            break
        acum += z['ha'][i]
    with open(F_PAGINA, encoding='utf-8') as f:
        html = f.read()
    blocs = {
        'xifra': '<p class="gran"><strong>%d<small> km²</small></strong> <span>de neu, el <b>%s&nbsp;%%</b> d\'Andorra</span></p>\n'
                 '    <p class="quan">Última imatge clara del satèl·lit: <time datetime="%s">%s</time></p>' % (km2, pct, act['data'], data),
        'carena': carena(cota),
        'descripcio': '<meta name="description" content="Neu a Andorra: %d km² nevats (%s %% del país) a la imatge de satèl·lit del %s. '
                      'Mapa, cota de neu i evolució de cada parròquia, comparada amb altres hiverns.">' % (km2, pct, data),
    }
    for nom, nou in blocs.items():
        html, n = re.subn(r'(<!-- %s -->).*?(<!-- /%s -->)' % (nom, nom), lambda m: m[1] + nou + m[2], html, flags=re.S)
        if n != 1:
            sys.exit('andorra/index.html: falta el bloc «%s»' % nom)
    with open(F_PAGINA, 'w', encoding='utf-8') as f:
        f.write(html)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--temporada', type=int, nargs='+', help="any d'inici de cada temporada")
    ap.add_argument('--dies', nargs='+', help='dies AAAA-MM-DD')
    ap.add_argument('--cau', help='carpeta on es guarden les capes que no canvien')
    ap.add_argument('--pagina', action='store_true', help="només torna a escriure els blocs d'index.html")
    ap.add_argument('--refes', action='store_true')
    args = ap.parse_args()
    if args.pagina:
        return desa_pagina()
    c = motor.capes_fixes(args.cau)
    avui = dt.datetime.now(dt.timezone.utc).date().isoformat()
    if args.dies:
        dies = args.dies
    elif args.temporada:
        dies = [d for a in args.temporada for d in dates_disponibles('%d-11-01' % a, min('%d-06-01' % (a + 1), avui))]
    else:
        des = (dt.date.fromisoformat(avui) - dt.timedelta(web.DIES_REVISIO)).isoformat()
        dies = dates_disponibles(des, avui)
    if actualitza(dies, c, args.refes):
        desa_pagina()


if __name__ == '__main__':
    main()
