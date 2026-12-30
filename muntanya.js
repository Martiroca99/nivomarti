// A la muntanya: fitxa de neu d'un cim, estació d'esquí, refugi o qualsevol punt del mapa.
// Tot es calcula al navegador: dades/*.json del web (Sentinel-2) + fonts obertes amb CORS
// (XEMA, BPA, Projecte 4 Estacions, Open-Meteo). No cal cap pas nou al workflow.
(function () {
  'use strict';
  function dEl(a, d) { return window.elDia ? window.elDia(a, d) : a + ' ' + d; }      // «l'11 de gener», no «el 11» (comu.js)
  var SOCRATA = 'https://analisi.transparenciacatalunya.cat/resource/';
  var XEMA_ESTACIONS = 'yqwd-vj5e';
  var BPA_API = 'https://bpa.icgc.cat/api/apiext/butlletiglobal?id=512&values=';
  var CAMS = 'https://app.projecte4estacions.com/snapshots/';
  var METEO = 'https://api.open-meteo.com/v1/';
  var ICGC = 'https://geoserveis.icgc.cat/servei/catalunya/mapa-base/wmts/';
  var MESOS = ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'];
  var ORIENT = { N: 'nord', E: 'est', S: 'sud', O: 'oest' };
  var ORDRE = ['total', 'N', 'E', 'S', 'O'];
  var GRAUS = { 1: ['Feble', '#ccff66'], 2: ['Moderat', '#ffff00'], 3: ['Marcat', '#ff9900'], 4: ['Fort', '#ff0000'], 5: ['Molt fort', '#000'] };
  var TIPUS = { cim: '⛰ Cim', estacio: '⛷ Estació d\'esquí', refugi: '⌂ Refugi', punt: '📍 Punt triat al mapa' };

  // Frases de la fitxa que es munten a trossos: el traductor automàtic no les pot traduir senceres
  var LANG = (document.documentElement.lang || 'ca').slice(0, 2);
  var W = {
    ca: { loc: 'ca-ES', or: ORIENT, vessant: 'vessant {0}', orientacio: 'orientació {0}', pla: 'terreny pla', zona: 'zona {0}', ratlla: 'a la ratlla de la zona {0}', fora: 'fora de l\'àmbit · zona més propera: {0}',
      bpaFora: 'Fora de les zones del BPA de l\'ICGC', bpaForaD: 'Aquest lloc queda fora de les zones del butlletí de l\'ICGC i no en donem cap grau. Consulta el butlletí oficial d\'aquell territori:', bpaAltres: ['França', 'o', 'Aragó'],
      senseAlt: 'No s\'ha pogut obtenir l\'altitud d\'aquest punt, i sense altitud no se\'n pot calcular la neu ni la cota.', reintenta: 'Torna-ho a provar', puntEst: 'Xifra del terreny del voltant del punt de l\'estació, no de les pistes. ',
      franja: 'A la zona, el {0}\u00a0% del terreny entre {1} i {2}\u00a0m{3} està nevat', orientat: ' orientat a {0}', local: 'en un radi de 500\u00a0m del punt el satèl·lit hi veu un {0}\u00a0% de neu', localTapat: 'en un radi de 500\u00a0m del punt no se sap: els núvols en tapaven el {0}\u00a0%',
      totTapat: 'Els núvols tapaven el {0}\u00a0% de l\'entorn d\'aquest lloc i el terreny de la mateixa altitud i orientació de la zona: no es pot dir si hi ha neu',
      localI: ', i ', localHi: 'Hi ha neu: ', dubte: ' a la part visible (els núvols en tapaven el {0}\u00a0%)', imatge: '. Imatge Sentinel-2 del {0}', dates: 'del {0}; a les zones de l\'est, del {1}', vessants: 'Vessants {0}', vessantsMin: 'vessants {0}',
      punt: 'Punt {0}', textos: { 'el % nevat no arriba al 50 %': 'el % nevat no arriba al 50 %', 'no es pot ajustar una cota fiable': 'només passa del 50\u00a0% en algunes franges: no es pot calcular una cota fiable', 'dades insuficients': 'dades insuficients' },
      fr: ['Aquest punt queda fora de la zona que analitzem.', 'La majoria del terreny d\'aquesta altitud i orientació està nevat.', 'Hi ha neu, però no és contínua: compta amb trams de roca o herba.', 'Només clapes als racons obacs i a les canals.', 'A aquesta altitud i orientació el terreny és pràcticament pelat.'],
      bosc: 'Un {0}\u00a0% del voltant és bosc dens: sota els arbres hi pot haver neu que el satèl·lit no veu.', frBosc: ['No s\'hi veu neu', 'Gairebé no s\'hi veu neu'],
      cota: { titol: 'Cota de neu i {0} ({1}\u00a0m)', linia: 'Cota de neu', sense: 'Sense cota calculable', baix: 'Neu per sota de 1.000\u00a0m', del: { cim: 'del cim', lloc: 'del lloc' },
        avui: ['Avui la cota de neu és a {0}\u00a0m, {1}\u00a0m per sota {2}.', 'Avui la cota de neu és a {0}\u00a0m, {1}\u00a0m per sobre {2}.', 'Avui la cota de neu és a {0}\u00a0m, pràcticament a l\'altitud {2}.', 'Avui no es pot calcular la cota de neu: la neu no cobreix prou terreny.', 'Avui la neu arriba per sota de 1.000\u00a0m.'],
        dia: ['El {3} la cota de neu era a {0}\u00a0m, {1}\u00a0m per sota {2}.', 'El {3} la cota de neu era a {0}\u00a0m, {1}\u00a0m per sobre {2}.', 'El {3} la cota de neu era a {0}\u00a0m, pràcticament a l\'altitud {2}.', 'El {3} no es podia calcular la cota de neu: la neu no cobria prou terreny.', 'El {3} la neu arribava per sota de 1.000\u00a0m.'],
        peu: 'La franja blava, o un punt per sota de la línia discontínua, marca els dies en què la cota de neu és per sota {0}: a aquesta altitud ja hi ha neu en més de la meitat del terreny.', peuSense: ' Els triangles de dalt són dies sense cota: la neu no cobria la meitat del terreny, o només en algunes franges d\'altitud.' } },
    es: { loc: 'es-ES', or: { N: 'norte', E: 'este', S: 'sur', O: 'oeste' }, vessant: 'vertiente {0}', orientacio: 'orientación {0}', pla: 'terreno llano', zona: 'zona {0}', ratlla: 'en el límite de la zona {0}', fora: 'fuera del ámbito · zona más cercana: {0}',
      bpaFora: 'Fuera de las zonas del BPA del ICGC', bpaForaD: 'Este lugar queda fuera de las zonas del boletín del ICGC y no damos ningún grado. Consulta el boletín oficial de ese territorio:', bpaAltres: ['Francia', 'o', 'Aragón'],
      senseAlt: 'No se ha podido obtener la altitud de este punto, y sin altitud no se puede calcular su nieve ni la cota.', reintenta: 'Vuelve a intentarlo', puntEst: 'Cifra del terreno alrededor del punto de la estación, no de las pistas. ',
      franja: 'En la zona, el {0}\u00a0% del terreno entre {1} y {2}\u00a0m{3} está nevado', orientat: ' orientado al {0}', local: 'en un radio de 500\u00a0m del punto el satélite ve un {0}\u00a0% de nieve', localTapat: 'en un radio de 500\u00a0m del punto no se sabe: las nubes tapaban el {0}\u00a0%',
      totTapat: 'Las nubes tapaban el {0}\u00a0% del entorno de este lugar y el terreno de la misma altitud y orientación de la zona: no se puede decir si hay nieve',
      localI: ', y ', localHi: 'Hay nieve: ', dubte: ' en la parte visible (las nubes tapaban el {0}\u00a0%)', imatge: '. Imagen Sentinel-2 del {0}', dates: 'del {0}; en las zonas del este, del {1}', vessants: 'Vertientes {0}', vessantsMin: 'vertientes {0}',
      punt: 'Punto {0}', textos: { 'el % nevat no arriba al 50 %': 'el % nevado no llega al 50\u00a0%', 'no es pot ajustar una cota fiable': 'solo pasa del 50\u00a0% en algunas franjas: no se puede calcular una cota fiable', 'dades insuficients': 'datos insuficientes' },
      fr: ['Este punto queda fuera de la zona que analizamos.', 'La mayor parte del terreno de esta altitud y orientación está nevado.', 'Hay nieve, pero no es continua: cuenta con tramos de roca o hierba.', 'Solo manchas en los rincones umbríos y en las canales.', 'A esta altitud y orientación el terreno está prácticamente pelado.'],
      bosc: 'Un {0}\u00a0% de los alrededores es bosque denso: bajo los árboles puede haber nieve que el satélite no ve.', frBosc: ['No se ve nieve', 'Casi no se ve nieve'],
      cota: { titol: 'Cota de nieve y {0} ({1}\u00a0m)', linia: 'Cota de nieve', sense: 'Sin cota calculable', baix: 'Nieve por debajo de 1.000\u00a0m', del: { cim: 'de la cima', lloc: 'del lugar' },
        avui: ['Hoy la cota de nieve está a {0}\u00a0m, {1}\u00a0m por debajo {2}.', 'Hoy la cota de nieve está a {0}\u00a0m, {1}\u00a0m por encima {2}.', 'Hoy la cota de nieve está a {0}\u00a0m, prácticamente a la altitud {2}.', 'Hoy no se puede calcular la cota de nieve: la nieve no cubre suficiente terreno.', 'Hoy la nieve llega por debajo de 1.000\u00a0m.'],
        dia: ['El {3} la cota de nieve estaba a {0}\u00a0m, {1}\u00a0m por debajo {2}.', 'El {3} la cota de nieve estaba a {0}\u00a0m, {1}\u00a0m por encima {2}.', 'El {3} la cota de nieve estaba a {0}\u00a0m, prácticamente a la altitud {2}.', 'El {3} no se podía calcular la cota de nieve: la nieve no cubría suficiente terreno.', 'El {3} la nieve llegaba por debajo de 1.000\u00a0m.'],
        peu: 'La franja azul, o un punto por debajo de la línea discontinua, marca los días en que la cota de nieve está por debajo {0}: a esa altitud ya hay nieve en más de la mitad del terreno.', peuSense: ' Los triángulos de arriba son días sin cota: la nieve no cubría la mitad del terreno, o solo en algunas franjas de altitud.' } },
    en: { loc: 'en-GB', or: { N: 'north', E: 'east', S: 'south', O: 'west' }, vessant: '{0}-facing slope', orientacio: '{0}-facing', pla: 'flat ground', zona: 'zone {0}', ratlla: 'on the edge of zone {0}', fora: 'outside the study area · nearest zone: {0}',
      bpaFora: 'Outside the ICGC bulletin (BPA) zones', bpaForaD: 'This place is outside the zones of the ICGC bulletin, so no danger level is given. Check the official bulletin for that territory:', bpaAltres: ['France', 'or', 'Aragon'],
      senseAlt: 'The altitude of this point could not be obtained, and without it neither its snow nor the snow line can be worked out.', reintenta: 'Try again', puntEst: 'Figure for the ground around the resort\'s point, not for the pistes. ',
      franja: 'In this zone, {0}\u00a0% of the ground between {1} and {2}\u00a0m{3} is snow-covered', orientat: ' facing {0}', local: 'within 500\u00a0m of the point the satellite sees {0}\u00a0% snow', localTapat: 'within 500\u00a0m of the point it is unknown: clouds hid {0}\u00a0% of it',
      totTapat: 'Clouds hid {0}\u00a0% of the surroundings of this place and the ground at the same altitude and aspect in the zone, so we cannot tell whether there is snow',
      localI: ', and ', localHi: 'There is snow: ', dubte: ' in the visible part (clouds hid {0}\u00a0%)', imatge: '. Sentinel-2 image from {0}', dates: '{0}; in the eastern zones, {1}', vessants: 'Slopes facing {0}', vessantsMin: '{0}-facing slopes',
      punt: 'Point {0}', textos: { 'el % nevat no arriba al 50 %': 'less than 50\u00a0% is snow-covered', 'no es pot ajustar una cota fiable': 'only some bands exceed 50\u00a0%: no reliable snow line can be computed', 'dades insuficients': 'not enough data' },
      fr: ['This point is outside the area we analyse.', 'Most of the ground at this altitude and aspect is snow-covered.', 'There is snow, but it is patchy: expect stretches of rock or grass.', 'Only patches in shady corners and gullies.', 'At this altitude and aspect the ground is practically bare.'],
      bosc: '{0}\u00a0% of the surroundings is dense forest: there may be snow under the trees that the satellite cannot see.', frBosc: ['No snow visible', 'Almost no snow visible'],
      cota: { titol: 'Snow line and {0} ({1}\u00a0m)', linia: 'Snow line', sense: 'No snow line computable', baix: 'Snow below 1,000\u00a0m', del: { cim: 'the summit', lloc: 'this place' },
        avui: ['Today the snow line is at {0}\u00a0m, {1}\u00a0m below {2}.', 'Today the snow line is at {0}\u00a0m, {1}\u00a0m above {2}.', 'Today the snow line is at {0}\u00a0m, practically at the altitude of {2}.', 'Today no snow line can be computed: snow does not cover enough ground.', 'Today snow reaches below 1,000\u00a0m.'],
        dia: ['On {3} the snow line was at {0}\u00a0m, {1}\u00a0m below {2}.', 'On {3} the snow line was at {0}\u00a0m, {1}\u00a0m above {2}.', 'On {3} the snow line was at {0}\u00a0m, practically at the altitude of {2}.', 'On {3} no snow line could be computed: snow did not cover enough ground.', 'On {3} snow reached below 1,000\u00a0m.'],
        peu: 'The blue band, or a point below the dashed line, marks the days when the snow line is below {0}: at that altitude more than half the ground is snow-covered.', peuSense: ' The triangles at the top are days with no snow line: snow did not cover half the ground, or only in some altitude bands.' } }
  };
  var LW = W[LANG] || W.ca;
  function fw(t) { var a = arguments; t = t.replace(/\{(\d)\}/g, function (m, k) { return a[Number(k) + 1]; }); return window.elsDies ? window.elsDies(t) : t; }   // «de l'1 de gener», no «del 1» (comu.js)
  // Un formatador per idioma i decimals, desat a la mateixa funció (crear-ne un per xifra era lent al mòbil; mateix text)
  function nfl(x) { var k = LW.loc, f = (nfl.c || (nfl.c = {}))[k] || (nfl.c[k] = new Intl.NumberFormat(LW.loc, { maximumFractionDigits: 0 })); return f.format(Number(x)); }
  function dataL(iso) { var p = iso.slice(0, 10).split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).toLocaleDateString(LW.loc, { day: 'numeric', month: 'short', timeZone: 'UTC' }); }
  function cotaText(t) { return /^\d+ m$/.test(t || '') ? nfl(cota50(parseInt(t, 10))) + '\u00a0m' : (LW.textos[t] || t || '').replace(/(\d) %/g, '$1\u00a0%'); }
  function frIdx(p) { return p == null ? 0 : p >= 70 ? 1 : p >= 40 ? 2 : p >= 15 ? 3 : 4; }
  function noTrad() { for (var i = 0; i < arguments.length; i++) { var el = $(arguments[i]); if (el) { el.setAttribute('translate', 'no'); } } }

  // [id, nom, tipus, lat, lon, altitud, orientació principal (de la ruta o de les pistes)] · cims: coordenades del cim a OpenStreetMap
  // (dades/cims.json); estacions: tros de les seves pistes d'OSM (dades/pistes) a l'altitud indicada, o la base si OSM no en té (refugi del Gall Fer, de l'Arp i Cap del Rec), i
  // orientació on miren més pistes; refugis: dades/refugis.json. scripts/llocs.py llegeix aquesta llista per fer les pàgines de cada lloc
  var LLOCS = [
    ['pica-estats', "Pica d'Estats", 'cim', 42.6670, 1.3979, 3143, 'S'],
    ['montardo', "Montardo d'Aran", 'cim', 42.6333, 0.8753, 2833, 'S'],
    ['besiberri', 'Besiberri Nord', 'cim', 42.6053, 0.8263, 3009, 'E'],
    ['comaloforno', 'Comaloforno', 'cim', 42.5914, 0.8278, 3029, 'E'],
    ['molieres', 'Tuc de Molières', 'cim', 42.6295, 0.6986, 3010, 'E'],
    ['mauberme', 'Tuc de Maubèrme', 'cim', 42.7938, 0.9171, 2880, 'O'],
    ['bassiero', 'Bassiero', 'cim', 42.6067, 0.9954, 2903, 'N'],
    ['peguera', 'Peguera', 'cim', 42.5405, 1.0120, 2982, 'N'],
    ['mont-roig', 'Mont-roig', 'cim', 42.7107, 1.1768, 2864, 'S'],
    ['certascan', 'Pic de Certascan', 'cim', 42.7120, 1.2777, 2853, 'S'],
    ['monteixo', 'Monteixo', 'cim', 42.6017, 1.3616, 2905, 'E'],
    ['saloria', 'Salòria', 'cim', 42.5145, 1.3851, 2789, 'O'],
    ['puigpedros', 'Puigpedrós', 'cim', 42.4876, 1.7619, 2914, 'E'],
    ['tossa-alp', "Tosa d'Alp", 'cim', 42.3206, 1.8927, 2536, 'N'],
    ['vulturo', 'Vulturó (Cadí)', 'cim', 42.2858, 1.6364, 2648, 'S'],
    ['pedraforca', 'Pedraforca', 'cim', 42.2399, 1.7029, 2506, 'N'],
    ['puigmal', 'Puigmal', 'cim', 42.3833, 2.1168, 2910, 'E'],
    ['bastiments', 'Bastiments', 'cim', 42.4262, 2.2329, 2881, 'S'],
    ['gra-fajol', 'Gra de Fajol', 'cim', 42.4155, 2.2478, 2714, 'O'],
    ['balandrau', 'Balandrau', 'cim', 42.3701, 2.2196, 2585, 'N'],
    ['taga', 'Taga', 'cim', 42.2808, 2.2099, 2040, 'S'],
    ['baqueira', 'Baqueira Beret', 'estacio', 42.6957, 0.9605, 2200, 'O'],
    ['boi-taull', 'Boí Taüll', 'estacio', 42.4627, 0.8739, 2400, 'N'],
    ['espot', 'Espot Esquí', 'estacio', 42.5461, 1.0763, 2100, 'N'],
    ['port-aine', 'Port Ainé', 'estacio', 42.4208, 1.2120, 2100, 'N'],
    ['tavascan', 'Tavascan', 'estacio', 42.6700, 1.2106, 2000, 'N'],
    ['viros', 'Virós-Vallferrera', 'estacio', 42.5211, 1.3069, 1680, 'N'],
    ['sant-joan-erm', "Sant Joan de l'Erm", 'estacio', 42.4131, 1.2793, 1800, 'E'],
    ['port-comte', 'Port del Comte', 'estacio', 42.1638, 1.5535, 2000, 'N'],
    ['tuixent', 'Tuixent - La Vansa', 'estacio', 42.2126, 1.5228, 1940, 'N'],
    ['lles', 'Lles de Cerdanya', 'estacio', 42.4313, 1.6683, 1986, 'S'],
    ['aransa', 'Aransa', 'estacio', 42.4226, 1.6362, 1890, 'S'],
    ['masella', 'Masella', 'estacio', 42.3316, 1.8915, 2100, 'N'],
    ['la-molina', 'La Molina', 'estacio', 42.3244, 1.9444, 2000, 'N'],
    ['nuria', 'Vall de Núria', 'estacio', 42.3961, 2.1570, 2050, 'O'],
    ['vallter', 'Vallter 2000', 'estacio', 42.4270, 2.2565, 2250, 'E'],
    // Orientació dels refugis: la que domina en 250 m (ICGC). A molts, en fons de vall, no en domina cap amb claredat; quan el satèl·lit la
    // contradiu (Ventosa, Estany Llong) es queda la d'abans, comprovada amb 182 setmanes d'imatges (desembre del 2026)
    ['ref-colomers', 'Refugi de Colomèrs', 'refugi', 42.6243, 0.9206, 2135, 'E'],
    ['ref-restanca', 'Refugi de la Restanca', 'refugi', 42.6347, 0.8547, 2010, 'N'],
    ['ref-saboredo', 'Refugi de Saboredo', 'refugi', 42.6211, 0.9634, 2298, 'N'],
    ['ref-amitges', "Refugi d'Amitges", 'refugi', 42.5967, 0.9846, 2370, 'S'],
    ['ref-ventosa', 'Refugi Ventosa i Calvell', 'refugi', 42.6053, 0.8774, 2213, 'O'],
    ['ref-estany-llong', "Refugi d'Estany Llong", 'refugi', 42.5726, 0.9424, 1984, 'N'],
    ['ref-jm-blanc', 'Refugi Josep Maria Blanc', 'refugi', 42.5457, 1.0441, 2320, 'E'],
    ['ref-certascan', 'Refugi de Certascan', 'refugi', 42.7039, 1.3065, 2232, 'S'],
    ['ref-vallferrera', 'Refugi de Vallferrera', 'refugi', 42.6251, 1.3879, 1902, 'O'],
    ['ref-malniu', 'Refugi de Malniu', 'refugi', 42.4644, 1.7860, 2127, 'S'],
    ['ref-estasen', 'Refugi Lluís Estasen', 'refugi', 42.2453, 1.7162, 1673, 'N'],
    ['ref-rasos', 'Refugi de Rasos de Peguera', 'refugi', 42.1367, 1.7628, 1752, 'O'],
    ['ref-ulldeter', "Refugi d'Ulldeter", 'refugi', 42.4197, 2.2577, 2236, 'E'],
    ['ref-coma-vaca', 'Refugi de Coma de Vaca', 'refugi', 42.3854, 2.2190, 1991, 'S'],
    // Els altres refugis de dades/refugis.json dins les zones; orientació: la més repetida en 250 m (relleu de 30 m)
    ['ref-cal-tendre', 'Refugi Cal Pere Sidró', 'refugi', 42.4040, 1.7661, 1585, 'E'],
    ['ref-basseta', 'Refugi de la Basseta', 'refugi', 42.4177, 1.2873, 1720, 'E'],
    ['ref-bordes-de-graus', 'Masia Bordes de Graus', 'refugi', 42.6706, 1.2351, 1335, 'E'],
    ['ref-montgarri', 'Refugi Amics de Montgarri', 'refugi', 42.7594, 0.9944, 1648, 'S'],
    ['ref-bages', 'Refugi Bages', 'refugi', 42.1705, 1.5645, 1768, 'E'],
    ['ref-bassa-olles', "Refugi Bassa d'Oles Era Piusa", 'refugi', 42.7149, 0.7739, 1599, 'E'],
    ['ref-colomina', 'Refugi Colomina', 'refugi', 42.5195, 1.0013, 2425, 'O'],
    ['ref-corral-blanc', 'Refugi Corral Blanc', 'refugi', 42.3376, 2.1112, 1815, 'S'],
    ['ref-estaon', "Refugi d'Estaon", 'refugi', 42.5880, 1.2105, 1260, 'S'],
    ['ref-conangles', 'Refugi de Conangles', 'refugi', 42.6153, 0.7682, 1555, 'O'],
    ['ref-cortals-ingla', "Refugi dels Cortals de l'Ingla", 'refugi', 42.3096, 1.7905, 1601, 'O'],
    ['ref-arp', "Refugi de l'Arp", 'refugi', 42.2126, 1.5228, 1937, 'O'],
    ['ref-feixa', 'Refugi de la Feixa', 'refugi', 42.4639, 1.8153, 2160, 'E'],
    ['ref-pleta-prat', 'Refugi de la Pleta del Prat', 'refugi', 42.6779, 1.2187, 1722, 'E'],
    ['ref-comes-rubio', 'Refugi de les Comes de Rubió', 'refugi', 42.4070, 1.2421, 1956, 'E'],
    ['ref-rebost', 'Refugi de Rebost', 'refugi', 42.2872, 1.8851, 1628, 'S'],
    ['ref-cap-del-rec', 'Refugi del Cap del Rec', 'refugi', 42.4313, 1.6683, 1957, 'S'],
    ['ref-fornet', 'Refugi del Fornet', 'refugi', 42.7257, 1.1072, 1374, 'E'],
    ['ref-gerdar', 'Refugi del Gerdar', 'refugi', 42.6376, 1.0395, 1500, 'N'],
    ['ref-pla-font', 'Refugi del Pla de la Font', 'refugi', 42.5976, 1.0727, 2015, 'N'],
    ['ref-serrat-esposes', 'Refugi del Serrat de les Esposes', 'refugi', 42.3250, 1.8288, 1505, 'E'],
    ['ref-estanys-pera', 'Refugi dels Estanys de la Pera', 'refugi', 42.4566, 1.5988, 2357, 'S'],
    ['ref-artiga-de-lin', 'Refugi dera Artiga de Lin', 'refugi', 42.6785, 0.7047, 1466, 'E'],
    ['ref-mallafre', 'Refugi Ernest Mallafré', 'refugi', 42.5788, 1.0091, 1893, 'N'],
    ['ref-ras-conques', 'Refugi forestal del Ras de Conques', 'refugi', 42.4518, 1.3647, 1840, 'S'],
    ['ref-niu-aliga', "Refugi Niu de l'Àliga", 'refugi', 42.3195, 1.8933, 2519, 'O'],
    ['ref-prat-aguilo', "Refugi Prat d'Aguiló", 'refugi', 42.2972, 1.7141, 1998, 'N'],
    ['ref-sant-jordi', 'Refugi Sant Jordi', 'refugi', 42.2941, 1.8049, 1565, 'S'],
    ['ref-ensija', "Refugi Serra d'Ensija", 'refugi', 42.1871, 1.7486, 2166, 'N']
  ].map(function (l) { return { id: l[0], nom: l[1], tipus: l[2], lat: l[3], lon: l[4], alt: l[5], or: l[6] }; });

  // Webcams del Projecte 4 Estacions amb coordenades aproximades: [id, nom, lat, lon, altitud]
  var WEBCAMS = [
    ['refugiamitges', "Refugi d'Amitges", 42.5967, 0.9846, 2365], ['peulla', 'La Peülla (Alt Àneu)', 42.6640, 1.0500, 2300],
    ['boi-taull-mulleres', 'Boí Taüll - Cap de Mulleres', 42.4680, 0.8710, 2280], ['refugicolomers', 'Refugi de Colomèrs', 42.6243, 0.9206, 2135],
    ['refugimalniu', 'Refugi de Malniu', 42.4644, 1.7860, 2125], ['portdelcomte1', 'Port del Comte - El Querol', 42.1603, 1.5566, 2110],
    ['bonaigua', 'Port de la Bonaigua', 42.6630, 1.0030, 2070], ['lles-estacio', 'Lles de Cerdanya', 42.4280, 1.6630, 1960],
    ['tuixentlavansa', 'Tuixent - La Vansa', 42.2126, 1.5228, 1930], ['aransa-estacio', 'Aransa', 42.4226, 1.6362, 1895],
    ['refugirasos', 'Refugi Rasos de Peguera', 42.1367, 1.7628, 1760], ['santjoan-estacio', "Sant Joan de l'Erm", 42.3880, 1.2870, 1725],
    ['viros-estacio', 'Virós-Vallferrera', 42.5211, 1.3069, 1680], ['montgarri', 'Montgarri', 42.7630, 0.9930, 1650],
    ['vall-isil', 'Sorpe', 42.6250, 1.1100, 1640], ['espitau-vielha', 'Espitau de Vielha', 42.6270, 0.7630, 1620],
    ['taull', 'Taüll', 42.5190, 0.8480, 1550], ['meranges', 'Meranges', 42.4470, 1.7860, 1550],
    ['boi', 'Boí', 42.5220, 0.8340, 1270], ['planoles', 'Planoles', 42.3160, 2.1030, 1265],
    ['pedraforca', 'Pedraforca - Saldes', 42.2260, 1.7050, 1265], ['areu', 'Àreu', 42.5940, 1.3300, 1250],
    ['erill', 'Erill la Vall', 42.5260, 0.8280, 1250], ['tuixentpoble', 'Tuixent', 42.2330, 1.5700, 1195],
    ['mollo', 'Molló', 42.3480, 2.4050, 1190], ['isil', 'Isil', 42.6900, 1.0900, 1165],
    ['ribes', 'Ribes de Freser', 42.3060, 2.1680, 1140], ['vielha', 'Vielha', 42.7020, 0.7950, 980],
    ['esterri', "Esterri d'Àneu", 42.6280, 1.1240, 950], ['font-romeu', 'Font Romeu', 42.5100, 2.0300, 2126],
    ['porte-mine-haut', 'Portè Pimorent', 42.5300, 1.8300, 2479], ['pas-casa', 'Pas de la Casa', 42.5420, 1.7330, 2503]
  ];

  var D = {};             // dades del web: actual, serie, zones
  var mapaTria, mapaLloc, capaMarques, grafPerfil, grafCota, pixels;
  var actual = null, filtre = '';
  // mapaNeu: la capa de neu, amb les zones de l'est d'una imatge més nova si n'hi ha (actual.est, comu.js vistaZona); actual.zones, també
  var mapaNeu = null;
  // Les llistes barregen llocs amb la imatge de tota l'àrea i llocs de l'est amb la seva: les etiquetes diuen les dues dates
  function duesDates(dEst) {
    if (window.marcaImatge) { window.marcaImatge(actual.data); }   // si comu.js encara no hi ha passat; després ja no la torna a posar
    var a = dataL(actual.data).replace(' de ', ' '), b = dataL(dEst).replace(' de ', ' '), Y = { ca: ['Imatges del {0} i del {1}', '{0} i {1}'], es: ['Imágenes del {0} y del {1}', '{0} y {1}'], en: ['Images from {0} and {1}', '{0} and {1}'] }[LANG];
    if (a.replace(/^\d+\s*/, '') === b.replace(/^\d+\s*/, '')) { a = a.match(/^\d+/)[0]; }   // el mateix mes: «15 i 24 des.»
    Array.prototype.forEach.call(document.querySelectorAll('#avui .quan-img'), function (el) {
      el.setAttribute('translate', 'no');
      el.textContent = el.classList.contains('quan-img-d') ? '\u00a0· ' + fw(Y[1], a, b) : fw(Y[0], a, b);
    });
  }
  function diaDe(zona) { var e = actual.est, z = e && (e.zones || {})[zona]; return z ? z.data || e.data : actual.data; }
  function diaCurt(iso) { return dataL(iso).replace(' de ', ' ').replace(' ', '\u00a0'); }   // «24 des.», al costat d'una xifra

  function $(id) { return document.getElementById(id); }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fosc() { var t = document.documentElement.getAttribute('data-tema'); return t ? t === 'fosc' : window.matchMedia('(prefers-color-scheme: dark)').matches; }
  // Un formatador per idioma i decimals, desat a la mateixa funció (crear-ne un per xifra era lent al mòbil; mateix text)
  function nf(x, d) { d = d || 0; var k = 'ca-ES' + '|' + d, f = (nf.c || (nf.c = {}))[k] || (nf.c[k] = new Intl.NumberFormat('ca-ES', { minimumFractionDigits: d, maximumFractionDigits: d })); return f.format(Number(x)); }
  // Amb poca cobertura (muntanya) una API pot no respondre mai: als 20 s es dona per fallada i surt l'avís d'error
  function json(u) {
    var c = window.AbortController ? new AbortController() : null, t = c && setTimeout(function () { c.abort(); }, 20000);
    return fetch(u, c ? { signal: c.signal } : undefined).then(function (r) { clearTimeout(t); if (!r.ok) { throw new Error(r.status); } return r.json(); },
      function (e) { clearTimeout(t); throw e; });
  }
  // El servidor de dades obertes té estones molt lentes: s'hi insisteix (comu.js), com a la portada
  function socrata(taula, p) { return window.insisteix(SOCRATA + taula + '.json?' + Object.keys(p).map(function (k) { return k + '=' + encodeURIComponent(p[k]); }).join('&')); }
  function dataLlarga(iso) { var p = iso.slice(0, 10).split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).toLocaleDateString(LW.loc, { day: 'numeric', month: 'long', timeZone: 'UTC' }); }
  function dataCat(iso) { var p = iso.slice(0, 10).split('-'); return Number(p[2]) + ' ' + MESOS[Number(p[1]) - 1]; }
  function km(a, b, c, d) {
    var r = Math.PI / 180, x = (d - b) * r * Math.cos((a + c) / 2 * r), y = (c - a) * r;
    return Math.sqrt(x * x + y * y) * 6371;
  }
  // Distància (km) del punt al tros de límit entre els vèrtexs a i b ([lon, lat])
  function kmSegment(lat, lon, a, b) {
    var k = Math.cos(lat * Math.PI / 180), x = (b[0] - a[0]) * k, y = b[1] - a[1], l = x * x + y * y;
    var t = l ? Math.max(0, Math.min(1, ((lon - a[0]) * k * x + (lat - a[1]) * y) / l)) : 0;
    return km(lat, lon, a[1] + t * (b[1] - a[1]), a[0] + t * (b[0] - a[0]));
  }
  function norm(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, ''); }
  function color(p) {   // 0–100 → de gris pedra a blau neu
    if (p == null) { return '#8a94a6'; }
    return 'var(--neu-' + (p >= 70 ? 'p70' : p >= 40 ? 'p40' : p >= 15 ? 'p15' : 'p0') + ')';   // els blaus, a estil.css
  }

  // Punts del mapa: la mateixa escala, amb dos contorns perquè es distingeixin al sol i sense
  // dependre del to: 40 % o més, punt fosc amb contorn blanc; menys, punt clar amb contorn fosc (llegenda: .ln-p* d'estil.css)
  function colorsPunt(p) {
    if (p == null) { return ['#8a94a6', '#fff']; }
    return p >= 70 ? ['#172f7a', '#fff'] : p >= 40 ? ['#2f86f6', '#fff'] : p >= 15 ? ['#a9dcff', '#172f7a'] : ['#c9a27a', '#5b3a12'];
  }

  // ---------- Zona nivològica del punt ----------
  function dinsAnell(x, y, a) {
    var dins = false;
    for (var i = 0, j = a.length - 1; i < a.length; j = i++) {
      if (((a[i][1] > y) !== (a[j][1] > y)) && (x < (a[j][0] - a[i][0]) * (y - a[i][1]) / (a[j][1] - a[i][1]) + a[i][0])) { dins = !dins; }
    }
    return dins;
  }
  function zonaDe(lat, lon) {
    var millor = null, dmin = 1e9;
    D.zones.features.forEach(function (f) {
      var pols = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
      pols.forEach(function (p) {
        if (dinsAnell(lon, lat, p[0])) { millor = { nom: f.properties.nom, dins: true }; dmin = -1; }
        if (dmin >= 0) {
          p[0].forEach(function (c, i, a) { var d = kmSegment(lat, lon, c, a[(i + 1) % a.length]); if (d < dmin) { dmin = d; millor = { nom: f.properties.nom, dins: false, km: d }; } });
        }
      });
    });
    return millor;
  }

  // ---------- Neu al voltant del punt, llegida de la capa del mapa (píxels blaus) ----------
  function carregaPixels() {
    var m = mapaNeu; if (!m || !m.capes) { return Promise.resolve(null); }
    var src = m.capes.neu + '?v=' + encodeURIComponent(m.v || m.data);
    // La capa fa 3000 × 1720 píxels: descodificar-la i llegir-ne els 20 MB de píxels costava ~200 ms del fil principal al
    // mòbil lent, just quan s'havia de pintar la fitxa. Es fa en un treballador (mateixos píxels); si no es pot, com abans.
    if (window.Worker && window.OffscreenCanvas && window.createImageBitmap && window.Blob && window.URL && URL.createObjectURL) {
      return new Promise(function (ok) {
        var w, fet = false, codi = 'onmessage=function(e){fetch(e.data).then(function(r){if(!r.ok)throw 0;return r.blob();})' +
          '.then(function(b){return createImageBitmap(b);}).then(function(im){var c=new OffscreenCanvas(im.width,im.height),x=c.getContext("2d");' +
          'x.drawImage(im,0,0);var d=x.getImageData(0,0,im.width,im.height);postMessage({w:im.width,h:im.height,d:d.data},[d.data.buffer]);})' +
          '.catch(function(){postMessage(null);});};';
        function acaba(r) { if (fet) { return; } fet = true; try { w.terminate(); } catch (e) {} if (r) { pixels = { w: r.w, h: r.h, d: r.d, lim: m.limits }; ok(pixels); } else { ambImatge(src).then(ok); } }
        try {
          var u = URL.createObjectURL(new Blob([codi], { type: 'text/javascript' }));
          w = new Worker(u); URL.revokeObjectURL(u);
          w.onmessage = function (e) { acaba(e.data); };
          w.onerror = function () { acaba(null); };
          w.postMessage(new URL(src, document.baseURI).href);   // amb <base href="../"> (es/, en/) com la imatge
        } catch (e) { fet = true; ambImatge(src).then(ok); }
      });
    }
    return ambImatge(src);
  }
  function ambImatge(src) {
    var m = mapaNeu;
    return new Promise(function (ok) {
      var im = new Image();
      im.onload = function () {
        try {
          var c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
          var cx = c.getContext('2d'); cx.drawImage(im, 0, 0);
          pixels = { w: c.width, h: c.height, d: cx.getImageData(0, 0, c.width, c.height).data, lim: m.limits };
        } catch (e) { pixels = null; }
        ok(pixels);
      };
      im.onerror = function () { ok(null); };
      im.src = src;
    });
  }
  function neuLocal(lat, lon, radi) {
    if (!pixels) { return null; }
    var s = pixels.lim[0][0], w = pixels.lim[0][1], n = pixels.lim[1][0], e = pixels.lim[1][1];
    if (lat < s || lat > n || lon < w || lon > e) { return null; }
    // La capa és en Web Mercator: la fila no va amb la latitud (scripts/llocs.py NeuGeneral.local, la mateixa regla)
    var RAD = Math.PI / 180, merc = function (f) { return Math.log(Math.tan(Math.PI / 4 + f * RAD / 2)); }, alt = (merc(n) - merc(s)) / pixels.h;
    var px = (lon - w) / (e - w) * pixels.w, py = (merc(n) - merc(lat)) / alt;
    var rx = radi / (111320 * Math.cos(lat * RAD)) / ((e - w) / pixels.w), ry = radi / 110574 * RAD / Math.cos(lat * RAD) / alt;
    var tot = 0, neu = 0, dubte = 0;
    for (var y = Math.floor(py - ry); y <= Math.ceil(py + ry); y++) {
      for (var x = Math.floor(px - rx); x <= Math.ceil(px + rx); x++) {
        if (x < 0 || y < 0 || x >= pixels.w || y >= pixels.h) { continue; }
        var dx = (x + 0.5 - px) / rx, dy = (y + 0.5 - py) / ry; if (dx * dx + dy * dy > 1 && !(x === Math.floor(px) && y === Math.floor(py))) { continue; }      // el píxel del punt, sempre
        var i = (y * pixels.w + x) * 4, r = pixels.d[i], g = pixels.d[i + 1], b = pixels.d[i + 2], a = pixels.d[i + 3];
        tot++;
        if (a > 40) { if (b > r + 40) { neu += r < 100 ? 1 : 0.5; } else if (r > 150 && g > 120 && b < 110) { dubte++; } else { neu += 0.5; } }
      }
    }
    // El % de neu és de la part vista: el que tapen els núvols no és terra sense neu
    return tot ? { neu: tot > dubte ? 100 * neu / (tot - dubte) : 0, dubte: 100 * dubte / tot } : null;
  }

  // ---------- % nevat a l'altitud i orientació del lloc (perfil del dia de la zona) ----------
  function perfilZona(zona) { var z = actual.zones[zona] || actual.zones["Tota l'àrea"]; return z && z.perfil; }
  // Si a la franja del lloc no hi ha dada (cims més alts), la primera de sota que en té: {v: %, de: altitud d'on surt}
  // tapat: no se'n veia prou al voltant. Llavors només val la franja del lloc: si també era tapada, null (no se sap)
  function pctFranja(zona, alt, or, tapat) {
    var p = perfilZona(zona); if (!p) { return null; }
    var i = Math.max(0, Math.min(p.franges.length - 1, Math.floor((alt - 1000) / 100)));
    var serie = (or && p[or]) || p.total;
    if (tapat) { return serie[i] == null ? null : { v: serie[i], de: 1000 + 100 * i }; }
    for (var k = i; k >= 0; k--) { if (serie[k] != null) { return { v: serie[k], de: 1000 + 100 * k }; } }
    return p.total[i] == null ? null : { v: p.total[i], de: 1000 + 100 * i };
  }
  function cotaZona(zona, or) {
    var z = actual.zones[zona] || actual.zones["Tota l'àrea"]; if (!z) { return null; }
    if (or && z.orient && z.orient[or]) { return { cota: z.orient[or].cota, text: z.orient[or].cota_text, or: or }; }
    return { cota: z.cota, text: z.cota_text, or: null };
  }
  var FORA_MAX_KM = 1.5;  // un cim de carena arran del límit s'assembla a la zona del costat; més lluny (Andorra, França), la xifra seria la d'un altre lloc
  var MAX_TAPAT = 50;     // si els núvols tapen més d'aquest % de l'entorn, el que se'n veu no el representa
  // Lluny de les zones, o un punt triat dins d'una altra regió del web (ll.regio): cap xifra ni cap data de la zona del costat
  function esFora(ll, z) { return !z.dins && (z.km > FORA_MAX_KM || !!ll.regio); }
  function avalua(ll) {
    var z = zonaDe(ll.lat, ll.lon);
    if (ll.sensealt || esFora(ll, z)) { return { zona: z, franja: null, local: null, pct: null }; }   // sense altitud no s'inventa cap xifra
    var loc = z.dins ? neuLocal(ll.lat, ll.lon, 500) : null;
    // Més de la meitat de l'entorn sota els núvols: no compta, i només val la franja (scripts/llocs.py, la mateixa regla)
    var tapat = loc && loc.dubte > MAX_TAPAT ? loc.dubte : 0; if (tapat) { loc = null; }
    var fr = pctFranja(z.nom, ll.alt, ll.or, tapat), pf = fr && fr.v;
    var pct = pf == null ? (loc ? loc.neu : null) : loc == null ? pf : 0.5 * pf + 0.5 * loc.neu;
    return { zona: z, franja: pf, franjaDe: fr && fr.de, local: loc, tapat: tapat, pct: pct == null ? null : Math.round(pct) };
  }
  function frase(p) {
    if (p == null) { return ['Sense dades', 'Aquest punt queda fora de la zona que analitzem.']; }
    if (p >= 70) { return ['Ben nevat', 'La majoria del terreny d\'aquesta altitud i orientació està nevat.']; }
    if (p >= 40) { return ['Neu a clapes', 'Hi ha neu, però no és contínua: compta amb trams de roca o herba.']; }
    if (p >= 15) { return ['Poca neu', 'Només clapes als racons obacs i a les canals.']; }
    return [p >= 1 ? 'Gairebé sense neu' : 'Sense neu', 'A aquesta altitud i orientació el terreny és pràcticament pelat.'];
  }

  // ---------- Mapa per triar ----------
  function capaNeu(m, op) {
    // A vista general una sola imatge; les peces de 20 m només en apropar-s'hi (comu.js)
    return window.capaNeu(m, { noms: true, opacity: op || 0.85, className: 'capa-neu', attribution: window.credit('s2') });
  }
  function creaMapaTria() {
    mapaTria = L.map('m-mapa', { scrollWheelZoom: false, zoomSnap: 0.25, maxZoom: 15 });
    if (window.mapaDosDits) { window.mapaDosDits(mapaTria); }   // creat abans de DOMContentLoaded, comu.js no el veu: al mòbil quedava sense ⤢ i es movia amb un dit
    var topo = new window.TopoNet(ICGC + 'topografic/MON3857NW/{z}/{x}/{y}.png', { maxZoom: 18, attribution: window.credit('icgc-mapa') }).addTo(mapaTria);
    if (window.mascaraAmbit) { window.mascaraAmbit(mapaTria, D.zones); }   // fora de les zones, vel gris (comu.js)
    var neuTria = mapaNeu && mapaNeu.capes ? capaNeu(mapaNeu).addTo(mapaTria) : null, previa = document.querySelector('#m-mapa .mapa-previa');
    // La vista prèvia (muntanya.html) es treu quan el mapa ja ha pintat la neu al mateix lloc
    var treuPrevia = function () { if (previa) { previa.remove(); previa = null; } };
    if (neuTria) { neuTria.once('pintada', treuPrevia); mapaTria.on('dragstart zoomstart', treuPrevia); } else { treuPrevia(); }
    if (window.opcioOrto) { window.opcioOrto(mapaTria, topo, neuTria); }   // topogràfic o ortofoto (comu.js)
    var ambitTria = mapaNeu ? mapaNeu.limits : [[42.1, 0.64], [42.86, 2.41]];
    mapaTria.fitBounds(ambitTria);
    if (window.mapaGran) { window.mapaGran.encaixa(mapaTria, ambitTria); }
    capaMarques = L.layerGroup().addTo(mapaTria);
    mapaTria.on('click', function (e) {
      if (!window.MuntanyaAPI) { document.addEventListener('muntanya:llest', function () { setTimeout(function () { mapaTria.fire('click', e); }, 0); }, { once: true }); return; }   // encara no se sap la neu dels llocs
      // Amb el dit, un toc a tocar d'una marca (24 px) obre la marca i no un punt lliure del costat
      var prop = document.documentElement.classList.contains('app-mobil') ? marcaPropera(e.containerPoint, 24) : null;
      // Amb el mapa a pantalla completa, es plega primer: la fitxa surt a sota del mapa
      var fes = prop ? function () { mostra(prop); } : function () { triaPunt(e.latlng.lat, e.latlng.lng); };
      if (window.mapaGran && window.mapaGran.obert()) { window.mapaGran.tanca(fes); } else { fes(); }
    });
  }
  function pintaMarques() {
    capaMarques.clearLayers();
    // Els refugis, a sota i més petits quan es veu tot: són molts i taparien els cims i les estacions
    var refugi = function (x) { return x.tipus === 'refugi' ? 0 : 1; };
    LLOCS.slice().sort(function (a, b) { return refugi(a) - refugi(b); }).forEach(function (ll) {
      if (filtre && ll.tipus !== filtre) { return; }
      var cp = colorsPunt(ll.av.pct);
      var mk = L.circleMarker([ll.lat, ll.lon], { radius: ll.tipus === 'cim' ? 7 : ll.tipus === 'refugi' && !filtre ? 4 : 6, weight: 2, color: cp[1], fillColor: cp[0], fillOpacity: 1 });
      mk.bindTooltip('<b>' + esc(ll.nom) + '</b><br>' + nf(ll.alt) + '\u00a0m · ' + (ll.av.pct == null ? 'sense dades' : ll.av.pct + '\u00a0% neu'));
      mk.on('click', function (e) { L.DomEvent.stopPropagation(e); if (window.mapaGran && window.mapaGran.obert()) { window.mapaGran.tanca(function () { mostra(ll); }); } else { mostra(ll); } });
      mk._lloc = ll;
      capaMarques.addLayer(mk);
    });
  }
  function marcaPropera(pt, max) {
    var millor = null, dmin = max;
    capaMarques.eachLayer(function (mk) {
      var d = mapaTria.latLngToContainerPoint(mk.getLatLng()).distanceTo(pt);
      if (d <= dmin) { dmin = d; millor = mk._lloc; }
    });
    return millor;
  }

  // Un punt de fora de les zones pot ser d'una altra regió del web (dades/regions.geojson): se'n desa el nom i la pàgina
  var regionsP = null;
  function mostraPunt(ll, desat) {
    if (zonaDe(ll.lat, ll.lon).dins) { mostra(ll, desat); return; }
    var meu = tornTria;
    regionsP = regionsP || json('dades/regions.geojson').then(function (g) { return g.features; }, function () { regionsP = null; return []; });
    regionsP.then(function (fs) {
      if (meu !== tornTria) { return; }
      var f = fs.filter(function (x) {
        return (x.geometry.type === 'Polygon' ? [x.geometry.coordinates] : x.geometry.coordinates).some(function (p) { return dinsAnell(ll.lon, ll.lat, p[0]); });
      })[0];
      ll.regio = f ? f.properties : null;
      mostra(ll, desat);
    });
  }

  // Punt lliure: altitud, orientació i pendent amb el relleu de 30 m del web (punt.js); fora d'aquest
  // relleu (zones baixes), amb 5 altituds d'Open-Meteo (MDE de 90 m)
  var tornTria = 0;   // el relleu i Open-Meteo poden arribar tard: si mentrestant s'ha triat un altre lloc, no el tapem
  // trobat: el lloc de la cerca que hi ha en aquest punt ({nom, alt, tipus}), si s'hi ha arribat pel nom
  function triaPunt(lat, lon, desat, trobat) {
    var nom = trobat ? trobat.nom : 'Punt ' + lat.toFixed(4) + ', ' + lon.toFixed(4), meu = ++tornTria;
    $('m-cerca').value = '';
    (window.Punt ? window.Punt.relleu(lat, lon) : Promise.resolve(null)).catch(function () { return null; }).then(function (r) {
      if (meu !== tornTria) { return; }
      if (!r || r.pend == null) { triaPuntMeteo(lat, lon, desat, trobat); return; }
      var or = r.pend < 4 ? null : ['N', 'E', 'S', 'O'][Math.round(r.az / 90) % 4];
      mostraPunt({ id: null, nom: nom, tipus: 'punt', trobat: trobat, lat: lat, lon: lon, alt: Math.round(trobat && trobat.alt || r.alt), or: or, pendent: r.pend, az: r.az }, desat);
    });
  }
  function triaPuntMeteo(lat, lon, desat, trobat) {
    var nom = trobat ? trobat.nom : 'Punt ' + lat.toFixed(4) + ', ' + lon.toFixed(4), d = 0.0012, lats = [lat, lat + d, lat - d, lat, lat], lons = [lon, lon, lon, lon + d / Math.cos(lat * Math.PI / 180), lon - d / Math.cos(lat * Math.PI / 180)], meu = tornTria;
    $('m-cerca').value = '';
    json(METEO + 'elevation?latitude=' + lats.map(function (x) { return x.toFixed(5); }).join(',') + '&longitude=' + lons.map(function (x) { return x.toFixed(5); }).join(','))
      .then(function (r) {
        if (meu !== tornTria) { return; }
        var z = r.elevation, dist = d * 111320 * 2;
        var gx = (z[3] - z[4]) / dist, gy = (z[1] - z[2]) / dist;        // pendent cap a l'est i cap al nord
        var pend = Math.atan(Math.sqrt(gx * gx + gy * gy)) * 180 / Math.PI;
        var az = (Math.atan2(-gx, -gy) * 180 / Math.PI + 360) % 360;     // cap on baixa el vessant
        var or = pend < 4 ? null : ['N', 'E', 'S', 'O'][Math.round(az / 90) % 4];
        mostraPunt({ id: null, nom: nom, tipus: 'punt', trobat: trobat, lat: lat, lon: lon, alt: Math.round(trobat && trobat.alt || z[0]), or: or, pendent: pend, az: az }, desat);
      })
      .catch(function () { if (meu !== tornTria) { return; } mostraPunt({ id: null, nom: nom, tipus: 'punt', trobat: trobat, lat: lat, lon: lon, alt: null, or: null, sensealt: true }, desat); });
  }

  // ---------- La fitxa ----------
  var racoAra = null, pintaRaco = null;
  // desat: el teu racó o l'últim lloc, que s'obren sols en entrar. La pàgina no s'hi mou, i si l'enllaç porta a un bloc
  // (#ruta, #avui, una ruta compartida…) l'adreça tampoc no canvia
  function mostra(ll, desat) {
    actualLloc = ll; tornTria++;
    var bloc = desat ? blocDe(location.hash) : null, aLloc = bloc && Math.abs(bloc.getBoundingClientRect().top) < window.innerHeight * 0.6;
    ll.av = ll.av || avalua(ll);
    var av = ll.av, z = av.zona;
    $('fitxa').hidden = false; $('previsio').hidden = false;
    // L'avís de dada antiga de dalt parla del lloc obert: a l'est la imatge pot ser més nova que la de tota l'àrea
    // (fora de les zones no n'hi ha cap xifra: tampoc l'avís)
    var lluny = esFora(ll, z), avis = document.querySelector('[data-avis-dada]');
    if (lluny && avis) { avis.hidden = true; } else if (window.avisDada) { window.avisDada(avis, diaDe(z.nom), actual.est ? 'zona' : false); }
    document.querySelectorAll('.nav-lloc').forEach(function (a) { a.hidden = false; });
    $('f-tipus').textContent = TIPUS[ll.trobat && ll.trobat.tipus] || (ll.trobat ? 'Lloc' : TIPUS[ll.tipus]);
    $('f-nom').textContent = ll.tipus === 'punt' && !ll.trobat ? fw(LW.punt, ll.lat.toFixed(4) + ', ' + ll.lon.toFixed(4)) : ll.nom;
    var sub = ll.sensealt ? [] : [(LANG === 'ca' ? nf : nfl)(ll.alt) + '\u00a0m'];
    if (ll.or) { sub.push(fw(ll.tipus === 'punt' ? LW.vessant : LW.orientacio, LW.or[ll.or])); } else if (ll.tipus === 'punt' && !ll.sensealt) { sub.push(LW.pla); }
    if (ll.pendent != null) {
      // Sense límit per dalt: per sobre de 45° també hi ha allaus. Es mira el valor arrodonit, el mateix que es llegeix
      var TP = { ca: ['pendent', '30° o més: terreny d\'allaus'], es: ['pendiente', '30° o más: terreno de aludes'], en: ['slope', '30° or more: avalanche terrain'] }[LANG] || ['pendent', '30° o més: terreny d\'allaus'];
      var graus = Math.round(ll.pendent);
      sub.push(TP[0] + ' ~' + graus + '°' + (graus >= 30 ? ' (' + TP[1] + ')' : ''));
    }
    // Els cims de carena a tocar del límit (Pica d'Estats, Molières, Puigpedrós) no són «fora de l'àmbit»
    sub.push(fw(z.dins ? LW.zona : z.km <= 0.3 ? LW.ratlla : LW.fora, LANG !== 'ca' && window.tradueix ? window.tradueix(z.nom) : z.nom));
    if (LANG !== 'ca') {
      noTrad('f-sub', 'f-explica', 'k-cota-d', 'f-nom');
    }
    $('f-sub').textContent = sub.join(' · ');
    if (!bloc) { history.replaceState(null, '', hashDe(ll)); }
    try { localStorage.setItem('muntanya', hashDe(ll)); } catch (e) {}
    // El meu racó (raco.js): l'estrella de la fitxa; si aquest lloc ja és el racó, se'n desa la xifra d'avui per a la portada
    racoAra = { t: 'lloc', id: ll.id || null, hash: ll.id ? null : hashDe(ll), tipus: ll.tipus, nom: $('f-nom').textContent, trobat: ll.trobat && ll.trobat.tipus || undefined, pct: av.pct, data: diaDe(z.nom), zona: z.dins ? z.nom : null, lat: ll.lat, lon: ll.lon, alt: ll.sensealt ? null : ll.alt };
    if (window.Raco) { window.Raco.actualitza(racoAra); if (!pintaRaco) { pintaRaco = window.Raco.boto($('f-raco'), function () { return racoAra; }); } else { pintaRaco(); } }

    // Lluny de les zones (Andorra, Aragó, França; «lluny»): sense xifra pròpia, tampoc no s'hi ensenya la cota, els gràfics ni la confiança de la zona del costat
    // Veredicte
    var fr = av.tapat && av.pct == null ? ['No se sap'] : frase(av.pct);
    $('f-arc').setAttribute('stroke-dasharray', (av.pct || 0) + ' 100');
    $('f-arc').style.stroke = color(av.pct);
    $('f-pct').textContent = av.pct == null ? '–' : av.pct + '\u00a0%';
    $('f-frase').textContent = fr[0];
    var exp = (ll.tipus === 'estacio' ? LW.puntEst : '') + LW.fr[frIdx(av.pct)] + ' ', fb = av.franjaDe;
    if (av.franja != null) { exp += fw(LW.franja, Math.round(av.franja), nfl(fb), nfl(fb + 100), ll.or ? fw(LW.orientat, LW.or[ll.or]) : ''); }
    if (av.local) { exp += (av.franja != null ? LW.localI : LW.localHi) + fw(LW.local, Math.round(av.local.neu)) + (av.local.dubte > 10 ? fw(LW.dubte, Math.round(av.local.dubte)) : ''); }
    if (av.tapat) { exp = av.franja != null ? exp + LW.localI + fw(LW.localTapat, Math.round(av.tapat)) : fw(LW.totTapat, Math.round(av.tapat)); }
    $('f-explica').textContent = ll.sensealt ? LW.senseAlt + ' ' : lluny ? LW.fr[0] : exp + fw(LW.imatge, LANG === 'ca' ? dataCat(diaDe(z.nom)) : dataL(diaDe(z.nom)));
    if (lluny && ll.regio) {
      var ar = document.createElement('a'); ar.href = PRE + ll.regio.href; ar.id = 'f-regio';
      ar.textContent = (LANG !== 'ca' && window.tradueix ? window.tradueix(ll.regio.frase) : ll.regio.frase) + '\u00a0→';
      $('f-explica').append(' ', ar);
    }
    if (ll.sensealt) {
      var bt = document.createElement('button'); bt.type = 'button'; bt.className = 'm-comparteix'; bt.textContent = LW.reintenta;
      bt.addEventListener('click', function () { triaPunt(ll.lat, ll.lon); }); $('f-explica').appendChild(bt);
    }
    ['g-perfil', 'g-cota'].forEach(function (id) { $(id).closest('.grafic').hidden = !!ll.sensealt || lluny; });
    // Confiança de la xifra (comu.js): dies de la imatge i part visible de la zona, la mateixa regla que la portada
    // Si no se sap (núvols), no hi ha xifra per valorar
    $('f-confianca').hidden = av.pct == null;
    if (window.confianca) {
      var za = (actual.zones || {})[z.nom];   // la zona d'on surt la xifra, també als cims a tocar del límit
      window.confianca(diaDe(z.nom), za && za.pct_sense_dades != null ? 100 - za.pct_sense_dades : actual.visible).pinta($('f-confianca'));
    }

    // Cota
    var c = ll.sensealt || lluny ? null : cotaZona(z.nom, ll.or);
    if (c && c.cota) {
      var dif = Math.round((ll.alt - cota50(c.cota)) / 10) * 10;
      $('k-cota').textContent = nf(cota50(c.cota)) + '\u00a0m';
      $('k-cota-d').textContent = (c.or ? fw(LW.vessants, LW.or[c.or]) + ' · ' : '') + fw({ ca: dif >= 0 ? 'el lloc és {0}\u00a0m per sobre' : 'el lloc és {0}\u00a0m per sota', es: dif >= 0 ? 'el lugar está {0}\u00a0m por encima' : 'el lugar está {0}\u00a0m por debajo', en: dif >= 0 ? 'the place is {0}\u00a0m above' : 'the place is {0}\u00a0m below' }[LANG] || '', nfl(Math.abs(dif)));
    } else {
      $('k-cota').textContent = ll.sensealt ? '–' : lluny ? 'Sense dades' : 'Sense cota';
      $('k-cota-d').textContent = !c ? '' : (c.or ? fw(LW.vessants, LW.or[c.or]) + ': ' : '') + cotaText(c.text);
    }

    paginaLloc(ll);
    // La resta de la fitxa (mapa, gràfics, gruix, allaus, càmeres, refugis, previsió) es fa just després que el títol i
    // el veredicte ja siguin a la pantalla: als mòbils lents, fer-ho tot dins del toc el retardava mig segon
    var resta = function () {
      if (actualLloc !== ll) { return; }   // ja s'ha triat un altre lloc
      mapaDelLloc(ll);
      if (!ll.sensealt && !lluny) { grafics(ll); }
      gruix(ll);
      bpa(ll);
      webcam(ll);
      refugis(ll);
      previsio(ll);
      if (ll.sensealt || lluny) { $('f-fusio').hidden = true; } else if (window.fusioFitxa) { window.fusioFitxa(ll.alt, ll.or, z.nom); }
      document.dispatchEvent(new CustomEvent('muntanya:lloc', { detail: ll }));
    };
    if (document.documentElement.classList.contains('app-mobil')) { requestAnimationFrame(function () { setTimeout(resta, 0); }); } else { resta(); }
    if (desat) {   // la fitxa que s'acaba d'obrir a sobre no s'emporta avall el bloc que es mirava
      if (aLloc) { bloc.scrollIntoView({ block: 'start', behavior: 'instant' }); }
      quedatALaRuta();
      return;
    }
    $('fitxa').scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    // Mentre baixa, els blocs de dalt (resposta de «Vull sortir…», mapa) encara creixen i la fitxa queda més avall:
    // si l'usuari no ha tocat res, s'hi torna a portar perquè s'aturi just al títol
    var mogut = false, atura = function () { mogut = true; };
    ['wheel', 'touchstart', 'mousedown', 'keydown'].forEach(function (ev) { window.addEventListener(ev, atura, { once: true, passive: true }); });
    // Al mòbil la fitxa s'atura sota la capçalera plegada (scroll-padding-top), no a dalt de tot: si no, quedava tapada
    var dalt = document.documentElement.classList.contains('app-mobil') ? parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0 : 0;
    [700, 1600, 3000].forEach(function (ms) {
      setTimeout(function () { var t = $('fitxa').getBoundingClientRect().top - dalt; if (!mogut && Math.abs(t) > 40) { $('fitxa').scrollIntoView({ block: 'start' }); } }, ms);
    });
  }
  // Una ruta compartida (#traca=…, #classica=…) amb un lloc desat: la fitxa de sobre encara creix uns segons i, si el navegador no
  // aguanta la posició (Safari), s'emportava la ruta avall. Mentre no s'ha tocat res des que s'ha obert, es torna al mapa de la ruta
  var mogut = false;
  ['wheel', 'touchstart', 'mousedown', 'keydown'].forEach(function (ev) { window.addEventListener(ev, function () { mogut = true; }, { once: true, passive: true }); });
  function quedatALaRuta() {
    if (!/^#(traca|classica)=/.test(location.hash)) { return; }
    var mira = function () {
      if (mogut) { return; }
      var el = $('ruta-res').hidden ? $('ruta') : $('ruta-mapa'), t = el.getBoundingClientRect().top;
      if (t < -40 || t > window.innerHeight * 0.5) { el.scrollIntoView({ block: 'start', behavior: 'instant' }); }
    }, torna = function () { [0, 700, 1600, 3000].forEach(function (ms) { setTimeout(mira, ms); }); };
    torna(); document.addEventListener('ruta:pintada', torna, { once: true });
  }
  function hashDe(ll) { return ll.id ? '#' + ll.id : '#punt=' + ll.lat.toFixed(4) + ',' + ll.lon.toFixed(4); }
  var actualLloc = null;
  // El bloc de la pàgina on porta l'enllaç, si no és un lloc: #ruta, #avui, #simulador… o una ruta (#traca=…, #classica=…)
  function blocDe(h) { return /^#(traca|classica)=/.test(h) ? $('ruta') : h.length > 1 ? document.getElementById(h.slice(1)) : null; }
  window.llocMuntanya = function () { return actualLloc; };
  window.actualMuntanya = function () { return actual; };
  window.mapaMuntanya = function () { return actual && window.mapaDeZona(actual, actualLloc && actualLloc.av && actualLloc.av.zona && actualLloc.av.zona.nom); };   // per desar el lloc (sortida.js)

  function mapaDelLloc(ll) {
    if (!mapaLloc) {
      mapaLloc = L.map('f-mapa', { scrollWheelZoom: false, zoomControl: true, maxZoom: 16 });
      var gris = (window.fonsNitid || L.tileLayer)(ICGC + 'topografic-gris/MON3857NW/{z}/{x}/{y}.png', { maxZoom: 18, attribution: window.credit('icgc-mapa') });
      var orto = (window.fonsNitid || L.tileLayer)(ICGC + 'orto/MON3857NW/{z}/{x}/{y}.png', { maxZoom: 18, attribution: window.credit('icgc-orto') });
      var topo = new window.TopoNet(ICGC + 'topografic/MON3857NW/{z}/{x}/{y}.png', { maxZoom: 18, attribution: window.credit('icgc-mapa') });
      topo.addTo(mapaLloc);
      if (window.mascaraAmbit) { window.mascaraAmbit(mapaLloc, D.zones); }   // fora de les zones, el fons en gris (comu.js)
      var capes = {};
      // De prop, la neu una mica transparent: s'hi han de llegir el relleu i els noms (a 0,85 el blau ho tapava tot)
      if (mapaNeu && mapaNeu.capes) { capes['Neu detectada'] = capaNeu(mapaNeu, 0.62).addTo(mapaLloc); }
      L.control.layers({ 'Topogràfic (ICGC)': topo, 'Topogràfic gris (ICGC)': gris, 'Ortofoto (ICGC)': orto }, capes, { collapsed: true }).addTo(mapaLloc);
      mapaLloc.capaLloc = L.layerGroup().addTo(mapaLloc);
      if (window.Punt) { window.Punt.activa(mapaLloc); }
      $('f-3d').addEventListener('click', function () {
        var l = actualLloc; if (l && window.Punt) { window.Punt.obre3d(l.lat, l.lon, { nom: l.tipus === 'punt' ? '' : l.nom }); }
      });
    }
    var zMapa = ll.av && ll.av.zona && ll.av.zona.nom, falta = document.querySelector('#fitxa .llegenda-neu .ln-falta');
    if (falta) { falta.hidden = !(window.partNoVista && window.partNoVista(actual, zMapa)); }       // la del lloc: només si falta a la seva zona
    var foraMapa = !!zMapa && esFora(ll, ll.av.zona);   // allà el mapa no hi té neu, i la xifra tampoc no surt del cercle
    $('f-data-mapa').closest('.peu').hidden = foraMapa;
    $('f-data-mapa').textContent = actual.mapa ? dataLlarga(diaDe(ll.av && ll.av.zona && ll.av.zona.nom)) : '–';   // «7 de desembre»: sense abreviatura, la frase ja acaba amb punt
    mapaLloc.capaLloc.clearLayers();
    L.circle([ll.lat, ll.lon], { radius: 500, color: '#f97316', weight: 2, fill: false, dashArray: '5 5', className: 'll-radi' }).addTo(mapaLloc.capaLloc);
    L.circleMarker([ll.lat, ll.lon], { radius: 7, color: '#fff', weight: 2, fillColor: '#f97316', fillOpacity: 1 }).addTo(mapaLloc.capaLloc);
    setTimeout(function () { mapaLloc.invalidateSize(); mapaLloc.setView([ll.lat, ll.lon], 13); }, 50);
  }

  function estilGrafic() { var f = fosc(); return { c: f ? '#9aabc2' : '#5b6475', gr: f ? 'rgba(154,171,194,.15)' : 'rgba(91,100,117,.12)' }; }
  function grafics(ll) {
    var s = estilGrafic(), z = ll.av.zona.nom, p = perfilZona(z), or = ll.or && p && p[ll.or] ? ll.or : 'total';
    var i = Math.max(0, Math.min(p.franges.length - 1, Math.floor((ll.alt - 1000) / 100)));
    while (i > 0 && p[or][i] == null) { i--; }
    $('f-perfil-t').textContent = '% nevat per altitud · ' + z + (or !== 'total' ? ' · ' + fw(LW.vessantsMin, LW.or[or]) : '');
    // Els dos gràfics es creen quan són a prop de la pantalla (comu.js graficProper): la fitxa surt abans en tocar un lloc
    var cfgPerfil = {
      type: 'bar',
      data: { labels: p.franges.map(function (f) { return f.replace('-', '–') + '\u00a0m'; }),
        datasets: [{ data: p[or], borderRadius: 3,
          backgroundColor: p.franges.map(function (f, k) { return k === i ? '#f97316' : (fosc() ? 'rgba(90,162,255,.7)' : 'rgba(31,111,235,.65)'); }) }] },
      options: { indexAxis: 'y', maintainAspectRatio: false, animation: { duration: 400 },
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: function (c) { return c.raw + '\u00a0% nevat'; } } } },
        scales: { x: { min: 0, max: 100, ticks: { color: s.c, callback: function (v) { return v + '\u00a0%'; } }, grid: { color: s.gr } },
                  y: { reverse: true, ticks: { color: s.c, autoSkip: true, font: { size: 11 } }, grid: { display: false } } } }
    };
    var creaPerfil = function () { if (grafPerfil) { grafPerfil.destroy(); } grafPerfil = new Chart($('g-perfil'), cfgPerfil); };
    if (window.graficProper) { graficProper($('g-perfil'), creaPerfil); } else { creaPerfil(); }

    // Cota de la temporada (serie.json) amb l'altitud del lloc
    // serie.json (~70 KB) només es baixa quan s'obre la primera fitxa, no en carregar la pàgina
    var pintaCotaTemp = function () {
      var C = LW.cota, DIA = 864e5, SOSTRE = 3200, TERRA = 1000;
      var ara = new Date(actual.data), any = ara.getMonth() >= 7 ? ara.getFullYear() : ara.getFullYear() - 1, inici = any + '-10-01';
      // Cada imatge, tal com la calcula actualitza_neu.py: cota en metres, o «sense cota» amb el motiu (cota_text).
      // Es dibuixa sense inventar res: rectes entre imatges, i els dies sense neu contínua fins a 3.200 m no tenen cota
      // (triangles a dalt de tot), en lloc de fer-los passar per una cota de 3.100 m que no existeix.
      var punts = [], sense = [], ultim = null;
      (D.serie.dies || []).forEach(function (d) {
        if (d.data < inici) { return; }
        var zz = d.zones[z]; if (!zz) { return; }
        var o = or !== 'total' && zz.orient && zz.orient[or] ? zz.orient[or] : zz, t = String(o.cota_text || ''), x = new Date(d.data).getTime();
        if (o.cota != null) { punts.push({ x: x, y: Math.min(SOSTRE, Math.max(TERRA, o.cota)) }); ultim = { data: d.data, v: o.cota }; }
        else if (/^</.test(t)) { punts.push({ x: x, y: TERRA, baix: true }); ultim = { data: d.data, baix: true }; }
        else if (/^>/.test(t) || /50|fiable/.test(t)) { punts.push({ x: x, y: null }); sense.push({ x: x, y: SOSTRE }); ultim = { data: d.data, sense: true }; }
        // «dades insuficients»: la imatge no diu res d'aquesta zona i no es dibuixa
      });
      // L'eix arriba fins a dues setmanes després d'avui i s'allarga amb la temporada (abans sempre fins al juny)
      var primer = punts.length ? punts[0].x : Date.now();
      var ini = new Date(any, primer < new Date(any, 10, 1).getTime() ? 9 : 10, 1).getTime(), juny = new Date(any + 1, 5, 1).getTime();
      var darrer = punts.length ? punts[punts.length - 1].x : ini;
      var fi = Math.min(juny, Math.max(ini + 61 * DIA, Math.max(darrer, Math.min(Date.now(), juny)) + 14 * DIA));
      var del = ll.tipus === 'cim' ? C.del.cim : C.del.lloc;
      $('f-cota-t').textContent = fw(C.titol, $('f-nom').textContent, nfl(ll.alt));
      $('f-cota-z').textContent = z + (or !== 'total' ? ', ' + fw(LW.vessantsMin, LW.or[or]) : '');
      var fr = $('f-cota-f');
      if (ultim) {
        var avuiM = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' }), llista = ultim.data === avuiM ? C.avui : C.dia;
        var dif = ultim.v != null ? ll.alt - cota50(ultim.v) : 0, k = ultim.baix ? 4 : ultim.sense ? 3 : Math.abs(dif) < 30 ? 2 : dif > 0 ? 0 : 1;
        fr.textContent = fw(llista[k], nfl(cota50(ultim.v || 0)), nfl(Math.round(Math.abs(dif) / 10) * 10), del, dataLlarga(ultim.data));
        fr.hidden = false;
      } else { fr.hidden = true; }
      $('f-cota-peu').textContent = fw(C.peu, del) + (sense.length ? C.peuSense : '');
      var blau = fosc() ? '#5aa2ff' : '#1f6feb', farcit = fosc() ? 'rgba(90,162,255,.28)' : 'rgba(31,111,235,.2)', gris = fosc() ? '#8a9ab0' : '#7b8494';
      var cfgCota = {
        type: 'line',
        data: { datasets: [
          // Franja blava entre la cota i l'altitud del lloc, només quan la cota és per sota (el lloc té neu)
          { label: C.linia, data: punts, borderColor: blau, backgroundColor: farcit, fill: { target: { value: ll.alt }, below: farcit, above: 'rgba(0,0,0,0)' }, tension: 0, cubicInterpolationMode: 'default', spanGaps: false, pointRadius: 3, pointHoverRadius: 5, pointBackgroundColor: blau, borderWidth: 2 },
          { label: ll.nom + ' (' + nfl(ll.alt) + '\u00a0m)', data: [{ x: ini, y: ll.alt }, { x: fi, y: ll.alt }], borderColor: '#f97316', backgroundColor: 'rgba(0,0,0,0)', borderDash: [6, 5], pointRadius: 0, pointHoverRadius: 0, borderWidth: 2, fill: false },
          { label: C.sense, data: sense, showLine: false, pointStyle: 'triangle', pointRadius: 5, pointHoverRadius: 7, borderColor: gris, backgroundColor: gris, clip: false, fill: false }
        ].filter(function (ds, i) { return i < 2 || sense.length; }) },
        options: { maintainAspectRatio: false, animation: { duration: 400 }, interaction: { mode: 'nearest', intersect: false },
          layout: { padding: { top: 6 } },
          plugins: { legend: { labels: { color: s.c, boxWidth: 14 } },
            tooltip: { filter: function (it) { return it.datasetIndex !== 1; },
              callbacks: { title: function (it) { var d = new Date(it[0].raw.x); return d.getDate() + ' ' + MESOS[d.getMonth()]; },
                label: function (c) { return c.datasetIndex === 2 ? C.sense : c.raw.baix ? C.baix : C.linia + ': ' + nfl(cota50(c.raw.y)) + '\u00a0m'; } } } },
          scales: { x: { type: 'time', min: ini, max: fi, time: { unit: 'month' }, ticks: { color: s.c, callback: function (v) { return MESOS[new Date(v).getMonth()]; } }, grid: { color: s.gr } },
                    y: { min: TERRA, max: SOSTRE, afterBuildTicks: function (ax) { ax.ticks = [1000, 1500, 2000, 2500, 3000].map(function (v) { return { value: v }; }); }, ticks: { color: s.c, callback: function (v) { return nfl(v) + '\u00a0m'; } }, grid: { color: s.gr } } } }
      };
      var creaCota = function () { if (grafCota) { grafCota.destroy(); } grafCota = new Chart($('g-cota'), cfgCota); };
      if (window.graficProper) { graficProper($('g-cota'), creaCota); } else { creaCota(); }
    };
    if (D.serie) { pintaCotaTemp(); } else { carregaSerie().then(function () { if (actualLloc === ll) { pintaCotaTemp(); } }); }
  }

  // Gruix: la mateixa tria que la fitxa de cada lloc (gruix.js, propera), perquè el mateix lloc no digui dos gruixos: l'estació
  // més propera (amb la mateixa mesura: a la Molina, dues són a 19,2 km) d'entre les de 1.900 m o més, de la XEMA o d'Andorra, sense les que són en una carena escombrada pel vent
  // («vent» a dades/gruix_v6.json; prova_planificador.py comprova que són les mateixes). Una sola diferència: la pàgina del lloc també se
  // salta l'estació que en les últimes 24 h ha fet un salt de més de 20 cm entre lectures (xema-mapa.js, est.salt), que és molt rar
  var ALT_ESTACIO = 1900, ESCOMBRADES = ['Z7', 'ZB', '99130019', '99130024'], ANDORRA = 'https://raw.githubusercontent.com/Martiroca99/nivomarti/andorra-ara/estacions.json';
  function gruixAndorra() {   // si falla, queden les de la XEMA
    return json(ANDORRA).then(function (d) {
      return d.estacions.map(function (e) {
        var u = gruixAra(netejaGruix(e.gruix.map(function (p) { return { x: p[0] * 1000, y: p[1] }; })));
        return u && Date.now() - u.x <= MASSA_VELL_H * 3600000 ? { codi: e.codi, nom: e.nom, alt: e.alt, lat: e.lat, lon: e.lon, g: { val: u.y, t: new Date(u.x) } } : null;
      }).filter(Boolean);
    }).catch(function () { return []; });
  }
  var xema = null, MASSA_VELL_H = 12, VELL_H = 3;   // una lectura de més de 12 h no és el gruix d'ara; de més de 3, només si no n'hi ha cap de més nova (com xema-mapa.js)
  function carregaXema() {
    if (xema) { return xema; }
    var andorra = gruixAndorra();
    var pet = xema = window.lecturesGruix(Date.now() - 4 * 86400000)   // 4 dies: per trobar-hi trams validats (netejaGruix)
      .then(function (r) {
        var series = {}, ult = {};   // sèrie de 4 dies per estació, sense els pics impossibles del sensor; ens quedem l'última (com a meteo.cat)
        r.forEach(function (l) { (series[l.codi_estacio] = series[l.codi_estacio] || []).push({ x: new Date(l.data_lectura.replace(/\.\d+$/, '') + 'Z').getTime(), y: Number(l.valor_lectura), v: l.codi_estat === 'V' }); });
        Object.keys(series).forEach(function (c) { var s = netejaGruix(series[c]), u = gruixAra(s); if (u && Date.now() - u.x <= MASSA_VELL_H * 3600000) { ult[c] = { val: u.y, t: new Date(u.x) }; } });
        var codis = Object.keys(ult); if (!codis.length) { return andorra; }
        return Promise.all([Promise.race([andorra, new Promise(function (ok) { setTimeout(function () { ok(null); }, 3000); })]), socrata(XEMA_ESTACIONS, { $where: "codi_estacio in ('" + codis.join("','") + "')", $limit: 500 }).then(function (es) {
          return es.map(function (e) { return { codi: e.codi_estacio, nom: String(e.nom_estacio).replace(/\s*\([\d.]+ m\)/g, ''), alt: window.altXema(e.altitud), lat: Number(e.latitud), lon: Number(e.longitud), g: ult[e.codi_estacio] }; })
            .filter(function (e) { return isFinite(e.lat); });
        })]).then(function (r) {
          // Les d'Andorra no poden fer esperar la resta: si arriben més tard, s'hi afegeixen i es torna a triar
          if (!r[0]) { andorra.then(function (l) { if (l.length && xema === pet) { xema = Promise.resolve(r[1].concat(l)); if (actualLloc) { gruix(actualLloc, true); } } }); }
          return r[1].concat(r[0] || []);
        });
      });
    pet.catch(function () { if (xema === pet) { xema = null; } });   // error de xarxa: el lloc següent ho torna a provar
    return pet;
  }
  // En directe (comu.js xemaViu): cada 10 min es tornen a demanar les lectures i es repinta el gruix del lloc obert
  var xemaViuApuntat = false;
  function gruix(ll, refresc) {
    if (!xemaViuApuntat && window.xemaViu) { xemaViuApuntat = true; xemaViu(function () { if (actualLloc) { xema = null; gruix(actualLloc, true); } }); }
    if (!refresc) { $('k-gruix').textContent = '…'; $('k-gruix-d').textContent = 'Consultant la XEMA'; }
    carregaXema().then(function (es) {
      if (actualLloc !== ll) { return; }
      var bones = es.filter(function (e) { e.km = Math.hypot((e.lon - ll.lon) * 82.1, (e.lat - ll.lat) * 111.3); return e.alt >= ALT_ESTACIO && e.km <= 40 && ESCOMBRADES.indexOf(e.codi) < 0; })
        .sort(function (a, b) { return a.km - b.km; });
      var best = bones.filter(function (e) { return Date.now() - e.g.t <= VELL_H * 3600000; })[0] || bones[0];
      if (!best) { $('k-gruix').textContent = '–'; $('k-gruix-d').textContent = 'Cap estació amb gruix a prop'; return; }
      var h = Math.round((Date.now() - best.g.t) / 3600000);
      $('k-gruix').innerHTML = nf(best.g.val) + '<span class="unitat">cm</span>';
      // Trossos separats perquè idioma.js els pugui traduir (el nom de l'estació no es tradueix)
      var kd = $('k-gruix-d'), sp = function (t) { var e = document.createElement('span'); e.textContent = t; return e; };
      kd.textContent = best.nom + ' ';
      kd.appendChild(sp('(' + nf(best.alt) + '\u00a0m, a ' + nf(best.km) + '\u00a0km)'));
      kd.appendChild(document.createTextNode(' · '));
      kd.appendChild(sp(h < 1 ? 'fa menys d\'1\u00a0h' : 'fa ' + h + '\u00a0h'));
    }).catch(function () { if (refresc) { return; } $('k-gruix').textContent = '–'; $('k-gruix-d').textContent = 'No s\'han pogut obtenir les dades'; });
  }

  // BPA de la zona
  var bpaP = null, bpaDia = null, bpaGrau = 0;
  // Fora de les zones de l'ICGC (marge d'1,5 km per als cims de la carena, com scripts/llocs.py): no se'n dona cap grau
  function foraBpa(ll) { return esFora(ll, ll.av.zona); }
  // Pàgina oberta des d'ahir: en tornar-hi es demana el butlletí d'avui
  function bpaNouDia() { if (!document.hidden && actualLloc && bpaDia && bpaDia !== Bpa.avui()) { bpa(actualLloc); } }
  document.addEventListener('visibilitychange', bpaNouDia);
  window.addEventListener('pageshow', bpaNouDia);
  function bpa(ll) {
    var avui = Bpa.avui();
    bpaGrau = 0;
    if (foraBpa(ll)) {
      $('k-bpa').textContent = '–'; $('k-bpa-d').innerHTML = '<span translate="no">' + esc(LW.bpaFora) + '</span>';
      $('f-bpa').innerHTML = '<p class="peu" translate="no">' + esc(LW.bpaForaD) + ' <a href="https://www.meteo.ad/estatneu" target="_blank" rel="noopener">Andorra (meteo.ad)</a>, <a href="https://meteofrance.com/meteo-montagne" target="_blank" rel="noopener">' + LW.bpaAltres[0] + ' (Météo-France)</a> ' + LW.bpaAltres[1] + ' <a href="https://www.aemet.es/es/eltiempo/prediccion/montana/boletin_peligro_aludes" target="_blank" rel="noopener">' + LW.bpaAltres[2] + ' (AEMET)</a>.</p>';
      document.dispatchEvent(new CustomEvent('muntanya:bpa', { detail: ll }));
      return;
    }
    if (bpaDia !== avui) { bpaP = null; bpaDia = avui; }
    var pet = bpaP = bpaP || json(BPA_API + avui + ';1').then(function (b) { return Bpa.vigents(b); });
    $('k-bpa').textContent = '…'; $('k-bpa-d').textContent = '';
    pet.then(function (zones) {
      if (actualLloc !== ll) { return; }
      var clau = norm(ll.av.zona.nom).slice(0, 8);
      var z = (zones || []).filter(function (x) { return norm(x.nom_zona).slice(0, 8) === clau; })[0];
      if (!z) { throw new Error('zona'); }
      var g = bpaGrau = Bpa.grau(z);
      $('k-bpa').innerHTML = g ? '<span class="m-grau g' + g + '" style="background:' + GRAUS[g][1] + '">' + g + '</span> ' + GRAUS[g][0] : 'Sense grau';
      $('k-bpa-d').innerHTML = g ? (Bpa.frase(z) || esc(z.nom_zona)) : 'Nota informativa: llegeix-la al butlletí';
      var probs = (z.problems || []).slice().sort(function (a, b) { return (a.priority || 9) - (b.priority || 9); })
        .map(function (p) { return '<span>' + esc(p.tipus_situacio) + '</span>'; }).join('');
      var txt = [['Perill', z.perill_text], ['Estat del mantell', z.text_estat_mantell], ['Distribució', z.text_distribucio], ['Tendència', z.text_tendencia], ['', z.nota_text]]
        .filter(function (t) { return t[1] && String(t[1]).trim(); })
        .map(function (t) { return '<p>' + (t[0] ? '<b>' + t[0] + ':</b> ' : '') + '<span lang="ca" translate="no">' + Bpa.text(String(t[1]).trim()) + '</span></p>'; }).join(''); if (txt) { txt += (document.documentElement.lang || 'ca').slice(0, 2) !== 'ca' ? '<p class="peu bpa-nota-ca">Text oficial de l\'ICGC, només en català.</p>' : ''; }  // el text del butlletí no es tradueix (lang="ca")
      $('f-bpa').innerHTML = '<div class="bpa-grau">' + (g ? '<div class="num g' + g + '" style="' + (g < 5 ? 'background:' + GRAUS[g][1] : '') + '">' + g + '</div>' : '<div class="num g0">–</div>') +
        '<div class="nom">' + (g ? GRAUS[g][0] : 'Sense grau') + '<span class="sub">' + esc(z.nom_zona) + ' · butlletí ' + dEl('del', dataCat(z.databutlleti || avui)) + '</span></div></div>' +
        (probs ? '<div class="bpa-problemes">' + probs + '</div>' : '') + (txt ? '<details class="plec"><summary>Llegeix el butlletí</summary>' + txt + '</details>' : '') +
        '<p class="peu"><a href="https://bpa.icgc.cat/" target="_blank" rel="noopener">Butlletí complet a bpa.icgc.cat →</a></p>';
      document.dispatchEvent(new CustomEvent('muntanya:bpa', { detail: ll }));   // el dia de la sortida (assistent.js) hi posa el d'un altre dia
    }).catch(function (e) {
      if (!(e && e.fins) && bpaP === pet) { bpaP = null; }   // error de xarxa: el lloc següent ho torna a provar
      if (actualLloc !== ll) { return; }
      var caducat = e && e.fins ? Bpa.motiu(e) : '';   // un butlletí caducat no és un error de càrrega: es diu quin dia va caducar
      $('k-bpa').textContent = '–'; $('k-bpa-d').innerHTML = caducat ? '<span translate="no">' + esc(caducat) + '</span>' : 'Consulta bpa.icgc.cat';
      $('f-bpa').innerHTML = caducat ? '<p class="peu" translate="no">' + esc(caducat).replace('bpa.icgc.cat', '<a href="https://bpa.icgc.cat/" target="_blank" rel="noopener">bpa.icgc.cat</a>') + '</p>' : '<p class="carregant error">No s\'ha pogut carregar el butlletí d\'aquesta zona. <a href="https://bpa.icgc.cat/" target="_blank" rel="noopener">Obre bpa.icgc.cat</a>.</p>';
      document.dispatchEvent(new CustomEvent('muntanya:bpa', { detail: ll }));
    });
  }

  function webcam(ll) {
    var best = null, sc = 1e9;
    WEBCAMS.forEach(function (c) { var d = km(ll.lat, ll.lon, c[2], c[3]), s = d + (ll.alt == null ? 0 : Math.abs(c[4] - ll.alt) / 150); if (s < sc) { sc = s; best = c; best.km = d; } });
    if (!best || best.km > 35) { $('f-cam').innerHTML = '<p class="carregant">No hi ha cap webcam a prop d\'aquest lloc.</p>'; return; }
    var r = Math.floor(Date.now() / 600000);
    $('f-cam').innerHTML = '<a class="webcam" href="' + CAMS + best[0] + '.jpg?r=' + r + '" target="_blank" rel="noopener" title="Obre la imatge a mida completa">' +
      '<img alt="' + esc(best[1]) + '" src="' + CAMS + best[0] + '-mini.jpg?r=' + r + '" onerror="this.parentNode.innerHTML=\'<p class=&quot;carregant error&quot;>La webcam no respon ara mateix.</p>\'">' +
      '<div class="peu-cam"><b>' + esc(best[1]) + '</b><span>' + nf(best[4]) + '\u00a0m · a ' + nf(best.km) + '\u00a0km del lloc</span></div></a>' +
      '<p class="peu"><span>La imatge s\'actualitza cada pocs minuts.</span> ' + window.credit('p4e') + '</p>';
  }

  // Refugis a prop (dades/refugis.json, d'OpenStreetMap amb scripts/refugis_osm.py): els 3 més propers en 25 km,
  // amb l'enllaç a la predicció del Meteocat per a refugis i a la web del refugi, i la neu del satèl·lit al voltant
  var REFUGIS_MAX_KM = 25, REFUGIS_N = 3, refugisDades = null;
  function refugis(ll) {
    var cont = $('f-refugis');
    if (!refugisDades) { refugisDades = json('dades/refugis.json').then(function (r) { return r.refugis || []; }).catch(function () { refugisDades = null; return null; }); }
    Promise.all([refugisDades, llP]).then(function (d) {
      var llista = d[0];
      if (actualLloc !== ll) { return; }
      if (!llista) { cont.innerHTML = '<p class="carregant error">No s\'ha pogut carregar la llista de refugis. Torna-ho a provar més tard.</p>'; return; }
      var a_prop = llista.map(function (r) { return { r: r, km: km(ll.lat, ll.lon, r[1], r[2]) }; })
        .filter(function (x) { return x.km <= REFUGIS_MAX_KM; })
        .sort(function (a, b) { return a.km - b.km; }).slice(0, REFUGIS_N);
      if (!a_prop.length) { cont.innerHTML = '<p class="carregant">No hi ha cap refugi a menys de 25\u00a0km d\'aquest lloc.</p>'; return; }
      cont.innerHTML = a_prop.map(function (x) {
        var r = x.r, dif = r[3] != null && ll.alt != null ? r[3] - ll.alt : null;
        var aqui = x.km < 1 && (dif == null || Math.abs(dif) < 100);   // les coordenades dels llocs són aproximades
        var zr = zonaDe(r[1], r[2]), neu = zr && zr.dins ? neuLocal(r[1], r[2], 500) : null;   // fora de l'àrea d'estudi no hi ha mapa de neu
        var dist = aqui ? '<span>És aquest mateix lloc</span>' :
          '<span>a ' + nf(x.km, x.km < 10 ? 1 : 0) + '\u00a0km</span>' + (dif == null || Math.abs(dif) < 50 ? '' : '<span>' + nf(Math.abs(dif)) + (dif > 0 ? ' m més amunt' : ' m més avall') + '</span>');
        var enll = (r[5] ? '<a href="https://www.meteo.cat/prediccio/pirineu/refugis/' + encodeURIComponent(r[5]) + '" target="_blank" rel="noopener">Predicció del Meteocat →</a>' : '') +
          (r[4] ? '<a href="' + esc(r[4]) + '" target="_blank" rel="noopener">Web del refugi →</a>' : '');
        var pag = Object.keys(LL && LL.refugis || {}).filter(function (k) { return km(LL.refugis[k].lat, LL.refugis[k].lon, r[1], r[2]) < 0.4; })[0], nomR = esc(r[0]);
        if (pag) { nomR = '<a href="' + PRE + 'refugis/' + pag + '.html">' + nomR + '</a>'; }
        return '<div class="m-refugi"><div class="m-refugi-cap"><b translate="no">' + nomR + '</b>' + (r[3] != null ? '<span class="m-refugi-alt">' + nf(r[3]) + '\u00a0m</span>' : '') + '</div>' +
          '<div class="m-refugi-dades">' + dist + '</div>' + (neu && neu.dubte <= 30 ? '<span class="m-refugi-neu" title="Terreny nevat en un radi de 500\u00a0m del refugi, segons l\'última imatge Sentinel-2">' + nf(Math.round(neu.neu)) + '\u00a0% nevat al voltant</span>' : '') +
          '<div class="m-refugi-enllacos">' + enll + '</div></div>';
      }).join('');
    });
  }

  // Previsió: no en fem de pròpia. La secció enllaça la predicció oficial del Meteocat (Meteomuntanya i Pirineu).
  function previsio(ll) {
    $('p-nom').textContent = ll.nom;
  }

  // ---------- Pàgines dels cims i estacions (scripts/llocs.py, dades/llocs.json) ----------
  var LL = null, PRE = LANG === 'ca' ? '' : LANG + '/';
  function colorLl(p) { return p == null ? '#8a94a6' : color(p); }
  function pintaLlocs() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-ll]'), function (a) {
      var k = a.getAttribute('data-ll').split('/'), c = LL[k[0]] && LL[k[0]][k[1]], b = a.querySelector('b');
      if (!c) { a.hidden = true; return; }
      if (b) { b.textContent = c.pct == null ? '–' : nfl(c.pct) + '\u00a0%'; b.style.color = colorLl(c.pct); }
      if (LL.est && c.pct != null) { a.title = fw(LW.imatge, dataL(c.data || LL.data)).slice(2); }   // cada lloc, amb la seva imatge
      if (c.pct != null) { a.style.setProperty('--p', c.pct + '%'); a.style.setProperty('--c', colorLl(c.pct)); }   // barra fina de la llista
    });
  }
  // De la fitxa al planificador, amb aquest lloc com a destí (ruta.js)
  $('f-ruta').querySelector('a').addEventListener('click', function (e) {
    if (!actualLloc || !window.planificaFins) { return; }
    e.preventDefault(); window.planificaFins(actualLloc);
  });
  function paginaLloc(ll) {
    $('f-frase').removeAttribute('translate');
    $('f-ruta').hidden = ll.tipus !== 'cim' && ll.tipus !== 'refugi';
    var el = $('f-pagina'), k = { cim: 'cims', estacio: 'estacions', refugi: 'refugis' }[ll.tipus], idp = String(ll.id).replace(/^ref-/, '');
    var c = LL && LL[k] && LL[k][idp];
    el.hidden = !c;
    if (!c) { return; }
    // Un refugi dins del bosc: «sense neu» diria més del que veu el satèl·lit. Les mateixes frases que a la seva pàgina (llocs_pagines.py, BOSC_DENS)
    if (ll.tipus === 'refugi' && c.bosc >= 50 && c.pct != null && c.pct < 15) {
      $('f-frase').setAttribute('translate', 'no');
      $('f-frase').textContent = LW.frBosc[c.pct ? 1 : 0];
      $('f-explica').textContent = $('f-explica').textContent.replace(LW.fr[4], fw(LW.bosc, c.bosc));
    }
    var a = el.querySelector('a');
    a.href = PRE + k + '/' + idp + '.html';
    a.textContent = k === 'estacions' && c.pct == null ? { ca: 'Pàgina de l\'estació →', es: 'Página de la estación →', en: 'Resort page →' }[LANG]
      : k === 'refugis' ? { ca: 'Gruix estimat i comparació amb altres anys\u00a0→', es: 'Espesor estimado y comparación con otros años\u00a0→', en: 'Estimated depth and comparison with other years\u00a0→' }[LANG]
      : k === 'cims' ? { ca: 'Compara-ho amb altres anys\u00a0→', es: 'Compáralo con otros años\u00a0→', en: 'Compare with other years\u00a0→' }[LANG]
      : fw({ ca: 'A les pistes hi ha neu al {0}\u00a0% · pàgina de l\'estació →', es: 'En las pistas hay nieve en el {0}\u00a0% · página de la estación →', en: 'Snow on {0}\u00a0% of the pistes · resort page →' }[LANG], c.pct == null ? '–' : nfl(c.pct));
    a.setAttribute('translate', 'no');
  }
  var llP = json('dades/llocs.json').then(function (d) { LL = window.llocsVista(d); pintaLlocs(); if (actualLloc) { paginaLloc(actualLloc); } }).catch(function () {});

  // ---------- Rànquing ----------
  function ranquing() {
    var l = LLOCS.filter(function (x) { return x.av.pct != null; }).sort(function (a, b) { return b.av.pct - a.av.pct || b.alt - a.alt; });
    var VISIBLES = 12;
    $('r-llista').innerHTML = l.map(function (x, k) {
      return '<button type="button" class="m-fila" data-id="' + x.id + '"' + (k >= VISIBLES ? ' hidden' : '') + '><span class="m-pos">' + (k + 1) + '</span>' +
        '<span class="m-nom">' + esc(x.nom) + '<small>' + TIPUS[x.tipus] + ' · ' + nf(x.alt) + '\u00a0m' + (actual.est ? ' · <span translate="no">' + diaCurt(diaDe(x.av.zona.nom)) + '</span>' : '') + '</small></span>' +
        '<span class="m-barra"><i style="width:' + x.av.pct + '%;background:' + color(x.av.pct) + '"></i></span><span class="m-val">' + x.av.pct + '\u00a0%</span></button>';
    }).join('');
    var mes = $('r-mes');
    if (mes) {
      mes.hidden = l.length <= VISIBLES;
      mes.textContent = 'Mostra\'ls tots (' + l.length + ')';
      mes.onclick = function () {
        Array.prototype.forEach.call($('r-llista').querySelectorAll('.m-fila[hidden]'), function (b) { b.hidden = false; });
        mes.hidden = true;
      };
    }
    Array.prototype.forEach.call($('r-llista').querySelectorAll('.m-fila'), function (b) {
      b.addEventListener('click', function () { mostra(perId(b.getAttribute('data-id'))); });
    });
  }
  function perId(id) { return LLOCS.filter(function (x) { return x.id === id; })[0]; }

  // ---------- Cerca, filtres i enllaços ----------
  function initCerca() {
    var dl = $('m-llista');
    // Les etiquetes del desplegable són atributs: el traductor no les veu, així que van en l'idioma de la pàgina
    var TIPUS_L = { es: { cim: '⛰ Cumbre', estacio: '⛷ Estación de esquí', refugi: '⌂ Refugio' }, en: { cim: '⛰ Summit', estacio: '⛷ Ski resort', refugi: '⌂ Hut' } }[LANG] || TIPUS;
    var NO_TROBAT = { es: 'No hay ningún lugar con este nombre. Prueba con otro o toca el mapa.', en: 'No place with that name. Try another or tap the map.' }[LANG] || 'No hi ha cap lloc amb aquest nom. Prova\'n un altre o toca el mapa.';
    LLOCS.forEach(function (x) { var o = document.createElement('option'); o.value = x.nom; o.label = (TIPUS_L[x.tipus] || TIPUS[x.tipus]) + ' · ' + (LANG === 'en' ? Number(x.alt).toLocaleString('en-GB') : nf(x.alt)) + '\u00a0m'; dl.appendChild(o); });
    var tancaTeclat = false;
    function busca() {
      var cerca = $('m-cerca'), q = norm(cerca.value); if (!q || tancaTeclat) { return; }
      var t = LLOCS.filter(function (x) { return norm(x.nom) === q; })[0] || LLOCS.filter(function (x) { return norm(x.nom).indexOf(q) >= 0; })[0];
      if (t) {
        cerca.setCustomValidity('');
        // Al mòbil, tanca el teclat en anar a la fitxa (si no, tapa mitja pantalla); el «change» del blur no torna a buscar
        mostra(t);
        if (document.documentElement.classList.contains('app-mobil')) { tancaTeclat = true; cerca.blur(); tancaTeclat = false; }
      }
      else { buscaFora(cerca, cerca.value); }
    }
    // Els cims, colls, refugis i pobles que no tenen fitxa: la mateixa llista que el planificador (ruta-desti.js), que només es baixa si cal
    var buscant = '';
    function buscaFora(cerca, q) {
      if (buscant === q) { return; }   // Retorn i, tot seguit, «change»
      buscant = q;
      var meu = ++tornTria;   // el racó que s'està obrint sol ja no ha de passar davant del que es busca
      var no = function () { if (cerca.setCustomValidity) { cerca.setCustomValidity(NO_TROBAT); cerca.reportValidity(); } };
      (window.RutaDesti ? window.RutaDesti.cerca(q) : Promise.resolve([])).catch(function () { return []; }).then(function (l) {
        buscant = '';
        if (cerca.value !== q || meu !== tornTria) { return; }   // mentrestant ha escrit o triat una altra cosa
        var p = l[0]; if (!p) { no(); return; }
        var t = LLOCS.filter(function (x) { return km(x.lat, x.lon, p.lat, p.lon) < 0.15 && (x.tipus === p.tipus || norm(x.nom) === norm(p.nom)); })[0];
        if (t) { mostra(t); } else { triaPunt(p.lat, p.lon, false, { nom: p.nom, alt: p.alt, tipus: p.tipus }); }
        if (document.documentElement.classList.contains('app-mobil')) { tancaTeclat = true; cerca.blur(); tancaTeclat = false; }
      });
    }
    $('m-cerca').addEventListener('input', function () { if (this.setCustomValidity) { this.setCustomValidity(''); } });
    $('m-cerca').addEventListener('change', busca);
    $('m-cerca').addEventListener('keydown', function (e) { if (e.key === 'Enter') { busca(); } });
    Array.prototype.forEach.call(document.querySelectorAll('.m-filtre'), function (b) {
      b.addEventListener('click', function () {
        filtre = b.getAttribute('data-tipus');
        Array.prototype.forEach.call(document.querySelectorAll('.m-filtre'), function (x) { x.classList.toggle('actiu', x === b); x.setAttribute('aria-pressed', x === b); });
        pintaMarques();
      });
    });
    $('f-comparteix').addEventListener('click', function () {
      // L'adreça del lloc obert, no la del navegador: un clic a «Previsió» o «Avui» hi deixa el nom d'aquell bloc
      var b = $('f-comparteix'), u = actualLloc ? location.href.split('#')[0] + hashDe(actualLloc) : location.href;
      (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(function () { b.textContent = 'Enllaç copiat ✓'; }, function () { b.textContent = u; })
        .then(function () { setTimeout(function () { b.textContent = 'Copia l\'enllaç'; }, 2500); });
    });
  }
  // També un lloc (#pica-estats): en tornar enrere des de «Fitxa completa del punt» es torna a veure el lloc d'abans
  window.addEventListener('hashchange', function () { if (actual) { obreHash(location.hash); } });
  // Un enllaç enganxat des d'un xat pot arribar amb la coma o els espais codificats, amb paràmetres al darrere o amb majúscules.
  // Fora del voltant del Pirineu (coordenades girades o mal copiades) no hi ha res a ensenyar: s'obre com sense enllaç
  function obreHash(h, desat) {
    var t = String(h || '').replace(/^#/, ''); if (!t) { return false; }
    try { t = decodeURIComponent(t.replace(/\+/g, ' ')); } catch (e) { /* es llegeix tal com ve */ }
    var m = t.match(/^punt=\s*(-?\d{1,3}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*(?:$|[&?])/i);
    if (m) {
      var la = Number(m[1]), lo = Number(m[2]);
      if (la < 40 || la > 45 || lo < -3 || lo > 5) { return false; }
      // El teu racó, si és un lloc que es va trobar pel nom: l'adreça només en porta les coordenades
      var rc = window.Raco && window.Raco.llegeix(), seu = rc && rc.hash === '#punt=' + la.toFixed(4) + ',' + lo.toFixed(4) && !/\d\.\d{4}, /.test(rc.nom);
      triaPunt(la, lo, desat, seu ? { nom: rc.nom, alt: rc.alt, tipus: rc.trobat } : null); return true;
    }
    var ll = perId(t.split(/[&?]/)[0].trim().toLowerCase()); if (ll) { mostra(ll, desat); return true; }
    return false;
  }

  // ---------- Arrencada ----------
  var serieP = null, errorMapa = null;
  function carregaSerie() { serieP = serieP || dadesNeu.serie().then(function (d) {
    var e = actual.est;   // la temporada d'una zona de l'est arriba fins a la seva imatge
    return (D.serie = e ? Object.assign({}, d, { dies: d.dies.concat({ data: e.data, zones: e.zones }) }) : d);
  }); return serieP; }
  Promise.all([json('dades/actual.json'), json('dades/zones.geojson')]).then(function (r) {
    actual = r[0]; D.zones = r[1];
    var est = actual.est;
    mapaNeu = est && est.mapa || actual.mapa;
    if (est) { actual = Object.assign({}, actual, { zones: Object.assign({}, actual.zones, est.zones) }); }
    // Si no es veu una part de l'àmbit, es diu en paraules (el mapa no hi pinta res), com a la portada
    if (window.partNoVista && (window.partNoVista(actual) || est && Object.keys(est.zones).some(function (z) { return window.partNoVista(actual, z); }))) { document.querySelector('.m-llegenda .ln-falta').hidden = false; }
    $('m-data-sat').textContent = est ? fw(LW.dates, dataLlarga(actual.data), dataLlarga(est.data)) : dataCat(actual.data);
    if (est) { noTrad('m-data-sat'); duesDates(est.data); }
    // El mapa i la neu, de seguida; els punts dels llocs, quan se'n sap la neu (cal llegir la capa sencera)
    try { creaMapaTria(); } catch (e) { errorMapa = e; }   // sense mapa, la cerca i les fitxes han de funcionar igual
    return carregaPixels();
  }).then(function () {
    LLOCS.forEach(function (x) { x.av = avalua(x); });
    // Per a l'assistent de sortida (assistent.js): els mateixos llocs, xifres i frases que la fitxa
    window.MuntanyaAPI = { llocs: LLOCS, actual: actual, cotaZona: cotaZona, frase: frase, mostra: mostra, lloc: function () { return actualLloc; }, foraBpa: foraBpa, grauAvui: function () { return bpaGrau; } };
    document.dispatchEvent(new CustomEvent('muntanya:llest'));
    initCerca();
    if (errorMapa) { throw errorMapa; }
    pintaMarques();
    ranquing();
    if (!obreHash(location.hash)) {
      // Sense enllaç: primer el teu racó (raco.js), si no l'últim lloc que vas mirar
      var rc = window.Raco && window.Raco.llegeix(), hr = rc && rc.t === 'lloc' ? (rc.id ? '#' + rc.id : rc.hash) : null;
      if (!hr || !obreHash(hr, true)) {
        var h = null; try { h = localStorage.getItem('muntanya'); } catch (e) {}
        if (h && !/^#punt=/.test(h)) { obreHash(h, true); }
      }
    }
  }).catch(function (e) {
    console.warn('dades de neu', e);
    $('m-mapa').innerHTML = '<p class="carregant error">No s\'han pogut carregar les dades de neu. Potser és la connexió: torna-ho a provar d\'aquí a una estona.</p>';
  });
  // Les xifres de la fitxa porten al seu detall (cota → gràfic, allaus → butlletí, neu nova → previsió)
  Array.prototype.forEach.call(document.querySelectorAll('#fitxa [data-salta]'), function (el) {
    el.tabIndex = 0; el.setAttribute('role', 'link');
    var ves = function () {
      var t = $(el.getAttribute('data-salta')); if (!t) { return; }
      var bloc = t.closest('.grafic') || t;
      if (bloc.offsetParent === null) { return; }
      bloc.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    };
    el.addEventListener('click', ves);
    el.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ves(); } });
  });
})();

// Fitxa al mòbil: les xifres sense valor o amb una explicació llarga ocupen tota la fila (en mitja amplada
// feien una torre de text); les curtes van de dues en dues i, si en queda una de sola, també tota la fila.
(function () {
  var cont = document.getElementById('f-xifres');
  if (!cont || !('MutationObserver' in window)) { return; }
  var pendent = false;
  function endreca() {
    pendent = false;
    var xs = [].slice.call(cont.children), soles = [];
    xs.forEach(function (x) {
      var v = x.querySelector('.valor'), d = x.querySelector('.detall');
      var ample = (v && v.textContent.trim() === '–' && d && d.textContent.trim().length > 0) || (d && d.textContent.trim().length > 55);
      x.classList.toggle('ll-ample', !!ample);
      if (!ample) { soles.push(x); }
    });
    if (soles.length % 2) { soles[soles.length - 1].classList.add('ll-ample'); }
  }
  new MutationObserver(function () { if (!pendent) { pendent = true; requestAnimationFrame(endreca); } })
    .observe(cont, { childList: true, characterData: true, subtree: true });
})();
