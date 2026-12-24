#!/usr/bin/env node
// Què donaria el mapa «Gruix de neu» a cada estació si aquella estació no hi fos (scripts/gruix_encert.py hi compara el que ha mesurat).
// Fa servir el mateix càlcul que el web (Gruix.nucli de gruix.js), sense cap còpia. No hi entra mai la lectura de l'estació ni la de cap
// altra a menys de 300 m.
// Entrada (stdin): {"dies": [{"d": "AAAA-MM-DD", "h": historial (dades/gruix/dies/AAAA.json), "llocs": {codi: {"foto": data de la imatge o null, "neu": bool}}}]}
//   foto: la del mapa setmanal amb què es retalla un dia passat; null si no se'n retalla cap (França, o si té més de 20 dies)
// Sortida: {"AAAA-MM-DD": {codi: [gruix del mapa, p10, p90]}}, en cm
const fs = require('fs'), path = require('path');
const arrel = path.join(__dirname, '..');
const G = require(path.join(arrel, 'gruix.js')), V = JSON.parse(fs.readFileSync(path.join(arrel, 'dades/gruix_v6.json'), 'utf8'));
const BESSONES_KM = V.apres.bessones_km, DIES_FOTO = 14;   // el mapa setmanal ajunta les imatges dels 14 dies anteriors

function encert(H, d, llocs) {
  const k = Math.round((Date.parse(d) - Date.parse(H.inici)) / 864e5), lect = {}, out = {};
  for (const E of [H.est, H.fr || {}]) { for (const [c, e] of Object.entries(E)) { if (V.est[c] && e.g[k] != null) { lect[c] = e.g[k]; } } }
  const guanys = {};
  for (const [codi, q] of Object.entries(llocs)) {
    const e = V.est[codi];
    const sense = (c, x) => c === codi || Math.hypot((x.lat - e.lat) * 111.3, (x.lon - e.lon) * 82.1) < BESSONES_KM;
    const aj = G.ajusta6(V, lect, d, sense);
    if (!aj) { continue; }
    let g6 = null;
    if (q.foto && !q.neu) {
      const desde = new Date(Date.parse(q.foto) - DIES_FOTO * 864e5).toISOString().slice(0, 10);
      guanys[desde] = guanys[desde] || G.guanys(lect, H, desde, d);
      g6 = G.guany6(V, guanys[desde], sense);
    }
    const g = G.punt6(aj, { lat: e.lat, lon: e.lon, alt: e.z, nord: e.nord, p: e.p, r: e.p == null ? 0 : G.rampa(e.pend), t: e.t.map((t, i) => t / V.apres.tpi_sd[i]) }, g6).g;
    const m = G.interval6(V, g);
    out[codi] = [g, m.p10, m.p90];
  }
  return out;
}
module.exports = encert;
if (require.main === module) {
  const entrada = JSON.parse(fs.readFileSync(0, 'utf8')), out = {};
  for (const x of entrada.dies) { out[x.d] = encert(x.h || entrada.h, x.d, x.llocs); }
  console.log(JSON.stringify(out));
}
