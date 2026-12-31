/* La neu en xifres · «Estat de les dades» i «Registre de correccions» de Com funciona
 *
 * Estat: mira la data que porta cada fitxer de dades del web i, en directe, les dues fonts externes que es consulten des del
 * navegador (estacions XEMA i butlletí d'allaus). Diu tres coses que sovint es confonen: de quin dia és l'última dada, quan es va
 * mirar per última vegada i si això és el que toca. Un cel tapat no és una fallada: la dada és vella, però el càlcul va al dia.
 * Correccions: dades/correccions.json (la més nova, a dalt). Per afegir-ne una només cal tocar aquell fitxer.
 * Els textos es fan aquí en els tres idiomes: els blocs porten translate="no".
 */
(function () {
  'use strict';
  var LANG = (document.documentElement.lang || 'ca').slice(0, 2), LOC = { ca: 'ca-ES', es: 'es-ES', en: 'en-GB' }[LANG] || 'ca-ES';
  var T = {
    ca: { dada: 'Dada', estat: 'Estat', ultima: 'Última dada', cada: 'Quan toca',
      ok: 'Al dia', tard: 'Va tard', falla: 'No respon', fora: 'Fora de temporada', sense: 'Sense butlletí vigent',
      totOk: 'Totes les dades s\'han actualitzat quan tocava.', tardN: 'Van tard: {0}.', fallaN: 'Ara no responen: {0}.',
      imatge: 'L\'última imatge clara de Sentinel-2 és {0}.', est: 'A l\'est n\'hi ha una de més nova, {0}.', estDe: 'a l\'est, {0}', nuvols: 'El satèl·lit hi ha tornat a passar {0}, però els núvols no deixaven veure prou terreny: no és una fallada.',
      mirat: 'mirat {0}', imatgeDe: 'imatge {0}', lectura: 'lectura {0}', finsA: 'vàlid fins {0}', setmana: 'setmana {0}', el: 'el {0}', els: 'el {0}', i: ' i el ',
      dia: 'cada dia', set: 'cada setmana', mes: 'cada mes', dir: 'cada mitja hora', bpa: 'cada dia, a l\'hivern',
      n: { neu: 'Superfície i cota de neu (Sentinel-2)', viirs: 'Imatge de cada dia (VIIRS)', llocs: 'Cims, estacions i rutes', clima: 'Clima i tendències (MODIS i ERA5-Land)', aigua: 'Aigua a la neu', time: 'Mapes setmanals (timelapse)', cronica: 'Crònica setmanal', informe: 'Informe mensual', valida: 'Validació amb estacions', xema: 'Gruix a les estacions (Meteocat)', bpa: 'Perill d\'allaus (ICGC)' },
      error: 'No s\'ha pogut comprovar l\'estat de les dades. Torna-ho a provar d\'aquí a una estona.',
      cAbans: 'Abans', cAra: 'Ara', cMotiu: 'Per què', cAbast: 'On', error1: 'Error', metode: 'Canvi de mètode', cMes: 'Mostra les {0} anteriors', cError: 'No s\'ha pogut carregar el registre. Torna-ho a provar d\'aquí a una estona.' },
    es: { dada: 'Dato', estat: 'Estado', ultima: 'Último dato', cada: 'Cuándo toca',
      ok: 'Al día', tard: 'Va tarde', falla: 'No responde', fora: 'Fuera de temporada', sense: 'Sin boletín vigente',
      totOk: 'Todos los datos se han actualizado cuando tocaba.', tardN: 'Van tarde: {0}.', fallaN: 'Ahora no responden: {0}.',
      imatge: 'La última imagen despejada de Sentinel-2 es {0}.', est: 'En el este hay una más reciente, {0}.', estDe: 'en el este, {0}', nuvols: 'El satélite ha vuelto a pasar {0}, pero las nubes no dejaban ver suficiente terreno: no es un fallo.',
      mirat: 'comprobado {0}', imatgeDe: 'imagen {0}', lectura: 'lectura {0}', finsA: 'válido hasta {0}', setmana: 'semana {0}', el: 'el {0}', els: 'el {0}', i: ' y el ',
      dia: 'cada día', set: 'cada semana', mes: 'cada mes', dir: 'cada media hora', bpa: 'cada día, en invierno',
      n: { neu: 'Superficie y cota de nieve (Sentinel-2)', viirs: 'Imagen de cada día (VIIRS)', llocs: 'Cimas, estaciones y rutas', clima: 'Clima y tendencias (MODIS y ERA5-Land)', aigua: 'Agua en la nieve', time: 'Mapas semanales (timelapse)', cronica: 'Crónica semanal', informe: 'Informe mensual', valida: 'Validación con estaciones', xema: 'Espesor en las estaciones (Meteocat)', bpa: 'Peligro de aludes (ICGC)' },
      error: 'No se ha podido comprobar el estado de los datos. Vuelve a intentarlo dentro de un rato.',
      cAbans: 'Antes', cAra: 'Ahora', cMotiu: 'Por qué', cAbast: 'Dónde', error1: 'Error', metode: 'Cambio de método', cMes: 'Muestra las {0} anteriores', cError: 'No se ha podido cargar el registro. Vuelve a intentarlo dentro de un rato.' },
    en: { dada: 'Data', estat: 'Status', ultima: 'Latest data', cada: 'Expected',
      ok: 'Up to date', tard: 'Late', falla: 'Not responding', fora: 'Out of season', sense: 'No valid bulletin',
      totOk: 'All data were updated on schedule.', tardN: 'Running late: {0}.', fallaN: 'Not responding right now: {0}.',
      imatge: 'The latest clear Sentinel-2 image is {0}.', est: 'In the east there is a newer one, {0}.', estDe: 'in the east, {0}', nuvols: 'The satellite passed over again {0}, but clouds hid too much of the ground: this is not a failure.',
      mirat: 'checked {0}', imatgeDe: 'image {0}', lectura: 'reading {0}', finsA: 'valid until {0}', setmana: 'week {0}', el: 'from {0}', els: 'on {0}', i: ' and ',
      dia: 'daily', set: 'weekly', mes: 'monthly', dir: 'every half hour', bpa: 'daily, in winter',
      n: { neu: 'Snow cover and snow line (Sentinel-2)', viirs: 'Daily image (VIIRS)', llocs: 'Peaks, resorts and routes', clima: 'Climate and trends (MODIS and ERA5-Land)', aigua: 'Water in the snow', time: 'Weekly maps (time-lapse)', cronica: 'Weekly report', informe: 'Monthly report', valida: 'Validation against stations', xema: 'Snow depth at stations (Meteocat)', bpa: 'Avalanche danger (ICGC)' },
      error: 'The data status could not be checked. Try again in a while.',
      cAbans: 'Before', cAra: 'Now', cMotiu: 'Why', cAbast: 'Where', error1: 'Error', metode: 'Method change', cMes: 'Show the {0} earlier ones', cError: 'The log could not be loaded. Try again in a while.' }
  }[LANG] || null;
  if (!T) { return; }
  var H = 3600000, D = 24 * H;
  function f(t, v) { t = t.replace('{0}', v); return window.elsDies ? window.elsDies(t) : t; }   // «de l'1 de gener», no «del 1» (comu.js)
  function el(tag, cl, t) { var e = document.createElement(tag); if (cl) { e.className = cl; } if (t != null) { e.textContent = t; } return e; }
  function json(u, ms) {
    var c = window.AbortController ? new AbortController() : null, t = c && setTimeout(function () { c.abort(); }, ms || 15000);
    return fetch(u, c ? { cache: 'no-cache', signal: c.signal } : { cache: 'no-cache' }).then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); })
      .then(function (x) { clearTimeout(t); return x; }, function (e) { clearTimeout(t); throw e; });
  }
  // «2026-12-15» o una hora UTC sencera → mil·lisegons; null si no és una data
  function ms(v) { var x = v == null ? NaN : Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(v) ? v + 'T12:00:00Z' : v); return isNaN(x) ? null : x; }
  function dia(v, any) { return new Date(ms(v)).toLocaleDateString(LOC, { day: 'numeric', month: 'long', year: any ? 'numeric' : undefined, timeZone: 'Europe/Madrid' }); }
  // «del 15 de desembre», «de l'11 d'abril», «from 15 December»
  function del(v) { var t = dia(v), n = parseInt(t, 10); return LANG === 'ca' ? (n === 1 || n === 11 ? 'de l\'' : 'del ') + t : LANG === 'es' ? 'del ' + t : 'from ' + t; }
  function article(v) { var t = dia(v), n = parseInt(t, 10); return LANG === 'ca' ? (n === 1 || n === 11 ? 'l\'' : 'el ') + t : LANG === 'es' ? 'el ' + t : 'on ' + t; }
  // «el 20, el 25 i el 27 de desembre», «on 20, 25 and 27 December»: el mes només es diu a l'últim dia de cada mes
  function llistaDies(v) {
    var t = v.map(function (x, i) {
      var a = article(x), seguent = v[i + 1];
      if (i && LANG === 'en') { a = a.replace(/^on /, ''); }
      return seguent && seguent.slice(0, 7) === x.slice(0, 7) ? a.replace(/(\d+).*/, '$1') : a;
    });
    var ultim = t.pop();
    return t.length ? t.join(', ') + { ca: ' i ', es: ' y ', en: ' and ' }[LANG] + ultim : ultim;
  }
  // «vàlid fins al 23», «fins a l'11»; «válido hasta el 23»; «valid until 23 December»
  function finsA(v) { return LANG === 'en' ? dia(v) : LANG === 'ca' ? ('a ' + article(v)).replace(/^a el /, 'al ') : article(v); }
  function setmana(v) { return f(T.setmana, LANG === 'en' ? 'of ' + dia(v) : del(v)); }
  function hora(v) { return new Date(ms(v)).toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' }); }
  function quan(v) { return article(v) + ', ' + hora(v); }
  // De juny a mig novembre moltes dades no es renoven: no és cap retard
  function foraTemporada() { var md = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' }).slice(5); return md > '06-07' && md < '11-15'; }
  function estat(v, max, deTemporada) { var x = ms(v); return x == null ? 'falla' : Date.now() - x <= max ? 'ok' : deTemporada && foraTemporada() ? 'fora' : 'tard'; }

  // Les zones de l'est poden tenir una imatge més nova que la de tot el Pirineu (scripts/est.py): es diuen les dues dates
  function mesNova(a) { return a.est && a.est.data > a.data ? a.est.data : null; }
  function imatges(a) { var e = mesNova(a); return f(T.imatgeDe, del(a.data)) + (e ? ' (' + f(T.estDe, del(e)) + ')' : ''); }

  // ---------- Estat de les dades ----------
  // Cada fila: [clau, quan toca, promesa de {e: estat, t: text de l'última dada, ...}]. Els marges sumen un temps raonable de
  // retard: 36 h per a les diàries, 9 dies per a les setmanals i 40 per a les mensuals.
  function files() {
    var d = 'dades/';
    return [
      ['neu', T.dia, Promise.all([json(d + 'actual.json'), json(d + 'passades_s2.json').catch(function () { return {}; })]).then(function (r) {
        var a = r[0], parcials = a.parcials || [];
        var tapades = Object.keys(r[1]).filter(function (k) { return k > a.data && !r[1][k].pendent && r[1][k].visible != null && r[1][k].visible < 0.5 && parcials.indexOf(k) < 0; }).sort();
        return { e: estat(a.actualitzat, 36 * H), t: imatges(a) + ' · ' + f(T.mirat, quan(a.actualitzat)), imatge: a.data, est: mesNova(a), tapades: tapades };
      })],
      ['viirs', T.dia, json(d + 'modis_diari.json').then(function (a) { var u = a.dies[a.dies.length - 1]; return { e: estat(a.actualitzat, 36 * H, true), t: f(T.imatgeDe, del(u.data)) + ' · ' + f(T.mirat, quan(a.actualitzat)) }; })],
      ['llocs', T.dia, json(d + 'llocs.json').then(function (a) { return { e: estat(a.generat, 36 * H, true), t: imatges(a) + ' · ' + f(T.mirat, quan(a.generat)) }; })],
      ['xema', T.dir, (function () {
        var des = new Date(Date.now() - 2 * D).toISOString().slice(0, 19);
        return json('https://analisi.transparenciacatalunya.cat/resource/nzvn-apee.json?$select=' + encodeURIComponent('max(data_lectura) as d') + '&$where=' + encodeURIComponent("codi_variable='38' AND data_lectura >= '" + des + "'"), 20000)
          .then(function (r) { var v = r[0] && r[0].d; v = v ? v.replace(/\.\d+$/, '') + 'Z' : null; return v ? { e: estat(v, 6 * H), t: f(T.lectura, quan(v)) } : { e: 'tard', t: '–' }; });
      })()],
      ['bpa', T.bpa, json('https://bpa.icgc.cat/api/apiext/butlletiglobal?id=512&values=' + new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' }) + ';1', 20000).then(function (l) {
        try { var v = window.Bpa.vigents(l), fins = v.map(function (z) { return String(z.datavalidesabutlleti || z.databutlleti).slice(0, 10); }).sort().pop(); return { e: 'ok', t: f(T.finsA, finsA(fins)) }; }
        catch (e) { return { e: 'sense', t: e.fins ? f(T.finsA, finsA(e.fins)) : '–' }; }
      })],
      ['aigua', T.set, json(d + 'swe_alta.json').then(function (a) { var k = Object.keys(a.temporades).sort().pop(), s = a.temporades[k].dies; return { e: estat(a.actualitzat, 9 * D, true), t: (s.length ? setmana(s[s.length - 1]) + ' · ' : '') + f(T.mirat, article(a.actualitzat)) }; })],
      ['clima', T.set, json(d + 'web/resum_ara.json').then(function (a) { return { e: estat(a.actualitzat, 9 * D, true), t: f(T.mirat, article(a.actualitzat)) }; })],
      ['time', T.set, json(d + 'timelapse/index.json').then(function (a) { var k = Object.keys(a.temporades).sort().pop(), s = a.temporades[k]; s = s.setmanes || s.fotogrames || s; var u = s.map(function (x) { return x.d; }).sort().pop(); return { e: estat(u, 10 * D, true), t: setmana(u) }; })],
      ['cronica', T.set, json(d + 'croniques/index.json').then(function (a) { return { e: estat(a[0].data, 9 * D, true), t: setmana(a[0].data) }; })],
      ['informe', T.mes, json(d + 'informes/index.json').then(function (a) { return { e: estat(a[0].mes + '-28', 45 * D, true), t: new Date(ms(a[0].mes + '-15')).toLocaleDateString(LOC, { month: 'long', year: 'numeric' }) }; })],
      ['valida', T.mes, json(d + 'validacio.json').then(function (a) { return { e: estat(a.generat, 40 * D, true), t: f(T.mirat, article(a.generat)) }; })]
    ];
  }
  function junt(t) { return String(t).replace(/(\d) (%|m\b|km²|hm³)/g, '$1\u00a0$2'); }   // la xifra i la unitat, sempre a la mateixa ratlla
  var CL = { ok: 'estat-ok', tard: 'estat-tard', falla: 'estat-falla', fora: 'estat-neutre', sense: 'estat-neutre' };
  function pintaEstat(cos, frase) {
    var fs = files(), res = {}, tb = el('tbody'), taula = el('table', 'taula taula-estat taula-ara'), cap = el('tr');
    [T.dada, T.estat, T.ultima, T.cada].forEach(function (t) { cap.appendChild(el('th', null, t)); });
    var th = el('thead'); th.appendChild(cap); taula.appendChild(th); taula.appendChild(tb);
    var fets = fs.map(function (x) {
      var tr = el('tr'), e = el('td'), u = el('td', 'ajusta', '…'), s = el('span', 'estat-neutre', '…');
      tr.setAttribute('data-font', x[0]);
      tr.appendChild(el('td', 'ajusta', T.n[x[0]])); e.appendChild(s); tr.appendChild(e); tr.appendChild(u); tr.appendChild(el('td', 'ajusta', x[1])); tb.appendChild(tr);
      return x[2].catch(function (err) { console.warn('estat', x[0], err); return { e: 'falla', t: '–' }; }).then(function (r) {
        res[x[0]] = r; s.className = CL[r.e]; s.textContent = T[r.e]; u.textContent = r.t;
      });
    });
    cos.textContent = ''; cos.appendChild(taula);
    Promise.all(fets).then(function () {
      var de = function (e) { return fs.filter(function (x) { return res[x[0]].e === e; }).map(function (x) { return T.n[x[0]].replace(/\s*\(.*\)$/, ''); }).join(', '); };
      var tard = de('tard'), falla = de('falla'), t = [];
      if (Object.keys(res).every(function (k) { return res[k].e === 'falla'; })) { frase.textContent = T.error; return; }
      if (falla) { t.push(f(T.fallaN, falla)); }
      if (tard) { t.push(f(T.tardN, tard)); }
      if (!falla && !tard) { t.push(T.totOk); }
      var n = res.neu;
      if (n.imatge) {
        t.push(f(T.imatge, LANG === 'en' ? del(n.imatge) : 'la ' + del(n.imatge)));
        if (n.est) { t.push(f(T.est, del(n.est))); }
        if (n.tapades.length && n.e === 'ok') { t.push(f(T.nuvols, llistaDies(n.tapades.slice(-3)))); }
      }
      frase.textContent = t.join(' ');
    });
  }

  // ---------- Registre de correccions ----------
  function pintaCorreccions(cos) {
    json('dades/correccions.json').then(function (j) {
      var ll = j.correccions.slice().sort(function (a, b) { return a.data < b.data ? 1 : a.data > b.data ? -1 : 0; }), L = function (o) { return o[LANG] || o.ca; };
      function fitxa(c) {
        var li = el('li'), cap = el('p', 'co-cap'), q = el('time', null, dia(c.data, true)); q.setAttribute('datetime', c.data);
        cap.appendChild(q); cap.appendChild(document.createTextNode(' · ' + (c.tipus === 'error' ? T.error1 : T.metode)));
        li.appendChild(cap); li.appendChild(el('h3', null, junt(L(c.titol))));
        var dl = el('dl');
        [[T.cAbans, c.abans], [T.cAra, c.ara], [T.cMotiu, c.motiu], [T.cAbast, c.abast]].forEach(function (x) { dl.appendChild(el('dt', null, x[0])); dl.appendChild(el('dd', null, junt(L(x[1])))); });
        li.appendChild(dl); return li;
      }
      function llista(v) { var ul = el('ul', 'correccions'); v.forEach(function (c) { ul.appendChild(fitxa(c)); }); return ul; }
      cos.textContent = ''; cos.appendChild(llista(ll.slice(0, 2)));
      if (ll.length > 2) {
        var d = el('details', 'plec'); d.appendChild(el('summary', null, f(T.cMes, ll.length - 2))); d.appendChild(llista(ll.slice(2))); cos.appendChild(d);
      }
    }).catch(function (e) { console.warn('correccions', e); cos.textContent = ''; cos.appendChild(el('p', 'peu', T.cError)); });
  }

  // Només quan s'hi acosta la lectura (o s'hi arriba amb un enllaç)
  function quanEsVegi(e, fes) {
    if (!e) { return; }
    if (!('IntersectionObserver' in window)) { fes(); return; }
    var io = new IntersectionObserver(function (es) { if (es.some(function (x) { return x.isIntersecting; })) { io.disconnect(); fes(); } }, { rootMargin: '600px 0px' });
    io.observe(e);
  }
  var ed = document.getElementById('ed-taula'), co = document.getElementById('co-llista');
  quanEsVegi(document.getElementById('ed-frase'), function () { pintaEstat(ed, document.getElementById('ed-frase')); });
  quanEsVegi(co, function () { pintaCorreccions(co); });
})();
