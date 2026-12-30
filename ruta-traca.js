// Planifica la sortida: traçat automàtic de la ruta sobre el mapa (com Komoot o CalTopo).
// El primer toc és l'inici; cada toc següent afegeix un punt de control i el tram fins allà el calcula el Web Worker
// de l'encaminador (ruta-encaminador.js) seguint camins, o va en línia recta si es demana. Els punts s'arrosseguen
// (també amb el dit), la línia s'arrossega per inserir-hi un punt i tot es pot desfer i refer.
// L'estat (només els punts de control, codificats amb l'algoritme de polilínia de Google, precisió 1e-5) es desa a
// l'adreça (#traca=…) i al localStorage: una ruta dibuixada es comparteix amb l'enllaç.
//
//   var t = RutaTraca.activa(mapa, { barra: element, worker: 'ruta-encaminador.js?v=3', base: '',
//                                    desnivell: function (punts [{lat, lon}]) -> Promise<{puja, baixa}|null>,
//                                    analitza: function (punts [{lat, lon}], info) {} });
//   RutaTraca.desactiva(); RutaTraca.actiu(); RutaTraca.enllac(); RutaTraca.geometria(); RutaTraca.esborra();
(function () {
  'use strict';
  var HASH_INICIAL = location.hash;   // es llegeix ara: muntanya.js pot canviar el hash abans que el mapa existeixi
  var CLAU = 'ruta-traca';
  var COLOR = '#ea580c';
  var MAX_DESFER = 200;
  var TEMPS_MAX = 20000;   // ms: si l'encaminador no respon, el tram va en línia recta

  // ---------- Icones de línia (24 × 24, el traç és el color del text) ----------
  function ic(d) { return '<svg class="ic-linia" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="' + d + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'; }
  var IC = {
    cami: ic('M8 18h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7M6 16a2 2 0 1 0 0 4a2 2 0 1 0 0-4M18 4a2 2 0 1 0 0 4a2 2 0 1 0 0-4'),
    recte: ic('M5 19 19 5M5 19h.01M19 5h.01'),
    esqui: ic('M4 15l15-9M5 19l15-9M18 4.5l2.5 1.5M19 8.5l2 1.2'),
    peu: ic('M8 21l2-7-3-2 1-5 4 2 3 4M10 7l-3 4M12 14l3 7M12.5 4.5a1.5 1.5 0 1 0 0-.01'),
    desfes: ic('M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11'),
    refes: ic('M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13'),
    inverteix: ic('M7 20V4M3 8l4-4 4 4M17 4v16M13 16l4 4 4-4'),
    cercle: ic('M20 12a8 8 0 1 1-2.4-5.7M20 4v5h-5'),
    esborra: ic('M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3'),
    enllac: ic('M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1'),
    analitza: ic('M4 19h16M7 16l4-5 3 3 5-7'),
    treu: ic('M6 6l12 12M18 6 6 18'),
    afegeix: ic('M12 5v14M5 12h14')
  };

  // ---------- Utilitats ----------
  // Un formatador per idioma i decimals, desat a la mateixa funció (crear-ne un per xifra era lent al mòbil; mateix text)
  function nf(x, d) { d = d || 0; var k = 'ca-ES' + '|' + d, f = (nf.c || (nf.c = {}))[k] || (nf.c[k] = new Intl.NumberFormat('ca-ES', { minimumFractionDigits: d, maximumFractionDigits: d })); return f.format(Number(x)); }
  function km(m) { return m >= 10000 ? nf(m / 1000, 1) : nf(m / 1000, 2).replace(/0$/, ''); }   // com ruta.js
  function dist(a, b) {
    var r = Math.PI / 180, x = (b[1] - a[1]) * r * Math.cos((a[0] + b[0]) / 2 * r), y = (b[0] - a[0]) * r;
    return Math.sqrt(x * x + y * y) * 6371000;
  }
  function llarg(l) { var s = 0; for (var i = 1; i < l.length; i++) { s += dist(l[i - 1], l[i]); } return s; }
  function arrod(p) { return [Math.round(p[0] * 1e5) / 1e5, Math.round(p[1] * 1e5) / 1e5]; }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) { e.className = cls; } if (html != null) { e.innerHTML = html; } return e; }
  function boto(cls, icona, text, aria, curt) {
    var b = el('button', 'rt-boto ' + cls, icona + '<span class="rt-et">' + text + '</span>' + (curt ? '<span class="rt-curt" aria-hidden="true">' + curt + '</span>' : ''));
    b.type = 'button'; b.setAttribute('aria-label', aria || text); b.title = aria || text;
    return b;
  }
  var reduit = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var tactil = window.matchMedia ? window.matchMedia('(pointer: coarse)') : { matches: false };

  // ---------- Polilínia codificada (Google, precisió 1e5) ----------
  function codifica(punts) {
    var out = '', pl = 0, pn = 0;
    function num(v) { v = v < 0 ? ~(v << 1) : v << 1; while (v >= 0x20) { out += String.fromCharCode((0x20 | (v & 0x1f)) + 63); v >>= 5; } out += String.fromCharCode(v + 63); }
    punts.forEach(function (p) { var la = Math.round(p[0] * 1e5), lo = Math.round(p[1] * 1e5); num(la - pl); num(lo - pn); pl = la; pn = lo; });
    return out;
  }
  function descodifica(s) {
    var i = 0, la = 0, lo = 0, out = [];
    function num() { var r = 0, d = 0, b; do { if (i >= s.length) { throw new Error('polilínia'); } b = s.charCodeAt(i++) - 63; r |= (b & 0x1f) << d; d += 5; } while (b >= 0x20); return r & 1 ? ~(r >> 1) : r >> 1; }
    while (i < s.length) { la += num(); lo += num(); out.push([la / 1e5, lo / 1e5]); }
    return out;
  }
  function llegeixHash(h) {
    var m = /[#&]traca=([^&]+)/.exec(h || ''); if (!m) { return null; }
    try {
      var p = descodifica(decodeURIComponent(m[1])).filter(function (q) { return Math.abs(q[0]) <= 90 && Math.abs(q[1]) <= 180; });
      if (!p.length || p.length > 500) { return null; }
      var r = (/[#&]r=([cr]+)/.exec(h) || [])[1] || '', a = (/[#&]a=([ep])/.exec(h) || [])[1];
      return { p: p, m: p.slice(1).map(function (x, i) { return r[i] === 'r' ? 'recte' : 'cami'; }), a: a === 'p' ? 'peu' : 'esqui' };
    } catch (e) { return null; }
  }
  function textHash(s) {
    if (!s.p.length) { return ''; }
    var r = s.m.some(function (x) { return x === 'recte'; }) ? '&r=' + s.m.map(function (x) { return x === 'recte' ? 'r' : 'c'; }).join('') : '';
    return '#traca=' + encodeURIComponent(codifica(s.p)) + r + (s.a === 'peu' ? '&a=p' : '');
  }

  // ---------- Estat ----------
  // S.p: punts de control [[lat, lon]]; S.m: mode de cada tram ('cami' | 'recte'), un menys que punts; S.a: activitat
  var S = { p: [], m: [], a: 'esqui' }, modeNou = 'cami';
  var desfer = [], refer = [];
  var mapa = null, O = {}, actiu = false, delLink = false, escrites = {}, grup = null, UI = null, TIRA = null, sel = -1, menu = null, tMenu = 0, carregat = false;
  var marcadors = [], trams = [], arrossega = null;
  var cache = {}, nCache = 0, demanat = {}, perId = {}, seqId = 0, worker = null, workerMort = false, avisos = [];
  var tArr = 0, desn = { puja: null, baixa: null, clau: '' }, tDesn = 0, nDesn = 0, rafPendent = 0, analitzaQuanAcabi = false, nomRuta = null;

  function copia(s) { return { p: s.p.map(function (q) { return [q[0], q[1]]; }), m: s.m.slice(), a: s.a }; }
  function igual(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  // Tot canvi passa per aquí: desa l'estat d'abans a la pila de desfer
  function canvia(fn, nom) {
    var abans = copia(S);
    fn();
    nomRuta = nom || null;   // un canvi a mà treu el nom «Sortida – Destí»
    if (igual(abans, S)) { return; }
    desfer.push(abans); if (desfer.length > MAX_DESFER) { desfer.shift(); }
    refer = [];
    despres();
  }
  // Si la ruta canvia mentre «Analitza» espera els camins, ja no s'analitza sola: seria una altra ruta
  function despres() { analitzaQuanAcabi = false; delLink = false; sel = Math.min(sel, S.p.length - 1); pinta(); desa(); programaDesnivell(); barra(); }
  function fesDesfer() { if (!desfer.length) { return; } tancaMenu(); refer.push(copia(S)); S = desfer.pop(); despres(); anuncia('Desfet'); }
  function fesRefer() { if (!refer.length) { return; } tancaMenu(); desfer.push(copia(S)); S = refer.pop(); despres(); anuncia('Refet'); }

  // ---------- Desar: adreça i localStorage ----------
  function desa() {
    var h = textHash(S);
    // La ruta que algú ha compartit no trepitja el dibuix propi que hi havia desat fins que es retoca
    if (!delLink) { try { if (S.p.length) { localStorage.setItem(CLAU, JSON.stringify({ v: 1, t: h })); } else { localStorage.removeItem(CLAU); } } catch (e) { /* res */ } }
    if (O.hash === false || !history.replaceState) { return; }
    // Mentre es dibuixa, la ruta mana sobre el hash (p. ex. el del lloc que hi posa muntanya.js, que ja es desa a part)
    var ara = location.hash;
    if (h && ara !== h) { history.replaceState(history.state, '', location.pathname + location.search + h); escrites[location.hash] = true; }
    else if (!h && /^#traca=/.test(ara)) { history.replaceState(history.state, '', location.pathname + location.search + '#ruta'); }
  }
  function llegeixDesat() {
    var d = llegeixHash(HASH_INICIAL);
    if (d) { delLink = true; return d; }
    try { var j = JSON.parse(localStorage.getItem(CLAU) || 'null'); return j && j.t ? llegeixHash(j.t) : null; } catch (e) { return null; }
  }

  // ---------- Encaminador (Web Worker) ----------
  function clauTram(a, b, mode, act) { return mode === 'recte' ? 'r|' + a.join(',') + '|' + b.join(',') : act + '|' + a.join(',') + '|' + b.join(','); }
  // Avisos de l'encaminador (codis) en text
  var AVISOS = { 'sense-camins': 'En aquesta zona no hi ha dades de camins: el tram segueix el relleu.' };
  function textAvis(a) { return AVISOS[a] || (/^[a-z0-9-]+$/.test(String(a)) ? '' : String(a)); }
  function recte(a, b) { return { punts: [a, b], font: [], dist: dist(a, b), recte: true }; }
  function desaCache(k, v) {
    if (nCache > 600) { cache = {}; nCache = 0; }
    if (!cache[k]) { nCache++; }
    cache[k] = v;
  }
  function obreWorker() {
    if (worker || workerMort) { return worker; }
    try {
      worker = new Worker(O.worker || 'ruta-encaminador.js?v=3');
      worker.onmessage = function (e) { rep(e.data); };
      worker.onerror = function (e) { if (e && e.preventDefault) { e.preventDefault(); } mortWorker(); };
    } catch (e) { mortWorker(); }
    return worker;
  }
  function mortWorker() {
    workerMort = true;
    if (worker) { try { worker.terminate(); } catch (e) { /* res */ } }
    worker = null;
    Object.keys(perId).forEach(function (id) { falla(perId[id], null); });
    avisa('No s\'ha pogut carregar el càlcul de camins: els trams van en línia recta.');
  }
  function demana(a, b, act) {
    var k = clauTram(a, b, 'cami', act);
    if (cache[k] || demanat[k]) { return; }
    if (!obreWorker()) { desaCache(k, falla1(a, b)); return; }
    var id = ++seqId, d = { k: k, a: a, b: b, id: id };
    demanat[k] = d; perId[id] = d;
    d.t = setTimeout(function () { if (perId[id]) { falla(d, 'El càlcul d\'un tram ha trigat massa: va en línia recta.'); } }, TEMPS_MAX);
    worker.postMessage({ tipus: 'ruta', id: id, punts: [{ lat: a[0], lon: a[1] }, { lat: b[0], lon: b[1] }], mode: act, camins: true, base: O.base || '' });
  }
  function falla1(a, b) { var r = recte(a, b); r.falla = true; return r; }
  function falla(d, txt) {
    clearTimeout(d.t); delete perId[d.id]; delete demanat[d.k];
    desaCache(d.k, falla1(d.a, d.b));
    if (txt && S.m.some(function (m, i) { return clauDe(i) === d.k; })) { avisa(txt); }   // no el d'un tram que ja s'ha desfet
    programaPinta();
  }
  function rep(m) {
    if (!m || m.tipus !== 'ruta') { return; }
    var d = perId[m.id]; if (!d) { return; }
    if (!m.ok || !m.trams || !m.trams[0] || !(m.trams[0].punts || []).length) {
      falla(d, m.error ? String(m.error).replace(/\.?$/, '.') + ' El tram va en línia recta.' : 'No s\'ha trobat cap camí per a un tram: va en línia recta.');
      return;
    }
    clearTimeout(d.t); delete perId[d.id]; delete demanat[d.k];
    var t = m.trams[0], pts = t.punts.map(function (q) { return [q[0], q[1]]; });
    // La línia comença i acaba exactament als punts de control (l'encaminador s'enganxa al camí més proper)
    if (dist(pts[0], d.a) > 0.5) { pts.unshift(d.a); }
    if (dist(pts[pts.length - 1], d.b) > 0.5) { pts.push(d.b); }
    desaCache(d.k, { punts: pts, font: Array.isArray(t.font) ? t.font : [], dist: llarg(pts), avisos: m.avisos || [] });
    if (m.avisos && m.avisos.length) { avisa(textAvis(m.avisos[0])); }
    programaPinta();
  }
  function geomTram(i) {
    var a = S.p[i], b = S.p[i + 1], k = clauTram(a, b, S.m[i], S.a);
    if (S.m[i] === 'recte') { if (!cache[k]) { desaCache(k, recte(a, b)); } return cache[k]; }
    if (cache[k]) { return cache[k]; }
    demana(a, b, S.a);
    return cache[k] || null;   // null = s'està calculant
  }
  function clauDe(i) { return clauTram(S.p[i], S.p[i + 1], S.m[i], S.a); }
  // Els trams de la ruta d'ara que encara es calculen (no els d'un punt que ja s'ha desfet)
  function pendents() { return S.m.filter(function (m, i) { return m !== 'recte' && !cache[clauDe(i)]; }).length; }

  // ---------- Dibuix al mapa ----------
  function iconaPunt(i, n) {
    var cls = i === 0 ? 'rt-ini' : i === n - 1 ? 'rt-fi' : 'rt-mig';
    if (n > 1 && i === n - 1 && dist(S.p[0], S.p[n - 1]) < 1) { cls = 'rt-fi rt-tancat'; }
    return L.divIcon({ className: 'rt-punt-ic ' + cls + (i === sel ? ' rt-sel' : ''), html: '<span class="rt-punt"></span>', iconSize: [44, 44], iconAnchor: [22, 22] });
  }
  function nomPunt(i, n) { return i === 0 ? 'Inici de la ruta' : i === n - 1 ? 'Final de la ruta' : 'Punt ' + (i + 1) + ' de ' + n; }
  function nouMarcador(i) {
    var mk = L.marker(S.p[i], { draggable: true, keyboard: true, autoPan: true, riseOnHover: true, bubblingMouseEvents: false });
    mk._rtI = i;
    mk.on('dragstart', function () {
      tancaMenu(); mk._rtArr = true;
      arrossega = { i: mk._rtI, abans: copia(S) };
      sel = mk._rtI;
    });
    mk.on('drag', function (e) { if (!arrossega) { return; } S.p[arrossega.i] = [e.latlng.lat, e.latlng.lng]; programaPinta(); });
    mk.on('dragend', function () {
      mk._rtArr = false; tArr = Date.now();
      if (!arrossega) { return; }
      var ab = arrossega.abans; arrossega = null;
      S.p[mk._rtI] = arrod([mk.getLatLng().lat, mk.getLatLng().lng]);
      if (!igual(ab, S)) { desfer.push(ab); if (desfer.length > MAX_DESFER) { desfer.shift(); } refer = []; }
      despres();
    });
    mk.on('click', function (e) {
      L.DomEvent.stop(e);
      // Amb només l'inici posat, un toc a prop (però no a sobre) és el segon punt: amb el mapa lluny, 44 px són uns quants quilòmetres
      var oe = e.originalEvent;
      if (S.p.length === 1 && oe && oe.clientX) {
        var r = mapa.getContainer().getBoundingClientRect(), q = L.point(oe.clientX - r.left, oe.clientY - r.top);
        if (q.distanceTo(mapa.latLngToContainerPoint(mk.getLatLng())) > 13) { var ll = mapa.containerPointToLatLng(q); clicMapa({ latlng: ll }); return; }
      }
      sel = mk._rtI; menuPunt(mk._rtI);
    });
    mk.on('add', function () { etiqueta(mk); });
    return mk;
  }
  function etiqueta(mk) {
    var e = mk.getElement(); if (!e) { return; }
    var n = S.p.length, i = mk._rtI;
    e.setAttribute('aria-label', nomPunt(i, n) + '. Arrossega\'l per moure\'l; prem Retorn per a més opcions o Supr per treure\'l.');
    e.title = nomPunt(i, n);
    if (!e._rtFocus) {
      e._rtFocus = true;
      e.addEventListener('focus', function () { sel = mk._rtI; });
      e.addEventListener('keydown', function (ev) {
        if (ev.key === 'Delete' || ev.key === 'Backspace') { ev.preventDefault(); ev.stopPropagation(); treuPunt(mk._rtI, true); }
      });
    }
  }
  function nouTram(i) {
    var t = {
      cas: L.polyline([], { color: '#fff', weight: 8, opacity: 0.9, interactive: false, lineCap: 'round', lineJoin: 'round' }),
      lin: L.polyline([], { color: COLOR, weight: 4.5, opacity: 1, interactive: false, lineCap: 'round', lineJoin: 'round' }),
      fora: L.polyline([], { color: '#fff', weight: 2, opacity: 0.95, dashArray: '1 7', interactive: false, lineCap: 'round' }),
      toc: L.polyline([], { color: '#000', weight: tactil.matches ? 22 : 14, opacity: 0, className: 'rt-toc', bubblingMouseEvents: false }),
      mig: L.marker([0, 0], { draggable: true, keyboard: false, zIndexOffset: -1000, bubblingMouseEvents: false,
        icon: L.divIcon({ className: 'rt-mig-ic', html: '<span class="rt-mig-pt"></span>', iconSize: [36, 36], iconAnchor: [18, 18] }) }),
      i: i, estat: '', geo: null
    };
    t.toc.on('click', function (e) { L.DomEvent.stop(e); if (t.arrossegat) { t.arrossegat = false; return; } menuTram(t.i, e.latlng); });
    t.toc.on('mousedown', function (e) { arrossegaLinia(t, e); });
    t.mig.on('dragstart', function () {
      tancaMenu(); t.mig._rtArr = true;
      var ll = t.mig.getLatLng();
      arrossega = { i: t.i + 1, abans: copia(S), mig: true };
      S.p.splice(t.i + 1, 0, [ll.lat, ll.lng]); S.m.splice(t.i, 0, S.m[t.i]);
      pinta();
    });
    t.mig.on('drag', function (e) { if (!arrossega) { return; } S.p[arrossega.i] = [e.latlng.lat, e.latlng.lng]; programaPinta(); });
    t.mig.on('dragend', function () {
      t.mig._rtArr = false; tArr = Date.now();
      if (!arrossega) { return; }
      var ab = arrossega.abans, i2 = arrossega.i; arrossega = null;
      S.p[i2] = arrod(S.p[i2]);
      desfer.push(ab); if (desfer.length > MAX_DESFER) { desfer.shift(); } refer = [];
      sel = i2; despres(); anuncia('Punt afegit');
    });
    t.mig.on('click', function (e) { L.DomEvent.stop(e); menuTram(t.i, t.mig.getLatLng()); });
    t.cas.addTo(grup); t.lin.addTo(grup); t.fora.addTo(grup); t.toc.addTo(grup);
    return t;
  }
  function treuTram(t) { [t.cas, t.lin, t.fora, t.toc, t.mig].forEach(function (l) { grup.removeLayer(l); }); }
  // Ordinador: arrossegar la línia insereix un punt al lloc (com a Google Maps). Al mòbil, el punt del mig de cada tram.
  function arrossegaLinia(t, e) {
    var oe = e.originalEvent;
    if (!oe || oe.button !== 0 || (oe.pointerType && oe.pointerType !== 'mouse') || arrossega) { return; }
    var x0 = oe.clientX, y0 = oe.clientY, mogut = false, abans = copia(S), i2 = t.i + 1, dragOn = mapa.dragging.enabled();
    if (dragOn) { mapa.dragging.disable(); }
    function mou(ev) {
      if (!mogut && Math.abs(ev.clientX - x0) + Math.abs(ev.clientY - y0) < 5) { return; }
      var ll = mapa.mouseEventToLatLng(ev);
      if (!mogut) { mogut = true; tancaMenu(); arrossega = { i: i2, abans: abans }; S.p.splice(i2, 0, [ll.lat, ll.lng]); S.m.splice(t.i, 0, S.m[t.i]); pinta(); }
      S.p[i2] = [ll.lat, ll.lng]; programaPinta();
    }
    function puja() {
      document.removeEventListener('mousemove', mou); document.removeEventListener('mouseup', puja);
      if (dragOn) { mapa.dragging.enable(); }
      if (!mogut) { return; }
      tArr = Date.now(); t.arrossegat = true; setTimeout(function () { t.arrossegat = false; }, 0);
      arrossega = null; S.p[i2] = arrod(S.p[i2]);
      desfer.push(abans); if (desfer.length > MAX_DESFER) { desfer.shift(); } refer = [];
      sel = i2; despres(); anuncia('Punt afegit');
    }
    document.addEventListener('mousemove', mou); document.addEventListener('mouseup', puja);
  }
  function programaPinta() {
    if (rafPendent) { return; }
    rafPendent = requestAnimationFrame(function () { rafPendent = 0; pinta(); if (!arrossega) { barra(); programaDesnivell(); } });
  }
  function migDe(l) {
    var tot = llarg(l), meitat = tot / 2, s = 0;
    for (var i = 1; i < l.length; i++) {
      var d = dist(l[i - 1], l[i]);
      if (s + d >= meitat && d > 0) { var f = (meitat - s) / d; return [l[i - 1][0] + (l[i][0] - l[i - 1][0]) * f, l[i - 1][1] + (l[i][1] - l[i - 1][1]) * f]; }
      s += d;
    }
    return l[0];
  }
  // Trossos fora de camí (font 'fora' o 'recte' dins d'un tram calculat): una línia de punts blancs sobre la ruta
  function trossosFora(g) {
    var out = [];
    (g.font || []).forEach(function (s) {
      if (s && (s.font === 'fora' || s.font === 'recte') && s.i1 > s.i0) { out.push(g.punts.slice(s.i0, s.i1 + 1)); }
    });
    return out;
  }
  function pinta() {
    if (!grup) { return; }
    var n = S.p.length;
    // Punts de control: es reaprofiten pel seu ordre (cap parpelleig)
    while (marcadors.length > n) { grup.removeLayer(marcadors.pop()); }
    for (var i = 0; i < n; i++) {
      var mk = marcadors[i];
      if (!mk) { mk = marcadors[i] = nouMarcador(i); mk.setIcon(iconaPunt(i, n)); mk._rtCls = mk.options.icon.options.className; mk.addTo(grup); }
      mk._rtI = i;
      if (!mk._rtArr) {
        var ll = mk.getLatLng(); if (ll.lat !== S.p[i][0] || ll.lng !== S.p[i][1]) { mk.setLatLng(S.p[i]); }
      }
      var ico = iconaPunt(i, n);
      if (mk._rtCls !== ico.options.className) {
        if (mk._rtArr) { /* no es canvia la icona mentre s'arrossega */ }
        else { var tenia = document.activeElement === mk.getElement(); mk.setIcon(ico); mk._rtCls = ico.options.className; if (tenia && mk.getElement()) { mk.getElement().focus({ preventScroll: true }); } }
      }
      etiqueta(mk);
    }
    // Trams
    var nt = Math.max(0, n - 1);
    while (trams.length > nt) { treuTram(trams.pop()); }
    for (var j = 0; j < nt; j++) {
      var t = trams[j] || (trams[j] = nouTram(j));
      t.i = j;
      var mou = arrossega && (arrossega.i === j || arrossega.i === j + 1);
      var g = mou ? null : geomTram(j), estat, punts;
      if (g) { punts = g.punts; estat = g.recte ? (g.falla ? 'falla' : 'recte') : 'cami'; }
      else { punts = [S.p[j], S.p[j + 1]]; estat = 'pendent'; }
      if (t.geo !== punts) {
        t.geo = punts;
        t.cas.setLatLngs(punts); t.lin.setLatLngs(punts); t.toc.setLatLngs(punts);
        t.fora.setLatLngs(g && !g.recte ? trossosFora(g) : []);
      }
      if (t.estat !== estat) {
        t.estat = estat;
        t.lin.setStyle({ dashArray: estat === 'pendent' ? '6 9' : estat === 'recte' || estat === 'falla' ? '10 7' : null, opacity: estat === 'pendent' ? 0.75 : 1 });
        t.cas.setStyle({ opacity: estat === 'pendent' ? 0.45 : 0.9 });
        var e = t.lin.getElement(); if (e) { e.classList.toggle('rt-calcula', estat === 'pendent'); }
      }
      // Punt del mig per inserir-ne un de nou (només si el tram és prou llarg a la pantalla)
      var pm = migDe(punts), pa = mapa.latLngToContainerPoint(S.p[j]), pb = mapa.latLngToContainerPoint(S.p[j + 1]);
      var visible = !arrossega && pa.distanceTo(pb) > 70;
      if (t.mig._rtArr) { visible = true; }
      if (visible) { if (!grup.hasLayer(t.mig)) { t.mig.addTo(grup); } if (!t.mig._rtArr) { t.mig.setLatLng(pm); } }
      else if (grup.hasLayer(t.mig)) { grup.removeLayer(t.mig); }
    }
    if (!arrossega) { barra(); }
  }

  // ---------- Menús petits (punt i tram) ----------
  // El menú tancat desapareix de seguida (sense l'esvaïment de Leaflet, que encara rebria tocs)
  function amagaMenu(m) { var e = m && m.getElement && m.getElement(); if (e) { e.style.visibility = 'hidden'; } }
  function tancaMenu() { if (menu && mapa) { var m = menu; mapa.closePopup(m); amagaMenu(m); } menu = null; }
  function obreMenu(ll, items) {
    tancaMenu();
    var d = el('div', 'rt-menu-cos'); d.setAttribute('role', 'menu');
    items.forEach(function (it) {
      var b = el('button', 'rt-menu-b', it.ic + '<span>' + it.text + '</span>'); b.type = 'button'; b.setAttribute('role', 'menuitem');
      b.addEventListener('click', function (e) { e.stopPropagation(); tancaMenu(); it.fer(); });
      d.appendChild(b);
    });
    d.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); tancaMenu(); }
      var bs = [].slice.call(d.querySelectorAll('button')), k = bs.indexOf(document.activeElement);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); bs[(k + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length].focus(); }
    });
    L.DomEvent.disableClickPropagation(d);
    menu = L.popup({ closeButton: false, className: 'rt-menu', offset: [0, -14], autoPanPadding: [16, 16], minWidth: 10, maxWidth: 260 }).setLatLng(ll).setContent(d);
    menu.openOn(mapa);
    var primer = d.querySelector('button'); if (primer) { primer.focus({ preventScroll: true }); }
  }
  function menuPunt(i) {
    var n = S.p.length, items = [{ ic: IC.treu, text: 'Treu el punt', fer: function () { treuPunt(i, true); } }];
    if (i === n - 1 && n > 2 && dist(S.p[0], S.p[n - 1]) > 1) { items.push({ ic: IC.cercle, text: 'Torna a l\'inici', fer: tancaCercle }); }
    obreMenu(S.p[i], items);
  }
  function menuTram(i, ll) {
    var rec = S.m[i] === 'recte';
    obreMenu(ll, [
      { ic: IC.afegeix, text: 'Afegeix un punt aquí', fer: function () { insereix(i, [ll.lat, ll.lng]); } },
      { ic: rec ? IC.cami : IC.recte, text: rec ? 'Aquest tram, per camins' : 'Aquest tram, en línia recta', fer: function () { canvia(function () { S.m[i] = rec ? 'cami' : 'recte'; }); } }
    ]);
  }

  // ---------- Accions ----------
  function afegeix(ll) {
    canvia(function () { if (S.p.length) { S.m.push(modeNou); } S.p.push(arrod(ll)); });
    sel = S.p.length - 1;
    anuncia(S.p.length === 1 ? 'Inici posat' : 'Punt ' + S.p.length + ' afegit');
  }
  function insereix(i, ll) { canvia(function () { S.p.splice(i + 1, 0, arrod(ll)); S.m.splice(i, 0, S.m[i]); }); sel = i + 1; anuncia('Punt afegit'); }
  function treuPunt(i, avisar) {
    if (i < 0 || i >= S.p.length) { return; }
    canvia(function () {
      // el primer punt s'emporta el primer tram; l'últim, l'últim; un del mig uneix dos trams i es queda el mode del primer
      if (S.m.length) { S.m.splice(i === 0 ? 0 : i < S.m.length ? i : i - 1, 1); }
      S.p.splice(i, 1);
    });
    sel = Math.min(i, S.p.length - 1);
    if (avisar) { anuncia('Punt tret'); }
    var mk = marcadors[sel]; if (mk && mk.getElement() && document.activeElement && document.activeElement.closest && document.activeElement.closest('.leaflet-container')) { mk.getElement().focus({ preventScroll: true }); }
  }
  function inverteix() { if (S.p.length < 2) { return; } canvia(function () { S.p.reverse(); S.m.reverse(); }); anuncia('Sentit invertit'); }
  function tancaCercle() {
    var n = S.p.length; if (n < 2 || dist(S.p[0], S.p[n - 1]) < 1) { return; }
    canvia(function () { S.m.push(modeNou); S.p.push(S.p[0].slice()); });
    anuncia('Ruta tancada: torna a l\'inici');
  }
  function esborra() { if (!S.p.length) { return; } tancaMenu(); canvia(function () { S.p = []; S.m = []; }); anuncia('Ruta esborrada. Desfés per recuperar-la.'); }
  function posaActivitat(a) { if (S.a === a) { return; } canvia(function () { S.a = a; }); }
  function posaModeNou(m) {
    modeNou = m; barra();
    try { localStorage.setItem(CLAU + '-mode', m); } catch (e) { /* res */ }
  }
  // Posa una ruta sencera (p. ex. «Des de … fins a …»): punts de control, tots per camins; opcionalment l'analitza en acabar
  function posa(punts, opc) {
    opc = opc || {};
    canvia(function () {
      S.p = punts.map(function (q) { return arrod([q.lat, q.lon]); });
      S.m = S.p.slice(1).map(function () { return opc.mode === 'recte' ? 'recte' : 'cami'; });
      if (opc.activitat === 'peu' || opc.activitat === 'esqui') { S.a = opc.activitat; }
    }, opc.nom);
    nomRuta = opc.nom || null;
    if (mapa && S.p.length > 1) { mapa.fitBounds(L.latLngBounds(S.p).pad(0.2), { maxZoom: 15 }); }
    if (opc.analitza) { analitza(); }
  }
  function geometria() {
    var out = [];
    for (var i = 0; i < S.p.length - 1; i++) {
      var g = (S.m[i] === 'recte' ? cache[clauTram(S.p[i], S.p[i + 1], 'recte', S.a)] : cache[clauTram(S.p[i], S.p[i + 1], 'cami', S.a)]) || recte(S.p[i], S.p[i + 1]);
      g.punts.forEach(function (q, k) { if (k || !out.length) { out.push(q); } });
    }
    if (S.p.length === 1) { out.push(S.p[0]); }
    return out;
  }
  function distancia() {
    var s = 0;
    for (var i = 0; i < S.p.length - 1; i++) {
      var k = clauTram(S.p[i], S.p[i + 1], S.m[i], S.a), g = cache[k];
      s += g ? g.dist : dist(S.p[i], S.p[i + 1]);
    }
    return s;
  }
  function analitza() {
    if (S.p.length < 2) { return; }
    if (pendents()) { analitzaQuanAcabi = true; barra(); return; }
    analitzaQuanAcabi = false;
    var g = geometria().map(function (q) { return { lat: q[0], lon: q[1] }; });
    // Trams demanats per camins que han quedat en línia recta (sense camí, massa llargs o sense resposta)
    var falla = S.m.filter(function (m, i) { var t = m !== 'recte' && cache[clauTram(S.p[i], S.p[i + 1], m, S.a)]; return t && t.falla; }).length;
    if (O.analitza) { O.analitza(g, { nom: nomRuta, punts: S.p.map(function (q) { return { lat: q[0], lon: q[1] }; }), activitat: S.a, enllac: enllacComplet(), falla: falla }); }
  }
  function enllacComplet() { return location.origin + location.pathname + location.search + textHash(S); }
  function copiaEnllac(b) {
    if (!S.p.length) { return; }
    var u = enllacComplet(), et = b.querySelector('.rt-et'), abans = et.textContent;
    var fet = function (t) { et.textContent = t; anuncia(t); setTimeout(function () { et.textContent = abans; }, 2200); };
    if (navigator.share && tactil.matches) { navigator.share({ title: document.title, url: u }).catch(function () { /* cancel·lat */ }); return; }
    (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(function () { fet('Enllaç copiat'); }, function () { window.prompt('Enllaç de la ruta:', u); });
  }

  // ---------- Desnivell aproximat (relleu de 30 m): el calcula la pàgina, igual que a l'anàlisi (ruta.js) ----------
  function programaDesnivell() {
    if (!O.desnivell) { return; }
    clearTimeout(tDesn); tDesn = setTimeout(calculaDesnivell, 350);
  }
  function calculaDesnivell() {
    var g = geometria(), clau = g.length + '|' + (g.length ? g[0].join() + g[g.length - 1].join() : '') + '|' + Math.round(llarg(g));
    var n = ++nDesn;   // abans de res: el càlcul que encara estigui en marxa és d'una altra ruta
    if (g.length < 2) { senseDesnivell(); return; }
    if (clau === desn.clau) { return; }
    // Si triga (relleu per baixar), que no es quedi escrit el desnivell de la ruta d'abans
    var espera = setTimeout(function () { if (n === nDesn) { senseDesnivell(); } }, 400);
    Promise.resolve(O.desnivell(g.map(function (q) { return { lat: q[0], lon: q[1] }; }))).catch(function () { return null; }).then(function (d) {
      clearTimeout(espera);
      if (n !== nDesn) { return; }
      if (!d) { senseDesnivell(); return; }   // sense relleu: només la distància
      desn = { puja: d.puja, baixa: d.baixa, clau: clau }; barra();
    });
  }
  function senseDesnivell() { desn = { puja: null, baixa: null, clau: '' }; barra(); }

  // ---------- Barra d'eines ----------
  function creaBarra(cont) {
    cont.innerHTML = '';
    cont.classList.add('rt-barra-cont');
    var b = el('div', 'rt-barra'); b.setAttribute('role', 'toolbar'); b.setAttribute('aria-label', 'Eines per dibuixar la ruta');
    var fila1 = el('div', 'rt-fila rt-modes');
    var g1 = el('div', 'rt-seg'); g1.setAttribute('role', 'group'); g1.setAttribute('aria-label', 'Com es traça cada tram nou');
    var bCami = boto('rt-seg-b', IC.cami, 'Segueix camins', 'Els trams nous segueixen camins', 'Camins'), bRecte = boto('rt-seg-b', IC.recte, 'Línia recta', 'Els trams nous van en línia recta', 'Recta');
    g1.appendChild(bCami); g1.appendChild(bRecte);
    var g2 = el('div', 'rt-seg'); g2.setAttribute('role', 'group'); g2.setAttribute('aria-label', 'Activitat');
    var bEsqui = boto('rt-seg-b', IC.esqui, 'Esquís', 'Amb esquís', 'Esquís'), bPeu = boto('rt-seg-b', IC.peu, 'A peu', 'A peu', 'A peu');
    g2.appendChild(bEsqui); g2.appendChild(bPeu);
    fila1.appendChild(g1); fila1.appendChild(g2);
    var xif = el('div', 'rt-xifres');
    xif.setAttribute('aria-label', 'Distància i desnivell de la ruta');
    xif.innerHTML = '<span class="rt-x" title="Distància"><span class="rt-x-et">Distància</span><b class="rt-dist">0\u00a0km</b></span>' +
      '<span class="rt-x rt-x-d" title="Desnivell aproximat amb el relleu de 30\u00a0m (Copernicus GLO-30)"><span class="rt-x-et">Desnivell</span>' +
      '<span class="rt-puja">' + ic('M6 17 17 6M9 6h8v8') + '<b>–</b></span><span class="rt-baixa">' + ic('M6 7l11 11M17 10v8H9') + '<b>–</b></span></span>';
    var ajuda = el('p', 'rt-ajuda'); ajuda.setAttribute('aria-live', 'polite');
    var fila2 = el('div', 'rt-fila rt-accions');
    var eines = el('div', 'rt-eines');
    var bDesf = boto('rt-ic', IC.desfes, 'Desfés', 'Desfés (Ctrl+Z)'), bRef = boto('rt-ic', IC.refes, 'Refés', 'Refés (Ctrl+Maj+Z)');
    var bInv = boto('rt-ic', IC.inverteix, 'Inverteix', 'Inverteix el sentit'), bCer = boto('rt-ic', IC.cercle, 'Tanca el cercle', 'Tanca el cercle: torna a l\'inici');
    var bEsb = boto('rt-ic', IC.esborra, 'Esborra-ho tot'), bEnl = boto('rt-ic', IC.enllac, 'Copia l\'enllaç', 'Copia l\'enllaç de la ruta');
    [bDesf, bRef, bInv, bCer, bEsb, bEnl].forEach(function (x) { eines.appendChild(x); });
    var bAn = boto('rt-analitza', IC.analitza, 'Analitza la ruta');
    fila2.appendChild(eines); fila2.appendChild(xif); fila2.appendChild(bAn);
    var viu = el('p', 'rt-viu'); viu.setAttribute('role', 'status'); viu.setAttribute('aria-live', 'polite');
    b.appendChild(fila1); b.appendChild(ajuda); b.appendChild(fila2); b.appendChild(viu);
    cont.appendChild(b);
    bCami.addEventListener('click', function () { posaModeNou('cami'); });
    bRecte.addEventListener('click', function () { posaModeNou('recte'); });
    bEsqui.addEventListener('click', function () { posaActivitat('esqui'); });
    bPeu.addEventListener('click', function () { posaActivitat('peu'); });
    bDesf.addEventListener('click', fesDesfer); bRef.addEventListener('click', fesRefer);
    bInv.addEventListener('click', inverteix); bCer.addEventListener('click', tancaCercle);
    bEsb.addEventListener('click', esborra); bEnl.addEventListener('click', function () { copiaEnllac(bEnl); });
    bAn.addEventListener('click', analitza);
    return { cont: cont, bCami: bCami, bRecte: bRecte, bEsqui: bEsqui, bPeu: bPeu, bDesf: bDesf, bRef: bRef, bInv: bInv, bCer: bCer, bEsb: bEsb, bEnl: bEnl, bAn: bAn,
      dist: xif.querySelector('.rt-dist'), puja: xif.querySelector('.rt-puja b'), baixa: xif.querySelector('.rt-baixa b'), ajuda: ajuda, viu: viu };
  }
  // El mateix, en una tira prima, quan es dibuixa amb el mapa a tota la pantalla (mòbil): sense això no es veia la distància ni es podia desfer
  function creaTira() {
    var c = mapa.getContainer(), t = el('div', 'rt-tira');
    t.innerHTML = '<span class="rt-tira-t"></span>';
    var d = el('button', 'rt-tira-d'), a = el('button', 'rt-tira-a');
    d.type = a.type = 'button'; d.innerHTML = IC.desfes; d.setAttribute('aria-label', 'Desfés'); a.textContent = 'Analitza';
    t.appendChild(d); t.appendChild(a); c.appendChild(t);
    L.DomEvent.disableClickPropagation(t); L.DomEvent.disableScrollPropagation(t);
    d.addEventListener('click', fesDesfer);
    a.addEventListener('click', function () { if (window.mapaGran) { window.mapaGran.tanca(analitza); } else { analitza(); } });
    return { t: t.firstChild, d: d, a: a };
  }
  function pintaTira(n, ajuda) {
    if (!TIRA) { return; }
    TIRA.d.hidden = !n; TIRA.d.disabled = !desfer.length;
    TIRA.a.hidden = n < 2; TIRA.a.disabled = analitzaQuanAcabi;
    TIRA.t.textContent = n < 2 || pendents() ? ajuda : km(distancia()) + '\u00a0km' + (desn.puja == null ? '' : ' · +' + nf(Math.round(desn.puja / 10) * 10) + '\u00a0m');
  }
  function premut(b, si) { b.setAttribute('aria-pressed', si ? 'true' : 'false'); }
  function barra() {
    if (!UI) { return; }
    var n = S.p.length, pend = pendents();
    premut(UI.bCami, modeNou === 'cami'); premut(UI.bRecte, modeNou === 'recte');
    premut(UI.bEsqui, S.a === 'esqui'); premut(UI.bPeu, S.a === 'peu');
    UI.bDesf.disabled = !desfer.length; UI.bRef.disabled = !refer.length;
    UI.bInv.disabled = n < 2; UI.bCer.disabled = n < 2 || dist(S.p[0], S.p[n - 1]) < 1; UI.bEsb.disabled = !n; UI.bEnl.disabled = !n;
    UI.bAn.disabled = n < 2 || analitzaQuanAcabi;
    UI.bAn.querySelector('.rt-et').textContent = analitzaQuanAcabi ? 'Acabant el traçat…' : 'Analitza la ruta';
    UI.dist.textContent = km(distancia()) + '\u00a0km';
    var senseD = n < 2 || desn.puja == null;
    UI.puja.textContent = senseD ? '–' : '+' + nf(Math.round(desn.puja / 10) * 10) + '\u00a0m';
    UI.baixa.textContent = senseD ? '–' : '−' + nf(Math.round(desn.baixa / 10) * 10) + '\u00a0m';
    var t;
    if (!n) { t = 'Toca el mapa on comences.'; }
    else if (n === 1) { t = modeNou === 'cami' ? 'Ara toca on vols anar: el tram seguirà els camins.' : 'Ara toca on vols anar: el tram anirà en línia recta.'; }
    else { t = tactil.matches ? 'Arrossega els punts per moure\'ls; el petit d\'un tram n\'afegeix un. Toca\'ls per a més opcions.' : 'Arrossega els punts per moure\'ls o la línia per afegir-hi un punt. Clica un punt o un tram per a més opcions.'; }
    if (pend) { t = (pend === 1 ? 'Calculant 1 tram per camins…' : 'Calculant ' + pend + ' trams per camins…'); }
    else if (avisos.length) { t = avisos[avisos.length - 1]; }
    pintaTira(n, t);
    if (tactil.matches && !pend && n < 2) { t += ' Mou el mapa amb dos dits.'; }
    if (UI.ajuda.textContent !== t) { UI.ajuda.textContent = t; }
    UI.cont.classList.toggle('rt-calculant', !!pend);
    if (analitzaQuanAcabi && !pend) { setTimeout(function () { if (analitzaQuanAcabi) { analitza(); } }, 0); }
  }
  function avisa(t) { if (!t) { return; } avisos.push(t); if (avisos.length > 3) { avisos.shift(); } clearTimeout(avisa.t); avisa.t = setTimeout(function () { avisos = []; barra(); }, 6000); barra(); }
  function anuncia(t) { if (!UI) { return; } UI.viu.textContent = ''; setTimeout(function () { if (UI) { UI.viu.textContent = t; } }, 30); }

  // ---------- Esdeveniments del mapa i del teclat ----------
  function clicMapa(e) {
    if (!actiu || !e.latlng) { return; }
    if (Date.now() - tMenu < 400) { return; }   // el toc ha tancat un menú: no afegeix cap punt
    if (Date.now() - tArr < 400) { return; }    // el clic que acaba un arrossegament no és un punt nou
    afegeix([e.latlng.lat, e.latlng.lng]);
  }
  function menuTancat(e) { if (e.popup === menu || (e.popup && e.popup.options.className === 'rt-menu')) { tMenu = Date.now(); amagaMenu(e.popup); menu = null; } }
  function enEdicio(t) { return t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable); }
  function tecla(e) {
    if (!actiu || enEdicio(e.target)) { return; }
    var k = e.key, ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && !e.altKey && (k === 'z' || k === 'Z')) { e.preventDefault(); if (e.shiftKey) { fesRefer(); } else { fesDesfer(); } return; }
    if (ctrl && !e.altKey && (k === 'y' || k === 'Y')) { e.preventDefault(); fesRefer(); return; }
    var dins = mapa.getContainer().contains(e.target) || (UI && UI.cont.contains(e.target));
    if ((k === 'Delete' || k === 'Backspace') && dins && S.p.length) { e.preventDefault(); treuPunt(sel >= 0 ? sel : S.p.length - 1, true); return; }
    // Amb el mapa enfocat, Retorn afegeix un punt al centre (sense ratolí ni pantalla tàctil)
    if (k === 'Enter' && e.target === mapa.getContainer()) { e.preventDefault(); var c = mapa.getCenter(); afegeix([c.lat, c.lng]); }
  }
  function zoomFet() { pinta(); }

  // ---------- API ----------
  function activa(m, opcions) {
    if (mapa && mapa !== m) { desactiva(); grup = null; TIRA = null; marcadors = []; trams = []; }
    mapa = m; O = opcions || O || {};
    if (!carregat) {
      carregat = true;
      var d = llegeixDesat(); if (d) { S = d; }
      try { var mn = localStorage.getItem(CLAU + '-mode'); if (mn === 'recte' || mn === 'cami') { modeNou = mn; } } catch (e) { /* res */ }
    }
    if (actiu) { return API; }
    actiu = true;
    if (!grup) { grup = L.featureGroup(); }
    grup.addTo(mapa);
    if (O.barra) { UI = creaBarra(O.barra); O.barra.hidden = false; }
    if (!TIRA) { TIRA = creaTira(); }
    mapa.getContainer().classList.add('rt-dibuixant');
    mapa._rtDblZoom = mapa.doubleClickZoom && mapa.doubleClickZoom.enabled();
    if (mapa._rtDblZoom) { mapa.doubleClickZoom.disable(); }
    mapa.on('click', clicMapa); mapa.on('popupclose', menuTancat); mapa.on('zoomend', zoomFet);
    document.addEventListener('keydown', tecla);
    pinta(); barra(); programaDesnivell(); desa();
    if (S.p.length > 1 && O.encaixa !== false) { mapa.fitBounds(L.latLngBounds(S.p).pad(0.2), { maxZoom: 15 }); }
    return API;
  }
  // S'ha demanat una altra cosa (un fitxer, l'exemple…): la ruta que esperava els camins ja no s'ha d'analitzar
  function cancella() { if (analitzaQuanAcabi) { analitzaQuanAcabi = false; barra(); } }
  function desactiva() {
    cancella();
    if (!actiu) { return; }
    actiu = false; tancaMenu();
    if (grup && mapa) { mapa.removeLayer(grup); }
    if (O.barra) { O.barra.hidden = true; }
    if (mapa) {
      mapa.getContainer().classList.remove('rt-dibuixant');
      if (mapa._rtDblZoom) { mapa.doubleClickZoom.enable(); }
      mapa.off('click', clicMapa); mapa.off('popupclose', menuTancat); mapa.off('zoomend', zoomFet);
    }
    document.removeEventListener('keydown', tecla);
  }
  var API = {
    activa: activa,
    desactiva: desactiva,
    actiu: function () { return actiu; },
    // Hi ha una ruta a l'enllaç amb què s'ha obert la pàgina (#traca=…)
    enllac: function () { return !!llegeixHash(HASH_INICIAL); },
    escrita: function (h) { return !!escrites[h]; },   // l'adreça l'ha posada el dibuix, en aquesta visita
    geometria: function () { return geometria().map(function (q) { return { lat: q[0], lon: q[1] }; }); },
    punts: function () { return S.p.map(function (q) { return { lat: q[0], lon: q[1] }; }); },
    estat: function () { return { punts: S.p.length, pendents: pendents(), dist: distancia(), desnivell: desn.puja, modes: S.m.slice(), activitat: S.a, desfer: desfer.length, refer: refer.length, hash: textHash(S) }; },
    esborra: esborra,
    posa: posa,
    analitza: analitza,
    cancella: cancella,
    desfes: fesDesfer,
    refes: fesRefer,
    // per a les proves
    _codifica: codifica, _descodifica: descodifica
  };
  window.RutaTraca = API;
})();
