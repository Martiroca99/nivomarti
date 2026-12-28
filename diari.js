// Portada: «La neu dia a dia, entre imatges Sentinel-2», dins d'un desplegable.
// Un mapa amb la imatge original de VIIRS en color real de cada dia: tessel·les de NASA GIBS del satèl·lit que veia més bé
// les zones (d.foto a dades/modis_diari.json). No s'hi pinta neu detectada ni se'n dona cap xifra: la màscara de núvols de la
// NASA tapava neu que a la imatge es veu clara (24-XII-2026). scripts/modis_diari.py continua desant el càlcul.
// Tot es carrega només quan s'obre el desplegable.
(function () {
  'use strict';
  var TOT = "Tota l'àrea";
  var MESOS = ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'];
  var GIBS = 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_{sat}_CorrectedReflectance_TrueColor/default/{dia}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg';
  var LIMITS = [[41.95, 0.3], [43.05, 2.9]];
  var LLOCS = [['Vielha', 42.702, 0.796], ['Sort', 42.413, 1.130], ['la Seu d\'Urgell', 42.358, 1.456], ['Puigcerdà', 42.432, 1.928], ['Ripoll', 42.201, 2.190]];

  function $(id) { return document.getElementById(id); }
  function json(u) { return fetch(u).then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); }); }
  function dataCat(iso) { var p = iso.slice(0, 10).split('-'); return Number(p[2]) + ' ' + MESOS[Number(p[1]) - 1]; }
  function esperaLeaflet(fn, n) {
    if (window.L) { fn(); return; }
    if ((n || 0) > 150) { return; }
    setTimeout(function () { esperaLeaflet(fn, (n || 0) + 1); }, 100);
  }
  function zonaTriada() { return $('sel-zona') ? $('sel-zona').value : TOT; }

  var D, zones, mapa, gz, capa, capes = [], iDia = 0, iniciat = false;

  function init() {
    if (iniciat) { return; }
    iniciat = true;
    Promise.all([json('dades/modis_diari.json'), json('dades/zones.geojson'), json('dades/actual.json').catch(function () { return null; })]).then(function (r) {
      D = r[0]; zones = r[1];
      if (!D.dies || !D.dies.length) { throw new Error('sense dies'); }
      // La data de la imatge de la zona triada; amb tot el Pirineu, la del total i, si l'est en té una de més nova, també la seva
      var quinS2 = function () {
        var a = r[2], z = zonaTriada(), n = a && z === TOT && window.notaEst ? window.notaEst(a) : null;
        $('dd-s2').textContent = a && a.data ? dataCat(window.vistaZona ? window.vistaZona(a, z).data : a.data) : '–';
        $('dd-est').textContent = n ? '; ' + n.curta : '';
      };
      quinS2();
      esperaLeaflet(function () { creaMapa(); fesDies(); tria(D.dies.length - 1); });
      var sel = $('sel-zona');
      if (sel) { sel.addEventListener('change', function () { quinS2(); if (mapa) { gz.setStyle(estilZona); enquadra(); } }); }
    }).catch(function (e) {
      if (window.console) { console.warn('diari', e); }
      $('dd-foto').innerHTML = '<p class="carregant">Ara mateix no es poden carregar les imatges diàries de VIIRS.</p>';
    });
  }

  function creaMapa() {
    var el = $('dd-foto'); el.innerHTML = '';
    mapa = L.map(el, { scrollWheelZoom: false, zoomSnap: 0.25, minZoom: 6, maxZoom: 12, maxBounds: L.latLngBounds(LIMITS).pad(0.3) });
    mapa.on('focus click', function () { mapa.scrollWheelZoom.enable(); });
    mapa.on('mouseout', function () { mapa.scrollWheelZoom.disable(); });
    gz = L.geoJSON(zones, { style: estilZona, interactive: false }).addTo(mapa);
    LLOCS.forEach(function (l) {
      L.marker([l[1], l[2]], { interactive: false, keyboard: false, icon: L.divIcon({ className: 'dd-lloc', html: '<span translate="no">' + l[0] + '</span>', iconSize: [0, 0] }) }).addTo(mapa);
    });
    enquadra();
  }

  function enquadra() {
    var t = zonaTriada(), lim = null;
    gz.eachLayer(function (c) { if (c.feature.properties.nom === t) { lim = c.getBounds(); } });
    mapa.fitBounds(lim || gz.getBounds(), { padding: [6, 6], animate: false });
  }

  function estilZona(f) {
    var t = zonaTriada(), sel = f.properties.nom === t;
    return { color: '#c2410c', weight: sel ? 2.6 : 1.2, opacity: sel || t === TOT ? 0.95 : 0.55, fill: false };
  }

  function fesDies() {
    var b = $('dd-dies'); b.innerHTML = '';
    D.dies.forEach(function (d, i) {
      var bt = document.createElement('button');
      bt.type = 'button'; bt.className = 'xip dd-dia';
      bt.setAttribute('aria-pressed', 'false');
      bt.innerHTML = '<span>' + dataCat(d.data) + '</span>';
      bt.addEventListener('click', function () { tria(i); });
      b.appendChild(bt);
    });
  }

  function tria(i) {
    iDia = i;
    [].forEach.call($('dd-dies').children, function (bt, k) { bt.setAttribute('aria-pressed', k === i ? 'true' : 'false'); });
    foto();
  }

  function avis(text) {
    var c = mapa.getContainer(), a = c.querySelector('.dd-avis');
    if (!a) { a = document.createElement('p'); a.className = 'dd-avis'; a.setAttribute('role', 'status'); c.appendChild(a); }
    a.textContent = text || ''; a.hidden = !text;
  }

  // La foto nova es posa a sobre i les d'abans només es treuen quan la nova ja es veu. Totes: si es canvia de dia de pressa,
  // alguna del mig pot no haver acabat mai de carregar
  function foto() {
    var d = D.dies[iDia], be = 0;
    avis('');
    var nova = capa = (window.senseRatlles || function (c) { return c; })(L.tileLayer(GIBS, { sat: d.foto || 'NOAA20', dia: d.data, maxNativeZoom: L.Browser.retina ? 8 : 9, maxZoom: 12, detectRetina: true,   // GIBS arriba al zoom 9, i a les pantalles HD Leaflet en demana un més
      attribution: window.credit('gibs') }));
    nova.on('tileload', function () { be++; });
    nova.on('load', function () {
      if (nova !== capa) { return; }
      capes = capes.filter(function (c) { if (c !== nova) { mapa.removeLayer(c); } return c === nova; });
      if (!be) { avis('La NASA no serveix ara la imatge original d\'aquest dia.'); }
    });
    capes.push(nova);
    nova.addTo(mapa);
  }

  function arrenca() {
    var det = $('dia-a-dia');
    if (!det) { return; }
    if (det.open) { init(); }
    det.addEventListener('toggle', function () { if (det.open) { init(); if (mapa) { setTimeout(function () { mapa.invalidateSize(); }, 50); } } });
  }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', arrenca); } else { arrenca(); }
})();
