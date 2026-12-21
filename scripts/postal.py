"""Postal del dia: la imatge Sentinel-2 en color real (10 m) d'un cim nevat, de fons a la portada d'entrada.

Es fa una sola vegada per imatge nova, dins l'actualització diària (scripts/actualitza_neu.py):
  1. tria_cim()   en local, sense Earth Engine: de la llista de cims del web (muntanya.js, els que tenen pàgina),
                  el que té més neu al voltant a la imatge d'avui, sense núvols i amb el dia ben cobert
                  (dades/mapa_neu_capa.png i dades/mapa_rgb.jpg). Si en surten diversos de bons, es va canviant
                  de cim d'una imatge a l'altra (dades/postal.json guarda els darrers).
  2. regio()      el rectangle que es demana a l'Earth Engine: 32 x 24 km a 10 m (3200 x 2400 px), amb el cim
                  centrat de costat i al 40 % de dalt, perquè al mòbil quedi per sobre del títol.
  3. desa()       en local: corba de to suau per a la neu (no la crema) i les ombres d'hivern, i tres WebP:
                    dades/postal_alta.webp   1200 x 2000, vertical (mòbil), el cim al 30 % de dalt (també les altres dues)
                    dades/postal_ampla.webp  2000 x 1125 (ordinador)
                    dades/postal_gran.webp   3200 x 1800 (pantalles grans o d'alta densitat)
  4. arxiva()     la galeria de postals (postals.html) en guarda una còpia per sempre, més petita:
                    img/postals/AAAA-MM-DD.webp       1600 x 900 (la mateixa franja 16:9 que postal_gran)
                    img/postals/AAAA-MM-DD_hd.webp    3200 x 1800 (visor a pantalla completa; camp h)
                    img/postals/AAAA-MM-DD_p.webp      960 x 540 (miniatura de la graella)
                  i la llista dades/postals.json (la més nova primer). Uns 1,1 MB per postal: ~45 MB per temporada.

Les dades que arriben de l'Earth Engine són reflectància x 10000 codificada en 8 bits amb gamma 2,2
(visualize min 0, max 12000, gamma 2.2): així les ombres tenen prou nivells i la neu no se satura.
"""
import json
import math
import os

try:
    from PIL import Image, ImageEnhance
except ImportError:     # pragma: no cover
    Image = None

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
F_HISTORIAL = os.path.join(ARREL, 'dades', 'postal.json')
VERSIO = 2                           # canviar-la fa refer la postal de la imatge actual (una miniatura més)

# Mida de la finestra que es demana (km) i on hi queda el cim
AMPLE_KM, ALT_KM, CIM_DALT = 32.0, 24.0, 0.40
PX = 3200, 2400                      # 10 m per píxel, la resolució nativa de les bandes B2, B3 i B4
VIS = {'min': 0, 'max': 12000, 'gamma': 2.2}
F_ARXIU = os.path.join(ARREL, 'dades', 'postals.json')
DIR_ARXIU = 'img/postals'           # fora de dades/: noms que no canvien mai (el sw.js les desa com a estàtiques)
ARXIU_PX, MINI_PX = (1600, 900), (960, 540)   # miniatura nítida a pantalles HD (la graella la mostra a ~410 px)
HD_PX = (3200, 1800)                 # la franja sencera a 10 m per píxel: el visor a pantalla completa la fa servir per ampliar
SORTIDES = {'alta': 'dades/postal_alta.webp', 'ampla': 'dades/postal_ampla.webp', 'gran': 'dades/postal_gran.webp'}

# Regles de tria (finestra vertical que es veu al mòbil, 12 x 20 km)
MAX_SENSE_IMATGE = 0.01              # part de la finestra sense imatge aquell dia (fora de la passada del satèl·lit)
MAX_DUBTE = 0.08                     # part de la finestra dins l'àmbit amb núvol o neu dubtosa
MIN_NEU = 0.10                       # neu mínima (neu + mitja clapa) dins l'àmbit perquè valgui la pena
REPETIT = 0.6                        # un cim que ha sortit a les 3 darreres postals compta un 60 %


def _merc_y(lat):
    return math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))


def km_a_graus(lat, dx_km, dy_km):
    return dx_km / (111.320 * math.cos(math.radians(lat))), dy_km / 110.574


def regio(cim):
    """[oest, sud, est, nord] en graus de la finestra de la postal."""
    dlon, dlat = km_a_graus(cim['lat'], AMPLE_KM / 2, ALT_KM)
    return [cim['lon'] - dlon, cim['lat'] - dlat * (1 - CIM_DALT), cim['lon'] + dlon, cim['lat'] + dlat * CIM_DALT]


def cims_web(arrel=ARREL):
    """Cims de muntanya.js (la llista de tot el web) que tenen pàgina pròpia a cims/."""
    import re
    src = open(os.path.join(arrel, 'muntanya.js'), encoding='utf-8').read()
    bloc = src[src.index('var LLOCS = ['):src.index('].map(function (l)')]
    out = []
    for m in re.finditer(r"\['([\w-]+)', (\"[^\"]*\"|'(?:[^'\\]|\\.)*'), 'cim', ([\d.]+), ([\d.]+), (\d+), '\w'\]", bloc):
        if os.path.exists(os.path.join(arrel, 'cims', m.group(1) + '.html')):
            out.append({'id': m.group(1), 'nom': m.group(2)[1:-1].replace("\\'", "'"),
                        'lat': float(m.group(3)), 'lon': float(m.group(4)), 'alt': int(m.group(5))})
    return out


def _classe(p):
    """Classe d'un píxel de dades/mapa_neu_capa.png (mateixos colors que llocs.py)."""
    r, g, b, a = p
    if a <= 40:
        return None                  # fora de l'àmbit o sense neu
    if b > r + 40:
        return 'neu' if r < 100 else 'clapes'
    if r > 150 and g > 120 and b < 140:
        return 'dubte'
    return None


def puntua(cim, rgb, capa, dins, limits):
    """Mesures de la finestra vertical del mòbil al voltant del cim: (neu, dubte, sense imatge)."""
    (s, w), (n, e) = limits
    W, H = rgb.size
    y0, y1 = _merc_y(n), _merc_y(s)
    dlon, dlat = km_a_graus(cim['lat'], 6.0, 20.0)
    oest, est = cim['lon'] - dlon, cim['lon'] + dlon
    nord, sud = cim['lat'] + dlat * 0.3, cim['lat'] - dlat * 0.7
    X0, X1 = int((oest - w) / (e - w) * W), int((est - w) / (e - w) * W)
    Y0, Y1 = int((y0 - _merc_y(nord)) / (y0 - y1) * H), int((y0 - _merc_y(sud)) / (y0 - y1) * H)
    if X0 < 0 or Y0 < 0 or X1 > W or Y1 > H:
        return None                  # la finestra surt de les capes del dia
    pr, pc, pd = rgb.load(), capa.load(), dins.load()
    tot = negre = ambit = neu = dubte = 0
    for y in range(Y0, Y1, 2):
        for x in range(X0, X1, 2):
            tot += 1
            if sum(pr[x, y]) < 6:
                negre += 1
            if not pd[x, y]:
                continue
            ambit += 1
            k = _classe(pc[x, y])
            neu += 1 if k == 'neu' else .5 if k == 'clapes' else 0
            dubte += k == 'dubte'
    if not tot or ambit < tot * .3:
        return None                  # massa finestra fora de l'àmbit: no es pot saber si hi ha núvols
    return neu / ambit, dubte / ambit, negre / tot


def tria_cim(limits, arrel=ARREL):
    """El cim de la postal d'avui, o None si cap no té prou neu ben vista."""
    rgb = Image.open(os.path.join(arrel, 'dades', 'mapa_rgb.jpg')).convert('RGB')
    capa = Image.open(os.path.join(arrel, 'dades', 'mapa_neu_capa.png')).convert('RGBA')
    if capa.size != rgb.size:
        capa = capa.resize(rgb.size, Image.NEAREST)
    # Dins l'àmbit = on la capa té informació (la capa és retallada a l'àmbit; fora és transparent);
    # la neu i el núvol tenen color, i «sense neu» és transparent: per això es fa servir zones.geojson.
    dins = mascara_ambit(limits, rgb.size, arrel)
    darrers = [h.get('cim') for h in llegeix_historial()[-3:]]
    millor = None
    for cim in cims_web(arrel):
        m = puntua(cim, rgb, capa, dins, limits)
        if not m:
            continue
        neu, dubte, negre = m
        ok = negre <= MAX_SENSE_IMATGE and dubte <= MAX_DUBTE and neu >= MIN_NEU
        print('  postal · %-18s neu %3.0f %% · dubte %3.0f %% · sense imatge %3.0f %%%s' %
              (cim['nom'], neu * 100, dubte * 100, negre * 100, '' if ok else ' · descartat'))
        if not ok:
            continue
        punts = neu * (REPETIT if cim['id'] in darrers else 1)
        if not millor or punts > millor[0]:
            millor = (punts, cim)
    return millor[1] if millor else None


def mascara_ambit(limits, mida, arrel=ARREL):
    from PIL import ImageDraw
    (s, w), (n, e) = limits
    W, H = mida
    y0, y1 = _merc_y(n), _merc_y(s)
    im = Image.new('1', (W, H), 0)
    d = ImageDraw.Draw(im)
    with open(os.path.join(arrel, 'dades', 'zones.geojson'), encoding='utf-8') as fh:
        zones = json.load(fh)
    for f in zones.get('features', []):
        g = f['geometry']
        for pol in ([g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']):
            for k, anell in enumerate(pol):
                d.polygon([((lon - w) / (e - w) * W, (y0 - _merc_y(lat)) / (y0 - y1) * H) for lon, lat in anell],
                          fill=1 if k == 0 else 0)
    return im


def llegeix_historial():
    try:
        with open(F_HISTORIAL, encoding='utf-8') as fh:
            return json.load(fh).get('historial', [])
    except (OSError, ValueError):
        return []


def corba(fosc):
    """Taula (256 valors) d'un canal: 8 bits de l'Earth Engine -> 8 bits de la postal.
    Reflectància lineal, menys la boira (el valor fosc del canal), compressió suau de les llums
    (1 - e^(-k r), perquè la textura de la neu no es cremi), gamma de pantalla i una corba en S suau
    perquè la neu a l'ombra (reflectància ~0,3, blava) no quedi pàl·lida i el relleu tingui volum."""
    k, g, s = 1.5, 1 / 1.6, 1.0
    top = 1 - math.exp(-k)
    t = []
    for v in range(256):
        r = (v / 255) ** VIS['gamma'] * VIS['max'] / 10000
        r = max(0.0, r - fosc)
        y = min(1.0, (1 - math.exp(-k * r)) / top) ** g
        y = y + s * y * (1 - y) * (y - 0.5) * 2
        t.append(int(round(max(0.0, min(1.0, y)) * 255)))
    return t


def fosc_canal(canal, part=0.002):
    """Valor fosc (reflectància) d'un canal: el percentil 0,2 %, el 80 % del qual es pren com a boira."""
    h = canal.histogram()
    n, acc = sum(h), 0
    for v, c in enumerate(h):
        acc += c
        if acc >= n * part:
            return 0.8 * (v / 255) ** VIS['gamma'] * VIS['max'] / 10000
    return 0.0


def to_postal(brut):
    """Imatge de l'Earth Engine -> postal (RGB 8 bits), sense dependre de numpy."""
    canals = brut.convert('RGB').split()
    canals = [c.point(corba(fosc_canal(c))) for c in canals]
    im = Image.merge('RGB', canals)
    im = ImageEnhance.Color(im).enhance(1.15)
    return im


def desa(brut, cim, data, arrel=ARREL):
    """Desa els tres WebP i l'historial; torna el diccionari que va a actual.json (mapa.postal)."""
    if brut.mode in ('RGBA', 'LA'):             # píxels sense imatge (transparents a la miniatura)
        buits = brut.getchannel('A').histogram()[0] / (brut.size[0] * brut.size[1])
        if buits > 0.01:
            raise RuntimeError('a la postal hi falta imatge (%.0f %%)' % (buits * 100))
    im = to_postal(brut)
    W, H = im.size
    cx, cy = W / 2, H * CIM_DALT                    # on és el cim a la imatge
    aw, ah = round(H * 2000 / 2400 * 0.6), round(H * 2000 / 2400)      # 1200 x 2000 a mida completa
    ya = max(0, min(H - ah, round(cy - ah * 0.3)))
    alta = im.crop((round(cx - aw / 2), ya, round(cx + aw / 2), ya + ah))
    gh = round(W * 9 / 16)
    yg = max(0, min(H - gh, round(cy - gh * 0.3)))
    gran = im.crop((0, yg, W, yg + gh))
    ampla = gran.resize((2000, round(gh * 2000 / W)), Image.LANCZOS)
    for clau, img, q in (('alta', alta, 60), ('ampla', ampla, 64), ('gran', gran, 58)):
        ruta = os.path.join(arrel, SORTIDES[clau])
        img.save(ruta, format='WEBP', quality=q, method=6)
        print('Desat %s (%dx%d, %d kB).' % (SORTIDES[clau], img.size[0], img.size[1], os.path.getsize(ruta) // 1024))
    cims_y = {'alta': round((cy - ya) / ah, 4), 'ampla': round((cy - yg) / gh, 4), 'gran': round((cy - yg) / gh, 4)}
    try:
        arxiva(gran, cim, data, cims_y['gran'], arrel)
    except Exception as e:      # la galeria no ha de fer caure la postal d'avui
        print("No s'ha pogut arxivar la postal: %s" % e)
    hist = [h for h in llegeix_historial() if h.get('data') != data][-29:] + [{'data': data, 'cim': cim['id']}]
    with open(F_HISTORIAL, 'w', encoding='utf-8') as fh:
        json.dump({'historial': hist}, fh, ensure_ascii=False, indent=1)
    # On queda el cim a cada imatge (cims_y, fracció de l'alçada; de costat, sempre al mig): la portada hi posa el nom
    return {'v': VERSIO, 'cim': cim['id'], 'nom': cim['nom'], 'alt': cim['alt'], 'lat': cim['lat'], 'lon': cim['lon'],
            'y': cims_y}


def llegeix_arxiu(arrel=ARREL):
    try:
        with open(os.path.join(arrel, 'dades', 'postals.json'), encoding='utf-8') as fh:
            return json.load(fh).get('postals', [])
    except (OSError, ValueError):
        return []


def arxiva(gran, cim, data, y, arrel=ARREL):
    """Guarda la postal a la galeria (img/postals/): la franja 16:9 a 1600 x 900, a 3200 x 1800 (_hd, per al visor a
    pantalla completa) i una miniatura de 960 x 540.
    gran: la franja 16:9 a mida completa (com postal_gran.webp); y: on queda el cim (fracció de l'alçada)."""
    os.makedirs(os.path.join(arrel, DIR_ARXIU), exist_ok=True)
    gran = gran.convert('RGB')
    f, p = '%s/%s.webp' % (DIR_ARXIU, data), '%s/%s_p.webp' % (DIR_ARXIU, data)
    gran.resize(ARXIU_PX, Image.LANCZOS).save(os.path.join(arrel, f), format='WEBP', quality=60, method=6)
    gran.resize(MINI_PX, Image.LANCZOS).save(os.path.join(arrel, p), format='WEBP', quality=55, method=6)
    nova = {'d': data, 'cim': cim['id'], 'nom': cim['nom'], 'alt': cim['alt'], 'y': round(y, 4), 'f': f, 'p': p}
    if gran.size[0] >= HD_PX[0]:
        h = '%s/%s_hd.webp' % (DIR_ARXIU, data)
        (gran if gran.size == HD_PX else gran.resize(HD_PX, Image.LANCZOS)).save(os.path.join(arrel, h), format='WEBP', quality=55, method=6)
        nova['h'] = h
    llista = [x for x in llegeix_arxiu(arrel) if x.get('d') != data] + [nova]
    llista.sort(key=lambda x: x['d'], reverse=True)
    with open(os.path.join(arrel, 'dades', 'postals.json'), 'w', encoding='utf-8') as fh:
        json.dump({'v': 1, 'mida': list(ARXIU_PX), 'postals': llista}, fh, ensure_ascii=False, indent=1)
    print('Postal arxivada a la galeria: %s (%s).' % (f, cim['nom']))
    return nova
