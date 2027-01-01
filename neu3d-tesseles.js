// Treballador de la pàgina «Neu en 3D» (neu3d.js): fa les tessel·les de relleu i de neu fora del fil principal,
// perquè el mapa no s'encalli mentre gires o t'apropes.
//   dem://z/x/y          relleu, en codificació Terrarium: les peces de dades/relleu/fi (el relleu fi de prop i el de lluny); on no n'hi ha, el
//                        Copernicus GLO-30 del web (dades/relleu) reprojectat a Web Mercator, i més enllà, les Terrain Tiles d'AWS
//   neu://clau/mode/z/x/y  capa de neu (peces Web Mercator del web) amb els colors de la vista
// Missatges: {tipus:'config', base, dem, orto, idxRel, cau, premul, memoria} · {tipus:'capa', clau, parts:[{url,limits}], suau, interpola} · {tipus:'tessel·la', id, url, espera, cru} · {tipus:'perfil', id, punts, clau} · {tipus:'oblida', clau}
const T_DEM = 256, T_NEU = 512;
let BASE = '', DEM = '', ORTO = '', idxRel = null;
const capes = {};
const imatges = {};
const pecesRel = {};
const cauDem = new Map();   // les dues fonts de relleu (terreny i ombrejat) demanen les mateixes tessel·les
let MAX_CAU = 400;   // amb uns quants treballadors, cadascun en guarda la seva part (config.cau)

// Una baixada encallada (canvi de xarxa) no pot ocupar un lloc de la cua per sempre. Es talla quan fa TEMPS que no arriba res, no quan la baixada és
// lenta: comptant-la sencera, amb poca cobertura es tallaven les peces a mig baixar i el mapa no s'arribava a obrir
const TEMPS = 25000;
async function baixa(u) {
  const c = new AbortController(); let t = 0; const viu = (ms) => { clearTimeout(t); t = setTimeout(() => c.abort(), ms); };
  viu(60000);   // fins a la primera resposta també compta la cua del navegador
  try {
    const r = await fetch(u, { signal: c.signal }); if (!r.ok) { throw new Error(r.status + ' ' + String(u).split('?')[0].slice(-60)); }
    if (!r.body || !r.body.getReader) { return await r.blob(); }
    const l = r.body.getReader(), parts = []; viu(TEMPS);
    for (;;) { const { done, value } = await l.read(); if (done) { break; } parts.push(value); viu(TEMPS); }
    return new Blob(parts, { type: r.headers.get('content-type') || '' });
  } finally { clearTimeout(t); }
}
const mercY = (lat) => { const r = lat * Math.PI / 180; return Math.log(Math.tan(Math.PI / 4 + r / 2)); };
const bitmap = (u) => imatges[u] || (imatges[u] = baixa(new URL(u, BASE)).then((b) => createImageBitmap(b)).catch((e) => { delete imatges[u]; throw e; }));
// Dibuixa a cx un tros de la imatge f. Si el tros en surt (un marge, una peça a cavall de la vora), la norma diu de retallar-lo, però el Safari no dibuixa res d'un
// ImageBitmap: la foto que tenyeix la neu hi quedava negra i, de lluny, hi faltava neu. Es retalla aquí, amb la mateixa escala. El 0,002 és perquè el Safari ho
// compta amb menys decimals, i un arrodoniment no l'ha de tornar a fer sortir
function dibuixaTros(cx, f, sx, sy, sw, sh, dx, dy, dw, dh) {
  const a = Math.max(0, sx), b = Math.max(0, sy), c = Math.min(f.width, sx + sw), d = Math.min(f.height, sy + sh), ex = dw / sw, ey = dh / sh;
  if (c - a > 0.01 && d - b > 0.01) { cx.drawImage(f, a, b, Math.min(c, f.width - 0.002) - a, Math.min(d, f.height - 0.002) - b, dx + (a - sx) * ex, dy + (b - sy) * ey, (c - a) * ex, (d - b) * ey); }
}

// Cada PNG es descarrega i descodifica un sol cop quan coincideixen les vistes
// de prop i de lluny. El termini més llarg protegeix les dues lectures.
// Els blocs de classificació conserven la seva vida independent del bitmap.
// El PNG comprimit es pot tornar a descodificar quan ja hem alliberat
// el bitmap gran. Només imatges de neu versionades, per URL completa.
// Màxim 2 MiB i vuit fitxers per treballador, caducitat d'un minut.
const pngNeu = new Map(), MAX_PNG = 2 * 1024 * 1024;
function desaPNG(u, b) {
  if (!b?.size || b.size > MAX_PNG || !/[?&]v=[^&#]+/.test(u)) { return; }
  const ara = Date.now();
  let pes = b.size;
  for (const [k, p] of pngNeu) {
    if (ara >= p.fi || k === u) { pngNeu.delete(k); } else { pes += p.b.size; }
  }
  while (pngNeu.size >= 8 || pes > MAX_PNG) {
    const k = pngNeu.keys().next().value;
    pes -= pngNeu.get(k).b.size; pngNeu.delete(k);
  }
  pngNeu.set(u, { b, fi: ara + 60000 });
}
const usades = new Map();
function imatgeNeu(u, ms) {
  let q = usades.get(u);
  if (!q) {
    q = { ms, temps: 0 };
    usades.set(u, q);
    const p = pngNeu.get(u), desat = p && p.fi > Date.now();
    q.im = (desat ? Promise.resolve(p.b) : baixa(new URL(u, BASE))).then(async b => {
      const im = await createImageBitmap(b);
      if (!desat && usades.get(u) === q) { desaPNG(u, b); }
      return im;
    }).catch(e => {
      if (usades.get(u) === q) { usades.delete(u); pngNeu.delete(u); }
      throw e;
    });
  }
  q.ms = Math.max(q.ms, ms);
  clearTimeout(q.temps);
  return q.im.then(b => {
    clearTimeout(q.temps);
    q.temps = setTimeout(() => {
      if (usades.get(u) === q) { usades.delete(u); }
      b.close();
    }, q.ms);
    return b;
  });
}
function imatgeLluny(u) { return imatgeNeu(u, 15000); }

// ---------- Neu ----------
// Sempre a 512 px (també de lluny): a les pantalles d'alta densitat una tessel·la de 256 es veu tova.
// La vora de la neu es fa amb l'alfa interpolat (antialiàs, sense escales de píxels i sense inventar detall).
// Vista real: la neu té llum i ombra com en una foto aèria d'hivern (sol baix del sud), calculades amb el relleu.
const COLORS = {
  real: { neu: [255, 255, 255, 255], clapes: [240, 245, 252, 150] },
  mapa: { neu: [29, 78, 216, 235], clapes: [147, 197, 253, 220] }
};
const OMBRA_NEU = [151, 170, 199];   // obaga: blau grisós, com la neu a l'ombra en una foto
const vecSol = (azG, alG) => { const az = azG * Math.PI / 180, al = alG * Math.PI / 180; return [Math.sin(az) * Math.cos(al), Math.cos(az) * Math.cos(al), Math.sin(al)]; };
// Sense sol a l'URL (vídeo 3D): sol d'hivern fix, del sud (azimut 165°, 28° d'altura)
const LLUM_FIXA = { v: vecSol(165, 28), clar: [255, 255, 255], ombra: OMBRA_NEU, amb: 0.1 };
// Llum de l'hora (neu://clau/real0@azimut,altura/…): mateixa neu, però il·luminada pel sol real d'aquell moment.
// h = altura del sol sobre l'horitzó (°). Colors entre fotogrames clau: de nit, llum freda i suau, sense direcció forta;
// al capvespre i a trenc d'alba, la cara il·luminada es torna càlida (la llum travessa més atmosfera) i l'ombra, blava.
const CLAUS_NEU = [   // [h, clar, ombra, ambient]
  [-12, [216, 226, 248], [58, 72, 108], 0.2],
  [-4, [216, 218, 238], [80, 94, 132], 0.2],
  [1, [255, 214, 186], [112, 128, 168], 0.16],
  [6, [255, 230, 204], [124, 142, 180], 0.14],
  [14, [255, 246, 234], [142, 163, 194], 0.12],
  [22, [255, 255, 255], [151, 170, 199], 0.1]
]
function llumHora(az, h) {
  let k = 0; while (k < CLAUS_NEU.length - 2 && h > CLAUS_NEU[k + 1][0]) { k++; }
  const a = CLAUS_NEU[k], b = CLAUS_NEU[k + 1], f = Math.max(0, Math.min(1, (h - a[0]) / (b[0] - a[0])));
  const mix = (p, q) => p.map((v, i) => v + (q[i] - v) * f);
  // Sota l'horitzó no hi ha sol directe: llum difusa del cel (de dalt) i una mica de la banda on s'ha post o sortirà
  const al = h > 1 ? h : 1 + 39 * Math.min(1, (1 - h) / 8);
  return { v: vecSol(az, Math.max(2, Math.min(al, 60))), clar: mix(a[1], b[1]), ombra: mix(a[2], b[2]), amb: a[3] + (b[3] - a[3]) * f };
}
// Ombra que una muntanya fa sobre la neu del darrere: quina part del sol (0 a 1) arriba a cada cel·la de la tessel·la de relleu zd/x/y. Es fa en una
// sola passada, des de la banda del sol: l'alçada de l'ombra baixa amb el pendent dels raigs i cada carena la torna a apujar. Es mira fins a una
// tessel·la més enllà (3,6 km a zoom 13; a migdia de desembre, un cim de 1.000 m fa 2,2 km d'ombra); amb el sol més baix no n'hi hauria prou i
// l'efecte s'esvaeix. Només a la neu, que és on l'ortofoto no porta ombres, i dins de la mateixa textura: en moure't no costa res. Demana relleu de
// fora de la vista: mentre el mapa s'obre no es fa, i arriba amb el gra de l'ortofoto (faltaGra)
const SUAU_OMBRA = 14;   // m d'alçada en què l'ombra s'esvaeix: menys que l'error del relleu
const ombres = new Map();   // les quatre peces de neu del zoom 14 (i les 16 del 15) fan servir la mateixa
function solVist(zd, x, y, im, res, SOL) {
  const k = [zd, x, y, SOL].join(); let p = ombres.get(k);
  if (!p) { p = calculaOmbra(zd, x, y, im, res, SOL); ombres.set(k, p); if (ombres.size > 24) { ombres.delete(ombres.keys().next().value); } p.then((v) => { if (v === undefined || im.pla) { ombres.delete(k); } }); }
  return p;
}
async function calculaOmbra(zd, x, y, im, res, SOL) {
  const hor = Math.hypot(SOL[0], SOL[1]), tan = SOL[2] / hor, ex = SOL[0] / hor, ey = -SOL[1] / hor, W = T_DEM, D = 2 * W;
  const forca = Math.min(1, (Math.atan(tan) * 180 / Math.PI - 7) / 7); if (zd < 12 || forca <= 0) { return null; }
  const vx = ex < 0 ? -1 : 0, vy = ey < 0 ? -1 : 0, n = 2 ** zd, M = new Float32Array(D * D);   // la tessel·la i les tres de la banda del sol
  try {
    await Promise.all([0, 1, 2, 3].map(async (q) => {
      const a = vx + (q & 1), b = vy + (q >> 1), d = (a || b ? await demImatge(zd, (x + a + n) % n, y + b) : im).data;
      for (let j = 0, p = 0; j < W; j++) { for (let i = 0, o = ((q >> 1) * W + j) * D + (q & 1) * W; i < W; i++, o++, p += 4) { M[o] = d[p] * 256 + d[p + 1] + d[p + 2] / 256; } }
    }));
  } catch (e) { return undefined; }   // sense alguna veïna, sense ombra; la propera peça ho torna a provar
  // Files perpendiculars a l'eix que més s'assembla a la direcció del sol (f: pas entre files; c: entre caselles d'una fila)
  const dret = Math.abs(ey) >= Math.abs(ex), f = dret ? D : 1, c = dret ? 1 : D, gran = dret ? ey : ex, petit = dret ? ex : ey;
  const lat = petit / Math.abs(gran), baixa = res / Math.abs(gran) * tan, V = new Float32Array(W * W).fill(1), x0 = -vx * W, y0 = -vy * W;
  let H = new Float32Array(D), N = new Float32Array(D); const l0 = Math.floor(lat), lf = lat - l0;
  for (let r = 0; r < D; r++) {
    const fila = gran > 0 ? D - 1 - r : r;
    for (let i = 0; i < D; i++) {
      const o = fila * f + i * c, e = M[o], a = i + l0; let h = e;
      if (r) { h = (H[a < 0 ? 0 : a >= D ? D - 1 : a] * (1 - lf) + H[a + 1 < 0 ? 0 : a + 1 >= D ? D - 1 : a + 1] * lf) - baixa; }
      N[i] = h > e ? h : e;
      if (r && h > e) {
        const u = (dret ? i : fila) - x0, v = (dret ? fila : i) - y0;
        if (u >= 0 && v >= 0 && u < W && v < W) { const t = Math.min(1, (h - e) / SUAU_OMBRA); V[v * W + u] = 1 - forca * t * t * (3 - 2 * t); }
      }
    }
    const q = H; H = N; N = q;
  }
  return V;
}
// ---------- La llum sobre la neu ----------
// La claror segons com li toca el sol (l: 1 = de cara). La corba no arriba mai a tallar-se: abans, qualsevol vessant una mica assolellat ja era del tot
// blanc i hi desapareixia el relleu
const K_LLUM = 4.4, clarorNeu = (l) => (l <= 0 ? 0 : (1 - Math.exp(-K_LLUM * l)) / (1 - Math.exp(-K_LLUM)));
// Camps d'una tessel·la d'altituds H (W × W píxels de res metres), per a la finestra de s píxels que comença a ox, oy, amb un marc d'1:
//   C: cosinus del pendent · L: com hi toca el sol · A: com hi toca la claror del cel, que ve de dalt i de la banda contrària (dona relleu a l'obaga) · F: la forma, de -1 (canal, fondalada) a 1 (carena, llom), comparant cada punt amb la mitjana dels 28 m del voltant
function campsLlum(H, W, res, SOL, ox, oy, s) {
  const R = Math.max(1, Math.round(28 / res)), P = R + 2, D = s + 2 * P, M = new Float32Array(D * D);
  // Fora de la tessel·la s'allarga el pendent de la vora. Repetint-hi l'últim píxel, el pendent quedava a la meitat i cada vora hi dibuixava una ratlla clara
  const dinsX = ox >= P && ox + s + P <= W;
  const ex = (o, i) => (i < 0 ? H[o] + (H[o + 1] - H[o]) * i : i > W - 1 ? H[o + W - 1] + (H[o + W - 1] - H[o + W - 2]) * (i - W + 1) : H[o + i]);
  for (let j = 0, q = 0; j < D; j++) {
    const J = oy + j - P, a = J < 0 ? 0 : J > W - 1 ? W - 1 : J, k = J - a, o = a * W, o2 = (k < 0 ? 1 : W - 2) * W;
    if (!k && dinsX) { M.set(H.subarray(o + ox - P, o + ox - P + D), q); q += D; continue; }
    for (let i = 0; i < D; i++, q++) { const I = ox + i - P, v = ex(o, I); M[q] = k ? v + (k < 0 ? v - ex(o2, I) : v - ex(o2, I)) * Math.abs(k) : v; }
  }
  const S = s + 2, L = new Float32Array(S * S), F = new Float32Array(S * S), A = new Float32Array(S * S), C = new Float32Array(S * S), hor = Math.hypot(SOL[0], SOL[1]) || 1, AX = -0.6 * SOL[0] / hor, AY = -0.6 * SOL[1] / hor, X = new Float32Array(D * D), n = 2 * R + 1, col = new Float32Array(D);
  for (let j = 0; j < D; j++) { let t = 0; const o = j * D; for (let i = 0; i < n; i++) { t += M[o + i]; } for (let i = R; i < D - R; i++) { X[o + i] = t; t += (i + R + 1 < D ? M[o + i + R + 1] : 0) - M[o + i - R]; } }
  for (let j = 0; j < n; j++) { for (let i = 0; i < D; i++) { col[i] += X[j * D + i]; } }
  for (let j = R; j < D - R; j++) {
    if (j >= P - 1 && j <= P + s) {
      const y = j - P + 1;
      for (let i = P - 1; i <= P + s; i++) {
        const q = j * D + i, a1 = M[q - D - 1], a2 = M[q - D], a3 = M[q - D + 1], a4 = M[q - 1], a6 = M[q + 1], a7 = M[q + D - 1], a8 = M[q + D], a9 = M[q + D + 1];
        // Pendent de Horn (3 × 3): suavitza els graons d'1 m del model, que sobre la neu dibuixaven ratlles
        const gx = ((a3 + 2 * a6 + a9) - (a1 + 2 * a4 + a7)) / (8 * res), gn = ((a1 + 2 * a2 + a3) - (a7 + 2 * a8 + a9)) / (8 * res), k = y * S + i - P + 1;
        const nn = Math.sqrt(gx * gx + gn * gn + 1); L[k] = (-gx * SOL[0] - gn * SOL[1] + SOL[2]) / nn; A[k] = (-gx * AX - gn * AY + 0.8) / nn; C[k] = 1 / nn;
        const v = (M[q] - col[i] / (n * n)) / (R * res) * 6; F[k] = v < -1 ? -1 : v > 1 ? 1 : v;
      }
    }
    if (j + R + 1 < D) { for (let i = 0; i < D; i++) { col[i] += X[(j + R + 1) * D + i] - X[(j - R) * D + i]; } }
  }
  return { L, A, F, C, S, s };
}
// Cada peça de neu necessitava uns 15 MB de taules que es llençaven de seguida, i netejar-les era una part de la feina. Ara passen d'una peça a l'altra
const taules = new Map();
function camp(n, zeros) { const l = taules.get(n), a = l && l.pop(); if (!a) { return new Float32Array(n); } return zeros ? a.fill(0) : a; }
function deixa(...l) { l.forEach((a) => { if (!a) { return; } const t = taules.get(a.length); if (!t) { taules.set(a.length, [a]); } else if (t.length < 24 && !t.includes(a)) { t.push(a); } }); }
const rampa = (v) => (v <= 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v));
const midaPx = (z, y, T) => 40075016.686 * Math.cos(Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + 0.5) / 2 ** z)))) / 2 ** z / T;   // m per píxel d'una tessel·la
// Llum sobre la neu amb el relleu propi (30 m), per a la tessel·la z/x/y. V: quanta part del sol hi arriba (ombra de les muntanyes)
async function llumNeu(z, x, y, SOL, espera) {
  const zd = Math.min(z, 13); if (zd < 9) { return null; }
  const k = z - zd, s = T_DEM >> k, ox = (x - ((x >> k) << k)) * s, oy = (y - ((y >> k) << k)) * s, W = T_DEM;
  // Si el relleu encara baixa, la primera passada ja pot pintar la cobertura.
  // La passada de detall (espera = 0) reutilitza la promesa de demImatge sense límit.
  const limit = espera < 0 ? 16 : espera, inici = limit ? performance.now() : 0;
  let im; try { im = await ambLimit(demImatge(zd, x >> k, y >> k), limit); } catch (e) { return undefined; }   // sense relleu, la neu surt llisa: s'ha de tornar a demanar
  if (!im) { return undefined; }
  const d = im.data, H = new Float32Array(W * W), res = midaPx(z, y, s);
  for (let q = 0, p = 0; q < H.length; q++, p += 4) { H[q] = d[p] * 256 + d[p + 1] + d[p + 2] / 256; }
  const r = campsLlum(H, W, res, SOL, ox, oy, s), S = r.S, V = new Float32Array(S * S).fill(1), dins = (v) => (v < 0 ? 0 : v > W - 1 ? W - 1 : v);
  const resta = espera > 0 ? espera - (performance.now() - inici) : espera;
  const vist = espera < 0 || (espera > 0 && resta <= 0) ? undefined : await ambLimit(solVist(zd, x >> k, y >> k, im, res, SOL), resta);
  if (vist) { for (let j = -1, q = 0; j <= s; j++) { for (let i = -1; i <= s; i++, q++) { V[q] = 0.2 + 0.8 * vist[dins(oy + j) * W + dins(ox + i)]; } } }   // dins l'ombra hi queda una mica de relleu, com amb la claror del cel
  r.V = V; r.falta = !!im.pla || (vist === undefined && zd >= 12);
  return r;
}
// Relleu fi: peces pròpies d'uns 12 kB, de zoom 12 i 13 (scripts/relleu_fi.py), fetes amb el relleu oficial de 5 m: ICGC a Catalunya, IGN Espanya (també Andorra) i IGN França
// (RGE ALTI). En surten la malla del mapa, l'ombrejat i la llum de la neu. Les altituds i els pendents que es llegeixen al web continuen sortint del de 30 m.
// De zoom 11 en avall, el de lluny (scripts/relleu_lluny.py), amb el mateix format: per obrir el mapa es baixen 0,3 MB de relleu, i abans eren 2,8.
// Cada fitxer: el pas (float32), l'altitud mitjana de cada quadre de 16 × 16 píxels (32 × 32, int16) i un WebP amb el que hi falta: (gris - 128) · pas
const T_FI = 512;
const PROPI = 'dades/relleu/fi/', N_PR = 32, Z_FI = 12;   // de zoom 12 en amunt, el relleu fi; per sota, el de lluny
// Totes les peces són al mateix web: si una falla és la connexió. Mai no es dona per fet que no n'hi ha: després de quatre errors es deixaven de demanar, i en
// tornar la cobertura el relleu quedava arrodonit per a tota la visita
let idxPropi = null; const FALTA_FI = { falta: true };   // idxPropi: { zoom: { fila: [[columna, columna], …] } }
const propis = new Map();
const indexPropi = () => idxPropi || (idxPropi = baixa(new URL(PROPI + 'index.json', BASE)).then((b) => b.text()).then((t) => JSON.parse(t).peces).catch(() => { idxPropi = null; return null; }));
const hiEsPropi = (I, z, x, y) => ((I[z] || {})[y] || []).some((t) => x >= t[0] && x <= t[1]);
async function relleuPropi(z, x, y) {
  const I = await indexPropi(); if (!I) { return FALTA_FI; } if (!hiEsPropi(I, z, x, y)) { return null; }
  const k = z + '/' + x + '/' + y; let p = propis.get(k);
  if (!p) {
    p = baixa(new URL(PROPI + z + '_' + x + '_' + y + '.bin', BASE)).then(async (b) => {
      const cap = 4 + N_PR * N_PR * 2, V = new DataView(await b.slice(0, cap).arrayBuffer()), pas = V.getFloat32(0, true), M = new Float32Array(N_PR * N_PR), n = T_FI / N_PR;
      for (let q = 0; q < M.length; q++) { M[q] = V.getInt16(4 + 2 * q, true); }
      const bm = await createImageBitmap(b.slice(cap, b.size, 'image/webp'), { colorSpaceConversion: 'none' }), c = new OffscreenCanvas(T_FI, T_FI), cx = c.getContext('2d', { willReadFrequently: true });
      cx.drawImage(bm, 0, 0); if (bm.close) { bm.close(); }
      const d = cx.getImageData(0, 0, T_FI, T_FI).data, H = new Float32Array(T_FI * T_FI), E = new Int8Array(T_FI), F = new Float32Array(T_FI);
      for (let i = 0; i < T_FI; i++) { const u = Math.max(0, Math.min(N_PR - 1, (i + 0.5) / n - 0.5)); E[i] = Math.min(N_PR - 2, Math.floor(u)); F[i] = u - E[i]; }
      for (let j = 0, q = 0; j < T_FI; j++) {
        const a = E[j] * N_PR, f = F[j];
        for (let i = 0; i < T_FI; i++, q++) { const e = a + E[i], g = F[i]; H[q] = (M[e] * (1 - g) + M[e + 1] * g) * (1 - f) + (M[e + N_PR] * (1 - g) + M[e + N_PR + 1] * g) * f + (d[q * 4] - 128) * pas; }
      }
      // Cap a on ja no hi ha peces (més avall de la neu habitual), passa de mica en mica al relleu de 30 m
      const R = 24, v = [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([i, j]) => z >= Z_FI && !hiEsPropi(I, z, x + i, y + j)); let P = null;   // les de lluny no: ja hi van barrejats
      if (v.some(Boolean)) {
        P = new Float32Array(T_FI * T_FI); const U = T_FI - 1;
        for (let j = 0, q = 0; j < T_FI; j++) { for (let i = 0; i < T_FI; i++, q++) { P[q] = Math.min(1, v[0] ? i / R : 1, v[1] ? (U - i) / R : 1, v[2] ? j / R : 1, v[3] ? (U - j) / R : 1); } }
      }
      return { H, P };
    }).catch(() => { propis.delete(k); return FALTA_FI; });
    propis.set(k, p); if (propis.size > 16) { propis.delete(propis.keys().next().value); }
  }
  return p;
}
async function llumFina(z, x, y, SOL, espera) {
  if (z < 13) { return null; }
  if (espera < 0) { return undefined; }   // ja es demanarà en la passada de detall
  const zf = z > 13 ? 13 : 12, k = z - zf, X = x >> k, Y = y >> k, H = await ambLimit(relleuPropi(zf, X, Y), espera);
  if (!H || H.falta) { return H ? undefined : H; }
  const s = T_FI >> k, r = campsLlum(H.H, T_FI, midaPx(z, y, s), SOL, (x - (X << k)) * s, (y - (Y << k)) * s, s);
  if (H.P) {
    const ox = (x - (X << k)) * s, oy = (y - (Y << k)) * s, d = (v) => (v < 0 ? 0 : v > T_FI - 1 ? T_FI - 1 : v); r.P = new Float32Array(r.S * r.S);
    for (let j = -1, q = 0; j <= s; j++) { for (let i = -1; i <= s; i++, q++) { r.P[q] = H.P[d(oy + j) * T_FI + d(ox + i)]; } }
  }
  return r;
}
// Classe de cada píxel de les peces (mateixos colors que tots els mapes del web): 0 res · 1 clapes · 2 neu. El que no es veu (núvol o fora de
// la passada) no es pinta, excepte els petits buits envoltats de neu de neuLocal a la vista real de prop
function classe(r, g, b, a) {
  if (a < 128) { return 0; }
  return b > r + 40 ? (r < 100 ? 2 : 1) : 0;
}
// Pesos de la B-spline cúbica: un camp suau a partir dels píxels de 0 i 1, sense escales
function pesosCR(t) {
  const u = 1 - t, t2 = t * t, t3 = t2 * t;
  return [u * u * u / 6, (3 * t3 - 6 * t2 + 4) / 6, (-3 * t3 + 3 * t2 + 3 * t + 1) / 6, t3 / 6];
}
// Neu en HD quan t'hi apropes: el contorn dels píxels de 20 m es dibuixa com una corba (B-spline tallada a 0,5) amb
// antialiàs d'1 píxel de pantalla, en lloc de seguir les escales de la quadrícula. Cap píxel no es perd ni se'n crea:
// un píxel de neu aïllat (o un forat aïllat dins la neu) que la corba faria desaparèixer es dibuixa com un punt rodó.
// Les classes es calculen per blocs de 256 píxels (5 km), només els que toca el que es mira: una peça en té cinc milions, i cada treballador les classificava
// totes abans de pintar res. La imatge descodificada, que ocupa 20 MB, es deixa anar quan fa tres segons que no se'n demana cap bloc
const pecesNeu = {}, BLOC = 256;
function imatgePeca(p) {
  return imatgeNeu(p.u, 3000).then(b => { p.W = b.width; p.H = b.height; return b; });
}
const pecaNeu = (u) => { const p = pecesNeu[u] || (pecesNeu[u] = { u, W: 0, H: 0, blocs: new Map() }); return p.W ? Promise.resolve(p) : imatgePeca(p).then(() => p); };
async function classesPeca(u, finestra) {   // finestra(W, H): [x0, x1, y0, y1], els píxels que calen
  const p = await pecaNeu(u);
  const [x0, x1, y0, y1] = finestra(p.W, p.H), w = x1 - x0, h = y1 - y0; if (w <= 0 || h <= 0) { return p; }
  const llista = []; for (let b = Math.floor(y0 / BLOC); b * BLOC < y1; b++) { for (let a = Math.floor(x0 / BLOC); a * BLOC < x1; a++) { llista.push([a, b, b * 1000 + a]); } }
  const im = llista.some((l) => !p.blocs.has(l[2])) ? await imatgePeca(p) : null, K = new Uint8Array(w * h);
  for (const [a, b, k] of llista) {
    let B = p.blocs.get(k); if (!B) { p.blocs.set(k, B = classesBloc(im, a * BLOC, b * BLOC)); }
    const c0 = Math.max(x0, a * BLOC), c1 = Math.min(x1, (a + 1) * BLOC), f1 = Math.min(y1, (b + 1) * BLOC);
    for (let y = Math.max(y0, b * BLOC); y < f1; y++) { const o = (y - b * BLOC) * BLOC - a * BLOC; K.set(B.subarray(o + c0, o + c1), (y - y0) * w + c0 - x0); }
  }
  return { W: p.W, H: p.H, K };
}
function classesBloc(im, x, y) {
  const cx = llenc(BLOC), K = new Uint8Array(BLOC * BLOC); cx.imageSmoothingEnabled = false; cx.drawImage(im, -x, -y);
  const px = new Uint32Array(cx.getImageData(0, 0, BLOC, BLOC).data.buffer); let ant = 0, cl = 0; deixaLlenc(cx);
  for (let q = 0; q < px.length; q++) { const v = px[q]; if (v !== ant) { ant = v; const r = v & 255, g = (v >> 8) & 255, b = (v >> 16) & 255, a = v >>> 24; cl = esNuvol(r, g, b, a) ? 3 : a >= 128 && dePle(r, g, b) >= 0 ? 5 : classe(r, g, b, a); } K[q] = cl; }
  return K;
}
// Amplada de la vora de la neu, en metres. El satèl·lit no la sap més fina que el seu píxel (20 m); una ratlla d'un píxel de pantalla semblava retallada
// amb tisores. El contorn, que és el centre d'aquesta franja, no es mou
const VORA_NEU = 10;
// Només per a la vista real de prop de l'última passada. Classe 3 = groc de núvol,
// mai la passada incompleta, un píxel transparent ni dades recuperades d'un altre dia.
const esNuvol = (r, g, b, a) => a >= 128 && r >= 245 && g >= 198 && g <= 210 && b <= 27;
const COSTAT = 96, AREA = 2500, PROFUNDITAT = 15;
// Buit de núvol envoltat només de neu, contínua o a clapes. Fins a 100 ha a
// 20 m/píxel, 96 cel·les per eix i 15 anells com a màxim des del contorn.
// Es treballa en una còpia. 4 = visitat, 5 = dada recuperada d'un altre dia.
function interpola(K, w, h, x0, x1, y0, y1) {
  const cua = new Int32Array(AREA + 1), veins = [-w-1, -w, -w+1, -1, 1, w-1, w, w+1];
  const valors = new Uint8Array(AREA);
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const o = y * w + x;
      if (K[o] !== 3) { continue; }
      let n = 1, be = true, a = x, b = x, c = y, d = y;
      K[o] = 4; cua[0] = o;
      for (let i = 0; i < n && be; i++) {
        const q = cua[i], u = q % w, v = Math.floor(q / w);
        a = Math.min(a, u); b = Math.max(b, u); c = Math.min(c, v); d = Math.max(d, v);
        if (!u || !v || u === w - 1 || v === h - 1 || b - a >= COSTAT || d - c >= COSTAT) { be = false; break; }
        for (const pas of veins) {
          const k = q + pas;
          if (K[k] === 3) {
            K[k] = 4; cua[n++] = k;
            if (n > AREA) { be = false; break; }
          } else if (K[k] !== 1 && K[k] !== 2 && K[k] !== 4) { be = false; break; }
        }
      }
      // Avança un anell cada cop. Voten els veïns de l'anell anterior, amb
      // més pes als ortogonals. Empats a favor de clapes. L'ordre no influeix.
      let fets = 0;
      for (let pas = 0; be && fets < n && pas < PROFUNDITAT; pas++) {
        let fi = fets;
        for (let i = fets; i < n; i++) {
          const q = cua[i]; let vot = 0, vist = false;
          for (let j = 0; j < 8; j++) {
            const v = K[q + veins[j]];
            if (v !== 1 && v !== 2) { continue; }
            vist = true;
            const pes = j === 1 || j === 3 || j === 4 || j === 6 ? 2 : 1;
            vot += v === 2 ? pes : -pes;
          }
          if (vist) { cua[i] = cua[fi]; cua[fi] = q; valors[fi++] = vot > 0 ? 2 : 1; }
        }
        while (fets < fi) { K[cua[fets]] = valors[fets]; fets++; }
      }
      // Si falla una sola condició es descarta el buit sencer, incloses les vores.
      if (fets !== n) { for (let i = 0; i < n; i++) { K[cua[i]] = 0; } }
    }
  }
}
// La primera passada i la de detall comparteixen només la classificació visual.
// Clau per imatge (inclosa la data) i finestra exacta, fins a 32 finestres per treballador.
const finestresNeu = new Map();
async function neuLocal(url, im, x0, x1, y0, y1, real) {
  const K = im.K;
  if (!K) { return; }
  if (real && K.includes(3)) {
    const clau = [url, x0, x1, y0, y1].join('|'), fet = finestresNeu.get(clau);
    if (fet) { K.set(fet); return; }
    const a = Math.max(0, x0 - COSTAT), b = Math.min(im.W, x1 + COSTAT);
    const c = Math.max(0, y0 - COSTAT), d = Math.min(im.H, y1 + COSTAT);
    const M = (await classesPeca(url, () => [a, b, c, d])).K;
    if (M.includes(1) || M.includes(2)) {
      interpola(M, b - a, d - c, x0 - a, x1 - a, y0 - c, y1 - c);
      for (let y = y0; y < y1; y++) {
        const i = (y - c) * (b - a) + x0 - a;
        K.set(M.subarray(i, i + x1 - x0), (y - y0) * (x1 - x0));
      }
    } else { for (let i = 0; i < K.length; i++) { if (K[i] === 3) { K[i] = 0; } } }
    if (M.includes(5)) {
      for (let i = 0; i < K.length; i++) { if (K[i] === 5) { K[i] = 2; } }
    }
    if (K.length <= 65536 && K.length > 1) {
      finestresNeu.set(clau, K.slice());
      if (finestresNeu.size > 32) { finestresNeu.delete(finestresNeu.keys().next().value); }
    }
  } else if (K.includes(3) || K.includes(5)) {
    for (let i = 0; i < K.length; i++) {
      if (K[i] === 3) { K[i] = 0; } else if (K[i] === 5) { K[i] = 2; }
    }
  }
}
// La consulta d'un punt manté l'observació i indica a part si s'ha interpolat.
async function estimada(capa, lat, lon) {
  for (const p of capa.parts) {
    const l = p.limits;
    if (lat < l[0][0] || lat >= l[1][0] || lon < l[0][1] || lon >= l[1][1]) { continue; }
    let x, y;
    const im = await classesPeca(p.url, (W, H) => {
      x = Math.floor((lon - l[0][1]) / (l[1][1] - l[0][1]) * W);
      y = Math.floor((mercY(l[1][0]) - mercY(lat)) / (mercY(l[1][0]) - mercY(l[0][0])) * H);
      return [x, x+1, y, y+1];
    });
    if (im.K[0] !== 3) { continue; }
    await neuLocal(p.url, im, x, x+1, y, y+1, true);
    if (im.K[0] === 2 || im.K[0] === 1) { return true; }
  }
  return false;
}
// Mostreig de totes les files. Separat de les baixades, el bucle de píxels
// es pot optimitzar des de la primera peça.
function filesHD(T, sy, sy1, y0, H, w, h, files, cols, tall, primera, cob, fneu) {
  const { KA, KN, K, U } = files, { CI, CW, AX, DX, trams } = cols;
  const { R2, VS, VF, F0, F1 } = tall, SA = new Float64Array(w), SN = new Float64Array(w);
  let algun = false, gruix = false;
  for (let j = 0; j < T; j++) {
    const v = sy + (j + 0.5) / T * (sy1 - sy); if (v < 0 || v >= H) { continue; }
    const g = v - 0.5, g0 = Math.floor(g), fyy = g - g0, [p0, p1, p2, p3] = pesosCR(fyy), dy2 = (fyy >= 0.5 ? 1 - fyy : fyy) ** 2, fila = j * T;
    const ri = (k) => Math.min(h - 1, Math.max(0, g0 - 1 + k - y0)) * w, r0 = ri(0), r1 = ri(1), r2 = ri(2), r3 = ri(3), rp = fyy >= 0.5 ? r2 : r1, filaBloc = r3 - r0 === 3 * w;
    // Cada columna de píxels del satèl·lit, sumada de dalt a baix amb els seus pesos: SA, neu i clapes; SN, només neu
    for (let c = 0; c < w; c++) { SA[c] = p0 * KA[r0 + c] + p1 * KA[r1 + c] + p2 * KA[r2 + c] + p3 * KA[r3 + c]; SN[c] = p0 * KN[r0 + c] + p1 * KN[r1 + c] + p2 * KN[r2 + c] + p3 * KN[r3 + c]; }
    for (let t = 0; t < trams.length; t++) {
      const i0 = trams[t][0], i1 = trams[t][1], c0 = CI[i0 * 4], c1 = CI[i0 * 4 + 1], c2 = CI[i0 * 4 + 2], c3 = CI[i0 * 4 + 3];
      if (filaBloc && c3 - c0 === 3) {
        const ub = U[r0 + c0];
        if (ub !== 255) {
          if (!ub) { continue; }
          const fn = ub === 1 ? F0 : F1; algun = gruix = true;
          if (!primera) { for (let q = fila + i0; q < fila + i1; q++) { if (cob[q] < 1) { fneu[q] = fn; cob[q] = 1; } } } else { for (let q = fila + i0; q < fila + i1; q++) { fneu[q] = fn; cob[q] = 1; } }
          continue;
        }
      }
      const a0 = SA[c0], a1 = SA[c1], a2 = SA[c2], a3 = SA[c3]; if (a0 + a1 + a2 + a3 === 0) { continue; }
      const n0 = SN[c0], n1 = SN[c1], n2 = SN[c2], n3 = SN[c3], k1 = K[rp + c1], k2 = K[rp + c2];
      for (let i = i0, o = i0 * 4; i < i1; i++, o += 4) {
        let s = a0 * CW[o] + a1 * CW[o + 1] + a2 * CW[o + 2] + a3 * CW[o + 3], n = n0 * CW[o] + n1 * CW[o + 1] + n2 * CW[o + 2] + n3 * CW[o + 3];
        // El píxel de dades més proper mana a dins d'un cercle de radi 0,38 píxels al voltant del seu centre
        const kp = AX[i] === 2 ? k2 : k1, d2 = DX[i] * DX[i] + dy2;
        if (d2 < R2) {
          const dot = Math.min(1, (0.38 - Math.sqrt(d2)) * VS + 0.5) - 0.5;
          if (kp) { if (s < 0.5 + dot / VS) { s = 0.5 + dot / VS; if (kp === 2) { n = s; } } } else if (s > 0.5 - dot / VS) { s = 0.5 - dot / VS; }
        }
        const c = (s - 0.5) * VS + 0.5; if (!(c > 1e-6)) { continue; }   // i no 0: al mig d'un forat, l'arrodoniment hi deixava una ombra de neu
        const q = fila + i, f = ((s > 0.05 ? Math.min(1, n / s) : kp === 1 ? 0 : 1) - 0.5) * VF + 0.5, e = c > 1 ? 1 : c;
        algun = true; if (e > 0.4) { gruix = true; }
        if (e > cob[q]) { fneu[q] = f < 0 ? 0 : f > 1 ? 1 : f; }
        cob[q] = cob[q] + e > 1 ? 1 : cob[q] + e;
      }
    }
  }
  return { algun, gruix };
}
async function campsHD(capa, lon0, lon1, my0, my1, T, mpx, real) {
  const cob = camp(T * T, true), fneu = camp(T * T);   // fneu només es llegeix on cob > 0
  let res = false, falta = false, algun = false, gruix = false, primera = true;   // gruix: hi ha prou neu en algun punt perquè calgui la llum fina i el gra
  // Les peces de les altres regions i les del Pirineu català comparteixen tessel·la: cadascuna només té dades al seu costat del límit, i
  // la que hi és buida no ha d'esborrar la neu de l'altra
  for (const p of capa.parts) {
    const l = p.limits, pn = mercY(l[1][0]), ps = mercY(l[0][0]);
    if (l[1][1] <= lon0 || l[0][1] >= lon1 || pn <= my1 || ps >= my0) { continue; }
    let sx, sx1, sy, sy1, x0, x1, y0, y1, im;
    const finestra = (W, H) => {
      sx = (lon0 - l[0][1]) / (l[1][1] - l[0][1]) * W; sx1 = (lon1 - l[0][1]) / (l[1][1] - l[0][1]) * W; sy = (pn - my0) / (pn - ps) * H; sy1 = (pn - my1) / (pn - ps) * H;
      x0 = Math.max(0, Math.floor(Math.min(sx, sx1)) - 2); x1 = Math.min(W, Math.ceil(Math.max(sx, sx1)) + 2); y0 = Math.max(0, Math.floor(sy) - 2); y1 = Math.min(H, Math.ceil(sy1) + 2);
      return [x0, x1, y0, y1];
    };
    try { im = await classesPeca(p.url, finestra); await neuLocal(p.url, im, x0, x1, y0, y1, real); } catch (e) { falta = true; continue; }
    const W = im.W, H = im.H;
    // Cada peça té la seva mida de píxel: la vora (al 50 %) es talla abans d'ajuntar-les. VS i VF, com de dret és el tall de la neu i el de neu i clapes,
    // que és més ample: no és una vora del terreny
    const aug = Math.max(1, T / (sx1 - sx)), tou = Math.max(1, VORA_NEU / mpx), VS = aug / tou, VF = Math.max(1, VS / 2), F0 = Math.max(0, 0.5 - 0.5 * VF), F1 = Math.min(1, 0.5 + 0.5 * VF);
    const w = x1 - x0, h = y1 - y0; if (w <= 0 || h <= 0) { continue; }
    res = true;
    // Si una sola classe cobreix la peça i el marge, l'esplín és constant.
    // És el mateix resultat que el camí ràpid de blocs de 4 × 4.
    const K = im.K;
    if (primera && sx >= 0 && sy >= 0 && sx1 <= W && sy1 <= H && K.every(v => v === K[0])) {
      if (!K[0]) { continue; }
      cob.fill(1); fneu.fill(K[0] === 1 ? F0 : F1);
      algun = gruix = true; primera = false; continue;
    }
    const KA = new Uint8Array(w * h), KN = new Uint8Array(w * h); let hi = 0;   // KA: hi ha neu o clapes · KN: hi ha neu
    for (let q = 0; q < K.length; q++) { const c = K[q]; hi |= c; KA[q] = c ? 1 : 0; KN[q] = c >> 1; }
    if (!hi) { continue; }
    // U = classe del bloc de 4 × 4 que comença a cada píxel si és tot igual (255 si no): camí ràpid lluny de les vores
    const U = new Uint8Array(w * h).fill(255), FI = new Uint8Array(w * h).fill(255);
    for (let b = 0; b < h; b++) { for (let a = 0, o = b * w; a + 3 < w; a++, o++) { const c = K[o]; if (K[o + 1] === c && K[o + 2] === c && K[o + 3] === c) { FI[o] = c; } } }
    for (let o = 0, n = (h - 3) * w; o < n; o++) { const c = FI[o]; if (c !== 255 && FI[o + w] === c && FI[o + 2 * w] === c && FI[o + 3 * w] === c) { U[o] = c; } }
    // Per a cada columna i fila de la tessel·la: els 4 píxels veïns i els seus pesos (la quadrícula és separable). Les columnes que miren els
    // mateixos quatre píxels van juntes (trams): de prop són desenes de píxels seguits
    const CI = new Int32Array(T * 4), CW = new Float32Array(T * 4), AX = new Uint8Array(T), DX = new Float32Array(T), trams = [];
    for (let i = 0; i < T; i++) {
      const u = sx + (i + 0.5) / T * (sx1 - sx), dins = u >= 0 && u < W;
      const g = u - 0.5, g0 = Math.floor(g), fx = g - g0, pw = pesosCR(fx);
      AX[i] = fx >= 0.5 ? 2 : 1; DX[i] = fx >= 0.5 ? 1 - fx : fx;
      for (let k = 0; k < 4; k++) { CI[i * 4 + k] = Math.min(w - 1, Math.max(0, g0 - 1 + k - x0)); CW[i * 4 + k] = pw[k]; }
      if (!dins) { continue; }
      const t = trams[trams.length - 1];
      if (t && t[1] === i && t[2] === g0) { t[1] = i + 1; } else { trams.push([i, i + 1, g0]); }
    }
    const R2 = (0.38 + 0.5 / VS) ** 2;
    const r = filesHD(T, sy, sy1, y0, H, w, h, { KA, KN, K, U }, { CI, CW, AX, DX, trams }, { R2, VS, VF, F0, F1 }, primera, cob, fneu);
    algun ||= r.algun; gruix ||= r.gruix;
    primera = false;
  }
  if (res || falta) { return { cob, fneu, falta, algun, gruix }; }
  deixa(cob, fneu); return null;
}
// ---------- El terreny de sota la neu ----------
// Els arbres, els blocs i les parets dretes, trets de la mateixa foto sense neu que es veu al mapa. On la neu és a clapes, s'hi veuen. On el satèl·lit la veu
// sencera, no: queda tota blanca, i el que hi ha a sota només hi fa una mica d'ombra, que dona forma a les canals i als esperons (amb la
// roca de la foto d'estiu sortint per les parets, ni el dia de més neu no ho semblava). És pintura, no dada: la superfície pintada no canvia. Els colors del
// mapa de neu (mode «mapa») no en porten.
// espera (a cada petició): els ms que la neu espera que arribi la foto; 0, els que calguin; negatiu, ni es demana. Si no hi és, la neu surt llisa, la resposta ho
// diu (faltaGra) i la pàgina la torna a demanar. Abans era el que més feia esperar
function ambLimit(p, espera) {
  if (!espera) { return p; }
  let tic;
  const temps = new Promise((ok) => { tic = setTimeout(ok, espera); });
  return Promise.race([p, temps]).finally(() => clearTimeout(tic));
}
const llencos = {};   // els llenços també passen d'una peça a l'altra (deixaLlenc)
function llenc(T) {
  const cx = (llencos[T] || []).pop(); if (!cx) { return new OffscreenCanvas(T, T).getContext('2d', { willReadFrequently: true }); }
  cx.globalCompositeOperation = 'source-over'; cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = 'low'; cx.clearRect(0, 0, T, T); return cx;
}
function deixaLlenc(cx) { const T = cx.canvas.width, l = llencos[T] || (llencos[T] = []); if (l.length < 12 && !l.includes(cx)) { l.push(cx); } }
// La foto d'una peça, amb tot el que hi posa el mapa: l'ortofoto de l'ICGC i, a sobre, la de fora de Catalunya o la del 2019. De lluny, la pròpia sola
// Torna el que s'ha de dibuixar (im) i com deixar-ho anar (fi)
async function terra(z, x, y) {
  const propia = z >= 14 ? hiHaFina(z, x, y) : null; if (propia) { propia.catch(() => {}); } const tapada = z >= 12 && await aCella('opac', z, x, y), sola = z >= 14 && await propia;
  const im = tapada ? null : await ORTOS.icgc(z, x, y);
  if (sola) {
    const f = await dadesFina(z, x, y), cx = llenc(256), c2 = llenc(256); c2.putImageData(f, 0, 0); if (im) { cx.drawImage(im, 0, 0); im.close(); } cx.drawImage(c2.canvas, 0, 0); deixaLlenc(c2);
    return { im: cx.canvas, fi: () => deixaLlenc(cx) };
  }
  // Al mig d'Andorra cap ortofoto no té detall: de prop hi ha d'haver la foto pròpia, com al mapa. Sense, la neu hi sortia negra
  const cx = llenc(256); if (im) { cx.drawImage(im, 0, 0); im.close(); } await posaPropia(cx, z, x, y, 256);
  return { im: cx.canvas, fi: () => deixaLlenc(cx) };
}
// On hi ha arbres (0 a 1), en T x T píxels: ESA WorldCover, 10 m (scripts/arbres_3d.py). Pel color sol, un prat fosc i un bosc d'avets són iguals
let llistaArbres = null;
const pecesArbres = new Map();
async function arbres(z, x, y, T) {
  llistaArbres = llistaArbres || baixa(new URL('img/fons-regions/arbres/llista.json', BASE)).then((b) => b.text()).then((t) => JSON.parse(t).llista);
  llistaArbres.catch(() => { llistaArbres = null; });
  const za = z >= 11 ? 11 : 9, k = z - za, n = (x >> k) + '/' + (y >> k); if (!((await llistaArbres)[za] || []).includes(n)) { return null; }
  let p = pecesArbres.get(za + '/' + n);
  if (!p) { p = baixa(new URL('img/fons-regions/arbres/' + za + '/' + n + '.webp', BASE)).then((b) => createImageBitmap(b)); pecesArbres.set(za + '/' + n, p); p.catch(() => pecesArbres.delete(za + '/' + n)); if (pecesArbres.size > 12) { pecesArbres.delete(pecesArbres.keys().next().value); } }
  const f = await p, cx = llenc(T), q = f.width / 2 ** k, e = T / q;
  cx.imageSmoothingQuality = 'high'; dibuixaTros(cx, f, (x - ((x >> k) << k)) * q - 1, (y - ((y >> k) << k)) * q - 1, q + 2, q + 2, -e, -e, T + 2 * e, T + 2 * e);
  const d = cx.getImageData(0, 0, T, T).data; deixaLlenc(cx); return d;
}
// Desenfocament de caixa separable de radi R
function mitjana(L, T, R) {
  const N = T * T, B = camp(N), tmp = camp(N), D = 2 * R + 1, U = T - 1;
  for (let j = 0; j < T; j++) {
    let s = 0; const o = j * T;
    for (let i = -R; i <= R; i++) { s += L[o + (i < 0 ? 0 : i)]; }
    for (let i = 0; i < T; i++) { tmp[o + i] = s / D; s += L[o + (i + R + 1 > U ? U : i + R + 1)] - L[o + (i < R ? 0 : i - R)]; }
  }
  // De dalt a baix, totes les columnes alhora: una per una, cada píxel era en un lloc diferent de la memòria i costava el triple
  const c = new Float64Array(T);
  for (let j = -R; j <= R; j++) { const o = (j < 0 ? 0 : j) * T; for (let i = 0; i < T; i++) { c[i] += tmp[o + i]; } }
  for (let j = 0; j < T; j++) {
    const o = j * T, e = (j + R + 1 > U ? U : j + R + 1) * T, f = (j < R ? 0 : j - R) * T;
    for (let i = 0; i < T; i++) { B[o + i] = c[i] / D; c[i] += tmp[e + i] - tmp[f + i]; }
  }
  deixa(tmp); return B;
}
//   rgb: el terreny sense neu · fi: el gra, ±5 % de brillantor · taca: -1 (més fosc que el del voltant) a 1 · surt: arbres i blocs sols · bosc: els arbres d'un bosc, més com més fosques són les capçades
async function textura(z, x, y, T, espera) {
  if (!ORTO || z < 9 || z > 18) { return null; }
  if (espera < 0) { return undefined; }   // el mapa s'està obrint: ni es demana, que passaria davant del relleu i de la neu
  const boscos = arbres(z, x, y, T).catch(() => null), h = T >> 1;
  // Un sol termini per a les ortofotos i el bosc. Retorna també els llenços
  // que arribin tard o quan una altra de les quatre fotos hagi fallat.
  const fotos = z < 13 ? [terra(z, x, y)] : [0, 1, 2, 3].map(k => terra(z + 1, 2 * x + (k & 1), 2 * y + (k >> 1)));
  let paquet;
  try { paquet = await ambLimit(Promise.all([Promise.all(fotos), boscos]), espera); }
  catch { paquet = null; }
  if (!paquet) {
    fotos.forEach(p => p.then(m => m.fi(), () => {}));
    return undefined;
  }
  const [ims, A] = paquet, cx = llenc(T); cx.imageSmoothingQuality = 'high';
  try {
    ims.forEach((m, k) => { if (ims.length === 1) { cx.drawImage(m.im, 0, 0, T, T); } else { cx.drawImage(m.im, (k & 1) * h, (k >> 1) * h, h, h); } });
  } finally { ims.forEach(m => m.fi()); }
  const d = cx.getImageData(0, 0, T, T).data, N = T * T, L = camp(N), taca = camp(N), surt = camp(N), bosc = A ? camp(N) : null; deixaLlenc(cx);
  for (let q = 0, k = 0; q < N; q++, k += 4) { L[q] = 0.3 * d[k] + 0.59 * d[k + 1] + 0.11 * d[k + 2]; }
  const B = mitjana(L, T, 2), B2 = mitjana(L, T, 7), u = T - 1, FS = z >= 14 ? 0.85 : z > 12 ? 0.7 : 0.45;   // de lluny, el que és fosc i estret ja no són arbres: són les ombres de les carenes
  for (let j = 0, q = 0; j < T; j++) {
    const s0 = Math.max(0, j - 6) * T, s1 = Math.min(u, j + 6) * T, o = j * T;
    for (let i = 0; i < T; i++, q++) {
      const l = L[q], v = (l - B[q]) / 255, w = (l - B2[q]) / 40;
      // Un arbre sol o un bloc és més fosc que el que té a banda i banda; la vora de l'ombra d'una paret, només que el d'un costat
      const e = B[o + (i < 6 ? 0 : i - 6)], d1 = B[o + (i > u - 6 ? u : i + 6)], n = B[s0 + i], m = B[s1 + i], h = e < d1 ? e : d1, k = n < m ? n : m, g = (h > k ? h : k) + 6;
      surt[q] = l >= 0.9 * g ? 0 : FS * rampa((0.9 - l / g) / 0.36); if (A) { bosc[q] = A[q * 4] / 255 * (0.1 + 0.45 * rampa((70 - l) / 45)); }
      L[q] = v < -0.05 ? -0.05 : v > 0.05 ? 0.05 : v; taca[q] = w < -1 ? -1 : w > 1 ? 1 : w;
    }
  }
  deixa(B, B2);
  return { fi: L, taca, surt, bosc, rgb: d };
}
// El gra, sencer de prop (z ≥ 14) i menys a z13: de més lluny ja no es veu com a gra sinó com a taques
const forcaTextura = (z) => (z >= 14 ? 1 : z >= 13 ? 0.4 : 0), BASE_TEXTURA = 0.97;
// ---------- La foto de fora de Catalunya, amb detall (capa «foto-fina») ----------
// Els colors són els de la foto pròpia de Sentinel-2 (14 m, un dia sense neu, igualada a l'ortofoto) i el detall, el d'una ortofoto oficial: la
// lluminositat de cada píxel dividida per la mitjana de la seva cel·la de 28 m. A França, la BD ORTHO de l'IGN francès (20 cm); a l'Aragó i Navarra,
// la de l'ICGC, que hi porta la de l'IGN espanyol (25 cm). No s'inventa res: on cap ortofoto no té detall, queda la foto de 14 m. Quina toca a
// cada lloc ho diu scripts/fons_fina.py; a les cel·les de la frontera hi van totes dues, i mana la francesa on té imatge
const fotosPropies = {};
let llistaPropia = null;
let TONS = null;   // tons de la foto sense neu (img/foto-neta/neta.json)
const llistes = () => Promise.all(['img/fons-regions/llista.json', 'img/foto-neta/neta.json'].map((f) => baixa(new URL(f, BASE)).then((b) => b.text()).then(JSON.parse)))
  .then(([l, n]) => { TONS = n.to; return Object.assign(l, { neta: n.llista }); });
function fotoPropia(nom, z, x, y) {
  const k = nom + '/' + z + '/' + x + '/' + y;
  if (!fotosPropies[k]) {
    llistaPropia = llistaPropia || llistes();
    llistaPropia.catch(() => { llistaPropia = null; });
    fotosPropies[k] = llistaPropia.then((l) => (((l[nom] || {})[z] || []).includes(x + '/' + y)
      ? baixa(new URL('img/' + (nom === 'neta' ? 'foto-' : 'fons-regions/') + k + '.webp', BASE)).then((b) => createImageBitmap(b)) : null));
    fotosPropies[k].catch(() => { delete fotosPropies[k]; });
    const claus = Object.keys(fotosPropies);
    if (claus.length > 72) { delete fotosPropies[claus[0]]; }   // sense tancar-la: una peça que espera l'ortofoto encara la pot necessitar
  }
  return fotosPropies[k];
}
const ORTOS = {
  icgc: (z, x, y) => baixa(ORTO.replace('{z}', z).replace('{x}', x).replace('{y}', y)).then((b) => createImageBitmap(b)),
  ign: (z, x, y) => baixa('https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&TILEMATRIXSET=PM&FORMAT=image/jpeg&TILEMATRIX='
    + z + '&TILECOL=' + x + '&TILEROW=' + y).then((b) => createImageBitmap(b), (e) => { if (/^404 /.test(e.message)) { return null; } throw e; })   // on no en té respon 404: no és cap error, i a la frontera hi ha la de l'ICGC
};
// On una ortofoto no té imatge: la de l'ICGC és transparent i la francesa, blanca. El blanc també és la neu vella més clara: allà tampoc no se n'agafa el detall
const senseImatge = (d, k) => d[k + 3] < 255 || (d[k] > 247 && d[k + 1] > 247 && d[k + 2] > 247);
// A Safari, la targeta gràfica rep aquestes imatges sense multiplicar els colors per l'opacitat, i la neu a clapes (mig transparent) es veia blanca
// del tot, com la neu sencera. La pàgina ho comprova (premulCal, a neu3d.js) i llavors es multipliquen aquí. createImageBitmap també ho
// arreglava, però al WebKit hi sortien peces de soroll i peces d'un altre lloc
let PREMUL = false;
// Al WebKit, les peces es fan en un llenç de memòria (willReadFrequently). Amb un de la targeta gràfica, més de la meitat de les de foto fina ensenyaven la d'un
// altre lloc: la targeta reaprofita la memòria del llenç abans que el mapa se l'hagi copiada. Al Chrome no passa, i allà frenaria el gir entre un 6 i un 11 %
let MEMORIA = null;
function imatgeDe(c, d) {
  if (PREMUL) { const p = d.data; for (let k = 0; k < p.length; k += 4) { const a = p[k + 3]; if (a && a < 255) { p[k] = p[k] * a / 255; p[k + 1] = p[k + 1] * a / 255; p[k + 2] = p[k + 2] * a / 255; } } }
  c.getContext('2d', MEMORIA).putImageData(d, 0, 0);
  return c.transferToImageBitmap();
}
// Mitjana de lluminositat de cada cel·la de 28 m d'una peça de zoom 14 de l'ortofoto (64 × 64; 0, sense imatge). Surt sempre d'aquí, sigui quin sigui el
// zoom, i es llegeix a través de les vores: calculada dins de cada peça, de prop s'hi veien quadrats de fins a un 19 % més clars o més foscos
const graelles = new Map();
function graella(font, x, y) {
  const k = font + '/' + x + '/' + y; let g = graelles.get(k);
  if (!g) {
    g = ORTOS[font](14, x, y).then((im) => {
      const M = new Float32Array(4096), buits = new Uint8Array(4096); if (!im) { return M; }
      const cx = llenc(256); cx.drawImage(im, 0, 0); im.close();
      const d = cx.getImageData(0, 0, 256, 256).data; deixaLlenc(cx);
      for (let q = 0; q < 65536; q++) {
        const c = (q >> 10) * 64 + ((q & 255) >> 2);
        M[c] += (0.3 * d[q * 4] + 0.59 * d[q * 4 + 1] + 0.11 * d[q * 4 + 2] + 6) / 16; if (font !== 'icgc' && senseImatge(d, q * 4)) { buits[c] = 1; }
      }
      for (let c = 0; c < 4096; c++) { if (buits[c]) { M[c] = 0; } }
      return M;
    });
    graelles.set(k, g); g.catch(() => graelles.delete(k)); if (graelles.size > 200) { graelles.delete(graelles.keys().next().value); }
  }
  return g;
}
// L'ortofoto del 2019 de l'ICGC, feta gairebé sense neu i amb el sol alt, on la vigent en porta de vella (scripts/foto_neta.py). La nostra foto de 14 m del zoom 12 ja diu
// on va i amb quina opacitat; aquí se n'agafa el detall, amb els mateixos tons. És un servei WMS: es demana amb les coordenades de la peça
const MERC = 20037508.342789244;
function ortoNeta(z, x, y) {
  const s = 2 * MERC / 2 ** z;
  return baixa('https://geoserveis.icgc.cat/servei/catalunya/orto-territorial/wms?service=WMS&version=1.1.1&request=GetMap&layers=ortofoto_25cm_color_2019&styles=&srs=EPSG:3857&width=256&height=256&format=image/jpeg&bbox='
    + [x * s - MERC, MERC - (y + 1) * s, (x + 1) * s - MERC, MERC - y * s].map((v) => v.toFixed(3)).join(',')).then((b) => createImageBitmap(b));
}
async function posaNeta(cx, z, x, y, T) {
  const k = z - 12, f = await fotoPropia('neta', 12, x >> k, y >> k); if (!f) { return; }
  const c2 = new OffscreenCanvas(T, T).getContext('2d', { willReadFrequently: true }), q = f.width / 2 ** k, e = T / q;
  c2.imageSmoothingQuality = 'high'; dibuixaTros(c2, f, (x - ((x >> k) << k)) * q - 2, (y - ((y >> k) << k)) * q - 2, q + 4, q + 4, -2 * e, -2 * e, T + 4 * e, T + 4 * e);
  const A = c2.getImageData(0, 0, T, T).data; let hi = false; for (let i = 3; i < A.length && !hi; i += 4) { hi = A[i] > 0; }
  if (!hi) { return; }
  const im = await ortoNeta(z, x, y); c2.globalCompositeOperation = 'copy'; c2.drawImage(im, 0, 0, T, T); im.close();
  const d = c2.getImageData(0, 0, T, T).data, R = cx.getImageData(0, 0, T, T), o = R.data, [tr, tg, tb] = TONS;
  for (let i = 0; i < d.length; i += 4) {
    const a = A[i + 3] / 255; if (!a) { continue; }
    const r = tr[d[i]], g = tg[d[i + 1]], b = tb[d[i + 2]], l = 0.3 * r + 0.59 * g + 0.11 * b, s = l > 150 ? (150 + (l - 150) * 0.4) / l : 1;   // com a scripts/foto_neta.py
    const sota = o[i + 3] / 255 * (1 - a), t = a + sota;
    o[i] = (r * s * a + o[i] * sota) / t; o[i + 1] = (g * s * a + o[i + 1] * sota) / t; o[i + 2] = (b * s * a + o[i + 2] * sota) / t; o[i + 3] = t * 255;
  }
  cx.putImageData(R, 0, 0);
}
// fina://{z}/{x}/{y}: la foto de fora de Catalunya i la del 2019 de l'ICGC; fina://neta/{z}/{x}/{y}: només aquesta (el mapa de la portada)
async function tesselaFina(url) {
  const p = url.slice('fina://'.length).split('/'), [z, x, y] = p.slice(-3).map(Number);
  const d = await (p[0] === 'neta' ? fesFina(z, x, y, []) : dadesFina(z, x, y));
  return { bm: imatgeDe(new OffscreenCanvas(256, 256), new ImageData(d.data.slice(), 256, 256)) };
}
async function fesFina(z, x, y, ortos) {
  const cx = llenc(256);
  if (ortos.length) { await posaFina(cx, z, x, y, 256, ortos); }
  await posaNeta(cx, z, x, y, 256);
  const d = cx.getImageData(0, 0, 256, 256); deixaLlenc(cx); return d;
}
// La mateixa peça la demanen el mapa i la neu que hi va a sobre: es fa un sol cop
const fetesFina = new Map();
function dadesFina(z, x, y) {
  const k = z + '/' + x + '/' + y; let p = fetesFina.get(k);
  if (!p) { p = ortosDe(z, x, y).then((o) => fesFina(z, x, y, o)); fetesFina.set(k, p); p.catch(() => fetesFina.delete(k)); if (fetesFina.size > 32) { fetesFina.delete(fetesFina.keys().next().value); } }
  return p;
}
// Cel·les del zoom 12 on hi ha una ortofoto amb detall de debò (detall: la de l'ICGC; ign: la francesa) i on la foto pròpia la tapa sencera (opac)
let cella = null;
const cellaDe = () => cella || (cella = baixa(new URL('img/fons-regions/fina.json', BASE)).then((b) => b.text()).then(JSON.parse).catch((e) => { cella = null; throw e; }));
const aCella = async (nom, z, x, y) => { const k = z - 12, f = ((await cellaDe())[nom] || {})[y >> k]; return !!f && f.some(([a, b]) => (x >> k) >= a && (x >> k) <= b); };
const ortosDe = async (z, x, y) => (await Promise.all([['ign', 'ign'], ['detall', 'icgc']].map(async ([l, o]) => ((await aCella(l, z, x, y)) ? o : '')))).filter(Boolean);
const hiHaFina = async (z, x, y) => (await ortosDe(z, x, y)).length > 0 || !!(await fotoPropia('neta', 12, x >> (z - 12), y >> (z - 12)));
// Al mig d'Andorra, la foto de l'ICGC passa de 25 cm a 10 m en línia recta, amb una ratlla negra al mig: la neu hi perdia el gra de cop. En els últims 115 m, el gra de 25 cm s'apaga
// de mica en mica fins al detall gruixut que hi ha a l'altra banda, i la ratlla s'omple amb el del voltant.
// Rectangles de la part de 10 m (oest, sud, est; cap al nord surten d'Andorra), mesurats full per full a la foto del 2025
const FOTO10 = [[1.4384, 42.6049, 1.8], [1.4801, 42.4381, 1.5199], [1.4801, 42.4797, 1.645], [1.4801, 42.5215, 1.8], [1.73, 42.5005, 1.8]];
function apagaVora(R, T, z, x, y) {
  const n = 2 ** z, lon = (i) => (x + (i + 0.5) / T) / n * 360 - 180, lat = (j) => Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + (j + 0.5) / T) / n))) * 180 / Math.PI;
  const prop = FOTO10.filter(([o, s, e]) => lon(T) > o - 0.0015 && lon(0) < e && lat(0) > s - 0.0011); if (!prop.length) { return; }
  // D: metres fins a la part de 10 m; a dins, negatius fins a la vora
  const D = camp(T * T), cols = prop.map(([o, , e]) => Float64Array.from({ length: T }, (_, i) => Math.max(o - lon(i), lon(i) - e) * 82000)); let vora = false;
  for (let j = 0, q = 0; j < T; j++) {
    const l = lat(j), sud = prop.map(([, s]) => (s - l) * 111100);
    for (let i = 0; i < T; i++, q++) {
      let d = 1e4; for (let k = 0; k < sud.length; k++) { const a = cols[k][i], b = sud[k], v = a > 0 && b > 0 ? Math.hypot(a, b) : Math.max(a, b); if (v < d) { d = v; } }
      D[q] = d; if (d > -18 && d < 115) { vora = true; }
    }
  }
  if (vora) {
    // Sumes acumulades del detall (S) i dels píxels que en tenen (N), sense els 18 m de cada banda de la ratlla: la mitjana de qualsevol quadrat, de cop
    const A = T + 1, S = new Float64Array(A * A), N = new Float64Array(A * A), m = 295e5 / n / T;
    for (let j = 0, q = 0; j < T; j++) { for (let i = 0, s = 0, c = 0; i < T; i++, q++) { if (R[q] && Math.abs(D[q]) > 18) { s += R[q]; c++; } const p = (j + 1) * A + i + 1; S[p] = S[p - A] + s; N[p] = N[p - A] + c; } }
    for (let q = 0; q < T * T; q++) {
      const d = D[q]; if (d <= -18 || d >= 115) { continue; }
      const i = q % T, j = (q - i) / T, r = Math.max(1, Math.round(Math.max(12, 36 - Math.abs(d)) / m)), a = Math.max(0, i - r), b = Math.min(T, i + r + 1), e = Math.max(0, j - r) * A, f = Math.min(T, j + r + 1) * A;
      const c = N[f + b] - N[f + a] - N[e + b] + N[e + a], v = c ? (S[f + b] - S[f + a] - S[e + b] + S[e + a]) / c : 1, t = Math.max(0, Math.min(1, (d - 18) / 97));
      R[q] = v + ((R[q] || v) - v) * t * t * (3 - 2 * t);
    }
  }
  deixa(D);
}
// El detall que dona una ortofoto a cada píxel de la peça: quantes vegades és més clar que la mitjana dels 28 m del voltant (0: aquí no té imatge)
async function detallDe(font, z, x, y, T) {
  const im = await ORTOS[font](z, x, y), R = camp(T * T, true); if (!im) { return R; }
  const cx = llenc(T); cx.drawImage(im, 0, 0, T, T); im.close();
  const d = cx.getImageData(0, 0, T, T).data; deixaLlenc(cx);
  // La part de la graella de 28 m que toca aquesta peça, amb una cel·la de més a cada costat
  const F = 64 / 2 ** (z - 14), c0 = (v) => v * F - 0.5, ux = Math.floor(c0(x + 0.5 / T)), uy = Math.floor(c0(y + 0.5 / T)), n = Math.floor(c0(x + 1 - 0.5 / T)) - ux + 2, G = new Float32Array(n * n), G14 = {};
  await Promise.all([0, 32, n - 1].flatMap((i) => [0, 32, n - 1].map((j) => ((ux + Math.min(i, n - 1)) >> 6) + '/' + ((uy + Math.min(j, n - 1)) >> 6))).filter((k, i, l) => l.indexOf(k) === i).map(async (k) => { G14[k] = await graella(font, ...k.split('/')); }));
  for (let j = 0; j < n; j++) { for (let i = 0; i < n; i++) { const a = ux + i, b = uy + j; G[j * n + i] = G14[(a >> 6) + '/' + (b >> 6)][(b & 63) * 64 + (a & 63)]; } }
  const I = new Int32Array(T), FU = new Float64Array(T), M = new Float64Array(n), icgc = font === 'icgc';   // M: la mitjana a l'altura d'aquesta fila (0: aquí no té imatge)
  for (let i = 0; i < T; i++) { const u = c0(x + (i + 0.5) / T) - ux; I[i] = Math.floor(u); FU[i] = u - I[i]; }
  for (let j = 0, q = 0, k = 0; j < T; j++) {
    const v = c0(y + (j + 0.5) / T) - uy, a = Math.floor(v), fv = v - a;
    for (let e = 0; e < n; e++) { const g = G[a * n + e], h = G[(a + 1) * n + e]; M[e] = icgc || (g && h) ? g * (1 - fv) + h * fv : 0; }
    for (let i = 0; i < T; i++, q++, k += 4) {
      const e = I[i], fu = FU[i];
      if (icgc ? d[k + 3] < 255 : senseImatge(d, k) || !(M[e] && M[e + 1])) { continue; }
      const w = (0.3 * d[k] + 0.59 * d[k + 1] + 0.11 * d[k + 2] + 6) / (M[e] * (1 - fu) + M[e + 1] * fu);
      R[q] = w > 1.7 ? 1.7 : w > 0.45 ? w : 0.45;
    }
  }
  if (icgc) { apagaVora(R, T, z, x, y); }
  return R;
}
// La foto pròpia de Sentinel-2, a qualsevol zoom
async function posaPropia(cx, z, x, y, T) {
  const FONTS = [['entorn', 11], ['regions', 12], ['andorra', 12]].map(([nom, max]) => [nom, Math.min(z, max)]);
  const fotos = await Promise.all(FONTS.map(([nom, zf]) => fotoPropia(nom, zf, x >> (z - zf), y >> (z - zf))));
  cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = 'high';
  // Amb dos píxels de marge: sense els veïns, l'ampliació fa un graó a la vora de cada peça
  fotos.forEach((f, i) => { if (f) { const k = z - FONTS[i][1], q = f.width / 2 ** k, e = T / q; dibuixaTros(cx, f, (x - ((x >> k) << k)) * q - 2, (y - ((y >> k) << k)) * q - 2, q + 4, q + 4, -2 * e, -2 * e, T + 4 * e, T + 4 * e); } });
}
async function posaFina(cx, z, x, y, T, ortos) {
  const [detalls] = await Promise.all([Promise.all(ortos.map((o) => detallDe(o, z, x, y, T))), posaPropia(cx, z, x, y, T)]);
  const im = cx.getImageData(0, 0, T, T), o = im.data;
  for (let q = 0; q < T * T; q++) {
    const r = detalls[0][q] || (detalls[1] ? detalls[1][q] : 0) || 1;   // sense detall, el mateix to que al voltant: si no, hi quedaven quadrats clars
    // Els tons molt clars es comprimeixen: el granit de la Maladeta sortia gairebé blanc i semblava neu. La neu és una altra capa i no s'hi toca
    const l = (0.3 * o[q * 4] + 0.59 * o[q * 4 + 1] + 0.11 * o[q * 4 + 2]) * r, s = l > 150 ? r * (150 + (l - 150) * 0.4) / l : r;
    o[q * 4] *= s; o[q * 4 + 1] *= s; o[q * 4 + 2] *= s;
  }
  deixa(...detalls); cx.putImageData(im, 0, 0);
}
// Mostra bilineal dels camps de llum: la columna (i, f) de cada píxel de la tessel·la, igual a totes les files
function columnes(c, T) {
  const I = new Int32Array(T), F = new Float32Array(T);
  for (let i = 0; i < T; i++) { const x = (i + 0.5) / T * c.s + 0.5; I[i] = Math.floor(x); F[i] = x - I[i]; }
  return { I, F };
}
// To de la neu (t: 0 = color de l'ombra, 1 = color del sol), forma del terreny (F) i què s'hi nota de sota (E: parets on costa que la neu s'hi aguanti, de 44° a
// 63°; P: on no és pla, que als llacs glaçats la neu ho tapa tot). Tot en una sola quadrícula: la del relleu fi on
// n'hi ha i, si no, la del de 30 m. Es fa per casella i no per píxel, que són de quatre a setze vegades menys
function toNeu(llum, fina, amb, ambTextura = true) {
  // La primera passada sense textura només necessita el to i la forma.
  // El pendent i la rugositat s'apliquen quan arriba la foto de detall.
  if (!fina && !ambTextura) {
    const { L, A, F, V, S, s } = llum, t = new Float32Array(S * S);
    for (let q = 0; q < t.length; q++) {
      const l = L[q], f = F[q], ts = clarorNeu(l > 0 ? l * V[q] : l);
      const to = (ts + (1 - ts) * Math.max(0, amb + 0.8 * (A[q] - 0.75))) * (f < 0 ? 1 + 0.16 * f : 1 + 0.06 * f);
      t[q] = to > 1 ? 1 : to;
    }
    return { t, F, S, s };
  }
  const g = fina || llum, S = g.S, N = S * S, camp = () => new Float32Array(N), t = camp(), F = camp(), E = camp(), P = camp(), K = fina ? columnes(llum, fina.s) : null;
  for (let j = 0, q = 0; j < S; j++) {
    let a = 0, b = 0, fy = 0;
    if (fina) { const y = Math.max(0.5, Math.min(llum.s + 0.5, (j - 0.5) / fina.s * llum.s + 0.5)), y0 = Math.min(llum.S - 2, Math.floor(y)); fy = y - y0; a = y0 * llum.S; b = a + llum.S; }
    for (let i = 0; i < S; i++, q++) {
      let l, cel, f, v, c;
      if (!fina) { l = llum.L[q]; cel = llum.A[q]; f = llum.F[q]; v = llum.V[q]; c = llum.C[q]; } else {
        const k = i < 1 ? 0 : i > fina.s ? fina.s - 1 : i - 1, o = K.I[k], fx = K.F[k], p = fina.P ? fina.P[q] : 1, lf = fina.L[q];
        const w0 = (1 - fx) * (1 - fy), w1 = fx * (1 - fy), w2 = (1 - fx) * fy, w3 = fx * fy, m = (X) => X[a + o] * w0 + X[a + o + 1] * w1 + X[b + o] * w2 + X[b + o + 1] * w3;
        v = m(llum.V);
        if (p === 1 && lf === lf) { l = lf; cel = fina.A[q]; f = fina.F[q]; c = fina.C[q]; if (f !== f) { f = 0; } } else {
          l = m(llum.L); cel = m(llum.A); f = m(llum.F); c = m(llum.C);
          if (p > 0 && lf === lf) { const ff = fina.F[q]; l += (lf - l) * p; cel += (fina.A[q] - cel) * p; c += (fina.C[q] - c) * p; f += ((ff === ff ? ff : 0) - f) * p; }
        }
      }
      const ts = clarorNeu(l > 0 ? l * v : l), to = (ts + (1 - ts) * Math.max(0, amb + 0.8 * (cel - 0.75))) * (f < 0 ? 1 + 0.16 * f : 1 + 0.06 * f);
      t[q] = to > 1 ? 1 : to; F[q] = f; E[q] = rampa((0.72 - c) / 0.27); P[q] = rampa((0.999 - c) / 0.004);
    }
  }
  return { t, F, E, P, S, s: g.s };
}
// La imatge on es pinta cada peça de neu: sempre la mateixa, que es copia de seguida
let fullaNeta = null;
function fulla(T) { if (!fullaNeta || fullaNeta.width !== T) { fullaNeta = new ImageData(T, T); } else { fullaNeta.data.fill(0); } return fullaNeta; }
// Pinta la neu a px. hd: la part de cada píxel que en té (cob) i quanta n'hi ha de sencera (fneu); de lluny no n'hi ha i surt dels colors de la imatge, que ja és a px
function pintaNeu(px, T, hd, to, tex, pal, LL, real, FT) {
  // La mateixa passada sense llum ni gra. Són dos tons, amb l'alfa de la cobertura.
  if (real && hd && !to && !tex) {
    const { cob, fneu } = hd, [r, g, b, a] = pal.clapes, [R, G, B, A] = pal.neu;
    for (let q = 0, k = 0; q < cob.length; q++, k += 4) {
      const c = cob[q]; if (!(c > 0)) { continue; }
      const f = fneu[q];
      px[k] = (r + (R - r) * f) * BASE_TEXTURA;
      px[k + 1] = (g + (G - g) * f) * BASE_TEXTURA;
      px[k + 2] = (b + (B - b) * f) * BASE_TEXTURA;
      px[k + 3] = (a + (A - a) * f) * c;
    }
    return;
  }
  const [A0, A1, A2, A3] = pal.neu, [C0, C1, C2, C3] = pal.clapes, [O0, O1, O2] = LL.ombra, [S0, S1, S2] = LL.clar, col = to ? columnes(to, T) : null, S = to ? to.S : 0;
  const cobs = hd && hd.cob, fneus = hd && hd.fneu, bosc = tex && tex.bosc, rF = new Float64Array(S), rT = new Float64Array(S), rE = new Float64Array(S), rP = new Float64Array(S);
  for (let j = 0, k = 0, q = 0; j < T; j++) {
    if (to) {   // les quatre dades del relleu, a l'altura d'aquesta fila
      const y = (j + 0.5) / T * to.s + 0.5, y0 = Math.floor(y), fy = y - y0, gy = 1 - fy, a = y0 * S, b = a + S, { F, t, E, P } = to;
      for (let c = 0; c < S; c++) { rF[c] = F[a + c] * gy + F[b + c] * fy; rT[c] = t[a + c] * gy + t[b + c] * fy; }
      if (tex) { for (let c = 0; c < S; c++) { rE[c] = E[a + c] * gy + E[b + c] * fy; rP[c] = P[a + c] * gy + P[b + c] * fy; } }
    }
    for (let i = 0; i < T; i++, k += 4, q++) {
      let cob = 0, f = 0;
      if (hd) { cob = cobs[q]; if (!(cob > 0)) { continue; } f = fneus[q]; } else {
        // De lluny, un píxel de pantalla en cobreix molts del satèl·lit: l'opacitat és la part que en té neu, i el color diu quanta n'hi ha de
        // sencera i quanta a clapes (vermell 29 i 147 a les imatges). Abans, amb dos terços n'hi havia prou per pintar-lo tot, i a zoom 8 la
        // neu sortia un 10 % més gran
        const a = px[k + 3], r = px[k];
        if (a < 8 || px[k + 2] <= r + 40) { px[k + 3] = 0; continue; }
        cob = a / 255; f = Math.min(1, Math.max(0, (147 - r) / 118));
      }
      let D = 0, t = 0, w = 0, ombra = 0, op = 0;
      if (to) {
        const c = col.I[i], fx = col.F[i], gx = 1 - fx, F = rF[c] * gx + rF[c + 1] * fx; t = rT[c] * gx + rT[c + 1] * fx;
        // Què s'hi nota de sota: les parets, sobretot els esperons, i els arbres i els blocs de la foto
        if (tex) {
          const taca = tex.taca[q], u = (rE[c] * gx + rE[c + 1] * fx) * (0.62 + 0.45 * F - 0.5 * taca), s = tex.surt[q]; w = u < 0 ? 0 : u > 0.86 ? 0.86 : u;
          if (s > 0) { w = 1 - (1 - w) * (1 - s * (rP[c] * gx + rP[c + 1] * fx)); }
          if (bosc) { const g = bosc[q]; if (g > 0) { w = 1 - (1 - w) * (1 - g); } }
          D = 0.5 * taca - 0.5 * F;
        } else { D = -0.5 * F; }
        // El detall del terreny (canals i roca fosca) reparteix les clapes i dona forma a la vora, sense canviar quanta neu hi ha: on no n'hi ha gens
        // no en posa, i on és sencera no en treu
        if (f > 0 && f < 1) { f += 0.6 * D * (1 - Math.abs(2 * f - 1)); f = f < 0 ? 0 : f > 1 ? 1 : f; }
        ombra = w * f; w -= ombra;   // amb la neu sencera, el de sota no es veu: només fa ombra
        if (hd && cob < 1) { cob = (cob - 0.5) * 1.5 + 0.5 + 0.6 * D; if (cob <= 0) { continue; } if (cob > 1) { cob = 1; } }
        // On només n'hi ha a clapes, taques en lloc d'un vel gris: neu a les canals i terra als esperons, amb la mateixa opacitat mitjana que abans
        op = C3 + (A3 - C3) * f;
        if (f < 1 && real) { const c0 = op / 255, taques = rampa((c0 + (1 - f) * (1.15 * D + 0.35 * (tex ? tex.taca[q] : 0)) - 0.55) / 0.44 + 0.5); op = Math.min(255, 255 * (c0 + (taques - c0) * 0.85 * (1 - f))); }
        else if (f < 1) { op *= 1 + 0.9 * (1 - f) * D; if (op > 255) { op = 255; } }
      } else { op = C3 + (A3 - C3) * f; }
      let R = C0 + (A0 - C0) * f, G = C1 + (A1 - C1) * f, B = C2 + (A2 - C2) * f;
      if (to) { R = O0 + (S0 * R / 255 - O0) * t; G = O1 + (S1 * G / 255 - O1) * t; B = O2 + (S2 * B / 255 - O2) * t; }   // el color de la neu (o de les clapes) tenyit per la llum
      // L'ombra és blava, com la de la neu. Els arbres i la roca de les clapes, amb menys verd que a la foto, que és d'estiu
      if (real) {
        const g = tex ? BASE_TEXTURA * (1 + FT * tex.fi[q]) : BASE_TEXTURA; R *= g; G *= g; B *= g;
        if (ombra > 0) { R *= 1 - 0.3 * ombra; G *= 1 - 0.24 * ombra; B *= 1 - 0.16 * ombra; }
        if (w > 0) { const o = q * 4, P = tex.rgb, l = to ? 0.74 + 0.26 * t : 0.48, n = 0.35 * (0.3 * P[o] + 0.59 * P[o + 1] + 0.11 * P[o + 2]); R += ((0.65 * P[o] + n) * l - R) * w; G += ((0.65 * P[o + 1] + n) * l - G) * w; B += ((0.65 * P[o + 2] + n) * l - B) * w; }
      }
      px[k] = R; px[k + 1] = G; px[k + 2] = B; px[k + 3] = op * cob;
    }
  }
}
async function tesselaNeu(url, espera) {
  const m = url.match(/^neu:\/\/([^/]+)\/([a-z]+)\d*(?:@(-?[\d.]+),(-?[\d.]+))?\/(\d+)\/(\d+)\/(\d+)/);
  const capa = m && capes[m[1]], mode = m ? m[2] : 'real', pal = COLORS[mode] || COLORS.real;
  const LL = m && m[3] != null ? llumHora(Number(m[3]), Number(m[4])) : LLUM_FIXA;
  const z = m ? Number(m[5]) : 0, T = T_NEU;
  const c = new OffscreenCanvas(T, T), cx = c.getContext('2d', { willReadFrequently: true });
  let fets = null, faltaGra = false, faltaNeu = false;   // faltaNeu: alguna peça no s'ha pogut baixar, i allà «sense neu» no vol dir res
  if (capa) {
    const x = Number(m[6]), y = Number(m[7]), n = Math.pow(2, z);
    const lon0 = x / n * 360 - 180, lon1 = (x + 1) / n * 360 - 180;
    const my0 = Math.PI * (1 - 2 * y / n), my1 = Math.PI * (1 - 2 * (y + 1) / n);
    // De lluny (cada píxel de pantalla cobreix més d'un píxel de dades), el navegador ja en fa la mitjana bé.
    // De prop, mostreig HD (campsHD).
    // Tot el que cal, demanat alhora: les peces de neu i el relleu de la llum s'esperaven l'una a l'altra, i a cada espera la xarxa s'aturava
    capa.parts.forEach((p) => { const l = p.limits; if (l[1][1] > lon0 && l[0][1] < lon1 && mercY(l[1][0]) > my1 && mercY(l[0][0]) < my0) { (z < 12 ? imatgeLluny(p.url) : pecaNeu(p.url)).catch(() => {}); } });
    // La primera vista ja té l'ombrejat del relleu per sobre de la neu.
    // La llum de cada píxel es calcula amb el gra quan es veu el mapa.
    const inici = espera === -2 && mode === 'real' && z >= 9 && m[1] === 'avui';
    if (!inici && mode === 'real' && z >= 9) { const k = Math.max(0, z - 13); demImatge(z - k, x >> k, y >> k).catch(() => {}); }
    let hd = null;
    if (z >= 12) { hd = await campsHD(capa, lon0, lon1, my0, my1, T, midaPx(z, y, T), mode === 'real' && capa.interpola); }
    let res = !!hd; if (hd) { faltaNeu = hd.falta; }
    if (!hd) {
      cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = 'high';
      for (const p of capa.parts) {
        const l = p.limits, pn = mercY(l[1][0]), ps = mercY(l[0][0]);
        if (l[1][1] <= lon0 || l[0][1] >= lon1 || pn <= my1 || ps >= my0) { continue; }
        let im; try { im = await imatgeLluny(p.url); } catch (e) { faltaNeu = true; continue; }
        const W = im.width, H = im.height;
        const sx = (lon0 - l[0][1]) / (l[1][1] - l[0][1]) * W, sx1 = (lon1 - l[0][1]) / (l[1][1] - l[0][1]) * W;
        const sy = (pn - my0) / (pn - ps) * H, sy1 = (pn - my1) / (pn - ps) * H;
        dibuixaTros(cx, im, sx, sy, sx1 - sx, sy1 - sy, 0, 0, T, T); res = true;
      }
    }
    if (res) {
      // De lluny, evita demanar textures i ombres per a una peça transparent.
      // Mateix criteri que pintaNeu i una sola lectura del llenç.
      if (!hd) {
        fets = cx.getImageData(0, 0, T, T);
        const d = fets.data;
        let k = 0;
        while (k < d.length && (d[k + 3] < 8 || d[k + 2] <= d[k] + 40)) { k += 4; }
        if (k === d.length) {
          for (let a = 3; a < d.length; a += 4) { d[a] = 0; }
          return { bm: imatgeDe(c, fets), faltaGra: false, faltaNeu };
        }
      }
      // Les tres entrades són independents. Només se sol·liciten si hi ha neu.
      const real = mode === 'real', calLlum = real && !inici && (!hd || hd.algun);
      const [llum, fina, tex] = await Promise.all([
        calLlum ? llumNeu(z, x, y, LL.v, espera) : null,
        calLlum && hd && hd.gruix ? llumFina(z, x, y, LL.v, espera) : null,
        real && (!hd || hd.gruix) ? textura(z, x, y, T, espera) : null
      ]);
      faltaGra = (inici && (!hd || hd.algun)) || tex === undefined || fina === undefined || llum === undefined || !!(llum && llum.falta);   // sense gra, sense l'ombra de les muntanyes o sense el relleu fi: es posen quan el mapa és quiet
      if (hd) { fets = fulla(T); if (hd.algun) { pintaNeu(fets.data, T, hd, llum ? toNeu(llum, fina, LL.amb, !!tex) : null, tex, pal, LL, mode === 'real', forcaTextura(z)); } } else {
        pintaNeu(fets.data, T, null, llum ? toNeu(llum, fina, LL.amb, !!tex) : null, tex, pal, LL, mode === 'real', forcaTextura(z));
      }
      if (tex) { deixa(tex.fi, tex.taca, tex.surt, tex.bosc); }
    }
    if (hd) { deixa(hd.cob, hd.fneu); }
  }
  return { bm: fets ? imatgeDe(c, fets) : c.transferToImageBitmap(), faltaGra, faltaNeu };
}

// ---------- Relleu ----------
// De lluny, versions reduïdes del relleu (scripts/relleu_nivells.py): amb les peces de 30 m, una sola tessel·la de zoom
// 8-10 les feia baixar gairebé totes (69 fitxers, 7,6 MB) en obrir la pàgina. El factor és el que deixa el relleu amb
// un pas semblant al de la tessel·la (z 12: 28 m · z 11: 56 m · z 10: 113 m · z 8: 453 m).
function factorRel(z, I) {
  const f = z >= 12 ? 1 : z === 11 ? 2 : z >= 9 ? 4 : 16;
  return f > 1 && I.nivells && I.nivells[f] ? f : 1;
}
// Peça k (fila_columna) del relleu original (f = 1) o reduït f vegades. I: l'índex d'on surt (el principal, o un dels de fora: idxRel.altres)
function pecaRel(k, f = 1, I = idxRel) {
  const nom = ((I && I.dir) || '') + (f > 1 ? 'n' + f : 'r') + '_' + k, fitxer = 'dades/relleu/' + nom + '.webp';
  if (pecesRel[nom] !== undefined) { return pecesRel[nom]; }
  if (!I || (f > 1 ? I.nivells[f] : I.peces).indexOf(k) < 0) { return (pecesRel[nom] = Promise.resolve(null)); }
  return (pecesRel[nom] = bitmap(fitxer).then((im) => {
    const c = new OffscreenCanvas(im.width, im.height), cx = c.getContext('2d', { willReadFrequently: true });
    cx.drawImage(im, 0, 0);
    const d = cx.getImageData(0, 0, c.width, c.height).data, alt = new Int16Array(c.width * c.height);
    for (let i = 0; i < alt.length; i++) { alt[i] = d[i * 4] * 256 + d[i * 4 + 1]; }
    delete imatges[fitxer]; im.close();
    return { w: c.width, h: c.height, alt };
  }, () => { delete pecesRel[nom]; return FALLADA; }));   // ha fallat, no és que no n'hi hagi: es tornarà a demanar
}
const FALLADA = { fallada: true, w: 0, h: 0, alt: [] };
async function awsPixels(z, x, y) {
  const bm = await createImageBitmap(await baixa(DEM.replace('{z}', z).replace('{x}', x).replace('{y}', y))), c = new OffscreenCanvas(T_DEM, T_DEM), cx = c.getContext('2d', { willReadFrequently: true });
  cx.drawImage(bm, 0, 0, T_DEM, T_DEM); bm.close();
  return cx.getImageData(0, 0, T_DEM, T_DEM).data;
}
// Altituds de les peces de dades/relleu/fi per a una tessel·la de T_DEM píxels: { H, P, falta }. P: quant pesen (null: del tot), que baixa cap a on no
// n'hi ha. És un quart de la peça del zoom d'abans: zoom 14 (7 m per píxel), d'una de zoom 13 · zoom 13 (14 m), d'una de zoom 12 · del 12 (28 m) cap
// avall, de les peces de lluny, que arriben fins a l'horitzó
async function alturesFines(z, x, y) {
  if (z > 14) { return null; }
  const T = T_DEM, W = T_FI, p = await relleuPropi(z - 1, x >> 1, y >> 1);
  if (z < 14) {
    if (!p || p.falta) { return p; }
    const H = new Float32Array(T * T), P = p.P && new Float32Array(T * T), ox = (x & 1) * T, oy = (y & 1) * T;
    for (let j = 0; j < T; j++) { const o = (oy + j) * W + ox; H.set(p.H.subarray(o, o + T), j * T); if (P) { P.set(p.P.subarray(o, o + T), j * T); } }
    return { H, P: P && P.some((v) => v < 1) ? P : null };
  }
  if (p && p.falta) { return p; }
  const H = new Float32Array(T * T), ox = (x & 1) * T, oy = (y & 1) * T; let P = null;
  if (p) { for (let j = 0; j < T; j++) { const o = (oy + j) * W + ox; H.set(p.H.subarray(o, o + T), j * T); } if (p.P) { P = new Float32Array(T * T); for (let j = 0; j < T; j++) { const o = (oy + j) * W + ox; P.set(p.P.subarray(o, o + T), j * T); } if (!P.some((v) => v < 1)) { P = null; } } }
  if (p && !P) { return { H, P }; }
  // A la vora de les peces de 7 m, les de 14, que arriben més enllà
  const g = await relleuPropi(12, x >> 2, y >> 2); if (!g || g.falta) { return p ? { H, P } : g; }
  const s = T / 2, gx = (x & 3) * s, gy = (y & 3) * s, U = W - 1, Q = new Float32Array(T * T);
  for (let j = 0, q = 0; j < T; j++) {
    const v = Math.max(0, Math.min(U, gy + (j + 0.5) / 2 - 0.5)), b = Math.min(U - 1, Math.floor(v)), f = v - b;
    for (let i = 0; i < T; i++, q++) {
      const u = Math.max(0, Math.min(U, gx + (i + 0.5) / 2 - 0.5)), a = Math.min(U - 1, Math.floor(u)), e = u - a, o = b * W + a;
      const m = (X) => (X[o] * (1 - e) + X[o + 1] * e) * (1 - f) + (X[o + W] * (1 - e) + X[o + W + 1] * e) * f, w = P ? P[q] : 0, h = m(g.H);
      H[q] = p ? H[q] * w + h * (1 - w) : h; Q[q] = Math.max(w, g.P ? m(g.P) : 1);
    }
  }
  return { H, P: Q.some((v) => v < 1) ? Q : null };
}
// Altituds en una imatge: + 32.768, en tres bytes: metres (dos) i 1/256 de metre
function empaqueta(H, T) {
  const im = new ImageData(T, T), u = new Uint32Array(im.data.buffer);
  for (let k = 0; k < u.length; k++) { const e = ((H[k] + 32768) * 256) | 0; u[k] = 0xff000000 | ((e & 255) << 16) | (e & 65280) | (e >> 16); }
  return im;
}
async function pixelsRelleu(z, x, y) {
  const T = T_DEM, n = Math.pow(2, z), fi = await alturesFines(z, x, y);
  if (fi && !fi.falta && !fi.P) { return empaqueta(fi.H, T); }   // amb relleu fi a tota la peça, el de 30 m no cal ni baixar-lo
  const out = new Float32Array(T * T).fill(NaN), prop = new Float32Array(T * T).fill(NaN);
  let falten = T * T, falta = !!(fi && fi.falta);
  for (const I of idxRel ? [idxRel, ...(idxRel.altres || [])] : []) {   // cada índex omple només el que els d'abans no tenen
    if (!falten) { break; }
    const P = I.peca, F = factorRel(z, I), lon = (i) => (x + i / T) / n * 360 - 180;
    const lat = (j) => { const my = Math.PI * (1 - 2 * (y + j / T) / n); return (2 * Math.atan(Math.exp(my)) - Math.PI / 2) * 180 / Math.PI; };
    const gx = (lo) => (lo - I.oest) / I.pas_lon / F, gy = (la) => (I.nord - la) / I.pas_lat / F;
    const GX = new Float32Array(T), GY = new Float64Array(T);
    for (let i = 0; i < T; i++) { GX[i] = gx(lon(i + 0.5)) - 0.5; GY[i] = gy(lat(i + 0.5)) - 0.5; }
    // Les peces que toca la finestra que es llegeix, amb el píxel del costat que demana la interpolació: a la vora d'una peça pot ser de la següent
    const x0 = Math.floor(Math.floor(GX[0]) / P), x1 = Math.floor((Math.floor(GX[T - 1]) + 1) / P), y0 = Math.floor(Math.floor(GY[0]) / P), y1 = Math.floor((Math.floor(GY[T - 1]) + 1) / P);
    const ks = [];
    for (let b = y0; b <= y1; b++) { for (let a = x0; a <= x1; a++) { if (a >= 0 && b >= 0) { ks.push(b + '_' + a); } } }
    const ps = await Promise.all(ks.map((k) => pecaRel(k, F, I)));
    falta = ps.some((p) => p === FALLADA) || falta;
    if (ps.some((p) => p && p !== FALLADA)) {
      falten = 0;
      // Les altituds que toquen, copiades de les peces a una finestra contigua (NaN on no n'hi ha): buscar la peça a cada
      // un dels quatre veïns de cada píxel era la meitat de tota la feina del treballador
      const X0 = Math.floor(GX[0]), Y0 = Math.floor(GY[0]), w = Math.floor(GX[T - 1]) + 2 - X0, h = Math.floor(GY[T - 1]) + 2 - Y0;
      const A = new Float32Array(w * h).fill(NaN);
      ks.forEach((k, q) => {
        const p = ps[q]; if (!p) { return; }
        const [b, a] = k.split('_').map(Number), ox = a * P, oy = b * P;
        // Les peces de la vora est i sud són més petites: més enllà no hi ha dades (abans s'hi repetia la fila següent)
        const c0 = Math.max(X0, ox), c1 = Math.min(X0 + w, ox + p.w), f0 = Math.max(Y0, oy), f1 = Math.min(Y0 + h, oy + p.h);
        for (let Y = f0; Y < f1; Y++) {
          for (let X = c0, u = (Y - oy) * p.w + c0 - ox, o = (Y - Y0) * w + c0 - X0; X < c1; X++, u++, o++) { const v = p.alt[u]; if (v > 0) { A[o] = v; } }
        }
      });
      for (let j = 0; j < T; j++) {
        const Y = GY[j], Yb = Math.floor(Y), fy = Y - Yb, fila = (Yb - Y0) * w;
        for (let i = 0; i < T; i++) {
          if (!isNaN(out[j * T + i])) { continue; }
          const X = GX[i], Xb = Math.floor(X), fx = X - Xb, o = fila + Xb - X0;
          const a = A[o], b = A[o + 1], c = A[o + w], d = A[o + w + 1];
          const v = a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy;
          out[j * T + i] = v; if (isNaN(v)) { falten++; if (isNaN(prop[j * T + i])) { prop[j * T + i] = a; } }
        }
      }
    }
  }
  const pes = fi && fi.P ? fi.P : null; let buits = 0;   // on no hi ha ni el relleu fi del tot ni el propi, el d'AWS
  for (let k = 0; k < T * T; k++) { if (isNaN(out[k]) && !(pes && pes[k] === 1)) { buits++; } }
  if (!pes && buits === T * T) { const im = new ImageData(await awsPixels(z, x, y), T, T); if (falta) { im.pla = true; } return im; }
  let aws = null, pla = falta;   // pla: provisional, no es desa i la pàgina el tornarà a demanar
  if (buits) { try { aws = await awsPixels(z, x, y); } catch (e) { pla = true; } }
  for (let k = 0; k < T * T; k++) {
    let v = out[k]; if (isNaN(v) && aws) { v = aws[k * 4] * 256 + aws[k * 4 + 1] + aws[k * 4 + 2] / 256 - 32768; }
    if (pes && pes[k] > 0) { v = isNaN(v) ? fi.H[k] : v + (fi.H[k] - v) * pes[k]; } else if (isNaN(v)) { pla = true; v = prop[k] || 0; }
    out[k] = v;
  }
  const im = empaqueta(out, T); if (pla) { im.pla = true; } return im;
}
function demImatge(z, x, y) {
  const k = z + '/' + x + '/' + y;
  let p = cauDem.get(k);
  if (!p) {
    p = pixelsRelleu(z, x, y);
    cauDem.set(k, p); p.then((im) => { if (im.pla) { cauDem.delete(k); } }, () => cauDem.delete(k));
    if (cauDem.size > MAX_CAU) { cauDem.delete(cauDem.keys().next().value); }
  }
  return p;
}
// dem://z/x/y, de 256 píxels, o dem://g/z/x/y, de 512: les quatre del zoom següent juntes. A MapLibre cada tros de terreny agafa el relleu d'un zoom menys que
// el seu: amb peces de 256, 128 altituds per costat, i les carenes sortien arrodonides per fina que fos la malla
async function tesselaRelleu(url, cru) {
  const m = url.match(/^dem:\/\/(g\/)?(\d+)\/(\d+)\/(\d+)/), [z, x, y] = m.slice(2).map(Number);
  let im;
  if (m[1]) {
    const q = await Promise.all([0, 1, 2, 3].map((k) => demImatge(z + 1, 2 * x + (k & 1), 2 * y + (k >> 1)))), T = T_DEM; im = new ImageData(2 * T, 2 * T);
    const o = new Uint32Array(im.data.buffer); q.forEach((p, k) => { const d = new Uint32Array(p.data.buffer), u = (k & 1) * T, v = (k >> 1) * T; for (let j = 0; j < T; j++) { o.set(d.subarray(j * T, (j + 1) * T), (v + j) * 2 * T + u); } if (p.pla) { im.pla = true; } });
  } else { im = await demImatge(z, x, y); }
  return { bm: cru ? relleuCru(im) : await createImageBitmap(im, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), faltaRelleu: !!im.pla };   // pla: a 0 m perquè ha fallat la font
}
// Les altituds a punt per al mapa: la peça amb dos píxels més a cada costat, que repeteixen la vora fins que arriben els veïns, i la més baixa i la més alta.
// Com a imatge, encara s'havia de tornar a dibuixar i a llegir en un altre treballador
function relleuCru(im) {
  const T = im.width, S = T + 4, d = new Uint32Array(im.data.buffer), o = new Uint32Array(S * S); let a = Infinity, b = -Infinity;
  for (let j = 0, k = 0; j < T; j++) {
    const f = (j + 2) * S + 2; o.set(d.subarray(k, k + T), f); o[f - 2] = o[f - 1] = d[k]; o[f + T] = o[f + T + 1] = d[k + T - 1];
    for (let i = 0; i < T; i++, k++) { const v = d[k], e = ((v & 255) << 16) | (v & 65280) | ((v >> 16) & 255); if (e < a) { a = e; } if (e > b) { b = e; } }
  }
  o.copyWithin(0, 2 * S, 3 * S); o.copyWithin(S, 2 * S, 3 * S); o.copyWithin((T + 2) * S, (T + 1) * S, (T + 2) * S); o.copyWithin((T + 3) * S, (T + 1) * S, (T + 2) * S);
  return { cru: o, dim: T, min: a / 256 - 32768, max: b / 256 - 32768 };
}

// ---------- Perfil d'una ruta (GPX) ----------
// Mateix criteri que «Planifica la sortida» (ruta.js): altitud bilineal del GLO-30, pendent de Horn, pendent màxim
// en ~60 m al voltant de cada punt i estat de la neu en una finestra de 3 × 3 píxels.
const pixNeu = {};
function pixelsNeu(u) {
  return pixNeu[u] || (pixNeu[u] = baixa(new URL(u, BASE)).then((b) => createImageBitmap(b)).then((im) => {   // una de seva, per poder-la tancar
    const w = im.width, h = im.height, c = new OffscreenCanvas(w, h), cx = c.getContext('2d', { willReadFrequently: true });
    cx.drawImage(im, 0, 0); im.close(); setTimeout(() => { delete pixNeu[u]; }, 60000);   // 20 MB per peça
    return { w, h, d: cx.getImageData(0, 0, w, h).data };
  }).catch((e) => { delete pixNeu[u]; throw e; }));   // si falla, el perfil també: «fora de l'àrea» no seria veritat
}
async function neuEn(capa, lat, lon, de) {
  // Al límit entre dues regions, un punt pot ser dins de dues peces: val la que hi té alguna cosa, si no es diu de quina regió ha de ser (de)
  const ps = capa ? capa.parts.filter((q) => (!de || q.url.startsWith(de)) && lat >= q.limits[0][0] && lat <= q.limits[1][0] && lon >= q.limits[0][1] && lon <= q.limits[1][1]) : [];
  let millor = null;
  for (const p of ps) { const r = await neuEnPeca(p, lat, lon); if (r && r !== 'sense') { return r; } millor = millor || r; }
  return millor;
}
// On la passada no arriba, les peces porten (200, 170, 120): amb la regla general seria un núvol, i les pàgines antigues ho
// llegeixen així. Marge per l'alfa, que pot canviar ±1 el color desat
const esPassada = (r, g, b) => r > 180 && g > 150 && g < 185 && b >= 105 && b < 135;
// Terreny que no es va veure i que el mapa pinta amb la neu d'una imatge anterior (scripts/omple.py): el número d'aquella imatge, o -1
const dePle = (r, g, b) => (r >= 33 && r <= 81 && b > 210 && b < 222 && g > 74 && g < 90 ? Math.round((r - 36) / 6) : -1);
async function neuEnPeca(p, lat, lon) {
  const q = await pixelsNeu(p.url);
  const l = p.limits, x = (lon - l[0][1]) / (l[1][1] - l[0][1]) * q.w;
  const y = (mercY(l[1][0]) - mercY(lat)) / (mercY(l[1][0]) - mercY(l[0][0])) * q.h;
  let neu = 0, clapes = 0, nuvol = 0, passada = 0, tot = 0, ple = -1;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const X = Math.floor(x) + i, Y = Math.floor(y) + j; if (X < 0 || Y < 0 || X >= q.w || Y >= q.h) { continue; }
      const k = (Y * q.w + X) * 4, r = q.d[k], g = q.d[k + 1], b = q.d[k + 2], a = q.d[k + 3];
      tot++;
      const o = dePle(r, g, b); if (o >= 0 && a > 40) { nuvol++; if (g > 82) { passada++; } if (!i && !j) { ple = o; } }
      else if (a > 40) { if (b > r + 40) { if (r < 100) { neu++; } else { clapes++; } } else if (r > 150 && g > 120 && b < 140) { nuvol++; if (esPassada(r, g, b)) { passada++; } } }
    }
  }
  if (!tot) { return null; }
  if (neu / tot >= 0.45) { return 'neu'; }
  if ((neu + clapes) / tot >= 0.3) { return 'clapes'; }
  if (nuvol / tot >= 0.45) { return (passada * 2 >= nuvol ? 'passada' : 'nuvol') + (ple >= 0 ? '+' + ple : ''); }
  return 'sense';
}
// Altitud i pendent màxim d'un punt, amb les peces de 30 m d'un índex. null: aquest índex no hi arriba
async function relleuPerfil(I, punts) {
  const P = I.peca, pc = {}, gx = (lo) => (lo - I.oest) / I.pas_lon, gy = (la) => (I.nord - la) / I.pas_lat, ks = new Set();
  punts.forEach((p) => { const X = gx(p.lon), Y = gy(p.lat); for (const dy of [-4, 4]) { for (const dx of [-4, 4]) { ks.add(Math.floor((Y + dy) / P) + '_' + Math.floor((X + dx) / P)); } } });
  await Promise.all([...ks].map(async (k) => { const p = await pecaRel(k, 1, I); if (p && p.fallada) { throw new Error('relleu'); } pc[k] = p; }));
  const alt = (X, Y) => { if (X < 0 || Y < 0) { return null; } const p = pc[Math.floor(Y / P) + '_' + Math.floor(X / P)]; if (!p || X % P >= p.w || Y % P >= p.h) { return null; } const v = p.alt[(Y % P) * p.w + (X % P)]; return v > 0 ? v : null; };
  const pend = (X, Y, lat) => {
    const z = [];
    for (let j = -1; j <= 1; j++) { for (let i = -1; i <= 1; i++) { const v = alt(X + i, Y + j); if (v == null) { return null; } z.push(v); } }
    const dx = I.pas_lon * 111320 * Math.cos(lat * Math.PI / 180), dy = I.pas_lat * 110574;
    const a = ((z[2] + 2 * z[5] + z[8]) - (z[0] + 2 * z[3] + z[6])) / (8 * dx), b = ((z[0] + 2 * z[1] + z[2]) - (z[6] + 2 * z[7] + z[8])) / (8 * dy);
    return Math.atan(Math.sqrt(a * a + b * b)) * 180 / Math.PI;
  };
  return (p) => {
    const X = gx(p.lon) - 0.5, Y = gy(p.lat) - 0.5, X0 = Math.floor(X), Y0 = Math.floor(Y), fx = X - X0, fy = Y - Y0;
    const v = [alt(X0, Y0), alt(X0 + 1, Y0), alt(X0, Y0 + 1), alt(X0 + 1, Y0 + 1)];
    if (v.some((q) => q == null)) { return null; }
    let pm = null; const Xc = Math.floor(gx(p.lon)), Yc = Math.floor(gy(p.lat));
    for (let j = -2; j <= 2; j++) { for (let i = -2; i <= 2; i++) { if (i * i + j * j > 5) { continue; } const s = pend(Xc + i, Yc + j, p.lat); if (s != null && (pm == null || s > pm)) { pm = s; } } }
    return { alt: v[0] * (1 - fx) * (1 - fy) + v[1] * fx * (1 - fy) + v[2] * (1 - fx) * fy + v[3] * fx * fy, pmax: pm };
  };
}
async function perfil(punts, clau) {
  if (clau === 'avui' && punts.length === 1 && punts[0].consultaVisual) {
    const p = punts[0];
    return [{ interpolada: await estimada(capes.avui, p.lat, p.lon) }];
  }
  const FONTS = idxRel ? await Promise.all([idxRel, ...(idxRel.altres || [])].map((I) => relleuPerfil(I, punts))) : [];
  const capa = capes[clau] || capes.avui, out = [];
  for (const p of punts) {
    let r = null; for (const f of FONTS) { r = f(p); if (r) { break; } }
    const q = String(await neuEn(capa, p.lat, p.lon, p.de) || '').split('+');   // «nuvol+1»: no es veu, i la neu que s'hi pinta és de la imatge 1
    out.push({ alt: r && r.alt, pmax: r && r.pmax, neu: q[0] || null, ...(q[1] ? { ple: Number(q[1]) } : null) });
  }
  return out;
}

// Una data que ja no es mira: les seves imatges (uns 9 MB cadascuna) es deixen anar, tret de les que també fa servir una altra data
function oblida(clau) {
  const c = capes[clau]; if (!c) { return; }
  delete capes[clau];
  c.parts.forEach((p) => {
    if (Object.values(capes).some((q) => q.parts.some((r) => r.url === p.url))) { return; }
    // imatgeNeu tanca el bitmap quan acabi el termini de l'última lectura.
    usades.delete(p.url); pngNeu.delete(p.url); delete pecesNeu[p.url]; delete pixNeu[p.url];
  });
}

self.onmessage = async (e) => {
  const d = e.data;
  if (d.tipus === 'anticipa') {
    // Comença abans que s'acabin de llegir les altres regions. La petició
    // normal reutilitza la promesa i es pot tornar a provar si la xarxa falla.
    BASE = d.base;
    if (d.url) { pecaNeu(d.url).catch(() => {}); }
    else if (d.relleu) { relleuPropi(...d.relleu).catch(() => {}); }
    else { indexPropi(); }
    return;
  }
  if (d.tipus === 'config') { BASE = d.base; DEM = d.dem; ORTO = d.orto || ''; idxRel = d.idxRel; MAX_CAU = d.cau || 400; PREMUL = !!d.premul; MEMORIA = d.premul || d.memoria ? { willReadFrequently: true } : null; return; }
  if (d.tipus === 'perfil') {
    try { self.postMessage({ id: d.id, perfil: await perfil(d.punts, d.clau) }); } catch (err) { self.postMessage({ id: d.id, error: String(err && err.message || err) }); }
    return;
  }
  if (d.tipus === 'oblida') { oblida(d.clau); return; }
  if (d.tipus === 'capa') { capes[d.clau] = { parts: d.parts, suau: d.suau, interpola: d.interpola }; return; }
  if (d.tipus === 'tessel·la') {
    try {
      const r = d.url.startsWith('dem:') ? await tesselaRelleu(d.url, d.cru) : d.url.startsWith('fina:') ? await tesselaFina(d.url) : await tesselaNeu(d.url, d.espera || 0);
      self.postMessage({ id: d.id, bm: r.bm, faltaGra: r.faltaGra, faltaNeu: r.faltaNeu, faltaRelleu: r.faltaRelleu }, [r.bm.cru ? r.bm.cru.buffer : r.bm]);
    } catch (err) { self.postMessage({ id: d.id, error: String(err && err.message || err) }); }
  }
};
