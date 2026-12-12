// Treballador de la pàgina «Neu en 3D» (neu3d.js): fa les tessel·les de relleu i de neu fora del fil principal,
// perquè el mapa no s'encalli mentre gires o t'apropes.
//   dem://z/x/y          relleu Copernicus GLO-30 del web (dades/relleu) reprojectat a Web Mercator, codificació
//                        Terrarium; on no n'hi ha, les Terrain Tiles d'AWS
//   neu://clau/mode/z/x/y  capa de neu (peces Web Mercator del web) amb els colors de la vista
// Missatges: {tipus:'config', base, dem, idxRel} · {tipus:'capa', clau, parts:[{url,limits}], suau} · {tipus:'tessel·la', id, url}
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
const COLORS = {
  real: { neu: [247, 250, 255, 255], clapes: [236, 242, 250, 150], nuvol: [250, 204, 21, 120] },
  mapa: { neu: [29, 78, 216, 235], clapes: [147, 197, 253, 220], nuvol: [250, 204, 21, 170] }
};
async function tesselaNeu(url) {
  const m = url.match(/^neu:\/\/([^/]+)\/([a-z]+)\d*\/(\d+)\/(\d+)\/(\d+)/);
  const capa = m && capes[m[1]], pal = COLORS[m ? m[2] : 'real'] || COLORS.real;
  const z = m ? Number(m[3]) : 0, T = z >= 12 ? T_NEU : 256;   // de lluny no cal tanta resolució
  const c = new OffscreenCanvas(T, T), cx = c.getContext('2d', { willReadFrequently: true });
  if (capa) {
    const x = Number(m[4]), y = Number(m[5]), n = Math.pow(2, z);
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
      // La vora s'interpola i es talla a mig camí: neta, sense escales de píxels i sense inventar detall
      const d = cx.getImageData(0, 0, T, T), px = d.data;
      for (let k = 0; k < px.length; k += 4) {
        const r = px[k], g = px[k + 1], b = px[k + 2];
        let col = null;
        if (px[k + 3] >= 110) { if (b > r + 40) { col = r < 100 ? pal.neu : pal.clapes; } else if (r > 150 && g > 120 && b < 140) { col = pal.nuvol; } }
        if (col) { px[k] = col[0]; px[k + 1] = col[1]; px[k + 2] = col[2]; px[k + 3] = col[3]; } else { px[k + 3] = 0; }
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
async function tesselaRelleu(url) {
  const m = url.match(/^dem:\/\/(\d+)\/(\d+)\/(\d+)/), k = m[1] + '/' + m[2] + '/' + m[3];
  let p = cauDem.get(k);
  if (!p) {
    p = pixelsRelleu(Number(m[1]), Number(m[2]), Number(m[3]));
    cauDem.set(k, p); p.catch(() => cauDem.delete(k));
    if (cauDem.size > MAX_CAU) { cauDem.delete(cauDem.keys().next().value); }
  }
  const im = await p;
  return createImageBitmap(im, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
}

self.onmessage = async (e) => {
  const d = e.data;
  if (d.tipus === 'config') { BASE = d.base; DEM = d.dem; idxRel = d.idxRel; return; }
  if (d.tipus === 'capa') { capes[d.clau] = { parts: d.parts, suau: d.suau }; return; }
  if (d.tipus === 'tessel·la') {
    try {
      const bm = d.url.startsWith('dem:') ? await tesselaRelleu(d.url) : await tesselaNeu(d.url);
      self.postMessage({ id: d.id, bm }, [bm]);
    } catch (err) { self.postMessage({ id: d.id, error: String(err && err.message || err) }); }
  }
};
