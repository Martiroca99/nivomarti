#!/usr/bin/env python3
"""
Timelapse del mantell nival: un mapa de neu per setmana de la temporada (Sentinel-2 · NDSI · Cloud Score+).

Cada fotograma correspon a un diumenge i mostra, per a cada píxel, l'última observació clara (sense núvol)
dels FINESTRA dies anteriors: així els núvols d'un dia concret gairebé no deixen forats. La classificació de neu
és la mateixa que la del càlcul principal (scripts/actualitza_neu.py: es_neu i clar_de).

Desa
  dades/timelapse/fons.jpg              -> imatge Sentinel-2 real d'estiu (sense neu), com la del comparador «Abans i ara»,
                                           amb l'exterior de l'àmbit enfosquit i el contorn de les zones (una sola vegada)
  dades/timelapse/<any>/<data>.png      -> capa de neu de cada setmana (PNG de paleta, transparent on no hi ha neu)
  dades/timelapse/index.json            -> llista de fotogrames per temporada, amb la superfície nevada

Ús:
  python scripts/timelapse_neu.py                        # temporada en curs (només els fotogrames que falten)
  python scripts/timelapse_neu.py --temporada 2025       # temporada 2025-26
  python scripts/timelapse_neu.py --temporada 2025 --forca
  python scripts/timelapse_neu.py --temporada 2025 --hd  # afegeix la versió HD als fotogrames que no en tenen
"""
import argparse
import datetime as dt
import json
import math
import os
import sys
import urllib.error

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ee  # noqa: E402
import actualitza_neu as an  # noqa: E402

ARREL = an.ARREL
DIR = os.path.join(ARREL, 'dades', 'timelapse')
F_INDEX = os.path.join(DIR, 'index.json')
VERSIO_FONS = 3             # augmenta-la per refer només el fons
VERSIO = 1                  # augmenta-la per refer tots els fotogrames (p. ex. si canvia el dibuix)
FINESTRA = 14               # dies enrere on es busca l'última observació clara de cada píxel
AMPLE = 1000                # píxels d'amplada dels fotogrames (prou per al mòbil i lleuger)
AMPLE_HD = 2000             # versió HD de cada fotograma (<data>_hd.png), per a l'ordinador: el bloc fa ~1.130 px d'ample
REFRESCA_DIES = 10          # els fotogrames d'aquests darrers dies es tornen a calcular (imatges que arriben tard)
COLOR_NEU = '1d4ed8'        # el mateix blau que el mapa interactiu
COLOR_SENSE = an.COLOR_DUBTE


def temporada_en_curs(avui):
    return avui.year if avui.month >= 10 else avui.year - 1


def diumenges(any_, avui):
    """Diumenges de la temporada (des de la segona setmana de novembre fins a l'1 de juny), ja passats."""
    d = dt.date(any_, 11, 7)
    d += dt.timedelta(days=(6 - d.weekday()) % 7)
    fi = min(dt.date(any_ + 1, 6, 1), avui - dt.timedelta(days=1))
    sortida = []
    while d <= fi:
        sortida.append(d)
        d += dt.timedelta(days=7)
    return sortida


def limits_i_mida(c):
    coords = c['geom'].bounds().coordinates().get(0).getInfo()
    lons = [p[0] for p in coords]
    lats = [p[1] for p in coords]
    w, e, s, n = min(lons), max(lons), min(lats), max(lats)
    alt = AMPLE * (an.merc_y(n) - an.merc_y(s)) / math.radians(e - w)
    return (w, e, s, n), (AMPLE, int(round(alt)))


def mida_hd(mida):
    return (AMPLE_HD, int(round(mida[1] * AMPLE_HD / mida[0])))


def params(lim, mida, fmt):
    w, e, s, n = lim
    return {'region': ee.Geometry.Rectangle([w, s, e, n], 'EPSG:4326', False),
            'dimensions': '%dx%d' % mida, 'format': fmt, 'crs': 'EPSG:3857'}


FONS_ESTIUS = (2024, 2025)         # estius dels quals es fa la mediana del fons (prou per no tenir cap núvol)
FONS_ESCALA = 1.6                  # el fons es baixa més gran que els fotogrames: és una sola imatge i ha de ser nítida
FONS_HD_ESCALA = 1.5               # fons de la versió HD: 3.000 px


def fons(c, lim, mida, escala=FONS_ESCALA, sortida='dades/timelapse/fons.jpg'):
    """Color real Sentinel-2 d'estiu (mediana de juliol-setembre, sense neu ni núvols), amb el mateix estil que el
    comparador «Abans i ara» (scripts/actualitza_neu.py mapa_neu): exterior de l'àmbit enfosquit i vores blanques.
    És una sola imatge per a tots els fotogrames: la neu de cada setmana es pinta a sobre."""
    w, e, s, n = lim
    regio = ee.Geometry.Rectangle([w, s, e, n], 'EPSG:4326', False)
    col = None
    for a in FONS_ESTIUS:
        c_any = an.col_s2(regio, ee.Date('%d-07-15' % a), ee.Date('%d-09-15' % a))
        col = c_any if col is None else col.merge(c_any)
    clara = col.filter(ee.Filter.lt('CLOUDY_PIXEL_PERCENTAGE', 20)).map(
        lambda img: img.select(['B4', 'B3', 'B2']).updateMask(an.cs_de(img).gte(0.65)))
    rgb = clara.median().visualize(min=0, max=3500, gamma=1.3)
    dins = ee.Image(0).paint(ee.FeatureCollection(an.AOI), 1)
    fora = dins.eq(0).selfMask().visualize(palette=['0b1424'], opacity=0.6)
    vores = ee.Image().byte().paint(ee.FeatureCollection(an.ZONES), 1, 1).visualize(palette=['ffffff'], opacity=0.6)
    imatge = rgb.blend(fora).blend(vores)
    gran = (int(round(mida[0] * escala)), int(round(mida[1] * escala)))
    try:
        if gran[0] <= 1600:
            an.baixa_miniatura(imatge, params(lim, gran, 'jpg'), sortida)
        else:       # en una sola peça Earth Engine es queda sense memòria: es baixa a quarts i s'enganxa
            baixa_a_quarts(imatge, lim, gran, sortida)
    except urllib.error.HTTPError as e:     # Earth Engine explica el motiu al cos de la resposta
        raise RuntimeError('fons: %s %s' % (e.code, e.read()[:500]))


def baixa_a_quarts(imatge, lim, mida, sortida):
    """Baixa una imatge gran en 2×2 peces (mateixa projecció de Mercator) i les enganxa en un sol JPG."""
    from PIL import Image
    w, e, s, n = lim
    W, H = mida
    xm, ym = W // 2, H // 2
    lon_m = w + (e - w) * xm / W
    y_n, y_s = an.merc_y(n), an.merc_y(s)
    lat_m = math.degrees(2 * math.atan(math.exp(y_n - (y_n - y_s) * ym / H)) - math.pi / 2)
    tot = Image.new('RGB', (W, H))
    for (x0, x1, lo0, lo1) in ((0, xm, w, lon_m), (xm, W, lon_m, e)):
        for (y0, y1, la1, la0) in ((0, ym, n, lat_m), (ym, H, lat_m, s)):
            tmp = sortida + '.%d_%d.jpg' % (x0, y0)
            an.baixa_miniatura(imatge, params((lo0, lo1, la0, la1), (x1 - x0, y1 - y0), 'jpg'), tmp)
            with Image.open(os.path.join(ARREL, tmp)) as peca:
                tot.paste(peca.convert('RGB').resize((x1 - x0, y1 - y0)), (x0, y0))
            os.remove(os.path.join(ARREL, tmp))
    tot.save(os.path.join(ARREL, sortida), 'JPEG', quality=84, progressive=True)
    print('Desat %s a quarts (%dx%d).' % (sortida, W, H))


def composicio(c, diumenge):
    """Última observació clara de cada píxel dins la finestra: banda 'neu' (1/0), emmascarada on no hi ha cap."""
    fi = ee.Date(diumenge.isoformat()).advance(1, 'day')
    inici = fi.advance(-FINESTRA, 'day')
    col = an.col_s2(c['geom'], inici, fi)

    def classifica(img):
        refl = img.select(['B2', 'B3', 'B4', 'B8', 'B11']).divide(10000).updateMask(an.clar_de(img))
        neu = an.es_neu(refl, c).rename('neu').toByte()
        t = ee.Image.constant(img.date().difference(inici, 'day')).toFloat().rename('t')
        return neu.addBands(t).updateMask(refl.select('B11').mask())

    return col.map(classifica).qualityMosaic('t').select('neu').clip(c['geom'])


def a_paleta(fitxer):
    """Desa el PNG com a PNG de paleta (≤ 256 colors amb transparència). Si les vores en tenen més, Earth Engine i
    l'aprimat el deixen en RGBA, i el web (comu.js pngNeuColor, que canvia la paleta) no hi pot pintar la neu en cian."""
    from PIL import Image
    ruta = os.path.join(ARREL, fitxer)
    with Image.open(ruta) as im:
        if im.mode == 'P':
            return
        im = im.convert('RGBA')
        im.load()
    im.quantize(colors=255, method=Image.Quantize.FASTOCTREE).save(ruta, format='PNG', optimize=True)


def capa_de(c, neu):
    vist = neu.mask().gt(0)
    return (vist.Not().selfMask().visualize(palette=[COLOR_SENSE], opacity=0.55)
            .blend(neu.selfMask().visualize(palette=[COLOR_NEU]))).clip(c['geom'])


def fotograma_hd(c, diumenge, lim, mida, fitxer_hd):
    """Només la imatge HD d'un fotograma que ja existeix (sense tornar a calcular les xifres)."""
    an.baixa_miniatura(capa_de(c, composicio(c, diumenge)), params(lim, mida_hd(mida), 'png'), fitxer_hd)
    a_paleta(fitxer_hd)


def fotograma(c, diumenge, lim, mida, fitxer, fitxer_hd=None):
    neu = composicio(c, diumenge)
    vist = neu.mask().gt(0)
    capa = capa_de(c, neu)
    an.baixa_miniatura(capa, params(lim, mida, 'png'), fitxer)
    a_paleta(fitxer)
    if fitxer_hd:
        an.baixa_miniatura(capa, params(lim, mida_hd(mida), 'png'), fitxer_hd)
        a_paleta(fitxer_hd)

    pila = ee.Image.cat([
        neu.unmask(0).multiply(c['area_ha']).rename('neu_ha'),
        vist.unmask(0).multiply(c['area_ha']).rename('vist_ha'),
        c['area_ha'].rename('total_ha'),
    ]).updateMask(c['dins_rang'])
    res = pila.reduceRegion(reducer=ee.Reducer.sum(), geometry=c['geom'], scale=200, crs=an.CRS,
                            maxPixels=1e12, tileScale=8).getInfo()
    total = res.get('total_ha') or 0
    return {'neu_ha': round(res.get('neu_ha') or 0),
            'vist': round((res.get('vist_ha') or 0) / total, 3) if total else None}


def llegeix_index():
    try:
        with open(F_INDEX, encoding='utf-8') as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def desa_index(idx):
    os.makedirs(DIR, exist_ok=True)
    with open(F_INDEX, 'w', encoding='utf-8') as f:
        json.dump(idx, f, ensure_ascii=False, separators=(',', ':'))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--temporada', type=int, help="any d'inici de la temporada (per defecte, l'actual)")
    ap.add_argument('--forca', action='store_true', help='torna a calcular tots els fotogrames de la temporada')
    ap.add_argument('--hd', action='store_true', help='afegeix la imatge HD als fotogrames que encara no en tenen')
    args = ap.parse_args()

    avui = dt.datetime.now(dt.timezone.utc).date()
    any_ = args.temporada or temporada_en_curs(avui)
    dies = diumenges(any_, avui)
    print('Temporada %d-%d: %d setmanes.' % (any_, any_ + 1, len(dies)))
    if not dies:
        return 0

    os.makedirs(os.path.join(DIR, str(any_)), exist_ok=True)
    an.inicia_ee()
    c = an.capes()
    lim, mida = limits_i_mida(c)
    idx = llegeix_index()
    mateix_marc = idx.get('mida') == list(mida) and idx.get('v') == VERSIO
    if not mateix_marc:              # canvi de dibuix o d'àmbit: tots els fotogrames s'han de refer
        idx = {'temporades': {}}
    idx.update({'v': VERSIO, 'm': an.VERSIO_MASCARA, 'finestra': FINESTRA, 'mida': list(mida),
                'limits': [[lim[2], lim[0]], [lim[3], lim[1]]], 'fons': 'dades/timelapse/fons.jpg'})
    if not mateix_marc or idx.get('vf') != VERSIO_FONS or not os.path.exists(os.path.join(DIR, 'fons.jpg')):
        an.amb_reintents(lambda: fons(c, lim, mida), 'fons', intents=3)
        idx['vf'] = VERSIO_FONS
    f_fons_hd = 'dades/timelapse/fons_hd.jpg'
    if idx.get('vfh') != VERSIO_FONS or not os.path.exists(os.path.join(ARREL, f_fons_hd)):
        try:
            an.amb_reintents(lambda: fons(c, lim, mida_hd(mida), FONS_HD_ESCALA, f_fons_hd), 'fons HD', intents=3)
            idx['vfh'] = VERSIO_FONS
        except Exception as e:      # opcional: sense fons HD, el web fa servir el normal
            print('No s\'ha pogut fer el fons HD: %s' % e)
    if os.path.exists(os.path.join(ARREL, f_fons_hd)):
        idx.update({'mida_hd': list(mida_hd(mida)), 'fons_hd': f_fons_hd})
    desa_index(idx)

    vells = {f['d']: f for f in idx['temporades'].get(str(any_), []) if not f.get('ara')}
    fotos, errors = [], 0
    for d in dies:
        data = d.isoformat()
        fitxer = 'dades/timelapse/%d/%s.png' % (any_, data)
        fitxer_hd = 'dades/timelapse/%d/%s_hd.png' % (any_, data)
        vell = vells.get(data)
        fresc = (avui - d).days <= REFRESCA_DIES
        if (vell and not args.forca and not fresc and vell.get('m') == an.VERSIO_MASCARA
                and os.path.exists(os.path.join(ARREL, fitxer))):
            if args.hd and not os.path.exists(os.path.join(ARREL, fitxer_hd)):
                try:
                    an.amb_reintents(lambda: fotograma_hd(c, d, lim, mida, fitxer_hd), data + ' HD', intents=3)
                except Exception as e:
                    print('  %s: no s\'ha pogut fer la imatge HD (%s)' % (data, e))
                    errors += 1
            if os.path.exists(os.path.join(ARREL, fitxer_hd)):
                vell['hd'] = fitxer_hd
            fotos.append(vell)
            idx['temporades'][str(any_)] = sorted(fotos + [v for k, v in vells.items() if k > data], key=lambda x: x['d'])
            desa_index(idx)
            continue
        try:
            xifres = an.amb_reintents(lambda: fotograma(c, d, lim, mida, fitxer, fitxer_hd), data, intents=3)
        except Exception as e:      # un fotograma que falla no atura la resta
            print('  %s: no s\'ha pogut calcular (%s)' % (data, e))
            errors += 1
            if vell:
                fotos.append(vell)
            continue
        f = dict({'d': data, 'f': fitxer, 'hd': fitxer_hd, 'm': an.VERSIO_MASCARA}, **xifres)
        print('  %s · neu %s ha · vist %s %%' % (data, f['neu_ha'], '–' if f['vist'] is None else round(f['vist'] * 100)))
        fotos.append(f)
        # es desa a cada pas: si s'atura, no es perd la feina (ni els fotogrames de més endavant que ja hi eren)
        idx['temporades'][str(any_)] = sorted(fotos + [v for k, v in vells.items() if k > data], key=lambda x: x['d'])
        desa_index(idx)
    idx['temporades'][str(any_)] = sorted(fotos, key=lambda x: x['d'])
    desa_index(idx)
    print('Fet: %d fotogrames, %d errors.' % (len(fotos), errors))
    try:                        # torna a afegir el fotograma de la darrera imatge si és posterior a l'últim diumenge
        import timelapse_ara
        timelapse_ara.main()
    except Exception as e:      # opcional: no fa fallar el timelapse
        print('No s\'ha pogut afegir el fotograma de la darrera imatge: %s' % e)
    return 1 if errors > len(dies) // 2 else 0


if __name__ == '__main__':
    sys.exit(main())
