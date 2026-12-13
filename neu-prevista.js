// Neu nova prevista a 24, 48 i 72 h (BETA), com a capa del mapa de la portada.
// Tot al navegador, sense Earth Engine:
//   - Open-Meteo (model de millor ajust a cada punt): precipitació i isoterma de 0 °C hora a hora,
//     en una graella de 0,1° (uns 10 km) que cobreix les zones del Pirineu català.
//   - Relleu Copernicus GLO-30 del simulador (dades/cota/relleu_*.webp, EPSG:3857): altitud de cada píxel.
// A cada píxel i a cada hora, la precipitació i la isoterma s'interpolen (bilineal) de la graella i es reparteixen
// amb les MATEIXES regles que la cota prevista de muntanya-seccions.js (cpNeu): pluja per sota de la cota de neu
// (isoterma − 300 m), neu del tot per sobre de la isoterma, barreja entremig; 1 mm = 1 cm de neu.
// Ús: NeuPrevista.activa(mapa, { neu: capaDeNeuSentinel2 })  ·  NeuPrevista.punt(lat, lon, alt) -> html o ''
(function () {
  'use strict';
  var MARGE = 300;                                   // = CP_MARGE (muntanya-seccions.js)
  var G = { lat0: 42.1, lon0: 0.6, files: 9, cols: 20, pas: 0.1 };   // graella Open-Meteo (cobreix hipsometria.limits)
  var HORES = [24, 48, 72];
  // Escala de color (cm): mateix blau que la taula de cota prevista, cap al violeta per a les nevades grosses
  var ESCALA = [[1, [198, 222, 255]], [5, [140, 186, 255]], [10, [72, 140, 240]], [20, [31, 95, 209]], [30, [76, 60, 196]], [50, [134, 46, 196]]];
  var S = { mapa: null, neu: null, capa: null, panel: null, boto: null, hores: 72, actiu: false, dades: null, carregant: null, consulta: null };
  var R = null;   // relleu: w, h, alt (Int16), zon (Uint8), limits
  var ZONES = null;

  function json(u) { return fetch(u).then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); }); }
  function nf(x) { return Number(x).toLocaleString('ca-ES', { maximumFractionDigits: 0 }); }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function mercY(lat) { var r = lat * Math.PI / 180; return Math.log(Math.tan(Math.PI / 4 + r / 2)); }
  function latDeMerc(y) { return (2 * Math.atan(Math.exp(y)) - Math.PI / 2) * 180 / Math.PI; }
  function carregaImatge(u) {
    return new Promise(function (ok, ko) { var im = new Image(); im.onload = function () { ok(im); }; im.onerror = ko; im.src = u; });
  }

  // Capa de Leaflet que mostra un <canvas> com si fos una imatge (com al simulador)
  var CapaCanvas = window.L && L.ImageOverlay.extend({
    _initImage: function () {
      var el = this._image = this.options.canvas;
      L.DomUtil.addClass(el, 'leaflet-image-layer');
      if (this._zoomAnimated) { L.DomUtil.addClass(el, 'leaflet-zoom-animated'); }
      if (this.options.className) { L.DomUtil.addClass(el, this.options.className); }
      el.onselectstart = L.Util.falseFn;
      el.onmousemove = L.Util.falseFn;
    }
  });

  // ---------------- Dades ----------------
  function carregaRelleu() {
    var ample = Math.min(window.innerWidth, screen.width || 9999) >= 700 ? '2000' : '1000';
    return json('dades/cota/hipsometria.json').then(function (H) {
      return Promise.all([carregaImatge(H.mapes[ample]), json('dades/zones.geojson').catch(function () { return null; })]).then(function (r) {
        var im = r[0], w = im.naturalWidth, h = im.naturalHeight;
        var c = document.createElement('canvas'); c.width = w; c.height = h;
        var x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
        var d = x.getImageData(0, 0, w, h).data, n = w * h;
        var alt = new Int16Array(n), zon = new Uint8Array(n);
        for (var i = 0, j = 0; i < n; i++, j += 4) { alt[i] = d[j] ? H.base + (d[j] - 1) * H.pas : -1; zon[i] = d[j + 2]; }
        ZONES = r[1] ? r[1].features.map(function (f) { return f.properties.nom; }) : [];
        R = { w: w, h: h, alt: alt, zon: zon, limits: H.limits };
      });
    });
  }

  function carregaPrevisio() {
    var lat = [], lon = [];
    for (var f = 0; f < G.files; f++) { for (var c = 0; c < G.cols; c++) { lat.push((G.lat0 + f * G.pas).toFixed(2)); lon.push((G.lon0 + c * G.pas).toFixed(2)); } }
    var u = 'https://api.open-meteo.com/v1/forecast?latitude=' + lat.join(',') + '&longitude=' + lon.join(',') +
      '&hourly=precipitation,freezing_level_height&timeformat=unixtime&timezone=Europe%2FMadrid&forecast_days=4';
    return json(u).then(function (r) {
      var llista = Array.isArray(r) ? r : [r], t = llista[0].hourly.time, ara = Date.now() / 1000;
      var i0 = 0; while (i0 < t.length && t[i0] <= ara) { i0++; }   // la precipitació d'una hora és la de l'hora anterior
      var nh = Math.min(72, t.length - i0), np = llista.length;
      var P = new Float32Array(np * nh), I = new Float32Array(np * nh);
      llista.forEach(function (o, k) {
        for (var h = 0; h < nh; h++) {
          var p = o.hourly.precipitation[i0 + h], z = o.hourly.freezing_level_height[i0 + h];
          P[k * nh + h] = p > 0 ? p : 0;
          I[k * nh + h] = z == null ? NaN : z;
        }
      });
      S.consulta = new Date();
      S.dades = { P: P, I: I, nh: nh, t0: t[i0] };
    });
  }

  // Precipitació i isoterma interpolades a (lat, lon) per a l'hora h; neu (cm) a l'altitud alt
  function pesos(lat, lon) {
    var gx = (lon - G.lon0) / G.pas, gy = (lat - G.lat0) / G.pas;
    var x0 = Math.max(0, Math.min(G.cols - 2, Math.floor(gx))), y0 = Math.max(0, Math.min(G.files - 2, Math.floor(gy)));
    var fx = Math.max(0, Math.min(1, gx - x0)), fy = Math.max(0, Math.min(1, gy - y0));
    var k = y0 * G.cols + x0;
    return { k: [k, k + 1, k + G.cols, k + G.cols + 1], w: [(1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy] };
  }
  function neuHora(D, p, h, alt) {
    var pr = 0, iso = 0, wi = 0;
    for (var q = 0; q < 4; q++) {
      var j = p.k[q] * D.nh + h;
      pr += p.w[q] * D.P[j];
      var z = D.I[j]; if (z === z) { iso += p.w[q] * z; wi += p.w[q]; }
    }
    if (pr <= 0 || wi === 0) { return 0; }
    iso /= wi;
    var f = (alt - (iso - MARGE)) / MARGE;
    return pr * (f < 0 ? 0 : f > 1 ? 1 : f);
  }

  function neuIso(I, js, ws, hh) {
    var iso = 0, wi = 0;
    for (var q = 0; q < 4; q++) { var z = I[js[q] + hh]; if (z === z) { iso += ws[q] * z; wi += ws[q]; } }
    return wi ? iso / wi : NaN;
  }
  // Neu acumulada a cada píxel per a 24, 48 i 72 h (dècimes de cm). Només es recorren les hores amb precipitació
  // a alguna de les quatre cantonades de la cel·la de la graella.
  function calcula() {
    var D = S.dades, w = R.w, h = R.h, nh = D.nh, n = w * h;
    var out = HORES.map(function () { return new Uint16Array(n); });
    var humides = {};
    function horesCel(k) {
      if (humides[k]) { return humides[k]; }
      var l = [], ks = [k, k + 1, k + G.cols, k + G.cols + 1];
      for (var hh = 0; hh < nh; hh++) { for (var q = 0; q < 4; q++) { if (D.P[ks[q] * nh + hh] > 0) { l.push(hh); break; } } }
      return (humides[k] = l);
    }
    var L0 = R.limits, yN = mercY(L0[1][0]), yS = mercY(L0[0][0]), lonW = L0[0][1], lonE = L0[1][1];
    var P = D.P, I = D.I, NB = HORES.length, maxZ = {};
    // Pesos de la interpolació per columnes i per files (la graella és regular en lat/lon)
    var cx0 = new Int32Array(w), cfx = new Float32Array(w), ry0 = new Int32Array(h), rfy = new Float32Array(h);
    for (var px = 0; px < w; px++) {
      var gx = (lonW + (px + 0.5) / w * (lonE - lonW) - G.lon0) / G.pas, x0 = Math.max(0, Math.min(G.cols - 2, Math.floor(gx)));
      cx0[px] = x0; cfx[px] = Math.max(0, Math.min(1, gx - x0));
    }
    for (var py = 0; py < h; py++) {
      var gy = (latDeMerc(yN - (py + 0.5) / h * (yN - yS)) - G.lat0) / G.pas, y0 = Math.max(0, Math.min(G.files - 2, Math.floor(gy)));
      ry0[py] = y0; rfy[py] = Math.max(0, Math.min(1, gy - y0));
    }
    for (py = 0; py < h; py++) {
      var fy = rfy[py], fila = ry0[py] * G.cols;
      for (px = 0; px < w; px++) {
        var i = py * w + px, alt = R.alt[i];
        if (alt < 0) { continue; }
        var fx = cfx[px], k = fila + cx0[px], hs = horesCel(k);
        var w0 = (1 - fx) * (1 - fy), w1 = fx * (1 - fy), w2 = (1 - fx) * fy, w3 = fx * fy;
        var j0 = k * nh, j1 = (k + 1) * nh, j2 = (k + G.cols) * nh, j3 = (k + G.cols + 1) * nh;
        var acc = 0, bq = 0;
        for (var m = 0; m < hs.length; m++) {
          var hh = hs[m];
          while (bq < NB && hh >= HORES[bq]) { out[bq][i] = Math.min(65535, Math.round(acc * 10)); bq++; }
          var pr = w0 * P[j0 + hh] + w1 * P[j1 + hh] + w2 * P[j2 + hh] + w3 * P[j3 + hh];
          if (pr <= 0) { continue; }
          var a0 = I[j0 + hh], a1 = I[j1 + hh], a2 = I[j2 + hh], a3 = I[j3 + hh], iso;
          if (a0 === a0 && a1 === a1 && a2 === a2 && a3 === a3) { iso = w0 * a0 + w1 * a1 + w2 * a2 + w3 * a3; }
          else { iso = neuIso(I, [j0, j1, j2, j3], [w0, w1, w2, w3], hh); if (iso !== iso) { continue; } }
          var f = (alt - (iso - MARGE)) / MARGE;
          acc += pr * (f < 0 ? 0 : f > 1 ? 1 : f);
        }
        for (; bq < NB; bq++) { out[bq][i] = Math.min(65535, Math.round(acc * 10)); }
        var z = R.zon[i];
        if (z) { for (var q = 0; q < NB; q++) { var v = out[q][i], mq = maxZ[q] || (maxZ[q] = {}); if (!(mq[z] >= v)) { mq[z] = v; } } }
      }
    }
    S.res = out; S.maxZ = maxZ;
  }

  function color(cm) {
    if (cm < ESCALA[0][0]) { return null; }
    for (var k = 1; k < ESCALA.length; k++) {
      if (cm < ESCALA[k][0]) {
        var a = ESCALA[k - 1], b = ESCALA[k], t = (cm - a[0]) / (b[0] - a[0]);
        return [0, 1, 2].map(function (c) { return Math.round(a[1][c] + t * (b[1][c] - a[1][c])); });
      }
    }
    return ESCALA[ESCALA.length - 1][1];
  }

  function pinta() {
    var q = HORES.indexOf(S.hores), v = S.res[q], img = S.ctx.createImageData(R.w, R.h), d = img.data;
    var lut = [];
    for (var i = 0; i < v.length; i++) {
      var x = v[i]; if (x < 10) { continue; }
      var cm = Math.min(600, Math.round(x / 10));
      var col = lut[cm] || (lut[cm] = color(cm));
      var j = i * 4; d[j] = col[0]; d[j + 1] = col[1]; d[j + 2] = col[2];
      d[j + 3] = cm < 5 ? 140 + cm * 12 : 205;   // la neu escassa, més transparent
    }
    S.ctx.putImageData(img, 0, 0);
    resum();
  }

  // ---------------- Panell ----------------
  function quan(h) {
    var d = new Date((S.dades.t0 + (h - 1) * 3600) * 1000);
    return d.toLocaleDateString('ca-ES', { weekday: 'long', day: 'numeric' }) + ', ' + d.getHours() + ' h';
  }
  function resum() {
    var el = S.panel.querySelector('.np-resum'), q = HORES.indexOf(S.hores), mz = S.maxZ[q] || {}, mill = null;
    Object.keys(mz).forEach(function (z) { if (!mill || mz[z] > mz[mill]) { mill = z; } });
    var fins = '<span class="np-fins"><span>Fins a</span> ' + esc(quan(Math.min(S.hores, S.dades.nh))) + '</span>';
    if (!mill || mz[mill] < 10) {
      el.innerHTML = fins + '<span class="np-res">No es preveu neu nova.</span>';
    } else {
      el.innerHTML = fins + '<span class="np-res"><span>Més neu prevista a</span> <b>' + esc(ZONES[mill - 1] || '') + '</b> <span>(fins a ' + nf(mz[mill] / 10) + ' cm)</span></span>';
    }
  }

  // Panell: dins del mapa a pantalla ampla; al mòbil, just a sota del mapa perquè no el tapi
  function estret() { return window.matchMedia('(max-width: 700px)').matches || document.documentElement.classList.contains('app-mobil'); }   // també el mòbil apaïsat (app): el mapa és massa baix
  function creaPanel() {
    var C = L.Control.extend({ options: { position: 'topright' }, onAdd: function () { return S.panel; } });
    S.ctrl = new C();
    var d = S.panel = L.DomUtil.create('div', 'np-panel');
    (function () {
      d.innerHTML = '<div class="np-cap"><b>Neu nova prevista</b> <a class="beta" href="com-funciona.html#estat-validacio" title="Estimació encara no validada. Mira l\'estat de validació de cada dada.">BETA</a></div>' +
        '<div class="np-hores" role="group" aria-label="Hores de previsió">' + HORES.map(function (h) {
          return '<button type="button" data-h="' + h + '"' + (h === S.hores ? ' class="actiu" aria-pressed="true"' : ' aria-pressed="false"') + '>' + h + ' h</button>';
        }).join('') + '</div>' +
        '<div class="np-escala"><i></i><div>' + ESCALA.map(function (e, k) { return '<span>' + e[0] + (k === ESCALA.length - 1 ? '+' : '') + '</span>'; }).join('') + '<span>cm</span></div></div>' +
        '<p class="np-resum"><span class="carregant">Carregant la previsió…</span></p>' +
        '<a class="np-com" href="#np-peu">Com es calcula ↓</a>';
      L.DomEvent.disableClickPropagation(d);
      L.DomEvent.disableScrollPropagation(d);
      d.querySelector('.np-hores').addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('button'); if (!b) { return; }
        S.hores = Number(b.getAttribute('data-h'));
        [].forEach.call(this.querySelectorAll('button'), function (x) { var a = x === b; x.classList.toggle('actiu', a); x.setAttribute('aria-pressed', a); });
        if (S.res) { pinta(); }
      });
      d.querySelector('.np-com').addEventListener('click', function (e) {
        var p = document.getElementById('np-peu'); if (!p) { return; }
        e.preventDefault(); p.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    })();
  }
  function posaPanel() {
    if (estret()) {
      var caixa = S.mapa.getContainer().closest('.mapa-caixa') || S.mapa.getContainer();
      caixa.parentNode.insertBefore(S.panel, caixa.nextSibling);
      S.panel.classList.add('np-fora');
    } else {
      S.panel.classList.remove('np-fora');
      S.ctrl.addTo(S.mapa);
    }
  }
  function treuPanel() {
    if (S.ctrl._map) { S.mapa.removeControl(S.ctrl); }
    if (S.panel.parentNode) { S.panel.parentNode.removeChild(S.panel); }
  }

  function engega() {
    S.actiu = true;
    S.boto.classList.add('actiu'); S.boto.setAttribute('aria-pressed', 'true');
    if (S.neu && S.mapa.hasLayer(S.neu)) { S.mapa.removeLayer(S.neu); S.treta = true; }
    posaPanel();
    var peu = document.getElementById('np-peu'); if (peu) { peu.hidden = false; }
    var fig = document.getElementById('mapa-neu'); if (fig) { fig.classList.add('amb-prevista'); }
    if (S.capa) { S.capa.addTo(S.mapa); pinta(); return; }
    if (!S.carregant) {
      S.carregant = Promise.all([R ? null : carregaRelleu(), carregaPrevisio()]).then(function () {
        var cv = document.createElement('canvas'); cv.width = R.w; cv.height = R.h;
        S.ctx = cv.getContext('2d');
        // Calcula en el pròxim fotograma perquè el «Carregant…» es vegi
        return new Promise(function (ok) { setTimeout(function () { calcula(); ok(cv); }, 30); });
      }).then(function (cv) {
        S.capa = new CapaCanvas('', R.limits, { canvas: cv, className: 'np-capa', interactive: false, attribution: '<a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> · Copernicus DEM' });
        if (S.actiu) { S.capa.addTo(S.mapa); S.capa.bringToBack(); pinta(); }
      }).catch(function (e) {
        if (window.console) { console.warn('neu prevista', e); }
        S.carregant = null;
        if (S.panel) { S.panel.querySelector('.np-resum').innerHTML = '<span class="carregant">No s\'ha pogut carregar la previsió.</span>'; }
      });
    }
  }
  function para() {
    S.actiu = false;
    S.boto.classList.remove('actiu'); S.boto.setAttribute('aria-pressed', 'false');
    if (S.capa) { S.mapa.removeLayer(S.capa); }
    treuPanel();
    if (S.treta && S.neu) { S.neu.addTo(S.mapa); S.treta = false; }
    var peu = document.getElementById('np-peu'); if (peu) { peu.hidden = true; }
    var fig = document.getElementById('mapa-neu'); if (fig) { fig.classList.remove('amb-prevista'); }
  }

  function activa(mapa, op) {
    if (!window.L) { return; }
    S.mapa = mapa; S.neu = op && op.neu;
    creaPanel();
    var B = L.Control.extend({ options: { position: 'topright' }, onAdd: function () {
      var b = S.boto = L.DomUtil.create('button', 'eina-mapa eina-prev');
      b.type = 'button';
      b.setAttribute('aria-pressed', 'false');
      // Sense aria-label: el nom accessible és el text visible («Previsió»), i el title en dona el detall
      b.innerHTML = '<span class="eina-ic" aria-hidden="true">❄</span><span class="eina-nom">Previsió</span>';
      b.title = 'Neu nova que pot caure les pròximes 24, 48 o 72 hores (previsió)';
      L.DomEvent.disableClickPropagation(b);
      L.DomEvent.on(b, 'click', function () { if (S.actiu) { para(); } else { engega(); } });
      return b;
    } });
    new B().addTo(mapa);
    if (/[#&]prevista\b/.test(location.hash)) { engega(); }
  }

  // Per a la fitxa d'un punt (punt.js): neu nova prevista a l'altitud real del punt (relleu de 30 m)
  function punt(lat, lon, alt) {
    if (!S.actiu || !S.dades || alt == null) { return ''; }
    var D = S.dades, p = pesos(lat, lon), acc = 0, n = Math.min(S.hores, D.nh);
    for (var h = 0; h < n; h++) { acc += neuHora(D, p, h, alt); }
    return acc >= 1
      ? '<span class="punt-prev">❄ <span>Neu nova prevista en ' + S.hores + ' h:</span> <b>' + nf(acc) + ' cm</b> <a class="beta" href="com-funciona.html#estat-validacio">BETA</a></span>'
      : '<span class="punt-prev"><span>Sense neu nova prevista en ' + S.hores + ' h</span> <a class="beta" href="com-funciona.html#estat-validacio">BETA</a></span>';
  }

  window.NeuPrevista = { activa: activa, punt: punt, _S: S };
})();
