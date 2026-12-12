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

// =================== CAPA DE NEU EN TESSEL·LES (neu://clau/z/x/y) ===================
// Cada tessel·la es retalla de les imatges grans (Web Mercator) i es pinta amb els colors de la vista.
const imatges = {};
const imatge = (u) => imatges[u] || (imatges[u] = new Promise((ok, ko) => { const im = new Image(); im.onload = () => ok(im); im.onerror = ko; im.src = u; }));
const capes = {};   // clau -> { parts: [{url, limits}], suau }
const COLORS = {
  real: { neu: [247, 250, 255, 255], clapes: [236, 242, 250, 150], nuvol: [250, 204, 21, 120] },
  mapa: { neu: [29, 78, 216, 235], clapes: [147, 197, 253, 220], nuvol: [250, 204, 21, 170] }
};
function classe(r, g, b, a, suau) {
  if (a < (suau ? 110 : 40)) { return null; }
  if (b > r + 40) { return r < 100 ? 'neu' : 'clapes'; }
  if (r > 150 && g > 120 && b < 140) { return 'nuvol'; }
  return null;
}
async function tesselaNeu(params) {
  const m = params.url.match(/^neu:\/\/([^/]+)\/([^/]+)\/(\d+)\/(\d+)\/(\d+)/);
  const capa = m && capes[m[1]];
  // 512 px per tessel·la: la vora de la neu s'interpola i es talla a mig camí, i queda neta en lloc d'escales de píxels
  const T = 512, c = new OffscreenCanvas(T, T), cx = c.getContext('2d', { willReadFrequently: true });
  if (capa) {
    const z = Number(m[3]), x = Number(m[4]), y = Number(m[5]), n = Math.pow(2, z);
    const lon0 = x / n * 360 - 180, lon1 = (x + 1) / n * 360 - 180;
    const my0 = Math.PI * (1 - 2 * y / n), my1 = Math.PI * (1 - 2 * (y + 1) / n);   // Mercator (nord, sud)
    cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = 'high';
    for (const p of capa.parts) {
      const l = p.limits, pn = mercY(l[1][0]), ps = mercY(l[0][0]);
      if (l[1][1] <= lon0 || l[0][1] >= lon1 || pn <= my1 || ps >= my0) { continue; }
      let im; try { im = await imatge(p.url); } catch (e) { continue; }
      const W = im.naturalWidth, H = im.naturalHeight;
      // Rectangle de la imatge que cau dins la tessel·la, i on va dins la tessel·la
      const sx = (lon0 - l[0][1]) / (l[1][1] - l[0][1]) * W, sx1 = (lon1 - l[0][1]) / (l[1][1] - l[0][1]) * W;
      const sy = (pn - my0) / (pn - ps) * H, sy1 = (pn - my1) / (pn - ps) * H;
      cx.drawImage(im, sx, sy, sx1 - sx, sy1 - sy, 0, 0, T, T);
    }
    const d = cx.getImageData(0, 0, T, T), px = d.data, pal = COLORS[E.mode];
    for (let k = 0; k < px.length; k += 4) {
      const cl = classe(px[k], px[k + 1], px[k + 2], px[k + 3], true), col = cl && pal[cl];
      if (col) { px[k] = col[0]; px[k + 1] = col[1]; px[k + 2] = col[2]; px[k + 3] = col[3]; } else { px[k + 3] = 0; }
    }
    cx.putImageData(d, 0, 0);
  }
  return { data: await createImageBitmap(c) };
}
ml.addProtocol('neu', tesselaNeu);
let versioNeu = 0;
const urlNeu = (clau) => 'neu://' + clau + '/' + E.mode + versioNeu + '/{z}/{x}/{y}';

// =================== RELLEU (dem://z/x/y) ===================
// On tenim el relleu Copernicus GLO-30 del web (dades/relleu, ~30 m, zones d'alta muntanya) es fa servir aquest,
// que és més nítid; on no n'hi ha (valls baixes, fora del mapa), les Terrain Tiles d'AWS. Codificació Terrarium.
let idxRel = null;
const pecesRel = {};
function pecaRel(k) {
  if (pecesRel[k] !== undefined) { return pecesRel[k]; }
  if (idxRel.peces.indexOf(k) < 0) { return (pecesRel[k] = Promise.resolve(null)); }
  return (pecesRel[k] = imatge('dades/relleu/r_' + k + '.webp').then((im) => {
    const c = new OffscreenCanvas(im.naturalWidth, im.naturalHeight), cx = c.getContext('2d', { willReadFrequently: true });
    cx.drawImage(im, 0, 0);
    const d = cx.getImageData(0, 0, c.width, c.height).data, alt = new Int16Array(c.width * c.height);
    for (let i = 0; i < alt.length; i++) { alt[i] = d[i * 4] * 256 + d[i * 4 + 1]; }
    return { w: c.width, alt };
  }, () => null));
}
async function tesselaRelleu(params, abort) {
  const m = params.url.match(/^dem:\/\/(\d+)\/(\d+)\/(\d+)/), z = Number(m[1]), x = Number(m[2]), y = Number(m[3]);
  const T = 256, n = Math.pow(2, z), out = new Float32Array(T * T).fill(NaN);
  let falten = T * T;
  if (idxRel) {
    const P = idxRel.peca, lon = (i) => (x + i / T) / n * 360 - 180;
    const lat = (j) => { const my = Math.PI * (1 - 2 * (y + j / T) / n); return (2 * Math.atan(Math.exp(my)) - Math.PI / 2) * 180 / Math.PI; };
    const gx = (lo) => (lo - idxRel.oest) / idxRel.pas_lon, gy = (la) => (idxRel.nord - la) / idxRel.pas_lat;
    const x0 = Math.floor(gx(lon(0)) / P), x1 = Math.floor(gx(lon(T)) / P), y0 = Math.floor(gy(lat(0)) / P), y1 = Math.floor(gy(lat(T)) / P);
    const cal = {};
    for (let b = y0; b <= y1; b++) { for (let a = x0; a <= x1; a++) { if (a >= 0 && b >= 0) { cal[b + '_' + a] = pecaRel(b + '_' + a); } } }
    const ks = Object.keys(cal), ps = await Promise.all(ks.map((k) => cal[k]));
    const pc = {}; ks.forEach((k, i) => { pc[k] = ps[i]; });
    if (ps.some(Boolean)) {
      const px = (X, Y) => { const p = pc[Math.floor(Y / P) + '_' + Math.floor(X / P)]; if (!p) { return NaN; } const v = p.alt[(Y % P) * p.w + (X % P)]; return v > 0 ? v : NaN; };
      falten = 0;
      for (let j = 0; j < T; j++) {
        const Y = gy(lat(j + 0.5)) - 0.5, Y0 = Math.floor(Y), fy = Y - Y0;
        for (let i = 0; i < T; i++) {
          const X = gx(lon(i + 0.5)) - 0.5, X0 = Math.floor(X), fx = X - X0;
          const a = px(X0, Y0), b = px(X0 + 1, Y0), c = px(X0, Y0 + 1), d = px(X0 + 1, Y0 + 1);
          const v = (isNaN(b) || isNaN(c) || isNaN(d)) ? a : a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy;
          out[j * T + i] = v; if (isNaN(v)) { falten++; }
        }
      }
    }
  }
  if (falten === T * T) {   // cap píxel nostre: la tessel·la d'AWS tal qual
    const r = await fetch(DEM.replace('{z}', z).replace('{x}', x).replace('{y}', y), { signal: abort.signal });
    if (!r.ok) { throw new Error('dem ' + r.status); }
    return { data: await r.arrayBuffer() };
  }
  let aws = null;
  if (falten) {   // barreja: els forats s'omplen amb AWS
    try {
      const r = await fetch(DEM.replace('{z}', z).replace('{x}', x).replace('{y}', y), { signal: abort.signal });
      const bm = await createImageBitmap(await r.blob()), c = new OffscreenCanvas(T, T), cx = c.getContext('2d', { willReadFrequently: true });
      cx.drawImage(bm, 0, 0, T, T); aws = cx.getImageData(0, 0, T, T).data;
    } catch (e) { aws = null; }
  }
  const c = new OffscreenCanvas(T, T), cx = c.getContext('2d'), im = cx.createImageData(T, T), d = im.data;
  for (let k = 0; k < T * T; k++) {
    let v = out[k];
    if (isNaN(v)) { v = aws ? aws[k * 4] * 256 + aws[k * 4 + 1] + aws[k * 4 + 2] / 256 - 32768 : 0; }
    const e = v + 32768;
    d[k * 4] = Math.floor(e / 256); d[k * 4 + 1] = Math.floor(e) % 256; d[k * 4 + 2] = Math.floor((e % 1) * 256); d[k * 4 + 3] = 255;
  }
  cx.putImageData(im, 0, 0);
  return { data: await createImageBitmap(c, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }) };
}
ml.addProtocol('dem', tesselaRelleu);

// =================== NOMS DELS CIMS ===================
// Rètols fets al navegador (sense fonts externes); el mapa tria quins hi caben (els més alts primer)
// Nivells: [zoom a partir del qual surten, altitud mínima]. Els rètols dels nivells alts es pinten a sobre
const NIVELLS = [[13.9, -1], [13.1, 1800], [12.3, 2300], [11.4, 2600], [10.4, 2850], [7, 3000]];
function nivellCim(ele) { let k = 0; NIVELLS.forEach((n, i) => { if (ele != null && ele >= n[1]) { k = i; } }); return k; }
function cimsGeo(llista) {
  return { type: 'FeatureCollection', features: llista.map((c, i) => ({
    type: 'Feature', geometry: { type: 'Point', coordinates: [c[2], c[1]] },
    properties: { i, nom: c[0], ele: c[3], niv: nivellCim(c[3]), ord: -(c[3] || 0) }
  })) };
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
      dem: { type: 'raster-dem', tiles: ['dem://{z}/{x}/{y}'], encoding: 'terrarium', tileSize: 256, maxzoom: 14, attribution: ATR_DEM },
      demo: { type: 'raster-dem', tiles: ['dem://{z}/{x}/{y}'], encoding: 'terrarium', tileSize: 256, maxzoom: 14 },
      orto: { type: 'raster', tiles: [ICGC + 'orto/MON3857NW/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 19, attribution: ATR_ICGC },
      topo: { type: 'raster', tiles: [ICGC + 'topografic-gris/MON3857NW/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 18, attribution: ATR_ICGC },
      neu: { type: 'raster', tiles: [urlNeu('avui')], tileSize: 256, minzoom: 6, maxzoom: 14, bounds, attribution: ATR_NEU },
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
    maxPitch: 80, minZoom: 7.5, maxZoom: 16.5,
    maxBounds: [[lim[0][1] - 0.6, lim[0][0] - 0.4], [lim[1][1] + 0.6, lim[1][0] + 0.4]],
    attributionControl: { compact: true }, fadeDuration: 150, pixelRatio: Math.min(window.devicePixelRatio || 1, 2)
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
  if (!capes[clau]) { capes[clau] = { parts: [{ url: d.url, limits: capes._tl.limits }], suau: true }; }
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
    idxRel = ir;
    E.actual = actual;
    const m = actual.mapa, v = '?v=' + encodeURIComponent(m.data);
    E.avuiData = m.data;
    const parts = (m.capes.neu_parts && m.capes.neu_parts.length) ? m.capes.neu_parts : [{ fitxer: m.capes.neu, limits: m.limits }];
    capes.avui = { parts: parts.map((p) => ({ url: p.fitxer + v, limits: p.limits })), suau: false };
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
