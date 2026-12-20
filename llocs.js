// Pàgines dels cims i de les estacions (cims/*.html, estacions/*.html, generades per scripts/llocs.py):
// el mapa petit amb la neu de l'última imatge Sentinel-2 (la mateixa capa que la resta del web) i, a les estacions, les pistes;
// l'estrella «El meu racó»; el gràfic de la temporada (es dibuixa en aparèixer, apropat a principi de temporada, etiqueta a cada punt);
// l'indicador que s'omple i les barres per altitud que creixen. Les animacions no canvien cap xifra: la pàgina ja les porta escrites.
(function () {
  'use strict';
  var L0 = window.LLOC;
  var mou = !window.matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window;
  if (mou) { document.documentElement.classList.add('ll-anima'); }

  // ---------- El meu racó (raco.js): la mateixa estrella que la fitxa d'A la muntanya ----------
  if (L0 && window.Raco && L0.id) {
    window.Raco.boto(document.getElementById('ll-raco'), function () {
      return { t: 'lloc', id: L0.id, hash: null, tipus: L0.tipus, nom: L0.nom, pct: L0.pct, data: L0.data };
    });
  }

  // ---------- Coses que s'animen quan entren a la pantalla ----------
  function quanEsVegi(el, fn, llindar) {
    if (!el) { return; }
    if (!mou) { fn(el); return; }
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (x) { if (x.isIntersecting) { io.disconnect(); fn(el); } });
    }, { threshold: llindar == null ? 0.35 : llindar });
    io.observe(el);
  }
  // Indicador: l'arc s'omple i el número compta fins al valor exacte de la pàgina
  var ind = document.querySelector('.m-indicador'), txt = ind && ind.querySelector('.m-pct');
  if (ind && mou) {
    var fi = parseInt(txt.textContent, 10), orig = txt.textContent;
    if (isFinite(fi) && fi > 0) {
      ind.classList.add('ll-buit');
      txt.textContent = '0 %';
      quanEsVegi(ind, function () {
        setTimeout(function () { ind.classList.remove('ll-buit'); }, 40);
        var t0 = null;
        (function pas(t) {
          if (t0 === null) { t0 = t; }
          var k = Math.min((t - t0) / 900, 1), e = 1 - Math.pow(1 - k, 3);
          txt.textContent = k < 1 ? Math.round(fi * e) + '\u00a0%' : orig;
          if (k < 1) { requestAnimationFrame(pas); }
        })(performance.now());
      }, 0.2);
    }
  }
  [].forEach.call(document.querySelectorAll('.ll-barres'), function (b) { quanEsVegi(b, function () { b.classList.add('vista'); }); });
  [].forEach.call(document.querySelectorAll('.ll-temp-caixa'), function (c) { quanEsVegi(c, function () { c.classList.add('vista'); }); });
  var tall = document.querySelector('.ll-postal-tall');
  var foto = tall && tall.querySelector('img');
  if (foto) { if (foto.complete && foto.naturalWidth) { foto.classList.add('carregada'); } else { foto.addEventListener('load', function () { foto.classList.add('carregada'); }); } }
  quanEsVegi(tall, function () { tall.classList.add('vista'); }, 0.15);

  // ---------- Gràfic de la temporada: zoom i etiqueta de cada punt ----------
  [].forEach.call(document.querySelectorAll('.ll-temp-caixa'), function (caixa) {
    var bz = caixa.querySelector('.ll-boto-zoom'), tip = caixa.querySelector('.ll-tip');
    if (bz) {
      bz.addEventListener('click', function () {
        var tota = bz.getAttribute('aria-pressed') !== 'true';
        bz.setAttribute('aria-pressed', tota ? 'true' : 'false');
        bz.textContent = bz.getAttribute(tota ? 'data-apropa' : 'data-tota');
        caixa.querySelector('.ll-zoom').toggleAttribute('hidden', tota);
        caixa.querySelector('.ll-tota').toggleAttribute('hidden', !tota);
        amaga();
      });
    }
    function amaga() { tip.hidden = true; [].forEach.call(caixa.querySelectorAll('.ll-sel'), function (c) { c.classList.remove('ll-sel'); }); }
    function mostra(ev) {
      var svg = ev.target.closest && ev.target.closest('svg.ll-temp');
      if (!svg) { amaga(); return; }
      var r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal, x = (ev.clientX - r.left) / r.width * vb.width;
      var punts = svg.querySelectorAll('circle[data-t]'), millor = null, dm = 1e9;
      [].forEach.call(punts, function (c) { var d = Math.abs(c.cx.baseVal.value - x); if (d < dm) { dm = d; millor = c; } });
      if (!millor || dm > 40) { amaga(); return; }
      amaga();
      millor.classList.add('ll-sel');
      tip.textContent = millor.getAttribute('data-t');
      tip.hidden = false;
      tip.style.left = '0px';   // mesura l'amplada sense la posició anterior (al mòbil l'etiqueta pot ocupar dues línies)
      var cr = caixa.getBoundingClientRect(), px = r.left - cr.left + millor.cx.baseVal.value / vb.width * r.width,
          py = r.top - cr.top + millor.cy.baseVal.value / vb.height * r.height;
      var w = tip.offsetWidth;
      tip.style.left = Math.max(0, Math.min(cr.width - w, px - w / 2)) + 'px';
      tip.style.top = (py - tip.offsetHeight - 12 < 0 ? py + 14 : py - tip.offsetHeight - 12) + 'px';
    }
    caixa.addEventListener('pointermove', mostra);
    caixa.addEventListener('pointerdown', mostra);
    caixa.addEventListener('pointerleave', function (ev) { if (ev.pointerType === 'mouse') { amaga(); } });
    // Amb el dit no hi ha «sortir» del gràfic: tocar qualsevol altre lloc de la pàgina amaga l'etiqueta
    document.addEventListener('pointerdown', function (ev) { if (ev.pointerType !== 'mouse' && !tip.hidden && !caixa.contains(ev.target)) { amaga(); } }, true);
  });

  // ---------- GPX amb la neu d'avui (gpx-neu.js): els mateixos estats de cada tram de 25 m que el perfil i el mapa ----------
  var bg = document.querySelector('a[data-gpx-neu]');
  if (bg && L0 && L0.tipus === 'ruta' && L0.a && L0.e) {
    bg.addEventListener('click', function (ev) {
      ev.preventDefault();
      var NOM = { n: 'neu', c: 'clapes', s: 'sense', v: 'nuvol', f: 'fora' };
      var punts = L0.m.map(function (q, i) { return { lat: q[0], lon: q[1], alt: L0.a[i], d: L0.pas[i], pmax: L0.p[i], neu: NOM[L0.e[i]] || 'fora' }; });
      var calca = null;
      if (L0.calca) { punts.forEach(function (p) { if (!calca && p.d >= L0.calca.d) { calca = { lat: p.lat, lon: p.lon, alt: L0.calca.alt }; } }); }
      var fes = function () { window.GpxNeu.desa({ nom: L0.nom, data: L0.data, punts: punts, calca: calca, fitxer: bg.getAttribute('data-gpx-neu') }); };
      if (window.GpxNeu) { fes(); return; }
      var sc = document.createElement('script'); sc.src = 'gpx-neu.js?v=2'; sc.onload = fes;
      sc.onerror = function () { location.href = bg.getAttribute('href'); };
      document.head.appendChild(sc);
    });
  }

  // ---------- Perill d'allaus de la zona de la ruta (butlletí BPA de l'ICGC, el d'avui; com muntanya-seccions.js) ----------
  var bpa = document.getElementById('rt-bpa');
  if (bpa && L0) {
    var norm = function (t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, ''); };
    var GR = { 1: '#ccff66', 2: '#ffff00', 3: '#ff9900', 4: '#ff0000', 5: '#000000' };
    var valor = bpa.querySelector('.valor'), zona = norm(bpa.getAttribute('data-zona')).slice(0, 8);
    var avui = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
    fetch('https://bpa.icgc.cat/api/apiext/butlletiglobal?id=512&values=' + avui + ';1').then(function (r) { return r.json(); }).then(function (llista) {
      var z = (llista || []).filter(function (x) { return norm(x.nom_zona).slice(0, 8) === zona; })[0];
      var g = z ? Number(z.grau_perill_primari) || 0 : 0;
      valor.innerHTML = '';
      if (g) {
        // El grau dins d'un quadrat del color oficial (com a la fitxa d'A la muntanya), i el nom al costat
        var b = document.createElement('i'); b.className = 'rt-grau rt-grau-n g' + g; b.style.background = GR[g]; b.textContent = g; if (g === 5) { b.style.outline = '2px solid #e11d48'; }
        valor.appendChild(b);
        valor.appendChild(document.createTextNode(String(L0.graus[g]).replace(/^\s*\d\s*·\s*/, '')));
      } else { valor.textContent = z ? L0.sense_grau : L0.no_bpa; }
    }).catch(function () { valor.textContent = L0.no_bpa; });
  }

  // ---------- Mapa ----------
  var el = document.getElementById('ll-mapa');
  if (!L0 || !el || !window.L) { if (el) { el.classList.remove('espera'); } return; }
  var ICGC = 'https://geoserveis.icgc.cat/servei/catalunya/mapa-base/wmts/';
  var ATR = '© <a href="https://www.icgc.cat/" target="_blank" rel="noopener">ICGC</a>, © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
  var mapa = L.map(el, { scrollWheelZoom: false, zoomSnap: 0.25, maxZoom: 16 });
  if (window.mapaDosDits) { window.mapaDosDits(mapa); }   // al mòbil, un dit fa scroll de la pàgina (comu.js)
  var fons = L.tileLayer(ICGC + 'topografic-gris/MON3857NW/{z}/{x}/{y}.png', { maxZoom: 18, attribution: ATR }).addTo(mapa);
  if (window.mascaraAmbit) { window.mascaraAmbit(mapa); }   // fora de les zones, el fons en gris (comu.js)
  // Esquelet: el requadre brilla fins que arriba el fons del mapa (o 8 s)
  function llest() { el.classList.remove('espera'); }
  fons.once('load', llest); setTimeout(llest, 8000);
  if (L0.m) { mapa.fitBounds(L0.m, { padding: [18, 18] }); } else if (L0.caixa) { mapa.fitBounds(L0.caixa, { padding: [18, 18] }); } else { mapa.setView([L0.lat, L0.lon], 13.5); }
  fetch('dades/actual.json').then(function (r) { return r.json(); }).then(function (a) {
    // Sense núvols a l'àmbit, la llegenda no n'anuncia
    if (a.visible >= 100) { document.querySelectorAll('.llegenda-neu .ln-nuvol').forEach(function (i) { i.parentNode.hidden = true; }); }
    if (a.mapa && a.mapa.capes && window.capaNeu) {
      // De prop, la neu una mica transparent: s'hi han de llegir el relleu i els noms
      window.capaNeu(a.mapa, { opacity: 0.62, className: 'capa-neu', attribution: 'Neu: Sentinel-2 © Copernicus' }).addTo(mapa);
    }
  }).catch(function () {});
  if (L0.tipus === 'ruta') {
    // Traçat pintat amb la neu de cada mostra de 25 m (la mateixa que el perfil), sobre un contorn fosc perquè es llegeixi damunt la neu
    L.polyline(L0.m, { color: '#0b1d33', weight: 6, opacity: 0.55, interactive: false }).addTo(mapa);
    var i = 0;
    while (i < L0.m.length - 1) {
      var k = L0.e[i], j = i;
      while (j < L0.m.length - 1 && L0.e[j] === k) { j++; }
      L.polyline(L0.m.slice(i, j + 1), { color: L0.colors[k], weight: 3.5, opacity: 1, interactive: false }).addTo(mapa);
      i = j;
    }
    L.circleMarker(L0.m[0], { radius: 6, weight: 2, color: '#fff', fillColor: '#16a34a', fillOpacity: 1 }).addTo(mapa);
    L.circleMarker(L0.m[L0.m.length - 1], { radius: 6, weight: 2, color: '#fff', fillColor: '#12345f', fillOpacity: 1 }).addTo(mapa);
  } else if (L0.tipus === 'cim') {
    // El cim i el seu radi de 500 m en taronja, com a la fitxa d'A la muntanya (el blau marí no es veia en mode fosc ni sobre la neu)
    L.circle([L0.lat, L0.lon], { radius: 500, color: '#f97316', weight: 2, fill: false, dashArray: '5 5', className: 'll-radi' }).addTo(mapa);
    L.circleMarker([L0.lat, L0.lon], { radius: 7, weight: 2, color: '#fff', fillColor: '#f97316', fillOpacity: 1 }).addTo(mapa);
  } else {
    fetch('dades/pistes/' + L0.id + '.json').then(function (r) { return r.json(); }).then(function (ls) {
      L.polyline(ls, { color: '#d9363e', weight: 2, opacity: 0.85, interactive: false }).addTo(mapa);
    }).catch(function () {});
  }
  // Toca qualsevol punt: altitud, pendent, orientació i neu (punt.js), com a la resta de mapes
  if (window.Punt) { window.Punt.activa(mapa); }
})();
