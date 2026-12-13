// Vídeo 3D setmanal per a Instagram (1080×1920): vol pel Pirineu amb la neu de l'última imatge Sentinel-2.
// El grava xarxes/video3d.mjs fotograma a fotograma: window.VIDEO.fotograma(i) mou la càmera, espera que el
// mapa estigui del tot carregat i retorna el fotograma (mapa + rètols) en JPEG. Res no depèn del rellotge,
// així que el vídeo surt igual de fluid tant si cada fotograma triga 0,1 s com 5 s.
// Relleu i neu: exactament les mateixes peces que la pàgina «Neu en 3D» (neu3d-tesseles.js). Xifres: dades/avui.json
// (la targeta i la story del dia, xarxes/targeta.py), així sempre coincideixen amb la portada. Sense Earth Engine.
import * as ml from '../vendor/maplibre/maplibre-gl.mjs';

const W = 1080, H = 1920, FPS = 30;
const ARREL = new URL('../', import.meta.url).href;
const json = (u) => fetch(ARREL + u).then((r) => { if (!r.ok) { throw new Error(u + ' ' + r.status); } return r.json(); });
const MESOS = ['de gener', 'de febrer', 'de març', "d'abril", 'de maig', 'de juny', 'de juliol', "d'agost", 'de setembre', "d'octubre", 'de novembre', 'de desembre'];
const dataLlarga = (iso) => { const p = iso.split('-').map(Number); return p[2] + ' ' + MESOS[p[1] - 1] + ' de ' + p[0]; };
const num = (n) => Math.round(n).toLocaleString('ca-ES').replace(/\s/g, '.');
const dec = (n) => (n >= 10 ? Math.round(n).toString() : n.toFixed(1).replace('.', ','));
const FONT = 'Inter, "Inter Display", system-ui, sans-serif';

// ---------------- Recorregut de la càmera ----------------
// t (s), centre [lon, lat], zoom, orientació, inclinació. Mirant cap al sud des de la banda nord: així es veuen
// les cares nord, que és on hi ha més neu. Un rètol per zona nivològica quan la càmera hi passa.
const CLAUS = [
  { t: 0.0, c: [0.98, 42.66], z: 10.35, b: 180, p: 70 },
  { t: 2.6, c: [0.90, 42.68], z: 10.6, b: 172, p: 72 },
  { t: 5.4, c: [0.80, 42.70], z: 11.2, b: 160, p: 74, zona: 'Aran - Franja Nord de la Pallaresa', nom: 'Aran' },
  { t: 8.2, c: [0.84, 42.60], z: 11.6, b: 150, p: 75, zona: 'Ribagorçana - Vall Fosca', nom: 'Ribagorçana · Vall Fosca', lloc: 'Besiberri i Comaloforno' },
  { t: 11.0, c: [1.395, 42.662], z: 12.0, b: 172, p: 75, zona: 'Pallaresa', nom: 'Pallaresa', lloc: "Pica d'Estats" },
  { t: 13.8, c: [1.66, 42.29], z: 11.5, b: 182, p: 74, zona: 'Vessant Nord del Cadí - Moixeró', nom: 'Cadí · Moixeró', lloc: 'La cara nord del Cadí' },
  { t: 16.6, c: [2.12, 42.385], z: 11.45, b: 196, p: 73, zona: 'Ter - Freser', nom: 'Ter · Freser', lloc: 'Puigmal i Núria' },
  { t: 19.3, c: [1.75, 42.47], z: 10.0, b: 186, p: 68 },
  { t: 22.0, c: [1.70, 42.48], z: 9.85, b: 182, p: 66 }
];
const DURADA = CLAUS[CLAUS.length - 1].t;
const N_FOTOGRAMES = Math.round(DURADA * FPS);
const INTRO = [0.2, 2.4], FINAL = [19.0, DURADA];   // finestres dels rètols d'inici i de final

function hermite(ks, i, t, f) {
  // Interpolació cúbica amb tangents de Catmull-Rom (temps no uniforme), parada suau al principi i al final
  const a = ks[i], b = ks[i + 1], h = b.t - a.t, u = (t - a.t) / h;
  const tan = (k) => (k <= 0 || k >= ks.length - 1) ? 0 : (f(ks[k + 1]) - f(ks[k - 1])) / (ks[k + 1].t - ks[k - 1].t);
  const u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * f(a) + (u3 - 2 * u2 + u) * h * tan(i) + (-2 * u3 + 3 * u2) * f(b) + (u3 - u2) * h * tan(i + 1);
}
function distKm(a, b) { const r = Math.PI / 180, x = (b[0] - a[0]) * r * Math.cos((a[1] + b[1]) / 2 * r), y = (b[1] - a[1]) * r; return Math.hypot(x, y) * 6371; }
function camera(t) {
  t = Math.max(0, Math.min(DURADA - 1e-6, t));
  let i = 0; while (i < CLAUS.length - 2 && t > CLAUS[i + 1].t) { i++; }
  const a = CLAUS[i], b = CLAUS[i + 1], u = (t - a.t) / (b.t - a.t);
  // Entre dos llocs llunyans la càmera s'enlaira una mica (com un vol de veritat) i no passa arran de terra
  const salt = Math.min(1.1, distKm(a.c, b.c) / 40) * Math.sin(Math.PI * u);
  return {
    center: [hermite(CLAUS, i, t, (k) => k.c[0]), hermite(CLAUS, i, t, (k) => k.c[1])],
    zoom: hermite(CLAUS, i, t, (k) => k.z) - salt,
    bearing: hermite(CLAUS, i, t, (k) => k.b),
    pitch: hermite(CLAUS, i, t, (k) => k.p) - 6 * salt,
    padding: { top: 0, bottom: 520, left: 0, right: 0 }   // el lloc queda a la meitat de dalt, lluny del rètol de baix
  };
}

// ---------------- Cims amb nom (pocs i fixos: en un vídeo els rètols no han d'aparèixer i desaparèixer) ----------------
const CIMS = [
  ['Aneto', 42.6311, 0.6567, 3404], ['Montardo', 42.6333, 0.8753, 2833], ['Comaloforno', 42.5914, 0.8278, 3029],
  ['Pic de Peguera', 42.5405, 1.012, 2982], ["Pica d'Estats", 42.667, 1.3979, 3143], ['Monteixo', 42.6017, 1.3616, 2905],
  ['Tossa Plana de Lles', 42.4682, 1.6565, 2904], ['Puigpedrós', 42.4876, 1.7619, 2915], ['Vulturó', 42.2858, 1.6364, 2648],
  ['Puigmal', 42.3833, 2.1168, 2909], ['Bastiments', 42.4262, 2.2329, 2881]
];
function retol(nom, ele) {
  const s = 2, fN = 16 * s, fA = 13 * s, pad = 8 * s, punta = 6 * s;
  const cv = document.createElement('canvas'), cx = cv.getContext('2d');
  const tA = num(ele) + ' m';
  cx.font = '600 ' + fN + 'px ' + FONT; const wN = cx.measureText(nom).width;
  cx.font = '500 ' + fA + 'px ' + FONT; const wA = cx.measureText(tA).width;
  const gap = 6 * s, w = Math.ceil(wN + gap + wA + pad * 2), hc = Math.round(fN * 1.75), h = hc + punta, r = hc / 2;
  cv.width = w; cv.height = h;
  cx.fillStyle = 'rgba(10,22,40,.80)';
  cx.beginPath(); cx.moveTo(r, 0); cx.lineTo(w - r, 0); cx.arc(w - r, r, r, -Math.PI / 2, Math.PI / 2); cx.lineTo(w / 2 + punta, hc);
  cx.lineTo(w / 2, h); cx.lineTo(w / 2 - punta, hc); cx.lineTo(r, hc); cx.arc(r, r, r, Math.PI / 2, Math.PI * 1.5); cx.fill();
  cx.textBaseline = 'middle';
  cx.fillStyle = '#fff'; cx.font = '600 ' + fN + 'px ' + FONT; cx.fillText(nom, pad, hc / 2 + s);
  cx.fillStyle = '#c7d7ee'; cx.font = '500 ' + fA + 'px ' + FONT; cx.fillText(tA, pad + wN + gap, hc / 2 + s);
  return cx.getImageData(0, 0, w, h);
}

// ---------------- Mapa ----------------
const treballador = new Worker(new URL('../neu3d-tesseles.js?v=2', import.meta.url));
const pendents = new Map();
let idT = 0;
treballador.onmessage = (e) => { const p = pendents.get(e.data.id); if (!p) { return; } pendents.delete(e.data.id); if (e.data.error) { p.ko(new Error(e.data.error)); } else { p.ok({ data: e.data.bm }); } };
function tessela(params, abort) {
  return new Promise((ok, ko) => {
    const id = ++idT; pendents.set(id, { ok, ko });
    treballador.postMessage({ tipus: 'tessel·la', id, url: params.url });
    abort.signal.addEventListener('abort', () => { if (pendents.delete(id)) { ko(new DOMException('Aborted', 'AbortError')); } });
  });
}
ml.addProtocol('neu', tessela);
ml.addProtocol('dem', tessela);

function estil(limits) {
  return {
    version: 8,
    sources: {
      dem: { type: 'raster-dem', tiles: ['dem://{z}/{x}/{y}'], encoding: 'terrarium', tileSize: 256, maxzoom: 12 },
      demo: { type: 'raster-dem', tiles: ['dem://{z}/{x}/{y}'], encoding: 'terrarium', tileSize: 256, maxzoom: 12 },
      neu: { type: 'raster', tiles: ['neu://avui/real0/{z}/{x}/{y}'], tileSize: 256, minzoom: 6, maxzoom: 12,
        bounds: [limits[0][1], limits[0][0], limits[1][1], limits[1][0]] },
      cims: { type: 'geojson', data: { type: 'FeatureCollection', features: CIMS.map((c, i) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [c[2], c[1]] }, properties: { i } })) } }
    },
    layers: [
      { id: 'fons', type: 'background', paint: { 'background-color': '#9aa37f' } },
      { id: 'altitud', type: 'color-relief', source: 'demo', paint: { 'color-relief-color': ['interpolate', ['linear'], ['elevation'],
        0, '#86965f', 900, '#8e9b63', 1600, '#99a06f', 2100, '#a39d84', 2600, '#a8a195', 3200, '#b0aca6'] } },
      { id: 'neu', type: 'raster', source: 'neu', paint: { 'raster-fade-duration': 0 } },
      { id: 'ombra', type: 'hillshade', source: 'demo', paint: { 'hillshade-method': 'igor', 'hillshade-illumination-direction': 315,
        'hillshade-exaggeration': 0.7, 'hillshade-shadow-color': '#33425a', 'hillshade-highlight-color': 'rgba(255,255,255,0.5)' } },
      { id: 'cims', type: 'symbol', source: 'cims', layout: { 'icon-image': ['concat', 'cim:', ['to-string', ['get', 'i']]], 'icon-anchor': 'bottom',
        'icon-allow-overlap': true, 'icon-ignore-placement': true } }
    ],
    sky: { 'sky-color': '#4f7fb3', 'horizon-color': '#c9dcee', 'fog-color': '#d9e4ee', 'sky-horizon-blend': 0.6,
      'horizon-fog-blend': 0.7, 'fog-ground-blend': 0.3, 'atmosphere-blend': 0 },
    terrain: { source: 'dem', exaggeration: 1.3 }
  };
}

// ---------------- Rètols damunt del vídeo ----------------
const sortida = document.getElementById('sortida'), cx = sortida.getContext('2d');
const D = {};   // dades del dia
const clamp = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
function finestra(t, a, b, f) { return Math.min(ease((t - a) / f), ease((b - t) / f)); }   // 0→1→0 amb fosa de f s

function caixa(x, y, w, h, r, color) { cx.fillStyle = color; cx.beginPath(); cx.roundRect(x, y, w, h, r); cx.fill(); }
function text(t, x, y, mida, pes, color, alin) { cx.font = pes + ' ' + mida + 'px ' + FONT; cx.fillStyle = color; cx.textAlign = alin || 'left'; cx.fillText(t, x, y); }

function capcalera() {
  // Franja fosca a dalt (llegible sobre el cel) i marca, sempre visible; el contingut útil queda per sota dels 250 px
  const g = cx.createLinearGradient(0, 0, 0, 420); g.addColorStop(0, 'rgba(8,20,44,.78)'); g.addColorStop(1, 'rgba(8,20,44,0)');
  cx.fillStyle = g; cx.fillRect(0, 0, W, 420);
  cx.textBaseline = 'alphabetic';
  text('❄  LA NEU EN XIFRES', 72, 250, 30, '700', 'rgba(255,255,255,.95)');
  text('Neu vista per Sentinel-2 · ' + D.dataText, 72, 300, 30, '500', 'rgba(219,231,247,.92)');
}
function peu() {
  const g = cx.createLinearGradient(0, H - 380, 0, H); g.addColorStop(0, 'rgba(8,20,44,0)'); g.addColorStop(1, 'rgba(8,20,44,.7)');
  cx.fillStyle = g; cx.fillRect(0, H - 380, W, 380);
}
function intro(a) {
  if (a <= 0) { return; }
  cx.save(); cx.globalAlpha = a;
  cx.fillStyle = 'rgba(8,20,44,.35)'; cx.fillRect(0, 0, W, H);
  const y0 = 760 + (1 - a) * 30;
  text('La neu al Pirineu', 72, y0, 92, '800', '#fff');
  text('aquesta setmana', 72, y0 + 100, 92, '800', '#9cc4ff');
  text(num(D.km2) + ' km²', 72, y0 + 290, 150, '800', '#fff');
  text('de neu · el ' + dec(D.pct) + ' % del terreny per sobre de 1.000 m', 74, y0 + 350, 34, '500', 'rgba(232,240,252,.95)');
  cx.restore();
}
function zona(k, a) {
  if (a <= 0 || !k.zona) { return; }
  const z = D.zones[k.zona] || {};
  const linia = z.km2 != null ? num(z.km2) + ' km² de neu' + (z.pct_nevat != null ? ' · ' + dec(z.pct_nevat) + ' %' : '') : '';
  const cota = z.cota != null ? 'Cota de neu ≈ ' + num(Math.round(z.cota / 10) * 10) + ' m' : '';
  cx.save(); cx.globalAlpha = a;
  const x = 64 - (1 - a) * 40, y = 1420, w = 760, h = cota ? 270 : 215;
  caixa(x, y, w, h, 30, 'rgba(10,22,40,.78)');
  cx.fillStyle = '#9cc4ff'; cx.fillRect(x, y + 30, 8, h - 60);
  text((k.lloc || '').toUpperCase(), x + 44, y + 62, 24, '700', '#9cc4ff');
  text(k.nom, x + 44, y + 122, 52, '800', '#fff');
  text(linia, x + 44, y + 180, 36, '600', '#e8f0fc');
  if (cota) { text(cota, x + 44, y + 232, 32, '500', 'rgba(219,231,247,.9)'); }
  cx.restore();
}
function final(a) {
  if (a <= 0) { return; }
  cx.save(); cx.globalAlpha = a;
  cx.fillStyle = 'rgba(8,20,44,.55)'; cx.fillRect(0, 0, W, H);
  const y0 = 700 + (1 - a) * 30;
  text('Tot el Pirineu de Catalunya', 72, y0, 44, '700', '#9cc4ff');
  text(num(D.km2) + ' km²', 72, y0 + 150, 150, '800', '#fff');
  text('de neu el ' + D.dataCurta, 74, y0 + 210, 36, '500', 'rgba(232,240,252,.95)');
  if (D.hab != null) {
    text(D.hab + ' %', 72, y0 + 380, 150, '800', '#fff');
    text("de l'habitual per a aquestes dates", 74, y0 + 440, 36, '500', 'rgba(232,240,252,.95)');
  }
  caixa(72, 1560, 936, 104, 52, 'rgba(255,255,255,.95)');
  text('martiroca99.github.io/nivomarti', W / 2, 1626, 38, '700', '#0b2e5e', 'center');
  cx.restore();
}
function rètols(t) {
  capcalera(); peu();
  intro(finestra(t, -1, INTRO[1], 0.45));
  CLAUS.forEach((k) => { if (k.zona) { zona(k, finestra(t, k.t - 1.25, k.t + 1.15, 0.35)); } });
  final(finestra(t, FINAL[0], DURADA + 1, 0.5));
}

// ---------------- Arrencada i fotogrames ----------------
let mapa;
function espera() {
  // No s'espera l'esdeveniment 'idle': amb relleu, el mapa encara repinta uns quants cops després de tenir-ho tot
  // carregat i, sense targeta gràfica, cada repintada costa ~1 s. N'hi ha prou amb dues repintades seguides
  // amb totes les tessel·les a punt (la segona ja inclou l'ombrejat preparat a la primera).
  return new Promise((ok) => {
    let bons = 0;
    const limit = performance.now() + 30000;   // per si alguna tessel·la no arriba mai: no s'encalla tot el vídeo
    const mira = () => {
      bons = (mapa.loaded() && mapa.areTilesLoaded()) ? bons + 1 : 0;
      if (performance.now() > limit && bons < 2) {
        const tm = mapa.style.tileManagers || {}, r = {};
        Object.keys(tm).forEach((k) => { r[k] = tm[k]._inViewTiles.getAllTiles().filter((x) => x.state !== 'loaded' && x.state !== 'errored').map((x) => x.state + ' ' + x.tileID.canonical.z + '/' + x.tileID.canonical.x + '/' + x.tileID.canonical.y); });
        console.warn('Fotograma sense acabar de carregar:', mapa.loaded(), mapa.style.loaded(), JSON.stringify(r));
      }
      if (bons >= 2 || performance.now() > limit) { mapa.off('render', mira); ok(); } else { mapa.triggerRepaint(); }
    };
    mapa.on('render', mira); mapa.triggerRepaint();
  });
}
async function prepara() {
  const [actual, avui, idxRel] = await Promise.all([json('dades/actual.json'), json('dades/avui.json'), json('dades/relleu/index.json').catch(() => null)]);
  const m = actual.mapa, v = '?v=' + encodeURIComponent(m.data);
  const tot = avui.zones["Tota l'àrea"];
  Object.assign(D, { data: avui.data, dataText: dataLlarga(avui.data), dataCurta: dataLlarga(avui.data).replace(/ de \d+$/, ''),
    km2: tot.km2, pct: tot.pct_nevat, hab: avui.habitual, zones: avui.zones, mapaData: m.data });
  treballador.postMessage({ tipus: 'config', base: ARREL, dem: 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png', idxRel });
  const parts = (m.capes.neu_parts && m.capes.neu_parts.length) ? m.capes.neu_parts : [{ fitxer: m.capes.neu, limits: m.limits }];
  treballador.postMessage({ tipus: 'capa', clau: 'avui', parts: parts.map((p) => ({ url: p.fitxer + v, limits: p.limits })), suau: false });
  await document.fonts.load('800 90px Inter'); await document.fonts.load('500 30px Inter');
  const c0 = camera(0);
  mapa = new ml.Map({ container: 'mapa', style: estil(m.limits), ...c0, maxPitch: 80, interactive: false, fadeDuration: 0,
    attributionControl: false, pixelRatio: 1, canvasContextAttributes: { preserveDrawingBuffer: true, antialias: true } });
  mapa.setMissingStyleImageResolver((id) => {
    const k = /^cim:(\d+)$/.exec(id), c = k && CIMS[Number(k[1])];
    if (c && !mapa.hasImage(id)) { mapa.addImage(id, retol(c[0], c[3]), { pixelRatio: 1.15 }); }
  });
  await new Promise((ok) => mapa.once('load', ok));
  await espera();
  const gl = mapa.painter.context.gl, ext = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  return { fotogrames: N_FOTOGRAMES, fps: FPS, data: D.data, mapa: D.mapaData, gpu, nuclis: navigator.hardwareConcurrency };
}
async function fotograma(i, qualitat) {
  const t = i / FPS;
  mapa.jumpTo(camera(t));
  // Els noms dels cims no surten sota els rètols d'inici i de final
  mapa.setPaintProperty('cims', 'icon-opacity', 1 - Math.max(finestra(t, -1, INTRO[1] + 0.3, 0.5), finestra(t, FINAL[0] - 0.3, DURADA + 1, 0.5)));
  await espera();
  cx.fillStyle = '#d9e4ee'; cx.fillRect(0, 0, W, H);   // color de la boira: tapa l'escletxa entre el relleu i el cel
  cx.drawImage(mapa.getCanvas(), 0, 0, W, H);
  rètols(t);
  return sortida.toDataURL('image/jpeg', qualitat || 0.93);
}
window.VIDEO = { prepara, fotograma, camera };
