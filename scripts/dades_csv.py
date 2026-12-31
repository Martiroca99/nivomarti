"""Fitxers CSV estables de les dades del web, a dades/csv/<idioma>/ (ca, es, en).

Es generen cada dia, al procés diari (actualitza.yml), a partir dels mateixos JSON que alimenten el web:
no fan cap càlcul nou ni criden l'Earth Engine. Les files de dades són idèntiques en els tres idiomes;
només canvien les línies de capçalera (les que comencen per #), que expliquen font, versió del mètode,
àrea, cita, llicència i el significat de cada columna i de cada marca.

Un fitxer només es reescriu si el seu contingut canvia (no hi ha cap «generat a les…»), perquè el
repositori no creixi cada dia amb fitxers iguals.

Ús:
    python scripts/dades_csv.py              # escriu els fitxers que hagin canviat
    python scripts/dades_csv.py --comprova   # no escriu res; falla si algun fitxer no està al dia
"""
import json
import os
import re
import statistics
import sys

import cronica
import nota_est

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DADES = os.path.join(ARREL, 'dades')
SORTIDA = os.path.join(DADES, 'csv')
WEB = 'https://laneuenxifres.cat/'
IDIOMES = ['ca', 'es', 'en']

# Identificadors curts i estables de cada zona (els mateixos que fa servir el giny, widget.html?zona=…)
ZONA_ID = {
    "Tota l'àrea": 'tot',
    'Aran - Franja Nord de la Pallaresa': 'aran',
    'Ribagorçana - Vall Fosca': 'ribagorcana',
    'Pallaresa': 'pallaresa',
    'Perafita - Puigpedrós': 'perafita',
    'Vessant Nord del Cadí - Moixeró': 'cadi',
    'Ter - Freser': 'ter',
    'Prepirineu': 'prepirineu',
}

# Versió del mètode. La sèrie Sentinel-2 publicada fa servir el llindar NDSI general 0,5; el recàlcul amb
# 0,4 (Hall et al., 2002) serà la v2.1. Si serie.json porta un llindar que no és aquí, el script falla
# a propòsit: cal decidir quin nom de versió té abans de publicar-ho.
VERSIO_S2 = {0.5: '2.0-ndsi0.5', 0.4: '2.1'}
VERSIO_MODIS = '2.0'

# Marca de qualitat segons la part de la zona vista sense núvols. Convenció pròpia, no validada:
# per sota del 50 % (el mateix mínim que demana el càlcul per desar un dia, min_visible) l'estimació
# es basa sobretot en la part tapada.
QUALITAT_A, QUALITAT_B = 80, 50
MIN_R2_COTA, MIN_PCT_COTA = 0.7, 2      # els mateixos llindars que index.html (fiable())

LLIC = 'https://creativecommons.org/licenses/by/4.0/'

T = {
    'ca': {
        'font': 'Font', 'actualitzat': 'Dades actualitzades', 'versio': 'Versió del mètode (metode_versio)',
        'calcul': 'Versió del càlcul (canvia quan es recalcula la sèrie)', 'area': 'Àrea de cada zona (km², terreny per sobre dels 1.000 m)',
        'cita': 'Cita', 'llic': 'Llicència: CC BY 4.0 (' + LLIC + '); les fonts originals mantenen la seva.',
        'adreca': 'Adreça fixa', 'unitats': 'Columnes i unitats', 'notes': 'Notes', 'marques': 'Valors de cota_flag i cota_X_flag', 'buit': 'Cel·la buida = sense dada.',
        'cita_txt': 'Roca Camps, M. (2026). La neu en xifres: superfície nevada del Pirineu de Catalunya (mètode v{v}) [web i conjunt de dades]. ' + WEB,
        'dif_area': 'La mateixa àrea dona {s2} km² amb Sentinel-2 i {modis} km² amb MODIS: la diferència ve sobretot de la mida del píxel (30 m o 500 m) a les vores de les zones.',
    },
    'es': {
        'font': 'Fuente', 'actualitzat': 'Datos actualizados', 'versio': 'Versión del método (metode_versio)',
        'calcul': 'Versión del cálculo (cambia cuando se recalcula la serie)', 'area': 'Área de cada zona (km², terreno por encima de 1.000 m)',
        'cita': 'Cita', 'llic': 'Licencia: CC BY 4.0 (' + LLIC + '); las fuentes originales mantienen la suya.',
        'adreca': 'Dirección fija', 'unitats': 'Columnas y unidades', 'notes': 'Notas', 'marques': 'Valores de cota_flag y cota_X_flag', 'buit': 'Celda vacía = sin dato.',
        'cita_txt': 'Roca Camps, M. (2026). La neu en xifres: superfície nevada del Pirineu de Catalunya (método v{v}) [web y conjunto de datos]. ' + WEB,
        'dif_area': 'La misma área da {s2} km² con Sentinel-2 y {modis} km² con MODIS: la diferencia viene sobre todo del tamaño del píxel (30 m o 500 m) en los bordes de las zonas.',
    },
    'en': {
        'font': 'Source', 'actualitzat': 'Data updated', 'versio': 'Method version (metode_versio)',
        'calcul': 'Processing version (changes when the series is recomputed)', 'area': 'Area of each zone (km², terrain above 1,000 m)',
        'cita': 'Citation', 'llic': 'Licence: CC BY 4.0 (' + LLIC + '); original sources keep their own licences.',
        'adreca': 'Stable URL', 'unitats': 'Columns and units', 'notes': 'Notes', 'marques': 'Values of cota_flag and cota_X_flag', 'buit': 'Empty cell = no data.',
        'cita_txt': 'Roca Camps, M. (2026). La neu en xifres: superfície nevada del Pirineu de Catalunya [Snow in Numbers: snow cover of the Catalan Pyrenees] (method v{v}) [website and dataset]. ' + WEB,
        'dif_area': 'The same area is {s2} km² with Sentinel-2 and {modis} km² with MODIS: the difference comes mainly from the pixel size (30 m or 500 m) along the zone edges.',
    },
}

# Columnes comunes
C_ZONA = {
    'zona_id': {'ca': 'identificador curt de la zona: ' + ', '.join(ZONA_ID.values()) + ' (tot = les set zones juntes)',
                'es': 'identificador corto de la zona: ' + ', '.join(ZONA_ID.values()) + ' (tot = las siete zonas juntas)',
                'en': 'short zone identifier: ' + ', '.join(ZONA_ID.values()) + ' (tot = all seven zones together)'},
    'zona': {'ca': 'zona nivoclimàtica (ICGC); «Tota l\'àrea» = les set zones juntes',
             'es': 'zona nivoclimática (ICGC); «Tota l\'àrea» = las siete zonas juntas',
             'en': 'nivoclimatic zone (ICGC); "Tota l\'àrea" = all seven zones together'},
}
FLAGS = {
    'ok': {'ca': 'cota calculada i fiable', 'es': 'cota calculada y fiable', 'en': 'snow line computed and reliable'},
    'r2_baix': {'ca': 'cota calculada però l\'ajust és fluix (r2 < 0,7); el web no la mostra',
                'es': 'cota calculada pero el ajuste es flojo (r2 < 0,7); la web no la muestra',
                'en': 'snow line computed but the fit is weak (r2 < 0.7); the website does not show it'},
    'poca_neu': {'ca': 'cota calculada amb menys del 2 % de la zona nevat; el web no la mostra',
                 'es': 'cota calculada con menos del 2 % de la zona nevado; la web no la muestra',
                 'en': 'snow line computed with less than 2 % of the zone snow-covered; the website does not show it'},
    'no_arriba_50': {'ca': 'cap franja d\'altitud arriba al 50 % nevat: hi ha poca neu (cota buida)',
                     'es': 'ninguna franja de altitud llega al 50 % nevado: hay poca nieve (cota vacía)',
                     'en': 'no elevation band reaches 50 % snow cover: little snow (empty snow line)'},
    'no_fiable': {'ca': 'alguna franja d\'altitud passa del 50 % nevat, però no es pot ajustar una cota fiable (cota buida)',
                  'es': 'alguna franja de altitud supera el 50 % nevado, pero no se puede ajustar una cota fiable (cota vacía)',
                  'en': 'some elevation band exceeds 50 % snow cover, but no reliable snow line can be fitted (empty snow line)'},
    'sota_1000': {'ca': 'la cota és per sota dels 1.000 m, el límit inferior del càlcul: hi ha MOLTA neu (cota buida)',
                  'es': 'la cota está por debajo de 1.000 m, el límite inferior del cálculo: hay MUCHA nieve (cota vacía)',
                  'en': 'the snow line is below 1,000 m, the lower limit of the analysis: LOTS of snow (empty snow line)'},
    'sobre_3200': {'ca': 'la cota és per sobre dels 3.200 m, el límit superior del càlcul (cota buida)',
                   'es': 'la cota está por encima de 3.200 m, el límite superior del cálculo (cota vacía)',
                   'en': 'the snow line is above 3,200 m, the upper limit of the analysis (empty snow line)'},
    'sense_dades': {'ca': 'no hi ha prou terreny vist per calcular-la (cota buida)',
                    'es': 'no hay suficiente terreno visto para calcularla (cota vacía)',
                    'en': 'not enough visible terrain to compute it (empty snow line)'},
}
QUALITAT = {
    'ca': 'qualitat segons la part de la zona vista sense núvols: A ≥ %d %%, B %d–%d %%, C < %d %% (convenció pròpia, no validada; amb C, la xifra és sobretot una estimació de la part tapada)',
    'es': 'calidad según la parte de la zona vista sin nubes: A ≥ %d %%, B %d–%d %%, C < %d %% (convención propia, no validada; con C, la cifra es sobre todo una estimación de la parte tapada)',
    'en': 'quality from the share of the zone seen without clouds: A ≥ %d %%, B %d–%d %%, C < %d %% (own convention, not validated; with C the figure is mostly an estimate of the hidden part)',
}


def llegeix(rel):
    with open(os.path.join(DADES, rel), encoding='utf-8') as f:
        return json.load(f)


def qualitat(vist_pct):
    if vist_pct is None:
        return None
    return 'A' if vist_pct >= QUALITAT_A else ('B' if vist_pct >= QUALITAT_B else 'C')


def flag_cota(cota, text, r2=None, pct=None):
    if cota is not None:
        if r2 is not None and r2 < MIN_R2_COTA:
            return 'r2_baix'
        if pct is not None and pct < MIN_PCT_COTA:
            return 'poca_neu'
        return 'ok'
    t = text or ''
    if t.startswith('<'):
        return 'sota_1000'
    if t.startswith('>'):
        return 'sobre_3200'
    if '50' in t:
        return 'no_arriba_50'
    if 'fiable' in t:
        return 'no_fiable'
    return 'sense_dades'


def cela(v):
    if v is None or (isinstance(v, float) and v != v):
        return ''
    if isinstance(v, bool):
        return '1' if v else '0'
    s = str(v)
    return '"' + s.replace('"', '""') + '"' if re.search(r'[",\n;]', s) else s


def num_local(x, l, dec=None):
    if dec is None:
        dec = 0 if float(x).is_integer() else 1
    s = ('{:,.%df}' % dec).format(x)
    return s if l == 'en' else s.replace(',', ' ').replace('.', ',').replace(' ', '.')


def capcalera(l, nom, titol, font, actualitzat, versio, calcul, arees, columnes, notes, marques=None):
    t = T[l]
    out = ['# ' + titol[l], '# %s: %s' % (t['font'], font[l])]
    if actualitzat:
        out.append('# %s: %s' % (t['actualitzat'], actualitzat))
    out.append('# %s: %s' % (t['versio'], versio))
    if calcul is not None:
        out.append('# %s: %s' % (t['calcul'], calcul))
    if arees:
        out.append('# %s: %s' % (t['area'], ' · '.join('%s %s' % (ZONA_ID[z], num_local(a, l)) for z, a in arees)))
    out.append('# %s: %s' % (t['cita'], t['cita_txt'].format(v=versio.split('-')[0])))
    out.append('# ' + t['llic'])
    out.append('# %s: %sdades/csv/%s/%s' % (t['adreca'], WEB, l, nom))
    out.append('# %s:' % t['unitats'])
    for c, d in columnes:
        out.append('#   %s: %s' % (c, d[l]))
    if marques:
        out.append('# %s:' % t['marques'])
        for k, v in marques.items():
            out.append('#   %s: %s' % (k, v[l]))
    for n in notes:
        out.append('# %s: %s' % (t['notes'], n[l]))
    out.append('# ' + t['buit'])
    return out


def fitxer(nom, cap_fn, columnes, files):
    """Retorna {idioma: text} d'un CSV: capçalera traduïda + files idèntiques en tots els idiomes."""
    cos = [','.join(c for c, _ in columnes)] + [','.join(cela(v) for v in f) for f in files]
    for f in files:
        assert len(f) == len(columnes), (nom, f)
    return {l: '\ufeff' + '\r\n'.join(cap_fn(l) + cos) + '\r\n' for l in IDIOMES}


def d3(ca, es, en):
    return {'ca': ca, 'es': es, 'en': en}


# ---------------------------------------------------------------- 1. Sentinel-2 per zona i orientació
def sentinel2(arees_modis_tot):
    s = llegeix('serie.json')
    p = s.get('parametres') or {}
    if p.get('ndsi') not in VERSIO_S2:
        raise SystemExit('dades_csv.py: llindar NDSI %r sense versió de mètode a VERSIO_S2' % p.get('ndsi'))
    versio = VERSIO_S2[p['ndsi']]
    zones = s.get('zones') or []
    calcul = sorted({d.get('m') for d in s['dies'] if d.get('m') is not None})
    col = [
        ('data', d3('AAAA-MM-DD (dia de la imatge Sentinel-2)', 'AAAA-MM-DD (día de la imagen Sentinel-2)', 'YYYY-MM-DD (Sentinel-2 image date)')),
        ('zona_id', C_ZONA['zona_id']), ('zona', C_ZONA['zona']),
        ('visible_pct', d3('% de tota l\'àrea visible (sense núvols) a la imatge', '% de toda el área visible (sin nubes) en la imagen', '% of the whole area visible (cloud-free) in the image')),
        ('neu_observada_ha', d3('neu vista directament (ha)', 'nieve vista directamente (ha)', 'snow seen directly (ha)')),
        ('neu_estimada_ha', d3('neu estimada incloent-hi les parts tapades (ha)', 'nieve estimada incluyendo las partes tapadas (ha)', 'estimated snow including hidden parts (ha)')),
        ('nevat_pct', d3('% de la zona nevat (estimat)', '% de la zona nevado (estimado)', '% of the zone snow-covered (estimated)')),
        ('sense_dades_pct', d3('% de la zona sense dades (núvols o fora de la imatge)', '% de la zona sin datos (nubes o fuera de la imagen)', '% of the zone with no data (clouds or outside the image)')),
        ('qualitat', {l: QUALITAT[l] % (QUALITAT_A, QUALITAT_B, QUALITAT_A, QUALITAT_B) for l in IDIOMES}),
        ('cota_neu_m', d3('cota de neu de la zona: altitud on el 50 % del terreny és nevat (m)', 'cota de nieve de la zona: altitud donde el 50 % del terreno está nevado (m)', 'snow line of the zone: elevation where 50 % of the ground is snow-covered (m)')),
        ('cota_flag', d3('per què la cota és buida o si és fiable (vegeu les marques a sota)', 'por qué la cota está vacía o si es fiable (ver las marcas abajo)', 'why the snow line is empty or whether it is reliable (see flags below)')),
        ('r2', d3('qualitat de l\'ajust de la corba de la cota (0–1)', 'calidad del ajuste de la curva de la cota (0–1)', 'goodness of fit of the snow-line curve (0–1)')),
    ]
    for o, (ca, es, en) in [('N', ('nord', 'norte', 'north')), ('E', ('est', 'este', 'east')), ('S', ('sud', 'sur', 'south')), ('O', ('oest', 'oeste', 'west'))]:
        col.append(('cota_%s_m' % o, d3('cota de neu, orientació %s (m)' % ca, 'cota de nieve, orientación %s (m)' % es, 'snow line, %s aspect (m)' % en)))
        col.append(('cota_%s_flag' % o, d3('marca de la cota %s' % ca, 'marca de la cota %s' % es, 'flag of the %s snow line' % en)))
    files = []
    area = {z: [] for z in zones}
    for d in s['dies']:
        for z in zones:
            v = d['zones'].get(z)
            if not v:
                continue
            if v.get('pct_nevat') and v['pct_nevat'] > 30:
                area[z].append(v['neu_est_ha'] / v['pct_nevat'])        # ha / % = km²
            vist = None if v.get('pct_sense_dades') is None else 100 - v['pct_sense_dades']
            fila = [d['data'], ZONA_ID[z], z, d.get('visible'), v.get('neu_obs_ha'), v.get('neu_est_ha'), v.get('pct_nevat'),
                    v.get('pct_sense_dades'), qualitat(vist), v.get('cota'),
                    flag_cota(v.get('cota'), v.get('cota_text'), v.get('r2'), v.get('pct_nevat')), v.get('r2')]
            for o in 'NESO':
                oo = (v.get('orient') or {}).get(o) or {}
                fila += [oo.get('cota'), flag_cota(oo.get('cota'), oo.get('cota_text')) if oo else None]
            files.append(fila)
    arees = [(z, round(statistics.median(a))) for z, a in area.items() if a]
    s2_tot = dict(arees).get("Tota l'àrea")
    notes = [
        d3('Les cotes per orientació no porten r2; la seva marca només diu per què són buides (ok = calculada).',
           'Las cotas por orientación no llevan r2; su marca solo dice por qué están vacías (ok = calculada).',
           'Aspect snow lines carry no r2; their flag only says why they are empty (ok = computed).'),
        d3('Àrea derivada de les mateixes dades (mediana de neu_estimada_ha / nevat_pct); varia unes dècimes cada dia segons les vores de la imatge.',
           'Área derivada de los mismos datos (mediana de neu_estimada_ha / nevat_pct); varía unas décimas cada día según los bordes de la imagen.',
           'Area derived from the same data (median of neu_estimada_ha / nevat_pct); it varies by a few tenths each day with the image edges.'),
    ]
    if s2_tot and arees_modis_tot:
        notes.append({l: T[l]['dif_area'].format(s2=num_local(s2_tot, l, 0), modis=num_local(arees_modis_tot, l)) for l in IDIOMES})
    act = llegeix('actual.json')
    noves = nota_est.zones(act)
    if noves:       # no s'hi barregen: cada fila d'aquí és d'una imatge de tota l'àrea
        quines = ', '.join('%s %s' % (ZONA_ID[z], nota_est.dia(act, z)) for z in noves)
        on = WEB + 'dades/actual.json'
        notes.append(d3('Aquí només hi ha les imatges de tota l\'àrea. Algunes zones ja en tenen una de més nova (%s): les seves xifres són al bloc «est» de %s.' % (quines, on),
                        'Aquí solo están las imágenes de toda el área. Algunas zonas ya tienen una más reciente (%s): sus cifras están en el bloque «est» de %s.' % (quines, on),
                        'Only images of the whole area are listed here. Some zones already have a newer one (%s): their figures are in the "est" block of %s.' % (quines, on)))
    font = d3('Copernicus Sentinel-2 (ESA) processat amb Google Earth Engine; NDSI ≥ %s (%s al bosc), píxel %s m' % (p['ndsi'], p.get('ndsiBosc'), p.get('escala_m')),
              'Copernicus Sentinel-2 (ESA) procesado con Google Earth Engine; NDSI ≥ %s (%s en el bosque), píxel %s m' % (p['ndsi'], p.get('ndsiBosc'), p.get('escala_m')),
              'Copernicus Sentinel-2 (ESA) processed with Google Earth Engine; NDSI ≥ %s (%s in forest), %s m pixel' % (p['ndsi'], p.get('ndsiBosc'), p.get('escala_m')))
    titol = d3('Superfície nevada i cota de neu per zona i orientació (Sentinel-2), cada imatge des del 2017',
               'Superficie nevada y cota de nieve por zona y orientación (Sentinel-2), cada imagen desde 2017',
               'Snow-covered area and snow line by zone and aspect (Sentinel-2), every image since 2017')
    nom = 'neu_sentinel2_zones.csv'
    return {nom: fitxer(nom, lambda l: capcalera(l, nom, titol, font, s.get('actualitzat'), versio,
                                                 ', '.join(str(c) for c in calcul) or None, arees, col, notes, FLAGS), col, files)}


# ---------------------------------------------------------------- 2. Indicadors per temporada
FONT_CLIMA = d3('NASA MODIS (MOD10A1/MYD10A1) i, des del 2024-25, de novembre a febrer, VIIRS (NOAA-20 i Suomi NPP), Copernicus ERA5-Land, Meteocat XEMA',
                'NASA MODIS (MOD10A1/MYD10A1) y, desde 2024-25, de noviembre a febrero, VIIRS (NOAA-20 y Suomi NPP), Copernicus ERA5-Land, Meteocat XEMA',
                'NASA MODIS (MOD10A1/MYD10A1) and, since 2024-25, from November to February, VIIRS (NOAA-20 and Suomi NPP), Copernicus ERA5-Land, Meteocat XEMA')


def arees_modis(r):
    return [(z, a['total']) for z, a in (r.get('arees_km2') or {}).items() if z in ZONA_ID and a.get('total')]


def indicadors(r):
    col = [
        ('temporada', d3('any d\'inici (2025 = octubre 2025 – juliol 2026)', 'año de inicio (2025 = octubre 2025 – julio 2026)', 'start year (2025 = October 2025 – July 2026)')),
        ('zona_id', C_ZONA['zona_id']), ('zona', C_ZONA['zona']),
        ('completa', d3('1 = temporada acabada, 0 = en curs', '1 = temporada acabada, 0 = en curso', '1 = season finished, 0 = ongoing')),
        ('dies_neu', d3('dies de neu mitjans d\'un punt de la zona (MODIS)', 'días de nieve medios de un punto de la zona (MODIS)', 'mean snow days of a point in the zone (MODIS)')),
        ('dies_50', d3('dies amb més del 50 % de la zona nevada (MODIS)', 'días con más del 50 % de la zona nevada (MODIS)', 'days with more than 50 % of the zone snow-covered (MODIS)')),
        ('sup_max_km2', d3('superfície nevada màxima (km², MODIS)', 'superficie nevada máxima (km², MODIS)', 'maximum snow-covered area (km², MODIS)')),
        ('data_sup_max', d3('data de la superfície màxima', 'fecha de la superficie máxima', 'date of the maximum area')),
        ('inici', d3('inici del mantell continu', 'inicio del manto continuo', 'start of the continuous snowpack')),
        ('fusio', d3('data en què es fon la meitat de la neu', 'fecha en que se funde la mitad de la nieve', 'date when half of the snow has melted')),
        ('vel_fusio_km2_dia', d3('velocitat de fusió (km²/dia)', 'velocidad de fusión (km²/día)', 'melt rate (km²/day)')),
        ('albedo_primavera_pct', d3('albedo mitjà de la neu a març-abril (%, MODIS)', 'albedo medio de la nieve en marzo-abril (%, MODIS)', 'mean snow albedo in March-April (%, MODIS)')),
        ('swe_max_mm', d3('màxim d\'aigua a la neu (mm, ERA5-Land)', 'máximo de agua en la nieve (mm, ERA5-Land)', 'maximum snow water equivalent (mm, ERA5-Land)')),
        ('data_swe_max', d3('data del màxim d\'aigua', 'fecha del máximo de agua', 'date of the maximum SWE')),
        ('swe_max_hm3', d3('màxim d\'aigua a la neu (hm³, ERA5-Land)', 'máximo de agua en la nieve (hm³, ERA5-Land)', 'maximum snow water equivalent (hm³, ERA5-Land)')),
        ('fi_neu_swe', d3('primer dia que l\'aigua de la neu baixa del 10 % del màxim de la temporada', 'primer día en que el agua de la nieve baja del 10 % del máximo de la temporada', 'first day snow water falls below 10 % of the season maximum')),
        ('fusio_mm_dia', d3('fusió mitjana (mm/dia, ERA5-Land)', 'fusión media (mm/día, ERA5-Land)', 'mean melt (mm/day, ERA5-Land)')),
        ('neu_caiguda_mm', d3('neu caiguda a la temporada (mm d\'aigua, ERA5-Land)', 'nieve caída en la temporada (mm de agua, ERA5-Land)', 'snowfall in the season (mm water equivalent, ERA5-Land)')),
        ('t_hivern_c', d3('temperatura mitjana desembre-febrer per sobre dels 1.000 m (°C, ERA5-Land)', 'temperatura media diciembre-febrero por encima de 1.000 m (°C, ERA5-Land)', 'mean December-February temperature above 1,000 m (°C, ERA5-Land)')),
        ('isoterma_hivern_m', d3('isoterma de 0 °C mitjana desembre-març (m, XEMA; només tota l\'àrea)', 'isoterma de 0 °C media diciembre-marzo (m, XEMA; solo toda el área)', 'mean December-March 0 °C isotherm (m, XEMA; whole area only)')),
    ]
    K = ['dies_neu', 'dies_50', 'sup_max_km2', 'data_max', 'inici', 'fusio', 'vel_fusio_km2_dia', 'albedo_primavera',
         'swe_max_mm', 'data_swe_max', 'swe_max_hm3', 'fi_neu_swe', 'fusio_mm_dia', 'neu_caiguda_mm', 't_hivern', 'isoterma_hivern']
    files = []
    for a in r['temporades']:
        ind = r['indicadors'].get(str(a)) or r['indicadors'].get(a) or {}
        for z in r['zones']:
            v = ind.get(z)
            if not v:
                continue
            files.append([a, ZONA_ID[z], z, 1 if v.get('complet') else 0] + [v.get(k) for k in K])
    notes = [d3('Els valors de la temporada en curs són provisionals: els de MODIS inclouen els últims dies tapats per núvols, estimats amb l\'últim valor vist.',
                'Los valores de la temporada en curso son provisionales: los de MODIS incluyen los últimos días nublados, estimados con el último valor visto.',
                'Values for the ongoing season are provisional: the MODIS ones include the latest cloudy days, estimated from the last value seen.'),
             d3('MODIS: un píxel de 500 m és neu si NDSI ≥ 0,4; dies amb menys del 50 % clar, interpolats.',
                'MODIS: un píxel de 500 m es nieve si NDSI ≥ 0,4; días con menos del 50 % despejado, interpolados.',
                'MODIS: a 500 m pixel is snow if NDSI ≥ 0.4; days less than 50 % clear are interpolated.'),
             d3('Des del 2024-25, de novembre a febrer, la superfície nevada surt de VIIRS i no de MODIS. La sèrie sense corregir és a ' + WEB + 'dades/clima/viirs/AAAA.json.',
                'Desde 2024-25, de noviembre a febrero, la superficie nevada sale de VIIRS y no de MODIS. La serie sin corregir está en ' + WEB + 'dades/clima/viirs/AAAA.json.',
                'Since 2024-25, from November to February, snow-covered area comes from VIIRS, not MODIS. The uncorrected series is at ' + WEB + 'dades/clima/viirs/YYYY.json.')]
    titol = d3('Indicadors de neu per temporada i zona, des del 2000', 'Indicadores de nieve por temporada y zona, desde 2000', 'Snow indicators by season and zone, since 2000')
    nom = 'indicadors_temporada.csv'
    return {nom: fitxer(nom, lambda l: capcalera(l, nom, titol, FONT_CLIMA, r.get('actualitzat'), VERSIO_MODIS, None, arees_modis(r), col, notes), col, files)}


# ---------------------------------------------------------------- 3. Diari per temporada (MODIS + ERA5-Land + XEMA)
COL_DIARI = [
    ('data', d3('AAAA-MM-DD', 'AAAA-MM-DD', 'YYYY-MM-DD')),
    ('temporada', d3('any d\'inici de la temporada', 'año de inicio de la temporada', 'season start year')),
    ('zona_id', C_ZONA['zona_id']), ('zona', C_ZONA['zona']),
    ('modis_clar_pct', d3('% de tota l\'àrea sense núvols a MODIS (igual per a totes les zones)', '% de toda el área sin nubes en MODIS (igual para todas las zonas)', '% of the whole area cloud-free in MODIS (same for all zones)')),
    ('neu_pct', d3('superfície nevada (% de la zona, MODIS, interpolat entre dies ennuvolats i suavitzat)', 'superficie nevada (% de la zona, MODIS, interpolado entre días nublados y suavizado)', 'snow-covered area (% of the zone, MODIS, interpolated across cloudy days and smoothed)')),
    ('neu_N_pct', d3('% nevat orientació nord', '% nevado orientación norte', '% snow-covered, north aspect')),
    ('neu_E_pct', d3('% nevat orientació est', '% nevado orientación este', '% snow-covered, east aspect')),
    ('neu_S_pct', d3('% nevat orientació sud', '% nevado orientación sur', '% snow-covered, south aspect')),
    ('neu_O_pct', d3('% nevat orientació oest', '% nevado orientación oeste', '% snow-covered, west aspect')),
    ('albedo_pct', d3('albedo de la neu (%, MODIS)', 'albedo de la nieve (%, MODIS)', 'snow albedo (%, MODIS)')),
    ('swe_mm', d3('aigua a la neu (mm, ERA5-Land)', 'agua en la nieve (mm, ERA5-Land)', 'snow water equivalent (mm, ERA5-Land)')),
    ('neu_caiguda_mm', d3('neu caiguda el dia (mm d\'aigua, ERA5-Land)', 'nieve caída el día (mm de agua, ERA5-Land)', 'snowfall that day (mm water equivalent, ERA5-Land)')),
    ('fusio_mm', d3('fusió del dia (mm d\'aigua, ERA5-Land)', 'fusión del día (mm de agua, ERA5-Land)', 'melt that day (mm water equivalent, ERA5-Land)')),
    ('isoterma_0_m', d3('isoterma de 0 °C (m, estacions XEMA; igual per a totes les zones)', 'isoterma de 0 °C (m, estaciones XEMA; igual para todas las zonas)', '0 °C isotherm (m, XEMA stations; same for all zones)')),
]


def sumadies(iso, n):
    import datetime
    return (datetime.date.fromisoformat(iso) + datetime.timedelta(days=n)).isoformat()


def diari(any_ini, t):
    n = len((t.get('modis') or {}).get('clar') or [])
    mz, ez, x = (t.get('modis') or {}).get('zones') or {}, t.get('era5') or {}, t.get('xema') or {}
    files = []
    for z in t['zones']:
        m, e = mz.get(z) or {}, ez.get(z) or {}

        def g(arr, i):
            return arr[i] if arr and i < len(arr) else None
        # Temporada en curs: passat l'últim dia que es va veure mitja zona, la sèrie només en repeteix el valor. No és cap dada.
        fi = cronica.ultim_vist(t, z) if m.get('total') else -1
        for i in range(n):
            neu = [g(m.get(k), i) if i <= fi else None for k in ('total', 'N', 'E', 'S', 'O')]
            files.append([sumadies(t['inici'], i), t['temporada'], ZONA_ID[z], z, t['modis']['clar'][i]] + neu + [g(m.get('albedo'), i),
                          g(e.get('swe'), i), g(e.get('neu'), i), g(e.get('fusio'), i), g(x.get('isoterma'), i)])
    seg = '%d-%s' % (any_ini, str(any_ini + 1)[2:])
    titol = d3('Neu diària per zona, temporada %s: superfície nevada, albedo, aigua a la neu i isoterma' % seg,
               'Nieve diaria por zona, temporada %s: superficie nevada, albedo, agua en la nieve e isoterma' % seg,
               'Daily snow by zone, %s season: snow-covered area, albedo, snow water and isotherm' % seg)
    notes = [d3('Dies posteriors a l\'última actualització buits. Temporada en curs: provisional.',
                'Días posteriores a la última actualización vacíos. Temporada en curso: provisional.',
                'Days after the last update are empty. Ongoing season: provisional.'),
             d3('MODIS: un píxel de 500 m és neu si NDSI ≥ 0,4; els dies amb menys del 50 % clar a la zona s\'interpolen.',
                'MODIS: un píxel de 500 m es nieve si NDSI ≥ 0,4; los días con menos del 50 % despejado en la zona se interpolan.',
                'MODIS: a 500 m pixel is snow if NDSI ≥ 0.4; days less than 50 % clear in the zone are interpolated.'),
             d3('Des del 2024-25, de novembre a febrer, la superfície nevada surt de VIIRS i no de MODIS. La sèrie sense corregir és a ' + WEB + 'dades/clima/viirs/AAAA.json.',
                'Desde 2024-25, de noviembre a febrero, la superficie nevada sale de VIIRS y no de MODIS. La serie sin corregir está en ' + WEB + 'dades/clima/viirs/AAAA.json.',
                'Since 2024-25, from November to February, snow-covered area comes from VIIRS, not MODIS. The uncorrected series is at ' + WEB + 'dades/clima/viirs/YYYY.json.')]
    if not t.get('complet'):
        notes.insert(1, d3('La superfície nevada de cada zona (neu_pct i neu_X_pct) s\'atura a l\'últim dia que se n\'ha vist almenys la meitat; els dies tapats de després són buits.',
                           'La superficie nevada de cada zona (neu_pct y neu_X_pct) se detiene en el último día en que se ha visto al menos la mitad; los días nublados posteriores están vacíos.',
                           'The snow-covered area of each zone (neu_pct and neu_X_pct) stops at the last day when at least half of it was seen; the cloudy days after that are empty.'))
    nom = 'neu_diaria_temporada_%d.csv' % any_ini
    arees = [(z, a['total']) for z, a in (t.get('arees_km2') or {}).items() if z in ZONA_ID and a.get('total')]
    return {nom: fitxer(nom, lambda l: capcalera(l, nom, titol, FONT_CLIMA, t.get('actualitzat'), VERSIO_MODIS, t.get('versio'), arees, COL_DIARI, notes),
                        COL_DIARI, files)}


# ---------------------------------------------------------------- 4. Aigua a la neu per conca (BETA)
def swe(s2_versio):
    col = [
        ('data', d3('AAAA-MM-DD (setmanal)', 'AAAA-MM-DD (semanal)', 'YYYY-MM-DD (weekly)')),
        ('temporada', d3('any d\'inici de la temporada', 'año de inicio de la temporada', 'season start year')),
        ('zona_id', C_ZONA['zona_id']), ('zona', C_ZONA['zona']),
        ('area_km2', d3('superfície de la zona (km²)', 'superficie de la zona (km²)', 'zone area (km²)')),
        ('neu_km2', d3('superfície nevada (km², Sentinel-2)', 'superficie nevada (km², Sentinel-2)', 'snow-covered area (km², Sentinel-2)')),
        ('vist', d3('fracció de la zona vista sense núvols (0–1)', 'fracción de la zona vista sin nubes (0–1)', 'fraction of the zone seen cloud-free (0–1)')),
        ('qualitat', {l: QUALITAT[l] % (QUALITAT_A, QUALITAT_B, QUALITAT_A, QUALITAT_B) for l in IDIOMES}),
        ('swe_mm', d3('aigua a la neu (mm), model Sentinel-2 + gruix XEMA', 'agua en la nieve (mm), modelo Sentinel-2 + espesor XEMA', 'snow water equivalent (mm), Sentinel-2 + XEMA snow depth model')),
        ('swe_hm3', d3('aigua a la neu (hm³)', 'agua en la nieve (hm³)', 'snow water equivalent (hm³)')),
        ('gruix_cm', d3('gruix de neu mitjà estimat allà on hi ha neu (cm)', 'espesor de nieve medio estimado donde hay nieve (cm)', 'estimated mean snow depth where there is snow (cm)')),
        ('era5_swe_mm', d3('aigua a la neu segons ERA5-Land (mm), per comparar', 'agua en la nieve según ERA5-Land (mm), para comparar', 'snow water equivalent from ERA5-Land (mm), for comparison')),
        ('era5_swe_hm3', d3('aigua a la neu segons ERA5-Land (hm³)', 'agua en la nieve según ERA5-Land (hm³)', 'snow water equivalent from ERA5-Land (hm³)')),
        ('ref_gruix_cm', d3('gruix mitjà a les estacions XEMA de referència (cm)', 'espesor medio en las estaciones XEMA de referencia (cm)', 'mean snow depth at the XEMA reference stations (cm)')),
        ('n_estacions', d3('estacions de referència amb dada', 'estaciones de referencia con dato', 'reference stations with data')),
    ]
    files, act, versions = [], '', set()
    carpeta = os.path.join(DADES, 'swe_alta')
    for f in sorted(os.listdir(carpeta)):
        m = re.match(r'temporada_(\d{4})\.json$', f)
        if not m:
            continue
        t = llegeix('swe_alta/' + f)
        act = max(act, t.get('generat') or '')
        versions.add(t.get('versio'))
        for d in sorted(t['dies']):
            v = t['dies'][d]
            zs = v.get('zones') or {}
            for z in sorted(zs, key=lambda z: list(ZONA_ID).index(z)):
                w = zs[z]
                if not w:
                    continue
                files.append([d, t['temporada'], ZONA_ID[z], z, w.get('km2'), w.get('neu_km2'), w.get('vist'),
                              qualitat(None if w.get('vist') is None else 100 * w['vist']),
                              w.get('swe_mm'), w.get('hm3'), w.get('gruix_cm'), w.get('era5_mm'), w.get('era5_hm3'), v.get('ref_cm'), v.get('n_ref')])
    titol = d3('Aigua a la neu (SWE) per conca, d\'alta resolució, setmana a setmana des del 2016 (BETA)',
               'Agua en la nieve (SWE) por cuenca, de alta resolución, semana a semana desde 2016 (BETA)',
               'Snow water equivalent (SWE) by basin, high resolution, weekly since 2016 (BETA)')
    font = d3('Copernicus Sentinel-2 + gruix de neu de la XEMA (Meteocat), comparat amb Copernicus ERA5-Land',
              'Copernicus Sentinel-2 + espesor de nieve de la XEMA (Meteocat), comparado con Copernicus ERA5-Land',
              'Copernicus Sentinel-2 + XEMA snow depth (Meteocat), compared with Copernicus ERA5-Land')
    notes = [d3('Estimació BETA, no validada; vegeu ' + WEB + 'hidrologia.html.', 'Estimación BETA, no validada; ver ' + WEB + 'es/hidrologia.html.',
                'BETA estimate, not validated; see ' + WEB + 'en/hidrologia.html.'),
             d3('Abans del 15-11-2021 la sèrie és incompleta: el gruix es va corregir (mm a cm) el 22-12-2026, però falten moltes setmanes, sovint les de més neu. Una setmana que falta no vol dir sense neu. No en calculis màxims ni mitjanes de temporada.',
                'Antes del 15-11-2021 la serie está incompleta: el espesor se corrigió (mm a cm) el 22-12-2026, pero faltan muchas semanas, a menudo las de más nieve. Que falte una semana no significa que no hubiera nieve. No calcules máximos ni medias de temporada.',
                'Before 2021-11-15 the series is incomplete: snow depth was corrected (mm to cm) on 2026-12-22, but many weeks are missing, often the snowiest ones. A missing week does not mean no snow. Do not compute season maxima or means.')]
    nom = 'aigua_neu_conques.csv'
    calc = ', '.join(str(v) for v in sorted(x for x in versions if x is not None)) or None
    return {nom: fitxer(nom, lambda l: capcalera(l, nom, titol, font, act, s2_versio, calc, None, col, notes), col, files)}


# ---------------------------------------------------------------- 5. Parcs naturals, setmana a setmana (scripts/parcs.py)
def llegeix_csv(l, nom):
    with open(os.path.join(SORTIDA, l, nom), encoding='utf-8', newline='') as f:
        return f.read()


def parcs(s2_versio):
    d = llegeix('parcs.json')
    P = d['parcs']
    ids = d['columnes_setmanes'][2]
    per = {p['id']: p for p in P}
    col = [
        ('data', d3('AAAA-MM-DD: diumenge del mapa setmanal, o dia de la imatge a la fila «imatge»', 'AAAA-MM-DD: domingo del mapa semanal, o día de la imagen en la fila «imatge»', 'YYYY-MM-DD: Sunday of the weekly map, or image date in the "imatge" row')),
        ('tipus', d3('setmanal = última observació clara dels 14 dies anteriors (píxel de ~72 m); imatge = l\'última imatge clara de tota l\'àrea i, si el parc en té una de més nova, també aquesta (píxel de ~20 m)',
                     'setmanal = última observación clara de los 14 días anteriores (píxel de ~72 m); imatge = la última imagen clara de toda el área y, si el parque tiene una más reciente, también esta (píxel de ~20 m)',
                     'setmanal = latest clear observation of the previous 14 days (~72 m pixel); imatge = the latest clear image of the whole area and, if the park has a newer one, that one too (~20 m pixel)')),
        ('parc_id', d3('identificador curt del parc: ', 'identificador corto del parque: ', 'short park identifier: ')),
        ('parc', d3('nom del parc (ICGC)', 'nombre del parque (ICGC)', 'park name (ICGC)')),
        ('km2_ambit', d3('part del parc on es calcula la neu: dins de les set zones i a 1.000 m o més (km²)', 'parte del parque donde se calcula la nieve: dentro de las siete zonas y a 1.000 m o más (km²)', 'part of the park where snow is computed: inside the seven zones and at 1,000 m or above (km²)')),
        ('neu_km2', d3('superfície nevada (km²); on hi ha núvols, estimada amb el % de la mateixa franja de 100 m. Buida si no es veu més de la meitat del parc',
                       'superficie nevada (km²); donde hay nubes, estimada con el % de la misma franja de 100 m. Vacía si no se ve más de la mitad del parque',
                       'snow-covered area (km²); under clouds, estimated from the same 100 m band. Empty if more than half the park is hidden')),
        ('nevat_pct', d3('% de km2_ambit nevat', '% de km2_ambit nevado', '% of km2_ambit covered by snow')),
    ]
    col[2] = (col[2][0], {l: col[2][1][l] + ', '.join(ids) for l in IDIOMES})
    files = []
    for data, _, vals in d['setmanes']:
        for i, v in zip(ids, vals):
            a = per[i]['km2_ambit']
            files.append([data, 'setmanal', i, per[i]['nom'], a, v, None if v is None else round(v / a * 100, 1)])
    for p in P:
        files.append([d['data'], 'imatge', p['id'], p['nom'], p['km2_ambit'], p.get('neu_km2'), p.get('pct_nevat')])
    for p in P:         # els parcs que ja tenen una imatge més nova que la de tota l'àrea: una fila més, amb la seva data
        if p.get('est'):
            q = {**p, **p['est']}
            files.append([q['data'], 'imatge', q['id'], q['nom'], q['km2_ambit'], q.get('neu_km2'), q.get('pct_nevat')])
    font = d3('Copernicus Sentinel-2 (ESA); límits: Institut Cartogràfic i Geològic de Catalunya (ICGC, CC BY 4.0)', 'Copernicus Sentinel-2 (ESA); límites: Institut Cartogràfic i Geològic de Catalunya (ICGC, CC BY 4.0)', 'Copernicus Sentinel-2 (ESA); boundaries: Institut Cartogràfic i Geològic de Catalunya (ICGC, CC BY 4.0)')
    titol = d3('Superfície nevada als parcs naturals del Pirineu català, setmana a setmana des del 2017 (novembre a maig)',
               'Superficie nevada en los parques naturales del Pirineo catalán, semana a semana desde 2017 (noviembre a mayo)',
               'Snow-covered area in the natural parks of the Catalan Pyrenees, week by week since 2017 (November to May)')
    nom = 'neu_parcs_naturals.csv'
    if llegeix('actual.json').get('origen') == 'reserva':      # als CSV només hi va el càlcul habitual (qualitat/recalcul/publica.py)
        return {nom: {l: llegeix_csv(l, nom) for l in IDIOMES}}
    return {nom: fitxer(nom, lambda l: capcalera(l, nom, titol, font, d['data'], s2_versio, d.get('m'), None, col, []), col, files)}


def tots():
    r = llegeix('clima/resum.json')
    tot_modis = ((r.get('arees_km2') or {}).get("Tota l'àrea") or {}).get('total')
    sortida = {}
    sortida.update(sentinel2(tot_modis))
    s2_versio = VERSIO_S2[llegeix('serie.json')['parametres']['ndsi']]
    sortida.update(indicadors(r))
    for f in sorted(os.listdir(os.path.join(DADES, 'clima'))):
        m = re.match(r'temporada_(\d{4})\.json$', f)
        if m:
            sortida.update(diari(int(m.group(1)), llegeix('clima/' + f)))
    sortida.update(swe(s2_versio))
    if os.path.exists(os.path.join(DADES, 'parcs.json')):
        sortida.update(parcs(s2_versio))
    return sortida, s2_versio


def index_json(sortida, s2_versio):
    """dades/csv/index.json: llista de fitxers, per poder-los descobrir des d'un programa."""
    return json.dumps({
        'descripcio': 'CSV estables de La neu en xifres. Mateixes files a ca/, es/ i en/; només canvia la capçalera (#).',
        'metode_versio': {'sentinel2': s2_versio, 'modis': VERSIO_MODIS},
        'llicencia': LLIC,
        'idiomes': IDIOMES,
        'fitxers': sorted(sortida),
        'url': WEB + 'dades/csv/{idioma}/{fitxer}',
    }, ensure_ascii=False, indent=1) + '\n'


def data_dataset():
    """dateModified dels Dataset (JSON-LD) de la portada i de Clima en els tres idiomes = dia de les dades.
    Retorna {ruta: html nou} només dels fitxers que canvien. Es toca únicament el bloc que porta el @id del Dataset."""
    dies = {'index.html': (llegeix('serie.json').get('actualitzat') or '')[:10],
            'clima.html': (llegeix('clima/resum.json').get('actualitzat') or '')[:10]}
    canvis = {}
    for pag, dia in dies.items():
        if not re.match(r'\d{4}-\d{2}-\d{2}$', dia):
            continue
        ident = WEB + ('' if pag == 'index.html' else pag) + '#dataset'
        for l in IDIOMES:
            ruta = os.path.join(ARREL, pag if l == 'ca' else os.path.join(l, pag))
            if not os.path.exists(ruta):
                continue
            with open(ruta, encoding='utf-8') as f:
                html = f.read()

            def bloc(m):
                b = m.group(0)
                if '"' + ident + '"' not in b:
                    return b
                return re.sub(r'("dateModified":\s*")\d{4}-\d{2}-\d{2}(")', lambda x: x.group(1) + dia + x.group(2), b)
            nou = re.sub(r'<script type="application/ld\+json">.*?</script>', bloc, html, flags=re.S)
            if nou != html:
                canvis[ruta] = nou
    return canvis


def main():
    comprova = '--comprova' in sys.argv
    sortida, s2_versio = tots()
    objectiu = {}
    for nom, per_l in sortida.items():
        for l, txt in per_l.items():
            objectiu[os.path.join(SORTIDA, l, nom)] = txt
    idx = index_json(sortida, s2_versio)
    objectiu[os.path.join(SORTIDA, 'index.json')] = idx
    canviats = []
    for ruta, txt in sorted(objectiu.items()):
        try:
            with open(ruta, encoding='utf-8', newline='') as f:
                ara = f.read()
        except FileNotFoundError:
            ara = None
        if ara != txt:
            canviats.append(os.path.relpath(ruta, ARREL))
            if not comprova:
                os.makedirs(os.path.dirname(ruta), exist_ok=True)
                with open(ruta, 'w', encoding='utf-8', newline='') as f:
                    f.write(txt)
    for ruta, html in data_dataset().items():
        canviats.append(os.path.relpath(ruta, ARREL))
        if not comprova:
            with open(ruta, 'w', encoding='utf-8') as f:
                f.write(html)
    sobrers = []
    for l in IDIOMES:
        d = os.path.join(SORTIDA, l)
        if os.path.isdir(d):
            sobrers += [os.path.join(d, f) for f in os.listdir(d) if f.endswith('.csv') and os.path.join(d, f) not in objectiu]
    if comprova:
        if canviats or sobrers:
            print('CSV no al dia:', *(canviats + [os.path.relpath(x, ARREL) for x in sobrers]), sep='\n  ')
            sys.exit(1)
        print('CSV al dia (%d fitxers).' % len(objectiu))
        return
    for x in sobrers:
        os.remove(x)
    print('CSV: %d fitxers, %d canviats, %d esborrats.' % (len(objectiu), len(canviats), len(sobrers)))


if __name__ == '__main__':
    main()
