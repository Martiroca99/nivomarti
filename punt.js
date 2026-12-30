// Toca qualsevol cim: en tocar un punt dels mapes, l'altitud, el pendent, l'orientació i la neu d'avui.
// Tot al navegador, sense cap servei extern:
//   dades/relleu/index.json + r_FILA_COL.webp  relleu Copernicus GLO-30 (~30 m), altitud = R*256 + G
//   capa de neu del mapa (actual.json -> mapa.capes.neu_parts, 20 m, Web Mercator)
//   perfil del dia de la zona (actual.json -> zones[zona].perfil: % nevat per franja i orientació)
//   última vegada que es va veure cada punt (dades/neu_punt/vist.png, scripts/vist.py): només si el punt és sota un núvol
//   calendari habitual de la neu per píxel (dades/neu_punt/, scripts/neu_punt.py): només en obrir la primera fitxa
// Ús: Punt.activa(mapa, { extraFn: function (o) { return html; } })  ·  Punt.popup(mapa, latlng, opcions)  ·  Punt.info(lat, lon) -> Promise
// Amb desat = { mapa, cau } (o una funció que el torna), la neu i la data són les d'un mapa desat (sortida.js), no les de l'última imatge
(function () {
  'use strict';
  function dEl(a, d) { return window.elDia ? window.elDia(a, d) : a + ' ' + d; }      // «l'11 de gener», no «el 11» (comu.js)
  var ORIENT = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
  var MESOS = ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'];
  var EST = {
    neu: ['❄', 'Neu', 'p-neu'], clapes: ['◐', 'Clapes de neu', 'p-clapes'], sense: ['○', 'Sense neu', 'p-sense'],
    nuvol: ['☁', 'No es veu: núvol', 'p-nuvol']
  };

  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  // Un formatador per idioma i decimals, desat a la mateixa funció (crear-ne un per xifra era lent al mòbil; mateix text)
  function nf(x) { var k = 'ca-ES', f = (nf.c || (nf.c = {}))[k] || (nf.c[k] = new Intl.NumberFormat('ca-ES', { maximumFractionDigits: 0 })); return f.format(Number(x)); }
  function json(u) { return fetch(u).then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); }); }
  function dataCat(iso) { var p = String(iso).slice(0, 10).split('-'); return Number(p[2]) + ' ' + MESOS[Number(p[1]) - 1]; }
  function carregaImatge(u) {
    return new Promise(function (ok, ko) { var im = new Image(); im.onload = function () { ok(im); }; im.onerror = ko; im.src = u; });
  }
  function pixelsDe(im) {
    var c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
    var cx = c.getContext('2d', { willReadFrequently: true }); cx.drawImage(im, 0, 0);
    return { w: c.width, h: c.height, d: cx.getImageData(0, 0, c.width, c.height).data };
  }
  var memo = {};
  function un(u) { return memo[u] || (memo[u] = json(u).catch(function () { delete memo[u]; return null; })); }

  // =================== RELLEU (peces de 512 x 512, ~30 m) ===================
  // El del Pirineu català i Andorra i, on aquest no arriba, els de les altres regions (scripts/relleu_regions.py)
  var RELLEUS = ['dades/relleu/', 'dades/relleu/regions/', 'dades/relleu/oest/'].map(function (dir) { return { dir: dir, idx: null, peces: {}, pendents: {} }; });
  function peca(R, k) {
    if (R.peces[k] !== undefined) { return Promise.resolve(R.peces[k]); }
    if (R.pendents[k]) { return R.pendents[k]; }
    if (R.idx.peces.indexOf(k) < 0) { R.peces[k] = null; return Promise.resolve(null); }
    return (R.pendents[k] = carregaImatge(R.dir + 'r_' + k + '.webp').then(function (im) {
      var p = pixelsDe(im), alt = new Int16Array(p.w * p.h);
      for (var i = 0; i < alt.length; i++) { alt[i] = p.d[i * 4] * 256 + p.d[i * 4 + 1]; }
      return (R.peces[k] = { w: p.w, alt: alt });
    }, function () { delete R.pendents[k]; return null; }));
  }
  function altPix(R, x, y) {
    if (x < 0 || y < 0 || x >= R.idx.ample || y >= R.idx.alt) { return null; }
    var P = R.idx.peca, p = R.peces[Math.floor(y / P) + '_' + Math.floor(x / P)]; if (!p) { return null; }
    var v = p.alt[(y % P) * p.w + (x % P)];
    return v > 0 ? v : null;
  }
  function relleu(lat, lon) {
    return RELLEUS.reduce(function (p, R) { return p.then(function (r) { return r || relleuDe(R, lat, lon); }); }, Promise.resolve(null));
  }
  function relleuDe(R, lat, lon) {
    return un(R.dir + 'index.json').then(function (idx) {
      if (!idx) { return null; }
      R.idx = idx;
      var x = (lon - idx.oest) / idx.pas_lon, y = (idx.nord - lat) / idx.pas_lat, P = idx.peca, cl = {};
      if (x < 2 || y < 2 || x >= idx.ample - 2 || y >= idx.alt - 2) { return null; }
      [-2, 2].forEach(function (dy) { [-2, 2].forEach(function (dx) { cl[Math.floor((y + dy) / P) + '_' + Math.floor((x + dx) / P)] = 1; }); });
      return Promise.all(Object.keys(cl).map(function (k) { return peca(R, k); })).then(function () {
        // Altitud bilineal
        var xa = x - 0.5, ya = y - 0.5, x0 = Math.floor(xa), y0 = Math.floor(ya), fx = xa - x0, fy = ya - y0;
        var a = altPix(R, x0, y0), b = altPix(R, x0 + 1, y0), c = altPix(R, x0, y0 + 1), d = altPix(R, x0 + 1, y0 + 1);
        if (a == null) { return null; }
        var alt = (b == null || c == null || d == null) ? a : a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy;
        // Pendent i orientació (Horn) al píxel tocat
        var X = Math.floor(x), Y = Math.floor(y), z = [];
        for (var j = -1; j <= 1; j++) { for (var i = -1; i <= 1; i++) { var v = altPix(R, X + i, Y + j); if (v == null) { return { alt: alt }; } z.push(v); } }
        var ddx = idx.pas_lon * 111320 * Math.cos(lat * Math.PI / 180), ddy = idx.pas_lat * 110574;
        var gx = ((z[2] + 2 * z[5] + z[8]) - (z[0] + 2 * z[3] + z[6])) / (8 * ddx);
        var gn = ((z[0] + 2 * z[1] + z[2]) - (z[6] + 2 * z[7] + z[8])) / (8 * ddy);
        // Pendent màxim a ±1 píxel (~30 m): una canal estreta no s'ha d'escapar
        var pmax = 0;
        for (j = -1; j <= 1; j++) {
          for (i = -1; i <= 1; i++) {
            var w = [];
            for (var q = -1; q <= 1; q++) { for (var r = -1; r <= 1; r++) { var u = altPix(R, X + i + r, Y + j + q); w.push(u); } }
            if (w.some(function (k) { return k == null; })) { continue; }
            var hx = ((w[2] + 2 * w[5] + w[8]) - (w[0] + 2 * w[3] + w[6])) / (8 * ddx), hn = ((w[0] + 2 * w[1] + w[2]) - (w[6] + 2 * w[7] + w[8])) / (8 * ddy);
            pmax = Math.max(pmax, Math.atan(Math.sqrt(hx * hx + hn * hn)) * 180 / Math.PI);
          }
        }
        return {
          alt: alt,
          pend: Math.atan(Math.sqrt(gx * gx + gn * gn)) * 180 / Math.PI,
          pmax: pmax,
          az: (Math.atan2(-gx, -gn) * 180 / Math.PI + 360) % 360
        };
      });
    });
  }

  // =================== NEU D'AVUI (capa del mapa) ===================
  var N = {};   // les peces de cada capa, per l'enllaç de la seva imatge general (la del Pirineu català i les de les altres regions)
  function mercY(lat) { var r = lat * Math.PI / 180; return Math.log(Math.tan(Math.PI / 4 + r / 2)); }
  // El fitxer d'un mapa desat es diu igual que el d'ara: demanat a la xarxa donaria la neu d'una altra imatge
  function carregaDesada(u, cau) {
    return caches.open(cau).then(function (c) { return c.match(new URL(u, document.baseURI).href); }).then(function (r) { if (!r) { throw new Error('no desada'); } return r.blob(); }).then(function (b) {
      var bu = URL.createObjectURL(b), fi = function () { URL.revokeObjectURL(bu); };
      return carregaImatge(bu).then(function (im) { fi(); return im; }, function (e) { fi(); throw e; });
    });
  }
  function neu(actual, lat, lon, cau) {
    var m = actual && actual.mapa;
    if (!m || !m.capes) { return Promise.resolve(null); }
    var v = '?v=' + encodeURIComponent(m.v || m.data), clau = m.capes.neu + (cau ? v : '');
    if (!N[clau]) {
      var parts = (m.capes.neu_parts && m.capes.neu_parts.length) ? m.capes.neu_parts : [{ fitxer: m.capes.neu, limits: m.limits }];
      N[clau] = parts.map(function (p) { return { lim: p.limits, url: p.fitxer + v, px: null }; });
    }
    var q = N[clau].filter(function (p) { var l = p.lim; return lat >= l[0][0] && lat <= l[1][0] && lon >= l[0][1] && lon <= l[1][1]; })[0];
    if (!q) { return Promise.resolve(null); }
    if (!q.px) { q.px = (cau ? carregaDesada(q.url, cau) : carregaImatge(q.url)).then(pixelsDe, function () { q.px = null; return null; }); }
    return Promise.resolve(q.px).then(function (px) {
      if (!px) { return null; }
      q.px = px;
      var l = q.lim, x = (lon - l[0][1]) / (l[1][1] - l[0][1]) * px.w;
      var y = (mercY(l[1][0]) - mercY(lat)) / (mercY(l[1][0]) - mercY(l[0][0])) * px.h;
      var n = 0, cl = 0, nv = 0, fo = 0, tot = 0, ple = -1;
      for (var j = -1; j <= 1; j++) {
        for (var i = -1; i <= 1; i++) {
          var X = Math.floor(x) + i, Y = Math.floor(y) + j; if (X < 0 || Y < 0 || X >= px.w || Y >= px.h) { continue; }
          var k = (Y * px.w + X) * 4, r = px.d[k], g = px.d[k + 1], b = px.d[k + 2], a = px.d[k + 3];
          tot++;
          // No es va veure i el mapa hi pinta la neu d'una imatge anterior (scripts/omple.py): el vermell diu quina, i el verd, per què
          if (a > 40 && r >= 33 && r <= 81 && b > 210 && b < 222 && g > 74 && g < 90) { nv++; if (g > 82) { fo++; } if (!i && !j) { ple = Math.round((r - 36) / 6); } }
          else if (a > 40) {
            if (b > r + 40) { if (r < 100) { n++; } else { cl++; } }
            else if (r > 150 && g > 120 && b < 140) { nv++; if (r < 225) { fo++; } }   // (200, 170, 120): on la imatge no arriba
          }
        }
      }
      if (!tot) { return null; }
      if (n / tot >= 0.45) { return 'neu'; }
      if ((n + cl) / tot >= 0.3) { return 'clapes'; }
      if (nv / tot >= 0.45) { return (fo > nv / 2 ? 'fora' : 'nuvol') + (ple >= 0 && (m.capes.omple || [])[ple] ? '+' + m.capes.omple[ple] : ''); }
      return 'sense';
    });
  }

  // =================== BOSC DENS (scripts/bosc.py) ===================
  // Sota els arbres hi pot haver neu que el satèl·lit no veu: només es mira on el mapa no hi veu neu (o n'hi veu a clapes)
  var BP = {};
  function bosc(lat, lon) {
    return un('dades/bosc/index.json').then(function (ix) {
      var q = ix && ix.peces.filter(function (p) { var l = p.limits; return lat >= l[0][0] && lat <= l[1][0] && lon >= l[0][1] && lon <= l[1][1]; })[0];
      if (!q) { return false; }
      var l = q.limits, u = q.fitxer + '?v=' + ix.versio;
      return (BP[u] || (BP[u] = carregaImatge(u).catch(function (e) { delete BP[u]; throw e; }))).then(function (im) {
        // Només el píxel tocat: no cal descodificar tota la peça
        var c = document.createElement('canvas'); c.width = c.height = 1;
        var cx = c.getContext('2d'), W = im.naturalWidth, H = im.naturalHeight;
        var x = Math.min(W - 1, Math.floor((lon - l[0][1]) / (l[1][1] - l[0][1]) * W));
        var y = Math.min(H - 1, Math.floor((mercY(l[1][0]) - mercY(lat)) / (mercY(l[1][0]) - mercY(l[0][0])) * H));
        cx.drawImage(im, x, y, 1, 1, 0, 0, 1, 1);
        return cx.getImageData(0, 0, 1, 1).data[3] > 127;
      });
    }).catch(function () { return false; });
  }

  // =================== CALENDARI HABITUAL DE LA NEU (scripts/neu_punt.py) ===================
  // dades/neu_punt/calendari.png (R = setmana mediana de la primera neu, G = de l'última, B = setmanes amb neu;
  // 254 = poques dades, 255 = mai neu o fora) i calendari_rang.png (R = mínim, G = màxim, B = temporades vàlides).
  // Mateixa graella Web Mercator que el timelapse. Només es baixen en obrir la primera fitxa.
  var CAL = null;
  function calendari(lat, lon) {
    if (!CAL) {
      CAL = un('dades/neu_punt/index.json').then(function (idx) {
        if (!idx || !idx.limits) { return null; }
        var v = '?v=' + encodeURIComponent(idx.signatura || idx.versio);
        return Promise.all([carregaImatge('dades/neu_punt/calendari.png' + v), carregaImatge('dades/neu_punt/calendari_rang.png' + v)]).then(function (ims) {
          return { idx: idx, c: pixelsDe(ims[0]), r: pixelsDe(ims[1]) };
        });
      }).catch(function () { CAL = null; return null; });
    }
    return CAL.then(function (C) {
      if (!C) { return null; }
      var l = C.idx.limits;
      if (lat < l[0][0] || lat > l[1][0] || lon < l[0][1] || lon > l[1][1]) { return null; }
      var X = Math.floor((lon - l[0][1]) / (l[1][1] - l[0][1]) * C.c.w);
      var Y = Math.floor((mercY(l[1][0]) - mercY(lat)) / (mercY(l[1][0]) - mercY(l[0][0])) * C.c.h);
      if (X < 0 || Y < 0 || X >= C.c.w || Y >= C.c.h) { return null; }
      var k = (Y * C.c.w + X) * 4;
      return { pri: C.c.d[k], ult: C.c.d[k + 1], set: C.c.d[k + 2], min: C.r.d[k], max: C.r.d[k + 1], n: C.r.d[k + 2] };
    });
  }
  // =================== ÚLTIMA VEGADA QUE ES VA VEURE EL PUNT (scripts/vist.py) ===================
  // Només es baixa si el punt és sota un núvol a la imatge del mapa: dia de temporada = R + 256·G, B = 0 sense neu, 1 neu, 2 clapes
  var VST = null;
  function vist(lat, lon) {
    if (!VST) {
      VST = un('dades/neu_punt/vist.json').then(function (ix) {
        if (!ix || !ix.limits) { VST = null; return null; }
        return carregaImatge('dades/neu_punt/vist.png?v=' + encodeURIComponent(ix.data)).then(function (im) { return { ix: ix, p: pixelsDe(im) }; });
      }).catch(function () { VST = null; return null; });
    }
    return VST.then(function (V) {
      if (!V) { return null; }
      var l = V.ix.limits, X = Math.floor((lon - l[0][1]) / (l[1][1] - l[0][1]) * V.p.w);
      var Y = Math.floor((mercY(l[1][0]) - mercY(lat)) / (mercY(l[1][0]) - mercY(l[0][0])) * V.p.h);
      if (X < 0 || Y < 0 || X >= V.p.w || Y >= V.p.h) { return null; }
      var k = (Y * V.p.w + X) * 4, c = V.p.d[k + 2];
      if (c > 2) { return null; }
      return { data: new Date(Date.UTC(V.ix.temporada, 9, 1 + V.p.d[k] + 256 * V.p.d[k + 1])).toISOString().slice(0, 10), neu: ['sense', 'neu', 'clapes'][c] };
    });
  }
  // Dies entre una data (AAAA-MM-DD) i avui, pel calendari local
  function faDies(iso) {
    var p = String(iso).slice(0, 10).split('-'), a = new Date(), n = Math.round((Date.UTC(a.getFullYear(), a.getMonth(), a.getDate()) - Date.UTC(+p[0], +p[1] - 1, +p[2])) / 864e5);
    return n <= 0 ? 'avui' : n === 1 ? 'ahir' : 'fa ' + n + ' dies';
  }
  var VIST_TXT = { neu: 'amb neu', clapes: 'amb clapes de neu', sense: 'sense neu' };

  // Setmana (des de l'1 de novembre) -> «principis / mitjan / finals» del mes, pel dia del mig de la setmana
  var MES_LLARG = ['gener', 'febrer', 'març', 'abril', 'maig', 'juny', 'juliol', 'agost', 'setembre', 'octubre', 'novembre', 'desembre'];
  function partMes(w) {
    var d = new Date(Date.UTC(2025, 10, 1 + w * 7 + 3)), dia = d.getUTCDate(), m = MES_LLARG[d.getUTCMonth()];
    var vocal = /^[aeiouàèéíòóú]/.test(m);
    return dia <= 10 ? 'principis ' + (vocal ? 'd\'' : 'de ') + m : dia <= 20 ? 'mitjan ' + m : 'finals ' + (vocal ? 'd\'' : 'de ') + m;
  }
  var BETA = '<a class="beta" href="com-funciona.html#estat-validacio" title="Estimació encara no validada. Mira l\'estat de validació de cada dada.">BETA</a>';
  function htmlCal(c) {
    if (!c || c.set === 255) { return ''; }
    var t = '<div class="punt-cal"><span class="punt-ic" aria-hidden="true">🗓</span> <span>Neu habitual aquí:</span> ';
    if (c.set === 254) { return t + '<span>poques dades</span> ' + BETA + '</div>'; }
    if (c.set === 0) {
      return t + '<span>no n\'hi sol haver</span> <span>(algunes temporades, fins a ' + (c.max === 1 ? '1 setmana' : nf(c.max) + ' setmanes') + ')</span> ' + BETA + '</div>';
    }
    var de = c.pri <= 1 ? 'de principis de novembre' : 'de ' + partMes(c.pri);
    var a = c.ult >= 29 ? 'a finals de maig o més tard' : 'a ' + partMes(c.ult);
    t += '<span>' + de + '</span> <span>' + a + '</span> <span>(' + (c.set === 1 ? '1 setmana' : 'unes ' + nf(c.set) + ' setmanes') + '; entre ' + nf(c.min) + ' i ' + nf(c.max) + ' segons l\'any)</span> ' + BETA;
    // Mini barra de l'1 de novembre a principis de juny (31 setmanes): la franja habitual
    var esq = c.pri * 7 / 217 * 100, ample = Math.max(2, (Math.min(c.ult, 30) - c.pri + 1) * 7 / 217 * 100);
    t += '<div class="punt-cal-barra" aria-hidden="true"><i style="left:' + esq.toFixed(1) + '%;width:' + Math.min(100 - esq, ample).toFixed(1) + '%"></i></div>' +
      '<div class="punt-cal-mesos" aria-hidden="true"><span>nov.</span><span>des.</span><span>gen.</span><span>febr.</span><span>març</span><span>abr.</span><span>maig</span></div>';
    return t + '</div>';
  }

  // =================== ZONES ===================
  function dinsAnell(x, y, a) {
    var dins = false;
    for (var i = 0, j = a.length - 1; i < a.length; j = i++) {
      if (((a[i][1] > y) !== (a[j][1] > y)) && (x < (a[j][0] - a[i][0]) * (y - a[i][1]) / (a[j][1] - a[i][1]) + a[i][0])) { dins = !dins; }
    }
    return dins;
  }
  function zonaDe(zones, lat, lon) {
    if (!zones) { return null; }
    for (var k = 0; k < zones.features.length; k++) {
      var f = zones.features[k], pols = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
      for (var m = 0; m < pols.length; m++) { if (dinsAnell(lon, lat, pols[m][0])) { return f.properties.nom; } }
    }
    return null;
  }
  // tapat: el punt era sota un núvol. Llavors només val la franja del punt: si tampoc no s'hi veia res, null (no se sap),
  // i no pas la xifra d'una franja de més avall, que sovint és 0 % (la mateixa regla que muntanya.js i scripts/llocs.py)
  function pctFranja(actual, zona, alt, or4, tapat) {
    var z = actual && actual.zones && actual.zones[zona], p = z && z.perfil; if (!p || alt == null) { return null; }
    var i = Math.max(0, Math.min(p.franges.length - 1, Math.floor((alt - parseInt(p.franges[0], 10)) / 100)));      // a Andorra comencen a 800 m
    var s = (or4 && p[or4]) || p.total;
    if (tapat) { return s[i]; }
    for (var k = i; k >= 0; k--) { if (s[k] != null) { return s[k]; } }
    return p.total[i];
  }

  // =================== API ===================
  function info(lat, lon, desat) {
    if (typeof desat === 'function') { desat = desat(); }
    if (!desat || !desat.mapa || !desat.mapa.capes || !('caches' in window)) { desat = null; }
    return Promise.all([un('dades/actual.json'), un('dades/zones.geojson'), relleu(lat, lon)]).then(function (r) {
      var actual = r[0], rel = r[2];
      var o = { lat: lat, lon: lon, zona: zonaDe(r[1], lat, lon), data: actual && actual.mapa ? actual.mapa.data : actual && actual.data };
      // Zona amb una imatge més nova, que només cobreix l'est (scripts/est.py): la neu, el perfil i la data són els d'aquella
      var tot = actual, est = o.zona && actual && actual.est;
      if (est && est.zones[o.zona]) { actual = Object.assign({}, actual, { mapa: est.mapa, zones: est.zones }); o.data = est.zones[o.zona].data || est.data; }
      if (desat) {
        // El mapa amb la imatge nova de l'est és de dues dates: la nova només hi val a les zones de l'est, i a la resta hi ha la de la imatge
        // sencera (sortida.js en desa les dates; a les sortides d'abans, si el mapa encara és l'últim, surten de actual.json)
        var ver = function (m) { return m && (m.v || m.data); }, md = desat.mapa, dates = md.datesZona, base = md.base, e0 = tot && tot.est;
        if (!dates && e0 && e0.mapa && ver(e0.mapa) === ver(md)) {
          dates = {}; Object.keys(e0.zones).forEach(function (z) { dates[z] = e0.zones[z].data || e0.data; }); base = tot.mapa && tot.mapa.data;
        }
        var vella = dates && !dates[o.zona];
        o.data = vella ? base || md.data : dates ? dates[o.zona] : md.data;
        // El perfil de la zona només acompanya el mapa desat si és de la mateixa imatge
        if (vella && tot && tot.mapa && tot.mapa.data === base) { actual = Object.assign({}, tot, { mapa: md }); }
        else if (ver(actual && actual.mapa) !== ver(md)) { actual = { mapa: md }; }
        return acaba(o, rel, actual);
      }
      // En un punt d'una altra regió, la neu és la de la seva imatge (window.regionsNeu, comu.js neuRegions)
      if (!o.zona && window.regionsNeu) {
        o.regio = window.regionsNeu.filter(function (g) { return zonaDe({ features: [{ geometry: g.geometry, properties: g }] }, lat, lon); })[0] || null;
        if (o.regio) { actual = o.regio.actual; o.data = actual.mapa.data; }
      }
      // Si la zona del punt té una imatge més nova que la de la seva regió (l'est del Pirineu català, o parcials_regio.py), és aquella
      var estR = o.regio && actual.est;
      return estR ? un(o.regio.href + 'dades/zones.geojson').then(function (z) {
        var e = estR.zones[zonaDe(z, lat, lon)];
        if (e) { actual = Object.assign({}, actual, { mapa: estR.mapa }); o.data = e.data || estR.data; }
        return acaba(o, rel, actual);
      }) : acaba(o, rel, actual);
    });
    function acaba(o, rel, actual) {
      if (rel) {
        o.alt = Math.round(rel.alt);
        if (rel.pend != null) {
          o.pend = rel.pend; o.pmax = rel.pmax; o.az = rel.az;
          o.or = rel.pend < 4 ? null : ORIENT[Math.round(rel.az / 45) % 8];
          o.or4 = rel.pend < 4 ? null : ['N', 'E', 'S', 'O'][Math.round(rel.az / 90) % 4];
        }
      }
      var sol = window.Terreny && o.alt != null ? window.Terreny.valor(lat, lon).catch(function () { return null; }) : null;
      return Promise.all([neu(actual, lat, lon, desat && desat.cau), sol]).then(function (q) {
        // Fora de les zones la capa és buida perquè no s'hi ha mirat, no perquè no hi hagi neu: null = «Fora del mapa de neu»
        var s = String(q[0] || '').split('+');   // «nuvol+2026-12-15»: no es veu, i la neu que hi pinta el mapa és la d'aquell dia
        o.neu = !o.zona && !o.regio && s[0] === 'sense' ? null : s[0] || null;
        if (s[1]) { o.vist = { data: s[1], neu: 'neu' }; }
        if (o.neu === 'fora') { o.neu = 'nuvol'; o.foraImatge = true; }   // tampoc no es veu, però no per un núvol
        if (q[1]) { o.sol = q[1].sol; }
        if (o.zona && o.alt != null && actual && actual.zones) {
          o.pct = pctFranja(actual, o.zona, o.alt, o.or4, o.neu === 'nuvol');
          o.pctTapat = o.pct == null && o.neu === 'nuvol';
        }
        // Una regió pot quedar a mitges fora de la passada. Si la capa no ho distingeix (mapa.fora_color), no se sap si era un núvol
        var fora = actual && actual.fora || {};
        o.potserFora = !(actual && actual.mapa && actual.mapa.fora_color) && (o.zona ? fora[o.zona] >= 1 : Object.keys(fora).length > 0);
        if (o.zona && o.neu === 'nuvol' && !o.vist) {
          return vist(lat, lon).catch(function () { return null; }).then(function (v) { if (v && v.data < o.data) { o.vist = v; } return o; });
        }
        if (!o.zona || (o.neu !== 'sense' && o.neu !== 'clapes')) { return o; }
        return bosc(lat, lon).then(function (b) { o.bosc = b; return o; });
      });
    }
  }

  function html(o, op) {
    op = op || {};
    var t = '<div class="punt-pop">';
    if (o.alt != null) {
      t += '<div class="punt-alt"><b>' + nf(o.alt) + '\u00a0m</b></div>';
      if (o.pend != null) {
        t += '<div class="punt-rel">' + (o.or ? '<span>Pendent ' + nf(o.pend) + '°</span> · <span>Orientació</span> <span>' + o.or + '</span>' : '<span>Pla (pendent ' + nf(o.pend) + '°)</span>') + '</div>';
        // Només el pendent (dada del relleu), sense cap judici d'allaus propi: el perill el donen el BPA i el Geoíndex
        if (o.pmax >= 30) { t += '<div class="punt-pend-info"><span>Pendent de ' + nf(o.pmax) + '° a prop (30° o més). Per al perill d\'allaus:</span></div>' +
          // Qualsevol cosa sobre allaus remet a les fonts oficials (ICGC): el butlletí de perill i el Geoíndex d'allaus.
          // Una altra regió porta la seva font oficial (window.regioAllaus): les de l'ICGC només cobreixen Catalunya
          '<div class="punt-pend-ref">' + ((o.regio ? o.regio.allaus : window.regioAllaus) || '<a href="https://bpa.icgc.cat/" target="_blank" rel="noopener">Butlletí d\'allaus (BPA)</a> · <a href="' + window.URL_GEOINDEX + '" target="_blank" rel="noopener">Geoíndex d\'allaus de l\'ICGC</a>') + '</div>'; }
      }
    } else {
      t += '<div class="punt-rel"><span>Fora del relleu d\'alta muntanya (sense altitud)</span></div>';
    }
    if (o.sol != null) {
      t += '<div class="punt-sol"><span aria-hidden="true">☀</span> <span>Sol el 21 de desembre:</span> <span>' + (Math.round(o.sol * 2) / 2).toLocaleString('ca-ES') + '\u00a0h</span></div>';
    }
    if (o.zona || o.regio) { t += '<div class="punt-zona">' + esc(o.zona || o.regio.nom) + '</div>'; }
    if (o.neu) {
      var e = EST[o.neu];
      t += '<div class="punt-neu ' + e[2] + '"><span class="punt-ic" aria-hidden="true">' + e[0] + '</span> <span>' + (o.foraImatge ? 'La imatge no hi arriba' : o.neu === 'nuvol' && o.potserFora ? 'No es veu: núvol o fora de la imatge' : e[1]) + '</span> <small>(Sentinel-2, ' + dataCat(o.data) + ')</small> <small class="punt-edat">' + faDies(o.data) + '</small></div>';
      // L'edat de l'observació: sota un núvol, l'última vegada que el satèl·lit va veure aquest punt
      if (o.vist) { t += '<div class="punt-vist"><span>Vist per última vegada ' + dEl('el', dataCat(o.vist.data)) + '</span> (<span>' + faDies(o.vist.data) + '</span>), <span>' + VIST_TXT[o.vist.neu] + '</span></div>'; }
      if (o.bosc) { t += '<div class="punt-bosc"><span>Bosc dens: sota els arbres hi pot haver neu que des de dalt no es veu.</span></div>'; }
    } else if (o.data) {
      t += '<div class="punt-neu p-fora"><span>' + (o.zona || o.regio ? 'Sense dades de neu en aquest punt' : 'Fora del mapa de neu') + '</span></div>';
    }
    if (o.cal) { t += htmlCal(o.cal); }
    if (o.pct != null) {
      t += '<div class="punt-pct"><span>A la zona, a aquesta altitud' + (o.or4 ? ' i orientació' : '') + ', hi ha neu al ' + nf(o.pct) + '\u00a0% del terreny</span></div>';
    }
    if (o.pctTapat) {
      t += '<div class="punt-pct"><span>A la zona, a aquesta altitud' + (o.or4 ? ' i orientació' : '') + ', no se sap quanta neu hi ha: ' + (o.foraImatge || o.potserFora ? 'no es veia a la imatge' : 'ho tapaven els núvols') + '</span></div>';
    }
    var ex = op.extraFn ? op.extraFn(o) : op.extra;
    if (ex) { t += '<div class="punt-extra">' + ex + '</div>'; }
    var enllacos = [];
    if (o.alt != null) { enllacos.push('<button type="button" class="punt-3d">⛰ Mira-ho en 3D</button>'); }
    if (op.zonaBoto && o.zona) { enllacos.push('<button type="button" class="punt-zbtn">Fitxa de la zona →</button>'); }
    if (o.regio) { enllacos.push('<a href="' + (window.I18N ? I18N.idioma + '/' : '') + o.regio.href + '">' + o.regio.frase + ' →</a>'); }
    if (op.fitxa !== false) {
      enllacos.push('<a href="muntanya.html#punt=' + o.lat.toFixed(4) + ',' + o.lon.toFixed(4) + '">Fitxa completa del punt →</a>');
    }
    if (enllacos.length) { t += '<div class="punt-links">' + enllacos.join('') + '</div>'; }
    return t + '</div>';
  }

  function popup(mapa, ll, op) {
    op = op || {};
    var p = L.popup({ className: 'punt-popup', maxWidth: 270, autoPanPadding: [16, 16] }).setLatLng(ll)
      .setContent('<div class="punt-pop"><span class="punt-carrega">Calculant…</span></div>').openOn(mapa);
    // El calendari habitual de la neu només es baixa en obrir la primera fitxa (no a Punt.info, que fan servir altres pàgines)
    Promise.all([info(ll.lat, ll.lng, op.desat), calendari(ll.lat, ll.lng).catch(function () { return null; })]).then(function (r) {
      var o = r[0]; o.cal = r[1];
      if (!mapa.hasLayer(p)) { return; }
      p.setContent(html(o, op));
      var b = p.getElement() && p.getElement().querySelector('.punt-zbtn');
      // Delegat al contenidor: el traductor (es/en) pot substituir el botó després de crear-lo
      var el = p.getElement();
      if (el && o.alt != null) {
        el.onclick = function (ev) { if (ev.target.closest && ev.target.closest('.punt-3d')) { obre3d(o.lat, o.lon); } };
      }
      if (b && op.zonaBoto) { b.addEventListener('click', function () { mapa.closePopup(p); op.zonaBoto(o.zona); }); }
      // Si el mapa encara s'estava movent (p. ex. s'apropa a la zona tocada), torna a encabir la fitxa quan pari
      // (es treu en tancar: al mòbil la finestreta va en un full i el mapa no es mou, i s'acumularien)
      var reencaixa = function () { if (mapa.hasLayer(p)) { p.update(); } };
      mapa.once('moveend', reencaixa);
      p.once('remove', function () { mapa.off('moveend', reencaixa); });
    }).catch(function () { if (mapa.hasLayer(p)) { p.setContent('<div class="punt-pop">No s\'ha pogut calcular</div>'); } });
    return p;
  }

  // Neu en 3D: obre la pàgina del mapa 3D centrada en el punt (relativa a la pàgina actual, per a es/ i en/)
  function obre3d(lat, lon) {
    // Respecte de la <base> (fitxes de cims, estacions i rutes) i en el mateix idioma
    var lg = (document.documentElement.lang || 'ca').slice(0, 2);
    var url = new URL((lg === 'ca' ? '' : lg + '/') + 'neu3d.html', document.baseURI).href + '#ll=' + Number(lat).toFixed(4) + ',' + Number(lon).toFixed(4) + '&zm=13.4&p=62';
    if (window.fullApp && window.fullApp.navega) { window.fullApp.navega(url); } else { location.href = url; }
  }

  function activa(mapa, op) {
    var espera = null;
    mapa.on('click', function (e) {
      if (op && op.quan && !op.quan(e)) { return; }
      // Al mòbil (fitxa en un full que tapa el mapa), s'espera un moment: si és un doble toc, el mapa s'apropa i no s'obre la fitxa
      if (window.fullApp && window.fullApp.actiu && window.fullApp.actiu()) {
        clearTimeout(espera);
        espera = setTimeout(function () { espera = null; popup(mapa, e.latlng, op); }, 300);
        return;
      }
      popup(mapa, e.latlng, op);
    });
    mapa.on('dblclick zoomstart movestart', function () { clearTimeout(espera); espera = null; });
  }

  window.Punt = { calendari: calendari, info: info, relleu: relleu, popup: popup, html: html, activa: activa, obre3d: obre3d };
})();
