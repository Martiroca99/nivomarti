// Cel de la capçalera segons l'hora real al Pirineu (42,5 N 1,5 E): alba, dia, posta i nit.
// Sol i lluna amb fórmules astronòmiques de baixa precisió (Almanac nàutic / Meeus simplificat,
// error < 1°), fase de la lluna real. Sense xarxa ni biblioteques.
// scripts/skyline.py n'enganxa una còpia compacta dins de <header> de totes les pàgines,
// just després de la silueta, perquè el cel surti bé des del primer moment.
// Per provar una hora: ?cel=2026-12-13T07:45 (hora local del navegador)
(function () {
  var h = document.currentScript && document.currentScript.parentNode;
  if (!h || !h.style) return;
  // Toc de Nadal: un estel quiet sobre el Pica d'Estats del 8 de desembre al 6 de gener (cada any, s'apaga sol).
  // Per provar-ho: ?nadal=1 (o ?nadal=0 per amagar-lo)
  (function () {
    var q = /[?&]nadal=([01])/.exec(location.search), a = new Date(), m = a.getMonth(), d = a.getDate();
    if (!(q ? q[1] === '1' : (m === 11 && d >= 8) || (m === 0 && d <= 6))) return;
    var c = h.querySelector('.cims-sk'), e = c && c.querySelector('span[data-lloc="pica-estats"]');
    if (!e) return;
    var i = document.createElement('i');
    i.className = 'estel-nadal';
    i.style.left = e.style.left; i.style.top = e.style.top;
    c.appendChild(i);
    h.classList.add('nadal');
  })();
  var R = Math.PI / 180, LAT = 42.5, LON = 1.5;
  function altaz(ra, dec, d, lat, lon) {
    var lst = 280.46061837 + 360.98564736629 * d + (lon == null ? LON : lon), H = (lst - ra) * R, f = (lat == null ? LAT : lat) * R;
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
  function hex(c) {
    if (c.charAt(0) !== '#') return (c.match(/\d+/g) || [0, 0, 0]).slice(0, 3).map(Number);
    return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  }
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
  // Nit sense lluna (lluna nova o sota l'horitzó) i nit de lluna plena alta: la neu i les carenes en reben la llum.
  // NIT és el punt del mig (mitja lluna); de nit es barregen segons la llum de lluna real (fase x altura).
  var NIT_FOSC = ['#060f24', '#0d2850', '#26598f', '#6c9bc9', '#7690b8', '#4e6b97', '#4f6c99', '#26446f', '#304e7c', '#162c4e', '#c3d1e8'];
  var NIT_LLUNA = ['#0b1d3a', '#173e6e', '#3874b3', '#8ab9e4', '#a3bbdc', '#6c8cbb', '#6d8dba', '#3a5d8e', '#46689a', '#223e68', '#f1f6ff'];
  var VARS = ['--cel0', '--cel1', '--cel2', '--cel3', '--m0a', '--m0b', '--m1a', '--m1b', '--m2a', '--m2b', '--mneu'];
  function paleta(e, mati, nit) {
    nit = nit || NIT;
    var k = [[-14, nit], [-6, mati ? CREP_M : CREP_T], [2, mati ? DAURA_M : DAURA_T], [12, DIA]];
    if (e <= k[0][0]) return nit.slice();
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
  function altSol(t, c) {
    var d = (t - 946728000000) / 864e5, s = eq(solLon(d), 0, 23.439 - 3.6e-7 * d);
    return altaz(s[0], s[1], d, c.lat, c.lon)[0];
  }
  // Sortida i posta del sol a cada cim: l'altura del sol passa per -0,833° (refracció + radi) menys la
  // depressió de l'horitzó vist des del cim, 2,076' x arrel(altitud en m) (equació de la sortida del sol)
  function hores(ara, c) {
    var h0 = -0.833 - 2.076 * Math.sqrt(c.alt) / 60;
    var t0 = new Date(ara.getFullYear(), ara.getMonth(), ara.getDate()).getTime(), pas = 12e4, r = [], a0 = altSol(t0, c);
    for (var t = t0 + pas; t <= t0 + 864e5 && r.length < 2; t += pas) {
      var a1 = altSol(t, c);
      if ((a0 - h0) * (a1 - h0) <= 0 && (r.length || a1 > a0)) r.push(t - pas + pas * (h0 - a0) / (a1 - a0));
      a0 = a1;
    }
    return r;
  }
  // D'oest a est, com a la silueta. Coordenades dels cims a OpenStreetMap (dades/cims.json)
  var CIMS = [
    { nom: 'Montardo', llarg: "Montardo d'Aran", alt: 2833, lat: 42.6333, lon: 0.8753 },
    { nom: "Pica d'Estats", llarg: "Pica d'Estats", alt: 3143, lat: 42.667, lon: 1.3979 },
    { nom: 'Puigmal', llarg: 'Puigmal', alt: 2910, lat: 42.3833, lon: 2.1168 }
  ];
  var TXT = {
    ca: { tit: 'Sol als cims', avui: 'avui', surt: 'surt el sol a les', pon: 'es pon a les', mil: '.' },
    es: { tit: 'Sol en las cimas', avui: 'hoy', surt: 'sale el sol a las', pon: 'se pone a las', mil: '.' },
    en: { tit: 'Sun on the peaks', avui: 'today', surt: 'sunrise', pon: 'sunset', mil: ',' }
  };
  var ARC = 'M4 21A22 17 0 0 1 48 21';
  var solCims = document.createElement('div'), diaHores = '', marques = [];
  solCims.className = 'sol-cims';
  solCims.setAttribute('role', 'group');
  (h.querySelector('.contingut') || h).appendChild(solCims);
  // Hora oficial del Pirineu (CET/CEST), encara que el navegador sigui d'un altre fus. Es calcula amb la regla de la UE
  // (horari d'estiu de l'últim diumenge de març a l'últim d'octubre, a la 1 h UTC) en lloc d'Intl amb timeZone, que al
  // mòbil lent costava 40-130 ms a cada pàgina només per carregar els fusos horaris. Mateix text: «8:05», «21:35».
  function darrerDiumenge(y, mes) { var d = new Date(Date.UTC(y, mes + 1, 0, 1)); return d.getTime() - d.getUTCDay() * 864e5; }
  function hm(t) {
    var q = new Date(t), y = q.getUTCFullYear(), ms = q.getTime();
    if (isNaN(ms)) return '';
    var off = ms >= darrerDiumenge(y, 2) && ms < darrerDiumenge(y, 9) ? 2 : 1, l = new Date(ms + off * 36e5);
    return l.getUTCHours() + ':' + ('0' + l.getUTCMinutes()).slice(-2);
  }
  // Mòbil: una sola càpsula que va passant els cims cada 5 s (o en tocar-la); sense moviment si l'usuari no en vol
  var estret = window.matchMedia && matchMedia('(max-width: 600px)'), quiet = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)'), idxCim = 0;
  function mostra(i) {
    var cs = solCims.querySelectorAll('.sc-cim'), ps = solCims.querySelectorAll('.sc-punts i');
    if (!cs.length) return;
    idxCim = (i + cs.length) % cs.length;
    for (var k = 0; k < cs.length; k++) {
      cs[k].classList.toggle('actiu', k === idxCim);
      if (ps[k]) ps[k].classList.toggle('actiu', k === idxCim);
    }
    solCims.classList.add('roda');
  }
  solCims.addEventListener('click', function () { if (estret && estret.matches) mostra(idxCim + 1); });
  setInterval(function () {
    if (estret && estret.matches && !(quiet && quiet.matches) && !document.hidden && !h.classList.contains('cel-fora')) mostra(idxCim + 1);
  }, 5000);
  function pintaHores(ara) {
    var dia = ara.toDateString();
    if (dia !== diaHores) {
      diaHores = dia;
      var l = (document.documentElement.lang || 'ca').slice(0, 2), x = TXT[l] || TXT.ca, html = '';
      solCims.setAttribute('aria-label', x.tit + ' ' + x.avui);
      html += '<span class="sc-tit" aria-hidden="true">' + x.tit + '<small>' + x.avui + '</small></span>';
      marques = CIMS.map(function (c, i) {
        var hs = hores(ara, c);
        if (hs.length < 2) return null;
        var a = hm(hs[0]), b = hm(hs[1]), alt = String(c.alt).replace(/(\d)(\d{3})$/, '$1' + x.mil + '$2') + ' m';
        var tit = c.llarg + ' (' + alt + '): ' + x.surt + ' ' + a + ', ' + x.pon + ' ' + b;
        html += '<div class="sc-cim" role="img" aria-label="' + tit.replace(/"/g, '&quot;') + '" title="' + tit.replace(/"/g, '&quot;') + '">' +
          '<svg class="sc-arc" viewBox="0 0 52 24" aria-hidden="true">' +
          (i ? '' : '<defs><linearGradient id="sc-g" x1="0" x2="1"><stop offset="0" stop-color="#ff9e57"/><stop offset=".5" stop-color="#ffe7a8"/><stop offset="1" stop-color="#ff8a5c"/></linearGradient></defs>') +
          '<path class="sc-via" d="' + ARC + '"/><path class="sc-fet" pathLength="1" d="' + ARC + '"/>' +
          '<line class="sc-hz" x1="0" y1="21" x2="52" y2="21"/><circle class="sc-halo" r="5.5"/><circle class="sc-sol" r="2.6"/></svg>' +
          '<span class="sc-txt"><b>' + c.nom + '</b><span class="sc-hores"><i class="sc-amunt"></i>' + a + '<i class="sc-avall"></i>' + b + '</span></span></div>';
        return hs;
      });
      solCims.innerHTML = html + '<span class="sc-punts" aria-hidden="true"><i></i><i></i><i></i></span>';
      mostra(idxCim);
    }
    // On és el sol ara en l'arc de cada cim
    var cs = solCims.querySelectorAll('.sc-cim'), k = 0;
    marques.forEach(function (hs) {
      if (!hs) return;
      var el = cs[k++], p = (ara.getTime() - hs[0]) / (hs[1] - hs[0]), dins = p > 0 && p < 1, th = Math.PI * (1 - Math.max(0, Math.min(1, p)));
      el.classList.toggle('de-dia', dins);
      el.style.setProperty('--fet', Math.max(0, Math.min(1, p)).toFixed(3));
      ['.sc-sol', '.sc-halo'].forEach(function (q) {
        var c = el.querySelector(q);
        c.setAttribute('cx', (26 + 22 * Math.cos(th)).toFixed(1));
        c.setAttribute('cy', (21 - 17 * Math.sin(th)).toFixed(1));
      });
    });
  }
  var astre = h.querySelector('.astre'), estels = h.querySelector('.estels'), darrerSol = 0, llunaDia = null;
  if (astre) {   // segona lluna, per quan es veu de dia (la de .astre fa de sol)
    llunaDia = astre.cloneNode(true);
    llunaDia.className = 'astre lluna de-dia';
    llunaDia.hidden = true;
    astre.parentNode.insertBefore(llunaDia, astre.nextSibling);
  }
  function pinta() {
    var m = /[?&]cel=([^&]+)/.exec(location.search), ara = m ? new Date(decodeURIComponent(m[1])) : new Date();
    if (isNaN(ara)) ara = new Date();
    var d = (ara.getTime() - 946728000000) / 864e5, ob = 23.439 - 3.6e-7 * d;
    var ls = solLon(d), s = eq(ls, 0, ob), sol = altaz(s[0], s[1], d);
    var lm = 218.316 + 13.176396 * d, mm = (134.963 + 13.064993 * d) * R, fm = (93.272 + 13.22935 * d) * R;
    var ll = lm + 6.289 * Math.sin(mm), lu = eq(ll, 5.128 * Math.sin(fm), ob), lluna = altaz(lu[0], lu[1], d);
    pintaHores(ara);
    // Llum de lluna: part il·luminada (elongació lluna-sol) per l'altura sobre l'horitzó (plena a partir de 30°)
    var D = ((ll - ls) % 360 + 360) % 360, kL = (1 - Math.cos(D * R)) / 2, llumL = kL * Math.max(0, Math.min(1, lluna[0] / 30));
    if (/[?&]lluna=0/.test(location.search)) llumL = 0;   // per provar una nit sense lluna
    var nit = llumL < 0.5 ? NIT_FOSC.map(function (c, j) { return mix(c, NIT[j], llumL * 2); }) : NIT.map(function (c, j) { return mix(c, NIT_LLUNA[j], llumL * 2 - 1); });
    var e = sol[0], p = paleta(e, sol[1] < 180, nit), st = h.style;
    darrerSol = e;
    VARS.forEach(function (v, i) { st.setProperty(v, p[i]); });
    // Estels de nit; brillantor al voltant de l'astre que es veu
    // (amb lluna plena alta se'n veuen menys, com al cel de debò)
    if (estels) estels.style.opacity = (Math.max(0, Math.min(1, (-5 - e) / 8)) * (1 - 0.55 * llumL)).toFixed(2);
    llumCims(e, sol[1] < 180, p[10]);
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
    if (!ensol) fase(astre, D, kL);
    // De dia la lluna també hi és quan és sobre l'horitzó: pàl·lida, sense halo, i mai enganxada al sol
    if (llunaDia) {
      var xl = Math.max(4, Math.min(96, 50 - (lluna[1] - 180) / 90 * 42));
      var veu = ensol && lluna[0] > 4 && kL > 0.12 && Math.abs(xl - x) > 9;
      llunaDia.hidden = !veu;
      if (veu) {
        llunaDia.style.setProperty('--astre-x', xl.toFixed(1) + '%');
        llunaDia.style.setProperty('--astre-alt', Math.sqrt(Math.min(60, lluna[0]) / 60).toFixed(3));
        llunaDia.style.opacity = (0.5 + 0.3 * Math.max(0, Math.min(1, e / 10))).toFixed(2);
        fase(llunaDia, D, kL);
      }
    }
  }
  // Fase: part il·luminada segons l'elongació lluna-sol (creixent a la dreta, minvant a l'esquerra)
  function fase(el, D, k) {
    var rx = Math.abs(1 - 2 * k).toFixed(3), pth = el.querySelector('path');
    if (!pth) return;
    pth.setAttribute('d', 'M0 -1A1 1 0 0 1 0 1A' + rx + ' 1 0 0 ' + (k < 0.5 ? 0 : 1) + ' 0 -1Z');
    pth.setAttribute('transform', D < 180 ? '' : 'scale(-1 1)');
  }
  // ---------- Primer raig i enrogiment dels cims ----------
  // Abans que surti el sol (i després que es pongui) els cims alts ja (encara) el veuen: l'horitzó des d'un cim és més
  // baix, -0,833° - 2,076' x arrel(altitud), la mateixa equació de «Sol als cims». Per tant, amb el sol a e graus sota
  // l'horitzó, la neu per sobre de z = ((-0,833 - e) x 60 / 2,076)² metres és il·luminada i la de sota, a l'ombra.
  // Amb el sol baix (fins a 7°) la neu alta queda daurada i es va refredant cap avall. Sense animació: es recalcula
  // cada minut només en aquestes franges.
  var NS = 'http://www.w3.org/2000/svg', llums = null;
  function llumCims(e, mati, neu) {
    var neus = h.querySelectorAll('.muntanyes .sk-neu');
    if (!neus.length || !svgM) return;
    var t = 0, z = 0;
    if (e > -3.4 && e < -0.833) { z = Math.pow((-0.833 - e) * 60 / 2.076, 2); t = 1; }
    else if (e >= -0.833 && e < 7) { t = 1 - Math.max(0, e) / 7; }
    if (t < 0.03) {
      if (llums) [].forEach.call(neus, function (el) { el.style.fill = 'var(--mneu,#fff)'; });
      return;
    }
    if (!llums) {
      llums = [];
      [].forEach.call(neus, function (el, i) {
        var g = document.createElementNS(NS, 'linearGradient');
        g.id = 'sk-llum' + i;
        g.setAttribute('gradientUnits', 'userSpaceOnUse');
        g.setAttribute('x1', 0); g.setAttribute('x2', 0); g.setAttribute('y1', 0); g.setAttribute('y2', 300);
        for (var j = 0; j < 2; j++) g.appendChild(document.createElementNS(NS, 'stop'));
        svgM.insertBefore(g, svgM.firstChild);
        llums.push(g);
      });
    }
    var rosa = e < -0.833, calid = rosa ? (mati ? '#ffb9a8' : '#ffa88f') : (mati ? '#ffe2c0' : '#ffd3a4');
    var fi = mix(calid, neu, 1 - t);
    [].forEach.call(neus, function (el, i) {
      var f = franges[+el.getAttribute('data-f')], dy = f ? f.dy : 0, g = llums[i], st = g.childNodes, a, b;
      if (rosa) { var y = yDe(Math.max(z, 600), dy); a = y - 2; b = y + 2; }   // ratlla de llum neta
      else { a = yDe(3100, dy); b = yDe(1700, dy); }   // daurat a dalt que es refreda cap avall
      st[0].setAttribute('offset', Math.max(0, Math.min(1, a / 300)).toFixed(4)); st[0].setAttribute('stop-color', fi);
      st[1].setAttribute('offset', Math.max(0, Math.min(1, b / 300)).toFixed(4)); st[1].setAttribute('stop-color', neu);
      el.style.fill = 'url(#sk-llum' + i + ')';
    });
  }
  // ---------- Neu dels cims fins a la cota d'avui ----------
  // La mateixa regla que scripts/skyline.py (neu decorativa), però amb la cota de neu del 50 % de l'última imatge
  // Sentinel-2 (la xifra gran de la portada) en lloc d'una cota fixa: si la neu baixa, les carenes s'emblanquinen més avall.
  // comu.js la llegeix d'actual.json i la desa (localStorage 'cap-cota-v1'); aquí es posa abans de pintar, sense salt.
  var svgM = h.querySelector('.muntanyes'), esc = ((svgM && svgM.getAttribute('data-esc')) || '34 3400 200 1000').split(' ').map(Number);
  function yDe(z, dy) { return esc[0] + (esc[1] - z) * (esc[2] - esc[0]) / (esc[1] - esc[3]) + dy; }
  function llis(v, r) {
    var o = [], n = v.length;
    for (var i = 0; i < n; i++) {
      var s = 0;
      for (var j = -r; j <= r; j++) s += v[Math.max(0, Math.min(n - 1, i + j))];
      o.push(s / (2 * r + 1));
    }
    return o;
  }
  function soroll(n, sd, llavor) {   // gaussià amb llavor fixa: la vora de la neu no canvia d'una pàgina a l'altra
    var a = llavor >>> 0, o = [];
    function u() { a = (a + 0x6D2B79F5) >>> 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return (((t ^ (t >>> 14)) >>> 0) + 1) / 4294967297; }
    for (var i = 0; i < n; i++) o.push(sd * Math.sqrt(-2 * Math.log(u())) * Math.cos(6.2832 * u()));
    return o;
  }
  var franges = [].map.call(h.querySelectorAll('.muntanyes .sk-f'), function (el) {
    var d = el.getAttribute('d'), m = /V(-?\d+) l([^VZ]+)/.exec(d), ys = [], xs = [];
    if (!m) return null;
    var x = 0, y = +m[1], nums = m[2].match(/-?\d+/g) || [];
    xs.push(x); ys.push(y);
    for (var i = 1; i < nums.length; i += 2) { x += +nums[i - 1]; y += +nums[i]; xs.push(x); ys.push(y); }
    return { xs: xs, ys: ys, dy: +el.getAttribute('data-dy') || 0 };
  });
  var cotaPintada = null;
  function neuCota(cota) {
    if (!(cota > 500 && cota < 4000) || cota === cotaPintada) return;
    cotaPintada = cota;
    [].forEach.call(h.querySelectorAll('.muntanyes .sk-neu'), function (el) {
      var f = franges[+el.getAttribute('data-f')];
      if (!f) return;
      var ys = f.ys, n = ys.length, lim = yDe(cota, f.dy), lim0 = yDe(2500, f.dy);
      var s1 = soroll(n, 3.2, 7 + f.dy), s2 = soroll(n, 2.5, 99 + f.dy), ll = llis(ys, 14), vs = llis(s1, 2), gs = llis(s2, 1);
      var mes = Math.max(0, lim - lim0), max = 34 + 0.5 * mes, base = 4 + 0.28 * mes, gruix = [];   // si la neu baixa, més gruixuda i també als colls
      for (var i = 0; i < n; i++) gruix.push(Math.max(base, Math.min(max, 5 + 0.28 * mes + 1.7 * (ll[i] - ys[i]))) + gs[i]);
      gruix = llis(gruix, 2);
      var dalt = 'M0 ' + ys[0] + ' L', baix = [];
      for (i = 0; i < n; i++) {
        var v = Math.max(Math.min(lim + vs[i] * 1.6, ys[i] + gruix[i]), ys[i]);
        dalt += (i ? ' ' : '') + f.xs[i] + ' ' + ys[i];
        baix.push(f.xs[i] + ' ' + Math.round(Math.max(v, ys[i])));
      }
      el.setAttribute('d', dalt + ' L' + baix.reverse().join(' ') + 'Z');
    });
  }
  window.neuCapcalera = neuCota;
  // Núvols segons el temps d'ara (comu.js, Open-Meteo): direcció i força del vent, i quants n'hi ha
  function nuvolsAra(d) {
    if (!d) return;
    var st = h.style;
    if (d.vel != null) st.setProperty('--vent-v', d.vel.toFixed(2));
    h.classList.toggle('vent-est', !!d.est);
    if (d.dens != null) st.setProperty('--nuvol-dens', d.dens.toFixed(2));
    h.classList.toggle('cel-ras', d.ras === true);
  }
  window.nuvolsCapcalera = nuvolsAra;
  try {
    var dc = JSON.parse(localStorage.getItem('cap-cota-v1') || 'null'); if (dc) neuCota(dc.cota);
    var dn = JSON.parse(localStorage.getItem('neva-ara-v2') || 'null'); if (dn && Date.now() - dn.t < 216e5) nuvolsAra(dn.cel);
  } catch (err) { /* sense localStorage: neu i núvols de sempre */ }
  // El sol o la lluna no tapen mai el nom d'un cim: l'etiqueta que queda a sota s'esvaeix mentre l'astre hi passa
  var ets = h.querySelectorAll('.cims-sk span');
  function evitaEtiquetes() {
    var rs = [astre, llunaDia].filter(function (x) { return x && !x.hidden; }).map(function (x) { return x.getBoundingClientRect(); }), m = 4;
    for (var i = 0; i < ets.length; i++) {
      var r = ets[i].getBoundingClientRect();
      ets[i].classList.toggle('sota-astre', !!(r.width && rs.some(function (a) { return !(r.right < a.left - m || r.left > a.right + m || r.bottom < a.top - m || r.top > a.bottom + m); })));
    }
  }
  var tEvita;
  function pintaIEvita() { pinta(); evitaEtiquetes(); }
  // A l'arrencada no es llegeix cap mida mentre la pàgina encara es carrega (obligaria a calcular l'estil de tota la
  // pàgina a mitges, ~100 ms al mòbil lent): ResizeObserver avisa just després del primer dibuix, amb les mides ja fetes,
  // i també quan canvia l'amplada de la capçalera.
  pinta();
  // Cada 5 min; a l'alba i a la posta, cada minut (la llum dels cims hi canvia de pressa)
  (function torna() { setTimeout(function () { pintaIEvita(); torna(); }, darrerSol > -4 && darrerSol < 8 ? 60000 : 300000); })();
  if (window.ResizeObserver) new ResizeObserver(function () { clearTimeout(tEvita); tEvita = setTimeout(evitaEtiquetes, 0); }).observe(h);
  else { evitaEtiquetes(); window.addEventListener('resize', function () { clearTimeout(tEvita); tEvita = setTimeout(evitaEtiquetes, 200); }); }
  // (El web només fa servir lletres del sistema: no cal esperar document.fonts, que es resolia de seguida i forçava
  // el càlcul d'estil abans del primer dibuix)
  // ---------- «Què és real en aquest paisatge?» ----------
  // Una nota petita que separa el que és calculat, el que és dada i el que és il·lustració (el web no barreja art i dades)
  var REAL = {
    ca: { b: 'Què és real en aquest paisatge?', t: 'Què és real en aquest paisatge',
      c: '<b>Calculat</b> per a l\'hora d\'ara: el sol, la lluna i la seva fase, el color del cel, la llum als cims a l\'alba i a la posta i la claror de la lluna sobre la neu.',
      d: '<b>Dades</b>: la neu baixa fins a la cota de neu de la imatge Sentinel-2 {img}. Els núvols, el vent i la nevada segueixen el model Open-Meteo d\'ara: si hi cau neu, és que ara neva al Pirineu.',
      i: '<b>Il·lustració</b>: els colors, la forma dels núvols i de la boira, i els estels. La silueta és el relleu real vist des del sud, amb l\'altura exagerada unes 6-8 vegades; el sol i la lluna van a la seva direcció real, però més a prop de les carenes.',
      del: 'del {d} ({c}\u00a0m)', ult: 'més recent', tanca: 'Tanca',
      mes: ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'] },
    es: { b: '¿Qué es real en este paisaje?', t: 'Qué es real en este paisaje',
      c: '<b>Calculado</b> para la hora actual: el sol, la luna y su fase, el color del cielo, la luz en las cimas al amanecer y al atardecer y la claridad de la luna sobre la nieve.',
      d: '<b>Datos</b>: la nieve baja hasta la cota de nieve de la imagen Sentinel-2 {img}. Las nubes, el viento y la nevada siguen el modelo Open-Meteo actual: si cae nieve, es que ahora nieva en el Pirineo.',
      i: '<b>Ilustración</b>: los colores, la forma de las nubes y de la niebla, y las estrellas. La silueta es el relieve real visto desde el sur, con la altura exagerada unas 6-8 veces; el sol y la luna van en su dirección real, pero más cerca de las crestas.',
      del: 'del {d} ({c}\u00a0m)', ult: 'más reciente', tanca: 'Cerrar',
      mes: ['ene.', 'feb.', 'mar.', 'abr.', 'may.', 'jun.', 'jul.', 'ago.', 'sept.', 'oct.', 'nov.', 'dic.'] },
    en: { b: 'What is real in this landscape?', t: 'What is real in this landscape',
      c: '<b>Calculated</b> for the current time: the sun, the moon and its phase, the sky colour, the light on the peaks at sunrise and sunset and the moonlight on the snow.',
      d: '<b>Data</b>: the snow comes down to the snow line of the Sentinel-2 image {img}. Clouds, wind and snowfall follow the current Open-Meteo model: if snow is falling here, it is snowing in the Pyrenees now.',
      i: '<b>Illustration</b>: the colours, the shape of the clouds and mist, and the stars. The silhouette is the real relief seen from the south, with height exaggerated about 6-8 times; the sun and moon sit in their real direction, but closer to the ridges.',
      del: 'of {d} ({c}\u00a0m)', ult: 'most recent', tanca: 'Close',
      mes: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] }
  };
  (function () {
    var l = (document.documentElement.lang || 'ca').slice(0, 2), x = REAL[l] || REAL.ca;
    var bt = document.createElement('button'), pn = document.createElement('div');
    bt.type = 'button'; bt.className = 'cel-info'; bt.setAttribute('aria-label', x.b); bt.title = x.b;
    bt.setAttribute('aria-expanded', 'false'); bt.setAttribute('aria-controls', 'cel-real');
    bt.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8.2"/><path d="M10 9v5"/><circle class="pt" cx="10" cy="6.3" r="1"/></svg>';
    pn.className = 'cel-real'; pn.id = 'cel-real'; pn.hidden = true; pn.setAttribute('role', 'region'); pn.setAttribute('aria-label', x.t);
    h.appendChild(bt); h.appendChild(pn);
    function omple() {
      var img = x.ult, dc = null;
      try { dc = JSON.parse(localStorage.getItem('cap-cota-v1') || 'null'); } catch (err) { dc = null; }
      var q = /[?&]cota=(\d{3,4})/.exec(location.search);
      if (q) dc = { cota: +q[1] };
      if (dc && dc.cota) {
        var m = dc.data ? /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(dc.data) : null, c = Math.round(dc.cota / 10) * 10;
        var dt = m ? +m[3] + ' ' + x.mes[+m[2] - 1] : '';
        var cs = String(c).replace(/(\d)(\d{3})$/, '$1' + (l === 'en' ? ',' : '.') + '$2');
        img = dt ? x.del.replace('{d}', dt).replace('{c}', cs) : '(' + cs + '\u00a0m)';
      }
      pn.innerHTML = '<p class="cr-tit">' + x.t + '</p><p>' + x.c + '</p><p>' + x.d.replace('{img}', img) + '</p><p>' + x.i + '</p>' +
        '<button type="button" class="cr-tanca" aria-label="' + x.tanca + '">×</button>';
      pn.querySelector('.cr-tanca').addEventListener('click', function () { obre(false); bt.focus(); });
    }
    var estretNota = window.matchMedia && matchMedia('(max-width: 600px)');
    function obre(si) {
      if (si) {
        omple();
        // Al mòbil la nota surt fixa a baix, per sobre de tot (dins de la capçalera quedaria sota el contingut)
        var on = estretNota && estretNota.matches ? document.body : h;
        if (pn.parentNode !== on) on.appendChild(pn);
      }
      pn.hidden = !si; bt.setAttribute('aria-expanded', si ? 'true' : 'false'); h.classList.toggle('cel-real-obert', si);
    }
    bt.addEventListener('click', function (ev) { ev.stopPropagation(); obre(pn.hidden); });
    pn.addEventListener('click', function (ev) { ev.stopPropagation(); });
    document.addEventListener('click', function () { if (!pn.hidden) obre(false); });
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && !pn.hidden) { obre(false); bt.focus(); } });
  })();
  // Fora de la pantalla els núvols s'aturen (no gasten bateria)
  if (window.IntersectionObserver) new IntersectionObserver(function (es) {
    h.classList.toggle('cel-fora', !es[0].isIntersecting);
  }).observe(h);
})();
