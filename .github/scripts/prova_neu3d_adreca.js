// L'adreça de la font de la neu ha de ser sempre la del dia i la llum que hi ha triats (urlNeu(E.clau)): tesselaNeuAra, senseGra i triaData s'hi refien. Quan no ho és, cada peça es
// calcula dos cops, es queda sense gra i, tornant a avui, el mapa ensenya la neu d'un altre dia.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const s = fs.readFileSync(path.join(process.argv[2] || path.join(__dirname, '../..'), 'neu3d.js'), 'utf8');
const tros = (a, b) => { const i = s.indexOf(a); assert(i >= 0, 'no trobo ' + a); const j = s.indexOf(b, i + a.length); assert(j > i, 'no trobo el final de ' + a); return s.slice(i, j + b.length); };
function pagina(retol) {   // retol: amb el rètol de la data de debò
  const res = () => {}, el = { classList: { toggle: res, add: res, remove: res, contains: () => false }, hidden: false, innerHTML: '' }, escolta = {};
  const cx = vm.createContext({ E: { clau: 'avui', mode: 'real', capa: 'cap', ara: { d: '2026-12-15', ara: true } }, versioNeu: 0, neuPendent: () => false, performance, setTimeout, compara: null, ruta: null, LLUM: { az: 173.4, h: 24.1, ms: 0 }, Promise, Math, Object, Array, Map, Set,
    $: () => el, posaDia: (d) => (d.ara ? 'avui' : d.d), oblidaNeu: res, oblida: res, revisaPosant: res, rotul: {}, rotulAra: res, revisaRotul: res, dataAny: String, noVist: () => '', fontDia: () => '', barraActiva: res, desaURL: res, demanaGruix: res, carregaRuta: res,
    posaIcones: res, triaPeces: res, guardaPeces: res, espaiaFonts: res, posaFotoPirineu: res, rotulLlum: res, pintaLlum: res, calculaLlum: () => ({ az: cx.nova.az, h: cx.nova.h, ms: 1 }), refesNeu: () => { cx.refets++; cx.font.setTiles([cx.urlNeu(cx.E.clau)]); }, refets: 0, ...retol });
  cx.font = { posades: 0, _options: {}, serialize() { return { tiles: this._options.tiles.slice() }; }, setTiles(t) { this.posades++; this._options.tiles = t; } };
  cx.mapa = { estil: false, isSourceLoaded: () => true, getSource(id) { return this.estil && id === 'neu' ? cx.font : undefined; }, on: (q, f) => { (escolta[q] = escolta[q] || []).push(f); }, once: (q, f) => { (escolta[q] = escolta[q] || []).push(f); } };
  vm.runInContext(tros('const urlNeu = ', '\n').replace('const urlNeu', 'urlNeu') + tros(retol ? 'const ZOOM_TOTES = ' : 'let datesMirades = []', '\n}\n// ---------- Compara dues dates').replace(/\/\/ -+ Compara dues dates$/, '') + tros('function canviaLlum() {', '\n'), cx);
  cx.font._options.tiles = [cx.urlNeu('avui')];   // com la posa estil()
  s.split('\n').filter((l) => /^ {2}mapa\.(on|once)\('style\.load', /.test(l)).forEach((l) => vm.runInContext(l, cx));
  return { cx, estilLlest: () => { cx.mapa.estil = true; (escolta['style.load'] || []).forEach((f) => f({})); }, adreca: () => cx.font._options.tiles[0] };
}
let mal = 0; const prova = (nom, f) => { try { f(); console.log('be   ' + nom); } catch (e) { mal++; console.log('MAL  ' + nom + '\n     ' + String(e.message).split('\n').filter(Boolean).slice(0, 6).join('\n     ')); } };
prova('un dia triat abans que l\'estil hi sigui (enllaç #d=): la font és la d\'aquell dia', () => { const p = pagina(); p.cx.triaData(p.cx.E.ara); p.cx.triaData({ d: '2026-12-07' }); p.estilLlest(); assert.strictEqual(p.adreca(), p.cx.urlNeu('2026-12-07')); });
prova('i, tornant a avui, es torna a demanar la neu', () => { const p = pagina(); p.cx.triaData(p.cx.E.ara); p.cx.triaData({ d: '2026-12-07' }); p.estilLlest(); const n = p.cx.font.posades; p.cx.triaData(p.cx.E.ara); assert(p.cx.font.posades > n, 'setTiles no s\'ha cridat: queda la neu del 7 amb el rètol d\'avui'); assert.strictEqual(p.adreca(), p.cx.urlNeu('avui')); });
prova('obrint avui, no es demana dos cops', () => { const p = pagina(); p.cx.triaData(p.cx.E.ara); p.estilLlest(); assert.strictEqual(p.cx.font.posades, 0); });
prova('amb el mapa obert, canviar de dia', () => { const p = pagina(); p.estilLlest(); p.cx.triaData({ d: '2026-12-07' }); assert.strictEqual(p.adreca(), p.cx.urlNeu('2026-12-07')); p.cx.triaData(p.cx.E.ara); assert.strictEqual(p.adreca(), p.cx.urlNeu('avui')); });
prova('un canvi de llum de menys de 0,5°: l\'adreça no es mou', () => { const p = pagina(); p.estilLlest(); p.cx.nova = { az: 173.6, h: 24.1 }; p.cx.canviaLlum(); assert.strictEqual(p.cx.refets, 0); assert.strictEqual(p.adreca(), p.cx.urlNeu('avui')); });
prova('un canvi de llum de debò: es torna a demanar', () => { const p = pagina(); p.estilLlest(); p.cx.nova = { az: 190, h: 20 }; p.cx.canviaLlum(); assert.strictEqual(p.cx.refets, 1); assert.strictEqual(p.adreca(), p.cx.urlNeu('avui')); });
prova('molts canvis petits seguits s\'acaben veient', () => { const p = pagina(); p.estilLlest(); for (let k = 1; k <= 10; k++) { p.cx.nova = { az: 173.4 + 0.3 * k, h: 24.1 }; p.cx.canviaLlum(); } assert(p.cx.refets > 0, '3° de diferència i la neu encara té la llum del principi'); });
// El rètol de la data no pot anar davant de la neu: mentre la del dia triat no és sencera es veu la d'abans, també si entremig se sap de quin dia és la imatge del lloc (revisaRotul)
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function retol() {
  const res = () => {}, nou = () => { const c = new Set(); return { innerHTML: '', hidden: false, classList: { toggle: (k, si) => (si ? c.add(k) : c.delete(k)), contains: (k) => c.has(k) }, addEventListener: res, setAttribute: res }; }, els = {}; let pendent = false;
  const $ = (id) => (els[id] = els[id] || nou()), p = pagina({ $, neuPendent: () => pendent, datesRegions: () => '', TOT: {}, CT: { fora: 'fora' }, MIN_TAPAT: 5, txtNoVist: () => '', dataCat: (d) => d.slice(8), perdudes: new Set(), window: { quanImatge: () => ({ avui: false }), avisDada: res }, document: { querySelectorAll: () => [] }, imatgeA: () => espera(20).then(() => ({ data: '2026-12-15', tapat: 0 })) }), cx = p.cx;
  Object.assign(cx.E, { avuiData: '2026-12-15', actual: { data: '2026-12-15' }, regions: [] }); Object.assign(cx.mapa, { getCenter: () => ({ lat: 42.6, lng: 1 }), getZoom: () => 13 });
  const dada = $('n3-data'), diu = () => dada.innerHTML.replace(/<[^>]+>/g, ''), groc = () => dada.classList.contains('passat');
  cx.triaData({ d: '2026-12-07' }); p.estilLlest(); const vell = diu(); assert(/2026-12-07/.test(vell) && groc());
  pendent = true; cx.triaData(cx.E.ara); await espera(300);
  const mentre = [diu(), groc()]; pendent = false; await espera(300);
  return { vell, mentre, final: [diu(), groc()] };
}
(async () => {
  try {
    const r = await retol();
    assert.deepStrictEqual(r.mentre, [r.vell, true], 'mentre arriba la neu d\'avui, el rètol ja diu: ' + r.mentre[0]);
    assert(/15/.test(r.final[0]) && !/2026-12-07/.test(r.final[0]) && !r.final[1], 'al final: ' + r.final.join(' | groc: ')); console.log('be   el rètol canvia quan la neu ja és la del dia');
  } catch (e) { mal++; console.log('MAL  el rètol canvia quan la neu ja és la del dia\n     ' + String(e.message).split('\n')[0]); }
  console.log(mal ? mal + ' errors' : 'tot bé'); process.exit(mal ? 1 : 0);
})();
