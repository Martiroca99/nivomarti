// A la muntanya: fitxa de neu d'un cim, estació d'esquí, refugi o qualsevol punt del mapa.
// Tot es calcula al navegador: dades/*.json del web (Sentinel-2) + fonts obertes amb CORS
// (XEMA, BPA, Projecte 4 Estacions, Open-Meteo). No cal cap pas nou al workflow.
(function () {
  'use strict';
  var SOCRATA = 'https://analisi.transparenciacatalunya.cat/resource/';
  var XEMA_DADES = 'nzvn-apee', XEMA_ESTACIONS = 'yqwd-vj5e', V_GRUIX = '38';
  var BPA_API = 'https://bpa.icgc.cat/api/apiext/butlletiglobal?id=512&values=';
  var CAMS = 'https://app.projecte4estacions.com/snapshots/';
  var METEO = 'https://api.open-meteo.com/v1/';
  var ICGC = 'https://geoserveis.icgc.cat/servei/catalunya/mapa-base/wmts/';
  var ATR_ICGC = '© <a href="https://www.icgc.cat/" target="_blank" rel="noopener">ICGC</a>, © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
  var MESOS = ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'];
  var ORIENT = { N: 'nord', E: 'est', S: 'sud', O: 'oest' };
  var ORDRE = ['total', 'N', 'E', 'S', 'O'];
  var GRAUS = { 1: ['Feble', '#ccff66'], 2: ['Moderat', '#ffff00'], 3: ['Marcat', '#ff9900'], 4: ['Fort', '#ff0000'], 5: ['Molt fort', '#000'] };
  var TIPUS = { cim: '⛰ Cim', estacio: '⛷ Estació d\'esquí', refugi: '⌂ Refugi', punt: '📍 Punt triat al mapa' };

  // Frases de la fitxa que es munten a trossos: el traductor automàtic no les pot traduir senceres
  var LANG = (document.documentElement.lang || 'ca').slice(0, 2);
  var W = {
    ca: { loc: 'ca-ES', or: ORIENT, vessant: 'vessant {0}', orientacio: 'orientació {0}', pla: 'terreny pla', zona: 'zona {0}', fora: 'fora de l\'àmbit · zona més propera: {0}',
      franja: 'A la zona, el {0} % del terreny entre {1} i {2} m{3} està nevat', orientat: ' orientat a {0}', local: 'en un radi de 500 m del punt el satèl·lit hi veu un {0} % de neu',
      localI: ', i ', localHi: 'Hi ha neu: ', dubte: ' (amb un {0} % tapat per núvols)', imatge: '. Imatge Sentinel-2 del {0}', vessants: 'Vessants {0}', vessantsMin: 'vessants {0}',
      punt: 'Punt {0}', textos: { 'el % nevat no arriba al 50 %': 'el % nevat no arriba al 50 %', 'dades insuficients': 'dades insuficients' },
      fr: ['Aquest punt queda fora de la zona que analitzem.', 'La majoria del terreny d\'aquesta altitud i orientació està nevat.', 'Hi ha neu, però no és contínua: compta amb trams de roca o herba.', 'Només clapes als racons obacs i a les canals.', 'A aquesta altitud i orientació el terreny és pràcticament pelat.'],
      cota: { titol: 'Cota de neu i {0} ({1}\u00a0m)', linia: 'Cota de neu', sense: 'Sense neu fins als cims', baix: 'Neu per sota de 1.000\u00a0m', del: { cim: 'del cim', lloc: 'del lloc' },
        avui: ['Avui la cota de neu és a {0}\u00a0m, {1}\u00a0m per sota {2}.', 'Avui la cota de neu és a {0}\u00a0m, {1}\u00a0m per sobre {2}.', 'Avui la cota de neu és a {0}\u00a0m, pràcticament a l\'altitud {2}.', 'Avui no hi ha neu contínua fins als cims.', 'Avui la neu arriba per sota de 1.000\u00a0m.'],
        dia: ['El {3} la cota de neu era a {0}\u00a0m, {1}\u00a0m per sota {2}.', 'El {3} la cota de neu era a {0}\u00a0m, {1}\u00a0m per sobre {2}.', 'El {3} la cota de neu era a {0}\u00a0m, pràcticament a l\'altitud {2}.', 'El {3} no hi havia neu contínua fins als cims.', 'El {3} la neu arribava per sota de 1.000\u00a0m.'],
        peu: 'La franja blava marca els dies en què la cota de neu és per sota {0}: hi ha neu fins a aquesta altitud.', peuSense: ' Els triangles de dalt són dies en què cap franja d\'altitud fins a 3.200\u00a0m no arriba al 50\u00a0% nevat.' } },
    es: { loc: 'es-ES', or: { N: 'norte', E: 'este', S: 'sur', O: 'oeste' }, vessant: 'vertiente {0}', orientacio: 'orientación {0}', pla: 'terreno llano', zona: 'zona {0}', fora: 'fuera del ámbito · zona más cercana: {0}',
      franja: 'En la zona, el {0} % del terreno entre {1} y {2} m{3} está nevado', orientat: ' orientado al {0}', local: 'en un radio de 500 m del punto el satélite ve un {0} % de nieve',
      localI: ', y ', localHi: 'Hay nieve: ', dubte: ' (con un {0} % tapado por nubes)', imatge: '. Imagen Sentinel-2 del {0}', vessants: 'Vertientes {0}', vessantsMin: 'vertientes {0}',
      punt: 'Punto {0}', textos: { 'el % nevat no arriba al 50 %': 'el % nevado no llega al 50 %', 'dades insuficients': 'datos insuficientes' },
      fr: ['Este punto queda fuera de la zona que analizamos.', 'La mayor parte del terreno de esta altitud y orientación está nevado.', 'Hay nieve, pero no es continua: cuenta con tramos de roca o hierba.', 'Solo manchas en los rincones umbríos y en las canales.', 'A esta altitud y orientación el terreno está prácticamente pelado.'],
      cota: { titol: 'Cota de nieve y {0} ({1}\u00a0m)', linia: 'Cota de nieve', sense: 'Sin nieve hasta las cimas', baix: 'Nieve por debajo de 1.000\u00a0m', del: { cim: 'de la cima', lloc: 'del lugar' },
        avui: ['Hoy la cota de nieve está a {0}\u00a0m, {1}\u00a0m por debajo {2}.', 'Hoy la cota de nieve está a {0}\u00a0m, {1}\u00a0m por encima {2}.', 'Hoy la cota de nieve está a {0}\u00a0m, prácticamente a la altitud {2}.', 'Hoy no hay nieve continua hasta las cimas.', 'Hoy la nieve llega por debajo de 1.000\u00a0m.'],
        dia: ['El {3} la cota de nieve estaba a {0}\u00a0m, {1}\u00a0m por debajo {2}.', 'El {3} la cota de nieve estaba a {0}\u00a0m, {1}\u00a0m por encima {2}.', 'El {3} la cota de nieve estaba a {0}\u00a0m, prácticamente a la altitud {2}.', 'El {3} no había nieve continua hasta las cimas.', 'El {3} la nieve llegaba por debajo de 1.000\u00a0m.'],
        peu: 'La franja azul marca los días en que la cota de nieve está por debajo {0}: hay nieve hasta esa altitud.', peuSense: ' Los triángulos de arriba son días en que ninguna franja de altitud hasta 3.200\u00a0m llega al 50\u00a0% nevado.' } },
    en: { loc: 'en-GB', or: { N: 'north', E: 'east', S: 'south', O: 'west' }, vessant: '{0}-facing slope', orientacio: '{0}-facing', pla: 'flat ground', zona: 'zone {0}', fora: 'outside the study area · nearest zone: {0}',
      franja: 'In this zone, {0} % of the ground between {1} and {2} m{3} is snow-covered', orientat: ' facing {0}', local: 'within 500 m of the point the satellite sees {0} % snow',
      localI: ', and ', localHi: 'There is snow: ', dubte: ' (with {0} % hidden by clouds)', imatge: '. Sentinel-2 image from {0}', vessants: 'Slopes facing {0}', vessantsMin: '{0}-facing slopes',
      punt: 'Point {0}', textos: { 'el % nevat no arriba al 50 %': 'less than 50 % is snow-covered', 'dades insuficients': 'not enough data' },
      fr: ['This point is outside the area we analyse.', 'Most of the ground at this altitude and aspect is snow-covered.', 'There is snow, but it is patchy: expect stretches of rock or grass.', 'Only patches in shady corners and gullies.', 'At this altitude and aspect the ground is practically bare.'],
      cota: { titol: 'Snow line and {0} ({1}\u00a0m)', linia: 'Snow line', sense: 'No snow up to the summits', baix: 'Snow below 1,000\u00a0m', del: { cim: 'the summit', lloc: 'this place' },
        avui: ['Today the snow line is at {0}\u00a0m, {1}\u00a0m below {2}.', 'Today the snow line is at {0}\u00a0m, {1}\u00a0m above {2}.', 'Today the snow line is at {0}\u00a0m, practically at the altitude of {2}.', 'Today there is no continuous snow up to the summits.', 'Today snow reaches below 1,000\u00a0m.'],
        dia: ['On {3} the snow line was at {0}\u00a0m, {1}\u00a0m below {2}.', 'On {3} the snow line was at {0}\u00a0m, {1}\u00a0m above {2}.', 'On {3} the snow line was at {0}\u00a0m, practically at the altitude of {2}.', 'On {3} there was no continuous snow up to the summits.', 'On {3} snow reached below 1,000\u00a0m.'],
        peu: 'The blue band marks the days when the snow line is below {0}: there is snow up to that altitude.', peuSense: ' The triangles at the top are days when no altitude band up to 3,200\u00a0m reaches 50\u00a0% snow cover.' } }
  };
  var LW = W[LANG] || W.ca;
  function fw(t) { var a = arguments; return t.replace(/\{(\d)\}/g, function (m, k) { return a[Number(k) + 1]; }); }
  // Un formatador per idioma i decimals, desat a la mateixa funció (crear-ne un per xifra era lent al mòbil; mateix text)
  function nfl(x) { var k = LW.loc, f = (nfl.c || (nfl.c = {}))[k] || (nfl.c[k] = new Intl.NumberFormat(LW.loc, { maximumFractionDigits: 0 })); return f.format(Number(x)); }
  function dataL(iso) { var p = iso.slice(0, 10).split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).toLocaleDateString(LW.loc, { day: 'numeric', month: 'short', timeZone: 'UTC' }); }
  function cotaText(t) { return /^\d+ m$/.test(t || '') ? '≈\u00a0' + nfl(cota50(parseInt(t, 10))) + '\u00a0m' : (LW.textos[t] || t || ''); }
  function frIdx(p) { return p == null ? 0 : p >= 70 ? 1 : p >= 40 ? 2 : p >= 15 ? 3 : 4; }
  function noTrad() { for (var i = 0; i < arguments.length; i++) { var el = $(arguments[i]); if (el) { el.setAttribute('translate', 'no'); } } }

  // [id, nom, tipus, lat, lon, altitud, orientació principal (de la ruta o de les pistes)] · cims: coordenades del cim a OpenStreetMap
  // (dades/cims.json); estacions: zona de sortida, i orientació on miren més pistes a OSM (dades/llocs.json); refugis: aproximades. scripts/llocs.py llegeix aquesta llista per fer les pàgines dels cims i estacions
  var LLOCS = [
    ['pica-estats', "Pica d'Estats", 'cim', 42.6670, 1.3979, 3143, 'S'],
    ['montardo', "Montardo d'Aran", 'cim', 42.6333, 0.8753, 2833, 'S'],
    ['besiberri', 'Besiberri Nord', 'cim', 42.6053, 0.8263, 3009, 'E'],
    ['comaloforno', 'Comaloforno', 'cim', 42.5914, 0.8278, 3029, 'E'],
    ['molieres', 'Tuc de Molières', 'cim', 42.6295, 0.6986, 3010, 'N'],
    ['mauberme', 'Tuc de Maubèrme', 'cim', 42.7938, 0.9171, 2880, 'N'],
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
    ['puigmal', 'Puigmal', 'cim', 42.3833, 2.1168, 2910, 'O'],
    ['bastiments', 'Bastiments', 'cim', 42.4262, 2.2329, 2881, 'S'],
    ['gra-fajol', 'Gra de Fajol', 'cim', 42.4155, 2.2478, 2714, 'O'],
    ['balandrau', 'Balandrau', 'cim', 42.3701, 2.2196, 2585, 'N'],
    ['taga', 'Taga', 'cim', 42.2808, 2.2099, 2040, 'S'],
    ['baqueira', 'Baqueira Beret', 'estacio', 42.6980, 0.9420, 2200, 'O'],
    ['boi-taull', 'Boí Taüll', 'estacio', 42.4790, 0.8650, 2400, 'N'],
    ['espot', 'Espot Esquí', 'estacio', 42.5560, 1.0670, 2100, 'N'],
    ['port-aine', 'Port Ainé', 'estacio', 42.4250, 1.1930, 2100, 'N'],
    ['tavascan', 'Tavascan', 'estacio', 42.6786, 1.2194, 2000, 'N'],
    ['viros', 'Virós-Vallferrera', 'estacio', 42.5300, 1.3000, 1750, 'N'],
    ['sant-joan-erm', "Sant Joan de l'Erm", 'estacio', 42.3970, 1.2806, 1800, 'E'],
    ['port-comte', 'Port del Comte', 'estacio', 42.1800, 1.5600, 2000, 'N'],
    ['tuixent', 'Tuixent - La Vansa', 'estacio', 42.2360, 1.5810, 1950, 'N'],
    ['lles', 'Lles de Cerdanya', 'estacio', 42.4207, 1.6279, 2000, 'S'],
    ['aransa', 'Aransa', 'estacio', 42.4205, 1.6894, 1950, 'N'],
    ['masella', 'Masella', 'estacio', 42.3400, 1.9030, 2100, 'N'],
    ['la-molina', 'La Molina', 'estacio', 42.3360, 1.9510, 2000, 'N'],
    ['nuria', 'Vall de Núria', 'estacio', 42.3980, 2.1530, 2050, 'O'],
    ['vallter', 'Vallter 2000', 'estacio', 42.4260, 2.2670, 2250, 'E'],
    ['ref-colomers', 'Refugi de Colomèrs', 'refugi', 42.6267, 0.9300, 2135, 'N'],
    ['ref-restanca', 'Refugi de la Restanca', 'refugi', 42.6234, 0.8608, 2010, 'N'],
    ['ref-saboredo', 'Refugi de Saboredo', 'refugi', 42.6156, 0.9861, 2310, 'N'],
    ['ref-amitges', "Refugi d'Amitges", 'refugi', 42.5933, 0.9867, 2380, 'S'],
    ['ref-ventosa', 'Refugi Ventosa i Calvell', 'refugi', 42.5650, 0.8517, 2215, 'O'],
    ['ref-estany-llong', "Refugi d'Estany Llong", 'refugi', 42.5717, 0.9480, 1985, 'N'],
    ['ref-jm-blanc', 'Refugi Josep Maria Blanc', 'refugi', 42.5410, 1.0103, 2318, 'E'],
    ['ref-certascan', 'Refugi de Certascan', 'refugi', 42.6967, 1.2933, 2240, 'S'],
    ['ref-vallferrera', 'Refugi de Vallferrera', 'refugi', 42.6339, 1.3622, 1940, 'O'],
    ['ref-malniu', 'Refugi de Malniu', 'refugi', 42.4664, 1.7808, 2138, 'S'],
    ['ref-estasen', 'Refugi Lluís Estasen', 'refugi', 42.2436, 1.7166, 1668, 'N'],
    ['ref-rasos', 'Refugi de Rasos de Peguera', 'refugi', 42.1406, 1.7522, 1760, 'N'],
    ['ref-ulldeter', "Refugi d'Ulldeter", 'refugi', 42.4130, 2.2610, 2220, 'E'],
    ['ref-coma-vaca', 'Refugi de Coma de Vaca', 'refugi', 42.3890, 2.2050, 1995, 'S']
  ].map(function (l) { return { id: l[0], nom: l[1], tipus: l[2], lat: l[3], lon: l[4], alt: l[5], or: l[6] }; });

  // Webcams del Projecte 4 Estacions amb coordenades aproximades: [id, nom, lat, lon, altitud]
  var WEBCAMS = [
    ['refugiamitges', "Refugi d'Amitges", 42.5933, 0.9867, 2365], ['peulla', 'La Peülla (Alt Àneu)', 42.6640, 1.0500, 2300],
    ['boi-taull-mulleres', 'Boí Taüll - Cap de Mulleres', 42.4750, 0.8700, 2280], ['refugicolomers', 'Refugi de Colomèrs', 42.6267, 0.9300, 2135],
    ['refugimalniu', 'Refugi de Malniu', 42.4664, 1.7808, 2125], ['portdelcomte1', 'Port del Comte - El Querol', 42.1800, 1.5600, 2110],
    ['bonaigua', 'Port de la Bonaigua', 42.6630, 1.0030, 2070], ['lles-estacio', 'Lles de Cerdanya', 42.4280, 1.6630, 1960],
    ['tuixentlavansa', 'Tuixent - La Vansa', 42.2360, 1.5810, 1930], ['aransa-estacio', 'Aransa', 42.4205, 1.6894, 1895],
    ['refugirasos', 'Refugi Rasos de Peguera', 42.1406, 1.7522, 1760], ['santjoan-estacio', "Sant Joan de l'Erm", 42.3880, 1.2870, 1725],
    ['viros-estacio', 'Virós-Vallferrera', 42.5300, 1.3000, 1680], ['montgarri', 'Montgarri', 42.7630, 0.9930, 1650],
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
  function socrata(taula, p) { return json(SOCRATA + taula + '.json?' + Object.keys(p).map(function (k) { return k + '=' + encodeURIComponent(p[k]); }).join('&')); }
  function dataLlarga(iso) { var p = iso.slice(0, 10).split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).toLocaleDateString(LW.loc, { day: 'numeric', month: 'long', timeZone: 'UTC' }); }
  function dataCat(iso) { var p = iso.slice(0, 10).split('-'); return Number(p[2]) + ' ' + MESOS[Number(p[1]) - 1]; }
  function km(a, b, c, d) {
    var r = Math.PI / 180, x = (d - b) * r * Math.cos((a + c) / 2 * r), y = (c - a) * r;
    return Math.sqrt(x * x + y * y) * 6371;
  }
  function norm(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, ''); }
  function color(p) {   // 0–100 → de gris pedra a blau neu
    if (p == null) { return '#8a94a6'; }
    return p >= 70 ? '#1d4ed8' : p >= 40 ? '#3b82f6' : p >= 15 ? '#93c5fd' : '#c9a27a';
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
          p[0].forEach(function (c) { var d = km(lat, lon, c[1], c[0]); if (d < dmin) { dmin = d; millor = { nom: f.properties.nom, dins: false, km: d }; } });
        }
      });
    });
    return millor;
  }

  // ---------- Neu al voltant del punt, llegida de la capa del mapa (píxels blaus) ----------
  function carregaPixels() {
    var m = actual.mapa; if (!m || !m.capes) { return Promise.resolve(null); }
    var src = m.capes.neu + '?v=' + encodeURIComponent(m.data);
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
    var m = actual.mapa;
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
    var px = (lon - w) / (e - w) * pixels.w, py = (n - lat) / (n - s) * pixels.h;
    var rx = radi / (111320 * Math.cos(lat * Math.PI / 180)) / ((e - w) / pixels.w), ry = radi / 110574 / ((n - s) / pixels.h);
    var tot = 0, neu = 0, dubte = 0;
    for (var y = Math.floor(py - ry); y <= Math.ceil(py + ry); y++) {
      for (var x = Math.floor(px - rx); x <= Math.ceil(px + rx); x++) {
        if (x < 0 || y < 0 || x >= pixels.w || y >= pixels.h) { continue; }
        var dx = (x - px) / rx, dy = (y - py) / ry; if (dx * dx + dy * dy > 1) { continue; }
        var i = (y * pixels.w + x) * 4, r = pixels.d[i], g = pixels.d[i + 1], b = pixels.d[i + 2], a = pixels.d[i + 3];
        tot++;
        if (a > 40) { if (b > r + 40) { neu += r < 100 ? 1 : 0.5; } else if (r > 150 && g > 120 && b < 110) { dubte++; } else { neu += 0.5; } }
      }
    }
    return tot ? { neu: 100 * neu / tot, dubte: 100 * dubte / tot } : null;
  }

  // ---------- % nevat a l'altitud i orientació del lloc (perfil del dia de la zona) ----------
  function perfilZona(zona) { var z = actual.zones[zona] || actual.zones["Tota l'àrea"]; return z && z.perfil; }
  function pctFranja(zona, alt, or) {
    var p = perfilZona(zona); if (!p) { return null; }
    var i = Math.max(0, Math.min(p.franges.length - 1, Math.floor((alt - 1000) / 100)));
    var serie = (or && p[or]) || p.total;
    for (var k = i; k >= 0; k--) { if (serie[k] != null) { return serie[k]; } }
    return p.total[i];
  }
  function cotaZona(zona, or) {
    var z = actual.zones[zona] || actual.zones["Tota l'àrea"]; if (!z) { return null; }
    if (or && z.orient && z.orient[or]) { return { cota: z.orient[or].cota, text: z.orient[or].cota_text, or: or }; }
    return { cota: z.cota, text: z.cota_text, or: null };
  }
  function avalua(ll) {
    var z = zonaDe(ll.lat, ll.lon), pf = pctFranja(z.nom, ll.alt, ll.or), loc = z.dins ? neuLocal(ll.lat, ll.lon, 500) : null;
    var pct = pf == null ? (loc ? loc.neu : null) : loc == null ? pf : 0.5 * pf + 0.5 * loc.neu;
    return { zona: z, franja: pf, local: loc, pct: pct == null ? null : Math.round(pct) };
  }
  function frase(p) {
    if (p == null) { return ['Sense dades', 'Aquest punt queda fora de la zona que analitzem.']; }
    if (p >= 70) { return ['Ben nevat', 'La majoria del terreny d\'aquesta altitud i orientació està nevat.']; }
    if (p >= 40) { return ['Neu a clapes', 'Hi ha neu, però no és contínua: compta amb trams de roca o herba.']; }
    if (p >= 15) { return ['Poca neu', 'Només clapes als racons obacs i a les canals.']; }
    return ['Sense neu', 'A aquesta altitud i orientació el terreny és pràcticament pelat.'];
  }

  // ---------- Mapa per triar ----------
  function capaNeu(m, op) {
    // A vista general una sola imatge; les peces de 20 m només en apropar-s'hi (comu.js)
    return window.capaNeu(m, { opacity: op || 0.85, className: 'capa-neu', attribution: 'Neu: Sentinel-2 © Copernicus' });
  }
  function creaMapaTria() {
    mapaTria = L.map('m-mapa', { scrollWheelZoom: false, zoomSnap: 0.25, maxZoom: 15 });
    var topo = (window.fonsNitid || L.tileLayer)(ICGC + 'topografic/MON3857NW/{z}/{x}/{y}.png', { maxZoom: 18, attribution: ATR_ICGC }).addTo(mapaTria);
    if (window.mascaraAmbit) { window.mascaraAmbit(mapaTria, D.zones); }   // fora de les zones, vel gris (comu.js)
    var neuTria = actual.mapa && actual.mapa.capes ? capaNeu(actual.mapa).addTo(mapaTria) : null;
    if (window.opcioOrto) { window.opcioOrto(mapaTria, topo, neuTria); }   // topogràfic o ortofoto (comu.js)
    mapaTria.fitBounds(actual.mapa ? actual.mapa.limits : [[42.1, 0.64], [42.86, 2.41]]);
    capaMarques = L.layerGroup().addTo(mapaTria);
    mapaTria.on('click', function (e) {
      // Amb el dit, un toc a tocar d'una marca (24 px) obre la marca i no un punt lliure del costat
      var prop = document.documentElement.classList.contains('app-mobil') ? marcaPropera(e.containerPoint, 24) : null;
      // Amb el mapa a pantalla completa, es plega primer: la fitxa surt a sota del mapa
      var fes = prop ? function () { mostra(prop); } : function () { triaPunt(e.latlng.lat, e.latlng.lng); };
      if (window.mapaGran && window.mapaGran.obert()) { window.mapaGran.tanca(fes); } else { fes(); }
    });
    pintaMarques();
  }
  function pintaMarques() {
    capaMarques.clearLayers();
    LLOCS.forEach(function (ll) {
      if (filtre && ll.tipus !== filtre) { return; }
      var mk = L.circleMarker([ll.lat, ll.lon], { radius: ll.tipus === 'cim' ? 7 : 6, weight: 2, color: '#fff', fillColor: color(ll.av.pct), fillOpacity: 1 });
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
      if (d < dmin) { dmin = d; millor = mk._lloc; }
    });
    return millor;
  }

  // Punt lliure: altitud, orientació i pendent amb el relleu de 30 m del web (punt.js); fora d'aquest
  // relleu (zones baixes), amb 5 altituds d'Open-Meteo (MDE de 90 m)
  var tornTria = 0;   // el relleu i Open-Meteo poden arribar tard: si mentrestant s'ha triat un altre lloc, no el tapem
  function triaPunt(lat, lon) {
    var nom = 'Punt ' + lat.toFixed(4) + ', ' + lon.toFixed(4), meu = ++tornTria;
    $('m-cerca').value = '';
    (window.Punt ? window.Punt.relleu(lat, lon) : Promise.resolve(null)).catch(function () { return null; }).then(function (r) {
      if (meu !== tornTria) { return; }
      if (!r || r.pend == null) { triaPuntMeteo(lat, lon); return; }
      var or = r.pend < 4 ? null : ['N', 'E', 'S', 'O'][Math.round(r.az / 90) % 4];
      mostra({ id: null, nom: nom, tipus: 'punt', lat: lat, lon: lon, alt: Math.round(r.alt), or: or, pendent: r.pend, az: r.az });
    });
  }
  function triaPuntMeteo(lat, lon) {
    var d = 0.0012, lats = [lat, lat + d, lat - d, lat, lat], lons = [lon, lon, lon, lon + d / Math.cos(lat * Math.PI / 180), lon - d / Math.cos(lat * Math.PI / 180)], meu = tornTria;
    $('m-cerca').value = '';
    json(METEO + 'elevation?latitude=' + lats.map(function (x) { return x.toFixed(5); }).join(',') + '&longitude=' + lons.map(function (x) { return x.toFixed(5); }).join(','))
      .then(function (r) {
        if (meu !== tornTria) { return; }
        var z = r.elevation, dist = d * 111320 * 2;
        var gx = (z[3] - z[4]) / dist, gy = (z[1] - z[2]) / dist;        // pendent cap a l'est i cap al nord
        var pend = Math.atan(Math.sqrt(gx * gx + gy * gy)) * 180 / Math.PI;
        var az = (Math.atan2(-gx, -gy) * 180 / Math.PI + 360) % 360;     // cap on baixa el vessant
        var or = pend < 4 ? null : ['N', 'E', 'S', 'O'][Math.round(az / 90) % 4];
        mostra({ id: null, nom: 'Punt ' + lat.toFixed(4) + ', ' + lon.toFixed(4), tipus: 'punt', lat: lat, lon: lon, alt: Math.round(z[0]), or: or, pendent: pend, az: az });
      })
      .catch(function () { if (meu !== tornTria) { return; } mostra({ id: null, nom: 'Punt ' + lat.toFixed(4) + ', ' + lon.toFixed(4), tipus: 'punt', lat: lat, lon: lon, alt: 2000, or: null, sensealt: true }); });
  }

  // ---------- La fitxa ----------
  var racoAra = null, pintaRaco = null;
  function mostra(ll) {
    actualLloc = ll; tornTria++;
    ll.av = ll.av || avalua(ll);
    var av = ll.av, z = av.zona;
    $('fitxa').hidden = false; $('previsio').hidden = false;
    document.querySelectorAll('.nav-lloc').forEach(function (a) { a.hidden = false; });
    $('f-tipus').textContent = TIPUS[ll.tipus];
    $('f-nom').textContent = ll.tipus === 'punt' ? fw(LW.punt, ll.lat.toFixed(4) + ', ' + ll.lon.toFixed(4)) : ll.nom;
    var sub = [nf(ll.alt) + '\u00a0m' + (ll.sensealt ? ' (no s\'ha pogut obtenir l\'altitud)' : '')];
    if (ll.or) { sub.push(fw(ll.tipus === 'punt' ? LW.vessant : LW.orientacio, LW.or[ll.or])); } else if (ll.tipus === 'punt') { sub.push(LW.pla); }
    if (ll.pendent != null) {
      var TP = { ca: ['pendent', 'pendent típic d\'allaus'], es: ['pendiente', 'pendiente típica de aludes'], en: ['slope', 'typical avalanche slope'] }[LANG] || ['pendent', 'pendent típic d\'allaus'];
      sub.push(TP[0] + ' ~' + Math.round(ll.pendent) + '°' + (ll.pendent >= 30 && ll.pendent <= 45 ? ' (' + TP[1] + ')' : ''));
    }
    sub.push(fw(z.dins ? LW.zona : LW.fora, z.nom));
    if (LANG !== 'ca') {
      sub[0] = nfl(ll.alt) + '\u00a0m' + (ll.sensealt ? { es: ' (no se ha podido obtener la altitud)', en: ' (altitude not available)' }[LANG] || '' : '');
      noTrad('f-sub', 'f-explica', 'k-cota-d', 'f-nom');
    }
    $('f-sub').textContent = sub.join(' · ');
    history.replaceState(null, '', ll.id ? '#' + ll.id : '#punt=' + ll.lat.toFixed(4) + ',' + ll.lon.toFixed(4));
    try { localStorage.setItem('muntanya', location.hash); } catch (e) {}
    // El meu racó (raco.js): l'estrella de la fitxa; si aquest lloc ja és el racó, se'n desa la xifra d'avui per a la portada
    racoAra = { t: 'lloc', id: ll.id || null, hash: ll.id ? null : location.hash, tipus: ll.tipus, nom: $('f-nom').textContent, pct: av.pct, data: actual.data, zona: z.dins ? z.nom : null, lat: ll.lat, lon: ll.lon, alt: ll.sensealt ? null : ll.alt };
    if (window.Raco) { window.Raco.actualitza(racoAra); if (!pintaRaco) { pintaRaco = window.Raco.boto($('f-raco'), function () { return racoAra; }); } else { pintaRaco(); } }

    // Veredicte
    var fr = frase(av.pct);
    $('f-arc').setAttribute('stroke-dasharray', (av.pct || 0) + ' 100');
    $('f-arc').setAttribute('stroke', color(av.pct));
    $('f-pct').textContent = av.pct == null ? '–' : av.pct + '\u00a0%';
    $('f-frase').textContent = fr[0];
    var exp = LW.fr[frIdx(av.pct)] + ' ', fb = Math.floor(ll.alt / 100) * 100;
    if (av.franja != null) { exp += fw(LW.franja, Math.round(av.franja), nfl(fb), nfl(fb + 100), ll.or ? fw(LW.orientat, LW.or[ll.or]) : ''); }
    if (av.local) { exp += (av.franja != null ? LW.localI : LW.localHi) + fw(LW.local, Math.round(av.local.neu)) + (av.local.dubte > 10 ? fw(LW.dubte, Math.round(av.local.dubte)) : ''); }
    $('f-explica').textContent = exp + fw(LW.imatge, LANG === 'ca' ? dataCat(actual.data) : dataL(actual.data));
    // Confiança de la xifra (comu.js): dies de la imatge i part visible de la zona, la mateixa regla que la portada
    if (window.confianca) {
      var za = (actual.zones || {})[z.dins ? z.nom : "Tota l'àrea"];
      window.confianca(actual.data, za && za.pct_sense_dades != null ? 100 - za.pct_sense_dades : actual.visible, !z.dins).pinta($('f-confianca'));
    }

    // Cota
    var c = cotaZona(z.nom, ll.or);
    if (c && c.cota) {
      var dif = ll.alt - c.cota;
      $('k-cota').textContent = '≈\u00a0' + nf(cota50(c.cota)) + '\u00a0m';
      $('k-cota-d').textContent = (c.or ? fw(LW.vessants, LW.or[c.or]) + ' · ' : '') + fw({ ca: dif >= 0 ? 'el lloc és {0} m per sobre' : 'el lloc és {0} m per sota', es: dif >= 0 ? 'el lugar está {0} m por encima' : 'el lugar está {0} m por debajo', en: dif >= 0 ? 'the place is {0} m above' : 'the place is {0} m below' }[LANG] || '', nfl(Math.abs(dif)));
    } else {
      $('k-cota').textContent = 'Sense cota';
      // La franja del lloc passa del 50 % però la cota de la zona no surt (només franges amb prou terreny observat):
      // «no arriba al 50 %» al costat del % del lloc es contradiria
      var alt50 = c && c.text === 'el % nevat no arriba al 50 %' && av.franja != null && av.franja >= 50;
      $('k-cota-d').textContent = !c ? '' : (c.or ? fw(LW.vessants, LW.or[c.or]) + ': ' : '') + (alt50 ? ({ ca: 'només passa del 50 % a les franges més altes, amb massa poc terreny per calcular-ne la cota', es: 'solo pasa del 50 % en las franjas más altas, con demasiado poco terreno para calcular la cota', en: 'only exceeds 50 % in the highest bands, too little terrain to compute a snow line' }[LANG] || '') : cotaText(c.text));
    }

    paginaLloc(ll);
    // La resta de la fitxa (mapa, gràfics, gruix, allaus, càmeres, refugis, previsió) es fa just després que el títol i
    // el veredicte ja siguin a la pantalla: als mòbils lents, fer-ho tot dins del toc el retardava mig segon
    var resta = function () {
      if (actualLloc !== ll) { return; }   // ja s'ha triat un altre lloc
      mapaDelLloc(ll);
      grafics(ll);
      gruix(ll);
      bpa(ll);
      webcam(ll);
      refugis(ll);
      previsio(ll);
      if (window.fusioFitxa) { window.fusioFitxa(ll.alt, ll.or, z.nom); }
      document.dispatchEvent(new CustomEvent('muntanya:lloc', { detail: ll }));
    };
    if (document.documentElement.classList.contains('app-mobil')) { requestAnimationFrame(function () { setTimeout(resta, 0); }); } else { resta(); }
    $('fitxa').scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    // Mentre baixa, els blocs de dalt (resposta de «Vull sortir…», mapa) encara creixen i la fitxa queda més avall:
    // si l'usuari no ha tocat res, s'hi torna a portar perquè s'aturi just al títol
    var mogut = false, atura = function () { mogut = true; };
    aturaRealinea = atura;
    ['wheel', 'touchstart', 'keydown'].forEach(function (ev) { window.addEventListener(ev, atura, { once: true, passive: true }); });
    // Al mòbil la fitxa s'atura sota la capçalera plegada (scroll-padding-top), no a dalt de tot: si no, quedava tapada
    var dalt = document.documentElement.classList.contains('app-mobil') ? parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0 : 0;
    [700, 1600, 3000].forEach(function (ms) {
      setTimeout(function () { var t = $('fitxa').getBoundingClientRect().top - dalt; if (!mogut && Math.abs(t) > 40) { $('fitxa').scrollIntoView({ block: 'start' }); } }, ms);
    });
  }
  var actualLloc = null, aturaRealinea = function () {};   // en reobrir l'últim lloc la pàgina es queda a dalt
  window.llocMuntanya = function () { return actualLloc; };
  window.actualMuntanya = function () { return actual; };

  function mapaDelLloc(ll) {
    if (!mapaLloc) {
      mapaLloc = L.map('f-mapa', { scrollWheelZoom: false, zoomControl: true, maxZoom: 16 });
      var gris = (window.fonsNitid || L.tileLayer)(ICGC + 'topografic-gris/MON3857NW/{z}/{x}/{y}.png', { maxZoom: 18, attribution: ATR_ICGC });
      var orto = (window.fonsNitid || L.tileLayer)(ICGC + 'orto/MON3857NW/{z}/{x}/{y}.png', { maxZoom: 18, attribution: ATR_ICGC });
      var topo = (window.fonsNitid || L.tileLayer)(ICGC + 'topografic/MON3857NW/{z}/{x}/{y}.png', { maxZoom: 18, attribution: ATR_ICGC });
      topo.addTo(mapaLloc);
      if (window.mascaraAmbit) { window.mascaraAmbit(mapaLloc, D.zones); }   // fora de les zones, el fons en gris (comu.js)
      var capes = {};
      // De prop, la neu una mica transparent: s'hi han de llegir el relleu i els noms (a 0,85 el blau ho tapava tot)
      if (actual.mapa && actual.mapa.capes) { capes['Neu detectada'] = capaNeu(actual.mapa, 0.62).addTo(mapaLloc); }
      L.control.layers({ 'Topogràfic (ICGC)': topo, 'Topogràfic gris (ICGC)': gris, 'Ortofoto (ICGC)': orto }, capes, { collapsed: true }).addTo(mapaLloc);
      mapaLloc.capaLloc = L.layerGroup().addTo(mapaLloc);
      if (window.Punt) { window.Punt.activa(mapaLloc); }
      $('f-3d').addEventListener('click', function () {
        var l = actualLloc; if (l && window.Punt) { window.Punt.obre3d(l.lat, l.lon, { nom: l.tipus === 'punt' ? '' : l.nom }); }
      });
      $('f-data-mapa').textContent = actual.mapa ? dataLlarga(actual.mapa.data) : '–';   // «7 de desembre»: sense abreviatura, la frase ja acaba amb punt
    }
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
        datasets: [{ data: p[or].map(function (v) { return v == null ? 0 : v; }), borderRadius: 3,
          backgroundColor: p.franges.map(function (f, k) { return k === i ? '#f97316' : (fosc() ? 'rgba(90,162,255,.7)' : 'rgba(31,111,235,.65)'); }) }] },
      options: { indexAxis: 'y', maintainAspectRatio: false, animation: { duration: 400 },
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: function (c) { return c.raw + '\u00a0% nevat'; } } } },
        scales: { x: { min: 0, max: 100, ticks: { color: s.c, callback: function (v) { return v + '\u00a0%'; } }, grid: { color: s.gr } },
                  y: { reverse: true, ticks: { color: s.c, autoSkip: true, font: { size: 10 } }, grid: { display: false } } } }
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
        else if (/^>/.test(t) || /50/.test(t)) { punts.push({ x: x, y: null }); sense.push({ x: x, y: SOSTRE }); ultim = { data: d.data, sense: true }; }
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
        var dif = ultim.v != null ? ll.alt - ultim.v : 0, k = ultim.baix ? 4 : ultim.sense ? 3 : Math.abs(dif) < 30 ? 2 : dif > 0 ? 0 : 1;
        fr.textContent = fw(llista[k], nfl(ultim.v || 0), nfl(Math.round(Math.abs(dif) / 10) * 10), del, dataLlarga(ultim.data));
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
                label: function (c) { return c.datasetIndex === 2 ? C.sense : c.raw.baix ? C.baix : C.linia + ': ' + nfl(c.raw.y) + '\u00a0m'; } } } },
          scales: { x: { type: 'time', min: ini, max: fi, time: { unit: 'month' }, ticks: { color: s.c, callback: function (v) { return MESOS[new Date(v).getMonth()]; } }, grid: { color: s.gr } },
                    y: { min: TERRA, max: SOSTRE, afterBuildTicks: function (ax) { ax.ticks = [1000, 1500, 2000, 2500, 3000].map(function (v) { return { value: v }; }); }, ticks: { color: s.c, callback: function (v) { return nfl(v) + '\u00a0m'; } }, grid: { color: s.gr } } } }
      };
      var creaCota = function () { if (grafCota) { grafCota.destroy(); } grafCota = new Chart($('g-cota'), cfgCota); };
      if (window.graficProper) { graficProper($('g-cota'), creaCota); } else { creaCota(); }
    };
    if (D.serie) { pintaCotaTemp(); } else { carregaSerie().then(function () { if (actualLloc === ll) { pintaCotaTemp(); } }); }
  }

  // Gruix: estació XEMA amb gruix de neu més propera (pes a la diferència d'altitud)
  var xema = null;
  function carregaXema() {
    if (xema) { return xema; }
    var desde = new Date(Date.now() - 4 * 86400000).toISOString().slice(0, 19);   // 4 dies: per trobar-hi trams validats (netejaGruix)
    xema = socrata(XEMA_DADES, { $select: 'codi_estacio, valor_lectura, data_lectura, codi_estat', $where: "codi_variable='" + V_GRUIX + "' AND data_lectura > '" + desde + "'", $order: 'data_lectura DESC', $limit: 20000 })
      .then(function (r) {
        var series = {}, ult = {};   // sèrie de 4 dies per estació, sense els pics impossibles del sensor; ens quedem l'última (com a meteo.cat)
        r.forEach(function (l) { (series[l.codi_estacio] = series[l.codi_estacio] || []).unshift({ x: new Date(l.data_lectura.replace(/\.\d+$/, '') + 'Z').getTime(), y: Number(l.valor_lectura), v: l.codi_estat === 'V' }); });
        Object.keys(series).forEach(function (c) { var s = netejaGruix(series[c]), u = gruixAra(s); if (u) { ult[c] = { val: u.y, t: new Date(u.x) }; } });
        var codis = Object.keys(ult); if (!codis.length) { return []; }
        return socrata(XEMA_ESTACIONS, { $where: "codi_estacio in ('" + codis.join("','") + "')", $limit: 500 }).then(function (es) {
          return es.map(function (e) { return { codi: e.codi_estacio, nom: String(e.nom_estacio).replace(/\s*\([\d.]+ m\)/g, ''), alt: Number(e.altitud), lat: Number(e.latitud), lon: Number(e.longitud), g: ult[e.codi_estacio] }; })
            .filter(function (e) { return isFinite(e.lat) && e.alt >= 1200; });
        });
      });
    return xema;
  }
  // En directe (comu.js xemaViu): cada 10 min es tornen a demanar les lectures i es repinta el gruix del lloc obert
  var xemaViuApuntat = false;
  function gruix(ll, refresc) {
    if (!xemaViuApuntat && window.xemaViu) { xemaViuApuntat = true; xemaViu(function () { if (actualLloc) { xema = null; gruix(actualLloc, true); } }); }
    if (!refresc) { $('k-gruix').textContent = '…'; $('k-gruix-d').textContent = 'Consultant la XEMA'; }
    carregaXema().then(function (es) {
      if (actualLloc !== ll) { return; }
      var best = null, sc = 1e9;
      es.forEach(function (e) { var d = km(ll.lat, ll.lon, e.lat, e.lon), s = d + Math.abs(e.alt - ll.alt) / 100; if (s < sc) { sc = s; best = e; best.km = d; } });
      if (!best || best.km > 40) { $('k-gruix').textContent = '–'; $('k-gruix-d').textContent = 'Cap estació amb gruix a prop'; return; }
      var h = Math.round((Date.now() - best.g.t) / 3600000);
      $('k-gruix').innerHTML = nf(best.g.val) + '<span class="unitat">cm</span>';
      // Trossos separats perquè idioma.js els pugui traduir (el nom de l'estació no es tradueix)
      var kd = $('k-gruix-d'), sp = function (t) { var e = document.createElement('span'); e.textContent = t; return e; };
      kd.textContent = best.nom + ' ';
      kd.appendChild(sp('(' + nf(best.alt) + '\u00a0m, a ' + nf(best.km) + '\u00a0km)'));
      kd.appendChild(document.createTextNode(' · '));
      kd.appendChild(sp(h < 1 ? 'fa menys d\'1 h' : 'fa ' + h + ' h'));
    }).catch(function () { if (refresc) { return; } $('k-gruix').textContent = '–'; $('k-gruix-d').textContent = 'No s\'han pogut obtenir les dades'; });
  }

  // BPA de la zona
  var bpaP = null;
  function bpa(ll) {
    var avui = Bpa.avui();
    bpaP = bpaP || json(BPA_API + avui + ';1').then(function (b) { return Bpa.vigents(b); });
    $('k-bpa').textContent = '…'; $('k-bpa-d').textContent = '';
    bpaP.then(function (zones) {
      if (actualLloc !== ll) { return; }
      var clau = norm(ll.av.zona.nom).slice(0, 8);
      var z = (zones || []).filter(function (x) { return norm(x.nom_zona).slice(0, 8) === clau; })[0];
      if (!z) { throw new Error('zona'); }
      var g = Bpa.grau(z);
      $('k-bpa').innerHTML = g ? '<span class="m-grau g' + g + '" style="background:' + GRAUS[g][1] + '">' + g + '</span> ' + GRAUS[g][0] : 'Sense grau';
      $('k-bpa-d').innerHTML = g ? (Bpa.frase(z) || esc(z.nom_zona)) : 'Nota informativa: poca neu';
      var probs = (z.problems || []).slice().sort(function (a, b) { return (a.priority || 9) - (b.priority || 9); })
        .map(function (p) { return '<span>' + esc(p.tipus_situacio) + '</span>'; }).join('');
      var txt = [['Perill', z.perill_text], ['Estat del mantell', z.text_estat_mantell], ['Distribució', z.text_distribucio], ['Tendència', z.text_tendencia], ['', z.nota_text]]
        .filter(function (t) { return t[1] && String(t[1]).trim(); })
        .map(function (t) { return '<p>' + (t[0] ? '<b>' + t[0] + ':</b> ' : '') + '<span lang="ca" translate="no">' + esc(String(t[1]).trim()) + '</span></p>'; }).join(''); if (txt) { txt += (document.documentElement.lang || 'ca').slice(0, 2) !== 'ca' ? '<p class="peu bpa-nota-ca">Text oficial de l\'ICGC, només en català.</p>' : ''; }  // el text del butlletí no es tradueix (lang="ca")
      $('f-bpa').innerHTML = '<div class="bpa-grau">' + (g ? '<div class="num g' + g + '" style="' + (g < 5 ? 'background:' + GRAUS[g][1] : '') + '">' + g + '</div>' : '<div class="num g0">–</div>') +
        '<div class="nom">' + (g ? GRAUS[g][0] : 'Sense grau') + '<span class="sub">' + esc(z.nom_zona) + ' · butlletí del ' + dataCat(z.databutlleti || avui) + '</span></div></div>' +
        (probs ? '<div class="bpa-problemes">' + probs + '</div>' : '') + (txt ? '<details class="plec"><summary>Llegeix el butlletí</summary>' + txt + '</details>' : '') +
        '<p class="peu"><a href="https://bpa.icgc.cat/" target="_blank" rel="noopener">Butlletí complet a bpa.icgc.cat →</a></p>';
      document.dispatchEvent(new CustomEvent('muntanya:bpa', { detail: ll }));   // el dia de la sortida (assistent.js) hi posa el d'un altre dia
    }).catch(function (e) {
      if (actualLloc !== ll) { return; }
      var caducat = e && e.fins ? Bpa.motiu(e) : '';   // un butlletí caducat no és un error de càrrega: es diu quin dia va caducar
      $('k-bpa').textContent = '–'; $('k-bpa-d').innerHTML = caducat ? '<span translate="no">' + esc(caducat) + '</span>' : 'Consulta bpa.icgc.cat';
      $('f-bpa').innerHTML = caducat ? '<p class="peu" translate="no">' + esc(caducat).replace('bpa.icgc.cat', '<a href="https://bpa.icgc.cat/" target="_blank" rel="noopener">bpa.icgc.cat</a>') + '</p>' : '<p class="carregant error">No s\'ha pogut carregar el butlletí d\'aquesta zona. <a href="https://bpa.icgc.cat/" target="_blank" rel="noopener">Obre bpa.icgc.cat</a>.</p>';
      document.dispatchEvent(new CustomEvent('muntanya:bpa', { detail: ll }));
    });
  }

  function webcam(ll) {
    var best = null, sc = 1e9;
    WEBCAMS.forEach(function (c) { var d = km(ll.lat, ll.lon, c[2], c[3]), s = d + Math.abs(c[4] - ll.alt) / 150; if (s < sc) { sc = s; best = c; best.km = d; } });
    if (!best || best.km > 35) { $('f-cam').innerHTML = '<p class="carregant">No hi ha cap webcam a prop d\'aquest lloc.</p>'; return; }
    var r = Math.floor(Date.now() / 600000);
    $('f-cam').innerHTML = '<a class="webcam" href="' + CAMS + best[0] + '.jpg?r=' + r + '" target="_blank" rel="noopener" title="Obre la imatge a mida completa">' +
      '<img alt="' + esc(best[1]) + '" src="' + CAMS + best[0] + '-mini.jpg?r=' + r + '" onerror="this.parentNode.innerHTML=\'<p class=&quot;carregant error&quot;>La webcam no respon ara mateix.</p>\'">' +
      '<div class="peu-cam"><b>' + esc(best[1]) + '</b><span>' + nf(best[4]) + '\u00a0m · a ' + nf(best.km) + '\u00a0km del lloc</span></div></a>' +
      '<p class="peu">Imatge del <a href="https://www.projecte4estacions.com/" target="_blank" rel="noopener">Projecte 4 Estacions</a> (CC BY-SA), s\'actualitza cada pocs minuts.</p>';
  }

  // Refugis a prop (dades/refugis.json, d'OpenStreetMap amb scripts/refugis_osm.py): els 3 més propers en 25 km,
  // amb l'enllaç a la predicció del Meteocat per a refugis i a la web del refugi, i la neu del satèl·lit al voltant
  var REFUGIS_MAX_KM = 25, REFUGIS_N = 3, refugisDades = null;
  function refugis(ll) {
    var cont = $('f-refugis');
    if (!refugisDades) { refugisDades = json('dades/refugis.json').then(function (r) { return r.refugis || []; }).catch(function () { refugisDades = null; return []; }); }
    refugisDades.then(function (llista) {
      if (actualLloc !== ll) { return; }
      var a_prop = llista.map(function (r) { return { r: r, km: km(ll.lat, ll.lon, r[1], r[2]) }; })
        .filter(function (x) { return x.km <= REFUGIS_MAX_KM; })
        .sort(function (a, b) { return a.km - b.km; }).slice(0, REFUGIS_N);
      if (!a_prop.length) { cont.innerHTML = '<p class="carregant">No hi ha cap refugi a menys de 25 km d\'aquest lloc.</p>'; return; }
      cont.innerHTML = a_prop.map(function (x) {
        var r = x.r, dif = r[3] != null && ll.alt != null ? r[3] - ll.alt : null;
        var aqui = x.km < 1 && (dif == null || Math.abs(dif) < 100);   // les coordenades dels llocs són aproximades
        var zr = zonaDe(r[1], r[2]), neu = zr && zr.dins ? neuLocal(r[1], r[2], 500) : null;   // fora de l'àrea d'estudi no hi ha mapa de neu
        var dist = aqui ? '<span>És aquest mateix lloc</span>' :
          '<span>a ' + nf(x.km, x.km < 10 ? 1 : 0) + ' km</span>' + (dif == null || Math.abs(dif) < 50 ? '' : '<span>' + nf(Math.abs(dif)) + (dif > 0 ? ' m més amunt' : ' m més avall') + '</span>');
        var enll = (r[5] ? '<a href="https://www.meteo.cat/prediccio/pirineu/refugis/' + encodeURIComponent(r[5]) + '" target="_blank" rel="noopener">Predicció del Meteocat →</a>' : '') +
          (r[4] ? '<a href="' + esc(r[4]) + '" target="_blank" rel="noopener">Web del refugi →</a>' : '');
        return '<div class="m-refugi"><div class="m-refugi-cap"><b translate="no">' + esc(r[0]) + '</b>' + (r[3] != null ? '<span class="m-refugi-alt">' + nf(r[3]) + ' m</span>' : '') + '</div>' +
          '<div class="m-refugi-dades">' + dist + '</div>' + (neu && neu.dubte <= 30 ? '<span class="m-refugi-neu" title="Terreny nevat en un radi de 500 m del refugi, segons l\'última imatge Sentinel-2">' + nf(Math.round(neu.neu)) + '\u00a0% nevat al voltant</span>' : '') +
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
      if (c.pct != null) { a.style.setProperty('--p', c.pct + '%'); a.style.setProperty('--c', colorLl(c.pct)); }   // barra fina de la llista
    });
  }
  function paginaLloc(ll) {
    var el = $('f-pagina'), k = ll.tipus === 'cim' ? 'cims' : ll.tipus === 'estacio' ? 'estacions' : null;
    var c = LL && k && LL[k][ll.id];
    el.hidden = !c;
    if (!c) { return; }
    var a = el.querySelector('a');
    a.href = PRE + k + '/' + ll.id + '.html';
    a.textContent = k === 'cims' ? { ca: 'Pàgina del cim: la temporada comparada amb altres anys →', es: 'Página de la cumbre: la temporada comparada con otros años →', en: 'Peak page: this season compared with other years →' }[LANG]
      : fw({ ca: 'A les pistes hi ha neu al {0} % · pàgina de l\'estació →', es: 'En las pistas hay nieve en el {0} % · página de la estación →', en: 'Snow on {0} % of the slopes · resort page →' }[LANG], c.pct == null ? '–' : nfl(c.pct));
    a.setAttribute('translate', 'no');
  }
  json('dades/llocs.json').then(function (d) { LL = d; pintaLlocs(); if (actualLloc) { paginaLloc(actualLloc); } }).catch(function () {});

  // ---------- Rànquing ----------
  function ranquing() {
    var l = LLOCS.filter(function (x) { return x.av.pct != null; }).sort(function (a, b) { return b.av.pct - a.av.pct || b.alt - a.alt; });
    var VISIBLES = 12;
    $('r-llista').innerHTML = l.map(function (x, k) {
      return '<button type="button" class="m-fila" data-id="' + x.id + '"' + (k >= VISIBLES ? ' hidden' : '') + '><span class="m-pos">' + (k + 1) + '</span>' +
        '<span class="m-nom">' + esc(x.nom) + '<small>' + TIPUS[x.tipus] + ' · ' + nf(x.alt) + '\u00a0m</small></span>' +
        '<span class="m-barra"><i style="width:' + x.av.pct + '%;background:' + color(x.av.pct) + '"></i></span><span class="m-val">' + x.av.pct + ' %</span></button>';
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
      else if (cerca.setCustomValidity) { cerca.setCustomValidity(NO_TROBAT); cerca.reportValidity(); }
    }
    $('m-cerca').addEventListener('input', function () { if (this.setCustomValidity) { this.setCustomValidity(''); } });
    $('m-cerca').addEventListener('change', busca);
    $('m-cerca').addEventListener('keydown', function (e) { if (e.key === 'Enter') { busca(); } });
    Array.prototype.forEach.call(document.querySelectorAll('.m-filtre'), function (b) {
      b.addEventListener('click', function () {
        filtre = b.getAttribute('data-tipus');
        Array.prototype.forEach.call(document.querySelectorAll('.m-filtre'), function (x) { x.classList.toggle('actiu', x === b); });
        pintaMarques();
      });
    });
    $('f-comparteix').addEventListener('click', function () {
      var b = $('f-comparteix'), u = location.href;
      (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(function () { b.textContent = 'Enllaç copiat ✓'; }, function () { b.textContent = u; })
        .then(function () { setTimeout(function () { b.textContent = 'Copia l\'enllaç'; }, 2500); });
    });
  }
  // També un lloc (#pica-estats): en tornar enrere des de «Fitxa completa del punt» es torna a veure el lloc d'abans
  window.addEventListener('hashchange', function () { var h = location.hash; if (/^#punt=/.test(h) || (actual && perId(h.slice(1)))) { obreHash(h); } });
  function obreHash(h) {
    if (!h || h.length < 2) { return false; }
    var m = h.match(/^#punt=(-?[\d.]+),(-?[\d.]+)$/);
    if (m) { triaPunt(Number(m[1]), Number(m[2])); return true; }
    var ll = perId(h.slice(1)); if (ll) { mostra(ll); return true; }
    return false;
  }

  // ---------- Arrencada ----------
  var serieP = null;
  function carregaSerie() { serieP = serieP || dadesNeu.serie().then(function (d) { D.serie = d; return d; }); return serieP; }
  Promise.all([json('dades/actual.json'), json('dades/zones.geojson')]).then(function (r) {
    actual = r[0]; D.zones = r[1];
    // Si la imatge no té cap núvol a l'àmbit, la llegenda no l'anuncia (com a la portada)
    if (actual.visible >= 100) { document.querySelectorAll('.llegenda-neu .ln-nuvol').forEach(function (i) { i.parentNode.hidden = true; }); }
    $('m-data-sat').textContent = dataCat(actual.data);
    return carregaPixels();
  }).then(function () {
    LLOCS.forEach(function (x) { x.av = avalua(x); });
    // Per a l'assistent de sortida (assistent.js): els mateixos llocs, xifres i frases que la fitxa
    window.MuntanyaAPI = { llocs: LLOCS, actual: actual, cotaZona: cotaZona, frase: frase, mostra: mostra, lloc: function () { return actualLloc; } };
    document.dispatchEvent(new CustomEvent('muntanya:llest'));
    initCerca();
    creaMapaTria();
    ranquing();
    if (!obreHash(location.hash)) {
      // Sense enllaç: primer el teu racó (raco.js), si no l'últim lloc que vas mirar
      var rc = window.Raco && window.Raco.llegeix(), hr = rc && rc.t === 'lloc' ? (rc.id ? '#' + rc.id : rc.hash) : null;
      if (hr && obreHash(hr)) { aturaRealinea(); window.scrollTo(0, 0); }
      else {
        var h = null; try { h = localStorage.getItem('muntanya'); } catch (e) {}
        if (h && /^#punt=/.test(h) === false && perId(h.slice(1))) { var ll = perId(h.slice(1)); mostra(ll); aturaRealinea(); window.scrollTo(0, 0); }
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
