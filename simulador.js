// A la muntanya: Simulador de cota de neu.
// Tot es calcula al navegador a partir de dades estàtiques (scripts/simulador_cota.py):
//   dades/cota/relleu_{1000,2000}.webp  R = altitud (base + (R-1)·pas), G = orientació (1 obaga, 2 solana), B = zona
//   dades/cota/hipsometria.json         superfície (ha) per franja de 10 m, zona i orientació
// La secció es carrega només quan s'hi arriba fent scroll.
(function () {
  'use strict';
  function dEl(a, d) { return window.elDia ? window.elDia(a, d) : a + ' ' + d; }      // «l'11 de gener», no «el 11» (comu.js)
  var ICGC = 'https://geoserveis.icgc.cat/servei/catalunya/mapa-base/wmts/';
  var TOT = "Tota l'àrea";
  var MESOS = ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'];

  function $(id) { return document.getElementById(id); }
  // Un formatador per idioma i decimals, desat a la mateixa funció (crear-ne un per xifra era lent al mòbil; mateix text)
  function nf(x, d) { d = d || 0; var k = 'ca-ES' + '|' + d, f = (nf.c || (nf.c = {}))[k] || (nf.c[k] = new Intl.NumberFormat('ca-ES', { minimumFractionDigits: d, maximumFractionDigits: d })); return f.format(Number(x)); }
  function json(u) { return fetch(u).then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); }); }
  function fosc() { var t = document.documentElement.getAttribute('data-tema'); return t ? t === 'fosc' : window.matchMedia('(prefers-color-scheme: dark)').matches; }
  function dataCat(iso) { var p = iso.slice(0, 10).split('-'); return Number(p[2]) + ' ' + MESOS[Number(p[1]) - 1]; }
  function km2(ha) { return ha / 100 >= 100 ? nf(ha / 100) : nf(ha / 100, 1); }
  function mercY(lat) { var r = lat * Math.PI / 180; return Math.log(Math.tan(Math.PI / 4 + r / 2)); }

  var S = { zona: TOT, cota: 1800, dif: 0, real: false, llest: false };
  var H, actual, zones, mapa, capa, capaReal, capaZones, cv, ctx, img, alt, ori, zon, w, h, pendent = false, anim = null;

  // ---------- Capa de Leaflet que mostra un <canvas> com si fos una imatge ----------
  var CapaCanvas = L.ImageOverlay.extend({
    _initImage: function () {
      var el = this._image = this.options.canvas;
      L.DomUtil.addClass(el, 'leaflet-image-layer');
      if (this._zoomAnimated) { L.DomUtil.addClass(el, 'leaflet-zoom-animated'); }
      if (this.options.className) { L.DomUtil.addClass(el, this.options.className); }
      el.onselectstart = L.Util.falseFn;
      el.onmousemove = L.Util.falseFn;
      if (this.options.zIndex != null) { this._updateZIndex(); }
    }
  });

  function quanEsVegi(id, fn) {
    var el = $(id), fet = false;
    function go() { if (!fet) { fet = true; fn(); } }
    if (!('IntersectionObserver' in window)) { go(); return; }
    var io = new IntersectionObserver(function (e) { if (e.some(function (x) { return x.isIntersecting; })) { io.disconnect(); go(); } }, { rootMargin: '400px 0px' });
    io.observe(el);
  }

  function carregaImatge(u) {
    return new Promise(function (ok, ko) {
      var im = new Image();
      im.onload = function () { ok(im); };
      im.onerror = ko;
      im.src = u;
    });
  }

  function init() {
    var ample = Math.min(window.innerWidth, screen.width || 9999) >= 700 ? '2000' : '1000';
    json('dades/cota/hipsometria.json').then(function (hh) {
      H = hh;
      return Promise.all([
        carregaImatge(H.mapes[ample]),
        json('dades/actual.json').catch(function () { return null; }),
        json('dades/zones.geojson')
      ]);
    }).then(function (r) {
      actual = r[1]; zones = r[2];
      preparaPixels(r[0]);
      preparaControls();
      creaMapa();
      S.llest = true;
      actualitza();
      if (S.pendentZona) { triaZona(S.pendentZona.zona, S.pendentZona.cota); S.pendentZona = null; }
    }).catch(function (e) {
      if (window.console) { console.warn('simulador', e); }
      $('sim-mapa').innerHTML = '<p class="carregant error">No s\'ha pogut carregar el relleu.</p>';
    });
  }

  function preparaPixels(im) {
    w = im.naturalWidth; h = im.naturalHeight;
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(im, 0, 0);
    var d = x.getImageData(0, 0, w, h).data, n = w * h;
    alt = new Int16Array(n); ori = new Uint8Array(n); zon = new Uint8Array(n);
    for (var i = 0, j = 0; i < n; i++, j += 4) {
      var v = d[j];
      alt[i] = v ? H.base + (v - 1) * H.pas : -1;
      ori[i] = d[j + 1];
      zon[i] = d[j + 2];
    }
    cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    ctx = cv.getContext('2d');
    img = ctx.createImageData(w, h);
  }

  function nomZona(z) { return z === TOT ? 'Tot el Pirineu català' : z; }
  function idZona(nom) {
    if (nom === TOT) { return 0; }
    for (var i = 0; i < zones.features.length; i++) { if (zones.features[i].properties.nom === nom) { return i + 1; } }
    return 0;
  }

  function preparaControls() {
    var sel = $('sim-zona');
    sel.add(new Option(nomZona(TOT), TOT));
    zones.features.forEach(function (f) { sel.add(new Option(f.properties.nom, f.properties.nom)); });
    sel.addEventListener('change', function () { triaZona(this.value); });
    $('sim-cota').addEventListener('input', function () { aturaAnim(); S.cota = Number(this.value); actualitza(); });
    $('sim-dif').addEventListener('input', function () { S.dif = Number(this.value); actualitza(); });
    $('sim-avui').addEventListener('click', cotaAvui);
    $('sim-neva').addEventListener('click', fesNevar);
    $('sim-real').addEventListener('change', function () { S.real = this.checked; capaRealOnOff(); pinta(); });
    if (!(actual && actual.mapa && actual.mapa.capes && window.capaNeu)) { $('sim-real').parentNode.hidden = true; }
    document.addEventListener('canvitema', function () { pinta(); hipso(); });
    var ampAnt = 0;
    window.addEventListener('resize', function () { var a = $('sim-hipso').clientWidth; if (S.llest && a !== ampAnt) { ampAnt = a; hipso(); } });
  }

  function creaMapa() {
    var el = $('sim-mapa'); el.innerHTML = '';
    mapa = L.map(el, { scrollWheelZoom: false, zoomSnap: 0.25, maxZoom: 15 });
    if (window.mapaDosDits) { window.mapaDosDits(mapa); }   // creat abans de DOMContentLoaded, comu.js no el veu: al mòbil quedava sense ⤢ i es movia amb un dit
    var topo = new window.TopoNet(ICGC + 'topografic/MON3857NW/{z}/{x}/{y}.png', { maxZoom: 18, attribution: window.credit('icgc-mapa') }).addTo(mapa);
    if (window.mascaraAmbit) { window.mascaraAmbit(mapa, zones); }   // fora de les zones, vel gris (comu.js)
    if (window.opcioOrto) { window.opcioOrto(mapa, topo); }   // topogràfic o ortofoto (comu.js)
    capa = new CapaCanvas('', H.limits, { canvas: cv, className: 'sim-capa', attribution: window.credit('dem') }).addTo(mapa);
    capaZones = L.geoJSON(zones, {
      style: function () { return { color: fosc() ? '#9aabc2' : '#46526a', weight: 1, opacity: 0.7, fill: false }; },
      interactive: false
    }).addTo(mapa);
    mapa.fitBounds(capaZones.getBounds(), { padding: [6, 6] });
    mapa.on('click', clicMapa);
  }

  // La imatge que toca a la zona triada: les de l'est en poden tenir una de més nova (actual.est, comu.js vistaZona)
  function vista() { return window.vistaZona(actual, S.zona); }
  // Amb tota l'àrea, el mapa ensenya l'est de la seva imatge, com a la portada; el total és d'una sola i en diu la data (xifres)
  function notaTot() { return S.zona === TOT && window.notaEst ? window.notaEst(actual) : null; }
  function mapaReal() { return actual && (notaTot() && actual.est.mapa || window.mapaDeZona(actual, S.zona)); }
  function capaRealOnOff() {
    var m = mapaReal(), nota = notaTot();
    if (capaReal && capaReal.deMapa !== m) { mapa.removeLayer(capaReal); capaReal = null; }
    if (S.real && !capaReal && m) {
      capaReal = window.capaNeu(m, { opacity: 0.85, className: 'capa-neu', attribution: window.credit('s2') });
      capaReal.deMapa = m;
    }
    if (capaReal) { if (S.real) { capaReal.addTo(mapa); } else { mapa.removeLayer(capaReal); } }
    document.querySelector('.sim-ll-real').hidden = !S.real;
    if (m) { $('sim-data-real').textContent = dataCat(nota ? actual.data : m.data || actual.data); }
    posaNota($('sim-data-real'), nota && '; ' + nota.curta);
    $('sim-mapa').classList.toggle('amb-real', S.real);
  }

  function posaNota(el, nota) {   // en un <span> a part: la resta del text la tradueix i18n/idioma.js
    if (nota) { var n = document.createElement('span'); n.setAttribute('translate', 'no'); n.textContent = nota; el.appendChild(n); }
  }

  function triaZona(nom, cota) {
    if (!S.llest) { S.pendentZona = { zona: nom, cota: cota }; return; }
    S.zona = nom; $('sim-zona').value = nom;
    if (cota != null) { aturaAnim(); S.cota = Math.max(600, Math.min(3100, cota)); $('sim-cota').value = S.cota; }
    var id = idZona(nom);
    var b = id ? L.geoJSON(zones.features[id - 1]).getBounds() : capaZones.getBounds();
    mapa.flyToBounds(b, { padding: [6, 6], duration: 0.6 });
    capaZones.setStyle(function (f) {
      var tria = id && f.properties.nom === nom;
      return { color: tria ? (fosc() ? '#ffb46b' : '#c2410c') : (fosc() ? '#9aabc2' : '#46526a'), weight: tria ? 2.5 : 1, opacity: tria ? 1 : 0.6, fill: false };
    });
    actualitza();
  }

  // Cota per orientació: obaga més baixa, solana més alta
  function cotes() { return [S.cota, S.cota - S.dif, S.cota + S.dif]; }

  function actualitza() {
    if (!S.llest) { return; }
    $('sim-cota-v').textContent = nf(S.cota) + '\u00a0m';
    $('sim-dif-v').textContent = S.dif ? '−' + nf(S.dif) + ' / +' + nf(S.dif) + '\u00a0m' : 'igual';
    if (!pendent) { pendent = true; requestAnimationFrame(function () { pendent = false; pinta(); xifres(); }); }
  }

  function pinta() {
    if (!S.llest) { return; }
    var c = cotes(), id = idZona(S.zona), f = fosc();
    // ABGR (little-endian) en un Uint32Array
    // taronja si es mostra la neu real (blava) a sobre; si no, blau
    var sim = S.real ? (f ? 0xb20f8cf9 : 0x9e1673f9) : (f ? 0xd9ffc28a : 0xd6eb6f1f);
    var fora = f ? 0x33000000 : 0x1f1d2330;   // vel suau fora de la zona triada
    var px = new Uint32Array(img.data.buffer), n = alt.length;
    for (var i = 0; i < n; i++) {
      var a = alt[i];
      if (a < 0) { px[i] = 0; continue; }
      if (id && zon[i] !== id) { px[i] = fora; continue; }
      px[i] = a >= c[ori[i]] ? sim : 0;
    }
    ctx.putImageData(img, 0, 0);
  }

  function superficie(nom) {
    var z = H.zones[nom], c = cotes(), tot = 0, neu = 0;
    [['resta', 0], ['N', 1], ['S', 2]].forEach(function (k) {
      var v = z[k[0]], i0 = Math.ceil((c[k[1]] - H.base) / H.pas);
      for (var i = 0; i < v.length; i++) { tot += v[i]; if (i >= i0) { neu += v[i]; } }
    });
    return { tot: tot, neu: neu };
  }

  function xifres() {
    var s = superficie(S.zona), pct = s.tot ? 100 * s.neu / s.tot : 0;
    $('sim-km').innerHTML = km2(s.neu) + '<span class="unitat"> km²</span>';
    $('sim-km-d').textContent = 'per sobre de ' + nf(S.cota) + '\u00a0m' + (S.dif ? ' (obagues ' + nf(S.cota - S.dif) + '\u00a0m, solanes ' + nf(S.cota + S.dif) + '\u00a0m)' : '');
    $('sim-pct').innerHTML = nf(pct, pct < 10 ? 1 : 0) + '<span class="unitat"> %</span>';
    $('sim-pct-d').textContent = 'de ' + km2(s.tot) + '\u00a0km² ' + (S.zona === TOT ? 'de tot el Pirineu català' : 'de la zona');
    var a = vista(), o = a && a.zones && a.zones[S.zona];
    if (capaReal) { capaRealOnOff(); }   // la capa i la data de la zona triada
    if (o && o.neu_obs_ha != null) {
      $('sim-obs').innerHTML = km2(o.neu_obs_ha) + '<span class="unitat"> km²</span>';
      var nota = notaTot();   // el total no és el del mapa, que porta l'est nou: la frase sencera
      $('sim-obs-d').textContent = 'nevats ' + (nota ? 'a la imatge ' + dEl('del', dataCat(a.data)) : dEl('el', dataCat(a.data))) + (o.cota ? ', cota ' + nf(window.cota50(o.cota)) + '\u00a0m' : ', sense cota fiable') + (o.pct_sense_dades > 20 ? ' (' + nf(o.pct_sense_dades) + '\u00a0% tapat per núvols)' : '') + (nota ? '.' : '');
      posaNota($('sim-obs-d'), nota && ' ' + nota.frase);
    } else {
      $('sim-obs').textContent = '–'; $('sim-obs-d').textContent = '';
    }
    var b = $('sim-avui');
    b.hidden = !(o && o.cota);   // sense cota calculable no hi ha res per posar: «Segons el satèl·lit» ja ho diu
    b.title = b.hidden ? '' : 'Posa la cota que va veure el satèl·lit ' + dEl('el', dataCat(a.data));
    hipso();
  }

  // Gràfic hipsomètric: superfície per franja de 100 m, part nevada en blau
  function hipso() {
    var z = H.zones[S.zona], c = cotes(), f = fosc();
    var fr = [], max = 0, n = z.resta.length, prim = Math.floor(H.base / 100);
    for (var j = 0; j < n; j++) {
      var a = H.base + j * H.pas, k = Math.floor(a / 100) - prim;
      if (!fr[k]) { fr[k] = { alt: (k + prim) * 100, tot: 0, neu: 0 }; }
      [['resta', 0], ['N', 1], ['S', 2]].forEach(function (o) {
        var v = z[o[0]][j]; fr[k].tot += v;
        if (a >= c[o[1]]) { fr[k].neu += v; }
      });
    }
    // Retalla les franges buides dels extrems
    while (fr.length && fr[0].tot < 1) { fr.shift(); }
    while (fr.length && fr[fr.length - 1].tot < 1) { fr.pop(); }
    fr.forEach(function (x) { if (x.tot > max) { max = x.tot; } });
    var W = Math.max(300, $('sim-hipso').clientWidth || 640), Hh = 190, ml = 8, mb = 26, mt = 12, bw = (W - ml * 2) / fr.length;
    var col = f ? '#5aa2ff' : '#1f6feb', gris = f ? 'rgba(154,171,194,.28)' : 'rgba(91,100,117,.2)', txt = f ? '#9aabc2' : '#5b6475', ta = f ? '#ffb46b' : '#c2410c';
    var svg = '<svg viewBox="0 0 ' + W + ' ' + Hh + '">', cada = bw * 5 < 52 ? 1000 : 500;
    fr.forEach(function (x, k) {
      var hx = (Hh - mb - mt) * x.tot / max, hn = (Hh - mb - mt) * x.neu / max, X = ml + k * bw;
      svg += '<g><title>' + nf(x.alt) + '–' + nf(x.alt + 100) + '\u00a0m: ' + km2(x.tot) + '\u00a0km², ' + km2(x.neu) + '\u00a0km² nevats</title>' +
        '<rect x="' + (X + 0.5).toFixed(1) + '" y="' + (Hh - mb - hx).toFixed(1) + '" width="' + Math.max(1, bw - 1).toFixed(1) + '" height="' + hx.toFixed(1) + '" fill="' + gris + '"/>' +
        (hn > 0 ? '<rect x="' + (X + 0.5).toFixed(1) + '" y="' + (Hh - mb - hn).toFixed(1) + '" width="' + Math.max(1, bw - 1).toFixed(1) + '" height="' + hn.toFixed(1) + '" fill="' + col + '"/>' : '') + '</g>';
      if (x.alt % cada === 0 && X > 24 && X < W - 24) { svg += '<text x="' + X.toFixed(1) + '" y="' + (Hh - 8) + '" font-size="11" fill="' + txt + '" text-anchor="middle">' + nf(x.alt) + '\u00a0m</text>'; }
    });
    if (fr.length) {
      var xc = ml + (S.cota - fr[0].alt) / 100 * bw;
      if (xc >= ml && xc <= W - ml) {
        svg += '<line x1="' + xc.toFixed(1) + '" x2="' + xc.toFixed(1) + '" y1="' + (mt - 6) + '" y2="' + (Hh - mb) + '" stroke="' + ta + '" stroke-width="2" stroke-dasharray="4 3"/>';
      }
    }
    svg += '</svg>';
    $('sim-hipso').innerHTML = svg;
  }

  function clicMapa(e) {
    var ll = e.latlng, L0 = H.limits;
    var x = Math.floor((ll.lng - L0[0][1]) / (L0[1][1] - L0[0][1]) * w);
    var y = Math.floor((mercY(L0[1][0]) - mercY(ll.lat)) / (mercY(L0[1][0]) - mercY(L0[0][0])) * h);
    if (x < 0 || y < 0 || x >= w || y >= h) { return; }
    var i = y * w + x, a = alt[i];
    if (a < 0) { L.popup().setLatLng(ll).setContent('Fora de les zones del simulador').openOn(mapa); return; }
    var o = ori[i], c = cotes()[o], z = zones.features[zon[i] - 1];
    var sim = function (h) { return h >= c ? '❄ Amb aquesta cota, hi hauria neu' : 'Amb aquesta cota, sense neu (cal baixar ' + nf(Math.ceil((c - h) / 10) * 10) + '\u00a0m més)'; };
    // Amb punt.js: altitud, pendent i neu real d'avui al punt (relleu de 30 m), més la simulació amb aquesta mateixa altitud
    if (window.Punt) { window.Punt.popup(mapa, ll, { extraFn: function (p) { return '<span class="punt-sim">' + sim(p.alt != null ? p.alt : a) + '</span>'; } }); return; }
    var t = '<b>≈\u00a0' + nf(Math.round(a / 10) * 10) + '\u00a0m</b>' + (o === 1 ? ' · obaga' : o === 2 ? ' · solana' : '') +
      (z ? '<br>' + z.properties.nom : '') + '<br>' + sim(a);
    L.popup().setLatLng(ll).setContent(t).openOn(mapa);
  }

  function cotaAvui() {
    var a = vista(), o = a && a.zones && a.zones[S.zona];
    if (!o || !o.cota) { return; }
    aturaAnim();
    var or = o.orient || {}, n = or.N && or.N.cota, e = or.E && or.E.cota, w2 = or.O && or.O.cota;
    var mig = e && w2 ? (e + w2) / 2 : (e || w2 || o.cota);
    var d = n ? Math.max(0, Math.min(500, Math.round((mig - n) / 10) * 10)) : 0;
    S.cota = window.cota50(o.cota); S.dif = d;
    $('sim-cota').value = S.cota; $('sim-dif').value = S.dif;
    if (!S.real && actual.mapa && window.capaNeu) { S.real = true; $('sim-real').checked = true; capaRealOnOff(); }
    actualitza();
  }

  // ▶ Fes nevar: la cota baixa des dels cims fins a la cota triada
  function aturaAnim() { if (anim) { cancelAnimationFrame(anim.raf); anim = null; $('sim-neva').textContent = '▶ Fes nevar'; } }
  function fesNevar() {
    if (anim) { aturaAnim(); return; }
    var fi = S.cota, ini = 3100, t0 = null;
    if (fi >= ini - 50) { fi = 1500; }
    var dur = Math.max(1200, 2600 * (ini - fi) / 2000);
    $('sim-neva').textContent = '■ Atura';
    anim = { raf: 0 };
    function pas(t) {
      if (!anim) { return; }
      if (t0 == null) { t0 = t; }
      var k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 2);
      S.cota = Math.round((ini - (ini - fi) * e) / 10) * 10;
      $('sim-cota').value = S.cota;
      actualitza();
      if (k < 1) { anim.raf = requestAnimationFrame(pas); } else { anim = null; $('sim-neva').textContent = '▶ Fes nevar'; }
    }
    anim.raf = requestAnimationFrame(pas);
  }

  if ($('simulador')) { quanEsVegi('simulador', init); }
})();
