"""Textos en castellà i anglès de glaceres.html, incloses les fitxes, gràfics i CSV."""

import json
import re


_TEXTOS = {
    'Imatges de satèl·lit i relleu': ('Imágenes de satélite y relieve', 'Satellite imagery and terrain'),
    'Neu i gel a l’estiu': ('Nieve y hielo en verano', 'Summer snow and ice'),
    '· agost i setembre del 2017 al 2026 ·': ('· agosto y septiembre de 2017 a 2026 ·', '· August and September, 2017–2026 ·'),
    'Perfils del terreny': ('Perfiles del terreno', 'Terrain profiles'),
    'Canvi de gruix del 2020 al 2023': ('Cambio de espesor de 2020 a 2023', 'Thickness change from 2020 to 2023'),
    '· figura 4 retallada per sector ·': ('· figura 4 recortada por sector ·', '· figure 4 cropped by sector ·'),
    'Mapa de les desaparicions': ('Mapa de las desapariciones', 'Map of ice loss sites'),
    '· ubicacions orientatives per zona ·': ('· ubicaciones orientativas por zona ·', '· approximate locations by area ·'),
    'El gel al vessant espanyol': ('El hielo en la vertiente española', 'Ice on the Spanish side'),
    '· recompte propi dels traçats de la figura 1.2.': ('· recuento propio de los trazados de la figura 1.2.', '· our count of outlines in figure 1.2.'),
    'La Maladeta i Alba en nou etapes': ('La Maladeta y Alba en nueve etapas', 'Maladeta and Alba in nine stages'),
    '· figura 3 adaptada i taula 1 ·': ('· figura 3 adaptada y tabla 1 ·', '· adapted figure 3 and table 1 ·'),
    'Fronts de la Maladeta ·': ('Frentes de la Maladeta ·', 'Maladeta glacier fronts ·'),
    'Glaceres del Pirineu · La neu en xifres': (
        'Glaciares del Pirineo · La nieve en cifras',
        'Glaciers of the Pyrenees · Snow in Numbers',
    ),
    'Glaceres del Pirineu': ('Glaciares del Pirineo', 'Glaciers of the Pyrenees'),
    'L’evolució del gel des de 1850': ('Evolución del hielo desde 1850', 'Changes in ice cover since 1850'),
    'Inventari de Jordi Camins · 12 massissos · 93 aparells glacials': (
        'Inventario de Jordi Camins · 12 macizos · 93 aparatos glaciares',
        'Jordi Camins’ inventory · 12 massifs · 93 ice bodies',
    ),
    'La neu en xifres': ('La nieve en cifras', 'Snow in Numbers'),
    'Neu en 3D': ('Nieve en 3D', 'Snow in 3D'),
    'Clima i tendències': ('Clima y tendencias', 'Climate and trends'),
    'Glaceres': ('Glaciares', 'Glaciers'),
    'A la muntanya': ('En la montaña', 'In the mountains'),
    'Hidrologia nival': ('Hidrología nival', 'Snow hydrology'),
    'Laboratori': ('Laboratorio', 'Data lab'),
    'Crònica': ('Crónica', 'Weekly report'),
    'Mètode': ('Método', 'Method'),
    'Com funciona': ('Cómo funciona', 'How it works'),
    'Validació': ('Validación', 'Validation'),
    'Sobre el projecte': ('Sobre el proyecto', 'About'),
    'En aquesta pàgina:': ('En esta página:', 'On this page:'),
    'Ortofotos': ('Ortofotos', 'Orthophotos'),
    'Glaceres al detall': ('Glaciares al detalle', 'Glaciers in detail'),
    'Inventari': ('Inventario', 'Inventory'),
    'Gruix': ('Espesor', 'Ice thickness'),
    'Evolució': ('Evolución', 'Changes over time'),
    'Mapa': ('Mapa', 'Map'),
    'Inventari de 2024 · Tot el Pirineu': (
        'Inventario de 2024 · Todo el Pirineo',
        '2024 inventory · Entire Pyrenees',
    ),
    'Quant gel queda?': ('¿Cuánto hielo queda?', 'How much ice remains?'),
    '130,7': ('130,7', '130.7'),
    'Des de la Petita Edat de Gel, el Pirineu ha perdut el': (
        'Desde la Pequeña Edad de Hielo, el Pirineo ha perdido el',
        'Since the Little Ice Age, the Pyrenees have lost',
    ),
    '94,5 % de la superfície de gel': ('94,5 % de su superficie de hielo', '94.5% of their ice cover'),
    'Cap al 1850': ('Hacia 1850', 'Around 1850'),
    '2.388,7 ha': ('2.388,7 ha', '2,388.7 ha'),
    'El 2024': ('En 2024', 'In 2024'),
    '130,7 ha': ('130,7 ha', '130.7 ha'),
    '42 dels 93 aparells encara tenien gel': (
        '42 de los 93 aparatos aún tenían hielo',
        '42 of the 93 ice bodies still contained ice',
    ),
    'Entre el 1982 i el 1985, Jordi Camins va inventariar 50 glaceres i 43 geleres. El 2024 en quedaven 14 glaceres, 26 geleres i 2 aparells residuals. Els altres 51 havien desaparegut.': (
        'Entre 1982 y 1985, Jordi Camins inventarió 50 glaciares y 43 heleros. En 2024 quedaban 14 glaciares, 26 heleros y 2 aparatos residuales. Los otros 51 habían desaparecido.',
        'Between 1982 and 1985, Jordi Camins recorded 50 glaciers and 43 glacierets. In 2024, 14 glaciers, 26 glacierets and 2 residual ice bodies remained. The other 51 had disappeared.',
    ),
    'Explora l’inventari': ('Explora el inventario', 'Explore the inventory'),
    'Font i mètode de l’OPCC': ('Fuente y método del OPCC', 'OPCC source and methodology'),
    'Abans i ara': ('Antes y ahora', 'Then and now'),
    'Arrossega la barra per comparar els vols': (
        'Arrastra la barra para comparar los vuelos',
        'Drag the slider to compare the surveys',
    ),
    'Perímetres de gel': ('Perímetros del hielo', 'Ice outlines'),
    'Contorn de cada vol': ('Contorno de cada vuelo', 'Outline per survey'),
    'Tria manual': ('Selección manual', 'Manual selection'),
    'Les línies discontínues són referències d’altres dates. No indiquen el límit del gel en el moment del vol.': (
        'Las líneas discontinuas son referencias de otras fechas. No indican el límite del hielo en el momento del vuelo.',
        'Dashed lines show outlines from other dates. They do not mark the ice boundary at the time of the survey.',
    ),
    '≈ Contorn aproximat, digitalitzat a partir de cartografia publicada.': ('≈ Contorno aproximado, digitalizado a partir de cartografía publicada.', '≈ Approximate outline digitised from published maps.'),
    'Els traços continus provenen del mateix vol. Hem digitalitzat els límits històrics de l’ERHIN (MITECO) per a': ('Los trazos continuos proceden del mismo vuelo. Hemos digitalizado los límites históricos del ERHIN (MITECO) para', 'Solid lines correspond to the same aerial survey. We digitised the historical ERHIN (MITECO) outlines for'),
    'la Maladeta (1956)': ('la Maladeta (1956)', 'Maladeta (1956)'),
    'i l’Aneto (1957)': ('y el Aneto (1957)', 'and Aneto (1957)'),
    'El traçat del 2006 de tots dos sectors es basa en les figures I.7 i I.8 de': ('El trazado de 2006 de ambos sectores se basa en las figuras I.7 y I.8 de', 'The 2006 outlines for both sectors are based on figures I.7 and I.8 in'),
    'A Ossoue, els contorns del 1948 i del 1983 provenen de les figures 6 i 7 de': ('En Ossoue, los contornos de 1948 y 1983 proceden de las figuras 6 y 7 de', 'We digitised the 1948 and 1983 outlines of Ossoue from figures 6 and 7 in'),
    'Els contorns digitalitzats són orientatius. La precisió depèn del mapa original i de l’ajust a la foto. No els fem servir per calcular superfícies.': ('Los contornos digitalizados son orientativos. La precisión depende del mapa original y del ajuste a la foto. No los usamos para calcular superficies.', 'Digitised outlines are approximate. Accuracy depends on the original map and its alignment with the photo. We do not use them to calculate areas.'),
    'CSV del sector': ('CSV del sector', 'Sector CSV'),
    'Com s’han de llegir les imatges i els perímetres?': (
        '¿Cómo se interpretan las imágenes y los perímetros?',
        'How do I read the images and outlines?',
    ),
    'El nord és a dalt. Els anys sobre les imatges corresponen als vols. Cada vol es compara amb el contorn disponible més proper en el temps. Per al vol recent de l’IGN es fa servir el més nou. En mode manual pots superposar els mateixos contorns a les dues fotos. La neu estacional, les ombres i els desajustos del relleu poden amagar el límit del gel. A les vores frontereres hi pot haver zones sense fotografia.': (
        'El norte está arriba. Los años sobre las imágenes corresponden a los vuelos. Cada vuelo se compara con el contorno disponible más cercano en el tiempo. Para el vuelo reciente del IGN se usa el más nuevo. En modo manual puedes superponer los mismos contornos en las dos fotos. La nieve estacional, las sombras y los desajustes del relieve pueden ocultar el límite del hielo. En las zonas fronterizas puede haber áreas sin fotografía.',
        'North is at the top. The years above the images refer to the aerial surveys. Each aerial image is paired with the closest available outline in time. The recent IGN image uses the latest outline. In manual mode you can overlay the same outlines on both photos. Seasonal snow, shadows and terrain misalignment may obscure the ice edge. Image coverage may be incomplete near national borders.',
    ),
    'El groc correspon al 9 de setembre de 2000 (GLIMS), el turquesa a l’1 d’octubre de 2011 (RGI) i el rosa a finals de l’estiu de 2023 (CryoPyr). El zoom pot retallar el perímetre. Les àrees són les que publica cada inventari. Els criteris de delimitació i agrupació difereixen entre fonts.': (
        'El amarillo corresponde al 9 de septiembre de 2000 (GLIMS), el turquesa al 1 de octubre de 2011 (RGI) y el rosa a finales del verano de 2023 (CryoPyr). El zoom puede recortar el perímetro. Las áreas son las publicadas por cada inventario. Los criterios de delimitación y agrupación difieren entre fuentes.',
        'Yellow shows the outlines on 9 September 2000 (GLIMS), turquoise on 1 October 2011 (RGI) and pink in late summer 2023 (CryoPyr). Zooming in may crop the outlines. Areas are those published in each inventory. Sources differ in how they draw boundaries and group ice bodies.',
    ),
    'La': ('La', 'The'),
    'cartografia de CryoPyr': ('cartografía de CryoPyr', 'CryoPyr map'),
    'inclou 15 masses de gel que sumen 143,2 ± 1,8 ha segons els autors. Van delimitar el gel a partir d’ortofotos de dron amb una resolució de 20 cm per píxel. Els límits s’han reprojectat a WGS 84 i simplificat amb una tolerància de 35 cm per al visor. Les superfícies en planta i les altituds es mantenen tal com consten a la font. Glacier outlines 2023: Izagirre et al. (2024), CryoPyr/IPE-CSIC,': (
        'incluye 15 masas de hielo que suman 143,2 ± 1,8 ha según los autores. Delimitaron el hielo a partir de ortofotos de dron con una resolución de 20 cm por píxel. Los límites se han reproyectado a WGS 84 y simplificado con una tolerancia de 35 cm para el visor. Las superficies en planta y las altitudes se mantienen tal como constan en la fuente. Glacier outlines 2023: Izagirre et al. (2024), CryoPyr/IPE-CSIC,',
        'shows 15 ice bodies covering a total of 143.2 ± 1.8 ha according to the authors. They mapped the ice using drone orthophotos at a resolution of 20 cm per pixel. The outlines were reprojected to WGS 84 and simplified with a tolerance of 35 cm for the viewer. Areas in plan view and elevations are as published in the source. Glacier outlines 2023: Izagirre et al. (2024), CryoPyr/IPE-CSIC,',
    ),
    'Fonts cartogràfiques del': ('Fuentes cartográficas del', 'Map data from the'),
    'servidor GLIMS': ('servidor GLIMS', 'GLIMS server'),
    'consultades l’1 de gener de 2027. GLIMS i NSIDC,': (
        'consultadas el 1 de enero de 2027. GLIMS y NSIDC,',
        'accessed on 1 January 2027. GLIMS and NSIDC,',
    ),
    ', aportació 715 de l’IPE-CSIC, i RGI Consortium (2017),': (
        ', contribución 715 del IPE-CSIC, y RGI Consortium (2017),',
        ', contribution 715 from IPE-CSIC, and RGI Consortium (2017),',
    ),
    ', regió 11. S’han reprojectat els límits RGI i sumat les àrees publicades dels sectors superior i inferior del Mont Perdut i oriental i occidental de la Maladeta i Seil de la Baque.': (
        ', región 11. Se han reproyectado los límites RGI y sumado las áreas publicadas de los sectores superior e inferior de Mont Perdut y oriental y occidental de la Maladeta y Seil de la Baque.',
        ', region 11. We reprojected the RGI outlines and added the published areas of the upper and lower sectors of Mont Perdut and the eastern and western sectors of Maladeta and Seil de la Baque.',
    ),
    'La taula de Moraine manté el recompte propi del 2023. Pot incloure fragments que CryoPyr compta per separat o exclou, com la Maladeta occidental. Les superfícies dels dos inventaris no se sumen.': (
        'La tabla de Moraine mantiene su propio recuento de 2023. Puede incluir fragmentos que CryoPyr cuenta por separado o excluye, como la Maladeta occidental. No se deben sumar las superficies de ambos inventarios.',
        'The Moraine table uses its own 2023 count. It may include fragments that CryoPyr counts separately or excludes, such as western Maladeta. Do not add the areas from the two inventories together.',
    ),
    'Explora els 93 aparells glacials': ('Explora los 93 aparatos glaciares', 'Explore all 93 ice bodies'),
    'Criosfera Pirineus · 12 massissos': (
        'Criosfera Pirineos · 12 macizos',
        'Pyrenean cryosphere · 12 massifs',
    ),
    'Tots els massissos': ('Todos los macizos', 'All massifs'),
    'Tots els estats': ('Todos los estados', 'All statuses'),
    'Amb gel el 2024': ('Con hielo en 2024', 'With ice in 2024'),
    'Glacera': ('Glaciar', 'Glacier'),
    'Gelera': ('Helero', 'Glacieret'),
    'Residual': ('Residual', 'Residual'),
    'Desapareguts': ('Desaparecidos', 'Disappeared'),
    'Amb ortofotos': ('Con ortofotos', 'With orthophotos'),
    'Neteja els filtres': ('Limpiar filtros', 'Clear filters'),
    'CSV de la selecció': ('CSV de la selección', 'Selection CSV'),
    'Com s’han interpretat les 76 fitxes de l’OPCC?': (
        '¿Cómo se han interpretado las 76 fichas del OPCC?',
        'How did we interpret the 76 OPCC records?',
    ),
    'Hem separat els aparells que comparteixen fitxa i conservat els números originals. Les superfícies de la Petita Edat de Gel són estimacions. Quan una glacera se separa en diverses unitats, indiquem l’àrea conjunta a la nota i deixem buida la dada individual.': (
        'Hemos separado los aparatos que comparten ficha y conservado los números originales. Las superficies de la Pequeña Edad de Hielo son estimaciones. Cuando un glaciar se divide en varias unidades, indicamos la superficie conjunta en la nota y dejamos en blanco el dato individual.',
        'We separated the ice bodies that share a record and kept their original numbers. Areas for the Little Ice Age are estimates. When a glacier splits into several units, we give their combined area in the note and leave the individual value blank.',
    ),
    'Les xifres recents provenen dels textos de cada fitxa, que no sempre indiquen la data de mesura. No s’han de sumar com si fossin una campanya simultània. Les dates d’extinció corresponen a l’observació o catalogació. Un guió indica que no s’ha assignat un valor individual. La neu estacional pot persistir després que desaparegui el gel glacial.': (
        'Las cifras recientes proceden del texto de cada ficha, que no siempre indica la fecha de medición. No deben sumarse como si procedieran de una misma campaña. Las fechas de extinción corresponden a la observación o catalogación. Un guion indica que no se ha asignado un valor individual. La nieve estacional puede persistir tras la desaparición del hielo glaciar.',
        'Recent figures come from the individual records, which do not always give the measurement date. They should not be added up as if they came from a single survey. Disappearance dates refer to the observation or catalogue entry. A dash means no individual value was assigned. Seasonal snow can persist after the glacier ice has disappeared.',
    ),
    'La classificació individual és una interpretació de les descripcions de l’OPCC. Hem agrupat les congestes de gel amb les geleres i separat els aparells residuals. A Montferrat, per exemple, el text descriu una congesta malgrat l’etiqueta de glacera. Hem seguit la descripció. Les fotos i les descripcions completes es poden consultar a': (
        'La clasificación individual es una interpretación de las descripciones del OPCC. Hemos agrupado los neveros de hielo con los heleros y separado los aparatos residuales. En Montferrat, por ejemplo, la ficha describe un nevero aunque lo etiqueta como glaciar. Hemos seguido la descripción. Las fotos y las descripciones completas se pueden consultar en',
        'We classified each ice body by interpreting the OPCC descriptions. We grouped ice patches with glacierets and kept residual ice bodies separate. For example, the Montferrat record describes an ice patch despite the glacier label. We followed the description. Photos and full descriptions are available on',
    ),
    'Criosfera Pirineus': ('Criosfera Pirineos', 'Pyrenean Cryosphere'),
    '. Revisió de gener de 2027.': ('. Revisión de enero de 2027.', '. Reviewed in January 2027.'),
    'Compara els 12 massissos': ('Compara los 12 macizos', 'Compare the 12 massifs'),
    'Tria un massís per filtrar l’inventari. Les dues darreres columnes indiquen hectàrees.': (
        'Elige un macizo para filtrar el inventario. Las dos últimas columnas indican hectáreas.',
        'Choose a massif to filter the inventory. The last two columns show areas in hectares.',
    ),
    'Massís': ('Macizo', 'Massif'),
    'Inici': ('Inicio', 'Initial'),
    'Amb gel': ('Con hielo', 'With ice'),
    'Per a Néouvielle usem les 119,5 ha del text, que permeten reproduir el total pirinenc, en lloc de les 154 ha del destacat. A l’Aneto i la Maladeta, les 48,7 ha de la portada i del text difereixen de les 51,9 ha del destacat. Un guió indica que no hem verificat un total explícit per al massís.': (
        'En Néouvielle usamos las 119,5 ha del texto, con las que se reproduce el total pirenaico, en lugar de las 154 ha del destacado. En el Aneto y la Maladeta, las 48,7 ha de la portada y del texto difieren de las 51,9 ha del destacado. Un guion indica que no hemos verificado un total explícito para el macizo.',
        'For Néouvielle we use the 119.5 ha in the text, which reproduces the total for the Pyrenees, instead of the highlighted figure of 154 ha. For Aneto and Maladeta, the 48.7 ha on the overview page and in the text differ from the highlighted 51.9 ha. A dash means we have not verified an explicit total for the massif.',
    ),
    'Pèrdua de gruix en un any': ('Pérdida de espesor en un año', 'Ice thinning over one year'),
    'Campanya 2025–2026 · IPE-CSIC': ('Campaña 2025–2026 · IPE-CSIC', '2025–2026 survey · IPE-CSIC'),
    '−3,1 m': ('−3,1 m', '−3.1 m'),
    '−2,4 m': ('−2,4 m', '−2.4 m'),
    '−2,3 m': ('−2,3 m', '−2.3 m'),
    'Canvi mitjà del gruix del gel en tres glaceres durant la campanya. A la Llardana, la pèrdua mitjana va ser d’1,5 m. Aquestes mesures de gruix no permeten actualitzar les hectàrees de l’inventari.': (
        'Cambio medio del espesor del hielo en tres glaciares durante la campaña. En la Llardana, la pérdida media fue de 1,5 m. Estas medidas de espesor no permiten actualizar las hectáreas del inventario.',
        'Mean change in ice thickness on three glaciers during the survey. At Llardana the mean loss was 1.5 m. Thickness measurements cannot be used to update the areas in the inventory.',
    ),
    'Quant gel s’ha perdut?': ('¿Cuánto hielo se ha perdido?', 'How much ice has been lost?'),
    'Tot el Pirineu': ('Todo el Pirineo', 'All the Pyrenees'),
    'Massís de la Maladeta': ('Macizo de la Maladeta', 'Maladeta massif'),
    'Aneto · cos principal': ('Aneto · cuerpo principal', 'Aneto · main ice body'),
    'Consulta la font': ('Consulta la fuente', 'View source'),
    'CSV de la sèrie': ('CSV de la serie', 'Series CSV'),
    'Mapa dels perímetres': ('Mapa de perímetros', 'Ice outline map'),
    'Apropa el mapa per veure els límits del gel. El rosa indica el perímetre de finals de l’estiu de 2023. Pots superposar-hi els contorns del 2000 i del 2011. Toca un contorn rosa o un punt per obrir el comparador.': (
        'Amplía el mapa para ver los límites del hielo. El rosa indica el perímetro de finales del verano de 2023. Puedes superponer los contornos de 2000 y 2011. Toca un contorno rosa o un punto para abrir el comparador.',
        'Zoom in to see the ice edges. Pink marks the outlines in late summer 2023. You can overlay the outlines from 2000 and 2011. Tap a pink outline or a point to open the comparison.',
    ),
    'Inventari de Moraine · 2023': ('Inventario de Moraine · 2023', 'Moraine inventory · 2023'),
    'Els punts situen els 17 sectors de Moraine. El blau indica una glacera i l’ocre, gel residual. La capa de CryoPyr delimita 15 masses de gel, entre les quals hi ha el Petit Vignemale. Utilitza un criteri de classificació diferent.': (
        'Los puntos sitúan los 17 sectores de Moraine. El azul indica un glaciar y el ocre, hielo residual. La capa de CryoPyr delimita 15 masas de hielo, entre ellas Petit Vignemale. Utiliza un criterio de clasificación distinto.',
        'Dots mark the 17 Moraine sectors. Blue indicates a glacier and ochre indicates residual ice. The CryoPyr layer outlines 15 ice bodies, including Petit Vignemale. It uses a different classification system.',
    ),
    'glaceres': ('glaciares', 'glaciers'),
    'masses residuals': ('masas residuales', 'residual ice bodies'),
    '162,3 ha': ('162,3 ha', '162.3 ha'),
    'en conjunt': ('en conjunto', 'in total'),
    'Nom': ('Nombre', 'Name'),
    'Estat': ('Estado', 'Status'),
    'Orient.': ('Orient.', 'Aspect'),
    'Com s’han comptat les glaceres?': (
        '¿Cómo se han contado los glaciares?',
        'How were the glaciers counted?',
    ),
    'La classificació de': ('La clasificación de', 'The classification used by'),
    'agrupa fragments sota un mateix nom. Els totals del 2023 i els de l’OPCC del 2024 no són directament comparables. L’inventari de 2023 atribueix 144,4 ha a glaceres i 17,9 ha a gel residual. És una fotografia d’aquell any. L’estat pot haver canviat des d’aleshores.': (
        'agrupa fragmentos bajo un mismo nombre. Los totales de 2023 y los del OPCC de 2024 no son directamente comparables. El inventario de 2023 atribuye 144,4 ha a glaciares y 17,9 ha a hielo residual. Es una imagen de aquel año. El estado puede haber cambiado desde entonces.',
        'groups fragments under a single name. The 2023 totals and the OPCC totals for 2024 are not directly comparable. The 2023 inventory records 144.4 ha of glaciers and 17.9 ha of residual ice. It is a snapshot of that year. Conditions may have changed since then.',
    ),
    'Què va passar amb les petites glaceres de la Maladeta?': (
        '¿Qué pasó con los pequeños glaciares de la Maladeta?',
        'What happened to the small glaciers of Maladeta?',
    ),
    'El 1956, Alba i Llosas ocupaven 0,8 i 2,1 ha. Ja no hi consten amb superfície el 1990. Salenques deixa de tenir superfície registrada el 2011, Coronas el 2020 i Barrancs el 2023. Aquests anys corresponen a observacions, no a la data exacta de desaparició del gel.': (
        'En 1956, Alba y Llosas ocupaban 0,8 y 2,1 ha. En 1990 ya no figuraban con superficie registrada. Salenques dejó de tener superficie registrada en 2011, Coronas en 2020 y Barrancs en 2023. Estos años corresponden a observaciones, no a la fecha exacta de desaparición del hielo.',
        'In 1956, Alba covered 0.8 ha and Llosas 2.1 ha. By 1990 neither had a recorded area. The first observations without a recorded area were in 2011 for Salenques, 2020 for Coronas and 2023 for Barrancs. These are observation years, not the exact dates when the ice disappeared.',
    ),
    'Taula 2 de l’estudi': ('Tabla 2 del estudio', 'Table 2 of the study'),
    'Com funciona?': ('¿Cómo funciona?', 'How does it work?'),
    'Compara ortofotos històriques del Pirineu, consulta els 93 aparells glacials de l’OPCC i explora la superfície de gel des de 1850.': (
        'Compara ortofotos históricas del Pirineo, consulta los 93 aparatos glaciares del OPCC y explora la superficie de hielo desde 1850.',
        'Compare historical orthophotos of the Pyrenees, explore the 93 ice bodies in the OPCC inventory and track ice cover since 1850.',
    ),
    'Pàgines del web': ('Páginas de la web', 'Site pages'),
    'Sector del comparador': ('Sector del comparador', 'Comparison sector'),
    'Vol de l’esquerra': ('Vuelo de la izquierda', 'Left survey'),
    'Vol de la dreta': ('Vuelo de la derecha', 'Right survey'),
    'Amplia el comparador': ('Ampliar el comparador', 'Expand comparison'),
    'Percentatge visible del vol de l’esquerra': (
        'Porcentaje visible del vuelo de la izquierda',
        'Visible percentage of the left survey',
    ),
    'Nom o número': ('Nombre o número', 'Name or number'),
    'Resultats': ('Resultados', 'Results'),
    'Sèrie històrica': ('Serie histórica', 'Historical series'),
    'Mapa de les glaceres del Pirineu': (
        'Mapa de los glaciares del Pirineo',
        'Map of glaciers in the Pyrenees',
    ),
    # Fonts, citació i peu de pàgina
    'Petita Edat de Gel i arxiu fotogràfic': ('Pequeña Edad de Hielo y archivo fotográfico', 'Little Ice Age and photographic archive'),
    '· 93 contorns del Pirineu francès, ≈1820–1850 ·': ('· 93 contornos del Pirineo francés, ≈1820–1850 ·', '· 93 outlines in the French Pyrenees, c. 1820–1850 ·'),
    'Fotografies i cartografia dels 18 sectors': ('Fotografías y cartografía de los 18 sectores', 'Photographs and maps for all 18 sectors'),
    'Fotografies i crèdits de cada imatge': ('Fotografías y créditos de cada imagen', 'Photographs and individual image credits'),
    '· Bibliothèque de Toulouse, AFCEC i Wikimedia Commons.': ('· Bibliothèque de Toulouse, AFCEC y Wikimedia Commons.', '· Bibliothèque de Toulouse, AFCEC and Wikimedia Commons.'),
    'A La neu en xifres elaborem les comparacions i els rànquings a partir dels inventaris i els estudis citats. Les dades i les imatges originals conserven les seves llicències.': (
        'En La neu en xifres elaboramos las comparaciones y las clasificaciones a partir de los inventarios y los estudios citados. Los datos y las imágenes originales conservan sus licencias.',
        'At La neu en xifres we use the inventories and studies cited here to produce the comparisons and rankings. The original data and images retain their own licences.',
    ),
    '· 76 fitxes de Jordi Camins': ('· 76 fichas de Jordi Camins', '· 76 records by Jordi Camins'),
    'Fitxes dels 12 massissos': ('Fichas de los 12 macizos', 'Profiles of the 12 massifs'),
    'Criosfera Pirineus (OPCC)': ('Criosfera Pirineos (OPCC)', 'Criosfera Pirineus (OPCC)'),
    'Fonts dels contorns històrics': ('Fuentes de los contornos históricos', 'Sources of historical outlines'),
    'Mapes de fons': ('Mapas base', 'Basemaps'),
    'Altres referències': ('Otras referencias', 'Further reading'),
    'Informe de campanya 2025–2026': ('Informe de campaña 2025–2026', '2025–2026 field report'),
    'Fonts i detalls': ('Fuentes y detalles', 'Sources and details'),
    'Inventaris': ('Inventarios', 'Inventories'),
    'Jordi Camins · Criosfera Pirineus (OPCC)': ('Jordi Camins · Criosfera Pirineos (OPCC)', 'Jordi Camins · Criosfera Pirineus (OPCC)'),
    '· 93 aparells glacials i estat del gel el 2024.': ('· 93 aparatos glaciares y estado del hielo en 2024.', '· 93 ice bodies and their status in 2024.'),
    '· 17 sectors el 2023 i evolució del conjunt del Pirineu des del 1850.': (
        '· 17 sectores en 2023 y evolución del conjunto del Pirineo desde 1850.',
        '· 17 sectors in 2023 and changes across the Pyrenees since 1850.',
    ),
    'Perímetres del mapa': ('Perímetros del mapa', 'Glacier outlines on the map'),
    'GLIMS i NSIDC': ('GLIMS y NSIDC', 'GLIMS and NSIDC'),
    'Sèries històriques': ('Series históricas', 'Historical series'),
    '· Maladeta, Aneto i Tempestades, taula 2.': ('· Maladeta, Aneto y Tempestades, tabla 2.', '· Maladeta, Aneto and Tempestades, Table 2.'),
    '· Ossoue. Fotografies de L. Gaurier (1911) i P. René (2011), figura 2 ·': (
        '· Ossoue. Fotografías de L. Gaurier (1911) y P. René (2011), figura 2 ·',
        '· Ossoue. Photographs by L. Gaurier (1911) and P. René (2011), Figure 2 ·',
    ),
    'Gruix del gel i clima': ('Espesor del hielo y clima', 'Ice thickness and climate'),
    '· Estat de les glaceres i canvis de gruix fins al 2023.': (
        '· Estado de los glaciares y cambios de espesor hasta 2023.',
        '· Glacier status and changes in ice thickness up to 2023.',
    ),
    'Campanya 2025–2026 de l’IPE-CSIC': ('Campaña 2025–2026 del IPE-CSIC', 'IPE-CSIC 2025–2026 field campaign'),
    '· Ossoue, Aneto, Mont Perdut i Llardana.': ('· Ossoue, Aneto, Monte Perdido y Llardana.', '· Ossoue, Aneto, Mont Perdut and Llardana.'),
    'Neu i temperatura al Pirineu català': ('Nieve y temperatura en el Pirineo catalán', 'Snow and temperature in the Catalan Pyrenees'),
    'Ortofotos i cartografia': ('Ortofotos y cartografía', 'Aerial imagery and maps'),
    'Límits històrics digitalitzats': ('Límites históricos digitalizados', 'Digitised historical outlines'),
    '· ERHIN (MITECO), Pérez-Alberti (2019) i Marti et al. (2015).': (
        '· ERHIN (MITECO), Pérez-Alberti (2019) y Marti et al. (2015).',
        '· ERHIN (MITECO), Pérez-Alberti (2019) and Marti et al. (2015).',
    ),
    'Mapes de fons i relleu': ('Mapas base y relieve', 'Basemaps and terrain'),
    'Fonts revisades el': ('Fuentes revisadas el', 'Sources last checked on'),
    '2 de gener de 2027': ('2 de enero de 2027', '2 January 2027'),
    '· Contingut propi sota llicència': ('· Contenido propio bajo licencia', '· Original content licensed under'),
    'Fonts': ('Fuentes', 'Sources'),
    '· OPCC, Moraine, GLIMS, RGI, CryoPyr, PNOA i IGN France ·': (
        '· OPCC, Moraine, GLIMS, RGI, CryoPyr, PNOA e IGN France ·',
        '· OPCC, Moraine, GLIMS, RGI, CryoPyr, PNOA and IGN France ·',
    ),
    'Com citar-lo': ('Cómo citarlo', 'How to cite'),
    'Premsa': ('Prensa', 'Press'),
}

_TERRITORIS = {
    'Aragó': ('Aragón', 'Aragon'),
    'Catalunya': ('Cataluña', 'Catalonia'),
    'Occitània': ('Occitania', 'Occitania'),
}

_NOTES = {
    'El 1985 encara hi havia esquerdes actives. El 2005 només s’hi observava neu.': (
        'En 1985 todavía había grietas activas. En 2005 solo se observaba nieve.',
        'Active crevasses were still present in 1985. Only snow was observed in 2005.',
    ),
    'El 2006 es va detectar la pèrdua de moviment. El 2021 va deixar de classificar-se com a glacera.': (
        'En 2006 se detectó la pérdida de movimiento. En 2021 dejó de clasificarse como glaciar.',
        'The ice was found to have stopped moving in 2006. It was no longer classified as a glacier in 2021.',
    ),
    'La suma inclou el lòbul occidental (18 ha), l’oriental (5,7 ha) i la gelera superior (2 ha).': (
        'La suma incluye el lóbulo occidental (18 ha), el oriental (5,7 ha) y el helero superior (2 ha).',
        'The total includes the western lobe (18 ha), the eastern lobe (5.7 ha) and the upper glacieret (2 ha).',
    ),
    'Els materials rocosos dificulten distingir el gel restant.': (
        'Los materiales rocosos dificultan distinguir el hielo restante.',
        'Rock debris makes the remaining ice difficult to distinguish.',
    ),
    'Va perdre els darrers indicis de moviment el 2023.': (
        'Perdió los últimos indicios de movimiento en 2023.',
        'The last signs of movement disappeared in 2023.',
    ),
    'Superfície aproximada. El fragment occidental ocupa 0,6 ha.': (
        'Superficie aproximada. El fragmento occidental ocupa 0,6 ha.',
        'Approximate area. The western fragment covers 0.6 ha.',
    ),
    'Mesura del 2024.': ('Medición de 2024.', 'Measured in 2024.'),
    'La fitxa situa la desaparició cap al 1980, abans de l’inventari inicial. La datació és incerta.': (
        'La ficha sitúa la desaparición hacia 1980, antes del inventario inicial. La fecha es incierta.',
        'The record places its disappearance around 1980, before the initial inventory. The date is uncertain.',
    ),
    'El 2023 es va poder confirmar que hi quedava gel.': (
        'En 2023 se pudo confirmar que quedaba hielo.',
        'The presence of remaining ice was confirmed in 2023.',
    ),
    'La fitxa indica un màxim de 0,2 ha.': (
        'La ficha indica un máximo de 0,2 ha.',
        'The record gives a maximum of 0.2 ha.',
    ),
    'La fitxa dona 12,6 ha per al conjunt, incloses restes de diversos sectors. No s’ha utilitzat per calcular la superfície individual.': (
        'La ficha indica 12,6 ha para el conjunto, incluidos los restos de varios sectores. No se ha usado este dato para calcular la superficie individual.',
        'The record gives a total of 12.6 ha, including remnants in several sectors. This figure was not used to calculate the individual area.',
    ),
    'La fitxa estima 1,7 ha el 2025, fora de la campanya de referència.': (
        'La ficha estima 1,7 ha en 2025, fuera de la campaña de referencia.',
        'The record estimates 1.7 ha in 2025, outside the reference survey period.',
    ),
    'La fitxa situa el límit superior en 0,2 ha el 2024.': (
        'La ficha sitúa el límite superior en 0,2 ha en 2024.',
        'The record gives an upper limit of 0.2 ha in 2024.',
    ),
    'S’indica la superfície del massís, que concentra el gel restant en aquest sector.': (
        'Se indica la superficie del macizo, cuyo hielo restante se concentra en este sector.',
        'The figure is for the entire massif, whose remaining ice is concentrated in this sector.',
    ),
}

_JS = {
    'ca-ES': ('es-ES', 'en-GB'),
    'IGN recent': ('IGN reciente', 'Recent IGN'),
    '\\u00a0ha el ': ('\\u00a0ha en ', '\\u00a0ha in '),
    'Any;Nom;Superfície (ha);Font': ('Año;Nombre;Superficie (ha);Fuente', 'Year;Name;Area (ha);Source'),
    'Carregant…': ('Cargando…', 'Loading…'),
    'Vol no disponible. Tria’n un altre.': (
        'Vuelo no disponible. Elige otro.',
        'Survey unavailable. Choose another.',
    ),
    'França': ('Francia', 'France'),
    'Espanya': ('España', 'Spain'),
    'PNOA històric': ('PNOA histórico', 'Historical PNOA'),
    'Variació': ('Variación', 'Change'),
    'Àmbit;Any;Superfície (': ('Ámbito;Año;Superficie (', 'Area covered;Year;Ice area ('),
    ');Font\\n': (');Fuente\\n', ');Source\\n'),
    'Desaparegut': ('Desaparecido', 'Disappeared'),
    '<small>Núm. ': ('<small>Núm. ', '<small>No. '),
    'Desaparició · ': ('Desaparición · ', 'Disappearance · '),
    'Petita Edat de Gel': ('Pequeña Edad de Hielo', 'Little Ice Age'),
    'Referència recent': ('Referencia reciente', 'Recent estimate'),
    ' de 93 · ': (' de 93 · ', ' of 93 · '),
    " amb gel'": (" con hielo'", " with ice'"),
    'Núm.;Nom;Massís;Territori;Estat;Desaparició;PEH (ha);Referència recent (ha, dates variables);Nota;Font': (
        'Núm.;Nombre;Macizo;Territorio;Estado;Desaparición;PEH (ha);Referencia reciente (ha, fechas variables);Nota;Fuente',
        'No.;Name;Massif;Region;Status;Disappearance;LIA (ha);Recent estimate (ha, varying dates);Note;Source',
    ),
    'Cap coincidència. Prova un altre nom o neteja els filtres.': (
        'Sin coincidencias. Prueba otro nombre o limpia los filtros.',
        'No matches. Try another name or clear the filters.',
    ),
    'Moraine recopila estimacions de diversos autors. El 1850 és una reconstrucció i el 1950 inclou extrapolacions. El valor arrodonit de la sèrie de 2023 difereix del recompte detallat de sota.': (
        'Moraine recopila estimaciones de varios autores. El dato de 1850 es una reconstrucción y el de 1950 incluye extrapolaciones. El valor redondeado de la serie de 2023 difiere del recuento detallado de abajo.',
        'Moraine compiles estimates from several authors. The 1850 figure is a reconstruction and the 1950 figure includes extrapolations. The rounded 2023 value in this series differs from the detailed inventory below.',
    ),
    'Massís sencer. Els totals publicats a la taula 2 segueixen un criteri de delimitació diferent del de Moraine.': (
        'Macizo completo. Los totales de la tabla 2 siguen criterios de delimitación distintos de los de Moraine.',
        'Whole massif. The totals in Table 2 use different boundary criteria from those of Moraine.',
    ),
    'Selecció de mesures de Marti et al. (2015), suplement, taula 6. Entre 1953 i 1983 la superfície es va mantenir relativament estable.': (
        'Selección de medidas de Marti et al. (2015), suplemento, tabla 6. Entre 1953 y 1983 la superficie se mantuvo relativamente estable.',
        'Selected measurements from Marti et al. (2015), supplement, Table 6. The area remained relatively stable between 1953 and 1983.',
    ),
    'Després de la fragmentació es mostra el cos principal. Moraine agrega fragments en el seu inventari.': (
        'Tras la fragmentación se muestra el cuerpo principal. Moraine agrupa los fragmentos en su inventario.',
        'After fragmentation, the figures show the main ice body. Moraine groups the fragments in its inventory.',
    ),
    'Superfície publicada per a Tempestades, taula 2.': (
        'Superficie publicada para Tempestades, tabla 2.',
        'Published area for Tempestades, Table 2.',
    ),
    'Amplia el comparador': ('Ampliar el comparador', 'Expand comparison'),
    'Redueix el comparador': ('Reducir el comparador', 'Collapse comparison'),
    'CryoPyr · Estiu de 2023': ('CryoPyr · Verano de 2023', 'CryoPyr · Summer 2023'),
    'Maladeta oriental': ('Maladeta oriental', 'Eastern Maladeta'),
    'CryoPyr no inclou cap perímetre de 2023 per a aquest sector. Això no implica que no hi quedés gel.': (
        'CryoPyr no incluye ningún perímetro de 2023 para este sector. Esto no implica que no quedara hielo.',
        'CryoPyr provides no 2023 outline for this sector. Ice may still have been present.',
    ),
    ' · Orientació ': (' · Orientación ', ' · Aspect '),
    ' · El 2023, Moraine hi va comptabilitzar ': (
        ' · En 2023, Moraine registró ',
        ' · In 2023, Moraine recorded ',
    ),
    '\xa0ha de ': ('\xa0ha de ', '\xa0ha of '),
    "'gel residual'": ("'hielo residual'", "'residual ice'"),
    "'glacera'": ("'glaciar'", "'glacier ice'"),
    ' amb una delimitació pròpia.': (' según su propia delimitación.', ' using its own boundaries.'),
    'Fitxa i fotos de l’OPCC': ('Ficha y fotos del OPCC', 'OPCC record and photos'),
    '>Massís</a>': ('>Macizo</a>', '>Massif</a>'),
    'Ortofotos · ': ('Ortofotos · ', 'Orthophotos · '),
    'Les imatges d’aquest aparell es consulten a l’OPCC. Aquest aparell no té una comparativa pròpia.': (
        'Consulta las imágenes de este aparato en el OPCC. No hay una comparativa específica para este aparato.',
        'Images of this ice body are available from the OPCC. There is no separate comparison for it.',
    ),
    'Punts de Moraine': ('Puntos de Moraine', 'Moraine points'),
}

_UNITAT = re.compile(
    r'A la Petita Edat de Gel, els números ([\d, ]+) formaven una sola unitat de ([\d,]+) ha\.\Z'
)
_DADES = re.compile(r'(const \[items,paths,massNames\]\s*=\s*)(\[.*\]);', re.M)
_ETIQUETES = re.compile(
    r'(<script\b.*?</script\s*>|<style\b.*?</style\s*>|<!--.*?-->|<[^>]+>)', re.S | re.I
)
_ATRIBUTS = re.compile(r'((?:aria-label|content|placeholder|alt|title|value)=")([^"]*)"')


def _unitats(text):
    return re.sub(r'(?<=\d) (?=(?:ha|cm|m|%)(?!\w))', '\u00a0', text)


def _nota(text, i):
    text = ' '.join(text.split())
    grup = _UNITAT.search(text)
    inici = text[:grup.start()].strip() if grup else text
    parts = [_NOTES[inici][i]] if inici else []
    if grup:
        numeros, area = grup.groups()
        numeros = (' y ', ' and ')[i].join(numeros.rsplit(', ', 1))
        if i == 0:
            parts.append(f'Durante la Pequeña Edad de Hielo, los números {numeros} formaban una sola unidad de {area} ha.')
        else:
            area = area.replace(',', '.')
            parts.append(f'During the Little Ice Age, numbers {numeros} formed a single ice body of {area} ha.')
    return _unitats(' '.join(parts))


def _inventari(m, i):
    # Els noms propis són els de l’inventari. No es tradueixen els identificadors ni els enllaços.
    fitxes, enllacos, massissos = json.loads(m[2])
    for fitxa in fitxes:
        fitxa[3] = _TERRITORIS[fitxa[3]][i]
        fitxa[8] = _nota(fitxa[8], i)
    massissos = [('Aneto y Maladeta', 'Aneto and Maladeta')[i] if nom == 'Aneto i Maladeta' else nom
                 for nom in massissos]
    return m[1] + json.dumps([fitxes, enllacos, massissos], ensure_ascii=False) + ';'


def _script(src, i):
    # Els valors d’aquestes opcions també són les claus del filtre per estat.
    literals = {clau: valors[i] for clau, valors in _JS.items()}
    for estat in ('Glacera', 'Gelera'):
        literals[repr(estat)] = repr(_TEXTOS[estat][i])
    if i == 1:
        literals["n.replace('.',',')"] = "n"
        literals["'+o+"] = "'+o.replace(/O/g,'W')+"
    # Una sola passada, amb prioritat per a les capçaleres senceres dels CSV.
    patro = re.compile('|'.join(map(re.escape, sorted(literals, key=len, reverse=True))))
    def tradueix_linia(linia):
        if linia.startswith('const [items,paths,massNames]'):
            return _DADES.sub(lambda m: _inventari(m, i), linia)
        if linia.startswith(('const glaciers=', 'const sites=', 'const cryo=')):
            return linia
        return patro.sub(lambda m: literals[m[0]], linia)
    return ''.join(tradueix_linia(linia) for linia in src.splitlines(keepends=True))


def tradueix(src, idioma):
    """Tradueix la pàgina de les glaceres abans d’afegir enllaços i metadades de cada idioma."""
    if idioma == 'ca':
        return src
    i = {'es': 0, 'en': 1}[idioma]

    def text_visible(text):
        original = ' '.join(text.split())
        if original not in _TEXTOS:
            return text
        return text.replace(text.strip(), _unitats(_TEXTOS[original][i]))

    fragments = _ETIQUETES.split(src)
    for num, fragment in enumerate(fragments):
        if num % 2 == 0:
            fragments[num] = text_visible(fragment)
        elif fragment.startswith('<script'):
            if 'const [items,paths,massNames]' in fragment:
                fragments[num] = _script(fragment, i)
        elif not fragment.startswith(('<style', '<!--')):
            if fragment.startswith('<a '):
                fragment = fragment.replace('https://creativecommons.org/licenses/by/4.0/deed.ca',
                                            f'https://creativecommons.org/licenses/by/4.0/deed.{idioma}')
            if fragment.startswith('<html '):
                fragment = fragment.replace('lang="ca"', f'lang="{idioma}"')
            fragments[num] = _ATRIBUTS.sub(lambda m: m[1] + text_visible(m[2]) + '"', fragment)
    return ''.join(fragments)
