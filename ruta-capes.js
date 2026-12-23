/* Capes superposables del planificador (ruta.js): «per on va la gent» amb fonts obertes i legals.
 * window.RutaCapes.afegeix(mapa, controlCapes[, opcions]) afegeix al control de capes de Leaflet:
 *  - Traces GPS d'OpenStreetMap: traces públiques pujades a openstreetmap.org (densitat de pas real).
 *  - Senders senyalitzats (Waymarked Trails): rutes GR/PR/SL i altres de senderisme d'OSM.
 *  - Pistes i itineraris d'esquí (OpenSnowMap): pistes i rutes piste:type=skitour d'OSM.
 *  - Camins (OSM): les teselles pròpies dades/camins/ pintades al client (zoom ≥ 13), color per sac_scale.
 * Totes són opcionals i no baixen res fins que l'usuari les activa (L.tileLayer no demana teselles
 * fora del mapa). L'estat (quines estan actives) es recorda a localStorage.
 * Llicències, URL i polítiques d'ús verificades: vegeu la capçalera de cada capa més avall.
 * Strava (heatmap/API) NO: els seus termes no permeten mostrar-lo en una web pública.
 */
(function () {
  'use strict';
  var CLAU = 'ruta-capes-v1';
  var OSM = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">col·laboradors d\'OpenStreetMap</a>';
  var BYSA3 = '<a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noopener">CC BY-SA</a>';

  // Graella de les teselles de camins = la del relleu (dades/relleu/index.json; format a scripts/camins_ruta.py)
  var GRAELLA = { oest: 0.63, nord: 42.87, pas: 1 / 3600, peca: 512 };

  function llegeixEstat() { try { return JSON.parse(localStorage.getItem(CLAU)) || {}; } catch (e) { return {}; } }
  function desaEstat(e) { try { localStorage.setItem(CLAU, JSON.stringify(e)); } catch (x) { /* sense espai: no passa res */ } }

  // Estils: les capes externes una mica transparents sobre el topogràfic; en fosc, una mica més apagades
  // Mode fosc (triat al web o el de l'aparell): llegenda fosca i un contorn clar als camins, perquè el lila i el marró es
  // vegin sobre el mapa fosc sense canviar-ne els colors
  function fosc(arrel) {
    return arrel + ' .capes-llegenda{background:rgba(18,32,54,.92);color:#e5edf7}' +
      arrel + ' .capa-camins canvas{filter:drop-shadow(0 0 .7px rgba(255,255,255,.85))}' +
      arrel + ' .capes-llegenda i{filter:drop-shadow(0 0 .7px #fff) drop-shadow(0 0 .7px #fff)}';
  }
  function estil() {
    if (document.getElementById('ruta-capes-estil')) { return; }
    var s = document.createElement('style');
    s.id = 'ruta-capes-estil';
    s.textContent =
      ':root[data-tema="fosc"] .leaflet-container .capa-ext{filter:brightness(.88) saturate(1.1)}' +
      ':root[data-tema="fosc"] .leaflet-container .capa-traces{filter:brightness(1.25) saturate(1.2)}' +
      '.capes-llegenda{background:rgba(255,255,255,.9);color:#1f2937;padding:4px 7px;border-radius:6px;font:12px/1.35 system-ui,sans-serif;box-shadow:0 1px 4px rgba(0,0,0,.25);max-width:190px}' +
      '.capes-llegenda i{display:inline-block;width:22px;height:0;vertical-align:middle;margin-right:5px;border-top-width:3px;border-top-style:solid}' +
      '.capes-llegenda .z{opacity:.75;font-size:11px}' +
      fosc(':root[data-tema="fosc"]') + '@media (prefers-color-scheme:dark){' + fosc(':root:not([data-tema="clar"])') + '}';
    document.head.appendChild(s);
  }

  // ---------- Capes de teselles externes ----------
  function capesExternes() {
    return [
      {
        id: 'traces', nom: 'Traces GPS d\'OpenStreetMap',
        capa: L.tileLayer('https://gps.tile.openstreetmap.org/lines/{z}/{x}/{y}.png', {
          maxZoom: 20, maxNativeZoom: 20, opacity: 0.85, className: 'capa-ext capa-traces',
          attribution: 'Traces GPS: ' + OSM
        })
      },
      {
        id: 'senders', nom: 'Senders senyalitzats (Waymarked Trails)',
        capa: L.tileLayer('https://tile.waymarkedtrails.org/hiking/{z}/{x}/{y}.png', {
          maxZoom: 20, maxNativeZoom: 18, opacity: 0.8, className: 'capa-ext',
          attribution: 'Senders: ' + OSM + ' (ODbL) | <a href="https://hiking.waymarkedtrails.org" target="_blank" rel="noopener">waymarkedtrails.org</a> (' + BYSA3 + ')'
        })
      },
      {
        id: 'esqui', nom: 'Pistes i itineraris d\'esquí (OpenSnowMap)',
        capa: L.tileLayer('https://tiles.opensnowmap.org/pistes/{z}/{x}/{y}.png', {
          minZoom: 9, maxZoom: 20, maxNativeZoom: 18, opacity: 0.9, className: 'capa-ext',
          attribution: 'Pistes: dades ' + OSM + ' (ODbL), <a href="https://www.opensnowmap.org" target="_blank" rel="noopener">www.opensnowmap.org</a> (<a href="https://creativecommons.org/licenses/by-sa/2.0/" target="_blank" rel="noopener">CC BY-SA</a>)'
        })
      }
    ];
  }

  // ---------- Capa pròpia: camins d'OSM pintats al client ----------
  // Colors per sac_scale segons la «SAC-Berg- und Alpinwanderskala» (SAC, 5-9-2012): T1 groc,
  // T2–T3 blanc-vermell-blanc, T4–T5 blanc-blau-blanc, T6 normalment sense marcar (blau puntejat).
  // Equivalència sac_scale ↔ T1–T6: wiki d'OSM, Key:sac_scale.
  var SAC = {
    1: { c: '#e8b400', v: null },            // hiking = T1 (groc)
    2: { c: '#d7191c', v: '#ffffff' },       // mountain_hiking = T2 (blanc-vermell-blanc)
    3: { c: '#d7191c', v: '#ffffff' },       // demanding_mountain_hiking = T3
    4: { c: '#1f5fbf', v: '#ffffff' },       // alpine_hiking = T4 (blanc-blau-blanc)
    5: { c: '#1f5fbf', v: '#ffffff' },       // demanding_alpine_hiking = T5
    6: { c: '#1f5fbf', v: '#ffffff', d: [2, 4] } // difficult_alpine_hiking = T6 (sovint sense marcar)
  };
  function estilVia(cls, sac, z) {
    var g = z >= 16 ? 1.5 : z >= 15 ? 1.25 : 1;
    if (cls === 9) { return null; }                                                     // carreteres: ja hi són al topogràfic
    if (cls === 8) { return z >= 14 ? { c: '#8a8a8a', w: 1.2 * g, a: 0.7 } : null; }
    if (cls === 6) { return { c: '#7b2cbf', v: '#ffffff', w: 2.4 * g, d: [7, 4] }; }      // itinerari d'esquí de muntanya
    if (cls === 7) { return { c: '#2b8cbe', w: 1.6 * g, d: [4, 3] }; }                   // pista nòrdica/raquetes/trineu
    var s = SAC[sac];
    if (s) { return { c: s.c, v: s.v, w: 2.2 * g, d: s.d }; }
    if (cls === 3 || cls === 4) { return { c: '#8b5a2b', w: 1.6 * g, d: [6, 3] }; }     // pista forestal
    return { c: '#5b4636', w: 1.4 * g, d: [3, 3] };                                    // corriol sense sac_scale
  }

  function capaCamins(base) {
    var cache = {}, ordre = [], MAX = 48, index = null;
    function idx() {
      if (!index) {
        index = fetch(base + 'dades/camins/index.json').then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); })
          .then(function (j) { var s = {}; (j.peces || []).forEach(function (k) { s[k] = 1; }); return s; })
          .catch(function () { index = null; return {}; });
      }
      return index;
    }
    function peca(k) {
      if (cache[k]) { return cache[k]; }
      var p = fetch(base + 'dades/camins/c_' + k + '.json').then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); })
        .then(descodifica).catch(function () { delete cache[k]; return []; });
      cache[k] = p; ordre.push(k);
      if (ordre.length > MAX) { delete cache[ordre.shift()]; }
      return p;
    }
    // [id, cls, sac, nomIdx, [lat0e5, lon0e5, dlat, dlon, ...]] → {id, cls, sac, ll:Float64Array[lat,lon,...], caixa}
    // v:2: la mateixa llista d'enters, com a «encoded polyline» de Google (igual que a ruta-encaminador.js)
    function enters(s) {
      var out = [], i = 0, n = s.length;
      while (i < n) {
        var r = 0, sh = 0, b;
        do { b = s.charCodeAt(i++) - 63; r |= (b & 31) << sh; sh += 5; } while (b >= 32 && i < n);
        out.push((r & 1) ? ~(r >> 1) : (r >> 1));
      }
      return out;
    }
    function descodifica(t) {
      return (t.w || []).map(function (w) {
        var c = typeof w[4] === 'string' ? enters(w[4]) : w[4], n = c.length, ll = new Float64Array(n), la = 0, lo = 0, s = 90, nn = -90, o = 180, e = -180;
        for (var i = 0; i < n; i += 2) {
          la += c[i]; lo += c[i + 1];
          ll[i] = la / 1e5; ll[i + 1] = lo / 1e5;
          if (ll[i] < s) { s = ll[i]; } if (ll[i] > nn) { nn = ll[i]; }
          if (ll[i + 1] < o) { o = ll[i + 1]; } if (ll[i + 1] > e) { e = ll[i + 1]; }
        }
        return { id: w[0], cls: w[1], sac: w[2], ll: ll, s: s, n: nn, o: o, e: e };
      });
    }
    function clausPer(b) {
      var G = GRAELLA, mida = G.pas * G.peca, k = [];
      var f0 = Math.floor((G.nord - b.getNorth()) / mida), f1 = Math.floor((G.nord - b.getSouth()) / mida);
      var c0 = Math.floor((b.getWest() - G.oest) / mida), c1 = Math.floor((b.getEast() - G.oest) / mida);
      for (var f = Math.max(0, f0); f <= f1; f++) { for (var c = Math.max(0, c0); c <= c1; c++) { k.push(f + '_' + c); } }
      return k;
    }

    var Capa = L.GridLayer.extend({
      options: { minZoom: 13, maxZoom: 20, className: 'capa-camins', attribution: 'Camins: ' + OSM + ' (ODbL)', updateWhenZooming: false, keepBuffer: 1 },
      createTile: function (coords, fet) {
        var mida = this.getTileSize(), t = L.DomUtil.create('canvas', 'leaflet-tile'), r = window.devicePixelRatio > 1 ? 2 : 1;
        t.width = mida.x * r; t.height = mida.y * r;
        var mapa = this._map, z = coords.z;
        var nw = coords.scaleBy(mida), se = nw.add(mida);
        var b = L.latLngBounds(mapa.unproject(L.point(nw.x, se.y), z), mapa.unproject(L.point(se.x, nw.y), z));
        idx().then(function (hi) {
          var claus = clausPer(b).filter(function (k) { return hi[k]; });
          return Promise.all(claus.map(peca));
        }).then(function (llistes) {
          var ctx = t.getContext('2d'), vist = {}, vies = [];
          llistes.forEach(function (l) { l.forEach(function (v) { if (!vist[v.id] && v.n >= b.getSouth() && v.s <= b.getNorth() && v.e >= b.getWest() && v.o <= b.getEast()) { vist[v.id] = 1; vies.push(v); } }); });
          // Ordre: primer el menys important, a sobre els corriols amb sac_scale i l'esquí
          vies.sort(function (a, c) { return pes(a) - pes(c); });
          ctx.scale(r, r); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
          var proj = function (lat, lon) { var p = mapa.project([lat, lon], z); return [p.x - nw.x, p.y - nw.y]; };
          vies.forEach(function (v) {
            var e = estilVia(v.cls, v.sac, z); if (!e) { return; }
            ctx.beginPath();
            for (var i = 0; i < v.ll.length; i += 2) { var p = proj(v.ll[i], v.ll[i + 1]); if (i) { ctx.lineTo(p[0], p[1]); } else { ctx.moveTo(p[0], p[1]); } }
            ctx.globalAlpha = e.a || 0.95;
            if (e.v) { ctx.setLineDash([]); ctx.strokeStyle = e.v; ctx.lineWidth = e.w + 2.4; ctx.stroke(); }   // vora blanca (blanc-X-blanc)
            ctx.setLineDash(e.d || []); ctx.strokeStyle = e.c; ctx.lineWidth = e.w; ctx.stroke();
          });
          fet(null, t);
        }).catch(function (err) { fet(err, t); });
        return t;
      }
    });
    function pes(v) { return v.cls >= 8 ? 0 : v.cls === 3 || v.cls === 4 ? 1 : v.cls === 6 ? 4 : v.sac ? 2 + v.sac / 10 : 1.5; }
    return new Capa();
  }

  function llegenda(mapa, capa) {
    var Ll = L.Control.extend({
      options: { position: 'bottomleft' },
      onAdd: function () {
        var d = L.DomUtil.create('div', 'capes-llegenda');
        d.innerHTML =
          '<div><i style="border-color:#e8b400"></i>T1 senderisme</div>' +
          '<div><i style="border-color:#d7191c;box-shadow:0 0 0 1px #fff"></i>T2–T3 muntanya</div>' +
          '<div><i style="border-color:#1f5fbf;box-shadow:0 0 0 1px #fff"></i>T4–T6 alpí</div>' +
          '<div><i style="border-color:#7b2cbf;border-top-style:dashed"></i>Esquí de muntanya</div>' +
          '<div><i style="border-color:#5b4636;border-top-style:dotted"></i>Sense dificultat a OSM</div>' +
          '<div class="z">Escala SAC (T1–T6) · zoom ≥\u00a013</div>';
        L.DomEvent.disableClickPropagation(d);
        return d;
      }
    });
    var ctl = new Ll();
    capa.on('add', function () { ctl.addTo(mapa); });
    capa.on('remove', function () { ctl.remove(); });
    return ctl;
  }

  window.RutaCapes = {
    // opcions: { base: '' (prefix de dades/), camins: true|false (capa pròpia; per defecte true) }
    afegeix: function (mapa, control, opcions) {
      opcions = opcions || {};
      if (!window.L || !mapa || !control) { return {}; }
      estil();
      var estat = llegeixEstat(), capes = capesExternes();
      if (opcions.camins !== false) {
        var cc = capaCamins(opcions.base || '');
        llegenda(mapa, cc);
        capes.push({ id: 'camins', nom: 'Camins (OSM) · dificultat', capa: cc });
      }
      var perId = {};
      capes.forEach(function (c) {
        perId[c.id] = c.capa;
        c.capa._rutaCapa = c.id;
        control.addOverlay(c.capa, c.nom);
        if (estat[c.id]) { c.capa.addTo(mapa); }
      });
      function canvi(on) {
        return function (e) {
          var id = e.layer && e.layer._rutaCapa; if (!id) { return; }
          var s = llegeixEstat(); if (on) { s[id] = 1; } else { delete s[id]; } desaEstat(s);
        };
      }
      mapa.on('overlayadd', canvi(true));
      mapa.on('overlayremove', canvi(false));
      return perId;
    }
  };
})();
