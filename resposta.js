// Portada: «Avui al Pirineu», la resposta del dia en tres línies:
//   1. des de quina cota hi ha neu (Sentinel-2, actual.json, per orientació)
//   2. el perill d'allaus d'avui (BPA de l'ICGC), resumit per zones
//   3. la previsió: enllaç fix a la predicció oficial del Meteocat (Meteomuntanya), sense xifres pròpies
//   i, a dalt de tot, una frase amb el que ha canviat des d'ahir (imatge nova, gruix a les estacions i grau d'allaus: «1c»)
//   i, només quan n'hi ha, els rècords (dades/records.json, xarxes/records.py: regles a com-funciona.html#glossari-record)
// L'anomalia respecte a l'habitual és al requadre de just a sota (targetaHabitual).
(function () {
  'use strict';
  var BPA_API = 'https://bpa.icgc.cat/api/apiext/butlletiglobal?id=512&values=';
  var GRAUS = { 1: 'feble', 2: 'moderat', 3: 'marcat', 4: 'fort', 5: 'molt fort' };
  var COLORS = { 1: '#ccff66', 2: '#ffff00', 3: '#ff9900', 4: '#ff0000', 5: '#000000' };
  var MESOS = ['de gener', 'de febrer', 'de març', 'd\'abril', 'de maig', 'de juny', 'de juliol', 'd\'agost', 'de setembre', 'd\'octubre', 'de novembre', 'de desembre'];
  // Zones del BPA, amb el nom llarg i el curt
  var ZONES = [
    ['Aran - Franja Nord de la Pallaresa', 42.70, 0.95, 'l\'Aran', 'Aran'],
    ['Ribagorçana - Vall Fosca', 42.55, 0.90, 'la Ribagorçana', 'Ribagorçana'],
    ['Pallaresa', 42.60, 1.20, 'la Pallaresa', 'Pallaresa'],
    ['Perafita - Puigpedrós', 42.45, 1.72, 'Perafita-Puigpedrós', 'Perafita-Puigpedrós'],
    ['Vessant Nord del Cadí - Moixeró', 42.31, 1.72, 'el Cadí-Moixeró', 'Cadí-Moixeró'],
    ['Ter - Freser', 42.38, 2.15, 'el Ter-Freser', 'Ter-Freser'],
    ['Prepirineu', 42.22, 1.75, 'el Prepirineu', 'Prepirineu']
  ];
  // Les frases es munten aquí en cada idioma (el traductor automàtic no pot amb frases fetes a trossos)
  var LANG = (document.documentElement.lang || 'ca').slice(0, 2);
  var T = {
    ca: {
      za: { tit: 'Zona per zona', que: 'data, neu i gruix de cada zona', zona: 'Zona', km: 'Neu', pct: 'Terreny nevat', img: 'Imatge', gruix: 'Gruix ara', tot: 'Tot el Pirineu català', nord: 'Nord del Cadí-Moixeró', ocult: 'No es veu', visible: '{0} visible', antic: 'Sense lectures recents', est: '{0} estacions', una: '1 estació', cap: 'cap estació',
        legenda: 'Per a cada zona: la neu que hi va veure el satèl·lit, el dia de la imatge i el gruix que mesuren ara les estacions',
        nota: 'El gruix va del mínim al màxim de les estacions automàtiques de {0}\u00a0m o més (XEMA, Meteocat).', fora: [' {0} és fora de les set zones i només compta al total.', ' {0} són fora de les set zones i només compten al total.'], notaEst: ' La imatge {1} només cobria l\'est: el total de dalt continua sent {0}.', ko: 'Les estacions del Meteocat no responen ara: hi falta el gruix de cada zona.', de: function (d, n) { return (n === 1 || n === 11 ? 'de l\'' : 'del ') + d; } },
      escolta: '🔊', atura: '■', escoltaT: 'Escolta-ho', aturaT: 'Atura', veu: 'ca-ES', record: 'Com es decideix →',
      nadal: 'Per Nadal, des del 2000, la neu ha cobert de mitjana el <b>{0}\u00a0%</b> del Pirineu català el dia 25 (satèl·lit MODIS, context climàtic). El Nadal més blanc, el del {1} ({2}\u00a0%); el que menys, el del {3} ({4}\u00a0%).', clima: 'Clima i tendències →',
      desde: 'Des de la imatge del {0}, el gruix de neu a les estacions automàtiques d\'alta muntanya {1}', puja: 'ha pujat a <b>{0} de {1}</b> estacions (fins a <b>+{2}\u00a0cm</b> a {3})', baixa2: 'ha baixat a {0} de {1} estacions (fins a −{2}\u00a0cm a {3})', igual: 's\'ha mantingut (canvis de menys de 5\u00a0cm a les {0} estacions amb dades)', xema: 'Meteocat, XEMA',
      loc: 'ca-ES', mesos: MESOS, i: ' i ', obagues: 'cap als <b>{0}\u00a0m</b> a les obagues', eo: 'cap als {0}\u00a0m als vessants est i oest',
      capZ: 'Ara gairebé no hi ha neu a la zona.', cap: 'Ara gairebé no hi ha neu al Pirineu català.', baix: 'La neu cobreix més de la meitat del terreny des dels {0}\u00a0m, l\'altitud més baixa que s\'analitza.', clapes: 'La neu és a clapes: no es pot donar una cota de neu.', comenca: 'La cota de neu (on més de la meitat del terreny és nevat) és {0}.', comencaTot: 'La cota de neu (on més de la meitat del terreny és nevat) és cap als <b>{0}\u00a0m</b>.',
      solana: ' A les solanes, cap als {0}\u00a0m.', solanaPoca: ' A les solanes la neu no arriba a cobrir la meitat del terreny.', imatge: 'Imatge del {0}', fa: ', fa {0} dies', ahir: ', d\'ahir', avui: ', d\'avui',
      graus: GRAUS, noGrau: 'El butlletí d\'allaus d\'avui no dona grau de perill: llegeix-ne la nota a bpa.icgc.cat.', perill: 'Perill d\'allaus {0} <b>{1}</b>',
      tot: ' a tot el Pirineu català.', a: ' a ', resta: ' a la resta', finsA: 'Perill d\'allaus fins a {0} <b>{1}</b>',
      senseA: 'sense grau a {0}', senseResta: 'a la resta, sense grau', senseGrau: 'sense grau', falta: 'sense dades del butlletí: {0} (consulta bpa.icgc.cat)', faltaZ: 'sense dades del butlletí', detall: 'Detall →', bpa: 'Consulta el perill d\'allaus d\'avui al <a href="https://bpa.icgc.cat/" target="_blank" rel="noopener">butlletí de l\'ICGC</a>.',
      sense: 'Pròxims 3 dies: <b>sense nevades</b> importants.', iso: ' La isoterma de 0\u00a0°C no baixarà dels {0}\u00a0m.',
      neva: 'Pròxims 3 dies: fins a <b>{0}\u00a0cm de neu nova</b> a {1}\u00a0m ({2})', baixa: ', amb la cota de neu baixant fins als {0}\u00a0m', prev: 'Previsió per zones →',
      k: { una: 'estació {0}, des del {1}', unaCm: 'estació {0}: {2}, des del {1}', gMed: 'mediana de {0} estacions del Meteocat, entre {3} i {4}\u00a0m · mín. {1}, màx. {2}\u00a0cm', gUna: 'estació {0}', gDues: '{0} i {1}', gVeu: 'Gruix de neu ara: {0}, {1}', caduc: 'Butlletí caducat', dues: '{0} i {1}, des del {2}', sec: 'Sense neu', secS: 'a les estacions de la zona, ni el {0} ni ara', capEst: 'Sense dades', capEstS: 'cap estació de neu amb dades a la zona', noResp: 'Les estacions del Meteocat no responen ara. Torna-ho a provar d\'aquí a una estona.', grauZ: 'grau del butlletí vigent de l\'ICGC per a la zona', grauP: 'el grau més alt de la zona: no és el mateix a tot arreu o tot el dia', zonaFalta: 'sense dades del butlletí per a la zona: consulta l\'ICGC', obN: 'a les obagues (N), cota de neu a {0}\u00a0m', obagues: 'a les obagues', eo: 'E-O {0}\u00a0m', totOr: 'totes les orientacions', capV: 'Gairebé sense neu',
        puja: '{0} · puja a {1} de {2} estacions', baixa: '{0} · baixa a {1} de {2} estacions', med: 'mediana de {0} estacions amb neu, des del {1} · màx. {2} a {3}', igualV: 'Estable', igual: 'canvis de menys de 5\u00a0cm a {0} estacions', des: 'des del {0}',
        noGrauV: 'Sense grau', noGrau: 'llegeix la nota del butlletí', tot: 'tot el Pirineu català', resta: 'la resta, sense grau', restaMenys: 'la resta, més baix', restaMixt: 'la resta, més baix o sense grau', falta1: 'falten dades d\'1 zona', falten: 'falten dades de {0} zones', zonesN: '{0} de 7 zones',
        senseV: 'Sense nevades', iso: 'isoterma 0\u00a0°C per sobre de {0}\u00a0m', nevaV: 'Fins a {0}\u00a0cm', neva: 'de neu nova a {0}\u00a0m ({1})', cota: '; cota fins als {0}\u00a0m' },
      avis: 'Des de la imatge del {0} el gruix de neu ha pujat a <b>{1} de {2}</b> estacions del Meteocat: ara hi pot haver més neu que la que mostra el satèl·lit.',
      avisResta: 'A les zones que encara tenen la imatge del {0}, el gruix de neu ha pujat a <b>{1} de {2}</b> estacions del Meteocat: ara hi pot haver més neu que la que mostra el satèl·lit.',
      nadalAra: '<b>El Nadal vist per MODIS.</b> Per Nadal, des del 2000, la neu cobreix de mitjana el <b>{2}&nbsp;%</b> del Pirineu català; el {0} n\'hi havia al <b>{1}&nbsp;%</b>. L\'any amb més neu va ser el {3} ({4}&nbsp;%) i el que menys, el {5} ({6}&nbsp;%). MODIS hi veu amb menys detall i mesura diferent: aquests percentatges només es comparen entre ells, no amb els de Sentinel-2.',
      ah: { des: 'Des d\'ahir, ', i: ' i ', sep: '; ', del: function (t, n) { return (n === 1 || n === 11 ? 'de l\'' : 'del ') + t; },
        img: 'hi ha una imatge nova del satèl·lit, {0}', imgEst: 'hi ha una imatge nova del satèl·lit a les zones de l\'est, {0}', mes: ', amb <b>{0}\u00a0km²</b> més de neu que la {1}', menys: ', amb <b>{0}\u00a0km²</b> menys de neu que la {1}', imgIgual: ', amb la mateixa neu que la {0}',
        puja: 'el gruix de neu ha pujat {0}\u00a0cm o més a <b>{1} de les {2}</b> estacions comparables (fins a <b>+{3}\u00a0cm</b> a {4})', baixa: 'el gruix de neu ha baixat {0}\u00a0cm o més a <b>{1} de les {2}</b> estacions comparables (fins a <b>−{3}\u00a0cm</b> a {4})', iBaixa: ' i ha baixat a {0}', iPuja: ' i ha pujat a {0}',
        pujaN: 'el gruix de neu ha pujat {0}', baixaN: 'el gruix de neu ha baixat {0}', cmA: '<b>{0}\u00a0cm</b> a {1}',
        aPuja: 'el perill d\'allaus ha pujat a {0}', aBaixa: 'el perill d\'allaus ha baixat a {0}', aNou: 'el butlletí d\'allaus ja dona grau: {0}', gA: '<b>{0} ({1})</b> a {2}', gTot: '<b>{0} ({1})</b> a tot el Pirineu català', gZ: '<b>{0} ({1})</b>',
        res: 'Des d\'ahir no hi ha canvis destacats: {0}.', rImg: 'cap imatge nova del satèl·lit', rGruix: 'cap estació amb {0}\u00a0cm de neu més o menys', rGrau: 'el mateix grau màxim de perill d\'allaus', aText: 'el butlletí d\'allaus ha canviat a {0}, amb el mateix grau màxim', aTextZ: 'el butlletí d\'allaus ha canviat, amb el mateix grau màxim' },
      nadalCurt: 'Per Nadal, des del 2000, la neu cobreix de mitjana el <b>{0}&nbsp;%</b> del Pirineu català (MODIS, context). Més: {1} ({2}&nbsp;%); menys: {3} ({4}&nbsp;%).' },
    es: {
      za: { tit: 'Zona por zona', que: 'fecha, nieve y espesor de cada zona', zona: 'Zona', km: 'Nieve', pct: 'Terreno nevado', img: 'Imagen', gruix: 'Espesor ahora', tot: 'Todo el Pirineo catalán', nord: 'Norte del Cadí-Moixeró', ocult: 'No se ve', visible: '{0} visible', antic: 'Sin lecturas recientes', est: '{0} estaciones', una: '1 estación', cap: 'sin estación',
        legenda: 'Para cada zona: la nieve que vio el satélite, el día de la imagen y el espesor que miden ahora las estaciones',
        nota: 'El espesor va del mínimo al máximo de las estaciones automáticas de {0}\u00a0m o más (XEMA, Meteocat).', fora: [' {0} está fuera de las siete zonas y solo cuenta en el total.', ' {0} están fuera de las siete zonas y solo cuentan en el total.'], notaEst: ' La imagen {1} solo cubría el este: el total de arriba sigue siendo {0}.', ko: 'Las estaciones del Meteocat no responden ahora: falta el espesor de cada zona.', de: function (d) { return 'del ' + d; } },
      escolta: '🔊', atura: '■', escoltaT: 'Escúchalo', aturaT: 'Para', veu: 'es-ES', record: 'Cómo se decide →',
      nadal: 'En Navidad, desde 2000, la nieve ha cubierto de media el <b>{0}\u00a0%</b> del Pirineo catalán el día 25 (satélite MODIS, contexto climático). La Navidad más blanca, la de {1} ({2}\u00a0%); la que menos, la de {3} ({4}\u00a0%).', clima: 'Clima y tendencias →',
      desde: 'Desde la imagen del {0}, el espesor de nieve en las estaciones automáticas de alta montaña {1}', puja: 'ha subido en <b>{0} de {1}</b> estaciones (hasta <b>+{2}\u00a0cm</b> en {3})', baixa2: 'ha bajado en {0} de {1} estaciones (hasta −{2}\u00a0cm en {3})', igual: 'se ha mantenido (cambios de menos de 5\u00a0cm en las {0} estaciones con datos)', xema: 'Meteocat, XEMA',
      loc: 'es-ES', mesos: ['de enero', 'de febrero', 'de marzo', 'de abril', 'de mayo', 'de junio', 'de julio', 'de agosto', 'de septiembre', 'de octubre', 'de noviembre', 'de diciembre'],
      i: ' y ', obagues: 'hacia los <b>{0}\u00a0m</b> en las umbrías', eo: 'hacia los {0}\u00a0m en las vertientes este y oeste',
      capZ: 'Ahora casi no hay nieve en la zona.', cap: 'Ahora casi no hay nieve en el Pirineo catalán.', baix: 'La nieve cubre más de la mitad del terreno desde los {0}\u00a0m, la altitud más baja que se analiza.', clapes: 'La nieve está a manchas: no se puede dar una cota de nieve.', comenca: 'La cota de nieve (donde más de la mitad del terreno está nevado) está {0}.', comencaTot: 'La cota de nieve (donde más de la mitad del terreno está nevado) está hacia los <b>{0}\u00a0m</b>.',
      solana: ' En las solanas, hacia los {0}\u00a0m.', solanaPoca: ' En las solanas la nieve no llega a cubrir la mitad del terreno.', imatge: 'Imagen del {0}', fa: ', hace {0} días', ahir: ', de ayer', avui: ', de hoy',
      graus: { 1: 'débil', 2: 'limitado', 3: 'notable', 4: 'fuerte', 5: 'muy fuerte' }, noGrau: 'El boletín de aludes de hoy no da grado de peligro: lee la nota en bpa.icgc.cat.', perill: 'Peligro de aludes {0} <b>{1}</b>',
      tot: ' en todo el Pirineo catalán.', a: ' en ', resta: ' en el resto', finsA: 'Peligro de aludes de hasta {0} <b>{1}</b>',
      senseA: 'sin grado en {0}', senseResta: 'en el resto, sin grado', senseGrau: 'sin grado', falta: 'sin datos del boletín: {0} (consulta bpa.icgc.cat)', faltaZ: 'sin datos del boletín', detall: 'Detalle →', bpa: 'Consulta el peligro de aludes de hoy en el <a href="https://bpa.icgc.cat/" target="_blank" rel="noopener">boletín del ICGC</a>.',
      sense: 'Próximos 3 días: <b>sin nevadas</b> importantes.', iso: ' La isoterma de 0\u00a0°C no bajará de los {0}\u00a0m.',
      neva: 'Próximos 3 días: hasta <b>{0}\u00a0cm de nieve nueva</b> a {1}\u00a0m ({2})', baixa: ', con la cota de nieve bajando hasta los {0}\u00a0m', prev: 'Previsión por zonas →',
      k: { una: 'estación {0}, desde el {1}', unaCm: 'estación {0}: {2}, desde el {1}', gMed: 'mediana de {0} estaciones del Meteocat, entre {3} y {4}\u00a0m · mín. {1}, máx. {2}\u00a0cm', gUna: 'estación {0}', gDues: '{0} y {1}', gVeu: 'Espesor de nieve ahora: {0}, {1}', caduc: 'Boletín caducado', dues: '{0} y {1}, desde el {2}', sec: 'Sin nieve', secS: 'en las estaciones de la zona, ni el {0} ni ahora', capEst: 'Sin datos', capEstS: 'ninguna estación de nieve con datos en la zona', noResp: 'Las estaciones del Meteocat no responden ahora. Vuelve a probarlo dentro de un rato.', grauZ: 'grado del boletín vigente del ICGC para la zona', grauP: 'el grado más alto de la zona: no es el mismo en todas partes o todo el día', zonaFalta: 'sin datos del boletín para la zona: consulta el ICGC', obN: 'en las umbrías (N), cota de nieve a {0}\u00a0m', obagues: 'en las umbrías', eo: 'E-O {0}\u00a0m', totOr: 'todas las orientaciones', capV: 'Casi sin nieve',
        puja: '{0} · sube en {1} de {2} estaciones', baixa: '{0} · baja en {1} de {2} estaciones', med: 'mediana de {0} estaciones con nieve, desde el {1} · máx. {2} en {3}', igualV: 'Estable', igual: 'cambios de menos de 5\u00a0cm en {0} estaciones', des: 'desde el {0}',
        noGrauV: 'Sin grado', noGrau: 'lee la nota del boletín', tot: 'todo el Pirineo catalán', resta: 'el resto, sin grado', restaMenys: 'el resto, más bajo', restaMixt: 'el resto, más bajo o sin grado', falta1: 'faltan datos de 1 zona', falten: 'faltan datos de {0} zonas', zonesN: '{0} de 7 zonas',
        senseV: 'Sin nevadas', iso: 'isoterma 0\u00a0°C por encima de {0}\u00a0m', nevaV: 'Hasta {0}\u00a0cm', neva: 'de nieve nueva a {0}\u00a0m ({1})', cota: '; cota hasta los {0}\u00a0m' },
      avis: 'Desde la imagen del {0} el espesor de nieve ha subido en <b>{1} de {2}</b> estaciones del Meteocat: ahora puede haber más nieve de la que muestra el satélite.',
      avisResta: 'En las zonas que todavía tienen la imagen del {0}, el espesor de nieve ha subido en <b>{1} de {2}</b> estaciones del Meteocat: ahora puede haber más nieve de la que muestra el satélite.',
      nadalAra: '<b>La Navidad vista por MODIS.</b> En Navidad, desde 2000, la nieve cubre de media el <b>{2}&nbsp;%</b> del Pirineo catalán; el {0} la había en el <b>{1}&nbsp;%</b>. El año con más nieve fue {3} ({4}&nbsp;%) y el que menos, {5} ({6}&nbsp;%). MODIS ve con menos detalle y mide de otra forma: estos porcentajes solo se comparan entre ellos, no con los de Sentinel-2.',
      ah: { des: 'Desde ayer, ', i: ' y ', sep: '; ', del: function (t) { return 'del ' + t; },
        img: 'hay una imagen nueva del satélite, {0}', imgEst: 'hay una imagen nueva del satélite en las zonas del este, {0}', mes: ', con <b>{0}\u00a0km²</b> más de nieve que la {1}', menys: ', con <b>{0}\u00a0km²</b> menos de nieve que la {1}', imgIgual: ', con la misma nieve que la {0}',
        puja: 'el espesor de nieve ha subido {0}\u00a0cm o más en <b>{1} de las {2}</b> estaciones comparables (hasta <b>+{3}\u00a0cm</b> en {4})', baixa: 'el espesor de nieve ha bajado {0}\u00a0cm o más en <b>{1} de las {2}</b> estaciones comparables (hasta <b>−{3}\u00a0cm</b> en {4})', iBaixa: ' y ha bajado en {0}', iPuja: ' y ha subido en {0}',
        pujaN: 'el espesor de nieve ha subido {0}', baixaN: 'el espesor de nieve ha bajado {0}', cmA: '<b>{0}\u00a0cm</b> en {1}',
        aPuja: 'el peligro de aludes ha subido a {0}', aBaixa: 'el peligro de aludes ha bajado a {0}', aNou: 'el boletín de aludes ya da grado: {0}', gA: '<b>{0} ({1})</b> en {2}', gTot: '<b>{0} ({1})</b> en todo el Pirineo catalán', gZ: '<b>{0} ({1})</b>',
        res: 'Desde ayer no hay cambios destacables: {0}.', rImg: 'ninguna imagen nueva del satélite', rGruix: 'ninguna estación con {0}\u00a0cm de nieve más o menos', rGrau: 'el mismo grado máximo de peligro de aludes', aText: 'el boletín de aludes ha cambiado en {0}, con el mismo grado máximo', aTextZ: 'el boletín de aludes ha cambiado, con el mismo grado máximo' },
      nadalCurt: 'En Navidad, desde 2000, la nieve cubre de media el <b>{0}&nbsp;%</b> del Pirineo catalán (MODIS, contexto). Más: {1} ({2}&nbsp;%); menos: {3} ({4}&nbsp;%).' },
    en: {
      za: { tit: 'Zone by zone', que: 'date, snow and depth of each zone', zona: 'Zone', km: 'Snow', pct: 'Snow-covered ground', img: 'Image', gruix: 'Depth now', tot: 'All the Catalan Pyrenees', nord: 'North Cadí-Moixeró', ocult: 'Not visible', visible: '{0} visible', antic: 'No recent readings', est: '{0} stations', una: '1 station', cap: 'no station',
        legenda: 'For each zone: the snow seen by the satellite, the day of the image and the depth measured now at the stations',
        nota: 'Depth runs from the lowest to the highest value at automatic stations at {0}\u00a0m or above (XEMA, Meteocat).', fora: [' {0} lies outside the seven zones and only counts towards the total.', ' {0} lie outside the seven zones and only count towards the total.'], notaEst: ' The image from {1} only covered the east: the total above is still from {0}.', ko: 'The Meteocat stations are not responding right now: the depth of each zone is missing.', de: function (d) { return d; } },
      escolta: '🔊', atura: '■', escoltaT: 'Listen', aturaT: 'Stop', veu: 'en-GB', record: 'How it is decided →',
      nadal: 'On Christmas Day since 2000, snow has covered on average <b>{0}\u00a0%</b> of the Catalan Pyrenees (MODIS satellite, climate context). The whitest Christmas was {1} ({2}\u00a0%); the least snowy, {3} ({4}\u00a0%).', clima: 'Climate and trends →',
      desde: 'Since the {0} image, snow depth at the high-mountain automatic stations {1}', puja: 'has risen at <b>{0} of {1}</b> stations (by up to <b>{2}\u00a0cm</b> at {3})', baixa2: 'has dropped at {0} of {1} stations (by up to {2}\u00a0cm at {3})', igual: 'has held steady (changes under 5\u00a0cm at the {0} stations with data)', xema: 'Meteocat, XEMA',
      loc: 'en-GB', mesos: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
      i: ' and ', obagues: 'at around <b>{0}\u00a0m</b> on north-facing slopes', eo: 'around {0}\u00a0m on east and west slopes',
      capZ: 'There is hardly any snow in the zone right now.', cap: 'There is hardly any snow in the Catalan Pyrenees right now.', baix: 'Snow covers more than half the ground from {0}\u00a0m up, the lowest elevation analysed.', clapes: 'The snow is patchy: no snow line can be given.', comenca: 'The snow line (where more than half the ground is snow-covered) is {0}.', comencaTot: 'The snow line (where more than half the ground is snow-covered) is at around <b>{0}\u00a0m</b>.',
      solana: ' On south-facing slopes, around {0}\u00a0m.', solanaPoca: ' On south-facing slopes snow covers less than half the ground.', imatge: 'Image from {0}', fa: ', {0} days ago', ahir: ', yesterday', avui: ', today',
      graus: { 1: 'low', 2: 'moderate', 3: 'considerable', 4: 'high', 5: 'very high' }, noGrau: 'Today\'s avalanche bulletin gives no danger level: read its note at bpa.icgc.cat.', perill: 'Avalanche danger {0} <b>{1}</b>',
      tot: ' across the Catalan Pyrenees.', a: ' in ', resta: ' elsewhere', finsA: 'Avalanche danger up to {0} <b>{1}</b>',
      senseA: 'no level in {0}', senseResta: 'no level elsewhere', senseGrau: 'no level', falta: 'no bulletin data: {0} (check bpa.icgc.cat)', faltaZ: 'no bulletin data', detall: 'Details →', bpa: 'Check today\'s avalanche danger in the <a href="https://bpa.icgc.cat/" target="_blank" rel="noopener">ICGC bulletin</a>.',
      sense: 'Next 3 days: <b>no significant snowfall</b>.', iso: ' The 0\u00a0°C isotherm will stay above {0}\u00a0m.',
      neva: 'Next 3 days: up to <b>{0}\u00a0cm of new snow</b> at {1}\u00a0m ({2})', baixa: ', with the snow line dropping to {0}\u00a0m', prev: 'Forecast by zone →',
      k: { una: '{0} station, since {1}', unaCm: '{0} station: {2}, since {1}', gMed: 'median of {0} Meteocat stations, between {3} and {4}\u00a0m · min {1}, max {2}\u00a0cm', gUna: '{0} station', gDues: '{0} and {1}', gVeu: 'Snow depth now: {0}, {1}', caduc: 'Bulletin expired', dues: '{0} and {1}, since {2}', sec: 'No snow', secS: 'at the zone\'s stations, neither on {0} nor now', capEst: 'No data', capEstS: 'no snow station with data in the zone', noResp: 'The Meteocat stations are not responding right now. Please try again in a while.', grauZ: 'level in the current ICGC bulletin for the zone', grauP: 'highest level in the zone: it is not the same everywhere or all day', zonaFalta: 'no bulletin data for the zone: check the ICGC', obN: 'north-facing (N), snow line at {0}\u00a0m', obagues: 'on north-facing slopes', eo: 'E-W {0}\u00a0m', totOr: 'all aspects', capV: 'Hardly any snow',
        puja: '{0} · up at {1} of {2} stations', baixa: '{0} · down at {1} of {2} stations', med: 'median of {0} stations with snow, since {1} · max {2} at {3}', igualV: 'Steady', igual: 'changes under 5\u00a0cm at {0} stations', des: 'since {0}',
        noGrauV: 'No level', noGrau: 'read the bulletin note', tot: 'whole Catalan Pyrenees', resta: 'no level elsewhere', restaMenys: 'lower elsewhere', restaMixt: 'lower or no level elsewhere', falta1: 'no data for 1 zone', falten: 'no data for {0} zones', zonesN: '{0} of 7 zones',
        senseV: 'No snowfall', iso: '0\u00a0°C isotherm above {0}\u00a0m', nevaV: 'Up to {0}\u00a0cm', neva: 'of new snow at {0}\u00a0m ({1})', cota: '; snow line down to {0}\u00a0m' },
      avis: 'Since the {0} image, snow depth has risen at <b>{1} of {2}</b> Meteocat stations: there may now be more snow than the satellite shows.',
      avisResta: 'In the zones that still have the {0} image, snow depth has risen at <b>{1} of {2}</b> Meteocat stations: there may now be more snow than the satellite shows.',
      nadalAra: '<b>Christmas as seen by MODIS.</b> At Christmas since 2000, snow has covered on average <b>{2}&nbsp;%</b> of the Catalan Pyrenees; on {0} it covered <b>{1}&nbsp;%</b>. The snowiest year was {3} ({4}&nbsp;%) and the least snowy, {5} ({6}&nbsp;%). MODIS sees less detail and measures differently: compare these percentages only with each other, not with the Sentinel-2 ones.',
      ah: { des: 'Since yesterday, ', i: ' and ', sep: '; ', del: function (t) { return t; },
        img: 'there is a new satellite image, from {0}', imgEst: 'there is a new satellite image of the eastern zones, from {0}', mes: ', with <b>{0}\u00a0km²</b> more snow than the one from {1}', menys: ', with <b>{0}\u00a0km²</b> less snow than the one from {1}', imgIgual: ', with the same snow as the one from {0}',
        puja: 'snow depth has risen by {0}\u00a0cm or more at <b>{1} of the {2}</b> comparable stations (by up to <b>{3}\u00a0cm</b> at {4})', baixa: 'snow depth has dropped by {0}\u00a0cm or more at <b>{1} of the {2}</b> comparable stations (by up to <b>{3}\u00a0cm</b> at {4})', iBaixa: ' and dropped at {0}', iPuja: ' and risen at {0}',
        pujaN: 'snow depth has risen by {0}', baixaN: 'snow depth has dropped by {0}', cmA: '<b>{0}\u00a0cm</b> at {1}',
        aPuja: 'avalanche danger has risen to {0}', aBaixa: 'avalanche danger has dropped to {0}', aNou: 'the avalanche bulletin now gives a level: {0}', gA: '<b>{0} ({1})</b> in {2}', gTot: '<b>{0} ({1})</b> across the Catalan Pyrenees', gZ: '<b>{0} ({1})</b>',
        res: 'No notable changes since yesterday: {0}.', rImg: 'no new satellite image', rGruix: 'no station up or down by {0}\u00a0cm or more', rGrau: 'the same highest avalanche danger level', aText: 'the avalanche bulletin has changed in {0}, with the same highest level', aTextZ: 'the avalanche bulletin has changed, with the same highest level' },
      nadalCurt: 'At Christmas since 2000, snow has covered on average <b>{0}&nbsp;%</b> of the Catalan Pyrenees (MODIS, context). Most: {1} ({2}&nbsp;%); least: {3} ({4}&nbsp;%).' }
  };
  var L = T[LANG] || T.ca;
  // «de l'1 de gener» i «l'11 %», no «del 1» ni «el 11 %». La mateixa regla que window.elsDies (comu.js), que aquí encara pot no haver arribat: aquest fitxer és async
  function dies11(t) {
    return LANG !== 'ca' ? t : t.replace(/(^|[^\wÀ-ÿ])([Dd]e|[Aa]|[Ee])l ((?:<b>)?)(11?)(?![.,]?\d|[\wÀ-ÿ])/g, function (m, p, a, b, n) {
      return p + (a === 'E' ? 'L\'' : a === 'e' ? 'l\'' : a + ' l\'') + b + n; });
  }
  function f(t) { var a = arguments; t = t.replace(/\{(\d)\}/g, function (m, k) { return a[Number(k) + 1]; }); return dies11(t); }

  function $(id) { return document.getElementById(id); }
  // Mes abreujat: en català, les mateixes abreviatures que la resta del web (comu.js MESOS_CURTS: «febr.», «març», «maig»)
  var MESOS_C = ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'];
  function mesCurt(d) { var m = L.mesos[d.getMonth()]; return LANG === 'ca' ? MESOS_C[d.getMonth()] : LANG === 'en' ? m.slice(0, 3) : m.replace(/^de /, '').slice(0, 3) + '.'; }
  // Un formatador per idioma i decimals, desat a la mateixa funció (crear-ne un per xifra era lent al mòbil; mateix text)
  function nf(x) { var k = L.loc, f = (nf.c || (nf.c = {}))[k] || (nf.c[k] = new Intl.NumberFormat(L.loc, { maximumFractionDigits: 0 })); return f.format(Number(x)); }
  function arrod(v, p) { return Math.round(v / (p || 50)) * (p || 50); }
  function json(u) { return fetch(u).then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); }); }
  function norm(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, ''); }
  function llista(v) { return v.length < 2 ? v.join('') : v.slice(0, -1).join(', ') + L.i + v[v.length - 1]; }
  function nomCurt(z) { return LANG === 'ca' ? z[3] : (LANG === 'es' && z[4] === 'Aran' ? 'Arán' : LANG === 'es' && z[4] === 'Prepirineu' ? 'Prepirineo' : LANG === 'en' && z[4] === 'Prepirineu' ? 'Pre-Pyrenees' : z[4]); }
  // Tessel·la: xifra grossa + una línia curta. La frase sencera (la d'abans) queda a data-veu per a «Escolta-ho» i com a títol.
  function tessel(id, valor, sub, frase) {
    if (LANG === 'ca') { sub = sub.replace(/ a el /g, ' al '); frase = frase.replace(/ a el /g, ' al '); }   // «al Port del Comte», «al Prepirineu»
    var el = $(id); if (!el) { return; }
    el.querySelector('.rd-v').innerHTML = valor; el.querySelector('.rd-s').innerHTML = sub;
    var net = document.createElement('div'); net.innerHTML = frase;
    [].forEach.call(net.querySelectorAll('a, .rd-zones'), function (x) { if (/→/.test(x.textContent) || x.classList.contains('rd-zones')) { x.remove(); } });
    el.setAttribute('data-veu', dies11(net.textContent.replace(/\s+/g, ' ').trim()));
    // La cota de neu ja és a la targeta de just a sota («Cota de neu (50 %)»): aquí no es repeteix; la frase es manté per a «Escolta-ho»
    el.setAttribute('translate', 'no'); el.hidden = id === 'rd-cota'; el.classList.remove('esq-k');
    equilibra();
  }
  // Al mòbil (2 columnes), si queda un nombre senar de rajoles, l'última ocupa tota la fila (estil.css .rd-k.ample)
  function equilibra() {
    var v = [].filter.call(document.querySelectorAll('.rd-graella > .rd-k'), function (k) { return !k.hidden; });
    v.forEach(function (k, i) { k.classList.toggle('ample', i === v.length - 1 && v.length % 2 === 1); });
  }
  // Mentre arriben el perill d'allaus i la previsió, les seves rajoles es veuen amb un esquelet (no salta el bloc).
  // Si el butlletí tarda, la rajola porta a l'ICGC, i si arriba més tard hi surt el grau: abans desapareixia i tornava a sortir.
  function esquelets() {
    // (les rajoles ja surten en esquelet a l'HTML, class esq-k, des d'abans d'arribar actual.json)
    setTimeout(function () { var el = $('rd-allaus'); if (el && el.classList.contains('esq-k')) { senseButlleti(); } }, 12000);
  }
  function linia(id, html) { var el = $(id); if (el) { var t = el.querySelector('.rd-t'); t.innerHTML = html; t.setAttribute('translate', 'no'); el.hidden = false; } }

  // ---------- La zona triada al selector de la portada ----------
  // Totes les rajoles parlen de la mateixa zona que el mapa i les targetes. El rècord és de tota l'àrea: amb una zona triada s'amaga.
  // index.html avisa cada cop que es pinta (esdeveniment «zona-triada»); les dades de la xarxa no es tornen a demanar.
  var TOTA = "Tota l'àrea", zona = TOTA, dades = {}, titol = null;
  function posaTitol() {
    var h = document.querySelector('#resposta-dia .rd-cap h3'), s = $('sel-zona'); if (!h) { return; }
    if (titol == null) { titol = h.textContent; }
    if (zona === TOTA) { h.textContent = titol; return; }
    var nom = s && s.selectedIndex >= 0 ? s.options[s.selectedIndex].textContent : zona;
    if (window.tradueix) { nom = window.tradueix(nom); }   // amb la zona a l'adreça, l'opció encara pot ser en català
    h.textContent = titol.split(/\s/)[0] + ' · ' + nom; h.setAttribute('translate', 'no');
  }
  // El bloc només porta dades d'avui (estacions, butlletí i previsió): la data és la d'avui. La de la imatge és al quadre del satèl·lit
  function posaDia() {
    var q = $('rd-quan'), p = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' }).split('-'); if (!q) { return; }
    q.textContent = Number(p[2]) + ' ' + L.mesos[Number(p[1]) - 1]; q.setAttribute('translate', 'no');
  }
  function mostraRecord() { var el = $('rd-record'); if (el) { el.hidden = !dades.record || zona !== TOTA; } }
  function canviaZona(z) {
    revisaGruix();
    if (!z || z === zona) { pintaAhir(); return; }   // la portada s'ha tornat a pintar: la comparació amb la imatge d'abans ja pot ser-hi
    zona = z; posaTitol(); pintaAhir();
    if (dades.actual) { cota(dades.actual); }
    if (dades.gruix) { pintaGruix(); }
    if (dades.canvis) { pintaDesDe(); }
    if (dades.bpa) { pintaAllaus(); }
    mostraRecord();
  }
  document.addEventListener('zona-triada', function (e) { canviaZona(e.detail); });

  // ---------- 1. Cota de neu ----------
  // Una zona amb una imatge més nova que la de tota l'àrea porta la seva (index.html vistaZona, actual.est)
  function vista(a) { return window.vistaZona ? window.vistaZona(a, zona) : a; }
  function cota(a) {
    a = vista(a);
    var z = a.zones && a.zones[zona]; if (!z) { return; }
    var ajust = z.r2 == null || z.r2 >= 0.7, zCota = ajust ? z.cota : null;   // amb un ajust dolent no es dona cap cota
    var o = z.orient || {}, c = function (k) { return ajust && o[k] && o[k].cota != null ? o[k].cota : null; };
    var n = c('N'), s = c('S'), eo = [c('E'), c('O')].filter(function (v) { return v != null; });
    var mig = eo.length ? eo.reduce(function (p, q) { return p + q; }, 0) / eo.length : null;
    var parts = [];
    if (n != null) { parts.push(f(L.obagues, nf(arrod(n)))); }
    if (mig != null) { parts.push(f(L.eo, nf(arrod(mig)))); }
    var dies = Math.round((Date.now() - new Date(a.data + 'T12:00:00').getTime()) / 86400000);
    var d = new Date(a.data + 'T12:00:00'), quan = LANG === 'en' ? d.getDate() + ' ' + L.mesos[d.getMonth()] : d.getDate() + ' ' + L.mesos[d.getMonth()];
    var t;
    // Les mateixes regles que la targeta: amb menys del 2 % nevat no hi ha cota; «< 1000 m» vol dir neu fins a baix de tot
    var poca = z.pct_nevat != null && z.pct_nevat < 2, baix = !poca && /^</.test(z.cota_text || '');
    if (poca) { t = zona === TOTA ? L.cap : L.capZ; }
    else if (baix) { t = f(L.baix, nf(1000)); }
    else if (!parts.length && zCota == null) { t = L.clapes; }
    else if (!parts.length) { t = f(L.comencaTot, nf(arrod(z.cota))); }
    else { t = f(L.comenca, llista(parts)) + (s != null ? f(L.solana, nf(arrod(s))) : L.solanaPoca); }
    var K = L.k, mes = mesCurt(d);
    var dLoc = window.diesDes ? window.diesDes(a.data) : Math.max(0, dies);
    posaDia();
    var etC = document.querySelector('#rd-cota .rd-et');
    if (etC) { var vd = etC.querySelector('.quan-img-d'); if (!vd) { vd = document.createElement('span'); vd.className = 'quan-img quan-img-d'; vd.setAttribute('translate', 'no'); etC.appendChild(vd); }
      vd.textContent = dLoc === 0 ? '' : '\u00a0· ' + d.getDate() + ' ' + mes; }
    var v, sub;
    // La xifra grossa és la cota de neu del 50 % de tota l'àrea, la mateixa de la targeta «Cota de neu (50 %)» de sota
    // (mateixa regla: almenys un 2 % nevat i ajust amb R² ≥ 0,7; per sobre de 3.100 m, «> 3.100 m»);
    // les obagues, on la neu baixa més, van al detall
    var c50 = z.cota != null && z.pct_nevat != null && z.pct_nevat >= 2 && (z.r2 == null || z.r2 >= 0.7) ? z.cota : null;
    if (poca) { v = K.capV; sub = ''; }
    else if (baix) { v = '< ' + nf(1000) + '\u00a0m'; sub = ''; }
    else if (c50 != null) {
      v = (c50 > 3100 ? '> ' + nf(3100) : nf(c50)) + '\u00a0m';
      sub = n != null && n < c50 ? f(K.obN, nf(n)) : '';
    }
    else if (!parts.length && zCota == null) { v = K.capV; sub = ''; }
    else if (!parts.length) { v = nf(arrod(z.cota)) + '\u00a0m'; sub = K.totOr; }
    else {
      // La xifra grossa és la mateixa que la N de la targeta «Cota de neu per orientació» (una sola veritat);
      // l'E-O és una mitjana i va arrodonida
      v = (n != null ? nf(n) : nf(arrod(mig))) + '\u00a0m';
      // Detall per orientació: a la targeta «Cota de neu per orientació» de just a sota
      sub = n != null ? K.obagues + (mig != null ? ' · ' + f(K.eo, nf(arrod(mig))) : '') : K.eo.replace(' {0}\u00a0m', '');
    }
    pintaZones();
    tessel('rd-cota', v, sub, t + ' ' + f(L.imatge, quan) + (dies > 1 ? f(L.fa, dies) : dies === 1 ? L.ahir : L.avui) + '.');
  }

  // ---------- 1b. Des de la imatge: què ha canviat el gruix a les estacions XEMA (Meteocat) ----------
  // La xifra del satèl·lit és de l'última imatge clara; si té 2 dies o més, es diu com ha anat el gruix mesurat
  // des d'aleshores a les estacions automàtiques de 1.400 m o més (variable 38, lectures filtrades amb netejaGruix).
  var SOCRATA = 'https://analisi.transparenciacatalunya.cat/resource/', ALT_XEMA = 1400, LAT_XEMA = 42, LLINDAR = 5;   // només el Pirineu i el Prepirineu, com al mapa (xema-mapa.js): el Montseny queda fora
  function socrata(t, p) { return window.insisteix(SOCRATA + t + '.json?' + Object.keys(p).map(function (k) { return k + '=' + encodeURIComponent(p[k]); }).join('&')); }
  // Amb un comu.js d'abans (pestanya oberta mentre es publicava) la funció no hi és: és un error com qualsevol altre, no una pàgina a mitges
  function lectures(desde) { return window.lecturesGruix ? window.lecturesGruix(desde) : Promise.reject(new Error('comu.js antic')); }
  // L'edat de les lectures mana també quan no hi ha xarxa o quan es reprèn una pestanya.
  // El canvi d'ahir admet 6 h; el gruix i el canvi des de la imatge, 12 h.
  var caducaGruix;
  function programaCaducitat() {
    clearTimeout(caducaGruix);
    var fi = Infinity;
    ['gruix', 'canvis', 'gruix24'].forEach(function (k) {
      (dades[k] || []).forEach(function (q) { fi = Math.min(fi, q.x + (k === 'gruix24' ? 6 : 12) * HORA); });
    });
    Object.keys(dades.seques || {}).forEach(function (z) { fi = Math.min(fi, dades.seques[z] + 12 * HORA); });
    if (isFinite(fi)) { caducaGruix = setTimeout(revisaGruix, Math.max(1, fi - Date.now() + 1)); }
  }
  function revisaGruix() {
    if (!dades.gruix) { return; }
    var ara = Date.now(), canvi = false;
    ['gruix', 'canvis', 'gruix24'].forEach(function (k) {
      if (!dades[k]) { return; }
      var v = dades[k].filter(function (q) { return ara - q.x <= (k === 'gruix24' ? 6 : 12) * HORA; });
      if (v.length !== dades[k].length) { dades[k] = v; canvi = true; }
    });
    Object.keys(dades.seques || {}).forEach(function (z) {
      if (ara - dades.seques[z] > 12 * HORA) { delete dades.seques[z]; canvi = true; }
    });
    programaCaducitat();
    if (!canvi) { return; }
    dades.senseGruix = !dades.gruix.length;
    posaDia(); pintaGruix(); pintaZones(); pintaAhir();
    if (dades.canvis) { pintaDesDe(); }
  }
  // Dos passos, perquè la font té estones lentes: primer el gruix d'ara i d'ahir (lectures dels últims dies) i, quan arriben les
  // d'abans, el canvi des de la imatge
  function desDe(a, reintent) {   // si la XEMA falla, es torna a provar un sol cop
    var ini = new Date(a.data + 'T11:00:00Z'), dies = (Date.now() - ini.getTime()) / 86400000;
    if (!window.netejaGruix) { return; }
    revisaGruix();
    // Amb la imatge d'ahir o d'avui (o massa vella) no es diu què ha canviat des de la imatge, però sí des d'ahir (1c)
    var nomesAhir = dies < 1.5 || dies > 20;
    if (nomesAhir) { senseCanvi(); }
    if (!nomesAhir) { lectures(ini.getTime()).catch(function () {}); }   // totes alhora
    lectures(Date.now() - 96 * HORA).then(function (r) {
      var per = perEstacio(r), codis = Object.keys(per);
      if (!codis.length) { throw new Error('buit'); }
      return Promise.all([zonesMapa(), socrata('yqwd-vj5e', { $select: 'codi_estacio, nom_estacio, altitud, latitud, longitud', $where: "codi_estacio in ('" + codis.join("','") + "')", $limit: 500 })]).then(function (res) {
        var gj = res[0], est = res[1].filter(function (e) { return window.altXema(e.altitud) >= ALT_XEMA && Number(e.latitud) >= LAT_XEMA; });
        dades.zonesOk = !!gj;
        dades.gruix24 = est.map(function (e) {
          var c = canvi24(per[e.codi_estacio] || [], Date.now());
          return c && { x: c.x, nom: nomEstacio(e), d: c.d, clar: c.clar, zona: zonaDe(gj, Number(e.latitud), Number(e.longitud)) };
        }).filter(Boolean);
        // El gruix d'ara de cada estació: l'última lectura, com als cercles del mapa (xema-mapa.js); amb més de 12 hores ja no és d'ara
        dades.gruix = est.map(function (e) {
          var u = gruixAra(netejaGruix(per[e.codi_estacio] || []));
          return u && Date.now() - u.x <= 12 * HORA ? { x: u.x, nom: nomEstacio(e), alt: window.altXema(e.altitud), cm: Math.max(0, Math.round(u.y)), zona: zonaDe(gj, Number(e.latitud), Number(e.longitud)) } : null;
        }).filter(Boolean);
        dades.senseGruix = !dades.gruix.length; dades.gruixKo = false; programaCaducitat();
        posaDia(); pintaGruix(); pintaZones();
        pintaAhir();
        if (!nomesAhir) { desDeImatge(a, ini.getTime(), est, gj); }
      });
    }).catch(function (e) {
      revisaGruix();
      if (dades.gruix || reintent || (e && e.message === 'sense resposta')) { return false; }   // després de 25 s insistint, ja es diu
      setTimeout(function () { desDe(a, true); }, 4000); return true;
    }).then(function (espero) {
      if (espero) { return; }   // encara es torna a provar
      espera.gruix = false;
      if (!dades.gruix) {
        dades.senseGruix = dades.gruixKo = true; pintaZones(); tessel('rd-gruix', '–', L.k.noResp, L.k.noResp); senseCanvi();
        if (represes++ < 3) { setTimeout(function () { desDe(a, true); }, reintent ? 40000 : 4000); }   // com els cercles del mapa (xema-mapa.js)
      }
      pintaAhir();
    });
  }
  // «Canvi de gruix» té el lloc guardat des del començament, perquè el quadre no salti quan arriba; si no n'hi haurà, es treu
  var represes = 0;
  function senseCanvi() { var el = $('rd-desde'); if (el && el.classList.contains('esq-k')) { el.hidden = true; equilibra(); } }
  function perEstacio(files) {
    var per = {};
    files.forEach(function (l) { (per[l.codi_estacio] = per[l.codi_estacio] || []).push({ x: new Date(l.data_lectura.replace(/\.\d+$/, '') + 'Z').getTime(), y: Number(l.valor_lectura), v: l.codi_estat === 'V' }); });
    return per;
  }
  function desDeImatge(a, ini, est, gj, reintent) {
    lectures(ini).then(function (r) {
      var per = perEstacio(r), canvis = [];
      dades.seques = {};
      // Les zones de l'est, des de la seva imatge. Amb una de fa menys de 36 hores no es diu res
      var zEst = a.est && a.est.zones, iniE = zEst && new Date(a.est.data + 'T11:00:00Z').getTime();
      dades.estNova = !!zEst && Date.now() - iniE < 1.5 * 86400000;
      est.forEach(function (e) {
        var s = netejaGruix(per[e.codi_estacio] || []);
        if (s.length < 4 || s[0].x - ini > 12 * HORA || Date.now() - s[s.length - 1].x > 12 * HORA) { return; }
        var p0 = s[0].y, p1 = s[s.length - 1].y;
        var zE = zonaDe(gj, Number(e.latitud), Number(e.longitud));
        if (p0 < 1 && p1 < 1) { dades.seques[zE] = Math.max(dades.seques[zE] || 0, s[s.length - 1].x); return; }   // sense neu ni abans ni ara: no compta a la mediana, però l'estació funciona
        var pE = zEst && zEst[zE] ? s.filter(function (q) { return q.x >= iniE; })[0] : null;
        canvis.push({ x: s[s.length - 1].x, nom: nomEstacio(e), d: Math.round(p1 - p0), dEst: pE && pE.x - iniE < 12 * HORA ? Math.round(p1 - pE.y) : null, zona: zE });
      });
      dades.canvis = canvis; programaCaducitat(); pintaDesDe();
    }).catch(function () { senseCanvi(); if (!reintent) { setTimeout(function () { desDeImatge(a, ini, est, gj, true); }, 4000); } });   // sense les lectures del dia de la imatge no hi ha rajola del canvi (si arriben a la segona, torna); el gruix d'ara ja hi és
  }
  function nomEstacio(e) { return String(e.nom_estacio).replace(/\s*\([\d.]+ m\)/, ''); }
  // Zones nivoclimàtiques (les mateixes del mapa), per saber de quina és cada estació
  var gjZones = null;
  function zonesMapa() { return gjZones || (gjZones = json('dades/zones.geojson').catch(function () { gjZones = null; return null; })); }
  function zonaDe(gj, lat, lon) {
    var r = null;
    ((gj && gj.features) || []).forEach(function (ft) {
      var g = ft.geometry;
      (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).forEach(function (pol) {
        for (var a = pol[0], dins = false, i = 0, j = a.length - 1; i < a.length; j = i++) {
          if ((a[i][1] > lat) !== (a[j][1] > lat) && lon < (a[j][0] - a[i][0]) * (lat - a[i][1]) / (a[j][1] - a[i][1]) + a[i][0]) { dins = !dins; }
        }
        if (dins) { r = ft.properties.nom; }
      });
    });
    return r;
  }
  // Rajola «Gruix ara»: la mediana de les estacions, i de quant a quant va. En una zona amb una o dues, la lectura de cadascuna
  function pintaGruix() {
    var tota = zona === TOTA, v = dades.gruix.filter(function (g) { return tota || g.zona === zona; }), K = L.k, el = $('rd-gruix');
    var ambAlt = function (g) { return g.nom + ' (' + nf(g.alt) + '\u00a0m)'; }, alts = v.map(function (g) { return g.alt; });   // de quines altituds surt: no és el gruix de tot el Pirineu
    if (!el) { return; }
    if (dades.senseGruix) { tessel('rd-gruix', '–', L.za.antic, L.za.antic); return; }
    if ((!tota && !dades.zonesOk) || (tota && v.length < 3)) { el.hidden = true; equilibra(); return; }
    var cm = v.map(function (g) { return g.cm; }).sort(function (p, q) { return p - q; }), n = cm.length, val, sub;
    if (!n) { val = K.capEst; sub = K.capEstS; }
    else if (n < 3) { val = v.map(function (g) { return nf(g.cm); }).join(' / ') + '\u00a0cm'; sub = n === 1 ? f(K.gUna, ambAlt(v[0])) : f(K.gDues, ambAlt(v[0]), ambAlt(v[1])); }
    else { val = nf(n % 2 ? cm[(n - 1) / 2] : (cm[n / 2 - 1] + cm[n / 2]) / 2) + '\u00a0cm'; sub = f(K.gMed, n, nf(cm[0]), nf(cm[n - 1]), nf(Math.min.apply(null, alts)), nf(Math.max.apply(null, alts))); }
    tessel('rd-gruix', val, sub, f(K.gVeu, val, sub) + '. ' + L.xema + '.');
  }

  // ---------- Zona per zona ----------
  // Una fila per zona, d'oest a est: què hi va veure el satèl·lit i quin dia (una zona de l'est pot tenir una imatge més nova que
  // el total: vistaZona) i entre quant i quant va ara el gruix a les seves estacions. Tocar una zona la tria a tota la pàgina.
  function pintaZones() {
    var c = $('zones-avui'), a = dades.actual, Z = L.za; if (!c || !a || !a.zones || !a.zones[TOTA]) { return; }
    var esc = function (s) { return String(s).replace(/[&<>"]/g, function (x) { return '&#' + x.charCodeAt(0) + ';'; }); };
    var curta = function (iso) { var d = new Date(iso + 'T12:00:00'); return d.getDate() + ' ' + mesCurt(d); };
    var hiHaGruix = dades.gruix && dades.zonesOk, ambGruix = !dades.senseGruix && !(dades.gruix && !dades.zonesOk);
    var files = (zona === TOTA ? [] : [[TOTA]]).concat(ZONES).map(function (z) {
      var id = z[0], v = window.vistaZona ? window.vistaZona(a, id) : a, x = v.zones[id]; if (!x || x.neu_est_ha == null) { return ''; }
      var ocult = x.pct_sense_dades > 50, nova = v.data !== a.data;
      var nom = id === TOTA ? Z.tot : /^Vessant/.test(id) ? Z.nord : LANG === 'ca' ? z[4] : nomCurt(z);
      var visible = 100 - x.pct_sense_dades;
      var parcial = visible <= 0 ? Z.ocult : f(Z.visible, (visible < 1 ? '&lt; 1' : visible >= 49.5 ? '&lt; 50' : nf(visible)) + '\u00a0%');
      var pct = ocult ? parcial : ((window.pctPetit && window.pctPetit(x.pct_nevat, x.neu_est_ha, 0.1)) || x.pct_nevat.toLocaleString(L.loc)) + '\u00a0%';
      var km = ocult ? '–' : (x.neu_est_ha > 0 && x.neu_est_ha < 100 ? '< 1' : nf(x.neu_est_ha / 100)) + '\u00a0km²', g = '', gs = '';
      if (ambGruix) {
        var cm = hiHaGruix ? dades.gruix.filter(function (q) { return id === TOTA || q.zona === id; }).map(function (q) { return q.cm; }).sort(function (p, q) { return p - q; }) : null, n = cm && cm.length;
        g = !cm ? '…' : !n ? '–' : (cm[0] === cm[n - 1] ? nf(cm[0]) : nf(cm[0]) + '–' + nf(cm[n - 1])) + '\u00a0cm';
        gs = !cm ? '' : !n ? Z.cap : n === 1 ? Z.una : f(Z.est, n);
      }
      var dia = '<span' + (nova ? ' class="za-nova"' : '') + '>' + curta(v.data) + '</span>';
      return '<tr' + (id === zona ? ' aria-current="true"' : '') + '><th scope="row"><button type="button" class="za-zona" data-z="' + esc(id) + '">' + esc(nom) + '</button><span class="za-s">' + dia + ' · ' + km + '</span></th>' +
        '<td class="za-ampla">' + dia + '</td><td class="za-ampla">' + km + '</td>' +
        '<td class="za-barra za-ampla" aria-hidden="true"><i><i style="--p:' + (ocult ? 0 : Math.min(100, x.pct_nevat)) + '%"></i></i></td><td><b>' + pct + '</b></td>' +
        (ambGruix ? '<td><b>' + g + '</b> <span class="za-n">' + gs + '</span></td>' : '') + '</tr>';
    }).join('');
    // Les estacions de les zones han de sumar les del total: la que és fora de totes (Molló - Fabert) es diu
    var fora = hiHaGruix ? dades.gruix.filter(function (q) { return !q.zona; }).map(function (q) { return esc(q.nom); }) : [];
    var est = a.est && a.est.data, dl = function (iso) { var d = new Date(iso + 'T12:00:00'); return Z.de(d.getDate() + ' ' + L.mesos[d.getMonth()], d.getDate()); };
    var focus = document.activeElement && document.activeElement.classList.contains('za-zona') && c.contains(document.activeElement) ? document.activeElement.getAttribute('data-z') : null;
    // Al mòbil surt plegada, perquè la portada no s'allargui; un cop oberta (o plegada) a mà, es queda així en repintar-la
    var pl = c.querySelector('details'), obert = pl ? pl.open : !window.matchMedia('(max-width: 700px)').matches;
    c.innerHTML = '<details' + (obert ? ' open' : '') + '><summary><h3>' + Z.tit + '</h3><span class="za-que">' + Z.que + '</span></summary><table class="za-taula" aria-label="' + esc(Z.legenda) + '"><thead><tr><th scope="col">' + Z.zona + '</th><th scope="col" class="za-ampla">' + Z.img + '</th><th scope="col" class="za-ampla">' + Z.km + '</th><td class="za-barra za-ampla"></td><th scope="col">' + Z.pct + '</th>' +
      (ambGruix ? '<th scope="col">' + Z.gruix + '</th>' : '') + '</tr></thead><tbody>' + files + '</tbody></table><p class="za-nota">' + ((ambGruix ? f(Z.nota, nf(ALT_XEMA)) : dades.gruixKo ? Z.ko : '') + (fora.length ? f(Z.fora[fora.length > 1 ? 1 : 0], llista(fora)) : '') + (est ? f(Z.notaEst, dl(a.data), dl(est)) : '')).trim() + '</p></details>';
    c.hidden = false;
    if (focus) { [].forEach.call(c.querySelectorAll('.za-zona'), function (b) { if (b.getAttribute('data-z') === focus) { b.focus({ preventScroll: true }); } }); }
    if (!c.dataset.fet) {
      c.dataset.fet = '1';
      c.addEventListener('click', function (e) {
        var fila = e.target.closest('tbody tr'), b = fila && fila.querySelector('.za-zona'), s = $('sel-zona'); if (!b || !s) { return; }
        s.value = b.getAttribute('data-z'); s.dispatchEvent(new Event('change', { bubbles: true }));
        var dalt = document.querySelector('.dues-fonts'), quiet = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (dalt) { dalt.scrollIntoView({ behavior: quiet ? 'auto' : 'smooth', block: 'start' }); }   // les xifres de la zona, a la vista
      });
    }
  }
  function pintaDesDe() {
    var a = vista(dades.actual), canvis = dades.canvis.filter(function (c) { return zona === TOTA || c.zona === zona; });
    if (a !== dades.actual) {
      if (dades.estNova) { $('rd-desde').hidden = true; if ($('rd-desfas')) { $('rd-desfas').hidden = true; } equilibra(); return; }
      canvis = canvis.filter(function (c) { return c.dEst != null; }).map(function (c) { return { nom: c.nom, d: c.dEst, zona: c.zona }; });
    }
    if ($('rd-desfas')) { $('rd-desfas').hidden = true; }
    if (zona !== TOTA && !dades.zonesOk) { $('rd-desde').hidden = true; equilibra(); return; }   // no se sap de quina zona és cada estació
    if (zona === TOTA && canvis.length < 3) { $('rd-desde').hidden = true; equilibra(); return; }
    var d = new Date(a.data + 'T12:00:00'), quan = d.getDate() + ' ' + L.mesos[d.getMonth()];
    var up = canvis.filter(function (c) { return c.d >= LLINDAR; }), dn = canvis.filter(function (c) { return c.d <= -LLINDAR; });
    var max = function (v, sgn) { return v.reduce(function (m, c) { return !m || sgn * c.d > sgn * m.d ? c : m; }, null); };
    var t, v, sub, K = L.k, des = f(K.des, d.getDate() + ' ' + mesCurt(d));
    // En una zona hi ha poques estacions: amb una o dues no es fa cap mediana, es dona el canvi de cadascuna pel seu nom
    if (canvis.length < 3) {
      var cmZ = function (x) { return (x > 0 ? '+' : x < 0 ? '−' : '') + nf(Math.abs(x)) + '\u00a0cm'; }, dz = d.getDate() + ' ' + mesCurt(d);
      if (!canvis.length && !dades.seques[zona] && dades.gruix) { $('rd-desde').hidden = true; equilibra(); return; }   // sense cap estació: ja ho diu «Gruix ara»
      if (!canvis.length) { var sec = dades.seques[zona], sS = sec ? f(K.secS, dz) : K.capEstS; tessel('rd-desde', sec ? K.sec : K.capEst, sS, (sec ? K.sec + ' ' : '') + sS + '.'); return; }
      tessel('rd-desde', canvis.length === 1 ? (Math.abs(canvis[0].d) >= LLINDAR ? cmZ(canvis[0].d) : K.igualV) : cmZ(canvis[0].d) + ' / ' + cmZ(canvis[1].d),
        canvis.length === 1 ? f(canvis[0].d && Math.abs(canvis[0].d) < LLINDAR ? K.unaCm : K.una, canvis[0].nom, dz, cmZ(canvis[0].d)) : f(K.dues, canvis[0].nom, canvis[1].nom, dz),
        f(L.desde, quan, '§').replace(/ §$/, ': ' + canvis.map(function (c) { return c.nom + ', ' + cmZ(c.d); }).join('; ')) + '. ' + L.xema + '.');
      return;
    }
    // La xifra grossa és la mediana de les estacions (el valor representatiu), no l'estació que més ha canviat;
    // el màxim i el període van a la línia de sota
    var ord = canvis.map(function (c) { return c.d; }).sort(function (p, q) { return p - q; }), nn = ord.length;
    var med = nn % 2 ? ord[(nn - 1) / 2] : Math.round((ord[nn / 2 - 1] + ord[nn / 2]) / 2);
    var cm = function (x) { return (x > 0 ? '+' : x < 0 ? '−' : '') + nf(Math.abs(x)) + '\u00a0cm'; };
    var dCurt = d.getDate() + ' ' + mesCurt(d);
    if (up.length && up.length >= dn.length) { var m = max(up, 1); t = f(L.puja, up.length, canvis.length, nf(m.d), m.nom); v = Math.abs(med) >= LLINDAR ? cm(med) : K.igualV; sub = f(K.med, nn, dCurt, cm(m.d), m.nom); }
    else if (dn.length) { var n = max(dn, -1); t = f(L.baixa2, dn.length, canvis.length, nf(-n.d), n.nom); v = Math.abs(med) >= LLINDAR ? cm(med) : K.igualV; sub = f(K.med, nn, dCurt, cm(n.d), n.nom); }
    else { t = f(L.igual, canvis.length); v = K.igualV; sub = f(K.igual, canvis.length); }
    tessel('rd-desde', v, sub, f(L.desde, quan, t) + '. ' + L.xema + '.');
    // Si des de la imatge ha nevat a la majoria d'estacions, la xifra del satèl·lit pot haver quedat curta: es diu, sense estimar res
    // A tot el Pirineu, només amb les estacions de les zones que encara tenen aquella imatge: a l'est el mapa ja ensenya la nova
    var est = zona === TOTA && a.est && a.est.zones;
    if (est) {
      if (!dades.zonesOk) { return; }
      canvis = canvis.filter(function (c) { return c.zona && !est[c.zona]; }); up = canvis.filter(function (c) { return c.d >= LLINDAR; });
      med = canvis.map(function (c) { return c.d; }).sort(function (p, q) { return p - q; })[Math.floor(canvis.length / 2)];
      if (canvis.length < 3) { return; }
    }
    if (up.length * 2 > canvis.length && med >= LLINDAR) { linia('rd-desfas', f(est ? L.avisResta : L.avis, quan, up.length, canvis.length)); }
  }

  // ---------- 1c. Què ha canviat des d'ahir, en una frase ----------
  // Només dades observades i el butlletí oficial, res de previsió:
  //   - imatge nova: la de Sentinel-2 és d'ahir o d'avui; els km² de més o de menys, els de window.canviImatge (index.html),
  //     els mateixos del detall plegat del resum;
  //   - gruix: estacions XEMA que han canviat 5 cm o més en 24 hores (canvi24). Per a tot el Pirineu en calen dues que vagin
  //     en el mateix sentit: una de sola sol ser vent o el sensor;
  //   - allaus: el grau de cada zona (bpa.js, el més alt) del butlletí d'avui contra el d'ahir.
  // «No hi ha canvis destacats» només es diu si s'ha pogut mirar tot i res no ha canviat; si falta una font o hi ha un dubte,
  // es diu el que se sap i, si no se sap res, la frase no surt.
  var HORA = 3600000, FINESTRA_AHIR = 32 * HORA, VAIVE = 40;
  var espera = { gruix: true, bpa: true };
  // Canvi de gruix en 24 hores: {d: cm (última lectura menys la de fa 24 h), clar: si es pot dir}, o null sense prou lectures o
  // sense neu ni ahir ni ara. Un canvi de 5 cm o més és clar si també el fan les medianes de 3 hores (una lectura sola no val) i
  // el sensor no va amunt i avall (VAIVE: cm de vaivé en 12 h descomptant el canvi net, la mateixa regla que xarxes/instagram_xema.js).
  function canvi24(p, ara) {
    var brut = p.filter(function (q) { return q.x >= ara - FINESTRA_AHIR && isFinite(q.y) && q.y <= 400; }), s = netejaGruix(brut), u = s[s.length - 1], a = null;
    if (!u || ara - u.x > 6 * HORA) { return null; }
    var t = u.x - 24 * HORA;
    s.forEach(function (q) { var e = Math.abs(q.x - t); if (e <= HORA && (!a || e < Math.abs(a.x - t))) { a = q; } });
    if (!a || (a.y < 1 && u.y < 1)) { return null; }
    function mediana3h(fi) {
      var v = s.filter(function (q) { return q.x > fi - 3 * HORA && q.x <= fi; }).map(function (q) { return q.y; }).sort(function (m, n) { return m - n; }), n = v.length;
      return n < 2 ? NaN : n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2;
    }
    var d = Math.round(u.y - a.y), dm = mediana3h(u.x) - mediana3h(a.x);
    var y = brut.filter(function (q) { return u.x - q.x <= 12 * HORA; }).map(function (q) { return Math.max(0, q.y); });
    var vaive = y.reduce(function (m, v, i) { return i ? m + Math.abs(v - y[i - 1]) : 0; }, 0) - Math.abs(y[y.length - 1] - y[0]);
    return { x: u.x, d: d, clar: vaive < VAIVE && (Math.abs(d) < LLINDAR || (Math.abs(dm) >= LLINDAR && dm * d > 0)) };
  }
  function ambSigne(v, sgn) { return v.filter(function (c) { return c.clar && c.d * sgn >= LLINDAR; }).sort(function (p, q) { return sgn * (q.d - p.d); }); }
  function llistaA(v, i) { return v.length < 2 ? v.join('') : v.slice(0, -1).join(', ') + i + v[v.length - 1]; }
  // Cada part torna {canvi: text o null, igual: text de «sense canvis» o null}; {} vol dir que no se sap
  function ahirImatge(A) {
    // La imatge que es mira és la de la zona triada; a tot el Pirineu, també la de les zones de l'est si en tenen una de més nova
    var a = vista(dades.actual), e = zona === TOTA && a.est && a.est.data > a.data ? a.est : null;
    var dies = window.diesDes ? window.diesDes((e || a).data) : null, c = window.canviImatge;
    if (dies > 2) { return { igual: A.rImg }; }
    // De fa dos dies: es va poder publicar ahir o abans-d'ahir. Amb la zona tapada pels núvols no es compara
    var data = function (iso) { var d = new Date(iso + 'T12:00:00'); return A.del(d.getDate() + ' ' + L.mesos[d.getMonth()], d.getDate()); };
    if (e && dies != null && dies < 2) { return { canvi: f(A.imgEst, data(e.data)) }; }
    if (dies == null || dies === 2 || !c || c.zona !== zona || c.tapada) { return {}; }
    var t = f(A.img, data(a.data));
    if (c.data) { t += Math.round(Math.abs(c.km)) ? f(c.km > 0 ? A.mes : A.menys, nf(Math.abs(c.km)), data(c.data)) : f(A.imgIgual, data(c.data)); }
    return { canvi: t };
  }
  function ahirGruix(A) {
    var tota = zona === TOTA;
    if (!dades.gruix24 || (!tota && !dades.zonesOk)) { return {}; }
    var v = dades.gruix24.filter(function (c) { return tota || c.zona === zona; }), up = ambSigne(v, 1), dn = ambSigne(v, -1);
    var n = v.filter(function (c) { return c.clar; }).length;
    if (n >= 3 && (up.length >= 2 || dn.length >= 2)) {
      var puja = up.length >= dn.length, m = puja ? up : dn, alt = puja ? dn : up;
      return { canvi: f(puja ? A.puja : A.baixa, LLINDAR, m.length, n, nf(Math.abs(m[0].d)), m[0].nom) + (alt.length ? f(puja ? A.iBaixa : A.iPuja, alt.length) : '') };
    }
    if (!tota && up.length + dn.length) {   // una zona té poques estacions: es diuen pel nom
      return { canvi: [[up, A.pujaN], [dn, A.baixaN]].filter(function (x) { return x[0].length; }).map(function (x) {
        return f(x[1], llistaA(x[0].map(function (c) { return f(A.cmA, nf(Math.abs(c.d)), c.nom); }), A.i)); }).join(A.sep) };
    }
    return n >= (tota ? 3 : 1) && v.every(function (c) { return Math.abs(c.d) < LLINDAR; }) ? { igual: f(A.rGruix, LLINDAR) } : {};
  }
  function ahirAllaus(A) {
    var b = dades.bpaAhir;
    if (!b || b.dia !== Bpa.avui()) { return {}; }   // pàgina oberta des d'ahir: es torna a demanar (allausAhir)
    var zs = b.zones.filter(function (z) { return zona === TOTA || z.id === zona; });
    var grups = function (cond, text) {
      var v = zs.filter(function (z) { return z.ok && cond(z); }), graus = [5, 4, 3, 2, 1].filter(function (g) { return v.some(function (z) { return z.ara === g; }); });
      if (!v.length) { return null; }
      return f(text, llistaA(graus.map(function (g) {
        var q = v.filter(function (z) { return z.ara === g; });
        return f(zona !== TOTA ? A.gZ : q.length === ZONES.length ? A.gTot : A.gA, L.graus[g], g, llistaA(q.map(function (z) { return z.nom; }), A.i));
      }), A.i));
    };
    var t = [grups(function (z) { return z.abans && z.ara > z.abans; }, A.aPuja), grups(function (z) { return z.ara && z.ara < z.abans; }, A.aBaixa),
      grups(function (z) { return z.ara && !z.abans; }, A.aNou)].filter(Boolean);
    var font = ' (<a href="https://bpa.icgc.cat/" target="_blank" rel="noopener">ICGC</a>)';
    if (t.length) { return { canvi: t.join(A.sep) + font }; }
    // El mateix grau màxim, però amb un altre text («per damunt dels 2.200 m» ahir, «a l'extrem nord» avui): no és «el mateix grau»
    var txt = zs.filter(function (z) { return z.ok && z.ara && z.text; });
    if (txt.length) { return { canvi: (zona === TOTA ? f(A.aText, llistaA(txt.map(function (z) { return z.nom; }), A.i)) : A.aTextZ) + font }; }
    return zs.length && zs.every(function (z) { return z.ok && z.ara === z.abans; }) && zs.some(function (z) { return z.ara; }) ? { igual: A.rGrau } : {};
  }
  function pintaAhir() {
    var el = $('rd-ahir'), A = L.ah;
    if (!el || !dades.actual || espera.gruix || espera.bpa) { return; }
    var parts = [ahirImatge(A), ahirGruix(A), ahirAllaus(A)], canvis = parts.map(function (p) { return p.canvi; }).filter(Boolean), t = '';
    if (canvis.length) { t = A.des + canvis.join(A.sep) + '.'; }
    else if (parts.every(function (p) { return p.igual; })) { t = f(A.res, llistaA(parts.map(function (p) { return p.igual; }), A.i)); }
    if (LANG === 'ca') { t = t.replace(/ a el /g, ' al '); } else if (LANG === 'en') { t = t.replace(/ at el /g, ' at '); }
    el.querySelector('.rd-t').innerHTML = t;
    el.classList.remove('esq-l'); el.hidden = !t;
  }
  // El butlletí que valia ahir, zona per zona, al costat del d'avui (l'API en guarda l'arxiu per dies). Un grau que depèn del dia
  // («2 diumenge, 3 per dilluns») no es compara: el més alt podria ser d'un altre dia.
  var PER_DIES = /dilluns|dimarts|dimecres|dijous|divendres|dissabte|diumenge|dem[àa]/i;
  function allausAhir(bAvui) {
    var avui = Bpa.avui(), d = new Date(avui + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - 1);
    var ahir = d.toISOString().slice(0, 10), net = function (q) { return String(q || '').replace(/\W+/g, ' ').trim().toLowerCase(); };
    return json(BPA_API + ahir + ';1').then(function (b) {
      if (bAvui !== dades.butlleti || avui !== Bpa.avui()) { return; }
      b = Bpa.vigents(b, ahir);
      dades.bpaAhir = { dia: avui, zones: ZONES.map(function (z) {
        var x = zonaBpa(bAvui, z), y = zonaBpa(b, z), perDies = [x, y].some(function (q) { return Bpa.partit(q) && PER_DIES.test(q.perill_text || ''); });
        var ara = grauBpa(x), abans = grauBpa(y);
        return { id: z[0], nom: nomCurt(z), ara: ara, abans: abans, text: !!x && !!y && !!x.perill_text && !!y.perill_text && net(x.perill_text) !== net(y.perill_text), ok: ara != null && abans != null && !perDies };
      }) };
    });
  }

  // ---------- 2. Allaus ----------
  // El BPA dona un grau per a cadascuna de les 7 zones nivoclimàtiques (o cap grau, quan hi ha poca neu).
  // Només es diu «a tot el Pirineu» si les 7 zones tenen el mateix grau; si no, es diu el grau més alt i on és,
  // i a sota hi ha una fila amb el grau de cada zona (el mateix que el mapa d'A la muntanya > Allaus).
  function bola(g) { return g ? '<i class="rd-grau" style="background:' + COLORS[g] + (g === 5 ? ';color:#fff' : '') + '">' + g + '</i>' : '<i class="rd-grau rd-g0">–</i>'; }
  function frasePerill(zs) {
    var perGrau = {};
    zs.forEach(function (z) { (perGrau[z.g] = perGrau[z.g] || []).push(z.nom); });   // z.g null: la zona no ve al butlletí o no se'n pot llegir el grau
    var graus = Object.keys(perGrau).map(Number).filter(function (g) { return g > 0; }).sort(function (p, q) { return q - p; });
    var sense = perGrau[0] || [], falta = perGrau['null'] || [];
    if (!graus.length) { return L.noGrau; }
    var max = graus[0];
    if (graus.length === 1 && !sense.length && !falta.length) { return f(L.perill, bola(max), L.graus[max]) + L.tot; }
    // Grups: graus de més a menys i, al final, les zones sense grau. L'últim grup es diu «la resta» si té 3 zones o més.
    var grups = graus.map(function (g) { return { g: g, z: perGrau[g] }; });
    if (sense.length) { grups.push({ g: 0, z: sense }); }
    var on = function (k) { var gr = grups[k]; return (k === grups.length - 1 && gr.z.length >= 3 && !falta.length) ? L.resta : L.a + llista(gr.z); };
    var t = f(graus.length > 1 ? L.finsA : L.perill, bola(max), L.graus[max]) + on(0);
    grups.slice(1).forEach(function (gr, i) {
      t += '; ' + (gr.g ? L.graus[gr.g] + ' (' + gr.g + ')' + on(i + 1) : (on(i + 1) === L.resta ? L.senseResta : f(L.senseA, llista(gr.z))));
    });
    if (falta.length) { t += '; ' + f(L.falta, llista(falta)); }
    return t + '.';
  }
  // bpa.js (grau i vigència del butlletí, compartit amb tot el web): aquest fitxer és async, així que el demana ell mateix
  function ambBpa() {
    if (window.Bpa) { return Promise.resolve(); }
    return new Promise(function (ok, ko) { var sc = document.createElement('script'); sc.src = 'bpa.js?v=5'; sc.onload = ok; sc.onerror = ko; document.head.appendChild(sc); });
  }
  function zonaBpa(b, z) { return b.filter(function (q) { return norm(q.nom_zona).slice(0, 8) === norm(z[0]).slice(0, 8); })[0]; }
  // Una zona que falta, o amb un grau al text que l'API no dona en el camp de sempre, no és «sense grau»: és una dada que falta (null)
  function grauBpa(x) { return !x ? null : Bpa.grau(x) || (/\([1-5]\)/.test(x.perill_text || '') ? null : 0); }
  function allaus() {
    ambBpa().then(function () { return Bpa.segueix(repButlleti, senseButlleti); })
      .catch(senseButlleti).then(function () { espera.bpa = false; pintaAhir(); });
  }
  function repButlleti(b) {
    var zs = ZONES.map(function (z) {
      var x = zonaBpa(b, z);
      return { id: z[0], nom: nomCurt(z), curt: LANG === 'ca' ? z[4] : nomCurt(z), g: grauBpa(x), partit: Bpa.partit(x) };
    });
    var nFalta = zs.filter(function (z) { return z.g == null; }).length;
    if (nFalta && !zs.some(function (z) { return z.g; })) { throw new Error('incomplet'); }   // cap grau llegible: l'enllaç a l'ICGC
    dades.butlleti = b; dades.bpa = zs; pintaAllaus();
    return allausAhir(b).then(pintaAhir).catch(function () {});   // si l'arxiu falla, la rajola d'avui no se'n ressent
  }

  var hrefAllaus = null;
  // e: per què no hi ha butlletí; sense e, encara no ha contestat
  function senseButlleti(e) {
    dades.bpa = dades.bpaAhir = dades.butlleti = null;
    posaDia(); pintaAhir();
    var el = $('rd-allaus'), cad = e && window.Bpa ? Bpa.motiu(e) : ''; if (!el) { return; }
    if (hrefAllaus == null) { hrefAllaus = el.getAttribute('href'); }
    el.href = 'https://bpa.icgc.cat/'; el.target = '_blank'; el.rel = 'noopener';
    tessel('rd-allaus', cad ? L.k.caduc : 'ICGC', cad || L.bpa.replace(/<[^>]+>/g, ''), cad || L.bpa);
  }
  function pintaAllaus() {
    var dia = Bpa.avui();
    if (!dades.butlleti || !dades.butlleti.every(function (z) { return Bpa.vigent(z, dia); })) { senseButlleti(); return; }
    var elA = $('rd-allaus'); if (elA && hrefAllaus == null) { hrefAllaus = elA.getAttribute('href'); }
    if (elA) { elA.removeAttribute('target'); elA.removeAttribute('rel'); }
    var zs = dades.bpa, una = zona === TOTA ? null : zs.filter(function (z) { return z.id === zona; })[0];
    if (elA) { elA.setAttribute('href', una && una.g == null ? 'https://bpa.icgc.cat/' : hrefAllaus); }   // sense dades de la zona, directe a l'ICGC
    if (una) {   // una sola zona: el seu grau, sense la franja de colors de les set
      var KZ = L.k;
      tessel('rd-allaus', una.g ? bola(una.g) + ' ' + L.graus[una.g] : una.g === 0 ? KZ.noGrauV : 'ICGC', una.g ? (una.partit ? KZ.grauP : KZ.grauZ) : una.g === 0 ? KZ.noGrau : KZ.zonaFalta,
        una.g ? f(L.perill, bola(una.g), L.graus[una.g]) + '. ' + (una.partit ? Bpa.varia() : '') : una.g === 0 ? L.noGrau : KZ.zonaFalta + '.');
      return;
    }
    var nFalta = zs.filter(function (z) { return z.g == null; }).length;
    var igual = zs.every(function (z) { return z.g === zs[0].g; });
    // Franja de 7 quadrets (d'oest a est), un per zona, amb el color i el número del grau (el verd de l'1 i el groc del 2 es confonen amb daltonisme): només si les zones no tenen totes el mateix grau
    var fila = igual ? '' : '<span class="rd-franja" aria-hidden="true">' + zs.map(function (z) {
      return '<i title="' + z.curt + ': ' + (z.g ? z.g + ' · ' + L.graus[z.g] : z.g == null ? L.faltaZ : L.senseGrau) + '" style="background:' + (z.g ? COLORS[z.g] : '') + '"' + (z.g ? ' data-g="' + z.g + '"' : ' class="rd-g0"') + '>' + (z.g || (z.g == null ? '?' : '–')) + '</i>';
    }).join('') + '</span>';
    var K = L.k, max = Math.max.apply(null, zs.map(function (z) { return z.g; })), v, sub;
    if (!max) { v = K.noGrauV; sub = K.noGrau; }
    else {
      var aMax = zs.filter(function (z) { return z.g === max; }), altres = zs.filter(function (z) { return z.g && z.g !== max; }), sense0 = zs.some(function (z) { return z.g === 0; });
      v = bola(max) + ' ' + L.graus[max];
      sub = igual ? K.tot : (aMax.length <= 2 ? aMax.map(function (z) { return z.curt; }).join(', ') : f(K.zonesN, aMax.length)) + ' · ' + (nFalta ? (nFalta === 1 ? K.falta1 : f(K.falten, nFalta)) : altres.length ? (sense0 ? K.restaMixt : K.restaMenys) : K.resta);
    }
    tessel('rd-allaus', v, sub + fila, frasePerill(zs) + (zs.some(function (z) { return z.partit; }) ? ' ' + Bpa.varia() : ''));
  }

  // ---------- 3. Previsió: no en fem de pròpia. La rajola enllaça la predicció oficial de muntanya del Meteocat (Meteomuntanya) ----------

  // ---------- 4. Nadal (del 15 de desembre al 6 de gener): quanta neu hi sol haver el dia 25, segons MODIS des del 2000 ----------
  // dades/clima/nadal.json el fa scripts/nadal.py a partir de les sèries de Clima i tendències (sense Earth Engine).
  function nadal() {
    var avui = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' }).slice(5);
    if (!(avui >= '12-15' || avui <= '01-06')) { return; }
    // La mitjana de Nadal és de MODIS: perquè no es compari amb el % de Sentinel-2 del bloc, es dona al costat
    // de l'últim valor MODIS de la temporada (la mateixa sèrie suavitzada de Clima i tendències i de la crònica)
    var ara = new Date(), aT = ara.getMonth() >= 9 ? ara.getFullYear() : ara.getFullYear() - 1;
    var tempM = json('dades/clima/temporada_' + aT + '.json').catch(function () { return null; });
    Promise.all([json('dades/clima/nadal.json'), tempM]).then(function (res) {
      var n = res[0], t = res[1];
      var r = n.resum && n.resum["Tota l'àrea"]; if (!r) { return; }
      var ser = t && t.modis && t.modis.zones && t.modis.zones["Tota l'àrea"] && t.modis.zones["Tota l'àrea"].total, i = ser ? ser.length - 1 : -1;
      // Només un dia que MODIS va veure almenys la meitat del terreny (scripts/clima_neu.py, MIN_CLAR): els altres són interpolats
      var clar = t && t.modis && t.modis.clar;
      while (i >= 0 && (ser[i] == null || (clar && !(clar[i] >= 50)))) { i--; }
      var txt, dm = i >= 0 ? new Date(t.inici + 'T12:00:00') : null;
      if (dm) { dm.setDate(dm.getDate() + i); }
      // Un dia de mitjans de desembre no és el Nadal d'enguany: sense cap dia vist a partir del 22, només la mitjana
      if (dm && dm >= new Date(aT, 11, 22)) {
        var dTxt = dm.getDate() + ' ' + mesCurt(dm);
        txt = f(L.nadalAra, dTxt, nf(ser[i]), nf(r.mitjana), r.max[0], nf(r.max[1]), r.min[0], nf(r.min[1]));
      } else { txt = f(L.nadalCurt, nf(r.mitjana), r.max[0], nf(r.max[1]), r.min[0], nf(r.min[1])); }
      linia('rd-nadal', txt + ' <a href="clima.html">' + L.clima + '</a>');
    }).catch(function () {});
  }

  // ---------- 5. Escolta-ho: el navegador llegeix en veu alta «Avui al Pirineu» (síntesi de veu del sistema, sense cap servei extern) ----------
  function escolta() {
    var acc = document.querySelector('#resposta-dia .rd-accions');
    if (!acc || !('speechSynthesis' in window) || !window.SpeechSynthesisUtterance) { return; }
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'rd-boto rd-escolta'; b.setAttribute('data-b', 'escolta'); b.textContent = L.escoltaT; b.setAttribute('translate', 'no');
    b.addEventListener('click', function () {
      var ss = window.speechSynthesis;
      if (ss.speaking) { ss.cancel(); b.textContent = L.escoltaT; b.setAttribute('data-b', 'escolta'); return; }
      var text = [].map.call(document.querySelectorAll('#resposta-dia #rd-cota[data-veu], #resposta-dia .rd-k:not([hidden]):not(.esq-k), #resposta-dia .rd-l:not([hidden]) .rd-t, #rd-record:not([hidden]) .rd-t'), function (el) {
        // La cota de tot el Pirineu acaba amb la data de la imatge: si a l'est n'hi ha una de més nova, també es llegeix
        var nota = el.id === 'rd-cota' && zona === TOTA && window.notaEst ? window.notaEst(dades.actual) : null;
        if (el.hasAttribute('data-veu')) { return el.getAttribute('data-veu') + (nota ? ' ' + nota.frase : ''); }
        var c = el.cloneNode(true);
        [].forEach.call(c.querySelectorAll('a, .rd-zones'), function (x) { if (/→/.test(x.textContent) || x.classList.contains('rd-zones')) { x.remove(); } });
        return c.textContent.replace(/\s+/g, ' ').trim();
      }).join(' ');
      var u = new SpeechSynthesisUtterance(text);
      u.lang = L.veu; u.rate = 1;
      var v = ss.getVoices().filter(function (x) { return x.lang && x.lang.replace('_', '-').toLowerCase().indexOf(L.veu.slice(0, 2).toLowerCase()) === 0; })[0];
      if (v) { u.voice = v; }
      u.onend = u.onerror = function () { b.textContent = L.escoltaT; b.setAttribute('data-b', 'escolta'); };
      b.textContent = L.aturaT; b.setAttribute('data-b', 'atura');
      ss.speak(u);
    });
    acc.appendChild(b);
  }

  // Rècords: frases ja escrites en ca/es/en per xarxes/records.py, només si són de la mateixa imatge que la portada.
  // Se'n mostren com a màxim dues (Sentinel-2 sempre primer); la font va dins la mateixa frase.
  function records(a) {
    json('dades/records.json').then(function (r) {
      var v = (r && r.imatge === a.data && r.records) || [];
      if (!v.length) { return; }
      var ic = $('rd-record') && $('rd-record').querySelector('.rd-ic');
      if (ic) { ic.textContent = /max|aviat/.test(v[0].id) ? '📈' : '📉'; }
      // El mínim o màxim de Sentinel-2 per a l'època ja el diuen la frase del resum i la insígnia: no es torna a escriure
      linia('rd-record', v.slice(0, 2).map(function (x) { var rep = /^s2_(min|max)$/.test(x.id); return (rep ? '<span class="rd-rep">' : '') + (x.text[LANG] || x.text.ca).replace(/(\d) (km²|%|m\b|cm\b|ha\b)/g, '$1\u00a0$2') + (rep ? '</span>' : ''); }).join(' ') +
        ' <a href="com-funciona.html#glossari-record">' + L.record + '</a>');
      // Si l'únic que diu és el mínim o el màxim de l'època (la frase de dalt ja ho deixa clar), la barra va al detall plegat del resum
      var plec = $('ra-plec'), rec = $('rd-record');
      if (plec && rec && v.slice(0, 2).every(function (x) { return /^s2_(min|max)$/.test(x.id); })) { plec.appendChild(rec); }
      dades.record = true; mostraRecord();
      // Insígnia animada i barra contra el rècord anterior (records.js, només es baixa quan hi ha rècord)
      var s = document.createElement('script');
      s.src = 'records.js?v=5'; s.async = true;
      s.onload = function () { if (window.recordsViu) { window.recordsViu($('rd-record'), v.slice(0, 2), window.notaEst && window.notaEst(a) ? new Date(a.data + 'T12:00:00').getDate() + ' ' + mesCurt(new Date(a.data + 'T12:00:00')) : ''); } };
      document.head.appendChild(s);
    }).catch(function () {});
  }

  // Story d'avui en l'idioma de la pàgina (xarxes/story.py: img/story.jpg, story_es.jpg, story_en.jpg)
  // L'adreça porta la versió de la imatge (dades/story.json, v) i el fitxer baixat, la data de la imatge: així ni la
  // memòria cau ni un fitxer baixat un altre dia amb el mateix nom (el mòbil obre el que ja té) no poden tornar la story anterior.
  function story() {
    var b = $('rd-story');
    if (!b) { return; }
    var img = 'img/story' + (LANG === 'ca' ? '' : '_' + LANG) + '.jpg';
    b.href = img;
    fetch('dades/story.json', { cache: 'reload' }).then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); }).then(function (s) {
      if (!s || !s.v || !s.data) { return; }
      b.href = img + '?v=' + encodeURIComponent(s.v);
      b.setAttribute('download', 'neu-pirineu-story-' + s.data + (LANG === 'ca' ? '' : '-' + LANG) + '.jpg');
    }).catch(function () {});
  }

  function init() {
    if (!$('resposta-dia')) { return; }
    var pre = window.dadesPrecarregades && window.dadesPrecarregades('dades/actual.json');
    var amaga = function () { $('resposta-dia').hidden = true; $('resposta-dia').classList.remove('espera'); if (window.carregaScripts) { window.carregaScripts(); } };
    (pre || json('dades/actual.json')).then(function (a) {
      if (!a || a.exemple) { amaga(); return; }
      $('resposta-dia').hidden = false;
      $('resposta-dia').classList.remove('espera');
      dades.actual = a;
      var sz = $('sel-zona'); if (sz && sz.value && a.zones && a.zones[sz.value]) { zona = sz.value; posaTitol(); }   // adreça amb la zona (#zona=…)
      cota(a);
      esquelets();
      // Un cop dibuixada la línia d'avui, es demanen el mapa i els gràfics de la portada (index.html: carregaScripts)
      if (window.carregaScripts) { requestAnimationFrame(function () { setTimeout(window.carregaScripts, 0); }); }
      // La primera línia surt tan aviat com hi ha les dades; la resta, quan la pàgina ja és llegida
      // (fan servir funcions de comu.js, que es carrega al final).
      despres(function () {
        desDe(a);
        allaus();
        // El gruix es consulta cada 10 min. El BPA té rellotge propi, també sense xarxa.
        if (window.xemaViu) { xemaViu(function () { desDe(a); }); }
        document.addEventListener('visibilitychange', revisaGruix);
        window.addEventListener('pageshow', revisaGruix);
        setTimeout(function () { espera.gruix = espera.bpa = false; pintaAhir(); }, 12000);   // una font que no respon no reté l'altra
        nadal();
        records(a);
        story();
        escolta();
      });
    }).catch(function () { if ($('resposta-dia').classList.contains('espera')) { amaga(); } });
  }
  function despres(fn) {
    // Amb la pàgina llegida («interactive») comu.js (defer) encara pot no haver arribat: sense ell no sortia el canvi de gruix
    if (document.readyState === 'loading' || (document.readyState === 'interactive' && !window.netejaGruix)) { document.addEventListener('DOMContentLoaded', fn); } else { fn(); }
  }
  // S'inclou amb async just després del bloc «Avui al Pirineu»: si el bloc ja hi és, comença de seguida.
  if ($('resposta-dia') && $('rd-cota')) { init(); } else { despres(init); }
})();
