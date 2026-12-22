// dades-web.js ha de tornar exactament els fitxers públics a partir de dades/web/, i fer-los servir si dades/web/ falla.
// node .github/scripts/prova_dades_web.js
const fs = require('fs'), path = require('path'), assert = require('assert');
process.chdir(path.join(__dirname, '..', '..'));
global.window = global;
let demanats = [], falla = null;
global.fetch = (f) => {
  demanats.push(f);
  return Promise.resolve({ ok: fs.existsSync(f) && !(falla && falla.test(f)), json: () => JSON.parse(fs.readFileSync(f, 'utf8')) });
};
require(path.resolve('dades-web.js'));
const llegeix = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const publics = { serie: 'dades/serie.json', perfils: 'dades/perfils.json', resum: 'dades/clima/resum.json' };

(async () => {
  for (const [nom, f] of Object.entries(publics)) {
    const bo = llegeix(f);
    demanats = []; falla = null;
    assert.deepStrictEqual(await dadesNeu[nom](), bo, nom);
    assert(!demanats.includes(f), nom + ' no ha de baixar el fitxer públic');
    for (falla of [/_ara\.json$/, /_passat\./]) { assert.deepStrictEqual(await dadesNeu[nom](), bo, nom + ' sense ' + falla); }
  }
  // Mateix ordre: els perfils es recorren per dia i per zona
  falla = null;
  assert.strictEqual(JSON.stringify(await dadesNeu.perfils()), JSON.stringify(llegeix(publics.perfils)));
  assert.strictEqual(JSON.stringify((await dadesNeu.serie()).dies), JSON.stringify(llegeix(publics.serie).dies));
  const ara = await dadesNeu.perfilsAra(), tots = llegeix(publics.perfils), r = await dadesNeu.resumAra(), rt = llegeix(publics.resum);
  assert.deepStrictEqual(ara.dies, Object.fromEntries(Object.entries(tots.dies).filter(([d]) => d >= ara.des)));
  delete rt.clima; assert.deepStrictEqual(r, rt);
  const at = await dadesNeu.atles(), tt = fs.readdirSync('dades/clima').filter((f) => /^temporada_/.test(f)).map((f) => llegeix('dades/clima/' + f)).filter((t) => t.complet);
  assert.strictEqual(Object.keys(at).length, tt.length);
  tt.forEach((t) => Object.keys(t.modis.zones).forEach((z) => assert.deepStrictEqual(at[t.temporada].modis.zones[z].total, t.modis.zones[z].total, 'atles ' + t.temporada + ' ' + z)));
  console.log('dades-web.js: serie, perfils i resum idèntics als públics (també quan falta un fitxer)');
})().catch((e) => { console.error('::error::' + e.message); process.exit(1); });
