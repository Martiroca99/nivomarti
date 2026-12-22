/* Validació: satèl·lit (Sentinel-2 i MODIS) contra el gruix de neu de les estacions XEMA. Dades a dades/validacio.json. */
(function () {
  var MESOS = { '11': 'nov.', '12': 'des.', '01': 'gen.', '02': 'febr.', '03': 'març', '04': 'abr.', '05': 'maig', '06': 'juny' };
  var ORDRE_MESOS = ['11', '12', '01', '02', '03', '04', '05', '06'];
  var CLASSES = ['sense neu', '2-10 cm', '10-30 cm', '30-100 cm', '>= 100 cm'];
  var grafics = {}, dades = null;

  function $(id) { return document.getElementById(id); }
  function fosc() { var t = document.documentElement.getAttribute('data-tema'); return t ? t === 'fosc' : window.matchMedia('(prefers-color-scheme: dark)').matches; }
  // Un formatador per a cada nombre de decimals (crear-lo a cada xifra costava desenes de ms al mòbil lent; mateix resultat)
  function num(x, d) { if (x == null || isNaN(x)) { return '–'; } d = d || 0; var f = (num.c || (num.c = {}))[d] || (num.c[d] = new Intl.NumberFormat('ca-ES', { maximumFractionDigits: d, minimumFractionDigits: d })); return f.format(Number(x)); }
  function pct(x, d) { return x == null ? '–' : num(100 * x, d == null ? 1 : d) + ' %'; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function colors() {
    var f = fosc();
    return { s2: f ? '#5aa2ff' : '#1f6feb', modis: f ? '#ffa94d' : '#e8590c', text: f ? '#dfe7f2' : '#1d2330',
             suau: f ? '#9aabc2' : '#5b6475', reixa: f ? 'rgba(154,171,194,.15)' : 'rgba(91,100,117,.12)', marca: f ? '#ff6b6b' : '#c92a2a' };
  }
  var EIX_PCT = { 'g-cop': 1, 'g-alt': 1, 'g-mes': 1, 'g-gruix': 1 };   // gràfics amb l'eix principal en %
  function opcions(extra) {
    var c = colors();
    var o = {
      locale: 'ca-ES', responsive: true, maintainAspectRatio: false, animation: { duration: 400 },
      interaction: { mode: 'index', intersect: false },
      plugins: { legend: { display: true, position: 'bottom', labels: { color: c.text, usePointStyle: true, boxWidth: 12 } },
        // Globus amb el mateix format que les taules: «87,2 %» als eixos de percentatge, dos decimals a kappa i taxes
        tooltip: { callbacks: { label: function (it) {
          var v = it.parsed.y; if (v == null) { return it.dataset.label + ': –'; }
          var pc = EIX_PCT[it.chart.canvas.id] && (it.dataset.yAxisID || 'y') === 'y';
          return it.dataset.label + ': ' + (pc ? num(v, 1) + ' %' : num(v, 2));
        } } } },
      scales: { x: { ticks: { color: c.suau, maxRotation: 0 }, grid: { color: c.reixa } },
                y: { ticks: { color: c.suau }, grid: { color: c.reixa } } }
    };
    return Chart.helpers.merge(o, extra || {});
  }
  function dibuixa(id, cfg) {
    // Llegenda com a la resta del web: una línia per a les corbes, un quadrat per a les barres
    var lg = cfg.options && cfg.options.plugins && cfg.options.plugins.legend && cfg.options.plugins.legend.labels;
    if (lg) { if (cfg.type === 'line') { lg.pointStyle = 'line'; lg.boxWidth = 26; } else { lg.usePointStyle = false; lg.boxWidth = 12; lg.boxHeight = 12; } }
    // Es crea quan és a prop de la pantalla (comu.js graficProper), com a Clima i Hidrologia: abans es feien els sis
    // gràfics de cop en arribar les dades (~0,5 s de bloqueig al mòbil lent)
    var crea = function () { if (grafics[id]) { grafics[id].destroy(); } grafics[id] = new Chart($(id), cfg); };
    if (window.graficProper) { graficProper($(id), crea); } else { crea(); }
  }
  // Etiquetes de classe amb tipografia neta: «1.000–1.800 m», «2–10 cm», «≥ 100 cm»
  function etiq(k) {
    return String(k).replace(/>=\s*/, '≥ ').replace(/(\d+)-(\d+)/, function (x, a, b) { return num(+a) + '–' + num(+b); });
  }
  function eixPct(min) {
    return { min: min, max: 100, ticks: { callback: function (v) { return v + '\u00a0%'; } } };
  }

  // ---------- resum
  function resum(d) {
    var g = d.s2.global, m = d.modis.global;
    $('x-oa').textContent = num(100 * g.exactitud, 1);
    $('x-kappa').textContent = num(g.kappa, 2);
    $('x-f1').textContent = num(g.f1, 2);
    $('x-n').textContent = num(g.n);
    $('x-est').textContent = num(d.n_estacions);
    var qualif = g.kappa >= 0.8 ? 'Acord molt bo.' : g.kappa >= 0.6 ? 'Acord bo.' : g.kappa >= 0.4 ? 'Acord moderat.' : 'Acord feble.';
    var biaix = g.biaix == null ? '' : g.biaix > 1.1 ? 'Té tendència a veure més neu de la que mesuren les estacions.' :
      g.biaix < 0.9 ? 'Té tendència a veure menys neu de la que mesuren les estacions.' : 'En conjunt, no té tendència ni a sobreestimar ni a subestimar la neu; per franges d\'altitud sí (vegeu el gràfic per altitud).';
    var peces = [
      ['b', 'Sentinel-2 encerta ' + pct(g.exactitud, 0) + ' dels dies'],
      ['span', '(' + num(g.n) + ' parelles amb ' + num(d.n_estacions) + ' estacions, temporades ' + d.temporades[0] + ' a ' + d.temporades[d.temporades.length - 1] + ').'],
      ['span', 'Kappa ' + num(g.kappa, 2) + ':'], ['span', qualif], ['span', biaix],
      ['span', d.comuns && d.comuns.n ? 'Els mateixos dies, MODIS (píxels de 500 m) encerta ' + pct(d.comuns.modis.exactitud, 0) + ' i Sentinel-2, ' + pct(d.comuns.s2.exactitud, 0) + '.' :
        'MODIS, amb píxels de 500 m, encerta ' + pct(m.exactitud, 0) + ' dels dies (kappa ' + num(m.kappa, 2) + ').'],
      ['a', 'Per què no diuen el mateix →']
    ];
    var v = $('v-veredicte'); v.textContent = ''; v.classList.remove('espera');
    peces.forEach(function (p, i) {
      if (!p[1]) { return; }
      if (i) { v.appendChild(document.createTextNode(' ')); }
      var el = document.createElement(p[0]); el.textContent = p[1]; if (p[0] === 'a') { el.href = '#s2-modis'; } v.appendChild(el);
    });
  }

  // ---------- matrius de confusió
  function matriu(id, titol, m) {
    var n = m.n || 1;
    function cel(v, ok) { return '<td class="cel ' + (ok ? 'encert' : 'error') + '">' + num(v) + '<small>' + pct(v / n) + '</small></td>'; }
    $(id).innerHTML = '<h4>' + titol + '</h4><table>' +
      '<tr><td></td><th scope="col">Estació: neu</th><th scope="col">Estació: sense neu</th></tr>' +
      '<tr><th scope="row">Satèl·lit: neu</th>' + cel(m.vp, true) + cel(m.fp, false) + '</tr>' +
      '<tr><th scope="row">Satèl·lit: sense neu</th>' + cel(m.fn, false) + cel(m.vn, true) + '</tr></table>';
  }
  function filaMetriques(nom, m) {
    var ic = m.ic95_exactitud ? pct(m.ic95_exactitud[0]) + ' – ' + pct(m.ic95_exactitud[1]) : '–';
    return '<tr><td>' + nom + '</td><td class="n">' + num(m.n) + '</td><td class="n">' + pct(m.exactitud) + '</td><td class="n">' + ic +
      '</td><td class="n">' + num(m.kappa, 2) + '</td><td class="n">' + num(m.f1, 2) + '</td><td class="n">' + pct(m.pod) +
      '</td><td class="n">' + pct(m.far) + '</td><td class="n">' + num(m.biaix, 2) + '</td></tr>';
  }
  function taulaMetriques(d) {
    var files = [
      filaMetriques('<b>Sentinel-2</b> (algorisme del web)', d.s2.global),
      filaMetriques('Sentinel-2, majoria en 3×3 píxels', d.s2.global_veinat),
      filaMetriques('Sentinel-2, estacions dins l\'àrea del web', d.s2.dins_area),
      filaMetriques('<b>MODIS Terra</b> (500 m)', d.modis.global),
      filaMetriques('Sentinel-2, mateixos dies que MODIS', d.comuns.s2),
      filaMetriques('MODIS, mateixos dies que Sentinel-2', d.comuns.modis)
    ];
    $('t-metriques').querySelector('tbody').innerHTML = files.join('');
  }

  // ---------- gràfics
  function grafAltitud(d) {
    var c = colors(), cl = Object.keys(d.s2.per_altitud);
    dibuixa('g-alt', { type: 'bar', data: { labels: cl.map(etiq), datasets: [
      { label: 'Exactitud', data: cl.map(function (k) { return 100 * d.s2.per_altitud[k].exactitud; }), backgroundColor: c.s2, yAxisID: 'y' },
      { label: 'Kappa', data: cl.map(function (k) { return d.s2.per_altitud[k].kappa; }), backgroundColor: c.modis, yAxisID: 'y2' }
    ] }, options: opcions({ scales: { x: { ticks: { autoSkip: false, maxRotation: 0, font: { size: 11 }, callback: function (v) { var t = this.getLabelForValue(v); if (innerWidth >= 440 || t.length < 8) { return t; } var i = t.indexOf('–') > 2 ? t.indexOf('–') + 1 : t.lastIndexOf(' '); return i > 0 ? [t.slice(0, i).trim(), t.slice(i).trim()] : t; } } }, y: { min: 0, max: 100, title: { display: true, text: 'Exactitud', color: c.suau }, ticks: { stepSize: 10, callback: function (v) { return v + '\u00a0%'; } } }, y2: { position: 'right', min: 0, max: 1, title: { display: true, text: 'Kappa', color: c.suau }, grid: { display: false }, ticks: { color: c.suau, stepSize: 0.1 } } },
      plugins: { tooltip: { callbacks: { afterBody: function (it) { var k = cl[it[0].dataIndex]; return 'Parelles: ' + num(d.s2.per_altitud[k].n); } } } } }) });
  }
  function grafMes(d) {
    var c = colors(), mesos = ORDRE_MESOS.filter(function (m) { return d.s2.per_mes[m] || d.modis.per_mes[m]; });
    function val(o, m) { return o[m] && o[m].n >= 20 ? 100 * o[m].exactitud : null; }
    dibuixa('g-mes', { type: 'line', data: { labels: mesos.map(function (m) { return MESOS[m]; }), datasets: [
      { label: 'Sentinel-2', data: mesos.map(function (m) { return val(d.s2.per_mes, m); }), borderColor: c.s2, backgroundColor: c.s2, tension: .3 },
      { label: 'MODIS', data: mesos.map(function (m) { return val(d.modis.per_mes, m); }), borderColor: c.modis, backgroundColor: c.modis, tension: .3 }
    ] }, options: opcions({ scales: { y: eixPct(50) } }) });
  }
  function grafGruix(d) {
    var c = colors(), cl = CLASSES.filter(function (k) { return d.s2.per_gruix[k]; });
    dibuixa('g-gruix', { type: 'bar', data: { labels: cl.map(etiq), datasets: [
      { label: '% d\'encerts', data: cl.map(function (k) { return 100 * d.s2.per_gruix[k].fraccio; }), backgroundColor: c.s2 }
    ] }, options: opcions({ plugins: { legend: { display: false }, tooltip: { callbacks: { afterBody: function (it) { return 'Parelles: ' + num(d.s2.per_gruix[cl[it[0].dataIndex]].n); } } } },
      scales: { x: { ticks: { autoSkip: false, maxRotation: 0, font: { size: 11 }, callback: function (v) { var t = this.getLabelForValue(v); if (innerWidth >= 440 || t.length < 8) { return t; } var i = t.indexOf('–') > 2 ? t.indexOf('–') + 1 : t.lastIndexOf(' '); return i > 0 ? [t.slice(0, i).trim(), t.slice(i).trim()] : t; } } }, y: Object.assign(eixPct(0), { title: { display: true, text: 'Exactitud', color: c.suau } }) } }) });
  }
  function grafLlindar(d) {
    var c = colors(), s = d.sensibilitat_gruix, l = s.map(function (x) { return num(x.llindar_cm, x.llindar_cm < 1 ? 1 : 0) + ' cm'; });
    var triat = s.map(function (x) { return x.llindar_cm === d.parametres.llindar_cm ? 6 : 2; });
    dibuixa('g-llindar', { type: 'line', data: { labels: l, datasets: [
      { label: 'Sentinel-2', data: s.map(function (x) { return x.s2.kappa; }), borderColor: c.s2, backgroundColor: c.s2, pointRadius: triat },
      { label: 'MODIS', data: s.map(function (x) { return x.modis.kappa; }), borderColor: c.modis, backgroundColor: c.modis, pointRadius: triat }
    ] }, options: opcions({ scales: { y: { min: 0, max: 1, title: { display: true, text: 'Kappa', color: c.suau } } } }) });
  }
  function grafNdsi(d) {
    var c = colors(), s = d.s2.sensibilitat_ndsi;
    var maxK = Math.max.apply(null, s.map(function (x) { return x.kappa || 0; }));
    var n = $('n-ndsi-extra');
    if (n) { n.textContent = d.s2.global.kappa > maxK ? 'La regla completa del web (que també compta la neu a l\'ombra i la barrejada amb roca) dona més acord que la regla general sola, amb qualsevol llindar.' : ''; }
    dibuixa('g-ndsi', { type: 'line', data: { labels: s.map(function (x) { return num(x.ndsi, 2); }), datasets: [
      { label: 'Kappa', data: s.map(function (x) { return x.kappa; }), borderColor: c.s2, backgroundColor: c.s2,
        pointRadius: s.map(function (x) { return Math.abs(x.ndsi - 0.5) < 1e-6 ? 6 : 2; }) },
      { label: 'Detecció', data: s.map(function (x) { return x.pod; }), borderColor: '#2f9e44', backgroundColor: '#2f9e44', borderDash: [4, 3], pointRadius: 0 },
      { label: 'Falsa alarma', data: s.map(function (x) { return x.far; }), borderColor: c.marca, backgroundColor: c.marca, borderDash: [4, 3], pointRadius: 0 }
    ] }, options: opcions({ scales: { y: { min: 0, max: 1 }, x: { title: { display: true, text: 'Llindar d\'NDSI', color: c.suau } } } }) });
  }
  function grafTemporada(d) {
    var c = colors(), t = Object.keys(d.s2.per_temporada).sort();
    dibuixa('g-temp', { type: 'bar', data: { labels: t, datasets: [
      { label: 'Sentinel-2', data: t.map(function (k) { return d.s2.per_temporada[k].kappa; }), backgroundColor: c.s2 },
      { label: 'MODIS', data: t.map(function (k) { return d.modis.per_temporada[k] ? d.modis.per_temporada[k].kappa : null; }), backgroundColor: c.modis }
    ] }, options: opcions({ scales: { y: { min: 0, max: 1, title: { display: true, text: 'Kappa', color: c.suau } } },
      plugins: { tooltip: { callbacks: { afterBody: function (it) { var k = t[it[0].dataIndex]; return 'Parelles Sentinel-2: ' + num(d.s2.per_temporada[k].n); } } } } }) });
  }

  // Per què Sentinel-2 i MODIS no diuen el mateix (1): mateixos dies (validacio.json)
  function s2ModisDies(d) {
    var c = d.comuns, a = c && c.acord_s2_modis;
    if (!c || !c.n) { return; }
    $('sm-dies').textContent = 'MODIS passa cada dia i Sentinel-2 cada 5, per això MODIS té ' + num(d.modis.global.n) + ' parelles i Sentinel-2, ' + num(d.s2.global.n) +
      '. Comparant només els ' + num(c.n) + ' dies i estacions que tots dos veuen clar, Sentinel-2 encerta el ' + pct(c.s2.exactitud) + ' (kappa ' + num(c.s2.kappa, 2) +
      ') i MODIS, el ' + pct(c.modis.exactitud) + ' (kappa ' + num(c.modis.kappa, 2) + '). Entre ells coincideixen el ' + pct(a.exactitud, 0) + ' dels dies.';
  }

  function nuvols(d) {
    var v = d.s2.visibilitat, vm = d.modis.visibilitat;
    var frases = [
      'Sentinel-2 hi veu clar el ' + pct(v.amb_neu.fraccio, 0) + ' dels dies amb neu a l\'estació i el ' + pct(v.sense_neu.fraccio, 0) + ' dels dies sense neu.',
      'MODIS, el ' + pct(vm.amb_neu.fraccio, 0) + ' i el ' + pct(vm.sense_neu.fraccio, 0) + '.'
    ];
    if (v.amb_neu.fraccio - v.sense_neu.fraccio < -0.1) {
      frases.push('Els dies amb neu es veuen menys, en part perquè a l\'hivern hi ha més núvols i en part perquè la màscara de núvols a vegades confon la neu brillant amb núvol (per això el web rescata els píxels amb signatura clara de neu).');
      frases.push('Vol dir que a ple hivern la superfície nevada es calcula amb menys dies, no que sigui menys exacta.');
    } else {
      frases.push('La diferència és petita: la màscara de núvols no amaga la neu de manera sistemàtica.');
    }
    var p = $('v-nuvols'); p.textContent = '';
    frases.forEach(function (f, i) { if (i) { p.appendChild(document.createTextNode(' ')); } var sp = document.createElement('span'); sp.textContent = f; p.appendChild(sp); });
  }

  function errors(d) {
    var e = d.s2.errors;
    if (!e) { $('v-errors').textContent = '–'; return; }
    var frases = [
      'Sentinel-2 diu que hi ha neu i l\'estació no ho confirma en ' + num(e.fp) + ' parelles (falses alarmes).',
      'En ' + num(e.fp_veinat_neu) + ' d\'aquestes el satèl·lit veia neu també als píxels del voltant: això fa pensar que sovint el sensor és en un lloc on el vent s\'emporta la neu (o que falla), més que no pas un error del satèl·lit.',
      'En ' + num(e.fp_amb_traces) + ' el sensor marcava algun centímetre, per sota del llindar de 2 cm: sovint és una capa fina de neu nova, que el satèl·lit sí que veu.',
      'Al revés, el satèl·lit no veu la neu que mesura l\'estació en ' + num(e.fn) + ' parelles (omissions).',
      'En ' + num(e.fn_menys_10cm) + ' d\'aquestes el gruix era de menys de 10 cm: neu prima, a clapes o fonent-se, que al píxel de 20 m es barreja amb terra, herba o roca.'
    ];
    if (e.fn_ombra) {
      frases.push('En ' + num(e.fn_ombra) + ' omissions el píxel tenia un NDSI molt alt però era molt fosc: és neu a l\'ombra, en obagues i a ple hivern, que la regla encara no reconeix (vegeu Millora de l\'algorisme).');
    }
    var p = $('v-errors'); p.textContent = '';
    frases.forEach(function (f, i) { if (i) { p.appendChild(document.createTextNode(' ')); } var sp = document.createElement('span'); sp.textContent = f; p.appendChild(sp); });
  }

  function millora(d) {
    var m = d.millora, t = $('t-millora');
    if (!m) { t.closest('.taula-wrap').hidden = true; return; }
    t.querySelector('tbody').innerHTML = [
      filaMetriques('Ajust · regla anterior', m.ajust.abans),
      filaMetriques('Ajust · regla nova', m.ajust.despres),
      filaMetriques('Prova · regla anterior', m.prova.abans),
      filaMetriques('Prova · regla nova', m.prova.despres)
    ].join('');
    var c = m.canvis, est = Object.keys(c.per_estacio || {});
    var principal = est.length ? est[0] + ' (' + num(c.per_estacio[est[0]]) + ')' : '–';
    $('n-millora').textContent = 'La regla nova canvia ' + num(c.n) + ' parelles de les ' + num(m.tot.despres.n) + ' i n\'encerta ' + num(c.encerts) +
      '. Quasi totes són de ' + principal + '. A les estacions fora del bosc el resultat no canvia (kappa ' + num(m.sense_estacions_bosc.abans.kappa, 2) +
      ' abans i ' + num(m.sense_estacions_bosc.despres.kappa, 2) + ' després)' +
      (c.encerts === c.n ? ': la millora no ha afegit falses alarmes enlloc.' : '.');
  }

  // Barreta fina sota l'exactitud (de 0 a 100 %): la columna es llegeix d'un cop d'ull
  function barreta(x, m) { return x == null ? '">' : ' barreta' + (m ? ' modis' : '') + '" style="--p:' + Math.round(1000 * x) / 10 + '%">'; }
  function taulaEstacions(d) {
    $('t-estacions').querySelector('tbody').innerHTML = d.estacions.filter(function (e) { return e.s2.n || e.modis.n; }).map(function (e) {
      return '<tr><td><b>' + esc(e.nom) + '</b>' + (e.dins_area ? '' : ' *') + ' <span style="color:var(--suau);font-size:.8rem">' + esc(e.comarca || '') + '</span></td>' +
        '<td class="n">' + num(e.alt) + ' m</td><td class="n">' + num(e.s2.n) + '</td><td class="n">' + num(e.dies_neu) + '</td>' +
        '<td class="n' + barreta(e.s2.exactitud) + pct(e.s2.exactitud) + '</td><td class="n">' + (e.s2.n >= 30 ? num(e.s2.kappa, 2) : '–') + '</td>' +
        '<td class="n">' + pct(e.s2.pod) + '</td><td class="n">' + pct(e.s2.far) + '</td><td class="n' + barreta(e.modis.exactitud, 'm') + pct(e.modis.exactitud) + '</td></tr>';
    }).join('');
  }

  function tot() {
    if (cop) { grafCop(cop); }
    if (!dades) { return; }
    resum(dades);
    s2ModisDies(dades);
    matriu('m-s2', 'Sentinel-2', dades.s2.global);
    matriu('m-modis', 'MODIS Terra', dades.modis.global);
    taulaMetriques(dades);
    grafAltitud(dades); grafMes(dades); grafGruix(dades); grafLlindar(dades); grafNdsi(dades); grafTemporada(dades);
    errors(dades);
    millora(dades);
    nuvols(dades);
    taulaEstacions(dades);
  }

  // Enllaç amb #secció (validacio.html#estacions): el navegador hi desplaça la pàgina quan encara no hi ha les taules
  // ni els gràfics, i en arribar les dades la secció queda molt més avall. Quan les tres càrregues acaben, es torna
  // a posar la secció a dalt (si mentrestant no s'ha tocat ni desplaçat la pàgina a mà).
  var tocada = false;
  ['touchstart', 'wheel', 'keydown'].forEach(function (ev) { window.addEventListener(ev, function () { tocada = true; }, { passive: true, once: true }); });
  var pendents = 3;
  function carregat() {
    if (--pendents > 0 || tocada) { return; }
    var id = location.hash.slice(1), el = id && document.getElementById(decodeURIComponent(id));
    if (el) { requestAnimationFrame(function () { if (!tocada) { el.scrollIntoView({ behavior: 'instant', block: 'start' }); } }); }
  }

  fetch('dades/validacio.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) { throw new Error('validacio.json'); } return r.json(); })
    .then(function (d) {
      if (!d.s2 || !d.s2.global || !d.s2.global.n) { throw new Error('buit'); }
      dades = d; tot();
    })
    .catch(function () {
      var a = $('v-avis');
      a.textContent = 'Encara no hi ha resultats de la validació: es calculen automàticament i sortiran aquí en acabar.';
      a.hidden = false;
      $('v-veredicte').textContent = '–'; $('v-veredicte').classList.remove('espera');
      $('v-nuvols').textContent = '–';
      $('v-errors').textContent = '–';
    })
    .then(carregat);

  // ---------- el producte oficial de Copernicus (dades/validacio_copernicus.json, qualitat/copernicus/compara.py)
  var cop = null;
  function frases(id, f) {   // una frase per element: el traductor del navegador només fa servir textos curts
    var p = $(id); p.textContent = ''; p.classList.remove('espera');
    f.forEach(function (t, i) { if (i) { p.appendChild(document.createTextNode(' ')); } var e = document.createElement(id === 'cp-resum' && !i ? 'b' : 'span'); e.textContent = t; p.appendChild(e); });
  }
  function punts(x) { return (x > 0 ? '+' : x < 0 ? '−' : '') + num(Math.abs(x), 1); }
  function copernicus(d) {
    var x = d.xifres, m = x.mitjana_pct, b = x.fsc0.biaix_pp, e = d.estacions, r = d.regla_web, ic = e.dif_exactitud_pp_ic95;
    frases('cp-resum', ['En ' + num(x.n_dies) + ' dies clars, el web dona de mitjana un ' + num(m.web, 1) + ' % del terreny nevat i Copernicus, un ' + num(m.cop, 1) + ' %.',
      Math.abs(b) < 0.05 ? 'En conjunt no hi ha diferència.' : b < 0 ? 'El web en dona una mica menys.' : 'El web en dona una mica més.',
      'El dia que més es separen, la diferència és de ' + num(x.fsc0.max_pp, 1) + ' punts.',
      'A les estacions, tots dos mapes diuen el mateix el ' + pct(e.acord.exactitud, 0) + ' dels dies.']);
    // Diferència mitjana per sobre de 2.300 m, pesada per la superfície de cada franja
    var alt = x.franges.filter(function (f) { return f[0] >= 2300; }), km = 0, dif = 0;
    alt.forEach(function (f) { km += f[4]; dif += f[4] * (f[2] - f[1]); });
    dif = dif / km;
    var cl = [];
    cl.push('Per sobre de ' + num(2300) + ' m, Copernicus dona ' + num(Math.abs(dif), 1) + (dif >= 0 ? ' punts més de terreny nevat que el web.' : ' punts menys de terreny nevat que el web.'));
    cl.push('Accepta píxels amb poca neu, a partir d\'una cinquena part coberta; el web demana un NDSI de ' + num(r.ndsi, 1) + ' (' + num(r.ndsiBosc, 1) + ' al bosc), que vol dir força més neu dins el píxel.');
    var dies = Object.keys(d.mapes).filter(function (k) { return d.mapes[k].comparable >= d.criteris.cobert_min; }).sort(), k = dies[dies.length - 1];
    if (k) {
      var mp = d.mapes[k], t = mp.tot.fsc0;
      cl.push('Píxel a píxel, en el mapa del', dataCurta(k), 'tots dos coincideixen en el ' + pct(t.exactitud, 0) + ' del terreny (kappa ' + num(t.kappa, 2) + ').');
      cl.push('Dels píxels que només Copernicus marca com a neu, el ' + pct(mp.nomes_cop_clapes / t.fn, 0) + ' surten al nostre mapa com a clapes: es veuen, però no sumen superfície.');
    }
    frases('cp-clapes', cl);
    var z = x.zones['Vessant Nord del Cadí - Moixeró'], z9 = e.estacions.filter(function (q) { return q.codi === 'Z9'; })[0], ca = [];
    if (z) { ca.push('Al vessant nord del Cadí-Moixeró el web dona un ' + num(z.web, 1) + ' % de terreny nevat i Copernicus, un ' + num(z.cop, 1) + ' %.'); }
    ca.push('Hi compta que el web té regles pròpies per a la neu a l\'ombra i dins el bosc.');
    if (z9) {
      ca.push('A l\'estació de Cadí Nord, el web encerta el ' + pct(z9.web.exactitud, 0) + ' dels dies i Copernicus, el ' + pct(z9.cop.exactitud, 0) + '.');
      ca.push('És una sola estació, i les regles del web es van ajustar en part amb ella: no prova qui té raó a la resta del vessant.');
    }
    frases('cp-cadi', ca);
    var clar = ic[0] > 0 || ic[1] < 0;
    frases('cp-est', ['Els mateixos dies, el web encerta el ' + pct(e.web.exactitud) + ' i Copernicus, el ' + pct(e.cop.exactitud) + '.',
      clar ? 'La diferència és estadísticament significativa.' : 'La diferència és massa petita per dir que un és millor que l\'altre.',
      'L\'interval del 95 % va de ' + punts(ic[0]) + ' a ' + punts(ic[1]) + ' punts, remostrejant estacions.',
      'Sense Cadí Nord, són el ' + pct(e.sense_cadi_nord.web.exactitud) + ' i el ' + pct(e.sense_cadi_nord.cop.exactitud) + '.']);
    frases('cp-metode', ['Dels ' + num(x.n_dies + x.exclosos.length) + ' dies que el web veu gairebé sencers, ' + num(x.exclosos.length) + ' queden fora perquè Copernicus hi marca núvols o no té imatge de tot el territori.']);
    function fila(nom, q) {
      return '<tr><td>' + nom + '</td><td class="n">' + num(q.n) + '</td><td class="n">' + pct(q.exactitud) + '</td><td class="n">' + num(q.kappa, 2) + '</td><td class="n">' + pct(q.pod) + '</td><td class="n">' + pct(q.far) + '</td></tr>';
    }
    $('t-cop-est').querySelector('tbody').innerHTML = fila('<b>La neu en xifres</b>', e.web) + fila('Copernicus, qualsevol neu', e.cop) + fila('Copernicus, mig píxel o més', e.cop50);
    $('t-cop-zones').querySelector('tbody').innerHTML = Object.keys(x.zones).map(function (n) {
      var q = x.zones[n];
      return '<tr><td>' + esc(n) + '</td><td class="n">' + num(q.n) + '</td><td class="n">' + num(q.web, 1) + ' %</td><td class="n">' + num(q.cop, 1) + ' %</td><td class="n">' + punts(q.web - q.cop) + '</td></tr>';
    }).join('');
    grafCop(d);
  }
  function dataCurta(k) { return new Date(k + 'T12:00:00Z').toLocaleDateString('ca-ES', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }); }
  function grafCop(d) {
    var c = colors(), f = d.xifres.franges;
    function linia(nom, i, color, trac) { return { label: nom, data: f.map(function (q) { return q[i]; }), borderColor: color, backgroundColor: color, borderDash: trac || [], tension: .25, pointRadius: 0, borderWidth: 2.5 }; }
    dibuixa('g-cop', { type: 'line', data: { labels: f.map(function (q) { return num(q[0]) + ' m'; }), datasets: [
      linia('La neu en xifres', 1, c.s2), linia('Copernicus, qualsevol neu', 2, c.modis), linia('Copernicus, mig píxel o més', 3, c.suau, [5, 4])
    ] }, options: opcions({ scales: { x: { ticks: { maxTicksLimit: innerWidth < 600 ? 5 : 11 } }, y: Object.assign(eixPct(0), { title: { display: true, text: 'Terreny nevat', color: c.suau } }) } }) });
  }
  fetch('dades/validacio_copernicus.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) { throw new Error('validacio_copernicus.json'); } return r.json(); })
    .then(function (d) { copernicus(d); cop = d; })
    .catch(function () {
      frases('cp-resum', ['Ara mateix no es pot carregar aquesta comparació.']);
      ['cp-clapes', 'cp-cadi', 'cp-est'].forEach(function (id) { $(id).textContent = '–'; });
      $('cp-grafic').hidden = true;
      ['t-cop-est', 't-cop-zones'].forEach(function (id) { $(id).closest('.taula-wrap').hidden = true; });
    })
    .then(carregat);

  // ---------- altres productes (dades/validacio_productes.json, qualitat/valida_productes.py)
  var BETA = '<a class="beta" href="com-funciona.html#estat-validacio" title="Estimació encara no validada. Mira l\'estat de validació de cada dada.">BETA</a>';
  // Per què Sentinel-2 i MODIS no diuen el mateix (2 i 3): gruix, desacords i relleu (validacio_productes.json)
  function s2ModisProductes(p) {
    // Les estacions no representen la superfície (qualitat/valida_productes.py, bloc 7; auditoria del 21-XII-2026)
    var rp = p.representativitat, fb = rp && rp.franges && rp.franges[0];
    if (rp && fb && $('n-alt-repr')) {
      $('n-alt-r1').textContent = 'Les estacions no representen el terreny per igual: entre ' + num(1000) + ' i ' + num(1800) + '\u00a0m hi ha el ' + num(Math.round(fb.superficie_pct)) +
        '\u00a0% de la superfície, però només el ' + num(Math.round(fb.parelles_pct)) + '\u00a0% de les parelles, i allà el satèl·lit detecta la neu el ' + num(Math.round(100 * fb.pod)) + '\u00a0% dels dies que n\'hi ha.';
      $('n-alt-r2').textContent = 'Pesant cada franja per la seva superfície, la detecció és del ' + num(Math.round(100 * rp.pod_ponderada)) + '\u00a0% (en lloc del ' + num(Math.round(100 * rp.pod)) +
        '\u00a0%). Com que els dies d\'una mateixa estació no són independents, l\'interval del 95\u00a0% de l\'exactitud, remostrejant estacions, és del ' + num(Math.round(1000 * rp.ic95_exactitud_estacions[0]) / 10, 1) + ' al ' + num(Math.round(1000 * rp.ic95_exactitud_estacions[1]) / 10, 1) + '\u00a0%.';
      $('n-alt-repr').hidden = false;
    }
    var x = p.s2_modis;
    if (!x) { $('sm-clapes').textContent = ''; $('sm-relleu').textContent = ''; return; }
    var g = x.per_gruix || [], prim = g[0], gros = g[g.length - 1], mc = x.mcnemar, q = (x.nomes_s2 || {}).ndsi_modis_quartils;
    var f = [];
    if (prim && gros) {
      f.push('Els mateixos dies, amb menys de ' + prim.a_cm + ' cm de neu a l\'estació, Sentinel-2 la veu el ' + pct(prim.deteccio_s2, 0) + ' dels dies i MODIS, el ' + pct(prim.deteccio_modis, 0) +
        '; amb més de ' + gros.de_cm + ' cm, el ' + pct(gros.deteccio_s2, 0) + ' i el ' + pct(gros.deteccio_modis, 0) + '.');
    }
    if (mc) {
      f.push('Quan no coincideixen, gairebé sempre és Sentinel-2 qui veu neu (' + num(x.nomes_s2.n) + ' de ' + num(x.nomes_s2.n + x.nomes_modis.n) + ' dies), i l\'estació dona la raó a Sentinel-2 ' +
        num(mc.s2_encerta) + ' vegades i a MODIS, ' + num(mc.modis_encerta) + (mc.p < 0.05 ? ', una diferència estadísticament significativa (prova de McNemar).' : '.'));
    }
    if (q) { f.push('Aquests dies, l\'NDSI de MODIS és intermedi (la meitat dels dies, entre ' + num(q[0], 2) + ' i ' + num(q[2], 2) + ').'); }
    // Una frase per element: el traductor del navegador només fa servir textos curts
    var cl = $('sm-clapes'); cl.textContent = '';
    f.forEach(function (t, i) { if (i) { cl.appendChild(document.createTextNode(' ')); } var e = document.createElement('span'); e.textContent = t; cl.appendChild(e); });
    var r = x.desnivell_pixel_modis;
    $('sm-relleu').textContent = r ? 'Un píxel de MODIS fa 500 × 500 m (25 ha). A l\'alta muntanya de l\'àrea d\'estudi (per sobre de ' + num(r.alt_min) + ' m), dins d\'un quadrat d\'aquesta mida hi ha ' +
      num(r.mediana_m) + ' m de desnivell (mediana de ' + num(r.n_cel_les) + ' quadrats), i en el ' + pct(r.mes_de_100m, 0) + ' dels quadrats, més de 100 m. Per això la cota de neu per franges de 100 m i per orientació només es pot calcular amb Sentinel-2 (píxel de 20 m).' : '';
  }

  function productes(p) {
    s2ModisProductes(p);
    var f = [], ce = p.cota_estacions || {}, fi = ce.fiable, rb = ce.r2_baix, ini = ce.inici_20;
    var fu = p.fusio || {}, fm = fu.metode, fc = fu.creuada, hab = (p.habitual || {})["Tota l'àrea"], er = p.erhin;
    function fila(prod, res, prova, conc, beta) {
      f.push('<tr><td class="ajusta">' + esc(prod) + (beta ? ' ' + BETA : '') + '</td><td><b>' + esc(res) + '</b></td><td class="ajusta">' + esc(prova) + '</td><td class="ajusta">' + esc(conc) + '</td></tr>');
    }
    if (fi) {
      fila('Cota de neu (50 %)', num(fi.encert) + ' % d\'encert',
        num(fi.n) + ' parelles estació–dia: l\'estació hauria de tenir neu si és per sobre de la cota de la seva zona i no tenir-ne si és per sota. Quan no passa, l\'estació és a ' + num(fi.mal_classificades_mediana_m) + ' m de la cota (mediana).',
        'Validada. És una cota regional (on la meitat del terreny és nevat): a les estacions, en llocs plans on la neu s\'acumula, la neu arriba uns ' + num(Math.abs(fi.neu_50pct_m)) + ' m més avall.');
    }
    if (rb && fi) {
      fila('Cota de neu: ajust mínim (R² ≥ 0,7)', num(rb.mal_classificades_mediana_m) + ' m',
        num(rb.n) + ' parelles amb R² inferior a 0,7: quan l\'estació no coincideix, és a ' + num(rb.mal_classificades_mediana_m) + ' m de la cota, davant de ' + num(fi.mal_classificades_mediana_m) + ' m quan l\'ajust és bo.',
        'Massa poques parelles per provar el llindar (' + (Math.round(rb.n * (100 - rb.encert) / 100) === 1 ? 'un sol error' : Math.round(rb.n * (100 - rb.encert) / 100) + ' errors') + '): es manté per prudència, perquè una corba mal ajustada no diu bé on és la cota.');
    }
    if (ini) {
      fila('Cota on comença la neu (20 %)', num(ini.encert) + ' % d\'encert',
        num(ini.n) + ' parelles dels dies sense cota del 50 % fiable.', 'Serveix com a orientació quan el mantell és discontinu.');
    }
    if (fm) {
      fila('Quan es fondrà la neu: el mètode', num(Math.abs(fm.mediana)) + ' dies',
        num(fm.n) + ' casos (estació i temporada): el dia que l\'estació es queda sense neu, comparat amb el dia que la seva franja de 100 m baixa del 50 % nevat.',
        'A les estacions la neu dura més que a la franja (de mediana, ' + num(Math.abs(fm.mediana)) + ' dies): la data del web és quan la meitat del terreny ja no té neu.', true);
    }
    if (fc) {
      fila('Quan es fondrà la neu: la data típica', '±' + num(fc.eam) + ' dies',
        'Validació creuada: la data de cada temporada es compara amb la típica de les altres (' + num(fc.n) + ' casos).',
        'Només el ' + num(fc.dins_p20_p80) + ' % de les dates cau dins la franja que es mostra (hauria de ser el 60 %): és una orientació, no una previsió.', true);
    }
    if (er && er.n) {
      fila('Aigua a la neu contra la CHE (ERHIN)', 'r = ' + num(er.r, 2),
        num(er.n) + ' setmanes des del 2022: el nostre volum a Aran, Ribagorçana, Pallaresa i Perafita (' + num(er.area_nostra_km2) + ' km²) comparat amb la reserva de neu del model ASTER de la CHE a les conques del Garona, la Noguera Ribagorçana, la Noguera Pallaresa i el Segre (' + num(er.area_che_km2) + ' km²).',
        'Segueix bé com puja i baixa la neu, però les xifres no coincideixen: en total la nostra és el ' + num(100 * er.mediana_ratio) + ' % de la de la CHE i, per km², el ' + num(100 * er.mediana_ratio_per_km2) + ' % (medianes), amb molta diferència d\'una setmana a l\'altra. Per això només en donem l\'ordre de magnitud.', true);
    }
    if (hab) {
      fila('% de l\'habitual: «dins del que és habitual»', num(hab.tercil_baix_pct) + '–' + num(hab.tercil_alt_pct) + ' %',
        'Terciles de les altres temporades Sentinel-2 a la mateixa data (mediana de la temporada, tota l\'àrea).',
        'El web fa servir aquests terços a cada data; els llindars fixos 85 % i 115 % només quan hi ha menys de 5 temporades.');
    }
    $('t-productes').querySelector('tbody').innerHTML = f.join('') || '<tr><td colspan="4">–</td></tr>';
  }
  fetch('dades/validacio_productes.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); })
    .then(productes).catch(function () { $('t-productes').querySelector('tbody').innerHTML = '<tr><td colspan="4">–</td></tr>'; })
    .then(carregat);

  // Torna a dibuixar els gràfics si canvia el tema clar/fosc
  new MutationObserver(tot).observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema'] });
})();
