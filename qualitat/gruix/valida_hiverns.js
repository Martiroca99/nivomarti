// El càlcul per a valida_hiverns.py: node valida_hiverns.js <xarxa|franja> <entrada.json>
const fs = require('fs'), path = require('path'), arrel = path.join(__dirname, '..', '..');
const G = require(path.join(arrel, 'gruix.js')), llegeix = f => JSON.parse(fs.readFileSync(path.join(arrel, 'dades', f)));
const V = llegeix('gruix_v6.json'), E = JSON.parse(fs.readFileSync(process.argv[3])), H = {}, DIA = 864e5;
E.hiverns.forEach(a => { H[a] = llegeix(`gruix/dies/${a}.json`); });
const mou = (d, n) => new Date(Date.parse(d) + n * DIA).toISOString().slice(0, 10), entre = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DIA);
const lectures = (h, k) => { const l = {}; for (const X of [h.est, h.fr || {}]) { for (const c in X) { if (V.est[c] && X[c].g[k] != null) { l[c] = X[c].g[k]; } } } return l; };
const punt = (aj, p, g6) => { const q = G.llegeixPatro(p[4], p[5], p[6]); return G.punt6(aj, { lat: p[0], lon: p[1], alt: p[2], nord: p[3], p: q.p, r: q.r, t: q.t }, g6).g; };
const mitjana = l => l.reduce((a, b) => a + b, 0) / l.length;

function xarxa() {   // cada setmana, de desembre a abril: el mapa amb totes les estacions d'aquell dia i només amb les que hi ha ara
  const ultim = E.hiverns[E.hiverns.length - 1], ara = lectures(H[ultim], entre(H[ultim].inici, E.fins)), out = { estacions_ara: Object.keys(ara).length, punts: E.punts.length, hiverns: {} };
  E.hiverns.slice(0, -1).forEach(a => {
    const dif = [];
    for (let k = 35; k < 181; k += 7) {
      const d = mou(H[a].inici, k), l = lectures(H[a], k), c = {}; for (const x in l) { if (x in ara) { c[x] = l[x]; } }
      const u = G.ajusta6(V, l, d), v = G.ajusta6(V, c, d); E.punts.forEach(p => dif.push(punt(v, p, null) - punt(u, p, null)));
    }
    const abs = dif.map(Math.abs).sort((x, y) => x - y);
    out.hiverns[a] = { canvi: +mitjana(abs).toFixed(1), biaix: +mitjana(dif).toFixed(1), p90: +abs[abs.length * .9 | 0].toFixed(1) };
  });
  return out;
}
function franja() {   // cada 3 dies, amagant l'estació i les bessones a menys de 300 m: [clau, dia, gruix mitjà, part amb neu, mesura, p10, p90]
  const out = [];
  E.hiverns.forEach(a => {
    const h = H[a], n = Math.min(212, Math.max(...Object.values(h.est).map(e => e.g.length)));
    for (let k = 0; k < n; k += 3) {
      const d = mou(h.inici, k); if (d > E.fins || d < E.inici) { continue; }
      const l = lectures(h, k), guanys = {}, ajust = {};
      for (const clau in E.est) {
        const c = clau.split(' ')[0]; if (!h.est[c] || h.est[c].g[k] == null) { continue; }
        const x = E.est[clau], e = V.est[c], sense = (q, y) => q === c || Math.hypot((y.lat - e.lat) * 111.3, (y.lon - e.lon) * 82.1) < .3;
        const f = Object.keys(x.vist).filter(q => q <= d && entre(q, d) <= 20).sort().pop(), aj = c in ajust ? ajust[c] : (ajust[c] = G.ajusta6(V, l, d, sense)); if (!aj) { continue; }
        let g6 = null; if (f) { const des = mou(f, -14); guanys[des] = guanys[des] || G.guanys(l, h, des, d); g6 = G.guany6(V, guanys[des], sense); }
        const g = x.punts.map((p, i) => punt(aj, p, f && x.vist[f][i] === '0' ? g6 : null)).filter(v => v > 0), m = g.length ? mitjana(g) : 0, I = G.interval6(V, Math.round(m / 5) * 5);
        out.push([clau, d, m, g.length / x.punts.length, h.est[c].g[k], I.p10, I.p90]);
      }
    }
  });
  return out;
}
process.stdout.write(JSON.stringify(process.argv[2] === 'xarxa' ? xarxa() : franja()));
