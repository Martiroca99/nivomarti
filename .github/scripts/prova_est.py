#!/usr/bin/env python3
"""Les zones de l'est amb una imatge més nova (scripts/est.py): regles i coherència del bloc «est» de dades/actual.json.

1. Quines zones entren: dins la passada, no gaire tapades i, al nord del Cadí de novembre a gener, sense neu dubtosa a baix.
2. Si hi ha bloc: més nou que la imatge de tota l'àrea, fitxers al seu lloc, i el mapa només canvia dins d'aquestes zones.
"""
import json
import os
import re
import sys

ARREL = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.join(ARREL, 'scripts'))
import est  # noqa: E402

mal = []


def cal(cond, text):
    if not cond:
        mal.append(text)


# 1. Regles
A, B, C = 'Ter - Freser', 'Aran', est.CADI
resum = lambda tapat: lambda files, tria, perfil: {'pct_sense_dades': tapat}   # noqa: E731
files = lambda neu: [{'zona': 3, 'franja': 2, 'obs': 1000, 'neu': neu}]        # noqa: E731
dins = {A: 1, B: 0.08, C: 1}
prova = lambda data, tapat=0, neu=0: sorted(est.zones_bones(files(neu), [A, B, C], dins, data, resum(tapat))[0])   # noqa: E731
cal(prova('2026-12-24') == sorted([A, C]), 'una zona fora de la passada no pot entrar')
cal(prova('2026-12-14', neu=150) == [A], 'neu a baix al Cadí el desembre: s\'ha de quedar amb la imatge d\'abans')
cal(prova('2027-02-20', neu=150) == sorted([A, C]), 'la condició del Cadí només és de novembre a gener')
cal(prova('2026-12-24', tapat=51) == [], 'una zona més de mig tapada no pot entrar')
cal(est.candidats({'data': '2026-12-15', 'parcials': ['2026-12-14', '2026-12-22', '2026-12-24']}) == ['2026-12-24', '2026-12-22'], 'candidats')
cal(est.candidats({'data': '2026-12-27', 'parcials': ['2026-12-24']}) == [], 'una imatge sencera més nova ha de treure el bloc')

# 2. Dades
actual = json.load(open(est.F_ACTUAL, encoding='utf-8'))
e = actual.get('est')
if e:
    cal(e['data'] > actual['data'] and e['data'] in actual['parcials'], 'la data ha de ser la d\'una imatge parcial més nova que la sencera')
    cal(e['data'] == e['mapa']['data'] and set(e['zones']) < set(actual['zones']), 'data o zones')
    cal("Tota l'àrea" not in e['zones'], 'el total no es toca')
    for n, z in e['zones'].items():
        cal(z['pct_sense_dades'] <= est.MAX_TAPAT and z.get('perfil'), n + ': massa tapada o sense perfil')
    c, b = e['mapa']['capes'], actual['mapa']['capes']
    noms = [c['neu'], c.get('neu_blanc'), c.get('neu_lluny'), c.get('neu_lluny_blau')] + [p['fitxer'] for p in c.get('lluny_parts', [])] + [p[k] for p in c['neu_parts'] for k in ('fitxer', 'blanc') if p.get(k)]
    for f in filter(None, noms):
        cal(os.path.exists(os.path.join(ARREL, f)), 'falta ' + f)
    cal(e['mapa']['limits'] == actual['mapa']['limits'] and len(c['neu_parts']) == len(b['neu_parts']), 'límits o trossos diferents del mapa sencer')
    if not mal:
        import numpy as np
        from PIL import Image, ImageDraw
        obre = lambda f: np.asarray(Image.open(os.path.join(ARREL, f)).convert('RGBA'))   # noqa: E731
        x, y = obre(c['neu']), obre(b['neu'])
        import math
        merc = lambda la: math.log(math.tan(math.pi / 4 + math.radians(la) / 2))          # noqa: E731
        (s, w), (n, o) = e['mapa']['limits']
        H, W = x.shape[:2]
        M = Image.new('L', (W, H))
        D = ImageDraw.Draw(M)
        for f in json.load(open(os.path.join(ARREL, 'dades', 'zones.geojson'), encoding='utf-8'))['features']:
            if f['properties']['nom'] in e['zones']:
                g = f['geometry']
                for pol in g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]:
                    D.polygon([((p[0] - w) / (o - w) * W, (merc(n) - merc(p[1])) / (merc(n) - merc(s)) * H) for p in pol[0]], fill=1, outline=1)
        m = np.asarray(M).astype(bool)
        for _ in range(3):                                                                  # marge de 3 píxels a la vora
            m = m | np.roll(m, 1, 0) | np.roll(m, -1, 0) | np.roll(m, 1, 1) | np.roll(m, -1, 1)
        dif = ((x != y).any(-1) & ((x[..., 3] > 0) | (y[..., 3] > 0)))
        cal(dif.any(), 'el mapa no ha canviat')
        cal(not (dif & ~m).any(), 'el mapa canvia fora de les zones noves: %d píxels' % (dif & ~m).sum())

# 3. Llocs (scripts/llocs.py): els fitxers públics, amb la imatge de tota l'àrea; a «est», només llocs de les zones noves, i la pàgina
# de cada un diu la mateixa xifra i la mateixa data. Si l'est s'acaba de calcular, les pàgines encara són d'abans: no es mira.
ll = json.load(open(os.path.join(ARREL, 'dades', 'llocs.json'), encoding='utf-8'))
le = ll.get('est')
if e and le and le['data'] == e['data'] and ll['data'] == actual['data']:
    for k in ('cims', 'estacions', 'refugis', 'rutes'):
        cal(not any(c.get('data') for c in ll[k].values()), k + ': el nivell principal ha de ser tot de la mateixa imatge')
        for i, c in le[k].items():
            b = ll[k][i]
            zz = b.get('zones') or [b['zona']]
            cal(all(z in e['zones'] for z in zz), '%s/%s: no és tot a les zones noves' % (k, i))
            pag = open(os.path.join(ARREL, k, i + '.html'), encoding='utf-8').read()
            cal(c['data'] == e['data'] and '%d de desembre' % int(e['data'][8:]) in pag if e['data'][5:7] == '12' else True, '%s/%s: la pàgina no diu la data' % (k, i))
            pct = c.get('pct', b.get('pct'))
            cal(pct is None or re.search(r'\b%d(\s|&nbsp;|<[^>]*>)*%%' % pct, pag), '%s/%s: la pàgina no diu %s %%' % (k, i, pct))
    # La foto de cada cim (scripts/foto_cims.py) no pot ser més nova que la imatge de les seves xifres
    for i, g in json.load(open(os.path.join(ARREL, 'dades', 'cims_foto.json'), encoding='utf-8')).items():
        cal(i not in ll['cims'] or not g.get('data') or g['data'] <= (le['cims'].get(i) or {}).get('data', ll['data']), i + ': la foto és més nova que les xifres')
if mal:
    print('MALAMENT:\n- ' + '\n- '.join(mal))
    sys.exit(1)
print('Zones de l\'est: ' + ('imatge del %s a %s' % (e['data'], ', '.join(e['zones'])) if e else 'cap imatge parcial més nova') + ' · tot quadra')
