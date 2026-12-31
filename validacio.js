/* Validació: satèl·lit (Sentinel-2 i MODIS) contra el gruix de neu de les estacions XEMA. Dades a dades/validacio.json. */
(function () {
  function dEl(a, d) { return window.elDia ? window.elDia(a, d) : a + ' ' + d; }      // «l'11 de gener», no «el 11» (comu.js)
  var MESOS = { '11': 'nov.', '12': 'des.', '01': 'gen.', '02': 'febr.', '03': 'març', '04': 'abr.', '05': 'maig', '06': 'juny' };
  var ORDRE_MESOS = ['11', '12', '01', '02', '03', '04', '05', '06'];
  var MES_LLARG = { '11': 'el novembre', '12': 'el desembre', '01': 'el gener', '02': 'el febrer', '03': 'el març', '04': 'l\'abril', '05': 'el maig', '06': 'el juny' };
  var CLASSES = ['sense neu', '2-10 cm', '10-30 cm', '30-100 cm', '>= 100 cm'];
  var grafics = {}, dades = null;
  var interval = null;   // interval del 95 % remostrejant estacions (validacio_productes.json), per al resum

  function $(id) { return document.getElementById(id); }
  function fosc() { var t = document.documentElement.getAttribute('data-tema'); return t ? t === 'fosc' : window.matchMedia('(prefers-color-scheme: dark)').matches; }
  // Un formatador per a cada nombre de decimals (crear-lo a cada xifra costava desenes de ms al mòbil lent; mateix resultat)
  function num(x, d) { if (x == null || isNaN(x)) { return '–'; } d = d || 0; var f = (num.c || (num.c = {}))[d] || (num.c[d] = new Intl.NumberFormat('ca-ES', { maximumFractionDigits: d, minimumFractionDigits: d })); return f.format(Number(x)); }
  function pct(x, d) { return x == null ? '–' : num(100 * x, d == null ? 1 : d) + '\u00a0%'; }
  // La conclusió, damunt de cada gràfic: una frase per <span>, perquè el traductor (es/en) les tradueixi senceres
  function conclusio(id, frases) {
    var p = $(id); p.textContent = ''; p.classList.remove('espera');
    frases.filter(Boolean).forEach(function (t, i) { if (i) { p.appendChild(document.createTextNode(' ')); } var sp = document.createElement('span'); sp.textContent = t; p.appendChild(sp); });
  }
  function extrems(claus, f) { var o = claus.slice().sort(function (a, b) { return f(a) - f(b); }); return { min: o[0], max: o[o.length - 1] }; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function colors() {
    var f = fosc();
    return { s2: f ? '#5aa2ff' : '#1f6feb', modis: f ? '#ffa94d' : '#e8590c', text: f ? '#dfe7f2' : '#1d2330',
             det: f ? '#51cf66' : '#2f9e44', suau: f ? '#9aabc2' : '#5b6475', reixa: f ? 'rgba(154,171,194,.15)' : 'rgba(91,100,117,.12)', marca: f ? '#ff6b6b' : '#c92a2a' };
  }
  var EIX_PCT = { 'g-alt': 1, 'g-mes': 1, 'g-gruix': 1 };   // gràfics amb l'eix principal en %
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
          return it.dataset.label + ': ' + (pc ? num(v, 1) + '\u00a0%' : num(v, 2));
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
  // «sense neu» es tradueix sencer abans de partir-lo en dues línies al mòbil
  function etiqTrad(t) { return !/\d/.test(t) && window.tradueix ? window.tradueix(t) : t; }
  // Eix amb els noms de les classes: als gràfics estrets, en dues línies perquè no es trepitgin
  function eixClasses() {
    return { ticks: { autoSkip: false, maxRotation: 0, font: { size: 11 }, callback: function (v) {
      var t = etiqTrad(this.getLabelForValue(v)); if (this.chart.width >= 380 || t.length < 7) { return t; }
      var i = t.indexOf('–') > 2 ? t.indexOf('–') + 1 : t.lastIndexOf(' '); return i > 0 ? [t.slice(0, i).trim(), t.slice(i).trim()] : t;
    } } };
  }
  function eixPct(min) {
    return { min: min, max: 100, ticks: { callback: function (v) { return v + '\u00a0%'; } } };
  }

  // ---------- resum
  function resum(d) {
    var g = d.s2.global, m = d.modis.global;
    $('x-oa').textContent = num(100 * g.exactitud, 1);
    $('x-kappa').textContent = num(g.kappa, 2);
    $('x-pod').textContent = num(100 * g.pod, 1);
    $('x-far').textContent = num(100 * g.far, 1);
    var qualif = g.kappa >= 0.8 ? 'acord molt bo.' : g.kappa >= 0.6 ? 'acord bo.' : g.kappa >= 0.4 ? 'acord moderat.' : 'acord feble.';
    var biaix = g.biaix == null ? '' : g.biaix > 1.1 ? 'Té tendència a veure més neu de la que mesuren les estacions.' :
      g.biaix < 0.9 ? 'Té tendència a veure menys neu de la que mesuren les estacions.' :
      Math.abs(g.fp - g.fn) <= 0.2 * (g.fp + g.fn) ? 'En conjunt, els errors de més i de menys gairebé es compensen.' :
      g.fp > g.fn ? 'Quan falla, més sovint hi veu neu de més que de menys: ' + num(g.fp) + ' falses alarmes i ' + num(g.fn) + ' omissions.' :
      'Quan falla, més sovint hi veu neu de menys que de més: ' + num(g.fp) + ' falses alarmes i ' + num(g.fn) + ' omissions.';
    var peces = [
      ['b', 'Sentinel-2 encerta el ' + pct(g.exactitud, 0) + ' dels dies'],
      ['span', '(' + num(g.n) + ' comparacions amb ' + num(d.n_estacions) + ' estacions, temporades ' + d.temporades[0] + ' a ' + d.temporades[d.temporades.length - 1] + ').'],
      ['span', interval ? 'Amb tan poques estacions, la xifra real pot anar del ' + pct(interval[0], 0) + ' al ' + pct(interval[1], 0) + '.' : ''],
      ['span', 'Kappa ' + num(g.kappa, 2) + ':'], ['span', qualif], ['span', biaix],
      ['span', d.comuns && d.comuns.n ? 'Els dies que MODIS (píxels de 500\u00a0m) també hi veu clar, Sentinel-2 encerta el ' + pct(d.comuns.s2.exactitud, 0) + ' i MODIS, el ' + pct(d.comuns.modis.exactitud, 0) + '.' :
        'MODIS, amb píxels de 500\u00a0m, encerta el ' + pct(m.exactitud, 0) + ' dels dies (kappa ' + num(m.kappa, 2) + ').'],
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
    var ic = m.ic95_exactitud ? num(100 * m.ic95_exactitud[0], 1) + '–' + pct(m.ic95_exactitud[1]) : '–';
    return '<tr><td>' + nom + '</td><td class="n">' + num(m.n) + '</td><td class="n">' + pct(m.exactitud) + '</td><td class="n">' + ic +
      '</td><td class="n">' + num(m.kappa, 2) + '</td><td class="n">' + num(m.f1, 2) + '</td><td class="n">' + pct(m.pod) +
      '</td><td class="n">' + pct(m.far) + '</td><td class="n">' + num(m.biaix, 2) + '</td></tr>';
  }
  function taulaMetriques(d) {
    var files = [
      filaMetriques('<b>Sentinel-2</b> (algorisme del web)', d.s2.global),
      filaMetriques('Sentinel-2, majoria en 3×3 píxels', d.s2.global_veinat),
      filaMetriques('Sentinel-2, estacions dins l\'àrea del web', d.s2.dins_area),
      filaMetriques('<b>MODIS Terra</b> (500\u00a0m)', d.modis.global),
      filaMetriques('Sentinel-2, mateixos dies que MODIS', d.comuns.s2),
      filaMetriques('MODIS, mateixos dies que Sentinel-2', d.comuns.modis)
    ];
    $('t-metriques').querySelector('tbody').innerHTML = files.join('');
  }

  // ---------- gràfics
  function grafAltitud(d) {
    var c = colors(), cl = Object.keys(d.s2.per_altitud), A = d.s2.per_altitud;
    var ex = extrems(cl, function (k) { return A[k].exactitud; }), po = extrems(cl.filter(function (k) { return A[k].pod != null; }), function (k) { return A[k].pod; });
    conclusio('f-alt', ['Sentinel-2 encerta entre el ' + pct(A[ex.min].exactitud, 0) + ' i el ' + pct(A[ex.max].exactitud, 0) + ' dels dies a totes les altituds.',
      po.min === cl[0] && A[po.max].pod - A[po.min].pod > 0.05 ? 'Per sota dels ' + num(+cl[0].split(/[- ]/)[1]) + '\u00a0m la detecció baixa al ' + pct(A[po.min].pod, 0) + ': la neu hi és més escassa i més prima.' : '']);
    // Exactitud i detecció, totes dues en %: un sol eix. La kappa de cada franja, al globus
    dibuixa('g-alt', { type: 'bar', data: { labels: cl.map(etiq), datasets: [
      { label: 'Exactitud', data: cl.map(function (k) { return 100 * A[k].exactitud; }), backgroundColor: c.s2 },
      { label: 'Detecció', data: cl.map(function (k) { return A[k].pod == null ? null : 100 * A[k].pod; }), backgroundColor: c.det }
    ] }, options: opcions({ scales: { x: eixClasses(), y: eixPct(0) },
      plugins: { tooltip: { callbacks: { afterBody: function (it) { var k = cl[it[0].dataIndex]; return ['Kappa: ' + num(A[k].kappa, 2), 'Parelles: ' + num(A[k].n)]; } } } } }) });
  }
  function grafMes(d) {
    var c = colors(), val = function (o, m) { return o[m] && o[m].n >= 20 ? 100 * o[m].exactitud : null; };
    // Només els mesos amb prou parelles de Sentinel-2 (del juny només hi ha el dia 1)
    var mesos = ORDRE_MESOS.filter(function (m) { return val(d.s2.per_mes, m) != null; }), em = extrems(mesos, function (m) { return val(d.s2.per_mes, m); });
    conclusio('f-mes', ['Segons el mes, Sentinel-2 encerta entre el ' + pct(d.s2.per_mes[em.min].exactitud, 0) + ' i el ' + pct(d.s2.per_mes[em.max].exactitud, 0) + ' dels dies.', 'El mes amb l\'encert més baix és ' + MES_LLARG[em.min] + '.']);
    dibuixa('g-mes', { type: 'line', data: { labels: mesos.map(function (m) { return MESOS[m]; }), datasets: [
      { label: 'Sentinel-2', data: mesos.map(function (m) { return val(d.s2.per_mes, m); }), borderColor: c.s2, backgroundColor: c.s2, tension: .3 },
      { label: 'MODIS', data: mesos.map(function (m) { return val(d.modis.per_mes, m); }), borderColor: c.modis, backgroundColor: c.modis, tension: .3 }
    ] }, options: opcions({ scales: { y: eixPct(50) } }) });
  }
  function grafGruix(d) {
    var c = colors(), cl = CLASSES.filter(function (k) { return d.s2.per_gruix[k]; });
    var G = d.s2.per_gruix, g1 = G['30-100 cm'], g2 = G['>= 100 cm'], g0 = G['2-10 cm'];
    if (g0 && g1 && g2) { conclusio('f-gruix', ['Amb 30\u00a0cm de neu o més, Sentinel-2 encerta el ' + pct((g1.encerts + g2.encerts) / (g1.n + g2.n), 0) + ' dels dies; amb menys de 10\u00a0cm, el ' + pct(g0.fraccio, 0) + '.']); }
    dibuixa('g-gruix', { type: 'bar', data: { labels: cl.map(etiq), datasets: [
      { label: '% d\'encerts', data: cl.map(function (k) { return 100 * d.s2.per_gruix[k].fraccio; }), backgroundColor: c.s2 }
    ] }, options: opcions({ plugins: { legend: { display: false }, tooltip: { callbacks: { afterBody: function (it) { return 'Parelles: ' + num(d.s2.per_gruix[cl[it[0].dataIndex]].n); } } } },
      scales: { x: eixClasses(), y: Object.assign(eixPct(0), { title: { display: true, text: 'Exactitud', color: c.suau } }) } }) });
  }
  function grafLlindar(d) {
    var c = colors(), s = d.sensibilitat_gruix, l = s.map(function (x) { return num(x.llindar_cm, x.llindar_cm < 1 ? 1 : 0) + '\u00a0cm'; });
    var triat = s.map(function (x) { return x.llindar_cm === d.parametres.llindar_cm ? 6 : 2; });
    var tr = s.filter(function (x) { return x.llindar_cm === d.parametres.llindar_cm; })[0], k0 = tr && tr.s2.kappa, km = Math.max.apply(null, s.map(function (x) { return x.s2.kappa; }));
    conclusio('f-llindar', !tr ? [] : [k0 === km ? 'L\'acord amb les estacions és màxim amb ' + num(tr.llindar_cm) + '\u00a0cm, el llindar que fem servir (kappa ' + num(k0, 2) + ').' :
      'Amb ' + num(tr.llindar_cm) + '\u00a0cm, el llindar que fem servir, la kappa és ' + num(k0, 2) + '; el màxim és ' + num(km, 2) + '.']);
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
    var pla = s.filter(function (x) { return x.ndsi > 0.29 && x.ndsi < 0.51; }).map(function (x) { return x.kappa; }), p0 = Math.min.apply(null, pla), p1 = Math.max.apply(null, pla);
    conclusio('f-ndsi', [p1 - p0 < 0.03 ? 'Entre 0,3 i 0,5, el llindar gairebé no canvia l\'acord amb les estacions: kappa de ' + num(p0, 2) + ' a ' + num(p1, 2) + '.' :
      'Entre 0,3 i 0,5, la kappa va de ' + num(p0, 2) + ' a ' + num(p1, 2) + ': el llindar triat compta.']);
    dibuixa('g-ndsi', { type: 'line', data: { labels: s.map(function (x) { return num(x.ndsi, 2); }), datasets: [
      { label: 'Kappa', data: s.map(function (x) { return x.kappa; }), borderColor: c.s2, backgroundColor: c.s2,
        pointRadius: s.map(function (x) { return Math.abs(x.ndsi - 0.5) < 1e-6 ? 6 : 2; }) },
      { label: 'Detecció', data: s.map(function (x) { return x.pod; }), borderColor: c.det, backgroundColor: c.det, borderDash: [4, 3], pointRadius: 0 },
      { label: 'Falsa alarma', data: s.map(function (x) { return x.far; }), borderColor: c.marca, backgroundColor: c.marca, borderDash: [4, 3], pointRadius: 0 }
    ] }, options: opcions({ scales: { y: { min: 0, max: 1 }, x: { title: { display: true, text: 'Llindar d\'NDSI', color: c.suau } } } }) });
  }
  function grafTemporada(d) {
    var c = colors(), t = Object.keys(d.s2.per_temporada).sort();
    // Només les temporades acabades (fins al juny): la que està en curs té poques parelles
    var fetes = t.filter(function (k) { return new Date() >= new Date(+k.slice(0, 4) + 1, 6, 1); }), P = d.s2.per_temporada;
    if (fetes.length) {
      var et = extrems(fetes, function (k) { return P[k].kappa; }), M = d.modis.per_temporada, em = extrems(fetes.filter(function (k) { return M[k]; }), function (k) { return M[k].kappa; });
      conclusio('f-temp', ['La kappa de Sentinel-2 va de ' + num(P[et.min].kappa, 2) + ' (' + et.min + ') a ' + num(P[et.max].kappa, 2) + ' (' + et.max + ').',
        em.min === et.min ? 'El ' + et.min + ' també és la pitjor temporada de MODIS.' : em.min ? 'La més baixa de MODIS és la del ' + em.min + ' (' + num(M[em.min].kappa, 2) + ').' : '']);
    }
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
    $('sm-dies').textContent = 'MODIS passa cada dia i Sentinel-2 cada 5 (cada 2 o 3 a la meitat est, on se solapen dues òrbites), per això MODIS té ' + num(d.modis.global.n) + ' parelles i Sentinel-2, ' + num(d.s2.global.n) +
      '. Comparant només els ' + num(c.n) + ' dies i estacions que tots dos veuen clar, Sentinel-2 encerta el ' + pct(c.s2.exactitud) + ' (kappa ' + num(c.s2.kappa, 2) +
      ') i MODIS, el ' + pct(c.modis.exactitud) + ' (kappa ' + num(c.modis.kappa, 2) + '). Entre ells coincideixen el ' + pct(a.exactitud, 0) + ' dels dies.';
  }

  function nuvols(d) {
    var v = d.s2.visibilitat, vm = d.modis.visibilitat;
    var frases = [
      'Dels dies que hi passa, Sentinel-2 hi veu clar el ' + pct(v.amb_neu.fraccio, 0) + ' quan hi ha neu a l\'estació i el ' + pct(v.sense_neu.fraccio, 0) + ' quan no n\'hi ha.',
      'MODIS, que passa cada dia, el ' + pct(vm.amb_neu.fraccio, 0) + ' i el ' + pct(vm.sense_neu.fraccio, 0) + '.'
    ];
    if (v.amb_neu.fraccio - v.sense_neu.fraccio < -0.1) {
      frases.push('Els dies amb neu es veuen menys, en part perquè a l\'hivern hi ha més núvols i en part perquè la màscara de núvols a vegades confon la neu brillant amb núvol (per això el web rescata els píxels amb signatura clara de neu).');
      frases.push('Vol dir que a ple hivern la superfície nevada es calcula amb menys dies, no que sigui menys exacta.');
    } else {
      frases.push('Entre els dies amb neu i els dies sense, la diferència és petita: la màscara de núvols no amaga la neu de manera sistemàtica.');
    }
    conclusio('v-nuvols', frases);
  }

  function errors(d) {
    var e = d.s2.errors;
    if (!e) { $('v-errors').textContent = '–'; $('v-omissions').textContent = ''; return; }
    var falses = [
      'Sentinel-2 diu que hi ha neu i l\'estació no ho confirma en ' + num(e.fp) + ' parelles (falses alarmes).',
      'En ' + num(e.fp_veinat_neu) + ' d\'aquestes, els píxels del costat també eren nevats: no és un píxel aïllat. Pot ser que el vent s\'emporti la neu del sensor, o que el satèl·lit s\'equivoqui a tota la clapa.',
      'En ' + num(e.fp_amb_traces) + ' el sensor marcava una mica de gruix, per sota del llindar de 2\u00a0cm: pot ser una capa molt prima, sovint l\'última neu que es fon, o soroll del sensor.'
    ], omissions = [
      'Al revés, el satèl·lit no veu la neu que mesura l\'estació en ' + num(e.fn) + ' parelles (omissions).',
      'En ' + num(e.fn_menys_10cm) + ' d\'aquestes el gruix era de menys de 10\u00a0cm: pot ser neu prima o a clapes, que al píxel de 20\u00a0m es barreja amb terra, herba o roca, o un sensor que marca uns centímetres quan al voltant ja no hi ha neu.'
    ];
    if (e.fn_ombra) {
      omissions.push('En ' + num(e.fn_ombra) + ' omissions el píxel tenia un NDSI molt alt però era molt fosc: és neu a l\'ombra, de novembre a febrer, que la regla encara no reconeix (vegeu Millora de l\'algorisme).');
    }
    conclusio('v-errors', falses); conclusio('v-omissions', omissions);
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
      (c.encerts === c.n ? ': la millora no ha afegit falses alarmes en aquestes estacions.' : '.');
  }

  // Barreta fina sota l'exactitud (de 0 a 100 %): la columna es llegeix d'un cop d'ull
  function barreta(x, m) { return x == null ? '">' : ' barreta' + (m ? ' modis' : '') + '" style="--p:' + Math.round(1000 * x) / 10 + '%">'; }
  function taulaEstacions(d) {
    $('t-estacions').querySelector('tbody').innerHTML = d.estacions.filter(function (e) { return e.s2.n || e.modis.n; }).map(function (e) {
      return '<tr><td><b>' + esc(e.nom) + '</b>' + (e.dins_area ? '' : ' *') + ' <span style="color:var(--suau);font-size:.8rem">' + esc(e.comarca || '') + '</span></td>' +
        '<td class="n">' + num(e.alt) + '\u00a0m</td><td class="n">' + num(e.s2.n) + '</td><td class="n">' + num(e.dies_neu) + '</td>' +
        '<td class="n' + barreta(e.s2.exactitud) + pct(e.s2.exactitud) + '</td><td class="n">' + (e.s2.n >= 30 ? num(e.s2.kappa, 2) : '–') + '</td>' +
        '<td class="n">' + pct(e.s2.pod) + '</td><td class="n">' + pct(e.s2.far) + '</td><td class="n' + barreta(e.modis.exactitud, 'm') + pct(e.modis.exactitud) + '</td></tr>';
    }).join('');
  }

  // Els dies que el sensor marcava neu i no n'hi podia haver no compten (qualitat/auditoria/sensors_validacio.py)
  function descartats(d) {
    var l = d.sensors_descartats || [], p = $('v-fora'), a = document.createElement('a');
    function suma(k) { return l.reduce(function (s, x) { return s + x[k]; }, 0); }
    p.hidden = !suma('s2');
    if (p.hidden) { return; }
    conclusio('v-fora', ['No hi compten ' + num(suma('s2')) + ' parelles de Sentinel-2 i ' + num(suma('modis')) + ' de MODIS, de dies en què el sensor marcava neu i no n\'hi podia haver.']);
    a.href = '#sensors'; a.textContent = 'Quins són i com s\'han triat →';
    p.appendChild(document.createTextNode(' ')); p.appendChild(a);
  }

  function tot() {
    if (!dades) { return; }
    resum(dades);
    descartats(dades);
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
  // ni els gràfics, i en arribar les dades la secció queda molt més avall. Quan les dues càrregues acaben, es torna
  // a posar la secció a dalt (si mentrestant no s'ha tocat ni desplaçat la pàgina a mà).
  var tocada = false;
  ['touchstart', 'wheel', 'keydown'].forEach(function (ev) { window.addEventListener(ev, function () { tocada = true; }, { passive: true, once: true }); });
  var pendents = 2;
  function carregat() {
    if (--pendents > 0 || tocada) { return; }
    var id = location.hash.slice(1), el = null; try { el = id && document.getElementById(decodeURIComponent(id)); } catch (e) { /* enllaç tallat */ }
    if (el) { requestAnimationFrame(function () { if (!tocada) { el.scrollIntoView({ behavior: 'instant', block: 'start' }); } }); }
  }

  fetch('dades/validacio.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) { throw new Error('validacio.json'); } return r.json(); })
    .then(function (d) {
      if (!d.s2 || !d.s2.global || !d.s2.global.n) { throw new Error('buit'); }
      dades = d; tot();
    })
    .catch(function (e) {
      dades = null;
      // Sense resultats, l'avís (amb el botó de reintentar de comu.js si ha fallat la càrrega) i s'amaga el que en depèn:
      // abans quedaven sis gràfics en blanc, taules sense files i «Calculant…» per sempre
      var falla = !e || e.message !== 'buit', p = document.createElement('p');
      p.className = falla ? 'carregant error' : 'carregant';
      p.textContent = falla ? 'No s\'han pogut carregar els resultats de la validació. Torna-ho a provar d\'aquí a una estona.' : 'Encara no hi ha resultats de la validació: es calculen automàticament i sortiran aquí en acabar.';
      $('v-avis').textContent = ''; $('v-avis').appendChild(p); $('v-avis').hidden = false;
      [].forEach.call(document.querySelectorAll('[data-cal]'), function (x) { x.hidden = true; });
    })
    .then(carregat);

  // ---------- altres productes (dades/validacio_productes.json, qualitat/valida_productes.py)
  var BETA = '<a class="beta" href="com-funciona.html#estat-validacio" title="Estimació encara no validada. Mira l\'estat de validació de cada dada.">BETA</a>';
  // Per què Sentinel-2 i MODIS no diuen el mateix (2 i 3): gruix, desacords i relleu (validacio_productes.json)
  function senseProductes() { ['sm-clapes', 'sm-relleu'].forEach(function (id) { $(id).textContent = ''; }); }
  function s2ModisProductes(p) {
    // Les estacions no representen la superfície (qualitat/valida_productes.py, bloc 7; auditoria del 21-XII-2026)
    var rp = p.representativitat, fb = rp && rp.franges && rp.franges[0];
    if (rp && rp.ic95_exactitud_estacions) { interval = rp.ic95_exactitud_estacions; if (dades) { resum(dades); } }
    if (rp && fb && $('n-alt-repr')) {
      $('n-alt-r1').textContent = 'Les estacions no representen el terreny per igual: entre ' + num(1000) + ' i ' + num(1800) + '\u00a0m hi ha el ' + num(Math.round(fb.superficie_pct)) +
        '\u00a0% de la superfície, però només el ' + num(Math.round(fb.parelles_pct)) + '\u00a0% de les parelles.';
      $('n-alt-r2').textContent = 'Si cada franja comptés segons la seva superfície, la detecció seria del ' + num(Math.round(100 * rp.pod_ponderada)) + '\u00a0% en lloc del ' + num(Math.round(100 * rp.pod)) + '\u00a0%' + '.';
      $('n-alt-r3').textContent = 'Els dies d\'una mateixa estació s\'assemblen entre ells: tenint-ho en compte, el marge de l\'exactitud (interval del 95\u00a0%) va del ' + num(100 * rp.ic95_exactitud_estacions[0], 1) + ' al ' + num(100 * rp.ic95_exactitud_estacions[1], 1) + '\u00a0%.';
      $('n-alt-repr').hidden = false;
    }
    var x = p.s2_modis;
    if (!x) { senseProductes(); return; }
    var g = x.per_gruix || [], prim = g[0], gros = g[g.length - 1], mc = x.mcnemar, q = (x.nomes_s2 || {}).ndsi_modis_quartils;
    var f = [];
    if (prim && gros) {
      f.push('Els mateixos dies, amb menys de ' + prim.a_cm + '\u00a0cm de neu a l\'estació, Sentinel-2 la veu el ' + pct(prim.deteccio_s2, 0) + ' dels dies i MODIS, el ' + pct(prim.deteccio_modis, 0) +
        '; amb més de ' + gros.de_cm + '\u00a0cm, el ' + pct(gros.deteccio_s2, 0) + ' i el ' + pct(gros.deteccio_modis, 0) + '.');
    }
    // Sense la prova de McNemar: demana dies independents i els d'una mateixa estació no ho són. Remostrejant estacions
    // senceres, el marge de la diferència inclou el zero (qualitat/auditoria/validacio_dec26.py)
    if (mc) {
      var ns = x.nomes_s2.n, nt = ns + x.nomes_modis.n;
      f.push('Quan no coincideixen, el ' + pct(ns / nt, 0) + ' de les vegades és Sentinel-2 qui veu neu (' + num(ns) + ' de ' + num(nt) + ' dies).');
      f.push('L\'estació dona la raó a Sentinel-2 ' + num(mc.s2_encerta) + ' vegades i a MODIS, ' + num(mc.modis_encerta) + '.');
      if (mc.s2_encerta > mc.modis_encerta) { f.push('La diferència ve sobretot de poques estacions: no n\'hi ha prou per assegurar que Sentinel-2 encerti més a tot arreu.'); }
    }
    if (q) { f.push('Els dies que només Sentinel-2 veu neu, l\'NDSI de MODIS és intermedi (la meitat dels dies, entre ' + num(q[0], 2) + ' i ' + num(q[2], 2) + ').'); }
    // Una frase per element: el traductor del navegador només fa servir textos curts
    conclusio('sm-clapes', f);
    var r = x.desnivell_pixel_modis;
    $('sm-relleu').textContent = r ? 'Un píxel de MODIS fa 500 × 500\u00a0m (25\u00a0ha). A l\'alta muntanya de l\'àrea d\'estudi (per sobre de ' + num(r.alt_min) + '\u00a0m), dins d\'un quadrat d\'aquesta mida hi ha ' +
      num(r.mediana_m) + '\u00a0m de desnivell (mediana de ' + num(r.n_cel_les) + ' quadrats), i en el ' + pct(r.mes_de_100m, 0) + ' dels quadrats, més de 100\u00a0m. Per això la cota de neu per franges de 100\u00a0m i per orientació només es pot calcular amb Sentinel-2 (píxel de 20\u00a0m).' : '';
  }

  // Els hiverns de MODIS des del 2024-25, a part (qualitat/valida_productes.py, bloc 8)
  function hivernsModis(h) {
    var ab = h && h.abans, de = h && h.despres;
    if (!ab || !ab.sentinel2.area || !ab.sentinel2.cadi || !ab.estacions || !de || !de.length || !$('modis-hiverns')) { return; }
    function punts(v) { var t = num(Math.abs(v), 1); return (/[1-9]/.test(t) ? (v < 0 ? '−' : '+') : '') + t; }
    function cel(et, a, b) { return '<td class="n" data-et="' + et + '"><span>' + a + '</span>' + (b ? ' <small>' + b + '</small>' : '') + '</td>'; }
    // Amb la correcció de VIIRS (scripts/clima_viirs.py), les dues diferències: la de MODIS i la de la sèrie corregida
    function dif(et, g) {
      if (!g) { return cel(et, '–'); }
      var c = g.dif_corregida == null ? '' : ' <small class="corr">corregida: ' + punts(g.dif_corregida) + '</small>';
      return '<td class="n" data-et="' + et + '"><span>' + punts(g.dif_punts) + ' punts</span> <small>(' + num(g.n) + ' dies)</small>' + c + '</td>';
    }
    function fila(x, nom) {
      var e = x.estacions;
      return '<tr><td><b>' + esc(nom) + '</b></td>' + dif('Tota l\'àrea', x.sentinel2.area) + dif('Vessant nord del Cadí', x.sentinel2.cadi) +
        (e ? cel('Encert de MODIS', pct(e.exactitud_modis, 0), '(' + num(e.n) + ' parelles)') + cel('Encert de Sentinel-2', pct(e.exactitud_s2, 0), '(' + num(e.n) + ' parelles)') :
          cel('Encert de MODIS', '–') + cel('Encert de Sentinel-2', '–')) + '</tr>';
    }
    $('t-hiverns').querySelector('tbody').innerHTML = fila(ab, ab.temporades[0] + ' a ' + ab.temporades[1]) +
      de.map(function (x) { return fila(x, x.temporades[0]); }).join('');
    // La frase parla de l'última temporada amb 10 dies comparats o més: amb menys, la xifra encara pot canviar molt
    var u = de.filter(function (x) { return x.sentinel2.cadi && x.sentinel2.area && x.sentinel2.cadi.n >= 10; }).pop(), c = ab.sentinel2.cadi;
    var alt = u && u.sentinel2.cadi.dif_punts > c.max_temporada && u.sentinel2.area.dif_punts > ab.sentinel2.area.max_temporada;
    $('mh-resum').textContent = !u ? '' : 'De novembre a febrer del ' + u.temporades[0] + ', MODIS sense corregir dona ' + num(u.sentinel2.area.dif_punts, 1) + ' punts més de superfície nevada que Sentinel-2, i ' +
      num(u.sentinel2.cadi.dif_punts, 1) + ' al vessant nord del Cadí. Fins al 2023-24 eren ' + num(ab.sentinel2.area.dif_punts, 1) + ' i ' + num(c.dif_punts, 1) + '.';
    $('mh-causa').hidden = !alt;
    var k = h.correccio || {}, nd = k.nov_des, gf = k.gen_feb;
    var millora = nd && gf && nd.error_corregida < nd.error_modis;
    $('mh-correccio').hidden = !millora;
    $('mh-error').textContent = millora ? 'L\'error mitjà a les set zones baixa de ' + num(nd.error_modis, 1) + ' a ' + num(nd.error_corregida, 1) + ' punts al novembre i al desembre; al gener i al febrer ' +
      (Math.abs(gf.error_modis - gf.error_corregida) < 1 ? 'gairebé no canvia' : 'canvia més') + ' (de ' + num(gf.error_modis, 1) + ' a ' + num(gf.error_corregida, 1) + ').' : '';
    // Les estacions no ho veuen: l'encert de MODIS d'aquella temporada és com el d'abans
    var eu = u && u.estacions, igual = alt && eu && eu.exactitud_modis >= ab.estacions.exactitud_modis - 0.03;
    $('mh-estacions').textContent = igual ? 'Les estacions no detecten aquest excés: el ' + u.temporades[0] + ', MODIS hi encerta el ' + pct(eu.exactitud_modis, 0) + ' dels dies, com abans. Una estació és un sol punt: per això cal mirar també Sentinel-2, que compara tot el terreny.' : '';
    // Tots dos encerten menys i els dies que cap dels dos no veu la neu de l'estació són més del doble
    var p = de[0], e = p.estacions, ea = ab.estacions;
    $('mh-2024').textContent = e && e.n && e.exactitud_s2 < ea.exactitud_s2 && e.exactitud_modis < ea.exactitud_modis - 0.1 && e.cap_dels_dos_veu_neu / e.n > 2 * ea.cap_dels_dos_veu_neu / ea.n ?
      'El ' + p.temporades[0] + ' baixen tots dos satèl·lits alhora, i per tant no és un problema només de MODIS: en ' + num(e.cap_dels_dos_veu_neu) + ' parelles l\'estació marca neu i cap dels dos no en veu.' : '';
    $('modis-hiverns').hidden = false;
  }

  // Les altres regions (cadascuna amb la seva validació, qualitat/valida_andorra.py i valida_regio_franca.py) i el gruix estimat.
  // Si un fitxer no arriba, la seva fila no surt
  var REGIONS = [
    ['andorra', 'Superfície nevada a Andorra', 'estacions del Servei Meteorològic Nacional d\'Andorra'],
    ['catalunya-nord-arieja', 'Superfície nevada a la Catalunya Nord i l\'Arieja', 'punts de mesura de Météo-France'],
    ['luchon-navarra', 'Superfície nevada de Luchon al País Basc Nord', 'punts de mesura de Météo-France']
  ];
  function altres() {
    function porta(u) { return fetch(u, { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); }
    return Promise.all(REGIONS.map(function (r) { return porta(r[0] + '/dades/validacio.json'); }).concat(porta('dades/gruix_v6.json')));
  }
  function productes(p, mes) {
    s2ModisProductes(p);
    hivernsModis(p.modis_hiverns);
    var f = [], ce = p.cota_estacions || {}, fi = ce.fiable, rb = ce.r2_baix, ini = ce.inici_20;
    var fu = p.fusio || {}, fm = fu.metode, fc = fu.creuada, hab = (p.habitual || {})["Tota l'àrea"], er = p.erhin;
    function fila(prod, res, prova, conc, beta) {
      f.push('<tr><td class="ajusta">' + esc(prod) + (beta ? ' ' + BETA : '') + '</td><td><b>' + esc(res) + '</b></td><td class="ajusta">' + esc(prova) + '</td><td class="ajusta">' + esc(conc) + '</td></tr>');
    }
    REGIONS.forEach(function (r, i) {
      var v = mes[i], g = v && (v.fiables || v.tots), m = v && v.neu_10cm;
      if (!g || !m || !m.n) { return; }
      fila(r[1], num(100 * g.exactitud) + '\u00a0% d\'encert',
        num(g.n) + ' comparacions amb ' + num(g.estacions) + ' ' + r[2] + '. Kappa ' + num(g.kappa, 2) + '.',
        'Amb 10\u00a0cm de neu o més, el mapa la veu el ' + num(100 * m.vista / m.n) + '\u00a0% de les vegades.' +
        (v.fiables && v.tots_els_sensors ? ' Només hi compten els hiverns amb un sensor fiable: amb tots els sensors, l\'encert és del ' + num(100 * v.tots_els_sensors.exactitud) + '\u00a0%.' : ''));
    });
    fila('Superfície nevada a l\'Aragó i a Navarra', 'Sense comprovar', 'Encara no l\'hem comparat amb cap mesura de terra.', 'El càlcul és el mateix que a les altres regions, però l\'encert allà no el sabem.');
    var pg = (mes[REGIONS.length] || {}).prova;
    if (pg) {
      fila('Gruix de neu estimat', num(pg.error) + '\u00a0cm d\'error mitjà', num(pg.estacions) + ' estacions, amagant-les una per una, en ' + num(pg.hiverns) + ' hiverns que no s\'havien fet servir per ajustar-lo. El gruix mitjà hi era de ' + num(pg.gruix_mitja) + '\u00a0cm.',
        'És una orientació: en un punt concret n\'hi pot haver molta més o molta menys.', true);
    }
    if (fi) {
      fila('Cota de neu (50\u00a0%)', num(fi.encert) + '\u00a0% d\'encert',
        num(fi.n) + ' parelles estació–dia: l\'estació hauria de tenir neu si és per sobre de la cota de la seva zona i no tenir-ne si és per sota. Quan no passa, l\'estació és a ' + num(fi.mal_classificades_mediana_m) + '\u00a0m de la cota (mediana).',
        'Validada. És una cota regional (on la meitat del terreny és nevat): a les estacions, en llocs plans on la neu s\'acumula, la neu arriba uns ' + num(Math.abs(fi.neu_50pct_m)) + '\u00a0m més avall.');
    }
    if (rb) {
      // El grup «r2_baix» del fitxer són els dies amb cota calculada que el web no dona: a la pràctica, tots per massa poca neu (< 2 %)
      var mals = Math.round(rb.n * (100 - rb.encert) / 100);
      fila('Cota de neu: quan no la donem', 'Sense prova suficient',
        num(rb.n) + ' parelles dels dies que el web calcula la cota però no la dona, perquè menys del 2\u00a0% de la zona és nevada. ' + (mals === 0 ? 'Totes coincideixen' : mals === 1 ? 'Només una no coincideix' : num(mals) + ' no coincideixen') + ' amb l\'estació.',
        'Són massa poques per saber si hi podríem donar la cota: no la donem per prudència. Tampoc s\'ha pogut provar l\'altra condició, un ajust amb R² de 0,7 o més.');
    }
    if (ini) {
      fila('Cota on comença la neu (20\u00a0%)', num(ini.encert) + '\u00a0% d\'encert',
        num(ini.n) + ' parelles dels dies sense cota del 50\u00a0% fiable.', 'Serveix com a orientació quan el mantell és discontinu.');
    }
    if (fm) {
      fila('Quan es fondrà la neu: el mètode', num(Math.abs(fm.mediana)) + ' dies de diferència',
        num(fm.n) + ' casos (estació i temporada): el dia que l\'estació es queda sense neu, comparat amb el dia que la seva franja de 100\u00a0m baixa del 50\u00a0% nevat.',
        'A les estacions la neu dura més que a la franja (de mediana, ' + num(Math.abs(fm.mediana)) + ' dies): la data del web és quan la meitat del terreny ja no té neu.', true);
    }
    if (fc) {
      fila('Quan es fondrà la neu: la data típica', num(fc.eam) + ' dies d\'error mitjà',
        'Validació creuada: la data de cada temporada es compara amb la típica de les altres (' + num(fc.n) + ' casos).',
        'Només el ' + num(fc.dins_p20_p80) + '\u00a0% de les dates cau dins la franja que es mostra (hauria de ser el 60\u00a0%): és una orientació, no una previsió.', true);
    }
    if (er && er.n) {
      fila('Aigua a la neu, comparada amb la CHE', 'r = ' + num(er.r, 2),
        num(er.n) + ' comparacions des del 2022: el nostre volum a Aran, Ribagorçana, Pallaresa i Perafita (' + num(er.area_nostra_km2) + '\u00a0km²) comparat amb la reserva de neu que calcula la Confederació Hidrogràfica de l\'Ebre (CHE) amb el model ASTER a les conques del Garona, la Noguera Ribagorçana, la Noguera Pallaresa i el Segre (' + num(er.area_che_km2) + '\u00a0km²).',
        'Segueix bé com puja i baixa la neu, però les xifres no coincideixen: en total la nostra és el ' + num(100 * er.mediana_ratio) + '\u00a0% de la de la CHE i, per km², el ' + num(100 * er.mediana_ratio_per_km2) + '\u00a0% (medianes), amb molta diferència d\'una setmana a l\'altra. Per això només en donem l\'ordre de magnitud.', true);
    }
    if (hab) {
      fila('% de l\'habitual: «dins del que és habitual»', num(hab.tercil_baix_pct) + '–' + num(hab.tercil_alt_pct) + '\u00a0%',
        'Les altres temporades de Sentinel-2 a la mateixa data, de menys a més neu i partides en tres grups iguals: l\'habitual és el del mig (mediana de la temporada, tota l\'àrea).',
        'El web calcula aquests límits per a cada data. Els fixos, 85\u00a0% i 115\u00a0%, només els fa servir quan hi ha menys de 5 temporades.');
    }
    $('t-productes').querySelector('tbody').innerHTML = f.join('') || '<tr><td colspan="4">–</td></tr>';
  }
  fetch('dades/validacio_productes.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); })
    .then(function (p) { return altres().then(function (m) { productes(p, m); }); })
    .catch(function () { senseProductes(); $('t-productes').querySelector('tbody').innerHTML = '<tr><td colspan="4"><p class="carregant error">No s\'han pogut carregar les dades. Torna-ho a provar més tard.</p></td></tr>'; })
    .then(carregat);

  // Recàlcul setmanal fora d'Earth Engine (dades/recalcul.json, qualitat/recalcul). Sense dades, el bloc no surt
  function recalcul(d) {
    var dies = (d.dies || []).filter(function (x) { return x.web && x.l1c && x.l2a; }), u = dies[dies.length - 1];
    if (!u) { return; }
    var MESOS = ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'];
    function dia(t) { return Number(t.slice(8)) + ' ' + MESOS[Number(t.slice(5, 7)) - 1] + ' ' + t.slice(0, 4); }
    function km(v) { return num(v, v != null && v < 10 ? 1 : 0); }
    function dif(x, k, i) { return x[k].pct[i] == null || x.web.pct[i] == null ? null : x[k].pct[i] - x.web.pct[i]; }
    function signe(v) { var t = num(Math.abs(v), 1); return (/[1-9]/.test(t) ? (v < 0 ? '−' : '+') : '') + t; }
    function mitjana(k) { return dies.reduce(function (s, x) { return s + Math.abs(dif(x, k, 0)); }, 0) / dies.length; }
    function cel(x, k, i, et) {
      var v = dif(x, k, i);
      return '<td class="n" data-et="' + et + '"><span>' + km(x[k].km2[i]) + '</span>' + (k === 'web' || v == null ? ' <small>&nbsp;</small>' : ' <small>(' + signe(v) + ')</small>') + '</td>';
    }
    function fila(x, i, nom) { return '<tr><td><b>' + esc(nom) + '</b></td>' + cel(x, 'web', i, 'Web') + cel(x, 'l1c', i, 'Mateixa imatge') + cel(x, 'l2a', i, 'Imatge corregida') + '</tr>'; }
    $('rc-dia').textContent = 'Imatge ' + dEl('del', dia(u.data)) + ': ' + km(u.web.km2[0]) + '\u00a0km² nevats al web, ' + km(u.l1c.km2[0]) + '\u00a0km² amb la mateixa imatge i ' + km(u.l2a.km2[0]) + '\u00a0km² amb la imatge corregida de l\'atmosfera.';
    $('rc-mitjana').textContent = dies.length < 3 ? '' : 'En ' + num(dies.length) + ' dies comparats, el percentatge nevat canvia de mitjana ' + num(mitjana('l1c'), 1) + ' punts amb la mateixa imatge i ' + num(mitjana('l2a'), 1) + ' punts amb la corregida.';
    // Quina part de la diferència entre les dues imatges és dins del bosc (sumant els dies)
    var b = [0, 1].map(function (i) { return dies.reduce(function (s, x) { return s + Math.abs(x.l2a.bosc_obert_km2[i] - x.l1c.bosc_obert_km2[i]); }, 0); });
    var part = b[0] / (b[0] + b[1]);
    $('rc-bosc').hidden = !(dies.length >= 3 && part > 0.6); $('rc-mitjana').hidden = dies.length < 3;
    $('rc-bosc').textContent = dies.length >= 3 && part > 0.6 ? 'El ' + num(100 * part) + '\u00a0% de la diferència entre totes dues imatges és dins del bosc, on la neu costa més de veure.' : '';
    $('t-recalcul').querySelector('tbody').innerHTML = d.zones.map(function (z, i) { return u.web.km2[i] == null ? '' : fila(u, i, z); }).join('');
    $('t-recalcul-dies').querySelector('tbody').innerHTML = dies.slice(-10).reverse().map(function (x) { return fila(x, 0, dia(x.data)); }).join('');
    $('recalcul-bloc').hidden = false;
  }
  fetch('dades/recalcul.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); })
    .then(recalcul).catch(function () { /* el bloc es queda amagat */ });

  // Torna a dibuixar els gràfics si canvia el tema clar/fosc
  new MutationObserver(tot).observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema'] });
})();
