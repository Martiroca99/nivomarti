// Clima i tendències: Atles de la neu (MODIS 2000–ara). Abans era a la pàgina A la muntanya.
// Es carrega només quan s'hi arriba fent scroll.
(function () {
  'use strict';
  var MESOS = ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'];
  function $(id) { return document.getElementById(id); }
  function fosc() { var t = document.documentElement.getAttribute('data-tema'); return t ? t === 'fosc' : window.matchMedia('(prefers-color-scheme: dark)').matches; }
  // Un formatador per idioma i decimals, desat a la mateixa funció (crear-ne un per xifra era lent al mòbil; mateix text)
  function nf(x, d) { d = d || 0; var k = 'ca-ES' + '|' + d, f = (nf.c || (nf.c = {}))[k] || (nf.c[k] = new Intl.NumberFormat('ca-ES', { minimumFractionDigits: d, maximumFractionDigits: d })); return f.format(Number(x)); }
  function json(u) { return fetch(u).then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); }); }
  function quanEsVegi(id, fn) {
    var el = $(id), fet = false;
    function go() { if (!fet) { fet = true; fn(); } }
    if (!el) { return; }
    if (!('IntersectionObserver' in window)) { go(); return; }
    var io = new IntersectionObserver(function (e) { if (e.some(function (x) { return x.isIntersecting; })) { io.disconnect(); go(); } }, { rootMargin: '300px 0px' });
    io.observe(el);
  }
  function estil() { var f = fosc(); return { c: f ? '#9aabc2' : '#5b6475', gr: f ? 'rgba(154,171,194,.15)' : 'rgba(91,100,117,.12)' }; }
  var resumP = null;
  function resum() { return resumP || (resumP = dadesNeu.resum()); }
  function temporada(a) {   // un segon intent abans de deixar la fila buida
    var u = 'dades/clima/temporada_' + a + '.json', baixa = function () { return json(u).then(function (t) { if (!t || !t.modis || !t.modis.zones) { throw new Error(u); } return window.finsUltimClar ? window.finsUltimClar(t) : t; }); };
    return baixa().catch(function () { return new Promise(function (r) { setTimeout(r, 1500); }).then(baixa); });
  }

  // =================== ATLES ===================
  var atles = { dades: {}, zona: "Tota l'àrea", or: 'total' };
  function baixa(anys) { return Promise.all(anys.map(function (a) { return temporada(a).then(function (t) { atles.dades[a] = senseBixest(a, t); }, function () {}); })); }
  function initAtles() {
    resum().then(function (r) {
      atles.r = r;
      r.zones.forEach(function (z) { $('a-zona').add(new Option(z === "Tota l'àrea" ? 'Tot el Pirineu català' : z, z)); });
      $('a-zona').addEventListener('change', function () { atles.zona = this.value; pintaAtles(); });
      // A Clima i tendències la zona es tria a dalt de tot, per a tota la pàgina: l'atles la segueix
      var global = $('c-zona');
      if (global) {
        $('a-zona').parentNode.hidden = true;
        if (global.value) { atles.zona = global.value; }
        global.addEventListener('change', function () { atles.zona = this.value; $('a-zona').value = this.value; if (atles.or !== 'total') { triaOr(); } else if (atles.geo) { graficProper($('a-mapa'), pintaAtles); } });
      }
      // Les orientacions només es baixen si es trien
      var triaOr = function () {
        if (atles.or === 'total') { pintaAtles(); return; }
        baixa(r.temporades.filter(function (a) { return !atles.dades[a] || !atles.dades[a].modis.zones[atles.zona][atles.or]; })).then(pintaAtles);
      };
      $('a-or').addEventListener('change', function () { atles.or = this.value; triaOr(); });
      // El total de les temporades acabades va en un sol fitxer (dades-web.js); la resta, de temporada_*.json
      return dadesNeu.atles().then(function (d) { Object.keys(d).forEach(function (a) { atles.dades[a] = senseBixest(Number(a), d[a]); }); }, function () {})
        .then(function () { return baixa(r.temporades.filter(function (a) { return !atles.dades[a]; })); });
    }).then(function () {
      // Amb poques temporades (sense cobertura, només les desades) les probabilitats «des del 2000» serien falses: millor l'avís
      if (Object.keys(atles.dades).length < atles.r.temporades.length / 2) { throw new Error('atles'); }
      pintaAtles(); espera(false);
      // Només si canvia l'amplada: al mòbil, la barra d'adreces que apareix i desapareix en fer scroll també dispara «resize»
      var ampleAtles = window.innerWidth;
      window.addEventListener('resize', function () {
        if (window.innerWidth === ampleAtles) { return; }
        ampleAtles = window.innerWidth; clearTimeout(atles.t); atles.t = setTimeout(pintaAtles, 200);
      });
      new MutationObserver(pintaAtles).observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema'] });
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', pintaAtles);
      var cv = $('a-mapa');
      cv.addEventListener('mousemove', infoAtles);
      cv.addEventListener('click', infoAtles);
      function amaga() { if ($('a-tip').hidden && !atles.hov) { return; } $('a-tip').hidden = true; atles.hov = null; dibuixaAtles(); }
      // Amb el dit, el navegador envia un «mouseleave» just després del toc i la finestreta desapareixia a l'instant:
      // amb tàctil, es tanca en tocar fora de l'atles
      var tactil = false;
      cv.addEventListener('pointerdown', function (e) { tactil = e.pointerType === 'touch' || e.pointerType === 'pen'; });
      cv.addEventListener('mouseleave', function () { if (!tactil) { amaga(); } });
      document.addEventListener('pointerdown', function (e) { if (e.target !== cv && !$('a-tip').contains(e.target)) { amaga(); } }, { passive: true });
      // Calendari típic: el valor de cada setmana és al «title», que amb el dit no surt mai. Amb tàctil, tocar una
      // setmana n'obre una finestreta (la mateixa que l'atles) amb aquest text; tocar fora la tanca
      var cal = $('a-setmanes'), calTip = null, calTactil = false;
      function tancaCal() { if (calTip) { calTip.remove(); calTip = null; } [].forEach.call(cal.querySelectorAll('.m-setm.tria'), function (x) { x.classList.remove('tria'); }); }
      cal.addEventListener('pointerdown', function (e) { calTactil = e.pointerType === 'touch' || e.pointerType === 'pen'; });
      cal.addEventListener('click', function (e) {
        var sm = e.target.closest('.m-setm');
        if (!calTactil || !sm) { return; }
        var era = sm.classList.contains('tria'); tancaCal(); if (!era) { obreCal(sm); }
      });
      function obreCal(sm) {
        sm.classList.add('tria');
        calTip = document.createElement('div'); calTip.className = 'm-atles-tip m-setm-tip'; calTip.textContent = sm.getAttribute('title') || '';
        cal.appendChild(calTip);
        var r = cal.getBoundingClientRect(), rs = sm.getBoundingClientRect(), tw = calTip.offsetWidth;
        calTip.style.left = Math.max(0, Math.min(r.width - tw, rs.left - r.left + rs.width / 2 - tw / 2)) + 'px';
        calTip.style.top = '-6px';
      }
      cal.tabIndex = 0; cal.setAttribute('role', 'group'); cal.setAttribute('aria-label', document.querySelector('#atles .m-h3').textContent);
      cal.addEventListener('keydown', function (e) {
        var pas = { ArrowLeft: -1, ArrowRight: 1 }[e.key], b = [].slice.call(cal.querySelectorAll('.m-setm'));
        if (e.key === 'Escape') { tancaCal(); return; }
        if (!pas) { return; }
        e.preventDefault();
        var k = b.indexOf(cal.querySelector('.m-setm.tria')), ini = Math.max(0, b.indexOf(cal.querySelector('.m-setm.avui')));
        k = k < 0 ? ini : Math.max(0, Math.min(b.length - 1, k + pas));
        tancaCal(); obreCal(b[k]); calTip.setAttribute('role', 'status');
      });
      cal.addEventListener('blur', tancaCal);
      document.addEventListener('pointerdown', function (e) { if (calTip && !cal.contains(e.target)) { tancaCal(); } }, { passive: true });
    }).catch(function () {
      espera(false);
      [].forEach.call(document.querySelectorAll('#atles .m-tria-atles, #atles .m-atles-cont, #atles .m-atles-llegenda, #atles .m-atles-info'), function (e) { e.hidden = true; });
      $('a-setmanes').innerHTML = '<p class="carregant error">No s\'han pogut carregar les dades de l\'atles.</p>';
    });
  }
  // Rampa seqüencial: sense neu (terra clar) → blau cel → blau fosc. Satura al 80 % de superfície nevada.
  var RAMPA = [[0, [241, 235, 225]], [0.06, [221, 232, 242]], [0.2, [160, 200, 232]], [0.4, [86, 152, 214]], [0.65, [30, 94, 186]], [1, [10, 45, 120]]];
  var RAMPA_F = [[0, [32, 44, 62]], [0.06, [38, 62, 96]], [0.2, [42, 92, 150]], [0.4, [62, 134, 210]], [0.65, [128, 190, 250]], [1, [226, 242, 255]]];
  var SAT = 80;
  function colorNeu(v, f) {   // f: mode fosc (es passa un cop per dibuix: preguntar-ho a cada casella era lent)
    if (v == null) { return null; }
    if (f == null) { f = fosc(); }
    var t = Math.min(1, Math.max(0, v / SAT)), R = f ? RAMPA_F : RAMPA, k = 1;
    while (k < R.length - 1 && t > R[k][0]) { k++; }
    var a = R[k - 1], b = R[k], q = (t - a[0]) / (b[0] - a[0] || 1);
    return 'rgb(' + [0, 1, 2].map(function (j) { return Math.round(a[1][j] + (b[1][j] - a[1][j]) * q); }).join(',') + ')';
  }
  function gradientCss() {
    var R = fosc() ? RAMPA_F : RAMPA;
    return 'linear-gradient(to right,' + R.map(function (s) { return 'rgb(' + s[1].join(',') + ') ' + Math.round(s[0] * 100) + '%'; }).join(',') + ')';
  }
  // Sense el 29 de febrer, com «dies_clima» i scripts/indicadors_neu.py: si no, de març a juliol tot sortia corregut un dia
  function senseBixest(a, t) {
    var y = a + 1, k = 151;   // de l'1 d'octubre al 29 de febrer hi ha 151 dies
    if (new Date(y, 1, 29).getMonth() !== 1) { return t; }
    Object.keys(t.modis.zones).forEach(function (z) {
      var o = t.modis.zones[z];
      Object.keys(o).forEach(function (c) { if (Array.isArray(o[c]) && o[c].length > k) { o[c] = o[c].slice(0, k).concat(o[c].slice(k + 1)); } });
    });
    return t;
  }
  function serieAtles(a) {
    var t = atles.dades[a]; if (!t) { return null; }
    var z = t.modis.zones[atles.zona]; return z ? z[atles.or] : null;
  }
  function pintaAtles() {
    var cv = $('a-mapa'), anys = atles.r.temporades, dpr = Math.max(2, Math.min(window.devicePixelRatio || 1, 3)), f = fosc();
    var w = cv.clientWidth, mobil = w < 560, et = mobil ? 50 : 60, eixY = 20;
    var fila = Math.max(11, Math.min(16, Math.floor(430 / anys.length))), h = fila * anys.length + eixY;
    var dies = atles.r.dies_clima.length, cw = (w - et) / dies;
    // Pinta la base en un canvas fora de pantalla; el ressaltat del cursor s'hi posa a sobre
    var base = atles.base || (atles.base = document.createElement('canvas'));
    base.width = w * dpr; base.height = h * dpr;
    var cx = base.getContext('2d'); cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, w, h);
    var col = estil().c, buit = f ? 'rgba(154,171,194,.10)' : 'rgba(91,100,117,.07)';
    cx.font = '11px system-ui, sans-serif'; cx.textBaseline = 'middle';
    var ultim = anys[anys.length - 1], enCurs = atles.dades[ultim] && !atles.dades[ultim].complet;
    anys.forEach(function (a, i) {
      var s = serieAtles(a), y = i * fila, actual = enCurs && a === ultim;
      cx.fillStyle = col; cx.font = (actual ? '700 ' : '') + '11px system-ui, sans-serif';
      if (actual || i % 2 === 0 || fila >= 12) { cx.fillText(a + '–' + String(a + 1).slice(2), 0, y + fila / 2); }
      cx.fillStyle = buit; cx.fillRect(et, y, w - et, fila - 1);
      var n = s ? s.length : 0;
      for (var d = 0; d < Math.min(n, dies); d++) {
        var c = colorNeu(s[d], f); if (!c) { continue; }
        cx.fillStyle = c; cx.fillRect(et + d * cw, y, Math.ceil(cw), fila - 1);
      }
      if (actual && n > 0 && n < dies) {   // marca on arriben les dades de la temporada en curs
        cx.fillStyle = f ? '#ffb454' : '#d9480f'; cx.fillRect(et + n * cw, y - 1, 2, fila + 1);
      }
    });
    // Línies i noms de mes, alineats amb el dia 1 de cada mes
    var inicis = [];
    atles.r.dies_clima.forEach(function (md, d) { if (md.slice(3) === '01') { inicis.push([d, Number(md.slice(0, 2))]); } });
    var hm = fila * anys.length;
    cx.font = '11px system-ui, sans-serif'; cx.textAlign = 'center';
    // Si algun nom de mes no hi cap (mòbils estrets), es posen un sí i un no
    var salta = inicis.some(function (m, k) { var x3 = k + 1 < inicis.length ? inicis[k + 1][0] : dies; return cx.measureText(MESOS[m[1] - 1]).width + 4 > (x3 - m[0]) * cw; });
    inicis.forEach(function (m, k) {
      var x = et + m[0] * cw, x2 = k + 1 < inicis.length ? et + inicis[k + 1][0] * cw : w;
      if (k > 0) { cx.fillStyle = f ? 'rgba(10,22,40,.55)' : 'rgba(255,255,255,.7)'; cx.fillRect(Math.round(x), 0, 1, hm - 1); }
      cx.fillStyle = col; cx.fillRect(Math.round(x), hm, 1, 4);
      if (!salta || k % 2 === 0) { cx.fillText(MESOS[m[1] - 1], (x + x2) / 2, hm + 11); }
    });
    cx.textAlign = 'left';
    cv.style.height = h + 'px'; cv.width = w * dpr; cv.height = h * dpr;
    atles.geo = { et: et, cw: cw, fila: fila, anys: anys, w: w, h: h, dpr: dpr, hm: hm };
    var g = $('a-grad'); if (g) { g.style.background = gradientCss(); }
    dibuixaAtles();
    // Calendari típic: probabilitat setmanal (temporades completes)
    var compl = anys.filter(function (a) { return atles.dades[a] && atles.dades[a].complet; });
    var setm = [];
    for (var k = 0; k * 7 < dies; k++) {
      var si = 0, n = 0;
      compl.forEach(function (a) {
        var s = serieAtles(a); if (!s) { return; }
        var tr = s.slice(k * 7, k * 7 + 7).filter(function (v) { return v != null; });
        if (!tr.length) { return; }
        n++; if (tr.reduce(function (x, y) { return x + y; }, 0) / tr.length > 25) { si++; }
      });
      var d0 = new Date(2001, 9, 1 + k * 7);
      setm.push({ p: n ? Math.round(100 * si / n) : null, d: d0 });
    }
    // La conclusió, damunt de l'atles: la part de l'any amb més neu de mitjana (setmanes a 3 punts o menys del màxim)
    var mit = setm.map(function (x, k) {
      var v = []; compl.forEach(function (a) { var s = serieAtles(a); if (s) { s.slice(k * 7, k * 7 + 7).forEach(function (q) { if (q != null) { v.push(q); } }); } });
      return v.length ? v.reduce(function (p, q) { return p + q; }, 0) / v.length : null;
    }), mx = Math.max.apply(null, mit), k1 = mit.indexOf(mx), k2 = k1;
    while (k1 > 0 && mit[k1 - 1] >= mx - 3) { k1--; }
    while (k2 < mit.length - 1 && mit[k2 + 1] >= mx - 3) { k2++; }
    var dia = function (d) { return d.getDate() + ' ' + MESOS[d.getMonth()]; }, fi2 = new Date(2001, 9, 1 + k2 * 7 + 6);
    $('a-frase').textContent = mx > 0 ? 'De mitjana, la part de l\'any amb més superfície nevada va ' + elDia('del', dia(setm[k1].d)) + ' ' + elDia('al', dia(fi2)).replace(/\.?$/, '.') : '';
    // La setmana d'avui, marcada (contorn taronja a dades.css): així es veu on som del calendari típic
    var avui = new Date(), o1 = new Date(avui.getMonth() >= 9 ? avui.getFullYear() : avui.getFullYear() - 1, 9, 1), kAvui = Math.floor((avui - o1) / (7 * 864e5));
    var ara = setm[kAvui];
    $('a-setm-frase').textContent = ara && ara.p != null ? 'La setmana ' + elDia('del', dia(ara.d)) + ', el ' + ara.p + '\u00a0% de les temporades tenien més d\'un quart de la zona nevat.' : '';
    $('a-setmanes').innerHTML = setm.map(function (s, k) {
      var p = s.p == null ? 0 : s.p;
      return '<div class="m-setm' + (k === kAvui ? ' avui' : '') + '" title="Setmana ' + elDia('del', s.d.getDate() + ' ' + MESOS[s.d.getMonth()]) + ': ' + (s.p == null ? 'sense dades' : s.p + '\u00a0% de les temporades') + '" role="img">' +
        '<i style="height:' + Math.max(2, p) + '%;background:' + colorNeu(Math.max(6, p) * 0.55, f) + '"></i>' +
        etiquetaMes(s.d) + '</div>';
    }).join('');
  }
  // El nom del mes, al punt exacte on cau el dia 1 (com a l'atles), no a la primera setmana que hi comença
  function etiquetaMes(d) {
    for (var j = 0; j < 7; j++) {
      var x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + j);
      if (x.getDate() === 1 && x.getMonth() !== 7) { return '<span style="left:' + Math.round(100 * j / 7) + '%">' + MESOS[x.getMonth()] + '</span>'; }
    }
    return '';
  }
  function dibuixaAtles() {
    var g = atles.geo, cv = $('a-mapa'); if (!g) { return; }
    var cx = cv.getContext('2d'); cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, cv.width, cv.height);
    cx.drawImage(atles.base, 0, 0);
    var hv = atles.hov; if (!hv) { return; }
    cx.setTransform(g.dpr, 0, 0, g.dpr, 0, 0);
    var f = fosc(), x = g.et + hv.d * g.cw;
    cx.strokeStyle = f ? '#ffffff' : '#0f172a'; cx.lineWidth = 1.5;
    cx.strokeRect(g.et + 0.75, hv.i * g.fila - 0.25, g.w - g.et - 1.5, g.fila - 0.5);
    cx.fillStyle = f ? 'rgba(255,255,255,.85)' : 'rgba(15,23,42,.8)';
    cx.fillRect(x + g.cw / 2 - 0.75, 0, 1.5, g.hm - 1);
  }
  function infoAtles(e) {
    var g = atles.geo; if (!g) { return; }
    var r = $('a-mapa').getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    var i = Math.floor(y / g.fila), d = Math.floor((x - g.et) / g.cw), tip = $('a-tip');
    if (i < 0 || i >= g.anys.length || d < 0 || d >= atles.r.dies_clima.length) { tip.hidden = true; atles.hov = null; dibuixaAtles(); return; }
    var a = g.anys[i], s = serieAtles(a), v = s && d < s.length ? s[d] : null, md = atles.r.dies_clima[d].split('-');
    var any = Number(md[0]) >= 10 ? a : a + 1;
    atles.hov = { i: i, d: d }; dibuixaAtles();
    var c = colorNeu(v);
    tip.innerHTML = '<b>' + Number(md[1]) + ' ' + MESOS[Number(md[0]) - 1] + ' ' + any + '</b><br>' +
      (v == null ? 'sense dades' : '<i style="background:' + c + '"></i>' + nf(v, 1) + '\u00a0% de superfície nevada');
    tip.hidden = false;
    var tw = tip.offsetWidth, th = tip.offsetHeight, px = x + 14, py = y - th - 10;
    if (px + tw > g.w) { px = x - tw - 14; }
    if (py < 0) { py = y + 16; }
    tip.style.left = Math.max(0, px) + 'px'; tip.style.top = py + 'px';
  }

  // El lloc de l'atles i de les seves frases es guarda fins que hi són (dades.css): si no, la pàgina saltava en arribar les dades
  function espera(si) { var el = $('atles'); if (el) { el.classList.toggle('espera', si); } }
  espera(true);
  quanEsVegi('atles', initAtles);
})();
