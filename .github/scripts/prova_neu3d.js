// Mapa 3D: el relleu a la vora de les peces i el de 5 m de prop (neu3d-tesseles.js), i la cua de tessel·les (neu3d.js).
//   node .github/scripts/prova_neu3d.js
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const llegeix = (f) => fs.readFileSync(path.join(__dirname, '../..', f), 'utf8');

// ---------- Relleu ----------
// La peça de la vora est és més estreta que les altres: més enllà no hi ha dades i s'han de demanar les d'AWS.
// Abans s'hi repetia la fila següent de la peça i el Canigó sortia amb uns 1.000 m d'altitud
class ImageData { constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); } }
const cx = vm.createContext({ self: {}, ImageData, URL, console });
vm.runInContext(llegeix('neu3d-tesseles.js'), cx);
const FORA = 2784;
cx.demanades = 0;
vm.runInContext(`idxRel = { oest: 0.63, nord: 42.87, pas_lon: 1 / 3600, pas_lat: 1 / 3600, peca: 512, peces: [], nivells: {} };
  // relleu de mentida: cada píxel val 1000 + la columna; les peces de la columna 12 fan 300 píxels d'ample
  pecaRel = (k) => { const a = Number(k.split('_')[1]); if (a > 12) { return Promise.resolve(null); }
    const w = a === 12 ? 300 : 512, alt = new Int16Array(w * 512); for (let q = 0; q < alt.length; q++) { alt[q] = 1000 + (q % w); } return Promise.resolve({ w, h: 512, alt }); };
  awsPixels = async () => { demanades++; const d = new Uint8ClampedArray(256 * 256 * 4), v = ${FORA} + 32768; for (let q = 0; q < d.length; q += 4) { d[q] = v >> 8; d[q + 1] = v & 255; } return d; };`, cx);
const N = 2 ** 12, tx = (lon) => (lon + 180) / 360 * N, ty = (lat) => (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * N;
async function altitud(lat, lon) {
  const X = tx(lon), Y = ty(lat), im = await vm.runInContext(`pixelsRelleu(12, ${Math.floor(X)}, ${Math.floor(Y)})`, cx);
  const q = (Math.floor((Y % 1) * 256) * 256 + Math.floor((X % 1) * 256)) * 4;
  return im.data[q] * 256 + im.data[q + 1] + im.data[q + 2] / 256 - 32768;
}

// ---------- Relleu fi (model de 5 m de l'ICGC) ----------
// Superfície de mentida: puja 10 m per píxel cap a l'est, i les tessel·les de l'ICGC la donen 6 m (0,85 píxels) desplaçada
const X13 = 4118, Y13 = 3022, D = 6 / (40075016.686 * Math.cos(42.6 * Math.PI / 180) / 2 ** 14 / 256);
async function relleuFi() {
  Object.assign(cx, { D, X13 });
  vm.runInContext(`icgcReal = altitudsICGC; pesReal = pesFi; ICGC5 = 'x';
    altitudsICGC = async (x) => { const A = new Float32Array(512 * 512); for (let q = 0; q < A.length; q++) { A[q] = 1000 + 10 * ((x - X13) * 512 + (q % 512) - D); } return A; };
    pesFi = async () => pes;`, cx);
  const fila = async (x, y) => { const d = (await vm.runInContext(`pixelsRelleuFi(${x}, ${y})`, cx)).data, j = 100 * 256; return Array.from({ length: 256 }, (_, i) => d[(j + i) * 4] * 256 + d[(j + i) * 4 + 1] + d[(j + i) * 4 + 2] / 256 - 32768); };
  cx.pes = { P: new Float32Array(65536).fill(1), ple: true };
  const f = [].concat(await fila(2 * X13, 2 * Y13), await fila(2 * X13 + 1, 2 * Y13), await fila(2 * X13 + 2, 2 * Y13));
  [100, 255, 256, 400, 600].forEach((i) => assert(Math.abs(f[i] - (1000 + 10 * i)) < 0.1, 'el relleu de 5 m ha de quedar al seu lloc (columna ' + i + ')'));
  for (let i = 1; i < f.length; i++) { assert(Math.abs(f[i] - f[i - 1] - 10) < 1, 'graó entre peces a la columna ' + i); }
  // A la frontera, barreja segons el pes; amb pes 0, el relleu de fora tal com és
  cx.pes = { P: Float32Array.from({ length: 65536 }, (_, q) => (q % 256) / 255), ple: false };
  const v = await fila(2 * X13, 2 * Y13), g = await (async () => { const d = (await vm.runInContext(`pixelsRelleu(14, ${2 * X13}, ${2 * Y13})`, cx)).data, j = 100 * 256; return [0, 128, 255].map((i) => d[(j + i) * 4] * 256 + d[(j + i) * 4 + 1] + d[(j + i) * 4 + 2] / 256 - 32768); })();
  assert(Math.abs(v[0] - g[0]) < 0.02 && Math.abs(v[255] - 3550) < 0.1);
  assert(Math.abs(v[128] - (2280 * 128 / 255 + g[1] * 127 / 255)) < 0.1, 'a mitja frontera, la barreja dels dos');
  // Si l'ICGC no respon: el de 30 m, i no es desa, perquè es pugui tornar a provar. Al cap de tres errors, ja no s'hi insisteix
  cx.fetch = async () => { cx.crides = (cx.crides || 0) + 1; throw new Error('cau'); }; Object.assign(cx, { AbortController, setTimeout, clearTimeout });
  vm.runInContext('altitudsICGC = icgcReal;', cx);
  for (let k = 0; k < 5; k++) {
    const im = await vm.runInContext(`demImatge(14, ${2 * X13}, ${2 * Y13})`, cx); await new Promise((ok) => setImmediate(ok));
    assert(im.data[0] * 256 + im.data[1] - 32768 >= 1000); assert.strictEqual(vm.runInContext(`cauDem.has('14/${2 * X13}/${2 * Y13}')`, cx), k >= 3);
  }
  assert.strictEqual(cx.crides, 3);
  // On arriba: el fitxer hi és i lliga amb l'índex. Sense l'ICGC engegat (vídeo, estalvi de dades) res no canvia
  const idx = JSON.parse(llegeix('dades/relleu/index.json')).icgc; assert(idx && idx.z === 14 && fs.existsSync(path.join(__dirname, '../../dades/relleu/icgc.webp')));
  // Els càlculs no el fan servir mai: perfil() llegeix les peces del GLO-30
  const w = llegeix('neu3d-tesseles.js'), perf = w.slice(w.indexOf('async function perfil('), w.indexOf('self.onmessage'));
  assert(perf.length > 200 && /pecaRel/.test(perf + w.slice(w.indexOf("// ---------- Perfil d'una ruta"))) && !/demImatge|pixelsRelleu|relleuFi|altitudsICGC/.test(perf), 'el perfil de les rutes ha de sortir del GLO-30');
  // neu3d.js canvia deltaZoom, un camp intern de MapLibre: si una versió nova el treu, s'ha de veure aquí
  assert(/_getSourceZoom\(\w+,\w+\)\{let \w+=Math\.min\(\w+\.overscaledZ-this\.deltaZoom,\w+\.maxzoom\)/.test(llegeix('vendor/maplibre/maplibre-gl.mjs')), 'MapLibre ja no llegeix deltaZoom: repassa mallaFina() a neu3d.js');
}

// ---------- Cua ----------
const s = llegeix('neu3d.js'), ini = s.indexOf('const NUCLIS = '), fi = s.indexOf('const demanaPerfil = ');
assert(ini > 0 && fi > ini, 'no trobo la cua de tessel·les a neu3d.js');
const obrers = [];
class Worker { constructor() { this.rebuts = []; obrers.push(this); } postMessage(m) { this.rebuts.push(m); } }
const q3 = vm.createContext({ Worker, URL, DOMException, Map, Array, Promise, navigator: { hardwareConcurrency: 8 }, MOBIL: false });
vm.runInContext(s.slice(ini, fi).replace('import.meta.url', '"http://x/"') + '\nglobalThis.demana = demanaTessela;', q3);

(async () => {
  assert(Math.abs(await altitud(42.519, 2.4564) - FORA) < 1, 'el Canigó (fora de les peces) ha de sortir de les Terrain Tiles');
  const dins = await altitud(42.4262, 2.2329), col = (2.2329 - 0.63) * 3600;
  assert(Math.abs(dins - (1000 + (col % 512))) < 2, 'dins de les peces, l\'altitud ha de ser la de la peça');

  await relleuFi();

  assert.strictEqual(obrers.length, 3);
  const res = [], demana = (u) => { const a = new AbortController(); q3.demana({ url: u }, a).then((r) => res.push([u, r.data]), (e) => res.push([u, e.name])); return a; };
  const urls = Array.from({ length: 12 }, (_, i) => 'neu://avui/real0/10/' + i + '/0'), ctl = urls.map(demana);
  const W = obrers[0]; assert.strictEqual(W.rebuts.length, 8);                 // de lluny, tot al primer; la resta fa cua
  ctl[8].abort(); ctl[0].abort(); demana('dem://10/50/0');
  const respon = (i) => W.onmessage({ data: { id: W.rebuts[i].id, bm: 'ok' } });
  respon(0); assert.strictEqual(W.rebuts[8].url, 'dem://10/50/0');            // el relleu passa davant
  respon(1); assert.strictEqual(W.rebuts[9].url, urls[9]);                    // l'anul·lada no s'arriba a calcular
  for (let i = 2; i < W.rebuts.length; i++) { respon(i); }
  await new Promise((ok) => setImmediate(ok));
  assert.strictEqual(res.length, 13);                                          // totes tenen resposta, un sol cop
  assert.deepStrictEqual(res.filter((r) => r[1] === 'AbortError').map((r) => r[0]).sort(), [urls[0], urls[8]].sort());
  // De prop: la neu i el relleu del mateix lloc, al mateix treballador
  obrers.forEach((o) => { o.rebuts.length = 0; });
  demana('dem://13/4131/3021'); demana('neu://avui/real0@1,2/14/8262/6043'); demana('neu://avui/real0/13/4131/3021');
  assert.deepStrictEqual(obrers.map((o) => o.rebuts.length).sort(), [0, 0, 3]);
  // ---------- La cortina (neu3d-compara.js) i la fitxa del punt (neu3d-punt.js) ----------
  // La cortina s'agafa a peces internes de MapLibre: si una versió nova les canvia, s'ha de saber aquí i no al mapa
  const lib = llegeix('vendor/maplibre/maplibre-gl.mjs');
  for (const x of ['.renderToTexture=new ', '_renderableTiles', '_stacks.length-1', '_prevRenderedToTexture', 'prepareForRender(', '.bindFramebuffer.set(null)']) {
    assert(lib.includes(x), 'MapLibre ja no té «' + x + '»: la cortina del mapa 3D (posaRetall, neu3d-compara.js) s\'ha de revisar');
  }
  const modul = (f, noms) => vm.runInNewContext(llegeix(f).replace(/^export /gm, '') + '\n({ ' + noms + ' })', { console });
  const { posaRetall } = modul('neu3d-compara.js', 'posaRetall');
  {
    const fets = [], gl = { SCISSOR_TEST: 1, actiu: false, enable() { gl.actiu = true; }, disable() { gl.actiu = false; }, scissor(...a) { gl.caixa = a; } };
    // Com MapLibre: cada pila de capes planes es dibuixa quan arriba una capa que no ho és
    class Rtt {
      prepareForRender() { this._stacks = []; this._prevRenderedToTexture = false; this._renderableTiles = ['p']; }
      renderLayer(plana) {
        if (plana) { if (!this._prevRenderedToTexture) { this._stacks.push([]); } this._prevRenderedToTexture = true; return true; }
        if (this._prevRenderedToTexture) {
          this._prevRenderedToTexture = false; p.context.bindFramebuffer.set('textura'); assert(!gl.actiu, 'la textura del relleu no s\'ha de retallar');
          p.context.bindFramebuffer.set(null); fets.push([this._stacks.length - 1, this._renderableTiles.length, gl.actiu && gl.caixa.join()]);
        }
        return false;
      }
    }
    class Fb { set(v) { this.v = v; } }
    class Pintor { render() { const r = this.renderToTexture; r.prepareForRender(); [1, 1, 0, 1, 1, 0, 0].forEach((q) => r.renderLayer(q)); } }
    const p = new Pintor(); Object.assign(p, { width: 1000, height: 600, context: { gl, bindFramebuffer: new Fb() }, renderToTexture: new Rtt() });
    const retall = { p: 0.3, nomes: false }, treu = posaRetall({ painter: p }, retall), passa = () => { fets.length = 0; p.render(); assert(!gl.actiu, 'el retall no pot quedar engegat'); return JSON.stringify(fets); };
    assert(passa() === '[[0,1,"300,0,700,600"],[1,1,"0,0,300,600"]]', 'la data de la dreta va a la dreta de la línia i la de l\'esquerra, a l\'esquerra: ' + JSON.stringify(fets));
    p.renderToTexture = new Rtt();   // MapLibre en fa un de nou quan s'exagera el relleu
    assert(passa().includes('"0,0,300,600"'), 'la cortina ha de seguir quan canvia el relleu');
    retall.nomes = true;
    assert(passa() === '[[0,1,false],[1,0,false]]', 'en mode lleuger, mentre et mous només es dibuixa la dreta: ' + JSON.stringify(fets));
    treu(); retall.nomes = false;
    assert(passa() === '[[0,1,false],[1,1,false]]' && !Object.keys(p).includes('render'), 'en tancar la comparació, MapLibre ha de quedar com era');
    assert(posaRetall({ painter: {} }, retall) === null, 'sense les peces de MapLibre, no hi ha cortina');
  }
  {
    const { filaGruix, peuAllaus } = modul('neu3d-punt.js', 'filaGruix, peuAllaus');
    for (const LANG of ['ca', 'es', 'en']) {
      const c = { LANG, nfL: String, dataL: () => '15 des.' }, f = (v) => filaGruix(v, c).val + '|' + filaGruix(v, c).nota;
      const v = { g: 33, vist: 1, nou: false, p10: 10, p90: 75, alt: 2300 };
      assert(/35\u00a0cm/.test(f(v)) && /10 .* 75\u00a0cm/.test(f(v)), LANG + ': el gruix porta sempre el marge');
      assert(!/undefined|\{|\.\./.test(f(v) + f({ ...v, nou: true, data: 'x' }) + f({ ...v, g: 0 }) + f('no') + f('falla') + f('pendent') + peuAllaus(c, '', true)), LANG + ': falta un text');
      assert(/BETA/.test(filaGruix(v, c).nom), LANG + ': el gruix és una estimació i ho ha de dir');
      assert(peuAllaus(c).includes('bpa.icgc.cat') && peuAllaus(c).includes('Geoindex-Allaus'), LANG + ': les allaus remeten a l\'ICGC');
      assert(peuAllaus(c, '<a href="https://www.meteo.ad/estatneu">x</a>').includes('meteo.ad') && !peuAllaus(c, 'x').includes('bpa.icgc.cat'), LANG + ': una altra regió porta la seva font');
    }
    const v = /punt\.js\?v=\d+/.exec(llegeix('neu3d-punt.js'))[0];
    assert(llegeix('index.html').includes("'" + v + "'"), 'neu3d-punt.js ha de baixar el mateix ' + v + ' que la portada');
  }
  console.log('Mapa 3D, relleu i cua de tessel·les: correcte');
})().catch((e) => { console.error(e); process.exit(1); });
