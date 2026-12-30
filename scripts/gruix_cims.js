#!/usr/bin/env node
// Canvi de gruix ESTIMAT en 7 dies als cims amb fitxa, per a la crònica setmanal (scripts/gruix_estacions.py «compara_cims»).
//
//   node scripts/gruix_cims.js AAAA-MM-DD      (l'últim dia; escriu un JSON per la sortida estàndard, o null si falten dades)
//
// El càlcul i la regla són els de cada fitxa de cim, amb les mateixes funcions de gruix.js: «canvi» és el krigatge del mapa «Canvi 24 h» amb el gruix
// del migdia d'aquell dia menys el de 7 dies abans, a les estacions catalanes i andorranes; «xifraCanvi» hi posa els límits (ni puja més que el gruix
// d'aquell dia ni baixa més que el que hi havia), el llindar de dades/gruix_canvi.json, l'arrodoniment i el marge on cauen 8 de cada 10 mesures.
const fs = require('fs'), path = require('path'), arrel = path.join(__dirname, '..');
const G = require(path.join(arrel, 'gruix.js'));
const json = (...p) => JSON.parse(fs.readFileSync(path.join(arrel, 'dades', ...p), 'utf8'));
const iso = t => new Date(t).toISOString().slice(0, 10), DIA = 864e5, dies = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DIA);

function canviCims(fi) {
  const any = Number(fi.slice(0, 4)) - (Number(fi.slice(5, 7)) < 8 ? 1 : 0), inici = iso(Date.parse(fi) - 7 * DIA);
  const L = json('gruix', 'llocs.json'), H = json('gruix', 'dies', any + '.json'), M = json('gruix_model.json'), V = json('gruix_v6.json'), C = json('gruix_canvi.json').set;
  const k0 = dies(H.inici, inici), k1 = dies(H.inici, fi);
  if (L.temporada !== any || k0 < 0) { return null; }
  const aj = G.ajusta(G.model24(M), Object.entries(H.est).filter(([, e]) => e.g[k0] != null && e.g[k1] != null)
    .map(([codi, e]) => ({ codi, alt: e.z, lat: e.lat, lon: e.lon, v: e.g[k1] - e.g[k0] })));
  const g0 = G.gruixDia(V, H, L.imatges, inici), g1 = G.gruixDia(V, H, L.imatges, fi);
  if (!aj || !g0 || !g1) { return null; }
  const cims = {};
  for (const [id, o] of Object.entries(L.llocs)) {
    if (o.tipus !== 'cim') { continue; }
    const cru = G.canvi(aj, o.lat, o.lon, o.alt), x = G.xifraCanvi(C, cru, g1(o), g0(o));
    cims[id] = { ...(x.v === null ? { v: null } : { v: x.v, p10: x.p10, p90: x.p90 }), zona: o.zona, alt: o.alt };
    if (process.env.DETALL) { Object.assign(cims[id], { cru, g0: g0(o), g1: g1(o) }); }
  }
  return { dia0: inici, dia: fi, llindar: C.llindar, encert: C.encert, n: aj.n, cims };
}

if (require.main === module) { console.log(JSON.stringify(canviCims(process.argv[2]))); }
module.exports = { canviCims };
