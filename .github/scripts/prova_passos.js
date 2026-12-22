// comu.js: perPassos (feina a trossos després de cada toc) i graficProper (un gràfic per tasca).
//   node .github/scripts/prova_passos.js
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const s = fs.readFileSync(path.join(__dirname, '../../comu.js'), 'utf8');
const ini = s.indexOf('window.perPassos = (function'), fi = s.indexOf('// Impressió: els gràfics encara no vistos');
assert(ini > 0 && fi > ini, 'no trobo perPassos i graficProper a comu.js');

const cua = [], oients = [];   // rellotge de mentida: cada setTimeout és una tasca
let avisa = null;
const w = { addEventListener: (t, f) => oients.push(f) };
class IO { constructor(f) { avisa = f; } observe() {} unobserve() {} }
w.IntersectionObserver = IO;
vm.runInNewContext(s.slice(ini, fi), { window: w, document: { hidden: false }, IntersectionObserver: IO, Map, Array, innerHeight: 900,
  setTimeout: (f, ms, ...a) => cua.push(() => f(...a)), requestAnimationFrame: (f) => cua.push(f) });
const tasca = () => { const f = cua.shift(); if (f) { f(); } return !!f; }, totes = () => { while (tasca()) { /* fins al final */ } };

// Un pas per tasca, en ordre, i res abans de tornar el control
let fets = [];
const passos = w.perPassos(), pas = (n) => () => fets.push(n);
passos([pas('a1'), pas('a2'), pas('a3')]);
assert.deepStrictEqual(fets, []);
tasca(); tasca(); assert.deepStrictEqual(fets, ['a1']);
// Una crida nova (una altra zona) descarta el que quedava de l'anterior
passos([pas('b1'), pas('b2')]); totes();
assert.deepStrictEqual(fets, ['a1', 'b1', 'b2']);
// acaba() ho fa tot ara, un sol cop; un error en un pas no atura els següents
fets = []; passos([pas('c1'), pas('c2')]); passos.acaba(); totes();
assert.deepStrictEqual(fets, ['c1', 'c2']);
fets = []; passos([() => { throw new Error('prova'); }, pas('d2')]);
tasca(); assert.throws(tasca, /prova/); totes();
assert.deepStrictEqual(fets, ['d2']);

// Gràfics: primer els que es veuen, un per tasca; el cancel·lat no es crea; el repetit es crea un sol cop amb l'última versió
fets = [];
const e = (c, y) => ({ target: c, isIntersecting: true, boundingClientRect: { top: y, bottom: y + 300 } }), g = w.graficProper;
g('baix', pas('baix')); g('dalt', pas('vell')); g('dalt', pas('dalt')); g('fora', pas('fora'));
avisa([e('baix', 1200), e('dalt', 100), e('fora', 1500)]); g.cancela('fora');
assert.deepStrictEqual(fets, []);
tasca(); assert.deepStrictEqual(fets, ['dalt']);
totes(); assert.deepStrictEqual(fets, ['dalt', 'baix']);
// En imprimir es fan tots de cop
fets = []; g('x', pas('x')); passos([pas('p')]); oients.forEach((f) => f());
assert.deepStrictEqual(fets, ['p', 'x']);
console.log('Passos i gràfics per tasques: correcte');
