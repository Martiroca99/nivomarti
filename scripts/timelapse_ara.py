#!/usr/bin/env python3
"""
Afegeix al timelapse de la temporada un darrer fotograma amb la darrera imatge (la mateixa del mapa del dia,
de la targeta i del comparador «Abans i ara»), sense tornar a cridar Earth Engine.

Els fotogrames setmanals (scripts/timelapse_neu.py) són de diumenge i es calculen els dilluns: entre setmana,
l'últim fotograma pot ser de fins a 8 dies abans que la darrera imatge i, si mentrestant ha nevat o s'ha fos,
no s'assemblen. Aquest script fa el fotograma «ara» a partir de la capa de neu del mapa interactiu
(dades/mapa_neu_capa.png, mateixos límits i projecció que el timelapse) reduïda a la mida dels fotogrames.
On la darrera imatge no veu el terra (núvols), es conserva el que mostrava l'últim fotograma setmanal,
com fa el timelapse amb l'última observació clara.

A més, cada imatge clara (>= 90 % visible, el mateix llindar que la crònica) es guarda com a fotograma propi a
dades/timelapse/AAAA/img_<data>.png i a dades/timelapse/imatges.json, i no s'esborra: és el mapa animat de la
crònica setmanal (cronica.js), que així té cada imatge de la setmana i no només els fotogrames de diumenge.

Quan les zones de l'est tenen una imatge més nova que la de tot el Pirineu (actual.est, scripts/est.py), el seu mapa compost es
guarda igual (est_<data>.png) a la llista «est» del mateix índex, amb la data de la imatge de base. Va a part perquè no és cap
imatge de tot el Pirineu: qui llegeix «imatges» (neu3d.js, vist.py, informe_mensual.py) no l'ha de comptar.

Ús: python scripts/timelapse_ara.py      (després de scripts/actualitza_neu.py i de scripts/timelapse_neu.py)
    python scripts/timelapse_ara.py --anterior   (un sol cop: recupera també la imatge «anterior» del comparador
                                                  «Abans i ara» a partir del seu JPG; vegeu imatge_de_jpg)
"""
import datetime as dt
import glob
import json
import os
import sys

from PIL import Image

import omple

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIR = os.path.join(ARREL, 'dades', 'timelapse')
F_INDEX = os.path.join(DIR, 'index.json')
F_ACTUAL = os.path.join(ARREL, 'dades', 'actual.json')
F_IMATGES = os.path.join(DIR, 'imatges.json')
F_SERIE = os.path.join(ARREL, 'dades', 'serie.json')
VISIBLE_MIN = 90      # % visible perquè una imatge es guardi (el mateix que scripts/cronica.py)
ESCALA_IMG = 2        # els fotogrames d'imatge (crònica) es desen al doble de la mida dels setmanals: nítids a pantalla HD
NEU = (29, 78, 216)           # blau de neu (1d4ed8), el mateix a la capa del mapa i al timelapse
DUBTE = (250, 204, 21)        # groc de «sense cap imatge clara» (facc15)
TOT = "Tota l'àrea"


def llegeix(fitxer):
    try:
        with open(fitxer, encoding='utf-8') as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def temporada(data):
    d = dt.date.fromisoformat(data)
    return d.year if d.month >= 10 else d.year - 1


def mascares(capa, mida):
    """Fracció de cada píxel del fotograma coberta per neu i per «no vist» a la capa del mapa (3x més gran)."""
    rgba = omple.sense_omple(capa).convert('RGBA')     # la neu d'un altre dia (parcials_regio.py) no és d'aquesta imatge
    px = rgba.get_flattened_data() if hasattr(rgba, 'get_flattened_data') else rgba.getdata()
    neu, dubte = [], []
    for r, g, b, a in px:
        neu.append(255 if a > 127 and (r, g, b) == NEU else 0)
        dubte.append(255 if a > 0 and (r, g, b) == DUBTE else 0)
    m_neu, m_dubte = Image.new('L', rgba.size), Image.new('L', rgba.size)
    m_neu.putdata(neu)
    m_dubte.putdata(dubte)
    return m_neu.resize(mida, Image.BOX), m_dubte.resize(mida, Image.BOX)


def fotograma(capa, anterior, mida):
    """Imatge RGBA del fotograma: neu on la darrera imatge en veu; on no veu res, el fotograma setmanal anterior."""
    m_neu, m_dubte = mascares(capa, mida)
    prev = anterior.convert('RGBA').resize(mida, Image.NEAREST) if anterior is not None else None
    sortida = Image.new('RGBA', mida, (0, 0, 0, 0))
    n, d = m_neu.load(), m_dubte.load()
    o = sortida.load()
    p = prev.load() if prev is not None else None
    w, h = mida
    for y in range(h):
        for x in range(w):
            if n[x, y] >= 128:
                o[x, y] = NEU + (255,)
            elif d[x, y] >= 128 and p is not None:
                o[x, y] = p[x, y]
            elif d[x, y] >= 128:
                o[x, y] = DUBTE + (140,)
    return sortida


def desa_paleta(im, ruta):
    colors = [c for _, c in (im.getcolors(256) or [])]
    if not colors:
        im.save(ruta, format='PNG', optimize=True)
        return
    idx = {c: i for i, c in enumerate(colors)}
    pal = Image.new('P', im.size)
    px = im.get_flattened_data() if hasattr(im, 'get_flattened_data') else im.getdata()
    pal.putdata([idx[c] for c in px])
    pal.putpalette([v for c in colors for v in c[:3]])
    pal.save(ruta, format='PNG', optimize=True, transparency=bytes(c[3] for c in colors))


def imatge_de_jpg(f_jpg, limits, mida, zones):
    """Màscares de neu i de «no vist» a la mida del fotograma a partir del mapa en color real d'«Abans i ara»
    (dades/mapa_anterior.jpg: Sentinel-2 amb la neu en cian 22d3ee al 55 %, els núvols en groc i fora de l'àmbit
    enfosquit; EPSG:4326 amb els mateixos límits). Només per recuperar un dia que ja no té capa de neu.
    Provat amb el 7 de desembre de 2026, que té les dues coses: 3 % més superfície que la capa i un 74 % de
    coincidència píxel a píxel (les diferències són a les vores de les clapes, d'un píxel)."""
    import math
    rgb = Image.open(f_jpg).convert('RGB')
    w, h = rgb.size
    px = rgb.load()
    # El cian de la neu té G i B molt per sobre de R; el blau clar de les clapes (93c5fd) no tant de G
    neu = Image.new('L', (w, h)); dub = Image.new('L', (w, h))
    n, d = neu.load(), dub.load()
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            if g - r > 50 and b - r > 35:
                n[x, y] = 255
            elif r - b > 60 and g - b > 40 and r > 140:
                d[x, y] = 255
    # De lat/lon (files iguals en latitud) a Mercator (files iguals en y de Mercator), com els fotogrames
    W, H = mida
    merc = lambda lat: math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))
    (lat0, lon0), (lat1, lon1) = limits
    y0, y1 = merc(lat0), merc(lat1)
    files = []
    for j in range(H):
        lat = math.degrees(2 * math.atan(math.exp(y1 - (y1 - y0) * (j + .5) / H)) - math.pi / 2)
        files.append(min(h - 1, max(0, int((lat1 - lat) / (lat1 - lat0) * h))))
    def a_merc(m):
        m = m.resize((W, h), Image.BOX)
        out = Image.new('L', (W, H))
        for j, fi in enumerate(files):
            out.paste(m.crop((0, fi, W, fi + 1)), (0, j))
        return out
    m_neu, m_dub = a_merc(neu), a_merc(dub)
    # Només dins de les zones (fora, el mapa no compta la neu)
    from PIL import ImageDraw
    dins = Image.new('L', (W, H), 0)
    dib = ImageDraw.Draw(dins)
    for f in zones.get('features', []):
        g = f.get('geometry') or {}
        polis = g.get('coordinates', []) if g.get('type') == 'MultiPolygon' else [g.get('coordinates', [])]
        for poli in polis:
            if poli:
                dib.polygon([((c[0] - lon0) / (lon1 - lon0) * W, (y1 - merc(c[1])) / (y1 - y0) * H) for c in poli[0]], fill=255)
    zero = Image.new('L', (W, H), 0)
    return Image.composite(m_neu, zero, dins), Image.composite(m_dub, zero, dins)


def fotograma_mascares(m_neu, m_dubte, anterior, mida):
    """Com fotograma(), amb les màscares ja fetes."""
    prev = anterior.convert('RGBA').resize(mida, Image.NEAREST) if anterior is not None else None
    sortida = Image.new('RGBA', mida, (0, 0, 0, 0))
    n, d, o = m_neu.load(), m_dubte.load(), sortida.load()
    p = prev.load() if prev is not None else None
    for y in range(mida[1]):
        for x in range(mida[0]):
            if n[x, y] >= 128:
                o[x, y] = NEU + (255,)
            elif d[x, y] >= 128 and p is not None:
                o[x, y] = p[x, y]
    return sortida


def guarda_imatge(imatges, data, im, neu_ha, vist, font):
    """Desa el fotograma d'una imatge clara (img_<data>.png) i l'apunta a imatges.json."""
    rel = 'dades/timelapse/%s/img_%s.png' % (temporada(data), data)
    os.makedirs(os.path.dirname(os.path.join(ARREL, rel)), exist_ok=True)
    desa_paleta(im, os.path.join(ARREL, rel))
    llista = [e for e in imatges.get('imatges', []) if e.get('d') != data]
    llista.append({'d': data, 'f': rel, 'neu_ha': neu_ha, 'vist': vist, 'font': font})
    imatges['imatges'] = sorted(llista, key=lambda e: e['d'])
    print('Fotograma de la imatge del %s guardat per a la crònica (%s ha de neu).' % (data, neu_ha))


def guarda_est(imatges, actual, mida):
    """El mapa de tot el Pirineu amb l'est de la seva imatge més nova (dades/est/, scripts/est.py), com a fotograma de la crònica.
    On l'est és tapat pels núvols es conserva el que mostrava la imatge de base, com a tots els fotogrames."""
    est = actual.get('est') or {}
    f_capa = os.path.join(ARREL, ((est.get('mapa') or {}).get('capes') or {}).get('neu') or '')
    base = next((e for e in imatges.get('imatges', []) if e.get('d') == actual.get('data')), None)
    if not est.get('data') or not base or not est['data'] > base['d'] or not os.path.isfile(f_capa):
        return
    rel = 'dades/timelapse/%s/est_%s.png' % (temporada(est['data']), est['data'])
    im = fotograma(Image.open(f_capa), Image.open(os.path.join(ARREL, base['f'])), mida)
    desa_paleta(im, os.path.join(ARREL, rel))
    llista = [e for e in imatges.get('est', []) if e.get('d') != est['data']]
    llista.append({'d': est['data'], 'f': rel, 'base': base['d']})
    imatges['est'] = sorted(llista, key=lambda e: e['d'])
    print("Fotograma de l'est del %s guardat per a la crònica (la resta, del %s)." % (est['data'], base['d']))


def anterior_de(fotos, data):
    """L'últim fotograma (setmanal o d'imatge) d'abans d'aquest dia, per omplir-hi els núvols."""
    abans = [f for f in fotos if f['d'] < data and not f.get('ara')]
    f = os.path.join(ARREL, abans[-1]['f']) if abans else ''
    return Image.open(f) if f and os.path.exists(f) else None


def mateixos_limits(a, b, tol=1e-6):
    try:
        return all(abs(a[i][j] - b[i][j]) < tol for i in range(2) for j in range(2))
    except (TypeError, IndexError):
        return False


def recupera_anterior(idx, imatges, mapa):
    """La imatge «anterior» d'«Abans i ara» (dades/mapa_anterior.jpg) com a fotograma propi, si és clara i encara no hi és."""
    ant = mapa.get('anterior') or {}
    data, f_jpg = ant.get('data'), os.path.join(ARREL, ant.get('fitxer') or '')
    if not data or not os.path.exists(f_jpg) or any(e.get('d') == data for e in imatges.get('imatges', [])):
        return
    serie = llegeix(F_SERIE) or {}
    dia = next((d for d in serie.get('dies', []) if d.get('data') == data), None)
    zona = ((dia or {}).get('zones') or {}).get(TOT) or {}
    vis = (dia or {}).get('visible')
    if not isinstance(vis, (int, float)) or vis < VISIBLE_MIN:
        return
    mida = (idx['mida'][0] * ESCALA_IMG, idx['mida'][1] * ESCALA_IMG)
    zones = llegeix(os.path.join(ARREL, 'dades', 'zones.geojson')) or {}
    m_neu, m_dub = imatge_de_jpg(f_jpg, idx['limits'], mida, zones)
    fotos = sorted(idx['temporades'].get(str(temporada(data)), []) + imatges.get('imatges', []), key=lambda f: f['d'])
    im = fotograma_mascares(m_neu, m_dub, anterior_de(fotos, data), mida)
    guarda_imatge(imatges, data, im, zona.get('neu_est_ha', zona.get('neu_obs_ha')), round(vis / 100, 3), 'jpg')


def main():
    idx = llegeix(F_INDEX)
    actual = llegeix(F_ACTUAL)
    if not idx or not actual:
        print('Falta dades/timelapse/index.json o dades/actual.json: res a fer.')
        return 0
    if actual.get('origen') == 'reserva':       # no és del càlcul habitual: la temporada no l'ha de recordar
        print('Càlcul de reserva: el timelapse es queda com està.')
        return 0
    mapa = actual.get('mapa') or {}
    data = mapa.get('data') or actual.get('data')
    f_capa = (mapa.get('capes') or {}).get('neu')
    any_ = str(temporada(data)) if data else None

    # Es treu el fotograma «ara» que hi hagués (es torna a fer a sota si encara cal)
    for clau, fotos in idx.get('temporades', {}).items():
        idx['temporades'][clau] = [f for f in fotos if not f.get('ara')]
        for f in idx['temporades'][clau]:
            f.pop('amaga', None)
    vells = set(glob.glob(os.path.join(DIR, '*', 'ara_*.png')))

    fotos = idx.get('temporades', {}).get(any_) or []
    imatges = llegeix(F_IMATGES) or {'v': 1, 'mida': idx.get('mida'), 'imatges': []}
    imatges['mida'] = idx.get('mida')
    motiu = None
    if not data or not f_capa or not os.path.exists(os.path.join(ARREL, f_capa)):
        motiu = 'no hi ha capa de neu del mapa'
    elif not fotos:
        motiu = 'encara no hi ha fotogrames setmanals d\'aquesta temporada'
    elif not mateixos_limits(mapa.get('limits'), idx.get('limits')):
        motiu = 'la capa del mapa i el timelapse no tenen els mateixos límits'

    if motiu is None:
        mida = tuple(idx['mida'])
        # Perquè el timelapse acabi sempre amb la mateixa imatge que la targeta i «Abans i ara», els fotogrames
        # setmanals del mateix dia o posteriors a la darrera imatge no es mostren (tornen quan hi ha imatge nova).
        for f in fotos:
            if f['d'] >= data:
                f['amaga'] = True
        abans = [f for f in fotos if not f.get('amaga')]
        f_ant = os.path.join(ARREL, abans[-1]['f']) if abans else ''
        anterior = Image.open(f_ant) if f_ant and os.path.exists(f_ant) else None
        im = fotograma(Image.open(os.path.join(ARREL, f_capa)), anterior, mida)
        rel = 'dades/timelapse/%s/ara_%s.png' % (any_, data)
        desa_paleta(im, os.path.join(ARREL, rel))
        vells.discard(os.path.join(ARREL, rel))
        zona = (actual.get('zones') or {}).get(TOT) or {}
        vis = actual.get('visible')
        nou = {'d': data, 'f': rel, 'm': actual.get('m'), 'ara': True,
               'neu_ha': zona.get('neu_est_ha', zona.get('neu_obs_ha')),
               'vist': round(vis / 100, 3) if isinstance(vis, (int, float)) else None}
        if idx.get('mida_hd'):      # versió HD per a l'ordinador (la de l'última setmana com a fons dels forats de núvol)
            f_ant_hd = os.path.join(ARREL, abans[-1].get('hd') or '') if abans and abans[-1].get('hd') else ''
            ant_hd = Image.open(f_ant_hd) if f_ant_hd and os.path.exists(f_ant_hd) else anterior
            rel_hd = 'dades/timelapse/%s/ara_%s_hd.png' % (any_, data)
            desa_paleta(fotograma(Image.open(os.path.join(ARREL, f_capa)), ant_hd, tuple(idx['mida_hd'])), os.path.join(ARREL, rel_hd))
            vells.discard(os.path.join(ARREL, rel_hd))
            nou['hd'] = rel_hd
        fotos.append(nou)
        idx['temporades'][any_] = sorted(fotos, key=lambda f: (f['d'], bool(f.get('ara'))))
        print('Fotograma «ara» del timelapse: %s · neu %s ha.' % (data, fotos[-1]['neu_ha']))
        if isinstance(vis, (int, float)) and vis >= VISIBLE_MIN:
            gran = (mida[0] * ESCALA_IMG, mida[1] * ESCALA_IMG)
            im_gran = fotograma(Image.open(os.path.join(ARREL, f_capa)), anterior, gran)
            guarda_imatge(imatges, data, im_gran, fotos[-1]['neu_ha'], fotos[-1]['vist'], 'capa')
            guarda_est(imatges, actual, gran)
    else:
        print('Sense fotograma «ara»: %s.' % motiu)

    if motiu is None and '--anterior' in sys.argv:
        recupera_anterior(idx, imatges, mapa)

    for f in vells:
        os.remove(f)
    if imatges.get('imatges'):
        with open(F_IMATGES, 'w', encoding='utf-8') as f:
            json.dump(imatges, f, ensure_ascii=False, separators=(',', ':'))
    with open(F_INDEX, 'w', encoding='utf-8') as f:
        json.dump(idx, f, ensure_ascii=False, separators=(',', ':'))
    return 0


if __name__ == '__main__':
    sys.exit(main())
