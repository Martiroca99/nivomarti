#!/usr/bin/env node
// Quant s'equivoca el canvi de gruix que es dona a cada cim (gruix.js «canvis»), en 24 h i en 7 dies, i a partir de quants centímetres té sentit dir-lo.
//
//   node qualitat/gruix/valida_canvi.js            (després de calibra_24h.py: escriu dades/gruix_canvi.json)
//   node qualitat/gruix/valida_canvi.js --prova    (prova el marge amb hiverns i estacions que no l'han ajustat; no escriu res)
//
// DADES   dades/gruix/dies/: gruix del migdia de cada estació nostra i d'Andorra, de desembre a abril des del desembre del 2021.
// CÀLCUL  El de les 24 h del mapa (model24 i canvi de gruix.js), sense canviar-ne res; per als 7 dies, amb el gruix d'avui menys el de fa 7 dies.
// PROVA   Cada estació de 1.400 m o més, calculada sense les seves dades ni les de la bessona (menys de 300 m).
// LLINDAR El primer graó més gran que l'error mitjà a partir del qual l'estació ha anat cap al mateix costat (1 cm o més) unes 8 de cada 10
//         vegades. Per sota, la fitxa diu «sense canvi clar» i no dona cap número.
// MARGE   Entre quins canvis cauen 8 de cada 10 mesures quan el càlcul dona v cm: marge = a + b · v, una recta per a cada costat i cada
//         signe (regressió quantílica al 10 % i al 90 %, amb els casos que es mostren). Fins al 24-12-2026 era una taula per classes, i a
//         l'última classe (de −20 a −400 cm en 7 dies) tothom hi tenia el mateix marge, de −41 a 0: a un cim amb −75 cm, la xifra quedava
//         fora. El costat de fora no pot créixer menys que la xifra (b >= 1), i així no en pot sortir. Prova: --prova.
//         «marges» és la taula de casos per classes: ja no surt a cap pàgina; es desa per veure els casos i per als navegadors amb el
//         gruix.js d'abans a la memòria cau.
// DESCARTAT  Restar dos mapes de gruix (el d'avui menys el de fa 7 dies): en 4.886 casos l'error és el mateix (7,7 i 7,9 cm; als de 5 cm o més,
//         10,8 i 10,4) i en 24 h és pitjor (3,0 i 2,7 cm). Es fa servir un sol càlcul per a tots dos terminis i per al mapa de 24 h.
const fs = require('fs'), path = require('path'), arrel = path.join(__dirname, '..', '..');
const G = require(path.join(arrel, 'gruix.js')), M = JSON.parse(fs.readFileSync(path.join(arrel, 'dades/gruix_model.json')));
const carpeta = path.join(arrel, 'dades/gruix/dies'), GRAONS = [3, 5, 7, 10, 15], MIN = 0.795;
const TALLS = { dia: [-400, -10, -5, 5, 10, 20, 400], set: [-400, -20, -10, 10, 20, 30, 400] };
const P = G.model24(M), casos = { dia: [], set: [], nova: [] }, francesos = { dia: [], set: [] };
const V = JSON.parse(fs.readFileSync(path.join(arrel, 'dades/gruix_v6.json')));   // on són les estacions franceses, i el gruix total
const lluny = (a, b) => Math.hypot((a.lat - b.lat) * 111.3, (a.lon - b.lon) * 82.1) >= 0.3;
for (const f of fs.readdirSync(carpeta).sort()) {
  const H = JSON.parse(fs.readFileSync(path.join(carpeta, f))), E = Object.entries(H.est), n = Math.max(...E.map(([, e]) => e.g.length));
  for (let k = 30; k < n; k++) {
    const d = new Date(Date.parse(H.inici) + k * 864e5).toISOString().slice(0, 10), mes = Number(d.slice(5, 7));
    if (mes > 4 && mes < 12) { continue; }
    for (const mena of ['dia', 'set', 'nova']) {
      const l = E.map(([codi, e]) => ({ codi, alt: e.z, lat: e.lat, lon: e.lon, v: mena === 'dia' ? e.c[k] : mena === 'nova' ? e.p[k] : e.g[k] == null || e.g[k - 7] == null ? null : e.g[k] - e.g[k - 7] })).filter(e => e.v != null);
      for (const e of l) {
        if (e.alt < 1400) { continue; }
        const aj = G.ajusta(P, l.filter(x => x !== e && lluny(x, e)));
        if (aj) { const v = G.canvi(aj, e.lat, e.lon, e.alt); casos[mena].push([mena === 'nova' ? Math.max(0, v) : v, e.v, d, e.alt, e.codi]); }
      }
      if (mena === 'nova') { continue; }
      const aj = G.ajusta(P, l), h = mena === 'dia' ? 1 : 7;   // les franceses, amb totes les nostres: només per a la prova del marge
      for (const [codi, { g }] of Object.entries(aj && H.fr || {})) {
        const e = V.est[codi];
        if (e && e.z >= 1400 && g[k] != null && g[k - h] != null) { francesos[mena].push([G.canvi(aj, e.lat, e.lon, e.z), g[k] - g[k - h], d, e.z, codi]); }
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
// Quantil exacte (sense arrodonir) i recta quantílica y = a + b · x: per a cada b, la millor a és el quantil de y − b · x, i l'error és convex en b
const q0 = (a, q) => { const s = Float64Array.from(a).sort(), i = q * (s.length - 1), j = Math.floor(i); return s[j] + ((s[j + 1] ?? s[j]) - s[j]) * (i - j); };
function recta(c, q, minim) {
  const perdua = b => { const u = c.map(x => x[1] - b * x[0]), a = q0(u, q); return u.reduce((s, v) => s + (v >= a ? q : q - 1) * (v - a), 0); };
  let b0 = minim, b1 = 3;
  for (let i = 0; i < 45; i++) { const d = (b1 - b0) * (Math.sqrt(5) - 1) / 2; if (perdua(b1 - d) <= perdua(b0 + d)) { b1 = b0 + d; } else { b0 = b1 - d; } }
  const b = perdua(minim) <= perdua((b0 + b1) / 2) ? minim : Math.round((b0 + b1) * 50) / 100;
  return [Math.round(q0(c.map(x => x[1] - b * x[0]), q) * 10) / 10, b];
}
// minim: el canvi més petit que es mostra (al mapa, dades/gruix_model.json «dia.llindar»; als cims, el llindar de dalt)
function marge(c, minim) {
  const b = c.filter(x => x[0] <= -minim), p = c.filter(x => x[0] >= minim), m = {};
  if (b.length) { m.baixa = { n: b.length, p10: recta(b, 0.1, 1), p90: recta(b, 0.9, -1) }; }
  m.puja = { n: p.length, p10: recta(p, 0.1, -1), p90: recta(p, 0.9, 1) };
  return m;
}
// PROVA DEL MARGE. Criteris escrits abans de mirar-la (24-12-2026): la recta i la taula per classes d'abans s'ajusten amb els hiverns 2021-22 a
// 2023-24; es proven amb els següents i amb les estacions franceses, que no entren al càlcul. Interval: amplada + 10 vegades el que se'n surt.
if (process.argv[2] === '--prova') {
  const abans = d => d < '2024-08', parts = (c, l, h) => { const n = c.length || 1; return { n: c.length, dins: Math.round(c.filter((x, i) => x[1] >= l[i] && x[1] <= h[i]).length / n * 100) / 100,
    xifra_fora: c.filter((x, i) => x[0] < l[i] || x[0] > h[i]).length, ample: r1(h.reduce((s, v, i) => s + v - l[i], 0) / n),
    interval: r1(c.reduce((s, x, i) => s + h[i] - l[i] + 10 * Math.max(0, l[i] - x[1], x[1] - h[i]), 0) / n) }; };
  for (const [mena, mostra, gran] of [['dia', 5, -10], ['set', 10, -20]]) {
    const aj = casos[mena].filter(x => abans(x[2])), rectes = marge(aj, mena === 'dia' ? M.dia.llindar : mostra), t = TALLS[mena];
    const taula = t.slice(1).map((a, i) => [0.1, 0.9].map(q => q0(aj.filter(x => x[0] >= t[i] && x[0] < a).map(x => x[1]), q)));
    for (const [nom, c] of [['estacions nostres', casos[mena]], ['franceses', francesos[mena]]]) {
      for (const [grup, q] of [['tot el que es mostra', x => Math.abs(x[0]) >= mostra], ['baixades grans', x => x[0] <= gran]]) {
        const p = c.filter(x => !abans(x[2]) && q(x)), T = p.map(x => taula[t.findIndex(v => x[0] < v) - 1]), R = p.map(x => G.margeCanvi(rectes, x[0]));
        console.log(mena, nom, grup, '\n   taula', parts(p, T.map(v => v[0]), T.map(v => v[1])), '\n   recta', parts(p, R.map(v => v.p10), R.map(v => v.p90)));
      }
    }
  }
  process.exit(0);
}
const surt = { calibrat: new Date().toISOString().slice(0, 10) };
for (const mena of ['dia', 'set']) {
  const t = TALLS[mena], c = casos[mena];
  surt[mena] = { ...resum(c), marge: null, marges: t.slice(1).map((a, i) => {
    const q = c.filter(x => x[0] >= t[i] && x[0] < a).map(x => x[1]);
    return { de: t[i], a, n: q.length, obs: r1(mitj(q)), p10: quantil(q, 0.1), p90: quantil(q, 0.9) };
  }) };
}
surt.dia.marge = marge(casos.dia, M.dia.llindar); surt.set.marge = marge(casos.set, surt.set.llindar);
surt.nova = { marge: marge(casos.nova, M.dia.llindar) };   // la neu nova del mapa de 24 h
// Comparar dos llocs (laboratori): parelles d'estacions de 1.800 m o més el mateix dia, cada una calculada sense les seves dades. Un dia de cada nou.
{
  const bessona = { Z8: 'ZE', ZE: 'Z8' }, parells = [];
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
