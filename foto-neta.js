// Mapa 2D: tapa la neu vella de l'ortofoto de l'ICGC (vol del 2025) amb la del 2019, que es va fer gairebé sense neu, perquè no sembli neu del dia.
// Són les mateixes peces i els mateixos tons que al mapa 3D (scripts/foto_neta.py), només als cims d'Aran a la Pica d'Estats. La portada
// baixa aquest fitxer quan l'ortofoto ja s'ha pintat: no fa esperar el mapa. Si res no arriba, queda l'ortofoto vigent.
//   de lluny  img/foto-neta/{z}/{x}/{y}.webp, 512 píxels per rajola: ja són nítides a les pantalles denses
//   de prop   l'ortofoto del 2019 del servei de l'ICGC, feta pel treballador del 3D (neu3d-tesseles.js, «fina://neta»)
window.fotoNeta = function (mapa, orto) {
  var ZMAX = 12;   // l'últim zoom de les peces pròpies (14 m); més a prop, les de l'ICGC
  return fetch('img/foto-neta/neta.json').then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); }).then(function (neta) {
    var hi = {}, zs = Object.keys(neta.llista).map(Number);
    zs.forEach(function (z) { neta.llista[z].forEach(function (t) { hi[z + '/' + t] = true; }); });
    var Lluny = L.TileLayer.extend({ _isValidTile: function (c) { return !!hi[c.z + '/' + c.x + '/' + c.y] && L.TileLayer.prototype._isValidTile.call(this, c); } });
    // zIndex: per sobre de l'ortofoto i de la foto de les altres regions (fonsRegions, comu.js)
    var capes = L.layerGroup([window.senseRatlles(new Lluny('img/foto-neta/{z}/{x}/{y}.webp', { minNativeZoom: Math.min.apply(null, zs), maxNativeZoom: ZMAX, maxZoom: 18, zIndex: 10 }))]);
    if (window.Worker && window.OffscreenCanvas) { capes.addLayer(window.senseRatlles(deProp(!!orto.eachLayer))); }   // orto: un grup quan porta les rajoles HD (fonsHD)
    var posa = function () { if (mapa.hasLayer(orto)) { capes.addTo(mapa); } else { capes.remove(); } };
    mapa.on('baselayerchange', posa); posa();
    return capes;

    // dens: com l'ortofoto HD, rajoles d'un nivell més a la meitat de mida
    function deProp(dens) {
      var obrer = null, espera = {}, n = 0, mes = dens ? 1 : 0;
      var demana = function (z, x, y, fet) {
        if (!obrer) {
          obrer = new Worker('neu3d-tesseles.js?v=35');
          obrer.onmessage = function (e) { var f = espera[e.data.id]; delete espera[e.data.id]; if (f) { f(e.data.bm); } else if (e.data.bm) { e.data.bm.close(); } };
          obrer.onerror = function () { var tot = espera; espera = {}; Object.keys(tot).forEach(function (k) { tot[k](); }); };
          obrer.postMessage({ tipus: 'config', base: document.baseURI, memoria: true });   // memoria: al Safari hi sortirien peces d'un altre lloc (imatgeDe)
        }
        espera[++n] = fet;
        obrer.postMessage({ tipus: 'tessel·la', id: n, url: 'fina://neta/' + z + '/' + x + '/' + y });
        return n;
      };
      var Prop = L.GridLayer.extend({
        _isValidTile: function (c) { var k = c.z + mes - ZMAX; return k > 0 && !!hi[ZMAX + '/' + (c.x >> k) + '/' + (c.y >> k)] && L.GridLayer.prototype._isValidTile.call(this, c); },
        createTile: function (c, fet) {
          var t = document.createElement('canvas'); t.width = t.height = 256; t.setAttribute('aria-hidden', 'true');
          t.peticio = demana(c.z + mes, c.x, c.y, function (bm) { if (bm) { t.getContext('2d').drawImage(bm, 0, 0); bm.close(); } fet(null, t); });
          return t;
        }
      });
      var capa = new Prop({ tileSize: dens ? 128 : 256, minZoom: 14 - mes, maxZoom: 18, zIndex: 11, updateWhenIdle: true, updateWhenZooming: false, keepBuffer: 1 });
      capa.on('tileunload', function (e) { delete espera[e.tile.peticio]; e.tile.width = 0; });   // Safari no allibera els llenços fins que no fan zero píxels
      return capa;
    }
  }).catch(function () { return null; });
};
