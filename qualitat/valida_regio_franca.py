#!/usr/bin/env python3
"""Comprova el mapa de neu de les regions amb vessant francès (Catalunya Nord i Arieja, de Luchon a Navarra) amb el gruix de neu que mesura Météo-France.

  python qualitat/valida_regio_franca.py REGIÓ CARPETA_CLASSES CARPETA_CAU    # torna a comparar-ho tot (baixa uns 160 MB a la cau)
  python qualitat/valida_regio_franca.py REGIÓ                                # refà les mètriques a partir de les parelles desades

CARPETA_CLASSES: un PNG de classes per dia (AAAA-MM-DD.png), els que fa neu_regio.desa_classes: el mapa publicat, amb píxels d'uns
70 m que porten el valor d'un píxel de 20 m. La de l'historial és als fitxers del projecte, no al repositori.

Font: Météo-France, dades climatològiques de base horàries (Llicència Oberta 2.0), els departaments de DEPARTAMENTS, camp NEIGETOT (cm): estacions
automàtiques i punts que es llegeixen a mà, molts en estacions d'esquí. El càlcul de la neu no les fa servir. El valor del dia és la
mediana de les 6 a les 14 h UTC. Fora queden les lectures dubtoses (codi 2) i els punts «-S-», que repeteixen el gruix del punt de baix.
Neu a terra a partir de 2 cm, com a validacio/valida_neu.py i a valida_andorra.py. Compta cada dia que el mapa veu el punt.

A Navarra no hi ha cap punt: aquí no es comprova.

Escriu <regió>/dades/validacio_parelles.csv i validacio.json.
"""
import csv
import glob
import json
import os
import sys
import urllib.request

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path[:0] = [os.path.join(ARREL, 'scripts'), os.path.join(ARREL, 'qualitat')]
from valida_andorra import GRUIX_MIN, LLINDAR_CM, metriques, temporada  # noqa: E402

DEPARTAMENTS = {'catalunya-nord-arieja': ('09', '66'), 'luchon-navarra': ('31', '64', '65')}
FONT = 'https://meteofrance.s3.sbg.io.cloud.ovh.net/data/synchro_ftp/BASE/HOR/'
PERIODES = ('2010-2019', 'previous-2020-2024', 'latest-2025-2026')      # els noms canvien cada any
COLS = ['NUM_POSTE', 'NOM_USUEL', 'LAT', 'LON', 'ALTI', 'AAAAMMJJHH', 'NEIGETOT', 'QNEIGETOT']
HORES_UTC = (6, 14)
MIN_COMPARACIONS = 5            # per estació, a la llista d'estacions
CAMPS = ('codi', 'nom', 'zona', 'alt', 'data', 'gruix_cm', 'neu')


def llegeix(regio, cau):
    """Gruix diari de cada punt, i on és cada punt."""
    import pandas as pd
    os.makedirs(cau, exist_ok=True)
    parts = []
    for f in ['H_%s_%s.csv.gz' % (d, k) for d in DEPARTAMENTS[regio] for k in PERIODES]:
        desti = os.path.join(cau, f)
        if not os.path.exists(desti):
            urllib.request.urlretrieve(FONT + f, desti)
        for d in pd.read_csv(desti, sep=';', usecols=lambda c: c.strip() in COLS, dtype={'NUM_POSTE': str, 'AAAAMMJJHH': str}, chunksize=400_000):
            d.columns = [c.strip() for c in d.columns]
            parts.append(d[d.NEIGETOT.between(0, 600) & (d.ALTI >= 1000) & (d.AAAAMMJJHH >= '2017')])
    d = pd.concat(parts)
    h = d.AAAAMMJJHH.str[8:10].astype(int)
    d = d[(d.QNEIGETOT != 2) & h.between(*HORES_UTC) & ~d.NOM_USUEL.str.contains('-S-', regex=False)]
    d['dia'] = d.AAAAMMJJHH.str[:4] + '-' + d.AAAAMMJJHH.str[4:6] + '-' + d.AAAAMMJJHH.str[6:8]
    return d.groupby(['NUM_POSTE', 'dia']).NEIGETOT.median(), d.groupby('NUM_POSTE')[['NOM_USUEL', 'LAT', 'LON', 'ALTI']].last()


def parelles(regio, classes, cau):
    import numpy as np
    from PIL import Image
    from rasterio.warp import transform
    from shapely.geometry import Point, shape

    import neu_regio as n
    n.configura(regio)
    m = n.marc_timelapse()
    gruix, punts = llegeix(regio, cau)
    with open(n.F_ZONES, encoding='utf-8') as f:
        zones = [(z['properties']['nom'], shape(z['geometry'])) for z in json.load(f)['features']]
    files, inv = [], ~m.T
    lloc = {}
    for codi, p in punts.iterrows():
        zona = next((nom for nom, g in zones if g.contains(Point(p.LON, p.LAT))), None)
        if zona:
            xs, ys = transform('EPSG:4326', 'EPSG:3857', [p.LON], [p.LAT])
            x, y = inv * (xs[0], ys[0])
            lloc[codi] = (p.NOM_USUEL.strip().title(), zona, int(p.ALTI), int(y), int(x))
    for f in sorted(glob.glob(os.path.join(classes, '*.png'))):
        dia, im = os.path.basename(f)[:-4], Image.open(f)
        im = np.array(im if im.mode == 'P' else Image.new('P', im.size))      # sense neu ni núvols es desa en RGBA buit
        if im.shape != tuple(m.forma):
            raise SystemExit('%s: fa %s i el marc %s' % (f, im.shape, m.forma))
        for codi, (nom, zona, alt, y, x) in lloc.items():
            if (codi, dia) in gruix.index and im[y, x] in (0, n.mapes.NEU):
                files.append((codi, nom, zona, alt, dia, round(float(gruix[codi, dia]), 1), int(im[y, x] == n.mapes.NEU)))
    return sorted(files)


def resum(files):
    p = [(f[0], f[4], f[5], f[6], 1) for f in files]
    gruixuda, sense = [f for f in p if f[2] >= GRUIX_MIN], [f for f in p if f[2] == 0]
    punts = sorted({f[:4] for f in files}, key=lambda f: -f[3])
    return {'font': 'Météo-France (Licence Ouverte 2.0)', 'periode': [min(f[1] for f in p), max(f[1] for f in p)],
            'parametres': {'llindar_cm': LLINDAR_CM, 'hores_utc': HORES_UTC, 'gruix_min_cm': GRUIX_MIN},
            'tots': dict(metriques(p), hiverns=len({(f[0], temporada(f[1])) for f in p}), estacions=len(punts)),
            'sensibilitat': {str(cm): metriques(p, cm) for cm in (1, 2, 5, 10)},
            'neu_10cm': {'n': len(gruixuda), 'vista': sum(f[3] for f in gruixuda)}, 'sense_neu': {'n': len(sense), 'vista': sum(f[3] for f in sense)},
            'zones': {z: metriques([(f[0], f[4], f[5], f[6], 1) for f in files if f[2] == z]) for z in sorted({f[2] for f in files})},
            'estacions': [dict(codi=c, nom=nom, zona=z, alt=a, **metriques([f for f in p if f[0] == c])) for c, nom, z, a in punts
                          if sum(f[0] == c for f in p) >= MIN_COMPARACIONS]}


def main():
    regio = sys.argv[1]
    dades = os.path.join(ARREL, regio, 'dades')
    f_parelles, f_metriques = os.path.join(dades, 'validacio_parelles.csv'), os.path.join(dades, 'validacio.json')
    if len(sys.argv) == 4:
        with open(f_parelles, 'w', newline='', encoding='utf-8') as s:
            w = csv.writer(s, lineterminator='\n')
            w.writerow(CAMPS)
            w.writerows(parelles(*sys.argv[1:]))
    with open(f_parelles, encoding='utf-8') as s:
        files = [(f['codi'], f['nom'], f['zona'], int(f['alt']), f['data'], float(f['gruix_cm']), int(f['neu'])) for f in csv.DictReader(s)]
    r = resum(files)
    with open(f_metriques, 'w', encoding='utf-8') as s:
        json.dump(r, s, ensure_ascii=False, separators=(',', ':'))
    print(json.dumps({k: r[k] for k in ('tots', 'sensibilitat', 'neu_10cm', 'sense_neu', 'zones')}, indent=1, ensure_ascii=False))


if __name__ == '__main__':
    main()
