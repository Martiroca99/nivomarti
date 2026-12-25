// Capa de relleu dels mapes «Hores de sol a l'hivern». (El mode 'allaus', pendent ≥ 30° amb neu, ja no es mostra com a capa:
// el terreny de 30° només surt al planificador de rutes, amb l'avís que no és una valoració del perill.)
// Tot al navegador, sense Earth Engine:
//   dades/relleu/p_FILA_COL.webp  pendent (graus - 25, de 0 a 30)    } calculats un sol cop amb scripts/terreny.py
//   dades/relleu/s_FILA_COL.webp  hores de sol el 21 de desembre x 4 } sobre el Copernicus GLO-30 (~30 m)
//   capa de neu de Sentinel-2 (actual.json -> mapa.capes.neu_parts, 20 m, Web Mercator) per saber on hi ha neu
// Ús: Terreny.tessela(tipus, z, x, y, T, neu) -> Promise<ImageData>   (tipus 'allaus' o 'sol'; neu = [{url, limits}])
//     Terreny.capaLeaflet(tipus, neu, opcions) -> L.GridLayer
//     Terreny.llegenda(tipus) -> HTML
(function () {
  'use strict';
  var ZMIN = 10;   // per sota d'aquest zoom no es dibuixa (faria baixar tot el relleu)
  // Classes de pendent habituals als mapes de pendents per a l'esquí de muntanya (p. ex. swisstopo)
  var PEND = [[45, [124, 58, 237]], [40, [220, 38, 38]], [35, [245, 124, 0]], [30, [250, 204, 21]]];
  // Hores de sol: de l'obaga (blau fosc) a la solana (taronja)
  var SOL = [[0, [17, 30, 84]], [1.5, [37, 72, 158]], [3, [79, 129, 196]], [4.5, [164, 196, 214]],
    [6, [244, 222, 140]], [7.5, [246, 170, 60]], [9, [226, 104, 34]]];

  var idx = null, idxP = null, peces = {}, imatges = {};
  function carregaImatge(u) {
    return imatges[u] || (imatges[u] = new Promise(function (ok, ko) {
      var im = new Image(); im.onload = function () { ok(im); }; im.onerror = function () { delete imatges[u]; ko(); }; im.src = u;
    }));
  }
  function canvas(w, h) {
    if (typeof OffscreenCanvas !== 'undefined') { return new OffscreenCanvas(w, h); }
    var c = document.createElement('canvas'); c.width = w; c.height = h; return c;
  }
  function index() {
    return idxP || (idxP = fetch('dades/relleu/index.json').then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); })
      .then(function (j) { idx = j; return j; }, function () { idxP = null; return null; }));
  }
  // pref 'p' (pendent) o 's' (sol): cada capa només baixa el que necessita
  function peca(pref, k) {
    var id = pref + k;
    if (peces[id] !== undefined) { return peces[id]; }
    if (idx.peces.indexOf(k) < 0) { return (peces[id] = Promise.resolve(null)); }
    return (peces[id] = carregaImatge('dades/relleu/' + pref + '_' + k + '.webp').then(function (im) {
      var c = canvas(im.naturalWidth, im.naturalHeight), cx = c.getContext('2d', { willReadFrequently: true });
      cx.drawImage(im, 0, 0);
      var d = cx.getImageData(0, 0, c.width, c.height).data, n = c.width * c.height, v = new Uint8Array(n);
      for (var i = 0; i < n; i++) { v[i] = d[i * 4]; }
      return { w: c.width, v: v };
    }, function () { delete peces[id]; return null; }));
  }
  var mercY = function (lat) { var r = lat * Math.PI / 180; return Math.log(Math.tan(Math.PI / 4 + r / 2)); };

  // Neu de la tessel·la: les peces de 20 m retallades a la mateixa tessel·la (sense suavitzar), classe per píxel
  // 0 = res, 1 = neu, 2 = clapes, 3 = núvol (mateixos colors que la resta de mapes)
  function neuTessela(neu, z, x, y, T) {
    var c = canvas(T, T), cx = c.getContext('2d', { willReadFrequently: true }), n = Math.pow(2, z);
    var lon0 = x / n * 360 - 180, lon1 = (x + 1) / n * 360 - 180;
    var my0 = Math.PI * (1 - 2 * y / n), my1 = Math.PI * (1 - 2 * (y + 1) / n);
    cx.imageSmoothingEnabled = false;
    return Promise.all((neu || []).map(function (p) {
      var l = p.limits, pn = mercY(l[1][0]), ps = mercY(l[0][0]);
      if (l[1][1] <= lon0 || l[0][1] >= lon1 || pn <= my1 || ps >= my0) { return null; }
      return carregaImatge(p.url).then(function (im) { return { im: im, l: l, pn: pn, ps: ps }; }, function () { return null; });
    })).then(function (ims) {
      ims.forEach(function (q) {
        if (!q) { return; }
        var W = q.im.naturalWidth, H = q.im.naturalHeight, l = q.l;
        var sx = (lon0 - l[0][1]) / (l[1][1] - l[0][1]) * W, sx1 = (lon1 - l[0][1]) / (l[1][1] - l[0][1]) * W;
        var sy = (q.pn - my0) / (q.pn - q.ps) * H, sy1 = (q.pn - my1) / (q.pn - q.ps) * H;
        cx.drawImage(q.im, sx, sy, sx1 - sx, sy1 - sy, 0, 0, T, T);
      });
      var d = cx.getImageData(0, 0, T, T).data, out = new Uint8Array(T * T);
      for (var k = 0; k < out.length; k++) {
        var r = d[k * 4], g = d[k * 4 + 1], b = d[k * 4 + 2], a = d[k * 4 + 3];
        if (a < 40) { continue; }
        if (b > r + 40) { out[k] = r < 100 ? 1 : 2; } else if (r > 150 && g > 120 && b < 140) { out[k] = 3; }
      }
      return out;
    });
  }

  function colorSol(h) {
    if (h <= SOL[0][0]) { return SOL[0][1]; }
    for (var i = 1; i < SOL.length; i++) {
      if (h <= SOL[i][0]) {
        var a = SOL[i - 1], b = SOL[i], f = (h - a[0]) / (b[0] - a[0]);
        return [a[1][0] + (b[1][0] - a[1][0]) * f, a[1][1] + (b[1][1] - a[1][1]) * f, a[1][2] + (b[1][2] - a[1][2]) * f];
      }
    }
    return SOL[SOL.length - 1][1];
  }

  function tessela(tipus, z, x, y, T, neu) {
    var buida = function () { return new ImageData(T, T); };
    if (z < ZMIN) { return Promise.resolve(buida()); }
    return index().then(function (ix) {
      if (!ix) { return buida(); }
      var n = Math.pow(2, z), P = ix.peca;
      var lonA = new Float64Array(T), latA = new Float64Array(T);
      for (var i = 0; i < T; i++) { lonA[i] = (x + (i + 0.5) / T) / n * 360 - 180; }
      for (var j = 0; j < T; j++) { var my = Math.PI * (1 - 2 * (y + (j + 0.5) / T) / n); latA[j] = (2 * Math.atan(Math.exp(my)) - Math.PI / 2) * 180 / Math.PI; }
      var gx = function (lo) { return (lo - ix.oest) / ix.pas_lon - 0.5; }, gy = function (la) { return (ix.nord - la) / ix.pas_lat - 0.5; };
      var x0 = Math.floor(gx(lonA[0]) / P), x1 = Math.floor((gx(lonA[T - 1]) + 1) / P);
      var y0 = Math.floor(gy(latA[0]) / P), y1 = Math.floor((gy(latA[T - 1]) + 1) / P);
      if (x1 < 0 || y1 < 0 || x0 * P > ix.ample || y0 * P > ix.alt) { return buida(); }
      var cal = [];
      for (var b = Math.max(0, y0); b <= y1; b++) { for (var a = Math.max(0, x0); a <= x1; a++) { cal.push(b + '_' + a); } }
      var pref = tipus === 'allaus' ? 'p' : 's';
      return Promise.all([Promise.all(cal.map(function (k) { return peca(pref, k); })), tipus === 'allaus' ? neuTessela(neu, z, x, y, T) : null]).then(function (r) {
        var pc = {}; cal.forEach(function (k, i) { pc[k] = r[0][i]; });
        if (!r[0].some(Boolean)) { return buida(); }
        var cls = r[1], img = new ImageData(T, T), d = img.data;
        var val = function (X, Y) {
          var p = pc[Math.floor(Y / P) + '_' + Math.floor(X / P)];
          if (!p || X < 0 || Y < 0 || X >= ix.ample || Y >= ix.alt) { return -1; }   // fora de la graella no hi ha dades: abans hi pintava 9 h de sol
          return p.v[(Y % P) * p.w + (X % P)];
        };
        for (var jj = 0; jj < T; jj++) {
          var Y = gy(latA[jj]), Y0 = Math.floor(Y), fy = Y - Y0;
          for (var ii = 0; ii < T; ii++) {
            var k = jj * T + ii, c = cls ? cls[k] : 0;
            if (cls && c === 0) { continue; }   // allaus: només on hi ha neu o núvol
            var X = gx(lonA[ii]), X0 = Math.floor(X), fx = X - X0;
            var v00 = val(X0, Y0), v10 = val(X0 + 1, Y0), v01 = val(X0, Y0 + 1), v11 = val(X0 + 1, Y0 + 1);
            if (v00 < 0) { continue; }
            var v = (v10 < 0 || v01 < 0 || v11 < 0) ? v00 : v00 * (1 - fx) * (1 - fy) + v10 * fx * (1 - fy) + v01 * (1 - fx) * fy + v11 * fx * fy;
            var o = k * 4;
            if (tipus === 'allaus') {
              var g = v + 25;
              if (g < 30) { continue; }
              if (c === 3) { d[o] = 120; d[o + 1] = 128; d[o + 2] = 140; d[o + 3] = 120; continue; }   // pendent dret sota un núvol
              for (var q = 0; q < PEND.length; q++) {
                if (g >= PEND[q][0]) { var col = PEND[q][1]; d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = c === 1 ? 235 : 150; break; }
              }
            } else {
              var cs = colorSol(v / 4); d[o] = cs[0]; d[o + 1] = cs[1]; d[o + 2] = cs[2]; d[o + 3] = 255;
            }
          }
        }
        return img;
      });
    });
  }

  // Hores de sol en un punt (per al «Toca qualsevol punt»): { sol } o null
  function valor(lat, lon) {
    return index().then(function (ix) {
      if (!ix) { return null; }
      var X = Math.floor((lon - ix.oest) / ix.pas_lon), Y = Math.floor((ix.nord - lat) / ix.pas_lat), P = ix.peca;
      if (X < 0 || Y < 0 || X >= ix.ample || Y >= ix.alt) { return null; }
      return peca('s', Math.floor(Y / P) + '_' + Math.floor(X / P)).then(function (p) {
        if (!p) { return null; }
        return { sol: p.v[(Y % P) * p.w + (X % P)] / 4 };
      });
    });
  }

  function capaLeaflet(tipus, neu, op) {
    var Capa = L.GridLayer.extend({
      createTile: function (co, fet) {
        var r = Math.min(2, window.devicePixelRatio || 1) > 1 ? 2 : 1, T = 256 * r;
        var c = document.createElement('canvas'); c.width = T; c.height = T;
        tessela(tipus, co.z, co.x, co.y, T, neu).then(function (img) { c.getContext('2d').putImageData(img, 0, 0); fet(null, c); },
          function (e) { fet(e, c); });
        return c;
      }
    });
    return new Capa(L.extend({ minZoom: ZMIN, maxNativeZoom: 15, tileSize: 256, className: 'capa-terreny' }, op || {}));
  }

  function llegenda(tipus) {
    var q = function (c, a) { return '<i style="background:rgba(' + c.join(',') + ',' + (a || 1) + ')"></i>'; };
    if (tipus === 'allaus') {
      return '<span>' + q(PEND[3][1]) + '30–35°</span><span>' + q(PEND[2][1]) + '35–40°</span><span>' + q(PEND[1][1]) + '40–45°</span>' +
        '<span>' + q(PEND[0][1]) + 'Més de 45°</span><span>' + q([120, 128, 140], 0.5) + 'Núvol: no se sap</span>';
    }
    return '<span class="terreny-rampa" style="background:linear-gradient(90deg,' + SOL.map(function (s) { return 'rgb(' + s[1].join(',') + ') ' + (s[0] / 9 * 100).toFixed(0) + '%'; }).join(',') +
      ')"></span><span class="terreny-eix"><span>0\u00a0h</span><span>3\u00a0h</span><span>6\u00a0h</span><span>9\u00a0h</span></span>';
  }

  window.Terreny = { tessela: tessela, capaLeaflet: capaLeaflet, llegenda: llegenda, valor: valor, ZMIN: ZMIN };
}());
