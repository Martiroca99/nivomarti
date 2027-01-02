#!/usr/bin/env python3
"""
Quin dia es va veure per última vegada cada punt del mapa: dades/neu_punt/vist.png i vist.json (fitxa del punt, punt.js).

El mapa de neu és d'un sol dia. On aquell dia hi havia núvols, la fitxa del punt diu quan es va veure per última vegada i
si hi havia neu. No fa servir Earth Engine: llegeix la capa del mapa (dades/mapa_neu_capa.png) cada cop que hi ha imatge
nova i va recordant, píxel a píxel, l'última observació de la temporada.

Ús: python scripts/vist.py       (després d'actualitza_neu.py i de timelapse_ara.py; uns 2 s)

vist.png (graella del timelapse HD, 2000 x 1146 px, ~72 m, EPSG:3857, RGB):
  dia de temporada (dies des de l'1 d'octubre) = R + 256 · G     B = 0 sense neu, 1 neu, 2 clapes, 255 no vist mai
El primer cop s'omple amb les imatges clares desades de la temporada (dades/timelapse/imatges.json), que no distingeixen
les clapes. Si es recalcula la imatge del mateix dia (arriben més trossos), el valor es refà; un dia anterior al que ja hi
ha desat no l'esborra mai. A l'octubre comença de nou.
"""
import datetime as dt
import json
import os
import sys

import numpy as np
from PIL import Image

import neu_punt as np_
import omple

ARREL = os.environ.get('NEU_ARREL_REGIO') or np_.ARREL
DADES = os.path.join(ARREL, 'dades')
DIR = os.path.join(DADES, 'neu_punt')
F_PNG = os.path.join(DIR, 'vist.png')
F_JSON = os.path.join(DIR, 'vist.json')
VERSIO = 1
CLAPES_RGB = (147, 197, 253)
MAI = 255


def classes(ruta, mida):
    """0 sense neu, 1 neu, 2 clapes, 255 no vist, al centre de cada píxel de la graella."""
    a = np.asarray(omple.sense_omple(Image.open(ruta)).convert('RGBA'))
    W, H = mida
    h, w = a.shape[:2]
    a = a[((np.arange(H) + 0.5) * h / H).astype(int)][:, ((np.arange(W) + 0.5) * w / W).astype(int)].astype(np.int16)
    c = np.zeros((H, W), dtype=np.uint8)
    c[(a[..., 0] > 200) & (a[..., 1] > 170) & (a[..., 2] < 90) & (a[..., 3] > 0)] = MAI
    c[(a[..., :3] == omple.FORA).all(-1) & (a[..., 3] > 0)] = MAI      # on la imatge no arriba
    for k, rgb in ((1, np_.NEU_RGB), (2, CLAPES_RGB)):
        c[(a[..., 0] == rgb[0]) & (a[..., 1] == rgb[1]) & (a[..., 2] == rgb[2]) & (a[..., 3] > 127)] = k
    return c


def posa(dia, cls, c, d):
    """Hi afegeix l'observació del dia d allà on es va veure el terra i no n'hi ha cap de més recent."""
    m = (c != MAI) & ((cls == MAI) | (d >= dia))
    dia[m], cls[m] = d, c[m]


def main():
    act, idx, zones = (np_.llegeix(os.path.join(DADES, f)) for f in ('actual.json', 'timelapse/index.json', 'zones.geojson'))
    if not (act and idx and zones and act.get('mapa')):
        print('Falten dades: res a fer.')
        return 0
    if act.get('origen') == 'reserva':
        print('Càlcul de reserva: no es desa com a observació.')
        return 0
    limits, mida = idx['limits'], tuple(idx['mida_hd'])
    if any(abs(a - b) > 1e-6 for p, q in zip(limits, act['mapa']['limits']) for a, b in zip(p, q)):
        raise SystemExit("Els límits del mapa i els del timelapse no coincideixen: no es desa res.")
    data = act['mapa']['data']
    t = np_.temporada_de(data)
    d = np_.dia_temporada(data, t)
    W, H = mida
    ambit = np_.rasteritza_zones(zones, limits, mida)[0] > 0
    vell = np_.llegeix(F_JSON) or {}
    imatges = []
    if (vell.get('versio') == VERSIO and vell.get('temporada') == t and vell.get('limits') == limits
            and vell.get('data', '') <= data and os.path.exists(F_PNG) and Image.open(F_PNG).size == mida):
        a = np.asarray(Image.open(F_PNG).convert('RGB')).astype(np.int16)
        dia, cls = a[..., 0] + 256 * a[..., 1], a[..., 2].astype(np.uint8)
        imatges = [x for x in vell.get('imatges', []) if x != data]
        m = dia == d                    # la mateixa imatge, recalculada: es torna a llegir sencera
        cls[m & ambit] = np.where(classes(os.path.join(ARREL, act['mapa']['capes']['neu']), mida) == MAI, cls, MAI)[m & ambit]
    else:
        dia, cls = np.zeros((H, W), np.int16), np.full((H, W), MAI, np.uint8)
        for f in sorted((np_.llegeix(os.path.join(ARREL, 'dades', 'timelapse', 'imatges.json')) or {}).get('imatges', []), key=lambda f: f['d']):
            if np_.temporada_de(f['d']) == t and f['d'] < data and os.path.exists(os.path.join(ARREL, f['f'])):
                posa(dia, cls, classes(os.path.join(ARREL, f['f']), mida), np_.dia_temporada(f['d'], t))
                imatges.append(f['d'])
    # Hi ha regions sense imatges.json (només s'hi arxiven passades molt clares).
    # Recupera els dies admesos amb graella diària exacta. Mai els mosaics setmanals,
    # que no permeten atribuir al píxel la data del fotograma.
    if os.environ.get('NEU_ARREL_REGIO'):
        serie = np_.llegeix(os.path.join(DADES, 'serie.json')) or {}
        for pas in serie.get('dies', []):
            antic = pas['data']
            if antic >= data or antic in imatges or np_.temporada_de(antic) != t:
                continue
            ruta = os.path.join(DADES, 'timelapse', 'dies', antic + '.png')
            if os.path.isfile(ruta):
                with Image.open(ruta) as capa:
                    if capa.size != mida:
                        continue
                posa(dia, cls, classes(ruta, mida), np_.dia_temporada(antic, t))
                imatges.append(antic)
    ara = classes(os.path.join(ARREL, act['mapa']['capes']['neu']), mida)
    posa(dia, cls, ara, d)
    dia[~ambit | (cls == MAI)] = 0
    cls[~ambit] = MAI
    os.makedirs(DIR, exist_ok=True)
    Image.fromarray(np.stack([dia % 256, dia // 256, cls], axis=2).astype(np.uint8), 'RGB').save(F_PNG, format='PNG', optimize=True)
    area = np_.area_fila_km2(limits, mida)
    tot = float(ambit.sum(axis=1) @ area)
    info = {'versio': VERSIO, 'data': data, 'temporada': t, 'limits': limits, 'imatges': sorted(imatges + [data]),
            'pct_no_vist': round(float((ambit & (ara == MAI)).sum(axis=1) @ area) / tot * 100, 1),
            'pct_mai_vist': round(float((ambit & (cls == MAI)).sum(axis=1) @ area) / tot * 100, 1),
            'codi': 'dia de temporada (des de l\'1 d\'octubre) = R + 256 * G; B = 0 sense neu, 1 neu, 2 clapes, 255 no vist'}
    with open(F_JSON, 'w', encoding='utf-8') as fh:
        json.dump(info, fh, ensure_ascii=False, indent=1)
    print('Vist per última vegada: imatge del %s, no vist aquell dia %.1f %%, no vist en tota la temporada %.1f %%.' % (data, info['pct_no_vist'], info['pct_mai_vist']))
    return 0


if __name__ == '__main__':
    sys.exit(main())
