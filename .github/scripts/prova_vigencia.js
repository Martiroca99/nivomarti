// Proves del codi de producció, sense xarxa ni navegador.
const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict');
const sw = fs.readFileSync('sw.js', 'utf8');
const ctx = {URL, TextDecoder, Uint8Array};
vm.runInNewContext(sw.slice(sw.indexOf('function mateixaObservacio('), sw.indexOf('function desatPrimer(')), ctx);
async function prova() {
  const a = {data:'2026-12-15', actualitzat:'2027-01-02T04:45Z', zones:{A:{neu_est_ha:100}}, mapa:{v:'a'}};
  const b = {...a, actualitzat:'2027-01-02T11:23Z', properes:['2027-01-04']};
  const igual = (x, y, f) => ctx.igual(new Response(JSON.stringify(x)), new Response(JSON.stringify(y)),
    'https://example.org/arago/dades/' + (f || 'actual.json') + '?v=2');
  assert.equal(await igual(a,b), true);
  assert.equal(await igual(a,b,'avui.json'), true);
  assert.equal(await igual(a,b,'altres.json'), false);
  for (const canvi of [{data:'2027-01-01'}, {zones:{A:{neu_est_ha:99}}}, {mapa:{v:'b'}}, {est:{data:'2026-12-30'}}]) {
    assert.equal(await igual(a,{...b,...canvi}), false);
  }
  const avis = {style:{}}, frase = {}, estil = {setProperty(k,v){this[k]=v;}, removeProperty(k){delete this[k];}};
  const document = {documentElement:{lang:'ca'}, querySelector:()=>avis, getElementById:()=>frase, querySelectorAll:()=>[{style:estil}]};
  const c = {document, ZONA_TOTA:'tot', MAX_TAPAT:50, sencer:()=>a, actual:a, nomZona:n=>n,
    vistaClara:()=>a.data, serie:{dies:[a]}, msgNeu:()=>({obs:'observats',est:'estimats'}),
    window:{regio:'arago', estatDada:d=>({estat:d===a.data?'vella':'recent',dies:18})}};
  vm.runInNewContext(fs.readFileSync('scripts/vigencia_regio.js','utf8'), c);
  for (const lang of ['ca','es','en']) {
    document.documentElement.lang = lang;
    c.actual = a;
    c.detallRegio('tot',{pct_sense_dades:0},[],['2026-12-30']);
    assert.equal(avis.hidden,false);
    assert.match(avis.textContent,/15\/12\/2026.*18/);
    c.actual = {data:'2027-01-01'};
    c.detallRegio('A',{pct_sense_dades:95},[],[]);
    assert.equal(avis.hidden,true);
    assert.equal(estil.display,'none');
    assert.match(frase.textContent,/15\/12\/2026/);
    c.detallRegio('A',{pct_sense_dades:50},[],[]);
    assert.equal(estil.display,undefined);
    const marge = [];
    c.detallRegio('A',{pct_sense_dades:50,neu_obs_ha:5,neu_est_ha:5,sense_suport_ha:10},marge,[]);
    assert.match(marge.join(' '), /0[.,]05 km² – 0[.,]15 km²/);
    const det = [];
    c.detallRegio('A',{pct_sense_dades:100,neu_est_ha:0,neu_obs_ha:0},det,[]);
    assert.doesNotMatch(det.join(' '),/km²/);
  }
  console.log('Vigència · memòria cau, revisió, avís regional i zones tapades en tres idiomes OK');
}
prova().catch(e=>{console.error(e);process.exitCode=1;});
