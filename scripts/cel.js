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
  // Hora oficial del Pirineu (CET/CEST), encara que el navegador sigui d'un altre fus. Es calcula amb la regla de la UE
  // (horari d'estiu de l'últim diumenge de març a l'últim d'octubre, a la 1 h UTC) en lloc d'Intl amb timeZone, que al
  // mòbil lent costava 40-130 ms a cada pàgina només per carregar els fusos horaris. Mateix text: «8:05», «21:35».
  function darrerDiumenge(y, mes) { var d = new Date(Date.UTC(y, mes + 1, 0, 1)); return d.getTime() - d.getUTCDay() * 864e5; }
  function fus(ms) { var y = new Date(ms).getUTCFullYear(); return (ms >= darrerDiumenge(y, 2) && ms < darrerDiumenge(y, 9) ? 2 : 1) * 36e5; }
  function diaPirineu(ara) { var t = ara.getTime(); return Math.floor((t + fus(t)) / 864e5); }
  // Sortida i posta del sol a cada cim: l'altura del sol passa per -0,833° (refracció + radi) menys la
  // depressió de l'horitzó vist des del cim, 2,076' x arrel(altitud en m) (equació de la sortida del sol)
  function hores(n, c) {   // n = dia del Pirineu (diaPirineu)
    var h0 = -0.833 - 2.076 * Math.sqrt(c.alt) / 60;
    var t0 = n * 864e5 - fus(n * 864e5), pas = 12e4, r = [], a0 = altSol(t0, c);
    for (var t = t0 + pas; t <= t0 + 864e5 && r.length < 2; t += pas) {
      var a1 = altSol(t, c);
      if ((a0 - h0) * (a1 - h0) <= 0 && (r.length || a1 > a0)) r.push(t - pas + pas * (h0 - a0) / (a1 - a0));
      a0 = a1;
    }
    return r;
  }
  // Els 21 cims amb fitxa pròpia, d'oest a est i en tres grups: cada dia en surt un de ponent, un del mig i un de llevant.
  // Nom, altitud, latitud, longitud (dades/llocs.json, ho comprova prova_sol_cims.js) i, si cal, el nom sencer
  var CIMS = [
    [['Molières', 3010, 42.6295, 0.6986, 'Tuc de Molières'], ['Besiberri', 3009, 42.6053, 0.8263, 'Besiberri Nord'], ['Comaloforno', 3029, 42.5914, 0.8278],
      ['Montardo', 2833, 42.6333, 0.8753, "Montardo d'Aran"], ['Maubèrme', 2880, 42.7938, 0.9171, 'Tuc de Maubèrme'], ['Bassiero', 2903, 42.6067, 0.9954], ['Peguera', 2982, 42.5405, 1.012]],
    [['Mont-roig', 2864, 42.7107, 1.1768], ['Certascan', 2853, 42.712, 1.2777, 'Pic de Certascan'], ['Monteixo', 2905, 42.6017, 1.3616],
      ['Salòria', 2789, 42.5145, 1.3851], ["Pica d'Estats", 3143, 42.667, 1.3979], ['Vulturó', 2648, 42.2858, 1.6364, 'Vulturó (Cadí)'], ['Pedraforca', 2506, 42.2399, 1.7029]],
    [['Puigpedrós', 2914, 42.4876, 1.7619], ["Tosa d'Alp", 2536, 42.3206, 1.8927], ['Puigmal', 2910, 42.3833, 2.1168], ['Taga', 2040, 42.2808, 2.2099],
      ['Balandrau', 2585, 42.3701, 2.2196], ['Bastiments', 2881, 42.4262, 2.2329], ['Gra de Fajol', 2714, 42.4155, 2.2478]]
  ].map(function (g) { return g.map(function (c) { return { nom: c[0], alt: c[1], lat: c[2], lon: c[3], llarg: c[4] || c[0] }; }); });
  // Els tres cims d'un dia (n = dies des del 1970): surten només de la data, o sigui que són els mateixos per a tothom.
  // D'un dia a l'altre canvien tots tres; cada bloc de 7 dies passen tots 21, i un mateix trio no torna fins al cap de 49 dies
  function cimsDelDia(n) { var s = Math.floor(n / 7); return [CIMS[0][n % 7], CIMS[1][(2 * n + s) % 7], CIMS[2][(3 * n + 2 * s) % 7]]; }
  var TXT = {
    ca: { tit: 'Sol als cims', avui: 'avui', surt: 'surt el sol a les', pon: 'es pon a les', mil: '.' },
    es: { tit: 'Sol en las cimas', avui: 'hoy', surt: 'sale el sol a las', pon: 'se pone a las', mil: '.' },
    en: { tit: 'Sun on the peaks', avui: 'today', surt: 'sunrise', pon: 'sunset', mil: ',' }
  };
  var ARC = 'M4 21A22 17 0 0 1 48 21';
  // ---------- Efemèrides ----------
  // Solsticis i equinoccis (quan la longitud del sol passa per 0/90/180/270° aquell dia), pluges d'estels (dates de màxim
  // habituals, IGN), Flama del Canigó (23-VI) i l'eclipsi de sol del 2-VIII-2027. Una cel·la més a «Sol als cims».
  var EF = {
    ca: { eq0: 'Equinocci de primavera', eq90: "Solstici d'estiu", eq180: 'Equinocci de tardor', eq270: "Solstici d'hivern",
      d0: 'dia i nit iguals', d90: 'el dia més llarg', d180: 'dia i nit iguals', d270: 'el dia més curt', sol: 'de sol',
      pluja: 'Pluja d\'estels', max: 'màxim aquesta nit', flama: 'Flama del Canigó', flamaT: 'nit de Sant Joan',
      ecl: 'Eclipsi de sol', eclT: 'parcial al Pirineu', a: ['Quadràntides', 'Lírides', 'Perseides', 'Oriònides', 'Gemínides'] },
    es: { eq0: 'Equinoccio de primavera', eq90: 'Solsticio de verano', eq180: 'Equinoccio de otoño', eq270: 'Solsticio de invierno',
      d0: 'día y noche iguales', d90: 'el día más largo', d180: 'día y noche iguales', d270: 'el día más corto', sol: 'de sol',
      pluja: 'Lluvia de estrellas', max: 'máximo esta noche', flama: 'Llama del Canigó', flamaT: 'noche de San Juan',
      ecl: 'Eclipse de sol', eclT: 'parcial en el Pirineo', a: ['Cuadrántidas', 'Líridas', 'Perseidas', 'Oriónidas', 'Gemínidas'] },
    en: { eq0: 'Spring equinox', eq90: 'Summer solstice', eq180: 'Autumn equinox', eq270: 'Winter solstice',
      d0: 'equal day and night', d90: 'the longest day', d180: 'equal day and night', d270: 'the shortest day', sol: 'of sun',
      pluja: 'Meteor shower', max: 'peak tonight', flama: 'Canigó Flame', flamaT: "St John's Eve",
      ecl: 'Solar eclipse', eclT: 'partial in the Pyrenees', a: ['Quadrantids', 'Lyrids', 'Perseids', 'Orionids', 'Geminids'] }
  };
  var PLUGES = [[0, 3], [3, 22], [7, 12], [9, 21], [11, 14]];   // [mes (0-11), dia] del màxim
  function efemeride(ara, ambDurada) {
    var l = (document.documentElement.lang || 'ca').slice(0, 2), x = EF[l] || EF.ca, m = ara.getMonth(), dd = ara.getDate(), y = ara.getFullYear();
    var t0 = new Date(y, m, dd).getTime(), d0 = (t0 - 946728000000) / 864e5, a0 = solLon(d0), a1 = solLon(d0 + 1);
    for (var k = 0; k < 4; k++) {
      var q = 90 * k, u0 = ((a0 - q) % 360 + 540) % 360 - 180, u1 = ((a1 - q) % 360 + 540) % 360 - 180;
      if (u0 < 0 && u1 >= 0) {
        var durada = '';
        var hs = ambDurada ? hores(diaPirineu(ara), CIMS[1][4]) : [];   // la durada del dia és la de la Pica d'Estats
        if (hs.length === 2) { var mn = Math.round((hs[1] - hs[0]) / 6e4); durada = ': ' + Math.floor(mn / 60) + '\u00a0h ' + (mn % 60) + '\u00a0min ' + x.sol; }
        return { tit: x['eq' + q], txt: x['d' + q] + durada, ico: 'sol' };
      }
    }
    for (k = 0; k < PLUGES.length; k++) if (PLUGES[k][0] === m && PLUGES[k][1] === dd) return { tit: x.pluja, txt: x.a[k] + ' · ' + x.max, ico: 'estel', pluja: true };
    if (m === 5 && dd === 23) return { tit: x.flama, txt: x.flamaT, ico: 'flama', flama: true };
    if (y === 2027 && m === 7 && dd === 2) return { tit: x.ecl, txt: x.eclT, ico: 'sol' };
    return null;
  }
  var ICONES = { sol: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>',
    estel: '<path d="M4 20 15 9"/><path d="m17 3 1.2 2.8L21 7l-2.8 1.2L17 11l-1.2-2.8L13 7l2.8-1.2z"/>',
    flama: '<path d="M12 21c-3.3 0-5.5-2.2-5.5-5.2 0-3.4 3-5.2 3.6-9.3 2.7 1.7 4.2 4.4 3.9 7 1-.5 1.7-1.5 2-2.6 1.1 1.3 1.5 2.9 1.5 4.6 0 3.2-2.2 5.5-5.5 5.5z"/>' };
  var efAvui = null;
  var solCims = document.createElement('div'), diaHores = '', marques = [];
  solCims.className = 'sol-cims';
  solCims.setAttribute('role', 'group');
  (h.querySelector('.contingut') || h).appendChild(solCims);
  function hm(t) {
    var ms = new Date(t).getTime();
    if (isNaN(ms)) return '';
    var l = new Date(ms + fus(ms));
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
    var n = diaPirineu(ara), dia = n + ara.toDateString();
    if (dia !== diaHores) {
      diaHores = dia;
      var l = (document.documentElement.lang || 'ca').slice(0, 2), x = TXT[l] || TXT.ca, html = '';
      solCims.setAttribute('aria-label', x.tit + ' ' + x.avui);
      html += '<span class="sc-tit" aria-hidden="true">' + x.tit + '<small class="sc-avui">' + x.avui + '</small></span>';
      marques = cimsDelDia(n).map(function (c, i) {
        var hs = hores(n, c);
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
      efAvui = efemeride(ara, true);
      var punts = '<i></i><i></i><i></i>';
      if (efAvui) {
        html += '<div class="sc-cim sc-efem" role="note" aria-label="' + (efAvui.tit + ': ' + efAvui.txt).replace(/"/g, '&quot;') + '">' +
          '<svg class="sc-ico" viewBox="0 0 24 24" aria-hidden="true">' + ICONES[efAvui.ico] + '</svg>' +
          '<span class="sc-txt"><b>' + efAvui.tit + '</b><span class="sc-hores">' + efAvui.txt + '</span></span></div>';
        punts += '<i></i>';
      }
      solCims.innerHTML = html + '<span class="sc-punts" aria-hidden="true">' + punts + '</span>';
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
  // Flama del Canigó: un punt de foc quiet al cim, la nit de Sant Joan (23-VI, des de les 21:30)
  var flamaEl = null;
  function flamaCanigo(si) {
    var c = h.querySelector('.cims-sk'), e = null;
    if (c) [].forEach.call(c.querySelectorAll('span'), function (s) { if (/Canig/.test(s.textContent)) e = s; });
    if (!si || !e) { if (flamaEl) flamaEl.hidden = true; return; }
    if (!flamaEl) { flamaEl = document.createElement('i'); flamaEl.className = 'flama-canigo'; c.appendChild(flamaEl); }
    flamaEl.style.left = e.style.left; flamaEl.style.top = e.style.top;
  }
  // Estels fugaços: només la nit del màxim d'una pluja d'estels, amb el cel fosc, sense nevada i sense moviment reduït.
  // Un cada 25-70 s, 0,8 s, mentre la capçalera es veu. Són il·lustració (la pluja i la data són reals).
  var fugac = null, tFugac = 0, nitPluja = false;
  function programaFugac() {
    clearTimeout(tFugac);
    if (!nitPluja || (quiet && quiet.matches)) return;
    tFugac = setTimeout(function () {
      if (nitPluja && !document.hidden && !h.classList.contains('cel-fora') && !h.classList.contains('nevant')) {
        if (!fugac) { fugac = document.createElement('i'); fugac.className = 'estel-fugac'; fugac.setAttribute('aria-hidden', 'true'); h.insertBefore(fugac, h.firstChild); }
        fugac.style.left = (12 + Math.random() * 70).toFixed(1) + '%';
        fugac.style.top = (6 + Math.random() * 22).toFixed(1) + '%';
        fugac.style.setProperty('--ang', (18 + Math.random() * 22).toFixed(0) + 'deg');
        fugac.classList.remove('passa'); void fugac.offsetWidth; fugac.classList.add('passa');
      }
      programaFugac();
    }, /[?&]fugac=1/.test(location.search) ? 1500 : 25000 + Math.random() * 45000);   // per provar: ?fugac=1 (un cada 1,5 s)
  }
  var astre = h.querySelector('.astre'), estels = h.querySelector('.estels'), darrerSol = 0, llunaDia = null, darrerAra = null;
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
    darrerSol = e; darrerAra = ara;
    // Nit de pluja d'estels: del vespre del dia del màxim fins a l'alba de l'endemà, amb el sol a -12° o més avall
    var ahir = new Date(ara.getTime() - 864e5), ef = efAvui && efAvui.pluja ? efAvui : (ara.getHours() < 12 ? efemeride(ahir) : null);
    var ara_pluja = !!(ef && ef.pluja) && e < -12 && (efAvui && efAvui.pluja ? ara.getHours() >= 12 : true);
    if (ara_pluja !== nitPluja) { nitPluja = ara_pluja; programaFugac(); }
    if (flamaEl || (efAvui && efAvui.flama)) flamaCanigo(!!(efAvui && efAvui.flama) && ara.getHours() * 60 + ara.getMinutes() >= 1290);   // des de les 21:30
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
  // ---------- Cel real del nord (pantalla d'entrada) ----------
  // Mirant el Pirineu des de la plana es mira al nord: l'estrella Polar és a 42,5° (la latitud) i l'Ossa Major, Cassiopea,
  // el Dragó o Capella hi giren al voltant segons l'hora i l'estació. Uns 45 estels reals (AR i declinació J2000, magnitud),
  // posats amb l'hora d'ara. Nord al mig, est a la dreta, 140° d'amplada; en vertical, de l'horitzó al zenit (a l'ordinador una mica
  // aixafat perquè hi càpiga tot el cel del nord). Sense línies de constel·lació.
  var ESTELS = [[37.95, 89.26, 1.98], [222.68, 74.16, 2.08], [230.18, 71.83, 3.05], [263.05, 86.59, 4.35], [251.49, 82.04, 4.2], [236.01, 77.79, 4.3],
    [165.93, 61.75, 1.79], [165.46, 56.38, 2.37], [178.46, 53.69, 2.44], [183.86, 57.03, 3.31], [193.51, 55.96, 1.77], [200.98, 54.93, 2.23], [206.89, 49.31, 1.86],
    [2.29, 59.15, 2.27], [10.13, 56.54, 2.24], [14.18, 60.72, 2.15], [21.45, 60.24, 2.68], [28.6, 63.67, 3.37],
    [319.64, 62.59, 2.51], [322.16, 70.56, 3.23], [354.84, 77.63, 3.21],
    [269.15, 51.49, 2.24], [262.61, 52.3, 2.79], [211.1, 64.38, 3.65], [257.2, 65.71, 3.17], [288.14, 67.66, 3.07], [231.23, 58.97, 3.29],
    [51.08, 49.86, 1.79], [47.04, 40.96, 2.12], [79.17, 46.0, 0.08], [89.88, 44.95, 1.9],
    [279.23, 38.78, 0.03], [310.36, 45.28, 1.25], [305.56, 40.26, 2.23], [311.55, 33.97, 2.48], [296.24, 45.13, 2.87], [292.68, 27.96, 3.05],
    [213.92, 19.18, -0.05], [113.65, 31.89, 1.58], [116.33, 28.03, 1.14], [194.0, 38.32, 2.9], [233.67, 26.71, 2.22], [221.25, 27.07, 2.37],
    [2.1, 29.09, 2.06], [17.43, 35.62, 2.05], [30.97, 42.33, 2.1]];
  window.estelsNord = function (cont, W, Hh, y0) {
    var t = darrerAra || new Date(), d = (t.getTime() - 946728000000) / 864e5, s = Math.max(W, 700) / 140, sv = Math.min(s, (y0 - 16) / 90), o = '';
    ESTELS.forEach(function (e) {
      var a = altaz(e[0], e[1], d), az = ((a[1] + 180) % 360 + 360) % 360 - 180;
      if (a[0] < 1) return;
      var x = W / 2 + az * s, y = y0 - a[0] * sv;
      if (x < -4 || x > W + 4 || y < 4) return;
      o += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + Math.max(0.9, 2.7 - 0.5 * e[2]).toFixed(2) + '" opacity="' + Math.max(0.5, Math.min(1, 1.1 - 0.13 * e[2])).toFixed(2) + '"' + (e[2] < 1.6 ? ' class="viu"' : '') + '/>';
    });
    cont.insertAdjacentHTML('beforeend', '<svg class="estels-reals" width="' + W + '" height="' + Hh + '" viewBox="0 0 ' + W + ' ' + Hh + '" aria-hidden="true">' + o + '</svg>');
  };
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
    // Boira de vall o mar de núvols només quan el model en dona (comu.js: boira a la plana de Lleida, a les valls o núvol baix amb cel clar a dalt)
    h.classList.toggle('amb-boira', d.boira > 0);
    if (d.boira > 0) st.setProperty('--boira-op', Math.min(1, d.boira).toFixed(2));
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
      c: '<b>Calculat</b> per a l\'hora d\'ara: el sol, la lluna i la seva fase, el color del cel, la llum als cims a l\'alba i a la posta, la claror de la lluna sobre la neu i, a la pantalla d\'entrada, els estels del cel del nord.',
      d: '<b>Dades</b>: la neu baixa fins a la cota de neu de la imatge Sentinel-2 {img}.{e} Els núvols, la boira, el vent i la nevada segueixen el model Open-Meteo d\'ara: si hi cau neu, és que ara neva al Pirineu.',
      s: '<b>Dades</b>: sense cota de neu a la imatge Sentinel-2 {img}, perquè la neu no cobreix la meitat del terreny a cap altitud de manera seguida.{e} La del dibuix només es posa als cims més alts. Els núvols, la boira, el vent i la nevada segueixen el model Open-Meteo d\'ara: si hi cau neu, és que ara neva al Pirineu.',
      i: '<b>Il·lustració</b>: els colors, la forma dels núvols i de la boira, els estels de la capçalera i els estels fugaços de les nits de pluja d\'estels. La silueta és el relleu real vist des del sud, amb l\'altura exagerada unes 6-8 vegades; el sol i la lluna van a la seva direcció real, però més a prop de les carenes.',
      del: 'del {d} ({c}\u00a0m)', dels: 'del {d}', est: ' Les zones de l\'est ja tenen imatge del {d}.', ult: 'més recent', tanca: 'Tanca',
      mes: ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'] },
    es: { b: '¿Qué es real en este paisaje?', t: 'Qué es real en este paisaje',
      c: '<b>Calculado</b> para la hora actual: el sol, la luna y su fase, el color del cielo, la luz en las cimas al amanecer y al atardecer, la claridad de la luna sobre la nieve y, en la pantalla de entrada, las estrellas del cielo del norte.',
      d: '<b>Datos</b>: la nieve baja hasta la cota de nieve de la imagen Sentinel-2 {img}.{e} Las nubes, la niebla, el viento y la nevada siguen el modelo Open-Meteo actual: si cae nieve, es que ahora nieva en el Pirineo.',
      s: '<b>Datos</b>: sin cota de nieve en la imagen Sentinel-2 {img}, porque la nieve no cubre la mitad del terreno a ninguna altitud de manera seguida.{e} La del dibujo solo se pone en las cimas más altas. Las nubes, la niebla, el viento y la nevada siguen el modelo Open-Meteo actual: si cae nieve, es que ahora nieva en el Pirineo.',
      i: '<b>Ilustración</b>: los colores, la forma de las nubes y de la niebla, las estrellas de la cabecera y las fugaces de las noches de lluvia de estrellas. La silueta es el relieve real visto desde el sur, con la altura exagerada unas 6-8 veces; el sol y la luna van en su dirección real, pero más cerca de las crestas.',
      del: 'del {d} ({c}\u00a0m)', dels: 'del {d}', est: ' Las zonas del este ya tienen imagen del {d}.', ult: 'más reciente', tanca: 'Cerrar',
      mes: ['ene.', 'feb.', 'mar.', 'abr.', 'may.', 'jun.', 'jul.', 'ago.', 'sept.', 'oct.', 'nov.', 'dic.'] },
    en: { b: 'What is real in this landscape?', t: 'What is real in this landscape',
      c: '<b>Calculated</b> for the current time: the sun, the moon and its phase, the sky colour, the light on the peaks at sunrise and sunset, the moonlight on the snow and, on the entry screen, the stars of the northern sky.',
      d: '<b>Data</b>: the snow comes down to the snow line of the Sentinel-2 image {img}.{e} Clouds, mist, wind and snowfall follow the current Open-Meteo model: if snow is falling here, it is snowing in the Pyrenees now.',
      s: '<b>Data</b>: no snow line in the Sentinel-2 image {img}, because the snow does not steadily cover half of the terrain at any altitude.{e} The snow drawn here is only on the highest peaks. Clouds, mist, wind and snowfall follow the current Open-Meteo model: if snow is falling here, it is snowing in the Pyrenees now.',
      i: '<b>Illustration</b>: the colours, the shape of the clouds and mist, the stars in the header and the shooting stars on meteor-shower nights. The silhouette is the real relief seen from the south, with height exaggerated about 6-8 times; the sun and moon sit in their real direction, but closer to the ridges.',
      del: 'of {d} ({c}\u00a0m)', dels: 'of {d}', est: ' The eastern zones already have an image of {d}.', ult: 'most recent', tanca: 'Close',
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
      var img = x.ult, dc = null, sense = false, nova = '';
      var dia = function (iso) { var m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(iso || ''); return m ? +m[3] + ' ' + x.mes[+m[2] - 1] : ''; };
      try { dc = JSON.parse(localStorage.getItem('cap-cota-v1') || 'null'); } catch (err) { dc = null; }
      var q = /[?&]cota=(\d{3,4})/.exec(location.search);
      if (q) dc = { cota: +q[1] };
      if (dc && dc.cota) {
        var c = Math.round(dc.cota / 10) * 10;
        // 3100 i 3300 són valors per dibuixar la neu quan no hi ha cota (comu.js 1c): no són cap mesura i no es diuen.
        // Sense la marca «sense», l'ha desat una versió anterior del web
        sense = dc.sense === true || (dc.sense == null && !q && (dc.cota === 3100 || dc.cota === 3300));
        var dt = dia(dc.data);
        if (dc.est) nova = x.est.replace('{d}', dia(dc.est).replace(/[. ]+$/, ''));   // hi ha zones amb una imatge més nova (comu.js 1c)
        var cs = String(c).replace(/(\d)(\d{3})$/, '$1' + (l === 'en' ? ',' : '.') + '$2');
        if (sense) { img = dt ? x.dels.replace('{d}', dt) : x.ult; }
        else img = dt ? x.del.replace('{d}', dt).replace('{c}', cs) : '(' + cs + '\u00a0m)';
      }
      pn.innerHTML = '<p class="cr-tit">' + x.t + '</p><p>' + x.c + '</p><p>' + (sense ? x.s : x.d).replace('{img}', img).replace('{e}', nova) + '</p><p>' + x.i + '</p>' +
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
