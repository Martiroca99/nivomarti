// Mapa topogràfic de l'ICGC per als mapes de «A la muntanya» (tria del lloc, planificador, allaus i simulador).
//   new TopoNet(url, opcions)   com L.tileLayer
(function () {
  'use strict';
  // Topogràfic de l'ICGC sense el verd fosforit dels senders quan el mapa és lluny (rajoles de nivell ≤ 12): embruta la vista
  // general. Els píxels d'aquest verd (#19ff00 i les seves vores) s'omplen amb el color dels veïns. De prop (≥ 13) les rajoles
  // de l'ICGC ja no el porten i es fan servir tal qual. L'ICGC serveix les rajoles amb CORS, així que es poden llegir al canvas.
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
  // Una sola capa: les rajoles del topogràfic ja són de 512 px i no en calen d'un nivell més (vegeu fonsNitid a comu.js)
  window.TopoNet = L.TileLayer.extend({
    initialize: function (url, op) { L.TileLayer.prototype.initialize.call(this, url, op); if (window.senseRatlles) { window.senseRatlles(this); } },   // comu.js: cap ratlla entre rajoles
    createTile: function (coords, fet) {
      if (this._getZoomForUrl() > VERD_FINS || !window.HTMLCanvasElement) {
        return L.TileLayer.prototype.createTile.call(this, coords, fet);
      }
      var c = document.createElement('canvas'), im = new Image();
      c.className = 'topo-net';
      im.crossOrigin = 'anonymous';
      im.onload = function () {
        c.width = im.naturalWidth; c.height = im.naturalHeight;
        var cx = c.getContext('2d', { willReadFrequently: true });
        cx.drawImage(im, 0, 0);
        try { treuVerd(cx, c.width, c.height); } catch (e) { /* sense permís de lectura: la rajola queda tal qual */ }
        fet(null, c);
      };
      im.onerror = function (e) { fet(e, c); };
      im.src = this.getTileUrl(coords);
      return c;
    }
  });
})();
