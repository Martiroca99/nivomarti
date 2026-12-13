"""Neu dia a dia (BETA): el que passa entre dues imatges Sentinel-2.

No fa servir Earth Engine (a Earth Engine el MODIS arriba amb 4-5 dies de retard). Baixa les tessel·les
públiques de NASA GIBS (sense compte) del producte NDSI Snow Cover de VIIRS (SNPP, NOAA-20 i NOAA-21),
el successor de MODIS, que surten poques hores després de cada passada, i per a cada dia:

  1. Llegeix el valor de cada píxel de 500 m amb la paleta oficial de GIBS (colormaps v1.3):
     NDSI 0-100 = píxel vist; la resta (núvol, nit, aigua, sense decisió…) = no vist.
     Neu = NDSI >= 0,4, el mateix llindar que la sèrie MODIS de Clima i tendències (clima_neu.py).
     Els satèl·lits es combinen com a clima_neu.py: un píxel és vist o nevat si ho és en algun.
     Dia dubtós si més del 15 % de l'àrea vista té NDSI entre 0,1 i 0,4 (boira o núvol prim; validat).
  2. Reparteix cada píxel entre els píxels de 30 m del relleu que conté (dades/modis/graella.npz,
     de scripts/modis_graella.py), classificats per zona, orientació i franja de 100 m com a Sentinel-2.
  3. Calcula el % nevat i la cota de neu (50 %, mateix ajust que Sentinel-2) per zona i orientació
     amb les funcions de scripts/actualitza_neu.py.

Amb la cota de cada zona i orientació, la pàgina pinta el terreny que queda per sobre en el relleu de
30 m (diari.js): és un mapa modelat a partir del relleu, no observat píxel a píxel.

Desa dades/modis_diari.json amb els últims DIES dies.
  python scripts/modis_diari.py
"""
import datetime as dt
import io
import json
import os
import re
import sys
import time
import urllib.request

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from actualitza_neu import resum_zona, ARREL, desa, llegeix  # noqa: E402

VERSIO = 1
DIES = 10
F_SORTIDA = os.path.join(ARREL, 'dades', 'modis_diari.json')
F_GRAELLA = os.path.join(ARREL, 'dades', 'modis', 'graella.npz')
GIBS = 'https://gibs.earthdata.nasa.gov'
# VIIRS (successor de MODIS, mateix algorisme NDSI de la NASA) als tres satèl·lits en òrbita. Validació
# (validacio/valida_modis_diari.py, 2017-2026): VIIRS sol dona la cota més semblant a la de Sentinel-2 i més dies vistos
# que MODIS Aqua (Terra no té dades des del 2 de desembre de 2026, i Aqua s'acosta al final de la missió).
CAPES = {'SNPP': 'VIIRS_SNPP_NDSI_Snow_Cover', 'NOAA-20': 'VIIRS_NOAA20_NDSI_Snow_Cover', 'NOAA-21': 'VIIRS_NOAA21_NDSI_Snow_Cover'}
PALETA = GIBS + '/colormaps/v1.3/MODIS_NDSI_Snow_Cover.xml'   # la mateixa per a MODIS i VIIRS
TESSEL = 512                       # píxels per tessel·la a GIBS EPSG:4326
NIVELL = 7                         # conjunt «500m»: 0,5625 / 2^7 graus per píxel
BOIRA_MAX = 0.15                   # dia dubtós si la «boira» hi arriba (triat i comprovat a validacio/valida_modis_diari.py)
NDSI_NEU = 40                      # NDSI_Snow_Cover >= 40 (NDSI 0,4) -> neu, com clima_neu.py
ZONA_TOTA = "Tota l'àrea"
AGENT = 'la-neu-en-xifres/1.0 (+https://martiroca99.github.io/nivomarti/)'


def baixa(url, intents=4):
    for i in range(intents):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': AGENT})
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.status, r.read(), r.headers.get('Content-Type', '')
        except urllib.error.HTTPError as e:
            if e.code in (400, 404):
                return e.code, b'', ''
            err = e
        except Exception as e:      # xarxa: es torna a provar
            err = e
        time.sleep(3 * (i + 1))
    raise RuntimeError('No s\'ha pogut baixar %s: %s' % (url, err))


def paleta(url):
    """{(r, g, b): valor} de la paleta oficial de GIBS. Valor = NDSI 0-100 si és un píxel vist, -1 si no.
    Les PNG de GIBS són de paleta: cada valor té un color propi encara que es dibuixi transparent
    (p. ex. NDSI 0), així que es descodifica pel color i no per la transparència."""
    _, xml, _ = baixa(url)
    xml = xml.decode('utf-8', 'replace')
    p, altres = {}, set()
    for m in re.finditer(r'<ColorMapEntry\b([^>]*)/?>', xml):
        at = {k: v1 or v2 for k, v1, v2 in re.findall(r'(\w+)=(?:"([^"]*)"|\'([^\']*)\')', m.group(1))}
        if 'rgb' not in at:
            continue
        rgb = tuple(int(x) for x in at['rgb'].split(','))
        nums = [float(x) for x in re.findall(r'-?\d+(?:\.\d+)?', at.get('sourceValue') or at.get('value') or '')]
        v = int(nums[0]) if nums else -1
        if not 0 <= v <= 100:
            v = -1
            altres.add(at.get('label', '?'))
        if rgb in p and p[rgb] != v:
            print('  AVÍS: color repetit amb valors diferents a la paleta: %s' % (rgb,))
        p[rgb] = v
    if sum(1 for v in p.values() if v >= 0) < 101:
        raise RuntimeError('Paleta incompleta (%d valors NDSI)' % sum(1 for v in p.values() if v >= 0))
    print('  Paleta: %d colors; no vistos: %s' % (len(p), ', '.join(sorted(altres))[:400]))
    return p


def mosaic(capa, data, g, pal):
    """Matriu (files, columnes) de la graella amb el valor de cada píxel: NDSI 0-100 o -1 (no vist)."""
    f0, c0, amp = int(g['fila0']), int(g['col0']), int(g['amplada'])
    alt = int(g['px'].max()) // amp + 1
    sortida = np.full((alt, amp), -1, 'int16')
    hi_ha = False
    for tf in range(f0 // TESSEL, (f0 + alt - 1) // TESSEL + 1):
        for tc in range(c0 // TESSEL, (c0 + amp - 1) // TESSEL + 1):
            url = '%s/wmts/epsg4326/best/%s/default/%s/500m/%d/%d/%d.png' % (GIBS, capa, data, NIVELL, tf, tc)
            st, cos, tipus = baixa(url)
            if st != 200 or not cos or 'image' not in tipus:
                continue
            im = np.asarray(Image.open(io.BytesIO(cos)).convert('RGBA'))
            # Valor per color (vectoritzat): codi RGB -> valor
            codi = (im[..., 0].astype('int64') << 16) | (im[..., 1].astype('int64') << 8) | im[..., 2]
            val = np.full(codi.shape, -1, 'int16')
            for rgb, v in pal.items():
                if v >= 0:
                    val[codi == ((rgb[0] << 16) | (rgb[1] << 8) | rgb[2])] = v
            # Retall de la tessel·la que cau dins la graella
            gf0, gc0 = tf * TESSEL, tc * TESSEL
            a0, a1 = max(f0, gf0), min(f0 + alt, gf0 + TESSEL)
            b0, b1 = max(c0, gc0), min(c0 + amp, gc0 + TESSEL)
            if a0 >= a1 or b0 >= b1:
                continue
            sortida[a0 - f0:a1 - f0, b0 - c0:b1 - c0] = val[a0 - gf0:a1 - gf0, b0 - gc0:b1 - gc0]
            hi_ha = True
    return sortida if hi_ha else None


def combina(valors):
    """Un píxel és vist si algun sensor el veu, i neu si algun sensor el veu nevat (com clima_neu.py amb Terra i Aqua).
    Retorna el valor combinat de cada píxel: NDSI 0-100 o -1 si cap sensor el veu."""
    m = None
    for x in valors:
        if m is None:
            m = x.astype('int16').copy()
            continue
        vist = (x >= 0) & ((m < 0) | ((x >= NDSI_NEU) & (m < NDSI_NEU)))
        m[vist] = x[vist]
    return m


def calcula_dia(data, g, pal):
    valors, sensors = [], []
    for nom, capa in CAPES.items():
        m = mosaic(capa, data, g, pal)
        if m is None:
            continue
        v = m.ravel()[g['px']]
        if (v >= 0).any():
            valors.append(v); sensors.append(nom)
    if not valors:
        return None
    v = combina(valors)
    clar = v >= 0
    neu = clar & (v >= NDSI_NEU)
    ha = g['ha'].astype('float64')
    clau = (g['zona'].astype('int64') * 5 + g['orient']) * 32 + g['franja']
    claus, inv = np.unique(clau, return_inverse=True)
    sn = np.bincount(inv, weights=ha * neu, minlength=len(claus))
    so = np.bincount(inv, weights=ha * clar, minlength=len(claus))
    st = np.bincount(inv, weights=ha, minlength=len(claus))
    files = [{'zona': int(k // 160), 'bosc': 0, 'orient': int((k // 32) % 5), 'franja': int(k % 32),
              'neu': float(sn[j]), 'obs': float(so[j]), 'tot': float(st[j])} for j, k in enumerate(claus)]
    noms = [str(x) for x in g['noms']]
    zones = {ZONA_TOTA: resum_zona(files, lambda f: True)}
    for i, nom in enumerate(noms, start=1):
        z = resum_zona(files, lambda f, i=i: f['zona'] == i)
        if z:
            zones[nom] = z
    for z in zones.values():
        if z:
            z.pop('neu_obs_ha', None)
    vis = float(ha[clar].sum() / ha.sum())
    # Senyal de boira o núvol prim (validacio/valida_modis_diari.py): part de l'àrea vista amb NDSI entre 0,1 i 0,4
    boira = float(ha[clar & (v >= 10) & (v < NDSI_NEU)].sum() / max(ha[clar].sum(), 1))
    return {'data': data, 'sensors': sensors, 'visible': round(100 * vis), 'boira': round(boira, 3),
            'dubtos': boira >= BOIRA_MAX, 'zones': zones}


def main():
    g = dict(np.load(F_GRAELLA))
    pal = paleta(PALETA)
    vell = llegeix(F_SORTIDA, {})
    previs = {d['data']: d for d in vell.get('dies', [])} if vell.get('versio') == VERSIO else {}
    avui = dt.datetime.now(dt.timezone.utc).date()
    dies = []
    for i in range(DIES - 1, -1, -1):
        d = (avui - dt.timedelta(days=i)).isoformat()
        r = None
        try:
            r = calcula_dia(d, g, pal)
        except Exception as e:      # un dia que falla no atura els altres
            print('  %s: error %s' % (d, e))
        if r is None and d in previs:
            r = previs[d]
        if r:
            z = r['zones'].get(ZONA_TOTA) or {}
            print('  %s: %s, vist %d %%, nevat %s %%, cota %s' % (d, '+'.join(r['sensors']), r['visible'],
                                                              z.get('pct_nevat'), z.get('cota_text')))
            dies.append(r)
        else:
            print('  %s: encara sense imatge' % d)
    if not dies:
        print('Cap dia amb dades: no es desa res.')
        return
    desa(F_SORTIDA, {
        'versio': VERSIO,
        'actualitzat': dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'),
        'font': 'VIIRS NDSI Snow Cover (SNPP, NOAA-20, NOAA-21; NASA LANCE/GIBS), graella de 500 m',
        'parametres': {'ndsi': NDSI_NEU / 100, 'cota_min': 1000, 'pas': 100},
        'dies': dies,
    })
    print('Desat %s' % os.path.relpath(F_SORTIDA, ARREL))


if __name__ == '__main__':
    main()
