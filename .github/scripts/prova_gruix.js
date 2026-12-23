#!/usr/bin/env node
// El mapa «Gruix de neu» (gruix.js) ha de donar el mateix que la calibració amb què se n'ha mesurat l'error
// (qualitat/gruix/calibra_gruix.py): cada estació calculada sense les seves dades, tres dies reals (qualitat/gruix/proves.json).
const path = require('path'), arrel = path.join(__dirname, '..', '..');
const G = require(path.join(arrel, 'gruix.js')), M = require(path.join(arrel, 'dades/gruix_model.json')), casos = require(path.join(arrel, 'qualitat/gruix/proves.json'));
let pitjor = 0, n = 0, mal = 0;
for (const c of casos) {
  const est = c.estacions.map(e => ({ ...e, v: e.gruix }));
  for (const e of est) {
    const aj = G.ajusta(M, est.filter(x => x !== e));
    const g = G.gruix(aj, e.lat, e.lon, e.alt, M.nord[e.codi] || 0), d = Math.abs(g - c.esperat[e.codi]);
    pitjor = Math.max(pitjor, d); n++;
    const sd = G.desviacio(aj, e.lat, e.lon, e.alt, M.nord[e.codi] || 0), q = G.interval(aj, e.lat, e.lon, e.alt, M.nord[e.codi] || 0, g);
    if (!(Math.abs(sd - c.sd[e.codi]) <= 0.001 && q.p10 >= 0 && q.p10 <= g + 0.001 && q.p90 >= g)) { mal++; console.error(`${c.dia} ${e.codi}: marge ${sd} ${JSON.stringify(q)}, calibració ${c.sd[e.codi]}`); }
    if (!(d <= 0.05)) { mal++; console.error(`${c.dia} ${e.codi}: gruix.js ${g.toFixed(2)} cm, calibració ${c.esperat[e.codi]} cm`); }
  }
  if (G.ajusta(M, est.slice(0, 5)) !== null) { mal++; console.error('amb 5 estacions no s\'ha de calcular res'); }
}
const M24 = G.model24(M);   // neu nova i canvi en 24 h (qualitat/gruix/calibra_24h.py)
for (const c of require(path.join(arrel, 'qualitat/gruix/proves_24h.json'))) {
  for (const e of c.estacions) {
    const g = G.canvi(G.ajusta(M24, c.estacions.filter(x => x !== e)), e.lat, e.lon, e.alt), d = Math.abs(g - c.esperat[e.codi]);
    pitjor = Math.max(pitjor, d); n++;
    if (!(d <= 0.05)) { mal++; console.error(`${c.dia} ${c.mode} ${e.codi}: gruix.js ${g.toFixed(2)} cm, calibració ${c.esperat[e.codi]} cm`); }
  }
}
// Historial per triar un dia passat (dades/gruix/dies/, scripts/gruix_dies.py): tantes dades com dies, i valors possibles
const fs = require('fs'), dies = path.join(arrel, 'dades/gruix/dies');
for (const f of fs.readdirSync(dies)) {
  const H = JSON.parse(fs.readFileSync(path.join(dies, f))), est = Object.entries(H.est), llarg = Math.max(...est.map(([, e]) => e.g.length));
  if (est.length < M.min_estacions || H.inici !== f.slice(0, 4) + '-11-01') { mal++; console.error(f, 'incomplet'); }
  for (const [c, e] of est) {
    const be = ['g', 'p', 'c'].every(k => e[k].length === llarg) && e.g.every(v => v === null || (v >= 0 && v <= 400)) && e.p.every((v, i) => (v === null) === (e.c[i] === null) && v >= 0);
    if (!be || !(e.lat > 42 && e.lat < 43 && e.lon > 0.5 && e.lon < 2.6 && e.z >= M.z_min)) { mal++; console.error(f, c, 'dades impossibles'); }
  }
}
// ruta.js i neu3d.js baixen els mateixos fitxers que la portada: si es canvia la versió d'un, s'ha de canviar a tot arreu
const portada = fs.readFileSync(path.join(arrel, 'index.html'), 'utf8');
for (const f of ['xema-mapa', 'gruix']) {
  const v = portada.match(new RegExp('\\b' + f + '\\.js\\?v=\\d+'))[0];
  for (const q of ['ruta.js', 'neu3d.js']) { if (!fs.readFileSync(path.join(arrel, q), 'utf8').includes("'" + v + "'")) { mal++; console.error(q + ' no fa servir ' + v); } }
}
if (!n || mal) { process.exit(1); }
console.log(`Gruix estimat: ${n} casos iguals (diferència màxima ${pitjor.toFixed(3)} cm).`);
