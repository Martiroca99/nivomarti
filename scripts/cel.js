// Cel de la capçalera segons l'hora real al Pirineu (42,5 N 1,5 E): alba, dia, posta i nit.
// Sol i lluna amb fórmules astronòmiques de baixa precisió (Almanac nàutic / Meeus simplificat,
// error < 1°), fase de la lluna real. Sense xarxa ni biblioteques.
// scripts/skyline.py n'enganxa una còpia compacta dins de <header> de totes les pàgines,
// just després de la silueta, perquè el cel surti bé des del primer moment.
// Per provar una hora: ?cel=2026-12-13T07:45 (hora local del navegador)
(function () {
  var h = document.currentScript && document.currentScript.parentNode;
  if (!h || !h.style) return;
  var R = Math.PI / 180, LAT = 42.5, LON = 1.5;
  function altaz(ra, dec, d) {
    var lst = 280.46061837 + 360.98564736629 * d + LON, H = (lst - ra) * R, f = LAT * R;
    dec *= R;
    var alt = Math.asin(Math.sin(f) * Math.sin(dec) + Math.cos(f) * Math.cos(dec) * Math.cos(H));
    var az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(f) - Math.tan(dec) * Math.cos(f)) / R + 180;
    return [alt / R, az];
  }
  function eq(lon, lat, ob) {   // eclíptiques -> equatorials (graus)
    lon *= R; lat *= R; ob *= R;
    var ra = Math.atan2(Math.sin(lon) * Math.cos(ob) - Math.tan(lat) * Math.sin(ob), Math.cos(lon)) / R;
    var dec = Math.asin(Math.sin(lat) * Math.cos(ob) + Math.cos(lat) * Math.sin(ob) * Math.sin(lon)) / R;
    return [ra, dec];
  }
  function hex(c) { return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; }
  function mix(a, b, t) {
    var x = hex(a), y = hex(b);
    return 'rgb(' + [0, 1, 2].map(function (i) { return Math.round(x[i] + (y[i] - x[i]) * t); }).join(',') + ')';
  }
  // Colors: 4 del cel (de dalt a baix), 6 de les muntanyes (fons, mig, davant: dalt/baix) i la neu dels cims
  var NIT = ['#08162e', '#12345f', '#2f6aa8', '#7fb0de', '#8ea8cf', '#5f7fae', '#5f7fae', '#2f4f7f', '#3a5a8a', '#1b3459', '#dbe6f7'];
  var CREP_M = ['#101d48', '#2c3a78', '#7a6390', '#e8a2a0', '#9a97bd', '#636f9e', '#6d719e', '#3a4675', '#454d78', '#222c50', '#ecd0dc'];
  var CREP_T = ['#0f1a42', '#2a3370', '#83587f', '#f09a78', '#a288a6', '#65628d', '#746892', '#3b3f6a', '#474570', '#232849', '#f3cbbd'];
  var DAURA_M = ['#1f4f8f', '#4f78b8', '#c98f9e', '#ffd2a1', '#e6cad3', '#a9a0c2', '#a99abf', '#5f6a9c', '#6a6d9a', '#33416e', '#ffe6df'];
  var DAURA_T = ['#1d4683', '#4a6aa8', '#c9806a', '#ffbf72', '#ebc6b4', '#b195a2', '#b392a6', '#665f8e', '#6e6488', '#383a63', '#ffdcb6'];
  var DIA = ['#174f8f', '#2a6db5', '#4d92d2', '#9cc9ef', '#c6daf1', '#8fb0d8', '#8aaad4', '#4a70a6', '#5379ad', '#2a4c7c', '#ffffff'];
  var VARS = ['--cel0', '--cel1', '--cel2', '--cel3', '--m0a', '--m0b', '--m1a', '--m1b', '--m2a', '--m2b', '--mneu'];
  function paleta(e, mati) {
    var k = [[-14, NIT], [-6, mati ? CREP_M : CREP_T], [2, mati ? DAURA_M : DAURA_T], [12, DIA]];
    if (e <= k[0][0]) return NIT.slice();
    for (var i = 1; i < k.length; i++) {
      if (e <= k[i][0]) {
        var t = (e - k[i - 1][0]) / (k[i][0] - k[i - 1][0]);
        return k[i][1].map(function (c, j) { return mix(k[i - 1][1][j], c, t); });
      }
    }
    return DIA.slice();
  }
  function solLon(d) {   // longitud eclíptica del sol (graus)
    var g = (357.529 + 0.98560028 * d) * R, q = 280.459 + 0.98564736 * d;
    return q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g);
  }
  function altSol(t) {
    var d = (t - 946728000000) / 864e5, s = eq(solLon(d), 0, 23.439 - 3.6e-7 * d);
    return altaz(s[0], s[1], d)[0];
  }
  // Sortida i posta del sol d'avui: on l'altura passa per -0,833° (refracció + radi), horitzó pla
  function hores(ara) {
    var t0 = new Date(ara.getFullYear(), ara.getMonth(), ara.getDate()).getTime(), pas = 12e4, r = [], a0 = altSol(t0);
    for (var t = t0 + pas; t <= t0 + 864e5 && r.length < 2; t += pas) {
      var a1 = altSol(t);
      if ((a0 + 0.833) * (a1 + 0.833) <= 0 && (r.length || a1 > a0)) r.push(t - pas + pas * (-0.833 - a0) / (a1 - a0));
      a0 = a1;
    }
    return r;
  }
  var TXT = {
    ca: ['Sortida del sol', 'posta', 'al Pirineu (42,5° N 1,5° E, horitzó pla)'],
    es: ['Salida del sol', 'puesta', 'en el Pirineo (42,5° N 1,5° E, horizonte plano)'],
    en: ['Sunrise', 'sunset', 'in the Pyrenees (42.5° N 1.5° E, flat horizon)']
  };
  var ICO = '<svg viewBox="0 0 16 12" aria-hidden="true"><path d="M1 11h14M4 11a4 4 0 0 1 8 0M8 1v3M5.5 %sL8 %s 10.5 %s" /></svg>';
  var horesSol = document.createElement('div'), diaHores = '';
  horesSol.className = 'sol-hores';
  h.appendChild(horesSol);
  function pintaHores(ara) {
    var dia = ara.toDateString();
    if (dia === diaHores) return;
    diaHores = dia;
    var hs = hores(ara), l = (document.documentElement.lang || 'ca').slice(0, 2), x = TXT[l] || TXT.ca;
    if (hs.length < 2) { horesSol.hidden = true; return; }
    var f = function (t) {   // hora oficial del Pirineu, encara que el navegador sigui d'un altre fus
      try { return new Date(t).toLocaleTimeString('ca', { timeZone: 'Europe/Madrid', hour: 'numeric', minute: '2-digit' }); }
      catch (err) { var q = new Date(t); return q.getHours() + ':' + ('0' + q.getMinutes()).slice(-2); }
    };
    var a = f(hs[0]), b = f(hs[1]), tit = x[0] + ' ' + a + ', ' + x[1] + ' ' + b + ' ' + x[2];
    horesSol.title = tit;
    horesSol.setAttribute('aria-label', tit);
    horesSol.setAttribute('role', 'note');
    horesSol.innerHTML = '<span>' + ICO.replace('%s', '3.5').replace('%s', '1').replace('%s', '3.5') + a + '</span>' +
      '<span>' + ICO.replace('%s', '1.5').replace('%s', '4').replace('%s', '1.5') + b + '</span>';
  }
  var astre = h.querySelector('.astre'), estels = h.querySelector('.estels');
  function pinta() {
    var m = /[?&]cel=([^&]+)/.exec(location.search), ara = m ? new Date(decodeURIComponent(m[1])) : new Date();
    if (isNaN(ara)) ara = new Date();
    var d = (ara.getTime() - 946728000000) / 864e5, ob = 23.439 - 3.6e-7 * d;
    var ls = solLon(d), s = eq(ls, 0, ob), sol = altaz(s[0], s[1], d);
    var lm = 218.316 + 13.176396 * d, mm = (134.963 + 13.064993 * d) * R, fm = (93.272 + 13.22935 * d) * R;
    var ll = lm + 6.289 * Math.sin(mm), lu = eq(ll, 5.128 * Math.sin(fm), ob), lluna = altaz(lu[0], lu[1], d);
    pintaHores(ara);
    var e = sol[0], p = paleta(e, sol[1] < 180), st = h.style;
    VARS.forEach(function (v, i) { st.setProperty(v, p[i]); });
    // Estels de nit; brillantor al voltant de l'astre que es veu
    if (estels) estels.style.opacity = Math.max(0, Math.min(1, (-5 - e) / 8)).toFixed(2);
    // Núvols: agafen el color de l'horitzó (CSS); de nit, més transparents
    st.setProperty('--nuvol-op', (0.3 + 0.28 * Math.max(0, Math.min(1, (e + 10) / 16))).toFixed(2));
    var ensol = e > -1.5, a = ensol ? sol : lluna, visible = ensol || lluna[0] > -1;
    var x = Math.max(4, Math.min(96, 50 - (a[1] - 180) / 90 * 42));
    // altura a la capçalera: arc baix just per sobre de les carenes (arrel quadrada), sota l'horitzó s'amaga darrere
    var alt = a[0] <= 0 ? Math.max(-4, a[0]) / 40 : Math.sqrt(Math.min(60, a[0]) / 60);
    st.setProperty('--astre-x', x.toFixed(1) + '%');
    st.setProperty('--astre-alt', alt.toFixed(3));
    var gl = ensol ? (e < 8 ? 'rgba(255,190,120,.5)' : 'rgba(255,250,230,.3)') : (visible ? 'rgba(200,220,255,.22)' : 'rgba(190,220,255,.12)');
    st.setProperty('--brillantor', gl);
    if (!astre) return;
    astre.hidden = !visible;
    astre.className = 'astre ' + (ensol ? 'sol' + (e < 6 ? ' baix' : '') : 'lluna') + (!ensol && e > -6 ? ' palida' : '');
    if (!ensol) {   // fase: part il·luminada segons l'elongació lluna-sol
      var D = ((ll - ls) % 360 + 360) % 360, k = (1 - Math.cos(D * R)) / 2, rx = Math.abs(1 - 2 * k).toFixed(3);
      var cam = 'M0 -1A1 1 0 0 1 0 1A' + rx + ' 1 0 0 ' + (k < 0.5 ? 0 : 1) + ' 0 -1Z';
      var pth = astre.querySelector('path');
      pth.setAttribute('d', cam);
      pth.setAttribute('transform', D < 180 ? '' : 'scale(-1 1)');
    }
  }
  pinta();
  setInterval(pinta, 300000);
  // Fora de la pantalla els núvols s'aturen (no gasten bateria)
  if (window.IntersectionObserver) new IntersectionObserver(function (es) {
    h.classList.toggle('cel-fora', !es[0].isIntersecting);
  }).observe(h);
})();
