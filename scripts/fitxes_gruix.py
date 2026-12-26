#!/usr/bin/env python3
"""Una pàgina per a cada estació automàtica que mesura el gruix de neu: gruix/NOM.html, també a es/ i en/. No fa servir Earth Engine.

  python3 scripts/fitxes_gruix.py          (cada matí, després de gruix_dies.py: actualitza.yml)

Hi surt el gruix d'ara (el posa fitxa-gruix.js amb la mateixa lectura que el mapa, xema-mapa.js), l'historial, els rècords, els dies amb
neu a terra, els forats i la fiabilitat del sensor.

DADES      dades/gruix/historia_2009_2020.json (XEMA, qualitat/gruix/historia.py), dades/gruix/dies/AAAA.json (des del 2021-22, les
           mateixes del mapa dels dies passats) i dades/gruix/fiabilitat.json. Una xifra per dia: la mediana de les 8 a les 14 h UTC.
ESTACIONS  Les del mapa: la llista FITXES de xema-mapa.js, que també fa l'enllaç des de la finestra de cada punt.
REGLES     - Un hivern va de l'1 de novembre al 31 de maig. Un dia sense cap lectura bona és un forat, mai un zero.
           - Dies amb neu a terra: 10 cm o més (MIN_NEU). Per sota, l'herba i el zero de molts sensors ja fan uns quants centímetres.
           - Un hivern amb menys del 90 % dels dies (MIN_DIES) no entra a la mitjana de dies amb neu, i el seu màxim és «com a mínim».
           - La franja més habitual (del 25 al 75 %) només es dibuixa amb 8 hiverns o més (MIN_FRANJA).
           - No es posa cap nota global de fiabilitat: cada xifra va amb la mediana de totes les estacions, i qui llegeix hi compara.
"""
import datetime as dt
import json
import os
import re
from statistics import median

import unitats

from gruix_sensors import HERBA
from llocs_pagines import ARREL, IDIOMES, MES_CURT, SITE, URL, cami, data_curta, data_llarga, e, endreca, f, nf, num_l, pagina, plantilla, pre, temp_txt, xifra

CARPETA = 'gruix'
MIN_NEU, MIN_DIES, MIN_FRANJA, MIN_FORAT = 10, 0.9, 8, 5
VERSIO_JS = 4
CLASSES = [5, 10, 20, 30, 40, 50, 75, 100, 150, 200]      # les del mapa «Gruix de neu» (gruix.js CLASSES)
COLORS = ['#bfe5fd', '#8fcdf8', '#5aaef0', '#2f86e3', '#2560cc', '#3f3fb8', '#6a2fae', '#94229f', '#bf2888', '#e0507a']
NB = '\u00a0'

T = {
    'ca': {
        'titol': 'Gruix de neu {0} ({1}\u00a0m): ara i historial', 'desc': 'Gruix de neu {0} ({1}\u00a0m): {2}. {3}: {4}. Comparació amb altres hiverns, dies amb neu a terra i fiabilitat.',
        'h1': 'Gruix de neu {0}', 'sub': {'x': '{0}\u00a0m · Estació automàtica del Meteocat (XEMA)', 'a': '{0}\u00a0m · Estació automàtica d\'Andorra'},
        'tec': 'Mesures del sensor de l\'estació · la lectura es posa al dia sola', 'obs': 'Observació en directe', 'llista': 'Estacions que mesuren el gruix',
        'q': 'Quanta neu hi ha {0}?', 'ara': 'Gruix mesurat', 'migdia': 'Gruix del migdia', 'del': '{0} al migdia', 'ventat': 'punt ventat', 'f_res': 'Ha donat dades el {0} dels dies en els {1} últims hiverns acabats; la mediana de les estacions és del {2}.', 'f_res1': 'Ha donat dades el {0} dels dies en l\'únic hivern acabat; la mediana de les estacions és del {2}.', 'f_mes': 'Totes les comprovacions del sensor', 'temp': 'Temperatura', 'vent': 'Vent', 'canvi': 'Canvi en 24 h',
              'frase': 'El {0} al migdia hi havia {1}. ', 'frase_0': 'El {0} al migdia no hi havia neu. ',
        'cmp': 'El mateix dia dels {n} hiverns anteriors amb dades, la mediana és de {m}\u00a0cm: {k} en tenien més.',
        'cmp_cap': 'El mateix dia dels {n} hiverns anteriors amb dades, la mediana és de {m}\u00a0cm: cap no en tenia més.', 'cmp_tots': 'El mateix dia dels {n} hiverns anteriors amb dades, la mediana és de {m}\u00a0cm: tots en tenien més.',
        'cmp_1': 'El mateix dia dels {n} hiverns anteriors amb dades, la mediana és de {m}\u00a0cm: només un en tenia més.',
        'cmp_u': 'Només hi ha un hivern anterior per comparar: el mateix dia n\'hi havia {m}\u00a0cm.',
        'mut': 'Des del {0} no hi ha cap lectura bona de gruix.',
        'g': 'Aquest hivern i els altres', 'g_un': 'Hivern {0}', 'compara': 'Compara amb l\'hivern', 'cap': 'cap',
        'l_ara': 'hivern {0}', 'l_med': 'mediana dels altres', 'l_franja': 'el més habitual', 'l_rang': 'del que menys al que més',
        'g_peu': 'Gruix del migdia, en centímetres. {0}Toca el gràfic per llegir un dia.', 'g_peu_1': 'La franja va del gruix més baix al més alt de cada dia en els altres hiverns. ', 'g_peu_r': 'L\'exterior va del gruix més baix al més alt de cada dia en els altres hiverns. ', 'g_peu_f': 'La franja interior és on cauen la meitat dels hiverns. ',
        'r': 'Rècords de gruix', 'r_max': 'Màxim des del {0}', 'r_ara': 'Màxim d\'aquest hivern', 'r_ara_d': '{0} · {1}\u00a0% del rècord', 'r_dia': 'Màxim un {0}', 'r_dia_d': 'hivern {0}',
        'r_prop': 'Qui s\'hi ha acostat més', 'r_prop_f': 'L\'hivern que més s\'hi ha acostat és el {0}: {1}\u00a0cm el {2}, {3}\u00a0cm menys.', 'r_empat': 'L\'hivern {0} el va igualar: {1}\u00a0cm el {2}.', 'r_nou': 'Aquest hivern ja té el rècord.',
        'r_pocs1': 'Amb un sol hivern de dades acabat, un rècord encara no diu res.', 'r_pocs': 'Amb {0} hiverns de dades, un rècord encara diu poc.', 'r_peu': 'Els màxims són del gruix del migdia, no d\'una lectura solta. L\'estació pot ser més antiga que les dades obertes, que comencen el {0}.', 'r_min': 'com a mínim',
        'd': 'Dies amb neu a terra', 'd_f': 'Aquest hivern, {0} de {1} dies amb {2}\u00a0cm o més, fins al {3}. ', 'd_m': 'A la mateixa data, la mediana dels altres {0} hiverns és de {1} dies.', 'd_tot': ' De l\'1 de novembre al {2}, l\'hivern típic en té {0} de {1}.',
        't_h': 'Hivern', 't_max': 'Màxim', 't_dia': 'Dia', 't_neu': 'Dies amb neu', 't_dades': 'Dies amb dades', 't_cap': 'Tots els hiverns',
        't_peu': 'Dies amb neu: {0}\u00a0cm o més al migdia. Amb asterisc, els hiverns amb menys del 90\u00a0% dels dies: el màxim i els dies amb neu són com a mínim.',
        'c': 'Tot l\'historial, dia a dia', 'c_peu': 'Cada fila és un hivern i cada ratlla, un dia. Les zones ratllades són forats: no hi ha cap lectura bona. Toca-hi per llegir el dia.', 'c_menys': 'menys de 5\u00a0cm', 'c_forat': 'sense dades', 'c_esc': 'Gruix, en cm:',
        'f': 'Fiabilitat del sensor', 'f_in': 'Els {0} últims hiverns acabats, del {1} al {2}. Al costat, la mediana de les {3} estacions, per comparar.', 'f_in1': 'L\'únic hivern acabat, el {1}. Al costat, la mediana de les {3} estacions, per comparar.',
        'f_dies': 'Dies amb dades', 'f_dies_d': 'el forat més llarg, {0} dies ({1}) · mediana: {2}', 'f_dies_0': 'cap forat de més d\'un dia · mediana: {0}', 'f_dies_1': 'cap forat més llarg de {1} dies · mediana: {0}',
        'f_pics': 'Lectures soltes', 'f_pics_v': '{0}\u00a0‰', 'f_pics_d': 'per cada 1.000: salts impossibles, que descartem · mediana: {0}\u00a0‰',
        'f_estiu': 'Què marca sense neu', 'f_estiu_d': 'juliol i agost, 9 de cada 10 dies com a molt; el pitjor estiu, {1}\u00a0cm · mediana: {0}\u00a0cm',
        'f_val': 'Validades pel Meteocat', 'f_val_d': 'les de l\'hivern {0}; en tot el període, {1}\u00a0%', 'f_s2': 'D\'acord amb el satèl·lit', 'f_s2_d': '{0} dies comparats: neu o no neu · <a href="{1}">validació</a>',
        'n_vent': 'El vent s\'emporta la neu d\'aquest punt: de mitjana hi ha menys de la meitat del que correspondria per les altres estacions. El gruix és bo per al sensor, però no representa els voltants.',
        'n_and': 'El servei d\'Andorra publica les lectures en brut i no diu quines ha validat. Les dades de gruix d\'abans del 2021-22 no hi són perquè diversos sensors s\'hi van quedar encallats.',
        'n_pics': 'És un sensor irregular: fa molts salts. El web en treu els que segur que no són neu, però d\'un dia a l\'altre pot ballar uns quants centímetres.',
        'n_zero': 'Sense neu aquest sensor no torna a zero. Els gruixos petits i els dies amb neu poden sortir de més.',
        'n_CG': 'Al maig el sensor mesura l\'herba que creix, i l\'hivern 2024-25 va marcar de 5 a 15\u00a0cm amb la terra nua. No comptem cap dels dos trams.',
        'n_ZE': 'L\'estació és aquí des del setembre del 2023. La que hi havia abans al Port del Comte era en un altre punt, a 2.316\u00a0m, i no les barregem.',
        'n_99130014': 'Dos trams amb un zero fix entre gruixos alts (del 7 al 9 de gener de 2024 i del 29 de març al 18 d\'abril de 2026) compten com a forat.',
        'n_99130019': 'L\'hivern 2022-23 va marcar zero de novembre a maig, amb neu a les estacions veïnes. Compta com a forat.',
        'n_99130025': 'Dos trams amb un zero fix que no era real (del 16 al 27 d\'abril de 2025 i de l\'1 de novembre al 17 de desembre de 2025) compten com a forat.',
        'fo': 'Forats de {0} dies o més ({1})', 'fo_cap': 'Cap forat de {0} dies o més des del {1}.', 'fo_u': '{0}: {1} dies', 'fins': 'del {0} al {1}',
        'com': 'Com ho calculem', 'com_p': [
            '<b>El gruix d\'ara.</b> L\'última lectura bona de l\'estació, la mateixa que surt al mapa de la portada{x: i a meteo.cat}. El gruix del migdia és la mediana de les lectures de les 8 a les 14\u00a0h UTC.',
            '<b>Què descartem.</b> Les lectures que s\'aparten de cop de les d\'abans i de les de després, i els dies que s\'allunyen més de 35\u00a0cm i de la meitat del gruix dels del voltant. {x:Fins al 2020-21 no en descartem cap que el Meteocat hagi validat. Fins al 14 de novembre de 2021 la font dona mil·límetres i els passem a centímetres.}{a:meteo.ad escriu un zero quan perd una lectura: aquests zeros tampoc no compten.}',
            '<b>Forats.</b> Un dia sense cap lectura bona és un forat. No l\'omplim ni el comptem com a zero. Un hivern va de l\'1 de novembre al 31 de maig.',
            '<b>Sense neu.</b> El gruix que el sensor no passa 9 de cada 10 dies de juliol i agost, quan hauria de marcar 0: la mediana dels estius del període.'],
        'font': {'x': 'Dades: Servei Meteorològic de Catalunya (XEMA), al portal de dades obertes de la Generalitat.', 'a': 'Dades obertes del Servei Meteorològic Nacional d\'Andorra.'}, 'of': {'x': 'Fitxa a meteo.cat', 'a': 'Fitxa a meteo.ad'},
        'b_mapa': 'Mapa del gruix de neu', 'b_mapa_d': 'totes les estacions i el gruix estimat al Pirineu', 'b_3d': 'Mira-ho en 3D', 'b_3d_d': 'el relleu i la neu al voltant de l\'estació', 'b_of_d': 'les dades tal com les publica el servei meteorològic',
        'altres': 'Altres estacions', 'altres_d': 'Gruix del migdia del {0}, o de l\'últim dia amb dades. De la més alta a la més baixa.', 'cat': 'Catalunya', 'and': 'Andorra',
        'js': {'sense': 'sense neu', 'lect': '{0}, {1}', 'fa': 'fa més de 3 h', 'igual': 'igual', 'glacat': 'sense dada', 'glacat_d': 'anemòmetre possiblement glaçat', 'ratxa': 'ratxa {0} km/h', 'val': 'validada', 'sv': 'sense validar',
               'res': 'Ara no hi ha cap lectura recent.', 'forat': 'sense dades', 'altres': 'altres hiverns', 'med': 'mediana', 'dirs': ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'], 'g': 'Gràfic del gruix de neu. Fes servir les fletxes per anar dia a dia.', 'c': 'Calendari del gruix de neu. Fes servir les fletxes per anar dia a dia.'},
    },
    'es': {
        'titol': 'Espesor de nieve {0} ({1}\u00a0m): ahora e historial', 'desc': 'Espesor de nieve {0} ({1}\u00a0m): {2}. {3}: {4}. Comparación con otros inviernos, días con nieve en el suelo y fiabilidad.',
        'h1': 'Espesor de nieve {0}', 'sub': {'x': '{0}\u00a0m · Estación automática del Meteocat (XEMA)', 'a': '{0}\u00a0m · Estación automática de Andorra'},
        'tec': 'Medidas del sensor de la estación · la lectura se actualiza sola', 'obs': 'Observación en directo', 'llista': 'Estaciones que miden el espesor',
        'q': '¿Cuánta nieve hay {0}?', 'ara': 'Espesor medido', 'migdia': 'Espesor del mediodía', 'del': '{0} a mediodía', 'ventat': 'punto ventoso', 'f_res': 'Ha dado datos el {0} de los días en los {1} últimos inviernos terminados; la mediana de las estaciones es del {2}.', 'f_res1': 'Ha dado datos el {0} de los días en el único invierno terminado; la mediana de las estaciones es del {2}.', 'f_mes': 'Todas las comprobaciones del sensor', 'temp': 'Temperatura', 'vent': 'Viento', 'canvi': 'Cambio en 24 h',
        'frase': 'El {0} al mediodía había {1}. ', 'frase_0': 'El {0} al mediodía no había nieve. ',
        'cmp': 'El mismo día de los {n} inviernos anteriores con datos, la mediana es de {m}\u00a0cm: {k} tenían más.',
        'cmp_cap': 'El mismo día de los {n} inviernos anteriores con datos, la mediana es de {m}\u00a0cm: ninguno tenía más.', 'cmp_tots': 'El mismo día de los {n} inviernos anteriores con datos, la mediana es de {m}\u00a0cm: todos tenían más.',
        'cmp_1': 'El mismo día de los {n} inviernos anteriores con datos, la mediana es de {m}\u00a0cm: solo uno tenía más.',
        'cmp_u': 'Solo hay un invierno anterior para comparar: el mismo día había {m}\u00a0cm.',
        'mut': 'Desde el {0} no hay ninguna lectura buena de espesor.',
        'g': 'Este invierno y los demás', 'g_un': 'Invierno {0}', 'compara': 'Compara con el invierno', 'cap': 'ninguno',
        'l_ara': 'invierno {0}', 'l_med': 'mediana de los demás', 'l_franja': 'lo más habitual', 'l_rang': 'del que menos al que más',
        'g_peu': 'Espesor del mediodía, en centímetros. {0}Toca el gráfico para leer un día.', 'g_peu_1': 'La franja va del espesor más bajo al más alto de cada día en los demás inviernos. ', 'g_peu_r': 'La exterior va del espesor más bajo al más alto de cada día en los demás inviernos. ', 'g_peu_f': 'La franja interior es donde cae la mitad de los inviernos. ',
        'r': 'Récords de espesor', 'r_max': 'Máximo desde {0}', 'r_ara': 'Máximo de este invierno', 'r_ara_d': '{0} · {1}\u00a0% del récord', 'r_dia': 'Máximo un {0}', 'r_dia_d': 'invierno {0}',
        'r_prop': 'Quién se ha acercado más', 'r_prop_f': 'El invierno que más se ha acercado es el {0}: {1}\u00a0cm el {2}, {3}\u00a0cm menos.', 'r_empat': 'El invierno {0} lo igualó: {1}\u00a0cm el {2}.', 'r_nou': 'Este invierno ya tiene el récord.',
        'r_pocs1': 'Con un solo invierno de datos terminado, un récord todavía no dice nada.', 'r_pocs': 'Con {0} inviernos de datos, un récord todavía dice poco.', 'r_peu': 'Los máximos son del espesor del mediodía, no de una lectura suelta. La estación puede ser más antigua que los datos abiertos, que empiezan en {0}.', 'r_min': 'como mínimo',
        'd': 'Días con nieve en el suelo', 'd_f': 'Este invierno, {0} de {1} días con {2}\u00a0cm o más, hasta el {3}. ', 'd_m': 'En la misma fecha, la mediana de los otros {0} inviernos es de {1} días.', 'd_tot': ' Del 1 de noviembre al {2}, el invierno típico tiene {0} de {1}.',
        't_h': 'Invierno', 't_max': 'Máximo', 't_dia': 'Día', 't_neu': 'Días con nieve', 't_dades': 'Días con datos', 't_cap': 'Todos los inviernos',
        't_peu': 'Días con nieve: {0}\u00a0cm o más al mediodía. Con asterisco, los inviernos con menos del 90\u00a0% de los días: el máximo y los días con nieve son como mínimo.',
        'c': 'Todo el historial, día a día', 'c_peu': 'Cada fila es un invierno y cada raya, un día. Las zonas rayadas son huecos: no hay ninguna lectura buena. Toca para leer el día.', 'c_menys': 'menos de 5\u00a0cm', 'c_forat': 'sin datos', 'c_esc': 'Espesor, en cm:',
        'f': 'Fiabilidad del sensor', 'f_in': 'Los {0} últimos inviernos terminados, de {1} a {2}. Al lado, la mediana de las {3} estaciones, para comparar.', 'f_in1': 'El único invierno terminado, {1}. Al lado, la mediana de las {3} estaciones, para comparar.',
        'f_dies': 'Días con datos', 'f_dies_d': 'el hueco más largo, {0} días ({1}) · mediana: {2}', 'f_dies_0': 'ningún hueco de más de un día · mediana: {0}', 'f_dies_1': 'ningún hueco de más de {1} días · mediana: {0}',
        'f_pics': 'Lecturas sueltas', 'f_pics_v': '{0}\u00a0‰', 'f_pics_d': 'por cada 1.000: saltos imposibles, que descartamos · mediana: {0}\u00a0‰',
        'f_estiu': 'Qué marca sin nieve', 'f_estiu_d': 'julio y agosto, 9 de cada 10 días como mucho; el peor verano, {1}\u00a0cm · mediana: {0}\u00a0cm',
        'f_val': 'Validadas por el Meteocat', 'f_val_d': 'las del invierno {0}; en todo el periodo, {1}\u00a0%', 'f_s2': 'De acuerdo con el satélite', 'f_s2_d': '{0} días comparados: nieve o no nieve · <a href="{1}">validación</a>',
        'n_vent': 'El viento se lleva la nieve de este punto: de media hay menos de la mitad de lo que correspondería por las otras estaciones. El espesor es bueno para el sensor, pero no representa los alrededores.',
        'n_and': 'El servicio de Andorra publica las lecturas en bruto y no dice cuáles ha validado. Los datos de espesor anteriores a 2021-22 no están porque varios sensores se quedaron atascados.',
        'n_pics': 'Es un sensor irregular: da muchos saltos. La web quita los que seguro que no son nieve, pero de un día a otro puede bailar unos cuantos centímetros.',
        'n_zero': 'Sin nieve este sensor no vuelve a cero. Los espesores pequeños y los días con nieve pueden salir de más.',
        'n_CG': 'En mayo el sensor mide la hierba que crece, y el invierno 2024-25 marcó de 5 a 15\u00a0cm con el suelo desnudo. No contamos ninguno de los dos tramos.',
        'n_ZE': 'La estación está aquí desde septiembre de 2023. La que había antes en Port del Comte estaba en otro punto, a 2.316\u00a0m, y no las mezclamos.',
        'n_99130014': 'Dos tramos con un cero fijo entre espesores altos (del 7 al 9 de enero de 2024 y del 29 de marzo al 18 de abril de 2026) cuentan como hueco.',
        'n_99130019': 'El invierno 2022-23 marcó cero de noviembre a mayo, con nieve en las estaciones vecinas. Cuenta como hueco.',
        'n_99130025': 'Dos tramos con un cero fijo que no era real (del 16 al 27 de abril de 2025 y del 1 de noviembre al 17 de diciembre de 2025) cuentan como hueco.',
        'fo': 'Huecos de {0} días o más ({1})', 'fo_cap': 'Ningún hueco de {0} días o más desde {1}.', 'fo_u': '{0}: {1} días', 'fins': 'del {0} al {1}',
        'com': 'Cómo lo calculamos', 'com_p': [
            '<b>El espesor de ahora.</b> La última lectura buena de la estación, la misma que sale en el mapa de la portada{x: y en meteo.cat}. El espesor del mediodía es la mediana de las lecturas de las 8 a las 14\u00a0h UTC.',
            '<b>Qué descartamos.</b> Las lecturas que se apartan de golpe de las de antes y de las de después, y los días que se alejan más de 35\u00a0cm y de la mitad del espesor de los de alrededor. {x:Hasta 2020-21 no descartamos ninguna que el Meteocat haya validado. Hasta el 14 de noviembre de 2021 la fuente da milímetros y los pasamos a centímetros.}{a:meteo.ad escribe un cero cuando pierde una lectura: esos ceros tampoco cuentan.}',
            '<b>Huecos.</b> Un día sin ninguna lectura buena es un hueco. No lo rellenamos ni lo contamos como cero. Un invierno va del 1 de noviembre al 31 de mayo.',
            '<b>Sin nieve.</b> El espesor que el sensor no supera 9 de cada 10 días de julio y agosto, cuando debería marcar 0: la mediana de los veranos del periodo.'],
        'font': {'x': 'Datos: Servei Meteorològic de Catalunya (XEMA), en el portal de datos abiertos de la Generalitat.', 'a': 'Datos abiertos del Servei Meteorològic Nacional d\'Andorra.'}, 'of': {'x': 'Ficha en meteo.cat', 'a': 'Ficha en meteo.ad'},
        'b_mapa': 'Mapa del espesor de nieve', 'b_mapa_d': 'todas las estaciones y el espesor estimado en el Pirineo', 'b_3d': 'Míralo en 3D', 'b_3d_d': 'el relieve y la nieve alrededor de la estación', 'b_of_d': 'los datos tal como los publica el servicio meteorológico',
        'altres': 'Otras estaciones', 'altres_d': 'Espesor del mediodía del {0}, o del último día con datos. De la más alta a la más baja.', 'cat': 'Cataluña', 'and': 'Andorra',
        'js': {'sense': 'sin nieve', 'lect': '{0}, {1}', 'fa': 'hace más de 3 h', 'igual': 'igual', 'glacat': 'sin dato', 'glacat_d': 'anemómetro posiblemente helado', 'ratxa': 'racha {0} km/h', 'val': 'validada', 'sv': 'sin validar',
               'res': 'Ahora no hay ninguna lectura reciente.', 'forat': 'sin datos', 'altres': 'otros inviernos', 'med': 'mediana', 'dirs': ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'], 'g': 'Gráfico del espesor de nieve. Usa las flechas para ir día a día.', 'c': 'Calendario del espesor de nieve. Usa las flechas para ir día a día.'},
    },
    'en': {
        'titol': 'Snow depth {0} ({1}\u00a0m): now and history', 'desc': 'Snow depth {0} ({1}\u00a0m): {2}. {3}: {4}. Comparison with other winters, days with snow on the ground and reliability.',
        'h1': 'Snow depth {0}', 'sub': {'x': '{0}\u00a0m · Meteocat automatic station (XEMA)', 'a': '{0}\u00a0m · Automatic station in Andorra'},
        'tec': 'Measured by the station sensor · the reading updates by itself', 'obs': 'Live observations', 'llista': 'Stations that measure snow depth',
        'q': 'How much snow is there {0}?', 'ara': 'Measured depth', 'migdia': 'Midday depth', 'del': '{0}, midday', 'ventat': 'windy spot', 'f_res': 'It returned data on {0} of the days in the last {1} complete winters; the median across stations is {2}.', 'f_res1': 'It returned data on {0} of the days in the only complete winter; the median across stations is {2}.', 'f_mes': 'All the sensor checks', 'temp': 'Temperature', 'vent': 'Wind', 'canvi': 'Change in 24 h',
        'frase': 'At midday on {0} there were {1}. ', 'frase_0': 'At midday on {0} there was no snow. ',
        'cmp': 'On the same day of the {n} previous winters with data, the median is {m}\u00a0cm: {k} had more.',
        'cmp_cap': 'On the same day of the {n} previous winters with data, the median is {m}\u00a0cm: none had more.', 'cmp_tots': 'On the same day of the {n} previous winters with data, the median is {m}\u00a0cm: all of them had more.',
        'cmp_1': 'On the same day of the {n} previous winters with data, the median is {m}\u00a0cm: only one had more.',
        'cmp_u': 'There is only one previous winter to compare with: on the same day it had {m}\u00a0cm.',
        'mut': 'There have been no good depth readings since {0}.',
        'g': 'This winter and the others', 'g_un': 'Winter {0}', 'compara': 'Compare with winter', 'cap': 'none',
        'l_ara': 'winter {0}', 'l_med': 'median of the others', 'l_franja': 'most usual', 'l_rang': 'from lowest to highest',
        'g_peu': 'Midday depth, in centimetres. {0}Tap the chart to read a day.', 'g_peu_1': 'The band runs from the lowest to the highest depth of each day in the other winters. ', 'g_peu_r': 'The outer one runs from the lowest to the highest depth of each day in the other winters. ', 'g_peu_f': 'The inner band is where half of the winters fall. ',
        'r': 'Depth records', 'r_max': 'Maximum since {0}', 'r_ara': 'Maximum this winter', 'r_ara_d': '{0} · {1}\u00a0% of record', 'r_dia': 'Maximum on {0}', 'r_dia_d': 'winter {0}',
        'r_prop': 'Closest to the record', 'r_prop_f': 'The winter that came closest is {0}: {1}\u00a0cm on {2}, {3}\u00a0cm less.', 'r_empat': 'The winter of {0} equalled it: {1}\u00a0cm on {2}.', 'r_nou': 'This winter already holds the record.',
        'r_pocs1': 'With a single complete winter of data, a record says nothing yet.', 'r_pocs': 'With {0} winters of data, a record does not say much yet.', 'r_peu': 'Maximums are for the midday depth, not for a single reading. The station may be older than the open data, which start in {0}.', 'r_min': 'at least',
        'd': 'Days with snow on the ground', 'd_f': 'This winter, {0} of {1} days with {2}\u00a0cm or more, up to {3}. ', 'd_m': 'By the same date, the median of the other {0} winters is {1} days.', 'd_tot': ' From 1 November to {2}, a typical winter has {0} of {1}.',
        't_h': 'Winter', 't_max': 'Maximum', 't_dia': 'Day', 't_neu': 'Days with snow', 't_dades': 'Days with data', 't_cap': 'All winters',
        't_peu': 'Days with snow: {0}\u00a0cm or more at midday. An asterisk marks winters with less than 90\u00a0% of the days: the maximum and the days with snow are minimum values.',
        'c': 'The whole history, day by day', 'c_peu': 'Each row is a winter and each line a day. Hatched areas are gaps: there is no good reading. Tap to read the day.', 'c_menys': 'less than 5\u00a0cm', 'c_forat': 'no data', 'c_esc': 'Depth, in cm:',
        'f': 'Sensor reliability', 'f_in': 'The last {0} complete winters, {1} to {2}. Alongside, the median of the {3} stations, for comparison.', 'f_in1': 'The only complete winter, {1}. Alongside, the median of the {3} stations, for comparison.',
        'f_dies': 'Days with data', 'f_dies_d': 'longest gap, {0} days ({1}) · median: {2}', 'f_dies_0': 'no gap longer than one day · median: {0}', 'f_dies_1': 'no gap longer than {1} days · median: {0}',
        'f_pics': 'Isolated readings', 'f_pics_v': '{0}\u00a0‰', 'f_pics_d': 'per 1,000: impossible jumps, which we discard · median: {0}\u00a0‰',
        'f_estiu': 'What it reads without snow', 'f_estiu_d': 'July and August, at most, 9 days out of 10; worst summer, {1}\u00a0cm · median: {0}\u00a0cm',
        'f_val': 'Validated by Meteocat', 'f_val_d': 'those of winter {0}; over the whole period, {1}\u00a0%', 'f_s2': 'Agreement with the satellite', 'f_s2_d': '{0} days compared: snow or no snow · <a href="{1}">validation</a>',
        'n_vent': 'Wind strips the snow from this spot: on average there is less than half of what the other stations would suggest. The depth is right for the sensor, but it does not represent the surroundings.',
        'n_and': 'The Andorran service publishes raw readings and does not say which ones it has validated. Depth data from before 2021-22 are left out because several sensors got stuck.',
        'n_pics': 'This is an erratic sensor with many jumps. The site removes those that cannot be snow, but it may still wobble by a few centimetres from one day to the next.',
        'n_zero': 'Without snow this sensor does not go back to zero. Small depths and days with snow may be overstated.',
        'n_CG': 'In May the sensor measures the growing grass, and in winter 2024-25 it read 5 to 15\u00a0cm over bare ground. We count neither stretch.',
        'n_ZE': 'The station has been here since September 2023. The earlier one at Port del Comte stood at another spot, at 2,316\u00a0m, and we do not mix them.',
        'n_99130014': 'Two stretches stuck at zero between high depths (7 to 9 January 2024 and 29 March to 18 April 2026) count as a gap.',
        'n_99130019': 'In winter 2022-23 it read zero from November to May, with snow at the neighbouring stations. It counts as a gap.',
        'n_99130025': 'Two stretches stuck at a false zero (16 to 27 April 2025 and 1 November to 17 December 2025) count as a gap.',
        'fo': 'Gaps of {0} days or more ({1})', 'fo_cap': 'No gap of {0} days or more since {1}.', 'fo_u': '{0}: {1} days', 'fins': '{0} to {1}',
        'com': 'How we calculate it', 'com_p': [
            '<b>Depth now.</b> The latest good reading from the station, the same as on the home page map{x: and on meteo.cat}. The midday depth is the median of the readings from 8 to 14\u00a0h UTC.',
            '<b>What we discard.</b> Readings that suddenly depart from those before and after, and days more than 35\u00a0cm and half the depth away from those around them. {x:Up to 2020-21 we discard none that Meteocat has validated. Up to 14 November 2021 the source gives millimetres, which we convert to centimetres.}{a:meteo.ad writes a zero when it loses a reading: those zeros do not count either.}',
            '<b>Gaps.</b> A day without a single good reading is a gap. We neither fill it in nor count it as zero. A winter runs from 1 November to 31 May.',
            '<b>Without snow.</b> The depth the sensor does not exceed on 9 out of 10 days in July and August, when it should read 0: the median of the summers in the period.'],
        'font': {'x': 'Data: Catalan Meteorological Service (XEMA), from the Catalan Government\'s open data portal.', 'a': 'Open data from the Andorran National Meteorological Service.'}, 'of': {'x': 'Station page on meteo.cat', 'a': 'Station page on meteo.ad'},
        'b_mapa': 'Snow depth map', 'b_mapa_d': 'every station and the estimated depth in the Pyrenees', 'b_3d': 'See it in 3D', 'b_3d_d': 'the terrain and the snow around the station', 'b_of_d': 'the data as published by the weather service',
        'altres': 'Other stations', 'altres_d': 'Midday depth on {0}, or on the last day with data. From highest to lowest.', 'cat': 'Catalonia', 'and': 'Andorra',
        'js': {'sense': 'no snow', 'lect': '{0}, {1}', 'fa': 'over 3 h ago', 'igual': 'no change', 'glacat': 'no data', 'glacat_d': 'anemometer possibly frozen', 'ratxa': 'gust {0} km/h', 'val': 'validated', 'sv': 'not validated',
               'res': 'There is no recent reading right now.', 'forat': 'no data', 'altres': 'other winters', 'med': 'median', 'dirs': ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'], 'g': 'Snow depth chart. Use the arrow keys to move day by day.', 'c': 'Snow depth calendar. Use the arrow keys to move day by day.'},
    }}


def _durs(x):
    """Tots els textos amb la xifra i la unitat unides («24 h» quedava partit al mòbil)."""
    return unitats.text(x) if isinstance(x, str) else {k: _durs(v) for k, v in x.items()} if isinstance(x, dict) else type(x)(map(_durs, x)) if isinstance(x, (list, tuple)) else x


T = _durs(T)
CSS = ('<style>'
       '.fg-frase{margin:12px 0 4px;font-size:1.02rem}.fg-ara .valor{font-size:2.6rem}.fg-ara .valor.fg-txt{font-size:1.7rem}'
       '.fg-bloc{margin-top:18px}.fg-caixa{position:relative;margin-top:6px}.fg-caixa svg{display:block;width:100%;touch-action:pan-y}.fg-caixa :is(.fg-g,.fg-c):focus-visible{outline:2px solid var(--neu);outline-offset:2px;border-radius:4px}'
       '.fg-g{min-height:280px}.fg-c{min-height:var(--h,200px)}'
       '.fg-alt{fill:none;stroke:#c2410c;stroke-width:2;stroke-linejoin:round}:root[data-tema="fosc"] .fg-alt{stroke:#fdba74}'
       '@media (prefers-color-scheme:dark){:root:not([data-tema="clar"]) .fg-alt{stroke:#fdba74}}'
       '.fg-guia{stroke:var(--text);stroke-width:1;opacity:.55}.fg-buit{fill:var(--terra)}.fg-ratlla{stroke:var(--suau);stroke-width:1.2}'
       '.fg-tria{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:8px 0 0;font-size:.9rem}.fg-tria select{min-height:44px;font:inherit}'
       '.fg-esc{display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px;margin:8px 0 2px;font-size:.78rem;color:var(--suau)}.fg-esc span{display:inline-flex;align-items:center;gap:5px;white-space:nowrap}'
       '.fg-esc i{width:16px;height:12px;border-radius:2px;display:inline-block;box-shadow:inset 0 0 0 1px var(--targeta-vora)}'
       '.fg-esc .fg-sense{background:repeating-linear-gradient(135deg,var(--suau) 0 1.2px,transparent 1.2px 4px)}'
       '.fg-taula td,.fg-taula th{white-space:nowrap}.fg-taula .fg-b{display:inline-block;height:8px;border-radius:4px;background:var(--neu);opacity:.75;margin-left:8px;vertical-align:1px}'
       '.fg-vent{margin:8px 0 0;padding-left:12px;border-left:3px solid var(--neu)}.fg-anys{margin-top:8px}#altres .ll-altres b::before{background:var(--gx,var(--terra));box-shadow:0 0 0 1px color-mix(in srgb,var(--suau) 55%,transparent)}:is(#fg-ara,#records .estat) .detall{text-align:start}'
       '.fg-forats{columns:2 260px;font-size:.88rem;color:var(--suau)}'
       '.ll-altres a{min-height:44px;box-sizing:border-box}'
       '.ll-altres small{display:block;color:var(--suau);font-size:.78rem}'
       '@media (max-width:600px){.fg-taula .fg-b{display:none}.fg-taula :is(td,th){padding-left:6px;padding-right:6px}.fg-taula thead th{white-space:normal;vertical-align:bottom}:is(#fiabilitat,#records) .estat>.xifra{padding:10px 12px}}'
       '@media (max-width:360px){.fg-taula{font-size:.76rem}.fg-taula :is(td,th){padding-left:3px;padding-right:3px}}'
       '@media (max-width:345px){.fg-taula{font-size:.72rem;letter-spacing:-.01em}.fg-taula :is(td,th):last-child{padding-right:6px}}'
       '</style>')


def fitxes():
    """{codi: nom de la pàgina}: la llista FITXES de xema-mapa.js, la mateixa que fa els enllaços del mapa."""
    s = open(os.path.join(ARREL, 'xema-mapa.js'), encoding='utf-8').read()
    bloc = re.search(r'var FITXES = \{(.*?)\};', s, re.S).group(1)
    return dict(re.findall(r"'?(\w+)'?: '([\w-]+)'", bloc))


def llegeix(*p):
    return json.load(open(os.path.join(ARREL, *p), encoding='utf-8'))


def hiverns():
    """({codi: {'nom', 'z', 'lat', 'lon'}}, {codi: {any: [cm o None per dia]}}) de tots els hiverns."""
    est, H = {}, {}
    for c, x in llegeix('dades', 'gruix', 'historia_2009_2020.json').items():
        H[c] = {int(y): g for y, g in x.items()}
    d = os.path.join('dades', 'gruix', 'dies')
    for nom in sorted(os.listdir(os.path.join(ARREL, d))):
        for c, x in llegeix(d, nom)['est'].items():
            est[c] = {'nom': x['n'], 'z': x['z'], 'lat': x['lat'], 'lon': x['lon']}
            if any(v is not None for v in x['g']):
                H.setdefault(c, {})[int(nom[:4])] = x['g']
    return est, H


def dia(y, i):
    return dt.date(y, 11, 1) + dt.timedelta(i)


def n_dies(y, codi):
    """Dies de l'hivern que compten: fins al 31 de maig, o fins que hi creix l'herba."""
    return (dt.date(y + 1, 5 if 5 in HERBA.get(codi, ()) else 6, 1) - dt.date(y, 11, 1)).days


def index_dia(y, d):
    """Posició d'un dia del calendari dins l'hivern y (el 29 de febrer, el 28 els anys que no n'hi ha)."""
    a = y if d.month >= 11 else y + 1
    try:
        return (dt.date(a, d.month, d.day) - dt.date(y, 11, 1)).days
    except ValueError:
        return (dt.date(a, 2, 28) - dt.date(y, 11, 1)).days


def quantil(v, q):
    v = sorted(v)
    k = (len(v) - 1) * q
    i = int(k)
    return v[i] + (v[min(i + 1, len(v) - 1)] - v[i]) * (k - i)


def resum(codi, H, ultim):
    """Tot el que surt a la fitxa d'una estació. ultim: l'últim dia de l'historial (ahir, o el 31 de maig)."""
    anys = sorted(H)
    any_ = ultim.year - (ultim.month < 11)
    files, forats = [], []
    for y in anys:
        n = n_dies(y, codi) if y < any_ else min(n_dies(y, codi), (ultim - dt.date(y, 11, 1)).days + 1)
        g = (H[y] + [None] * n)[:n]
        ini = next(i for i, v in enumerate(g) if v is not None) if y == anys[0] and any(v is not None for v in g) else 0      # el primer hivern compta des que hi ha estació
        bons = [(v, -i) for i, v in enumerate(g) if v is not None]
        if not bons:
            continue
        mx, k = max(bons)
        files.append({'any': y, 'max': mx, 'dia': dia(y, -k), 'neu': sum(v >= MIN_NEU for v, _ in bons), 'dades': len(bons), 'de': n, 'complet': len(bons) >= MIN_DIES * n, 'g': g})
        i = ini
        while i < n:
            if g[i] is None:
                j = i
                while j < n and g[j] is None:
                    j += 1
                forats.append((dia(y, i), dia(y, j - 1), j - i))
                i = j
            else:
                i += 1
    R = {'any': any_, 'files': files, 'forats': forats}
    ara = files[-1] if files and files[-1]['any'] == any_ else None
    altres = [x for x in files if x['any'] != any_]
    R['ara'], R['altres'] = ara, altres
    # L'últim dia amb dades, i el mateix dia dels altres hiverns
    darrer = files[-1]
    i = max(k for k, v in enumerate(darrer['g']) if v is not None)
    R['darrer'] = dia(darrer['any'], i), darrer['g'][i]
    if ara:
        d = R['darrer'][0]
        R['mateix'] = [(x['g'][index_dia(x['any'], d)], x['any']) for x in altres if index_dia(x['any'], d) < len(x['g']) and x['g'][index_dia(x['any'], d)] is not None]
        # Dies amb neu fins a la mateixa data: només els hiverns que hi arriben amb el 90 % dels dies
        m = len(ara['g'])
        R['fins'] = [sum(v is not None and v >= MIN_NEU for v in x['g'][:m]) for x in altres if sum(v is not None for v in x['g'][:m]) >= MIN_DIES * m]
    R['tot'] = [x['neu'] for x in altres if x['complet']]
    return R


def fiabilitat(codi, R, F):
    """Les xifres de fiabilitat dels últims hiverns acabats (dades/gruix/fiabilitat.json) més els dies amb dades."""
    x = F['est'][codi]
    fs = [r for r in R['files'] if r['any'] in x['hiverns']]
    perduts = [y for y in x['hiverns'] if y not in [r['any'] for r in fs]]       # un hivern sencer sense dades bones
    n, de = sum(r['dades'] for r in fs), sum(r['de'] for r in fs) + sum(n_dies(y, codi) for y in perduts)
    fo = [q for q in R['forats'] if q[0].year - (q[0].month < 11) in x['hiverns']] + [(dia(y, 0), dia(y, n_dies(y, codi) - 1), n_dies(y, codi)) for y in perduts]
    return dict(x, dies=100 * n / de, forat=max(fo, key=lambda q: q[2]) if fo else None, perduts=perduts)


def breu(d, l):
    m = MES_CURT[l][(d.month - 11) % 12]
    return '%d%s%s' % (d.day, NB, m)


def curta(d, l):
    return data_curta(d.isoformat(), l)


def llarga(d, l):
    return data_llarga(d.isoformat(), l)


def cm(v, l):
    return nf(v, l) + NB + 'cm'


def color(v):
    """El punt de cada estació, del color del seu gruix al mapa; per sota de 5 cm, el gris de «menys de 5 cm»."""
    k = [c for q, c in zip(CLASSES, COLORS) if v >= q]
    return ' style="--gx:%s"' % k[-1] if k else ''


def pct(v):
    return '%d%s%%' % (100 if v >= 99.95 else min(99, round(v)), NB)      # 100 % només si no hi falta cap dia


def segons(t, a):
    """Trossos {x:…} només per a la XEMA i {a:…} només per a Andorra."""
    return re.sub(r'\{([xa]):([^}]*)\}', lambda m: m.group(2) if (m.group(1) == 'a') == a else '', t)


def vora(nom):
    return nom[0].upper() + nom[1:]


def nom_l(nom, l):
    """El nom sol, amb majúscula; en castellà i anglès, sense l'article català («el Port del Comte» -> «Port del Comte»)."""
    return vora(nom if l == 'ca' else re.sub(r'^el ', '', nom))


# «a la Bonaigua», «al Lac Redon»: els noms que en una frase porten article. La resta, «a Boí», «en Boí», «at Boí»
A_LLOC = {'ca': {'Z1': 'a la Bonaigua', 'Z9': 'al Cadí Nord', 'VS': 'al Lac Redon', 'ZE': 'al Port del Comte', '99130012': 'al Bony de les Neres', '99130013': "a les Fonts d'Arinsal",
                 '99130019': 'a la Tossa Espiolets', '99130022': 'al Coll Ordino', '99130023': 'a la Solana', '99130025': 'al Coll Pa'}, 'es': {'Z1': 'en la Bonaigua'}, 'en': {}}


def a_lloc(codi, nom, l):
    return A_LLOC[l].get(codi) or {'ca': 'a ', 'es': 'en ', 'en': 'at '}[l] + nom_l(nom, l)


def frase(R, l, codi):
    t = T[l]
    d, v = R['darrer']
    s = f(t['frase'], curta(d, l), cm(v, l)) if v >= 1 else f(t['frase_0'], curta(d, l))
    if l == 'ca' and d.day in (1, 11):
        s = "L'" + s[3:]
    m = R.get('mateix') or []
    if len(m) == 1:
        s += t['cmp_u'].replace('{m}', nf(m[0][0], l))
    elif m:
        k = sum(x > v for x, _ in m)
        clau = 'cmp_cap' if k == 0 else 'cmp_tots' if k == len(m) else 'cmp_1' if k == 1 else 'cmp'
        s += t[clau].replace('{n}', str(len(m))).replace('{m}', nf(median(x for x, _ in m), l)).replace('{k}', str(k))
    return s


def amb_dia(v, d, l):
    return '%s\u00a0cm (%s)' % (nf(v, l), llarga(d, l))


def bloc_records(R, l):
    t = T[l]
    fs = sorted(R['files'], key=lambda r: -r['max'])
    top, ara = fs[0], R['ara']
    ks = [xifra(f(t['r_max'], R['files'][0]['any']), cm(top['max'], l), e(llarga(top['dia'], l)))]
    if ara and ara is not top and top['max']:
        ks.append(xifra(t['r_ara'], cm(ara['max'], l), e(f(t['r_ara_d'], breu(ara['dia'], l), round(100 * ara['max'] / top['max'])))))
    if R.get('mateix'):
        v, y = max(R['mateix'])
        ks.append(xifra(f(t['r_dia'], curta(R['darrer'][0], l)), cm(v, l), e(f(t['r_dia_d'], temp_txt(y)))))
    s = '<div class="estat">%s</div>' % endreca(ks)
    p = []
    if ara is top:
        p.append(t['r_nou'])
    segon = next((r for r in fs if r is not top and r is not ara), None)
    if segon and len(R['altres']) >= 3:
        q = segon
        dif = top['max'] - q['max']
        p.append(f(t['r_prop_f' if dif else 'r_empat'], temp_txt(q['any']), nf(q['max'], l), llarga(q['dia'], l), nf(dif, l)))
    if len(R['altres']) < MIN_FRANJA:
        p.append(t['r_pocs1'] if len(R['altres']) == 1 else f(t['r_pocs'], len(R['altres'])))
    p = ' '.join(p)
    if l == 'ca':
        p = re.sub(r'\bel (1|11) ', r"l'\1 ", p)
    return s + '<p>%s</p><p class="peu">%s</p>' % (e(p), e(f(t['r_peu'], 2009)))


def bloc_dies(R, l, codi):
    t, ara, p = T[l], R['ara'], ''
    if ara:
        p = f(t['d_f'], ara['neu'], ara['dades'], MIN_NEU, curta(dia(ara['any'], len(ara['g']) - 1), l))
        if len(R['fins']) >= 3:
            p += f(t['d_m'], len(R['fins']), nf(median(R['fins']), l))
    if len(R['tot']) >= 3:
        fi = dia(2021, n_dies(2021, codi) - 1)
        p += f(t['d_tot'], nf(median(R['tot']), l), n_dies(2021, codi), curta(fi, l))
    if l == 'ca':
        p = re.sub(r'\bal (1|11) ', r"a l'\1 ", p)
    mx = max(r['neu'] for r in R['files']) or 1
    files = ''.join('<tr%s><th scope="row">%s%s</th><td class="n">%s</td><td>%s</td><td class="n">%d<span class="fg-b" style="width:%dpx"></span></td><td class="n">%s</td></tr>' % (
        ' class="triada"' if r is ara else '', temp_txt(r['any']), '' if r['complet'] else '*', cm(r['max'], l), breu(r['dia'], l) if r['max'] else '–', r['neu'], round(60 * r['neu'] / mx),
        pct(100 * r['dades'] / r['de'])) for r in reversed(R['files']))
    return ('<p>%s</p><details class="plec fg-anys"><summary>%s</summary><div class="taula-wrap"><table class="taula fg-taula"><thead><tr><th>%s</th><th class="n">%s</th><th>%s</th><th class="n">%s</th><th class="n">%s</th></tr></thead><tbody>%s</tbody></table></div><p class="peu">%s</p></details>') % (
        e(p.strip()), e(t['t_cap']), *(e(t[k]) for k in ('t_h', 't_max', 't_dia', 't_neu', 't_dades')), files, e(f(t['t_peu'], MIN_NEU)))


def tram(q, l):
    a, b, n = q
    s = f(T[l]['fins'], llarga(a, l) if a.year != b.year else curta(a, l), llarga(b, l))
    return s if l != 'ca' else re.sub(r'\bdel (1|11) ', r"de l'\1 ", re.sub(r'\bal (1|11) ', r"a l'\1 ", s))


def bloc_fiabilitat(codi, a, R, B, med, S2, l):
    t, x = T[l], B
    hs = x['hiverns']
    s = '<p>%s</p>' % e(f(t['f_in1'] if len(hs) == 1 else t['f_in'], len(hs), temp_txt(hs[0]), temp_txt(hs[-1]), med['n']))
    fo, md = x['forat'], pct(med['dies'])
    det = f(t['f_dies_0'], md) if not fo or fo[2] < 2 else f(t['f_dies_1'], md, fo[2]) if fo[2] < MIN_FORAT else f(t['f_dies_d'], fo[2], tram(fo, l), md)
    ks = [xifra(t['f_dies'], pct(x['dies']), e(det)),
          xifra(t['f_pics'], f(t['f_pics_v'], num_l(x['pics'], l)), e(f(t['f_pics_d'], num_l(med['pics'], l)))),
          xifra(t['f_estiu'], cm(x['estiu'], l), e(f(t['f_estiu_d'], nf(med['estiu'], l), nf(x['estiu_pitjor'], l))))]
    if not a:
        ks.append(xifra(t['f_val'], '%d%s%%' % (x['validades_ultim'], NB), e(f(t['f_val_d'], temp_txt(hs[-1]), x['validades'])) if len(hs) > 1 else e(f(t['r_dia_d'], temp_txt(hs[-1])))))
    if codi in S2:
        n, ex = S2[codi]
        ks.append(xifra(t['f_s2'], '%d%s%%' % (round(100 * ex), NB), f(t['f_s2_d'], n, pre(l) + ('andorra/' if a else 'validacio.html'))))
    s += '<div class="estat">%s</div>' % endreca(ks)
    # A la vista, el resum i els avisos propis d'aquest sensor; les comprovacions, plegades
    s = '<p>%s</p>' % e(f(t['f_res1' if len(hs) == 1 else 'f_res'], pct(x['dies']), len(hs), md)) + '{notes}<details class="plec"><summary>%s</summary>%s</details>' % (e(t['f_mes']), s)
    notes = [k for k, si in (('n_and', a), ('n_pics', x['pics'] >= 5), ('n_zero', x['estiu'] >= MIN_NEU), ('n_' + codi, 'n_' + codi in t)) if si]
    s = s.replace('{notes}', ''.join('<p>%s</p>' % e(t[k]) for k in notes), 1)
    grans = sorted((q for q in R['forats'] + [(dia(y, 0), dia(y, n_dies(y, codi) - 1), n_dies(y, codi)) for y in x['perduts']] if q[2] >= MIN_FORAT), reverse=True)
    if grans:
        s += '<details class="plec"><summary>%s</summary><ul class="fg-forats">%s</ul></details>' % (
            e(f(t['fo'], MIN_FORAT, len(grans))), ''.join('<li>%s</li>' % e(f(t['fo_u'], tram(q, l)[0].upper() + tram(q, l)[1:], q[2])) for q in grans))
    else:
        s += '<p class="peu">%s</p>' % e(f(t['fo_cap'], MIN_FORAT, R['files'][0]['any']))
    return s


def dades_js(codi, a, R, l):
    """Tot el que necessita fitxa-gruix.js per dibuixar i per a la lectura d'ara."""
    return {'codi': codi, 'andorra': a, 'any': R['any'], 'ara': bool(R['ara']), 'franja': len(R['altres']) >= MIN_FRANJA,
            'H': {str(r['any']): r['g'] for r in R['files']}, 'classes': CLASSES, 'colors': COLORS, 'mesos': MES_CURT[l][:7], 't': T[l]['js'], 'l': l}


def html_pagina(P, l, codi, E, R, tot):
    t, x, a = T[l], E[codi], len(codi) > 2
    k, idd = 'a' if a else 'x', tot['slug'][codi]
    nom = nom_l(x['nom'], l)
    d, v = R['darrer']
    z = nf(x['z'], l)
    url = URL + cami(l, CARPETA, idd)
    ks = [xifra(t['ara'], cm(v, l) if v >= 1 else e(t['js']['sense']), e(f(t['del'], curta(d, l)))).replace('class="xifra"', 'class="xifra fg-ara" id="fg-ara"', 1).replace('class="valor"', 'class="valor%s"' % ('' if v >= 1 else ' fg-txt'), 1)] + \
         [xifra(t[q], '–', '').replace(' ll-ample"', '" id="fg-%s"' % q, 1) for q in ('canvi', 'temp', 'vent')]
    font = 'smn' if a else 'xema'
    pan = lambda idb, tit, cos, fonts=font: '<div class="grafic fg-bloc" id="%s"><h3>%s</h3>%s<p class="g-fonts" data-fonts="%s"></p></div>' % (idb, e(tit), cos, fonts)
    mut = (tot['ultim'] - d).days
    ops = ''.join('<option value="%d">%s</option>' % (r['any'], temp_txt(r['any'])) for r in reversed(R['altres']))
    llegenda = ('<div class="ll-llegenda"><span><i class="ll-q-meva"></i>%s</span>%s%s</div>') % (
        e(f(t['l_ara'], temp_txt(R['any']))), '<span><i class="ll-q-mitj"></i>%s</span>' % e(t['l_med']) if len(R['altres']) > 1 else '',
        ('<span><i class="ll-q-banda"></i>%s</span>' % e(t['l_franja']) if len(R['altres']) >= MIN_FRANJA else '') + ('<span><i class="ll-q-rang"></i>%s</span>' % e(t['l_rang']) if len(R['altres']) > 1 else ''))
    graf = '<div class="fg-caixa"><div class="fg-g" id="fg-graf"></div><div class="ll-tip" aria-live="polite" hidden></div></div>%s' % llegenda
    graf += '<label class="fg-tria">%s <select id="fg-altre"><option value="">%s</option>%s</select></label><p class="peu">%s</p>' % (
        e(t['compara']), e(t['cap']), ops, e(f(t['g_peu'], (t['g_peu_f'] if len(R['altres']) >= MIN_FRANJA else '') + ((t['g_peu_r'] if len(R['altres']) >= MIN_FRANJA else t['g_peu_1']) if len(R['altres']) > 1 else ''))))
    esc = '<div class="fg-esc"><span>%s</span><span><i style="background:var(--terra)"></i>%s</span>%s<span><i class="fg-sense"></i>%s</span></div>' % (
        e(t['c_esc']), e(t['c_menys']), ''.join('<span><i style="background:%s"></i>%s</span>' % (c, str(q) + ('+' if q == 200 else '')) for q, c in zip(CLASSES, COLORS)), e(t['c_forat']))
    cal = '<div class="fg-caixa"><div class="fg-c" id="fg-cal" style="--h:%dpx"></div><div class="ll-tip" aria-live="polite" hidden></div></div>%s<p class="peu">%s</p>' % (24 + 18 * len(R['files']), esc, e(t['c_peu']))
    of = 'https://www.meteo.ad/estacions/' + codi if a else 'https://www.meteo.cat/observacions/xema/dades?codi=' + codi
    boto = '<a class="v3d-obre" href="%s"%s>%s %s<small>%s</small></a>'
    botons = '<div class="ll-botons">%s%s%s</div>' % (
        boto % (pre(l) + 'index.html#gruix', '', e(t['b_mapa']), '→', e(t['b_mapa_d'])),
        boto % (pre(l) + 'neu3d.html#ll=%.4f,%.4f&amp;zm=13.4&amp;p=62' % (x['lat'], x['lon']), '', e(t['b_3d']), '→', e(t['b_3d_d'])),
        boto % (of, ' target="_blank" rel="noopener"', e(t['of'][k]), '↗', e(t['b_of_d'])))
    grups = ''
    for et, g in (('cat', False), ('and', True)):
        cs = sorted((c for c in tot['slug'] if (len(c) > 2) == g and c != codi and c in tot['R']), key=lambda c: -E[c]['z'])
        grups += '<h3>%s</h3><nav class="ll-altres" aria-label="%s">%s</nav>' % (e(t[et]), e(t['altres'] + ' · ' + t[et]), ''.join(
            '<a href="%s"%s><span>%s<small>%s%sm%s</small></span><b>%s</b></a>' % (cami(l, CARPETA, tot['slug'][c]), color(tot['R'][c]['darrer'][1]), e(nom_l(E[c]['nom'], l)), nf(E[c]['z'], l), NB, ' · ' + e(t['ventat']) if c in tot['vent'] else '', cm(tot['R'][c]['darrer'][1], l)) for c in cs))
    cos = ('<section class="dades ll-pag" id="estacio">%s\n  <p class="ll-molla"><a href="%sindex.html#observacio">%s</a> › <a href="%s#altres">%s</a> › <span>%s</span></p>\n  <h2>%s</h2>\n'
           '  <div class="estat" data-xifres>%s</div>\n  <p class="fg-frase">%s</p>%s\n  %s\n  %s\n  %s\n  %s\n  %s\n'
           '  <details class="plec" id="com"><summary>%s</summary>%s<p>%s</p></details>\n  %s\n</section>\n'
           '<section class="dades" id="altres" data-nosnippet>\n  <h2>%s</h2>\n  <p class="peu">%s</p>\n  %s\n</section>') % (
        CSS, pre(l), e(t['obs']), cami(l, CARPETA, idd), e(t['llista']), e(nom), e(f(t['q'], a_lloc(codi, x['nom'], l))), ''.join(ks), e(frase(R, l, codi)),
        ('<p>%s</p>' % e(f(t['mut'], curta(d, l))) if R['ara'] and mut > 2 else '') + ('<p class="fg-vent">%s</p>' % e(t['n_vent']) if codi in tot['vent'] else ''),
        pan('hivern', t['g'] if R['ara'] else f(t['g_un'], temp_txt(R['any'])), graf), pan('records', t['r'], bloc_records(R, l)), pan('dies', t['d'], bloc_dies(R, l, codi)), pan('historial', t['c'], cal),
        pan('fiabilitat', t['f'], bloc_fiabilitat(codi, a, R, tot['B'][codi], tot['med'], tot['S2'], l), font + (' s2' if codi in tot['S2'] else '')),
        e(t['com']), ''.join('<p>%s</p>' % segons(p, a) for p in t['com_p']), e(t['font'][k]), botons, e(t['altres']), e(f(t['altres_d'], curta(tot['ultim'], l))), grups)
    molles = [(t['obs'], URL + pre(l) + 'index.html#observacio'), (nom, url)]
    jsonld = {'@context': 'https://schema.org', '@graph': [
        {'@type': 'WebPage', '@id': url, 'url': url, 'name': f(t['h1'], a_lloc(codi, x['nom'], l)), 'inLanguage': l, 'isPartOf': {'@type': 'WebSite', 'name': SITE[l], 'url': URL + pre(l)}, 'dateModified': tot['ultim'].isoformat(),
         'about': {'@type': 'Place', 'name': nom, 'geo': {'@type': 'GeoCoordinates', 'latitude': x['lat'], 'longitude': x['lon'], 'elevation': x['z']}}},
        {'@type': 'BreadcrumbList', 'itemListElement': [{'@type': 'ListItem', 'position': i + 1, 'name': n, 'item': u} for i, (n, u) in enumerate(molles)]}]}
    versio = re.search(r"'(xema-mapa\.js\?v=\d+)'", open(os.path.join(ARREL, 'index.html'), encoding='utf-8').read()).group(1)
    scripts = '<script>window.FITXA = %s;</script>\n<script src="%s" defer></script>\n<script src="fitxa-gruix.js?v=%d" defer></script>\n' % (
        json.dumps(dades_js(codi, a, R, l), ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/'), versio, VERSIO_JS)
    top = max(R['files'], key=lambda r: r['max'])      # a la descripció (el que ensenya Google), la xifra i el rècord amb la data
    return pagina(P, l, CARPETA, idd, f(t['titol'], a_lloc(codi, x['nom'], l)).replace('{1}', z), f(t['desc'], a_lloc(codi, x['nom'], l)).replace('{1}', z)
                  .replace('{2}', amb_dia(v, d, l)).replace('{3}', f(t['r_max'], R['files'][0]['any'])).replace('{4}', amb_dia(top['max'], top['dia'], l)),
                  f(t['h1'], a_lloc(codi, x['nom'], l)), f(t['sub'][k], z), t['tec'], cos, jsonld, {}, scripts)


def satellit():
    """{codi: (comparacions, encert)} de la validació de la neu del satèl·lit amb les estacions."""
    out = {}
    for x in llegeix('dades', 'validacio.json')['estacions']:
        if x.get('s2', {}).get('n'):
            out[x['codi']] = x['s2']['n'], x['s2']['exactitud']
    for x in llegeix('andorra', 'dades', 'validacio.json')['estacions']:
        if x.get('n'):
            out[x['codi']] = x['n'], x['exactitud']
    return out


def sitemap(slugs, dia_):
    p = os.path.join(ARREL, 'sitemap.xml')
    s = open(p, encoding='utf-8').read()
    s = re.sub(r'\s*<url><loc>[^<]*/%s/[^<]*</loc>.*?</url>' % CARPETA, '', s, flags=re.S)
    nous = []
    for idd in slugs:
        alt = ''.join('<xhtml:link rel="alternate" hreflang="%s" href="%s"/>' % (x, URL + cami(x, CARPETA, idd)) for x in IDIOMES)
        nous += ['  <url><loc>%s</loc><lastmod>%s</lastmod><changefreq>daily</changefreq><priority>0.6</priority>%s</url>' % (URL + cami(l, CARPETA, idd), dia_, alt) for l in IDIOMES]
    open(p, 'w', encoding='utf-8').write(s.replace('</urlset>', '\n'.join(nous) + '\n</urlset>'))


def calcula():
    E, H = hiverns()
    slug = fitxes()
    ultims = sorted(os.listdir(os.path.join(ARREL, 'dades', 'gruix', 'dies')))[-1]
    n = max(len(x['g']) for x in llegeix('dades', 'gruix', 'dies', ultims)['est'].values())
    ultim = dia(int(ultims[:4]), n - 1)
    F = llegeix('dades', 'gruix', 'fiabilitat.json')
    R = {c: resum(c, H[c], ultim) for c in slug if c in H and c in F['est']}
    B = {c: fiabilitat(c, r, F) for c, r in R.items()}
    med = {k: median(x[k] for x in B.values()) for k in ('dies', 'pics', 'estiu')}
    med['n'] = len(B)
    vent = {c for c, x in llegeix('dades', 'gruix_v6.json')['est'].items() if x.get('vent')}
    return E, {'slug': slug, 'ultim': ultim, 'R': R, 'B': B, 'med': med, 'S2': satellit(), 'vent': vent}


def main():
    E, tot = calcula()
    for l in IDIOMES:
        P = plantilla(l)
        d = os.path.join(ARREL, pre(l) + CARPETA)
        os.makedirs(d, exist_ok=True)
        vells = {x for x in os.listdir(d) if x.endswith('.html')}
        for c, r in tot['R'].items():
            open(os.path.join(d, tot['slug'][c] + '.html'), 'w', encoding='utf-8').write(html_pagina(P, l, c, E, r, tot))
            vells.discard(tot['slug'][c] + '.html')
        for v in vells:
            os.remove(os.path.join(d, v))
    sitemap([tot['slug'][c] for c in tot['R']], tot['ultim'].isoformat())
    print(len(tot['R']), 'fitxes, dades fins al', tot['ultim'])


if __name__ == '__main__':
    main()
