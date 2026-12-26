// Mapa 3D en moviment (neu3d.js i neu3d-moviment.js): quins dies surten a l'hivern en moviment i com es mou la càmera del vol.
//   node .github/scripts/prova_neu3d_moviment.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert';
const arrel = path.join(import.meta.dirname, '../..'), llegeix = (f) => fs.readFileSync(path.join(arrel, f), 'utf8');

// ---------- Dies de l'hivern: només amb una imatge clara de veritat ----------
const s = llegeix('neu3d.js'), ini = s.indexOf('const TOTA = '), fi = s.indexOf('const hiverns = ');
assert(ini > 0 && fi > ini, 'no trobo diesHivern a neu3d.js');
const { diesHivern, anyHivern } = vm.runInNewContext(s.slice(ini, fi) + '\n({ diesHivern, anyHivern })', {});
assert.deepStrictEqual(['2025-11-05', '2026-01-10', '2026-07-31', '2026-10-01'].map(anyHivern), [2025, 2025, 2025, 2026]);

const dia = (data, visible, neu_obs_ha, neu_est_ha = neu_obs_ha) => ({ data, visible, zones: { "Tota l'àrea": { neu_obs_ha, neu_est_ha, pct_nevat: neu_est_ha / 3000 } } });
const idx = { temporades: { 2025: [
  { d: '2025-11-09', f: 'a.png', neu_ha: 34668 },                   // ajunta dies de molta neu i un de clar amb quasi gens: no és el mapa de cap dia
  { d: '2025-11-23', f: 'b.png', hd: 'b_hd.png', neu_ha: 90000 },   // surt, amb la data de la imatge i no la del diumenge
  { d: '2025-11-30', f: 'c.png', neu_ha: 90000 },                   // la mateixa imatge que la setmana d'abans: no es repeteix
  { d: '2025-12-07', f: 'd.png', neu_ha: 120000 },                  // l'última imatge tenia núvols
  { d: '2025-12-28', f: 'e.png', neu_ha: 120000 },                  // cap imatge en dues setmanes
  { d: '2026-01-04', f: null, neu_ha: 0 }, { d: '2026-01-11', f: 'g.png', neu_ha: 150000, amaga: true }
] } };
const serie = [dia('2025-11-05', 98, 427), dia('2025-11-20', 95, 91000, 92000), dia('2025-12-06', 60, 110000), dia('2026-01-03', 96, 140000), dia('2026-01-10', 97, 150000)];
const plan = (x) => JSON.parse(JSON.stringify(x));
assert.deepStrictEqual(plan(diesHivern(2025, idx, [], serie)), [{ d: '2025-11-20', url: 'b_hd.png', setmana: '2025-11-23', km2: 920 }]);
// Una imatge amb el seu mapa surt sempre que sigui clara, i passa davant del mapa setmanal del mateix dia
assert.deepStrictEqual(plan(diesHivern(2025, idx, [{ d: '2025-11-20', f: 'im.png' }, { d: '2025-12-06', f: 'nuvols.png' }], serie)).map((x) => x.url), ['im.png']);

// Amb les dades de veritat: dies clars, en ordre, sense repetir, de l'hivern que toca i amb el fitxer al lloc
const real = JSON.parse(llegeix('dades/timelapse/index.json')), imatges = JSON.parse(llegeix('dades/timelapse/imatges.json')).imatges;
const tot = JSON.parse(llegeix('dades/web/serie_ara.json')).dies, sencera = fs.existsSync(path.join(arrel, 'dades/serie.json')) ? JSON.parse(llegeix('dades/serie.json')).dies : tot;
let quants = 0;
Object.keys(real.temporades).map(Number).forEach((any) => {
  const l = diesHivern(any, real, imatges, sencera);
  l.forEach((x, i) => {
    quants++; assert(anyHivern(x.d) === any && (!i || x.d > l[i - 1].d), any + ': ordre dels dies');
    assert(sencera.some((q) => q.data === x.d && q.visible >= 90), x.d + ' no és una imatge clara');
    assert(fs.existsSync(path.join(arrel, x.url)), 'no hi ha ' + x.url);
  });
});
assert(quants > 0, 'cap dia');

// ---------- Càmera del vol ----------
globalThis.window = globalThis.window || { URL_GEOINDEX: 'https://www.icgc.cat/geoindex' };   // el posa comu.js
const { cami, altura, durada, FRACCIONS } = await import(path.join(arrel, 'neu3d-moviment.js'));
const PAS = 25, punt = (x, y, alt) => ({ lat: 42.4 + y / 110574, lon: 2.1 + x / (111320 * Math.cos(42.4 * Math.PI / 180)), alt });
// Una muntanya de mentida: carenes i valls de 700 m de desnivell cada 3 km
const relleu = (x, y) => 2000 + 350 * Math.sin(x / 480) * Math.cos(y / 480);
const rutes = {
  recta: Array.from({ length: 200 }, (_, i) => [0, i * PAS]),
  'anada i tornada': Array.from({ length: 401 }, (_, i) => [0, (i <= 200 ? i : 400 - i) * PAS]),
  'ziga-zaga': Array.from({ length: 400 }, (_, i) => { const k = i % 16; return [(k < 8 ? k : 16 - k) * PAS * 0.95, i * PAS * 0.3]; }),
  volta: Array.from({ length: 480 }, (_, i) => [1900 * Math.sin(i / 480 * 2 * Math.PI), 1900 * Math.cos(i / 480 * 2 * Math.PI)]),
  curta: Array.from({ length: 12 }, (_, i) => [i * PAS, 0]),
  llarga: Array.from({ length: 1600 }, (_, i) => [i * PAS, 900 * Math.sin(i / 60)])
};
for (const [nom, xy] of Object.entries(rutes)) {
  const m = xy.map(([x, y]) => punt(x, y, relleu(x, y))); if (nom === 'llarga') { for (let i = 300; i < 340; i++) { m[i].alt = null; } }
  const C = cami(m, 1500), terra = m.map((_, i) => FRACCIONS.map((f) => relleu(C.cx[i] + (C.x[i] - C.cx[i]) * f + xy[0][0], C.cy[i] + (C.y[i] - C.cy[i]) * f + xy[0][1]))), z = altura(C, terra, 660), s = C.v / PAS;
  let gir = 0, puja = 0, aire = Infinity, mira = Infinity;
  for (let i = 0; i < m.length; i++) {
    assert([C.x[i], C.y[i], C.z[i], C.gir[i], C.cx[i], C.cy[i], z[i]].every(Number.isFinite), nom + ': valor no finit');
    if (i) { gir = Math.max(gir, Math.abs(C.gir[i] - C.gir[i - 1]) * s * 180 / Math.PI); puja = Math.max(puja, Math.abs(z[i] - z[i - 1]) * s); }
    aire = Math.min(aire, z[i] - terra[i][0]);
    FRACCIONS.slice(1).forEach((f, k) => { mira = Math.min(mira, z[i] + (C.z[i] - z[i]) * f - terra[i][k + 1]); });
  }
  console.log(nom.padEnd(16), Math.round(durada((m.length - 1) * PAS)) + ' s,', 'gir màxim ' + gir.toFixed(0) + '°/s,', 'puja ' + puja.toFixed(0) + ' m/s,', 'aire sota la càmera ' + aire.toFixed(0) + ' m,', 'mirada ' + mira.toFixed(0) + ' m');
  assert(gir < 35, nom + ': la càmera gira massa de pressa'); assert(aire > 120, nom + ': la càmera toca a terra'); assert(mira > 0, nom + ': una muntanya tapa el punt');
}
// El canvi de dia, de cop: MapLibre no repinta el terreny durant una transició d'opacitat, i el dia vell hi quedaria amb la data nova
const transicions = [...fs.readFileSync(new URL('../../neu3d-moviment.js', import.meta.url), 'utf8').matchAll(/'raster-opacity-transition'(?:,|:) \{ duration: ([^,} ]+)/g)].map((x) => x[1]);
assert(transicions.length >= 2 && transicions.every((x) => x === '0'), "la neu en moviment no pot tenir transició d'opacitat: " + transicions);
// On la imatge no hi arriba no se sap si hi ha neu: al gruix del vol no pot comptar ni com a neu ni com a terra pelat
const pagina = fs.readFileSync(new URL('../../neu3d.js', import.meta.url), 'utf8');
assert(/gruixRuta:[^\n]*p\.neu === 'nuvol' \|\| p\.neu === 'passada' \? null/.test(pagina), 'el gruix del vol ha de tractar «passada» com un núvol');
// La data que es llegeix volant és la de la imatge del lloc on passa la ruta, no la del lloc que es mirava abans (el 26-12-2026, sobre Núria, «15 des.» en lloc de «24 des.»)
assert(/tram !== V\.tram\) \{ V\.tram = tram; ctx\.dataDe\(p\); \}/.test(llegeix('neu3d-moviment.js')) && /dataDe: \(p\) => revisaRotul\(null, p\)/.test(pagina), 'el vol ha de posar la data del lloc on passa');
// El gruix del vol, amb les mateixes paraules que la fitxa del punt al mateix mapa i que la de la portada.
// Fins al 26-12-2026, on la imatge tenia neu i el model en donava menys de 5 cm, la fitxa deia «menys de 5 cm» i el vol, «sense neu», amb
// el marcador sobre blanc
globalThis.window = globalThis.window || {};
const importa = (f) => import(new URL('../../' + f, import.meta.url).href), { textGruix, TXT } = await importa('neu3d-moviment.js'), { filaGruix } = await importa('neu3d-punt.js');
const gx = llegeix('gruix.js'), ig = gx.indexOf('  function textPunt('), rodo = /  function rodo\(g\).*/.exec(gx);
assert(ig > 0 && rodo, 'no trobo textPunt o rodo a gruix.js');
const portada = vm.runInNewContext(rodo[0] + gx.slice(ig, gx.indexOf('\n  }\n', ig) + 4) + '\n(g, vist, neu, passat) => textPunt({ g, vist, p10: 0, p90: 0 }, "total", passat || null, { neu })', { nf: String, BETA: '', MOTIUS: {}, motiuPunt: () => '', dEl: () => '', diaAny: () => '' });
const VIST = { sense: 0, neu: 1, clapes: 2, nuvol: 3 }, net = (x) => x.replace(/ (o quasi gens|o casi nada|or hardly any)$/, '').toLowerCase();   // VIST: el codi de queVeu(), a gruix.js
const diu = (html) => /:<\/span> <span>([^<]+)</.exec(html)[1];
assert.strictEqual(diu(portada(0, 0, 'neu', '2026-12-10')), 'sense neu o quasi gens', 'la neu de la imatge d\'avui no diu res d\'un dia passat');
for (const g of [0, 5, 9, 10, 12, 13, 47, 140]) {
  for (const [neu, vist] of Object.entries(VIST)) {
    const vol = textGruix(g, neu, TXT.ca), quan = `amb ${g} cm i la imatge «${neu}»`;
    // També quan el gruix es retalla amb una imatge més vella (vist: 0) que la que es veu
    for (const v of neu === 'neu' || neu === 'clapes' ? [vist, 0] : [vist]) {
      assert.strictEqual(net(diu(portada(g, v, neu))), vol, quan + ', el vol i la portada han de dir el mateix');
      assert.strictEqual(net(filaGruix({ g, vist: v, p10: 0, p90: 0 }, { LANG: 'ca', nfL: String, dataL: String }, false, neu).val), vol, quan + ', el vol i la fitxa del punt han de dir el mateix');
    }
  }
}
assert(['ca', 'es', 'en'].every((l) => new Set([textGruix(0, 'sense', TXT[l]), textGruix(0, 'neu', TXT[l]), textGruix(7, 'neu', TXT[l])]).size === 3), 'textos del gruix del vol');
assert(/textGruix\(g, p\.neu, T\)/.test(llegeix('neu3d-moviment.js')), 'el vol ha de fer servir textGruix amb el que veia la imatge en aquell punt');
assert(/v === 'sense' && r\.m\[i\]\.neu === 'sense'/.test(llegeix('ruta.js')) && /x\.veia\[it\.dataIndex\] === 'sense' \? 'sense neu' : 'menys de 5\\u00a0cm'/.test(llegeix('ruta.js')), 'el gràfic del planificador, també');
console.log('Mapa 3D en moviment, ' + quants + ' dies i càmera del vol: correcte');
