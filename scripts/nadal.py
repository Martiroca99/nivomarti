"""Neu el dia de Nadal (25 de desembre) a cada temporada des del 2000, segons MODIS (dades/clima/temporada_*.json).

Escriu dades/clima/nadal.json: % de la zona nevada el 25-XII per temporada i zona, la mitjana i els extrems.
No fa servir Earth Engine: només llegeix les sèries que ja calcula actualitza_clima. Les temporades passades no
canvien. L'executa cada setmana clima.yml: la temporada en curs hi entra quan arriba la dada del 25 de desembre.
"""
import datetime
import glob
import json
import os

ARREL = os.path.join(os.path.dirname(__file__), '..')
CLIMA = os.path.join(ARREL, 'dades', 'clima')

anys = {}
zones = None
for f in sorted(glob.glob(os.path.join(CLIMA, 'temporada_*.json'))):
    d = json.load(open(f, encoding='utf-8'))
    y = d['temporada']
    i = (datetime.date(y, 12, 25) - datetime.date.fromisoformat(d['inici'])).days
    zs = d['modis']['zones']
    zones = zones or list(zs.keys())
    fila = {}
    for z in zs:
        t = zs[z]['total']
        if i < len(t) and t[i] is not None:
            fila[z] = t[i]
    if fila:
        anys[str(y)] = fila

res = {'font': 'MODIS (NASA), % de la zona nevada el 25 de desembre, sèrie diària suavitzada de la pàgina Clima i tendències',
       'actualitzat': datetime.date.today().isoformat(), 'anys': anys, 'resum': {}}
for z in zones:
    v = [(int(a), anys[a][z]) for a in anys if z in anys[a]]
    if len(v) < 5:
        continue
    res['resum'][z] = {'n': len(v), 'mitjana': round(sum(x for _, x in v) / len(v), 1),
                       'max': max(v, key=lambda x: x[1]), 'min': min(v, key=lambda x: x[1])}
sortida = os.path.join(CLIMA, 'nadal.json')
if os.path.exists(sortida):      # si només canviaria la data, es deixa igual (cap commit buit cada setmana)
    vell = json.load(open(sortida, encoding='utf-8'))
    if json.loads(json.dumps(dict(res, actualitzat=None))) == dict(vell, actualitzat=None):
        res['actualitzat'] = vell['actualitzat']
with open(sortida, 'w', encoding='utf-8') as f:
    json.dump(res, f, ensure_ascii=False, separators=(',', ':'))
print(res['resum'].get("Tota l'àrea"))
