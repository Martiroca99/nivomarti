"""Informe mensual de la neu: dues pàgines A4 en PDF, en català, castellà i anglès, per a premsa i tècnics.

  python scripts/informe_mensual.py --cal              # diu quins mesos s'han de fer (surt amb 0 i «cal=…» per al workflow)
  python scripts/informe_mensual.py                    # fa els que calguin
  python scripts/informe_mensual.py --mes 2026-11      # torna a fer un mes
  python scripts/informe_mensual.py --mes 2026-11 --prova /tmp/x   # a una altra carpeta, sense tocar res del web

No fa servir Earth Engine ni calcula res de nou: les xifres surten de scripts/cronica.py (Dades, cronica), és a dir, les
mateixes funcions i el mateix criteri que la crònica setmanal i la portada, aplicats a l'últim dia del mes.
  - superfície, cota, zones i «% de l'habitual»: Sentinel-2 (dades/serie.json, dades/perfils.json);
  - nevades i fusions ràpides: dades/episodis.json (MODIS i ERA5-Land), sempre etiquetades com a context;
  - mapa: el fotograma desat de l'última imatge clara del mes (dades/timelapse/imatges.json).
L'aigua a la neu (BETA) i la isoterma no hi són expressament: encara no estan prou contrastades per a un document citable.

Escriu:
  informes/neu-pirineu-AAAA-MM_<ca|es|en>.pdf
  dades/informes/AAAA-MM.json     les xifres publicades (per saber si canvien)
  dades/informes/index.json       llista per a premsa.html, la més nova primer

Quan: del dia 3 al 12 del mes següent, tan bon punt MODIS i ERA5-Land (que van uns 5 i 8 dies tard) cobreixen tot el mes; el
dia 12 es fa igualment. De novembre a maig, que és la temporada de la sèrie Sentinel-2. Si les xifres Sentinel-2 d'un mes ja publicat de la temporada en curs canvien
(p. ex. un recàlcul amb un altre llindar NDSI), l'informe es refà i hi diu «Revisat el …»: sempre quadra amb el web.
"""
import base64
import calendar
import datetime as dt
import html
import io
import json
import os
import re
import sys

import credits
import cronica as C
import franges_ha
import gruix_estacions

ARREL = C.ARREL
TOT = C.TOT
IDI = C.IDI
DIA_PUBLICACIO, DIA_LIMIT = 3, 12
MESOS_TEMPORADA = (11, 12, 1, 2, 3, 4, 5)
PRIMER_MES = '2026-11'                 # el primer informe publicat
ZONES = ['Aran - Franja Nord de la Pallaresa', 'Ribagorçana - Vall Fosca', 'Pallaresa', 'Perafita - Puigpedrós',
         'Vessant Nord del Cadí - Moixeró', 'Ter - Freser', 'Prepirineu']
# Regles de la cota: les mateixes que la portada, panell.html i butlleti.html (cotes, fiable) i scripts/franges_ha.py (on comença la neu)
MIN_PCT_COTA, MIN_R2_COTA, COTA_TOP = 2, 0.7, 3100
MAX_EPISODIS = 6
NB = '\u00a0'
f, nf, esc = C.f, C.nf, html.escape

NOM_MES = {'ca': ['gener', 'febrer', 'març', 'abril', 'maig', 'juny', 'juliol', 'agost', 'setembre', 'octubre', 'novembre', 'desembre'],
           'es': ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
           'en': C.MESOS['en']}
MES_CURT = {'ca': ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'],
            'es': ['ene.', 'feb.', 'mar.', 'abr.', 'may.', 'jun.', 'jul.', 'ag.', 'sept.', 'oct.', 'nov.', 'dic.'],
            'en': ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']}

T = {
    'ca': {
        'marca': 'La neu en xifres', 'sub': 'Informe mensual · Pirineu de Catalunya', 'web': 'laneuenxifres.cat',
        'acaba': '{0} acaba amb {1} km² nevats', 'nomes': '{0}: {1} km² nevats el dia {2}',
        'lead': 'El {0}, la superfície nevada era {1} % de l\'habitual per a la data: {2}.',
        'lead_no': 'Encara no es pot comparar amb l\'habitual: per a aquestes dates sol haver-hi molt poca neu o falten imatges clares.',
        't_pos': '%s de %d', 't_pos_d': 'temporades, de més a menys neu;',
        't_sup': 'de superfície nevada el {0}, {1} % del terreny per sobre dels 1.000 m', 't_hab': 'de l\'habitual el {0}: {1} km²{4}, amb una mitjana de {2} km² en {3} temporades',
        'interp': ' (interpolats)', 't_hab_no': 'de l\'habitual: encara no es pot dir', 't_max': 'màxim del mes, el {0}', 't_cota': 'cota de neu a l\'obaga; a la solana, {0}', 'inici': 'neu a partir de {0}', 'poca': 'poca neu',
        'h_mes': 'Com ha anat el mes', 'h_temp': 'La temporada, comparada amb les anteriors', 'h_zones': 'Per zones, a l\'última imatge clara del mes ({0})',
        'h_alt': 'Terreny nevat segons l\'altitud', 'h_im': 'Imatges clares del mes', 'h_ep': 'Nevades i fusions ràpides del mes', 'h_met': 'Mètode i límits',
        'n1': 'Aquest mes Sentinel-2 només ha deixat una imatge clara (almenys el 90 % del terreny visible), la del {0}: {1} km² nevats.',
        'n': 'Sentinel-2 ha deixat {0} imatges clares (almenys el 90 % del terreny visible). La superfície nevada ha passat de {1} km² el {2} a {3} km² el {4}',
        'mm': ', amb un màxim de {0} km² el {1} i un mínim de {2} km² el {3}.', 'max': ', amb un màxim de {0} km² el {1}.', 'min': ', amb un mínim de {0} km² el {1}.', 'no': '.',
        'z_hab': ' Respecte a l\'habitual de cada zona, els valors van {0} % {1} {2} % {3}.',
        'pos': 'El {0}, era la {1} temporada amb més neu de les {2} que es poden comparar per a aquesta data.', 'pos1': 'El {0}, era la temporada amb més neu de les {2} que es poden comparar per a aquesta data.',
        'posn': 'El {0}, era la temporada amb menys neu de les {2} que es poden comparar per a aquesta data.',
        'fa_any': ' Un any abans, el {0}, n\'hi havia uns {1} km².', 'modis': ' Amb els satèl·lits MODIS i VIIRS, de menys detall però amb dades des del 2000, és la {0} amb més neu de {1}.',
        'mapa': 'Mapa de neu del {0}. En blau, la neu detectada. Fons: Sentinel-2.', 'mapa_no': 'No hi ha cap mapa desat d\'aquest mes.',
        'l_ara': 'temporada {0}', 'l_mitj': 'mitjana de les anteriors', 'l_rang': 'entre la que menys i la que més', 'eix': 'Superfície nevada (km²), Sentinel-2. Els punts són les imatges clares; ombrejat, el mes de l\'informe.',
        'c': ['Zona', 'km²', '% nevat', 'Màxim del mes', '% de l\'habitual', 'Cota 50 %', 'Obaga (N)', 'Solana (S)'], 'tot': 'Tot el Pirineu de Catalunya',
        'zn': 'Cotes en metres, on més de la meitat del terreny és nevat; «≈», altitud on comença la neu quan no es pot donar una cota del 50 % fiable. El % de l\'habitual és del {0}; «–», sense prou neu habitual o imatges per comparar.',
        'zn0': 'Cotes en metres, on més de la meitat del terreny és nevat; «≈», altitud on comença la neu quan no es pot donar una cota del 50 % fiable.', 'tapada': 'tapada',
        'ci': ['Dia', 'Visible', 'km²', '% nevat'], 'nuv': 'A més, {0} amb més núvols, fora de les xifres del mes.', 'nuv1': '1 imatge', 'nuvn': '{0} imatges',
        'altn': '% del terreny nevat, {0}', 'l_tot': 'tot', 'l_n': 'obaga (N)', 'l_s': 'solana (S)',
        'ce': ['Dies', 'Episodi', 'Canvi de superfície', 'Comprovat amb Sentinel-2'], 'nevada': 'nevada', 'fusio': 'fusió ràpida', 'si': 'sí', 'na': 'sense imatges',
        'ep0': 'No s\'hi ha detectat cap gran nevada ni cap fusió ràpida.',
        'epf': 'Dades de context fins al {0}: les nevades i les fusions dels dies següents del mes encara no hi poden sortir.', 'epn': 'Context: MODIS i VIIRS (500 m) i ERA5-Land. Els km² no es poden comparar directament amb els de Sentinel-2.',
        'met': ['La neu es detecta a les imatges Sentinel-2 (ESA/Copernicus) amb l\'índex NDSI (llindar general {0}) i la màscara de núvols Cloud Score+; la superfície es calcula a 30 m, per sobre dels 1.000 m, i inclou una estimació de la part tapada. «Habitual» és la mitjana de les altres temporades des del 2017 el mateix dia, interpolada entre imatges clares separades 15 dies com a màxim.',
                'Límits: a les {1} estacions de la XEMA, Sentinel-2 encerta el {2} % dels dies si hi ha neu o no, però aquestes estacions no representen tot el terreny. Sota el bosc i a cotes baixes en detecta menys de la que hi ha. Superfície nevada no vol dir gruix, i aquest informe no serveix per valorar el perill d\'allaus: consulta el butlletí de l\'ICGC (bpa.icgc.cat).'],
        'cita': 'Com citar-lo: Roca Camps, M. ({0}). La neu en xifres: informe mensual, {1}. laneuenxifres.cat. Llicència CC BY 4.0.',
        'fonts': credits.text('s2 modis viirs era5 xema icgc-info', 'ca') + '. Mètode complet: laneuenxifres.cat/com-funciona.html. Contacte: laneuenxifres.cat/sobre.html#autor',
        'pub': 'Publicat el {0}', 'rev': 'Revisat el {0}', 'pag': 'Pàgina {0} de 2', 'de_mes': '{0} de {1}',
    },
    'es': {
        'marca': 'La nieve en cifras', 'sub': 'Informe mensual · Pirineo de Cataluña', 'web': 'laneuenxifres.cat/es',
        'acaba': '{0} termina con {1} km² nevados', 'nomes': '{0}: {1} km² nevados el día {2}',
        'lead': 'El {0}, la superficie nevada era el {1} % de lo habitual para la fecha: {2}.',
        'lead_no': 'Aún no se puede comparar con lo habitual: en estas fechas suele haber muy poca nieve o faltan imágenes despejadas.',
        't_pos': '%s de %d', 't_pos_d': 'temporadas, de más a menos nieve;',
        't_sup': 'de superficie nevada el {0}, el {1} % del terreno por encima de 1.000 m', 't_hab': 'de lo habitual el {0}: {1} km²{4}, con una media de {2} km² en {3} temporadas',
        'interp': ' (interpolados)', 't_hab_no': 'de lo habitual: aún no se puede decir', 't_max': 'máximo del mes, el {0}', 't_cota': 'cota de nieve en umbría; en solana, {0}', 'inici': 'nieve a partir de {0}', 'poca': 'poca nieve',
        'h_mes': 'Cómo ha ido el mes', 'h_temp': 'La temporada, comparada con las anteriores', 'h_zones': 'Por zonas, en la última imagen despejada del mes ({0})',
        'h_alt': 'Terreno nevado según la altitud', 'h_im': 'Imágenes despejadas del mes', 'h_ep': 'Nevadas y fusiones rápidas del mes', 'h_met': 'Método y límites',
        'n1': 'Este mes Sentinel-2 solo ha dejado una imagen despejada (al menos el 90 % del terreno visible), la del {0}: {1} km² nevados.',
        'n': 'Sentinel-2 ha dejado {0} imágenes despejadas (al menos el 90 % del terreno visible). La superficie nevada ha pasado de {1} km² el {2} a {3} km² el {4}',
        'mm': ', con un máximo de {0} km² el {1} y un mínimo de {2} km² el {3}.', 'max': ', con un máximo de {0} km² el {1}.', 'min': ', con un mínimo de {0} km² el {1}.', 'no': '.',
        'z_hab': ' Respecto a lo habitual en cada zona, los valores van del {0} % {1} al {2} % {3}.',
        'pos': 'El {0}, era la {1} temporada con más nieve de las {2} que se pueden comparar para esta fecha.', 'pos1': 'El {0}, era la temporada con más nieve de las {2} que se pueden comparar para esta fecha.',
        'posn': 'El {0}, era la temporada con menos nieve de las {2} que se pueden comparar para esta fecha.',
        'fa_any': ' Un año antes, el {0}, había unos {1} km².', 'modis': ' Con los satélites MODIS y VIIRS, de menos detalle pero con datos desde 2000, es la {0} con más nieve de {1}.',
        'mapa': 'Mapa de nieve del {0}. En azul, la nieve detectada. Fondo: Sentinel-2.', 'mapa_no': 'No hay ningún mapa guardado de este mes.',
        'l_ara': 'temporada {0}', 'l_mitj': 'media de las anteriores', 'l_rang': 'entre la que menos y la que más', 'eix': 'Superficie nevada (km²), Sentinel-2. Los puntos son las imágenes despejadas; sombreado, el mes del informe.',
        'c': ['Zona', 'km²', '% nevado', 'Máximo del mes', '% de lo habitual', 'Cota 50 %', 'Umbría (N)', 'Solana (S)'], 'tot': 'Todo el Pirineo de Cataluña',
        'zn': 'Cotas en metros, donde más de la mitad del terreno está nevado; «≈», altitud donde empieza la nieve cuando no se puede dar una cota del 50 % fiable. El % de lo habitual es del {0}; «–», sin suficiente nieve habitual o imágenes para comparar.',
        'zn0': 'Cotas en metros, donde más de la mitad del terreno está nevado; «≈», altitud donde empieza la nieve cuando no se puede dar una cota del 50 % fiable.', 'tapada': 'tapada',
        'ci': ['Día', 'Visible', 'km²', '% nevado'], 'nuv': 'Además, {0} con más nubes, fuera de las cifras del mes.', 'nuv1': '1 imagen', 'nuvn': '{0} imágenes',
        'altn': '% del terreno nevado, {0}', 'l_tot': 'todo', 'l_n': 'umbría (N)', 'l_s': 'solana (S)',
        'ce': ['Días', 'Episodio', 'Cambio de superficie', 'Comprobado con Sentinel-2'], 'nevada': 'nevada', 'fusio': 'fusión rápida', 'si': 'sí', 'na': 'sin imágenes',
        'ep0': 'No se ha detectado ninguna gran nevada ni ninguna fusión rápida.',
        'epf': 'Datos de contexto hasta el {0}: las nevadas y las fusiones de los días siguientes del mes todavía no pueden aparecer.', 'epn': 'Contexto: MODIS y VIIRS (500 m) y ERA5-Land. Los km² no se pueden comparar directamente con los de Sentinel-2.',
        'met': ['La nieve se detecta en las imágenes Sentinel-2 (ESA/Copernicus) con el índice NDSI (umbral general {0}) y la máscara de nubes Cloud Score+; la superficie se calcula a 30 m, por encima de 1.000 m, e incluye una estimación de la parte tapada. «Habitual» es la media de las otras temporadas desde 2017 el mismo día, interpolada entre imágenes despejadas separadas 15 días como máximo.',
                'Límites: en las {1} estaciones de la XEMA, Sentinel-2 acierta el {2} % de los días si hay nieve o no, pero estas estaciones no representan todo el terreno. Bajo el bosque y en cotas bajas detecta menos de la que hay. Superficie nevada no significa espesor, y este informe no sirve para valorar el peligro de aludes: consulta el boletín del ICGC (bpa.icgc.cat).'],
        'cita': 'Cómo citarlo: Roca Camps, M. ({0}). La neu en xifres: informe mensual, {1}. laneuenxifres.cat. Licencia CC BY 4.0.',
        'fonts': credits.text('s2 modis viirs era5 xema icgc-info', 'es') + '. Método completo: laneuenxifres.cat/es/com-funciona.html. Contacto: laneuenxifres.cat/es/sobre.html#autor',
        'pub': 'Publicado el {0}', 'rev': 'Revisado el {0}', 'pag': 'Página {0} de 2', 'de_mes': '{0} de {1}',
    },
    'en': {
        'marca': 'Snow in Numbers', 'sub': 'Monthly report · Catalan Pyrenees', 'web': 'laneuenxifres.cat/en',
        'acaba': '{0} ends with {1} km² of snow cover', 'nomes': '{0}: {1} km² of snow cover on the {2}',
        'lead': 'On {0}, the snow-covered area was {1} % of normal for the date: {2}.',
        'lead_no': 'It cannot be compared with normal yet: there is usually very little snow at this time of year, or clear images are missing.',
        't_pos': '%s of %d', 't_pos_d': 'seasons, most to least snow;',
        't_sup': 'snow-covered on {0}, {1} % of the ground above 1,000 m', 't_hab': 'of normal on {0}: {1} km²{4}, against a mean of {2} km² over {3} seasons',
        'interp': ' (interpolated)', 't_hab_no': 'of normal: too early to say', 't_max': 'highest of the month, on {0}', 't_cota': 'snow line on north-facing slopes; south-facing, {0}', 'inici': 'snow from {0} up', 'poca': 'little snow',
        'h_mes': 'How the month went', 'h_temp': 'The season compared with earlier ones', 'h_zones': 'By zone, in the last clear image of the month ({0})',
        'h_alt': 'Snow-covered ground by elevation', 'h_im': 'Clear images of the month', 'h_ep': 'Snowfalls and rapid melts of the month', 'h_met': 'Method and limits',
        'n1': 'Sentinel-2 gave only one clear image this month (at least 90 % of the ground visible), on {0}: {1} km² of snow cover.',
        'n': 'Sentinel-2 gave {0} clear images (at least 90 % of the ground visible). The snow-covered area went from {1} km² on {2} to {3} km² on {4}',
        'mm': ', with a high of {0} km² on {1} and a low of {2} km² on {3}.', 'max': ', with a high of {0} km² on {1}.', 'min': ', with a low of {0} km² on {1}.', 'no': '.',
        'z_hab': ' Compared with what is normal in each zone, values range from {0} % {1} to {2} % {3}.',
        'pos': 'On {0} it was the {1} snowiest of the {2} seasons that can be compared for this date.', 'pos1': 'On {0} it was the snowiest of the {2} seasons that can be compared for this date.',
        'posn': 'On {0} it was the least snowy of the {2} seasons that can be compared for this date.',
        'fa_any': ' A year earlier, on {0}, there were about {1} km².', 'modis': ' With the MODIS and VIIRS satellites, less detailed but with data since 2000, it is the {0} snowiest of {1}.',
        'mapa': 'Snow map, {0}. Detected snow in blue. Background: Sentinel-2.', 'mapa_no': 'No map was stored for this month.',
        'l_ara': '{0} season', 'l_mitj': 'mean of earlier seasons', 'l_rang': 'from least to most snowy', 'eix': 'Snow-covered area (km²), Sentinel-2. Dots are clear images; the report month is shaded.',
        'c': ['Zone', 'km²', '% snow', 'Month high', '% of normal', '50 % line', 'North-facing', 'South-facing'], 'tot': 'All Catalan Pyrenees',
        'zn': 'Snow lines in metres, where more than half the ground is snow-covered; “≈”, elevation where snow begins when no reliable 50 % snow line can be given. The % of normal is for {0}; “–”, not enough usual snow or images to compare.',
        'zn0': 'Snow lines in metres, where more than half the ground is snow-covered; “≈”, elevation where snow begins when no reliable 50 % snow line can be given.', 'tapada': 'cloudy',
        'ci': ['Day', 'Visible', 'km²', '% snow'], 'nuv': 'Plus {0} with more cloud, not counted in the figures.', 'nuv1': '1 image', 'nuvn': '{0} images',
        'altn': '% of ground snow-covered, {0}', 'l_tot': 'all', 'l_n': 'north-facing', 'l_s': 'south-facing',
        'ce': ['Days', 'Event', 'Change in area', 'Checked with Sentinel-2'], 'nevada': 'snowfall', 'fusio': 'rapid melt', 'si': 'yes', 'na': 'no images',
        'ep0': 'No large snowfall or rapid melt was detected.',
        'epf': 'Context data up to {0}: snowfalls and melts on the later days of the month cannot be listed yet.', 'epn': 'Context: MODIS and VIIRS (500 m) and ERA5-Land. These km² cannot be compared directly with the Sentinel-2 ones.',
        'met': ['Snow is detected in Sentinel-2 images (ESA/Copernicus) with the NDSI index (general threshold {0}) and the Cloud Score+ cloud mask; the area is computed at 30 m, above 1,000 m, and includes an estimate for the part hidden by cloud. “Normal” is the mean of the other seasons since 2017 on the same day, interpolated between clear images no more than 15 days apart.',
                'Limits: at the {1} XEMA stations, Sentinel-2 is right about snow or no snow on {2} % of days, but these stations do not represent all the terrain. Under forest and at low elevations it detects less snow than there is. Snow-covered area is not snow depth, and this report cannot be used to assess avalanche danger: see the ICGC bulletin (bpa.icgc.cat).'],
        'cita': 'How to cite: Roca Camps, M. ({0}). La neu en xifres: monthly report, {1}. laneuenxifres.cat. Licence CC BY 4.0.',
        'fonts': credits.text('s2 modis viirs era5 xema icgc-info', 'en') + '. Full method: laneuenxifres.cat/en/com-funciona.html. Contact: laneuenxifres.cat/en/sobre.html#autor',
        'pub': 'Published on {0}', 'rev': 'Revised on {0}', 'pag': 'Page {0} of 2', 'de_mes': '{0} {1}',
    },
}


# ---------------------------------------------------------------- textos petits
def pc(v, l):
    """% nevat amb un decimal, com la taula de zones del butlletí."""
    t = '%.1f' % v
    return t if l == 'en' else t.replace('.', ',')


def dia(iso, l):
    return C.data_txt(iso, l)


def dia_any(iso, l):
    d = dt.date.fromisoformat(iso)
    return dia(iso, l) + {'ca': ' del %d', 'es': ' de %d', 'en': ' %d'}[l] % d.year


def dia_curt(iso, l):
    d = dt.date.fromisoformat(iso)
    return '%d %s' % (d.day, MES_CURT[l][d.month - 1])


def el_dia(t, l):
    """«El 1 de…» -> «L'1 de…» (i 11), en català."""
    if l != 'ca':
        return t
    for a, b in ((' el 1 ', " l'1 "), (' el 11 ', " l'11 "), ('El 1 ', "L'1 "), ('El 11 ', "L'11 "), (' al 1 ', " a l'1 "), (' al 11 ', " a l'11 "), (' del 1 ', " de l'1 "), (' del 11 ', " de l'11 "), ('(1 ', '(1 ')):
        t = t.replace(a, b)
    return t


def mes_any(mes, l):
    a, m = int(mes[:4]), int(mes[5:7])
    return f(T[l]['de_mes'], NOM_MES[l][m - 1], a).replace('de abril', "d'abril") if l != 'ca' else '%s del %d' % (NOM_MES[l][m - 1], a)


def mes_article(m, l):
    n = NOM_MES[l][m - 1]
    if l != 'ca':
        return C.cap(n)
    return ("L'" if n[0] in 'aeo' else 'El ') + n


def nets(t):
    """Espais que no es parteixen entre xifra i unitat, i ' %' com a tot el web."""
    return re.sub(r'(\d) (%|km²|m\b)', '\\1' + NB + '\\2', t)


# ---------------------------------------------------------------- xifres
def dies_mes(mes):
    a, m = int(mes[:4]), int(mes[5:7])
    return dt.date(a, m, 1), dt.date(a, m, calendar.monthrange(a, m)[1])


def cotes(z, pf):
    """La mateixa regla que cotes() de butlleti.html i panell.html: 50 % si és fiable; si no, «≈» on comença la neu."""
    pct = z.get('pct_nevat')
    if pct is None or pct < MIN_PCT_COTA:
        return {'tot': None, 'N': None, 'S': None}
    fiable = z.get('r2') is None or z['r2'] >= MIN_R2_COTA
    val = lambda c: ['>', COTA_TOP] if c > COTA_TOP else ['', C.js_round(c / 50) * 50]
    out, c50, ci = {}, z.get('cota') if fiable else None, franges_ha.inici(pf)
    # Neu fins a baix de tot (index.html, neuFinsABaix): la cota queda per sota de 1.000 m
    sota = lambda v: str((v or {}).get('cota_text') or '').startswith('<')
    baix = c50 is None and sota(z) and (fiable or bool(pf.get('total')) and all(v is None or v >= 50 for v in pf['total']))
    per_inici = c50 is None and not baix and ci is not None
    out['tot'] = val(c50) if c50 is not None else ['<', 1000] if baix else ['≈', ci] if ci is not None else None
    for o in ('N', 'S'):
        c5 = (z.get('orient') or {}).get(o, {}).get('cota') if fiable and not per_inici else None
        c = franges_ha.inici(pf, pf[o])
        so = not per_inici and (fiable or baix) and sota((z.get('orient') or {}).get(o))
        out[o] = val(c5) if c5 is not None else ['<', 1000] if so else ['≈', c] if c is not None else None
    return out


def txt_cota(c, l, unitat=False):
    if not c:
        return '–'
    return (c[0] + NB if c[0] else '') + nf(c[1], l) + (NB + 'm' if unitat else '')


def xifres(D, perfils, mes):
    """Totes les xifres de l'informe (és el que es desa a dades/informes/AAAA-MM.json)."""
    ini, fi = dies_mes(mes)
    clares = [d for d in D.s2 if ini.isoformat() <= d['data'] <= fi.isoformat()]
    if not clares:
        return None
    c = C.cronica(D, fi, False)
    cx, ul = c['xifres'], clares[-1]
    assert cx['imatge'] == ul['data']
    km = lambda d, z=TOT: d['zones'][z]['neu_est_ha'] / 100
    area = 100 * km(ul) / ul['zones'][TOT]['pct_nevat'] if ul['zones'][TOT]['pct_nevat'] else None
    h = cx.get('habitual')
    # Amb molt poca neu habitual (< 5 % del terreny) el % balla massa: no es dona (el mateix criteri que la portada i la crònica)
    if h and not (area and 100 * h['mitjana'] / area >= C.MIN_NORMAL and h['dia'] >= ini.isoformat()):
        h = None
    x = {'mes': mes, 'imatge': ul['data'], 'km2': C.js_round(km(ul)), 'pct': ul['zones'][TOT]['pct_nevat'],
         'imatges': [{'data': d['data'], 'visible': round(float(d['visible'])), 'km2': C.js_round(km(d)), 'pct': d['zones'][TOT]['pct_nevat']} for d in clares],
         'ennuvolades': sum(1 for d in D.serie_tota if ini.isoformat() <= d['data'] <= fi.isoformat()) - len(clares),
         'habitual': None, 'zones': {}}
    if h:
        al = {int(a): v for a, v in h['altres'].items()}
        x['habitual'] = {'dia': h['dia'], 'km2': C.js_round(h['km2']), 'mitjana': round(h['mitjana']), 'pct': h['pct'], 'judici': C.judici(h['pct'], h.get('terc')),
                         'n': len(al), 'rang': 1 + sum(1 for v in al.values() if v > h['km2']),
                         'any_abans': al.get(C.temporada_s2(h['dia']) - 1)}
        m = cx.get('modis')
        # Si Sentinel-2 ja la situa a un extrem, no es dona el rànquing MODIS, que podria dir el contrari; tampoc si aquell dia
        # MODIS i VIIRS no el van poder veure (com la crònica)
        if m and m['normal'] >= C.MIN_NORMAL and 1 < x['habitual']['rang'] <= len(al) and C.modis_encaixa(m, cx['habitual'], h['dia']):
            x['modis'] = {'rang': m['rang'], 'n': m['n'], 'dia': m['dia']}
    pd = perfils['dies'][ul['data']]
    for z in [TOT] + ZONES:
        v = ul['zones'][z]
        if v.get('neu_est_ha') is None or (z != TOT and (v.get('pct_sense_dades') or 0) > C.MAX_TAPAT):
            x['zones'][z] = None
            continue
        pf = dict(zip(perfils['ordre'], pd[z]), franges=perfils['franges'], ha=franges_ha.taula().get(z))
        vists = [d for d in clares if d['zones'].get(z, {}).get('neu_est_ha') is not None and (d['zones'][z].get('pct_sense_dades') or 0) <= C.MAX_TAPAT]
        mx = max(vists, key=lambda d: km(d, z))
        x['zones'][z] = {'km2': C.js_round(km(ul, z)), 'pct': v['pct_nevat'], 'max': [C.js_round(km(mx, z)), mx['data']],
                         'habitual': (h and h['pct']) if z == TOT else (cx['zones'].get(z) or {}).get('hab') if h else None, 'cotes': cotes(v, pf)}
    x['ndsi'] = D.ndsi
    g = gruix_estacions.compara(ini, fi)      # gruix mesurat a les estacions altes, del primer a l'últim dia del mes
    if g and mes >= '2026-12':
        x['gruix'] = g
    x['episodis'] = [{k: e.get(k) for k in ('tipus', 'inici', 'fi', 'km2', 'classe', 'confirmat')} for e in
                     sorted(sorted([e for e in D.episodis if ini.isoformat() <= e['inici'] <= fi.isoformat() and e.get('confirmat') != 'no'],
                                   key=lambda e: -e['km2'])[:MAX_EPISODIS], key=lambda e: e['inici'])]
    vist = context_fins(D, fi)
    if vist < fi:       # es publica igualment el dia DIA_LIMIT: l'informe ha de dir fins quan arriben les nevades i les fusions
        x['context_fins'] = vist.isoformat()
    return x


def clau_s2(x):
    """El que, si canvia, obliga a refer l'informe: tot el que ve de Sentinel-2 (no el context MODIS, que es revisa cada dia)."""
    return json.dumps({k: x.get(k) for k in ('imatge', 'km2', 'pct', 'imatges', 'habitual', 'zones', 'ndsi')}, sort_keys=True, ensure_ascii=False)


# ---------------------------------------------------------------- textos
# Posició entre temporades: com a mínim cinc altres temporades amb valor aquell dia (serie_s2.py, MIN_POSICIO)
MIN_POSICIO = 5
T_ORD = {'ca': lambda n: '%da' % n, 'es': lambda n: '%d.ª' % n,
         'en': lambda n: '%d%s' % (n, 'th' if 10 <= n % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th'))}


def nota_context(x, l):
    """Fins quin dia arriben MODIS, VIIRS i ERA5-Land, si l'informe surt sense haver vist el final del mes; si no, res."""
    return el_dia(f(T[l]['epf'], dia(x['context_fins'], l)), l) if x.get('context_fins') else ''


def textos(x, l):
    L, K = T[l], C.T[l]
    im, h, m = x['imatges'], x['habitual'], int(x['mes'][5:7])
    dd = dt.date.fromisoformat(x['imatge'])
    prop = (dies_mes(x['mes'])[1] - dd).days <= 5
    tit = f(L['acaba'], mes_article(m, l), nf(x['km2'], l)) if prop else f(L['nomes'], C.cap(NOM_MES[l][m - 1]), nf(x['km2'], l), C.rang(dd.day, l) if l == 'en' else dd.day)
    lead = f(L['lead'], dia(h['dia'], l), C.el_pc(str(h['pct']), l), K[h['judici']]) if h else L['lead_no']
    if len(im) == 1:
        p1 = f(L['n1'], dia(im[0]['data'], l), nf(im[0]['km2'], l))
    else:
        mx, mn = max(im, key=lambda d: d['km2']), min(im, key=lambda d: d['km2'])
        ext = (im[0], im[-1])
        cua = ('mm', nf(mx['km2'], l), dia(mx['data'], l), nf(mn['km2'], l), dia(mn['data'], l)) if mx not in ext and mn not in ext else \
              ('max', nf(mx['km2'], l), dia(mx['data'], l)) if mx not in ext else ('min', nf(mn['km2'], l), dia(mn['data'], l)) if mn not in ext else ('no',)
        p1 = f(L['n'], len(im), nf(im[0]['km2'], l), dia(im[0]['data'], l), nf(im[-1]['km2'], l), dia(im[-1]['data'], l)) + f(L[cua[0]], *cua[1:])
    pars = [p1]
    zs = {z: v for z, v in x['zones'].items() if z != TOT and v}
    if len(zs) >= 4 and x['km2'] >= 100:
        rz = sorted(zs, key=lambda z: -zs[z]['pct'])
        p = lambda z: C.pct_txt(zs[z]['pct'], l)
        t = f(K['zones'], C.a_zona(rz[0], l), p(rz[0]), C.zona(rz[1], l), p(rz[1]), C.zona(rz[2], l), p(rz[2]))
        hz = sorted([z for z in zs if zs[z]['habitual'] is not None], key=lambda z: zs[z]['habitual'])
        if len(hz) >= 4:
            a, b = hz[0], hz[-1]
            llocs = lambda n: C.enumera([C.prep(K['a'], C.zona(z, l), l) for z in hz if zs[z]['habitual'] == n], l)
            na, nb = C.hab_txt(zs[a]['habitual'], zs[a], l), C.hab_txt(zs[b]['habitual'], zs[b], l)
            if l == 'ca':
                na, nb = ("de l'" if na in ('1', '11') else 'de ' if na.startswith('menys') else 'del ') + na, ("a l'" if nb in ('1', '11') else 'al ') + nb
            t += f(L['z_hab'], na, llocs(zs[a]['habitual']), nb, llocs(zs[b]['habitual'])).replace('del menos del', 'de menos del')
        pars.append(t)
    if h:
        n = h['n'] + 1
        t = f(L['pos1' if h['rang'] == 1 else 'posn' if h['rang'] == n else 'pos'], dia(h['dia'], l), C.rang(h['rang'], l), n)
        if h['n'] >= MIN_POSICIO:      # primer la posició entre temporades; el % de l'habitual, al paràgraf
            lead, t = t, lead
        if h['any_abans'] is not None:
            d0 = dt.date.fromisoformat(h['dia'])
            d1 = '%d-%02d-%02d' % (d0.year - 1, d0.month, min(d0.day, 28) if d0.month == 2 else d0.day)
            t += f(L['fa_any'], dia_any(d1, l), nf(C.desenes(h['any_abans']), l))
        if x.get('modis'):
            t += f(L['modis'], C.rang(x['modis']['rang'], l), x['modis']['n'])
        pars.append(t)
    return el_dia(tit, l), el_dia(lead, l), [el_dia(p, l) for p in pars]


# ---------------------------------------------------------------- gràfics (SVG)
def grafic_temporada(D, mes, l):
    """Temporada en curs (fins a final de mes) amb la mitjana i el rang de les altres: les mateixes sèries que la portada."""
    ini, fi = dies_mes(mes)
    dies = [d for d in D.serie_tota if d['data'] <= fi.isoformat() and C.dins_temporada_s2(d['data'])]
    a0 = C.temporada_s2(fi.isoformat())
    altres = [s for s in (C.interpolada_s2(dies, a, TOT) for a in sorted({C.temporada_s2(d['data']) for d in dies} - {a0})) if s]
    d0 = dt.date(a0, 11, 1)
    W, H, ml, mr, mt, mb = 700, 275, 44, 8, 24, 20
    xt = lambda k: ml + (W - ml - mr) * k / 212
    est = []
    for i in range(C.N_S2 + 1):
        v = [s[i] for s in altres if s[i] is not None]
        est.append((sum(v) / len(v), min(v), max(v)) if len(v) >= 3 else None)
    punts = [((dt.date.fromisoformat(d['data']) - d0).days, d['zones'][TOT]['neu_est_ha'] / 100) for d in D.s2 if d0.isoformat() <= d['data'] <= fi.isoformat()]
    meva = C.interpolada_s2(dies, a0, TOT)
    top = max([e[2] for e in est if e] + [p[1] for p in punts] + [500])
    top = (int(top / 1000) + 1) * 1000
    y = lambda v: H - mb - (H - mt - mb) * v / top
    s = '<rect x="%.1f" y="%d" width="%.1f" height="%d" fill="#fff4dc"/>' % (xt((ini - d0).days), mt, xt((fi - d0).days + 1) - xt((ini - d0).days), H - mt - mb)
    pas = 1000 if top <= 4000 else 2000
    for v in range(0, top + 1, pas):
        s += '<line x1="%d" x2="%d" y1="%.1f" y2="%.1f" stroke="#dde5ef"/><text x="%d" y="%.1f" text-anchor="end">%s</text>' % (ml, W - mr, y(v), y(v), ml - 6, y(v) + 4, nf(v, l))
    d = d0
    while d < dt.date(a0 + 1, 6, 1):
        x1 = (d - d0).days
        n = calendar.monthrange(d.year, d.month)[1]
        s += '<line x1="%.1f" x2="%.1f" y1="%d" y2="%d" stroke="#b8c4d4"/><text x="%.1f" y="%d" text-anchor="middle">%s</text>' % (
            xt(x1), xt(x1), H - mb, H - mb + 4, xt(x1 + n / 2), H - 5, NOM_MES[l][d.month - 1])
        d += dt.timedelta(days=n)

    def trams(vals):          # llista de trams seguits [(k, v)…]
        out, t = [], []
        for i, v in enumerate(vals):
            if v is None:
                if t:
                    out.append(t)
                t = []
            else:
                t.append((i, v))
        return out + ([t] if t else [])
    for t in trams(est):
        if len(t) > 1:
            s += '<path d="M%s L%s Z" fill="#c9dbf5" fill-opacity=".55"/>' % (' L'.join('%.1f %.1f' % (xt(k), y(v[2])) for k, v in t), ' L'.join('%.1f %.1f' % (xt(k), y(v[1])) for k, v in reversed(t)))
            s += '<path d="M%s" fill="none" stroke="#5b6475" stroke-width="1.5" stroke-dasharray="5 3"/>' % ' L'.join('%.1f %.1f' % (xt(k), y(v[0])) for k, v in t)
    # Línia de la temporada: entre imatges clares, i tallada on hi ha un forat de més de 15 dies (com la portada)
    del meva
    ps = [((dt.date.fromisoformat(d['data']) - d0).days, d['zones'][TOT]['neu_est_ha'] / 100) for d in dies
          if d['data'] >= d0.isoformat() and (d['zones'][TOT].get('pct_sense_dades') or 0) <= C.MAX_TAPAT]
    cam = ''
    for i, (k, v) in enumerate(ps):
        cam += ('M' if i == 0 or k - ps[i - 1][0] > C.MAX_FORAT_S2 else 'L') + '%.1f %.1f ' % (xt(k), y(v))
    s += '<path d="%s" fill="none" stroke="#1d4ed8" stroke-width="2.4" stroke-linejoin="round"/>' % cam
    s += ''.join('<circle cx="%.1f" cy="%.1f" r="3.2" fill="#fff" stroke="#1d4ed8" stroke-width="1.8"/>' % (xt(k), y(v)) for k, v in punts)
    L, lx = T[l], ml
    for mostra, t in (('<line x1="0" x2="22" y1="7" y2="7" stroke="#1d4ed8" stroke-width="2.4"/>', f(L['l_ara'], C.nom_temporada(a0))),
                      ('<line x1="0" x2="22" y1="7" y2="7" stroke="#5b6475" stroke-width="1.5" stroke-dasharray="5 3"/>', L['l_mitj']),
                      ('<rect width="22" height="11" y="1.5" fill="#c9dbf5"/>', L['l_rang'])):
        s += '<g transform="translate(%d 0)">%s<text x="28" y="11">%s</text></g>' % (lx, mostra, esc(t))
        lx += 52 + int(len(t) * 6.1)
    return '<svg class="g" viewBox="0 0 %d %d" role="img" aria-label="%s">%s</svg>' % (W, H, esc(L['h_temp']), s)


def grafic_altitud(perfils, x, l):
    pd = dict(zip(perfils['ordre'], perfils['dies'][x['imatge']][TOT]))
    alt = [int(a.split('-')[0]) for a in perfils['franges']]
    W, H, ml, mr, mt, mb = 350, 190, 34, 12, 24, 34
    X = lambda a: ml + (W - ml - mr) * (a - 1000) / 2100
    Y = lambda v: H - mb - (H - mt - mb) * v / 100
    s = ''
    for v in (0, 50, 100):
        s += '<line x1="%d" x2="%d" y1="%.1f" y2="%.1f" stroke="%s"/><text x="%d" y="%.1f" text-anchor="end">%d%s%%</text>' % (ml, W - mr, Y(v), Y(v), '#9fb0c6' if v == 50 else '#dde5ef', ml - 4, Y(v) + 4, v, NB)
    for a in range(1000, 3001, 500):
        s += '<text x="%.1f" y="%d" text-anchor="middle">%s%sm</text>' % (X(a), H - mb + 14, nf(a, l), NB)
    lx = ml
    for k, col, g, nom in (('N', '#0d3b7a', 1.8, 'l_n'), ('S', '#c2570c', 1.8, 'l_s'), ('total', '#1d4ed8', 2.8, 'l_tot')):
        cam, obert = '', False
        for a, v in zip(alt, pd[k]):
            if v is None or a >= 3100:      # a dalt de tot gairebé no hi ha terreny
                obert = False
                continue
            cam += ('L' if obert else 'M') + '%.1f %.1f ' % (X(a + 50), Y(v))
            obert = True
        s += '<path d="%s" fill="none" stroke="%s" stroke-width="%s" stroke-linejoin="round"/>' % (cam, col, g)
        s += '<g transform="translate(%d 0)"><line x2="18" y1="7" y2="7" stroke="%s" stroke-width="%s"/><text x="23" y="11">%s</text></g>' % (lx, col, g, T[l][nom])
        lx += 42 + int(len(T[l][nom]) * 6.1)
    s += '<text x="%d" y="%d">%s</text>' % (ml, H - 4, esc(f(T[l]['altn'], dia(x['imatge'], l))))
    return '<svg class="g" viewBox="0 0 %d %d" role="img" aria-label="%s">%s</svg>' % (W, H, esc(T[l]['h_alt']), s)


# ---------------------------------------------------------------- imatges
def data_uri(im, q=86):
    b = io.BytesIO()
    im.convert('RGB').save(b, 'JPEG', quality=q, optimize=True)
    return 'data:image/jpeg;base64,' + base64.b64encode(b.getvalue()).decode()


def mapa(x):
    """Mapa de l'última imatge clara del mes: el fotograma desat d'aquell dia. Si no n'hi ha, cap mapa (mai el d'un altre dia)."""
    from PIL import Image
    llista = {i['d']: i['f'] for i in C.llegeix('dades', 'timelapse', 'imatges.json')['imatges']}
    if x['imatge'] not in llista or not os.path.exists(os.path.join(ARREL, llista[x['imatge']])):
        return None
    neu = Image.open(os.path.join(ARREL, llista[x['imatge']])).convert('RGBA')
    fons = Image.open(os.path.join(ARREL, 'dades', 'timelapse', 'fons_hd.jpg')).convert('RGB').resize(neu.size, Image.LANCZOS)
    fons = fons.convert('RGBA')
    fons.alpha_composite(neu)
    return data_uri(fons.resize((1500, round(1500 * neu.size[1] / neu.size[0])), Image.LANCZOS))


def capcalera(x):
    """Silueta real del Pirineu de la capçalera del web, amb la neu fins a la cota de l'obaga."""
    sys.path.insert(0, os.path.join(ARREL, 'xarxes'))
    from silueta import fons
    c = x['zones'][TOT]['cotes']['N'] or x['zones'][TOT]['cotes']['tot']
    return data_uri(fons(1860, 260, cota=c[1] if c else 3000, alt=120, terra='#ffffff'), 88)


def icona():
    with open(os.path.join(ARREL, 'img', 'app', 'icona-192.png'), 'rb') as fh:
        return 'data:image/png;base64,' + base64.b64encode(fh.read()).decode()


# Nom curt de cada zona sobre el mapa: posició en % del marc
ETIQUETES = {'Aran - Franja Nord de la Pallaresa': (15, 5), 'Ribagorçana - Vall Fosca': (13, 69), 'Pallaresa': (36, 68), 'Perafita - Puigpedrós': (60, 46),
             'Vessant Nord del Cadí - Moixeró': (57, 70.5), 'Ter - Freser': (89, 82), 'Prepirineu': (57, 99)}


CSS = """
@page { size: A4; margin: 0; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; color: #1d2330; font: 9.4pt/1.42 Inter, "Segoe UI", Arial, sans-serif; }
.full { position: relative; width: 210mm; height: 297mm; overflow: hidden; page-break-after: always; }
.full:last-child { page-break-after: auto; }
.cos { position: absolute; left: 12mm; right: 12mm; top: 0; bottom: 14mm; display: flex; flex-direction: column; }
.full.u .cos { top: 30mm; } .full.d .cos { top: 9mm; }
.banda { position: absolute; inset: 0 0 auto 0; height: 29.4mm; background-size: cover; background-position: center bottom; color: #fff; padding: 6mm 12mm 0; display: flex; justify-content: space-between; }
.marca { display: flex; gap: 3mm; align-items: flex-start; } .marca img { width: 11mm; height: 11mm; border-radius: 2.4mm; }
.marca b { display: block; font-size: 15pt; line-height: 1.15; } .marca span { font-size: 9pt; }
.quan { text-align: right; font-size: 8.4pt; line-height: 1.35; } .quan b { display: block; font-size: 13pt; line-height: 1.3; }
.cap2 { display: flex; justify-content: space-between; border-bottom: .7mm solid #1d4ed8; padding-bottom: 1.6mm; font-size: 8.6pt; color: #4b5567; } .cap2 b { color: #0d3b7a; font-size: 10.5pt; }
h1 { font-size: 20pt; line-height: 1.15; margin: 2mm 0 1.4mm; color: #0d3b7a; letter-spacing: -.01em; }
.lead { font-size: 11.4pt; line-height: 1.38; margin: 0 0 4mm; }
h2 { font-size: 11pt; margin: 4.4mm 0 1.6mm; color: #0d3b7a; }
.xifres { display: grid; grid-template-columns: repeat(4, 1fr); border-top: .3mm solid #b8c9df; border-bottom: .3mm solid #b8c9df; }
.xifres div { padding: 2.4mm 3mm 2.6mm; border-left: .3mm solid #d4e2f1; } .xifres div:first-child { border-left: 0; padding-left: 0; }
.xifres b { display: block; font-size: 17pt; line-height: 1.2; color: #0d3b7a; white-space: nowrap; } .xifres span { display: block; font-size: 8pt; line-height: 1.34; color: #4b5567; }
.xifres .baix { color: #b45309; } .xifres .alt { color: #047857; }
.dues { display: grid; gap: 6mm; } .dues.a { grid-template-columns: 112mm 1fr; } .dues.b { grid-template-columns: 96mm 1fr; }
.dues h2 { margin-top: 0; } .dues { margin-top: 4.4mm; }
p { margin: 0 0 2.2mm; } .nota { font-size: 7.7pt; line-height: 1.38; color: #4b5567; margin: 1.4mm 0 0; }
.mapa { position: relative; line-height: 0; border-radius: 1.5mm; overflow: hidden; } .mapa img { width: 100%; }
.mapa span { position: absolute; transform: translate(-50%, -100%); font-size: 6.8pt; font-weight: 600; line-height: 1.1; color: #fff; text-shadow: 0 0 1mm #061226, 0 0 1mm #061226; white-space: nowrap; }
svg.g { display: block; width: 100%; } svg.g text { font: 10.5px Inter, Arial, sans-serif; fill: #4b5567; } .dues svg.g text { font-size: 10px; }
table:not(.e) td { font-variant-numeric: tabular-nums; } table { width: 100%; border-collapse: collapse; font-size: 8.7pt; } th, td { text-align: right; padding: 1.02mm 1.4mm; border-bottom: .25mm solid #d4e2f1; white-space: nowrap; }
th { font-size: 7.8pt; font-weight: 600; color: #4b5567; vertical-align: bottom; } th:first-child, td:first-child { text-align: left; padding-left: 0; }
tr.tot td { font-weight: 700; } table.e th, table.e td { text-align: left; } table.e td:nth-child(3), table.e th:nth-child(3) { text-align: right; padding-right: 8mm; }
.im { font-size: 8.2pt; } .im th, .im td { padding-top: .8mm; padding-bottom: .8mm; }
.met p { font-size: 8pt; line-height: 1.42; margin-bottom: 1.4mm; }
.peu { position: absolute; left: 12mm; right: 12mm; bottom: 7mm; display: flex; justify-content: space-between; border-top: .3mm solid #b8c9df; padding-top: 1.4mm; font-size: 7.6pt; color: #4b5567; }
"""


def pagina(D, perfils, x, l, imatges, val):
    L = T[l]
    tit, lead, pars = textos(x, l)
    t0, h = x['zones'][TOT], x['habitual']
    mx = max(x['imatges'], key=lambda d: d['km2'])
    cN, cS = t0['cotes']['N'], t0['cotes']['S']
    sol = L['poca'] if not cS else f(L['inici'], nf(cS[1], l) + NB + 'm') if cS[0] == '≈' else txt_cota(cS, l, True)
    cl = {'menys': 'baix', 'molt_menys': 'baix', 'mes': 'alt', 'molt_mes': 'alt'}.get(h['judici'], '') if h else ''
    pos = h and h['n'] >= MIN_POSICIO
    caixes = [('', nf(x['km2'], l) + ' km²', f(L['t_sup'], dia(x['imatge'], l), C.el_pc(C.pct_txt(x['pct'], l), l))),
              (cl, L['t_pos'] % (T_ORD[l](h['rang']), h['n'] + 1) if pos else '%d %%' % h['pct'], (L['t_pos_d'] + ' %d %% ' % h['pct'] if pos else '') + f(L['t_hab'], dia(h['dia'], l), nf(h['km2'], l), nf(h['mitjana'], l), h['n'], '' if any(i['data'] == h['dia'] for i in x['imatges']) else L['interp'])) if h else ('', '–', L['t_hab_no']),
              ('', nf(mx['km2'], l) + ' km²', f(L['t_max'], dia(mx['data'], l))),
              ('', txt_cota(cN, l, True), f(L['t_cota'], sol))]
    tiles = ''.join('<div><b class="%s">%s</b><span>%s</span></div>' % (c, nets(esc(b)), nets(esc(el_dia(t, l)))) for c, b, t in caixes)
    mp = ('<div class="mapa"><img src="%s" alt="%s">%s</div><p class="nota">%s</p>' % (
        imatges['mapa'], esc(f(L['mapa'], dia(x['imatge'], l))),
        ''.join('<span style="left:%s%%;top:%s%%">%s</span>' % (a, b, esc(C.ZONA_CURT[z][2].replace('the ', '') if l == 'en' else C.cap(C.ZONA_CURT[z][IDI.index(l)].replace("l'", '').replace('la ', '').replace('el ', '')))) for z, (a, b) in ETIQUETES.items()),
        esc(el_dia(f(L['mapa'], dia(x['imatge'], l)), l)))) if imatges['mapa'] else '<p class="nota">%s</p>' % L['mapa_no']
    peu = lambda n: '<div class="peu"><span>%s · CC BY 4.0</span><span>%s</span></div>' % (L['web'], f(L['pag'], n))
    data_pub = f(L['pub'], dia_any(x['publicat'], l)) + (' · ' + f(L['rev'], dia_any(x['revisat'], l)) if x.get('revisat') else '')
    data_pub = el_dia(data_pub, l)

    def fila(z):
        v, nom = x['zones'][z], L['tot'] if z == TOT else z.replace(' - ', ' – ')
        if l == 'es':
            nom = nom.replace('Prepirineu', 'Prepirineo').replace('Vessant Nord del Cadí', 'Vertiente norte del Cadí').replace('Aran – Franja Nord de la Pallaresa', 'Arán – Franja norte de la Pallaresa')
        elif l == 'en':
            nom = nom.replace('Prepirineu', 'Pre-Pyrenees').replace('Vessant Nord del Cadí', 'North side of Cadí').replace('Franja Nord de la Pallaresa', 'Northern Pallaresa')
        if not v:
            return '<tr><td>%s</td><td>%s</td>%s</tr>' % (esc(nom), L['tapada'], '<td>–</td>' * 6)
        cel = [nf(v['km2'], l), pc(v['pct'], l), '%s · %s' % (nf(v['max'][0], l), dia_curt(v['max'][1], l)), '–' if v['habitual'] is None else '%s%s%%' % ('&lt;%s1' % NB if v['habitual'] == 0 and (v['km2'] or v['pct']) else v['habitual'], NB),
               txt_cota(v['cotes']['tot'], l), txt_cota(v['cotes']['N'], l), txt_cota(v['cotes']['S'], l)]
        return '<tr%s><td>%s</td>%s</tr>' % (' class="tot"' if z == TOT else '', esc(nom), ''.join('<td>%s</td>' % c for c in cel))
    taula = '<table><thead><tr>%s</tr></thead><tbody>%s</tbody></table>' % (''.join('<th scope="col">%s</th>' % c for c in L['c']), ''.join(fila(z) for z in [TOT] + ZONES))
    ims = '<table class="im"><thead><tr>%s</tr></thead><tbody>%s</tbody></table>' % (''.join('<th scope="col">%s</th>' % c for c in L['ci']), ''.join(
        '<tr><td>%s</td><td>%d%s%%</td><td>%s</td><td>%s</td></tr>' % (dia_curt(i['data'], l), i['visible'], NB, nf(i['km2'], l), pc(i['pct'], l)) for i in x['imatges']))
    if x['ennuvolades']:
        ims += '<p class="nota">%s</p>' % f(L['nuv'], L['nuv1'] if x['ennuvolades'] == 1 else f(L['nuvn'], x['ennuvolades']))

    def fila_ep(e):
        dies = dia_curt(e['fi'], l)
        if e['inici'] != e['fi']:
            dies = (dia_curt(e['inici'], l) + ' – ' if e['inici'][:7] != e['fi'][:7] else '%d–' % int(e['inici'][8:])) + dies
        nom = L[e['tipus']] + (', ' + C.T[l]['ep_' + e['classe']] if e['tipus'] == 'nevada' else '')
        return '<tr><td>%s</td><td>%s</td><td>%s%skm²</td><td>%s</td></tr>' % (dies, nom, C.nf_sig(e['km2'] if e['tipus'] == 'nevada' else -e['km2'], l), NB, L['si'] if e['confirmat'] == 'sí' else L['na'])
    eps = ('<table class="e"><thead><tr>%s</tr></thead><tbody>%s</tbody></table>' % (''.join('<th scope="col">%s</th>' % c for c in L['ce']), ''.join(map(fila_ep, x['episodis'])))
           if x['episodis'] else '<p>%s</p>' % L['ep0'])
    eps += ''.join('<p>%s</p>' % t for t in (nota_context(x, l),) if t) + '<p class="nota">%s</p>' % L['epn']
    ndsi = str(x['ndsi']).replace('.', '.' if l == 'en' else ',')
    met = ''.join('<p>%s</p>' % nets(esc(f(p, ndsi, val['n'], val['pct']))) for p in L['met'])
    met += '<p><b>%s</b></p><p>%s</p>' % (esc(f(L['cita'], x['publicat'][:4], mes_any(x['mes'], l))), esc(L['fonts']))
    titol_doc = '%s · %s, %s' % (L['marca'], L['sub'].split(' · ')[0], mes_any(x['mes'], l))
    P = lambda t: nets(esc(t))
    return ('<!DOCTYPE html><html lang="%s"><head><meta charset="utf-8"><title>%s</title><style>%s</style></head><body>' % (l, esc(titol_doc), CSS) +
            '<section class="full u"><div class="banda" style="background-image:url(%s)"><div class="marca"><img src="%s" alt=""><div><b>%s</b><span>%s</span></div></div><div class="quan"><b>%s</b>%s</div></div>'
            % (imatges['cap'], imatges['icona'], L['marca'], L['sub'], C.cap(mes_any(x['mes'], l)), data_pub) +
            '<div class="cos"><h1>%s</h1><p class="lead">%s</p><div class="xifres">%s</div>' % (P(tit), P(lead), tiles) +
            '<div class="dues a"><div>%s</div><div><h2>%s</h2>%s</div></div>' % (mp, L['h_mes'], ''.join('<p>%s</p>' % P(p) for p in pars[:2])) +
            ('<p style="margin-top:3mm">%s</p>' % P(el_dia(gruix_estacions.frase(x['gruix'], l, dia), l)) if x.get('gruix') else '') +
            '<h2>%s</h2>%s%s<p class="nota">%s</p></div>%s</section>' % (L['h_temp'], ''.join('<p>%s</p>' % P(p) for p in pars[2:]) if len(pars) > 2 else '', grafic_temporada(D, x['mes'], l), P(L['eix']), peu(1)) +
            '<section class="full d"><div class="cos"><div class="cap2"><b>%s</b><span>%s</span></div>' % (L['marca'], '%s · %s' % (L['sub'], mes_any(x['mes'], l))) +
            '<h2>%s</h2>%s<p class="nota">%s</p>' % (el_dia(f(L['h_zones'], dia(x['imatge'], l)), l), taula, P(el_dia(f(L['zn'], dia(h['dia'], l)), l) if h else L['zn0'])) +
            '<div class="dues b"><div><h2>%s</h2>%s</div><div><h2>%s</h2>%s</div></div>' % (L['h_alt'], grafic_altitud(perfils, x, l), L['h_im'], ims) +
            '<h2>%s</h2>%s<h2>%s</h2><div class="met">%s</div></div>%s</section></body></html>' % (L['h_ep'], eps, L['h_met'], met, peu(2)))


# Res no pot sortir del full ni tallar-se: si passa, no es publica
CABE = """() => [...document.querySelectorAll('.cos')].map((c, i) => {
  const r = c.getBoundingClientRect(); let b = 0, d = 0;
  c.querySelectorAll('*').forEach(e => { const q = e.getBoundingClientRect(); b = Math.max(b, q.bottom); d = Math.max(d, q.right); });
  return [i + 1, Math.round(r.bottom - b), Math.round(r.right - d)];
})"""


def imprimeix(docs, prova=False):
    """docs = [(html, camí)]. Retorna l'espai lliure (px) a baix de cada full."""
    from playwright.sync_api import sync_playwright
    marges = []
    with sync_playwright() as p:
        nav = p.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None)
        pg = nav.new_page()
        for cos, cami in docs:
            pg.set_content(cos, wait_until='load')
            pg.emulate_media(media='print')
            pg.evaluate('document.fonts.ready')
            m = pg.evaluate(CABE)
            if any(v < 0 for _, baix, dreta in m for v in (baix, dreta + 1)):
                text = '::error::%s: el contingut surt del full %s' % (os.path.basename(cami), m)
                if not prova:
                    raise SystemExit(text)
                print(text)
            marges.append(m)
            pdf = pg.pdf(prefer_css_page_size=True, print_background=True, tagged=True)
            if pdf.count(b'/Type /Page\n') not in (0, 2):
                raise SystemExit('::error::%s no té dues pàgines' % cami)
            with open(cami, 'wb') as fh:
                fh.write(pdf)
        nav.close()
    return marges


# ---------------------------------------------------------------- què toca fer
def desat(mes):
    try:
        return C.llegeix('dades', 'informes', mes + '.json')
    except OSError:
        return None


def context_fins(D, fi):
    """Últim dia amb dades de MODIS/VIIRS i d'ERA5-Land de la temporada de fi: sense, faltarien les nevades de final de mes.
    De MODIS i VIIRS compta l'últim dia que van veure almenys mitja àrea: els dies tapats de després només en repeteixen el valor."""
    a = C.temporada(fi)
    t = D.temp.get(a)
    if not t:
        return dt.date(a, 10, 1)
    dada = lambda v: max([i for i, x in enumerate(v) if x is not None] or [0])
    return dt.date(a, 10, 1) + dt.timedelta(days=min(max(0, C.ultim_vist(t)), dada(t['era5'][TOT]['neu'])))


def pendents(D, perfils, avui):
    """Mesos acabats de la temporada en curs sense informe, o amb les xifres Sentinel-2 canviades."""
    out, d = [], dt.date(C.temporada_s2((avui - dt.timedelta(days=DIA_PUBLICACIO)).isoformat()), 11, 1)
    while True:
        mes, fi = d.strftime('%Y-%m'), dies_mes(d.strftime('%Y-%m'))[1]
        if (avui - fi).days < DIA_PUBLICACIO:
            return out
        if d.month in MESOS_TEMPORADA and mes >= PRIMER_MES:
            x, vell = xifres(D, perfils, mes), desat(mes)
            if not x:
                print('::warning::Informe mensual: %s no té cap imatge clara; no es fa.' % mes)
            elif not vell and (avui - fi).days < DIA_LIMIT and context_fins(D, fi) < fi:
                print('Informe de %s: encara falten dades de context (MODIS o ERA5-Land) de final de mes.' % mes)
            elif not vell or clau_s2(vell) != clau_s2(json.loads(json.dumps(x))):
                out.append(mes)
        d = fi + dt.timedelta(days=1)


def main():
    arg = lambda n: sys.argv[sys.argv.index(n) + 1] if n in sys.argv else None
    D = C.Dades()
    D.ndsi = C.llegeix('dades', 'serie.json')['parametres']['ndsi']
    perfils = C.llegeix('dades', 'perfils.json')
    avui = dt.date.today()
    mesos = [arg('--mes')] if arg('--mes') else pendents(D, perfils, avui)
    if '--cal' in sys.argv:
        print('cal=' + ' '.join(mesos))
        return
    prova = arg('--prova')
    dir_pdf, dir_json = prova or os.path.join(ARREL, 'informes'), prova or os.path.join(ARREL, 'dades', 'informes')
    os.makedirs(dir_pdf, exist_ok=True)
    os.makedirs(dir_json, exist_ok=True)
    v = C.llegeix('dades', 'validacio.json')
    val = {'n': v['n_estacions'], 'pct': C.js_round(100 * v['s2']['global']['exactitud'])}
    for mes in mesos:
        x = xifres(D, perfils, mes)
        if not x:
            print('%s: cap imatge clara.' % mes)
            continue
        vell = None if prova else desat(mes)
        x['publicat'] = vell['publicat'] if vell else avui.isoformat()
        rang = lambda y: (y.get('modis') or {}).get('rang')
        if vell and (clau_s2(vell) != clau_s2(json.loads(json.dumps(x))) or rang(vell) != rang(x)):
            x['revisat'] = avui.isoformat()
        elif vell and vell.get('revisat'):
            x['revisat'] = vell['revisat']
        imatges = {'mapa': mapa(x), 'cap': capcalera(x), 'icona': icona()}
        docs = [(pagina(D, perfils, x, l, imatges, val), os.path.join(dir_pdf, 'neu-pirineu-%s_%s.pdf' % (mes, l))) for l in IDI]
        print(mes, imprimeix(docs, prova))
        with open(os.path.join(dir_json, mes + '.json'), 'w', encoding='utf-8') as fh:
            json.dump(x, fh, ensure_ascii=False, separators=(',', ':'))
    if not prova:
        ix = []
        for nom in sorted(os.listdir(dir_json), reverse=True):
            if nom[:4].isdigit():
                x = C.llegeix('dades', 'informes', nom)
                ix.append({k: x.get(k) for k in ('mes', 'publicat', 'revisat', 'km2', 'imatge')})
        with open(os.path.join(dir_json, 'index.json'), 'w', encoding='utf-8') as fh:
            json.dump(ix, fh, ensure_ascii=False, separators=(',', ':'))


if __name__ == '__main__':
    main()
