/* Clima i tendències: MODIS (des del 2000), ERA5-Land i XEMA. Dades a dades/clima/. */
(function () {
  function dEl(a, d) { return window.elDia ? window.elDia(a, d) : a + ' ' + d; }      // «l'11 de gener», no «el 11» (comu.js)
  var ZONA_TOTA = "Tota l'àrea";
  var MESOS = ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'];
  // Colors que també es distingeixen amb daltonisme: ho comprova .github/scripts/prova_colors.py
  var ORIENT = [['N', '#4429e0'], ['E', '#3ea368'], ['S', '#e0292f'], ['O', '#e9850c']];
  function colorOr(o) { return o[0] === 'N' && fosc() ? '#784de6' : o[1]; }   // el lila fosc no es veu sobre el fons fosc
  var NOMS_BONS = { 'Ribagor�ana': 'Ribagorçana', 'Puigpedr�s': 'Puigpedrós', 'Cad�': 'Cadí', 'Moixer�': 'Moixeró' };
  var resum, esperaS2 = true, esperaAlta = true, serieS2 = null, actS2 = null, alta = null, temporades = {}, grafics = {}, orientActives = {}, metrica = 'dies_neu';
  var ordre = { col: 'dies_neu', desc: true }, desaTria = null;

  // ---------- utilitats
  function netejaNom(n) { if (n === "Tota l'àrea") { return 'Tot el Pirineu català'; } Object.keys(NOMS_BONS).forEach(function (k) { n = n.split(k).join(NOMS_BONS[k]); }); return n; }
  function fosc() { var t = document.documentElement.getAttribute('data-tema'); return t ? t === 'fosc' : window.matchMedia('(prefers-color-scheme: dark)').matches; }
  // Un formatador per a cada nombre de decimals (crear-lo a cada xifra costava desenes de ms al mòbil lent; mateix resultat)
  function num(x, d) { if (x == null || isNaN(x)) { return '–'; } d = d || 0; var f = (num.c || (num.c = {}))[d] || (num.c[d] = new Intl.NumberFormat('ca-ES', { maximumFractionDigits: d, minimumFractionDigits: d })); return f.format(Number(x)).replace('-', '−'); }
  function kmNeu(x) { return x > 0 && x < 1 ? '<\u00a01' : num(x); }   // com a la portada: mai «1» ni «0» si n'hi ha menys d'1 km²
  function iso(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function dataCurta(x) { var d = typeof x === 'number' ? new Date(x) : parseData(x); return d.getDate() + ' ' + MESOS[d.getMonth()]; }
  function dataLlarga(x) { var d = typeof x === 'number' ? new Date(x) : parseData(x); return d.getDate() + ' ' + MESOS[d.getMonth()] + ' ' + d.getFullYear(); }
  function parseData(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function nomTemp(a) { a = Number(a); return a + '-' + String(a + 1).slice(-2); }
  function mitjana(v) { v = v.filter(function (x) { return x != null && !isNaN(x); }); return v.length ? v.reduce(function (a, b) { return a + b; }, 0) / v.length : null; }
  // Frase clau d'un gràfic de temporada: mitjana de la temporada (fins a l'últim dia amb dada) i diferència amb la
  // mitjana de les altres temporades als mateixos dies. Es calcula amb els mateixos punts que es dibuixen.
  function contraClima(pts, clim) {
    var cm = {}, a = [], b = [];
    (clim || []).forEach(function (p) { if (p.y != null) { cm[p.x] = p.y; } });
    (pts || []).forEach(function (p) { if (p.y != null && !isNaN(p.y) && cm[p.x] != null) { a.push(p.y); b.push(cm[p.x]); } });
    return a.length >= 5 ? { m: mitjana(a), d: mitjana(a) - mitjana(b) } : null;
  }
  function frase(id, txt) { var e = document.getElementById(id); if (e) { e.textContent = txt || ''; e.hidden = !txt; } }
  function carrega(f) { return fetch(f, { cache: 'no-cache' }).then(function (r) { if (!r.ok) { throw new Error(f); } return r.json(); }); }
  function colors() {
    var f = fosc();
    return { neu: f ? '#5aa2ff' : '#1f6feb', text: f ? '#dfe7f2' : '#1d2330', suau: f ? '#9aabc2' : '#5b6475',
             gris: f ? '#9aabc2' : '#6b7280', reixa: f ? 'rgba(154,171,194,.15)' : 'rgba(91,100,117,.12)',
             calid: f ? '#ff8a65' : '#e8590c', fred: f ? '#5aa2ff' : '#1f6feb', fusio: f ? '#f97316' : '#ea580c' };
  }
  // Llegenda com la línia de debò: discontínua si ho és, i un punt per als núvols de punts (Chart.js no ho agafa sol)
  function entradesLlegenda(ch) {
    var l = Chart.defaults.plugins.legend.labels.generateLabels(ch);
    l.forEach(function (x) {
      var ds = ch.data.datasets[x.datasetIndex] || {};
      if (ds.borderDash) { x.lineDash = ds.borderDash; }
      if (ds.type === 'scatter') { x.pointStyle = 'circle'; }
    });
    return l;
  }
  function opcions(extra) {
    var c = colors();
    var o = {
      locale: 'ca-ES', responsive: true, maintainAspectRatio: false, animation: { duration: 400 },
      interaction: { mode: 'index', intersect: false },
      elements: { point: { radius: 0, hoverRadius: 4, hitRadius: 8 }, line: { borderWidth: 1.5, cubicInterpolationMode: 'monotone', tension: 0.3 } },
      plugins: { legend: { display: true, position: 'bottom', labels: { color: c.text, usePointStyle: true, pointStyle: 'line', pointStyleWidth: window.innerWidth < 360 ? 12 : 26, generateLabels: entradesLlegenda } } },
      scales: { x: { ticks: { color: c.suau, maxRotation: 0, autoSkipPadding: 14 }, grid: { color: c.reixa } },
                y: { ticks: { color: c.suau }, grid: { color: c.reixa } } }
    };
    return Chart.helpers.merge(o, extra || {});
  }
  // Gràfics de caselles: el resum automàtic de comu.js hi llegiria l'alçada de les barres («Maig: 1; Abril: 1…»).
  // El nom el porta el contenidor i el llenç s'amaga als lectors de pantalla
  function textGrafic(id, txt) {
    var cv = document.getElementById(id), d = cv.parentNode;
    if (!d.$base) { d.$base = cv.getAttribute('aria-label') || ''; cv.setAttribute('aria-hidden', 'true'); d.setAttribute('role', 'img'); }
    d.setAttribute('aria-label', d.$base + '. ' + txt);
  }
  // Els botons es tornen a escriure a cada toc: el focus del teclat ha de quedar al mateix botó
  function ambFocus(cont, d, fn) {
    var a = document.activeElement, k = a && a !== document.body && cont.contains(a) ? a.dataset[d] : null;
    fn();
    if (k) { [].some.call(cont.querySelectorAll('button'), function (b) { if (b.dataset[d] === k) { b.focus({ preventScroll: true }); return true; } }); }
  }
  function dibuixa(id, cfg) {
    // Es crea quan és a prop de la pantalla (comu.js graficProper): els de més avall no frenen cada toc
    var crea = function () { if (grafics[id]) { grafics[id].destroy(); } grafics[id] = new Chart(document.getElementById(id), cfg); };
    if (window.graficProper) { graficProper(document.getElementById(id), crea); } else { crea(); }
  }

  // ---------- eix de temporada: 1 de novembre - 1 de juny, amb les mateixes marques cada any
  // A principi de temporada (temporada en curs, menys de 100 dies de dades) l'eix s'apropa a les setmanes amb dades:
  // comu.js zoomTemporada, el mateix criteri que a la portada. El botó «⤢ Tota la temporada» de la barra de dalt el treu.
  var ultimaDada = null, anuncia = false;
  // Lectors de pantalla: en canviar de zona o temporada, una sola frase amb la xifra de dalt (cada node, una peça ja traduïda)
  function anunciaCanvi(zona, a) {
    var v = document.getElementById('c-viu'); v.textContent = '';
    [netejaNom(zona), 'Temporada ' + nomTemp(a), 'Superfície nevada', document.getElementById('k-sup').textContent.replace('km²', ' km²')].forEach(function (x) {
      var s = document.createElement('span'); s.textContent = trad(x); v.appendChild(s); v.appendChild(document.createTextNode('. '));
    });
  }
  function eix(anyIni) {
    var ini = new Date(anyIni, 10, 1).getTime(), fiTot = new Date(anyIni + 1, 5, 1).getTime();
    var fiZ = window.zoomTemporada ? zoomTemporada.max(ini, fiTot, ultimaDada) : null, fi = fiZ || fiTot;
    return { type: 'time', min: ini, max: fi,
      afterBuildTicks: function (scale) {
        var estret = scale.chart.width < 560 && !fiZ, t = [];
        for (var m = 0; m <= 7; m++) {
          var d1 = new Date(anyIni, 10 + m, 1).getTime(); if (d1 <= fi) { t.push({ value: d1 }); }
          var d15 = new Date(anyIni, 10 + m, 15).getTime(); if (!estret && d15 <= fi) { t.push({ value: d15 }); }
        }
        scale.ticks = t;
      },
      // Al mòbil, amb tota la temporada (8 mesos), les etiquetes es tocaven: s'escriu un mes sí i un no, i la reixa hi és sempre
      ticks: { autoSkip: false, callback: function (v, i, tots) { return tots.length > 6 && this.chart.width < 480 && i % 2 ? '' : dataCurta(v); } } };
  }
  function tooltipData(unitat, dec) {
    return { callbacks: {
      title: function (it) { return it.length ? dataLlarga(it[0].parsed.x) : ''; },
      label: function (it) { return it.dataset.label + ': ' + (it.parsed.y == null ? '–' : num(it.raw && it.raw.real != null ? it.raw.real : it.parsed.y, dec)) + ' ' + unitat; } },
      filter: function (it) { return !it.dataset.amagaTooltip; } };
  }
  // Sèrie d'una temporada (índex 0 = 1 d'octubre) a punts {x, y}; només de l'1 de novembre a l'1 de juny
  function punts(t, serie, f) {
    var a = t.temporada, ini = new Date(a, 10, 1).getTime(), fi = new Date(a + 1, 5, 1).getTime(), out = [];
    var d0 = parseData(t.inici);
    (serie || []).forEach(function (v, i) {
      var x = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + i).getTime();
      if (x >= ini && x <= fi) { out.push({ x: x, y: v == null ? null : (f ? f(v) : v) }); }
    });
    return out;
  }
  // Climatologia (índex = dia 'MM-DD' de resum.dies_clima) a punts de la temporada triada
  function puntsClima(anyIni, serie, f) {
    var ini = new Date(anyIni, 10, 1).getTime(), fi = new Date(anyIni + 1, 5, 1).getTime(), out = [];
    resum.dies_clima.forEach(function (md, i) {
      var m = Number(md.slice(0, 2)), d = Number(md.slice(3, 5));
      var x = new Date(m >= 10 ? anyIni : anyIni + 1, m - 1, d).getTime();
      if (x >= ini && x <= fi && serie) { out.push({ x: x, y: serie[i] == null ? null : (f ? f(serie[i]) : serie[i]) }); }
    });
    return out;
  }
  function climaDia(serie, data) {      // valor climatològic d'un dia 'AAAA-MM-DD'
    var i = resum.dies_clima.indexOf(data.slice(5));
    return i < 0 || !serie ? null : serie[i];
  }
  function ultimIdx(v) { if (!v) { return -1; } for (var i = v.length - 1; i >= 0; i--) { if (v[i] != null) { return i; } } return -1; }
  function dataIdx(t, i) { var d0 = parseData(t.inici); return iso(new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + i)); }
  function periode() { var p = resum.periode_clima; return p ? p[0] + '–' + (p[1] + 1) : ''; }
  // El dia de generació de resum.json no és la data de les mostres. Cada sèrie té el seu tall.
  var TALL = { dies_neu: 'fins_neu', sup_max_km2: 'fins_neu', fusio: 'fins_neu', swe_max_hm3: 'fins_swe',
    neu_caiguda_mm: 'fins_neu_caiguda', t_hivern: 'fins_t_hivern', isoterma_hivern: 'fins_isoterma_hivern', albedo_primavera: 'fins_albedo_primavera' };
  function local(ca, es, en) {
    var l = document.documentElement.lang;
    return l === 'en' ? en : l === 'es' ? es : ca;
  }
  function fins(d) {
    return local('Fins ' + dEl('al', dataLlarga(d)), 'Hasta el ' + trad(dataLlarga(d)), 'Through ' + trad(dataLlarga(d)));
  }
  function decimalsDies(v) { return num(Math.round(v * 1000) / 1000, 1); }
  function diesAmbUnitat(v) { return decimalsDies(v) + ' ' + local('dies', 'días', 'days'); }
  function mitjanaFins(z, d) {
    var serie = (resum.clima[z] || {}).neu, md = d.slice(5);
    // El calendari de referència no té 29 de febrer, igual que a «La temporada en context».
    var fi = resum.dies_clima.indexOf(md === '02-29' ? '02-28' : md);
    if (!serie || !serie.mitjana || fi < 0) { return null; }
    var s = 0;
    for (var i = 0; i <= fi; i++) {
      if (serie.mitjana[i] == null) { return null; }
      s += serie.mitjana[i];
    }
    return s / 100;
  }
  function comparaDies(mit) {
    return diesAmbUnitat(mit) + local(' de mitjana fins al mateix dia', ' de media hasta el mismo día', ' on average by the same date') +
      ' (' + periode() + ')';
  }
  function estatHistoria(m, z, a, ind) {
    var el = document.getElementById('h-ara');
    if (!el) {
      el = document.createElement('p'); el.id = 'h-ara'; el.setAttribute('translate', 'no'); el.setAttribute('role', 'status');
      el.style.marginBottom = '8px';
      document.getElementById('h-frase').insertAdjacentElement('afterend', el);
    }
    el.textContent = ''; el.hidden = true;
    if (!ind || ind.complet || !TALL[m.k]) { return; }
    var d = ind[TALL[m.k]], neu = TALL[m.k] === 'fins_neu';
    if (!d) { return; }
    var parts = [nomTemp(a) + ' · ' + fins(d)];
    var pendent = ind[m.k] == null || m.data;
    if (pendent) {
      parts.push(local('Resultat pendent', 'Resultado pendiente', 'Result pending'));
    } else if (m.k === 'dies_neu' && ind.dies_neu_precis != null) {
      parts = [diesAmbUnitat(ind.dies_neu_precis) + ' ' + fins(d).replace(/^./, function (x) { return x.toLowerCase(); })];
      var mit = mitjanaFins(z, d);
      if (mit != null) { parts.push(comparaDies(mit)); }
    }
    if (neu && ind.ultim_clar && ind.ultim_clar < d) {
      var clar = trad(dataCurta(ind.ultim_clar));
      parts.push(local('Dades estimades per núvols després ' + dEl('del', clar),
        'Estimaciones por nubes después del ' + clar, 'Estimates due to clouds after ' + clar));
    }
    // No s'alerta per finestres ja tancades (p. ex. temperatura d'hivern al maig) ni fora de temporada.
    var ara = new Date().toISOString().slice(0, 10), mes = { t_hivern: '02', isoterma_hivern: '03', albedo_primavera: '04' }[m.k] || '07';
    var retard = (Date.parse(ara) - Date.parse(d)) / 86400000;
    var tard = ara.slice(0, 7) <= (a + 1) + '-' + mes && retard > (neu || m.k === 'isoterma_hivern' || m.k === 'albedo_primavera' ? 7 : 10);
    if (tard) { parts.unshift(local('Dades amb retard', 'Datos con retraso', 'Delayed data')); }
    el.className = tard ? 'avis' : 'nota-grafic clau-grafic';
    el.textContent = parts.join(' · '); el.hidden = false;
  }
  // La isoterma comença més tard que la resta de sèries (xarxa fixa d'estacions des del 2002-03)
  function periodeIso() { var p = resum.periode_clima, q = resum.parametres || {}; return p ? Math.max(p[0], q.xema_des_de || p[0]) + '–' + (p[1] + 1) : ''; }
  // Franja P25–P75 desactivada (21-XII): enfosquia els gràfics i tapava la mitjana discontínua. Les dades continuen a resum.json.
  var FRANJA_CENTRAL = false;
  function rangSets(c, cl, f, nomBanda) {   // banda p10-p90 + mitjana
    return [
      { label: 'p90', data: puntsClima(c.any, cl.p90, f), borderWidth: 0, pointRadius: 0, backgroundColor: c.gris + '24', fill: '+1', order: 3, amagaTooltip: true },
      { label: 'p10', data: puntsClima(c.any, cl.p10, f), borderWidth: 0, pointRadius: 0, backgroundColor: c.gris + '24', fill: false, order: 3, amagaTooltip: true }
    ].concat(FRANJA_CENTRAL && cl.p25 && cl.p75 ? [
      // Franja central (la meitat de les temporades), més fosca a dins de la banda p10–p90
      { label: 'p75', data: puntsClima(c.any, cl.p75, f), borderWidth: 0, pointRadius: 0, backgroundColor: c.gris + '40', fill: '+1', order: 3, amagaTooltip: true },
      { label: 'p25', data: puntsClima(c.any, cl.p25, f), borderWidth: 0, pointRadius: 0, backgroundColor: c.gris + '40', fill: false, order: 3, amagaTooltip: true }
    ] : []).concat([
      { label: 'Mitjana ' + periode(), data: puntsClima(c.any, cl.mitjana, f), borderColor: c.gris, backgroundColor: c.gris, borderWidth: 1.6, borderDash: [6, 4], order: 2 }
    ]);
  }
  function llegendaRang(nom) {
    return { filter: function (it) { return it.text !== 'p10' && it.text !== 'p25'; },
      generateLabels: function (ch) {
        var g = colors().gris, l = entradesLlegenda(ch);
        l.forEach(function (x) { if (x.text === 'p90') { x.text = nom || 'Rang ' + periode() + ' (8 de cada 10 temporades)'; x.pointStyle = 'rect'; x.fillStyle = g + '44'; x.strokeStyle = g + '44'; }
          if (x.text === 'p75') { x.text = 'Franja central (la meitat de les temporades)'; x.pointStyle = 'rect'; x.fillStyle = g + '88'; x.strokeStyle = g + '88'; } });
        return l; } };
  }

  // ---------- xips d'orientació (Total sempre; N, E, S, O opcionals)
  function pintaXips() {
    document.querySelectorAll('[data-xips]').forEach(function (cont) { ambFocus(cont, 'o', function () {
      cont.innerHTML = '<span class="xip total">Total</span>' + ORIENT.map(function (o) {
        return '<button type="button" class="xip" style="--c:' + colorOr(o) + '" data-o="' + o[0] + '" aria-pressed="' + (orientActives[o[0]] ? 'true' : 'false') +
               '" title="Mostra o amaga l\'orientació ' + o[0] + '">' + o[0] + '</button>';
      }).join('');
    }); });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.xip[data-o]');
    if (!b) { return; }
    orientActives[b.dataset.o] = !orientActives[b.dataset.o];
    pintaXips();
    var g = grafics['g-sca'];
    if (g) { g.data.datasets.forEach(function (d) { if (d.orient) { d.hidden = !orientActives[d.orient]; } }); g.update(); }
  });

  // ---------- càrrega
  var selZ = document.getElementById('c-zona'), selT = document.getElementById('c-temp');
  // Tocar una barra o una fila fa el mateix que el selector: pinta, desa l'adreça i avisa l'atles
  function avisaCanvi(s) { s.dispatchEvent(new Event('change', { bubbles: true })); }
  dadesNeu.resum().then(function (r) {
    if (typeof Chart === 'undefined' || !r || !r.zones || !r.temporades || !r.indicadors || !r.clima) { throw new Error('resum o Chart.js'); }
    resum = r;
    resum.zones.forEach(function (z) { selZ.add(new Option(netejaNom(z), z)); });
    resum.temporades.slice().reverse().forEach(function (a) { selT.add(new Option(nomTemp(a) + (resum.indicadors[a] && !resum.indicadors[a][ZONA_TOTA].complet ? ' (en curs)' : ''), a)); });
    var esperades = new Date().getFullYear() - (new Date().getMonth() >= 9 ? 1999 : 2000);
    if (!resum.exemple && resum.temporades.length < esperades) {
      var av0 = document.getElementById('c-avis');
      av0.hidden = false;
      av0.textContent = '⏳ S\'estan calculant les temporades anteriors: ja n\'hi ha ' + resum.temporades.length + ' de ' + esperades +
        ' (des del 2000). Les mitjanes, la tendència i el rànquing es completaran sols quan acabi el càlcul.';
    }
    if (resum.exemple) {
      var av = document.getElementById('c-avis');
      av.hidden = false;
      av.textContent = '⚠ Dades d\'exemple inventades per provar la pàgina. Se substituiran soles quan acabi el primer càlcul real.';
    }
    // #zona=…&temporada=… (enllaç directe). Si l'adreça és d'una secció (#aigua), la tria és a l'historial del navegador.
    function llegeixConsulta() {
      var h = location.hash.match(/temporada=(\d{4})/), hz = location.hash.match(/zona=([^&]+)/), hi = location.hash.match(/indicador=(\w+)/), st = (history.state || {}).clima, z = null, a = null, k = null;
      if (h || hz || hi) { a = h && Number(h[1]); k = hi && hi[1]; try { z = hz && decodeURIComponent(hz[1]); } catch (e) {} }   // enllaç tallat («%2»): es descarta
      else if (st) { z = st.z; a = st.a; k = st.k; } else { return false; }
      selZ.value = resum.zones.indexOf(z) >= 0 ? z : ZONA_TOTA;
      if (resum.temporades.indexOf(a) >= 0) { selT.value = a; } else { selT.selectedIndex = 0; }
      metrica = METRIQUES.some(function (m) { return m.k === k; }) ? k : METRIQUES[0].k;
      return true;
    }
    llegeixConsulta();
    // L'adreça guarda la zona i la temporada triades (#zona=…&temporada=…), per compartir la consulta tal com es veu
    function estat() { return Object.assign({}, history.state, { clima: { z: selZ.value, a: Number(selT.value), k: metrica } }); }
    function desaConsulta() {
      var p = [];
      if (selZ.value && selZ.value !== ZONA_TOTA) { p.push('zona=' + encodeURIComponent(selZ.value)); }
      if (selT.value && selT.selectedIndex > 0) { p.push('temporada=' + selT.value); }
      if (metrica !== METRIQUES[0].k) { p.push('indicador=' + metrica); }
      try { history.replaceState(estat(), '', location.pathname + location.search + (p.length ? '#' + p.join('&') : '')); } catch (e) {}
    }
    [selZ, selT].forEach(function (s) { s.addEventListener('change', function () { anuncia = true; pinta(); desaConsulta(); }); });
    window.addEventListener('hashchange', function () {
      var abans = selZ.value + selT.value + metrica;
      if (llegeixConsulta()) { if (selZ.value + selT.value + metrica !== abans) { pintaXipsMetrica(); avisaCanvi(selZ); } }
      else { try { history.replaceState(estat(), ''); } catch (e) {} }   // menú de seccions: la tria no es perd en recarregar
    });
    desaTria = desaConsulta;
    // Gràfic «Des del 2000»: abans de cada toc, quina barra tenia el globus obert (vegeu onClick a pintaHistoria)
    var cvHist = document.getElementById('g-hist');
    cvHist.addEventListener('pointerdown', function (e) {
      var ch = window.Chart && Chart.getChart(cvHist), act = ch && ch.tooltip ? ch.tooltip.getActiveElements() : [];
      cvHist.$tactil = e.pointerType === 'touch' || e.pointerType === 'pen';
      cvHist.$abans = act.length ? act[0].index : -1;
    }, true);
    document.addEventListener('canvitema', pinta);
    var mqF = window.matchMedia('(prefers-color-scheme: dark)');   // el mòbil passa sol a fosc al vespre
    if (mqF.addEventListener) { mqF.addEventListener('change', function () { if (!document.documentElement.getAttribute('data-tema')) { pinta(); } }); }
    pintaXipsMetrica();
    pintaXips();
    pinta();
    // Amb el dia de la imatge de l'est (actual.est) per a les seves zones, com la portada i Hidrologia: la mateixa xifra i la mateixa data
    Promise.all([dadesNeu.serie(), carrega('dades/actual.json').catch(function () { return null; })]).then(function (x) {
      var s = x[0], est = x[1] && x[1].est; actS2 = x[1];
      serieS2 = s && s.dies ? s : null;
      if (est && est.zones && serieS2 && serieS2.dies.length && est.data > serieS2.dies[serieS2.dies.length - 1].data) { serieS2.dies.push({ data: est.data, zones: est.zones }); }
    }).catch(function () {}).then(function () {
      esperaS2 = false; pintaTemporada(); pintaNotaS2(selZ.value);
      if (metrica === 'sup_max_km2') { pintaHistoria(selZ.value, Number(selT.value)); }      // hi va la mateixa nota
    });
    carrega('dades/swe_alta.json').then(function (a) { alta = a && a.temporades ? a : null; }).catch(function () {}).then(function () { esperaAlta = false; pintaTemporada(); });
  }).catch(function (e) {
    console.warn('clima: resum', e);
    if (!resum) { errorPagina(); }
  });

  // Error de càrrega: el mateix avís amb botó que la portada (estil.css .estat-error)
  function avisError(titol, prova) {
    var d = document.createElement('div'); d.className = 'estat-error'; d.setAttribute('role', 'alert');
    var t = document.createElement('p'), n = document.createElement('b'); n.textContent = titol;
    t.appendChild(n); t.appendChild(document.createTextNode(' ')); t.appendChild(document.createTextNode('Potser és la connexió: torna-ho a provar d\'aquí a una estona.'));
    var b = document.createElement('button'); b.type = 'button'; b.className = 'rd-boto'; b.textContent = 'Torna-ho a provar';
    b.addEventListener('click', prova);
    d.appendChild(t); d.appendChild(b);
    return d;
  }
  // Sense resum.json no es pot pintar res: l'avís surt a dalt de tot, en lloc dels selectors i els gràfics buits
  function errorPagina() {
    var m = document.getElementById('contingut');
    if (m.classList.contains('amb-error')) { return; }
    m.classList.add('amb-error');
    var s = document.createElement('section'); s.className = 'dades'; s.id = 'c-error';
    s.appendChild(avisError('No s\'han pogut carregar les dades del clima.', function () { location.reload(); }));
    m.insertBefore(s, m.firstChild);
  }
  // Si només falla el fitxer d'una temporada, la resta de la pàgina continua: l'avís surt a «La temporada en context» i
  // els blocs que en depenen (aigua, isoterma, fusió) no es veuen buits
  function errorTemporada(a) {
    var c = document.getElementById('context'); treuErrorTemporada();
    var d = avisError('No s\'han pogut carregar les dades de la temporada ' + nomTemp(a) + '.', function () {
      delete temporades[a];   // sempre una petició nova: la que hi hagi a mig fer pot acabar en el mateix error
      treuErrorTemporada(); pinta();
    });
    d.id = 'c-error-temp'; document.getElementById('contingut').classList.add('sense-temporada'); c.insertBefore(d, c.querySelector('h2').nextSibling);
  }
  function treuErrorTemporada() {
    var d = document.getElementById('c-error-temp'); if (d) { d.remove(); }
    document.getElementById('contingut').classList.remove('sense-temporada');
  }

  // Temporada en curs: passat l'últim dia clar de cada zona, la sèrie només en repeteix el valor (scripts/clima_neu.py, omple) i
  // sembla una dada d'ara. S'atura en aquell dia: t.modis.ultim_clar (scripts/clima_viirs.py) o, si no hi és, l'últim amb almenys
  // la meitat de tota l'àrea a la vista. «sencer» guarda la sèrie amb els dies estimats, per als dies de neu acumulats. També la fa servir atles.js
  window.finsUltimClar = function (t) {
    var m = t.modis, cl = m.clar;
    if (t.complet || !cl || !t.inici) { return t; }
    var g = cl.length - 1; while (g >= 0 && !(cl[g] >= 50)) { g--; }
    Object.keys(m.zones).forEach(function (z) {
      var o = m.zones[z]; if (!o || !o.total) { return; }
      var d = (m.ultim_clar || {})[z], n = (d ? Math.round((parseData(d) - parseData(t.inici)) / 86400000) : g) + 1;
      o.sencer = o.total;
      ['total', 'N', 'E', 'S', 'O'].forEach(function (k) { if (o[k] && o[k].length > n) { o[k] = o[k].slice(0, n); } });
    });
    return t;
  };
  function temporada(a) {
    // Una càrrega fallida no es desa: si no, tornar-ho a provar donaria sempre el mateix error
    if (!temporades[a]) {
      var p = temporades[a] = carrega('dades/clima/temporada_' + a + '.json').then(function (t) { if (!t || !t.inici || !t.modis || !t.modis.zones || !t.arees_km2) { throw new Error('temporada ' + a + ' incompleta'); } return window.finsUltimClar(t); }).catch(function (e) { if (temporades[a] === p) { delete temporades[a]; } throw e; });
    }
    return temporades[a];
  }

  // Cada bloc es pinta en una tasca pròpia, després que es vegi la resposta al toc (comu.js perPassos)
  var passosTemp = perPassos(), passosAnys = perPassos();
  function pinta() {
    if (typeof Chart === 'undefined' || !resum) { return; }
    var a = Number(selT.value), zona = selZ.value;
    pintaTemporada();
    // En obrir la pàgina, la història surt a la vegada que els seus botons (si no, el bloc saltava)
    var historia = function () { pintaHistoria(zona, a); };
    if (!pinta.fet) { pinta.fet = true; historia(); historia = function () {}; }
    passosAnys([historia, function () { pintaRanquing(zona, a); }]);
  }
  // L'avís «Dada del…» segueix la imatge de la zona triada, com a Hidrologia i a la portada (comu.js llegeix dataVista i zonaAvis)
  function pintaAvis(zona) {
    if (!actS2 || !actS2.data || !window.avisDada || !window.vistaZona) { return; }
    var est = actS2.est;
    window.dataVista = window.vistaZona(actS2, zona).data; window.zonaAvis = !!est && zona !== ZONA_TOTA;
    [].forEach.call(document.querySelectorAll('[data-avis-dada]'), function (el) { window.avisDada(el, window.dataVista, window.zonaAvis ? 'zona' : est && est.data); });
  }
  // Només els blocs de la temporada triada: són els que canvien quan arriben Sentinel-2 i l'aigua a la neu
  function pintaTemporada() {
    // Els indicadors també: el seu eix depèn de l'última dada de la temporada (ultimaDada), que no se sap fins que es baixa
    var indicadors = function () { if (ind) { pintaInd(); } };
    if (typeof Chart === 'undefined' || !resum) { return; }
    var a = Number(selT.value), zona = selZ.value;
    pintaAvis(zona);
    var peticio = temporada(a), cont = document.getElementById('contingut'), meu = pintaTemporada.n = (pintaTemporada.n || 0) + 1;
    // Mentre es baixa una altra temporada, el que es veu encara és de l'anterior: s'esvaeix
    var rellotge = setTimeout(function () { if (meu === pintaTemporada.n) { cont.classList.add('espera-temporada'); } }, 250);
    var jaHiEs = function () { clearTimeout(rellotge); if (meu === pintaTemporada.n) { cont.classList.remove('espera-temporada'); } };
    peticio.then(jaHiEs, jaHiEs);
    peticio.then(function (t) {
      if (Number(selT.value) !== a || selZ.value !== zona) { return; }
      treuErrorTemporada();
      var c = colors(); c.any = a;
      ultimaDada = !t.complet && t.actualitzat ? parseData(t.actualitzat.slice(0, 10)).getTime() : null;
      if (window.zoomTemporada) { zoomTemporada.boto(document.getElementById('c-zoom'), zoomTemporada.pot(new Date(a, 10, 1).getTime(), new Date(a + 1, 5, 1).getTime(), ultimaDada), pinta); }
      passosTemp([function () { pintaContext(t, zona, c); if (anuncia) { anuncia = false; anunciaCanvi(zona, a); } }, function () { pintaAigua(t, zona, c); }, function () { pintaIsoterma(t, zona, c); },
        function () { pintaFusio(t, zona, c); }, indicadors]);
    }, function (e) {
      if (temporades[a] && temporades[a] !== peticio) { return; }   // ja n'hi ha una de més nova: aquest error no compta
      console.warn('clima: temporada', a, e);
      if (Number(selT.value) === a && selZ.value === zona) { errorTemporada(a); passosTemp([indicadors]); }
    }).catch(function (e) { console.error('clima: gràfics', e); });
  }

  // ---------- Sentinel-2 per davant: les xifres d'ara són les mateixes que a la portada i a Hidrologia
  // % respecte a l'habitual: serie-s2.js, el mateix càlcul per a totes les pàgines
  // Estat d'ara segons Sentinel-2 per a una zona: última imatge i % respecte a l'habitual (null si no hi ha sèrie)
  function araS2(zona) {
    if (!serieS2 || !serieS2.dies || !serieS2.dies.length) { return null; }
    var dies = serieS2.dies.filter(function (d) { return neuS2.dinsTemporada(d.data); });
    if (!dies.length) { return null; }
    var ult = null;
    for (var i = dies.length - 1; i >= 0 && !ult; i--) { if (dies[i].zones[zona] && dies[i].zones[zona].neu_est_ha != null) { ult = dies[i]; } }
    if (!ult) { return null; }
    // La sèrie, fins a la imatge d'aquesta zona (com laboratori.js, diesDe): amb una de més nova només a l'est, l'«última» no era la seva i,
    // si els núvols en tapaven més de la meitat, els km² eren d'un dia i el % de l'habitual, d'un altre
    var actualT = neuS2.temporadaDe(dies[dies.length - 1].data), h = neuS2.habitual(dies.slice(0, dies.indexOf(ult) + 1), zona, actualT);
    var z = ult.zones[zona];
    return { data: ult.data, km2: z.neu_est_ha / 100, pct: z.pct_nevat, r: h && !h.poca ? h.r : null, pos: h ? h.posicio : null, temp: Number(actualT.slice(0, 4)), rang: h ? h.rang : '', n: h ? h.vals.length : 0 };
  }
  // Aigua a la neu: estimació BETA (Sentinel-2 + estacions), la mateixa xifra que Hidrologia
  // Volum experimental: només l'ordre de magnitud (una xifra significativa), la mateixa regla que hidrologia.js (fmtAprox)
  function fmtAprox(v) {
    if (v < 10) { return num(Math.max(1, Math.round(v))); }
    var p = Math.pow(10, Math.floor(Math.log(v) / Math.LN10));
    return num(Math.round(v / p) * p);
  }
  function araAigua(zona, temp) {
    var t = alta && alta.temporades[String(temp)], s = t && t.zones[zona], ar = alta && alta.arees_km2[zona];
    if (!s || !ar) { return null; }
    for (var i = t.dies.length - 1; i >= 0; i--) {
      if (s.mm[i] != null) { var h = s.mm[i] * ar / 1000; return { data: t.dies[i], mm: s.mm[i], hm3: h, lo: h * alta.factor_baix, hi: h * alta.factor_alt }; }
    }
    return null;
  }

  // ---------- 1. La temporada en context
  function pintaContext(t, zona, c) {
    var mz = t.modis.zones[zona] || {}, cl = (resum.clima[zona] || {}).neu, area = (t.arees_km2[zona] || {}).total;
    var enCurs = !t.complet, ind = (resum.indicadors[t.temporada] || {})[zona] || {};
    // Xifra: superfície nevada
    var iu = ultimIdx(mz.total), s2 = enCurs ? araS2(zona) : null;
    if (s2 && s2.temp === t.temporada) {
      // Sentinel-2: la mateixa xifra i el mateix % que la portada
      document.getElementById('k-sup').innerHTML = kmNeu(s2.km2) + '<span class="unitat">km²</span>';
      // Ordre de tot el web: km², posició entre temporades i, després, el % de l'habitual
      var kd = document.getElementById('k-sup-d'), pT = window.posicioText && window.posicioText(s2.pos);
      kd.textContent = 'Sentinel-2, ' + dataCurta(s2.data) + (s2.r != null ? ' · ' + (window.pctPetit(s2.r, s2.km2) ? 'menys de l\'1' : s2.r) + '\u00a0% de l\'habitual (' + (s2.n < 5 ? 'només ' + s2.n + ' temporades per comparar' : s2.rang) + ')' : '');
      if (pT) { var sp = document.createElement('span'); sp.className = 'pos-temp'; sp.setAttribute('translate', 'no'); sp.textContent = pT.sencer; kd.insertBefore(sp, kd.firstChild); }
    } else if (enCurs && esperaS2) {   // la xifra d'ara és de Sentinel-2: mentre no arriba, no se n'ensenya una altra
      document.getElementById('k-sup').textContent = '–'; document.getElementById('k-sup-d').textContent = 'Carregant…';
    } else if (enCurs && iu >= 0) {
      var d = dataIdx(t, iu), v = mz.total[iu];
      document.getElementById('k-sup').innerHTML = num(v * area / 100) + '<span class="unitat">km²</span>';
      document.getElementById('k-sup-d').textContent = num(v) + '\u00a0% de la zona ' + dEl('el', dataCurta(d)) + ' (' + fontNeu(t, d) + ')';
    } else {
      document.getElementById('k-sup').innerHTML = num(ind.sup_max_km2) + '<span class="unitat">km²</span>';
      document.getElementById('k-sup-d').textContent = ind.data_max ? 'màxim de la temporada, ' + dEl('el', dataLlarga(ind.data_max)) + ' (' + fontNeu(t, ind.data_max) + ')' : '';
    }
    // Xifra: aigua
    var ez = (t.era5 || {})[zona] || {}, clS = (resum.clima[zona] || {}).swe, iw = ultimIdx(ez.swe), aa = enCurs ? araAigua(zona, t.temporada) : null;
    var pcE = null;
    if (iw >= 0) { var mw = climaDia(clS && clS.mitjana, dataIdx(t, iw)); if (mw && mw >= 5) { pcE = Math.round(100 * ez.swe[iw] / mw); } }
    if (aa) {
      // Estimació BETA (Sentinel-2 + estacions): la mateixa xifra i el mateix arrodoniment que Hidrologia
      document.getElementById('k-swe').innerHTML = (aa.hm3 <= 0 ? '0' : aa.hm3 < 0.5 ? '&lt; 1' : '≈\u00a0' + fmtAprox(aa.hm3)) + '<span class="unitat">hm³</span>';
      document.getElementById('k-swe-d').textContent = 'Estimació BETA (Sentinel-2 + estacions), ' + dataCurta(aa.data) + ' · només l\'ordre de magnitud';
      // Si la imatge de la zona (o la de l'est) és més nova que l'estimació, es diu: «66 km² de neu» i «0 hm³» no es contradiuen
      var nv = window.notaEst && window.notaEst(actS2), dv = zona === ZONA_TOTA ? nv && nv.data : s2 && s2.data;
      if (dv && dv > aa.data) {
        var av = document.createElement('span'); av.textContent = 'anterior a la imatge ' + (zona === ZONA_TOTA ? 'de l\'est ' : '') + dEl('del', dataCurta(dv));
        document.getElementById('k-swe-d').appendChild(document.createTextNode(' · ')); document.getElementById('k-swe-d').appendChild(av);
      }
    } else if (enCurs && esperaAlta) {
      document.getElementById('k-swe').textContent = '–'; document.getElementById('k-swe-d').textContent = 'Carregant…';
    } else if (enCurs && iw >= 0) {
      var dw = dataIdx(t, iw);
      document.getElementById('k-swe').innerHTML = num(ez.swe[iw] * area / 1000) + '<span class="unitat">hm³</span>';
      document.getElementById('k-swe-d').textContent = 'model ERA5-Land, ' + dataCurta(dw) + ' (sol quedar-se curt)' + (pcE != null ? ' · ' + pcE + '\u00a0% del normal' : '');
    } else {
      document.getElementById('k-swe').innerHTML = num(ind.swe_max_hm3) + '<span class="unitat">hm³</span>';
      document.getElementById('k-swe-d').textContent = ind.data_swe_max ? 'màxim, ' + dEl('el', dataLlarga(ind.data_swe_max)) + ' (model ERA5-Land)' : '';
    }
    // Xifra: dies de neu acumulats vs. mitjana fins a la mateixa data
    var sencer = mz.sencer || mz.total, iS = ultimIdx(sencer), tapats = iu >= 0 ? iS - iu : 0;   // tapats: dies estimats després de l'últim clar
    if (iu >= 0) {
      var dataAcum = dataIdx(t, iS), acumM = mitjanaFins(zona, dataAcum), ok = acumM != null;
      var acum = sencer.reduce(function (s, x) { return s + (x || 0); }, 0) / 100;
      document.getElementById('k-dies').innerHTML = (enCurs ? decimalsDies(acum) : num(acum)) + '<span class="unitat">dies</span>';
      var dif = Math.round(acum - acumM);
      // MODIS (context de llarg termini): sempre amb la font i el període, perquè no es confongui amb el «% de l'habitual» de Sentinel-2
      var det = document.getElementById('k-dies-d');
      det.textContent = '';
      if (enCurs) { span(det, fins(dataAcum) + ' · ').setAttribute('translate', 'no'); }
      span(det, (!ok ? 'des de l\'1 d\'octubre' :
        (dif === 0 ? 'com la mitjana ' + periode() : (Math.abs(dif) + (Math.abs(dif) === 1 ? ' dia' : ' dies') + (dif > 0 ? ' més' : ' menys') + ' que la mitjana ' + periode())) + (enCurs ? ' a aquesta data' : '')) + (t.modis.correccio ? ' (MODIS i VIIRS)' : ' (MODIS)'));
      if (tapats) { var tp = document.createElement('span'); tp.textContent = tapats === 1 ? 'amb l\'últim dia estimat, per núvols' : 'amb els últims ' + tapats + ' dies estimats, per núvols'; document.getElementById('k-dies-d').appendChild(document.createTextNode(' · ')); document.getElementById('k-dies-d').appendChild(tp); }
    } else { document.getElementById('k-dies').textContent = '–'; document.getElementById('k-dies-d').textContent = ''; }   // cap dia clar encara: que no hi quedi la xifra d'una altra temporada
    // Xifra: isoterma
    var xs = t.xema && t.xema.isoterma, ii = ultimIdx(xs);
    if (enCurs && ii >= 0) {
      document.getElementById('k-iso').innerHTML = num(xs[ii]) + '<span class="unitat">m</span>';
      document.getElementById('k-iso-d').textContent = 'tot el Pirineu, ' + dataCurta(dataIdx(t, ii)) + ' (estacions XEMA)';
    } else {
      var isoH = ((resum.indicadors[t.temporada] || {})[ZONA_TOTA] || {}).isoterma_hivern;
      document.getElementById('k-iso').innerHTML = isoH != null ? num(isoH) + '<span class="unitat">m</span>' : '–';
      document.getElementById('k-iso-d').textContent = isoH != null ? 'mitjana de desembre a març, tot el Pirineu' : 'sense dades de les estacions';
    }

    // Gràfic de % nevat
    var sets = cl ? rangSets(c, cl) : [];
    sets.push({ label: 'Temporada ' + nomTemp(t.temporada), data: punts(t, mz.total), borderColor: c.neu, backgroundColor: c.neu, borderWidth: 2.6, order: 1, degradat: true });
    ORIENT.forEach(function (o) {
      sets.push({ label: o[0], orient: o[0], hidden: !orientActives[o[0]], data: punts(t, mz[o[0]]), borderColor: colorOr(o), backgroundColor: colorOr(o), borderWidth: 1.4, order: 0 });
    });
    dibuixa('g-sca', { type: 'line', data: { datasets: sets }, options: opcions({
      plugins: { legend: { labels: Chart.helpers.merge(llegendaRang(), { filter: function (it, ch) { return it.text !== 'p10' && it.text !== 'p25' && !ch.datasets[it.datasetIndex].orient; } }) },
                 tooltip: tooltipData('%') },
      scales: { x: eix(t.temporada), y: { min: 0, max: 100, title: { display: true, text: '% de la zona nevat' } } } }) });
    // La conclusió, damunt del gràfic: on queda la temporada entre les del 2000 ençà
    var cap = [], notes = [], ig = null;
    if (enCurs && iu >= 0 && cl) {
      ig = ultimDiaGrafic(t, iu); var dd = dataIdx(t, ig), vv = mz.total[ig];
      var mm2 = climaDia(cl.mitjana, dd), p10 = climaDia(cl.p10, dd), p90 = climaDia(cl.p90, dd);
      if (mm2) {
        // Sense xifres pròpies d'avui (les d'avui són les de Sentinel-2, a dalt): MODIS només situa la temporada entre les del 2000 ençà
        cap.push('Segons ' + fontNeu(t, dd) + ', ' + dEl('el', dataLlarga(dd)) + ' hi havia ' + (vv > p90 ? 'més superfície nevada que en 9 de cada 10 temporades des del 2000.' :
          vv < p10 ? 'menys superfície nevada que en 9 de cada 10 temporades des del 2000.' :
          (vv >= mm2 ? 'més' : 'menys') + ' superfície nevada que la mitjana des del 2000, però dins de la franja normal.'));
        // MODIS pot dir una cosa diferent de la xifra de Sentinel-2 de la portada: es diu al costat, perquè no sembli una contradicció
        if (contradiu(t, zona)) { cap.push('En aquesta zona ' + fontNeu(t) + ' i Sentinel-2 diuen coses contràries: val la xifra de Sentinel-2.'); }
        if (ig < iu) { if (t.modis.clar && t.modis.clar[ig] < 50) { notes.push('Aquell dia hi havia núvols i el valor de ' + fontNeu(t, dd) + ' és interpolat.'); } }
        else if (tapats) { notes.push(tapat(t)); }
      }
    } else if (!enCurs && ind.dies_neu != null) {   // una temporada acabada es resumeix sencera, amb els mateixos dies de neu que el rànquing
      var totes = resum.temporades.map(function (a) { return (resum.indicadors[a] || {})[zona] || {}; }).filter(function (x) { return x.complet && x.dies_neu != null; }).map(function (x) { return x.dies_neu; });
      var mesN = totes.filter(function (v) { return v > ind.dies_neu; }).length, dn = iu >= 0 && ok ? dif : null;   // la mateixa diferència que la xifra de dalt
      cap.push('La temporada ' + nomTemp(t.temporada) + ' va tenir ' + num(ind.dies_neu) + ' dies de neu' + (dn == null ? '.' : dn === 0 ? ', com la mitjana.' : ', ' + Math.abs(dn) + (dn > 0 ? ' més' : ' menys') + ' que la mitjana.'));
      cap.push(mesN === 0 ? 'Cap altra temporada des del 2000 en va tenir més.' : mesN === totes.length - 1 ? 'És la que en va tenir menys des del 2000.' : 'De ' + totes.length + ' temporades, ' + mesN + (mesN === 1 ? ' en va tenir més.' : ' en van tenir més.'));
    }
    if (!cl) { notes.push('La mitjana i el rang de referència sortiran quan s\'hagin calculat les temporades anteriors.'); }
    frases(document.getElementById('sca-frase'), cap);
    frases(document.getElementById('t-sca'), notes);
    document.querySelector('#context .nota-context').hidden = !enCurs;
  }
  // Satèl·lit d'un dia (sense data, de l'últim amb dada): als hiverns des del 2024-25 és VIIRS (modis.correccio, scripts/clima_viirs.py)
  function fontNeu(t, data) {
    var k = t.modis.correccio; data = data || dataIdx(t, ultimIdx(t.modis.zones[ZONA_TOTA].total));
    return k && data >= k.des_de && data <= k.fins ? 'VIIRS' : 'MODIS';
  }
  // Amb el nom del satèl·lit: Sentinel-2 pot tenir una imatge clara de després
  function tapat(t) {
    return fontNeu(t) === 'VIIRS' ? 'Des d\'aleshores hi ha hagut massa núvols perquè VIIRS ho pogués mesurar.' : 'Des d\'aleshores hi ha hagut massa núvols perquè MODIS ho pogués mesurar.';
  }
  // MODIS per sobre de la seva mitjana mentre Sentinel-2 no arriba a la meitat de l'habitual (només per avisar: no canvia cap xifra).
  // Es miren al mateix dia, el de la imatge de Sentinel-2 (o, si aquell dia estava tapat, com a molt 2 dies abans): si ha nevat
  // entre l'una i l'altra, no es contradiuen
  function contradiu(t, zona) {
    var s2 = araS2(zona), sr = (t.modis.zones[zona] || {}).total, cl = (resum.clima[zona] || {}).neu;
    if (!s2 || s2.temp !== t.temporada || s2.r == null || s2.r > 50 || !cl) { return false; }
    var iS = Math.round((parseData(s2.data) - parseData(t.inici)) / 86400000), i = Math.min(iS, ultimIdx(sr));
    if (i < 0 || iS - i > 2) { return false; }
    var m = climaDia(cl.mitjana, dataIdx(t, i)); return m != null && m > 0 && sr[i] >= m;
  }
  function ultimDiaGrafic(t, i) {   // l'últim índex dins de l'eix (fins a l'1 de juny)
    var d0 = parseData(t.inici), fi = new Date(t.temporada + 1, 5, 1);
    var max = Math.round((fi - d0) / 86400000);
    return Math.min(i, max);
  }

  // ---------- 2. Aigua a la neu
  function pintaAigua(t, zona, c) {
    var ez = (t.era5 || {})[zona] || {}, cl = (resum.clima[zona] || {}).swe, area = (t.arees_km2[zona] || {}).total;
    var hm3 = function (mm) { return mm * area / 1000; };
    var sets = cl ? rangSets(c, cl, hm3) : [];
    sets.push({ label: 'Temporada ' + nomTemp(t.temporada), data: punts(t, ez.swe, hm3), borderColor: c.neu, backgroundColor: c.neu + '22', fill: 'origin', borderWidth: 2.6, order: 1, degradat: !t.complet });
    dibuixa('g-swe', { type: 'line', data: { datasets: sets }, options: opcions({
      plugins: { legend: { labels: llegendaRang() }, tooltip: tooltipData('hm³') },
      scales: { x: eix(t.temporada), y: { beginAtZero: true, title: { display: true, text: 'hm³' } } } }) });
    var iw = ultimIdx(ez.swe), aa = !t.complet ? araAigua(zona, t.temporada) : null, fr = [], capA = [];
    var ind = (resum.indicadors[t.temporada] || {})[zona] || {};
    if (t.complet) {
      if (ind.data_swe_max) { capA.push('Segons el model ERA5-Land del gràfic, el màxim va ser de ' + num(ind.swe_max_hm3) + '\u00a0hm³, ' + dEl('el', dataLlarga(ind.data_swe_max)) + '.'); }
    } else if (iw >= 0) {
      var ig = ultimDiaGrafic(t, iw), d = dataIdx(t, ig), v = ez.swe[ig], m = cl && climaDia(cl.mitjana, d);
      if (m && m >= 5) {
        capA.push(v < 1 ? 'Segons el model ERA5-Land del gràfic, ' + dEl('el', dataLlarga(d)) + ' gairebé no hi havia aigua a la neu.' :
          'Segons el model ERA5-Land del gràfic, ' + dEl('el', dataLlarga(d)) + ' hi havia un ' + num(100 * v / m) + '\u00a0% de l\'aigua mitjana per aquella data.');
      }
      if (aa) {
        fr.push(aa.hm3 < 0.5 ? 'La xifra d\'ara és ' + (aa.hm3 <= 0 ? 'pràcticament 0' : 'menys d\'1') + '\u00a0hm³ (estimació BETA, Sentinel-2 + estacions, ' + dataCurta(aa.data) + ').' :
          'La xifra d\'ara és de l\'ordre de ' + fmtAprox(aa.hm3) + '\u00a0hm³ (estimació BETA, Sentinel-2 + estacions, ' + dataCurta(aa.data) + ').');
      }
    }
    fr.push('1\u00a0hm³ = mil milions de litres.');
    frases(document.getElementById('swe-frase'), capA);
    frases(document.getElementById('t-swe'), fr);
    dibuixa('g-bal', { type: 'bar', data: { datasets: [
      { label: 'Neu caiguda', data: punts(t, ez.neu), backgroundColor: c.neu, borderWidth: 0, barPercentage: 1, categoryPercentage: 1 },
      { label: 'Neu fosa', data: punts(t, ez.fusio, function (v) { return -v; }), backgroundColor: c.fusio, borderWidth: 0, barPercentage: 1, categoryPercentage: 1 }
    ] }, options: opcions({
      plugins: { legend: { labels: { pointStyle: 'rect' } }, tooltip: { callbacks: {
        title: function (it) { return it.length ? dataLlarga(it[0].parsed.x) : ''; },
        label: function (it) { return it.dataset.label + ': ' + num(Math.abs(it.parsed.y), 1) + '\u00a0mm'; } } } },
      scales: { x: Chart.helpers.merge(eix(t.temporada), { stacked: true, offset: false, grid: { offset: false } }), y: { stacked: true, title: { display: true, text: 'mm' },
                ticks: { callback: function (v, i, tt) { return num(Math.abs(v), tt.some(function (x) { return x.value % 1; }) ? 1 : 0); } } } } }) });
    // Tota la sèrie, des de l'1 d'octubre: el mateix total que «Neu caiguda» al gràfic des del 2000 i al rànquing
    var suma = function (sr) { return (sr || []).reduce(function (a, v) { return v != null ? (a || 0) + v : a; }, null); };
    var sN = suma(ez.neu), sF = suma(ez.fusio);
    frase('k-bal', sN == null ? '' : t.complet ? 'Tota la temporada, des de l\'octubre: ' + num(ind.neu_caiguda_mm != null ? ind.neu_caiguda_mm : sN) + '\u00a0mm d\'aigua en neu caiguda.' :
      'Des de l\'1 d\'octubre: ' + num(sN) + '\u00a0mm d\'aigua en neu caiguda i ' + num(sF || 0) + '\u00a0mm en neu fosa.');
  }

  // ---------- 3. Història des del 2000
  var METRIQUES = [
    { k: 'dies_neu', nom: 'Dies de neu', unitat: 'dies', titol: 'Dies de neu per temporada', mes: 'més', desc: 'Nombre mitjà de dies que un punt de la zona ha estat nevat (de l\'1 d\'octubre al 31 de juliol).' },
    // Landsat sol: té fitxer propi (qualitat/landsat/serie.py) i no s'enganxa mai a Sentinel-2 ni a MODIS (cada satèl·lit
    // veu una mica més o menys de neu, i la unió faria un salt fals)
    { k: 'landsat', nom: 'Neu des del 1984', unitat: '%', unitatPendent: 'punts', beta: true, etiqueta: 'Neu mitjana', titol: 'Neu mitjana de l\'hivern amb Landsat', desc: 'Part del terreny per sobre dels 1.000\u00a0m que està nevada, de mitjana, de l\'1 de novembre al 31 de maig.',
      context: 'La sèrie acaba l\'hivern 2020-21, i només es pot comparar amb ella mateixa: cada satèl·lit veu una mica més o menys de neu.' },
    { k: 'sup_max_km2', nom: 'Superfície màxima', unitat: 'km²', titol: 'Superfície nevada màxima', desc: 'La superfície nevada més gran de la temporada (MODIS i VIIRS).' },
    { k: 'swe_max_hm3', nom: 'Aigua màxima', unitat: 'hm³', titol: 'Màxim d\'aigua a la neu', desc: 'El màxim d\'aigua emmagatzemada a la neu de la temporada (ERA5-Land).' },
    { k: 'neu_caiguda_mm', nom: 'Neu caiguda', unitat: 'mm', titol: 'Neu caiguda (mm d\'aigua)', desc: 'Total de neu caiguda a la temporada, en mm d\'aigua (ERA5-Land).' },
    { k: 'fusio', nom: 'Data de fusió', unitat: '', data: true, titol: 'Data en què es fon la meitat de la neu', desc: 'Primer dia en què la superfície nevada baixa definitivament per sota de la meitat del màxim. Com més amunt, més tard es fon.' },
    { k: 't_hivern', nom: 'Temperatura d\'hivern', unitat: '°C', dec: 1, calor: true, titol: 'Temperatura mitjana de desembre a febrer', desc: 'Temperatura mitjana a 2\u00a0m per sobre dels 1.000\u00a0m, de desembre a febrer (ERA5-Land).' },
    { k: 'isoterma_hivern', nom: 'Isoterma d\'hivern', unitat: 'm', calor: true, nomesTota: true, titol: 'Isoterma de 0\u00a0°C mitjana de desembre a març', desc: 'Altitud mitjana de la isoterma de 0\u00a0°C de desembre a març, sempre amb les mateixes 10 estacions de la XEMA. Només per a tota l\'àrea, des de la temporada 2002-03.',
      // ERA5: qualitat/proves/isoterma_era5.py (hiverns 1959-60 a 2025-26)
      context: 'A llarg termini la pujada estimada és menor, tot i que els intervals se solapen: 53\u00a0m per dècada entre els hiverns de 1959-60 i 2025-26 (interval del 95\u00a0%: de +26 a +79), segons la reanàlisi ERA5.' },
    { k: 'albedo_primavera', nom: 'Albedo de primavera', unitat: '%', unitatPendent: 'punts', dec: 1, titol: 'Albedo mitjà de la neu al març i l\'abril', desc: 'Com més baix, més bruta o envellida és la neu i més de pressa es fon.' }
  ];
  function pintaXipsMetrica() {
    var fila = document.getElementById('h-xips'), x = fila.scrollLeft;      // al mòbil la fila llisca: no ha de tornar al principi
    ambFocus(fila, 'm', function () { fila.innerHTML = METRIQUES.map(function (m) {
      return '<button type="button" class="xip" style="--c: var(--neu)" data-m="' + m.k + '" aria-pressed="' + (m.k === metrica) + '">' + m.nom + '</button>';
    }).join(''); });
    fila.scrollLeft = x;
    // Amb un enllaç a un indicador («#indicador=t_hivern»), al mòbil el botó encès quedava fora de la pantalla
    if (metrica !== METRIQUES[0].k && fila.scrollWidth > fila.clientWidth) {
      var b = fila.querySelector('[aria-pressed="true"]'), rb = b && b.getBoundingClientRect(), rf = fila.getBoundingClientRect();
      if (b && (rb.left < rf.left || rb.right > rf.right - 28)) { fila.scrollLeft += rb.left - rf.left - 16; }
    }
  }
  document.getElementById('h-xips').addEventListener('click', function (e) {
    var b = e.target.closest('.xip'); if (!b) { return; }
    metrica = b.dataset.m; pintaXipsMetrica(); pintaHistoria(selZ.value, Number(selT.value)); if (desaTria) { desaTria(); }
  });
  // Landsat només es baixa quan es tria el seu botó. Una càrrega fallida no es desa: el botó de l'avís la torna a provar
  var landsat = null;
  function carregaLandsat() {
    var refes = function () { if (metrica === 'landsat') { pintaHistoria(selZ.value, Number(selT.value)); } };
    var avis = document.getElementById('h-error'); if (avis) { avis.remove(); }
    if (carregaLandsat.va) { return; }
    carregaLandsat.va = true;
    carrega('dades/clima/landsat.json').then(function (d) { carregaLandsat.va = false; landsat = d.hiverns; refes(); }, function (e) {
      carregaLandsat.va = false; console.warn('clima: landsat', e);
      if (metrica !== 'landsat') { return; }
      var d = avisError('No s\'ha pogut carregar la sèrie de Landsat.', carregaLandsat); d.id = 'h-error';
      var th = document.getElementById('t-hist'); th.parentNode.insertBefore(d, th);
    });
  }
  function filesHistoria(m, z) {
    if (m.k === 'landsat') {
      return (landsat || []).map(function (h) { var v = h.zones[z] || {}; return { a: h.temporada, v: v.pct == null ? null : v.pct, marge: v.marge, imatges: v.imatges, complet: true }; });
    }
    return resum.temporades.map(function (a) {
      var ind = (resum.indicadors[a] || {})[z] || {};
      return { a: a, v: valorMetrica(m, ind, a), complet: ind.complet };
    });
  }
  // Dates com a dia de l'any comptat des de l'1 de gener de l'any de la fusió
  function valorMetrica(m, ind, a) {
    var v = ind && ind[m.k];
    if (m.k === 'dies_neu' && ind && !ind.complet && ind.dies_neu_precis != null) { return ind.dies_neu_precis; }
    if (v == null) { return null; }
    if (m.data) { var d = parseData(v); return Math.round((d - new Date(a + 1, 0, 1)) / 86400000); }
    return v;
  }
  function textMetrica(m, v, a, parcial) {
    if (v == null) { return '–'; }
    if (parcial && m.k === 'dies_neu') { return diesAmbUnitat(v); }
    if (m.data) { return dataCurta(new Date(a + 1, 0, 1 + v).getTime()); }
    return num(v, m.dec) + (m.unitat ? ' ' + m.unitat : '');
  }
  function tendencia(xs, ys) {      // pendent de Sen + test de Mann-Kendall
    var n = xs.length; if (n < 5) { return null; }
    // Pendent de Sen (Sen 1968): mediana de les pendents entre cada parell d'anys; terme independent = mediana de y − b·x
    var mediana = function (v) { var o = v.slice().sort(function (p, q) { return p - q; }), m = o.length >> 1; return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2; };
    var s = 0, pend = [], i, j;
    for (i = 0; i < n - 1; i++) { for (j = i + 1; j < n; j++) { s += Math.sign(ys[j] - ys[i]); if (xs[j] !== xs[i]) { pend.push((ys[j] - ys[i]) / (xs[j] - xs[i])); } } }
    var b = mediana(pend), a = mediana(ys.map(function (y, k) { return y - b * xs[k]; }));
    var vs = n * (n - 1) * (2 * n + 5) / 18, z = s > 0 ? (s - 1) / Math.sqrt(vs) : s < 0 ? (s + 1) / Math.sqrt(vs) : 0;
    // Interval del 95 % del pendent de Sen (Gilbert 1987): entre les pendents ordenades, a ±1,96·√var(S) del centre
    var ord = pend.slice().sort(function (p, q) { return p - q; }), Cg = 1.96 * Math.sqrt(vs);
    var m1 = Math.floor((ord.length - Cg) / 2), m2 = Math.ceil((ord.length + Cg) / 2);   // m2 amunt: arrodonit avall, l'interval surt massa estret
    var lo = m1 >= 1 ? ord[m1 - 1] : null, hi = m2 < ord.length ? ord[m2] : null;
    return { b: b, a: a, z: z, lo: lo, hi: hi };
  }
  function pintaHistoria(zona, triat) {
    var m = METRIQUES.filter(function (x) { return x.k === metrica; })[0], c = colors();
    var z = m.nomesTota ? ZONA_TOTA : zona;
    var escollit = (resum.indicadors[triat] || {})[z] || {};
    estatHistoria(m, z, triat, escollit);
    // Dos trossos: el traductor (es/en) troba el títol sencer i el nom de la zona per separat
    var ht = document.getElementById('h-titol'); ht.textContent = '';
    span(ht, m.titol); span(ht, ' · ' + netejaNom(z));
    document.getElementById('g-hist').setAttribute('data-a11y-base', '');   // comu.js hi llegeix el títol de l'indicador triat
    // L'etiqueta es posa i es treu: amagada, el text de l'ajuda i de la descripció del gràfic («… BETA») la llegiria igual
    var beta = document.getElementById('h-beta');
    if (beta && !m.beta) { beta.remove(); }
    if (!beta && m.beta) {
      document.getElementById('h-titol').insertAdjacentHTML('afterend', ' <a class="beta" id="h-beta" href="com-funciona.html#estat-validacio" title="Estimació encara no validada. Mira l\'estat de validació de cada dada.">BETA</a>');
    }
    document.getElementById('h-lab').hidden = m.k === 'landsat';      // el laboratori no té aquesta sèrie
    var avis = document.getElementById('h-error'); if (avis) { avis.remove(); }
    var files = filesHistoria(m, z);
    if (!files.length) {      // Landsat encara no ha arribat
      if (grafics['g-hist']) { grafics['g-hist'].destroy(); delete grafics['g-hist']; }
      ['h-franges', 'h-frase', 't-hist', 'h-records', 'h-llegenda', 'h-avis'].forEach(function (id) { document.getElementById(id).textContent = ''; }); document.getElementById('h-franges-peu').hidden = true;
      carregaLandsat(); return;
    }
    // Una sèrie que comença més tard (isoterma) es dibuixa des de la primera temporada amb dades: ni buits ni tendència abans
    while (files.length && files[0].v == null) { files.shift(); }
    var completes = files.filter(function (f) { return f.complet && f.v != null; });
    var mitj = mitjana(completes.map(function (f) { return f.v; }));
    var tr = tendencia(completes.map(function (f) { return f.a; }), completes.map(function (f) { return f.v; }));
    // Cada barra es compara amb la línia de tendència d'aquell any (si no n'hi ha, amb la mitjana):
    // per sobre = blau, per sota = taronja. Per a temperatura i isoterma, al revés.
    var color = function (f) {
      if (f.v == null) { return 'transparent'; }
      if (!f.complet) { return c.gris + '88'; }
      var ref = tr ? tr.a + tr.b * f.a : mitj;
      var alt = f.v >= ref, bo = m.calor ? !alt : alt;
      return (bo ? c.fred : c.calid) + (f.a === triat ? '' : 'b0');
    };
    var minY = null;
    if (m.k === 't_hivern' || m.k === 'isoterma_hivern' || m.k === 'albedo_primavera' || m.data) {
      var vals = completes.map(function (f) { return f.v; });
      if (vals.length) { var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals); minY = lo - (hi - lo) * 0.25; }
    }
    var sets = [{ type: 'bar', label: m.etiqueta || m.nom, data: files.map(function (f) { return { x: nomTemp(f.a), y: f.v }; }),
                  backgroundColor: files.map(color), borderColor: files.map(function (f) { return f.a === triat ? c.text : 'transparent'; }),
                  borderWidth: files.map(function (f) { return f.a === triat ? 2 : 0; }), borderRadius: 3, order: 2 }];
    if (tr) {
      sets.push({ type: 'line', label: 'Tendència', data: files.map(function (f) { return { x: nomTemp(f.a), y: tr.a + tr.b * f.a }; }),
                  borderColor: c.text, borderDash: [6, 4], borderWidth: 1.6, pointRadius: 0, order: 1 });
    }
    if (m.k === 'landsat') {      // marge per falta d'imatges: una ratlla fina damunt de cada barra
      sets.push({ type: 'bar', label: 'Marge', data: files.map(function (f) { return { x: nomTemp(f.a), y: [Math.max(0, f.v - f.marge), f.v + f.marge] }; }),
                  backgroundColor: c.text + '99', barThickness: 1.5, grouped: false, order: 0, amagaTooltip: true });
    }
    // Els hiverns d'abans del 2000 no són al selector de temporades: no es poden triar
    var triable = function (a) { return resum.temporades.indexOf(a) >= 0; };
    dibuixa('g-hist', { data: { labels: files.map(function (f) { return nomTemp(f.a); }), datasets: sets }, options: opcions({
      interaction: { mode: 'index', intersect: false },
      // Tocar una barra tria aquella temporada per a tota la pàgina. Amb el dit, el primer toc només mostra el valor
      // (globus) i el segon toc a la mateixa barra la tria; abans cada toc canviava la temporada i el globus no es veia.
      // La pàgina es redibuixa fora del gestor d'esdeveniments de Chart.js (destruir el gràfic a dins donava error).
      onClick: function (e, els) {
        if (!els.length) { return; }
        var i = els[0].index, cv = document.getElementById('g-hist');
        if ((cv.$tactil && cv.$abans !== i) || !triable(files[i].a)) { return; }
        setTimeout(function () { selT.value = files[i].a; avisaCanvi(selT); }, 0);
      },
      plugins: { legend: { display: false }, tooltip: { filter: function (it) { return !it.dataset.amagaTooltip; }, footerFont: { weight: '500', size: 11.5 }, footerMarginTop: 6, callbacks: {
        footer: function (it) { return document.getElementById('g-hist').$tactil && it.length && files[it[0].dataIndex].a !== triat && triable(files[it[0].dataIndex].a) ? 'Toca-la de nou per triar aquesta temporada' : ''; },
        title: function (it) { var f = files[it[0].dataIndex]; return 'Temporada ' + nomTemp(f.a) + (f.complet ? '' : ' (en curs)'); },
        label: function (it) {
          var f = files[it.dataIndex], tx = it.dataset.label + ': ' + textMetrica(m, it.parsed.y, f.a, !f.complet && it.dataset.type === 'bar');
          return f.marge != null && it.dataset.type === 'bar' ? [tx + ' (±' + num(f.marge) + ')', 'Dies amb imatge clara: ' + f.imatges] : tx;
        } } } },
      scales: { x: { type: 'category', ticks: { autoSkip: true, maxRotation: 0, autoSkipPadding: 8 } },
                y: { min: minY == null ? undefined : (m.k === 'isoterma_hivern' ? Math.floor(minY / 100) * 100 : Math.floor(minY)), beginAtZero: minY == null,
                     title: { display: !!m.unitat || m.data, text: m.data ? 'Data de fusió' : m.unitat },
                     ticks: { callback: function (v) { return m.data ? dataCurta(new Date(2001, 0, 1 + v).getTime()) : num(v, m.dec && Math.abs(v) < 10 ? 1 : 0); } } } } }) });

    // Franges de color (una per temporada) i rècords
    var fr = document.getElementById('h-franges');
    var lo2 = Math.min.apply(null, completes.map(function (f) { return f.v; })), hi2 = Math.max.apply(null, completes.map(function (f) { return f.v; }));
    fr.innerHTML = files.map(function (f) {
      if (f.v == null) { return '<i></i>'; }
      if (!f.complet) { return '<i title="' + nomTemp(f.a) + ' (en curs): ' + textMetrica(m, f.v, f.a, true) + '" style="background:' + c.gris + '88"></i>'; }
      var k = hi2 > lo2 ? (f.v - mitj) / Math.max(hi2 - mitj, mitj - lo2) : 0; if (m.calor) { k = -k; }
      var col = k >= 0 ? 'rgba(31,111,235,' + (0.12 + 0.85 * k) + ')' : 'rgba(232,89,12,' + (0.12 - 0.85 * k) + ')';
      return '<i title="' + nomTemp(f.a) + ': ' + textMetrica(m, f.v, f.a) + '" style="background:' + col + '"></i>';
    }).join('') + '<span>' + (files.length ? nomTemp(files[0].a) : '') + '</span><span>' + nomTemp(files[files.length - 1].a) + '</span>';

    // Cada frase en un <span> propi perquè el traductor (es/en) les trobi senceres al diccionari
    var cap = [], vist = [m.desc], notes = [];   // cap: el resultat, damunt del gràfic; vist: el que cal per llegir-lo; notes: com es calcula, plegat
    if (m.k === 'landsat') {
      vist.push('La ratlla fina és el marge per falta d\'imatges clares: de mitjana, ±' + num(mitjana(files.map(function (f) { return f.marge; }))) + ' punts.');
      vist.push('Si les ratlles de dos hiverns se solapen, no es pot dir quin va tenir més neu.');
    }
    if (tr) {
      var perDecada = tr.b * 10, clar = Math.abs(tr.z) >= 1.96;
      var tx = m.data ? (Math.abs(Math.round(perDecada)) + ' dies ' + (perDecada < 0 ? 'abans' : 'més tard'))
                      : (num(Math.abs(perDecada), m.dec || (Math.abs(perDecada) < 10 ? 1 : 0)) + ' ' + (m.unitatPendent || m.unitat) + (perDecada < 0 ? ' menys' : ' més'));
      var dec = m.dec || (Math.abs(perDecada) < 10 ? 1 : 0), zero = function (v) { return Number(Math.abs(v).toFixed(m.data ? 0 : dec)) === 0; }, sg = function (v) { return (zero(v) ? '' : v < 0 ? '−' : '+') + num(Math.abs(v), dec); };
      // Un límit de l'interval que s'arrodoniria a zero surt amb més decimals: «de −18 a 0» semblava que arribés al zero
      var sgl = function (v) { var q = dec; while (q < dec + 2 && v && Number(Math.abs(v).toFixed(q)) === 0) { q++; } return Number(Math.abs(v).toFixed(q)) === 0 ? '0' : (v < 0 ? '−' : '+') + num(Math.abs(v), q); };
      // Significativa, però amb l'interval que arriba al zero (l'escrivim just a sota): la frase ho ha de dir, o es contradiuen
      var tocaZero = tr.lo != null && tr.hi != null && tr.lo * tr.hi <= 0;
      var anys = ' (' + completes[0].a + '–' + (completes[completes.length - 1].a + 1) + ').';
      cap.push(zero(perDecada) ? 'Tendència: pràcticament cap canvi' + anys : 'Tendència: ' + tx + ' per dècada' + anys,
               clar ? (tocaZero ? 'És significativa (95\u00a0%), però per poc, i el període és curt.' : 'És significativa (95\u00a0%), però el període és curt.') : 'No és estadísticament clara: podria no haver-hi cap canvi de fons.');
      if (tr.lo != null && tr.hi != null) { notes.push('Interval del 95\u00a0% del pendent: de ' + sgl(tr.lo * 10) + ' a ' + sgl(tr.hi * 10) + (m.data ? ' dies' : ' ' + (m.unitatPendent || m.unitat)) + ' per dècada.'); }
      notes.push(clar ? 'Prova de Mann-Kendall. Amb uns 25 anys no es pot separar d\'oscil·lacions naturals que duren decennis.' : '',
                  m.context || '');
    }
    if (m.k === 'sup_max_km2') { vist.push(notaMaximS2(z)); }
    if (m.k === 'isoterma_hivern' || m.k === 'albedo_primavera') { vist.unshift('L\'eix no comença a zero: les barres exageren les diferències entre anys.'); }
    frases(document.getElementById('h-avis'), vist);
    frases(document.getElementById('h-frase'), cap);
    // Llegenda curta sota les barres: què vol dir cada color
    var lle = document.getElementById('h-llegenda'); lle.textContent = '';
    [[c.fred + 'b0', m.calor ? 'més fred que la tendència' : m.data ? 'més tard que la tendència' : 'per sobre de la tendència'], [c.calid + 'b0', m.calor ? 'més càlid que la tendència' : m.data ? 'més aviat que la tendència' : 'per sota de la tendència'],
      ['', 'tendència'], files.some(function (f) { return !f.complet && f.v != null; }) && [c.gris + '88', 'en curs']].filter(Boolean).forEach(function (x) {
      var e = span(lle, x[1]), q = document.createElement('i'); if (x[0]) { q.style.background = x[0]; } else { q.className = 'ratlla'; } e.insertBefore(q, e.firstChild);
    });
    document.getElementById('h-franges-peu').hidden = false;
    frases(document.getElementById('t-hist'), notes);
    var ord = completes.slice().sort(function (p, q) { return q.v - p.v; });
    var rec = document.getElementById('h-records');
    if (!ord.length) { rec.innerHTML = ''; return; }
    var max = ord[0], min = ord[ord.length - 1];
    var etM = m.data ? 'La més tardana' : m.calor ? 'La més alta' : 'La que més', etm = m.data ? 'La més primerenca' : m.calor ? 'La més baixa' : 'La que menys';
    var actual = files.filter(function (f) { return f.a === triat; })[0];
    var pos = actual && actual.complet && actual.v != null ? ord.filter(function (f) { return f.v > actual.v; }).length + 1 : null;
    var ambMarge = function (f) { return textMetrica(m, f.v, f.a) + (f.marge != null ? ' ± ' + num(f.marge) : ''); };
    // Empats: totes les temporades amb el mateix valor escrit. Landsat: si els marges se solapen, no se'n pot dir una de sola
    var quines = function (f) {
      if (m.k === 'landsat') { return nomTemp(f.a) + (completes.some(function (g) { return g !== f && Math.abs(g.v - f.v) <= g.marge + f.marge; }) ? ' <span>(dins del marge, no és l\'única)</span>' : ''); }
      return completes.filter(function (g) { return textMetrica(m, g.v, 2000) === textMetrica(m, f.v, 2000); }).map(function (g) { return nomTemp(g.a); }).join(' · ');
    };
    rec.innerHTML = [
      [etM, quines(max), ambMarge(max)],
      [etm, quines(min), ambMarge(min)],
      ['Mitjana ' + completes[0].a + '–' + (completes[completes.length - 1].a + 1), '', textMetrica(m, m.data ? Math.round(mitj) : mitj, 2000)],
      // Landsat: sense posició (els marges se solapen) i sense targeta si la temporada triada no és a la sèrie
      m.k === 'landsat' ? actual && ['Temporada ' + nomTemp(triat), '', ambMarge(actual)] : ['Temporada ' + nomTemp(triat), pos ? pos + 'a de ' + ord.length : (actual && !actual.complet ? 'en curs' : ''), m.data && actual && !actual.complet ? '–' : textMetrica(m, actual && actual.v, triat, actual && !actual.complet)]
    ].filter(Boolean).map(function (r) { return '<div class="record"><span class="et">' + r[0] + '</span><b>' + r[2] + '</b><span class="det">' + r[1] + '</span></div>'; }).join('');
    if (m.k === 'dies_neu') {
      var ref = rec.children[2].querySelector('.det');
      ref.setAttribute('translate', 'no');
      ref.textContent = local('Temporades completes', 'Temporadas completas', 'Full seasons');
    }
    if (actual && !actual.complet && escollit[TALL[m.k]]) {
      var detall = rec.lastChild.querySelector('.det');
      detall.setAttribute('translate', 'no');
      detall.textContent = fins(escollit[TALL[m.k]]);
    }
  }

  // ---------- 4. Isoterma de 0 °C i temperatura
  function suau(pts, sigmaDies) {
    var DIA = 86400000, v = pts.filter(function (p) { return p.y != null; });
    return pts.map(function (p) {
      var s = 0, w = 0;
      v.forEach(function (q) { var d = (q.x - p.x) / (sigmaDies * DIA); if (Math.abs(d) <= 2.5) { var k = Math.exp(-0.5 * d * d); s += k * q.y; w += k; } });
      return { x: p.x, y: w > 0.6 ? Math.round(s / w) : null, real: p.y };
    });
  }
  function suauDec(pts, sigmaDies) {   // com suau() però sense arrodonir (temperatures)
    var DIA = 86400000, v = pts.filter(function (p) { return p.y != null; });
    return pts.map(function (p) {
      if (p.y == null) { return p; }
      var s = 0, w = 0;
      v.forEach(function (q) { var d = (q.x - p.x) / (sigmaDies * DIA); if (Math.abs(d) <= 2.5) { var k = Math.exp(-0.5 * d * d); s += k * q.y; w += k; } });
      return { x: p.x, y: s / w, real: p.y };
    });
  }
  function pintaIsoterma(t, zona, c) {
    var xs = t.xema && t.xema.isoterma, buit = document.getElementById('iso-buit');
    var sets = [], tieneIso = xs && xs.some(function (x) { return x != null; });
    buit.hidden = !!tieneIso;
    var pIso = tieneIso ? punts(t, xs) : [];
    if (tieneIso) {
      var ultIso = Math.max.apply(null, pIso.map(function (p) { return p.y != null ? p.x : 0; }));   // la corba no passa de l'últim dia amb dada
      sets.push({ label: 'Isoterma 0\u00a0°C (diària)', data: pIso, borderColor: c.calid + '55', backgroundColor: c.calid + '55', borderWidth: 1, order: 3, spanGaps: false });
      sets.push({ label: 'Isoterma 0\u00a0°C (suavitzada)', data: suau(pIso, 3).filter(function (p) { return p.x <= ultIso; }).map(function (p) { return { x: p.x, y: p.y }; }), borderColor: c.calid, backgroundColor: c.calid, borderWidth: 2.4, order: 1, spanGaps: true });
      var clI = (resum.clima[ZONA_TOTA] || {}).isoterma;
      if (clI) {
        sets.push({ label: 'Isoterma mitjana ' + periodeIso(), data: suau(puntsClima(t.temporada, clI.mitjana), 5).map(function (p) { return { x: p.x, y: p.y }; }), borderColor: c.gris, borderDash: [6, 4], borderWidth: 1.4, order: 2, spanGaps: true });
      }
    }
    // Cota de neu de la pàgina principal (Sentinel-2)
    var cota = [];
    if (serieS2) {
      var ini = new Date(t.temporada, 10, 1).getTime(), fi = new Date(t.temporada + 1, 5, 1).getTime();
      serieS2.dies.forEach(function (d) {
        var x = parseData(d.data).getTime(), r = d.zones[zona];
        if (x < ini || x > fi || !r) { return; }
        if (r.cota != null && r.pct_nevat != null && r.pct_nevat >= 2 && (r.r2 == null || r.r2 >= 0.7)) { cota.push({ x: x, y: r.cota }); }
      });
    }
    if (cota.length) {
      sets.push({ label: 'Cota de neu (Sentinel-2)', data: cota, borderColor: c.neu, backgroundColor: c.neu, borderWidth: 2.4,
                  pointRadius: 3, pointHoverRadius: 5, order: 0, spanGaps: true });
    }
    if (!tieneIso && cota.length) { buit.hidden = true; }
    dibuixa('g-iso', { type: 'line', data: { datasets: sets }, options: opcions({
      plugins: { tooltip: tooltipData('m') },
      scales: { x: eix(t.temporada), y: { min: 0, suggestedMax: 4000, title: { display: true, text: 'Altitud (m)' } } } }) });
    var txt = [], capI = [];
    if (tieneIso) {
      var hivern = pIso.filter(function (p) { var mm = new Date(p.x).getMonth(); return p.y != null && (mm === 11 || mm <= 1); });
      var alts = hivern.filter(function (p) { return p.y >= 2500; }).length;
      var mI = mitjana(pIso.map(function (p) { return p.y; }));
      var kI = clI ? contraClima(pIso, puntsClima(t.temporada, clI.mitjana)) : null, dI = kI ? Math.round(kI.d) : 0;
      capI.push('Isoterma mitjana ' + (t.complet ? 'de novembre a maig: ' : 'des de l\'1 de novembre: ') + num(mI) + '\u00a0m' + (!kI ? '' : dI === 0 ? ', com la mitjana dels mateixos dies' : ', ' + num(Math.abs(dI)) + '\u00a0m més ' + (dI > 0 ? 'amunt' : 'avall') + ' que la mitjana dels mateixos dies') + '.');
      if (hivern.length) { txt.push('De desembre a febrer, ' + alts + (alts === 1 ? ' dia' : ' dies') + ' amb la isoterma a ' + num(2500) + '\u00a0m o més amunt, de ' + hivern.length + ' amb dades (els dies amb inversió tèrmica no en tenen).'); }
      if (t.xema.estacions) { txt.push('La isoterma es calcula amb ' + t.xema.estacions.length + ' estacions XEMA (' + num(t.xema.estacions[0][2]) + '–' + num(t.xema.estacions[t.xema.estacions.length - 1][2]) + '\u00a0m).'); }
      if (cota.length) { txt.push('La cota de neu de Sentinel-2 (on més de la meitat del terreny és nevat) ha estat de mitjana ' + num(mitjana(cota.map(function (p) { return p.y; }))) + '\u00a0m (' + cota.length + (cota.length === 1 ? ' imatge' : ' imatges') + ').'); }
    } else if (!cota.length) {
      document.getElementById('iso-buit-t').textContent = t.complet ? 'La isoterma comença la temporada 2002-03: abans no hi havia prou estacions.' : 'Encara no hi ha dades de les estacions per a aquesta temporada.';
    }
    if (!cota.length && t.temporada < 2017) { txt.push('La cota de neu de Sentinel-2 només existeix des de la temporada 2017-18.'); }
    frases(document.getElementById('iso-frase'), capI);
    frases(document.getElementById('t-iso'), txt);

    var ez = (t.era5 || {})[zona] || {}, clT = (resum.clima[zona] || {}).t;
    var setsT = clT ? rangSets(c, clT) : [];
    setsT.push({ label: 'Temporada ' + nomTemp(t.temporada), data: suauDec(punts(t, ez.t), 2), borderColor: c.calid, backgroundColor: c.calid, borderWidth: 2, order: 1 });
    dibuixa('g-temp', { type: 'line', data: { datasets: setsT }, options: opcions({
      plugins: { legend: { labels: llegendaRang() }, tooltip: tooltipData('°C', 1) },
      scales: { x: eix(t.temporada), y: { title: { display: true, text: '°C' }, ticks: { callback: function (v) { return num(v, v % 1 ? 1 : 0); } }, grid: { color: function (ctx) { return ctx.tick && ctx.tick.value === 0 ? c.suau : c.reixa; } } } } }) });
    var kT = clT ? contraClima(punts(t, ez.t), puntsClima(t.temporada, clT.mitjana)) : null;
    frase('k-temp', kT ? (t.complet ? 'Tota la temporada: ' : 'Aquesta temporada, fins ara: ') + num(kT.m, 1) + '\u00a0°C de mitjana, ' +
      (Math.abs(kT.d) < 0.25 ? 'com la mitjana dels mateixos dies.' : num(Math.abs(kT.d), 1) + '\u00a0°C ' + (kT.d < 0 ? 'més fred' : 'més càlid') + ' que la mitjana dels mateixos dies.') : '');
  }

  // ---------- 5. Fusió i albedo
  function pintaFusio(t, zona, c) {
    // Fins que la temporada en curs no ha perdut gairebé tota la neu a la primavera, la taula ensenya l'última de completa
    var aF = t.temporada, indT = (resum.indicadors[aF] || {})[ZONA_TOTA] || {};
    var fonent = t.complet || (indT.vel_fusio_km2_dia != null && t.actualitzat >= (aF + 1) + '-03-01');
    if (!fonent) { aF = resum.temporades.filter(function (a) { return a < t.temporada && ((resum.indicadors[a] || {})[ZONA_TOTA] || {}).complet; }).pop() || aF; }
    var ind = resum.indicadors[aF] || {}, prov = aF === t.temporada && !t.complet;
    // La conclusió de la taula: quan va quedar la neu a la meitat a la zona triada, contra la mitjana de les temporades completes
    var mF = { k: 'fusio', data: true }, vF = valorMetrica(mF, ind[zona] || {}, aF), capF = [];
    if (vF != null && !prov) {
      var mitF = Math.round(mitjana(resum.temporades.map(function (a) { var x = (resum.indicadors[a] || {})[zona] || {}; return x.complet ? valorMetrica(mF, x, a) : null; }))), dF = vF - mitF;
      capF.push('Temporada ' + nomTemp(aF) + ': la neu va quedar a la meitat del màxim ' + dEl('el', dataLlarga(ind[zona].fusio)) + (dF === 0 ? ', com la mitjana.' : ', ' + Math.abs(dF) + (Math.abs(dF) === 1 ? ' dia ' : ' dies ') + (dF < 0 ? 'abans' : 'més tard') + ' que la mitjana.'));
    }
    frases(document.getElementById('f-frase'), capF);
    // «Temporada …» només si la conclusió, que ja la diu, no hi és
    frases(document.getElementById('f-temp'), aF === t.temporada ? (capF.length ? [] : ['Temporada ' + nomTemp(aF)]) :
      ['Dates de la temporada ' + nomTemp(aF) + ', l\'última completa.', 'Les de la temporada ' + nomTemp(t.temporada) + ' sortiran aquí quan la neu es fongui, a la primavera.']);
    document.getElementById('f-files').innerHTML = resum.zones.map(function (z) {
      var r = ind[z] || {};
      var dc = function (d) { return d ? dataCurta(d) + (prov ? '*' : '') : '–'; };   // temporada en curs: dates provisionals
      return '<tr data-z="' + z.replace(/"/g, '&quot;') + '"' + (z === zona ? ' class="triada"' : '') + '><td>' + netejaNom(z) + '</td>' +
        '<td class="n">' + dc(r.data_max) + '</td><td class="n">' + dc(r.data_swe_max) + '</td><td class="n">' + dc(r.fusio) + '</td>' +
        '<td class="n">' + (r.vel_fusio_km2_dia != null ? num(r.vel_fusio_km2_dia, r.vel_fusio_km2_dia < 10 ? 1 : 0) + '\u00a0km²/dia' : '–') + '</td>' +
        '<td class="n">' + (r.fusio_mm_dia != null ? num(r.fusio_mm_dia, 1) + '\u00a0mm/dia' : '–') + '</td><td class="n">' + dc(r.fi_neu_swe) + '</td></tr>';
    }).join('');
    document.getElementById('f-prov').hidden = !prov;
    plegaFusio();
    var mz = t.modis.zones[zona] || {}, cl = (resum.clima[zona] || {}).albedo, sets = [];
    if (cl) { sets.push({ label: 'Mitjana ' + periode(), data: puntsClima(t.temporada, cl.mitjana), borderColor: c.gris, borderDash: [6, 4], borderWidth: 1.6, order: 2 }); }
    sets.push({ label: 'Temporada ' + nomTemp(t.temporada), data: punts(t, mz.albedo), borderColor: c.neu, backgroundColor: c.neu, borderWidth: 2.4, order: 1 });
    dibuixa('g-alb', { type: 'line', data: { datasets: sets }, options: opcions({
      plugins: { tooltip: tooltipData('%', 1) },
      scales: { x: eix(t.temporada), y: { suggestedMin: 30, suggestedMax: 90, title: { display: true, text: '%' } } } }) });
    var kA = cl ? contraClima(punts(t, mz.albedo), puntsClima(t.temporada, cl.mitjana)) : null;
    // Per sota del 40 % (al desembre del 2000–2023 la mitjana anava del 50 al 65 %) és més probable un efecte del sensor
    // (poca neu, sol baix, píxels barrejats) que neu bruta: la conclusió és que no n'hi ha, i la xifra va a la nota
    var poc = kA && kA.m < 40, dif = kA ? (Math.abs(kA.d) < 1 ? 'com la mitjana dels mateixos dies.' : num(Math.abs(kA.d)) + (Math.round(Math.abs(kA.d)) === 1 ? ' punt ' : ' punts ') + (kA.d < 0 ? 'per sota' : 'per sobre') + ' de la mitjana dels mateixos dies.') : '';
    frase('k-alb', poc ? 'L\'albedo d\'aquesta temporada no és prou fiable per treure\'n cap conclusió.' : kA ? (t.complet ? 'Tota la temporada: ' : 'Aquesta temporada, fins ara: ') + 'albedo mitjà del ' + num(kA.m) + '\u00a0%, ' + dif : '');
    var av = document.getElementById('alb-avis'); av.hidden = !poc;
    frases(av, poc ? ['Surt un albedo mitjà del ' + num(kA.m) + '\u00a0%, ' + dif, 'Per sota del 40\u00a0% és més probable un efecte del sensor que no pas neu bruta: amb poca neu i el sol baix, el píxel de 500\u00a0m barreja neu, roca i ombra.'] : []);
  }
  document.getElementById('f-files').addEventListener('click', function (e) {
    var tr = e.target.closest('tr[data-z]'); if (!tr) { return; }
    selZ.value = tr.dataset.z; avisaCanvi(selZ);
  });
  // Al mòbil, vuit targetes ocupaven dues pantalles: es veu la zona triada i un botó desplega les altres
  var fusObert = false, mqFus = window.matchMedia('(max-width: 700px)'), bFus = document.getElementById('f-mes');
  function plegaFusio() {
    [].forEach.call(document.getElementById('f-files').rows, function (tr) { tr.hidden = mqFus.matches && !fusObert && !tr.classList.contains('triada'); });
    bFus.hidden = !mqFus.matches;
    bFus.textContent = fusObert ? 'Mostra només la zona triada' : 'Mostra totes les zones';
    bFus.setAttribute('aria-expanded', fusObert ? 'true' : 'false');
  }
  bFus.addEventListener('click', function () { fusObert = !fusObert; plegaFusio(); });
  if (mqFus.addEventListener) { mqFus.addEventListener('change', plegaFusio); }

  // «Compara» obre el laboratori amb la temporada triada (la zona la posa comu.js). Sentinel-2 comença el 2017 i
  // l'estimació d'aigua el 2021: en una temporada anterior es treuen, perquè el laboratori hi posaria la d'ara
  document.addEventListener('click', function (e) {
    var l = e.target.closest && e.target.closest('a.boto-lab[data-zona]'); if (!l || l.id === 'h-lab') { return; }
    var h = l.dataset.base || (l.dataset.base = l.getAttribute('href')), a = Number(selT.value);
    if (selT.selectedIndex > 0) {
      h = h.replace(/c=([^&]+)/, function (x, c) {
        return 'c=' + c.split('~').filter(function (v) { return /^s2_/.test(v) ? a >= 2017 : /^alta_/.test(v) ? a >= 2021 : true; }).join('~').replace(/\.a1(?=~|$)/g, '.' + (a - 1)).replace(/\.a(?=~|$)/g, '.' + a);
      });
    }
    l.setAttribute('href', h);
  }, true);

  // ---------- 6. Rànquing
  var COLS = [
    { k: 'dies_neu', nom: 'Dies de neu', f: function (v) { return num(v); } },
    { k: 'sup_max_km2', nom: 'Sup. màxima', f: function (v) { return num(v) + '\u00a0km²'; } },
    { k: 'swe_max_hm3', nom: 'Aigua màxima', f: function (v) { return num(v) + '\u00a0hm³'; } },
    { k: 'neu_caiguda_mm', nom: 'Neu caiguda', f: function (v) { return num(v) + '\u00a0mm'; } },
    { k: 'fusio', nom: 'Meitat fosa', data: true },
    { k: 't_hivern', nom: 'T hivern', f: function (v) { return num(v, 1) + '\u00a0°C'; } }
  ];
  document.getElementById('r-cap').addEventListener('click', function (e) {
    var th = e.target.closest('th[data-k]'); if (!th) { return; }
    if (ordre.col === th.dataset.k) { ordre.desc = !ordre.desc; } else { ordre.col = th.dataset.k; ordre.desc = th.dataset.k !== 't_hivern'; }
    pintaRanquing(selZ.value, Number(selT.value));
  });
  document.getElementById('r-files').addEventListener('click', function (e) {
    var tr = e.target.closest('tr[data-a]'); if (!tr) { return; }
    selT.value = tr.dataset.a; avisaCanvi(selT);
    // La taula es refà i el botó premut desapareix: el focus va amb la pantalla, al títol del bloc on porta (si no, amb teclat es tornava a dalt de tot)
    var h = document.querySelector('#context h2'); h.tabIndex = -1; h.focus({ preventScroll: true });
    document.getElementById('context').scrollIntoView({ behavior: 'smooth' });
  });
  // Al mòbil, el rànquing (26 temporades) ocupava gairebé tres pantalles: es veuen les 10 primeres, la temporada triada
  // i la que està en curs, amb un botó per desplegar-les totes. A l'ordinador, sempre totes.
  var rankObert = false, mqRank = window.matchMedia('(max-width: 700px)'), bRank = document.getElementById('r-mes');
  function plegaRanquing() {
    var files = document.getElementById('r-files').rows, mob = mqRank.matches, plegar = mob && !rankObert && files.length > 12;
    [].forEach.call(files, function (tr, i) { tr.hidden = plegar && i >= 10 && !tr.classList.contains('triada') && !tr.classList.contains('en-curs'); });
    if (!bRank) { return; }
    bRank.hidden = !mob || files.length <= 12;
    bRank.textContent = rankObert ? "Mostra'n menys" : 'Mostra totes les temporades';
    bRank.setAttribute('aria-expanded', rankObert ? 'true' : 'false');
  }
  if (bRank) {
    bRank.addEventListener('click', function () {
      rankObert = !rankObert; plegaRanquing();
      if (!rankObert) { document.getElementById('ranquing').scrollIntoView({ block: 'start' }); }
    });
  }
  if (mqRank.addEventListener) { mqRank.addEventListener('change', plegaRanquing); }
  // El màxim de la temporada en curs surt de la sèrie de MODIS i VIIRS, suavitzada: un pic de pocs dies hi queda retallat. Quan
  // Sentinel-2 n'ha vist força més (un 10 % o més), es diu al costat; la xifra i el rànquing no canvien
  function notaMaximS2(zona) {
    var a = resum.temporades[resum.temporades.length - 1], r = (resum.indicadors[a] || {})[zona] || {}, mx = null;
    if (r.complet || r.sup_max_km2 == null || !serieS2) { return ''; }
    var dies = serieS2.dies, ult = dies.length ? dies[dies.length - 1].data : null, t = a + '-' + (a + 1);
    dies.forEach(function (d) {
      if (!neuS2.dinsTemporada(d.data) || neuS2.temporadaDe(d.data) !== t || !neuS2.diaUtil(d, zona, ult) || d.zones[zona].pct_sense_dades > neuS2.MAX_TAPAT) { return; }
      var v = d.zones[zona].neu_est_ha / 100; if (!mx || v > mx.v) { mx = { v: v, d: d.data }; }
    });
    if (!mx || mx.v < 1.1 * r.sup_max_km2) { return ''; }
    return 'Aquesta temporada, de moment, MODIS i VIIRS donen un màxim de ' + num(r.sup_max_km2) + '\u00a0km². Sentinel-2, que té més detall, en va veure ' + num(mx.v) + '\u00a0km² ' +
      dEl('el', dataCurta(mx.d)).replace(/\.?$/, '.') + ' La sèrie de MODIS i VIIRS és suavitzada i els pics de pocs dies hi queden retallats.';
  }
  function pintaNotaS2(zona) { var p = document.getElementById('r-s2'), t = notaMaximS2(zona); if (p.textContent !== t) { p.textContent = t; } p.hidden = !t; }
  function pintaRanquing(zona, triat) {
    pintaNotaS2(zona);
    var col = COLS.filter(function (x) { return x.k === ordre.col; })[0];
    var cap = document.getElementById('r-cap');
    ambFocus(cap, 'c', function () { cap.innerHTML = '<th class="n" scope="col">#</th><th scope="col">Temporada</th>' + COLS.map(function (x) {
      var act = x.k === ordre.col;
      return '<th scope="col" class="n ordenable' + (act ? ' actiu' : '') + '" data-k="' + x.k + '"' + (act ? ' aria-sort="' + (ordre.desc ? 'descending' : 'ascending') + '"' : '') + '>' +
        '<button type="button" data-c="' + x.k + '">' + x.nom + (act ? '<span aria-hidden="true">' + (ordre.desc ? ' ▼' : ' ▲') + '</span>' : '') + '</button></th>';
    }).join(''); });
    var files = resum.temporades.map(function (a) { return { a: a, r: (resum.indicadors[a] || {})[zona] || {} }; });
    var val = function (f) { return valorMetrica(col, f.r, f.a); };
    files.sort(function (p, q) {
      var vp = val(p), vq = val(q);
      if (p.r.complet !== q.r.complet) { return p.r.complet ? -1 : 1; }
      if (vp == null || vq == null) { return vp == null ? 1 : -1; }
      return ordre.desc ? vq - vp : vp - vq;
    });
    var vals = files.filter(function (f) { return f.r.complet; }).map(val).filter(function (v) { return v != null; });
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    // Medalles només si a dalt hi ha el més nevat (ni en l'ordre invers, ni en dates o temperatures)
    var n = 0, pos = 0, ant = null, podi = ordre.desc && !col.data && col.k !== 't_hivern';
    document.getElementById('r-files').innerHTML = files.map(function (f) {
      if (f.r.complet) { n++; if (n === 1 || val(f) !== ant) { pos = n; } ant = val(f); }   // empatades: la mateixa posició
      var medalla = podi && f.r.complet && pos <= 3 ? ['🥇', '🥈', '🥉'][pos - 1] : f.r.complet ? pos : '–';
      return '<tr data-a="' + f.a + '" class="' + (f.a === triat ? 'triada' : '') + (f.r.complet ? '' : ' en-curs') + '"><td class="n">' + medalla + '</td><td><button type="button">' + nomTemp(f.a) + '</button>' + (f.r.complet ? '' : ' (en curs)') + '</td>' +
        COLS.map(function (x) {
          // «Meitat fosa» és definitiva quan s'acaba l'hivern: al desembre, una nevada que es fon ja donava data
          var v = x.data && !f.r.complet ? null : f.r[x.k], txt = v == null ? '–' : x.data ? dataCurta(v) : x.f(v), barra = '';
          if (x.k === 'dies_neu' && !f.r.complet && f.r.dies_neu_precis != null) { txt = decimalsDies(f.r.dies_neu_precis); }
          if (x.k === col.k && v != null && hi > lo) {
            var vv = val(f), k = Math.max(0, Math.min(1, (vv - lo) / (hi - lo))); // Dies, km², hm³ i mm tenen zero: la barra hi és proporcional. Les dates i les temperatures, no: només ordena
            var w = Math.min(50, Math.round(x.data || x.k === 't_hivern' ? 6 + 44 * k : 50 * Math.max(0, vv) / hi));
            barra = '<span class="barra-neu" style="width:' + w + 'px;margin-right:' + (50 - w) + 'px"></span>';   // totes comencen al mateix punt i les xifres queden en columna
          }
          return '<td class="n">' + txt + barra + '</td>';
        }).join('') + '</tr>';
    }).join('');
    plegaRanquing();
  }

  // ---------- Indicadors (scripts/indicadors_neu.py → dades/clima/indicadors.json): sequera de neu, quant costa
  // cada grau i el desembre no mana. Tot el càlcul és a Python; aquí només es pinta. Es carrega quan els blocs són a prop.
  var ind = null, indCarregant = false, seqTemp = null;
  var CURT = { "Tota l'àrea": 'Tot el Pirineu', 'Aran - Franja Nord de la Pallaresa': 'Aran', 'Ribagorçana - Vall Fosca': 'Ribagorçana',
               'Pallaresa': 'Pallaresa', 'Perafita - Puigpedrós': 'Perafita', 'Vessant Nord del Cadí - Moixeró': 'Cadí',
               'Ter - Freser': 'Ter-Freser', 'Prepirineu': 'Prepirineu' };
  var SEQ = {   // codi → [nivell per al CSV, nom, color clar, color fosc]
    'n': [0, 'normal', '#cfd8e3', '#55698a'], '0': [1, 'una mica sec', '#fde68a', '#fde68a'], '1': [2, 'sequera moderada', '#fdba74', '#f0a03c'],
    '2': [3, 'sequera severa', '#f97316', '#ea580c'], '3': [4, 'sequera extrema', '#dc2626', '#c81e1e'], '4': [5, 'rècord: la més baixa des del 2000', '#7f1d1d', '#9d1a4a'],
    '-': [null, 'sense temporada', '#eceef2', '#1b2940'] };
  var MESOS_LLARGS = ['Novembre', 'Desembre', 'Gener', 'Febrer', 'Març', 'Abril', 'Maig'];
  var MES_FRASE = ['novembre', 'desembre', 'gener', 'febrer', 'març'];
  function colSeq(k) { var e = SEQ[k]; return e ? e[fosc() ? 3 : 2] : 'transparent'; }
  function nomCurt(z) { return CURT[z] || netejaNom(z); }
  function signe(x, d) { return (x < 0 ? '−' : x > 0 ? '+' : '') + num(Math.abs(x), d); }
  // «p = 0,05», «p = 0,0005» o «p ≤ 0,0001» (sense «<»: el diccionari del navegador no admet claus amb «<»)
  function pv(p) { return p < 0.0001 ? '≤\u00a00,0001' : '= ' + num(p, p < 0.001 ? 4 : p < 0.01 ? 3 : 2); }
  function r2d(r) { return num(Math.round(r * 100) / 100 || 0, 2); }   // sense «-0,00»
  function span(pare, txt, cls) { var e = document.createElement('span'); if (cls) { e.className = cls; } e.textContent = txt; pare.appendChild(e); return e; }
  function frases(el, llista) { el.textContent = ''; llista.filter(Boolean).forEach(function (f, i) { if (i) { el.appendChild(document.createTextNode(' ')); } span(el, f); }); }
  function diesTemporada(a, n) {   // dates (ms) dels dies de temporada sense el 29 de febrer, com a l'script
    var out = [], d = new Date(a, 9, 1);
    while (out.length < n) { if (!(d.getMonth() === 1 && d.getDate() === 29)) { out.push(d.getTime()); } d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1); }
    return out;
  }
  function carregaInd() {
    if (ind || indCarregant) { return; }
    indCarregant = true;
    carrega('dades/clima/indicadors.json').then(function (d) { ind = d; pintaInd(); }).catch(function () {
      ['ind-hist', 'sequera'].forEach(function (id) { var e = document.getElementById(id); if (e) { e.hidden = true; } });
    });
  }
  (function () {
    var blocs = ['ind-hist', 'sequera'].map(function (id) { return document.getElementById(id); }).filter(Boolean);
    if (!('IntersectionObserver' in window)) { carregaInd(); return; }
    var io = new IntersectionObserver(function (es) { if (es.some(function (e) { return e.isIntersecting; })) { io.disconnect(); carregaInd(); } }, { rootMargin: '800px 0px' });
    blocs.forEach(function (b) { io.observe(b); });
  })();
  function pintaInd() {
    if (!ind || !resum || typeof Chart === 'undefined') { return; }
    var zona = selZ.value, a = Number(selT.value);
    if (seqTemp == null || pintaInd.ultimaT !== a) { seqTemp = ind.sequera.temporades[String(a)] ? a : ind.temporada_actual; }
    pintaInd.ultimaT = a;
    pintaSequera(zona);
    pintaGrau(zona, a);
    pintaDesembre(zona);
  }

  // --- A) Monitor de sequera de neu
  function pintaSequera(zona) {
    var S = ind.sequera, actual = ind.temporada_actual, c = colors();
    // Xips: temporada en curs + les 5 amb més dies de sequera (tot el Pirineu) + la triada a dalt
    var xips = [actual].concat(S.mes_seques.slice().sort(function (p, q) { return q - p; }));
    if (xips.indexOf(seqTemp) < 0) { xips.splice(1, 0, seqTemp); }
    var cx = document.getElementById('seq-xips');
    ambFocus(cx, 't', function () { cx.innerHTML = xips.map(function (t) {
      return '<button type="button" class="xip-any" data-t="' + t + '" aria-pressed="' + (t === seqTemp) + '">' + nomTemp(t) + (t === actual ? ' (en curs)' : '') + '</button>';
    }).join(''); });
    // Semàfor d'avui (temporada en curs) i titular de la zona triada
    var sem = document.getElementById('seq-semafor'), tit = document.getElementById('seq-titular');
    sem.innerHTML = ''; tit.textContent = '';
    var av = S.actual || {};
    // Cada zona s'atura al seu últim dia clar: si no és el mateix per a totes, la data va al costat de cada una
    var dates = ind.zones.map(function (z) { return av[z] && av[z].data; }).filter(function (d, i, l) { return d && l.indexOf(d) === i; });
    ind.zones.forEach(function (z) {
      var e = av[z]; if (!e) { return; }
      var li = document.createElement('li'); if (z === zona) { li.className = 'triada'; }
      var pt = document.createElement('i'); pt.style.background = colSeq(e.classe); li.appendChild(pt);
      span(li, nomCurt(z), 'sem-zona');
      span(li, e.classe === '4' ? 'rècord de poca neu' : SEQ[e.classe] ? SEQ[e.classe][1] : '–', 'sem-classe');
      if (e.classe !== 'n' && e.classe !== '-') { span(li, e.classe === '0' ? 'des ' + dEl('del', dataCurta(e.des_de)) : 'en sequera: ' + num(e.sequera_dies) + (e.sequera_dies === 1 ? ' dia' : ' dies'), 'sem-des'); }
      if (dates.length > 1 && e.data) { span(li, 'dada ' + dEl('del', dataCurta(e.data)), 'sem-des'); }
      sem.appendChild(li);
    });
    var ez = av[zona];
    if (ez) {
      span(tit, netejaNom(zona) + ': ');
      var cl = ez.classe, txt;
      if (cl === 'n') { txt = 'sense sequera de neu: el ' + num(ez.percentil) + '\u00a0% de les temporades tenien menys neu a aquesta data.'; }
      else if (cl === '-') { txt = (/-0[3-8]-/.test(ez.data) ? 'ja no' : 'encara no') + ' és temporada de neu (l\'habitual és menys d\'un 10\u00a0% nevat).'; }
      else if (cl === '0') { txt = 'una mica sec des ' + dEl('del', dataCurta(ez.des_de)) + '.'; }
      else { txt = (cl === '4' ? 'rècord de poca neu' : SEQ[cl][1]) + ' (en sequera des ' + dEl('del', dataCurta(ez.sequera_des_de || ez.des_de)) + ').'; }
      span(tit, txt.replace(/\.\.$/, '.'), 'sem-clau');   // «des del 7 des.» ja acaba en punt
      span(tit, ' ');
      span(tit, 'Dada ' + dEl('del', dataCurta(ez.data)) + ' (MODIS).', 'sem-font');
      // Els avisos surten de la temporada en curs, que pot no ser la triada a dalt
      temporada(actual).then(function (tA) {
        if (selZ.value !== zona || !tit.lastChild || tit.lastChild.className !== 'sem-font') { return; }
        if (fontNeu(tA, ez.data) === 'VIIRS') { tit.lastChild.textContent = 'Dada ' + dEl('del', dataCurta(ez.data)) + ' (VIIRS).'; }
        var mA = tA.modis.zones[zona] || {};
        if (ultimIdx(mA.sencer) > ultimIdx(mA.total)) { span(tit, ' '); span(tit, tapat(tA), 'sem-font sem-avis'); }
        if (contradiu(tA, zona)) { span(tit, ' '); span(tit, 'En aquesta zona ' + fontNeu(tA) + ' i Sentinel-2 diuen coses contràries: val la xifra de Sentinel-2.', 'sem-font sem-avis'); }
        else if (ind.zones.some(function (z) { return contradiu(tA, z); })) { span(tit, ' '); span(tit, 'Aquesta temporada ' + fontNeu(tA) + ' dona força més neu que Sentinel-2 en algunes zones: hi val la xifra de Sentinel-2.', 'sem-font sem-avis'); }
        // Amb VIIRS contra una referència de MODIS, un rècord just no és segur: indicadors_neu.py el deixa en «extrema»
        if (tA.modis.correccio && ind.zones.some(function (z) { return av[z] && av[z].classe === '3' && av[z].percentil === 0; })) {
          span(tit, ' '); span(tit, 'De novembre a febrer les dades són de VIIRS i no de MODIS: per això no es donen rècords de poca neu.', 'sem-font sem-avis');
        }
      }, function () {});
    }
    // Franja: una fila per zona (la de dalt, tot el Pirineu), un color per dia
    var t = S.temporades[String(seqTemp)] || {}, zs = ind.zones.slice().reverse();
    // Les files s'apilen: un dia sense dada (cada zona s'atura al seu últim dia clar) hi va buit, perquè les de sobre no baixin
    var nD = Math.max.apply(null, zs.map(function (z) { return t[z] ? t[z].classes.length : 0; }));
    var ds = zs.map(function (z) {
      var e = t[z] || { classes: '' }, dies = diesTemporada(seqTemp, nD), dat = [];
      for (var i = 0; i < nD; i++) {
        var k = SEQ[e.classes[i]] ? e.classes[i] : null;
        dat.push({ x: dies[i], y: k ? SEQ[k][0] : null, u: 1, k: k, p: k && e.percentil ? e.percentil[i] : null });
      }
      return { label: netejaNom(z), data: dat, parsing: { xAxisKey: 'x', yAxisKey: 'u' }, stack: 's', barPercentage: 1, categoryPercentage: 1, borderWidth: 0,
               backgroundColor: function (ctx) { var r = ctx.raw; return r && r.k ? colSeq(r.k) : 'transparent'; }, hoverBackgroundColor: function (ctx) { var r = ctx.raw; return r && r.k ? colSeq(r.k) : 'transparent'; } };
    });
    var ultimaD = null;
    if (seqTemp === actual) { var ea = av[ZONA_TOTA]; ultimaD = ea ? parseData(ea.data).getTime() : null; }
    var ex = eix(seqTemp);
    if (seqTemp !== actual) { ex.max = new Date(seqTemp + 1, 5, 1).getTime(); }
    dibuixa('g-seq', { type: 'bar', data: { datasets: ds }, options: opcions({
      animation: false, interaction: { mode: 'nearest', intersect: true },
      plugins: { legend: { display: false }, tooltip: { filter: function (it) { return !!it.raw.k; }, callbacks: {
        title: function (it) { return it.length ? it[0].dataset.label + ' · ' + dataLlarga(it[0].raw.x) : ''; },
        label: function (it) { var r = it.raw; return SEQ[r.k][1] + (r.p != null ? ' (percentil ' + num(r.p) + ')' : ''); } } } },
      scales: { x: Chart.helpers.merge(ex, { offset: false, grid: { display: false } }),
                y: { stacked: true, min: 0, max: zs.length, grid: { display: false }, border: { display: false },
                     afterBuildTicks: function (sc) { sc.ticks = zs.map(function (z, i) { return { value: i + 0.5 }; }); },
                     ticks: { autoSkip: false, color: c.text, font: function (ctx) { var z = zs[Math.floor(ctx.tick ? ctx.tick.value : 0)]; return { weight: z === zona ? '700' : '400', size: 11.5 }; },
                              callback: function (v) { return nomCurt(zs[Math.floor(v)]); } } } } }) });
    // (dies en sequera moderada o pitjor de cada zona)
    textGrafic('g-seq', trad('Temporada ' + nomTemp(seqTemp)) + '. ' + trad('Dies en sequera moderada o pitjor:') + ' ' + ind.zones.map(function (z) { return trad(netejaNom(z)) + ' ' + num((t[z] || {}).dies_s1 || 0); }).join('; ') + '.');
    // Llegenda i nota
    document.getElementById('seq-llegenda').innerHTML = ['n', '0', '1', '2', '3', '4', '-'].map(function (k) {
      return '<span><i style="background:' + colSeq(k) + '"></i>' + SEQ[k][1] + '</span>';
    }).join('');
    var ez2 = t[zona] || {}, nota = [], dd = function (n) { return num(n) + (n === 1 ? ' dia' : ' dies'); };
    if (seqTemp !== actual || ez2.dies_s1) {
      nota.push(netejaNom(zona) + '.');
      nota.push((seqTemp === actual ? 'Aquesta temporada, fins ara: ' : 'Temporada ' + nomTemp(seqTemp) + ': ') + dd(ez2.dies_s1 || 0) + ' en sequera moderada o pitjor.');
      if (ez2.tirada_max > 1) { nota.push('La tirada més llarga, ' + num(ez2.tirada_max) + ' dies seguits (' + dEl('del', dataCurta(ez2.tirada_max_dates[0])) + ' ' + dEl('al', dataCurta(ez2.tirada_max_dates[1])) + ').'); }
    }
    nota.push('Comparat amb ' + (seqTemp === actual ? S.n_referencia.actual : S.n_referencia.passades) + ' temporades completes des del 2000 (MODIS i VIIRS, context).');
    frases(document.getElementById('t-seq'), nota);
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('#seq-xips .xip-any');
    if (!b || !ind) { return; }
    seqTemp = Number(b.dataset.t); pintaSequera(selZ.value);
  });

  // --- B) Quant costa cada grau
  function pintaGrau(zona, triat) {
    var g = (ind.grau || {})[zona] || {}, r = g.dies_neu, c = colors();
    var v = document.getElementById('grau-v'), d = document.getElementById('grau-d');
    d.textContent = '';
    if (!r) { v.textContent = '–'; return; }
    if (r.mostra) {
      v.textContent = signe(Math.round(r.pendent)) + ' dies per cada grau';
      span(d, netejaNom(zona) + ' · ');
      span(d, 'cada grau més d\'hivern, ' + num(Math.abs(r.pendent), 1) + ' dies de neu menys (entre ' + num(Math.abs(r.ic95[1]), 0) + ' i ' + num(Math.abs(r.ic95[0]), 0) + ')');
    } else {
      v.textContent = 'Sense xifra clara';
      span(d, netejaNom(zona) + ' · ');
      span(d, 'aquí la relació no és estadísticament clara (p ' + pv(r.p) + '): no se\'n dona pendent');
    }
    var pts = (r.punts || []).map(function (q) { return { x: q[1], y: q[2], a: q[0] }; });
    var xs = pts.map(function (q) { return q.x; }), x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs);
    var tri = pts.filter(function (q) { return q.a === triat; });
    var ys = pts.map(function (q) { return q.y; }), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
    var sets = [{ type: 'scatter', label: 'Temporades completes', data: pts, order: 2, pointStyle: 'circle',
      backgroundColor: c.neu + 'b0', borderColor: c.neu, pointRadius: pts.map(function (q) { return q.a === triat ? 0 : 4; }), pointHoverRadius: 7 }];
    if (tri.length) { sets.push({ type: 'scatter', label: nomTemp(triat), data: tri, order: 0, pointStyle: 'circle', backgroundColor: c.text, borderColor: c.text, pointRadius: 6.5, pointHoverRadius: 7.5 }); }
    if (r.mostra) {
      sets.push({ type: 'line', label: 'Recta (mínims quadrats)', pointStyle: 'line', data: [{ x: x0, y: r.ordenada + r.pendent * x0 }, { x: x1, y: r.ordenada + r.pendent * x1 }],
                  borderColor: c.calid, borderWidth: 2, pointRadius: 0, order: 1 });
    }
    var ac = g.actual;
    if (ac && ac.t_hivern_fins_ara != null) {
      sets.push({ type: 'line', label: nomTemp(ac.temporada) + ' fins ara (' + ac.dies_t + ' dies d\'hivern)', pointStyle: 'line', data: [{ x: ac.t_hivern_fins_ara, y: Math.floor(y0 * 0.9) }, { x: ac.t_hivern_fins_ara, y: Math.ceil(y1 * 1.05) }],
                  borderColor: c.gris, borderDash: [5, 4], borderWidth: 1.6, pointRadius: 0, order: 3, amagaTooltip: true });
    }
    dibuixa('g-grau', { type: 'scatter', data: { datasets: sets }, options: opcions({
      interaction: { mode: 'nearest', intersect: true },
      plugins: { legend: { labels: { pointStyle: null, pointStyleWidth: 0, boxHeight: 7, sort: function (a, b) { return a.datasetIndex - b.datasetIndex; } } }, tooltip: { filter: function (it, i, tots) { return it.raw.a != null && tots.findIndex(function (o) { return o.raw.a === it.raw.a; }) === i; }, callbacks: {
        title: function (it) { return it.length ? 'Temporada ' + nomTemp(it[0].raw.a) : ''; },
        label: function (it) { return 'Hivern: ' + num(it.raw.x, 1) + '\u00a0°C · ' + num(it.raw.y) + ' dies de neu'; } } } },
      scales: { x: { type: 'linear', title: { display: true, text: 'Temperatura mitjana de l\'hivern, des.–febr. (°C, ERA5-Land)' }, ticks: { callback: function (q) { return num(q, 1); } } },
                y: { title: { display: true, text: 'Dies de neu (MODIS i VIIRS)' } } } }) });
    var nota = ['Cada punt és una temporada completa (' + r.n + ').'];
    if (r.mostra) { nota.push('És el que ha passat des del 2000, no una projecció: els hiverns càlids solen ser també més secs, i la recta barreja totes dues coses.'); }
    if (ac && ac.t_hivern_fins_ara != null) { nota.push(ac.dies_t < 62 ? 'La línia discontínua és la temperatura de l\'hivern en curs: només en tenim ' + ac.dies_t + ' dies dels 90, i encara no es pot comparar.' : 'La línia discontínua és la temperatura de l\'hivern en curs fins ara (provisional).'); }
    frases(document.getElementById('t-grau'), nota);
    var mes = [], sm = g.sup_max_km2, fu = g.fusio;
    if (r.mostra) { mes.push('Correlació r = ' + num(r.r, 2) + ', p ' + pv(r.p) + '.'); mes.push('Interval de confiança del 95\u00a0% del pendent per bootstrap (' + num(r.bootstrap.repliques) + ' rèpliques): entre ' + signe(r.ic95[0], 1) + ' i ' + signe(r.ic95[1], 1) + ' dies per grau.'); }
    if (sm) { mes.push(sm.mostra ? 'Superfície màxima: ' + signe(sm.pendent, 0) + '\u00a0km² per grau (p ' + pv(sm.p) + ').' : 'Superfície màxima: sense relació clara amb la temperatura (p ' + pv(sm.p) + ').'); }
    if (fu) { mes.push(fu.mostra ? 'Data de fusió: ' + signe(fu.pendent, 0) + ' dies per grau (p ' + pv(fu.p) + ').' : 'Data de fusió: sense relació clara amb la temperatura (p ' + pv(fu.p) + ').'); }
    mes.push('Temperatura: mitjana de desembre a febrer d\'ERA5-Land a la zona. Dies de neu: dies que, de mitjana, un punt de la zona ha estat nevat (MODIS i VIIRS).');
    frases(document.getElementById('grau-mes'), mes);
  }

  // --- C) El desembre no mana
  function pintaDesembre(zona) {
    var D = (ind.desembre || {})[zona]; if (!D) { return; }
    var c = colors(), n = D.mesos.length, di = 1, ai = 5, da = D.desembre_abril;
    document.getElementById('des-titol').textContent = da.prediu ? 'Aquí el desembre sí que mana' : 'El desembre no mana';
    var b = D.tercils.baix, nb = b.baix + b.mig + b.alt, fr = document.getElementById('des-frase');
    if (da.prediu) {
      frases(fr, [netejaNom(zona) + ':', 'els desembres amb poca neu solen anar seguits d\'abrils amb poca neu (correlació ' + r2d(da.r) + ', p ' + pv(da.p) + ').']);
    } else {
      frases(fr, [netejaNom(zona) + ':', 'de ' + nb + ' desembres amb poca neu, ' + (b.baix < nb / 3 ? 'només ' : '') + b.baix + (b.baix === 1 ? ' va' : ' van') + ' acabar amb un abril pobre i ' + b.alt + ' amb un abril dels més nevats.']);
    }
    // Mapa de calor: una barra apilada per casella (u = 1); y guarda la correlació per al CSV
    var sets = [];
    for (var i = n - 2; i >= 0; i--) {   // només mig quadre: l'altra meitat era la mateixa
      sets.push({ label: MESOS_LLARGS[i], stack: 'm', barPercentage: 1, categoryPercentage: 1, borderWidth: 1, borderColor: function (ctx) { var r = ctx.raw; return r && r.j > r.i ? (fosc() ? '#0f1b2d' : '#ffffff') : 'transparent'; },
        parsing: { xAxisKey: 'x', yAxisKey: 'u' },
        data: D.mesos.map(function (m, j) { return { x: MESOS_LLARGS[j], y: j > i ? D.r[i][j] : null, u: 1, i: i, j: j, p: D.p[i][j], n: D.n[i][j] }; }).slice(1),
        backgroundColor: function (ctx) {
          var r = ctx.raw; if (!r || r.j <= r.i) { return 'transparent'; }
          var v = r.y || 0, clar = r.p != null && r.p < 0.05, al = (clar ? 0.25 + 0.7 * Math.min(1, Math.abs(v)) : 0.10 + 0.15 * Math.min(1, Math.abs(v)));
          return v >= 0 ? 'rgba(31,111,235,' + al.toFixed(2) + ')' : 'rgba(232,89,12,' + al.toFixed(2) + ')';
        } });
    }
    var textCaselles = { id: 'textCaselles', afterDatasetsDraw: function (ch) {
      var x = ch.ctx; x.save(); x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = (ch.width < 420 ? '11' : '12') + 'px ' + (Chart.defaults.font.family || 'sans-serif');
      ch.data.datasets.forEach(function (ds, k) {
        ch.getDatasetMeta(k).data.forEach(function (el, j) {
          var r = ds.data[j]; if (!r || r.j <= r.i) { return; }
          if (r.i === di && r.j === ai) { x.strokeStyle = c.text; x.lineWidth = 2.5; x.strokeRect(el.x - el.width / 2 + 1, el.y + 1, el.width - 2, el.base - el.y - 2); }
          var clar = r.p != null && r.p < 0.05;
          x.fillStyle = clar && Math.abs(r.y) > 0.5 && fosc() ? '#fff' : (fosc() ? '#dfe7f2' : '#1d2330');
          x.globalAlpha = clar ? 1 : 0.72;
          x.fillText(r2d(r.y), el.x, (el.y + el.base) / 2);
        });
      });
      x.restore(); } };
    dibuixa('g-des', { type: 'bar', data: { labels: MESOS_LLARGS.slice(1), datasets: sets }, plugins: [textCaselles], options: opcions({
      animation: false, interaction: { mode: 'nearest', intersect: true },
      plugins: { legend: { display: false }, tooltip: { filter: function (it) { return it.raw.j > it.raw.i; }, callbacks: {
        title: function (it) { var r = it.length && it[0].raw; return r ? MESOS_LLARGS[r.i] + ' · ' + MESOS_LLARGS[r.j] : ''; },
        label: function (it) { var r = it.raw; return 'Correlació ' + r2d(r.y) + ' (p ' + pv(r.p) + ', ' + r.n + ' temporades)'; } } } },
      scales: { x: { stacked: true, position: 'top', grid: { display: false }, border: { display: false }, ticks: { color: c.text, autoSkip: false, callback: function (v, i) { return ch3(MESOS_LLARGS[i + 1]); } } },
                y: { stacked: true, min: 0, max: n - 1, reverse: false, grid: { display: false }, border: { display: false },
                     afterBuildTicks: function (sc) { var t = []; for (var k = 0; k < n - 1; k++) { t.push({ value: k + 0.5 }); } sc.ticks = t; },
                     ticks: { autoSkip: false, color: c.text, callback: function (v) { return ch3(MESOS_LLARGS[n - 2 - Math.floor(v)]); } } } } }) });
    var parelles = [];
    for (var pi = 0; pi < n; pi++) { for (var pj = pi + 1; pj < n; pj++) { if (D.p[pi][pj] != null && D.p[pi][pj] < 0.05) { parelles.push(trad(MESOS_LLARGS[pi]) + '-' + trad(MESOS_LLARGS[pj]) + ' ' + r2d(D.r[pi][pj])); } } }
    textGrafic('g-des', parelles.join('; ') + '.');
    var nota = ['Correlació desembre-abril: ' + r2d(da.r) + ' (Spearman, ' + da.n + ' temporades' + (da.p < 0.05 ? '' : ', no significativa') + ').'];
    if (D.millor_abril && !da.prediu) { nota.push('El mes que més s\'assembla a l\'abril és el ' + MES_FRASE[D.mesos.indexOf(D.millor_abril.mes)] + ' (' + r2d(D.millor_abril.r) + '): els mesos propers sí que s\'assemblen.'); }
    else if (!da.prediu) { nota.push('Cap mes, de novembre a març, no hi té una relació prou clara per endevinar l\'abril.'); }
    frases(document.getElementById('t-des'), nota);
    var noms = { baix: 'baix', mig: 'mig', alt: 'alt' }, T = D.tercils, TA = D.tercils_anys;
    document.getElementById('des-taula').innerHTML = '<thead><tr><th>Desembre</th><th class="n">Abril baix</th><th class="n">Abril mig</th><th class="n">Abril alt</th></tr></thead><tbody>' +
      ['baix', 'mig', 'alt'].map(function (f) {
        return '<tr><td>' + 'Desembre ' + noms[f] + '</td>' + ['baix', 'mig', 'alt'].map(function (k) {
          return '<td class="n" title="' + TA[f][k].map(nomTemp).join(', ') + '">' + T[f][k] + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody>';
  }
  function trad(s) { return window.tradueix ? window.tradueix(s) : s; }
  function ch3(m) {   // al mòbil, el mes en 3 lletres (de la traducció, si n'hi ha)
    if (!m) { return ''; }
    var t = window.tradueix ? window.tradueix(m) : m;
    return window.matchMedia && window.matchMedia('(max-width: 560px)').matches ? t.slice(0, 3) : t;
  }
})();
