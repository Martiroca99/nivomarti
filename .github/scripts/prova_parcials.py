#!/usr/bin/env python3
"""La neu més recent de cada tros d'una altra regió (scripts/parcials_regio.py): regles i coherència del que es publica.

1. Quines zones porten una imatge més nova i quins dies poden omplir els núvols; una zona amb un vel, mai. Cap tall recte a la vora de la passada.
2. Els píxels omplerts es veuen com la neu, porten el seu dia al color i els càlculs els tornen a llegir com a no vistos.
3. A cada regió: el total és el de la seva imatge, cada zona nova diu la seva data i els km² quadren amb el mapa que s'ensenya.

Ús: python .github/scripts/prova_parcials.py [regió…]     (cal numpy, Pillow i rasterio)
"""
import io
import json
import os
import re
import subprocess
import sys

import numpy as np
from PIL import Image

ARREL = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.join(ARREL, 'scripts'))
import omple  # noqa: E402
import parcials_regio as p  # noqa: E402
from prova_capes_regions import merc, zones as pinta_zones  # noqa: E402

mal = []


def cal(be, text):
    if not be:
        mal.append(text)


# 1. Regles
Z = lambda dins, vist, clar=True: {'dins': dins, 'vist': vist, 'clar': clar}      # noqa: E731
dies = {'2026-12-25': {'zones': {'A': Z(100, 92), 'B': Z(100, 46, False), 'C': Z(100, 7)}},
        '2026-12-23': {'zones': {'A': Z(100, 55), 'B': Z(100, 84), 'C': Z(29, 26)}},
        '2026-12-20': {'estat': 'ennuvolat'},
        '2026-12-15': {'zones': {n: Z(100, 100) for n in 'ABC'}}}
noves = p.tria_zones(dies, '2026-12-15', 'ABC')
cal(noves == {'A': '2026-12-25', 'B': '2026-12-23'}, 'zones amb una imatge més nova: %s' % noves)
cal(p.tria_zones(dies, '2026-12-25', 'ABC') == {}, 'una imatge de tota la regió més nova ha de treure les zones')
f = p.fonts(dies, {'A': '2026-12-25', 'B': '2026-12-23', 'C': '2026-12-15'})
cal(f == [('2026-12-23', ['A', 'C']), ('2026-12-15', ['A', 'B'])], 'dies que poden omplir cada zona: %s' % f)
cal(p.fonts({'2026-12-10': dies['2026-12-15']}, {n: '2026-12-25' for n in 'ABC'}) == [], 'una imatge de fa més de 14 dies no pot omplir res')
n = 200
zona = np.ones((n, n), 'uint8')
zona[:, 100:] = 2
vermell = np.where(zona == 1, 1000, 3300).astype('uint16')
tot = np.ones((n, n), bool)
cal(p.zones_clares(vermell, tot, tot, zona, ['A', 'B']) == {'A': True, 'B': False}, 'un vel damunt d\'una zona sola s\'ha de notar')

# La vora d'una passada parcial no pot deixar un tall recte (26-12-2026, al costat del Mont Perdut): el dia nou veu la meitat de
# l'esquerra i hi té neu des de 1.200 m; el vell ho veu tot i en té des de 2.200 m. L'altitud puja de dalt a baix, de 1.000 a 3.000 m
n = 800
dem = np.repeat(np.linspace(1000, 3000, n, dtype='float32')[:, None], n, 1)
esq, tot = np.zeros((n, n), bool), np.ones((n, n), bool)
esq[:, :500] = True
cap = np.zeros((n, n), 'uint8')
nou = {'vist': esq, 'neu': esq & (dem >= 1200), 'cl': cap}
vell = {'vist': tot, 'neu': dem >= 2200, 'cl': cap}
abans = np.where(esq, np.where(nou['neu'], 1, 255), np.where(vell['neu'], 2, 255)).astype('uint8')
despres = p.suavitza_vores(abans.copy(), [(1, esq, nou), (2, tot, vell)], {'zona': np.ones((n, n), 'uint8'), 'dem': dem, 'forma': (n, n)})
neu = lambda x: (x > 0) & (x < 255)      # noqa: E731
tall = lambda x: int((neu(x)[:, 499] & ~neu(x)[:, 500]).sum())      # noqa: E731
cal(tall(abans) > 300 and tall(despres) < 0.2 * tall(abans), 'la vora de la passada encara fa un tall recte: %d files de %d' % (tall(despres), tall(abans)))
lluny = 500 - int(p.VORA / p.motor.RES)
cal((despres[:, :lluny] == abans[:, :lluny]).all() and (despres[:, 500:] == abans[:, 500:]).all(), 'lluny de la vora i a l\'altra banda no s\'ha de tocar res')
cal((despres[despres != abans] == 255).all() and (despres[neu(abans) & (dem >= 2200)] == abans[neu(abans) & (dem >= 2200)]).all(), 'només es pot treure neu del dia nou on el vell no en tenia')
passada = np.where(np.arange(60) < 30, p.mapes.FORA, np.where(np.arange(60) < 33, p.mapes.CLAPES, 0)).astype('uint8')[None].repeat(60, 0)
passada[:, 50:55], passada[10:20, 30:33] = p.mapes.CLAPES, p.mapes.NEU
q = p.sense_ratlla(passada, 30)
cal(not (q[:, 30:33] == p.mapes.CLAPES).any() and (q[:, 50:55] == p.mapes.CLAPES).all() and (q[10:20, 30:33] == p.mapes.NEU).all(), 'la ratlla de clapes de la vora de la passada ha de marxar, i res més')
cal((p.sense_ratlla(q, 30) == q).all(), 'tornar a desar la capa no l\'ha de canviar')

# 2. Colors
k = np.array([[0, 1, 2, 3, 4, 3, 4, 3]], 'uint8')
b = io.BytesIO()
p.desa_capa(k, np.array([[0, 0, 0, 0, 0, 1, 2, 8]], 'uint8'), b)
im = Image.open(b)
px = np.asarray(im.convert('RGBA')).astype(int)[0]
cal(all(v[3] == 255 and v[2] > 150 and v[0] < 90 for v in px[5:]), 'un forat omplert s\'ha de veure com la neu (neu_blanca.py, comu.js)')
cal(len({tuple(v) for v in px}) == 8, 'cada dia i cada motiu, un color diferent')
cal((p.classes_png(im) == k).all(), 'sense el que s\'hi ha omplert, la capa ha de ser la del satèl·lit')
cal((omple.VERMELL + omple.PAS * (omple.MAX_DIES - 1)) < 84, 'massa dies per al vermell')
for fitxer in ('punt.js', 'neu3d-tesseles.js'):
    cal('Math.round((r - %d) / %d)' % (omple.VERMELL, omple.PAS) in open(os.path.join(ARREL, fitxer), encoding='utf-8').read(), fitxer + ' no llegeix el dia com omple.py')


# 3. Dades
def llegeix(*c):
    with open(os.path.join(ARREL, *c), encoding='utf-8') as g:
        return json.load(g)


def capa(regio, rel):
    with Image.open(os.path.join(ARREL, regio, rel)) as i:
        return i.convert('RGBA') if i.mode != 'P' else i.copy()


def km2_neu(regio, mapa, features):
    """km² de neu pintada a cada zona, sense el que s'hi ha omplert, i px omplerts per dia."""
    (s, _), (nn, _) = mapa['limits']
    im = capa(regio, mapa['capes']['neu'])
    omplerts = np.asarray(im.convert('RGBA')).astype(int)
    k = p.classes_png(im)
    z = pinta_zones(features, mapa['limits'], im.size)
    H, W = k.shape
    y = merc(nn) - (np.arange(H) + .5) / H * (merc(nn) - merc(s))
    lat = 2 * np.arctan(np.exp(y)) - np.pi / 2
    w, e = mapa['limits'][0][1], mapa['limits'][1][1]
    ap = (np.radians(e - w) * 6371.0088 / W * np.cos(lat)) ** 2
    neu = {f['properties']['nom']: float((((k == 1) & (z == i)).sum(1) * ap).sum()) for i, f in enumerate(features, 1)}
    plens = {}
    for c, vell in omple.COLORS.items():
        q = int((omplerts[..., :3] == c).all(-1).sum())
        if q:
            plens[(c[0] - omple.VERMELL) // omple.PAS] = plens.get((c[0] - omple.VERMELL) // omple.PAS, 0) + q
    return neu, plens


def regio(r):
    a, fs = llegeix(r, 'dades', 'actual.json'), llegeix(r, 'dades', 'zones.geojson')['features']
    e, estat = a.get('est'), llegeix(r, 'dades', 'parcials.json')
    cal(isinstance(a['mapa']['capes'].get('omple'), list), r + ': falten els forats: python scripts/parcials_regio.py ' + r)
    cal(estat['base'][1] == a['data'], '%s: parcials.json és d\'un altre mapa (%s i %s)' % (r, estat['base'][1], a['data']))
    for nom, m in [('mapa', a['mapa'])] + ([('est', e['mapa'])] if e else []):
        ds = m['capes'].get('omple') or []
        neu, plens = km2_neu(r, m, fs)
        cal(all(i < len(ds) for i in plens), '%s (%s): hi ha neu omplerta d\'un dia que no es diu' % (r, nom))
        cal(all(d in estat['dies'] for d in ds), '%s (%s): dia sense mirar' % (r, nom))
        for f in fs:
            n = f['properties']['nom']
            z = e['zones'][n] if nom == 'est' and n in e['zones'] else a['zones'][n]
            # La capa pinta tot el que hi ha a la zona, i la xifra, el que es veu per sobre dels 1.000 m
            dif = neu[n] - z['neu_obs_ha'] / 100
            cal(abs(dif) <= max(3, 0.04 * z['neu_obs_ha'] / 100), '%s (%s): %s té %.0f km² de neu al mapa i %.0f a la xifra' % (r, nom, n, neu[n], z['neu_obs_ha'] / 100))
    if e:
        cal(p.nr.REGIONS[r].get('per_zones'), r + ': no hi pot haver zones d\'un altre dia')
        cal(p.nr.TOTA not in e['zones'] and set(e['zones']) <= {f['properties']['nom'] for f in fs}, r + ': el total no es toca')
        cal(e['data'] == max(z['data'] for z in e['zones'].values()) == e['mapa']['data'], r + ': data del bloc')
        for n, z in e['zones'].items():
            v = estat['dies'][z['data']]['zones'][n]
            cal(z['data'] > a['data'] and v['clar'] and v['dins'] >= 95 and z['pct_sense_dades'] <= p.MAX_TAPAT and z.get('perfil'), '%s: %s no compleix les regles' % (r, n))
        for f in set(re.findall(r'"(dades/[^"]+)"', json.dumps(e))):
            cal(os.path.exists(os.path.join(ARREL, r, f)), 'falta %s/%s' % (r, f))


if not sys.argv[1:]:   # validació completa abans de publicar
    subprocess.run([sys.executable, '.github/scripts/prova_vigencia.py'], cwd=ARREL, check=True)
    subprocess.run(['node', '.github/scripts/prova_vigencia.js'], cwd=ARREL, check=True)
for r in sys.argv[1:] or p.nr.REGIONS:
    regio(r)
for x in mal[:20]:
    print('::error::' + x)
print('Neu més recent de cada tros: %d problemes' % len(mal))
sys.exit(1 if mal else 0)
