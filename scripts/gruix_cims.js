#!/usr/bin/env node
// Canvi de gruix ESTIMAT en 7 dies als cims amb fitxa, per a la crònica setmanal (scripts/gruix_estacions.py «compara_cims»).
//
//   node scripts/gruix_cims.js AAAA-MM-DD      (l'últim dia; escriu un JSON per la sortida estàndard, o null si falten dades)
//
// El càlcul i la regla són els de cada fitxa de cim (gruix.js «canvis»): el krigatge del mapa «Canvi 24 h» amb el gruix del migdia d'aquell
// dia menys el de 7 dies abans, a les estacions catalanes i andorranes; no pot haver pujat més que el gruix que el mapa dona al cim
// aquell dia. El número només surt a partir del llindar de dades/gruix_canvi.json (qualitat/gruix/valida_canvi.js), arrodonit a 5 cm
// i amb l'interval on cauen 8 de cada 10 mesures. Aquí tampoc no pot haver baixat més que el gruix que hi havia: si el que quedaria no arriba
// al llindar, «sense canvi clar».
const fs = require('fs'), path = require('path'), arrel = path.join(__dirname, '..');
const G = require(path.join(arrel, 'gruix.js'));
const json = (...p) => JSON.parse(fs.readFileSync(path.join(arrel, 'dades', ...p), 'utf8'));
const iso = t => new Date(t).toISOString().slice(0, 10), DIA = 864e5, dies = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DIA);

// Gruix (versió 6) d'un dia passat als punts de cada lloc, amb el retall de la imatge d'aquells dies: la regla de gruix.js «evolucio»
function gruixos(V, H, L, d) {
  const k = dies(H.inici, d), val = {}, inc = {}, E = [H.est, H.fr || {}];
  let q = -1;
  L.imatges.forEach((x, i) => { if (x <= d) { q = i; } });
  if (q >= 0 && dies(L.imatges[q], d) > V.apres.vista_dies) { q = -1; }
  E.forEach(S => Object.keys(S).forEach(c => { if (S[c].g[k] != null) { val[c] = S[c].g[k]; } }));
  const aj = G.ajusta6(V, val, d);
  if (!aj) { return null; }
  if (q >= 0) {
    const k0 = Math.max(0, dies(H.inici, L.imatges[q]) - 14);
    Object.keys(val).forEach(c => {
      const s = (H.est[c] || H.fr[c]).g.slice(k0, k), bons = s.filter(v => v != null);
      if (bons.length && (s[0] != null || bons.length > 0.6 * s.length)) { inc[c] = val[c] - Math.min(val[c], ...bons); }
    });
  }
  const guany = q < 0 ? null : G.guany6(V, inc);
  return o => o.p.reduce((s, p, i) => {
    const t = G.llegeixPatro(p[3], p[4], p[5]);
    return s + G.punt6(aj, { lat: o.lat, lon: o.lon, alt: p[0], nord: p[1] / 100, p: t.p, r: t.r, t: t.t }, q < 0 || o.v[q].charAt(i) === '1' ? null : guany).g;
  }, 0) / o.p.length;
}

function canviCims(fi) {
  const any = Number(fi.slice(0, 4)) - (Number(fi.slice(5, 7)) < 8 ? 1 : 0), inici = iso(Date.parse(fi) - 7 * DIA);
  const L = json('gruix', 'llocs.json'), H = json('gruix', 'dies', any + '.json'), M = json('gruix_model.json'), V = json('gruix_v6.json'), C = json('gruix_canvi.json').set;
  const k0 = dies(H.inici, inici), k1 = dies(H.inici, fi);
  if (L.temporada !== any || k0 < 0) { return null; }
  const aj = G.ajusta(G.model24(M), Object.entries(H.est).filter(([, e]) => e.g[k0] != null && e.g[k1] != null)
    .map(([codi, e]) => ({ codi, alt: e.z, lat: e.lat, lon: e.lon, v: e.g[k1] - e.g[k0] })));
  const g0 = gruixos(V, H, L, inici), g1 = gruixos(V, H, L, fi);
  if (!aj || !g0 || !g1) { return null; }
  const cims = {};
  for (const [id, o] of Object.entries(L.llocs)) {
    if (o.tipus !== 'cim') { continue; }
    const v = Math.max(-g0(o), Math.min(g1(o), G.canvi(aj, o.lat, o.lon, o.alt)));
    const m = C.marges.find(q => v >= q.de && v < q.a);
    cims[id] = Math.abs(v) < C.llindar || !m ? { v: null } : { v: G.rodo5(v), p10: G.fora5(m.p10, 'floor'), p90: G.fora5(m.p90, 'ceil') };
    cims[id].zona = o.zona;
    if (process.env.DETALL) { Object.assign(cims[id], { cru: G.canvi(aj, o.lat, o.lon, o.alt), g0: g0(o), g1: g1(o) }); }
  }
  return { dia0: inici, dia: fi, llindar: C.llindar, encert: C.encert, n: aj.n, cims };
}

if (require.main === module) { console.log(JSON.stringify(canviCims(process.argv[2]))); }
module.exports = { canviCims };
