#!/usr/bin/env node
// El mapa «Gruix de neu» (gruix.js) ha de donar el mateix que el programa amb què se n'ha mesurat l'error (qualitat/gruix/v6/gruix_v6.py):
// cada estació calculada sense les seves dades, en set dies reals, sense límit i amb una vista sense neu deu dies abans (qualitat/gruix/proves_v6.json).
const path = require('path'), arrel = path.join(__dirname, '..', '..');
const G = require(path.join(arrel, 'gruix.js')), M = require(path.join(arrel, 'dades/gruix_model.json')), V = require(path.join(arrel, 'dades/gruix_v6.json'));
let pitjor = 0, n = 0, mal = 0;
for (const c of require(path.join(arrel, 'qualitat/gruix/proves_v6.json'))) {
  const ara = {}, inc = {};
  for (const [k, s] of Object.entries(c.series)) {
    const v = s[s.length - 1], bons = s.filter(x => x !== null);
    if (v !== null) { ara[k] = v; if (s[0] !== null || bons.length > 0.6 * s.length) { inc[k] = v - Math.min(...bons); } }
  }
  for (const [k, esperat] of Object.entries(c.esperat)) {
    const e = V.est[k], prop = (q, x) => q === k || Math.hypot((x.lat - e.lat) * 111.3, (x.lon - e.lon) * 82.1) < 0.3;
    const o = { lat: e.lat, lon: e.lon, alt: e.z, nord: e.nord, p: e.p, r: G.rampa(e.pend), r5: 0, t: e.t.map((t, i) => t / V.apres.tpi_sd[i]) };
    const aj = G.ajusta6(V, ara, c.dia, prop), a = G.punt6(aj, o), b = G.punt6(aj, o, G.guany6(V, inc, prop));
    [a.cinc, a.apres, a.g, b.cinc, b.apres, b.g].forEach((g, i) => {
      if (esperat[i] === null) { return; }
      const d = Math.abs(g - esperat[i]); pitjor = Math.max(pitjor, d); n++;
      if (!(d <= 0.05)) { mal++; console.error(`${c.dia} ${k} (${i}): gruix.js ${g.toFixed(2)} cm, programa ${esperat[i]} cm`); }
    });
    const q = G.interval6(V, a.g);
    if (!(a.g === 0 || a.g >= V.tall_cm) || !(q.p10 >= 0 && q.p10 <= a.g && q.p90 >= a.g)) { mal++; console.error(`${c.dia} ${k}: tall o marge impossible`, a.g, q); }
  }
  if (G.ajusta6(V, Object.fromEntries(Object.entries(ara).slice(0, 5)), c.dia) !== null) { mal++; console.error('amb 5 estacions no s\'ha de calcular res'); }
}
if (n < 1000) { mal++; console.error('hi ha massa pocs casos', n); }
const M24 = G.model24(M);   // neu nova i canvi en 24 h (qualitat/gruix/calibra_24h.py)
for (const c of require(path.join(arrel, 'qualitat/gruix/proves_24h.json'))) {
  for (const e of c.estacions) {
    const g = G.canvi(G.ajusta(M24, c.estacions.filter(x => x !== e)), e.lat, e.lon, e.alt), d = Math.abs(g - c.esperat[e.codi]);
    pitjor = Math.max(pitjor, d); n++;
    if (!(d <= 0.05)) { mal++; console.error(`${c.dia} ${c.mode} ${e.codi}: gruix.js ${g.toFixed(2)} cm, calibració ${c.esperat[e.codi]} cm`); }
  }
}
// El canvi que s'escriu («≈ −10 cm») no pot quedar mai fora del marge que porta al costat («entre −9 i 0»), tampoc quan baixa o puja moltíssim:
// fins al 24-12-2026, a un cim amb −75 cm en 7 dies hi deia «entre −45 i 0»
const KC = require(path.join(arrel, 'dades/gruix_canvi.json'));
for (const [quin, minim, pas] of [['dia', KC.dia.llindar, 5], ['set', KC.set.llindar, 5], ['dia', M.dia.llindar, 1], ['nova', M.dia.llindar, 1]]) {   // els cims, de 5 en 5; el mapa, d'1 en 1
  for (let v = minim; v <= 400; v += 0.5) { for (const w of quin === 'nova' ? [v] : [v, -v]) {
    const m = G.margeCanvi(KC[quin].marge, w), a = pas === 5 ? G.fora5(m.p10, 'floor') : Math.floor(m.p10), b = pas === 5 ? G.fora5(m.p90, 'ceil') : Math.ceil(m.p90), x = pas === 5 ? G.rodo5(w) : Math.round(w);
    n++;
    if (!(a <= x && x <= b && b - a >= pas)) { mal++; if (mal < 20) { console.error(`${quin}: ${w} cm s'escriu ${x}, fora de ${a}…${b}`); } }
  } }
}
// La xifra de les fitxes i de la crònica (xifraCanvi): ni puja més que el gruix d'ara (g1) ni baixa més que el que hi havia (g0), i la xifra ja limitada
// queda dins del marge. Si g0 no se sap (null) no es limita res: no és el mateix que 0 cm
for (const q of ['dia', 'set']) {
  const c = KC[q];
  for (const v of [-300, -75, -33.2, -c.llindar, -3, 0, 3, c.llindar, 26, 90, 300]) { for (const g1 of [0, 2.4, 18, 60, 400]) { for (const g0 of [null, 0, 2.9, 11.7, 48, 400]) {
    const x = G.xifraCanvi(c, v, g1, g0), lim = Math.min(g1, g0 === null ? v : Math.max(-g0, v)), be = Math.abs(lim) < c.llindar ? x.v === null : x.v === G.rodo5(lim) && x.p10 <= x.v && x.v <= x.p90;
    n++;
    if (!be || (g0 === null && v < 0 && v <= -c.llindar && x.v !== G.rodo5(v))) { mal++; console.error('xifraCanvi', q, { v, g1, g0 }, x); }
  } } }
}
// Historial per triar un dia passat (dades/gruix/dies/, scripts/gruix_dies.py): tantes dades com dies, i valors possibles
const fs = require('fs'), dies = path.join(arrel, 'dades/gruix/dies');
for (const f of fs.readdirSync(dies)) {
  const H = JSON.parse(fs.readFileSync(path.join(dies, f))), est = Object.entries(H.est), llarg = Math.max(...est.map(([, e]) => e.g.length));
  if (est.length < M.min_estacions || H.inici !== f.slice(0, 4) + '-11-01') { mal++; console.error(f, 'incomplet'); }
  for (const [c, e] of est) {
    const be = ['g', 'p', 'c'].every(k => e[k].length === llarg) && e.g.every(v => v === null || (v >= 0 && v <= 400)) && e.p.every((v, i) => (v === null) === (e.c[i] === null) && v >= 0);
    if (!be || !(e.lat > 42 && e.lat < 43 && e.lon > 0.5 && e.lon < 2.6 && e.z >= M.z_min)) { mal++; console.error(f, c, 'dades impossibles'); }
  }
  for (const [c, { g }] of Object.entries(H.fr || {})) {   // estacions franceses: un valor al dia
    if (!V.est[c] || !V.est[c].fr || g.length > llarg || !g.every(v => v === null || (v >= 0 && v <= 500))) { mal++; console.error(f, c, 'dades franceses impossibles'); }
  }
}
// El mapa d'ara i el dels dies passats han de sortir de les mateixes estacions. Fins al 24-12-2026, Das hi era ara però no als dies passats:
// calibra_gruix.py descartava les que tenien un índex d'orientació de 0,0, i gruix_dies.py en treu la llista
const nostres = Object.keys(V.est).filter(c => !V.est[c].fr), sobren = Object.keys(M.nord).filter(c => !V.est[c]);
const oblidades = nostres.filter(c => !(c in M.nord));
if (oblidades.length || sobren.length) { mal++; console.error('estacions del càlcul que no són a gruix_model.json, o al revés:', oblidades, sobren); }
const TANCADES = ['Z8'];   // la Bonaigua vella, substituïda per ZE
let faltaven = nostres;   // una estació pot ser nova, però un cop hi és no pot faltar en una temporada de després
for (const f of fs.readdirSync(dies).sort()) {
  const H = JSON.parse(fs.readFileSync(path.join(dies, f))), falten = nostres.filter(c => !H.est[c] && !TANCADES.includes(c)), perdudes = falten.filter(c => !faltaven.includes(c));
  if (perdudes.length || falten.includes('DP')) { mal++; console.error(f, 'hi falten estacions del càlcul', perdudes.length ? perdudes : ['DP']); }
  faltaven = falten;
}
if (faltaven.length) { mal++; console.error('estacions que no surten a cap dia de la temporada en curs', faltaven); }
// L'herba que alguns sensors compten com a neu surt del mapa d'ara els mateixos mesos que dels dies passats (scripts/gruix_sensors.py)
const herbaPy = Object.fromEntries([...fs.readFileSync(path.join(arrel, 'scripts/gruix_sensors.py'), 'utf8').match(/^HERBA = \{(.*)\}$/m)[1].matchAll(/'(\w+)': \(([\d, ]+)\)/g)].map(m => [m[1], m[2].split(',').filter(x => x.trim()).map(Number)]));
if (JSON.stringify(herbaPy) !== JSON.stringify(G.HERBA) || !G.esHerba('CG', '2027-05-01') || G.esHerba('CG', '2027-04-30') || G.esHerba('ZC', '2027-05-01')) { mal++; console.error("l'herba no es treu igual a gruix.js i a gruix_sensors.py", herbaPy, G.HERBA); }
// Cims i estacions d'esquí del laboratori (scripts/llocs.py): les coordenades, la zona i la neu vista a cada imatge setmanal
const L = JSON.parse(fs.readFileSync(path.join(arrel, 'dades/gruix/llocs.json'))), llocs = Object.entries(L.llocs);
if (llocs.length < 20 || !L.imatges.length) { mal++; console.error('llocs.json incomplet'); }
for (const [id, l] of llocs) {
  if (!l.p.length || l.v.length !== L.imatges.length || !l.v.every(v => v.length === l.p.length) || !(l.lat > 42 && l.lat < 43 && l.alt > 1000)) { mal++; console.error('llocs.json', id, 'dades impossibles'); }
}
// Gruix d'un dia passat a cada lloc (gruixDia): el retall només pot treure neu, i amb poques lectures és null, no zero
{
  const H = JSON.parse(fs.readFileSync(path.join(dies, L.temporada + '.json'))), darrer = L.imatges[L.imatges.length - 1], f = G.gruixDia(V, H, L.imatges, darrer);
  if (f) { for (const [id, l] of llocs) { const a = f(l), b = f({ lat: l.lat, lon: l.lon, p: l.p }); n++; if (!(a >= 0 && a <= b + 1e-9)) { mal++; console.error('gruixDia', id, a, b); } } }
  if (G.gruixDia(V, { inici: H.inici, est: Object.fromEntries(Object.entries(H.est).slice(0, 5)) }, L.imatges, darrer) !== null) { mal++; console.error('gruixDia: amb 5 estacions ha de ser null'); }
}
// Canvi als cims (valida_canvi.js): sota el llindar no es dona cap número, i el llindar és més gran que l'error mitjà
const K = JSON.parse(fs.readFileSync(path.join(arrel, 'dades/gruix_canvi.json')));
for (const q of [K.dia, K.set]) { if (!(q.llindar > q.mae && q.encert >= 0.79 && q.contrari < 0.15)) { mal++; console.error('llindar del canvi sense prou suport', q); } }
// ruta.js i neu3d.js baixen els mateixos fitxers que la portada: si es canvia la versió d'un, s'ha de canviar a tot arreu
const portada = fs.readFileSync(path.join(arrel, 'index.html'), 'utf8');
for (const f of ['xema-mapa', 'gruix']) {
  const v = portada.match(new RegExp('\\b' + f + '\\.js\\?v=\\d+'))[0];
  for (const q of ['ruta.js', 'neu3d.js', 'laboratori.js']) { if (!fs.readFileSync(path.join(arrel, q), 'utf8').includes("'" + v + "'")) { mal++; console.error(q + ' no fa servir ' + v); } }
}
// Fitxes de les nevades (scripts/nevades.py, fitxa-nevada.js): els mateixos colors que la neu nova de 24 h i dades que quadren
const llegeix = f => fs.readFileSync(path.join(arrel, f), 'utf8'), graons = (t, a, b) => (t.match(a)[0].match(b) || []).join().toLowerCase().replace(/[ '"[(]/g, '');
const parells = /[[(]\d+, '#\w{6}'/g, C1 = graons(llegeix('gruix.js'), /NOVA = \[\[.*?\]\]/, parells);
if (!C1 || C1 !== graons(llegeix('fitxa-nevada.js'), /CLASSES = \[\[.*?\]\]/, parells) || C1 !== graons(llegeix('scripts/nevades.py'), /CLASSES = \[\(.*?\)\]/, parells)) { mal++; console.error('els colors de les nevades no són els de la neu nova'); }
for (const f of fs.readdirSync(path.join(arrel, 'dades/nevades')).filter(x => x.endsWith('.json'))) {
  const N = JSON.parse(llegeix('dades/nevades/' + f));
  let abans = '';
  for (const e of N.nevades) {
    const be = e.est.every((s, i) => s.cm === s.max - s.abans && s.cm >= 0 && (!i || s.cm <= e.est[i - 1].cm)) && e.est.filter(s => s.cm >= N.min_cm).length >= N.min_estacions;
    if (!be || !(e.inici >= abans && e.fi > e.inici) || e.fi > N.fins || (e.mapa && !fs.existsSync(path.join(arrel, e.mapa.split('?')[0])))) { mal++; console.error(f, e.id, 'nevada impossible'); }
    abans = e.fi;
  }
}
if (!n || mal) { process.exit(1); }
console.log(`Gruix estimat: ${n} casos iguals (diferència màxima ${pitjor.toFixed(3)} cm).`);
