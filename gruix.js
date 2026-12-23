// Gruix de neu estimat al mapa de la portada (botó «Gruix de neu», es baixa en tocar-lo). Tot al navegador, sense Earth Engine:
//   dades/gruix_model.json              paràmetres, marges d'error i estacions que no entren a l'ajust (qualitat/gruix/calibra_gruix.py)
//   dades/cota/relleu_{1000,2000}.webp  altitud, orientació i zona de cada punt (scripts/simulador_cota.py)
//   capa de neu del mapa (actual.json -> mapa.capes.neu)  on hi havia neu a l'última imatge Sentinel-2
//   estacions XEMA i d'Andorra          les mateixes lectures que els punts del mapa (xema-mapa.js)
// Model: arrel(gruix) = a + b·min(altitud corregida per orientació, cap) + S(x, y). S és el que les estacions tenen de més o de
// menys respecte de l'altitud, repartit segons la distància (krigatge amb deriva externa). On la imatge veu neu, el gruix del
// model; on no en veu, només el que hi ha nevat des d'aquell dia segons les estacions.
// El nucli (Gruix.nucli) no toca la pàgina: .github/scripts/prova_gruix.js comprova que dona el mateix que la calibració.
(function (arrel) {
  'use strict';
  var KM = 111.32, COS = Math.cos(42.5 * Math.PI / 180);

  // =================== NUCLI ===================
  function resol(A, y) {   // eliminació de Gauss amb pivot; A i y es fan malbé
    var n = y.length, i, j, k;
    for (i = 0; i < n; i++) {
      var p = i;
      for (j = i + 1; j < n; j++) { if (Math.abs(A[j][i]) > Math.abs(A[p][i])) { p = j; } }
      if (Math.abs(A[p][i]) < 1e-12) { return null; }
      var t = A[i]; A[i] = A[p]; A[p] = t; t = y[i]; y[i] = y[p]; y[p] = t;
      for (j = i + 1; j < n; j++) {
        var f = A[j][i] / A[i][i];
        if (f) { for (k = i; k < n; k++) { A[j][k] -= f * A[i][k]; } y[j] -= f * y[i]; }
      }
    }
    for (i = n - 1; i >= 0; i--) { for (k = i + 1; k < n; k++) { y[i] -= A[i][k] * y[k]; } y[i] /= A[i][i]; }
    return y;
  }
  // vessant: 1 nord, -1 sud, 0 la resta
  function deriva(M, alt, vessant) { return Math.min(alt + vessant * M.desnivell_m / 2, M.cap_m) / 1000; }
  // est: [{codi, alt, lat, lon, v (cm)}]. Torna null si no n'hi ha prou
  function ajusta(M, est, minim) {
    var e = est.filter(function (x) { return M.vent.indexOf(x.codi) < 0 && x.alt >= M.z_min && isFinite(x.v); }), n = e.length;
    if (n < (minim || M.min_estacions)) { return null; }
    var P = e.map(function (x) { return { x: x.lon * KM * COS, y: x.lat * KM, d: deriva(M, x.alt, M.vessant[x.codi] || 0) }; });
    var A = [], y = [], i, j;
    for (i = 0; i < n; i++) {
      A.push([]);
      for (j = 0; j < n; j++) { A[i].push(Math.exp(-Math.hypot(P[i].x - P[j].x, P[i].y - P[j].y) / M.abast_km) + (i === j ? M.pepita : 0)); }
      A[i].push(1, P[i].d);
      y.push(Math.sqrt(Math.max(0, e[i].v)));
    }
    A.push(P.map(function () { return 1; }).concat(0, 0), P.map(function (p) { return p.d; }).concat(0, 0)); y.push(0, 0);
    var s = resol(A, y);
    return s && { M: M, P: P, w: s.slice(0, n), a: s[n], b: s[n + 1], n: n };
  }
  function regional(aj, lat, lon) {   // a + S(x, y)
    var x = lon * KM * COS, y = lat * KM, s = aj.a;
    for (var i = 0; i < aj.P.length; i++) { s += aj.w[i] * Math.exp(-Math.hypot(aj.P[i].x - x, aj.P[i].y - y) / aj.M.abast_km); }
    return s;
  }
  function gruix(aj, lat, lon, alt, vessant) { var r = Math.max(0, regional(aj, lat, lon) + aj.b * deriva(aj.M, alt, vessant)); return r * r; }
  var nucli = { ajusta: ajusta, regional: regional, gruix: gruix, deriva: deriva };
  if (typeof module !== 'undefined' && module.exports) { module.exports = nucli; return; }

  // =================== DADES ===================
  // Més gruix, més fosc: de blau molt clar a morat. Els graons són amples perquè l'error és gran
  var CLASSES = [[0, '#d6f1ff'], [10, '#93d3f7'], [25, '#4aa3ea'], [50, '#2563d4'], [100, '#5b2fb8'], [150, '#8a1d9c'], [200, '#c02a86']];
  var NOU_MIN = 5;   // on la imatge no veia neu, el que ha nevat després es pinta a partir de 5 cm (per sota, soroll dels sensors)
  var MESOS = ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'];
  var op, fix = null, capa = null, cv = null, res = null, caixes = [], engegat = false, viu = false, torn = 0;

  function json(u) { return fetch(u).then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); }); }
  function nf(x) { return Math.round(x).toLocaleString('ca-ES'); }
  function mercY(lat) { return Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)); }
  function pixels(u) {
    return new Promise(function (ok, ko) {
      var im = new Image();
      im.onload = function () {
        var c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
        var x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
        ok({ w: c.width, h: c.height, d: x.getImageData(0, 0, c.width, c.height).data });
      };
      im.onerror = ko; im.src = u;
    });
  }
  function respira() { return new Promise(function (ok) { setTimeout(ok, 0); }); }

  // Per a cada píxel de la capa: altitud, vessant, zona i si la imatge hi veia neu. No canvia fins que hi ha una imatge nova
  function prepara() {
    if (fix) { return Promise.resolve(fix); }
    var petit = op.petit, m = op.mapa;
    return Promise.all([json('dades/gruix_model.json'), json('dades/cota/hipsometria.json'),
      pixels('dades/cota/relleu_' + (petit ? 1000 : 2000) + '.webp'), pixels(m.capes.neu + '?v=' + encodeURIComponent(m.data)), json('dades/zones.geojson')]).then(function (r) {
      var H = r[1], rel = r[2], neu = r[3], W = petit ? Math.round(neu.w / 2) : neu.w, h = petit ? Math.round(neu.h / 2) : neu.h, l = m.limits, lr = H.limits;
      var F = { M: r[0], w: W, h: h, alt: new Int16Array(W * h), inf: new Uint8Array(W * h), lat: new Float64Array(h), noms: r[4].features.map(function (f) { return f.properties.nom; }) };
      var y1 = mercY(l[1][0]), y0 = mercY(l[0][0]), r1 = mercY(lr[1][0]), r0 = mercY(lr[0][0]), fila = 0;
      function tros() {
        var fi = Math.min(h, fila + 160);
        for (; fila < fi; fila++) {
          var my = y1 - (fila + 0.5) / h * (y1 - y0);
          F.lat[fila] = (2 * Math.atan(Math.exp(my)) - Math.PI / 2) * 180 / Math.PI;
          var ry = (r1 - my) / (r1 - r0) * rel.h - 0.5, yy = Math.floor(ry), fy = ry - yy, ny = Math.min(neu.h - 1, Math.floor((fila + 0.5) / h * neu.h));
          if (yy < 0 || yy >= rel.h - 1) { continue; }
          for (var x = 0; x < W; x++) {
            var lon = l[0][1] + (x + 0.5) / W * (l[1][1] - l[0][1]), rx = (lon - lr[0][1]) / (lr[1][1] - lr[0][1]) * rel.w - 0.5, xx = Math.floor(rx), fx = rx - xx;
            if (xx < 0 || xx >= rel.w - 1) { continue; }
            var k = ((yy + (fy > 0.5 ? 1 : 0)) * rel.w + xx + (fx > 0.5 ? 1 : 0)) * 4, zona = rel.d[k + 2];
            if (!zona) { continue; }
            var a = (yy * rel.w + xx) * 4, b = a + rel.w * 4, v0 = rel.d[a], v1 = rel.d[a + 4], v2 = rel.d[b], v3 = rel.d[b + 4];
            var v = v0 && v1 && v2 && v3 ? (v0 * (1 - fx) + v1 * fx) * (1 - fy) + (v2 * (1 - fx) + v3 * fx) * fy : rel.d[k];
            var q = (ny * neu.w + Math.min(neu.w - 1, Math.floor((x + 0.5) / W * neu.w))) * 4, est = 0;   // 0 sense neu, 1 neu, 2 clapes, 3 núvol
            if (neu.d[q + 3] > 40) { est = neu.d[q + 2] > neu.d[q] + 40 ? (neu.d[q] < 100 ? 1 : 2) : 3; }
            F.alt[fila * W + x] = H.base + (v - 1) * H.pas;
            F.inf[fila * W + x] = zona | rel.d[k + 1] << 3 | est << 5;
          }
        }
        return fila < h ? respira().then(tros) : (fix = F);
      }
      return tros();
    });
  }

  function estacions() {
    var X = window.XemaMapa, d = op.mapa.data;
    return Promise.all([X.carrega(d, 1000), X.carregaAndorra(d).catch(function () { return []; })]).then(function (r) {
      return r[0].concat(r[1]).filter(function (e) { return !e.senseDades && !e.vell; });
    });
  }

  // =================== CÀLCUL ===================
  function calcula(F, est) {
    var M = F.M, dies = (Date.now() - new Date(op.mapa.data + 'T11:00:00Z').getTime()) / 864e5;
    var ara = ajusta(M, est.map(function (e) { return { codi: e.codi, alt: e.alt, lat: e.lat, lon: e.lon, v: e.gruix }; }));
    if (!ara) { return Promise.reject(new Error('poques')); }
    // Des de la imatge (com «Des de la imatge del…» dels punts, xema-mapa.js): només es compta d'1,5 a 20 dies després.
    // Més enllà la imatge ja no diu on hi ha neu: no es retalla.
    var vella = dies > 20, nova = null;
    if (dies >= 1.5 && !vella) {
      nova = ajusta(M, est.filter(function (e) { return e.dImg != null || e.gruix < 1; }).map(function (e) {
        return { codi: e.codi, alt: e.alt, lat: e.lat, lon: e.lon, v: Math.max(0, e.dImg || 0) };
      }), 8);
    }
    var W = F.w, h = F.h, PAS = 24, l = op.mapa.limits, nx = Math.ceil(W / PAS) + 2;
    var img = cv.getContext('2d').createImageData(W, h), px = new Uint32Array(img.data.buffer), val = new Uint16Array(W * h);
    var color = [];
    for (var c = 0; c <= 400; c++) {
      var k = 0; while (k + 1 < CLASSES.length && c >= CLASSES[k + 1][0]) { k++; }
      var n = parseInt(CLASSES[k][1].slice(1), 16);
      color.push((0xff000000 | (n & 255) << 16 | (n & 0xff00) | n >> 16) >>> 0);
    }
    var suma = new Float64Array(8), pes = new Float64Array(8), y0 = 0;
    function lonDe(x) { return l[0][1] + (x + 0.5) / W * (l[1][1] - l[0][1]); }
    function linia(aj, y) {   // la part que depèn del lloc canvia a poc a poc: es calcula cada 24 píxels i s'interpola
      var v = new Float64Array(nx), lat = F.lat[Math.min(h - 1, y)];
      for (var i = 0; i < nx; i++) { v[i] = regional(aj, lat, lonDe(i * PAS)); }
      return v;
    }
    var dl = M.desnivell_m / 2;
    function tros() {
      for (var b = 0; b < 6 && y0 < h; b++, y0 += PAS) {
        var A0 = linia(ara, y0), A1 = linia(ara, y0 + PAS), N0 = nova && linia(nova, y0), N1 = nova && linia(nova, y0 + PAS);
        for (var y = y0; y < Math.min(h, y0 + PAS); y++) {
          var fy = (y - y0) / PAS, w2 = Math.pow(Math.cos(F.lat[y] * Math.PI / 180), 2);
          for (var x = 0, i = y * W; x < W; x++, i++) {
            var inf = F.inf[i]; if (!inf || F.alt[i] < M.z_min) { continue; }
            var vist = inf >> 5, or = inf >> 3 & 3, gx = x / PAS | 0, fx = x / PAS - gx;
            var d = Math.min(F.alt[i] + (or === 1 ? dl : or === 2 ? -dl : 0), M.cap_m) / 1000, r, g = 0;
            if (vist || vella) {
              r = (A0[gx] * (1 - fx) + A0[gx + 1] * fx) * (1 - fy) + (A1[gx] * (1 - fx) + A1[gx + 1] * fx) * fy + ara.b * d;
              g = r > 0 ? r * r : 0;
              if (vist === 1 || vist === 2) { g = Math.max(1, g); }   // la imatge hi veu neu: com a mínim, una mica
              if (vist === 1) { suma[inf & 7] += g * w2; pes[inf & 7] += w2; }
            } else if (nova) {
              r = (N0[gx] * (1 - fx) + N0[gx + 1] * fx) * (1 - fy) + (N1[gx] * (1 - fx) + N1[gx + 1] * fx) * fy + nova.b * d;
              g = r > 0 ? r * r : 0; if (g < NOU_MIN) { g = 0; }
            }
            if (g >= 1) { g = Math.min(400, Math.round(g)); val[i] = g; px[i] = color[g]; }
          }
        }
      }
      if (y0 < h) { return respira().then(tros); }
      for (var z = 1; z < 8; z++) { suma[0] += suma[z]; pes[0] += pes[z]; }
      return { img: img, val: val, F: F, n: ara.n, vella: vella, t: Math.max.apply(null, est.map(function (e) { return e.t; })),
        mitjana: Array.prototype.map.call(suma, function (s, i) { return pes[i] ? s / pes[i] : null; }) };
    }
    return Promise.resolve().then(tros);
  }

  // =================== DIBUIX ===================
  function rodo(g) { return g < 10 ? 'menys de 10 cm' : 'uns ' + nf(Math.round(g / 5) * 5) + ' cm'; }
  function dia(iso) { var p = iso.split('-'); return Number(p[2]) + ' ' + MESOS[Number(p[1]) - 1]; }
  var BETA = '<a class="beta" href="com-funciona.html#gruix-estimat" title="Estimació amb un error gran, no una mesura. Mira com es calcula.">BETA</a>';
  function htmlLlegenda() {
    var t = '<b>Gruix de neu estimat</b> ' + BETA + '<div class="gx-escala" role="img" aria-label="Escala de colors del gruix, en centímetres">' + CLASSES.map(function (c, i) {
      return '<span><i style="background:' + c[1] + '"></i>' + (i ? c[0] : 1) + '</span>';
    }).join('') + '<span class="gx-u">cm</span></div>';
    if (!res) { return t + '<p><span>Calculant…</span></p>'; }
    var nom = document.getElementById('sel-zona').value, m = res.mitjana[res.F.noms.indexOf(nom) + 1], d = new Date(res.t);
    if (m != null) { t += '<p><b><span>' + (m < 10 ? 'Menys de 10 cm' : 'Uns ' + nf(Math.round(m / 5) * 5) + ' cm') + ' de mitjana</span></b> <span>on la imatge del ' + dia(op.mapa.data) + ' veu neu</span></p>'; }
    t += '<p><span>Error mitjà en un punt: uns ' + nf(res.F.M.proves.final.mae) + ' cm.</span> <span>' + res.n + ' estacions, lectures de les ' +
      d.toLocaleTimeString('ca-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' }) + '.</span> <a href="com-funciona.html#gruix-estimat">Com es calcula</a></p>';
    if (res.vella) { t += '<p><span>L\'última imatge té més de 20 dies: el mapa no està retallat amb el satèl·lit.</span></p>'; }
    return t;
  }
  function pintaLlegenda() { caixes.forEach(function (c) { c.innerHTML = htmlLlegenda(); c.hidden = !engegat; }); }
  function falla() {
    caixes.forEach(function (c) { c.hidden = false; c.innerHTML = '<b>Gruix de neu estimat</b><p><span>Ara no es pot calcular: falten lectures de les estacions.</span> <span>Torna-ho a provar d\'aquí a una estona.</span></p>'; });
  }
  function creaCapa() {
    var L = window.L, mapa = op.leaflet, F = fix;
    cv = document.createElement('canvas'); cv.width = F.w; cv.height = F.h;
    mapa.createPane('gruix').style.zIndex = 410;   // per sobre de la neu, per sota dels contorns de zones i dels punts
    mapa.getPane('gruix').style.pointerEvents = 'none';
    var Llenc = L.ImageOverlay.extend({ _initImage: function () {
      var el = this._image = cv; L.DomUtil.addClass(el, 'leaflet-image-layer');
      if (this._zoomAnimated) { L.DomUtil.addClass(el, 'leaflet-zoom-animated'); }
      el.onselectstart = el.onmousemove = L.Util.falseFn;
    } });
    capa = new Llenc('', op.mapa.limits, { pane: 'gruix', opacity: 0.88, attribution: '<span>Gruix: Meteocat i SMN d\'Andorra</span>' });
  }
  function creaCaixes() {
    if (caixes.length) { return; }
    var L = window.L, dins = L.DomUtil.create('div', 'anom-caixa gx-caixa', op.leaflet.getContainer());
    L.DomEvent.disableClickPropagation(dins);
    // Va sota el mapa perquè no el tapi; al mòbil a pantalla completa, a dins (estil.css .gx-caixa)
    var fora = document.createElement('div'), mi = document.getElementById('mapa-int');
    fora.className = 'anom-caixa anom-fora gx-caixa'; mi = mi.closest('.mapa-caixa') && window.matchMedia('(min-width: 801px)').matches ? mi.closest('.mapa-caixa') : mi;   // a l'ordinador, fora del requadre on flota la fitxa de la zona
    mi.parentNode.insertBefore(fora, mi.nextSibling);
    caixes = [dins, fora];
  }
  function refa() {
    var meu = ++torn;
    return Promise.all([prepara(), estacions()]).then(function (r) {
      if (!engegat || meu !== torn) { return; }
      if (!capa) { creaCapa(); }
      return calcula(r[0], r[1]).then(function (x) {
        if (!engegat || meu !== torn) { return; }
        cv.getContext('2d').putImageData(x.img, 0, 0); x.img = null; res = x;
        if (!op.leaflet.hasLayer(capa)) { capa.addTo(op.leaflet); }
        op.leaflet.getContainer().classList.add('amb-gruix');
        op.amaga();
        pintaLlegenda();
      });
    });
  }
  function engega(o) {
    op = o; engegat = true;
    creaCaixes(); pintaLlegenda();
    if (!viu) {
      viu = true;
      document.getElementById('sel-zona').addEventListener('change', function () { if (engegat && res) { pintaLlegenda(); } });
      if (window.xemaViu) { window.xemaViu(function () { if (engegat) { refa().catch(function () {}); } }); }   // cada 10 min, com els punts
    }
    return refa().catch(function (e) { if (engegat) { if (window.console) { console.warn('gruix', e); } atura(); } throw e; });
  }
  function atura() {
    engegat = false; torn++;
    if (capa && op.leaflet.hasLayer(capa)) { op.leaflet.removeLayer(capa); }
    if (op) { op.leaflet.getContainer().classList.remove('amb-gruix'); }
    caixes.forEach(function (c) { c.hidden = true; });
  }
  // Línia de la fitxa del punt (punt.js): el mateix valor que pinta el mapa i entre quins gruixos cauen 8 de cada 10 casos
  function htmlPunt(o) {
    if (!engegat || !res || !o.zona) { return ''; }
    var F = res.F, l = op.mapa.limits, x = Math.floor((o.lon - l[0][1]) / (l[1][1] - l[0][1]) * F.w);
    var y = Math.floor((mercY(l[1][0]) - mercY(o.lat)) / (mercY(l[1][0]) - mercY(l[0][0])) * F.h);
    if (x < 0 || y < 0 || x >= F.w || y >= F.h || F.alt[y * F.w + x] < F.M.z_min) { return ''; }
    var g = res.val[y * F.w + x];
    if (!g) { return '<b><span>Gruix estimat:</span> <span>sense neu o quasi gens</span></b>'; }
    var m = F.M.marges.filter(function (q) { return g >= q.de && g < q.a; })[0] || F.M.marges[F.M.marges.length - 1];
    var cap = '<b><span>Gruix estimat:</span> <span>' + rodo(g) + '</span></b> ' + BETA + '<br><small>';
    if (!res.vella && !(F.inf[y * F.w + x] >> 5)) { return cap + '<span>És el que hi ha nevat després de la imatge del ' + dia(op.mapa.data) + '</span></small>'; }
    return cap + '<span>En llocs així, 8 de cada 10 vegades n\'hi ha entre ' + nf(m.p10) + ' i ' + nf(m.p90) + ' cm</span></small>';
  }
  arrel.Gruix = { nucli: nucli, engega: engega, atura: atura, falla: falla, htmlPunt: htmlPunt };
})(typeof window !== 'undefined' ? window : this);
