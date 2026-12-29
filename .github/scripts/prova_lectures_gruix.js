// Lectures de gruix de la XEMA per trossos (lecturesGruix, comu.js): les mateixes files que una sola consulta, cap de tan llarga
// que el servidor de dades obertes hi tardi més dels 20 s en què es talla (29-12-2026: 14 dies de cop, 40-60 s, i la portada sense
// «Gruix ara») i el tros dels últims dies igual per a tots els blocs.     node .github/scripts/prova_lectures_gruix.js
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const ARREL = path.join(__dirname, '..', '..'), H = 3600000, D = 24 * H;
const comu = fs.readFileSync(path.join(ARREL, 'comu.js'), 'utf8');
const i = 1 + comu.lastIndexOf('\n(function () {', comu.indexOf('window.lecturesGruix = ')), codi = comu.slice(i, comu.indexOf('\n})();', i) + 6);
const k = comu.indexOf('window.insisteix = '), insisteix = comu.slice(k, comu.indexOf('\n};', k) + 3);

// Una font de mentida amb una lectura cada 30 min de dues estacions
const ARA = Date.UTC(2026, 11, 29, 16, 47, 13), FILES = [];
for (let t = Date.UTC(2026, 11, 1); t <= ARA; t += H / 2) {
  for (const c of ['Z1', 'Z2']) { FILES.push({ codi_estacio: c, valor_lectura: String(t % 97), data_lectura: new Date(t).toISOString().slice(0, 23), codi_estat: ' ' }); }
}
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const FRE = 50, seg = (s) => s * 1000 / FRE;   // el temps, 50 vegades més de pressa: els 4 s d'espera són 80 ms i els 25 del final, 500
// Una resposta que arriba a trossos. fi: 'encalla' (a mig fer no arriba res més), 'trenca' (es talla la connexió), 'malmesa' (JSON tallat)
function aTrossos(files, senyal, fi, cada = 0) {
  const b = new TextEncoder().encode(JSON.stringify(files)), N = 8, m = Math.ceil(b.length / N); let j = 0;
  return new ReadableStream({
    start(c) { senyal.addEventListener('abort', () => { try { c.error(new Error('AbortError')); } catch (e) { /* ja s'havia acabat */ } }); },
    async pull(c) {
      if (cada) { await espera(cada); }
      if (senyal.aborted) { return undefined; }
      if (fi && j === N / 2) { return fi === 'trenca' ? c.error(new Error('ERR_CONNECTION_RESET')) : fi === 'malmesa' ? c.close() : new Promise(() => {}); }
      if (j === N) { return c.close(); }
      return c.enqueue(b.slice(m * j, m * ++j));
    }
  });
}
function entorn(op = {}) {   // op.mode(a, n): 'cau', 'penja'… o res, per a la crida número n que comença el dia a
  const crides = [], w = { TextDecoder }, rellotge = { t: ARA };
  class Data extends Date { constructor(...a) { super(...(a.length ? a : [rellotge.t])); } static now() { return rellotge.t; } }
  const fetch = w.fetch = (u, i = {}) => {
    const q = new URL(u).searchParams, on = q.get('$where'), a = /data_lectura >= '([^']+)'/.exec(on)[1], b = (/data_lectura < '([^']+)'/.exec(on) || [])[1], c = (/codi_estacio='(\w+)'/.exec(on) || [])[1];
    const crida = { a, b, c, u, cau: i.cache, t: Date.now() }; crides.push(crida);
    const talla = new Promise((_, ko) => { if (i.signal) { i.signal.addEventListener('abort', () => { crida.tallada = true; ko(new Error('AbortError')); }); } });
    talla.catch(() => {});
    const m = op.mode && op.mode(a, crides.filter((x) => x.a === a).length);
    if (m === 'cau') { return Promise.reject(new Error('x')); }
    if (m === 'penja') { return talla; }
    if (m === 'tard') { return Promise.race([talla, espera(seg(12)).then(() => ({ ok: true, json: () => Promise.resolve(FILES.filter((l) => l.data_lectura >= a && (!b || l.data_lectura < b))) }))]); }
    if (['encalla', 'trenca', 'malmesa', 'degoteig'].includes(m)) { return Promise.resolve({ ok: true, body: aTrossos(FILES.filter((l) => l.data_lectura >= a && (!b || l.data_lectura < b)), i.signal, m !== 'degoteig' && m, m === 'degoteig' && seg(5)) }); }
    if (m === 'lenta') { return Promise.race([talla, espera(seg(5.4)).then(() => ({ ok: true, json: () => espera(seg(45)).then(() => { assert(!crida.tallada, 'descàrrega tallada a mig fer'); return FILES.filter((l) => l.data_lectura >= a && (!b || l.data_lectura < b)); }) }))]); }
    const r = op.totes ? FILES : FILES.filter((l) => l.data_lectura >= a && (!b || l.data_lectura < b) && (!c || l.codi_estacio === c));
    return Promise.resolve({ ok: true, json: () => Promise.resolve(r) });
  };
  vm.runInNewContext(insisteix + '\n' + codi, { window: w, fetch, AbortController, Date: Data, Math, Promise, Error, Object, JSON, TextDecoder, encodeURIComponent, setTimeout: (f, ms) => setTimeout(f, ms / FRE), clearTimeout });
  return { f: w.lecturesGruix, crides, rellotge };
}
const clau = (l) => l.codi_estacio + l.data_lectura, claus = (r) => Array.from(r, clau);
const FA2S = Date.UTC(2026, 11, 15, 11);

// Una promesa que no s'acaba mai deixaria el procés sense feina i sortiria com si tot anés bé
setTimeout(() => { console.error('La prova no acaba: hi ha una consulta que no contesta ni falla'); process.exit(1); }, 40000);
(async () => {
  for (const [nom, desde, n] of [['dues setmanes', FA2S, 4], ['20 dies', ARA - 20 * D, 5], ['4 dies', ARA - 4 * D, 1], ['32 hores', ARA - 32 * H, 1]]) {
    const e = entorn(), r = await e.f(desde), vol = FILES.filter((l) => l.data_lectura >= new Date(desde).toISOString().slice(0, 19));
    assert.deepStrictEqual(claus(r), vol.map(clau), nom + ': files diferents');
    for (const c of e.crides) { const d = (c.b ? Date.parse(c.b + 'Z') : ARA) - Date.parse(c.a + 'Z'); assert(d <= (c.b ? 4 : 5) * D, `${nom}: una consulta de ${(d / D).toFixed(1)} dies`); }
    assert.strictEqual(e.crides.length, n, nom + ': ' + e.crides.length + ' consultes');
    // El tros dels últims dies és el mateix per a tothom, i els altres comencen a l'hora de la imatge
    assert.strictEqual(e.crides[n - 1].a, '2026-12-25T00:00:00'); assert(!e.crides[n - 1].b);
    if (nom === 'dues setmanes') { assert.deepStrictEqual(e.crides.map((c) => c.a), ['2026-12-15T11:00:00', '2026-12-19T11:00:00', '2026-12-23T11:00:00', '2026-12-25T00:00:00']); }
  }
  // Encara que la font tornés files de més, cap lectura no surt dues vegades
  let r = await entorn({ totes: true }).f(ARA - 14 * D);
  assert.strictEqual(new Set(claus(r)).size, r.length, 'lectures repetides');
  // Una sola estació
  let e = entorn(); r = await e.f(ARA - 10 * D, 'Z2'); assert(r.length && r.every((l) => l.codi_estacio === 'Z2'));
  // La rajola i el mapa demanen el mateix: una sola vegada. Al cap de 10 minuts (xemaViu), només els últims dies
  e = entorn(); await Promise.all([e.f(FA2S), e.f(FA2S), e.f(ARA - 4 * D)]); assert.strictEqual(e.crides.length, 4, 'es demana dues vegades');
  e.rellotge.t += 10 * 60000; await e.f(FA2S); assert.strictEqual(e.crides.length, 5, 'el refresc ha de demanar els últims dies i prou'); assert.strictEqual(e.crides[4].a, '2026-12-25T00:00:00');
  // Un tros que falla, que es penja o que comença a arribar i s'encalla (o es trenca) a mig fer es demana un segon cop
  for (const m of ['cau', 'penja', 'encalla', 'trenca', 'malmesa']) {
    e = entorn({ mode: (a, n) => a.startsWith('2026-12-19') && n === 1 && m }); r = await e.f(FA2S);
    assert.strictEqual(e.crides.length, 5, m); assert.strictEqual(new Set(claus(r)).size, r.length); assert.strictEqual(r.length, FILES.filter((l) => l.data_lectura >= '2026-12-15T11').length);
    assert.strictEqual(e.crides[4].cau, 'no-store', m + ': el segon cop es queda a la cua darrere del primer');
  }
  // I si sempre s'encalla a mig fer, és un error i no un «Carregant…» per sempre
  e = entorn({ mode: (a) => a.startsWith('2026-12-19') && 'encalla' });
  assert.strictEqual(await Promise.race([e.f(FA2S).then(() => 'bé', () => 'error'), espera(seg(60)).then(() => 'esperant')]), 'error', 'una resposta encallada');
  // Una descàrrega que arriba a poc a poc (40 s, un tros cada 5) no es talla ni es demana dues vegades
  e = entorn({ mode: () => 'degoteig' }); r = await e.f(FA2S);
  assert.strictEqual(e.crides.length, 4, 'descàrrega lenta demanada dues vegades'); assert(e.crides.every((c) => !c.tallada)); assert.strictEqual(r.length, FILES.filter((l) => l.data_lectura >= '2026-12-15T11').length);
  // Un servidor lent però viu (12 s per consulta): val la primera, que no s'ha de tallar per insistir
  e = entorn({ mode: () => 'tard' }); let t0 = Date.now(); r = await e.f(FA2S); t0 = (Date.now() - t0) * FRE / 1000;
  assert(t0 < 16, 'amb un servidor que tarda 12 s, la resposta surt als ' + t0.toFixed(0) + ' s'); assert.strictEqual(new Set(claus(r)).size, r.length);
  // Tres consultes penjades seguides: la quarta val i cap no queda ocupant una connexió
  e = entorn({ mode: (a, n) => a.startsWith('2026-12-19') && n < 4 && 'penja' }); r = await e.f(FA2S);
  let d19 = e.crides.filter((c) => c.a.startsWith('2026-12-19'));
  assert.strictEqual(d19.length, 4, 'intents'); assert(d19.slice(0, 3).every((c) => c.tallada), 'una consulta penjada segueix oberta'); assert(!d19[3].tallada);
  assert.strictEqual(r.length, FILES.filter((l) => l.data_lectura >= '2026-12-15T11').length);
  // Si no contesta mai, error als 25 s i tot tancat
  e = entorn({ mode: (a) => a.startsWith('2026-12-19') && 'penja' }); await assert.rejects(e.f(FA2S));
  d19 = e.crides.filter((c) => c.a.startsWith('2026-12-19')); assert(d19.length === 4 && d19.every((c) => c.tallada), 'consultes obertes després de l\'error');
  // Amb una connexió lenta, la resposta que ja ha començat a arribar no es talla
  e = entorn({ mode: () => 'lenta' }); r = await e.f(FA2S); assert.strictEqual(new Set(claus(r)).size, r.length); assert(r.length);
  // Si falla dos cops, és un error (mai un forat), no queda desat, i el gruix d'ara surt igualment
  let mal = true; e = entorn({ mode: (a) => mal && a.startsWith('2026-12-19') && 'cau' });
  await assert.rejects(e.f(FA2S)); assert((await e.f(ARA - 4 * D)).length);
  mal = false; assert((await e.f(FA2S)).length);
  // Un tros que es penja del tot no fa esperar qui només vol els últims dies
  e = entorn({ mode: (a) => a < '2026-12-25' && 'penja' }); e.f(FA2S);
  assert(await Promise.race([e.f(ARA - 4 * D), espera(seg(25))]), 'el gruix d\'ara espera les lectures de fa dies');
  // Ningú més no demana la sèrie sencera de totes les estacions pel seu compte
  for (const f of ['resposta.js', 'xema-mapa.js']) {
    const s = fs.readFileSync(path.join(ARREL, f), 'utf8');
    assert(s.includes('window.lecturesGruix('), f + ' no fa servir lecturesGruix');
    assert(!/codi_variable='" \+ V_GRUIX \+ "' AND data_lectura >= '" \+ (desde|iso\(new Date\(iniImg)/.test(s), f + ' demana la sèrie de gruix de cop');
  }
  console.log('Lectures de gruix per trossos: mateixes files, cap consulta de més de 5 dies i el gruix d\'ara no espera les de fa dies.');
  process.exit(0);
})().catch((err) => { console.error(err); process.exit(1); });
