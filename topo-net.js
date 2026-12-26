// Mapa topogràfic de l'ICGC per als mapes de «A la muntanya» (tria del lloc, planificador, allaus i simulador), la sortida desada i el full A4.
//   new TopoNet(url, opcions)   com L.tileLayer
(function () {
  'use strict';
  // Topogràfic de l'ICGC sense el verd fosforit dels senders quan el mapa és lluny (rajoles de nivell ≤ 12): embruta la vista
  // general. Els píxels d'aquest verd (#19ff00 i les seves vores) s'omplen amb el color dels veïns. De prop (≥ 13) són carreteres
  // locals, que serveixen per saber fins on s'arriba amb cotxe: no es treuen, es pinten de l'ocre de les altres carreteres (des
  // del desembre del 2026 les rajoles de l'ICGC també les porten en verd). L'ICGC serveix les rajoles amb CORS: es poden llegir.
  var VERD_FINS = 12;
  function treuVerd(cx, w, h) {
    var d = cx.getImageData(0, 0, w, h), p = d.data, n = w * h, m = new Uint8Array(n), llista = [], i, k;
    for (i = 0, k = 0; i < n; i++, k += 4) {
      var g = p[k + 1];
      if (g > 120 && g - p[k] > 55 && g - p[k + 2] > 55) { m[i] = 1; llista.push(i); }
    }
    if (!llista.length) { return; }
    // vora suau de la línia (antialiàs): els veïns encara verdosos també s'omplen
    llista.slice().forEach(function (i) {
      [-1, 1, -w, w].forEach(function (o) {
        var j = i + o, q = j * 4;
        if (j >= 0 && j < n && !m[j] && p[q + 1] - p[q] > 22 && p[q + 1] - p[q + 2] > 22) { m[j] = 1; llista.push(j); }
      });
    });
    for (var pas = 0; pas < 8 && llista.length; pas++) {
      var resta = [], fets = [];
      llista.forEach(function (i) {
        var x = i % w, r = 0, g = 0, b = 0, c = 0;
        for (var dy = -1; dy <= 1; dy++) {
          for (var dx = -1; dx <= 1; dx++) {
            var xx = x + dx, j = i + dy * w + dx;
            if ((dx || dy) && xx >= 0 && xx < w && j >= 0 && j < n && !m[j]) { var q = j * 4; r += p[q]; g += p[q + 1]; b += p[q + 2]; c++; }
          }
        }
        if (c) { fets.push(i, r / c, g / c, b / c); } else { resta.push(i); }
      });
      for (var f = 0; f < fets.length; f += 4) { var q = fets[f] * 4; p[q] = fets[f + 1]; p[q + 1] = fets[f + 2]; p[q + 2] = fets[f + 3]; m[fets[f]] = 0; }
      llista = resta;
    }
    cx.putImageData(d, 0, 0);
  }
  // El color de cada píxel és una barreja del verd i del que hi ha a sota: es treu la part de verd i s'hi posa la mateixa d'ocre,
  // i així les vores suaus de la línia i els textos que la creuen queden iguals
  var VERD = [25, 255, 0], OCRE = [226, 178, 92];
  function tornaOcre(cx, w, h) {
    var d = cx.getImageData(0, 0, w, h), p = d.data, n = w * h, m = new Uint8Array(n), llista = [], i, k;
    function part(q) { return (p[q + 1] - Math.max(p[q], p[q + 2])) / 230; }
    for (i = 0, k = 0; i < n; i++, k += 4) {
      if (p[k + 1] > 120 && p[k + 1] - p[k] > 90 && p[k + 1] - p[k + 2] > 90) { m[i] = 1; llista.push(i); }
    }
    if (!llista.length) { return; }
    for (var v = 0; v < 2; v++) {   // la vora suau: fins a dos píxels al voltant
      llista.slice().forEach(function (i) {
        [-1, 1, -w, w].forEach(function (o) { var j = i + o; if (j >= 0 && j < n && !m[j] && part(j * 4) > 0.1) { m[j] = 1; llista.push(j); } });
      });
    }
    llista.forEach(function (i) {
      var q = i * 4, a = Math.min(1, part(q));
      for (var c = 0; c < 3; c++) { p[q + c] = p[q + c] + a * (OCRE[c] - VERD[c]); }
    });
    cx.putImageData(d, 0, 0);
  }
  // Una sola capa: les rajoles del topogràfic ja són de 512 px i no en calen d'un nivell més (vegeu fonsNitid a comu.js)
  window.TopoNet = L.TileLayer.extend({
    initialize: function (url, op) { L.TileLayer.prototype.initialize.call(this, url, op); if (window.senseRatlles) { window.senseRatlles(this); } },   // comu.js: cap ratlla entre rajoles
    createTile: function (coords, fet) {
      var c = document.createElement('canvas'), im = new Image(), neteja = this._getZoomForUrl() > VERD_FINS ? tornaOcre : treuVerd, url = this.getTileUrl(coords);
      c.className = 'topo-net';
      im.crossOrigin = 'anonymous';
      im.onload = function () {
        c.width = im.naturalWidth; c.height = im.naturalHeight;
        var cx = c.getContext('2d', { willReadFrequently: true });
        cx.drawImage(im, 0, 0);
        try { neteja(cx, c.width, c.height); } catch (e) { /* sense permís de lectura: la rajola queda tal qual */ }
        fet(null, c);
      };
      // Sense xarxa, una rajola desada sense CORS no es pot obrir amb crossOrigin: es torna a demanar com una imatge normal
      im.onerror = function () {
        im.onerror = function (e) { fet(e, c); };
        im.removeAttribute('crossorigin'); im.src = url;
      };
      im.src = url;
      return c;
    }
  });
})();
