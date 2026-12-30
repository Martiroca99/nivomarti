// «Les grans nevades des del 2000»: catàleg de nevades i fusions ràpides (dades/episodis.json, scripts/episodis.py).
// MODIS com a context des del 2000; Sentinel-2 com a confirmació a 20 m des del 2017. Es carrega tard, quan el bloc
// és a prop de la pantalla. Els textos són en ca/es/en aquí mateix i van amb translate="no".
// És a Clima i tendències (abans, a la Crònica) i segueix la zona triada a dalt de la pàgina. Estils: grans-nevades.css.
(function () {
  'use strict';
  var sec = document.getElementById('grans-nevades');
  if (!sec) { return; }
  var LANG = (document.documentElement.lang || 'ca').slice(0, 2);
  var LOC = { ca: 'ca-ES', es: 'es-ES', en: 'en-GB' }[LANG] || 'ca-ES';
  var ZN = ['Aran - Franja Nord de la Pallaresa', 'Ribagorçana - Vall Fosca', 'Pallaresa', 'Prepirineu', 'Perafita - Puigpedrós', 'Vessant Nord del Cadí - Moixeró', 'Ter - Freser'];   // d'oest a est
  var ZC = {
    ca: ['Aran', 'Ribagorçana', 'Pallaresa', 'Prepirineu', 'Perafita', 'Cadí-Moixeró', 'Ter-Freser'],
    es: ['Arán', 'Ribagorçana', 'Pallaresa', 'Prepirineo', 'Perafita', 'Cadí-Moixeró', 'Ter-Freser'],
    en: ['Aran', 'Ribagorçana', 'Pallaresa', 'Pre-Pyrenees', 'Perafita', 'Cadí-Moixeró', 'Ter-Freser']
  };
  var MES = {
    ca: ['oct.', 'nov.', 'des.', 'gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.'],
    es: ['oct.', 'nov.', 'dic.', 'ene.', 'feb.', 'mar.', 'abr.', 'may.', 'jun.', 'jul.'],
    en: ['Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul']
  };
  // «atlantica» i «mediterrania» són els noms interns de dades/episodis.json. A la pantalla es diu on ha quedat la neu, que és
  // el que es mesura, i no la situació sinòptica, que no es mira.
  var T = {
    ca: { atlantica: 'Per l\'oest', mediterrania: 'Per l\'est', general: 'General', local: 'Local', fusio: 'Fusió ràpida',
      atlantica_l: 'sobretot a l\'oest ({0})', mediterrania_l: 'sobretot a l\'est ({0})', i: ' i ',
      general_l: 'a gairebé tot el Pirineu', local_l: 'només a unes quantes zones',
      nevada: 'Nevada', fus: 'Fusió ràpida', guany: '+{0}\u00a0km² de terreny nevat (de {1} a {2}\u00a0km²)', perdua: '−{0}\u00a0km² de neu (de {1} a {2}\u00a0km²)',
      rang1n: 'La nevada més extensa des del 2000', rangn: 'La {0} nevada més extensa des del 2000', rang1f: 'La fusió ràpida més extensa des del 2000', rangf: 'La {0} fusió ràpida més extensa des del 2000',
      de: 'de {0}', temp: '{0} de la temporada {1}', temp1: 'la més extensa de la temporada {0}', entrada: 'On ha quedat la neu: {0}.', zones: 'Zones on ha canviat més que el soroll: {0}.',
      zb: '% de cada zona que ha quedat blanc, d\'oest a est', zbf: '% de cada zona que s\'ha quedat sense neu, d\'oest a est',
      era: 'Neu caiguda segons ERA5-Land: {0}\u00a0mm d\'aigua de mitjana a tota l\'àrea', fusmm: 'Fusió segons ERA5-Land: {0}\u00a0mm d\'aigua', iso: 'isoterma de 0\u00a0°C (XEMA) cap als {0}\u00a0m', isomax: 'isoterma de 0\u00a0°C (XEMA) fins als {0}\u00a0m',
      dos: 'MODIS i VIIRS', obs: 'MODIS: dia clar del {0} comparat amb el del {1}.', s2si: 'Confirmada per Sentinel-2 a 20\u00a0m: {0}\u00a0km² entre el {1} i el {2}.', s2no: 'Sentinel-2 no ho confirma ({0}\u00a0km² entre el {1} i el {2}): pot ser soroll de MODIS o neu que s\'ha fos de seguida.',
      s2na: 'Sense imatges Sentinel-2 clares prou a prop per comprovar-ho.', s2pre: 'Abans del 2017 no hi ha Sentinel-2: només MODIS.', tanca: 'Tanca la fitxa',
      tit: 'Des del 2000, MODIS ha vist {0} grans nevades i {1} fusions ràpides al Pirineu català. La més gran: {2}, +{3}\u00a0km². {4}', ultima: 'L\'última: {0} ({1}).', ultimano: 'L\'última: {0} ({1}); Sentinel-2 no la confirma.',
      error: 'No s\'ha pogut carregar el catàleg de nevades.', tots: 'Tot el Pirineu català', tipus: 'Tipus d\'episodi', curs: '{0} (en curs)',
      val: 'Validació amb les estacions de neu de la XEMA (≥\u00a0{0}\u00a0m, {1}–{2}): el {3}\u00a0% de les {4} nevades del catàleg van deixar ≥\u00a0{5}\u00a0cm de neu nova en alguna estació de les zones afectades; en 3 dies qualssevol sense episodi, això passa el {6}\u00a0% de les vegades. A l\'inrevés, el catàleg recull el {7}\u00a0% de les nevades de ≥\u00a0{8}\u00a0cm de les estacions: les que cauen sobre neu vella no fan créixer la superfície nevada i no hi surten. Per això és BETA.',
      regpeu: 'Des del 2000, el {2}\u00a0% dels km² guanyats són de nevades generals; el {0}\u00a0%, de nevades per l\'oest; el {1}\u00a0%, per l\'est, i el {3}\u00a0%, locals.',
      graf: 'Per temporada i data: {0} grans nevades i {1} fusions ràpides (MODIS, km²). Les més grans: {2}.', y: 'Temporada', pct: '% dels km² guanyats' },
    es: { atlantica: 'Por el oeste', mediterrania: 'Por el este', general: 'General', local: 'Local', fusio: 'Fusión rápida',
      atlantica_l: 'sobre todo en el oeste ({0})', mediterrania_l: 'sobre todo en el este ({0})', i: ' y ',
      general_l: 'en casi todo el Pirineo', local_l: 'solo en algunas zonas',
      nevada: 'Nevada', fus: 'Fusión rápida', guany: '+{0}\u00a0km² de terreno nevado (de {1} a {2}\u00a0km²)', perdua: '−{0}\u00a0km² de nieve (de {1} a {2}\u00a0km²)',
      rang1n: 'La nevada más extensa desde 2000', rangn: 'La {0} nevada más extensa desde 2000', rang1f: 'La fusión rápida más extensa desde 2000', rangf: 'La {0} fusión rápida más extensa desde 2000',
      de: 'de {0}', temp: '{0} de la temporada {1}', temp1: 'la más extensa de la temporada {0}', entrada: 'Dónde ha quedado la nieve: {0}.', zones: 'Zonas donde ha cambiado más que el ruido: {0}.',
      zb: '% de cada zona que ha quedado blanco, de oeste a este', zbf: '% de cada zona que se ha quedado sin nieve, de oeste a este',
      era: 'Nieve caída según ERA5-Land: {0}\u00a0mm de agua de media en toda el área', fusmm: 'Fusión según ERA5-Land: {0}\u00a0mm de agua', iso: 'isoterma de 0\u00a0°C (XEMA) hacia los {0}\u00a0m', isomax: 'isoterma de 0\u00a0°C (XEMA) hasta los {0}\u00a0m',
      dos: 'MODIS y VIIRS', obs: 'MODIS: día despejado del {0} comparado con el del {1}.', s2si: 'Confirmada por Sentinel-2 a 20\u00a0m: {0}\u00a0km² entre el {1} y el {2}.', s2no: 'Sentinel-2 no lo confirma ({0}\u00a0km² entre el {1} y el {2}): puede ser ruido de MODIS o nieve que se ha fundido enseguida.',
      s2na: 'Sin imágenes Sentinel-2 despejadas lo bastante cerca para comprobarlo.', s2pre: 'Antes de 2017 no hay Sentinel-2: solo MODIS.', tanca: 'Cierra la ficha',
      tit: 'Desde 2000, MODIS ha visto {0} grandes nevadas y {1} fusiones rápidas en el Pirineo catalán. La mayor: {2}, +{3}\u00a0km². {4}', ultima: 'La última: {0} ({1}).', ultimano: 'La última: {0} ({1}); Sentinel-2 no la confirma.',
      error: 'No se ha podido cargar el catálogo de nevadas.', tots: 'Todo el Pirineo catalán', tipus: 'Tipo de episodio', curs: '{0} (en curso)',
      val: 'Validación con las estaciones de nieve de la XEMA (≥\u00a0{0}\u00a0m, {1}–{2}): el {3}\u00a0% de las {4} nevadas del catálogo dejaron ≥\u00a0{5}\u00a0cm de nieve nueva en alguna estación de las zonas afectadas; en 3 días cualesquiera sin episodio, eso ocurre el {6}\u00a0% de las veces. A la inversa, el catálogo recoge el {7}\u00a0% de las nevadas de ≥\u00a0{8}\u00a0cm de las estaciones: las que caen sobre nieve vieja no hacen crecer la superficie nevada y no salen. Por eso es BETA.',
      regpeu: 'Desde 2000, el {2}\u00a0% de los km² ganados son de nevadas generales; el {0}\u00a0%, de nevadas por el oeste; el {1}\u00a0%, por el este, y el {3}\u00a0%, locales.',
      graf: 'Por temporada y fecha: {0} grandes nevadas y {1} fusiones rápidas (MODIS, km²). Las mayores: {2}.', y: 'Temporada', pct: '% de los km² ganados' },
    en: { atlantica: 'In the west', mediterrania: 'In the east', general: 'Widespread', local: 'Local', fusio: 'Rapid melt',
      atlantica_l: 'mostly in the west ({0})', mediterrania_l: 'mostly in the east ({0})', i: ' and ',
      general_l: 'across almost all the Pyrenees', local_l: 'only in a few zones',
      nevada: 'Snowfall', fus: 'Rapid melt', guany: '+{0}\u00a0km² of snow-covered ground (from {1} to {2}\u00a0km²)', perdua: '−{0}\u00a0km² of snow (from {1} to {2}\u00a0km²)',
      rang1n: 'The most extensive snowfall since 2000', rangn: 'The {0} most extensive snowfall since 2000', rang1f: 'The most extensive rapid melt since 2000', rangf: 'The {0} most extensive rapid melt since 2000',
      de: 'of {0}', temp: '{0} of the {1} season', temp1: 'the most extensive of the {0} season', entrada: 'Where the snow lay: {0}.', zones: 'Zones that changed more than the noise: {0}.',
      zb: '% of each zone that turned white, west to east', zbf: '% of each zone that lost its snow, west to east',
      era: 'Snowfall according to ERA5-Land: {0}\u00a0mm of water on average over the whole area', fusmm: 'Melt according to ERA5-Land: {0}\u00a0mm of water', iso: '0\u00a0°C isotherm (XEMA) around {0}\u00a0m', isomax: '0\u00a0°C isotherm (XEMA) up to {0}\u00a0m',
      dos: 'MODIS and VIIRS', obs: 'MODIS: clear day of {0} compared with {1}.', s2si: 'Confirmed by Sentinel-2 at 20\u00a0m: {0}\u00a0km² between {1} and {2}.', s2no: 'Sentinel-2 does not confirm it ({0}\u00a0km² between {1} and {2}): it may be MODIS noise or snow that melted straight away.',
      s2na: 'No clear Sentinel-2 images close enough to check it.', s2pre: 'Before 2017 there is no Sentinel-2: MODIS only.', tanca: 'Close the card',
      tit: 'Since 2000, MODIS has seen {0} major snowfalls and {1} rapid melts in the Catalan Pyrenees. The largest: {2}, +{3}\u00a0km². {4}', ultima: 'The latest: {0} ({1}).', ultimano: 'The latest: {0} ({1}); Sentinel-2 does not confirm it.',
      error: 'The snowfall catalogue could not be loaded.', tots: 'All the Catalan Pyrenees', tipus: 'Type of episode', curs: '{0} (in progress)',
      val: 'Validation with the XEMA snow stations (≥\u00a0{0}\u00a0m, {1}–{2}): {3}\u00a0% of the {4} snowfalls in the catalogue brought ≥\u00a0{5}\u00a0cm of new snow to at least one station in the affected zones; in random 3-day periods without an episode, this happens {6}\u00a0% of the time. The other way round, the catalogue picks up {7}\u00a0% of the station snowfalls of ≥\u00a0{8}\u00a0cm: those falling on old snow do not make the snow-covered area grow and do not appear. That is why it is BETA.',
      regpeu: 'Since 2000, {2}\u00a0% of the km² gained came from widespread snowfalls, {0}\u00a0% from snowfalls in the west, {1}\u00a0% in the east and {3}\u00a0% local.',
      graf: 'By season and date: {0} major snowfalls and {1} rapid melts (MODIS, km²). The largest: {2}.', y: 'Season', pct: '% of km² gained' }
  };
  var L = T[LANG] || T.ca;
  var CLASSES = ['atlantica', 'mediterrania', 'general', 'local', 'fusio'];
  // Colors que també es distingeixen amb daltonisme: ho comprova .github/scripts/prova_colors.py
  var COL = { atlantica: ['#1f6feb', '#5aa2ff'], mediterrania: ['#089b81', '#1fd6a8'], general: ['#3529e0', '#6468d6'], local: ['#89a5d2', '#b5c1e3'], fusio: ['#d5710b', '#f3bd16'] };
  function $(id) { return document.getElementById(id); }
  function f() { var a = arguments, t = a[0]; for (var i = 1; i < a.length; i++) { t = t.split('{' + (i - 1) + '}').join(a[i]); } return window.elsDies ? window.elsDies(t) : t; }   // «de l'1 de gener», no «del 1» (comu.js)
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fosc() { var t = document.documentElement.getAttribute('data-tema'); return t ? t === 'fosc' : window.matchMedia('(prefers-color-scheme: dark)').matches; }
  function col(c) { return COL[c][fosc() ? 1 : 0]; }
  // Text del botó encès: blanc sobre el blau del tema clar i sobre el lila; sobre els altres colors no es llegia (menys de 4,5:1)
  function colText(c) { return c === 'general' || (c === 'atlantica' && !fosc()) ? '#fff' : '#0b1a33'; }
  function nf(x, d) { return Number(x).toLocaleString(LOC, { maximumFractionDigits: d || 0, minimumFractionDigits: d || 0 }); }
  function dt(iso) { var p = iso.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])); }
  // «de l'11 de des.» i «l'1 de febr.»: davant de l'1 i de l'11, l'article s'apostrofa (només en català)
  function apostrofa(t) { return LANG !== 'ca' ? t : t.replace(/(^|\s)(d?el) (11?) (?=de )/g, function (m, e, a, d) { return e + (a === 'del' ? 'de l\'' : 'l\'') + d + ' '; }); }
  function dia(iso, any) { return dt(iso).toLocaleDateString(LOC, any ? { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' } : { day: 'numeric', month: 'short', timeZone: 'UTC' }); }
  function rang(n) {
    if (LANG === 'en') { return n + (n % 100 > 10 && n % 100 < 14 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'); }
    return LANG === 'es' ? n + '.ª' : n + 'a';
  }
  // «27–31 d'octubre de 2018»
  function interval(a, b) {
    var o = { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' };
    if (a === b) { return dia(a, true); }
    try { var df = new Intl.DateTimeFormat(LOC, o); if (df.formatRange) { return df.formatRange(dt(a), dt(b)); } } catch (e) {}
    return dia(a, true) + ' – ' + dia(b, true);
  }
  function nomTemp(a) { return a + '-' + String((a + 1) % 100).padStart(2, '0'); }
  function classe(e) { return e.tipus === 'fusio' ? 'fusio' : e.classe; }
  function x(e) { return Math.round((dt(e.inici) - Date.UTC(e.temporada, 9, 1)) / 864e5); }

  var D = null, graf = null, reg = null, actiu = {}, zona = '', triat = null;
  CLASSES.forEach(function (c) { actiu[c] = true; });

  function visibles() {
    return D.episodis.filter(function (e) { return actiu[classe(e)] && (!zona || e.zones.indexOf(zona) >= 0); });
  }

  function xips() {
    var el = $('gn-xips');
    el.setAttribute('aria-label', L.tipus);
    el.innerHTML = CLASSES.map(function (c) {
      return '<button type="button" class="xip" data-c="' + c + '" aria-pressed="true" style="--c:' + col(c) + ';--ct:' + colText(c) + '">' + esc(L[c]) + '</button>';
    }).join('');
    el.setAttribute('translate', 'no');
    el.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-c]'); if (!b) { return; }
      var c = b.getAttribute('data-c');
      actiu[c] = !actiu[c];
      if (!CLASSES.some(function (k) { return actiu[k]; })) { CLASSES.forEach(function (k) { actiu[k] = k === c; }); }   // mai tot apagat
      Array.prototype.forEach.call(el.querySelectorAll('[data-c]'), function (x) { x.setAttribute('aria-pressed', actiu[x.getAttribute('data-c')] ? 'true' : 'false'); });
      pinta();
    });
    // La zona es tria a dalt de tot, per a tota la pàgina: el bloc la segueix, com l'atles
    var global = $('c-zona');
    if (global) {
      var segueix = function () { zona = ZN.indexOf(global.value) >= 0 ? global.value : ''; };
      segueix();
      global.addEventListener('change', function () { segueix(); pinta(); });
    }
  }

  function radi(km2) {
    var ample = (graf && graf.width) || sec.clientWidth || 360, k = ample < 520 ? 0.75 : 1;
    return k * (2.2 + 11 * Math.sqrt(km2 / D.max));
  }

  function dades() {
    var v = visibles();
    return CLASSES.map(function (c) {
      var pts = v.filter(function (e) { return classe(e) === c; }).map(function (e) {
        return { x: x(e), y: e.temporada + (e.tipus === 'fusio' ? -0.22 : 0.18), r: radi(e.km2), e: e };
      });
      var cc = col(c);
      return { label: L[c], data: pts, backgroundColor: cc + 'b3', borderColor: pts.map(function (p) { return p.e === triat ? (fosc() ? '#fff' : '#111') : cc; }),
        borderWidth: pts.map(function (p) { return p.e === triat ? 2.5 : p.e.rang <= 10 ? 1.6 : 0.8; }), hoverBorderWidth: 2 };
    });
  }

  function pinta() {
    if (!graf) { return; }
    graf.data.datasets = dades();
    graf.update('none');
    descriu();
  }
  function descriu() {
    // Alternativa en text per al lector de pantalla: quants episodis es veuen (amb els filtres) i els cinc més grans
    var v = visibles(), nev = v.filter(function (e) { return e.tipus === 'nevada'; }).length;
    var tops = v.slice().sort(function (a, b) { return b.km2 - a.km2; }).slice(0, 5).map(function (e) { return interval(e.inici, e.fi) + ' (' + (e.tipus === 'fusio' ? '−' : '+') + nf(e.km2) + '\u00a0km²)'; });
    $('gn-graf').setAttribute('role', 'img');
    $('gn-graf').setAttribute('aria-label', f(L.graf, nf(nev), nf(v.length - nev), tops.join('; ')));
  }

  // Mesos a l'eix: 1 d'octubre = 0 (any no de traspàs)
  var MES_X = [0, 31, 61, 92, 123, 151, 182, 212, 243, 273];

  function grafic() {
    var fs = fosc(), tc = fs ? '#9aabc2' : '#5b6475', gr = fs ? 'rgba(154,171,194,.15)' : 'rgba(91,100,117,.12)';
    var a0 = D.anys[0], a1 = D.anys[D.anys.length - 1];
    if (graf) { graf.destroy(); }
    graf = new Chart($('gn-graf'), {
      type: 'bubble',
      data: { datasets: dades() },
      options: {
        maintainAspectRatio: false, animation: false,
        layout: { padding: { top: 4, right: 8 } },
        plugins: { legend: { display: false },
          tooltip: { callbacks: {
            title: function (it) { var e = it[0].raw.e; return (e.tipus === 'fusio' ? L.fus : L.nevada) + ' · ' + interval(e.inici, e.fi); },
            label: function (it) { var e = it.raw.e; return (e.tipus === 'fusio' ? '−' : '+') + nf(e.km2) + '\u00a0km²' + (e.classe ? ' · ' + L[e.classe] : '') + ' · ' + (e.rang === 1 ? '1' : rang(e.rang)) + ' / ' + (e.tipus === 'fusio' ? D.n.fusions : D.n.nevades); }
          } } },
        onClick: function (ev, el) {
          // Amb el dit costa encertar els punts petits (n'hi ha de 10 px): si no se n'ha tocat cap, val el més proper a menys de 14 px de la vora
          if (!el || !el.length) {
            el = graf.getElementsAtEventForMode(ev.native || ev, 'nearest', { intersect: false }, false)
              .filter(function (q) { return Math.hypot(q.element.x - ev.x, q.element.y - ev.y) <= q.element.options.radius + 14; });
          }
          if (el.length) { var p = graf.data.datasets[el[0].datasetIndex].data[el[0].index]; fitxa(p.e, true); }
        },
        onHover: function (ev, el) { ev.native && (ev.native.target.style.cursor = el && el.length ? 'pointer' : ''); },
        scales: {
          x: { type: 'linear', min: 0, max: 273, grid: { color: gr }, ticks: { color: tc, autoSkip: false, maxRotation: 0, callback: function (v) { var i = MES_X.indexOf(v); return i >= 0 ? MES[LANG][i] : ''; } },
               afterBuildTicks: function (ax) { var w = ax.chart.width || 400; ax.ticks = MES_X.filter(function (v, i) { return w > 520 || i % 2 === 0; }).map(function (v) { return { value: v }; }); } },
          y: { type: 'linear', min: a0 - 0.6, max: a1 + 0.6, reverse: true, grid: { color: gr },
               title: { display: false, text: L.y },
               ticks: { color: tc, autoSkip: false, font: { size: 11 }, callback: function (v) { return Number.isInteger(v) && v >= a0 && v <= a1 ? nomTemp(v) : ''; } },
               afterBuildTicks: function (ax) { var t = []; for (var a = a0; a <= a1; a++) { t.push({ value: a }); } ax.ticks = t; } }
        }
      }
    });
    descriu();
  }

  function grafRegim() {
    var fs = fosc(), tc = fs ? '#9aabc2' : '#5b6475', gr = fs ? 'rgba(154,171,194,.15)' : 'rgba(91,100,117,.12)';
    var anys = D.anys, ts = D.temporades, estret = (sec.clientWidth || 400) < 600;
    if (reg) { reg.destroy(); }
    reg = new Chart($('gn-reg'), {
      type: 'bar',
      data: {
        labels: anys.map(function (a) { var t = ts[a], n = estret ? nomTemp(a).slice(2) : nomTemp(a); return t && !t.completa ? f(L.curs, n) : n; }),
        datasets: ['atlantica', 'mediterrania', 'general', 'local'].map(function (c) {
          return { label: L[c], data: anys.map(function (a) { var p = (ts[a] || {}).pct_km2 || {}; return p[c] == null ? null : p[c]; }), backgroundColor: col(c), borderWidth: 0, stack: 'r' };
        })
      },
      options: {
        maintainAspectRatio: false, animation: false,
        plugins: { legend: { display: true, position: 'bottom', labels: { color: tc, boxWidth: 12, boxHeight: 12 } },
          tooltip: { callbacks: { label: function (it) { return it.dataset.label + ': ' + nf(it.raw) + '\u00a0%'; } } } },
        scales: { x: { stacked: true, grid: { display: false }, ticks: { color: tc, font: { size: 11 }, maxRotation: 90, minRotation: 60, autoSkip: false,
                    // al mòbil, 27 temporades d'11 px se sobreposarien: una sí i una no, comptant des de l'última. «(en curs)» allargava tot l'eix: surt en tocar la barra
                    callback: function (v, i, t) { return estret && (t.length - 1 - i) % 2 ? '' : this.getLabelForValue(v).split(' ')[0]; } } },
                  y: { stacked: true, min: 0, max: 100, grid: { color: gr }, title: { display: !estret, text: L.pct, color: tc }, ticks: { color: tc, callback: function (v) { return v + '\u00a0%'; } } } }
      }
    });
    $('gn-graf').setAttribute('translate', 'no'); $('gn-reg').setAttribute('translate', 'no');
    // Conclusió, damunt del gràfic: el total de totes les temporades
    var tot = { atlantica: 0, mediterrania: 0, general: 0, local: 0 }, s = 0;
    D.episodis.forEach(function (e) { if (e.tipus === 'nevada') { tot[e.classe] += e.km2; s += e.km2; } });
    if (s) {
      var p = $('gn-reg-peu');
      p.textContent = f(L.regpeu, nf(100 * tot.atlantica / s), nf(100 * tot.mediterrania / s), nf(100 * tot.general / s), nf(100 * tot.local / s));
      p.setAttribute('translate', 'no');
    }
    $('gn-reg-peu').classList.remove('gn-espera');
  }

  function htmlFitxa(e, n) {
    var nev = e.tipus === 'nevada';
    var r = e.rang === 1 ? (nev ? L.rang1n : L.rang1f) : f(nev ? L.rangn : L.rangf, rang(e.rang));
    var rt = e.rang_temporada === 1 ? f(L.temp1, nomTemp(e.temporada)) : f(L.temp, rang(e.rang_temporada), nomTemp(e.temporada));
    var zs = ZN.map(function (z, i) { var v = (e.zones_pct || {})[z]; return { n: ZC[LANG][i] || ZC.ca[i], v: v == null ? 0 : (nev ? v : -v) }; });
    var mx = Math.max.apply(null, zs.map(function (z) { return z.v; }).concat([1]));
    var afect = ZN.map(function (z, i) { return e.zones.indexOf(z) >= 0 ? (ZC[LANG][i] || ZC.ca[i]) : null; }).filter(Boolean);
    // A l'oest o a l'est, només les zones que han guanyat neu de debò: una nevada «per l'oest» pot no haver passat de l'Aran
    var costat = ({ atlantica: [0, 1], mediterrania: [6, 4] }[e.classe] || []).filter(function (i) { return e.zones.indexOf(ZN[i]) >= 0; }).map(function (i) { return ZC[LANG][i] || ZC.ca[i]; }).join(L.i);
    var meteo = [];
    if (nev && e.neu_mm != null) { meteo.push(f(L.era, nf(e.neu_mm, 1))); }
    if (!nev && e.fusio_mm != null) { meteo.push(f(L.fusmm, nf(e.fusio_mm, 1))); }
    if (e.isoterma) { meteo.push(f(nev ? L.iso : L.isomax, nf(e.isoterma))); }
    var s2 = e.confirmat === 'sí' ? f(L.s2si, (e.s2_km2 > 0 ? '+' : '−') + nf(Math.abs(e.s2_km2)), dia(e.s2_abans), dia(e.s2_despres))
      : e.confirmat === 'no' ? f(L.s2no, (e.s2_km2 > 0 ? '+' : e.s2_km2 < 0 ? '−' : '') + nf(Math.abs(e.s2_km2)), dia(e.s2_abans), dia(e.s2_despres))
      : e.despres < '2017-11-07' ? L.s2pre : L.s2na;
    return '<button type="button" class="gn-x" aria-label="' + esc(L.tanca) + '">×</button>' +
      '<h4>' + esc((nev ? L.nevada : L.fus) + ' · ' + interval(e.inici, e.fi)) + '</h4>' +
      '<p><b>' + esc(f(nev ? L.guany : L.perdua, nf(e.km2), nf(e.km2_abans), nf(e.km2_despres))) + '</b></p>' +
      '<p class="gn-rang">' + esc(r) + ' (' + esc(nf(e.rang)) + '/' + esc(nf(n)) + ') · ' + esc(rt) + '</p>' +
      (nev ? '<p>' + esc(f(L.entrada, f(L[e.classe + '_l'], costat))) + '</p>' : '') +
      '<p class="gn-s2">' + esc(nev ? L.zb : L.zbf) + '</p>' +
      '<div class="gn-zb">' + zs.map(function (z) {
        return '<span>' + esc(z.n) + '</span><i><b style="width:' + Math.max(0, 100 * z.v / mx).toFixed(1) + '%"></b></i><em>' + esc(nf(Math.max(0, z.v), z.v < 10 ? 1 : 0)) + '\u00a0%</em>';
      }).join('') + '</div>' +
      (afect.length ? '<p class="gn-s2">' + esc(f(L.zones, afect.join(', '))) + '</p>' : '') +
      (meteo.length ? '<p class="gn-s2">' + esc(meteo.join(' · ')) + '.</p>' : '') +
      // Des del 2026-27 la sèrie és la corregida amb VIIRS (scripts/episodis.py, CORREGIDA_DES)
      '<p class="gn-s2">' + esc(apostrofa(f(L.obs, dia(e.abans), dia(e.despres)) + ' ' + s2).replace(/\.\./g, '.').replace(/MODIS/g, e.temporada >= 2026 ? L.dos : 'MODIS')) + '</p>';
  }
  function fitxa(e, desplaca) {
    triat = e;
    var el = $('gn-fitxa');
    el.style.setProperty('--c', col(classe(e)));
    el.innerHTML = htmlFitxa(e, e.tipus === 'nevada' ? D.n.nevades : D.n.fusions);
    el.setAttribute('translate', 'no');
    el.hidden = false; el.classList.remove('gn-espera');
    el.querySelector('.gn-x').addEventListener('click', function () {
      el.hidden = true; triat = null; pinta();
      $('gn-graf').tabIndex = -1; $('gn-graf').focus({ preventScroll: true });   // el botó premut desapareix: el focus torna al gràfic
    });
    pinta();
    if (desplaca && el.getBoundingClientRect().top > window.innerHeight - 80) { el.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
  }

  function titular() {
    var nv = D.episodis.filter(function (e) { return e.tipus === 'nevada'; });
    var top = nv.filter(function (e) { return e.rang === 1; })[0];
    var ult = D.episodis[D.episodis.length - 1];
    var p = $('gn-titular');
    p.textContent = f(L.tit, nf(D.n.nevades), nf(D.n.fusions), interval(top.inici, top.fi), nf(top.km2),
      f(ult.confirmat === 'no' ? L.ultimano : L.ultima, ((ult.tipus === 'fusio' ? L.fus : L.nevada) + ' ' + interval(ult.inici, ult.fi)).replace(/^(\S+) /, function (m) { return m.toLowerCase(); }), (ult.tipus === 'fusio' ? '−' : '+') + nf(ult.km2) + '\u00a0km²'));
    p.setAttribute('translate', 'no'); p.style.minHeight = '';
    var v = D.validacio, ne = v && v.nevades_estacions;
    if (v && v.nevades && ne) {
      var q = $('gn-validacio'), r5 = ne[v.gruix_cm + '_cm'] || {};
      q.textContent = f(L.val, nf(v.alt_min_m), v.periode[0].slice(0, 4), v.periode[1].slice(0, 4), nf(v.nevades.amb_neu_nova_pct), nf(v.nevades.n), v.gruix_cm, nf(v.atzar_3_dies.amb_neu_nova_pct), nf(r5.dins_episodi_pct), v.gruix_cm);
      q.setAttribute('translate', 'no');
    }
  }

  function engega() {
    // El titular passa de la presentació a la conclusió, que pot fer una ratlla més: se'n mesura l'alçada amb un text igual de llarg
    var tt = $('gn-titular'), abans = tt.innerHTML;
    tt.textContent = f(L.tit, 287, 77, interval('2026-02-14', '2026-02-20'), '2.222', f(L.ultimano, L.nevada.toLowerCase() + ' ' + interval('2026-12-05', '2026-12-11'), '+223\u00a0km²'));
    var alt = tt.offsetHeight;
    tt.innerHTML = abans; tt.style.minHeight = alt + 'px';
    fetch('dades/episodis.json').then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); }).then(function (d) {
      D = d;
      D.anys = Object.keys(d.temporades).map(Number).sort(function (a, b) { return a - b; });
      D.max = Math.max.apply(null, d.episodis.map(function (e) { return e.km2; }));
      var espera = function () {
        if (!window.Chart) { setTimeout(espera, 120); return; }
        // Cada peça en una tasca pròpia: juntes aturaven el desplaçament 0,7 s en un mòbil modest
        triat = d.episodis[d.episodis.length - 1];   // l'últim episodi, obert
        (window.perPassos ? window.perPassos() : function (l) { l.forEach(function (p) { p(); }); })(
          [function () { xipsColor(); titular(); fitxa(triat, false); }, grafic, grafRegim]);
        if (window.MutationObserver) {
          new MutationObserver(function () { if (graf) { xipsColor(); grafic(); grafRegim(); if (triat) { fitxa(triat, false); } } }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema'] });
        }
      };
      espera();
    }).catch(function () {
      $('gn-xips').innerHTML = $('gn-reg-peu').textContent = '';   // sense dades no hi ha res per filtrar ni cap conclusió
      $('gn-reg-peu').classList.remove('gn-espera'); $('gn-titular').style.minHeight = '';
      var el = $('gn-fitxa'); el.innerHTML = ''; el.hidden = false; el.classList.remove('gn-espera');
      if (window.avisError) { window.avisError(el, L.error); } else { el.textContent = L.error; }
    });
  }
  function xipsColor() { Array.prototype.forEach.call(document.querySelectorAll('#gn-xips [data-c]'), function (b) { var c = b.getAttribute('data-c'); b.style.setProperty('--c', col(c)); b.style.setProperty('--ct', colText(c)); }); }

  // Mentre no arriben les dades es guarda el lloc del que s'hi escriurà: si no, la fitxa de l'últim episodi empenyia tota la
  // resta de la pàgina avall. S'omple amb un episodi fictici INVISIBLE (visibility: hidden, tampoc no el llegeix cap lector de
  // pantalla), amb els mateixos textos: així l'alçada surt bé amb la lletra de cada aparell. Una alçada fixa fallava fins a 96 px
  function guardaLloc() {
    var el = $('gn-fitxa'), p = $('gn-reg-peu'), pct = {};
    ZN.forEach(function (z) { pct[z] = 8.8; });
    el.innerHTML = htmlFitxa({ tipus: 'nevada', classe: 'atlantica', temporada: 2026, inici: '2026-12-05', fi: '2026-12-11', abans: '2026-12-04', despres: '2026-12-11',
      km2: 223, km2_abans: 706, km2_despres: 929, zones: [ZN[0], ZN[2], ZN[5], ZN[3]], zones_pct: pct, neu_mm: 5.9, isoterma: 2230, confirmat: 'no', s2_abans: '2026-11-30', s2_despres: '2026-12-15', s2_km2: -353, rang: 175, rang_temporada: 2 }, 287);
    p.textContent = f(L.regpeu, 28, 18, 48, 6);
    [el, p].forEach(function (x) { x.classList.add('gn-espera'); x.setAttribute('translate', 'no'); });
    el.hidden = false;
    xips();
  }
  guardaLloc();
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (en) { if (en.some(function (x) { return x.isIntersecting; })) { io.disconnect(); engega(); } }, { rootMargin: '1500px 0px' });
    io.observe(sec);
  } else { engega(); }
})();
