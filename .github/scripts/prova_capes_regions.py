#!/usr/bin/env python3
"""Totes les capes de cada regió han d'estar fetes amb els límits d'ara (<regió>/dades/zones.geojson), no amb uns d'anteriors.

    python .github/scripts/prova_capes_regions.py [regió ...]      (numpy i Pillow)

El 23-12-2026, després de canviar els límits, els mapes setmanals i el gruix d'Andorra continuaven fets amb els antics i sortien
desplaçats fins a 1 km, i els mòbils que ja tenien la neu de l'Aragó i de França desada ensenyaven la vella dins dels límits nous,
perquè la imatge nova tenia la mateixa adreça. Es comprova, a cada regió:
  - que el mapa, els fotogrames, la comparació amb l'habitual i les zones tenen els mateixos límits;
  - que cap imatge no té neu ni núvol fora de les zones, i que les zones arriben a totes les vores de la imatge;
  - que les classes de cada dia (timelapse/dies), d'on surten els mapes setmanals, són a la mateixa graella que ells (el 30-12-2026, les
    de l'Aragó eren d'abans del canvi de límits: les setmanes del 20 i del 27 tenien la neu fins a 600 m fora de lloc i 591 km² en lloc de 610);
  - que «On falta la neu» i el calendari de cada punt surten dels mapes setmanals d'ara;
  - que els km² dels mapes setmanals només compten el terreny que s'analitza (fins al 30-12-2026, de Luchon a Navarra sumaven neu de sota
    de 1.000 m: 3.894 km² el 26-2-2023, més que tot el terreny analitzat);
  - que «On falta la neu» no compta com a vist el terreny que la imatge no veia (el 30-12-2026, 145 km² al Coserans, tapat al 81 %);
  - que els mapes d'«Abans i ara» diuen l'amplada: sense, el mòbil baixa la imatge gran (Andorra, 880 kB en lloc de 230);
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


def altituds(limits, mida):
    """Altitud (m) de cada píxel d'una imatge en Web Mercator, amb les peces de 30 m de dades/relleu/; 0 on no n'hi ha cap."""
    (s, w), (n, e) = limits
    y = merc(n) - (merc(n) - merc(s)) * (np.arange(mida[1]) + .5) / mida[1]
    lat, lon = np.degrees(2 * np.arctan(np.exp(y)) - np.pi / 2), w + (e - w) * (np.arange(mida[0]) + .5) / mida[0]
    surt = np.zeros(mida[::-1], int)
    for carpeta in ('', 'regions', 'oest'):
        g = llegeix('dades/relleu', carpeta, 'index.json')
        fila, col, peca = np.floor((g['nord'] - lat) / g['pas_lat']).astype(int), np.floor((lon - g['oest']) / g['pas_lon']).astype(int), g['peca']
        for clau in g['peces']:
            a, b = map(int, clau.split('_'))
            fs, cs = np.flatnonzero(fila // peca == a), np.flatnonzero(col // peca == b)
            if not len(fs) or not len(cs):
                continue
            with Image.open(os.path.join(ARREL, 'dades/relleu', carpeta, 'r_%s.webp' % clau)) as im:
                p = np.asarray(im.convert('RGB')).astype(int)
            fs, cs = fs[fila[fs] - a * peca < p.shape[0]], cs[col[cs] - b * peca < p.shape[1]]
            z = p[np.ix_(fila[fs] - a * peca, col[cs] - b * peca)]
            q = np.ix_(fs, cs)
            surt[q] = np.where(surt[q] > 0, surt[q], z[..., 0] * 256 + z[..., 1])
    return surt


def prova_km2(regio, fz, act, tl, punt):
    """Els km² dels mapes setmanals i de «On falta la neu», tornats a comptar sobre les imatges amb un altre relleu."""
    import neu_punt
    mal, mida, lim = [], tuple(tl['mida_hd']), tl['limits']
    area = neu_punt.area_fila_km2(lim, mida)[:, None]
    rang = (zones(fz, lim, mida) > 0) & (altituds(lim, mida) > llegeix(regio, 'dades/serie.json')['parametres']['cota_min'])

    def classes(f):
        return neu_punt.classes_png(os.path.join(ARREL, regio, f), mida)
    setmanes = [f for fotos in tl['temporades'].values() for f in fotos if not f.get('ara')]
    for f in (max(setmanes, key=lambda f: f['neu_ha']), max(setmanes, key=lambda f: f['d'])):     # la més nevada i l'última
        km2 = float((area * (rang & (classes(f['hd']) == neu_punt.NEU))).sum())
        if abs(f['neu_ha'] / 100 - km2) > max(5, 0.02 * km2):
            mal.append('mapa setmanal del %s: diu %.0f km² i al terreny que s\'analitza n\'hi ha %.0f' % (f['d'], f['neu_ha'] / 100, km2))
    an, dia = punt.get('anomalia'), 'dades/timelapse/dies/%s.png' % act['data']
    if an and an['data'] == act['data'] and os.path.exists(os.path.join(ARREL, regio, dia)):
        tapat = float((area * ((zones(fz, lim, mida) > 0) & (classes(dia) == neu_punt.NV))).sum())
        if abs(an['km2']["Tota l'àrea"]['no_vist'] - tapat) > max(5, 0.02 * tapat):
            mal.append('«On falta la neu»: diu que no es veuen %.0f km² i la imatge del %s no en veia %.0f' % (an['km2']["Tota l'àrea"]['no_vist'], an['data'], tapat))
        # La neu que compara ha de ser la mateixa que diu la xifra gran (el 30-12-2026 n'hi sortia fins a un 10 % de més, pels empats en reduir la imatge)
        compta, imatge = an['km2']["Tota l'àrea"]['neu_avui'], act['zones']["Tota l'àrea"]['neu_obs_ha'] / 100
        if abs(compta - imatge) > max(5, 0.01 * imatge):
            mal.append('«On falta la neu»: compara %.0f km² de neu i la imatge del %s en veu %.0f' % (compta, an['data'], imatge))
    return mal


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
        if not m.get('px') and os.path.exists(os.path.join(ARREL, regio, m['fitxer'].replace('.jpg', '_m.jpg'))):
            mal.append('%s: hi falta «px», i el mòbil baixaria la imatge gran' % nom)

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
    dies = os.path.join(ARREL, regio, 'dades/timelapse/dies')
    for f in sorted(os.listdir(dies)) if os.path.isdir(dies) else []:
        mira('classes del ' + f[:-4], 'dades/timelapse/dies/' + f, tl['limits'], tl['mida_hd'])
    mira('mapa de neu', mapa['capes']['neu'], mapa['limits'])
    for p in mapa['capes']['neu_parts']:
        mira(p['fitxer'], p['fitxer'], p['limits'])
    if punt['signatura'] != signatura_punt(regio, tl):
        mal.append('«On falta la neu» i el calendari de cada punt no estan fets amb els mapes setmanals que hi ha ara (scripts/neu_punt.py)')
    mal += prova_km2(regio, fz, act, tl, punt)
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
