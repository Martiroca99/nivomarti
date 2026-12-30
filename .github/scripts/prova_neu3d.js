// Mapa 3D: el relleu a la vora de les peces (neu3d-tesseles.js) i la cua de tessel·les (neu3d.js).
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
vm.runInContext(`relleuPropi = async () => null;   // sense relleu fi: aquí es mira el de 30 m
  idxRel = { oest: 0.63 - 0.5 / 3600, nord: 42.87 - 0.5 / 3600, pas_lon: 1 / 3600, pas_lat: 1 / 3600, peca: 512, peces: [], nivells: {} };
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

// ---------- Relleu fi (scripts/relleu_fi.py) ----------
{ const dir = path.join(__dirname, '../../dades/relleu/fi'), I = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8')).peces, noms = new Set(fs.readdirSync(dir)); let n = 0;
  for (const z in I) { for (const y in I[z]) { I[z][y].forEach(([a, b]) => { for (let x = a; x <= b; x++) { n++; assert(noms.has(z + '_' + x + '_' + y + '.bin'), 'falta la peça ' + z + '/' + x + '/' + y); } }); } }
  assert.strictEqual(n, noms.size - 1, 'hi ha peces fora de l\'índex');
  noms.forEach((f) => { if (f !== 'index.json') { const b = Buffer.alloc(2056), h = fs.openSync(path.join(dir, f)); fs.readSync(h, b, 0, 2056, 0); fs.closeSync(h); const pas = b.readFloatLE(0); assert(pas >= 0.25 && pas < 60 && b.toString('latin1', 2052) === 'RIFF', f + ': fitxer mal format'); } });
  // El terreny de dins (cims, juntes i un zoom respecte de l'altre) el mira prova_relleu.py, que sap llegir les imatges
}

// ---------- Interns de MapLibre: resolució, reintents i memòria ----------
{ const lib = llegeix('vendor/maplibre/maplibre-gl.mjs'), n3 = llegeix('neu3d.js');
  ['_overridePixelRatio', '_resizeInternal(', '_reloadTile(', '_inViewTiles', 'rttObjects', '_maxTileCacheSize', 'webglcontextrestored', 'calculateAnchoredCameraOptions', '_renderableTilesKeys', 'getTerrainCoords(e,t)', 'this.imageAtlas.uploaded=!0', 'usedForTerrain',
    // la càrrega directa del relleu i de la neu (loadTile), la malla de cada tros, i la mida i la nitidesa dels noms
    '_emptyDemTexture', 'neighboringTiles', 'needsTerrainPrepare', 'unmodified', 'getTileTexture(', 'getByKey(', 'getTerrainMesh(', 'clamp(0.5+0.5*distance_ratio,0.0,4.0)', 'projectAndGetPerspectiveRatio('].forEach((x) =>
    assert(lib.includes(x), 'MapLibre ha canviat per dins (' + x + '): mira posaResolucio, refesErrades i recuperant a neu3d.js'));
  assert(!/mapa\.setPixelRatio\(/.test(n3), 'setPixelRatio atura la càmera: tallava el gest a mig arrossegar (posaResolucio)');
  assert(/addProtocol\('neu', tesselaNeuAra\)/.test(n3), 'la neu que arriba tard ha de ser de la data del rètol'); }

// ---------- Cua ----------
const s = llegeix('neu3d.js'), ini = s.indexOf('const NUCLIS = '), fi = s.indexOf('const demanaPerfil = ');
assert(ini > 0 && fi > ini, 'no trobo la cua de tessel·les a neu3d.js');
const obrers = [];
class Worker { constructor() { this.rebuts = []; obrers.push(this); } postMessage(m) { this.rebuts.push(m); } }
const q3 = vm.createContext({ Worker, URL, DOMException, Map, Array, Promise, navigator: { hardwareConcurrency: 8 }, MOBIL: false, avisos: [], E: { clau: 'avui' }, compara: null, avisRelleu() { q3.avisos.push('relleu'); }, setTimeout() {}, clearTimeout() {} });
vm.runInContext(s.slice(ini, fi).replace('import.meta.url', '"http://x/"') + '\navisNeu = () => avisos.push("neu"); globalThis.demana = demanaTessela;', q3);
// Mentre el mapa s'obre, les peces es demanen alhora (esperen la xarxa); un cop obert, poques, perquè en moure's el que ja no es veu no faci nosa
assert.strictEqual(vm.runInContext('alaVegada', q3), 24); vm.runInContext('alaVegada = 8', q3);
assert(/obert = true;[\s\S]{0,120}alaVegada = 8;/.test(s), 'en obrir-se el mapa, vuit peces alhora per treballador');

// Obertura: MapLibre i les dades, demanades des de l'HTML (si no, esperaven que es llegís neu3d.js), amb la mateixa adreça que fa servir el codi;
// si no, es baixarien dos cops. I el gra de l'ortofoto, ni demanar-lo fins al primer repòs: passava davant del relleu i de la neu
['neu3d.html', 'es/neu3d.html', 'en/neu3d.html'].forEach((f) => { const h = llegeix(f), ml = /from '\.\/(vendor\/maplibre\/maplibre-gl\.mjs\?v=[\d.]+)'/.exec(s);
  assert(ml && h.includes('<link rel="modulepreload" href="' + ml[1] + '">'), f + ': modulepreload de MapLibre amb la versió de neu3d.js');
  const l = [...h.matchAll(/<link rel="preload" as="fetch" href="([^"]+)" crossorigin>/g)].map((x) => x[1]); assert(l.length >= 5, f + ': dades per endavant');
  l.forEach((x) => { assert(fs.existsSync(x), x); assert(s.includes("json('" + x + "')") || (/^[a-z-]+\/dades\/actual\.json$/.test(x) && s.includes("carpeta: '" + x.split('/')[0] + "'")), f + ': ' + x + ' es baixa i ningú no el fa servir'); }); });
assert(/espera: q\.gra \? 0 : gra\.obert \? ESPERA_GRA : -1/.test(s) && /if \(espera < 0\) \{ return undefined; \}/.test(llegeix('neu3d-tesseles.js')), 'el gra de l\'ortofoto no es demana mentre el mapa s\'obre');

// ---------- Rètols i números: mai sota els textos ni els botons ----------
// El 26-12-2026 els números de gruix, les webcams i els noms es veien per darrere de la data, de les dades del vol i de la brúixola
{ const a = s.indexOf('const SOBRE_MAPA = '), b = s.indexOf('// ---------- Fluïdesa'); assert(a > 0 && b > a, 'no trobo zonesLliures a neu3d.js');
  const lib = llegeix('vendor/maplibre/maplibre-gl.mjs');
  ['placeCollisionBox(e,t,n,r,i,a,o,s,c,l,u,d,f=0,p=!0){', 'isOffscreen(e,t,n,r){return n<100||', '{box:[y,b,x,S],placeable:!0,', 'this.pauseablePlacement.commit(', 'setStale(){this.stale=!0}', 'float calculate_visibility(vec4 pos) {', 'highp float d=depthOpacity(frag);if (d > 0.95) return 1.0;return (d+depthOpacity(frag+vec3(0.0,0.01,0.0)))/2.0;', 'highp float unpack(highp vec4 color)', 'texture(u_depth,frag.xy*0.5+0.5)', 'else {fragColor=u_sky_color;}}fragColor*='].forEach((x) => {
    assert(lib.includes(x), 'MapLibre ha canviat per dins (' + x + '): mira zonesLliures i rotulsSencers a neu3d.js'); });
  const rect = (left, top, right, bottom) => ({ left, top, right, bottom, width: right - left, height: bottom - top });
  const cosa = (r, ...noms) => ({ classList: { contains: (n) => noms.includes(n) }, getBoundingClientRect: () => r }), text = cosa(rect(20, 20, 150, 60), 'n3-sobre'), boto = cosa(rect(300, 100, 340, 140)), amagat = cosa(rect(0, 0, 0, 0));
  let el = [text, boto, amagat], vell = 0, temps = null, comparant = false, girant = false;
  class Index { placeCollisionBox(c, mode) { return { box: c.map((v) => v + 100), placeable: c[0] !== 77 || mode === 'always', offscreen: false, occluded: false }; } projectAndGetPerspectiveRatio(v) { return { perspectiveRatio: v }; } }
  class Obs { observe() {} }
  const escena = { querySelectorAll: () => el, classList: { contains: () => comparant } };
  const c = vm.createContext({ Math, Object, escena, caixa: { getBoundingClientRect: () => rect(0, 0, 390, 600) }, ResizeObserver: Obs, MutationObserver: Obs, setTimeout: (f) => { temps = f; return 1; }, E: {},
    mapa: { isMoving: () => girant, style: { placement: { collisionIndex: new Index(), setStale() { vell++; } } }, triggerRepaint() {} } });
  vm.runInContext(s.slice(a, b) + '\nzonesLliures(); globalThis.rs = rotulsSencers;', c);
  const cap = (i, ...q) => i.placeCollisionBox(q, 'never').placeable, i1 = new Index();
  assert.deepStrictEqual([cap(i1, 100, 45, 140, 65), cap(i1, 290, 110, 320, 130), cap(i1, 200, 200, 260, 220)], [false, false, true]);   // sota el rètol, sota el botó, al mapa
  assert.deepStrictEqual([cap(i1, -10, 200, 60, 220), cap(i1, 350, 200, 398, 220), cap(i1, 350, 200, 392, 220), cap(i1, 200, 2, 240, 20), cap(i1, 200, 20, 240, 38)], [false, false, true, false, true]);   // tallats per les vores; a la vora només hi arriba l'aire del rètol (el Pico de Barrosa desapareixia sencer)
  comparant = true; assert.strictEqual(cap(new Index(), 100, 45, 140, 65), true, 'comparant, el rètol no té fons: només les dues dates'); comparant = false;
  // Els noms llunyans es dibuixen més grossos que els de MapLibre: s'ha de mirar si hi caben amb la mida de debò
  assert.deepStrictEqual([0.5, 0.7, 1, 3].map((v) => i1.projectAndGetPerspectiveRatio(v).perspectiveRatio), [0.5, 0.84, 1, 1.25]);
  assert.strictEqual(i1.placeCollisionBox([77, 200, 99, 220], 'cooperative').placeable, true, 'una webcam pot anar a sobre d\'un nom');
  assert.strictEqual(i1.placeCollisionBox([100, 45, 140, 65], 'cooperative').placeable, false, 'però no sota el text');
  el = []; assert.strictEqual(cap(i1, 100, 45, 140, 65), false);   // els rectangles es miren un cop per col·locació
  girant = true; assert.strictEqual(cap(new Index(), 100, 45, 140, 65), false, 'en moure\'s no es mesura la pàgina: aturava el gir'); girant = false;
  assert.strictEqual(cap(new Index(), 100, 45, 140, 65), true);
  temps(); const v = vell; vm.runInContext('0', c); assert.strictEqual(v, 1, 'si canvia el que hi ha a sobre, es torna a col·locar');
  const codis = [], gl = { shaderSource: (o, t) => codis.push(t) }; c.rs(gl); const veu = (x) => { gl.shaderSource(0, x); return codis.pop(); };
  assert.deepStrictEqual([veu('res'), veu('clamp(0.5+0.5*distance_ratio,0.0,4.0)')], ['res', 'clamp(0.5+0.5*distance_ratio,0.84,1.25)']);
  assert.strictEqual(veu('if (b) {if (a) {x;} else {fragColor=u_sky_color;}}fragColor*=1.0;'), 'if (b) {if (a) {x;} else {fragColor=u_sky_color;}}else {fragColor=u_horizon_color;}fragColor*=1.0;', 'sota l\'horitzó, el seu color i no un forat');
  // Els noms de darrere d'una carena: el programa de debò de MapLibre, passat pel canvi, i els seus comptes fets amb números de veritat
  { const pre = lib.slice(lib.indexOf('float calculate_visibility(vec4 pos)'), lib.indexOf('float ele(ivec2 pos)')), vell = veu(pre), fet = veu(pre + 'uniform mat4 u_projection_matrix;');
  assert.strictEqual(vell, pre, 'sense la matriu de la càmera, el programa no es toca');
  assert(fet.indexOf('highp float cops(vec2 p,highp float w);float calculate_visibility') === 0 && fet.indexOf('u_projection_matrix[0]') > fet.indexOf('uniform mat4 u_projection_matrix') && !fet.includes('depthOpacity(frag)'), 'el càlcul va després de declarar la matriu');
  const n = 14, f = 30000, A = (f + n) / (f - n), B = 2 * f * n / (f - n), prof = (w) => A - B / w, ss = (p, q, x) => { const k = Math.max(0, Math.min(1, (x - p) / (q - p))); return k * k * (3 - 2 * k); };
  const js = (x) => x.replace(/highp float /g, 'let ').replace(/\b(max|smoothstep)\(/g, (m, g) => (g === 'max' ? 'Math.max(' : 'ss(')), cosVista = js(fet.slice(fet.indexOf('highp float r=cops('), fet.indexOf('\n#else'))).replace('cops(frag.xy,pos.w)', 'cops(ara,w)').replace('cops(frag.xy+vec2(0.0,0.022),pos.w)', 'cops(dalt,w)');
  // la fila z de la matriu és A vegades la fila w, menys B a l'última columna
  const M = [[0.3 * A, 0.3], [1.7 * A, 1.7], [-0.2 * A, -0.2], [A * 900 - B, 900]], cosCops = fet.slice(fet.indexOf('{highp vec4 a=') + 1, fet.lastIndexOf('}\n#endif')).replace(/highp vec4 a=u_projection_matrix\[0\],b=u_projection_matrix\[1\],c=u_projection_matrix\[2\],o=u_projection_matrix\[3\];/, 'const [a,b,c,o]=M.map(([z,w])=>({z,w}));').replace('highp vec4 fila=', 'const fila=').replace('highp float A=', 'const A=').replace('unpack(texture(u_depth,p*0.5+0.5))', 'p').replace(/\babs\(/g, 'Math.abs(');
  const casos = [[3000, 3000, 9999, 1], [20000, 20000, 25000, 1], [20000, 17000, 17500, 0], [20000, 17000, 29000, 0], [5400, 1900, 29000, 0], [3000, 2820, 29000, 1], [3000, 2820, 2850, 0], [3000, 2700, 29000, 1], [3000, 2500, 29000, 0], [12000, 29999, 29999, 1]];
  // també mirant de dalt a baix i al nord, quan hi ha columnes de la matriu que són zeros
  [M, [M[0], [0, 0], [0, 0], M[3]], [[0, 0], M[1], [0, 0], M[3]], [[0, 0], [0, 0], M[2], M[3]]].forEach((m) => { const surt = vm.runInNewContext('(M,ss)=>{const cops=(p,w)=>{' + cosCops + '};return (w,ara,dalt)=>{' + cosVista + '};}', { Math })(m, ss);
    assert.deepStrictEqual(casos.map(([w, t0, t6]) => Math.round(surt(w, prof(t0), prof(t6)))), casos.map((x) => x[3]), 'quins noms es veuen'); }); }
  assert(/'icon-overlap': 'cooperative', 'icon-padding': 0/.test(s) && !/'icon-overlap': 'always'/.test(s), 'les webcams, amb «cooperative»: amb «always», MapLibre no escolta zonesLliures'); }

// ---------- Dates del rètol ----------
// Una línia per dia: el 26-12-2026 anaven totes seguides, passaven per sota de la brúixola i no se sabia de quin dia era cada regió
{ const i0 = s.indexOf('function datesRegions'), codi = s.slice(i0, s.indexOf('\n}\n', i0) + 3); assert(i0 > 0, 'no trobo datesRegions a neu3d.js');
  let est; const mira = (avui, ...r) => { const c = vm.createContext({ TOT: { nom: 'Cat' }, TOTA: 'Tota', tx: (x) => x, dataCat: (d) => d, E: { avuiData: avui, actual: { est }, regions: r.map(([nom, data, zones]) => ({ data, zones: zones || {}, R: { nom } })) } });
    return vm.runInContext(codi + 'datesRegions()', c).split('</span>').filter(Boolean).map((l) => l.replace(/<[^>]+>/g, '')); };
  assert.deepStrictEqual(mira('2026-12-15', ['Andorra', '2026-12-24'], ['Aragó', '2026-12-15'], ['Luchon', '2026-12-25'], ['Nord', '2026-12-24']), ['2026-12-15 · Cat, Aragó', '2026-12-24 · Andorra, Nord', '2026-12-25 · Luchon']);
  assert.deepStrictEqual(mira('2026-12-15', ['Andorra', '2026-12-15']), []);
  est = { data: '2026-12-24' };   // les zones de l'est, amb una imatge més nova que la resta de Catalunya
  assert.deepStrictEqual(mira('2026-12-15', ['Andorra', '2026-12-24'], ['Aragó', '2026-12-15']), ['2026-12-15 · Resta del Pirineu català, Aragó', '2026-12-24 · Est del Pirineu català, Andorra']);   // «Pirineu català» sol faria creure que l'est també és del 15
  est = null;   // a l'Aragó, cada zona pot ser d'un dia (scripts/parcials_regio.py)
  assert.deepStrictEqual(mira('2026-12-15', ['Aragó', '2026-12-15', { Tota: {}, Sobrarb: {}, 'Alt Gàllego': { data: '2026-12-23' }, 'Jacetània': { data: '2026-12-25' } }]), ['2026-12-15 · Cat, Sobrarb', '2026-12-23 · Alt Gàllego', '2026-12-25 · Jacetània']);
  assert.deepStrictEqual(mira('2026-12-15', ['Aragó', '2026-12-15', { Tota: {}, Sobrarb: {} }]), []); }
// L'avís «Dada del…» i la data de la ruta són els del lloc (28-12-2026: deien el 15 també a Núria i a la Jacetània, que tenen la imatge del 24 i del 25)
(async () => {
  const troba = (ini) => { const i = s.indexOf(ini); assert(i > 0, 'no trobo «' + ini + '» a neu3d.js'); return s.slice(i, s.indexOf('\n}\n', i) + 3); };
  const avis = (est, l) => { let r; const c = vm.createContext({ E: { actual: { data: '2026-12-15', est } }, document: { querySelectorAll: () => [1] }, l }); c.window = c; c.avisDada = (el, data, tot) => { r = [data, tot || null]; };
    vm.runInContext(troba('function avisLloc(') + 'avisLloc(l)', c); return r.concat(c.dataVista || null, c.zonaAvis); };
  const est = { data: '2026-12-24' };
  assert.deepStrictEqual(avis(est, { data: '2026-12-24' }), ['2026-12-24', 'zona', '2026-12-24', true]);
  assert.deepStrictEqual(avis(est, { data: '2026-12-15' }), ['2026-12-15', 'zona', '2026-12-15', true]);
  assert.deepStrictEqual(avis(est, null), ['2026-12-15', '2026-12-24', null, false], 'de lluny, tot dos dies');
  assert.deepStrictEqual(avis(undefined, { data: '2026-12-15' }), ['2026-12-15', null, '2026-12-15', false], 'sense cap zona més nova, com sempre');
  const ruta = (imatgeA, n) => vm.runInNewContext(troba('async function diesRuta(') + 'diesRuta(m)', { PAS_RUTA: 25, imatgeA, m: Array.from({ length: n }, (_, i) => ({ lat: i, lon: 0 })) }).then((x) => [...x]);
  assert.deepStrictEqual(await ruta(async () => ({ data: '2026-12-24' }), 300), ['2026-12-24']);
  assert.deepStrictEqual(await ruta(async (i) => (i < 5 ? null : { data: i < 2000 ? '2026-12-24' : '2026-12-15' }), 4000), ['2026-12-15', '2026-12-24']);
  assert.deepStrictEqual(await ruta(async () => { throw new Error('zones'); }, 50), [], 'sense els límits de les zones, cap data inventada');
  assert(!/Sentinel-2, ' \+ dataCat\(E\.avuiData\)/.test(s), 'la ruta no pot portar sempre la data de la imatge sencera');
  // Al mapa 3D l'avís va sota el mapa: a dalt, en sortir o treure's, el mapa saltava mentre es movia
  const h = llegeix('neu3d.html'); assert(h.indexOf('data-avis-dada') > h.indexOf('id="n3-escena"'), 'l\'avís «Dada del…» ha d\'anar sota el mapa');
})().catch((e) => { console.error(e); process.exit(1); });

// ---------- Noms dels cims ----------
// El 26-12-2026 el mapa no tenia cap nom de l'Aneto a Navarra: el fitxer s'acabava a 0,63° E
{ const a = s.indexOf('const NIVELLS = '), b = s.indexOf('let cimsLlista'), geo = vm.runInNewContext(s.slice(a, b) + '\ncimsGeo', { LOCAL: 'ca-ES', MOBIL: false }), llista = (f) => JSON.parse(llegeix('dades/' + f)).cims;
  const cat = llista('cims.json'), tots = cat.concat(llista('cims_regions.json')), t0 = Date.now(), punts = geo(tots).features, ms = Date.now() - t0;
  const surt = (nom, lluny) => { const f = punts.find((x) => tots[x.properties.i][0] === nom); assert(f, 'falta el nom de ' + nom); assert.strictEqual(f.properties.z === 7, lluny, nom); };
  for (const n of ["Tuca d'Aneto", 'Tuca de Posets', 'Mont Perdut', 'Vignemale', "Pic du Midi d'Ossau", 'Pic du Midi de Bigorre', 'Peña Collarada', 'Punta Bisaurín', "Pic d'Anie", 'Orhi', 'Canigó']) { surt(n, true); }   // de lluny, també els que no arriben a 3.000 m però manen al seu entorn
  assert(punts.filter((f) => f.properties.z === 7).length < 140, 'massa rètols de lluny');   // 23 hi són perquè la gent els busca (EMBLEMES)
  const nivell = (nom) => punts.find((x) => tots[x.properties.i][0] === nom).properties.z; for (const n of ['Pollegó Superior', 'Gran Encantat']) { assert.strictEqual(nivell(n), 7, n); }
  const c0 = geo(cat).features.map((f) => f.properties.i), c1 = punts.filter((f) => f.properties.i < cat.length).map((f) => f.properties.i);
  assert(c0.filter((i) => !c1.includes(i)).length < 40, 'els noms de les altres regions en tapen massa del Pirineu català');   // només els de la ratlla de la frontera
  assert(ms < 500, 'triar els noms ha trigat ' + ms + ' ms');
  // El 30-12-2026, a la vista general, ni l'Aneto ni el Mont Perdut no tenien nom: amb un sol lloc possible, el tapava un número de gruix o un altre cim. Ara els
  // que tothom busca van davant dels números, i cada cim surt en una de les tres capes i només en una
  const caps = punts.filter((f) => f.properties.cap); assert.strictEqual(caps.length, s.match(/const CAPS = new Set\(\[(.*?)\]\)/)[1].split(', ').length, 'un nom de CAPS no és a EMBLEMES');
  assert(caps.every((f) => f.properties.z === 7) && ['Aneto', 'Mont Perdut', "Pica d'Estats"].every((n) => caps.some((f) => f.properties.nom === n)));
  const CIM = vm.runInNewContext('((c) => { const NIVELLS = [[13, -1], [12, 2300], [11, 2700], [7, 3000]], NOM_CIM = {}, NOM_GRAN = {}, VORA = {}; ' + s.match(/const CAP_LLUNY = .*;/)[0] + ' return [' + s.slice(s.indexOf("{ id: 'cims', type"), s.indexOf('\n    ],', s.indexOf("{ id: 'cims', type"))) + ']; })()');
  const val = (e, z, p) => (!Array.isArray(e) ? e : { all: () => e.slice(1).every((x) => val(x, z, p)), '!': () => !val(e[1], z, p), get: () => p[e[1]], zoom: () => z, '==': () => val(e[1], z, p) === val(e[2], z, p),
    '>=': () => val(e[1], z, p) >= val(e[2], z, p), '>': () => val(e[1], z, p) > val(e[2], z, p), '<': () => val(e[1], z, p) < val(e[2], z, p) }[e[0]]());
  assert.strictEqual(CIM.map((q) => q.id).join(), s.match(/CIMS = \[(.*?)\]/)[1].replace(/[' ]/g, ''), 'capes de cims');
  for (let z = 7; z <= 14; z++) { for (const f of punts) { const en = CIM.filter((q) => val(q.filter, z, f.properties)).length; assert.strictEqual(en, z >= f.properties.z ? 1 : 0, f.properties.nom + ' al zoom ' + z + ': surt a ' + en + ' capes'); } }
  assert(llegeix('vendor/maplibre/maplibre-gl.mjs').includes(s.match(/COSTAT_ML = '([^']+)'/)[1]), 'MapLibre ha canviat per dins: un nom al costat d\'un cim llunyà en quedaria separat (COSTAT, a neu3d.js)');
  assert(/mapa\.getLayer\('cims-caps'\) \? 'cims-caps' : undefined/.test(llegeix('neu3d-estacions.js')), 'els números de gruix van sota els noms que tothom busca');
  assert(punts.every((f) => { const c = tots[f.properties.i]; return c[3] >= 1200 && c[1] > 42 && c[1] < 43.3 && c[2] > -1.5 && c[2] < 2.8; })); console.log('noms de cims: ' + punts.length + ' (' + punts.filter((f) => f.properties.z === 7).length + ' de lluny), ' + ms + ' ms; catalans que cedeixen el lloc: ' + c0.filter((i) => !c1.includes(i)).map((i) => cat[i][0]).join(', ')); }

// ---------- El gruix mesurat, amb números (neu3d-estacions.js) ----------
// Els mateixos colors, límit d'altitud i lectures que el mapa de la portada: un número diferent en un mapa i a l'altre no pot ser
{ const x = llegeix('xema-mapa.js'), m = llegeix('neu3d-estacions.js'), c = vm.createContext({});
  const { colorGruix, estacionsDia, grao, text, ALT_MIN } = vm.runInContext(m.replace(/^export /gm, '') + '\n({ colorGruix, estacionsDia, grao, text, ALT_MIN })', c);
  const seu = vm.runInNewContext(x.match(/function colorGruix[^\n]+/)[0] + '\ncolorGruix'); for (const g of [0, 0.9, 1, 19, 20, 49, 50, 99, 100, 300]) { assert.strictEqual(colorGruix(g), seu(g), 'color del gruix ' + g); }
  assert.strictEqual(ALT_MIN, Number(x.match(/ALT_MIN = (\d+)/)[1])); for (const f of ['carrega', 'carregaAndorra', 'carregaVeines', 'fitxa']) { assert(new RegExp('XemaMapa = \\{.*\\b' + f + ': ').test(x), 'xema-mapa.js ja no dona ' + f); }
  const H = { inici: '2026-11-01', est: { Z2: { n: 'Boí', z: 2540, lat: 42.4, lon: 0.8, g: [5, null, 0], c: [null, null, -5], p: [null, null, 0] }, XX: { n: 'Baixa', z: 1200, lat: 42, lon: 1, g: [9, 9, 9], c: [], p: [] }, 99130010: { n: 'Perafita', z: 2402, lat: 42.4, lon: 1.5, g: [1, 2, 3], c: [0, 1, 1], p: [0, 1, 1] } } };
  assert.deepStrictEqual(Array.from(estacionsDia(H, '2026-11-03')).map((e) => [e.codi, e.gruix, e.d24, e.andorra]).sort(), [['99130010', 3, 1, true], ['Z2', 0, -5, false]]);
  assert.deepStrictEqual(Array.from(estacionsDia(H, '2026-11-02'), (e) => e.codi), ['99130010'], 'sense lectura no hi ha número, i mai un zero');
  assert.strictEqual(estacionsDia(H, '2026-10-30').length + estacionsDia(H, '2027-05-01').length, 0);
  assert.strictEqual(text({ senseDades: true, gruix: -1 }, String), '–'); assert.strictEqual(text({ gruix: 0 }, String), '0');
  assert(grao({ codi: 'pastuira', veina: 'icgc' }) < grao({ codi: 'Z2' }) && grao({ codi: 'Z2' }) < grao({ codi: 'q', veina: 'mf' }) && grao({ codi: 'q', veina: 'mf' }) < grao({ codi: 'Z2', senseDades: true }));
  const i0 = s.indexOf('function interval('), interval = vm.runInNewContext("const dataCat = (d) => ({ a: '15 des.', b: '25 des.', c: '3 gen.' })[d];\n" + s.slice(i0, s.indexOf('\n', i0)) + '\ninterval');
  assert.deepStrictEqual([interval('a', 'a'), interval('a', 'b'), interval('b', 'c')], ['15 des.', '15–25 des.', '25 des. – 3 gen.']); }

// A Safari, les peces mig transparents arriben a la targeta gràfica sense premultiplicar: la neu a clapes hi sortia com a neu sencera
{ const fals = { getContext: () => ({ putImageData: (d) => { fals.d = d; } }), transferToImageBitmap: () => fals.d }; cx.fals = fals;
  const surt = (premul) => [...vm.runInContext("PREMUL = " + premul + "; { const q = new ImageData(2, 1); q.data.set([240, 245, 252, 150, 255, 255, 255, 255]); imatgeDe(fals, q); }", cx).data];
  assert.deepStrictEqual(surt(false), [240, 245, 252, 150, 255, 255, 255, 255]); assert.deepStrictEqual(surt(true), [141, 144, 148, 150, 255, 255, 255, 255]); vm.runInContext('PREMUL = false', cx);
  const pf = s.slice(s.indexOf('function premulCal('), s.indexOf('function rotulsSencers(')), gl = (v) => new Proxy({}, { get: (_, k) => (k === 'readPixels' ? (...a) => a[6].set([v, v, v, 128]) : () => 1) });
  const pc = vm.runInNewContext(pf + 'premulCal', { OffscreenCanvas: class { getContext() { return { putImageData() {} }; } transferToImageBitmap() { return { close() {} }; } }, ImageData, Uint8Array, Uint8ClampedArray });
  assert.strictEqual(pc(gl(255)), true); assert.strictEqual(pc(gl(128)), false); assert.strictEqual(pc(null), false); }
// Les capes buides (ruta sense obrir, vel de la llum al migdia) han d'estar amagades: si no, cada fotograma en calcula les peces, i al mòbil es nota
for (const id of ['llum', 'ruta-vora', 'ruta', 'ruta-punts']) { assert(new RegExp("\\{ id: '" + id + "', type[^\\n]*visibility: 'none'").test(s), id + ': ha de començar amagada'); }
assert(s.includes("mostraCapa('llum', !dades && LLUM.op > 0)") && s.includes("mostraCapa('ruta-punts', fs.length > 0)") && s.includes("['ruta-vora', 'ruta'].forEach((id) => mostraCapa(id, true))"));

(async () => {
  assert(Math.abs(await altitud(42.519, 2.4564) - FORA) < 1, 'el Canigó (fora de les peces) ha de sortir de les Terrain Tiles');
  const dins = await altitud(42.4262, 2.2329), col = (2.2329 - 0.63) * 3600 + 0.5;
  assert(Math.abs(dins - (1000 + (col % 512))) < 2, 'dins de les peces, l\'altitud ha de ser la de la peça');

  // Una tessel·la que s'acaba just abans de la vora d'una peça també necessita la primera fila de la següent: sense ella anava a buscar un fitxer
  // de fora (125 kB) per a una sola fila. 13/4118/3022 s'acaba a 42,58544° i la peça, a 42,58542°
  { const abans = cx.demanades; await vm.runInContext('pixelsRelleu(13, 4118, 3022)', cx); assert.strictEqual(cx.demanades, abans, 'dins del relleu propi no s\'ha de demanar res a fora'); }

  // El que no s'ha pogut baixar es diu: ni «sense neu», ni «fora de l'àrea», ni terreny pla sense avís
  cx.fetch = () => Promise.resolve({ ok: false, status: 503 });
  vm.runInContext("capes.x = { parts: [{ url: 'x.png', limits: [[42, 1], [43, 2]] }] };", cx);
  const camps = (a, b) => vm.runInContext(`campsHD(capes.x, ${a}, ${b}, mercY(42.6), mercY(42.5), 8)`, cx);
  const cc = await camps(1.4, 1.5); assert(cc.falta && cc.cob.every((v) => v === 0)); assert.strictEqual(await camps(5, 5.1), null);
  await assert.rejects(vm.runInContext("neuEn(capes.x, 42.5, 1.5)", cx)); assert.strictEqual(await vm.runInContext("neuEn(capes.x, 42.5, 5)", cx), null);
  // A la frontera, un punt és dins de peces de dues regions: la fitxa d'un cim ha de dir la neu de la seva (30-12-2026: 141 de 6.554 no quadraven amb
  // la fitxa del punt, i 32 deien «neu» i «sense neu» al mateix lloc)
  assert.deepStrictEqual([...await vm.runInContext(`(async () => { const l = [[42, 1], [43, 2]], q = neuEnPeca; neuEnPeca = async (p) => (p.url.startsWith('dades/') ? 'sense' : 'neu');
    capes.z = { parts: [{ url: 'dades/neu/a.png', limits: l }, { url: 'arago/dades/neu/b.png', limits: l }] };
    const r = [await neuEn(capes.z, 42.5, 1.5, 'dades/'), await neuEn(capes.z, 42.5, 1.5, 'arago/'), await neuEn(capes.z, 42.5, 1.5)]; neuEnPeca = q; delete capes.z; return r; })()`, cx)], ['sense', 'neu', 'neu']);
  assert.strictEqual((await vm.runInContext(`demImatge(12, ${Math.floor(tx(2.2329))}, ${Math.floor(ty(42.4262))})`, cx)).pla, undefined);
  // El que no es veu no es pinta (s'hi veu l'ortofoto), però en tocar-ho no és «sense neu»: ni el núvol ni fora de la passada (±1 per l'alfa)
  const cl = (...v) => vm.runInContext(`classe(${v}, 141)`, cx);
  assert.deepStrictEqual([cl(200, 170, 120), cl(250, 204, 21), cl(29, 78, 216), cl(147, 197, 253)], [0, 0, 2, 1]);
  const toca = (...v) => { cx.pixP = { w: 9, h: 9, d: Array.from({ length: 81 }, () => [...v, 141]).flat() }; return vm.runInContext("pixNeu['p.png'] = Promise.resolve(pixP), neuEnPeca({ url: 'p.png', limits: [[42, 1], [43, 2]] }, 42.5, 1.5)", cx); };
  assert.deepStrictEqual([await toca(250, 204, 21), await toca(200, 170, 120), await toca(199, 171, 121), await toca(29, 78, 216), await toca(0, 0, 0)], ['nuvol', 'passada', 'passada', 'neu', 'sense']);
  // Neu d'una imatge anterior on aquell dia no es veia (scripts/omple.py): es pinta com la neu, i en tocar-la es diu de quina imatge és
  assert.deepStrictEqual([cl(36, 78, 216), cl(78, 86, 216), await toca(36, 78, 216), await toca(48, 86, 216), await toca(77, 79, 217)], [2, 2, 'nuvol+0', 'passada+2', 'nuvol+7']);
  vm.runInContext("awsBo = awsPixels; awsPixels = () => Promise.reject(new Error('503'));", cx);
  const mig = `(12, ${Math.floor(tx(2.44))}, ${Math.floor(ty(42.4262))})`;   // mitja tessel·la dins de les peces i mitja a fora
  assert.strictEqual((await vm.runInContext('demImatge' + mig, cx)).pla, true); vm.runInContext('awsPixels = awsBo;', cx);
  assert.strictEqual((await vm.runInContext('demImatge' + mig, cx)).pla, undefined, 'el relleu pla no s\'ha de guardar');

  // Fora del rectangle de Catalunya, el relleu surt dels altres índexs propis i AWS no es demana
  { const abans = cx.demanades; vm.runInContext("idxRel.altres = [{ ...idxRel, oest: 2.4, dir: 'oest/' }]", cx);
    assert.strictEqual((await vm.runInContext('demImatge' + mig.replace('12,', '12, 0 +'), cx)).pla, undefined); const a = await altitud(42.4262, 2.44);
    assert(a > 1000 && a < 1512 && cx.demanades === abans, 'el relleu de dades/relleu/oest ha d\'omplir el que falta (' + a + ', AWS ' + (cx.demanades - abans) + ')'); vm.runInContext('delete idxRel.altres', cx); }
  // «foto-fina»: només on l'ortofoto té detall, i l'ortofoto de sota, només on no queda tapada
  { const fina = JSON.parse(llegeix('img/fons-regions/fina.json')), hi = (l, lat, lon) => (l[Math.floor(ty(lat))] || []).some(([a, b]) => tx(lon) >= a && tx(lon) < b + 1);
    [[42.6311, 0.6567, 'Aneto', 1, 0], [42.6759, 0.0346, 'Mont Perdut', 1, 1], [42.519, 2.4565, 'Canigó', 0, 1], [42.2395, 1.7015, 'Pedraforca', 0, 0]].forEach(([la, lo, n, d]) => {
      assert.strictEqual(hi(fina.detall, la, lo), !!d, n + ': detall'); }); assert(!hi(fina.opac, 42.2395, 1.7015), 'a Catalunya, l\'ortofoto de l\'ICGC'); }
  // Foto sense neu dels cims (scripts/foto_neta.py): hi és on l'ortofoto vigent en porta de vella, no hi és on no, i el treballador en fa servir els tons
  { const neta = JSON.parse(llegeix('img/foto-neta/neta.json')), T3 = llegeix('neu3d-tesseles.js'), l = new Set(neta.llista[12]), hi = (lat, lon) => l.has(Math.floor(tx(lon)) + '/' + Math.floor(ty(lat)));
    assert(hi(42.6, 0.835) && hi(42.63, 0.95) && hi(42.667, 1.397), 'Besiberri, Colomers i la Pica d\'Estats'); assert(!hi(42.2395, 1.7015) && !hi(42.383, 2.122), 'el Pedraforca i el Puigmal, no');
    assert.deepStrictEqual(Object.keys(neta.llista), ['8', '9', '10', '11', '12']);
    for (const z in neta.llista) { neta.llista[z].forEach((t) => assert(fs.existsSync('img/foto-neta/' + z + '/' + t + '.webp'), 'falta la foto ' + z + '/' + t)); }
    neta.to.forEach((c) => { assert.strictEqual(c.length, 256); assert(c.every((v, i) => v >= 0 && v <= 255 && (!i || v >= c[i - 1])), 'els tons han de pujar sempre'); });
    assert(/fina:\/\/neta\//.test(llegeix('foto-neta.js')) && /p\[0\] === 'neta' \? fesFina/.test(T3) && /nom === 'regions' && l\.has\('neta' \+ lloc\)/.test(s)); }
  // Ombra projectada: un con de 1.000 m amb el sol del sud a 24° en fa 2,2 km cap al nord, i el pla queda igual que sense
  { const o = vm.createContext({ self: {}, URL, console, performance, setInterval() {}, clearInterval() {} }); vm.runInContext(llegeix('neu3d-tesseles.js'), o);
    vm.runInContext(`demImatge = async (z, x, y) => { const d = new Uint8Array(262144); for (let q = 0; q < 65536; q++) { const r = Math.hypot(x * 256 + (q & 255) - 4130 * 256 - 128, y * 256 + (q >> 8) - 3000 * 256 - 128) * 14.1, h = 34768 + Math.max(0, 1000 - r * 1.6); d[q * 4] = h >> 8; d[q * 4 + 1] = h & 255; d[q * 4 + 2] = (h % 1) * 256; } return { data: d }; };`, o);
    const llum = async (y, alt) => { const r = await vm.runInContext(`llumNeu(13, 4130, ${y}, vecSol(180, ${alt}))`, o); return (j) => r.L[(j + 1) * r.S + 129] * r.V[(j + 1) * r.S + 129]; };
    const nord = await llum(2999, 24), mig = await llum(3000, 24), pla = Math.sin(24 * Math.PI / 180); let fi = 255; while (nord(fi) < pla * 0.6) { fi--; }
    const km = (256 + 128 - fi) * 14.1 / 1000; assert(km > 2 && km < 2.35, 'ombra de ' + km.toFixed(2) + ' km'); assert(Math.abs(mig(250) - pla) < 0.01 && Math.abs(nord(20) - pla) < 0.01, 'el pla sense ombra no canvia');
    const baix = await llum(2999, 5); assert(Math.abs(baix(250) - Math.sin(5 * Math.PI / 180)) < 0.01, 'amb el sol molt baix no se\'n fa');
    // La llum de la neu: en un vessant pla, la mateixa a tot arreu (també a la vora de la peça) i sense forma; i el to mai no arriba a tallar-se, que és
    // el que feia desaparèixer el relleu de la neu assolellada
    const X = vm.runInContext(`(() => { const S = vecSol(180, 24), H = new Float32Array(65536), W = 256, camp = (px, py) => { for (let q = 0; q < 65536; q++) { H[q] = 2000 + (q & 255) * px + (q >> 8) * py; } return campsLlum(H, W, 7, S, 0, 0, W); };
      const r = camp(2, 3), v = (a) => [Math.min(...a), Math.max(...a)], L = v(r.L), F = v(r.F);
      const to = [0, 1, 2, 3, 4, 5, 6, 8].map((p) => { const c = camp(0, -p); c.V = new Float32Array(c.L.length).fill(1); return toNeu(c, null, 0.1).t[30000]; });
      const fi = camp(1, 1), gros = camp(1, 1); gros.V = new Float32Array(gros.L.length).fill(1); gros.L.fill(0.5); fi.P = new Float32Array(fi.L.length).fill(0); const sense = toNeu(gros, null, 0.1).t[30000], amb0 = toNeu(gros, fi, 0.1).t[30000]; fi.P = null; const tot = toNeu(gros, fi, 0.1).t[30000];
      return { L, F, to, sense, amb0, tot }; })()`, o);
    assert(X.L[1] - X.L[0] < 1e-3 && Math.max(...X.F.map(Math.abs)) < 1e-2, 'un pla inclinat ha de sortir llis: ' + JSON.stringify(X));
    assert(X.to.every((t, i) => !i || t > X.to[i - 1] + 0.002) && X.to[7] < 1, 'el blanc es crema: ' + X.to.map((t) => t.toFixed(3)));
    assert(Math.abs(X.sense - X.amb0) < 1e-5 && Math.abs(X.tot - X.sense) > 0.02, 'on s\'acaba el relleu fi hi ha d\'haver la llum del de 30 m'); }
  // Neu de lluny: l'opacitat és la part del píxel que té neu, sense llindar (abans en sortia fins a un 16 % de més)
  assert(/cob\w* = a \/ 255/.test(llegeix('neu3d-tesseles.js')) && !/\(a - 60\) \/ 110/.test(llegeix('neu3d-tesseles.js')));
  assert.strictEqual(obrers.length, 4);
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
  // Els avisos de neu i de relleu que falten arriben a la pàgina, però no els de peces que ja ningú no espera
  { const diu = (d) => { const c = demana(d.url); if (d.anulla) { c.abort(); } const o = obrers.find((w) => w.rebuts.length && w.rebuts.at(-1).url === d.url); q3.avisos.length = 0; o.onmessage({ data: { id: o.rebuts.at(-1).id, bm: 'ok', ...d.resp } }); return q3.avisos.join(); };
    assert.strictEqual(diu({ url: 'neu://avui/real0/13/1/1', resp: { faltaNeu: true } }), 'neu'); assert.strictEqual(diu({ url: 'neu://avui/real0/13/2/2', resp: { faltaNeu: true }, anulla: true }), '');
    assert.strictEqual(diu({ url: 'neu://2026-12-06/real0/13/4/4', resp: { faltaNeu: true } }), '', 'una data que ja no es mira no avisa');
    q3.compara = {}; assert.strictEqual(diu({ url: 'neu://cmp-2026-12-06/real0/13/5/5', resp: { faltaNeu: true } }), 'neu', 'amb la cortina oberta, la neu que falta també es diu'); q3.compara = null;
    assert.strictEqual(diu({ url: 'dem://10/1/1', resp: { faltaRelleu: true } }), 'relleu'); assert.strictEqual(diu({ url: 'dem://10/2/2', resp: { error: 'dem 503' } }), 'relleu');
    assert.strictEqual(diu({ url: 'neu://avui/real0/13/3/3', resp: {} }), ''); await new Promise((ok) => setImmediate(ok)); }
  // «Gira sola»: Safari només deixa canviar l'enllaç 100 cops cada 10 s; i amb un full obert no es toca
  assert(/function desaURL\(ara\) \{\s*if \(!mapa \|\| \(ara !== true && \(E\.gira \|\| E\.vola\)\)\) \{ return; \}[\s\S]{0,300}history\.state\.fa && \(.{0,120}\)\) \{ return; \}/.test(s), 'desaURL ha de callar girant, volant i amb un full obert, llevat que es comparteixi');
  // De prop: la neu i el relleu del mateix lloc, al mateix treballador
  obrers.forEach((o) => { o.rebuts.length = 0; });
  demana('dem://13/4131/3021'); demana('neu://avui/real0@1,2/14/8262/6043'); demana('neu://avui/real0/13/4131/3021');
  assert.deepStrictEqual(obrers.map((o) => o.rebuts.length).sort(), [0, 0, 0, 3]);
  // ---------- La cortina (neu3d-compara.js) i la fitxa del punt (neu3d-punt.js) ----------
  // La cortina s'agafa a peces internes de MapLibre: si una versió nova les canvia, s'ha de saber aquí i no al mapa
  const lib = llegeix('vendor/maplibre/maplibre-gl.mjs');
  for (const x of ['.renderToTexture=new ', '_renderableTiles', '_stacks.length-1', '_prevRenderedToTexture', 'prepareForRender(', '.bindFramebuffer.set(null)']) {
    assert(lib.includes(x), 'MapLibre ja no té «' + x + '»: la cortina del mapa 3D (posaRetall, neu3d-compara.js) s\'ha de revisar');
  }
  // L'adreça del Geoíndex, tal com la dona comu.js en cada llengua
  let LANG_PAG = 'ca';
  const geoindex = () => { const w = {}; vm.runInNewContext(llegeix('comu.js').match(/window\.URL_GEOINDEX = [\s\S]*?\);\n/)[0], { window: w, document: { documentElement: { lang: LANG_PAG } } }); return w.URL_GEOINDEX; };
  for (const [l, fi] of [['ca', '/ca/Eines-i-visors/Visors/Visualitzadors-Geoindex/Geoindex-Allaus'], ['es', '/Geoindex-Aludes'], ['en', '/Geoindex-Avalanches']]) { LANG_PAG = l; assert(geoindex().endsWith(fi), l + ': Geoíndex en la llengua de la pàgina'); }
  LANG_PAG = 'ca';
  const modul = (f, noms) => vm.runInNewContext(llegeix(f).replace(/^export /gm, '') + '\n({ ' + noms + ' })', { console, window: { URL_GEOINDEX: geoindex() } });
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
  // La neu que es veu no se'n va mai fins que la nova és sencera: amb connexió de mòbil, quedaven uns segons de foto sense neu sota una data real
  {
    const el = () => { const t = { style: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, addEventListener() {}, setAttribute() {}, append() {}, prepend() {}, after() {}, remove() {}, closest: () => t, querySelector: () => t, getBoundingClientRect: () => ({ left: 0, width: 100 }) };
      Object.defineProperty(t, 'firstChild', { get: () => el() }); return t; };
    const mon = async (pas) => {
      const capes = [{ id: 'orto', type: 'raster', source: 'orto' }, { id: 'neu', type: 'raster', source: 'neu' }, { id: 'llum', type: 'hillshade', source: 'dem' }, { id: 'ruta-punts', type: 'circle', source: 'p' }], fonts = { neu: { type: 'raster', tiles: ['neu://avui'] } }, oients = {}, carregades = new Set();
      const de = (id) => capes.find((l) => l.id === id), estat = { trencada: false, viu: true };
      const mapa = { painter: {}, getStyle: () => ({ layers: capes.map((l) => JSON.parse(JSON.stringify(l))), sources: { ...fonts } }), getLayer: de, getSource: (id) => fonts[id],
        addSource(id, f) { assert(!fonts[id], 'font repetida ' + id); fonts[id] = f; }, removeSource(id) { delete fonts[id]; carregades.delete(id); }, addLayer(l, abans) { assert(!de(l.id), 'capa repetida ' + l.id); const i = capes.findIndex((x) => x.id === abans); capes.splice(i < 0 ? capes.length : i, 0, JSON.parse(JSON.stringify(l))); },
        removeLayer(id) { capes.splice(capes.findIndex((l) => l.id === id), 1); }, moveLayer(id, abans) { const [l] = capes.splice(capes.findIndex((x) => x.id === id), 1); capes.splice(capes.findIndex((x) => x.id === abans), 0, l); },
        setPaintProperty(id, k, v) { (de(id).paint = de(id).paint || {})[k] = v; }, setLayoutProperty(id, k, v) { (de(id).layout = de(id).layout || {})[k] = v; },
        on(q, f) { (oients[q] = oients[q] || []).push(f); }, once() {}, off(q, f) { oients[q] = (oients[q] || []).filter((x) => x !== f); }, isMoving: () => false, isSourceLoaded: (id) => carregades.has(id), triggerRepaint() {}, getCanvasContainer: el };
      const visibles = () => capes.filter((l) => /neu/.test(l.id) && (l.layout || {}).visibility !== 'none' && (l.paint || {})['raster-opacity'] !== 0).map((l) => l.id.replace(/\d+$/, '')).join();
      const ctx = vm.createContext({ console: { warn() {} }, document: { createElement: el, head: el() }, performance, setTimeout, clearTimeout, requestAnimationFrame: () => 0, cancelAnimationFrame() {} });
      const { creaCompara } = vm.runInContext(llegeix('neu3d-compara.js').replace(/^export /gm, '') + '\nposaRetall = () => () => {}; ({ creaCompara })', ctx);
      const setm = ['2024-12-15', '2025-12-14', '2026-12-13'].map((d) => ({ d, f: d + '.png', neu_ha: 1000 })), f = (sources) => sources.forEach((id) => carregades.add(id));
      const nova = creaCompara({ mapa, caixa: el(), E: { capa: 'cap', clau: 'avui', regions: [] }, capes: { _tl: { temporades: { t: setm }, limits: [] } }, LANG: 'ca', minVist: 0.9, enviaCapa() {}, oblida() {}, urlNeu: (k) => 'neu://' + k, pendents: () => false, incompletes: new Set(), viu: () => estat.viu,
        lleuger() {}, detall() {}, dataL: String, nfL: String, nota: el(), canvia() {} }, {});
      const espera = (ms) => new Promise((ok) => setTimeout(ok, ms)), noves = () => Object.keys(fonts).filter((q) => q.startsWith('cmp-'));
      await pas({ nova, estat, visibles, noves, f, espera, falla: (id) => (oients.error || []).forEach((g) => g({ sourceId: id, error: 'x' })), capes });
    };
    await Promise.all([
      mon(async (m) => {
        await m.espera(250); assert.strictEqual(m.visibles(), 'neu', 'mentre es baixen les dues dates, el mapa ha de seguir com era'); assert.strictEqual(m.noves().length, 2);
        m.f(m.noves().slice(0, 1)); await m.espera(250); assert.strictEqual(m.visibles(), 'neu', 'amb una sola data a punt, encara no');
        m.f(m.noves()); const c = await m.nova; assert.strictEqual(m.visibles(), 'cmp-neu-b,cmp-neu-a');
        c.posaData('a', '2024-12-15'); await m.espera(250); assert.strictEqual(m.visibles(), 'cmp-neu-b,cmp-neu-a', 'la data vella es queda fins que la nova és sencera'); assert.strictEqual(c.estat.a, '2025-12-14'); assert.strictEqual(m.noves().length, 3);
        m.f(m.noves()); await m.espera(400); assert.strictEqual(c.estat.a, '2024-12-15'); assert.strictEqual(m.noves().length, 2, 'la data vella s\'ha de deixar anar');
        c.posaData('b', '2025-12-14'); await m.espera(100); m.falla(m.noves().at(-1)); await m.espera(200); assert.strictEqual(c.estat.b, '2026-12-13', 'si una data falla, es queda la d\'abans'); assert.strictEqual(m.visibles(), 'cmp-neu-b,cmp-neu-a');
        let tancada = false; const t = c.abansDeTancar(() => true).then(() => { tancada = true; }); await m.espera(250); assert(!tancada && m.visibles() === 'cmp-neu-b,cmp-neu-a', 'en tancar, la cortina es queda fins que torna la neu de sempre');
        m.f(['neu']); await t; c.tanca(); assert.strictEqual(m.visibles(), 'neu'); assert(!m.capes.some((l) => l.id.startsWith('cmp-')) && !m.noves().length, 'en tancar no pot quedar res');
      }),
      mon(async (m) => { await m.espera(100); m.falla(m.noves()[0]); assert.strictEqual(await m.nova, null); assert.strictEqual(m.visibles(), 'neu'); assert(!m.noves().length, 'si falla, no pot quedar cap capa'); }),
      mon(async (m) => { await m.espera(100); m.estat.viu = false; assert.strictEqual(await m.nova, false); assert.strictEqual(m.visibles(), 'neu'); assert(!m.noves().length); }),
    ]);
  }
  {
    const { filaGruix, peuAllaus } = modul('neu3d-punt.js', 'filaGruix, peuAllaus');
    for (const LANG of ['ca', 'es', 'en']) {
      const c = { LANG, nfL: String, dataL: () => '15 des.' }, f = (v) => filaGruix(v, c).val + '|' + filaGruix(v, c).nota;
      const v = { g: 33, vist: 1, nou: false, p10: 10, p90: 75, alt: 2300 };
      assert(/35\u00a0cm/.test(f(v)) && /10 .* 75\u00a0cm/.test(f(v)), LANG + ': el gruix porta sempre el marge');
      assert(!/undefined|\{|\.\./.test(f(v) + f({ ...v, nou: true, data: 'x' }) + f({ ...v, g: 0 }) + f('no') + f('falla') + f('pendent') + peuAllaus(c, '', true)), LANG + ': falta un text');
      // Per què és menys fiable: els mateixos motius, amb les mateixes paraules, que la fitxa dels mapes 2D (MOTIUS, gruix.js, i les traduccions)
      const mots = vm.runInNewContext('(' + /var MOTIUS = (\{[\s\S]*?\});/.exec(fs.readFileSync('gruix.js', 'utf8'))[1] + ')'), trad = LANG === 'ca' ? null : JSON.parse(fs.readFileSync('i18n/' + LANG + '.json', 'utf8'));
      const net = (x) => x.replace(/\u00a0/g, ' '), busca = (o, k) => { for (const q of Object.keys(o)) { if (net(q) === k) { return o[q]; } if (o[q] && typeof o[q] === 'object') { const r = busca(o[q], k); if (r) { return r; } } } return null; };
      Object.keys(mots).forEach((k) => { const vol = trad ? busca(trad, net(mots[k])) : mots[k]; assert(vol && net(f({ ...v, mot: +k })).includes(net(vol)), LANG + ': motiu ' + k + ' diferent del mapa 2D: ' + vol); });
      // Un dia passat, si el satèl·lit hi veu neu, el gruix no pot dir que no n'hi ha ni que és neu nova (25-12-2026)
      const g0 = (neu, w) => { const r = filaGruix({ ...v, ...w }, c, true, neu); return r.val + '|' + r.nota; };
      assert.notStrictEqual(g0('neu', { g: 0, vist: 0 }), g0('sense', { g: 0, vist: 0 }), LANG + ': amb neu a la imatge, «menys de 5 cm» i no «cap»');
      assert(g0('sense', { nou: true, data: 'x' }).split('|')[1] && !g0('clapes', { nou: true, data: 'x' }).split('|')[1], LANG + ': la neu que ja es veia no és neu nova');
      assert(/BETA/.test(filaGruix(v, c).nom), LANG + ': el gruix és una estimació i ho ha de dir');
      assert(peuAllaus(c).includes('bpa.icgc.cat') && peuAllaus(c).includes('Geoindex-Allaus'), LANG + ': les allaus remeten a l\'ICGC');
      assert(peuAllaus(c, '<a href="https://www.meteo.ad/estatneu">x</a>').includes('meteo.ad') && !peuAllaus(c, 'x').includes('bpa.icgc.cat'), LANG + ': una altra regió porta la seva font');
    }
    const v = /punt\.js\?v=\d+/.exec(llegeix('neu3d-punt.js'))[0];
    assert(llegeix('index.html').includes("'" + v + "'"), 'neu3d-punt.js ha de baixar el mateix ' + v + ' que la portada');
  }
  {
    // El comparador agafa de cada altra regió el mapa més proper, i cap de més lluny d'una setmana (25-12-2026: hi sortia buida)
    const t = llegeix('neu3d-compara.js'), dies = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;
    const mapaRegio = vm.runInNewContext(/const mapaRegio = (.*);/.exec(t)[1], { dies, Object });
    const R = { idx: { temporades: { 2026: [{ d: '2026-12-13', f: 'a' }, { d: '2026-12-20', f: 'b' }, { d: '2026-12-24', f: 'c' }, { d: '2026-12-26', f: 'd', amaga: 1 }] } } };
    assert.deepStrictEqual(['2026-12-25', '2026-12-19', '2026-12-31', '2027-01-01'].map((d) => (mapaRegio(R, d) || {}).f), ['c', 'b', 'c', undefined]);
    assert.strictEqual(mapaRegio({}, '2026-12-25') || null, null);
    const nova = (tria, est, dies) => vm.runInNewContext('(' + /const mesNova = (.*);/.exec(t)[1] + ')()', { tria, ultima: '2026-12-15', E: { actual: { est }, regions: [{ dies }] } });
    assert.deepStrictEqual([nova({ a: '2025-12-14', b: '2026-12-15' }, { data: '2026-12-24' }, []), nova({ a: '2025-12-14', b: '2026-12-15' }, null, ['2026-12-25']), nova({ a: '2025-12-14', b: '2026-12-06' }, { data: '2026-12-24' }, []), nova({ a: '2025-12-14', b: '2026-12-15' }, null, ['2026-12-15'])], [true, true, false, false]);
  }
  {
    // Un dia passat: cada regió hi posa el mateix mapa setmanal que el Pirineu català i el rètol diu fins a quin dia arriba (30-12-2026: el 24 de
    // novembre portava neu de fins al 7 de desembre i res no ho deia). Sense el mateix, un de posterior hi posaria neu que encara no havia caigut
    const i = s.indexOf('function setmanaRegio('), j = s.indexOf('\n}\n', s.indexOf('function fontDia(')); assert(i > 0 && j > i, 'no trobo setmanaRegio i fontDia');
    const R = { setmanes: { '2026-11-22': [1], '2026-11-29': [2], '2026-12-06': [3] } }, cx = vm.createContext({ E: { regions: [R] }, Object, Math, window: {}, dataCat: (d) => d, diesEntre: (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5 });
    vm.runInContext(s.slice(i, j + 3), cx); const m = (d, setmana) => cx.setmanaRegio(R, { d, setmana });
    assert.deepStrictEqual([m('2026-11-24', '2026-11-29'), m('2026-12-02'), m('2026-12-08', '2026-12-08'), m('2026-11-20'), m('2026-12-14')], ['2026-11-29', '2026-11-29', '2026-12-06', '2026-11-22', null]);
    assert(/setmanal fins al 2026-11-29/.test(cx.fontDia({ d: '2026-11-24', setmana: '2026-11-29' })), 'el rètol ha de dir fins a quin dia arriba el mapa setmanal');
    assert(/^Sentinel-2.*altres regions, mapa setmanal fins al 2026-11-29/.test(cx.fontDia({ d: '2026-12-02' })), 'amb imatge pròpia, el rètol ha de dir què hi ha a les altres regions');
  }
  // Fluïdesa: mentre et mous, malla més grollera i repintats espaiats; en parar, tot sencer i res pendent
  {
    const lib = llegeix('vendor/maplibre/maplibre-gl.mjs');
    ['this.meshSize=128', 'this._meshCache[i]', '_stackDifference(e,t,n,r){', 'releaseRTT(e){for(let t in this._tiles)', '`sourceTiles`:`visibleLayers`',
      'this.projectedCamera=e,this.worldCoordinateHelper=t,this.terrain=n,', 'this.tileManagers[n].update(e,t,this.map.terrain)', 'n.size!==e&&(n.texture.update(', 'getVisibleCoordinates(e){return this.getRenderableIds(e).map('].forEach((x) => {
      assert(lib.includes(x), 'MapLibre ha canviat per dins (' + x + '): mira posaMalla, aprimaTerreny, espaiaFonts i posaTros a neu3d.js'); });
    const a = s.indexOf('const DPR = '), b = s.indexOf('const mediana = '); assert(a > 0 && b > a, 'no trobo la fluïdesa a neu3d.js');
    let mou = true, foto = true, ara = 1000, dif = 'sourceTiles', pinta = () => {}; const soltes = [], peces = {}, llenc = { width: 1000, height: 600 };
    for (const k of ['p', 'q']) { peces[k] = { tileID: { equals: () => k === 'p', isChildOf: () => false }, releaseRTT: () => soltes.push(k), rttObjects: [] }; }
    const tm = { _tiles: peces, releaseRTT: () => soltes.push('totes'), update: () => true }, T = { meshSize: 128, _meshCache: { m: 1 }, tileManager: tm }, rt = { _stackDifference: () => dif };
    const mapa = { terrain: T, painter: { renderToTexture: rt, render: () => pinta() }, isMoving: () => mou, triggerRepaint() {}, redraw() {}, _resizeInternal() {}, getCanvas: () => llenc, getPixelRatio: () => 1 };
    const f = vm.createContext({ mapa, MOBIL: false, RELLEU_GRAN: true, window: { devicePixelRatio: 1.25 }, localStorage: { getItem: () => null }, requestAnimationFrame() {}, performance: { now: () => ara }, Math, Set, navigator: { deviceMemory: 8 }, clearTimeout() {}, clearInterval() {}, setTimeout() {}, setInterval() {}, document: { hidden: false }, E: { fons: 'orto' }, fonsSencer: true, fotoASota: () => foto });
    vm.runInContext(s.slice(a, b) + '\nglobalThis.x = { posaNivell, buidaRepinta, repinta, NIVELLS_MOU, detall, zoomHD, pintaDetall, aturaDetall, midaTros, senseFoto, ritme, posaRitme, espaiaFonts, ajornades, zoomPeca, senseGrafica, fluid, malla, quiet, mallaPerTros, costatPx, resolucioDe };', f);
    const id = { isChildOf: () => false };
    assert.deepStrictEqual(Array.from(f.x.NIVELLS_MOU.slice(-3), (n) => [n.quadre, n.max, n.pr, n.tros || 1024]), [[10, 64, 0.75, 1024], [16, 32, 0.75, 512], [16, 24, 0.6, 512]]);
    // Versió lleugera: textures petites en moure's, i en parar es tornen a pintar totes senceres
    { const N = f.x.NIVELLS_MOU.length - 1; peces.q.rttObjects = [{ size: 512 }]; f.x.posaNivell(N); assert.strictEqual(rt.rttSize, 512); assert.strictEqual(f.x.malla.max, 24);
      // Dibuixant-ho el processador, a pantalla gran la resolució mentre et mous encara baixa una mica més
      assert.deepStrictEqual([[1000, 600], [1536, 690], [1920, 970]].map(([w, h]) => { llenc.width = w; llenc.height = h; return +f.x.resolucioDe(f.x.NIVELLS_MOU[N]).toFixed(2); }), [0.6, 0.5, 0.45]); assert.strictEqual(f.x.resolucioDe(f.x.NIVELLS_MOU[1]), 1.25);
      f.x.posaNivell(0); assert.strictEqual(rt.rttSize, 1024); assert.deepStrictEqual([...f.x.repinta.cua], ['q']); assert.deepStrictEqual([f.x.malla.quadre, f.x.malla.max], [4, 240]); f.x.repinta.cua.clear(); peces.q.rttObjects = [];
      // En moure's, cada font calcula les peces per torns; el relleu, sempre, i en parar, totes
      const fets = {}, font = (k) => ({ _updated: true, _sourceLoaded: true, update() { fets[k] = (fets[k] || 0) + 1; } });
      let fons = 0; const P = mapa.painter; P.terrainFacilitator = { depthDirty: false }; P.maybeDrawDepth = () => { fons++; };
      mapa.style = { tileManagers: { dem: font('dem'), neu: font('neu'), orto: font('orto'), llocs: font('llocs') } }; f.x.espaiaFonts(); f.x.espaiaFonts();
      // La fondària del terreny, a cada fotograma; si va just i es mou, un sí i un no; i sempre que el terreny ha canviat
      { const deu = (nivell, brut) => { fons = 0; f.x.posaNivell(nivell); f.x.fluid.nivell = nivell; P.terrainFacilitator.depthDirty = brut; for (let i = 0; i < 10; i++) { f.x.ritme.quadre++; P.maybeDrawDepth(); } return fons; }, abans = f.x.fluid.nivell;
        assert.deepStrictEqual([deu(2, false), deu(3, false), deu(3, true), deu(0, false)], [10, 5, 10, 10]); mou = false; assert.strictEqual(deu(3, false), 10); mou = true; f.x.fluid.nivell = abans; }
      const quadres = (n) => { for (const k in fets) { delete fets[k]; } for (let i = 0; i < n; i++) { Object.values(mapa.style.tileManagers).forEach((g) => g.update(1, 2, 3)); f.x.ritme.quadre++; f.x.ajornades.length = 0; } return [fets.dem, fets.neu, fets.orto, fets.llocs]; };
      f.x.posaNivell(1); f.x.posaRitme(12); assert.deepStrictEqual(quadres(12), [12, 4, 4, 2]); assert.strictEqual(f.x.ritme.pausa, 150); f.x.posaRitme(60); assert.strictEqual(f.x.ritme.pausa, 480);
      assert.strictEqual(mapa.style.tileManagers.neu.projectedCamera, 1); mou = false; assert.deepStrictEqual(quadres(12), [12, 12, 12, 12]); mou = true; f.x.posaRitme(12);
      // Si entra a la vista un tros de terreny sense pintar, les fonts de prop es posen al dia en el mateix fotograma; si ja té pintura, no cal
      { const g = mapa.style.tileManagers, un = () => { quadres(0); Object.values(g).forEach((x) => x.update(1, 2, 3)); tm.update(); f.x.ritme.quadre++; return ['dem', 'neu', 'orto', 'llocs'].map((k) => fets[k] || 0); };
        tm._renderableTilesKeys = ['q']; peces.q.rttObjects = []; { const l = Array.from({ length: 6 }, un); assert.deepStrictEqual([0, 1, 2, 3].map((k) => l.reduce((n, x) => n + x[k], 0)), [6, 6, 6, 1]); } assert.strictEqual(f.x.ajornades.length, 0);
        peces.q.rttObjects = [{ size: 1024 }]; const l = Array.from({ length: 6 }, un); assert.deepStrictEqual([0, 1, 2, 3].map((k) => l.reduce((n, x) => n + x[k], 0)), [6, 2, 2, 1]); peces.q.rttObjects = []; }
      // En dibuixar, les peces que es veuen de cada font es trien un cop (dos si té rètols, que van en un altre ordre); fora del dibuix, sempre de nou
      { let n = 0; const vist = [], G = (type) => ({ ...font('x'), _source: { type }, getRenderableIds(r) { n++; return [type + !!r]; } }), a = G('raster'), g = G('geojson'), torna = () => { [a, g].forEach((x) => [false, true, undefined].forEach((r) => vist.push(x.getRenderableIds(r)[0]))); };
        mapa.style.tileManagers = { a, g }; f.x.espaiaFonts(); f.x.espaiaFonts(); torna(); assert.strictEqual(n, 6); n = 0; vist.length = 0; pinta = torna; mapa.painter.render(); assert.strictEqual(n, 3); mapa.painter.render(); assert.strictEqual(n, 6);
        assert.deepStrictEqual(vist.slice(0, 6), ['rasterfalse', 'rasterfalse', 'rasterfalse', 'geojsonfalse', 'geojsontrue', 'geojsonfalse']); }
      // El zoom de cada peça és el mateix que calcula MapLibre, amb la seva fórmula copiada aquí tal com és
      { assert(/\(9\.314,3\)/.test(lib) && lib.includes('Math.max(.5,Math.cos('), 'MapLibre ha canviat com tria el zoom de les peces: mira zoomPeca a neu3d.js');
        const rad = (x) => x * Math.PI / 180, lg = Math.log2, int = (p, a, b) => { let v = 0; for (let i = 0; i < 10; i++) { v += (b - a) / 10 * Math.pow(Math.cos(a + (i + 0.5) / 10 * (b - a)), p); } return v; };
        const seva = (n, r, i, a, o) => { const p = 2 * ((9.314 - 1) / lg(Math.cos(rad(89.25 - o)) / Math.cos(rad(89.25))) - 1), c = Math.acos(i / a), l = 2 * int(p - 1, 0, rad(o / 2)), u = Math.min(rad(89.25), c + rad(o / 2)), d = Math.min(u, c - rad(o / 2)), q = int(p - 1, d, u);
          return n + lg(a / Math.hypot(r, i) / Math.max(0.5, Math.cos(rad(o / 2)))) + p * lg(Math.cos(Math.atan(r / i))) / 2 - lg(Math.max(1, q / l / 3)) / 2; };
        let pitjor = 0; for (const inc of [0, 35, 60, 75, 85]) { for (const fov of [20, 36.87, 60]) { for (const d of [0, 0.3, 1, 4, 30]) { const centre = 0.0013, alt = centre * Math.cos(rad(inc)); pitjor = Math.max(pitjor, Math.abs(f.x.zoomPeca(14.3, d * centre, alt, centre, fov) - seva(14.3, d * centre, alt, centre, fov))); } } }
        assert(pitjor < 1e-9, 'zoomPeca no dona el mateix que MapLibre: ' + pitjor); }
      // MapLibre demana dos cops per fotograma el mateix càlcul del relleu: només es fa un, i si canvia res es torna a fer
      { const g = font('dem2'); let n = 0; g.update = () => { n++; }; g.usedForTerrain = true; mapa.style.tileManagers = { dem: g }; f.x.espaiaFonts();
        const cam = {}, ter = {}; g.update(cam, 1, ter); g.update(cam, 1, ter); assert.strictEqual(n, 1); g.update(cam, 1, {}); assert.strictEqual(n, 2); f.x.ritme.quadre++; g.update(cam, 1, ter); assert.strictEqual(n, 3); }
      // Un ordinador sense targeta gràfica comença amb la versió lleugera; els altres, no
      const gl = (nom) => ({ getExtension: () => ({ UNMASKED_RENDERER_WEBGL: 1 }), getParameter: () => nom });
      ['ANGLE (Intel, Intel(R) UHD Graphics (0x9BC4) Direct3D11)', 'ANGLE (NVIDIA, NVIDIA T1000)', 'Apple GPU', 'Adreno (TM) 619', 'Mali-G57'].forEach((n) => { f.x.senseGrafica(gl(n)); assert.strictEqual(f.x.fluid.nivell, 2, n); });
      f.x.senseGrafica(gl('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)))')); assert.strictEqual(f.x.fluid.nivell, N);
      assert.strictEqual(f.x.quiet().max, 128, 'sense targeta gràfica, la malla fina tampoc amb el mapa quiet: cada repintat trigaria segons'); f.x.fluid.nivell = 1; assert.strictEqual(f.x.quiet().max, 240); f.x.posaRitme(12); }
    f.x.posaNivell(1);
    assert.strictEqual(rt._stackDifference(), 'sourceTiles'); f.x.buidaRepinta(); assert.strictEqual(rt._stackDifference(), 'none');   // un, i pausa
    dif = 'visibleLayers'; assert.strictEqual(rt._stackDifference(), 'visibleLayers'); dif = 'sourceTiles';                           // canviar de capa no espera mai
    tm.releaseRTT(id); f.x.buidaRepinta(); assert.deepStrictEqual(soltes, []);
    ara += 1000; f.x.buidaRepinta(); assert.deepStrictEqual(soltes, ['p']);
    // Per lent que vagi, un tros pintat sense la neu passa davant i no s'espera més de 150 ms: semblaria un vessant pelat
    { f.x.posaRitme(150); const ple = { fingerprint: { _tileKeys: 'neu:a;orto-lluny:b' } }, pelat = { fingerprint: { _tileKeys: 'orto-lluny:b' } }; mapa.style = { tileManagers: { neu: { used: true } } };
      peces.p.rttObjects = [ple]; peces.q.rttObjects = [pelat]; soltes.length = 0; f.x.repinta.cua.clear(); f.x.repinta.cua.add('p').add('q'); f.x.repinta.ultim = ara; f.x.repinta.seguent = ara + 1200;
      ara += 100; f.x.buidaRepinta(); assert.deepStrictEqual(soltes, []); ara += 60; f.x.buidaRepinta(); assert.deepStrictEqual(soltes, ['q']); ara += 160; f.x.buidaRepinta(); assert.deepStrictEqual(soltes, ['q']);
      ara += 1200; f.x.buidaRepinta(); assert.deepStrictEqual(soltes, ['q', 'p']); assert(lib.includes('.used=!0'), 'MapLibre ha canviat per dins: mira senseNeu a neu3d.js');
      f.x.posaRitme(12); mapa.style = null; peces.p.rttObjects = []; peces.q.rttObjects = []; soltes.length = 0; soltes.push('p'); ara += 1000; }
    tm.releaseRTT(id); mou = false; f.x.posaNivell(0); f.x.buidaRepinta();
    assert.deepStrictEqual(soltes, ['p', 'p']); assert.strictEqual(f.x.repinta.cua.size, 0);
    assert.strictEqual(rt._stackDifference(), 'sourceTiles');
    tm.releaseRTT(id); assert.strictEqual(soltes.at(-1), 'totes');
    // La foto no desapareix mai: n'hi ha una de tot el Pirineu a sota, i un tros pintat sense cap foto es repinta sense fer cua
    { mou = true; f.x.posaNivell(1); const pintat = (k) => ({ fingerprint: { _tileKeys: k } }), nu = pintat('neu:a;orto:b'), vestit = pintat('neu:a;orto:b;orto-lluny:c');
      assert(lib.includes('this._tileKeys=Object.keys(e).sort().map(t=>`${t}:'), 'MapLibre ha canviat per dins: mira senseFoto a neu3d.js');
      assert(f.x.senseFoto([nu]) && !f.x.senseFoto([vestit]) && !f.x.senseFoto([]));
      foto = false; assert(!f.x.senseFoto([nu])); foto = true;   // si encara no ha baixat, no serveix de res repintar
      // Es demana des del principi i no al primer repòs, que no arriba si no pares de moure't
      assert(/mapa\.once\('style\.load', posaFotoPirineu\);/.test(s) && !/once\('idle'[^\n]*posaFotoPirineu/.test(s), 'la foto de sota s\'ha de demanar en obrir el mapa');
      f.x.repinta.seguent = ara + 100; assert.strictEqual(rt._stackDifference(0, vestit), 'none'); assert.strictEqual(rt._stackDifference(0, nu), 'sourceTiles');
      peces.p.rttObjects = [nu]; soltes.length = 0; f.x.repinta.cua.clear(); tm.releaseRTT(id); assert.deepStrictEqual(soltes, ['p']); assert.strictEqual(f.x.repinta.cua.size, 0);
      peces.p.rttObjects = [vestit]; tm.releaseRTT(id); assert.deepStrictEqual(soltes, ['p']); assert.strictEqual(f.x.repinta.cua.size, 1);
      const w = fs.readFileSync('img/fons-regions/pirineu.webp'); assert(w.length > 3e4 && w.length < 1e5, 'la foto de sota ha de ser lleugera: es demana mentre el mapa s\'obre'); mou = false; f.x.repinta.cua.clear(); }
    // Detall amb el mapa quiet: en una pantalla normal no es fa mai; en una de densa, textures grans d'una en una, amb límit, i res en moure's
    ['this.rttSize=t.tileManager.tileSize*t.qualityFactor', 'r.acquireRTT(i,e,this.rttSize)', '_rttObjectRecyclePool=[]', 'calculateTileZoom:this._source.calculateTileZoom', 'pause(){this._paused=!0}', 'this._source.hasTile&&(r=r.filter(e=>this._source.hasTile(e)))'].forEach((x) => {
      assert(lib.includes(x), 'MapLibre ha canviat per dins (' + x + '): mira el detall en repòs a neu3d.js'); });
    assert.strictEqual(f.x.detall.max, 0);
    assert.strictEqual(f.x.zoomHD(16, 300, 0, 100), 0); 
    const cam = { getZoom: () => 14, getPitch: () => 0, getBearing: () => 0, getCenter: () => 0, getContainer: () => ({ clientHeight: 700 }), getCanvas: () => ({ height: 700 }), getPixelRatio: () => 1, getVerticalFieldOfView: () => 36.87 };
    const n = Math.pow(2, 14), tros = (x) => { const o = { tileID: { canonical: { z: 14, x, y: 8000 } }, rttObjects: [{ size: 1024 }], releaseRTT() { this.rttObjects = [{ size: rt.rttSize }]; } }; return o; };
    const trossos = Array.from({ length: 12 }, (_, i) => tros(8000 + i)); let despres = null;
    Object.assign(mapa, cam, { once: (e, fn) => { despres = fn; } }); mapa.painter._rttObjectRecyclePool = [{ size: 2048, texture: { destroy: () => soltes.push('memoria') } }, { size: 1024 }];
    tm.getRenderableTiles = () => trossos; tm._tiles = Object.assign({}, trossos); rt.rttSize = 1024;
    vm.runInContext("ml = { MercatorCoordinate: { fromLngLat: () => ({ x: " + 8000.5 / n + ", y: " + 8000.5 / n + " }) } }; mapa.style = null;", f);
    const g2 = vm.createContext(Object.assign({}, f, { window: { devicePixelRatio: 3 }, MOBIL: true, RELLEU_GRAN: false }));
    vm.runInContext(s.slice(a, b) + '\nglobalThis.x = { detall, pintaDetall, aturaDetall, midaTros, zoomHD, ajustaHD };', g2);
    for (let z = 14; z < 15; z += 0.1) { const peca = Math.round(g2.x.zoomHD(z + 3, 100, 0, 100)), dens = Math.pow(2, peca - z - 1) / 3; assert(dens >= 0.79 && dens < 1.61, 'foto per píxel: ' + dens); }
    assert.strictEqual(g2.x.detall.max, 6); g2.x.detall.actiu = true; mou = true; g2.x.pintaDetall(); assert.strictEqual(trossos.filter((q) => g2.x.midaTros(q) > 1024).length, 0);
    mou = false; for (let i = 0; i < 20; i++) { g2.x.pintaDetall(); if (despres) { despres(); despres = null; } assert.strictEqual(rt.rttSize, 1024); }
    const grans = trossos.filter((q) => g2.x.midaTros(q) > 1024).length; assert(grans >= 1 && grans <= 6, 'textures grans: ' + grans);
    assert.strictEqual(soltes.at(-1), 'memoria'); assert.strictEqual(mapa.painter._rttObjectRecyclePool.length, 1);
    // Cap peça de la capa fina més grollera que les que es demanen: taparia la foto bona amb una de borrosa
    { const font = {}; let rang = null, opac = false; g2.FILTRES = { 'orto-hd': () => !opac }; Object.assign(mapa, { getSource: () => font, setLayerZoomRange: (id, p, q) => { rang = [p, q]; } }); g2.x.ajustaHD();
      const vol = Math.round(g2.x.zoomHD(14 + 3, 125, 0, 100)); assert.strictEqual(font.minzoom, vol); assert(!font.hasTile({ canonical: { z: vol - 1 } }) && font.hasTile({ canonical: { z: vol } })); assert(rang[0] < 14 && rang[1] > 14 && rang[1] < 15);
      opac = true; assert(!font.hasTile({ canonical: { z: vol } }), 'sota la foto pròpia, la capa fina no es demana'); }
    g2.x.aturaDetall(); assert.strictEqual(g2.x.detall.actiu, false);
    assert(/function demanaDetall\(\) \{[\s\S]{0,300}\|\| comparant \|\|/.test(s) && /const FORA = \{ 'orto-hd': 1/.test(fs.readFileSync('neu3d-compara.js', 'utf8')), 'amb la cortina oberta no hi ha d\'haver detall en repòs');
  }
  // ---------- El que va trobar la segona auditoria (27-12-2026) ----------
  { const T3 = llegeix('neu3d-tesseles.js'), M3 = llegeix('neu3d-moviment.js'), noms = JSON.parse(llegeix('dades/refugis.json')).refugis.map((r) => r[0]);
    assert(!/AbortSignal\.timeout/.test(T3), 'AbortSignal.timeout compta la baixada sencera (amb poca cobertura la tallava) i no existeix al Chrome 94-102: baixa()');
    // Una baixada lenta però viva s'acaba; una d'encallada es talla
    const temps = new Map(); let id = 0, ara = 0; const avanca = (ms) => { ara += ms; for (const [k, [quan, f]] of [...temps]) { if (quan <= ara) { temps.delete(k); f(); } } };
    const xarxa = (trossos, cada) => (u, { signal }) => Promise.resolve({ ok: true, headers: { get: () => 'x' }, body: { getReader: () => ({ read: () => { if (signal.aborted) { return Promise.reject(new Error('tallada')); } avanca(cada); return signal.aborted ? Promise.reject(new Error('tallada')) : Promise.resolve(trossos-- > 0 ? { value: new Uint8Array(10) } : { done: true }); } }) } });
    const v = vm.createContext({ self: {}, URL, console, AbortController, Blob, setTimeout: (f, ms) => { temps.set(++id, [ara + ms, f]); return id; }, clearTimeout: (k) => temps.delete(k) }); vm.runInContext(T3, v);
    v.fetch = xarxa(20, 10000); assert.strictEqual((await vm.runInContext("baixa('a')", v)).size, 200, 'una baixada de 200 s que no s\'atura ha d\'arribar sencera');
    v.fetch = xarxa(20, 30000); await assert.rejects(vm.runInContext("baixa('a')", v), 'sense rebre res durant 25 s, es talla');
    // Una peça del treballador que no arrenca es torna a provar sempre: mai no es dona per morta
    assert(/Math\.min\(30000, 1500 \* 2 \*\* T\.intents\+\+\)/.test(s) && !/T\.intents > 2/.test(s));
    const tros = (de, fins) => { const i = s.indexOf(de); assert(i > 0, 'no trobo ' + de); return s.slice(i, s.indexOf(fins, i)); };
    const nomRefugi = vm.runInNewContext(tros('const nomRefugi = ', '\n') + '\nnomRefugi'), curts = noms.map((n) => nomRefugi(n));
    for (const n of ['Besines', 'Cortalets', 'Restanca', 'Colomèrs', "L'Arp", 'Ardericó', 'Rasos de Peguera']) { assert(curts.includes(n), 'refugi «' + n + '»: ' + curts.join(', ')); }
    assert(curts.every((n) => /^[\p{Lu}\d]/u.test(n) && !/^S |[«»]/.test(n)));
    // Una ruta sense dades de pendent no pot dir «cap tram»
    const resum = (pmax) => { const el = {}, $ = (k) => (el[k] = el[k] || { querySelector: () => null }), r = vm.createContext({ $, t: (x) => x, nf: (x) => String(Math.round(x)), kmTxt: (x) => x + ' m', E: { avuiData: '2026-12-24' }, dataCat: (x) => x, dibuixaPerfil() {}, ruta: { nom: 'x', clau: 'avui', dies: [], m: pmax.map((p, i) => ({ d: i * 25, alt: 2000, neu: 'neu', pmax: p })) } });
      vm.runInContext(tros('function resumRuta', '\nfunction dibuixaPerfil') + '\nresumRuta()', r); return el['n3-ruta-xifres'].innerHTML.split('Terreny de 30° o més')[1]; };
    assert(/no se sap/.test(resum([null, null, null])) && !/cap tram/.test(resum([null, null, null])));
    assert(/cap tram/.test(resum([10, 10, 10])) && !/sense dades/.test(resum([10, 10, 10])));
    assert(/cap tram <small>sense dades de 25 m/.test(resum([10, 10, null])) && /<b>25 m .*sense dades de 25 m/.test(resum([10, 35, null])));
    // El gra de la neu: si alguna peça no ha tingut l'ortofoto a temps es torna a demanar, però no per sempre
    // I només la que falta: refer-les totes buidava la neu ja vista, i en tornar a un lloc s'havia de tornar a calcular
    { const E = { film: false, mode: 'real', capa: 'cap' }, gra = { peces: new Set(['neu://avui/real0/14/1/1', 'neu://avui/real0/14/9/9']), cops: new Map(), refent: new Map(), obert: false, tic: 0 }, refetes = [];
      const peca = (x) => ({ state: 'loaded', tileID: { key: 'k' + x, canonical: { z: 14, x, y: x } } }), una = peca(1); let mou = false;
      const g = { _source: { tiles: ['neu://avui/real0/{z}/{x}/{y}'] }, _inViewTiles: { getAllTiles: () => [una, peca(2)] }, _reloadTile: (k, com) => { refetes.push(k + com); } }, foto = { _source: { tiles: ['https://x/{z}/{x}/{y}'] }, _inViewTiles: { getAllTiles: () => [peca(1)] } };
      const f = new Function('E', 'gra', 'mapa', 'performance', 'clearTimeout', tros('const adrecaNeu', 'function posaGra') + tros('function posaGra', '\n}\n') + '\n}\nreturn posaGra;')(E, gra, { isMoving: () => mou, style: { tileManagers: { neu: g, foto } } }, performance, () => {});
      f(); assert.strictEqual(refetes.length, 0, 'mentre el mapa s\'obre, no'); gra.obert = true; mou = true; f(); assert.strictEqual(refetes.length, 0, 'en moure\'s, tampoc'); mou = false;
      E.film = true; f(); E.film = false; una.refent = true; f(); una.refent = false; assert.strictEqual(refetes.length, 0, 'ni amb l\'hivern en moviment, ni la que ja s\'està refent');
      f(); assert.deepStrictEqual(refetes, ['k1reloading'], 'només la peça que es veu i no té el gra'); assert(gra.refent.has('neu://avui/real0/14/1/1'));
      for (let i = 0; i < 12; i++) { f(); } assert.strictEqual(refetes.length, 3, 'sense ortofoto no s\'ha de demanar per sempre'); gra.cops.clear(); f(); assert.strictEqual(refetes.length, 4, 'quan et mous, es torna a provar');
      gra.peces.delete('neu://avui/real0/14/1/1'); gra.cops.clear(); f(); assert.strictEqual(refetes.length, 4);
      assert(!/refesNeu|setTiles/.test(tros('function posaGra', '\n}\n')) && /'moveend', \(\) => \{ gra\.cops\.clear\(\); demanaGra\(\); \}/.test(s) && /style\.load', \(\) => \{ posaIcones\(\); triaPeces\(\); guardaPeces\(\);/.test(s)); }
    // iPhone a pantalla completa: ni el títol ni els botons no poden quedar sota la mossa o la barra d'inici
    { const h = llegeix('neu3d.html'), sencera = /\.n3-escena-caixa:is\(:fullscreen,\.maplibregl-pseudo-fullscreen\)\{([^}]*)\}/.exec(h);
      assert(sencera && ['t:env(safe-area-inset-top', 'b:env(safe-area-inset-bottom'].every((x) => sencera[1].includes('--sa-' + x)) && ['l:env(safe-area-inset-left', 'r:env(safe-area-inset-right'].every((x) => h.includes('--sa-' + x)), 'pantalla completa sense els marges segurs de l\'iPhone');
      for (const c of ['.n3-cerca{', '.n3-eines{', '.maplibregl-ctrl-top-right{z-index', '.maplibregl-ctrl-bottom-right{z-index', '.n3-escena-caixa .n3-dates{', '.n3-panell{']) { const k = h.indexOf(c); assert(k > 0 && /var\(--sa-/.test(h.slice(k, h.indexOf('}', k))), c + ' no respecta els marges segurs'); } }
    // L'aire, els rètols i les fitxes
    assert(!/client(Height|Width)|offset(Height|Width)|getBoundingClientRect/.test(tros('function posaAire', '\n}\n')), 'l\'aire es calcula a cada fotograma: no pot demanar mides a la pàgina, que s\'hauria de recalcular sencera');
    { const lib = llegeix('vendor/maplibre/maplibre-gl.mjs'), F = /const AIRE_F = '([^']+)', AIRE_V = '([^']+)';/.exec(s); assert(F && [F[1], F[2], 'in vec2 v_texture_pos;', 'out vec2 v_texture_pos;', 'releaseAllRTT(){', 'setMaxParallelImageRequests'].every((x) => lib.includes(x)), 'MapLibre ha canviat per dins: mira posaAire i aprimaTerreny a neu3d.js'); }
    assert(/if \(im === null && estat === 'sense'\) \{ estat = null; \}/.test(s), 'fora d\'on es mira la neu, la fitxa no pot dir «Sense neu»');
    assert(/gruixCim\(ref \? null : L,/.test(s), 'el refugi de Certascan agafava el gruix del pic de Certascan');
    assert(/abast\(e\.point\) > 3 \? \{ zoom \}/.test(s) && /> 1 \? \{ around: 'center', movement: 'linear' \}/.test(s), 'a l\'horitzó, ni el gir ni el doble clic no s\'ancoren al punt');
    assert(/E\.film = false; ctx\.rotulLlum\(\);/.test(M3) && /ctx\.pendents\(clau\(i\)\)/.test(M3)); }
  console.log('Mapa 3D, relleu, cua de tessel·les, cortina i fluïdesa: correcte');
})().catch((e) => { console.error(e); process.exit(1); });
