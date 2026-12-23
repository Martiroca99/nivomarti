// Errors i lentitud que troben els visitants de La neu en xifres (Cloudflare Worker + base de dades D1 a la Unió Europea).
// El publica scripts/salut_servidor.py. Què s'hi envia: el bloc «Salut del web» de comu.js.
//
//   POST /   {p, s, e} o {p, s, lcp, inp, cls}   suma 1 als comptadors del dia
//   GET  /   només amb Authorization: els comptadors dels últims 30 dies
//
// Només es guarden comptadors per dia («13 mòbils Android han vist la portada lenta»). Ni IP, ni navegador, ni hora, ni cap
// identificador: no es pot saber si dues sumes són de la mateixa persona. Tot el que no encaixa amb aquestes llistes es refusa.
const PAGINES = ['index', 'muntanya', 'clima', 'hidrologia', 'neu3d', 'laboratori', 'validacio', 'cronica', 'com-funciona', 'postals', 'premsa', 'sobre',
  'sortida', 'full-sortida', 'panell', 'butlleti', 'widget', 'cims', 'estacions', 'refugis', 'rutes', 'altres'];
const SISTEMES = ['iphone', 'android', 'ordinador'];
const NOTES = ['be', 'regular', 'malament'];
const ERROR = /^[a-z]{3,20}@[a-z0-9_./-]{1,60}(\?v=[0-9a-z]{1,10})?:\d{1,6}$/;
const MAX_DIA = 15000;               // escriptures: el compte gratuït en dona 100.000 al dia, compartides amb els avisos
const MAX_ERRORS = 200;              // errors diferents per dia
const DIES = 30;

let taula = null;
function base(env) {
  taula = taula || env.BD.prepare('CREATE TABLE IF NOT EXISTS recompte (dia TEXT NOT NULL, clau TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (dia, clau)) WITHOUT ROWID')
    .run().catch((e) => { taula = null; throw e; });
  return taula;
}
async function mateix(a, c) {
  const [x, y] = await Promise.all([a, c].map(async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))));
  let d = 0; for (let i = 0; i < x.length; i++) { d |= x[i] ^ y[i]; }
  return d === 0;
}

// Les claus que ha de sumar un enviament, o null si no és vàlid
function claus(j) {
  if (!j || !PAGINES.includes(j.p) || !SISTEMES.includes(j.s)) { return null; }
  const on = j.p + '|' + j.s + '|';
  if (j.e !== undefined) { return typeof j.e === 'string' && ERROR.test(j.e) ? ['error|' + on + j.e] : null; }
  const c = ['lcp', 'inp', 'cls'].filter((m) => j[m] !== undefined);
  return c.length && c.every((m) => NOTES.includes(j[m])) ? c.map((m) => m + '|' + on + j[m]) : null;
}

export default {
  async fetch(req, env) {
    const torna = (estat, cos) => new Response(cos ? JSON.stringify(cos) : null, { status: estat, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
    try {
      if (new URL(req.url).pathname !== '/') { return torna(404); }
      const avui = new Date().toISOString().slice(0, 10), primer = new Date(Date.now() - DIES * 864e5).toISOString().slice(0, 10);
      if (req.method === 'GET') {
        if (!env.CLAU || !(await mateix(req.headers.get('Authorization') || '', 'Bearer ' + env.CLAU))) { return torna(401); }
        await base(env);
        await env.BD.prepare('DELETE FROM recompte WHERE dia < ?').bind(primer).run();
        return torna(200, { recompte: (await env.BD.prepare("SELECT dia, clau, n FROM recompte WHERE clau <> 'total' ORDER BY dia, clau").all()).results });
      }
      if (req.method !== 'POST') { return torna(405); }
      if (req.headers.get('Origin') !== (env.ORIGEN || 'https://laneuenxifres.cat')) { return torna(403); }
      const text = await req.text();
      let c = null;
      try { c = text.length < 300 ? claus(JSON.parse(text)) : null; } catch { /* no és JSON */ }
      if (!c) { return torna(400); }
      await base(env);
      const fets = await env.BD.prepare("SELECT n FROM recompte WHERE dia = ? AND clau = 'total'").bind(avui).first('n') || 0;
      if (fets + c.length + 1 > MAX_DIA) { return torna(429); }
      if (c[0].startsWith('error|')) {
        // Un error nou només entra si encara n'hi caben; els ja coneguts continuen sumant
        const e = await env.BD.prepare("SELECT COUNT(*) AS q, SUM(clau = ?2) AS hi FROM recompte WHERE dia = ?1 AND clau >= 'error|' AND clau < 'error}'").bind(avui, c[0]).first();
        if (!e.hi && e.q >= (Number(env.MAX_ERRORS) || MAX_ERRORS)) { return torna(429); }
      }
      const suma = env.BD.prepare('INSERT INTO recompte (dia, clau, n) VALUES (?1, ?2, ?3) ON CONFLICT(dia, clau) DO UPDATE SET n = n + ?3');
      await env.BD.batch([suma.bind(avui, 'total', c.length + 1), ...c.map((k) => suma.bind(avui, k, 1))]);
      return torna(204);
    } catch (e) {
      console.error(e);
      return torna(500);
    }
  }
};
