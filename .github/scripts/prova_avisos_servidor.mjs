// Prova del servidor d'avisos (avisos-servidor/servidor.mjs) sense Cloudflare: Miniflare fa de Worker i de base de dades, i
// un servidor local fa de servei d'enviament del navegador. Cada avís es desxifra com ho faria el mòbil (http_ece) i es
// comprova la signatura VAPID. Cal: npm i miniflare@4 http_ece@1
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { createECDH, createPublicKey, randomBytes, verify } from 'node:crypto';
import { readFileSync } from 'node:fs';
const require = createRequire(process.cwd() + '/');
const { Miniflare } = require('miniflare'), ece = require('http_ece');

let errors = 0;
const mira = (nom, bo, detall) => { console.log((bo ? 'ok    ' : 'ERROR ') + nom + (bo ? '' : ': ' + JSON.stringify(detall))); if (!bo) { errors++; } };

const rebuts = [];
const push = createServer((req, res) => {
  const p = []; req.on('data', (d) => p.push(d)).on('end', () => {
    rebuts.push({ cami: req.url, cap: req.headers, cos: Buffer.concat(p) });
    res.statusCode = req.url.startsWith('/mort') ? 410 : req.url.startsWith('/cau') ? 500 : 201; res.end();
  });
});
await new Promise((ok) => push.listen(0, '127.0.0.1', ok));
const PUSH = `http://127.0.0.1:${push.address().port}/`, CLAU = 'clau-de-prova', WEB = 'https://laneuenxifres.cat';

const opcions = { modules: [{ type: 'ESModule', path: 'servidor.mjs', contents: readFileSync(new URL('../../avisos-servidor/servidor.mjs', import.meta.url), 'utf8') }],
  modulesRoot: '/', compatibilityDate: '2026-01-01', d1Databases: ['BD'], bindings: { CLAU_ENVIA: CLAU, ENDPOINT_PROVES: PUSH } };
const mf = new Miniflare(opcions);
async function crida(metode, ruta, cos, cap = {}) {
  const r = await mf.dispatchFetch('https://avisos.exemple' + ruta, { method: metode, headers: { Origin: WEB, ...cap }, body: cos === undefined ? undefined : typeof cos === 'string' ? cos : JSON.stringify(cos) });
  const t = await r.text(); return { estat: r.status, cap: r.headers, j: t ? JSON.parse(t) : null };
}
const AUT = { Authorization: 'Bearer ' + CLAU };
function aparell(nom) {
  const e = createECDH('prime256v1'); e.generateKeys(); const auth = randomBytes(16);
  return { e, auth, sub: { endpoint: PUSH + nom, p256dh: e.getPublicKey('base64url'), auth: auth.toString('base64url') } };
}
const obre = (a, r) => JSON.parse(ece.decrypt(r.cos, { version: 'aes128gcm', privateKey: a.e, authSecret: a.auth }));
const CA = 'neu-en-xifres-ca', Z1 = 'neu-en-xifres-z1-ca', M = { title: 'Perill d\'allaus fort (4)', message: 'Text amb accents: àéíòú · 2.400 m', click: WEB + '/muntanya.html#allaus', priority: 4 };

const [c1, c2] = await Promise.all([crida('GET', '/clau'), crida('GET', '/clau')]);
mira('la clau pública és un punt P-256 i sempre la mateixa', c1.j.clau === c2.j.clau && Buffer.from(c1.j.clau, 'base64url').length === 65, [c1, c2]);
mira('CORS per al nostre web', c1.cap.get('access-control-allow-origin') === WEB, null);
let r = await crida('GET', '/clau', undefined, { Origin: 'https://exemple.org' });
mira('un altre web no hi pot entrar', r.estat === 403 && !r.cap.get('access-control-allow-origin'), r);

const a = aparell('a');
r = await crida('POST', '/alta', { ...a.sub, temes: [CA] }); mira('alta', r.estat === 200, r);
for (const [nom, cos] of [
  ['tema inventat', { ...a.sub, temes: ['un-altre'] }], ['sense temes', { ...a.sub, temes: [] }], ['massa temes', { ...a.sub, temes: [0, 1, 2, 3, 4].map((i) => `neu-en-xifres-z${i}-ca`) }],
  ['endpoint d\'un altre lloc', { ...a.sub, endpoint: 'https://exemple.org/x', temes: [CA] }], ['endpoint que imita Apple', { ...a.sub, endpoint: 'https://push.apple.com.exemple.org/x', temes: [CA] }],
  ['claus mal fetes', { ...a.sub, p256dh: '!!', temes: [CA] }], ['cos que no és JSON', '{'], ['cos null', 'null']]) {
  r = await crida('POST', '/alta', cos); mira('alta refusada: ' + nom, r.estat === 400, r);
}
r = await crida('POST', '/alta', { ...a.sub, auth: randomBytes(16).toString('base64url'), temes: [Z1] }); mira('ningú no pot canviar la subscripció d\'un altre', r.estat === 403, r);
r = await crida('POST', '/baixa', { endpoint: a.sub.endpoint, auth: 'x' }); mira('ni donar-la de baixa', r.estat === 404, r);

r = await crida('POST', '/envia', { tema: CA, missatge: M }); mira('sense clau no s\'envia res', r.estat === 401 && rebuts.length === 0, r);
r = await crida('POST', '/envia', { tema: CA, missatge: M }, { Authorization: 'Bearer dolenta' }); mira('amb una clau dolenta tampoc', r.estat === 401 && rebuts.length === 0, r);
r = await crida('POST', '/envia', { tema: CA, missatge: M }, AUT); mira('enviament', r.j.enviats === 1 && r.j.seguent === null, r);
let m = obre(a, rebuts[0]);
mira('l\'aparell el desxifra i és el mateix', m.event === 'message' && m.message.title === M.title && m.message.message === M.message && m.message.click === M.click, m);
const [, t, k] = /^vapid t=([^,]+), k=(.+)$/.exec(rebuts[0].cap.authorization), [h, p, s] = t.split('.'), pub = Buffer.from(k, 'base64url');
const jwk = createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') }, format: 'jwk' });
const cos = JSON.parse(Buffer.from(p, 'base64url'));
mira('signatura VAPID correcta', k === c1.j.clau && verify('sha256', Buffer.from(h + '.' + p), { key: jwk, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url')) && cos.aud === new URL(PUSH).origin && cos.exp > Date.now() / 1000, cos);
mira('un avís de grau 4 va com a urgent', rebuts[0].cap.urgency === 'high' && Number(rebuts[0].cap.ttl) > 0, rebuts[0].cap);

r = await crida('POST', '/envia', { tema: Z1, missatge: M }, AUT); mira('un altre tema no li arriba', r.j.enviats === 0, r);
r = await crida('POST', '/alta', { ...a.sub, temes: [Z1] }); r = await crida('POST', '/envia', { tema: CA, missatge: M }, AUT); mira('en canviar de temes deixa el d\'abans', r.j.enviats === 0, r);

rebuts.length = 0;
r = await crida('POST', '/prova', { ...a.sub, missatge: { title: 'Prova' } }); mira('avís de prova', r.estat === 200 && rebuts.length === 1 && obre(a, rebuts[0]).message.title === 'Prova', r);
r = await crida('POST', '/prova', { ...a.sub, missatge: { title: 'Prova' } }); mira('dues proves seguides no', r.estat === 429 && rebuts.length === 1, r);
r = await crida('POST', '/prova', { ...a.sub, auth: 'x', missatge: { title: 'Prova' } }); mira('ni proves a l\'aparell d\'un altre', r.estat === 404 && rebuts.length === 1, r);

// 34 aparells, un de mort i un que falla: tandes, sense repetir-ne cap
const colla = [...Array(32)].map((_, i) => aparell('n' + i)).concat(aparell('mort'), aparell('cau'));
for (const x of colla) { await crida('POST', '/alta', { ...x.sub, temes: [CA] }); }
rebuts.length = 0;
const suma = { enviats: 0, morts: 0, errors: 0 }; let despres = 0, tandes = 0;
do { r = await crida('POST', '/envia', { tema: CA, missatge: M, despres }, AUT); for (const q in suma) { suma[q] += r.j[q]; } despres = r.j.seguent; tandes++; } while (despres && tandes < 20);
mira('tandes: tots un sol cop', suma.enviats === 32 && suma.morts === 1 && suma.errors === 1 && new Set(rebuts.map((x) => x.cami)).size === 34 && rebuts.length === 34, [suma, tandes]);
r = await crida('GET', '/estat', undefined, AUT); mira('el mort s\'ha esborrat', r.j.subscripcions === 34, r);
r = await crida('GET', '/estat'); mira('el recompte no és públic', r.estat === 401, r);
r = await crida('POST', '/baixa', a.sub); r = await crida('GET', '/estat', undefined, AUT); mira('baixa', r.j.subscripcions === 33, r);
r = await crida('GET', '/res'); mira('ruta desconeguda', r.estat === 404, r);

await mf.dispose(); push.close();
console.log(errors + ' errors'); process.exit(errors ? 1 : 0);
