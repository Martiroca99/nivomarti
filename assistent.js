// Assistent de sortida (A la muntanya): tries el dia (avui i els 6 següents, perquè el cap de setmana sempre hi sigui) i una zona o un lloc, i et respon
// en tres línies: on hi ha neu, el perill d'allaus i la previsió per a aquell dia. No té cap regla ni llindar
// propi: cada línia és la mateixa xifra que ja dona la pàgina per a aquell lloc o zona.
//  · Neu (Sentinel-2, última imatge): per a un lloc, la mateixa frase, % i cota que la seva fitxa (muntanya.js);
//    per a una zona, les orientacions amb neu continuada com a «On trobar neu aquest cap de setmana».
//  · Allaus: el grau del Butlletí de Perill d'Allaus (ICGC) vàlid per al dia triat; si encara no ha sortit, el d'avui, dit així.
//  · Previsió (Open-Meteo): per a un lloc, la mateixa crida que la «Previsió a…» de la fitxa (neu nova a l'altitud
//    del lloc, isoterma de 0 °C, ratxes); per a una zona, la de «La cota de neu, els pròxims 7 dies» (cpNeu).
(function () {
  'use strict';
  var LANG = (document.documentElement.lang || 'ca').slice(0, 2);
  var T = {
    ca: { loc: 'ca-ES', avui: 'Avui', dema: 'Demà', on: 'On?', quan: 'Quin dia?', zones: 'Zones', cims: 'Cims', estacions: 'Estacions d\'esquí', refugis: 'Refugis', punt: '📍 Punt triat al mapa',
      titol: '{0}, a {1}', neu: 'Neu', allaus: 'Allaus', prev: 'Previsió',
      cap: { 'Hi trobaràs neu': 'Hi trobaràs neu', 'Neu probable, a clapes': 'Neu probable, a clapes', 'Poca neu': 'Poca neu', 'Sense neu': 'Sense neu', 'Sense dades': 'Sense dades' },
      pct: '{0} % nevat al voltant', cotaOr: 'a la cara {0}, neu continuada des de {1} m', cotaTot: 'neu continuada des de {0} m a la zona', cotaNo2: 'cares {0}: {1}', cotaNo: 'cares {0} de la zona: sense neu continuada',
      textos: { 'el % nevat no arriba al 50 %': 'el % nevat no arriba al 50 %', 'dades insuficients': 'dades insuficients' },
      or: { N: 'nord', E: 'est', S: 'sud', O: 'oest' }, cara: 'Cara {0} per sobre de {1} m', cares: 'Cares {0} per sobre de {1} m', i: ' i ',
      poca: 'Poca neu: cap orientació no arriba a la meitat del terreny nevat', img: 'Sentinel-2, {0}', imgFa: 'Sentinel-2, {0}, fa {1}', dia1: '1 dia', diesN: '{0} dies',
      graus: { 1: 'feble', 2: 'moderat', 3: 'marcat', 4: 'fort', 5: 'molt fort' }, grau: 'Grau {0}, {1}', sgrau: 'Sense grau (nota informativa)', zona: 'zona {0}',
      noSurt: 'El butlletí de {0} encara no ha sortit (surt la vigília). Avui:', noBpa: 'Butlletí no disponible ara mateix: consulta bpa.icgc.cat', g3: 'Grau 3 (marcat) o més: llegeix el butlletí sencer abans de sortir.',
      nova: '{0} cm de neu nova a {1} m', sense: 'Sense neu nova prevista a {0} m', cotaPrev: 'cota de neu fins a {0} m', iso: '0 °C al migdia fins a {0} m', isoRang: '0 °C entre {0} i {1} m', isoDia: '0 °C a {0} m', ratxa: 'ratxes fins a {0} km/h',
      estova: 'La isoterma de 0 °C passa per sobre de la neu: s\'estovarà durant el dia.', estovaLl: 'La isoterma de 0 °C passa per sobre del lloc: la neu s\'estovarà durant el dia.',
      noPrev: 'No s\'ha pogut carregar la previsió.', lluny: 'A més de 3 dies vista la previsió encara pot canviar força: torna-la a mirar la vigília.', carrega: 'Carregant…', fitxa: 'Fitxa completa ↓', horaria: 'Previsió hora a hora ↓', mapaAllaus: 'Allaus per zones ↓', ruta: 'Planifica la ruta ↓', butlleti: 'Butlletí d\'allaus ↗',
      avis: 'Orientatiu: diu on és la neu i què preveuen els models, no si és segur anar-hi. No substitueix el butlletí d\'allaus ni el teu criteri a la muntanya.' },
    es: { loc: 'es-ES', avui: 'Hoy', dema: 'Mañana', on: '¿Dónde?', quan: '¿Qué día?', zones: 'Zonas', cims: 'Cimas', estacions: 'Estaciones de esquí', refugis: 'Refugios', punt: '📍 Punto elegido en el mapa',
      titol: '{0}, en {1}', neu: 'Nieve', allaus: 'Aludes', prev: 'Previsión',
      cap: { 'Hi trobaràs neu': 'Encontrarás nieve', 'Neu probable, a clapes': 'Nieve probable, a manchas', 'Poca neu': 'Poca nieve', 'Sense neu': 'Sin nieve', 'Sense dades': 'Sin datos' },
      pct: '{0} % nevado alrededor', cotaOr: 'en la cara {0}, nieve continua desde {1} m', cotaTot: 'nieve continua desde {0} m en la zona', cotaNo2: 'caras {0}: {1}', cotaNo: 'caras {0} de la zona: sin nieve continua',
      textos: { 'el % nevat no arriba al 50 %': 'el % nevado no llega al 50 %', 'dades insuficients': 'datos insuficientes' },
      or: { N: 'norte', E: 'este', S: 'sur', O: 'oeste' }, cara: 'Cara {0} por encima de {1} m', cares: 'Caras {0} por encima de {1} m', i: ' y ',
      poca: 'Poca nieve: ninguna orientación llega a la mitad del terreno nevado', img: 'Sentinel-2, {0}', imgFa: 'Sentinel-2, {0}, hace {1}', dia1: '1 día', diesN: '{0} días',
      graus: { 1: 'débil', 2: 'limitado', 3: 'notable', 4: 'fuerte', 5: 'muy fuerte' }, grau: 'Grado {0}, {1}', sgrau: 'Sin grado (nota informativa)', zona: 'zona {0}',
      noSurt: 'El boletín del {0} aún no ha salido (sale la víspera). Hoy:', noBpa: 'Boletín no disponible ahora mismo: consulta bpa.icgc.cat', g3: 'Grado 3 (notable) o más: lee el boletín completo antes de salir.',
      nova: '{0} cm de nieve nueva a {1} m', sense: 'Sin nieve nueva prevista a {0} m', cotaPrev: 'cota de nieve hasta {0} m', iso: '0 °C al mediodía hasta {0} m', isoRang: '0 °C entre {0} y {1} m', isoDia: '0 °C a {0} m', ratxa: 'rachas de hasta {0} km/h',
      estova: 'La isoterma de 0 °C pasa por encima de la nieve: se ablandará durante el día.', estovaLl: 'La isoterma de 0 °C pasa por encima del lugar: la nieve se ablandará durante el día.',
      noPrev: 'No se ha podido cargar la previsión.', lluny: 'A más de 3 días vista la previsión aún puede cambiar bastante: vuelve a mirarla la víspera.', carrega: 'Cargando…', fitxa: 'Ficha completa ↓', horaria: 'Previsión hora a hora ↓', mapaAllaus: 'Aludes por zonas ↓', ruta: 'Planifica la ruta ↓', butlleti: 'Boletín de aludes ↗',
      avis: 'Orientativo: dice dónde está la nieve y qué prevén los modelos, no si es seguro ir. No sustituye el boletín de aludes ni tu criterio en la montaña.' },
    en: { loc: 'en-GB', avui: 'Today', dema: 'Tomorrow', on: 'Where?', quan: 'Which day?', zones: 'Zones', cims: 'Peaks', estacions: 'Ski resorts', refugis: 'Huts', punt: '📍 Point chosen on the map',
      titol: '{0}, at {1}', neu: 'Snow', allaus: 'Avalanches', prev: 'Forecast',
      cap: { 'Hi trobaràs neu': 'You will find snow', 'Neu probable, a clapes': 'Snow likely, patchy', 'Poca neu': 'Little snow', 'Sense neu': 'No snow', 'Sense dades': 'No data' },
      pct: '{0} % snow-covered around it', cotaOr: 'on the {0} face, continuous snow from {1} m', cotaTot: 'continuous snow from {0} m in the zone', cotaNo2: '{0}-facing slopes: {1}', cotaNo: '{0}-facing slopes in the zone: no continuous snow',
      textos: { 'el % nevat no arriba al 50 %': 'less than 50 % is snow-covered', 'dades insuficients': 'not enough data' },
      or: { N: 'north', E: 'east', S: 'south', O: 'west' }, cara: '{0}-facing slopes above {1} m', cares: '{0}-facing slopes above {1} m', i: ' and ',
      poca: 'Little snow: no aspect reaches half of the ground snow-covered', img: 'Sentinel-2, {0}', imgFa: 'Sentinel-2, {0}, {1} ago', dia1: '1 day', diesN: '{0} days',
      graus: { 1: 'low', 2: 'moderate', 3: 'considerable', 4: 'high', 5: 'very high' }, grau: 'Level {0}, {1}', sgrau: 'No level (information note)', zona: '{0} zone',
      noSurt: 'The bulletin for {0} is not out yet (it comes out the day before). Today:', noBpa: 'Bulletin not available right now: check bpa.icgc.cat', g3: 'Level 3 (considerable) or higher: read the full bulletin before going out.',
      nova: '{0} cm of new snow at {1} m', sense: 'No new snow forecast at {0} m', cotaPrev: 'snow line down to {0} m', iso: '0 °C at midday up to {0} m', isoRang: '0 °C between {0} and {1} m', isoDia: '0 °C at {0} m', ratxa: 'gusts up to {0} km/h',
      estova: 'The 0 °C level rises above the snow: it will soften during the day.', estovaLl: 'The 0 °C level rises above the place: the snow will soften during the day.',
      noPrev: 'The forecast could not be loaded.', lluny: 'More than 3 days ahead the forecast can still change a lot: check it again the day before.', carrega: 'Loading…', fitxa: 'Full card ↓', horaria: 'Hourly forecast ↓', mapaAllaus: 'Avalanches by zone ↓', ruta: 'Plan the route ↓', butlleti: 'Avalanche bulletin ↗',
      avis: 'For guidance only: it says where the snow is and what the models forecast, not whether it is safe to go. It does not replace the avalanche bulletin or your own judgement in the mountains.' }
  };
  var L = T[LANG] || T.ca;
  var METEO = 'https://api.open-meteo.com/v1/forecast';
  var GRAU_COLOR = { 1: '#ccff66', 2: '#ffff00', 3: '#ff9900', 4: '#ff0000', 5: '#000000' };

  function $(id) { return document.getElementById(id); }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  // Número i unitat sempre junts (espai que no parteix): al mòbil «1.900» quedava al final d'una línia i «m» a la següent
  function fw(t) { var a = arguments; return String(t).replace(/\{(\d)\}/g, function (m, i) { return a[Number(i) + 1]; }).replace(/(\d) (m|cm|km|mm|%)(?=$|[\s.,;:)·])/g, '$1\u00a0$2'); }
  function nf(x) { return Number(x).toLocaleString(L.loc, { maximumFractionDigits: 0 }); }
  function m50(x) { return Math.round(x / 50) * 50; }
  // Amb poca cobertura (muntanya) una API pot no respondre mai: als 20 s es dona per fallada i surt l'avís d'error
  function json(u) {
    var c = window.AbortController ? new AbortController() : null, t = c && setTimeout(function () { c.abort(); }, 20000);
    return fetch(u, c ? { signal: c.signal } : undefined).then(function (r) { clearTimeout(t); if (!r.ok) { throw new Error(r.status); } return r.json(); },
      function (e) { clearTimeout(t); throw e; });
  }
  function llista(a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + L.i + a[a.length - 1]; }
  function majus(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  function dMes(iso, n) { var p = iso.split('-'), d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + n)); return d.toISOString().slice(0, 10); }
  function dObj(iso) { return new Date(iso + 'T12:00:00'); }
  function dCurt(iso) { return dObj(iso).toLocaleDateString(L.loc, { weekday: 'short', day: 'numeric' }); }
  function dLlarg(iso) { return dObj(iso).toLocaleDateString(L.loc, { weekday: 'long', day: 'numeric', month: 'long' }); }
  function dImg(iso) { return dObj(iso).toLocaleDateString(L.loc, { day: 'numeric', month: 'short' }); }

  var arrel = $('assistent');
  if (!arrel) { return; }
  var AVUI = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
  var DIES = [0, 1, 2, 3, 4, 5, 6].map(function (n) { return dMes(AVUI, n); });
  var st = { dia: 0, on: null, punt: null };
  var API = null, CP = null, cache = {};
  function memo(clau, fn) { if (!cache[clau]) { cache[clau] = fn().catch(function (e) { delete cache[clau]; throw e; }); } return cache[clau]; }

  // ---------- Controls ----------
  function pintaDies() {
    var cont = $('as-dies');
    cont.innerHTML = DIES.map(function (d, k) {
      var nom = k === 0 ? L.avui : k === 1 ? L.dema : majus(dCurt(d));
      return '<button type="button" class="as-dia" role="radio" aria-checked="' + (k === st.dia) + '" data-k="' + k + '"' + (k === st.dia ? '' : ' tabindex="-1"') + '>' + esc(nom) + '</button>';
    }).join('');
    Array.prototype.forEach.call(cont.querySelectorAll('.as-dia'), function (b) {
      b.addEventListener('click', function () { st.dia = Number(b.getAttribute('data-k')); pintaDies(); respon(); cont.querySelector('[data-k="' + st.dia + '"]').focus(); });
      b.addEventListener('keydown', function (e) {
        var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) { return; }
        e.preventDefault(); st.dia = (st.dia + d + DIES.length) % DIES.length; pintaDies(); respon(); cont.querySelector('[data-k="' + st.dia + '"]').focus();
      });
    });
  }
  function pintaOn() {
    var sel = $('as-on'), h = '';
    if (st.punt) { h += '<option value="p">' + esc(L.punt) + '</option>'; }
    h += '<optgroup label="' + esc(L.zones) + '">' + CP.zones.map(function (z, i) { return '<option value="z' + i + '">' + esc(z[0]) + '</option>'; }).join('') + '</optgroup>';
    [['cim', L.cims], ['estacio', L.estacions], ['refugi', L.refugis]].forEach(function (g) {
      var ll = API.llocs.filter(function (x) { return x.tipus === g[0]; }).slice().sort(function (a, b) { return a.nom.localeCompare(b.nom, L.loc); });
      h += '<optgroup label="' + esc(g[1]) + '">' + ll.map(function (x) { return '<option value="l' + esc(x.id) + '">' + esc(x.nom) + ' · ' + nf(x.alt) + ' m</option>'; }).join('') + '</optgroup>';
    });
    sel.innerHTML = h;
    sel.value = st.on;
  }
  function triaLloc(ll) {
    if (!ll) { return; }
    if (ll.id) { st.on = 'l' + ll.id; } else { st.punt = ll; st.on = 'p'; }
    pintaOn(); respon();
  }

  // ---------- Dades ----------
  function bpa(dia) { return memo('bpa' + dia, function () { return json(CP.bpaApi + dia + ';1'); }); }
  function bpaZona(zones, nom) {
    var clau = CP.norm(nom).slice(0, 8);
    return (zones || []).filter(function (x) { return CP.norm(x.nom_zona).slice(0, 8) === clau; })[0] || null;
  }
  // El butlletí vàlid per al dia triat: per avui, el d'avui; per a un altre dia, només si ja diu que hi arriba
  function allaus(nomZona) {
    var dia = DIES[st.dia];
    var avui = bpa(AVUI).then(function (r) { return bpaZona(r, nomZona); });
    avui.catch(function () {});   // si falla i no se'l fa servir, sense «unhandled rejection»
    if (st.dia === 0) { return avui.then(function (z) { return { z: z, propi: true }; }); }
    return bpa(dia).then(function (r) {
      var z = bpaZona(r, nomZona), fins = z && String(z.datavalidesabutlleti || '').slice(0, 10);
      if (z && fins && fins >= dia && String(z.databutlleti || '').slice(0, 10) < dia) { return { z: z, propi: true }; }
      throw new Error('no publicat');
    }).catch(function () { return avui.then(function (z) { return { z: z, propi: false }; }); });
  }
  function meteoZones() {
    return memo('zones', function () {
      return json(METEO + '?latitude=' + CP.zones.map(function (z) { return z[1]; }).join(',') + '&longitude=' + CP.zones.map(function (z) { return z[2]; }).join(',') +
        '&hourly=freezing_level_height,precipitation&timezone=Europe%2FMadrid&forecast_days=7').then(function (r) { return Array.isArray(r) ? r : [r]; });
    });
  }
  function meteoLloc(ll) {   // la mateixa crida que la previsió de la fitxa (muntanya.js · previsio)
    var u = METEO + '?latitude=' + ll.lat.toFixed(4) + '&longitude=' + ll.lon.toFixed(4) + '&elevation=' + ll.alt +
      '&daily=snowfall_sum,precipitation_sum,temperature_2m_max,temperature_2m_min,wind_gusts_10m_max,weather_code' +
      '&hourly=freezing_level_height&timezone=Europe%2FMadrid&forecast_days=7';
    return memo(u, function () { return json(u); });
  }

  // ---------- Les tres línies ----------
  function edatImatge(act) {
    var e = Math.max(0, Math.round((dObj(AVUI) - dObj(act.data)) / 86400000));
    return e === 0 ? fw(L.img, dImg(act.data)) : fw(L.imgFa, dImg(act.data), e === 1 ? L.dia1 : fw(L.diesN, e));
  }
  function liniaNeuZona(nom, act) {
    var z = (act.zones || {})[nom] || {}, nz = CP.neuZona(z.orient || {});
    var t = nz.cota == null ? L.poca : fw(nz.grup.length > 1 ? L.cares : L.cara, llista(nz.grup.map(function (k) { return L.or[k]; })), nf(nz.cota));
    return { text: majus(t), cota: nz.cota };
  }
  function liniaNeuLloc(ll, act) {
    var av = ll.av, fr = API.frase(av.pct)[0], c = API.cotaZona(av.zona.nom, ll.or), parts = [];
    if (av.pct != null) { parts.push(fw(L.pct, av.pct)); }
    if (c && c.cota) { parts.push(c.or ? fw(L.cotaOr, L.or[c.or], nf(c.cota)) : fw(L.cotaTot, nf(c.cota))); }
    else if (c && c.or && c.text) { parts.push(c.text === 'dades insuficients' ? fw(L.cotaNo2, L.or[c.or], L.textos[c.text]) : fw(L.cotaNo, L.or[c.or])); }
    return { text: '<b>' + esc(L.cap[fr] || fr) + '</b>' + (parts.length ? ': ' + esc(parts.join(' · ')) : ''), html: true };
  }
  function xipAllaus(z) {
    var g = z ? Number(z.grau_perill_primari) || 0 : 0;
    if (!g) { return '<span class="fd-bpa g0">' + esc(L.sgrau) + '</span>'; }
    return '<span class="fd-bpa" style="background:' + GRAU_COLOR[g] + (g === 5 ? ';color:#fff' : '') + '">' + esc(fw(L.grau, g, L.graus[g])) + '</span>';
  }
  function liniaPrevZona(i, dia, alt, cotaNeu, dades) {
    var h = dades[i] && dades[i].hourly; if (!h) { throw new Error('sense hores'); }
    var neu = 0, cotaMin = null, isoMax = null;
    h.time.forEach(function (t, j) {
      if (t.slice(0, 10) !== dia) { return; }
      var pr = h.precipitation[j] || 0, iso = h.freezing_level_height[j], hora = Number(t.slice(11, 13));
      neu += CP.neu(pr, iso, alt);
      if (pr >= CP.pluja && iso != null) { var c = Math.max(0, iso - CP.marge); cotaMin = cotaMin == null ? c : Math.min(cotaMin, c); }
      if (hora >= 10 && hora <= 16 && iso != null) { isoMax = isoMax == null ? iso : Math.max(isoMax, iso); }
    });
    var p = [neu >= 0.5 ? '❄️ ' + fw(L.nova, nf(Math.round(neu)), nf(alt)) : fw(L.sense, nf(alt))];
    if (cotaMin != null && neu >= 0.5) { p.push(fw(L.cotaPrev, nf(m50(cotaMin)))); }
    if (isoMax != null) { p.push(fw(L.iso, nf(m50(isoMax)))); }
    return { text: p.join(' · '), nota: cotaNeu != null && isoMax != null && isoMax > cotaNeu ? L.estova : null };
  }
  function liniaPrevLloc(ll, k, r) {
    var d = r.daily, h = r.hourly, dia = d.time[k]; if (!dia) { throw new Error('sense dia'); }
    var iso = [], isoMig = null;
    h.time.forEach(function (t, j) {
      var v = h.freezing_level_height[j]; if (t.slice(0, 10) !== dia || v == null) { return; }
      iso.push(v); var hora = Number(t.slice(11, 13)); if (hora >= 10 && hora <= 16) { isoMig = isoMig == null ? v : Math.max(isoMig, v); }
    });
    var neu = d.snowfall_sum[k] || 0, p = [neu >= 0.5 ? '❄️ ' + fw(L.nova, nf(neu), nf(ll.alt)) : fw(L.sense, nf(ll.alt))];
    if (iso.length) {
      var a = m50(Math.min.apply(null, iso)), b = m50(Math.max.apply(null, iso));
      p.push(a === b ? fw(L.isoDia, nf(a)) : fw(L.isoRang, nf(a), nf(b)));
    }
    if (d.wind_gusts_10m_max[k] != null) { p.push(fw(L.ratxa, nf(d.wind_gusts_10m_max[k]))); }
    return { text: p.join(' · '), nota: isoMig != null && isoMig > ll.alt && ll.av.pct != null && ll.av.pct >= 15 ? L.estovaLl : null };
  }

  var torn = 0;
  function respon() {
    if (!API || !CP || !st.on) { return; }
    var meu = ++torn, act = API.actual, dia = DIES[st.dia], out = $('as-resposta');
    var ll = null, zi = null, nomZona, nomLloc;
    if (st.on.charAt(0) === 'z') { zi = Number(st.on.slice(1)); nomZona = CP.zones[zi][0]; nomLloc = nomZona; }
    else {
      ll = st.on === 'p' ? st.punt : API.llocs.filter(function (x) { return 'l' + x.id === st.on; })[0];
      if (!ll) { return; }
      nomZona = ll.av.zona.nom; nomLloc = (ll.id ? ll.nom : L.punt.replace(/^📍 /, '')) + ' (' + nf(ll.alt) + '\u00a0m)';
      zi = CP.zones.map(function (z) { return z[0]; }).indexOf(nomZona);
    }
    var neu = ll ? liniaNeuLloc(ll, act) : liniaNeuZona(nomZona, act);
    $('as-titol').textContent = fw(L.titol, majus(dLlarg(dia)), nomLloc);
    out.innerHTML =
      '<p class="as-linia"><span class="as-ic" aria-hidden="true">❄️</span><span><span class="as-et">' + esc(L.neu) + '</span> ' + (neu.html ? neu.text : '<b>' + esc(neu.text) + '</b>') +
        ' <span class="as-font">(' + esc(edatImatge(act)) + ')</span></span></p>' +
      '<p class="as-linia" id="as-l-allaus"><span class="as-ic" aria-hidden="true">⚠️</span><span><span class="as-et">' + esc(L.allaus) + '</span> <span class="carregant">' + esc(L.carrega) + '</span></span></p>' +
      '<p class="as-linia" id="as-l-prev"><span class="as-ic" aria-hidden="true">🌨️</span><span><span class="as-et">' + esc(L.prev) + '</span> <span class="carregant">' + esc(L.carrega) + '</span></span></p>' +
      '<div class="as-notes" id="as-notes"></div>' +
      '<p class="as-enllacos">' + (ll && ll.id ? '<a href="#fitxa" data-as="fitxa">' + esc(L.fitxa) + '</a>' : '') +
        (zi >= 0 ? '<a href="#cp-dies" data-as="hora">' + esc(L.horaria) + '</a>' : '') +
        '<a href="#allaus">' + esc(L.mapaAllaus) + '</a>' + (ll ? '<a href="#ruta">' + esc(L.ruta) + '</a>' : '') +
        '<a href="https://bpa.icgc.cat/" target="_blank" rel="noopener">' + esc(L.butlleti) + '</a></p>';
    var notes = { allaus: null, prev: null, lluny: st.dia >= 4 ? L.lluny : null };
    function pintaNotes() { $('as-notes').innerHTML = [notes.lluny, notes.prev, notes.allaus].filter(Boolean).map(function (n) { return '<p class="fd-nota">' + esc(n) + '</p>'; }).join(''); }
    function posa(id, html) { var el = $(id); if (el) { el.lastChild.innerHTML = html; } }
    pintaNotes();

    allaus(nomZona).then(function (r) {
      if (meu !== torn) { return; }
      if (!r.z) { posa('as-l-allaus', '<span class="as-et">' + esc(L.allaus) + '</span> ' + esc(L.noBpa)); return; }
      var g = Number(r.z.grau_perill_primari) || 0;
      posa('as-l-allaus', '<span class="as-et">' + esc(L.allaus) + '</span> ' + (r.propi ? '' : esc(fw(L.noSurt, dCurt(dia))) + ' ') + xipAllaus(r.z) +
        ' <span class="as-font">' + esc(fw(L.zona, r.z.nom_zona || nomZona)) + '</span>');
      if (g >= 3) { notes.allaus = L.g3; pintaNotes(); }
    }).catch(function () { if (meu === torn) { posa('as-l-allaus', '<span class="as-et">' + esc(L.allaus) + '</span> ' + esc(L.noBpa)); } });

    var prev = ll
      ? meteoLloc(ll).then(function (r) { return liniaPrevLloc(ll, st.dia, r); })
      : meteoZones().then(function (d) { return liniaPrevZona(zi, dia, neu.cota != null ? neu.cota : 2000, neu.cota, d); });
    prev.then(function (p) {
      if (meu !== torn) { return; }
      posa('as-l-prev', '<span class="as-et">' + esc(L.prev) + '</span> ' + esc(p.text) + ' <span class="as-font">(Open-Meteo)</span>');
      if (p.nota) { notes.prev = p.nota; pintaNotes(); }
    }).catch(function () { if (meu === torn) { posa('as-l-prev', '<span class="as-et">' + esc(L.prev) + '</span> ' + esc(L.noPrev)); } });

    var f = out.querySelector('[data-as="fitxa"]');
    if (f) { f.addEventListener('click', function (e) { e.preventDefault(); if (API.lloc() !== ll) { API.mostra(ll); } else { $('fitxa').scrollIntoView({ behavior: 'smooth', block: 'start' }); } }); }
    var hh = out.querySelector('[data-as="hora"]');
    if (hh) {
      hh.addEventListener('click', function () {
        window.cpZonaInicial = zi;
        var s = $('cp-zona');
        if (s && s.options.length) { s.value = zi; s.dispatchEvent(new Event('change')); }
        // La pestanya «Cota prevista» es dibuixa en obrir-se i el bloc baixa: s'hi torna a portar si l'usuari no ha mogut res
        var mogut = false, atura = function () { mogut = true; };
        ['wheel', 'touchstart', 'keydown'].forEach(function (ev) { window.addEventListener(ev, atura, { once: true, passive: true }); });
        var dalt = document.documentElement.classList.contains('app-mobil') ? parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0 : 0;   // al mòbil, sota la capçalera plegada
        [500, 1300, 2500].forEach(function (ms) {
          setTimeout(function () { var d = $('cp-dies'); if (!mogut && d && Math.abs(d.getBoundingClientRect().top - dalt) > 40) { d.scrollIntoView({ block: 'start' }); } }, ms);
        });
      });
    }
  }

  // ---------- Arrencada ----------
  function inicia() {
    if (API || !window.MuntanyaAPI || !window.CotaPrev) { return; }
    API = window.MuntanyaAPI; CP = window.CotaPrev;
    var ara = API.lloc();
    if (ara) { if (ara.id) { st.on = 'l' + ara.id; } else { st.punt = ara; st.on = 'p'; } } else { st.on = 'z0'; }
    pintaDies(); pintaOn();
    $('as-on').addEventListener('change', function () { st.on = this.value; respon(); });
    arrel.hidden = false; arrel.classList.remove('espera');
    respon();
  }
  $('as-quan').textContent = L.quan; $('as-on-et').textContent = L.on; $('as-avis').textContent = L.avis;
  setTimeout(function () { if (!API) { arrel.hidden = true; } }, 15000);
  document.addEventListener('muntanya:llest', inicia);
  document.addEventListener('muntanya:lloc', function (e) { if (API) { triaLloc(e.detail); } });
  inicia();
})();
