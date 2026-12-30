// Planifica la sortida en dos tocs: «Des de [punt de sortida] fins a [cim]».
// Dos camps amb cercador instantani (sense accents, tolerant a errors petits) i, quan tries el cim,
// els punts de sortida més lògics (primer la ruta clàssica, si n'hi ha). Qui fa servir el mòdul
// rep els dos punts a onTria(inici, desti) i hi calcula la ruta (encaminador, ruta-encaminador.js).
//
// El destí pot ser un cim o també un refugi, un coll, un poble… (els mateixos llocs que les sortides; els cims, primer).
//
// Dades (es carreguen només quan s'obre un camp):
//   dades/rutes/sortides_osm.json  punts de sortida d'OSM (aparcaments, estacions, colls, pobles…)
//   dades/refugis.json              refugis (OSM)
//   dades/rutes/rutes.json          les 20 rutes clàssiques: inici, cim i traça
//   dades/cims.json                 cims (OSM) [nom, lat, lon, alt]
//   dades/llocs.json                els cims amb pàgina pròpia (cims/*.html), que van primer
//   dades/relleu/                   (només si cal) l'altitud d'un punt que no la porta
//
// Propostes automàtiques (BETA): punts de sortida coneguts a menys de 12 km en línia recta del cim,
// ordenats pel temps de pujada de la norma DIN 33466 (4 km/h en horitzontal, 300 m/h de pujada; el
// temps és el més gran dels dos més la meitat del més petit). La distància a peu s'estima com la recta
// × 1,31: mediana de distància de la ruta / distància recta a les 20 rutes clàssiques (rutes.json,
// quartils 1,21–1,58). Primer, els llocs amb accés conegut (aparcaments, estacions, colls i pobles
// d'OSM, inicis de les rutes clàssiques); els refugis sense accés conegut, només per completar.
(function () {
  'use strict';
  var FACTOR_RECTA = 1.31;     // validació pròpia: mediana a les 20 rutes clàssiques (vegeu dalt)
  var RADI_MAX = 12000;        // m en línia recta (la ruta clàssica més llarga en fa 8.300)
  var DIN_H = 4000, DIN_V = 300, DIN_B = 500;   // DIN 33466: m/h en horitzontal, de pujada i de baixada
  var MAX_RES = 8;
  var AMBIT = { oest: 0.63, est: 2.4198, nord: 42.8698, sud: 42.11 };   // just per dins de dades/relleu/index.json
  var STOP = { de: 1, del: 1, dels: 1, d: 1, l: 1, la: 1, les: 1, el: 1, els: 1, es: 1, era: 1, dera: 1, des: 1, i: 1, a: 1 };
  var ACCES = { aparcament: 1, tren: 1, bus: 1, coll: 1, poble: 1, esqui: 1, paratge: 1, lloc: 1, inici: 1 };
  var TIPUS = {
    aparcament: 'Aparcament', tren: 'Estació de tren', esqui: 'Estació d\'esquí', bus: 'Parada d\'autobús', coll: 'Coll', poble: 'Poble',
    paratge: 'Paratge', lloc: 'Lloc', inici: 'Inici de ruta clàssica', refugi: 'Refugi', cim: 'Cim', gps: 'La teva posició'
  };
  // Mots que diuen quina mena de lloc és, encara que el nom d'OSM no els porti («aparcament espot»)
  var MOTS = { aparcament: ['aparcament', 'parking', 'parquing'], tren: ['estacio', 'tren'], esqui: ['estacio', 'esqui'], bus: ['parada', 'autobus'], refugi: ['refugi'], coll: ['coll'], poble: ['poble'] };
  var IC = {
    cim: '<path d="M3 19 10 7l4 6 2-3 5 9z"/><path d="m8.2 10 1.8 1.6L11.6 10"/>',
    refugi: '<path d="M3 11 12 4l9 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5h4v5"/>',
    aparcament: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M10 16V8h3a2.5 2.5 0 0 1 0 5h-3"/>',
    tren: '<rect x="6" y="3" width="12" height="13" rx="3"/><path d="M6 10h12M9 20l-2 1.5M15 20l2 1.5M9.5 13h0M14.5 13h0"/>',
    bus: '<rect x="5" y="3" width="14" height="14" rx="2"/><path d="M5 10h14M8 17v3M16 17v3M8.5 13.5h0M15.5 13.5h0"/>',
    coll: '<path d="M2 18c3 0 4-9 7-9s3 5 3 5 0-5 3-5 4 9 7 9"/>',
    poble: '<path d="M4 20V11l5-4 5 4v9"/><path d="M14 20v-6l3-2.5 3 2.5v6M2 20h20M8 20v-4h2v4"/>',
    punt: '<path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
    ruta: '<circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M8 18h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7"/>',
    gps: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
    creu: '<path d="M6 6l12 12M18 6 6 18"/>',
    lupa: '<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/>'
  };
  IC.esqui = '<path d="M3 20 21 9"/><path d="M5 22 22 12"/><circle cx="15" cy="4.5" r="1.6"/><path d="m9 15 3-5 3 2 2-3"/>';
  IC.inici = IC.ruta; IC.paratge = IC.punt; IC.lloc = IC.punt;

  function svg(nom, cls) {
    return '<svg class="rd-ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + (IC[nom] || IC.punt) + '</svg>';
  }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  // Un formatador per idioma i decimals, desat a la mateixa funció (crear-ne un per xifra era lent al mòbil; mateix text)
  function nf(x, d) { d = d || 0; var k = 'ca-ES' + '|' + d, f = (nf.c || (nf.c = {}))[k] || (nf.c[k] = new Intl.NumberFormat('ca-ES', { minimumFractionDigits: d, maximumFractionDigits: d })); return f.format(Number(x)); }
  function km(m) { return m >= 10000 ? nf(m / 1000, 0) : nf(m / 1000, 1); }
  function norm(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/l\u00b7l/g, 'll').replace(/[^a-z0-9]+/g, ' ').trim();
  }
  function tokens(s) { return norm(s).split(' ').filter(Boolean); }
  function dist(a, b) {
    var r = Math.PI / 180, x = (b.lon - a.lon) * r * Math.cos((a.lat + b.lat) / 2 * r), y = (b.lat - a.lat) * r;
    return Math.sqrt(x * x + y * y) * 6371000;
  }
  function dinsAmbit(p) { return p.lat <= AMBIT.nord && p.lat >= AMBIT.sud && p.lon >= AMBIT.oest && p.lon <= AMBIT.est; }
  // Distància d'edició amb transposicions (Damerau–Levenshtein restringida), amb tall a «max»
  function edicio(a, b, max) {
    if (Math.abs(a.length - b.length) > max) { return max + 1; }
    var d = [], i, j;
    for (i = 0; i <= a.length; i++) { d[i] = [i]; }
    for (j = 0; j <= b.length; j++) { d[0][j] = j; }
    for (i = 1; i <= a.length; i++) {
      var minFila = max + 1;
      for (j = 1; j <= b.length; j++) {
        var c = a[i - 1] === b[j - 1] ? 0 : 1;
        var v = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) { v = Math.min(v, d[i - 2][j - 2] + 1); }
        d[i][j] = v; if (v < minFila) { minFila = v; }
      }
      if (minFila > max) { return max + 1; }
    }
    return d[a.length][b.length];
  }
  // Com s'assembla un mot de la consulta a un mot del nom: 4 igual, 3 comença, 2 el conté, 1 amb un error
  function encaix(q, t) {
    if (t === q) { return 4; }
    if (t.indexOf(q) === 0) { return 3; }
    if (q.length >= 3 && t.indexOf(q) > 0) { return 2; }
    if (q.length >= 4) {
      var max = q.length >= 7 ? 2 : 1;
      if (edicio(q, t.slice(0, q.length), max) <= max || edicio(q, t, max) <= max) { return 1; }
      if (t.length > q.length && edicio(q, t.slice(0, q.length + 1), max) <= max) { return 1; }
    }
    return 0;
  }
  function puntua(item, qs, frase) {
    var s = 0;
    for (var i = 0; i < qs.length; i++) {
      var millor = 0;
      for (var j = 0; j < item.toks.length && millor < 4; j++) { var e = encaix(qs[i], item.toks[j]); if (e > millor) { millor = e; } }
      if (!millor && qs[i].length >= 4 && (MOTS[item.tipus] || []).some(function (t) { return t.indexOf(qs[i]) === 0; })) { millor = 1; }
      if (!millor && qs.length > 1 && MOTS.aparcament.indexOf(qs[i]) >= 0) { continue; }   // «espot aparcament»: si el lloc no és un aparcament, també val
      if (!millor) { return 0; }
      s += millor;
    }
    if (item.claus.some(function (c) { return c.indexOf(frase) === 0; })) { s += 3; }
    if (item.clau === frase) { s += 1; }   // «espot»: el poble abans que l'estació d'esquí
    return s + item.boost;
  }

  // Els llocs de la llista que més s'assemblen al text, ordenats
  function millors(font, q) {
    var qs = tokens(q), frase = norm(q), l = [];
    if (qs.length > 1) { var sense = qs.filter(function (t) { return !STOP[t]; }); if (sense.length) { qs = sense; } }
    for (var i = 0; qs.length && i < font.length; i++) { var s = puntua(font[i], qs, frase); if (s) { l.push([s, font[i]]); } }
    l.sort(function (a, b) { return b[0] - a[0] || (b[1].alt || 0) - (a[1].alt || 0); });
    return l.slice(0, MAX_RES).map(function (x) { return x[1]; });
  }

  // =================== DADES ===================
  var D = { base: '', prom: {}, sortides: null, cims: null, destins: null, rutes: null };
  function json(u) { return fetch(D.base + u).then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); }); }
  function una(clau, u) { return D.prom[clau] || (D.prom[clau] = json(u).catch(function (e) { delete D.prom[clau]; throw e; })); }
  function item(o) {
    var noms = [o.nom].concat(o.alies || []);
    var toks = [];
    noms.forEach(function (n) { tokens(n).forEach(function (t) { if (toks.indexOf(t) < 0) { toks.push(t); } }); });
    o.toks = toks; o.clau = norm(o.nom); o.claus = noms.map(norm); o.boost = o.boost || 0;
    return o;
  }
  function tipusOsm(t) {
    t = t || {};
    if (t.amenity === 'parking') { return 'aparcament'; }
    if (t.railway) { return 'tren'; }
    if (t.landuse === 'winter_sports') { return 'esqui'; }
    if (t.highway === 'bus_stop') { return 'bus'; }
    if (t.mountain_pass || t.natural === 'saddle') { return 'coll'; }
    if (t.place === 'village' || t.place === 'hamlet' || t.place === 'town') { return 'poble'; }
    if (t.place) { return 'paratge'; }
    return 'lloc';
  }
  var ORDRE_TIPUS = ['inici', 'aparcament', 'tren', 'esqui', 'bus', 'poble', 'coll', 'paratge', 'refugi', 'lloc'];
  // Llocs que tothom coneix amb un altre nom que el d'OSM
  var ALIES = { nuria: ['Vall de Núria', 'Santuari de Núria'], 'refugi ernest mallafre': ['Estany de Sant Maurici'], viella: ['Vielha'] };
  // Mateix nom i a menys d'1,5 km: el mateix punt de sortida (OSM en porta diversos per a Núria, Vallter…)
  function afegeixSortida(llista, p, perNom) {
    var k = norm(p.nom), mateixos = perNom[k] || (perNom[k] = []);
    for (var i = 0; i < mateixos.length; i++) {
      var q = mateixos[i];
      if (dist(q, p) < 1500) {
        if (q.alt == null && p.alt != null) { q.alt = p.alt; }
        // on es deixa el cotxe mana: l'inici d'una ruta clàssica, si no l'aparcament (abans que el centre del poble)
        if ((p.tipus === 'inici' && q.tipus !== 'inici') || (p.tipus === 'aparcament' && q.tipus !== 'inici' && q.tipus !== 'aparcament')) {
          q.lat = p.lat; q.lon = p.lon; q.alt = p.alt != null ? p.alt : q.alt;
        }
        if (ORDRE_TIPUS.indexOf(p.tipus) < ORDRE_TIPUS.indexOf(q.tipus)) { q.tipus = p.tipus; }
        q.acces = q.acces || p.acces;
        if (p.rutes) { q.rutes = (q.rutes || []).concat(p.rutes); }
        return;
      }
    }
    mateixos.push(p);
    llista.push(p);
  }
  function carregaRutes() {
    if (D.rutes) { return Promise.resolve(D.rutes); }
    return una('rutes', 'dades/rutes/rutes.json').then(function (d) {
      D.rutes = (d.rutes || []).filter(function (r) { return r.traca && r.traca.length > 1; }).map(function (r) {
        var a = r.traca[0], b = r.traca[r.traca.length - 1];
        return { id: r.id, nom: r.nom, sortida: r.sortida, cim: r.cim, cim_alt: r.cim_alt, cim_id: r.cim_id, dist: r.dist, puja: r.puja,
          alt_ini: r.alt_ini, ini: { lat: a[0], lon: a[1] }, fi: { lat: b[0], lon: b[1] }, traca: r.traca };
      });
      return D.rutes;
    });
  }
  function carregaSortides() {
    if (D.sortides) { return Promise.resolve(D.sortides); }
    // dades/camins/sortides.json: aparcaments, pobles i estacions de tot l'àmbit (scripts/sortides_osm.py, altitud del relleu)
    return Promise.all([una('sortides', 'dades/rutes/sortides_osm.json'), una('refugis', 'dades/refugis.json'), carregaRutes(),
      una('sortidesOsm', 'dades/camins/sortides.json').catch(function () { return {}; })]).then(function (r) {
      if (D.sortides) { return D.sortides; }
      var l = [], perNom = {};
      r[2].forEach(function (ru) { afegeixSortida(l, { nom: ru.sortida, lat: ru.ini.lat, lon: ru.ini.lon, alt: ru.alt_ini, tipus: 'inici', acces: true, rutes: [ru.id] }, perNom); });
      (r[0].llocs || []).concat(r[3].llocs || []).forEach(function (s) {
        var ele = s[3] && Number(s[3].ele), t = tipusOsm(s[3]);
        afegeixSortida(l, { nom: s[0], lat: s[1], lon: s[2], alt: isFinite(ele) && ele > 0 ? ele : null, tipus: t, acces: !!ACCES[t] }, perNom);
      });
      (r[1].refugis || []).forEach(function (s) { afegeixSortida(l, { nom: s[0], lat: s[1], lon: s[2], alt: s[3], tipus: 'refugi', acces: false, id: s[5] || null }, perNom); });
      D.sortides = l.map(function (p) { p.boost = p.tipus === 'inici' || p.rutes ? 1 : 0; p.alies = ALIES[norm(p.nom)]; return item(p); });
      return D.sortides;
    });
  }
  function carregaCims() {
    if (D.cims) { return Promise.resolve(D.cims); }
    return Promise.all([una('cims', 'dades/cims.json'), una('llocs', 'dades/llocs.json').catch(function () { return {}; }), carregaRutes()]).then(function (r) {
      if (D.cims) { return D.cims; }
      var pag = [], l = [], rutes = r[2];
      Object.keys(r[1].cims || {}).forEach(function (id) {
        var c = r[1].cims[id];
        if (c && isFinite(c.lat) && isFinite(c.lon)) { pag.push({ nom: c.nom, lat: c.lat, lon: c.lon, alt: c.alt, zona: c.zona || null, tipus: 'cim', id: id, pagina: 'cims/' + id + '.html', alies: [], boost: 3 }); }
      });
      (r[0].cims || []).forEach(function (c) {
        var p = { nom: c[0], lat: c[1], lon: c[2], alt: c[3] };
        if (!p.nom || !dinsAmbit(p)) { return; }
        for (var i = 0; i < pag.length; i++) {   // el mateix cim que una pàgina: només un nom més per trobar-lo
          if (dist(pag[i], p) < 60 && Math.abs((pag[i].alt || 0) - (p.alt || 0)) < 10) { if (pag[i].alies.indexOf(p.nom) < 0) { pag[i].alies.push(p.nom); } return; }
        }
        var k = norm(p.nom);
        for (var j = l.length - 1; j >= 0 && j > l.length - 400; j--) { if (l[j].clau === k && dist(l[j], p) < 300) { return; } }
        p.tipus = 'cim'; p.clau = k; l.push(p);
      });
      var tots = pag.concat(l);
      // Cims de les rutes clàssiques: el final de la traça a menys de 500 m
      rutes.forEach(function (ru) {
        var millor = null, dm = 500;
        tots.forEach(function (c) { var d = dist(c, ru.fi); if (d < dm || (millor && !millor.pagina && c.pagina && d < 500)) { dm = d; millor = c; } });
        if (!millor && ru.cim) {   // el cim de la ruta no és a cims.json: es fa servir el final de la traça
          millor = { nom: ru.cim, lat: ru.fi.lat, lon: ru.fi.lon, alt: ru.cim_alt, tipus: 'cim' }; tots.push(millor);
        }
        if (millor) { (millor.rutes = millor.rutes || []).push(ru.id); if (ru.cim && millor.alies && millor.alies.indexOf(ru.cim) < 0 && norm(ru.cim) !== norm(millor.nom)) { millor.alies.push(ru.cim); } }
      });
      D.cims = tots.map(function (c) { c.boost = (c.pagina ? 3 : 0) + (c.rutes ? 2 : 0); return item(c); });
      return D.cims;
    });
  }

  // Destins: els cims i, darrere, els llocs de les sortides (refugis, colls, pobles…). Són còpies: un lloc que és l'inici d'una
  // ruta clàssica no n'és el final. Un aparcament només hi surt si no hi ha res més amb el mateix nom a la vora.
  function carregaDestins() {
    if (D.destins) { return Promise.resolve(D.destins); }
    return Promise.all([carregaCims(), carregaSortides().catch(function () { return null; })]).then(function (r) {
      if (!r[1]) { return r[0]; }   // sense els llocs, es pot continuar buscant cims
      if (D.destins) { return D.destins; }
      var ESP = { refugi: 1, coll: 0.5 };
      D.destins = r[0].concat(r[1].map(function (s) {
        return item({ nom: s.nom, lat: s.lat, lon: s.lon, alt: s.alt, tipus: s.tipus === 'inici' ? 'lloc' : s.tipus, acces: s.acces, id: s.id, alies: s.alies, boost: ESP[s.tipus] || (s.tipus === 'aparcament' ? -0.5 : 0) });
      }));
      return D.destins;
    });
  }

  // Altitud d'un punt que no la porta (relleu Copernicus GLO-30, com ruta.js)
  var REL = { idx: null, peces: {} };
  function altRelleu(lat, lon) {
    var idxP = REL.idx ? Promise.resolve(REL.idx) : json('dades/relleu/index.json').then(function (i) { return (REL.idx = i); });
    return idxP.then(function (I) {
      var x = Math.floor((lon - I.oest) / I.pas_lon), y = Math.floor((I.nord - lat) / I.pas_lat);
      if (x < 0 || y < 0 || x >= I.ample || y >= I.alt) { return null; }
      var k = Math.floor(y / I.peca) + '_' + Math.floor(x / I.peca);
      if (I.peces.indexOf(k) < 0) { return null; }
      var p = REL.peces[k] || (REL.peces[k] = new Promise(function (ok) {
        var im = new Image();
        im.onload = function () {
          var c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
          var cx = c.getContext('2d', { willReadFrequently: true }); cx.drawImage(im, 0, 0);
          ok({ w: c.width, d: cx.getImageData(0, 0, c.width, c.height).data });
        };
        im.onerror = function () { ok(null); };
        im.src = D.base + 'dades/relleu/r_' + k + '.webp';
      }));
      return p.then(function (px) {
        if (!px) { return null; }
        var i = ((y % I.peca) * px.w + (x % I.peca)) * 4, v = px.d[i] * 256 + px.d[i + 1];
        return v > 0 ? v : null;
      });
    }).catch(function () { return null; });
  }

  // =================== PROPOSTES ===================
  function tempsDin(dHor, dVert) {   // hores, DIN 33466 (només pujada)
    var th = dHor / DIN_H, tv = Math.max(0, dVert) / DIN_V;
    return Math.max(th, tv) + Math.min(th, tv) / 2;
  }
  // Desnivell positiu i negatiu acumulat sobre la recta sortida → cim (relleu cada ~150 m; s'ignoren oscil·lacions
  // de menys de 20 m, que són soroll del model de 30 m).
  function desnivellRecta(a, b) {
    var n = Math.min(80, Math.max(4, Math.ceil(dist(a, b) / 150))), pts = [];
    for (var i = 0; i <= n; i++) { pts.push(altRelleu(a.lat + (b.lat - a.lat) * i / n, a.lon + (b.lon - a.lon) * i / n)); }
    return Promise.all(pts).then(function (z) {
      z = z.filter(function (v) { return v != null; });
      if (z.length < 3) { return null; }
      var puja = 0, baixa = 0, ref = z[0];
      z.forEach(function (v) { if (v - ref >= 20) { puja += v - ref; ref = v; } else if (ref - v >= 20) { baixa += ref - v; ref = v; } });
      return { puja: puja, baixa: baixa };
    });
  }
  function propostes(cim) {
    var alt = cim.alt != null ? null : altRelleu(cim.lat, cim.lon).then(function (a) { if (a != null) { cim.alt = a; } });
    return Promise.all([carregaSortides(), carregaRutes(), alt]).then(function (r) {
      var sortides = r[0], rutes = r[1];
      var classiques = (cim.rutes || []).map(function (id) { for (var i = 0; i < rutes.length; i++) { if (rutes[i].id === id) { return rutes[i]; } } return null; })
        .filter(Boolean);   // en l'ordre de rutes.json (Puigmal: primer des de Núria)
      var cands = sortides.filter(function (s) {
        var d = dist(s, cim);
        if (d > RADI_MAX || d < 150) { return false; }
        if (classiques.some(function (ru) { return dist(ru.ini, s) < 400; })) { return false; }   // ja hi és com a ruta clàssica
        return s.alt == null || cim.alt == null || s.alt < cim.alt;
      });
      var senseAlt = cands.filter(function (s) { return s.alt == null; }).slice(0, 4);
      return Promise.all(senseAlt.map(function (s) { return altRelleu(s.lat, s.lon).then(function (a) { if (a != null) { s.alt = a; } }); })).then(function () {
        var l = cands.filter(function (s) { return s.alt == null || cim.alt == null || s.alt < cim.alt; }).map(function (s) {
          var dr = dist(s, cim) * FACTOR_RECTA, dz = s.alt == null || cim.alt == null ? null : cim.alt - s.alt;
          return { p: s, dist: dr, puja: dz, t: tempsDin(dr, dz == null ? 0 : dz) + (dz == null ? 1 : 0) };
        });
        // Els 12 més ràpids en línia recta es tornen a mirar amb el perfil del relleu sobre la recta: un aparcament alt
        // a l'altra banda d'una vall (Prat d'Aguiló → Pedraforca) suma la baixada i la tornada a pujar.
        l.sort(function (a, b) { return (a.p.acces === b.p.acces ? 0 : a.p.acces ? -1 : 1) || a.t - b.t; });
        return Promise.all(l.slice(0, 12).map(function (x) {
          return desnivellRecta(x.p, cim).then(function (dv) {
            if (!dv) { return; }
            var th = x.dist / DIN_H, tv = Math.max(dv.puja, x.puja || 0) / DIN_V + dv.baixa / DIN_B;
            x.t = Math.max(th, tv) + Math.min(th, tv) / 2; x.puja = Math.max(dv.puja, x.puja || 0);
          });
        })).then(function () { return l; });
      }).then(function (l) {
        l.sort(function (a, b) { return (a.p.acces === b.p.acces ? 0 : a.p.acces ? -1 : 1) || a.t - b.t; });
        var vistos = {}, triats = [], auto = l.filter(function (x) {   // un sol «Setcases»; i no dos punts a menys de 600 m
          var k = norm(x.p.nom);
          if (vistos[k] || triats.some(function (t) { return dist(t, x.p) < 600; })) { return false; }
          vistos[k] = 1; triats.push(x.p); return true;
        });
        return { classiques: classiques.slice(0, 2), auto: auto.slice(0, 3) };
      });
    });
  }

  // =================== INTERFÍCIE ===================
  var comptador = 0;
  function activa(cont, opcions) {
    if (typeof cont === 'string') { cont = document.getElementById(cont) || document.querySelector(cont); }
    if (!cont) { return null; }
    opcions = opcions || {};
    if (opcions.base != null) { D.base = opcions.base; }
    var n = ++comptador, sel = { inici: null, desti: null }, ultimaTria = '', delCamp = false;   // delCamp: la ruta del mapa s'ha demanat des d'aquí
    cont.classList.add('rd');
    cont.innerHTML =
      '<div class="rd-camps">' +
      camp('inici', 'Punt de sortida', 'Aparcament, poble, refugi, coll…', 'punt') +
      camp('desti', 'Cim o destí', 'Puigmal, Montardo, refugi de la Restanca…', 'cim') +
      '</div>' +
      '<button type="button" class="rd-gps" id="rd' + n + '-gps">' + svg('gps') + '<span>Comença on soc</span></button>' +
      '<div class="rd-propostes" id="rd' + n + '-prop" hidden></div>' +
      '<p class="rd-resum" id="rd' + n + '-resum" hidden></p>' +
      '<p class="rd-avis" id="rd' + n + '-avis" role="alert" hidden></p>' +
      '<p class="rd-viu" id="rd' + n + '-viu" role="status" aria-live="polite"></p>';
    function camp(qui, etiq, ph, ic) {
      var id = 'rd' + n + '-' + qui;
      return '<div class="rd-camp" data-camp="' + qui + '">' +
        '<label class="rd-etiq" for="' + id + '">' + etiq + '</label>' +
        '<div class="rd-caixa">' + svg(ic, 'rd-ic-camp') +
        '<input id="' + id + '" type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="' + id + '-llista" ' +
        'autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="search" placeholder="' + esc(ph) + '">' +
        '<button type="button" class="rd-esborra" aria-label="Esborra" hidden>' + svg('creu') + '</button>' +
        '</div>' +
        '<ul class="rd-llista" id="' + id + '-llista" role="listbox" aria-label="' + esc(etiq) + '" hidden></ul>' +
        '</div>';
    }
    var el = function (s) { return document.getElementById('rd' + n + '-' + s); };
    var viu = el('viu'), avis = el('avis'), prop = el('prop'), resum = el('resum');
    function anuncia(t) { viu.textContent = ''; setTimeout(function () { viu.textContent = t; }, 60); }
    function mostraAvis(t) { avis.textContent = t || ''; avis.hidden = !t; }

    var camps = {};
    ['inici', 'desti'].forEach(function (qui) {
      var inp = el(qui), llista = el(qui + '-llista'), esb = inp.parentNode.querySelector('.rd-esborra');
      var C = camps[qui] = { qui: qui, inp: inp, llista: llista, esb: esb, res: [], actiu: -1, obert: false, gen: 0 };
      function carrega() { return qui === 'desti' ? carregaDestins() : carregaSortides(); }
      inp.addEventListener('focus', function () {
        carrega().then(function () { if (document.activeElement === inp) { busca(C); } }, function () { mostraAvis('No s\'han pogut carregar els llocs. Torna-ho a provar.'); });
        if ((window.innerWidth < 700 || document.documentElement.classList.contains('app-mobil')) && inp.getBoundingClientRect().top > window.innerHeight * 0.35) {
          setTimeout(function () { inp.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 250);   // que el teclat no tapi la llista
        }
      });
      inp.addEventListener('input', function () {
        esb.hidden = !inp.value;
        if (qui === 'inici') { nInici++; }
        if (sel[qui] && inp.value !== sel[qui].nom) { sel[qui] = null; canvi(); }
        if (!inp.value) { buidat(); }
        carrega().then(function () { busca(C); });
      });
      inp.addEventListener('keydown', function (e) {
        var k = e.key;
        if (k === 'ArrowDown' || k === 'ArrowUp') {
          e.preventDefault();
          if (!C.obert) { carrega().then(function () { busca(C); }); return; }
          if (!C.res.length) { return; }
          var d = k === 'ArrowDown' ? 1 : -1;
          marca(C, C.actiu < 0 ? (d > 0 ? 0 : C.res.length - 1) : (C.actiu + d + C.res.length) % C.res.length);
        } else if (k === 'Enter') {
          if (C.obert && C.res.length) { e.preventDefault(); tria(C, C.res[C.actiu >= 0 ? C.actiu : 0], true); }
        } else if (k === 'Escape') {
          if (C.obert) { e.preventDefault(); tanca(C); } else if (inp.value) { e.preventDefault(); esborra(C); buidat(); }
        } else if (k === 'Tab') { tanca(C); }
      });
      inp.addEventListener('blur', function () { setTimeout(function () { if (document.activeElement !== inp) { tanca(C); } }, 150); });
      llista.addEventListener('mousedown', function (e) { e.preventDefault(); });   // el focus es queda al camp
      llista.addEventListener('click', function (e) {
        var li = e.target.closest('[role="option"]'); if (!li) { return; }
        tria(C, C.res[Number(li.getAttribute('data-i'))], true);
      });
      esb.addEventListener('click', function () { esborra(C); buidat(); inp.focus(); });
    });

    // Sense sortida o sense destí, la ruta que n'havia sortit ja no val. Un fitxer, una clàssica o un dibuix no són d'aquí: es queden
    function buidat() { if (delCamp && typeof opcions.onBuida === 'function') { opcions.onBuida(); } delCamp = false; }
    var nInici = 0;   // canvis de la sortida: la posició del GPS que arriba tard no ha de trepitjar la que s'ha triat mentrestant
    function esborra(C) {
      if (C.qui === 'inici') { nInici++; }
      C.inp.value = ''; C.esb.hidden = true;
      if (sel[C.qui]) { sel[C.qui] = null; canvi(); }
      tanca(C);
    }
    function tanca(C) {
      C.obert = false; C.llista.hidden = true; C.actiu = -1;
      C.inp.setAttribute('aria-expanded', 'false'); C.inp.removeAttribute('aria-activedescendant');
    }
    function marca(C, i) {
      var ant = C.llista.querySelector('[aria-selected="true"]'); if (ant) { ant.setAttribute('aria-selected', 'false'); }
      C.actiu = i;
      var li = el(C.qui + '-o' + i);
      if (li) { li.setAttribute('aria-selected', 'true'); C.inp.setAttribute('aria-activedescendant', li.id); li.scrollIntoView({ block: 'nearest' }); }
    }
    function busca(C) {
      var q = C.inp.value, g = ++C.gen;
      resultats(C.qui, q).then(function (res) {
        if (g !== C.gen) { return; }
        C.res = res; C.actiu = -1;
        pintaLlista(C, q);
      });
    }
    function resultats(qui, q) {
      if (!tokens(q).length) { return Promise.resolve(qui === 'desti' ? perDefecteCims() : perDefecteSortides()); }
      return Promise.resolve(millors(qui === 'desti' ? D.destins || D.cims : D.sortides, q).map(function (p) { return { p: p }; }));
    }
    function perDefecteCims() {
      return D.cims.filter(function (c) { return c.pagina || c.rutes; })
        .sort(function (a, b) { return (b.pagina ? 1 : 0) - (a.pagina ? 1 : 0) || b.alt - a.alt; }).slice(0, 12).map(function (c) { return { p: c }; });
    }
    var darreresProp = null;
    function perDefecteSortides() {
      if (sel.desti && darreresProp && darreresProp.cim === sel.desti) { return llistaProp(darreresProp.r); }
      if (sel.desti) {
        return propostes(sel.desti).then(function (r) { darreresProp = { cim: sel.desti, r: r }; return llistaProp(r); });
      }
      return D.sortides.filter(function (s) { return s.tipus === 'inici' || s.rutes; })
        .sort(function (a, b) { return a.nom.localeCompare(b.nom, 'ca'); }).slice(0, 12).map(function (s) { return { p: s }; });
    }
    function llistaProp(r) {
      return r.classiques.map(function (ru) { return { p: puntRuta(ru), ruta: ru }; })
        .concat(r.auto.map(function (a) { return { p: a.p, dist: a.dist, puja: a.puja }; }));
    }
    function puntRuta(ru) {
      for (var i = 0; i < D.sortides.length; i++) { var s = D.sortides[i]; if (s.rutes && s.rutes.indexOf(ru.id) >= 0) { return s; } }
      return { nom: ru.sortida, lat: ru.ini.lat, lon: ru.ini.lon, alt: ru.alt_ini, tipus: 'inici' };
    }
    // Dos resultats amb el mateix nom i la mateixa mena («la Molina», aparcament, tres vegades): s'hi afegeix el poble més proper
    function repetit(r, res) { return res.some(function (x) { return x !== r && x.p.tipus === r.p.tipus && norm(x.p.nom) === norm(r.p.nom); }); }
    function pobleProper(p) {
      var m = null, dm = 15000;
      (D.sortides || []).forEach(function (s) { if (s.tipus !== 'poble' || norm(s.nom) === norm(p.nom)) { return; } var d = dist(s, p); if (d < dm) { dm = d; m = s; } });
      return m && m.nom;
    }
    function meta(r, res) {
      var p = r.p, parts = [];
      if (r.ruta) {
        parts.push('<span class="rd-classica">Ruta clàssica</span>');
        parts.push('<span>' + esc(r.ruta.nom) + '</span>');
        parts.push('<span>+' + nf(Math.round(r.ruta.puja / 10) * 10) + ' m</span>');
        parts.push('<span>' + km(r.ruta.dist) + ' km</span>');
      } else {
        parts.push('<span>' + esc(TIPUS[p.tipus] || 'Lloc') + '</span>');
        if (r.puja != null) { parts.push('<span>+' + nf(Math.round(r.puja / 10) * 10) + ' m</span>'); }
        else if (p.alt != null) { parts.push('<span>' + nf(Math.round(p.alt)) + ' m</span>'); }
        if (r.dist != null) { parts.push('<span>≈ ' + km(r.dist) + ' km</span>'); }
        var poble = res && repetit(r, res) && pobleProper(p);
        if (poble) { parts.push('<span translate="no">' + esc(poble) + '</span>'); }
        else if (p.zona) { parts.push('<span>' + esc(p.zona) + '</span>'); }
      }
      return parts.join('<span class="rd-sep" aria-hidden="true"> · </span>');
    }
    function pintaLlista(C, q) {
      var res = C.res;
      if (!res.length) {
        C.llista.innerHTML = '<li class="rd-buit" role="presentation">' + (q ? 'Cap lloc coincideix. Prova amb una altra paraula o marca\'l al mapa amb «Dibuixa la ruta».' : 'Escriu el nom d\'un lloc.') + '</li>';
      } else {
        C.llista.innerHTML = res.map(function (r, i) {
          var ic = r.ruta ? 'ruta' : (r.p.tipus === 'inici' ? 'ruta' : r.p.tipus);
          return '<li role="option" id="rd' + n + '-' + C.qui + '-o' + i + '" data-i="' + i + '" aria-selected="false" class="rd-op' + (r.ruta ? ' rd-op-classica' : '') + '">' +
            svg(ic) + '<span class="rd-op-text"><span class="rd-nom">' + esc(r.p.nom) + '</span><span class="rd-meta">' + meta(r, res) + '</span></span></li>';
        }).join('');
      }
      C.obert = true; C.llista.hidden = false; C.inp.setAttribute('aria-expanded', 'true');
      C.inp.removeAttribute('aria-activedescendant');
      anuncia(res.length ? (res.length === 1 ? '1 resultat' : res.length + ' resultats') : 'Cap resultat');
    }

    function copia(p, ruta) {
      var o = { nom: p.nom, lat: p.lat, lon: p.lon, alt: p.alt == null ? null : p.alt, tipus: p.tipus };
      if (p.id) { o.id = p.id; }
      if (p.pagina) { o.pagina = p.pagina; }
      if (p.precisio != null) { o.precisio = p.precisio; }
      if (ruta) { o.ruta = { id: ruta.id, nom: ruta.nom, gpx: 'dades/rutes/gpx/' + ruta.id + '.gpx', traca: ruta.traca, dist: ruta.dist, puja: ruta.puja }; }
      return o;
    }
    function tria(C, r, perUsuari) {
      if (!r) { return; }
      var p = r.p;
      if (C.qui === 'inici') { nInici++; }
      sel[C.qui] = { nom: p.nom, punt: p, ruta: r.ruta || null };
      C.inp.value = p.nom; C.esb.hidden = false;
      tanca(C);
      mostraAvis('');
      if (C.qui === 'desti' && r.ruta == null) { darreresProp = null; }
      canvi();
      if (perUsuari && C.qui === 'inici' && !sel.desti) { camps.desti.inp.focus(); }
    }
    // Quan canvia algun camp: propostes per al cim, resum i avís a qui fa servir el mòdul
    function canvi() {
      var a = sel.inici, b = sel.desti;
      if (a && a.ruta && b && (!b.punt.rutes || b.punt.rutes.indexOf(a.ruta.id) < 0)) { a.ruta = null; }   // la ruta clàssica era per a un altre cim
      // Sortida i cim d'una ruta clàssica (p. ex. Núria i Puigmal triats a mà): es fa servir la traça que ja té
      if (a && b && !a.ruta && a.punt.rutes && b.punt.rutes && D.rutes) {
        D.rutes.some(function (ru) { if (a.punt.rutes.indexOf(ru.id) >= 0 && b.punt.rutes.indexOf(ru.id) >= 0) { a.ruta = ru; return true; } return false; });
      }
      if (b) { pintaPropostes(b.punt); } else { prop.hidden = true; prop.innerHTML = ''; }
      if (a && b) {
        resum.innerHTML = '<span>Itinerari</span>: <b>' + esc(a.nom) + '</b> <span aria-hidden="true">→</span><span class="rd-vh"> fins a </span> <b>' + esc(b.nom) + '</b>';
        resum.hidden = false;
        var clau = a.nom + '|' + a.punt.lat + '|' + b.nom + '|' + b.punt.lat + '|' + (a.ruta ? a.ruta.id : '');
        if (clau !== ultimaTria) {
          ultimaTria = clau; delCamp = true;
          if (typeof opcions.onTria === 'function') { opcions.onTria(copia(a.punt, a.ruta), copia(b.punt)); }
        }
      } else { resum.hidden = true; ultimaTria = ''; }
      var plec = prop.querySelector('.rd-prop-plec'); if (plec) { plec.open = !(a && b); }
      marcaProp();
    }
    function pintaPropostes(cim) {
      if (prop.getAttribute('data-cim') === cim.nom + cim.lat) { return; }
      prop.setAttribute('data-cim', cim.nom + cim.lat);
      prop.hidden = false;
      prop.innerHTML = '<p class="carregant">Buscant punts de sortida…</p>';
      propostes(cim).then(function (r) {
        if (!sel.desti || sel.desti.punt !== cim) { return; }
        darreresProp = { cim: cim, r: r };
        var l = llistaProp(r);
        // un plec: obert mentre es tria la sortida; un cop hi ha ruta es plega perquè el resultat no quedi lluny
        var h = '<details class="plec rd-prop-plec"' + (sel.inici ? '' : ' open') + '><summary><span>Punts de sortida proposats</span></summary>';
        if (!l.length) { h += '<p class="rd-prop-buit">No hi ha cap punt de sortida conegut a prop. Escriu-ne un o fes servir «Comença on soc».</p>'; }
        h += '<ul class="rd-prop-llista">' + l.map(function (x, i) {
          var ic = x.ruta ? 'ruta' : (x.p.tipus === 'inici' ? 'ruta' : x.p.tipus);
          return '<li><button type="button" class="rd-prop' + (x.ruta ? ' rd-op-classica' : '') + '" data-i="' + i + '" aria-pressed="false">' + svg(ic) +
            '<span class="rd-op-text"><span class="rd-nom">' + esc(x.p.nom) + '</span><span class="rd-meta">' + meta(x) + '</span></span></button></li>';
        }).join('') + '</ul>';
        if (r.auto.length) {
          h += '<p class="rd-prop-peu"><a class="beta" href="com-funciona.html#estat-validacio">BETA</a> <span>Propostes automàtiques: punts de sortida coneguts a menys de 12\u00a0km, ordenats pel temps de pujada estimat (DIN 33466); els refugis, després dels llocs amb accés per carretera. Distància aproximada. No comprova si la carretera és oberta ni l\'estat de la neu.</span></p>';
        }
        prop.innerHTML = h + '</details>';
        prop.querySelectorAll('.rd-prop').forEach(function (bt) {
          bt.addEventListener('click', function () {
            tria(camps.inici, l[Number(bt.getAttribute('data-i'))], false);
          });
        });
        marcaProp();
        anuncia(l.length ? (l.length === 1 ? '1 punt de sortida proposat' : l.length + ' punts de sortida proposats') : 'Cap punt de sortida proposat');
      }, function () { prop.innerHTML = '<p class="rd-prop-buit">No s\'han pogut carregar els punts de sortida.</p>'; });
    }
    function marcaProp() {
      var l = darreresProp && sel.desti && darreresProp.cim === sel.desti.punt ? llistaProp(darreresProp.r) : [];
      prop.querySelectorAll('.rd-prop[data-i]').forEach(function (bt) {
        var x = l[Number(bt.getAttribute('data-i'))], a = sel.inici;
        bt.setAttribute('aria-pressed', x && a && a.punt === x.p && (!!a.ruta === !!x.ruta) ? 'true' : 'false');
      });
    }

    // «Comença on soc»
    var gpsBt = el('gps');
    function gps() {
      if (!navigator.geolocation) { mostraAvis('Aquest navegador no pot saber on ets. Escriu el punt de sortida.'); return; }
      var meu = nInici;
      gpsBt.disabled = true; gpsBt.classList.add('rd-cercant');
      anuncia('Buscant la teva posició…');
      navigator.geolocation.getCurrentPosition(function (pos) {
        gpsBt.disabled = false; gpsBt.classList.remove('rd-cercant');
        if (meu !== nInici) { return; }
        var c = pos.coords, p = { nom: 'On soc', lat: c.latitude, lon: c.longitude, alt: c.altitude != null && c.altitudeAccuracy != null && c.altitudeAccuracy < 50 ? Math.round(c.altitude) : null, tipus: 'gps', precisio: Math.round(c.accuracy || 0) };
        if (!dinsAmbit(p)) { mostraAvis('La teva posició queda fora de la zona que cobreix el planificador. Escriu el punt de sortida.'); return; }
        var fes = function () { if (meu !== nInici) { return; } item(p); tria(camps.inici, { p: p }, true); };
        if (p.alt == null) { altRelleu(p.lat, p.lon).then(function (a) { p.alt = a; fes(); }); } else { fes(); }
      }, function (err) {
        gpsBt.disabled = false; gpsBt.classList.remove('rd-cercant');
        if (meu !== nInici) { return; }
        mostraAvis(err && err.code === 1 ? 'No tinc permís per saber on ets. Activa la ubicació o escriu el punt de sortida.' : 'No s\'ha pogut trobar la teva posició. Torna-ho a provar o escriu el punt de sortida.');
      }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
    }
    gpsBt.addEventListener('click', gps);

    // Destí posat des de fora (la fitxa d'un lloc): si és a la llista, el mateix punt (amb la seva ruta clàssica, si en té)
    function posaDesti(ll) {
      return carregaDestins().catch(function () { return []; }).then(function (l) {
        var millor = null, dm = 200;
        l.forEach(function (c) { var d = dist(c, ll), igual = c.clau === norm(ll.nom); if (d < dm && (igual || (c.tipus === ll.tipus && d < 60))) { dm = igual ? d / 10 : d; millor = c; } });
        if (sel.inici) { esborra(camps.inici); }
        tria(camps.desti, { p: millor || item({ nom: ll.nom, lat: ll.lat, lon: ll.lon, alt: ll.alt, tipus: ll.tipus || 'lloc' }) }, false);
      });
    }

    return {
      posaDesti: posaDesti,
      oblida: function () { ultimaTria = ''; delCamp = false; nInici++; },
      inici: function () { return sel.inici ? copia(sel.inici.punt, sel.inici.ruta) : null; },
      desti: function () { return sel.desti ? copia(sel.desti.punt) : null; },
      neteja: function () { esborra(camps.inici); esborra(camps.desti); mostraAvis(''); }
    };
  }

  // El cercador de dalt de la pàgina (muntanya.js) també troba els cims, colls, refugis i pobles que no tenen fitxa
  // Més estricte que la llista del planificador, perquè obre el primer sense triar: cada mot ha de començar igual o ser-ne quasi idèntic
  var GENERICS = /^(pic|puig|tuc|tuca|tossa|cap|roca|coll|port|refugi|refugio|refuge)$/;   // «Carlit» és el Pic Carlit abans que el Carlit de Baix
  function cerca(q) {
    var qs = tokens(q).filter(function (t) { return !STOP[t]; }), nq = norm(q), junt = nq.replace(/ /g, '');
    return carregaDestins().then(function (l) {
      var cotxe = function (p) { return p.tipus === 'aparcament' || p.tipus === 'bus'; };
      var just = function (p) { var r = p.toks.filter(function (x) { return !STOP[x] && !GENERICS.test(x); }); return r.length > 0 && r.every(function (x) { return qs.indexOf(x) >= 0; }); };
      // Qui es diu exactament així, el primer («Sort», «Vielha»), i el poble abans que el seu aparcament. «Aneto» és el cim, no el poble
      var igual = function (p) { return nq !== 'aneto' && p.claus.indexOf(nq) >= 0; };
      var ordre = function (p) { return igual(p) ? (cotxe(p) ? -1 : -2) : (cotxe(p) ? 2 : 0) + (just(p) ? 0 : 1); };
      return millors(l, q).concat(l.filter(igual)).filter(function (p) {
        return p.claus.some(function (c) { return c.replace(/ /g, '').indexOf(junt) >= 0 && junt.length > 4; }) ||
          qs.every(function (t) { return p.toks.some(function (x) { return x.indexOf(t) === 0 || (t.length > 4 && edicio(t, x, 1) <= 1); }); });
      }).map(function (p, i) { return [ordre(p), i, p]; }).sort(function (x, y) { return x[0] - y[0] || x[1] - y[1]; }).map(function (x) { return x[2]; });
    });
  }

  window.RutaDesti = { activa: activa, cerca: cerca, _prova: { norm: norm, encaix: encaix, edicio: edicio, tempsDin: tempsDin, FACTOR_RECTA: FACTOR_RECTA } };
})();
