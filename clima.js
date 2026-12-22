/* Clima i tendències: MODIS (des del 2000), ERA5-Land i XEMA. Dades a dades/clima/. */
(function () {
  var ZONA_TOTA = "Tota l'àrea";
  var MESOS = ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'];
  // Colors que també es distingeixen amb daltonisme: ho comprova .github/scripts/prova_colors.py
  var ORIENT = [['N', '#4429e0'], ['E', '#3ea368'], ['S', '#e0292f'], ['O', '#e9850c']];
  function colorOr(o) { return o[0] === 'N' && fosc() ? '#784de6' : o[1]; }   // el lila fosc no es veu sobre el fons fosc
  var NOMS_BONS = { 'Ribagor�ana': 'Ribagorçana', 'Puigpedr�s': 'Puigpedrós', 'Cad�': 'Cadí', 'Moixer�': 'Moixeró' };
  var resum, serieS2 = null, alta = null, temporades = {}, grafics = {}, orientActives = {}, metrica = 'dies_neu';
  var ordre = { col: 'dies_neu', desc: true };

  // ---------- utilitats
  function netejaNom(n) { if (n === "Tota l'àrea") { return 'Tot el Pirineu català'; } Object.keys(NOMS_BONS).forEach(function (k) { n = n.split(k).join(NOMS_BONS[k]); }); return n; }
  function fosc() { var t = document.documentElement.getAttribute('data-tema'); return t ? t === 'fosc' : window.matchMedia('(prefers-color-scheme: dark)').matches; }
  // Un formatador per a cada nombre de decimals (crear-lo a cada xifra costava desenes de ms al mòbil lent; mateix resultat)
  function num(x, d) { if (x == null || isNaN(x)) { return '–'; } d = d || 0; var f = (num.c || (num.c = {}))[d] || (num.c[d] = new Intl.NumberFormat('ca-ES', { maximumFractionDigits: d, minimumFractionDigits: d })); return f.format(Number(x)); }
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
  function opcions(extra) {
    var c = colors();
    var o = {
      locale: 'ca-ES', responsive: true, maintainAspectRatio: false, animation: { duration: 400 },
      interaction: { mode: 'index', intersect: false },
      elements: { point: { radius: 0, hoverRadius: 4, hitRadius: 8 }, line: { borderWidth: 1.5, cubicInterpolationMode: 'monotone', tension: 0.3 } },
      plugins: { legend: { display: true, position: 'bottom', labels: { color: c.text, usePointStyle: true, pointStyle: 'line', boxWidth: 26 } } },
      scales: { x: { ticks: { color: c.suau, maxRotation: 0, autoSkipPadding: 14 }, grid: { color: c.reixa } },
                y: { ticks: { color: c.suau }, grid: { color: c.reixa } } }
    };
    return Chart.helpers.merge(o, extra || {});
  }
  function dibuixa(id, cfg) {
    // Es crea quan és a prop de la pantalla (comu.js graficProper): els de més avall no frenen cada toc
    var crea = function () { if (grafics[id]) { grafics[id].destroy(); } grafics[id] = new Chart(document.getElementById(id), cfg); };
    if (window.graficProper) { graficProper(document.getElementById(id), crea); } else { crea(); }
  }

  // ---------- eix de temporada: 1 de novembre - 1 de juny, amb les mateixes marques cada any
  // A principi de temporada (temporada en curs, menys de 100 dies de dades) l'eix s'apropa a les setmanes amb dades:
  // comu.js zoomTemporada, el mateix criteri que a la portada. El botó «⤢ Tota la temporada» de la barra de dalt el treu.
  var ultimaDada = null;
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
      ticks: { autoSkip: false, callback: function (v) { return dataCurta(v); } } };
  }
  function tooltipData(unitat, dec) {
    return { callbacks: {
      title: function (it) { return it.length ? dataLlarga(it[0].parsed.x) : ''; },
      label: function (it) { return it.dataset.label + ': ' + (it.parsed.y == null ? '–' : num(it.parsed.y, dec)) + ' ' + unitat; } },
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
  // La isoterma comença més tard que la resta de sèries (xarxa fixa d'estacions des del 2002-03)
  function periodeIso() { var p = resum.periode_clima, q = resum.parametres || {}; return p ? Math.max(p[0], q.xema_des_de || p[0]) + '–' + (p[1] + 1) : ''; }
  // Franja P25–P75 desactivada (21-XII): enfosquia els gràfics i tapava la mitjana discontínua. Les dades continuen a resum.json.
  var FRANJA_CENTRAL = false;
  function rangSets(c, cl, f, nomBanda) {   // banda p10-p90 + mitjana
    return [
      { label: 'p90', data: puntsClima(c.any, cl.p90, f), borderWidth: 0, pointRadius: 0, backgroundColor: c.gris + '2e', fill: '+1', order: 3, amagaTooltip: true },
      { label: 'p10', data: puntsClima(c.any, cl.p10, f), borderWidth: 0, pointRadius: 0, backgroundColor: c.gris + '2e', fill: false, order: 3, amagaTooltip: true }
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
        var g = colors().gris, l = Chart.defaults.plugins.legend.labels.generateLabels(ch);
        l.forEach(function (x) { if (x.text === 'p90') { x.text = nom || 'Rang ' + periode() + ' (8 de cada 10 temporades)'; x.pointStyle = 'rect'; x.fillStyle = g + '55'; x.strokeStyle = g + '55'; }
          if (x.text === 'p75') { x.text = 'Franja central (la meitat de les temporades)'; x.pointStyle = 'rect'; x.fillStyle = g + '88'; x.strokeStyle = g + '88'; } });
        return l; } };
  }

  // ---------- xips d'orientació (Total sempre; N, E, S, O opcionals)
  function pintaXips() {
    document.querySelectorAll('[data-xips]').forEach(function (cont) {
      cont.innerHTML = '<span class="xip total">Total</span>' + ORIENT.map(function (o) {
        return '<button type="button" class="xip" style="--c:' + colorOr(o) + '" data-o="' + o[0] + '" aria-pressed="' + (orientActives[o[0]] ? 'true' : 'false') +
               '" title="Mostra o amaga l\'orientació ' + o[0] + '">' + o[0] + '</button>';
      }).join('');
    });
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
  dadesNeu.resum().then(function (r) {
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
    var h = location.hash.match(/temporada=(\d{4})/);
    if (h && resum.temporades.indexOf(Number(h[1])) >= 0) { selT.value = h[1]; }
    // #zona=… (des de la fitxa d'una zona al mapa de la portada)
    var hz = location.hash.match(/zona=([^&]+)/);
    if (hz) { var nz = decodeURIComponent(hz[1]); if (resum.zones.indexOf(nz) >= 0) { selZ.value = nz; } }
    // L'adreça guarda la zona i la temporada triades (#zona=…&temporada=…), per compartir la consulta tal com es veu
    function desaConsulta() {
      var p = [];
      if (selZ.value && selZ.value !== ZONA_TOTA) { p.push('zona=' + encodeURIComponent(selZ.value)); }
      if (selT.value && selT.selectedIndex > 0) { p.push('temporada=' + selT.value); }
      try { history.replaceState(history.state, '', location.pathname + location.search + (p.length ? '#' + p.join('&') : '')); } catch (e) {}
    }
    [selZ, selT].forEach(function (s) { s.addEventListener('change', function () { pinta(); desaConsulta(); }); });
    // Gràfic «Des del 2000»: abans de cada toc, quina barra tenia el globus obert (vegeu onClick a pintaHistoria)
    var cvHist = document.getElementById('g-hist');
    cvHist.addEventListener('pointerdown', function (e) {
      var ch = window.Chart && Chart.getChart(cvHist), act = ch && ch.tooltip ? ch.tooltip.getActiveElements() : [];
      cvHist.$tactil = e.pointerType === 'touch' || e.pointerType === 'pen';
      cvHist.$abans = act.length ? act[0].index : -1;
    }, true);
    document.addEventListener('canvitema', pinta);
    pintaXipsMetrica();
    pintaXips();
    pinta();
    dadesNeu.serie().then(function (s) { serieS2 = s; pintaTemporada(); }).catch(function () {});
    carrega('dades/swe_alta.json').then(function (a) { alta = a && a.temporades ? a : null; pintaTemporada(); }).catch(function () {});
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

  function temporada(a) {
    // Una càrrega fallida no es desa: si no, tornar-ho a provar donaria sempre el mateix error
    if (!temporades[a]) {
      var p = temporades[a] = carrega('dades/clima/temporada_' + a + '.json').catch(function (e) { if (temporades[a] === p) { delete temporades[a]; } throw e; });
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
  // Només els blocs de la temporada triada: són els que canvien quan arriben Sentinel-2 i l'aigua a la neu
  function pintaTemporada() {
    // Els indicadors també: el seu eix depèn de l'última dada de la temporada (ultimaDada), que no se sap fins que es baixa
    var indicadors = function () { if (ind) { pintaInd(); } };
    if (typeof Chart === 'undefined' || !resum) { return; }
    var a = Number(selT.value), zona = selZ.value;
    var peticio = temporada(a);
    peticio.then(function (t) {
      if (Number(selT.value) !== a || selZ.value !== zona) { return; }
      treuErrorTemporada();
      var c = colors(); c.any = a;
      ultimaDada = !t.complet && t.actualitzat ? parseData(t.actualitzat.slice(0, 10)).getTime() : null;
      if (window.zoomTemporada) { zoomTemporada.boto(document.getElementById('c-zoom'), zoomTemporada.pot(new Date(a, 10, 1).getTime(), new Date(a + 1, 5, 1).getTime(), ultimaDada), pinta); }
      passosTemp([function () { pintaContext(t, zona, c); }, function () { pintaAigua(t, zona, c); }, function () { pintaIsoterma(t, zona, c); },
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
    var actualT = neuS2.temporadaDe(dies[dies.length - 1].data), h = neuS2.habitual(dies, zona, actualT);
    var z = ult.zones[zona];
    return { data: ult.data, km2: z.neu_est_ha / 100, pct: z.pct_nevat, r: h ? h.r : null, pos: h ? h.posicio : null, temp: Number(actualT.slice(0, 4)), rang: h ? h.rang : '' };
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
      document.getElementById('k-sup').innerHTML = num(s2.km2) + '<span class="unitat">km²</span>';
      // Ordre de tot el web: km², posició entre temporades i, després, el % de l'habitual
      var kd = document.getElementById('k-sup-d'), pT = window.posicioText && window.posicioText(s2.pos);
      kd.textContent = 'Sentinel-2, ' + dataCurta(s2.data) + (s2.r != null ? ' · ' + (window.pctPetit(s2.r, s2.km2) ? 'menys de l\'1' : s2.r) + ' % de l\'habitual (' + s2.rang + ')' : '');
      if (pT) { var sp = document.createElement('span'); sp.className = 'pos-temp'; sp.setAttribute('translate', 'no'); sp.textContent = pT.sencer; kd.insertBefore(sp, kd.firstChild); }
    } else if (enCurs && iu >= 0) {
      var d = dataIdx(t, iu), v = mz.total[iu];
      document.getElementById('k-sup').innerHTML = num(v * area / 100) + '<span class="unitat">km²</span>';
      document.getElementById('k-sup-d').textContent = num(v) + ' % de la zona el ' + dataCurta(d) + ' (MODIS)';
    } else {
      document.getElementById('k-sup').innerHTML = num(ind.sup_max_km2) + '<span class="unitat">km²</span>';
      document.getElementById('k-sup-d').textContent = ind.data_max ? 'màxim de la temporada, el ' + dataLlarga(ind.data_max) + ' (MODIS)' : '';
    }
    // Xifra: aigua
    var ez = (t.era5 || {})[zona] || {}, clS = (resum.clima[zona] || {}).swe, iw = ultimIdx(ez.swe), aa = enCurs ? araAigua(zona, t.temporada) : null;
    var pcE = null;
    if (iw >= 0) { var mw = climaDia(clS && clS.mitjana, dataIdx(t, iw)); if (mw && mw >= 5) { pcE = Math.round(100 * ez.swe[iw] / mw); } }
    if (aa) {
      // Estimació BETA (Sentinel-2 + estacions): la mateixa xifra i el mateix arrodoniment que Hidrologia
      document.getElementById('k-swe').innerHTML = (aa.hm3 < 0.5 ? '0' : '≈ ' + fmtAprox(aa.hm3)) + '<span class="unitat">hm³</span>';
      document.getElementById('k-swe-d').textContent = 'Estimació BETA (Sentinel-2 + estacions), ' + dataCurta(aa.data) + ' · només l\'ordre de magnitud';
    } else if (enCurs && iw >= 0) {
      var dw = dataIdx(t, iw);
      document.getElementById('k-swe').innerHTML = num(ez.swe[iw] * area / 1000) + '<span class="unitat">hm³</span>';
      document.getElementById('k-swe-d').textContent = 'model ERA5-Land, ' + dataCurta(dw) + ' (sol quedar-se curt)' + (pcE != null ? ' · ' + pcE + ' % del normal' : '');
    } else {
      document.getElementById('k-swe').innerHTML = num(ind.swe_max_hm3) + '<span class="unitat">hm³</span>';
      document.getElementById('k-swe-d').textContent = ind.data_swe_max ? 'màxim, el ' + dataLlarga(ind.data_swe_max) + ' (model ERA5-Land)' : '';
    }
    // Xifra: dies de neu acumulats vs. mitjana fins a la mateixa data
    if (iu >= 0) {
      var acum = 0, acumM = 0, ok = true;
      for (var i = 0; i <= iu; i++) {
        acum += (mz.total[i] || 0) / 100;
        var mm = climaDia(cl && cl.mitjana, dataIdx(t, i));
        if (mm == null && dataIdx(t, i).slice(5) !== '02-29') { ok = false; } acumM += (mm || 0) / 100;
      }
      document.getElementById('k-dies').innerHTML = num(acum) + '<span class="unitat">dies</span>';
      var dif = Math.round(acum - acumM);
      // MODIS (context de llarg termini): sempre amb la font i el període, perquè no es confongui amb el «% de l'habitual» de Sentinel-2
      document.getElementById('k-dies-d').textContent = (!ok ? 'des de l\'1 d\'octubre' :
        (dif === 0 ? 'com la mitjana ' + periode() : (Math.abs(dif) + (Math.abs(dif) === 1 ? ' dia' : ' dies') + (dif > 0 ? ' més' : ' menys') + ' que la mitjana ' + periode())) + (enCurs ? ' a aquesta data' : '')) + ' (MODIS)';
    }
    // Xifra: isoterma
    var xs = t.xema && t.xema.isoterma, ii = ultimIdx(xs);
    if (enCurs && ii >= 0) {
      document.getElementById('k-iso').innerHTML = num(xs[ii]) + '<span class="unitat">m</span>';
      document.getElementById('k-iso-d').textContent = 'el ' + dataLlarga(dataIdx(t, ii)) + ' (estacions XEMA)';
    } else {
      var isoH = ((resum.indicadors[t.temporada] || {})[ZONA_TOTA] || {}).isoterma_hivern;
      document.getElementById('k-iso').innerHTML = num(isoH) + '<span class="unitat">m</span>';
      document.getElementById('k-iso-d').textContent = isoH != null ? 'mitjana de desembre a març' : 'sense dades de les estacions';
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
    var txt = '', ig = null;
    if (iu >= 0 && cl) {
      ig = ultimDiaGrafic(t, iu); var dd = dataIdx(t, ig), vv = mz.total[ig];
      var mm2 = climaDia(cl.mitjana, dd), p10 = climaDia(cl.p10, dd), p90 = climaDia(cl.p90, dd);
      if (mm2) {
        // Sense xifres pròpies d'avui (les d'avui són les de Sentinel-2, a dalt): MODIS només situa la temporada entre les del 2000 ençà
        txt = 'Context de 25 anys (MODIS, 500 m): el ' + dataLlarga(dd) + ' la temporada ' + (vv > p90 ? 'era de les més nevades des del 2000 en aquesta data.' :
              vv < p10 ? 'era de les que tenien menys neu des del 2000 en aquesta data.' : vv >= mm2 ? 'era dins del rang ' + periode() + ', per sobre de la mitjana d\'aquests anys.' :
              'era dins del rang ' + periode() + ', per sota de la mitjana d\'aquests anys.');
      }
    }
    var tSca = document.getElementById('t-sca');
    tSca.textContent = cl ? txt + ' La banda grisa és on cauen 8 de cada 10 temporades.' : 'La mitjana i el rang de referència sortiran quan s\'hagin calculat les temporades anteriors.';
    // MODIS pot dir una cosa diferent de la xifra de Sentinel-2 de la portada: es diu per què, perquè no sembli una contradicció
    if (cl && txt) {
      var nota = function (t) { var s = document.createElement('span'); s.textContent = ' ' + t; tSca.appendChild(s); };
      if (t.modis.clar && ig != null && t.modis.clar[ig] != null && t.modis.clar[ig] < 50) { nota('Aquell dia hi havia núvols i el valor de MODIS és interpolat.'); }
      nota('No és la xifra de la portada, que és de Sentinel-2 (20 m) i es compara amb les temporades des del 2017: MODIS (500 m) es compara amb les del 2000 ençà, i per això poden no coincidir.');
    }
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
    sets.push({ label: 'Temporada ' + nomTemp(t.temporada), data: punts(t, ez.swe, hm3), borderColor: c.neu, backgroundColor: c.neu + '22', fill: 'origin', borderWidth: 2.6, order: 1, degradat: true });
    dibuixa('g-swe', { type: 'line', data: { datasets: sets }, options: opcions({
      plugins: { legend: { labels: llegendaRang() }, tooltip: tooltipData('hm³') },
      scales: { x: eix(t.temporada), y: { beginAtZero: true, title: { display: true, text: 'hm³' } } } }) });
    var iw = ultimIdx(ez.swe), txt = '', aa = !t.complet ? araAigua(zona, t.temporada) : null;
    if (iw >= 0) {
      var d = dataIdx(t, ultimDiaGrafic(t, iw)), v = ez.swe[ultimDiaGrafic(t, iw)], m = cl && climaDia(cl.mitjana, d);
      // La quantitat d'ara és la millor estimació (Sentinel-2 + estacions, com a Hidrologia); el model ERA5-Land
      // d'aquest gràfic només serveix per comparar amb el període climàtic (periode())
      txt = (aa && aa.hm3 >= 0.5 ? 'Ara: de l\'ordre de ' + fmtAprox(aa.hm3) + ' hm³ d\'aigua a la neu (estimació BETA, Sentinel-2 + estacions, ' + dataCurta(aa.data) + '). ' : '') +
            'El gràfic és el model ERA5-Land, que sol quedar-se curt però permet comparar amb el ' + periode() +
            (m && m >= 5 ? ': el ' + dataLlarga(d) + ' hi havia un ' + num(100 * v / m) + ' % de l\'aigua normal per aquella data.' : '.') + ' 1 hm³ = mil milions de litres.';
    }
    document.getElementById('t-swe').textContent = txt;
    dibuixa('g-bal', { type: 'bar', data: { datasets: [
      { label: 'Neu caiguda', data: punts(t, ez.neu), backgroundColor: c.neu, borderWidth: 0, barPercentage: 1, categoryPercentage: 1 },
      { label: 'Neu fosa', data: punts(t, ez.fusio, function (v) { return -v; }), backgroundColor: c.fusio, borderWidth: 0, barPercentage: 1, categoryPercentage: 1 }
    ] }, options: opcions({
      plugins: { legend: { labels: { pointStyle: 'rect' } }, tooltip: { callbacks: {
        title: function (it) { return it.length ? dataLlarga(it[0].parsed.x) : ''; },
        label: function (it) { return it.dataset.label + ': ' + num(Math.abs(it.parsed.y), 1) + ' mm'; } } } },
      scales: { x: Chart.helpers.merge(eix(t.temporada), { stacked: true, offset: false }), y: { stacked: true, title: { display: true, text: 'mm' },
                ticks: { callback: function (v, i, tt) { return num(Math.abs(v), tt.some(function (x) { return x.value % 1; }) ? 1 : 0); } } } } }) });    var suma = function (sr) { return punts(t, sr).reduce(function (a, p) { return p.y != null ? (a || 0) + p.y : a; }, null); };
    var sN = suma(ez.neu), sF = suma(ez.fusio);
    frase('k-bal', sN != null ? (t.complet ? 'Tota la temporada: ' : 'Aquesta temporada, fins ara: ') + num(sN) +
      ' mm d\'aigua en neu caiguda i ' + num(sF || 0) + ' mm en neu fosa.' : '');
  }

  // ---------- 3. Història des del 2000
  var METRIQUES = [
    { k: 'dies_neu', nom: 'Dies de neu', unitat: 'dies', titol: 'Dies de neu per temporada', mes: 'més', desc: 'Nombre mitjà de dies que un punt de la zona ha estat nevat (de l\'1 d\'octubre al 31 de juliol).' },
    // Landsat sol: té fitxer propi (qualitat/landsat/serie.py) i no s'enganxa mai a Sentinel-2 ni a MODIS (cada satèl·lit
    // veu una mica més o menys de neu, i la unió faria un salt fals)
    { k: 'landsat', nom: 'Neu des del 1984', unitat: '%', unitatPendent: 'punts', beta: true, etiqueta: 'Neu mitjana', titol: 'Neu mitjana de l\'hivern amb Landsat', desc: 'Part del terreny per sobre dels 1.000 m que està nevada, de mitjana, de l\'1 de novembre al 31 de maig.',
      context: 'La sèrie acaba l\'hivern 2020-21, i només es pot comparar amb ella mateixa: cada satèl·lit veu una mica més o menys de neu.' },
    { k: 'sup_max_km2', nom: 'Superfície màxima', unitat: 'km²', titol: 'Superfície nevada màxima', desc: 'La superfície nevada més gran de la temporada (MODIS).' },
    { k: 'swe_max_hm3', nom: 'Aigua màxima', unitat: 'hm³', titol: 'Màxim d\'aigua a la neu', desc: 'El màxim d\'aigua emmagatzemada a la neu de la temporada (ERA5-Land).' },
    { k: 'neu_caiguda_mm', nom: 'Neu caiguda', unitat: 'mm', titol: 'Neu caiguda (mm d\'aigua)', desc: 'Total de neu caiguda a la temporada, en mm d\'aigua (ERA5-Land).' },
    { k: 'fusio', nom: 'Data de fusió', unitat: '', data: true, titol: 'Data en què es fon la meitat de la neu', desc: 'Primer dia en què la superfície nevada baixa definitivament per sota de la meitat del màxim. Com més amunt, més tard es fon.' },
    { k: 't_hivern', nom: 'Temperatura d\'hivern', unitat: '°C', dec: 1, calor: true, titol: 'Temperatura mitjana de desembre a febrer', desc: 'Temperatura mitjana a 2 m per sobre dels 1.000 m, de desembre a febrer (ERA5-Land).' },
    { k: 'isoterma_hivern', nom: 'Isoterma d\'hivern', unitat: 'm', calor: true, nomesTota: true, titol: 'Isoterma de 0 °C mitjana de desembre a març', desc: 'Altitud mitjana de la isoterma de 0 °C de desembre a març, sempre amb les mateixes 10 estacions de la XEMA. Només per a tota l\'àrea, des de la temporada 2002-03.',
      // Sèrie curta: no es presenta com a «tendència clara». ERA5: qualitat/proves/isoterma_era5.py (hiverns 1959-60 a 2025-26)
      curt: 'La prova de Mann-Kendall la dona per significativa (95 %), però el període és curt i el resultat depèn molt de l\'any on comença.',
      context: 'A llarg termini la pujada és més lenta: 53 m per dècada entre els hiverns de 1959-60 i 2025-26 (interval del 95 %: de +26 a +79), segons la reanàlisi ERA5.' },
    { k: 'albedo_primavera', nom: 'Albedo de primavera', unitat: '%', dec: 1, titol: 'Albedo mitjà de la neu al març i l\'abril', desc: 'Com més baix, més bruta o envellida és la neu i més de pressa es fon.' }
  ];
  function pintaXipsMetrica() {
    var fila = document.getElementById('h-xips'), x = fila.scrollLeft;      // al mòbil la fila llisca: no ha de tornar al principi
    fila.innerHTML = METRIQUES.map(function (m) {
      return '<button type="button" class="xip" style="--c: var(--neu)" data-m="' + m.k + '" aria-pressed="' + (m.k === metrica) + '">' + m.nom + '</button>';
    }).join('');
    fila.scrollLeft = x;
  }
  document.getElementById('h-xips').addEventListener('click', function (e) {
    var b = e.target.closest('.xip'); if (!b) { return; }
    metrica = b.dataset.m; pintaXipsMetrica(); pintaHistoria(selZ.value, Number(selT.value));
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
    if (v == null) { return null; }
    if (m.data) { var d = parseData(v); return Math.round((d - new Date(a + 1, 0, 1)) / 86400000); }
    return v;
  }
  function textMetrica(m, v, a) {
    if (v == null) { return '–'; }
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
    var m1 = Math.floor((ord.length - Cg) / 2), m2 = Math.floor((ord.length + Cg) / 2);
    var lo = m1 >= 1 ? ord[m1 - 1] : null, hi = m2 < ord.length ? ord[m2] : null;
    return { b: b, a: a, z: z, lo: lo, hi: hi };
  }
  function pintaHistoria(zona, triat) {
    var m = METRIQUES.filter(function (x) { return x.k === metrica; })[0], c = colors();
    var z = m.nomesTota ? ZONA_TOTA : zona;
    document.getElementById('h-titol').textContent = m.titol + (m.nomesTota ? ' · tot el Pirineu català' : ' · ' + netejaNom(zona));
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
      ['h-franges', 't-hist', 'h-records'].forEach(function (id) { document.getElementById(id).textContent = ''; });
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
        setTimeout(function () { selT.value = files[i].a; pinta(); }, 0);
      },
      plugins: { legend: { display: false }, tooltip: { filter: function (it) { return !it.dataset.amagaTooltip; }, footerFont: { weight: '500', size: 11.5 }, footerMarginTop: 6, callbacks: {
        footer: function (it) { return document.getElementById('g-hist').$tactil && it.length && files[it[0].dataIndex].a !== triat && triable(files[it[0].dataIndex].a) ? 'Toca-la de nou per triar aquesta temporada' : ''; },
        title: function (it) { var f = files[it[0].dataIndex]; return 'Temporada ' + nomTemp(f.a) + (f.complet ? '' : ' (en curs)'); },
        label: function (it) {
          var f = files[it.dataIndex], tx = it.dataset.label + ': ' + textMetrica(m, it.parsed.y, f.a);
          return f.marge != null && it.dataset.type === 'bar' ? [tx + ' (±' + num(f.marge) + ')', 'Dies amb imatge clara: ' + f.imatges] : tx;
        } } } },
      scales: { x: { type: 'category', ticks: { autoSkip: true, maxRotation: 0, autoSkipPadding: 8 } },
                y: { min: minY == null ? undefined : (m.k === 'isoterma_hivern' ? Math.floor(minY / 100) * 100 : Math.floor(minY)), beginAtZero: minY == null,
                     title: { display: !!m.unitat || m.data, text: m.data ? 'data' : m.unitat },
                     ticks: { callback: function (v) { return m.data ? dataCurta(new Date(2001, 0, 1 + v).getTime()) : num(v, m.dec && Math.abs(v) < 10 ? 1 : 0); } } } } }) });

    // Franges de color (una per temporada) i rècords
    var fr = document.getElementById('h-franges');
    var lo2 = Math.min.apply(null, completes.map(function (f) { return f.v; })), hi2 = Math.max.apply(null, completes.map(function (f) { return f.v; }));
    fr.innerHTML = files.map(function (f) {
      if (f.v == null) { return '<i></i>'; }
      var k = hi2 > lo2 ? (f.v - mitj) / Math.max(hi2 - mitj, mitj - lo2) : 0; if (m.calor) { k = -k; }
      var col = k >= 0 ? 'rgba(31,111,235,' + (0.12 + 0.85 * k) + ')' : 'rgba(232,89,12,' + (0.12 - 0.85 * k) + ')';
      return '<i title="' + nomTemp(f.a) + ': ' + textMetrica(m, f.v, f.a) + '" style="background:' + col + (f.complet ? '' : ';opacity:.45') + '"></i>';
    }).join('') + '<span>' + (files.length ? nomTemp(files[0].a) : '') + '</span><span>' + nomTemp(files[files.length - 1].a) + '</span>';

    // Cada frase en un <span> propi perquè el traductor (es/en) les trobi senceres al diccionari
    var frases = [m.desc];
    if (m.k === 'landsat') {
      frases.push('La ratlla fina és el marge per falta d\'imatges clares: de mitjana, ±' + num(mitjana(files.map(function (f) { return f.marge; }))) + ' punts.');
      frases.push('Si les ratlles de dos hiverns se solapen, no es pot dir quin va tenir més neu.');
    }
    if (tr) {
      var perDecada = tr.b * 10, clar = Math.abs(tr.z) >= 1.96;
      var tx = m.data ? (Math.abs(Math.round(perDecada)) + ' dies ' + (perDecada < 0 ? 'abans' : 'més tard'))
                      : (num(Math.abs(perDecada), m.dec || (Math.abs(perDecada) < 10 ? 1 : 0)) + ' ' + (m.unitatPendent || m.unitat) + (perDecada < 0 ? ' menys' : ' més'));
      var dec = m.dec || (Math.abs(perDecada) < 10 ? 1 : 0), sg = function (v) { return (v < 0 ? '−' : '+') + num(Math.abs(v), dec); };
      frases.push('Tendència: ' + tx + ' per dècada (' + completes[0].a + '–' + (completes[completes.length - 1].a + 1) + ').');
      if (tr.lo != null && tr.hi != null) { frases.push('Interval del 95\u00a0% del pendent: de ' + sg(tr.lo * 10) + ' a ' + sg(tr.hi * 10) + (m.data ? ' dies' : ' ' + (m.unitatPendent || m.unitat)) + ' per dècada.'); }
      frases.push(
                  clar ? m.curt || 'És una tendència clara: estadísticament significativa (prova de Mann-Kendall, 95 %).' : 'Les diferències entre anys són més grans que la tendència: encara no és estadísticament clara.',
                  m.context || '',
                  m.calor ? 'Barres: en blau, per sota de la línia de tendència (més fred); en taronja, per sobre.' : 'Barres: en blau, per sobre de la línia de tendència; en taronja, per sota.',
                  'La franja de colors de sota compara cada temporada amb la mitjana.');
    }
    var th = document.getElementById('t-hist');
    th.textContent = '';
    frases.filter(Boolean).forEach(function (f, i) { if (i) { th.appendChild(document.createTextNode(' ')); } var sp = document.createElement('span'); sp.textContent = f; th.appendChild(sp); });
    var ord = completes.slice().sort(function (p, q) { return q.v - p.v; });
    var rec = document.getElementById('h-records');
    if (!ord.length) { rec.innerHTML = ''; return; }
    var max = ord[0], min = ord[ord.length - 1];
    var etM = m.data ? 'La més tardana' : m.calor ? 'La més alta' : 'La que més', etm = m.data ? 'La més primerenca' : m.calor ? 'La més baixa' : 'La que menys';
    var actual = files.filter(function (f) { return f.a === triat; })[0];
    var pos = actual && actual.complet && actual.v != null ? ord.indexOf(actual) + 1 : null;
    var ambMarge = function (f) { return textMetrica(m, f.v, f.a) + (f.marge != null ? ' ± ' + num(f.marge) : ''); };
    rec.innerHTML = [
      ['🏔', etM, nomTemp(max.a), ambMarge(max)],
      ['🌱', etm, nomTemp(min.a), ambMarge(min)],
      ['≈', 'Mitjana ' + completes[0].a + '–' + (completes[completes.length - 1].a + 1), '', textMetrica(m, m.data ? Math.round(mitj) : mitj, 2000)],
      // Landsat: sense posició (els marges se solapen) i sense targeta si la temporada triada no és a la sèrie
      m.k === 'landsat' ? actual && ['★', 'Temporada ' + nomTemp(triat), '', ambMarge(actual)] : ['★', 'Temporada ' + nomTemp(triat), pos ? pos + 'a de ' + ord.length : (actual && !actual.complet ? 'en curs' : ''), textMetrica(m, actual && actual.v, triat)]
    ].filter(Boolean).map(function (r) { return '<div class="record"><span class="ic">' + r[0] + '</span><span class="et">' + r[1] + '</span><b>' + r[3] + '</b><span class="det">' + r[2] + '</span></div>'; }).join('');
  }

  // ---------- 4. Isoterma de 0 °C i temperatura
  function suau(pts, sigmaDies) {
    var DIA = 86400000, v = pts.filter(function (p) { return p.y != null; });
    return pts.map(function (p) {
      var s = 0, w = 0;
      v.forEach(function (q) { var d = (q.x - p.x) / (sigmaDies * DIA); if (Math.abs(d) <= 2.5) { var k = Math.exp(-0.5 * d * d); s += k * q.y; w += k; } });
      return { x: p.x, y: w > 0.6 ? Math.round(s / w) : null };
    });
  }
  function suauDec(pts, sigmaDies) {   // com suau() però sense arrodonir (temperatures)
    var DIA = 86400000, v = pts.filter(function (p) { return p.y != null; });
    return pts.map(function (p) {
      if (p.y == null) { return p; }
      var s = 0, w = 0;
      v.forEach(function (q) { var d = (q.x - p.x) / (sigmaDies * DIA); if (Math.abs(d) <= 2.5) { var k = Math.exp(-0.5 * d * d); s += k * q.y; w += k; } });
      return { x: p.x, y: s / w };
    });
  }
  function pintaIsoterma(t, zona, c) {
    var xs = t.xema && t.xema.isoterma, buit = document.getElementById('iso-buit');
    var sets = [], tieneIso = xs && xs.some(function (x) { return x != null; });
    buit.hidden = !!tieneIso;
    var pIso = tieneIso ? punts(t, xs) : [];
    if (tieneIso) {
      sets.push({ label: 'Isoterma 0 °C (diària)', data: pIso, borderColor: c.calid + '55', backgroundColor: c.calid + '55', borderWidth: 1, order: 3, spanGaps: false, amagaTooltip: true });
      sets.push({ label: 'Isoterma 0 °C', data: suau(pIso, 3), borderColor: c.calid, backgroundColor: c.calid, borderWidth: 2.4, order: 1, spanGaps: true });
      var clI = (resum.clima[ZONA_TOTA] || {}).isoterma;
      if (clI) {
        sets.push({ label: 'Isoterma mitjana ' + periodeIso(), data: suau(puntsClima(t.temporada, clI.mitjana), 5), borderColor: c.gris, borderDash: [6, 4], borderWidth: 1.4, order: 2, spanGaps: true });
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
      sets.push({ label: 'Cota de neu (Sentinel-2) · ' + netejaNom(zona), data: suau(cota, 5), borderColor: c.neu, backgroundColor: c.neu, borderWidth: 2.4,
                  pointRadius: 3, pointHoverRadius: 5, order: 0, spanGaps: true });
    }
    if (!tieneIso && cota.length) { buit.hidden = true; }
    dibuixa('g-iso', { type: 'line', data: { datasets: sets }, options: opcions({
      plugins: { tooltip: tooltipData('m') },
      scales: { x: eix(t.temporada), y: { min: 0, max: 4000, title: { display: true, text: 'Altitud (m)' } } } }) });
    var txt = [];
    if (tieneIso) {
      var hivern = pIso.filter(function (p) { var mm = new Date(p.x).getMonth(); return p.y != null && (mm === 11 || mm <= 1); });
      var alts = hivern.filter(function (p) { return p.y >= 2500; }).length;
      var mI = mitjana(pIso.map(function (p) { return p.y; }));
      txt.push('Isoterma mitjana d\'aquesta temporada: ' + num(mI) + ' m.');
      if (hivern.length) { txt.push('De desembre a febrer, ' + alts + (alts === 1 ? ' dia' : ' dies') + ' amb la isoterma per sobre dels ' + num(2500) + ' m (pluja o fusió fins a l\'alta muntanya).'); }
      if (t.xema.estacions) { txt.push('La isoterma es calcula amb ' + t.xema.estacions.length + ' estacions XEMA (' + num(t.xema.estacions[0][2]) + '–' + num(t.xema.estacions[t.xema.estacions.length - 1][2]) + ' m).'); }
      if (cota.length) { txt.push('La cota de neu de Sentinel-2 (on més de la meitat del terreny és nevat) ha estat de mitjana ' + num(mitjana(cota.map(function (p) { return p.y; }))) + ' m.'); }
    } else if (!cota.length) {
      document.getElementById('iso-buit-t').textContent = 'Encara no hi ha dades de les estacions per a aquesta temporada.';
    }
    if (!cota.length && t.temporada < 2017) { txt.push('La cota de neu de Sentinel-2 només existeix des de la temporada 2017-18.'); }
    document.getElementById('t-iso').textContent = txt.join(' ');

    var ez = (t.era5 || {})[zona] || {}, clT = (resum.clima[zona] || {}).t;
    var setsT = clT ? rangSets(c, clT) : [];
    setsT.push({ label: 'Temporada ' + nomTemp(t.temporada), data: suauDec(punts(t, ez.t), 2), borderColor: c.calid, backgroundColor: c.calid, borderWidth: 2, order: 1 });
    dibuixa('g-temp', { type: 'line', data: { datasets: setsT }, options: opcions({
      plugins: { legend: { labels: llegendaRang() }, tooltip: tooltipData('°C', 1) },
      scales: { x: eix(t.temporada), y: { title: { display: true, text: '°C' }, grid: { color: function (ctx) { return ctx.tick && ctx.tick.value === 0 ? c.suau : c.reixa; } } } } }) });
    var kT = clT ? contraClima(punts(t, ez.t), puntsClima(t.temporada, clT.mitjana)) : null;
    frase('k-temp', kT ? (t.complet ? 'Tota la temporada: ' : 'Aquesta temporada, fins ara: ') + num(kT.m, 1) + ' °C de mitjana, ' +
      (Math.abs(kT.d) < 0.25 ? 'com la mitjana dels mateixos dies.' : num(Math.abs(kT.d), 1) + ' °C ' + (kT.d < 0 ? 'més fred' : 'més càlid') + ' que la mitjana dels mateixos dies.') : '');
  }

  // ---------- 5. Fusió i albedo
  function pintaFusio(t, zona, c) {
    var ind = resum.indicadors[t.temporada] || {};
    document.getElementById('f-files').innerHTML = resum.zones.map(function (z) {
      var r = ind[z] || {};
      var dc = function (d) { return d ? dataCurta(d) + (t.complet ? '' : '*') : '–'; };   // temporada en curs: dates provisionals
      return '<tr data-z="' + z.replace(/"/g, '&quot;') + '"' + (z === zona ? ' class="triada"' : '') + '><td>' + netejaNom(z) + '</td>' +
        '<td class="n">' + dc(r.data_max) + '</td><td class="n">' + dc(r.data_swe_max) + '</td><td class="n">' + dc(r.fusio) + '</td>' +
        '<td class="n">' + (r.vel_fusio_km2_dia != null ? num(r.vel_fusio_km2_dia, r.vel_fusio_km2_dia < 10 ? 1 : 0) + ' km²/dia' : '–') + '</td>' +
        '<td class="n">' + (r.fusio_mm_dia != null ? num(r.fusio_mm_dia, 1) + ' mm/dia' : '–') + '</td><td class="n">' + dc(r.fi_neu_swe) + '</td></tr>';
    }).join('');
    document.getElementById('f-prov').hidden = !!t.complet;
    var mz = t.modis.zones[zona] || {}, cl = (resum.clima[zona] || {}).albedo, sets = [];
    if (cl) { sets.push({ label: 'Mitjana ' + periode(), data: puntsClima(t.temporada, cl.mitjana), borderColor: c.gris, borderDash: [6, 4], borderWidth: 1.6, order: 2 }); }
    sets.push({ label: 'Temporada ' + nomTemp(t.temporada), data: punts(t, mz.albedo), borderColor: c.neu, backgroundColor: c.neu, borderWidth: 2.4, order: 1 });
    dibuixa('g-alb', { type: 'line', data: { datasets: sets }, options: opcions({
      plugins: { tooltip: tooltipData('%', 1) },
      scales: { x: eix(t.temporada), y: { suggestedMin: 30, suggestedMax: 90, title: { display: true, text: '%' } } } }) });
    var kA = cl ? contraClima(punts(t, mz.albedo), puntsClima(t.temporada, cl.mitjana)) : null;
    frase('k-alb', kA ? (t.complet ? 'Tota la temporada: ' : 'Aquesta temporada, fins ara: ') + 'albedo mitjà del ' + num(kA.m) + ' %, ' +
      (Math.abs(kA.d) < 1 ? 'com la mitjana dels mateixos dies.' : num(Math.abs(kA.d)) + (Math.round(Math.abs(kA.d)) === 1 ? ' punt ' : ' punts ') + (kA.d < 0 ? 'per sota' : 'per sobre') + ' de la mitjana dels mateixos dies.') : '');
    // Per sota del 40 % (al desembre del 2000–2023 la mitjana anava del 50 al 65 %) és més probable un efecte del sensor
    // (poca neu, sol baix, píxels barrejats) que neu bruta. Va en un node a part perquè el traductor el trobi sencer.
    if (kA && kA.m < 40) { var av = document.createElement('span'); av.textContent = 'Un albedo per sota del 40 % és poc fiable: amb poca neu i el sol baix, el píxel de 500 m barreja neu, roca i ombra, i pot ser un efecte del sensor més que no pas neu bruta. Pren-lo amb prudència.'; var ka = document.getElementById('k-alb'); ka.appendChild(document.createTextNode(' ')); ka.appendChild(av); }
  }
  document.getElementById('f-files').addEventListener('click', function (e) {
    var tr = e.target.closest('tr[data-z]'); if (!tr) { return; }
    selZ.value = tr.dataset.z; pinta();
  });

  // ---------- 6. Rànquing
  var COLS = [
    { k: 'dies_neu', nom: 'Dies de neu', f: function (v) { return num(v); } },
    { k: 'sup_max_km2', nom: 'Sup. màxima', f: function (v) { return num(v) + ' km²'; } },
    { k: 'swe_max_hm3', nom: 'Aigua màxima', f: function (v) { return num(v) + ' hm³'; } },
    { k: 'neu_caiguda_mm', nom: 'Neu caiguda', f: function (v) { return num(v) + ' mm'; } },
    { k: 'fusio', nom: 'Meitat fosa', data: true },
    { k: 't_hivern', nom: 'T hivern', f: function (v) { return num(v, 1) + ' °C'; } }
  ];
  document.getElementById('r-cap').addEventListener('click', function (e) {
    var th = e.target.closest('th[data-k]'); if (!th) { return; }
    if (ordre.col === th.dataset.k) { ordre.desc = !ordre.desc; } else { ordre.col = th.dataset.k; ordre.desc = th.dataset.k !== 't_hivern'; }
    pintaRanquing(selZ.value, Number(selT.value));
  });
  document.getElementById('r-files').addEventListener('click', function (e) {
    var tr = e.target.closest('tr[data-a]'); if (!tr) { return; }
    selT.value = tr.dataset.a; pinta();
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
  function pintaRanquing(zona, triat) {
    var col = COLS.filter(function (x) { return x.k === ordre.col; })[0];
    document.getElementById('r-cap').innerHTML = '<th class="n">#</th><th>Temporada</th>' + COLS.map(function (x) {
      return '<th class="n ordenable' + (x.k === ordre.col ? ' actiu' : '') + '" data-k="' + x.k + '">' + x.nom + (x.k === ordre.col ? (ordre.desc ? ' ▼' : ' ▲') : '') + '</th>';
    }).join('');
    var files = resum.temporades.map(function (a) { return { a: a, r: (resum.indicadors[a] || {})[zona] || {} }; });
    var val = function (f) { var v = f.r[col.k]; return v == null ? null : col.data ? valorMetrica({ k: col.k, data: true }, f.r, f.a) : v; };
    files.sort(function (p, q) {
      var vp = val(p), vq = val(q);
      if (p.r.complet !== q.r.complet) { return p.r.complet ? -1 : 1; }
      if (vp == null || vq == null) { return vp == null ? 1 : -1; }
      return ordre.desc ? vq - vp : vp - vq;
    });
    var vals = files.filter(function (f) { return f.r.complet; }).map(val).filter(function (v) { return v != null; });
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    var pos = 0;
    document.getElementById('r-files').innerHTML = files.map(function (f) {
      if (f.r.complet) { pos++; }
      var medalla = f.r.complet && pos <= 3 ? ['🥇', '🥈', '🥉'][pos - 1] : f.r.complet ? pos : '–';
      return '<tr data-a="' + f.a + '" class="' + (f.a === triat ? 'triada' : '') + (f.r.complet ? '' : ' en-curs') + '"><td class="n">' + medalla + '</td><td>' + nomTemp(f.a) + (f.r.complet ? '' : ' (en curs)') + '</td>' +
        COLS.map(function (x) {
          var v = f.r[x.k], txt = v == null ? '–' : x.data ? dataCurta(v) : x.f(v), barra = '';
          if (x.k === col.k && v != null && hi > lo) {
            var vv = val(f), k = Math.max(0, Math.min(1, (vv - lo) / (hi - lo))); barra = '<span class="barra-neu" style="width:' + Math.round(6 + 44 * k) + 'px"></span>';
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
    'n': [0, 'normal', '#cfd8e3', '#55698a'], '0': [1, 'una mica sec', '#fde68a', '#a88a1e'], '1': [2, 'sequera moderada', '#fdba74', '#d9822b'],
    '2': [3, 'sequera severa', '#f97316', '#f97316'], '3': [4, 'sequera extrema', '#dc2626', '#ef4444'], '4': [5, 'rècord: la més baixa des del 2000', '#7f1d1d', '#b91c1c'],
    '-': [null, 'sense temporada', 'rgba(148,163,184,.18)', 'rgba(148,163,184,.07)'] };
  var MESOS_LLARGS = ['Novembre', 'Desembre', 'Gener', 'Febrer', 'Març', 'Abril', 'Maig'];
  var MES_FRASE = ['novembre', 'desembre', 'gener', 'febrer', 'març'];
  function colSeq(k) { var e = SEQ[k]; return e ? e[fosc() ? 3 : 2] : 'transparent'; }
  function nomCurt(z) { return CURT[z] || netejaNom(z); }
  function signe(x, d) { return (x < 0 ? '−' : x > 0 ? '+' : '') + num(Math.abs(x), d); }
  // «p = 0,05», «p = 0,0005» o «p ≤ 0,0001» (sense «<»: el diccionari del navegador no admet claus amb «<»)
  function pv(p) { return p < 0.0001 ? '≤ 0,0001' : '= ' + num(p, p < 0.001 ? 4 : p < 0.01 ? 3 : 2); }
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
    cx.innerHTML = xips.map(function (t) {
      return '<button type="button" class="xip-any" data-t="' + t + '" aria-pressed="' + (t === seqTemp) + '">' + nomTemp(t) + (t === actual ? ' (en curs)' : '') + '</button>';
    }).join('');
    // Semàfor d'avui (temporada en curs) i titular de la zona triada
    var sem = document.getElementById('seq-semafor'), tit = document.getElementById('seq-titular');
    sem.innerHTML = ''; tit.textContent = '';
    var av = S.actual || {};
    ind.zones.forEach(function (z) {
      var e = av[z]; if (!e) { return; }
      var li = document.createElement('li'); if (z === zona) { li.className = 'triada'; }
      var pt = document.createElement('i'); pt.style.background = colSeq(e.classe); li.appendChild(pt);
      span(li, nomCurt(z), 'sem-zona');
      span(li, SEQ[e.classe] ? SEQ[e.classe][1] : '–', 'sem-classe');
      if (e.classe !== 'n' && e.classe !== '-') { span(li, (e.sequera_des_de && e.classe !== '0' ? 'des del ' + dataCurta(e.sequera_des_de) : 'des del ' + dataCurta(e.des_de)), 'sem-des'); }
      sem.appendChild(li);
    });
    var ez = av[zona];
    if (ez) {
      span(tit, netejaNom(zona) + ': ');
      var cl = ez.classe, txt;
      if (cl === 'n') { txt = 'sense sequera de neu: el ' + num(ez.percentil) + ' % de les temporades tenien menys neu a aquesta data.'; }
      else if (cl === '-') { txt = 'encara no és temporada de neu (l\'habitual és menys d\'un 10 % nevat).'; }
      else if (cl === '0') { txt = 'una mica sec des del ' + dataCurta(ez.des_de) + '.'; }
      else { txt = (cl === '4' ? 'rècord de poca neu' : SEQ[cl][1]) + ' des del ' + dataCurta(ez.sequera_des_de || ez.des_de) + '.'; }
      span(tit, txt.replace(/\.\.$/, '.'), 'sem-clau');   // «des del 7 des.» ja acaba en punt
      span(tit, ' ');
      span(tit, 'Dada del ' + dataCurta(ez.data) + ' (MODIS).', 'sem-font');
    }
    // Franja: una fila per zona (la de dalt, tot el Pirineu), un color per dia
    var t = S.temporades[String(seqTemp)] || {}, zs = ind.zones.slice().reverse();
    var ds = zs.map(function (z) {
      var e = t[z] || { classes: '' }, dies = diesTemporada(seqTemp, e.classes.length), dat = [];
      for (var i = 0; i < e.classes.length; i++) {
        var k = e.classes[i]; if (k === '.') { continue; }
        dat.push({ x: dies[i], y: SEQ[k] ? SEQ[k][0] : null, u: 1, k: k, p: e.percentil ? e.percentil[i] : null });
      }
      return { label: netejaNom(z), data: dat, parsing: { xAxisKey: 'x', yAxisKey: 'u' }, stack: 's', barPercentage: 1, categoryPercentage: 1, borderWidth: 0,
               backgroundColor: function (ctx) { var r = ctx.raw; return r ? colSeq(r.k) : 'transparent'; }, hoverBackgroundColor: function (ctx) { var r = ctx.raw; return r ? colSeq(r.k) : 'transparent'; } };
    });
    var ultimaD = null;
    if (seqTemp === actual) { var ea = av[ZONA_TOTA]; ultimaD = ea ? parseData(ea.data).getTime() : null; }
    var ex = eix(seqTemp);
    if (seqTemp !== actual) { ex.max = new Date(seqTemp + 1, 5, 1).getTime(); }
    dibuixa('g-seq', { type: 'bar', data: { datasets: ds }, options: opcions({
      animation: false, interaction: { mode: 'nearest', intersect: true },
      plugins: { legend: { display: false }, tooltip: { callbacks: {
        title: function (it) { return it.length ? it[0].dataset.label + ' · ' + dataLlarga(it[0].raw.x) : ''; },
        label: function (it) { var r = it.raw; return SEQ[r.k][1] + (r.p != null ? ' (percentil ' + num(r.p) + ')' : ''); } } } },
      scales: { x: Chart.helpers.merge(ex, { offset: false, grid: { display: false } }),
                y: { stacked: true, min: 0, max: zs.length, grid: { display: false }, border: { display: false },
                     afterBuildTicks: function (sc) { sc.ticks = zs.map(function (z, i) { return { value: i + 0.5 }; }); },
                     ticks: { autoSkip: false, color: c.text, font: function (ctx) { var z = zs[Math.floor(ctx.tick ? ctx.tick.value : 0)]; return { weight: z === zona ? '700' : '400', size: 11.5 }; },
                              callback: function (v) { return nomCurt(zs[Math.floor(v)]); } } } } }) });
    // Llegenda i nota
    document.getElementById('seq-llegenda').innerHTML = ['n', '0', '1', '2', '3', '4', '-'].map(function (k) {
      return '<span><i style="background:' + colSeq(k) + '"></i>' + SEQ[k][1] + '</span>';
    }).join('');
    var ez2 = t[zona] || {}, nota = [];
    if (seqTemp !== actual || ez2.dies_s1) {
      nota.push((seqTemp === actual ? 'Aquesta temporada, fins ara: ' : 'Temporada ' + nomTemp(seqTemp) + ': ') + num(ez2.dies_s1 || 0) + ' dies en sequera moderada o pitjor.');
      if (ez2.tirada_max) { nota.push('La tirada més llarga, ' + num(ez2.tirada_max) + ' dies seguits (del ' + dataCurta(ez2.tirada_max_dates[0]) + ' al ' + dataCurta(ez2.tirada_max_dates[1]) + ').'); }
    }
    nota.push('Comparat amb ' + (seqTemp === actual ? S.n_referencia.actual : S.n_referencia.passades) + ' temporades completes des del 2000 (MODIS, context).');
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
    var ys = pts.map(function (q) { return q.y; }), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
    var sets = [{ type: 'scatter', label: 'Temporades completes', data: pts, order: 2,
      backgroundColor: pts.map(function (q) { return q.a === triat ? c.text : c.neu + 'b0'; }), borderColor: pts.map(function (q) { return q.a === triat ? c.text : c.neu; }),
      pointRadius: pts.map(function (q) { return q.a === triat ? 6.5 : 4; }), pointHoverRadius: 7 }];
    if (r.mostra) {
      sets.push({ type: 'line', label: 'Recta (mínims quadrats)', data: [{ x: x0, y: r.ordenada + r.pendent * x0 }, { x: x1, y: r.ordenada + r.pendent * x1 }],
                  borderColor: c.calid, borderWidth: 2, pointRadius: 0, order: 1 });
    }
    var ac = g.actual;
    if (ac && ac.t_hivern_fins_ara != null) {
      sets.push({ type: 'line', label: nomTemp(ac.temporada) + ' fins ara (' + ac.dies_t + ' dies d\'hivern)', data: [{ x: ac.t_hivern_fins_ara, y: Math.floor(y0 * 0.9) }, { x: ac.t_hivern_fins_ara, y: Math.ceil(y1 * 1.05) }],
                  borderColor: c.gris, borderDash: [5, 4], borderWidth: 1.6, pointRadius: 0, order: 3, amagaTooltip: true });
    }
    dibuixa('g-grau', { type: 'scatter', data: { datasets: sets }, options: opcions({
      interaction: { mode: 'nearest', intersect: true },
      plugins: { legend: { labels: { filter: function (it) { return true; } } }, tooltip: { filter: function (it) { return it.datasetIndex === 0; }, callbacks: {
        title: function (it) { return it.length ? 'Temporada ' + nomTemp(it[0].raw.a) : ''; },
        label: function (it) { return 'Hivern: ' + num(it.raw.x, 1) + ' °C · ' + num(it.raw.y) + ' dies de neu'; } } } },
      scales: { x: { type: 'linear', title: { display: true, text: 'Temperatura mitjana de l\'hivern, des.–febr. (°C, ERA5-Land)' }, ticks: { callback: function (q) { return num(q, 1); } } },
                y: { title: { display: true, text: 'Dies de neu (MODIS)' } } } }) });
    var nota = ['Cada punt és una temporada completa (' + r.n + ').'];
    if (r.mostra) { nota.push('r = ' + num(r.r, 2) + ', p ' + pv(r.p) + '. És el que ha passat des del 2000, no una projecció: els hiverns càlids solen ser també més secs, i la recta barreja totes dues coses.'); }
    if (ac && ac.t_hivern_fins_ara != null) { nota.push('La línia discontínua és la temperatura de l\'hivern en curs fins ara (provisional).'); }
    frases(document.getElementById('t-grau'), nota);
    var mes = [], sm = g.sup_max_km2, fu = g.fusio;
    if (r.mostra) { mes.push('Interval de confiança del 95 % del pendent per bootstrap (' + num(r.bootstrap.repliques) + ' rèpliques): entre ' + signe(r.ic95[0], 1) + ' i ' + signe(r.ic95[1], 1) + ' dies per grau.'); }
    if (sm) { mes.push(sm.mostra ? 'Superfície màxima: ' + signe(sm.pendent, 0) + ' km² per grau (p ' + pv(sm.p) + ').' : 'Superfície màxima: sense relació clara amb la temperatura (p ' + pv(sm.p) + ').'); }
    if (fu) { mes.push(fu.mostra ? 'Data de fusió: ' + signe(fu.pendent, 0) + ' dies per grau (p ' + pv(fu.p) + ').' : 'Data de fusió: sense relació clara amb la temperatura (p ' + pv(fu.p) + ').'); }
    mes.push('Temperatura: mitjana de desembre a febrer d\'ERA5-Land a la zona. Dies de neu: dies que, de mitjana, un punt de la zona ha estat nevat (MODIS).');
    frases(document.getElementById('grau-mes'), mes);
  }

  // --- C) El desembre no mana
  function pintaDesembre(zona) {
    var D = (ind.desembre || {})[zona]; if (!D) { return; }
    var c = colors(), n = D.mesos.length, di = 1, ai = 5, da = D.desembre_abril;
    document.getElementById('des-titol').textContent = (da.prediu ? 'Aquí el desembre sí que mana' : 'El desembre no mana') + ' (MODIS, context)';
    var b = D.tercils.baix, nb = b.baix + b.mig + b.alt, fr = document.getElementById('des-frase');
    if (da.prediu) {
      frases(fr, [netejaNom(zona) + ':', 'els desembres amb poca neu solen anar seguits d\'abrils amb poca neu (correlació ' + r2d(da.r) + ', p ' + pv(da.p) + ').']);
    } else {
      frases(fr, [netejaNom(zona) + ':', 'de ' + nb + ' desembres amb poca neu, ' + (b.baix <= nb / 3 ? 'només ' : '') + b.baix + ' van acabar amb un abril pobre i ' + b.alt + ' amb un abril dels més nevats.']);
    }
    // Mapa de calor: una barra apilada per casella (u = 1); y guarda la correlació per al CSV
    var sets = [];
    for (var i = n - 1; i >= 0; i--) {
      sets.push({ label: MESOS_LLARGS[i], stack: 'm', barPercentage: 1, categoryPercentage: 1, borderWidth: function (ctx) { var r = ctx.raw; return r && ((r.i === di && r.j === ai) || (r.i === ai && r.j === di)) ? 2.5 : 1; },
        borderColor: function (ctx) { var r = ctx.raw; return r && ((r.i === di && r.j === ai) || (r.i === ai && r.j === di)) ? c.text : (fosc() ? '#0f1b2d' : '#ffffff'); },
        parsing: { xAxisKey: 'x', yAxisKey: 'u' },
        data: D.mesos.map(function (m, j) { return { x: MESOS_LLARGS[j], y: D.r[i][j], u: 1, i: i, j: j, p: D.p[i][j], n: D.n[i][j] }; }),
        backgroundColor: function (ctx) {
          var r = ctx.raw; if (!r) { return 'transparent'; }
          if (r.i === r.j) { return fosc() ? '#2a3648' : '#e5e9f0'; }
          var v = r.y || 0, clar = r.p != null && r.p < 0.05, al = (clar ? 0.25 + 0.7 * Math.min(1, Math.abs(v)) : 0.10 + 0.15 * Math.min(1, Math.abs(v)));
          return v >= 0 ? 'rgba(31,111,235,' + al.toFixed(2) + ')' : 'rgba(232,89,12,' + al.toFixed(2) + ')';
        } });
    }
    var textCaselles = { id: 'textCaselles', afterDatasetsDraw: function (ch) {
      var x = ch.ctx; x.save(); x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = (ch.width < 420 ? '11' : '12') + 'px ' + (Chart.defaults.font.family || 'sans-serif');
      ch.data.datasets.forEach(function (ds, k) {
        ch.getDatasetMeta(k).data.forEach(function (el, j) {
          var r = ds.data[j]; if (!r || r.i === r.j) { return; }
          var clar = r.p != null && r.p < 0.05;
          x.fillStyle = clar && Math.abs(r.y) > 0.5 ? '#fff' : (fosc() ? '#dfe7f2' : '#1d2330');
          x.globalAlpha = clar ? 1 : 0.6;
          x.fillText(r2d(r.y), el.x, (el.y + el.base) / 2);
        });
      });
      x.restore(); } };
    dibuixa('g-des', { type: 'bar', data: { labels: MESOS_LLARGS, datasets: sets }, plugins: [textCaselles], options: opcions({
      animation: false, interaction: { mode: 'nearest', intersect: true },
      plugins: { legend: { display: false }, tooltip: { callbacks: {
        title: function (it) { var r = it.length && it[0].raw; return r ? MESOS_LLARGS[r.i] + ' · ' + MESOS_LLARGS[r.j] : ''; },
        label: function (it) { var r = it.raw; return r.i === r.j ? '–' : 'Correlació ' + r2d(r.y) + ' (p ' + pv(r.p) + ', ' + r.n + ' temporades)'; } } } },
      scales: { x: { stacked: true, position: 'top', grid: { display: false }, border: { display: false }, ticks: { color: c.text, autoSkip: false, callback: function (v, i) { var m = MESOS_LLARGS[i]; return ch3(m); } } },
                y: { stacked: true, min: 0, max: n, reverse: false, grid: { display: false }, border: { display: false },
                     afterBuildTicks: function (sc) { var t = []; for (var k = 0; k < n; k++) { t.push({ value: k + 0.5 }); } sc.ticks = t; },
                     ticks: { autoSkip: false, color: c.text, callback: function (v) { return ch3(MESOS_LLARGS[n - 1 - Math.floor(v)]); } } } } }) });
    var nota = ['Correlació desembre-abril: ' + r2d(da.r) + ' (Spearman, ' + da.n + ' temporades' + (da.p < 0.05 ? '' : ', no significativa') + ').'];
    if (D.millor_abril && !da.prediu) { nota.push('El mes que més s\'assembla a l\'abril és el ' + MES_FRASE[D.mesos.indexOf(D.millor_abril.mes)] + ' (' + r2d(D.millor_abril.r) + '): els mesos propers sí que s\'assemblen.'); }
    else { nota.push('Els mesos seguits sí que s\'assemblen; els allunyats, gairebé no.'); }
    frases(document.getElementById('t-des'), nota);
    var noms = { baix: 'baix', mig: 'mig', alt: 'alt' }, T = D.tercils, TA = D.tercils_anys;
    document.getElementById('des-taula').innerHTML = '<thead><tr><th>Desembre</th><th class="n">Abril baix</th><th class="n">Abril mig</th><th class="n">Abril alt</th></tr></thead><tbody>' +
      ['baix', 'mig', 'alt'].map(function (f) {
        return '<tr><td>' + 'Desembre ' + noms[f] + '</td>' + ['baix', 'mig', 'alt'].map(function (k) {
          return '<td class="n" title="' + TA[f][k].map(nomTemp).join(', ') + '">' + T[f][k] + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody>';
  }
  function ch3(m) {   // al mòbil, el mes en 3 lletres (de la traducció, si n'hi ha)
    if (!m) { return ''; }
    var t = window.tradueix ? window.tradueix(m) : m;
    return window.matchMedia && window.matchMedia('(max-width: 560px)').matches ? t.slice(0, 3) : t;
  }
})();
