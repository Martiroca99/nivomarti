// Captures per a les stories del 14 de desembre (no forma part del web). node promo/captura14.mjs
import { chromium } from 'playwright';
import fs from 'fs'; import path from 'path'; import { execSync } from 'child_process';
const ARREL = path.resolve('.'), OUT = path.resolve('promo/out14'), FR = path.resolve('/tmp/fr');
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(FR, { recursive: true });
const TIPUS = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml', geojson: 'application/json', webmanifest: 'application/json', woff2: 'font/woff2' };
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const MOBIL = { viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
async function ctx() {
  const c = await b.newContext({ ...MOBIL, serviceWorkers: 'block', locale: 'ca-ES', timezoneId: 'Europe/Madrid' });
  await c.route('http://web.local/**', async (r) => {
    let u = new URL(r.request().url()).pathname; if (u.endsWith('/')) { u += 'index.html'; }
    const f = path.join(ARREL, decodeURIComponent(u));
    if (!fs.existsSync(f)) { return r.fulfill({ status: 404, body: '' }); }
    let body = fs.readFileSync(f);
    if (u.endsWith('/neu3d.js')) {   // només per a la captura: mapa nítid a 3x i accessible des de fora
      body = body.toString().replace('MOBIL ? 1.5 : 2)', '3)').replace("mapa.addControl(new ml.FullscreenControl", "window.__m = mapa; mapa.addControl(new ml.FullscreenControl");
    }
    r.fulfill({ body, contentType: TIPUS[f.split('.').pop()] || 'application/octet-stream' });
  });
  await c.addInitScript(() => { try { localStorage.setItem('app-avis', 'no'); sessionStorage.setItem('portada-vista', '1'); } catch (e) {} });
  return c;
}
const espera = (p, ms) => p.waitForTimeout(ms);
const quiet = (p) => p.evaluate(() => new Promise((r) => { const m = window.__m; const t = setTimeout(r, 25000); const ok = () => { clearTimeout(t); requestAnimationFrame(() => requestAnimationFrame(r)); }; if (m.loaded() && m.areTilesLoaded()) { m.once('idle', ok); m.triggerRepaint(); } else { m.once('idle', ok); } }));
async function obre3d(hash) {
  const c = await ctx(), p = await c.newPage();
  p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.goto('http://web.local/neu3d.html#' + hash, { waitUntil: 'load', timeout: 90000 });
  await espera(p, 8000);
  await p.locator('.n3-escena-caixa').scrollIntoViewIfNeeded();
  await p.locator('.maplibregl-ctrl-fullscreen').click();
  await espera(p, 4000); await quiet(p); await espera(p, 3000); await quiet(p);
  return [c, p];
}
const t0 = Date.now(), log = (m) => console.log(Math.round((Date.now() - t0) / 1000) + 's', m);
// Fotos netes del 3D (sense botons ni rètols) + posició en pantalla dels cims
const CIMS = { estats: [1.3976, 42.6668], montcalm: [1.4067, 42.6714], aneto: [0.6566, 42.6312], puigmal: [2.1167, 42.3833] };
for (const [k, hash] of [
  ['n_estats', 'll=42.667,1.398&zm=12.4&b=165&p=72'],
  ['n_estats_lluny', 'll=42.69,1.40&zm=11.9&b=170&p=75'],
  ['n_estats_sw', 'll=42.66,1.39&zm=11.6&b=200&p=75'],
  ['n_aran', 'll=42.72,0.85&zm=10.8&b=170&p=75'],
  ['n_puigmal', 'll=42.40,2.11&zm=11.8&b=185&p=75'],
]) {
  try {
    const [c, p] = await obre3d(hash);
    await p.addStyleTag({ content: '.n3-sobre,.n3-controls,.maplibregl-control-container,#n3-carrega{display:none!important}' });
    await p.evaluate(() => { const m = window.__m; m.getStyle().layers.forEach((l) => { if (l.type === 'symbol') { m.setLayoutProperty(l.id, 'visibility', 'none'); } }); });
    await quiet(p); await espera(p, 1500);
    await p.screenshot({ path: path.join(OUT, k + '.png') });
    const pos = await p.evaluate((C) => { const o = {}; for (const n in C) { const q = window.__m.project(C[n]); o[n] = [q.x, q.y]; } return o; }, CIMS);
    fs.writeFileSync(path.join(OUT, k + '.json'), JSON.stringify(pos));
    await c.close(); log(k);
  } catch (e) { log(k + ' FALLA ' + e.message); }
}
await b.close();
