// Prova de text justificat: norma del web. Obre totes les pàgines al mòbil i a l'ordinador, en català, castellà i anglès,
// desplega tots els «Més detalls» i falla si troba una frase de 8 paraules o més, repartida en dues línies o més, que
//  1) no surt justificada, o
//  2) no omple l'amplada de la seva caixa.
// Única excepció (Martí, 23-XII-2026): les targetes estretes de la llista ESTRETES, si fan ESTRET_EM em o menys, poden
// anar alineades a l'inici (justificades hi queden forats entre paraules). Si la mateixa caixa és més ampla, falla.
// En queden fora títols, botons, menús, taules, llegendes de mapa, fórmules, codi i etiquetes curtes (llista FORA).
//
//   npm install --no-save playwright && npx playwright install chromium && node .github/scripts/prova_justificat.js
//   JUST_PAGINES=index.html,clima.html JUST_IDIOMES=ca node .github/scripts/prova_justificat.js   (només aquestes)
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ARREL = path.resolve(__dirname, '..', '..');
const PAGINES = process.env.JUST_PAGINES ? process.env.JUST_PAGINES.split(',') : ['index.html', 'muntanya.html#pica-estats', 'clima.html',
  'hidrologia.html', 'neu3d.html', 'laboratori.html', 'validacio.html', 'cronica.html', 'com-funciona.html', 'postals.html', 'premsa.html',
  'sobre.html', 'sortida.html', '404.html', 'offline.html', 'cims/pica-estats.html', 'estacions/baqueira.html', 'rutes/pica-estats-vallferrera.html',
  'panell.html', 'panell.html?zona=ribagorcana', 'butlleti.html', 'full-sortida.html'];
const IDIOMES = (process.env.JUST_IDIOMES || 'ca,es,en').split(',');
const FORA = 'button, nav, h1, h2, h3, h4, h5, h6, th, td, dt, label, summary, pre, .formula:not(.cita), .subtitol, .etiqueta, .et, .valor, ' +
  '.m-frase, .rc-v, .resposta-text, #h-frase, #des-frase, .mapa-neu figcaption > b, .llegenda-mapa, .ll-molla, .ll-altres, .pas, .rotul, .dates, .marca, .peu-full, .leaflet-control, .maplibregl-ctrl';
const ESTRETES = '.xifra .detall, .fz-xifres .detall, .rd-s, .ra-x, .resposta-curta, .v3d-obre small, .enllac-pagina > span';   // com al bloc «Targetes estretes» d'estil.css
const ESTRET_EM = 28;
const CENTRADES = '#d, .buit';   // 404, sense connexió i full buit: una columna estreta al mig, a posta

const TIPUS = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
const srv = http.createServer((q, r) => {
  const f = path.join(ARREL, decodeURIComponent(new URL(q.url, 'http://x').pathname));
  if (!f.startsWith(ARREL + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': TIPUS[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});

// Al navegador: per a cada caixa que pinta text directament, quantes línies fa, com s'alinea i si omple l'amplada
function mira([fora, centrades, estretes, estretEm]) {
  const enLinia = (e) => /^(inline|contents)$/.test(getComputedStyle(e).display), vistos = new Set(), mal = [], r = document.createRange();
  const caixa = (n) => { let e = n.parentElement; while (e && enLinia(e)) { e = e.parentElement; } return e; };
  let frases = 0;
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (!n.data.trim() || n.parentElement.closest('script, style, noscript, svg, canvas, select')) { continue; }
    const e = caixa(n); if (!e || vistos.has(e)) { continue; } vistos.add(e);
    if (e.tagName === 'FOOTER' || e.closest(fora)) { continue; }
    const cs = getComputedStyle(e), b = e.getBoundingClientRect(); if (!b.width || cs.visibility === 'hidden') { continue; }
    const linies = []; let text = '';
    const t = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    for (let m = t.nextNode(); m; m = t.nextNode()) {
      if (!m.data.trim() || caixa(m) !== e) { continue; }
      text += m.data; r.selectNodeContents(m);
      for (const c of r.getClientRects()) { if (c.width > 1 && !linies.some((y) => Math.abs(y - c.bottom) < 6)) { linies.push(c.bottom); } }
    }
    text = text.replace(/\s+/g, ' ').trim();
    if (linies.length < 2 || text.split(' ').length < 8) { continue; }
    frases++;
    const nom = e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.classList.length ? '.' + [...e.classList].join('.') : '') + ' «' + text.slice(0, 60) + '»';
    const targeta = cs.textAlign === 'start' && e.closest(estretes) && b.width <= estretEm * parseFloat(cs.fontSize);
    if (cs.textAlign !== 'justify' && !targeta) { mal.push('no justificat (' + cs.textAlign + '): ' + nom); }
    const p = e.parentElement, ps = getComputedStyle(p);
    if (ps.display === 'block' && cs.display === 'block' && cs.position === 'static' && !e.matches(centrades) && !e.closest('footer, header')) {
      const lliure = p.clientWidth - parseFloat(ps.paddingLeft) - parseFloat(ps.paddingRight);
      if (b.width < lliure - 40) { mal.push('no omple la caixa (' + Math.round(b.width) + ' de ' + Math.round(lliure) + ' px): ' + nom); }
    }
  }
  return { mal, frases };
}

(async () => {
  await new Promise((f) => srv.listen(0, '127.0.0.1', f));
  const BASE = 'http://127.0.0.1:' + srv.address().port + '/', feines = [];
  const br = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  IDIOMES.forEach((l) => PAGINES.forEach((p) => {
    const f = (l === 'ca' ? '' : l + '/') + p;
    if (fs.existsSync(path.join(ARREL, f.split(/[#?]/)[0]))) { feines.push({ p: f, w: 375 }, { p: f, w: 1440 }); }
  }));
  const total = feines.length; let errors = 0, frases = 0;
  async function prova(t) {
    const nom = t.p + ' ' + t.w + ' px', mob = t.w < 1000; let mal = [];
    const ctx = await br.newContext({ viewport: { width: t.w, height: mob ? 812 : 900 }, isMobile: mob, hasTouch: mob, reducedMotion: 'reduce', serviceWorkers: 'block', locale: 'ca-ES', timezoneId: 'Europe/Madrid' });
    try {
      await ctx.addInitScript(() => { try { sessionStorage.setItem('portada-vista', '1'); localStorage.setItem('app-avis', 'no'); } catch (e) { /* sense emmagatzematge */ } });
      await ctx.route((u) => !u.href.startsWith(BASE) && /^http/.test(u.protocol), (r) => r.abort());
      const pg = await ctx.newPage();
      await pg.goto(BASE + t.p, { waitUntil: 'load', timeout: 45000 });
      await pg.waitForTimeout(1000);
      await pg.evaluate(async () => {
        const obre = () => { document.querySelectorAll('details').forEach((d) => { d.open = true; }); document.querySelectorAll('.ajuda[hidden]').forEach((a) => { a.hidden = false; }); };
        obre();
        for (let y = 0; y < document.documentElement.scrollHeight; y += 700) { scrollTo({ top: y, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 60)); }
        obre();
      });
      await pg.waitForTimeout(800);
      const r = await pg.evaluate(mira, [FORA, CENTRADES, ESTRETES, ESTRET_EM]); mal = r.mal; frases += r.frases;
    } catch (e) { mal.push('no s\'ha pogut provar: ' + String(e.message || e).split('\n')[0].slice(0, 160)); }
    await ctx.close();
    mal.forEach((m) => { errors++; console.log((process.env.GITHUB_ACTIONS ? '::error::' : '   ') + nom + ': ' + m); });
    console.log((mal.length ? 'ERROR ' : 'ok    ') + nom);
  }
  await Promise.all([1, 2, 3, 4].map(async () => { while (feines.length) { await prova(feines.shift()); } }));
  await br.close(); srv.close();
  console.log(total + ' pàgines, ' + frases + ' frases de dues línies o més, ' + errors + ' problemes');
  process.exit(errors || !frases ? 1 : 0);
})();
