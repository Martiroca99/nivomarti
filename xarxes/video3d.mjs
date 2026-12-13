// Grava el vídeo 3D setmanal per a Instagram (xarxes/video3d.html) amb Chromium sense pantalla i el munta amb ffmpeg.
// No necessita cap servidor: el navegador demana http://video.local/... i aquí es respon amb els fitxers del repositori.
// Ús:  node xarxes/video3d.mjs [sortida.mp4]            vídeo sencer (1080×1920, 30 fps, H.264)
//      node xarxes/video3d.mjs --fotogrames=0,150,300   només aquests fotogrames en JPEG (per provar el recorregut)
// Requereix el paquet npm playwright (amb el seu Chromium) i ffmpeg.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');   // require: també troba el paquet global (NODE_PATH)
const ARREL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const nomes = (args.find((a) => a.startsWith('--fotogrames=')) || '').split('=')[1];
const sortida = path.resolve(args.find((a) => !a.startsWith('--')) || 'video3d.mp4');
const TIPUS = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml' };

const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
const navegador = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  ...(proxy ? { proxy: { server: proxy, bypass: 'video.local' } } : {})
});
const context = await navegador.newContext({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1, serviceWorkers: 'block', ignoreHTTPSErrors: true });
await context.route('http://video.local/**', (ruta) => {
  const p = path.join(ARREL, decodeURIComponent(new URL(ruta.request().url()).pathname));
  if (!p.startsWith(ARREL) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { return ruta.fulfill({ status: 404, body: '' }); }
  return ruta.fulfill({ status: 200, body: fs.readFileSync(p), headers: { 'content-type': TIPUS[path.extname(p)] || 'application/octet-stream' } });
});
const peticions = [];
if (process.env.VIDEO_DEPURA) { context.on('request', (r) => peticions.push(r.url())); }
const pagina = await context.newPage();
pagina.on('pageerror', (e) => console.error('Error a la pàgina:', e.message));
pagina.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning' || process.env.VIDEO_DEPURA) { console.error('Consola:', m.text()); } });
await pagina.goto('http://video.local/xarxes/video3d.html');
await pagina.waitForFunction(() => window.VIDEO);
const info = await pagina.evaluate(() => window.VIDEO.prepara());
console.log('Imatge del', info.data, '·', info.fotogrames, 'fotogrames a', info.fps, 'fps ·', info.gpu, '·', info.nuclis, 'nuclis');

const desa = (dataUrl, fitxer) => fs.writeFileSync(fitxer, Buffer.from(dataUrl.split(',')[1], 'base64'));
if (nomes) {
  for (const i of nomes.split(',').map(Number)) {
    const f = path.resolve('fotograma_' + String(i).padStart(4, '0') + '.jpg');
    const t = Date.now();
    desa(await pagina.evaluate((k) => window.VIDEO.fotograma(k), i), f);
    console.log(f, Date.now() - t, 'ms', peticions.length ? peticions.splice(0).map((u) => u.replace(/^https?:\/\/[^/]+/, '').slice(0, 60)).join(' ') : '');
  }
} else {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'video3d-'));
  const t0 = Date.now();
  for (let i = 0; i < info.fotogrames; i++) {
    desa(await pagina.evaluate((k) => window.VIDEO.fotograma(k), i), path.join(dir, String(i).padStart(4, '0') + '.jpg'));
    if (i % 10 === 0) { console.log('Fotograma', i, '/', info.fotogrames, '·', Math.round((Date.now() - t0) / 1000), 's'); }
  }
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(info.fps), '-i', path.join(dir, '%04d.jpg'),
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '22', '-maxrate', '10M', '-bufsize', '20M', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-movflags', '+faststart', sortida], { stdio: 'inherit' });
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('Vídeo:', sortida, Math.round(fs.statSync(sortida).size / 1024), 'kB');
}
await navegador.close();
