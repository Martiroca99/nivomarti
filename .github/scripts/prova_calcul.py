"""Prova del càlcul diari de la neu (scripts/actualitza_neu.py) sense Earth Engine: simula passades del satèl·lit.

Comprova que un dia incomplet no es desa ni queda fixat, que no es torna a calcular el que no ha canviat, que a l'estiu no es
demana res, que si falla un mapa no es desa cap fitxer, i que cota_text no contradiu el % nevat de les franges.
python3 .github/scripts/prova_calcul.py   (cal: pip install -r requirements.txt)
"""
import datetime as dt
import json
import os
import shutil
import sys
import tempfile

ARREL = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.join(ARREL, 'scripts'))
import actualitza_neu as A  # noqa: E402
import passades as P  # noqa: E402

errors = []
NOMS = ['Zona A', 'Zona B']


def mira(nom, val, esperat):
    ok = val == esperat
    print(('ok    ' if ok else 'ERROR ') + nom + ('' if ok else ': %r, i havia de ser %r' % (val, esperat)))
    if not ok:
        errors.append(nom)


def grups(neu=lambda franja: 0 if franja < 10 else 90):
    """Els «groups» que retorna Earth Engine: per zona, orientació i franja, ha de neu, vistes i totals."""
    return [{'clau': z * 10000 + o * 100 + fr, 'sum': [neu(fr), 100.0, 100.0]} for z in (1, 2) for o in range(1, 5) for fr in range(22)]


class Cel:
    """Un Earth Engine de mentida: dies = {dia: (peces, amb màscara de núvols, òrbita, visible, cobertura)}."""
    def __init__(self, carpeta):
        self.dies, self.crides, self.error, self.mapes_fallen = {}, [], set(), False
        A.F_SERIE, A.F_ACTUAL, A.F_PERFILS, A.F_PASSADES, A.F_MAPA = (
            os.path.join(carpeta, f) for f in ('serie.json', 'actual.json', 'perfils.json', 'passades_s2.json', 'mapa.jpg'))
        open(A.F_MAPA, 'w').close()
        A.inicia_ee = lambda: None
        A.capes = lambda: self.crides.append('capes') or {'noms_zones': NOMS}
        A.peces_per_dia, A.fraccio_visible, A.estadistiques, A.mapes_neu = self.peces, self.visible, self.neu, self.mapes
        A.fes_postal = lambda c, m: None
        A.completa_abans_ara = lambda m, v: m
        A.ee.FeatureCollection = lambda x: type('F', (), {'geometry': lambda s: None})()

    def peces(self, geom, inici, fi):
        self.crides.append('peces %s %s' % (inici, fi))
        return {d: {'peces': n, 'cs': cs, 'orbites': [o], 'clau': '%d-%d' % (n, cs)}
                for d, (n, cs, o, v, c) in sorted(self.dies.items()) if inici <= d < fi}

    def visible(self, geom, d):
        self.crides.append('visible ' + d)
        return self.dies[d][3:]

    def neu(self, c, d):
        self.crides.append('neu ' + d)
        if d in self.error:
            raise A.ee.EEException('prova')
        return grups()

    def mapes(self, c, data, vell, visibles):
        self.crides.append('mapes ' + data)
        if self.mapes_fallen:
            raise RuntimeError('prova')
        return {'data': data, 'm': A.VERSIO_MAPA, 'mm': A.VERSIO_MASCARA, 'zones': {'x': 1}, 'capes': {'x': 1},
                'postal_provada': [data, A.postal.VERSIO]}

    def corre(self, ara, *args):
        class Ara(dt.datetime):
            @classmethod
            def now(cls, tz=None):
                return cls.fromisoformat(ara + ':00+00:00')
        real, A.dt.datetime, self.crides = A.dt.datetime, Ara, []
        A.amb_reintents = lambda fn, *a, **k: fn()
        argv, sys.argv = sys.argv, ['actualitza_neu.py'] + list(args)
        try:
            A.main()
        finally:
            A.dt.datetime, sys.argv = real, argv
        return [c for c in self.crides if not c.startswith(('peces', 'capes'))]


def dies_desats():
    return [d['data'] for d in A.llegeix(A.F_SERIE, {}).get('dies', [])]


carpeta = tempfile.mkdtemp()
try:
    c = Cel(carpeta)
    c.dies = {'2026-12-05': (6, 6, 51, 0.95, 1.0)}
    mira('primera execució', c.corre('2026-12-05T18:00'), ['visible 2026-12-05', 'neu 2026-12-05', 'mapes 2026-12-05'])
    mira('sense res de nou no es calcula res', c.corre('2026-12-06T06:00'), [])

    # El 7 de desembre de 2026: la passada es veu a mitges, i una hora més tard sencera
    c.dies['2026-12-07'] = (4, 4, 51, 0.60, 0.61)
    mira('passada a mitges: només es mira', c.corre('2026-12-07T12:00'), ['visible 2026-12-07'])
    mira('passada a mitges: no es desa', dies_desats(), ['2026-12-05'])
    mira('passada a mitges: no es dona per ennuvolada', '2026-12-07' in A.llegeix(A.F_SERIE, {})['passades'], False)
    c.dies['2026-12-07'] = (6, 5, 51, 0.80, 1.0)
    mira('falta la màscara de núvols d\'una peça: s\'espera', c.corre('2026-12-07T13:00'), ['visible 2026-12-07'])
    c.dies['2026-12-07'] = (6, 6, 51, 1.0, 1.0)
    mira('ha arribat tota: es calcula', c.corre('2026-12-08T06:00'), ['visible 2026-12-07', 'neu 2026-12-07', 'mapes 2026-12-07'])
    mira('ja calculada: no es repeteix', c.corre('2026-12-08T12:00'), [])

    # Una peça nova d'un dia ja desat
    c.dies['2026-12-07'] = (7, 7, 51, 1.0, 1.0)
    mira('peça nova al cap de tres dies: es refà el dia i els mapes', c.corre('2026-12-10T06:00'),
         ['visible 2026-12-07', 'neu 2026-12-07', 'mapes 2026-12-07'])

    # Peces que no arriben mai: passats DIES_ESPERA dies s'accepta i es diu quina part hi ha
    c.dies['2026-12-12'] = (4, 4, 51, 0.60, 0.61)
    c.corre('2026-12-14T06:00')
    mira('encara s\'espera al cap de dos dies', dies_desats()[-1], '2026-12-07')
    mira('al cap de tres dies es desa sense tornar a mirar els píxels', c.corre('2026-12-15T06:00'), ['neu 2026-12-12', 'mapes 2026-12-12'])
    mira('i diu quina part hi havia', A.llegeix(A.F_SERIE, {})['dies'][-1].get('cobertura'), 61)

    # L'òrbita de l'est, i una passada tapada de debò
    c.dies.update({'2026-12-14': (3, 3, 8, 0.47, 0.47), '2026-12-17': (6, 6, 51, 0.02, 1.0)})
    c.corre('2026-12-17T18:00')
    reg = A.llegeix(A.F_PASSADES, {})
    mira('la passada de l\'est surt a «parcials», la tapada no', P.parcials({}, reg, dt.date(2026, 11, 1)), ['2026-12-14'])
    mira('totes dues surten a «passades»', {k: v for k, v in A.llegeix(A.F_SERIE, {})['passades'].items() if k > '2026-12-12'},
         {'2026-12-14': 47, '2026-12-17': 2})

    # Un dia que falla i el següent que va bé
    c.dies.update({'2026-12-20': (6, 6, 51, 0.9, 1.0), '2026-12-22': (6, 6, 51, 0.9, 1.0)})
    c.error = {'2026-12-20'}
    c.corre('2026-12-22T18:00')
    mira('un dia amb error no atura el següent', dies_desats()[-1], '2026-12-22')
    c.error = set()
    mira('el dia amb error es recupera, fins i tot al cap de vuit dies', c.corre('2026-12-28T06:00'), ['neu 2026-12-20'])
    mira('i la imatge actual continua sent l\'última', A.llegeix(A.F_ACTUAL, {})['data'], '2026-12-22')

    # Tot o res
    c.dies['2026-12-30'] = (6, 6, 51, 0.9, 1.0)
    fitxers = (A.F_SERIE, A.F_ACTUAL, A.F_PERFILS, A.F_PASSADES)
    abans = [open(f).read() for f in fitxers]
    c.mapes_fallen = True
    try:
        c.corre('2026-12-30T18:00')
        mira('si falla un mapa, el programa ha d\'acabar amb error', True, False)
    except RuntimeError:
        mira('si falla un mapa, no es desa cap fitxer', [open(f).read() for f in fitxers] == abans, True)
    c.mapes_fallen = False
    mira('i la pròxima execució ho torna a fer', c.corre('2026-12-31T06:00'), ['visible 2026-12-30', 'neu 2026-12-30', 'mapes 2026-12-30'])
    try:
        A.desa(A.F_SERIE, {'x': float('nan')})
        mira('un NaN no es pot desar', True, False)
    except ValueError:
        mira('un NaN no es pot desar', '2026-12-30' in open(A.F_SERIE).read(), True)
    c.dies['2026-12-31'] = (6, 6, 51, 0.9, 1.0)
    abans = open(A.F_PASSADES).read()
    c.corre('2026-12-31T18:00', '--prova')
    mira('--prova no desa res', open(A.F_PASSADES).read() == abans, True)

    # Estiu
    c.dies.update({'2027-06-01': (6, 6, 51, 0.9, 1.0), '2027-06-10': (6, 6, 51, 0.9, 1.0), '2027-08-10': (6, 6, 51, 0.9, 1.0)})
    c.corre('2027-06-03T06:00')
    mira('l\'1 de juny encara es calcula', dies_desats()[-1], '2027-06-01')
    c.corre('2027-08-15T06:00')
    mira('a l\'agost no es demana res a Earth Engine', c.crides, [])
    c.corre('2027-11-02T06:00')
    mira('al novembre es torna a mirar des del dia 1', c.crides, ['peces 2027-11-01 2027-11-03'])
finally:
    shutil.rmtree(carpeta)

# Motiu de la cota buida: mai no pot dir que cap franja arriba al 50 % si alguna hi arriba
for nom, neu, esperat in [('poca neu', lambda f: 20, A.COTA_NO_ARRIBA), ('només una franja del mig', lambda f: 55 if f == 12 else 20, A.COTA_NO_FIABLE),
                          ('neu contínua', lambda f: 0 if f < 10 else 90, None)]:
    z = A.resum_zona(A.decodifica(grups(neu)), lambda f: True)
    mira('cota: ' + nom, z['cota_text'] if z['cota'] is None else None, esperat)

# Les dades publicades, amb la correcció que hi fa main()
serie, perfils = (json.load(open(os.path.join(ARREL, 'dades', f), encoding='utf-8')) for f in ('serie.json', 'perfils.json'))
contradiuen = 0
for d in serie['dies']:
    A.corregeix_cota_text(d['zones'], perfils['dies'][d['data']])
    for nom, z in d['zones'].items():
        p = perfils['dies'][d['data']].get(nom)
        for v, pcts in [(z, p[0])] + [(z['orient'][o], p[k]) for k, o in enumerate('NESO', 1)]:
            arriba = any(x is not None and x >= 50 for x in pcts)
            contradiuen += (v['cota_text'] == A.COTA_NO_ARRIBA and arriba) or (v['cota_text'] == A.COTA_NO_FIABLE and not arriba)
mira('cap cota_text publicat contradiu el seu perfil', contradiuen, 0)

print('%d errors' % len(errors))
sys.exit(1 if errors else 0)
