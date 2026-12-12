// Pàgina «Neu en 3D» (neu3d.html): mapa 3D de tot el Pirineu amb navegació lliure (MapLibre GL).
//   Relleu: Terrain Tiles (AWS Open Data, a Europa EU-DEM de Copernicus), en peces que es baixen segons on miris
//   Neu d'avui: les mateixes peces de 20 m (dades/neu/neu_*.png) que tots els mapes d'avui, tallades en
//     tessel·les al navegador (protocol neu://) i dibuixades píxel a píxel, sense difuminar
//   Setmanes anteriors: els mapes setmanals del timelapse (~150 m)
//   Fons opcionals: ortofoto i topogràfic en grisos de l'ICGC. Noms dels cims: OpenStreetMap (dades/cims.json)
// Enllaç per compartir: #ll=lat,lon&zm=zoom&b=orientació&p=inclinació&d=data (també accepta #z=zona)
import * as ml from './vendor/maplibre/maplibre-gl.mjs';

const MESOS = ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'];
const $ = (id) => document.getElementById(id);
const nf = (x, d) => Number(x).toLocaleString('ca-ES', { maximumFractionDigits: d || 0 });
const dataCat = (iso) => { const p = String(iso).slice(0, 10).split('-'); return Number(p[2]) + ' ' + MESOS[Number(p[1]) - 1]; };
const json = (u) => fetch(u).then((r) => { if (!r.ok) { throw new Error(r.status); } return r.json(); });
const reduit = matchMedia('(prefers-reduced-motion: reduce)').matches;
const MOBIL = Math.min(screen.width, screen.height) < 700;
const LANG = (document.documentElement.lang || 'ca').slice(0, 2);
const mercY = (lat) => { const r = lat * Math.PI / 180; return Math.log(Math.tan(Math.PI / 4 + r / 2)); };

// Llocs per començar (un o dos per zona nivoclimàtica)
const LLOCS = [
  { nom: 'Sant Maurici i els Encantats', lat: 42.582, lon: 1.000, zona: 'Pallaresa' },
  { nom: "Pica d'Estats", lat: 42.666, lon: 1.398, zona: 'Pallaresa' },
  { nom: 'Aigüestortes', lat: 42.573, lon: 0.944, zona: 'Ribagorçana - Vall Fosca' },
  { nom: 'Montarto i la Restanca', lat: 42.660, lon: 0.870, zona: 'Aran - Franja Nord de la Pallaresa' },
  { nom: 'Puigpedrós', lat: 42.480, lon: 1.790, zona: 'Perafita - Puigpedrós' },
  { nom: 'Cadí', lat: 42.290, lon: 1.650, zona: 'Vessant Nord del Cadí - Moixeró' },
  { nom: 'Vall de Núria', lat: 42.397, lon: 2.153, zona: 'Ter - Freser' },
  { nom: 'Pedraforca', lat: 42.239, lon: 1.703, zona: 'Prepirineu' }
];
const LLETRES = LANG === 'en' ? { N: 'N', E: 'E', S: 'S', O: 'W' } : { N: 'N', E: 'E', S: 'S', O: 'O' };

const ICGC = 'https://geoserveis.icgc.cat/servei/catalunya/mapa-base/wmts/';
const ATR_ICGC = '© <a href="https://www.icgc.cat/" target="_blank" rel="noopener">ICGC</a>';
const DEM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
const ATR_DEM = 'Relleu: Copernicus GLO-30 © DLR, Airbus; <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noopener">Terrain Tiles</a> (EU-DEM © Copernicus)';
const ATR_NEU = 'Neu: Sentinel-2 © Copernicus';
const ATR_OSM = 'Cims: © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';

const E = { actual: null, clau: 'avui', dates: [], play: null, avuiData: null, mode: 'real', fons: 'relleu', gira: null };

// =================== TESSEL·LES DE NEU I DE RELLEU (en un treballador, neu3d-tesseles.js) ===================
// Les fa un Worker perquè el fil principal quedi lliure per dibuixar el mapa mentre gires o t'apropes.
const capes = {};   // clau -> { parts: [{url, limits}], suau }
const treballador = new Worker(new URL('neu3d-tesseles.js?v=1', import.meta.url));
const pendents = new Map();
let idTessela = 0;
treballador.onmessage = (e) => { const p = pendents.get(e.data.id); if (!p) { return; } pendents.delete(e.data.id); if (e.data.error) { p.ko(new Error(e.data.error)); } else { p.ok({ data: e.data.bm }); } };
function demanaTessela(params, abort) {
  return new Promise((ok, ko) => {
    const id = ++idTessela; pendents.set(id, { ok, ko });
    treballador.postMessage({ tipus: 'tessel·la', id, url: params.url });
    abort.signal.addEventListener('abort', () => { if (pendents.delete(id)) { ko(new DOMException('Aborted', 'AbortError')); } });
  });
}
function enviaCapa(clau) { const c = capes[clau]; if (c) { treballador.postMessage({ tipus: 'capa', clau, parts: c.parts, suau: c.suau }); } }
ml.addProtocol('neu', demanaTessela);
ml.addProtocol('dem', demanaTessela);
let versioNeu = 0;
const urlNeu = (clau) => 'neu://' + clau + '/' + E.mode + versioNeu + '/{z}/{x}/{y}';

// =================== NOMS DELS CIMS ===================
// Rètols fets al navegador (sense fonts externes); el mapa tria quins hi caben (els més alts primer)
// Nivells: [zoom a partir del qual surten, altitud mínima]. Els rètols dels nivells alts es pinten a sobre
const NIVELLS = [[13.2, -1], [12.2, 2300], [11, 2700], [7, 3000]];
function nivellCim(ele) { let k = 0; NIVELLS.forEach((n, i) => { if (ele != null && ele >= n[1]) { k = i; } }); return k; }
// Només els cims amb altitud i, de cada grup d'antecims a menys de 600 m, el més alt: col·locar milers de rètols
// sobre el relleu a cada fotograma era el que més alentia el mapa
function cimsGeo(llista) {
  // Menys rètols = gir més fluid: un cim per cada 0,6 km (≥2700 m), 1 km (≥2300 m) o 1,5 km (la resta)
  const tria = [], cel = {}, G = 1.5, kx = 111.32 * Math.cos(42.5 * Math.PI / 180), ky = 110.574;
  llista.forEach((c, i) => {   // ja ve ordenat de més alt a més baix
    if (c[3] == null || c[3] < 1200) { return; }
    const D = c[3] >= 2700 ? 0.6 : c[3] >= 2300 ? 1 : 1.5;
    const X = c[2] * kx, Y = c[1] * ky, gx = Math.floor(X / G), gy = Math.floor(Y / G);
    for (let a = -1; a <= 1; a++) { for (let b = -1; b <= 1; b++) { const l = cel[(gx + a) + ',' + (gy + b)]; if (l && l.some((q) => Math.hypot(q[0] - X, q[1] - Y) < D)) { return; } } }
    (cel[gx + ',' + gy] = cel[gx + ',' + gy] || []).push([X, Y]);
    tria.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [c[2], c[1]] }, properties: { i, niv: nivellCim(c[3]), ord: -c[3] } });
  });
  return { type: 'FeatureCollection', features: tria };
}
let cimsLlista = [];
function retol(nom, ele) {
  const dpr = 2, fN = 13 * dpr, fA = 11 * dpr, pad = 6 * dpr, punta = 5 * dpr;
  const cv = document.createElement('canvas'), cx = cv.getContext('2d');
  const tA = ele != null ? nf(ele) + ' m' : '';
  cx.font = '600 ' + fN + 'px system-ui, sans-serif'; const wN = cx.measureText(nom).width;
  cx.font = fA + 'px system-ui, sans-serif'; const wA = tA ? cx.measureText(tA).width : 0;
  const gap = tA ? 5 * dpr : 0, w = Math.ceil(wN + gap + wA + pad * 2), hc = Math.round(fN * 1.6), h = hc + punta;
  cv.width = w; cv.height = h;
  const r = hc / 2;
  cx.fillStyle = 'rgba(10,22,40,.82)';
  cx.beginPath(); cx.moveTo(r, 0); cx.lineTo(w - r, 0); cx.arc(w - r, r, r, -Math.PI / 2, Math.PI / 2); cx.lineTo(w / 2 + punta, hc);
  cx.lineTo(w / 2, h); cx.lineTo(w / 2 - punta, hc); cx.lineTo(r, hc); cx.arc(r, r, r, Math.PI / 2, Math.PI * 1.5); cx.fill();
  cx.textBaseline = 'middle';
  cx.fillStyle = '#fff'; cx.font = '600 ' + fN + 'px system-ui, sans-serif'; cx.fillText(nom, pad, hc / 2 + dpr);
  if (tA) { cx.fillStyle = '#c7d7ee'; cx.font = fA + 'px system-ui, sans-serif'; cx.fillText(tA, pad + wN + gap, hc / 2 + dpr); }
  return cx.getImageData(0, 0, w, h);
}

// =================== MAPA ===================
const caixa = $('n3-escena');
function suportaWebGL() { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } }

let mapa = null;
function estil(limits) {
  const bounds = [limits[0][1], limits[0][0], limits[1][1], limits[1][0]];
  return {
    version: 8,
    sources: {
      dem: { type: 'raster-dem', tiles: ['dem://{z}/{x}/{y}'], encoding: 'terrarium', tileSize: 256, maxzoom: 13, attribution: ATR_DEM },
      demo: { type: 'raster-dem', tiles: ['dem://{z}/{x}/{y}'], encoding: 'terrarium', tileSize: 256, maxzoom: 13 },
      orto: { type: 'raster', tiles: [ICGC + 'orto/MON3857NW/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 19, attribution: ATR_ICGC },
      topo: { type: 'raster', tiles: [ICGC + 'topografic-gris/MON3857NW/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 18, attribution: ATR_ICGC },
      neu: { type: 'raster', tiles: [urlNeu('avui')], tileSize: 256, minzoom: 6, maxzoom: 13, bounds, attribution: ATR_NEU },
      cims: { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, attribution: ATR_OSM }
    },
    layers: [
      { id: 'fons', type: 'background', paint: { 'background-color': '#9aa37f' } },
      // Colors segons l'altitud: prat a les valls, roca als cims (sense pretendre ser una ortofoto)
      { id: 'altitud', type: 'color-relief', source: 'demo', paint: { 'color-relief-color': ['interpolate', ['linear'], ['elevation'],
        0, '#86965f', 900, '#8e9b63', 1600, '#99a06f', 2100, '#a39d84', 2600, '#a8a195', 3200, '#b0aca6'] } },
      { id: 'orto', type: 'raster', source: 'orto', layout: { visibility: 'none' } },
      { id: 'topo', type: 'raster', source: 'topo', layout: { visibility: 'none' }, paint: { 'raster-saturation': -1 } },
      { id: 'neu', type: 'raster', source: 'neu', paint: { 'raster-fade-duration': 0 } },
      // L'ombrejat va per sobre de la neu: així la neu també té relleu
      { id: 'ombra', type: 'hillshade', source: 'demo', paint: { 'hillshade-method': 'igor', 'hillshade-illumination-direction': 315,
        'hillshade-exaggeration': 0.5, 'hillshade-shadow-color': '#33425a', 'hillshade-highlight-color': 'rgba(255,255,255,0.5)' } },
      ...NIVELLS.map((n, k) => ({ id: 'cims' + k, type: 'symbol', source: 'cims', minzoom: n[0], filter: ['==', ['get', 'niv'], k],
        layout: { 'icon-image': ['concat', 'cim:', ['to-string', ['get', 'i']]], 'icon-anchor': 'bottom', 'icon-padding': MOBIL ? 6 : 10,
          'symbol-sort-key': ['get', 'ord'], 'icon-allow-overlap': false } }))
    ],
    sky: { 'sky-color': '#4f7fb3', 'horizon-color': '#c9dcee', 'fog-color': '#d9e4ee', 'sky-horizon-blend': 0.6,
      'horizon-fog-blend': 0.7, 'fog-ground-blend': 0.3, 'atmosphere-blend': 0 },
    terrain: { source: 'dem', exaggeration: 1 }
  };
}

function creaMapa(inici) {
  const lim = E.actual.mapa.limits;
  mapa = new ml.Map({
    container: caixa, style: estil(lim), center: [inici.lon, inici.lat], zoom: inici.zm, bearing: inici.b, pitch: inici.p,
    maxPitch: 75, minZoom: 7.5, maxZoom: 16.5,
    maxBounds: [[lim[0][1] - 0.6, lim[0][0] - 0.4], [lim[1][1] + 0.6, lim[1][0] + 0.4]],
    attributionControl: { compact: true }, fadeDuration: 300, pixelRatio: Math.min(window.devicePixelRatio || 1, MOBIL ? 1.5 : 2)
  });
  mapa.addControl(new ml.NavigationControl({ visualizePitch: true }), 'top-right');
  mapa.addControl(new ml.FullscreenControl({ container: document.querySelector('.n3-escena-caixa') }), 'top-right');
  mapa.setMissingStyleImageResolver(async (id) => {
    const m = /^cim:(\d+)$/.exec(id), c = m && cimsLlista[Number(m[1])];
    // Una mica més petits que la mida real: en perspectiva, els de davant creixen
    if (c && !mapa.hasImage(id)) { mapa.addImage(id, retol(c[0], c[3]), { pixelRatio: MOBIL ? 2.9 : 2.25 }); }
  });
  mapa.on('load', () => {
    $('n3-carrega').hidden = true;
    // Atribució plegada (es desplega amb la «i») perquè no tapi el mapa al mòbil
    const at = caixa.querySelector('.maplibregl-ctrl-attrib'); if (at) { at.classList.remove('maplibregl-compact-show'); at.removeAttribute('open'); }
    json('dades/cims.json').then((d) => { cimsLlista = d.cims || []; mapa.getSource('cims').setData(cimsGeo(cimsLlista)); }).catch(() => {});
    aplicaFons(); aplicaCims();
  });
  mapa.on('moveend', desaURL);
  ['dragstart', 'wheel', 'touchstart', 'mousedown'].forEach((ev) => mapa.on(ev, (e) => { if (e.originalEvent) { aturaGir(); } }));
  mapa.on('error', (e) => { if (e && e.error && /terrarium|elevation/.test(String(e.error.url || e.error.message || ''))) { avisRelleu(); } });
}
let avisat = false;
function avisRelleu() { if (avisat) { return; } avisat = true; $('n3-avis').hidden = false; }

// ---------- Opcions ----------
function aplicaFons() {
  if (!mapa || !mapa.isStyleLoaded()) { return; }
  const f = E.fons;
  mapa.setLayoutProperty('orto', 'visibility', f === 'orto' ? 'visible' : 'none');
  mapa.setLayoutProperty('topo', 'visibility', f === 'topo' ? 'visible' : 'none');
  mapa.setLayoutProperty('altitud', 'visibility', f === 'relleu' ? 'visible' : 'none');
  // Sobre l'ortofoto (que ja té ombres) l'ombrejat va molt fluix
  mapa.setPaintProperty('ombra', 'hillshade-exaggeration', f === 'orto' ? 0.12 : f === 'topo' ? 0.35 : 0.5);
}
document.querySelectorAll('input[name="n3-fons"]').forEach((r) => r.addEventListener('change', () => { if (r.checked) { E.fons = r.value; aplicaFons(); desaURL(); } }));
$('n3-exag').addEventListener('change', (e) => { if (mapa) { mapa.setTerrain({ source: 'dem', exaggeration: e.target.checked ? 1.5 : 1 }); } });
$('n3-mode').addEventListener('change', (e) => { E.mode = e.target.checked ? 'mapa' : 'real'; refesNeu(); llegenda(); });
function aplicaCims() { if (mapa && mapa.isStyleLoaded()) { NIVELLS.forEach((n, k) => mapa.setLayoutProperty('cims' + k, 'visibility', $('n3-cims').checked ? 'visible' : 'none')); } }
$('n3-cims').addEventListener('change', aplicaCims);
function refesNeu() { versioNeu++; if (mapa && mapa.getSource('neu')) { mapa.getSource('neu').setTiles([urlNeu(E.clau)]); } }
function llegenda() {
  const q = (c) => '<i style="background:' + c + '"></i>';
  $('n3-llegenda').innerHTML = E.mode === 'mapa'
    ? '<span>' + q('#1d4ed8') + 'Neu</span><span>' + q('#93c5fd') + 'Clapes de neu</span><span>' + q('#fcd34d') + 'Núvol: no es veu</span>'
    : '<span>' + q('#f6f9ff') + 'Neu</span><span>' + q('#c7cfd4') + 'Clapes de neu</span><span>' + q('#e8cf63') + 'Núvol: no es veu</span>';
}

// ---------- Mira els vessants / gira sola ----------
const RUMB = { S: 0, O: 90, N: 180, E: 270 };   // per veure els vessants que miren al sud, mires cap al nord
document.querySelectorAll('.v3d-mira button').forEach((b) => {
  b.textContent = LLETRES[b.dataset.c];
  b.addEventListener('click', () => { aturaGir(); if (mapa) { mapa.easeTo({ bearing: RUMB[b.dataset.c], pitch: Math.max(mapa.getPitch(), 55), duration: reduit ? 0 : 900 }); } });
});
function aturaGir() {
  if (E.gira) { cancelAnimationFrame(E.gira); E.gira = null; }
  $('n3-gira').setAttribute('aria-pressed', 'false');
}
$('n3-gira').addEventListener('click', () => {
  if (E.gira) { aturaGir(); return; }
  $('n3-gira').setAttribute('aria-pressed', 'true');
  let t0 = performance.now();
  const pas = (t) => { if (!mapa) { return; } mapa.setBearing(mapa.getBearing() + (t - t0) * 0.006); t0 = t; E.gira = requestAnimationFrame(pas); };
  E.gira = requestAnimationFrame(pas);
});

// ---------- Llocs ----------
const sel = $('n3-lloc');
sel.innerHTML = '<option value="">Vés a…</option>' + LLOCS.map((l, i) => '<option value="' + i + '">' + l.nom + '</option>').join('');
sel.addEventListener('change', () => {
  const l = LLOCS[Number(sel.value)]; if (!l || !mapa) { return; }
  aturaGir();
  mapa.flyTo({ center: [l.lon, l.lat], zoom: MOBIL ? 12.2 : 12.6, pitch: 62, bearing: mapa.getBearing(), duration: reduit ? 0 : 2200, essential: true });
  $('n3-nom').textContent = l.nom;
});

// ---------- Dates ----------
function carregaDates() {
  return json('dades/timelapse/index.json').then((idx) => {
    const anys = Object.keys(idx.temporades || {}).sort(), fr = anys.length ? idx.temporades[anys[anys.length - 1]] : [];
    capes._tl = idx;
    return fr.filter((f) => f.f && !f.amaga).slice(-8).map((f) => ({ d: f.d, url: f.f + '?v=' + (idx.v || 1), ara: !!f.ara, km2: f.neu_ha != null ? f.neu_ha / 100 : null }));
  }).catch(() => []);
}
function pintaBarres() {
  const cont = $('n3-barres'), max = Math.max(1, ...E.dates.map((d) => d.km2 || 0));
  cont.innerHTML = E.dates.map((d, i) => {
    const alt = d.km2 == null ? 0 : Math.max(3, d.km2 / max * 100);
    const act = (d.ara && E.clau === 'avui') || E.clau === d.d;
    return '<button type="button" class="n3-barra-d' + (act ? ' activa' : '') + '" data-i="' + i + '" aria-pressed="' + act + '">' +
      '<span class="n3-valor">' + (d.km2 == null ? '–' : nf(d.km2) + ' km²') + '</span>' +
      '<span class="n3-col"><i style="height:' + alt + '%"></i></span>' +
      '<span class="n3-dia">' + (d.ara ? 'Avui' : dataCat(d.d)) + '</span></button>';
  }).join('');
  cont.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { atura(); triaData(E.dates[Number(b.dataset.i)]); }));
}
function triaData(d) {
  if (!d) { return; }
  const clau = d.ara ? 'avui' : d.d;
  if (!capes[clau]) { capes[clau] = { parts: [{ url: d.url, limits: capes._tl.limits }], suau: true }; enviaCapa(clau); }
  E.clau = clau;
  if (mapa && mapa.getSource('neu')) { mapa.getSource('neu').setTiles([urlNeu(clau)]); }
  $('n3-data').innerHTML = d.ara
    ? '<b>Avui</b> · Sentinel-2, ' + dataCat(E.avuiData) + ' · 20 m'
    : '<b>' + dataCat(d.d) + '</b> · <span>mapa setmanal de dies clars (~150 m)</span>';
  $('n3-data').classList.toggle('passat', !d.ara);
  pintaBarres(); desaURL();
}
function atura() {
  if (E.play) { clearTimeout(E.play); E.play = null; }
  $('n3-play').setAttribute('aria-pressed', 'false'); $('n3-play').textContent = '▶ Passa les setmanes';
}
$('n3-play').addEventListener('click', () => {
  if (E.play) { atura(); return; }
  $('n3-play').setAttribute('aria-pressed', 'true'); $('n3-play').textContent = '❚❚ Atura';
  let i = 0;
  const pas = () => { triaData(E.dates[i]); i++; if (i >= E.dates.length) { E.play = null; atura(); return; } E.play = setTimeout(pas, reduit ? 2500 : 1600); };
  E.play = setTimeout(pas, 10);
});

// ---------- Enllaç per compartir ----------
function desaURL() {
  if (!mapa) { return; }
  const c = mapa.getCenter();
  let hs = '#ll=' + c.lat.toFixed(4) + ',' + c.lng.toFixed(4) + '&zm=' + mapa.getZoom().toFixed(2) + '&b=' + Math.round(mapa.getBearing()) + '&p=' + Math.round(mapa.getPitch());
  if (E.clau !== 'avui') { hs += '&d=' + E.clau; }
  if (E.fons !== 'relleu') { hs += '&f=' + E.fons; }
  history.replaceState(null, '', hs);
}
$('n3-comparteix').addEventListener('click', () => {
  desaURL();
  const b = $('n3-comparteix'), url = location.href;
  const fet = () => { b.textContent = 'Enllaç copiat ✓'; setTimeout(() => { b.textContent = 'Copia l\'enllaç'; }, 2000); };
  if (navigator.share && matchMedia('(max-width: 700px)').matches) { navigator.share({ title: document.title, url }).catch(() => {}); return; }
  if (navigator.clipboard) { navigator.clipboard.writeText(url).then(fet, fet); } else { fet(); }
});
function llegeixURL() {
  const p = {}; location.hash.slice(1).split('&').forEach((kv) => { const i = kv.indexOf('='); if (i > 0) { p[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1)); } });
  const out = { zm: MOBIL ? 11.8 : 12.2, b: 0, p: 60 };
  if (p.ll) { const a = p.ll.split(',').map(Number); if (a.length === 2 && a.every(isFinite)) { out.lat = a[0]; out.lon = a[1]; } }
  if (p.z) {
    const l = LLOCS.find((x) => x.zona === p.z);
    if (l) { out.lat = l.lat; out.lon = l.lon; out.nom = l.nom; } else { out.lat = 42.5; out.lon = 1.45; out.zm = MOBIL ? 8.4 : 9; out.p = 45; out.nom = 'Pirineu català'; }   // tot el Pirineu
  }
  if (p.zm && isFinite(p.zm)) { out.zm = Number(p.zm); }
  if (p.b && isFinite(p.b)) { out.b = Number(p.b); }
  if (p.p && isFinite(p.p)) { out.p = Number(p.p); }
  if (p.d && /^\d{4}-\d\d-\d\d$/.test(p.d)) { out.clau = p.d; }
  if (p.f === 'orto' || p.f === 'topo') { out.fons = p.f; }
  if (out.lat != null && !out.nom) { const l = LLOCS.find((x) => Math.abs(x.lat - out.lat) < 2e-3 && Math.abs(x.lon - out.lon) < 2e-3); if (l) { out.nom = l.nom; } }
  return out;
}

// ---------- Inici ----------
llegenda();
if (!suportaWebGL()) {
  $('n3-carrega').innerHTML = '<span>Aquest navegador no pot mostrar gràfics 3D (WebGL).</span>';
} else {
  const u = llegeixURL();
  if (u.lat == null) { u.lat = LLOCS[0].lat; u.lon = LLOCS[0].lon; u.nom = LLOCS[0].nom; }
  if (u.fons) { E.fons = u.fons; const r = document.querySelector('input[name="n3-fons"][value="' + u.fons + '"]'); if (r) { r.checked = true; } }
  $('n3-nom').textContent = u.nom || 'Pirineu català';
  Promise.all([json('dades/actual.json'), carregaDates(), json('dades/relleu/index.json').catch(() => null)]).then(([actual, dates, ir]) => {
    treballador.postMessage({ tipus: 'config', base: document.baseURI, dem: DEM, idxRel: ir });
    E.actual = actual;
    const m = actual.mapa, v = '?v=' + encodeURIComponent(m.data);
    E.avuiData = m.data;
    const parts = (m.capes.neu_parts && m.capes.neu_parts.length) ? m.capes.neu_parts : [{ fitxer: m.capes.neu, limits: m.limits }];
    capes.avui = { parts: parts.map((p) => ({ url: p.fitxer + v, limits: p.limits })), suau: false }; enviaCapa('avui');
    E.dates = dates;
    if (!E.dates.length || !E.dates[E.dates.length - 1].ara) { E.dates.push({ d: E.avuiData, ara: true, km2: null }); }
    creaMapa(u);
    const d = u.clau && E.dates.find((x) => x.d === u.clau && !x.ara);
    triaData(d || E.dates[E.dates.length - 1]);
  }).catch(() => { $('n3-carrega').innerHTML = '<span>No s\'ha pogut carregar la neu. Torna-ho a provar.</span>'; });
}
window.addEventListener('hashchange', () => {
  const u = llegeixURL();
  if (!mapa || u.lat == null) { return; }
  const c = mapa.getCenter();
  if (Math.abs(u.lat - c.lat) > 1e-3 || Math.abs(u.lon - c.lng) > 1e-3) { mapa.jumpTo({ center: [u.lon, u.lat], zoom: u.zm, bearing: u.b, pitch: u.p }); if (u.nom) { $('n3-nom').textContent = u.nom; } }
});
