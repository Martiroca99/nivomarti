// Servidor d'avisos de La neu en xifres (Cloudflare Worker + base de dades D1 a la Unió Europea).
// Desa les subscripcions Web Push dels aparells i hi envia els avisos de scripts/avisos.py. Substitueix ntfy.sh, on
// els canals eren públics i qualsevol hi podia publicar un avís fals. El publica scripts/avisos_servidor.py.
//
//   GET  /clau    clau pública VAPID (la necessita el navegador per subscriure's)
//   POST /alta    {endpoint, p256dh, auth, temes}  desa la subscripció, o en canvia els temes
//   POST /baixa   {endpoint, auth}                 l'esborra
//   POST /prova   {endpoint, auth, missatge}       envia un avís de prova només a aquest aparell (1 cada 20 s)
//   POST /envia   {tema, missatge, despres}        només scripts/avisos.py (capçalera Authorization); per tandes
//   GET  /estat                                    només amb Authorization: quantes subscripcions hi ha
//
// De cada aparell només es guarda l'adreça d'enviament que dona el navegador, les seves claus de xifratge, els temes i
// dues dates. Ni nom, ni correu, ni IP. La clau privada VAPID es crea aquí el primer cop i no surt de la base de dades.
const TEMA = /^neu-en-xifres-(z[0-7]-)?(ca|es|en)$/;
const TANDA = 15;                    // aparells per petició: el pla gratuït dona 10 ms de càlcul i 50 connexions
const ALTES_HORA = 1000;             // fre contra altes falses en massa
const CONTACTE = 'https://laneuenxifres.cat/';
const B = new TextEncoder();

const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deB64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const junta = (...p) => { const r = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of p) { r.set(x, i); i += x.length; } return r; };

class Refusa extends Error { constructor(estat, motiu) { super(motiu); this.estat = estat; } }

// Només els serveis d'enviament dels navegadors: el servidor no pot servir per fer peticions a altres llocs
function endpointBo(u, env) {
  let x;
  try { x = new URL(u); } catch { return false; }
  if (env.ENDPOINT_PROVES && u.startsWith(env.ENDPOINT_PROVES)) { return true; }
  const h = x.hostname;
  return u.length < 1000 && x.protocol === 'https:' && !x.port && !x.username
    && (h === 'fcm.googleapis.com' || ['.push.services.mozilla.com', '.push.apple.com', '.notify.windows.com'].some((s) => h.endsWith(s)));
}

let taules = null;
function base(env) {
  taules = taules || env.BD.batch([
    env.BD.prepare('CREATE TABLE IF NOT EXISTS subs (id INTEGER PRIMARY KEY AUTOINCREMENT, endpoint TEXT NOT NULL UNIQUE, p256dh TEXT NOT NULL, auth TEXT NOT NULL, temes TEXT NOT NULL, creada INTEGER NOT NULL, vista INTEGER NOT NULL, prova INTEGER NOT NULL DEFAULT 0)'),
    env.BD.prepare('CREATE TABLE IF NOT EXISTS claus (nom TEXT PRIMARY KEY, valor TEXT NOT NULL)')
  ]).catch((e) => { taules = null; throw e; });
  return taules;
}

let vapidP = null;
function vapid(env) {
  vapidP = vapidP || (async () => {
    const llegeix = () => env.BD.prepare("SELECT valor FROM claus WHERE nom = 'vapid'").first();
    let f = await llegeix();
    if (!f) {
      const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
      // Si dues peticions hi arriben alhora només en queda una, i totes dues llegeixen la que ha quedat
      await env.BD.prepare("INSERT OR IGNORE INTO claus (nom, valor) VALUES ('vapid', ?)").bind(JSON.stringify(await crypto.subtle.exportKey('jwk', k.privateKey))).run();
      f = await llegeix();
    }
    const j = JSON.parse(f.valor);
    return {
      publica: b64(junta(new Uint8Array([4]), deB64(j.x), deB64(j.y))),
      privada: await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: j.x, y: j.y, d: j.d }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
    };
  })().catch((e) => { vapidP = null; throw e; });
  return vapidP;
}

// Capçalera d'identificació (RFC 8292). La mateixa per a tots els aparells d'un mateix servei: signar costa càlcul
async function identifica(env, origen, cau) {
  if (!cau.has(origen)) {
    const v = await vapid(env);
    const cos = b64(B.encode('{"typ":"JWT","alg":"ES256"}')) + '.' + b64(B.encode(JSON.stringify({ aud: origen, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: CONTACTE })));
    const s = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, v.privada, B.encode(cos));
    cau.set(origen, `vapid t=${cos}.${b64(s)}, k=${v.publica}`);
  }
  return cau.get(origen);
}

// Xifratge del missatge per a un sol aparell (RFC 8291, aes128gcm)
async function xifra(sub, text) {
  const seva = deB64(sub.p256dh), P = { name: 'ECDH', namedCurve: 'P-256' };
  const meu = await crypto.subtle.generateKey(P, true, ['deriveBits']);
  const meva = new Uint8Array(await crypto.subtle.exportKey('raw', meu.publicKey));
  const comu = await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', seva, P, false, []) }, meu.privateKey, 256);
  const hkdf = async (ikm, salt, info, n) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info },
    await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), n * 8));
  const ikm = await hkdf(comu, deB64(sub.auth), junta(B.encode('WebPush: info\0'), seva, meva), 32);
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const clau = await crypto.subtle.importKey('raw', await hkdf(ikm, sal, B.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']);
  const nonce = await hkdf(ikm, sal, B.encode('Content-Encoding: nonce\0'), 12);
  const cos = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, clau, junta(B.encode(text), new Uint8Array([2]))));
  return junta(sal, new Uint8Array([0, 0, 16, 0, meva.length]), meva, cos);
}

// 'ok' | 'mort' (l'aparell s'ha donat de baixa: s'esborra) | 'error'
async function envia(env, sub, missatge, cau) {
  try {
    const r = await fetch(sub.endpoint, {
      method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(10000),
      headers: { Authorization: await identifica(env, new URL(sub.endpoint).origin, cau), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream',
        TTL: '43200', Urgency: missatge.priority >= 4 ? 'high' : 'normal' },
      body: await xifra(sub, JSON.stringify({ event: 'message', message: missatge }))
    });
    if (r.body) { await r.body.cancel(); }
    return r.status === 404 || r.status === 410 ? 'mort' : r.ok ? 'ok' : 'error';
  } catch { return 'error'; }
}

function missatgeBo(m) {
  const t = (v, n) => String(v || '').slice(0, n);
  if (!m || !m.title) { throw new Refusa(400, 'missatge'); }
  return { title: t(m.title, 150), message: t(m.message, 900), click: t(m.click, 300), priority: Number(m.priority) || 3, time: Math.floor(Date.now() / 1000) };
}

async function mateix(a, c) {
  const [x, y] = await Promise.all([a, c].map(async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', B.encode(s)))));
  let d = 0; for (let i = 0; i < x.length; i++) { d |= x[i] ^ y[i]; }
  return d === 0;
}
async function autoritzat(req, env) {
  if (!env.CLAU_ENVIA || !(await mateix(req.headers.get('Authorization') || '', 'Bearer ' + env.CLAU_ENVIA))) { throw new Refusa(401, 'clau'); }
}

async function cosJson(req) {
  const t = await req.text();
  if (t.length > 8000) { throw new Refusa(413, 'massa llarg'); }
  try { const j = JSON.parse(t); if (j && typeof j === 'object') { return j; } } catch { /* no és JSON */ }
  throw new Refusa(400, 'json');
}
async function subscripcio(env, j) {
  const s = await env.BD.prepare('SELECT * FROM subs WHERE endpoint = ?').bind(String(j.endpoint || '')).first();
  if (!s || !(await mateix(s.auth, String(j.auth || '')))) { throw new Refusa(404, 'subscripcio'); }
  return s;
}

const RUTES = {
  async 'GET /clau'(req, env) { return { clau: (await vapid(env)).publica }; },

  async 'POST /alta'(req, env) {
    const j = await cosJson(req), ara = Date.now();
    const temes = Array.isArray(j.temes) ? [...new Set(j.temes)] : [];
    if (!temes.length || temes.length > 4 || !temes.every((t) => typeof t === 'string' && TEMA.test(t))) { throw new Refusa(400, 'temes'); }
    if (typeof j.endpoint !== 'string' || !endpointBo(j.endpoint, env)) { throw new Refusa(400, 'endpoint'); }
    let bo = false;
    try { const k = deB64(j.p256dh); bo = k.length === 65 && k[0] === 4 && deB64(j.auth).length === 16; } catch { /* claus mal escrites */ }
    if (!bo) { throw new Refusa(400, 'claus'); }
    const ja = await env.BD.prepare('SELECT auth FROM subs WHERE endpoint = ?').bind(j.endpoint).first();
    if (ja && ja.auth !== j.auth) { throw new Refusa(403, 'subscripcio'); }
    if (!ja) {
      const n = await env.BD.prepare('SELECT COUNT(*) AS n FROM subs WHERE creada > ?').bind(ara - 3600e3).first('n');
      if (n >= ALTES_HORA) { throw new Refusa(429, 'massa altes'); }
    }
    await env.BD.prepare('INSERT INTO subs (endpoint, p256dh, auth, temes, creada, vista) VALUES (?1, ?2, ?3, ?4, ?5, ?5) ON CONFLICT(endpoint) DO UPDATE SET p256dh = ?2, temes = ?4, vista = ?5')
      .bind(j.endpoint, j.p256dh, j.auth, ' ' + temes.join(' ') + ' ', ara).run();
    return { ok: true };
  },

  async 'POST /baixa'(req, env) {
    const s = await subscripcio(env, await cosJson(req));
    await env.BD.prepare('DELETE FROM subs WHERE id = ?').bind(s.id).run();
    return { ok: true };
  },

  async 'POST /prova'(req, env) {
    const j = await cosJson(req), s = await subscripcio(env, j), ara = Date.now(), m = missatgeBo(j.missatge);
    // Una sola consulta per mirar i apuntar l'hora: dues peticions alhora no passen totes dues
    const r = await env.BD.prepare('UPDATE subs SET prova = ?1 WHERE id = ?2 AND prova < ?3').bind(ara, s.id, ara - 20e3).run();
    if (!r.meta.changes) { throw new Refusa(429, 'espera'); }
    const e = await envia(env, s, m, new Map());
    if (e === 'mort') { await env.BD.prepare('DELETE FROM subs WHERE id = ?').bind(s.id).run(); }
    if (e !== 'ok') { throw new Refusa(502, e); }
    return { ok: true };
  },

  async 'POST /envia'(req, env) {
    await autoritzat(req, env);
    const j = await cosJson(req), m = missatgeBo(j.missatge);
    if (!TEMA.test(j.tema || '')) { throw new Refusa(400, 'tema'); }
    const { results } = await env.BD.prepare('SELECT id, endpoint, p256dh, auth FROM subs WHERE id > ?1 AND instr(temes, ?2) > 0 ORDER BY id LIMIT ?3')
      .bind(Number(j.despres) || 0, ' ' + j.tema + ' ', TANDA).all();
    const cau = new Map();
    for (const o of new Set(results.map((s) => new URL(s.endpoint).origin))) { await identifica(env, o, cau); }
    const fet = await Promise.all(results.map((s) => envia(env, s, m, cau)));
    const morts = results.filter((s, i) => fet[i] === 'mort');
    if (morts.length) { await env.BD.batch(morts.map((s) => env.BD.prepare('DELETE FROM subs WHERE id = ?').bind(s.id))); }
    const n = (q) => fet.filter((x) => x === q).length;
    return { enviats: n('ok'), morts: n('mort'), errors: n('error'), seguent: results.length === TANDA ? results[TANDA - 1].id : null };
  },

  async 'GET /estat'(req, env) {
    await autoritzat(req, env);
    return { subscripcions: await env.BD.prepare('SELECT COUNT(*) AS n FROM subs').first('n') };
  }
};

export default {
  async fetch(req, env) {
    const origen = req.headers.get('Origin'), bons = (env.ORIGENS || 'https://laneuenxifres.cat').split(' ');
    const cap = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', Vary: 'Origin', 'X-Content-Type-Options': 'nosniff' };
    if (origen && bons.includes(origen)) {
      Object.assign(cap, { 'Access-Control-Allow-Origin': origen, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type' });
    }
    const torna = (estat, cos) => new Response(cos ? JSON.stringify(cos) : null, { status: estat, headers: cap });
    if (req.method === 'OPTIONS') { return torna(204); }
    const fes = RUTES[req.method + ' ' + new URL(req.url).pathname];
    if (!fes) { return torna(404, { error: 'ruta' }); }
    if (origen && !bons.includes(origen)) { return torna(403, { error: 'origen' }); }
    try {
      await base(env);
      return torna(200, await fes(req, env));
    } catch (e) {
      if (e instanceof Refusa) { return torna(e.estat, { error: e.message }); }
      console.error(e);
      return torna(500, { error: 'intern' });
    }
  }
};
