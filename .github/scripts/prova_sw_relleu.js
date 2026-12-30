// El relleu desat al dispositiu (sw.js) s'ha de trobar sense connexió, també el que va desar la versió anterior del service worker
const fs = require('fs'), path = require('path'), vm = require('vm'); const F = process.argv[2] || path.join(__dirname, '../../sw.js'), BASE = 'https://x.cat/';
class Resp { constructor(cos, o = {}) { this.cos = cos; this.ok = o.ok !== false; this.status = this.ok ? 200 : 503; this.type = 'basic'; this.headers = new Map(Object.entries({ date: new Date().toUTCString(), ...(o.headers || {}) })); this.headers.get = Map.prototype.get.bind(this.headers); } clone() { return new Resp(this.cos, { headers: Object.fromEntries(this.headers) }); } async text() { return this.cos; } }
const clau = (r) => (typeof r === 'string' ? new URL(r, BASE).href : r.url), sense = (u) => u.split('?')[0];
class Cau { constructor() { this.m = new Map(); } async match(r, o) { const u = clau(r); if (this.m.has(u)) { return this.m.get(u).clone(); } if (o && o.ignoreSearch) { for (const [k, v] of this.m) { if (sense(k) === sense(u)) { return v.clone(); } } } return undefined; } async put(r, v) { const u = clau(r); this.m.delete(u); this.m.set(u, v); } async delete(r) { return this.m.delete(clau(r)); } async keys() { return [...this.m.keys()].map((url) => ({ url })); } async add(r) { this.put(r, await G.fetch(r)); } }
let caus = new Map(), xarxa = true, demanades = [];
const caches = { open: async (n) => { if (!caus.has(n)) { caus.set(n, new Cau()); } return caus.get(n); }, keys: async () => [...caus.keys()], delete: async (n) => caus.delete(n), match: async (r, o) => { for (const c of caus.values()) { const v = await c.match(r, o); if (v) { return v; } } return undefined; } };
const G = { fetch: async (r) => { const u = clau(r); demanades.push(u); if (!xarxa) { throw new TypeError('Failed to fetch'); } return new Resp('xarxa:' + u.slice(BASE.length)); } };
function engega(codi) { const o = {}, self = { location: new URL(BASE + 'sw.js'), addEventListener: (t, f) => (o[t] = o[t] || []).push(f), skipWaiting: async () => {}, clients: { claim: async () => {}, get: async () => null }, registration: {}, navigator: { onLine: true } };
  vm.runInNewContext(codi, { self, caches, URL, Promise, Date, console, setTimeout, clearTimeout, fetch: (...a) => G.fetch(...a), Request: class { constructor(r) { this.url = clau(r); this.method = 'GET'; } }, Response: Resp, Headers: Map, Uint8Array });
  const envia = async (t, d) => { const esp = []; let r; for (const f of o[t]) { f({ ...d, waitUntil: (p) => esp.push(p), respondWith: (p) => { r = p; } }); } let v; try { v = r && (await (await r).text()); } catch (e) { v = 'FALLA: ' + e.message; } await Promise.all(esp); return v; };
  return { activa: () => envia('activate', {}), missatge: (data) => envia('message', { data }), demana: (cami) => envia('fetch', { request: { url: BASE + cami, method: 'GET', mode: 'cors', headers: { has: () => false } }, clientId: '' }) }; }
const codi = fs.readFileSync(F, 'utf8'), P = 'dades/relleu/p13_1_2.png', Q = 'dades/relleu/fi/12_2055_1510.bin';
(async () => {
  const falla = []; const mira = (nom, val, vol) => { const ok = val === vol; if (!ok) { falla.push(nom); } console.log((ok ? 'bé    ' : 'FALLA ') + nom + (ok ? '' : ': ' + val)); };
  // 1. Un cop baixat no es torna a demanar, i sense xarxa hi és
  let sw = engega(codi); await sw.demana(Q); demanades = []; mira('desat, no es torna a demanar', (await sw.demana(Q)) + demanades.length, 'xarxa:' + Q + '0'); xarxa = false; mira('sense xarxa, la peça baixada abans', await sw.demana(Q), 'xarxa:' + Q);
  // 2. En activar-se una altra vegada, la memòria de relleu es queda
  sw = engega(codi); await sw.activa(); mira('en activar-se, el relleu desat es queda', await sw.demana(Q), 'xarxa:' + Q);
  // 3. El relleu que havia desat la versió anterior (a neu-dades-v24)
  caus = new Map(); await (await caches.open('neu-dades-v24')).put(BASE + P, new Resp('v24:' + P)); sw = engega(codi); await sw.activa(); mira('sense xarxa, el relleu que va desar la versió anterior', await sw.demana(P), 'v24:' + P);
  // 4. El que es va baixar a la primera visita, abans que hi hagués service worker (desa-pagina)
  caus = new Map(); xarxa = true; sw = engega(codi); await sw.missatge({ tipus: 'desa-pagina', urls: [BASE + P] }); xarxa = false; mira('sense xarxa, el relleu de la primera visita', await sw.demana(P), 'xarxa:' + P);
  console.log(falla.length + ' problemes'); process.exit(falla.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
