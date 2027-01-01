// Pàgina «Neu en 3D» (neu3d.html): mapa 3D de tot el Pirineu amb navegació lliure (MapLibre GL).
//   Relleu: peces pròpies de dades/relleu/fi (a l'alta muntanya, els models oficials de 5 m; de lluny, el Copernicus GLO-30). De prop on no n'hi ha, el
//     GLO-30 de dades/relleu (també regions/ i oest/), que és d'on surten les altituds i els pendents que es llegeixen; més enllà, Terrain Tiles (AWS Open Data)
//   Neu d'avui: les mateixes peces de 20 m (dades/neu/neu_*.png) que tots els mapes d'avui, tallades en
//     tessel·les al navegador (protocol neu://) i dibuixades píxel a píxel, sense difuminar
//   Dies anteriors: les imatges clares de cada hivern, amb els fotogrames HD del timelapse (~70 m)
//   L'hivern en moviment i el vol sobre la ruta: neu3d-moviment.js, que només es baixa si es demana
//   Fons opcionals: ortofoto i topogràfic en grisos de l'ICGC. Noms dels cims: OpenStreetMap (dades/cims.json; els de les altres
//   regions, dades/cims_regions.json)
// Enllaç per compartir: #ll=lat,lon&zm=zoom&b=orientació&p=inclinació&d=data (també accepta #z=zona)
import * as ml from './vendor/maplibre/maplibre-gl.mjs?v=6.22.0';
import { creaPanells, vigilaBarra, posaClau, creaNotes, creaLlum, creaCercador, apunta, PETIT } from './neu3d-escena.js?v=3';

window.n3Viu = true;   // el navegador entén el programa (n3Antic, a neu3d.html)
const MESOS = ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'];
const $ = (id) => document.getElementById(id);
const nf = (x, d) => Number(x).toLocaleString('ca-ES', { maximumFractionDigits: d || 0 });
const dataCat = (iso) => { const p = String(iso).slice(0, 10).split('-'); return Number(p[2]) + ' ' + MESOS[Number(p[1]) - 1]; };
// Si una dada pròpia no respon en 20 s, es dona per perduda (comu.js ho fa amb les de fora): el mapa no es pot quedar esperant-la
const json = (u) => {
  // Es talla quan fa 20 s que no arriba res, com baixa() (neu3d-tesseles.js), i no als 20 s de començar: amb poca cobertura es tallaven fitxers que encara baixaven
  const prova = async () => {
    const c = new AbortController(); let t = 0; const viu = () => { clearTimeout(t); t = setTimeout(() => c.abort(), 20000); };
    viu();
    try {
      const r = await fetch(u, { signal: c.signal, priority: 'high' }); if (!r.ok) { throw new Error(r.status); }
      if (!r.body || !r.body.getReader) { return await r.json(); }
      const l = r.body.getReader(), parts = []; viu();
      for (;;) { const { done, value } = await l.read(); if (done) { break; } parts.push(value); viu(); }
      return JSON.parse(await new Blob(parts).text());
    } finally { clearTimeout(t); }
  };
  // Un error d'un moment (un 503, un tall curt) es torna a provar un cop
  return prova().catch((e) => { if (e.name === 'AbortError' || /^4/.test(e.message)) { throw e; } return new Promise((ok) => setTimeout(ok, 1500)).then(prova); });
};
const reduit = matchMedia('(prefers-reduced-motion: reduce)').matches;
const MOBIL = Math.min(screen.width, screen.height) < 700;
const LANG = (document.documentElement.lang || 'ca').slice(0, 2);
const mercY = (lat) => { const r = lat * Math.PI / 180; return Math.log(Math.tan(Math.PI / 4 + r / 2)); };

// Vistes per començar: un o dos llocs per zona nivoclimàtica i els grans cims. Cada vista té el seu angle
// (b = cap on mira la càmera, p = inclinació): quasi sempre de cara al nord, amb el sol d'hivern a l'esquena,
// perquè les cares que veus surtin il·luminades com en una foto aèria. La primera és l'entrada del mapa: de cara al sud, amb els Encantats, l'estany
// de Sant Maurici i l'horitzó. Mirant al nord es veien els vessants solells, que són els que tenen menys neu
const LLOCS = [
  { nom: 'Sant Maurici i els Encantats', lat: 42.570, lon: 1.012, zona: 'Pallaresa', b: 192, p: 71, zm: MOBIL ? 13.0 : 13.6 },
  { nom: "Pica d'Estats", lat: 42.667, lon: 1.398, zona: 'Pallaresa', b: 20 },
  { nom: 'Aigüestortes', lat: 42.573, lon: 0.944, zona: 'Ribagorçana - Vall Fosca', b: 340 },
  { nom: 'Montardo i la Restanca', lat: 42.660, lon: 0.870, zona: 'Aran - Franja Nord de la Pallaresa', b: 10 },
  { nom: 'Puigpedrós', lat: 42.480, lon: 1.790, zona: 'Perafita - Puigpedrós', b: 0 },
  { nom: 'Cadí', lat: 42.290, lon: 1.650, zona: 'Vessant Nord del Cadí - Moixeró', b: 170, p: 64 },
  { nom: 'Vall de Núria', lat: 42.397, lon: 2.153, zona: 'Ter - Freser', b: 0 },
  { nom: 'Pedraforca', lat: 42.239, lon: 1.703, zona: 'Prepirineu', b: 345, zm: 12.9 }
];
const CIMS_VISTA = [
  { nom: "Tuca d'Aneto", lat: 42.6311, lon: 0.6567, alt: 3404, b: 10 },
  { nom: 'Besiberri i Comaloforno', lat: 42.5990, lon: 0.8265, alt: 3029, b: 0 },
  { nom: 'Montardo', lat: 42.6333, lon: 0.8753, alt: 2833, b: 330 },
  { nom: 'Pic de Peguera', lat: 42.5405, lon: 1.0120, alt: 2982, b: 20 },
  { nom: 'Montsent', lat: 42.4901, lon: 1.0244, alt: 2883, b: 10 },
  { nom: 'Monteixo', lat: 42.6017, lon: 1.3616, alt: 2905, b: 0 },
  { nom: 'Tossa Plana de Lles', lat: 42.4682, lon: 1.6565, alt: 2904, b: 0 },
  { nom: 'Pic Carlit', lat: 42.5698, lon: 1.9321, alt: 2921, b: 330 },
  { nom: 'Puigmal', lat: 42.3833, lon: 2.1168, alt: 2910, b: 0 },
  { nom: 'Bastiments', lat: 42.4262, lon: 2.2329, alt: 2881, b: 340 },
  { nom: 'Vulturó (Cadí)', lat: 42.2858, lon: 1.6364, alt: 2648, b: 175, p: 64 }
];
// Altres regions del web: la carpeta és la de la seva pàgina i de les seves dades; #z=<nom> obre el mapa amb tota la regió
const REGIONS = [
  { carpeta: 'andorra', nom: 'Andorra', frase: 'La neu a Andorra', llocs: [
    { nom: 'Tot Andorra', lat: 42.535, lon: 1.58, zona: 'Andorra', zm: 10.9, p: 58, b: 0 },
    { nom: 'Comapedrosa', lat: 42.5918, lon: 1.4437, b: 0 },
    { nom: "Pic de l'Estanyó", lat: 42.6087, lon: 1.5926, b: 0 },
    { nom: "Pic Negre d'Envalira", lat: 42.5185, lon: 1.7225, b: 0 }
  ] },
  { carpeta: 'arago', nom: 'Aragó', frase: 'La neu al Pirineu aragonès', llocs: [
    { nom: 'Tot el Pirineu aragonès', lat: 42.52, lon: -0.02, zona: 'Aragó', zm: 8.9, p: 58, b: 0 },
    { nom: 'Aneto', lat: 42.6312, lon: 0.6565, b: 0 },
    { nom: 'Posets', lat: 42.655, lon: 0.4352, b: 0 },
    { nom: 'Mont Perdut', lat: 42.6759, lon: 0.0346, b: 0 },
    { nom: 'Collarada', lat: 42.7139, lon: -0.4706, b: 0 }
  ] },
  { carpeta: 'luchon-navarra', nom: 'De Luchon a Navarra', frase: 'La neu al Pirineu de Luchon a Navarra', llocs: [
    { nom: 'Tot el Pirineu de Luchon a Navarra', lat: 42.9, lon: -0.28, zona: 'De Luchon a Navarra', zm: 8.7, p: 58, b: 0 },
    { nom: 'Vignemale', lat: 42.7735, lon: -0.1485, b: 180 },
    { nom: "Pic du Midi d'Ossau", lat: 42.8443, lon: -0.4365, b: 180 },
    { nom: 'Pic du Midi de Bigorre', lat: 42.9374, lon: 0.141, b: 180 },
    { nom: 'Orhi', lat: 42.9876, lon: -1.006, b: 180 }
  ] },
  { carpeta: 'catalunya-nord-arieja', nom: 'Catalunya Nord i Arieja', frase: "La neu a la Catalunya Nord i l'Arieja", llocs: [
    { nom: "Tota la Catalunya Nord i l'Arieja", lat: 42.56, lon: 1.68, zona: 'Catalunya Nord i Arieja', zm: 8.7, p: 58, b: 0 },
    { nom: 'Canigó', lat: 42.519, lon: 2.4564, b: 180 },
    { nom: 'Pic de Sant Bartomeu', lat: 42.8192, lon: 1.7712, b: 180 },
    { nom: 'Mont Valier', lat: 42.7977, lon: 1.0856, b: 180 }
  ] }
];
const LLOCS_REGIONS = REGIONS.flatMap((R) => R.llocs);
const TOT = { nom: 'Pirineu català', lat: 42.52, lon: 1.50, zm: 8.7, p: 58, b: 0 };   // la serralada al mig de la pantalla, no a dalt de tot, sota el text
// Al mòbil, les vistes d'una regió sencera s'obren una mica més de lluny: si no, no hi cap
const zoomVista = (l) => (!MOBIL || !l.zm || l.zm >= 12 ? l.zm : l === TOT ? 8.3 : l.zm - 0.9);
const TX = {
  es: { 'Ara no es poden comparar dues dates.': 'Ahora no se pueden comparar dos fechas.', 'Tot Andorra': 'Toda Andorra', 'La neu a Andorra': 'La nieve en Andorra', 'Aragó': 'Aragón', 'Tot el Pirineu aragonès': 'Todo el Pirineo aragonés', 'La neu al Pirineu aragonès': 'La nieve en el Pirineo aragonés',
    'De Luchon a Navarra': 'De Luchon a Navarra', 'Tot el Pirineu de Luchon a Navarra': 'Todo el Pirineo de Luchon a Navarra', 'La neu al Pirineu de Luchon a Navarra': 'La nieve en el Pirineo de Luchon a Navarra',
    'Catalunya Nord i Arieja': 'Cataluña Norte y Ariège', 'Tota la Catalunya Nord i l\'Arieja': 'Toda la Cataluña Norte y el Ariège', 'La neu a la Catalunya Nord i l\'Arieja': 'La nieve en la Cataluña Norte y el Ariège', 'Zones': 'Zonas', 'Cims': 'Cumbres', 'Tot el Pirineu': 'Todo el Pirineo', 'Resta del Pirineu català': 'Resto del Pirineo catalán', 'Pirineu català': 'Pirineo catalán', 'Vista general': 'Vista general',
    nit: 'noche', "trenc d'alba": 'amanecer', capvespre: 'atardecer', 'sol baix del matí': 'sol bajo de la mañana', 'sol baix de la tarda': 'sol bajo de la tarde', 'sol de migdia': 'sol de mediodía', 'sol del matí': 'sol de la mañana', 'sol de la tarda': 'sol de la tarde',
    'La llum surt de la posició del sol avui a aquesta hora. La neu és la de la imatge de satèl·lit.': 'La luz sale de la posición del sol hoy a esta hora. La nieve es la de la imagen de satélite.',
    'Ara és de nit o el sol és molt baix: el mapa es veu amb llum de migdia. La neu és la de la imatge de satèl·lit.': 'Ahora es de noche o el sol está muy bajo: el mapa se ve con luz de mediodía. La nieve es la de la imagen de satélite.' },
  en: { 'Ara no es poden comparar dues dates.': 'Two dates cannot be compared right now.', 'Tot Andorra': 'All of Andorra', 'La neu a Andorra': 'Snow in Andorra', 'Aragó': 'Aragon', 'Tot el Pirineu aragonès': 'All of the Aragonese Pyrenees', 'La neu al Pirineu aragonès': 'Snow in the Aragonese Pyrenees',
    'De Luchon a Navarra': 'From Luchon to Navarre', 'Tot el Pirineu de Luchon a Navarra': 'All of the Pyrenees from Luchon to Navarre', 'La neu al Pirineu de Luchon a Navarra': 'Snow in the Pyrenees from Luchon to Navarre',
    'Catalunya Nord i Arieja': 'Northern Catalonia and Ariège', 'Tota la Catalunya Nord i l\'Arieja': 'All of Northern Catalonia and Ariège', 'La neu a la Catalunya Nord i l\'Arieja': 'Snow in Northern Catalonia and Ariège', 'Zones': 'Areas', 'Cims': 'Peaks', 'Tot el Pirineu': 'Whole Pyrenees', 'Resta del Pirineu català': 'Rest of the Catalan Pyrenees', 'Pirineu català': 'Catalan Pyrenees', 'Vista general': 'Overview',
    nit: 'night', "trenc d'alba": 'dawn', capvespre: 'dusk', 'sol baix del matí': 'low morning sun', 'sol baix de la tarda': 'low afternoon sun', 'sol de migdia': 'midday sun', 'sol del matí': 'morning sun', 'sol de la tarda': 'afternoon sun',
    'La llum surt de la posició del sol avui a aquesta hora. La neu és la de la imatge de satèl·lit.': 'The light follows the position of the sun today at this time. The snow is from the satellite image.',
    'Ara és de nit o el sol és molt baix: el mapa es veu amb llum de migdia. La neu és la de la imatge de satèl·lit.': 'It is night or the sun is very low right now: the map is shown in midday light. The snow is from the satellite image.' }
};
// Textos dels botons de MapLibre (en anglès si no se li diuen)
const ML = {
  ca: { 'NavigationControl.ZoomIn': 'Apropa', 'NavigationControl.ZoomOut': 'Allunya', 'NavigationControl.ResetBearing': 'Arrossega per girar el mapa; toca per tornar al nord', 'FullscreenControl.Enter': 'Pantalla completa', 'FullscreenControl.Exit': 'Surt de la pantalla completa', 'AttributionControl.ToggleAttribution': 'Mostra o amaga els crèdits', 'Popup.Close': 'Tanca', 'Map.Title': 'Mapa', 'Marker.Title': 'Marca al mapa' },
  es: { 'NavigationControl.ZoomIn': 'Acercar', 'NavigationControl.ZoomOut': 'Alejar', 'NavigationControl.ResetBearing': 'Arrastra para girar el mapa; toca para volver al norte', 'FullscreenControl.Enter': 'Pantalla completa', 'FullscreenControl.Exit': 'Salir de la pantalla completa', 'AttributionControl.ToggleAttribution': 'Mostrar u ocultar los créditos', 'Popup.Close': 'Cerrar', 'Map.Title': 'Mapa', 'Marker.Title': 'Marca en el mapa' }
};
const tx = (x) => (TX[LANG] && TX[LANG][x]) || x;
const LLETRES = LANG === 'en' ? { N: 'N', E: 'E', S: 'S', O: 'W' } : { N: 'N', E: 'E', S: 'S', O: 'O' };

const ICGC = 'https://geoserveis.icgc.cat/servei/catalunya/mapa-base/wmts/';
const DEM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
const ATR_DEM = window.credit('icgc', 'mdt05', 'rgealti', 'dem', 'terrain');
const ATR_NEU = window.credit('s2');

// =================== LLUM DE L'HORA ===================
// El relleu i la neu s'il·luminen amb el sol real del moment en què obres la pàgina (hora de Madrid, al centre del
// Pirineu català): matí, migdia, capvespre o nit. Es calcula un cop en obrir-la i no canvia sola (res no es mou);
// si tornes a la pestanya més d'una hora després, s'actualitza. ?hora=17:10 fixa una hora d'avui (per a proves).
// Posició del sol: fórmules aproximades de l'Observatori Naval dels EUA (USNO), precises a ~0,1°.
function posicioSol(ms, lat, lon) {
  const r = Math.PI / 180, d = ms / 86400000 - 10957.5;   // dies des de J2000.0
  const g = (357.529 + 0.98560028 * d) * r, q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * r, e = (23.439 - 0.00000036 * d) * r;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = ((18.697374558 + 24.06570982441908 * d) % 24 + 24) % 24;
  const H = (gmst * 15 + lon) * r - ra, f = lat * r;
  const h = Math.asin(Math.sin(f) * Math.sin(dec) + Math.cos(f) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(f) - Math.sin(f) * Math.cos(H));
  return { az: ((az / r) % 360 + 360) % 360, h: h / r };
}
// Moment de la llum: l'hora triada al panell («Llum»), la de ?hora=HH:MM (hora de Madrid) o, si no se'n tria cap, la d'ara. Amb el sol massa baix
// o de nit, llavors, la de migdia: a l'hivern, de les cinc de la tarda a les nou del matí el mapa s'obria fosc i la neu a penes es distingia
let horaTriada = '';   // '', 'ara' o 'HH:MM'
const SOL_PROU = 6;   // graus
// El migdia és quan el sol és més amunt: cap a les 12.55 a l'hivern i a les 13.55 a l'estiu (hora de Madrid)
const MIGDIA = (() => {
  const dia = Math.floor(Date.now() / 86400000) * 86400000, h = (t) => posicioSol(t, 42.45, 1.45).h; let m = dia + 39600000;
  for (let t = m; t < dia + 46800000; t += 300000) { if (h(t) > h(m)) { m = t; } }
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(m));
})();
const horaURL = () => new URLSearchParams(location.search).get('hora') || '';
const llumAuto = () => !horaTriada && !horaURL() && posicioSol(Date.now(), 42.45, 1.45).h < SOL_PROU;
function momentLlum(hora) {
  const m = /^(\d{1,2}):(\d\d)$/.exec(hora || horaTriada || horaURL() || (llumAuto() ? MIGDIA : ''));
  const ara = Date.now();
  if (!m) { return ara; }
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ara));
  const hh = Number(parts.find((x) => x.type === 'hour').value), mm = Number(parts.find((x) => x.type === 'minute').value);
  return ara + ((Number(m[1]) * 60 + Number(m[2])) - (hh * 60 + mm)) * 60000;
}
// Fotogrames clau segons l'altura del sol (°): cel, vel de color sobre el terra (opacitat), brillantor màxima del fons
const CLAUS_LLUM = [
  //  h     cel        horitzó    boira      vel        op    brill. satur.
  [-12, '#0a1830', '#1d2d4d', '#18263f', '#0b1a3a', 0.40, 0.62, -0.35],
  [-4, '#25437a', '#9f8fa3', '#8a83a2', '#33407a', 0.26, 0.76, -0.2],
  [1, '#3d68a7', '#d9b5a8', '#e6c0a2', '#ff9050', 0.09, 0.92, 0],
  [6, '#4777ba', '#f0cdac', '#eadacb', '#ffb070', 0.045, 0.98, 0],
  [14, '#4b82c5', '#dde2e7', '#e2e6eb', '#ffd9a8', 0.025, 1, 0],
  [22, '#4d86c9', '#d6e4f1', '#dfe8f1', '#ffffff', 0, 1, 0]
];
const hex2 = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mesclaHex = (a, b, f) => '#' + hex2(a).map((v, i) => Math.round(v + (hex2(b)[i] - v) * f).toString(16).padStart(2, '0')).join('');
function calculaLlum(hora) {
  const ms = momentLlum(hora), sol = posicioSol(ms, 42.45, 1.45);
  let k = 0; while (k < CLAUS_LLUM.length - 2 && sol.h > CLAUS_LLUM[k + 1][0]) { k++; }
  const a = CLAUS_LLUM[k], b = CLAUS_LLUM[k + 1], f = Math.max(0, Math.min(1, (sol.h - a[0]) / (b[0] - a[0])));
  const n = (i) => a[i] + (b[i] - a[i]) * f, c = (i) => mesclaHex(a[i], b[i], f);
  return { ms, az: sol.az, h: sol.h, cel: c(1), horitzo: c(2), boira: c(3), vel: c(4), op: n(5), brill: n(6), satur: n(7), calculat: Date.now() };
}
let LLUM = calculaLlum();
const celLlum = () => ({ 'sky-color': LLUM.cel, 'horizon-color': LLUM.horitzo, 'fog-color': LLUM.horitzo, 'sky-horizon-blend': 0.8,
  'horizon-fog-blend': 0.55, 'fog-ground-blend': 1, 'atmosphere-blend': 0 });
// Moment del dia en paraules, per al panell de la llum
function momentDia(L = LLUM) {
  const h = L.h, mati = L.az < 180;
  if (h < -6) { return 'nit'; }
  if (h < 1) { return mati ? "trenc d'alba" : 'capvespre'; }
  if (h < 9) { return mati ? 'sol baix del matí' : 'sol baix de la tarda'; }
  return Math.abs(L.az - 180) < 30 ? 'sol de migdia' : mati ? 'sol del matí' : 'sol de la tarda';
}
const ATR_OSM = window.credit('osm');

const E = { capa: 'cap', actual: null, regions: [], clau: 'avui', dates: [], play: null, avuiData: null, mode: 'real', fons: 'orto', gira: null };

// =================== TESSEL·LES DE NEU I DE RELLEU (en treballadors, neu3d-tesseles.js) ===================
// Les fan uns quants Workers alhora (2 al mòbil, 3 o 4 a l'ordinador), perquè el fil principal quedi lliure per dibuixar el
// mapa mentre gires o t'apropes i perquè no calgui esperar que s'acabi una peça per començar la següent.
const capes = {};   // clau -> { parts: [{url, limits}], suau }
const NUCLIS = navigator.hardwareConcurrency || 4, N_TREB = NUCLIS <= 2 ? 1 : MOBIL || NUCLIS < 6 ? 2 : NUCLIS < 8 || (navigator.deviceMemory || 8) < 8 ? 3 : 4;
let alaVegada = 24;   // peces en marxa per treballador; la resta fa cua aquí. Mentre s'obre, gairebé totes: esperen la xarxa. Després, 8: en moure't, el que ja no es veu no ha de fer nosa
const pendents = new Map();
let idTessela = 0;
// Gra de l'ortofoto sobre la neu. Mentre el mapa s'obre no se n'espera: la neu surt llisa. Després, el porta de bon principi si la foto arriba en ESPERA_GRA ms,
// i si no la peça es torna a demanar quan el mapa és quiet, i llavors s'espera que hi sigui (posaGra)
const ESPERA_GRA = 150, gra = { peces: new Set(), cops: new Map(), refent: new Map(), obert: false, tic: 0 };   // peces: les adreces de les que encara no en tenen
// Arriba la resposta d'un treballador
function rep(p, r) {
  const neu = p.tessela && p.url.startsWith('neu:');
  if (neu) { if (r.faltaGra) { gra.peces.add(p.url); demanaGra(); } else { gra.peces.delete(p.url); } }
  if (r.faltaNeu || (r.error && neu)) { incompletes.add(p.url.split('/')[2]); if (p.url.startsWith(compara ? 'neu://cmp-' : 'neu://' + E.clau + '/')) { avisNeu(); } }
  if (r.faltaRelleu || (r.error && p.tessela && p.url.startsWith('dem:'))) { avisRelleu(); }
  if (r.error) { p.ko(new Error(r.error)); } else { p.ok(r.perfil || { data: r.bm, falta: r.faltaRelleu }); }
}
// Les que ja es feien quan s'han deixat de veure, per si tornen: en obrir-se el mapa la càmera puja fins al terreny, i una de cada tres sortia, tornava a entrar i
// es calculava dues vegades
const orfes = new Map(), MAX_ORFES = MOBIL ? 12 : 40;
function llenca(p, r) { if (orfes.get(p.url) === p) { orfes.delete(p.url); } if (r && r.bm && r.bm.close) { r.bm.close(); } }
function deixaOrfe(q) {
  const vella = orfes.get(q.url);
  if (vella && vella !== q) {
    if (vella.resposta && vella.gra) { return; }
    llenca(vella, vella.resposta);
  }
  orfes.set(q.url, q); if (orfes.size > MAX_ORFES) { const v = orfes.values().next().value; llenca(v, v.resposta); }
}
const treballadors = Array.from({ length: N_TREB }, () => {
  const T = { w: null, cua: [], marxa: 0, detalls: 0, segonPla: 0, pes: 0, viu: false, intents: 0, espera: 0 };   // pes: la feina que té pendent
  const llegeix = (e) => {
    const r = e.data, p = pendents.get(r.id); T.viu = true; pendents.delete(r.id);
    if (p) {
      if (p.tessela) { T.marxa--; if (p.lluny != null) { T.segonPla--; } if (p.gra) { T.detalls--; } T.pes -= p.pes; }
      if (!p.anullada) { rep(p, r); } else if (r.error || orfes.get(p.url) !== p) { llenca(p, r); } else { p.resposta = r; }
    }
    seguent(T);
  };
  // Si el codi del treballador no es baixa (tall de xarxa), es torna a engegar, cada cop més espaiat i sense rendir-se: després de tres intents es donava per mort i,
  // encara que la connexió tornés, el mapa ja no s'obria
  const engega = () => {
    T.w = new Worker(new URL('neu3d-tesseles.js?v=35', import.meta.url)); T.w.onmessage = llegeix;
    T.w.onerror = (e) => {
      if (T.viu) { return; }   // ja funcionava: és un error d'una peça, no del treballador
      if (e.preventDefault) { e.preventDefault(); }
      clearTimeout(T.espera); T.espera = setTimeout(T.torna, Math.min(30000, 1500 * 2 ** T.intents++));
    };
  };
  T.torna = () => { if (T.viu) { return; } clearTimeout(T.espera); engega(); if (configura) { T.w.postMessage(configura); } Object.keys(capes).forEach((clau) => T.w.postMessage(missatgeCapa(clau))); pendents.forEach((p) => { if (p.T === T) { T.w.postMessage(p.missatge); } }); };
  engega(); return T;
});
let configura = null;   // l'última configuració, per si s'ha de tornar a engegar algun treballador
const avisaTots = (m) => { if (m.tipus === 'config') { configura = m; } treballadors.forEach((T) => T.w.postMessage(m)); };
// Primer el relleu: sense ell no es dibuixa res, i la neu també el necessita per a la llum. Després, la neu que encara no hi és. El que només hi afegeix detall
// (la foto de prop i el gra de la neu), l'últim i de prop a lluny
const tornDe = (q) => (q.url.startsWith('dem:') ? 0 : q.lluny == null ? 1 + (q.centre || 0) : 2 + q.lluny);
function llunyDe(url) {   // del centre del mapa, en amplades del món
  const m = /(\d+)\/(\d+)\/(\d+)$/.exec(url), n = 2 ** m[1], c = mapa ? ml.MercatorCoordinate.fromLngLat(mapa.getCenter()) : { x: 0.5, y: 0.37 };
  return Math.hypot((Number(m[2]) + 0.5) / n - c.x, (Number(m[3]) + 0.5) / n - c.y);
}
let gestNeu = false;
function seguent(T) {
  while (T.marxa < alaVegada && T.cua.length) {
    // Tant el gra com les fotos fines poden seguir en marxa en canviar de vall.
    // Deixem dos llocs lliures per al relleu i la neu, sis mentre dura el gest.
    let j = -1, millor = Infinity;
    for (let i = 0; i < T.cua.length && millor; i++) {
      const p = T.cua[i];
      if ((p.lluny != null && T.segonPla >= (gestNeu ? 2 : 6)) || (p.gra && (gestNeu || T.detalls >= 4))) { continue; }
      const torn = tornDe(p);
      if (torn < millor) { j = i; millor = torn; }
    }
    if (j < 0) { return; }
    const q = T.cua.splice(j, 1)[0];
    if (q.lluny != null) { T.segonPla++; }
    if (q.gra) { T.detalls++; }
    q.missatge = { tipus: 'tessel·la', id: q.id, url: q.url, cru: q.cru, espera: q.gra ? 0 : gra.obert ? ESPERA_GRA : -1 };
    // Les animacions i comparacions mantenen l'espera normal perquè poden
    // no tenir una segona passada. Explorar el mapa prioritza la cobertura.
    if (gra.obert && !q.gra && q.url.startsWith('neu:') && !E.film && !E.vola && !compara && E.mode === 'real' && E.capa === 'cap') {
      q.missatge.espera = q.avanca || mapa?.isMoving() || T.cua.some(p => !p.gra && p.url.startsWith('neu:')) ? -1 : 48;
    }
    // −1 evita esperar la textura durant el gest. −2 també ajorna la llum fina fins que s'obre el mapa.
    if (!gra.obert && !q.gra && E.mode === 'real' && E.capa === 'cap' && q.url.startsWith('neu://avui/')) { q.missatge.espera = -2; }
    T.marxa++; pendents.set(q.id, q); T.w.postMessage(q.missatge);
  }
}
// Si una peça de neu no es pot baixar, el terreny hi surt pelat, com si no hi hagués neu: es diu sobre el mapa i es torna a demanar
// (cada cop més espaiat) fins que hi és tota
const ESPERES_NEU = [5, 15, 45, 120], faltaNeu = { temps: 0, cops: 0, falta: false };
const incompletes = new Set();   // les dates amb alguna peça que no ha arribat: l'hivern en moviment no les ensenya
function avisNeu() {
  faltaNeu.falta = true; $('n3-falta').hidden = false;
  if (faltaNeu.temps) { return; }
  faltaNeu.temps = setTimeout(tornaNeu, ESPERES_NEU[Math.min(faltaNeu.cops++, ESPERES_NEU.length - 1)] * 1000);
}
// Una regió sencera que no s'ha pogut llegir (carregaRegio) sortia pelada i sense dir res: també és neu que falta
const perdudes = new Set();
let tornant = false;   // dues alhora hi posarien la mateixa regió dos cops
async function tornaNeu() {
  if (tornant) { return; } tornant = true;
  try {
    const r = (await Promise.all([...perdudes].map(carregaRegio))).filter(Boolean);
    if (r.length) {
      if (!mapa.getSource('neu')) { await new Promise((ok) => mapa.once('style.load', ok)); }   // amb poca cobertura, el mapa encara s'està obrint
      E.regions = REGIONS.map((R) => E.regions.concat(r).find((g) => g.R === R)).filter(Boolean);
      capes.avui.parts.push(...r.flatMap((g) => g.parts)); enviaCapa('avui'); mapa.getSource('neu')._options.bounds = estil(E.actual.mapa.limits).sources.neu.bounds;
      revisaRotul(); if (llocNom) { llocNom.provisional = true; } revisaNom();   // la data i la regió del que es mira
    }
  } finally { tornant = false; }
  faltaNeu.temps = 0; faltaNeu.falta = false; refesNeu(); if (perdudes.size) { avisNeu(); }
}
function oblidaNeu() {   // una altra data: el que faltava era de la d'abans
  clearTimeout(faltaNeu.temps); Object.assign(faltaNeu, { temps: 0, cops: 0, falta: false }); $('n3-falta').hidden = true; if (perdudes.size) { avisNeu(); }
}
function neuSencera() {   // amb el mapa quiet i tot carregat
  if (!faltaNeu.falta && !faltaNeu.temps) { faltaNeu.cops = 0; $('n3-falta').hidden = true; }
}
// Només es refan les peces que es veuen i que encara no tenen el gra. Abans es canviava l'adreça de tota la capa: cada cop que et paraves es refeia la neu
// sencera i es buidava la de fora de la vista, i en tornar a un lloc ja vist s'havia de tornar a calcular tota
const adrecaNeu = (g, c) => String((g._source.tiles || [])[0]).replace('{z}/{x}/{y}', c.z + '/' + c.x + '/' + c.y);
function senseGra() {
  const l = [];
  Object.values(mapa.style.tileManagers).forEach((g) => { if (g._source && String((g._source.tiles || [])[0]).startsWith('neu://')) { g._inViewTiles.getAllTiles().forEach((t) => { const u = adrecaNeu(g, t.tileID.canonical); if (t.state === 'loaded' && !t.refent && gra.peces.has(u)) { l.push([g, t, u]); } }); } });
  return l;
}
// Tan bon punt el mapa és obert i quiet, sense esperar que hagi arribat tot: esperant-ho, a la primera vista la neu es veia sis segons llisa i arrodonida.
// Cada peça, com a molt tres cops per parada: si el relleu fi o el de les ombres fallen, no es demanen per sempre
function posaGra() {
  clearTimeout(gra.tic); gra.tic = 0;
  if (!gra.obert || !mapa.style || mapa.isMoving() || E.vola || E.film || E.mode !== 'real' || E.capa !== 'cap') { return; }   // sense estil: s'està recuperant el mapa
  senseGra().forEach(([g, t, u]) => { const n = gra.cops.get(u) || 0; if (n > 2) { return; } gra.cops.set(u, n + 1); gra.refent.set(u, performance.now()); g._reloadTile(t.tileID.key, 'reloading'); });
}
const demanaGra = () => { if (!gra.tic) { gra.tic = setTimeout(posaGra, 50); } };
const refentGra = (u) => { const t0 = gra.refent.get(u); gra.refent.delete(u); return t0 != null && performance.now() - t0 < 20000; };   // si no, és una peça que s'havia descarregat: no ha d'esperar res
// La neu i el relleu d'un mateix lloc, al mateix treballador, que aprofita el relleu ja calculat, mentre no en tingui força més de pendent que els altres:
// repartits només pel lloc, un treballava el doble que un altre i la pantalla no era sencera fins que acabava. Les vistes de lluny, totes al primer:
// necessiten les imatges senceres de totes les peces i només cal tenir-les un cop a la memòria
const MARGE = 4, llocs = new Map();   // llocs: peça de zoom 13 (o 12) -> els treballadors que ja en tenen el relleu
const pesDe = (q) => (q.gra ? 3 : q.url.startsWith('dem:') ? 2 : 1);
const menysPle = (l) => l.reduce((a, b) => (b.pes < a.pes ? b : a));
function treballadorDe(url) {
  const m = /\/(\d+)\/(\d+)\/(\d+)$/.exec(url), z = Number(m[1]);
  if (z < 12) { return treballadors[0]; }
  const k = Math.max(0, z - 13), lloc = Math.min(z, 13) + '/' + (Number(m[2]) >> k) + '/' + (Number(m[3]) >> k), T = menysPle(treballadors), seus = llocs.get(lloc);
  if (seus) { const S = menysPle(seus); if (S.pes <= T.pes + MARGE) { return S; } seus.push(T); return T; }
  if (llocs.size > 4000) { llocs.clear(); }
  llocs.set(lloc, [T]); return T;
}
function demanaTessela(params, abort) {
  return new Promise((ok, ko) => {
    const ambGra = refentGra(params.url); let q = orfes.get(params.url);
    // Tornant a una zona, la passada fina pot seguir esperant textures.
    // Reutilitzem-la si ja és a punt. Si no, el primer pla no l'ha d'esperar.
    const avanca = q && q.gra && !ambGra && !q.resposta && !E.film && !compara && !E.vola;
    if (q && !avanca && (q.gra || !ambGra)) {
      orfes.delete(q.url); Object.assign(q, { ok, ko, anullada: false }); if (q.resposta) { rep(q, q.resposta); return; }
    } else {
      const T = treballadorDe(params.url); q = { id: ++idTessela, url: params.url, cru: params.cru, ok, ko, tessela: true, gra: ambGra, avanca: !!avanca };
      if (q.gra || q.url.startsWith('fina:')) { q.lluny = llunyDe(q.url); }
      else if (gra.obert && q.url.startsWith('neu:')) { q.centre = llunyDe(q.url); }
      q.pes = pesDe(q); T.pes += q.pes; q.T = T; T.cua.push(q); seguent(T);
    }
    abort.signal.addEventListener('abort', () => {
      // La que encara fa cua ja no es calcula; la que ja està en marxa s'acaba, i es guarda un moment
      const T = q.T, i = T.cua.indexOf(q); if (i >= 0) { T.cua.splice(i, 1); T.pes -= q.pes; } else if (!pendents.has(q.id)) { return; } else { deixaOrfe(q); }
      q.anullada = true; ko(new DOMException('Aborted', 'AbortError'));
    });
  });
}
// Cada punt pot dir de quina regió ha de ser la neu (de: «dades/», «arago/»…): a la frontera hi ha peces de totes dues
const demanaPerfil = (punts, clau) => new Promise((ok, ko) => { const id = ++idTessela, T = treballadors[0], missatge = { tipus: 'perfil', id, punts, clau }; pendents.set(id, { ok, ko, T, missatge }); T.w.postMessage(missatge); });
function missatgeCapa(clau) { const c = capes[clau]; return { tipus: 'capa', clau, parts: c.parts, suau: c.suau, interpola: clau === 'avui' }; }
function enviaCapa(clau) { if (capes[clau]) { avisaTots(missatgeCapa(clau)); } }
// Canviant de data de pressa, MapLibre es queda amb l'última resposta que arriba, no amb l'última que ha demanat: hi podia quedar pintada la
// neu d'un altre dia sota el rètol del nou. Una peça que arriba tard es torna a demanar amb la data que hi ha posada
async function tesselaNeuAra(params, abort) {
  // El relleu es pot començar sense les regions. Cap peça de neu
  // (ni les frontereres) no es calcula fins que la llista és sencera.
  if (E.esperaRegions) {
    await E.esperaRegions;
    if (abort.signal.aborted) { throw new DOMException('Aborted', 'AbortError'); }
  }
  for (let url = params.url; ;) {
    const r = await demanaTessela({ ...params, url }, abort);
    if (E.film || compara || url.startsWith('neu://cmp-')) { return r; }   // l'hivern en moviment i la cortina porten les seves dates
    const ara = urlNeu(E.clau).replace('{z}/{x}/{y}', '');
    if (url.startsWith(ara)) { return r; }
    url = ara + /\d+\/\d+\/\d+$/.exec(url)[0];
  }
}
// La cua d'imatges de MapLibre és una de sola per a totes les fonts, i de 16: en moure't, la neu s'esperava darrere de l'ortofoto. Les baixades de cada
// servidor ja les limita el navegador, i les peces calculades, els treballadors (alaVegada)
ml.setMaxParallelImageRequests(64);
ml.addProtocol('neu', tesselaNeuAra);
ml.addProtocol('fina', demanaTessela);
// Amb 64, encara: mentre el mapa es mou MapLibre només en deixa passar vuit alhora, i el relleu i la neu, que no surten de cap servidor seu, s'esperaven
// darrere de la foto fins que paraves. Aquestes dues es demanen als treballadors directament
async function carregaPeca(p, demana, posa) {
  if (p.abortController) { p.abortController.abort(); }   // la d'abans encara era en marxa (un altre dia, una altra hora): la bona és aquesta
  const control = p.abortController = new AbortController(), vigent = () => p.abortController === control;
  try {
    const d = await demana(control);
    if (p.aborted) { p.state = 'unloaded'; return undefined; }
    if (!vigent()) { return { unmodified: true }; }
    delete p.abortController; posa(d); p.state = 'loaded'; return undefined;
  } catch (e) {
    if (p.aborted) { p.state = 'unloaded'; return undefined; }
    if (!vigent()) { return { unmodified: true }; }
    delete p.abortController; p.state = 'errored'; throw e;
  }
}
const FontImatge = ml.RasterTileSource.prototype, carregaImatge = FontImatge.loadTile, treuImatge = FontImatge.unloadTile;
FontImatge.loadTile = function (p) {
  const buida = this.map.terrain && this.map.terrain._emptyDemTexture;   // la classe de textures de MapLibre no s'exporta: surt d'aquesta, que sempre hi és
  const font = (this.tiles || [])[0];
  if (!String(font).startsWith('neu:')) { return carregaImatge.call(this, p); }
  if (!buida) {   // Les primeres peces poden arribar abans del primer tros de terreny.
    const carrega = carregaImatge.call(this, p);
    const marca = (r) => { if (!p.aborted && p.texture && this.tiles[0] === font) { p.n3Neu = font; } return r; };
    return typeof carrega?.then === 'function' ? carrega.then(marca) : marca(carrega);
  }
  const c = p.tileID.canonical, opcions = { useMipmap: true, premultiply: this._premultiplyAlpha }, refent = p.state === 'reloading' && p.texture && p.n3Neu === font;
  const fet = carregaPeca(p, (control) => tesselaNeuAra({ url: this.tiles[0].replace('{z}/{x}/{y}', c.z + '/' + c.x + '/' + c.y) }, control), ({ data }) => {
    const pintor = this.map.painter, gl = pintor.context.gl;
    p.n3Neu = font;
    p.texture = p.texture || pintor.getTileTexture(data.width);
    if (p.texture) { p.texture.update(data, opcions); } else { p.texture = new buida.constructor(pintor.context, data, gl.RGBA, opcions); p.texture.bind(gl.LINEAR, gl.CLAMP_TO_EDGE, gl.LINEAR_MIPMAP_NEAREST); }
    data.close();
  });
  // Mentre se li posa el gra, la peça continua sent bona: si et mous, es guarda com està i no s'ha de tornar a fer sencera
  if (!refent) { return fet; }
  p.state = 'loaded'; p.refent = true;
  return fet.then((x) => { p.refent = false; return x; }, () => { p.refent = false; p.state = 'loaded'; return { unmodified: true }; });   // si falla, es queda llisa
};
FontImatge.unloadTile = function (p) { if (p.abortController) { p.abortController.abort(); delete p.abortController; } return treuImatge.call(this, p); };
// Les altituds d'una peça, com el DEMData de MapLibre: en tres bytes, amb dos píxels dels veïns a cada costat
class Altituds {
  constructor({ cru, dim, min, max }) { Object.assign(this, { data: cru, bytes: new Uint8Array(cru.buffer), dim, stride: dim + 4, min, max }); }
  alt(k) { const b = this.bytes; return b[k] * 256 + b[k + 1] + b[k + 2] / 256 - 32768; }
  get(x, y) { return this.alt(((y + 2) * this.stride + x + 2) * 4); }
  sampleBilinear(x, y) {
    const a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, S = this.stride * 4, k = (b + 2) * S + (a + 2) * 4;
    return (this.alt(k) * (1 - u) + this.alt(k + 4) * u) * (1 - v) + (this.alt(k + S) * (1 - u) + this.alt(k + S + 4) * u) * v;
  }
  getUnpackVector() { return [256, 1, 1 / 256, 32768]; }
  getPixels() { return { width: this.stride, height: this.stride, data: this.bytes }; }
  backfillBorder(vei, dx, dy) {
    const T = this.dim, S = this.stride, d = this.data, v = vei.data; if (vei.dim !== T) { return; }
    const [x0, w] = dx < 0 ? [-2, 2] : dx > 0 ? [T, 2] : [0, T], [y0, h] = dy < 0 ? [-2, 2] : dy > 0 ? [T, 2] : [0, T];
    for (let j = y0; j < y0 + h; j++) { const o = (j + 2) * S + x0 + 2, p = (j - dy * T + 2) * S + x0 - dx * T + 2; for (let i = 0; i < w; i++) { d[o + i] = v[p + i]; } }
  }
}
// I el relleu, un sol cop: el terreny (dem) i l'ombrejat (demo) són dues fonts amb les mateixes peces, i cada cop que una capa de l'ombrejat s'amagava o tornava
// a sortir MapLibre les hi feia demanar totes: en obrir el mapa, cada peça es calculava quatre vegades
const relleus = new Map();   // les que s'estan fent: { p, n: quants l'esperen, control }
function demanaRelleu(nom, control) {
  let r = relleus.get(nom);
  if (!r) {
    r = { n: 0, control: new AbortController() }; relleus.set(nom, r);
    const treu = () => { if (relleus.get(nom) === r) { relleus.delete(nom); } };
    r.p = demanaTessela({ url: 'dem://' + nom, cru: true }, r.control).then(({ data, falta }) => Object.assign(new Altituds(data), { provisional: !!falta }));   // provisional: ha fallat una baixada i s'ha de tornar a demanar (refesErrades)
    r.p.then(treu, treu);
  }
  r.n++;
  return new Promise((ok, ko) => {
    control.signal.addEventListener('abort', () => { if (--r.n < 1) { if (relleus.get(nom) === r) { relleus.delete(nom); } r.control.abort(); } ko(new DOMException('Aborted', 'AbortError')); });
    r.p.then(ok, ko);
  });
}
function veines(t) {   // les vuit del voltant, per copiar-ne la vora (tile_manager_raster_dem.ts)
  const { z, x, y } = t.canonical, n = 2 ** z, v = {};
  for (let j = Math.max(0, y - 1); j <= Math.min(n - 1, y + 1); j++) { for (let i = x - 1; i <= x + 1; i++) { if (i !== x || j !== y) { v[new t.constructor(t.overscaledZ, t.wrap + Math.floor(i / n), z, (i + n) % n, j).key] = { backfilled: false }; } } }
  return v;
}
ml.RasterDEMTileSource.prototype.loadTile = async function (p) {
  if (p.abortController) { return { unmodified: true }; }   // ja és en camí, i el relleu no canvia
  if (p.state === 'reloading' && p.dem && !p.dem.provisional) { p.state = 'loaded'; return { unmodified: true }; }
  const c = p.tileID.canonical, posa = (d) => {
    // Si n'hi havia una de provisional (a 0 m o de 30 m), les veïnes ja n'havien copiat la vora: que la tornin a copiar, i aquesta la seva
    p.neighboringTiles = veines(p.tileID);
    if (p.dem) { Object.keys(p.neighboringTiles).forEach((k) => Object.values(this.map.style.tileManagers).forEach((g) => { const q = g._source === this && g._inViewTiles.getTileById(k), v = q && q.neighboringTiles && q.neighboringTiles[p.tileID.key]; if (v) { v.backfilled = false; } })); }
    p.dem = d; p.needsHillshadePrepare = p.needsTerrainPrepare = p.needsColorReliefPrepare = true;
  };
  p.neighboringTiles = veines(p.tileID);
  for (const g of Object.values(this.map.style.tileManagers)) {   // ja la té l'altra font
    const q = g._source !== this && g._source.type === 'raster-dem' && (g._inViewTiles.getTileById(p.tileID.key) || g._outOfViewCache.getByKey(p.tileID.key));
    if (q && q.dem && !q.dem.provisional) { posa(q.dem); p.state = 'loaded'; return undefined; }
  }
  return carregaPeca(p, (control) => demanaRelleu(this.tiles[0].slice('dem://'.length).replace('{z}/{x}/{y}', c.z + '/' + c.x + '/' + c.y), control), posa);
};
// Foto de fons pròpia de fora de Catalunya (scripts/fons_regions.py), la mateixa que al mapa de la portada: tapa els graons
// quadrats on s'acaba l'ortofoto de l'ICGC. Només es demanen les rajoles que hi ha (llista.json); on no n'hi ha, transparent.
// Té 14 m per píxel: de prop, el detall el posa la capa «foto-fina», feta al treballador amb una ortofoto oficial i els colors d'aquesta foto. Abans
// la foto s'esvaïa entre els zooms 12,8 i 13,8: fins llavors tapava l'ortofoto bona, i després en sortia una altra de més fosca i amb el granit
// de la Maladeta tan blanc que semblava neu
const FOTOS = { entorn: [7, 11], regions: [8, 12], andorra: [8, 12] };
const idFoto = (nom) => 'foto-' + nom, IDS_FOTO = [...Object.keys(FOTOS).map(idFoto), 'foto-fina'];
// On hi ha una ortofoto amb detall de debò (detall: la de l'ICGC; ign: la francesa) i on la foto pròpia la tapa sencera (scripts/fons_fina.py): cel·les del zoom 12
const cella = { detall: null, ign: null, opac: null, neta: null };   // neta: on l'ortofoto té neu vella i s'hi posa la del 2019 (scripts/foto_neta.py)
const foraNeta = json('img/foto-neta/neta.json').then((f) => f.llista, () => ({}));   // sense la llista, es veu l'ortofoto vigent
foraNeta.then((l) => { cella.neta = new Set(l[12]); if (mapa) { triaPeces(); mapa._update(); } });
const aNeta = (z, x, y) => !!cella.neta && z >= 12 && cella.neta.has((x >> (z - 12)) + '/' + (y >> (z - 12)));
const aCella = (files, z, x, y) => { const k = z - 12, f = k >= 0 && files && files[y >> k]; return !!f && f.some(([a, b]) => (x >> k) >= a && (x >> k) <= b); };
let copsFina = 0;
(function demanaFina() {   // si falla es torna a demanar: sense la llista, tota la sessió amb la foto de 14 m sola. _update: que es tornin a triar les peces encara que el mapa sigui quiet
  json('img/fons-regions/fina.json').then((f) => { Object.assign(cella, f); if (mapa) { triaPeces(); mapa._update(); } }).catch(() => { if (++copsFina < 8) { setTimeout(demanaFina, 5000 * copsFina); } });
})();
// Cada font només demana les peces que es veuran: la fina, on hi ha detall; l'ortofoto, on no queda tapada
const FILTRES = { 'foto-fina': (z, x, y) => aCella(cella.detall, z, x, y) || aCella(cella.ign, z, x, y) || aNeta(z, x, y), orto: (z, x, y) => !aCella(cella.opac, z, x, y), 'orto-hd': (z, x, y) => !aCella(cella.opac, z, x, y) };
function triaPeces() {
  Object.keys(FILTRES).forEach((id) => {
    const f = mapa.getSource(id); if (!f || f.filtrada) { return; }
    const abans = f.hasTile.bind(f); f.filtrada = true; f.hasTile = (t) => abans(t) && FILTRES[id](t.canonical.z, t.canonical.x, t.canonical.y);
  });
}
// Quanta part del que ja s'ha vist es queda a la memòria, en pantalles senceres de peces: [ordinador, mòbil amb 4 GB o més, mòbil just o que no ho diu].
// La neu és la que més costa de tornar a fer; la foto més fina (orto-hd) només serveix amb el mapa quiet i ocupava més que totes les altres juntes
const GUARDA = { neu: [6, 5, 3], dem: [5, 4, 2], demo: [5, 4, 2], orto: [4, 4, 2], 'foto-fina': [4, 4, 2], 'orto-hd': [1, 1, 1] };
function guardaPeces() {
  const k = !MOBIL ? 0 : navigator.deviceMemory >= 4 ? 1 : 2;
  Object.keys(GUARDA).forEach((id) => { const g = mapa.style.tileManagers[id]; if (g) { g._maxTileCacheZoomLevels = GUARDA[id][k]; } });
}
let llistaFotos = null, hiHaFoto = null;   // hiHaFoto: les rajoles de foto pròpia que hi ha (nom/z/x/y). Les altres no cal ni demanar-les
// Les que tapen la neu vella de l'ortofoto (img/foto-neta) van a la capa de «regions», però surten d'una altra llista
Object.keys(FOTOS).forEach((nom) => { FILTRES[idFoto(nom)] = (z, x, y) => !hiHaFoto || [nom, nom === 'regions' ? 'neta' : nom].some((n) => hiHaFoto.has(n + '/' + z + '/' + x + '/' + y)); });
async function rajolaFoto(params, control) {
  const [nom, z, x, y] = params.url.slice('foto://'.length).split('/');
  llistaFotos = llistaFotos || Promise.all([json('img/fons-regions/llista.json'), foraNeta]).then(([l, neta]) => {
    const hi = new Set(); l = Object.assign({}, l, { neta });
    Object.keys(l).forEach((n) => Object.keys(l[n]).forEach((k) => l[n][k].forEach((t) => hi.add(n + '/' + k + '/' + t))));
    hiHaFoto = hi; return hi;
  }).catch((e) => { llistaFotos = null; throw e; });   // peça fallida: es tornarà a demanar (refesErrades)
  const lloc = '/' + z + '/' + x + '/' + y, l = await llistaFotos, que = [];
  if (l.has(nom + lloc)) { que.push('fons-regions/' + nom); }
  if (nom === 'regions' && l.has('neta' + lloc)) { que.push('foto-neta'); }   // en la mateixa capa: una font més es paga a cada fotograma
  if (!que.length) { return { data: await createImageBitmap(new ImageData(1, 1)) }; }
  const peces = await Promise.all(que.map(async (c) => { const r = await fetch('img/' + c + lloc + '.webp', { signal: control.signal }); if (!r.ok) { throw new Error('foto ' + r.status); } return r; }));
  if (peces.length < 2) { return { data: await peces[0].arrayBuffer() }; }
  const [a, b] = await Promise.all(peces.map((r) => r.blob().then((q) => createImageBitmap(q)))), c = new OffscreenCanvas(a.width, a.height), cx = c.getContext('2d');
  cx.drawImage(a, 0, 0); cx.drawImage(b, 0, 0, a.width, a.height); a.close(); b.close();
  return { data: await createImageBitmap(c) };   // i no transferToImageBitmap: Safari hi perd la transparència (premulCal)
}
ml.addProtocol('foto', rajolaFoto);
let versioNeu = 0;
// Índexs del relleu propi: el rectangle de Catalunya i, per omplir el que en queda fora, l'Aragó, França i Navarra. Amb el d'AWS, el Mont Perdut
// sortia 126 m massa baix i hi havia un graó a 2 km de l'Aneto
const relleuPropi = () => Promise.all([() => json('dades/relleu/index.json'), () => json('dades/relleu/regions/index.json'), () => json('dades/relleu/oest/index.json')].map((f, i) => f().catch(() => new Promise((ok) => setTimeout(ok, 1500)).then(f)).then((x) => Object.assign(x, { dir: ['', 'regions/', 'oest/'][i] }), () => null)))
  .then(([a, ...altres]) => (a ? Object.assign(a, { altres: altres.filter(Boolean) }) : null));
const urlNeu = (clau) => 'neu://' + clau + '/' + E.mode + versioNeu + (E.mode === 'real' ? '@' + LLUM.az.toFixed(1) + ',' + LLUM.h.toFixed(1) : '') + '/{z}/{x}/{y}';

// =================== CAPES DE RELLEU (ter://tipus/clau/versió/z/x/y) ===================
// Hores de sol al solstici (terreny.js). El terreny d'allaus no és una capa: només al planificador de rutes, amb avís.
const ATR_TER = window.credit('dem');
async function tesselaTerreny(params) {
  const m = params.url.match(/^ter:\/\/([^/]+)\/([^/]+)\/[^/]+\/(\d+)\/(\d+)\/(\d+)/);
  const T = 512, capa = capes[m[2]];
  const img = await window.Terreny.tessela(m[1], Number(m[3]), Number(m[4]), Number(m[5]), T, capa ? capa.parts : []);
  const c = new OffscreenCanvas(T, T); c.getContext('2d').putImageData(img, 0, 0);
  return { data: await createImageBitmap(c) };
}
if (window.Terreny) { ml.addProtocol('ter', tesselaTerreny); }
let versioTer = 0;
const urlTer = () => 'ter://' + 'sol' + '/' + E.clau + '/' + versioTer + '/{z}/{x}/{y}';

// =================== NOMS ===================
// Text de veritat, amb la lletra del web: MapLibre el dibuixa a la targeta gràfica, net a qualsevol mida i sense cap imatge per rètol. El mapa tria quins
// hi caben (els més alts primer). Nivells d'un cim: [zoom de la peça a partir del qual surt, altitud mínima]. Cap a l'horitzó les peces són de menys zoom:
// de lluny només hi queden els grans
const NIVELLS = [[13, -1], [12, 2300], [11, 2700], [7, 3000]], CIMS = ['cims', 'cims-grans', 'cims-caps'], CAPES_NOMS = ['llocs', 'refugis', ...CIMS];
const DOMINI = 10, COTA_DOMINI = 1900;   // el cim més alt de DOMINI km a la rodona surt de lluny encara que no arribi a 3.000 m: si no, de l'Aneto a l'oest i al Prepirineu no hi havia cap nom
function nivellCim(ele) { let k = 0; NIVELLS.forEach((n, i) => { if (ele != null && ele >= n[1]) { k = i; } }); return k; }
// Només els cims amb altitud i, de cada grup d'antecims a menys de 600 m, el més alt: col·locar milers de rètols
// sobre el relleu a cada fotograma era el que més alentia el mapa
// Els cims que la gent busca, amb el nom de sempre: els de les pàgines de cims (dades/llocs.json) i dos més. Van davant dels altres encara que siguin
// més baixos. Només per altitud, al Pedraforca hi deia «Pollegó Superior» i el Mont-roig i el Gran Encantat no sortien
const EMBLEMES = [
  ["Pica d'Estats", 42.667, 1.3979], ["Montardo d'Aran", 42.6333, 0.8753], ["Besiberri Nord", 42.6053, 0.8263], ["Comaloforno", 42.5914, 0.8278],
  ["Tuc de Molières", 42.6295, 0.6986], ["Tuc de Maubèrme", 42.7938, 0.9171], ["Bassiero", 42.6067, 0.9954], ["Peguera", 42.5405, 1.012],
  ["Mont-roig", 42.7107, 1.1768], ["Pic de Certascan", 42.712, 1.2777], ["Monteixo", 42.6017, 1.3616], ["Salòria", 42.5145, 1.3851],
  ["Puigpedrós", 42.4876, 1.7619], ["Tosa d'Alp", 42.3206, 1.8927], ["Vulturó", 42.2858, 1.6364], ["Pedraforca", 42.2399, 1.7029],
  ["Puigmal", 42.3833, 2.1168], ["Bastiments", 42.4262, 2.2329], ["Gra de Fajol", 42.4155, 2.2478], ["Balandrau", 42.3701, 2.2196],
  ["Taga", 42.2808, 2.2099], ["Gran Encantat", 42.5684, 1.0148], ["Canigó", 42.5189, 2.4566],
  ["Aneto", 42.6311, 0.6567], ["Posets", 42.6546, 0.4352], ["Mont Perdut", 42.6755, 0.0344], ["Vignemale", 42.7739, -0.1473], ["Comapedrosa", 42.5918, 1.4437]
];
// D'altres, a l'OpenStreetMap hi tenen un nom que gairebé ningú no fa servir: només se'ls canvia el nom, sense passar davant de ningú
const SOBRENOMS = [["Taillon", 42.6936, -0.0513], ["Cilindro de Marboré", 42.6848, 0.0239], ["Pico Marboré", 42.6928, 0.0116], ["Garmo Negro", 42.7716, -0.2642],
  ["Pico Espadas", 42.6498, 0.4266], ["Mesa de los Tres Reyes", 42.9194, -0.7275], ["Peña Montañesa", 42.4908, 0.1993]];
const CAPS = new Set(['Pica d\'Estats', 'Puigmal', 'Pedraforca', 'Canigó', 'Aneto', 'Posets', 'Mont Perdut', 'Vignemale', 'Comapedrosa']);   // els que ha de dir sempre la vista general
const enUna = (l, c) => l.find((q) => Math.abs(q[1] - c[1]) < 3e-4 && Math.abs(q[2] - c[2]) < 3e-4), emblema = (c) => enUna(EMBLEMES, c);
const nomCim = (c) => (emblema(c) || enUna(SOBRENOMS, c) || c)[0];
// Un sol format per a tots els cims: fer-ne un de nou per a cadascun (toLocaleString) era un terç de la feina de triar-los, en obrir
let formatAlt = null; const nfA = (x) => (formatAlt = formatAlt || new Intl.NumberFormat(LOCAL, { maximumFractionDigits: 0, useGrouping: true })).format(Number(x)) + '\u00a0m';
function cimsGeo(llista) {
  // Menys rètols = gir més fluid: un cim per cada 0,6 km (≥2700 m), 1 km (≥2300 m) o 1,5 km (la resta)
  const tria = [], cel = {}, celD = {}, G = 1.5, kx = 111.32 * Math.cos(42.5 * Math.PI / 180), ky = 110.574;
  const prop = (c, m, X, Y, D) => {   // n'hi ha cap dels triats (tots més alts) a menys de D km? (m: mida de les cel·les, ≥ D)
    const gx = Math.floor(X / m), gy = Math.floor(Y / m);
    for (let a = -1; a <= 1; a++) { for (let b = -1; b <= 1; b++) { const l = c[(gx + a) + ',' + (gy + b)]; if (l && l.some((q) => Math.hypot(q[0] - X, q[1] - Y) < D)) { return true; } } }
    return false;
  };
  const posa = (c, m, X, Y) => { const k = Math.floor(X / m) + ',' + Math.floor(Y / m); (c[k] = c[k] || []).push([X, Y]); };
  const emb = new Set(llista.map((c, i) => i).filter((i) => emblema(llista[i])));
  const ordre = llista.map((c, i) => i).filter((i) => llista[i][3] != null && llista[i][3] >= 1200 && !/^Antecima/.test(llista[i][0])).sort((a, b) => emb.has(b) - emb.has(a) || llista[b][3] - llista[a][3] || a - b);
  ordre.forEach((i) => {   // primer els emblemes i després de més alt a més baix
    const c = llista[i], D = c[3] >= 2700 ? 0.6 : c[3] >= 2300 ? 1 : 1.5, X = c[2] * kx, Y = c[1] * ky;
    if (prop(cel, G, X, Y, D)) { return; }
    const mana = emb.has(i) || (c[3] >= COTA_DOMINI && !prop(celD, DOMINI, X, Y, DOMINI));
    posa(cel, G, X, Y); if (!emb.has(i) || c[3] >= 2700) { posa(celD, DOMINI, X, Y); }
    tria.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [c[2], c[1]] }, properties: { i, nom: nomCim(c), alt: '\n' + nfA(c[3]), emb: emb.has(i) ? 1 : 0, cap: emb.has(i) && CAPS.has(nomCim(c)) ? 1 : 0, z: NIVELLS[mana ? NIVELLS.length - 1 : nivellCim(c[3])][0], ord: -c[3] - (emb.has(i) ? 5000 : 0) } });
  });
  return { type: 'FeatureCollection', features: tria };
}
let cimsLlista = [], refugis = [];   // refugis: [nom, lat, lon, altitud, web] (dades/refugis.json, OpenStreetMap)
const nomRefugi = (n) => n.replace(/^(?:Xalet |Casa-)?(?:[Rr]efugi|Refuge|Refugio)(?: forestal)? (?:«|(?:de les|de la|dels|dera|del|des|du|de) |d['’])?/, '').replace('»', '').replace(/^\p{Ll}/u, (x) => x.toUpperCase());
// Els cims, en blanc i amb un fil que baixa fins al cim; els refugis, amb una caseta; les valls, espaiades; l'aigua, en blau clar
const LLETRA = ['Neu Xifres SemiBold'], LLETRA_FINA = ['Neu Xifres Medium'], RET = MOBIL ? 13 : 15;
const NOM_CIM = { 'icon-image': 'n3-fil', 'icon-anchor': 'bottom', 'icon-padding': 0, 'text-field': ['format', ['get', 'nom'], {}, ['get', 'alt'], { 'font-scale': 0.88 }],
  'text-font': LLETRA, 'text-size': ['case', ['==', ['get', 'emb'], 1], RET + 2.5, RET], 'text-line-height': 1.05, 'text-max-width': 12, 'text-padding': MOBIL ? 4 : 7, 'symbol-sort-key': ['get', 'ord'] };
const NOM_GRAN = { ...NOM_CIM, 'text-variable-anchor-offset': ['bottom', [0, -1.3], 'bottom-left', [0.45, -0.1], 'bottom-right', [-0.45, -0.1], 'top', [0, 0.45]], 'text-justify': 'auto', 'icon-optional': true };
const CAP_LLUNY = ['all', ['==', ['get', 'cap'], 1], ['<', ['zoom'], 10]];
const VORA = { 'text-halo-color': 'rgba(8,20,40,.9)', 'text-halo-width': 1.7, 'text-halo-blur': 0.15 };   // amb menys vora o més difusa, les altituds es perdien sobre la neu
const ICONES = {
  'n3-fil': [7, 20, (c) => {
    c.lineCap = 'round'; c.strokeStyle = 'rgba(8,20,40,.75)'; c.lineWidth = 3; c.beginPath(); c.moveTo(3.5, 2); c.lineTo(3.5, 17); c.stroke();
    c.fillStyle = 'rgba(8,20,40,.8)'; c.beginPath(); c.arc(3.5, 16.5, 3.2, 0, 7); c.fill();
    c.strokeStyle = '#fff'; c.lineWidth = 1.3; c.beginPath(); c.moveTo(3.5, 2); c.lineTo(3.5, 16); c.stroke(); c.fillStyle = '#fff'; c.beginPath(); c.arc(3.5, 16.5, 2, 0, 7); c.fill();
  }],
  'n3-refugi': [19, 19, (c) => {
    c.fillStyle = 'rgba(8,20,40,.55)'; c.beginPath(); c.arc(9.5, 9.5, 9.2, 0, 7); c.fill(); c.fillStyle = '#ffe9c8'; c.beginPath(); c.arc(9.5, 9.5, 8.2, 0, 7); c.fill();
    c.fillStyle = '#6e3e10'; c.beginPath(); c.moveTo(3.6, 9.6); c.lineTo(9.5, 4.2); c.lineTo(15.4, 9.6); c.lineTo(13.8, 9.6); c.lineTo(13.8, 13.8); c.lineTo(10.7, 13.8); c.lineTo(10.7, 10.8); c.lineTo(8.3, 10.8); c.lineTo(8.3, 13.8); c.lineTo(5.2, 13.8); c.lineTo(5.2, 9.6); c.fill();
  }]
};
function posaIcones() {
  const d = Math.min(3, Math.max(2, Math.ceil(window.devicePixelRatio || 1)));
  Object.entries(ICONES).forEach(([id, [w, h, dibuixa]]) => {
    if (mapa.hasImage(id)) { return; }
    // Llegim els píxels de seguida. Un llenç accelerat aquí espera que la GPU acabi de pintar tot el terreny.
    const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }); c.width = w * d; c.height = h * d; x.scale(d, d); dibuixa(x);
    mapa.addImage(id, x.getImageData(0, 0, w * d, h * d), { pixelRatio: d });
  });
}

// =================== MAPA ===================
const caixa = $('n3-escena'), escena = document.querySelector('.n3-escena-caixa');   // el mapa, i el mapa amb tot el que hi va a sobre
// MapLibre demana WebGL 2, i els treballadors, OffscreenCanvas: sense això el mapa sortia pla i sense neu, o deia que fallava la neu
function suportaWebGL() {
  try { const g = typeof OffscreenCanvas !== 'undefined' && document.createElement('canvas').getContext('webgl2'); if (!g) { return false; } const x = g.getExtension('WEBGL_lose_context'); if (x) { x.loseContext(); } return true; } catch (e) { return false; }
}

// Sota l'ortofoto fina, sempre una altra foto: en moure't, la fina triga a arribar i sense res a sota s'hi veia el relleu pelat.
//   orto-lluny  tot el Pirineu en un sol fitxer de menys de 100 kB (scripts/foto_pirineu.py): un cop baixat, hi és sempre
//   orto-prop   la mateixa ortofoto fins al zoom 12: poques peces, de 7 km, que gairebé sempre ja hi són
const FOTO_PIRINEU = [-1.40625, 42.03297433244139, 3.515625, 43.32517767999294];   // oest, sud, est, nord
const IDS_ORTO = ['orto-lluny', 'orto-prop', 'orto'];   // de sota a dalt
function posaFotoPirineu() {
  if (mapa.getSource('orto-lluny')) { return; }
  const [o, s, e, n] = FOTO_PIRINEU;
  mapa.addSource('orto-lluny', { type: 'image', url: new URL('img/fons-regions/pirineu.webp', document.baseURI).href, coordinates: [[o, n], [e, n], [e, s], [o, s]] });
  mapa.addLayer({ id: 'orto-lluny', type: 'raster', source: 'orto-lluny', layout: { visibility: 'none' }, paint: { 'raster-fade-duration': 0 } }, 'orto-prop');
}
// La foto de tot el Pirineu ja ha baixat
const fotoASota = () => { const f = mapa.getSource('orto-lluny'); return !!f && f.loaded(); };
let mapa = null;
// Mentre el sistema no torna la memòria gràfica només es veu el cel: es diu, i si triga es pot tornar a carregar
let esperaMemoria = 0;
function recuperant(si) {
  const c = $('n3-carrega'); clearTimeout(esperaMemoria); c.hidden = !si; if (!si) { return; }
  c.innerHTML = '<span>' + t('Recuperant el mapa…') + '</span>';
  esperaMemoria = setTimeout(() => {
    const re = document.createElement('button'); re.type = 'button'; re.className = 'reintenta'; re.textContent = t('Torna-ho a provar');
    re.addEventListener('click', () => location.reload()); c.append(re);
  }, 8000);
}
const BUIT = { type: 'FeatureCollection', features: [] };
// El relleu fi, fins a 7 m per píxel. A l'ordinador, en peces de 512 píxels: el doble d'altituds a cada tros de terreny (vegeu neu3d-tesseles.js)
const RELLEU_GRAN = !MOBIL && (!navigator.deviceMemory || navigator.deviceMemory >= 4), URL_DEM = 'dem://' + (RELLEU_GRAN ? 'g/' : '') + '{z}/{x}/{y}', Z_DEM = RELLEU_GRAN ? 13 : 14;
function estil(limits) {
  const caixaDe = (l) => [l[0][1], l[0][0], l[1][1], l[1][0]], bounds = caixaDe(limits);
  // La neu arriba fins a la regió de més enllà: amb els límits del Pirineu català, la de l'Aragó sortia tallada
  const boundsNeu = E.regions.map((g) => caixaDe(g.limits)).reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])], bounds);
  return {
    version: 8,
    // Els canvis de color i d'opacitat, de cop: les capes planes es pinten a les textures del terreny, que no es refan mentre dura una transició (0,3 s), i
    // un tros es quedava amb l'ombra o la llum d'abans
    transition: { duration: 0, delay: 0 },
    sources: {
      dem: { type: 'raster-dem', tiles: [URL_DEM], encoding: 'terrarium', tileSize: 256, maxzoom: Z_DEM, attribution: ATR_DEM },
      demo: { type: 'raster-dem', tiles: [URL_DEM], encoding: 'terrarium', tileSize: RELLEU_GRAN ? 512 : 256, maxzoom: Z_DEM },
      'orto-prop': { type: 'raster', tiles: [ICGC + 'orto/MON3857NW/{z}/{x}/{y}.png'], tileSize: 256, minzoom: 7, maxzoom: 12, attribution: window.credit('icgc-orto') },   // abans que la fina: es demana primer
      // Ortofoto i topogràfic: cada peça de 256 px de l'ICGC es dibuixa a 128 px (un zoom més de detall). El relleu 3D
      // pinta el mapa a 2 píxels per píxel de pantalla; amb peces de 256 la foto quedava a la meitat i es veia tova
      orto: { type: 'raster', tiles: [ICGC + 'orto/MON3857NW/{z}/{x}/{y}.png'], tileSize: 128, maxzoom: 19, attribution: window.credit('icgc-orto') },
      topo: { type: 'raster', tiles: [ICGC + 'topografic-gris/MON3857NW/{z}/{x}/{y}.png'], tileSize: 128, maxzoom: 18, attribution: window.credit('icgc-mapa') },
      ...Object.fromEntries(Object.keys(FOTOS).map((nom) => [idFoto(nom), { type: 'raster', tiles: ['foto://' + nom + '/{z}/{x}/{y}'], tileSize: 256,
        minzoom: FOTOS[nom][0], maxzoom: FOTOS[nom][1], attribution: ATR_NEU }])),
      'foto-fina': { type: 'raster', tiles: ['fina://{z}/{x}/{y}'], tileSize: 128, minzoom: 14, maxzoom: 19, attribution: window.credit('icgc-orto bdortho') },
      // 512 px per tessel·la de 256: neu nítida a les pantalles d'alta densitat; fins al zoom 15. La forma és sempre la dels píxels
      // de 20 m del satèl·lit: el zoom de més només evita que la vora s'emboiri de prop
      neu: { type: 'raster', tiles: [urlNeu('avui')], tileSize: 256, minzoom: 6, maxzoom: 15, bounds: boundsNeu, attribution: window.credit('s2 worldcover') },
      ter: { type: 'raster', tiles: [urlTer()], tileSize: 256, minzoom: 10, maxzoom: 15, bounds, attribution: ATR_TER },
      // MapLibre posa el rètol a l'altitud del relleu de la peça on és. Amb peces grans (zoom 9) agafava un relleu tan groller que els cims esmolats
      // quedaven cent metres avall, i el Gran Encantat, dins de la muntanya i amagat. Amb les del 13 cada peça troba el seu relleu de veritat;
      // girant, són de 2 a 16 crides de dibuix més per fotograma (de 57 a 59 al mòbil, de 125 a 141 a l'ordinador)
      cims: { type: 'geojson', maxzoom: 13, data: { type: 'FeatureCollection', features: [] }, attribution: ATR_OSM },
      ruta: { type: 'geojson', data: BUIT },
      'ruta-punts': { type: 'geojson', data: BUIT },
      llum: { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[-3, 40], [5, 40], [5, 45], [-3, 45], [-3, 40]]] } } }
    },
    layers: [
      { id: 'fons', type: 'background', paint: { 'background-color': '#9aa37f' } },
      // Colors segons l'altitud: prat a les valls, roca als cims (sense pretendre ser una ortofoto)
      { id: 'altitud', type: 'color-relief', source: 'demo', paint: { 'color-relief-color': ['interpolate', ['linear'], ['elevation'],
        0, '#7f9270', 600, '#8b9b6e', 1200, '#9da374', 1800, '#b3a97f', 2300, '#b39f82', 2800, '#a48f7a', 3400, '#8f7f72'] } },   // la roca alta, fosca i càlida: en gris clar es confonia amb la neu a clapes
      ...['orto-prop', 'orto'].map((id) => ({ id, type: 'raster', source: id, layout: { visibility: 'none' } })),
      ...IDS_FOTO.map((id) => ({ id, type: 'raster', source: id, layout: { visibility: 'none' } })),
      { id: 'topo', type: 'raster', source: 'topo', layout: { visibility: 'none' }, paint: { 'raster-saturation': -1 } },
      { id: 'neu', type: 'raster', source: 'neu', paint: { 'raster-fade-duration': 0 } },
      { id: 'terreny', type: 'raster', source: 'ter', layout: { visibility: 'none' }, paint: { 'raster-fade-duration': 0, 'raster-opacity': 0.95 } },
      // L'ombrejat va per sobre de la neu: així la neu també té relleu
      // Ombrejat amb la direcció real del sol d'aquesta hora (respecte del nord, no de la pantalla)
      { id: 'ombra', type: 'hillshade', source: 'demo', paint: { 'hillshade-method': 'igor', 'hillshade-illumination-anchor': 'map',
        'hillshade-illumination-direction': Math.round(LLUM.az) % 360,
        'hillshade-exaggeration': 0.5, 'hillshade-shadow-color': '#33425a', 'hillshade-highlight-color': 'rgba(255,255,255,0.5)' } },
      // Vel de la llum de l'hora: càlid al capvespre, blau fosc de nit, res al migdia. Un sol polígon, sobre el relleu
      { id: 'llum', type: 'fill', source: 'llum', layout: { visibility: 'none' }, paint: { 'fill-color': LLUM.vel, 'fill-opacity': 0, 'fill-antialias': false } },
      // Ruta GPX: taronja, i vermella on passa per terreny de 30° o més
      { id: 'ruta-vora', type: 'line', source: 'ruta', layout: { visibility: 'none', 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': '#0a1628', 'line-opacity': 0.75, 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 4, 14, 8] } },
      { id: 'ruta', type: 'line', source: 'ruta', layout: { visibility: 'none', 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': ['case', ['get', 'dret'], '#e5383b', '#ff9f1c'], 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 2.2, 14, 4.5] } },
      { id: 'ruta-punts', type: 'circle', source: 'ruta-punts', layout: { visibility: 'none' },
        paint: { 'circle-radius': ['case', ['==', ['get', 't'], 'cursor'], 6, 5], 'circle-color': ['match', ['get', 't'], 'inici', '#2fbf71', 'fi', '#0a1628', '#ffffff'],
          'circle-stroke-color': ['match', ['get', 't'], 'cursor', '#e5383b', '#ffffff'], 'circle-stroke-width': 2, 'circle-pitch-alignment': 'viewport' } },
      { id: 'cims', type: 'symbol', source: 'cims', filter: ['all', ['>=', ['zoom'], ['get', 'z']], ['>', ['get', 'z'], NIVELLS.at(-1)[0]]],
        layout: { ...NOM_CIM, 'text-anchor': 'bottom', 'text-offset': [0, -1.3] }, paint: { 'text-color': '#ffffff', ...VORA } },
      // Els que surten de lluny (emblemes, tresmils i els que manen a la seva serra): si a sobre no hi cap, el nom va a un costat o a sota. Amb un sol
      // lloc possible, es quedaven sense nom per un número de gruix, un altre cim o la vora de la pantalla
      { id: 'cims-grans', type: 'symbol', source: 'cims', filter: ['all', ['==', ['get', 'z'], NIVELLS.at(-1)[0]], ['!', CAP_LLUNY]], layout: NOM_GRAN, paint: { 'text-color': '#ffffff', ...VORA } },
      // Els que tothom busca, a la vista general van davant dels números de gruix (neu3d-estacions.js posa la seva capa a sota d'aquesta)
      { id: 'cims-caps', type: 'symbol', source: 'cims', filter: CAP_LLUNY, layout: NOM_GRAN, paint: { 'text-color': '#ffffff', ...VORA } }
    ],
    // Cel segons l'hora (al migdia, blau net a dalt i horitzó clar). Sense boira sobre el terra ('fog-ground-blend' 1):
    // aquella boira obliga a dibuixar tot el relleu una segona vegada a cada fotograma (un terç de la feina)
    sky: celLlum(),
    terrain: { source: 'dem', exaggeration: 1 }
  };
}

function limitsEscena() {
  const lim = E.actual.mapa.limits, tots = [lim].concat(E.regions.map((g) => g.limits));
  const vora = (i, k, f) => f(...tots.map((l) => l[i][k]));   // l'escena arriba fins a la regió de més enllà
  return [[vora(0, 1, Math.min) - 0.6, vora(0, 0, Math.min) - 0.4], [vora(1, 1, Math.max) + 0.6, vora(1, 0, Math.max) + 0.4]];
}
function creaMapa(inici) {
  if (inici.cmp && !inici.capa) { const q = inici.cmp; comparaEnllac = { a: q.a, b: q.b, p: Math.round((q.p != null ? q.p : 0.5) * 100) }; }   // fins que s'obre, l'adreça conserva la comparació de l'enllaç
  const lim = E.actual.mapa.limits;
  mapa = new ml.Map({
    container: caixa, style: estil(lim), center: [inici.lon, inici.lat], zoom: inici.zm, bearing: inici.b, pitch: inici.p,
    maxPitch: 75, minZoom: 7.5, maxZoom: 16.5, rotateSpeed: 0.4, pitchSpeed: -0.3,   // graus per píxel de ratolí: amb els de fàbrica (0,8 i −0,5) el mapa saltava
    maxTileCacheZoomLevels: MOBIL ? 2 : 3,   // peces guardades fora de la vista: amb 5, les textures passaven de 800 MB en un minut
    maxBounds: limitsEscena(),
    attributionControl: { compact: true }, locale: ML[LANG] || {}, fadeDuration: 300, pixelRatio: resolucio.quiet,
    renderWorldCopies: false   // sense les còpies del món a dreta i esquerra: per a cada font i a cada fotograma es miraven sis plantes de més
  });
  llencElastic();
  senseGrafica(mapa.painter.context.gl);
  if (premulCal(mapa.painter.context.gl)) { avisaTots({ ...configura, premul: true }); }   // abans de demanar cap peça
  rotulsSencers(mapa.painter.context.gl); posaAire(mapa.painter.context.gl);
  mapa.on('style.load', () => { posaIcones(); triaPeces(); guardaPeces(); espaiaFonts(); });
  // Al mòbil, els botons + i − sobren (es pellisca) i tapaven rètols: només la brúixola
  mapa.addControl(calmaBruixola(new ml.NavigationControl({ visualizePitch: false, showZoom: !MOBIL })), 'top-right');
  mapa.addControl(new ml.FullscreenControl({ container: escena }), 'top-right');
  // Si el relleu o el mapa de fons triguen molt (servidor lent), no deixem «Carregant…» per sempre: ho diem i es pot continuar
  let lentitud = 0; const vaLent = () => {
    const c = $('n3-carrega'); if (c.hidden || c.querySelector('.reintenta')) { return; }
    const p = document.createElement('span'); p.className = 'n3-lent'; p.textContent = t('El mapa 3D tarda més del normal: el servidor del relleu o del mapa de fons va lent.');
    const ok = document.createElement('button'); ok.type = 'button'; ok.className = 'reintenta sense-ico'; ok.textContent = t('Mostra\'l igualment');
    ok.addEventListener('click', () => obre());
    const re = document.createElement('button'); re.type = 'button'; re.className = 'reintenta'; re.textContent = t('Torna-ho a provar');
    re.addEventListener('click', () => location.reload());
    const fila = document.createElement('span'); fila.className = 'n3-lent-botons'; fila.append(ok, re);
    c.append(p, fila);
  };
  // En una pestanya de fons no es dibuixa res: els 20 s compten des que es veu
  const compta = () => { clearTimeout(lentitud); if (!document.hidden && !$('n3-carrega').hidden) { lentitud = setTimeout(vaLent, 20000); } };
  // El mapa s'ensenya quan ja hi ha el relleu i la neu del que es veu; la foto de fons es demana llavors i va
  // caient a sobre dels colors d'altitud. Demanar-la alhora que el relleu era pitjor: cada rajola fa repintar el terreny, i
  // l'obertura trigava gairebé el doble. La de tot el Pirineu, que és lleugera i no l'alenteix, es demana des del
  // principi: si et mous de seguida i no pares, el primer repòs no arriba i s'hi veia el relleu pelat
  let mida = ''; const treuDeTerra = () => { const m = caixa.clientWidth + 'x' + caixa.clientHeight; if (obert && m !== mida && !mapa.isMoving()) { mida = m; mapa.jumpTo({ center: mapa.getCenter() }); } };
  mapa.on('resize', treuDeTerra);
  let obert = false; const vistes = {};
  const obre = () => {
    if (obert) { return; }
    if (E.esperaRegions) { return; }
    obert = true; clearTimeout(lentitud); treuDeTerra();
    zonesLliures();
    alaVegada = 8;
    $('n3-carrega').hidden = true; gra.obert = true; demanaGra();
    if (!mapa.isSourceLoaded('neu')) { $('n3-posant').hidden = false; revisaPosant(); }
    // Les set peticions de la cronologia ja no competeixen amb la primera neu.
    // Un enllaç amb data o comparació ja les ha resoltes abans de crear el mapa.
    if (!inici.clau && !inici.cmp) {
      $('n3-barres').setAttribute('aria-busy', 'true');
      historicEnCurs = carregaHistoric().then(posaHistoric).finally(() => $('n3-barres').removeAttribute('aria-busy'));
    }
    // La guia és opcional: cap dependència nova per obrir el mapa.
    import('./neu3d-guia.js?v=2').then(m => m.guia(mapa)).catch(e => console.warn('Guia 3D', e));
    mapa.once('idle', () => { if (window.mapaObert) { window.mapaObert(); } });   // ara sí: desar el web per a sense connexió (comu.js)
    // Atribució plegada (es desplega amb la «i») perquè no tapi el mapa al mòbil
    const at = caixa.querySelector('.maplibregl-ctrl-attrib'); if (at) { at.classList.remove('maplibregl-compact-show'); at.removeAttribute('open'); }
    // Els de les altres regions s'afegeixen al final: el rètol i la fitxa de cada cim van pel seu lloc a la llista. Si falla un fitxer, surten els de l'altre
    const cims = () => Promise.all(['dades/cims.json', 'dades/cims_regions.json'].map((f) => json(f).then((d) => (d && d.cims) || []).catch(() => { falten.add(cims); return []; }))).then((l) => {
      const n = l[0].concat(l[1]).filter((c) => c && c[0]); if (n.length < cimsLlista.length) { return; }   // un reintent que en porta menys no treu els que ja hi ha
      cimsLlista = n; mapa.getSource('cims').setData(cimsGeo(cimsLlista));
    });
    Promise.all([cims(), activaRefugis()]).then(llestos, llestos); mapa.on('moveend', insisteix);
    aplicaFons(); aplicaCims(); activaCams(); activaTocCims(); activaTocPunt(); aplicaCapa();
    setTimeout(activaEstacions, 600);   // primer, que arrenqui la foto de fons
    [30, 60, 120, 240].forEach((s) => setTimeout(reprenNoms, s * 1000));   // el que no ha arribat es torna a demanar; si no falta res, no fa res
    mapa.once('idle', activaNoms); setTimeout(activaNoms, 2500);   // i si no arriba a parar (connexió lenta, o et mous de seguida), al cap d'un moment
    if (inici.cmp && E.capa === 'cap') { obreCompara(inici.cmp); }
  };
  const mira = (e) => { if (e.tile) { vistes[e.sourceId] = true; } };
  // El relleu de l'horitzó (peces molt més grosses que les del centre) no fa esperar: ve d'un altre servidor i arriba un moment després
  const hiEs = (x) => {
    if (mapa.isSourceLoaded(x)) { return true; }
    const g = mapa.style.tileManagers[x], z = mapa.getZoom();
    if (!g || !g._inViewTiles) { return false; }
    const peces = g._inViewTiles.getAllTiles();
    if (x !== 'neu') { return peces.every(q => q.tileID.canonical.z <= z - 4.5 || q.state === 'loaded'); }
    // A prop, el primer pla ja és complet mentre la neu de l'horitzó continua baixant.
    // No obrim mai només amb el fons, ni avancem la data d'una imatge històrica.
    if (z < 12 || inici.clau || inici.cmp || inici.capa || mapa.isMoving()) { return false; }
    const c = ml.MercatorCoordinate.fromLngLat(mapa.getCenter());
    let centre = false;
    for (const q of peces) {
      const p = q.tileID.canonical, n = 2 ** p.z;
      const dins = p.x === Math.floor(c.x * n) && p.y === Math.floor(c.y * n);
      if (q.state !== 'loaded' && (dins || p.z >= z - 1)) { return false; }
      if (dins && q.texture) { centre = true; }
    }
    return centre;
  };
  const llest = () => !E.esperaRegions && ['dem', 'demo', 'neu'].every((x) => vistes[x] && hiEs(x));
  const prou = () => { if (llest()) { obre(); } };
  // La cortina tapa el mapa. El primer dibuix crea les textures i el darrer
  // ja porta neu. Entremig MapLibre continua triant peces, rebent dades i
  // ajustant la càmera, sense refer tota la imatge a cada resposta.
  const agrupa = () => {
    const P = mapa.painter, pinta = P.render, fins = performance.now() + 12000;
    let primer = true;
    P.render = function (...args) {
      if (obert || llest() || mapa.loaded() || mapa.isMoving() || performance.now() >= fins) {
        P.render = pinta;
      } else if (!primer && mapa.terrain?._emptyDemTexture) { return; }
      primer = false;
      return pinta.apply(this, args);
    };
  };
  if (!inici.clau && !inici.cmp && !inici.capa) { mapa.once('style.load', agrupa); }
  mapa.on('sourcedata', mira); mapa.on('render', prou);
  mapa.once('style.load', posaFotoPirineu);
  mapa.once('style.load', posaFontNeu);   // un enllaç amb un dia (#d=) ja l'ha triat quan l'estil encara no hi era
  mapa.once('load', obre);
  const ambRegions = () => {
    // «Mostra'l igualment» només és operatiu quan els treballadors ja tenen la capa.
    document.addEventListener('visibilitychange', compta); compta();
    // Els colors d'altitud ja no calen quan el fons és sencer
    mapa.once('idle', () => { mapa.off('sourcedata', mira); mapa.off('render', prou); obre(); fonsSencer = true; aplicaFons(); demanaDetall(); });
  };
  if (E.esperaRegions) { E.esperaRegions.then(ambRegions, () => {}); } else { ambRegions(); }   // l'error es mostra a l'inici
  mapa.on('moveend', desaURL);
  window.addEventListener('beforeprint', () => { resPendent = resolucio.quiet; const c = mapa.getCanvas(), q = document.createElement('canvas'); q.className = 'n3-paper'; q.width = c.width; q.height = c.height; mapa.redraw(); q.getContext('2d').drawImage(c, 0, 0); caixa.append(q); });
  window.addEventListener('afterprint', () => caixa.querySelectorAll('.n3-paper').forEach((q) => q.remove()));
  // El sistema pren la memòria gràfica (telèfon: canviar d'app). Les textures del relleu ja no valen: si no es deixen anar aquí,
  // MapLibre les recicla amb la targeta nova i els trossos surten verds o amb la foto d'un altre lloc
  // Fins que torna, MapLibre no té estil. Si mentrestant s'hi afegís una capa, en faria un de buit, el desaria al lloc del bo i el mapa ja no tornaria
  const estilBuit = mapa._lazyInitEmptyStyle, perdut = () => !!(mapa._store && mapa._store.getState && mapa._store.getState().styleLostWithContext);
  if (estilBuit) { mapa._lazyInitEmptyStyle = function () { if (perdut()) { throw new Error('El mapa 3D encara no ha recuperat la memòria gràfica'); } return estilBuit.call(this); }; }
  mapa.on('webglcontextlost', () => {
    deixaDeGirar(); if (mou && mou.actiu()) { mou.para(); }
    clearTimeout(detall.espera); clearTimeout(detall.limit); clearInterval(detall.tic); detall.actiu = detall.carrega = false; repinta.cua.clear(); oblidaTextures();
    if (mapa.terrain) { Object.values(mapa.terrain.tileManager._tiles).forEach((t) => { t.rttObjects.length = 0; }); }
    detall.max = Math.min(detall.max, 2);   // l'aparell va just de memòria
    recuperant(true);
  });
  mapa.on('webglcontextrestored', () => {
    // La capa fina torna sense la seva tria de zoom (és una funció, i MapLibre només en desa les dades): es treu i es torna a muntar quan cal
    const net = () => { if (mapa.getLayer('orto-hd')) { mapa.removeLayer('orto-hd'); } if (mapa.getSource('orto-hd')) { mapa.removeSource('orto-hd'); } };
    if (mapa.style && mapa.style._loaded) { net(); } else { mapa.once('style.load', net); }
    const hiSon = (x) => { const g = mapa.style && mapa.style.tileManagers[x], l = g && g._inViewTiles ? g._inViewTiles.getAllTiles() : []; return l.length > 0 && l.every((q) => q.state === 'loaded' || q.state === 'errored'); };
    const aPunt = () => { if (hiSon('dem') && hiSon('neu')) { mapa.off('render', aPunt); recuperant(false); } };
    mapa.on('render', aPunt); mapa.once('idle', () => { mapa.off('render', aPunt); recuperant(false); revisaLlum(); demanaDetall(); });
  });
  mapa.on('error', (e) => { if (e.tile) { refesErrades(); } });
  // Durant el gest, deixem els treballadors lliures per al relleu i la neu que falta.
  // El gra pendent es reprèn quan s'atura la càmera. Les peces ja visibles no canvien.
  mapa.on('movestart', () => { gestNeu = true; });
  mapa.on('moveend', () => { gestNeu = false; treballadors.forEach(seguent); });
  mapa.on('idle', neuSencera); mapa.on('idle', posaGra); mapa.on('moveend', () => { gra.cops.clear(); demanaGra(); }); mapa.on('idle', pintaDetall);
  mapa.on('moveend', revisaPosant); mapa.on('moveend', revisaNom); mapa.on('moveend', revisaRotul);
  vigilaFluidesa(); ajustaGestos();
  ['dragstart', 'wheel', 'touchstart', 'mousedown'].forEach((ev) => mapa.on(ev, (e) => { if (e.originalEvent) { aturaGir(); } }));
}
// ---------- Gestos ----------
function ajustaGestos() {
  // Es gira al voltant del punt que s'agafa. Al voltant del centre, el sentit s'invertia si el cursor era a la meitat de dalt
  mapa.dragRotate.enable({ around: 'pointer' });
  // Però només si és a prop: agafant l'horitzó, 150 píxels de gir s'enduien la càmera a 42 km. Distància del punt al centre, en distàncies de la
  // càmera al centre; el cel, infinit. Lluny es gira al voltant del centre, amb el mateix sentit
  const abast = (p) => {
    const l = mapa.unproject(p), q = mapa.project(l), c = mapa.getCenter(); if (Math.hypot(q.x - p.x, q.y - p.y) > 24) { return Infinity; }
    const mpp = 40075016.686 * Math.cos(c.lat * Math.PI / 180) / (512 * Math.pow(2, mapa.getZoom())), dc = 0.5 * caixa.clientHeight / Math.tan(mapa.getVerticalFieldOfView() * Math.PI / 360) * mpp;
    return distM({ lat: l.lat, lon: l.lng }, { lat: c.lat, lon: c.lng }) / dc;
  };
  caixa.addEventListener('mousedown', (e) => {
    if (e.button !== 2 && !e.ctrlKey) { return; }
    const r = mapa.getCanvas().getBoundingClientRect(); mapa.dragRotate.enable(abast(new ml.Point(e.clientX - r.left, e.clientY - r.top)) > 1 ? { around: 'center', movement: 'linear' } : { around: 'pointer' });
  }, true);
  mapa.scrollZoom.setWheelZoomRate(1 / 300);   // de tot el Pirineu a un vessant, 25 osques de roda en lloc de 36
  // La roda que ja venia fent córrer la pàgina no l'agafa el mapa: baixant, la pàgina s'encallava aquí i el mapa s'allunyava sol
  let pagina = -1e9; window.addEventListener('scroll', () => { pagina = performance.now(); }, { passive: true });
  caixa.addEventListener('wheel', (e) => { if (!e.ctrlKey && !document.fullscreenElement && performance.now() - pagina < 250) { e.stopPropagation(); } }, { capture: true, passive: true });
  // Doble clic: el lloc on s'ha clicat es queda sota el cursor. MapLibre l'ancora a l'altura del centre i es desviava uns 50 px
  mapa.on('dblclick', (e) => {
    clearTimeout(esperaToc); e.preventDefault();
    const zoom = Math.max(mapa.getMinZoom(), Math.min(mapa.getMaxZoom(), mapa.getZoom() + (e.originalEvent.shiftKey ? -1 : 1)));
    const camera = abast(e.point) > 3 ? { zoom } : mapa.calculateAnchoredCameraOptions({ anchorLocation: e.lngLat, anchorScreenPoint: e.point, zoom });   // clicant el cel, el mapa saltava 79 km
    setTimeout(() => mapa.easeTo({ ...camera, duration: reduit ? 0 : 300, freezeElevation: true }, { originalEvent: e.originalEvent }), 0);   // fora de l'esdeveniment: en acabar-lo, MapLibre atura la càmera
  });
  mapa.on('movestart', () => clearTimeout(esperaToc));
}
// Al mòbil, el lloc de la fitxa puja a la part de dalt del mapa: que no quedi sota el full. Mirat molt de cantó, pujar-lo 100 píxels volia dir recular
// uns quants quilòmetres i quedava amagat darrere d'una altra muntanya: per això s'inclina menys i, en tancar el full, es torna a la inclinació d'abans
const inclinat = { p: null, temps: 0 };
function mostraAlFull(lon, lat) {
  clearTimeout(inclinat.temps);
  if (!ambFull()) {
    // Amb la fitxa a la dreta, si el lloc li queda a sota, el mapa es desplaça de costat fins al mig del tros que es veu
    const q = mapa.project([lon, lat]), W = caixa.clientWidth, H = caixa.clientHeight, P = $('n3-p-fitxa'), baix = P.offsetWidth > W * 0.7;   // baix: al mòbil, la fitxa surt de baix
    const lliure = baix ? W : P.offsetLeft - 12, sota = baix ? Math.min(P.offsetTop, H * 0.42) : H;
    if ((baix ? q.y > sota - 30 : q.x > lliure - 30) && q.x < W + 60) { mapa.easeTo({ center: [lon, lat], offset: [lliure / 2 - W / 2, (baix ? Math.max(170, sota * 0.7) : Math.max(q.y, 150)) - H / 2], duration: reduit ? 0 : 650 }); }
    return;
  }
  if (reduit) { return; }
  const p = mapa.getPitch(), abans = inclinat.p; if (abans == null && p > 58) { inclinat.p = p; }
  mapa.easeTo({ center: [lon, lat], pitch: Math.min(p, 58), offset: [0, -caixa.clientHeight * 0.18], duration: 650 });
}
function tancaFull() {
  desaURL(); clearTimeout(inclinat.temps);
  inclinat.temps = setTimeout(() => { const p = inclinat.p; inclinat.p = null; if (p != null && !E.vola && !E.gira) { mapa.easeTo({ pitch: p, duration: 400 }); } }, 60);   // si s'obre una altra fitxa, no
}
// Un toc o un clic obre una fitxa, però pot ser el primer d'un doble toc, que apropa el mapa: s'espera un moment abans d'obrir res
let esperaToc = 0;
function unToc(fes) { clearTimeout(esperaToc); esperaToc = setTimeout(fes, 300); }
// ---------- Rètols, números i webcams: només on es poden llegir ----------
// Els controls del mapa (el cercador, la data, la barra de dates, els panells…) són a sobre del dibuix, i MapLibre no
// en sap res: hi col·locava rètols i números a sota, que hi traspuaven. Ara, el que toca un d'aquests rectangles no es
// col·loca, com si ja hi hagués un altre rètol, i torna a sortir quan el mapa es mou. Els rectangles es miren un cop per
// col·locació amb el mapa quiet i quan canvia el que hi ha a sobre, mai a cada fotograma.
const SOBRE_MAPA = '.n3-cerca, .n3-eines, .n3-sobre, .n3-clau, .n3-cmp-nota, .n3-controls > *, .n3-dates, .n3-panell, .n3-mou, .n3-cmp-dates select, .maplibregl-ctrl';
function rectangles() {
  const c = caixa.getBoundingClientRect(), l = [], M = 100;   // MapLibre compta des de 100 píxels abans de la vora. L'aire ja el porta la caixa de cada rètol ('icon-padding')
  const compara = escena.classList.contains('n3-cmp-on');
  escena.querySelectorAll(SOBRE_MAPA).forEach((el) => {
    if (compara && el.classList.contains('n3-sobre')) { return; }   // llavors només aguanta les dues dates, i no té fons
    const b = el.getBoundingClientRect(); if (b.width && b.height) { l.push([b.left - c.left + M, b.top - c.top + M, b.right - c.left + M, b.bottom - c.top + M]); }
  });
  // I el que queda tallat per les vores
  const V = 5, W = 100 + c.width;
  l.push([-1e4, -1e4, 100 - V, 1e4], [W + V, -1e4, 1e4, 1e4], [100, -1e4, W, 106], [100, 100 + c.height + V, W, 1e4]);   // V: aquest aire, que a la vora no cal
  return l;
}
function zonesLliures() {
  const cua = mapa.style.placement && mapa.style.placement.collisionIndex, C = cua && Object.getPrototypeOf(cua), posa = C && C.placeCollisionBox;
  if (!posa) { return; }   // una altra versió de MapLibre: com abans (prova_neu3d.js avisa)
  const on = C.projectAndGetPerspectiveRatio;   // la mida amb què es mira si hi caben: la mateixa que es dibuixa (rotulsSencers). Els de massa lluny (menys de 0,6) continuen sense sortir
  if (on) { C.projectAndGetPerspectiveRatio = function (...m) { const q = on.apply(this, m), v = q.perspectiveRatio; if (v >= 0.6) { q.perspectiveRatio = Math.min(MIDA_RET[1], Math.max(MIDA_RET[0], v)); } return q; }; }
  let index = null, tapat = [];
  C.placeCollisionBox = function (caixeta, encavalca, ...m) {
    // Cada col·locació en fa un de nou. En moure's valen els de l'última mirada: mesurar la pàgina a mig gir la feia aturar uns mil·lisegons
    if (this !== index) { index = this; if (!tapat.length || !(mapa.isMoving() || E.vola)) { tapat = rectangles(); } }
    // Les webcams ('cooperative') hi són sempre, si no cauen a sota d'un text o d'un botó: són els noms els que se n'aparten
    const q = posa.call(this, caixeta, encavalca === 'cooperative' ? 'always' : encavalca, ...m), b = q.box;
    if (q.placeable && tapat.some((t) => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1])) { q.placeable = false; }
    return q;
  };
  // Amb el mapa quiet, si canvia el que hi ha a sobre es torna a col·locar
  let abans = '', espera = 0;
  const torna = () => { espera = 0; tapat = rectangles(); const ara = tapat.map((t) => t.map((v) => Math.round(v / 8))).join(); if (ara !== abans) { abans = ara; if (mapa.style && mapa.style.placement) { mapa.style.placement.setStale(); mapa.triggerRepaint(); } } };
  const canvi = () => { espera = espera || setTimeout(torna, 120); }, mida = new ResizeObserver(canvi);
  mida.observe(caixa);
  const mira = () => { escena.querySelectorAll(SOBRE_MAPA).forEach((el) => mida.observe(el)); canvi(); };   // també quan un panell s'obre o es tanca: passa de no fer res a fer una mida
  new MutationObserver(mira).observe(escena, { childList: true, attributes: true, attributeFilter: ['class'] });
  mira();
}
// Un nom que queda darrere d'una carena no ha de sortir. MapLibre ho mira amb la profunditat de la targeta gràfica, que de lluny gairebé no canvia: a 20 km
// de la càmera, un cim 8 km més enrere encara s'escrivia sobre la muntanya del davant, i Gósol, sobre el Pedraforca. Ara es compara la distància de
// debò: quantes vegades més lluny és el punt que el terreny que es veu en aquell píxel. Fins a un 4 %, surt. Fins a un 10 %, també si 6 píxels més
// amunt ja es veu: un cim esmolat es tapava ell mateix, perquè el punt cau un pèl darrere de l'aresta. No costa res: són quatre comptes per lletra
const VISTA_ML = 'highp float d=depthOpacity(frag);if (d > 0.95) return 1.0;return (d+depthOpacity(frag+vec3(0.0,0.01,0.0)))/2.0;', FN_VISTA = 'float calculate_visibility(vec4 pos)';
const VISTA = 'highp float r=cops(frag.xy,pos.w);if(r<1.04)return 1.0;return max(1.0-smoothstep(1.04,1.06,r),(1.0-smoothstep(1.1,1.14,r))*(1.0-smoothstep(1.04,1.06,cops(frag.xy+vec2(0.0,0.022),pos.w))));';
// La distància surt de la mateixa matriu de la càmera: z = A·w - B
const COPS = '\n#ifdef TERRAIN3D\nhighp float cops(vec2 p,highp float w){highp vec4 a=u_projection_matrix[0],b=u_projection_matrix[1],c=u_projection_matrix[2],o=u_projection_matrix[3];' +
  'highp vec4 fila=abs(a.w)>=abs(b.w)&&abs(a.w)>=abs(c.w)?a:abs(b.w)>=abs(c.w)?b:c;highp float A=fila.z/fila.w;return w*(A-unpack(texture(u_depth,p*0.5+0.5)))/(A*o.w-o.z);}\n#endif\n';
const nomsTapats = (codi) => (codi.includes(FN_VISTA) && codi.includes(VISTA_ML) && codi.includes('u_projection_matrix') ? codi.replace(FN_VISTA, 'highp float cops(vec2 p,highp float w);' + FN_VISTA).replace(VISTA_ML, VISTA) + COPS : codi);
// Les peces de neu arriben a la targeta gràfica amb els colors multiplicats per l'opacitat? A Safari, no (imatgeDe, a neu3d-tesseles.js).
// Es prova amb un píxel blanc mig transparent: n'ha de sortir la meitat
function premulCal(gl) {
  try {
    const c = new OffscreenCanvas(1, 1); c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray([255, 255, 255, 128]), 1, 1), 0, 0);
    const im = c.transferToImageBitmap(), t = gl.createTexture(), f = gl.createFramebuffer(), p = new Uint8Array(4);
    gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, null); gl.deleteFramebuffer(f); gl.deleteTexture(t); im.close();
    return p[3] > 100 && p[3] < 156 && p[0] > 200;
  } catch (e) { return false; }
}
// Sota la línia de l'horitzó MapLibre no pinta cel: quan la terra del fons queda més avall (la plana de Lleida, des de la Cerdanya), s'hi veia una ratlla negra
const CEL_ML = 'else {fragColor=u_sky_color;}}fragColor*=', CEL = 'else {fragColor=u_sky_color;}}else {fragColor=u_horizon_color;}fragColor*=';
// MapLibre encongeix els noms llunyans fins a la meitat, i no es podien llegir; i els de davant els fa fins a quatre cops més grans
const MIDA_RET = [0.84, 1.25], ENCONGEIX = 'clamp(0.5+0.5*distance_ratio,0.0,4.0)', NO_ENCONGEIX = 'clamp(0.5+0.5*distance_ratio,' + MIDA_RET.map((v) => v.toFixed(2)).join() + ')';
// Un nom que pot anar a un costat: MapLibre calcula quant s'aparta del cim amb la mida que tindria sense el límit d'aquí dalt. S'hi posa la que té
const COSTAT_ML = 'if (u_is_along_line || u_is_variable_anchor) {projected_pos=vec4(a_projected_pos.xy,ele,1.0);}', COSTAT = COSTAT_ML.slice(0, -1) + 'if(u_is_variable_anchor&&!u_pitch_with_map){highp vec2 cim=(projectedPoint.xy/projectedPoint.w-u_coord_matrix[3].xy)/vec2(u_coord_matrix[0][0],u_coord_matrix[1][1]);projected_pos.xy=cim+(projected_pos.xy-cim)*perspective_ratio/(0.5+0.5*distance_ratio);}}';
function rotulsSencers(gl) {
  const posa = gl.shaderSource;
  gl.shaderSource = function (o, codi) { return posa.call(this, o, nomsTapats(codi).replace(ENCONGEIX, NO_ENCONGEIX).replace(COSTAT_ML, COSTAT).replace(CEL_ML, CEL)); };
}

// Perspectiva atmosfèrica: el terreny llunyà es fon amb el color de l'horitzó, més les valls que els cims i més el blau que el vermell, com de debò.
// La boira de MapLibre torna a dibuixar tota la malla (el doble de triangles); això és una línia dins del programa que ja pinta el terreny: cap
// crida ni cap triangle de més. Amb els colors de dades (llegenda) no se'n posa. Si MapLibre canvia el programa, no s'aplica (prova_neu3d.js avisa)
const AIRE_F = 'fragColor=texture(u_texture,vec2(v_texture_pos.x,1.0-v_texture_pos.y));', AIRE_V = 'gl_Position=projectTileFor3D(a_pos3d.xy,ele-ele_delta);';
function posaAire(gl) {
  const codi = gl.shaderSource, usa = gl.useProgram, llocs = new WeakMap(), BETA = 2.4e-5;
  gl.shaderSource = function (o, c) {
    if (c.includes(AIRE_F)) {
      c = c.replace('in vec2 v_texture_pos;', 'in vec2 v_texture_pos;in highp vec2 v_aire;uniform highp vec4 u_aire;uniform highp vec4 u_airek;').replace(AIRE_F, AIRE_F + 'if(u_aire.a>0.0){highp float d=max(0.0,v_aire.x-u_airek.x);'
        + 'highp vec3 T=exp(-u_airek.y*vec3(0.62,0.92,1.45)*d*exp(-max(v_aire.y,0.0)/3500.0)-vec3(pow(max(v_aire.x*u_airek.z-1.0,0.0),2.0)*0.02));fragColor.rgb=mix(u_aire.rgb,fragColor.rgb,T);}');
    } else if (c.includes('v_texture_pos=a_pos3d.xy/8192.0;' + AIRE_V)) {
      c = c.replace('out vec2 v_texture_pos;', 'out vec2 v_texture_pos;out highp vec2 v_aire;uniform highp vec4 u_airek;').replace(AIRE_V, AIRE_V + 'v_aire=vec2(gl_Position.w*u_airek.w,ele);');
    }
    return codi.call(this, o, c);
  };
  gl.useProgram = function (p) {
    usa.call(this, p); if (!p) { return; }
    let l = llocs.get(p); if (l === undefined) { const a = gl.getUniformLocation(p, 'u_aire'); l = a ? [a, gl.getUniformLocation(p, 'u_airek')] : null; llocs.set(p, l); }
    if (!l || !mapa) { return; }
    // Metres per píxel i distància de la càmera al centre: a partir d'aquí comença l'aire. L'alçada, la del llenç: demanada a la caixa,
    // la pàgina s'havia de recalcular sencera a cada fotograma
    const mpp = 40075016.686 * Math.cos(mapa.getCenter().lat * Math.PI / 180) / (512 * Math.pow(2, mapa.getZoom())), dc = 0.5 * mapa.getCanvas().height / mapa.getPixelRatio() / Math.tan(mapa.getVerticalFieldOfView() * Math.PI / 360) * mpp, c = hex2(LLUM.horitzo);
    gl.uniform4f(l[0], c[0] / 255, c[1] / 255, c[2] / 255, E.mode === 'mapa' || E.capa !== 'cap' ? 0 : 1);
    // De prop, l'horitzó és a moltes distàncies de la càmera: comptant des de 12 km, no es perd en un vel. Amb el sol baix, la meitat d'aire, que és de color
    gl.uniform4f(l[1], 0.85 * dc, BETA * Math.min(1, 14000 / dc) * (LLUM.h < 6 ? 0.6 : 1), 1 / Math.max(dc, 12000), mpp);
  };
}

// ---------- Fluïdesa: el mapa s'alleugereix mentre es mou ----------
// Quiet, es dibuixa sencer i a la resolució real de la pantalla (fins a 3 píxels per punt); com que quiet no es redibuixa,
// no costa res. Mentre et mous hi ha nivells, i es passa d'un a l'altre segons el temps entre fotogrames:
//   0  quiet: sencer (mentre et mous no es fa servir mai);
//   1  el mateix, amb els repintats del terreny espaiats (vegeu aprimaTerreny);
//   2  malla del terreny més grollera (menys triangles) i, al mòbil, menys resolució;
//   3… un graó menys de resolució cada cop (un 28 % menys de píxels), fins a 0,75 a l'ordinador i 1,2 al mòbil, i menys filtre a les textures;
//   els dos últims, la versió lleugera: malla de 32 o de 24, textures del terreny de 512
//   píxels en lloc de 1.024 i, a l'ordinador, menys resolució. És la dels ordinadors sense targeta gràfica.
// A part dels nivells, com més lent va, més s'espaien els repintats del terreny (vegeu ritme), i a tot arreu el càlcul de quines peces
// toquen (vegeu espaiaFonts): no es nota, i és el que més pesa en un ordinador sense targeta gràfica i en un mòbil modest.
// Es comença al nivell de l'última visita. La primera, al 2 a l'ordinador i al 3 al mòbil: té tres píxels per punt, i mentre es mou, amb menys de la meitat es veu
// igual; començant a sencer, el primer gest ja anava a batzegades (el mòbil d'en Martí, 31-12-2026). Si la mitjana passa de 22 ms (menys de ~45 imatges per
// segon) es baixa; si diversos gestos seguits van a ~60 imatges per segon, se'n puja un. En parar, torna a sencer.
const DPR = Math.max(1, window.devicePixelRatio || 1);
const resolucio = { quiet: Math.min(DPR, 3), min: MOBIL ? Math.min(DPR, 1.2) : 0.75, actual: 0 };
const MALLA_MAX = RELLEU_GRAN ? 240 : 128;   // amb més de 240 quadres, els vèrtexs no caben en un índex de 16 bits
// filtre: l'anisotròpic de les textures del terreny. Vist de gairell, cada píxel de pantalla en llegeix fins a 16: quiet és el que fa nítida la foto de lluny
const NIVELLS_MOU = [{ quadre: 4, max: MALLA_MAX, pr: resolucio.quiet, filtre: 16 }, { quadre: 4, max: MALLA_MAX, pr: resolucio.quiet, filtre: 16 }];
if (MOBIL) { [2.2, 1.75].forEach((pr, i) => NIVELLS_MOU.push({ quadre: 8, max: 128, pr: Math.min(resolucio.quiet, pr), filtre: i ? 4 : 8 })); } else { NIVELLS_MOU.push({ quadre: 8, max: 128, pr: resolucio.quiet, filtre: 16 }); }
for (let { pr } = NIVELLS_MOU[NIVELLS_MOU.length - 1]; pr > resolucio.min;) { pr = Math.max(resolucio.min, Math.round(pr * 0.85 * 100) / 100); NIVELLS_MOU.push({ quadre: 10, max: 64, pr, filtre: MOBIL ? 2 : 4 }); }
NIVELLS_MOU.push({ quadre: 16, max: 32, pr: resolucio.min, tros: 512, filtre: 2 }, { quadre: 16, max: 24, tros: 512, pr: Math.min(resolucio.min, MOBIL ? 1 : 0.6), punts: MOBIL ? 0 : 260000, filtre: 1 });
// Dibuixant-ho el processador, el que compta són els píxels en total: a pantalla gran, l'últim nivell encara abaixa una mica més la resolució
function resolucioDe(n) {
  if (!n.punts) { return n.pr; }
  const c = mapa.getCanvas(), q = mapa.getPixelRatio(); return Math.max(0.45, Math.min(n.pr, q * Math.sqrt(n.punts / (c.width * c.height))));
}
const MEMORIA = navigator.deviceMemory || 0;
const CLAU_NIVELL = 'n3-nivell5', PRIMER_NIVELL = MOBIL ? 3 : 2;
const fluid = { nivell: PRIMER_NIVELL, lleuger: false };
try { const v = parseInt(localStorage.getItem(CLAU_NIVELL), 10); if (v >= 1) { fluid.nivell = Math.min(v, NIVELLS_MOU.length - 1); } } catch (e) { /* sense emmagatzematge */ }
// Quant s'espaien, en moure's, els repintats del terreny (ms). quadre: el número de fotograma; fonts: les que s'hi han posat al dia;
// noms: n'hi pot haver de nous
const PAUSA_REPINTA = 150, ritme = { pausa: PAUSA_REPINTA, quadre: 0, fonts: 0, noms: true };
function posaRitme(m) { ritme.pausa = Math.max(PAUSA_REPINTA, Math.min(1200, m * 8)); }
if (fluid.nivell >= NIVELLS_MOU.length - 2) { posaRitme(60); }
// Sense targeta gràfica ho dibuixa tot el processador: ja es comença amb la versió lleugera, sense esperar a mesurar-ho
function senseGrafica(gl) {
  const i = gl.getExtension('WEBGL_debug_renderer_info'), qui = String(gl.getParameter(i ? i.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  if (/swiftshader|llvmpipe|softpipe|basic render|software/i.test(qui)) { fluid.nivell = NIVELLS_MOU.length - 1; posaRitme(100); }
}
// Quiet, la malla fina només la dibuixa qui pot: amb la versió lleugera, cada repintat (n'hi ha un per peça que arriba) trigaria segons
const quiet = () => (fluid.nivell >= NIVELLS_MOU.length - 2 ? { ...NIVELLS_MOU[0], quadre: 8, max: 128 } : NIVELLS_MOU[0]);
// Canviar la mida del llenç (dos cops per gest) aturava el mòbil just quan el dit començava a moure's. Ara el llenç no es toca: en moure's es dibuixa
// només en una part, la de baix a l'esquerra, i la pàgina l'estira fins a omplir-lo, que a la targeta gràfica no li costa res. Quiet, el llenç sencer
let resPendent = 0;
const canviaRes = () => resPendent > 0 && Math.abs(resPendent - resolucio.actual) >= 0.01;
function posaResolucio(pr) { resPendent = pr; if (canviaRes()) { mapa.triggerRepaint(); } }
function estira() {
  const P = mapa.painter, c = mapa.getCanvas(), q = mapa.getPixelRatio(), k = Math.min(1, (resolucio.actual || q) / q), curt = k < 0.995;
  const w = curt ? Math.round(c.width * k) : c.width, h = curt ? Math.round(c.height * k) : c.height;
  P.width = w; P.height = h; mapa._clampedPixelRatio = resolucio.sencer * k;
  c.style.transform = curt ? 'scale(' + c.width / (w - 0.5) + ',' + c.height / (h - 0.5) + ')' : '';   // mig píxel menys: a la vora s'hi barrejava el buit del costat
}
function llencElastic() {
  const c = mapa.getCanvas(), dibuixa = mapa._render, refa = mapa._resizeInternal, caixaDe = c.getBoundingClientRect;
  resolucio.sencer = mapa._clampedPixelRatio; c.style.transformOrigin = '0 100%';
  let dibuixant = false; const sencer = mapa.loaded;
  mapa._render = function (...a) { if (canviaRes()) { resolucio.actual = resPendent; estira(); } dibuixant = true; try { return dibuixa.apply(this, a); } finally { dibuixant = false; } };
  // A cada fotograma MapLibre mira totes les peces de totes les fonts per saber si el mapa ja s'ha obert: un cop obert, en moure's, no li serveix de res
  mapa.loaded = function () { return !(dibuixant && this._loaded && this.isMoving()) && sencer.call(this); };
  mapa._resizeInternal = function (...a) { const v = refa.apply(this, a); resolucio.sencer = this._clampedPixelRatio; estira(); return v; };
  c.getBoundingClientRect = function () {   // on és el dit: respecte del llenç sense estirar
    const b = caixaDe.call(c); return c.style.transform ? new DOMRect(b.left, b.bottom - c.offsetHeight, c.offsetWidth, c.offsetHeight) : b;
  };
}
// La brúixola gira amb el mapa, i cada gir del seu dibuix fa recalcular els estils de la pàgina: era un terç de la feina de cada fotograma. Amb 15 cops per segon no es nota
function calmaBruixola(control) {
  const gira = control._rotateCompassArrow; let ultim = 0, espera = 0;
  if (gira) { const ara = () => { espera = 0; ultim = performance.now(); if (control._map) { gira(); } }; control._rotateCompassArrow = () => { const falta = 66 - (performance.now() - ultim); if (falta <= 0) { ara(); } else if (!espera) { espera = setTimeout(ara, falta); } }; }
  return control;
}
// MapLibre fa servir la mateixa malla (meshSize) per a tots els trossos: massa grollera de prop, on les carenes es veien arrodonides, i massa fina de lluny,
// on els triangles són més petits que un píxel. Aquí cada tros té la que li toca segons com de gran es veu: quadres d'uns malla.quadre píxels de pantalla
const malla = { quadre: 8, max: 128, fons: 1, fet: -1 };   // la d'obrir; la fina, amb el mapa ja quiet
function posaMalla(n) { if (malla.quadre !== n.quadre || malla.max !== n.max) { malla.quadre = n.quadre; malla.max = n.max; mapa.triggerRepaint(); } }
function camera() {   // en píxels de pantalla del zoom actual; la mateixa per a tots els trossos d'un fotograma
  if (malla.fet === ritme.quadre) { return malla; }
  const mon = 512 * Math.pow(2, mapa.getZoom()), D = mapa.getCanvas().height / mapa.getPixelRatio() * 0.5 / Math.tan(mapa.getVerticalFieldOfView() * Math.PI / 360);
  const c = ml.MercatorCoordinate.fromLngLat(mapa.getCenter()), inc = mapa.getPitch() * Math.PI / 180, az = mapa.getBearing() * Math.PI / 180;
  return Object.assign(malla, { fet: ritme.quadre, mon, D, X: c.x * mon - Math.sin(az) * Math.sin(inc) * D, Y: c.y * mon + Math.cos(az) * Math.sin(inc) * D, H: Math.cos(inc) * D });
}
function costatPx(q) {   // quants píxels fa el costat d'un tros a la distància del seu punt més proper
  const c = camera(), m = c.mon / Math.pow(2, q.z), fora = (v, k) => Math.max(k * m - v, 0, v - (k + 1) * m);
  return m * c.D / Math.hypot(fora(c.X, q.x), fora(c.Y, q.y), c.H);
}
function mallaPerTros() {
  const T = mapa.terrain; if (!T || T.n3Malles || !T._meshCache || !T.getTerrainMesh) { return; }
  const M = T.n3Malles = { [T.meshSize]: T._meshCache }, fes = T.getTerrainMesh, mor = T.destroy;
  T.getTerrainMesh = function (id, esfera) {
    const n = costatPx(id.canonical) / malla.quadre / malla.fons, mida = Math.min(malla.max, n < 45 ? 32 : n < 90 ? 64 : n < 170 ? 128 : 240);
    this.meshSize = mida; this._meshCache = M[mida] || (M[mida] = {}); return fes.call(this, id, esfera);
  };
  T.destroy = function () { Object.values(M).forEach((c) => { if (c !== this._meshCache) { Object.values(c).forEach((m) => m.destroy()); } }); return mor.call(this); };
}
// El que cal retocar de MapLibre és intern: prova_neu3d.js avisa si una versió nova ho canvia
function posaNivell(n) { aprimaTerreny(); fluid.lleuger = n > 0; posaMalla(n ? NIVELLS_MOU[n] : quiet()); posaResolucio(resolucioDe(NIVELLS_MOU[n])); posaTros(NIVELLS_MOU[n].tros || 1024); posaFiltre(NIVELLS_MOU[n].filtre); if (!n && mapa.painter && mapa.painter.markTerrainDepthDirty) { mapa.painter.markTerrainDepthDirty(); } }
// Mida amb què es pinten els trossos de terreny nous. En parar, els que han quedat petits es tornen a pintar sencers
function posaTros(mida) {
  const rt = mapa.painter && mapa.painter.renderToTexture, tm = mapa.terrain && mapa.terrain.tileManager; if (!rt || !tm) { return; }
  rt.rttSize = mida; if (mida < 1024) { return; }
  Object.entries(tm._tiles).forEach(([k, t]) => { const m = midaTros(t); if (m && m < 1024) { encua(k, 1); } });
}
// El filtre de les textures del terreny: el màxim quan és quiet, i en moure's el del nivell
function posaFiltre(n) {
  const tm = mapa.terrain && mapa.terrain.tileManager; if (pintura.filtre === n || !tm) { return; }
  pintura.filtre = n; Object.values(tm._tiles).forEach((t) => t.rttObjects.forEach((o) => { if (o) { filtra(o); } }));
}
function filtra(o) {
  const x = mapa.painter && mapa.painter.context, e = x && x.extTextureFilterAnisotropic, t = o.texture; if (!e || !t || !t.texture) { return; }
  const n = Math.min(pintura.filtre, x.extTextureFilterAnisotropicMax || 1); if (t.n3Filtre === n) { return; }
  t.n3Filtre = n; x.gl.bindTexture(x.gl.TEXTURE_2D, t.texture); x.gl.texParameterf(x.gl.TEXTURE_2D, e.TEXTURE_MAX_ANISOTROPY_EXT, n);
}
// ---------- Pintar menys trossos, i més barats ----------
// Pintar un tros de terreny (la foto, la neu i les ombres, una sobre l'altra, en una textura) és el que feia anar el mòbil a batzegades: girant 90 graus
// se'n pintaven uns 40, de vuit capes i un milió de píxels cadascun, i tornant enrere, els mateixos. Ara:
//   · un tros només es torna a pintar si s'hi guanya res (guany), i només el quadrat que canvia (pintaZona). MapLibre el refeia sencer cada cop que hi
//     arribava una peça, i també quan una altra sortia de la vista, per treure-la;
//   · si surt de la vista es desa tal com estava, i quan torna ja és pintat (rebost);
//   · un de nou agafa la imatge dels que ocupaven el seu lloc, i es pinta de debò quan li toca (hereta); si no n'hi ha cap, surt petit i s'afina (midaNova);
//   · el que queda tapat per una ortofoto sencera no es pinta (tapades).
// Amb el mapa quiet es veu el mateix que abans
const MIB = 1048576, rebost = { max: (MOBIL ? (MEMORIA >= 8 ? 64 : MEMORIA >= 4 ? 40 : MEMORIA ? 16 : 24) : MEMORIA && MEMORIA < 8 ? 64 : 128) * MIB, pes: 0, surt: false, trossos: new Map() };
// base: la mida demanada; nous: els trossos nous ja pintats en aquest fotograma; salta: les capes que no cal pintar; falten: les peces que encara baixen;
// pila: com són les capes que es pinten; quadre: el que MapLibre fa servir per pintar, de l'últim fotograma; brut: hi ha peces o trossos nous des de l'últim
// fotograma; terra: ara es dibuixa el terreny; filtre: vegeu posaFiltre
const pintura = { base: 1024, nous: 0, salta: null, blit: null, falten: null, pila: '', quadre: null, brut: true, terra: false, filtre: 16, sap: false };
const clauTros = (c) => c.z + '/' + c.x + '/' + c.y, pesTros = (l) => l.reduce((n, o) => n + o.size * o.size * 16 / 3, 0);   // 4 bytes per píxel i un terç més per a les reduïdes
const enMoviment = () => fluid.lleuger && (mapa.isMoving() || E.vola);
const conte = (a, b) => a.z <= b.z && b.x >> (b.z - a.z) === a.x && b.y >> (b.z - a.z) === a.y, emparentats = (a, b) => conte(a, b) || conte(b, a);
const gestors = () => (mapa.style && mapa.style.tileManagers) || {};
// La cua dels trossos que s'han de tornar a pintar. 1: el mateix, més nítid; 2: hi falta alguna cosa, o és d'un altre dia
const repinta = { cua: new Map(), seguent: 0, torna: 0, seguits: 0 };   // seguits: els fotogrames que fa que es pinta amb el mapa quiet sense que hagi arribat res
const encua = (k, v) => { repinta.cua.set(k, Math.max(v, repinta.cua.get(k) || 0)); };
function treuRebost(k) {
  const d = rebost.trossos.get(k); if (!d) { return; }
  rebost.trossos.delete(k); rebost.pes -= pesTros(d.piles); d.piles.forEach(solta);
}
// Les textures desades s'han perdut (el sistema ha recuperat la memòria gràfica) o són d'un altre terreny
function oblidaTextures() { rebost.trossos.clear(); rebost.pes = 0; pintura.blit = null; pintura.quadre = null; pintura.brut = true; }
const solta = (o) => { if (o.size > 1024) { o.texture.destroy(); } else { mapa.painter.releaseRTT(o); } };
// Per fer lloc: els de 2.048 (22 MB cadascun) es queden a 1.024, un per fotograma, i si no n'hi ha prou, fora els que fa més que no es veuen
function buidaRebost(fins) {
  if (rebost.pes <= fins) { return; }
  if (fins) { for (const d of rebost.trossos.values()) {
    const i = d.piles.findIndex((q) => q.size > 1024), o = d.piles[i]; if (!o) { continue; }
    const P = mapa.painter, n = P.acquireRTT(1024); copiant(P, (passa) => copiaTros(passa, o, n, SENCER)); n.texture.generateMipmap();
    d.piles[i] = Object.assign({}, o, { texture: n.texture, size: 1024 }); rebost.pes -= pesTros([o]) - pesTros([n]); solta(o); return;
  } }
  for (const k of [...rebost.trossos.keys()]) { if (rebost.pes <= fins) { return; } treuRebost(k); }
}
function desa(t) {
  const l = t.rttObjects, c = t.tileID.canonical, k = t.tileID.key;
  if (comparant || t.n3Refes || !l.length || !l.every((o) => o && o.n3Fet)) { return false; }
  treuRebost(clauTros(c)); rebost.trossos.set(clauTros(c), { c, piles: l.slice(), pintat: t.n3Pintat }); repinta.cua.delete(k); rebost.pes += pesTros(l); l.length = 0;
  return true;
}
// Un tros acabat d'entrar a la vista: si el teníem desat, o en podem treure la imatge dels que hi havia al seu lloc, no s'ha de pintar en aquest fotograma
function estrena(t) {
  const deixa = t.releaseRTT, agafa = t.acquireRTT; t.n3Vist = true;
  t.releaseRTT = function (P) { if (!rebost.surt || !desa(this)) { deixa.call(this, P); } };
  if (agafa) { t.acquireRTT = function (P, i) { const rt = P.renderToTexture, o = agafa.call(this, P, i, rt.rttSize = midaNova(this, pintura.base)); pintura.salta = tapades(rt, this, i); anota(rt, this, o, i); this.n3Pintat = performance.now(); this.n3Vol = 0; this.n3Refes = false; repinta.cua.delete(this.tileID.key); return o; }; }
  const c = t.tileID && t.tileID.canonical; if (!c || midaTros(t)) { return; }
  const d = rebost.trossos.get(clauTros(c)); if (!d) { hereta(t, c); return; }
  rebost.trossos.delete(clauTros(c)); rebost.pes -= pesTros(d.piles); d.piles.forEach((o, i) => { t.rttObjects[i] = o; filtra(o); }); t.n3Pintat = d.pintat;
}
// Mida dels trossos que es pinten. En moure's, els nous surten petits (els dos primers del fotograma, no tant); en repintar-los, la mida amb què es veuen
function midaNova(t, base) {
  const vol = t.n3Mida; t.n3Mida = 0; if (!enMoviment()) { return Math.max(base, vol || 0); }
  const cal = Math.min(base, costatPx(t.tileID.canonical) * (resolucio.actual || DPR) > 560 ? 1024 : 512); if (vol || t.n3Pintat) { return cal; }
  return Math.min(cal, pintura.nous++ < 2 ? 512 : 256);
}
// Què hi ha pintat en un tros. n3Fet, per a cada font: l, les peces (clau → quadrat) que diuen «aquí hi ha com a mínim aquest detall»; restes, les que ja només
// es veuen en part; vells, les que després han canviat de contingut (un altre dia)
const consta = () => ({ l: new Map(), restes: new Map(), vells: null });
const FONTS_FOTO = new Set(['orto-lluny', 'orto-prop', 'orto', 'orto-hd', ...IDS_FOTO]);
const peces = (rt, f, k) => (rt._coordsAscending[f] && rt._coordsAscending[f][k]) || [];
const refentse = (f, q) => {
  const g = gestors()[f], p = g.getTile(q);
  return !!p && (p.state === 'reloading' || (f === 'neu' && !!p.n3Neu && p.n3Neu !== g._source.tiles[0]));
};
const fontsDe = (rt, i) => new Set(((rt._stacks && rt._stacks[i]) || []).map((id) => mapa.style._layers[id].source).filter(Boolean));
const fontNeuActiva = () => !comparant && !E.film && E.capa === 'cap' && gestors().neu?._source.tiles?.[0];
// Un canvi de relleu, fotografia o resolució pot fer esborrar la textura abans
// que arribi la neu. Conservem només l'àrea ja coberta de la mateixa font.
// L'arribada de peces torna a avaluar el guany sense cap bucle d'espera.
function perdNeu(rt, t, o, c) {
  const e = o?.n3Fet?.neu;
  if (!e?.font || e.font !== fontNeuActiva() || (!e.l.size && !e.restes.size)) { return false; }
  const ara = peces(rt, 'neu', t.tileID.key).map(q => q.canonical);
  if (cobert(ara, c, 0)) { return false; }
  for (const l of [e.l, e.restes]) {
    for (const p of l.values()) {
      if (emparentats(p, c) && !cobert(ara, p.z > c.z ? p : c, 0)) { return true; }
    }
  }
  return false;
}
function anota(rt, t, o, i, zona) {   // zona: el quadrat acabat de pintar, o tot el tros
  const c = t.tileID.canonical, k = t.tileID.key, tot = !zona, z = zona || c, sota = pintura.salta ? pintura.salta.fonts : null; if (tot) { o.n3Fet = {}; }
  fontsDe(rt, i).forEach((f) => {
    // En un quadrat, també les que queden tapades: la foto que les tapa pot ser d'una peça més grossa, que encara no consta, i es repintarien sense fi
    if (tot && sota && sota.has(f)) { return; }
    const ara = peces(rt, f, k).filter((q) => tot || emparentats(q.canonical, z)), e = o.n3Fet[f] || (o.n3Fet[f] = consta());
    // Les que hi eren i ja no hi són, fora. Una de més grossa que el quadrat encara es veu al voltant: si s'ha de treure (vegeu sobren), hi consta fins que
    // es refà sencera; si no, i les d'ara no hi tenen el mateix detall, en queden restes
    // En allunyar-nos, el quadrat pot rebre neu d'una peça més grossa. Si al voltant
    // ja hi havia neu de la mateixa font amb aquest detall o més, la peça sencera
    // continua coberta. Així no en perdem constància ni la tornem a pintar.
    const anteriors = !tot && f === 'neu' && e.font && e.font === fontNeuActiva() ? [...e.l.values()] : null;
    if (!tot) { const claus = new Set(ara.map((q) => q.key)), quadrats = ara.map((q) => q.canonical), treure = new Set(sobren(f, e, ara).map(([p]) => p));
      [e.l, e.restes].forEach((l) => l.forEach((p, q) => {
        if (!emparentats(p, z) || (l === e.l && claus.has(q))) { return; }
        if (!conte(z, p)) { if (l === e.restes || treure.has(p) || cobert(quadrats, z, p.z)) { return; } e.restes.set(q, p); }
        l.delete(q); if (e.vells) { e.vells.delete(q); }
      })); }
    ara.forEach((q) => {
      const p = q.canonical;
      if (!tot && !conte(z, p) && !(anteriors && !e.l.has(q.key) && !refentse(f, q) && cobert(anteriors, p.z < c.z ? c : p, p.z))) { return; }
      e.l.set(q.key, p);
      if (refentse(f, q)) { (e.vells = e.vells || new Set()).add(q.key); } else if (e.vells) { e.vells.delete(q.key); }
    });
    if (f === 'neu') {
      // El gra pendent d'altres quadrants no canvia el dia. En canviar de
      // font, un sol quadrant actualitzat no valida encara els altres tres.
      const font = fontNeuActiva();
      const conjunt = tot || e.font === font ? ara : peces(rt, f, k);
      const mateixa = q => { const p = gestors().neu.getTile(q); return p && (!p.n3Neu || p.n3Neu === font); };
      e.font = (e.font === font || !e.vells?.size) && conjunt.every(mateixa) ? font : null;
    }
  });
  o.n3Prestat = false; o.n3Sap = new Map();
}
// Els quadrats de la llista cobreixen c, amb detall de zoom zmin o més? Un de més gros que c, o prou de petits: se'n suma l'àrea, sense comptar els que són dins d'un altre
const xifraTros = (z, x, y) => (x * 1048576 + y) * 32 + z;
function cobert(l, c, zmin) {
  const fins = new Map(); let n = 0;
  for (const p of l) { if (p.z <= c.z) { if (p.z >= zmin && conte(p, c)) { return true; } } else if (conte(c, p)) { fins.set(xifraTros(p.z, p.x, p.y), p); } }
  if (fins.size < 4) { return false; }
  fins.forEach((p) => { for (let z = p.z - 1; z > c.z; z--) { if (fins.has(xifraTros(z, p.x >> (p.z - z), p.y >> (p.z - z)))) { return; } } n += Math.pow(4, c.z - p.z); });
  return n > 0.99999;
}
// Què s'hi guanya, de posar-hi una peça? 0: res, ja hi és o hi ha una cosa més fina; 1: el mateix, més nítid; 2: hi falta, o la que hi ha és d'un altre dia
function guanyPeca(t, o, f, q) {
  const e = o.n3Fet[f]; if (e && e.l.has(q.key)) { return e.vells && e.vells.has(q.key) && !refentse(f, q) ? 2 : 0; }
  const nom = f + q.key; let g = o.n3Sap.get(nom); if (g !== undefined) { return g; }
  const c = q.canonical.z < t.tileID.canonical.z ? t.tileID.canonical : q.canonical;   // d'una peça més grossa que el tros, només compta el que hi cau
  const l = (e ? [...e.l.values()] : []).filter((p) => q.canonical.z > 17 || p.z <= 17 || !DAMUNT.includes(f));   // les més fines de l'ortofoto poden ser buides: no fan sobrera una de sencera
  g = cobert(l, c, q.canonical.z) || tapat(o, f, c) ? 0 : FONTS_FOTO.has(f) || l.some((p) => conte(p, c)) ? 1 : 2; o.n3Sap.set(nom, g);
  return g;
}
const DAMUNT = ['orto-lluny', 'orto-prop', 'orto', 'orto-hd'];   // d'avall a dalt; totes menys la primera, opaques fins al zoom 17
// Les peces pintades que ja no hi són i s'han de treure: les d'un altre dia (2) i les de foto que poden ser buides, que deixaven veure la de sota (1)
function sobren(f, e, ara) {
  const l = []; if (!e) { return l; } const falta = (k) => !ara.some((q) => q.key === k);
  if (e.vells) { e.vells.forEach((k) => { if (falta(k)) { l.push([e.l.get(k) || e.restes.get(k), 2]); } }); }
  if (DAMUNT.includes(f)) { e.l.forEach((p, k) => { if (p.z > 17 && falta(k)) { l.push([p, 1]); } }); }
  return l;
}
const plena = (l, c) => cobert(l, c, 0) && !l.some((p) => p.z > 17 && emparentats(p, c));
const tapat = (o, f, c) => DAMUNT.includes(f) && DAMUNT.slice(DAMUNT.indexOf(f) + 1).some((d) => o.n3Fet[d] && opaca(d) && plena([...o.n3Fet[d].l.values()], c));
const opaca = (id) => { const l = mapa.style._layers[id]; return !!l && l.paint.get('raster-opacity') === 1; };
function guany(rt, t, o, fonts) {
  let g = o.n3Prestat || o.size < 512 ? 1 : 0;
  for (const f of fonts) {
    const ara = peces(rt, f, t.tileID.key), e = o.n3Fet[f];
    for (const [, v] of sobren(f, e, ara)) { g = Math.max(g, v); if (g > 1) { return 2; } }
    for (const q of ara) { g = Math.max(g, guanyPeca(t, o, f, q)); if (g > 1) { return 2; } }
  }
  return g;
}
// L'ortofoto de l'ICGC és opaca a tot el mapa fins al zoom 17 (31-12-2026: provades totes les peces dels zooms 7 a 12 i 780 de més fines); al 18 i al 19, no pertot.
// Les capes que hi queden a sota no es veuen, i no es pinten. capes: quines; fonts: les seves. c: el quadrat que es pinta
function tapades(rt, t, i, c = t.tileID.canonical) {
  const ids = (rt._stacks && rt._stacks[i]) || [], font = (id) => mapa.style._layers[id].source; let k = ids.length - 1;
  while (k > 0 && !(DAMUNT.indexOf(ids[k]) > 0 && opaca(ids[k]) && plena(peces(rt, font(ids[k]), t.tileID.key).map((q) => q.canonical), c))) { k--; }
  if (k <= 0) { return null; }
  const dalt = new Set(ids.slice(k).map(font)), sota = ids.slice(0, k); return { capes: new Set(sota), fonts: new Set(sota.map(font).filter((f) => f && !dalt.has(f))) };
}
// Els trossos desats que ocupaven el lloc d'un de nou: un de més gros (fins a tres graons) o els quatre de més petits. x, y, w: el quadrat que se'n
// copia; X, Y, W: on va (de 0 a 1; el nord, a dalt de tot de la textura, que és on la y val més)
const SENCER = { x: 0, y: 0, w: 1, X: 0, Y: 0, W: 1 };
function parents(c) {
  const de = (z, x, y) => rebost.trossos.get(z + '/' + x + '/' + y);
  for (let k = 1; k <= 3; k++) { const n = 1 << k, d = de(c.z - k, c.x >> k, c.y >> k); if (d) { return [{ ...SENCER, d, x: (c.x & (n - 1)) / n, y: 1 - ((c.y & (n - 1)) + 1) / n, w: 1 / n }]; } }
  const l = [0, 1, 2, 3].map((i) => ({ ...SENCER, d: de(c.z + 1, 2 * c.x + (i & 1), 2 * c.y + (i >> 1)), X: (i & 1) / 2, Y: i < 2 ? 0.5 : 0, W: 0.5 }));
  return l.every((q) => q.d) ? l : [];
}
function hereta(t, c) {
  const P = mapa.painter, l = comparant ? [] : parents(c); if (!l.length || l.some((q) => q.d.piles.length !== l[0].d.piles.length)) { return; }
  l[0].d.piles.forEach((primer, i) => {
    const o = P.acquireRTT(Math.max(256, Math.min(1024, ...l.map((q) => q.d.piles[i].size * q.w / q.W))));
    copiant(P, (passa) => l.forEach((q) => copiaTros(passa, q.d.piles[i], o, q))); o.texture.generateMipmap();
    o.fingerprint = primer.fingerprint; o.n3Prestat = o.size < 512; o.n3Sap = new Map(); o.n3Fet = ajunta(l.map((q) => q.d.piles[i].n3Fet), c, l[0].W < 1); t.rttObjects[i] = o;
  });
  t.n3Pintat = performance.now(); encua(t.tileID.key, 1);
}
function ajunta(fets, c, quatre) {   // el que hi havia pintat al tros gros que toca aquest, o als quatre petits; una peça més grossa que ells, si és a tots
  const r = {}; new Set(fets.flatMap(Object.keys)).forEach((f) => {
    const e = r[f] = consta();
    if (f === 'neu') {
      const font = fontNeuActiva();
      if (fets.every(x => !x[f] || x[f].font === font)) { e.font = font; }
    }
    fets.forEach((x) => { if (x[f]) { [x[f].l, x[f].restes].forEach((l) => l.forEach((p, k) => {
      if (!emparentats(p, c)) { return; } (l === x[f].l && (!quatre || p.z > c.z || fets.every((y) => y[f] && y[f].l.has(k))) ? e.l : e.restes).set(k, p);
      if (x[f].vells && x[f].vells.has(k)) { (e.vells = e.vells || new Set()).add(k); }
    })); } });
  });
  return r;
}
// Copiar entre textures, directament a la targeta gràfica. passa(textura, versió reduïda, d'on, textura, versió reduïda, a on); els quadrats: x, y, costat
function copiant(P, fes) {
  const gl = P.context.gl, R = gl.READ_FRAMEBUFFER, D = gl.DRAW_FRAMEBUFFER;
  if (!pintura.blit || pintura.blit.gl !== gl) { pintura.blit = { gl, de: gl.createFramebuffer(), a: gl.createFramebuffer() }; } const B = pintura.blit;
  // D'una versió reduïda a la següent canvia la textura o el nivell, però els dos marcs són els mateixos.
  gl.bindFramebuffer(R, B.de); gl.bindFramebuffer(D, B.a);
  const posa = (on, tex, n) => gl.framebufferTexture2D(on, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, n);
  try {
    fes((de, n, [x, y, w], a, m, [X, Y, W]) => { posa(R, de.texture.texture, n); posa(D, a.texture.texture, m); gl.blitFramebuffer(x, y, x + w, y + w, X, Y, X + W, Y + W, gl.COLOR_BUFFER_BIT, gl.LINEAR); });
  } finally {
    posa(R, null, 0); posa(D, null, 0); P.context.bindFramebuffer.dirty = true; P.context.bindFramebuffer.set(null);
  }
}
function copiaTros(passa, de, a, q) {   // si s'ha d'encongir, de la versió reduïda que ja en té
  const n = pintura.sap ? Math.max(0, Math.round(Math.log2(de.size * q.w / (a.size * q.W)))) : 0, m = de.size >> n;
  passa(de, n, [q.x * m, q.y * m, q.w * m], a, 0, [q.X * a.size, q.Y * a.size, q.W * a.size]);
}
// Les versions reduïdes, només del quadrat (x, y, costat) que ha canviat: totes senceres, en una textura de 2.048, són 5,6 milions de píxels per a un racó
function redueix(P, o, x, y, w) {
  copiant(P, (passa) => { for (let n = 1; o.size >> n >= 8; n++) { x >>= 1; y >>= 1; w = Math.max(1, w >> 1); passa(o, n - 1, [2 * x, 2 * y, 2 * w], o, n, [x, y, w]); } });
}
// Aquest aparell sap llegir i escriure una versió reduïda? Es prova quan es munta el terreny: es pinta de blanc un quadrat d'una textura petita, es redueix
// i es mira si hi ha arribat. Si no, es refan totes senceres, com fa MapLibre: és més car, però surt bé
function sapReduir(P) {
  try {
    const gl = P.context.gl, F = gl.FRAMEBUFFER, T = gl.TEXTURE_2D, t = gl.createTexture(), f = gl.createFramebuffer(), p = new Uint8Array(32);
    const marc = (n) => { gl.bindFramebuffer(F, f); gl.framebufferTexture2D(F, gl.COLOR_ATTACHMENT0, T, t, n); };
    gl.bindTexture(T, t); gl.texImage2D(T, 0, gl.RGBA, 32, 32, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.generateMipmap(T);
    marc(0); gl.enable(gl.SCISSOR_TEST); gl.scissor(16, 16, 16, 16); gl.clearBufferfv(gl.COLOR, 0, [1, 1, 1, 1]); gl.disable(gl.SCISSOR_TEST);
    redueix(P, { size: 32, texture: { texture: t } }, 16, 16, 16); marc(2); gl.readPixels(0, 6, 8, 1, gl.RGBA, gl.UNSIGNED_BYTE, p);
    gl.bindTexture(T, null); gl.deleteTexture(t); gl.deleteFramebuffer(f); P.context.bindFramebuffer.dirty = true; P.context.bindFramebuffer.set(null);
    return p[4] < 5 && p[24] > 250;
  } catch (e) { return false; }
}
// Encara baixen peces d'aquest tros? Si es pintés ara, s'hauria de tornar a pintar quan arribessin
const PLANES = /^(background|raster|hillshade|color-relief|line|fill)$/, esPinta = (f) => Object.values(mapa.style._layers || {}).some((l) => l.source === f && PLANES.test(l.type));
function mancat(c) {
  if (!pintura.falten) { pintura.falten = []; Object.entries(gestors()).forEach(([f, g]) => { if (g.used && g._inViewTiles && esPinta(f)) { g._inViewTiles.getAllTiles().forEach((p) => { if (p.state === 'loading' || p.state === 'reloading') { pintura.falten.push(p.tileID.canonical); } }); } }); }
  return pintura.falten.some((p) => emparentats(p, c));
}
// Mentre n'arriben, s'espera a tenir-les totes; si triguen, es pinta amb el que hi ha. Si només és per veure-ho més nítid, s'espera més. n3Vol: des de quan
const espera = (t, v, c, ara) => { t.n3Vol = t.n3Vol || ara; return ara - t.n3Vol < (v > 1 ? 48 : 1000) && mancat(c); };
// MapLibre pinta cada tros de terreny en una textura de 1.024 píxels, i la torna a pintar sencera cada vegada que hi arriba una
// peça o que el conjunt de peces visibles canvia: girant, gairebé un cop per fotograma. En una gràfica integrada és el més car.
// En mode lleuger, com a molt un tros cada ritme.pausa ms: mentrestant es veu la textura que ja hi havia. En parar, es pinta tot.
const alleujat = () => detall.carrega || (fluid.lleuger && (mapa.isMoving() || E.vola));
// Un tros pintat abans que arribés cap foto no espera el seu torn: es repinta tan bon punt n'hi ha una, encara que sigui la borrosa
const senseFoto = (pintats) => E.fons === 'orto' && fotoASota() && pintats.some((o) => o && o.fingerprint && !/(^|;)orto-(lluny|prop):/.test(o.fingerprint._tileKeys));
function aprimaTerreny() {
  mallaPerTros(); escoltaPeces();
  const T = mapa.terrain, rt = mapa.painter && mapa.painter.renderToTexture, tm = T && T.tileManager;
  if (!tm || !rt || tm.n3Aprimat || !tm.releaseRTT || !rt._stackDifference) { return; }
  tm.n3Aprimat = true; oblidaTextures(); pintura.sap = sapReduir(mapa.painter);
  // Quan canvia una capa, MapLibre deixa anar totes les textures de cop; en moure's, també una a una
  const tot = tm.releaseAllRTT, mor = tm.destruct;
  tm.releaseAllRTT = function () { buidaRebost(0); if (!alleujat()) { return tot.call(this); } for (const k in this._tiles) { const t = this._tiles[k]; if (t.rttObjects.length) { t.n3Refes = true; encua(k, 2); } } };
  tm.destruct = function () { buidaRebost(0); tm.releaseAllRTT = tot; return mor.call(this); };
  // On cau cada peça sobre cada tros de terreny: només canvia quan canvien els trossos, i MapLibre ho torna a calcular a cada fotograma
  const cau = tm.getTerrainCoords; let trossos = '', sabuts = new Map();
  tm.getTerrainCoords = function (id, marges) {
    if (marges) { return cau.call(this, id, marges); }
    const ara = this._renderableTilesKeys; if (ara !== trossos) { if (String(ara) !== String(trossos)) { sabuts = new Map(); } trossos = ara; }
    let r = sabuts.get(id.key); if (!r) { sabuts.set(id.key, r = cau.call(this, id)); }
    return r;
  };
  // Quan entra a la vista un tros de terreny, si ja s'havia pintat es recupera (estrena). Si encara no té res pintat, les fonts de prop que en
  // aquest fotograma no tocaven es posen al dia abans de pintar-lo: si no, sortiria un moment sense la foto o sense la neu que ja tenim (vegeu espaiaFonts)
  const tria = tm.update;
  if (tria) { tm.update = function (...a) {
    rebost.surt = true; let canvia; try { canvia = tria.apply(this, a); } finally { rebost.surt = false; }
    if (canvia) {
      pintura.brut = true; const nous = this._renderableTilesKeys.map((k) => this._tiles[k]).filter((t) => !t.n3Vist || !midaTros(t));
      nous.forEach((t) => { if (!t.n3Vist) { estrena(t); } }); if (nous.some((t) => !midaTros(t))) { ajornades.forEach((posa) => posa()); }
    }
    buidaRebost(rebost.max); ajornades.length = 0; return canvia;
  }; }
  const diferencia = rt._stackDifference;
  rt._stackDifference = function (t, o, pila, zoom) {
    const e = o && o.fingerprint;
    if (!e || !pila || !o.n3Fet || comparant) {   // comparant dues dates, com fins ara: el que digui MapLibre, però espaiat
      const d = diferencia.call(this, t, o, pila, zoom); if (d !== 'sourceTiles' || !alleujat() || senseFoto([o])) { return d; }
      const ara = performance.now(); if (ara < repinta.seguent) { return 'none'; } repinta.seguent = ara + ritme.pausa; return d;
    }
    for (const f in pila.revisions) { if (f in e._revisions && e._revisions[f] !== pila.revisions[f]) { return 'revision'; } }
    if (e._layerIds !== pila.layerIds && !pelZoom(e, pila.layerIds, zoom)) { return 'visibleLayers'; }
    const g = guany(this, t, o, pila.sources); if (g && !o.n3Prestat && senseFoto([o]) && !perdNeu(this, t, o, t.tileID.canonical)) { return 'sourceTiles'; } if (g) { encua(t.tileID.key, g); }
    return e._zoom !== zoom && pila.layerIds.includes('ruta') ? 'zoom' : 'none';   // la línia de la ruta és l'única capa plana que depèn del zoom
  };
  // En moure's, mentre no hi hagi res de nou, no cal tornar a mirar quines peces cauen a cada tros. Els trossos, del més proper al més llunyà: el que queda darrere
  // d'una carena ja no es pinta. I sense barrejar colors, que el terreny és opac: la targeta gràfica ho pot saber abans
  const prepara = rt.prepareForRender; if (prepara) { rt.prepareForRender = function (estil, zoom, mou) {
    const ids = estil._order.filter((id) => !estil._layers[id].isHidden(zoom)).join();
    if (mou && !pintura.brut && ids === this.n3Capes && !comparant) { this._stacks = []; this._rttTiles = []; this._prevRenderedToTexture = false; this._lastPrepareZoom = zoom; this.needsFollowUpFrame = false; return; }
    pintura.brut = false; this.n3Capes = ids; prepara.call(this, estil, zoom, mou);
    const d = new Map(this._renderableTiles.map((t) => [t, 1 / (costatPx(t.tileID.canonical) * Math.pow(2, t.tileID.canonical.z))])); this._renderableTiles.sort((a, b) => d.get(a) - d.get(b));
  }; }
  const dibuixa = rt.renderLayer; if (dibuixa) { rt.renderLayer = function (...a) {
    pintura.base = this.rttSize; pintura.quadre = { rt: this, R: a[2] }; pintura.terra = true; senseBarreja(a[2]);
    try { return dibuixa.apply(this, a); } finally { this.rttSize = pintura.base; pintura.salta = null; pintura.terra = false; }
  }; }
}
function senseBarreja(R) {
  const C = Object.getPrototypeOf(R), mode = C.colorModeForRenderPass; if (!mode || C.n3Opac) { return; }
  C.n3Opac = true; C.colorModeForRenderPass = function () {
    const p = this.currentPass; if (!pintura.terra || this.isRenderingToTexture || pintura.quadre.rt._stacks.length > 1) { return mode.call(this); }   // una segona pila va sobre la primera
    this.currentPass = 'opaque'; try { return mode.call(this); } finally { this.currentPass = p; }
  };
}
// La pila ha canviat només perquè una capa entra o surt pel seu zoom (la foto fina)? Llavors no cal treure res: si hi ha res a guanyar ja ho diu guany
function pelZoom(e, ids, zoom) {
  const abans = e._layerIds.split(','), ara = ids.split(','), capa = (id) => mapa.style._layers[id];
  return abans.every((id) => ara.includes(id) || (capa(id) && capa(id).visibility !== 'none' && capa(id).isHidden(zoom))) && ara.every((id) => abans.includes(id) || capa(id).isHidden(e._zoom));
}
// Els avisos de MapLibre. Una peça que arriba només importa si ja era pintada (n'ha canviat el contingut): les noves, les troba guany. Els noms i el relleu
// no van a les textures: abans, cada peça de noms que arribava feia repintar mig mapa. I un canvi d'estil que no toca cap capa plana, com afegir una icona, tampoc
function escoltaPeces() {
  const avisa = mapa._handleTerrainDataEvent; if (!avisa || mapa.n3Escolta) { return; }
  mapa.n3Escolta = true; pintura.pila = comEsPinta();
  const torna = (e) => { const g = gestors()[e.sourceId]; if (g) { g.n3Ids = null; ritme.noms = true; } }; mapa.on('error', torna);   // les peces que es veuen es tornen a triar
  mapa._handleTerrainDataEvent = function (e, relleu) {
    torna(e); const f = e.sourceId, tm = this.terrain && this.terrain.tileManager; if (comparant || !tm) { return avisa.call(this, e, relleu); }
    if (e.dataType === 'style') { const p = comEsPinta(); if (p !== pintura.pila) { pintura.pila = p; pintura.brut = true; avisa.call(this, e, relleu); } return undefined; }
    if (f === relleu) { this.style.triggerSymbolPlacement(); } if (!esPinta(f)) { return undefined; }
    if (!e.tile && !/^(metadata|content)$/.test(e.sourceDataType || '')) { return undefined; }
    repinta.seguits = 0; if (!e.tile) { buidaRebost(0); }   // un altre dia: els trossos desats ja no serveixen, i als que es veuen tot el d'aquesta font és vell
    pintura.brut = true; const k = e.tile && e.tile.tileID.key, passa = (o) => { const x = o && o.n3Fet && o.n3Fet[f]; if (x && (!k || x.l.has(k))) { x.vells = x.vells || new Set(); if (k) { x.vells.add(k); } else { [x.l, x.restes].forEach((l) => l.forEach((p, q) => x.vells.add(q))); } } };
    Object.values(tm._tiles).forEach((t) => t.rttObjects.forEach(passa)); rebost.trossos.forEach((d) => d.piles.forEach(passa));
    return undefined;
  };
}
const comEsPinta = () => mapa.style._order.map((id) => mapa.style._layers[id]).filter((l) => l && l.id !== 'orto-hd' && PLANES.test(l.type) && l.visibility !== 'none').map((l) => JSON.stringify(l.serialize())).join();
// El pintor de MapLibre: se salta les capes tapades, aprofita abans les textures que ja són de la mida, i té un marc per a cada mida (en tenia
// un de sol, i cada canvi de mida li feia refer la memòria)
function menysPintura(P) {
  const capa = P.renderLayer, agafa = P.acquireRTT, lliga = P.bindRTT, acaba = P.destroyRTTResources, marcs = {}; if (!capa || !agafa || !lliga) { return; }
  P.renderLayer = function (p, g, l, coords, o) { if (!(o.isRenderingToTexture && pintura.salta && pintura.salta.capes.has(l.id))) { capa.call(this, p, g, l, coords, o); } };
  P.acquireRTT = function (mida) { const c = this._rttObjectRecyclePool, i = c.findIndex((o) => o.size === mida); if (i >= 0) { c.push(c.splice(i, 1)[0]); } const o = agafa.call(this, mida); if (o.texture) { o.texture.n3Filtre = 0; filtra(o); } return o; };
  P.bindRTT = function (o) { const k = Math.min(1024, o.size); this._rttSharedFbo = marcs[k] || null; lliga.call(this, o); marcs[k] = this._rttSharedFbo; };
  P.destroyRTTResources = function () { for (const k in marcs) { this._rttSharedFbo = marcs[k]; delete marcs[k]; acaba.call(this); } acaba.call(this); };
}
// El relleu, MapLibre el calcula dos cops per fotograma amb les mateixes dades (com a font i com a terreny): el segon no canvia res
function unCop(g) {
  if (g.n3UnCop) { return; }
  const refa = g.update; let quadre = -1, abans = null, amb = null; g.n3UnCop = true; g.n3Ids = null;
  g.update = function (camera, ajuda, terreny) {
    if (quadre === ritme.quadre && abans === camera && amb === terreny && g.usedForTerrain) { return undefined; }
    quadre = ritme.quadre; abans = camera; amb = terreny; g.n3Ids = null;
    return refa.call(this, camera, ajuda, terreny);
  };
}
// A quin zoom es demana cada peça segons com és de lluny. És la fórmula de MapLibre (createCalculateTileZoomFunction, amb els seus valors de fàbrica),
// però el que és igual per a totes les peces d'un fotograma es calcula un sol cop: ell el refà a cada peça, i en un gir era una sisena part de la feina
const RAD = Math.PI / 180, HORITZO = 89.25 * RAD, NIVELLS_PANTALLA = 9.314, PECES_INCLINAT = 3;
const integra = (p, a, b) => { let v = 0; for (let i = 0; i < 10; i++) { v += (b - a) / 10 * Math.pow(Math.cos(a + (i + 0.5) / 10 * (b - a)), p); } return v; };
const peruna = { alt: NaN, centre: NaN, fov: NaN, k: 0, mes: 0 };
function zoomPeca(z, dist, alt, centre, fov) {
  const P = peruna;
  if (P.alt !== alt || P.centre !== centre || P.fov !== fov) {
    const mig = fov / 2 * RAD, inc = Math.acos(alt / centre), lluny = Math.min(HORITZO, inc + mig), prop = Math.min(lluny, inc - mig);
    P.alt = alt; P.centre = centre; P.fov = fov; P.k = 2 * ((NIVELLS_PANTALLA - 1) / Math.log2(Math.cos(HORITZO - fov * RAD) / Math.cos(HORITZO)) - 1);
    P.mes = -Math.log2(Math.max(0.5, Math.cos(mig))) - Math.log2(Math.max(1, integra(P.k - 1, prop, lluny) / (2 * integra(P.k - 1, 0, mig)) / PECES_INCLINAT)) / 2;
  }
  const d = Math.sqrt(dist * dist + alt * alt);
  return z + Math.log2(centre / d) + P.k * Math.log2(alt / d) / 2 + P.mes;
}
// MapLibre calcula a cada fotograma quines peces toquen de cada font, i en tenim més de quinze: era la meitat de la feina del processador.
// En moure's, les fonts que es veuen de prop ho fan cada 110 ms i les altres (fons llunyans, rètols) cada 240, i no més de dues per fotograma.
// El relleu (dem), sempre: és el que diu quins trossos de terreny hi ha, i si n'entra un de nou les de prop s'hi posen al dia (vegeu aprimaTerreny).
// I en dibuixar, demana tres cops per font quines peces es veuen, i les torna a triar i a ordenar: ara, un cop, i dos si és de rètols; i les de les fotos, la neu
// i el relleu, només quan n'arriba alguna o se'n tornen a buscar (n3Ids)
const SOVINT = new Set(['orto', 'topo', 'foto-fina', 'orto-hd', 'neu', 'neu2', 'ter']), ajornades = [], pintant = { ara: false, triades: new Map() };
// En perspectiva, un sol quadrat pot tenir fills a diferents nivells de zoom.
// MapLibre es queda amb els del primer nivell, fins i tot si deixen forats.
// Només per a la neu, mantenim també els que omplen aquests forats fins que
// arriba la peça que els substitueix. No es copia cap textura ni es demana res.
function manteNeu(g) {
  const tria = g._retainLoadedChildren;
  if (!tria || g.n3NeuFixa) { return; }
  g.n3NeuFixa = true;
  g._retainLoadedChildren = function (triades, pendents) {
    const falten = tria.call(this, triades, pendents);
    if (!falten.size || comparant || E.film || E.capa !== 'cap') { return falten; }
    const url = this._source.tiles[0], forats = new Set(), ocupat = new Set();
    let minim = 16;
    for (const id of falten) { const c = id.canonical; minim = Math.min(minim, c.z); forats.add(xifraTros(c.z, c.x, c.y)); }
    const opcions = [];
    for (const p of this._inViewTiles.getAllTiles()) {
      if (!p.texture || p.n3Neu !== url || p.state !== 'loaded') { continue; }
      const c = p.tileID.canonical;
      if (triades[p.tileID.key]) { ocupat.add(xifraTros(c.z, c.x, c.y)); }
      else if (c.z > minim) { opcions.push(p.tileID); }
    }
    opcions.sort((a, b) => a.canonical.z - b.canonical.z);
    for (const id of opcions) {
      const c = id.canonical;
      for (let z = c.z - 1; z >= minim; z--) {
        const k = xifraTros(z, c.x >> (c.z - z), c.y >> (c.z - z));
        if (ocupat.has(k)) { break; }
        if (forats.has(k)) { triades[id.key] = id; ocupat.add(xifraTros(c.z, c.x, c.y)); break; }
      }
    }
    return falten;
  };
}
function espaiaFonts() {
  const P = mapa.painter, pinta = P && P.render;
  if (pinta && !P.n3Pinta) { P.n3Pinta = true; P.render = function (...a) { pintant.ara = true; pintant.triades.clear(); pintura.nous = 0; ritme.fonts = 0; try { return pinta.apply(this, a); } finally { pintant.ara = false; } }; menysPintura(P); }
  // La fondària del terreny només serveix per saber quins rètols té al davant: si el mapa va just, en moure's es torna a dibuixar un fotograma sí i un no
  const fons = P && P.maybeDrawDepth;
  if (fons && !P.n3Fons) { P.n3Fons = true; P.maybeDrawDepth = function (...a) {
    if (fluid.lleuger && fluid.nivell > 2 && ritme.quadre % 2 && (mapa.isMoving() || E.vola) && !this.terrainFacilitator.depthDirty) { return; }
    // Sempre de la mateixa mida, encara que el mapa es dibuixi en un tros del llenç: si no, la seva textura s'havia de refer a cada gest
    // I en moure's, amb una malla tres cops més grollera: només diu si un nom queda darrere d'una muntanya
    const w = this.width, h = this.height, c = mapa.getCanvas(); this.width = c.width; this.height = c.height; malla.fons = fluid.lleuger ? 3 : 1;
    try { fons.apply(this, a); } finally { this.width = w; this.height = h; malla.fons = 1; }
  }; }
  // Quins noms hi caben, en moure's, un fotograma sí i un no, si no n'ha arribat cap de nou
  const S = mapa.style, col = S._updatePlacement;
  if (col && !S.n3Noms) { S.n3Noms = true; S._updatePlacement = function (...a) {
    if (fluid.lleuger && ritme.quadre % 2 && !ritme.noms && mapa.isMoving() && !E.vola) { return true; }
    ritme.noms = false; return col.apply(this, a);
  }; }
  Object.entries(mapa.style.tileManagers).forEach(([id, g]) => {
    if (g._source && !g._source.calculateTileZoom) { g._source.calculateTileZoom = zoomPeca; }
    if (g.getRenderableIds && !g.n3Tria) {
      const tria = g.getRenderableIds, tipus = g._source ? g._source.type : '', noms = tipus === 'geojson', fixa = tipus === 'raster' || tipus === 'raster-dem'; g.n3Tria = true;
      if (fixa) { g.prepare = () => {}; }   // només serveix per a les peces amb rètols o línies, i mirava totes les de totes les fonts
      g.getRenderableIds = function (retols) {
        if (!pintant.ara) { return tria.call(this, retols); }
        if (fixa) {
          if (!g.n3Ids) { const l = tria.call(this, false), v = g.n3Abans; if (!v || v.length !== l.length || l.some((k, i) => k !== v[i])) { pintura.brut = true; } g.n3Ids = g.n3Abans = l; }
          return g.n3Ids;
        }
        const k = id + (retols && noms ? '*' : ''); let l = pintant.triades.get(k); if (!l) { pintant.triades.set(k, l = tria.call(this, retols && noms)); } return l;
      };
    }
    if (id === 'neu') { manteNeu(g); }
    if (id === 'dem') { unCop(g); return; }
    if (g.n3Espaiada) { return; }
    const refa = g.update, prop = SOVINT.has(id), cada = prop ? 110 : 240; let ultim = 0; g.n3Espaiada = true;
    const posa = (...a) => { ultim = performance.now(); g.n3Ids = null; if (!prop) { ritme.noms = true; if (id === 'ruta' && g.used) { pintura.brut = true; } } return refa.apply(g, a); };
    g.update = function (camera, ajuda, terreny) {
      const fa = performance.now() - ultim;
      if (!g._updated || !g._sourceLoaded || !fluid.lleuger || !(mapa.isMoving() || E.vola) || (fa >= cada && (ritme.fonts < 2 || fa > 2 * cada))) { ritme.fonts++; return posa(camera, ajuda, terreny); }
      this.projectedCamera = camera; this.worldCoordinateHelper = ajuda; this.terrain = terreny;
      if (prop) { ajornades.push(() => posa(camera, ajuda, terreny)); }
    };
  });
}
// Refà un quadrat d'un tros sense tocar la resta: les mateixes capes, amb les mateixes peces, i el resultat és el mateix, píxel per píxel, que pintant-lo sencer
const TRANSPARENT = { r: 0, g: 0, b: 0, a: 0 };
function pintaZona(t, i, c) {
  const { rt, R } = pintura.quadre, P = mapa.painter, x = P.context, gl = x.gl, o = t.rttObjects[i], q = t.tileID.canonical, k = c.z - q.z, m = o.size / (1 << k), X = (c.x - (q.x << k)) * m, Y = o.size - (c.y - (q.y << k) + 1) * m, G = gestors();
  pintura.salta = tapades(rt, t, i, c); P.bindRTT(o); gl.enable(gl.SCISSOR_TEST); gl.scissor(X, Y, m, m);
  R.isRenderingToTexture = true; x.viewport.set([0, 0, o.size, o.size]); x.clear({ color: TRANSPARENT, stencil: 0 }); R.invalidateTileClippingMasks();
  try {
    rt._stacks[i].forEach((id) => {
      if (pintura.salta?.capes.has(id)) { return; }
      const capa = mapa.style._layers[id], l = capa.source ? peces(rt, capa.source, t.tileID.key).filter((p) => emparentats(p.canonical, c)) : [t.tileID];
      if (l.length) { R.renderTileClippingMasks(capa, l); P.renderLayer(P, G[capa.source], capa, l, R); }
    });
    anota(rt, t, o, i, c);
  } finally { R.isRenderingToTexture = false; gl.disable(gl.SCISSOR_TEST); pintura.salta = null; x.bindFramebuffer.set(null); x.setDefault(); }
  if (pintura.sap) { redueix(P, o, X, Y, m); } else { o.texture.generateMipmap(); }
}
// Quin quadrat convé refer: el que recull més coses noves per la feina que dona. En moure's, només les que es noten
const CALEN = MOBIL ? 2 : 1.4;
function zonaDe(rt, t, i, mou) {
  const o = t.rttObjects[i], q = t.tileID.canonical, cel = new Map(); let v = 0;
  // Una clau numèrica per quadrat, com a cobert. Evitem convertir tres coordenades
  // a text i recuperar-les després per a tots els quadrats de cada fotograma.
  const suma = (c, g) => {
    const pes = (g > 1 ? 4 : 1) * Math.min(1, Math.pow(4, q.z - c.z));
    v = Math.max(v, g);
    for (let z = q.z; z <= Math.max(q.z, Math.min(c.z, q.z + 5)); z++) {
      const x = z > c.z ? q.x : c.x >> (c.z - z), y = z > c.z ? q.y : c.y >> (c.z - z);
      const k = xifraTros(z, x, y), trobat = cel.get(k);
      if (trobat) { trobat.pes += pes; } else { cel.set(k, { z, x, y, pes }); }
    }
  };
  fontsDe(rt, i).forEach((f) => {
    const ara = peces(rt, f, t.tileID.key), e = o.n3Fet[f];
    for (const [c, g] of sobren(f, e, ara)) { if (g > 1 || !mou) { suma(c, g); } }
    ara.forEach((p) => { const g = guanyPeca(t, o, f, p); if (g > 1 || (g && (!mou || esNota(o, p.canonical)))) { suma(p.canonical, g); } });
  });
  let millor = null; cel.forEach(({ z, x, y, pes }) => {
    const area = 1 / (1 << (2 * (z - q.z))), r = pes / (area + 0.1);
    if (!millor || r > millor.r) { millor = { c: { z, x, y }, area, r, v }; }
  });
  return millor;
}
// La foto que hi ha pintada en un quadrat es veu borrosa? (píxels de pantalla per píxel de foto)
function esNota(o, c) {
  let fi = -9; FONTS_FOTO.forEach((f) => { if (o.n3Fet[f]) { o.n3Fet[f].l.forEach((p) => { if (p.z > fi && conte(p, c)) { fi = p.z; } }); } });
  return costatPx(c) * (resolucio.actual || DPR) > CALEN * 256 * Math.pow(2, fi - c.z);
}
// Després de cada fotograma es refà el que ha quedat pendent. En moure's, un quadrat cada estona, segons la feina que ha donat l'anterior; quiet, seguits.
// Un tros petit, o prestat, es torna a pintar sencer a la mida que li toca; si encara n'han d'arribar peces, s'espera a tenir-les
function buidaRepinta() {
  const ara = performance.now(), tm = mapa.terrain && mapa.terrain.tileManager, mou = alleujat(), rt = pintura.quadre && pintura.quadre.rt; pintura.falten = null;
  if (!repinta.cua.size || !tm || !rt || rt !== mapa.painter.renderToTexture || (mou && ara < repinta.seguent)) { return; }
  if (mou) { repinta.seguits = 0; } else if (++repinta.seguits > 300) { repinta.cua.clear(); return; }   // no hauria de passar mai: abans que gastar bateria per no res, es deixa com està
  const grans = detall.actiu && !mou ? trossosHD() : [], l = []; let queden = false, urgent = false, feina = mou ? 0.01 : MOBIL ? 1 : 4;
  [...repinta.cua].forEach(([k, v]) => {
    const t = tm._tiles[k]; repinta.cua.delete(k); if (!t || !midaTros(t)) { return; }
    const px = costatPx(t.tileID.canonical) * (resolucio.actual || DPR), cal = mou ? (px > 560 ? 1024 : 512) : grans.includes(t) && !mancat(t.tileID.canonical) ? detall.mida : Math.max(1024, midaTros(t)), petit = t.n3Refes || comparant || midaTros(t) < cal || [...t.rttObjects].some((o) => !o || o.n3Prestat);   // n'hi pot faltar un, si s'acaba de tancar la comparació
    const zones = petit ? [] : t.rttObjects.map((o, i) => zonaDe(rt, t, i, mou)), z = zones.reduce((a, b) => (b && (!a || b.v > a.v || (b.v === a.v && b.area > a.area)) ? b : a), null); if (!z && !petit) { return; }
    const sencer = petit || z.area >= 1, guanyNou = z ? z.v : v;
    if (t.rttObjects.some((o, i) => (sencer || zones[i]) && perdNeu(rt, t, o, sencer ? t.tileID.canonical : zones[i].c))) { t.n3Vol = 0; return; }
    if (espera(t, guanyNou, sencer ? t.tileID.canonical : z.c, ara)) { queden = true; urgent ||= guanyNou > 1; encua(k, v); return; }
    l.push({ k, t, zones, sencer, cal, v: guanyNou, px: px * (sencer ? 1 : Math.sqrt(z.area)) });
  });
  l.sort((a, b) => b.v - a.v || b.px - a.px).forEach((x) => {
    if (feina <= 0) { encua(x.k, x.v); return; }
    if (x.sencer) { x.t.n3Mida = x.cal; x.t.releaseRTT(mapa.painter); feina -= Math.pow(x.cal / 1024, 2); if (mou) { repinta.seguent = ara + ritme.pausa * Math.pow(x.cal / 1024, 2); } return; }
    x.zones.forEach((z, i) => { if (z) { pintaZona(x.t, i, z.c); feina -= z.area; } }); x.t.n3Vol = 0; encua(x.k, 1); if (mou) { repinta.seguent = ara + ritme.pausa * Math.max(0.25, ...x.zones.map((z) => (z ? z.area : 0))); }
  });
  if (l.length) { mapa.triggerRepaint(); } else if (queden && (!repinta.torna || (urgent && !repinta.urgent))) {
    clearTimeout(repinta.torna); repinta.urgent = urgent;
    repinta.torna = setTimeout(() => { repinta.torna = 0; mapa.triggerRepaint(); }, urgent ? 50 : 250);
  }   // totes esperen peces: es torna a mirar d'aquí a una estona
}
// ---------- Detall: quiet i de prop, el mapa es veu a la resolució de la pantalla ----------
// En una pantalla de 2 o 3 píxels per punt, la textura de 1.024 px de cada tros de terreny i la foto de fons queden curtes. Quan
// el mapa fa estona que és quiet, es baixa la foto un zoom més fina (capa «orto-hd», només a prop) i els trossos que ho necessiten es
// tornen a pintar a 2.048 px, un per fotograma. En moure't no es demana res més ni es repinta a 2.048: es queda el que ja hi ha.
// Cada textura gran són ~21 MB: se'n limita el nombre segons la memòria. A l'ordinador amb pantalla normal no cal, i no es fa.
const detall = { max: DPR < 1.5 || (MEMORIA && MEMORIA < 4) ? 0 : MEMORIA >= 8 ? 6 : 4, mida: 2048, zoom: 12.5, foto: 0.8, zmin: 12, actiu: false, carrega: false, espera: 0, limit: 0, tic: 0 };
const estalviDades = () => { const c = navigator.connection; return !!c && (c.saveData || /2g|3g/.test(c.effectiveType || '')); };
const gestorHD = () => { const t = mapa.style && mapa.style.tileManagers; return (t && t['orto-hd']) || null; };
// Zoom de les peces fines segons la distància a la càmera (d) respecte del centre (c); més enllà d'1,25 vegades, cap (0 < minzoom).
// Es demana just el zoom que dona almenys detall.foto píxels de foto per píxel de pantalla: 0,8, o 0,7 amb dades mòbils (cada zoom de
// més són quatre cops més dades). Si la foto normal ja hi arriba, són les mateixes peces i no es baixa res
const restaHD = () => Math.max(0, 1.5 - Math.log2(detall.foto * DPR));
function zoomHD(z, dist, alt, c) { const d = Math.hypot(dist, alt); return d > 1.25 * c ? 0 : z - restaHD() - Math.max(-0.5, Math.log2(d / c)); }
// La capa fina va sobre la normal: una peça més grollera que les que es demanen la taparia i es veuria borrosa. Per això el zoom mínim
// de la font és el de la peça més llunyana que es vol, i la capa només es veu a prop del zoom on s'ha fet
function ajustaHD() {
  const z = mapa.getZoom(), f = mapa.getSource('orto-hd'); detall.zmin = f.minzoom = Math.min(19, Math.round(z + 3 - restaHD() - Math.log2(1.25)));
  f.hasTile = (id) => id.canonical.z >= detall.zmin && FILTRES['orto-hd'](id.canonical.z, id.canonical.x, id.canonical.y);   // en carregar-se, la font torna a posar el minzoom d'origen
  mapa.setLayerZoomRange('orto-hd', Math.max(0, z - 1.5), z + 0.8);
}
function muntaHD() {
  if (mapa.getSource('orto-hd')) { return; }
  mapa.addSource('orto-hd', { type: 'raster', tiles: [ICGC + 'orto/MON3857NW/{z}/{x}/{y}.png'], tileSize: 64, minzoom: 12, maxzoom: 19, attribution: window.credit('icgc-orto') });
  mapa.getSource('orto-hd').calculateTileZoom = zoomHD; triaPeces(); guardaPeces();
  mapa.addLayer({ id: 'orto-hd', type: 'raster', source: 'orto-hd', paint: { 'raster-fade-duration': 0 } }, mapa.getLayer(IDS_FOTO[0]) ? IDS_FOTO[0] : 'topo');
  aplicaLlum();
}
// Trossos de terreny que a la pantalla es veuen més grans que la seva textura, del més proper al més llunyà
function trossosHD() {
  malla.fet = -1;
  return mapa.terrain.tileManager.getRenderableTiles().map((t) => { const px = costatPx(t.tileID.canonical); return { t, d: 1 / (px * Math.pow(2, t.tileID.canonical.z)), cal: px * DPR / 1024 }; })
    .filter((x) => x.cal > 1.15).sort((a, b) => a.d - b.d).slice(0, detall.max).map((x) => x.t);
}
function midaTros(t) { let m = 0; for (const o of t.rttObjects) { if (o && o.size > m) { m = o.size; } } return m; }
function aturaDetall() {
  clearTimeout(detall.espera); clearTimeout(detall.limit); clearInterval(detall.tic); detall.actiu = false; detall.carrega = false;
  const rt = mapa.painter && mapa.painter.renderToTexture, g = gestorHD(); if (rt) { rt.rttSize = 1024; } if (g) { g.pause(); }
}
function demanaDetall() {
  clearTimeout(detall.espera); if (!detall.max) { return; }
  detall.espera = setTimeout(() => {
    if (!mapa.style || mapa.isMoving() || document.hidden || E.passa || E.vola || comparant || !fonsSencer || !mapa.terrain || mapa.getZoom() < detall.zoom || !mapa.painter.renderToTexture) { return; }
    detall.actiu = true;
    if (E.fons === 'orto' && !estalviDades()) {
      detall.foto = navigator.connection && navigator.connection.type === 'cellular' ? 0.7 : 0.8;
      detall.carrega = true; muntaHD(); ajustaHD(); const g = gestorHD(); if (g) { g.resume(); }
      clearInterval(detall.tic); detall.tic = setInterval(() => mapa.triggerRepaint(), PAUSA_REPINTA);   // mentre baixa, el que arriba es pinta espaiat
      detall.limit = setTimeout(acabaCarrega, 12000);   // si l'ICGC no respon, es pinta amb el que hi hagi
    }
    mapa.triggerRepaint();
  }, 400);
}
// Mentre es comparen dues dates (neu3d-compara.js) no n'hi ha: fora la capa fina i les textures grans
let comparant = false;
function detallCompara(si) {
  comparant = !si; aturaDetall(); if (comparant && mapa.painter) { buidaRebost(0); }
  if (mapa.getLayer('orto-hd')) { mapa.setLayoutProperty('orto-hd', 'visibility', si && E.fons === 'orto' ? 'visible' : 'none'); }
  if (si) { if (!mapa.isMoving()) { demanaDetall(); } return; }
  if (mapa.terrain) { Object.values(mapa.terrain.tileManager._tiles).forEach((t) => { if (midaTros(t) > 1024) { t.releaseRTT(mapa.painter); } }); }
  if (mapa.painter._rttObjectRecyclePool) { buidaGrans(mapa.painter._rttObjectRecyclePool); }
}
function acabaCarrega() { clearTimeout(detall.limit); clearInterval(detall.tic); detall.carrega = false; mapa.triggerRepaint(); }
const buidaGrans = (cua) => { for (let i = cua.length - 1; i >= 0; i--) { if (cua[i].size > 1024) { cua[i].texture.destroy(); cua.splice(i, 1); } } };   // memòria que ja no cal
// Cada cop que el mapa queda quiet i pintat: un tros més a 2.048 px
function pintaDetall() {
  if (!detall.actiu || mapa.isMoving() || !mapa.terrain) { return; }
  if (detall.carrega) { acabaCarrega(); return; }
  const rt = mapa.painter.renderToTexture, cua = mapa.painter._rttObjectRecyclePool; if (!rt || !cua) { return; }
  buidaGrans(cua);
  const volen = trossosHD(), tots = Object.values(mapa.terrain.tileManager._tiles);
  const sobra = tots.find((t) => midaTros(t) > 1024 && !volen.includes(t)), falta = volen.find((t) => midaTros(t) && midaTros(t) < detall.mida);
  if (!sobra && !falta) { return; }
  const tros = sobra || falta; if (tros.rttObjects.some(o => perdNeu(rt, tros, o, tros.tileID.canonical))) { return; }
  if (sobra) { sobra.releaseRTT(mapa.painter); } else { rt.rttSize = detall.mida; falta.releaseRTT(mapa.painter); mapa.once('render', () => { rt.rttSize = 1024; }); }
  mapa.triggerRepaint();
}
const mediana = (a) => { const b = a.slice().sort((x, y) => x - y); return b[b.length >> 1]; };
// Com va: el temps mitjà d'un fotograma sense la desena part més lenta (l'estrebada d'una peça que arriba no l'arregla cap nivell). La mediana
// amagava fins a la meitat de fotogrames tard: el mapa anava a batzegades i, en lloc de baixar de nivell, en pujava
const comVa = (l) => { const n = l.length - Math.ceil(l.length / 10); return l.slice().sort((x, y) => x - y).slice(0, n).reduce((s, x) => s + x, 0) / n; };
const LENT = MOBIL ? 20 : 22;   // ms per fotograma: menys de 50 imatges per segon (45, a l'ordinador)
function vigilaFluidesa() {
  resolucio.actual = resolucio.quiet;
  let ant = 0, mostres = [], suma = 0, feina = 0, sobrats = 0, calen = MOBIL ? 2 : 1, sobrat = false, torna = 0, anim = false;
  let espera = 4, resta = 0, intents = 0, inutil = 0, pujat = 0, tarden = 0.05, desat = 0, pas = 1000;   // pas: el fotograma més curt que s'ha vist, és a dir, el ritme de la pantalla
  const va = [];   // temps mitjà d'un fotograma en cada nivell que s'ha fet servir
  const neteja = () => { mostres = []; suma = 0; feina = 0; };
  // Per a la visita següent. Un de més baix que el de sortida, només quan ja s'ha vist que serveix
  const desa = (n) => { if (n !== desat) { desat = n; try { localStorage.setItem(CLAU_NIVELL, String(n)); } catch (e) { /* sense emmagatzematge */ } } };
  const canvia = (n) => { neteja(); tarden = 0.05; pujat = n < fluid.nivell ? n : 0; fluid.nivell = n; posaNivell(n); if (n <= PRIMER_NIVELL) { desa(n); } };
  aprimaTerreny(); mapa.on('terrain', aprimaTerreny);
  document.addEventListener('visibilitychange', () => { if (document.hidden && mapa.terrain) { buidaRebost(0); } });
  mapa.once('idle', () => { if (!fluid.lleuger) { posaMalla(quiet()); } });
  mapa.on('movestart', (e) => {
    if (E.vola && ant) { return; }   // el vol mou la càmera a cada fotograma: és un sol moviment
    anim = !e.originalEvent;   // vol o gir automàtic (no el dit): es dibuixa sense parar
    clearTimeout(torna); aturaDetall(); espaiaFonts(); ant = 0;
    // Cada cop que un nivell més alt no aguanta, calen el doble de gestos bons abans de tornar-lo a provar
    if (sobrat && ++sobrats >= calen && (fluid.nivell > 1 || ritme.pausa > PAUSA_REPINTA)) { sobrats = 0; posaRitme(ritme.pausa / 16); canvia(Math.max(1, fluid.nivell - 1)); } else { posaNivell(fluid.nivell); }
    sobrat = false; if (inutil && --resta <= 0) { inutil = 0; }
  });
  // Un moment després de parar (no entre dos gestos seguits): tot sencer
  mapa.on('moveend', () => {
    clearTimeout(torna); torna = setTimeout(() => { if (!mapa.isMoving() && !E.vola) { posaNivell(0); demanaDetall(); mapa._sourcesDirty = true; mapa.triggerRepaint(); } }, 300);   // i totes les fonts, al dia
  });
  mapa.on('render', () => {
    buidaRepinta(); ritme.quadre++; ajornades.length = 0;
    if (!mapa.isMoving() && !E.vola) { ant = 0; return; }
    const ara = performance.now(), dt = ara - ant; ant = ara;
    if (dt > (anim ? 1000 : 250)) { return; }   // una pausa del dit o del ratolí no és un fotograma lent
    mostres.push(dt); suma += dt; feina += ara - document.timeline.currentTime;
    const l = mostres, ultim = NIVELLS_MOU.length - 1;
    if (l.length % 10 && !(l.length < 10 && l.length > 2 && suma > 500)) { return; }   // es mira cada 10 fotogrames o, si va molt lent, cada mig segon
    const mig = mediana(l); if (mig > 4) { pas = Math.min(pas, mig); }
    if (mig <= 30 && suma < 900) { return; }   // si no va lent de debò, es mira gairebé un segon de moviment, encara que sigui de més d'un gest: menys enganya
    const m = mig > 30 ? mig : comVa(l), mit = l.reduce((q, t) => q + Math.min(t, mig * 4), 0) / l.length, tard = l.filter((t) => t > pas * 1.5).length / l.length;
    tarden = (tarden + tard) / 2;   // la part que fan tard, suavitzada: un segon dolent pot ser casualitat
    const deCpu = !MOBIL && feina > 0.6 * suma; neteja(); pas *= 1.02;   // el fre és el processador: abaixar la resolució només faria el mapa borrós. I la pantalla pot canviar de ritme
    if (m * 8 > ritme.pausa && m > LENT) { posaRitme(m); }
    // Més nitidesa que la de sortida, només si se segueix el ritme de la pantalla (60, 90 o 120 imatges per segon). Si no s'hi arriba, es pot
    // baixar fins a dos nivells per sota del de sortida; més avall, només si va lent de debò
    const n = fluid.nivell, alt = n < PRIMER_NIVELL, lent = m > LENT; va[n] = va[n] ? va[n] * 0.6 + mit * 0.4 : mit;
    const mal = lent || ((n < PRIMER_NIVELL + 2 || pas > 14) && tarden > (alt ? 0.1 : 0.2)), baixa = mal && n < ultim && (alt || !(deCpu || (inutil && m < inutil * 1.3)));
    // Si ser més avall no estalvia ni un terç del temps que es perd (el navegador va a 30 per estalviar bateria, o el fre és el processador), es
    // torna al nivell de sortida i no s'hi insisteix: el mapa quedava borrós, igual de lent, i també a la visita següent
    const primer = va[PRIMER_NIVELL], serveix = n <= PRIMER_NIVELL || (primer ? va[n] < primer * 0.94 && (va[n] < primer * 0.88 || va[n] - pas < 0.7 * (primer - pas)) : !lent || m > 40);
    if (serveix) { intents = 0; desa(n); }
    if (!serveix && (!baixa || intents > 2)) {
      if (primer) { inutil = primer; espera = Math.min(32, espera * 2); resta = espera; }
      intents = 0; sobrat = false; canvia(PRIMER_NIVELL);
    } else if (baixa) {
      sobrat = false; sobrats = 0; intents++; if (n === pujat) { calen = Math.min(32, calen * 2); }
      canvia(m > 90 ? ultim : Math.min(ultim, n + (m > 30 ? 2 : 1)));
    } else { sobrat = n > PRIMER_NIVELL ? m < 18 : tarden < 0.07 && !lent; }
  });
}
// ---------- El que no ha pogut arribar ----------
// MapLibre no torna a demanar mai una peça que ha fallat mentre és a la vista: després d'un tall de cobertura quedaven el relleu a 0 m i la foto
// a trossos. Es tornen a demanar només les que han fallat, 24 alhora i cada cop més espaiades si el servidor continua sense respondre;
// quan torna la connexió, de seguida. La neu té els seus propis reintents (avisNeu)
const ESPERES_PECES = [3, 10, 30, 90], ORDRE_PECES = ['dem', 'demo', 'orto-prop', 'foto-entorn', 'foto-regions', 'foto-andorra', 'orto', 'topo', 'foto-fina', 'orto-hd'], refer = { temps: 0, cops: 0, torn: 0 };
const errada = (peca) => peca.state === 'errored' || !!(peca.dem && peca.dem.provisional);
function errades() {
  const l = [], ordre = (id) => (ORDRE_PECES.indexOf(id) + ORDRE_PECES.length + 1) % (ORDRE_PECES.length + 1);   // les que no hi són, al final
  Object.entries((mapa && mapa.style && mapa.style.tileManagers) || {}).forEach(([id, g]) => { if (g._inViewTiles) { g._inViewTiles.getAllTiles().forEach((peca) => { if (errada(peca)) { l.push({ id, g, peca, o: ordre(id) }); } }); } });
  return l.sort((a, b) => a.o - b.o);
}
function refesErrades() {
  if (refer.temps) { return; }
  const torn = refer.torn;
  refer.temps = setTimeout(async () => {
    const l = errades(); $('n3-avis').hidden = !l.some((x) => x.id === 'dem');
    if (!l.length) { refer.temps = 0; refer.cops = 0; gra.cops.clear(); demanaGra(); return; }   // ja hi és tot: la neu que s'ha pintat sense relleu es refà
    if (!document.hidden && navigator.onLine !== false) {
      // Una cua de 24: una peça que triga no atura les altres. Si les 24 primeres fallen, el tall continua i es deixa per més tard
      let be = 0, mal = 0;
      const una = (x) => Promise.race([x.g._reloadTile(x.peca.tileID.key, x.peca.state === 'errored' ? 'loading' : 'expired').then(() => !errada(x.peca), () => false), new Promise((ok) => setTimeout(ok, 12000, false))]);
      const fila = async () => { while (torn === refer.torn && l.length && (be || mal < 24)) { if (await una(l.shift())) { be++; } else { mal++; } } };
      await Promise.all(Array.from({ length: 24 }, fila));
      if (torn !== refer.torn) { return; }   // ha tornat la connexió i ja n'hi ha una altra en marxa
      if (be) { refer.cops = 0; }
    }
    refer.temps = 0; refesErrades();
  }, document.hidden ? 30000 : refer.cops ? ESPERES_PECES[Math.min(refer.cops - 1, ESPERES_PECES.length - 1)] * 1000 : 800);
  if (!document.hidden) { refer.cops++; }   // amb la pestanya amagada no es prova res: no compta
}
function avisRelleu() { $('n3-avis').hidden = false; refesErrades(); }
// Els noms (cims, refugis, llocs) que no s'han pogut baixar: es tornen a demanar en parar-te o en tornar la connexió, com a molt cada 15 s
const falten = new Set(); let insistit = -1e9;
function insisteix() { const ara = performance.now(); if (!falten.size || ara - insistit < 15000) { return; } insistit = ara; const l = [...falten]; falten.clear(); l.forEach((f) => f()); }
// Torna la connexió, o la pestanya: el que faltava es demana de seguida
function repren() {
  clearTimeout(refer.temps); Object.assign(refer, { temps: 0, cops: 0, torn: refer.torn + 1 }); refesErrades();
  treballadors.forEach((T) => { if (!T.viu && T.intents) { T.torna(); } });
  if (faltaNeu.temps) { clearTimeout(faltaNeu.temps); faltaNeu.cops = 0; tornaNeu(); }
}
function reprenNoms() {
  if (!mapa || !mapa.style || !mapa.getLayer('cims')) { return; }
  insisteix(); if (!estacions) { activaEstacions(); }
}
window.addEventListener('online', () => { repren(); reprenNoms(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (refer.temps || faltaNeu.temps) { repren(); } reprenNoms(); } });

// ---------- Opcions ----------
let fonsSencer = false;
function aplicaFons() {
  if (!mapa || !mapa.getLayer('orto')) { return; }
  const f = E.fons;
  [...IDS_ORTO, ...IDS_FOTO].filter((id) => mapa.getLayer(id)).forEach((id) => mapa.setLayoutProperty(id, 'visibility', f === 'orto' ? 'visible' : 'none'));
  if (mapa.getLayer('orto-hd')) { mapa.setLayoutProperty('orto-hd', 'visibility', f === 'orto' && !comparant ? 'visible' : 'none'); }
  mapa.setLayoutProperty('topo', 'visibility', f === 'topo' ? 'visible' : 'none');
  mapa.setLayoutProperty('altitud', 'visibility', f === 'relleu' || !fonsSencer ? 'visible' : 'none');
  // Sobre l'ortofoto (que ja té ombres) l'ombrejat va molt fluix
  mapa.setPaintProperty('ombra', 'hillshade-exaggeration', f === 'orto' ? 0.12 : f === 'topo' ? 0.35 : 0.5);
  aplicaLlum();
}
// Una font amb alguna capa visible fa calcular a cada fotograma quines peces en toquen, encara que sigui buida: les capes que no pinten res, amagades
function mostraCapa(id, si) {
  const v = si ? 'visible' : 'none';
  if (mapa.getLayer(id) && mapa.getLayoutProperty(id, 'visibility') !== v) { mapa.setLayoutProperty(id, 'visibility', v); }
}
// Llum de l'hora sobre el mapa. Amb els colors del mapa o les hores de sol (colors de dades, amb llegenda) no es
// tenyeix res: només el cel canvia
function aplicaLlum() {
  if (!mapa || !mapa.getLayer('llum')) { return; }
  const dades = E.mode === 'mapa' || E.capa !== 'cap';
  mapa.setPaintProperty('llum', 'fill-color', LLUM.vel);
  mapa.setPaintProperty('llum', 'fill-opacity', dades ? 0 : LLUM.op);
  mostraCapa('llum', !dades && LLUM.op > 0);
  [...IDS_ORTO, 'orto-hd', 'topo', ...IDS_FOTO].filter((id) => mapa.getLayer(id)).forEach((id) => {
    mapa.setPaintProperty(id, 'raster-brightness-max', dades ? 1 : LLUM.brill);
    if (id !== 'topo') { mapa.setPaintProperty(id, 'raster-saturation', dades ? 0 : LLUM.satur); }
  });
  rotulLlum();
}
// L'hora de la llum, a l'eina «Llum» i al seu panell
const hhmm = new Intl.DateTimeFormat('ca-ES', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const llum = creaLlum({
  migdia: MIGDIA,
  llumA: (m) => { const L = calculaLlum(Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0')); return { h: L.h, cel: L.cel, horitzo: L.horitzo, moment: tx(momentDia(L)) }; },
  tria: (hora) => { if (!mapa || E.film) { return; } horaTriada = hora; canviaLlum(); },
  T: { nota: tx('La llum surt de la posició del sol avui a aquesta hora. La neu és la de la imatge de satèl·lit.'), auto: tx('Ara és de nit o el sol és molt baix: el mapa es veu amb llum de migdia. La neu és la de la imatge de satèl·lit.') }
});
function rotulLlum() { llum.posa({ hora: hhmm.format(new Date(LLUM.ms)), moment: tx(momentDia()), real: Math.abs(LLUM.ms - LLUM.calculat) < 60000, auto: llumAuto() && !E.film, atura: !!E.film }); }
rotulLlum();
// La neu porta la llum a dins: si el sol no s'ha mogut, no es torna a fer
function canviaLlum() { const abans = LLUM; LLUM = calculaLlum(); if (Math.abs(LLUM.az - abans.az) + Math.abs(LLUM.h - abans.h) < 0.5) { LLUM.az = abans.az; LLUM.h = abans.h; rotulLlum(); return; } refesNeu(); pintaLlum(); }   // la neu pintada porta la llum d'abans a l'adreça
// L'hivern en moviment es veu de dia: són imatges de migdia, i de vespre la neu quedava gairebé negra. El valor es canvia abans de demanar la
// neu (n'és part de l'adreça) i es pinta quan aquella neu ja és sencera: mai el terreny d'una llum i la neu d'una altra
function llumFilm(si) { if (si && LLUM.h < 14) { LLUM = calculaLlum(MIGDIA); } else if (!si) { LLUM = calculaLlum(); } }
function pintaLlum() { mapa.setSky(celLlum()); mapa.setPaintProperty('ombra', 'hillshade-illumination-direction', Math.round(LLUM.az) % 360); aplicaLlum(); }
// Si tornes a la pàgina més d'una hora després, la llum es posa al dia (d'un cop, sense animació)
document.addEventListener('visibilitychange', revisaLlum);
function revisaLlum() {
  if (document.hidden || !mapa || !mapa.style || E.film || (horaTriada && horaTriada !== 'ara') || horaURL() || Date.now() - LLUM.calculat < 3600000) { return; }
  canviaLlum();
}
document.querySelectorAll('input[name="n3-fons"]').forEach((r) => r.addEventListener('change', () => { if (r.checked) { E.fons = r.value; aplicaFons(); if (mapa && !mapa.isMoving()) { demanaDetall(); } desaURL(); } }));
$('n3-exag').addEventListener('change', (e) => { if (mapa) { mapa.setTerrain({ source: 'dem', exaggeration: e.target.checked ? 1.5 : 1 }); if (mou && mou.actiu() && mou.actiu().relleu) { mou.actiu().relleu(); } } });
$('n3-mode').addEventListener('change', (e) => { E.mode = e.target.checked ? 'mapa' : 'real'; refesNeu(); llegenda(); aplicaLlum(); });
function aplicaCims() { CAPES_NOMS.filter((id) => mapa && mapa.getLayer(id)).forEach((id) => mapa.setLayoutProperty(id, 'visibility', $('n3-cims').checked ? 'visible' : 'none')); }
// Si hi ha una webcam al mateix lloc, el nom va a sobre i no a sota
let llocsCams = null;
function ambCam(lat, lon, m) { llocsCams = llocsCams || camsGeo().features.map((f) => ({ lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] })); return llocsCams.some((q) => distM(q, { lat, lon }) < m) ? 1 : 0; }
const amunt = (sense, amb) => ['case', ['==', ['get', 'cam'], 1], ['literal', [0, amb]], ['literal', [0, sense]]];
// Refugis (OpenStreetMap): les seves pàgines porten aquí i no hi havia cap marca. A sota dels cims, que tenen preferència quan no hi caben tots
let refugisVa = false;
async function activaRefugis() {
  if (refugisVa) { return; } refugisVa = true;
  try { const d = await json('dades/refugis.json'); refugis = ((d && d.refugis) || []).filter((r) => r && r[0] && isFinite(r[1]) && isFinite(r[2])); } catch (e) { falten.add(activaRefugis); return; } finally { refugisVa = false; }
  if (!mapa || !mapa.getLayer('cims') || mapa.getSource('refugis')) { return; }
  mapa.addSource('refugis', { type: 'geojson', maxzoom: 13, attribution: ATR_OSM, data: { type: 'FeatureCollection', features: refugis.map((r, i) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [r[2], r[1]] }, properties: { i, nom: nomRefugi(r[0]), cam: ambCam(r[1], r[2], 150) } })) } });
  mapa.addLayer({ id: 'refugis', type: 'symbol', source: 'refugis', minzoom: 11.2, layout: { 'icon-image': 'n3-refugi', 'icon-anchor': 'bottom', 'icon-offset': amunt(0, -20), 'icon-padding': 2, 'text-field': ['get', 'nom'], 'text-font': LLETRA, 'text-size': RET - 1,
    'text-line-height': 1.05, 'text-anchor': 'bottom', 'text-offset': amunt(-1.5, -2.95), 'text-max-width': 10, 'text-padding': MOBIL ? 3 : 5 }, paint: { 'text-color': '#ffe9c8', ...VORA } }, 'cims');
  mapa.on('click', 'refugis', (e) => {
    const f = e.features && e.features[0], a = mou && mou.actiu(); if (!f || (estacions && estacions.sota(e.point))) { return; }
    if (mapa.queryRenderedFeatures(e.point, { layers: ['cams', ...CIMS].filter((id) => mapa.getLayer(id)) }).length) { return; }
    if (a && a.tipus === 'vol') { aturaGir(); return; }
    aturaGir(); unToc(() => obreCim(f, refugis[f.properties.i]));
  });
  if (!MOBIL) { mapa.on('mouseenter', 'refugis', () => { mapa.getCanvas().style.cursor = 'pointer'; carregaLlocs(); }); mapa.on('mouseleave', 'refugis', () => { mapa.getCanvas().style.cursor = ''; }); }
  aplicaCims(); revisaNom();
}
$('n3-cims').addEventListener('change', aplicaCims);
// Pobles, estanys, colls i valls (scripts/llocs_3d.py): [nom, lat, lon, tipus, nivell, nom oficial, més noms]. També els fa servir el cercador
let noms3d = null, llocsNoms = null;
const carregaNoms = () => noms3d || (noms3d = json('dades/llocs-3d.json').then((d) => (llocsNoms = (d && d.llocs) || [])).catch(() => { noms3d = null; falten.add(activaNoms); return []; }));
const nomLloc = (l) => (LANG !== 'ca' && l[5]) || l[0];   // en castellà i en anglès, el nom oficial: Benasque, i no Benasc
const ZOOM_LLOC = { p: [10, 12, 13], e: [11, 12, 13], c: [12, 13, 14], v: [10, 12] };   // zoom de la peça a partir del qual surt cada nivell
async function activaNoms() {
  const l = await carregaNoms(); if (!l.length || !mapa || !mapa.getLayer('cims') || mapa.getSource('llocs')) { return; }
  const T = (o, d) => ['match', ['get', 't'], ...Object.entries(o).flat(), d];
  mapa.addSource('llocs', { type: 'geojson', maxzoom: 13, attribution: window.credit('icgc-mapa bdtopo osm'), data: { type: 'FeatureCollection',
    features: l.filter((x) => ZOOM_LLOC[x[3]] && ZOOM_LLOC[x[3]][x[4] - 1]).map((x) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [x[2], x[1]] }, properties: { nom: nomLloc(x), t: x[3], n: x[4], cam: x[3] === 'p' ? ambCam(x[1], x[2], 500) : 0, z: ZOOM_LLOC[x[3]][x[4] - 1], ord: x[4] * 10 + 'vpec'.indexOf(x[3]) } })) } });
  mapa.addLayer({ id: 'llocs', type: 'symbol', source: 'llocs', filter: ['all', ['>=', ['zoom'], ['get', 'z']], ['any', ['!=', ['get', 't'], 'v'], ['<', ['zoom'], 14]]],
    layout: { 'text-field': ['get', 'nom'], 'text-font': ['case', ['==', ['get', 't'], 'p'], ['literal', LLETRA], ['literal', LLETRA_FINA]], 'text-size': ['case', ['all', ['==', ['get', 't'], 'p'], ['==', ['get', 'n'], 1]], RET + 1, T({ v: RET - 1 }, RET - 1.5)],
      'text-transform': T({ v: 'uppercase' }, 'none'), 'text-letter-spacing': T({ v: 0.14 }, 0.01), 'text-line-height': 1.1, 'text-max-width': 9, 'text-anchor': ['case', ['==', ['get', 'cam'], 1], 'bottom', 'center'], 'text-offset': amunt(0, -1.75), 'text-padding': MOBIL ? 6 : 10, 'symbol-sort-key': ['get', 'ord'] },
    paint: { 'text-color': T({ e: '#bfe5ff', c: '#ffe6bd', v: '#dfe9f7' }, '#ffffff'), ...VORA, 'text-halo-width': 1.5 } }, mapa.getLayer('refugis') ? 'refugis' : 'cims');
  aplicaCims();
}
// ---------- Capa de relleu: cap / hores de sol ----------
function aplicaCapa() {
  if (!mapa || !mapa.getLayer('terreny')) { return; }
  const c = E.capa;
  if (c !== 'cap') { tancaCompara(); }
  versioTer++;
  if (c === 'sol') { mapa.getSource('ter').setTiles([urlTer()]); }
  mapa.setLayoutProperty('terreny', 'visibility', c === 'sol' ? 'visible' : 'none');
  mapa.setPaintProperty('terreny', 'raster-opacity', 0.8);
  mapa.setLayoutProperty('neu', 'visibility', c === 'cap' && !compara ? 'visible' : 'none');   // amb una capa de dades, la neu s'amaga perquè no es barregin colors
  if (mapa.getLayer('gruix')) { mapa.setLayoutProperty('gruix', 'visibility', c === 'gruix' ? 'visible' : 'none'); }
  if (c === 'gruix') { demanaGruix(); }
  aplicaLlum();
  llegenda();
  if (c === 'sol' && mapa.getZoom() < 10) { mapa.easeTo({ zoom: 10.5, duration: reduit ? 0 : 800 }); }
}
document.querySelectorAll('input[name="n3-capa"]').forEach((r) => r.addEventListener('change', () => {
  if (!r.checked) { return; }
  E.capa = r.value; if (E.capa !== 'cap' && mou && mou.actiu() && mou.actiu().tipus === 'hivern') { mou.tanca(); }   // la neu en moviment no es veuria
  aplicaCapa(); desaURL();
}));
// ---------- Gruix de neu estimat ----------
// La mateixa imatge que el mapa «Gruix de neu» de la portada (gruix.js, funció imatge), estirada sobre el relleu: ara, o el dia
// de la setmana triada. Es calcula al navegador la primera vegada que es demana; d'una setmana a l'altra, un càlcul darrere l'altre.
const GX_JS = ['xema-mapa.js?v=40', 'gruix.js?v=43'];   // les versions, les mateixes que a index.html (prova_gruix.js)
const gx = { codi: null, fet: null, vol: null, ocupat: false, r: null, falla: false };
// Un dia es calcula un sol cop, per a la capa i per a la fitxa d'un punt: el valor que es llegeix és el del píxel que es pinta.
// Gruix.imatge només en pot fer un alhora (fan cua). El d'ara es refà als 10 minuts; dels altres dies se'n guarden dos
const gxDies = new Map();
let gxCua = Promise.resolve();
function calculaGruix(clau) {
  if (clau > new Date(Date.now() - 864e5).toISOString().slice(0, 10)) { clau = 'avui'; }   // un mapa d'avui mateix: el gruix d'ara
  const ja = gxDies.get(clau); if (ja && (clau !== 'avui' || Date.now() - ja.t < 6e5)) { return ja.p; }
  // El dia triat a la barra pinta la seva imatge o el mapa de la seva setmana (diesHivern): el gruix es retalla amb aquell mateix mapa
  const q = clau === 'avui' ? null : E.dates.find((x) => x.d === clau && !x.ara), foto = q && { fins: q.setmana || q.d, url: q.setmana ? null : q.url };
  const p = gxCua.then(codiGruix).then(() => window.Gruix.imatge({ mapa: E.actual.mapa, est: E.actual.est, petit: MOBIL, dia: clau === 'avui' ? null : clau, foto }));
  gxCua = p.catch(() => {}); gxDies.delete(clau); gxDies.set(clau, { t: Date.now(), p });
  p.catch(() => { if ((gxDies.get(clau) || {}).p === p) { gxDies.delete(clau); } });
  const vells = [...gxDies.keys()].filter((k) => k !== 'avui'); if (vells.length > 2) { gxDies.delete(vells[0]); }
  return p;
}
const posaScript = (u) => new Promise((ok, ko) => { const sc = document.createElement('script'); sc.src = u; sc.onload = ok; sc.onerror = ko; document.head.append(sc); });
let xemaCodi = null;   // xema-mapa.js, un sol cop: el fan servir el gruix estimat i els números de les estacions
const codiXema = () => xemaCodi || (xemaCodi = posaScript(GX_JS[0]).catch((e) => { xemaCodi = null; throw e; }));
const codiGruix = () => gx.codi || (gx.codi = codiXema().then(() => posaScript(GX_JS[1])).catch((e) => { gx.codi = null; throw e; }));
function posaGruix(r) {
  const l = r.limits, coordinates = [[l[0][1], l[1][0]], [l[1][1], l[1][0]], [l[1][1], l[0][0]], [l[0][1], l[0][0]]], url = r.cv.toDataURL();
  if (mapa.getSource('gruix')) { mapa.getSource('gruix').updateImage({ url, coordinates }); return; }
  mapa.addSource('gruix', { type: 'image', url, coordinates });
  mapa.addLayer({ id: 'gruix', type: 'raster', source: 'gruix', layout: { visibility: E.capa === 'gruix' ? 'visible' : 'none' }, paint: { 'raster-fade-duration': 0, 'raster-opacity': 0.85 } }, 'ombra');
}
function demanaGruix() {
  gx.vol = E.clau;
  if (gx.ocupat || !mapa || !mapa.getLayer('terreny')) { return; }
  if (gx.fet === gx.vol) { llegenda(); return; }
  const clau = gx.vol; gx.ocupat = true; gx.falla = false;
  if (mapa.getLayer('gruix')) { mapa.setPaintProperty('gruix', 'raster-opacity', 0.35); }   // el que es veu és d'un altre dia
  llegenda();
  calculaGruix(clau).then(async (r) => {
    if (!mapa.style || !mapa.style._loaded) { await new Promise((ok) => mapa.once('style.load', ok)); }
    posaGruix(r); gx.fet = clau; gx.r = r; mapa.setPaintProperty('gruix', 'raster-opacity', 0.85);
  }).catch((e) => {
    console.warn('gruix 3D', e); gx.fet = null; gx.r = null; gx.falla = true;
    if (mapa.getLayer('gruix')) { mapa.setPaintProperty('gruix', 'raster-opacity', 0); }
  }).then(() => {
    gx.ocupat = false;
    if (E.capa !== 'gruix') { return; }
    if (gx.vol !== clau) { demanaGruix(); } else { llegenda(); }
  });
}
function llegendaGruix(nota) {
  const el = $('n3-llegenda'), r = gx.r, bo = r && gx.fet === E.clau;
  nota.hidden = false;
  el.innerHTML = r ? '<span>cm</span><span><i style="background:none;box-shadow:inset 0 0 0 1px currentColor"></i>&lt;5</span>' + r.classes.map((c) => '<span><i style="background:' + c[1] + '"></i>' + c[0] + '</span>').join('') : '';
  const beta = ' <a class="beta" href="com-funciona.html#gruix-estimat" title="Estimació amb un error gran, no una mesura. Mira com es calcula.">BETA</a> ';
  nota.innerHTML = '<b>Gruix de neu estimat</b>' + beta + (gx.falla ? '<span>' + (E.clau < '2021-11-01' ? t('D\'un dia passat, només es calcula des del novembre del 2021.') : 'Ara no es pot calcular: falten lectures de les estacions.') + '</span>' : !bo ? '<span>S\'està calculant…</span>'
    : (E.clau === 'avui' ? '<span>Amb les lectures d\'ara de les estacions.</span>' : '<span>Gruix del migdia ' + (window.elDia ? window.elDia('del', dataCat(E.clau)) : 'del ' + dataCat(E.clau)) + ' ' + E.clau.slice(0, 4) + '.</span>') +
      ' <span>En un punt, l\'error mitjà és d\'uns ' + nf(r.error) + '\u00a0cm.</span> <span>On n\'hi hauria menys de 5\u00a0cm no s\'hi pinta res, encara que el satèl·lit hi vegi neu. Només es calcula al Pirineu català i a Andorra.</span> <span class="n3-allaus">No diu res del perill d\'allaus.</span>');
}
function refesNeu() {
  versioNeu++; gra.peces.clear(); if (compara) { compara.refes(); } const a = mou && mou.actiu(); if (a && a.refes) { a.refes(); return; }   // mentre l'hivern es mou, la capa que es veu
  if (mapa && mapa.getSource('neu')) { mapa.getSource('neu').setTiles([urlNeu(E.clau)]); }
}
function llegenda() {
  const q = (c) => '<i style="background:' + c + '"></i>';
  posaClau(E.capa !== 'cap' || E.mode === 'mapa');
  const nota = $('n3-capa-nota');
  $('n3-llegenda').classList.toggle('n3-llegenda-gx', E.capa === 'gruix');
  if (E.capa === 'gruix') { $('n3-llegenda').classList.remove('n3-llegenda-sol'); llegendaGruix(nota); return; }
  if (E.capa !== 'cap' && window.Terreny) {
    $('n3-llegenda').innerHTML = window.Terreny.llegenda(E.capa);
    $('n3-llegenda').classList.toggle('n3-llegenda-sol', E.capa === 'sol');
    nota.hidden = false;
    nota.innerHTML = '<b>Hores de sol el 21 de desembre</b> <span>El dia més curt de l\'any: sol directe en un dia serè, comptant les ombres de les muntanyes. A les obagues no hi toca gairebé mai i la neu hi aguanta setmanes més.</span>';
    return;
  }
  $('n3-llegenda').classList.remove('n3-llegenda-sol');
  nota.hidden = true;
  $('n3-llegenda').innerHTML = E.mode === 'mapa'
    ? '<span>' + q('#1d4ed8') + 'Neu</span><span>' + q('#93c5fd') + 'Clapes de neu</span>'
    : '<span>' + q('#f6f9ff') + 'Neu</span><span>' + q('#c7cfd4') + 'Clapes de neu</span>';
}

// ---------- El que hi ha a sobre del mapa (neu3d-escena.js) ----------
const panells = creaPanells(escena, (id) => { if (id === 'n3-p-ruta') { dibuixaPerfil(); } else if (id === 'n3-p-llum') { llum.dibuixa(); } else if (id === 'n3-dates') { barraActiva(); } });
vigilaBarra(escena); creaNotes(escena);
// Les accions sense panell tanquen «Més». Llum i Vista retornen el focus al botó visible.
const tancaAltres = () => { if (panells.obert() === 'n3-altres') { panells.tanca(true); } };
$('n3-cmp').addEventListener('change', tancaAltres);
$('n3-comparteix').addEventListener('click', tancaAltres);
function tornaAMes(e) {
  if (!PETIT.matches || !['n3-p-llum', 'n3-controls'].includes(panells.obert())) { return; }
  if ((e.type === 'keydown' && e.key === 'Escape') || (e.type === 'click' && e.target.closest('.n3-tanca'))) {
    setTimeout(() => { if (!panells.obert()) { $('n3-b-altres').focus({ preventScroll: true }); } });
  }
}
document.addEventListener('keydown', tornaAMes, true);
escena.addEventListener('click', tornaAMes, true);

// ---------- Mira els vessants / gira sola ----------
const RUMB = { S: 0, O: 90, N: 180, E: 270 };   // per veure els vessants que miren al sud, mires cap al nord
document.querySelectorAll('.v3d-mira button').forEach((b) => {
  b.textContent = LLETRES[b.dataset.c];
  b.addEventListener('click', () => { aturaGir(); if (mapa) { mapa.easeTo({ bearing: RUMB[b.dataset.c], pitch: Math.max(mapa.getPitch(), 55), duration: reduit ? 0 : 900 }); } });
});
function aturaGir() {
  if (mou && mou.actiu() && mou.actiu().tipus === 'vol') { mou.actiu().deixa(); }   // la càmera és de qui mou el mapa
  if (E.gira) { E.gira = null; desaURL(); }
  inclinat.p = null;
  $('n3-gira').setAttribute('aria-pressed', 'false');
}
$('n3-gira').addEventListener('click', () => {
  if (E.gira) { deixaDeGirar(); return; }
  aturaGir();   // si la ruta volava, la càmera ja no és seva
  $('n3-gira').setAttribute('aria-pressed', 'true');
  if (!mapa) { return; }
  // Trams de 90° d'una animació de MapLibre: qualsevol botó, tecla o gest l'atura, i la vigilància de fluïdesa la veu com un sol moviment. Movent la
  // càmera a cada fotograma, els botons no responien i, a tocar d'una paret, la inclinació s'anava perdent a cada volta
  const pitch = mapa.getPitch(), zoom = mapa.getZoom();
  const tram = () => {
    const fi = mapa.getBearing() + 90, meu = E.gira = { fi };
    mapa.easeTo({ bearing: fi, pitch, zoom, duration: 15000, easing: (x) => x, essential: true });
    mapa.once('moveend', () => {
      if (E.gira !== meu) { return; }
      if (Math.abs(((mapa.getBearing() - fi + 540) % 360) - 180) < 0.5) { tram(); } else { aturaGir(); }
    });
  };
  tram();
});
// Fora de la pantalla o amb la pestanya amagada, no es gasta bateria girant
function deixaDeGirar() { if (E.gira) { aturaGir(); mapa.stop(); } }
new IntersectionObserver((x) => { if (!x[x.length - 1].isIntersecting) { deixaDeGirar(); } }).observe(caixa);
document.addEventListener('visibilitychange', () => { if (document.hidden) { deixaDeGirar(); } });

// ---------- Vistes ----------
// Vol de càmera suau: s'allunya poc (curve baixa) perquè el relleu no s'hagi de tornar a carregar sencer pel camí,
// i la durada depèn de la distància (curta si és a prop, mai més de 3,5 s)
// El nom de sobre el mapa és el del lloc triat mentre encara es veu; si te n'allunyes, el de la regió on ets
let llocNom = null, tocNom = 0;
function posaNom(nom, lloc, regio) { tocNom++; llocNom = lloc || null; const h = $('n3-nom'); h.textContent = nom; if (regio) { const s = document.createElement('span'); s.textContent = regio; h.append(s); } }
// El cim o el refugi conegut que hi ha a tocar del centre: davant de l'Aneto, dir només «Aragó» no orientava
function conegut(p) {
  let mill = null, dm = 1500;
  EMBLEMES.concat(CIMS_VISTA.map((l) => [l.nom, l.lat, l.lon]), mapa.getZoom() >= 12.5 ? refugis : []).forEach((q) => { const d = distM(p, { lat: q[1], lon: q[2] }); if (d < dm) { dm = d; mill = q[0]; } });
  return mapa.getZoom() >= 11 ? mill : null;
}
async function revisaNom() {
  if (E.gira || E.vola || !llocNom) { return; }
  const c = mapa.getCenter(), ara = { lat: c.lat, lon: c.lng };
  const mitja = 40075016 * Math.cos(c.lat * Math.PI / 180) / (512 * Math.pow(2, mapa.getZoom())) * caixa.clientWidth / 2;   // metres del centre a la vora
  const lluny = mapa.getZoom() < Math.min(9.5, (llocNom.zm || 12.5) - 1.2);   // les vistes amples (tot un vessant) ja es trien des de lluny
  if (!lluny && distM(ara, llocNom) < (llocNom.prop != null ? 400 : Math.max(3000, mitja, llocNom.radi || 0)) && !llocNom.provisional) { return; }
  const toc = tocNom, reg = await regioDe(c.lat, c.lng), cat = !reg && await imatgeA(c.lat, c.lng).catch(() => null);
  if (toc === tocNom && !mapa.isMoving()) { const on = conegut(ara), regio = mapa.getZoom() < 9.5 ? tx('Pirineu') : reg ? tx(reg.R.nom) : cat ? tx('Pirineu català') : tx('Pirineu'); posaNom(on || regio, { lat: c.lat, lon: c.lng, prop: on ? 1500 : 0, provisional: !refugis.length }, on ? regio : ''); }
}
// La petició porta exactament l'URL de la capa vigent, amb la seva versió.
// No es modifica la vista ni es canvia la data durant el vol.
function anticipaNeu(lloc, parts) {
  const { lat, lon } = lloc;
  const p = parts.find(({ limits: l }) => lat >= l[0][0] && lat <= l[1][0] && lon >= l[0][1] && lon <= l[1][1]);
  if (p) { treballadors[0].w.postMessage({ tipus: 'anticipa', base: document.baseURI, url: p.url }); }
}
function vola(l, nom) {
  if (!l || !mapa) { return; }
  aturaGir();
  const zm = zoomVista(l) || (MOBIL ? 12.1 : 12.5), c = mapa.getCenter();
  const km = distM({ lat: c.lat, lon: c.lng }, l) / 1000;
  if (km > 2 && zm >= 12 && E.capa === 'cap' && !compara && !E.film && capes[E.clau]) {
    anticipaNeu(l, capes[E.clau].parts);
  }
  mapa.flyTo({ center: [l.lon, l.lat], zoom: zm, pitch: l.p || 62, bearing: l.b || 0, curve: 1.1,
    duration: reduit ? 0 : Math.round(Math.min(3500, 1400 + km * 25)), essential: true });
  posaNom(nom || l.nom, l);
}
// ---------- Cercador de llocs ----------
// Sense escriure res hi surten les vistes triades; escrivint, els cims, els refugis, les estacions d'esquí i els pobles (neu3d-escena.js)
const VISTES = [{ nom: tx('Tot el Pirineu'), titol: false, llocs: [{ nom: tx('Tot el Pirineu'), vista: TOT }] },
  { nom: tx('Zones'), llocs: LLOCS.map((l) => ({ nom: l.nom, vista: l })) },
  ...REGIONS.map((R) => ({ nom: tx(R.nom), llocs: R.llocs.map((l) => ({ nom: tx(l.nom), vista: l })) })),
  { nom: tx('Cims'), llocs: CIMS_VISTA.map((l) => ({ nom: l.nom, alt: l.alt, vista: l })) }];
// Els noms amb què també es busquen: el mapa en posa un de sol
const ALTRES_NOMS = { 'Mont Perdut': ['Monte Perdido', 'Mont Perdu', 'Punta Treserols'], Vignemale: ['Vinyamala', 'Comachibosa', 'Pique Longue'], 'Canigó': ['Canigou'], Aneto: ['Nethou'], Posets: ['Llardana'],
  "Pica d'Estats": ["Pique d'Estats"], 'Pic du Balaïtous': ['Balaitús'], 'Pic Perdiguère': ['Perdiguero', 'Perdiguer'], 'Mont-roig': ['Montroig'], "Montardo d'Aran": ['Montardo'], Comapedrosa: ['Coma Pedrosa'], Vielha: ['Viella'] };
let llestos; const llocsLlestos = new Promise((r) => { llestos = r; });   // quan ja hi ha els cims i els refugis
async function llocsCerca() {
  const [d, pobles, noms] = await Promise.all([carregaLlocs(), json('dades/camins/sortides.json').then((x) => x.llocs).catch(() => []), carregaNoms(), llocsLlestos]), l = [];
  const posa = (x) => { const a = ALTRES_NOMS[x.nom]; if (a) { x.alies = (x.alies || []).concat(a); } l.push(apunta(x)); return x; };
  cimsLlista.forEach((c, i) => { const nom = nomCim(c); posa({ nom, alies: nom === c[0] ? [] : [c[0]], lat: c[1], lon: c[2], alt: c[3], mena: 'cim', i, pes: (emblema(c) ? 26 : 0) + (c[3] || 0) / 300 }); });
  refugis.forEach((r) => posa({ nom: r[0], lat: r[1], lon: r[2], alt: r[3], mena: 'refugi', ref: r, pes: 16 }));
  Object.values((d && d.estacions) || {}).forEach((e) => posa({ nom: e.nom, lat: e.lat, lon: e.lon, mena: 'estacio', pes: 22 }));
  const estacio = (p) => l.some((x) => x.mena === 'estacio' && distM(x, p) < 5000), majuscula = (s) => s.replace(/^\p{Ll}/u, (m) => m.toUpperCase());
  pobles.forEach((p) => {   // d'aquí, les estacions d'esquí; els pobles, només si no hi ha la llista de noms
    const q = p[3] || {}, x = { nom: majuscula(p[0]), lat: p[1], lon: p[2], alt: Number(q.ele) || null };
    if (q.place && !noms.length) { posa({ ...x, mena: 'poble', pes: q.place === 'town' ? 24 : q.place === 'village' ? 12 : 3 }); } else if (q.landuse === 'winter_sports' && !estacio(x)) { posa({ ...x, alt: null, mena: 'estacio', pes: 18 }); }
  });
  // [tipus, el que val cada nivell]: un poble gran o un estany gran passen davant d'un collet amb el mateix nom
  const MENES = { p: ['poble', 24, 13, 7, 3], e: ['estany', 16, 10, 6, 3], c: ['coll', 16, 9, 5, 2], v: ['vall', 19, 11, 8, 5], l: ['paratge', 4, 4, 4, 4] };
  noms.forEach((x) => { const m = MENES[x[3]]; if (m) { posa({ nom: majuscula(nomLloc(x)), oficial: LANG === 'ca' && x[5] ? x[5] : '', alies: [x[0], x[5], ...(x[6] || [])].filter((n) => n && n !== nomLloc(x)), lat: x[1], lon: x[2], mena: m[0], pes: m[x[4]] }); } });
  // Una vista triada d'un cim li dona l'angle: hi surt un sol cop, amb la seva fitxa. Les altres (valls, massissos, regions) hi van pel seu compte
  VISTES.flatMap((g) => g.llocs).forEach((v) => {
    const n = apunta({ nom: v.nom }).c, cim = l.find((x) => x.i != null && (x.c === n || (v.alt && x.t.includes(' ' + n + ' '))) && distM(x, v.vista) < 4000) || (v.alt && l.find((x) => x.i != null && distM(x, v.vista) < 60));
    if (cim) { cim.b = v.vista.b; cim.p = v.vista.p; cim.pes += 14; } else { posa({ ...v, pes: 30 }); }
  });
  l.falta = !d || falten.size > 0;   // no s'ha pogut baixar tot: que un lloc no surti no vol dir que no hi sigui
  return l;
}
// D'on es mira un lloc que no té vista triada: des del costat on el terreny baixa més, perquè el cim es retalli i no hi hagi res al davant.
// A igualtat, amb el sol a l'esquena
async function cara(x) {
  const r = Math.PI / 180, B = [0, 45, 90, 135, 180, 225, 270, 315], D = [1200, 2400, 3600];
  const punts = B.flatMap((b) => D.map((d) => ({ lat: x.lat - d * Math.cos(b * r) / 111320, lon: x.lon - d * Math.sin(b * r) / (111320 * Math.cos(x.lat * r)) })));
  const p = await Promise.race([demanaPerfil(punts, 'avui'), new Promise((ok) => { setTimeout(ok, 900); })]).catch(() => null); if (!p) { return mapa.getBearing(); }
  const alt = B.map((b, i) => { const a = p.slice(i * D.length, (i + 1) * D.length).map((q) => q && q.alt).filter((v) => v != null); return (a.length ? a.reduce((m, v) => m + v, 0) / a.length : 9999) + 150 * Math.max(0, Math.cos((b - LLUM.az) * r)); });
  return B[alt.indexOf(Math.min(...alt))];
}
const VISTA_DE = { cim: [13.7, 64], refugi: [14.2, 62], estacio: [13, 60], poble: [13.6, 58], estany: [14, 60], coll: [13.8, 62], vall: [12.6, 60], coord: [13.8, 60] };   // zoom i inclinació
let anada = 0;
async function vesA(x) {
  const torn = ++anada; if (!mapa) { return; }
  if (PETIT.matches) { panells.tanca(); } else { panells.fitxa.tanca(); }
  if (x.vista) { vola(x.vista, x.vista === TOT ? tx('Pirineu català') : x.nom); return; }
  const v = VISTA_DE[x.mena] || VISTA_DE.coord, b = x.b != null ? x.b : await cara(x); if (torn !== anada) { return; }
  vola({ nom: x.nom, lat: x.lat, lon: x.lon, zm: v[0] - (MOBIL ? 0.5 : 0), p: x.p || v[1], b }, x.nom);
  // En arribar a un cim o a un refugi, la seva fitxa. Al mòbil taparia mig mapa: s'obre tocant-ne el nom
  if (MOBIL || (x.i == null && !x.ref)) { return; }
  const fitxa = () => obreCim({ properties: { i: x.i } }, x.ref);
  if (reduit) { fitxa(); return; }
  mapa.once('moveend', () => { const c = mapa.getCenter(); if (torn === anada && distM({ lat: c.lat, lon: c.lng }, x) < 60) { fitxa(); } });
}
// El poble més proper: per triar entre dos llocs que es diuen igual
const pobleDe = (x) => { let nom = '', d = 15000; (llocsNoms || []).forEach((p) => { if (p[3] === 'p' && p[4] < 3) { const q = distM(x, { lat: p[1], lon: p[2] }); if (q < d) { d = q; nom = nomLloc(p); } } }); return nom; };
creaCercador({ LANG, grups: VISTES, llocs: llocsCerca, tria: vesA, pobleDe, dins: (lat, lon) => !!mapa && mapa.getMaxBounds().contains([lon, lat]), nf: (x, d) => Number(x).toLocaleString(LOCAL, { maximumFractionDigits: d || 0, useGrouping: Math.abs(x) >= 1000 }) });

// ---------- Dates ----------
// Els dies d'un hivern (any = el de la tardor) amb una imatge de veritat, dels més vells als més nous: {d, url, setmana, vist, km2}.
// Mai un dia sense imatge. D'on surt el mapa de cada dia:
//   1. dades/timelapse/imatges.json té el de cada imatge clara, tal com és (des del novembre de 2026)
//   2. dels hiverns anteriors només hi ha els mapes setmanals, que ajunten l'última observació clara de cada punt. Se'n fa servir
//      un si l'última imatge de les dues setmanes és clara (90 % visible o més, com a la crònica) i la seva superfície nevada
//      no s'aparta de la d'aquella imatge més d'un 10 %, o d'un punt del terreny. Si no, aquell dia no surt
// Els km² són els de la sèrie (neu_est_ha), els mateixos que la portada dona per a aquell dia
const LOCAL = LANG === 'en' ? 'en-GB' : LANG === 'es' ? 'es-ES' : 'ca-ES';
const dataAny = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString(LOCAL, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const TOTA = "Tota l'àrea", CLARA = 90, FINESTRA = 14;
const anyHivern = (d) => Number(d.slice(0, 4)) - (Number(d.slice(5, 7)) < 8 ? 1 : 0);
const diesEntre = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
function diesHivern(any, idx, imatges, dies) {
  const serie = dies.filter((x) => anyHivern(x.data) === any && x.zones[TOTA] && x.zones[TOTA].neu_est_ha != null), out = [];
  const posa = (s, f, url, setmana) => out.push({ d: s.data, url, setmana, vist: f.vist, km2: s.zones[TOTA].neu_est_ha / 100 });
  imatges.forEach((e) => { const x = serie.find((q) => q.data === e.d); if (x && e.f && x.visible >= CLARA) { posa(x, e, e.f, null); } });
  let usat = '';
  (idx.temporades[any] || []).forEach((f) => {
    if (!f.f || f.ara || f.amaga) { return; }
    const x = serie.filter((q) => q.data <= f.d).pop();
    if (!x || diesEntre(x.data, f.d) >= FINESTRA || !(x.visible >= CLARA) || x.data <= usat || out.some((q) => q.d === x.data)) { return; }
    const z = x.zones[TOTA], punt = z.pct_nevat ? z.neu_est_ha / z.pct_nevat : 0;
    if (Math.abs(f.neu_ha - z.neu_obs_ha) > Math.max(0.1 * z.neu_obs_ha, punt)) { return; }
    usat = x.data; posa(x, f, f.hd || f.f, f.d);
  });
  return out.sort((a, b) => (a.d < b.d ? -1 : 1));
}
// L'última observació també es pot consultar quan és parcial, però només s'animen els dies clars.
const diesFilm = (dates) => dates.filter((d) => !d.ara || d.clara);
// L'hivern de l'última imatge es carrega en segon pla. Els altres, quan es trien.
const hiverns = {};   // any -> promesa de la llista de dies
const textos3D = {
  ca: ['Imatge parcial', 'visible', 'Trams de la ruta', 'Tots els trams', 'Tram', 'Trams separats. Els salts no es compten. Tria un tram per volar-hi.', 'Neu de l’última imatge', 'No s’ha pogut obrir el lector de rutes. Torna-ho a provar.'],
  es: ['Imagen parcial', 'visible', 'Tramos de la ruta', 'Todos los tramos', 'Tramo', 'Tramos separados. Los saltos no se cuentan. Elige un tramo para sobrevolarlo.', 'Nieve de la última imagen', 'No se ha podido abrir el lector de rutas. Vuelve a intentarlo.'],
  en: ['Partial image', 'visible', 'Route segments', 'All segments', 'Segment', 'Separate segments. Gaps are excluded. Select a segment to fly over it.', 'Snow from the latest image', 'Could not open the route reader. Try again.']
};
const [PARCIAL, VISIBLE, TRAMS, TOTS_TRAMS, TRAM, AVIS_TRAMS, NEU_IMATGE, ERROR_LECTOR] = textos3D[LANG] || textos3D.ca;
let seriePassat = null;
function baixaSerie() {
  return seriePassat || (seriePassat = new Promise((ok, ko) => {
    if (window.dadesNeu) { ok(); return; }
    const sc = document.createElement('script'); sc.src = 'dades-web.js?v=2'; sc.onload = ok; sc.onerror = ko; document.head.append(sc);
  }).then(() => window.dadesNeu.serie()).catch((e) => { seriePassat = null; throw e; }));
}
function carregaHivern(any) {
  return hiverns[any] || (hiverns[any] = baixaSerie().then((s) => diesHivern(any, capes._tl, [], s.dies).map(ambVersio)).catch((e) => { delete hiverns[any]; throw e; }));
}
const ambVersio = (x) => Object.assign(x, { url: x.url + '?v=' + (capes._tl.v || 1) });
function carregaDates() {
  return Promise.all([json('dades/timelapse/index.json'), json('dades/timelapse/imatges.json').catch(() => ({ imatges: [] })), json('dades/web/serie_ara.json')]).then(([idx, im, serie]) => {
    capes._tl = idx;
    const ult = serie.dies.length ? serie.dies[serie.dies.length - 1].data : null; if (!ult) { return []; }
    return diesHivern(anyHivern(ult), idx, im.imatges || [], serie.dies).map(ambVersio);
  }).catch(() => []);
}
// La neu de les altres regions (<regió>/dades, scripts/neu_regio.py): les mateixes peces i els mateixos mapes setmanals que la seva
// pàgina. Si d'alguna no es poden llegir, el mapa surt igual, sense la seva neu
// El que els núvols tapen o queda fora de la passada no es pinta: s'hi veu l'ortofoto. Com que sembla terreny sense neu, es diu sota la data
// A les altres regions, on una imatge anterior hi veia neu, s'hi pinta aquella (scripts/parcials_regio.py)
const MIN_TAPAT = 5;   // % de l'àrea
const txtNoVist = (omplert) => t(omplert ? 'Una part no es veu: s\'hi pinta la neu vista un altre dia' : 'Una part no es veu: núvols o fora de la imatge');
const pctTapat = (act) => (((act && act.zones) || {})['Tota l\'àrea'] || {}).pct_sense_dades || 0;
function noVist(d, curt) {   // curt: sense dir a quines regions
  const falten = d.ara
    ? [{ nom: 'Pirineu català', tapat: pctTapat(E.actual) }].concat(E.regions.map((g) => ({ nom: g.R.nom, tapat: g.tapat, omplert: g.omple.length > 0 }))).filter((x) => x.tapat >= MIN_TAPAT)
    : [{ nom: 'Pirineu català', vist: d.vist }].concat(E.regions.map((g) => ({ nom: g.R.nom, vist: ((g.setmanes[setmanaRegio(g, d)] || [])[0] || { vist: 0 }).vist }))).filter((x) => x.vist != null && (1 - x.vist) * 100 >= MIN_TAPAT);
  if (!falten.length) { return ''; }
  return '<span class="n3-novist">' + txtNoVist(falten.every((x) => x.omplert)) + (curt ? '' : '<span class="n3-novist-on"> (' + falten.map((x) => tx(x.nom)).join(', ') + ')</span>') + '</span>';
}
function carregaRegio(R) {
  const A = R.carpeta + '/';
  return json(A + 'dades/actual.json').then((act) => {
    // est: zones amb una imatge més nova que la de la regió, cadascuna amb el seu dia (scripts/parcials_regio.py)
    const est = act.est, m = (est && est.mapa) || act.mapa, v = '?v=' + encodeURIComponent(m.v || m.data);
    const dies = [...new Set([act.mapa.data, ...Object.values((est && est.zones) || {}).map((z) => z.data)])].sort();
    return { R, data: act.mapa.data, dies, zones: { ...act.zones, ...(est && est.zones) }, omple: m.capes.omple || [], tapat: pctTapat(act), fora: Object.keys(act.fora || {}).length > 0, foraColor: !!m.fora_color, limits: m.limits, parts: m.capes.neu_parts.map((p) => ({ url: A + p.fitxer + v, limits: p.limits })), ...setmanesDe(R) };
  }).then((g) => { perdudes.delete(R); return g; }, () => { perdudes.add(R); return null; });
}
// També serveix quan la regió arriba en un reintent després de l'històric.
const historics = new Map();
const setmanesDe = (R) => historics.get(R) || { setmanes: {}, idx: null };
let historicEnCurs;
function carregaHistoric() {
  const regions = REGIONS.map(async (R) => {
    const A = R.carpeta + '/', setmanes = {};
    const idx = await json(A + 'dades/timelapse/index.json').catch(() => null);
    Object.values((idx && idx.temporades) || {}).forEach((l) => l.forEach((f) => {
      if (f.f && !f.ara && !f.amaga) { setmanes[f.d] = [{ url: A + (f.hd || f.f) + '?v=' + (idx.v || 1), limits: idx.limits, vist: f.vist }]; }
    }));
    historics.set(R, { setmanes, idx });
  });
  return Promise.all([carregaDates(), ...regions]).then(([dates]) => dates);
}
function posaHistoric(dates) {
  E.regions.forEach((g) => Object.assign(g, setmanesDe(g.R)));
  E.dates = E.datesAra = dates.filter((x) => x.d < E.avuiData && anyHivern(x.d) === E.hivern).concat(E.ara);
  pintaHiverns(); pintaBarres();
}
const limitsRegio = {}, zonesR = (k) => limitsRegio[k] || (limitsRegio[k] = json(k + '/dades/zones.geojson').catch(() => { limitsRegio[k] = null; return null; }));
// Regió on cau el punt, o null (els límits de les zones només es baixen si es toca un cim del seu voltant)
async function regioDe(lat, lon) {
  for (const reg of E.regions) {
    const [[s, w], [n, e]] = reg.limits, k = reg.R.carpeta;
    if (lat < s || lat > n || lon < w || lon > e) { continue; }
    const g = await zonesR(k);
    const f = g && g.features.find((x) => dinsDe(x, lat, lon));
    if (f) { const z = reg.zones[f.properties.nom] || {}; return { ...reg, data: z.data || reg.data, tapat: z.pct_sense_dades == null ? reg.tapat : z.pct_sense_dades }; }
  }
  return null;
}
const dinsDe = (f, lat, lon) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).some((poli) => {
  let d = false; const r = poli[0];
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    if ((r[i][1] > lat) !== (r[j][1] > lat) && lon < (r[j][0] - r[i][0]) * (lat - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) { d = !d; }
  }
  return d;
});
// D'un cim o un refugi, on cau exactament, amb la mateixa regla que la fitxa d'un punt (Punt.info, punt.js): primer les zones del Pirineu català i
// després el contorn de cada regió. { reg: la regió o null, de: d'on ha de ser la neu, im: { data } o null si no és enlloc on es miri }
async function onCau(lat, lon) {
  const g = await zonesC(), z = g && g.features.find((f) => dinsDe(f, lat, lon)); if (!g) { throw new Error('zones'); }
  if (z) { const est = E.actual.est; return { reg: null, de: 'dades/', im: { data: est && est.zones && est.zones[z.properties.nom] ? est.zones[z.properties.nom].data || est.data : E.avuiData } }; }
  const f = (await json('dades/regions.geojson')).features.find((x) => x.properties.neu && dinsDe(x, lat, lon)); if (!f) { return { reg: null, de: 'dades/', im: null }; }
  const reg = E.regions.find((x) => x.R.carpeta + '/' === f.properties.href); if (!reg) { throw new Error(f.properties.href); }
  const zr = (await zonesR(reg.R.carpeta)), q = zr && zr.features.find((x) => dinsDe(x, lat, lon)), za = (q && reg.zones[q.properties.nom]) || {};
  return { reg: { ...reg, data: za.data || reg.data }, de: f.properties.href, im: { data: za.data || reg.data } };
}
// La cobertura de la zona i la de la sèrie general es calculen sobre àmbits diferents.
const notaVisibilitat = (v) => v >= CLARA ? '' : PARCIAL + (v != null ? ' · ' + nf(v, 1) + '\u00a0% ' + VISIBLE : '');
// La imatge que es veu en un punt: { data, tapat (% de la seva zona o regió que no es va veure) }, o null fora de totes les zones
let zonesCat = null;
const zonesC = () => zonesCat || (zonesCat = json('dades/zones.geojson').catch(() => { zonesCat = null; return null; }));
async function imatgeA(lat, lon) {
  const reg = await regioDe(lat, lon); if (reg) { return { data: reg.data, tapat: reg.tapat, nota: notaVisibilitat(100 - reg.tapat), omplert: reg.omple.length > 0 }; }
  const g = await zonesC();
  const z = g && g.features.find((f) => dinsDe(f, lat, lon)), est = E.actual.est; if (!g) { throw new Error('zones'); } if (!z) { return null; }
  const nova = est && est.zones && est.zones[z.properties.nom], deZona = nova || (E.actual.zones || {})[z.properties.nom];
  const tapat = deZona && deZona.pct_sense_dades;
  return { data: nova ? est.data : E.avuiData, tapat, nota: notaVisibilitat(tapat == null ? null : 100 - tapat) };
}
function pintaBarres() {
  $('n3-play').disabled = diesFilm(E.dates).length < 2;
  const cont = $('n3-barres'), max = Math.max(1, ...E.dates.map((d) => d.km2 || 0));
  cont.innerHTML = E.dates.map((d, i) => {
    const alt = d.km2 == null ? 0 : Math.max(3, d.km2 / max * 100);
    const act = d.ara ? E.clau === 'avui' : E.clau === d.d;
    const parcial = d.ara && !d.clara;
    return '<button type="button" class="n3-barra-d' + (act ? ' activa' : '') + (parcial ? ' parcial' : '') + '" data-i="' + i + '" aria-pressed="' + act + '"' + (parcial ? ' title="' + d.nota + '"' : '') + '>' +
      '<span class="n3-valor">' + (d.km2 == null ? '–' : nf(d.km2) + '\u00a0km²') + '</span>' +
      '<span class="n3-col"><i style="height:' + alt + '%"></i></span>' +
      '<span class="n3-dia">' + dataCat(d.d) + (parcial ? '<span class="n3-busca-viu"> · ' + d.nota + '</span>' : '') + '</span></button>';
  }).join('');
  cont.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
    const k = Number(b.dataset.i), a = mou && mou.actiu();
    if (a && a.tipus === 'hivern' && a.llista.includes(E.dates[k])) { a.ves(a.llista.indexOf(E.dates[k])); return; }
    (a ? a.tanca() : Promise.resolve()).then(() => triaData(E.dates[k]));
  }));
  barraActiva();
}
// Al mòbil no hi caben totes: el dia triat (d'entrada, l'últim) sempre a la vista, sense moure la pàgina
function barraActiva() {
  const cont = $('n3-barres'); if (punt) { punt.tanca(); }   // la fitxa oberta era d'un altre dia
  if (estacions) { estacions.posaDia(); }   // i els números, també
  // Mentre es compara, la barra de la data de la dreta: el mapa setmanal és el del dia de la barra o el més proper (posaData, neu3d-compara.js)
  const dif = (d) => Math.abs(diesEntre(d.setmana || d.d, compara.estat.b)), prop = compara && E.dates.slice().sort((a, b) => dif(a) - dif(b))[0];
  [...cont.children].forEach((b, i) => { const d = E.dates[i], act = !!d && (compara ? d === prop && dif(d) <= 7 : d.ara ? E.clau === 'avui' : E.clau === d.d); b.classList.toggle('activa', act); b.setAttribute('aria-pressed', act); });
  const a = cont.querySelector('.activa') || (E.dates.some((d) => d.ara) ? cont.lastElementChild : cont.firstElementChild);
  if (a && cont.scrollWidth > cont.clientWidth) {
    const rc = cont.getBoundingClientRect(), ra = a.getBoundingClientRect();
    if (ra.right > rc.right) { cont.scrollLeft += ra.right - rc.right + 8; } else if (ra.left < rc.left) { cont.scrollLeft -= rc.left - ra.left + 8; }
  }
}
// La data de cada regió quan no són totes del mateix dia: una línia per dia. Si ho són, res
function datesRegions() {
  const est = E.actual && E.actual.est;   // est: zones amb una imatge més nova, que només cobreix l'est (scripts/est.py)
  const llista = est ? [{ nom: 'Resta del Pirineu català', data: E.avuiData }, { nom: 'Est del Pirineu català', data: est.data }] : [{ nom: TOT.nom, data: E.avuiData }], per = {};
  // D'una regió amb zones de dies diferents, cada zona surt pel seu nom: amb el de la regió semblaria que tota és del dia més vell
  E.regions.forEach((g) => { const z = Object.keys(g.zones).filter((n) => n !== TOTA); llista.push(...(z.some((n) => g.zones[n].data) ? z.map((n) => ({ nom: n, data: g.zones[n].data || g.data })) : [{ nom: g.R.nom, data: g.data }])); });
  llista.forEach((x) => { (per[x.data] = per[x.data] || []).push(tx(x.nom)); });
  const dies = Object.keys(per).sort();
  return dies.length < 2 ? '' : dies.map((d) => '<span class="n3-data-r"><b>' + dataCat(d) + '</b> · ' + per[d].join(', ') + '</span>').join('');
}
// Quin mapa setmanal d'una altra regió es pinta amb el dia d: el mateix que al Pirineu català, si el seu també ho és. Si no, l'últim que no
// passa d'aquell dia (una setmana com a molt): un de posterior hi posaria neu que encara no havia caigut. Només si no n'hi ha cap, el de després
function setmanaRegio(g, d) {
  const fins = d.setmana || d.d, l = Object.keys(g.setmanes).filter((x) => Math.abs(diesEntre(fins, x)) <= 7).sort();
  return l.filter((x) => x <= fins).pop() || l[0] || null;
}
// D'on surt la neu d'un dia passat. Gairebé sempre és un mapa setmanal, que arriba fins uns dies després de la imatge clara: s'ha de dir fins quan
function fontDia(d) {
  const fins = (x) => (window.elDia ? window.elDia('al', dataCat(x)) : 'al ' + dataCat(x)), m = E.regions.map((g) => setmanaRegio(g, d)).filter(Boolean).sort().pop();
  return d.setmanal ? 'mapa setmanal de dies clars (~150\u00a0m)' : d.setmana ? 'mapa setmanal fins ' + fins(d.setmana) + ' (~70\u00a0m)'
    : 'Sentinel-2 (~70\u00a0m)' + (m ? '; a les altres regions, mapa setmanal fins ' + fins(m) : '');
}
function posaDia(d) {
  const clau = d.ara ? 'avui' : d.d;
  if (!capes[clau]) {
    capes[clau] = { parts: [{ url: d.url, limits: capes._tl.limits }].concat(...E.regions.map((g) => g.setmanes[setmanaRegio(g, d)] || [])), suau: true };
    enviaCapa(clau);
  }
  return clau;
}
// Si encara es calcula algun tros de la neu d'aquesta data
function neuPendent(clau, tot) { const u = 'neu://' + clau + '/', es = (q) => q.url && q.url.startsWith(u) && !q.anullada && (tot || !q.gra); return treballadors.some((T) => T.cua.some(es)) || [...pendents.values()].some(es); }   // tot: també la que ja es veu i només espera el gra
function oblida(clau) { if (clau !== 'avui' && capes[clau]) { delete capes[clau]; avisaTots({ tipus: 'oblida', clau }); } }
// El rètol de l'última imatge. Cada regió pot tenir la seva data: de prop es diu la del lloc que mires, i la resta surt en tocar «Dates per
// regió» (tota la llista tapava els cims del fons, i al mòbil un terç del mapa). De lluny es veuen totes alhora: surt de quin dia a quin dia
const ZOOM_TOTES = 10.2, rotul = { lloc: null, obert: false, torn: 0, espera: null };
function rotulAra() {
  if (rotul.espera && $('n3-data').innerHTML === rotul.espera) { return; }   // la neu nova encara no hi és tota: ho escriurà esperaRetol
  if (rotul.lloc && rotul.lloc.fora) { $('n3-data').innerHTML = '<b>' + CT.fora + '</b>'; avisLloc(null); return; }
  const llista = datesRegions(), l = rotul.lloc, obert = !!llista && rotul.obert, dies = [E.avuiData, E.actual.est && E.actual.est.data, ...E.regions.flatMap((g) => g.dies)].filter(Boolean).sort();
  const data = l ? l.data : dies[0], reserva = !!window.imatgeReserva && data === window.imatgeReserva, quan = l || !llista ? dataCat(data) : interval(dies[0], dies.at(-1));
  const parcial = l ? l.nota : E.ara.nota;
  $('n3-data').innerHTML = '<b>' + (reserva ? 'Càlcul de reserva' : parcial || (window.quanImatge && data && !window.quanImatge(data).avui ? 'Última imatge clara' : 'Avui')) + '</b><span class="n3-sep"> · </span><b class="n3-data-lloc">' + quan + '</b>' + (obert ? '<span class="n3-data-r">Sentinel-2, 20\u00a0m</span>' : l || !llista ? '<span class="n3-data-font"> · Sentinel-2</span>' : '') +
    (obert ? llista + noVist(E.ara) : !llista ? noVist(E.ara) : !l ? noVist(E.ara, true) : l.tapat >= MIN_TAPAT ? '<span class="n3-novist">' + txtNoVist(l.omplert) + '</span>' : '');
  const b = $('n3-data-mes'); b.hidden = !llista; b.setAttribute('aria-expanded', obert);
  avisLloc(llista ? l : null);
}
// L'avís «Dada del…» (sota el mapa, perquè no el mogui quan surt o se'n va) és el del lloc que es mira: a l'est o a la Jacetània deia el
// dia de la imatge sencera. De lluny, o amb tot del mateix dia, el de sempre (comu.js, que també llegeix dataVista i zonaAvis)
function avisLloc(l) {
  const a = E.actual, est = a.est; window.dataVista = l ? l.data : undefined; window.zonaAvis = !!l && (!!est || l.data !== a.data);
  document.querySelectorAll('[data-avis-dada]').forEach((el) => window.avisDada(el, l ? l.data : a.data, window.zonaAvis ? 'zona' : est && est.data));
}
// «15–25 des.», o «28 des. – 3 gen.» si són de mesos diferents
function interval(a, b) { const x = dataCat(a), y = dataCat(b), m = x.slice(x.indexOf(' ')); return a === b ? x : y.endsWith(m) ? x.slice(0, -m.length) + '–' + y : x + ' – ' + y; }
// p: el punt de la ruta on és el vol. Sense, hi quedava la data del lloc que es mirava abans d'enlairar-se, que pot ser una altra
async function revisaRotul(e, p) {
  if (!mapa || E.clau !== 'avui' || E.film || (E.vola && !p)) { return; }   // l'hivern en moviment hi escriu la seva
  const torn = ++rotul.torn, c = p ? { lat: p.lat, lng: p.lon } : mapa.getCenter(), l = !p && mapa.getZoom() < ZOOM_TOTES ? null : await imatgeA(c.lat, c.lng).then((x) => x || (perdudes.size ? null : { fora: true })).catch(() => null);   // si falta una regió, no se sap si és fora
  if (torn !== rotul.torn || E.clau !== 'avui' || E.film || (E.vola && !p) || (l && l.data) === (rotul.lloc && rotul.lloc.data) && (l && l.tapat) === (rotul.lloc && rotul.lloc.tapat) && (l && l.omplert) === (rotul.lloc && rotul.lloc.omplert)) { return; }
  rotul.lloc = l; rotulAra();
}
$('n3-data-mes').addEventListener('click', () => { rotul.obert = !rotul.obert; rotulAra(); });
let datesMirades = [], tornRetol = 0;
// L'adreça de la font ha de ser sempre la del dia que diu el rètol: tesselaNeuAra i senseGra s'hi refien
function posaFontNeu() {
  const f = mapa && mapa.getSource('neu'), u = urlNeu(E.clau); if (!f) { return false; }   // si l'estil encara no hi és, es posa quan arriba (creaMapa)
  const nova = f.serialize().tiles[0] !== u; if (nova) { f.setTiles([u]); }   // tornar-hi a posar la mateixa feia calcular dos cops tota la neu
  revisaPosant(); return nova;
}
// Fins que la neu del dia triat no és sencera es continua veient la d'abans, i la data ho ha de dir (com treu(), a neu3d-moviment.js).
// Mentrestant rotulAra no hi toca: en saber de quin dia és la imatge del lloc (revisaRotul), el rètol s'avançava a la neu
async function esperaRetol(clau, vell, passat) {
  const torn = ++tornRetol, dada = $('n3-data'), nou = dada.innerHTML, nouPassat = dada.classList.contains('passat'), t0 = performance.now(), fa = () => performance.now() - t0;
  dada.innerHTML = vell; dada.classList.toggle('passat', passat); const posat = rotul.espera = dada.innerHTML;
  while (torn === tornRetol && fa() < 20000 && (fa() < 150 || neuPendent(clau) || !mapa.isSourceLoaded('neu'))) { await new Promise((ok) => setTimeout(ok, 80)); }
  if (torn !== tornRetol) { return; }
  rotul.espera = null; if (dada.innerHTML === posat) { dada.innerHTML = nou; dada.classList.toggle('passat', nouPassat); if (E.clau === 'avui') { rotulAra(); } }
}
function triaData(d) {
  if (!d) { return Promise.resolve(); }
  if (compara) { compara.posaData('b', d.setmana || d.d); return Promise.resolve(); }   // mentre es compara, tocar una barra canvia la data de la dreta
  const dada = $('n3-data'), vell = dada.innerHTML, passat = dada.classList.contains('passat'), clau = posaDia(d); let nova = false;
  E.clau = clau; E.setmanal = d.setmanal ? clau : null; oblidaNeu();
  // Les tres últimes dates es guarden, per anar i tornar de pressa; les altres es deixen anar (uns 9 MB cadascuna i a cada treballador)
  datesMirades = datesMirades.filter((c) => c !== clau).concat(clau); while (datesMirades.length > 3) { oblida(datesMirades.shift()); }
  nova = posaFontNeu();
  if (d.ara) { rotulAra(); revisaRotul(); } else {
    $('n3-data').innerHTML = '<b translate="no">' + dataAny(d.d) + '</b><span class="n3-data-r">' + fontDia(d) + '</span>' + noVist(d); $('n3-data-mes').hidden = true;
  }
  $('n3-data').classList.toggle('passat', !d.ara);
  if (nova && !E.film && !E.vola && E.capa === 'cap') { esperaRetol(clau, vell, passat); }
  if (E.capa === 'gruix') { demanaGruix(); }
  barraActiva(); desaURL();
  return ruta && ruta.clau !== clau ? carregaRuta(ruta.traca, true, ruta.tram) : Promise.resolve();   // la neu sota la ruta, del dia triat
}
// ---------- Compara dues dates amb una cortina (neu3d-compara.js, es carrega quan es demana) ----------
let compara = null, comparaVol = 0, comparaFent = null, comparaEnllac = null;   // comparaFent: la que s'està obrint; comparaEnllac: les dates de l'enllaç, mentre es baixen
async function obreCompara(inici) {
  const casella = $('n3-cmp'), torn = ++comparaVol; comparaEnllac = inici ? { a: inici.a, b: inici.b, p: Math.round((inici.p != null ? inici.p : 0.5) * 100) } : null;
  const abans = E.clau; casella.checked = true; if (mou) { await mou.tanca(); if (torn !== comparaVol) { return; } } aturaGir();
  if (E.capa !== 'cap') { const q = document.querySelector('input[name="n3-capa"][value="cap"]'); q.checked = true; E.capa = 'cap'; aplicaCapa(); }
  let nova = null;
  try {
    const m = await import('./neu3d-compara.js?v=9');
    await historicEnCurs; await comparaFent; if (torn !== comparaVol) { return; }   // s'ha tancat mentre es baixava; una d'abans que encara s'obria ha de plegar primer
    if (mapa.getLayer('orto-prop')) { posaFotoPirineu(); }   // la cortina copia les capes que hi ha en obrir-se: amb un enllaç, aquesta encara no hi seria
    // Si miraves una setmana passada, és la de l'esquerra; a la dreta, l'última
    comparaFent = m.creaCompara({ mapa, caixa, E, capes, enviaCapa, oblida: (clau) => avisaTots({ tipus: 'oblida', clau }), urlNeu, pendents: neuPendent, incompletes, viu: () => torn === comparaVol, lleuger: (si) => posaNivell(si ? fluid.nivell : 0), detall: detallCompara, LANG, MOBIL, reduit,
      dataL, nfL, nota: $('n3-cmp-nota'), canvia: (data) => { if (data) { oblidaNeu(); barraActiva(); } desaURL(); }, minVist: 0.9 }, inici || { a: abans === 'avui' ? null : abans }).catch((e) => { console.warn('compara 3D', e); return null; });
    nova = await comparaFent;
  } catch (e) { console.warn('compara 3D', e); if (torn !== comparaVol) { return; } }
  if (nova === false || torn !== comparaVol) { return; }   // s'ha tancat mentre es baixava la neu
  comparaEnllac = null;
  if (!nova) { casella.checked = false; $('n3-cmp-nota').textContent = tx('Ara no es poden comparar dues dates.'); $('n3-cmp-nota').hidden = false; setTimeout(() => { if (!compara) { $('n3-cmp-nota').hidden = true; } }, 9000); return; }
  compara = nova; barraActiva(); desaURL();
}
function tancaCompara() {
  comparaVol++; comparaEnllac = null; $('n3-cmp').checked = false;
  if (!compara) { return; }
  const c = compara; compara = null; c.tanca(); barraActiva(); desaURL();
}
// Tancar-la quan la neu del mapa de sempre ja torna a ser-hi
async function treuCompara() {
  const k = compara, casella = $('n3-cmp'); if (k && !mapa.style) { casella.checked = true; return; }   // «Recuperant el mapa…»: encara no hi ha res per tancar
  casella.checked = false;
  if (k) { await k.abansDeTancar(() => !casella.checked); if (compara !== k) { return; } if (casella.checked) { k.segueix(); return; } }   // l'han tornat a marcar: es queda
  tancaCompara();
}
$('n3-cmp').addEventListener('change', (e) => { if (!e.target.checked) { treuCompara(); } else if (compara) { /* encara no s'havia tancat: treuCompara la deixa oberta */ } else if (mapa && mapa.getLayer('cims')) { obreCompara(); } else { e.target.checked = false; } });
// ---------- L'hivern en moviment i el vol sobre la ruta (neu3d-moviment.js) ----------
let mou = null, demanantMou = null;
function moviment() {
  return demanantMou || (demanantMou = import(new URL('neu3d-moviment.js?v=16', import.meta.url).href).then((M) => {
    mou = M.crea({ E, caixa: escena, reduit, MOBIL, LANG, ml, nf: nfMou, COL_NEU, mapa: () => mapa, ruta: () => ruta, urlNeu, posaDia, oblida, oblidaNeu, noVist, fontDia, incompletes, aturaDetall, demanaDetall, demanaPerfil, desaURL, dataDe: (p) => revisaRotul(null, p), barraActiva, datesRegions,
      dataAny, mes: (d) => new Date(d + 'T12:00:00Z').toLocaleDateString(LOCAL, { month: 'short', timeZone: 'UTC' }).replace(/^(de |d['’])/, '').replace(/\.$/, ''),
      pendents: neuPendent, llumFilm, pintaLlum, rotulLlum,
      triaAra: () => triaData(E.ara), rutaAra: () => (E.clau === 'avui' ? Promise.resolve() : triaData(E.ara)),
      nomesNeu: () => { aturaGir(); if (E.capa !== 'cap') { E.capa = 'cap'; document.querySelector('input[name="n3-capa"][value="cap"]').checked = true; aplicaCapa(); } },
      gruixRuta: (m) => codiGruix().then(() => window.Gruix.ruta(E.avuiData, m.map((p) => ({ lat: p.lat, lon: p.lon, alt: p.neu === 'fora' ? null : p.alt, neu: p.neu === 'nuvol' || p.neu === 'passada' ? null : p.neu === 'sense' ? 0 : 1 })), E.actual.est)),
      zones: zonesDe });
    return mou;
  }).catch((e) => { demanantMou = null; throw e; }));
}
const nfMou = (x, d) => Number(x).toLocaleString(LOCAL, { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0, useGrouping: Math.abs(x) >= 1000 });
// A quins punts el mapa de gruix en pinta (1-7 el Pirineu català, 8-14 Andorra): el canal blau del seu relleu
async function zonesDe(punts) {
  const [b, h] = await Promise.all([fetch('dades/gruix/relleu_1000.webp?v=7').then((r) => { if (!r.ok) { throw new Error(r.status); } return r.blob(); }), json('dades/cota/hipsometria.json')]);
  const im = await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
  const cx = c.getContext('2d', { willReadFrequently: true }); cx.drawImage(im, 0, 0);
  const px = cx.getImageData(0, 0, c.width, c.height).data, l = h.limits, y1 = mercY(l[1][0]), y0 = mercY(l[0][0]);
  return punts.map((p) => { const x = Math.floor((p.lon - l[0][1]) / (l[1][1] - l[0][1]) * c.width), y = Math.floor((y1 - mercY(p.lat)) / (y1 - y0) * c.height); return x >= 0 && y >= 0 && x < c.width && y < c.height ? px[(y * c.width + x) * 4 + 2] : 0; });
}
const obreMou = (b, fes) => { if (!mapa || b.getAttribute('aria-busy')) { return; } panells.tanca(); if (punt) { punt.tanca(); } aturaGir(); b.setAttribute('aria-busy', 'true'); treuCompara().then(moviment).then((M) => { tancaCompara(); return fes(M); }).catch((e) => { console.warn('moviment 3D', e); if (mou) { mou.tanca(); } }).then(() => b.removeAttribute('aria-busy')); };
$('n3-play').addEventListener('click', () => { const dies = diesFilm(E.dates); if (dies.length > 1) { obreMou($('n3-play'), (M) => M.hivern(dies, $('n3-play'))); } });
$('n3-vola').addEventListener('click', () => obreMou($('n3-vola'), (M) => M.vol($('n3-vola'))));
// Tria d'hivern: canvia les barres; el mapa no canvia fins que no se'n tria un dia o es reprodueix
function pintaHiverns() {
  const ara = anyHivern(E.ara.d), anys = Object.keys(capes._tl ? capes._tl.temporades : {}).map(Number).filter((a) => a < ara).concat(ara).sort((a, b) => b - a);
  $('n3-hivern').innerHTML = anys.map((a) => '<option value="' + a + '">' + a + '-' + String(a + 1).slice(2) + '</option>').join('');
  $('n3-hivern').value = E.hivern;
}
async function triaHivern(any) {
  const s = $('n3-hivern'), b = $('n3-barres'); s.value = any; b.setAttribute('aria-busy', 'true');
  let l; try { l = any === anyHivern(E.ara.d) ? E.datesAra : await carregaHivern(any); } catch (e) { l = null; }
  if (Number(s.value) !== any) { return; }   // mentrestant se n'ha triat un altre
  if (!l) { b.removeAttribute('aria-busy'); s.value = E.hivern; return; }
  if (mou && E.hivern !== any) { await mou.tanca(); if (Number(s.value) !== any) { return; } }
  b.removeAttribute('aria-busy');
  E.hivern = any; E.dates = l; pintaBarres();
}
$('n3-hivern').addEventListener('change', (e) => triaHivern(Number(e.target.value)));
// Un dia d'un enllaç (#d=): el de la llista del seu hivern o, si és un diumenge dels enllaços vells, el seu mapa setmanal
async function obreDia(d) {
  const any = anyHivern(d); if (any !== E.hivern && capes._tl && capes._tl.temporades[any]) { await triaHivern(any); }
  let x = E.dates.find((q) => q.d === d && !q.ara);
  if (!x && capes._tl) { const f = (capes._tl.temporades[any] || []).find((q) => q.d === d && q.f && !q.ara && !q.amaga); if (f) { x = ambVersio({ d, url: f.f, setmana: d, setmanal: true, vist: f.vist }); } }
  if (x) { triaData(x); } else {
    const p = document.createElement('p'); p.className = 'n3-falta n3-sensedia'; p.setAttribute('role', 'status'); p.textContent = dataAny(d) + ': ' + t(capes._tl ? 'no hi ha cap imatge d\'aquest dia i es veu l\'última.' : 'ara no s\'ha pogut carregar la imatge d\'aquest dia i es veu l\'última.');
    escena.querySelector('.n3-sobre').append(p); const c = $('n3-carrega'), treu = () => setTimeout(() => p.remove(), 12000); if (c.hidden) { treu(); } else { new MutationObserver((l, o) => { if (c.hidden) { o.disconnect(); treu(); } }).observe(c, { attributes: true, attributeFilter: ['hidden'] }); }
  }
}

// ---------- Enllaç per compartir ----------
function desaURL(ara) {
  if (!mapa || (ara !== true && (E.gira || E.vola))) { return; }   // girant o volant, cada fotograma és un moviment, i Safari només deixa canviar l'enllaç 100 cops cada 10 s
  // Amb un full obert no es toca: en tancar-lo es torna a l'entrada d'abans i, si l'enllaç fos un altre, el mapa hi saltaria
  if (history.state && history.state.fa && (document.documentElement.classList.contains('fa-obert') || panells.obert())) { return; }
  const c = mapa.getCenter();
  let hs = '#ll=' + c.lat.toFixed(4) + ',' + c.lng.toFixed(4) + '&zm=' + mapa.getZoom().toFixed(2) + '&b=' + Math.round(mapa.getBearing()) + '&p=' + Math.round(mapa.getPitch());
  if (E.clau !== 'avui') { hs += '&d=' + E.clau; }
  if (E.fons !== 'orto') { hs += '&f=' + E.fons; }   // per defecte, l'ortofoto de l'ICGC
  if (E.capa !== 'cap') { hs += '&c=' + E.capa; }
  const k = compara ? compara.estat : comparaEnllac; if (k) { hs += '&cmp=' + k.a + ',' + k.b + ',' + k.p; }
  try { history.replaceState(null, '', hs); } catch (e) { /* massa canvis seguits: es desa al pròxim moviment */ }
}
window.addEventListener('popstate', () => setTimeout(desaURL, 0));
$('n3-comparteix').addEventListener('click', () => {
  desaURL(true);
  const b = $('n3-comparteix').querySelector('span'), url = location.href;
  const fet = () => { b.textContent = 'Enllaç copiat ✓'; setTimeout(() => { b.textContent = 'Comparteix'; }, 2000); };
  if (navigator.share && PETIT.matches) { navigator.share({ title: document.title, url }).catch(() => {}); return; }
  const no = () => { b.textContent = t('No s\'ha pogut copiar'); setTimeout(() => { b.textContent = 'Comparteix'; }, 3000); };
  if (navigator.clipboard) { navigator.clipboard.writeText(url).then(fet, no); } else { no(); }
});
function llegeixURL() {
  const p = {}; location.hash.slice(1).split('&').forEach((kv) => { const i = kv.indexOf('='); if (i > 0) { try { p[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1)); } catch (e) { /* enllaç tallat */ } } });
  const out = { zm: MOBIL ? 11.8 : 12.2, b: 0, p: 62 };
  if (p.ll) { const a = p.ll.split(',').map(Number); if (a.length === 2 && /\d.*,.*\d/.test(p.ll) && a.every(isFinite) && Math.abs(a[0]) <= 85 && Math.abs(a[1]) <= 180) { out.lat = a[0]; out.lon = a[1]; } }
  if (p.z) {
    const l = LLOCS.concat(LLOCS_REGIONS).find((x) => x.zona === p.z);
    if (l) { out.lat = l.lat; out.lon = l.lon; out.nom = tx(l.nom); out.b = l.b || 0; if (l.zm) { out.zm = zoomVista(l); } if (l.p) { out.p = l.p; } } else { out.lat = TOT.lat; out.lon = TOT.lon; out.zm = zoomVista(TOT); out.p = TOT.p; out.nom = tx('Pirineu català'); }   // tot el Pirineu
  }
  if (p.zm && isFinite(p.zm)) { out.zm = Number(p.zm); }
  if (p.b && isFinite(p.b)) { out.b = Number(p.b); }
  if (p.p && isFinite(p.p)) { out.p = Number(p.p); }
  if (p.d && /^\d{4}-\d\d-\d\d$/.test(p.d)) { out.clau = p.d; }
  if (p.f === 'orto' || p.f === 'topo' || p.f === 'relleu') { out.fons = p.f; }
  if (p.c === 'sol' || p.c === 'gruix') { out.capa = p.c; }
  const k = /^(\d{4}-\d\d-\d\d),(\d{4}-\d\d-\d\d)(?:,(\d{1,3}))?$/.exec(p.cmp || '');
  if (k) { out.cmp = { a: k[1], b: k[2], p: k[3] ? Math.min(95, Math.max(5, Number(k[3]))) / 100 : undefined }; }
  if (out.lat != null && !out.nom) { const l = LLOCS.concat(LLOCS_REGIONS, CIMS_VISTA).find((x) => Math.abs(x.lat - out.lat) < 2e-3 && Math.abs(x.lon - out.lon) < 2e-3); if (l) { out.nom = l.nom; } }
  return out;
}


// ---------- Ruta GPX ----------
// La traça es llegeix al navegador (no s'envia enlloc). Mostres cada 25 m amb el mateix criteri que «Planifica la sortida».
const PAS_RUTA = 25;
const COL_NEU = { neu: '#1d4ed8', clapes: '#93c5fd', sense: '#b08560', nuvol: '#f4d561', fora: '#8a94a6' };
let ruta = null;
const TR_RUTA = {
  es: { 'El fitxer no és un GPX vàlid.': 'El archivo no es un GPX válido.', 'No hi he trobat cap traça (calen almenys dos punts).': 'No he encontrado ningún track (hacen falta al menos dos puntos).',
    'Analitzant la ruta…': 'Analizando la ruta…', 'La ruta és massa llarga (més de 100\u00a0km).': 'La ruta es demasiado larga (más de 100\u00a0km).', 'No s\'ha pogut analitzar la ruta.': 'No se ha podido analizar la ruta.',
    'La teva ruta': 'Tu ruta', 'Distància': 'Distancia', 'Desnivell positiu': 'Desnivel positivo', 'Altitud màxima': 'Altitud máxima', 'Per neu': 'Por nieve',
    'Terreny de 30° o més': 'Terreno de 30° o más', 'cap tram': 'ningún tramo', 'no se sap': 'no se sabe', 'sense dades de': 'sin datos de', 'no hi ha cap imatge d\'aquest dia i es veu l\'última.': 'no hay ninguna imagen de este día y se ve la última.', 'ara no s\'ha pogut carregar la imatge d\'aquest dia i es veu l\'última.': 'ahora no se ha podido cargar la imagen de este día y se ve la última.', 'del que es veu': 'de lo que se ve', 'no es veu': 'no se ve', 'amb neu': 'con nieve', 'Neu de l\'última imatge clara': 'Nieve de la última imagen despejada', 'Neu del mapa setmanal del': 'Nieve del mapa semanal del', 'Neu del mapa setmanal fins al': 'Nieve del mapa semanal hasta el', 'Neu de la imatge del': 'Nieve de la imagen del',
    'fins a': 'hasta', 'La webcam no respon ara mateix.': 'La webcam no responde ahora mismo.', neu: 'nieve', clapes: 'manchas', 'sense neu': 'sin nieve', 'núvol': 'nube', 'fora de l\'àrea': 'fuera del área', 'Recuperant el mapa…': 'Recuperando el mapa…', 'Posant-hi la neu…': 'Añadiendo la nieve…',
    'El mapa 3D tarda més del normal: el servidor del relleu o del mapa de fons va lent.': 'El mapa 3D tarda más de lo normal: el servidor del relieve o del mapa de fondo va lento.', 'Mostra\'l igualment': 'Muéstralo igualmente', 'Torna-ho a provar': 'Vuelve a probar',
    'Falta part de la neu: no s\'ha pogut carregar': 'Falta parte de la nieve: no se ha podido cargar', 'No s\'ha pogut copiar': 'No se ha podido copiar', 'D\'un dia passat, només es calcula des del novembre del 2021.': 'De un día pasado, solo se calcula desde noviembre de 2021.', 'Una part no es veu: núvols o fora de la imatge': 'Una parte no se ve: nubes o fuera de la imagen', 'Una part no es veu: s\'hi pinta la neu vista un altre dia': 'Una parte no se ve: se pinta la nieve vista otro día', 'la imatge no hi arriba': 'la imagen no llega', 'Fora de l\'àmbit o de la imatge': 'Fuera del ámbito o de la imagen' },
  en: { 'El fitxer no és un GPX vàlid.': 'The file is not a valid GPX.', 'No hi he trobat cap traça (calen almenys dos punts).': 'No track found (at least two points are needed).',
    'Analitzant la ruta…': 'Analysing the route…', 'La ruta és massa llarga (més de 100\u00a0km).': 'The route is too long (over 100\u00a0km).', 'No s\'ha pogut analitzar la ruta.': 'The route could not be analysed.',
    'La teva ruta': 'Your route', 'Distància': 'Distance', 'Desnivell positiu': 'Elevation gain', 'Altitud màxima': 'Highest point', 'Per neu': 'On snow',
    'Terreny de 30° o més': 'Terrain of 30° or more', 'cap tram': 'none', 'no se sap': 'unknown', 'sense dades de': 'no data for', 'no hi ha cap imatge d\'aquest dia i es veu l\'última.': 'there is no image for this day, so the latest one is shown.', 'ara no s\'ha pogut carregar la imatge d\'aquest dia i es veu l\'última.': 'the image for this day could not be loaded just now, so the latest one is shown.', 'del que es veu': 'of the visible part', 'no es veu': 'not visible', 'amb neu': 'with snow', 'Neu de l\'última imatge clara': 'Snow from the latest clear image', 'Neu del mapa setmanal del': 'Snow from the weekly map of', 'Neu del mapa setmanal fins al': 'Snow from the weekly map up to', 'Neu de la imatge del': 'Snow from the image of',
    'fins a': 'up to', 'La webcam no respon ara mateix.': 'The webcam is not responding right now.', neu: 'snow', clapes: 'patchy', 'sense neu': 'no snow', 'núvol': 'cloud', 'fora de l\'àrea': 'outside the area', 'Recuperant el mapa…': 'Restoring the map…', 'Posant-hi la neu…': 'Adding the snow…',
    'El mapa 3D tarda més del normal: el servidor del relleu o del mapa de fons va lent.': 'The 3D map is taking longer than usual: the terrain or base map server is slow.', 'Mostra\'l igualment': 'Show it anyway', 'Torna-ho a provar': 'Try again',
    'Falta part de la neu: no s\'ha pogut carregar': 'Some of the snow is missing: it could not be loaded', 'No s\'ha pogut copiar': 'Could not copy', 'D\'un dia passat, només es calcula des del novembre del 2021.': 'For a past day, it is only calculated from November 2021 onwards.', 'Una part no es veu: núvols o fora de la imatge': 'Part of it is not visible: clouds or outside the image', 'Una part no es veu: s\'hi pinta la neu vista un altre dia': 'Part of the ground is not visible: snow seen on another day is shown there', 'la imatge no hi arriba': 'outside the image', 'Fora de l\'àmbit o de la imatge': 'Outside the study area or the image' }
};
const t = (x) => (TR_RUTA[LANG] && TR_RUTA[LANG][x]) || x;
// Mentre la neu del lloc on arribes es calcula, el terreny surt pelat: es diu, perquè no sembli que no n'hi ha
{ const el = document.createElement('div'); el.id = 'n3-posant'; el.className = 'n3-falta n3-posant'; el.hidden = true; el.setAttribute('role', 'status'); el.textContent = t('Posant-hi la neu…'); $('n3-data').after(el); }
let esperaPosant = 0;
function revisaPosant() {
  clearTimeout(esperaPosant);
  esperaPosant = setTimeout(() => {
    const falta = E.capa === 'cap' && !E.film && !compara && neuPendent(E.clau);
    $('n3-posant').hidden = !falta || $('n3-carrega').hidden === false; if (falta) { revisaPosant(); }
  }, $('n3-posant').hidden ? 700 : 250);
}
{ const el = document.createElement('div'); el.id = 'n3-falta'; el.className = 'n3-falta'; el.hidden = true; el.setAttribute('role', 'status'); el.textContent = t('Falta part de la neu: no s\'ha pogut carregar'); $('n3-data').after(el); }
function distM(a, b) { const r = Math.PI / 180, x = (b.lon - a.lon) * r * Math.cos((a.lat + b.lat) / 2 * r), y = (b.lat - a.lat) * r; return Math.sqrt(x * x + y * y) * 6371000; }
// El mateix lector que «Planifica la sortida». Els GPX de més d'un tram es netegen per
// separat perquè al visor també es pugui triar un tram curt, sense unir-ne els extrems.
async function llegeixGpx(text) {
  if (!window.RutaImporta) {
    try { await import('./ruta-importa.js?v=7'); } catch { throw new Error(ERROR_LECTOR); }
  }
  const RI = window.RutaImporta, doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) { throw new Error(t('El fitxer no és un GPX vàlid.')); }
  const tots = (el, nom) => [...el.getElementsByTagNameNS('*', nom)];
  // Els GPX exportats aquí inclouen traces addicionals de neu i pendent que dupliquen la primera.
  const traces = tots(doc, 'trk'), propies = /^La neu en xifres/.test(doc.documentElement.getAttribute('creator') || '');
  const segments = (propies ? traces.slice(0, 1) : traces).flatMap((tr) => tots(tr, 'trkseg'));
  if (segments.length < 2) {
    const g = await RI.llegeix(text); return { nom: g.nom, trams: [g] };
  }
  const xml = new XMLSerializer(), trams = [];
  for (const seg of segments) {
    if (tots(seg, 'trkpt').length < 2) { continue; }
    const g = await RI.llegeix('<gpx><trk>' + xml.serializeToString(seg) + '</trk></gpx>');
    trams.push(g);
  }
  if (!trams.length) { throw new Error(t('No hi he trobat cap traça (calen almenys dos punts).')); }
  const nom = doc.querySelector('metadata > name, trk > name');
  return { nom: nom ? nom.textContent.trim() : '', trams };
}
function mostresTrams(trams) {
  const m = [];
  trams.forEach((g, tram) => {
    const inici = m.length ? m.at(-1).d : 0;
    for (const p of remostreja(g.punts)) { p.d += inici; p.tram = tram; m.push(p); }
  });
  return m;
}
function remostreja(l) {
  const out = [{ lat: l[0].lat, lon: l[0].lon, d: 0 }]; let acum = 0, seg = 0;
  for (let i = 1; i < l.length; i++) {
    const a = l[i - 1], b = l[i], dd = distM(a, b); if (!dd) { continue; }
    let t = PAS_RUTA - seg;
    while (t <= dd) { const f = t / dd; out.push({ lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f, d: acum + t }); t += PAS_RUTA; }
    seg = dd - (t - PAS_RUTA); acum += dd;
  }
  const u = l[l.length - 1]; if (acum - out[out.length - 1].d > 1) { out.push({ lat: u.lat, lon: u.lon, d: acum }); }
  return out;
}
function perfilRuta(punts, clau) {
  return demanaPerfil(punts.map((p) => ({ lat: p.lat, lon: p.lon })), clau);
}
// De quins dies és la neu per on passa la ruta: cada zona pot tenir la seva imatge. Mira un punt cada 200 m o més; si no se sap, buit
async function diesRuta(m) {
  const pas = Math.max(Math.round(200 / PAS_RUTA), Math.ceil(m.length / 200)), punts = m.filter((p, i) => i % pas === 0 || i === m.length - 1);
  const l = await Promise.all(punts.map((p) => imatgeA(p.lat, p.lon))).catch(() => []);
  return [...new Set(l.filter(Boolean).map((x) => x.data))].sort();
}
// D'un dia passat, la neu de la ruta és la que es pinta: la d'aquella imatge o la d'un mapa setmanal
function neuRuta() {
  const d = E.dates.find((x) => x.d === ruta.clau && !x.ara), fins = d && d.setmana, dia = fins || ruta.clau;
  return (window.elsDies || String)(t(E.setmanal === ruta.clau ? 'Neu del mapa setmanal del' : fins ? 'Neu del mapa setmanal fins al' : 'Neu de la imatge del') + ' ' + dataCat(dia) + ' ' + dia.slice(0, 4));
}
const kmTxt = (m) => m < 1000 ? nf(m) + '\u00a0m' : (m >= 10000 ? nf(m / 1000, 1) : nf(m / 1000, 2)) + '\u00a0km';
let tocRuta = 0, tracaOberta = null;
const triaTram = $('n3-ruta-trams');
triaTram.setAttribute('aria-label', TRAMS);
triaTram.addEventListener('change', () => { if (tracaOberta) { carregaRuta(tracaOberta, false, Number(triaTram.value)); } });
async function carregaRuta(origen, quiet, tram = -1) {
  const toc = ++tocRuta, est = $('n3-ruta-estat');
  if (!quiet) { est.hidden = false; est.textContent = t('Analitzant la ruta…'); }
  let g;
  try { g = typeof origen === 'string' ? await llegeixGpx(origen) : origen; }
  catch (e) { if (toc === tocRuta) { est.textContent = e.message; } return; }
  if (!quiet && mou) { await mou.tanca(); }
  if (toc !== tocRuta) { return; }
  if (ruta && (g !== tracaOberta || tram !== ruta.tram)) { netejaResultatRuta(); }
  if (g !== tracaOberta) {
    tracaOberta = g; triaTram.hidden = g.trams.length < 2;
    triaTram.replaceChildren(new Option(TOTS_TRAMS, '-1'));
    if (!triaTram.hidden) { g.trams.forEach((q, i) => triaTram.add(new Option(TRAM + ' ' + (i + 1) + ' · ' + kmTxt(q.dist), String(i)))); }
  }
  const parts = tram < 0 ? g.trams : [g.trams[tram]];
  if (parts.reduce((s, q) => s + q.dist, 0) > 100000) { est.textContent = t('La ruta és massa llarga (més de 100\u00a0km).'); return; }
  const m = mostresTrams(parts);
  if (m.length < 2 || !m.at(-1).d) { est.textContent = t('No hi he trobat cap traça (calen almenys dos punts).'); return; }
  // Si mentrestant es tria una altra setmana, es torna a mirar: la neu i la data han de ser del mateix dia
  let pf, clau, dies;
  try { do { clau = E.clau; pf = await perfilRuta(m, clau); dies = clau === 'avui' ? await diesRuta(m) : []; } while (clau !== E.clau && toc === tocRuta); } catch (e) { if (toc === tocRuta) { est.hidden = false; est.textContent = t('No s\'ha pogut analitzar la ruta.'); } return; }
  if (toc !== tocRuta) { return; }
  m.forEach((p, i) => { Object.assign(p, pf[i]); if (p.alt == null && mapa) { const a = mapa.queryTerrainElevation([p.lon, p.lat]); p.alt = a != null ? a / ((mapa.getTerrain() || {}).exaggeration || 1) : null; } p.neu = p.neu || 'fora'; });
  if (m.every((p) => p.neu === 'fora')) { est.hidden = false; est.textContent = t('La ruta és fora del mapa, que només arriba al Pirineu.'); return; }
  ruta = { nom: g.nom, m, clau, traca: g, tram, dies };
  pintaRuta(); resumRuta();
  est.textContent = [parts.length > 1 ? AVIS_TRAMS : '', ...new Set(parts.flatMap((q) => q.avisos))].filter(Boolean).join(' ');
  est.hidden = !est.textContent;
  if (quiet) { return; }
  const b = new ml.LngLatBounds(); m.forEach((p) => b.extend([p.lon, p.lat]));
  const c = b.getCenter(); posaNom(g.nom || t('La teva ruta'), { lat: c.lat, lon: c.lng, radi: distM({ lat: c.lat, lon: c.lng }, { lat: b.getNorth(), lon: b.getEast() }) });
  aturaGir();
  mapa.fitBounds(b, { padding: aireRuta(), pitch: 55, bearing: mapa.getBearing(), duration: reduit ? 0 : 1500, maxZoom: 14 });
}
// La ruta, al tros de mapa que queda lliure: el panell n'ocupa la dreta o, al mòbil, la part de baix
function aireRuta() {
  const c = escena.getBoundingClientRect(), p = $('n3-p-ruta').getBoundingClientRect(), peu = c.bottom - $('n3-dates').getBoundingClientRect().top;
  if (PETIT.matches) { return { top: 110, bottom: Math.min(c.height * 0.55, p.height ? c.bottom - p.top + 16 : 90), left: 36, right: 36 }; }
  return { top: 90, bottom: Math.max(40, peu) + 30, left: 60, right: (p.width ? c.right - p.left : 0) + 60 };
}
function pintaRuta() {
  if (!mapa || !ruta || !mapa.getSource('ruta')) { return; }
  const m = ruta.m, fs = []; let cur = null;
  for (let i = 1; i < m.length; i++) {
    if (m[i].tram !== m[i - 1].tram) { cur = null; continue; }
    const dret = pendentTram(m[i - 1], m[i]) >= 30;
    if (!cur || cur.properties.dret !== dret) { cur = { type: 'Feature', properties: { dret }, geometry: { type: 'LineString', coordinates: [[m[i - 1].lon, m[i - 1].lat]] } }; fs.push(cur); }
    cur.geometry.coordinates.push([m[i].lon, m[i].lat]);
  }
  mapa.getSource('ruta').setData({ type: 'FeatureCollection', features: fs });
  ['ruta-vora', 'ruta'].forEach((id) => mostraCapa(id, true));
  posaPunts(null);
}
function posaPunts(cursor) {
  if (!mapa || !mapa.getSource('ruta-punts')) { return; }
  const m = ruta ? ruta.m : [], pt = (p, t) => ({ type: 'Feature', properties: { t }, geometry: { type: 'Point', coordinates: [p.lon, p.lat] } });
  const fs = m.length ? [pt(m[0], 'inici'), pt(m[m.length - 1], 'fi')] : [];
  if (cursor) { fs.push(pt(cursor, 'cursor')); }
  mapa.getSource('ruta-punts').setData({ type: 'FeatureCollection', features: fs });
  mostraCapa('ruta-punts', fs.length > 0);
}
function resumRuta() {
  const m = ruta.m; let puja = 0, max = m[0].alt ?? -1, neu = 0, vist = 0, dret = 0, dretNeu = 0, sap = 0;
  const suau = m.map((p, i) => { let s = 0, n = 0; for (let k = Math.max(0, i - 2); k <= Math.min(m.length - 1, i + 2); k++) { if (m[k].tram === p.tram && m[k].alt != null) { s += m[k].alt; n++; } } return n ? s / n : null; });
  for (let i = 1; i < m.length; i++) {
    const p = m[i], dd = p.d - m[i - 1].d;
    if (p.alt != null) { max = Math.max(max, p.alt); }
    if (p.tram !== m[i - 1].tram) { continue; }
    if (suau[i] != null && suau[i - 1] != null && suau[i] > suau[i - 1]) { puja += suau[i] - suau[i - 1]; }
    const ambNeu = p.neu === 'neu' || p.neu === 'clapes';
    if (ambNeu) { neu += p.neu === 'clapes' ? dd / 2 : dd; }   // com a «Planifica la sortida» (ruta.js)
    if (ambNeu || p.neu === 'sense') { vist += dd; }   // el que no es veu no és «sense neu»: no compta, i es diu
    const pendent = pendentTram(m[i - 1], p);
    if (pendent != null) { sap += dd; }
    if (pendent >= 30) { dret += dd; if (ambNeu) { dretNeu += dd; } }
  }
  // El pendent que no s'ha pogut calcular no és «cap tram»: es diu
  const tot = m[m.length - 1].d, ignora = (tot - sap) / tot >= 0.01 ? ' <small>' + t('sense dades de') + ' ' + kmTxt(tot - sap) + '</small>' : '';
  $('n3-ruta-nom').textContent = ruta.nom || t('La teva ruta');
  $('n3-ruta-xifres').innerHTML = [
    [t('Distància'), kmTxt(tot)], [t('Desnivell positiu'), nf(puja) + '\u00a0m'], [t('Altitud màxima'), max > 0 ? nf(max) + '\u00a0m' : '–'],
    [t('Per neu'), vist ? nf(neu / vist * 100) + '\u00a0%' + ((tot - vist) / tot >= 0.05 ? ' <small>' + t('del que es veu') + ' (' + kmTxt(vist) + ')</small>' : '') : '– <small>' + t('no es veu') + '</small>'], [t('Terreny de 30° o més'), dret ? kmTxt(dret) + (dretNeu ? ' <small>' + kmTxt(dretNeu) + ' ' + t('amb neu') + '</small>' : '') + ignora : sap ? t('cap tram') + ignora : '– <small>' + t('no se sap') + '</small>']
  ].map((x) => '<div><span>' + x[0] + '</span><b>' + x[1] + '</b></div>').join('');
  $('n3-ruta-data').textContent = ruta.clau === 'avui' ? (E.ara && !E.ara.clara ? NEU_IMATGE : t('Neu de l\'última imatge clara')) + ' (Sentinel-2' + (ruta.dies.length ? ', ' + interval(ruta.dies[0], ruta.dies.at(-1)) : '') + ')' : neuRuta();
  // Fora de l'àmbit i fora de la passada comparteixen el gris de «sense dades» (COL_NEU.fora): la llegenda ho diu quan toca
  const lg = $('n3-ruta-res').querySelector('.ruta-llegenda span:nth-child(5)');
  if (lg) { lg.dataset.t = lg.dataset.t || lg.lastChild.textContent; lg.lastChild.textContent = m.some((p) => p.neu === 'passada') ? t('Fora de l\'àmbit o de la imatge') : lg.dataset.t; }
  $('n3-ruta-res').hidden = false; $('n3-ruta-treu').hidden = false; $('n3-vola').hidden = m.length < 12 || m[0].tram !== m.at(-1).tram;
  dibuixaPerfil();
}
// Mateix criteri al mapa, al perfil i al resum, sigui quin sigui el sentit de la marxa.
function pendentTram(a, b) {
  return a.tram !== b.tram || a.pmax == null || b.pmax == null ? null : Math.max(a.pmax, b.pmax);
}
function dibuixaPerfil(cursor) {
  const cv = $('n3-ruta-perfil'); if (!ruta || !cv.offsetWidth) { return; }
  const dpr = Math.min(window.devicePixelRatio || 1, 3), W = cv.offsetWidth, H = cv.offsetHeight;
  if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const cx = cv.getContext('2d'); cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, W, H);
  const m = ruta.m, alts = m.map((p) => p.alt).filter((a) => a != null); if (!alts.length) { return; }
  const gris = '#b7c8de', lin = 'rgba(255,255,255,.12)';   // el panell és fosc en tots dos temes
  let a0 = Math.min(...alts), a1 = Math.max(...alts); const pas = a1 - a0 > 900 ? 500 : a1 - a0 > 350 ? 200 : 100;
  a0 = Math.floor(a0 / pas) * pas; a1 = Math.ceil((a1 + 1) / pas) * pas;
  const L = 44, R = 8, T = 8, B = 30, w = W - L - R, h = H - T - B, tot = m[m.length - 1].d;
  const X = (d) => L + d / tot * w, Y = (a) => T + h - (a - a0) / (a1 - a0) * h;
  cx.font = '11px system-ui, sans-serif'; cx.fillStyle = gris; cx.strokeStyle = lin; cx.lineWidth = 1; cx.textAlign = 'right'; cx.textBaseline = 'middle';
  for (let a = a0; a <= a1; a += pas) { cx.beginPath(); cx.moveTo(L, Y(a) + 0.5); cx.lineTo(W - R, Y(a) + 0.5); cx.stroke(); cx.fillText(nf(a), L - 6, Y(a)); }
  // Àrea pintada segons la neu (un polígon per tram del mateix color, sense costures)
  cx.globalAlpha = 0.85;
  for (let i = 1; i < m.length;) {
    if (m[i - 1].tram !== m[i].tram || m[i - 1].alt == null || m[i].alt == null) { i++; continue; }
    const c = m[i].neu, i0 = i - 1;
    while (i < m.length && m[i].tram === m[i0].tram && m[i].neu === c && m[i].alt != null) { i++; }
    cx.fillStyle = COL_NEU[c] || COL_NEU.fora; cx.beginPath(); cx.moveTo(X(m[i0].d), T + h);
    for (let k = i0; k < i; k++) { cx.lineTo(X(m[k].d), Y(m[k].alt)); }
    cx.lineTo(X(m[i - 1].d), T + h); cx.fill();
  }
  cx.globalAlpha = 1; cx.strokeStyle = '#eef4fc'; cx.lineWidth = 1.4; cx.beginPath();
  let ini = true; m.forEach((p, i) => { if (i && p.tram !== m[i - 1].tram) { ini = true; } if (p.alt == null) { ini = true; return; } if (ini) { cx.moveTo(X(p.d), Y(p.alt)); ini = false; } else { cx.lineTo(X(p.d), Y(p.alt)); } }); cx.stroke();
  // Trams de 30° o més: franja vermella a sota
  cx.fillStyle = '#e5383b';
  for (let i = 1; i < m.length; i++) { if (pendentTram(m[i - 1], m[i]) >= 30) { cx.fillRect(X(m[i - 1].d), T + h + 2, Math.max(1, X(m[i].d) - X(m[i - 1].d)), 4); } }
  // Eix de distàncies
  cx.fillStyle = gris; cx.textAlign = 'center'; cx.textBaseline = 'top';
  const pk = tot > 20000 ? 5000 : tot > 8000 ? 2000 : tot > 3000 ? 1000 : 500;
  for (let d = 0; d <= tot; d += pk) { cx.fillText(nf(d / 1000, 1) + (d + pk > tot ? ' km' : ''), X(d), T + h + 9); }
  if (cursor) { cx.strokeStyle = '#e5383b'; cx.lineWidth = 1; cx.beginPath(); cx.moveTo(X(cursor.d) + 0.5, T); cx.lineTo(X(cursor.d) + 0.5, T + h); cx.stroke(); }
}
function cursorPerfil(ev) {
  if (!ruta) { return; }
  const cv = $('n3-ruta-perfil'), r = cv.getBoundingClientRect(), L = 44, R = 8, m = ruta.m, tot = m[m.length - 1].d;
  const d = Math.max(0, Math.min(tot, (ev.clientX - r.left - L) / (r.width - L - R) * tot)), p = m.reduce((a, b) => Math.abs(b.d - d) < Math.abs(a.d - d) ? b : a);
  dibuixaPerfil(p); posaPunts(p);
  const NEU_TXT = { neu: 'neu', clapes: 'clapes', sense: 'sense neu', nuvol: 'núvol', passada: 'la imatge no hi arriba', fora: 'fora de l\'àrea' };
  $('n3-ruta-punt').textContent = kmTxt(p.d) + ' · ' + (p.alt != null ? nf(p.alt) + '\u00a0m' : '–') + (p.pmax != null ? ' · ' + t('fins a') + ' ' + nf(p.pmax) + '°' : '') + ' · ' + t(NEU_TXT[p.neu]);
}
function netejaResultatRuta() {
  ruta = null; $('n3-vola').hidden = true; $('n3-ruta-res').hidden = true; $('n3-ruta-punt').textContent = '';
  if (mapa && mapa.getSource('ruta')) { mapa.getSource('ruta').setData(BUIT); mapa.getSource('ruta-punts').setData(BUIT); ['ruta-vora', 'ruta', 'ruta-punts'].forEach((id) => mostraCapa(id, false)); }
}
function treuRuta() {
  if (mou && mou.actiu() && mou.actiu().tipus === 'vol') { mou.tanca(); }
  tocRuta++; netejaResultatRuta(); tracaOberta = null; triaTram.hidden = true; triaTram.replaceChildren(); $('n3-ruta-treu').hidden = true; $('n3-ruta-estat').hidden = true; $('n3-ruta-fitxer').value = '';
}
$('n3-ruta-fitxer').addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; if (f) { f.text().then(carregaRuta); } });
$('n3-ruta-exemple').addEventListener('click', () => { fetch('dades/relleu/exemple-nuria-puigmal.gpx').then((r) => { if (!r.ok) { throw new Error(r.status); } return r.text(); }).then(carregaRuta).catch(() => { const e = $('n3-ruta-estat'); e.hidden = false; e.textContent = t('No s\'ha pogut carregar l\'exemple. Comprova la connexió i torna-ho a provar.'); }); });
$('n3-ruta-treu').addEventListener('click', treuRuta);
const pcv = $('n3-ruta-perfil');
pcv.addEventListener('pointermove', cursorPerfil); pcv.addEventListener('pointerdown', cursorPerfil);
pcv.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'mouse') { return; } dibuixaPerfil(); posaPunts(null); $('n3-ruta-punt').textContent = ''; });
window.addEventListener('resize', () => dibuixaPerfil());

// ---------- Webcams ----------
// Projecte 4 Estacions (CC BY-NC-SA 4.0): la imatge es mostra aquí. Roundshot i 3Cat no tenen llicència oberta: només enllaç.
// Coordenades aproximades: [id, nom, lat, lon, altitud] (les mateixes que «A la muntanya»)
const CAMS_4E = 'https://app.projecte4estacions.com/snapshots/';
const WEBCAMS = [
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
const CAMS_ENLLAC = [
  { nom: 'Baqueira Beret', lat: 42.700, lon: 0.935, e: [['360°', 'Baqueira (Roundshot)', 'https://baqueira.roundshot.com/'], ['TV3', 'Baqueira 2.500\u00a0m (3Cat)', 'https://www.3cat.cat/el-temps/vaqueira/camera/18/']] },
  { nom: 'La Molina', lat: 42.330, lon: 1.915, e: [['360°', "Niu de l'Àliga (Roundshot)", 'https://fgc.roundshot.com/niu-d-aliga/'], ['360°', 'Cap de Comella (Roundshot)', 'https://fgc.roundshot.com/cap-de-comella-superior/']] },
  { nom: 'Vallter', lat: 42.426, lon: 2.265, e: [['360°', 'Pla de Morens (Roundshot)', 'https://fgc.roundshot.com/pla-de-morens/']] },
  { nom: 'Vall de Núria', lat: 42.397, lon: 2.153, e: [['TV3', 'Vall de Núria (3Cat)', 'https://www.3cat.cat/3catinfo/el-temps/camera/vall-de-nuria-2-000/12/'], ['360°', 'Núria i altres de FGC (Roundshot)', 'https://fgc.roundshot.com/']] },
  { nom: 'Vielha', lat: 42.702, lon: 0.795, e: [['TV3', 'Vielha (3Cat)', 'https://www.3cat.cat/3catinfo/el-temps/camera/Vielha/17/']] },
  { nom: 'Port del Comte', lat: 42.180, lon: 1.560, e: [['TV3', 'Port del Comte (3Cat)', 'https://www.3cat.cat/3catinfo/el-temps/camera/port-comte/43/']] }
];
const escH = (x) => String(x == null ? '' : x).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function camsGeo() {
  const fs = WEBCAMS.map((c, i) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [c[3], c[2]] }, properties: { k: 'c' + i, tipus: '4e' }, enl: [] }));
  CAMS_ENLLAC.forEach((l, i) => {
    const prop = fs.find((f) => f.properties.tipus === '4e' && distM({ lat: l.lat, lon: l.lon }, { lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] }) < 3000);
    if (prop) { prop.enl.push(i); } else { fs.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [l.lon, l.lat] }, properties: { k: 'l' + i, tipus: 'enllac' }, enl: [i] }); }
  });
  fs.forEach((f) => { f.properties.enl = f.enl.join(','); delete f.enl; });
  return { type: 'FeatureCollection', features: fs };
}
function iconaCam(color) {
  const d = 2, R = 13 * d, c = document.createElement('canvas'); c.width = c.height = R * 2 + 4 * d;
  const cx = c.getContext('2d', { willReadFrequently: true }), o = c.width / 2;
  cx.fillStyle = color; cx.strokeStyle = '#fff'; cx.lineWidth = 2 * d;
  cx.beginPath(); cx.arc(o, o, R, 0, Math.PI * 2); cx.fill(); cx.stroke();
  cx.fillStyle = '#fff';   // càmera: cos + objectiu
  cx.beginPath(); cx[cx.roundRect ? 'roundRect' : 'rect'](o - 7 * d, o - 4.5 * d, 14 * d, 10 * d, 2 * d); cx.fill();
  cx.fillRect(o - 3 * d, o - 6.5 * d, 6 * d, 2.5 * d);
  cx.fillStyle = color; cx.beginPath(); cx.arc(o, o + 0.5 * d, 3.2 * d, 0, Math.PI * 2); cx.fill();
  return cx.getImageData(0, 0, c.width, c.height);
}
// Els fulls del mòbil pengen de la pàgina i, a pantalla completa, quedarien sota el mapa: allà, la finestreta del mapa
const ambFull = () => !!(window.fullApp && window.fullApp.actiu()) && !document.fullscreenElement && !document.webkitFullscreenElement && !document.querySelector('.maplibregl-pseudo-fullscreen');
// La fitxa d'un cim, un refugi, una estació, una webcam o un punt. Al mòbil puja en un full; si no, al panell de la dreta. El lloc queda marcat i a la vista
let marcaLloc = null;
function obreFitxa(el, { titol, classe = 'fa-full-cim', lon, lat, enTancar }) {
  const F = ambFull() ? window.fullApp : panells.fitxa, treu = () => { if (marcaLloc === m) { marcaLloc = null; } m.remove(); };
  if (marcaLloc) { marcaLloc.remove(); }
  const i = document.createElement('i'); i.className = 'n3-punt-marca'; const m = marcaLloc = new ml.Marker({ element: i }).setLngLat([lon, lat]);
  F.obre(el, { titol, classe, enTancar: () => { treu(); if (enTancar) { enTancar(); } tancaFull(); } });
  m.addTo(mapa); mostraAlFull(lon, lat);
}
const tancaFitxes = () => { tocCim++; panells.fitxa.tanca(); };
function obreCam(f) {
  tancaFitxes(); if (punt) { punt.tanca(); }
  const pr = f.properties, enl = String(pr.enl || '').split(',').filter(Boolean).map(Number).map((i) => CAMS_ENLLAC[i]);
  let h = '';
  if (pr.tipus === '4e') {
    const c = WEBCAMS[Number(pr.k.slice(1))], r = Math.floor(Date.now() / 600000);
    h += '<a class="n3-cam-img" href="' + CAMS_4E + c[0] + '.jpg?r=' + r + '" target="_blank" rel="noopener"><img alt="' + escH(c[1]) + '" src="' + CAMS_4E + c[0] + '-mini.jpg?r=' + r + '" onerror="this.parentNode.outerHTML=\'<p class=n3-cam-ko>' + escH(t('La webcam no respon ara mateix.')) + '</p>\'"></a>' +
      '<b>' + escH(c[1]) + '</b><span class="n3-cam-peu">' + nf(c[4]) + '\u00a0m · <a href="https://www.projecte4estacions.com/" target="_blank" rel="noopener">Projecte 4 Estacions</a></span>';
  } else { h += '<b>' + escH(enl[0].nom) + '</b>'; }
  enl.forEach((l) => l.e.forEach((x) => { h += '<a class="n3-cam-enl" href="' + x[2] + '" target="_blank" rel="noopener"><span class="cam-tipus ' + (x[0] === 'TV3' ? 'tv3' : 'rs') + '">' + x[0] + '</span>' + escH(x[1]) + ' ↗</a>'; }));
  const el = document.createElement('div'), [lon, lat] = f.geometry.coordinates; el.className = 'n3-cam-full'; el.innerHTML = h;
  const nom = el.querySelector(':scope > b'); if (nom) { el.prepend(nom); }   // el nom a dalt, al costat de la creu
  obreFitxa(el, { titol: nom ? nom.textContent : '', classe: 'fa-full-cam', lon, lat });
}
function aplicaCams() { if (mapa && mapa.getLayer('cams')) { mapa.setLayoutProperty('cams', 'visibility', $('n3-cams').checked ? 'visible' : 'none'); } }
$('n3-cams').addEventListener('change', aplicaCams);
function activaCams() {
  mapa.addImage('cam-4e', iconaCam('#1f6feb'), { pixelRatio: 2 });
  mapa.addImage('cam-enllac', iconaCam('#5b6b82'), { pixelRatio: 2 });
  mapa.addSource('cams', { type: 'geojson', data: camsGeo(), maxzoom: 9 });   // poques peces grans: menys crides de dibuix a cada fotograma
  mapa.addLayer({ id: 'cams', type: 'symbol', source: 'cams', minzoom: 9.6,
    layout: { 'icon-image': ['match', ['get', 'tipus'], '4e', 'cam-4e', 'cam-enllac'], 'icon-size': ['interpolate', ['linear'], ['zoom'], 9, 0.75, 13, 1],
      'icon-overlap': 'cooperative', 'icon-padding': 0 } });   // sempre hi són (zonesLliures), i cap nom no s'hi escriu a sota
  mapa.on('click', 'cams', (e) => { if (e.features && e.features[0] && !(estacions && estacions.sota(e.point))) { const f = e.features[0], a = mou && mou.actiu(); aturaGir(); if (a && a.tipus === 'vol') { return; } unToc(() => obreCam(f)); } });
  mapa.on('mouseenter', 'cams', () => { mapa.getCanvas().style.cursor = 'pointer'; });
  mapa.on('mouseleave', 'cams', () => { mapa.getCanvas().style.cursor = ''; });
  aplicaCams();
}

// ---------- Tocar un cim: la seva fitxa amb la neu d'avui ----------
// Una sola veritat: els 21 cims amb pàgina pròpia mostren exactament la xifra, el veredicte, l'estat del cim i
// l'«habitual» de la pàgina (dades/llocs.json, que surt de la mateixa imatge Sentinel-2). La resta de cims, l'estat al
// cim amb la mateixa regla dels 3 × 3 píxels de 20 m (al treballador) i l'enllaç al punt a «A la muntanya»
const CIM_TX = {
  ca: { fr: ['Ben nevat', 'Neu a clapes', 'Poca neu', 'Sense neu'], quasi: 'Gairebé sense neu', calculaR: 'Mirant la neu al refugi…', neu: 'de neu', pctD: 'del terreny nevat a l\'altitud i la cara del cim',
    kCim: 'Al cim', kHab: 'Respecte a l\'habitual', estat: { neu: 'Neu', clapes: 'Clapes', sense: 'Sense neu', nuvol: 'No es veu: núvol', nuvolFora: 'No es veu: núvol o fora de la imatge', passada: 'La imatge no hi arriba' }, fora: 'Fora de l\'àrea que analitzem',
    hab: { molt_mes: 'Molt per sobre', mes: 'Per sobre', normal: 'Normal', menys: 'Per sota', molt_menys: 'Molt per sota', poca_base: 'Sense referència' },
    img: 'Sentinel-2, ', ult: 'Última imatge clara', fitxa: 'Fitxa del cim', kRef: 'Al refugi', fitxaR: 'Fitxa del refugi', pctR: 'del terreny nevat a l\'altitud i la cara del refugi', punt: 'Obre el punt a «A la muntanya»', calcula: 'Mirant la neu al cim…', vist: 'Vist per última vegada el {d}: amb neu.', pagina: 'cims/', mun: 'muntanya.html' },
  es: { fr: ['Bien nevado', 'Nieve a manchas', 'Poca nieve', 'Sin nieve'], quasi: 'Casi sin nieve', calculaR: 'Mirando la nieve en el refugio…', neu: 'de nieve', pctD: 'del terreno nevado a la altitud y la cara de la cumbre',
    kCim: 'En la cumbre', kHab: 'Respecto a lo habitual', estat: { neu: 'Nieve', clapes: 'Manchas', sense: 'Sin nieve', nuvol: 'No se ve: nube', nuvolFora: 'No se ve: nube o fuera de la imagen', passada: 'La imagen no llega' }, fora: 'Fuera del área que analizamos',
    hab: { molt_mes: 'Muy por encima', mes: 'Por encima', normal: 'Normal', menys: 'Por debajo', molt_menys: 'Muy por debajo', poca_base: 'Sin referencia' },
    img: 'Sentinel-2, ', ult: 'Última imagen despejada', fitxa: 'Ficha de la cumbre', kRef: 'En el refugio', fitxaR: 'Ficha del refugio', pctR: 'del terreno nevado a la altitud y la cara del refugio', punt: 'Abre el punto en «En la montaña»', calcula: 'Mirando la nieve en la cumbre…', vist: 'Visto por última vez el {d}: con nieve.', pagina: 'es/cims/', mun: 'es/muntanya.html' },
  en: { fr: ['Mostly snow-covered', 'Patchy snow', 'Little snow', 'No snow'], quasi: 'Almost no snow', calculaR: 'Checking the snow at the hut…', neu: 'snow', pctD: 'of the ground snow-covered at the peak\'s altitude and aspect',
    kCim: 'On the summit', kHab: 'Compared with normal', estat: { neu: 'Snow', clapes: 'Patches', sense: 'No snow', nuvol: 'Not visible: cloud', nuvolFora: 'Not visible: cloud or outside the image', passada: 'Outside the image' }, fora: 'Outside the area we analyse',
    hab: { molt_mes: 'Well above', mes: 'Above', normal: 'Normal', menys: 'Below', molt_menys: 'Well below', poca_base: 'No reference' },
    img: 'Sentinel-2, ', ult: 'Latest clear image', fitxa: 'Peak page', kRef: 'At the hut', fitxaR: 'Hut page', pctR: 'of the ground snow-covered at the elevation and aspect of the hut', punt: 'Open the point in “In the mountains”', calcula: 'Checking the snow on the summit…', vist: 'Last seen on {d}: with snow.', pagina: 'en/cims/', mun: 'en/muntanya.html' }
};
const CT = CIM_TX[LANG] || CIM_TX.ca;
const MESOS_L = { es: ['ene.', 'feb.', 'mar.', 'abr.', 'may.', 'jun.', 'jul.', 'ago.', 'sept.', 'oct.', 'nov.', 'dic.'], en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] };
const dataL = (iso) => { const p = String(iso).slice(0, 10).split('-'), d = Number(p[2]), m = Number(p[1]) - 1; return MESOS_L[LANG] ? d + ' ' + MESOS_L[LANG][m] : dataCat(iso); };
const nfL = (x) => Number(x).toLocaleString(LANG === 'en' ? 'en-GB' : LANG === 'es' ? 'es-ES' : 'ca-ES', { maximumFractionDigits: 0, useGrouping: Math.abs(x) >= 1000 || LANG !== 'es' });
let llocsCims = null, tocCim = 0;
const carregaLlocs = () => { if (!llocsCims) { llocsCims = json('dades/llocs.json').then(window.llocsVista).catch(() => { llocsCims = null; return null; }); } return llocsCims; };
// La pàgina del cim que és aquest punt (les coordenades de dades/llocs.json són els cims d'OpenStreetMap)
function fitxaDe(d, lat, lon, mena = 'cims') {
  if (!d || !d[mena]) { return null; }
  let mill = null, dm = 200;
  Object.keys(d[mena]).forEach((id) => { const c = d[mena][id], x = distM({ lat, lon }, c); if (x < dm) { dm = x; mill = Object.assign({ id }, c); } });
  return mill;
}
function htmlCim(c, L, estat, data, and, gruix, vist, ref) {
  const am = L && L.alt != null ? L.alt : c[3], alt = am != null ? nfL(am) + '\u00a0m' : '';
  let h = '<div class="n3-cim-cap"><b class="n3-cim-nom">' + escH(L ? L.nom : nomCim(c)) + '</b>' + (alt ? '<span class="n3-cim-alt">' + alt + '</span>' : '') + '</div>';
  if (E.clau !== 'avui') { h += '<small class="n3-cim-data"><b>Dades d\'ara, no ' + (window.elDia ? window.elDia('del', dataCat(E.clau)) : 'del ' + dataCat(E.clau)) + ' ' + E.clau.slice(0, 4) + '.</b></small>'; }
  if (L && L.pct != null) {
    const p = L.pct, k = p >= 70 ? 0 : p >= 40 ? 1 : p >= 15 ? 2 : 3;
    h += '<div class="n3-cim-xifra"><strong>' + nfL(p) + '\u00a0%</strong><span><b>' + (k === 3 && p >= 1 ? CT.quasi : CT.fr[k]) + '</b><small>' + (ref ? CT.pctR : CT.pctD) + '</small></span></div>' +
      '<span class="n3-cim-barra" aria-hidden="true"><i style="width:' + Math.max(2, Math.min(100, p)) + '%"></i></span>';
  }
  const files = [];
  if (estat !== undefined) { files.push([ref ? CT.kRef : CT.kCim, estat === 'pendent' ? '<span class="n3-cim-calc">' + (ref ? CT.calculaR : CT.calcula) + '</span>' : estat && CT.estat[estat] ? '<i class="n3-cim-estat e-' + estat + '"></i>' + CT.estat[estat === 'nuvol' && and && and.fora && !and.foraColor ? 'nuvolFora' : estat] : CT.fora]); }
  if (L && L.habitual && L.habitual.judici && CT.hab[L.habitual.judici]) { files.push([CT.kHab, CT.hab[L.habitual.judici]]); }
  if (gruix) { files.push([gruix.fila.nom, gruix.fila.val]); }
  if (files.length) { h += '<dl class="n3-cim-files">' + files.map((f) => '<div><dt>' + f[0] + '</dt><dd>' + f[1] + '</dd></div>').join('') + '</dl>'; }
  if (gruix && gruix.fila.nota) { h += '<small class="n3-cim-data">' + gruix.fila.nota + '</small>'; }
  if (data) { h += '<small class="n3-cim-data">' + (window.quanImatge && !window.quanImatge(data).avui ? CT.ult + ' · ' : '') + CT.img + dataL(data) + '</small>'; }
  if (vist) { h += '<small class="n3-cim-data">' + (window.elsDies || String)(CT.vist.replace('{d}', dataL(vist))) + '</small>'; }
  if (gruix) { h += gruix.peu; }
  h += L
    ? '<a class="n3-cim-enl boto" href="' + (ref ? CT.pagina.replace('cims/', 'refugis/') : CT.pagina) + L.id + '.html">' + (ref ? CT.fitxaR : CT.fitxa) + ' →</a>'
    : and ? '<a class="n3-cim-enl n3-cim-enl-sec" href="' + (LANG === 'ca' ? '' : LANG + '/') + and.R.carpeta + '/">' + tx(and.R.frase) + ' →</a>'
    : '<a class="n3-cim-enl n3-cim-enl-sec" href="' + CT.mun + '#punt=' + c[1].toFixed(4) + ',' + c[2].toFixed(4) + '">' + CT.punt + ' →</a>';
  return h;
}
// Un cim, o un refugi (ref): la mateixa fitxa
async function obreCim(f, ref) {
  const c = ref || cimsLlista[f.properties.i]; if (!c) { return; }
  if (punt) { punt.tanca(); }   // abans d'agafar el torn: en tancar-se en gasta un, i la fitxa del cim s'hi quedava a mig fer
  const toc = ++tocCim, lat = c[1], lon = c[2];
  const d = await carregaLlocs(); if (toc !== tocCim) { return; }
  const L = fitxaDe(d, lat, lon, ref ? 'refugis' : 'cims');
  // Mateixa data que la resta de xifres d'avui: la de la pàgina del cim si en té, si no la de la capa d'avui
  // (els cims d'una altra regió, la de la seva imatge)
  // im: null fora de tot arreu on es mira la neu (allà «sense neu» no vol dir res), undefined si no se sap
  const lloc = L ? {} : await onCau(lat, lon).catch(async () => ({ reg: await regioDe(lat, lon), im: await imatgeA(lat, lon).catch(() => undefined) })), and = lloc.reg, im = lloc.im; if (toc !== tocCim) { return; }
  const data = L && d.data ? L.data || d.data : im ? im.data : null;
  let estat = L ? (L.cim || null) : 'pendent';
  const el = document.createElement('div'); el.className = 'n3-cim';
  let gruix = null, vist = null;   // vist: sota un núvol, de quin dia és la neu que hi pinta el mapa
  const pinta = () => { el.innerHTML = htmlCim(c, L, estat, data, and, gruix, vist, ref); };
  pinta();
  obreFitxa(el, { titol: L ? L.nom : nomCim(c), lon, lat, enTancar: () => { if (toc === tocCim) { tocCim++; } } });
  if (!L) {
    // Sense pàgina: l'estat al cim de la imatge d'avui, amb la mateixa regla que les fitxes (3 × 3 píxels de 20 m)
    try { const r = await demanaPerfil([{ lat, lon, de: lloc.de }], 'avui'); estat = r && r[0] ? r[0].neu : null; if (im === null && estat === 'sense') { estat = null; } vist = and && r && r[0] && and.omple[r[0].ple] || null; } catch (e) { estat = undefined; }
    if (toc === tocCim) { pinta(); }
  }
  // Gruix estimat: als cims amb pàgina, el de la pàgina (els mateixos punts del voltant del cim, dades/gruix/llocs.json); als altres, el del
  // píxel del mapa de gruix. Fora del Pirineu català i d'Andorra no es
  // calcula: només surt si el mapa n'hi pinta (la franja just a l'altra banda del límit)
  if (!L && estat == null) { return; }
  const seu = L || !and || and.R.carpeta === 'andorra';
  try {
    const m = await import(JS_PUNT), cx = { LANG, dataL, nfL }, peu = m.peuAllaus(cx, and && (await allausDe(and.R.carpeta)), true);
    const posa = (v) => { if (toc === tocCim) { gruix = { fila: m.filaGruix(v, cx, null, estat), peu }; pinta(); } };
    if (seu) { posa('pendent'); }
    gruixCim(ref ? null : L, lat, lon).then((v) => { if (v || seu) { posa(v || 'no'); } }, (e) => { console.warn('gruix del cim', e); if (seu) { posa('falla'); } });
  } catch (e) { console.warn('gruix del cim', e); }
}
let llocsGruix = null;
async function gruixCim(L, lat, lon) {
  if (L) {
    await codiGruix();
    const d = await (llocsGruix || (llocsGruix = json('dades/gruix/llocs.json').catch((e) => { llocsGruix = null; throw e; }))), x = d.llocs[L.id];
    if (x) { const g = (await window.Gruix.llocs(d.data, x.lat, x.lon, [x.p], null, d.est)).grups[0]; return { ...g, g: Math.round(g.g / 5) * 5, pagina: true }; }
  }
  return (await calculaGruix('avui')).punt(lat, lon);
}
// La font oficial d'allaus d'una altra regió (dades/regions.geojson)
const allausDe = (carpeta) => json('dades/regions.geojson').then((g) => (g.features.find((f) => f.properties.href === carpeta + '/') || { properties: {} }).properties.allaus);

// ---------- Tocar qualsevol altre punt: altitud, orientació, neu i gruix (neu3d-punt.js, es carrega amb el primer toc) ----------
// Excepció visual al fons descobert que descriu la guia. No modifica la capa de dades.
const explicacioNeu = [...document.querySelectorAll('#neu3d li')].find(el => el.textContent.includes('WorldCover'));
if (explicacioNeu) {
  const nota = {
    ca: 'Excepció a la vista real de prop. A la darrera imatge, els buits de núvol envoltats de neu s’estimen des de la vora, distingint neu contínua i neu a clapes. Els buits grans o oberts es deixen sense estimar. Pots consultar el punt o veure les observacions al mapa de dades.',
    es: 'Excepción en la vista real de cerca. En la última imagen, los huecos de nubes rodeados de nieve se estiman desde el borde, distinguiendo nieve continua y manchas. Los huecos grandes o abiertos quedan sin estimar. Puedes consultar el punto o ver las observaciones en el mapa de datos.',
    en: 'Exception in the close-up realistic view. In the latest image, cloud gaps surrounded by snow are filled from their edges, distinguishing continuous and patchy snow. Large or open gaps are left unfilled. Tap a point or open the data map for the observations.'
  };
  explicacioNeu.append(' ' + (nota[LANG] || nota.ca));
}
const JS_PUNT = './neu3d-punt.js?v=15';
let punt = null, puntVol = 0;
// Fins a quin dia arriba el mapa setmanal que es pinta en un punt amb el dia passat que es mira, o null si és la imatge d'aquell dia. regio: «arago/»…
function mapaDia(regio) {
  const d = E.dates.find((x) => x.d === E.clau && !x.ara) || { d: E.clau, setmana: E.setmanal }, g = regio && E.regions.find((x) => x.R.carpeta + '/' === regio);
  return g ? setmanaRegio(g, d) : d.setmana || null;
}
async function obrePunt(ll) {
  const torn = ++puntVol;
  if (!punt) {
    let m; try { m = await import(JS_PUNT); } catch (e) { console.warn('punt 3D', e); return; }
    punt = punt || m.creaPunt({ mapa, E, LANG, json, demanaPerfil, calculaGruix, tx, dataL, nfL, escH, ult: CT.ult, obreFitxa, tanca: tancaFitxes,
      dates: () => (compara ? [compara.estat.a, compara.estat.b].map((d) => ({ dia: d, clau: 'cmp-' + d })) : E.clau === 'avui' ? [{ clau: 'avui' }] : [{ dia: E.clau, clau: E.clau, mapa: mapaDia }]) });
  }
  if (torn === puntVol) { punt.obre(ll); }
}
function activaTocPunt() {
  const damunt = ['cams', 'refugis', ...CIMS];
  mapa.on('click', (e) => {
    // El número d'una estació passa davant de tot. Fa de mal encertar amb el dit: si no hi ha res més a sota, també val just al costat
    const just = estacions && estacions.sota(e.point); if (just) { unToc(() => obreEstacio(just)); return; }
    if (mapa.queryRenderedFeatures(e.point, { layers: damunt.filter((id) => mapa.getLayer(id)) }).length) { return; }   // un cim o una webcam ja tenen la seva fitxa
    const prop = estacions && estacions.sota(e.point, MOBIL ? 11 : 3); if (prop) { unToc(() => obreEstacio(prop)); return; }
    // El cel no és cap punt: el lloc que en surt no torna a caure on s'ha tocat
    const q = mapa.project(e.lngLat); if (Math.hypot(q.x - e.point.x, q.y - e.point.y) > 24) { return; }
    aturaGir();
    // Amb la ruta volant, el toc només la para; amb l'hivern en moviment, el para i obre la fitxa del dia que es veu
    const a = mou && mou.actiu(); if (a) { if (a.tipus === 'vol') { return; } a.para(); }
    unToc(() => obrePunt(e.lngLat));
  });
}
// ---------- El gruix mesurat a les estacions, amb números (neu3d-estacions.js) ----------
let estacions = null;
let estacionsVa = false;   // mentre es crea, no se'n crea una altra
async function activaEstacions() {
  if (estacionsVa) { return; } estacionsVa = true;
  try {
    const m = await import('./neu3d-estacions.js?v=7');
    estacions = m.creaEstacions({ ml, mapa, E, LANG, MOBIL, reduit, json, codiXema, dataL, nfL, escH, obreFitxa, desaURL, caixella: $('n3-est'), llegenda: $('n3-est-llegenda'),
      tanca: () => { tancaFitxes(); if (punt) { punt.tanca(); } }, amagat: () => !!compara, tot: () => { panells.tanca(); vola(TOT, tx('Pirineu català')); } });
    estacions.posaDia();
  } catch (e) { console.warn('estacions 3D', e); } finally { estacionsVa = false; }
}
// Com la resta de fitxes: amb la ruta volant, el toc només la para; amb l'hivern en moviment, el para i surt la d'aquell dia
function obreEstacio(e) { aturaGir(); const a = mou && mou.actiu(); if (a) { a.para(); if (a.tipus === 'vol') { return; } } estacions.obre(e); }
$('n3-est').addEventListener('change', () => { if (estacions) { estacions.posaDia(); } else if (mapa) { activaEstacions(); } });
function activaTocCims() {
  mapa.on('click', CIMS, (e) => {
    if (!e.features || !e.features[0]) { return; }
    if (mapa.getLayer('cams') && mapa.queryRenderedFeatures(e.point, { layers: ['cams'] }).length) { return; }   // la webcam, a sobre
    if (estacions && estacions.sota(e.point)) { return; }
    const f = e.features[0], a = mou && mou.actiu(); aturaGir(); if (a && a.tipus === 'vol') { return; } unToc(() => obreCim(f));
  });
  if (!MOBIL) {
    mapa.on('mouseenter', CIMS, () => { mapa.getCanvas().style.cursor = 'pointer'; carregaLlocs(); });
    mapa.on('mouseleave', CIMS, () => { mapa.getCanvas().style.cursor = ''; });
  }
}

// ---------- Mòbil: la pestanya «Mapa 3D» porta al mapa ----------
// Tocar la pestanya on ja ets torna a dalt de tot (comu.js); en aquesta pàgina, la pestanya és el mapa: primer hi porta
// (just sota la capçalera fina) i, si ja hi ets, llavors sí que torna a dalt
document.addEventListener('click', (e) => {
  const a = e.target.closest && e.target.closest('.barra-app a[aria-current="page"]');
  if (!a || !window.fullApp || !window.fullApp.actiu()) { return; }
  const cx = escena;
  const mini = document.querySelector('.cap-mini'), dalt = mini ? mini.getBoundingClientRect().height : 0;
  const dy = cx.getBoundingClientRect().top - dalt - 8;
  if (Math.abs(dy) < 12) { return; }   // ja hi ets: comu.js torna a dalt
  e.preventDefault(); e.stopImmediatePropagation();
  window.scrollTo({ top: Math.max(0, window.scrollY + dy), behavior: reduit ? 'auto' : 'smooth' });
}, true);

// ---------- Inici ----------
llegenda();
if (!suportaWebGL()) {
  $('n3-carrega').innerHTML = '<span>Aquest navegador no pot mostrar gràfics 3D (WebGL).</span>';
} else {
  const u = llegeixURL();
  if (u.lat == null) { const l = LLOCS[0]; Object.assign(u, { lat: l.lat, lon: l.lon, nom: l.nom, b: l.b, p: l.p, zm: zoomVista(l) }); }
  if (u.capa && (window.Terreny || u.capa === 'gruix')) { E.capa = u.capa; const r = document.querySelector('input[name="n3-capa"][value="' + u.capa + '"]'); if (r) { r.checked = true; } }
  if (u.fons) { E.fons = u.fons; const r = document.querySelector('input[name="n3-fons"][value="' + u.fons + '"]'); if (r) { r.checked = true; } }
  u.provisional = !u.nom; posaNom(u.nom || tx('Pirineu català'), u);   // d'un enllaç amb un lloc sense nom: el que hi ha a tocar del centre
  // Només un enllaç històric necessita la cronologia abans de crear el mapa.
  const historicInicial = u.clau || u.cmp ? carregaHistoric() : null;
  // El relleu i la neu central ja es poden demanar mentre es llegeixen les altres regions.
  const centre = ml.MercatorCoordinate.fromLngLat([u.lon, u.lat]);
  const z = Math.min(13, Math.floor(u.zm)), n = 2 ** z;
  treballadors[0].w.postMessage({ tipus: 'anticipa', base: document.baseURI,
    relleu: z >= 12 ? [z, Math.floor(centre.x * n), Math.floor(centre.y * n)] : null });
  const central = (parts) => {
    if (!historicInicial && u.zm >= 12 && !u.capa) { anticipaNeu(u, parts); }
  };
  const actualInicial = json('dades/actual.json').then(actual => {
    const m = actual.est?.mapa || actual.mapa;
    central((m.capes.neu_parts || []).map(p => ({ ...p, url: p.fitxer + '?v=' + encodeURIComponent(m.v || m.data) })));
    return actual;
  });
  const regioInicial = async R => { const g = await carregaRegio(R); if (g) { central(g.parts); } return g; };
  const relleuInicial = relleuPropi();
  let totes;
  const regionsInicials = Promise.all(REGIONS.map(regioInicial)).then(l => (totes = l));
  Promise.all([actualInicial, historicInicial, relleuInicial]).then(async ([actual, dates, ir]) => {
    const [[s, o], [nord, e]] = actual.mapa.limits;
    // Si una regió triga, la càmera de prop ja cap dins el mapa central.
    // Les vistes amples, altres regions, capes i dates esperen com sempre.
    const aProp = !historicInicial && !u.capa && u.zm >= 12 && u.lat >= s && u.lat <= nord && u.lon >= o && u.lon <= e;
    if (!aProp) { await regionsInicials; }
    avisaTots({ tipus: 'config', base: document.baseURI, dem: DEM, orto: ICGC + 'orto/MON3857NW/{z}/{x}/{y}.png', idxRel: ir, cau: Math.round(400 / N_TREB) });
    E.actual = actual; if (window.marcaReserva) { window.marcaReserva(actual); }
    E.avuiData = actual.mapa.data;
    const m = (actual.est && actual.est.mapa) || actual.mapa, v = '?v=' + encodeURIComponent(m.v || m.data);   // amb les zones de l'est, si en tenen, de la imatge més nova
    const parts = (m.capes.neu_parts && m.capes.neu_parts.length) ? m.capes.neu_parts : [{ fitxer: m.capes.neu, limits: m.limits }];
    // L'última és la del mapa de tot el web, a 20 m; les altres, anteriors
    const z = actual.zones && actual.zones[TOTA];
    E.ara = { d: E.avuiData, ara: true, km2: z && z.neu_est_ha != null ? z.neu_est_ha / 100 : null, clara: actual.visible >= CLARA, nota: notaVisibilitat(actual.visible) };
    E.hivern = anyHivern(E.avuiData);
    const posaRegions = regions => {
      E.regions = regions.filter(Boolean);
      capes.avui = { parts: parts.map((p) => ({ url: p.fitxer + v, limits: p.limits })).concat(...E.regions.map((g) => g.parts)), suau: false }; enviaCapa('avui');
    };
    if (totes) { posaRegions(totes); creaMapa(u); }
    else {
      E.esperaRegions = regionsInicials.then(regions => {
        posaRegions(regions);
        // setTiles recarregaria totes les peces que ja esperen la neu.
        // Abans de la metadada, MapLibre agafa els límits d'_options.
        // Després, hasTile consulta la capsa projectada de tileBounds.
        const amplia = () => {
          const font = mapa.getSource('neu'), limits = estil(E.actual.mapa.limits).sources.neu.bounds;
          font._options.bounds = limits;
          const ajusta = () => {
            if (font.bounds === limits || !font.tileBounds) { return; }
            font.tileBounds = new font.tileBounds.constructor(limits, font.minzoom, font.maxzoom, mapa.style.projection.worldCoordinateHelper);
            font.bounds = limits;
          };
          if (font.loaded()) { ajusta(); } else { font.once('data', ajusta); }
          mapa.setMaxBounds(limitsEscena());   // També torna a triar les peces amb els límits nous.
        };
        if (mapa.getSource('neu')) { amplia(); } else { mapa.once('style.load', amplia); }
        E.esperaRegions = null;
      });
      creaMapa(u);
      await E.esperaRegions;
    }
    posaHistoric(dates || []); triaData(E.ara);
    if (!u.nom) { revisaNom(); }
    if (u.clau && u.clau !== E.avuiData) { obreDia(u.clau); }
  }).catch(() => {
    const c = $('n3-carrega'); c.innerHTML = '<span>No s\'ha pogut carregar la neu.</span>';
    const re = document.createElement('button'); re.type = 'button'; re.className = 'reintenta'; re.textContent = t('Torna-ho a provar');
    re.addEventListener('click', () => location.reload()); c.append(re);
  });
}
window.addEventListener('hashchange', () => {
  const u = llegeixURL();
  if (!mapa || u.lat == null) { return; }
  // Un enllaç amb una altra data, capa, fons o comparació, obert a la mateixa pestanya: es carrega sencer
  const k = compara && compara.estat, dia = u.clau && u.clau !== E.avuiData ? u.clau : 'avui';
  if (dia !== E.clau || (u.capa || 'cap') !== E.capa || (u.fons || 'orto') !== E.fons || (u.cmp ? u.cmp.a + u.cmp.b : '') !== (k ? k.a + k.b : '')) { location.reload(); return; }
  const c = mapa.getCenter();
  if (Math.abs(u.lat - c.lat) > 1e-3 || Math.abs(u.lon - c.lng) > 1e-3 || Math.abs(u.zm - mapa.getZoom()) > 0.05 || Math.abs(((u.b - mapa.getBearing()) % 360 + 540) % 360 - 180) > 1 || Math.abs(u.p - mapa.getPitch()) > 1) { mapa.jumpTo({ center: [u.lon, u.lat], zoom: u.zm, bearing: u.b, pitch: u.p }); if (u.nom) { posaNom(u.nom, u); } }
});
