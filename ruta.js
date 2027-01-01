// A la muntanya: Planifica la sortida. Puges un GPX (o dibuixes la ruta al mapa) i et diu
// quants km van per neu, on et calçaràs els esquís o els grampons, el desnivell i quins trams
// passen per terreny de 30° o més, amb el perill d'allaus del BPA de cada zona.
// Tot es calcula al navegador:
//   dades/relleu/index.json + r_FILA_COL.webp  relleu Copernicus GLO-30 (~30 m), altitud = R*256 + G
//   capa de neu del mapa (actual.json -> mapa.capes.neu_parts, 20 m, Web Mercator)
//   zones.geojson i el BPA de l'ICGC (perill d'avui per zona)
(function () {
  'use strict';
  function dEl(a, d) { return window.elDia ? window.elDia(a, d) : a + ' ' + d; }      // «l'11 de gener», no «el 11» (comu.js)
  var ICGC = 'https://geoserveis.icgc.cat/servei/catalunya/mapa-base/wmts/';
  var GRAUS = { 1: ['Feble', '#ccff66'], 2: ['Moderat', '#ffff00'], 3: ['Marcat', '#ff9900'], 4: ['Fort', '#ff0000'], 5: ['Molt fort', '#000000'] };
  var ORIENT = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
  var PAS = 25;            // m entre mostres de la ruta
  var RADI_PENDENT = 2;    // píxels (~60 m) al voltant de la ruta on es mira el pendent màxim
  var COLORS = { neu: '#1d4ed8', clapes: '#93c5fd', sense: '#b08560', nuvol: '#f4d561', fora: '#8a94a6' };
  var NOMS = { neu: 'neu', clapes: 'clapes de neu', sense: 'sense neu', nuvol: 'núvol (no se sap)', fora: 'fora de l\'àrea' };

  function $(id) { return document.getElementById(id); }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  // Un formatador per idioma i decimals, desat a la mateixa funció (crear-ne un per xifra era lent al mòbil; mateix text)
  function nf(x, d) { d = d || 0; var k = 'ca-ES' + '|' + d, f = (nf.c || (nf.c = {}))[k] || (nf.c[k] = new Intl.NumberFormat('ca-ES', { minimumFractionDigits: d, maximumFractionDigits: d })); return f.format(Number(x)); }
  function json(u) { return fetch(u).then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); }); }
  function fosc() { var t = document.documentElement.getAttribute('data-tema'); return t ? t === 'fosc' : window.matchMedia('(prefers-color-scheme: dark)').matches; }
  function norm(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, ''); }
  function km(m) { return m >= 10000 ? nf(m / 1000, 1) : nf(m / 1000, 2).replace(/0$/, ''); }
  // Què queda a partir d'on es calçarien els esquís: % sense neu, o 0 si la neu hi és prou seguida per dir-ne «continuada».
  // Els mateixos llindars que les pàgines de les rutes (scripts/llocs_pagines.py te_talls): 15 % o més del que queda, o 250 m seguits
  function tallsDe(m) {
    var vist = 0, nu = 0, seguit = 0, tall = 0;
    m.forEach(function (p, i) {
      if (p.neu === 'sense') { nu++; seguit += i ? p.d - m[i - 1].d : 0; tall = Math.max(tall, seguit); } else { seguit = 0; }
      if (p.neu === 'sense' || p.neu === 'neu' || p.neu === 'clapes') { vist++; }
    });
    var pc = vist ? 100 * nu / vist : 0;
    return pc >= 15 || tall >= 250 ? Math.max(1, Math.round(pc)) : 0;
  }
  function dist(a, b) {
    var r = Math.PI / 180, x = (b.lon - a.lon) * r * Math.cos((a.lat + b.lat) / 2 * r), y = (b.lat - a.lat) * r;
    return Math.sqrt(x * x + y * y) * 6371000;
  }
  function carregaImatge(u) {
    return new Promise(function (ok, ko) { var im = new Image(); im.onload = function () { ok(im); }; im.onerror = ko; im.src = u; });
  }
  function pixelsDe(im) {
    var c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
    var cx = c.getContext('2d', { willReadFrequently: true }); cx.drawImage(im, 0, 0);
    return { w: c.width, h: c.height, d: cx.getImageData(0, 0, c.width, c.height).data };
  }
  function quanEsVegi(id, fn) {
    var el = $(id), fet = false;
    function go() { if (!fet) { fet = true; fn(); } }
    if (!el) { return; }
    if (!('IntersectionObserver' in window)) { go(); return; }
    var io = new IntersectionObserver(function (e) { if (e.some(function (x) { return x.isIntersecting; })) { io.disconnect(); go(); } }, { rootMargin: '400px 0px' });
    io.observe(el);
  }

  // =================== RELLEU (peces de 512 x 512, ~30 m) ===================
  var R = { idx: null, peces: {}, pendents: {} };
  function peca(k) {   // si la baixada falla no es desa: es torna a demanar a l'anàlisi següent
    if (R.peces[k] !== undefined) { return Promise.resolve(R.peces[k]); }
    if (R.pendents[k]) { return R.pendents[k]; }
    if (R.idx.peces.indexOf(k) < 0) { R.peces[k] = null; return Promise.resolve(null); }
    return (R.pendents[k] = carregaImatge('dades/relleu/r_' + k + '.webp').then(function (im) {
      var p = pixelsDe(im), alt = new Int16Array(p.w * p.h);
      for (var i = 0; i < alt.length; i++) { alt[i] = p.d[i * 4] * 256 + p.d[i * 4 + 1]; }
      return (R.peces[k] = { w: p.w, h: p.h, alt: alt });
    }, function () { delete R.pendents[k]; return false; }));
  }
  function ix(lon) { return (lon - R.idx.oest) / R.idx.pas_lon; }
  function iy(lat) { return (R.idx.nord - lat) / R.idx.pas_lat; }
  function clauDe(x, y) { return Math.floor(y / R.idx.peca) + '_' + Math.floor(x / R.idx.peca); }
  function altPix(x, y) {
    if (x < 0 || y < 0 || x >= R.idx.ample || y >= R.idx.alt) { return null; }
    var p = R.peces[clauDe(x, y)]; if (!p) { return null; }
    var v = p.alt[(y % R.idx.peca) * p.w + (x % R.idx.peca)];
    return v > 0 ? v : null;
  }
  // Carrega totes les peces que toca un rectangle (en píxels, amb marge)
  function carregaZona(x0, y0, x1, y1) {
    var P = R.idx.peca, cl = [];
    for (var fy = Math.floor(Math.max(0, y0) / P); fy <= Math.floor(Math.min(R.idx.alt - 1, y1) / P); fy++) {
      for (var cx = Math.floor(Math.max(0, x0) / P); cx <= Math.floor(Math.min(R.idx.ample - 1, x1) / P); cx++) { cl.push(peca(fy + '_' + cx)); }
    }
    return Promise.all(cl);
  }
  function altitud(lat, lon) {   // bilineal
    var x = ix(lon) - 0.5, y = iy(lat) - 0.5, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    var a = altPix(x0, y0), b = altPix(x0 + 1, y0), c = altPix(x0, y0 + 1), d = altPix(x0 + 1, y0 + 1);
    if (a == null || b == null || c == null || d == null) { return a; }
    return a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy;
  }
  // Pendent (graus) i orientació (0 = N, cap on mira el vessant) amb el mètode de Horn
  function pendentPix(x, y, lat) {
    var z = [];
    for (var j = -1; j <= 1; j++) { for (var i = -1; i <= 1; i++) { var v = altPix(x + i, y + j); if (v == null) { return null; } z.push(v); } }
    var dx = R.idx.pas_lon * 111320 * Math.cos(lat * Math.PI / 180), dy = R.idx.pas_lat * 110574;
    var gx = ((z[2] + 2 * z[5] + z[8]) - (z[0] + 2 * z[3] + z[6])) / (8 * dx);   // cap a l'est
    var gn = ((z[0] + 2 * z[1] + z[2]) - (z[6] + 2 * z[7] + z[8])) / (8 * dy);   // cap al nord
    return { p: Math.atan(Math.sqrt(gx * gx + gn * gn)) * 180 / Math.PI, o: (Math.atan2(-gx, -gn) * 180 / Math.PI + 360) % 360 };
  }

  // =================== NEU (capa del mapa, Web Mercator) ===================
  // N: la imatge de tota l'àrea; NE: la que té les zones de l'est d'una passada més nova, si n'hi ha (actual.est, scripts/est.py).
  // Una ruta fa servir NE només si totes les zones per on passa són de les noves: mai dues dates en un traçat (com scripts/llocs.py)
  var N = { peces: [], data: null }, NE = null;
  function mercY(lat) { var r = lat * Math.PI / 180; return Math.log(Math.tan(Math.PI / 4 + r / 2)); }
  function carregaNeu(actual) {
    var m = actual && actual.mapa, est = actual && actual.est;
    if (!m || !m.capes) { return Promise.resolve(); }
    N = imatgeNeu(m, null);
    NE = est && est.mapa ? imatgeNeu(est.mapa, est.zones) : null;
    return Promise.resolve();
  }
  function imatgeNeu(m, deZones) {
    var v = '?v=' + encodeURIComponent(m.v || m.data);
    var parts = (m.capes.neu_parts && m.capes.neu_parts.length) ? m.capes.neu_parts : [{ fitxer: m.capes.neu, limits: m.limits }];
    return { mapa: m, data: m.data, zones: deZones, peces: parts.map(function (p) { return { lim: p.limits, url: p.fitxer + v, px: null }; }) };
  }
  function imatgeDe(punts) {
    if (!NE || !zones) { return N; }
    var zs = {}; punts.forEach(function (p) { zs[zonaDe(p.lat, p.lon) || ''] = true; });
    delete zs[''];
    var l = Object.keys(zs);
    return l.length && l.every(function (z) { return NE.zones[z]; }) ? NE : N;
  }
  // Fora de les zones la capa és buida. Els trossos francesos de les rutes clàssiques es calculen a part (scripts/neu_rutes.py):
  // només es demanen si la ruta surt de les zones, i només valen si són del mateix dia que la imatge de la ruta (I)
  var foraP = null;
  function carregaNeuFora(punts, I) {
    if (!zones || !I.data || punts.every(function (p) { return zonaDe(p.lat, p.lon); })) { return Promise.resolve([]); }
    foraP = foraP || json('dades/rutes/neu_fora.json').then(function (d) {
      return [d].concat(d.est || []).reduce(function (l, b) {   // «est»: els trossos de les rutes de l'est amb la seva imatge
        return l.concat(b.peces.map(function (p) { return { dia: b.data, lim: p.limits, url: p.fitxer + '?v=' + encodeURIComponent(b.data), px: null }; }));
      }, []);
    });
    return foraP.then(function (l) {
      var seves = l.filter(function (p) { return p.dia === I.data; });
      return carregaPecesNeu(punts, seves).then(function () { return seves; });
    }).catch(function () { foraP = null; return []; });   // sense aquest fitxer, «sense dades de neu»
  }
  // Arran del límit de les zones, part de la finestra de 3 x 3 píxels del mapa ja és buida: hi mana la capa a part, si hi arriba
  // (com calcula_rutes de scripts/llocs.py)
  var VORA_M = 30;
  function tocaLimit(lat, lon) {
    var dy = VORA_M / 110574, dx = VORA_M / (111320 * Math.cos(lat * Math.PI / 180));
    return !zonaDe(lat + dy, lon) || !zonaDe(lat - dy, lon) || !zonaDe(lat, lon + dx) || !zonaDe(lat, lon - dx);
  }
  function neuDe(p, I, fora) {
    if (!p.zona) { return neuA(fora, p.lat, p.lon); }
    var vora = pecaNeu(fora, p.lat, p.lon) && tocaLimit(p.lat, p.lon);
    return (vora && neuA(fora, p.lat, p.lon)) || neuA(I.peces, p.lat, p.lon);
  }
  function pecaNeu(peces, lat, lon) {
    for (var i = 0; i < peces.length; i++) {
      var l = peces[i].lim;
      if (lat >= l[0][0] && lat <= l[1][0] && lon >= l[0][1] && lon <= l[1][1]) { return peces[i]; }
    }
    return null;
  }
  function carregaPecesNeu(punts, peces) {
    var cal = [];
    punts.forEach(function (p) { var q = pecaNeu(peces, p.lat, p.lon); if (q && !q.px && cal.indexOf(q) < 0) { cal.push(q); } });
    return Promise.all(cal.map(function (q) {
      return carregaImatge(q.url).then(function (im) { q.px = pixelsDe(im); return true; }, function () { q.px = false; return false; });
    }));
  }
  // Estat de la neu en un punt: mira una finestra de 3 x 3 píxels (~60 m)
  function neuA(peces, lat, lon) {
    var q = pecaNeu(peces, lat, lon); if (!q || !q.px) { return null; }
    var l = q.lim, x = (lon - l[0][1]) / (l[1][1] - l[0][1]) * q.px.w;
    var y = (mercY(l[1][0]) - mercY(lat)) / (mercY(l[1][0]) - mercY(l[0][0])) * q.px.h;
    var neu = 0, clapes = 0, nuvol = 0, tot = 0;
    for (var j = -1; j <= 1; j++) {
      for (var i = -1; i <= 1; i++) {
        var X = Math.floor(x) + i, Y = Math.floor(y) + j; if (X < 0 || Y < 0 || X >= q.px.w || Y >= q.px.h) { continue; }
        var k = (Y * q.px.w + X) * 4, r = q.px.d[k], g = q.px.d[k + 1], b = q.px.d[k + 2], a = q.px.d[k + 3];
        tot++;
        if (a > 40) {
          if (b > r + 40) { if (r < 100) { neu++; } else { clapes++; } }
          else if (r > 150 && g > 120 && b < 140) { nuvol++; }
        }
      }
    }
    if (!tot) { return null; }
    if (neu / tot >= 0.45) { return 'neu'; }
    if ((neu + clapes) / tot >= 0.3) { return 'clapes'; }
    if (nuvol / tot >= 0.45) { return 'nuvol'; }
    return 'sense';
  }

  // =================== ZONES ===================
  var zones = null;
  function dinsAnell(x, y, a) {
    var dins = false;
    for (var i = 0, j = a.length - 1; i < a.length; j = i++) {
      if (((a[i][1] > y) !== (a[j][1] > y)) && (x < (a[j][0] - a[i][0]) * (y - a[i][1]) / (a[j][1] - a[i][1]) + a[i][0])) { dins = !dins; }
    }
    return dins;
  }
  function zonaDe(lat, lon) {
    if (!zones) { return null; }
    for (var k = 0; k < zones.features.length; k++) {
      var f = zones.features[k], pols = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
      for (var m = 0; m < pols.length; m++) { if (dinsAnell(lon, lat, pols[m][0])) { return f.properties.nom; } }
    }
    return null;
  }

  // =================== LECTURA DE LA RUTA ===================
  function llegeixGpx(text) {
    var doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) { throw new Error('El fitxer no és un GPX vàlid.'); }
    var nom = '', n = doc.querySelector('trk > name, rte > name, metadata > name');
    if (n) { nom = n.textContent.trim(); }
    var pts = Array.prototype.slice.call(doc.querySelectorAll('trkpt'));
    if (!pts.length) { pts = Array.prototype.slice.call(doc.querySelectorAll('rtept')); }
    if (!pts.length) { pts = Array.prototype.slice.call(doc.querySelectorAll('wpt')); }
    var l = pts.map(function (p) { return { lat: Number(p.getAttribute('lat')), lon: Number(p.getAttribute('lon')) }; })
      .filter(function (p) { return isFinite(p.lat) && isFinite(p.lon); });
    // KML (per si de cas): <coordinates>lon,lat,alt ...</coordinates>
    if (!l.length) {
      var c = doc.getElementsByTagName('coordinates');
      Array.prototype.forEach.call(c, function (e) {
        e.textContent.trim().split(/\s+/).forEach(function (t) { var v = t.split(',').map(Number); if (v.length >= 2 && isFinite(v[0]) && isFinite(v[1])) { l.push({ lat: v[1], lon: v[0] }); } });
      });
    }
    if (l.length < 2) { throw new Error('No hi he trobat cap traça (calen almenys dos punts).'); }
    return { nom: nom, punts: l };
  }
  // Punts cada PAS metres al llarg de la ruta
  function remostreja(l) {
    var out = [{ lat: l[0].lat, lon: l[0].lon, d: 0 }], acum = 0, seg = 0;
    for (var i = 1; i < l.length; i++) {
      var a = l[i - 1], b = l[i], dd = dist(a, b); if (!dd) { continue; }
      var t = PAS - seg;
      while (t <= dd) {
        var f = t / dd; out.push({ lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f, d: acum + t });
        t += PAS;
      }
      seg = dd - (t - PAS); acum += dd;
    }
    var u = l[l.length - 1]; if (acum - out[out.length - 1].d > 1) { out.push({ lat: u.lat, lon: u.lon, d: acum }); }
    return out;
  }

  // =================== ANÀLISI ===================
  function analitza(l, nomes) {
    var mostres = remostreja(l), I = nomes || imatgeDe(mostres);
    var xs = mostres.map(function (p) { return ix(p.lon); }), ys = mostres.map(function (p) { return iy(p.lat); });
    var marge = RADI_PENDENT + 2;
    return Promise.all([
      carregaZona(Math.min.apply(null, xs) - marge, Math.min.apply(null, ys) - marge, Math.max.apply(null, xs) + marge, Math.max.apply(null, ys) + marge),
      carregaPecesNeu(mostres, I.peces),
      carregaNeuFora(mostres, I)
    ]).then(function (c) {
      var falla = function (l) { return l.indexOf(false) >= 0; }, relleuFalla = falla(c[0]);
      mostres.forEach(function (p) {
        p.alt = altitud(p.lat, p.lon);
        var X = Math.floor(ix(p.lon)), Y = Math.floor(iy(p.lat)), pmax = null, omax = null, buit = false;
        var aqui = pendentPix(X, Y, p.lat);
        for (var j = -RADI_PENDENT; j <= RADI_PENDENT; j++) {
          for (var i = -RADI_PENDENT; i <= RADI_PENDENT; i++) {
            if (i * i + j * j > RADI_PENDENT * RADI_PENDENT + 1) { continue; }
            var s = pendentPix(X + i, Y + j, p.lat); if (!s) { buit = true; } else if (pmax == null || s.p > pmax) { pmax = s.p; omax = s.o; }
          }
        }
        p.pend = aqui ? aqui.p : null; p.or = aqui ? aqui.o : null;
        // null = no se sap: sense relleu, o amb una part sense relleu i res de 30° a la resta
        if (buit && !(pmax >= 30)) { pmax = omax = null; }
        p.pmax = pmax; p.omax = omax;
        p.zona = zonaDe(p.lat, p.lon);
        p.neu = neuDe(p, I, c[2]) || 'fora';
      });
      // Gairebé tota sota els núvols a la imatge més nova: val més la d'abans, amb la seva data (scripts/llocs.py, la mateixa regla)
      if (I !== N && mostres.filter(function (p) { return p.neu !== 'nuvol' && p.neu !== 'fora'; }).length < 0.3 * mostres.length) { return analitza(l, N).then(function (r) { r.tapada = I.data; return r; }); }
      if (!mostres.some(function (p) { return p.alt != null; })) { var e = new Error('relleu'); e.relleu = relleuFalla ? 'falla' : 'buit'; throw e; }
      var r = resumeix(mostres);
      r.relleuFalla = relleuFalla; r.data = I.data; r.mapa = I.mapa; r.neuFalla = !I.peces.length || !zones || falla(c[1]);
      return r;
    });
  }
  function sectorDe(o) { return o == null ? null : ORIENT[Math.round(o / 45) % 8]; }
  // Desnivell amb l'altitud suavitzada (5 mostres). També per a la barra de dibuix: la xifra ha de ser la mateixa abans i després d'analitzar
  function desnivellDe(m) {
    var puja = 0, baixa = 0, ant = null;
    for (var i = 0; i < m.length; i++) {
      var s = 0, n = 0; for (var k = Math.max(0, i - 2); k <= Math.min(m.length - 1, i + 2); k++) { if (m[k].alt != null) { s += m[k].alt; n++; } }
      var v = n ? s / n : null;
      if (v != null && ant != null) { if (v > ant) { puja += v - ant; } else { baixa += ant - v; } }
      ant = v;
    }
    return { puja: puja, baixa: baixa };
  }
  // Tornada pel mateix camí (el que grava un GPS en una anada i tornada): per a cada mostra, la de l'anada per on ja s'havia passat,
  // o -1. Només si es desfà el camí 500 m seguits o més a menys de 45 m: les llaçades d'una pujada no hi compten
  function tornada(m) {
    var A = 200, PROP = 45, out = m.map(function () { return -1; }), graella = {}, posats = 0, G = 0.0006, ini = -1, darrer = -1;
    function tanca(fi) { if (ini >= 0 && m[fi].d - m[ini].d < 500) { for (var k = ini; k <= fi; k++) { out[k] = -1; } } ini = -1; darrer = -1; }
    m.forEach(function (p, i) {
      while (posats < i && p.d - m[posats].d > A) { var q = m[posats], c = Math.floor(q.lat / G) + '_' + Math.floor(q.lon / G); (graella[c] || (graella[c] = [])).push(posats); posats++; }
      var y = Math.floor(p.lat / G), x = Math.floor(p.lon / G), millor = -1, dm = PROP;
      for (var a = -1; a <= 1; a++) { for (var b = -1; b <= 1; b++) {
        (graella[(y + a) + '_' + (x + b)] || []).forEach(function (j) {
          if (darrer >= 0 && (j > darrer + 4 || j < darrer - 12)) { return; }   // es va enrere, sense salts
          var d = dist(m[j], p); if (d < dm) { dm = d; millor = j; }
        });
      } }
      if (millor < 0) { if (ini >= 0) { tanca(i - 1); } return; }
      out[i] = millor; if (ini < 0) { ini = i; } darrer = millor;
    });
    if (ini >= 0) { tanca(m.length - 1); }
    return out;
  }
  // Un tram de la tornada que ja surt a l'anada no es repeteix a la llista: s'hi apunta («i a la tornada»). El que no hi surt, es queda
  function ajuntaTornada(trams, torna) {
    var out = [];
    trams.forEach(function (t) {
      var js = []; for (var i = t.i0; i <= t.i1; i++) { if (torna[i] >= 0) { js.push(torna[i]); } }
      if (js.length < 0.8 * (t.i1 - t.i0 + 1)) { out.push(t); return; }
      var dins = out.filter(function (o) { return js.filter(function (j) { return j >= o.i0 - 2 && j <= o.i1 + 2; }).length >= 0.8 * js.length; })[0];
      if (!dins) { out.push(t); return; }
      (dins.torna = dins.torna || []).push([t.ini.d, t.fi.d]);
      // mana sempre el pitjor dels dos passos
      dins.pmax = Math.max(dins.pmax, t.pmax); dins.ambNeu = dins.ambNeu || t.ambNeu; dins.neuNd = !dins.ambNeu && (dins.neuNd || t.neuNd);
      dins.neu += t.neu; dins.nd += t.nd; dins.n += t.n;
      if (t.altMin != null) { dins.altMin = dins.altMin == null ? t.altMin : Math.min(dins.altMin, t.altMin); dins.altMax = dins.altMax == null ? t.altMax : Math.max(dins.altMax, t.altMax); }
    });
    return out;
  }

  function resumeix(m) {
    var R0 = { m: m, dist: m[m.length - 1].d, puja: 0, baixa: 0, max: -1, min: 1e9, neu: 0, clapes: 0, sense: 0, nuvol: 0, fora: 0, dret: 0, dretNeu: 0, dretNd: 0, senseRel: 0, foraZona: 0 };
    var dn = desnivellDe(m); R0.puja = dn.puja; R0.baixa = dn.baixa;
    for (var i = 0; i < m.length; i++) {
      var p = m[i], dd = i ? p.d - m[i - 1].d : 0;
      if (p.alt != null) { R0.max = Math.max(R0.max, p.alt); R0.min = Math.min(R0.min, p.alt); }
      if (i) {
        R0[p.neu] += dd;
        if (p.pmax >= 30) { R0.dret += dd; if (p.neu === 'neu' || p.neu === 'clapes') { R0.dretNeu += dd; } else if (p.neu !== 'sense') { R0.dretNd += dd; } }
        if (p.pmax == null) { R0.senseRel += dd; }
        if (!p.zona) { R0.foraZona += dd; }
      }
    }
    // On es troba la neu de manera continuada: primer punt des del qual almenys el 70 % dels 400 m següents són neu
    // En una anada i tornada pel mateix camí, fins al punt on es gira: la tornada passa per la mateixa neu
    var finestra = Math.round(400 / PAS), torna = tornada(m), gira = m.length;
    while (gira > 1 && torna[gira - 1] >= 0) { gira--; }
    R0.calca = null; R0.talls = 0;   // talls: % sense neu del que queda, si no es pot dir «continuada»
    for (var a = 0; a < m.length - 1; a++) {
      if (m[a].neu !== 'neu') { continue; }
      var n = 0, t = 0;
      for (var b = a; b < Math.min(m.length, a + finestra); b++) { t++; if (m[b].neu === 'neu' || m[b].neu === 'clapes') { n++; } }
      if (t >= Math.min(finestra, Math.round(200 / PAS)) && n / t >= 0.7) { R0.calca = m[a]; R0.talls = tallsDe(m.slice(a, Math.max(gira, a + 2))); break; }
    }
    // Trams on la ruta passa per terreny de 30° o més (dins o a tocar), agrupats
    var trams = [], cur = null;
    m.forEach(function (p, i) {
      var dret = p.pmax >= 30;
      if (dret) {
        if (!cur || p.d - cur.fi.d > 100) { cur = { ini: p, fi: p, pmax: p.pmax, ors: {}, neu: 0, nd: 0, n: 0, altMin: null, altMax: null, i0: i, i1: i }; trams.push(cur); }
        cur.fi = p; cur.i1 = i; cur.n++;
        if (p.pmax > cur.pmax) { cur.pmax = p.pmax; }
        var s = sectorDe(p.omax); if (s) { cur.ors[s] = (cur.ors[s] || 0) + 1; }
        if (p.neu === 'neu' || p.neu === 'clapes') { cur.neu++; } else if (p.neu !== 'sense') { cur.nd++; }   // nd: núvol o fora de l'àrea
        if (p.alt != null) { cur.altMin = cur.altMin == null ? p.alt : Math.min(cur.altMin, p.alt); cur.altMax = cur.altMax == null ? p.alt : Math.max(cur.altMax, p.alt); }
      }
    });
    R0.trams = trams.filter(function (t) { return t.fi.d - t.ini.d >= 40 || t.pmax >= 35; }).map(function (t) {
      t.or = Object.keys(t.ors).sort(function (a, b) { return t.ors[b] - t.ors[a]; }).slice(0, 2);
      t.ambNeu = t.neu / t.n >= 0.4;
      t.neuNd = !t.ambNeu && (t.neu + t.nd) / t.n >= 0.4;   // no se sap: amb els punts sense dades podria arribar al 40 %
      return t;
    });
    R0.trams = ajuntaTornada(R0.trams, torna);
    var zs = {};
    m.forEach(function (p) { if (p.zona) { zs[p.zona] = true; } });
    R0.zones = Object.keys(zs);
    return R0;
  }

  // Neu d'un tram, en trossos de text. Mai «sense neu» si hi ha punts sense dades; amb algun punt de neu, la proporció
  function textNeu(t) {
    var pc = function (n) { return Math.max(1, Math.min(99, Math.round(100 * n / t.n))) + '\u00a0% del tram'; };
    if (t.ambNeu) { return ['amb neu']; }
    if (t.nd === t.n) { return ['sense dades de neu']; }
    var l = [];
    if (t.neu) { l.push('neu al ' + pc(t.neu)); }
    if (t.nd) { l.push('sense dades de neu al ' + pc(t.nd)); }
    return l.length ? l : ['sense neu a la imatge'];
  }

  // =================== PINTAR ===================
  var mapa, capaRuta, capaPend, capaNeuMapa, grafic, ruta = null, deDibuix = false, dibuix = { actiu: false }, bpa = null, actual = null;

  function colorPend(p) {
    if (p < 30) { return null; }
    return p < 35 ? [234, 200, 30] : p < 40 ? [245, 140, 20] : p < 45 ? [225, 40, 40] : [140, 60, 200];
  }
  // Capa de pendents de 30° o més (relleu de 30 m, dibuixat fins a 7,5 m). Cobreix tot el que es veu al mapa, no només el voltant de
  // la ruta: si acabés en un tall recte, semblaria que més enllà no hi ha terreny dret. En moure el mapa es refà si en queda fora.
  var PEND_MAX = 1.6e6;    // cel·les de 30 m: més enllà (vista molt allunyada) es queda la que hi havia
  function rectDe(b) {
    return { x0: Math.max(1, Math.floor(ix(b.getWest()))), x1: Math.min(R.idx.ample - 2, Math.ceil(ix(b.getEast()))),
      y0: Math.max(1, Math.floor(iy(b.getNorth()))), y1: Math.min(R.idx.alt - 2, Math.ceil(iy(b.getSouth()))) };
  }
  function celles(q) { return Math.max(0, q.x1 - q.x0 + 1) * Math.max(0, q.y1 - q.y0 + 1); }
  // El rectangle de la ruta amb marge, eixamplat perquè també ompli el mapa apaïsat del full de sortida (full-sortida.html)
  function limitsRuta(m) {
    var b = L.latLngBounds(m.map(function (p) { return [p.lat, p.lon]; })), c = b.getCenter(), k = Math.cos(c.lat * Math.PI / 180);
    var h = (b.getNorth() - b.getSouth()) * 1.4 + 0.02, w = Math.max((b.getEast() - b.getWest()) * 1.4 + 0.02 / k, 3.2 * h / k);
    return L.latLngBounds([[c.lat - h / 2, c.lng - w / 2], [c.lat + h / 2, c.lng + w / 2]]);
  }
  // Dibuixa els pendents d'un rectangle amb el relleu que ja s'ha baixat
  function dibuixaPend(q, maxPx) {
    var x0 = q.x0, x1 = q.x1, y0 = q.y0, y1 = q.y1;
    // Pendent a cada píxel de 30 m; el canvas es dibuixa a 4× interpolant el pendent (bilineal) abans de
    // classificar-lo: les vores de les classes queden suaus en lloc d'escales de 30 m, amb la mateixa dada
    var w = x1 - x0 + 1, h = y1 - y0 + 1, F = Math.max(1, Math.min(4, Math.floor(Math.sqrt(maxPx / (w * h))))),   // ≤ 8 Mpx: l'iPhone no fa canvas de més de 16,7 Mpx
       latMig = R.idx.nord - (y0 + y1) / 2 * R.idx.pas_lat;
    var P = new Float32Array(w * h);
    for (var yy = 0; yy < h; yy++) { for (var xx = 0; xx < w; xx++) { var s0 = pendentPix(x0 + xx, y0 + yy, latMig); P[yy * w + xx] = s0 ? s0.p : NaN; } }
    var W = w * F, H = h * F, c = document.createElement('canvas'); c.width = W; c.height = H;
    var cx = c.getContext('2d'), im = cx.createImageData(W, H);
    for (var y = 0; y < H; y++) {
      var fy = Math.min(h - 1, Math.max(0, (y + 0.5) / F - 0.5)), ya = Math.floor(fy), yb = Math.min(h - 1, ya + 1), ty = fy - ya;
      for (var x = 0; x < W; x++) {
        var fx = Math.min(w - 1, Math.max(0, (x + 0.5) / F - 0.5)), xa = Math.floor(fx), xb = Math.min(w - 1, xa + 1), tx = fx - xa;
        var a = P[ya * w + xa], b = P[ya * w + xb], d = P[yb * w + xa], e = P[yb * w + xb];
        var v = (a * (1 - tx) + b * tx) * (1 - ty) + (d * (1 - tx) + e * tx) * ty;
        if (v !== v) { v = P[Math.round(fy) * w + Math.round(fx)]; }   // vora sense dades: el veí més proper
        var col = v === v && colorPend(v);
        if (col) { var k = (y * W + x) * 4; im.data[k] = col[0]; im.data[k + 1] = col[1]; im.data[k + 2] = col[2]; im.data[k + 3] = 150; }
      }
    }
    cx.putImageData(im, 0, 0);
    var lim = [[R.idx.nord - (y1 + 1) * R.idx.pas_lat, R.idx.oest + x0 * R.idx.pas_lon], [R.idx.nord - y0 * R.idx.pas_lat, R.idx.oest + (x1 + 1) * R.idx.pas_lon]];
    return { canvas: c, lim: lim, rect: q };
  }
  function carregaPend(q) { return carregaZona(q.x0 - 1, q.y0 - 1, q.x1 + 1, q.y1 + 1); }
  function capaPendents(q) {
    return carregaPend(q).then(function () {
      var p = dibuixaPend(q, 8e6);
      return new Promise(function (ok) {
        var fet = function (url) { p.url = url; delete p.canvas; ok(p); };
        if (p.canvas.toBlob && window.URL && URL.createObjectURL) { p.canvas.toBlob(function (b) { fet(b ? URL.createObjectURL(b) : p.canvas.toDataURL()); }); } else { fet(p.canvas.toDataURL()); }
      });
    });
  }
  // La capa del mapa. Es refà si la vista en surt; la d'abans es queda fins que la nova és a punt
  var pendTorn = 0;
  function treuImatge(o) { if (capaPend) { capaPend.removeLayer(o); } if (/^blob:/.test(o._url)) { URL.revokeObjectURL(o._url); } }
  function treuPend() {
    pendTorn++;
    if (!capaPend) { return; }
    capaPend.getLayers().forEach(treuImatge);
    mapa.capes.removeLayer(capaPend); mapa.removeLayer(capaPend);
    capaPend = null;
  }
  function posaPend(r, q) {
    var meu = ++pendTorn;
    return capaPendents(q).then(function (p) {
      if (ruta !== r || meu !== pendTorn) { if (/^blob:/.test(p.url)) { URL.revokeObjectURL(p.url); } return; }
      if (!capaPend) { capaPend = L.layerGroup().addTo(mapa); mapa.capes.addOverlay(capaPend, 'Pendents de 30° o més'); }
      var grup = capaPend, velles = grup.getLayers(), nova = L.imageOverlay(p.url, p.lim, { opacity: 0.8, className: 'ruta-pendents', interactive: false });
      nova.on('load error', function () { if (capaPend === grup) { velles.forEach(treuImatge); } });
      grup.addLayer(nova); grup.rect = q;
    });
  }
  function refaPend() {
    if (!ruta || !capaPend || !mapa.hasLayer(capaPend)) { return; }
    var v = rectDe(mapa.getBounds()), c = capaPend.rect;
    if (v.x0 >= c.x0 && v.x1 <= c.x1 && v.y0 >= c.y0 && v.y1 <= c.y1) { return; }
    var q = rectDe(mapa.getBounds().pad(0.25));
    if (celles(q) > PEND_MAX) { q = v; }
    if (celles(q) > 0 && celles(q) <= PEND_MAX) { posaPend(ruta, q); }
  }

  function creaMapa() {
    mapa = L.map('ruta-mapa', { scrollWheelZoom: false, zoomSnap: 0.25 });
    if (window.mapaDosDits) { window.mapaDosDits(mapa); }   // creat abans de DOMContentLoaded, comu.js no el veu: al mòbil quedava sense ⤢ i es movia amb un dit
    var topo = new window.TopoNet(ICGC + 'topografic/MON3857NW/{z}/{x}/{y}.png', { maxZoom: 18, attribution: window.credit('icgc-mapa') }).addTo(mapa);
    var orto = (window.fonsNitid || L.tileLayer)(ICGC + 'orto/MON3857NW/{z}/{x}/{y}.png', { maxZoom: 18, attribution: window.credit('icgc-orto') });
    if (window.mascaraAmbit) { window.mascaraAmbit(mapa, zones || undefined); }   // fora de les zones, el mateix vel gris que a la portada (comu.js)
    // S'obre amb tot l'àmbit a la vista: les 7 zones senceres i una mica de marge (abans un zoom fix que tallava l'Aran i el Ripollès)
    var ambit = zones && zones.features ? L.geoJSON(zones).getBounds() : L.latLngBounds([[42.2, 0.6], [42.95, 3.2]]);
    mapa.fitBounds(ambit, { padding: [14, 14] });
    if (window.mapaGran) { window.mapaGran.encaixa(mapa, ambit); }
    if (zones && zones.features) {   // contorn de les zones, com a la portada
      L.geoJSON(zones, { interactive: false, className: 'zona-contorn', style: { color: '#c2410c', weight: 1.6, opacity: 0.85, fill: false } }).addTo(mapa);
    }
    mapa.capes = L.control.layers({ 'Topogràfic': topo, 'Ortofoto': orto }, {}, { collapsed: true }).addTo(mapa);
    if (window.RutaCapes) { window.RutaCapes.afegeix(mapa, mapa.capes, { base: '' }); }   // traces GPS, senders, pistes, camins
    if (N.mapa && window.capaNeu) {
      capaNeuMapa = window.capaNeu((NE || N).mapa, { noms: true, opacity: 0.55, className: 'capa-neu', attribution: window.credit('s2') });
      mapa.capes.addOverlay(capaNeuMapa, 'Neu detectada (' + dataCurta(N.data) + (NE ? '; a l\'est, ' + dataCurta(NE.data) : '') + ')');
    }
    capaRuta = L.layerGroup().addTo(mapa);
    mapa.on('moveend overlayadd', function () { clearTimeout(refaPend.t); refaPend.t = setTimeout(refaPend, 250); });
    if (window.Punt) { window.Punt.activa(mapa, { quan: function () { return !dibuix.actiu; } }); }
  }
  function dataCurta(iso) { var M = ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'], p = iso.split('-'); return Number(p[2]) + ' ' + M[Number(p[1]) - 1]; }
  // Desnivell en viu del traçat: les mateixes mostres i el mateix càlcul que l'anàlisi
  function desnivellViu(punts) {
    var m = remostreja(punts), xs = m.map(function (p) { return ix(p.lon); }), ys = m.map(function (p) { return iy(p.lat); });
    return carregaZona(Math.min.apply(null, xs) - 2, Math.min.apply(null, ys) - 2, Math.max.apply(null, xs) + 2, Math.max.apply(null, ys) + 2)
      .then(function () { m.forEach(function (p) { p.alt = altitud(p.lat, p.lon); }); return m.some(function (p) { return p.alt != null; }) ? desnivellDe(m) : null; });
  }
  // Traçat automàtic per camins (ruta-traca.js + l'encaminador ruta-encaminador.js en un Web Worker)
  function modeDibuix(on) {
    dibuix.actiu = on;
    $('ruta-dibuixa').setAttribute('aria-pressed', on ? 'true' : 'false');
    if (!window.RutaTraca) { return; }
    if (on) {
      // en tornar a dibuixar després d'una anàlisi, la ruta es pot seguir editant: es treu només el resultat
      $('ruta-res').hidden = true; capaRuta.clearLayers();
      treuPend();
      window.RutaTraca.activa(mapa, {
        barra: $('ruta-dibuix-barra'), worker: 'ruta-encaminador.js?v=3', base: '',
        desnivell: desnivellViu,
        analitza: function (punts, info) {
          nDemanat++;   // un fitxer que encara s'estava llegint ja no ha de sortir al damunt
          processa(info.nom || 'Ruta dibuixada', punts, info.activitat, info.falla ? [info.falla === 1 ? AV_RECTE1 : info.falla + ' trams van en línia recta perquè no s\'han pogut traçar per camins: això no és un itinerari.'] : null, info.falla, 'dibuix');
        }
      });
    } else { window.RutaTraca.desactiva(); }
  }

  window.rutaMuntanya = function () { return ruta; };   // per desar-la (sortida.js)

  var AV_RECTE1 = 'Un tram va en línia recta perquè no s\'ha pogut traçar per camins: això no és un itinerari.';

  // Full de sortida A4 (full-sortida.html): les mateixes xifres de la ruta, per localStorage
  var CODI = ['neu', 'clapes', 'sense', 'nuvol', 'fora'];   // el mateix ordre que sortida.js
  // Els pendents del full es dibuixen en demanar-lo; el relleu de tot el seu mapa ja s'ha anat baixant (pinta)
  function pendFull(m) {
    var q = rectDe(limitsRuta(m)), P = R.idx.peca, tot = celles(q) <= PEND_MAX;
    for (var y = Math.floor((q.y0 - 1) / P); tot && y <= Math.floor((q.y1 + 1) / P); y++) {
      for (var x = Math.floor((q.x0 - 1) / P); x <= Math.floor((q.x1 + 1) / P); x++) { if (R.peces[y + '_' + x] === undefined) { tot = false; } }
    }
    if (!tot) { q = rectDe(L.latLngBounds(m.map(function (p) { return [p.lat, p.lon]; })).pad(0.05)); }
    try { var p = dibuixaPend(q, 2e6); return { url: p.canvas.toDataURL(), lim: p.lim }; } catch (e) { return null; }
  }
  function fullSortida() {
    if (!ruta) { return; }
    var r = ruta, m = r.m, mp = r.mapa, tm = tempsDe(r);
    var d = {
      v: 2, nom: r.nom || '', data: r.data, dist: r.dist, puja: r.puja, baixa: r.baixa, min: r.min, max: r.max,
      neu: r.neu, clapes: r.clapes, sense: r.sense, nuvol: r.nuvol, fora: r.fora, dret: r.dret, dretNeu: r.dretNeu, dretNd: r.dretNd, temps: tm ? { t: window.RutaAnalisi.formataHores(tm.total), peu: r.activitat === 'peu', anada: anadaSola(r) } : null, senseRel: r.senseRel, foraZona: r.foraZona, recta: r.recta || 0, zones: r.zones,
      calca: r.calca ? [r.calca.lat, r.calca.lon, r.calca.alt, r.calca.d] : null, talls: r.talls,
      trams: r.trams.map(function (t) { return { d0: t.ini.d, d1: t.fi.d, a0: t.altMin, a1: t.altMax, p: t.pmax, or: t.or, neu: t.ambNeu, nn: t.neu, nd: t.nd, n: t.n, t: t.torna || null, lat: t.ini.lat, lon: t.ini.lon }; }),
      m: m.map(function (p) { return [Math.round(p.lat * 1e5) / 1e5, Math.round(p.lon * 1e5) / 1e5, p.alt == null ? null : Math.round(p.alt), Math.max(0, CODI.indexOf(p.neu)), p.pmax == null ? null : Math.round(p.pmax), Math.round(p.d)]; }),
      pend: pendFull(m),
      mapa: mp && mp.capes ? { parts: (mp.capes.neu_parts && mp.capes.neu_parts.length) ? mp.capes.neu_parts.map(function (p) { return { fitxer: p.fitxer, limits: p.limits }; }) : [{ fitxer: mp.capes.neu, limits: mp.limits }] } : null
    };
    var txt = JSON.stringify(d);
    try { localStorage.setItem('full-sortida', txt); } catch (e) { try { d.pend = null; localStorage.setItem('full-sortida', JSON.stringify(d)); } catch (e2) { try { sessionStorage.setItem('full-sortida', txt); } catch (e3) { /* res */ } } }
    var lg = (document.documentElement.lang || 'ca').slice(0, 2), url = 'full-sortida.html?idioma=' + (['es', 'en'].indexOf(lg) >= 0 ? lg : 'ca');
    var dia = document.querySelector('.as-dia[aria-checked="true"]');   // el dia triat a la fitxa
    if (dia) { url += '&dia=' + (Number(dia.getAttribute('data-k')) || 0); }
    // App instal·lada al mòbil: a la mateixa finestra (a l'iPhone, una finestra nova s'obre a Safari, que no veu el localStorage de l'app)
    var app = navigator.standalone === true || (window.matchMedia('(display-mode: standalone)').matches && document.documentElement.classList.contains('app-mobil'));
    if (app) { location.href = url + '&app=1'; } else { window.open(url, '_blank'); }
  }
  // GPX amb la neu d'avui marcada (gpx-neu.js, es baixa només quan es fa servir)
  function desaGpx() {
    if (!ruta) { return; }
    var r = ruta, fes = function () {
      window.GpxNeu.desa({ nom: r.nom || 'Ruta', data: r.data, recta: r.recta || 0, calca: r.calca ? { lat: r.calca.lat, lon: r.calca.lon, alt: Math.round(r.calca.alt / 10) * 10, talls: r.talls } : null, fitxer: (String(r.nom || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'ruta') + '-neu-' + (r.data || '') + '.gpx',
        punts: r.m.map(function (p) { return { lat: p.lat, lon: p.lon, alt: p.alt, d: p.d, neu: p.neu, pmax: p.pmax }; }) });
    };
    if (window.GpxNeu) { fes(); return; }
    var sc = document.createElement('script'); sc.src = 'gpx-neu.js?v=6'; sc.onload = fes; document.head.appendChild(sc);
  }
  function estat(t) { $('ruta-estat').textContent = t || ''; $('ruta-estat').hidden = !t; }

  // Sense resultat: no pot quedar a la pantalla (ni al full A4 o al GPX) el de la ruta d'abans
  function buida() {
    ruta = null; deDibuix = false; torn++;
    $('ruta-res').hidden = true; capaRuta.clearLayers();
    treuPend();
  }
  var torn = 0;   // només es pinta l'última anàlisi demanada
  // Una cosa nova (fitxer, exemple, ruta clàssica, dibuix, «Des de … fins a …»): la que encara s'estava baixant, traçant o calculant
  // ja no ha de sortir. Torna una funció que diu si encara és l'última que s'ha demanat
  var nDemanat = 0, RD = null, classica = '';   // classica: l'ID de la ruta clàssica oberta o que s'està baixant
  function nova(delCercador, id) {
    var meu = ++nDemanat;
    if (RD && !delCercador) { RD.oblida(); }   // tornar a triar la mateixa sortida i el mateix destí l'ha de tornar a calcular
    pendent = null; $('ruta-rebut').hidden = true;   // ni la que esperava que el relleu fos a punt
    torn++; estat('');
    if (window.RutaTraca) { window.RutaTraca.cancella(); }
    classica = id || '';
    // Amb el dibuix obert l'adreça és la seva (si el fitxer no es pot llegir, el dibuix continua al mapa)
    if (id || !dibuix.actiu) { posaHash(id); }
    return function () { return meu === nDemanat; };
  }
  // L'adreça porta la ruta clàssica (#classica=ID) des que es demana, com la dibuixada (#traca=…, ruta-traca.js): es pot compartir i
  // recarregar, també si no s'ha pogut baixar. Sense cap de les dues, que no hi quedi la d'abans
  function posaHash(id) {
    if (!history.replaceState || (!id && !/^#(traca|classica)=/.test(location.hash))) { return; }
    history.replaceState(marca(), '', location.pathname + location.search + (id ? '#classica=' + id : '#ruta'));
  }
  // Marca de l'historial: aquesta adreça ja l'ha tinguda la pàgina, i en quina càrrega (ruta-traca.js hi posa la mateixa)
  function marca() { return Object.assign({}, history.state, { ruta: performance.timeOrigin }); }
  function marcaEntrada() { if (history.replaceState && /^#(traca|classica)=./.test(location.hash)) { history.replaceState(marca(), ''); } }
  // Un enllaç a una altra ruta enganxat a la mateixa pestanya (una entrada sense estat): les rutes es llegeixen en carregar la pàgina.
  // Si es torna a una adreça que la pàgina ja havia tingut (en tancar el mapa gran o un full, o amb «enrere»), no es recarrega: es
  // perdria la ruta que s'acaba de fer. D'abans de recarregar la pàgina, només si no hi ha cap fitxer ni dibuix per perdre
  window.addEventListener('hashchange', function () {
    var h = location.hash, id = (h.match(ES_CLASSICA) || [])[1], T = window.RutaTraca, dib = T && (dibuix.actiu || deDibuix) ? T.estat().hash : '';
    if (!id && !/^#traca=./.test(h) || id && id === classica || !id && h === dib) { return; }
    var E = history.state, abans = E && E.ruta && E.ruta !== performance.timeOrigin;
    if (!E || abans && (classica || !(ruta || dibuix.actiu))) { location.reload(); return; }
    history.replaceState(marca(), '', location.pathname + location.search + (classica ? '#classica=' + classica : dib || '#ruta'));
  });
  // origen: 'dibuix', l'ID d'una ruta clàssica o res (un fitxer, l'exemple)
  function processa(nom, punts, activitat, avisos, recta, origen) {
    estat('Calculant la ruta…');
    deDibuix = origen === 'dibuix';
    modeDibuix(false);
    if (deDibuix) { classica = ''; } else if (!origen) { posaHash(''); }
    if (punts.length > 20000) { var kd = Math.ceil(punts.length / 20000), nd = punts.length; punts = punts.filter(function (p, i) { return i % kd === 0 || i === nd - 1; }); }
    var fora = punts.filter(function (p) { var x = ix(p.lon), y = iy(p.lat); return x < 0 || y < 0 || x >= R.idx.ample || y >= R.idx.alt; }).length;
    if (fora === punts.length) { buida(); estat('Aquesta ruta queda fora de la zona que cobreix el planificador.'); return; }
    var meu = ++torn;
    analitza(punts).then(function (r) {
      if (meu !== torn) { return; }
      ruta = r; r.nom = nom; r.activitat = activitat === 'peu' ? 'peu' : 'esqui';
      if (activitat === null) { try { if (localStorage.getItem('ruta-activitat') === 'peu') { r.activitat = 'peu'; } } catch (e) { /* res */ } }   // traça pujada: l'última triada
      r.recta = recta || 0;
      r.avisos = (avisos || []).slice();
      if (r.relleuFalla) { r.avisos.push('No s\'ha pogut carregar una part del relleu. Torna a analitzar la ruta quan tinguis bona connexió.'); }
      if (r.neuFalla) { r.avisos.push('No s\'ha pogut carregar la capa de neu sencera. Torna a carregar la pàgina quan tinguis bona connexió.'); }
      estat('');
      pinta(r);
      // Al mòbil el mapa queda sota els botons: s'hi baixa perquè es vegi que la ruta ja és a punt
      var mp = $('ruta-mapa').getBoundingClientRect();
      if (mp.top > innerHeight * 0.5) { $('ruta-mapa').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); }
      document.dispatchEvent(new CustomEvent('ruta:pintada'));   // muntanya.js: que la fitxa que creix a sobre no se l'emporti avall
    }).catch(function (e) {
      if (meu !== torn) { return; }
      if (window.console) { console.warn('ruta', e); }
      buida();
      estat(e && e.relleu === 'falla' ? 'No s\'ha pogut carregar el relleu. Comprova la connexió i torna-ho a provar.'
        : e && e.relleu ? 'No hi ha dades de relleu per a aquesta ruta: no es pot analitzar.' : 'No s\'ha pogut analitzar la ruta.');
    });
  }
  // Avisos de la ruta (tros en línia recta, fitxer llegit a mitges…), sota el nom i sempre visibles
  function pintaAvisos(r) {
    var el = $('ruta-avisos');
    if (!el) { el = document.createElement('div'); el.id = 'ruta-avisos'; el.setAttribute('role', 'status'); var x = document.querySelector('#ruta-res .estat'); x.parentNode.insertBefore(el, x); }
    el.innerHTML = r.avisos.map(function (t) { return '<p class="s-atencio">' + esc(t) + '</p>'; }).join('');
  }

  // Temps de marxa sense pauses: mètode Munter amb esquís, regla del DAV (DIN 33466) a peu (ruta-analisi.js)
  function tempsDe(r) {
    var RA = window.RutaAnalisi;
    if (!RA || r.m.some(function (p) { return p.alt == null; })) { return null; }
    return RA.temps(r.m, { mode: r.activitat, desn: RA.desnivell(r.m.map(function (p) { return p.alt; }), { metode: 'mitjana5' }) });
  }
  function anadaSola(r) { return dist(r.m[0], r.m[r.m.length - 1]) > 500; }
  function pintaTemps(r) {
    var RA = window.RutaAnalisi, tm = tempsDe(r), peu = r.activitat === 'peu', sp = function (t) { return '<span>' + esc(t) + '</span>'; };
    if (!RA) { return; }
    $('ruta-temps').textContent = tm ? RA.formataHores(tm.total) : 'No se sap';
    $('ruta-temps-d').innerHTML = !tm ? sp('relleu incomplet') : sp(anadaSola(r) ? (peu ? 'A peu, sense pauses i només l\'anada' : 'Amb esquís, sense pauses i només l\'anada') : peu ? 'A peu, sense pauses' : 'Amb esquís, sense pauses') +
      (tm.baixa >= 50 ? ': ' + sp('pujada') + ' ' + RA.formataHores(tm.pujada) + ' · ' + sp('baixada') + ' ' + RA.formataHores(tm.baixada) : '') +
      '<br><button type="button" class="ruta-act">' + (peu ? 'Calcula-ho amb esquís' : 'Calcula-ho a peu') + '</button>';
  }

  // Marcador amb etiqueta: el mateix text per a qui el toca i per a qui l'escolta (lector de pantalla)
  function ambNom(mk, nom) { mk.bindTooltip(nom).addTo(capaRuta); if (mk.getElement()) { mk.getElement().setAttribute('aria-label', nom); } }
  function pinta(r) {
    $('ruta-res').hidden = false; $('ruta-exemple').hidden = true;
    // Llegendes: «núvol» i «fora de l'àmbit» només si la ruta en té
    document.querySelectorAll('#ruta-res [data-ll]').forEach(function (e) { e.hidden = !(r[e.getAttribute('data-ll')] > 0); });
    $('ruta-nom').textContent = r.nom || 'La teva ruta';
    pintaAvisos(r);
    // L'avís de dada antiga de dalt parla de la imatge de la ruta, com amb un lloc obert (muntanya.js)
    // («d'aquesta zona» no, si alguna de les seves zones ja en té una de més nova: ruta entre dues dates, o tapada pels núvols)
    var barreja = NE && r.data !== NE.data && r.zones.some(function (z) { return NE.zones[z]; });
    if (window.avisDada) { window.avisDada(document.querySelector('[data-avis-dada]'), r.data, NE && !barreja ? 'zona' : false); }
    // Mapa: ruta pintada per trams segons la neu
    capaRuta.clearLayers();
    var m = r.m, ini = 0;
    for (var i = 1; i <= m.length; i++) {
      if (i === m.length || m[i].neu !== m[ini].neu) {
        var tram = m.slice(ini, Math.min(i + 1, m.length)).map(function (p) { return [p.lat, p.lon]; });
        L.polyline(tram, { color: '#fff', weight: 8, opacity: 0.9 }).addTo(capaRuta);
        L.polyline(tram, { color: COLORS[m[ini].neu], weight: 5 }).bindTooltip(NOMS[m[ini].neu]).addTo(capaRuta);
        ini = i;
      }
    }
    r.trams.forEach(function (t, k) {
      // El mateix número que a la llista «Trams de 30° o més» i al full de sortida
      ambNom(L.marker([t.ini.lat, t.ini.lon], { zIndexOffset: 400 - k, icon: L.divIcon({ className: 'ruta-num ' + (t.ambNeu ? 'amb-neu' : t.neuNd ? 'nd' : 'sense'), html: '<span>' + (k + 1) + '</span>', iconSize: [24, 24] }) }),
        'Tram ' + (k + 1) + ': ' + Math.round(t.pmax) + '°');
    });
    L.circleMarker([m[m.length - 1].lat, m[m.length - 1].lon], { radius: 6, color: '#fff', weight: 2, fillColor: '#0f172a', fillOpacity: 1 }).bindTooltip('Final').addTo(capaRuta);
    L.circleMarker([m[0].lat, m[0].lon], { radius: 6, color: '#fff', weight: 2, fillColor: '#16a34a', fillOpacity: 1 }).bindTooltip('Inici').addTo(capaRuta);   // a sobre: en una anada i tornada són al mateix punt
    if (r.calca) {
      ambNom(L.marker([r.calca.lat, r.calca.lon], { icon: L.divIcon({ className: 'ruta-calca', html: '', iconSize: [28, 28] }) }),
        (r.talls ? 'Aquí comença el primer tram llarg de neu (' : 'Aquí comença la neu continuada (') + nf(r.calca.alt) + '\u00a0m)');
    }
    mapa.fitBounds(L.latLngBounds(m.map(function (p) { return [p.lat, p.lon]; })).pad(0.15));
    treuPend();
    var q = rectDe(mapa.getBounds().pad(0.25));
    if (celles(q) > PEND_MAX) { q = rectDe(mapa.getBounds()); }
    if (celles(q) > PEND_MAX * 2) { q = rectDe(L.latLngBounds(m.map(function (p) { return [p.lat, p.lon]; })).pad(0.05)); }
    posaPend(r, q).then(function () { var f = rectDe(limitsRuta(m)); if (ruta === r && celles(f) <= PEND_MAX) { carregaPend(f); } });

    // Xifres. Cada tros de text en el seu <span>: i18n/idioma.js els tradueix un per un
    var sp = function (t) { return '<span>' + esc(t) + '</span>'; }, trossos = function (l) { return l.map(sp).join(' · '); };
    var neuKm = r.neu + r.clapes / 2, senseNeu = r.fora + r.nuvol, mesurat = r.dist - senseNeu, NBKM = '\u00a0km', NOSAP = 'No se sap';   // una paraula: comu.js pinta un «–» com a dada que encara es carrega
    var incomplet = r.m.some(function (p) { return p.alt == null; });
    $('ruta-dist').textContent = km(r.dist) + NBKM;
    $('ruta-dist-d').innerHTML = trossos(['+' + nf(Math.round(r.puja / 10) * 10) + '\u00a0m / ' + (Math.round(r.baixa / 10) ? '−' + nf(Math.round(r.baixa / 10) * 10) : '0') + '\u00a0m', 'de ' + nf(r.min) + ' a ' + nf(r.max) + '\u00a0m'].concat(incomplet ? ['relleu incomplet'] : []));
    pintaTemps(r);
    var capDada = mesurat < 1, SENSE = 'Sense dades de neu per a aquesta ruta';
    $('ruta-neu').textContent = capDada ? NOSAP : km(neuKm) + NBKM;
    $('ruta-neu-d').innerHTML = capDada ? sp(SENSE) : trossos([Math.round(100 * neuKm / mesurat) + '\u00a0% del recorregut amb dades']
      .concat(r.nuvol > 0 ? [km(r.nuvol) + '\u00a0km sota núvols'] : [], r.fora >= 10 ? [km(r.fora) + '\u00a0km sense dades de neu'] : [], r.data ? ['neu de la imatge Sentinel-2 ' + dEl('del', dataCurta(r.data))] : [], r.tapada ? ['els núvols la tapaven a la ' + dEl('del', dataCurta(r.tapada))] : []));
    $('ruta-calca-et').textContent = r.calca && r.talls ? 'Primer tram llarg de neu des de' : 'Neu continuada des de';
    if (r.calca) {
      $('ruta-calca').textContent = nf(Math.round(r.calca.alt / 10) * 10) + '\u00a0m';
      $('ruta-calca-d').textContent = (r.calca.d < 50 ? 'Des de l\'inici de la ruta' : 'Al km\u00a0' + km(r.calca.d)) + (r.talls ? '; més endavant torna a haver-hi trams sense neu (' + r.talls + '\u00a0% del que queda)' : '');
    } else {
      // «Enlloc» només si tota la ruta té dades; si no, no se sap
      $('ruta-calca').textContent = senseNeu >= 10 ? NOSAP : 'Enlloc';
      $('ruta-calca-d').textContent = capDada ? SENSE : neuKm > 0 ? (senseNeu >= 10 ? 'Cap tram llarg de neu continuada a la part amb dades' : 'La neu no és continuada en cap tram llarg')
        : senseNeu >= 10 ? 'No s\'hi ha vist neu a la part amb dades' : 'No hi ha neu a la ruta';
    }
    var dl = r.dret > 0 ? ['A la ruta o a menys de 60\u00a0m'] : r.senseRel > 0 ? [] : ['El relleu de 30\u00a0m no n\'hi marca cap'];
    if (r.dretNeu > 0) { dl.push(km(r.dretNeu) + '\u00a0km amb neu'); }
    if (r.dretNd > 0) { dl.push(km(r.dretNd) + '\u00a0km sense dades de neu'); }
    if (r.senseRel > 0) { dl.push(km(Math.max(10, r.senseRel)) + '\u00a0km sense dades de pendent'); }
    $('ruta-dret').textContent = r.dret > 0 || !(r.senseRel > 0) ? km(r.dret) + NBKM : NOSAP;
    $('ruta-dret-d').innerHTML = trossos(dl);

    pintaPerfil(r);
    pintaGruix(r);
    pintaTrams(r);
    pintaBpa(r);
  }

  // Trams de 30° o més com a franges contínues darrere del perfil (abans, una barra per mostra: es veien ratlles)
  function bandesDret(r, maxY) {
    return { id: 'bandesDret', beforeDatasetsDraw: function (ch) {
      var xs = ch.scales.x, ys = ch.scales.y, cx = ch.ctx, m = r.m, top = ys.getPixelForValue(maxY), baix = ch.chartArea.bottom, i = 0;
      cx.save(); cx.fillStyle = 'rgba(225,40,40,.16)';
      while (i < m.length) {
        if (!(m[i].pmax >= 30)) { i++; continue; }
        var j = i; while (j + 1 < m.length && m[j + 1].pmax >= 30) { j++; }
        // cada mostra representa mig pas a banda i banda
        var d0 = i > 0 ? (m[i - 1].d + m[i].d) / 2 : m[i].d, d1 = j < m.length - 1 ? (m[j].d + m[j + 1].d) / 2 : m[j].d;
        var a = xs.getPixelForValue(d0 / 1000), b = xs.getPixelForValue(d1 / 1000);
        cx.fillRect(a, top, Math.max(2, b - a), baix - top);
        i = j + 1;
      }
      cx.restore();
    } };
  }

  function eixIgual(e) { e.width = 60; }   // els dos gràfics comencen al mateix lloc: el km coincideix de l'un a l'altre
  function pintaPerfil(r) {
    if (typeof Chart === 'undefined') { return; }
    var f = fosc(), c = f ? '#9aabc2' : '#5b6475', gr = f ? 'rgba(154,171,194,.15)' : 'rgba(91,100,117,.12)';
    var dades = r.m.map(function (p) { return { x: p.d / 1000, y: p.alt == null ? null : Math.round(p.alt) }; });
    // Límits de l'eix en múltiples del pas de les marques: cap marca irregular a dalt (p. ex. 3.100 sobre 2.800)
    var pasY = r.max - r.min > 1500 ? 500 : r.max - r.min > 600 ? 200 : 100;
    var maxY = Math.ceil((r.max + 50) / pasY) * pasY, minY = Math.max(0, Math.floor((r.min - 50) / pasY) * pasY);
    if (grafic) { grafic.destroy(); }
    grafic = new Chart($('ruta-perfil'), {
      type: 'line',
      data: { datasets: [
        { label: 'Altitud', data: dades, borderWidth: 3, pointRadius: 0, tension: 0.2, fill: { target: 'origin' },
          segment: { borderColor: function (ctx) { return COLORS[r.m[ctx.p1DataIndex].neu]; } },
          borderColor: COLORS.neu, backgroundColor: f ? 'rgba(77,163,255,.10)' : 'rgba(31,111,235,.08)', order: 1 },
      ] },
      plugins: [bandesDret(r, maxY)],
      options: {
        maintainAspectRatio: false, animation: false, interaction: { mode: 'index', intersect: false },
        plugins: { legend: { display: false },
          tooltip: { filter: function (it) { return it.datasetIndex === 0; },
            callbacks: { title: function (it) { return 'Km ' + nf(it[0].parsed.x, 2); },
              label: function (it) {
                var p = r.m[it.dataIndex];
                return [nf(it.parsed.y) + '\u00a0m · ' + NOMS[p.neu], 'Pendent: ' + (p.pend == null ? '–' : Math.round(p.pend) + '° ' + (sectorDe(p.or) || '')) + (p.pmax >= 30 ? ' · fins a ' + Math.round(p.pmax) + '° a tocar' : '')];
              } } } },
        scales: {
          x: { type: 'linear', min: 0, max: r.dist / 1000, title: { display: true, text: 'km', color: c }, ticks: { color: c, callback: function (v) { return nf(v, v % 1 ? 1 : 0); } }, grid: { color: gr } },   // 4,8 i no 4.8
          y: { min: minY, max: maxY, title: { display: true, text: 'm', color: c }, ticks: { color: c, stepSize: pasY, callback: function (v) { return nf(v); } }, grid: { color: gr }, afterFit: eixIgual }
        }
      }
    });
  }

  var A_BPA = '<a href="https://bpa.icgc.cat/" target="_blank" rel="noopener">';
  // Gruix de neu estimat al llarg de la ruta: el mateix càlcul que el mapa «Gruix de neu» de la portada (gruix.js, funció ruta).
  // Es baixa quan ja hi ha una ruta. La línia és la mitjana de 250 m al voltant de cada punt: el model no dona més detall.
  var GX_JS = ['xema-mapa.js?v=40', 'gruix.js?v=43'], gxCodi = null, grafGruix = null;   // les versions, les mateixes que a index.html (prova_gruix.js)
  function codiGruix() {
    return gxCodi || (gxCodi = GX_JS.reduce(function (p, u) {
      return p.then(function () { return new Promise(function (ok, ko) { var sc = document.createElement('script'); sc.src = u; sc.onload = ok; sc.onerror = ko; document.head.appendChild(sc); }); });
    }, Promise.resolve()).catch(function (e) { gxCodi = null; throw e; }));
  }
  function suavitza(g) {
    return g.map(function (v, i) {
      if (v == null) { return null; }
      var s = 0, n = 0; for (var j = Math.max(0, i - 5); j <= Math.min(g.length - 1, i + 5); j++) { if (g[j] != null) { s += g[j]; n++; } }
      return s / n;
    });
  }
  function pintaGruix(r) {
    var caixa = $('ruta-gruix'), txt = $('ruta-gruix-t'), lloc = caixa.querySelector('.lloc');
    if (!r.data || !r.m.some(function (p) { return p.neu !== 'fora'; })) { caixa.hidden = true; return; }
    caixa.hidden = false;
    if (r.gx) { dibuixaGruix(r); return; }
    lloc.hidden = lloc.nextElementSibling.hidden = true; txt.innerHTML = '<span>Es calcula amb les lectures d\'ara de les estacions…</span>';
    var veia;
    codiGruix().then(function () {
      // El gruix es retalla, com al mapa de la portada, amb la imatge de cada zona, encara que la ruta passi per zones de dates diferents
      return !NE || r.data === NE.data ? null : carregaPecesNeu(r.m, NE.peces);
    }).then(function () {
      veia = r.m.map(function (p) { return NE && r.data !== NE.data && p.zona && neuA(NE.peces, p.lat, p.lon) || p.neu; });
      return window.Gruix.ruta(N.data, r.m.map(function (p, i) {
        return { lat: p.lat, lon: p.lon, alt: p.neu === 'fora' ? null : p.alt, neu: veia[i] === 'nuvol' ? null : veia[i] === 'sense' ? 0 : 1 };
      }), NE && { data: NE.data, zones: NE.zones, mapa: NE.mapa });
    }).then(function (x) {
      r.gx = x; x.veia = veia.map(function (v, i) { return v === 'sense' && r.m[i].neu === 'sense' ? 'sense' : 'neu'; }); x.s = suavitza(x.g); x.nova = x.vella ? null : x.dates.filter(function (d, i) { return veia[i] === 'sense' && x.g[i] >= 1; }).sort()[0];
      if (ruta === r) { dibuixaGruix(r); }
    }).catch(function (e) {
      if (window.console) { console.warn('gruix de la ruta', e); }
      if (ruta === r) { txt.innerHTML = '<span>Ara no es pot calcular: falten lectures de les estacions.</span>'; }
    });
  }
  function dibuixaGruix(r) {
    var x = r.gx, txt = $('ruta-gruix-t'), lloc = $('ruta-gruix').querySelector('.lloc');
    var amb = x.g.filter(function (v) { return v != null && v >= 1; });
    // A cada punt, on cauen 8 de cada 10 mesures segons el gruix, les estacions del voltant i com s'assemblen avui les lectures
    var L = x.L = x.L || x.s.map(function (v, i) { return v == null ? null : v < 1 ? { p10: 0, p90: 0 } : x.interval(i, v); });
    if (!amb.length) { lloc.hidden = lloc.nextElementSibling.hidden = true; txt.innerHTML = '<span>' + (x.g.some(function (v) { return v != null; }) ? 'A la ruta no hi ha neu, o quasi gens.' : 'La ruta passa per sota de 1.000\u00a0m, on no s\'estima el gruix.') + '</span>'; return; }
    var LA = L.filter(function (q, i) { return q && x.g[i] >= 1; }), m = { p10: 0, p90: 0 };
    LA.forEach(function (q) { m.p10 += q.p10 / LA.length; m.p90 += q.p90 / LA.length; });
    var mitj = amb.reduce(function (a, b) { return a + b; }, 0) / amb.length, n5 = function (v) { return v < 10 ? 'menys de 10' : 'uns ' + Math.round(v / 5) * 5; };
    txt.innerHTML = '<span>On hi ha neu, ' + n5(mitj) + '\u00a0cm de mitjana.</span> <span>En un punt concret, 8 de cada 10 vegades n\'hi ha entre ' + nf(Math.round(m.p10 / 5) * 5) + ' i ' + nf(Math.round(m.p90 / 5) * 5) + '\u00a0cm.</span> ' +
      (x.nova ? '<span>Inclou la neu que ha caigut des de la imatge ' + dEl('del', dataCurta(x.nova)) + ', quan una part de la ruta encara no en tenia.</span> ' : '') +
      '<span>Surt de les estacions, no s\'ha mesurat a la ruta, i no diu res del perill d\'allaus.</span>';
    if (typeof Chart === 'undefined') { return; }
    lloc.hidden = false; lloc.nextElementSibling.hidden = false;
    var f = fosc(), c = f ? '#9aabc2' : '#5b6475', gr = f ? 'rgba(154,171,194,.15)' : 'rgba(91,100,117,.12)', color = f ? '#5b8def' : '#2560cc';
    function serie(k) { return x.s.map(function (v, i) { return { x: r.m[i].d / 1000, y: v == null ? null : k ? L[i][k] : v }; }); }
    var dal = serie('p90'), maxY = Math.max.apply(null, dal.map(function (p) { return p.y || 0; })), pas = maxY > 160 ? 100 : maxY > 60 ? 50 : 20;
    if (grafGruix) { grafGruix.destroy(); }
    grafGruix = new Chart($('ruta-gruix-g'), {
      type: 'line',
      data: { datasets: [
        { data: serie(), borderColor: color, borderWidth: 2.5, pointRadius: 0, tension: 0.2, order: 1 },
        { data: dal, borderWidth: 0, pointRadius: 0, tension: 0.2, fill: '+1', backgroundColor: f ? 'rgba(143,180,255,.20)' : 'rgba(37,96,204,.14)', order: 2 },
        { data: serie('p10'), borderWidth: 0, pointRadius: 0, tension: 0.2, order: 3 }
      ] },
      options: {
        maintainAspectRatio: false, animation: false, interaction: { mode: 'index', intersect: false },
        plugins: { legend: { display: false }, tooltip: { filter: function (it) { return it.datasetIndex === 0; },
          callbacks: { title: function (it) { return it.length ? 'Km ' + nf(it[0].parsed.x, 2) : ''; }, label: function (it) { return 'Gruix estimat: ' + (it.parsed.y < 1 ? (x.veia[it.dataIndex] === 'sense' ? 'sense neu' : 'menys de 5\u00a0cm') : n5(it.parsed.y) + '\u00a0cm'); } } } },
        scales: {
          x: { type: 'linear', min: 0, max: r.dist / 1000, title: { display: true, text: 'km', color: c }, ticks: { color: c, callback: function (v) { return nf(v, v % 1 ? 1 : 0); } }, grid: { color: gr } },
          y: { min: 0, max: Math.max(20, Math.ceil(maxY / pas) * pas), title: { display: true, text: 'cm', color: c }, ticks: { color: c, stepSize: pas }, grid: { color: gr }, afterFit: eixIgual }
        }
      }
    });
  }

  function pintaTrams(r) {
    // Mai un «✓»: que el relleu de 30 m no marqui cap tram no vol dir que la ruta sigui segura
    var falta = r.senseRel > 0 ? '<p><b>No hi ha dades de pendent en ' + km(Math.max(10, r.senseRel)) + '\u00a0km de la ruta: no se sap si hi ha terreny de 30° o més.</b></p>' : '';
    var fonts = '<p class="peu"><span>Per al perill d\'allaus:</span> ' + A_BPA + 'Butlletí d\'allaus (BPA)</a> · <a href="' + window.URL_GEOINDEX + '" target="_blank" rel="noopener">Geoíndex d\'allaus de l\'ICGC</a></p>';
    var el = $('ruta-trams'), curts = r.m.some(function (p) { return p.pmax >= 30; });
    if (!r.trams.length) {
      el.innerHTML = '<h4>Trams de 30° o més</h4>' + falta +
        (curts ? '<p>Només s\'hi veuen passos curts de 30° o més (' + km(Math.max(10, r.dret)) + '\u00a0km en total).</p>'
          : falta ? '' : '<p>El relleu de 30\u00a0m no marca cap tram de 30° o més a la ruta ni als 60\u00a0m del voltant.</p>') +
        '<p>Això no vol dir que la ruta sigui segura: una allau pot venir del vessant de sobre, i les canals estretes i les cornises no surten en un relleu de 30\u00a0m.</p>' + fonts;
      return;
    }
    el.innerHTML = '<h4>Trams de 30° o més</h4>' + falta + '<ol>' + r.trams.map(function (t) {
      var alt = t.altMin == null ? '–' : nf(Math.round(t.altMin / 10) * 10) + (t.altMax - t.altMin > 20 ? '–' + nf(Math.round(t.altMax / 10) * 10) : '') + '\u00a0m';
      return '<li class="' + (t.ambNeu ? 'amb-neu' : '') + '"><b>Km ' + km(t.ini.d) + (t.fi.d - t.ini.d > 50 ? '–' + km(t.fi.d) : '') + '</b>' + (t.torna ? ' <span>i a la tornada</span>, ' + t.torna.map(function (q) { return 'km ' + km(q[0]) + (q[1] - q[0] > 50 ? '–' + km(q[1]) : ''); }).join(', ') : '') + ' · <span>' + alt +
        '</span> · <span>fins a ' + Math.round(t.pmax) + '°</span> · <span>vessant</span> ' + (t.or.length ? t.or.map(function (o) { return '<span>' + o + '</span>'; }).join(', ') : '–') +
        ' · ' + textNeu(t).map(function (x) { return '<span class="ruta-et">' + x + '</span>'; }).join(' · ') + '</li>';
    }).join('') + '</ol><p class="peu">Es compta el pendent de la ruta i el dels 60\u00a0m del voltant: una allau pot venir del vessant de sobre. El relleu és de 30\u00a0m: les canals estretes i les cornises no hi surten.</p>' + fonts;
  }

  // Fora de les zones de l'ICGC, cada territori té el seu butlletí oficial (també a muntanya.js i full-sortida.html)
  var BPA_VEINS = '<a href="https://www.meteo.ad/estatneu" target="_blank" rel="noopener">Andorra (meteo.ad)</a> · <a href="https://meteofrance.com/meteo-montagne" target="_blank" rel="noopener">França (Météo-France)</a> · <a href="https://www.aemet.es/es/eltiempo/prediccion/montana/boletin_peligro_aludes" target="_blank" rel="noopener">Aragó (AEMET)</a>';
  function pintaBpa(r) {
    var el = $('ruta-bpa'), dia = Bpa.avui(), enllac = '<p class="peu">' + A_BPA + 'Butlletí complet a bpa.icgc.cat →</a></p>';
    if (!r.zones.length) {
      el.innerHTML = zones ? '<p><span>Aquesta ruta queda fora de les zones del butlletí de l\'ICGC. Consulta el butlletí oficial del territori per on passes:</span> ' +
        BPA_VEINS + '</p>'
        : '<p>No s\'ha pogut saber a quines zones del butlletí cau la ruta.</p>' + enllac;
      return;
    }
    el.innerHTML = '';
    r.bpaFins = null;
    // Un únic seguiment per al planificador. Si es canvia la ruta durant la consulta,
    // només es repinta la ruta activa i es retiren també les dates de la sortida desada.
    if (!bpa) {
      bpa = { zones: null };
      Bpa.segueix(function (llista) {
        bpa.zones = llista;
        if (ruta && ruta.zones.length) { pintaBpa(ruta); }
      }, function (e) {
        bpa.zones = e ? [] : null;
        if (e) { bpa.zones.motiu = Bpa.motiu(e); }
        if (ruta && ruta.zones.length) { pintaBpa(ruta); }
      });
    }
    var b = bpa.zones;
    if (!b || !b.every(function (z) { return Bpa.vigent(z, dia); })) { el.innerHTML = enllac; return; }
    var perClau = {}, hiHa = false;
    (b || []).forEach(function (z) { perClau[norm(z.nom_zona).slice(0, 8)] = z; });
    el.innerHTML = r.zones.map(function (nom) {
      var z = perClau[norm(nom).slice(0, 8)], g = Bpa.grau(z);
      if (z) { hiHa = true; var f = String(z.datavalidesabutlleti || z.databutlleti || dia).slice(0, 10); if (!r.bpaFins || f < r.bpaFins) { r.bpaFins = f; } }   // per a la sortida desada (sortida.js)
      var probs = z ? (z.problems || []).map(function (p) { return esc(p.tipus_situacio); }).join(', ') : '';
      return '<div class="ruta-bpa-z"><span class="num" style="background:' + (g ? GRAUS[g][1] : '#cfd6e0') + ';color:' + (g === 5 ? '#fff' : '#111') + '">' + (g || '–') + '</span>' +
        '<span><b>' + esc(nom) + '</b><br><span>' + (g ? 'Perill ' + GRAUS[g][0].toLowerCase() : z ? 'Sense grau' : b && b.motiu ? '<span translate="no">' + esc(b.motiu) + '</span>' : b && b.length ? 'Aquesta zona no surt al butlletí d\'avui' : 'No s\'ha pogut carregar el butlletí') + '</span>' + (probs ? ' · <span>' + probs + '</span>' : '') + (Bpa.frase(z) ? '<br><small>' + Bpa.frase(z) + '</small>' : '') + '</span></div>';
    }).join('') + (r.foraZona >= 100 ? '<p class="peu ruta-bpa-fora">' + km(r.foraZona) + '\u00a0km de la ruta són fora de les zones del butlletí de l\'ICGC, i el grau de sobre no hi val. <span>Butlletins oficials dels territoris veïns:</span> ' + BPA_VEINS + '</p>' : '') +
      (hiHa ? '<p class="peu"><span>Perill d\'allaus d\'avui a les zones per on passa la ruta.</span> <span translate="no">' + esc(Bpa.emissio(r.zones.map(function (nom) { return perClau[norm(nom).slice(0, 8)]; }))) + '</span></p>' : '') + enllac;
  }

  // =================== CONTROLS ===================
  // Traces de Strava, Wikiloc, Komoot, Garmin…: GPX, KML/KMZ, TCX, FIT, GeoJSON (ruta-importa.js, es baixa quan cal)
  function importa() {
    if (window.RutaImporta) { return Promise.resolve(window.RutaImporta); }
    return new Promise(function (ok, ko) { var sc = document.createElement('script'); sc.src = 'ruta-importa.js?v=7'; sc.onload = function () { ok(window.RutaImporta); }; sc.onerror = function () { ko({ importa: true, message: 'No s\'ha pogut carregar el lector de fitxers. Comprova la connexió i torna-ho a provar.' }); }; document.head.appendChild(sc); });
  }
  function llegeixFitxer(f) {
    if (!f) { return; }
    var valida = nova();
    estat('Llegint el fitxer…');
    importa().then(function (RI) { return RI.llegeix(f); }).then(function (r) {
      if (!valida()) { return; }
      if (window.RutaTraca && dibuix.actiu) { modeDibuix(false); }
      processa(r.nom || f.name.replace(/\.[^.]+$/, ''), r.punts, null, r.avisos);
    }).catch(function (e) { if (!valida()) { return; } buida(); estat(e && e.importa ? e.message : 'No s\'ha pogut llegir el fitxer.'); });
  }
  // «Des de … fins a …» (ruta-desti.js): una ruta clàssica s'obre amb la seva traça; la resta es traça sola pels camins
  function triaDesti(inici, desti) {
    var nom = inici.nom + ' – ' + desti.nom, valida = nova(true, inici.ruta && inici.ruta.id);
    if (inici.ruta) {
      if (dibuix.actiu) { modeDibuix(false); }
      estat('Calculant la ruta…');
      fetch(inici.ruta.gpx).then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.text(); })
        .then(function (t) { return llegeixGpx(t); })
        .catch(function () { return { punts: inici.ruta.traca.map(function (p) { return { lat: p[0], lon: p[1] }; }) }; })
        .then(function (g) { if (valida()) { processa(inici.ruta.nom || g.nom, g.punts, undefined, null, 0, inici.ruta.id); } });
      return;
    }
    if (!window.RutaTraca) { return; }
    modeDibuix(true);
    window.RutaTraca.posa([{ lat: inici.lat, lon: inici.lon }, { lat: desti.lat, lon: desti.lon }], { nom: nom, analitza: true });
  }
  // Els controls responen des del primer moment. El que es demana abans que el relleu i el mapa siguin a punt (poca cobertura)
  // es fa quan ho són; si no s'han pogut carregar, es tornen a demanar. Només compta l'última cosa demanada
  var llest = false, engegada = null, pendent = null;
  var ES_CLASSICA = /^#classica=([a-z0-9-]{1,60})$/, HASH0 = location.hash, CLASSICA = (HASH0.match(ES_CLASSICA) || [])[1];   // es llegeix ara: muntanya.js pot canviar el hash
  marcaEntrada(); window.addEventListener('pageshow', function () { setTimeout(marcaEntrada); });   // comu.js hi pot treure l'estat
  function quanLlest(fn) {
    if (llest) { fn(); return; }
    pendent = fn;
    $('ruta-rebut').hidden = false;
    init();
  }
  function init() {
    if (engegada) { return; }
    engegada = Promise.all([
      json('dades/relleu/index.json'),
      json('dades/actual.json').catch(function () { return null; }),
      json('dades/zones.geojson').catch(function () { return null; })
    ]).then(function (r) {
      R.idx = r[0]; actual = r[1]; zones = r[2];
      return carregaNeu(actual);
    }).then(function () {
      if (!mapa) { creaMapa(); }
      llest = true;
      $('ruta-carrega').hidden = true; $('ruta-rebut').hidden = true;
      if (pendent) { var fn = pendent; pendent = null; fn(); return; }
      if (nDemanat) { return; }   // mentre carregava s'ha triat o esborrat alguna cosa: la de l'enllaç ja no val
      // Des d'una pàgina de ruta (rutes/ID.html → muntanya.html?gpx=ID#ruta): la ruta ja s'obre analitzada
      // o des d'un enllaç copiat de l'adreça amb una ruta clàssica oberta (#classica=ID). Si l'adreça porta una altra cosa (una ruta
      // dibuixada, un lloc), mana ella i no el ?gpx= que hi ha quedat
      var gpxId = CLASSICA || /^(#ruta)?$/.test(HASH0) && (location.search.match(/[?&]gpx=([a-z0-9-]{1,60})(?:&|$)/) || [])[1];
      if (gpxId) {
        var valida = nova(true, gpxId);   // la tria la pàgina: el que s'hagi començat a omplir (sortida, GPS) continua
        if (CLASSICA) { $('ruta').scrollIntoView({ block: 'start' }); }
        fetch('dades/rutes/gpx/' + gpxId + '.gpx').then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.text(); })
          .then(function (t) { var g = llegeixGpx(t); if (g.punts.length < 2) { throw new Error('buida'); } if (valida()) { processa(g.nom, g.punts, undefined, null, 0, gpxId); } })
          .catch(function () { if (valida()) { estat('No s\'ha pogut carregar la ruta. Comprova la connexió i torna-ho a provar.'); } });
      }
      // Enllaç a una ruta dibuixada (muntanya.html#traca=…): s'obre amb el resultat; amb «Dibuixa la ruta» es pot retocar
      if (window.RutaTraca && window.RutaTraca.enllac()) { modeDibuix(true); $('ruta').scrollIntoView({ block: 'start' }); window.RutaTraca.analitza(); }
    }).catch(function (e) {
      if (window.console) { console.warn('ruta', e); }
      engegada = null; pendent = null;
      $('ruta-rebut').hidden = true; $('ruta-carrega').hidden = false;
      $('ruta-carrega').textContent = 'No s\'ha pogut carregar el relleu. Comprova la connexió i torna-ho a provar.';
    });
  }
  function dibuixa() {
    // Una ruta que no ve del dibuix (ruta clàssica, fitxer): s'hi posen uns quants punts de control perquè es pugui retocar, en lloc de començar de zero
    var sembra = !dibuix.actiu && ruta && !deDibuix && window.RutaTraca && ruta.m && ruta.m.length > 2 ? ruta : null;
    nova();
    modeDibuix(!dibuix.actiu);
    if (sembra) {
      // Els punts que més dibuixen la traça (Douglas–Peucker, com a molt 41): cada 120 m tallava els revolts i l'escurçava fins a un 6 %
      var kx = 111320 * Math.cos(sembra.m[0].lat * Math.PI / 180), tol = 4, pts;
      var xy = sembra.m.map(function (p) { var q = L.point(p.lon * kx, p.lat * 110540); q.lat = p.lat; q.lon = p.lon; return q; });
      do { pts = L.LineUtil.simplify(xy, tol); tol *= 1.25; } while (pts.length > 41);
      pts = pts.map(function (q) { return { lat: q.lat, lon: q.lon }; });
      window.RutaTraca.posa(pts, { nom: sembra.nom, activitat: sembra.activitat, mode: 'recte' });   // trams rectes: la ruta es queda pràcticament on era
      deDibuix = true;   // des d'ara mana el dibuix: en tancar-lo i tornar-lo a obrir no s'ha de tornar a sembrar al damunt dels retocs
    }
    if (dibuix.actiu) { $('ruta-mapa').scrollIntoView({ behavior: 'smooth', block: 'center' }); }
  }
  function obreFitxer(f) { if (f) { quanLlest(function () { llegeixFitxer(f); }); } }
  function controls() {
    var inp = $('ruta-fitxer'), zona = $('ruta-deixa');
    if (!inp) { return; }
    inp.addEventListener('change', function () { obreFitxer(this.files[0]); this.value = ''; });
    if (inp.files && inp.files[0]) { obreFitxer(inp.files[0]); inp.value = ''; }   // triat abans que arribés aquest script
    ['dragenter', 'dragover'].forEach(function (ev) { zona.addEventListener(ev, function (e) { e.preventDefault(); zona.classList.add('sobre'); }); });
    ['dragleave', 'drop'].forEach(function (ev) { zona.addEventListener(ev, function () { zona.classList.remove('sobre'); }); });
    zona.addEventListener('drop', function (e) { e.preventDefault(); obreFitxer(e.dataTransfer.files[0]); });
    $('ruta-dibuixa').addEventListener('click', function () { quanLlest(dibuixa); });
    if ($('ruta-full')) { $('ruta-full').addEventListener('click', fullSortida); }
    if ($('ruta-gpx')) { $('ruta-gpx').addEventListener('click', desaGpx); }
    $('ruta-exemple').addEventListener('click', function () {
      quanLlest(function () {
        var valida = nova();
        fetch('dades/relleu/exemple-nuria-puigmal.gpx').then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.text(); })
          .then(function (t) { var g = llegeixGpx(t); if (valida()) { processa(g.nom, g.punts); } })
          .catch(function () { if (valida()) { estat('No s\'ha pogut carregar l\'exemple. Comprova la connexió i torna-ho a provar.'); } });
      });
    });
    $('ruta-temps-d').addEventListener('click', function (e) {
      if (!e.target.closest('.ruta-act') || !ruta) { return; }
      ruta.activitat = ruta.activitat === 'peu' ? 'esqui' : 'peu';
      try { localStorage.setItem('ruta-activitat', ruta.activitat); } catch (er) { /* res */ }
      pintaTemps(ruta); var b = $('ruta-temps-d').querySelector('.ruta-act'); if (b) { b.focus({ preventScroll: true }); }
    });
    new MutationObserver(function () { if (ruta) { pintaPerfil(ruta); pintaGruix(ruta); } }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema'] });
    if (window.RutaDesti && $('ruta-desti')) {
      RD = window.RutaDesti.activa($('ruta-desti'), { onTria: function (a, b) { quanLlest(function () { triaDesti(a, b); }); },
        // en esborrar un dels dos punts, el resultat de la ruta d'abans ja no val
        onBuida: function () { nova(true); if (!dibuix.actiu && capaRuta) { buida(); } } });
      // Des de la fitxa d'un cim o d'un refugi (muntanya.js)
      window.planificaFins = function (ll) {
        if (dibuix.actiu) { modeDibuix(false); }
        nova();
        if (ruta) { buida(); }
        RD.posaDesti(ll);
        $('ruta-desti').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
      };
    }
  }

  controls();
  // Un botó tocat abans que arribés aquest script (muntanya.html ho apunta)
  var toc = window.rutaToc && $(window.rutaToc); window.rutaToc = false;
  if (toc) { toc.click(); }
  if (CLASSICA || window.RutaTraca && window.RutaTraca.enllac()) { init(); } else { quanEsVegi('ruta', init); }
})();
