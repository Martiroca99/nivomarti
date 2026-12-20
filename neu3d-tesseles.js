// Treballador de la pàgina «Neu en 3D» (neu3d.js): fa les tessel·les de relleu i de neu fora del fil principal,
// perquè el mapa no s'encalli mentre gires o t'apropes.
//   dem://z/x/y          relleu Copernicus GLO-30 del web (dades/relleu) reprojectat a Web Mercator, codificació
//                        Terrarium; on no n'hi ha, les Terrain Tiles d'AWS
//   neu://clau/mode/z/x/y  capa de neu (peces Web Mercator del web) amb els colors de la vista
// Missatges: {tipus:'config', base, dem, idxRel} · {tipus:'capa', clau, parts:[{url,limits}], suau} · {tipus:'tessel·la', id, url} · {tipus:'perfil', id, punts, clau}
const T_DEM = 256, T_NEU = 512;
let BASE = '', DEM = '', idxRel = null;
const capes = {};
const imatges = {};
const pecesRel = {};
const cauDem = new Map();   // les dues fonts de relleu (terreny i ombrejat) demanen les mateixes tessel·les
const MAX_CAU = 400;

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
  const zd = Math.min(z, 13); if (zd < 9) { return null; }
  const k = z - zd, s = T_DEM >> k, ox = (x - ((x >> k) << k)) * s, oy = (y - ((y >> k) << k)) * s;
  let im; try { im = await demImatge(zd, x >> k, y >> k); } catch (e) { return null; }
  const d = im.data, W = T_DEM, n = Math.pow(2, zd);
  const lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + 0.5) / Math.pow(2, z)))) ;
  const res = 40075016.686 * Math.cos(lat) / n / W;
  const e = (i, j) => { i = i < 0 ? 0 : i > W - 1 ? W - 1 : i; j = j < 0 ? 0 : j > W - 1 ? W - 1 : j; const q = (j * W + i) * 4; return d[q] * 256 + d[q + 1] + d[q + 2] / 256; };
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
  return { L, s, S };
}
async function tesselaNeu(url) {
  const m = url.match(/^neu:\/\/([^/]+)\/([a-z]+)\d*(?:@(-?[\d.]+),(-?[\d.]+))?\/(\d+)\/(\d+)\/(\d+)/);
  const capa = m && capes[m[1]], mode = m ? m[2] : 'real', pal = COLORS[mode] || COLORS.real;
  const LL = m && m[3] != null ? llumHora(Number(m[3]), Number(m[4])) : LLUM_FIXA;
  const z = m ? Number(m[5]) : 0, T = T_NEU;
  const c = new OffscreenCanvas(T, T), cx = c.getContext('2d', { willReadFrequently: true });
  if (capa) {
    const x = Number(m[6]), y = Number(m[7]), n = Math.pow(2, z);
    const lon0 = x / n * 360 - 180, lon1 = (x + 1) / n * 360 - 180;
    const my0 = Math.PI * (1 - 2 * y / n), my1 = Math.PI * (1 - 2 * (y + 1) / n);
    cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = 'high';
    let res = false;
    for (const p of capa.parts) {
      const l = p.limits, pn = mercY(l[1][0]), ps = mercY(l[0][0]);
      if (l[1][1] <= lon0 || l[0][1] >= lon1 || pn <= my1 || ps >= my0) { continue; }
      let im; try { im = await bitmap(p.url); } catch (e) { continue; }
      const W = im.width, H = im.height;
      const sx = (lon0 - l[0][1]) / (l[1][1] - l[0][1]) * W, sx1 = (lon1 - l[0][1]) / (l[1][1] - l[0][1]) * W;
      const sy = (pn - my0) / (pn - ps) * H, sy1 = (pn - my1) / (pn - ps) * H;
      cx.drawImage(im, sx, sy, sx1 - sx, sy1 - sy, 0, 0, T, T); res = true;
    }
    if (res) {
      const llum = mode === 'real' ? await llumNeu(z, x, y, LL.v) : null;
      const d = cx.getImageData(0, 0, T, T), px = d.data;
      for (let j = 0, k = 0; j < T; j++) {
        // fila del relleu (bilineal) per a aquesta fila de la tessel·la
        let fy = 0, r0 = 0, r1 = 0;
        if (llum) { const v = (j + 0.5) / T * llum.s + 0.5; const v0 = Math.floor(v); fy = v - v0; r0 = v0 * llum.S; r1 = (v0 + 1) * llum.S; }
        for (let i = 0; i < T; i++, k += 4) {
          const a = px[k + 3];
          if (a < 60) { px[k + 3] = 0; continue; }
          const r = px[k], g = px[k + 1], b = px[k + 2];
          let col = null, neu = false;
          if (b > r + 40) { col = r < 100 ? pal.neu : pal.clapes; neu = true; } else if (r > 150 && g > 120 && b < 140) { col = pal.nuvol; }
          if (!col) { px[k + 3] = 0; continue; }
          const cob = Math.min(1, (a - 60) / 110);   // cobertura: vora suau
          let R = col[0], G = col[1], B = col[2];
          if (neu && llum) {
            const u = (i + 0.5) / T * llum.s + 0.5, u0 = Math.floor(u), fx = u - u0, L = llum.L;
            const lv = (L[r0 + u0] * (1 - fx) + L[r0 + u0 + 1] * fx) * (1 - fy) + (L[r1 + u0] * (1 - fx) + L[r1 + u0 + 1] * fx) * fy;
            let t = LL.amb + lv / LL.esc; t = t < 0 ? 0 : t > 1 ? 1 : t;
            const O = LL.ombra, C = LL.clar;   // el color de la neu (o de les clapes) tenyit per la llum
            R = O[0] + (C[0] * R / 255 - O[0]) * t; G = O[1] + (C[1] * G / 255 - O[1]) * t; B = O[2] + (C[2] * B / 255 - O[2]) * t;
          }
          px[k] = R; px[k + 1] = G; px[k + 2] = B; px[k + 3] = col[3] * cob;
        }
      }
      cx.putImageData(d, 0, 0);
    }
  }
  return c.transferToImageBitmap();
}

// ---------- Relleu ----------
function pecaRel(k) {
  if (pecesRel[k] !== undefined) { return pecesRel[k]; }
  if (!idxRel || idxRel.peces.indexOf(k) < 0) { return (pecesRel[k] = Promise.resolve(null)); }
  return (pecesRel[k] = bitmap('dades/relleu/r_' + k + '.webp').then((im) => {
    const c = new OffscreenCanvas(im.width, im.height), cx = c.getContext('2d', { willReadFrequently: true });
    cx.drawImage(im, 0, 0);
    const d = cx.getImageData(0, 0, c.width, c.height).data, alt = new Int16Array(c.width * c.height);
    for (let i = 0; i < alt.length; i++) { alt[i] = d[i * 4] * 256 + d[i * 4 + 1]; }
    delete imatges['dades/relleu/r_' + k + '.webp'];
    return { w: c.width, alt };
  }, () => null));
}
async function awsPixels(z, x, y) {
  const r = await fetch(DEM.replace('{z}', z).replace('{x}', x).replace('{y}', y));
  if (!r.ok) { throw new Error('dem ' + r.status); }
  const bm = await createImageBitmap(await r.blob()), c = new OffscreenCanvas(T_DEM, T_DEM), cx = c.getContext('2d', { willReadFrequently: true });
  cx.drawImage(bm, 0, 0, T_DEM, T_DEM);
  return cx.getImageData(0, 0, T_DEM, T_DEM).data;
}
async function pixelsRelleu(z, x, y) {
  const T = T_DEM, n = Math.pow(2, z), out = new Float32Array(T * T).fill(NaN);
  let falten = T * T;
  if (idxRel) {
    const P = idxRel.peca, lon = (i) => (x + i / T) / n * 360 - 180;
    const lat = (j) => { const my = Math.PI * (1 - 2 * (y + j / T) / n); return (2 * Math.atan(Math.exp(my)) - Math.PI / 2) * 180 / Math.PI; };
    const gx = (lo) => (lo - idxRel.oest) / idxRel.pas_lon, gy = (la) => (idxRel.nord - la) / idxRel.pas_lat;
    const x0 = Math.floor(gx(lon(0)) / P), x1 = Math.floor(gx(lon(T)) / P), y0 = Math.floor(gy(lat(0)) / P), y1 = Math.floor(gy(lat(T)) / P);
    const pc = {}, ks = [];
    for (let b = y0; b <= y1; b++) { for (let a = x0; a <= x1; a++) { if (a >= 0 && b >= 0) { ks.push(b + '_' + a); } } }
    const ps = await Promise.all(ks.map(pecaRel));
    ks.forEach((k, i) => { pc[k] = ps[i]; });
    if (ps.some(Boolean)) {
      const px = (X, Y) => { const p = pc[Math.floor(Y / P) + '_' + Math.floor(X / P)]; if (!p) { return NaN; } const v = p.alt[(Y % P) * p.w + (X % P)]; return v > 0 ? v : NaN; };
      falten = 0;
      const GX = new Float32Array(T); for (let i = 0; i < T; i++) { GX[i] = gx(lon(i + 0.5)) - 0.5; }
      for (let j = 0; j < T; j++) {
        const Y = gy(lat(j + 0.5)) - 0.5, Y0 = Math.floor(Y), fy = Y - Y0;
        for (let i = 0; i < T; i++) {
          const X = GX[i], X0 = Math.floor(X), fx = X - X0;
          const a = px(X0, Y0), b = px(X0 + 1, Y0), c = px(X0, Y0 + 1), d = px(X0 + 1, Y0 + 1);
          const v = (isNaN(b) || isNaN(c) || isNaN(d)) ? a : a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy;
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
    p = pixelsRelleu(z, x, y);
    cauDem.set(k, p); p.catch(() => cauDem.delete(k));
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
  const p = capa && capa.parts.find((q) => lat >= q.limits[0][0] && lat <= q.limits[1][0] && lon >= q.limits[0][1] && lon <= q.limits[1][1]);
  if (!p) { return null; }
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
    const ll = [...ks]; const ps = await Promise.all(ll.map(pecaRel)); ll.forEach((k, i) => { pc[k] = ps[i]; });
  }
  const alt = (X, Y) => { if (X < 0 || Y < 0) { return null; } const p = pc[Math.floor(Y / P) + '_' + Math.floor(X / P)]; if (!p) { return null; } const v = p.alt[(Y % P) * p.w + (X % P)]; return v > 0 ? v : null; };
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

self.onmessage = async (e) => {
  const d = e.data;
  if (d.tipus === 'config') { BASE = d.base; DEM = d.dem; idxRel = d.idxRel; return; }
  if (d.tipus === 'perfil') {
    try { self.postMessage({ id: d.id, perfil: await perfil(d.punts, d.clau) }); } catch (err) { self.postMessage({ id: d.id, error: String(err && err.message || err) }); }
    return;
  }
  if (d.tipus === 'capa') { capes[d.clau] = { parts: d.parts, suau: d.suau }; return; }
  if (d.tipus === 'tessel·la') {
    try {
      const bm = d.url.startsWith('dem:') ? await tesselaRelleu(d.url) : await tesselaNeu(d.url);
      self.postMessage({ id: d.id, bm }, [bm]);
    } catch (err) { self.postMessage({ id: d.id, error: String(err && err.message || err) }); }
  }
};
