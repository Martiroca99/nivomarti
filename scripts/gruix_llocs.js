#!/usr/bin/env node
// Gruix estimat de cada cim, estació i ruta amb les lectures del migdia de l'últim dia desat, per escriure'l a l'HTML de les fitxes
// (scripts/llocs.py). Al navegador, llocs.js hi posa a sobre el d'ara. Executa el mateix Gruix.llocs() de gruix.js, sense cap còpia del
// càlcul: aquí només es canvia d'on surten les lectures (dades/gruix/dies/, scripts/gruix_dies.py) i els fitxers es llegeixen del disc.
// Entrada (stdin): {"data": data de la imatge de tota l'àrea, "est": la de les zones de l'est, si n'hi ha, "llocs": {clau: {"lat", "lon", "p": grups de punts}}}
// Sortida: {"dia": "AAAA-MM-DD", "llocs": {clau: {grups: [{g, p10, p90}, ...], mes: l'estació més propera, mesurada}}}, o {} si no hi ha lectures de fa 2 dies com a molt
const fs = require('fs'), path = require('path'), vm = require('vm');
const arrel = path.join(__dirname, '..'), MIN_ESTACIONS = 12, MAX_DIES = 2;
const llegeix = f => JSON.parse(fs.readFileSync(path.join(arrel, f), 'utf8'));

function lectures(ara) {
  const any = ara.getUTCFullYear() - (ara.getUTCMonth() < 7 ? 1 : 0), fitxer = `dades/gruix/dies/${any}.json`;
  if (!fs.existsSync(path.join(arrel, fitxer))) { return null; }
  const H = llegeix(fitxer), V = llegeix('dades/gruix_v6.json'), est = Object.entries(H.est);
  let k = Math.max(...est.map(([, e]) => e.g.length)) - 1;
  while (k >= 0 && est.filter(([, e]) => e.g[k] != null).length < MIN_ESTACIONS) { k--; }
  const dia = new Date(Date.parse(H.inici) + k * 864e5).toISOString().slice(0, 10);
  if (k < 0 || (Date.parse(ara.toISOString().slice(0, 10)) - Date.parse(dia)) / 864e5 > MAX_DIES) { return null; }
  const t = Date.parse(dia + 'T12:00:00Z');
  return {
    dia,
    est: est.filter(([, e]) => e.g[k] != null).map(([codi, e]) => ({ codi, nom: e.n, alt: e.z, lat: e.lat, lon: e.lon, gruix: e.g[k], dImg: null, t })),
    fr: Object.entries(H.fr || {}).filter(([c, e]) => e.g[k] != null && V.est[c]).map(([c, e]) => ({ veina: 'mf', gruix: e.g[k], lat: V.est[c].lat, lon: V.est[c].lon, t: ara.getTime() }))
  };
}

async function main() {
  const entrada = JSON.parse(fs.readFileSync(0, 'utf8')), L = lectures(new Date());
  if (!L) { console.log('{}'); return; }
  const window = { XemaMapa: { carrega: async () => L.est, carregaAndorra: async () => [], carregaVeines: async () => L.fr } };
  const fetch = async u => ({ ok: true, json: async () => llegeix(u.replace(/^\.\//, '').replace(/\?.*$/, '')) });
  const document = { addEventListener() {}, documentElement: { lang: 'ca' } };
  vm.runInNewContext(fs.readFileSync(path.join(arrel, 'gruix.js'), 'utf8'), { window, fetch, document, console, setTimeout }, { filename: 'gruix.js' });
  const llocs = {};
  for (const [k, x] of Object.entries(entrada.llocs)) {
    const { grups, mes } = await window.Gruix.llocs(entrada.data, x.lat, x.lon, x.p, null, entrada.est);
    llocs[k] = { grups, mes: mes && { codi: mes.codi, nom: mes.nom, alt: mes.alt, km: mes.km, g: mes.g } };
  }
  console.log(JSON.stringify({ dia: L.dia, llocs }));
}
main().catch(e => { console.error(e); process.exit(1); });
