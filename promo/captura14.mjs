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
// 1. Fotos del 3D a pantalla completa
for (const [k, hash] of [
  ['estats', 'll=42.667,1.398&zm=12.4&b=165&p=72'],
  ['estats2', 'll=42.655,1.40&zm=12.9&b=200&p=74'],
  ['aran', 'll=42.70,0.80&zm=11.4&b=160&p=74'],
  ['maladeta', 'll=42.64,0.66&zm=12.2&b=150&p=72'],
  ['puigmal', 'll=42.385,2.115&zm=12.4&b=185&p=72'],
  ['cadi', 'll=42.29,1.68&zm=12.0&b=190&p=70'],
  ['pirineu', 'z=tot'],
]) {
  try { const [c, p] = await obre3d(hash); await p.screenshot({ path: path.join(OUT, '3d_' + k + '.png') }); await c.close(); log('3d ' + k); } catch (e) { log('3d ' + k + ' FALLA ' + e.message); }
}
// 2. Vídeo: volta lenta al voltant de la Pica d'Estats (fotograma a fotograma)
try {
  const [c, p] = await obre3d('ll=42.667,1.398&zm=12.5&b=120&p=72');
  const N = 270;
  for (let i = 0; i < N; i++) {
    await p.evaluate((b) => window.__m.jumpTo({ bearing: b }), 120 + i * 0.3);
    await quiet(p);
    await p.screenshot({ path: path.join(FR, String(i).padStart(4, '0') + '.jpg'), type: 'jpeg', quality: 94 });
    if (i % 30 === 0) { log('fotograma ' + i); }
  }
  execSync(`ffmpeg -y -loglevel error -framerate 30 -i ${FR}/%04d.jpg -c:v libx264 -crf 15 -preset slow -pix_fmt yuv420p ${OUT}/3d_volta.mp4`);
  for (const i of [0, 135, 269]) { fs.copyFileSync(path.join(FR, String(i).padStart(4, '0') + '.jpg'), path.join(OUT, '3d_volta_' + i + '.jpg')); }
  await c.close(); log('video');
} catch (e) { log('video FALLA ' + e.message); }
// 3. Mapa de la portada (ortofoto + neu blanca + estacions)
try {
  const c = await ctx(), p = await c.newPage();
  await p.goto('http://web.local/index.html?cel=2026-12-14T12:30', { waitUntil: 'load', timeout: 90000 });
  await espera(p, 6000);
  await p.evaluate(() => { const m = document.querySelector('#mapa-neu'); window.scrollTo(0, m.getBoundingClientRect().top + scrollY - 70); });
  await espera(p, 20000);
  await p.screenshot({ path: path.join(OUT, 'mapa_mobil.png') });
  await c.close(); log('mapa');
} catch (e) { log('mapa FALLA ' + e.message); }
await b.close();
