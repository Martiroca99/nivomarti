// Captures per a la story de promoció (no forma part del web). node promo/captura.mjs
import { chromium, devices } from 'playwright';
import fs from 'fs'; import path from 'path';
const ARREL = path.resolve('.'), OUT = path.resolve('promo/out');
fs.mkdirSync(OUT, { recursive: true });
const TIPUS = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml', geojson: 'application/json', webmanifest: 'application/json', woff2: 'font/woff2' };
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const MOBIL = { ...devices['Pixel 7'], deviceScaleFactor: 3 };
const ESCRIPTORI = { viewport: { width: 1500, height: 950 }, deviceScaleFactor: 2 };
async function ctx(opts) {
  const c = await b.newContext({ ...opts, serviceWorkers: 'block', locale: 'ca-ES', timezoneId: 'Europe/Madrid' });
  await c.route('http://web.local/**', async (r) => {
    let u = new URL(r.request().url()).pathname; if (u.endsWith('/')) { u += 'index.html'; }
    const f = path.join(ARREL, decodeURIComponent(u));
    if (!fs.existsSync(f)) { return r.fulfill({ status: 404, body: '' }); }
    r.fulfill({ body: fs.readFileSync(f), contentType: TIPUS[f.split('.').pop()] || 'application/octet-stream' });
  });
  await c.addInitScript(() => { try { localStorage.setItem('app-avis', 'no'); localStorage.setItem('portada-vista', '1'); } catch (e) {} });
  return c;
}
async function fes(nom, opts, url, accio) {
  const t = Date.now();
  try {
    const c = await ctx(opts), p = await c.newPage();
    p.on('pageerror', (e) => console.log(nom, 'ERR', e.message));
    await p.goto('http://web.local/' + url, { waitUntil: 'load', timeout: 90000 });
    await p.waitForTimeout(5000);
    await p.evaluate(() => { const s = document.getElementById('portada'); if (s) { s.remove(); } });
    await accio(p);
    await c.close();
  } catch (e) { console.log(nom, 'FALLA', e.message); }
  console.log(nom, Math.round((Date.now() - t) / 1000), 's');
}
const espera = (p, ms) => p.waitForTimeout(ms);
async function elem(p, sel, f) { const e = p.locator(sel).first(); await e.scrollIntoViewIfNeeded(); await espera(p, 2500); await e.screenshot({ path: path.join(OUT, f) }); }

// 1. Neu en 3D (ortofoto + neu), mòbil i ordinador
for (const [nom, o] of [['neu3d_mobil', MOBIL], ['neu3d_ordinador', ESCRIPTORI]]) {
  for (const [k, hash] of [['estats', 'll=42.667,1.398&zm=12.4&b=165&p=72'], ['aran', 'll=42.70,0.80&zm=11.4&b=160&p=74'], ['pirineu', 'z=tot']]) {
    await fes(nom + '_' + k, o, 'neu3d.html#' + hash, async (p) => {
      await espera(p, 45000);
      await p.screenshot({ path: path.join(OUT, nom + '_' + k + '.png') });
      await elem(p, '.n3-escena-caixa', nom + '_' + k + '_mapa.png');
    });
  }
}
// 2. Portada: mapa ortofoto amb la neu blanca + estacions XEMA
for (const [nom, o] of [['mapa_mobil', MOBIL], ['mapa_ordinador', ESCRIPTORI]]) {
  await fes(nom, o, 'index.html', async (p) => {
    await p.locator('#mapa-neu').scrollIntoViewIfNeeded(); await espera(p, 20000);
    await elem(p, '#mapa-neu', nom + '.png');
    await p.screenshot({ path: path.join(OUT, nom + '_pantalla.png') });
    try { await p.locator('#mapa-neu .leaflet-control-zoom-in').click(); await espera(p, 1500); await p.locator('#mapa-neu .leaflet-control-zoom-in').click(); await espera(p, 12000); await elem(p, '#mapa-neu', nom + '_zoom.png'); } catch (e) { console.log('zoom', e.message); }
  });
}
// 3. Assistent «Vull sortir…»
await fes('assistent', MOBIL, 'muntanya.html', async (p) => {
  await espera(p, 8000);
  await elem(p, '#assistent', 'assistent_mobil.png');
  const opc = await p.$$eval('#as-on option', (os) => os.map((o) => [o.value, o.textContent]));
  const e = opc.find((o) => /Estats/.test(o[1])); if (e) { await p.selectOption('#as-on', e[0]); await espera(p, 6000); await elem(p, '#assistent', 'assistent_estats_mobil.png'); }
});
// 4. Fitxes de cim, estació i ruta
for (const [nom, url] of [['cim_estats', 'cims/pica-estats.html'], ['cim_montardo', 'cims/montardo.html'], ['ruta_estats', 'rutes/pica-estats-vallferrera.html'], ['ruta_nuria', 'rutes/puigmal-nuria.html'], ['estacio_baqueira', 'estacions/baqueira.html']]) {
  await fes(nom, MOBIL, url, async (p) => {
    await espera(p, 12000);
    await p.evaluate(() => window.scrollTo(0, document.querySelector('header').offsetHeight - 10)); await espera(p, 4000);
    await p.screenshot({ path: path.join(OUT, nom + '_1.png') });
    await p.evaluate(() => window.scrollBy(0, innerHeight * 0.9)); await espera(p, 4000);
    await p.screenshot({ path: path.join(OUT, nom + '_2.png') });
    await p.evaluate(() => window.scrollBy(0, innerHeight * 0.9)); await espera(p, 4000);
    await p.screenshot({ path: path.join(OUT, nom + '_3.png') });
  });
}
await b.close();
