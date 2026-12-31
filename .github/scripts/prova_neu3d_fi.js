// Mapa 3D: el relleu fi, la neu per blocs, la càrrega directa del relleu i la neu, la malla de cada tros, els noms de lloc i el cercador.
//   node .github/scripts/prova_neu3d_fi.js
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const llegeix = (f) => fs.readFileSync(path.join(__dirname, '../..', f), 'utf8'), J = (f) => JSON.parse(llegeix(f));
class ImageData { constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); } }
const n3 = llegeix('neu3d.js'), tros = (a, b) => { const i = n3.indexOf(a), j = n3.indexOf(b, i); assert(i >= 0 && j > i, 'no trobo «' + a + '» a neu3d.js'); return n3.slice(i, j); };
const quiet = () => new Promise((ok) => setImmediate(ok));
const treballador = (mes) => { const c = vm.createContext({ self: {}, ImageData, URL, console, setTimeout, clearTimeout, ...mes }); vm.runInContext(llegeix('neu3d-tesseles.js'), c); return c; };
const Altituds = vm.runInNewContext(tros('class Altituds {', '// I el relleu, un sol cop') + '\nAltituds', { Uint8Array });

async function relleuFi() {
  // Un pla inclinat: l'altitud només depèn del lloc. A tots els zooms i a banda i banda de les vores ha de donar el mateix, sense graons ni desplaçaments
  const cx = treballador(); cx.pla = (x, y) => 1500 + 0.2 * (x - 4247000) + 0.1 * (y - 3100000);   // x, y: píxels de 512 per peça de zoom 13
  vm.runInContext(`propiBo = relleuPropi; relleuPropi = async (z, x, y) => { const k = 2 ** (13 - z), H = new Float32Array(T_FI * T_FI);
    for (let j = 0, q = 0; j < T_FI; j++) { for (let i = 0; i < T_FI; i++, q++) { H[q] = pla((x * T_FI + i + 0.5) * k, (y * T_FI + j + 0.5) * k); } } return { H, P: null }; };`, cx);
  const X = 8295, Y = 6055, T = 256;   // la peça de zoom 13
  for (const [z, x, y] of [[4, X >> 9, Y >> 9], [8, X >> 5, Y >> 5], [11, X >> 2, Y >> 2], [12, X >> 1, Y >> 1], [13, X, Y], [13, X + 1, Y], [14, 2 * X, 2 * Y], [14, 2 * X + 1, 2 * Y + 1], [14, 2 * X + 2, 2 * Y]]) {
    const { H } = await vm.runInContext(`alturesFines(${z}, ${x}, ${y})`, cx), k = 2 ** (14 - z); let pitjor = 0;
    for (let j = 0; j < T; j += 15) { for (let i = 0; i < T; i += 15) { pitjor = Math.max(pitjor, Math.abs(H[j * T + i] - cx.pla((x * T + i + 0.5) * k, (y * T + j + 0.5) * k))); } }
    assert(pitjor < 0.3 * Math.max(1, k / 64), 'zoom ' + z + ': el relleu fi es desplaça ' + pitjor.toFixed(2) + ' m');
  }
  // Les peces de 512 (dem://g/…) per a l'ordinador: les quatre del zoom següent juntes, amb els dos píxels de vora
  const { bm, faltaRelleu } = await vm.runInContext(`tesselaRelleu('dem://g/12/${X >> 1}/${Y >> 1}', true)`, cx), D = new Altituds(bm); assert(!faltaRelleu && D.dim === 512 && bm.cru.length === 516 * 516);
  const val = (i, j) => cx.pla(((X >> 1) * 512 + i + 0.5) * 2, ((Y >> 1) * 512 + j + 0.5) * 2);
  [[0, 0], [255, 256], [256, 255], [511, 511], [40, 300]].forEach(([i, j]) => assert(Math.abs(D.get(i, j) - val(i, j)) < 0.01, 'altitud al píxel ' + [i, j]));
  assert(Math.abs(D.sampleBilinear(100.5, 200.25) - val(100.5, 200.25)) < 0.02, 'interpolació'); [[-2, 7, 0, 7], [5, -1, 5, 0], [5, -2, 5, 0], [5, 512, 5, 511], [512, 513, 511, 511]].forEach(([i, j, a, b]) => assert.strictEqual(D.get(i, j), D.get(a, b), 'la vora, al píxel ' + [i, j]));
  assert(Math.abs(D.min - val(0, 0)) < 0.01 && Math.abs(D.max - val(511, 511)) < 0.01, 'la més baixa i la més alta');
  const vei = new Altituds((await vm.runInContext(`tesselaRelleu('dem://g/12/${(X >> 1) + 1}/${Y >> 1}', true)`, cx)).bm); D.backfillBorder(vei, 1, 0);
  assert(Math.abs(D.get(512, 100) - val(512, 100)) < 0.01 && Math.abs(D.get(513, 100) - val(513, 100)) < 0.01, 'la vora ha de ser la del veí: si no, hi ha un esglaó entre peces');
  assert.strictEqual(D.getPixels().data.length, 516 * 516 * 4); assert.deepStrictEqual([...D.getUnpackVector()], [256, 1, 1 / 256, 32768]);

  // Cap a on no n'hi ha, passa al de 30 m a poc a poc
  vm.runInContext(`relleuPropi = async (z) => (z === 13 ? { H: new Float32Array(T_FI * T_FI).fill(2000), P: Float32Array.from({ length: T_FI * T_FI }, (_, q) => Math.min(1, (q % T_FI) / 200)) } : null);
    idxRel = null; awsPixels = async () => { const d = new Uint8ClampedArray(256 * 256 * 4), v = 1800 + 32768; for (let q = 0; q < d.length; q += 4) { d[q] = v >> 8; d[q + 1] = v & 255; } return d; };`, cx);
  const im = await vm.runInContext(`pixelsRelleu(14, ${2 * X}, ${2 * Y})`, cx), alt = (i) => im.data[i * 4] * 256 + im.data[i * 4 + 1] + im.data[i * 4 + 2] / 256 - 32768;
  assert(alt(0) < 1802 && Math.abs(alt(100) - 1900) < 3 && alt(230) > 1998, 'el pas del relleu fi al de 30 m: ' + [alt(0), alt(100), alt(230)]);

  // Un tall de cobertura no fa perdre el relleu fi per a tota la visita: passava després de quatre errors
  vm.runInContext(`BASE = 'https://x/'; relleuPropi = propiBo; idxPropi = null; ok = false; cops = 0; baixa = async (u) => { cops++; if (!ok) { throw new Error('sense xarxa'); } return { text: async () => '{"peces":{"13":{"6055":[[8295,8295]]}}}' }; };`, cx);
  for (let k = 0; k < 7; k++) { assert.strictEqual((await vm.runInContext('relleuPropi(13, 8295, 6055)', cx)).falta, true); }
  vm.runInContext('ok = true', cx); assert.strictEqual(await vm.runInContext('relleuPropi(13, 8296, 6055)', cx), null, 'amb la llista, on no n\'hi ha no en falta');
  const abans = cx.cops; for (let k = 0; k < 7; k++) { assert.strictEqual((await vm.runInContext('relleuPropi(13, 8295, 6055)', cx)).falta, true); } assert(cx.cops >= abans + 7, 'una peça que falla s\'ha de tornar a demanar');
}

async function neuPerBlocs() {
  // Les classes de la neu es calculen per blocs, només els que calen: han de ser les mateixes que classificant tota la imatge, i cada bloc un sol cop
  const cx = treballador(); cx.classeDe = (x, y) => (x >= 700 || y >= 610 ? 0 : (x * 7 + y * 13 + ((x * y) >> 5)) % 3); cx.fets = 0; cx.oberta = 0;
  vm.runInContext(`imatgePeca = async (p) => { oberta++; p.W = 700; p.H = 610; return {}; };
    classesBloc = (im, x, y) => { fets++; return Uint8Array.from({ length: BLOC * BLOC }, (_, q) => classeDe(x + q % BLOC, y + Math.floor(q / BLOC))); };`, cx);
  for (const [x0, x1, y0, y1] of [[0, 700, 0, 610], [250, 262, 255, 257], [511, 513, 0, 610], [690, 700, 600, 610], [0, 1, 0, 1]]) {
    const r = await vm.runInContext(`classesPeca('p.png', () => [${x0}, ${x1}, ${y0}, ${y1}])`, cx); assert(r.W === 700 && r.H === 610 && r.K.length === (x1 - x0) * (y1 - y0));
    for (let y = y0, q = 0; y < y1; y++) { for (let x = x0; x < x1; x++, q++) { if (r.K[q] !== cx.classeDe(x, y)) { assert.fail('la classe canvia al píxel ' + [x, y]); } } }
  }
  assert.strictEqual(cx.fets, 9, 'cada bloc es classifica un sol cop'); assert(cx.oberta < 3, 'amb els blocs fets, la imatge no es torna a obrir');
  assert.strictEqual((await vm.runInContext("classesPeca('p.png', () => [5, 5, 0, 10])", cx)).K, undefined, 'fora de la peça no hi ha res a mirar');
}

async function carregaDirecta() {
  // El relleu el fan servir el terreny i l'ombrejat: es demana un sol cop, i quan una capa es torna a ensenyar no es refà
  const demanades = []; class Dem {} class Ras { loadTile() { return 'mapa'; } unloadTile() { return 'treta'; } }
  const cx = vm.createContext({ ml: { RasterDEMTileSource: Dem, RasterTileSource: Ras }, AbortController, DOMException, Promise, Map, Object, Uint8Array, tesselaNeuAra: async (p) => { demanades.push(p.url); return { data: { width: 512, close() {} } }; },
    demanaTessela: (p, c) => new Promise((ok, ko) => { demanades.push(p.url); c.signal.addEventListener('abort', () => ko(new Error('anul·lada'))); cx.respon = () => ok({ data: { cru: new Uint32Array(36), dim: 2, min: 0, max: 1 }, falta: cx.falta }); }) });
  vm.runInContext(tros('async function carregaPeca(', '// Foto de fons pròpia'), cx);
  const id = (z, x, y) => ({ canonical: { z, x, y }, overscaledZ: z, wrap: 0, key: z + '/' + x + '/' + y, constructor: class { constructor(o, w, zz, a, b) { this.key = zz + '/' + a + '/' + b; } } });
  const gestor = () => ({ _inViewTiles: { t: {}, getTileById(k) { return this.t[k]; } }, _outOfViewCache: { getByKey() {} } }), G = { dem: gestor(), demo: gestor() }, map = { style: { tileManagers: G } };
  const fonts = Object.keys(G).map((k) => { const f = Object.assign(new Dem(), { type: 'raster-dem', map, tiles: ['dem://g/{z}/{x}/{y}'] }); G[k]._source = f; return f; });
  const peca = (k, ...q) => { const p = { state: 'loading', tileID: id(...q) }; G[k]._inViewTiles.t[p.tileID.key] = p; return p; };
  const a = peca('dem', 12, 5, 6), b = peca('demo', 12, 5, 6), l = [fonts[0].loadTile(a), fonts[1].loadTile(b)]; await quiet(); assert.deepStrictEqual(demanades, ['dem://g/12/5/6'], 'les dues fonts comparteixen la petició'); cx.respon(); await Promise.all(l);
  assert(a.dem && a.dem === b.dem && a.state === 'loaded' && Object.keys(a.neighboringTiles).length === 8 && a.needsTerrainPrepare);
  a.state = 'reloading'; assert.strictEqual((await fonts[0].loadTile(a)).unmodified, true); assert(a.state === 'loaded' && demanades.length === 1, 'en tornar a ensenyar la capa, el relleu que ja hi és no es demana');
  const c = peca('dem', 12, 5, 7); peca('demo', 12, 5, 7).dem = a.dem; await fonts[0].loadTile(c); assert(c.dem === a.dem && demanades.length === 1, 'si ja la té l\'altra font, no es demana');
  // Amb una baixada fallida és provisional: aquesta sí que es torna a demanar
  cx.falta = true; const d = peca('dem', 12, 9, 9), e = fonts[0].loadTile(d); await quiet(); cx.respon(); await e; assert(d.dem.provisional); d.state = 'reloading'; cx.falta = false; const f = fonts[0].loadTile(d); await quiet(); assert.strictEqual(demanades.length, 3); cx.respon(); await f; assert(!d.dem.provisional);
  // Una petició que ja no fa falta no deixa sense relleu l'altra font que també l'espera
  const g = peca('dem', 12, 1, 1), h = peca('demo', 12, 1, 1), lg = fonts[0].loadTile(g), lh = fonts[1].loadTile(h); await quiet(); g.aborted = true; g.abortController.abort(); await lg; assert.strictEqual(g.state, 'unloaded'); cx.respon(); await lh; assert(h.dem && h.state === 'loaded');
  // La neu arriba tard i la peça ja n'ha demanat una altra: la vella no s'hi pinta
  const pintades = [], textura = class { constructor(x, dada) { pintades.push(dada.dia); } update(dada) { pintades.push(dada.dia); } bind() {} }, neu = Object.assign(new Ras(), { map: { terrain: { _emptyDemTexture: new textura(0, {}) }, painter: { context: { gl: {} }, getTileTexture: () => null } }, tiles: ['neu://avui/{z}/{x}/{y}'] });
  pintades.length = 0; const surt = []; cx.tesselaNeuAra = () => new Promise((ok) => surt.push(ok)); const p = { state: 'loading', tileID: id(13, 1, 2) }, v = neu.loadTile(p), n = neu.loadTile(p); surt[1]({ data: { width: 512, dia: 'nou', close() {} } }); await n; surt[0]({ data: { width: 512, dia: 'vell', close() {} } });
  assert.strictEqual((await v).unmodified, true); assert.deepStrictEqual(pintades, ['nou'], 'mana l\'última petició'); assert.strictEqual(p.state, 'loaded');
  assert.strictEqual(Object.assign(new Ras(), { map: { terrain: null }, tiles: ['neu://x'] }).loadTile({}), 'mapa'); assert.strictEqual(Object.assign(new Ras(), neu, { tiles: ['https://foto'] }).loadTile({}), 'mapa', 'la foto continua per la cua de MapLibre');
}

function malla() {
  // De prop, triangles petits; de lluny, grossos. Mai més de 240 quadres per costat: l'índex de MapLibre és de 16 bits
  const lloc = { x: 0.502, y: 0.366 }, M = 512 * 2 ** 14, cx = vm.createContext({ Math, Object, ritme: { quadre: 1 }, ml: { MercatorCoordinate: { fromLngLat: () => lloc } },
    mapa: { getZoom: () => 14, getPitch: () => 66, getBearing: () => 0, getCenter: () => lloc, getPixelRatio: () => 1, getVerticalFieldOfView: () => 36.87, getCanvas: () => ({ height: 800 }), triggerRepaint() {}, terrain: null } });
  vm.runInContext(tros('const malla = {', '// El que cal retocar de MapLibre és intern'), cx);
  const px = (z, x, y) => vm.runInContext(`costatPx({ z: ${z}, x: ${x}, y: ${y} })`, cx), peu = (z) => [z, Math.floor(lloc.x * 2 ** z), Math.floor((lloc.y + Math.sin(66 * Math.PI / 180) * 1200 / M) * 2 ** z)];
  const [z, x, y] = peu(14); assert(px(z, x, y) > px(z, x, y - 4) && px(z, x, y - 4) > px(z, x, y - 20), 'com més lluny, més petit'); assert(Math.abs(px(13, x >> 1, y >> 1) / px(14, x, y) - 2) < 0.4, 'el doble de costat, el doble de píxels');
  const destruits = [], fetes = [], T = cx.mapa.terrain = { meshSize: 128, _meshCache: {}, getTerrainMesh(id) { fetes.push(this.meshSize); return this._meshCache[id.k] = { destroy: () => destruits.push(id.k) }; }, destroy() { Object.values(this._meshCache).forEach((m) => m.destroy()); } };
  vm.runInContext('mallaPerTros(); malla.quadre = 1; malla.max = 999;', cx); T.getTerrainMesh({ k: 'prop', canonical: { z, x, y } }); T.getTerrainMesh({ k: 'lluny', canonical: { z, x, y: y - 60 } });
  assert(fetes[0] > fetes[1] && Math.max(...fetes) <= 240 && 241 * 241 + 4 * 241 < 65536, 'malles: ' + fetes); T.destroy(); assert.deepStrictEqual(destruits.sort(), ['lluny', 'prop'], 'en treure el terreny es deixen anar totes les malles');
}

function noms() {
  const { llocs } = J('dades/llocs-3d.json'), vist = new Map(), km = (a, b) => Math.hypot((a[1] - b[1]) * 110.6, (a[2] - b[2]) * 81.9); assert(llocs.length > 6000);
  llocs.forEach((l) => {
    assert(l[0] && l[0] === l[0].trim() && isFinite(l[1]) && isFinite(l[2]) && l[1] > 42 && l[1] < 43.2 && l[2] > -1.2 && l[2] < 3.3 && 'pecvl'.includes(l[3]) && l[4] >= 1 && l[4] <= 4, 'lloc mal format: ' + JSON.stringify(l));
    assert(!/\(|abandonad|deshabitad| ou |undefined/.test(l[0]) && l[0] !== l[0].toUpperCase(), 'nom sense netejar: ' + l[0]);
    const k = l[3] + l[0].toLowerCase(), q = vist.get(k) || []; q.forEach((v) => { if (l[3] !== 'l' && l[4] < 4 && v[4] < 4 && km(l, v) < 1.2) { assert.fail('surt dos cops: ' + l[0]); } }); q.push(l); vist.set(k, q);
  });
  // El cercador, amb les dades de veritat
  const cx = vm.createContext({ matchMedia: () => ({}), document: { getElementById() {} }, window: {} }), { busca, apunta, coordenades } = vm.runInContext(llegeix('neu3d-escena.js').replace(/^export /gm, '') + '\n({ busca, apunta, coordenades })', cx), l = [], posa = (x) => l.push(apunta(x));
  J('dades/cims.json').cims.concat(J('dades/cims_regions.json').cims).forEach((c) => c[0] && posa({ nom: c[0], mena: 'cim', pes: (c[3] || 0) / 300 })); J('dades/refugis.json').refugis.forEach((r) => posa({ nom: r[0], mena: 'refugi', pes: 16 }));
  const PES = { p: [24, 13, 7, 3], e: [16, 10, 6, 3], c: [16, 9, 5, 2], v: [19, 11, 8, 5], l: [4, 4, 4, 4] }; llocs.forEach((x) => posa({ nom: x[0], alies: [x[5], ...(x[6] || [])].filter(Boolean), mena: x[3], pes: PES[x[3]][x[4] - 1] }));
  [['pica destats', "Pica d'Estats"], ['montperdut', 'Mont Perdut'], ['mont perdut', 'Mont Perdut'], ['PEDRAFORCA', 'Pedraforca'], ['amitges', 'Amitges'], ['vielha', 'Vielha'], ['benasque', 'Benasc'], ['sant maurici', 'Estany de Sant Maurici'], ['ordesa', "Vall d'Ordesa"], ['bonaigua', 'Port de la Bonaigua'],
    ['bonaiga', 'Bonaigua'], ['pèira-sorda', 'Col de Peyresourde'], ["lac d'oo", "Lac d'Oô"], ['aneto', 'Aneto'], ['vall de nuria', 'Vall de Núria'], ['tourmalet', 'Tourmalet']].forEach(([q, nom]) => { const r = busca(l, q)[0]; assert(r && r.nom.includes(nom), 'buscant «' + q + '» surt ' + (r && r.nom)); });
  assert.strictEqual(busca(l, 'zzzz').length, 0); assert.strictEqual(busca(l, 'de la').length, 0); assert.strictEqual(busca(l, 'coll', 5).length, 5);
  const punt = (s) => { const c = coordenades(s); return c && [c.lat, c.lon].join(); }; assert.deepStrictEqual(['42,6311 0,6567', '42.6311, 0.6567', '42.6311 N 0.05 W', 'aneto', '42'].map(punt), ['42.6311,0.6567', '42.6311,0.6567', '42.6311,-0.05', null, null]);
}

async function retalls() {
  // Si el tros que es demana d'un ImageBitmap surt de la imatge, la norma diu de retallar-lo i el Safari no en dibuixa res: la foto que tenyeix la neu hi quedava
  // negra i, de lluny, hi faltava la neu de les peces que cavalquen la vora d'una imatge. Tot s'ha de demanar ja retallat, sense moure res de lloc
  const fets = [], f32 = Math.fround;
  class OffscreenCanvas {
    constructor(w, h) { this.width = w; this.height = h; }
    getContext(tipus, o) { this.memoria = this.memoria === undefined ? !!(o && o.willReadFrequently) : this.memoria; return { canvas: this, clearRect() {}, putImageData() {}, getImageData: (x, y, w, h) => { const q = new ImageData(w, h); q.data.fill(255); return q; }, drawImage: (f, ...a) => { if (a.length === 8) { fets.push([f, ...a]); } } }; }
    // Un llenç de la targeta gràfica es reaprofita abans que el mapa se n'hagi copiat la peça: al WebKit, 62 de 106 peces de foto fina ensenyaven un altre lloc
    transferToImageBitmap() { enviades++; assert(this.memoria, 'una peça surt cap al mapa en un llenç de la targeta gràfica: li falta willReadFrequently'); return {}; }
  }
  let enviades = 0; const cx = treballador({ OffscreenCanvas, performance, setInterval: () => 1, clearInterval() {}, AbortController }), imatge = (w, h) => ({ width: w, height: h, close() {} });
  // porta(u, eix): on va a parar el punt u de la imatge, a cada eix, en una peça de T píxels
  const comprova = (nom, n, T, porta) => {
    assert.strictEqual(fets.length, n, nom + ': ' + fets.length + ' trossos dibuixats');
    fets.splice(0).forEach(([f, sx, sy, sw, sh, dx, dy, dw, dh]) => {
      assert(sx >= 0 && sy >= 0 && sw > 0 && sh > 0 && f32(f32(sx) + f32(sw)) <= f.width && f32(f32(sy) + f32(sh)) <= f.height, nom + ': el tros surt de la imatge i el Safari no dibuixaria res: ' + [sx, sy, sw, sh]);
      [[sx, sw, dx, dw, f.width], [sy, sh, dy, dh, f.height]].forEach(([s, w, d, l, m], eix) => {
        assert(Math.abs(d - porta(s, eix)) < 0.2 && Math.abs(d + l - porta(s + w, eix)) < 0.2, nom + ': la imatge es mou de lloc');
        assert(d < Math.max(0, porta(0, eix)) + 0.1 && d + l > Math.min(T, porta(m, eix)) - 0.1, nom + ': en queda un tros sense pintar');
      });
    });
  };
  Object.assign(cx, { imatge, foto: imatge(256, 256) });
  vm.runInContext(`fotoPropia = async () => foto; ortoNeta = async () => foto; TONS = [0, 1, 2].map(() => new Uint8Array(256).fill(90));
    llistaArbres = Promise.resolve({ 9: ['259/189'], 11: ['1036/756'] }); pecesArbres.set('9/259/189', Promise.resolve(foto)); pecesArbres.set('11/1036/756', Promise.resolve(foto));`, cx);
  for (const z of [9, 11, 12, 13, 14, 16]) {
    for (const v of [0, 1, 2, 3]) {   // les quatre cantonades de la imatge: hi surt el marge per a cada banda
      const lloc = (m, X, Y) => { const k = Math.max(0, z - m), q = 2 ** k; return { k, x: X * q + (v & 1 ? q - 1 : 0), y: Y * q + (v >> 1 ? q - 1 : 0), e: q, d: [v & 1 ? q - 1 : 0, v >> 1 ? q - 1 : 0] }; };
      if (z <= 11) { const l = lloc(z === 9 ? 9 : 11, z === 9 ? 259 : 1036, z === 9 ? 189 : 756); await vm.runInContext(`posaPropia(llenc(256), ${z}, ${l.x}, ${l.y}, 256)`, cx); comprova('foto pròpia z' + z, 3, 256, (u) => u); }
      if (z >= 12) {
        const l = lloc(12, 2072, 1512); await vm.runInContext(`posaNeta(llenc(256), ${z}, ${l.x}, ${l.y}, 256)`, cx); comprova('foto del 2023 z' + z, 1, 256, (u, eix) => u * l.e - 256 * l.d[eix]);
      }
      const a = lloc(z >= 11 ? 11 : 9, z >= 11 ? 1036 : 259, z >= 11 ? 756 : 189); await vm.runInContext(`arbres(${z}, ${a.x}, ${a.y}, 512)`, cx); comprova('arbres z' + z, 1, 512, (u, eix) => 2 * u * a.e - 512 * a.d[eix]);
    }
  }
  // La neu de lluny: una peça a cavall de la vora de la imatge, per cada banda
  cx.lluny = imatge(700, 610); const n = 2 ** 9, lon = (x) => x / n * 360 - 180, lat = (y) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) * 180 / Math.PI, X = 257, Y = 189;
  vm.runInContext('imatgeLluny = async () => lluny; llumNeu = async () => null; textura = async () => null;', cx);
  for (const [x0, x1, y0, y1] of [[0.4, 1.7, 0.3, 1.2], [-0.6, 0.5, -0.8, 0.7], [0.2, 0.8, 0.1, 0.9], [-1, 2, -1, 2]]) {
    cx.l = [[lat(Y + y1), lon(X + x0)], [lat(Y + y0), lon(X + x1)]]; vm.runInContext("capes.avui = { parts: [{ url: 'p.png', limits: l }] };", cx);
    await vm.runInContext(`tesselaNeu('neu://avui/real0@180.0,30.0/9/${X}/${Y}', 0)`, cx); comprova('neu de lluny', 1, 512, (u, eix) => 512 * (eix ? y0 + u / 610 * (y1 - y0) : x0 + u / 700 * (x1 - x0)));
  }
  // La foto fina, tal com la demanen al Safari el mapa 3D (premul, de premulCal) i el de la portada (memoria, foto-neta.js)
  assert(llegeix('foto-neta.js').includes("tipus: 'config', base: document.baseURI, memoria: true"), 'el mapa de la portada ha de demanar les peces en un llenç de memòria');
  const neus = enviades; vm.runInContext('dadesFina = async () => new ImageData(256, 256)', cx);
  for (const mes of [{ premul: true }, { memoria: true }]) { await cx.self.onmessage({ data: { tipus: 'config', base: 'https://x/', ...mes } }); await vm.runInContext("tesselaFina('fina://16/33036/24186')", cx); }
  assert(neus === 4 && enviades === 6, 'les peces de neu i de foto han de sortir per aquí');
}

// On el satèl·lit diu «neu a clapes», el 3D hi pinta taques i no un vel del mateix gris a tot arreu, sense que hi hagi més neu ni menys que la que diu la imatge
function clapes() {
  const cx = treballador(), S = 66, T = 128, F = Float32Array.from({ length: S * S }, (_, q) => Math.sin((q % S) / 3) * Math.cos(Math.floor(q / S) / 4)), ple = (v, n) => new Float32Array(n).fill(v);
  Object.assign(cx, { T, to: { S, s: 64, F, t: ple(0.8, S * S), E: ple(0, S * S), P: ple(0, S * S) }, hd: { cob: ple(1, T * T), fneu: ple(0, T * T) } });
  const op = (mode, sencera) => { cx.hd.fneu.fill(sencera ? 1 : 0); const d = vm.runInContext(`(() => { const px = new Uint8ClampedArray(T * T * 4); pintaNeu(px, T, hd, to, null, COLORS.${mode}, LLUM_FIXA, ${mode === 'real'}, 0); return px; })()`, cx);
    const o = Array.from({ length: T * T }, (_, q) => d[q * 4 + 3] / 255), m = o.reduce((x, y) => x + y) / o.length; return { m, desv: Math.sqrt(o.reduce((x, y) => x + (y - m) ** 2, 0) / o.length), nu: o.filter((x) => x < 0.4).length / o.length, plena: o.filter((x) => x > 0.8).length / o.length }; };
  const r = op('real'), dada = vm.runInContext('COLORS.real.clapes[3] / 255', cx); assert(Math.abs(r.m - dada) < 0.06, 'a les clapes hi ha de quedar tanta neu com diu la imatge: ' + r.m.toFixed(2) + ' i no ' + dada.toFixed(2));
  assert(r.nu > 0.12 && r.plena > 0.12 && r.desv > 0.15, 'les clapes són un vel gris: ' + JSON.stringify(r)); assert.strictEqual(op('real', true).m, 1, 'la neu sencera no canvia');
  const m = op('mapa'), llegenda = vm.runInContext('COLORS.mapa.clapes[3] / 255', cx); assert(Math.abs(m.m - llegenda) < 0.03 && m.nu === 0, 'al mapa per colors, les clapes han de tenir el color de la llegenda');
}

// On el satèl·lit veu la neu sencera, tot surt blanc: ni a les parets ni sota els arbres no s'hi veu el terra de la foto d'estiu. Hi fan ombra, i el relleu
// es continua veient. On la neu és a clapes, el terra sí que s'hi veu
function sencera() {
  const cx = treballador(), S = 66, T = 128, N = T * T, camp = (n, f) => Float32Array.from({ length: n }, (_, q) => f(q)), paret = (q) => q % T > T / 2 + 4;   // a la dreta, una paret amb blocs i arbres
  const rgb = new Uint8ClampedArray(N * 4); for (let q = 0; q < N; q++) { rgb.set([150, 110, 60, 255], q * 4); }
  Object.assign(cx, { T, to: { S, s: 64, F: camp(S * S, () => 0), t: camp(S * S, () => 0.8), E: camp(S * S, (q) => (q % S > S / 2 ? 1 : 0)), P: camp(S * S, () => 1) },
    tex: { fi: camp(N, () => 0), taca: camp(N, () => 0), surt: camp(N, (q) => (paret(q) ? 0.4 : 0)), bosc: camp(N, (q) => (paret(q) ? 0.5 : 0)), rgb }, hd: { cob: camp(N, () => 1), fneu: null } });
  const pinta = (f) => { cx.hd.fneu = camp(N, () => f); return vm.runInContext('(() => { const px = new Uint8ClampedArray(T * T * 4); pintaNeu(px, T, hd, to, tex, COLORS.real, LLUM_FIXA, true, 0); return px; })()', cx); };
  const marro = (d) => { let n = 0; for (let q = 0; q < N; q++) { if (d[q * 4 + 3] && d[q * 4] > d[q * 4 + 2] + 2) { n++; } } return n / N; };
  const clar = (d, on) => { let v = 0, n = 0; for (let q = 0; q < N; q++) { if (on(q)) { v += 0.3 * d[q * 4] + 0.59 * d[q * 4 + 1] + 0.11 * d[q * 4 + 2]; n++; } } return v / n; };
  const ple = pinta(1), clapa = pinta(0), k = clar(ple, paret) / clar(ple, (q) => q % T < T / 2 - 4);
  assert.strictEqual(marro(ple), 0, "la roca o els arbres de la foto d'estiu surten d'una neu que el satèl·lit veu sencera");
  assert(ple.every((v, q) => q % 4 !== 3 || v === 255), 'la neu sencera ha de tapar el terreny del tot');
  assert(k > 0.65 && k < 0.92, 'les parets nevades han de fer una mica d\'ombra, perquè es vegi el relleu: ' + k.toFixed(2));
  assert(marro(clapa) > 0.3, "a les clapes s'hi ha de veure el terra: " + marro(clapa).toFixed(2));
}

// Al mig d'Andorra la foto francesa s'acaba i la de l'ICGC hi és a mitges: la neu hi perdia el gra de cop. I on s'ajunten les dues de l'ICGC hi ha una ratlla negra
async function andorra() {
  const { detall, ign } = J('img/fons-regions/fina.json'), hi = (d, c) => { const [x, y] = c.split('/').map(Number); return (d[y] || []).some(([a, b]) => x >= a && x <= b); };
  J('img/fons-regions/llista.json').andorra['12'].forEach((c) => assert(hi(detall, c) || hi(ign, c), "cel·la d'Andorra sense detall: " + c));
  ['2064/1511', '2065/1511', '2066/1511', '2065/1512', '2066/1512', '2067/1512', '2065/1513'].forEach((c) => assert(hi(detall, c), "la foto francesa no hi arriba o no hi és sencera, i no es demana la de l'ICGC: " + c));
  class OffscreenCanvas {
    constructor(w, h) { this.width = w; this.height = h; }
    getContext() { return { canvas: this, clearRect() {}, drawImage() {}, getImageData: (x, y, w, h) => { const q = new ImageData(w, h); q.data.forEach((_, k) => { const i = (k >> 2) % w; q.data[k] = k % 4 === 3 ? 255 : w === 128 && i > 54 && i < 58 ? 2 : (k >> 2) % 7 ? 120 : 90; }); return q; } }; }
  }
  const cx = treballador({ OffscreenCanvas }); vm.runInContext('ORTOS.icgc = async () => ({ width: 256, height: 256, close() {} })', cx);
  const peca = async (x) => Float32Array.from(await vm.runInContext(`detallDe('icgc', 16, ${x}, 24185, 128)`, cx)), fila = (M, i) => Array.from({ length: 128 }, (_, j) => M[j * 128 + i]), gra = (M, i) => Math.max(...fila(M, i)) - Math.min(...fila(M, i));
  // A l'oest d'Arinsal, la foto de 25 cm s'acaba a la columna 56 d'aquesta peça (3,5 m per columna), amb una ratlla negra. A l'est queda igual; a l'oest, el gra s'apaga de mica en mica
  const vora = await peca(33037), lluny = await peca(33137), ple = gra(lluny, 90), prop = [54, 45, 40, 35, 30, 20, 0].map((i) => gra(vora, i) / ple);
  assert(ple > 0.2 && gra(lluny, 0) > 0.9 * ple && lluny[56] < 0.5, "fora d'Andorra, el detall de la foto no s'ha de tocar");
  assert(fila(vora, 90).every((v, j) => v === fila(lluny, 90)[j]), 'la part de 10 m no ha de perdre el detall que té');
  for (let i = 50; i < 64; i++) { assert(Math.min(...fila(vora, i)) > 0.7, 'la ratlla negra es veu a la columna ' + i); }
  assert(prop[0] < 0.1 && prop[6] > 0.9 && prop.every((v, i) => !i || v >= prop[i - 1] - 0.05) && prop[3] > 0.2 && prop[3] < 0.8, "la neu perd el gra de cop on s'acaba la foto de 25 cm: " + prop.map((v) => v.toFixed(2)));
}

(async () => { malla(); noms(); clapes(); sencera(); await andorra(); await relleuFi(); await neuPerBlocs(); await carregaDirecta(); await retalls(); console.log('Relleu fi, neu per blocs, càrrega directa, retalls per al Safari, clapes, neu sencera, foto d\'Andorra, malla, noms i cercador: correcte'); process.exit(0); })().catch((e) => { console.error(e); process.exit(1); });
