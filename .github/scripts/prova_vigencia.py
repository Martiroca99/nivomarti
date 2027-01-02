"""Proves sense xarxa de la tria de dates, del suport de l'estimació i del producte vist."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

import numpy as np
from PIL import Image

ARREL = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ARREL / 'scripts'))
import parcials_regio as p  # noqa: E402
from parcials_regio import nr, web, motor  # noqa: E402


class Vigencia(unittest.TestCase):
    def test_limit(self):
        for dins in (94.9, 94.96, 95, 95.1):
            for vist in (49.9, 49.96, 50, 50.1):
                for clar in (False, True):
                    dia = {'zones': {'A': dict(clar=clar, dins=dins, vist=vist)}}
                    dies = {'2026-12-30': dia}
                    self.assertEqual(bool(p.tria_zones(dies, '2026-12-25', ['A'])), clar and dins >= 95 and vist >= 50)
                    self.assertFalse(p.tria_zones(dies, '2026-12-30', ['A']))
        self.assertFalse(p.vigent({'base': [2], 'mirats': []}, [3], [], {'capes': {'omple': []}}))
        self.assertFalse(p.vigent({'base': [3], 'mirats': []}, [3], ['pendent'], {'capes': {'omple': []}}))

    def test_versio(self):
        a = dict(data='2026-12-15', actualitzat='2027-01-02T04:45Z', mapa=dict(v='A'), zones=dict(A=dict(neu_est_ha=3)))
        b = dict(a, actualitzat='2027-01-02T11:23Z', properes=['2027-01-03'], versio_nival=p.versio_nival(a))
        self.assertEqual(p.versio_nival(a), p.versio_nival(b))
        for camp in (dict(mapa=dict(v='B')), dict(zones=dict(A=dict(neu_est_ha=4))), dict(est=dict(data='2026-12-30'))):
            self.assertNotEqual(p.versio_nival(a), p.versio_nival(dict(a, **camp)))

    def test_descoberta(self):
        with patch.object(motor, 'TESSELES', ('A', 'B')), patch.object(nr, 'dates_tessela', side_effect=[['01', '02'], ['02', '03']]):
            self.assertEqual(nr.dates_disponibles('01', '03'), ['01', '02', '03'])

    def test_scl(self):
        c = dict(zona=np.ones((1, 4)), forma=(1, 4), T=None)
        with patch.object(motor, 'TESSELES', ('A', 'B')), patch.object(motor, 'escenes_l2a') as peces, patch.object(motor, 'llegeix_banda') as banda:
            bo = (np.array([[9, 9, 9, 4]]), (0, 1, 0, 4))
            banda.return_value = bo
            peces.side_effect = [[('A', '')], []]
            with self.assertRaises(motor.SenseImatge):
                nr.fraccio_sense_nuvol('2027-01-01', c)
            peces.side_effect = None
            peces.return_value = [('A', '')]
            banda.side_effect = [bo, (np.zeros((1, 4)), bo[1])]
            with self.assertRaises(motor.SenseImatge):
                nr.fraccio_sense_nuvol('2027-01-01', c)
            banda.side_effect = None
            self.assertEqual(nr.fraccio_sense_nuvol('2027-01-01', c), .25)

            banda.return_value = (np.full((1, 4), 9), bo[1])
            with patch.object(motor, 'escenes_l1c', return_value=[('B', {}, 0)]):
                with self.assertRaises(motor.SenseImatge):
                    nr.fraccio_sense_nuvol('2027-01-01', c)
            with patch.object(motor, 'escenes_l1c', return_value=[('A', {}, 0)]):
                self.assertEqual(nr.fraccio_sense_nuvol('2027-01-01', c), 0)

    def test_suport(self):
        files = [dict(franja=0, orient=1, tot=100, obs=100, neu=30), dict(franja=1, orient=1, tot=20, obs=0, neu=0)]
        z = web.resum_zona(files, lambda f: True, True)
        self.assertEqual((z['neu_obs_ha'], z['neu_est_ha'], z['sense_suport_ha']), (30, 30, 20))
        d = nr.detall_neu(dict(pct_sense_dades=100, neu_est_ha=0), [{'data': '2026-12-24', 'zones': {'A': z}}], 'A')
        self.assertIsNone(d['km2'])
        self.assertIsNone(d['neu_est_ha'])
        self.assertEqual(d['darrera_valida']['data'], '2026-12-24')
        self.assertIsNone(nr.detall_neu(dict(pct_sense_dades=95), [], 'A')['posicio'])

    def test_vist(self):
        with tempfile.TemporaryDirectory() as carpeta:
            r = Path(carpeta) / 'regio'
            d = r / 'dades'
            (d / 'timelapse').mkdir(parents=True)
            limites = [[42, 1], [43, 2]]
            m = dict(data='2027-01-01', limits=limites, capes=dict(neu='dades/neu.png'))
            (d / 'actual.json').write_text(json.dumps(dict(data=m['data'], mapa=m)))
            (d / 'timelapse/index.json').write_text(json.dumps(dict(limits=limites, mida_hd=[8, 8])))
            pol = dict(type='Polygon', coordinates=[[[1, 42], [1, 43], [2, 43], [2, 42], [1, 42]]])
            (d / 'zones.geojson').write_text(json.dumps(dict(features=[dict(properties=dict(nom='A'), geometry=pol)])))
            Image.new('RGBA', (8, 8), (250, 204, 21, 141)).save(d / 'neu.png')
            (d / 'timelapse/dies').mkdir()
            (d / 'serie.json').write_text(json.dumps({'dies': [{'data': '2026-12-24'}, {'data': '2027-01-01'}]}))
            Image.new('RGBA', (8, 8), (29, 78, 216, 255)).save(d / 'timelapse/dies/2026-12-24.png')
            Image.new('RGBA', (8, 8)).save(d / 'timelapse/dies/2026-12-27.png')  # no admès
            subprocess.run([sys.executable, str(ARREL / 'scripts/vist.py')], env=dict(os.environ, NEU_ARREL_REGIO=str(r)), check=True)
            info = json.loads((d / 'neu_punt/vist.json').read_text())
            self.assertEqual((info['data'], info['limits']), (m['data'], limites))
            self.assertEqual(info['imatges'], ['2026-12-24', '2027-01-01'])
            with Image.open(d / 'neu_punt/vist.png') as im:
                self.assertEqual(im.getpixel((4, 4)), (84, 0, 1))  # 24-XII, neu


if __name__ == '__main__':
    unittest.main()
