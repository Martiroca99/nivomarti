// Treballador de la pàgina «Neu en 3D» (neu3d.js): fa les tessel·les de relleu i de neu fora del fil principal,
// perquè el mapa no s'encalli mentre gires o t'apropes.
//   dem://z/x/y          relleu Copernicus GLO-30 del web (dades/relleu) reprojectat a Web Mercator, codificació
//                        Terrarium; on no n'hi ha, les Terrain Tiles d'AWS. De prop (z14), el de 5 m de l'ICGC on arriba
//   neu://clau/mode/z/x/y  capa de neu (peces Web Mercator del web) amb els colors de la vista
// Missatges: {tipus:'config', base, dem, orto, idxRel, cau, espera} · {tipus:'capa', clau, parts:[{url,limits}], suau} · {tipus:'tessel·la', id, url} · {tipus:'perfil', id, punts, clau} · {tipus:'espera', espera} · {tipus:'oblida', clau} · {tipus:'fi', icgc}
const T_DEM = 256, T_NEU = 512;
let BASE = '', DEM = '', ORTO = '', idxRel = null;
const capes = {};
const imatges = {};
const pecesRel = {};
const cauDem = new Map();   // les dues fonts de relleu (terreny i ombrejat) demanen les mateixes tessel·les
let MAX_CAU = 400;   // amb uns quants treballadors, cadascun en guarda la seva part (config.cau)

const mercY = (lat) => { const r = lat * Math.PI / 180; return Math.log(Math.tan(Math.PI / 4 + r / 2)); };
const bitmap = (u) => imatges[u] || (imatges[u] = fetch(new URL(u, BASE)).then((r) => { if (!r.ok) { throw new Error(r.status); } return r.blob(); }).then((b) => createImageBitmap(b)).catch((e) => { delete imatges[u]; throw e; }));

// ---------- Neu ----------
// Sempre a 512 px (també de lluny): a les pantalles d'alta densitat una tessel·la de 256 es veu tova.
// La vora de la neu es fa amb l'alfa interpolat (antialiàs, sense escales de píxels i sense inventar detall).
// Vista real: la neu té llum i ombra com en una foto aèria d'hivern (sol baix del sud), calculades amb el relleu.
const COLORS = {
  real: { neu: [255, 255, 255, 255], clapes: [240, 245, 252, 150], nuvol: [250, 204, 21, 120] },
  mapa: { neu: [29, 78, 216, 235], clapes: [147, 197, 253, 220], nuvol: [250, 204, 21, 170] }
};
const OMBRA_NEU = [170, 186, 210];   // obaga: blau grisós, com la neu a l'ombra en una foto
const vecSol = (azG, alG) => { const az = azG * Math.PI / 180, al = alG * Math.PI / 180; return [Math.sin(az) * Math.cos(al), Math.cos(az) * Math.cos(al), Math.sin(al)]; };
// Sense sol a l'URL (vídeo 3D): sol d'hivern fix, del sud (azimut 165°, 28° d'altura)
const LLUM_FIXA = { v: vecSol(165, 28), clar: [255, 255, 255], ombra: OMBRA_NEU, amb: 0.22, esc: 0.72 };
// Llum de l'hora (neu://clau/real0@azimut,altura/…): mateixa neu, però il·luminada pel sol real d'aquell moment.
// h = altura del sol sobre l'horitzó (°). Colors entre fotogrames clau: de nit, llum freda i suau, sense direcció forta;
// al capvespre i a trenc d'alba, la cara il·luminada es torna càlida (la llum travessa més atmosfera) i l'ombra, blava.
const CLAUS_NEU = [   // [h, clar, ombra, ambient]
  [-12, [150, 164, 194], [96, 110, 142], 0.55],
  [-4, [176, 182, 208], [112, 124, 158], 0.45],
  [1, [255, 214, 186], [138, 152, 186], 0.34],
  [6, [255, 230, 204], [152, 168, 200], 0.3],
  [14, [255, 246, 234], [164, 180, 208], 0.24],
  [22, [255, 255, 255], [170, 186, 210], 0.22]
]
function llumHora(az, h) {
  let k = 0; while (k < CLAUS_NEU.length - 2 && h > CLAUS_NEU[k + 1][0]) { k++; }
  const a = CLAUS_NEU[k], b = CLAUS_NEU[k + 1], f = Math.max(0, Math.min(1, (h - a[0]) / (b[0] - a[0])));
  const mix = (p, q) => p.map((v, i) => v + (q[i] - v) * f);
  // Sota l'horitzó no hi ha sol directe: llum difusa del cel (de dalt) i una mica de la banda on s'ha post o sortirà
  const al = h > 1 ? h : 1 + 39 * Math.min(1, (1 - h) / 8);
  return { v: vecSol(az, Math.max(2, Math.min(al, 60))), clar: mix(a[1], b[1]), ombra: mix(a[2], b[2]), amb: a[3] + (b[3] - a[3]) * f, esc: 0.72 };
}
// Llum sobre la neu (0 = ombra, 1 = sol de cara) a la resolució del relleu, per a la tessel·la z/x/y
async function llumNeu(z, x, y, SOL) {
  let zd = Math.min(z, ICGC5 ? Z_FI : 13), im, falta = false; if (zd < 9) { return null; }
  if (zd === Z_FI) {   // el relleu fi tampoc no s'espera: mentre no arriba, la llum surt del de 30 m
    im = await ambLimit(demImatge(zd, x >> (z - zd), y >> (z - zd)).catch(() => null));
    if (!im) { falta = im === undefined; zd = 13; }
  }
  const k = z - zd, s = T_DEM >> k, ox = (x - ((x >> k) << k)) * s, oy = (y - ((y >> k) << k)) * s;
  if (!im) { try { im = await demImatge(zd, x >> k, y >> k); } catch (e) { return null; } }
  const d = im.data, W = T_DEM, n = Math.pow(2, zd);
  const lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + 0.5) / Math.pow(2, z)))) ;
  const res = 40075016.686 * Math.cos(lat) / n / W;
  const alt = (i, j) => { const q = (j * W + i) * 4; return d[q] * 256 + d[q + 1] + d[q + 2] / 256; };
  const dins = (i) => (i < 0 ? 0 : i > W - 1 ? W - 1 : i);
  // Un píxel més enllà de la tessel·la: el relleu fi hi continua amb el mateix pendent (repetir-hi l'últim píxel hi marcava una ratlla)
  const e = (i, j) => { const a = dins(i), b = dins(j), v = alt(a, b); return zd < Z_FI || (a === i && b === j) ? v : 2 * v - alt(dins(2 * a - i), dins(2 * b - j)); };
  const S = s + 2, L = new Float32Array(S * S);
  for (let j = -1; j <= s; j++) {
    for (let i = -1; i <= s; i++) {
      const I = ox + i, J = oy + j;
      // Pendent de Horn (3 × 3): suavitza els graons d'1 m del model, que sobre la neu dibuixaven ratlles
      const a1 = e(I - 1, J - 1), a2 = e(I, J - 1), a3 = e(I + 1, J - 1), a4 = e(I - 1, J), a6 = e(I + 1, J), a7 = e(I - 1, J + 1), a8 = e(I, J + 1), a9 = e(I + 1, J + 1);
      const gx = ((a3 + 2 * a6 + a9) - (a1 + 2 * a4 + a7)) / (8 * res), gn = ((a1 + 2 * a2 + a3) - (a7 + 2 * a8 + a9)) / (8 * res);
      const nn = Math.sqrt(gx * gx + gn * gn + 1);
      L[(j + 1) * S + (i + 1)] = (-gx * SOL[0] - gn * SOL[1] + SOL[2]) / nn;
    }
  }
  return { L, s, S, falta };
}
// Classe de cada píxel de les peces (mateixos colors que tots els mapes del web): 0 res · 1 clapes · 2 neu · 3 núvol
function classe(r, g, b, a) {
  if (a < 128) { return 0; }
  if (b > r + 40) { return r < 100 ? 2 : 1; }
  return (r > 150 && g > 120 && b < 140) ? 3 : 0;
}
// Pesos de la B-spline cúbica: un camp suau a partir dels píxels de 0 i 1, sense escales
function pesosCR(t) {
  const u = 1 - t, t2 = t * t, t3 = t2 * t;
  return [u * u * u / 6, (3 * t3 - 6 * t2 + 4) / 6, (-3 * t3 + 3 * t2 + 3 * t + 1) / 6, t3 / 6];
}
// Neu en HD quan t'hi apropes: el contorn dels píxels de 20 m es dibuixa com una corba (B-spline tallada a 0,5) amb
// antialiàs d'1 píxel de pantalla, en lloc de seguir les escales de la quadrícula. Cap píxel no es perd ni se'n crea:
// un píxel de neu aïllat (o un forat aïllat dins la neu) que la corba faria desaparèixer es dibuixa com un punt rodó.
// Les classes de tota una peça es calculen un cop i la imatge descodificada es deixa anar: 5 MB de memòria per peça en
// lloc de 20, que és el que permet tenir uns quants treballadors també al mòbil
const pecesNeu = {};
function classesPeca(u) {
  return pecesNeu[u] || (pecesNeu[u] = bitmap(u).then((im) => {
    const W = im.width, H = im.height, K = new Uint8Array(W * H), F = 256;
    const c = new OffscreenCanvas(W, F), cx = c.getContext('2d', { willReadFrequently: true });
    for (let y = 0; y < H; y += F) {   // per franges: sense haver de tenir tots els píxels alhora
      const f = Math.min(F, H - y);
      cx.clearRect(0, 0, W, F); cx.drawImage(im, 0, y, W, f, 0, 0, W, f);
      const px = new Uint32Array(cx.getImageData(0, 0, W, f).data.buffer);
      let ant = 0, cl = 0;
      for (let q = 0, o = y * W; q < px.length; q++, o++) {
        const v = px[q]; if (v !== ant) { ant = v; cl = classe(v & 255, (v >> 8) & 255, (v >> 16) & 255, v >>> 24); }
        K[o] = cl;
      }
    }
    delete imatges[u];
    return { W, H, K };
  }).catch((e) => { delete pecesNeu[u]; throw e; }));
}
async function campsHD(capa, lon0, lon1, my0, my1, T) {
  const cob = new Float32Array(T * T), fneu = new Float32Array(T * T), nuv = new Float32Array(T * T);
  let res = false, aug = 1;
  // Les peces de les altres regions i les del Pirineu català comparteixen tessel·la: cadascuna només té dades al seu costat del límit, i
  // la que hi és buida no ha d'esborrar la neu de l'altra
  // Cada peça té la seva mida de píxel: la vora (al 50 %, d'un píxel de la tessel·la) es talla abans d'ajuntar-les
  const talla = (v) => Math.max(0, Math.min(1, (v - 0.5) * aug + 0.5));
  const suma = (q, s, nv, fn) => {
    s = talla(s); nv = talla(nv); fn = talla(fn);
    if (s > cob[q]) { fneu[q] = fn; }
    cob[q] = Math.min(1, cob[q] + s); nuv[q] = Math.min(1, nuv[q] + nv);
  };
  for (const p of capa.parts) {
    const l = p.limits, pn = mercY(l[1][0]), ps = mercY(l[0][0]);
    if (l[1][1] <= lon0 || l[0][1] >= lon1 || pn <= my1 || ps >= my0) { continue; }
    let im; try { im = await classesPeca(p.url); } catch (e) { continue; }
    const W = im.W, H = im.H;
    const sx = (lon0 - l[0][1]) / (l[1][1] - l[0][1]) * W, sx1 = (lon1 - l[0][1]) / (l[1][1] - l[0][1]) * W;
    const sy = (pn - my0) / (pn - ps) * H, sy1 = (pn - my1) / (pn - ps) * H;
    aug = Math.max(1, T / (sx1 - sx));
    const x0 = Math.max(0, Math.floor(Math.min(sx, sx1)) - 2), x1 = Math.min(W, Math.ceil(Math.max(sx, sx1)) + 2);
    const y0 = Math.max(0, Math.floor(sy) - 2), y1 = Math.min(H, Math.ceil(sy1) + 2);
    const w = x1 - x0, h = y1 - y0; if (w <= 0 || h <= 0) { continue; }
    const K = new Uint8Array(w * h); let algun = false;
    for (let j = 0; j < h; j++) { K.set(im.K.subarray((y0 + j) * W + x0, (y0 + j) * W + x1), j * w); }
    for (let q = 0; q < K.length && !algun; q++) { algun = K[q] !== 0; }
    if (!algun) { res = true; continue; }
    // U = classe del bloc de 4 × 4 que comença a cada píxel si és tot igual (255 si no): camí ràpid lluny de les vores
    const U = new Uint8Array(w * h).fill(255);
    for (let b = 0; b + 3 < h; b++) {
      for (let a = 0; a + 3 < w; a++) {
        const c0 = K[b * w + a]; let ig = true;
        for (let r = 0; r < 4 && ig; r++) { const o = (b + r) * w + a; ig = K[o] === c0 && K[o + 1] === c0 && K[o + 2] === c0 && K[o + 3] === c0; }
        if (ig) { U[b * w + a] = c0; }
      }
    }
    // Per a cada columna i fila de la tessel·la: els 4 píxels veïns i els seus pesos (la quadrícula és separable)
    const CI = new Int32Array(T * 4), CW = new Float32Array(T * 4), dins = new Uint8Array(T), AX = new Uint8Array(T), DX = new Float32Array(T);
    for (let i = 0; i < T; i++) {
      const u = sx + (i + 0.5) / T * (sx1 - sx); dins[i] = u >= 0 && u < W ? 1 : 0;
      const g = u - 0.5, g0 = Math.floor(g), fx = g - g0, pw = pesosCR(fx);
      AX[i] = fx >= 0.5 ? 2 : 1; DX[i] = fx >= 0.5 ? 1 - fx : fx;
      for (let k = 0; k < 4; k++) { CI[i * 4 + k] = Math.min(w - 1, Math.max(0, g0 - 1 + k - x0)); CW[i * 4 + k] = pw[k]; }
    }
    for (let j = 0; j < T; j++) {
      const v = sy + (j + 0.5) / T * (sy1 - sy); if (v < 0 || v >= H) { continue; }
      const g = v - 0.5, g0 = Math.floor(g), fyy = g - g0, pw = pesosCR(fyy), RI = [], by = fyy >= 0.5 ? 2 : 1, dy = fyy >= 0.5 ? 1 - fyy : fyy;
      for (let k = 0; k < 4; k++) { RI.push(Math.min(h - 1, Math.max(0, g0 - 1 + k - y0)) * w); }
      const filaBloc = RI[3] - RI[0] === 3 * w;
      for (let i = 0; i < T; i++) {
        if (!dins[i]) { continue; }
        if (filaBloc && CI[i * 4 + 3] - CI[i * 4] === 3) {
          const ub = U[RI[0] + CI[i * 4]];
          if (ub !== 255) { if (ub) { suma(j * T + i, ub === 3 ? 0 : 1, ub === 3 ? 1 : 0, ub === 1 ? 0 : 1); } continue; }
        }
        let s = 0, n = 0, nv = 0, tot = 0;
        for (let b = 0; b < 4; b++) {
          const ro = RI[b], wy = pw[b];
          for (let a = 0; a < 4; a++) {
            const kk = K[ro + CI[i * 4 + a]];
            if (kk) { const wt = wy * CW[i * 4 + a]; tot++; if (kk === 3) { nv += wt; } else { s += wt; if (kk === 2) { n += wt; } } }
          }
        }
        const q = j * T + i;
        if (!tot) { continue; }
        // El píxel de dades més proper mana a dins d'un cercle de radi 0,38 píxels al voltant del seu centre
        const kp = K[RI[by] + CI[i * 4 + AX[i]]], dd = Math.sqrt(DX[i] * DX[i] + dy * dy), dot = (0.38 - dd) * aug + 0.5;
        if (dot > 0) {
          const dins1 = 0.5 + (Math.min(1, dot) - 0.5) / aug, fora1 = 0.5 + (0.5 - Math.min(1, dot)) / aug;
          if (kp === 1 || kp === 2) { if (s < dins1) { s = dins1; if (kp === 2) { n = s; } } } else if (s > fora1) { s = fora1; }
          if (kp === 3) { if (nv < dins1) { nv = dins1; } } else if (nv > fora1) { nv = fora1; }
        }
        suma(q, s, nv, s > 0.05 ? Math.max(0, Math.min(1, n / s)) : (kp === 1 ? 0 : 1));
      }
    }
    res = true;
  }
  return res ? { cob, fneu, nuv } : null;
}
// Textura de l'ortofoto de l'ICGC (només el detall fi, el «passa-alt» de la lluminositat): fa que la neu tingui
// el gra del terreny com en una foto aèria. No canvia on hi ha neu ni on no n'hi ha. Si no hi ha ortofoto, res.
// La neu no s'espera que arribi el gra de l'ortofoto (config.espera, en ms; 0 = sí): surt llisa, la resposta ho diu (faltaGra) i
// la pàgina la torna a demanar quan el mapa ja és quiet i l'ortofoto és a la memòria cau. Abans era el que més feia esperar
let ESPERA = 0;
const ambLimit = (p) => (ESPERA ? Promise.race([p, new Promise((ok) => setTimeout(ok, ESPERA))]) : p);
async function texturaOrto(z, x, y, T) {
  if (!ORTO || z < 13 || z > 18) { return null; }
  const c = new OffscreenCanvas(T, T), cx = c.getContext('2d', { willReadFrequently: true });
  const h = T >> 1, Z = z + 1;
  const ims = await ambLimit(Promise.all([0, 1, 2, 3].map((k) => {
    const u = ORTO.replace('{z}', Z).replace('{x}', 2 * x + (k & 1)).replace('{y}', 2 * y + (k >> 1));
    return fetch(u).then((r) => (r.ok ? r.blob() : null)).then((b) => (b ? createImageBitmap(b) : null)).catch(() => null);
  })));
  if (!ims) { return undefined; }   // encara no ha arribat
  if (ims.some((m) => !m)) { return null; }
  ims.forEach((m, k) => { cx.drawImage(m, (k & 1) * h, (k >> 1) * h, h, h); m.close && m.close(); });
  const d = cx.getImageData(0, 0, T, T).data, N = T * T, L = new Float32Array(N), B = new Float32Array(N), tmp = new Float32Array(N);
  for (let q = 0; q < N; q++) { L[q] = 0.3 * d[q * 4] + 0.59 * d[q * 4 + 1] + 0.11 * d[q * 4 + 2]; }
  // desenfocament de caixa separable (radi 2 px: només el gra fi, no les taques grans) per treure'n el to general i quedar-se el detall
  const R = 2, D = 2 * R + 1;
  for (let j = 0; j < T; j++) {
    let s = 0; const o = j * T;
    for (let i = -R; i <= R; i++) { s += L[o + Math.min(T - 1, Math.max(0, i))]; }
    for (let i = 0; i < T; i++) { tmp[o + i] = s / D; s += L[o + Math.min(T - 1, i + R + 1)] - L[o + Math.max(0, i - R)]; }
  }
  for (let i = 0; i < T; i++) {
    let s = 0;
    for (let j = -R; j <= R; j++) { s += tmp[Math.min(T - 1, Math.max(0, j)) * T + i]; }
    for (let j = 0; j < T; j++) { B[j * T + i] = s / D; s += tmp[Math.min(T - 1, j + R + 1) * T + i] - tmp[Math.max(0, j - R) * T + i]; }
  }
  for (let q = 0; q < N; q++) { const v = (L[q] - B[q]) / 255; L[q] = v < -0.05 ? -0.05 : v > 0.05 ? 0.05 : v; }
  return L;
}
// ±5 % de detall de l'ortofoto → ±5 % de brillantor a la neu de prop (z ≥ 14), menys a z13: de més lluny, el gra
// de l'ortofoto ja no es veu com a gra sinó com a taques, i podria semblar neu a clapes on n'hi ha tota.
const forcaTextura = (z) => (z >= 14 ? 1 : 0.4), BASE_TEXTURA = 0.97;
async function tesselaNeu(url) {
  const m = url.match(/^neu:\/\/([^/]+)\/([a-z]+)\d*(?:@(-?[\d.]+),(-?[\d.]+))?\/(\d+)\/(\d+)\/(\d+)/);
  const capa = m && capes[m[1]], mode = m ? m[2] : 'real', pal = COLORS[mode] || COLORS.real;
  const LL = m && m[3] != null ? llumHora(Number(m[3]), Number(m[4])) : LLUM_FIXA;
  const z = m ? Number(m[5]) : 0, T = T_NEU;
  const c = new OffscreenCanvas(T, T), cx = c.getContext('2d', { willReadFrequently: true });
  let faltaGra = false;
  if (capa) {
    const x = Number(m[6]), y = Number(m[7]), n = Math.pow(2, z);
    const lon0 = x / n * 360 - 180, lon1 = (x + 1) / n * 360 - 180;
    const my0 = Math.PI * (1 - 2 * y / n), my1 = Math.PI * (1 - 2 * (y + 1) / n);
    // De lluny (cada píxel de pantalla cobreix més d'un píxel de dades), el navegador ja en fa la mitjana bé.
    // De prop, mostreig HD (campsHD).
    let hd = null;
    if (z >= 12) { hd = await campsHD(capa, lon0, lon1, my0, my1, T); }
    let res = !!hd;
    if (!hd) {
      cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = 'high';
      for (const p of capa.parts) {
        const l = p.limits, pn = mercY(l[1][0]), ps = mercY(l[0][0]);
        if (l[1][1] <= lon0 || l[0][1] >= lon1 || pn <= my1 || ps >= my0) { continue; }
        let im; try { im = await bitmap(p.url); } catch (e) { continue; }
        const W = im.width, H = im.height;
        const sx = (lon0 - l[0][1]) / (l[1][1] - l[0][1]) * W, sx1 = (lon1 - l[0][1]) / (l[1][1] - l[0][1]) * W;
        const sy = (pn - my0) / (pn - ps) * H, sy1 = (pn - my1) / (pn - ps) * H;
        cx.drawImage(im, sx, sy, sx1 - sx, sy1 - sy, 0, 0, T, T); res = true;
      }
    }
    if (res) {
      const llum = mode === 'real' ? await llumNeu(z, x, y, LL.v) : null;
      const tex = mode === 'real' && hd && hd.cob.some((v) => v > 0.4) ? await texturaOrto(z, x, y, T) : null, FT = forcaTextura(z);
      faltaGra = tex === undefined || !!(llum && llum.falta);
      const d = hd ? new ImageData(T, T) : cx.getImageData(0, 0, T, T), px = d.data;
      for (let j = 0, k = 0; j < T; j++) {
        // fila del relleu (bilineal) per a aquesta fila de la tessel·la
        let fy = 0, r0 = 0, r1 = 0;
        if (llum) { const v = (j + 0.5) / T * llum.s + 0.5; const v0 = Math.floor(v); fy = v - v0; r0 = v0 * llum.S; r1 = (v0 + 1) * llum.S; }
        for (let i = 0; i < T; i++, k += 4) {
          let col = null, neu = false, cob = 0, c0 = 0, c1 = 0, c2 = 0, c3 = 0;
          if (hd) {
            const q = k >> 2, s = hd.cob[q], nv = hd.nuv[q];
            if (s >= nv && s > 0) {
              cob = s; neu = true;
              const f = hd.fneu[q], A = pal.neu, Cl = pal.clapes;   // vora neta també entre neu i clapes
              c0 = Cl[0] + (A[0] - Cl[0]) * f; c1 = Cl[1] + (A[1] - Cl[1]) * f; c2 = Cl[2] + (A[2] - Cl[2]) * f; c3 = Cl[3] + (A[3] - Cl[3]) * f;
            } else if (nv > 0) { cob = nv; col = pal.nuvol; } else { continue; }
          } else {
            const a = px[k + 3];
            if (a < 60) { px[k + 3] = 0; continue; }
            const r = px[k], g = px[k + 1], b = px[k + 2];
            if (b > r + 40) { col = r < 100 ? pal.neu : pal.clapes; neu = true; } else if (r > 150 && g > 120 && b < 140) { col = pal.nuvol; }
            if (!col) { px[k + 3] = 0; continue; }
            cob = Math.min(1, (a - 60) / 110);   // cobertura: vora suau
          }
          if (col) { c0 = col[0]; c1 = col[1]; c2 = col[2]; c3 = col[3]; }
          let R = c0, G = c1, B = c2;
          if (neu && llum) {
            const u = (i + 0.5) / T * llum.s + 0.5, u0 = Math.floor(u), fx = u - u0, L = llum.L;
            const lv = (L[r0 + u0] * (1 - fx) + L[r0 + u0 + 1] * fx) * (1 - fy) + (L[r1 + u0] * (1 - fx) + L[r1 + u0 + 1] * fx) * fy;
            let t = LL.amb + lv / LL.esc; t = t < 0 ? 0 : t > 1 ? 1 : t;
            const O = LL.ombra, C = LL.clar;   // el color de la neu (o de les clapes) tenyit per la llum
            R = O[0] + (C[0] * R / 255 - O[0]) * t; G = O[1] + (C[1] * G / 255 - O[1]) * t; B = O[2] + (C[2] * B / 255 - O[2]) * t;
          }
          if (neu && tex) { const f = BASE_TEXTURA * (1 + FT * tex[k >> 2]); R *= f; G *= f; B *= f; } else if (neu && tex === undefined) { R *= BASE_TEXTURA; G *= BASE_TEXTURA; B *= BASE_TEXTURA; }
          px[k] = R; px[k + 1] = G; px[k + 2] = B; px[k + 3] = c3 * cob;
        }
      }
      cx.putImageData(d, 0, 0);
    }
  }
  return { bm: c.transferToImageBitmap(), faltaGra };
}

// ---------- Relleu ----------
// De lluny, versions reduïdes del relleu (scripts/relleu_nivells.py): amb les peces de 30 m, una sola tessel·la de zoom
// 8-10 les feia baixar gairebé totes (69 fitxers, 7,6 MB) en obrir la pàgina. El factor és el que deixa el relleu amb
// un pas semblant al de la tessel·la (z 12: 28 m · z 11: 56 m · z 10: 113 m · z 8: 453 m).
function factorRel(z) {
  const f = z >= 12 ? 1 : z === 11 ? 2 : z >= 9 ? 4 : 16;
  return f > 1 && idxRel.nivells && idxRel.nivells[f] ? f : 1;
}
// Peça k (fila_columna) del relleu original (f = 1) o reduït f vegades
function pecaRel(k, f = 1) {
  const nom = (f > 1 ? 'n' + f : 'r') + '_' + k, fitxer = 'dades/relleu/' + nom + '.webp';
  if (pecesRel[nom] !== undefined) { return pecesRel[nom]; }
  if (!idxRel || (f > 1 ? idxRel.nivells[f] : idxRel.peces).indexOf(k) < 0) { return (pecesRel[nom] = Promise.resolve(null)); }
  return (pecesRel[nom] = bitmap(fitxer).then((im) => {
    const c = new OffscreenCanvas(im.width, im.height), cx = c.getContext('2d', { willReadFrequently: true });
    cx.drawImage(im, 0, 0);
    const d = cx.getImageData(0, 0, c.width, c.height).data, alt = new Int16Array(c.width * c.height);
    for (let i = 0; i < alt.length; i++) { alt[i] = d[i * 4] * 256 + d[i * 4 + 1]; }
    delete imatges[fitxer];
    return { w: c.width, h: c.height, alt };
  }, () => null));
}
// Catmull-Rom entre els 4 x 4 veïns: passa per les mateixes altituds que la bilineal, però sense les facetes de 30 m que de
// prop es veuen a l'ombrejat. NaN si falta cap veí (llavors, bilineal)
const pesosCub = (t) => [((2 - t) * t - 1) * t / 2, ((3 * t - 5) * t * t + 2) / 2, ((4 - 3 * t) * t + 1) * t / 2, (t - 1) * t * t / 2];
function cubica(A, o, w, fx, fy) {
  const a = pesosCub(fx), b = pesosCub(fy); let s = 0;
  for (let j = 0; j < 4; j++) { const q = o + (j - 1) * w - 1; s += b[j] * (a[0] * A[q] + a[1] * A[q + 1] + a[2] * A[q + 2] + a[3] * A[q + 3]); }
  return s;
}
async function awsPixels(z, x, y) {
  const r = await fetch(DEM.replace('{z}', z).replace('{x}', x).replace('{y}', y));
  if (!r.ok) { throw new Error('dem ' + r.status); }
  const bm = await createImageBitmap(await r.blob()), c = new OffscreenCanvas(T_DEM, T_DEM), cx = c.getContext('2d', { willReadFrequently: true });
  cx.drawImage(bm, 0, 0, T_DEM, T_DEM);
  return cx.getImageData(0, 0, T_DEM, T_DEM).data;
}
// Relleu fi: el model de 5 m de l'ICGC (CC BY 4.0), que el navegador demana al seu servidor en tessel·les Terrain-RGB de
// 512 px. Una de zoom 13 (7 m per píxel) són quatre de les nostres de zoom 14; més zoom pesa quatre cops més i no hi afegeix
// res (contra l'ombrejat oficial de 2 m, la mateixa correlació: 0,93; el GLO-30, 0,81). dades/relleu/icgc.webp diu on
// arriba i amb quin pes, perquè a la frontera passi de mica en mica al GLO-30 (scripts/relleu_icgc.py).
// Només per dibuixar: el perfil de les rutes, els pendents i les altituds surten sempre del GLO-30.
const Z_FI = 14, T_ICGC = 512, MAX_ICGC = 6, ESPERA_ICGC = 8000;
// Aquestes tessel·les tenen el relleu 6 m massa a l'est: mesurat contra l'ombrejat oficial de 2 m de l'ICGC en 10 llocs
// del Pirineu (de 5,5 a 6,7 m; de nord a sud, 0 m)
const EST_ICGC = 6;
let ICGC5 = '', errorsICGC = 0, pesICGC = null;
const cauICGC = new Map();   // descodificades: 1 MB cadascuna
function altitudsICGC(x, y) {
  const k = x + '/' + y; let p = cauICGC.get(k);
  if (p) { return p; }
  const talla = new AbortController(), t = setTimeout(() => talla.abort(), ESPERA_ICGC);
  p = fetch(ICGC5.replace('{z}', Z_FI - 1).replace('{x}', x).replace('{y}', y), { signal: talla.signal }).then((r) => { if (!r.ok) { throw new Error('icgc ' + r.status); } return r.blob(); })
    .then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })).then((im) => {
      const T = T_ICGC, c = new OffscreenCanvas(T, T), cx = c.getContext('2d', { willReadFrequently: true });
      cx.drawImage(im, 0, 0); im.close();
      const d = cx.getImageData(0, 0, T, T).data, A = new Float32Array(T * T);
      for (let q = 0, o = 0; q < A.length; q++, o += 4) { const v = (d[o] * 65536 + d[o + 1] * 256 + d[o + 2]) * 0.1 - 10000; A[q] = v > -100 ? v : NaN; }
      errorsICGC = 0; return A;
    }).finally(() => clearTimeout(t));
  p.catch(() => { cauICGC.delete(k); errorsICGC++; });
  cauICGC.set(k, p);
  if (cauICGC.size > MAX_ICGC) { cauICGC.delete(cauICGC.keys().next().value); }
  return p;
}
// Pes del relleu de l'ICGC (0-1) a cada píxel de la tessel·la z14, o null si no hi arriba
async function pesFi(x, y) {
  const C = idxRel && idxRel.icgc; if (!C) { return null; }
  const n = C.n, m = await (pesICGC = pesICGC || bitmap('dades/relleu/icgc.webp').catch((e) => { pesICGC = null; throw e; }));
  const X = (x - C.x) * n, Y = (y - C.y) * n;
  if (X < 1 || Y < 1 || X + n + 1 > m.width || Y + n + 1 > m.height) { return null; }
  const w = n + 2, c = new OffscreenCanvas(w, w), cx = c.getContext('2d', { willReadFrequently: true });
  cx.drawImage(m, X - 1, Y - 1, w, w, 0, 0, w, w);
  const d = cx.getImageData(0, 0, w, w).data, T = T_DEM, P = new Float32Array(T * T);
  let algun = false, ple = true;
  for (let q = 0; q < d.length; q += 4) { if (d[q]) { algun = true; } if (d[q] < 255) { ple = false; } }
  if (!algun) { return null; }
  if (ple) { return { P: P.fill(1), ple }; }
  for (let j = 0, k = 0; j < T; j++) {
    const v = (j + 0.5) / T * n + 0.5, v0 = Math.floor(v), fy = v - v0;
    for (let i = 0; i < T; i++, k++) {
      const u = (i + 0.5) / T * n + 0.5, u0 = Math.floor(u), fx = u - u0, o = (v0 * w + u0) * 4;
      P[k] = ((d[o] * (1 - fx) + d[o + 4] * fx) * (1 - fy) + (d[o + w * 4] * (1 - fx) + d[o + w * 4 + 4] * fx) * fy) / 255;
    }
  }
  return { P, ple };
}
// El servidor pren de cada punt el píxel de 5 m més proper i això deixa una trama de ratlles a l'ombrejat: un filtre petit
// ([0,21 0,58 0,21], menys d'un píxel) la treu. A la vora de la tessel·la, on falta el veí, continua amb el mateix pendent.
// La correcció de 6 m també necessitaria la peça veïna (250 kB més): als últims VORA_ICGC píxels (220 m) es va reduint fins
// a 0 a la vora mateixa, i així les peces lliguen sense cap graó
const FILTRE = [0.21, 0.58, 0.21], VORA_ICGC = 32;
async function relleuFi(x, y) {
  const A = await altitudsICGC(x >> 1, y >> 1), W = T_ICGC, T = T_DEM, ox = (x & 1) * T, oy = (y & 1) * T;
  const lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + 0.5) / Math.pow(2, Z_FI))));
  const f = EST_ICGC / (40075016.686 * Math.cos(lat) / Math.pow(2, Z_FI) / T);   // en píxels (0,85)
  // Pesos de cada columna: el filtre i la correcció cap a l'est, junts
  const PX = new Float32Array(T * 4);
  for (let i = 0; i < T; i++) {
    const t = Math.min(1, Math.min(ox + i + 0.5, W - 0.5 - ox - i) / VORA_ICGC), g = f * t * t * (3 - 2 * t);
    for (let k = 0; k < 4; k++) { PX[i * 4 + k] = (1 - g) * (FILTRE[k] || 0) + g * (k ? FILTRE[k - 1] : 0); }
  }
  const H = new Float32Array(T * (T + 2)), out = new Float32Array(T * T);
  // Valor de la fila que comença a o; un o dos píxels més enllà de la vora, amb el pendent dels tres últims
  const fila = (o, i) => (i < 0 ? A[o] + i * (A[o + 3] - A[o]) / 3 : i < W ? A[o + i] : A[o + W - 1] + (i - W + 1) * (A[o + W - 1] - A[o + W - 4]) / 3);
  const horitzontal = (J, q) => { const o = J * W; for (let i = 0; i < T; i++) { const a = ox + i - 1, k = i * 4; H[q + i] = PX[k] * fila(o, a) + PX[k + 1] * fila(o, a + 1) + PX[k + 2] * fila(o, a + 2) + PX[k + 3] * fila(o, a + 3); } };
  for (let j = -1; j <= T; j++) { const J = oy + j; if (J >= 0 && J < W) { horitzontal(J, (j + 1) * T); } }
  for (let i = 0; i < T; i++) {
    if (oy === 0) { H[i] = H[T + i] - (H[4 * T + i] - H[T + i]) / 3; }
    if (oy + T >= W) { H[(T + 1) * T + i] = H[T * T + i] + (H[T * T + i] - H[(T - 3) * T + i]) / 3; }
  }
  for (let j = 0, k = 0; j < T; j++) { for (let i = 0; i < T; i++, k++) { out[k] = FILTRE[0] * H[k] + FILTRE[1] * H[k + T] + FILTRE[2] * H[k + 2 * T]; } }
  return out;
}
// Tessel·la z14: l'ICGC on arriba, el GLO-30 (o les Terrain Tiles) a fora i una barreja a la franja de la frontera
async function pixelsRelleuFi(x, y) {
  let w = null, fi = null;
  if (ICGC5 && errorsICGC < 3) {
    try { w = await pesFi(x, y); if (w) { fi = await relleuFi(x, y); } } catch (e) { fi = null; }   // sense l'ICGC, el de 30 m
  }
  if (w && !fi) { const im = await pixelsRelleu(Z_FI, x, y); im.provisional = true; return im; }
  if (!w) { return pixelsRelleu(Z_FI, x, y); }
  const base = w.ple && !fi.some(isNaN) ? null : (await pixelsRelleu(Z_FI, x, y)).data;
  const im = new ImageData(T_DEM, T_DEM), d = im.data;
  for (let k = 0, o = 0; k < fi.length; k++, o += 4) {
    const p = isNaN(fi[k]) ? 0 : w.P[k];
    let v = p ? fi[k] : 0;
    if (p < 1) { v = v * p + (base[o] * 256 + base[o + 1] + base[o + 2] / 256 - 32768) * (1 - p); }
    const e = v + 32768;
    d[o] = Math.floor(e / 256); d[o + 1] = Math.floor(e) % 256; d[o + 2] = Math.floor((e % 1) * 256); d[o + 3] = 255;
  }
  return im;
}
async function pixelsRelleu(z, x, y) {
  const T = T_DEM, n = Math.pow(2, z), out = new Float32Array(T * T).fill(NaN);
  let falten = T * T;
  if (idxRel) {
    const P = idxRel.peca, F = factorRel(z), lon = (i) => (x + i / T) / n * 360 - 180;
    const lat = (j) => { const my = Math.PI * (1 - 2 * (y + j / T) / n); return (2 * Math.atan(Math.exp(my)) - Math.PI / 2) * 180 / Math.PI; };
    const gx = (lo) => (lo - idxRel.oest) / idxRel.pas_lon / F, gy = (la) => (idxRel.nord - la) / idxRel.pas_lat / F;
    const m = z >= Z_FI ? 1 : 0;   // de prop, un píxel més a cada costat per a la interpolació cúbica
    const x0 = Math.floor((gx(lon(0)) - 2 * m) / P), x1 = Math.floor((gx(lon(T)) + 2 * m) / P), y0 = Math.floor((gy(lat(0)) - 2 * m) / P), y1 = Math.floor((gy(lat(T)) + 2 * m) / P);
    const ks = [];
    for (let b = y0; b <= y1; b++) { for (let a = x0; a <= x1; a++) { if (a >= 0 && b >= 0) { ks.push(b + '_' + a); } } }
    const ps = await Promise.all(ks.map((k) => pecaRel(k, F)));
    if (ps.some(Boolean)) {
      falten = 0;
      const GX = new Float32Array(T), GY = new Float64Array(T);
      for (let i = 0; i < T; i++) { GX[i] = gx(lon(i + 0.5)) - 0.5; GY[i] = gy(lat(i + 0.5)) - 0.5; }
      // Les altituds que toquen, copiades de les peces a una finestra contigua (NaN on no n'hi ha): buscar la peça a cada
      // un dels quatre veïns de cada píxel era la meitat de tota la feina del treballador
      const X0 = Math.floor(GX[0]) - m, Y0 = Math.floor(GY[0]) - m, w = Math.floor(GX[T - 1]) + 2 + m - X0, h = Math.floor(GY[T - 1]) + 2 + m - Y0;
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
          const X = GX[i], Xb = Math.floor(X), fx = X - Xb, o = fila + Xb - X0;
          const a = A[o], b = A[o + 1], c = A[o + w], d = A[o + w + 1];
          let v = (isNaN(b) || isNaN(c) || isNaN(d)) ? a : a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy;
          if (m) { const cu = cubica(A, o, w, fx, fy); if (!isNaN(cu)) { v = cu; } }
          out[j * T + i] = v; if (isNaN(v)) { falten++; }
        }
      }
    }
  }
  const im = new ImageData(T, T), d = im.data;
  if (falten === T * T) { d.set(await awsPixels(z, x, y)); return im; }
  let aws = null;
  if (falten) { try { aws = await awsPixels(z, x, y); } catch (e) { aws = null; } }
  for (let k = 0; k < T * T; k++) {
    let v = out[k];
    if (isNaN(v)) { v = aws ? aws[k * 4] * 256 + aws[k * 4 + 1] + aws[k * 4 + 2] / 256 - 32768 : 0; }
    const e = v + 32768;
    d[k * 4] = Math.floor(e / 256); d[k * 4 + 1] = Math.floor(e) % 256; d[k * 4 + 2] = Math.floor((e % 1) * 256); d[k * 4 + 3] = 255;
  }
  return im;
}
function demImatge(z, x, y) {
  const k = z + '/' + x + '/' + y;
  let p = cauDem.get(k);
  if (!p) {
    p = z === Z_FI ? pixelsRelleuFi(x, y) : pixelsRelleu(z, x, y);
    // Si l'ICGC ha fallat, la del GLO-30 no es desa: la pròxima vegada es torna a provar
    cauDem.set(k, p); p.then((im) => { if (im.provisional) { cauDem.delete(k); } }, () => cauDem.delete(k));
    if (cauDem.size > MAX_CAU) { cauDem.delete(cauDem.keys().next().value); }
  }
  return p;
}
async function tesselaRelleu(url) {
  const m = url.match(/^dem:\/\/(\d+)\/(\d+)\/(\d+)/);
  const im = await demImatge(Number(m[1]), Number(m[2]), Number(m[3]));
  return createImageBitmap(im, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
}

// ---------- Perfil d'una ruta (GPX) ----------
// Mateix criteri que «Planifica la sortida» (ruta.js): altitud bilineal del GLO-30, pendent de Horn, pendent màxim
// en ~60 m al voltant de cada punt i estat de la neu en una finestra de 3 × 3 píxels.
const pixNeu = {};
function pixelsNeu(u) {
  return pixNeu[u] || (pixNeu[u] = bitmap(u).then((im) => {
    const c = new OffscreenCanvas(im.width, im.height), cx = c.getContext('2d', { willReadFrequently: true });
    cx.drawImage(im, 0, 0);
    return { w: im.width, h: im.height, d: cx.getImageData(0, 0, im.width, im.height).data };
  }, () => null));
}
async function neuEn(capa, lat, lon) {
  // Al límit entre dues regions, un punt pot ser dins de dues peces: val la que hi té alguna cosa
  const ps = capa ? capa.parts.filter((q) => lat >= q.limits[0][0] && lat <= q.limits[1][0] && lon >= q.limits[0][1] && lon <= q.limits[1][1]) : [];
  let millor = null;
  for (const p of ps) { const r = await neuEnPeca(p, lat, lon); if (r && r !== 'sense') { return r; } millor = millor || r; }
  return millor;
}
async function neuEnPeca(p, lat, lon) {
  const q = await pixelsNeu(p.url); if (!q) { return null; }
  const l = p.limits, x = (lon - l[0][1]) / (l[1][1] - l[0][1]) * q.w;
  const y = (mercY(l[1][0]) - mercY(lat)) / (mercY(l[1][0]) - mercY(l[0][0])) * q.h;
  let neu = 0, clapes = 0, nuvol = 0, tot = 0;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const X = Math.floor(x) + i, Y = Math.floor(y) + j; if (X < 0 || Y < 0 || X >= q.w || Y >= q.h) { continue; }
      const k = (Y * q.w + X) * 4, r = q.d[k], g = q.d[k + 1], b = q.d[k + 2], a = q.d[k + 3];
      tot++;
      if (a > 40) { if (b > r + 40) { if (r < 100) { neu++; } else { clapes++; } } else if (r > 150 && g > 120 && b < 140) { nuvol++; } }
    }
  }
  if (!tot) { return null; }
  if (neu / tot >= 0.45) { return 'neu'; }
  if ((neu + clapes) / tot >= 0.3) { return 'clapes'; }
  if (nuvol / tot >= 0.45) { return 'nuvol'; }
  return 'sense';
}
async function perfil(punts, clau) {
  const P = idxRel ? idxRel.peca : 512, pc = {};
  const gx = (lo) => (lo - idxRel.oest) / idxRel.pas_lon, gy = (la) => (idxRel.nord - la) / idxRel.pas_lat;
  if (idxRel) {
    const ks = new Set();
    punts.forEach((p) => { const X = gx(p.lon), Y = gy(p.lat); for (const dy of [-4, 4]) { for (const dx of [-4, 4]) { ks.add(Math.floor((Y + dy) / P) + '_' + Math.floor((X + dx) / P)); } } });
    const ll = [...ks]; const ps = await Promise.all(ll.map((k) => pecaRel(k))); ll.forEach((k, i) => { pc[k] = ps[i]; });
  }
  const alt = (X, Y) => { if (X < 0 || Y < 0) { return null; } const p = pc[Math.floor(Y / P) + '_' + Math.floor(X / P)]; if (!p || X % P >= p.w || Y % P >= p.h) { return null; } const v = p.alt[(Y % P) * p.w + (X % P)]; return v > 0 ? v : null; };
  const pend = (X, Y, lat) => {
    const z = [];
    for (let j = -1; j <= 1; j++) { for (let i = -1; i <= 1; i++) { const v = alt(X + i, Y + j); if (v == null) { return null; } z.push(v); } }
    const dx = idxRel.pas_lon * 111320 * Math.cos(lat * Math.PI / 180), dy = idxRel.pas_lat * 110574;
    const a = ((z[2] + 2 * z[5] + z[8]) - (z[0] + 2 * z[3] + z[6])) / (8 * dx), b = ((z[0] + 2 * z[1] + z[2]) - (z[6] + 2 * z[7] + z[8])) / (8 * dy);
    return Math.atan(Math.sqrt(a * a + b * b)) * 180 / Math.PI;
  };
  const capa = capes[clau] || capes.avui, out = [];
  for (const p of punts) {
    let a = null, pm = null;
    if (idxRel) {
      const X = gx(p.lon) - 0.5, Y = gy(p.lat) - 0.5, X0 = Math.floor(X), Y0 = Math.floor(Y), fx = X - X0, fy = Y - Y0;
      const v = [alt(X0, Y0), alt(X0 + 1, Y0), alt(X0, Y0 + 1), alt(X0 + 1, Y0 + 1)];
      if (v.every((q) => q != null)) { a = v[0] * (1 - fx) * (1 - fy) + v[1] * fx * (1 - fy) + v[2] * (1 - fx) * fy + v[3] * fx * fy; }
      const Xc = Math.floor(gx(p.lon)), Yc = Math.floor(gy(p.lat));
      for (let j = -2; j <= 2; j++) { for (let i = -2; i <= 2; i++) { if (i * i + j * j > 5) { continue; } const s = pend(Xc + i, Yc + j, p.lat); if (s != null && (pm == null || s > pm)) { pm = s; } } }
    }
    out.push({ alt: a, pmax: pm, neu: await neuEn(capa, p.lat, p.lon) });
  }
  return out;
}

// Una data que ja no es mira: les seves imatges (uns 9 MB cadascuna) es deixen anar, tret de les que també fa servir una altra data
function oblida(clau) {
  const c = capes[clau]; if (!c) { return; }
  delete capes[clau];
  c.parts.forEach((p) => {
    if (Object.values(capes).some((q) => q.parts.some((r) => r.url === p.url))) { return; }
    const im = imatges[p.url]; delete imatges[p.url]; delete pecesNeu[p.url]; delete pixNeu[p.url];
    if (im) { im.then((b) => setTimeout(() => b.close(), 10000), () => {}); }   // les tessel·les a mig fer encara la poden necessitar
  });
}

self.onmessage = async (e) => {
  const d = e.data;
  if (d.tipus === 'config') { BASE = d.base; DEM = d.dem; ORTO = d.orto || ''; idxRel = d.idxRel; MAX_CAU = d.cau || 400; ESPERA = d.espera || 0; return; }
  if (d.tipus === 'perfil') {
    try { self.postMessage({ id: d.id, perfil: await perfil(d.punts, d.clau) }); } catch (err) { self.postMessage({ id: d.id, error: String(err && err.message || err) }); }
    return;
  }
  if (d.tipus === 'espera') { ESPERA = d.espera; return; }
  if (d.tipus === 'oblida') { oblida(d.clau); return; }
  if (d.tipus === 'fi') { ICGC5 = d.icgc; return; }
  if (d.tipus === 'capa') { capes[d.clau] = { parts: d.parts, suau: d.suau }; return; }
  if (d.tipus === 'tessel·la') {
    try {
      const r = d.url.startsWith('dem:') ? { bm: await tesselaRelleu(d.url) } : await tesselaNeu(d.url);
      self.postMessage({ id: d.id, bm: r.bm, faltaGra: r.faltaGra }, [r.bm]);
    } catch (err) { self.postMessage({ id: d.id, error: String(err && err.message || err) }); }
  }
};
