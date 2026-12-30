// Prova de la pàgina Clima amb dades preparades (trobades a la revisió del 30-12-2026). Falla si
//  1) la temporada en curs es dibuixa o es llegeix passat l'últim dia clar de la zona, o no diu que després hi ha hagut núvols,
//  2) diu que VIIRS i Sentinel-2 es contradiuen quan el que passa és que ha nevat entre l'un i l'altre,
//  3) un albedo poc fiable surt com a conclusió,
//  4) la fitxa d'una nevada posa entre les zones de l'oest o de l'est una que no n'ha guanyat,
//  5) amb el dit no s'obre l'episodi que s'ha tocat de prop, o amb teclat es perd el focus en tancar la fitxa o triar una temporada,
//  6) les taules de fusió i de rànquing surten tallades en tauletes, o el botó de l'indicador de l'enllaç queda fora de la pantalla,
//  7) els colors del monitor de sequera surten a la fila d'una altra zona, o les zones amb dades de dies diferents no diuen de quin dia són,
//  8) algun d'aquests textos surt en català a les versions en castellà o anglès.
//
//   npm install --no-save playwright && npx playwright install chromium && node .github/scripts/prova_clima.js
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ARREL = path.resolve(__dirname, '..', '..'), json = (f) => JSON.parse(fs.readFileSync(path.join(ARREL, f), 'utf8'));
const TIPUS = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
const srv = http.createServer((q, r) => {
  const f = path.join(ARREL, decodeURIComponent(new URL(q.url, 'http://x').pathname));
  if (!f.startsWith(ARREL + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': TIPUS[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});
let errors = 0;
function ok(c, nom, info) { if (!c) { errors++; } console.log((c ? 'ok    ' : (process.env.GITHUB_ACTIONS ? '::error::' : 'ERROR ')) + nom + (c || info === undefined ? '' : ': ' + JSON.stringify(info))); }

// La temporada en curs, amb els últims sis dies tapats a tot arreu i l'albedo al 26 %. La prova atura la publicació: ha de donar el
// mateix tot l'any. A la tardor, amb pocs dies, es fan servir els de la temporada anterior, i des del març es talla a finals de febrer
const ANY = Math.max(...json('dades/web/resum_ara.json').temporades), F = 'dades/clima/temporada_' + ANY + '.json', TOT = "Tota l'àrea", DIA = 86400000;
function talla(o, n) { return Array.isArray(o) ? o.slice(0, n) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, talla(v, n)])) : o; }
const T = (() => {
  let t = json(F); const n = Number(process.env.DIES) || t.modis.zones[TOT].total.length;   // DIES=5 o 300: per provar-la com si fos la tardor o l'estiu
  if (n < 80 || n > t.modis.zones[TOT].total.length) { t = Object.assign(json('dades/clima/temporada_' + (ANY - 1) + '.json'), { temporada: ANY, inici: t.inici, actualitzat: t.actualitzat }); }
  return Object.assign(talla(t, Math.max(80, Math.min(150, n))), { zones: t.zones, arees_km2: t.arees_km2 });
})();
const iso = (i) => new Date(Date.parse(T.inici + 'T00:00:00Z') + i * DIA).toISOString().slice(0, 10);
const N = T.modis.zones[TOT].total.length, CLAR = N - 7;
function prepara() {
  const t = JSON.parse(JSON.stringify(T)); t.complet = false;
  t.modis.clar = t.modis.clar.map((v, i) => (i > CLAR ? 10 : 90)); t.modis.ultim_clar = {};
  Object.entries(t.modis.zones).forEach(([z, o]) => { t.modis.ultim_clar[z] = iso(CLAR); if (o.albedo) { o.albedo = o.albedo.map((v) => (v == null ? v : 26)); } });
  return t;
}
const EPI = json('dades/episodis.json');
{ const e = EPI.episodis[EPI.episodis.length - 1]; Object.assign(e, { tipus: 'nevada', classe: 'atlantica', zones: ['Aran - Franja Nord de la Pallaresa'] }); e.zones_pct = Object.assign({}, e.zones_pct, { 'Ribagorçana - Vall Fosca': 0 }); }

(async () => {
  await new Promise((f) => srv.listen(0, '127.0.0.1', f));
  const BASE = 'http://127.0.0.1:' + srv.address().port + '/', br = await chromium.launch();
  async function obre(p, w, h, dades) {
    const mob = w < 1000, ctx = await br.newContext({ viewport: { width: w, height: h || 800 }, isMobile: mob, hasTouch: mob, reducedMotion: 'reduce', serviceWorkers: 'block', locale: 'ca-ES', timezoneId: 'Europe/Madrid' });
    await ctx.addInitScript(() => { try { sessionStorage.setItem('portada-vista', '1'); localStorage.setItem('app-avis', 'no'); } catch (e) { /* sense emmagatzematge */ } });
    await ctx.route((u) => !u.href.startsWith(BASE) && /^http/.test(u.protocol), (r) => r.abort());
    for (const [f, d] of Object.entries(dades || {})) { await ctx.route('**/' + f + '*', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(d) })); }
    const pg = await ctx.newPage(); pg.on('pageerror', (e) => ok(false, p + ' ' + w + ' px: error de JavaScript', e.message));
    await pg.goto(BASE + p, { waitUntil: 'load', timeout: 45000 });
    await pg.waitForFunction(() => document.querySelectorAll('#r-files tr').length > 10, null, { timeout: 20000 });
    return pg;
  }
  const veu = async (pg, id) => { await pg.evaluate((i) => document.getElementById(i).scrollIntoView({ block: 'center', behavior: 'instant' }), id); await pg.waitForTimeout(700); };
  const text = (pg, id) => pg.evaluate((i) => document.getElementById(i).innerText.replace(/\s+/g, ' ').trim(), id);

  // 1, 2, 3 i 8. La temporada en curs amb núvols al final
  const textos = {};
  for (const l of ['', 'es/', 'en/']) {
    const pg = await obre(l + 'clima.html', 1280, 900, { [F]: prepara() });
    await veu(pg, 'g-sca'); await pg.waitForFunction(() => window.Chart && Chart.getChart('g-sca') && document.getElementById('sca-frase').textContent.length > 10, null, { timeout: 20000 });
    const fi = await pg.evaluate(() => Math.max(...Chart.getChart('g-sca').data.datasets.filter((s) => /^Temporada/.test(s.label)).flatMap((s) => s.data.filter((p) => p.y != null).map((p) => p.x))));
    const t = textos[l] = { nota: await text(pg, 't-sca'), dies: await text(pg, 'k-dies-d') };
    const dia = String(Number(iso(CLAR).slice(8)));
    if (!l) {
      ok(new Date(fi + DIA / 4).toLocaleDateString('sv', { timeZone: 'Europe/Madrid' }) === iso(CLAR), 'el gràfic s\'atura a l\'últim dia clar (' + iso(CLAR) + ')', new Date(fi).toISOString());
      const fr = await text(pg, 'sca-frase'); ok(new RegExp('\\b' + dia + ' ').test(fr), 'la conclusió porta la data de l\'últim dia clar', fr);
      ok(/massa núvols perquè (VIIRS|MODIS)/.test(t.nota), 'la nota diu que després hi ha hagut núvols, i per a quin satèl·lit', t.nota);
      ok(/6 dies estimats/.test(t.dies), 'els dies de neu diuen quants són estimats', t.dies);
      // La funció sola: zona amb data pròpia, zona sense, i temporada acabada (no es toca)
      const r = await pg.evaluate(() => {
        const f = (complet) => { const x = window.finsUltimClar({ complet, inici: '2026-10-01', modis: { clar: [90, 20, 60, 10, 10], ultim_clar: { A: '2026-10-02' }, zones: { A: { total: [1, 2, 3, 3, 3], N: [1, 2, 3, 3, 3] }, B: { total: [1, 2, 3, 3, 3] } } } }).modis.zones; return [x.A.total.length, x.A.N.length, x.B.total.length]; };
        return [f(false), f(true)];
      });
      ok(JSON.stringify(r) === '[[2,2,3],[5,5,5]]', 'cada zona s\'atura al seu dia, i una temporada acabada no es toca', r);
    }
    await veu(pg, 'g-alb'); await pg.waitForFunction(() => document.getElementById('alb-avis').textContent.length > 10, null, { timeout: 20000 });
    t.albedo = await text(pg, 'k-alb'); t.avis = await text(pg, 'alb-avis');
    if (!l) { ok(!/\d/.test(t.albedo) && /26/.test(t.avis), 'un albedo del 26 % no surt com a conclusió, i la nota diu per què', [t.albedo, t.avis]); }
    await pg.context().close();
  }
  for (const l of ['es/', 'en/']) { for (const k of Object.keys(textos[''])) { ok(textos[l][k] !== textos[''][k] && !/núvols|dies |fiable per|mitjana/.test(textos[l][k]), l + ' «' + k + '» traduït', textos[l][k]); } }

  // 2. Neu nova després de la imatge de Sentinel-2: no és cap contradicció. La mateixa neu el dia de la imatge, sí. L'última imatge
  // és la d'abans dels tres últims dies de la sèrie, amb una cinquena part de la neu: la de debò canvia cada dia i pot ser posterior
  const S2 = json('dades/web/serie_ara.json'); S2.dies = S2.dies.filter((d) => d.data <= iso(N - 4));
  const u2 = S2.dies[S2.dies.length - 1];
  if (!u2 || u2.data < T.inici) { console.log('Encara no hi ha cap imatge de Sentinel-2 d\'aquesta temporada: la contradicció no es prova.'); }
  else {
    Object.values(u2.zones).forEach((z) => { ['neu_obs_ha', 'neu_est_ha', 'pct_nevat'].forEach((k) => { if (z[k] != null) { z[k] = Math.round(z[k] * 2) / 10; } }); });
    const i2 = Math.round((Date.parse(u2.data) - Date.parse(T.inici)) / DIA);
    for (const [nom, desde, surt] of [['si neva després de la imatge de Sentinel-2, no es diu que es contradiuen', i2 + 1, false], ['si el mateix dia VIIRS veu molta neu i Sentinel-2 gairebé gens, es diu', 0, true]]) {
      const t = prepara(); t.modis.clar = t.modis.clar.map(() => 90);
      Object.keys(t.modis.zones).forEach((z) => { t.modis.ultim_clar[z] = iso(N - 1); t.modis.zones[z].total = t.modis.zones[z].total.map((v, i) => (i >= desde ? 100 : 0)); });
      const pg = await obre('clima.html', 1280, 900, { [F]: t, 'dades/web/serie_ara.json': S2 }); await veu(pg, 'g-sca');
      await pg.waitForFunction(() => document.getElementById('sca-frase').textContent.length > 10, null, { timeout: 20000 });
      const pct = Number((/(\d+)\s*% de l'habitual/.exec(await text(pg, 'k-sup-d')) || [])[1]), fr = await text(pg, 'sca-frase');
      if (surt && !(pct <= 50)) { console.log('Sentinel-2 no té prou temporades per dir què és habitual aquests dies: no es prova «' + nom + '».'); }
      else { ok(/coses contràries/.test(fr) === surt, nom, fr); }
      await pg.context().close();
    }
  }

  // 4 i 5. Grans nevades
  {
    const pg = await obre('clima.html', 360, 760, { 'dades/episodis.json': EPI }); await veu(pg, 'gn-graf');
    await pg.waitForFunction(() => window.Chart && Chart.getChart('gn-graf') && document.querySelector('#gn-fitxa h4'), null, { timeout: 20000 });
    const f = await pg.evaluate(() => [...document.querySelectorAll('#gn-fitxa p')].map((p) => p.textContent).find((x) => /On ha quedat/.test(x)));
    ok(/Aran/.test(f) && !/Ribagor/.test(f), 'la fitxa només diu les zones que han guanyat neu', f);
    // Un punt petit i sol: tocar 8 px més enllà de la vora l'ha d'obrir
    await veu(pg, 'gn-graf');
    const q = await pg.evaluate(() => {
      const g = Chart.getChart('gn-graf'), c = g.canvas.getBoundingClientRect(), tots = g.data.datasets.flatMap((s, i) => g.getDatasetMeta(i).data.map((e, j) => ({ x: e.x, y: e.y, r: e.options.radius, inici: s.data[j].e.inici })));
      for (const p of tots) {
        const x = p.x + p.r + 8, y = p.y, Y = c.top + y, d = (o) => Math.hypot(o.x - x, o.y - y);
        if (p.r < 6 && x < g.chartArea.right && Y > 140 && Y < innerHeight - 120 && tots.every((o) => o === p || (d(o) > o.r + 3 && d(o) > d(p) + 2))) { return { x: c.left + x, y: Y, inici: p.inici }; }
      }
      return null;
    });
    if (q) {
      await pg.touchscreen.tap(q.x, q.y); await pg.waitForTimeout(400);
      const h = await text(pg, 'gn-fitxa'), any = q.inici.slice(0, 4), d = String(Number(q.inici.slice(8)));
      ok(h.includes(any) && new RegExp('\\b' + d + '\\b').test(h.split(any)[0]), 'tocar a 8 px d\'un punt petit obre la seva fitxa (' + q.inici + ')', h.slice(0, 80));
    } else { ok(false, 'cap punt petit i sol per provar'); }
    await pg.context().close();
  }
  {
    const pg = await obre('clima.html', 1280, 900); await veu(pg, 'gn-graf');
    await pg.waitForFunction(() => document.querySelector('#gn-fitxa .gn-x'), null, { timeout: 20000 });
    await pg.focus('#gn-fitxa .gn-x'); await pg.keyboard.press('Enter');
    ok(await pg.evaluate(() => document.activeElement.id) === 'gn-graf', 'en tancar la fitxa amb teclat, el focus torna al gràfic', await pg.evaluate(() => document.activeElement.tagName));
    await veu(pg, 'r-taula'); await pg.focus('#r-files tr[data-a="2012"] button'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(800);
    const s = await pg.evaluate(() => [document.getElementById('c-temp').value, document.activeElement.tagName, !!document.activeElement.closest('#context')]);
    ok(s.join() === '2012,H2,true', 'triar una temporada al rànquing amb teclat porta el focus al bloc', s);
    const m = await pg.evaluate(() => { const v = {}; [...document.querySelectorAll('#r-files .barra-neu')].forEach((b) => { v[Math.round(b.getBoundingClientRect().left)] = 1; }); return Object.keys(v); });
    ok(m.length === 1, 'totes les barres del rànquing comencen al mateix punt', m);
    await pg.context().close();
  }
  // Franges de sequera amb un últim dia diferent a cada zona: s'apilen, i cada dia ha de quedar a la fila de la seva
  {
    const ind = json('dades/clima/indicadors.json'), a = ind.temporada_actual, s = ind.sequera.temporades[a];
    ind.zones.forEach((z, i) => { s[z] = Object.assign({}, s[z], { classes: '3'.repeat(60 - 3 * i), percentil: Array(60 - 3 * i).fill(4) }); });
    const pg = await obre('clima.html', 1280, 900, { 'dades/clima/indicadors.json': ind }); await veu(pg, 'g-seq');
    await pg.waitForFunction(() => window.Chart && Chart.getChart('g-seq') && Chart.getChart('g-seq').getDatasetMeta(0).data.length, null, { timeout: 20000 });
    const m = await pg.evaluate(() => { const g = Chart.getChart('g-seq'); return g.data.datasets.map((d, i) => { const e = g.getDatasetMeta(i).data; return [d.label, d.data.filter((p) => p.k).length, new Set(d.data.map((p, j) => (p.k ? Math.round(e[j].y) : null)).filter((y) => y !== null)).size]; }); });
    ok(m.every((x) => x[2] === 1) && m.map((x) => x[1]).join() === ind.zones.map((z, i) => 60 - 3 * i).reverse().join(), 'cada zona del monitor de sequera ocupa una sola fila', m);
    await pg.context().close();
  }
  // Cada zona porta la data de la seva dada si no són totes del mateix dia, i cap si ho són
  for (const [l, re] of [['', /dada (del \d+|de l'1?1) (des|gen)\./], ['es/', /dato del \d+ (dic|ene)\./], ['en/', /data for \d+ (Dec|Jan)/]]) {
    for (const [nom, pas] of [['cada zona del monitor porta la seva data', 4], ['si totes són del mateix dia, la data no es repeteix a cada zona', 0]]) {
      const ind = json('dades/clima/indicadors.json'), av = ind.sequera.actual = {};
      ind.zones.forEach((z, i) => { av[z] = { data: new Date(Date.UTC(2026, 11, 11) + i * pas * DIA).toISOString().slice(0, 10), classe: i % 2 ? 'n' : '3', des_de: '2026-12-08', dies: 4, percentil: 4, mitjana15: 10, mediana: 30, sequera_des_de: '2026-12-01', sequera_dies: 11 + i * pas }; });
      const pg = await obre(l + 'clima.html', 360, 760, { 'dades/clima/indicadors.json': ind }); await veu(pg, 'seq-semafor');
      await pg.waitForFunction((n) => document.querySelectorAll('#seq-semafor li').length === n, ind.zones.length, { timeout: 20000 });
      const r = await pg.evaluate(() => [...document.querySelectorAll('#seq-semafor li')].map((e) => [e.innerText.replace(/\s+/g, ' '), Math.max(...[...e.children].map((c) => c.getBoundingClientRect().right)) <= e.getBoundingClientRect().right + 1]));
      ok(r.every((x) => re.test(x[0]) === !!pas && x[1]), l + nom, r); await pg.context().close();
    }
  }
  // 6. Taules senceres i botó de l'indicador a la vista
  for (const l of ['', 'es/', 'en/']) {
    const pg = await obre(l + 'clima.html', 701), mal = [];
    for (const w of [701, 768, 844, 941, 1024]) {
      await pg.setViewportSize({ width: w, height: 800 }); await pg.waitForTimeout(150);
      const r = await pg.evaluate(() => ['f-taula', 'r-taula'].map((i) => { const c = document.getElementById(i).parentNode; return c.scrollWidth - c.clientWidth; })); if (Math.max(...r) > 0) { mal.push([w].concat(r)); }
    }
    ok(!mal.length, l + 'les taules de fusió i rànquing hi caben de 701 a 1024 px', mal); await pg.context().close();
  }
  {
    const pg = await obre('clima.html#indicador=t_hivern', 360);
    const r = await pg.evaluate(() => { const f = document.getElementById('h-xips'), b = f.querySelector('[aria-pressed="true"]'), a = f.getBoundingClientRect(), c = b.getBoundingClientRect(); return [b.dataset.m, c.left >= a.left - 1 && c.right <= a.right + 1]; });
    ok(r.join() === 't_hivern,true', 'el botó de l\'indicador de l\'enllaç es veu', r); await pg.context().close();
  }
  await br.close(); srv.close(); console.log(errors + ' errors'); process.exit(errors ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
