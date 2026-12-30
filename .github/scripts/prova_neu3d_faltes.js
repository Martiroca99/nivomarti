// El treballador del mapa 3D ha de dir el que no ha pogut baixar (faltaNeu, faltaRelleu, faltaGra): si calla, una muntanya es queda pelada o plana i ningú no ho torna a demanar
const fs = require('fs'), path = require('path'), vm = require('vm'); const F = process.argv[2] || path.join(__dirname, '../../neu3d-tesseles.js');
class ImageData { constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); } }
class OffscreenCanvas { constructor(w, h) { this.width = w; this.height = h; } getContext() { return { canvas: this, drawImage() {}, clearRect() {}, fillRect() {}, putImageData() {}, getImageData: (x, y, w, h) => { const q = new ImageData(w, h); for (let i = 0; i < q.data.length; i += 4) { q.data.set([29, 78, 216, 141], i); } return q; } }; } transferToImageBitmap() { return {}; } }
const treballador = () => { const c = vm.createContext({ self: {}, ImageData, OffscreenCanvas, URL, console: { warn() {}, log() {} }, performance, setTimeout, clearTimeout, setInterval: () => 1, clearInterval() {}, AbortController, createImageBitmap: async () => ({ width: 256, height: 256, close() {} }), fetch: async () => { throw new Error('sense xarxa'); } });
  vm.runInContext(fs.readFileSync(F, 'utf8') + `
    BASE = 'https://x/';
    capes.avui = { parts: [{ url: 'p.png', limits: [[42, 0], [43, 2]] }] };
    neuBona = () => { imatgePeca = async (p) => { p.W = 700; p.H = 700; return {}; }; classesBloc = () => new Uint8Array(BLOC * BLOC).fill(2); imatgeLluny = async () => ({ width: 700, height: 700 }); };
    relleuBo = () => { demImatge = async () => { const q = new ImageData(256, 256); for (let i = 0; i < q.data.length; i += 4) { q.data[i] = 135; q.data[i + 1] = 208; } return q; }; relleuPropi = async () => null; };
    fotoBona = () => { terra = async () => ({ g: new Float32Array(1), w: 1, h: 1 }); };`, c); return c; };
const XY = (z) => { const n = 2 ** z, la = 42.6 * Math.PI / 180; return [z, Math.floor((1.0 + 180) / 360 * n), Math.floor((1 - Math.asinh(Math.tan(la)) / Math.PI) / 2 * n)].join('/'); };
(async () => {
  let mal = 0; const mira = (nom, v) => { if (!v) { mal++; } console.log((v ? 'bé    ' : 'FALLA ') + nom); };
  const neu = async (prep, z) => { const c = treballador(); vm.runInContext(prep, c); return vm.runInContext(`tesselaNeu('neu://avui/real0@180.0,30.0/${XY(z)}', 0)`, c); };
  for (const z of [9, 11, 13]) { mira('z' + z + ': sense la imatge de la neu, faltaNeu', (await neu('relleuBo()', z)).faltaNeu); }
  for (const z of [9, 10, 11, 12, 13]) { const r = await neu('neuBona()', z); mira('z' + z + ': neu sense relleu (sense llum), faltaGra i no faltaNeu', r.faltaGra && !r.faltaNeu); }
  { const r = await vm.runInContext(`tesselaRelleu('dem://${XY(12)}', true).then(() => 'ha dit que sí', () => 'error')`, treballador()); mira('relleu: sense cap font, error', r === 'error'); }
  { const c = treballador(); vm.runInContext('demImatge = async () => Object.assign(new ImageData(256, 256), { pla: true })', c); const r = await vm.runInContext(`tesselaRelleu('dem://${XY(12)}', true)`, c); mira('relleu: amb una part a 0 m, faltaRelleu', r.faltaRelleu === true); }
  { const c = treballador(); vm.runInContext('relleuBo()', c); const r = await vm.runInContext(`tesselaRelleu('dem://${XY(12)}', true)`, c); mira('relleu: amb tot, res no falta', !r.faltaRelleu); }
  console.log(mal + ' problemes'); process.exit(mal ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
