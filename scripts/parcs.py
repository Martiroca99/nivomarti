#!/usr/bin/env python3
"""
La neu als parcs naturals: dades/parcs.json (A la muntanya > «Estacions, cims i rutes», parcs.js; i el CSV de dades_csv.py).

No fa servir Earth Engine. Surt de la mateixa imatge i la mateixa classificació que la portada:
  · AVUI: la capa de neu de 20 m del mapa (dades/actual.json, mapa.capes.neu_parts). Sumada per zones dona els mateixos km²
    que la portada (diferència < 1 %; es comprova a cada execució, vegeu «control»).
  · ALTRES TEMPORADES: el mapa setmanal del timelapse (~72 m) més proper al mateix dia, a ±4 dies, de cada temporada.
  · LÍMITS: dades/parcs.geojson (ICGC, scripts/parcs_limits.py).

Ús: python scripts/parcs.py       (després d'actualitza_neu.py; tarda uns 15-20 s)

MÈTODE
  1. Un píxel és d'un parc si el seu centre és dins del límit i dins de les set zones on es calcula la neu, a 1.000 m o més.
     «pct_ambit» diu quina part del parc és: del Cadí-Moixeró, per exemple, en queda fora el vessant sud més baix.
  2. km² = píxels amb neu x la mida real del píxel (Web Mercator corregit per la latitud). Les clapes no hi compten, com a la portada.
     Si hi ha núvols, cada franja de 100 m fa servir el % nevat de la part vista de la franja; si no es veu més de la
     meitat del parc no es dona cap xifra (el mateix límit que les zones, MAX_TAPAT = 50).
     Si les zones de l'est porten una imatge més nova (actual['est'], scripts/est.py), els parcs que hi són sencers tenen també la
     xifra d'aquell dia a «est», amb el mateix càlcul («tapat_est» si els núvols no els deixaven veure); la resta de camps són sempre de la imatge de tota l'àrea.
  3. Comparació: quantes temporades anteriors tenien més, menys o semblant neu al parc a la mateixa data. Els
     mapes setmanals recullen l'última observació clara de 14 dies, i la xifra d'ara és d'un sol dia: la comparació és
     orientativa. Una temporada compta com a «semblant» si la diferència és de 2 km² o menys, o del 10 % o menys de la
     mitjana del parc (convenció pròpia, més gran que l'error de la graella de 72 m, d'un 3 %).
"""
import datetime as dt
import json
import os
import sys

import numpy as np
from PIL import Image

import neu_punt as np_
import persistencia

ARREL = np_.ARREL
F_LIMITS = os.path.join(ARREL, 'dades', 'parcs.geojson')
F_SORTIDA = os.path.join(ARREL, 'dades', 'parcs.json')
VERSIO = 1
MAX_TAPAT = 50
DIES = 4
ALT_MIN = 1000
BANDES = [(1000, 1500), (1500, 2000), (2000, 2500), (2500, 9999)]
SEMBLANT, SEMBLANT_KM2 = 0.10, 2.0
CONTROL_MAX = 0.02          # diferència màxima amb els km² de la portada (fracció); si es passa, no es desa res


def dins(geom, limits, mida):
    """Píxels amb el centre dins del polígon (regla parell-senar per files: sense la vora de més de PIL)."""
    W, H = mida
    (s, w), (n, e) = limits
    yn, ys = np_.merc_y(n), np_.merc_y(s)
    segs = []
    for pol in ([geom['coordinates']] if geom['type'] == 'Polygon' else geom['coordinates']):
        for anell in pol:
            a = np.asarray(anell, dtype=float)
            x = (a[:, 0] - w) / (e - w) * W - 0.5
            y = (yn - np.log(np.tan(np.pi / 4 + np.radians(a[:, 1]) / 2))) / (yn - ys) * H - 0.5
            segs.append(np.stack([x[:-1], y[:-1], x[1:], y[1:]], axis=1))
    sg = np.concatenate(segs)
    talls = np.zeros((H, W + 1), dtype=np.int32)
    for x0, y0, x1, y1 in sg:
        if y0 == y1:
            continue
        a, b = (y0, y1) if y0 < y1 else (y1, y0)
        fs = np.arange(max(0, int(np.ceil(a))), min(H, int(np.ceil(b))))
        if fs.size:
            xs = x0 + (fs - y0) * (x1 - x0) / (y1 - y0)
            talls[fs, np.clip(np.ceil(xs), 0, W).astype(int)] += 1
    return (np.cumsum(talls, axis=1)[:, :W] % 2).astype(bool)


def classes_capa(ruta):
    """Capa del mapa: 1 neu, -1 no vist, 0 la resta (clapes incloses). Mateixos colors que el mapa."""
    a = np.asarray(Image.open(ruta).convert('RGBA')).astype(np.int16)
    c = np.zeros(a.shape[:2], dtype=np.int8)
    c[(a[..., 0] > 150) & (a[..., 1] > 120) & (a[..., 2] < 140) & (a[..., 3] > 40)] = np_.NV
    c[(a[..., 0] == np_.NEU_RGB[0]) & (a[..., 1] == np_.NEU_RGB[1]) & (a[..., 2] == np_.NEU_RGB[2]) & (a[..., 3] > 127)] = np_.NEU
    return c


def per_franja(cl, area, fr, m, n):
    """km² per franja de 100 m: (nevat, vist, total)."""
    k = fr[m]
    a = area[m]
    c = cl[m]
    return tuple(np.bincount(k, a * p, n) for p in (c == np_.NEU, c != np_.NV, np.ones(c.shape)))


def estima(neu, vist, tot):
    """Cada franja, el % nevat de la part vista; una franja sense res de vist, el % del conjunt vist."""
    if vist.sum() < tot.sum() * (100 - MAX_TAPAT) / 100:
        return None
    gen = neu.sum() / vist.sum()
    return np.where(vist > 0, neu / np.where(vist > 0, vist, 1), gen) * tot


def main():
    act, idx = np_.llegeix(os.path.join(ARREL, 'dades', 'actual.json')), np_.llegeix(np_.F_INDEX)
    zones, lim = np_.llegeix(np_.F_ZONES), np_.llegeix(F_LIMITS)
    if not (act and idx and zones and lim):
        print('Falten dades: res a fer.')
        return 0
    parcs = lim['features']
    parts = act['mapa']['capes']['neu_parts']
    n_f = 23
    suma = [np.zeros((3, n_f)) for _ in parcs]
    neu_zones = 0.0
    est = act.get('est') or {}
    noms = [f['properties']['nom'] for f in zones['features']]
    n_est = [noms.index(n) + 1 for n in est.get('zones', {})]
    suma_est, sencer = [np.zeros((3, n_f)) for _ in parcs], [bool(est) for _ in parcs]
    for k, p in enumerate(parts):
        ruta = os.path.join(ARREL, p['fitxer'])
        W, H = Image.open(ruta).size
        cl = classes_capa(ruta)
        z, _ = np_.rasteritza_zones(zones, p['limits'], (W, H))
        alt, _ = persistencia.relleu(p['limits'], (W, H))
        area = np_.area_fila_km2(p['limits'], (W, H))[:, None] * np.ones((1, W))
        ok = (z > 0) & (alt >= ALT_MIN)
        fr = np.where(ok, np.clip((np.nan_to_num(alt) - ALT_MIN) // 100, 0, n_f - 1), 0).astype(int)
        neu_zones += float(area[(z > 0) & (cl == np_.NEU)].sum())
        for i, f in enumerate(parcs):
            m = dins(f['geometry'], p['limits'], (W, H)) & ok
            if m.any():
                suma[i] += np.stack(per_franja(cl, area, fr, m, n_f))
                sencer[i] = sencer[i] and bool(np.isin(z[m], n_est).all())
                if sencer[i]:
                    suma_est[i] += np.stack(per_franja(classes_capa(os.path.join(ARREL, est['mapa']['capes']['neu_parts'][k]['fitxer'])), area, fr, m, n_f))
    oficial = act['zones'][np_.TOT]['neu_obs_ha'] / 100
    dif = abs(neu_zones - oficial)
    if dif > max(3.0, oficial * CONTROL_MAX):
        raise SystemExit('La capa de neu suma %.1f km² a les zones i la portada en diu %.1f: no es desa res.' % (neu_zones, oficial))

    # Altres temporades i sèrie setmanal, amb els mapes del timelapse
    limits, mida = idx['limits'], tuple(idx['mida_hd'])
    z, _ = np_.rasteritza_zones(zones, limits, mida)
    alt, _ = persistencia.relleu(limits, mida)
    ok = (z > 0) & (alt >= ALT_MIN)
    area = np_.area_fila_km2(limits, mida)[:, None] * np.ones((1, mida[0]))
    fr = np.where(ok, np.clip((np.nan_to_num(alt) - ALT_MIN) // 100, 0, n_f - 1), 0).astype(int)
    msk = [np.nonzero(dins(f['geometry'], limits, mida) & ok) for f in parcs]
    prev = np_.llegeix(F_SORTIDA) or {}
    vella = {r[0]: r for r in prev.get('setmanes', [])} if prev.get('versio') == VERSIO else {}
    data = act['data']
    t_ara = np_.temporada_de(data)
    setmanes = []
    for t in sorted(int(x) for x in idx['temporades']):
        for f in idx['temporades'][str(t)]:
            if f.get('ara') or f.get('amaga'):      # «amaga»: posterior a l'última imatge clara (timelapse_ara.py)
                continue
            clau = [f['d'], f.get('neu_ha')]
            if t < t_ara and f['d'] in vella and vella[f['d']][1] == clau[1]:
                setmanes.append(vella[f['d']])
                continue
            cl = np_.classes_png(np_.ruta_fotograma(f), mida)
            fila = []
            for m in msk:
                e = estima(*per_franja(cl, area, fr, m, n_f))
                fila.append(None if e is None else round(float(e.sum()), 1))
            setmanes.append(clau + [fila])

    def tria(data):
        """{temporada: (dies de diferència, mapa setmanal)} de les altres temporades, a la mateixa data."""
        dd = np_.dia_temporada(data, t_ara)
        triats = {}
        for r in setmanes:
            t = np_.temporada_de(r[0])
            k = abs(np_.dia_temporada(r[0], t) - dd)
            if t < t_ara and k <= DIES and (t not in triats or k < triats[t][0]):
                triats[t] = (k, r)
        return triats

    def resum(i, f, suma_parc, triats):
        neu, vist, tot = suma_parc
        e = estima(neu, vist, tot)
        r = {'id': f['properties']['id'], 'nom': f['properties']['nom'], 'km2': f['properties']['km2'],
             'km2_ambit': round(float(tot.sum()), 1), 'pct_ambit': min(100, round(float(tot.sum()) / f['properties']['km2'] * 100)),
             'pct_no_vist': round(float((tot - vist).sum() / tot.sum() * 100), 1)}
        if e is not None:
            km2 = float(e.sum())
            r.update({'neu_km2': round(km2, 1), 'pct_nevat': round(km2 / float(tot.sum()) * 100, 1)})
            r['bandes'] = []
            for a, b in BANDES:
                s = slice((a - ALT_MIN) // 100, min(n_f, (b - ALT_MIN) // 100))
                te = float(tot[s].sum())
                r['bandes'].append({'de': a, 'a': b if b < 9999 else None, 'km2': round(te, 1), 'pct_nevat': round(float(e[s].sum()) / te * 100, 1) if te >= 0.5 else None})
            hist = {str(t): v[1][2][i] for t, v in sorted(triats.items()) if v[1][2][i] is not None}
            if len(hist) >= np_.TEMP_MIN and act.get('origen') != 'reserva':     # un càlcul de reserva no es compara
                r['altres'] = hist
                r['mitjana_altres'] = round(sum(hist.values()) / len(hist), 1)
                tol = max(SEMBLANT_KM2, SEMBLANT * r['mitjana_altres'])
                r['mes'] = sum(v > km2 + tol for v in hist.values())
                r['menys'] = sum(v < km2 - tol for v in hist.values())
                r['semblants'] = len(hist) - r['mes'] - r['menys']
        return r

    triats, out = tria(data), []
    for i, f in enumerate(parcs):
        r = resum(i, f, suma[i], triats)
        if sencer[i]:
            nou = resum(i, f, suma_est[i], tria(est['data']))
            if nou.get('neu_km2') is not None:       # si els núvols el tapen, val més la xifra d'abans, amb la seva data
                r['est'] = {'data': est['data'], **{k: nou.get(k) for k in {**r, **nou} if nou.get(k) != r.get(k)}}
            else:
                r['tapat_est'] = est['data']
        out.append(r)
    res = {'versio': VERSIO, 'data': data, 'm': act.get('m'), 'parcs': out,
           'dates_altres': {str(t): v[1][0] for t, v in sorted(triats.items())},
           'control': {'capa_km2': round(neu_zones, 1), 'portada_km2': round(oficial, 1)},
           'fonts': {'neu': 'Sentinel-2 (Copernicus), la mateixa imatge que la portada', 'limits': lim['font']},
           'columnes_setmanes': ['data', 'neu_ha (index del timelapse)', [f['properties']['id'] for f in parcs]], 'setmanes': setmanes}
    with open(F_SORTIDA, 'w', encoding='utf-8') as fh:
        json.dump(res, fh, ensure_ascii=False, separators=(',', ':'))
    print('Parcs %s: %s' % (data, ' · '.join('%s %s km² (%s %%)' % (r['id'], r.get('neu_km2'), r.get('pct_nevat')) for r in out)))
    print('Control: capa %.1f km², portada %.1f km².' % (neu_zones, oficial))
    return 0


if __name__ == '__main__':
    sys.exit(main())
