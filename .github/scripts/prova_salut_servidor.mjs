// Prova de salut-servidor/servidor.mjs sense Cloudflare (Miniflare fa de Worker i de base de dades).
// Des d'una carpeta amb miniflare@4 instal·lat: node .github/scripts/prova_salut_servidor.mjs
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const { Miniflare } = createRequire(process.cwd() + '/')('miniflare');
let errors = 0;
const mira = (nom, bo, detall) => { console.log((bo ? 'ok    ' : 'ERROR ') + nom + (bo ? '' : ': ' + JSON.stringify(detall))); if (!bo) { errors++; } };
const mf = new Miniflare({ modules: [{ type: 'ESModule', path: 'servidor.mjs', contents: readFileSync(new URL('../../salut-servidor/servidor.mjs', import.meta.url), 'utf8') }],
  modulesRoot: '/', compatibilityDate: '2026-01-01', d1Databases: ['BD'], bindings: { CLAU: 'clau-de-prova', MAX_ERRORS: '5' } });
const envia = async (cos, cap = { Origin: 'https://laneuenxifres.cat' }) => (await mf.dispatchFetch('https://salut.exemple/', { method: 'POST', headers: cap, body: typeof cos === 'string' ? cos : JSON.stringify(cos) })).status;
const llegeix = async (clau = 'clau-de-prova') => { const r = await mf.dispatchFetch('https://salut.exemple/', { headers: { Authorization: 'Bearer ' + clau } }); return { estat: r.status, j: r.status === 200 ? await r.json() : null }; };
const E1 = 'typeerror@comu.js?v=166:123';

mira('un error', await envia({ p: 'index', s: 'iphone', e: E1 }) === 204);
mira('el mateix error', await envia({ p: 'index', s: 'iphone', e: E1 }) === 204);
mira('la velocitat', await envia({ p: 'cims', s: 'android', lcp: 'be', inp: 'malament', cls: 'regular' }) === 204);
for (const [nom, cos] of [['una pàgina inventada', { p: 'x', s: 'iphone', e: E1 }], ['un sistema inventat', { p: 'index', s: 'Mozilla/5.0', e: E1 }], ['text lliure a l\'error', { p: 'index', s: 'iphone', e: 'La Maria viu a Vic' }],
  ['un correu a l\'error', { p: 'index', s: 'iphone', e: 'error@algu@exemple.org:1' }], ['res per sumar', { p: 'index', s: 'iphone' }], ['una nota inventada', { p: 'index', s: 'iphone', lcp: '2531' }],
  ['res que no sigui JSON', '{'], ['null', 'null'], ['textos llargs', JSON.stringify({ p: 'index', s: 'iphone', e: E1, x: 'a'.repeat(400) })]]) { const r = await envia(cos); mira('no accepta ' + nom, r === 400, r); }
mira('ni enviaments des d\'un altre web', await envia({ p: 'index', s: 'iphone', e: E1 }, { Origin: 'https://exemple.org' }) === 403);
mira('sense clau no es pot llegir', (await llegeix('x')).estat === 401);

let r = await llegeix();
const n = Object.fromEntries(r.j.recompte.map((x) => [x.clau, x.n]));
mira('suma comptadors', n['error|index|iphone|' + E1] === 2 && n['lcp|cims|android|be'] === 1 && n['inp|cims|android|malament'] === 1 && r.j.recompte.length === 4, r.j);
const bd = await mf.getD1Database('BD');
const cols = (await bd.prepare('PRAGMA table_info(recompte)').all()).results.map((c) => c.name);
mira('només es desa el dia, el comptador i el número', cols.join() === 'dia,clau,n' && r.j.recompte.every((x) => /^\d{4}-\d\d-\d\d$/.test(x.dia)), cols);

for (let i = 0; i < 6; i++) { await envia({ p: 'index', s: 'iphone', e: 'rangeerror@a.js:' + i }); }
mira('els errors diferents tenen un màxim al dia', await envia({ p: 'index', s: 'iphone', e: 'rangeerror@b.js:1' }) === 429);
mira('però els coneguts continuen sumant', await envia({ p: 'index', s: 'iphone', e: E1 }) === 204);
await bd.prepare("INSERT INTO recompte VALUES ('2020-01-01', 'lcp|index|iphone|be', 9)").run();
r = await llegeix(); mira('el que té més de 30 dies s\'esborra', r.j.recompte.every((x) => x.dia > '2020-01-01'), r.j.recompte[0]);
await bd.prepare("UPDATE recompte SET n = 15000 WHERE clau = 'total'").run();
mira('quan s\'arriba al màxim del dia deixa d\'escriure', await envia({ p: 'index', s: 'iphone', lcp: 'be' }) === 429);
await mf.dispose();
console.log(errors + ' errors'); process.exit(errors ? 1 : 0);
