// «Sol als cims» (scripts/cel.js): cada dia tres cims diferents, els mateixos per a tothom, i amb les dades de les fitxes.
//   node .github/scripts/prova_sol_cims.js
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const arrel = path.join(__dirname, '../..');
const s = fs.readFileSync(path.join(arrel, 'scripts/cel.js'), 'utf8');
const talla = (a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert(i > 0 && j > i, 'no trobo «' + a + '» a cel.js'); return s.slice(i, j); };
const c = {};
vm.runInNewContext(talla('function darrerDiumenge', '// Sortida i posta') + talla('var CIMS', 'var TXT'), c);

// Nom, altitud i coordenades iguals que a les fitxes, d'oest a est i sense repetir-ne cap
const fitxes = Object.values(JSON.parse(fs.readFileSync(path.join(arrel, 'dades/llocs.json'), 'utf8')).cims);
const tots = [].concat(...c.CIMS);
assert.strictEqual(tots.length, fitxes.length, 'hi ha ' + fitxes.length + ' cims amb fitxa i ' + tots.length + ' a cel.js');
tots.forEach((q, i) => {
  const f = fitxes.find((x) => x.nom === q.llarg);
  assert(f, q.llarg + ': no hi ha cap fitxa amb aquest nom');
  assert.deepStrictEqual([q.alt, q.lat, q.lon], [f.alt, f.lat, f.lon], q.llarg + ': dades diferents de les de la fitxa');
  assert(!i || q.lon > tots[i - 1].lon, q.llarg + ': fora d\'ordre');
});

// Cinc anys seguits: tres cims i cap dels d'ahir; en cada bloc de 7 dies hi surten tots, i un trio no torna abans de 49 dies
const dia0 = 20811, trios = [], noms = (n) => c.cimsDelDia(n).map((q) => q.nom);   // 24-XII-2026
assert.strictEqual(dia0, Date.UTC(2026, 11, 24) / 864e5);
for (let n = dia0; n < dia0 + 1826; n++) {
  const t = noms(n);
  assert.strictEqual(new Set(t).size, 3);
  assert(!trios.length || !t.some((q) => trios[trios.length - 1].includes(q)), 'dia ' + n + ': es repeteix un cim d\'ahir');
  assert(!trios.slice(-48).some((q) => q.join() === t.join()), 'dia ' + n + ': trio repetit');
  trios.push(t);
  if (n % 7 === 0) assert.strictEqual(new Set([].concat(...[0, 1, 2, 3, 4, 5, 6].map((k) => noms(n + k)))).size, 21);
}
// El dia canvia a mitjanit del Pirineu, a l'hivern (UTC+1) i a l'estiu (UTC+2)
const dia = (iso) => c.diaPirineu(new Date(iso));
assert.strictEqual(dia('2026-12-24T22:59:00Z'), dia0); assert.strictEqual(dia('2026-12-24T23:00:00Z'), dia0 + 1);
assert.strictEqual(dia('2027-07-01T22:00:00Z') - dia('2027-07-01T21:59:00Z'), 1);
console.log('Sol als cims: bé. Avui ' + noms(c.diaPirineu(new Date())).join(', ') + '; demà ' + noms(c.diaPirineu(new Date()) + 1).join(', '));
