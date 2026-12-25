#!/usr/bin/env python3
"""Totes les capes de cada regió han d'estar fetes amb els límits d'ara (<regió>/dades/zones.geojson), no amb uns d'anteriors.

    python .github/scripts/prova_capes_regions.py [regió ...]      (numpy i Pillow)

El 23-12-2026, després de canviar els límits, els mapes setmanals i el gruix d'Andorra continuaven fets amb els antics i sortien
desplaçats fins a 1 km, i els mòbils que ja tenien la neu de l'Aragó i de França desada ensenyaven la vella dins dels límits nous,
perquè la imatge nova tenia la mateixa adreça. Es comprova, a cada regió:
  - que el mapa, els fotogrames, la comparació amb l'habitual i les zones tenen els mateixos límits;
  - que cap imatge no té neu ni núvol fora de les zones, i que les zones arriben a totes les vores de la imatge;
  - que «On falta la neu» i el calendari de cada punt surten dels mapes setmanals d'ara;
  - que «v», que va a l'adreça de les imatges, és l'empremta del que hi ha ara;
  - que el relleu amb què es calcula el gruix (dades/gruix/relleu_*.webp) porta les parròquies d'Andorra on són ara.
"""
import datetime as dt
import hashlib
import json
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw

ARREL = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
REGIONS = ('andorra', 'arago', 'luchon-navarra', 'catalunya-nord-arieja')
FORA = 0.002        # part dels píxels pintats que poden quedar fora de les zones (arrodoniment de la vora)
VORA = 2            # píxels


def llegeix(*cami):
    with open(os.path.join(ARREL, *cami), encoding='utf-8') as f:
        return json.load(f)


def merc(lat):
    return math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))


def zones(features, limits, mida):
    """Número de zona (1, 2...) de cada píxel d'una imatge en Web Mercator; 0 fora."""
    (s, w), (n, e) = limits
    surt, buit = Image.new('L', mida), Image.new('L', mida)
    for k, f in reversed(list(enumerate(features))):      # la primera, a sobre, com a calibra_gruix.py
        g = f['geometry']
        for pol in g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]:
            m = buit.copy()
            for i, anell in enumerate(pol):
                ImageDraw.Draw(m).polygon([((x - w) / (e - w) * mida[0] - .5, (merc(n) - merc(y)) / (merc(n) - merc(s)) * mida[1] - .5) for x, y in anell], fill=0 if i else 255)
            surt.paste(k + 1, mask=m)
    return np.asarray(surt)


def eixampla(m, n):
    m = m.copy()
    for _ in range(n):
        m[1:] |= m[:-1].copy()
        m[:-1] |= m[1:].copy()
        m[:, 1:] |= m[:, :-1].copy()
        m[:, :-1] |= m[:, 1:].copy()
    return m


def iguals(a, b, tol=1.5e-4):
    return bool(a) and all(abs(a[i][j] - b[i][j]) <= tol for i in (0, 1) for j in (0, 1))


def empremta(regio, m):
    """Com posa_versio de scripts/neu_regio.py."""
    capes = m.get('capes') or {}
    fs = [m['fitxer']] + sorted(m['zones'].values()) + [x for x in capes.values() if isinstance(x, str)]
    fs += [p[k] for p in capes.get('neu_parts', []) for k in ('fitxer', 'blanc') if p.get(k)]
    h = hashlib.md5(json.dumps(m.get('limits')).encode())
    for f in fs:
        with open(os.path.join(ARREL, regio, f), 'rb') as fh:
            h.update(fh.read())
    return h.hexdigest()[:10]


def signatura_punt(regio, tl):
    sys.path.insert(0, os.path.join(ARREL, 'scripts'))
    import neu_punt
    neu_punt.ARREL = os.path.join(ARREL, regio)
    tots, ara = sorted(int(t) for t in tl['temporades']), dt.date.today()
    completes = [t for t in tots if dt.date(t + 1, 6, 1) <= ara]
    acabada = tots[-1] in completes
    return neu_punt.signatura(tl, completes, None if acabada else tots[-1], None if acabada else llegeix(regio, 'dades/actual.json').get('data'))


def prova(regio):
    mal = []
    fz, act, tl = llegeix(regio, 'dades/zones.geojson')['features'], llegeix(regio, 'dades/actual.json'), llegeix(regio, 'dades/timelapse/index.json')
    punts = np.array([p for f in fz for pol in (f['geometry']['coordinates'] if f['geometry']['type'] == 'MultiPolygon' else [f['geometry']['coordinates']])
                      for anell in pol for p in anell])
    lim = [[punts[:, 1].min(), punts[:, 0].min()], [punts[:, 1].max(), punts[:, 0].max()]]
    mapa, punt = act['mapa'], llegeix(regio, 'dades/neu_punt/index.json')
    for nom, l in (('el mapa', mapa['limits']), ('els mapes setmanals', tl['limits']), ("la comparació amb l'habitual", punt['limits'])):
        if not iguals(l, lim):
            mal.append('%s: límits %s, i les zones van de %s a %s' % (nom, l, *lim))
    for nom, m in [('mapa', mapa)] + [(k, mapa[k]) for k in ('clara', 'anterior') if mapa.get(k)]:
        if m.get('v') != empremta(regio, m):
            mal.append("%s: «v» no és l'empremta de les seves imatges: els mòbils que ja les tenen no baixarien les noves" % nom)

    dins = {}

    def mira(nom, fitxer, limits, mida=None):
        with Image.open(os.path.join(ARREL, regio, fitxer)) as im:
            if mida and im.size != tuple(mida):
                mal.append('%s: fa %s i hauria de fer %s' % (nom, im.size, tuple(mida)))
                return
            pintat = np.asarray(im.convert('RGBA'))[..., 3] > 40
        clau = (str(limits), pintat.shape)
        if clau not in dins:
            dins[clau] = eixampla(zones(fz, limits, pintat.shape[::-1]) > 0, VORA)
        fora = (pintat & ~dins[clau]).sum() / max(1, pintat.sum())
        if fora > FORA:
            mal.append('%s: el %.1f %% del que hi ha pintat és fora de les zones' % (nom, 100 * fora))
    mira('mapa de neu', mapa['capes']['neu'], mapa['limits'])
    for p in mapa['capes']['neu_parts']:
        mira(p['fitxer'], p['fitxer'], p['limits'])
    if punt['signatura'] != signatura_punt(regio, tl):
        mal.append('«On falta la neu» i el calendari de cada punt no estan fets amb els mapes setmanals que hi ha ara (scripts/neu_punt.py)')
    n = 0
    for fotos in tl['temporades'].values():
        for f in fotos:
            n += 1
            mira(f['f'], f['f'], tl['limits'], tl['mida'])
            with Image.open(os.path.join(ARREL, regio, f['hd'])) as im:
                if list(im.size) != list(tl['mida_hd']):
                    mal.append('%s: fa %s i hauria de fer %s' % (f['hd'], im.size, tl['mida_hd']))
    print('%s: %d mapes setmanals, %d problemes' % (regio, n, len(mal)))
    return ['%s: %s' % (regio, x) for x in mal]


def gruix():
    """Les parròquies que porta el relleu del gruix (canal blau, 8-14) han de ser les d'ara."""
    mal, parr = [], llegeix('andorra/dades/zones.geojson')['features']
    for nom, lim in (('andorra', llegeix('andorra/dades/actual.json')['mapa']['limits']), ('1000', None), ('2000', None)):
        lim = lim or llegeix('dades/cota/hipsometria.json')['limits']
        with Image.open(os.path.join(ARREL, 'dades/gruix/relleu_%s.webp' % nom)) as im:
            b = np.asarray(im.convert('RGB'))[..., 2].astype(int)
        z = zones(parr, lim, b.shape[::-1]).astype(int)
        dif = ((np.where(b >= 8, b - 7, 0) != z) & ((b == 0) | (b >= 8))).sum() / (z > 0).sum()
        if dif > 0.01:
            mal.append("gruix, relleu_%s.webp: el %.1f %% d'Andorra no és on toca (python qualitat/gruix/calibra_gruix.py)" % (nom, 100 * dif))
    print('gruix: %d problemes' % len(mal))
    return mal


if __name__ == '__main__':
    tot = [x for r in (sys.argv[1:] or REGIONS) for x in prova(r)] + gruix()
    for x in tot[:25]:
        print('::error::' + x)
    sys.exit(1 if tot else 0)
