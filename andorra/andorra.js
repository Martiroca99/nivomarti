/* La neu en xifres · Andorra. Llegeix dades/ (scripts/andorra.py) i fa servir serie-s2.js per comparar hiverns, com la resta
   del web. L'estat (parròquia i dia) és a l'adreça: ?p=ordino&d=2026-12-15 */
(function () {
  'use strict';
  var TOTA = "Tota l'àrea", N = window.neuS2, DIA = 864e5;
  var MESOS = ['gener', 'febrer', 'març', 'abril', 'maig', 'juny', 'juliol', 'agost', 'setembre', 'octubre', 'novembre', 'desembre'];
  var CURTS = ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'];
  var ICGC = 'https://geoserveis.icgc.cat/servei/catalunya/mapa-base/wmts/';
  // Colors de la neu i dels núvols segons el fons: blau sobre el mapa clar i la foto, blanc sobre l'ortofoto (feta a l'estiu)
  var COLORS = { foto: [[37, 99, 235, 205], [244, 213, 97, 170]], orto: [[255, 255, 255, 240], [244, 213, 97, 190]], topo: [[29, 78, 216, 215], [244, 213, 97, 170]] };
  // On va el nom de cada parròquia quan el centre del seu rectangle cau malament
  var NOMS = { 'Escaldes-Engordany': [42.487, 1.636], 'Andorra la Vella': [42.508, 1.497], 'Sant Julià de Lòria': [42.462, 1.49], 'La Massana': [42.556, 1.478] };
  var $ = function (id) { return document.getElementById(id); };
  var S, A, G, dies, perDia = {}, zona = TOTA, dia, fons = 'foto', mapa, capes = {}, capaNeu = null, limits = {}, demanat = 0, imatges = {};

  function el(nom, attrs, text) {
    var e = document.createElement(nom);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text != null) { e.textContent = text; }
    return e;
  }
  function sv(nom, attrs, text) {
    var e = document.createElementNS('http://www.w3.org/2000/svg', nom);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text != null) { e.textContent = text; }
    return e;
  }
  function clau(nom) { return nom.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]+/g, '-'); }
  function nomes(n, d) { return n.toLocaleString('ca-ES', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0, useGrouping: 'always' }); }
  function pct(x) { return x == null ? '–' : x > 0 && x < 1 ? '<\u00a01\u00a0%' : nomes(x) + '\u00a0%'; }
  function km2(ha) { var k = ha / 100; return ha == null ? '–' : (k > 0 && k < 0.1 ? '<\u00a00,1' : k < 10 ? nomes(k, 1) : nomes(k)) + '\u00a0km²'; }
  function metres(x) { return x == null ? '–' : nomes(Math.round(x / 50) * 50) + '\u00a0m'; }
  function de(mes) { return /^[ao]/.test(mes) ? "d'" + mes : 'de ' + mes; }
  function llarga(d, any) { var p = d.split('-'); return +p[2] + ' ' + de(MESOS[p[1] - 1]) + (any === false ? '' : ' de ' + p[0]); }
  function curta(d) { var p = d.split('-'); return +p[2] + ' ' + CURTS[p[1] - 1] + ' ' + p[0]; }
  function hivern(t) { return t.slice(0, 5) + t.slice(-2); }
  function ms(d) { return Date.parse(d + 'T00:00Z'); }
  function diaT(d) { return Math.round((ms(d) - Date.UTC(+N.temporadaDe(d).slice(0, 4), 10, 1)) / DIA); }     // dia de la temporada (0 = 1 nov.)
  function enLloc() { return zona === TOTA ? 'a Andorra' : 'a ' + zona; }
  function vista(d) { return N.diaUtil(d, zona, dies[dies.length - 1].data); }

  // ---------------------------------------------------------------- xifres
  function xifres() {
    var d = perDia[dia], z = d.zones[zona], darrer = dia === dies[dies.length - 1].data, t = N.temporadaDe(dia), cont = $('xifres');
    // Com si «dia» fos l'última imatge: es comparen els altres hiverns el mateix dia
    var h = N.habitual(dies.filter(function (x) { return N.temporadaDe(x.data) !== t || x.data <= dia; }), zona, t);
    var bo = h && h.darrer && h.k === diaT(dia);
    var cotaNord = z.cota == null && dia === A.data ? A.zones[zona].orient.N.cota : null;
    var dades = [
      ['Terreny nevat', pct(z.pct_nevat), km2(z.neu_est_ha) + (z.pct_sense_dades >= 10 ? ', amb un ' + pct(z.pct_sense_dades) + ' tapat' : '')],
      cotaNord ? ['Cota de neu a la cara nord', metres(cotaNord), 'en conjunt no n\'hi ha una de clara']
        : ['Cota de neu', metres(z.cota), z.cota == null ? (z.pct_nevat > 85 ? 'hi ha neu gairebé a tot arreu' : 'no n\'hi ha una de clara') : 'per sobre, més de la meitat és nevat'],
      ["Respecte de l'habitual", bo ? pct(h.r) : '–', bo ? 'de la mitjana d\'altres hiverns, ' + km2(h.mitjana * 100) : 'no hi ha prou hiverns per comparar'],
      ['Posició', bo && h.posicio ? h.posicio.lloc + 'è de ' + h.posicio.de : '–', bo && h.posicio ? 'hiverns, de més neu a menys, aquest dia' : 'no hi ha prou hiverns per comparar']
    ];
    if (bo && h.posicio) { dades[3][1] = ['1r', '2n', '3r', '4t'][h.posicio.lloc - 1] || h.posicio.lloc + 'è'; dades[3][2] = 'de ' + h.posicio.de + ' hiverns, de més neu a menys'; }
    cont.textContent = '';
    dades.forEach(function (x) {
      var c = el('div'); c.append(el('dt', {}, x[0]), el('dd', { class: 'v' }, x[1]), el('dd', { class: 'd' }, x[2])); cont.append(c);
    });
    var f = $('frase-temporada'), on = enLloc().replace(/^a /, 'A ');
    if (bo) {
      var que = { molt_menys: 'molta menys neu que', menys: 'menys neu que', normal: 'una quantitat de neu semblant a', mes: 'més neu que', molt_mes: 'molta més neu que' }[N.judici(h.r, h.terc)];
      f.textContent = on + ' hi havia ' + que + ' la mitjana dels altres hiverns el ' + llarga(dia) + ': ' + km2(z.neu_est_ha) + ', quan la mitjana és de ' + km2(h.mitjana * 100) + '.';
    } else {
      f.textContent = on + ' hi havia ' + km2(z.neu_est_ha) + ' de neu el ' + llarga(dia) + '. Aquell dia no hi ha prou hiverns per dir si és molt o poc.';
    }
    $('ll-ara').textContent = t === N.temporadaDe(dies[dies.length - 1].data) ? 'Aquest hivern' : 'Hivern ' + hivern(t);
    document.title = (darrer ? 'Neu a Andorra: mapa, cota i parròquies' : 'Neu a Andorra el ' + llarga(dia)) + ' · La neu en xifres';
  }

  // ---------------------------------------------------------------- mapa
  function imatge(d) {
    if (!imatges[d]) {
      imatges[d] = new Promise(function (bo, mal) {
        var i = new Image(); i.onload = function () { bo(i); }; i.onerror = function () { delete imatges[d]; mal(new Error(d)); };
        i.src = 'dades/neu/' + d + '.png?m=' + (perDia[d] || {}).m;
      });
    }
    return imatges[d];
  }
  // Repinta la capa (blau = neu, groc = no es veu) amb els colors del fons
  function pinta(img, colors, ample) {
    var c = document.createElement('canvas'), k = (ample || img.naturalWidth) / img.naturalWidth;
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    var x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0, c.width, c.height);
    var im = x.getImageData(0, 0, c.width, c.height), p = im.data;
    for (var i = 0; i < p.length; i += 4) {
      if (!p[i + 3]) { continue; }
      var q = p[i] > 128 ? colors[1] : colors[0], op = q === colors[1] ? Math.min(1, p[i + 3] / 141) : p[i + 3] / 255;
      p[i] = q[0]; p[i + 1] = q[1]; p[i + 2] = q[2]; p[i + 3] = q[3] * op;
    }
    x.putImageData(im, 0, 0);
    return c;
  }
  function capaDeNeu() {
    var jo = ++demanat, d = dia, f = fons;
    var fi = function (c) {
      if (jo !== demanat) { return; }             // mentrestant s'ha triat un altre dia o un altre fons
      if (capaNeu) { capaNeu.remove(); capaNeu = null; }
      if (c && $('capa').checked) { capaNeu = L.imageOverlay(c.toDataURL(), A.limits, { pane: 'neu', interactive: false }).addTo(mapa); }
      nota();
    };
    if (!$('capa').checked) { fi(null); return; }
    imatge(d).then(function (i) { fi(pinta(i, COLORS[f])); }, function () { fi(null); if (jo === demanat) { $('nota-mapa').textContent = "No s'ha pogut carregar la neu d'aquest dia. Torna-ho a provar d'aquí a una estona."; } });
  }
  function nota() {
    var t = { foto: 'De fons, la foto del satèl·lit Sentinel-2 del ' + llarga(A.data) + '.', orto: "De fons, l'ortofoto de l'ICGC, feta sense neu.", topo: "De fons, el mapa topogràfic de l'ICGC." }[fons];
    if (fons === 'foto' && dia !== A.data) { t += ' La neu pintada és la del ' + llarga(dia) + '.'; }
    if (matchMedia('(pointer: coarse)').matches) { t += ' Per moure el mapa, fes servir dos dits.'; }
    $('nota-mapa').textContent = t;
  }
  function posaFons(f) {
    fons = f;
    Object.keys(capes).forEach(function (k) { if (k === f) { capes[k].addTo(mapa); } else { capes[k].remove(); } });
    document.querySelectorAll('[data-fons]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.fons === f)); });
    document.querySelector('.llegenda .neu').style.background = f === 'orto' ? '#fff' : '';
    document.querySelector('.llegenda .neu').style.boxShadow = f === 'orto' ? 'inset 0 0 0 1px #8a97a8' : '';
    vores(); capaDeNeu();
  }
  function vores() {
    G.eachLayer(function (l) {
      var viva = l.feature.properties.nom === zona, clar = fons !== 'topo';
      l.setStyle({ color: clar ? '#fff' : '#1d2330', weight: viva ? 3.5 : 1.4, opacity: viva ? 1 : .8 });
      if (viva) { l.bringToFront(); }
    });
    $('map').classList.toggle('topo', fons === 'topo');
  }
  function creaMapa(gj) {
    var tactil = matchMedia('(pointer: coarse)').matches;
    mapa = L.map('map', { zoomSnap: .25, minZoom: 9, maxZoom: 17, maxBounds: L.latLngBounds(A.limits_foto).pad(.15), scrollWheelZoom: false, dragging: !tactil, zoomControl: true });
    mapa.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
    mapa.createPane('neu').style.zIndex = 350;
    mapa.getPane('neu').style.pointerEvents = 'none';
    var foto = matchMedia('(max-width: 760px)').matches ? 'dades/foto_m.jpg' : 'dades/foto.webp', ops = { maxZoom: 18, attribution: '© <a href="https://www.icgc.cat">ICGC</a>' };
    capes.foto = L.imageOverlay(foto + '?d=' + A.data, A.limits_foto, { pane: 'tilePane', attribution: 'Copernicus Sentinel' });
    capes.orto = L.tileLayer(ICGC + 'orto/MON3857NW/{z}/{x}/{y}.png', ops);
    capes.topo = L.tileLayer(ICGC + 'topografic/MON3857NW/{z}/{x}/{y}.png', ops);
    G = L.geoJSON(gj, {
      style: { fillOpacity: 0, weight: 1.4, color: '#fff' },
      onEachFeature: function (f, l) {
        var n = f.properties.nom;
        limits[n] = l.getBounds();
        l.on('click', function () { triaZona(n === zona ? TOTA : n); });
        L.tooltip({ permanent: true, direction: 'center', className: 'parroquia-nom', pane: 'tooltipPane' }).setContent(n).setLatLng(NOMS[n] || l.getBounds().getCenter()).addTo(mapa);
      }
    }).addTo(mapa);
    limits[TOTA] = G.getBounds();
    // Al mòbil, un dit mou la pàgina i dos mouen el mapa; amb la roda, cal prémer Ctrl (Cmd) per apropar
    if (tactil) {
      $('map').style.touchAction = 'pan-y';
      $('map').addEventListener('touchstart', function (e) { mapa.dragging[e.touches.length > 1 ? 'enable' : 'disable'](); }, { passive: true, capture: true });
    }
    $('map').addEventListener('wheel', function (e) {
      if (!e.ctrlKey && !e.metaKey) { return; }
      e.preventDefault(); mapa.setZoomAround(mapa.mouseEventToContainerPoint(e), mapa.getZoom() - Math.sign(e.deltaY) * .5);
    }, { passive: false });
    mapa.fitBounds(limits[zona], { animate: false });
    posaFons('foto');
  }

  // ---------------------------------------------------------------- gràfic de la temporada
  function temporada() {
    var cont = $('g-temporada'), W = Math.max(300, cont.clientWidth), petit = W < 600, H = petit ? 260 : 380, m = { d: 12, a: 26, b: 26 };
    var t = N.temporadaDe(dia), anys = N.altresTemporades(dies, t), esquerra = petit ? 38 : 46;
    var series = anys.map(function (a) { return { t: a, v: N.interpola(dies, zona, a) }; }).filter(function (s) { return s.v; });
    var ara = N.interpola(dies, zona, t), meves = dies.filter(function (d) { return N.temporadaDe(d.data) === t && vista(d); });
    var tots = series.map(function (s) { return s.v; }), mitja = [];
    for (var k = 0; k <= N.N; k++) { mitja.push(N.mitjana(tots, k)); }
    var max = Math.max.apply(null, [1].concat(tots.concat([ara || []]).map(function (v) { return Math.max.apply(null, v.map(function (x) { return x || 0; }).concat(0)); }),
      meves.map(function (d) { return d.zones[zona].neu_est_ha / 100; })));
    var pas = [1, 2, 5, 10, 20, 50, 100, 200].filter(function (p) { return max / p <= 5; })[0] || 200, sostre = Math.ceil(max / pas) * pas;
    var X = function (k) { return esquerra + (W - esquerra - m.d) * k / N.N; }, Y = function (v) { return m.a + (H - m.a - m.b) * (1 - v / sostre); };
    var linia = function (v) { var s = '', dins = false; v.forEach(function (x, k) { if (x == null) { dins = false; return; } s += (dins ? 'L' : 'M') + X(k).toFixed(1) + ' ' + Y(x).toFixed(1); dins = true; }); return s; };
    var s = sv('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'Km² nevats ' + enLloc() + " de novembre a maig, l'hivern " + hivern(t) + ' i ' + series.length + ' hiverns més. ' + $('frase-temporada').textContent });
    for (var y = 0; y <= sostre; y += pas) {
      s.append(sv('line', { class: 'eix', x1: esquerra, x2: W - m.d, y1: Y(y), y2: Y(y) }), sv('text', { x: esquerra - 7, y: Y(y) + 4, 'text-anchor': 'end' }, nomes(y)));
    }
    s.append(sv('text', { x: esquerra - 7, y: m.a - 12, 'text-anchor': 'end' }, 'km²'));
    [[0, 10], [30, 11], [61, 0], [92, 1], [120, 2], [151, 3], [181, 4]].forEach(function (x) { s.append(sv('text', { x: X(x[0] + 15), y: H - 7, 'text-anchor': 'middle' }, CURTS[x[1]])); });
    series.forEach(function (z) { z.p = sv('path', { class: 'altra', d: linia(z.v) }); s.append(z.p); });
    s.append(sv('path', { class: 'mitja', d: linia(mitja) }));
    if (ara) { s.append(sv('path', { class: 'ara', d: linia(ara) })); }
    var cursor = sv('line', { class: 'cursor', y1: m.a, y2: H - m.b, visibility: 'hidden' }); s.append(cursor);
    meves.forEach(function (d) {
      var c = sv('circle', { class: 'punt' + (d.data === dia ? ' tria' : ''), cx: X(diaT(d.data)), cy: Y(d.zones[zona].neu_est_ha / 100), r: d.data === dia ? 7 : 5 });
      s.append(c);
    });
    cont.textContent = ''; cont.append(s);
    var b = el('div', { class: 'bafarada', hidden: '' }); cont.append(b);
    function kDe(e) { var r = s.getBoundingClientRect(); return Math.max(0, Math.min(N.N, Math.round(((e.clientX - r.left) * W / r.width - esquerra) / (W - esquerra - m.d) * N.N))); }
    function amaga() { b.hidden = true; cursor.setAttribute('visibility', 'hidden'); series.forEach(function (z) { z.p.classList.remove('viva'); }); }
    s.addEventListener('pointermove', function (e) {
      var k = kDe(e), r = s.getBoundingClientRect(), v = (1 - ((e.clientY - r.top) * H / r.height - m.a) / (H - m.a - m.b)) * sostre, prop = null;
      series.forEach(function (z) { z.p.classList.remove('viva'); if (z.v[k] != null && (!prop || Math.abs(z.v[k] - v) < Math.abs(prop.v[k] - v))) { prop = z; } });
      var data = new Date(Date.UTC(2026, 10, 1) + k * DIA), files = [];
      if (ara && ara[k] != null) { files.push([hivern(t), ara[k]]); }
      if (mitja[k] != null) { files.push(['Mitjana', mitja[k]]); }
      if (prop) { prop.p.classList.add('viva'); files.push([hivern(prop.t), prop.v[k]]); }
      if (!files.length) { amaga(); return; }
      b.textContent = ''; b.append(el('div', {}, data.getUTCDate() + ' ' + de(MESOS[data.getUTCMonth()])));
      files.forEach(function (f) { var q = el('div'); q.append(f[0] + ': ', el('b', {}, km2(f[1] * 100))); b.append(q); });
      b.hidden = false;
      cursor.setAttribute('x1', X(k)); cursor.setAttribute('x2', X(k)); cursor.setAttribute('visibility', 'visible');
      var x = X(k) * r.width / W; b.style.transform = 'translateX(' + Math.round(x + b.offsetWidth + 16 > r.width ? x - b.offsetWidth - 12 : x + 12) + 'px)';
    });
    s.addEventListener('pointerleave', amaga);
    s.addEventListener('click', function (e) {
      var k = kDe(e), d = meves.slice().sort(function (p, q) { return Math.abs(diaT(p.data) - k) - Math.abs(diaT(q.data) - k); })[0];
      if (d && Math.abs(diaT(d.data) - k) <= 6) { triaDia(d.data); }
    });
  }

  // ---------------------------------------------------------------- mateix dia, altres hiverns
  // La imatge clara més propera al mateix dia de cada hivern (com a molt a 10 dies)
  function propera(t, d) {
    var k = diaT(d), millor = null;
    dies.forEach(function (x) {
      if (N.temporadaDe(x.data) !== t || !x.zones[zona] || x.zones[zona].pct_sense_dades > 30) { return; }
      var q = Math.abs(diaT(x.data) - k);
      if (q <= 10 && (!millor || q < millor.q)) { millor = { d: x, q: q }; }
    });
    return millor && millor.d;
  }
  function hiverns() {
    var t = N.temporadaDe(dia), llista = N.altresTemporades(dies, '').filter(function (x) { return x !== t; }).reverse().map(function (x) { return propera(x, dia); }).filter(Boolean), g = $('g-hiverns');
    $('nota-hiverns').textContent = 'La imatge clara més propera al ' + llarga(dia, false) + ' de cada hivern, com a molt a deu dies. ' + (llista.length ? 'Toca-la per veure-la al mapa.' : "D'aquesta data no n'hi ha cap.");
    g.textContent = '';
    [perDia[dia]].concat(llista).forEach(function (d) {
      var b = el('button', { type: 'button', class: d.data === dia ? 'actual' : '' }), c = el('canvas', { width: 420, height: 347, 'aria-hidden': 'true' }), z = d.zones[zona];
      b.append(c, el('span', {}, 'Hivern ' + hivern(N.temporadaDe(d.data))), el('strong', {}, km2(z.neu_est_ha)), el('span', {}, curta(d.data)));
      b.addEventListener('click', function () { triaDia(d.data); $('mapa').scrollIntoView(); });
      g.append(b); mini.observe(c); c.dia = d.data;
    });
  }
  var mini = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { mini.unobserve(e.target); dibuixaMini(e.target); } });
  }, { rootMargin: '300px' });
  function dibuixaMini(c) {
    var z = zona, fosc = getComputedStyle(document.documentElement).getPropertyValue('--fons').trim(), x = c.getContext('2d');
    var u = L.CRS.EPSG3857, a = u.project(L.latLng(A.limits[0])), b = u.project(L.latLng(A.limits[1]));
    imatge(c.dia).then(function (img) {
      if (!c.isConnected) { return; }
      var W = c.width, H = c.height;
      function cami(l) {
        x.beginPath();
        l.getLatLngs().forEach(function rec(r) {
          if (Array.isArray(r[0])) { r.forEach(rec); return; }
          r.forEach(function (p, i) { var q = u.project(p); x[i ? 'lineTo' : 'moveTo']((q.x - a.x) / (b.x - a.x) * W, (b.y - q.y) / (b.y - a.y) * H); });
          x.closePath();
        });
      }
      x.fillStyle = fosc;
      G.eachLayer(function (l) { cami(l); x.fill(); });
      x.drawImage(pinta(img, COLORS.topo, W * 1.5), 0, 0, W, H);
      G.eachLayer(function (l) { cami(l); var viva = l.feature.properties.nom === z; x.strokeStyle = viva ? '#0d3b7a' : 'rgba(110,130,155,.75)'; x.lineWidth = viva ? 3 : 1; x.stroke(); });
    }, function () { /* sense imatge: queda la xifra */ });
  }

  // ---------------------------------------------------------------- altitud
  function altitud() {
    var z = A.zones[zona], p = z.perfil, cont = $('g-altitud'), W = Math.max(300, cont.clientWidth), files = [];
    // Franges amb prou terreny (25 ha), de dalt a baix
    p.total.forEach(function (v, i) { if (z.ha[i] >= 25) { files.push(i); } });
    files.reverse();
    var alt = W < 600 ? 17 : 20, e = 64, H = files.length * alt + 34, X = function (v) { return e + (W - e - 46) * v / 100; }, Y = function (i) { return 8 + i * alt; };
    var c = z.cota, nord = z.orient.N.cota, sud = z.orient.S.cota;
    var no = nord != null ? 'la cota és cap als ' + metres(nord) + ' a la cara nord' : 'la cara nord no arriba clarament a la meitat nevada a cap altitud';
    var so = sud != null ? 'cap als ' + metres(sud) + ' a la cara sud' : 'la cara sud no hi arriba a cap altitud';
    $('frase-altitud').textContent = 'El ' + llarga(A.data) + ', ' + enLloc() + ', ' + (nord == null && sud == null ? 'cap de les dues cares, nord i sud, no arriba clarament a la meitat nevada a cap altitud' : no + (sud != null && nord != null ? ' i ' : '; ') + (nord == null && sud != null ? 'la cara sud, ' : '') + so) + '.';
    var s = sv('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'Terreny nevat per altitud. ' + $('frase-altitud').textContent });
    [0, 25, 50, 75, 100].forEach(function (v) { s.append(sv('line', { class: 'eix', x1: X(v), x2: X(v), y1: 6, y2: H - 24 }), sv('text', { x: X(v), y: H - 7, 'text-anchor': 'middle' }, v + ' %')); });
    files.forEach(function (i, n) {
      var v = p.total[i], a = A.cota_min + i * A.pas;
      if (v != null) { s.append(sv('rect', { class: 'barra-alt', x: X(0), y: Y(n) + 1, width: Math.max(0, X(v) - X(0)), height: alt - 2 })); }
      if ((a % 200) === 0) { s.append(sv('text', { x: e - 8, y: Y(n) + alt + 4, 'text-anchor': 'end' }, nomes(a) + ' m')); }
    });
    [['N', 'nord'], ['S', 'sud']].forEach(function (o) {
      var d = '', dins = false;
      files.forEach(function (i, n) { var v = p[o[0]][i]; if (v == null) { dins = false; return; } d += (dins ? 'L' : 'M') + X(v).toFixed(1) + ' ' + (Y(n) + alt / 2); dins = true; });
      s.append(sv('path', { class: o[1], d: d }));
    });
    cont.textContent = ''; cont.append(s);
    var b = el('div', { class: 'bafarada', hidden: '' }); cont.append(b);
    s.addEventListener('pointermove', function (ev) {
      var r = s.getBoundingClientRect(), n = Math.floor(((ev.clientY - r.top) * H / r.height - 8) / alt), i = files[n];
      if (i == null) { b.hidden = true; return; }
      var a = A.cota_min + i * A.pas; b.textContent = '';
      b.append(el('div', {}, 'De ' + nomes(a) + ' a ' + nomes(a + A.pas) + ' m'));
      [['Tot', p.total[i]], ['Cara nord', p.N[i]], ['Cara sud', p.S[i]]].forEach(function (f) { var q = el('div'); q.append(f[0] + ': ', el('b', {}, pct(f[1]))); b.append(q); });
      b.hidden = false; b.style.transform = 'translate(' + Math.round(Math.min(r.width - b.offsetWidth, ev.clientX - r.left + 14)) + 'px,' + Math.round(Math.min(r.height - b.offsetHeight, (Y(n) + alt) * r.height / H)) + 'px)';
    });
    s.addEventListener('pointerleave', function () { b.hidden = true; });
  }

  // ---------------------------------------------------------------- taula
  function taula() {
    var cos = document.querySelector('#t-parroquies tbody'), t = N.temporadaDe(dia), any = (+t.slice(0, 4) - 1) + '-' + t.slice(0, 4), d = perDia[dia], vell = zona;
    cos.textContent = '';
    var noms = Object.keys(d.zones).filter(function (n) { return n !== TOTA; }).sort(function (a, b) { return d.zones[b].pct_nevat - d.zones[a].pct_nevat; });
    noms.concat(TOTA).forEach(function (n) {
      var z = d.zones[n], f = el('tr'), th = el('th', { scope: 'row' }), b, p = el('td', { class: 'pct' }), w = el('span', { class: 'barreta' });
      zona = n; var pr = propera(any, dia); zona = vell;
      b = el('button', { type: 'button' }, n === TOTA ? 'Tot Andorra' : n);
      b.addEventListener('click', function () { triaZona(n); $('mapa').scrollIntoView(); });
      th.append(b);
      w.append(el('i', { style: '--p:' + z.pct_nevat + '%' }), el('span', {}, pct(z.pct_nevat))); p.append(w);
      f.append(th, p, el('td', {}, km2(z.neu_est_ha)), el('td', {}, metres(z.cota)), el('td', {}, pr ? pct(pr.zones[n].pct_nevat) : '–'));
      cos.append(f);
    });
  }

  // ---------------------------------------------------------------- estat
  function adreca() {
    var q = new URLSearchParams();
    if (zona !== TOTA) { q.set('p', clau(zona)); }
    if (dia !== dies[dies.length - 1].data) { q.set('d', dia); }
    history.replaceState(null, '', (String(q) ? '?' + q : location.pathname) + location.hash);
  }
  function selectors() {
    var i = dies.indexOf(perDia[dia]);
    $('dia').value = dia; $('zona').value = zona === TOTA ? '' : clau(zona);
    $('abans').disabled = i <= 0; $('despres').disabled = i >= dies.length - 1;
  }
  function refes(nomesDia) { selectors(); xifres(); temporada(); hiverns(); taula(); if (!nomesDia) { altitud(); } adreca(); }
  function triaDia(d) { if (d === dia) { return; } dia = d; refes(true); if (mapa) { capaDeNeu(); } }
  function triaZona(n) { zona = n; refes(); if (mapa) { vores(); mapa.flyToBounds(limits[n], { duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : .8 }); } }

  function demana(u) { return fetch(u, { cache: 'no-cache', signal: AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined }).then(function (r) { if (!r.ok) { throw new Error(u + ' ' + r.status); } return r.json(); }); }
  function arrenca(r) {
    S = r[0]; A = r[1]; dies = S.dies;
    dies.forEach(function (d) { perDia[d.data] = d; });
    var q = new URLSearchParams(location.search), sel = $('zona'), sd = $('dia'), grup, abans;
    r[2].features.map(function (f) { return f.properties.nom; }).sort(function (a, b) { return a.localeCompare(b, 'ca'); }).forEach(function (n) {
      sel.append(el('option', { value: clau(n) }, n)); if (clau(n) === q.get('p')) { zona = n; }
    });
    dies.slice().reverse().forEach(function (d) {
      var t = N.temporadaDe(d.data); if (t !== abans) { grup = el('optgroup', { label: 'Hivern ' + hivern(t) }); sd.append(grup); abans = t; }
      grup.append(el('option', { value: d.data }, curta(d.data)));
    });
    dia = perDia[q.get('d')] ? q.get('d') : dies[dies.length - 1].data;
    // Si el mapa no es pot obrir, la resta de la pàgina (xifres, gràfics i taula) ha de sortir igual
    try { creaMapa(r[2]); } catch (e) {
      console.error(e); mapa = null; $('map').hidden = true;
      $('nota-mapa').textContent = "No s'ha pogut obrir el mapa. Les xifres i els gràfics sí que funcionen.";
      document.querySelectorAll('[data-fons], #capa').forEach(function (x) { x.disabled = true; });
    }
    refes();
    sel.addEventListener('change', function () { triaZona(r[2].features.map(function (f) { return f.properties.nom; }).filter(function (n) { return clau(n) === sel.value; })[0] || TOTA); });
    sd.addEventListener('change', function () { triaDia(sd.value); });
    $('abans').addEventListener('click', function () { triaDia(dies[dies.indexOf(perDia[dia]) - 1].data); });
    $('despres').addEventListener('click', function () { triaDia(dies[dies.indexOf(perDia[dia]) + 1].data); });
    $('capa').addEventListener('change', capaDeNeu);
    document.querySelectorAll('[data-fons]').forEach(function (b) { b.addEventListener('click', function () { posaFons(b.dataset.fons); }); });
    var ample = innerWidth, espera;
    addEventListener('resize', function () { if (innerWidth === ample) { return; } ample = innerWidth; clearTimeout(espera); espera = setTimeout(function () { temporada(); altitud(); }, 150); });
  }
  // Secció que es llegeix, marcada al menú
  var menu = {}, obs = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { Object.keys(menu).forEach(function (k) { menu[k].removeAttribute('aria-current'); }); menu[e.target.id].setAttribute('aria-current', 'true'); } });
  }, { rootMargin: '-25% 0px -70% 0px' });
  document.querySelectorAll('.seccions a').forEach(function (a) { var id = a.hash.slice(1); menu[id] = a; obs.observe($(id)); });

  Promise.all([demana('dades/serie.json'), demana('dades/actual.json'), demana('dades/parroquies.geojson')]).then(arrenca).catch(function (e) {
    console.error(e);
    if ($('error')) { return; }
    var p = el('p', { class: 'error', id: 'error', role: 'alert' }, "No s'han pogut carregar les dades. "), b = el('button', { type: 'button' }, 'Torna-ho a provar');
    b.addEventListener('click', function () { location.reload(); }); p.append(b); $('resum').prepend(p);
  });
})();
