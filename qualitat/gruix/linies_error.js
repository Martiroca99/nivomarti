#!/usr/bin/env node
// Per què les línies de gruix del mapa (gruix-linies.js) són de 25, 50, 100 i 200 cm.
// Es calcula cada estació (≥ 1.400 m) sense les seves dades ni les de menys de 300 m, un dia de cada tres de desembre a abril, hiverns
// 2021-22 a 2025-26, i es mira l'error quan el mapa dona un gruix proper a cada línia (±15 %). Condició: el salt fins a la línia següent
// ha de ser més gran que l'error a la línia de sota, i el salt des de l'anterior, més gran que l'error a la mateixa línia.
// Sense el retall del satèl·lit. Són dies de desenvolupament, no cap prova nova del càlcul: només serveixen per triar la separació.
//   node qualitat/gruix/linies_error.js
const fs = require('fs'), path = require('path'), arrel = path.join(__dirname, '..', '..');
const G = require(path.join(arrel, 'gruix.js')), V = require(path.join(arrel, 'dades/gruix_v6.json')), N = require(path.join(arrel, 'gruix-linies.js')).NIVELLS;
const casos = [];
for (const any of [2021, 2022, 2023, 2024, 2025]) {
  const H = JSON.parse(fs.readFileSync(path.join(arrel, `dades/gruix/dies/${any}.json`))), E = { ...H.est, ...(H.fr || {}) };
  const n = Math.min(181, Math.max(...Object.values(H.est).map(e => e.g.length)));
  for (let k = 30; k < n; k += 3) {
    const dia = new Date(Date.parse(H.inici) + k * 864e5).toISOString().slice(0, 10), lect = {};
    for (const c in E) { if (V.est[c] && E[c].g[k] != null) { lect[c] = E[c].g[k]; } }
    for (const c in lect) {
      const e = V.est[c]; if (e.z < 1400) { continue; }
      const aj = G.ajusta6(V, lect, dia, (q, x) => q === c || Math.hypot((x.lat - e.lat) * 111.3, (x.lon - e.lon) * 82.1) < 0.3); if (!aj) { continue; }
      casos.push([G.punt6(aj, { lat: e.lat, lon: e.lon, alt: e.z, nord: e.nord, p: e.p, r: G.rampa(e.pend), r5: 0, t: e.t.map((t, i) => t / V.apres.tpi_sd[i]) }).g, lect[c], c]);
    }
  }
}
const mitjana = l => l.reduce((a, b) => a + b, 0) / l.length;
const err = N.map(cm => {
  const s = casos.filter(x => x[0] >= cm * 0.85 && x[0] < cm * 1.15), e = mitjana(s.map(x => Math.abs(x[0] - x[1])));
  console.log(`${cm} cm: error mitjà ${e.toFixed(1)} cm, mesurat ${mitjana(s.map(x => x[1])).toFixed(0)} cm (${s.length} casos, ${new Set(s.map(x => x[2])).size} estacions)`);
  return e;
});
const mal = N.filter((cm, i) => i && (cm - N[i - 1] <= err[i - 1] || cm - N[i - 1] <= err[i]));
if (mal.length) { console.error('línies massa juntes per a l\'error del mapa:', mal); process.exit(1); }
