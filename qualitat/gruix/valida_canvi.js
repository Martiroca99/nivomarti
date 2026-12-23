#!/usr/bin/env node
// Quant s'equivoca el canvi de gruix que es dona a cada cim (gruix.js «canvis»), en 24 h i en 7 dies, i a partir de quants centímetres té sentit dir-lo.
//
//   node qualitat/gruix/valida_canvi.js      (després de calibra_24h.py: escriu dades/gruix_canvi.json)
//
// DADES   dades/gruix/dies/: gruix del migdia de cada estació nostra i d'Andorra, de desembre a abril des del desembre del 2021.
// CÀLCUL  El de les 24 h del mapa (model24 i canvi de gruix.js), sense canviar-ne res; per als 7 dies, amb el gruix d'avui menys el de fa 7 dies.
// PROVA   Cada estació de 1.400 m o més, calculada sense les seves dades ni les de la bessona (menys de 300 m).
// LLINDAR El primer graó més gran que l'error mitjà a partir del qual l'estació ha anat cap al mateix costat (1 cm o més) unes 8 de cada 10
//         vegades. Per sota, la fitxa diu «sense canvi clar» i no dona cap número.
// DESCARTAT  Restar dos mapes de gruix (el d'avui menys el de fa 7 dies): en 4.886 casos l'error és el mateix (7,7 i 7,9 cm; als de 5 cm o més,
//         10,8 i 10,4) i en 24 h és pitjor (3,0 i 2,7 cm). Es fa servir un sol càlcul per a tots dos terminis i per al mapa de 24 h.
const fs = require('fs'), path = require('path'), arrel = path.join(__dirname, '..', '..');
const G = require(path.join(arrel, 'gruix.js')), M = JSON.parse(fs.readFileSync(path.join(arrel, 'dades/gruix_model.json')));
const carpeta = path.join(arrel, 'dades/gruix/dies'), GRAONS = [3, 5, 7, 10, 15], MIN = 0.795;
const TALLS = { dia: [-400, -10, -5, 5, 10, 20, 400], set: [-400, -20, -10, 10, 20, 30, 400] };
const P = G.model24(M), casos = { dia: [], set: [] };
const lluny = (a, b) => Math.hypot((a.lat - b.lat) * 111.3, (a.lon - b.lon) * 82.1) >= 0.3;
for (const f of fs.readdirSync(carpeta).sort()) {
  const H = JSON.parse(fs.readFileSync(path.join(carpeta, f))), E = Object.entries(H.est), n = Math.max(...E.map(([, e]) => e.g.length));
  for (let k = 30; k < n; k++) {
    const d = new Date(Date.parse(H.inici) + k * 864e5).toISOString().slice(0, 10), mes = Number(d.slice(5, 7));
    if (mes > 4 && mes < 12) { continue; }
    for (const mena of ['dia', 'set']) {
      const l = E.map(([codi, e]) => ({ codi, alt: e.z, lat: e.lat, lon: e.lon, v: mena === 'dia' ? e.c[k] : e.g[k] == null || e.g[k - 7] == null ? null : e.g[k] - e.g[k - 7] })).filter(e => e.v != null);
      for (const e of l) {
        if (e.alt < 1400) { continue; }
        const aj = G.ajusta(P, l.filter(x => x !== e && lluny(x, e)));
        if (aj) { casos[mena].push([G.canvi(aj, e.lat, e.lon, e.alt), e.v, d, e.alt]); }
      }
    }
  }
}
const mitj = a => a.reduce((s, x) => s + x, 0) / a.length, r1 = x => Math.round(x * 10) / 10;
const quantil = (a, q) => { const s = a.slice().sort((x, y) => x - y), i = q * (s.length - 1), j = Math.floor(i); return Math.round(s[j] + ((s[j + 1] ?? s[j]) - s[j]) * (i - j)); };
const encert = (c, t, s) => { const q = c.filter(x => x[0] * s >= t); return { n: q.length, bo: q.filter(x => x[1] * s >= 1).length / q.length, contrari: q.filter(x => x[1] * s <= -1).length / q.length }; };
function resum(c) {
  const grans = c.filter(x => Math.abs(x[1]) >= 5), error = q => mitj(q.map(x => Math.abs(x[0] - x[1])));
  const cap = (t, s) => { const q = c.filter(x => Math.abs(x[0]) >= t); return q.filter(x => x[0] * x[1] * s > 0 && Math.abs(x[1]) >= 1).length / q.length; };
  const llindar = GRAONS.find(t => t > error(c) && cap(t, 1) >= MIN), tots = c.filter(x => Math.abs(x[0]) >= llindar);
  return { llindar, encert: Math.round(cap(llindar, 1) * 100) / 100, contrari: Math.round(cap(llindar, -1) * 100) / 100,
    n: c.length, n_llindar: tots.length, mae: r1(error(c)), n_5: grans.length, obs_5: r1(mitj(grans.map(x => Math.abs(x[1])))), mae_5: r1(error(grans)) };
}
for (const mena of ['dia', 'set']) {
  const c = casos[mena];
  console.log(mena, resum(c), 'a 2.200 m o més:', resum(c.filter(x => x[3] >= 2200)));
  for (const t of GRAONS) { console.log('  ', t, 'puja', encert(c, t, 1), 'baixa', encert(c, t, -1)); }
}
const surt = { calibrat: new Date().toISOString().slice(0, 10) };
for (const mena of ['dia', 'set']) {
  const t = TALLS[mena], c = casos[mena];
  surt[mena] = { ...resum(c), marges: t.slice(1).map((a, i) => {
    const q = c.filter(x => x[0] >= t[i] && x[0] < a).map(x => x[1]);
    return { de: t[i], a, n: q.length, obs: r1(mitj(q)), p10: quantil(q, 0.1), p90: quantil(q, 0.9) };
  }) };
}
// Comparar dos llocs (laboratori): parelles d'estacions de 1.800 m o més el mateix dia, cada una calculada sense les seves dades. Un dia de cada nou.
{
  const V = JSON.parse(fs.readFileSync(path.join(arrel, 'dades/gruix_v6.json'))), bessona = { Z8: 'ZE', ZE: 'Z8' }, parells = [];
  const punt = c => { const e = V.est[c]; return { lat: e.lat, lon: e.lon, alt: e.z, nord: e.nord, p: e.p, r: G.rampa(e.pend), t: e.t.map((t, i) => t / V.apres.tpi_sd[i]) }; };
  for (const f of fs.readdirSync(carpeta).sort()) {
    const H = JSON.parse(fs.readFileSync(path.join(carpeta, f))), n = Math.max(...Object.values(H.est).map(e => e.g.length));
    for (let k = 33; k < n; k += 9) {
      const d = new Date(Date.parse(H.inici) + k * 864e5).toISOString().slice(0, 10), mes = Number(d.slice(5, 7)), v = {}, l = [];
      if (mes > 4 && mes < 12) { continue; }
      for (const S of [H.est, H.fr]) { for (const c in S) { if (S[c].g[k] != null) { v[c] = S[c].g[k]; } } }
      for (const c in H.est) {
        if (v[c] == null || H.est[c].z < 1800 || !V.est[c]) { continue; }
        const aj = G.ajusta6(V, v, d, s => s === c || s === bessona[c]);
        if (aj) { l.push([c, G.punt6(aj, punt(c)).g, v[c]]); }
      }
      l.forEach((a, i) => l.slice(0, i).forEach(b => { if (bessona[a[0]] !== b[0]) { parells.push([a[1] - b[1], a[2] - b[2]]); } }));
    }
  }
  const q = parells.filter(p => Math.abs(p[0]) >= 26);
  surt.parells = { llindar: 26, n: q.length, encert: Math.round(q.filter(p => p[0] * p[1] > 0).length / q.length * 100) / 100 };
}
console.log(JSON.stringify(surt));
fs.writeFileSync(path.join(arrel, 'dades/gruix_canvi.json'), JSON.stringify(surt, null, 1) + '\n');
