#!/usr/bin/env node
// Línies de gruix del mapa (gruix-linies.js) sobre mapes inventats dels quals se sap la resposta.
const path = require('path'), G = require(path.join(__dirname, '..', '..', 'gruix-linies.js'));
const W = 600, H = 400, KM = 0.1;
let mal = 0;
function cal(be, text) { if (!be) { mal++; console.error('MALAMENT:', text); } }
function mapa(fv, dins) {
  const val = new Uint16Array(W * H), inf = new Uint8Array(W * H);
  for (let y = 0, i = 0; y < H; y++) { for (let x = 0; x < W; x++, i++) { if (!dins || dins(x, y)) { inf[i] = 17; val[i] = Math.max(0, Math.round(fv(x, y))); } } }
  return { val, inf, w: W, h: H, km: KM };
}
const radi = (l, cx, cy) => l.map(([x, y]) => Math.hypot(x * W - cx, y * H - cy));
const nivells = L => [...new Set(L.map(x => x.cm))].join();

// Un con: cada línia és un cercle tancat, del radi que toca, i no se'n creua cap
const con = G.tot(mapa((x, y) => 240 - 1.5 * Math.hypot(x - 300, y - 200)), 1);
cal(nivells(con) === '25,50,100,200' && con.length === 4, `con: ${con.length} línies, ${nivells(con)}`);
for (const d of con.filter(x => x.cm < 200)) {   // a la punta, la mitjana amb l'entorn la fa més baixa
  const r = radi(d.l, 300, 200), toca = (240 - d.cm) / 1.5;
  cal(Math.min(...r) > toca - 4 && Math.max(...r) < toca + 4, `con, ${d.cm} cm: radi ${Math.min(...r).toFixed(1)}-${Math.max(...r).toFixed(1)} px, i ha de ser ${toca.toFixed(1)}`);
  cal(Math.hypot(d.l[0][0] - d.l[d.l.length - 1][0], d.l[0][1] - d.l[d.l.length - 1][1]) < 1e-9, `con, ${d.cm} cm: la línia no es tanca`);
}
// El límit de les zones no és cap línia: fora no hi ha dades, no pas 0 cm
cal(G.tot(mapa(() => 80, x => x < 300), 1).length === 0, 'gruix igual a tot arreu: no hi ha d\'haver línies, tampoc al límit de l\'àmbit');
const pla = G.tot(mapa((x, y) => y / 4, x => x > 100 && x < 500), 1);
cal(nivells(pla) === '25,50' && pla.every(d => d.l.every(p => p[0] * W >= 98 && p[0] * W <= 502)), 'rampa: les línies s\'han d\'acabar al límit de l\'àmbit');
cal(pla.every(d => d.l.every(p => Math.abs(p[1] * H / 4 - d.cm) < 1.5)), 'rampa: les línies no són al lloc que toca');
// Una clapa petita i el soroll de punt a punt no fan cap línia
cal(G.tot(mapa((x, y) => Math.hypot(x - 300, y - 200) < 5 ? 150 : 0), 1).length === 0, 'una clapa de 500 m no ha de fer cap línia');
let llavor = 7; const atzar = () => (llavor = (llavor * 16807) % 2147483647) / 2147483647;
cal(G.tot(mapa(() => 38 + 40 * (atzar() - 0.5)), 1).length === 0, 'el soroll no ha de fer cap línia');
cal(G.tot(mapa(() => 0), 1).length === 0, 'sense neu no hi ha d\'haver línies');
// Més lluny, menys detall
const ones = m => G.tot(m, 2).reduce((s, d) => s + d.km, 0), M = mapa((x, y) => 50 + 30 * Math.sin(x / 9) * Math.sin(y / 9) + (y - 200) / 4);
cal(ones(M) < G.tot(M, 1).reduce((s, d) => s + d.km, 0), 'amb més entorn hi ha d\'haver menys línies');
// La separació entre línies, la que surt de l'error del mapa (qualitat/gruix/linies_error.js)
cal(G.NIVELLS.join() === '25,50,100,200', 'si canvien els nivells, s\'ha de refer qualitat/gruix/linies_error.js i el text de com-funciona.html');
if (mal) { process.exit(1); }
console.log('Línies de gruix: bé.');
