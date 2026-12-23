// Portada: «Dia a dia entre imatges Sentinel-2» (BETA), dins d'un desplegable.
// Dades: dades/modis_diari.json (scripts/modis_diari.py, VIIRS de NASA GIBS, sense Earth Engine):
// per a cada dia, % nevat i cota de neu (50 %) per zona i orientació.
// El mapa pinta el terreny per sobre de la cota del dia en el relleu de 30 m del simulador de cota
// (dades/cota/relleu_*.webp: R = altitud, G = 1 obaga / 2 solana / 0 resta, B = zona). És un mapa modelat.
// Opcionalment, el producte VIIRS original (NOAA-20, tessel·les de NASA GIBS).
// Tot es carrega només quan s'obre el desplegable.
(function () {
  'use strict';
  var TOT = "Tota l'àrea";
  var MESOS = ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'];
  var ICGC = 'https://geoserveis.icgc.cat/servei/catalunya/mapa-base/wmts/';
  var ATR_ICGC = '© <a href="https://www.icgc.cat/" target="_blank" rel="noopener">ICGC</a>';
  var GIBS = 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_NOAA20_NDSI_Snow_Cover/default/';
  var ATR_GIBS = 'VIIRS: <a href="https://earthdata.nasa.gov/gibs" target="_blank" rel="noopener">NASA GIBS</a>';
  var MAX_NUVOLS = 50;   // com Sentinel-2 (MIN_VISIBLE 0,5): amb més de la meitat tapada, la zona no es pinta

  function $(id) { return document.getElementById(id); }
  // Un formatador per idioma i decimals, desat a la mateixa funció (crear-ne un per xifra era lent al mòbil; mateix text)
  function nf(x) { var k = 'ca-ES', f = (nf.c || (nf.c = {}))[k] || (nf.c[k] = new Intl.NumberFormat('ca-ES', { maximumFractionDigits: 0 })); return f.format(Number(x)); }
  function json(u) { return fetch(u).then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); }); }
  function fosc() { var t = document.documentElement.getAttribute('data-tema'); return t ? t === 'fosc' : window.matchMedia('(prefers-color-scheme: dark)').matches; }
  function dataCat(iso) { var p = iso.slice(0, 10).split('-'); return Number(p[2]) + ' ' + MESOS[Number(p[1]) - 1]; }
  function esperaLeaflet(fn, n) {
    if (window.L) { fn(); return; }
    if ((n || 0) > 150) { return; }
    setTimeout(function () { esperaLeaflet(fn, (n || 0) + 1); }, 100);
  }
  function carregaImatge(u) {
    return new Promise(function (ok, ko) { var im = new Image(); im.onload = function () { ok(im); }; im.onerror = ko; im.src = u; });
  }

  var D, H, zones, actual, mapa, capa, gz, capaOrig, cv, ctx, img, alt, ori, zon, iDia = 0, iniciat = false;

  function init() {
    if (iniciat) { return; }
    iniciat = true;
    var ample = Math.min(window.innerWidth, screen.width || 9999) >= 700 ? '2000' : '1000';
    Promise.all([json('dades/modis_diari.json'), json('dades/cota/hipsometria.json'), json('dades/zones.geojson'),
                 json('dades/actual.json').catch(function () { return null; })]).then(function (r) {
      D = r[0]; H = r[1]; zones = r[2]; actual = r[3];
      if (!D.dies || !D.dies.length) { throw new Error('sense dies'); }
      return carregaImatge(H.mapes[ample]);
    }).then(function (im) {
      preparaPixels(im);
      // Obre l'últim dia amb xifra (no tapat ni dubtós): un «–» de núvols no diu res. Els dies tapats es poden triar igualment.
      iDia = D.dies.length - 1;
      for (var k = D.dies.length - 1; k >= 0; k--) {
        var dk = D.dies[k], zt = dk.zones && dk.zones[TOT];
        if (!dk.dubtos && zt && (zt.pct_sense_dades || 0) <= MAX_NUVOLS && zt.cota != null) { iDia = k; break; }
      }
      esperaLeaflet(function () { creaMapa(); fesDies(); tria(iDia); });
      var sel = $('sel-zona');
      if (sel) { sel.addEventListener('change', function () { if (mapa) { gz.setStyle(estilZona); pinta(); xifres(); } }); }
      document.addEventListener('canvitema', function () { if (mapa) { pinta(); } });
    }).catch(function (e) {
      if (window.console) { console.warn('diari', e); }
      $('dd-mapa').innerHTML = '<p class="carregant">Encara no hi ha dades diàries de VIIRS.</p>';
    });
  }

  function preparaPixels(im) {
    var w = im.naturalWidth, h = im.naturalHeight;
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(im, 0, 0);
    var d = x.getImageData(0, 0, w, h).data, n = w * h;
    alt = new Int16Array(n); ori = new Uint8Array(n); zon = new Uint8Array(n);
    for (var i = 0, j = 0; i < n; i++, j += 4) {
      alt[i] = d[j] ? H.base + (d[j] - 1) * H.pas : -1;
      ori[i] = d[j + 1]; zon[i] = d[j + 2];
    }
    cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    ctx = cv.getContext('2d');
    img = ctx.createImageData(w, h);
  }

  function creaMapa() {
    var CapaCanvas = L.ImageOverlay.extend({
      _initImage: function () {
        var el = this._image = this.options.canvas;
        L.DomUtil.addClass(el, 'leaflet-image-layer');
        if (this._zoomAnimated) { L.DomUtil.addClass(el, 'leaflet-zoom-animated'); }
        if (this.options.className) { L.DomUtil.addClass(el, this.options.className); }
        el.onselectstart = L.Util.falseFn; el.onmousemove = L.Util.falseFn;
      }
    });
    var el = $('dd-mapa'); el.innerHTML = '';
    mapa = L.map(el, { scrollWheelZoom: false, zoomSnap: 0.25, maxZoom: 14 });
    (window.fonsNitid || L.tileLayer)(ICGC + 'topografic/MON3857NW/{z}/{x}/{y}.png', { maxZoom: 18, attribution: ATR_ICGC }).addTo(mapa);   // nítid a les pantalles HD (primer normal, després HD; comu.js fonsNitid)
    if (window.velFons) { window.velFons(mapa); }   // fons en color amb un vel gris translúcid, perquè la neu ressalti (comu.js)
    capa = new CapaCanvas('', H.limits, { canvas: cv, className: 'dd-capa', attribution: 'Relleu: Copernicus DEM GLO-30' }).addTo(mapa);
    gz = L.geoJSON(zones, { style: estilZona, interactive: false }).addTo(mapa);
    mapa.fitBounds(gz.getBounds(), { padding: [4, 4] });
    mapa.on('focus click', function () { mapa.scrollWheelZoom.enable(); });
    mapa.on('mouseout', function () { mapa.scrollWheelZoom.disable(); });
    $('dd-orig').addEventListener('change', original);
  }

  function estilZona(f) {
    var t = $('sel-zona') ? $('sel-zona').value : TOT, sel = f.properties.nom === t;
    return { color: '#c2410c', weight: sel ? 3 : 1.2, opacity: sel || t === TOT ? 0.9 : 0.55, fill: false };
  }

  function original() {
    var on = $('dd-orig').checked, d = D.dies[iDia].data;
    if (capaOrig) { mapa.removeLayer(capaOrig); capaOrig = null; }
    if (on) {
      capaOrig = L.tileLayer(GIBS + d + '/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png',
        { maxNativeZoom: 8, maxZoom: 14, opacity: 0.85, attribution: ATR_GIBS, className: 'dd-orig' }).addTo(mapa);
    }
    capa.setOpacity(on ? 0 : 1);
    $('dd-mapa').classList.toggle('dd-original', on);
  }

  function fesDies() {
    var b = $('dd-dies'); b.innerHTML = '';
    D.dies.forEach(function (d, i) {
      var z = d.zones[TOT] || {}, nuvol = d.dubtos || (z.pct_sense_dades || 0) > MAX_NUVOLS;
      var bt = document.createElement('button');
      bt.type = 'button'; bt.className = 'xip dd-dia' + (nuvol ? ' dd-nuvol' : '');
      bt.setAttribute('aria-pressed', 'false');
      bt.innerHTML = '<span>' + dataCat(d.data) + '</span>' + (nuvol ? '<span class="dd-ic" aria-label="massa núvols">☁</span>' : '');
      bt.title = d.dubtos ? 'Dia dubtós: possible boira o núvol prim' : nuvol ? 'Massa núvols: només es pinten les zones vistes' : 'Cota de neu del ' + dataCat(d.data);
      bt.addEventListener('click', function () { tria(i); });
      b.appendChild(bt);
    });
  }

  function tria(i) {
    iDia = i;
    [].forEach.call($('dd-dies').children, function (bt, k) { bt.setAttribute('aria-pressed', k === i ? 'true' : 'false'); });
    pinta(); xifres();
    if ($('dd-orig').checked) { original(); }
  }

  // Cota (m) a partir de la qual es pinta neu, per zona i orientació del relleu (1 obaga, 2 solana, 0 resta)
  function llindar(z, o) {
    function num(c) {
      if (!c) { return Infinity; }
      if (c.cota != null) { return c.cota; }
      return /^</.test(c.cota_text || '') ? 1000 : Infinity;
    }
    if (!z) { return Infinity; }
    if (o === 1) { return num(z.orient && z.orient.N) < Infinity ? num(z.orient.N) : num(z); }
    if (o === 2) { return num(z.orient && z.orient.S) < Infinity ? num(z.orient.S) : num(z); }
    var e = num(z.orient && z.orient.E), w = num(z.orient && z.orient.O);
    if (e < Infinity && w < Infinity) { return (e + w) / 2; }
    return num(z);
  }

  function pinta() {
    if (!cv) { return; }
    var d = D.dies[iDia], f = fosc(), triada = $('sel-zona') ? $('sel-zona').value : TOT;
    var noms = zones.features.map(function (x) { return x.properties.nom; });
    var taula = [[], [], []], nuvol = [];
    for (var k = 1; k <= noms.length; k++) {
      var z = d.zones[noms[k - 1]];
      nuvol[k] = d.dubtos || !z || (z.pct_sense_dades || 0) > MAX_NUVOLS;
      for (var o = 0; o < 3; o++) { taula[o][k] = llindar(z, o); }
    }
    var neu = f ? 0xd9ffc28a : 0xd6eb6f1f, gris = f ? 0x8c9aa0a8 : 0x8c8a8a8a;
    var px = new Uint32Array(img.data.buffer), n = alt.length;
    for (var i = 0; i < n; i++) {
      var a = alt[i], zz = zon[i];
      if (a < 0 || !zz) { px[i] = 0; continue; }
      if (nuvol[zz]) { px[i] = gris; continue; }
      px[i] = a >= taula[ori[i]][zz] ? neu : 0;
    }
    ctx.putImageData(img, 0, 0);
  }

  function xifres() {
    var d = D.dies[iDia], triada = $('sel-zona') ? $('sel-zona').value : TOT, z = d.zones[triada] || d.zones[TOT];
    var nom = triada === TOT || !d.zones[triada] ? 'Tot el Pirineu català' : triada;
    $('dd-dia-t').textContent = 'Cota de neu, ' + dataCat(d.data);
    $('dd-zona-t').textContent = nom;
    if (d.dubtos) {
      $('dd-cota').textContent = '–';
      $('dd-cota-d').textContent = 'dia dubtós: possible boira o núvol prim';
      $('dd-pct').textContent = '–';
      $('dd-pct-d').textContent = '';
    } else if (!z || (z.pct_sense_dades || 0) > MAX_NUVOLS) {
      $('dd-cota').textContent = '–';
      $('dd-cota-d').textContent = 'massa núvols per calcular-la';
      $('dd-pct').textContent = '–';
      $('dd-pct-d').textContent = z ? nf(z.pct_sense_dades) + ' % tapat per núvols' : '';
    } else {
      var oN = z.orient && z.orient.N, oS = z.orient && z.orient.S;
      $('dd-cota').textContent = z.cota != null ? '≈ ' + nf(cota50(z.cota)) + ' m' : z.cota_text;
      // Cada mesura, en una peça que no es parteix: si no hi caben de costat, l'una passa sota l'altra
      $('dd-cota-d').textContent = '';
      [oN && oN.cota ? 'obaga ≈ ' + nf(cota50(oN.cota)) + ' m' : '', oS && oS.cota ? 'solana ≈ ' + nf(cota50(oS.cota)) + ' m' : ''].filter(Boolean).forEach(function (t, i) {
        var m = document.createElement('span'); m.style.cssText = 'display:inline-block;text-align:center'; m.textContent = t;
        if (i) { $('dd-cota-d').lastChild.appendChild(document.createTextNode('\u00a0·')); $('dd-cota-d').appendChild(document.createTextNode(' ')); }
        $('dd-cota-d').appendChild(m);
      });
      // El mateix dia de l'última imatge, Sentinel-2 pot no donar cap cota (neu a clapes): es diu al costat de la de VIIRS
      var zS = actual && actual.data === d.data && actual.zones && actual.zones[d.zones[triada] ? triada : TOT];
      if (z.cota != null && zS && zS.cota == null) {
        var sp = document.createElement('span'); sp.textContent = 'Sentinel-2, el mateix dia: sense cota del 50 %';
        sp.style.cssText = 'display:inline-block;text-align:justify;text-align-last:center';
        $('dd-cota-d').appendChild(document.createTextNode(' · ')); $('dd-cota-d').appendChild(sp);
      }
      $('dd-pct').textContent = nf(z.pct_nevat) + ' %';
      $('dd-pct-d').textContent = (z.pct_sense_dades || 0) >= 1 ? nf(z.pct_sense_dades) + ' % tapat per núvols' : 'sense núvols';
    }
    var s2 = actual && actual.data;
    $('dd-s2').textContent = s2 ? dataCat(s2) : '–';
  }

  function arrenca() {
    var det = $('dia-a-dia');
    if (!det) { return; }
    if (det.open) { init(); }
    det.addEventListener('toggle', function () { if (det.open) { init(); if (mapa) { setTimeout(function () { mapa.invalidateSize(); }, 50); } } });
  }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', arrenca); } else { arrenca(); }
})();
