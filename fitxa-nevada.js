// «Les nevades d'aquest hivern» (cronica.html): una fitxa per nevada, amb el que ha guanyat cada estació, la durada i el mapa estimat.
// Dades: dades/nevades/AAAA.json i un mapa per nevada (scripts/nevades.py, sense Earth Engine). Manen les mesures: el mapa va per sota.
// Es carrega quan el bloc és a prop de la pantalla. Textos en ca/es/en aquí mateix, amb translate="no". Estils: fitxa-nevada.css.
// A sota, plegades, les dels hiverns passats (des del 2021-22): res no es baixa fins que s'obren.
// Enllaç directe a una nevada, d'aquest hivern o d'un altre: cronica.html#nevada-AAAA-MM-DD
(function () {
  'use strict';
  var sec = document.getElementById('nevades');
  if (!sec) { return; }
  var LANG = (document.documentElement.lang || 'ca').slice(0, 2), LOC = { ca: 'ca-ES', es: 'es-ES', en: 'en-GB' }[LANG] || 'ca-ES';
  // Els mateixos graons i colors que «Neu nova 24 h» (gruix.js, NOVA; scripts/nevades.py, CLASSES)
  var CLASSES = [[3, '#e3f5ff'], [5, '#bfe5fd'], [10, '#8fcdf8'], [15, '#5aaef0'], [20, '#2f86e3'], [30, '#2560cc'], [40, '#3f3fb8'], [50, '#6a2fae'], [75, '#94229f']];
  var T = {
    ca: { passats: 'Nevades d\'altres hiverns, des del 2021\u201122', triaH: 'Tria un hivern', hivern: 'L\'hivern {0} hi va haver {1} nevades. La que més va fer créixer el gruix a les estacions altes, la del {2}: +{3}\u00a0cm de mitjana.',
      tria: 'Tria una nevada', mitjana: 'de mitjana a les {0} estacions de 2.000\u00a0m o més', mes: 'el màxim, {0} ({1}\u00a0m)', zero: 'Aquells dies no hi ha crescut:', fora: 'fora de la mitjana', altres: 'Les altres {0} estacions', dia: 'dia', dies: 'dies',
      durada: 'del migdia del {0} al del {1}', fort: 'El dia que més va créixer: del migdia del {0} al del {1}, +{2}\u00a0cm de mitjana a les estacions altes.', curs: 'Encara pot créixer: hi ha lectures fins al {0}.',
      mapa: 'Gruix guanyat, estimat', escala: 'Escala de colors del gruix guanyat, en centímetres', alt: 'Mapa estimat del gruix guanyat a la nevada {0}. Les mesures de cada estació són a la llista.',
      cercles: 'Els cercles són el que ha mesurat cada estació, en cm. Si el mapa i una estació no coincideixen, val l\'estació.', cVent: 'Vora discontínua: carena ventosa, que el mapa no fa servir.', cZero: 'Rodona petita: no hi ha crescut.',
      curt: 'Compte amb les nevades grosses: el mapa es queda curt. A les dels hiverns del {2}, on una estació va guanyar 30\u00a0cm o més ({0} de mitjana), el mapa fet sense ella n\'hi posava {1}.',
      llista: 'Mesurat a les estacions', abans: 'de {0} a {1}\u00a0cm', vent: 'carena ventosa', gruix: 'Mira el gruix total del {0} al mapa',
      com: 'Com es fa', com1: 'Hi ha nevada quan almenys {0} estacions del Meteocat guanyen {1}\u00a0cm o més en dies seguits, o amb un sol dia de pausa. Un dia compta si almenys 2 estacions de 1.600\u00a0m o més, sense les carenes ventoses, guanyen {1}\u00a0cm d\'un migdia a l\'altre; es miren de novembre a maig. El gruix guanyat és el més gran que hi ha hagut al migdia durant la nevada, menys el del migdia d\'abans. No és tota la neu caiguda: la que s\'assenta o es fon mentre neva no hi compta, i la que hi porta el vent, sí.',
      com2: 'El mapa reparteix el que han guanyat les estacions catalanes, andorranes i franceses segons l\'altitud i la distància, com la <a href="com-funciona.html#gruix-24h">neu nova en 24\u00a0h</a>. Provat amagant, una per una, les estacions catalanes i andorranes de 1.400\u00a0m o més en {0} nevades de cinc hiverns (2021-22 a 2025-26): on la mesura era de 5\u00a0cm o més, l\'error és de {1}\u00a0cm; amb la mitjana de les altres estacions seria de {2}. Només es pinta a partir de 3\u00a0cm i de 1.000\u00a0m. A les carenes ventoses el vent s\'emporta la neu: surten a la llista, però no entren al mapa.',
      com3: 'Les dates poden no coincidir amb les de <a href="clima.html#grans-nevades">les grans nevades des del 2000</a>, que surten del satèl·lit i no de les estacions.',
      cap: 'Aquest hivern encara no hi ha hagut cap nevada de {0}\u00a0cm o més a {1} estacions alhora.', error: 'No s\'han pogut carregar les nevades.', beta: 'Estimació, no una mesura. Mira com es calcula.' },
    es: { passats: 'Nevadas de otros inviernos, desde 2021\u201122', triaH: 'Elige un invierno', hivern: 'En el invierno {0} hubo {1} nevadas. La que más hizo crecer el espesor en las estaciones altas, la del {2}: +{3}\u00a0cm de media.',
      tria: 'Elige una nevada', mitjana: 'de media en las {0} estaciones de 2.000\u00a0m o más', mes: 'el máximo, {0} ({1}\u00a0m)', zero: 'Esos días no ha crecido en:', fora: 'fuera de la media', altres: 'Las otras {0} estaciones', dia: 'día', dies: 'días',
      durada: 'del mediodía del {0} al del {1}', fort: 'El día que más creció: del mediodía del {0} al del {1}, +{2}\u00a0cm de media en las estaciones altas.', curs: 'Aún puede crecer: hay lecturas hasta el {0}.',
      mapa: 'Espesor ganado, estimado', escala: 'Escala de colores del espesor ganado, en centímetros', alt: 'Mapa estimado del espesor ganado en la nevada {0}. Las medidas de cada estación están en la lista.',
      cercles: 'Los círculos son lo que ha medido cada estación, en cm. Si el mapa y una estación no coinciden, vale la estación.', cVent: 'Borde discontinuo: cresta ventosa, que el mapa no usa.', cZero: 'Círculo pequeño: no ha crecido.',
      curt: 'Atención con las nevadas grandes: el mapa se queda corto. En las de los inviernos de {2}, donde una estación ganó 30\u00a0cm o más ({0} de media), el mapa hecho sin ella ponía {1}.',
      llista: 'Medido en las estaciones', abans: 'de {0} a {1}\u00a0cm', vent: 'cresta ventosa', gruix: 'Mira el espesor total del {0} en el mapa',
      com: 'Cómo se hace', com1: 'Hay nevada cuando al menos {0} estaciones del Meteocat ganan {1}\u00a0cm o más en días seguidos, o con un solo día de pausa. Un día cuenta si al menos 2 estaciones de 1.600\u00a0m o más, sin las crestas ventosas, ganan {1}\u00a0cm de un mediodía al siguiente; se miran de noviembre a mayo. El espesor ganado es el mayor que ha habido a mediodía durante la nevada, menos el del mediodía anterior. No es toda la nieve caída: la que se asienta o se funde mientras nieva no cuenta, y la que trae el viento, sí.',
      com2: 'El mapa reparte lo que han ganado las estaciones catalanas, andorranas y francesas según la altitud y la distancia, como la <a href="com-funciona.html#gruix-24h">nieve nueva en 24\u00a0h</a>. Probado ocultando, una por una, las estaciones catalanas y andorranas de 1.400\u00a0m o más en {0} nevadas de cinco inviernos (2021-22 a 2025-26): donde la medida era de 5\u00a0cm o más, el error es de {1}\u00a0cm; con la media de las otras estaciones sería de {2}. Solo se pinta a partir de 3\u00a0cm y de 1.000\u00a0m. En las crestas ventosas el viento se lleva la nieve: salen en la lista, pero no entran en el mapa.',
      com3: 'Las fechas pueden no coincidir con las de <a href="clima.html#grans-nevades">las grandes nevadas desde 2000</a>, que salen del satélite y no de las estaciones.',
      cap: 'Este invierno todavía no ha habido ninguna nevada de {0}\u00a0cm o más en {1} estaciones a la vez.', error: 'No se han podido cargar las nevadas.', beta: 'Estimación, no una medida. Mira cómo se calcula.' },
    en: { passats: 'Snowfalls in other winters, since 2021\u201122', triaH: 'Choose a winter', hivern: 'Winter {0} had {1} snowfalls. The one that raised the depth most at the high stations was {2}: +{3}\u00a0cm on average.',
      tria: 'Choose a snowfall', mitjana: 'on average at the {0} stations at 2,000\u00a0m or higher', mes: 'the most, {0} ({1}\u00a0m)', zero: 'No gain in those days at:', fora: 'not in the average', altres: 'The other {0} stations', dia: 'day', dies: 'days',
      durada: 'from midday on {0} to midday on {1}', fort: 'The day it grew most: midday on {0} to midday on {1}, +{2}\u00a0cm on average at the high stations.', curs: 'It may still grow: readings run up to {0}.',
      mapa: 'Depth gained, estimated', escala: 'Colour scale of the depth gained, in centimetres', alt: 'Estimated map of the depth gained in the snowfall of {0}. The measurements of each station are in the list.',
      cercles: 'The circles show what each station measured, in cm. Where the map and a station disagree, trust the station.', cVent: 'Dashed edge: windy ridge, not used in the map.', cZero: 'Small circle: no gain.',
      curt: 'Take care with big snowfalls: the map falls short. In those of winters {2}, where a station gained 30\u00a0cm or more ({0} on average), the map made without it showed {1}.',
      llista: 'Measured at the stations', abans: 'from {0} to {1}\u00a0cm', vent: 'windy ridge', gruix: 'See the total depth on {0} on the map',
      com: 'How it is made', com1: 'A snowfall is when at least {0} Meteocat stations gain {1}\u00a0cm or more on consecutive days, or with a single day’s pause. A day counts if at least 2 stations at 1,600\u00a0m or higher, leaving out the windy ridges, gain {1}\u00a0cm from one midday to the next; November to May is searched. The depth gained is the greatest midday depth during the snowfall minus the depth at midday before it. It is not all the snow that fell: snow that settles or melts while it is snowing is not counted, and snow carried in by the wind is.',
      com2: 'The map spreads what the Catalan, Andorran and French stations gained by altitude and distance, like the <a href="com-funciona.html#gruix-24h">24\u00a0h new snow</a>. Tested by hiding, one by one, the Catalan and Andorran stations at 1,400\u00a0m or higher in {0} snowfalls over five winters (2021-22 to 2025-26): where the measurement was 5\u00a0cm or more, the error is {1}\u00a0cm; using the average of the other stations it would be {2}. Only 3\u00a0cm or more, at 1,000\u00a0m or higher, is drawn. On windy ridges the wind strips the snow: they are in the list but not used in the map.',
      com3: 'Dates may differ from those of <a href="clima.html#grans-nevades">the major snowfalls since 2000</a>, which come from the satellite, not the stations.',
      cap: 'So far this winter there has been no snowfall of {0}\u00a0cm or more at {1} stations at once.', error: 'The snowfalls could not be loaded.', beta: 'An estimate, not a measurement. See how it is calculated.' }
  };
  var L = T[LANG] || T.ca, cos = document.getElementById('nv-cos'), PRIMER = 2021, ARA = 0, H = {};      // H: les temporades baixades
  function f(t) { for (var i = 1; i < arguments.length; i++) { t = t.split('{' + (i - 1) + '}').join(arguments[i]); } return t; }
  // En català, «de l'1», «a l'11», «l'11 d'abril» (mai «del 1»), com al butlletí
  function f1(t) { t = f.apply(null, arguments); return LANG === 'ca' ? t.replace(/\b(d?e|a)l (11?)(?=[ –])/g, function (m, p, n) { return (p === 'e' ? '' : p + ' ') + 'l\'' + n; }) : t; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function nf(x, d) { return Number(x).toLocaleString(LOC, { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0, useGrouping: 'always' }); }
  function cm(t) { return t.replace(/(\d) (cm|m)\b/g, '$1\u00a0$2'); }
  function mes(v) { return (v > 0 ? '+' : '') + nf(v); }
  function dt(iso) { return new Date(iso + 'T12:00:00Z'); }
  function data(iso, o) { return dt(iso).toLocaleDateString(LOC, Object.assign({ day: 'numeric', timeZone: 'UTC' }, o || { month: 'long' })); }
  function tram(a, b, o) { var F = new Intl.DateTimeFormat(LOC, Object.assign({ day: 'numeric', timeZone: 'UTC' }, o)); return F.formatRange ? F.formatRange(dt(a), dt(b)) : F.format(dt(a)) + ' – ' + F.format(dt(b)); }
  function nom(e) { return e.nom.replace(/^el /, LANG === 'ca' ? 'El ' : ''); }   // «el Port del Comte»: amb majúscula quan va sol
  // «a la Bonaigua», «al Lac Redon»: amb l'article, com la crònica (scripts/fitxes_gruix.py, A_LLOC)
  var ON = { ca: { Z1: 'a la Bonaigua', Z9: 'al Cadí Nord', VS: 'al Lac Redon' }, es: { Z1: 'en la Bonaigua' } }[LANG] || {};
  function a(e) { return ON[e.codi] || (LANG === 'es' ? 'en ' : LANG === 'en' ? 'at ' : /^el /.test(e.nom) ? 'al ' : 'a ') + e.nom.replace(/^el /, ''); }

  function mapa(e, D) {
    var punts = e.est.filter(function (s) { return s.x >= 1 && s.x <= 99; }).slice().reverse();   // la que més, a sobre de tot
    var grad = CLASSES.map(function (c, i) { return c[1] + ' ' + (100 * i / (CLASSES.length - 1)).toFixed(1) + '%'; }).join(',');
    return '<figure class="nv-mapa"><figcaption><b>' + L.mapa + '</b> <a class="beta" href="com-funciona.html#gruix-24h" title="' + esc(L.beta) + '">BETA</a></figcaption>' +
      '<div class="nv-marc" style="aspect-ratio:' + D.mida[0] + '/' + D.mida[1] + '"><div class="nv-capes"><img src="' + esc(e.mapa) + '" alt="' + esc(f(L.alt, tram(e.inici, e.fi, { month: 'long', year: 'numeric' }))) + '" decoding="async"><img class="nv-relleu" src="' + esc(D.relleu) + '" alt="" decoding="async"></div>' +
      '<div class="nv-punts" aria-hidden="true">' + punts.map(function (s) { return '<span style="left:' + s.x + '%;top:' + s.y + '%"' + ' class="' + (s.cm ? s.vent ? 'nv-vent' : '' : 'nv-zero') + '" data-t="' + esc(cm(nom(s) + ' · ' + nf(s.z) + '\u00a0m · ' + (s.cm ? mes(s.cm) : '0') + '\u00a0cm')) + '">' + (s.cm ? nf(s.cm) : '') + '</span>'; }).join('') + '</div></div>' +
      '<div class="nv-escala" role="img" aria-label="' + esc(L.escala) + '"><i style="background:linear-gradient(90deg,' + grad + ')"></i><div>' + CLASSES.map(function (c, i) { return '<span>' + c[0] + (i === CLASSES.length - 1 ? '+' : '') + '</span>'; }).join('') + '</div><b>cm</b></div>' +
      '<p class="peu">' + esc(L.cercles + (punts.some(function (s) { return s.vent && s.cm; }) ? ' ' + L.cVent : '') + (punts.some(function (s) { return !s.cm; }) ? ' ' + L.cZero : '')) +
        (e.est[0].cm >= 30 ? ' ' + esc(cm(f(L.curt, D.prova.mesura_30, D.prova.mapa_30, D.prova.hiverns.replace(' a ', { ca: ' al ', es: ' a ', en: ' to ' }[LANG] || ' al ')))) : '') + '</p>' +
      '<p class="peu"><a href="./#gruix=' + e.fi + '">' + esc(f1(L.gruix, data(e.fi))) + '</a></p></figure>';
  }
  function llista(e) {
    var max = Math.max(1, e.est[0].cm), zero = e.est.filter(function (s) { return !s.cm; }), amb = e.est.filter(function (s) { return s.cm; });
    var N = window.matchMedia('(min-width: 900px)').matches ? 9 : 6;      // les que caben al costat del mapa; la resta, plegades
    if (amb.length <= N + 1) { N = amb.length; }
    function files(v) {
      return '<ul>' + v.map(function (s) {
        return '<li><div><span class="nv-nom etiqueta"><b>' + esc(nom(s)) + '</b> <small>' + nf(s.z) + '\u00a0m' + (s.vent ? ' · ' + esc(L.vent) : '') + (e.altes && s.z < 2000 ? ' · ' + esc(L.fora) : '') + '</small></span><em>' + mes(s.cm) + '\u00a0cm</em></div><div>' +
          '<i aria-hidden="true"><b style="width:' + (100 * s.cm / max).toFixed(1) + '%"></b></i><small class="nv-de">' + esc(cm(f(L.abans, nf(s.abans), nf(s.max)))) + '</small></div></li>';
      }).join('') + '</ul>';
    }
    return '<div class="nv-est"><h4>' + esc(L.llista) + '</h4>' + files(amb.slice(0, N)) +
      (amb.length > N ? '<details class="nv-altres"><summary>' + esc(f(L.altres, amb.length - N)) + '</summary>' + files(amb.slice(N)) + '</details>' : '') + (zero.length ? '<p class="peu">' + esc(L.zero + ' ' + zero.map(nom).join(', ')) + '.</p>' : '') + '</div>';
  }
  function fitxa(lloc, D, id) {
    var e = D.nevades.filter(function (x) { return x.id === id; })[0], top = e.est[0], h = '';
    h += '<h3 class="nv-titol">' + esc(tram(e.inici, e.fi, { month: 'long', year: 'numeric' })) + '</h3>';
    h += '<div class="cr-film-xifres nv-xifres">' +
      (e.altes ? '<div class="etiqueta"><b>' + mes(e.altes.cm) + '\u00a0cm</b><span class="etiqueta">' + esc(cm(f(L.mitjana, e.altes.n))) + '</span></div>' : '') +
      '<div class="etiqueta"><b>' + mes(top.cm) + '\u00a0cm</b><span class="etiqueta">' + esc(cm(f(L.mes, a(top), nf(top.z)))) + '</span></div>' +
      '<div class="etiqueta"><b>' + e.dies + ' ' + (e.dies === 1 ? L.dia : L.dies) + '</b><span class="etiqueta">' + esc(f1(L.durada, data(e.inici, e.inici.slice(0, 7) === e.fi.slice(0, 7) && LANG !== 'en' ? {} : null), data(e.fi))) + '</span></div></div>';
    var t = [];
    if (e.mes && e.mes.cm > 0) { t.push(f1(L.fort, data(e.mes.dia0, e.mes.dia0.slice(0, 7) === e.mes.dia.slice(0, 7) ? {} : null), data(e.mes.dia), nf(e.mes.cm))); }
    if (e.en_curs) { t.push(f1(L.curs, data(D.fins))); }
    if (t.length) { h += '<p>' + esc(cm(t.join(' '))) + '</p>'; }
    h += '<div class="nv-graella">' + (e.mapa ? mapa(e, D) : '') + llista(e) + '</div>';
    lloc.querySelector('.nv-fitxa').innerHTML = h;
    var marc = lloc.querySelector('.nv-marc');
    if (marc) {
      // Amb el ratolí, en passar-hi per sobre (i el clic la deixa com és). Amb el dit, en tocar; tornar a tocar la mateixa estació l'amaga
      var abans = null;
      marc.addEventListener('pointerdown', function (ev) { abans = ev.pointerType === 'mouse' ? null : marc.querySelector('.nv-triat'); });
      marc.addEventListener('click', function (ev) { var s = puntDe(marc, ev); etiqueta(marc, s === abans ? null : s); });
      marc.addEventListener('pointermove', function (ev) { if (ev.pointerType !== 'mouse') { return; } var s = puntDe(marc, ev); if (s !== marc.querySelector('.nv-triat')) { etiqueta(marc, s); } });
      marc.addEventListener('pointerleave', function (ev) { if (ev.pointerType === 'mouse') { etiqueta(marc, null); } });
    }
    Array.prototype.forEach.call(lloc.querySelectorAll('[data-nv]'), function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-nv') === id ? 'true' : 'false'); });
  }
  // Tocar el mapa a prop d'una estació en diu el nom, l'altitud i el que ha guanyat (la llista ja ho porta tot: és només una ajuda visual)
  function puntDe(marc, ev) {
    var millor = null, d0 = 26;
    Array.prototype.forEach.call(marc.querySelectorAll('.nv-punts [data-t]'), function (s) {
      var r = s.getBoundingClientRect(), d = Math.hypot(ev.clientX - r.left - r.width / 2, ev.clientY - r.top - r.height / 2);
      if (d < d0) { d0 = d; millor = s; }
    });
    return millor;
  }
  function etiqueta(marc, s) {
    var vell = marc.querySelector('.nv-nom-punt'), triat = marc.querySelector('.nv-triat');
    if (triat) { triat.classList.remove('nv-triat'); }
    if (vell) { vell.remove(); }
    if (!s) { return; }
    var t = document.createElement('span'), x = parseFloat(s.style.left), y = parseFloat(s.style.top);
    s.classList.add('nv-triat');
    t.className = 'nv-nom-punt'; t.textContent = s.getAttribute('data-t');
    t.style.top = y + '%';
    if (y < 22) { t.classList.add('sota'); }
    marc.querySelector('.nv-punts').appendChild(t);
    // Centrada al punt, sense sortir mai del mapa (tampoc si es gira el mòbil)
    var w = t.offsetWidth;
    t.style.left = 'clamp(2px, ' + x + '% - ' + w / 2 + 'px, 100% - ' + (w + 2) + 'px)';
  }
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape') { Array.prototype.forEach.call(sec.querySelectorAll('.nv-marc'), function (m) { etiqueta(m, null); }); }
  });
  // En imprimir surten totes les estacions (els plecs de les altres seccions ja els obre comu.js)
  var oberts = [];
  window.addEventListener('beforeprint', function () { oberts = Array.prototype.filter.call(sec.querySelectorAll('.nv-altres:not([open])'), function (d) { d.open = true; return true; }); });
  window.addEventListener('afterprint', function () { oberts.forEach(function (d) { d.open = false; }); oberts = []; });
  function deHash() { var m = /^#nevada-(\d{4})-(\d\d)-(\d\d)$/.exec(location.hash); return m && { any: m[1] - (m[2] < 8 ? 1 : 0), id: m.slice(1).join('-') }; }
  function mitjana(e) { return e.altes ? e.altes.cm : e.est[0].cm; }
  function hi(D, id) { return D.nevades.some(function (e) { return e.id === id; }); }

  // La tria de nevades d'una temporada i la fitxa de la triada
  function tria(lloc, D, id) {
    var ara = D.temporada === ARA, N = ara ? D.nevades.slice().reverse() : D.nevades;      // aquest hivern, la més nova primer; els altres, per ordre
    lloc.innerHTML = '<div class="nv-tria" role="group" aria-label="' + esc(L.tria) + '">' + N.map(function (e) {
      return '<button type="button" data-nv="' + e.id + '"><b>' + esc(tram(e.inici, e.fi, { month: 'short' })) + '</b><span>' + mes(mitjana(e)) + '\u00a0cm</span></button>';
    }).join('') + '</div><div class="nv-fitxa"></div><p class="nv-diu nomes-lector" role="status"></p>';
    lloc.firstChild.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-nv]'); if (!b) { return; }
      fitxa(lloc, D, b.getAttribute('data-nv'));
      // Al lector de pantalla, només quina nevada és ara la de sota: la fitxa sencera són unes 300 paraules
      lloc.querySelector('.nv-diu').textContent = lloc.querySelector('.nv-titol').textContent + ': ' + Array.prototype.map.call(lloc.querySelector('.nv-xifres div').children, function (x) { return x.textContent; }).join(' ') + '.';
      adreca(lloc);
    });
    obre(lloc, D, id);
  }
  // L'adreça, la de la nevada que es veu
  function adreca(lloc) { var b = lloc.querySelector('[data-nv][aria-pressed="true"]'); if (b) { try { history.replaceState(history.state, '', '#nevada-' + b.getAttribute('data-nv')); } catch (e) {} } }
  function centra(tira) { var b = tira.querySelector('[aria-pressed="true"]'); if (b) { tira.scrollLeft = b.offsetLeft - tira.offsetLeft - 40; } }
  function obre(lloc, D, id) { fitxa(lloc, D, id); centra(lloc.firstChild); }
  // Porta la pantalla a un bloc. Mentre la pàgina s'acaba de carregar, el que hi ha a sobre canvia d'alçada: s'hi torna fins que s'està quiet,
  // tret que algú ja hagi mogut la pàgina
  var volta = 0;
  function ves(el) {
    var n = 0, meva = ++volta, prou = function () { volta++; };
    ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(function (t) { window.addEventListener(t, prou, { once: true, passive: true }); });
    (function pas() {
      if (meva !== volta || n++ > 12) { return; }
      el.scrollIntoView({ behavior: 'instant', block: 'start' });
      setTimeout(pas, 250);
    })();
  }
  function baixa(a) {
    return H[a] || (H[a] = fetch('dades/nevades/' + a + '.json').then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); }).catch(function (e) { delete H[a]; throw e; }));
  }
  function falla(lloc) { lloc.textContent = ''; if (window.avisError) { window.avisError(lloc, L.error); } else { lloc.textContent = L.error; } }

  // --- Hiverns passats ---
  var demanat = 0;
  function hivern(any, id) {
    var P = document.getElementById('nv-passats'), lloc = P.querySelector('.nv-hivern'), torn = ++demanat;
    Array.prototype.forEach.call(P.querySelectorAll('[data-any]'), function (b) { b.setAttribute('aria-pressed', +b.getAttribute('data-any') === any ? 'true' : 'false'); });
    lloc.setAttribute('aria-busy', 'true');
    return baixa(any).then(function (D) {
      if (torn !== demanat) { return; }      // mentrestant se n'ha triat un altre
      var g = D.nevades.reduce(function (a, b) { return mitjana(b) > mitjana(a) ? b : a; });
      lloc.innerHTML = '<p>' + esc(cm(f1(L.hivern, nomHivern(any), D.nevades.length, tram(g.inici, g.fi, { month: 'long' }), nf(mitjana(g))))) + '</p><div></div>';
      tria(lloc.lastChild, D, id && hi(D, id) ? id : g.id);
    }).catch(function () { if (torn === demanat) { falla(lloc); } }).then(function () { if (torn === demanat) { lloc.removeAttribute('aria-busy'); } });
  }
  function nomHivern(a) { return a + '\u2011' + String(a + 1).slice(2); }
  function passats() {
    var A = [];
    for (var a = ARA - 1; a >= PRIMER; a--) { A.push(a); }
    var P = document.createElement('details');
    P.className = 'plec plec-h3'; P.id = 'nv-passats';
    P.innerHTML = '<summary>' + esc(L.passats) + '</summary><div class="nv-cos-passats"><div class="nv-tria nv-hiverns" role="group" aria-label="' + esc(L.triaH) + '">' +
      A.map(function (a) { return '<button type="button" data-any="' + a + '" aria-pressed="false"><b>' + nomHivern(a) + '</b></button>'; }).join('') + '</div><div class="nv-hivern"></div></div>';
    P.querySelector('.nv-hiverns').addEventListener('click', function (ev) { var b = ev.target.closest('[data-any]'); if (b) { hivern(+b.getAttribute('data-any')).then(function () { if (b.getAttribute('aria-pressed') === 'true') { adreca(P.querySelector('.nv-hivern')); } }); } });
    P.addEventListener('toggle', function () { if (P.open && !demanat) { hivern(ARA - 1); } });
    return P;
  }
  // Obre la nevada de l'enllaç, si n'hi ha cap; torna si l'ha trobada
  function segueix() {
    var h = deHash(), P = document.getElementById('nv-passats');
    if (!h) { return; }
    if (h.any === ARA) { baixa(ARA).then(function (D) { if (hi(D, h.id)) { obre(cos.querySelector('.nv-ara'), D, h.id); ves(sec); } }).catch(function () {}); return; }
    if (h.any < PRIMER || h.any > ARA) { return; }
    var va = hivern(h.any, h.id);
    P.open = true;
    centra(P.querySelector('.nv-hiverns'));
    va.then(function () { ves(P); });
  }

  function pinta(d) {
    var P = d.prova, com = document.createElement('details'), ara = document.createElement('div');
    cos.style.minHeight = ''; cos.textContent = '';
    cos.setAttribute('translate', 'no');
    ara.className = 'nv-ara';
    cos.appendChild(ara);
    if (d.nevades.length) { tria(ara, d, d.nevades[d.nevades.length - 1].id); } else { ara.innerHTML = '<p>' + esc(cm(f(L.cap, d.min_cm, d.min_estacions))) + '</p>'; }
    cos.appendChild(passats());
    com.className = 'plec';
    com.innerHTML = '<summary>' + esc(L.com) + '</summary><p>' + cm(f(L.com1, d.min_estacions, d.min_cm)) + '</p><p>' + cm(f(L.com2, P.nevades, nf(P.error_5, 1), nf(P.error_5_mitjana, 1))) + '</p><p>' + L.com3 + ' ' + esc(window.credit.text('xema smn mf')) + '.</p>';
    cos.appendChild(com);
    segueix();
  }

  var engegat = false;
  function engega() {
    if (engegat) { return; }
    engegat = true;
    var avui = new Date();
    ARA = avui.getFullYear() - (avui.getMonth() < 10 ? 1 : 0);      // la temporada comença l'1 de novembre
    var css = new Promise(function (ok) { var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'fitxa-nevada.css?v=3'; l.onload = l.onerror = ok; document.head.appendChild(l); });
    Promise.all([baixa(ARA), css]).then(function (r) { pinta(r[0]); }).catch(function () {
      // Sense les d'aquest hivern, les dels altres (i els seus enllaços) encara es poden mirar
      var ara = document.createElement('div');
      cos.setAttribute('translate', 'no'); cos.style.minHeight = ''; cos.textContent = '';
      ara.className = 'nv-ara'; cos.appendChild(ara); falla(ara);
      cos.appendChild(passats());
      segueix();
    });
  }
  window.addEventListener('hashchange', function () { if (document.getElementById('nv-passats')) { segueix(); } else if (deHash()) { engega(); } });
  if (/^#nevada-/.test(location.hash) || !('IntersectionObserver' in window)) { engega(); return; }
  var io = new IntersectionObserver(function (en) { if (en.some(function (x) { return x.isIntersecting; })) { io.disconnect(); engega(); } }, { rootMargin: '900px 0px' });
  io.observe(sec);
})();
