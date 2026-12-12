// Pàgines dels cims i de les estacions (cims/*.html, estacions/*.html, generades per scripts/llocs.py):
// el mapa petit amb la neu de l'última imatge Sentinel-2 (la mateixa capa que la resta del web) i, a les estacions, les pistes.
(function () {
  'use strict';
  var L0 = window.LLOC, el = document.getElementById('ll-mapa');
  if (!L0 || !el || !window.L) { return; }
  var ICGC = 'https://geoserveis.icgc.cat/servei/catalunya/mapa-base/wmts/';
  var ATR = '© <a href="https://www.icgc.cat/" target="_blank" rel="noopener">ICGC</a>, © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
  var mapa = L.map(el, { scrollWheelZoom: false, zoomSnap: 0.25, maxZoom: 16 });
  L.tileLayer(ICGC + 'topografic-gris/MON3857NW/{z}/{x}/{y}.png', { maxZoom: 18, attribution: ATR }).addTo(mapa);
  if (L0.caixa) { mapa.fitBounds(L0.caixa, { padding: [18, 18] }); } else { mapa.setView([L0.lat, L0.lon], 13.5); }
  fetch('dades/actual.json').then(function (r) { return r.json(); }).then(function (a) {
    if (a.mapa && a.mapa.capes && window.capaNeu) {
      window.capaNeu(a.mapa, { opacity: 0.8, className: 'capa-neu', attribution: 'Neu: Sentinel-2 © Copernicus' }).addTo(mapa);
    }
  }).catch(function () {});
  if (L0.tipus === 'cim') {
    L.circle([L0.lat, L0.lon], { radius: 500, color: '#12345f', weight: 1.5, fill: false, dashArray: '4 4' }).addTo(mapa);
    L.circleMarker([L0.lat, L0.lon], { radius: 6, weight: 2, color: '#fff', fillColor: '#12345f', fillOpacity: 1 }).addTo(mapa);
  } else {
    fetch('dades/pistes/' + L0.id + '.json').then(function (r) { return r.json(); }).then(function (ls) {
      L.polyline(ls, { color: '#d9363e', weight: 2, opacity: 0.85, interactive: false }).addTo(mapa);
    }).catch(function () {});
  }
  // Toca qualsevol punt: altitud, pendent, orientació i neu (punt.js), com a la resta de mapes
  if (window.Punt) { window.Punt.activa(mapa); }
})();
