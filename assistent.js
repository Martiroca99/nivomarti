// Dia de la sortida, dins la fitxa del lloc (A la muntanya). Abans era un bloc a part («Vull sortir…») amb el seu propi
// selector de lloc; des que la pàgina no fa previsió pròpia repetia la fitxa, i ara n'és una fila: tries avui, demà o
// demà passat i la xifra «Perill d'allaus (BPA)» de la fitxa passa a ser la del dia triat. No té cap regla ni llindar propi.
//  · Allaus: el grau del Butlletí de Perill d'Allaus (ICGC) vàlid per al dia triat; si encara no ha sortit (surt la vigília),
//    es diu així i es recorda el d'avui. Avui = el que ja hi posa muntanya.js.
//  · Neu: la de la fitxa (última imatge Sentinel-2); previsió: la predicció oficial del Meteocat (xifra «Previsió del temps»).
(function () {
  'use strict';
  var LANG = (document.documentElement.lang || 'ca').slice(0, 2);
  var T = {
    ca: { loc: 'ca-ES', avui: 'Avui', dema: 'Demà', quan: 'Quin dia hi vas?', etiq: 'Perill d\'allaus (BPA)', caixa: 'Allaus a la zona', caixaAvui: 'Allaus a la zona, avui',
      graus: { 1: 'Feble', 2: 'Moderat', 3: 'Marcat', 4: 'Fort', 5: 'Molt fort' }, sgrau: 'Sense grau', grauT: 'grau {0}, {1}', zona: 'zona {0}', per: 'butlletí per a {0}',
      noSurt: 'Encara no ha sortit', noSurtD: 'Surt la vigília. Avui: {0}', noBpa: 'Consulta bpa.icgc.cat', error: 'No s\'ha pogut carregar el butlletí d\'aquest dia. Consulta bpa.icgc.cat',
      g3: 'Grau 3 (marcat) o més: llegeix el butlletí sencer abans de sortir.' },
    es: { loc: 'es-ES', avui: 'Hoy', dema: 'Mañana', quan: '¿Qué día vas?', etiq: 'Peligro de aludes (BPA)', caixa: 'Aludes en la zona', caixaAvui: 'Aludes en la zona, hoy',
      graus: { 1: 'Débil', 2: 'Limitado', 3: 'Notable', 4: 'Fuerte', 5: 'Muy fuerte' }, sgrau: 'Sin grado', grauT: 'grado {0}, {1}', zona: 'zona {0}', per: 'boletín para el {0}',
      noSurt: 'Aún no ha salido', noSurtD: 'Sale la víspera. Hoy: {0}', noBpa: 'Consulta bpa.icgc.cat', error: 'No se ha podido cargar el boletín de este día. Consulta bpa.icgc.cat',
      g3: 'Grado 3 (notable) o más: lee el boletín completo antes de salir.' },
    en: { loc: 'en-GB', avui: 'Today', dema: 'Tomorrow', quan: 'Which day are you going?', etiq: 'Avalanche danger (BPA)', caixa: 'Avalanches in the zone', caixaAvui: 'Avalanches in the zone, today',
      graus: { 1: 'Low', 2: 'Moderate', 3: 'Considerable', 4: 'High', 5: 'Very high' }, sgrau: 'No level', grauT: 'level {0}, {1}', zona: '{0} zone', per: 'bulletin for {0}',
      noSurt: 'Not out yet', noSurtD: 'It comes out the day before. Today: {0}', noBpa: 'Check bpa.icgc.cat', error: 'The bulletin for this day could not be loaded. Check bpa.icgc.cat',
      g3: 'Level 3 (considerable) or higher: read the full bulletin before going out.' }
  };
  var L = T[LANG] || T.ca;
  var GRAU_COLOR = { 1: '#ccff66', 2: '#ffff00', 3: '#ff9900', 4: '#ff0000', 5: '#000' };

  function $(id) { return document.getElementById(id); }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fw(t) { var a = arguments; return String(t).replace(/\{(\d)\}/g, function (m, i) { return a[Number(i) + 1]; }); }
  function majus(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  // Amb poca cobertura (muntanya) una API pot no respondre mai: als 20 s es dona per fallada
  function json(u) {
    var c = window.AbortController ? new AbortController() : null, t = c && setTimeout(function () { c.abort(); }, 20000);
    return fetch(u, c ? { signal: c.signal } : undefined).then(function (r) { clearTimeout(t); if (!r.ok) { throw new Error(r.status); } return r.json(); },
      function (e) { clearTimeout(t); throw e; });
  }
  function dMes(iso, n) { var p = iso.split('-'), d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + n)); return d.toISOString().slice(0, 10); }
  function dObj(iso) { return new Date(iso + 'T12:00:00'); }
  function dCurt(iso) { return dObj(iso).toLocaleDateString(L.loc, { weekday: 'short', day: 'numeric' }); }
  function dLlarg(iso) { return dObj(iso).toLocaleDateString(L.loc, { weekday: 'long', day: 'numeric' }); }

  var arrel = $('assistent');
  if (!arrel) { return; }
  var AVUI, DIES;
  // Avui, demà i demà passat: el butlletí surt la vigília, i més enllà no n'hi ha mai (i previsió pròpia no en fem)
  function posaDies() {
    AVUI = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
    DIES = [0, 1, 2].map(function (n) { return dMes(AVUI, n); });
  }
  posaDies();
  var st = { dia: 0 }, CP = null, API = null, cache = {}, avuiHtml = null, torn = 0;
  function memo(clau, fn) { if (!cache[clau]) { cache[clau] = fn().catch(function (e) { delete cache[clau]; throw e; }); } return cache[clau]; }

  // Pàgina oberta des d'ahir: en tornar-hi, «Avui» i «Demà» passen a ser els d'ara i es torna a començar per avui
  function nouDia() {
    if (!API || document.hidden || AVUI === new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' })) { return; }
    posaDies(); cache = {}; avuiHtml = null; st.dia = 0; pintaDies(); aplica();
  }
  document.addEventListener('visibilitychange', nouDia);
  window.addEventListener('pageshow', nouDia);

  function pintaDies() {
    var cont = $('as-dies');
    cont.innerHTML = DIES.map(function (d, k) {
      var nom = k === 0 ? L.avui : k === 1 ? L.dema : majus(dCurt(d));
      return '<button type="button" class="as-dia" role="radio" aria-checked="' + (k === st.dia) + '" data-k="' + k + '"' + (k === st.dia ? '' : ' tabindex="-1"') + '>' + esc(nom) + '</button>';
    }).join('');
    Array.prototype.forEach.call(cont.querySelectorAll('.as-dia'), function (b) {
      b.addEventListener('click', function () { tria(Number(b.getAttribute('data-k'))); });
      b.addEventListener('keydown', function (e) {
        var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) { return; }
        e.preventDefault(); tria((st.dia + d + DIES.length) % DIES.length);
      });
    });
  }
  function tria(k) {
    st.dia = k; pintaDies(); $('as-dies').querySelector('[data-k="' + k + '"]').focus(); aplica();
  }

  function bpa(dia) { return memo('bpa' + dia, function () { return json(CP.bpaApi + dia + ';1'); }); }
  function bpaZona(zones, nom) {
    var clau = CP.norm(nom).slice(0, 8);
    return (zones || []).filter(function (x) { return CP.norm(x.nom_zona).slice(0, 8) === clau; })[0] || null;
  }
  // El butlletí vàlid per al dia triat: només si ja diu que hi arriba (publicat abans d'aquell dia i vàlid fins aquell dia).
  // null = encara no ha sortit; 'error' = no s'ha pogut consultar (no és el mateix: pot existir i amb un grau més alt)
  function allausDia(nomZona, dia) {
    return bpa(dia).then(function (r) {
      var z = bpaZona(r, nomZona);
      return z && Bpa.vigent(z, dia) && String(z.databutlleti || '').slice(0, 10) < dia ? z : null;
    }).catch(function () { return 'error'; });
  }
  function grauHtml(z) {
    var g = Bpa.grau(z);
    return g ? '<span class="m-grau g' + g + '" style="background:' + GRAU_COLOR[g] + '">' + g + '</span> ' + esc(L.graus[g]) : esc(L.sgrau);
  }
  function grauText(z) { var g = Bpa.grau(z); return g ? fw(L.grauT, g, L.graus[g].toLowerCase()) : L.sgrau; }

  function aplica() {
    var meu = ++torn, ll = API && API.lloc(), et = $('k-bpa-et'), nota = $('as-nota');
    nota.textContent = ''; nota.hidden = true;
    // El quadre «Allaus a la zona» de més avall és sempre el butlletí d'avui: amb un altre dia triat, que ho digui
    $('f-bpa-t').textContent = st.dia === 0 ? L.caixa : L.caixaAvui;
    if (!ll) { return; }
    if (st.dia === 0) {
      et.textContent = L.etiq;
      if (avuiHtml) { $('k-bpa').innerHTML = avuiHtml[0]; $('k-bpa-d').innerHTML = avuiHtml[1]; }
      if (API.grauAvui() >= 3) { nota.textContent = L.g3; nota.hidden = false; }
      return;
    }
    var dia = DIES[st.dia], nomZona = ll.av.zona.nom;
    et.textContent = L.etiq + ' · ' + dLlarg(dia);
    if (API.foraBpa(ll)) {   // cap grau d'una altra zona: el text que hi posa muntanya.js
      if (avuiHtml) { $('k-bpa').innerHTML = avuiHtml[0]; $('k-bpa-d').innerHTML = avuiHtml[1]; }
      return;
    }
    $('k-bpa').textContent = '…'; $('k-bpa-d').textContent = '';
    var avui = bpa(AVUI).then(function (r) { return bpaZona(Bpa.vigents(r, AVUI), nomZona); }).catch(function () { return null; });
    Promise.all([allausDia(nomZona, dia), avui]).then(function (r) {
      if (meu !== torn) { return; }
      var z = r[0], za = r[1];
      if (z === 'error') {
        $('k-bpa').textContent = '–'; $('k-bpa-d').textContent = L.error;
      } else if (z) {
        $('k-bpa').innerHTML = grauHtml(z);
        $('k-bpa-d').innerHTML = esc(fw(L.per, dLlarg(dia))) + ' · ' + (Bpa.frase(z) || esc(fw(L.zona, z.nom_zona)));
        if (Bpa.grau(z) >= 3) { nota.textContent = L.g3; nota.hidden = false; }
      } else {
        $('k-bpa').textContent = L.noSurt;
        $('k-bpa-d').textContent = za ? fw(L.noSurtD, grauText(za)) : L.noBpa;
        if (za && Bpa.grau(za) >= 3) { nota.textContent = L.g3; nota.hidden = false; }
      }
    });
  }

  function inicia() {
    if (API || !window.MuntanyaAPI || !window.CotaPrev) { return; }
    API = window.MuntanyaAPI; CP = window.CotaPrev;
    pintaDies(); arrel.hidden = false;
  }
  $('as-quan').textContent = L.quan;
  // Quan muntanya.js ha pintat el butlletí d'avui per al lloc: el desem (per tornar-hi) i, si hi ha un altre dia triat, el posem
  document.addEventListener('muntanya:bpa', function () {
    nouDia();
    avuiHtml = [$('k-bpa').innerHTML, $('k-bpa-d').innerHTML];
    aplica();
  });
  document.addEventListener('muntanya:lloc', function () { avuiHtml = null; $('as-nota').hidden = true; if (st.dia !== 0) { $('k-bpa-et').textContent = L.etiq + ' · ' + dLlarg(DIES[st.dia]); } });
  document.addEventListener('muntanya:llest', inicia);
  inicia();
})();
