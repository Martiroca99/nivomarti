// L'adreça de la font de la neu ha de ser sempre la del dia i la llum que hi ha triats (urlNeu(E.clau)): tesselaNeuAra, senseGra i triaData s'hi refien. Quan no ho és, cada peça es
// calcula dos cops, es queda sense gra i, tornant a avui, el mapa ensenya la neu d'un altre dia.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const s = fs.readFileSync(path.join(process.argv[2] || path.join(__dirname, '../..'), 'neu3d.js'), 'utf8');
const tros = (a, b) => { const i = s.indexOf(a); assert(i >= 0, 'no trobo ' + a); const j = s.indexOf(b, i + a.length); assert(j > i, 'no trobo el final de ' + a); return s.slice(i, j + b.length); };
function pagina() {
  const res = () => {}, el = { classList: { toggle: res, add: res, remove: res, contains: () => false }, hidden: false, innerHTML: '' }, escolta = {};
  const cx = vm.createContext({ E: { clau: 'avui', mode: 'real', capa: 'cap', ara: { d: '2026-12-15', ara: true } }, versioNeu: 0, neuPendent: () => false, performance, setTimeout, compara: null, ruta: null, LLUM: { az: 173.4, h: 24.1, ms: 0 }, Promise, Math, Object, Array, Map, Set,
    $: () => el, posaDia: (d) => (d.ara ? 'avui' : d.d), oblidaNeu: res, oblida: res, revisaPosant: res, rotulAra: res, revisaRotul: res, dataAny: String, noVist: () => '', barraActiva: res, desaURL: res, demanaGruix: res, carregaRuta: res,
    posaIcones: res, triaPeces: res, guardaPeces: res, espaiaFonts: res, posaFotoPirineu: res, rotulLlum: res, pintaLlum: res, calculaLlum: () => ({ az: cx.nova.az, h: cx.nova.h, ms: 1 }), refesNeu: () => { cx.refets++; cx.font.setTiles([cx.urlNeu(cx.E.clau)]); }, refets: 0 });
  cx.font = { posades: 0, _options: {}, serialize() { return { tiles: this._options.tiles.slice() }; }, setTiles(t) { this.posades++; this._options.tiles = t; } };
  cx.mapa = { estil: false, isSourceLoaded: () => true, getSource(id) { return this.estil && id === 'neu' ? cx.font : undefined; }, on: (q, f) => { (escolta[q] = escolta[q] || []).push(f); }, once: (q, f) => { (escolta[q] = escolta[q] || []).push(f); } };
  vm.runInContext(tros('const urlNeu = ', '\n').replace('const urlNeu', 'urlNeu') + tros('let datesMirades = []', '\n}\n// ---------- Compara dues dates').replace(/\/\/ -+ Compara dues dates$/, '') + tros('function canviaLlum() {', '\n'), cx);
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
console.log(mal ? mal + ' errors' : 'tot bé'); process.exit(mal ? 1 : 0);
