#!/usr/bin/env node
// Gruix per altitud i evolució d'un punt (gruix-evolucio.js):
//   - un dia passat d'un punt surt del mateix càlcul i la mateixa regla que el mapa d'aquell dia (gruix.js calcula);
//   - el resum per altitud quadra amb una graella feta a mà;
//   - les xifres que diu el web són les de qualitat/gruix/valida_hiverns.py, i donen prou suport al que s'hi afirma.
const fs = require('fs'), path = require('path'), arrel = path.join(__dirname, '..', '..');
const llegeix = f => fs.readFileSync(path.join(arrel, f), 'utf8'), json = f => JSON.parse(llegeix(f));
const E = require(path.join(arrel, 'gruix-evolucio.js')), G = require(path.join(arrel, 'gruix.js')), V = json('dades/gruix_v6.json'), J = json('qualitat/gruix/hiverns.json');
let mal = 0; const ok = (be, que) => { console.log(be ? 'bé  ' : 'MAL ', que); if (!be) { mal++; } };

// 1. Un dia passat
const H = json('dades/gruix/dies/2023.json'), q = { p: .4, r: .5, t: [.2, -.1, .3] }, P = { lat: 42.6, lon: 1.0, alt: 2150, nord: .3, q };
const C = E.creaCalcul(G, V), lect = d => { const k = (Date.parse(d) - Date.parse(H.inici)) / 864e5, l = {}; for (const X of [H.est, H.fr]) { for (const c in X) { if (V.est[c] && X[c].g[k] != null) { l[c] = X[c].g[k]; } } } return l; };
const ma = (d, des) => { const l = lect(d); return G.punt6(G.ajusta6(V, l, d), { lat: P.lat, lon: P.lon, alt: P.alt, nord: P.nord, ...q }, des ? G.guany6(V, G.guanys(l, H, des, d)) : null).g; };
const F = vist => [{ d: '2024-01-24', vist: true }, { d: '2024-02-04', vist }, { d: '2024-03-01', vist: true }], igual = (a, b) => Math.abs(a - b) < 1e-9;
const lliure = ma('2024-02-10'), retallat = ma('2024-02-10', '2024-01-21');
ok(lliure > retallat + 5, `el dia de prova distingeix si hi havia neu (${lliure.toFixed(1)} i ${retallat.toFixed(1)} cm)`);
ok(igual(C(P, H, F(true), '2024-02-10'), lliure), 'on el satèl·lit veia neu, el càlcul sencer');
ok(igual(C(P, H, F(false), '2024-02-10'), retallat), 'on no en veia, només la guanyada des de 14 dies abans de la data del mapa setmanal');
ok(igual(C(P, H, [{ d: '2024-02-04', vist: false, ara: true }], '2024-02-10'), ma('2024-02-10', '2024-02-04')), 'la imatge del mapa d\'ara té una data exacta');
ok(igual(C(P, H, [{ d: '2024-01-10', vist: false }], '2024-02-10'), lliure), 'un mapa de més de 20 dies no retalla');
ok(igual(C(P, H, [{ d: '2024-02-11', vist: false }], '2024-02-10'), lliure), 'un mapa de després no compta');
ok(C(P, json('dades/gruix/dies/2021.json'), [], '2021-11-10') === null, 'res abans del 15-11-2021');
ok(E.elMateixDia('2024-02-29', 2022) === '2023-02-28' && E.elMateixDia('2026-12-24', 2021) === '2021-12-24' && E.elMateixDia('2027-01-03', 2023) === '2024-01-03', 'el mateix dia d\'un altre hivern');
const r = E.compara(50, [20, 45, 60, 59, null, 100]); ok(r.n === 5 && r.mes === 1 && r.menys === 2, 'menys de 10 cm de diferència no compta, i un hivern sense dada tampoc');

// 2. Resum per altitud: 4 x 2 píxels de la mateixa latitud; zona 1 i zona 2; un núvol, un píxel fora de franja i un sense neu
const f = { w: 4, h: 2, l: [[42, 0], [43, 1]], lat: [42.5, 42.5], alt: [1800, 1840, 1760, 1860, 2100, 2100, 2400, 2400], inf: [17, 1, 49, 17, 17, 2, 2, 2] };
const [z1, z2, tot] = E.perAltitud(f, [30, 10, 90, 500, 40, 0, 60, 20], [[1, 1], [2, 2], [1, 2]]), prop = (a, b) => Math.abs(a - b) < 1e-6;
ok(prop(z1[0].g, 20) && prop(z1[0].neu, 1) && prop(z1[0].vist, 2 / 3), 'la franja és de ±50 m i els núvols no compten');
ok(z2[1].g === null && z2[1].neu === 0 && E.mena(z2[1]) === 'sense' && prop(z2[2].g, 40), 'sense neu no és un gruix');
ok(prop(tot[1].g, 40) && prop(tot[1].neu, .5), 'la suma de zones');
ok(E.mena({ km2: .3, vist: 1, neu: 1, g: 50 }) === 'poc' && E.mena({ km2: 9, vist: .1, neu: 1, g: 50 }) === 'nuvol', 'poc terreny i massa núvols no donen cap xifra');

// 3. El que diu el web és el que s'ha mesurat
const h = J.hiverns, z = J.altituds.zona, t = J.altituds.tot, pc = x => String(Math.floor(x * 100 + .5 - 1e-9)), text = llegeix('com-funciona.html'), li = id => (text.match(new RegExp(`<li id="${id}">.*?</li>`)) || [''])[0].replace(/&nbsp;/g, ' ');
ok(E.LLINDAR === h.llindar && h.tot.be >= .8 && h.tot.contrari <= .15, `a partir de ${h.llindar} cm, l'hivern amb més neu surt bé ${pc(h.tot.be)} de cada 100 vegades`);
ok(Object.values(J.xarxa.hiverns).every(x => x.canvi < 2), 'les estacions d\'ara no canvien els hiverns passats més de 2 cm de mitjana');
ok(z.tot.dins >= .78 && z['2300-2550'].dins >= .78 && z['1900-2300'].dins >= .78, 'el marge per zona conté 8 de cada 10 mesures');
const A = li('gruix-altituds'), B = li('gruix-hiverns');
for (const [que, on, s] of [['zona', A, `el ${pc(z.tot.dins)} % de les mesures (${z.tot.estacions} estacions`], ['pitjor hivern', A, `només el ${pc(z.per_hivern['2021'])} %`], ['totes les zones', A, `només el ${pc(t.tot.dins)} %`],
  ['encert', B, `en el ${pc(h.tot.be)} % dels casos`], ['contrari', B, `en el ${pc(h.tot.contrari)} % (${h.tot.casos.toString().replace(/(\d)(?=\d{3}$)/, '$1.')} comparacions`], ['error', B, `${String(h.error_diferencia).replace('.', ',')} cm`]]) { ok(on.includes(s), `com-funciona.html, ${que}: «${s}»`); }
const v = llegeix('gruix.js').match(/gruix-evolucio\.js\?v=\d+/), c = llegeix('gruix-evolucio.js').match(/gruix-evolucio\.css\?v=\d+/);
ok(v && c, 'gruix.js baixa gruix-evolucio.js, i aquest, el seu CSS, amb versió');
process.exit(mal ? 1 : 0);
