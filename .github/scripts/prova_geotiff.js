// Prova del GeoTIFF del gruix (gruix-geotiff.js): fa un fitxer petit i en torna a llegir els valors, les bandes buides, la georeferència i les metadades.
//   node .github/scripts/prova_geotiff.js
'use strict';
const zlib = require('zlib'), path = require('path'), assert = require('assert');
const { GruixGeotiff } = require(path.join(__dirname, '../../gruix-geotiff.js'));
// Al navegador, window.credit.text és a comu.js; aquí surt del mateix i18n/credits.json
const FONTS = require('../../i18n/credits.json').fonts;
globalThis.window = { credit: { text: ks => ks.split(' ').map(k => FONTS[k].ca.replace('{any}', '2026')).join(' · ') } };
const w = 70, h = 130, n = w * h, val = new Uint16Array(n), inf = new Uint8Array(n), alt = new Int16Array(n);
for (let i = 0; i < n; i++) { inf[i] = i % 7 === 0 ? 0 : (i % 5 === 0 ? 9 : 2) | (i % 3 << 4); alt[i] = 900 + i % 11 * 100; val[i] = i % 4 === 0 ? 0 : i % 401; }
const e = { w, h, limits: [[42, 0.6], [42.9, 2.4]], val, inf, alt, zMin: 1000, par: 8, vella: [false, true], andorra: false, passat: false, error: 25.6, mitjaProva: 61, estacionsProva: 36, hivernsProva: 6,
  interval: g => ({ p10: g / 2, p90: g * 2 }), quan: '2026-12-23 12:30 Europe/Madrid', imatges: [{ nom: 'Pirineu català', data: '2026-12-15', vella: false }] };
(async () => {
  const b = Buffer.from(await GruixGeotiff.fes(e)), T = {}, mida = { 2: 1, 3: 2, 4: 4, 12: 8 };
  assert.strictEqual(b.toString('latin1', 0, 2), 'II'); assert.strictEqual(b.readUInt16LE(2), 42);
  const dir = b.readUInt32LE(4); let abans = 0;
  for (let i = 0; i < b.readUInt16LE(dir); i++) {
    const p = dir + 2 + i * 12, t = b.readUInt16LE(p), k = b.readUInt16LE(p + 2), c = b.readUInt32LE(p + 4), q = c * mida[k] > 4 ? b.readUInt32LE(p + 8) : p + 8;
    assert(t > abans, 'etiquetes desordenades'); abans = t;
    T[t] = k === 2 ? b.toString('utf8', q, q + c - 1) : Array.from({ length: c }, (_, j) => k === 3 ? b.readUInt16LE(q + 2 * j) : k === 4 ? b.readUInt32LE(q + 4 * j) : b.readDoubleLE(q + 8 * j));
  }
  assert.deepStrictEqual([T[256][0], T[257][0], T[277][0], T[259][0]], [w, h, 3, 8]);
  const tot = Buffer.concat(T[273].map((o, i) => zlib.inflateSync(b.subarray(o, o + T[279][i])))), v = (banda, i) => tot.readInt16LE((banda * n + i) * 2);
  assert.strictEqual(tot.length, n * 6);
  for (let i = 0; i < n; i++) {
    const dins = inf[i] && alt[i] >= 1000, marge = dins && val[i] && (inf[i] >> 4 || (inf[i] & 15) >= 8);
    assert.strictEqual(v(0, i), dins ? val[i] : -9999, 'gruix ' + i);
    assert.strictEqual(v(1, i), marge ? Math.round(val[i] / 2) : -9999, 'marge ' + i); assert.strictEqual(v(2, i), marge ? val[i] * 2 : -9999, 'marge ' + i);
  }
  const y = lat => Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) * 6378137;
  assert(Math.abs(T[33922][3] - 66791.695) < 0.01 && Math.abs(T[33922][4] - y(42.9)) < 0.01 && Math.abs(T[33922][4] - T[33550][1] * h - y(42)) < 0.01, 'georeferència');
  assert(T[34735].includes(3857) && T[42113] === '-9999');
  ['BETA', '25,6 cm', '2026-12-23', '2026-12-15', 'CC BY 4.0', 'conté dades modificades de Copernicus Sentinel 2017–2026'].forEach(t => assert(T[42112].includes(t), 'falta «' + t + '»'));
  console.log('GeoTIFF del gruix: ' + n + ' píxels i 3 bandes iguals, georeferència i metadades bones');
})().catch(x => { console.error(x); process.exit(1); });
