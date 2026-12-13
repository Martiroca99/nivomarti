"""Escriu les pàgines estàtiques dels cims i de les estacions (cims/ID.html, estacions/ID.html, també a es/ i en/),
a partir de dades/llocs.json (scripts/llocs.py). Capçalera, menú i peu: els de muntanya.html de cada idioma, perquè
les pàgines tinguin exactament el mateix aspecte que la resta del web. El text ja surt traduït (Google l'indexa tal qual).
"""
import datetime as dt, html, json, math, os, re

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = 'https://martiroca99.github.io/nivomarti/'
IDIOMES = ['ca', 'es', 'en']
LOCALE = {'ca': 'ca_ES', 'es': 'es_ES', 'en': 'en_GB'}
SITE = {'ca': 'La neu en xifres', 'es': 'La nieve en cifras', 'en': 'Snow in Numbers'}
MESOS = {
    'ca': ['de gener', 'de febrer', 'de març', "d'abril", 'de maig', 'de juny', 'de juliol', "d'agost", 'de setembre', "d'octubre", 'de novembre', 'de desembre'],
    'es': ['de enero', 'de febrero', 'de marzo', 'de abril', 'de mayo', 'de junio', 'de julio', 'de agosto', 'de septiembre', 'de octubre', 'de noviembre', 'de diciembre'],
    'en': ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']}
MES_CURT = {'ca': ['nov.', 'des.', 'gen.', 'febr.', 'març', 'abr.', 'maig', 'juny'], 'es': ['nov.', 'dic.', 'ene.', 'feb.', 'mar.', 'abr.', 'may.', 'jun.'],
            'en': ['Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun']}

T = {
    'ca': {
        'or': {'N': 'nord', 'E': 'est', 'S': 'sud', 'O': 'oest'}, 'or_cara': 'cara {0}',
        'cim': 'Cim', 'estacio': "Estació d'esquí", 'muntanya': 'A la muntanya', 'cims': 'Cims', 'estacions': "Estacions d'esquí",
        'title_cim': 'Neu al {0} avui ({1} m)', 'title_est': 'Neu a {0} avui: les pistes vistes pel satèl·lit',
        'desc_cim': 'Hi ha neu al {0} ({1} m)? Neu vista pel satèl·lit Sentinel-2 el {2}, cota de neu a la {3}, comparació amb l\'habitual i enllaços a la previsió i al mapa 3D.',
        'desc_est': 'Hi ha neu a {0}? % de les pistes amb neu segons el satèl·lit Sentinel-2 el {1}, neu per altitud i comparació amb l\'habitual a les mateixes altituds.',
        'sub_cim': '{0} m · {1}', 'tec': "Neu d'avui vista pel satèl·lit Sentinel-2 · s'actualitza cada dia",
        'sub_est_alpi': 'Esquí alpí · pistes entre {0} i {1} m · {2}', 'sub_est_nordic': 'Esquí nòrdic · circuits entre {0} i {1} m · {2}',
        'q_cim': 'Hi ha neu al {0}?', 'q_est': 'Hi ha neu a {0}?',
        'fr': ['Hi trobaràs neu', 'Neu probable, a clapes', 'Poca neu', 'Sense neu'],
        'fr_est': ['Pistes ben cobertes de neu', 'Neu a bona part de les pistes', 'Poca neu a les pistes', 'Pistes gairebé sense neu'],
        'expl_cim': 'Neu a la zona entre {0} i {1} m de la {2}{3}, segons la imatge Sentinel-2 del {4}.', 'expl_local': ', i al voltant del cim (500 m)',
        'expl_est': 'Part de les pistes amb neu (píxels de 20 m que toquen una pista), segons la imatge Sentinel-2 del {0}.',
        'avis_est': 'El satèl·lit no distingeix la neu natural de l\'artificial ni sap quines pistes són obertes: per esquiar, mira el parte de l\'estació.',
        'nuvol': ' Un {0} % de les pistes quedava tapat per núvols.',
        'k_cim': 'Al cim', 'k_cim_d': 'píxels de 20 m del cim', 'k_ratlla': 'El cim és a la ratlla de l\'àrea que analitzem',
        'estat': {'neu': 'Neu', 'clapes': 'Clapes', 'sense': 'Sense neu', 'nuvol': 'Núvol'},
        'k_cota': 'Cota de neu a la {0}', 'k_cota_d': 'zona {0}', 'k_hab': 'Respecte a l\'habitual', 'k_hab_d': 'a {0}–{1} m, {2}: avui {3} %, habitual {4} % ({5})',
        'k_hab_est': 'Neu natural al voltant', 'k_hab_est_d': 'terreny de la zona a l\'altitud i orientació de les pistes: avui {0} %, habitual {1} % ({2})',
        'k_alt': 'Altitud', 'k_alt_d': 'ruta habitual per la {0}', 'k_neu': 'Neu contínua', 'k_neu_d': 'i un {0} % més amb clapes',
        'k_pistes': 'On miren les pistes', 'k_pistes_d': '{0} % al {1}', 'k_cota_zona': 'Cota de neu a la zona',
        'hab': {'molt_mes': 'molta més neu que de costum', 'mes': 'més neu que de costum', 'normal': 'una quantitat normal', 'menys': 'menys neu que de costum',
                'molt_menys': 'molta menys neu que de costum', 'poca_base': 'normalment encara no n\'hi ha'},
        'hab_curt': {'molt_mes': 'Molt per sobre', 'mes': 'Per sobre', 'normal': 'Normal', 'menys': 'Per sota', 'molt_menys': 'Molt per sota', 'poca_base': 'Sense referència'},
        'anys': 'temporades {0} a {1}',
        'g_temp': 'La neu aquesta temporada vs. altres anys', 'g_temp_peu': '% del terreny nevat a la zona entre {0} i {1} m{2}, a cada imatge Sentinel-2. Ombra: terç central de les {3}; línia discontínua: la mitjana.',
        'g_temp_peu_est': '% del terreny nevat a la zona, ponderat amb l\'altitud i l\'orientació de cada punt de les pistes, a cada imatge Sentinel-2. Ombra: terç central de les {0}; línia discontínua: la mitjana.',
        'g_aquesta': 'aquesta temporada', 'g_mitjana': 'mitjana', 'g_terc': 'el més habitual',
        'g_alt': 'Neu per altitud a les pistes', 'g_alt_peu': 'Part de les pistes amb neu a cada franja de 200 m (imatge del {0}).', 'g_alt_poques': 'poques dades',
        'g_mapa': 'Vist pel satèl·lit', 'g_mapa_peu_cim': 'En blau, la neu detectada el {0}. El cercle marca els 500 m al voltant del cim.',
        'g_mapa_peu_est': 'En blau, la neu detectada el {0}. Les línies vermelles són les pistes (OpenStreetMap).',
        'b_fitxa': 'Fitxa completa', 'b_fitxa_d': 'previsió, gruix de neu a l\'estació més propera, perill d\'allaus i webcam',
        'b_3d': '⛰ Mira-ho en 3D', 'b_3d_d': 'gira la muntanya i mira on queda la neu a cada vessant',
        'com': 'Com ho calculem', 'beta_t': 'Estimació encara no validada. Mira l\'estat de validació de cada dada.',
        'com_cim': ['<b>La xifra.</b> La mateixa que la fitxa del lloc a «A la muntanya»: la mitjana entre el % de terreny nevat a la zona a l\'altitud del cim i a l\'orientació de la ruta habitual (perfil de la zona, Sentinel-2) i la neu que es veu en un radi de 500 m del cim. Si el cim és a la ratlla de l\'àrea que analitzem, només el perfil de la zona.',
                    '<b>Al cim.</b> Els 3 × 3 píxels de 20 m que envolten el cim: neu si gairebé la meitat són neu, clapes si n\'hi ha prou entre neu i clapes, núvol si estan tapats.',
                    '<b>L\'habitual.</b> El % nevat de la mateixa zona, franja de 100 m i orientació a totes les imatges Sentinel-2 des del 2017, interpolat al mateix dia de la temporada. «Normal» vol dir dins el terç central de les altres temporades (la mateixa regla que la portada).'],
        'com_est': ['<b>La zona de pistes.</b> Les pistes d\'esquí {0} de l\'estació a OpenStreetMap (© col·laboradors d\'OpenStreetMap, ODbL). Cada píxel de 20 m de la capa de neu que toca una pista compta una vegada.',
                    '<b>La xifra.</b> Neu = 1, clapes = ½, sense neu = 0; els píxels tapats per núvols no compten. Les altituds i orientacions surten del relleu Copernicus GLO-30 (30 m).',
                    '<b>L\'habitual.</b> No tenim mapes antics de cada pista, així que comparem la neu natural del voltant: el % nevat de la zona a les mateixes franges d\'altitud i orientacions que les pistes, a totes les imatges Sentinel-2 des del 2017, interpolat al mateix dia de la temporada. Per això pot ser més baix que la xifra de les pistes, on hi pot haver neu artificial i trepitjada.'],
        'alpi': "d'alpí", 'nordic': 'de nòrdic',
        'altres_cims': 'Altres cims', 'altres_est': "Estacions d'esquí", 'mapa_tot': 'Mapa de tots els llocs →',
        'llegir': 'Com llegir-ho',
        'peu': 'Dades actualitzades cada dia amb l\'última imatge Sentinel-2 sense núvols. Aquesta pàgina no substitueix el butlletí d\'allaus (ICGC) ni el teu criteri a la muntanya.',
        'pct_neu': 'neu',
    },
    'es': {
        'or': {'N': 'norte', 'E': 'este', 'S': 'sur', 'O': 'oeste'}, 'or_cara': 'cara {0}',
        'cim': 'Cumbre', 'estacio': 'Estación de esquí', 'muntanya': 'En la montaña', 'cims': 'Cumbres', 'estacions': 'Estaciones de esquí',
        'title_cim': 'Nieve en el {0} hoy ({1} m)', 'title_est': 'Nieve en {0} hoy: las pistas vistas por el satélite',
        'desc_cim': '¿Hay nieve en el {0} ({1} m)? Nieve vista por el satélite Sentinel-2 el {2}, cota de nieve en la {3}, comparación con lo habitual y enlaces a la previsión y al mapa 3D.',
        'desc_est': '¿Hay nieve en {0}? % de las pistas con nieve según el satélite Sentinel-2 el {1}, nieve por altitud y comparación con lo habitual a las mismas altitudes.',
        'sub_cim': '{0} m · {1}', 'tec': 'Nieve de hoy vista por el satélite Sentinel-2 · se actualiza cada día',
        'sub_est_alpi': 'Esquí alpino · pistas entre {0} y {1} m · {2}', 'sub_est_nordic': 'Esquí nórdico · circuitos entre {0} y {1} m · {2}',
        'q_cim': '¿Hay nieve en el {0}?', 'q_est': '¿Hay nieve en {0}?',
        'fr': ['Encontrarás nieve', 'Nieve probable, a manchas', 'Poca nieve', 'Sin nieve'],
        'fr_est': ['Pistas bien cubiertas de nieve', 'Nieve en buena parte de las pistas', 'Poca nieve en las pistas', 'Pistas casi sin nieve'],
        'expl_cim': 'Nieve en la zona entre {0} y {1} m de la {2}{3}, según la imagen Sentinel-2 del {4}.', 'expl_local': ', y alrededor de la cumbre (500 m)',
        'expl_est': 'Parte de las pistas con nieve (píxeles de 20 m que tocan una pista), según la imagen Sentinel-2 del {0}.',
        'avis_est': 'El satélite no distingue la nieve natural de la artificial ni sabe qué pistas están abiertas: para esquiar, mira el parte de la estación.',
        'nuvol': ' Un {0} % de las pistas quedaba tapado por nubes.',
        'k_cim': 'En la cumbre', 'k_cim_d': 'píxeles de 20 m de la cumbre', 'k_ratlla': 'La cumbre está en el límite del área que analizamos',
        'estat': {'neu': 'Nieve', 'clapes': 'Manchas', 'sense': 'Sin nieve', 'nuvol': 'Nube'},
        'k_cota': 'Cota de nieve en la {0}', 'k_cota_d': 'zona {0}', 'k_hab': 'Respecto a lo habitual', 'k_hab_d': 'a {0}–{1} m, {2}: hoy {3} %, habitual {4} % ({5})',
        'k_hab_est': 'Nieve natural alrededor', 'k_hab_est_d': 'terreno de la zona a la altitud y orientación de las pistas: hoy {0} %, habitual {1} % ({2})',
        'k_alt': 'Altitud', 'k_alt_d': 'ruta habitual por la {0}', 'k_neu': 'Nieve continua', 'k_neu_d': 'y un {0} % más con manchas',
        'k_pistes': 'Hacia dónde miran las pistas', 'k_pistes_d': '{0} % al {1}', 'k_cota_zona': 'Cota de nieve en la zona',
        'hab': {'molt_mes': 'mucha más nieve de lo habitual', 'mes': 'más nieve de lo habitual', 'normal': 'una cantidad normal', 'menys': 'menos nieve de lo habitual',
                'molt_menys': 'mucha menos nieve de lo habitual', 'poca_base': 'normalmente aún no hay'},
        'hab_curt': {'molt_mes': 'Muy por encima', 'mes': 'Por encima', 'normal': 'Normal', 'menys': 'Por debajo', 'molt_menys': 'Muy por debajo', 'poca_base': 'Sin referencia'},
        'anys': 'temporadas {0} a {1}',
        'g_temp': 'La nieve esta temporada vs. otros años', 'g_temp_peu': '% del terreno nevado en la zona entre {0} y {1} m{2}, en cada imagen Sentinel-2. Sombra: tercio central de las {3}; línea discontinua: la media.',
        'g_temp_peu_est': '% del terreno nevado en la zona, ponderado con la altitud y la orientación de cada punto de las pistas, en cada imagen Sentinel-2. Sombra: tercio central de las {0}; línea discontinua: la media.',
        'g_aquesta': 'esta temporada', 'g_mitjana': 'media', 'g_terc': 'lo más habitual',
        'g_alt': 'Nieve por altitud en las pistas', 'g_alt_peu': 'Parte de las pistas con nieve en cada franja de 200 m (imagen del {0}).', 'g_alt_poques': 'pocos datos',
        'g_mapa': 'Visto por el satélite', 'g_mapa_peu_cim': 'En azul, la nieve detectada el {0}. El círculo marca los 500 m alrededor de la cumbre.',
        'g_mapa_peu_est': 'En azul, la nieve detectada el {0}. Las líneas rojas son las pistas (OpenStreetMap).',
        'b_fitxa': 'Ficha completa', 'b_fitxa_d': 'previsión, espesor de nieve en la estación más cercana, peligro de aludes y webcam',
        'b_3d': '⛰ Míralo en 3D', 'b_3d_d': 'gira la montaña y mira dónde queda la nieve en cada vertiente',
        'com': 'Cómo lo calculamos', 'beta_t': 'Estimación aún no validada. Mira el estado de validación de cada dato.',
        'com_cim': ['<b>La cifra.</b> La misma que la ficha del lugar en «En la montaña»: la media entre el % de terreno nevado en la zona a la altitud de la cumbre y en la orientación de la ruta habitual (perfil de la zona, Sentinel-2) y la nieve que se ve en un radio de 500 m de la cumbre. Si la cumbre está en el límite del área que analizamos, solo el perfil de la zona.',
                    '<b>En la cumbre.</b> Los 3 × 3 píxeles de 20 m que rodean la cumbre: nieve si casi la mitad son nieve, manchas si hay suficientes entre nieve y manchas, nube si están tapados.',
                    '<b>Lo habitual.</b> El % nevado de la misma zona, franja de 100 m y orientación en todas las imágenes Sentinel-2 desde 2017, interpolado al mismo día de la temporada. «Normal» quiere decir dentro del tercio central de las otras temporadas (la misma regla que la portada).'],
        'com_est': ['<b>La zona de pistas.</b> Las pistas de esquí {0} de la estación en OpenStreetMap (© colaboradores de OpenStreetMap, ODbL). Cada píxel de 20 m de la capa de nieve que toca una pista cuenta una vez.',
                    '<b>La cifra.</b> Nieve = 1, manchas = ½, sin nieve = 0; los píxeles tapados por nubes no cuentan. Las altitudes y orientaciones salen del relieve Copernicus GLO-30 (30 m).',
                    '<b>Lo habitual.</b> No tenemos mapas antiguos de cada pista, así que comparamos la nieve natural de alrededor: el % nevado de la zona en las mismas franjas de altitud y orientaciones que las pistas, en todas las imágenes Sentinel-2 desde 2017, interpolado al mismo día de la temporada. Por eso puede ser más bajo que la cifra de las pistas, donde puede haber nieve artificial y pisada.'],
        'alpi': 'de alpino', 'nordic': 'de nórdico',
        'altres_cims': 'Otras cumbres', 'altres_est': 'Estaciones de esquí', 'mapa_tot': 'Mapa de todos los lugares →',
        'llegir': 'Cómo leerlo',
        'peu': 'Datos actualizados cada día con la última imagen Sentinel-2 sin nubes. Esta página no sustituye al boletín de aludes (ICGC) ni a tu criterio en la montaña.',
        'pct_neu': 'nieve',
    },
    'en': {
        'or': {'N': 'north', 'E': 'east', 'S': 'south', 'O': 'west'}, 'or_cara': '{0} face',
        'cim': 'Peak', 'estacio': 'Ski resort', 'muntanya': 'In the mountains', 'cims': 'Peaks', 'estacions': 'Ski resorts',
        'title_cim': 'Snow on {0} today ({1} m)', 'title_est': 'Snow at {0} today: the slopes seen from space',
        'desc_cim': 'Is there snow on {0} ({1} m)? Snow seen by the Sentinel-2 satellite on {2}, snow line on the {3}, comparison with the usual and links to the forecast and the 3D map.',
        'desc_est': 'Is there snow at {0}? Share of the slopes with snow according to the Sentinel-2 satellite on {1}, snow by altitude and comparison with the usual at the same altitudes.',
        'sub_cim': '{0} m · {1}', 'tec': 'Today\'s snow seen by the Sentinel-2 satellite · updated every day',
        'sub_est_alpi': 'Alpine skiing · slopes between {0} and {1} m · {2}', 'sub_est_nordic': 'Cross-country skiing · trails between {0} and {1} m · {2}',
        'q_cim': 'Is there snow on {0}?', 'q_est': 'Is there snow at {0}?',
        'fr': ['You will find snow', 'Likely snow, in patches', 'Little snow', 'No snow'],
        'fr_est': ['Slopes well covered with snow', 'Snow on a good part of the slopes', 'Little snow on the slopes', 'Slopes almost without snow'],
        'expl_cim': 'Snow in the zone between {0} and {1} m on the {2}{3}, from the Sentinel-2 image of {4}.', 'expl_local': ', and around the summit (500 m)',
        'expl_est': 'Share of the slopes with snow (20 m pixels touching a slope), from the Sentinel-2 image of {0}.',
        'avis_est': 'The satellite cannot tell natural from artificial snow, nor which slopes are open: before skiing, check the resort\'s snow report.',
        'nuvol': ' {0} % of the slopes was hidden by clouds.',
        'k_cim': 'On the summit', 'k_cim_d': '20 m pixels around the summit', 'k_ratlla': 'The summit lies on the edge of the area we analyse',
        'estat': {'neu': 'Snow', 'clapes': 'Patches', 'sense': 'No snow', 'nuvol': 'Cloud'},
        'k_cota': 'Snow line on the {0}', 'k_cota_d': 'zone {0}', 'k_hab': 'Compared with the usual', 'k_hab_d': 'at {0}–{1} m, {2}: today {3} %, usual {4} % ({5})',
        'k_hab_est': 'Natural snow around', 'k_hab_est_d': 'ground in the zone at the altitude and aspect of the slopes: today {0} %, usual {1} % ({2})',
        'k_alt': 'Altitude', 'k_alt_d': 'usual route on the {0}', 'k_neu': 'Continuous snow', 'k_neu_d': 'plus {0} % in patches',
        'k_pistes': 'Where the slopes face', 'k_pistes_d': '{0} % {1}', 'k_cota_zona': 'Snow line in the zone',
        'hab': {'molt_mes': 'much more snow than usual', 'mes': 'more snow than usual', 'normal': 'about the usual amount', 'menys': 'less snow than usual',
                'molt_menys': 'much less snow than usual', 'poca_base': 'usually still no snow'},
        'hab_curt': {'molt_mes': 'Well above', 'mes': 'Above', 'normal': 'Normal', 'menys': 'Below', 'molt_menys': 'Well below', 'poca_base': 'No reference'},
        'anys': 'seasons {0} to {1}',
        'g_temp': 'Snow this season vs. other years', 'g_temp_peu': '% of snow-covered ground in the zone between {0} and {1} m{2}, at each Sentinel-2 image. Shading: middle third of the {3}; dashed line: the mean.',
        'g_temp_peu_est': '% of snow-covered ground in the zone, weighted by the altitude and aspect of each point of the slopes, at each Sentinel-2 image. Shading: middle third of the {0}; dashed line: the mean.',
        'g_aquesta': 'this season', 'g_mitjana': 'mean', 'g_terc': 'most usual',
        'g_alt': 'Snow by altitude on the slopes', 'g_alt_peu': 'Share of the slopes with snow in each 200 m band (image of {0}).', 'g_alt_poques': 'little data',
        'g_mapa': 'Seen from space', 'g_mapa_peu_cim': 'In blue, snow detected on {0}. The circle marks 500 m around the summit.',
        'g_mapa_peu_est': 'In blue, snow detected on {0}. Red lines are the slopes (OpenStreetMap).',
        'b_fitxa': 'Full card', 'b_fitxa_d': 'forecast, snow depth at the nearest station, avalanche danger and webcam',
        'b_3d': '⛰ See it in 3D', 'b_3d_d': 'turn the mountain and see where the snow lies on each slope',
        'com': 'How we calculate it', 'beta_t': 'Estimate not yet validated. See the validation status of each figure.',
        'com_cim': ['<b>The figure.</b> The same as the place card in «In the mountains»: the mean of the % of snow-covered ground in the zone at the summit\'s altitude and the aspect of the usual route (zone profile, Sentinel-2) and the snow seen within 500 m of the summit. If the summit lies on the edge of the area we analyse, only the zone profile.',
                    '<b>On the summit.</b> The 3 × 3 pixels of 20 m around the summit: snow if almost half are snow, patches if there are enough snow and patch pixels, cloud if they are hidden.',
                    '<b>The usual.</b> The % of snow-covered ground in the same zone, 100 m band and aspect in every Sentinel-2 image since 2017, interpolated to the same day of the season. «Normal» means within the middle third of the other seasons (the same rule as the home page).'],
        'com_est': ['<b>The ski area.</b> The resort\'s {0} slopes in OpenStreetMap (© OpenStreetMap contributors, ODbL). Each 20 m pixel of the snow layer touching a slope counts once.',
                    '<b>The figure.</b> Snow = 1, patches = ½, no snow = 0; pixels hidden by clouds do not count. Altitudes and aspects come from the Copernicus GLO-30 elevation model (30 m).',
                    '<b>The usual.</b> We have no past maps of each slope, so we compare the natural snow around: the % of snow-covered ground in the zone at the same altitude bands and aspects as the slopes, in every Sentinel-2 image since 2017, interpolated to the same day of the season. That is why it can be lower than the slopes figure, where there may be artificial and groomed snow.'],
        'alpi': 'alpine', 'nordic': 'cross-country',
        'altres_cims': 'Other peaks', 'altres_est': 'Ski resorts', 'mapa_tot': 'Map of all places →',
        'llegir': 'How to read it',
        'peu': 'Data updated every day with the latest cloud-free Sentinel-2 image. This page does not replace the avalanche bulletin (ICGC) or your own judgement in the mountains.',
        'pct_neu': 'snow',
    }
}

ZONES = {  # noms de les zones (BPA) traduïts com a i18n/*.json
    'es': {"Aran - Franja Nord de la Pallaresa": "Arán - Franja Norte de la Pallaresa", "Ribagorçana - Vall Fosca": "Ribagorzana - Vall Fosca",
           "Vessant Nord del Cadí - Moixeró": "Vertiente Norte del Cadí - Moixeró"},
    'en': {"Aran - Franja Nord de la Pallaresa": "Aran - Northern Pallaresa strip", "Vessant Nord del Cadí - Moixeró": "Cadí - Moixeró north slope"}}


def e(t):
    return html.escape(str(t), quote=True)


def f(t, *a):
    for i, x in enumerate(a):
        t = t.replace('{%d}' % i, str(x))
    return t


def nf(x, l):
    s = '{:,}'.format(int(round(x)))
    return s.replace(',', '.') if l in ('ca', 'es') else s


def data_llarga(iso, l):
    d = dt.date.fromisoformat(iso)
    return ('%s %s %d' % (d.day, MESOS[l][d.month - 1], d.year)) if l == 'en' else ('%d %s de %d' % (d.day, MESOS[l][d.month - 1], d.year))


def data_curta(iso, l):
    d = dt.date.fromisoformat(iso)
    if l == 'en':
        return '%d %s' % (d.day, MESOS[l][d.month - 1])
    return '%d %s' % (d.day, MESOS[l][d.month - 1])


def zona_nom(z, l):
    if l == 'ca':
        return z
    try:
        dic = json.load(open(os.path.join(ARREL, 'i18n', l + '.json'), encoding='utf-8'))
        return dic.get(z) or ZONES.get(l, {}).get(z) or z
    except Exception:  # noqa: BLE001
        return ZONES.get(l, {}).get(z) or z


def color(p):
    if p is None:
        return '#8a94a6'
    return '#1f6feb' if p >= 70 else '#4da3ff' if p >= 40 else '#9cc8ff' if p >= 15 else '#c9a27a'


def classe(p):
    return 0 if p >= 70 else 1 if p >= 40 else 2 if p >= 15 else 3


# =============================== PLANTILLA (de muntanya.html) ===============================
def plantilla(l):
    p = os.path.join(ARREL, 'muntanya.html' if l == 'ca' else l + '/muntanya.html')
    s = open(p, encoding='utf-8').read()
    tema = re.search(r'<script>document\.documentElement\.classList.*?</script>', s).group(0)
    cap = s[s.index('<meta name="theme-color"'):s.index('<link rel="stylesheet" href="vendor/leaflet')]
    estil = re.search(r'<link rel="stylesheet" href="estil\.css\?v=\d+">', s).group(0)
    i18n = ''.join(re.findall(r'<script src="i18n/[^"]+"></script>\s*', s))
    bloc_idi = re.search(r'<style>\.idiomes.*?</style>', s).group(0)
    header = s[s.index('<header>'):s.index('</header>') + len('</header>')]
    footer = s[s.index('<footer'):s.index('</footer>') + len('</footer>')]
    comu = re.search(r'<script src="comu\.js\?v=\d+"></script>', s).group(0)
    punt = re.search(r'<script src="punt\.js\?v=\d+"></script>', s).group(0)
    return {'tema': tema, 'cap': cap, 'estil': estil, 'i18n': i18n, 'bloc_idi': bloc_idi, 'header': header, 'footer': footer, 'comu': comu, 'punt': punt}


def cami(l, carpeta, idd):
    return ('' if l == 'ca' else l + '/') + '%s/%s.html' % (carpeta, idd)


def capcalera(P, l, carpeta, idd, h1, sub, tec):
    h = P['header']
    sel = '<div class="idiomes" role="navigation" aria-label="Idioma · Language">' + ''.join(
        '<a href="%s" hreflang="%s" lang="%s" title="%s"%s>%s</a>' % (cami(x, carpeta, idd), x, x, {'ca': 'Català', 'es': 'Español', 'en': 'English'}[x],
                                                                     ' aria-current="true"' if x == l else '', x.upper()) for x in IDIOMES) + '</div>'
    h = re.sub(r'<div class="idiomes".*?</div>', sel, h, count=1, flags=re.S)
    h = re.sub(r'<h1>.*?</h1>', '<h1>%s</h1>' % e(h1), h, count=1, flags=re.S)
    h = re.sub(r'<p class="subtitol">.*?</p>', '<p class="subtitol">%s</p>' % e(sub), h, count=1, flags=re.S)
    h = re.sub(r'<p class="tecnic">.*?</p>', '<p class="tecnic">%s</p>' % e(tec), h, count=1, flags=re.S)
    h = re.sub(r'\s*<div class="seccions">.*?</div>', '', h, count=1, flags=re.S)
    return h


def pagina(P, l, carpeta, idd, titol, desc, h1, sub, tec, cos, jsonld, dades_js):
    base = '../' if l == 'ca' else '../../'
    url = URL + cami(l, carpeta, idd)
    alt = ''.join('  <link rel="alternate" hreflang="%s" href="%s">\n' % (x, URL + cami(x, carpeta, idd)) for x in IDIOMES)
    alt += '  <link rel="alternate" hreflang="x-default" href="%s">\n' % (URL + cami('ca', carpeta, idd))
    tt = '%s · %s' % (titol, SITE[l])
    og = 'img/og/muntanya.jpg' if l == 'ca' else 'img/og/muntanya_%s.jpg' % l   # targeta de «A la muntanya»
    return ('<!DOCTYPE html>\n<!-- Pàgina generada cada dia per scripts/llocs.py (dades de dades/llocs.json). No l\'editis a mà. -->\n'
            '<html lang="%s">\n%s\n<head>\n  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">\n'
            '  <base href="%s">\n  %s<title>%s</title>\n  <meta name="description" content="%s">\n  <link rel="canonical" href="%s">\n'
            '  <meta property="og:type" content="website">\n  <meta property="og:locale" content="%s">\n  <meta property="og:site_name" content="%s">\n'
            '  <meta property="og:title" content="%s">\n  <meta property="og:description" content="%s">\n  <meta property="og:url" content="%s">\n'
            '  <meta property="og:image" content="%s%s">\n  <meta property="og:image:width" content="1200">\n  <meta property="og:image:height" content="630">\n'
            '  <meta name="twitter:card" content="summary_large_image">\n  <meta name="twitter:title" content="%s">\n  <meta name="twitter:description" content="%s">\n'
            '  <meta name="twitter:image" content="%s%s">\n  %s'
            '  <link rel="stylesheet" href="vendor/leaflet/leaflet.css">\n  %s\n%s  %s\n'
            '  <script type="application/ld+json">%s</script>\n</head>\n<body>\n\n%s\n\n%s\n\n%s\n\n'
            '%s\n<script src="vendor/leaflet/leaflet.js"></script>\n%s\n<script>window.LLOC = %s;</script>\n<script src="llocs.js?v=1"></script>\n<script src="targeta.js?v=2" defer></script>\n</body>\n</html>\n') % (
        l, P['tema'], base, P['i18n'], e(tt), e(desc), url, LOCALE[l], SITE[l], e(tt), e(desc), url, URL, og, e(tt), e(desc), URL, og,
        P['cap'], P['estil'], alt, P['bloc_idi'], json.dumps(jsonld, ensure_ascii=False).replace('</', '<\\/'),
        capcalera(P, l, carpeta, idd, h1, sub, tec), cos, P['footer'], P['comu'], P['punt'], json.dumps(dades_js, ensure_ascii=False).replace('</', '<\\/'))


# =============================== PECES ===============================
def veredicte(pct, frase, explica):
    return ('<div class="m-veredicte">\n    <svg viewBox="0 0 120 70" class="m-indicador" role="img" aria-label="%s %%">'
            '<path d="M10 62 A50 50 0 0 1 110 62" fill="none" stroke="var(--targeta-vora)" stroke-width="12" stroke-linecap="round"/>'
            '<path d="M10 62 A50 50 0 0 1 110 62" fill="none" stroke="%s" stroke-width="12" stroke-linecap="round" pathLength="100" stroke-dasharray="%s 100"/>'
            '<text x="60" y="58" text-anchor="middle" class="m-pct">%s</text></svg>\n'
            '    <div>%s%s</div>\n  </div>') % (
        '–' if pct is None else pct, color(pct), pct or 0, '–' if pct is None else '%d %%' % pct,
        '<p class="m-frase">%s</p>' % e(frase), ''.join('<p class="m-explica">%s</p>' % x for x in explica))


def xifra(et, val, det):
    return '<div class="xifra"><span class="etiqueta">%s</span><span class="valor">%s</span><span class="detall">%s</span></div>' % (e(et), e(val), det)


def grafic_temporada(corba, l, data):
    """SVG nítid: aquesta temporada (línia i punts) sobre el terç central i la mitjana de les altres temporades."""
    W, H, ml, mr, mt, mb = 480, 250, 44, 12, 12, 30
    pw, ph = W - ml - mr, H - mt - mb
    X = lambda d: ml + pw * d / 212.0
    Y = lambda v: mt + ph * (1 - v / 100.0)
    s = ['<svg class="ll-temp" viewBox="0 0 %d %d" role="img" aria-label="%s">' % (W, H, e(T[l]['g_temp']))]
    for v in (0, 25, 50, 75, 100):
        s.append('<line x1="%d" x2="%d" y1="%.1f" y2="%.1f" class="ll-reixa"/><text x="%d" y="%.1f" class="ll-eix" text-anchor="end">%d %%</text>' % (ml, W - mr, Y(v), Y(v), ml - 6, Y(v) + 4.5, v))
    for i, (d) in enumerate([0, 30, 61, 92, 120, 151, 181, 212]):
        s.append('<text x="%.1f" y="%d" class="ll-eix" text-anchor="%s">%s</text>' % (X(d), H - 9, 'start' if i == 0 else 'end' if i == 7 else 'middle', MES_CURT[l][i]))
    b = corba['banda']
    if b:
        up = ' '.join('%.1f,%.1f' % (X(x), Y(hi)) for x, m, lo, hi in b)
        dn = ' '.join('%.1f,%.1f' % (X(x), Y(lo)) for x, m, lo, hi in reversed(b))
        s.append('<polygon points="%s %s" class="ll-banda"/>' % (up, dn))
        s.append('<polyline points="%s" class="ll-mitjana"/>' % ' '.join('%.1f,%.1f' % (X(x), Y(m)) for x, m, lo, hi in b))
    m = corba['meva']
    if m:
        s.append('<polyline points="%s" class="ll-meva"/>' % ' '.join('%.1f,%.1f' % (X(x), Y(v)) for x, v in m))
        for x, v in m:
            s.append('<circle cx="%.1f" cy="%.1f" r="3" class="ll-punt"/>' % (X(x), Y(v)))
        x, v = m[-1]
        s.append('<circle cx="%.1f" cy="%.1f" r="5.5" class="ll-ara"/>' % (X(x), Y(v)))
    s.append('</svg>')
    s.append('<div class="ll-llegenda"><span><i class="ll-q-meva"></i>%s</span><span><i class="ll-q-banda"></i>%s</span><span><i class="ll-q-mitj"></i>%s</span></div>' % (
        e(T[l]['g_aquesta']), e(T[l]['g_terc']), e(T[l]['g_mitjana'])))
    return ''.join(s)


def anys_txt(h, l):
    if not h:
        return ''
    a0, a1 = h['des_de'], h['fins']
    return f(T[l]['anys'], '%d-%02d' % (a0, (a0 + 1) % 100), '%d-%02d' % (a1, (a1 + 1) % 100))


def links_llista(r, l, tipus, actual):
    t = T[l]
    items = []
    for k, c in sorted(r[tipus].items(), key=lambda kv: (-kv[1].get('alt', 0) if tipus == 'cims' else 0, kv[1]['nom'])):
        if k == actual:
            continue
        pct = c['pct']
        items.append('<a href="%s"><span>%s</span><b style="color:%s">%s</b></a>' % (cami(l, tipus, k), e(c['nom']), color(pct), '–' if pct is None else '%d %%' % pct))
    return '<nav class="ll-altres" aria-label="%s">%s</nav>' % (e(t['altres_cims'] if tipus == 'cims' else t['altres_est']), ''.join(items))


def beta(l):
    return '<a class="beta" href="com-funciona.html#estat-validacio" title="%s">BETA</a>' % e(T[l]['beta_t']) if l == 'ca' else \
        '<a class="beta" href="%s/com-funciona.html#estat-validacio" title="%s">BETA</a>' % (l, e(T[l]['beta_t']))


def pre(l):
    return '' if l == 'ca' else l + '/'


def botons(l, idd, lat, lon):
    t = T[l]
    return ('<div class="ll-botons"><a class="v3d-obre" href="%smuntanya.html#%s">%s →<small>%s</small></a>'
            '<a class="v3d-obre" href="%sneu3d.html#ll=%.4f,%.4f&amp;zm=13.4&amp;p=62">%s<small>%s</small></a></div>') % (
        pre(l), idd, e(t['b_fitxa']), e(t['b_fitxa_d']), pre(l), lat, lon, e(t['b_3d']), e(t['b_3d_d']))


def molla(l, carpeta, nom):
    t = T[l]
    return ('<p class="ll-molla"><a href="%smuntanya.html">%s</a> › <a href="%smuntanya.html#llocs-%s">%s</a> › <span>%s</span></p>') % (
        pre(l), e(t['muntanya']), pre(l), carpeta, e(t[carpeta]), e(nom))


def jsonld_breadcrumb(l, carpeta, nom, url):
    t = T[l]
    return {'@type': 'BreadcrumbList', 'itemListElement': [
        {'@type': 'ListItem', 'position': 1, 'name': t['muntanya'], 'item': URL + pre(l) + 'muntanya.html'},
        {'@type': 'ListItem', 'position': 2, 'name': t[carpeta], 'item': URL + pre(l) + 'muntanya.html#llocs-' + carpeta},
        {'@type': 'ListItem', 'position': 3, 'name': nom, 'item': url}]}


# =============================== CIM ===============================
def pagina_cim(P, r, l, idd, c):
    t = T[l]
    data = r['data']
    orr = t['or'][c['or']]
    cara = f(t['or_cara'], orr)
    i = max(0, min(21, int((c['alt'] - 1000) // 100)))
    a0, a1 = 1000 + 100 * i, 1100 + 100 * i
    z = zona_nom(c['zona'], l)
    pct = c['pct']
    fr = t['fr'][classe(pct)] if pct is not None else '–'
    expl = [f(t['expl_cim'], nf(a0, l), nf(a1, l), cara, '' if c['local'] is None else t['expl_local'], data_llarga(data, l))]
    h = c['habitual']
    ks = []
    if c.get('ratlla') and c['cim'] in (None, 'sense'):      # a la ratlla, un píxel transparent pot ser fora de l'àrea
        ks.append(xifra(t['k_cim'], '–', e(t['k_ratlla'])))
    else:
        ks.append(xifra(t['k_cim'], t['estat'].get(c['cim'], '–'), e(t['k_cim_d'])))
    cota = c['cota_or_text']
    cota_v = nf(c['cota_or'], l) + ' m' if c['cota_or'] else '–'
    cota_d = e(f(t['k_cota_d'], z)) if c['cota_or'] else e({'ca': 'el % nevat no arriba al 50 %', 'es': 'el % nevado no llega al 50 %', 'en': 'less than 50 % is snow-covered'}[l]) + ' · ' + e(f(t['k_cota_d'], z))
    ks.append(xifra(f(t['k_cota'], cara), cota_v, cota_d))
    if h:
        ks.append(xifra(t['k_hab'], t['hab_curt'][h['judici']], e(f(t['k_hab_d'], nf(a0, l), nf(a1, l), cara, h['avui'], h['mitjana'], anys_txt(h, l)))))
    ks.append(xifra(t['k_alt'], nf(c['alt'], l) + ' m', e(f(t['k_alt_d'], cara))))
    h2 = f(t['q_cim'], c['nom'])
    peu_g = f(t['g_temp_peu'], nf(a0, l), nf(a1, l), ', ' + cara, anys_txt(h, l))
    cos = ('<section class="dades ll-pag" id="neu">\n  %s\n  <h2>%s %s</h2>\n  %s\n  <div class="estat">%s</div>\n'
           '  <div class="grafics">\n    <div class="grafic"><h3>%s</h3><div class="m-mapa-lloc" id="ll-mapa"></div><p class="peu">%s</p></div>\n'
           '    <div class="grafic"><h3>%s</h3>%s<details class="plec"><summary>%s</summary><p class="peu">%s</p></details></div>\n  </div>\n  %s\n'
           '  <details class="fd-com"><summary>%s</summary>%s</details>\n</section>\n\n'
           '<section class="dades" id="altres">\n  <h2>%s</h2>\n  %s\n  <h3 class="m-h3">%s</h3>\n  %s\n  <p class="peu">%s <a href="%smuntanya.html#tria">%s</a></p>\n</section>') % (
        molla(l, 'cims', c['nom']), e(h2), beta(l), veredicte(pct, fr, expl), ''.join(ks),
        e(t['g_mapa']), e(f(t['g_mapa_peu_cim'], data_curta(data, l))), e(t['g_temp']), grafic_temporada(c['corba'], l, data), e(t['llegir']), e(peu_g),
        botons(l, idd, c['lat'], c['lon']), e(t['com']), ''.join('<p>%s</p>' % x for x in t['com_cim']),
        e(t['altres_cims']), links_llista(r, l, 'cims', idd), e(t['altres_est']), links_llista(r, l, 'estacions', None), e(t['peu']), pre(l), e(t['mapa_tot']))
    url = URL + cami(l, 'cims', idd)
    ld = {'@context': 'https://schema.org', '@graph': [
        {'@type': 'Mountain', 'name': c['nom'], 'url': url, 'geo': {'@type': 'GeoCoordinates', 'latitude': c['lat'], 'longitude': c['lon'], 'elevation': c['alt']},
         'containedInPlace': {'@type': 'Place', 'name': {'ca': 'Pirineu', 'es': 'Pirineo', 'en': 'Pyrenees'}[l]}},
        {'@type': 'WebPage', 'name': f(t['title_cim'], c['nom'], nf(c['alt'], l)), 'url': url, 'inLanguage': l, 'dateModified': r['generat'][:10],
         'about': {'@type': 'Mountain', 'name': c['nom']}, 'isPartOf': {'@type': 'WebSite', 'name': SITE[l], 'url': URL + pre(l)}},
        jsonld_breadcrumb(l, 'cims', c['nom'], url)]}
    return pagina(P, l, 'cims', idd, f(t['title_cim'], c['nom'], nf(c['alt'], l)),
                  f(t['desc_cim'], c['nom'], nf(c['alt'], l), data_llarga(data, l), cara),
                  c['nom'], f(t['sub_cim'], nf(c['alt'], l), z), t['tec'], cos, ld,
                  {'tipus': 'cim', 'lat': c['lat'], 'lon': c['lon']})


# =============================== ESTACIÓ ===============================
def pagina_est(P, r, l, idd, c):
    t = T[l]
    data = r['data']
    z = zona_nom(c['zona'], l)
    pct = c['pct']
    fr = t['fr_est'][classe(pct)] if pct is not None else '–'
    expl = [f(t['expl_est'], data_llarga(data, l)) + (f(t['nuvol'], c['nuvol']) if c['nuvol'] >= 5 else ''), t['avis_est']]
    sub = f(t['sub_est_' + c['mena']], nf(c['alt_min'], l), nf(c['alt_max'], l), z)
    h = c['habitual']
    ks = [xifra(t['k_neu'], '–' if c['neu'] is None else '%d %%' % c['neu'], e(f(t['k_neu_d'], c['clapes'] or 0)))]
    if c['orient']:
        o = max(c['orient'], key=c['orient'].get)
        ks.append(xifra(t['k_pistes'], t['or'][o].capitalize() if l != 'en' else t['or'][o].capitalize(), e(f(t['k_pistes_d'], c['orient'][o], t['or'][o]))))
    if h:
        ks.append(xifra(t['k_hab_est'], t['hab_curt'][h['judici']], e(f(t['k_hab_est_d'], h['avui'], h['mitjana'], anys_txt(h, l)))))
    if c.get('cota_zona'):
        ks.append(xifra(t['k_cota_zona'], nf(c['cota_zona'], l) + ' m', e(f(t['k_cota_d'], z))))
    barres = []
    for lo, hi, p in c['bandes']:
        barres.append('<div class="ll-barra"><span>%s–%s m</span><div><i style="width:%d%%;background:%s"></i></div><b>%s</b></div>' % (
            nf(lo, l), nf(hi, l), p or 0, color(p), '%d %%' % p if p is not None else e(t['g_alt_poques'])))
    h2 = f(t['q_est'], c['nom'])
    cos = ('<section class="dades ll-pag" id="neu">\n  %s\n  <h2>%s %s</h2>\n  %s\n  <div class="estat">%s</div>\n'
           '  <div class="grafics">\n    <div class="grafic"><h3>%s</h3><div class="m-mapa-lloc" id="ll-mapa"></div><p class="peu">%s</p></div>\n'
           '    <div class="grafic"><h3>%s</h3><div class="ll-barres">%s</div><p class="peu">%s</p></div>\n'
           '    <div class="grafic"><h3>%s</h3>%s<details class="plec"><summary>%s</summary><p class="peu">%s</p></details></div>\n  </div>\n  %s\n'
           '  <details class="fd-com"><summary>%s</summary>%s</details>\n</section>\n\n'
           '<section class="dades" id="altres">\n  <h2>%s</h2>\n  %s\n  <h3 class="m-h3">%s</h3>\n  %s\n  <p class="peu">%s <a href="%smuntanya.html#tria">%s</a></p>\n</section>') % (
        molla(l, 'estacions', c['nom']), e(h2), beta(l), veredicte(pct, fr, expl), ''.join(ks),
        e(t['g_mapa']), e(f(t['g_mapa_peu_est'], data_curta(data, l))),
        e(t['g_alt']), ''.join(barres), e(f(t['g_alt_peu'], data_curta(data, l))),
        e(t['k_hab_est'] + ': ' + t['g_temp'][0].lower() + t['g_temp'][1:]), grafic_temporada(c['corba'], l, data), e(t['llegir']), e(f(t['g_temp_peu_est'], anys_txt(h, l))),
        botons(l, idd, c['lat'], c['lon']), e(t['com']), ''.join('<p>%s</p>' % (f(x, t[c['mena']]) if k == 0 else x) for k, x in enumerate(t['com_est'])),
        e(t['altres_est']), links_llista(r, l, 'estacions', idd), e(t['altres_cims']), links_llista(r, l, 'cims', None), e(t['peu']), pre(l), e(t['mapa_tot']))
    url = URL + cami(l, 'estacions', idd)
    ld = {'@context': 'https://schema.org', '@graph': [
        {'@type': 'SkiResort', 'name': c['nom'], 'url': url, 'geo': {'@type': 'GeoCoordinates', 'latitude': c['lat'], 'longitude': c['lon']},
         'containedInPlace': {'@type': 'Place', 'name': {'ca': 'Pirineu', 'es': 'Pirineo', 'en': 'Pyrenees'}[l]}},
        {'@type': 'WebPage', 'name': f(t['title_est'], c['nom']), 'url': url, 'inLanguage': l, 'dateModified': r['generat'][:10],
         'about': {'@type': 'SkiResort', 'name': c['nom']}, 'isPartOf': {'@type': 'WebSite', 'name': SITE[l], 'url': URL + pre(l)}},
        jsonld_breadcrumb(l, 'estacions', c['nom'], url)]}
    return pagina(P, l, 'estacions', idd, f(t['title_est'], c['nom']), f(t['desc_est'], c['nom'], data_llarga(data, l)),
                  c['nom'], sub, t['tec'], cos, ld,
                  {'tipus': 'estacio', 'id': idd, 'lat': c['lat'], 'lon': c['lon'], 'caixa': c['contorn']})


# =============================== ESCRIU ===============================
def escriu(r, pistes=None):
    for l in IDIOMES:
        P = plantilla(l)
        for carpeta, fn in (('cims', pagina_cim), ('estacions', pagina_est)):
            d = os.path.join(ARREL, pre(l) + carpeta)
            os.makedirs(d, exist_ok=True)
            vells = {x for x in os.listdir(d) if x.endswith('.html')}
            for idd, c in r[carpeta].items():
                open(os.path.join(d, idd + '.html'), 'w', encoding='utf-8').write(fn(P, r, l, idd, c))
                vells.discard(idd + '.html')
            for v in vells:      # un lloc que ja no surt (p. ex. sense dades) no deixa una pàgina vella
                os.remove(os.path.join(d, v))
    sitemap(r)
    bloc_muntanya(r)


def bloc_muntanya(r):
    """Enllaços fixos a totes les pàgines dins la secció «On hi ha neu avui» de muntanya.html (muntanya.js hi posa la xifra
    del dia). Fixos perquè Google els vegi; scripts/idiomes.py els passa a es/ i en/."""
    p = os.path.join(ARREL, 'muntanya.html')
    s = open(p, encoding='utf-8').read()
    def llista(carpeta, ordre):
        return ''.join('<a href="%s/%s.html" data-ll="%s/%s"><span>%s</span><b></b></a>' % (carpeta, k, carpeta, k, e(c['nom']))
                       for k, c in sorted(r[carpeta].items(), key=ordre))
    bloc = ('<!-- llocs:inici (generat per scripts/llocs.py) -->\n'
            '  <h3 class="m-h3" id="llocs-estacions">Les estacions d\'esquí, avui %s</h3>\n'
            '  <p class="peu">Part de les pistes amb neu segons l\'última imatge del satèl·lit, sobre el traçat de les pistes d\'OpenStreetMap. Toca\'n una per veure la neu per altitud i com va respecte a l\'habitual.</p>\n'
            '  <div class="ll-altres ll-munt">%s</div>\n'
            '  <h3 class="m-h3" id="llocs-cims">La neu als cims</h3>\n'
            '  <p class="peu">Cada cim té la seva pàgina amb la neu d\'avui, la cota a la cara de la ruta habitual i la temporada comparada amb altres anys.</p>\n'
            '  <div class="ll-altres ll-munt">%s</div>\n'
            '  <!-- llocs:fi -->') % (beta('ca'), llista('estacions', lambda kv: kv[1]['nom']), llista('cims', lambda kv: -kv[1]['alt']))
    nou = re.sub(r'<!-- llocs:inici.*?<!-- llocs:fi -->', lambda m: bloc, s, count=1, flags=re.S)
    if nou != s:
        open(p, 'w', encoding='utf-8').write(nou)


def sitemap(r):
    """Afegeix les pàgines al sitemap (només la versió catalana: scripts/idiomes.py hi afegeix es/ i en/; aquí també, per si no s'executa)."""
    p = os.path.join(ARREL, 'sitemap.xml')
    s = open(p, encoding='utf-8').read()
    s = re.sub(r'\s*<url><loc>[^<]*/(?:cims|estacions)/[^<]*</loc>.*?</url>', '', s, flags=re.S)
    nous = []
    for carpeta in ('cims', 'estacions'):
        for idd in r[carpeta]:
            alt = ''.join('<xhtml:link rel="alternate" hreflang="%s" href="%s"/>' % (x, URL + cami(x, carpeta, idd)) for x in IDIOMES)
            for l in IDIOMES:
                nous.append('  <url><loc>%s</loc><lastmod>%s</lastmod><changefreq>daily</changefreq><priority>0.6</priority>%s</url>' % (
                    URL + cami(l, carpeta, idd), r['generat'][:10], alt))
    s = s.replace('</urlset>', '\n'.join(nous) + '\n</urlset>')
    open(p, 'w', encoding='utf-8').write(s)
