/* Laboratori de dades: compara variables, zones, temporades i fonts.
   Tot es calcula al navegador amb els mateixos JSON que la resta del web (cap crida a Earth Engine).
   Regles del web: Sentinel-2 primer; MODIS i ERA5-Land només com a context; BETA a les estimacions no validades. */
(function () {
  'use strict';
  var ZONA_TOTA = "Tota l'àrea";
  // Nom que es veu (el mateix a tot el web); les claus de les dades continuen sent «Tota l'àrea»
  function nomVisible(z) { return z === ZONA_TOTA ? 'Tot el Pirineu català' : z; }
  function nomZ(z) { return tt(nomVisible(z)); }   // en l'idioma de la pàgina, per posar-lo dins d'una frase o d'un fitxer
  var MESOS = ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'];
  var NOMS_BONS = { 'Ribagor�ana': 'Ribagorçana', 'Puigpedr�s': 'Puigpedrós', 'Cad�': 'Cadí', 'Moixer�': 'Moixeró' };
  var DIA = 86400000, MAX_CORBES = 6;
  var PAS_COMP = 1, N_COMP = neuS2.N;            // com a la portada: dia a dia de l'1 de novembre a l'1 de juny
  var MIN_PCT_COTA = 2, MIN_R2_COTA = 0.7;   // com a la portada: la cota només es dona si és fiable
  // Colors que també es distingeixen amb daltonisme: ho comprova .github/scripts/prova_colors.py
  var PAL_C = ['#1f6feb', '#e8590c', '#3ea354', '#4731c4', '#c41c5d', '#077a88'];
  var PAL_F = ['#5aa2ff', '#ff8a65', '#9efaa4', '#865ee8', '#f65184', '#4dcfe6'];
  var BETA = '<a class="beta" href="com-funciona.html#estat-validacio" title="Estimació encara no validada. Mira l\'estat de validació de cada dada.">BETA</a>';

  // ---------- frases amb valors: es tradueixen aquí (els textos fixos els tradueix i18n/idioma.js amb i18n/*.json)
  var IDI = (document.documentElement.lang || 'ca').slice(0, 2);
  var FR = {
    '{0}, {1}: {2}, el {3}\u00a0% de l\'habitual.': ['{0}, {1}: {2}, el {3}\u00a0% de lo habitual.', '{0}, {1}: {2}, {3}\u00a0% of normal.'],
    '{0}, {1}: {2}, {3} més que l\'habitual.': ['{0}, {1}: {2}, {3} más que lo habitual.', '{0}, {1}: {2}, {3} above normal.'],
    '{0}, {1}: {2}, {3} menys que l\'habitual.': ['{0}, {1}: {2}, {3} menos que lo habitual.', '{0}, {1}: {2}, {3} below normal.'],
    '{0}, {1}: {2}, com l\'habitual.': ['{0}, {1}: {2}, como lo habitual.', '{0}, {1}: {2}, about normal.'],
    '{0}, {1}: {2}.': ['{0}, {1}: {2}.', '{0}, {1}: {2}.'],
    'imatge del {0}': ['imagen del {0}', 'image of {0}'],
    '{0}, a la mateixa data: {1}.': ['{0}, en la misma fecha: {1}.', '{0}, on the same date: {1}.'],
    '{0}: màxim de {1} ({2}).': ['{0}: máximo de {1} ({2}).', '{0}: peak of {1} ({2}).'],
    '{0}: mitjana de {1}.': ['{0}: media de {1}.', '{0}: average of {1}.'],
    '{0}: total de {1}.': ['{0}: total de {1}.', '{0}: total of {1}.'],
    '{0}: de mitjana, {1} més que l\'habitual.': ['{0}: de media, {1} más que lo habitual.', '{0}: on average, {1} above normal.'],
    '{0}: de mitjana, {1} menys que l\'habitual.': ['{0}: de media, {1} menos que lo habitual.', '{0}: on average, {1} below normal.'],
    '{0}: de mitjana, com l\'habitual.': ['{0}: de media, como lo habitual.', '{0}: on average, about normal.'],
    '{0} · {1}: el valor més alt és de la temporada {2} ({3}) i el més baix, de la {4} ({5}).': ['{0} · {1}: el valor más alto es de la temporada {2} ({3}) y el más bajo, de la {4} ({5}).', '{0} · {1}: highest in the {2} season ({3}) and lowest in {4} ({5}).'],
    '{0} · {1}: la més tardana va ser la temporada {2} ({3}) i la més primerenca, la {4} ({5}).': ['{0} · {1}: la más tardía fue la temporada {2} ({3}) y la más temprana, la {4} ({5}).', '{0} · {1}: latest in the {2} season ({3}) and earliest in {4} ({5}).'],
    'Van junts: quan un puja, l\'altre també sol pujar (r = {0}, {1} temporades acabades).': ['Van juntos: cuando uno sube, el otro también suele subir (r = {0}, {1} temporadas terminadas).', 'They go together: when one rises, the other usually rises too (r = {0}, {1} finished seasons).'],
    'Van al revés: quan un puja, l\'altre sol baixar (r = {0}, {1} temporades acabades).': ['Van al revés: cuando uno sube, el otro suele bajar (r = {0}, {1} temporadas terminadas).', 'They go opposite ways: when one rises, the other usually falls (r = {0}, {1} finished seasons).'],
    'Van junts només en part: quan un puja, l\'altre puja sovint, però no sempre (r = {0}, {1} temporades acabades).': ['Van juntos solo en parte: cuando uno sube, el otro sube a menudo, pero no siempre (r = {0}, {1} temporadas terminadas).', 'They go together only in part: when one rises, the other often does, but not always (r = {0}, {1} finished seasons).'],
    'Van al revés només en part: quan un puja, l\'altre baixa sovint, però no sempre (r = {0}, {1} temporades acabades).': ['Van al revés solo en parte: cuando uno sube, el otro baja a menudo, pero no siempre (r = {0}, {1} temporadas terminadas).', 'They go opposite ways only in part: when one rises, the other often falls, but not always (r = {0}, {1} finished seasons).'],
    'No hi ha cap relació clara entre tots dos (r = {0}, {1} temporades acabades).': ['No hay ninguna relación clara entre los dos (r = {0}, {1} temporadas terminadas).', 'There is no clear relationship between the two (r = {0}, {1} finished seasons).'],
    'Totes dues xifres surten del mateix model, ERA5-Land: la relació diu com es comporta el model, i cap mesura no la confirma.': ['Las dos cifras salen del mismo modelo, ERA5-Land: la relación dice cómo se comporta el modelo, y ninguna medida la confirma.', 'Both figures come from the same model, ERA5-Land: the relationship shows how the model behaves, and no measurement confirms it.'],
    'Relació no vol dir causa.': ['Relación no significa causa.', 'Correlation is not causation.'],
    '{0}: sense dades a prop d\'aquesta data.': ['{0}: sin datos cerca de esta fecha.', '{0}: no data near this date.'],
    'La temporada a cada zona': ['La temporada en cada zona', 'The season in each zone'],
    'quasi gens': ['casi nada', 'hardly any'],
    'sense canvi clar': ['sin cambio claro', 'no clear change'],
    'Marge en un punt': ['Margen en un punto', 'Range at any one point'],
    'de {0} a {1}\u00a0cm': ['de {0} a {1}\u00a0cm', '{0} to {1}\u00a0cm'],
    'Canvi en 24\u00a0h': ['Cambio en 24\u00a0h', 'Change in 24\u00a0h'],
    'Canvi en 7 dies': ['Cambio en 7 días', 'Change in 7 days'],
    'Cota de neu a la zona': ['Cota de nieve en la zona', 'Snow line in the zone'],
    'Cota de neu a la zona · {0}': ['Cota de nieve en la zona · {0}', 'Snow line in the zone · {0}'],
    'Són de dies diferents. Amb la mateixa imatge ({0}), {1} tenia un {2}\u00a0% nevat i {3}, un {4}\u00a0%.': ['Son de días distintos. Con la misma imagen ({0}), {1} tenía un {2}\u00a0% nevado y {3}, un {4}\u00a0%.', 'They are from different days. In the same image ({0}), {1} was {2}\u00a0% snow-covered and {3}, {4}\u00a0%.'],
    'Les dues xifres són de dies diferents: no les comparem.': ['Las dos cifras son de días distintos: no las comparamos.', 'The two figures are from different days, so they are not compared.'],
    'Mesurat a {0}, en 7 dies': ['Medido en {0}, en 7 días', 'Measured at {0}, in 7 days'],
    'de gruix estimat ara, 500\u00a0m al voltant del cim ({0}\u00a0m)': ['de espesor estimado ahora, 500\u00a0m alrededor de la cumbre ({0}\u00a0m)', 'estimated depth now, within 500\u00a0m of the summit ({0}\u00a0m)'],
    'de gruix estimat ara a la part alta de les pistes (uns {0}\u00a0m)': ['de espesor estimado ahora en la parte alta de las pistas (unos {0}\u00a0m)', 'estimated depth now on the upper pistes (about {0}\u00a0m)'],
    'El gruix estimat de cada dia': ['El espesor estimado de cada día', 'Estimated depth day by day'],
    'La cota de neu a la zona de cada lloc': ['La cota de nieve en la zona de cada lugar', 'The snow line in the zone of each place'],
    'El càlcul dona el mateix gruix a tots dos llocs.': ['El cálculo da el mismo espesor en los dos lugares.', 'The estimate gives the same depth in both places.'],
    '{0} surt amb uns {1}\u00a0cm més, però el càlcul falla uns {2}\u00a0cm de mitjana: no es pot dir quin dels dos en té més.': ['{0} sale con unos {1}\u00a0cm más, pero el cálculo falla unos {2}\u00a0cm de media: no se puede decir cuál de los dos tiene más.', '{0} comes out about {1}\u00a0cm deeper, but the estimate is off by about {2}\u00a0cm on average, so we cannot say which of the two has more.'],
    '{0} surt amb uns {1}\u00a0cm més. Amb una diferència així, el càlcul encerta quin lloc en té més unes 8 de cada 10 vegades.': ['{0} sale con unos {1}\u00a0cm más. Con una diferencia así, el cálculo acierta qué lugar tiene más unas 8 de cada 10 veces.', '{0} comes out about {1}\u00a0cm deeper. With a gap this size, the estimate picks the right place about 8 times out of 10.'],
    'Cims': ['Cumbres', 'Peaks'],
    'Estacions d\'esquí': ['Estaciones de esquí', 'Ski resorts'],
    'Ara no es pot calcular el gruix: falten lectures de les estacions.': ['Ahora no se puede calcular el espesor: faltan lecturas de las estaciones.', 'Depth cannot be computed right now: station readings are missing.'],
    '{0} i {1} · gruix de neu estimat · temporada {2}': ['{0} y {1} · espesor de nieve estimado · temporada {2}', '{0} and {1} · estimated snow depth · {2} season'],
    'El gruix és una estimació, no una mesura: el mateix càlcul que el mapa «Gruix de neu» de la portada.': ['El espesor es una estimación, no una medida: el mismo cálculo que el mapa «Espesor de nieve» de la portada.', 'Depth is an estimate, not a measurement: the same calculation as the “Snow depth” map on the home page.'],
    'El canvi només porta número quan és prou gran per saber si puja o baixa: 5\u00a0cm en 24\u00a0h i 10\u00a0cm en 7 dies.': ['El cambio solo lleva número cuando es lo bastante grande para saber si sube o baja: 5\u00a0cm en 24\u00a0h y 10\u00a0cm en 7 días.', 'The change only gets a number when it is large enough to tell up from down: 5\u00a0cm in 24\u00a0h and 10\u00a0cm in 7 days.'],
    'Com es calcula': ['Cómo se calcula', 'How it is calculated'],
    "molt per sota de l'habitual": ["muy por debajo de lo habitual", "well below usual"],
    "molt per sobre de l'habitual": ["muy por encima de lo habitual", "well above usual"],
    "per sota de l'habitual": ["por debajo de lo habitual", "below usual"],
    "per sobre de l'habitual": ["por encima de lo habitual", "above usual"],
    'només {0} temporades': ['solo {0} temporadas', 'only {0} seasons'],
    'dins del que és habitual': ["dentro de lo habitual", "within the usual range"],
    'Superfície nevada': ["Superficie nevada", "Snow-covered area"],
    'Posició entre temporades': ["Posición entre temporadas", "Rank among seasons"],
    'Cota de neu': ["Cota de nieve", "Snow line"],
    'gairebé sense neu': ["casi sin nieve", "almost no snow"],
    'no arriba al 50\u00a0% nevat': ["no llega al 50\u00a0% nevado", "under 50\u00a0% snow-covered"],
    'no fiable en aquesta imatge': ["no fiable en esta imagen", "not reliable in this image"],
    'neu a clapes, sense cota clara': ["nieve a manchas, sin cota clara", "patchy snow, no clear snow line"],
    'punts': ["puntos", "points"],
    'Treu la corba {0}': ["Quita la curva {0}", "Remove the curve {0}"],
    'No s\'han pogut carregar: {0}. Torna-ho a provar.': ["No se han podido cargar: {0}. Vuelve a intentarlo.", "Could not be loaded: {0}. Please try again."],
    '{0}: fins al 15 de novembre del 2021 falten els dies amb més de 60\u00a0cm, que es van descartar en validar les dades i encara s\'han de recuperar.': ["{0}: hasta el 15 de noviembre de 2021 faltan los días con más de 60\u00a0cm, que se descartaron al validar los datos y aún hay que recuperar.", "{0}: until 15 November 2021, days with more than 60\u00a0cm are missing; they were discarded when the data were validated and still have to be recovered."],
    '{0}: MODIS i VIIRS arriben fins al {1}, l\'últim dia prou clar.': ["{0}: MODIS y VIIRS llegan hasta el {1}, el último día suficientemente despejado.", "{0}: MODIS and VIIRS run up to {1}, the last sufficiently clear day."],
    'Punts buits ({0}): dies amb més de la meitat de la zona tapada. El valor és sobretot estimat i no compta per al màxim ni per a la mitjana.': ["Puntos vacíos ({0}): días con más de la mitad de la zona tapada. El valor es sobre todo estimado y no cuenta para el máximo ni para la media.", "Hollow points ({0}): days with more than half of the zone hidden by clouds. The value is mostly estimated and does not count towards the maximum or the mean."],
    'Cota a les obagues (N)': ["Cota en las umbrías (N)", "Snow line on shady slopes (N)"],
    'Cota a les solanes (S)': ["Cota en las solanas (S)", "Snow line on sunny slopes (S)"],
    "Respecte a l'habitual": ["Respecto a lo habitual", "Compared with usual"],
    'de la zona nevada · {0}': ["de la zona nevada · {0}", "of zone snow-covered · {0}"],
    '{0}: {1} té un {2}\u00a0% del terreny nevat i {3}, un {4}\u00a0%.': ["{0}: {1} tiene un {2}\u00a0% del terreno nevado y {3}, un {4}\u00a0%.", "{0}: {1} has {2}\u00a0% of its ground snow-covered and {3}, {4}\u00a0%."],
    'Respecte al que és habitual per aquesta data, {0} és al {1}\u00a0% i {2}, al {3}\u00a0%.': ["Respecto a lo habitual para esta fecha, {0} está al {1}\u00a0% y {2}, al {3}\u00a0%.", "Compared with what is usual for this date, {0} is at {1}\u00a0% and {2} at {3}\u00a0%."],
    'Respecte al que és habitual per aquesta data, {0} és al {1}\u00a0% i {2} no arriba a l\'1\u00a0%.': ["Respecto a lo habitual para esta fecha, {0} está al {1}\u00a0% y {2} no llega al 1\u00a0%.", "Compared with what is usual for this date, {0} is at {1}\u00a0% and {2} is below 1\u00a0%."],
    'Respecte al que és habitual per aquesta data, cap de les dues no arriba a l\'1\u00a0%.': ["Respecto a lo habitual para esta fecha, ninguna de las dos llega al 1\u00a0%.", "Compared with what is usual for this date, both are below 1\u00a0%."],
    '{0}: en aquesta imatge no es veia més de la meitat de la zona {1}. Per això no comparem les dues xifres.': ["{0}: en esta imagen no se veía más de la mitad de la zona {1}. Por eso no comparamos las dos cifras.", "{0}: more than half of the {1} zone could not be seen in this image, so the two figures are not compared."],
    'Habitual · {0}': ["Habitual · {0}", "Usual · {0}"],
    '% de la zona nevat': ["% de la zona nevado", "% of zone snow-covered"],
    'Última imatge': ["Última imagen", "Latest image"],
    '{0} contra {1} · % de la zona nevat (Sentinel-2) · temporada {2}': ["{0} contra {1} · % de la zona nevado (Sentinel-2) · temporada {2}", "{0} vs. {1} · % of zone snow-covered (Sentinel-2) · {2} season"],
    'Terreny nevat per altitud · {0}': ["Terreno nevado por altitud · {0}", "Snow-covered ground by altitude · {0}"],
    "Xifres de l'última imatge Sentinel-2, les mateixes de la portada. Es compara el % de cada zona, perquè no fan la mateixa mida.": ["Cifras de la última imagen Sentinel-2, las mismas de la portada. Se compara el % de cada zona, porque no tienen el mismo tamaño.", "Figures from the latest Sentinel-2 image, the same as on the home page. The % of each zone is compared, because zones differ in size."],
    'La cota de neu només es dona quan és fiable (almenys un 2\u00a0% de la zona nevat i R² ≥\u00a00,7) i alguna altitud arriba al 50\u00a0% nevat.': ["La cota de nieve solo se da cuando es fiable (al menos un 2\u00a0% de la zona nevado y R² ≥\u00a00,7) y alguna altitud llega al 50\u00a0% nevado.", "The snow line is only given when reliable (at least 2\u00a0% of the zone snow-covered and R² ≥\u00a00.7) and some altitude reaches 50\u00a0% snow cover."],
    'Barres: % del terreny de cada franja de 200\u00a0m que és nevat; sense barra, la zona no arriba a aquesta altitud.': ["Barras: % del terreno de cada franja de 200\u00a0m que está nevado; sin barra, la zona no llega a esa altitud.", "Bars: % of the ground in each 200\u00a0m band that is snow-covered; no bar means the zone does not reach that altitude."],
    'Sense valor habitual (no es dibuixa en mode diferència): {0}.': ['Sin valor habitual (no se dibuja en modo diferencia): {0}.', 'No usual value (not drawn in difference mode): {0}.'],
    'Sense valor habitual: {0}.': ['Sin valor habitual: {0}.', 'No usual value: {0}.'],
    'Com a màxim es poden combinar dues unitats: {0} ({1}) no es dibuixa.': ['Como máximo se pueden combinar dos unidades: {0} ({1}) no se dibuja.', 'At most two units can be combined: {0} ({1}) is not drawn.'],
    'Sense dades: {0}.': ['Sin datos: {0}.', 'No data: {0}.'],
    'La franja ombrejada és el rang habitual (8 de cada 10 temporades).': ['La franja sombreada es el rango habitual (8 de cada 10 temporadas).', 'The shaded band is the usual range (8 out of 10 seasons).'],
    'MODIS i ERA5-Land són context climàtic: la xifra de referència del web és la de Sentinel-2.': ['MODIS y ERA5-Land son contexto climático: la cifra de referencia de la web es la de Sentinel-2.', 'MODIS and ERA5-Land are climate context: the reference figure on this site is the Sentinel-2 one.'],
    'Algunes dades són estimacions': ['Algunos datos son estimaciones', 'Some data are estimates'],
    'Diferència amb l\'habitual: {0}': ['Diferencia con lo habitual: {0}', 'Difference from usual: {0}'],
    'r de Pearson = {0} ({1} temporades acabades): {2}. Relació no vol dir causa.': ['r de Pearson = {0} ({1} temporadas terminadas): {2}. Relación no significa causa.', 'Pearson r = {0} ({1} completed seasons): {2}. Correlation does not mean causation.'],
    'relació forta, van junts': ['relación fuerte, van juntos', 'strong relationship, they move together'],
    'relació forta, van al revés': ['relación fuerte, van al revés', 'strong relationship, they move in opposite directions'],
    'relació moderada, van junts': ['relación moderada, van juntos', 'moderate relationship, they move together'],
    'relació moderada, van al revés': ['relación moderada, van al revés', 'moderate relationship, they move in opposite directions'],
    'relació feble o cap': ['relación débil o nula', 'weak or no relationship'],
    'Els dos eixos mesuren el mateix (en unitats diferents): la relació és perfecta per força i no diu res.': ['Los dos ejes miden lo mismo (en unidades distintas): la relación es perfecta por fuerza y no dice nada.', 'Both axes measure the same thing (in different units): the relationship is perfect by construction and tells you nothing.'],
    'Calen almenys 5 temporades acabades per calcular la relació.': ['Hacen falta al menos 5 temporadas terminadas para calcular la relación.', 'At least 5 completed seasons are needed to compute the relationship.'],
    'Eix vertical:': ['Eje vertical:', 'Vertical axis:'],
    'Eix horitzontal:': ['Eje horizontal:', 'Horizontal axis:'],
    '{0} per temporada · {1}': ['{0} por temporada · {1}', '{0} by season · {1}'],
    '{0} vs. {1} · {2}': ['{0} vs. {1} · {2}', '{0} vs. {1} · {2}'],
    'Carregant {0} temporades MODIS…': ['Cargando {0} temporadas MODIS…', 'Loading {0} MODIS seasons…'],
    '{0} (diferència {1})': ['{0} (diferencia {1})', '{0} (difference {1})'],
    'fins al {0}': ['hasta el {0}', 'up to {0}'],
    'Fins al {0}, la temporada {1} s\'assembla més a {2}': ['Hasta el {0}, la temporada {1} se parece más a {2}', 'Up to {0}, the {1} season looks most like {2}'],
    'Fins al {0}, cap temporada no s\'assembla gaire a la {1}. La més propera és la {2}': ['Hasta el {0}, ninguna temporada se parece mucho a la {1}. La más cercana es la {2}', 'Up to {0}, no season looks much like {1}. The closest is {2}'],
    ', després a {0}': [', después a {0}', ', then {0}'],
    ' i {0}': [' y {0}', ' and {0}'],
    'No hi ha cap altra temporada amb prou dies per comparar.': ['No hay ninguna otra temporada con suficientes días para comparar.', 'No other season has enough days to compare.'],
    'La diferència mitjana amb {0} és de {1}, un {2}\u00a0% del valor mitjà de {3} en aquests dies.': ['La diferencia media con {0} es de {1}, un {2}\u00a0% del valor medio de {3} en estos días.', 'The mean difference with {0} is {1}, {2}\u00a0% of the mean value of {3} over these days.'],
    'Diferència mitjana entre les corbes de l\'1 de novembre al {0}: com més petita, més semblants. La barra més curta és la temporada més semblant. És una comparació, no una previsió.': ['Diferencia media entre las curvas del 1 de noviembre al {0}: cuanto más pequeña, más parecidas. La barra más corta es la temporada más parecida. Es una comparación, no una previsión.', 'Mean difference between the curves from 1 November to {0}: the smaller, the more alike. The shortest bar is the most similar season. It is a comparison, not a forecast.'],
    'Diferència mitjana entre les corbes de l\'1 d\'octubre al {0}: com més petita, més semblants. La barra més curta és la temporada més semblant. És una comparació, no una previsió.': ['Diferencia media entre las curvas del 1 de octubre al {0}: cuanto más pequeña, más parecidas. La barra más corta es la temporada más parecida. Es una comparación, no una previsión.', 'Mean difference between the curves from 1 October to {0}: the smaller, the more alike. The shortest bar is the most similar season. It is a comparison, not a forecast.'],
    'Sentinel-2 interpolat dia a dia, com a la portada.': ['Sentinel-2 interpolado día a día, como en la portada.', 'Sentinel-2 interpolated day by day, as on the home page.'],
    'MODIS és context climàtic (des del 2000, menys detall); la xifra de referència del web és la de Sentinel-2.': ['MODIS es contexto climático (desde 2000, menos detalle); la cifra de referencia de la web es la de Sentinel-2.', 'MODIS is climate context (since 2000, less detail); the reference figure on this site is the Sentinel-2 one.'],
    'Consultant les estacions de la XEMA…': ['Consultando las estaciones de la XEMA…', 'Querying XEMA stations…'],
    'Terreny nevat, Sentinel-2 (%) · {0}': ['Terreno nevado, Sentinel-2 (%) · {0}', 'Snow-covered ground, Sentinel-2 (%) · {0}'],
    'Gruix estimat (S2 + XEMA, BETA) · setmana del {0}': ['Espesor estimado (S2 + XEMA, BETA) · semana del {0}', 'Estimated depth (S2 + XEMA, BETA) · week of {0}'],
    'No s\'han pogut consultar les estacions de la XEMA per al {0}.': ['No se han podido consultar las estaciones de la XEMA para el {0}.', 'XEMA stations could not be queried for {0}.'],
    'Sembla que van junts, però amb només {1} temporades acabades podria ser casualitat (r = {0}).': ['Parece que van juntos, pero con solo {1} temporadas terminadas podría ser casualidad (r = {0}).', 'They seem to go together, but with only {1} finished seasons it could be chance (r = {0}).'],
    'Sembla que van al revés, però amb només {1} temporades acabades podria ser casualitat (r = {0}).': ['Parece que van al revés, pero con solo {1} temporadas terminadas podría ser casualidad (r = {0}).', 'They seem to go opposite ways, but with only {1} finished seasons it could be chance (r = {0}).'],
    'Línia de punts: més de 15 dies sense cap valor.': ['Línea de puntos: más de 15 días sin ningún valor.', 'Dotted line: more than 15 days without a value.'],
    'Línia de punts: més de 15 dies sense cap valor fiable.': ['Línea de puntos: más de 15 días sin ningún valor fiable.', 'Dotted line: more than 15 days without a reliable value.'],
    'Sense prou dies amb dades per comparar-les: {0}.': ['Sin suficientes días con datos para compararlas: {0}.', 'Not enough days with data to compare: {0}.'],
    '{0}: màxim de {1} ({2}), només entre els dies amb dades.': ['{0}: máximo de {1} ({2}), solo entre los días con datos.', '{0}: maximum of {1} ({2}), only among the days with data.'],
    'En les dates, pujar vol dir més tard.': ['En las fechas, subir quiere decir más tarde.', 'For dates, going up means later.'],
    'Totes dues xifres surten de les mateixes imatges: és normal que estiguin relacionades.': ['Las dos cifras salen de las mismas imágenes: es normal que estén relacionadas.', 'Both figures come from the same images, so it is normal for them to be related.'],
    'La temporada en curs no hi és: això només se sap quan s\'acaba.': ['La temporada en curso no está: esto solo se sabe cuando termina.', 'The current season is missing: this is only known once it ends.'],
    'Gràfic: {0}. {1}': ['Gráfico: {0}. {1}', 'Chart: {0}. {1}'],
    'Gràfic: {0}. {1} Els valors són a la taula de sota.': ['Gráfico: {0}. {1} Los valores están en la tabla de debajo.', 'Chart: {0}. {1} The values are in the table below.'],
    'Només s\'ha pogut comparar una de les altres {0} temporades: la resta no té prou dies amb dades.': ['Solo se ha podido comparar una de las otras {0} temporadas: el resto no tiene suficientes días con datos.', 'Only one of the other {0} seasons could be compared: the rest do not have enough days with data.'],
    'Només s\'han pogut comparar {0} de les altres {1} temporades: la resta no té prou dies amb dades.': ['Solo se han podido comparar {0} de las otras {1} temporadas: el resto no tiene suficientes días con datos.', 'Only {0} of the other {1} seasons could be compared: the rest do not have enough days with data.'],
    'cap altre dia': ['ningún otro día', 'no other day'],
    'Últims dies': ['Últimos días', 'Latest days'],
    'Dies amb imatge de Sentinel-2': ['Días con imagen de Sentinel-2', 'Days with a Sentinel-2 image'],
    'El mateix dia d\'altres anys': ['El mismo día de otros años', 'Same day in other years'],
    'Imatge del {0}': ['Imagen del {0}', 'Image of {0}'],
    'Imatges del {0} i del {1}': ['Imágenes del {0} y del {1}', 'Images of {0} and {1}'],
    'Cap imatge clara a menys de 15 dies.': ['Ninguna imagen despejada a menos de 15 días.', 'No clear image within 15 days.'],
    'Cap estació no té dades tots dos dies: no es poden comparar.': ['Ninguna estación tiene datos los dos días: no se pueden comparar.', 'No station has data on both days, so they cannot be compared.'],
    'Per comparar els dos dies només hi compten les {0} estacions que tenen dades tots dos.': ['Para comparar los dos días solo cuentan las {0} estaciones que tienen datos en ambos.', 'To compare the two days, only the {0} stations with data on both are used.'],
    'La XEMA no té lectures del {0} entre les 09:00 i les 12:59 UTC.': ['La XEMA no tiene lecturas del {0} entre las 09:00 y las 12:59 UTC.', 'XEMA has no readings for {0} between 09:00 and 12:59 UTC.'],
    'Mitjana de les estacions XEMA · {0}': ['Media de las estaciones XEMA · {0}', 'Mean of XEMA stations · {0}'],
    'sense estacions': ['sin estaciones', 'no stations'],
    '{0} estació': ['{0} estación', '{0} station'],
    '{0} estacions': ['{0} estaciones', '{0} stations'],
    'Més de {0}\u00a0m': ['Más de {0}\u00a0m', 'Above {0}\u00a0m'],
    '{0}\u00a0cm de mitjana (de {1} a {2}\u00a0cm): {3}': ['{0}\u00a0cm de media (de {1} a {2}\u00a0cm): {3}', '{0}\u00a0cm on average ({1} to {2}\u00a0cm): {3}'],
    '{0}: per sobre de 2.000\u00a0m, les estacions marquen uns {1}\u00a0cm de mitjana (de {2} a {3}\u00a0cm segons l\'estació).': ['{0}: por encima de 2.000\u00a0m, las estaciones marcan unos {1}\u00a0cm de media (de {2} a {3}\u00a0cm según la estación).', '{0}: above 2,000\u00a0m, stations show about {1}\u00a0cm on average ({2} to {3}\u00a0cm depending on the station).'],
    '{0}: cap estació de més de 2.000\u00a0m amb dades.': ['{0}: ninguna estación de más de 2.000\u00a0m con datos.', '{0}: no station above 2,000\u00a0m with data.'],
    'Són {0}\u00a0cm més que el {1}.': ['Son {0}\u00a0cm más que el {1}.', 'That is {0}\u00a0cm more than on {1}.'],
    'Són {0}\u00a0cm menys que el {1}.': ['Son {0}\u00a0cm menos que el {1}.', 'That is {0}\u00a0cm less than on {1}.'],
    'Igual que el {1}.': ['Igual que el {1}.', 'The same as on {1}.'],
    'Punts: cada estació a la seva altitud. Zona blava: % del terreny nevat que veu Sentinel-2 a cada franja de 100\u00a0m (eix de dalt).': ['Puntos: cada estación a su altitud. Zona azul: % del terreno nevado que ve Sentinel-2 en cada franja de 100\u00a0m (eje de arriba).', 'Points: each station at its altitude. Blue area: % of snow-covered ground seen by Sentinel-2 in each 100\u00a0m band (top axis).'],
    'Línia lila: gruix estimat per franges de 200\u00a0m, orientatiu': ['Línea lila: espesor estimado por franjas de 200\u00a0m, orientativo', 'Purple line: estimated depth in 200\u00a0m bands, indicative'],
    'Gruix estimat per a tota l\'àrea, setmana del {0}: uns {1}\u00a0cm a 1.500\u00a0m, {2}\u00a0cm a 2.000\u00a0m i {3}\u00a0cm per sobre de 2.200\u00a0m.': ['Espesor estimado para toda el área, semana del {0}: unos {1}\u00a0cm a 1.500\u00a0m, {2}\u00a0cm a 2.000\u00a0m y {3}\u00a0cm por encima de 2.200\u00a0m.', 'Estimated depth for the whole area, week of {0}: about {1}\u00a0cm at 1,500\u00a0m, {2}\u00a0cm at 2,000\u00a0m and {3}\u00a0cm above 2,200\u00a0m.'],
    'El gruix estimat parteix de les estacions de més de 2.100\u00a0m i és orientatiu.': ['El espesor estimado parte de las estaciones de más de 2.100\u00a0m y es orientativo.', 'The estimated depth is based on stations above 2,100\u00a0m and is indicative.'],
    'Gruix estimat (BETA) · {0}': ['Espesor estimado (BETA) · {0}', 'Estimated depth (BETA) · {0}'],
    'Estacions XEMA (cm) · {0}': ['Estaciones XEMA (cm) · {0}', 'XEMA stations (cm) · {0}'],
    'Nevat S2 (%) · {0}': ['Nevado S2 (%) · {0}', 'Snow-covered S2 (%) · {0}'],
    'Gruix mesurat a les estacions XEMA (cm) · {0}': ['Espesor medido en las estaciones XEMA (cm) · {0}', 'Depth measured at XEMA stations (cm) · {0}'],
    'Altitud (m)': ['Altitud (m)', 'Altitude (m)'],
    'nevat': ['nevado', 'snow-covered'],
    'Gruix de neu (cm)': ['Espesor de nieve (cm)', 'Snow depth (cm)'],
    'Terreny nevat, Sentinel-2 (%)': ['Terreno nevado, Sentinel-2 (%)', 'Snow-covered ground, Sentinel-2 (%)'],
    '{0}: {1} estacions de la XEMA amb dades. La que en té més és {2} ({3}\u00a0m), amb {4}\u00a0cm.': ['{0}: {1} estaciones de la XEMA con datos. La que tiene más es {2} ({3}\u00a0m), con {4}\u00a0cm.', '{0}: {1} XEMA stations with data. The deepest is {2} ({3}\u00a0m), with {4}\u00a0cm.'],
    'Per sobre de 2.000\u00a0m, de {0} a {1}\u00a0cm.': ['Por encima de 2.000\u00a0m, de {0} a {1}\u00a0cm.', 'Above 2,000\u00a0m, from {0} to {1}\u00a0cm.'],
    'Les estacions mesuren un sol punt: el vent pot escombrar o acumular la neu. Dades de la XEMA (Meteocat), consultades en directe.': ['Las estaciones miden un solo punto: el viento puede barrer o acumular la nieve. Datos de la XEMA (Meteocat), consultados en directo.', 'Stations measure a single point: wind can scour or pile up snow. XEMA data (Meteocat), queried live.'],
    'El gruix estimat per franja és orientatiu': ['El espesor estimado por franja es orientativo', 'The estimated depth per band is indicative'],
    'Estació': ['Estación', 'Station'],
    'Altitud': ['Altitud', 'Altitude'],
    'Diferència': ['Diferencia', 'Difference'],
    'Gruix de neu per cota · {0}': ['Espesor de nieve por cota · {0}', 'Snow depth by altitude · {0}'],
    'Temporades semblants a {0} · {1}': ['Temporadas parecidas a {0} · {1}', 'Seasons similar to {0} · {1}'],
    'La neu en xifres · Laboratori de dades · {0}': ['La nieve en cifras · Laboratorio de datos · {0}', 'Snow in Numbers · Data lab · {0}'],
    'Llicència: CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/) · Cita: Roca Camps, M. La neu en xifres. https://laneuenxifres.cat/': ['Licencia: CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/) · Cita: Roca Camps, M. La neu en xifres. https://laneuenxifres.cat/', 'Licence: CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/) · Cite: Roca Camps, M. La neu en xifres. https://laneuenxifres.cat/']
  };
  function F(k) {
    var a = Array.prototype.slice.call(arguments, 1), t = FR[k] && IDI !== 'ca' ? FR[k][IDI === 'es' ? 0 : 1] : k;
    t = t.replace(/\{(\d)\}/g, function (x, i) { return a[i]; }); return window.elsDies ? window.elsDies(t) : t;   // «de l'1 de gener», no «del 1» (comu.js)
  }
  // Text d'una nota: cada frase en un <span> perquè el traductor les trobi senceres
  // Noms fixos (variables i indicadors) traduïts abans de combinar-los amb valors
  function tt(t) { return window.tradueix ? window.tradueix(t) : t; }
  function frases(l) { return l.filter(function (x, i, a) { return x && a.indexOf(x) === i; }).map(function (x) { return '<span>' + esc(x) + '</span>'; }).join(' '); }

  // ---------- utilitats
  function netejaNom(n) { Object.keys(NOMS_BONS).forEach(function (k) { n = n.split(k).join(NOMS_BONS[k]); }); return n; }
  function fosc() { var t = document.documentElement.getAttribute('data-tema'); return t ? t === 'fosc' : window.matchMedia('(prefers-color-scheme: dark)').matches; }
  // Un formatador per a cada nombre de decimals (crear-lo a cada xifra costava desenes de ms al mòbil lent; mateix resultat)
  function num(x, d) { if (x == null || isNaN(x)) { return '–'; } d = d || 0; var f = (num.c || (num.c = {}))[d] || (num.c[d] = new Intl.NumberFormat('ca-ES', { maximumFractionDigits: d, minimumFractionDigits: d })); return f.format(Number(x)).replace('-', '−'); }
  function kmNeu(x) { return x > 0 && x < 1 ? '<\u00a01' : num(x); }   // com a la portada: mai «1» ni «0» si n'hi ha menys d'1 km²
  function parseData(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function iso(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function mesDia(x) { var d = typeof x === 'number' ? new Date(x) : parseData(x); return d.getDate() + ' ' + MESOS[d.getMonth()]; }
  function dataLlarga(s) { var d = parseData(s); return d.getDate() + ' ' + MESOS[d.getMonth()] + ' ' + d.getFullYear(); }
  function nomTemp(a) { a = Number(a); return a + '-' + String(a + 1).slice(-2); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function $(id) { return document.getElementById(id); }
  // Temporada d'una data: de l'1 d'agost al 31 de juliol (sèries) …
  function tempDe(d) { var a = Number(d.slice(0, 4)), m = Number(d.slice(5, 7)); return m >= 8 ? a : a - 1; }
  // … i la de la portada per als càlculs Sentinel-2 dia a dia (rànquing, habitual): de novembre a octubre
  function tempS2(d) { var a = Number(d.slice(0, 4)), m = Number(d.slice(5, 7)); return m >= 11 ? a : a - 1; }
  // Totes les temporades es dibuixen sobre un calendari de referència (oct. 2003 – jul. 2004, amb 29 de febrer)
  function xRef(d) { var m = Number(d.slice(5, 7)); return new Date(m >= 8 ? 2003 : 2004, m - 1, Number(d.slice(8, 10))).getTime(); }
  function sumaDies(d, n) { var x = parseData(d); x.setDate(x.getDate() + n); return iso(x); }
  function colors() {
    var f = fosc();
    return { pal: f ? PAL_F : PAL_C, text: f ? '#dfe7f2' : '#1d2330', suau: f ? '#9aabc2' : '#5b6475', gris: f ? '#9aabc2' : '#6b7280', fons: f ? '#122036' : '#ffffff',
             reixa: f ? 'rgba(154,171,194,.15)' : 'rgba(91,100,117,.12)' };
  }
  function perZona(obj, z) {
    if (!obj) { return null; }
    if (obj[z]) { return obj[z]; }
    var k = Object.keys(obj).filter(function (x) { return netejaNom(x) === z; })[0];
    return k ? obj[k] : null;
  }

  // ---------- dades (cada fitxer es baixa una sola vegada)
  var cau = {};
  function carrega(f) {
    if (!cau[f]) { cau[f] = fetch(f, { cache: 'no-cache' }).then(function (r) { if (!r.ok) { throw new Error(f); } return r.json(); });
      cau[f].catch(function () { delete cau[f]; }); }   // una baixada fallida no es desa: es torna a demanar
    return cau[f];
  }
  var D = {};          // resum, serie, alta, valid
  var zones = [];
  function clima(a) { return carrega('dades/clima/temporada_' + a + '.json').then(finsUltimClar); }
  // Temporada en curs: passat l'últim dia clar de cada zona, la sèrie de MODIS i VIIRS només en repeteix el valor i sembla una
  // dada d'ara. S'atura en aquell dia, com a la pàgina Clima (clima.js, finsUltimClar): modis.ultim_clar (scripts/clima_viirs.py)
  // o, si no hi és, l'últim amb almenys la meitat de tota l'àrea a la vista. tapats: hi havia dies de després
  function finsUltimClar(t) {
    var m = t && t.modis, cl = m && m.clar;
    if (!cl || !m.zones || t.complet || !t.inici) { return t; }
    var g = cl.length - 1; while (g >= 0 && !(cl[g] >= 50)) { g--; }
    Object.keys(m.zones).forEach(function (z) {
      var o = m.zones[z], d = (m.ultim_clar || {})[z], n = (d ? Math.round((Date.parse(d) - Date.parse(t.inici)) / 864e5) : g) + 1;
      if (!o || !o.total || o.total.length <= n) { return; }
      o.tapats = true;
      ['total', 'N', 'E', 'S', 'O'].forEach(function (k) { if (o[k]) { o[k] = o[k].slice(0, n); } });
    });
    return t;
  }
  function validacio(a) { return carrega('dades/validacio/temporada_' + a + '.json'); }

  // ---------- catàleg de variables (ordre = ordre dels menús: Sentinel-2 primer)
  var FONTS = [
    ['s2', 'Sentinel-2 · font principal (des del 2017)'],
    ['xema', 'Estacions XEMA · mesura directa'],
    ['alta', 'Aigua a la neu: Sentinel-2 + XEMA (BETA)'],
    ['modis', 'MODIS · context climàtic (des del 2000)'],
    ['era5', 'ERA5-Land · model, context climàtic']
  ];
  var CURT = { s2: 'Sentinel-2', xema: 'XEMA', alta: 'S2 + XEMA', modis: 'MODIS/VIIRS', era5: 'ERA5-Land' };
  // Des del 2024-25 la superfície nevada de novembre a febrer és de VIIRS; l'albedo és només de MODIS
  function curtFont(v) { return v.k === 'modis_alb' ? 'MODIS' : CURT[v.f]; }
  var CREDIT = { s2: 's2', xema: 'xema', alta: 's2 xema', modis: 'modis viirs', era5: 'era5' };   // claus de i18n/credits.json
  // La línia de fonts de sota de cada gràfic diu les de les corbes que s'hi veuen, com la imatge i el CSV que se'n baixen
  function exporta(x) { window.credit.grafic(x.canvas.closest('.grafic').querySelector('.g-fonts'), x.fonts); return x; }
  var VARS = [
    { k: 's2_km2', f: 's2', nom: 'Superfície nevada', u: 'km²', dec: 0, hab: 's2', punts: true },
    { k: 's2_pct', f: 's2', nom: '% de la zona nevat', u: '%', dec: 1, hab: 's2', punts: true },
    { k: 's2_cota', f: 's2', nom: 'Cota de neu (50\u00a0%)', u: 'm', dec: 0, or: true, punts: true },
    { k: 'est', f: 'xema', nom: "Gruix de neu a l'estació", u: 'cm', dec: 0, est: true },
    { k: 'iso', f: 'xema', nom: 'Isoterma de 0\u00a0°C', u: 'm', dec: 0, tota: true, hab: 'isoterma' },
    { k: 'alta_mm', f: 'alta', nom: 'Aigua a la neu', u: 'mm', dec: 1, beta: true, punts: true },
    { k: 'alta_hm3', f: 'alta', nom: 'Aigua a la neu (volum)', u: 'hm³', dec: 1, beta: true, punts: true },
    { k: 'modis_pct', f: 'modis', nom: '% de superfície nevada', u: '%', dec: 1, or: true, hab: 'neu' },
    { k: 'modis_alb', f: 'modis', nom: 'Albedo de la neu', u: '%', dec: 1, beta: true, hab: 'albedo' },
    { k: 'era5_swe', f: 'era5', nom: 'Aigua a la neu', u: 'mm', dec: 1, hab: 'swe' },
    { k: 'era5_neu', f: 'era5', nom: 'Neu caiguda', u: 'mm/dia', dec: 1 },
    { k: 'era5_fusio', f: 'era5', nom: 'Fusió', u: 'mm/dia', dec: 1 },
    { k: 'era5_t', f: 'era5', nom: 'Temperatura mitjana', u: '°C', dec: 1, hab: 't' }
  ];
  var VAR = {}; VARS.forEach(function (v) { VAR[v.k] = v; });
  var ORIENT = [['t', 'Totes les orientacions'], ['N', 'Nord'], ['E', 'Est'], ['S', 'Sud'], ['O', 'Oest']];

  function tempsVar(v) {
    if (v.f === 's2') {
      var t = []; D.serie.dies.forEach(function (d) { var a = tempDe(d.data); if (t.indexOf(a) < 0) { t.push(a); } });
      return t.sort();
    }
    if (v.f === 'alta') { return D.alta ? Object.keys(D.alta.temporades).map(Number).sort() : []; }
    if (v.f === 'xema' && v.est) { return D.valid ? D.valid.temporades.map(function (s) { return Number(s.slice(0, 4)); }) : D.resum.temporades.filter(function (a) { return a >= 2016; }); }
    return D.resum.temporades.slice();
  }
  function estacions() { return D.valid ? D.valid.estacions.slice().sort(function (a, b) { return b.alt - a.alt; }) : []; }
  function nomEst(codi) { var e = estacions().filter(function (x) { return x.codi === codi; })[0]; return e ? e.nom.replace(/ \([\d.]+ m\)/, '') + ' (' + num(e.alt) + '\u00a0m)' : codi; }

  // ---------- sèries d'una corba: [{x (calendari de referència), y, d (data real)}]
  function cotaS2(q, o) {
    if (!q || q.pct_nevat == null || q.pct_nevat < MIN_PCT_COTA || (q.r2 != null && q.r2 < MIN_R2_COTA)) { return null; }
    if (o === 't') { return q.cota; }
    return q.orient && q.orient[o] ? q.orient[o].cota : null;
  }
  function deVector(ini, v) {
    var out = [];
    (v || []).forEach(function (y, i) { if (y != null) { var d = sumaDies(ini, i); out.push({ x: xRef(d), y: y, d: d }); } });
    return out;
  }
  function dadesCorba(c) {
    var v = VAR[c.v], z = zones[c.z], a = c.a;
    if (v.f === 's2') {
      return Promise.resolve(D.serie.dies.filter(function (d) { return tempDe(d.data) === a; }).map(function (d) {
        var q = d.zones[z]; if (!q) { return null; }
        var y = v.k === 's2_km2' ? (q.neu_est_ha == null ? null : q.neu_est_ha / 100) : v.k === 's2_pct' ? q.pct_nevat : cotaS2(q, c.o);
        return y == null ? null : { x: xRef(d.data), y: y, d: d.data, tapat: q.pct_sense_dades > neuS2.MAX_TAPAT };
      }).filter(Boolean));
    }
    if (v.f === 'alta') {
      var t = D.alta && D.alta.temporades[String(a)], s = t && perZona(t.zones, z), area = perZona(D.alta.arees_km2, z);
      if (!s) { return Promise.resolve([]); }
      return Promise.resolve(t.dies.map(function (d, i) {
        var mm = s.mm[i]; if (mm == null) { return null; }
        return { x: xRef(d), y: v.k === 'alta_mm' ? mm : mm * area / 1000, d: d };
      }).filter(Boolean));
    }
    if (v.est) { return gruixEstacio(c); }
    return clima(a).then(function (t) {
      if (v.k === 'iso') { return deVector(t.inici, t.xema && t.xema.isoterma); }
      if (v.f === 'modis') {
        var mz = perZona(t.modis && t.modis.zones, z) || {};
        if (v.k === 'modis_alb') { return deVector(t.inici, mz.albedo); }
        var pm = deVector(t.inici, c.o === 't' ? mz.total : mz[c.o]);
        pm.tapats = !!mz.tapats; return pm;
      }
      var ez = perZona(t.era5, z) || {};
      return deVector(t.inici, ez[{ era5_swe: 'swe', era5_neu: 'neu', era5_fusio: 'fusio', era5_t: 't' }[v.k]]);
    });
  }
  // Gruix de cada dia d'una estació, de l'1 de novembre al 31 de maig: la mateixa sèrie que la seva fitxa (mediana de les 8 a les
  // 14 h UTC; scripts/gruix_dies.py i, fins al 2020-21, qualitat/gruix/historia.py). Les que no hi són (Das i Vielha abans del
  // 2021, i Molló abans del 2019) surten dels fitxers de la validació, on falten els dies de més de 60 cm (falten)
  function gruixEstacio(c) {
    var nous = c.a >= 2021;
    return carrega(nous ? 'dades/gruix/dies/' + c.a + '.json' : 'dades/gruix/historia_2009_2020.json').then(function (t) {
      var g = nous ? ((t.est || {})[c.e] || {}).g : (t[c.e] || {})[c.a];
      return g ? deVector(c.a + '-11-01', g) : gruixValidacio(c);   // hi és però sense cap valor bo (Molló, 2024-25): «Sense dades», com a la seva fitxa
    });
  }
  function gruixValidacio(c) {
    return validacio(c.a).then(function (t) {
      // Dies amb passada de MODIS i, els que falten (MODIS arriba més tard), els de Sentinel-2: el gruix és el mateix.
      // Els fitxers ja porten el gruix en cm (validacio/valida_neu.py passa els mm d'abans del 15-11-2021): aquí no es torna a dividir
      var dies = {};
      (t.s2 || []).concat(t.modis || []).forEach(function (r) { if (r[0] === c.e && r[2] != null) { dies[r[1]] = r[2]; } });
      var pts = Object.keys(dies).sort().map(function (d) { return { x: parseData(d).getTime(), y: dies[d] }; });
      if (window.netejaGruix) { pts = window.netejaGruix(pts, { finestra: 3 * DIA, marge: 15, margeVora: 40 }); }
      var falten = !!t.gruix_corregit && c.a < 2021, out = pts.map(function (p) { var d = iso(new Date(p.x)); return { x: xRef(d), y: p.y, d: d }; });
      out.falten = falten; return out;
    });
  }

  // Dies de debò entre dos punts: el calendari de referència té 29 de febrer, i del 23 de febrer al 10 de març n'hi sortien 16 i no 15
  function diesEntre(a, b) { return Math.round((a.d && b.d ? parseData(b.d) - parseData(a.d) : b.x - a.x) / DIA); }
  // Posa un punt buit als forats de més de «dies» dies: la línia s'hi talla (estacions, 10 dies) o hi passa puntejada (FORAT)
  function ambTalls(pts, dies) {
    var out = [];
    pts.forEach(function (p, i) { if (i && diesEntre(pts[i - 1], p) > (dies || 10)) { out.push({ x: pts[i - 1].x + DIA, y: null }); } out.push(p); });
    return out;
  }
  // Més de 15 dies sense dades (cap imatge clara): el valor no se sap (serie-s2.js) i la línia hi passa puntejada, com a la portada
  var MAX_FORAT = 15;
  function ambForats(pts) { return ambTalls(pts, MAX_FORAT); }
  function teForats(pts) { return pts.some(function (p) { return p.y == null; }); }
  function FORAT(c) { return c.p0.skip || c.p1.skip ? [2, 5] : undefined; }
  // ---------- Sentinel-2 interpolat dia a dia des de l'1 de novembre (serie-s2.js, el mateix càlcul que la portada)
  function tempTxt(a) { return a + '-' + (a + 1); }
  // Les zones de l'est poden tenir una imatge més nova que la de tot el Pirineu (actual.est, scripts/est.py). diesDe: la sèrie fins a
  // l'última imatge d'aquella zona, la mateixa que ensenya la portada. Tot el que diu «última imatge» ha de sortir d'aquí
  var diesZ = {};
  function diesDe(z) {
    if (!diesZ[z]) { var d = D.serie.dies, n = d.length; while (n > 1 && !d[n - 1].zones[z]) { n--; } diesZ[z] = n === d.length ? d : d.slice(0, n); }
    return diesZ[z];
  }
  function ultimDe(z) { var d = diesDe(z); return d[d.length - 1]; }
  function interpS2(zona, a, camp) { return neuS2.interpola(diesDe(zona), zona, tempTxt(a), camp === 'km2' ? null : function (q) { return q.pct_nevat; }); }
  function tempsS2() { var t = []; D.serie.dies.forEach(function (d) { var a = tempS2(d.data); if (t.indexOf(a) < 0) { t.push(a); } }); return t.sort(); }
  function actualS2() { return tempS2(D.serie.dies[D.serie.dies.length - 1].data); }
  function dataGrid(a, i) { return sumaDies(a + '-11-01', i * PAS_COMP); }

  // ---------- l'habitual d'una corba: {nom, mitjana: [{x,y}], p10, p90, f(data) → valor}
  function habitual(c) {
    var v = VAR[c.v], z = v.tota ? ZONA_TOTA : zones[c.z];
    if (!v.hab || (v.or && c.o !== 't')) { return null; }
    if (v.hab === 's2') {
      var camp = v.k === 's2_km2' ? 'km2' : 'pct', act = actualS2();
      var altres = tempsS2().filter(function (t) { return t !== c.a && t !== act; }).map(function (t) { return interpS2(z, t, camp); }).filter(Boolean);
      var mj = [];
      for (var i = 0; i <= N_COMP; i++) {
        mj.push(neuS2.mitjana(altres, i));
      }
      if (!mj.some(function (x) { return x != null; })) { return null; }
      return { nom: 'Habitual Sentinel-2 (mitjana d\'altres temporades)', curt: 'S2',
        mitjana: mj.map(function (y, i) { return { x: xRef(dataGrid(2003, i)), y: y }; }),
        f: function (d) {
          var a = tempS2(d), k = (Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) - Date.UTC(a, 10, 1)) / DIA / PAS_COMP;
          if (k < 0 || k > N_COMP) { return null; }
          var i0 = Math.floor(k), i1 = Math.min(N_COMP, i0 + 1), y0 = mj[i0], y1 = mj[i1];
          return y0 == null || y1 == null ? null : y0 + (y1 - y0) * (k - i0);
        } };
    }
    var cz = perZona(D.resum.clima, z), cl = cz && cz[v.hab];
    if (!cl || !cl.mitjana) { return null; }
    var idx = {}; D.resum.dies_clima.forEach(function (md, i) { idx[md] = i; });
    var p = D.resum.periode_clima, des = v.k === 'iso' && D.resum.parametres && D.resum.parametres.xema_des_de;   // la isoterma comença el 2002-03
    var per = p ? Math.max(p[0], des || p[0]) + '–' + (p[1] + 1) : '';
    function serieClima(arr) { return arr ? D.resum.dies_clima.map(function (md, i) { return { x: xRef((Number(md.slice(0, 2)) >= 8 ? '2003-' : '2004-') + md), y: arr[i] }; }) : null; }
    return { nom: 'Habitual ' + curtFont(v) + ' ' + per, curt: curtFont(v), mitjana: serieClima(cl.mitjana), p10: serieClima(cl.p10), p90: serieClima(cl.p90),
      f: function (d) { var i = idx[d.slice(5)]; return i == null ? null : cl.mitjana[i]; } };
  }

  var NO_CARREGA = 'No s\'han pogut carregar les dades. Torna-ho a provar més tard.';
  // ---------- estat (es guarda a l'adreça per poder compartir el gràfic)
  var E = { m: 's', za: 1, zb: 5, la: null, lb: null, gd: null, gd2: null, gz: 0, corbes: [], h: false, dif: false, tx: 'any', ty: 'dies_neu', tz: 0, pa: null, pz: 0, pf: 's2' };
  function llegeixAdreca() {
    var h = location.hash.replace(/^#/, ''); if (!h || h.indexOf('=') < 0) { return false; }
    var q = {}; h.split('&').forEach(function (p) { var kv = p.split('='); try { q[kv[0]] = decodeURIComponent(kv[1] || ''); } catch (e) { /* enllaç tallat */ } });
    if (['s', 'g', 't', 'p', 'z'].indexOf(q.m) >= 0) { E.m = q.m; }
    if (q.c) {
      E.corbes = q.c.split('~').map(function (s) {
        var p = s.split('.'), v = VAR[p[0]]; if (!v) { return null; }
        var c = { v: p[0], z: 0, o: 't', e: null, a: null };
        if (v.est) { var es = estacions(); c.e = !es.length || es.some(function (x) { return x.codi === p[1]; }) ? p[1] : es[0].codi; } else { c.z = Math.max(0, Math.min(zones.length - 1, Number(p[1]) || 0)); }
        c.o = v.or && /^[tNESO]$/.test(p[2]) ? p[2] : 't';
        var ts = tempsVar(v);
        c.a = p[3] === 'a' ? ts[ts.length - 1] : p[3] === 'a1' ? ts[ts.length - 2] : Number(p[3]);
        if (ts.indexOf(c.a) < 0) { c.a = ts[ts.length - 1]; }
        return c;
      }).filter(Boolean).slice(0, MAX_CORBES);
    }
    E.h = q.h === '1'; E.dif = q.d === '1';
    if (q.x && (q.x === 'any' || IND[q.x])) { E.tx = q.x; }
    if (q.y && IND[q.y]) { E.ty = q.y; }
    if (E.tx === E.ty) { E.tx = 'any'; }      // adreça amb el mateix indicador als dos eixos: per temporada
    if (q.z != null && q.z !== '') { E.tz = E.pz = Math.max(0, Math.min(zones.length - 1, Number(q.z) || 0)); }
    if (q.a) { E.pa = q.a === 'a' ? null : Number(q.a); }
    if (q.f === 'modis' || q.f === 's2') { E.pf = q.f; }
    if (q.z != null && q.z !== '') { E.gz = E.pz; }
    if (q.za != null && q.za !== '') { E.za = Math.max(0, Math.min(zones.length - 1, Number(q.za) || 0)); }
    if (q.zb != null && q.zb !== '') { E.zb = Math.max(0, Math.min(zones.length - 1, Number(q.zb) || 0)); }
    E.la = /^[a-z0-9-]+$/.test(q.la || '') ? q.la : null; E.lb = E.la && /^[a-z0-9-]+$/.test(q.lb || '') ? q.lb : null;
    if (/^\d{4}-\d\d-\d\d$/.test(q.dia || '')) { E.gd = q.dia; }
    if (/^\d{4}-\d\d-\d\d$/.test(q.dia2 || '')) { E.gd2 = q.dia2; }
    return true;
  }
  function adreca() {
    var p = ['m=' + E.m];
    if (E.m === 's') {
      p.push('c=' + E.corbes.map(function (c) { return [c.v, VAR[c.v].est ? c.e : c.z, c.o, c.a].join('.'); }).join('~'));
      if (E.h) { p.push('h=1'); } if (E.dif) { p.push('d=1'); }
    } else if (E.m === 't') { p.push('x=' + E.tx, 'y=' + E.ty, 'z=' + E.tz); }
    else if (E.m === 'z') { if (E.la) { p.push('la=' + E.la); if (E.lb) { p.push('lb=' + E.lb); } } else { p.push('za=' + E.za, 'zb=' + E.zb); } }
    else if (E.m === 'g') { p.push('z=' + (E.gz || 0)); if (E.gd) { p.push('dia=' + E.gd); } if (E.gd2) { p.push('dia2=' + E.gd2); } }
    else { p.push('z=' + E.pz, 'f=' + E.pf); if (E.pa != null) { p.push('a=' + E.pa); } }
    return p.join('&');
  }
  function desaAdreca() { try { history.replaceState(null, '', location.pathname + location.search + '#' + adreca()); } catch (e) {} }

  // ---------- gràfics
  var grafics = {};
  function dibuixa(id, cfg) {
    // Es crea en el fotograma següent si es veu, o quan t'hi acostes (comu.js graficProper): el botó del mode respon abans
    var crea = function () { if (grafics[id]) { grafics[id].destroy(); } grafics[id] = new Chart($(id), cfg); };
    if (window.graficProper) { graficProper($(id), crea); } else { crea(); }
  }
  function eixCalendari(min, max) {
    var c = colors();
    return { type: 'time', min: min, max: max, grid: { color: c.reixa },
      afterBuildTicks: function (scale) {
        var estret = scale.chart.width < 560, t = [], d = new Date(scale.min); d.setDate(1);
        if (d.getTime() < scale.min) { d.setMonth(d.getMonth() + 1); }
        for (; d.getTime() <= scale.max; d.setMonth(d.getMonth() + 1)) {
          t.push({ value: d.getTime() });
          var d15 = new Date(d.getFullYear(), d.getMonth(), 15).getTime(); if (!estret && d15 <= scale.max) { t.push({ value: d15 }); }
        }
        scale.ticks = t;
      },
      ticks: { color: c.suau, autoSkip: false, maxRotation: 0, // Al mòbil, amb la temporada sencera, les etiquetes es tocaven: s'escriu un mes sí i un no (la reixa hi és sempre)
        callback: function (v, i, tots) { return this.chart.width < 480 && tots.length > 6 && i % 2 ? '' : mesDia(v); } } };
  }
  // Línia vertical (per marcar «fins avui» a les temporades semblants)
  var liniaVertical = { id: 'liniaVertical', afterDatasetsDraw: function (ch) {
    var o = ch.options.plugins.liniaVertical; if (!o || o.x == null) { return; }
    var x = ch.scales.x.getPixelForValue(o.x), a = ch.chartArea, g = ch.ctx;
    if (x < a.left || x > a.right) { return; }
    g.save(); g.strokeStyle = colors().gris; g.setLineDash([4, 4]); g.lineWidth = 1;
    g.beginPath(); g.moveTo(x, a.top); g.lineTo(x, a.bottom); g.stroke();
    g.setLineDash([]); g.fillStyle = colors().suau; g.font = '600 11px system-ui, sans-serif';
    var dins = x - 4 - g.measureText(o.text || '').width >= a.left;   // si no hi cap a l'esquerra, el text va a la dreta de la línia
    g.textAlign = dins ? 'right' : 'left';
    g.fillText(o.text || '', dins ? x - 4 : x + 4, a.top + 12); g.restore();
  } };
  // Els menús i els botons es tornen a escriure a cada canvi: el focus del teclat ha de quedar al mateix lloc (com a clima.js)
  function ambFocus(cont, d, fn) {
    var a = document.activeElement, k = a && a !== document.body && cont.contains(a) ? a.dataset[d] : null;
    fn();
    if (k) { [].some.call(cont.querySelectorAll('button'), function (b) { if (b.dataset[d] === k) { b.focus({ preventScroll: true }); return true; } }); }
  }
  // Mentre arriben les dades de la tria nova, la conclusió i la nota de la tria d'abans no es veuen (l'espai es guarda i res no salta)
  function espera(m, si) { var g = $('mode-' + m).querySelector('.grafic'); g.classList.toggle('lab-espera', si); g.setAttribute('aria-busy', String(si)); }
  // Llegenda com es veu al gràfic: les línies discontínues, discontínues (Chart.js no ho agafa sol; com a clima.js). Al mòbil, un nom més
  // ample que el gràfic es tallava per totes dues bandes: cada corba hi porta el nom més llarg que hi cap i que cap altra no pot portar
  function entradesLlegenda(ch) {
    var l = Chart.defaults.plugins.legend.labels.generateLabels(ch), cx = ch.ctx, visibles = [];
    l.forEach(function (x) { var ds = ch.data.datasets[x.datasetIndex] || {}; if (ds.borderDash) { x.lineDash = ds.borderDash; } if (!ds.amagaLlegenda && typeof x.text === 'string') { visibles.push({ x: x, noms: nomsCurts(x.text, ds.nomsHabitual) }); } });
    if (!(ch.width > 0)) { return l; }
    cx.save(); cx.font = Chart.helpers.toFont(ch.options.plugins.legend.labels.font).string;
    var ample = function (n) { return cx.measureText(n).width; }, hiCap = function (n) { return ample(n) <= ch.width - 44; };      // 44: la mostra de línia i el marge
    visibles.forEach(function (v) {
      var unics = v.noms.filter(function (n) { return !visibles.some(function (w) { return w !== v && w.noms.indexOf(n) >= 0; }); });
      v.x.text = unics.filter(hiCap)[0] || unics.sort(function (a, b) { return ample(a) - ample(b); })[0] || v.noms.filter(hiCap)[0] || v.noms[v.noms.length - 1];
    });
    cx.restore(); return l;
  }
  // Els noms possibles, del més llarg al més curt: sencer; sense la font ni altres parèntesis; amb la primera part del nom de la zona; sense
  // l'altitud de l'estació; sense la variable (és a la línia de sobre); amb la font en lloc de la variable i, al final, sense el lloc.
  // Els de l'habitual porten els seus (nomsHabitual), perquè no hi quedi mai una línia grisa sense la paraula «Habitual»
  function nomsCurts(t, habitual) {
    var v = [t], font = /^[^·]*\(([^()]*?)(?:, BETA)?\) · /.exec(t), or = / [NSEO](?= \()/.exec(t);
    v.push(t.replace(/ \((?![\d.,]+\s?m\))[^()]*\)/g, '')); v.push(primerNom(v[1])); v.push(v[2].replace(/ \([^()]*\)/g, ''));
    if (habitual) { v = v.concat(habitual); } else {
      var tros = v[3].split(' · '), f = font ? font[1] + (or ? or[0] : '') : null;
      if (tros.length > 2) { v.push(tros.slice(1).join(' · ')); }
      if (f) { v.push([f].concat(tros.slice(1)).join(' · ')); }
      if (tros.length > 2) { v.push(tros[0] + ' · ' + tros[2]); if (f) { v.push(f + ' · ' + tros[2]); } }
    }
    return v.filter(function (x, i) { return v.indexOf(x) === i; });
  }
  function primerNom(t) { return t.replace(/ - [^·(]*?(?= ?[·(]|$)/g, ''); }      // «Perafita - Puigpedrós» → «Perafita»
  function opcionsBase() {
    var c = colors();
    return {
      locale: 'ca-ES', responsive: true, maintainAspectRatio: false, animation: { duration: 300 },
      interaction: { mode: Chart.Interaction.modes.perX ? 'perX' : 'nearest', axis: 'x', intersect: false },
      elements: { point: { radius: 0, hoverRadius: 4, hitRadius: 6 }, line: { borderWidth: 1.6, cubicInterpolationMode: 'monotone' } },
      plugins: { legend: { display: true, position: 'bottom', labels: { color: c.text, usePointStyle: true, pointStyle: 'line', pointStyleWidth: 26, generateLabels: entradesLlegenda,
        filter: function (it, d) { return !d.datasets[it.datasetIndex].amagaLlegenda; } } } },
      scales: {}
    };
  }
  function eixY(u, dreta, c) {
    return { position: dreta ? 'right' : 'left', title: { display: true, text: u, color: c.suau }, ticks: { color: c.suau }, grid: { color: c.reixa, drawOnChartArea: !dreta } };
  }

  // Diferències en dues unitats: si el zero no és a la mateixa altura als dos eixos, un «més que l'habitual» queda pintat sota del zero de
  // l'altra corba. Passos rodons per a cada eix i els mateixos passos per sota i per sobre
  function zeroIgual(o, ds) {
    var eixos = ['y', 'y1'].map(function (id) {
      var v = []; ds.forEach(function (x) { if (x.yAxisID === id) { x.data.forEach(function (p) { if (p.y != null) { v.push(p.y); } }); } });
      var a = -Math.min.apply(null, v.concat(0)), b = Math.max.apply(null, v.concat(0)), cru = (Math.max(a, b) || 1) / 4, e = Math.pow(10, Math.floor(Math.log10(cru)));
      return { id: id, a: a, b: b, pas: [1, 2, 2.5, 5, 10].filter(function (k) { return k * e >= cru; })[0] * e };
    });
    var n = function (c) { return Math.max.apply(null, eixos.map(function (x) { return Math.ceil(x[c] / x.pas - 1e-9); })); }, sota = n('a'), sobre = n('b');
    eixos.forEach(function (x) { o.scales[x.id].min = -sota * x.pas; o.scales[x.id].max = sobre * x.pas; o.scales[x.id].ticks.stepSize = x.pas; });
  }

  // ================= MODE 1: sèries dia a dia
  function lloc(c) { var v = VAR[c.v]; return v.est ? nomEst(c.e) : nomVisible(v.tota ? ZONA_TOTA : zones[c.z]); }
  function etiqueta(c) {
    var v = VAR[c.v], o = v.or && c.o !== 't' ? ' ' + c.o : '';
    return tt(v.nom) + o + ' (' + curtFont(v) + (v.beta ? ', BETA' : '') + ') · ' + lloc(c) + ' · ' + nomTemp(c.a);
  }
  // Llegenda curta: només el que canvia d'una corba a l'altra (la resta ja és al títol i a l'eix)
  function etiquetaCurta(c, totes) {
    var dif = function (f) { return totes.some(function (x) { return f(x) !== f(totes[0]); }); };
    var nomV = function (x) { var v = VAR[x.v]; return tt(v.nom) + (v.or && x.o !== 't' ? ' ' + x.o : '') + ' (' + curtFont(v) + (v.beta ? ', BETA' : '') + ')'; };
    var tros = [];
    if (totes.length === 1 || dif(nomV)) { tros.push(nomV(c)); }
    if (totes.length === 1 || dif(lloc)) { tros.push(lloc(c)); }
    if (totes.length === 1 || dif(function (x) { return x.a; })) { tros.push(nomTemp(c.a)); }
    return tros.length ? tros.join(' · ') : etiqueta(c);
  }
  function opcioVar(sel, valor) {
    sel.innerHTML = FONTS.map(function (f) {
      return '<optgroup label="' + esc(f[1]) + '">' + VARS.filter(function (v) { return v.f === f[0]; }).map(function (v) {
        return '<option value="' + v.k + '"' + (v.k === valor ? ' selected' : '') + '>' + esc(tt(v.nom) + (v.beta ? ' (BETA)' : '') + ' · ' + tt(v.u) + ' · ' + curtFont(v)) + '</option>';
      }).join('') + '</optgroup>';
    }).join('');
  }
  function filaCorba(c, i) {
    var v = VAR[c.v], col = colors().pal[i % 6], ts = tempsVar(v);
    var div = document.createElement('div'); div.className = 'lab-corba'; div.dataset.i = i; div.style.setProperty('--c', col);
    var h = '<span class="lab-color" style="background:' + col + '"></span>' +
      '<label><span class="lab-et">Variable</span><select data-c="v"></select></label>';
    if (v.est) {
      h += '<label><span class="lab-et">Estació</span><select data-c="e">' + estacions().map(function (e) {
        return '<option value="' + e.codi + '"' + (e.codi === c.e ? ' selected' : '') + '>' + esc(nomEst(e.codi)) + '</option>'; }).join('') + '</select></label>';
    } else if (!v.tota) {
      h += '<label><span class="lab-et">Zona</span><select data-c="z">' + zones.map(function (z, k) {
        return '<option value="' + k + '"' + (k === c.z ? ' selected' : '') + '>' + esc(nomVisible(z)) + '</option>'; }).join('') + '</select></label>';
    } else { h += '<label><span class="lab-et">Zona</span><select disabled><option>' + esc(nomVisible(ZONA_TOTA)) + '</option></select></label>'; }
    if (v.or) {
      h += '<label><span class="lab-et">Orientació</span><select data-c="o">' + ORIENT.map(function (o) {
        return '<option value="' + o[0] + '"' + (o[0] === c.o ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>';
    }
    h += '<label><span class="lab-et">Temporada</span><select data-c="a">' + ts.slice().reverse().map(function (a) {
      return '<option value="' + a + '"' + (a === c.a ? ' selected' : '') + '>' + nomTemp(a) + '</option>'; }).join('') + '</select></label>';
    h += '<button type="button" class="lab-treu" data-treu title="Treu aquesta corba" aria-label="' + esc(F('Treu la corba {0}', etiqueta(c))) + '">×</button>';
    div.innerHTML = h;
    opcioVar(div.querySelector('[data-c="v"]'), c.v);
    return div;
  }
  function pintaCorbes() {
    var cont = $('s-corbes'); cont.innerHTML = '';
    E.corbes.forEach(function (c, i) { cont.appendChild(filaCorba(c, i)); });
    cont.querySelectorAll('[data-treu]').forEach(function (b) { b.hidden = E.corbes.length < 2; });
    $('s-afegeix').hidden = E.corbes.length >= MAX_CORBES;
    $('s-habitual').checked = E.h; $('s-dif').checked = E.dif;
  }
  $('s-corbes').addEventListener('change', function (e) {
    var s = e.target.closest('select[data-c]'); if (!s) { return; }
    var i = Number(s.closest('.lab-corba').dataset.i), c = E.corbes[i], k = s.dataset.c;
    if (k === 'v') {
      var v = VAR[s.value], ts = tempsVar(v);
      c.v = s.value; if (!v.or) { c.o = 't'; }
      if (v.est && !c.e) { c.e = (estacions()[0] || {}).codi; }
      if (ts.indexOf(c.a) < 0) { c.a = ts[ts.length - 1]; }
    } else if (k === 'z') { c.z = Number(s.value); } else if (k === 'a') { c.a = Number(s.value); } else { c[k] = s.value; }
    // Dues corbes idèntiques no comparen res: si passa, aquesta passa a una temporada que no hi sigui
    var igual = function (p, q) { return p.v === q.v && p.z === q.z && p.o === q.o && p.e === q.e; };
    if (E.corbes.some(function (q, j) { return j !== i && igual(q, c) && q.a === c.a; })) {
      var usades = E.corbes.filter(function (q, j) { return j !== i && igual(q, c); }).map(function (q) { return q.a; });
      var lliures = tempsVar(VAR[c.v]).filter(function (a) { return usades.indexOf(a) < 0; });
      if (lliures.length) { c.a = lliures[lliures.length - 1]; }
    }
    pintaCorbes(); focusCorba(i, '[data-c="' + k + '"]'); pintaSeries();
  });
  // Les files es tornen a escriure: qui va amb el teclat es queda al mateix menú (o al botó de la fila que hi ha ara)
  function focusCorba(i, sel) { var f = $('s-corbes').children[Math.min(i, E.corbes.length - 1)], x = f && f.querySelector(sel); if (!x || x.hidden) { x = $('s-afegeix'); } x.focus({ preventScroll: true }); }
  $('s-corbes').addEventListener('click', function (e) {
    var b = e.target.closest('[data-treu]'); if (!b) { return; }
    var i = Number(b.closest('.lab-corba').dataset.i);
    E.corbes.splice(i, 1); pintaCorbes(); focusCorba(i, '[data-treu]'); pintaSeries();
  });
  $('s-afegeix').addEventListener('click', function () {
    if (!aPunt) { return; }
    var u = E.corbes[E.corbes.length - 1], c = u ? { v: u.v, z: u.z, o: u.o, e: u.e, a: u.a } : { v: 's2_km2', z: 0, o: 't', e: null, a: null };
    var ts = tempsVar(VAR[c.v]), k = ts.indexOf(c.a);
    c.a = k > 0 ? ts[k - 1] : ts[ts.length - 1];       // per defecte, la temporada anterior
    E.corbes.push(c); pintaCorbes(); if (E.corbes.length >= MAX_CORBES) { focusCorba(MAX_CORBES - 1, 'select'); } pintaSeries();
  });
  $('s-habitual').addEventListener('change', function () { E.h = this.checked; pintaSeries(); });
  $('s-dif').addEventListener('change', function () { E.dif = this.checked; pintaSeries(); });

  // La conclusió, damunt del gràfic. Amb una temporada en curs: l'última dada, contra l'habitual, i què hi havia el mateix dia a les
  // altres corbes. Amb temporades acabades: el màxim (superfície, gruix, aigua), el total (mm per dia) o la mitjana de cadascuna.
  // El % de l'habitual de Sentinel-2 és el de la portada (pctHabitual); la resta, en unitats, perquè no es confonguin
  var AMB_MAXIM = ['s2_km2', 's2_pct', 'est', 'alta_mm', 'alta_hm3', 'modis_pct', 'era5_swe'], AMB_TOTAL = ['era5_neu', 'era5_fusio'];
  function valorDia(pts, x) {   // el valor d'aquell dia del calendari; entre dues dades, només si són a 15 dies o menys (com serie-s2.js)
    for (var i = 0; i < pts.length; i++) {
      if (pts[i].x === x) { return { y: pts[i].y }; }
      if (pts[i].x > x) { var a = pts[i - 1], b = pts[i]; return a && diesEntre(a, b) <= MAX_FORAT ? { y: a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x), aprox: true } : null; }
    }
    return null;
  }
  // Mitjana dels dies coberts: cada tram entre dues dades pesa pels dies que dura (les imatges de Sentinel-2 no són regulars) i els
  // forats de més de 15 dies no compten
  function mitjanaDies(pts) {
    var s = 0, w = 0;
    for (var i = 1; i < pts.length; i++) { var d = diesEntre(pts[i - 1], pts[i]); if (d <= MAX_FORAT) { s += d * (pts[i].y + pts[i - 1].y) / 2; w += d; } }
    return w ? s / w : pts.reduce(function (a, p) { return a + p.y; }, 0) / pts.length;
  }
  // Els punts que compten a les frases: a Sentinel-2, els de dies amb la meitat de la zona o més a la vista i, sempre, l'última imatge
  // (la regla de serie-s2.js, com a la portada). Els altres es dibuixen, però el seu valor és sobretot estimat
  function fiables(q) {
    if (q.v.f !== 's2') { return q.p; }
    var u = ultimDe(zones[q.c.z]).data; return q.p.filter(function (p) { return !p.tapat || p.d === u; });
  }
  function frasesSeries(corbes, series) {
    var act = tempDe(D.serie.dies[D.serie.dies.length - 1].data), out = [], ll = corbes.map(function (c, i) { return { c: c, v: VAR[c.v], p: series[i] }; }).filter(function (q) { return q.p.length; });
    if (!ll.length) { return out; }
    var unaVar = ll.every(function (q) { return q.c.v === ll[0].c.v && q.c.o === ll[0].c.o; });
    var nom = function (q) { return (unaVar ? '' : tt(q.v.nom) + ' (' + curtFont(q.v) + ') · ') + tt(lloc(q.c)); };
    var nomA = function (q) { return nom(q) + ' · ' + nomTemp(q.c.a); };
    var val = function (q, y) { var d = q.v.dec && Math.abs(y) < 100 ? q.v.dec : 0; return (q.c.v === 's2_km2' ? kmNeu(y) : num(y, d)) + '\u00a0' + tt(q.v.u); };
    var dif = function (q, y) { return num(Math.abs(y), q.v.dec && Math.abs(y) < 100 ? q.v.dec : 0) + '\u00a0' + (q.v.u === '%' ? F('punts') : tt(q.v.u)); };
    var nul = function (q, y) { return Math.abs(y) < (q.v.dec ? 0.05 : 0.5); };
    if (E.dif) {
      ll.slice(0, 3).forEach(function (q) {
        var h = habitual(q.c), v = h ? fiables(q).map(function (p) { var m = h.f(p.d); return m == null ? null : { x: p.x, y: p.y - m, d: p.d }; }).filter(Boolean) : [];
        if (!v.length) { return; }
        var m = mitjanaDies(v);
        out.push(nul(q, m) ? F('{0}: de mitjana, com l\'habitual.', nomA(q)) : F(m > 0 ? '{0}: de mitjana, {1} més que l\'habitual.' : '{0}: de mitjana, {1} menys que l\'habitual.', nomA(q), dif(q, m)));
      });
      return out;
    }
    var r = ll.filter(function (q) { return q.c.a === act; })[0];
    if (r) {
      var u = r.p[r.p.length - 1], n = nom(r), d = dataLlarga(u.d), y = val(r, u.y), h = habitual(r.c), m = h && r.v.f !== 's2' ? h.f(u.d) : null;
      var pc = r.v.hab === 's2' ? pctHabitual(zones[r.c.z]) : null;
      // Tot el Pirineu amb Sentinel-2: la xifra és de l'última imatge sencera; si l'est en té una de més nova, es diu al costat
      var ne = r.v.f === 's2' && zones[r.c.z] === ZONA_TOTA && window.notaEst && window.notaEst(D.actual);
      if (ne && ne.data > u.d) { d = F('imatge del {0}', d); } else { ne = null; }
      out.push(pc && pc.r != null ? F('{0}, {1}: {2}, el {3}\u00a0% de l\'habitual.', n, d, y, (r.c.v === 's2_km2' && window.pctPetit(pc.r, u.y)) || num(pc.r))
        : m == null ? F('{0}, {1}: {2}.', n, d, y) : nul(r, u.y - m) ? F('{0}, {1}: {2}, com l\'habitual.', n, d, y)
          : F(u.y > m ? '{0}, {1}: {2}, {3} més que l\'habitual.' : '{0}, {1}: {2}, {3} menys que l\'habitual.', n, d, y, dif(r, u.y - m)));
      if (ne) { out.push(ne.frase); }
      ll.filter(function (q) { return q !== r; }).slice(0, 2).forEach(function (q) {
        var qp = fiables(q), w = valorDia(qp, u.x), e = tt(etiquetaCurta(q.c, corbes)), prop = null;
        // Sense cap valor fiable aquell dia: la dada més propera, amb la seva data, si és a 15 dies o menys
        if (!w) { qp.forEach(function (p) { if (Math.abs(p.x - u.x) <= 15 * DIA + 36e5 && (!prop || Math.abs(p.x - u.x) < Math.abs(prop.x - u.x))) { prop = p; } }); }
        out.push(w ? F('{0}, a la mateixa data: {1}.', e, (w.aprox ? '≈\u00a0' : '') + val(q, w.y)) : prop ? F('{0}, {1}: {2}.', e, dataLlarga(prop.d), val(q, prop.y)) : F('{0}: sense dades a prop d\'aquesta data.', e));
      });
      return out;
    }
    ll.slice(0, 3).forEach(function (q) {
      var v = fiables(q), s = q.p.reduce(function (a, p) { return a + p.y; }, 0); if (!v.length) { v = q.p; }
      // El màxim, com a «Temporada a temporada»: els dies amb més de mitja zona tapada no hi compten (és una estimació sota els núvols)
      if (AMB_MAXIM.indexOf(q.c.v) >= 0) { var mx = v.reduce(function (a, p) { return p.y > a.y ? p : a; }); out.push(F(q.p.falten ? '{0}: màxim de {1} ({2}), només entre els dies amb dades.' : '{0}: màxim de {1} ({2}).', nomA(q), val(q, mx.y), dataLlarga(mx.d))); }
      else if (AMB_TOTAL.indexOf(q.c.v) >= 0) { out.push(F('{0}: total de {1}.', nomA(q), num(s) + '\u00a0mm')); }
      else { out.push(F('{0}: mitjana de {1}.', nomA(q), val(q, mitjanaDies(v)))); }
    });
    return out;
  }

  // Torn de cada mode: si mentre arriba una resposta s'ha triat una altra cosa, la resposta vella es descarta
  var torn = { s: 0, p: 0, g: 0, z: 0 };
  var exportS = null;
  // El resum automàtic de comu.js donaria com a màxim un dia sota els núvols: qui no veu el gràfic hi troba el títol i la conclusió
  var textSeries = { id: 'textSeries', afterUpdate: function (ch) { clearTimeout(ch.$lab); ch.$lab = setTimeout(function () {
    if (ch.canvas && $('s-titol').textContent) { ch.canvas.setAttribute('role', 'img'); ch.canvas.setAttribute('aria-label', F('Gràfic: {0}. {1}', $('s-titol').textContent, $('s-frase').textContent)); } }, 200); } };
  function pintaSeries() {
    if (!aPunt) { return; }      // una casella tocada abans que arribin les dades: es pintarà en arribar
    var tornS = ++torn.s;
    desaAdreca();
    var c = colors(), corbes = E.corbes.slice(), nota = [], fonts = {};
    $('s-buit').hidden = false; $('s-buit-t').textContent = 'Carregant…'; espera('s', true); exportS = null;
    Promise.all(corbes.map(function (cb) { return dadesCorba(cb).catch(function () { var b = []; b.error = true; return b; }); })).then(function (series) {
      if (tornS !== torn.s) { return; }
      espera('s', false);
      var unitats = [], ds = [], min = Infinity, max = -Infinity, files = [], beta = false, ctx = false, nTapats = 0;
      corbes.forEach(function (cb, i) {
        var v = VAR[cb.v], pts = series[i], hab = habitual(cb), col = c.pal[i % 6], error = pts.error;
        if (pts.falten) { nota.push(F('{0}: fins al 15 de novembre del 2021 falten els dies amb més de 60\u00a0cm, que es van descartar en validar les dades i encara s\'han de recuperar.', lloc(cb))); }
        if (pts.tapats && pts.length) { nota.push(F('{0}: MODIS i VIIRS arriben fins al {1}, l\'últim dia prou clar.', tt(lloc(cb)), dataLlarga(pts[pts.length - 1].d))); }
        var u = (E.dif ? 'Δ ' : '') + v.u;
        if (E.dif) {
          if (!hab) { nota.push(F('Sense valor habitual (no es dibuixa en mode diferència): {0}.', tt(v.nom) + ' (' + curtFont(v) + ')')); return; }
          pts = pts.map(function (p) { var h = hab.f(p.d); return h == null ? null : { x: p.x, y: p.y - h, d: p.d, tapat: p.tapat }; }).filter(Boolean);
        }
        var eix = unitats.indexOf(u);
        if (eix < 0) {
          if (unitats.length >= 2) { nota.push(F('Com a màxim es poden combinar dues unitats: {0} ({1}) no es dibuixa.', tt(v.nom), u)); return; }
          unitats.push(u); eix = unitats.length - 1;
        }
        fonts[CREDIT[v.f]] = 1; if (v.beta) { beta = true; } if (v.f === 'modis' || v.f === 'era5') { ctx = true; }
        if (!pts.length) { nota.push(F(error ? 'No s\'han pogut carregar: {0}. Torna-ho a provar.' : 'Sense dades: {0}.', etiqueta(cb))); }
        pts.forEach(function (p) { if (p.tapat) { nTapats++; } });
        pts.forEach(function (p) { min = Math.min(min, p.x); max = Math.max(max, p.x); files.push([etiqueta(cb), p.d, p.y, u]); });
        // Estacions: un forat de més de 10 dies no es dibuixa com si fos neu mesurada. La resta, puntejat a partir de 15
        var serieD = v.est ? ambTalls(pts) : ambForats(pts);
        if (!v.est && teForats(serieD)) { nota.push(F('Línia de punts: més de 15 dies sense cap valor.')); }
        ds.push({ label: etiquetaCurta(cb, corbes), data: serieD, borderColor: col, backgroundColor: col, yAxisID: eix ? 'y1' : 'y', spanGaps: !v.est, segment: { borderDash: FORAT },
          // Buits, els punts que la frase de dalt no compta com a màxim (més de mitja zona tapada)
          pointRadius: v.punts ? function (x) { return x.raw && x.raw.tapat ? 3 : 2.5; } : 0, pointBackgroundColor: function (x) { return x.raw && x.raw.tapat ? colors().fons : col; }, pointBorderColor: col, pointBorderWidth: 1.4,
          borderWidth: i === 0 ? 2.2 : 1.7, unitat: v.u, dec: v.dec, order: 1 });
        if (E.h && !E.dif && hab) {
          var clau = cb.v + cb.z + cb.o;
          if (!ds.some(function (d) { return d.clauHab === clau; })) {
            var g = c.gris;
            var unaZ = v.tota || !corbes.some(function (x) { return x.z !== cb.z; });
            var altraVar = corbes.some(function (x) { return x.v !== cb.v && VAR[x.v].f === v.f && VAR[x.v].hab; });   // dues línies de la mateixa font: es diu de què és cadascuna
            var de = [altraVar ? tt(v.nom) : '', unaZ ? '' : primerNom(lloc(cb))].filter(Boolean);
            ds.push({ label: [tt(hab.nom)].concat(altraVar ? tt(v.nom) : [], unaZ ? [] : lloc(cb)).join(' · '), nomsHabitual: de.length ? [F('Habitual · {0}', de.join(' · '))].concat(de.map(function (x) { return F('Habitual · {0}', x); })) : [], clauHab: clau, data: hab.mitjana, borderColor: g, backgroundColor: g, borderDash: [6, 4], borderWidth: 1.4,
              yAxisID: eix ? 'y1' : 'y', spanGaps: true, unitat: v.u, dec: v.dec, order: 2, pointRadius: 0 });
            if (hab.p10 && hab.p90) {
              ds.push({ label: 'p90', data: hab.p90, borderWidth: 0, pointRadius: 0, backgroundColor: col + '22', fill: '+1', yAxisID: eix ? 'y1' : 'y', amagaLlegenda: true, amagaTooltip: true, order: 3 });
              ds.push({ label: 'p10', data: hab.p10, borderWidth: 0, pointRadius: 0, fill: false, yAxisID: eix ? 'y1' : 'y', amagaLlegenda: true, amagaTooltip: true, order: 3 });
              nota.push(F('La franja ombrejada és el rang habitual (8 de cada 10 temporades).'));
            }
          }
        } else if (E.h && !E.dif && !hab) { nota.push(F('Sense valor habitual: {0}.', tt(v.nom) + ' (' + curtFont(v) + ')')); }
      });
      if (!isFinite(min)) { $('s-buit').hidden = false; $('s-buit-t').textContent = series.some(function (p) { return p.error; }) ? NO_CARREGA : 'No hi ha dades per a aquesta combinació.'; if (window.graficProper) { graficProper.cancela($('g-lab-s')); } if (grafics['g-lab-s']) { grafics['g-lab-s'].destroy(); delete grafics['g-lab-s']; } $('s-nota').innerHTML = frases(nota); $('s-titol').textContent = ''; $('s-frase').innerHTML = ''; exportS = null; return; }
      $('s-buit').hidden = true;
      var d0 = new Date(min); d0.setDate(1); var d1 = new Date(max); d1.setMonth(d1.getMonth() + 1, 1);
      var o = opcionsBase();
      o.scales.x = eixCalendari(d0.getTime(), d1.getTime());
      o.scales.y = eixY(unitats[0], false, c);
      if (unitats[1]) { o.scales.y1 = eixY(unitats[1], true, c); if (E.dif) { zeroIgual(o, ds); } }
      o.plugins.tooltip = { filter: function (it) { return !it.dataset.amagaTooltip; }, callbacks: {
        title: function (it) { var r = it.length && it[0].raw; return r && r.d ? dataLlarga(r.d) : it.length ? mesDia(it[0].parsed.x) : ''; },
        // Les imatges de cada temporada no són dels mateixos dies: si la corba en té una altra data, es diu
        label: function (it) { var d = it.raw && it.raw.d, d0 = it.chart.tooltip.dataPoints; d0 = d0 && d0[0].raw && d0[0].raw.d;
          return it.dataset.label + ': ' + num(it.parsed.y, it.dataset.dec) + ' ' + (E.dif ? 'Δ ' : '') + it.dataset.unitat + (d && d0 && d.slice(5) !== d0.slice(5) ? ' (' + mesDia(d) + ')' : ''); } } };
      dibuixa('g-lab-s', { type: 'line', data: { datasets: ds }, options: o, plugins: [textSeries] });
      var txt = [];
      if (ctx) { txt.push(F('MODIS i ERA5-Land són context climàtic: la xifra de referència del web és la de Sentinel-2.')); }
      if (nTapats) { txt.push(F('Punts buits ({0}): dies amb més de la meitat de la zona tapada. El valor és sobretot estimat i no compta per al màxim ni per a la mitjana.', nTapats)); }
      txt = txt.concat(nota.filter(function (x, i, a) { return a.indexOf(x) === i; }));
      $('s-nota').innerHTML = frases(txt) + (beta ? ' <span>' + F('Algunes dades són estimacions') + '</span> ' + BETA : '');
      var uniq = function (f) { return corbes.map(f).filter(function (x, i, a) { return a.indexOf(x) === i; }); };
      var titol = uniq(function (cb) { var v = VAR[cb.v]; return tt(v.nom) + (v.or && cb.o !== 't' ? ' ' + cb.o : '') + ' (' + curtFont(v) + ')'; }).join(' / ') + ' · ' + uniq(lloc).join(', ') + ' · ' + uniq(function (cb) { return nomTemp(cb.a); }).join(', ');
      if (E.dif) { titol = F('Diferència amb l\'habitual: {0}', titol); }
      $('s-titol').textContent = titol;
      $('s-frase').innerHTML = frases(frasesSeries(corbes, series));
      exportS = exporta({ titol: titol, canvas: $('g-lab-s'),
        fonts: Object.keys(fonts).join(' '), cap: ['corba', 'data', 'valor', 'unitat'], files: files });
    });
  }

  // ================= MODE 2: temporada a temporada
  var INDS = [
    { k: 's2_mitjana', f: 's2', nom: 'Superfície nevada mitjana', u: 'km²', desc: 'Superfície nevada mitjana entre l\'1 de novembre i l\'1 de juny (Sentinel-2, com al rànquing de la portada): els dies sense imatge clara s\'omplen amb la mitjana de les altres temporades.' },
    { k: 's2_max', f: 's2', nom: 'Superfície nevada màxima', u: 'km²', desc: 'La superfície nevada més gran en una imatge Sentinel-2 amb la meitat de la zona o més a la vista. La part tapada pels núvols és estimada.' },
    { k: 'alta_max', f: 'alta', nom: "Màxim d'aigua a la neu", u: 'mm', dec: 1, beta: true, desc: "El màxim setmanal d'aigua a la neu de la millor estimació (Sentinel-2 + XEMA), des del 2021." },
    { k: 'isoterma_hivern', f: 'xema', nom: "Isoterma de 0\u00a0°C d'hivern", u: 'm', tota: true, senseZero: true, desc: 'Altitud mitjana de la isoterma de 0\u00a0°C de desembre a març, sempre amb les mateixes 10 estacions de la XEMA. Només per a tota l\'àrea, des de la temporada 2002-03.' },
    { k: 'dies_neu', f: 'modis', nom: 'Dies de neu', u: 'dies', desc: 'Nombre mitjà de dies que un punt de la zona ha estat nevat (de l\'1 d\'octubre al 31 de juliol).' },
    { k: 'dies_50', f: 'modis', nom: 'Dies amb més de mitja zona nevada', u: 'dies', desc: 'Dies en què més de la meitat de la zona era nevada.' },
    { k: 'sup_max_km2', f: 'modis', nom: 'Superfície màxima', u: 'km²', desc: 'La superfície nevada més gran de la temporada (MODIS i VIIRS).' },
    { k: 'inici', f: 'modis', nom: 'Arribada de la neu', data: true, desc: 'Primer dia en què la superfície nevada arriba a la meitat del màxim de la temporada.' },
    { k: 'data_max', f: 'modis', nom: 'Dia de la superfície màxima', data: true, desc: 'Dia en què la superfície nevada va ser més gran.' },
    { k: 'fusio', f: 'modis', nom: 'Data de fusió', data: true, desc: 'Primer dia en què la superfície nevada baixa definitivament per sota de la meitat del màxim.' },
    { k: 'vel_fusio_km2_dia', f: 'modis', nom: 'Velocitat de fusió', u: 'km²/dia', dec: 1, desc: 'Superfície nevada que es perd cada dia mentre es fon, entre el 80\u00a0% i el 20\u00a0% del màxim.' },
    { k: 'albedo_primavera', f: 'modis', nom: 'Albedo de primavera', u: '%', dec: 1, beta: true, senseZero: true, desc: 'Albedo mitjà de la neu al març i l\'abril. Com més baix, més bruta o envellida és la neu.' },
    { k: 'swe_max_mm', f: 'era5', mesura: 'swe_max', nom: 'Aigua màxima a la neu', u: 'mm', desc: 'El màxim d\'aigua emmagatzemada a la neu de la temporada, en mm (ERA5-Land).' },
    { k: 'swe_max_hm3', f: 'era5', mesura: 'swe_max', nom: 'Aigua màxima a la neu (volum)', u: 'hm³', desc: 'El màxim d\'aigua emmagatzemada a la neu de la temporada, en hm³ (ERA5-Land).' },
    { k: 'data_swe_max', f: 'era5', nom: "Dia del màxim d'aigua", data: true, desc: 'Dia en què la neu guardava més aigua (ERA5-Land).' },
    { k: 'fi_neu_swe', f: 'era5', nom: "Fi de l'aigua a la neu", data: true, desc: 'Primer dia, després del màxim, en què l\'aigua a la neu baixa del 10\u00a0% del màxim (ERA5-Land).' },
    { k: 'fusio_mm_dia', f: 'era5', nom: 'Fusió mitjana', u: 'mm/dia', dec: 1, desc: 'Aigua que perd la neu cada dia de mitjana, des del màxim fins que en queda el 10\u00a0% (ERA5-Land).' },
    { k: 'neu_caiguda_mm', f: 'era5', nom: 'Neu caiguda', u: 'mm', desc: 'Total de neu caiguda a la temporada, en mm d\'aigua (ERA5-Land).' },
    { k: 't_hivern', f: 'era5', nom: "Temperatura d'hivern", u: '°C', dec: 1, desc: 'Temperatura mitjana a 2\u00a0m per sobre dels 1.000\u00a0m, de desembre a febrer (ERA5-Land).' }
  ];
  var IND = { any: { k: 'any', nom: 'Temporada', u: '' } }; INDS.forEach(function (x) { IND[x.k] = x; });
  function opcionsInd(sel, valor, ambAny, altre) {
    // L'indicador de l'altre eix no es pot triar: el mateix indicador als dos eixos és una comparació buida
    sel.innerHTML = (ambAny ? '<option value="any"' + (valor === 'any' ? ' selected' : '') + '>Temporada (any)</option>' : '') + FONTS.map(function (f) {
      var l = INDS.filter(function (x) { return x.f === f[0]; }); if (!l.length) { return ''; }
      return '<optgroup label="' + esc(f[1]) + '">' + l.map(function (x) {
        return '<option value="' + x.k + '"' + (x.k === valor ? ' selected' : '') + (x.k === altre ? ' disabled' : '') + '>' + esc(tt(x.nom) + (x.beta ? ' (BETA)' : '') + (x.u ? ' · ' + tt(x.u) : '')) + '</option>';
      }).join('') + '</optgroup>';
    }).join('');
  }
  // Indicadors que depenen del màxim o de la fusió: amb la temporada en curs encara no se saben, i no es donen
  var DE_FINAL = ['inici', 'data_max', 'data_swe_max', 'fusio', 'vel_fusio_km2_dia', 'fi_neu_swe', 'fusio_mm_dia'];
  // Valors de cada temporada: {any: {k: valor}} (les dates, en dies des de l'1 d'octubre del calendari de referència,
  // que té 29 de febrer: així la mateixa data cau al mateix lloc cada any; la data de debò es desa a k_d)
  function valorsTemporada(z) {
    var out = {}, act = actualS2();
    D.resum.temporades.forEach(function (a) {
      var ind = perZona(D.resum.indicadors[a] || {}, z) || {}, indT = perZona(D.resum.indicadors[a] || {}, ZONA_TOTA) || {}, r = { complet: !!indT.complet };
      INDS.forEach(function (x) {
        if (x.f !== 'modis' && x.f !== 'era5' && x.k !== 'isoterma_hivern') { return; }
        var v = (x.tota ? indT : ind)[x.k];
        if (v == null || (!r.complet && DE_FINAL.indexOf(x.k) >= 0)) { return; }
        r[x.k] = x.data ? Math.round((xRef(v) - new Date(2003, 9, 1)) / DIA) : v;
        if (x.data) { r[x.k + '_d'] = v; }
      });
      out[a] = r;
    });
    // La mitjana, com al rànquing de la portada (pintaRanking, index.html): a les temporades acabades, un dia sense valor (més de 15 dies
    // sense imatge clara) s'omple amb la mitjana de les altres. Si no, una temporada sense dades al novembre sortia massa nevada
    var S = {}; tempsS2().forEach(function (a) { var si = interpS2(z, a, 'km2'); if (si) { S[a] = si; } });
    Object.keys(S).map(Number).forEach(function (a) {
      var altres = Object.keys(S).filter(function (b) { return Number(b) !== a && Number(b) !== act; }), mx = 0;
      var v = S[a].map(function (x, i) {
        if (x != null || a === act) { return x; }
        var o = altres.map(function (b) { return S[b][i]; }).filter(function (y) { return y != null; });
        return o.length ? o.reduce(function (p, q) { return p + q; }, 0) / o.length : null;
      }).filter(function (x) { return x != null; });
      D.serie.dies.forEach(function (d) { var q = d.zones[z]; if (tempS2(d.data) === a && q && q.neu_est_ha != null && (q.pct_sense_dades == null || q.pct_sense_dades <= 50) && q.neu_est_ha / 100 > mx) { mx = q.neu_est_ha / 100; } });
      out[a] = out[a] || {}; out[a].s2_mitjana = v.reduce(function (p, q) { return p + q; }, 0) / v.length; out[a].s2_max = mx;
      if (a === act) { out[a].enCursS2 = true; }
    });
    if (D.alta) {
      Object.keys(D.alta.temporades).forEach(function (a) {
        var s = perZona(D.alta.temporades[a].zones, z), v = s ? s.mm.filter(function (x) { return x != null; }) : [];
        if (v.length) { out[a] = out[a] || {}; out[a].alta_max = Math.max.apply(null, v); }
      });
    }
    var ult = D.resum.temporades[D.resum.temporades.length - 1];
    Object.keys(out).forEach(function (a) { out[a].enCurs = Number(a) === ult || Number(a) === act; });
    return out;
  }
  function fmtInd(x, v) {
    if (v == null) { return '–'; }
    if (x.k === 'any') { return nomTemp(v); }
    if (x.data) { return mesDia(new Date(2003, 9, 1 + Math.round(v)).getTime()); }
    return num(v, x.dec) + (x.u ? ' ' + tt(x.u) : '');
  }
  function pearson(p) {
    var n = p.length; if (n < 5) { return null; }
    var mx = 0, my = 0; p.forEach(function (q) { mx += q[0]; my += q[1]; }); mx /= n; my /= n;
    var sxy = 0, sxx = 0, syy = 0; p.forEach(function (q) { sxy += (q[0] - mx) * (q[1] - my); sxx += (q[0] - mx) * (q[0] - mx); syy += (q[1] - my) * (q[1] - my); });
    return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
  }
  // Amb n temporades, una r així podria sortir per casualitat? Prova t de Student de dues cues al 95 % (n − 2 graus de llibertat):
  // amb 9 temporades cal |r| ≥ 0,67; amb 25, |r| ≥ 0,40. Ho recalcula .github/scripts/prova_laboratori.py
  var T95 = [12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.160, 2.145, 2.131, 2.120, 2.110, 2.101, 2.093, 2.086, 2.080, 2.074, 2.069, 2.064, 2.060, 2.056, 2.052, 2.048, 2.045, 2.042];
  function potSerAtzar(r, n) { var gl = n - 2; return Math.abs(r) < 1 && Math.abs(r) * Math.sqrt(gl / (1 - r * r)) < (T95[gl - 1] || 2.04); }
  var ordreT = { k: 'any', desc: true }, exportT = null;
  ['t-x', 't-y', 't-zona'].forEach(function (id) {
    $(id).addEventListener('change', function () {
      if (!IND[$('t-x').value] || !IND[$('t-y').value]) { return; }   // opcions encara buides: la pestanya no s'ha obert
      var nx = $('t-x').value, ny = $('t-y').value;
      if (nx === ny) {        // mai el mateix indicador als dos eixos: s'intercanvien
        if (id === 't-x') { ny = E.tx !== 'any' ? E.tx : (nx !== 'dies_neu' ? 'dies_neu' : 's2_mitjana'); } else { nx = E.ty; }
      }
      E.tx = nx; E.ty = ny; if (id === 't-zona') { E.tz = Number($('t-zona').value); } pintaTemporades();
    });
  });
  $('t-cap').addEventListener('click', function (e) {
    var th = e.target.closest('th[data-k]'); if (!th) { return; }
    if (ordreT.k === th.dataset.k) { ordreT.desc = !ordreT.desc; } else { ordreT.k = th.dataset.k; ordreT.desc = true; }
    pintaTemporades();
  });
  // El resum automàtic de comu.js (últim valor, màxim, mínim) no serveix per a un núvol de punts amb dates en dies: qui no veu el gràfic hi
  // troba el títol i la conclusió, i els valors a la taula de sota
  var textPunts = { id: 'textPunts', afterUpdate: function (ch) { clearTimeout(ch.$lab); ch.$lab = setTimeout(function () {
    if (ch.canvas && exportT) { ch.canvas.setAttribute('role', 'img'); ch.canvas.setAttribute('aria-label', F('Gràfic: {0}. {1} Els valors són a la taula de sota.', exportT.titol, $('t-veredicte').textContent)); } }, 200); } };
  function pintaTemporades() {
    desaAdreca();
    opcionsInd($('t-x'), E.tx, true, E.ty); opcionsInd($('t-y'), E.ty, false, E.tx);
    if (E.tx === 'any' && ordreT.k === 'x') { ordreT = { k: 'any', desc: true }; }   // la columna per on s'ordenava ja no hi és
    var X = IND[E.tx], Y = IND[E.ty], tota = !!(X.tota || Y.tota), z = tota ? ZONA_TOTA : zones[E.tz], c = colors();
    $('t-zona').value = tota ? zones.indexOf(ZONA_TOTA) : E.tz; $('t-zona').disabled = tota;   // la zona triada es recupera després (E.tz)
    var vals = valorsTemporada(z), anys = Object.keys(vals).map(Number).sort();
    var files = anys.map(function (a) { var r = vals[a]; return { a: a, x: X.k === 'any' ? a : r[X.k], y: r[Y.k], xd: r[X.k + '_d'], yd: r[Y.k + '_d'], enCurs: r.enCurs }; })
      .filter(function (f) { return f.x != null && f.y != null; });
    if (!files.length) {
      $('t-buit').hidden = false; $('t-buit-t').textContent = 'No hi ha cap temporada amb aquests dos indicadors.';
      if (window.graficProper) { graficProper.cancela($('g-lab-t')); } if (grafics['g-lab-t']) { grafics['g-lab-t'].destroy(); delete grafics['g-lab-t']; }
      $('t-files').innerHTML = ''; $('t-nota').textContent = ''; $('t-veredicte').textContent = ''; return;
    }
    $('t-buit').hidden = true;
    var a0 = files[0].a, a1 = files[files.length - 1].a;
    var colorAny = function (a) { var t = a1 === a0 ? 1 : (a - a0) / (a1 - a0); return fosc() ? 'rgba(90,162,255,' + (0.35 + 0.65 * t).toFixed(2) + ')' : 'rgba(31,111,235,' + (0.3 + 0.7 * t).toFixed(2) + ')'; };
    var acabades = files.filter(function (f) { return !f.enCurs; }), enCurs = files.filter(function (f) { return f.enCurs; });
    var punt = function (f) { return { x: f.x, y: f.y, a: f.a }; };
    var ds = [{ label: 'Temporades acabades', data: acabades.map(punt), pointRadius: 5, pointHoverRadius: 7, showLine: X.k === 'any', borderColor: c.gris + '88', borderWidth: 1,
      pointBackgroundColor: acabades.map(function (f) { return colorAny(f.a); }), pointBorderColor: c.pal[0], pointBorderWidth: 1.2 }];
    if (enCurs.length) { ds.push({ label: 'Temporada en curs (encara no ha acabat)', data: enCurs.map(punt), pointRadius: 6, pointStyle: 'circle', borderColor: '#e8590c', pointBorderColor: '#e8590c', pointBorderWidth: 2, pointBackgroundColor: 'transparent', backgroundColor: 'transparent' }); }
    var eixInd = function (x, pos, eix) {
      var o = { position: pos, title: { display: true, text: x.k === 'any' ? 'Temporada' : tt(x.nom) + (x.u ? ' (' + tt(x.u) + ')' : ''), color: c.suau }, ticks: { color: c.suau }, grid: { color: c.reixa } };
      if (x.data || x.k === 'any') { o.ticks.callback = function (v) { return fmtInd(x, v); }; }
      else if (!x.senseZero && files.every(function (f) { return f[eix] >= 0; })) { o.beginAtZero = true; }   // quantitats: els dos eixos des de 0 (una altitud o un albedo, no)
      if (x.k === 'any') { o.ticks.stepSize = 2; o.ticks.callback = function (v) { return v % 1 ? '' : nomTemp(v); }; }
      return o;
    };
    var mateix = X.mesura && X.mesura === Y.mesura;    // la mateixa mesura en unitats diferents: r = 1 per força
    var r = mateix ? null : pearson(acabades.map(function (f) { return [f.x, f.y]; })), txt = [];
    if (r != null && X.k !== 'any') {     // recta de mínims quadrats (només temporades acabades)
      var n = acabades.length, mx = 0, my = 0, sxy = 0, sxx = 0, xmin = Infinity, xmax = -Infinity;
      acabades.forEach(function (f) { mx += f.x / n; my += f.y / n; xmin = Math.min(xmin, f.x); xmax = Math.max(xmax, f.x); });
      acabades.forEach(function (f) { sxy += (f.x - mx) * (f.y - my); sxx += (f.x - mx) * (f.x - mx); });
      var pend = sxy / sxx, rec = function (x) { return { x: x, y: my + pend * (x - mx) }; };
      ds.push({ label: 'Recta de regressió', type: 'line', pointStyle: 'line', pointBorderColor: c.gris, pointBorderWidth: 2, data: [rec(xmin), rec(xmax)], borderColor: c.gris, borderDash: [6, 4], borderWidth: 1.3, pointRadius: 0, pointHitRadius: 0, order: 3 });
    }
    dibuixa('g-lab-t', { type: 'scatter', data: { datasets: ds }, options: {
      locale: 'ca-ES', responsive: true, maintainAspectRatio: false, animation: { duration: 300 },
      plugins: { legend: { position: 'bottom', labels: { color: c.text, usePointStyle: true, generateLabels: entradesLlegenda } },
        tooltip: { filter: function (it) { return it.raw && it.raw.a != null; }, callbacks: { title: function (it) { return it.length ? nomTemp(it[0].raw.a) : ''; },
          label: function (it) { return (X.k === 'any' ? '' : tt(X.nom) + ': ' + fmtInd(X, it.raw.x) + ' · ') + tt(Y.nom) + ': ' + fmtInd(Y, it.raw.y); } } } },
      scales: { x: eixInd(X, 'bottom', 'x'), y: eixInd(Y, 'left', 'y') } }, plugins: [textPunts] });
    // La conclusió, damunt del gràfic: si van junts o no o, per temporada, la que més i la que menys (només les acabades)
    var ver = '', R = Math.abs(r);
    if (X.k !== 'any') {
      ver = mateix ? F('Els dos eixos mesuren el mateix (en unitats diferents): la relació és perfecta per força i no diu res.') : r == null ? F('Calen almenys 5 temporades acabades per calcular la relació.') :
        F(R < 0.4 ? 'No hi ha cap relació clara entre tots dos (r = {0}, {1} temporades acabades).' :
          potSerAtzar(r, acabades.length) ? (r > 0 ? 'Sembla que van junts, però amb només {1} temporades acabades podria ser casualitat (r = {0}).' : 'Sembla que van al revés, però amb només {1} temporades acabades podria ser casualitat (r = {0}).') : R >= 0.7 ? (r > 0 ? 'Van junts: quan un puja, l\'altre també sol pujar (r = {0}, {1} temporades acabades).' : 'Van al revés: quan un puja, l\'altre sol baixar (r = {0}, {1} temporades acabades).') :
          r > 0 ? 'Van junts només en part: quan un puja, l\'altre puja sovint, però no sempre (r = {0}, {1} temporades acabades).' : 'Van al revés només en part: quan un puja, l\'altre baixa sovint, però no sempre (r = {0}, {1} temporades acabades).', num(r, 2), acabades.length);
      if (!mateix && R >= 0.4) { txt.push(F('Relació no vol dir causa.')); }
      if (mateix || r != null) { ver = nomZ(z) + ' · ' + ver; }
      if (!mateix && r != null && (X.data || Y.data)) { txt.push(F('En les dates, pujar vol dir més tard.')); }
      var font = function (x) { return x.f === 'alta' ? 's2' : x.f; };   // l'aigua a la neu surt de la superfície de Sentinel-2
      if (!mateix && R >= 0.4 && font(X) === font(Y) && X.f !== 'era5') { txt.push(F('Totes dues xifres surten de les mateixes imatges: és normal que estiguin relacionades.')); }
      if (!mateix && R >= 0.4 && X.f === 'era5' && Y.f === 'era5') { txt.push(F('Totes dues xifres surten del mateix model, ERA5-Land: la relació diu com es comporta el model, i cap mesura no la confirma.')); }
    } else if (acabades.length > 1) {
      var oy = acabades.slice().sort(function (p, q) { return q.y - p.y; }), dalt = oy[0], baix = oy[oy.length - 1];
      var iguals = function (f) { return acabades.filter(function (g) { return fmtInd(Y, g.y) === fmtInd(Y, f.y); }).map(function (g) { return nomTemp(g.a); }).join(', '); };
      ver = F(Y.data ? '{0} · {1}: la més tardana va ser la temporada {2} ({3}) i la més primerenca, la {4} ({5}).' : '{0} · {1}: el valor més alt és de la temporada {2} ({3}) i el més baix, de la {4} ({5}).',
        nomZ(z), tt(Y.nom), iguals(dalt), fmtInd(Y, dalt.y), iguals(baix), fmtInd(Y, baix.y));
    }
    $('t-veredicte').innerHTML = frases([ver]);
    if (!enCurs.length && [X, Y].some(function (x) { return DE_FINAL.indexOf(x.k) >= 0; })) { txt.push(F('La temporada en curs no hi és: això només se sap quan s\'acaba.')); }
    txt.push(F('Eix vertical:'), tt(Y.desc)); if (X.k !== 'any') { txt.push(F('Eix horitzontal:'), tt(X.desc)); }
    if (X.f === 'modis' || X.f === 'era5' || Y.f === 'modis' || Y.f === 'era5') { txt.push(F('MODIS i ERA5-Land són context climàtic: la xifra de referència del web és la de Sentinel-2.')); }
    $('t-nota').innerHTML = frases(txt) + (X.beta || Y.beta ? ' <span>' + F('Algunes dades són estimacions') + '</span> ' + BETA : '');
    // taula
    var cols = [{ k: 'any', nom: 'Temporada' }, { k: 'y', nom: tt(Y.nom) }].concat(X.k === 'any' ? [] : [{ k: 'x', nom: tt(X.nom) }]);
    ambFocus($('t-cap'), 'c', function () { $('t-cap').innerHTML = cols.map(function (x) { var act = ordreT.k === x.k;
        return '<th scope="col" data-k="' + x.k + '" class="ordenable' + (act ? ' actiu" aria-sort="' + (ordreT.desc ? 'descending' : 'ascending') : '') + '"><button type="button" data-c="' + x.k + '">' + esc(tt(x.nom)) + (act ? '<span aria-hidden="true">' + (ordreT.desc ? ' ▼' : ' ▲') + '</span>' : '') + '</button></th>'; }).join(''); });
    var ord = files.slice().sort(function (p, q) { var k = ordreT.k === 'any' ? 'a' : ordreT.k, d = (p[k] - q[k]) * (ordreT.desc ? -1 : 1); return d || q.a - p.a; });
    $('t-files').innerHTML = ord.map(function (f) {
      return '<tr><td>' + nomTemp(f.a) + (f.enCurs ? ' <span class="en-curs">en curs</span>' : '') + '</td><td>' + fmtInd(Y, f.y) + '</td>' + (X.k === 'any' ? '' : '<td>' + fmtInd(X, f.x) + '</td>') + '</tr>';
    }).join('');
    var fts = {}; [X, Y].forEach(function (x) { if (x.f) { fts[CREDIT[x.f]] = 1; } });
    exportT = exporta({ titol: X.k === 'any' ? F('{0} per temporada · {1}', tt(Y.nom), nomZ(z)) : F('{0} vs. {1} · {2}', tt(Y.nom), tt(X.nom), nomZ(z)), canvas: $('g-lab-t'), fonts: Object.keys(fts).join(' '),
      cap: ['temporada', E.ty + (Y.u ? ' (' + Y.u + ')' : '')].concat(X.k === 'any' ? [] : [E.tx + (X.u ? ' (' + X.u + ')' : '')]).concat(['en_curs']),
      files: files.map(function (f) { var row = [nomTemp(f.a), Y.data ? f.yd : f.y]; if (X.k !== 'any') { row.push(X.data ? f.xd : f.x); } row.push(f.enCurs ? 'sí' : 'no'); return row; }) });
  }

  // ================= MODE 3: temporades semblants
  var exportP = null;
  ['p-temp', 'p-zona', 'p-font'].forEach(function (id) {
    $(id).addEventListener('change', function () {
      if (id === 'p-font') { E.pf = $('p-font').value; E.pa = null; } else { E.pa = Number($('p-temp').value); }
      E.pz = Number($('p-zona').value); pintaSemblants();
    });
  });
  function seriesSemblants(z) {
    if (E.pf === 's2') {
      var out = {}; tempsS2().forEach(function (a) { var s = interpS2(z, a, 'km2'); if (s) { out[a] = s; } });
      return Promise.resolve({ s: out, u: 'km²', dec: 0, x: function (a, i) { return xRef(dataGrid(a, i)); }, d: function (a, i) { return dataGrid(a, i); }, min: 20 });
    }
    $('p-buit').hidden = false; $('p-buit-t').textContent = F('Carregant {0} temporades MODIS…', D.resum.temporades.length);
    return Promise.all(D.resum.temporades.map(function (a) { return clima(a).catch(function () { return null; }); })).then(function (ts) {
      var out = {}, ini = {};
      ts.forEach(function (t) { if (!t) { return; } var mz = perZona(t.modis && t.modis.zones, z); if (mz && mz.total) { out[t.temporada] = mz.total; ini[t.temporada] = t.inici; } });
      return { s: out, u: '%', dec: 1, x: function (a, i) { return xRef(sumaDies(ini[a], i)); }, d: function (a, i) { return sumaDies(ini[a], i); }, min: 20 };
    });
  }
  function pintaSemblants() {
    if (!aPunt) { return; }
    var tornP = ++torn.p;
    var z = zones[E.pz], c = colors();
    $('p-font').value = E.pf; $('p-zona').value = E.pz; espera('p', true); exportP = null;
    seriesSemblants(z).then(function (R) {
      if (tornP !== torn.p) { return; }
      espera('p', false);
      var uD = R.u === '%' ? F('punts') : R.u;   // la diferència entre dos % són punts
      var anys = Object.keys(R.s).map(Number).sort();
      var buida = function (txt) {
        $('p-buit').hidden = false; $('p-buit-t').textContent = txt;
        if (window.graficProper) { graficProper.cancela($('g-lab-p')); } if (grafics['g-lab-p']) { grafics['g-lab-p'].destroy(); delete grafics['g-lab-p']; }
        $('p-llista').innerHTML = ''; $('p-veredicte').textContent = ''; $('p-nota').textContent = ''; exportP = null;
      };
      if (!anys.length) { buida(NO_CARREGA); return; }
      $('p-temp').innerHTML = anys.slice().reverse().map(function (a) { return '<option value="' + a + '">' + nomTemp(a) + '</option>'; }).join('');
      if (E.pa == null || anys.indexOf(E.pa) < 0) { E.pa = anys[anys.length - 1]; }
      $('p-temp').value = E.pa; desaAdreca();
      var T = R.s[E.pa], L = -1; for (var i = T.length - 1; i >= 0; i--) { if (T[i] != null) { L = i; break; } }
      var nT = 0; for (i = 0; i <= L; i++) { if (T[i] != null) { nT++; } }
      if (nT < R.min) {
        buida('Aquesta temporada encara té massa pocs dies amb dades per comparar-la.'); return;
      }
      var rank = anys.filter(function (a) { return a !== E.pa; }).map(function (a) {
        var s = R.s[a], suma = 0, n = 0;
        for (var k = 0; k <= L; k++) { if (T[k] != null && s[k] != null) { suma += Math.abs(T[k] - s[k]); n++; } }
        return n >= 0.8 * nT ? { a: a, d: suma / n } : null;
      }).filter(Boolean).sort(function (p, q) { return p.d - q.d; });
      var fora = anys.filter(function (a) { return a !== E.pa && !rank.some(function (r) { return r.a === a; }); });
      $('p-buit').hidden = true;
      var pal = c.pal;
      var serieDs = function (a) { return ambForats(R.s[a].map(function (y, k) { return y == null ? null : { x: R.x(a, k), y: y, d: R.d(a, k) }; }).filter(Boolean)); };
      var ds = [{ label: nomTemp(E.pa), data: serieDs(E.pa), borderColor: pal[0], backgroundColor: pal[0], borderWidth: 3, order: 0, spanGaps: true, segment: { borderDash: FORAT }, }];
      rank.slice(0, 3).forEach(function (r, k) { ds.push({ label: F('{0} (diferència {1})', nomTemp(r.a), num(r.d, R.dec) + ' ' + uD), data: serieDs(r.a), borderColor: pal[k + 1], backgroundColor: pal[k + 1], borderWidth: 1.6, order: 1, spanGaps: true, segment: { borderDash: FORAT }, }); });
      var o = opcionsBase(), fiX = R.x(E.pa, L);
      o.scales.x = eixCalendari(new Date(2003, E.pf === 's2' ? 10 : 9, 1).getTime(), new Date(2004, E.pf === 's2' ? 5 : 6, E.pf === 's2' ? 1 : 31).getTime());
      o.scales.y = eixY(R.u, false, c); o.scales.y.min = 0;
      o.plugins.liniaVertical = { x: fiX, text: F('fins al {0}', mesDia(fiX)) };
      o.plugins.tooltip = { callbacks: { title: function (it) { var r = it.length && it[0].raw; return r && r.d ? dataLlarga(r.d) : ''; },
        label: function (it) { return it.dataset.label.split(' (')[0] + ': ' + num(it.parsed.y, R.dec) + ' ' + R.u; } } };
      dibuixa('g-lab-p', { type: 'line', data: { datasets: ds }, options: o, plugins: [liniaVertical] });
      var dataFi = R.d(E.pa, L);
      var bS = function (a) { return '<b>' + nomTemp(a) + '</b>'; };
      var vT = T.slice(0, L + 1).filter(function (y) { return y != null; }), mT = vT.reduce(function (p, q) { return p + q; }, 0) / vT.length;
      // Si la més propera ja se'n separa més de la meitat del valor mitjà, no es pot dir que s'hi assembli
      var prop = function (r) { return r && !(mT > 0 && r.d > 0.5 * mT); }, lluny = rank.length && !prop(rank[0]);
      $('p-veredicte').innerHTML = lluny ? '<span>' + F('Fins al {0}, cap temporada no s\'assembla gaire a la {1}. La més propera és la {2}', esc(dataLlarga(dataFi)), bS(E.pa), bS(rank[0].a)) + '.</span>' : rank.length ? '<span>' + F('Fins al {0}, la temporada {1} s\'assembla més a {2}', esc(dataLlarga(dataFi)), bS(E.pa), bS(rank[0].a)) +
        (prop(rank[1]) ? F(', després a {0}', nomTemp(rank[1].a)) + (prop(rank[2]) ? F(' i {0}', nomTemp(rank[2].a)) : '') : '') + '.</span>' : '<span>' + F('No hi ha cap altra temporada amb prou dies per comparar.') + '</span>';
      if (rank.length && mT > 0) { $('p-veredicte').innerHTML += ' <span class="lab-mida">' + (!fora.length ? '' : (rank.length === 1 ? F('Només s\'ha pogut comparar una de les altres {0} temporades: la resta no té prou dies amb dades.', anys.length - 1) : F('Només s\'han pogut comparar {0} de les altres {1} temporades: la resta no té prou dies amb dades.', rank.length, anys.length - 1)) + ' ') + F('La diferència mitjana amb {0} és de {1}, un {2}\u00a0% del valor mitjà de {3} en aquests dies.', nomTemp(rank[0].a), num(rank[0].d, R.dec) + ' ' + uD, num(100 * rank[0].d / mT), nomTemp(E.pa)) + '</span>'; }
      var mx = rank.length ? rank[rank.length - 1].d : 1;
      $('p-llista').innerHTML = rank.map(function (r, k) {
        return '<li><span class="pos">' + (k + 1) + '</span><span class="nom-t">' + nomTemp(r.a) + '</span><span class="barra-r"><i style="width:' + Math.max(2, 100 * r.d / mx).toFixed(1) + '%"></i></span><span class="val">' + num(r.d, R.dec) + ' ' + uD + '</span></li>';
      }).join('');
      $('p-nota').innerHTML = frases([F(E.pf === 's2' ? 'Diferència mitjana entre les corbes de l\'1 de novembre al {0}: com més petita, més semblants. La barra més curta és la temporada més semblant. És una comparació, no una previsió.' : 'Diferència mitjana entre les corbes de l\'1 d\'octubre al {0}: com més petita, més semblants. La barra més curta és la temporada més semblant. És una comparació, no una previsió.', mesDia(fiX)),
        F(E.pf === 'modis' ? 'MODIS és context climàtic (des del 2000, menys detall); la xifra de referència del web és la de Sentinel-2.' : 'Sentinel-2 interpolat dia a dia, com a la portada.'),
        fora.length ? F('Sense prou dies amb dades per comparar-les: {0}.', fora.map(nomTemp).join(', ')) : '', ds.some(function (d) { return teForats(d.data); }) ? F('Línia de punts: més de 15 dies sense cap valor fiable.') : '']);
      exportP = exporta({ titol: F('Temporades semblants a {0} · {1}', nomTemp(E.pa), nomZ(z)), canvas: $('g-lab-p'), fonts: CREDIT[E.pf],
        cap: ['temporada', 'diferencia_mitjana (' + uD + ')', 'dies_comparats_fins'], files: rank.map(function (r) { return [nomTemp(r.a), Math.round(r.d * 10) / 10, dataFi]; }) });
    });
  }

  // ================= MODE 4: gruix per cota (estacions XEMA en directe + Sentinel-2 + estimació BETA)
  var SOCRATA = 'https://analisi.transparenciacatalunya.cat/resource/', V_GRUIX = '38', FINESTRA = [9, 12];   // finestra UTC de la validació
  var exportG = null, estXema = null;
  var FRANGES_G = [[2500, 9000], [2000, 2500], [1500, 2000], [1000, 1500]];
  var FR200 = [1000, 1200, 1400, 1600, 1800, 2000, 2200, 2400, 2600, 2800, 3000];
  function franges200(d, z) {
    var p = D.perfils && D.perfils.dies[d], q = p && perZona(p, z), e = D.est && D.est.data === d && D.est.zones[z];
    if (!q && e && e.perfil && e.perfil.total) { q = [e.perfil.total]; }   // la imatge de l'est encara no és a perfils.json
    return FR200.map(function (a, j) { if (!q) { return null; } var v = [q[0][2 * j], q[0][2 * j + 1]].filter(function (x) { return x != null; }); return v.length ? v.reduce(function (s_, x) { return s_ + x; }, 0) / v.length : null; });
  }
  function barresH(id, etiq, sèries, u, max) {
    var c = colors(), mx = max || Math.max.apply(null, [5].concat(sèries.map(function (s_) { return Math.max.apply(null, s_.dades.filter(function (v) { return v != null; }).concat([0])); })));
    var pl = { id: 'valorsH', afterDatasetsDraw: function (ch) {
      var cx = ch.ctx; cx.save(); cx.font = '600 12px system-ui, sans-serif'; cx.fillStyle = c.text; cx.textBaseline = 'middle';
      ch.data.datasets.forEach(function (x, i) { ch.getDatasetMeta(i).data.forEach(function (el, j) { var v = x.data[j]; cx.fillText(v == null ? '–' : num(v) + u, (v == null ? ch.scales.x.left : el.x) + 5, el.y); }); });
      cx.restore();
    } };
    return dibuixa(id, { type: 'bar', data: { labels: etiq, datasets: sèries.map(function (s_, k) { return { label: s_.nom, data: s_.dades, backgroundColor: k ? s_.col + '88' : s_.col, borderColor: s_.col, borderWidth: k ? 1.5 : 0, borderRadius: 3, barPercentage: sèries.length > 1 ? 0.9 : 0.7, categoryPercentage: 0.85 }; }) }, plugins: [pl],
      options: { indexAxis: 'y', locale: 'ca-ES', responsive: true, maintainAspectRatio: false, animation: { duration: 300 },
        plugins: { legend: { display: sèries.length > 1, position: 'bottom', labels: { color: c.text, boxWidth: 14 } }, tooltip: { callbacks: { label: function (it) { return it.dataset.label + ': ' + (it.raw == null ? '–' : num(it.raw) + u); } } } },
        scales: { x: { min: 0, max: max ? max * 1.18 : Math.ceil(mx * 1.35 / (mx > 20 ? 10 : 5)) * (mx > 20 ? 10 : 5), ticks: { color: c.suau, stepSize: max ? 50 : (mx > 20 ? 10 : 5), maxRotation: 0, callback: function (v) { return max && v > max ? '' : v; } }, title: { display: true, text: u.trim(), color: c.suau }, grid: { color: c.reixa } },
          y: { ticks: { color: c.text, autoSkip: false, font: { size: 11 } }, grid: { display: false } } } } });
  }
  function nomFranja(fr) { return fr[1] > 5000 ? F('Més de {0}\u00a0m', num(fr[0])) : num(fr[0]) + '–' + num(fr[1]) + '\u00a0m'; }
  function socrata(taula, q) { return window.insisteix(SOCRATA + taula + '.json?' + Object.keys(q).map(function (k) { return k + '=' + encodeURIComponent(q[k]); }).join('&')); }   // consulta curta: es torna a demanar si no contesta (comu.js)
  // Només el Pirineu i el Prepirineu: el mateix límit que xema-mapa.js (LAT_MIN), sense el Montseny ni els Ports
  var LAT_MIN = 42.0;
  function estacionsXema() {
    if (!estXema) {
      estXema = socrata('yqwd-vj5e', { $limit: 1000 }).then(function (es) {
        var o = {}; es.forEach(function (e) { o[e.codi_estacio] = { codi: e.codi_estacio, nom: String(e.nom_estacio).replace(/\s*\([\d.]+ m\)/g, ''), alt: window.altXema(e.altitud), lat: Number(e.latitud) }; }); return o;
      });
      estXema.catch(function () { estXema = null; });
    }
    return estXema;
  }
  // Gruix de cada estació un dia: mitjana de les lectures de 09:00 a 12:59 UTC, després del filtre de lectures errònies
  function gruixDia(d) {
    var cx = carrega.cauXema = carrega.cauXema || {};
    if (cx[d]) { return cx[d]; }
    cx[d] = Promise.all([estacionsXema(),
      socrata('nzvn-apee', { $select: 'codi_estacio, valor_lectura, data_lectura, codi_estat', $where: "codi_variable='" + V_GRUIX + "' AND data_lectura >= '" + d + "T06:00:00' AND data_lectura < '" + d + "T16:00:00'", $order: 'data_lectura', $limit: 20000 })
    ]).then(function (r) {
      var es = r[0], series = {};
      r[1].forEach(function (l) { (series[l.codi_estacio] = series[l.codi_estacio] || []).push({ x: new Date(l.data_lectura.replace(/\.\d+$/, '') + 'Z').getTime(), y: window.gruixCm(l.valor_lectura, l.data_lectura), v: l.codi_estat === 'V' }); });
      return Object.keys(series).map(function (c) {
        var s = window.netejaGruix ? window.netejaGruix(series[c]) : series[c];
        var v = s.filter(function (p) { var h = new Date(p.x).getUTCHours(); return h >= FINESTRA[0] && h <= FINESTRA[1]; }).map(function (p) { return p.y; });
        var e = es[c]; if (!v.length || !e || !isFinite(e.alt)) { return null; }
        return { codi: c, nom: e.nom, alt: e.alt, cm: v.reduce(function (a, b) { return a + b; }, 0) / v.length };
      }).filter(function (e) { return e && e.alt >= 1000 && es[e.codi].lat >= LAT_MIN; }).sort(function (a, b) { return b.alt - a.alt; });
    });
    cx[d].catch(function () { delete cx[d]; });   // si falla, es torna a demanar el pròxim cop
    return cx[d];
  }
  function carregaPerfils() {
    return D.perfils ? Promise.resolve() : dadesNeu.perfils().then(function (p) {
      Object.keys(p.dies).forEach(function (d) { var n = {}; Object.keys(p.dies[d]).forEach(function (k) { n[netejaNom(k)] = p.dies[d][k]; }); p.dies[d] = n; });
      D.perfils = p;
    });
  }
  function perfilS2(d, z) {
    var p = D.perfils && D.perfils.dies[d], q = p && perZona(p, z);
    if (!q) { return []; }
    return q[0].map(function (v, i) { return v == null ? null : { x: v, y: 1000 + 100 * i + 50 }; }).filter(Boolean);
  }
  // Setmana del producte S2 + XEMA més propera (com a molt 3 dies)
  function estimacio(d) {
    var a = tempDe(d);
    return (D.alta && D.alta.temporades[String(a)] ? carrega('dades/swe_alta/temporada_' + a + '.json') : Promise.resolve(null)).then(function (t) {
      if (!t) { return null; }
      var best = null, dist = 7;   // producte setmanal: la setmana més propera (com a molt 6 dies)
      Object.keys(t.dies).forEach(function (k) { var x = Math.abs((parseData(k) - parseData(d)) / DIA); if (x < dist && t.dies[k].franges) { dist = x; best = k; } });
      if (!best) { return null; }
      var f = t.dies[best].franges;
      return { data: best, punts: Object.keys(f).map(Number).sort(function (p, q) { return p - q; }).filter(function (k) { return f[k].gruix_cm != null && f[k].neu_km2 > 0; })
        .map(function (k) { return { x: f[k].gruix_cm, y: k + 100 }; }) };
    }).catch(function () { return null; });
  }
  ['g-dia', 'g-dia2', 'g-zona'].forEach(function (id) {
    // Si la pestanya encara no té les dades (es carreguen en obrir-la), no es toca res: abans saltava un error
    $(id).addEventListener('change', function () {
      if (!$('g-dia').value) { return; }
      E.gz = Number($('g-zona').value); E.gd = $('g-dia').value; E.gd2 = $('g-dia2').value || null; pintaGruix();
    });
  });
  // Els dies amb perfil d'una zona, el més nou primer: els de tota l'àrea i, a les zones de l'est, el de la seva imatge (D.est)
  function diesGruix(k) {
    var dies = Object.keys((D.perfils || { dies: {} }).dies).sort().reverse(), z = zones[k || 0];   // sense el fitxer dels perfils, les estacions es veuen igual
    if (D.est && (D.est.zones[z] || {}).perfil && dies.indexOf(D.est.data) < 0) { dies = dies.concat(D.est.data).sort().reverse(); }
    return dies;
  }
  // Les estacions mesuren cada dia. L'últim dia amb la finestra de 09:00 a 12:59 UTC sencera: les lectures arriben fins a 50 minuts
  // tard, i el d'avui compta a partir de les 14 UTC
  function ultimDiaXema() { var h = new Date(), d = h.toISOString().slice(0, 10); return h.getUTCHours() >= 14 ? d : sumaDies(d, -1); }
  function diaBo(d) { return !!d && d >= '2009-01-01' && d <= ultimDiaXema() && iso(parseData(d)) === d; }
  // La imatge de Sentinel-2 que acompanya un dia: la més propera, a 15 dies o menys. Després de l'última, l'última (amb la seva data)
  function imatgeDe(d, k) {
    var dies = diesGruix(k), bo = null, dist = Infinity;
    dies.forEach(function (x) { var n = Math.abs(parseData(x) - parseData(d)) / DIA; if (n < dist) { dist = n; bo = x; } });
    return dist <= MAX_FORAT + 0.1 || d > dies[0] ? bo : null;
  }
  function pintaGruix() {
    var tornG = ++torn.g;
    var ult = ultimDiaXema(), rec = [0, 1, 2, 3, 4, 5, 6].map(function (n) { return sumaDies(ult, -n); }), imatges = diesGruix(E.gz).filter(function (d) { return d < rec[6]; });
    if (!diaBo(E.gd)) { E.gd = ult; }
    if (!diaBo(E.gd2) || E.gd2 === E.gd) { E.gd2 = null; }   // el mateix dia dues vegades no compara res
    var anys = [1, 2, 3, 4, 5].map(function (n) { return (Number(E.gd.slice(0, 4)) - n) + (E.gd.slice(4) === '-02-29' ? '-02-28' : E.gd.slice(4)); });
    var op = function (d) { return '<option value="' + d + '">' + dataLlarga(d) + '</option>'; };
    var grup = function (nom, l) { return l.length ? '<optgroup label="' + esc(nom) + '">' + l.map(op).join('') + '</optgroup>' : ''; };
    // Cada dia surt un sol cop; el d'un enllaç que ja no és a cap grup, a dalt de tot
    var menu = function (triat, grups) {
      var vist = {}, h = grups.map(function (g) { return grup(g[0], g[1].filter(function (d) { var nou = !vist[d]; vist[d] = 1; return nou; })); }).join('');
      return (triat && !vist[triat] ? op(triat) : '') + h;
    };
    var gRec = [F('Últims dies'), rec], gIm = [F('Dies amb imatge de Sentinel-2'), imatges];
    $('g-dia').innerHTML = menu(E.gd, [gRec, gIm]);
    $('g-dia2').innerHTML = '<option value="">' + esc(F('cap altre dia')) + '</option>' + menu(E.gd2, [[F('El mateix dia d\'altres anys'), anys], gRec, gIm]);
    $('g-dia').value = E.gd; $('g-dia2').value = E.gd2 || ''; $('g-zona').value = E.gz || 0;
    desaAdreca(); espera('g', true); exportG = null;
    var estret = window.innerWidth < 600, z = zones[E.gz || 0], c = colors(), dd = [E.gd].concat(E.gd2 ? [E.gd2] : []);
    $('g-buit').hidden = false; $('g-buit-t').textContent = F('Consultant les estacions de la XEMA…');
    Promise.all(dd.map(function (d) { return Promise.all([gruixDia(d).catch(function () { return null; }), estimacio(d)]); })).then(function (r) {
      if (tornG !== torn.g) { return; }
      espera('g', false);
      var files = {}, nota = [], cols = [c.pal[0], c.pal[1]], s2s = [], estims = [], ims = [];
      dd.forEach(function (d, k) {
        var est = r[k][0], nomD = dataLlarga(d), im = imatgeDe(d, E.gz);
        ims.push(im); s2s.push(im ? franges200(im, z) : FR200.map(function () { return null; })); estims.push(r[k][1]);
        if (est === null) { nota.push(F('No s\'han pogut consultar les estacions de la XEMA per al {0}.', nomD)); }
        else if (!est.length) { nota.push(F('La XEMA no té lectures del {0} entre les 09:00 i les 12:59 UTC.', nomD)); }
        else { est.forEach(function (e) { files[e.codi] = files[e.codi] || { nom: e.nom, alt: e.alt }; files[e.codi]['d' + k] = e.cm; }); }
      });
      // Dos dies: només les estacions amb dades tots dos dies. Si no, una estació de més o de menys ja canvia la mitjana
      var vistes = dd.map(function (d, k) { return r[k][0] || []; });
      if (dd.length > 1 && vistes[0].length && vistes[1].length) {
        var totes = Object.keys(files), comunes = totes.filter(function (q) { return files[q].d0 != null && files[q].d1 != null; });
        vistes = vistes.map(function (v) { return v.filter(function (e) { return comunes.indexOf(e.codi) >= 0; }); });
        if (!comunes.length) { nota.push(F('Cap estació no té dades tots dos dies: no es poden comparar.')); }
        else if (comunes.length < totes.length) { nota.push(F('Per comparar els dos dies només hi compten les {0} estacions que tenen dades tots dos.', comunes.length)); }
      }
      var hiHa = vistes.some(function (v) { return v.length; });
      $('g-buit').hidden = hiHa; if (!hiHa) { $('g-buit-t').textContent = nota[0]; }
      var ll = Object.keys(files).map(function (k) { return files[k]; }).sort(function (a, b) { return b.alt - a.alt; });
      // detall 1: una barra per estació, ordenades per altitud
      $('g-lab-e').parentNode.parentNode.hidden = !ll.length;
      if (ll.length) { $('g-lab-e').parentNode.style.setProperty('height', Math.max(220, ll.length * (dd.length > 1 ? 34 : 24) + 70) + 'px', 'important');
      barresH('g-lab-e', ll.map(function (f) { var n = f.nom.replace(/ - .*$/, ''); return (estret && n.length > 14 ? n.slice(0, 13) + '…' : n) + ' · ' + num(f.alt) + '\u00a0m'; }),
        dd.map(function (d, k) { return { nom: dataLlarga(d), col: cols[k], dades: ll.map(function (f) { return f['d' + k] == null ? null : Math.round(f['d' + k]); }) }; }), ' cm', null); }
      // detall 2: % nevat Sentinel-2 per franges de 200 m
      var etS = FR200.slice().reverse().map(function (a) { return num(a) + '–' + num(a + 200) + '\u00a0m'; });
      var hiHaIm = ims.filter(Boolean);
      $('g-imatge').textContent = !hiHaIm.length && !D.perfils ? NO_CARREGA : !hiHaIm.length ? F('Cap imatge clara a menys de 15 dies.') : hiHaIm.length > 1 && ims[0] !== ims[1] ? F('Imatges del {0} i del {1}', dataLlarga(ims[0]), dataLlarga(ims[1])) : F('Imatge del {0}', dataLlarga(hiHaIm[0]));
      barresH('g-lab-n', etS, dd.map(function (d, k) { return { nom: ims[k] ? dataLlarga(ims[k]) : dataLlarga(d) + ' · –', col: cols[k], dades: s2s[k].slice().reverse().map(function (v) { return v == null ? null : Math.round(v); }) }; }), ' %', 100);
      // vista principal: gruix mesurat per franges de 500 m (mitjana de les estacions de cada franja)
      var mitjanes = dd.map(function (d, k) {
        var est = vistes[k];
        return FRANGES_G.map(function (fr) {
          var v = est.filter(function (e) { return e.alt >= fr[0] && e.alt < fr[1]; });
          return v.length ? { cm: v.reduce(function (s_, e) { return s_ + e.cm; }, 0) / v.length, n: v.length, min: Math.min.apply(null, v.map(function (e) { return e.cm; })), max: Math.max.apply(null, v.map(function (e) { return e.cm; })), noms: v.map(function (e) { return e.nom; }) } : null;
        });
      });
      var etiq = FRANGES_G.map(nomFranja);
      var dsb = dd.map(function (d, k) {
        return { label: window.innerWidth < 360 ? dataLlarga(d) : F('Mitjana de les estacions XEMA · {0}', dataLlarga(d)), sense: r[k][0] === null ? '–' : F('sense estacions'), data: mitjanes[k].map(function (m) { return m ? Math.round(m.cm) : null; }), info: mitjanes[k],
          backgroundColor: k ? cols[1] + '88' : cols[0], borderColor: cols[k], borderWidth: k ? 1.5 : 0, borderRadius: 4, barPercentage: dd.length > 1 ? 0.9 : 0.6, categoryPercentage: 0.8 };
      });
      var maxB = Math.max.apply(null, [5].concat(dsb.map(function (x) { return Math.max.apply(null, x.data.filter(function (v) { return v != null; }).concat([0])); })));
      var etiquetes = { id: 'etiquetesB', afterDatasetsDraw: function (ch) {
        var cx = ch.ctx; cx.save(); cx.font = '600 13px system-ui, sans-serif'; cx.fillStyle = c.text; cx.textBaseline = 'middle';
        ch.data.datasets.forEach(function (x, i) {
          ch.getDatasetMeta(i).data.forEach(function (el, j) {
            var m = x.info[j]; var t = m ? num(Math.round(m.cm)) + '\u00a0cm' : x.sense;
            if (m && !estret) { t += ' · ' + F(m.n === 1 ? '{0} estació' : '{0} estacions', m.n); }
            cx.fillText(t, (m ? el.x : ch.scales.x.left) + 6, el.y);
          });
        }); cx.restore();
      } };
      dibuixa('g-lab-b', { type: 'bar', data: { labels: etiq, datasets: dsb }, plugins: [etiquetes], options: {
        indexAxis: 'y', locale: 'ca-ES', responsive: true, maintainAspectRatio: false, animation: { duration: 300 },
        layout: { padding: { right: 8 } },
        plugins: { legend: { display: dd.length > 1, position: 'bottom', labels: { color: c.text, boxWidth: 14 } },
          tooltip: { callbacks: { label: function (it) { var m = it.dataset.info[it.dataIndex]; return m ? F('{0}\u00a0cm de mitjana (de {1} a {2}\u00a0cm): {3}', num(m.cm), num(m.min), num(m.max), m.noms.join(', ')) : it.dataset.sense; } } } },
        scales: { x: { min: 0, max: Math.ceil(maxB * (estret ? 1.45 : 1.6) / 5) * 5, title: { display: true, text: F('Gruix de neu (cm)'), color: c.suau }, ticks: { color: c.suau }, grid: { color: c.reixa } },
          y: { ticks: { color: c.text, font: { weight: '600' } }, grid: { display: false } } } } });
      var e0 = vistes[0], alts = e0.filter(function (e) { return e.alt >= 2000; });
      if (e0.length) {
        var fr = [];
        if (alts.length) { var mA = alts.reduce(function (s_, e) { return s_ + e.cm; }, 0) / alts.length;
          fr.push(F('{0}: per sobre de 2.000\u00a0m, les estacions marquen uns {1}\u00a0cm de mitjana (de {2} a {3}\u00a0cm segons l\'estació).', dataLlarga(E.gd), num(Math.round(mA)), num(Math.min.apply(null, alts.map(function (e) { return e.cm; }))), num(Math.max.apply(null, alts.map(function (e) { return e.cm; }))))); }
        else { fr.push(F('{0}: cap estació de més de 2.000\u00a0m amb dades.', dataLlarga(E.gd))); }
        if (E.gd2 && vistes[1].length) {
          var a2 = vistes[1].filter(function (e) { return e.alt >= 2000; });
          if (a2.length && alts.length) { var m2 = a2.reduce(function (s_, e) { return s_ + e.cm; }, 0) / a2.length, dif = Math.round(mA - m2);
            fr.push(F(dif > 0 ? 'Són {0}\u00a0cm més que el {1}.' : dif < 0 ? 'Són {0}\u00a0cm menys que el {1}.' : 'Igual que el {1}.', num(Math.abs(dif)), dataLlarga(E.gd2))); }
        }
        $('g-veredicte').innerHTML = frases(fr);
      } else { $('g-veredicte').innerHTML = ''; }
      if (!hiHa) { nota.shift(); }   // ja és escrit damunt del gràfic
      nota.push(F('Les estacions mesuren un sol punt: el vent pot escombrar o acumular la neu. Dades de la XEMA (Meteocat), consultades en directe.'));
      $('g-nota').innerHTML = frases(nota);
      var a0 = estims[0], fb = '';
      if (a0 && a0.punts.length) {
        var gA = function (y) { var p = a0.punts.filter(function (q) { return y >= q.y - 100 && y < q.y + 100; })[0]; return p ? num(Math.round(p.x)) : null; };
        var g15 = gA(1500), g20 = gA(2000), g23 = gA(2300);
        if (g20 != null && g23 != null) { fb = F('Gruix estimat per a tota l\'àrea, setmana del {0}: uns {1}\u00a0cm a 1.500\u00a0m, {2}\u00a0cm a 2.000\u00a0m i {3}\u00a0cm per sobre de 2.200\u00a0m.', dataLlarga(a0.data), g15 == null ? '0' : g15, g20, g23); }
      }
      $('g-nota2').innerHTML = fb ? '<span>' + esc(fb) + '</span> ' + BETA + ' ' + frases([F('El gruix estimat parteix de les estacions de més de 2.100\u00a0m i és orientatiu.')]) : '';
      if (!ll.length) { return; }
      exportG = exporta({ titol: F('Gruix de neu per cota · {0}', dd.map(dataLlarga).join(' vs. ')), canvas: $('g-lab-b'), fonts: 'xema s2',
        cap: ['estacio', 'altitud_m'].concat(dd.map(function (d) { return 'gruix_cm_' + d; })), files: ll.map(function (f) { return [f.nom, f.alt, f.d0 == null ? '' : Math.round(f.d0)].concat(E.gd2 ? [f.d1 == null ? '' : Math.round(f.d1)] : []); }) });
    });
  }

  // ================= MODE 5: dos llocs de costat. Dues zones (xifres de l'última imatge Sentinel-2, temporada i % nevat per altitud)
  // o dos cims o estacions d'esquí (gruix estimat, canvi, cota i evolució). Una zona i un cim no es barregen: no tenen les mateixes xifres
  var exportZ = null, L = null;   // L: dades/gruix/llocs.json
  ['z-a', 'z-b'].forEach(function (id) {
    $(id).addEventListener('change', function () {
      var v = this.value, prim = id === 'z-a', altre = $(prim ? 'z-b' : 'z-a').value;
      if (/^\d+$/.test(v)) {
        E.la = E.lb = null; v = Number(v);
        if (/^\d+$/.test(altre)) { altre = Number(altre); if (altre === v) { altre = prim ? E.za : E.zb; } } else { altre = v === 1 ? 5 : 1; }   // si es tria la mateixa zona, s'intercanvien
        E.za = prim ? v : altre; E.zb = prim ? altre : v;
      } else {
        if (altre === v) { altre = prim ? E.la : E.lb; } else if (/^\d+$/.test(altre)) { altre = parella(v); }
        E.la = prim ? v : altre; E.lb = prim ? altre : v;
      }
      pintaZones();
    });
  });
  function parella(id) { return id === 'pica-estats' ? 'puigmal' : 'pica-estats'; }
  // Les opcions dels cims i les estacions arriben amb el primer cop que s'obre aquest mode
  function carregaLlocs() {
    return carrega('dades/gruix/llocs.json').then(function (d) {
      if (L) { return; }
      L = d;
      var grup = function (tipus, nom) {
        return '<optgroup label="' + nom + '">' + Object.keys(L.llocs).filter(function (i) { return L.llocs[i].tipus === tipus; }).sort(function (a, b) { return L.llocs[a].nom.localeCompare(L.llocs[b].nom, 'ca'); })
          .map(function (i) { return '<option value="' + i + '" translate="no">' + esc(L.llocs[i].nom) + '</option>'; }).join('') + '</optgroup>';
      };
      ['z-a', 'z-b'].forEach(function (id) { $(id).insertAdjacentHTML('beforeend', grup('cim', F('Cims')) + grup('estacio', F('Estacions d\'esquí'))); });
    });
  }
  var gruixCodi = null;
  function carregaGruix() {   // les versions, les mateixes que a index.html (prova_gruix.js)
    if (!gruixCodi) {
      gruixCodi = ['xema-mapa.js?v=39', 'gruix.js?v=42'].reduce(function (p, src) {
        return p.then(function () { return new Promise(function (ok, ko) { var sc = document.createElement('script'); sc.src = src; sc.onload = ok; sc.onerror = ko; document.head.appendChild(sc); }); });
      }, Promise.resolve());
      gruixCodi.catch(function () { gruixCodi = null; });
    }
    return gruixCodi;
  }
  function signe(v) { return (v > 0 ? '+' : v < 0 ? '−' : '') + num(Math.abs(v)); }
  function gruixTxt(g) { return g < 5 ? F('quasi gens') : '≈\u00a0' + num(Math.round(g / 5) * 5) + '\u00a0cm'; }
  function pintaLlocs() {
    var tornZ = ++torn.z, c = colors(), buit = $('z-buit'), buitT = $('z-buit-t');
    if (!L.llocs[E.la]) { E.la = 'pica-estats'; }
    if (!L.llocs[E.lb] || E.lb === E.la) { E.lb = parella(E.la); }
    $('z-a').value = E.la; $('z-b').value = E.lb;
    desaAdreca();
    exportZ = null;
    var ids = [E.la, E.lb], ll = ids.map(function (id, i) {
      var o = L.llocs[id], z = netejaNom(o.zona), dU = ultimDe(z), q = dU.zones[z];
      return { id: id, o: o, nom: o.nom, z: z, q: q, d: dU.data, col: c.pal[i], cota: cotaS2(q, 't') };
    });
    function fitxa(x, i, r) {
      var g = r && r.grups[0], canvi = function (k) {
        var v = r && r.canvi && r.canvi[k];
        return !v ? '–' : v.v ? '≈\u00a0' + signe(v.v) + '\u00a0cm' : F('sense canvi clar');
      }, mes = r && r.canvi && r.canvi.mes;
      var files = [[F('Marge en un punt'), g ? F('de {0} a {1}\u00a0cm', num(g.p10), num(g.p90)) : '–'], [F('Canvi en 24\u00a0h'), canvi('dia')], [F('Canvi en 7 dies'), canvi('set')],
        [F('Cota de neu a la zona · {0}', mesDia(x.d)), x.cota != null ? cotaTxt(x.cota) : senseCota(x.q || {})]];
      if (mes && mes.set != null) { files.push([F('Mesurat a {0}, en 7 dies', mes.nom), (mes.set ? signe(mes.set) : '0') + '\u00a0cm']); }
      return '<div class="lab-zona" style="--zc:' + x.col + '"><div class="lab-zona-cap"><span class="lab-zona-lletra">' + (i ? 'B' : 'A') + '</span><b translate="no">' + esc(x.nom) + '</b></div>' +
        '<div class="lab-zona-gran' + (g && g.g < 5 ? ' lab-zona-text' : '') + '">' + (g ? esc(gruixTxt(g.g)) : '–') + '</div><div class="lab-zona-sub">' +
        esc(x.o.tipus === 'cim' ? F('de gruix estimat ara, 500\u00a0m al voltant del cim ({0}\u00a0m)', num(x.o.alt)) : F('de gruix estimat ara a la part alta de les pistes (uns {0}\u00a0m)', num(Math.round(x.o.alt / 50) * 50))) + '</div>' +
        '<dl>' + files.map(function (f) { return '<div><dt>' + esc(f[0]) + '</dt><dd>' + esc(f[1]) + '</dd></div>'; }).join('') + '</dl></div>';
    }
    $('z-fitxes').innerHTML = ll.map(function (x, i) { return fitxa(x, i, null); }).join('');
    $('z-veredicte').innerHTML = '';
    $('z-tit').textContent = F('El gruix estimat de cada dia');
    $('z-franges-t').textContent = F('La cota de neu a la zona de cada lloc'); $('z-franges-t').hidden = false; $('g-lab-zf').parentNode.hidden = false;
    buit.hidden = false; buitT.textContent = 'Carregant…';
    var ref = xRef(L.temporada + '-11-01'), fi = xRef((L.temporada + 1) + '-06-01');
    function opcions(u, dec) {
      var o = opcionsBase();
      o.scales.x = eixCalendari(ref, fi); o.scales.y = eixY(u, false, c);
      o.plugins.tooltip = { callbacks: {
        title: function (it) { var r = it.length && it[0].raw; return r && r.d ? dataLlarga(r.d) : ''; },
        label: function (it) { return it.dataset.label + ': ' + num(it.parsed.y, dec) + ' ' + u; } } };
      return o;
    }
    // Cota: la de la zona, com a la portada. Si tots dos llocs són a la mateixa zona, una sola línia
    var zz = ll.filter(function (x, i) { return !i || x.z !== ll[0].z; });
    Promise.all(zz.map(function (x) { return dadesCorba({ v: 's2_cota', z: zones.indexOf(x.z), o: 't', e: null, a: tempDe(x.d) }); })).then(function (cs) {
      if (tornZ !== torn.z) { return; }
      $('z-franges-t').hidden = $('g-lab-zf').parentNode.hidden = !cs.some(function (p) { return p.length; });
      dibuixa('g-lab-zf', { type: 'line', data: { datasets: zz.map(function (x, i) { return { label: nomZ(x.z), data: ambForats(cs[i].filter(function (p) { return p.x >= ref; })), borderColor: x.col, backgroundColor: x.col, pointRadius: 3, borderWidth: 2, spanGaps: true, segment: { borderDash: FORAT }, cubicInterpolationMode: 'default', tension: 0 }; }) }, options: opcions('m', 0) });
    });
    carregaGruix().then(function () {
      return Promise.all(ll.map(function (x) { return window.Gruix.llocs(L.data, x.o.lat, x.o.lon, [x.o.p], x.o.alt, L.est).catch(function () { return null; }); }).concat(window.Gruix.evolucio(L, ids).catch(function () { return null; })));
    }).then(function (r) {
      if (tornZ !== torn.z) { return; }
      var ev = r[2], avui = iso(new Date()), files = [];
      $('z-fitxes').innerHTML = ll.map(function (x, i) { return fitxa(x, i, r[i]); }).join('');
      if (r[0] && r[1]) {
        var g = [r[0].grups[0].g, r[1].grups[0].g].map(function (v) { return v < 5 ? 0 : Math.round(v / 5) * 5; }), dif = Math.abs(g[0] - g[1]), err = Math.round(r[0].error);
        $('z-veredicte').innerHTML = frases([!dif ? F('El càlcul dona el mateix gruix a tots dos llocs.')
          : dif < err ? F('{0} surt amb uns {1}\u00a0cm més, però el càlcul falla uns {2}\u00a0cm de mitjana: no es pot dir quin dels dos en té més.', ll[g[0] > g[1] ? 0 : 1].nom, num(dif), num(err))
            : F('{0} surt amb uns {1}\u00a0cm més. Amb una diferència així, el càlcul encerta quin lloc en té més unes 8 de cada 10 vegades.', ll[g[0] > g[1] ? 0 : 1].nom, num(dif))]);
      } else { $('z-veredicte').innerHTML = frases([F('Ara no es pot calcular el gruix: falten lectures de les estacions.')]); }
      if (!ev) { buitT.textContent = 'No hi ha dades per a aquesta combinació.'; return; }
      var ds = ll.map(function (x, i) {
        var pts = deVector(ev.inici, ev.series[i]);
        if (r[i] && !pts.some(function (p) { return p.d === avui; })) { pts.push({ x: xRef(avui), y: r[i].grups[0].g, d: avui }); }
        pts.forEach(function (p) { files.push([x.nom, p.d, Math.round(p.y)]); });
        return { label: x.nom, data: ambTalls(pts), borderColor: x.col, backgroundColor: x.col, borderWidth: 2.2, cubicInterpolationMode: 'default', tension: 0 };
      });
      buit.hidden = true;
      var o = opcions('cm', 0); o.scales.y.min = 0; o.scales.y.suggestedMax = 30;
      dibuixa('g-lab-z', { type: 'line', data: { datasets: ds }, options: o });
      exportZ = exporta({ titol: F('{0} i {1} · gruix de neu estimat · temporada {2}', ll[0].nom, ll[1].nom, nomTemp(L.temporada)), canvas: $('g-lab-z'), fonts: 'xema smn mf s2 icgc',
        cap: ['lloc', 'data', 'gruix_estimat_cm'], files: files });
    }).catch(function () { if (tornZ === torn.z) { buit.hidden = false; buitT.textContent = 'No s\'han pogut carregar les dades. Torna-ho a provar més tard.'; } });
    $('z-nota').innerHTML = frases([F('El gruix és una estimació, no una mesura: el mateix càlcul que el mapa «Gruix de neu» de la portada.'),
      F('El canvi només porta número quan és prou gran per saber si puja o baixa: 5\u00a0cm en 24\u00a0h i 10\u00a0cm en 7 dies.')]) + ' <a href="com-funciona.html#gruix-canvi">' + esc(F('Com es calcula')) + '</a>';
  }
  // % de l'habitual per a l'última data (el mateix càlcul que la portada: km² interpolats vs. mitjana de les altres temporades)
  function pctHabitual(z) {
    // Només si l'últim dia amb valor es pot comparar. Franja «normal» = terç central de les altres temporades (com la portada); si n'hi ha menys de 5, 85–115 %
    var h = neuS2.habitual(diesDe(z), z, tempTxt(actualS2()));
    return h && h.darrer ? { r: h.poca ? null : h.r, terc: h.terc || [85, 115], pos: h.posicio, n: h.vals.length } : null;
  }
  var JUDICIS = { molt_menys: 'molt per sota de l\'habitual', molt_mes: 'molt per sobre de l\'habitual', menys: 'per sota de l\'habitual', mes: 'per sobre de l\'habitual', normal: 'dins del que és habitual' };
  function judici(h) { return !h || h.r == null ? '' : F(JUDICIS[neuS2.judici(h.r, h.terc)]); }
  // Sense «≈»: a tot el web aquest signe vol dir «on comença la neu» (20 %), no la línia del 50 %
  function cotaTxt(c) { return num(window.cota50(c)) + '\u00a0m'; }
  // Sense cota: gairebé sense neu, neu a clapes (ajust bo, però cap altitud no arriba al 50 %) o ajust poc fiable
  function senseCota(q) {
    if (q.pct_nevat != null && q.pct_nevat < MIN_PCT_COTA) { return F('gairebé sense neu'); }
    return q.pct_nevat != null && q.cota == null && q.r2 >= MIN_R2_COTA && !/^</.test(q.cota_text || '') ? F('neu a clapes, sense cota clara') : F('no fiable en aquesta imatge');
  }
  // Cota d'una orientació: si la de la zona és fiable però en aquesta orientació no s'arriba al 50 % nevat, es diu així (no es dona cap xifra)
  function cotaOr(c, cz) { return c != null ? cotaTxt(c) : cz != null ? F('no arriba al 50\u00a0% nevat') : '–'; }
  function pintaZones() {
    if (!L) {   // els llocs, el primer cop. Sense el fitxer, les zones es comparen igual
      if (!E.la) { carregaLlocs().then(function () { if (!E.la) { $('z-a').value = E.za; $('z-b').value = E.zb; } }).catch(function () {}); }
      else { carregaLlocs().then(pintaZones).catch(function () { E.la = E.lb = null; L = null; pintaZones(); }); return; }
    }
    if (E.la) { pintaLlocs(); return; }
    $('z-tit').textContent = F('La temporada a cada zona');
    if (E.za === E.zb) { E.zb = E.za === 1 ? 5 : 1; }
    var tornZ = ++torn.z;
    $('z-a').value = E.za; $('z-b').value = E.zb;
    desaAdreca();
    var c = colors(), estret = window.innerWidth < 600;
    var zz = [E.za, E.zb].map(function (k, i) {
      var z = zones[k], u = ultimDe(z), q = u.zones[z] || null;
      return { z: z, nom: nomZ(z), q: q, d: u.data, col: c.pal[i], hab: pctHabitual(z), cota: cotaS2(q, 't'), cN: cotaS2(q, 'N'), cS: cotaS2(q, 'S') };
    });
    // fitxes
    $('z-fitxes').innerHTML = zz.map(function (x, i) {
      var q = x.q || {}, files = [
        [F('Superfície nevada'), q.neu_est_ha == null ? '–' : kmNeu(q.neu_est_ha / 100) + '\u00a0km²'],
        [F('Posició entre temporades'), x.hab && x.hab.pos ? window.posicioText(x.hab.pos).curt : '–' + (x.hab && x.hab.n < 5 ? ' (' + F('només {0} temporades', x.hab.n) + ')' : '')],
        [F('Respecte a l\'habitual'), x.hab == null || x.hab.r == null ? '–' : (window.pctPetit(x.hab.r, q.neu_est_ha) || num(x.hab.r)) + '\u00a0%' + (x.hab.n < 5 ? ' (' + F('només {0} temporades', x.hab.n) + ')' : '')],
        [F('Cota de neu'), x.cota != null ? cotaTxt(x.cota) : senseCota(q)],
        [F('Cota a les obagues (N)'), cotaOr(x.cN, x.cota)],
        [F('Cota a les solanes (S)'), cotaOr(x.cS, x.cota)]
      ];
      return '<div class="lab-zona" style="--zc:' + x.col + '"><div class="lab-zona-cap"><span class="lab-zona-lletra">' + (i ? 'B' : 'A') + '</span><b>' + esc(x.nom) + '</b></div>' +
        '<div class="lab-zona-gran">' + (q.pct_nevat == null ? '–' : esc(window.pctPetit(q.pct_nevat, q.neu_est_ha, 0.1) || num(q.pct_nevat, 1))) + '<small> %</small></div><div class="lab-zona-sub">' + esc(F('de la zona nevada · {0}', dataLlarga(x.d))) + '</div>' +
        '<dl>' + files.map(function (f) { return '<div><dt>' + esc(f[0]) + '</dt><dd>' + esc(f[1]) + '</dd></div>'; }).join('') + '</dl>' +
        (x.hab != null && x.hab.r != null ? '<div class="lab-zona-hab">' + esc(judici(x.hab)) + '</div>' : '') + '</div>';
    }).join('');
    // veredicte en una frase
    // dU: el dia de les dues xifres. Si una zona té una imatge més nova que l'altra, l'últim dia amb totes dues a la mateixa imatge:
    // de dies diferents no es comparen
    var A = zz[0], B = zz[1], fr = [], dU = A.d < B.d ? A.d : B.d, dN = A.d < B.d ? B.d : A.d;
    var pN = function (q) { return window.pctPetit(q.pct_nevat, q.neu_est_ha, 0.1) || num(q.pct_nevat, 1); };
    if (dN !== dU) {
      var dia = D.serie.dies.filter(function (d) { return d.data === dU; })[0], qA = dia.zones[A.z], qB = dia.zones[B.z];
      var bones = [qA, qB].every(function (q) { return q && q.pct_nevat != null && !(q.pct_sense_dades > 50); });
      fr.push(bones ? F('Són de dies diferents. Amb la mateixa imatge ({0}), {1} tenia un {2}\u00a0% nevat i {3}, un {4}\u00a0%.', dataLlarga(dU), A.nom, pN(qA), B.nom, pN(qB))
        : F('Les dues xifres són de dies diferents: no les comparem.'));
    } else if (A.q && B.q && A.q.pct_nevat != null && B.q.pct_nevat != null) {
      // Amb més de la meitat d'una zona sense veure, la xifra és sobretot estimada: no es comparen (la mateixa regla que la portada)
      var tapades = [A, B].filter(function (x) { return x.q.pct_sense_dades > 50; });
      if (tapades.length) {
        tapades.forEach(function (x) { fr.push(F('{0}: en aquesta imatge no es veia més de la meitat de la zona {1}. Per això no comparem les dues xifres.', dataLlarga(dU), x.nom)); });
      } else {
        fr.push(F('{0}: {1} té un {2}\u00a0% del terreny nevat i {3}, un {4}\u00a0%.', dataLlarga(dU), A.nom, pN(A.q), B.nom, pN(B.q)));
        if (A.hab != null && B.hab != null && A.hab.r != null && B.hab.r != null) {
          var pocs = [A, B].filter(function (x) { return window.pctPetit(x.hab.r, x.q.neu_est_ha); }), altra = pocs[0] === A ? B : A;
          fr.push(pocs.length === 2 ? F('Respecte al que és habitual per aquesta data, cap de les dues no arriba a l\'1\u00a0%.')
            : pocs.length ? F('Respecte al que és habitual per aquesta data, {0} és al {1}\u00a0% i {2} no arriba a l\'1\u00a0%.', altra.nom, num(altra.hab.r), pocs[0].nom)
            : F('Respecte al que és habitual per aquesta data, {0} és al {1}\u00a0% i {2}, al {3}\u00a0%.', A.nom, num(A.hab.r), B.nom, num(B.hab.r)));
        }
      }
    }
    $('z-veredicte').innerHTML = frases(fr);
    // gràfic 1: % nevat de la temporada a cada zona + l'habitual de cada una
    var corbes = zz.map(function (x, i) { return { v: 's2_pct', z: [E.za, E.zb][i], o: 't', e: null, a: tempDe(dU) }; });
    $('z-buit').hidden = false; $('z-buit-t').textContent = 'Carregant…';
    Promise.all(corbes.map(function (cb) { return dadesCorba(cb).catch(function () { return []; }); })).then(function (series) {
      if (tornZ !== torn.z) { return; }
      var ds = [], files = [], min = xRef(tempS2(dU) + '-11-01'), max = xRef((tempS2(dU) + 1) + '-06-01');
      zz.forEach(function (x, i) {
        var pts = series[i];
        pts.forEach(function (p) { min = Math.min(min, p.x); files.push([x.nom, p.d, Math.round(p.y * 10) / 10]); });
        ds.push({ label: x.nom, data: ambForats(pts), borderColor: x.col, backgroundColor: x.col, spanGaps: true, segment: { borderDash: FORAT }, pointRadius: 2.5, borderWidth: 2.2, cubicInterpolationMode: 'default', tension: 0, unitat: '%', dec: 1, order: 1 });
        var h = habitual({ v: 's2_pct', z: corbes[i].z, o: 't', e: null, a: actualS2() });
        if (h) { ds.push({ label: F('Habitual · {0}', x.nom), data: h.mitjana, borderColor: x.col + '99', backgroundColor: x.col + '99', borderDash: [6, 4], borderWidth: 1.4, spanGaps: true, unitat: '%', dec: 1, order: 2, pointRadius: 0 }); }
      });
      if (!files.length) { $('z-buit-t').textContent = 'No hi ha dades per a aquesta combinació.'; return; }
      $('z-buit').hidden = true;
      var d0 = new Date(min); d0.setDate(1);
      var o = opcionsBase();
      o.scales.x = eixCalendari(d0.getTime(), max);
      o.scales.y = eixY(F('% de la zona nevat'), false, c); o.scales.y.min = 0;
      o.plugins.liniaVertical = { x: xRef(dN), text: F('Última imatge') };
      o.plugins.tooltip = { callbacks: {
        title: function (it) { var r = it.length && it[0].raw; return r && r.d ? dataLlarga(r.d) : it.length ? mesDia(it[0].parsed.x) : ''; },
        label: function (it) { return it.dataset.label + ': ' + num(it.parsed.y, 1) + '\u00a0%'; } } };
      dibuixa('g-lab-z', { type: 'line', data: { datasets: ds }, options: o, plugins: [liniaVertical] });
      exportZ = exporta({ titol: F('{0} contra {1} · % de la zona nevat (Sentinel-2) · temporada {2}', A.nom, B.nom, nomTemp(tempDe(dU))), canvas: $('g-lab-z'), fonts: 's2',
        cap: ['zona', 'data', 'pct_nevat'], files: files });
    });
    // gràfic 2: % nevat per franges de 200 m (perfils.json), el mateix dia
    carregaPerfils().then(function () {
      if (tornZ !== torn.z) { return; }
      var dies = Object.keys(D.perfils.dies).filter(function (d) { return d <= dU; }).sort(), dP = dies[dies.length - 1];
      if (D.est && D.est.data === dU && zz.every(function (x) { return (D.est.zones[x.z] || {}).perfil; })) { dP = dU; }
      $('g-lab-zf').parentNode.hidden = !dP; $('z-franges-t').hidden = !dP;
      if (!dP) { return; }
      $('z-franges-t').textContent = F('Terreny nevat per altitud · {0}', dataLlarga(dP));
      var etS = FR200.slice().reverse().map(function (x) { return num(x) + '–' + num(x + 200) + '\u00a0m'; });
      var nomC = function (z) { return estret && z.length > 22 ? z.split(' - ')[0] : z; };
      barresH('g-lab-zf', etS, zz.map(function (x) { return { nom: nomC(x.nom), col: x.col, dades: franges200(dP, x.z).slice().reverse().map(function (v) { return v == null ? null : Math.round(v); }) }; }), ' %', 100);
    }).catch(function () { if (tornZ === torn.z) { $('g-lab-zf').parentNode.hidden = $('z-franges-t').hidden = true; } });
    $('z-nota').innerHTML = frases([F('Xifres de l\'última imatge Sentinel-2, les mateixes de la portada. Es compara el % de cada zona, perquè no fan la mateixa mida.'),
      F('La cota de neu només es dona quan és fiable (almenys un 2\u00a0% de la zona nevat i R² ≥\u00a00,7) i alguna altitud arriba al 50\u00a0% nevat.'),
      F('Barres: % del terreny de cada franja de 200\u00a0m que és nevat; sense barra, la zona no arriba a aquesta altitud.')]);
  }

  // ================= exportació: PNG, CSV i enllaç
  var ACCIONS = '<button type="button" class="boto-play" data-acc="png">Baixa la imatge (PNG)</button>' +
    '<button type="button" class="boto-play" data-acc="csv">Baixa les dades (CSV)</button>' +
    '<button type="button" class="boto-play" data-acc="link">Copia l\'enllaç</button>';
  document.querySelectorAll('.lab-accions').forEach(function (d) { d.innerHTML = ACCIONS; });
  function nomFitxer(t, ext) { return 'laboratori-' + (t || 'grafic').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) + '.' + ext; }
  function baixa(blob, nom) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nom;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }
  function csv(x) {
    var cel = function (v) { v = v == null ? '' : typeof v === 'number' ? String(Math.round(v * 100) / 100) : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var l = ['# ' + x.titol, '# ' + F('La neu en xifres · Laboratori de dades · {0}', location.href), '# ' + window.credit.text(x.fonts),
      '# ' + F('Llicència: CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/) · Cita: Roca Camps, M. La neu en xifres. https://laneuenxifres.cat/'),
      x.cap.join(',')];
    x.files.forEach(function (f) { l.push(f.map(cel).join(',')); });
    return new Blob(['﻿' + l.join('\n') + '\n'], { type: 'text/csv;charset=utf-8' });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('.lab-accions [data-acc]'); if (!b) { return; }
    var m = b.parentNode.dataset.mode, x = m === 's' ? exportS : m === 't' ? exportT : m === 'g' ? exportG : m === 'z' ? exportZ : exportP;
    var acc = b.dataset.acc, txt = b.dataset.txt || (b.dataset.txt = b.textContent);   // dos clics seguits: el text de debò, no «copiat ✓»
    var avisa = function (t) { b.textContent = t + ' ✓'; clearTimeout(b.$t); b.$t = setTimeout(function () { b.textContent = txt; }, 1400); };
    if (acc === 'link') {
      var u = location.href;
      if (navigator.clipboard) { navigator.clipboard.writeText(u).then(function () { avisa('Enllaç copiat'); }, function () { prompt('Copia l\'enllaç', u); }); } else { prompt('Copia l\'enllaç', u); }
      return;
    }
    if (!x) { return; }
    if (acc === 'csv') { baixa(csv(x), nomFitxer(x.titol, 'csv')); return; }
    if (window.imatgeGrafic) { window.imatgeGrafic(x.canvas, x.titol, function (bl) { baixa(bl, nomFitxer(x.titol, 'png')); }, window.credit.text(x.fonts) + ' · CC BY 4.0'); }
  });

  // ================= modes i arrencada
  function posaMode(m, desplaca) {
    E.m = m;
    document.querySelectorAll('#lab-modes [data-mode]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.mode === m)); });
    // Al mòbil els modes llisquen en una filera: el triat, sempre a la vista
    var fila = $('lab-modes'), act = fila.querySelector('[aria-pressed="true"]');
    if (act && fila.scrollWidth > fila.clientWidth) { fila.scrollLeft = Math.max(0, act.getBoundingClientRect().left - fila.getBoundingClientRect().left + fila.scrollLeft - 12); }
    ['s', 'g', 't', 'p', 'z'].forEach(function (k) { $('mode-' + k).hidden = k !== m; });
    if (!aPunt) {      // les dades encara no han arribat (o no han pogut arribar: tornar-hi les torna a demanar)
      if (falla) { arrenca(); } else { $(m + '-buit').hidden = false; $(m + '-buit-t').textContent = 'Carregant…'; }
      marcaSeccio(); return;
    }
    if (m === 'z') { pintaZones(); } else if (m === 's') { pintaCorbes(); pintaSeries(); } else if (m === 't') { pintaTemporades(); } else if (m === 'g') {
      if (!D.perfils) { $('g-buit').hidden = false; $('g-buit-t').textContent = 'Carregant…'; }
      carregaPerfils().catch(function () {}).then(function () { if (E.m === 'g') { pintaGruix(); } });
    } else { pintaSemblants(); }
    if (desplaca) { $('lab-modes').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    marcaSeccio();
  }
  // Al mòbil comu.js plega les notes llarges amb un «Llegeix més». Aquí la nota canvia amb cada tria: el botó només es veu
  // quan encara hi ha text amagat (o per tornar-la a plegar), no sota una nota curta o buida
  function botonsNotes() {
    document.querySelectorAll('.lab-mode:not([hidden]) .nota-grafic.plega-p + .plega-boto').forEach(function (b) {
      var p = b.previousElementSibling;
      b.style.display = p.textContent.trim() && (p.classList.contains('plega-obert') || p.scrollHeight > p.clientHeight + 4) ? '' : 'none';
    });
  }
  if (window.MutationObserver) {
    var notes = new MutationObserver(function () { requestAnimationFrame(botonsNotes); });
    document.querySelectorAll('.lab-mode .nota-grafic').forEach(function (p) { notes.observe(p, { childList: true, characterData: true, subtree: true }); });
    window.addEventListener('resize', function () { requestAnimationFrame(botonsNotes); });
  }
  var aPunt = false, falla = false, triat = null;      // triat: el mode clicat mentre es carregava
  $('lab-modes').addEventListener('click', function (e) { var b = e.target.closest('[data-mode]'); if (b) { triat = b.dataset.mode; posaMode(triat); } });
  // Enllaços «En aquesta pàgina» als modes: els de la capçalera i també les còpies de la barra enganxada
  // (.salt-fix, que comu.js crea abans que aquest fitxer; al mòbil el full d'apartats clica l'enllaç de la capçalera)
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('.seccions a[data-mode], .salt-fix a[data-mode]'); if (!a) { return; }
    e.preventDefault(); triat = a.dataset.mode; posaMode(triat, true);
  });
  // Secció marcada a la barra: el mode triat (les seccions dels altres modes són amagades i l'observador de
  // comu.js no les veu mai), o «Com funciona» quan ja és a la meitat de dalt de la pantalla
  var SECCIO = { s: 'series', g: 'gruix-cota', t: 'temporades', p: 'semblants', z: 'zones' };
  function marcaSeccio() {
    var cf = $('com-funciona-lab'), id = cf && cf.getBoundingClientRect().top < window.innerHeight * 0.45 ? 'com-funciona-lab' : SECCIO[E.m];
    document.querySelectorAll('.seccions a[href*="#"], .salt-fix a[href*="#"]').forEach(function (a) {
      var si = a.hash === '#' + id;
      if (si && a.getAttribute('aria-current') !== 'location') {
        a.setAttribute('aria-current', 'location');
        var f = a.parentNode; if (f && f.scrollWidth > f.clientWidth) { f.scrollLeft = Math.max(0, a.offsetLeft - 16); }
      } else if (!si) { a.removeAttribute('aria-current'); }
    });
  }
  var marcaPendent = false;
  window.addEventListener('scroll', function () { if (!marcaPendent) { marcaPendent = true; setTimeout(function () { marcaPendent = false; marcaSeccio(); }, 150); } }, { passive: true });
  // laboratori.html#zones (enllaç antic o d'una altra pàgina): obre aquell mode
  function modeDeSeccio() { var h = location.hash.slice(1); for (var k in SECCIO) { if (SECCIO[k] === h) { return k; } } return null; }
  document.addEventListener('canvitema', function () { posaMode(E.m); });
  window.addEventListener('hashchange', function () {
    if (!aPunt) { return; }      // l'adreça es llegeix quan arriben les dades
    var ms = modeDeSeccio(); if (ms) { posaMode(ms, true); desaAdreca(); return; }
    if (location.hash.replace('#', '') !== adreca() && llegeixAdreca()) { posaMode(E.m); }
  });

  // Zona Pro: no sempre és oberta. Es mira si respon abans d'anar-hi, perquè ningú acabi en una pàgina d'error del navegador
  var pro = document.querySelector('.lab-pro a'), avisPro = $('pro-avis');
  if (pro && avisPro) {
    var mirant = false;
    pro.addEventListener('click', function (e) {
      if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) { return; }
      e.preventDefault();
      if (mirant) { return; }
      mirant = true; avisPro.textContent = '';
      var senyal = new Image(), espera = setTimeout(function () { fet(false); }, 8000);
      var lent = setTimeout(function () { avisPro.textContent = tt('Connectant…'); }, 600);
      function fet(respon) {
        if (!mirant) { return; }
        mirant = false; clearTimeout(espera); clearTimeout(lent); senyal.onload = senyal.onerror = null;
        avisPro.textContent = respon ? '' : tt('Ara mateix no està disponible. Torna-ho a provar més tard.');
        if (respon) { location.href = pro.href; }
      }
      senyal.onload = function () { fet(true); }; senyal.onerror = function () { fet(false); };
      senyal.referrerPolicy = 'no-referrer';
      senyal.src = new URL('/pro/peces/carena.svg', pro.href).href + '?t=' + Date.now();
    });
  }

  function arrenca() {
  falla = false;
  // El mode de l'enllaç, ja des del principi: amb una connexió lenta no se'n veu un altre buit mentre arriben les dades
  var m0 = triat || modeDeSeccio() || (/(?:^#|&)m=([sgtpz])(?:&|$)/.exec(location.hash) || [])[1] || 's';
  posaMode(m0);
  Promise.all([dadesNeu.resum(), dadesNeu.serie(),
    carrega('dades/swe_alta.json').catch(function () { return null; }), carrega('dades/validacio.json').catch(function () { return null; }),
    carrega('dades/actual.json').catch(function () { return null; })]).then(function (r) {
    D.resum = r[0]; D.serie = r[1]; D.alta = r[2] && r[2].temporades && Object.keys(r[2].temporades).length ? r[2] : null; D.valid = r[3]; D.actual = r[4];
    zones = (D.serie.zones || D.resum.zones).map(netejaNom);
    // La imatge de l'est, només amb les seves zones: en el total no hi compta (com a la portada)
    var est = r[4] && r[4].est, uS = D.serie.dies[D.serie.dies.length - 1];
    if (est && est.zones && uS && est.data > uS.data) { D.est = { data: est.data, zones: est.zones }; D.serie.dies.push(D.est); }
    D.serie.dies.forEach(function (d) { var n = {}; Object.keys(d.zones).forEach(function (k) { n[netejaNom(k)] = d.zones[k]; }); d.zones = n; });
    var opZ = zones.map(function (z, k) { return '<option value="' + k + '">' + esc(nomVisible(z)) + '</option>'; }).join('');
    $('t-zona').innerHTML = opZ; $('p-zona').innerHTML = opZ; $('g-zona').innerHTML = opZ;
    $('z-a').innerHTML = opZ; $('z-b').innerHTML = opZ;
    if (!llegeixAdreca() || (E.m === 's' && !E.corbes.length)) {
      var ts = tempsVar(VAR.s2_km2);
      E.corbes = [{ v: 's2_km2', z: 0, o: 't', e: null, a: ts[ts.length - 1] }, { v: 's2_km2', z: 0, o: 't', e: null, a: ts[ts.length - 2] }];
      E.h = true;
    }
    if (!E.corbes.length) { var t2 = tempsVar(VAR.s2_km2); E.corbes = [{ v: 's2_km2', z: 0, o: 't', e: null, a: t2[t2.length - 1] }]; }
    aPunt = true;
    ['s', 'g', 't', 'p', 'z'].forEach(function (k) { $(k + '-buit').hidden = true; });
    var ms = modeDeSeccio(), aCom = location.hash === '#com-funciona-lab'; if (ms) { E.m = ms; }
    if (triat) { E.m = triat; }
    if (['s', 'g', 't', 'p', 'z'].indexOf(E.m) < 0) { E.m = 's'; }
    posaMode(E.m, !!ms);
    // laboratori.html#com-funciona-lab: els gràfics de sobre acaben d'aparèixer i l'han empès avall; s'hi torna
    if (aCom) { requestAnimationFrame(function () { $('com-funciona-lab').scrollIntoView({ behavior: 'instant', block: 'start' }); }); }
  }).catch(function (err) {
    if (!aPunt) { falla = true; $(E.m + '-buit').hidden = false; $(E.m + '-buit-t').textContent = NO_CARREGA; }
    if (window.console) { console.error(err); }
  });
  }
  arrenca();
})();
