#!/usr/bin/env python3
"""Recàlcul setmanal d'una imatge sense Google Earth Engine (dades/recalcul.json) i càlcul de reserva.

  python qualitat/recalcul/recalcula.py                      # la imatge clara més recent que encara no s'ha recalculat
  python qualitat/recalcul/recalcula.py --dies 2026-12-15    # aquests dies
  python qualitat/recalcul/recalcula.py --reserva 2026-12-20 --surt /tmp/reserva   # només calcula; no toca cap dada del web

De cada dia es guarden tres columnes per zona: la xifra publicada (web), el mateix càlcul refet amb la mateixa imatge fora
d'Earth Engine (l1c) i el càlcul amb la imatge corregida de l'atmosfera (l2a). No canvia mai cap xifra publicada.
"""
import argparse
import datetime as dt
import json
import os
import sys

import motor
from motor import web

FITXER = os.path.join(motor.ARREL, 'dades', 'recalcul.json')
TOTA = "Tota l'àrea"
FONTS = ('l1c', 'l2a')
MIN_VISIBLE, MAX_SENSE = 90, 10     # només imatges clares: amb núvols es comparen sobretot dues màscares de núvols
# Diferència màxima esperada a tota l'àrea, en punts de % nevat. Surt dels dies de prova del 22-XII-2026 (vegeu LLEGEIX-ME.md).
# Si es passa, el workflow acaba amb error: vol dir que alguna cosa ha canviat en una de les dues bandes
TOLERANCIA = {'l1c': 2.5, 'l2a': 8.0}


def valors(zones, noms):
    """Xifres compactes, en l'ordre de `noms`: km² nevats, % nevat, % sense dades i cota."""
    z = [zones.get(n) for n in noms]
    return {'km2': [x and round(x['neu_est_ha'] / 100, 1) for x in z], 'pct': [x and x['pct_nevat'] for x in z],
            'sense': [x and x['pct_sense_dades'] for x in z], 'cota': [x and x['cota'] for x in z]}


def calcula_dia(data, font, c, mapes_a=None):
    """(registre com els de dades/serie.json, perfils com els de dades/perfils.json, km² nevats dins del bosc i fora).
    mapes_a: carpeta on es fan també els mapes, amb els mateixos píxels que la xifra; llavors el registre porta els perfils,
    com a dades/actual.json."""
    im = motor.imatge(data, font, c, extres=('B02',) if mapes_a else ())
    files, vist, neu = motor.calcula(im, c)
    if mapes_a:
        import mapes
        web.desa(os.path.join(mapes_a, 'mapa.json'), mapes.fes_mapes(data, im, vist, neu, c, mapes_a))
    dia = web.resultat_dia(files, c['noms'], data, float(vist[c['zona'] > 0].mean()), amb_perfil=bool(mapes_a))
    bosc = [round(web.resum(web.perfil(files, lambda f, b=b: f['bosc'] == b))['est'] / 100, 1) for b in (1, 0)]
    return dia, web.perfils_dia(files, c['noms']), bosc


def comparable(d):
    return d['visible'] >= MIN_VISIBLE and d['zones'][TOTA]['pct_sense_dades'] <= MAX_SENSE


def caducats(fets, serie, noms):
    """Dies ja comparats que cal refer perquè la xifra publicada ha canviat des de llavors (p. ex. un llindar nou)."""
    ara = {d['data']: d for d in serie}
    return [f['data'] for f in fets if f['data'] in ara
            and (f['m'] != ara[f['data']].get('m') or f['web'] != valors(ara[f['data']]['zones'], noms))]


def tria(serie, fets, noms, maxim):
    """La imatge clara més recent, si encara no hi és, i els dies caducats (els més nous primer), fins a `maxim`."""
    clars = [d['data'] for d in serie if comparable(d)]
    nova = [d for d in clars[-1:] if d not in {f['data'] for f in fets}]
    return (nova + sorted(caducats(fets, serie, noms), reverse=True))[:maxim]


def fora_de_marge(f):
    return [(k, round(f[k]['pct'][0] - f['web']['pct'][0], 1)) for k in FONTS
            if abs(f[k]['pct'][0] - f['web']['pct'][0]) > TOLERANCIA[k]]


def desa(fets, noms):
    fets = sorted(fets, key=lambda f: f['data'])
    web.desa(FITXER, {'generat': dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'),
                      'fonts': {'web': 'xifra publicada (Earth Engine, Sentinel-2 L1C, Cloud Score+)',
                                'l1c': 'Sentinel-2 L1C de l\'arxiu públic de Google Cloud, núvols SCL, sense Earth Engine',
                                'l2a': 'Sentinel-2 L2A (reflectància a la superfície) d\'AWS, núvols SCL'},
                      'zones': noms, 'dies': fets})


def reserva(dies, surt, c, serie):
    os.makedirs(surt, exist_ok=True)
    ara = {d['data']: d for d in serie}
    for data in dies:
        dia, perfils, _ = calcula_dia(data, 'l1c', c, mapes_a=os.path.join(surt, data))
        web.desa(os.path.join(surt, 'reserva_%s.json' % data), {'actual': dia, 'perfils': perfils})
        z, w = dia['zones'][TOTA], ara.get(data)
        print('- **%s**, reserva: %.0f km² (%s %% nevat), es veu el %d %% de l\'àrea.%s' % (
            data, z['neu_est_ha'] / 100, z['pct_nevat'], dia['visible'],
            ' Publicat: %.0f km² (%s %%).' % (w['zones'][TOTA]['neu_est_ha'] / 100, w['zones'][TOTA]['pct_nevat']) if w
            else ' No publicat.'))
        if dia['visible'] < 100 * web.MIN_VISIBLE:
            print('  Massa núvols: el web tampoc no la publicaria.')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--dies', nargs='+', default=[], help='dies AAAA-MM-DD que cal comparar')
    ap.add_argument('--reserva', nargs='+', help='calcula aquests dies sense Earth Engine i els desa a --surt')
    ap.add_argument('--surt', default='reserva')
    ap.add_argument('--maxim', type=int, default=3, help='dies com a màxim en una execució automàtica')
    ap.add_argument('--cau', help='carpeta on es guarden les capes que no canvien')
    args = ap.parse_args()

    serie = web.llegeix(web.F_SERIE, {})['dies']
    if args.reserva:
        reserva(args.reserva, args.surt, motor.capes_fixes(args.cau), serie)
        return 0
    ara = {d['data']: d for d in serie}
    c = motor.capes_fixes(args.cau)
    noms = [TOTA] + c['noms']
    fets = {f['data']: f for f in web.llegeix(FITXER, {}).get('dies', [])}
    dies = args.dies or tria(serie, list(fets.values()), noms, args.maxim)
    if not dies:
        print('La imatge clara més recent ja està comparada.')
    errors = 0
    for data in dies:
        if data not in ara:
            print('::warning::%s no és a la sèrie publicada: no es pot comparar.' % data)
            continue
        f = {'data': data, 'm': ara[data].get('m'), 'web': valors(ara[data]['zones'], noms)}
        try:
            for k in FONTS:
                dia, _, bosc = calcula_dia(data, k, c)
                f[k] = dict(valors(dia['zones'], noms), bosc_obert_km2=bosc)
        except motor.SenseImatge as e:
            print('::warning::Imatge no disponible als arxius públics: %s' % e)
            continue
        fets[data] = f
        desa(fets.values(), noms)           # després de cada dia: si el següent falla, aquest no es perd
        print('- **%s**: web %s km²; mateixa imatge sense Earth Engine %s km²; imatge corregida (L2A) %s km²' % (
            data, *(f[k]['km2'][0] for k in ('web',) + FONTS)))
        for k, x in fora_de_marge(f):
            errors += 1
            print('::error::%s: el recàlcul %s s\'aparta %+.1f punts de la xifra publicada (esperat: menys de %.1f).' % (
                data, k, x, TOLERANCIA[k]))
    return 1 if errors else 0


if __name__ == '__main__':
    sys.exit(main())
