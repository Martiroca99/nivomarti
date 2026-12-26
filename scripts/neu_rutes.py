#!/usr/bin/env python3
"""La neu dels trossos de ruta que surten de les zones nivoclimàtiques (vessant francès de la Pica d'Estats, carena de
Finestrelles…), sense Google Earth Engine. La capa de neu del web acaba al límit de les zones.

Es calcula amb el motor de qualitat/recalcul (el mateix que fa Andorra): la mateixa imatge del dia que el mapa
(dades/actual.json), la mateixa regla de neu i de clapes, i la màscara de núvols SCL en lloc de Cloud Score+. Només es calcula un rectangle
petit al voltant de cada tros. Una imatge que no arriba al tros surt com a «no es veu», mai com a «sense neu».

Escriu dades/rutes/neu_fora.json {data, peces: [{ruta, fitxer, limits}]} i dades/rutes/neu_fora/ID.png (Web Mercator, colors de la
capa de neu). Els llegeixen scripts/llocs.py i el planificador (ruta.js), i només els fan servir si `data` és la del mapa.
Si les zones de l'est porten una imatge més nova (llocs.py, Vista), les rutes que hi passen senceres tenen també el tros d'aquell dia:
`est` {data, peces}, a neu_fora/ID_est.png.

  python scripts/neu_rutes.py                                  # si el mapa té una data nova o les rutes han canviat
  python scripts/neu_rutes.py --dia AAAA-MM-DD --surt CARPETA  # un altre dia, sense tocar dades/ (per validar)
"""
import argparse
import json
import math
import os
import sys
import tempfile

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path[:0] = [os.path.join(ARREL, 'qualitat', 'recalcul'), os.path.join(ARREL, 'scripts')]
import mapes  # noqa: E402
import motor  # noqa: E402
from llocs import Vista, Zones, llegeix  # noqa: E402

MARGE = 400          # m al voltant de les mostres de fora
MIN_MOSTRES = 2      # una mostra sola és l'esclotxa entre dues zones del geojson, no un tros de fora
M_PIXEL = 20         # com la capa de neu
# Tessel·les 31T: (oest, sud) en metres UTM. Totes fan 109,8 km de costat
TESSELES = {'CH': (300000, 4690200), 'DH': (399960, 4690200), 'CG': (300000, 4590240), 'DG': (399960, 4590240)}
COSTAT = 109800


def trossos():
    """{id de ruta: [oest, sud, est, nord]} dels trossos que cauen fora de les zones, amb el marge."""
    zones, out = Zones(), {}
    for r in llegeix('dades', 'rutes', 'rutes.json')['rutes']:
        ms = [m for m in r['mostres'] if not zones.de(m[1], m[2])['dins']]
        if len(ms) < MIN_MOSTRES:
            continue
        la, lo = [m[1] for m in ms], [m[2] for m in ms]
        dy = MARGE / 110574
        dx = MARGE / (111320 * math.cos(math.radians(la[0])))
        out[r['id']] = [round(v, 5) for v in (min(lo) - dx, min(la) - dy, max(lo) + dx, max(la) + dy)]
    return out


def tessela_de(caixa):
    from rasterio.warp import transform_bounds
    w, s, e, n = transform_bounds('EPSG:4326', motor.CRS, *caixa)
    for t, (x, y) in TESSELES.items():
        if x <= w and e <= x + COSTAT and y <= s and n <= y + COSTAT:
            return t
    raise SystemExit('Cap tessel·la conté sencer el tros %s' % (caixa,))


def poligon(c):
    w, s, e, n = c
    return {'type': 'Polygon', 'coordinates': [[[w, s], [e, s], [e, n], [w, n], [w, s]]]}


def calcula(data, caixes, dir_png, cua=''):
    """Fa els PNG i retorna les peces. Si d'una tessel·la encara no hi ha la imatge, les seves rutes no surten a la llista."""
    import numpy as np
    grups, peces, falten = {}, [], []
    for k, c in caixes.items():
        grups.setdefault(tessela_de(c), []).append(k)
    os.makedirs(dir_png, exist_ok=True)
    for t, ids in sorted(grups.items()):
        with tempfile.TemporaryDirectory() as tmp:
            motor.F_ZONES = os.path.join(tmp, 'zones.geojson')
            motor.TESSELES, motor.MARGE = (t,), 200
            with open(motor.F_ZONES, 'w') as f:
                json.dump({'features': [{'properties': {'nom': k}, 'geometry': poligon(caixes[k])} for k in ids]}, f)
            c = motor.capes_fixes()
        try:
            im = motor.imatge(data, 'l1c', c)
        except motor.SenseImatge as e:
            print('::warning::Encara no hi ha la imatge de %s: %s' % (', '.join(ids), e))
            falten += ids
            continue
        _, vist, neu = motor.calcula(im, c)
        cl = mapes.classes(im, vist, neu & vist, c)
        cl[~np.any([b['B03'] > 0 for b in im.values()], axis=0)] = mapes.DUBTE     # la passada no hi arriba: no se sap
        for k in ids:
            w, s, e, n = caixes[k]
            ample = math.ceil((e - w) * 111320 * math.cos(math.radians(s)) / M_PIXEL)
            mapes.desa_capa(mapes.Marc(w, s, e, n, ample, mercator=True).mostra(cl, c, mapes.Resampling.nearest), os.path.join(dir_png, k + cua + '.png'))
            peces.append({'ruta': k, 'fitxer': 'dades/rutes/neu_fora/%s%s.png' % (k, cua), 'limits': [[s, w], [n, e]]})
    return sorted(peces, key=lambda p: p['ruta']), falten


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--dia')
    ap.add_argument('--surt', default=ARREL)
    a = ap.parse_args()
    vista = Vista(llegeix('dades', 'actual.json'))
    data = a.dia or vista.data
    if a.dia and os.path.abspath(a.surt) == ARREL:
        ap.error('--dia necessita --surt: dades/ només porta el dia del mapa')
    index = os.path.join(a.surt, 'dades', 'rutes', 'neu_fora.json')
    dir_png = os.path.join(a.surt, 'dades', 'rutes', 'neu_fora')
    caixes = trossos()
    de_est = {r['id'] for r in llegeix('dades', 'rutes', 'rutes.json')['rutes']
              if not a.dia and vista.est and vista.dia(*{m[6] for m in r['mostres'] if m[6]}) != vista.data}
    vell = {}
    if os.path.exists(index):
        with open(index, encoding='utf-8') as f:
            vell = json.load(f)

    def bloc(vell, dia, caixes, cua):
        """{data, peces} d'un dia: el que ja hi havia si és del mateix dia i dels mateixos trossos; si no, calculat."""
        vol = {k: [[c[1], c[0]], [c[3], c[2]]] for k, c in caixes.items()}
        if vell and vell['data'] == dia and {p['ruta']: p['limits'] for p in vell['peces']} == vol:
            print('La neu de fora de les zones ja és la del %s.' % dia)
            return {'data': dia, 'peces': vell['peces']}
        peces, falten = calcula(dia, caixes, dir_png, cua)
        print('Neu de fora de les zones, %s: %d trossos%s' % (dia, len(peces), falten and ', falten ' + ', '.join(falten) or ''))
        return {'data': dia, 'peces': peces}
    nou = bloc(vell, data, caixes, '')
    est = {k: c for k, c in caixes.items() if k in de_est}
    if est:
        nou['est'] = bloc(vell.get('est'), vista.data_est, est, '_est')
    if nou == vell:
        return
    queden = {os.path.basename(p['fitxer']) for p in nou['peces'] + nou.get('est', {}).get('peces', [])}
    for f in os.listdir(dir_png):
        if f not in queden:
            os.remove(os.path.join(dir_png, f))
    with open(index, 'w', encoding='utf-8') as f:
        json.dump(nou, f, ensure_ascii=False, separators=(',', ':'))


if __name__ == '__main__':
    main()
