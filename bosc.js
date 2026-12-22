// Bosc dens al mapa de la portada: on la capçada dels arbres sovint tapa la neu del terra al satèl·lit.
// Apagada per defecte. No canvia cap xifra: només diu on «sense neu» és menys segur.
//   dades/bosc/index.json + b_FILA_COL.png  recobriment arbori >= 60 % (ICGC i CREAF), scripts/bosc.py
// El ratllat es dibuixa a la mida de la pantalla (no és a la imatge), per això és nítid a qualsevol zoom.
// Ús: Bosc.capa({ pane: 'bosc', clar: fn -> true si el fons és fosc }) -> L.GridLayer
(function () {
  'use strict';
  // Píxels CSS entre ratlles (256 n'és múltiple, així les tessel·les encaixen); de lluny, més juntes, perquè les taques són petites
  function pasRatlla(z) { return z < 10 ? 4 : 8; }
  var idxP = null, imatges = {};
  function index() {
    return idxP || (idxP = fetch('dades/bosc/index.json').then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); })
      .catch(function (e) { idxP = null; throw e; }));
  }
  function imatge(u) {
    return imatges[u] || (imatges[u] = new Promise(function (ok, ko) {
      var im = new Image(); im.onload = function () { ok(im); }; im.onerror = function (e) { delete imatges[u]; ko(e); }; im.src = u;
    }));
  }
  function mercY(lat) { var r = lat * Math.PI / 180; return Math.log(Math.tan(Math.PI / 4 + r / 2)); }

  function dibuixa(c, co, r, color) {
    var T = c.width, cx = c.getContext('2d'), n = Math.pow(2, co.z);
    var lon0 = co.x / n * 360 - 180, lon1 = (co.x + 1) / n * 360 - 180;
    var y0 = Math.PI * (1 - 2 * co.y / n), y1 = Math.PI * (1 - 2 * (co.y + 1) / n);
    return index().then(function (ix) {
      return Promise.all(ix.peces.map(function (p) {
        var l = p.limits, pn = mercY(l[1][0]), ps = mercY(l[0][0]);
        if (l[1][1] <= lon0 || l[0][1] >= lon1 || pn <= y1 || ps >= y0) { return null; }
        return imatge(p.fitxer + '?v=' + ix.versio).then(function (im) {
          var x = (l[0][1] - lon0) / (lon1 - lon0) * T, w = (l[1][1] - l[0][1]) / (lon1 - lon0) * T;
          var y = (y0 - pn) / (y0 - y1) * T, h = (pn - ps) / (y0 - y1) * T;
          cx.drawImage(im, x, y, w, h);
        });
      }));
    }).then(function (q) {
      if (!q.some(function (v) { return v !== null; })) { return; }
      // El ratllat només on hi ha bosc, amb un vel molt fi a sota perquè les taques petites també es vegin
      var t = document.createElement('canvas'); t.width = t.height = T;
      var tx = t.getContext('2d'), pas = pasRatlla(co.z) * r;
      tx.fillStyle = color.vel; tx.fillRect(0, 0, T, T);
      tx.strokeStyle = color.ratlla; tx.lineWidth = (co.z < 10 ? 1 : 1.5) * r; tx.beginPath();
      for (var k = -T; k <= T; k += pas) { tx.moveTo(k - pas, T + pas); tx.lineTo(k + T + pas, -pas); }
      tx.stroke();
      cx.globalCompositeOperation = 'source-in'; cx.drawImage(t, 0, 0);
    });
  }

  function capa(op) {
    var Capa = L.GridLayer.extend({
      createTile: function (co, fet) {
        var r = Math.min(2, window.devicePixelRatio || 1) > 1 ? 2 : 1, c = document.createElement('canvas');
        c.width = c.height = 256 * r;
        var clar = op.clar && op.clar();
        dibuixa(c, co, r, clar ? { vel: 'rgba(214,240,190,.16)', ratlla: 'rgba(214,240,190,.8)' } : { vel: 'rgba(22,101,52,.14)', ratlla: 'rgba(22,101,52,.75)' })
          .then(function () { fet(null, c); }, function (e) { fet(e, c); });
        return c;
      }
    });
    return new Capa(L.extend({ tileSize: 256, maxNativeZoom: 15, className: 'capa-bosc',
      attribution: '<span>Bosc: ICGC i CREAF (CC BY 4.0)</span>' }, op));
  }
  window.Bosc = { capa: capa };
}());
