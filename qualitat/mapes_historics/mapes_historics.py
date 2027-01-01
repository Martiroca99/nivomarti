#!/usr/bin/env python3
"""Mapes de neu dels dies clars des del 2017 en GeoTIFF, a punt per dipositar (Zenodo). Sense Google Earth Engine.

  python mapes_historics.py fes --dies 2019-02-15 2026-12-15 --surt /tmp/mapes   # aquests dies
  python mapes_historics.py fes --tot --surt /tmp/mapes --part 1/3               # un terç de tots els dies clars
  python mapes_historics.py empaqueta --surt /tmp/mapes --versio 1.0             # taules, zips per temporada i sumes de control

La regla de neu i els llindars són els de scripts/actualitza_neu.py: si canvien, els mapes s'han de refer, i `empaqueta` no deixa
barrejar-ne de dues regles. No puja res enlloc. Com es fa servir i quan convé fer la sèrie sencera: LLEGEIX-ME.md.
"""
import argparse
import csv
import hashlib
import json
import os
import re
import sys
import zipfile

import numpy as np
import rasterio
from rasterio.io import MemoryFile
from rasterio.shutil import copy as copia_raster

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(AQUI), 'recalcul'))
import motor  # noqa: E402
import recalcula  # noqa: E402
from motor import web  # noqa: E402

SENSE_NEU, NEU, NO_VIST, FORA = 0, 1, 2, 255
COLORS = {SENSE_NEU: (196, 184, 160, 255), NEU: (29, 78, 216, 255), NO_VIST: (250, 204, 21, 255), FORA: (0, 0, 0, 0)}
CLASSES = '0 = no snow; 1 = snow; 2 = not observed (cloud or no image); 255 = outside the study area'
VERSIO_MINIMA = 6           # la sèrie sencera no es fa abans del recàlcul del gener del 2027 (llindar 0,4 i ombra profunda)
NOM = 'pyrenees_snow_s2_%s.tif'
NOM_CAPES = 'static_layers.tif'
WEB = 'https://laneuenxifres.cat/'
ZONES_ID = ('aran', 'ribagorcana', 'pallaresa', 'perafita', 'cadi', 'ter', 'prepirineu')


def temporada(data):
    a = int(data[:4]) - (int(data[5:7]) < 9)
    return '%d-%02d' % (a, (a + 1) % 100)


def regla():
    """Tot el que decideix si un píxel és neu. Va dins de cada fitxer: si canvia, el mapa està caducat."""
    angles = {'ndsi': 'ndsi_min', 'verd': 'b03_min', 'vermell': 'b04_min', 'nir': 'b08_min', 'swir_max': 'b11_max'}

    def tradueix(d):
        return {angles[k]: v for k, v in d.items()}         # un llindar nou sense nom en anglès fa fallar el procés, i així no es perd
    return {'mask_version': web.VERSIO_MASCARA, 'ndsi_open_min': web.PAR['ndsi'], 'ndsi_forest_min': min(web.PAR['ndsiBosc'], web.PAR['ndsi']),
            'b08_min': web.LLINDAR_NIR, 'mixed': tradueix(web.NEU_BARREJA), 'shade': tradueix(web.NEU_OMBRA),
            'deep_shade': tradueix(web.NEU_OMBRA_PROFUNDA), 'cloud_rescue': tradueix(web.RESCAT_NEU), 'scl_cloud_classes': list(motor.SCL_NUVOL)}


def signatura():
    return json.dumps(regla(), sort_keys=True)


def dies_clars(serie):
    """Els dies que el web dona per clars (la mateixa condició que la comprovació setmanal)."""
    return [d['data'] for d in serie if recalcula.comparable(d)]


# ---------------------------------------------------------------- un dia
def passades(data):
    """Carpetes SAFE de Sentinel-2 L1C del dia: el nom porta satèl·lit, hora, versió del processament i òrbita."""
    noms = {re.search(r'/([^/]+)\.SAFE/', u['B03']).group(1) for t in motor.TESSELES for _, u, _ in motor.escenes_l1c(data, t)}
    camps = [n.split('_') for n in sorted(noms)]
    hora = {'%s-%s-%sT%s:%s:%sZ' % (h[:4], h[4:6], h[6:8], h[9:11], h[11:13], h[13:15]) for h in (c[2] for c in camps)}
    return {'products': sorted(noms), 'satellites': sorted({'Sentinel-' + c[0][1:] for c in camps}), 'datatake_utc': sorted(hora),
            'baseline': sorted({c[3][1:3] + '.' + c[3][3:] for c in camps}), 'orbit': sorted({c[4] for c in camps})}


def raster(vist, neu, zona):
    out = np.full(zona.shape, FORA, 'uint8')
    dins = zona > 0
    out[dins] = np.where(~vist, NO_VIST, np.where(neu, NEU, SENSE_NEU))[dins]
    return out


def escriu(cami, bandes, T, etiquetes, noms, colors=None, nodata=FORA):
    """GeoTIFF optimitzat per al núvol (COG): tessel·les, sense pèrdua i amb vistes reduïdes."""
    with MemoryFile() as mem:
        with mem.open(driver='GTiff', height=bandes[0].shape[0], width=bandes[0].shape[1], count=len(bandes), dtype='uint8',
                      crs=motor.CRS, transform=T, nodata=nodata, tiled=True) as s:
            for i, (b, nom) in enumerate(zip(bandes, noms), 1):
                s.write(b, i)
                s.set_band_description(i, nom)
            if colors:
                s.write_colormap(1, colors)
            s.update_tags(**etiquetes)
        with mem.open() as s:
            copia_raster(s, cami + '.tmp', driver='COG', compress='DEFLATE', level=9, blocksize=512, overview_resampling='NEAREST')
    os.replace(cami + '.tmp', cami)


def recompte(cl, c, dubtos):
    """Superfície per zona (km²) dels píxels que també compten al web: dins de la zona i entre 1.000 i 3.200 m."""
    km2 = motor.RES ** 2 / 1e6
    out = {}
    for i, z in enumerate(ZONES_ID, 1):
        x = cl[(c['zona'] == i) & c['rang']]
        out[z] = {'area': x.size * km2, 'snow': int((x == NEU).sum()) * km2, 'unseen': int((x == NO_VIST).sum()) * km2,
                  'flagged': int((dubtos & (c['zona'] == i) & c['rang']).sum()) * km2}
    out['all'] = {k: sum(v[k] for v in out.values()) for k in ('area', 'snow', 'unseen', 'flagged')}
    return {z: {k: round(x, 2) for k, x in v.items()} for z, v in out.items()}


def fes_dia(data, c, surt, dia_web, mostra=False):
    im = motor.imatge(data, 'l1c', c)
    _, vist, neu = motor.calcula(im, c)
    cl = raster(vist, neu, c['zona'])
    # Neu que l'SCL donava per núvol i la regla ha recuperat: sol ser neu molt clara, però un núvol gelat també pot passar per neu
    nuvol = np.all([np.isin(b['SCL'], motor.SCL_NUVOL) for b in im.values()], axis=0)
    p = passades(data)
    r = recompte(cl, c, neu & nuvol)
    a = r['all']
    etiquetes = {
        'TITLE': 'Snow cover map of the Catalan Pyrenees, %s' % data, 'DATE': data, 'CLASSES': CLASSES,
        'DATATAKE_UTC': ', '.join(p['datatake_utc']), 'SATELLITE': ', '.join(p['satellites']), 'RELATIVE_ORBIT': ', '.join(p['orbit']),
        'PROCESSING_BASELINE': ', '.join(p['baseline']), 'SOURCE_PRODUCTS': ', '.join(p['products']),
        'NOT_OBSERVED_PERCENT': '%.1f' % (100 * a['unseen'] / a['area']), 'RULE': signatura(), 'METHOD': WEB + 'com-funciona.html',
        'LIMITATIONS': 'Snow under dense forest and in deep shade can be missed or false. Not snow depth. Not for assessing avalanche danger.',
        'AUTHOR': 'Martí Roca Camps, La neu en xifres (%s)' % WEB, 'LICENSE': 'CC BY 4.0, https://creativecommons.org/licenses/by/4.0/',
        'ATTRIBUTION': 'Contains modified Copernicus Sentinel data %s. Zones: ICGC. Forest: ESA WorldCover 2021. Water: EC JRC/Google.' % data[:4],
        'SUMMARY_CA': 'Mapa de neu del %s. 0: sense neu; 1: neu; 2: no vist (núvol o sense imatge); 255: fora de l\'àrea.' % data}
    if mostra:
        etiquetes['STATUS'] = 'SAMPLE, NOT FOR CITATION. The final series will be recomputed. / MOSTRA, no citable.'
    os.makedirs(surt, exist_ok=True)
    escriu(os.path.join(surt, NOM % data), [cl], c['T'], etiquetes, ['snow_cover_class'], COLORS)
    z = dia_web['zones']
    publicat = dict(zip(('all',) + ZONES_ID, [z[n]['neu_est_ha'] / 100 for n in [recalcula.TOTA] + c['noms']]))
    fitxa = dict(p, date=data, season=temporada(data), rule=regla(), sample=mostra, zones=r, website_rule=dia_web['m'],
                 website={k: round(v, 1) for k, v in publicat.items()})
    web.desa(os.path.join(surt, data + '.json'), fitxa)
    return fitxa


def diferencia(f):
    """Punts de % nevat, a tota l'àrea, entre el mapa i la xifra publicada. El web estima la part tapada per núvols; aquí, zona
    per zona, s'omple amb la mateixa proporció de neu que la part vista. Només serveix per comparar."""
    z = [f['zones'][k] for k in ZONES_ID]
    ple = sum(v['snow'] * v['area'] / max(v['area'] - v['unseen'], 1e-9) for v in z)
    return 100 * (ple - f['website']['all']) / f['zones']['all']['area']


def fora_de_marge(f):
    d = diferencia(f)
    return round(d, 1) if abs(d) > recalcula.TOLERANCIA['l1c'] else None


def fet(surt, data):
    """La fitxa d'un dia ja fet amb la regla d'ara, o None."""
    f = web.llegeix(os.path.join(surt, data + '.json'), {})
    return f if f.get('rule') == json.loads(signatura()) and os.path.exists(os.path.join(surt, NOM % data)) else None


def capes(c, surt):
    noms = ['zone_id', 'counted_area_1000_3200m', 'forest', 'permanent_water']
    escriu(os.path.join(surt, NOM_CAPES), [c['zona'], c['rang'].astype('uint8'), c['bosc'].astype('uint8'), c['aigua'].astype('uint8')], c['T'],
           {'TITLE': 'Static layers used by the snow cover maps',
            'ZONES': '; '.join('%d = %s' % (i, n) for i, n in enumerate(c['noms'], 1)),
            'BANDS': '1: nivoclimatic zone (0 = outside); 2: 1 = counted in the published figures; 3: 1 = forest (NDSI threshold differs); 4: 1 = water',
            'ATTRIBUTION': 'Zones: ICGC (CC BY 4.0). Forest: ESA WorldCover 2021 v200 (CC BY 4.0). Water: EC JRC/Google Global Surface Water. '
                           'Altitude range from the Copernicus DEM GLO-30.',
            'LICENSE': 'CC BY 4.0, https://creativecommons.org/licenses/by/4.0/'}, noms, nodata=None)


def fes(args):
    serie = web.llegeix(web.F_SERIE, {})['dies']
    ara = {d['data']: d for d in serie}
    if args.tot:
        vells = [d['data'] for d in serie if d.get('m') != web.VERSIO_MASCARA]
        if web.VERSIO_MASCARA < VERSIO_MINIMA or vells:
            sys.exit('Encara no: la sèrie sencera espera el recàlcul del web (versió de la regla %d, cal %d; %d dies amb una regla antiga).'
                     % (web.VERSIO_MASCARA, VERSIO_MINIMA, len(vells)))
    i, n = (int(x) for x in args.part.split('/'))
    dies = (dies_clars(serie) if args.tot else sorted(args.dies))[i - 1::n]
    motor.SATELLIT_SENSE_L1C = True         # de Sentinel-2C no n'hi ha l'L1C a l'arxiu públic a la tardor del 2024: surt de la resta
    os.makedirs(args.surt, exist_ok=True)
    c = motor.capes_fixes(args.cau)
    if i == 1:
        capes(c, args.surt)
    falten = []
    for data in dies:
        if data not in ara:
            falten.append((data, 'no és a la sèrie publicada'))
            continue
        if fet(args.surt, data):
            print('%s ja està fet' % data)
            continue
        try:
            f = fes_dia(data, c, args.surt, ara[data], mostra=not args.tot)
        except (motor.SenseImatge, OSError) as e:       # la resta de dies continuen; es torna a provar en la propera execució
            falten.append((data, str(e)))
            continue
        a = f['zones']['all']
        print('%s: %.1f km² de neu vista (web: %.1f), %.1f %% no vist' % (data, a['snow'], f['website']['all'], 100 * a['unseen'] / a['area']), flush=True)
    for data, per_que in falten:
        print('::warning::%s no s\'ha pogut fer: %s' % (data, per_que))
    return 1 if falten else 0


# ---------------------------------------------------------------- paquet
def taules(fitxes, surt):
    with open(os.path.join(surt, 'maps.csv'), 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f)
        w.writerow(['date', 'season', 'file', 'satellites', 'datatake_utc', 'relative_orbit', 'processing_baseline', 'area_km2',
                    'snow_km2', 'not_observed_percent', 'snow_from_cloud_flag_percent', 'website_snow_km2', 'source_products'])
        for x in fitxes:
            a = x['zones']['all']
            w.writerow([x['date'], x['season'], NOM % x['date'], ' '.join(x['satellites']), ' '.join(x['datatake_utc']), ' '.join(x['orbit']),
                        ' '.join(x['baseline']), a['area'], a['snow'], round(100 * a['unseen'] / a['area'], 1),
                        round(100 * a['flagged'] / a['snow'], 1) if a['snow'] else '', x['website']['all'], ' '.join(x['products'])])
    with open(os.path.join(surt, 'zones.csv'), 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f)
        w.writerow(['date', 'zone', 'zone_id', 'area_km2', 'snow_km2', 'not_observed_km2', 'snow_from_cloud_flag_km2', 'website_snow_km2'])
        for x in fitxes:
            for i, z in enumerate(ZONES_ID, 1):
                v = x['zones'][z]
                w.writerow([x['date'], z, i, v['area'], v['snow'], v['unseen'], v['flagged'], x['website'][z]])


def comprova(fitxes, surt):
    """Torna a obrir cada fitxer i en recompta la neu. Retorna la llista d'errors."""
    errors = []
    with rasterio.open(os.path.join(surt, NOM_CAPES)) as s:
        compta, marc = (s.read(2) == 1), (s.crs, s.transform, s.shape)
    for x in fitxes:
        with rasterio.open(os.path.join(surt, NOM % x['date'])) as s:
            a = s.read(1)
            if (s.crs, s.transform, s.shape) != marc:
                errors.append('%s: no té la mateixa graella que les capes fixes' % x['date'])
                continue
            if json.loads(s.tags()['RULE']) != x['rule']:
                errors.append('%s: la regla del fitxer no és la de la fitxa' % x['date'])
        if not np.isin(a, list(COLORS)).all():
            errors.append('%s: hi ha valors que no són cap classe' % x['date'])
        km2 = float((a[compta] == NEU).sum()) * motor.RES ** 2 / 1e6
        if abs(km2 - x['zones']['all']['snow']) > .1:
            errors.append('%s: el fitxer fa %.1f km² i la taula %.1f' % (x['date'], km2, x['zones']['all']['snow']))
        d = fora_de_marge(x)
        if d is not None and not x.get('accepted'):
            errors.append('%s: s\'aparta %+.1f punts de la xifra del web; cal mirar-lo («accepted» a la seva fitxa si és correcte)' % (x['date'], d))
        if x['website_rule'] != x['rule']['mask_version']:
            errors.append('%s: el web el té calculat amb una altra versió de la regla' % x['date'])
    return errors


def textos(fitxes, surt, versio, mostra):
    """README i fitxa de Zenodo, amb els llindars i les xifres que surten de les dades, no escrits a mà."""
    r = fitxes[0]['rule']
    v = web.llegeix(os.path.join(motor.ARREL, 'dades', 'validacio.json'), {})
    g = v['s2']['global']
    dif = [abs(diferencia(x)) for x in fitxes]
    camps = {'VERSIO': versio, 'N': str(len(fitxes)), 'PRIMER': fitxes[0]['date'], 'ULTIM': fitxes[-1]['date'], 'ANY0': fitxes[0]['date'][:4],
             'ANY1': fitxes[-1]['date'][:4], 'AREA': '{:,.0f}'.format(fitxes[0]['zones']['all']['area']), 'MASCARA': str(r['mask_version']),
             'NUVOLS': ', '.join(map(str, r['scl_cloud_classes'])), 'DIF_MITJANA': '%.1f' % np.mean(dif), 'DIF_MAXIMA': '%.1f' % max(dif),
             'EXACTITUD': '%.0f' % (100 * g['exactitud']), 'KAPPA': '%.2f' % g['kappa'], 'PARELLES': '{:,}'.format(g['n']),
             'ESTACIONS': str(v['n_estacions']), 'AVIS': '> SAMPLE, NOT FOR DEPOSIT / MOSTRA, NO S\'HA DE DIPOSITAR\n\n' if mostra else ''}
    for k, x in r.items():
        camps.update({k + '.' + j: '%g' % y for j, y in x.items()} if isinstance(x, dict) else {k: '%g' % x} if not isinstance(x, list) else {})
    for nom in ('README.md', 'fitxa-zenodo.md'):
        with open(os.path.join(AQUI, 'plantilles', nom), encoding='utf-8') as f:
            t = re.sub(r'\{\{([\w.]+)\}\}', lambda m: camps[m.group(1)], f.read())
        with open(os.path.join(surt, nom), 'w', encoding='utf-8') as f:
            f.write(t)


def zip_fix(cami, fitxers, surt):
    """Zip amb dates fixes: el mateix contingut dona sempre la mateixa suma de control."""
    with zipfile.ZipFile(cami, 'w') as z:
        for nom in fitxers:
            i = zipfile.ZipInfo(nom, (1980, 1, 1, 0, 0, 0))
            i.external_attr = 0o644 << 16
            with open(os.path.join(surt, nom), 'rb') as f:
                z.writestr(i, f.read(), zipfile.ZIP_STORED)     # els GeoTIFF ja estan comprimits


def empaqueta(args):
    surt = args.surt
    fitxes = [web.llegeix(os.path.join(surt, f), {}) for f in sorted(os.listdir(surt)) if re.fullmatch(r'\d{4}-\d\d-\d\d\.json', f)]
    if not fitxes:
        sys.exit('No hi ha cap mapa a %s' % surt)
    mostra = any(f['sample'] for f in fitxes)
    errors = [] if all(f['rule'] == fitxes[0]['rule'] for f in fitxes) else ['hi ha mapes fets amb regles diferents: cal refer els antics']
    errors += comprova(fitxes, surt)
    if not mostra:
        falten = sorted(set(dies_clars(web.llegeix(web.F_SERIE, {})['dies'])) - {f['date'] for f in fitxes} - set(args.sense))
        errors += ['falten dies clars: ' + ', '.join(falten)] if falten else []
    if errors:
        print('\n'.join('::error::' + e for e in errors))
        return 1
    paquet = os.path.join(surt, 'paquet')
    os.makedirs(paquet, exist_ok=True)
    taules(fitxes, paquet)
    textos(fitxes, paquet, args.versio, mostra)
    noms = ['maps.csv', 'zones.csv', 'README.md', NOM_CAPES]
    with open(os.path.join(surt, NOM_CAPES), 'rb') as a, open(os.path.join(paquet, NOM_CAPES), 'wb') as b:
        b.write(a.read())
    for t in sorted({f['season'] for f in fitxes}):
        noms.append('snow_maps_%s.zip' % t)
        zip_fix(os.path.join(paquet, noms[-1]), [NOM % f['date'] for f in fitxes if f['season'] == t], surt)
    with open(os.path.join(paquet, 'SHA256SUMS.txt'), 'w') as s:
        for nom in noms:
            with open(os.path.join(paquet, nom), 'rb') as f:
                s.write('%s  %s\n' % (hashlib.sha256(f.read()).hexdigest(), nom))
    mida = sum(os.path.getsize(os.path.join(paquet, n)) for n in noms) / 1e6
    print('%d mapes, %d fitxers, %.0f MB a %s%s' % (len(fitxes), len(noms) + 1, mida, paquet, ' (MOSTRA: no es pot dipositar)' if mostra else ''))
    return 0


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest='ordre', required=True)
    f = sub.add_parser('fes')
    quins = f.add_mutually_exclusive_group(required=True)
    quins.add_argument('--dies', nargs='+', help='dies AAAA-MM-DD (surten marcats com a mostra)')
    quins.add_argument('--tot', action='store_true', help='tots els dies clars de la sèrie')
    f.add_argument('--part', default='1/1', help='i/n: només una part dels dies, per repartir la feina')
    f.add_argument('--cau', help='carpeta on es guarden les capes que no canvien')
    e = sub.add_parser('empaqueta')
    e.add_argument('--versio', required=True)
    e.add_argument('--sense', nargs='*', default=[], help='dies clars que s\'accepta que no hi siguin')
    for x in (f, e):
        x.add_argument('--surt', required=True)
    args = ap.parse_args()
    return (fes if args.ordre == 'fes' else empaqueta)(args)


if __name__ == '__main__':
    sys.exit(main())
