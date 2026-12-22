#!/usr/bin/env python3
"""Aigua a la neu: les temporades publicades surten de la calibració publicada i quadren amb elles mateixes.

  · cada temporada porta la versió i la calibració de calibracio.json (si no, el robot dels dilluns ho recalcularia tot);
  · a la franja de 1.000-1.200 m, el gruix és la referència del dia × h_baix (±2 %);
  · les zones i les franges sumen el mateix total;
  · cap referència no passa de 4 m (les lectures de la XEMA en mm llegides com a cm hi arribaven).
"""
import glob
import json
import os
import sys

ARREL = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ARREL, 'hidrologia'))
import swe_alta as sa  # noqa: E402

mal, dies = [], 0
calib = sa.llegeix(sa.F_CALIB, {})
h = calib['model']['h_baix']
if calib['versio'] != sa.VERSIO:
    mal.append('calibracio.json és de la versió %s i el codi, de la %s' % (calib['versio'], sa.VERSIO))
for f in sorted(glob.glob(os.path.join(sa.DIR, 'temporada_*.json'))):
    with open(f, encoding='utf-8') as fh:
        t = json.load(fh)
    nom = os.path.basename(f)
    if (t['versio'], t['model']) != (calib['versio'], calib['generat']):
        mal.append('%s: versió o calibració diferent' % nom)
        continue
    for d, v in t['dies'].items():
        if 'zones' not in v:
            continue
        dies += 1
        if v['ref_cm'] > sa.MAX_GRUIX:
            mal.append('%s %s: referència de %s cm' % (nom, d, v['ref_cm']))
        baixa = v['franges'].get('1000') or {}
        if baixa.get('gruix_cm') is not None and abs(baixa['gruix_cm'] - v['ref_cm'] * h) > 0.1 + 0.02 * v['ref_cm'] * h:
            mal.append('%s %s: %s cm a 1.000 m, i en tocarien %.1f' % (nom, d, baixa['gruix_cm'], v['ref_cm'] * h))
        tot = v['zones'][sa.ZONA_TOTA]['hm3']
        for que, x in (('zones', [z for k, z in v['zones'].items() if k != sa.ZONA_TOTA]), ('franges', v['franges'].values())):
            s = sum(z['hm3'] for z in x if z)
            if abs(s - tot) > 0.06 + 0.001 * tot:
                mal.append('%s %s: les %s sumen %.2f hm³ i el total és %.2f' % (nom, d, que, s, tot))
for m in mal[:20]:
    print('::error::' + m)
print('Aigua a la neu: %d dies revisats, %d problemes' % (dies, len(mal)))
sys.exit(1 if mal else 0)
