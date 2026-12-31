"""Escriu les pàgines estàtiques dels cims, les estacions i els refugis (cims/ID.html, estacions/ID.html, refugis/ID.html, també a es/ i en/),
a partir de dades/llocs.json (scripts/llocs.py). Capçalera, menú i peu: els de muntanya.html de cada idioma, perquè
les pàgines tinguin exactament el mateix aspecte que la resta del web. El text ja surt traduït (Google l'indexa tal qual).
"""
import datetime as dt, functools, html, json, math, os, re, subprocess, unicodedata
import dates_pagines

import credits as fonts_dades   # el text de cada font de dades (i18n/credits.json)

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = 'https://laneuenxifres.cat/'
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
        'cim': 'Cim', 'estacio': "Estació d'esquí", 'muntanya': 'A la muntanya', 'cims': 'Cims', 'estacions': "Estacions d'esquí", 'refugis': 'Refugis', 'altres_ref': 'Altres refugis', 'rutes': "Rutes d'esquí de muntanya",
        'title_cim': 'Hi ha neu al {0} ({1}\u00a0m)? Mapa del satèl·lit', 'title_est': 'Hi ha neu a {0}? Pistes nevades i mapa',
        'desc_cim': 'Hi ha neu al {0} ({1}\u00a0m)? {P} de terreny nevat a l\'altitud del cim segons el Sentinel-2 el {2}, cota de neu a la {3} i comparació amb l\'habitual.', 'desc_treu': ', cota de neu a la {3}',
        'desc_est': 'Hi ha neu a {0}? {P} de les pistes amb neu segons el Sentinel-2 el {1}, neu per altitud i comparació amb l\'habitual.',
        'sub_cim': '{0}\u00a0m · {1}', 'tec': "Neu de l'última imatge clara del satèl·lit Sentinel-2 · es revisa cada dia",
        'sub_est_alpi': 'Esquí alpí · pistes entre {0} i {1}\u00a0m · {2}', 'sub_est_nordic': 'Esquí nòrdic · circuits entre {0} i {1}\u00a0m · {2}',
        'q_cim': 'Hi ha neu al {0}?', 'q_est': 'Hi ha neu a {0}?',
        'fr': ['Ben nevat', 'Neu a clapes', 'Poca neu', 'Sense neu'], 'fr_quasi': 'Gairebé sense neu',
        'fr_est': ['Pistes ben cobertes de neu', 'Neu a bona part de les pistes', 'Poca neu a les pistes', 'Pistes gairebé sense neu'],
        'expl_cim': 'Part del terreny amb neu a la zona entre {0} i {1}\u00a0m de la {2}{3}, segons la imatge Sentinel-2 del {4}.', 'expl_local': ', i al voltant del cim (500\u00a0m)', 'expl_franja': " A l'altitud del cim no hi ha dades d'aquesta cara: és la franja més alta que en té.",
        'fr_tapat': 'No se sap', 'expl_tapat': " Al voltant del cim (500\u00a0m) no se sap: els núvols en tapaven el {0}\u00a0%.", 'expl_tot_tapat': "Els núvols tapaven el {1}\u00a0% de l'entorn del cim i el terreny de la mateixa altitud i orientació de la zona a la imatge Sentinel-2 del {0}: no es pot dir si hi ha neu.",
        'expl_est_tapat': 'Els núvols tapaven el {1}\u00a0% de les pistes a la imatge Sentinel-2 del {0}: no es pot dir quanta neu hi ha.',
        'expl_est': 'Part de les pistes amb neu (píxels de 20\u00a0m que toquen una pista), segons la imatge Sentinel-2 del {0}.',
        'avis_est': 'El satèl·lit no distingeix la neu natural de l\'artificial ni sap quines pistes són obertes: per esquiar, mira el {0}.',
        'parte': "comunicat de neu de l'estació", 'k_of_alpi': 'Quilòmetres de pistes', 'k_of_nordic': 'Quilòmetres de circuits',
        'k_of_n': '{0} pistes', 'k_of_web': 'web oficial', 'sub_est_sola_alpi': 'Esquí alpí · {0}', 'sub_est_sola_nordic': 'Esquí nòrdic · {0}',
        'com_of': '<b>Les dades de l\'estació.</b> Cotes, quilòmetres i nombre de pistes publicats per les estacions, FGC Turisme, Ara Lleida o Turespaña (temporades 2025-26 i 2026-27).', 'com_of_osm': ' Les franges de «Neu per altitud» només inclouen les pistes dibuixades a OpenStreetMap, que en algunes estacions no hi són totes.',
        'nuvol': ' Un {0}\u00a0% de les pistes quedava tapat per núvols.',
        'k_cim': 'Al cim', 'k_cim_d': 'el que veu el satèl·lit al punt més alt', 'k_ratlla': 'El cim és a la ratlla de l\'àrea que analitzem',
        'estat': {'neu': 'Neu', 'clapes': 'Clapes', 'sense': 'Sense neu', 'nuvol': 'Núvol'},
        'k_cota': 'Cota de neu a la {0}', 'k_cota_d': 'zona {0}', 'k_hab': 'Respecte a l\'habitual', 'k_hab_d': 'a {0}–{1}\u00a0m, {2}: {6}, {3}\u00a0%, habitual {4}\u00a0% ({5})',
        'k_hab_est': 'Neu natural al voltant', 'k_hab_est_d': 'terreny de la zona a l\'altitud i orientació de les pistes: {3}, {0}\u00a0%, habitual {1}\u00a0% ({2})',
        'k_cota_lloc': 'la cara de la ruta habitual, a tota la zona', 'k_hab_curt': 'habitual {0}\u00a0% ({1})', 'clapes': ' Neu contínua: {0}\u00a0%; clapes de neu: {1}\u00a0%, que compten la meitat.',
        'k_pistes': 'On miren les pistes', 'k_pistes_d': '{0}\u00a0% de les pistes', 'k_cota_zona': 'Cota de neu a la zona',
        'hab': {'molt_mes': 'molta més neu que de costum', 'mes': 'més neu que de costum', 'normal': 'una quantitat normal', 'menys': 'menys neu que de costum',
                'molt_menys': 'molta menys neu que de costum', 'poca_base': 'normalment encara no n\'hi ha'},
        'k_hab_franja': '. En aquesta data, el normal va del {0} al {1}\u00a0%',
        'hab_curt': {'molt_mes': 'Molt per sobre', 'mes': 'Per sobre', 'normal': 'Normal', 'menys': 'Per sota', 'molt_menys': 'Molt per sota', 'poca_base': 'Normalment, poca neu'},
        'anys': 'temporades {0} a {1}',
        'g_temp': 'La neu aquesta temporada vs. altres anys', 'g_temp_peu': '% del terreny nevat a la zona entre {0} i {1}\u00a0m{2}, a cada imatge Sentinel-2. Ombra fosca: terç central de les {3}; ombra clara: de la temporada amb menys neu a la que més; línies fines: cada temporada; línia discontínua: la mitjana.',
        'g_temp_peu_est': '% del terreny nevat a la zona, ponderat amb l\'altitud i l\'orientació de cada punt de les pistes, a cada imatge Sentinel-2. Ombra fosca: terç central de les {0}; ombra clara: de la temporada amb menys neu a la que més; línies fines: cada temporada; línia discontínua: la mitjana.',
        'g_aquesta': 'aquesta temporada', 'g_mitjana': 'mitjana', 'g_terc': 'el més habitual', 'g_rang': 'de la que menys a la que més', 'g_any': 'cada temporada',
        'pos': 'En aquesta data, és la {0} temporada amb més neu de les {1} que es poden comparar des del {2}.', 'pos_1': 'En aquesta data, és la temporada amb més neu de les {1} que es poden comparar des del {2}.',
        'pos_m': 'En aquesta data, és la {0} temporada amb menys neu de les {1} que es poden comparar des del {2}.', 'pos_1i': 'En aquesta data hi ha tanta neu com en {0} de les altres {1} temporades que es poden comparar des del {2}, i cap no en té més.', 'pos_0': 'En aquesta data hi ha tan poca neu com en {0} de les altres {1} temporades que es poden comparar des del {2}.',
        'pos_n': 'En aquesta data, és la temporada amb menys neu de les {1} que es poden comparar des del {2}.', 'pos_ext': ' {5}, {4}\u00a0%; les altres, del {3}\u00a0% ({2}) al {1}\u00a0% ({0}).',
        'tip_any': 'temporada {0}', 'tip_rang': ' · altres anys {0}–{1}\u00a0%',
        'g_alt': 'Neu per altitud a les pistes', 'g_alt_peu': 'Part de les pistes amb neu a cada franja de 200\u00a0m (imatge del {0}).', 'g_alt_poques': 'poques dades',
        'g_mapa': 'Vist pel satèl·lit', 'g_mapa_peu_cim': 'En blau, la neu detectada el {0}. El cercle marca els 500\u00a0m al voltant del cim.', 'g_mapa_tapat': 'Els núvols tapaven el {0}\u00a0% del cercle de 500\u00a0m: que no hi surti blau no vol dir que no hi hagi neu. ',
        'g_mapa_peu_est': 'En blau, la neu detectada el {0}. Les línies vermelles són les pistes (OpenStreetMap).',
        'sortir': 'Perill d\'allaus per al teu dia de sortida i on mirar la previsió oficial', 'b_fitxa': 'Fitxa completa', 'b_fitxa_d': 'gruix de neu a una estació propera de 1.900\u00a0m o més, perill d\'allaus, webcam i previsió del Meteocat',
        'b_3d': 'Mira-ho en 3D', 'b_3d_d': 'gira la muntanya i mira on queda la neu a cada vessant',
        'com': 'Com ho calculem', 'beta_t': 'Estimació encara no validada. Mira l\'estat de validació de cada dada.',
        'com_cim': ['<b>La xifra.</b> La mateixa que la fitxa del lloc a «A la muntanya»: la mitjana entre el % de terreny nevat a la zona a l\'altitud del cim i a l\'orientació de la ruta habitual (perfil de la zona, Sentinel-2) i la neu que es veu en un radi de 500\u00a0m del cim. El que tapen els núvols no compta; si en tapen més de la meitat, només val el perfil de la zona. Si el cim és a la ratlla de l\'àrea que analitzem, només el perfil de la zona.',
                    '<b>Al cim.</b> Els 3 × 3 píxels de 20\u00a0m que envolten el cim: neu si gairebé la meitat són neu, clapes si n\'hi ha prou entre neu i clapes, núvol si estan tapats.',
                    '<b>L\'habitual.</b> El % nevat de la mateixa zona, franja de 100\u00a0m i orientació a totes les imatges Sentinel-2 des del 2017, interpolat al mateix dia de la temporada. «Normal» vol dir dins el terç central de les altres temporades (la mateixa regla que la portada).'],
        'com_est': ['<b>La zona de pistes.</b> Les pistes d\'esquí {0} de l\'estació a OpenStreetMap (© col·laboradors d\'OpenStreetMap, ODbL). Cada píxel de 20\u00a0m de la capa de neu que toca una pista compta una vegada.',
                    '<b>La xifra.</b> Neu = 1, clapes = ½, sense neu = 0; els píxels tapats per núvols no compten. Les altituds i orientacions surten del relleu Copernicus GLO-30 (30\u00a0m).',
                    '<b>L\'habitual.</b> No tenim mapes antics de cada pista, així que comparem la neu natural del voltant: el % nevat de la zona a les mateixes franges d\'altitud i orientacions que les pistes, a totes les imatges Sentinel-2 des del 2017, interpolat al mateix dia de la temporada. Per això pot ser més baix que la xifra de les pistes, on hi pot haver neu artificial i trepitjada.'],
        'alpi': 'alpí', 'nordic': 'nòrdic',
        'altres_cims': 'Altres cims', 'altres_est': "Estacions d'esquí", 'mes_est': "Altres estacions d'esquí", 'els_cims': 'Cims', 'mapa_tot': 'Mapa de tots els llocs →',
        'llegir': 'Com llegir-ho',
        'peu_dates': 'Les xifres d\'aquestes llistes són de la imatge {0}; les dels llocs de l\'est, de la {1}, si els núvols no els tapaven.', 'tapada': ' A la imatge del {0}, més nova, els núvols ho tapaven gairebé tot.', 'peu': 'Cada dia mirem si hi ha una imatge Sentinel-2 nova i prou clara. Aquesta pàgina no substitueix el {0} ni el {1} de l\'ICGC, ni el teu criteri a la muntanya.', 'peu_bpa': 'butlletí de perill d\'allaus', 'peu_geo': 'Geoíndex d\'allaus',
        'pct_neu': 'neu',
        'tip': '{0}: {1}\u00a0% nevat · habitual {2}–{3}\u00a0%', 'tip_sol': '{0}: {1}\u00a0% nevat',
        'zoom_tot': '⤢ Tota la temporada', 'zoom_apropa': '⤡ Apropa a les dades',
        'postal_h': 'Des de l\'espai, en color real', 'postal_gal': 'Totes les postals del dia', 'postal_peu': 'Imatge real del satèl·lit Sentinel-2 del {0}, a 10\u00a0m per píxel ({s2}): la mateixa de la postal del dia. Es veu quan el satèl·lit troba aquesta muntanya ben clara.',
    },
    'es': {
        'or': {'N': 'norte', 'E': 'este', 'S': 'sur', 'O': 'oeste'}, 'or_cara': 'cara {0}',
        'cim': 'Cumbre', 'estacio': 'Estación de esquí', 'muntanya': 'En la montaña', 'cims': 'Cumbres', 'estacions': 'Estaciones de esquí', 'refugis': 'Refugios', 'altres_ref': 'Otros refugios', 'rutes': 'Rutas de esquí de montaña',
        'title_cim': '¿Hay nieve en el {0} ({1}\u00a0m)? Mapa del satélite', 'title_est': '¿Hay nieve en {0}? Pistas nevadas y mapa',
        'desc_cim': '¿Hay nieve en el {0} ({1}\u00a0m)? {P} de terreno nevado a la altitud de la cima según el Sentinel-2 el {2}, cota de nieve en la {3} y comparación con lo habitual.', 'desc_treu': ', cota de nieve en la {3}',
        'desc_est': '¿Hay nieve en {0}? {P} de las pistas con nieve según el Sentinel-2 el {1}, nieve por altitud y comparación con lo habitual.',
        'sub_cim': '{0}\u00a0m · {1}', 'tec': 'Nieve de la última imagen despejada del satélite Sentinel-2 · se revisa cada día',
        'sub_est_alpi': 'Esquí alpino · pistas entre {0} y {1}\u00a0m · {2}', 'sub_est_nordic': 'Esquí nórdico · circuitos entre {0} y {1}\u00a0m · {2}',
        'q_cim': '¿Hay nieve en el {0}?', 'q_est': '¿Hay nieve en {0}?',
        'fr': ['Bien nevado', 'Nieve a manchas', 'Poca nieve', 'Sin nieve'], 'fr_quasi': 'Casi sin nieve',
        'fr_est': ['Pistas bien cubiertas de nieve', 'Nieve en buena parte de las pistas', 'Poca nieve en las pistas', 'Pistas casi sin nieve'],
        'expl_cim': 'Parte del terreno con nieve en la zona entre {0} y {1}\u00a0m de la {2}{3}, según la imagen Sentinel-2 del {4}.', 'expl_local': ', y alrededor de la cumbre (500\u00a0m)', 'expl_franja': ' A la altitud de la cumbre no hay datos de esta cara: es la franja más alta que los tiene.',
        'fr_tapat': 'No se sabe', 'expl_tapat': ' Alrededor de la cumbre (500\u00a0m) no se sabe: las nubes tapaban el {0}\u00a0%.', 'expl_tot_tapat': 'Las nubes tapaban el {1}\u00a0% del entorno de la cumbre y el terreno de la misma altitud y orientación de la zona en la imagen Sentinel-2 del {0}: no se puede decir si hay nieve.',
        'expl_est_tapat': 'Las nubes tapaban el {1}\u00a0% de las pistas en la imagen Sentinel-2 del {0}: no se puede decir cuánta nieve hay.',
        'expl_est': 'Parte de las pistas con nieve (píxeles de 20\u00a0m que tocan una pista), según la imagen Sentinel-2 del {0}.',
        'avis_est': 'El satélite no distingue la nieve natural de la artificial ni sabe qué pistas están abiertas: para esquiar, mira el {0}.',
        'parte': 'parte de la estación', 'k_of_alpi': 'Kilómetros de pistas', 'k_of_nordic': 'Kilómetros de circuitos',
        'k_of_n': '{0} pistas', 'k_of_web': 'web oficial', 'sub_est_sola_alpi': 'Esquí alpino · {0}', 'sub_est_sola_nordic': 'Esquí nórdico · {0}',
        'com_of': '<b>Los datos de la estación.</b> Cotas, kilómetros y número de pistas publicados por las estaciones, FGC Turisme, Ara Lleida o Turespaña (temporadas 2025-26 y 2026-27).', 'com_of_osm': ' Las franjas de «Nieve por altitud» solo incluyen las pistas dibujadas en OpenStreetMap, que en algunas estaciones no están todas.',
        'nuvol': ' Un {0}\u00a0% de las pistas quedaba tapado por nubes.',
        'k_cim': 'En la cumbre', 'k_cim_d': 'lo que ve el satélite en el punto más alto', 'k_ratlla': 'La cumbre está en el límite del área que analizamos',
        'estat': {'neu': 'Nieve', 'clapes': 'Manchas', 'sense': 'Sin nieve', 'nuvol': 'Nube'},
        'k_cota': 'Cota de nieve en la {0}', 'k_cota_d': 'zona {0}', 'k_hab': 'Respecto a lo habitual', 'k_hab_d': 'a {0}–{1}\u00a0m, {2}: {6}, {3}\u00a0%, habitual {4}\u00a0% ({5})',
        'k_hab_est': 'Nieve natural alrededor', 'k_hab_est_d': 'terreno de la zona a la altitud y orientación de las pistas: {3}, {0}\u00a0%, habitual {1}\u00a0% ({2})',
        'k_cota_lloc': 'la cara de la ruta habitual, en toda la zona', 'k_hab_curt': 'habitual {0}\u00a0% ({1})', 'clapes': ' Nieve continua: {0}\u00a0%; manchas de nieve: {1}\u00a0%, que cuentan la mitad.',
        'k_pistes': 'Hacia dónde miran las pistas', 'k_pistes_d': '{0}\u00a0% de las pistas', 'k_cota_zona': 'Cota de nieve en la zona',
        'hab': {'molt_mes': 'mucha más nieve de lo habitual', 'mes': 'más nieve de lo habitual', 'normal': 'una cantidad normal', 'menys': 'menos nieve de lo habitual',
                'molt_menys': 'mucha menos nieve de lo habitual', 'poca_base': 'normalmente aún no hay'},
        'k_hab_franja': '. En esta fecha, lo normal va del {0} al {1}\u00a0%',
        'hab_curt': {'molt_mes': 'Muy por encima', 'mes': 'Por encima', 'normal': 'Normal', 'menys': 'Por debajo', 'molt_menys': 'Muy por debajo', 'poca_base': 'Normalmente, poca nieve'},
        'anys': 'temporadas {0} a {1}',
        'g_temp': 'La nieve esta temporada vs. otros años', 'g_temp_peu': '% del terreno nevado en la zona entre {0} y {1}\u00a0m{2}, en cada imagen Sentinel-2. Sombra oscura: tercio central de las {3}; sombra clara: de la temporada con menos nieve a la que más; líneas finas: cada temporada; línea discontinua: la media.',
        'g_temp_peu_est': '% del terreno nevado en la zona, ponderado con la altitud y la orientación de cada punto de las pistas, en cada imagen Sentinel-2. Sombra oscura: tercio central de las {0}; sombra clara: de la temporada con menos nieve a la que más; líneas finas: cada temporada; línea discontinua: la media.',
        'g_aquesta': 'esta temporada', 'g_mitjana': 'media', 'g_terc': 'lo más habitual', 'g_rang': 'de la que menos a la que más', 'g_any': 'cada temporada',
        'pos': 'En esta fecha, es la {0} temporada con más nieve de las {1} que se pueden comparar desde {2}.', 'pos_1': 'En esta fecha, es la temporada con más nieve de las {1} que se pueden comparar desde {2}.',
        'pos_m': 'En esta fecha, es la {0} temporada con menos nieve de las {1} que se pueden comparar desde {2}.', 'pos_1i': 'En esta fecha hay tanta nieve como en {0} de las otras {1} temporadas que se pueden comparar desde {2}, y ninguna tiene más.', 'pos_0': 'En esta fecha hay tan poca nieve como en {0} de las otras {1} temporadas que se pueden comparar desde {2}.',
        'pos_n': 'En esta fecha, es la temporada con menos nieve de las {1} que se pueden comparar desde {2}.', 'pos_ext': ' {5}, {4}\u00a0%; las demás, del {3}\u00a0% ({2}) al {1}\u00a0% ({0}).',
        'tip_any': 'temporada {0}', 'tip_rang': ' · otros años {0}–{1}\u00a0%',
        'g_alt': 'Nieve por altitud en las pistas', 'g_alt_peu': 'Parte de las pistas con nieve en cada franja de 200\u00a0m (imagen del {0}).', 'g_alt_poques': 'pocos datos',
        'g_mapa': 'Visto por el satélite', 'g_mapa_peu_cim': 'En azul, la nieve detectada el {0}. El círculo marca los 500\u00a0m alrededor de la cumbre.', 'g_mapa_tapat': 'Las nubes tapaban el {0}\u00a0% del círculo de 500\u00a0m: que ahí no salga azul no quiere decir que no haya nieve. ',
        'g_mapa_peu_est': 'En azul, la nieve detectada el {0}. Las líneas rojas son las pistas (OpenStreetMap).',
        'sortir': 'Peligro de aludes para tu día de salida y dónde mirar la previsión oficial', 'b_fitxa': 'Ficha completa', 'b_fitxa_d': 'espesor de nieve en una estación cercana de 1.900\u00a0m o más, peligro de aludes, webcam y previsión del Meteocat',
        'b_3d': 'Míralo en 3D', 'b_3d_d': 'gira la montaña y mira dónde queda la nieve en cada vertiente',
        'com': 'Cómo lo calculamos', 'beta_t': 'Estimación aún no validada. Mira el estado de validación de cada dato.',
        'com_cim': ['<b>La cifra.</b> La misma que la ficha del lugar en «En la montaña»: la media entre el % de terreno nevado en la zona a la altitud de la cumbre y en la orientación de la ruta habitual (perfil de la zona, Sentinel-2) y la nieve que se ve en un radio de 500\u00a0m de la cumbre. Lo que tapan las nubes no cuenta; si tapan más de la mitad, solo vale el perfil de la zona. Si la cumbre está en el límite del área que analizamos, solo el perfil de la zona.',
                    '<b>En la cumbre.</b> Los 3 × 3 píxeles de 20\u00a0m que rodean la cumbre: nieve si casi la mitad son nieve, manchas si hay suficientes entre nieve y manchas, nube si están tapados.',
                    '<b>Lo habitual.</b> El % nevado de la misma zona, franja de 100\u00a0m y orientación en todas las imágenes Sentinel-2 desde 2017, interpolado al mismo día de la temporada. «Normal» quiere decir dentro del tercio central de las otras temporadas (la misma regla que la portada).'],
        'com_est': ['<b>La zona de pistas.</b> Las pistas de esquí {0} de la estación en OpenStreetMap (© colaboradores de OpenStreetMap, ODbL). Cada píxel de 20\u00a0m de la capa de nieve que toca una pista cuenta una vez.',
                    '<b>La cifra.</b> Nieve = 1, manchas = ½, sin nieve = 0; los píxeles tapados por nubes no cuentan. Las altitudes y orientaciones salen del relieve Copernicus GLO-30 (30\u00a0m).',
                    '<b>Lo habitual.</b> No tenemos mapas antiguos de cada pista, así que comparamos la nieve natural de alrededor: el % nevado de la zona en las mismas franjas de altitud y orientaciones que las pistas, en todas las imágenes Sentinel-2 desde 2017, interpolado al mismo día de la temporada. Por eso puede ser más bajo que la cifra de las pistas, donde puede haber nieve artificial y pisada.'],
        'alpi': 'alpino', 'nordic': 'nórdico',
        'altres_cims': 'Otras cumbres', 'altres_est': 'Estaciones de esquí', 'mes_est': 'Otras estaciones de esquí', 'els_cims': 'Cumbres', 'mapa_tot': 'Mapa de todos los lugares →',
        'llegir': 'Cómo leerlo',
        'peu_dates': 'Las cifras de estas listas son de la imagen {0}; las de los lugares del este, de la {1}, si las nubes no los tapaban.', 'tapada': ' En la imagen del {0}, más reciente, las nubes lo tapaban casi todo.', 'peu': 'Cada día miramos si hay una imagen Sentinel-2 nueva y lo bastante despejada. Esta página no sustituye al {0} ni al {1} del ICGC, ni a tu criterio en la montaña.', 'peu_bpa': 'boletín de peligro de aludes', 'peu_geo': 'Geoíndex de aludes',
        'pct_neu': 'nieve',
        'tip': '{0}: {1}\u00a0% nevado · habitual {2}–{3}\u00a0%', 'tip_sol': '{0}: {1}\u00a0% nevado',
        'zoom_tot': '⤢ Toda la temporada', 'zoom_apropa': '⤡ Acercar a los datos',
        'postal_h': 'Desde el espacio, en color real', 'postal_gal': 'Todas las postales del día', 'postal_peu': 'Imagen real del satélite Sentinel-2 del {0}, a 10\u00a0m por píxel ({s2}): la misma de la postal del día. Se ve cuando el satélite encuentra esta montaña bien despejada.',
    },
    'en': {
        'or': {'N': 'north', 'E': 'east', 'S': 'south', 'O': 'west'}, 'or_cara': '{0} face',
        'cim': 'Peak', 'estacio': 'Ski resort', 'muntanya': 'In the mountains', 'cims': 'Peaks', 'estacions': 'Ski resorts', 'refugis': 'Mountain huts', 'altres_ref': 'Other mountain huts', 'rutes': 'Ski touring routes',
        'title_cim': 'Is there snow on {0} ({1}\u00a0m)? Satellite map', 'title_est': 'Is there snow at {0}? Snowy pistes and map',
        'desc_cim': 'Is there snow on {0} ({1}\u00a0m)? {P} of the ground snow-covered at summit altitude on Sentinel-2 on {2}, snow line on the {3} and comparison with normal.', 'desc_treu': ', snow line on the {3}',
        'desc_est': 'Is there snow at {0}? {P} of the pistes with snow on Sentinel-2 on {1}, snow by altitude and comparison with normal.',
        'sub_cim': '{0}\u00a0m · {1}', 'tec': 'Snow from the latest clear Sentinel-2 satellite image · checked every day',
        'sub_est_alpi': 'Alpine skiing · pistes between {0} and {1}\u00a0m · {2}', 'sub_est_nordic': 'Cross-country skiing · trails between {0} and {1}\u00a0m · {2}',
        'q_cim': 'Is there snow on {0}?', 'q_est': 'Is there snow at {0}?',
        'fr': ['Mostly snow-covered', 'Patchy snow', 'Little snow', 'No snow'], 'fr_quasi': 'Almost no snow',
        'fr_est': ['Pistes well covered with snow', 'Snow on a good part of the pistes', 'Little snow on the pistes', 'Hardly any snow on the pistes'],
        'expl_cim': 'Share of the ground under snow in the zone between {0} and {1}\u00a0m on the {2}{3}, from the Sentinel-2 image of {4}.', 'expl_local': ', and around the summit (500\u00a0m)', 'expl_franja': ' There are no data for this face at summit altitude: this is the highest band that has any.',
        'fr_tapat': 'Unknown', 'expl_tapat': ' Around the summit (500\u00a0m) it is unknown: clouds hid {0}\u00a0% of it.', 'expl_tot_tapat': 'Clouds hid {1}\u00a0% of the summit\'s surroundings and the ground at the same altitude and aspect in the zone in the Sentinel-2 image of {0}, so we cannot tell whether there is snow.',
        'expl_est_tapat': 'Clouds hid {1}\u00a0% of the pistes in the Sentinel-2 image of {0}, so we cannot tell how much snow there is.',
        'expl_est': 'Share of the pistes with snow (20\u00a0m pixels touching a piste), from the Sentinel-2 image of {0}.',
        'avis_est': 'The satellite cannot tell natural from artificial snow, nor which pistes are open: before skiing, check the {0}.',
        'parte': "resort's snow report", 'k_of_alpi': 'Kilometres of pistes', 'k_of_nordic': 'Kilometres of trails',
        'k_of_n': '{0} runs', 'k_of_web': 'official website', 'sub_est_sola_alpi': 'Alpine skiing · {0}', 'sub_est_sola_nordic': 'Cross-country skiing · {0}',
        'com_of': '<b>Resort figures.</b> Altitudes, kilometres and number of runs as published by the resorts, FGC Turisme, Ara Lleida or Turespaña (2025-26 and 2026-27 seasons).', 'com_of_osm': ' The “Snow by altitude” bands only include the pistes mapped in OpenStreetMap, which in some resorts are not all there.',
        'nuvol': ' {0}\u00a0% of the pistes were hidden by clouds.',
        'k_cim': 'On the summit', 'k_cim_d': 'what the satellite sees at the highest point', 'k_ratlla': 'The summit lies on the edge of the area we analyse',
        'estat': {'neu': 'Snow', 'clapes': 'Patches', 'sense': 'No snow', 'nuvol': 'Cloud'},
        'k_cota': 'Snow line on the {0}', 'k_cota_d': '{0} zone', 'k_hab': 'Compared with normal', 'k_hab_d': 'at {0}–{1}\u00a0m, {2}: {6}, {3}\u00a0%, normal {4}\u00a0% ({5})',
        'k_hab_est': 'Natural snow around', 'k_hab_est_d': 'ground in the zone at the altitude and aspect of the pistes: {3}, {0}\u00a0%, normal {1}\u00a0% ({2})',
        'k_cota_lloc': 'the side of the usual route, across the zone', 'k_hab_curt': 'normal {0}\u00a0% ({1})', 'clapes': ' Continuous snow: {0}\u00a0%; patchy snow: {1}\u00a0%, counted as half.',
        'k_pistes': 'Where the pistes face', 'k_pistes_d': '{0}\u00a0% of the pistes', 'k_cota_zona': 'Snow line in the zone',
        'hab': {'molt_mes': 'much more snow than usual', 'mes': 'more snow than usual', 'normal': 'about the usual amount', 'menys': 'less snow than usual',
                'molt_menys': 'much less snow than usual', 'poca_base': 'usually still no snow'},
        'k_hab_franja': '. On this date, normal ranges from {0} to {1}\u00a0%',
        'hab_curt': {'molt_mes': 'Well above', 'mes': 'Above', 'normal': 'Normal', 'menys': 'Below', 'molt_menys': 'Well below', 'poca_base': 'Usually little snow'},
        'anys': 'seasons {0} to {1}',
        'g_temp': 'Snow this season vs. other years', 'g_temp_peu': '% of snow-covered ground in the zone between {0} and {1}\u00a0m{2}, at each Sentinel-2 image. Dark shading: middle third of the {3}; light shading: from the least to the snowiest season; thin lines: each season; dashed line: the mean.',
        'g_temp_peu_est': '% of snow-covered ground in the zone, weighted by the altitude and aspect of each point of the pistes, at each Sentinel-2 image. Dark shading: middle third of the {0}; light shading: from the least to the snowiest season; thin lines: each season; dashed line: the mean.',
        'g_aquesta': 'this season', 'g_mitjana': 'mean', 'g_terc': 'most usual', 'g_rang': 'from least to most snow', 'g_any': 'each season',
        'pos': 'On this date, it is the {0} snowiest of the {1} seasons since {2} that can be compared.', 'pos_1': 'On this date, it is the snowiest of the {1} seasons since {2} that can be compared.',
        'pos_m': 'On this date, it is the {0} least snowy of the {1} seasons since {2} that can be compared.', 'pos_1i': 'On this date there is as much snow as in {0} of the other {1} seasons since {2} that can be compared, and none has more.', 'pos_0': 'On this date there is as little snow as in {0} of the other {1} seasons since {2} that can be compared.',
        'pos_n': 'On this date, it is the least snowy of the {1} seasons since {2} that can be compared.', 'pos_ext': ' {5}, {4}\u00a0%; the others range from {3}\u00a0% ({2}) to {1}\u00a0% ({0}).',
        'tip_any': '{0} season', 'tip_rang': ' · other years {0}–{1}\u00a0%',
        'g_alt': 'Snow by altitude on the pistes', 'g_alt_peu': 'Share of the pistes with snow in each 200\u00a0m band (image of {0}).', 'g_alt_poques': 'little data',
        'g_mapa': 'Seen from space', 'g_mapa_peu_cim': 'In blue, snow detected on {0}. The circle marks 500\u00a0m around the summit.', 'g_mapa_tapat': 'Clouds hid {0}\u00a0% of the 500\u00a0m circle: no blue there does not mean no snow. ',
        'g_mapa_peu_est': 'In blue, snow detected on {0}. Red lines are the pistes (OpenStreetMap).',
        'sortir': 'Avalanche danger for your day out and where to check the official forecast', 'b_fitxa': 'Full card', 'b_fitxa_d': 'snow depth at a nearby station at 1,900\u00a0m or above, avalanche danger, webcam and Meteocat forecast',
        'b_3d': 'See it in 3D', 'b_3d_d': 'turn the mountain and see where the snow lies on each slope',
        'com': 'How we calculate it', 'beta_t': 'Estimate not yet validated. See the validation status of each figure.',
        'com_cim': ['<b>The figure.</b> The same as the place card in “In the mountains”: the mean of the % of snow-covered ground in the zone at the summit\'s altitude and the aspect of the usual route (zone profile, Sentinel-2) and the snow seen within 500\u00a0m of the summit. Ground hidden by clouds does not count; if they hide more than half, only the zone profile is used. If the summit lies on the edge of the area we analyse, only the zone profile.',
                    '<b>On the summit.</b> The 3 × 3 pixels of 20\u00a0m around the summit: snow if almost half are snow, patches if there are enough snow and patch pixels, cloud if they are hidden.',
                    '<b>Normal.</b> The % of snow-covered ground in the same zone, 100\u00a0m band and aspect in every Sentinel-2 image since 2017, interpolated to the same day of the season. “Normal” means within the middle third of the other seasons (the same rule as the home page).'],
        'com_est': ['<b>The ski area.</b> The resort\'s {0} pistes in OpenStreetMap (© OpenStreetMap contributors, ODbL). Each 20\u00a0m pixel of the snow layer touching a piste counts once.',
                    '<b>The figure.</b> Snow = 1, patches = ½, no snow = 0; pixels hidden by clouds do not count. Altitudes and aspects come from the Copernicus GLO-30 elevation model (30\u00a0m).',
                    '<b>Normal.</b> We have no past maps of each piste, so we compare the natural snow around: the % of snow-covered ground in the zone at the same altitude bands and aspects as the pistes, in every Sentinel-2 image since 2017, interpolated to the same day of the season. That is why it can be lower than the pistes figure, where there may be artificial and groomed snow.'],
        'alpi': 'alpine', 'nordic': 'cross-country',
        'altres_cims': 'Other peaks', 'altres_est': 'Ski resorts', 'mes_est': 'Other ski resorts', 'els_cims': 'Peaks', 'mapa_tot': 'Map of all places →',
        'llegir': 'How to read it',
        'peu_dates': 'The figures in these lists are from the {0} image; those for places in the east, from the {1} one, unless clouds hid them.', 'tapada': ' In the newer image, from {0}, clouds hid nearly all of it.', 'peu': 'Every day we check for a new, clear enough Sentinel-2 image. This page does not replace the ICGC {0} or {1}, or your own judgement in the mountains.', 'peu_bpa': 'avalanche danger bulletin', 'peu_geo': 'avalanche Geoíndex',
        'pct_neu': 'snow',
        'tip': '{0}: {1}\u00a0% snow-covered · normal {2}–{3}\u00a0%', 'tip_sol': '{0}: {1}\u00a0% snow-covered',
        'zoom_tot': '⤢ Whole season', 'zoom_apropa': '⤡ Zoom to data',
        'postal_h': 'From space, in true colour', 'postal_gal': 'All the pictures of the day', 'postal_peu': 'Real Sentinel-2 satellite image of {0}, 10\u00a0m per pixel ({s2}): the same as the picture of the day. It shows when the satellite finds this mountain clear.',
    }
}
for _l, _t in T.items():
    _t['postal_peu'] = _t['postal_peu'].replace('{s2}', fonts_dades.FONTS['s2'][_l].replace('{any}', fonts_dades.ANY))

ZONES = {  # noms de les zones (BPA) traduïts com a i18n/*.json
    'es': {"Aran - Franja Nord de la Pallaresa": "Arán - Franja Norte de la Pallaresa", "Ribagorçana - Vall Fosca": "Ribagorzana - Vall Fosca",
           "Vessant Nord del Cadí - Moixeró": "Vertiente Norte del Cadí - Moixeró"},
    'en': {"Aran - Franja Nord de la Pallaresa": "Aran - Northern Pallaresa strip", "Vessant Nord del Cadí - Moixeró": "Cadí - Moixeró north slope"}}


ICONA_ESQUI = '<circle cx="15.5" cy="4.5" r="1.7"/><path d="M3 16.5l17.5 5M7.5 11.5l3.5-3 3.5 1.5-2 4 3.5 3M11 8.5l-.5-2.5"/><path d="M14.5 10l3 1.5"/>'

def e(t):
    return html.escape(str(t), quote=True)


def f(t, *a):
    for i, x in enumerate(a):
        t = t.replace('{%d}' % i, str(x))
    return t


MES_DE = r"(?=(?:de (?:gener|febrer|març|maig|juny|juliol|setembre|novembre|desembre)|d(?:'|&#x27;)(?:abril|agost|octubre))\b|[ \u00a0]?%)"


def elisio(t):
    """«la imatge de l'1 de gener» i «l'11 %», no «del 1 de gener» ni «el 11 %», a la pàgina catalana ja feta."""
    return re.sub(r"\b([Dd]e|[Aa]|[Ee])l (11?)([ \u00a0]?)" + MES_DE,
                  lambda m: {'e': "l'", 'E': "L'"}.get(m[1], m[1] + " l'") + m[2] + m[3], t)


def fa(t, *a):
    """Com f(), amb l'article dels cims de nom femení (la Pica d'Estats, la Tosa d'Alp)."""
    s = f(t, *a)
    for nom in ('Pica ', 'Tosa '):
        s = s.replace(' al ' + nom, ' a la ' + nom).replace(' el ' + nom, ' la ' + nom)
    return s.replace(') (', ', ')      # «Vulturó (Cadí) (2.648 m)»: un sol parèntesi


def de_nom(t, nom, l):
    """f() amb el nom d'una estació; en català, amb l'article de la Vall de Núria i l'apòstrof (d'Espot, d'Aransa)."""
    if l == 'ca':
        if nom.startswith('Vall '):
            nom = 'la ' + nom
        elif nom[0] in 'AEIOUÀÈÉÍÒÓÚH':
            t = t.replace(' de {0}', " d'{0}")
    return f(t, nom)


def en_circuits(x):
    """Textos en anglès d'una estació de nòrdic: «trails» en lloc de «pistes»."""
    if isinstance(x, list):
        return [en_circuits(y) for y in x]
    return re.sub(r'\b([Pp])iste(s?)\b', lambda m: ('T' if m[1] == 'P' else 't') + 'rail' + m[2], x) if isinstance(x, str) else x


def cota50(v):
    """Cota de neu arrodonida a 50 m: l'ajust té un error típic de ~165 m (validació), no té sentit donar-la al metre."""
    return int(math.floor(v / 50.0 + 0.5)) * 50      # com el Math.round del navegador: 2.125 fa 2.150 a tot arreu


def nf(x, l):
    s = '{:,}'.format(int(round(x)))
    return s.replace(',', '.') if l in ('ca', 'es') else s


def data_llarga(iso, l):
    d = dt.date.fromisoformat(iso)
    return ('%s %s %d' % (d.day, MESOS[l][d.month - 1], d.year)) if l == 'en' else ('%d %s de %d' % (d.day, MESOS[l][d.month - 1], d.year))


def data_el(iso, l, majuscula=False):
    """«el 7 de desembre» / «l'1 d'abril» / «on 7 December»: la data de la imatge allà on abans es deia «avui»."""
    d = dt.date.fromisoformat(iso)
    t = ('on ' if l == 'en' else "l'" if l == 'ca' and d.day in (1, 11) else 'el ') + data_curta(iso, l)
    return t[0].upper() + t[1:] if majuscula else t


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



# Mostres de color de la capa de neu sota el mapa (els mateixos colors que la capa: comu.js capaNeu)
LLEGENDA_NEU = {'ca': ('Neu', 'Clapes de neu', 'Una part no es veu: núvols o fora de la imatge'), 'es': ('Nieve', 'Manchas de nieve', 'Una parte no se ve: nubes o fuera de la imagen'),
                'en': ('Snow', 'Patchy snow', 'Part of it is not visible: clouds or outside the image')}


def llegenda_neu(l, mes=''):
    n, c, v = LLEGENDA_NEU[l]
    return ('<p class="llegenda-neu"><span><i class="ln-neu"></i>%s</span><span><i class="ln-clapes"></i>%s</span>'
            '%s<span class="ln-falta" hidden>%s</span></p>') % (e(n), e(c), mes, e(v))


@functools.lru_cache(maxsize=None)
def zones_web():
    from llocs import Zones
    return Zones()


def marca_fora(l, la0, lo0, la1, lo1):
    """Mostra grisa a la llegenda del mapa si el requadre surt de les zones: als cims de la ratlla, mig mapa gris no deia què era."""
    la, lo = (la0, (la0 + la1) / 2, la1), (lo0, (lo0 + lo1) / 2, lo1)
    if all(zones_web().de(a, b)['dins'] for a in la for b in lo):
        return ''
    return '<span><i style="background:#a9adb3"></i>%s</span>' % e(TV[l]['fora'])


def color(p):
    if p is None:
        return '#8a94a6'
    return 'var(--neu-%s)' % ('p70' if p >= 70 else 'p40' if p >= 40 else 'p15' if p >= 15 else 'p0')   # els blaus, a estil.css


# Prefixos que no diuen quin lloc és: a les llistes de refugis no hi surten, i les rutes s'ordenen sense comptar-los.
# app.js (ordre en lliscar d'un lloc a l'altre) té la mateixa regla; .github/scripts/prova_llistes.py comprova que coincideixen
PREFIX_REFUGI = re.compile(r"^(?:Refugi (?:forestal )?|Masia )(?:de les |de la |de l'|dels |del |dera |de |d')?")
PREFIX_RUTA = re.compile(r"^(?:La |(?:Pic|Tuc) (?:de la |de |deth ))")


def nom_curt(nom):
    """«Refugi de la Restanca» -> «Restanca»: sota el títol «Refugis», la paraula repetida 40 cops amagava el nom."""
    return PREFIX_REFUGI.sub('', nom)


def clau_nom(tipus, nom):
    """Clau d'ordre alfabètic pel nom propi, sense accents: el Refugi d'Amitges va a la A i el Tuc de Molières, a la M."""
    nom = nom_curt(nom) if tipus == 'refugis' else PREFIX_RUTA.sub('', nom) if tipus == 'rutes' else nom
    return ''.join(x for x in unicodedata.normalize('NFD', nom.lower()) if not unicodedata.combining(x))


def km_entre(a, b):
    """Distància en km entre dos punts (lat, lon); a escala del Pirineu n'hi ha prou amb el pla."""
    return math.hypot((a[0] - b[0]) * 111.2, (a[1] - b[1]) * 111.2 * math.cos(math.radians((a[0] + b[0]) / 2)))


def omple(p):
    """Barra fina a sota de cada element de les llistes (.ll-altres): la mateixa xifra, vista d'un cop d'ull."""
    return '' if p is None else ' style="--p:%d%%;--c:%s"' % (p, color(p))


def classe(p):
    return 0 if p >= 70 else 1 if p >= 40 else 2 if p >= 15 else 3


# =============================== PLANTILLA (de muntanya.html) ===============================
def plantilla(l):
    p = os.path.join(ARREL, 'muntanya.html' if l == 'ca' else l + '/muntanya.html')
    s = open(p, encoding='utf-8').read()
    tema = re.search(r'<script>document\.documentElement\.classList.*?</script>', s).group(0)
    cap = s[s.index('<meta name="theme-color"'):s.index('<link rel="stylesheet" href="vendor/leaflet')]
    # Sense la petició avançada de la capa de neu: aquí el mapa es fa quan t'hi acostes (llocs.js) i a l'arrencada no cal
    cap = re.sub(r'<script>(?:(?!</script>).)*?\.capes\.neu(?:(?!</script>).)*</script>\s*', '', cap, count=1, flags=re.S)
    estil = re.search(r'<link rel="stylesheet" href="estil\.min\.css\?v=\w+">', s).group(0)
    i18n = ''.join(re.findall(r'<script src="i18n/[^"]+"></script>\s*', s))
    bloc_idi = re.search(r'<style>\.idiomes.*?</style>', s).group(0)
    header = s[s.index('<header>'):s.index('</header>') + len('</header>')]
    footer = s[s.index('<footer'):s.index('</footer>') + len('</footer>')]
    comu = re.search(r'<script src="comu\.js\?v=\d+"></script>(?:<i id="comu-llest" hidden></i>)?', s).group(0)
    punt = re.search(r'<script src="punt\.js\?v=\d+"(?: defer)?></script>', s).group(0).replace('"></script>', '" defer></script>')
    raco = re.search(r'<script src="raco\.js\?v=\d+"(?: defer)?></script>', s).group(0).replace('"></script>', '" defer></script>')
    # La mateixa versió de targeta.js que muntanya.html: si es canvia el fitxer, n'hi ha prou de pujar-la allà
    targeta = re.search(r'<script src="targeta\.js\?v=\d+" defer></script>', s).group(0)
    return {'raco': raco, 'targeta': targeta, 'tema': tema, 'cap': cap, 'estil': estil, 'i18n': i18n, 'bloc_idi': bloc_idi, 'header': header, 'footer': footer, 'comu': comu, 'punt': punt}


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


def pagina(P, l, carpeta, idd, titol, desc, h1, sub, tec, cos, jsonld, dades_js, scripts=None):
    # scripts: les pàgines que no són d'un lloc de muntanya.js (gruix/) porten els seus, sense mapa ni llocs.js
    # A la descripció (el text que Google mostra sota el títol) va la xifra d'avui, la mateixa que el titular de la pàgina
    pct = dades_js.get('pct')
    desc = desc.replace('{P}', ('%d\u00a0%%' % pct) if pct is not None else ('Share' if l == 'en' else '%'))
    base = '../' if l == 'ca' else '../../'
    url = URL + cami(l, carpeta, idd)
    reserva = marca_reserva(l, dades_js.get('data')) if scripts is None else ''
    if reserva:       # al mòbil la línia tècnica de la capçalera no es veu: també sota la resposta
        cos = re.sub(r'(<p class="m-frase">.*?</p>)', lambda m: m.group(1) + '<p class="m-explica"><b>%s.</b></p>' % e(reserva[3].upper() + reserva[4:]), cos, count=1, flags=re.S)
    alt = ''.join('  <link rel="alternate" hreflang="%s" href="%s">\n' % (x, URL + cami(x, carpeta, idd)) for x in IDIOMES)
    alt += '  <link rel="alternate" hreflang="x-default" href="%s">\n' % (URL + cami('ca', carpeta, idd))
    # Google talla el títol cap als 60-65 caràcters: si amb la marca no hi cap, la marca va fora (ja surt a og:site_name i al WebSite)
    tt = '%s · %s' % (titol, SITE[l]) if len(titol) + 3 + len(SITE[l]) <= 66 else titol
    og = ('img/og' if carpeta == 'gruix' else 'img/og/muntanya') + ('.jpg' if l == 'ca' else '_%s.jpg' % l)      # la targeta del web (estacions de gruix) o la d'«A la muntanya»
    for n in jsonld.get('@graph', []):
        if n.get('@type') == 'WebPage':
            n.setdefault('description', desc)
            n['primaryImageOfPage'] = {'@type': 'ImageObject', 'url': URL + og, 'width': 2400, 'height': 1260}
    # Als cims, al mòbil la primera pantalla és la foto: Leaflet (mapa, més avall) i el botó de compartir els demana
    # llocs.js quan la foto ja hi és (LLOC.js), perquè no li prenguin la connexió. A les rutes i als refugis, igual: el mapa
    # també és avall i són 75 kB menys abans de la primera pantalla. A la resta de pàgines, com sempre
    tard = carpeta in ('cims', 'rutes', 'refugis')
    fitxers = {k: re.search(r'src="([^"]+)"', P[k]).group(1) for k in ('punt', 'targeta')}
    if tard:
        dades_js = dict(dades_js, js={'mapa': ['vendor/leaflet/leaflet.js', fitxers['punt']], 'targeta': [fitxers['targeta']]})
    cua = '%s<script>window.LLOC = %s;</script>\n%s\n<script src="llocs.js?v=56" defer></script>\n%s' % (
        '' if tard else '<script src="vendor/leaflet/leaflet.js" defer></script>\n%s\n' % P['punt'],
        json.dumps(dades_js, ensure_ascii=False).replace('</', '<\\/'), '' if carpeta == 'rutes' else P['raco'], '' if tard else P['targeta'] + '\n')      # les rutes no tenen botó del racó
    pag = fonts_dades.posa(('<!DOCTYPE html>\n<!-- Pàgina generada cada dia per %s. No l\'editis a mà. -->\n'
            '<html lang="%s">\n%s\n<head>\n  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n'
            '  <base href="%s">\n  %s<title>%s</title>\n  <meta name="description" content="%s">\n  <link rel="canonical" href="%s">\n'
            '  <meta property="og:type" content="website">\n  <meta property="og:locale" content="%s">\n  <meta property="og:site_name" content="%s">\n'
            '  <meta property="og:title" content="%s">\n  <meta property="og:description" content="%s">\n  <meta property="og:url" content="%s">\n'
            '  <meta property="og:image" content="%s%s">\n  <meta property="og:image:width" content="2400">\n  <meta property="og:image:height" content="1260">\n'
            '  <meta name="twitter:card" content="summary_large_image">\n  <meta name="twitter:title" content="%s">\n  <meta name="twitter:description" content="%s">\n'
            '  <meta name="twitter:image" content="%s%s">\n  %s'
            '%s  %s\n%s  %s\n'
            '  <script type="application/ld+json">%s</script>\n  <script>(function(){var l=document.createElement(\'link\');l.rel=\'expect\';l.href=location.href.split(\'#\')[0]+\'#comu-llest\';l.setAttribute(\'blocking\',\'render\');document.head.appendChild(l);})();</script>\n</head>\n<body>\n\n%s\n\n<main class="cos-pagina" id="contingut">\n%s\n</main>\n\n%s\n\n'
            '%s\n%s</body>\n</html>\n') % (
        'scripts/llocs.py (dades de dades/llocs.json)' if scripts is None else 'scripts/fitxes_gruix.py',
        l, P['tema'], base, P['i18n'], e(tt), e(desc), url, LOCALE[l], SITE[l], e(tt), e(desc), url, URL, og, e(tt), e(desc), URL, og,
        P['cap'], '' if tard or scripts is not None else '  <link rel="stylesheet" href="vendor/leaflet/leaflet.css">\n', P['estil'], alt, P['bloc_idi'], json.dumps(jsonld, ensure_ascii=False).replace('</', '<\\/'),
        capcalera(P, l, carpeta, idd, h1, sub, tec + reserva), cos, P['footer'], P['comu'],
        cua if scripts is None else scripts), l)
    return elisio(pag) if l == 'ca' else pag


# =============================== VISTA DES DEL CIM ===============================
# scripts/panorama.py: panoràmica de 360° del relleu des del cim (fixa) + màscara de la neu d'avui (cada dia).
TV = {
    'ca': {'h': 'Vista des del cim', 'pista': 'Llisca per girar 360°', 'esq': 'Gira a l\'esquerra', 'dre': 'Gira a la dreta',
           'aria': 'Panoràmica de 360° des del cim de {0} amb la neu de la imatge Sentinel-2 del {1}',
           'neu': 'Neu', 'nuvol': 'Núvol: no es veu', 'fora': "Fora de l'àmbit: sense dades de neu",
           'peu': 'El relleu tal com es veu des de dalt, calculat amb el model del terreny Copernicus GLO-30 (i AWS Terrain Tiles més enllà), amb la curvatura de la Terra i l\'alçada exagerada 2 vegades. La neu és la de la imatge Sentinel-2 del {0}, la mateixa del mapa.', 'peu_est': ' La de les zones de més a l\'oest, on aquesta imatge no arriba, és del {0}.',
           'rumbs': ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'], 'km': 'a {0}\u00a0km'},
    'es': {'h': 'Vista desde la cima', 'pista': 'Desliza para girar 360°', 'esq': 'Gira a la izquierda', 'dre': 'Gira a la derecha',
           'aria': 'Panorámica de 360° desde la cima de {0} con la nieve de la imagen Sentinel-2 del {1}',
           'neu': 'Nieve', 'nuvol': 'Nube: no se ve', 'fora': 'Fuera del ámbito: sin datos de nieve',
           'peu': 'El relieve tal como se ve desde arriba, calculado con el modelo del terreno Copernicus GLO-30 (y AWS Terrain Tiles más allá), con la curvatura de la Tierra y la altura exagerada 2 veces. La nieve es la de la imagen Sentinel-2 del {0}, la misma del mapa.', 'peu_est': ' La de las zonas más al oeste, adonde esta imagen no llega, es del {0}.',
           'rumbs': ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'], 'km': 'a {0}\u00a0km'},
    'en': {'h': 'View from the summit', 'pista': 'Swipe to turn 360°', 'esq': 'Turn left', 'dre': 'Turn right',
           'aria': '360° panorama from the summit of {0} with the snow of the Sentinel-2 image of {1}',
           'neu': 'Snow', 'nuvol': 'Cloud: not visible', 'fora': 'Outside the study area: no snow data',
           'peu': 'The relief as seen from the top, computed from the Copernicus GLO-30 terrain model (and AWS Terrain Tiles beyond), with the Earth\'s curvature and heights exaggerated 2 times. The snow is from the Sentinel-2 image of {0}, the same as the map.', 'peu_est': ' In the zones further west, which this image does not reach, it is from {0}.',
           'rumbs': ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'], 'km': '{0}\u00a0km away'},
}


NOM_CURT = 20      # lletres que hi caben a la banda del cel (VISTA_CSS)
VISTA_CSS = '<style>.ll-vista .lv-marc{--lv-banda:134px}</style>'
GENERIC_CIM = re.compile(r"^(?:Pic|Puig|Tuc|Tuca|Tossal|Tossa|Cap|Cim|Pointe|Roc|Turó) (?:(?:de la|de les|de|dels|del|deth|dera|des|du) |(?:de l|d)['’])(?=\S)")
MOT_FLUIX = {'de', 'del', 'dels', 'la', 'les', 'el', 'els', 'des', 'deth', 'dera', 'du', 'i', 'o', 'era', 'eth', 'en'}


def etiqueta_cim(nom):
    """L'etiqueta d'un cim a la vista: si no hi cap, sense el genèric («Pic de la Serrera» → «Serrera») i, si encara és llarg,
    tallat entre mots. El nom sencer és al títol de l'etiqueta. Abans quedaven «Pic de la Ser…», que no deien quin cim era."""
    if len(nom) <= NOM_CURT:
        return nom
    curt = GENERIC_CIM.sub('', re.sub(r' \([^)]*\)$', '', nom))
    curt = curt[0].upper() + curt[1:]
    if len(curt) <= NOM_CURT:
        return curt
    mots = curt.split(' ')
    while len(mots) > 1 and (len(' '.join(mots)) > NOM_CURT - 1 or mots[-1].lower() in MOT_FLUIX):
        mots.pop()
    tros = ' '.join(mots)
    return (tros if len(tros) < NOM_CURT else tros[:NOM_CURT - 1]) + '…'


def vista_cim(r, l, idd, c):
    """La panoràmica des del cim, si scripts/panorama.py n'ha fet les imatges. Les imatges es carreguen en apropar-s'hi (llocs.js)."""
    base = os.path.join(ARREL, 'dades', 'panorama', idd)
    if not (os.path.exists(base + '.json') and os.path.exists(base + '_m.webp')):
        return ''
    P = json.load(open(base + '.json', encoding='utf-8'))
    try:   # direcció inicial d'avui (scripts/panorama.py, cap on hi ha més neu)
        P['inici'] = json.load(open(os.path.join(ARREL, 'dades', 'panorama', 'index.json'), encoding='utf-8'))['cims'].get(idd, P['inici'])
    except Exception:  # noqa: BLE001
        pass
    t = TV[l]
    noms = []
    for n in P['noms']:
        if not 0.8 <= n['x'] <= 99.2:      # a la vora de la tira el nom quedaria tallat
            continue
        km_ = ('%.1f' % n['km']).replace('.', ',' if l != 'en' else '.') if n['km'] < 10 else str(int(round(n['km'])))
        tit = '%s · %s\u00a0m · %s' % (n['n'], nf(n['a'], l), f(t['km'], km_))
        nom = etiqueta_cim(n['n'])
        txt = '<span class="lv-t"><b>%s</b><i>%s</i></span>' % (e(nom), nf(n['a'], l))
        st = 'left:%.3f%%;--y:%.2f' % (n['x'], n['y'])
        if n.get('f') and n['f'] in r['cims']:
            # amb marge als costats: el nom, de costat, fa 13 px d'ample i costava de tocar amb el dit
            noms.append('<a class="lv-nom lv-fitxa" href="%scims/%s.html" style="%s;padding:0 6px 4px" title="%s">%s</a>' % (pre(l), n['f'], st, e(tit), txt))
        else:
            noms.append('<span class="lv-nom" style="%s" title="%s">%s</span>' % (st, e(tit), txt))
    rumbs = ''.join('<span class="lv-rumb%s" style="left:%.3f%%">%s</span>' % (' lv-card' if i % 2 == 0 else '', (i * 45) / 360 * 100, x)
                    for i, x in enumerate(t['rumbs'])) + '<span class="lv-rumb lv-card" style="left:100%">N</span>'
    v = r['data']
    return ('<figure class="ll-vista" id="vista" data-pano="dades/panorama/%s" data-v="%s" data-inici="%s">'
            '<h3>%s</h3>' + VISTA_CSS +
            '<div class="lv-marc" tabindex="0" role="group" aria-label="%s"><div class="lv-tira" style="width:calc(var(--lv-h) * %d / %d)">'
            '<img class="lv-terra" alt="" width="%d" height="%d" decoding="async"><img class="lv-blanc" alt="" width="%d" height="%d" decoding="async">'
            '<i class="lv-nuvol"></i>%s<div class="lv-rumbs">%s</div></div></div>'
            '<div class="lv-barra"><button type="button" class="lv-gira" data-d="-1" aria-label="%s">‹</button>'
            '<span class="lv-pista">%s</span><button type="button" class="lv-gira" data-d="1" aria-label="%s">›</button></div>'
            '<p class="llegenda-neu lv-llegenda"><span><i class="lv-ln-neu"></i>%s</span><span><i class="lv-ln-nuvol"></i>%s</span><span><i class="lv-ln-fora"></i>%s</span></p>'
            '<figcaption class="peu">%s</figcaption><p class="g-fonts" data-fonts="s2 dem terrain osm"></p></figure>\n') % (
        idd, v, P['inici'], e(t['h']), e(f(t['aria'], c['nom'], data_llarga(v, l))), P['w'], P['h'],
        P['w'], P['h'], P['w'], P['h'], ''.join(noms), rumbs, e(t['esq']), e(t['pista']), e(t['dre']),
        e(t['neu']), e(t['nuvol']), e(t['fora']), e(f(t['peu'], data_llarga(v, l)) + (f(t['peu_est'], data_llarga(r['data_tot'], l)) if r.get('data_tot') else '')))


# =============================== PECES ===============================
def veredicte(pct, frase, explica):
    return ('<div class="m-veredicte" style="--c:%s">\n    <svg viewBox="0 0 120 70" class="m-indicador" role="img" aria-label="%s">'
            '<path d="M10 62 A50 50 0 0 1 110 62" fill="none" stroke="var(--targeta-vora)" stroke-width="12" stroke-linecap="round"/>'
            '<path d="M10 62 A50 50 0 0 1 110 62" fill="none" style="stroke:%s" stroke-width="12" stroke-linecap="round" pathLength="100" stroke-dasharray="%s 100" class="m-arc"/>'
            '<text x="60" y="58" text-anchor="middle" class="m-pct">%s</text></svg>\n'
            '    <div>%s%s</div>\n  </div>') % (
        color(pct), '–' if pct is None else '%d %%' % pct, color(pct), pct or 0, '–' if pct is None else '%d %%' % pct,
        '<p class="m-frase">%s</p>' % e(frase), ''.join('<p class="m-explica">%s</p>' % x for x in explica))


def endreca(ks):
    """Al mòbil les xifres van de dues en dues: si en queda una de sola (sense parella), també ocupa tota la fila."""
    ks = [k for k in ks if k]
    soles = [i for i, k in enumerate(ks) if ' ll-ample"' not in k[:40]]
    if len(soles) % 2:
        i = soles[-1]
        ks = ks[:i] + [ks[i].replace('<div class="xifra"', '<div class="xifra ll-ample"', 1)] + ks[i + 1:]
    return ''.join(ks)


def xifra(et, val, det):
    v = '<span>–</span>' if val == '–' else e(val)    # amb un fill: comu.js no el confon amb una dada que encara s'ha de carregar
    # Sense xifra o amb una explicació llarga: tota l'amplada al mòbil (en una columna estreta quedava una torre de text)
    ample = val == '–' or len(re.sub(r'<[^>]+>', '', det)) > 55
    return '<div class="xifra%s"><span class="etiqueta">%s</span><span class="valor">%s</span><span class="detall">%s</span></div>' % (' ll-ample' if ample else '', e(et), v, det)


# Gruix estimat: la pàgina porta escrit el de l'últim migdia desat, amb la data (gruix_desat; és el que llegeix Google), i el navegador
# hi posa a sobre el d'ara (llocs.js i gruix.js). Els títols i les descripcions amb «gruix de neu» només es fan servir si hi ha la xifra
# Ulldeter: el sensor va bé, però el vent sovint hi deixa el terra pelat. De 319 imatges clares del Sentinel-2 amb neu al punt (2016-2026), en 110
# marcava menys de 2 cm. No arriba a «punt ventat» (vent a gruix_v6.json: menys de la meitat del que dirien les altres) i continua al mapa de gruix:
# només s'avisa al costat de la seva lectura. La nota hi és, amagada, fins a VENT_KM: llocs.js l'ensenya si la més propera amb lectures passa a ser aquesta
VENT_SOVINT, VENT_KM = 'ZC', 30
TGX = {
    'ca': {'h': 'Gruix de neu', 'foto': 'de gruix estimat', 'est': 'Estimat', 'mes': 'Mesurat', 'espera': "es calcula amb les lectures d'ara", 'falla': 'ara no es pot calcular: falten lectures de les estacions',
           'on': {'cim': ['al cim'], 'refugi': ['al refugi'], 'estacio': ['a baix de les pistes', 'a dalt de les pistes'], 'ruta': ['a la part baixa', 'a la part alta']},
           'nova': 'Segons les estacions, ha nevat després de la imatge del satèl·lit, que encara no ho veu. ',
           'nova_ruta': 'Segons les estacions, ha nevat després de la imatge del satèl·lit, que encara no ho veu: el percentatge i el porteig són d\'abans. ',
           'poca': 'El satèl·lit hi veu neu, però no en veu el gruix: segons les estacions n\'hi ha molt poca. ',
           'poca_ruta': 'El satèl·lit hi veu neu, però no en veu el gruix: segons les estacions n\'hi ha molt poca, i pot no arribar per calçar-se els esquís. ',
           'marge': 'entre {0} i {1}\u00a0cm', 'gens': 'quasi gens', 'migdia': '{0} al migdia', 'sense': 'sense neu', 'vent': 'A l\'estació Ulldeter el vent sovint s\'emporta la neu: pot marcar-ne poca, o gens, i haver-n\'hi més als voltants. ', 'a_est': 'a l\'estació {0}', 'lloc': '{0}\u00a0m, a {1}\u00a0km',
           'peu': {'cim': "L'estimat és la mitjana dels 500\u00a0m al voltant del cim, calculada amb les lectures de les estacions: no és cap mesura.", 'refugi': "L'estimat és la mitjana dels 500\u00a0m al voltant del refugi, calculada amb les lectures de les estacions: no és cap mesura.",
                   'estacio': "L'estimat és de neu natural, calculat amb les lectures de les estacions meteorològiques: no és cap mesura, i la neu fabricada a les pistes no hi compta.", 'ruta': "L'estimat es calcula amb les lectures de les estacions: no és cap mesura."},
           'peu2': 'El marge és per a un punt concret i encerta 8 de cada 10 vegades.', 'com': "Com s'estima",
           'uns': 'uns {0}\u00a0cm', 'rang': 'de {0} a {1}\u00a0cm de baix a dalt',
           'title_cim': 'Hi ha neu al {0} ({1}\u00a0m)? Gruix de neu i mapa', 'title_estacio': 'Hi ha neu a {0}? Gruix de neu i pistes nevades',
           'desc_cim': "Hi ha neu al {0} ({1}\u00a0m)? Gruix de neu estimat al voltant del cim: {G} ({D}). {P} de terreny nevat a l'altitud del cim segons el Sentinel-2 el {2}.",
           'desc_refugi': 'Hi ha neu {0} ({1}\xa0m)? {P} de terreny nevat (satèl·lit, {2}){N}. Gruix de neu estimat: {G} ({D}).¦ Mapa i altres anys.',
           'desc_estacio': 'Hi ha neu a {0}? Gruix de neu natural estimat: {G} ({D}). {P} de les pistes amb neu segons el Sentinel-2 el {1}.',
           'desc_ruta': 'Neu a la ruta {0}: {P} nevada (satèl·lit, {1}){N}. Gruix de neu estimat: {G} ({D}).¦ On es calcen els esquís.',
           'canvi': {'dia': 'Canvi estimat en 24\u00a0h', 'set': 'Canvi estimat en 7\u00a0dies', 'clar': 'sense canvi clar', 'poc': 'menys de {0}\u00a0cm: no se sap si puja o baixa', 'marge': 'entre {0} i {1}\u00a0cm',
                     'falta': 'falten lectures', 'mes': ['{0} en 24\u00a0h', '{0} en 7\u00a0dies'], 'zero': 'cap canvi', 'compara': 'Compara\'l amb un altre lloc'}},
    'es': {'h': 'Espesor de nieve', 'foto': 'de espesor estimado', 'est': 'Estimado', 'mes': 'Medido', 'espera': 'se calcula con las lecturas de ahora', 'falla': 'ahora no se puede calcular: faltan lecturas de las estaciones',
           'on': {'cim': ['en la cumbre'], 'refugi': ['en el refugio'], 'estacio': ['abajo, en las pistas', 'arriba, en las pistas'], 'ruta': ['en la parte baja', 'en la parte alta']},
           'nova': 'Según las estaciones, ha nevado después de la imagen del satélite, que todavía no lo ve. ',
           'nova_ruta': 'Según las estaciones, ha nevado después de la imagen del satélite, que todavía no lo ve: el porcentaje y el porteo son de antes. ',
           'poca': 'El satélite ve nieve, pero no ve su espesor: según las estaciones hay muy poca. ',
           'poca_ruta': 'El satélite ve nieve, pero no ve su espesor: según las estaciones hay muy poca, y puede no bastar para calzarse los esquís. ',
           'marge': 'entre {0} y {1}\u00a0cm', 'gens': 'casi nada', 'migdia': '{0} a mediodía', 'sense': 'sin nieve', 'vent': 'En la estación Ulldeter el viento se lleva a menudo la nieve: puede marcar poca, o nada, y haber más en los alrededores. ', 'a_est': 'en la estación {0}', 'lloc': '{0}\u00a0m, a {1}\u00a0km',
           'peu': {'cim': 'El estimado es la media de los 500\u00a0m alrededor de la cumbre, calculada con las lecturas de las estaciones: no es una medida.', 'refugi': 'El estimado es la media de los 500\u00a0m alrededor del refugio, calculada con las lecturas de las estaciones: no es una medida.',
                   'estacio': 'El estimado es de nieve natural, calculado con las lecturas de las estaciones meteorológicas: no es una medida, y la nieve fabricada en las pistas no cuenta.', 'ruta': 'El estimado se calcula con las lecturas de las estaciones: no es una medida.'},
           'peu2': 'El margen es para un punto concreto y acierta 8 de cada 10 veces.', 'com': 'Cómo se estima',
           'uns': 'unos {0}\u00a0cm', 'rang': 'de {0} a {1}\u00a0cm de abajo arriba',
           'title_cim': '¿Hay nieve en el {0} ({1}\u00a0m)? Espesor de nieve y mapa', 'title_estacio': '¿Hay nieve en {0}? Espesor de nieve y pistas nevadas',
           'desc_cim': '¿Hay nieve en el {0} ({1}\u00a0m)? Espesor de nieve estimado alrededor de la cumbre: {G} ({D}). {P} de terreno nevado a la altitud de la cima según el Sentinel-2 el {2}.',
           'desc_refugi': '¿Hay nieve {0} ({1}\xa0m)? {P} de terreno nevado (satélite, {2}){N}. Espesor estimado: {G} ({D}).¦ Mapa y otros años.',
           'desc_estacio': '¿Hay nieve en {0}? Espesor de nieve natural estimado: {G} ({D}). {P} de las pistas con nieve según el Sentinel-2 el {1}.',
           'desc_ruta': 'Nieve en la ruta {0}: {P} nevada (satélite, {1}){N}. Espesor estimado: {G} ({D}).¦ Dónde calzarse los esquís.',
           'canvi': {'dia': 'Cambio estimado en 24\u00a0h', 'set': 'Cambio estimado en 7\u00a0días', 'clar': 'sin cambio claro', 'poc': 'menos de {0}\u00a0cm: no se sabe si sube o baja', 'marge': 'entre {0} y {1}\u00a0cm',
                     'falta': 'faltan lecturas', 'mes': ['{0} en 24\u00a0h', '{0} en 7\u00a0días'], 'zero': 'ningún cambio', 'compara': 'Compáralo con otro lugar'}},
    'en': {'h': 'Snow depth', 'foto': 'estimated depth', 'est': 'Estimated', 'mes': 'Measured', 'espera': 'computed from current readings', 'falla': 'cannot be computed right now: station readings are missing',
           'on': {'cim': ['at the summit'], 'refugi': ['at the hut'], 'estacio': ['lower pistes', 'upper pistes'], 'ruta': ['lower part', 'upper part']},
           'nova': 'According to the stations, it has snowed since the satellite image, which does not show it yet. ',
           'nova_ruta': 'According to the stations, it has snowed since the satellite image, which does not show it yet: the percentage and the ski carry are from before. ',
           'poca': 'The satellite sees snow, but not how deep it is: according to the stations there is very little. ',
           'poca_ruta': 'The satellite sees snow, but not how deep it is: according to the stations there is very little, and it may not be enough to put skis on. ',
           'marge': 'between {0} and {1}\u00a0cm', 'gens': 'hardly any', 'migdia': '{0}, midday', 'sense': 'no snow', 'vent': 'Wind often strips the snow from the Ulldeter station: it can read little or none while there is more around it. ', 'a_est': 'at {0} station', 'lloc': '{0}\u00a0m, {1}\u00a0km away',
           'peu': {'cim': 'The estimate is the average within 500\u00a0m of the summit, computed from station readings: it is not a measurement.', 'refugi': 'The estimate is the average within 500\u00a0m of the hut, computed from station readings: it is not a measurement.',
                   'estacio': 'The estimate is for natural snow, computed from weather station readings: it is not a measurement, and snow made on the pistes is not included.', 'ruta': 'The estimate is computed from station readings: it is not a measurement.'},
           'peu2': 'The margin is for any one point and holds 8 times out of 10.', 'com': 'How it is estimated',
           'uns': 'about {0}\u00a0cm', 'rang': '{0} to {1}\u00a0cm from bottom to top',
           'title_cim': 'Is there snow on {0} ({1}\u00a0m)? Snow depth and map', 'title_estacio': 'Is there snow at {0}? Snow depth and snowy pistes',
           'desc_cim': 'Is there snow on {0} ({1}\u00a0m)? Estimated snow depth around the summit: {G} ({D}). {P} of the ground snow-covered at summit altitude on Sentinel-2 on {2}.',
           'desc_refugi': 'Is there snow {0} ({1}\xa0m)? {P} snow-covered (satellite, {2}){N}. Estimated depth: {G} ({D}).¦ Map and other years.',
           'desc_estacio': 'Is there snow at {0}? Estimated natural snow depth: {G} ({D}). {P} of the pistes with snow on Sentinel-2 on {1}.',
           'desc_ruta': 'Snow on the {0} route: {P} snow-covered (satellite, {1}){N}. Estimated depth: {G} ({D}).¦ Where to put skis on.',
           'canvi': {'dia': 'Estimated change in 24\u00a0h', 'set': 'Estimated change in 7\u00a0days', 'clar': 'no clear change', 'poc': 'less than {0}\u00a0cm: too small to tell up from down', 'marge': 'between {0} and {1}\u00a0cm',
                     'falta': 'readings missing', 'mes': ['{0} in 24\u00a0h', '{0} in 7\u00a0days'], 'zero': 'no change', 'compara': 'Compare it with another place'}}}


def gruix_desat(r, traces):
    """Posa a cada lloc '_gd' = {'dia', 'grups'}: el gruix de l'últim migdia desat, calculat pel mateix gruix.js del navegador
    (scripts/gruix_llocs.js). Si no es pot calcular, les fitxes surten sense xifra escrita, i el navegador la calcula igualment."""
    tots = [('%s/%s' % (k, i), c) for k in ('cims', 'refugis', 'estacions', 'rutes') for i, c in (r.get(k) or {}).items() if c.get('_gx')]
    try:
        centre = lambda k, c: traces[k[6:]]['mostres'][-1][1:3] if k.startswith('rutes/') else (c['lat'], c['lon'])     # el mateix que LLOC.lat i lon
        # Refugis i rutes: un grup més, el primer, amb els punts de baix on la imatge no hi veia neu (avis_gruix)
        pelats = {k: p for k, c in tots if k.split('/')[0] in ('refugis', 'rutes') and (p := punts_pelats(c['_gx'][0]))}
        with open(os.path.join(ARREL, 'dades', 'gruix_v6.json'), encoding='utf-8') as g:
            v = json.load(g)['est'][VENT_SOVINT]
        for k, c in tots:
            la, lo = centre(k, c)
            c['_vent'] = math.hypot((la - v['lat']) * 111.32, (lo - v['lon']) * 111.32 * math.cos(math.radians(la))) <= VENT_KM
        entrada = {'data': r['data'], 'est': r.get('data_est'), 'llocs': {k: dict(zip(('lat', 'lon'), centre(k, c)), p=([pelats[k]] if k in pelats else []) + c['_gx']) for k, c in tots}}
        p = subprocess.run(['node', os.path.join(ARREL, 'scripts', 'gruix_llocs.js')], input=json.dumps(entrada), capture_output=True, text=True, timeout=300, check=True)
        s = json.loads(p.stdout)
        for k, c in tots:
            if s.get('llocs', {}).get(k):
                c['_gd'] = {'dia': s['dia'], **s['llocs'][k]}      # grups: l'estimat; mes: l'estació més propera, mesurada
                if k in pelats:
                    c['_gd']['pelat'] = c['_gd']['grups'].pop(0)['g']
        print('Gruix escrit a les fitxes:', s.get('dia') or 'cap (falten lectures recents)')
    except (OSError, ValueError, KeyError, subprocess.SubprocessError) as x:
        print('::warning::Fitxes sense el gruix escrit: %s %s' % (x, (getattr(x, 'stderr', '') or '')[-400:]))


def cm5(g):
    return 0 if g < 5 else math.floor(g / 5 + 0.5) * 5


def cm_gruix(c):
    """Els cm de cada grup, arrodonits de 5 en 5 com a llocs.js; un de sol si no canvia de baix a dalt."""
    v = [cm5(q['g']) for q in c['_gd']['grups']]
    return v if len(v) > 1 and v[0] != v[1] else v[-1:]


GRUIX_CSS = ('<style>.ll-gx{margin:14px 0 12px;padding:14px 18px 12px;border-radius:var(--radi);background:var(--panell);--neu:var(--neu-panell);--neu-text:var(--neu-panell)}'
             '.ll-gx h3{margin:0 0 10px;font-size:1.2rem;line-height:1.2;font-weight:700}'
             '.gx-g{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px 20px}.gx-g.gx-3{grid-template-columns:repeat(3,minmax(0,1fr))}'
             '.gx-g>div{min-width:0;padding-left:12px;border-left:3px dashed color-mix(in srgb,var(--neu) 45%,transparent)}.gx-g>.gx-m{border-left:3px solid var(--neu)}'
             '.gx-g .etiqueta{display:block;text-align:start;font-size:.85rem;line-height:1.35;color:var(--suau)}.gx-g .etiqueta b{color:var(--text);font-weight:700}'
             '.gx-g .valor{display:block;margin:2px 0 3px;font-family:var(--lletra-t);font-size:var(--t-xifra);line-height:1.1;font-weight:750;color:var(--xifra)}'
             '.gx-g .gx-c .valor{font-size:1.35rem;line-height:1.25}.gx-g .detall{display:block;font-size:.82rem;line-height:1.4;color:var(--suau)}.gx-g .detall>span{display:block;text-align:start}'
             '.gx-peu{margin:12px 0 0;font-size:.82rem;line-height:1.45;color:var(--suau)}'
             '@media (min-width:701px){.gx-g{grid-template-rows:auto auto auto;row-gap:0!important}.gx-g>div:not([hidden]){display:grid;grid-row:span 3;grid-template-rows:subgrid;align-content:start}}'      # les xifres, a la mateixa línia
             '@media (max-width:700px){.ll-gx{padding:12px 14px 10px}.gx-g,.gx-g.gx-3{grid-template-columns:repeat(2,minmax(0,1fr));gap:14px 10px}.gx-g>div{padding-left:8px}.gx-g .detall{font-size:.79rem}.gx-3>.gx-m{grid-column:1/-1}}@media (max-width:370px){.gx-g .valor{font-size:1.5rem}}'
             '</style>')


def valor_gruix(v, t):
    return e(t['gens'] if v == 0 else '≈\u00a0%d\u00a0cm' % v)


def punts_pelats(grup):
    """Els punts on la imatge no hi veia neu, si són la meitat o més. Allà, el gruix d'ara només pot ser neu caiguda després."""
    p = [q for q in grup if q[2] != 1]
    return p if 2 * len(p) >= len(grup) else []


def avis_gruix(c, tipus):
    """La frase que explica per què la imatge i el gruix semblen contradir-se, a refugis i rutes (llocs.js hi té la mateixa regla):
    «nova» si a la part baixa surt gruix just on la imatge no hi veia neu (la mitjana de tots els punts no serveix: la neu vella dels que sí
    que en tenien ja la feia pujar); «poca» si la imatge hi veu neu, o es diu on es calcen els esquís, i de gruix gairebé no n'hi ha."""
    if tipus not in ('refugi', 'ruta') or not c.get('_gd') or c['pct'] is None:
        return ''
    if cm5(c['_gd'].get('pelat', 0)) >= 10:
        return 'nova'
    v = [cm5(q['g']) for q in c['_gd']['grups']]
    return 'poca' if (c['pct'] >= 40 or tipus == 'ruta' and c.get('calca')) and min(v) == 0 and max(v) <= 10 else ''


def xifra_gruix(c, l, tipus):
    """La caixa «Gruix de neu», just sota la resposta: l'estimat al lloc (vora de ratlles) i, al costat, el mesurat a l'estació més propera
    (vora plena), cadascun amb la seva data. La mateixa estructura que hi omple llocs.js amb les lectures d'ara."""
    if not c.get('_gx'):
        return ''
    t, gd, tc = TGX[l], c.get('_gd'), TGX[l]['canvi']
    casella = '<div class="%s"%s><span class="etiqueta">%s</span><span class="valor">%s</span><span class="detall">%s</span></div>'
    quan = e(f(t['migdia'], data_curta(gd['dia'], l))) if gd else ''
    cs = []
    for i, on in enumerate(t['on'][tipus]):
        g = gd['grups'][i] if gd else None
        cs.append(casella % ('gx-e', '', '<b>%s</b> %s' % (e(t['est']), e(on)), valor_gruix(cm5(g['g']), t) if g else '<span>–</span>',
                             '<span>%s</span><span>%s</span>' % (e(f(t['marge'], g['p10'], g['p90'])), quan) if g else e(t['espera'])))
    m = gd and gd.get('mes')
    cs.append(casella % ('gx-m', '' if m else ' hidden', '<b>%s</b> %s' % (e(t['mes']), nom_estacio(m, l)) if m else '',
                         (e(t['sense']) if m['g'] < 1 else '%d\u00a0cm' % m['g']) if m else '',
                         '<span>%s</span><span>%s</span>' % (e(f(t['lloc'], nf(m['alt'], l), max(1, round(m['km'])))), quan) if m else ''))
    if tipus in ('cim', 'refugi'):      # el canvi només es calcula amb les lectures d'ara; la casella ja hi és perquè la pàgina no salti
        cs += [casella % ('gx-c', ' data-canvi="%s"' % q, e(tc[q]), '<span>–</span>', e(t['espera'])) for q in ('dia', 'set')]
    compara = ' · <a href="%slaboratori.html#m=z&amp;la=%s">%s</a>' % (pre(l), c['_id'], e(tc['compara'])) if tipus == 'cim' and c.get('_id') else ''
    av = avis_gruix(c, tipus)
    nova = e(t[av + '_ruta' if tipus == 'ruta' else av]) if av else ''
    vent = '<span class="gx-vent" data-codi="%s"%s>%s</span>' % (VENT_SOVINT, '' if m and m['codi'] == VENT_SOVINT else ' hidden', e(t['vent'])) if c.get('_vent') else ''
    return '%s<div class="ll-gx" id="ll-gruix"%s><h3>%s</h3><div class="gx-g%s">%s</div><p class="gx-peu"><span class="gx-nova">%s</span>%s%s %s <a href="%scom-funciona.html#gruix-estimat">%s</a>%s</p></div>\n  ' % (
        GRUIX_CSS, ' data-dia="%s"' % gd['dia'] if gd else '', e(t['h']), ' gx-3' if len(cs) == 3 else '', ''.join(cs), nova, vent, e(t['peu'][tipus]), e(t['peu2']), pre(l), e(t['com']), compara)


def nom_estacio(m, l):
    """«a l'estació Malniu», amb l'enllaç a la seva fitxa (gruix/)."""
    from fitxes_gruix import fitxes, nom_l      # aquí: fitxes_gruix.py importa aquest fitxer
    idd = fitxes().get(m['codi'])
    nom = e(nom_l(m['nom'], l))
    return f(e(t_est(l)), '<a href="%s">%s</a>' % (cami(l, 'gruix', idd), nom) if idd else nom)


def t_est(l):
    return TGX[l]['a_est']


def text_gruix(c, l, clau, si_no):
    """El títol o la descripció amb el gruix (TGX) si la pàgina en porta la xifra; si no, el de sempre."""
    if not c.get('_gd'):
        return si_no
    t, v = TGX[l], cm_gruix(c)
    g = t['gens'] if v == [0] else f(t['uns' if len(v) == 1 else 'rang'], *v)
    return t[clau].replace('{G}', g).replace('{D}', data_curta(c['_gd']['dia'], l))


NOVA_DESC = {'ca': ', i ha nevat després', 'es': ', y después ha nevado', 'en': ', with snowfall since'}
# El que se'n treu, per ordre, si passa de 160 caràcters (Google talla la resta): mai cap data, ni la paraula «estimat», ni «de baix a dalt»
# (sense, els dos gruixos semblen el marge d'un de sol)
RETALLS = {'ca': (('satèl·lit, ', ''), ('Gruix de neu', 'Gruix'), (r'de (\d+) a (\d+)(?=\u00a0cm de baix)', r'\1–\2'), ('de terreny nevat', 'nevat'), ('Neu a la ruta', 'Ruta')),
           'es': (('satélite, ', ''), (r'de (\d+) a (\d+)(?=\u00a0cm de abajo)', r'\1–\2'), ('de terreno nevado', 'nevado'), ('Nieve en la ruta', 'Ruta')),
           'en': (('satellite, ', ''), (r'(\d+) to (\d+)(?=\u00a0cm from bottom)', r'\1–\2'), ('Snow on the ', ''))}


def descripcio(c, l, t, tipus, *a):
    """El text que Google i els missatges mostren sota el títol, a refugis i rutes: 160 caràcters com a molt. El que hi ha després de «¦»
    només hi va si hi cap. Sense xifra (núvols), ho diu; si ha nevat després de la imatge, també."""
    if c['pct'] is None:
        txt = t['desc_ns']
    else:
        txt = text_gruix(c, l, 'desc_' + tipus, t['desc']).replace('{N}', NOVA_DESC[l] if avis_gruix(c, tipus) == 'nova' else '')
    cap, _, cua = f(txt.replace('{P}', '%d\u00a0%%' % c['pct'] if c['pct'] is not None else ''), *a).partition('¦')
    if len(cap + cua) <= 160:
        return cap + cua
    for a, b in RETALLS[l]:
        if len(cap) > 160:
            cap = re.sub(a, b, cap, count=1)
    if len(cap) > 160 and tipus == 'refugi':       # el dia que un nom llarg, una data llarga i un interval coincideixen: l'altitud ja surt al títol de la pàgina
        cap = re.sub(r' \(\d[\d.,]*\u00a0m\)', '', cap, count=1)
    while len(cap) > 160 and '. ' in cap:         # i si encara no hi cap, sense el gruix: tallat a mitges seria pitjor
        cap = cap[:cap.rindex('. ') + 1]
    return cap


def dades_gruix(r, c, l, tipus):
    zona = {'zona': c['zona']} if r.get('data_tot') else {}       # llocs.js: de quina zona ha de mirar la imatge
    if not c.get('_gx'):
        return zona
    src = open(os.path.join(ARREL, 'index.html'), encoding='utf-8').read()
    t = TGX[l]
    canvi = {'alt': c['alt'], 'canvi': {k: t['canvi'][k] for k in ('clar', 'poc', 'marge', 'falta')}} if tipus in ('cim', 'refugi') else {}      # el canvi en 24 h i en 7 dies, als llocs d'un sol punt
    if r.get('data_tot'):       # la fitxa és d'una imatge de l'est; gx.data és la de tota l'àrea, i gx.est, la dels punts que surten de la nova (llocs.py)
        canvi['data'] = r['data_tot']
    if r.get('data_est') and any(p[2] == 2 for g in c['_gx'] for p in g):
        canvi['est'] = r['data_est']
    return {**zona, 'gx': {**canvi, 'p': c['_gx'], 'js': [re.search(x + r'\.js\?v=\d+', src).group(0) for x in ('xema-mapa', 'gruix')],
                   't': {**{k: t[k] for k in ('est', 'mes', 'marge', 'gens', 'falla', 'sense', 'a_est', 'lloc')}, 'dies': t['canvi']['mes'], 'zero': t['canvi']['zero'],
                         **({k: t[k + '_ruta' if tipus == 'ruta' else k] for k in ('nova', 'poca')} if tipus in ('refugi', 'ruta') else {})}}}


def inici_temporada(data):
    d = dt.date.fromisoformat(data)
    return dt.date(d.year if d.month >= 8 else d.year - 1, 11, 1)


def svg_temporada(corba, l, data, x1, classe_extra=''):
    """SVG nítid: aquesta temporada (línia i punts) sobre el terç central i la mitjana de les altres temporades,
    de l'1 de novembre (x = 0) al dia x1. Cada punt porta el text de l'etiqueta que llocs.js mostra en passar-hi per sobre."""
    t = T[l]
    W, H, ml, mr, mt, mb = 480, 250, 56, 12, 12, 30
    pw, ph = W - ml - mr, H - mt - mb
    X = lambda d: ml + pw * d / float(x1)
    Y = lambda v: mt + ph * (1 - v / 100.0)
    ini = inici_temporada(data)
    s = ['<svg class="ll-temp%s" viewBox="0 0 %d %d" role="img" aria-label="%s">' % (classe_extra, W, H, e(t['g_temp']))]
    for v in (0, 25, 50, 75, 100):
        s.append('<line x1="%d" x2="%d" y1="%.1f" y2="%.1f" class="ll-reixa"/><text x="%d" y="%.1f" class="ll-eix" text-anchor="end">%d %%</text>' % (ml, W - mr, Y(v), Y(v), ml - 6, Y(v) + 4.5, v))
    if x1 >= 212:
        for i, d in enumerate([0, 30, 61, 92, 120, 151, 181, 212]):
            s.append('<text x="%.1f" y="%d" class="ll-eix" text-anchor="%s">%s</text>' % (W - 2 if i == 7 else X(d), H - 9, 'end' if i == 7 else 'middle', MES_CURT[l][i]))
    else:     # zoom de principi de temporada: marques els dies 1 i 15 de cada mes
        d, et = ini, []
        while (d - ini).days <= x1:
            x = (d - ini).days
            k = (d.month - 11) % 12
            s.append('<line x1="%.1f" x2="%.1f" y1="%d" y2="%d" class="ll-reixa ll-reixa-v"/>' % (X(x), X(x), mt, H - mb))
            if k < 8:
                et.append((x, '%d %s' % (d.day, MES_CURT[l][k])))
            d = d.replace(day=15) if d.day == 1 else (d.replace(day=1, month=d.month + 1) if d.month < 12 else dt.date(d.year + 1, 1, 1))
        # Etiquetes sense trepitjar-se: al mòbil el text fa 18 px dins d'un viewBox de 480 (≈ 10 unitats per lletra).
        # Si les dels dies 1 i 15 no hi caben, només les dels dies 1 (regulars, sense forats estranys).
        def tram(x, txt, ultima):
            w = len(txt) * 10 + 8
            a = 'start' if x == 0 else 'middle'
            if a == 'middle' and X(x) + w / 2 > W - 2:
                a = 'end'
            if ultima and x == x1 and a == 'middle':
                a = 'end'
            x0 = X(x) if a == 'start' else X(x) - w if a == 'end' else X(x) - w / 2
            return a, x0, x0 + w
        def cap_xoc(llista):
            fet, fi = [], -1e9
            for n, (x, txt) in enumerate(llista):
                a, x0, xf = tram(x, txt, n == len(llista) - 1)
                if x0 < fi + 6:
                    return None
                fet.append((x, txt, a)); fi = xf
            return fet
        fet = cap_xoc(et) or cap_xoc([q for q in et if q[1].startswith('1 ')]) or []
        for x, txt, a in fet:
            s.append('<text x="%.1f" y="%d" class="ll-eix" text-anchor="%s">%s</text>' % (X(x), H - 9, a, txt))
    rg = [x for x in corba.get('rang', []) if x[0] <= x1]
    if rg:      # de la temporada amb menys neu a la que més, a cada dia
        up = ' '.join('%.1f,%.1f' % (X(x), Y(hi)) for x, lo, hi in rg)
        dn = ' '.join('%.1f,%.1f' % (X(x), Y(lo)) for x, lo, hi in reversed(rg))
        s.append('<polygon points="%s %s" class="ll-rang"/>' % (up, dn))
    for a, pts in sorted(corba.get('anys', {}).items()):     # cada temporada anterior, una línia fina
        pts = [q for q in pts if q[0] <= x1]
        if len(pts) >= 2:
            nom = '%s-%02d' % (a, (int(a) + 1) % 100)
            s.append('<polyline points="%s" class="ll-any" data-a="%s"><title>%s</title></polyline>' % (
                ' '.join('%.1f,%.1f' % (X(x), Y(v)) for x, v in pts), nom, e(f(t['tip_any'], nom))))
    b = [x for x in corba['banda'] if x[0] <= x1]
    if b:
        up = ' '.join('%.1f,%.1f' % (X(x), Y(hi)) for x, m, lo, hi in b)
        dn = ' '.join('%.1f,%.1f' % (X(x), Y(lo)) for x, m, lo, hi in reversed(b))
        s.append('<polygon points="%s %s" class="ll-banda"/>' % (up, dn))
        s.append('<polyline points="%s" class="ll-mitjana"/>' % ' '.join('%.1f,%.1f' % (X(x), Y(m)) for x, m, lo, hi in b))
    m = corba['meva']
    if m:
        s.append('<polyline points="%s" class="ll-meva" pathLength="1"/>' % ' '.join('%.1f,%.1f' % (X(x), Y(v)) for x, v in m))
        for k, (x, v) in enumerate(m):
            dia = ini + dt.timedelta(days=x)
            prop = min(corba['banda'], key=lambda q: abs(q[0] - x)) if corba['banda'] else None
            txt = f(t['tip'], data_curta(dia.isoformat(), l), nf(v, l), nf(prop[2], l), nf(prop[3], l)) if prop and abs(prop[0] - x) <= 6 else \
                f(t['tip_sol'], data_curta(dia.isoformat(), l), nf(v, l))
            pr = min(corba['rang'], key=lambda q: abs(q[0] - x)) if corba.get('rang') else None
            if pr and abs(pr[0] - x) <= 6:
                txt += f(t['tip_rang'], nf(pr[1], l), nf(pr[2], l))
            ara = k == len(m) - 1
            s.append('<circle cx="%.1f" cy="%.1f" r="%s" class="%s" style="--i:%d" data-t="%s"/>' % (X(x), Y(v), '5.5' if ara else '3', 'll-ara' if ara else 'll-punt', k, e(txt)))
    s.append('</svg>')
    return ''.join(s)


def ordinal(n, l):
    if l == 'ca':
        return {1: '1a', 2: '2a', 3: '3a', 4: '4a'}.get(n, '%da' % n)
    if l == 'es':
        return '%d.ª' % n
    return '%d%s' % (n, 'th' if 10 <= n % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th'))


def frase_posicio(h, l, data):
    """Aquesta temporada contra totes: el lloc que ocupa en aquesta data (la mateixa xifra que «Respecte a l'habitual»)."""
    if not h or not h.get('posicio') or not h.get('max'):
        return ''
    t = T[l]
    n = h['n'] + 1
    nom = lambda a: '%d-%02d' % (int(a), (int(a) + 1) % 100)
    if h.get('iguals') and h['avui'] < h['mitjana'] and h['avui'] == h['min'][0]:      # empatada a baix de tot (0 % com altres anys): cap lloc no seria cert
        txt = f(t['pos_0'], h['iguals'], h['n'], h['des_de'])
    elif h['posicio'] == 1 and h.get('iguals'):      # empatada a dalt de tot (100 % com altres anys): tampoc no és «la que més»
        txt = f(t['pos_1i'], h['iguals'], h['n'], h['des_de'])
    elif 3 * h['posicio'] > 2 * n and h['posicio'] < n:      # al terç de baix es compta des de baix: «la 2a amb menys neu», no «la 7a amb més neu de les 8»
        txt = f(t['pos_m'], ordinal(n + 1 - h['posicio'], l), n, h['des_de'])
    else:
        txt = f(t['pos_1' if h['posicio'] == 1 else 'pos_n' if h['posicio'] == n else 'pos'], ordinal(h['posicio'], l), n, h['des_de'])
    # Si el màxim o el mínim és de diverses temporades, es diu quantes: triar-ne una feia creure que era l'única
    quina = lambda q, k: nom(q[1]) if h.get(k, 1) < 2 else '%d %s' % (h[k], {'ca': 'temporades', 'es': 'temporadas', 'en': 'seasons'}[l])
    txt += f(t['pos_ext'], quina(h['max'], 'max_n'), nf(h['max'][0], l), quina(h['min'], 'min_n'), nf(h['min'][0], l), nf(h['avui'], l), data_el(data, l, True))
    return '<p class="ll-posicio">%s</p>' % e(txt)


def grafic_temporada(corba, l, data, h=None):
    """El gràfic de la temporada. A principi de temporada (menys de 100 dies amb dades) s'obre apropat a les dades,
    com el de la portada (fins a 3 setmanes després de l'última imatge, arrodonit al dia 1 o 15), amb un botó per veure-la sencera."""
    t = T[l]
    m = corba['meva']
    darrer = m[-1][0] if m else None
    s = [frase_posicio(h, l, data), '<div class="ll-temp-caixa">']
    # La llegenda just sota el gràfic; el botó d'apropar/allunyar, després
    llegenda = ('<div class="ll-llegenda"><span><i class="ll-q-meva"></i>%s</span><span><i class="ll-q-banda"></i>%s</span><span><i class="ll-q-mitj"></i>%s</span>'
                '<span><i class="ll-q-rang"></i>%s</span><span><i class="ll-q-any"></i>%s</span></div>') % (
        e(t['g_aquesta']), e(t['g_terc']), e(t['g_mitjana']), e(t['g_rang']), e(t['g_any']))
    if darrer is not None and darrer < 100 and 212 - darrer > 60:
        ini = inici_temporada(data)
        dz = ini + dt.timedelta(days=darrer + 21)
        fi = dz.replace(day=15) if dz.day <= 15 else (dz.replace(day=1, month=dz.month + 1) if dz.month < 12 else dt.date(dz.year + 1, 1, 1))
        x1 = min(212, (fi - ini).days)
        s.append(svg_temporada(corba, l, data, x1, ' ll-zoom'))
        s.append(svg_temporada(corba, l, data, 212, ' ll-tota" hidden="hidden'))
        s.append(llegenda)
        s.append('<button type="button" class="boto-play boto-zoom ll-boto-zoom" aria-pressed="false" data-tota="%s" data-apropa="%s" translate="no">%s</button>' % (
            e(t['zoom_tot']), e(t['zoom_apropa']), e(t['zoom_tot'])))
    else:
        s.append(svg_temporada(corba, l, data, 212))
        s.append(llegenda)
    s.append('<div class="ll-tip" aria-hidden="true" hidden></div></div>')
    return ''.join(s)


def marca_reserva(l, data):
    """« · càlcul de reserva» si la imatge d'aquest lloc és la de tota l'àrea i s'ha calculat sense Earth Engine (qualitat/recalcul/publica.py).
    Un lloc de l'est amb una imatge més nova no en porta."""
    with open(os.path.join(ARREL, 'dades', 'actual.json'), encoding='utf-8') as f:
        a = json.load(f)
    reserva = a.get('origen') == 'reserva' and a['data'] == data
    return ' · ' + {'ca': 'càlcul de reserva', 'es': 'cálculo de reserva', 'en': 'backup calculation'}[l] if reserva else ''


def postal_de_avui(r):
    """La postal del dia (scripts/postal.py) si és de la mateixa imatge que aquestes pàgines; si no, None."""
    try:
        a = json.load(open(os.path.join(ARREL, 'dades', 'actual.json'), encoding='utf-8'))
        p = (a.get('mapa') or {}).get('postal')
        h = json.load(open(os.path.join(ARREL, 'dades', 'postal.json'), encoding='utf-8'))['historial']
        if not p or a['mapa'].get('data') != r['data'] or not h or h[-1]['data'] != r['data'] or h[-1]['cim'] != p['cim'] \
                or not os.path.exists(os.path.join(ARREL, 'dades', 'postal_gran.webp')):
            return None
        import sys
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import postal
        w, s_, e_, n = postal.regio(p)
        W, H = postal.PX
        gh = round(W * 9 / 16)                                  # postal_gran.webp: franja de 16:9 de la finestra
        yg = round(H * postal.CIM_DALT - p['y']['gran'] * gh)
        my = lambda la: math.log(math.tan(math.pi / 4 + math.radians(la) / 2))
        return {'w': w, 'e': e_, 'mn': my(n), 'ms': my(s_), 'W': W, 'H': H, 'gh': gh, 'yg': yg, 'my': my, 'data': r['data']}
    except Exception as ex:  # noqa: BLE001
        print('Postal a les pàgines: no (%s)' % ex)
        return None


POSTAL_TALL = (1000, 562)        # el tall que es mostra al mòbil: 10 x 5,6 km a 10 m per píxel
# A l'ordinador (estil.css, ≥701 px) el tall és de 1.600 px (16 km): el requadre hi fa ~2.300 píxels de pantalla i amb
# 1.000 px de satèl·lit s'hauria d'ampliar 2,3 vegades (borrós). La posició del tall la calcula el CSS (clamp) a partir de
# --x/--y (el lloc, en píxels de la imatge), perquè valgui per a les dues mides.


def postal_peca(r, l, lat, lon, nom):
    """Si el lloc surt dins la postal del dia, un tall de 10-16 km de la imatge real (sense cap consulta més a l'Earth Engine:
    és la mateixa imatge, retallada pel navegador)."""
    g = r.get('_postal')
    if not g:
        return ''
    x = (lon - g['w']) / (g['e'] - g['w']) * g['W']
    y = (g['mn'] - g['my'](lat)) / (g['mn'] - g['ms']) * g['H'] - g['yg']
    cw, ch = POSTAL_TALL
    marge = 80
    if not (marge <= x <= g['W'] - marge and marge <= y <= g['gh'] - marge):
        return ''
    t = T[l]
    img = ('<img src="dades/postal_gran.webp?v=%s" alt="%s" loading="lazy" decoding="async" width="%d" height="%d">') % (
        g['data'], e(t['postal_h'] + ' · ' + nom), g['W'], g['gh'])
    pin = '<span class="ll-postal-pin"><i></i><b>%s</b></span>' % e(nom)
    return ('<figure class="ll-postal"><h3>%s</h3><div class="ll-postal-tall" style="--W:%d;--gh:%d;--x:%.1f;--y:%.1f">'
            '<div class="ll-postal-mou">%s</div>%s</div>'
            '<figcaption class="peu">%s <a href="%spostals.html#%s">%s →</a></figcaption></figure>\n') % (
        e(t['postal_h']), g['W'], g['gh'], x, y, img, pin, e(f(t['postal_peu'], data_llarga(g['data'], l))),
        pre(l), g['data'], e(t['postal_gal']))


GEOINDEX = {'ca': 'https://www.icgc.cat/ca/Eines-i-visors/Visors/Visualitzadors-Geoindex/Geoindex-Allaus', 'es': 'https://www.icgc.cat/es/Herramientas-y-visores/Visores/Visualizadores-Geoindex/Geoindex-Aludes', 'en': 'https://www.icgc.cat/en/Tools-and-viewers/Viewers/Geoindex-viewers/Geoindex-Avalanches'}


def peu_allaus(l, r):
    """Peu de les fitxes: les fonts oficials d'allaus (BPA i Geoíndex de l'ICGC), enllaçades. I, si n'hi ha dues, les dates de les llistes."""
    t = T[l]
    nova = next((c['data'] for k in ('cims', 'estacions', 'refugis', 'rutes') for c in (r.get(k) or {}).values() if c.get('data')), None)
    del_dia = lambda d: ('del ' if l != 'en' else '') + data_curta(d, l) if not (l == 'ca' and int(d[8:]) in (1, 11)) else "de l'" + data_curta(d, l)
    dates = e(f(t['peu_dates'], del_dia(r.get('data_tot') or r['data']), del_dia(nova))) + ' ' if nova else ''
    a = '<a href="%s" target="_blank" rel="noopener">%s</a>'
    return dates + f(e(t['peu']), a % ('https://bpa.icgc.cat/?lg=' + l, e(t['peu_bpa'])), a % (GEOINDEX[l], e(t['peu_geo'])))


def tapada(c, l):
    """Estació o ruta que a la imatge nova era sota els núvols i surt amb la d'abans (llocs.py): es diu per què."""
    return f(T[l]['tapada'], data_llarga(c['_tapada'], l)) if c.get('_tapada') else ''


def anys_txt(h, l):
    if not h:       # sense prou temporades per comparar: la frase del gràfic no pot quedar amb un parèntesi buit
        return {'ca': 'altres temporades', 'es': 'otras temporadas', 'en': 'other seasons'}[l]
    a0, a1 = h['des_de'], h['fins']
    return f(T[l]['anys'], '%d-%02d' % (a0, (a0 + 1) % 100), '%d-%02d' % (a1, (a1 + 1) % 100))


# data-nosnippet a la secció #altres: Google hi agafava els % d'altres llocs per fer el text del resultat (Search Console, 23-12-2026)
def links_llista(r, l, tipus, actual, aqui=None):
    """Els altres llocs, de més a prop a més lluny: qui mira un lloc vol saber com estan els del voltant, i al mòbil
    les llistes llargues es pleguen. aqui: el lloc de la pàgina, si no és de la mateixa llista que «actual»."""
    t = T[l]
    items = []
    aqui = aqui or r[tipus][actual]
    ordre = lambda kv: (km_entre((aqui['lat'], aqui['lon']), (kv[1]['lat'], kv[1]['lon'])), kv[0])
    for k, c in sorted(r[tipus].items(), key=ordre):
        if k == actual:
            continue
        pct = c['pct']
        items.append('<a href="%s"%s><span>%s</span><b style="color:%s">%s</b></a>' % (cami(l, tipus, k), omple(pct), e(nom_curt(c['nom']) if tipus == 'refugis' else c['nom']), color(pct), '–' if pct is None else '%d %%' % pct))
    clau = {'cims': 'altres_cims' if actual else 'els_cims', 'refugis': 'altres_ref'}.get(tipus, 'mes_est' if actual else 'altres_est')
    return '<nav class="ll-altres" aria-label="%s">%s</nav>' % (e(t[clau]), ''.join(items))


def beta(l):
    return '<a class="beta" href="com-funciona.html#estat-validacio" title="%s">BETA</a>' % e(T[l]['beta_t']) if l == 'ca' else \
        '<a class="beta" href="%s/com-funciona.html#estat-validacio" title="%s">BETA</a>' % (l, e(T[l]['beta_t']))


def pre(l):
    return '' if l == 'ca' else l + '/'


def botons(l, idd, lat, lon, extra=''):
    t = T[l]
    return ('<div class="ll-botons"><a class="v3d-obre" href="%smuntanya.html#%s">%s\u00a0→<small>%s</small></a>'
            '<a class="v3d-obre" href="%sneu3d.html#ll=%.4f,%.4f&amp;zm=13.4&amp;p=62">%s<small>%s</small></a>%s</div>') % (
        pre(l), idd, e(t['b_fitxa']), e(t['b_fitxa_d']), pre(l), lat, lon, e(t['b_3d']), e(t['b_3d_d']), extra)


def botons_rutes(r, l, cim_id):
    """Rutes d'esquí de muntanya que acaben en aquest cim: enllaç d'anada i tornada amb la pàgina de la ruta
    (la ruta ja enllaça el cim amb «Pàgina del cim»)."""
    t = TR[l]
    surt = ''
    for k in r.get('_rutes_cim', {}).get(cim_id, []):
        if k in r.get('rutes', {}):
            nom = nom_ruta(r['rutes'][k]['nom'], l)
            # norma del web: una frase de 8 paraules o més va justificada; amb menys, al mòbil deixaria un forat al mig del botó
            est = ' style="text-align:justify"' if len(nom.split()) >= 7 else ''
            surt += '<a class="v3d-obre"%s href="%s">%s\u00a0→<small>%s</small></a>' % (est, cami(l, 'rutes', k), e(nom), e(t['b_ruta_d']))
    return surt


def sortir(l, idd):
    """Drecera a la fitxa d'A la muntanya (previsió dia a dia, allaus, «Vull sortir…»), just sota la resposta:
    qui planifica una sortida no ha de baixar fins al final de la pàgina per trobar-la."""
    return '<p class="ll-sortir"><a href="%smuntanya.html#%s"><i class="ll-ic" aria-hidden="true"></i>%s\u00a0→</a></p>\n  ' % (pre(l), idd, e(T[l]['sortir']))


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

# Fitxa del cim a pantalla completa al mòbil: la foto Sentinel-2 del cim (scripts/foto_cims.py) de fons de la capçalera,
# amb la xifra a baix. Només al mode app del mòbil en vertical (a l'ordinador la capçalera no canvia i la foto no es baixa:
# la imatge és loading=lazy dins d'un element amagat). CSS en línia: la pàgina es fa cada dia i no depèn d'estil.css?v=.
FOTO_T = {
    'ca': {'font': 'Imatge Sentinel-2 en color real', 'del': 'del', 'vella': 'les xifres són del {0}',
           'expl': 'de terreny nevat entre {0} i {1}\u00a0m ({2})', 'local': ' i al voltant del cim', 'mes': 'Totes les dades', 'alt': 'Imatge Sentinel-2 en color real: {0}, {1}'},
    'es': {'font': 'Imagen Sentinel-2 en color real', 'del': 'del', 'vella': 'las cifras son del {0}',
           'expl': 'de terreno nevado entre {0} y {1}\u00a0m ({2})', 'local': ' y alrededor de la cima', 'mes': 'Todos los datos', 'alt': 'Imagen Sentinel-2 en color real: {0}, {1}'},
    'en': {'font': 'Sentinel-2 true-colour image', 'del': 'of', 'vella': 'the figures are from {0}',
           'expl': 'snow-covered ground between {0} and {1}\u00a0m ({2})', 'local': ' and around the summit', 'mes': 'All the data', 'alt': 'Sentinel-2 true-colour image: {0}, {1}'},
}

FOTO_CSS = ('<style>header .ll-foto,header .ll-heroi{display:none}'
            '@media (orientation:portrait){'
            'html.app-mobil header.cap-foto{min-height:calc(100svh - var(--ba-h,60px) - env(safe-area-inset-bottom));display:flex;flex-direction:column;justify-content:space-between;background:#0e2238;padding-bottom:78px!important}'
            'html.app-mobil header.cap-foto>:is(canvas,.estels,.astre,.nuvols,svg.muntanyes,.boira,.cims-sk){display:none!important}'
            'html.app-mobil header.cap-foto :is(.sol-cims,.tecnic,.cel-info){display:none!important}'      # «Què és real en aquest paisatge?» explica el cel i la serra, que aquí no hi són
            'html.app-mobil header.cap-foto>.contingut{position:relative;z-index:3;width:100%}'      # columna flex: sense amplada, el marge automàtic centrava els noms curts; z-index 3: el fons fosc de .ll-heroi no pot apagar el nom de la zona
            'html.app-mobil header.cap-foto h1,html.app-mobil header.cap-foto .subtitol{text-shadow:0 1px 3px rgba(0,0,0,.55),0 0 18px rgba(0,0,0,.35)}'
            'html.app-mobil header.cap-foto .ll-foto{display:block;position:absolute;inset:0;z-index:0;overflow:hidden;background:#0e2238}'
            # --puja: a les pantalles baixes (Safari amb les barres, uns 660 px d'alt) la foto i la rodona del cim pugen, perquè el text no
            # les tapi. Va amb svh i no amb max-height: no es mou quan el navegador amaga les barres en baixar.
            'html.app-mobil header.cap-foto{--puja:clamp(-160px,calc(100svh - 800px),0px)}'
            'header .ll-foto img{width:100%;height:calc(100% - var(--puja));object-fit:cover;object-position:50% 38%;display:block;position:absolute;left:0;top:var(--puja)}'
            'header .ll-foto .lf-bona{opacity:0;transition:opacity .3s ease}'
            'header .ll-foto.ok .lf-bona,header .ll-foto>.lf-bona:first-child{opacity:1}'
            'header .ll-foto::before,header .ll-heroi::before{content:"";position:absolute;left:0;right:0;z-index:1;pointer-events:none}'
            'header .ll-foto::before{top:0;height:max(34%,200px);background:linear-gradient(rgba(6,16,32,.72),rgba(6,16,32,.6) 108px,transparent)}'
            # El fons fosc va amb el text, faci l'alt que faci: lligat a l'alçada de la foto, a les pantalles baixes el text quedava sobre la neu
            'header .ll-heroi::before{z-index:-1;left:-40px;right:-40px;top:-72px;bottom:-78px;background:linear-gradient(transparent,rgba(6,16,32,.58) 78px,rgba(6,16,32,.72) 50%,rgba(6,16,32,.88))}'
            'header .ll-foto-pin{position:absolute;z-index:1;left:50%;top:calc(38% + var(--puja)*.62);width:22px;height:22px;margin:-11px 0 0 -11px;border:2.5px solid #fff;border-radius:50%;box-shadow:0 0 0 1.5px rgba(0,0,0,.35),0 2px 8px rgba(0,0,0,.45),inset 0 0 0 1.5px rgba(0,0,0,.25)}'
            # Per sota de 650 px d'alt no queda foto lliure entre el nom i la xifra: la rodona es retalla del tot. Amb svh i no amb
            # max-height, que la faria sortir de cop damunt del text quan el navegador amaga les barres
            'header .ll-foto-pin{clip-path:circle(clamp(0px,calc((100svh - var(--pin-min,650px))*100),40px))}'
            '@media (max-width:374px){header .ll-foto-pin{--pin-min:675px}header .ll-foto-pin.sense-xifra{display:none}}'      # nom de la zona en dues línies; sense xifra, el text és més llarg
            'html.app-mobil header.cap-foto .ll-heroi{display:block;position:relative;z-index:2;color:#fff;padding:0 20px;text-align:left;text-shadow:0 1px 3px rgba(0,0,0,.5)}'
            '.ll-heroi .lh-pct{margin:0;font-size:clamp(3.6rem,19vw,4.8rem);font-weight:800;line-height:.95;letter-spacing:-.03em;font-variant-numeric:tabular-nums}'
            '.ll-heroi .lh-dos{display:flex;align-items:flex-end;gap:16px}'
            '.ll-heroi .lh-gx{margin:0 0 .1rem;padding-left:14px;border-left:2px solid rgba(255,255,255,.45);font-size:.86rem;line-height:1.3}.ll-heroi .lh-gx[hidden]{display:none}'
            '.ll-heroi .lh-gx b{display:block;font-size:1.75rem;line-height:1.1;font-weight:750;white-space:nowrap}.ll-heroi .lh-gx i{display:block;font-style:normal}'
            '@media (max-width:360px){.ll-heroi .lh-dos{gap:10px}.ll-heroi .lh-gx{padding-left:9px;font-size:.76rem}.ll-heroi .lh-gx b{font-size:1.4rem}}'
            '.ll-heroi .lh-pct small{font-size:.5em;font-weight:700;margin-left:.06em}'
            '.ll-heroi .lh-frase{margin:.35rem 0 0;font-size:1.32rem;font-weight:700;display:flex;align-items:center;gap:.5rem}'
            '.ll-heroi .lh-frase::before{content:"";flex:none;width:12px;height:12px;border-radius:50%;background:var(--c);box-shadow:0 0 0 2px #fff}'
            '.ll-heroi .lh-expl{margin:.2rem 0 0;font-size:.98rem;opacity:.92;text-align:justify;-webkit-hyphens:auto;hyphens:auto}'
            '.ll-heroi .lh-font{margin:.9rem 0 0;font-size:.8rem;opacity:.85;text-align:justify;-webkit-hyphens:auto;hyphens:auto;line-height:1.35}'
            '.ll-heroi .lh-baixa{display:inline-flex;align-items:center;gap:.45rem;margin-top:.9rem;min-height:44px;padding:0 1.1rem;border-radius:999px;background:rgba(255,255,255,.16);'
            'border:1px solid rgba(255,255,255,.38);color:#fff;font-weight:600;font-size:.95rem;text-decoration:none;text-shadow:none;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}'
            '.ll-heroi .lh-baixa svg{width:16px;height:16px}'
            'html.app-mobil header.cap-foto~main .ll-pag>.m-veredicte{display:none}'
            '}</style>')


def foto_cim(r, l, idd, c, pct, frase, a0, a1, cara):
    """(capçalera amb foto) el bloc que va dins del <header>, o '' si el cim encara no té foto."""
    g = (r.get('_fotos') or {}).get(idd)
    if not g or not g.get('data') or not os.path.exists(os.path.join(ARREL, 'dades', 'cims_foto', idd + '.webp')):
        return ''
    t, d = FOTO_T[l], g['data']
    font = '%s %s %s' % (t['font'], t['del'], data_llarga(d, l))
    if d != r['data']:
        font += ' (%s)' % f(t['vella'], data_curta(r['data'], l))
    font += marca_reserva(l, r['data'])
    # El gruix d'ara hi arriba amb llocs.js, alhora que a la caixa de sota
    gd = c.get('_gd')
    gx = '' if not c.get('_gx') else '<p class="lh-gx"%s><b>%s</b>%s<i>%s</i></p>' % (
        '' if gd else ' hidden', valor_gruix(cm_gruix(c)[-1], TGX[l]) if gd else '', e(TGX[l]['foto']), e(f(TGX[l]['migdia'], data_curta(gd['dia'], l))) if gd else '')
    pct_h = '–' if pct is None else '%d<small>\u00a0%%</small>' % pct
    # La foto és la imatge gran del mòbil (LCP) però va amb loading="lazy" perquè l'ordinador no la baixi (allà no es veu):
    # el preload només al mòbil vertical la demana des del principi, i la <img> la troba ja baixada. Sense fetchpriority:
    # amb prioritat alta competia amb l'estil i endarreria la primera pintada mig segon (FCP 1,8 → 2,3 s amb 4G lent).
    # Mentre arriba (uns 280 kB) es veu la prèvia, la mateixa foto en uns 30 kB; la bona s'hi posa a sobre amb una fosa.
    # Sense prèvia (o si el navegador no llegeix AVIF) la bona surt tan bon punt arriba.
    media = 'media="(max-width: 700px) and (orientation: portrait)"'
    bona, prev = 'dades/cims_foto/%s.webp?v=%s' % (idd, d), 'dades/cims_foto/%s_p.avif?v=%s' % (idd, d)
    amb_previa = os.path.exists(os.path.join(ARREL, 'dades', 'cims_foto', idd + '_p.avif'))
    baixa = '<link rel="preload" as="image" href="%s" %s>' % (bona, media)
    if amb_previa:
        baixa = '<link rel="preload" as="image" type="image/avif" href="%s" %s>' % (prev, media) + baixa
    foto_p = '<img src="%s" alt="" width="540" height="900" loading="lazy" decoding="async" onerror="this.remove()">' % prev if amb_previa else ''
    return ('%s%s<div class="ll-foto">%s<img class="lf-bona" src="%s" alt="%s" width="1080" height="1800" loading="lazy" decoding="async" fetchpriority="high" '
            'onload="this.parentNode.classList.add(\'ok\')"><i class="ll-foto-pin%s" aria-hidden="true"></i></div>'
            '<div class="ll-heroi" style="--c:%s"><div class="lh-dos"><p class="lh-pct">%s</p>%s</div><p class="lh-frase">%s</p><p class="lh-expl">%s</p><p class="lh-font">%s</p>'
            '<a class="lh-baixa" href="%scims/%s.html#neu">%s<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 6l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></a></div>\n') % (
        FOTO_CSS, baixa, foto_p, bona, e(f(t['alt'], c['nom'], data_llarga(d, l))), ' sense-xifra' if pct is None else '', color(pct), pct_h, gx, e(frase),
        e(T[l]['expl_tot_tapat'].format(data_llarga(r['data'], l), c['tapat']) if pct is None and c.get('tapat') else f(t['expl'], nf(a0, l), nf(a1, l), cara) + (t['local'] if c.get('local') is not None else '') + (T[l]['expl_tapat'].replace(' ', '. ', 1).format(c['tapat']) if c.get('tapat') else '')), e(font), pre(l), idd, e(t['mes']))


def explica_cim(r, l, c, cara, t=None):
    """D'on surt la xifra del cim, o que no se sap perquè els núvols ho tapaven («tapat»: % de l'entorn, llocs.py valor_cim)."""
    t, data, tapat = t or T[l], data_llarga(r['data'], l), c.get('tapat')
    if tapat and c['pct'] is None:
        return f(t['expl_tot_tapat'], data, tapat)
    a0 = c['franja_de']
    return (f(t['expl_cim'], nf(a0, l), nf(a0 + 100, l), cara, '' if c['local'] is None else t['expl_local'], data)
            + (t['expl_franja'] if a0 < 1000 + 100 * max(0, min(21, int((c['alt'] - 1000) // 100))) else '') + (f(t['expl_tapat'], tapat) if tapat else ''))


def xifra_cota(c, l, z, cara, t):
    """Cota de neu a la cara del lloc, o per què no se'n pot donar cap (cims i refugis)."""
    cota = c['cota_or_text']
    cota_v = nf(cota50(c['cota_or']), l) + '\u00a0m' if c['cota_or'] else '–'
    if c['cota_or']:
        cota_d = e(t['k_cota_lloc'])
    elif (cota or '').startswith('<'):      # tota la zona nevada, també a baix de tot (com a la portada)
        cota_v, cota_d = '<\u00a0%s\u00a0m' % nf(1000, l), e(t['k_cota_lloc'])
    elif cota == 'dades insuficients':
        cota_d = e({'ca': 'la imatge no veu prou terreny d\'aquests vessants', 'es': 'la imagen no ve suficiente terreno de estas vertientes', 'en': 'the image does not show enough of these slopes'}[l])
    elif 'fiable' in (cota or '') or (c.get('franja') or 0) >= 50:
        # Alguna franja sí que passa del 50 %, però la corba no (scripts/actualitza_neu.py, cota_buida)
        cota_d = e({'ca': 'a la zona {0} només passa del 50\u00a0% en algunes franges: no es pot calcular una cota fiable',
                    'es': 'en la zona {0} solo pasa del 50\u00a0% en algunas franjas: no se puede calcular una cota fiable',
                    'en': 'in the {0} zone only some bands exceed 50\u00a0%: no reliable snow line can be computed'}[l].format(z))
    else:
        cota_d = e({'ca': 'el % nevat no arriba al 50\u00a0%', 'es': 'el % nevado no llega al 50\u00a0%', 'en': 'less than 50\u00a0% is snow-covered'}[l]) + ' · ' + e(f(t['k_cota_d'], z))
    return xifra(f(t['k_cota'], cara), cota_v, cota_d)


def franja_normal(h, t):
    """«Normal» amb un 81 % quan la mitjana és el 52 % només s'entén si es diu fins on arriba el normal (el terç central)."""
    if h['judici'] != 'normal' or not h['terc'] or h['mitjana'] / 2 < h['avui'] < h['mitjana'] * 1.5:
        return ''
    return f(t['k_hab_franja'], h['terc'][0], h['terc'][1])


def xifra_habitual(t, h, pct, a0, cara, data, l):
    """Com va respecte a l'habitual (cims i refugis). Si la xifra d'avui és la del veredicte (mateixa franja i cara), no es repeteix;
    si no ho és, s'ha de dir quina es compara."""
    if h['avui'] == pct:
        det = f(t['k_hab_curt'], h['mitjana'], anys_txt(h, l))
    else:
        det = f(t['k_hab_d'], nf(a0, l), nf(a0 + 100, l), cara, h['avui'], h['mitjana'], anys_txt(h, l), data_el(data, l))
    return xifra(t['k_hab'], t['hab_curt'][h['judici']], e(det + franja_normal(h, t)))


def sub_net(sub):
    """Subtítol de la capçalera: el guionet del nom de la zona («Ter - Freser») no pot començar línia al mòbil."""
    return sub.replace(' - ', '\u00a0- ')


def pagina_cim(P, r, l, idd, c):
    t = T[l]
    data = r['data']
    orr = t['or'][c['or']]
    cara = f(t['or_cara'], orr)
    i = max(0, min(21, int((c['alt'] - 1000) // 100)))
    a0 = c.get('franja_de', 1000 + 100 * i)      # la franja d'on surt la xifra: si la del cim no té dades, la de sota (llocs.py)
    a1 = a0 + 100
    z = zona_nom(c['zona'], l)
    pct = c['pct']
    fr = t['fr_tapat'] if pct is None and c.get('tapat') else '–' if pct is None else t['fr_quasi'] if 1 <= pct < 15 else t['fr'][classe(pct)]
    expl = [explica_cim(r, l, c, cara)]
    h = c['habitual']
    ks = []
    if c.get('ratlla') and c['cim'] in (None, 'sense'):      # a la ratlla, un píxel transparent pot ser fora de l'àrea
        ks.append(xifra(t['k_cim'], '–', e(t['k_ratlla'])))
    else:
        ks.append(xifra(t['k_cim'], t['estat'].get(c['cim'], '–'), e(t['k_cim_d'])))
    ks.append(xifra_cota(c, l, z, cara, t))
    if h:
        ks.append(xifra_habitual(t, h, pct, a0, cara, data, l))
    h2 = fa(t['q_cim'], c['nom'])
    peu_g = f(t['g_temp_peu'], nf(a0, l), nf(a1, l), ', ' + cara, anys_txt(h, l))
    cos = ('<section class="dades ll-pag" id="neu">\n  %s\n  <div class="ll-cap"><h2>%s %s</h2><button type="button" class="m-comparteix m-raco" id="ll-raco" hidden aria-pressed="false"></button></div>\n  %s\n  %s<div class="estat" data-xifres>%s</div>\n  %s'
           '  <div class="grafics">\n    <div class="grafic"><h3>%s</h3><div class="m-mapa-lloc espera" id="ll-mapa"></div>%s<p class="peu">%s</p><p class="g-fonts" data-fonts="s2 icgc"></p></div>\n'
           '    <div class="grafic"><h3>%s</h3>%s<details class="plec"><summary>%s</summary><p class="peu">%s</p></details><p class="g-fonts" data-fonts="s2 icgc"></p></div>\n  </div>\n  %s\n'
           '  <details class="fd-com"><summary>%s</summary>%s</details>\n</section>\n\n'
           '<section class="dades" id="altres" data-nosnippet>\n  <h2>%s</h2>\n  <p class="peu">%s</p>\n  %s\n  <h3 class="m-h3">%s</h3>\n  %s\n  <p class="peu">%s <a href="%smuntanya.html#tria">%s</a></p>\n</section>') % (
        molla(l, 'cims', c['nom']), e(h2), beta(l), veredicte(pct, fr, expl), xifra_gruix(dict(c, _id=idd), l, 'cim') + sortir(l, idd), endreca(ks), postal_peca(r, l, c['lat'], c['lon'], c['nom']) + vista_cim(r, l, idd, c),
        e(t['g_mapa']), llegenda_neu(l, marca_fora(l, c['lat'] - .0135, c['lon'] - .0185, c['lat'] + .0135, c['lon'] + .0185)), e((f(t['g_mapa_tapat'], c['tapat']) if c.get('tapat') else '') + f(t['g_mapa_peu_cim'], data_curta(data, l))), e(t['g_temp']), grafic_temporada(c['corba'], l, data, h), e(t['llegir']), e(peu_g),
        botons(l, idd, c['lat'], c['lon'], botons_rutes(r, l, idd)), e(t['com']), ''.join('<p>%s</p>' % x for x in t['com_cim']),
        e(t['altres_cims']), e(TR[l]['prop']), links_llista(r, l, 'cims', idd), e(t['altres_est']), links_llista(r, l, 'estacions', None, c), peu_allaus(l, r), pre(l), e(t['mapa_tot']))
    url = URL + cami(l, 'cims', idd)
    ld = {'@context': 'https://schema.org', '@graph': [
        {'@type': 'Mountain', 'name': c['nom'], 'url': url, 'geo': {'@type': 'GeoCoordinates', 'latitude': c['lat'], 'longitude': c['lon'], 'elevation': c['alt']},
         'containedInPlace': {'@type': 'Place', 'name': {'ca': 'Pirineu', 'es': 'Pirineo', 'en': 'Pyrenees'}[l]}},
        {'@type': 'WebPage', 'name': fa(text_gruix(c, l, 'title_cim', t['title_cim']), c['nom'], nf(c['alt'], l)), 'url': url, 'inLanguage': l, 'dateModified': r['generat'][:10],
         'about': {'@type': 'Mountain', 'name': c['nom']}, 'isPartOf': {'@type': 'WebSite', 'name': SITE[l], 'url': URL + pre(l)}},
        jsonld_breadcrumb(l, 'cims', c['nom'], url)]}
    html = pagina(P, l, 'cims', idd, fa(text_gruix(c, l, 'title_cim', t['title_cim']), c['nom'], nf(c['alt'], l)),
                  fa(text_gruix(c, l, 'desc_cim', t['desc_cim'] if c['cota_or'] else t['desc_cim'].replace(t['desc_treu'], '')), c['nom'], nf(c['alt'], l), data_llarga(data, l), cara),
                  c['nom'], sub_net(f(t['sub_cim'], nf(c['alt'], l), z)), t['tec'], cos, ld,
                  dict({'tipus': 'cim', 'id': idd, 'nom': c['nom'], 'pct': pct, 'data': data, 'lat': c['lat'], 'lon': c['lon']}, **dades_gruix(r, c, l, 'cim')))
    heroi = foto_cim(r, l, idd, c, pct, fr, a0, a1, cara)
    if heroi:
        html = html.replace('<header>', '<header class="cap-foto">', 1).replace('</header>', heroi + '</header>', 1)
    return html


# =============================== REFUGI ===============================
# Les mateixes peces que un cim: aquí només hi ha els textos que canvien (la resta surt de T)
TF = {
    'ca': {'or_cara': 'vessants {0}', 'title': 'Hi ha neu {0}? Gruix i mapa de neu', 'desc': 'Hi ha neu {0} ({1}\u00a0m)? {P} de terreny nevat (satèl·lit, {2}).¦ Gruix estimat amb les estacions, mapa i altres anys.', 'desc_ns': 'Hi ha neu {0} ({1}\u00a0m)? No se sap: els núvols ho tapaven a la imatge del satèl·lit ({2}).¦ Gruix estimat amb les estacions i altres anys.',
           'q': 'Hi ha neu {0}?', 'expl_cim': 'Imatge Sentinel-2 del {4}. Part del terreny amb neu a la zona entre {0} i {1}\u00a0m als {2}{3}.', 'expl_local': '',
           'expl_mitjana': 'Imatge Sentinel-2 del {4}. Mitjana entre el terreny nevat de la zona a {0}–{1}\u00a0m, {2} ({5}\u00a0%), i el dels 500\u00a0m del voltant del refugi ({6}\u00a0%).',
           'expl_nomes_local': 'Imatge Sentinel-2 del {0}. Part del terreny amb neu als 500\u00a0m del voltant del refugi.',
           'expl_franja': ' A l\'altitud del refugi no hi ha dades d\'aquests vessants: és la franja més alta que en té.', 'expl_tapat': ' Al voltant del refugi (500\u00a0m) no se sap: els núvols en tapaven el {0}\u00a0%.',
           'expl_tot_tapat': "Els núvols tapaven el {1}\u00a0% de l'entorn del refugi i el terreny de la mateixa altitud i orientació de la zona a la imatge Sentinel-2 del {0}: no es pot dir si hi ha neu.",
           'k_punt': 'Al refugi', 'k_punt_d': 'el que hi veia el satèl·lit {0}', 'k_cota': 'Cota de neu als {0}', 'k_cota_lloc': 'a tota la zona',
           'bosc': 'Un {0}\u00a0% del voltant és bosc dens: sota els arbres hi pot haver neu que el satèl·lit no veu.',
           'fr_bosc': ['No s\'hi veu neu', 'Gairebé no s\'hi veu neu'], 'nuvol_part': 'Els núvols tapaven el {0}\u00a0% dels 500\u00a0m del voltant: la xifra és de la part que es veia.',
           'g_mapa_peu': 'En blau, la neu detectada el {0}. El cercle marca els 500\u00a0m al voltant del refugi.',
           'b_web': 'Web del refugi', 'b_web_d': 'dies d\'obertura, reserves i accessos: a l\'hivern alguns només obren certs dies', 'b_tur': 'Fitxa turística del refugi', 'b_tur_d': 'contacte i informació general; assegura\'t abans que sigui obert', 'b_met': 'Predicció del Meteocat', 'b_met_d': 'el temps previst en aquest refugi',
           'com': ['<b>La xifra.</b> La mateixa que la fitxa del lloc a «A la muntanya»: la mitjana entre el % de terreny nevat a la zona a l\'altitud del refugi i a l\'orientació de referència (perfil de la zona, Sentinel-2) i la neu que es veu en un radi de 500\u00a0m del refugi. El que tapen els núvols no compta; si en tapen més de la meitat, només val el perfil de la zona.',
                   '<b>Al refugi.</b> Els 3 × 3 píxels de 20\u00a0m que envolten el refugi: neu si gairebé la meitat són neu, clapes si n\'hi ha prou entre neu i clapes, núvol si estan tapats.',
                   None, '<b>El refugi.</b> Nom, posició i altitud d\'OpenStreetMap (© col·laboradors d\'OpenStreetMap, ODbL). La pàgina no diu si és obert ni si el camí és practicable: pregunta-ho al guarda.']},
    'es': {'or_cara': 'vertientes {0}', 'title': '¿Hay nieve {0}? Espesor y mapa de nieve', 'desc': '¿Hay nieve {0} ({1}\u00a0m)? {P} de terreno nevado (satélite, {2}).¦ Espesor estimado con las estaciones, mapa y otros años.', 'desc_ns': '¿Hay nieve {0} ({1}\u00a0m)? No se sabe: las nubes lo tapaban en la imagen del satélite ({2}).¦ Espesor estimado con las estaciones y otros años.',
           'q': '¿Hay nieve {0}?', 'expl_cim': 'Imagen Sentinel-2 del {4}. Parte del terreno con nieve en la zona entre {0} y {1}\u00a0m en las {2}{3}.', 'expl_local': '',
           'expl_mitjana': 'Imagen Sentinel-2 del {4}. Media entre el terreno nevado de la zona a {0}–{1}\u00a0m, {2} ({5}\u00a0%), y el de los 500\u00a0m alrededor del refugio ({6}\u00a0%).',
           'expl_nomes_local': 'Imagen Sentinel-2 del {0}. Parte del terreno con nieve en los 500\u00a0m alrededor del refugio.',
           'expl_franja': ' A la altitud del refugio no hay datos de estas vertientes: es la franja más alta que los tiene.', 'expl_tapat': ' Alrededor del refugio (500\u00a0m) no se sabe: las nubes tapaban el {0}\u00a0%.',
           'expl_tot_tapat': 'Las nubes tapaban el {1}\u00a0% del entorno del refugio y el terreno de la misma altitud y orientación de la zona en la imagen Sentinel-2 del {0}: no se puede decir si hay nieve.',
           'k_punt': 'En el refugio', 'k_punt_d': 'lo que veía allí el satélite {0}', 'k_cota': 'Cota de nieve en las {0}', 'k_cota_lloc': 'en toda la zona',
           'bosc': 'Un {0}\u00a0% del entorno es bosque denso: bajo los árboles puede haber nieve que el satélite no ve.',
           'fr_bosc': ['No se ve nieve', 'Casi no se ve nieve'], 'nuvol_part': 'Las nubes tapaban el {0}\u00a0% de los 500\u00a0m de alrededor: la cifra es de la parte que se veía.',
           'g_mapa_peu': 'En azul, la nieve detectada el {0}. El círculo marca los 500\u00a0m alrededor del refugio.',
           'b_web': 'Web del refugio', 'b_web_d': 'días de apertura, reservas y accesos: en invierno algunos solo abren ciertos días', 'b_tur': 'Ficha turística del refugio', 'b_tur_d': 'contacto e información general; asegúrate antes de que esté abierto', 'b_met': 'Predicción del Meteocat', 'b_met_d': 'el tiempo previsto en este refugio',
           'com': ['<b>La cifra.</b> La misma que la ficha del lugar en «En la montaña»: la media entre el % de terreno nevado en la zona a la altitud del refugio y en la orientación de referencia (perfil de la zona, Sentinel-2) y la nieve que se ve en un radio de 500\u00a0m del refugio. Lo que tapan las nubes no cuenta; si tapan más de la mitad, solo vale el perfil de la zona.',
                   '<b>En el refugio.</b> Los 3 × 3 píxeles de 20\u00a0m que rodean el refugio: nieve si casi la mitad son nieve, manchas si hay suficientes entre nieve y manchas, nube si están tapados.',
                   None, '<b>El refugio.</b> Nombre, posición y altitud de OpenStreetMap (© colaboradores de OpenStreetMap, ODbL). La página no dice si está abierto ni si el camino es practicable: pregúntalo al guarda.']},
    'en': {'or_cara': '{0}-facing slopes', 'title': 'Is there snow {0}? Snow depth and map', 'desc': 'Is there snow {0} ({1}\u00a0m)? {P} snow-covered (satellite, {2}).¦ Depth estimated from weather stations, map and other years.', 'desc_ns': 'Is there snow {0} ({1}\u00a0m)? Unknown: clouds hid it in the satellite image ({2}).¦ Depth estimated from weather stations and other years.',
           'q': 'Is there snow {0}?', 'expl_cim': 'Sentinel-2 image of {4}. Share of the ground under snow in the zone between {0} and {1}\u00a0m on {2}{3}.', 'expl_local': '',
           'expl_mitjana': 'Sentinel-2 image of {4}. Mean of the snow-covered ground in the zone at {0}–{1}\u00a0m, {2} ({5}\u00a0%), and within 500\u00a0m of the hut ({6}\u00a0%).',
           'expl_nomes_local': 'Sentinel-2 image of {0}. Share of the ground under snow within 500\u00a0m of the hut.',
           'expl_franja': ' There are no data for these slopes at the altitude of the hut: this is the highest band that has any.', 'expl_tapat': ' Around the hut (500\u00a0m) it is unknown: clouds hid {0}\u00a0% of it.',
           'expl_tot_tapat': 'Clouds hid {1}\u00a0% of the hut\'s surroundings and the ground at the same altitude and aspect in the zone in the Sentinel-2 image of {0}, so we cannot tell whether there is snow.',
           'k_punt': 'At the hut', 'k_punt_d': 'what the satellite saw there {0}', 'k_cota': 'Snow line on {0}', 'k_cota_lloc': 'across the zone',
           'bosc': '{0}\u00a0% of the surroundings is dense forest: there may be snow under the trees that the satellite cannot see.',
           'fr_bosc': ['No snow visible', 'Almost no snow visible'], 'nuvol_part': 'Clouds hid {0}\u00a0% of the 500\u00a0m around the hut: the figure is for the part that was visible.',
           'g_mapa_peu': 'In blue, snow detected on {0}. The circle marks 500\u00a0m around the hut.',
           'b_web': 'Hut website', 'b_web_d': 'opening days, bookings and access: in winter some open only on certain days', 'b_tur': 'Tourism page for the hut', 'b_tur_d': 'contact details and general information: check that it is open', 'b_met': 'Meteocat forecast', 'b_met_d': 'the weather forecast for this hut',
           'com': ['<b>The figure.</b> The same as the place card in “In the mountains”: the mean of the % of snow-covered ground in the zone at the altitude of the hut and the reference aspect (zone profile, Sentinel-2) and the snow seen within 500\u00a0m of the hut. Ground hidden by clouds does not count; if they hide more than half, only the zone profile is used.',
                   '<b>At the hut.</b> The 3 × 3 pixels of 20\u00a0m around the hut: snow if almost half are snow, patches if there are enough snow and patch pixels, cloud if they are hidden.',
                   None, '<b>The hut.</b> Name, position and altitude from OpenStreetMap (© OpenStreetMap contributors, ODbL). This page does not say whether the hut is open or the path is passable: ask the warden.']},
}


def explica_refugi(r, l, c, cara, t):
    """D'on surt la xifra del refugi. És una mitjana de dues coses, i es diuen totes dues: sovint no s'assemblen gens."""
    data, a0, pf, loc = data_llarga(r['data'], l), c['franja_de'], c['franja'], c['local']
    if c['pct'] is None and c.get('tapat'):
        return f(t['expl_tot_tapat'], data, c['tapat'])
    if pf is None and loc is not None:
        return f(t['expl_nomes_local'], data)
    a = [nf(a0, l), nf(a0 + 100, l), cara, '', data]
    return (f(t['expl_cim'], *a) if loc is None else f(t['expl_mitjana'], *a, nf(math.floor(pf + 0.5), l), nf(loc, l))) + (      # 74,5 fa 75, com a «Respecte a l'habitual»
        t['expl_franja'] if a0 < 1000 + 100 * max(0, min(21, int((c['alt'] - 1000) // 100))) else '')


# Accés d'hivern als refugis on canvia el que cal caminar (webs dels refugis i FEEC, consultats el 30 de desembre del 2026)
NOTA_REF = {
    'malniu': {
        'ca': '<b>L\'accés.</b> La pista de Meranges només és oberta els dies que obre el refugi, i cal dur cadenes. Els altres dies són 2\u00a0h a peu des de Meranges.',
        'es': '<b>El acceso.</b> La pista de Meranges solo está abierta los días que abre el refugio, y hay que llevar cadenas. Los demás días son 2\u00a0h a pie desde Meranges.',
        'en': '<b>Getting there.</b> The track from Meranges is only open on the days the hut opens, and you must carry snow chains. On other days it is a 2\u00a0h walk from Meranges.'},
    'mallafre': {
        'ca': '<b>L\'accés.</b> De l\'1 de desembre a Setmana Santa l\'accés a l\'aparcament de Prat de Pierró és tancat: des d\'Espot són 1\u00a0h 45\u00a0min a peu, o taxi 4x4 quan el temps ho permet.',
        'es': '<b>El acceso.</b> Del 1 de diciembre a Semana Santa el acceso al aparcamiento de Prat de Pierró está cerrado: desde Espot son 1\u00a0h 45\u00a0min a pie, o taxi 4x4 cuando el tiempo lo permite.',
        'en': '<b>Getting there.</b> From 1 December to Easter the access to the Prat de Pierró car park is closed: it is a 1\u00a0h 45\u00a0min walk from Espot, or a 4x4 taxi when the weather allows.'},
    'amitges': {
        'ca': '<b>L\'accés.</b> De l\'1 de desembre a Setmana Santa no es pot pujar amb cotxe a l\'aparcament de Prat de Pierró: el cotxe es queda a Espot i només hi pugen taxis i vehicles autoritzats.',
        'es': '<b>El acceso.</b> Del 1 de diciembre a Semana Santa no se puede subir en coche al aparcamiento de Prat de Pierró: el coche se queda en Espot y solo suben taxis y vehículos autorizados.',
        'en': '<b>Getting there.</b> From 1 December to Easter you cannot drive up to the Prat de Pierró car park: leave the car in Espot; only taxis and authorised vehicles go up.'},
}
# Refugis sense web propi que funcioni: l'enllaç és d'una oficina de turisme o d'un ajuntament, i el botó ho diu
WEB_TURISME = ('montferrercastellbo.cat', 'cerdanya.org', 'turisme.pallarssobira.cat', 'catalunya.com', 'visitvaldaran.com')
BOSC_DENS = 50      # %: amb la meitat del voltant sota els arbres, «sense neu» afirmaria més del que veu el satèl·lit


def al_refugi(nom, l):
    """«al refugi de Colomèrs», «en el refugio de Colomèrs», «at Refugi de Colomèrs»: el nom dins d'una pregunta."""
    if l == 'en':
        return 'at ' + nom
    if nom.startswith('Refugi '):
        return 'al r' + nom[1:] if l == 'ca' else 'en el refugio ' + re.sub(r"^d'", 'de ', nom[7:])
    if nom.startswith('Cal '):
        return ('a ' if l == 'ca' else 'en ') + nom
    if l == 'es':
        return 'en ' + nom
    return 'a la ' + nom[3:] if nom.startswith('La ') else 'a la ' + nom


def pagina_refugi(P, r, l, idd, c):
    t = dict(T[l], **TF[l])
    data, h, pct, nom = r['data'], c['habitual'], c['pct'], c['nom']
    cara, z = f(t['or_cara'], t['or'][c['or']]), zona_nom(c['zona'], l)
    a0 = c['franja_de']
    fr = t['fr_tapat'] if pct is None and c.get('tapat') else '–' if pct is None else t['fr_quasi'] if 1 <= pct < 15 else t['fr'][classe(pct)]
    sota = c['bosc'] >= BOSC_DENS
    if sota and pct is not None and pct < 15:
        fr = t['fr_bosc'][1 if pct else 0]
    # Primer el que canvia la lectura de la xifra (núvols, bosc); després, com es calcula
    avis = []
    if c.get('tapat') and pct is not None:
        avis.append(f(t['expl_tapat'], c['tapat']).strip())
    elif c.get('nuvol'):
        avis.append(f(t['nuvol_part'], c['nuvol']))
    if c['bosc'] >= 10:
        avis.append(f(t['bosc'], c['bosc']))
    # Dos paràgrafs: al mòbil comu.js plega el segon, i els avisos i la data de la imatge s'han de veure sempre
    img, _, com_es_fa = explica_refugi(r, l, c, cara, t).partition('. ')
    expl = [e(' '.join(avis + [img + ('.' if com_es_fa else '')]))] + ([e(com_es_fa)] if com_es_fa else [])
    ks = [xifra(t['k_punt'], t['fr_bosc'][0] if sota and c['cim'] == 'sense' else t['estat'].get(c['cim'], '–'), e(f(t['k_punt_d'], data_el(data, l)))), xifra_cota(c, l, z, cara, t)]
    if h:
        ks.append(xifra_habitual(t, h, pct, a0, cara, data, l))
    peu_g = f(t['g_temp_peu'], nf(a0, l), nf(a0 + 100, l), ', ' + cara, anys_txt(h, l))
    boto = '<a class="v3d-obre%s" href="%s" target="_blank" rel="noopener">%s →<small>%s</small></a>'
    turisme = re.sub(r'^https?://(?:www\.)?([^/]+).*$', r'\1', c.get('web') or '') in WEB_TURISME
    extra = (boto % ('', 'https://www.meteo.cat/prediccio/pirineu/refugis/' + e(c['meteocat']), e(t['b_met']), e(t['b_met_d'])) if c.get('meteocat') else '') + (
        boto % (' b-web', e(c['web']), *(e(t[k]) for k in (('b_tur', 'b_tur_d') if turisme else ('b_web', 'b_web_d')))) if c.get('web') else '')
    com = t['com'][:2] + [T[l]['com_cim'][2]] + t['com'][3:]
    lloc = al_refugi(nom, l)
    cos = ('<section class="dades ll-pag" id="neu">\n  %s\n  <div class="ll-cap"><h2>%s %s</h2><button type="button" class="m-comparteix m-raco" id="ll-raco" hidden aria-pressed="false"></button></div>\n  %s\n  %s<div class="estat" data-xifres>%s</div>\n  %s'
           '  <div class="grafics">\n    <div class="grafic"><h3>%s</h3><div class="m-mapa-lloc espera" id="ll-mapa"></div>%s<p class="peu">%s</p><p class="g-fonts" data-fonts="s2 icgc osm"></p></div>\n'
           '    <div class="grafic"><h3>%s</h3>%s<details class="plec"><summary>%s</summary><p class="peu">%s</p></details><p class="g-fonts" data-fonts="s2 icgc"></p></div>\n  </div>\n  %s\n'
           '  <details class="fd-com"><summary>%s</summary>%s</details>\n</section>\n\n'
           '<section class="dades" id="altres" data-nosnippet>\n  <h2>%s</h2>\n  <p class="peu">%s</p>\n  %s\n  <p class="peu">%s <a href="%smuntanya.html#tria">%s</a></p>\n</section>') % (
        molla(l, 'refugis', nom), e(f(t['q'], lloc)), beta(l), veredicte(pct, fr, expl), xifra_gruix(c, l, 'refugi') + sortir(l, 'ref-' + idd), endreca(ks),
        ('<p class="rt-avis">%s</p>\n  ' % NOTA_REF[idd][l] if idd in NOTA_REF else '') + postal_peca(r, l, c['lat'], c['lon'], nom),
        e(t['g_mapa']), llegenda_neu(l), e(f(t['g_mapa_peu'], data_curta(data, l))), e(t['g_temp']), grafic_temporada(c['corba'], l, data, h), e(t['llegir']), e(peu_g),
        botons(l, 'ref-' + idd, c['lat'], c['lon'], extra), e(T[l]['com']), ''.join('<p>%s</p>' % x for x in com),
        e(t['altres_ref']), e(TR[l]['prop']), links_llista(r, l, 'refugis', idd), peu_allaus(l, r), pre(l), e(t['mapa_tot']))
    url, titol = URL + cami(l, 'refugis', idd), f(t['title'], lloc)
    qui = {'@type': 'LodgingBusiness', 'name': nom, 'mainEntityOfPage': url, 'geo': {'@type': 'GeoCoordinates', 'latitude': c['lat'], 'longitude': c['lon'], 'elevation': c['alt']}}
    if c.get('web'):        # url és el web del refugi, no aquesta pàgina
        qui['sameAs' if turisme else 'url'] = c['web']
    ld = {'@context': 'https://schema.org', '@graph': [
        {'@type': 'WebPage', 'name': titol, 'url': url, 'inLanguage': l, 'dateModified': r['generat'][:10], 'about': qui,
         'isPartOf': {'@type': 'WebSite', 'name': SITE[l], 'url': URL + pre(l)}},
        jsonld_breadcrumb(l, 'refugis', nom, url)]}
    return pagina(P, l, 'refugis', idd, titol, descripcio(c, l, t, 'refugi', lloc, nf(c['alt'], l), data_curta(data, l)), nom, f(t['sub_cim'], nf(c['alt'], l), z), t['tec'], cos, ld,
                  dict({'tipus': 'refugi', 'id': 'ref-' + idd, 'nom': nom, 'pct': pct, 'data': data, 'lat': c['lat'], 'lon': c['lon'], 'alt': c['alt']}, **dades_gruix(r, c, l, 'refugi')))


# =============================== ESTACIÓ ===============================
# Dades publicades per cada estació (temporada 2025-26): cota mínima, cota màxima, km, nombre de pistes, web.
# Fonts: dossier de la neu 2025-26 d'Ara Lleida (estacions de Lleida), manual de vendes d'hivern 2025 de FGC Turisme
# (La Molina, Vall de Núria, Vallter, Espot, Port Ainé, Boí Taüll) i spain.info (Masella). Repassades el 30-12-2026 per a la
# temporada 2026-27 a les fitxes tècniques de les webs: Vallter (12 km i 13 pistes), Espot, Port Ainé, La Molina i Masella; les altres són les de 2025-26.
# None = no publicat o no fiable (Tavascan: la temporada 2025-26 només va obrir per a nòrdic; Lles: la cota màxima
# publicada és la de les raquetes). Les pistes d'OSM no sempre hi són totes: per això la cota de la capçalera surt d'aquí.
OFICIAL = {
    'baqueira': (1500, 2610, 169, 127, 'https://www.baqueira.es/'),
    'boi-taull': (2040, 2751, 45, 43, 'https://www.boitaull.cat/'),
    'espot': (1500, 2500, 25, 22, 'https://www.espotesqui.cat/'),
    'port-aine': (1650, 2440, 26.7, 25, 'https://www.portaine.cat/'),
    'tavascan': (None, None, None, None, None),
    'aransa': (1890, 2335, 31, None, 'https://www.aransaesqui.cat/'),
    'tuixent': (1830, 2150, 21, None, 'https://www.tuixent-lavansa.com/'),
    'sant-joan-erm': (1690, 2150, 42, None, 'https://santjoandelerm.org/'),
    'port-comte': (1700, 2400, 50, 38, 'https://www.portdelcomte.net/'),
    'lles': (None, None, 25, None, 'https://www.lles.net/'),
    'masella': (1600, 2535, 74, None, 'https://www.masella.com/'),
    'la-molina': (1667, 2537, 71, 66, 'https://www.lamolina.cat/'),
    'nuria': (1964, 2252, 7.6, 11, 'https://www.valldenuria.cat/'),
    'vallter': (2000, 2535, 12, 13, 'https://www.vallter.cat/'),
}


# Avisos d'estat de l'estació que el satèl·lit no pot saber. Tavascan: telecadira aturat des del març del 2025
# (nevasport.com, 31-8-2026); el 26-12-2026 només va obrir l'esquí nòrdic, i el telecadira i les pistes de baixada continuaven tancats fins al
# traspàs a FGC (segre.com i viurealspirineus.cat, 27-12-2026; sense data de reobertura). Revisar cada temporada.
NOTA_EST = {
    'tavascan': {'ca': "L'esquí alpí de Tavascan és tancat des del març del 2025 i el 30 de desembre del 2026 encara no tenia data de reobertura; des del dia 26 només hi ha obert l'esquí nòrdic. La xifra i el mapa són de les pistes de baixada.",
                 'es': 'El esquí alpino de Tavascan está cerrado desde marzo de 2025 y el 30 de diciembre de 2026 aún no tenía fecha de reapertura; desde el día 26 solo está abierto el esquí nórdico. La cifra y el mapa son de las pistas de descenso.',
                 'en': 'Alpine skiing at Tavascan has been closed since March 2025 and still had no reopening date on 30 December 2026; since the 26th only the cross-country trails have been open. The figure and the map are for the downhill pistes.'},
}

# Aransa: OpenStreetMap només té un tros dels circuits (scripts/llocs.py, SENSE_PISTES); canvia aquestes frases de SENSE
SENSE_TROS = {
    'aransa': {
        'ca': {'fr': 'Sense xifra: circuits gairebé sense mapar', 'com_of': "<b>Les dades de l'estació.</b> Les cotes i els quilòmetres de circuits són els del dossier de la neu d'Ara Lleida (temporada 2025-26).", 'expl': "OpenStreetMap només té dibuixats uns 2,5 dels 31\u00a0km de circuits de {0}, i amb un tros tan petit no podem dir quina part de l'estació té neu. El mapa mostra la neu de l'última imatge Sentinel-2 ({1}) al voltant de la base de l'estació.",
               'desc': "Hi ha neu a {0}? El mapa de neu del Sentinel-2 al voltant de l'estació ({1}). OpenStreetMap només té una petita part dels circuits i no en donem cap percentatge."},
        'es': {'fr': 'Sin cifra: circuitos casi sin mapear', 'com_of': '<b>Los datos de la estación.</b> Las cotas y los kilómetros de circuitos son los del dosier de la nieve de Ara Lleida (temporada 2025-26).', 'expl': 'OpenStreetMap solo tiene dibujados unos 2,5 de los 31\u00a0km de circuitos de {0}, y con un tramo tan pequeño no podemos decir qué parte de la estación tiene nieve. El mapa muestra la nieve de la última imagen Sentinel-2 ({1}) alrededor de la base de la estación.',
               'desc': '¿Hay nieve en {0}? El mapa de nieve del Sentinel-2 alrededor de la estación ({1}). OpenStreetMap solo tiene una pequeña parte de los circuitos y no damos ningún porcentaje.'},
        'en': {'fr': 'No figure: trails barely mapped', 'com_of': '<b>Resort figures.</b> The altitudes and the kilometres of trails are those in the Ara Lleida snow press kit (2025-26 season).', 'expl': 'OpenStreetMap only has about 2.5 of the 31\u00a0km of trails at {0}, too small a stretch to say what share of the resort has snow. The map shows the snow in the latest Sentinel-2 image ({1}) around the resort base.',
               'desc': 'Is there snow at {0}? The Sentinel-2 snow map around the resort ({1}). OpenStreetMap only has a small part of its trails, so we give no percentage.'},
    },
}

# Estació sense els circuits a OpenStreetMap (scripts/llocs.py, SENSE_PISTES): cap %, i es diu per què
SENSE = {
    'ca': {'fr': 'Sense xifra: circuits no mapats', 'expl': "OpenStreetMap no té dibuixats els circuits de {0}, i sense el traçat no podem dir quina part té neu. El mapa mostra la neu de l'última imatge Sentinel-2 ({1}) al voltant de la base de l'estació.",
           'avis': 'Per esquiar, mira el {0}.', 'desc': "Hi ha neu a {0}? El mapa de neu del Sentinel-2 al voltant de l'estació ({1}). Els circuits no són a OpenStreetMap i no en donem cap percentatge.",
           'mapa': 'En blau, la neu detectada el {0}.', 'title': 'Hi ha neu a {0}? Mapa del satèl·lit',
           'com_of': "<b>Les dades de l'estació.</b> Els quilòmetres de circuits són els del dossier de la neu d'Ara Lleida (temporada 2025-26)."},
    'es': {'fr': 'Sin cifra: circuitos no mapeados', 'expl': 'OpenStreetMap no tiene dibujados los circuitos de {0}, y sin el trazado no podemos decir qué parte tiene nieve. El mapa muestra la nieve de la última imagen Sentinel-2 ({1}) alrededor de la base de la estación.',
           'avis': 'Para esquiar, mira el {0}.', 'desc': '¿Hay nieve en {0}? El mapa de nieve del Sentinel-2 alrededor de la estación ({1}). Los circuitos no están en OpenStreetMap y no damos ningún porcentaje.',
           'mapa': 'En azul, la nieve detectada el {0}.', 'title': '¿Hay nieve en {0}? Mapa del satélite',
           'com_of': '<b>Los datos de la estación.</b> Los kilómetros de circuitos son los del dosier de la nieve de Ara Lleida (temporada 2025-26).'},
    'en': {'fr': 'No figure: trails not mapped', 'expl': 'OpenStreetMap does not have the trails at {0}, and without their layout we cannot say what share has snow. The map shows the snow in the latest Sentinel-2 image ({1}) around the resort base.',
           'avis': 'Before skiing, check the {0}.', 'desc': 'Is there snow at {0}? The Sentinel-2 snow map around the resort ({1}). Its trails are not on OpenStreetMap, so we give no percentage.',
           'mapa': 'In blue, snow detected on {0}.', 'title': 'Is there snow at {0}? Satellite map',
           'com_of': '<b>Resort figures.</b> The kilometres of trails are those in the Ara Lleida snow press kit (2025-26 season).'},
}


def nf1(x, l):
    """Quilòmetres: enter si ho és, si no amb un decimal (coma en ca/es)."""
    if float(x).is_integer():
        return nf(x, l)
    v = '%.1f' % x
    return v.replace('.', ',') if l in ('ca', 'es') else v


def pagina_est(P, r, l, idd, c):
    t = T[l] if l != 'en' or c['mena'] != 'nordic' else {k: en_circuits(v) for k, v in T[l].items()}
    sp = None if c['bandes'] else dict(SENSE[l], **SENSE_TROS.get(idd, {}).get(l, {}))      # sense pistes a OpenStreetMap: ni % ni gràfics
    data = r['data']
    z = zona_nom(c['zona'], l)
    pct = c['pct']
    tapat = pct is None and c['nuvol']      # gairebé tot sota els núvols: del poc que es veu no se'n dona cap xifra
    fr = t['fr_est'][classe(pct)] if pct is not None else t['fr_tapat'] if tapat else '–'
    of_min, of_max, of_km, of_n, of_web = OFICIAL.get(idd, (None, None, None, None, None))
    parte = ('<a href="%s" target="_blank" rel="noopener">%s</a>' % (e(of_web), e(t['parte']))) if of_web else e(t['parte'])
    expl = [f(t['expl_est'], data_llarga(data, l)) + (f(t['clapes'], c['neu'], c['clapes']) if c['clapes'] else '') + (f(t['nuvol'], c['nuvol']) if c['nuvol'] >= 5 else '') + tapada(c, l), f(t['avis_est'], parte)]
    if tapat:
        expl[0] = f(t['expl_est_tapat'], data_llarga(data, l), c['nuvol'])
    if sp:
        fr = sp['fr']
        expl = [e(de_nom(sp['expl'], c['nom'], l).replace('{1}', data_llarga(data, l))), f(sp['avis'], parte)]
    if idd in NOTA_EST:
        expl.insert(0, e(NOTA_EST[idd][l]))   # primer: és el que més importa a qui hi vol anar
    if of_min and of_max:
        sub = f(t['sub_est_' + c['mena']], nf(of_min, l), nf(of_max, l), z)
    elif of_web and not of_min and c['mena'] == 'nordic':
        sub = f(t['sub_est_sola_' + c['mena']], z)     # Lles: OSM no hi té cap circuit
    else:
        sub = f(t['sub_est_' + c['mena']], nf(c['alt_min'], l), nf(c['alt_max'], l), z)
    h = c['habitual']
    ks = []
    if of_km:
        det = ([e(f(t['k_of_n'], of_n))] if of_n else []) + ['<a href="%s" target="_blank" rel="noopener">%s</a>' % (e(of_web), e(t['k_of_web']))]
        ks.append(xifra(t['k_of_' + c['mena']], nf1(of_km, l) + '\u00a0km', '<br>'.join(det)))      # una per línia: justificades en una columna estreta s'obrien
    if c['orient']:
        o = max(c['orient'], key=c['orient'].get)
        ks.append(xifra(t['k_pistes'], t['or'][o].capitalize() if l != 'en' else t['or'][o].capitalize(), e(f(t['k_pistes_d'], c['orient'][o], t['or'][o]))))
    if h:
        ks.append(xifra(t['k_hab_est'], t['hab_curt'][h['judici']], e(f(t['k_hab_est_d'], h['avui'], h['mitjana'], anys_txt(h, l), data_el(data, l)) + franja_normal(h, t))))
    if c.get('cota_zona'):
        ks.append(xifra(t['k_cota_zona'], nf(cota50(c['cota_zona']), l) + '\u00a0m', e(f(t['k_cota_d'], z))))
    barres = []
    for lo, hi, p in c['bandes']:
        # «poques dades» va en dues línies: al mòbil es trencava per dins de la paraula («poque-s») i a l'ordinador sortia de la targeta
        barres.append('<div class="ll-barra"><span>%s–%s m</span><div><i style="width:%d%%;background:%s"></i></div><b%s>%s</b></div>' % (
            nf(lo, l), nf(hi, l), p or 0, color(p), '' if p is not None else ' style="overflow-wrap:normal;white-space:normal;line-height:1.15;font-size:.9em"', '%d %%' % p if p is not None else e(t['g_alt_poques'])))
    h2 = de_nom(t['q_est'], c['nom'], l)
    grafs = '' if sp else (
        '    <div class="grafic"><h3>%s</h3><div class="ll-barres">%s</div><p class="peu">%s</p><p class="g-fonts" data-fonts="s2 dem osm"></p></div>\n'
        '    <div class="grafic"><h3>%s</h3>%s<details class="plec"><summary>%s</summary><p class="peu">%s</p></details><p class="g-fonts" data-fonts="s2 icgc"></p></div>\n') % (
        e(t['g_alt']), ''.join(barres), e(f(t['g_alt_peu'], data_curta(data, l))),
        e(t['k_hab_est'] + ': ' + t['g_temp'][0].lower() + t['g_temp'][1:]), grafic_temporada(c['corba'], l, data, h), e(t['llegir']), e(f(t['g_temp_peu_est'], anys_txt(h, l))))
    titol, desc = (sp['title'], sp['desc']) if sp else (text_gruix(c, l, 'title_estacio', t['title_est']), text_gruix(c, l, 'desc_estacio', t['desc_est']))
    if l == 'en' and c['mena'] == 'nordic':
        titol, desc = en_circuits(titol), en_circuits(desc)
    com = [] if sp else [f(x, t[c['mena']]) if k == 0 else x for k, x in enumerate(t['com_est'])]
    if of_km:
        com.append(sp['com_of'] if sp else t['com_of'] + t['com_of_osm'])
    cos = ('<section class="dades ll-pag" id="neu">\n  %s\n  <div class="ll-cap"><h2>%s %s</h2><button type="button" class="m-comparteix m-raco" id="ll-raco" hidden aria-pressed="false"></button></div>\n  %s\n  %s<div class="estat" data-xifres>%s</div>\n  %s'
           '  <div class="grafics">\n    <div class="grafic"><h3>%s</h3><div class="m-mapa-lloc espera" id="ll-mapa"></div>%s<p class="peu">%s</p><p class="g-fonts" data-fonts="s2 icgc osm"></p></div>\n'
           '%s  </div>\n%s  %s\n'
           '  <details class="fd-com"><summary>%s</summary>%s</details>\n</section>\n\n'
           '<section class="dades" id="altres" data-nosnippet>\n  <h2>%s</h2>\n  <p class="peu">%s</p>\n  %s\n  <h3 class="m-h3">%s</h3>\n  %s\n  <p class="peu">%s <a href="%smuntanya.html#tria">%s</a></p>\n</section>') % (
        molla(l, 'estacions', c['nom']), e(h2), beta(l), veredicte(pct, fr, expl), xifra_gruix(c, l, 'estacio') + sortir(l, idd), endreca(ks), postal_peca(r, l, c['lat'], c['lon'], c['nom']),
        e(t['g_mapa']), llegenda_neu(l, marca_fora(l, *c['contorn'][0], *c['contorn'][1]) if c.get('contorn') else ''), e(f(sp['mapa'] if sp else t['g_mapa_peu_est'], data_curta(data, l))),
        grafs,
        bloc_historia(r, l, 'estacio', idd, c['mena']), botons(l, idd, c['lat'], c['lon']), e(t['com']), ''.join('<p>%s</p>' % x for x in com),
        e(t['mes_est']), e(TR[l]['prop']), links_llista(r, l, 'estacions', idd), e(t['els_cims']), links_llista(r, l, 'cims', None, c), peu_allaus(l, r), pre(l), e(t['mapa_tot']))
    url = URL + cami(l, 'estacions', idd)
    ld = {'@context': 'https://schema.org', '@graph': [
        {'@type': 'SkiResort', 'name': c['nom'], 'url': url, 'geo': {'@type': 'GeoCoordinates', 'latitude': c['lat'], 'longitude': c['lon']},
         'containedInPlace': {'@type': 'Place', 'name': {'ca': 'Pirineu', 'es': 'Pirineo', 'en': 'Pyrenees'}[l]}},
        {'@type': 'WebPage', 'name': de_nom(titol, c['nom'], l), 'url': url, 'inLanguage': l, 'dateModified': r['generat'][:10],
         'about': {'@type': 'SkiResort', 'name': c['nom']}, 'isPartOf': {'@type': 'WebSite', 'name': SITE[l], 'url': URL + pre(l)}},
        jsonld_breadcrumb(l, 'estacions', c['nom'], url)]}
    return pagina(P, l, 'estacions', idd, de_nom(titol, c['nom'], l), de_nom(desc, c['nom'], l).replace('{1}', data_llarga(data, l)),
                  c['nom'], sub_net(sub), t['tec'], cos, ld,
                  dict({'tipus': 'estacio', 'id': idd, 'nom': c['nom'], 'pct': pct, 'data': data, 'lat': c['lat'], 'lon': c['lon'], 'caixa': c['contorn']}, **dades_gruix(r, c, l, 'estacio')))


# =============================== RUTES D'ESQUÍ DE MUNTANYA ===============================
TR = {
    'ca': {
        'rutes': "Rutes d'esquí de muntanya", 'title': '{0}: neu a la ruta', 'h2': '{0}: hi ha neu a la ruta?',
        'desc': "Neu a la ruta {0}: {P} nevada (satèl·lit, {1}), i on es calcen els esquís.", 'desc_ns': "Neu a la ruta {0}: no se sap, els núvols la tapaven a la imatge del satèl·lit ({1}).¦ Gruix estimat amb les estacions i altres anys.",
        'sub': "Esquí de muntanya · {0} → {1}\u00a0m · {2}", 'tec': "Neu sobre el traçat segons l'última imatge clara del satèl·lit Sentinel-2 · es revisa cada dia",
        'fr_gairebe': 'Neu a la major part de la ruta', 'fr': ['Ruta amb neu de cap a peus', 'Neu a bona part de la ruta', 'Poca neu a la ruta', 'Ruta gairebé sense neu'],
        'fr_part': ['Neu a tot el que es veu de la ruta', 'Neu a bona part del que es veu de la ruta', 'Poca neu al que es veu de la ruta', 'Gairebé sense neu al que es veu de la ruta'],
        'expl': "Imatge Sentinel-2 del {0}. És la part del recorregut amb neu: les clapes compten la meitat i els trams sota núvols no compten.",
        'nuvol_1': 'Els núvols tapaven un {0}\u00a0% de la ruta: la xifra és només de la part que es veu.', 'nuvol_nd': 'Els núvols tapaven un {0}\u00a0% de la ruta: no es pot dir quanta neu hi ha ni on es calcen els esquís.',
        'calca_avall': 'La neu continuada que es veu comença cap als {0}\u00a0m, a {1}\u00a0km de la sortida; més avall hi ha trams tapats i podria començar abans.', 'calca_amunt': 'T\'hi calçaries els esquís cap als {0}\u00a0m, a {1}\u00a0km de la sortida; més amunt hi ha trams tapats i no se sap si la neu hi és continuada.',
        'calca0_amunt': 'T\'hi calçaries els esquís a la sortida mateix; més amunt hi ha trams tapats i no se sap si la neu hi és continuada.',
        'calca_quasi': 'T\'hi calçaries els esquís cap als {0}\u00a0m, a {1}\u00a0km de la sortida: d\'allà en amunt hi ha neu o clapes gairebé tot el camí, amb algun tros sense ({2}\u00a0% del que queda).', 'calca0_quasi': 'T\'hi calçaries els esquís a la sortida mateix: hi ha neu o clapes gairebé tot el camí, amb algun tros sense ({2}\u00a0% de la ruta).',
        'calca0': 'T\'hi calçaries els esquís a la sortida mateix: la neu hi és continuada.', 'calca': 'T\'hi calçaries els esquís cap als {0}\u00a0m, a {1}\u00a0km de la sortida: d\'allà en amunt la neu és continuada.',
        'calca_talls': 'T\'hi calçaries els esquís cap als {0}\u00a0m, a {1}\u00a0km de la sortida, però més amunt torna a haver-hi trams sense neu ({2}\u00a0% del que queda de ruta).',
        'calca0_talls': 'T\'hi calçaries els esquís a la sortida mateix, però més amunt torna a haver-hi trams sense neu ({2}\u00a0% del que queda de ruta).',
        'calca_fi': 'Només hi ha neu continuada als últims {0}\u00a0m de la ruta, a partir dels {1}\u00a0m d\'altitud: gairebé no t\'hi calçaries els esquís.',
        'calca_no': 'No hi ha cap tram llarg de neu continuada.', 'nuvol': ' Un {0}\u00a0% del recorregut quedava tapat per núvols.', 'fora_d': ' Un {0}\u00a0% del recorregut surt de l\'àmbit del mapa de neu: allà no hi ha dades i no compta.',
        'apart_d': ' Un {0}\u00a0% del recorregut surt de les zones del web ({1}): la neu d\'allà es calcula a part, amb la mateixa imatge i la mateixa regla, però amb una altra màscara de núvols.', 'apart_bpa': ' El butlletí d\'allaus de l\'ICGC no cobreix {0}: mira també el {1}.',
        'k_puja': 'Desnivell i distància', 'k_puja_d': 'anada, traçat aproximat',
        'k_port': 'Porteig estimat', 'port_cap': 'Cap', 'port_max': 'com a molt {0}', 'port_no': 'Tota la ruta', 'port_quasi': 'Quasi tota la ruta',
        'port_d': 'amb els esquís a l\'esquena i uns {0}\u00a0m de pujada, fins al primer tram llarg de neu', 'port_pla': 'amb els esquís a l\'esquena, fins al primer tram llarg de neu',
        'port_d0': 'neu des de la sortida', 'port_dalt0': 'la neu comença a la sortida, però més amunt hi ha trams sense neu', 'port_dalt': '{0}\u00a0km fins on comença el primer tram llarg de neu i {1}\u00a0km més amunt, en trams sense neu', 'port_tapat': '; el satèl·lit no veia tot aquest tros',
        'port_fi': 'la neu continuada només és als últims {0}\u00a0m', 'port_dno': 'cap tram llarg de neu per calçar-s\'hi els esquís', 'port_ns': 'la imatge no veu prou ruta per dir-ho', 'port_dia': ' (imatge del {0})',
        'k_dret': "Terreny de 30° o més", 'k_dret_d': 'dels {2}\u00a0km de ruta, al traçat o a menys de 60\u00a0m; amb neu al traçat en el {1}\u00a0% d\'aquests trams', 'k_dret_ns': 'dels {2}\u00a0km de ruta, al traçat o a menys de 60\u00a0m; la imatge no en veu prou per dir si hi ha neu', 'k_dret_or': '; sobretot vessants {0}',
        'k_dret_cap': 'el relleu de 30 m no en marca cap tram; no vol dir que la ruta sigui segura', 'k_bpa': "Perill d'allaus avui", 'k_bpa_d': 'zona {0}', 'k_bpa_dn': 'zones {0}', 'b_bpa': 'Obre el butlletí de l\'ICGC', 'bpa_falla': 'no s\'ha pogut carregar',
        'g_perfil': 'La neu al llarg de la ruta', 'g_perfil_peu': "Passa-hi el dit o el ratolí: cada punt surt també al mapa. Perfil d'altitud del traçat aproximat (relleu Copernicus GLO-30), pintat amb la neu de cada tram de 25\u00a0m el {0}. Les marques vermelles de dalt: trams amb terreny de 30° o més al traçat o a menys de 60\u00a0m.",
        'g_mapa': 'El traçat sobre la neu', 'g_mapa_peu': 'En blau, la neu detectada el {0}. La línia és el traçat aproximat, pintada amb la neu de cada tram.',
        'neu': 'Neu', 'clapes': 'Clapes de neu', 'sense': 'Sense neu', 'nuvol_ll': 'Núvol: no es veu', 'fora': "Fora de l'àmbit", 'dret': 'Pendent de 30° o més', 'dret_p': '30° o més', 'm_ini': 'Sortida', 'm_cim': 'Cim', 'm_calca': 'On es calcen els esquís', 'prop': 'De més a prop a més lluny.',
        'b_gpx': 'GPX amb la neu', 'b_gpx_d': "traçat aproximat amb els trams de neu i de 30° o més marcats, per al mòbil o el GPS", 'b_cim': 'Pàgina del cim', 'b_cim_d': 'la neu al cim i la temporada comparada amb altres anys', 'b_ruta_d': 'ruta d\'esquí de muntanya: neu sobre el traçat a l\'última imatge clara',
        'b_plan': 'Planifica la sortida', 'b_plan_d': "s'hi obre aquesta ruta: trams de neu, de terreny costerut i perill, punt per punt",
        'avis': "<b>Traçat aproximat.</b> No és la traça d'una guia: és un camí calculat amb el relleu de 30\u00a0m i els camins d'OpenStreetMap, de la sortida al cim{1}.{0} Serveix per veure on hi ha neu, no per orientar-se. L'esquí de muntanya té risc d'allaus. Els trams de 30° o més només diuen el pendent: <b>no són una valoració del perill</b>, i un tram sense marcar no vol dir que sigui segur. Abans de sortir, llegeix el <a href=\"https://bpa.icgc.cat/?lg=ca\" target=\"_blank\" rel=\"noopener\">butlletí de perill d'allaus</a>, mira les zones d'allaus del <a href=\"https://www.icgc.cat/ca/Eines-i-visors/Visors/Visualitzadors-Geoindex/Geoindex-Allaus\" target=\"_blank\" rel=\"noopener\">Geoíndex d'allaus de l'ICGC</a> i decideix al terreny.",
        'avis_pas': ' Punts de pas: {0}.', 'avis_osm': "; on OpenStreetMap té trams d'esquí de muntanya, els segueix",
        'com': [
            "<b>El traçat.</b> Camí de menys cost sobre el relleu Copernicus GLO-30 (30\u00a0m) entre la sortida, els punts de pas i el cim, que evita els pendents forts i va per on hi ha camins d'OpenStreetMap (el camí d'estiu sol marcar per on passa la ruta; els de grimpada no compten); on OpenStreetMap té un traçat d'esquí de muntanya (piste:type=skitour), el segueix. Els punts de pas (refugis, estanys, colls) són els de l'itinerari clàssic, amb les coordenades d'OpenStreetMap. L'orientació del terreny costerut és la del pendent més fort a ~60 m de cada tram, en els mateixos 8 punts cardinals que el butlletí d'allaus. Cims, refugis i sortides: © col·laboradors d'OpenStreetMap (ODbL). És aproximat: no copiem traces de guies.",
            "<b>La neu.</b> Cada 25\u00a0m, els 3 × 3 píxels de 20\u00a0m de la capa de neu Sentinel-2 del dia (la mateixa regla que el planificador de sortides i la resta del web): neu, clapes, sense neu o núvol. La xifra: neu = 1, clapes = ½, sense neu = 0, sense comptar els trams tapats.",
            "<b>On es calcen els esquís.</b> El primer punt amb neu des del qual almenys el 70\u00a0% dels 400\u00a0m següents té neu o clapes. El porteig és la distància i la pujada des de la sortida del traçat fins a aquest punt, i a part els trams sense neu de més amunt. És una estimació amb la neu del dia de la imatge: el satèl·lit no veu si n'hi ha poca, si és glaçada o si surten pedres, i des d'aquell dia pot haver canviat. Si la carretera o la pista d'accés és tallada, el porteig és més llarg. Que hi hagi neu no vol dir que la ruta sigui segura.",
            "<b>Terreny de 30° o més.</b> Trams amb pendents de 30° o més a ~60\u00a0m (2 píxels del relleu). És només el pendent del relleu, no una valoració del perill: les zones d'allaus són al Geoíndex d'allaus de l'ICGC; en diem nevat si el tram té neu o clapes. El perill és el grau del butlletí de l'ICGC per a la zona o les zones per on passa la ruta, el d'avui."],
        'altres': "Altres rutes d'esquí de muntanya", 'carrega': 'carregant…', 'sense_grau': 'sense grau', 'no_bpa': 'no disponible',
        'graus': ['', '1 · Feble', '2 · Moderat', '3 · Marcat', '4 · Fort', '5 · Molt fort'],
        'bloc_h': "Rutes clàssiques d'esquí de muntanya", 'bloc_p': "La part de cada ruta que té neu a l'última imatge clara de la seva zona. A cada pàgina, la data i on es calcen els esquís. Traçats aproximats.",
    },
    'es': {
        'rutes': 'Rutas de esquí de montaña', 'title': '{0}: nieve en la ruta', 'h2': '{0}: ¿hay nieve en la ruta?',
        'desc': 'Nieve en la ruta {0}: {P} nevada (satélite, {1}), y dónde se calzan los esquís.', 'desc_ns': 'Nieve en la ruta {0}: no se sabe, las nubes la tapaban en la imagen del satélite ({1}).¦ Espesor estimado con las estaciones y otros años.',
        'sub': 'Esquí de montaña · {0} → {1}\u00a0m · {2}', 'tec': 'Nieve sobre el trazado según la última imagen despejada del satélite Sentinel-2 · se revisa cada día',
        'fr_gairebe': 'Nieve en la mayor parte de la ruta', 'fr': ['Ruta con nieve de arriba abajo', 'Nieve en buena parte de la ruta', 'Poca nieve en la ruta', 'Ruta casi sin nieve'],
        'fr_part': ['Nieve en todo lo que se ve de la ruta', 'Nieve en buena parte de lo que se ve de la ruta', 'Poca nieve en lo que se ve de la ruta', 'Casi sin nieve en lo que se ve de la ruta'],
        'expl': 'Imagen Sentinel-2 del {0}. Es la parte del recorrido con nieve: las manchas cuentan la mitad y los tramos bajo nubes no cuentan.',
        'nuvol_1': 'Las nubes tapaban un {0}\u00a0% de la ruta: la cifra es solo de la parte que se ve.', 'nuvol_nd': 'Las nubes tapaban un {0}\u00a0% de la ruta: no se puede decir cuánta nieve hay ni dónde se calzan los esquís.',
        'calca_avall': 'La nieve continua que se ve empieza hacia los {0}\u00a0m, a {1}\u00a0km de la salida; más abajo hay tramos tapados y podría empezar antes.', 'calca_amunt': 'Te calzarías los esquís hacia los {0}\u00a0m, a {1}\u00a0km de la salida; más arriba hay tramos tapados y no se sabe si la nieve es continua.',
        'calca0_amunt': 'Te calzarías los esquís en la misma salida; más arriba hay tramos tapados y no se sabe si la nieve es continua.',
        'calca_quasi': 'Te calzarías los esquís hacia los {0}\u00a0m, a {1}\u00a0km de la salida: de allí hacia arriba hay nieve o manchas casi todo el camino, con algún trozo sin nieve ({2}\u00a0% de lo que queda).', 'calca0_quasi': 'Te calzarías los esquís en la misma salida: hay nieve o manchas casi todo el camino, con algún trozo sin nieve ({2}\u00a0% de la ruta).',
        'calca0': 'Te calzarías los esquís en la misma salida: allí la nieve es continua.', 'calca': 'Te calzarías los esquís hacia los {0}\u00a0m, a {1}\u00a0km de la salida: de allí hacia arriba la nieve es continua.',
        'calca_talls': 'Te calzarías los esquís hacia los {0}\u00a0m, a {1}\u00a0km de la salida, pero más arriba vuelve a haber tramos sin nieve ({2}\u00a0% de lo que queda de ruta).',
        'calca0_talls': 'Te calzarías los esquís en la misma salida, pero más arriba vuelve a haber tramos sin nieve ({2}\u00a0% de lo que queda de ruta).',
        'calca_fi': 'Solo hay nieve continua en los últimos {0}\u00a0m de la ruta, a partir de los {1}\u00a0m de altitud: casi no te calzarías los esquís.',
        'calca_no': 'No hay ningún tramo largo de nieve continua.', 'nuvol': ' Un {0}\u00a0% del recorrido quedaba tapado por nubes.', 'fora_d': ' Un {0}\u00a0% del recorrido sale del ámbito del mapa de nieve: allí no hay datos y no cuenta.',
        'apart_d': ' Un {0}\u00a0% del recorrido sale de las zonas de la web ({1}): la nieve de allí se calcula aparte, con la misma imagen y la misma regla, pero con otra máscara de nubes.', 'apart_bpa': ' El boletín de aludes del ICGC no cubre {0}: mira también el {1}.',
        'k_puja': 'Desnivel y distancia', 'k_puja_d': 'ida, trazado aproximado',
        'k_port': 'Porteo estimado', 'port_cap': 'Ninguno', 'port_max': 'como mucho {0}', 'port_no': 'Toda la ruta', 'port_quasi': 'Casi toda la ruta',
        'port_d': 'con los esquís a la espalda y unos {0}\u00a0m de subida, hasta el primer tramo largo de nieve', 'port_pla': 'con los esquís a la espalda, hasta el primer tramo largo de nieve',
        'port_d0': 'nieve desde la salida', 'port_dalt0': 'la nieve empieza en la salida, pero más arriba hay tramos sin nieve', 'port_dalt': '{0}\u00a0km hasta donde empieza el primer tramo largo de nieve y {1}\u00a0km más arriba, en tramos sin nieve', 'port_tapat': '; el satélite no veía todo ese trozo',
        'port_fi': 'la nieve continua solo está en los últimos {0}\u00a0m', 'port_dno': 'ningún tramo largo de nieve para calzarse los esquís', 'port_ns': 'la imagen no ve suficiente ruta para decirlo', 'port_dia': ' (imagen del {0})',
        'k_dret': 'Terreno de 30° o más', 'k_dret_d': 'de los {2}\u00a0km de ruta, en el trazado o a menos de 60\u00a0m; con nieve en el trazado en el {1}\u00a0% de esos tramos', 'k_dret_ns': 'de los {2}\u00a0km de ruta, en el trazado o a menos de 60\u00a0m; la imagen no ve lo suficiente para decir si hay nieve', 'k_dret_or': '; sobre todo vertientes {0}',
        'k_dret_cap': 'el relieve de 30 m no marca ningún tramo; no quiere decir que la ruta sea segura', 'k_bpa': 'Peligro de aludes hoy', 'k_bpa_d': 'zona {0}', 'k_bpa_dn': 'zonas {0}', 'b_bpa': 'Abre el boletín del ICGC', 'bpa_falla': 'no se ha podido cargar',
        'g_perfil': 'La nieve a lo largo de la ruta', 'g_perfil_peu': 'Pasa por él el dedo o el ratón: cada punto sale también en el mapa. Perfil de altitud del trazado aproximado (relieve Copernicus GLO-30), pintado con la nieve de cada tramo de 25\u00a0m el {0}. Las marcas rojas de arriba: tramos con terreno de 30° o más en el trazado o a menos de 60\u00a0m.',
        'g_mapa': 'El trazado sobre la nieve', 'g_mapa_peu': 'En azul, la nieve detectada el {0}. La línea es el trazado aproximado, pintada con la nieve de cada tramo.',
        'neu': 'Nieve', 'clapes': 'Manchas de nieve', 'sense': 'Sin nieve', 'nuvol_ll': 'Nube: no se ve', 'fora': 'Fuera del ámbito', 'dret': 'Pendiente de 30° o más', 'dret_p': '30° o más', 'm_ini': 'Salida', 'm_cim': 'Cumbre', 'm_calca': 'Donde te calzarías los esquís', 'prop': 'De más cerca a más lejos.',
        'b_gpx': 'GPX con la nieve', 'b_gpx_d': 'trazado aproximado con los tramos de nieve y de 30° o más marcados, para el móvil o el GPS', 'b_cim': 'Página de la cumbre', 'b_cim_d': 'la nieve en la cumbre y la temporada comparada con otros años', 'b_ruta_d': 'ruta de esquí de montaña: nieve sobre el trazado en la última imagen despejada',
        'b_plan': 'Planifica la salida', 'b_plan_d': 'se abre con esta ruta: tramos de nieve, de terreno empinado y peligro, punto por punto',
        'avis': '<b>Trazado aproximado.</b> No es la traza de una guía: es un camino calculado con el relieve de 30\u00a0m y los caminos de OpenStreetMap, de la salida a la cumbre{1}.{0} Sirve para ver dónde hay nieve, no para orientarse. El esquí de montaña tiene riesgo de aludes. Los tramos de 30° o más solo indican la pendiente: <b>no son una valoración del peligro</b>, y un tramo sin marcar no quiere decir que sea seguro. Antes de salir, lee el <a href="https://bpa.icgc.cat/?lg=es" target="_blank" rel="noopener">boletín de peligro de aludes</a>, mira las zonas de aludes del <a href="https://www.icgc.cat/es/Herramientas-y-visores/Visores/Visualizadores-Geoindex/Geoindex-Aludes" target="_blank" rel="noopener">Geoíndex de aludes del ICGC</a> y decide en el terreno.',
        'avis_pas': ' Puntos de paso: {0}.', 'avis_osm': '; donde OpenStreetMap tiene tramos de esquí de montaña, los sigue',
        'com': [
            '<b>El trazado.</b> Camino de menor coste sobre el relieve Copernicus GLO-30 (30\u00a0m) entre la salida, los puntos de paso y la cumbre, que evita las pendientes fuertes y va por donde hay caminos de OpenStreetMap (el camino de verano suele marcar por dónde pasa la ruta; los de trepada no cuentan); donde OpenStreetMap tiene un trazado de esquí de montaña (piste:type=skitour), lo sigue. Los puntos de paso (refugios, lagos, collados) son los del itinerario clásico, con las coordenadas de OpenStreetMap. La orientación del terreno empinado es la de la pendiente más fuerte a ~60 m de cada tramo, en los mismos 8 puntos cardinales que el boletín de aludes. Cumbres, refugios y salidas: © colaboradores de OpenStreetMap (ODbL). Es aproximado: no copiamos trazas de guías.',
            '<b>La nieve.</b> Cada 25\u00a0m, los 3 × 3 píxeles de 20\u00a0m de la capa de nieve Sentinel-2 del día (la misma regla que el planificador de salidas y el resto de la web): nieve, manchas, sin nieve o nube. La cifra: nieve = 1, manchas = ½, sin nieve = 0, sin contar los tramos tapados.',
            '<b>Dónde se calzan los esquís.</b> El primer punto con nieve desde el cual al menos el 70\u00a0% de los 400\u00a0m siguientes tiene nieve o manchas. El porteo es la distancia y la subida desde la salida del trazado hasta ese punto, y aparte los tramos sin nieve de más arriba. Es una estimación con la nieve del día de la imagen: el satélite no ve si hay poca, si está helada o si asoman piedras, y desde ese día puede haber cambiado. Si la carretera o la pista de acceso está cortada, el porteo es más largo. Que haya nieve no quiere decir que la ruta sea segura.',
            '<b>Terreno de 30° o más.</b> Tramos con pendientes de 30° o más a ~60\u00a0m (2 píxeles del relieve). Es solo la pendiente del relieve, no una valoración del peligro: las zonas de aludes están en el Geoíndex de aludes del ICGC; lo llamamos nevado si el tramo tiene nieve o manchas. El peligro es el grado del boletín del ICGC para la zona o las zonas por donde pasa la ruta, el de hoy.'],
        'altres': 'Otras rutas de esquí de montaña', 'carrega': 'cargando…', 'sense_grau': 'sin grado', 'no_bpa': 'no disponible',
        'graus': ['', '1 · Débil', '2 · Limitado', '3 · Notable', '4 · Fuerte', '5 · Muy fuerte'],
        'bloc_h': 'Rutas clásicas de esquí de montaña', 'bloc_p': "La parte de cada ruta que tiene nieve en la última imagen despejada de su zona. En cada página, la fecha y dónde se calzan los esquís. Trazados aproximados.",
    },
    'en': {
        'rutes': 'Ski touring routes', 'title': '{0}: snow on the route', 'h2': '{0}: is there snow on the route?',
        'desc': 'Snow on the {0} route: {P} snow-covered (satellite, {1}), and where to put skis on.', 'desc_ns': 'Snow on the {0} route: unknown, clouds hid it in the satellite image ({1}).¦ Depth estimated from weather stations and other years.',
        'sub': 'Ski touring · {0} → {1}\u00a0m · {2}', 'tec': "Snow along the track from the latest clear Sentinel-2 satellite image · checked every day",
        'fr_gairebe': 'Snow on most of the route', 'fr': ['Snow from bottom to top', 'Snow on a good part of the route', 'Little snow on the route', 'Hardly any snow on the route'],
        'fr_part': ['Snow on all of the route that is visible', 'Snow on much of the visible route', 'Little snow on the visible route', 'Hardly any snow on the visible route'],
        'expl': 'Sentinel-2 image of {0}. This is the share of the route with snow: patches count half and stretches under clouds do not count.',
        'nuvol_1': 'Clouds hid {0}\u00a0% of the route: the figure covers only the visible part.', 'nuvol_nd': 'Clouds hid {0}\u00a0% of the route: we cannot tell how much snow there is or where to put skis on.',
        'calca_avall': 'The continuous snow that is visible starts at about {0}\u00a0m, {1}\u00a0km from the start; lower down some stretches are hidden and it could start earlier.', 'calca_amunt': 'You would put your skis on at about {0}\u00a0m, {1}\u00a0km from the start; higher up some stretches are hidden and we cannot tell whether the snow is continuous.',
        'calca0_amunt': 'You would put your skis on right at the start; higher up some stretches are hidden and we cannot tell whether the snow is continuous.',
        'calca_quasi': 'You would put your skis on at about {0}\u00a0m, {1}\u00a0km from the start: from there up there is snow or patches most of the way, with a few bare stretches ({2}\u00a0% of the rest).', 'calca0_quasi': 'You would put your skis on right at the start: there is snow or patches most of the way, with a few bare stretches ({2}\u00a0% of the route).',
        'calca0': 'You would put your skis on right at the start: the snow is continuous there.', 'calca': 'You would put your skis on at about {0}\u00a0m, {1}\u00a0km from the start: from there up the snow is continuous.',
        'calca_talls': 'You would put your skis on at about {0}\u00a0m, {1}\u00a0km from the start, but higher up there are snow-free stretches again ({2}\u00a0% of the rest of the route).',
        'calca0_talls': 'You would put your skis on right at the start, but higher up there are snow-free stretches again ({2}\u00a0% of the rest of the route).',
        'calca_fi': 'There is continuous snow only on the last {0}\u00a0m of the route, from an altitude of {1}\u00a0m: you would hardly put your skis on.',
        'calca_no': 'There is no long stretch of continuous snow.', 'nuvol': ' {0}\u00a0% of the route was hidden by clouds.', 'fora_d': ' {0}\u00a0% of the route leaves the area of the snow map: there is no data there and it does not count.',
        'apart_d': ' {0}\u00a0% of the route leaves the zones of this site ({1}): the snow there is computed separately, with the same image and the same rule but a different cloud mask.', 'apart_bpa': ' The ICGC avalanche bulletin does not cover {0}: check the {1} one too.',
        'k_puja': 'Climb and distance', 'k_puja_d': 'one way, approximate track',
        'k_port': 'Estimated ski carry', 'port_cap': 'None', 'port_max': 'at most {0}', 'port_no': 'The whole route', 'port_quasi': 'Almost the whole route',
        'port_d': 'skis on your back and about {0}\u00a0m of climbing, to the first long stretch of snow', 'port_pla': 'skis on your back, to the first long stretch of snow',
        'port_d0': 'snow from the start', 'port_dalt0': 'the snow begins at the start, but there are snow-free stretches higher up', 'port_dalt': '{0}\u00a0km to where the first long stretch of snow begins and {1}\u00a0km higher up, on snow-free stretches', 'port_tapat': '; the satellite did not see all of this part',
        'port_fi': 'continuous snow only on the last {0}\u00a0m', 'port_dno': 'no long stretch of snow to put skis on', 'port_ns': 'the image does not show enough of the route to tell', 'port_dia': ' (image of {0})',
        'k_dret': 'Terrain of 30° or more', 'k_dret_d': 'out of {2}\u00a0km of route, on the track or within 60\u00a0m of it; snow on the track along {1}\u00a0% of these stretches', 'k_dret_ns': 'out of {2}\u00a0km of route, on the track or within 60\u00a0m of it; the image does not show enough of it to tell whether there is snow', 'k_dret_or': '; slopes mostly facing {0}',
        'k_dret_cap': 'the 30 m terrain model shows none; this does not mean the route is safe', 'k_bpa': 'Avalanche danger today', 'k_bpa_d': '{0} zone', 'k_bpa_dn': '{0} zones', 'b_bpa': 'Open the ICGC bulletin', 'bpa_falla': 'could not be loaded',
        'g_perfil': 'Snow along the route', 'g_perfil_peu': 'Slide your finger or mouse along it: each point also shows on the map. Altitude profile of the approximate track (Copernicus GLO-30 elevation), coloured with the snow of each 25\u00a0m stretch on {0}. Red marks at the top: stretches with terrain of 30° or more on the track or within 60\u00a0m of it.',
        'g_mapa': 'The track over the snow', 'g_mapa_peu': 'In blue, snow detected on {0}. The line is the approximate track, coloured with the snow of each stretch.',
        'neu': 'Snow', 'clapes': 'Patchy snow', 'sense': 'No snow', 'nuvol_ll': 'Cloud: not visible', 'fora': 'Outside the study area', 'dret': 'Slope of 30° or more', 'dret_p': '30° or more', 'm_ini': 'Start', 'm_cim': 'Summit', 'm_calca': 'Where the skis go on', 'prop': 'Nearest first.',
        'b_gpx': 'GPX with the snow', 'b_gpx_d': 'approximate track with the snow and 30°+ stretches marked, for your phone or GPS', 'b_cim': 'Summit page', 'b_cim_d': 'snow on the summit and the season compared with other years', 'b_ruta_d': 'ski touring route: snow along the track in the latest clear image',
        'b_plan': 'Plan the trip', 'b_plan_d': 'opens with this route: snow, steep terrain and danger, point by point',
        'avis': "<b>Approximate track.</b> Not a guidebook track: it is a path computed from the 30\u00a0m elevation model and OpenStreetMap paths, from the start to the summit{1}.{0} Use it to see where the snow is, not to navigate. Ski touring carries avalanche risk. Stretches of 30° or more only show the slope: <b>they are not a danger assessment</b>, and an unmarked stretch is not necessarily safe. Before you go, read the <a href=\"https://bpa.icgc.cat/?lg=en\" target=\"_blank\" rel=\"noopener\">avalanche danger bulletin</a>, check the avalanche zones in the <a href=\"https://www.icgc.cat/en/Tools-and-viewers/Viewers/Geoindex-viewers/Geoindex-Avalanches\" target=\"_blank\" rel=\"noopener\">ICGC avalanche Geoíndex</a> and decide on the ground.",
        'avis_pas': ' Waypoints: {0}.', 'avis_osm': '; where OpenStreetMap has ski touring tracks, it follows them',
        'com': [
            '<b>The track.</b> Least-cost path over the Copernicus GLO-30 elevation model (30\u00a0m) between the start, the waypoints and the summit, avoiding steep slopes and preferring OpenStreetMap paths (the summer path usually shows where the route goes; scrambling paths do not count); where OpenStreetMap has a ski touring track (piste:type=skitour), it follows it. The waypoints (huts, lakes, cols) are those of the classic itinerary, with OpenStreetMap coordinates. The aspect of steep terrain is that of the steepest slope within ~60 m of each stretch, in the same 8 compass points as the avalanche bulletin. Summits, huts and starts: © OpenStreetMap contributors (ODbL). It is approximate: we do not copy guidebook tracks.',
            "<b>The snow.</b> Every 25\u00a0m, the 3 × 3 pixels of 20\u00a0m of the day's Sentinel-2 snow layer (the same rule as the trip planner and the rest of the site): snow, patches, no snow or cloud. The figure: snow = 1, patches = ½, no snow = 0, not counting hidden stretches.",
            '<b>Where to put skis on.</b> The first snowy point from which at least 70\u00a0% of the next 400\u00a0m has snow or patches. The ski carry is the distance and the climb from the start of the track to that point, plus, listed separately, the snow-free stretches higher up. It is an estimate based on the snow on the day of the image: the satellite cannot tell whether the snow is thin, icy or has rocks showing, and it may have changed since then. If the access road or track is closed, the carry is longer. Snow on the route does not mean the route is safe.',
            "<b>Terrain of 30° or more.</b> Stretches with slopes of 30° or more within ~60\u00a0m (2 elevation pixels). It is only the slope of the relief, not a danger assessment: avalanche zones are in the ICGC avalanche Geoíndex; we call it snow-covered if the stretch has snow or patches. The danger is today's ICGC bulletin danger level for the zone or zones the route crosses."],
        'altres': 'Other ski touring routes', 'carrega': 'loading…', 'sense_grau': 'no level', 'no_bpa': 'not available',
        'graus': ['', '1 · Low', '2 · Moderate', '3 · Considerable', '4 · High', '5 · Very high'],
        'bloc_h': 'Classic ski touring routes', 'bloc_p': "The share of each route with snow in the latest clear image of its zone. Each page gives the date and where to put skis on. Approximate tracks.",
    }}
COLORS_RUTA = {'n': '#1d4ed8', 'c': '#93c5fd', 's': '#b08560', 'v': '#f4d561', 'f': '#8a94a6'}
NOM_CLASSE = {'n': 'neu', 'c': 'clapes', 's': 'sense', 'v': 'nuvol_ll', 'f': 'fora'}


def llista_i(xs, l):
    return (', '.join(xs[:-1]) + {'ca': ' i ', 'es': ' y ', 'en': ' and '}[l] + xs[-1]) if len(xs) > 1 else ''.join(xs)


def nom_ruta(nom, l):
    """Els noms de les rutes són «Cim des de Lloc» / «Cim per Lloc»: es tradueix només l'enllaç."""
    if l == 'ca':
        return nom
    if l == 'es':
        for a, b in ((" des de l'", ' desde el '), (' des dels ', ' desde los '), (' des del ', ' desde el '), (' des de la ', ' desde la '), (' des de ', ' desde '), (" des d'", ' desde '), (' per la ', ' por la '), (' per ', ' por ')):
            if a in nom:
                return nom.replace(a, b)
        return nom
    for a, b in ((" des de l'", ' from '), (' des dels ', ' from '), (' des del ', ' from '), (' des de la ', ' from '), (' des de ', ' from '), (" des d'", ' from '), (' per la ', ' via '), (' per ', ' via ')):
        if a in nom:
            return nom.replace(a, b)
    return nom


SORTIDES = {'es': (("Aparcament de la presa de ", "Aparcamiento de la presa de "), ("Aparcament de ", "Aparcamiento de "), ("Estació d'", "Estación de "), ("Pantà de ", "Embalse de ")),
            'en': (("Aparcament de la presa de Cavallers", "Cavallers dam car park"), ("Aparcament de la Molinassa", "La Molinassa car park"), ("Aparcament de Sant Martí", "Sant Martí car park"),
                   ("Estació d'Aransa", "Aransa ski resort"), ("Pantà de Sallente", "Sallente reservoir"))}


def nom_sortida(nom, l):
    """El punt de sortida, amb el nom comú traduït («Aparcament de la Molinassa» → «La Molinassa car park»); el topònim no es toca."""
    for a, b in SORTIDES.get(l, ()):
        if nom.startswith(a):
            return b + nom[len(a):]
    return nom


def alt10(a):
    """Altitud del traçat, al 10 més proper com al planificador (ruta.js): el relleu de 30 m no dona per més."""
    return int(a / 10 + 0.5) * 10


def km_txt(m, l):
    v = '%.1f' % (m / 1000)
    return v.replace('.', ',') if l in ('ca', 'es') else v


def perfil_text(c, l):
    """El que diu el perfil, en paraules, per a qui no el veu: «La neu al llarg de la ruta, 7,0 km: neu al 56 %, clapes…»."""
    t, p = TR[l], c['parts']
    parts = ['%s %d\u00a0%%' % (t[NOM_CLASSE[k]].split(':')[0].lower(), p[q]) for k, q in (('n', 'neu'), ('c', 'clapes'), ('s', 'sense'), ('v', 'nuvol'), ('f', 'fora')) if p[q] or k in 'ns']
    return '%s, %s\u00a0km: %s. %s: %s\u00a0km.' % (t['g_perfil'], km_txt(c['dist'], l), ', '.join(parts), t['k_dret'], km_txt(c['dret_m'], l))


def svg_perfil(rt, c, l):
    """Perfil d'altitud pintat amb la neu de cada mostra; marques vermelles on hi ha terreny de 30° o més."""
    t = TR[l]
    ms, est = rt['mostres'], c['estat']
    W, H, ml, mr, mt, mb = 520, 300, 46, 8, 26, 28
    dmax = ms[-1][0] or 1
    alts = [m[3] for m in ms]
    a0 = int(min(alts) // 100 * 100)
    a1 = int(-(-max(alts) // 100) * 100)
    X = lambda d: ml + (W - ml - mr) * d / dmax
    Y = lambda a: mt + (H - mt - mb) * (1 - (a - a0) / max(1, a1 - a0))
    s = ['<svg viewBox="0 0 %d %d" class="rt-perfil" role="img" aria-label="%s" data-eix="%d %d %d %d %d %d">' % (W, H, e(perfil_text(c, l)), ml, W - mr, mt, H - mb, a0, a1)]
    pas = 100 if a1 - a0 <= 500 else 200 if a1 - a0 <= 1000 else 250
    for a in range(-(-a0 // pas) * pas, a1 + 1, pas):
        s.append('<line x1="%d" x2="%d" y1="%.1f" y2="%.1f" class="rt-graella"/><text x="%d" y="%.1f" class="rt-eix" text-anchor="end">%s</text>' % (
            ml, W - mr, Y(a), Y(a), ml - 5, Y(a) + 4.5, nf(a, l)))
    kpas = 1000 if dmax <= 8000 else 2000
    ds = list(range(0, int(dmax) + 1, kpas))
    for d in ds:
        xd = X(d)
        # Només el número a cada marca i «km» a l'última (al mòbil «6 km 7 km» quedaven enganxats)
        s.append('<text x="%.1f" y="%d" class="rt-eix" text-anchor="%s">%s</text>' % (xd, H - 9, 'end' if xd > W - mr - 20 else 'middle',
                 ('%d\u00a0km' % (d // 1000)) if d == ds[-1] else d // 1000))   # l'últim no surt pel marge
    # Franges de color sota la línia, una per tram de la mateixa classe
    i = 0
    while i < len(ms) - 1:
        k = est[i]
        j = i
        while j < len(ms) - 1 and est[j] == k:
            j += 1
        pts = ['%.1f,%.1f' % (X(ms[q][0]), Y(ms[q][3])) for q in range(i, j + 1)]
        s.append('<polygon points="%.1f,%.1f %s %.1f,%.1f" fill="%s" class="rt-tram"><title>%s</title></polygon>' % (
            X(ms[i][0]), Y(a0), ' '.join(pts), X(ms[j][0]), Y(a0), COLORS_RUTA[k], e(t[NOM_CLASSE[k]])))
        i = j
    s.append('<polyline points="%s" class="rt-linia"/>' % ' '.join('%.1f,%.1f' % (X(m[0]), Y(m[3])) for m in ms))
    for m in ms:
        if m[4] >= 30:
            s.append('<rect x="%.1f" y="%d" width="%.1f" height="7" class="rt-dret"/>' % (X(m[0]) - 0.5, 6, max(1.2, X(25) - X(0) + 0.5)))
    if c['calca'] and c['calca']['d'] > 0:
        xc = X(c['calca']['d'])
        # Icona de línia d'esquiador (abans l'emoji ⛷, que cada sistema dibuixava diferent) + l'altitud on es calcen els esquís
        dreta = xc < W / 2
        s.append('<line x1="%.1f" x2="%.1f" y1="%d" y2="%.1f" class="rt-calca"/><svg x="%.1f" y="%.1f" width="15" height="15" viewBox="0 0 24 24" class="rt-calca-ic" aria-hidden="true">%s</svg><text x="%.1f" y="%.1f" class="rt-eix rt-calca-t" text-anchor="%s">%s m</text>' % (
            xc, xc, mt, Y(a0), xc + 3 if dreta else xc - 18, mt + 0.5, ICONA_ESQUI, xc + (20 if dreta else -20), mt + 12, 'start' if dreta else 'end', nf(alt10(c['calca']['alt']), l)))
    s.append('<g class="rt-cursor" visibility="hidden"><line y1="%d" y2="%d" class="rt-calca"/><circle r="6"/></g></svg>' % (mt, H - mb))
    return ''.join(s)


def orient_dret(rt, l):
    """Cap a on miren els pendents de 30° o més del traçat (rutes.json: orientació del píxel més dret a ~60 m de cada mostra):
    les orientacions més freqüents fins a cobrir el 60 % dels trams, com a molt 3. Si l'última empata amb d'altres, hi surten
    totes: triar-ne una amagaria un vessant igual de freqüent. Les del butlletí d'allaus es llegeixen igual."""
    o = [m[5] for m in rt['mostres'] if m[4] >= 30 and m[5]]
    if len(o) < 8:      # menys de 200 m de terreny dret: no cal
        return ''
    ordre = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO']
    comp = sorted(((x, o.count(x)) for x in ordre if x in o), key=lambda kv: -kv[1])
    tria, acum, ultim = [], 0, None
    for x, n in comp:
        if (acum >= 0.6 * len(o) or len(tria) >= 3) and n != ultim:
            break
        tria.append(x)
        acum += n
        ultim = n
    tria.sort(key=ordre.index)
    if l == 'en':
        tria = [x.replace('O', 'W') for x in tria]
    i = {'ca': ' i ', 'es': ' y ', 'en': ' and '}[l]
    return f(TR[l]['k_dret_or'], (', '.join(tria[:-1]) + i + tria[-1]) if len(tria) > 1 else tria[0])


# Com s'arriba a la sortida a l'hivern, si el cotxe no hi arriba o no sempre: el porteig comença al punt de sortida i, sense dir-ho, enganyaria.
# Fonts, consultades el 30 de desembre del 2026: FEEC i amitges.com (Prat de Pierró), pirineu365.cat (Fontalba, gener i febrer del 2026), vallboi.cat,
# visitvaldaran.com, refugimalniu.com, FEEC (Prat d'Aguiló) i la guia de Rutes Pirineus (Vallferrera). Revisar-ho cada temporada.
_ESPOT = {
    'ca': "El traçat comença al refugi, on no arriba el cotxe. De l'1 de desembre a Setmana Santa l'accés a Prat de Pierró és tancat: des d'Espot són 1\u00a0h 45\u00a0min a peu, o taxi 4x4 quan el temps ho permet. El porteig d'aquí no compta aquest tram.",
    'es': 'El trazado empieza en el refugio, adonde no llega el coche. Del 1 de diciembre a Semana Santa el acceso a Prat de Pierró está cerrado: desde Espot son 1\u00a0h 45\u00a0min a pie, o taxi 4x4 cuando el tiempo lo permite. El porteo de aquí no cuenta ese tramo.',
    'en': 'The track starts at the hut, which cars cannot reach. From 1 December to Easter the access to Prat de Pierró is closed: it is a 1\u00a0h 45\u00a0min walk from Espot, or a 4x4 taxi when the weather allows. The carry shown here does not include that stretch.'}
_NURIA = {
    'ca': "A Núria s'hi puja amb el cremallera, des de Ribes o Queralbs: mira l'hora de l'últim tren de baixada.",
    'es': 'A Núria se sube en cremallera, desde Ribes o Queralbs: mira la hora del último tren de bajada.',
    'en': 'You get to Núria by rack railway, from Ribes or Queralbs: check the time of the last train down.'}
_MALNIU = '<a href="https://www.refugimalniu.com/" target="_blank" rel="noopener">%s</a>'
ACCES = {
    'peguera-sant-maurici': _ESPOT, 'bassiero-amitges': _ESPOT, 'ratera-amitges': _ESPOT,
    'puigmal-nuria': _NURIA, 'finestrelles-nuria': _NURIA,
    'puigmal-fontalba': {
        'ca': "Amb neu, el cotxe sovint no arriba a la collada: l'hivern del 2026 la pista quedava tallada als últims 2–3\u00a0km. Aleshores el porteig és més llarg. Consulta l'estat de la pista abans de sortir.",
        'es': 'Con nieve, el coche a menudo no llega al collado: en el invierno de 2026 la pista quedaba cortada en los últimos 2–3\u00a0km. Entonces el porteo es más largo. Consulta el estado de la pista antes de salir.',
        'en': 'With snow, cars often cannot reach the pass: in winter 2026 the last 2–3\u00a0km of the track were blocked. The carry is then longer. Check the state of the track before you go.'},
    'comaloforno-cavallers': {
        'ca': "A l'hivern la carretera de Caldes de Boí a la presa sol estar tallada per la neu: aleshores s'hi va a peu o amb esquís i el porteig és més llarg.",
        'es': 'En invierno la carretera de Caldes de Boí a la presa suele estar cortada por la nieve: entonces se va a pie o con esquís y el porteo es más largo.',
        'en': 'In winter the road from Caldes de Boí to the dam is usually closed by snow: you then walk or ski it, and the carry is longer.'},
    'gran-tuc-colomers': {
        'ca': "A l'hivern la carretera és tancada a la Bòrda de Montadí, abans dels Banhs: cal afegir-hi el tros de pista fins aquí.",
        'es': 'En invierno la carretera está cerrada en la Bòrda de Montadí, antes de los Banhs: hay que añadir el tramo de pista hasta aquí.',
        'en': 'In winter the road is closed at Bòrda de Montadí, before the Banhs: add the stretch of track up to here.'},
    'puigpedros-malniu': {
        'ca': "La pista de Meranges només és oberta els dies que obre el refugi, i cal dur cadenes. Els altres dies són 2\u00a0h a peu des de Meranges. Mira el " + _MALNIU % 'calendari del refugi' + '.',
        'es': 'La pista de Meranges solo está abierta los días que abre el refugio, y hay que llevar cadenas. Los demás días son 2\u00a0h a pie desde Meranges. Mira el ' + _MALNIU % 'calendario del refugio' + '.',
        'en': 'The track from Meranges is only open on the days the hut opens, and you must carry snow chains. On other days it is a 2\u00a0h walk from Meranges. See the ' + _MALNIU % 'hut calendar' + '.'},
    'pica-estats-vallferrera': {
        'ca': "La pista d'Àreu pot no ser transitable amb neu. Si no hi pots pujar amb cotxe, fins al refugi de Vallferrera són unes 3\u00a0h a peu.",
        'es': 'La pista de Àreu puede no ser transitable con nieve. Si no puedes subir en coche, hasta el refugio de Vallferrera son unas 3\u00a0h a pie.',
        'en': 'The track from Àreu may not be passable with snow. If you cannot drive up, it is about a 3\u00a0h walk to the Vallferrera hut.'},
    'monteixo-pla-selva': {
        'ca': "La pista d'Àreu pot no ser transitable amb neu. Aleshores el porteig és més llarg.",
        'es': 'La pista de Àreu puede no ser transitable con nieve. Entonces el porteo es más largo.',
        'en': 'The track from Àreu may not be passable with snow. The carry is then longer.'},
    'vulturo-prat-aguilo': {
        'ca': 'La pista des de Montellà és per a vehicles tot terreny i amb neu pot no ser transitable.',
        'es': 'La pista desde Montellà es para vehículos todoterreno y con nieve puede no ser transitable.',
        'en': 'The track from Montellà needs a 4x4 and may not be passable with snow.'},
}
ACCES_T = {'ca': "L'accés.", 'es': 'El acceso.', 'en': 'Getting there.'}
_GEL = {'ca': '<b>El gel.</b> Els estanys i embassaments es voregen; no els travessis encara que semblin glaçats.',
        'es': '<b>El hielo.</b> Los lagos y embalses se bordean; no los cruces aunque parezcan helados.',
        'en': '<b>The ice.</b> The route skirts the lakes and reservoirs; do not cross them even if they look frozen.'}
# Rutes amb un tram que el text general no explica prou (va dins l'avís de sota els gràfics)
# Les rutes que surten una mica de les zones del web: per quin país (comprovat amb els límits municipals francesos de l'IGN, desembre del 2026)
# i quin butlletí d'allaus oficial el cobreix, que és el que hi enllacen també el planificador (ruta.js) i la nota de la Pica
PAIS_FORA = {'finestrelles-nuria': 'fr', 'pic-dona-vallter': 'fr', 'puigpedros-malniu': 'fr', 'pica-estats-vallferrera': 'fr', 'molieres-hospital': 'ar', 'colilla-aransa': 'ad'}
FORA = {     # on: el tros de fora va per la carena o hi entra; vessant; butlletí
    'fr': {'ca': ('la carena amb França', 'el vessant francès', 'de Météo-France'), 'es': ('la cresta con Francia', 'la vertiente francesa', 'de Météo-France'),
           'en': ('the ridge with France', 'the French side', 'Météo-France'), 'url': 'https://meteofrance.com/meteo-montagne/pyrenees/risques-avalanche'},
    'ar': {'ca': ("la carena amb l'Aragó", 'el vessant aragonès', "de l'AEMET"), 'es': ('la cresta con Aragón', 'la vertiente aragonesa', 'de la AEMET'),
           'en': ('the ridge with Aragon', 'the Aragonese side', 'AEMET'), 'url': 'https://www.aemet.es/es/eltiempo/prediccion/montana/boletin_peligro_aludes'},
    'ad': {'ca': ('la carena amb Andorra', 'el vessant andorrà', "d'Andorra"), 'es': ('la cresta con Andorra', 'la vertiente andorrana', 'de Andorra'),
           'en': ('the ridge with Andorra', 'the Andorran side', 'Andorran'), 'url': 'https://www.meteo.ad/estatneu'}}
FORA_PICA = {'ca': 'el vessant francès', 'es': 'la vertiente francesa', 'en': 'the French side'}      # hi baixa de debò: no només va per la carena
NOTA_RUTA = {
    'certascan-graus': _GEL, 'montardo-restanca': _GEL, 'gran-tuc-colomers': _GEL,
    'bassiero-amitges': {
        'ca': "<b>El tram final.</b> La canal de la Trampa és dreta i de pedra solta, i les ressenyes hi troben passos delicats. L'estany de Sant Maurici es voreja; no el travessis encara que sembli glaçat.",
        'es': '<b>El tramo final.</b> La canal de la Trampa es empinada y de piedra suelta, y las reseñas encuentran pasos delicados. El lago de Sant Maurici se bordea; no lo cruces aunque parezca helado.',
        'en': '<b>The final stretch.</b> The Trampa gully is steep, with loose rock, and trip reports mention delicate steps. The route skirts the Sant Maurici lake; do not cross it even if it looks frozen.'},
    'pica-estats-vallferrera': {
        'ca': "<b>El tram final.</b> Del Port de Sotllo no es puja per la cresta: es baixen uns metres al vessant francès, es flanqueja fins al coll de Riufred (2.981\u00a0m) i d'allà es puja al cim pel carener. El flanqueig és dret i orientat al nord, i el butlletí de l'ICGC no cobreix el vessant francès: mira també el de <a href=\"https://meteofrance.com/meteo-montagne/pyrenees/risques-avalanche\" target=\"_blank\" rel=\"noopener\">Météo-France</a>. A l'hivern les guies hi demanen grampons i piolet.",
        'es': '<b>El tramo final.</b> Desde el Port de Sotllo no se sube por la cresta: se bajan unos metros por la vertiente francesa, se flanquea hasta el collado de Riufred (2.981\u00a0m) y de allí se sube a la cumbre por la arista. El flanqueo es empinado y está orientado al norte, y el boletín del ICGC no cubre la vertiente francesa: mira también el de <a href="https://meteofrance.com/meteo-montagne/pyrenees/risques-avalanche" target="_blank" rel="noopener">Météo-France</a>. En invierno las guías piden crampones y piolet.',
        'en': '<b>The final stretch.</b> From the Port de Sotllo the route does not follow the ridge: it drops a few metres on the French side, traverses to the Coll de Riufred (2,981\u00a0m) and climbs along the ridge to the summit from there. The traverse is steep and north-facing, and the ICGC bulletin does not cover the French side: check the <a href="https://meteofrance.com/meteo-montagne/pyrenees/risques-avalanche" target="_blank" rel="noopener">Météo-France</a> one too. In winter, guidebooks call for crampons and an ice axe.'},
    'peguera-sant-maurici': {
        'ca': '<b>El tram final.</b> De la Collada de Monestero al cim hi ha una grimpada per blocs i una canal de roca (graus I i II), amb passos exposats. A l\'hivern és més difícil. L\'estany de Monestero es voreja; no el travessis encara que sembli glaçat.',
        'es': '<b>El tramo final.</b> De la Collada de Monestero a la cumbre hay una trepada por bloques y una canal de roca (grados I y II), con pasos expuestos. En invierno es más difícil. El lago de Monestero se bordea; no lo cruces aunque parezca helado.',
        'en': '<b>The final stretch.</b> From the Collada de Monestero to the summit there is scrambling over boulders and up a rock gully (grades I and II), with exposed steps. It is harder in winter. The route skirts the Monestero lake; do not cross it even if it looks frozen.'},
    'comaloforno-cavallers': {
        'ca': '<b>El tram final.</b> L\'últim tros fins al cim no es fa amb esquís: és una grimpada per roca o neu dreta, amb passos exposats. L\'embassament de Cavallers es voreja per la riba est; no el travessis encara que sembli glaçat.',
        'es': '<b>El tramo final.</b> El último trozo hasta la cumbre no se hace con esquís: es una trepada por roca o nieve empinada, con pasos expuestos. El embalse de Cavallers se bordea por la orilla este; no lo cruces aunque parezca helado.',
        'en': '<b>The final stretch.</b> The last part to the summit is not skied: it is a scramble on rock or steep snow, with exposed steps. The route skirts the Cavallers reservoir along its east shore; do not cross it even if it looks frozen.'},
    'molieres-hospital': {
        'ca': '<b>El tram final.</b> Per arribar al Coret de Molières cal superar un mur curt de roca, una mica exposat. Del coret al cim se segueix el carener.',
        'es': '<b>El tramo final.</b> Para llegar al Coret de Molières hay que superar un muro corto de roca, algo expuesto. Del collado a la cumbre se sigue la arista.',
        'en': '<b>The final stretch.</b> Reaching the Coret de Molières means climbing a short, slightly exposed rock wall. From the pass the route follows the ridge to the summit.'},
    'montsent-sallente': {
        'ca': "<b>Els trams drets.</b> La canal de Pigolo, just després de la presa, és dreta i fa ziga-zagues. L'últim tros fins al cim també ho és, i les ressenyes el fan a peu.",
        'es': '<b>Los tramos empinados.</b> La canal de Pigolo, justo después de la presa, es empinada y hace zigzags. El último trozo hasta la cumbre también lo es, y las reseñas lo hacen a pie.',
        'en': '<b>The steep parts.</b> The Pigolo gully, just after the dam, is steep and climbs in zigzags. The last part to the summit is steep too, and trip reports do it on foot.'},
    'ratera-amitges': {
        'ca': "<b>El tram final.</b> Els últims 100\u00a0m de desnivell són drets i, segons la neu, les ressenyes els fan amb grampons. L'estany de Sant Maurici es voreja; no el travessis encara que sembli glaçat.",
        'es': '<b>El tramo final.</b> Los últimos 100\u00a0m de desnivel son empinados y, según la nieve, las reseñas los hacen con crampones. El lago de Sant Maurici se bordea; no lo cruces aunque parezca helado.',
        'en': '<b>The final stretch.</b> The last 100\u00a0m of climbing are steep and, depending on the snow, trip reports do them with crampons. The route skirts the Sant Maurici lake; do not cross it even if it looks frozen.'},
}


RUTA_SENCERA = 95      # %: a partir d'aquí, «de cap a peus» (els píxels de la vora d'un camí o d'un bosc poden no comptar)
NUVOL_PART = 10     # % de la ruta tapat: a partir d'aquí es diu primer de tot, i el titular parla només del que es veu
CALCA_FI = 400     # m: si la neu continuada només és al final de la ruta, no es diu que t'hi calçaries els esquís


def te_talls(cal):
    """Si més amunt hi torna a faltar neu (15 % o més del que queda, o 250 m seguits), no es diu «continuada»."""
    return bool(cal) and (cal['nu_pct'] >= 15 or cal['tall_m'] >= 250)


def xifra_porteig(c, l, data, dist):
    """Quant es portejaria (llocs.py, porteig): els quilòmetres a dalt; la pujada, els trams sense neu de més amunt i la data, a sota."""
    t, p = TR[l], c['porteig']
    if c['pct'] is None:        # tot tapat: no se sap ni si n'hi ha
        val, d = '–', t['port_ns']
    elif not p:
        vist = c['parts']['nuvol'] + c['parts']['fora'] < 30        # amb un terç de la ruta tapada no se sap si hi ha cap tram llarg
        val, d = (t['port_no'], t['port_dno']) if vist else ('–', t['port_ns'])
    elif p['m'] > 100 and dist - p['m'] < CALCA_FI and p['tapat'] < 200:      # amb un tros tapat, a sota: «com a molt»
        val, d = t['port_quasi'], f(t['port_fi'], nf(round(dist - p['m'], -1), l))
    else:
        dalt = p['dalt'] if te_talls(c['calca']) else 0     # els trossos curts sense neu no es compten, com a la frase de dalt
        # El total és la suma de les dues parts tal com s'escriuen a sota: «1,9 km = 1,0 km + 0,8 km» semblava un error
        decimal = lambda m: 1000 * float('%.1f' % (m / 1000))
        val = km_txt(decimal(p['m']) + decimal(dalt), l) + '\u00a0km' if p['m'] > 100 or dalt else t['port_cap']
        if dalt and p['m'] > 100:
            d = f(t['port_dalt'], km_txt(p['m'], l), km_txt(dalt, l))
        elif dalt:
            d = t['port_dalt0']
        elif p['m'] <= 100:
            d = t['port_d0']
        else:
            d = f(t['port_d'], nf(round(p['puja'], -1), l)) if p['puja'] >= 20 else t['port_pla']
        if p['tapat'] >= 200:
            val, d = f(t['port_max'], val), d + t['port_tapat']
    return xifra(t['k_port'], val, e(d + f(t['port_dia'], data_curta(data, l))))


def pagina_ruta(P, r, l, idd, c, rt):
    t, tc = TR[l], T[l]
    data = r['data']
    nom = nom_ruta(c['nom'], l)
    z = zona_nom(c['zona'], l) if c['zona'] else '–'
    zs = c.get('zones') or ([c['zona']] if c['zona'] else [])      # totes les zones del BPA per on passa, com el planificador (ruta.js)
    pct = c['pct']
    if pct is None:       # quasi tot tapat: si no es pot dir on es calcen els esquís, tampoc no surt a la llegenda, al perfil ni al mapa
        c = dict(c, calca=None)
    cal, pica, fora = c['calca'], idd == 'pica-estats-vallferrera', FORA[PAIS_FORA.get(idd, 'fr')]
    # «De cap a peus» només si ho és: amb un 75 % o amb trams pelats per sobre d'on es calcen els esquís, la frase del costat ho desmentia
    fr = '–' if pct is None else t['fr_gairebe'] if classe(pct) == 0 and (pct < RUTA_SENCERA or te_talls(cal)) else t['fr'][classe(pct)]
    # Entre el 5 % i el límit de te_talls no hi ha «trams» llargs pelats, però «continuada» tampoc no ho és: es diu quant en falta
    talls = '_talls' if te_talls(cal) else '_quasi' if cal and cal['nu_pct'] >= 5 else ''
    nuv = c['parts']['nuvol']
    if nuv >= NUVOL_PART:
        fr = tc['fr_tapat'] if pct is None else t['fr_part'][0 if pct >= RUTA_SENCERA and not te_talls(cal) else max(1, classe(pct))]
    dist = rt['mostres'][-1][0]
    if cal and cal['d'] > 100 and dist - cal['d'] < CALCA_FI:
        calca = f(t['calca_fi'], nf(round(dist - cal['d'], -1), l), nf(alt10(cal['alt']), l))
    else:
        calca = t['calca_no'] if not cal else f(t[('calca0' if cal['d'] <= 100 else 'calca') + talls], nf(alt10(cal['alt']), l), km_txt(cal['d'], l), cal['nu_pct'])
    if nuv >= NUVOL_PART:       # amb una part tapada, «a la sortida», «en amunt» i «cap tram» només es poden dir del que es veu
        k = cal['d'] // 25 if cal else 0
        tapat = lambda x: 'v' in x or 'f' in x
        if pct is None:
            calca = ''
        elif cal and cal['d'] > 100 and not te_talls(cal) and tapat(c['estat'][:k]):
            calca = f(t['calca_avall'], nf(alt10(cal['alt']), l), km_txt(cal['d'], l))
        elif cal and not te_talls(cal) and tapat(c['estat'][k:]):
            calca = f(t['calca0_amunt' if cal['d'] <= 100 else 'calca_amunt'], nf(alt10(cal['alt']), l), km_txt(cal['d'], l))
        elif not cal and nuv + c['parts']['fora'] >= 30:
            calca = ''
        calca = (f(t['nuvol_nd' if pct is None else 'nuvol_1'], nuv) + ' ' + calca).strip()
    # Primer on es calcen els esquís (el que vol saber qui hi va); després com es calcula la xifra
    expl = [calca, f(t['expl'], data_llarga(data, l)) + (f(t['nuvol'], nuv) if 5 <= nuv < NUVOL_PART else '') +
            (f(t['fora_d'], c['parts']['fora']) if c['parts']['fora'] >= 5 else '') + (f(t['apart_d'], c['apart'], FORA_PICA[l] if pica else fora[l][0]) if c.get('apart', 0) >= 1 else '') + tapada(c, l)]
    expl = [e(x) for x in expl]
    if c.get('apart', 0) >= 1 and not pica:      # la nota de la Pica ja ho diu
        expl[1] += f(e(t['apart_bpa']), e(fora[l][1]), '<a href="%s" target="_blank" rel="noopener">%s</a>' % (fora['url'], e(fora[l][2])))
    # El nom del cim, el mateix que a la seva pàgina (l'OSM diu «Puigmal d'Err», «Pic de Maubermé»...)
    cim_nom = r['cims'][rt['cim_id']]['nom'] if rt.get('cim_id') in r['cims'] else rt['cim']
    puja = max(rt['puja'], c['cim_alt'] - c['alt_ini'])
    # Les altituds de sortida i de cim ja són a la capçalera: aquí només els noms, amb el desnivell
    bpa = ('<div class="xifra ll-ample" id="rt-bpa" data-zona="%s"><span class="etiqueta">%s</span><span class="valor"><span>–</span></span><span class="detall">%s · <a href="https://bpa.icgc.cat/?lg=%s" target="_blank" rel="noopener">%s</a></span></div>' % (
        e('|'.join(zs)), e(t['k_bpa']), e(f(t['k_bpa_dn' if len(zs) > 1 else 'k_bpa_d'], llista_i([zona_nom(x, l) for x in zs], l) or z)), l, e(t['b_bpa'])))
    refs = {x['nom']: k for k, x in r['refugis'].items()}      # els refugis per on passa, amb l'enllaç a la seva fitxa
    amb_enllac = lambda n: '<a href="%s">%s</a>' % (cami(l, 'refugis', refs[n]), e(n)) if n in refs else e(nom_sortida(n, l))
    ks = [xifra(t['k_puja'], '≈ %s m' % nf(round(puja, -1), l), '%s → %s · %s\u00a0km · %s' % (amb_enllac(rt['sortida']), e(cim_nom), km_txt(c['dist'], l), e(t['k_puja_d']))),
          xifra_porteig(c, l, data, dist),
          xifra(t['k_dret'], km_txt(c['dret_m'], l) + '\u00a0km' if c['dret_m'] else '0\u00a0km',
                e(f(t['k_dret_ns' if c['dret_pct'] is None else 'k_dret_d'], km_txt(c['dret_m'], l), c['dret_pct'], km_txt(c['dist'], l)) + orient_dret(rt, l) if c['dret_m'] else t['k_dret_cap']))]
    llegenda = ''.join('<span><i style="background:%s"></i>%s</span>' % (COLORS_RUTA[k], e(t[NOM_CLASSE[k]])) for k in 'ncsvf' if k in 'ncs' or k in c['estat']) + \
        '<span><i class="rt-q-dret"></i>%s</span>' % e(t['dret'])
    # La llegenda de la neu ja diu neu i clapes; el tros pelat de la línia, no
    marques = ('<span><i style="background:%s"></i>%s</span>' % (COLORS_RUTA['s'], e(t[NOM_CLASSE['s']])) if 's' in c['estat'] else '') + ''.join('<span><i class="ln-punt" style="background:%s"></i>%s</span>' % x for x in (('#16a34a', e(t['m_ini'])), ('#12345f', e(t['m_cim']))))
    if cal and cal['d'] > 100:
        marques += '<span><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">%s</svg>%s</span>' % (ICONA_ESQUI, e(t['m_calca']))
    pas = llista_i([amb_enllac(x) for x in rt['pas']], l)
    avis = f(t['avis'], f(t['avis_pas'], pas) if pas else '', t['avis_osm'] if rt.get('part_osm', 0) > 0.05 else '')
    gpx = 'dades/rutes/gpx/%s.gpx' % idd
    # Amb JavaScript, llocs.js hi posa la neu d'avui (gpx-neu.js); sense, es baixa el traçat aproximat
    bot = ['<a class="v3d-obre" href="%s" download="%s.gpx" data-gpx-neu="%s-neu-%s.gpx">%s<small>%s</small></a>' % (gpx, idd, idd, data, e(t['b_gpx']), e(t['b_gpx_d'])),
           '<a class="v3d-obre" href="%smuntanya.html?gpx=%s#ruta">%s →<small>%s</small></a>' % (pre(l), idd, e(t['b_plan']), e(t['b_plan_d']))]
    if rt.get('cim_id') and rt['cim_id'] in r['cims']:
        bot.append('<a class="v3d-obre" href="%s">%s →<small>%s</small></a>' % (cami(l, 'cims', rt['cim_id']), e(t['b_cim']), e(t['b_cim_d'])))
    ms = rt['mostres']
    lat_c, lon_c = ms[-1][1], ms[-1][2]
    bot.append('<a class="v3d-obre" href="%sneu3d.html#ll=%.4f,%.4f&amp;zm=13&amp;p=62">%s<small>%s</small></a>' % (pre(l), lat_c, lon_c, e(tc['b_3d']), e(tc['b_3d_d'])))
    # De més a prop a més lluny, entre cims: les altres rutes del mateix cim surten les primeres
    cims = {k: tuple(x['mostres'][-1][1:3]) for k, x in r['_traces'].items()}
    altres = ''.join('<a href="%s"%s><span>%s</span><b style="color:%s">%s</b></a>' % (cami(l, 'rutes', k), omple(x['pct']), e(nom_ruta(x['nom'], l)), color(x['pct']), '–' if x['pct'] is None else '%d %%' % x['pct'])
                     for k, x in sorted(r['rutes'].items(), key=lambda kv: (km_entre((lat_c, lon_c), cims[kv[0]]), kv[0])) if k != idd)
    cos = ('<section class="dades ll-pag rt-pag" id="neu">\n  %s\n  <div class="ll-cap"><h2>%s %s</h2></div>\n  %s\n  %s<div class="estat" data-xifres>%s</div>\n'
           '  <div class="grafics">\n    <div class="grafic rt-gperfil"><h3>%s</h3><div class="rt-perfil-caixa">%s</div><div class="ll-llegenda rt-llegenda">%s</div><p class="peu">%s</p><p class="g-fonts" data-fonts="s2 dem osm"></p></div>\n'
           '    <div class="grafic"><h3>%s</h3><div class="m-mapa-lloc espera" id="ll-mapa"></div>%s<p class="peu">%s</p><p class="g-fonts" data-fonts="s2 icgc osm"></p></div>\n  </div>\n  <div class="estat" data-xifres>%s</div>\n%s'
           '%s  <p class="rt-avis">%s</p>\n  %s  <div class="ll-botons">%s</div>\n'
           '  <details class="fd-com"><summary>%s</summary>%s</details>\n</section>\n\n'
           '<section class="dades" id="altres" data-nosnippet>\n  <h2 id="altres-t">%s</h2>\n  <p class="peu">%s</p>\n  <nav class="ll-altres ll-rutes" aria-labelledby="altres-t">%s</nav>\n  <p class="peu">%s <a href="%smuntanya.html#tria">%s</a></p>\n</section>') % (
        molla(l, 'rutes', nom), e(f(t['h2'], nom)), beta(l), veredicte(pct, fr, expl), xifra_gruix(c, l, 'ruta') + (sortir(l, rt['cim_id']) if rt.get('cim_id') in r['cims'] else ''), bpa,
        e(t['g_perfil']), svg_perfil(rt, c, l), llegenda, e(f(t['g_perfil_peu'], data_curta(data, l))),
        e(t['g_mapa']), llegenda_neu(l, marques), e(f(t['g_mapa_peu'], data_curta(data, l))), endreca(ks),
        ('  <p class="rt-avis"><b>%s</b> %s</p>\n' % (e(ACCES_T[l]), ACCES[idd][l]) if idd in ACCES else '') + bloc_historia(r, l, 'ruta', idd),
        '  <p class="rt-avis">%s</p>\n' % NOTA_RUTA[idd][l] if idd in NOTA_RUTA else '', avis, postal_peca(r, l, lat_c, lon_c, cim_nom), ''.join(bot),
        e(tc['com']), ''.join('<p>%s</p>' % x for x in t['com']),
        e(t['altres']), e(t['prop']), altres, peu_allaus(l, r), pre(l), e(tc['mapa_tot']))
    url = URL + cami(l, 'rutes', idd)
    ld = {'@context': 'https://schema.org', '@graph': [
        {'@type': 'TouristTrip', 'name': nom, 'url': url, 'touristType': {'ca': 'Esquí de muntanya', 'es': 'Esquí de montaña', 'en': 'Ski touring'}[l],
         'itinerary': {'@type': 'ItemList', 'itemListElement': [
             {'@type': 'ListItem', 'position': 1, 'item': {'@type': 'Place', 'name': nom_sortida(rt['sortida'], l), 'geo': {'@type': 'GeoCoordinates', 'latitude': ms[0][1], 'longitude': ms[0][2], 'elevation': c['alt_ini']}}},
             {'@type': 'ListItem', 'position': 2, 'item': {'@type': 'Mountain', 'name': cim_nom, 'geo': {'@type': 'GeoCoordinates', 'latitude': lat_c, 'longitude': lon_c, 'elevation': c['cim_alt']}}}]}},
        {'@type': 'WebPage', 'name': f(t['title'], nom), 'url': url, 'inLanguage': l, 'dateModified': r['generat'][:10],
         'isPartOf': {'@type': 'WebSite', 'name': SITE[l], 'url': URL + pre(l)}},
        jsonld_breadcrumb(l, 'rutes', nom, url)]}
    la_, lo_ = [m[1] for m in ms], [m[2] for m in ms]
    dades = {'tipus': 'ruta', 'id': idd, 'nom': nom, 'pct': pct, 'data': data, 'lat': lat_c, 'lon': lon_c,
             'caixa': [[min(la_), min(lo_)], [max(la_), max(lo_)]],
             'm': [[m[1], m[2]] for m in ms], 'e': c['estat'], 'a': [round(m[3]) for m in ms], 'p': [m[4] for m in ms], 'pas': [m[0] for m in ms],
             'calca': dict(c['calca'], alt=alt10(c['calca']['alt'])) if c['calca'] else None, 'noms': dict({k: t[v] for k, v in NOM_CLASSE.items()}, dret=t['dret_p']), 'colors': COLORS_RUTA, 'graus': t['graus'], 'sense_grau': t['sense_grau'], 'no_bpa': t['no_bpa'], 'bpa_falla': t['bpa_falla'], 'carrega': t['carrega'], **({'tapada': c['_tapada']} if c.get('_tapada') else {}), **dades_gruix(r, c, l, 'ruta')}
    return pagina(P, l, 'rutes', idd, f(t['title'], nom), descripcio(c, l, t, 'ruta', nom, data_curta(data, l)), nom,
                  f(t['sub'], nf(c['alt_ini'], l), nf(c['cim_alt'], l), z), t['tec'], cos, ld, dades)


# =============================== HISTÒRIA: SETMANES AMB NEU (dades/llocs_historia.json) ===============================
# scripts/llocs_historia.py compta, a cada fotograma setmanal del timelapse, la part de les pistes o de la ruta amb neu.
# Es pinta aquí (estàtic) perquè aquestes pàgines ja es refan cada dia just després del càlcul, el text ja surt traduït
# i es veu sense JavaScript; llocs.js només hi posa l'etiqueta de cada casella. CSS en línia, com FOTO_CSS.
TH = {
    'ca': {'h_est': 'Setmanes amb neu a les pistes (vista pel satèl·lit)', 'h_ruta': 'Quan sol estar nevada tota la ruta',
           'frase_est': 'Les últimes {0} temporades: entre {1} ({2}) i {3} setmanes ({4}) amb almenys mitja estació nevada; mediana {5}.',
           'frase_mai': 'En les últimes {0} temporades, cap setmana no hem vist nevat almenys el 90\u00a0% de la ruta.',
           'frase_ruta': 'En les últimes {0} temporades hi ha hagut de {1} ({2}) a {3} setmanes ({4}) amb almenys el 90\u00a0% de la ruta nevada; la meitat de les temporades, {5} o més.',
           'fin_ruta': '{0} a {1}, la ruta sol estar gairebé tota nevada: cada setmana d\'aquest període ho estava en almenys {2} de {3} temporades.',
           'fin_ruta_forats': '{0} a {1}, la ruta sol estar gairebé tota nevada: en {4} de les {5} setmanes d\'aquest període ho estava en almenys {2} de {3} temporades.',
           'frase_pocs': 'En {1} de les últimes {0} temporades no hem vist cap setmana amb almenys el 90\u00a0% de la ruta nevada; la que més en va tenir, {2} ({3}).',
           'fora_ruta': 'Aquí no es compta un {0}\u00a0% de la ruta: surt de les zones del web o és arran del límit.', 'ultima': 'La fila d\'aquesta temporada arriba fins al {0}: la imatge de la xifra de dalt, del {1}, encara no hi és.', 'fin_est': 'Normalment (≥\u00a0{2} de {3} temporades{4}), {0} a {1}.',
           'fin_forats': ', en {0} d\'aquestes {1} setmanes', 'de': 'de ',
           'fin_no_ruta': 'No surt cap període clar: les setmanes amb gairebé tota la ruta nevada canvien d\'un any a l\'altre. La setmana amb més coincidències, la ruta hi estava gairebé tota nevada en {0} de {1} temporades.',
           'fin_no_est': 'No hi ha cap setmana del calendari amb mitja estació nevada en almenys {0} de {1} temporades.',
           'per': ['principis {d}', 'mitjan {n}', 'finals {d}'],
           'mes_n': ['gener', 'febrer', 'març', 'abril', 'maig', 'juny', 'juliol', 'agost', 'setembre', 'octubre', 'novembre', 'desembre'],
           'tip_est': '{0}: {1}\u00a0% de les pistes amb neu', 'tip_ruta': '{0}: {1}\u00a0% de la ruta amb neu', 'tip_cota': ' · neu contínua des del cim fins a {0}\u00a0m',
           'tip_nd': '{0}: sense dades (núvols més de 14 dies)', 'curs': 'en curs',
           'tot_est': 'setmanes amb ≥\u00a050\u00a0%', 'tot_ruta': 'setmanes amb ≥\u00a090\u00a0%',
           'll': ['≥\u00a090\u00a0%', '50–90\u00a0%', '15–50\u00a0%', 'menys del 15\u00a0%', 'sense dades'],
           'll_est': 'Cada casella és una setmana, de novembre a maig, pintada amb la part de les pistes que el satèl·lit veu amb neu. A la dreta, les setmanes amb almenys la meitat de les pistes nevades.',
           'll_ruta': 'Cada casella és una setmana, de novembre a maig, pintada amb la part de la ruta que el satèl·lit veu amb neu. Compten (a la dreta) les setmanes amb almenys el 90\u00a0% de la ruta nevada, en blau fosc. Els píxels són més grossos (~75\u00a0m) que els de la xifra de dalt (20\u00a0m): el mateix dia poden no coincidir.',
           'aria_est': 'Setmanes amb almenys la meitat de les pistes nevades, per temporada: {0}.', 'aria_ruta': 'Setmanes amb almenys el 90\u00a0% de la ruta nevada, per temporada: {0}.',
           'nota_ruta': 'És la continuïtat de la neu vista pel satèl·lit, no l\'estat de la neu ni el perill d\'allaus: consulta el {0} i el {1} de l\'ICGC.',
           'bpa': 'butlletí de perill d\'allaus (BPA)', 'geo': 'Geoíndex d\'allaus',
           'nordic': 'Circuits de nòrdic sovint dins el bosc: sota els arbres el satèl·lit no veu bé la neu, i aquí poden sortir menys setmanes amb neu de les que hi ha hagut.',
           'bosc_ruta': 'Un {0}\u00a0% del traçat és bosc dens: poden sortir menys setmanes amb neu de les que hi ha hagut.',
           'mes': 'Més detalls',
           'det_est': 'Neu vista pel satèl·lit a les pistes: el Sentinel-2 no distingeix la neu natural de la fabricada ni de la trepitjada, i no és el que diu el comunicat de neu de l\'estació. Cada setmana és l\'última observació clara de cada píxel dels 14 dies anteriors al diumenge (el mateix fotograma del timelapse), així que dues setmanes seguides comparteixen dies. Els píxels són de ~75\u00a0m: les pistes estretes i les de bosc es barregen amb el terreny del costat. Els trossos tapats per núvols no compten; si ho estava més de la meitat de les pistes, la setmana surt «sense dades» (gris). No diu res de l\'estat de la neu.',
           'det_ruta': 'La part de les mostres del traçat aproximat (una cada 25\u00a0m) que el satèl·lit veu amb neu, a cada fotograma setmanal del timelapse (l\'última observació clara dels 14 dies anteriors al diumenge; dues setmanes seguides comparteixen dies). Píxels de ~75\u00a0m: un corredor estret o un bosc poden no sortir nevats encara que s\'hi pugui passar amb esquís, i al revés. Els trams tapats per núvols no compten; si ho estava més de la meitat de la ruta, la setmana surt «sense dades» (gris). El període en què «sol estar gairebé tota nevada» (la finestra típica) són les setmanes del calendari amb almenys el 90\u00a0% de la ruta nevada en almenys {0} de les {1} temporades completes; només es dona si són 4 o més i gairebé seguides (almenys el 60\u00a0% del període).',
           'metode': 'Com es calcula'},
    'es': {'h_est': 'Semanas con nieve en las pistas (vista por el satélite)', 'h_ruta': 'Cuándo suele estar nevada toda la ruta',
           'frase_est': 'Las últimas {0} temporadas: entre {1} ({2}) y {3} semanas ({4}) con al menos la mitad de las pistas nevadas; mediana {5}.',
           'frase_mai': 'En las últimas {0} temporadas, ninguna semana hemos visto nevado al menos el 90\u00a0% de la ruta.',
           'frase_ruta': 'En las últimas {0} temporadas ha habido de {1} ({2}) a {3} semanas ({4}) con al menos el 90\u00a0% de la ruta nevada; la mitad de las temporadas, {5} o más.',
           'fin_ruta': '{0} a {1}, la ruta suele estar casi toda nevada: cada semana de ese periodo lo estaba en al menos {2} de {3} temporadas.',
           'fin_ruta_forats': '{0} a {1}, la ruta suele estar casi toda nevada: en {4} de las {5} semanas de ese periodo lo estaba en al menos {2} de {3} temporadas.',
           'frase_pocs': 'En {1} de las últimas {0} temporadas no hemos visto ninguna semana con al menos el 90\u00a0% de la ruta nevada; la que más tuvo, {2} ({3}).',
           'fora_ruta': 'Aquí no se cuenta un {0}\u00a0% de la ruta: sale de las zonas de la web o está junto al límite.', 'ultima': 'La fila de esta temporada llega hasta el {0}: la imagen de la cifra de arriba, del {1}, todavía no está.', 'fin_est': 'Normalmente (≥\u00a0{2} de {3} temporadas{4}), {0} a {1}.',
           'fin_forats': ', en {0} de esas {1} semanas', 'de': 'de ',
           'fin_no_ruta': 'No sale ningún periodo claro: las semanas con casi toda la ruta nevada cambian de un año a otro. En la semana con más coincidencias, la ruta estaba casi toda nevada en {0} de {1} temporadas.',
           'fin_no_est': 'No hay ninguna semana del calendario con la mitad de las pistas nevadas en al menos {0} de {1} temporadas.',
           'per': ['principios {d}', 'mediados {d}', 'finales {d}'],
           'mes_n': ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
           'tip_est': '{0}: {1}\u00a0% de las pistas con nieve', 'tip_ruta': '{0}: {1}\u00a0% de la ruta con nieve', 'tip_cota': ' · nieve continua desde la cima hasta {0}\u00a0m',
           'tip_nd': '{0}: sin datos (nubes más de 14 días)', 'curs': 'en curso',
           'tot_est': 'semanas con ≥\u00a050\u00a0%', 'tot_ruta': 'semanas con ≥\u00a090\u00a0%',
           'll': ['≥\u00a090\u00a0%', '50–90\u00a0%', '15–50\u00a0%', 'menos del 15\u00a0%', 'sin datos'],
           'll_est': 'Cada casilla es una semana, de noviembre a mayo, pintada con la parte de las pistas que el satélite ve con nieve. A la derecha, las semanas con al menos la mitad de las pistas nevadas.',
           'll_ruta': 'Cada casilla es una semana, de noviembre a mayo, pintada con la parte de la ruta que el satélite ve con nieve. Cuentan (a la derecha) las semanas con al menos el 90\u00a0% de la ruta nevada, en azul oscuro. Los píxeles son más grandes (~75\u00a0m) que los de la cifra de arriba (20\u00a0m): el mismo día pueden no coincidir.',
           'aria_est': 'Semanas con al menos la mitad de las pistas nevadas, por temporada: {0}.', 'aria_ruta': 'Semanas con al menos el 90\u00a0% de la ruta nevada, por temporada: {0}.',
           'nota_ruta': 'Es la continuidad de la nieve vista por el satélite, no el estado de la nieve ni el peligro de aludes: consulta el {0} y el {1} del ICGC.',
           'bpa': 'boletín de peligro de aludes (BPA)', 'geo': 'Geoíndex de aludes',
           'nordic': 'Circuitos de nórdico a menudo dentro del bosque: bajo los árboles el satélite no ve bien la nieve, y aquí pueden salir menos semanas con nieve de las que ha habido.',
           'bosc_ruta': 'Un {0}\u00a0% del trazado es bosque denso: pueden salir menos semanas con nieve de las que ha habido.',
           'mes': 'Más detalles',
           'det_est': 'Nieve vista por el satélite en las pistas: el Sentinel-2 no distingue la nieve natural de la fabricada ni de la pisada, y no es lo que dice el parte de la estación. Cada semana es la última observación despejada de cada píxel de los 14 días anteriores al domingo (el mismo fotograma del timelapse), así que dos semanas seguidas comparten días. Los píxeles son de ~75\u00a0m: las pistas estrechas y las de bosque se mezclan con el terreno de al lado. Los trozos tapados por nubes no cuentan; si lo estaba más de la mitad de las pistas, la semana sale «sin datos» (gris). No dice nada del estado de la nieve.',
           'det_ruta': 'La parte de las muestras del trazado aproximado (una cada 25\u00a0m) que el satélite ve con nieve, en cada fotograma semanal del timelapse (la última observación despejada de los 14 días anteriores al domingo; dos semanas seguidas comparten días). Píxeles de ~75\u00a0m: un corredor estrecho o un bosque pueden no salir nevados aunque se pueda pasar con esquís, y al revés. Los tramos tapados por nubes no cuentan; si lo estaba más de la mitad de la ruta, la semana sale «sin datos» (gris). El periodo en que «suele estar casi toda nevada» (la ventana típica) son las semanas del calendario con al menos el 90\u00a0% de la ruta nevada en al menos {0} de las {1} temporadas completas; solo se da si son 4 o más y casi seguidas (al menos el 60\u00a0% del periodo).',
           'metode': 'Cómo se calcula'},
    'en': {'h_est': 'Weeks with snow on the pistes (seen by satellite)', 'h_ruta': 'When the whole route is usually snow-covered',
           'frase_est': 'The last {0} seasons: between {1} ({2}) and {3} weeks ({4}) with at least half the pistes snow-covered; median {5}.',
           'frase_mai': 'In the last {0} seasons there was no week when we saw at least 90\u00a0% of the route snow-covered.',
           'frase_ruta': 'Over the last {0} seasons there were from {1} ({2}) to {3} weeks ({4}) with at least 90\u00a0% of the route snow-covered; in half of the seasons, {5} or more.',
           'fin_ruta': 'From {0} to {1} the route is usually almost all snow-covered: every week of that period, it was so in at least {2} of {3} seasons.',
           'fin_ruta_forats': 'From {0} to {1} the route is usually almost all snow-covered: in {4} of the {5} weeks of that period, it was so in at least {2} of {3} seasons.',
           'frase_pocs': 'In {1} of the last {0} seasons we saw no week with at least 90\u00a0% of the route snow-covered; the season with most weeks had {2} ({3}).',
           'fora_ruta': '{0}\u00a0% of the route is not counted here: it lies outside the zones of this site or right at their edge.', 'ultima': 'The row for this season runs up to {0}: the image used for the figure above, from {1}, is not in it yet.', 'fin_est': 'Usually (≥\u00a0{2} of {3} seasons{4}), {0} to {1}.',
           'fin_forats': ', in {0} of those {1} weeks', 'de': '',
           'fin_no_ruta': 'No clear period shows up: the weeks with almost all of the route snow-covered change from year to year. Even in the best week of the calendar, almost all of the route was snow-covered in only {0} of {1} seasons.',
           'fin_no_est': 'No calendar week has half the pistes snow-covered in at least {0} of {1} seasons.',
           'per': ['early {n}', 'mid-{n}', 'late {n}'],
           'mes_n': ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
           'tip_est': '{0}: {1}\u00a0% of the pistes with snow', 'tip_ruta': '{0}: {1}\u00a0% of the route with snow', 'tip_cota': ' · continuous snow from the summit down to {0}\u00a0m',
           'tip_nd': '{0}: no data (clouds for over 14 days)', 'curs': 'ongoing',
           'tot_est': 'weeks with ≥\u00a050\u00a0%', 'tot_ruta': 'weeks with ≥\u00a090\u00a0%',
           'll': ['≥\u00a090\u00a0%', '50–90\u00a0%', '15–50\u00a0%', 'under 15\u00a0%', 'no data'],
           'll_est': 'Each square is a week, from November to May, coloured with the share of the pistes the satellite sees with snow. On the right, the weeks with at least half the pistes snow-covered.',
           'll_ruta': 'Each square is a week, from November to May, coloured with the share of the route the satellite sees with snow. The count on the right is the weeks with at least 90\u00a0% of the route snow-covered, in dark blue. The pixels are larger (~75\u00a0m) than those of the figure above (20\u00a0m), so the two may differ on the same day.',
           'aria_est': 'Weeks with at least half the pistes snow-covered, by season: {0}.', 'aria_ruta': 'Weeks with at least 90\u00a0% of the route snow-covered, by season: {0}.',
           'nota_ruta': 'This is how continuous the snow looks from the satellite, not the snow conditions or the avalanche danger: check the ICGC {0} and {1}.',
           'bpa': 'avalanche danger bulletin (BPA)', 'geo': 'avalanche Geoíndex',
           'nordic': 'Cross-country trails are often in the forest: the satellite does not see the snow well under the trees, so fewer weeks may show here than actually had snow.',
           'bosc_ruta': '{0}\u00a0% of the track is dense forest: fewer weeks may show here than actually had snow.',
           'mes': 'More details',
           'det_est': 'Snow seen by satellite on the pistes: Sentinel-2 cannot tell natural snow from machine-made or groomed snow, and this is not the resort\'s snow report. Each week is the latest clear observation of each pixel in the 14 days before the Sunday (the same timelapse frame), so two consecutive weeks share days. Pixels are ~75\u00a0m: narrow and forest pistes are mixed with the ground next to them. Parts hidden by clouds do not count; if more than half the pistes were hidden, the week shows as “no data” (grey). It says nothing about snow conditions.',
           'det_ruta': 'The share of the samples of the approximate track (one every 25\u00a0m) that the satellite sees with snow, in each weekly timelapse frame (the latest clear observation in the 14 days before the Sunday; two consecutive weeks share days). Pixels are ~75\u00a0m: a narrow gully or a forest may not show snow even if you can get through on skis, and vice versa. Stretches hidden by clouds do not count; if more than half the route was hidden, the week shows as “no data” (grey). The period when it “is usually almost all snow-covered” (the typical window) is the calendar weeks with at least 90\u00a0% of the route snow-covered in at least {0} of the {1} complete seasons; it is only given if there are 4 or more and they are nearly consecutive (at least 60\u00a0% of the period).',
           'metode': 'How it is calculated'},
}
HIST_COLORS = ['var(--neu-p70)', 'var(--neu-p40)', 'var(--neu-p15)', 'var(--neu-p0)', '#8a94a6']   # estacions: la mateixa escala que color()
HIST_COLORS_RUTA = ['#1d4ed8', '#93c5fd', '#d4e3fb', '#c9a27a', '#8a94a6']   # rutes: una altra escala (seguida, a trossos, poca)
HIST_CSS = ('<style>'
            '.lh-bloc{margin-top:16px;position:relative}.lh-tip{white-space:normal;max-width:min(330px,100%);box-sizing:border-box}'
            '.lh-bloc h3 .beta{margin-left:6px;vertical-align:middle}'
            '.lh-frase{margin:4px 0 2px;font-weight:600}.lh-fin{margin:2px 0 8px}'
            '.lh-g{position:relative;display:grid;grid-template-columns:4.9em repeat(30,minmax(0,1fr)) 2.2em;column-gap:2px;row-gap:3px;align-items:center;font-size:.78rem;font-variant-numeric:tabular-nums;margin:6px 0 4px;touch-action:pan-y}'
            '.lh-gm{margin-bottom:0}.lh-g .lh-m{grid-row:1;color:var(--suau);font-size:.72rem;white-space:nowrap;overflow:visible;line-height:1.1;border-left:1px solid var(--targeta-vora);padding-left:2px}'
            '.lh-g .lh-a{grid-column:1;color:var(--suau);white-space:nowrap}.lh-g .lh-a.ara{color:var(--text);font-weight:700}'
            '.lh-g .lh-n{text-align:right;font-weight:700;color:var(--xifra)}.lh-g .lh-cap{grid-row:1;grid-column:32;text-align:right;color:var(--suau);font-size:.7rem}'
            '.lh-c{display:block;height:16px;border-radius:2px;background:var(--c);cursor:default}'
            '#historia:not(.lh-ruta) :is(.lh-c:not(.k4,.buit),.lh-ll i){box-shadow:inset 0 0 0 1px var(--neu-vora)}'
            '.lh-c.k4{background:repeating-linear-gradient(135deg,#8a94a6 0 2px,#b6bdca 2px 4px)}'
            '.lh-c.buit{background:none;box-shadow:inset 0 0 0 1px var(--targeta-vora)}'
            '.lh-c.sel{outline:2px solid var(--text);outline-offset:1px}'
            '.lh-ll{display:flex;flex-wrap:wrap;gap:4px 12px;margin:6px 0 2px;font-size:.8rem;color:var(--suau)}'
            '.lh-ll span{display:inline-flex;align-items:center;gap:5px}.lh-ll i{width:12px;height:12px;border-radius:2px;display:inline-block}'
            '.lh-nota{font-size:.85rem}'
            '.lh-ruta{border:0;background:var(--panell);box-shadow:none;--neu:var(--neu-panell)}.lh-ruta :is(.lh-c:not(.k4,.buit),.lh-ll i){box-shadow:inset 0 0 0 1px var(--neu-vora)}'
            '@media (max-width:600px){.lh-g{grid-template-columns:4.6em repeat(30,minmax(0,1fr)) 1.7em;column-gap:1px;font-size:.72rem}.lh-c{height:14px;border-radius:1px}.lh-g .lh-m{font-size:.6875rem}}'
            '@media (max-width:400px){.lh-g .lh-m:nth-of-type(even){font-size:0}}'
            '</style>')


def temp_txt(t):
    t = int(t)
    return '%d-%02d' % (t, (t + 1) % 100)


def hist_classe(p):
    return 4 if p is None else 0 if p >= 90 else 1 if p >= 50 else 2 if p >= 15 else 3


def hist_periode(k, l, fi=False):
    """Setmana del calendari (0 = 7-13 nov.) -> «mitjan desembre» / «principis d'abril» / «mid-December»."""
    d = dt.date(2021, 11, 7) + dt.timedelta(days=7 * k + (6 if fi else 0))
    t = TH[l]
    tros = t['per'][0 if d.day <= 10 else 1 if d.day <= 20 else 2]
    return tros.replace('{d}', MESOS[l][d.month - 1]).replace('{n}', t['mes_n'][d.month - 1])


def num_l(x, l):
    s = ('%d' % x) if float(x).is_integer() else ('%.1f' % x)
    return s.replace('.', ',') if l != 'en' else s


def bloc_historia(r, l, tipus, idd, mena=None):
    """Graella de setmanes amb neu per temporada (estació o ruta), o '' si encara no hi ha dades/llocs_historia.json."""
    H = (r.get('_historia') or {}).get('estacions' if tipus == 'estacio' else 'rutes', {}).get(idd)
    if not H or not H.get('calendari'):
        return ''
    es_est = tipus == 'estacio'
    t = TH[l] if l != 'en' or mena != 'nordic' else {k: en_circuits(v) for k, v in TH[l].items()}
    llindar = 50 if es_est else 90
    act = r['_historia']['actual']
    cal = H['calendari']
    temps = sorted(H['temporades'], key=int, reverse=True)
    w0 = r['_historia'].get('setmana0', '11-07')
    files, aria = [], []
    # Capçalera: el nom del mes a la setmana que conté el dia 1
    mesos = ''
    for i, nom in enumerate(MES_CURT[l][:7]):
        if i == 0:
            k = 0
        else:
            m = (11 + i - 1) % 12 + 1
            k = (dt.date(2021 if m >= 8 else 2022, m, 1) - dt.date(2021, 11, 7)).days // 7
        mesos += '<span class="lh-m" style="grid-column:%d/span 3">%s</span>' % (k + 2, e(nom))
    mesos += '<span class="lh-cap" aria-hidden="true">≥%d</span>' % llindar
    for tt in temps:
        ll = H['temporades'][tt]
        per = {}
        for x in ll:
            d = dt.date.fromisoformat(x[0])
            k = (d - dt.date(int(tt), int(w0[:2]), int(w0[3:]))).days // 7
            if 0 <= k < 30:
                per[k] = x
        cel = []
        for k in range(30):
            x = per.get(k)
            if not x:
                cel.append('<i class="lh-c buit"></i>')
                continue
            p = x[1]
            dl = data_llarga(x[0], l)
            if p is None:
                tip = f(t['tip_nd'], dl)
            else:
                tip = f(t['tip_est' if es_est else 'tip_ruta'], dl, p)
                if not es_est and len(x) > 2 and x[2] is not None and p > 0 and H.get('cim_alt', 9999) - x[2] >= 50:      # més amunt, la neu ja es talla sota mateix del cim
                    tip += f(t['tip_cota'], nf(alt10(x[2]), l))
            c = hist_classe(p)
            cel.append('<i class="lh-c k%d" style="--c:%s" data-t="%s"></i>' % (c, (HIST_COLORS if es_est else HIST_COLORS_RUTA)[c], e(tip)))
        n = H['resum'][tt]['n']
        lab = temp_txt(tt)
        files.append('<span class="lh-a%s"%s>%s</span>%s<b class="lh-n">%d</b>' % (
            ' ara' if tt == act else '', (' title="%s"' % e(t['curs'])) if tt == act else '', lab, ''.join(cel), n))
        aria.append('%s%s, %d' % (lab, (' (%s)' % t['curs']) if tt == act else '', n))
    g = '<div class="lh-g lh-gm" aria-hidden="true">%s</div><div class="lh-g" role="img" aria-label="%s">%s</div>' % (
        mesos, e(f(t['aria_est' if es_est else 'aria_ruta'], '; '.join(aria))), ''.join(files))
    mn, mx = cal['min'], cal['max']
    # Si el mínim o el màxim és de diverses temporades, hi surten totes
    amb_n = lambda q: llista_i([temp_txt(x).replace('-', '\u2011') for x in sorted((x for x in H['resum'] if x != act and H['resum'][x]['n'] == q[0]), key=int)] or [temp_txt(q[1]).replace('-', '\u2011')], l)
    frase = f(t['frase_est' if es_est else 'frase_ruta'], cal['temporades'], mn[0], amb_n(mn), mx[0], amb_n(mx), num_l(cal['mediana'], l))
    mai = not es_est and mx[0] == 0       # «entre 0 i 0 setmanes» no s'entén
    if mai:
        frase = f(t['frase_mai'], cal['temporades'])
    pocs = not es_est and not mai and cal['mediana'] == 0      # «la meitat de les temporades, 0 o més» no deia res
    if pocs:
        frase = f(t['frase_pocs'], cal['temporades'], sum(1 for x in H['resum'] if x != act and H['resum'][x]['n'] == 0), mx[0], amb_n(mx))
    tip_ = cal['tipic']
    nt, lt = cal['temporades'], cal['llindar_temporades']
    clara = len(tip_) >= 4 and len(tip_) / (tip_[-1] - tip_[0] + 1) >= 0.6
    if clara:
        span = tip_[-1] - tip_[0] + 1
        forats = f(t['fin_forats'], len(tip_), span) if len(tip_) < span and not es_est else ''
        a, b = hist_periode(tip_[0], l), hist_periode(tip_[-1], l, True)
        fin = f(t['fin_est'], t['de'] + a, b, lt, nt, forats) if es_est else f(t['fin_ruta_forats' if len(tip_) < span else 'fin_ruta'], t['de'] + a, b, lt, nt, len(tip_), span)
    elif es_est:
        fin = f(t['fin_no_est'], lt, nt)
    else:
        fin = f(t['fin_no_ruta'], max(int(v) for v in cal['per_setmana'].values()), nt)
    fin = '' if mai or pocs else fin[0].upper() + fin[1:]
    cols = HIST_COLORS if es_est else HIST_COLORS_RUTA
    ll = ''.join('<span><i style="background:%s"></i>%s</span>' % (cols[i] if i < 4 else 'repeating-linear-gradient(135deg,#8a94a6 0 2px,#b6bdca 2px 4px)', e(x)) for i, x in enumerate(t['ll']))
    nota = ''
    if not es_est:
        a_ = '<a href="%s" target="_blank" rel="noopener">%s</a>'
        nota = '<p class="peu lh-nota">%s</p>' % f(e(t['nota_ruta']), a_ % ('https://bpa.icgc.cat/?lg=' + l, e(t['bpa'])), a_ % (GEOINDEX[l], e(t['geo'])))
    nordic = '<p class="peu">%s</p>' % e(t['nordic']) if es_est and mena == 'nordic' else ''
    if not es_est and (r.get('_bosc') or {}).get(idd, 0) >= 10:   # la finestra demana el 90 % de la ruta nevada
        nordic = '<p class="peu">%s</p>' % e(f(t['bosc_ruta'], r['_bosc'][idd]))
    if not es_est:
        mostres = len(((r.get('_traces') or {}).get(idd) or {}).get('mostres') or ())
        fora = round(100 * (1 - H['mostres'] / mostres)) if mostres and H.get('mostres') else 0
        ultima = max((x[0] for x in H['temporades'].get(act, ()) if x[1] is not None), default=None)
        if fora >= 5:       # els píxels d'aquí són més grossos i no passen del límit de les zones: no és «tota la ruta»
            nordic += '<p class="peu">%s</p>' % e(f(t['fora_ruta'], fora))
        if ultima and ultima < r['data'] and str(inici_temporada(r['data']).year) == str(act)[:4]:      # al novembre, abans de la primera setmana, «act» encara és la temporada passada
            nordic += '<p class="peu">%s</p>' % e(f(t['ultima'], data_curta(ultima, l), data_curta(r['data'], l)))
    metode = '%scom-funciona.html#historia-llocs' % pre(l)
    if not es_est and fin:        # a les rutes, primer quan sol estar nevada; el recompte de setmanes, a sota
        frase, fin = fin, frase
    return ('  <div class="grafic lh-bloc%s" id="historia">%s<h3>%s %s</h3><p class="lh-frase">%s</p>%s%s'
            '<div class="ll-llegenda lh-ll">%s</div>%s<p class="peu">%s</p>%s'
            '<details class="plec"><summary>%s</summary><p class="peu">%s <a href="%s">%s →</a></p></details><p class="g-fonts" data-fonts="s2"></p><div class="ll-tip lh-tip" hidden></div></div>\n') % (
        '' if es_est else ' lh-ruta', HIST_CSS, e(t['h_est' if es_est else 'h_ruta']), beta(l), e(frase), '<p class="lh-fin">%s</p>' % e(fin) if fin else '', g, ll, nordic,
        e(t['ll_est' if es_est else 'll_ruta']), nota, e(t['mes']), e(f(t['det_est' if es_est else 'det_ruta'], lt, nt)), metode, e(t['metode']))


# =============================== ESCRIU ===============================
def r_de(r, c):
    """r amb la data de la imatge del lloc: la de tota l'àrea o, a les zones de l'est, la d'una passada més nova (llocs.py, Vista)."""
    return dict(r, data=c['data'], data_tot=r['data']) if c.get('data') else r


def prepara(r):
    """Afegeix a «r» el que les pàgines necessiten i no surt de llocs.py. Torna els traçats de les rutes."""
    r['_postal'] = postal_de_avui(r)
    try:
        r['_fotos'] = json.load(open(os.path.join(ARREL, 'dades', 'cims_foto.json'), encoding='utf-8'))
    except (OSError, ValueError):
        r['_fotos'] = {}
    traces = {}
    if r.get('rutes'):
        traces = {x['id']: x for x in json.load(open(os.path.join(ARREL, 'dades', 'rutes', 'rutes.json'), encoding='utf-8'))['rutes']}
    r['_traces'] = traces
    gruix_desat(r, traces)
    r['_rutes_cim'] = {}
    try:   # scripts/bosc.py: % del traçat de cada ruta dins del bosc dens (la neu sota els arbres sovint no es veu)
        r['_bosc'] = json.load(open(os.path.join(ARREL, 'dades', 'bosc', 'index.json'), encoding='utf-8'))['rutes']
    except (OSError, ValueError, KeyError):
        r['_bosc'] = {}
    try:   # scripts/llocs_historia.py (setmanes amb neu de cada temporada); sense el fitxer, les pàgines no porten el bloc
        r['_historia'] = json.load(open(os.path.join(ARREL, 'dades', 'llocs_historia.json'), encoding='utf-8'))
    except (OSError, ValueError):
        r['_historia'] = {}
    for k in sorted(r.get('rutes', {}), key=lambda k: nom_ruta(r['rutes'][k]['nom'], 'ca')):
        if traces.get(k, {}).get('cim_id'):
            r['_rutes_cim'].setdefault(traces[k]['cim_id'], []).append(k)
    return traces


def escriu(r, pistes=None):
    traces = prepara(r)
    for l in IDIOMES:
        P = plantilla(l)
        for carpeta, fn in (('cims', pagina_cim), ('estacions', pagina_est), ('refugis', pagina_refugi)):
            d = os.path.join(ARREL, pre(l) + carpeta)
            os.makedirs(d, exist_ok=True)
            vells = {x for x in os.listdir(d) if x.endswith('.html')}
            for idd, c in r.get(carpeta, {}).items():
                open(os.path.join(d, idd + '.html'), 'w', encoding='utf-8').write(fn(P, r_de(r, c), l, idd, c))
                vells.discard(idd + '.html')
            for v in vells:      # un lloc que ja no surt (p. ex. sense dades) no deixa una pàgina vella
                os.remove(os.path.join(d, v))
        if r.get('rutes'):
            d = os.path.join(ARREL, pre(l) + 'rutes')
            os.makedirs(d, exist_ok=True)
            vells = {x for x in os.listdir(d) if x.endswith('.html')}
            for idd, c in r['rutes'].items():
                open(os.path.join(d, idd + '.html'), 'w', encoding='utf-8').write(pagina_ruta(P, r_de(r, c), l, idd, c, traces[idd]))
                vells.discard(idd + '.html')
            for v in vells:
                os.remove(os.path.join(d, v))
    sitemap(r)
    bloc_muntanya(r)


def bloc_muntanya(r):
    """Enllaços fixos a totes les pàgines dins la secció «On hi ha neu avui» de muntanya.html (muntanya.js hi posa la xifra
    del dia). Fixos perquè Google els vegi; scripts/idiomes.py els passa a es/ i en/."""
    p = os.path.join(ARREL, 'muntanya.html')
    s = open(p, encoding='utf-8').read()
    def llista(carpeta, ordre):
        nom = (lambda t: html.escape(t, quote=False)) if carpeta == 'rutes' else e     # sense &#x27;: idiomes.py els tradueix (i18n/*.json)
        return ''.join('<a href="%s/%s.html" data-ll="%s/%s"><span>%s</span><b></b></a>' % (carpeta, k, carpeta, k, nom(nom_curt(c['nom']) if carpeta == 'refugis' else c['nom']))
                       for k, c in sorted(r.get(carpeta, {}).items(), key=ordre))
    bloc = ('<!-- llocs:inici (generat per scripts/llocs.py) -->\n'
            '  <h3 class="m-h3" id="llocs-estacions">Les estacions d\'esquí %s</h3>\n'
            '  <p class="peu">Part de les pistes amb neu a l\'última imatge clara, sobre el traçat d\'OpenStreetMap.</p>\n'
            '  <div class="ll-altres ll-munt">%s</div>\n'
            '  <h3 class="m-h3" id="llocs-cims">La neu als cims</h3>\n'
            '  <p class="peu">Part del terreny amb neu a cada cim, a l\'última imatge clara.</p>\n'
            '  <div class="ll-altres ll-munt">%s</div>\n'
            '  <h3 class="m-h3" id="llocs-refugis">La neu als refugis</h3>\n'
            '  <p class="peu">Part del terreny amb neu a cada refugi, a l\'última imatge clara.</p>\n'
            '  <div class="ll-altres ll-munt">%s</div>\n'
            '  <h3 class="m-h3" id="llocs-rutes">%s</h3>\n'
            '  <p class="peu">%s</p>\n'
            '  <div class="ll-altres ll-munt ll-rutes">%s</div>\n'
            '  <!-- llocs:fi -->') % (beta('ca'), llista('estacions', lambda kv: kv[1]['nom']), llista('cims', lambda kv: -kv[1]['alt']), llista('refugis', lambda kv: clau_nom('refugis', kv[1]['nom'])),
                                    html.escape(TR['ca']['bloc_h'], quote=False), html.escape(TR['ca']['bloc_p'], quote=False), llista('rutes', lambda kv: clau_nom('rutes', kv[1]['nom'])) if r.get('rutes') else '')
    nou = re.sub(r'<!-- llocs:inici.*?<!-- llocs:fi -->', lambda m: bloc, s, count=1, flags=re.S)
    if nou != s:
        open(p, 'w', encoding='utf-8').write(nou)


def sitemap(r):
    """Afegeix les pàgines al sitemap (només la versió catalana: scripts/idiomes.py hi afegeix es/ i en/; aquí també, per si no s'executa)."""
    p = os.path.join(ARREL, 'sitemap.xml')
    s = open(p, encoding='utf-8').read()
    s = re.sub(r'\s*<url><loc>[^<]*/(?:cims|estacions|refugis|rutes)/[^<]*</loc>.*?</url>', '', s, flags=re.S)
    nous = []
    for carpeta in ('cims', 'estacions', 'refugis', 'rutes'):
        for idd in r.get(carpeta, {}):
            alt = ''.join('<xhtml:link rel="alternate" hreflang="%s" href="%s"/>' % (x, URL + cami(x, carpeta, idd)) for x in IDIOMES)
            for l in IDIOMES:
                nous.append('  <url><loc>%s</loc><lastmod>%s</lastmod><changefreq>daily</changefreq><priority>0.6</priority>%s</url>' % (
                    URL + cami(l, carpeta, idd), r['generat'][:10], alt))
    s = s.replace('</urlset>', '\n'.join(nous) + '\n</urlset>')
    # La portada i «A la muntanya» canvien cada dia amb les mateixes dades: Google fa servir lastmod si és fiable
    dia = r['generat'][:10]
    for pag in ('', 'muntanya.html'):
        for l in IDIOMES:
            loc = re.escape(URL + pre(l) + pag)
            s = re.sub(r'(<url><loc>%s</loc>)(?:<lastmod>[^<]*</lastmod>)?' % loc, lambda m: m.group(1) + '<lastmod>%s</lastmod>' % dia, s)
    open(p, 'w', encoding='utf-8').write(dates_pagines.posa(s))
