"""Prova de qualitat/meteo/meteo.py amb estacions inventades, sense xarxa: python3 .github/scripts/prova_meteo.py"""
import http.client
import io
import sys
from pathlib import Path
from unittest import mock

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'qualitat/meteo'))
import meteo as M

rng = np.random.default_rng(1)
n = 30
S = pd.DataFrame({'nom': [f'e{i}' for i in range(n)], 'alt': np.linspace(950, 2500, n), 'lat': rng.uniform(42.1, 42.9, n),
                  'lon': rng.uniform(.6, 2.5, n)}, index=[f'e{i}' for i in range(n)])
o = M.objectius(S)

# El dia D va de les 12 a les 12 UTC, i l'hora és la de final
h = pd.DatetimeIndex(['2026-01-09 13:00', '2026-01-10 00:00', '2026-01-10 12:00', '2026-01-10 13:00'])
assert list(M.dia(h).day) == [10, 10, 10, 11], M.dia(h)

# Una recta amb l'altitud es recupera encara que s'amagui l'estació, i sense les seves lectures
T = np.tile(8 - 5.5 * S.alt.values / 1000, (4, 1))
X, G = M.temperatura(T, S, o, M.veta(S, o, S.index))
assert np.abs(X - T).max() < .05 and np.abs(G + 5.5).max() < .05, (np.abs(X - T).max(), G.min(), G.max())
T2 = T.copy()
T2[:, 5] += 20
assert abs(M.temperatura(T2, S, o, M.veta(S, o, S.index))[0][0, 5] - T[0, 5]) < .05, "l'estació amagada s'ha fet servir"

# Una hora sense lectura no és un zero: un dia amb forats no té total
ix = pd.date_range('2023-11-01 13:00', periods=24 * 240, freq='h')
plou = (np.arange(len(ix)) // 24 % 3 == 0) * 1.
lloc = 1 + S.alt.values / 2000
rr = pd.DataFrame(np.outer(plou, lloc), ix, S.index)
rr.iloc[:10, 0] = np.nan
P = M.diaria(rr)
assert np.isnan(P.iloc[0, 0]) and abs(P.iloc[0, 1] - 24 * lloc[1]) < 1e-6

# Pluviòmetres encallats a zero: un mes, i un hivern sencer. Els altres no es toquen
rr.iloc[24 * 60:24 * 100, 3] = 0
rr.iloc[:, 7] = 0
net, trets = M.neteja(rr, S)
assert 'e7' not in net and trets['e3'] >= 38 and trets.drop(['e3', 'e7'], errors='ignore').max() == 0, trets[trets > 0]
m = M.mitjanes(M.diaria(net).values, S.loc[net.columns])
assert np.abs(m / m[0] - lloc[[S.index.get_loc(c) for c in net]] / lloc[0]).max() < .1, 'la mitjana del mes encallat ha quedat curta'

# Captació: tota amb pluja o sense vent, menys com més vent, i mai per sobre d'1
c = M.captacio(np.array([5., -5, -5, -5]), np.array([9., 0, 3, 9]))
assert c[0] == 1 and c[1] == 1 and 1 > c[2] > c[3] > .3, c

# De la graella de càlcul a la de sortida, un pla continua sent un pla
g = np.meshgrid(M.LA4, M.LO4, indexing='ij')
b = M.bilineal((3 * g[0] + 2 * g[1]).ravel()[None])[0]
q = np.meshgrid(M.LA, M.LO, indexing='ij')
assert np.abs(b - (3 * q[0] + 2 * q[1]))[1:-1, 1:-1].max() < 1e-3

# Una descàrrega tallada a mig camí es torna a demanar (23-XII-2026: el servidor de la XEMA va tallar una resposta)
class Tallada(io.BytesIO):
    def read(self, *_):
        raise http.client.IncompleteRead(b'mig')


with mock.patch('urllib.request.urlopen', side_effect=[Tallada(), io.BytesIO(b'sencer')]), mock.patch('time.sleep'):
    assert M.obre('https://exemple.cat') == b'sencer'
print('Meteorologia del mapa diari: correcte')
