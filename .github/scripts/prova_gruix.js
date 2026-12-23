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
    const g = G.gruix(aj, e.lat, e.lon, e.alt, M.vessant[e.codi] || 0), d = Math.abs(g - c.esperat[e.codi]);
    pitjor = Math.max(pitjor, d); n++;
    if (!(d <= 0.05)) { mal++; console.error(`${c.dia} ${e.codi}: gruix.js ${g.toFixed(2)} cm, calibració ${c.esperat[e.codi]} cm`); }
  }
  if (G.ajusta(M, est.slice(0, 5)) !== null) { mal++; console.error('amb 5 estacions no s\'ha de calcular res'); }
}
if (!n || mal) { process.exit(1); }
console.log(`Gruix estimat: ${n} casos iguals (diferència màxima ${pitjor.toFixed(3)} cm).`);
