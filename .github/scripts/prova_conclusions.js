// Prova de les conclusions de Clima, Hidrologia, Laboratori i Validació: cada gràfic porta la conclusió escrita a sobre, sencera i en l'idioma de la pàgina.
// Falla si, amb una temporada acabada (dades que ja no canvien), en algun gràfic visible la conclusió
//  1) no hi és, és buida o queda sota el gràfic,
//  2) surt retallada o plegada darrere de «Llegeix més»,
//  3) és la mateixa en castellà o anglès que en català (text sense traduir), o
//  4) les etiquetes horitzontals de l'eix de baix es trepitgen.
// També falla si el rànquing de Clima dona «Meitat fosa» a la temporada en curs (el desembre del 2026 hi sortia «15 des.»).
// Amb la temporada en curs només avisa: al principi de temporada hi ha gràfics que encara no tenen dades.
//
//   npm install --no-save playwright && npx playwright install chromium && node .github/scripts/prova_conclusions.js
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ARREL = path.resolve(__dirname, '..', '..');

const CLIMA = [['g-hist', 'h-frase'], ['g-grau', 'grau-v'], ['g-des', 'des-frase'], ['g-sca', 'sca-frase'], ['g-seq', 'seq-titular'], ['a-mapa', 'a-frase'],
  ['gn-reg', 'gn-reg-peu'], ['g-swe', 'swe-frase'], ['g-bal', 'k-bal'], ['g-iso', 'iso-frase'], ['g-temp', 'k-temp'], ['g-alb', 'k-alb']];
const HIDRO = [['g-corba', 'f-corba'], ['g-balanc', 'f-balanc'], ['g-pic', 'f-pic'], ['g-fusio', 'f-fusio']];
const VISTES = [
  { p: 'hidrologia.html', tria: ['h-temp', '2023'], g: HIDRO },
  { p: 'hidrologia.html', g: HIDRO.concat([['g-alta', 'f-alta'], ['c-mapa', 'f-mapa'], ['c-barres', 'f-barres'], ['g-franges', 'f-franges'], ['w-graf', 'f-graf'], ['w-comp', 'f-comp']]), avisa: true },
  { p: 'validacio.html', g: ['alt', 'mes', 'gruix', 'llindar', 'ndsi', 'temp'].map((k) => ['g-' + k, 'f-' + k]) },
  { p: 'clima.html#temporada=2023', g: CLIMA },
  { p: 'clima.html', g: CLIMA, avisa: true },
  { p: 'laboratori.html#m=s&c=s2_km2.0.t.2024~s2_km2.0.t.2023&h=1', g: [['g-lab-s', 's-frase']] },
  { p: 'laboratori.html#m=s&c=modis_pct.0.t.2023~modis_pct.6.t.2023&h=1', g: [['g-lab-s', 's-frase']] },
  { p: 'laboratori.html#m=t&x=t_hivern&y=dies_neu&z=0', g: [['g-lab-t', 't-veredicte']] },
  { p: 'laboratori.html', g: [['g-lab-s', 's-frase']], avisa: true },
  { p: 'laboratori.html#m=p', g: [['g-lab-p', 'p-veredicte']], avisa: true },
  { p: 'laboratori.html#m=z', g: [['g-lab-z', 'z-veredicte']], avisa: true }
];
const SENSE_PARAULES = ['grau-v'];   // «−7 dies per cada grau»: massa curta per exigir-hi frase

const TIPUS = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
const srv = http.createServer((q, r) => {
  const f = path.join(ARREL, decodeURIComponent(new URL(q.url, 'http://x').pathname));
  if (!f.startsWith(ARREL + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': TIPUS[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});

// Al navegador: per a cada parella gràfic-conclusió, el text i què hi ha malament
function mira([parelles, curtes]) {
  return parelles.map(([idG, idT]) => {
    const g = document.getElementById(idG), t = document.getElementById(idT), mal = [];
    if (!g) { return { idG, text: '', mal: ['el gràfic no és a la pàgina'] }; }
    const cont = g.parentElement, buit = cont.querySelector('.sense-dades');
    if (!g.getClientRects().length || (buit && !buit.hidden && buit.getClientRects().length)) { return { idG, amagat: true, text: '', mal }; }
    const text = t ? t.innerText.replace(/\s+/g, ' ').trim() : '';
    if (!t || !t.getClientRects().length || text.length < (curtes.includes(idT) ? 3 : 25)) { mal.push('sense conclusió (#' + idT + '): «' + text + '»'); }
    else {
      if (t.getBoundingClientRect().bottom > g.getBoundingClientRect().top + 1) { mal.push('la conclusió no és a sobre del gràfic'); }
      if (t.scrollHeight > t.clientHeight + 2 && getComputedStyle(t).overflowY !== 'visible') { mal.push('la conclusió surt retallada'); }
      if (/undefined|NaN|null|\.\./.test(text)) { mal.push('text trencat: «' + text + '»'); }
    }
    const gr = window.Chart && window.Chart.getChart && window.Chart.getChart(g), x = gr && Object.values(gr.scales).find((s) => s.isHorizontal());
    if (x && x.ticks.length && !x.labelRotation && x.options.ticks.display !== false) {
      const c = gr.ctx, f = x.options.ticks.font || {}; c.save(); c.font = (f.size || 12) + 'px ' + (f.family || 'sans-serif');
      let fi = -Infinity;
      x.ticks.forEach((k, i) => {
        const et = [].concat(k.label == null ? '' : k.label), w = Math.max(...et.map((e) => c.measureText(e).width)); if (!w) { return; }
        const p = x.getPixelForTick(i); if (p - w / 2 < fi) { mal.push('etiquetes de l\'eix trepitjades: «' + et.join(' ') + '»'); } fi = p + w / 2;
      });
      c.restore();
    }
    return { idG, text, mal };
  });
}

(async () => {
  await new Promise((f) => srv.listen(0, '127.0.0.1', f));
  const BASE = 'http://127.0.0.1:' + srv.address().port + '/', br = await chromium.launch(), feines = [], textos = {};
  VISTES.forEach((v) => ['', 'es/', 'en/'].forEach((l) => (l ? [360] : [320, 360, 1280]).forEach((w) => feines.push({ v, l, w }))));
  let errors = 0, mirats = 0;
  const diu = (v, nom, m) => { if (!v.avisa) { errors++; } console.log((process.env.GITHUB_ACTIONS ? (v.avisa ? '::warning::' : '::error::') : v.avisa ? '  avís ' : '  ERROR ') + nom + ': ' + m); };
  async function prova({ v, l, w }) {
    const nom = l + v.p + ' ' + w + ' px', mob = w < 1000;
    const ctx = await br.newContext({ viewport: { width: w, height: mob ? 760 : 900 }, isMobile: mob, hasTouch: mob, reducedMotion: 'reduce', serviceWorkers: 'block', locale: 'ca-ES', timezoneId: 'Europe/Madrid' });
    try {
      await ctx.addInitScript(() => { try { sessionStorage.setItem('portada-vista', '1'); localStorage.setItem('app-avis', 'no'); } catch (e) { /* sense emmagatzematge */ } });
      await ctx.route((u) => !u.href.startsWith(BASE) && /^http/.test(u.protocol), (r) => r.abort());
      const pg = await ctx.newPage(); pg.on('pageerror', (e) => diu(v, nom, 'error de JavaScript: ' + e.message));
      await pg.goto(BASE + l + v.p, { waitUntil: 'load', timeout: 45000 });
      if (v.tria) { await pg.waitForFunction(([id, x]) => { const s = document.getElementById(id); return s && [...s.options].some((o) => o.value === x); }, v.tria, { timeout: 20000 }); await pg.selectOption('#' + v.tria[0], v.tria[1]); }
      // Els gràfics es dibuixen en acostar-s'hi: es recorre la pàgina i s'espera que hi siguin tots
      let r = [];
      for (let volta = 0; volta < 4; volta++) {
        await pg.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += 500) { scrollTo({ top: y, behavior: 'instant' }); await new Promise((f) => setTimeout(f, 90)); } });
        await pg.waitForTimeout(700);
        r = await pg.evaluate(mira, [v.g, SENSE_PARAULES]);
        if (!r.some((x) => x.mal.length)) { break; }
      }
      r.forEach((x) => { if (x.amagat) { if (!v.avisa) { diu(v, nom, x.idG + ': el gràfic no surt'); } return; } mirats++; x.mal.forEach((m) => diu(v, nom, x.idG + ': ' + m)); (textos[v.p + ' ' + (v.tria || '') + ' ' + x.idG] = textos[v.p + ' ' + (v.tria || '') + ' ' + x.idG] || {})[l || 'ca'] = { text: x.text, v }; });
      if (/^clima/.test(v.p)) {
        const dates = await pg.evaluate(() => {
          const i = [...document.querySelectorAll('#r-cap th')].findIndex((t) => t.dataset.k === 'fusio'), z = document.getElementById('c-zona'), mal = [];
          [...z.options].forEach((o) => { z.value = o.value; z.dispatchEvent(new Event('change', { bubbles: true })); [...document.querySelectorAll('#r-files tr.en-curs')].forEach((t) => { if (t.cells[i].innerText.trim() !== '–') { mal.push(o.value + ': ' + t.cells[i].innerText.trim()); } }); });
          return i < 0 ? ['no hi ha la columna «Meitat fosa»'] : mal;
        });
        if (dates.length) { diu({}, nom, 'el rànquing dona data de fusió a la temporada en curs (' + dates.join('; ') + ')'); }
      }
    } catch (e) { diu(v, nom, 'no s\'ha pogut provar: ' + String(e.message || e).split('\n')[0].slice(0, 160)); }
    await ctx.close();
  }
  await Promise.all([1, 2, 3, 4].map(async () => { while (feines.length) { await prova(feines.shift()); } }));
  Object.entries(textos).forEach(([k, t]) => ['es/', 'en/'].forEach((l) => {
    if (t.ca && t[l] && t.ca.text.length >= 25 && t.ca.text === t[l].text) { diu(t.ca.v, l + k, 'conclusió sense traduir: «' + t.ca.text + '»'); }
  }));
  await br.close(); srv.close();
  console.log(mirats + ' gràfics mirats, ' + errors + ' errors');
  process.exit(errors || !mirats ? 1 : 0);
})();
