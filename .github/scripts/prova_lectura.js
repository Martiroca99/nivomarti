// Prova de lectura i accessibilitat: obre les pàgines al mòbil i a l'ordinador i falla si troba
//  1) un error d'accessibilitat WCAG 2.2 AA (axe-core): contrast, controls dins de controls, botons petits, llistes mal tancades…
//  2) un text de gràfic de menys de 11 px a la pantalla (llenços de Chart.js, dibuixos SVG i etiquetes HTML dels gràfics)
//  3) el panell tècnic encongit al mòbil (ha de ser una columna, amb text d'11 px o més i sense desbordar)
// Les fonts externes es tallen: només es prova el nostre codi.
//
//   npm install --no-save playwright axe-core && npx playwright install chromium && node .github/scripts/prova_lectura.js
//   LECTURA_PAGINES=index.html,clima.html node .github/scripts/prova_lectura.js   (només aquestes)
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const ARREL = path.resolve(__dirname, '..', '..');
const MIN = 11, REGLES = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const PAGINES = process.env.LECTURA_PAGINES ? process.env.LECTURA_PAGINES.split(',') : ['index.html', 'muntanya.html#pica-estats', 'clima.html',
  'hidrologia.html', 'neu3d.html', 'laboratori.html', 'validacio.html', 'cronica.html', 'com-funciona.html', 'postals.html', 'premsa.html',
  'sobre.html', 'sortida.html', 'cims/pica-estats.html', 'refugis/colomers.html', 'estacions/baqueira.html', 'rutes/pica-estats-vallferrera.html', 'gruix/bonaigua.html'];
// Etiquetes HTML que formen part d'un gràfic (els textos de llenç i d'SVG es miren tots)
const ETIQUETES = '.lv-t i, .lv-t b, .lv-rumb, .lh-g span, .cr-film-eix li, .ep b, .llisca-t, .llisca-t i, .mesura .et, .fz-mesos span, .punt-cal-mesos span, .terreny-eix span, .xm-punt b';

const TIPUS = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
const srv = http.createServer((q, r) => {
  const f = path.join(ARREL, decodeURIComponent(new URL(q.url, 'http://x').pathname));
  if (!f.startsWith(ARREL + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': TIPUS[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});

// Al navegador: apunta la mida real (en píxels de pantalla) de cada text que es pinta en un llenç
function vigilaLlenc() {
  try { sessionStorage.setItem('portada-vista', '1'); localStorage.setItem('app-avis', 'no'); } catch (e) { /* sense emmagatzematge */ }
  window.__textos = {};
  const P = CanvasRenderingContext2D.prototype, pinta = P.fillText;
  P.fillText = function (t) {
    const c = this.canvas, r = c.isConnected ? c.getBoundingClientRect() : { width: 0 };
    if (r.width) {
      const m = this.getTransform(), px = parseFloat((/([\d.]+)px/.exec(this.font) || [])[1]) * Math.hypot(m.a, m.b) * r.width / c.width;
      const k = '#' + (c.id || c.className); if (String(t).trim() && !(window.__textos[k] && window.__textos[k][0] <= px)) { window.__textos[k] = [px, String(t)]; }
    }
    return pinta.apply(this, arguments);
  };
}
function petits([min, sel]) {
  const out = {}, afegeix = (k, px, t) => { if (px > 0 && px < min - 0.05 && !(out[k] && out[k][0] <= px)) { out[k] = [px, t.trim().slice(0, 30)]; } };
  Object.entries(window.__textos).forEach(([k, [px, t]]) => afegeix('llenç ' + k, px, t));
  document.querySelectorAll('svg text').forEach((t) => {
    if (!t.textContent.trim() || !t.getBoundingClientRect().width) { return; }
    const m = t.getScreenCTM(), s = t.closest('svg'); afegeix('svg .' + (s.getAttribute('class') || s.id), parseFloat(getComputedStyle(t).fontSize) * Math.hypot(m.a, m.b), t.textContent);
  });
  document.querySelectorAll(sel).forEach((e) => { if (e.textContent.trim() && e.getBoundingClientRect().width) { afegeix(e.tagName.toLowerCase() + '.' + (e.className || e.parentElement.className), parseFloat(getComputedStyle(e).fontSize), e.textContent); } });
  return Object.entries(out).map(([k, [px, t]]) => 'text de gràfic de ' + px.toFixed(1) + ' px (mínim ' + min + '): ' + k + ' «' + t + '»');
}
function panell(min) {
  const out = [], f = document.querySelector('.full');
  if (!f) { return ['el panell no s\'ha pintat']; }
  if (document.documentElement.scrollWidth > innerWidth) { out.push('el panell desborda: ' + document.documentElement.scrollWidth + ' px'); }
  if (f.style.zoom) { out.push('el panell s\'encongeix (zoom ' + f.style.zoom + ')'); }
  f.querySelectorAll('*').forEach((e) => {
    if (e.closest('svg') || !e.getBoundingClientRect().width || ![].some.call(e.childNodes, (n) => n.nodeType === 3 && n.data.trim())) { return; }
    const px = parseFloat(getComputedStyle(e).fontSize); if (px < min) { out.push('text de ' + px.toFixed(1) + ' px al panell: «' + e.textContent.trim().slice(0, 30) + '»'); }
  });
  return out;
}

(async () => {
  await new Promise((f) => srv.listen(0, '127.0.0.1', f));
  const BASE = 'http://127.0.0.1:' + srv.address().port + '/';
  const br = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const feines = [];
  PAGINES.forEach((p, i) => {
    feines.push({ p, w: 375 }, { p, w: 375, fosc: true }, { p, w: 1440 }, { p, w: 320, senseAxe: true });
    feines.push({ p: (i % 2 ? 'es/' : 'en/') + p, w: 375 });   // una llengua per pàgina: l'estructura és la mateixa
  });
  ['ca', 'es', 'en'].forEach((l) => [320, 375, 844].forEach((w) => feines.push({ p: 'panell.html?idioma=' + l, w, panell: true }, { p: 'panell.html?zona=cadi&idioma=' + l, w, panell: true })));
  let errors = 0;
  async function prova(t) {
    const nom = t.p + ' ' + t.w + ' px' + (t.fosc ? ' fosc' : ''), mob = t.w < 1000;
    const ctx = await br.newContext({ viewport: { width: t.w, height: t.w === 844 ? 390 : mob ? 812 : 900 }, isMobile: mob, hasTouch: mob, colorScheme: t.fosc ? 'dark' : 'light',
      reducedMotion: 'reduce', serviceWorkers: 'block', locale: 'ca-ES', timezoneId: 'Europe/Madrid' });
    let mal = [];
    try {
      await ctx.addInitScript(vigilaLlenc);
      await ctx.route((u) => !u.href.startsWith(BASE) && /^http/.test(u.protocol), (r) => r.abort());
      const pg = await ctx.newPage();
      await pg.goto(BASE + t.p, { waitUntil: 'load', timeout: 45000 });
      // Mentre el mapa 3D s'obre, els controls són amagats: es miren quan ja hi són. Si sortien mentre axe llegia, en donava la barra d'eines per buida
      await pg.waitForFunction(() => { const c = document.getElementById('n3-carrega'); return !c || c.hidden; }, null, { timeout: 45000 }).catch(() => {});
      await pg.waitForTimeout(1200);
      await pg.evaluate(async () => {
        // El menú «Altres regions» flota damunt del mapa: es mira a part, obert, perquè no tapi els botons de sota
        document.querySelectorAll('details:not(#regions)').forEach((d) => { d.open = true; });
        for (let y = 0; y < document.documentElement.scrollHeight; y += 600) { scrollTo({ top: y, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 70)); }
        scrollTo({ top: 0, behavior: 'instant' });
      });
      await pg.waitForTimeout(1200);
      mal = mal.concat(await pg.evaluate(t.panell ? panell : petits, t.panell ? MIN : [MIN, ETIQUETES]));
      if (!t.senseAxe) {
        // Es mesura amb la pàgina quieta: en una màquina carregada, la secció activa (aria-current) o una transició de color
        // encara podien canviar mentre axe llegia, i barrejava el text d'un estat amb el fons de l'altre
        await pg.evaluate(() => new Promise((fet) => {
          const inici = performance.now(); let canvi = inici;
          const mo = new MutationObserver(() => { canvi = performance.now(); });
          mo.observe(document, { subtree: true, attributes: true, attributeFilter: ['aria-current', 'aria-pressed', 'aria-selected'] });
          (function mira() {
            const ara = performance.now(), mou = document.getAnimations().some((x) => x instanceof CSSTransition && x.playState === 'running');
            if (mou) { canvi = ara; }
            if (ara - canvi > 500 || ara - inici > 8000) { mo.disconnect(); fet(); } else { setTimeout(() => requestAnimationFrame(mira), 50); }
          })();
        }));
        await pg.evaluate(AXE);
        mal = mal.concat(await pg.evaluate(async (regles) => {
          const mira = async (on) => (await axe.run(on, { runOnly: regles, resultTypes: ['violations'] })).violations, menu = document.getElementById('regions');
          const obrint = () => { const c = document.getElementById('n3-carrega'); return !!c && !c.hidden; }, abans = obrint(); let v = await mira(document);
          if (obrint() !== abans) { await new Promise((r) => setTimeout(r, 600)); v = await mira(document); }   // el mapa 3D s'ha acabat d'obrir mentre axe llegia: el que ha vist és mig d'abans i mig de després
          if (menu) { menu.open = true; await new Promise((r) => setTimeout(r, 600)); v.push(...await mira(menu)); }
          return v; }, REGLES).then((vs) => vs.map((v) =>
          v.id + ' (' + v.nodes.length + '): ' + v.nodes[0].target.join(' ') + ' — ' + ((v.nodes[0].any[0] || v.nodes[0].all[0] || v.nodes[0].none[0] || {}).message || v.help).slice(0, 200))));
      }
    } catch (e) { mal.push('no s\'ha pogut provar: ' + String(e.message || e).split('\n')[0].slice(0, 160)); }
    await ctx.close();
    mal.forEach((m) => { errors++; console.log((process.env.GITHUB_ACTIONS ? '::error::' : '   ') + nom + ': ' + m); });
    console.log((mal.length ? 'ERROR ' : 'ok    ') + nom);
  }
  const cua = feines.slice();
  await Promise.all([1, 2, 3, 4].map(async () => { while (cua.length) { await prova(cua.shift()); } }));
  await br.close(); srv.close();
  console.log(feines.length + ' proves, ' + errors + ' problemes');
  process.exit(errors ? 1 : 0);
})();
