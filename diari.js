// Portada: «La neu dia a dia, entre imatges Sentinel-2» (BETA), dins d'un desplegable.
// Dos mapes de costat que es mouen alhora, per a cada dia de VIIRS (scripts/modis_diari.py, sense Earth Engine):
//   - Imatge original: color real, tessel·les de NASA GIBS del satèl·lit que veia més bé les zones (d.foto).
//   - Neu detectada: l'NDSI combinat de tots els satèl·lits del dia, dades/viirs/AAAA-MM-DD.png (un byte per píxel de
//     500 m: 0-100 = NDSI × 100, 255 = no vist). És la mateixa dada d'on surten les xifres.
// Tocar (o passar el ratolí per) un punt d'un mapa el marca a l'altre i en diu l'NDSI.
// Tot es carrega només quan s'obre el desplegable.
(function () {
  'use strict';
  var TOT = "Tota l'àrea";
  var MESOS = ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'];
  var ICGC = 'https://geoserveis.icgc.cat/servei/catalunya/mapa-base/wmts/';
  var ATR_ICGC = '© <a href="https://www.icgc.cat/" target="_blank" rel="noopener">ICGC</a>';
  var GIBS = 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_{sat}_CorrectedReflectance_TrueColor/default/{dia}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg';
  var ATR_GIBS = 'VIIRS: <a href="https://earthdata.nasa.gov/gibs" target="_blank" rel="noopener">NASA GIBS</a>';
  var MAX_NUVOLS = 50;   // com Sentinel-2 (MIN_VISIBLE 0,5): amb més de la meitat tapada, no es dona cap xifra
  var NEU = 40;          // NDSI × 100: el llindar de scripts/modis_diari.py (NDSI_NEU)
  // Blaus de la neu per a NDSI 0,4-0,6, 0,6-0,8 i 0,8-1, i gris dels núvols: els mateixos que .dd-q-neu i .dd-q-nuvol. Al
  // mode fosc l'escala va al revés (més neu, més clar), perquè el blau fosc no es veuria sobre el mapa fosc
  var CLAR = { neu: [[111, 168, 247], [37, 99, 235], [23, 47, 122]], nuvol: [190, 198, 209] };
  var FOSC = { neu: [[47, 111, 224], [122, 180, 255], [226, 239, 255]], nuvol: [92, 104, 122] };
  var LLOCS = [['Vielha', 42.702, 0.796], ['Sort', 42.413, 1.130], ['la Seu d\'Urgell', 42.358, 1.456], ['Puigcerdà', 42.432, 1.928], ['Ripoll', 42.201, 2.190]];

  function $(id) { return document.getElementById(id); }
  // Un formatador per decimals, desat a la mateixa funció (crear-ne un per xifra era lent al mòbil; mateix text)
  function nf(x, dec) { var k = dec || 0, c = nf.c || (nf.c = {}), f = c[k] || (c[k] = new Intl.NumberFormat('ca-ES', { minimumFractionDigits: k, maximumFractionDigits: k })); return f.format(Number(x)); }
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
  function zonaTriada() { return $('sel-zona') ? $('sel-zona').value : TOT; }

  var D, zones, actual, mFoto, mNeu, gzs = [], marques = [], capaFoto, capaNeu, cv, ndsi = null, iDia = 0, iniciat = false;

  function init() {
    if (iniciat) { return; }
    iniciat = true;
    Promise.all([json('dades/modis_diari.json'), json('dades/zones.geojson'), json('dades/actual.json').catch(function () { return null; })]).then(function (r) {
      D = r[0]; zones = r[1]; actual = r[2];
      if (!D.dies || !D.dies.length || !D.mapa) { throw new Error('sense dies'); }
      // Obre l'últim dia amb xifra (no tapat ni dubtós): amb tot tapat no hi ha res per comparar. Els altres es poden triar igualment.
      iDia = D.dies.length - 1;
      for (var k = iDia; k >= 0; k--) {
        var dk = D.dies[k], zt = dk.zones && dk.zones[TOT];
        if (!dk.dubtos && zt && (zt.pct_sense_dades || 0) <= MAX_NUVOLS && zt.cota != null) { iDia = k; break; }
      }
      esperaLeaflet(function () { creaMapes(); fesDies(); tria(iDia); });
      var sel = $('sel-zona');
      if (sel) { sel.addEventListener('change', function () { if (mNeu) { gzs.forEach(function (g) { g.setStyle(estilZona); }); enquadra(); xifres(); } }); }
      document.addEventListener('canvitema', function () { if (ndsi) { pinta(); } });
    }).catch(function (e) {
      if (window.console) { console.warn('diari', e); }
      ['dd-foto', 'dd-mapa'].forEach(function (id) { $(id).innerHTML = '<p class="carregant">Ara mateix no es poden carregar les dades diàries de VIIRS.</p>'; });
    });
  }

  function creaMapes() {
    var CapaCanvas = L.ImageOverlay.extend({
      _initImage: function () {
        var el = this._image = this.options.canvas;
        L.DomUtil.addClass(el, 'leaflet-image-layer');
        if (this._zoomAnimated) { L.DomUtil.addClass(el, 'leaflet-zoom-animated'); }
        L.DomUtil.addClass(el, 'dd-capa');
        el.onselectstart = L.Util.falseFn; el.onmousemove = L.Util.falseFn;
      }
    });
    cv = document.createElement('canvas');
    function crea(id) {
      var el = $(id); el.innerHTML = '';
      var m = L.map(el, { scrollWheelZoom: false, zoomSnap: 0.25, minZoom: 6, maxZoom: 12, maxBounds: L.latLngBounds(D.mapa.limits).pad(0.3) });
      m.on('focus click', function () { m.scrollWheelZoom.enable(); });
      // Amb el dit no hi ha «passar per sobre»: després de cada toc el navegador envia un mouseout, que esborraria la marca
      var ratoli = window.matchMedia('(hover: hover)');
      m.on('mouseout', function () { m.scrollWheelZoom.disable(); if (ratoli.matches) { marca(null); } });
      m.on('click', function (e) { marca(e.latlng); });
      m.on('mousemove', function (e) { if (ratoli.matches) { marca(e.latlng); } });
      return m;
    }
    mFoto = crea('dd-foto'); mNeu = crea('dd-mapa');
    (window.fonsNitid || L.tileLayer)(ICGC + 'topografic/MON3857NW/{z}/{x}/{y}.png', { maxZoom: 18, attribution: ATR_ICGC, className: 'dd-fons' }).addTo(mNeu);
    capaNeu = new CapaCanvas('', D.mapa.limits, { canvas: cv, attribution: ATR_GIBS }).addTo(mNeu);
    // Fora de la finestra de dades no se sap si hi ha neu: es tapa, perquè no sembli terreny sense neu (es veu a pantalla completa)
    var q = D.mapa.limits, s = q[0][0], o = q[0][1], n = q[1][0], e = q[1][1];
    L.polygon([[[-85, -180], [85, -180], [85, 180], [-85, 180]], [[s, o], [n, o], [n, e], [s, e]]], { stroke: false, fillOpacity: 0.86, interactive: false, className: 'dd-fora' }).addTo(mNeu);
    [mFoto, mNeu].forEach(function (m) { gzs.push(L.geoJSON(zones, { style: estilZona, interactive: false }).addTo(m)); });
    LLOCS.forEach(function (l) {
      L.marker([l[1], l[2]], { interactive: false, keyboard: false, icon: L.divIcon({ className: 'dd-lloc', html: '<span translate="no">' + l[0] + '</span>', iconSize: [0, 0] }) }).addTo(mFoto);
    });
    enquadra();
    lliga(mFoto, mNeu); lliga(mNeu, mFoto);
  }

  // El que es mou en un mapa es mou a l'altre. A pantalla completa (mòbil) només n'hi ha un: l'altre s'hi posa en tancar
  function lliga(a, b) {
    a.on('move', function () {
      if (a._ddSegueix || (window.mapaGran && window.mapaGran.obert())) { return; }
      b._ddSegueix = true; b.setView(a.getCenter(), a.getZoom(), { animate: false }); b._ddSegueix = false;
    });
  }

  function enquadra() {
    var t = zonaTriada(), lim = null;
    gzs[0].eachLayer(function (c) { if (c.feature.properties.nom === t) { lim = c.getBounds(); } });
    mNeu.fitBounds(lim || gzs[0].getBounds(), { padding: [6, 6], animate: false });
    mFoto.setView(mNeu.getCenter(), mNeu.getZoom(), { animate: false });
  }

  function estilZona(f) {
    var t = zonaTriada(), sel = f.properties.nom === t;
    return { color: '#c2410c', weight: sel ? 2.6 : 1.2, opacity: sel || t === TOT ? 0.95 : 0.55, fill: false };
  }

  function fesDies() {
    var b = $('dd-dies'); b.innerHTML = '';
    D.dies.forEach(function (d, i) {
      var z = d.zones[TOT] || {}, nuvol = d.dubtos || (z.pct_sense_dades || 0) > MAX_NUVOLS;
      var bt = document.createElement('button');
      bt.type = 'button'; bt.className = 'xip dd-dia' + (nuvol ? ' dd-nuvol' : '');
      bt.setAttribute('aria-pressed', 'false');
      bt.innerHTML = '<span>' + dataCat(d.data) + '</span>' + (nuvol ? '<span class="dd-ic" aria-label="massa núvols">☁</span>' : '');
      bt.title = d.dubtos ? 'Dia dubtós: possible boira o núvol prim' : nuvol ? 'Massa núvols' : dataCat(d.data);
      bt.addEventListener('click', function () { tria(i); });
      b.appendChild(bt);
    });
  }

  function tria(i) {
    iDia = i;
    [].forEach.call($('dd-dies').children, function (bt, k) { bt.setAttribute('aria-pressed', k === i ? 'true' : 'false'); });
    foto(); neu(); xifres();
  }

  function avis(m, text) {
    var c = m.getContainer(), a = c.querySelector('.dd-avis');
    if (!a) { a = document.createElement('p'); a.className = 'dd-avis'; a.setAttribute('role', 'status'); c.appendChild(a); }
    a.textContent = text || ''; a.hidden = !text;
  }

  // La foto nova es posa a sobre de la vella i la vella només es treu quan la nova ja es veu
  function foto() {
    var d = D.dies[iDia], vella = capaFoto, be = 0;
    avis(mFoto, '');
    var nova = capaFoto = (window.senseRatlles || function (c) { return c; })(L.tileLayer(GIBS, { sat: d.foto || 'NOAA20', dia: d.data, maxNativeZoom: L.Browser.retina ? 8 : 9, maxZoom: 12, detectRetina: true,   // GIBS arriba al zoom 9, i a les pantalles HD Leaflet en demana un més
      attribution: ATR_GIBS }));
    nova.on('tileload', function () { be++; });
    nova.on('load', function () {
      if (vella) { mFoto.removeLayer(vella); vella = null; }
      if (nova === capaFoto && !be) { avis(mFoto, 'La NASA no serveix ara la imatge original d\'aquest dia.'); }
    });
    nova.addTo(mFoto);
  }

  function neu() {
    var d = D.dies[iDia], dia = d.data;
    avis(mNeu, '');
    carregaImatge('dades/viirs/' + dia + '.png?v=' + encodeURIComponent(D.actualitzat)).then(function (im) {
      if (D.dies[iDia].data !== dia) { return; }     // mentre es carregava se n'ha triat un altre
      var w = im.naturalWidth, h = im.naturalHeight, c = document.createElement('canvas'); c.width = w; c.height = h;
      var x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
      var p = x.getImageData(0, 0, w, h).data, v = new Uint8Array(w * h);
      for (var i = 0; i < v.length; i++) { v[i] = p[i * 4]; }
      ndsi = { w: w, h: h, v: v };
      pinta(); marca(null);
    }).catch(function () {
      if (D.dies[iDia].data !== dia) { return; }
      ndsi = null; cv.getContext('2d').clearRect(0, 0, cv.width, cv.height);
      avis(mNeu, 'No s\'ha pogut carregar la neu d\'aquest dia.');
    });
  }

  function mercator(lat) { return Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)); }

  // La graella és en graus i el mapa, en Mercator: cada fila del llenç busca la seva latitud
  function pinta() {
    var L0 = D.mapa.limits, W = ndsi.w, H = ndsi.h * 4;   // 4 files de llenç per fila: l'error de posició queda per sota de 60 m
    cv.width = W; cv.height = H;
    var ctx = cv.getContext('2d'), img = ctx.createImageData(W, H), px = new Uint32Array(img.data.buffer);
    function rgba(c, a) { return ((a << 24) | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0; }
    var C = fosc() ? FOSC : CLAR, blaus = C.neu.map(function (c) { return rgba(c, 235); }), nuvol = rgba(C.nuvol, 232);
    var yS = mercator(L0[0][0]), yN = mercator(L0[1][0]);
    for (var j = 0; j < H; j++) {
      var y = yN - (yN - yS) * (j + 0.5) / H, lat = (2 * Math.atan(Math.exp(y)) - Math.PI / 2) * 180 / Math.PI;
      var f = Math.min(ndsi.h - 1, Math.floor((L0[1][0] - lat) / (L0[1][0] - L0[0][0]) * ndsi.h)) * ndsi.w;
      for (var i = 0; i < W; i++) {
        var n = ndsi.v[f + i];
        px[j * W + i] = n === D.mapa.no_vist ? nuvol : n >= NEU ? blaus[Math.min(2, (n - NEU) / 20 | 0)] : 0;
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  // Marca el mateix punt als dos mapes i diu què hi ha
  function marca(ll) {
    marques.forEach(function (m) { m.remove(); }); marques = [];
    var p = $('dd-punt'), l = D.mapa.limits;
    if (!ll || !ndsi || !L.latLngBounds(l).contains(ll)) { p.textContent = 'Toca un punt de qualsevol dels dos mapes per veure\'l a l\'altre.'; return; }
    [mFoto, mNeu].forEach(function (m) {
      marques.push(L.circleMarker(ll, { radius: 9, weight: 5, color: '#fff', fill: false, interactive: false }).addTo(m));
      marques.push(L.circleMarker(ll, { radius: 9, weight: 2.4, color: '#0f172a', fill: false, interactive: false }).addTo(m));
    });
    var c = Math.floor((ll.lng - l[0][1]) / (l[1][1] - l[0][1]) * ndsi.w), f = Math.floor((l[1][0] - ll.lat) / (l[1][0] - l[0][0]) * ndsi.h);
    var n = ndsi.v[Math.min(f, ndsi.h - 1) * ndsi.w + Math.min(c, ndsi.w - 1)];
    p.textContent = n === D.mapa.no_vist ? 'En aquest punt: núvol, no es veu el terra.' :
      (n >= NEU ? 'En aquest punt: neu (NDSI ' : 'En aquest punt: sense neu (NDSI ') + nf(n / 100, 2) + ').';
  }

  function xifres() {
    var d = D.dies[iDia], t = zonaTriada(), z = d.zones[t] || d.zones[TOT];
    $('dd-dia-t').textContent = 'Cota de neu, ' + dataCat(d.data);
    $('dd-zona-t').textContent = t === TOT || !d.zones[t] ? 'Tot el Pirineu català' : t;
    var cota = $('dd-cota'), cd = $('dd-cota-d'), pct = $('dd-pct'), pd = $('dd-pct-d'), tapat = (z && z.pct_sense_dades) || 0;
    cota.textContent = pct.textContent = '–'; cd.textContent = pd.textContent = '';
    if (d.dubtos) { cd.textContent = 'dia dubtós: possible boira o núvol prim'; }
    else if (!z || tapat > MAX_NUVOLS) {
      cd.textContent = 'massa núvols per calcular-la';
      if (z) { pd.textContent = nf(tapat) + '\u00a0% tapat per núvols'; }
    } else {
      cota.textContent = z.cota != null ? '≈\u00a0' + nf(cota50(z.cota)) + '\u00a0m' : (z.cota_text || '').replace(/(\d) (?=[%m])/g, '$1\u00a0');
      // El mateix dia de l'última imatge, Sentinel-2 pot no donar cap cota (neu a clapes): es diu al costat de la de VIIRS
      var zS = actual && actual.data === d.data && actual.zones && actual.zones[d.zones[t] ? t : TOT];
      if (z.cota != null && zS && zS.cota == null) { cd.textContent = 'Sentinel-2, el mateix dia: sense cota del 50\u00a0%'; }
      pct.textContent = nf(z.pct_nevat) + '\u00a0%';
      pd.textContent = tapat >= 1 ? 'estimat: ' + nf(tapat) + '\u00a0% tapat per núvols' : 'sense núvols';
    }
    var s2 = actual && actual.data;
    $('dd-s2').textContent = s2 ? dataCat(s2) : '–';
  }

  function arrenca() {
    var det = $('dia-a-dia');
    if (!det) { return; }
    if (det.open) { init(); }
    det.addEventListener('toggle', function () { if (det.open) { init(); if (mNeu) { setTimeout(function () { mFoto.invalidateSize(); mNeu.invalidateSize(); }, 50); } } });
  }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', arrenca); } else { arrenca(); }
})();
