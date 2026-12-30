// Imatge per compartir (WhatsApp, Instagram…) d'un cim, una estació d'esquí o una zona, feta al navegador.
// - Les xifres es llegeixen de la mateixa pàgina (fitxa del cim/estació o fitxa de zona de la portada): així la imatge
//   diu exactament el mateix que el web (una sola veritat), en l'idioma de la pàgina.
// - El dibuix és el relleu real vist des del sud (Copernicus DEM de dades/relleu, ~30 m) i, en blanc, la neu de
//   l'última imatge Sentinel-2 (la capa del mapa, dades/neu/*.png, 20 m): per a cada columna, la neu baixa fins
//   on la franja d'altitud deixa de tenir més de la meitat del terreny nevat. Res d'Earth Engine.
// Ús: TargetaNeu.obre(dades) · amb dades.fes (funció que torna una promesa de canvas 1080x1350), dades.text i
//      dades.fitxer, la mateixa finestra serveix per a una altra imatge (postals.js) · a les pàgines de cims/ i estacions/ el botó s'afegeix sol (window.LLOC).
(function () {
  'use strict';
  var lang = (document.documentElement.lang || 'ca').slice(0, 2);
  var T = {
    ca: {
      fTitol: 'Fons de pantalla', fNota: 'Desa la imatge i posa-la de fons des de la galeria del mòbil.',
      boto: '📸 Comparteix la imatge', botoC: '📸 Comparteix', botoD: "la neu de l'última imatge clara en una imatge per enviar per WhatsApp o Instagram",
      titol: "Imatge per compartir", prepara: 'Preparant la imatge…', error: "No s'ha pogut fer la imatge.",
      comp: 'Comparteix', baixa: 'Baixa la imatge', copia: "Copia l'enllaç", copiat: 'Enllaç copiat ✓', tanca: 'Tanca',
      web: 'La neu en xifres', vist: 'Neu vista pel satèl·lit Sentinel-2', relleu: 'Relleu real vist des del sud, alçades exagerades · en blanc, la neu detectada; fora de les zones, sense dades',
      novist: 'Una part no es veu: núvols o fora de la imatge', nevat: 'nevat', zona: 'Zona nivoclimàtica', tot: 'Pirineu de Catalunya', km: 'de neu', text: 'La neu a {0}',
      raco: 'El meu racó', sAvui: 'Imatge Sentinel-2 d\'avui · {0}', sUlt: 'Última imatge clara de Sentinel-2 · {0}', sRes: 'Càlcul de reserva, Sentinel-2 · {0}', sTot: ['Última imatge de tot el Pirineu · {0} · {1}', 'Última imatge de tota l\'àrea · {0} · {1}'], sTemp: 'La temporada', sMeva: 'Aquesta temporada',
      gCim: 'nevat a l\'altitud del cim', gLloc: 'nevat a l\'altitud del lloc', gPistes: 'de les pistes amb neu', gRuta: 'de la ruta amb neu', allaus: 'Perill d\'allaus {0}',
      sTitol: 'Story del teu racó', sText: 'La neu al meu racó, {0}', sRelleu: 'Relleu real vist des del sud, alçades exagerades · en blanc, la neu detectada; fora de les zones, sense dades', loc: 'ca-ES'
    },
    es: {
      fTitol: 'Fondo de pantalla', fNota: 'Guarda la imagen y ponla de fondo desde la galería del móvil.',
      boto: '📸 Comparte la imagen', botoC: '📸 Comparte', botoD: 'la nieve de la última imagen despejada en una imagen para enviar por WhatsApp o Instagram',
      titol: 'Imagen para compartir', prepara: 'Preparando la imagen…', error: 'No se ha podido hacer la imagen.',
      comp: 'Comparte', baixa: 'Descarga la imagen', copia: 'Copia el enlace', copiat: 'Enlace copiado ✓', tanca: 'Cerrar',
      web: 'La nieve en cifras', vist: 'Nieve vista por el satélite Sentinel-2', relleu: 'Relieve visto desde el sur, alturas exageradas · en blanco, la nieve detectada; fuera de las zonas, sin datos',
      novist: 'Una parte no se ve: nubes o fuera de la imagen', nevat: 'nevado', zona: 'Zona nivoclimática', tot: 'Pirineo de Cataluña', km: 'de nieve', text: 'La nieve en {0}',
      raco: 'Mi rincón', sAvui: 'Imagen Sentinel-2 de hoy · {0}', sUlt: 'Última imagen despejada de Sentinel-2 · {0}', sRes: 'Cálculo de reserva, Sentinel-2 · {0}', sTot: ['Última imagen de todo el Pirineo · {0} · {1}', 'Última imagen de toda el área · {0} · {1}'], sTemp: 'La temporada', sMeva: 'Esta temporada',
      gCim: 'nevado a la altitud de la cima', gLloc: 'nevado a la altitud del lugar', gPistes: 'de las pistas con nieve', gRuta: 'de la ruta con nieve', allaus: 'Peligro de aludes {0}',
      sTitol: 'Story de tu rincón', sText: 'La nieve en mi rincón, {0}', sRelleu: 'Relieve visto desde el sur, alturas exageradas · en blanco, la nieve detectada; fuera de las zonas, sin datos', loc: 'es-ES'
    },
    en: {
      fTitol: 'Wallpaper', fNota: 'Save the image and set it as your wallpaper from your phone’s gallery.',
      boto: '📸 Share the image', botoC: '📸 Share', botoD: "snow from the latest clear image in one picture to send on WhatsApp or Instagram",
      titol: 'Image to share', prepara: 'Preparing the image…', error: 'The image could not be made.',
      comp: 'Share', baixa: 'Download the image', copia: 'Copy link', copiat: 'Link copied ✓', tanca: 'Close',
      web: 'Snow in Numbers', vist: 'Snow seen by the Sentinel-2 satellite', relleu: 'Real relief seen from the south, heights exaggerated · in white, the detected snow; no data outside the zones',
      novist: 'Part of it is not visible: cloud or outside the image', nevat: 'snow-covered', zona: 'Snow climate zone', tot: 'Catalan Pyrenees', km: 'of snow', text: 'Snow at {0}',
      raco: 'My spot', sAvui: 'Sentinel-2 image from today · {0}', sUlt: 'Latest clear Sentinel-2 image · {0}', sRes: 'Backup calculation, Sentinel-2 · {0}', sTot: ['Latest image of the whole Pyrenees · {0} · {1}', 'Latest image of the whole area · {0} · {1}'], sTemp: 'The season', sMeva: 'This season',
      gCim: 'snow-covered at summit altitude', gLloc: 'snow-covered at this altitude', gPistes: 'of the pistes with snow', gRuta: 'of the route with snow', allaus: 'Avalanche danger, {0}',
      sTitol: 'Story of your spot', sText: 'Snow at my spot, {0}', sRelleu: 'Real relief seen from the south, heights exaggerated · in white, the detected snow; no data outside the zones', loc: 'en-GB'
    }
  }[lang] || null;
  if (!T) { return; }

  var W = 1080, H = 1350;
  var FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

  // ---------------------------------------------------------------- logo
  // El logo i el nom del web, igual a totes les imatges que es comparteixen (targeta, story, fons de pantalla, postals,
  // gruix i full de la zona). Es carrega en obrir la finestra, abans de dibuixar; si no arriba, hi queda el nom sol.
  var LOGO = null;
  function carregaLogo() {
    return LOGO ? Promise.resolve() : new Promise(function (ok) {
      var im = new Image(), t = setTimeout(ok, 4000);
      im.onload = function () { LOGO = im; clearTimeout(t); ok(); };
      im.onerror = function () { clearTimeout(t); ok(); };
      im.src = 'img/app/icona-192.png?v=2';
    });
  }
  // X, Y: esquerra (o dreta, amb «dreta») i línia de base del nom. Torna l'amplada ocupada.
  function marca(x, X, Y, mida, color, lletra, dreta) {
    x.save();
    x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.shadowBlur = 0; x.globalAlpha = 1;
    x.font = lletra || '700 ' + mida + 'px ' + FONT;
    var q = LOGO ? Math.round(mida * 1.75) : 0, sep = LOGO ? Math.round(mida * 0.5) : 0, w = q + sep + x.measureText(T.web).width;
    if (dreta) { X -= w; }
    if (LOGO) { x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(LOGO, X, Math.round(Y - mida * 0.36 - q / 2), q, q); }
    x.fillStyle = color || '#fff'; x.fillText(T.web, X + q + sep, Y);
    x.restore();
    return w;
  }

  // ---------------------------------------------------------------- dades
  function json(u) { return fetch(u).then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); }); }
  var memo = {};
  function un(u) { return memo[u] || (memo[u] = json(u).catch(function (e) { delete memo[u]; throw e; })); }
  // Les xifres d'una targeta o d'una story: sempre les del servidor. Amb cache: 'reload', a l'app del mòbil el service
  // worker no serveix la còpia desada en obrir (que pot ser de la imatge anterior fins que la pàgina es recarrega).
  var frescs = {};
  function fresc(u) {
    var f = frescs[u];
    if (f && Date.now() - f.t < 60000) { return f.p; }
    var p = fetch(u, { cache: 'reload' }).then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); })
      .catch(function () { delete frescs[u]; return un(u); });
    frescs[u] = { t: Date.now(), p: p };
    return p;
  }
  window.dadesFresques = fresc;
  function imatge(u) {
    return new Promise(function (ok, ko) { var im = new Image(); im.onload = function () { ok(im); }; im.onerror = ko; im.src = u; });
  }
  function pixels(im) {
    var c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
    var x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
    return { w: c.width, h: c.height, d: x.getImageData(0, 0, c.width, c.height).data };
  }
  function mercY(lat) { var r = lat * Math.PI / 180; return Math.log(Math.tan(Math.PI / 4 + r / 2)); }

  // Relleu: peces de 512 x 512 (altitud = R * 256 + G)
  // Tres models, com a punt.js: el del Pirineu català i Andorra i, on aquest no arriba, els de les altres regions
  function relleu(caixa) {
    return Promise.all(['dades/relleu/', 'dades/relleu/regions/', 'dades/relleu/oest/'].map(function (dir) {
      return relleuDe(dir, caixa).catch(function (e) { if (dir === 'dades/relleu/') { throw e; } return null; });
    })).then(function (m) {
      return m.filter(Boolean).reduce(function (a, b) {
        var alt = function (lat, lon) { return a(lat, lon) || b(lat, lon); };
        alt.b = function (lat, lon) { return a.b(lat, lon) || b.b(lat, lon); };
        return alt;
      });
    });
  }
  function relleuDe(dir, caixa) {
    return un(dir + 'index.json').then(function (idx) {
      var P = idx.peca, x0 = Math.floor((caixa.oest - idx.oest) / idx.pas_lon), x1 = Math.ceil((caixa.est - idx.oest) / idx.pas_lon);
      var y0 = Math.floor((idx.nord - caixa.nord) / idx.pas_lat), y1 = Math.ceil((idx.nord - caixa.sud) / idx.pas_lat);
      var claus = [];
      for (var r = Math.max(0, Math.floor(y0 / P)); r <= Math.floor(Math.min(y1, idx.alt - 1) / P); r++) {
        for (var c = Math.max(0, Math.floor(x0 / P)); c <= Math.floor(Math.min(x1, idx.ample - 1) / P); c++) {
          if (idx.peces.indexOf(r + '_' + c) >= 0) { claus.push(r + '_' + c); }
        }
      }
      var peces = {};
      return Promise.all(claus.map(function (k) {
        return imatge(dir + 'r_' + k + '.webp').then(function (im) {
          var p = pixels(im), a = new Int16Array(p.w * p.h);
          for (var i = 0; i < a.length; i++) { a[i] = p.d[i * 4] * 256 + p.d[i * 4 + 1]; }
          peces[k] = { w: p.w, a: a };
        }).catch(function () {});
      })).then(function () {
        var alt = function (lat, lon) {
          var x = Math.floor((lon - idx.oest) / idx.pas_lon), y = Math.floor((idx.nord - lat) / idx.pas_lat);
          if (x < 0 || y < 0 || x >= idx.ample || y >= idx.alt) { return 0; }
          var p = peces[Math.floor(y / P) + '_' + Math.floor(x / P)];
          return p ? p.a[(y % P) * p.w + (x % P)] : 0;
        };
        // bilineal entre els centres de les cel·les (per a l'ombrejat del fons de pantalla, sense escales)
        alt.b = function (lat, lon) {
          var fx = (lon - idx.oest) / idx.pas_lon - 0.5, fy = (idx.nord - lat) / idx.pas_lat - 0.5;
          var x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
          var v = function (X, Y) {
            if (X < 0 || Y < 0 || X >= idx.ample || Y >= idx.alt) { return 0; }
            var p = peces[Math.floor(Y / P) + '_' + Math.floor(X / P)];
            return p ? p.a[(Y % P) * p.w + (X % P)] : 0;
          };
          var a = v(x0, y0), b = v(x0 + 1, y0), c = v(x0, y0 + 1), e = v(x0 + 1, y0 + 1);
          if (!a || !b || !c || !e) { return a || b || c || e; }   // vora del model del terreny
          return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + e * tx) * ty;
        };
        return alt;
      });
    });
  }
  // Neu: la capa del mapa. 1 neu, 0.5 clapes, 0 sense, -1 núvol (mateixos colors que punt.js)
  // nom: la zona de la targeta. Si té una imatge més nova que la de tota l'àrea (actual.est), se'n dibuixa aquesta
  function mapaDe(a, nom) { return a.est && nom && a.est.zones[nom] ? a.est.mapa : a.mapa; }
  // El dia d'una imatge del total, si algunes zones en tenen una de més nova (d.notaEst, comu.js notaEst): es diuen tots dos
  function quanTot(d, dataNeu) { return T.sTot[window.regio ? 1 : 0].replace('{0}', dataLlarga(dataNeu)).replace('{1}', d.notaEst.curta); }
  function neu(caixa, nom) {
    return fresc('dades/actual.json').then(function (a) {
      var m = mapaDe(a, nom), v = '?v=' + encodeURIComponent(m.v || m.data);
      var ample = (caixa.est - caixa.oest) * 111.32 * Math.cos(caixa.nord * Math.PI / 180);
      var parts = (ample < 45 && m.capes.neu_parts && m.capes.neu_parts.length) ? m.capes.neu_parts : [{ fitxer: m.capes.neu, limits: m.limits }];
      parts = parts.filter(function (p) {
        var l = p.limits; return !(l[1][0] < caixa.sud || l[0][0] > caixa.nord || l[1][1] < caixa.oest || l[0][1] > caixa.est);
      });
      return Promise.all(parts.map(function (p) {
        return imatge(p.fitxer + v).then(function (im) { p = { lim: p.limits, px: pixels(im) }; return p; }).catch(function () { return null; });
      })).then(function (ps) {
        ps = ps.filter(Boolean);
        ps.forEach(function (p) { p.yN = mercY(p.lim[1][0]); p.yS = mercY(p.lim[0][0]); });
        var neuDe = function (lat, lon) {
          for (var i = 0; i < ps.length; i++) {
            var q = ps[i], l = q.lim;
            if (lat < l[0][0] || lat > l[1][0] || lon < l[0][1] || lon > l[1][1]) { continue; }
            var X = Math.floor((lon - l[0][1]) / (l[1][1] - l[0][1]) * q.px.w), Y = Math.floor((q.yN - mercY(lat)) / (q.yN - q.yS) * q.px.h);
            if (X < 0 || Y < 0 || X >= q.px.w || Y >= q.px.h) { return 0; }
            var k = (Y * q.px.w + X) * 4, d = q.px.d, r = d[k], g = d[k + 1], b = d[k + 2];
            if (d[k + 3] <= 40) { return 0; }
            if (b > r + 40) { return r < 100 ? 1 : 0.5; }
            if (r > 150 && g > 120 && b < 140) { return -1; }
            return 0;
          }
          return 0;
        };
        return { data: m.data, neu: neuDe, nota: nom === 'Tota l\'àrea' && window.notaEst ? window.notaEst(a) : null };
      });
    });
  }

  // ---------------------------------------------------------------- panorama
  // Per a cada franja de latitud (de lluny a prop) i cada columna de longitud: l'altitud màxima (la silueta) i fins
  // on baixa la neu (per franges de 25 m, des de dalt, mentre més de la meitat del terreny de la franja és nevat).
  function panorama(alt, neuDe, caixa, capes, N) {
    var BIN = 25, NB = 140, R = Math.max(4, Math.round(N / 60));   // R: columnes veïnes que es sumen (~1/30 de l'amplada)
    var dLat = 1 / 3600;   // ~30 m, com el relleu
    return capes.map(function (cp) {
      var sil = new Float32Array(N), cota = new Float32Array(N);
      var sn = new Float32Array(N * NB), ct = new Float32Array(N * NB);
      var pasLat = dLat * Math.max(1, Math.round((cp.nord - cp.sud) / dLat / 700));
      for (var c = 0; c < N; c++) {
        var lon = caixa.oest + (c + 0.5) / N * (caixa.est - caixa.oest), mx = 0, o = c * NB;
        for (var lat = cp.sud; lat <= cp.nord; lat += pasLat) {
          var e = alt(lat, lon); if (e <= 0) { continue; }
          if (e > mx) { mx = e; }
          var s = neuDe(lat, lon); if (s < 0) { continue; }
          var b = Math.min(NB - 1, Math.floor(e / BIN)); sn[o + b] += s; ct[o + b] += 1;
        }
        sil[c] = mx;
      }
      // columnes sense relleu (fora del model del terreny): la silueta de la columna veïna
      for (var a = 1; a < N; a++) { if (!sil[a] && sil[a - 1]) { sil[a] = sil[a - 1]; } }
      for (var a2 = N - 2; a2 >= 0; a2--) { if (!sil[a2] && sil[a2 + 1]) { sil[a2] = sil[a2 + 1]; } }
      // Cota de cada columna amb les columnes veïnes (±R) i franges de ±50 m: de dalt a baix, mentre més de la meitat és neu
      for (var i = 0; i < N; i++) {
        cota[i] = sil[i];
        var top = Math.min(NB - 1, Math.floor(sil[i] / BIN)), i0 = Math.max(0, i - R), i1 = Math.min(N - 1, i + R);
        for (var bb = top; bb >= 0; bb--) {
          var S = 0, C = 0;
          for (var k = i0; k <= i1; k++) {
            for (var j = Math.max(0, bb - 2); j <= Math.min(NB - 1, bb + 2); j++) { S += sn[k * NB + j]; C += ct[k * NB + j]; }
          }
          if (C < 6) { continue; }
          if (S / C < 0.5) { break; }
          cota[i] = bb * BIN;
        }
      }
      // Treu les ratlles estretes de neu que baixen soles fins a la vall (semblaven caramells de glaç): obertura morfològica
      // del gruix de la franja, que esborra el que fa menys de ~1/12 de l'amplada i deixa igual la resta
      var K = Math.round(2.5 * R), filtra = function (v, op) {
        var w = new Float32Array(N);
        for (var u = 0; u < N; u++) { var g = v[u]; for (var h = Math.max(0, u - K); h <= Math.min(N - 1, u + K); h++) { g = op(g, v[h]); } w[u] = g; }
        return w;
      };
      var fr = cota.map(function (y, u) { return sil[u] - y; }), ob = filtra(filtra(fr, Math.min), Math.max);
      for (var w1 = 0; w1 < N; w1++) { if (fr[w1] - ob[w1] > 150) { cota[w1] = sil[w1] - ob[w1]; } }
      // suavitza (dues mitjanes mòbils ≈ gaussiana) i mai per sobre de la silueta
      var cs = cota;
      for (var pas = 0; pas < 2; pas++) {
        var nx = new Float32Array(N);
        for (var q = 0; q < N; q++) {
          var t = 0, n = 0;
          for (var r = Math.max(0, q - 3); r <= Math.min(N - 1, q + 3); r++) { t += cs[r]; n++; }
          nx[q] = t / n;
        }
        cs = nx;
      }
      for (var z = 0; z < N; z++) { cs[z] = Math.min(sil[z], cs[z]); }
      return { sil: sil, cota: cs, cp: cp };
    });
  }

  // ---------------------------------------------------------------- dibuix
  function arrodonit(x, X, Y, w, h, r) {
    x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r);
    x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath();
  }
  function encaixa(x, text, mida, pes, maxW) {
    var m = mida;
    do { x.font = pes + ' ' + m + 'px ' + FONT; if (x.measureText(text).width <= maxW) { break; } m -= 2; } while (m > 20);
    return m;
  }
  function linies(x, text, maxW) {
    var par = String(text).split(/\s+/), out = [], l = '';
    par.forEach(function (p) { var t = l ? l + ' ' + p : p; if (x.measureText(t).width > maxW && l) { out.push(l); l = p; } else { l = t; } });
    if (l) { out.push(l); }
    return out;
  }
  function dataLlarga(iso) {
    var p = String(iso).split('-');
    var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2], 12));
    return d.toLocaleDateString(lang === 'ca' ? 'ca-ES' : lang === 'es' ? 'es-ES' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  }

  // El relleu amb la neu (capes de lluny a prop) entre les altures top i base del llenç, i la marca del lloc
  function pintaPanorama(x, d, pan, top, base) {
    var Hp = base - top, N = pan[0].sil.length, cw = W / N;
    var amplem = (d.caixa.est - d.caixa.oest) * 111320 * Math.cos(d.caixa.nord * Math.PI / 180), hs = W / amplem;
    var eMax = 0, eBaix = 1e9, davant = pan[pan.length - 1], principal = pan.filter(function (p) { return p.cp.dy === 0; })[0] || pan[0];
    pan.forEach(function (p) { for (var i = 0; i < N; i++) { eMax = Math.max(eMax, p.sil[i]); } });
    for (var j = 0; j < N; j++) { if (davant.sil[j] > 0) { eBaix = Math.min(eBaix, davant.sil[j]); } }
    if (!(eMax > eBaix)) { eBaix = eMax - 800; }
    var dyD = davant.cp.dy;
    // exageració: fins a 4 vegades en un cim; en una zona sencera (desenes de km) cal més perquè es vegin les muntanyes
    var vs = Math.max(hs * 1.2, Math.min(Math.max(hs * 4, 0.16), (Hp * 0.8 - dyD) / (eMax - eBaix)));
    var eMin = eBaix - 3000;
    var yDe = function (e, dy) { return top + Hp * 0.08 + (eMax - e) * vs + dy; };
    var ysP = null;
    pan.forEach(function (p, k) {
      var dy = p.cp.dy, ys = [], yc = [];
      for (var i = 0; i < N; i++) {
        var s = p.sil[i] > 0 ? p.sil[i] : eMin - 2000;
        ys.push(Math.min(base + 40, yDe(s, dy)));
        yc.push(Math.min(base + 40, yDe(Math.max(p.cota[i], eMin - 2000), dy)));
      }
      // terreny
      var g = x.createLinearGradient(0, Math.min.apply(null, ys), 0, base + 60);
      g.addColorStop(0, p.cp.c0); g.addColorStop(1, p.cp.c1);
      x.fillStyle = g;
      x.beginPath(); x.moveTo(0, base + 400);
      x.lineTo(0, ys[0]); for (var a = 0; a < N; a++) { x.lineTo((a + 0.5) * cw, ys[a]); } x.lineTo(W, ys[N - 1]);
      x.lineTo(W, base + 400); x.closePath(); x.fill();
      // neu: de la silueta fins a la cota, ombrejada cap avall
      var gn = x.createLinearGradient(0, Math.min.apply(null, ys), 0, base);
      gn.addColorStop(0, 'rgba(255,255,255,' + p.cp.neu + ')'); gn.addColorStop(1, 'rgba(196,216,242,' + (p.cp.neu * 0.8) + ')');
      x.fillStyle = gn;
      var dins = false;
      x.beginPath();
      for (var b2 = 0; b2 <= N; b2++) {
        var te = b2 < N && yc[b2] - ys[b2] > 1.2;
        if (te && !dins) { x.moveTo(b2 ? (b2 - 0.5) * cw : 0, b2 ? (ys[b2 - 1] + ys[b2]) / 2 : ys[0]); dins = true; var ini = b2; }
        if (te) { x.lineTo((b2 + 0.5) * cw, ys[b2]); }
        if (!te && dins) {
          x.lineTo(b2 < N ? (b2 + 0) * cw : W, b2 < N ? (ys[b2 - 1] + ys[b2]) / 2 : ys[N - 1]); for (var r2 = b2 - 1; r2 >= ini; r2--) { x.lineTo((r2 + 0.5) * cw, yc[r2]); }
          x.closePath(); dins = false;
        }
      }
      x.fill();
      // vora clara de la carena
      // vora de la carena: fosca on hi ha neu (separa les capes blanques), clara on no n'hi ha
      x.strokeStyle = 'rgba(52,86,132,.42)'; x.lineWidth = 2.2;
      x.beginPath(); x.moveTo(0, ys[0]);
      for (var e1 = 0; e1 < N; e1++) { x.lineTo((e1 + 0.5) * cw, ys[e1]); } x.lineTo(W, ys[N - 1]);
      x.stroke();
      x.strokeStyle = 'rgba(255,255,255,' + (0.14 + 0.06 * k) + ')'; x.lineWidth = 1.2;
      x.beginPath(); x.moveTo(0, ys[0]);
      for (var e2 = 0; e2 < N; e2++) { x.lineTo((e2 + 0.5) * cw, ys[e2]); } x.lineTo(W, ys[N - 1]);
      x.stroke();
      if (p === principal) { ysP = ys; }
    });
    // marca del lloc, per sobre de totes les capes
    if (d.marca && ysP) {
      var ys = ysP;
        var ci = Math.round((d.marca.lon - d.caixa.oest) / (d.caixa.est - d.caixa.oest) * N), best = ci;
        var sn = d.marca.cim ? 4 : 0;
        for (var q = Math.max(0, ci - sn); q <= Math.min(N - 1, ci + sn); q++) { if (ys[q] < ys[best]) { best = q; } }
        var mx = (best + 0.5) * cw, my = ys[best];
        x.font = '700 28px ' + FONT;
        var et = d.marca.text, tw = x.measureText(et).width + 32, ty = Math.max(top - 34, my - 92);
        var tx = Math.max(24, Math.min(W - 24 - tw, mx - tw / 2));
        x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 2;
        x.beginPath(); x.moveTo(mx, ty + 46); x.lineTo(mx, my - 8); x.stroke();
        x.fillStyle = '#fff'; x.beginPath(); x.arc(mx, my - 4, 6, 0, 6.2832); x.fill();
        x.fillStyle = 'rgba(7,22,48,.72)'; arrodonit(x, tx, ty, tw, 46, 23); x.fill();
        x.fillStyle = '#fff'; x.fillText(et, tx + 16, ty + 32);
      }

  }

  function dibuixa(d, pan, dataNeu) {
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var x = c.getContext('2d');
    // Cel de nit (com la story del dia) amb estrelles fixes (mateixa llavor: la imatge no canvia en tornar-la a fer)
    var cel = x.createLinearGradient(0, 0, 0, 900);
    cel.addColorStop(0, '#071630'); cel.addColorStop(0.55, '#123a6b'); cel.addColorStop(1, '#4f7fb8');
    x.fillStyle = cel; x.fillRect(0, 0, W, H);
    var llavor = 7;
    function rnd() { llavor = (llavor * 16807) % 2147483647; return llavor / 2147483647; }
    for (var i = 0; i < 110; i++) {
      var sx = rnd() * W, sy = rnd() * 520, sr = rnd() * 1.6 + 0.4;
      x.globalAlpha = 0.25 + rnd() * 0.6 * (1 - sy / 600); x.fillStyle = '#fff';
      x.beginPath(); x.arc(sx, sy, sr, 0, 6.2832); x.fill();
    }
    x.globalAlpha = 1;

    // Capçalera
    var M = 72;
    marca(x, M, 82, 32);
    x.fillStyle = 'rgba(214,230,250,.85)'; x.font = '500 26px ' + FONT;
    var qT = d.notaEst ? quanTot(d, dataNeu) : T.vist + ' · ' + dataLlarga(dataNeu);
    encaixa(x, qT, 26, '500', W - 2 * M); x.fillText(qT, M, 132);
    var mNom = encaixa(x, d.nom, 92, '800', W - 2 * M);
    x.fillStyle = '#fff'; x.font = '800 ' + mNom + 'px ' + FONT;
    x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 18;
    x.fillText(d.nom, M, 132 + 30 + mNom);
    x.shadowBlur = 0;
    if (d.sub) {
      x.fillStyle = 'rgba(226,238,252,.92)'; encaixa(x, d.sub, 34, '500', W - 2 * M);
      x.fillText(d.sub, M, 132 + 30 + mNom + 52);
    }

    var base = 836;
    pintaPanorama(x, d, pan, 370, base);

    // Plafó de xifres
    var py = base;
    var gp = x.createLinearGradient(0, py, 0, H);
    gp.addColorStop(0, '#16355e'); gp.addColorStop(1, '#0b1f3d');
    x.fillStyle = gp; x.fillRect(0, py, W, H - py);
    x.fillStyle = 'rgba(255,255,255,.10)'; x.fillRect(0, py, W, 2);
    // indicador (mig cercle, com al web)
    var cx = M + 150, cy = py + 215, R = 148;
    x.lineCap = 'round'; x.lineWidth = 22;
    x.strokeStyle = 'rgba(255,255,255,.14)'; x.beginPath(); x.arc(cx, cy, R, Math.PI, 2 * Math.PI); x.stroke();
    if (d.pct != null && d.pct > 0) {
      x.strokeStyle = '#9cc8ff'; x.beginPath(); x.arc(cx, cy, R, Math.PI, Math.PI + Math.PI * Math.min(100, d.pct) / 100); x.stroke();
    }
    x.lineCap = 'butt';
    x.fillStyle = '#fff'; x.textAlign = 'center';
    var mg = encaixa(x, d.gran, 76, '800', 2 * R - 96);
    x.font = '800 ' + mg + 'px ' + FONT; x.fillText(d.gran, cx, cy - 4);
    x.fillStyle = 'rgba(214,230,250,.9)'; encaixa(x, d.granD || '', 24, '500', 2 * R + 30);
    x.fillText(d.granD || '', cx, cy + 34);
    if (d.frase) {
      x.fillStyle = '#fff'; var mf = encaixa(x, d.frase, 36, '700', 2 * R + 60), tf = [d.frase];
      if (mf < 24) { mf = 30; do { mf -= 2; x.font = '700 ' + mf + 'px ' + FONT; tf = linies(x, d.frase, 2 * R + 60); } while (tf.length > 2 && mf > 20); }      // «Neu a bona part del que es veu de la ruta»: en dues línies, també amb una lletra més ampla
      tf.forEach(function (t, n) { x.fillText(t, cx, cy + (tf.length > 1 ? 84 : 92) + n * (mf + 6)); });
    }
    x.textAlign = 'left';
    // xifres a la dreta
    var rx = M + 360, rw = W - M - rx, ry = py + 42;
    x.font = '400 17px ' + FONT;
    var peu = linies(x, T.relleu, W - 2 * M).concat(linies(x, window.credit.text('s2 dem'), W - 2 * M)), fons = H - 98 - (peu.length - 1) * 22 - 34;   // fins on hi pot haver text
    var xs = d.xifres || []; (xs.length > 2 ? [xs[0], xs[xs.length - 1]] : xs).forEach(function (f) {
      x.fillStyle = 'rgba(178,204,236,.95)'; x.font = '600 23px ' + FONT;
      x.fillText(f[0].toUpperCase(), rx, ry);
      x.fillStyle = '#fff'; var mv = encaixa(x, f[1], 40, '700', rw);
      x.fillText(f[1], rx, ry + mv + 8);
      ry += mv + 8 + 22;
      if (f[2]) {
        x.fillStyle = 'rgba(214,230,250,.78)'; x.font = '400 22px ' + FONT;
        var tl = linies(x, f[2], rw), alt = 28;
        if (tl.length > 3) { x.font = '400 20px ' + FONT; alt = 25; var fr = f[2]; tl = linies(x, fr, rw); while (tl.length > 4 && /\. [^.]+\.?$/.test(fr)) { fr = fr.replace(/\. [^.]+\.?$/, '.'); tl = linies(x, fr, rw); } }   // el text del gruix: lletra una mica més petita abans que tallar-lo
        // si no hi cap (una ruta amb dues zones al butlletí), se'n treu l'última frase sencera i mai no arriba al peu
        var max = Math.max(1, Math.min(4, Math.floor((fons - ry - 6) / alt) + 1)), curt = f[2];
        while (tl.length > max && /[.;] [^.;]+\.?$/.test(curt)) { curt = curt.replace(/;? [^.;]+\.?$/, ''); tl = linies(x, curt, rw); }
        var ll = tl.slice(0, max);
        ll.forEach(function (t, n) { x.fillText(t + (n === max - 1 && tl.length > max ? '…' : ''), rx, ry + 6 + n * alt); });
        ry += 6 + ll.length * alt;
      }
      ry += 34;
    });
    // peu: adreça i fonts
    x.fillStyle = 'rgba(214,230,250,.62)'; x.font = '400 17px ' + FONT;
    peu.forEach(function (t, n) { x.fillText(t, M, H - 98 - (peu.length - 1 - n) * 22); });
    var url = decodeURIComponent(d.url.split('#zona=')[0]).replace(/^https?:\/\//, '').replace(/\.html$/, '').replace(/\/$/, '');
    x.font = '700 28px ' + FONT;
    var uw = Math.min(W - 2 * M, x.measureText(url).width + 44);
    x.fillStyle = 'rgba(255,255,255,.12)'; arrodonit(x, M, H - 64 - 12, uw, 50, 25); x.fill();
    x.fillStyle = '#fff'; encaixa(x, url, 28, '700', uw - 44); x.fillText(url, M + 22, H - 64 + 22);
    return c;
  }


  // ---------------------------------------------------------------- story del racó (1080 x 1920, Instagram)
  // El mateix relleu amb la neu, més alt, i les xifres que ja diu la línia «El meu racó» de la portada (raco.js).
  // Instagram tapa uns 220 px de dalt i de baix: el text important queda entre 200 i 1750.
  var HS = 1920;
  function grafStory(x, g, X0, Y0, w, h) {
    var x1 = g.x1, top = g.top || 1;
    var X = function (v) { return X0 + w * Math.min(v, x1) / x1; }, Y = function (v) { return Y0 + h - h * Math.min(v, top) / top; };
    var dins = function (p) { return p[0] <= x1; };
    // eix i mesos (dia 0 = 1 de novembre)
    x.strokeStyle = 'rgba(255,255,255,.22)'; x.lineWidth = 2;
    x.beginPath(); x.moveTo(X0, Y0 + h); x.lineTo(X0 + w, Y0 + h); x.stroke();
    var mesos = [0, 30, 61, 92, 120, 151, 181], loc = T.loc;
    x.font = '500 22px ' + FONT; x.fillStyle = 'rgba(214,230,250,.7)'; x.textAlign = 'center';
    mesos.forEach(function (dia, i) {
      if (dia > x1 - 6) { return; }
      var nom = new Date(Date.UTC(2026, 10 + i, 15)).toLocaleDateString(loc, { month: 'short', timeZone: 'UTC' }).replace('.', '');
      x.fillRect(X(dia) - 1, Y0 + h, 2, 8);
      var mig = Math.min(x1, dia + 15);
      if (X(mig) - X(dia) > 30) { x.fillText(nom, Math.min(X(mig), X0 + w - x.measureText(nom).width / 2), Y0 + h + 34); }
    });
    x.textAlign = 'left';
    var b = g.banda.filter(dins), m = g.mitj.filter(dins), v = g.meva.filter(dins);
    if (b.length > 1) {
      x.fillStyle = 'rgba(156,200,255,.26)'; x.beginPath();
      b.forEach(function (p, i) { x[i ? 'lineTo' : 'moveTo'](X(p[0]), Y(p[2])); });
      b.slice().reverse().forEach(function (p) { x.lineTo(X(p[0]), Y(p[1])); });
      x.closePath(); x.fill();
    }
    if (m.length > 1) {
      x.setLineDash([10, 8]); x.strokeStyle = 'rgba(214,230,250,.6)'; x.lineWidth = 2.5; x.beginPath();
      m.forEach(function (p, i) { x[i ? 'lineTo' : 'moveTo'](X(p[0]), Y(p[1])); }); x.stroke(); x.setLineDash([]);
    }
    if (v.length) {
      x.strokeStyle = '#fff'; x.lineWidth = 5; x.lineJoin = 'round'; x.lineCap = 'round'; x.beginPath();
      v.forEach(function (p, i) { x[i ? 'lineTo' : 'moveTo'](X(p[0]), Y(p[1])); }); x.stroke();
      var u = v[v.length - 1];
      x.fillStyle = '#ffd36b'; x.beginPath(); x.arc(X(u[0]), Y(u[1]), 9, 0, 6.2832); x.fill();
      x.lineCap = 'butt';
    }
  }
  function estrella(x, cx, cy, r) {
    x.beginPath();
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r;
      x[i ? 'lineTo' : 'moveTo'](cx + rr * Math.cos(a), cy + rr * Math.sin(a));
    }
    x.closePath(); x.fill();
  }
  function dibuixaStory(d, pan, dataNeu) {
    dataNeu = d.dataImg || dataNeu;   // la data de les xifres (actual.json), la mateixa que diu la portada
    var c = document.createElement('canvas'); c.width = W; c.height = HS;
    var x = c.getContext('2d'), M = 72;
    var cel = x.createLinearGradient(0, 0, 0, 1300);
    cel.addColorStop(0, '#061228'); cel.addColorStop(0.5, '#10335f'); cel.addColorStop(1, '#4f7fb8');
    x.fillStyle = cel; x.fillRect(0, 0, W, HS);
    var llavor = 11;
    function rnd() { llavor = (llavor * 16807) % 2147483647; return llavor / 2147483647; }
    for (var i = 0; i < 170; i++) {
      var sx = rnd() * W, sy = rnd() * 760, sr = rnd() * 1.8 + 0.4;
      x.globalAlpha = 0.25 + rnd() * 0.6 * (1 - sy / 860); x.fillStyle = '#fff';
      x.beginPath(); x.arc(sx, sy, sr, 0, 6.2832); x.fill();
    }
    x.globalAlpha = 1;

    // Capçalera: marca, «★ El meu racó», nom, de què és i de quan és la imatge
    marca(x, M, 236, 36);
    x.font = '700 30px ' + FONT;
    var et = T.raco.toUpperCase(), ew = x.measureText(et).width + 96;
    x.fillStyle = 'rgba(224,161,0,.22)'; arrodonit(x, M, 272, ew, 58, 29); x.fill();
    x.strokeStyle = 'rgba(255,211,107,.75)'; x.lineWidth = 2; arrodonit(x, M, 272, ew, 58, 29); x.stroke();
    x.fillStyle = '#ffd36b'; estrella(x, M + 36, 301, 15);
    x.fillStyle = '#fff'; x.fillText(et, M + 64, 312);
    var ll = [];
    var mNom = encaixa(x, d.nom, 116, '800', W - 2 * M);
    if (mNom < 76) { x.font = '800 92px ' + FONT; ll = linies(x, d.nom, W - 2 * M).slice(0, 2); mNom = ll.length > 1 ? encaixa(x, ll.reduce(function (a, b) { return a.length > b.length ? a : b; }), 92, '800', W - 2 * M) : 92; } else { ll = [d.nom]; }
    x.fillStyle = '#fff'; x.font = '800 ' + mNom + 'px ' + FONT;
    x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 20;
    var y = 352;
    ll.forEach(function (t) { y += mNom * 1.06; x.fillText(t, M, y); });
    x.shadowBlur = 0;
    if (d.sub) {
      y += 54; x.fillStyle = 'rgba(226,238,252,.92)'; encaixa(x, d.sub, 36, '500', W - 2 * M); x.fillText(d.sub, M, y);
    }
    var avui = window.diesDes ? window.diesDes(dataNeu) === 0 : false;
    y += 52; x.font = '600 28px ' + FONT;
    x.fillStyle = avui ? 'rgba(214,230,250,.9)' : '#ffd36b';
    var q = window.imatgeReserva !== dataNeu && d.notaEst ? quanTot(d, dataNeu) : (window.imatgeReserva === dataNeu ? T.sRes : avui ? T.sAvui : T.sUlt).replace('{0}', dataLlarga(dataNeu));
    encaixa(x, q, 28, '600', W - 2 * M); x.fillText(q, M, y);

    // Relleu i neu
    var base = 1020;   // amb el gràfic de la temporada, els mesos queden a 1.580 i el peu comença més avall (prova_imatges_compartir.py)
    pintaPanorama(x, d, pan, Math.max(600, y + 96), base);

    // Plafó
    var gp = x.createLinearGradient(0, base, 0, HS);
    gp.addColorStop(0, '#16355e'); gp.addColorStop(1, '#081a35');
    x.fillStyle = gp; x.fillRect(0, base, W, HS - base);
    x.fillStyle = 'rgba(255,255,255,.10)'; x.fillRect(0, base, W, 2);
    var cx = M + 150, cy = base + 206, R = 148;
    x.lineCap = 'round'; x.lineWidth = 24;
    x.strokeStyle = 'rgba(255,255,255,.14)'; x.beginPath(); x.arc(cx, cy, R, Math.PI, 2 * Math.PI); x.stroke();
    if (d.pct != null && d.pct > 0) {
      x.strokeStyle = '#9cc8ff'; x.beginPath(); x.arc(cx, cy, R, Math.PI, Math.PI + Math.PI * Math.min(100, d.pct) / 100); x.stroke();
    }
    x.lineCap = 'butt'; x.fillStyle = '#fff'; x.textAlign = 'center';
    var mg = encaixa(x, d.gran || '–', 80, '800', 2 * R - 90);
    x.font = '800 ' + mg + 'px ' + FONT; x.fillText(d.gran || '–', cx, cy - 6);
    x.fillStyle = 'rgba(214,230,250,.9)'; encaixa(x, d.granD || '', 26, '500', 2 * R + 40); x.fillText(d.granD || '', cx, cy + 36);
    x.textAlign = 'left';
    var rx = M + 370, rw = W - M - rx, ry = base + 78;
    (d.xifres || []).slice(0, 2).forEach(function (f) {
      x.fillStyle = 'rgba(178,204,236,.95)'; x.font = '600 24px ' + FONT;
      encaixa(x, f[0].toUpperCase(), 24, '600', rw); x.fillText(f[0].toUpperCase(), rx, ry);
      x.fillStyle = '#fff'; var mv = encaixa(x, f[1], 48, '700', rw);
      x.fillText(f[1], rx, ry + mv + 8);
      ry += mv + 8;
      if (f[2]) {
        x.fillStyle = 'rgba(214,230,250,.78)'; x.font = '400 24px ' + FONT;
        var fl = linies(x, f[2], rw).slice(0, 2);
        fl.forEach(function (t, n) { x.fillText(t, rx, ry + 36 + n * 30); });
        ry += 36 + (fl.length - 1) * 30;
      }
      ry += 52;
    });
    // La temporada: la mateixa corba que el mini-gràfic de la línia del racó
    if (d.graf) {
      var gy = base + 340;
      x.fillStyle = 'rgba(178,204,236,.95)'; x.font = '600 24px ' + FONT;
      x.fillText(T.sTemp.toUpperCase(), M, gy);
      // llegenda
      x.font = '500 23px ' + FONT;
      var lx = M, ly = gy + 40;
      x.strokeStyle = '#fff'; x.lineWidth = 5; x.beginPath(); x.moveTo(lx, ly - 8); x.lineTo(lx + 40, ly - 8); x.stroke();
      x.fillStyle = 'rgba(226,238,252,.92)'; x.fillText(T.sMeva, lx + 52, ly);
      lx += 52 + x.measureText(T.sMeva).width + 36;
      x.fillStyle = 'rgba(156,200,255,.4)'; x.fillRect(lx, ly - 20, 40, 22);
      x.fillStyle = 'rgba(226,238,252,.92)';
      encaixa(x, d.graf.llegenda || '', 23, '500', W - M - lx - 52); x.fillText(d.graf.llegenda || '', lx + 52, ly);
      grafStory(x, d.graf, M, gy + 66, W - 2 * M, 120);
    }
    // Peu: fonts i adreça (per sobre de la barra de respostes d'Instagram)
    x.fillStyle = 'rgba(214,230,250,.6)'; x.font = '400 20px ' + FONT;
    var peu = linies(x, T.sRelleu, W - 2 * M).concat(linies(x, window.credit.text('s2 dem'), W - 2 * M));
    peu.forEach(function (t, n) { x.fillText(t, M, 1694 - (peu.length - 1 - n) * 24); });
    var url = 'laneuenxifres.cat';
    x.font = '700 32px ' + FONT;
    var uw = x.measureText(url).width + 52;
    x.fillStyle = 'rgba(255,255,255,.14)'; arrodonit(x, M, 1718, uw, 58, 29); x.fill();
    x.fillStyle = '#fff'; x.fillText(url, M + 26, 1758);
    return c;
  }
  // d: {nom, sub, gran, granD, pct, xifres, graf, url, text, zona (nom de la zona) | lloc {lat, lon, cim, caixa, marca}}
  // s: {nom, url, dades: promesa de les dades de dibuixaStory}; la finestra s'obre de seguida, amb «Preparant la imatge…»
  function story(s) {
    obre({ nom: s.nom, url: s.url, text: T.sText.replace('{0}', s.nom), titol: T.sTitol, story: true, fitxer: nomFitxer(s.nom).replace(/^neu-/, 'story-'),
      fes: function () {
        return Promise.resolve(s.dades).then(function (d) {
          return (d.zona ? geoZona(d.zona) : Promise.resolve(geoLloc(d.lloc))).then(function (gz) {
            for (var k in gz) { if (k !== 'fsZona') { d[k] = gz[k]; } }
            d.marca = d.lloc && d.lloc.marca || null;
            return fes(d, dibuixaStory);
          });
        });
      } });
  }

  // ---------------------------------------------------------------- fons de pantalla
  // El mapa de neu de l'última imatge vist des de dalt, en vertical i a la mida de la pantalla del mòbil: relleu ombrejat
  // (Copernicus DEM, ~30 m) i, en blanc, la neu de la capa del mapa (dades/neu/*.png, 20 m). La part de dalt queda neta
  // per al rellotge; a baix, la zona, les xifres de la fitxa (les mateixes que el web) i la data de la imatge.
  function midaFons() {
    var sw = window.screen && screen.width, sh = window.screen && screen.height, r = 2796 / 1290;
    if (sw && sh && Math.min(sw, sh) <= 1000 && (navigator.maxTouchPoints || 0) > 0) { r = Math.max(sw, sh) / Math.min(sw, sh); }
    r = Math.max(16 / 9, Math.min(2.4, r));
    var w = 1290; return { w: w, h: Math.round(w * r / 2) * 2 };
  }
  function anellsZona(g, nom) {
    var out = [];
    g.features.forEach(function (f) {
      var cs = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
      cs.forEach(function (p) { out.push({ a: p, sel: f.properties.nom === nom }); });
    });
    return out;
  }
  function vistaFons(anells, lim, R, neuDe) {
    var rad = Math.PI / 180, yN = mercY(lim[1][0]), yS = mercY(lim[0][0]), xO = lim[0][1] * rad, xE = lim[1][1] * rad;
    var sel = anells.filter(function (a) { return a.sel; });
    var vh, cx, cy;   // en unitats de Mercator (radians)
    if (sel.length) {
      var oe = 9, es = -9, su = 9, no = -9;
      sel.forEach(function (s) { s.a.forEach(function (r) { r.forEach(function (p) { oe = Math.min(oe, p[0] * rad); es = Math.max(es, p[0] * rad); su = Math.min(su, mercY(p[1])); no = Math.max(no, mercY(p[1])); }); }); });
      // la zona, sencera, a la franja entre el rellotge (dalt) i el text (baix): del 22 % al 80 % de l'alçada;
      // la resta de la imatge és el voltant (les altres zones, apagades fora de l'àmbit)
      var esc = Math.max((no - su) / 0.56, (es - oe) * 1.08 * R);
      vh = esc; cx = (oe + es) / 2; cy = (no + su) / 2 + esc * (0.51 - 0.5);
      return { x0: cx - vh / R / 2, y0: cy + vh / 2, vw: vh / R, vh: vh };
    } else {
      // Tot el Pirineu: la franja vertical amb més neu
      vh = (yN - yS) * 1.02; var vw0 = vh / R, millor = -1;
      for (var k = 0; k <= 40; k++) {
        var c0 = xO + vw0 / 2 + (xE - xO - vw0) * k / 40, s = 0;
        for (var i = 0; i < 24; i++) {
          for (var j = 0; j < 60; j++) {
            var lon = (c0 - vw0 / 2 + vw0 * (i + 0.5) / 24) / rad, lat = Math.atan(Math.sinh(yS + (yN - yS) * (j + 0.5) / 60)) / rad;
            s += Math.max(0, neuDe(lat, lon));
          }
        }
        if (s > millor) { millor = s; cx = c0; }
      }
      cy = (yN + yS) / 2;
    }
    var vw = vh / R;
    return { x0: cx - vw / 2, y0: cy + vh / 2, vw: vw, vh: vh };
  }
  function mesclaRGB(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

  function dibuixaFons(d, alt, neuDe, anells, v, mida, dataNeu) {
    var Wf = mida.w, Hf = mida.h, rad = Math.PI / 180, N = Wf * Hf;
    var c = document.createElement('canvas'); c.width = Wf; c.height = Hf;
    var x = c.getContext('2d');
    // dins de les zones (l'àmbit de les dades): un llenç amb els polígons
    var cm = document.createElement('canvas'); cm.width = Wf; cm.height = Hf;
    var xm = cm.getContext('2d');
    var px = function (p) { return [(p[0] * rad - v.x0) / v.vw * Wf, (v.y0 - mercY(p[1])) / v.vh * Hf]; };
    var cami = function (ctx, filtre) {
      ctx.beginPath();
      anells.forEach(function (an) { if (filtre && !filtre(an)) { return; } an.a.forEach(function (r) { r.forEach(function (p, i) { var q = px(p); ctx[i ? 'lineTo' : 'moveTo'](q[0], q[1]); }); ctx.closePath(); }); });
    };
    xm.fillStyle = '#fff'; cami(xm); xm.fill('evenodd');
    var dins = xm.getImageData(0, 0, Wf, Hf).data;
    // la mateixa màscara molt difuminada (reduïda i ampliada amb suavitzat): el relleu de fora s'esvaeix cap al fons fosc
    var redueix = function (src, f) { var cc = document.createElement('canvas'); cc.width = Math.max(1, Math.round(Wf / f)); cc.height = Math.max(1, Math.round(Hf / f)); var xc = cc.getContext('2d'); xc.imageSmoothingEnabled = true; xc.imageSmoothingQuality = 'high'; xc.drawImage(src, 0, 0, cc.width, cc.height); return cc; };
    var petit = redueix(redueix(redueix(cm, 8), 24), 64);
    xm.clearRect(0, 0, Wf, Hf); xm.imageSmoothingEnabled = true; xm.imageSmoothingQuality = 'high';
    xm.drawImage(redueix(petit, 16), 0, 0, Wf, Hf);
    var prop = xm.getImageData(0, 0, Wf, Hf).data;
    // altitud (bilineal) i neu a cada píxel
    var A = new Float32Array(N), S = new Float32Array(N), Nu = new Uint8Array(N);
    var lons = new Float64Array(Wf);
    for (var i = 0; i < Wf; i++) { lons[i] = (v.x0 + v.vw * (i + 0.5) / Wf) / rad; }
    for (var j = 0; j < Hf; j++) {
      var lat = Math.atan(Math.sinh(v.y0 - v.vh * (j + 0.5) / Hf)) / rad, o = j * Wf;
      for (var i2 = 0; i2 < Wf; i2++) {
        A[o + i2] = alt.b(lat, lons[i2]);
        if (dins[(o + i2) * 4 + 3] > 0) { var s = neuDe(lat, lons[i2]); if (s < 0) { Nu[o + i2] = 1; } else { S[o + i2] = s; } }
      }
    }
    // vores suaus de la neu (la capa és de 20 m i el fons pot tenir píxels més petits)
    var S2 = new Float32Array(N);
    for (var jj = 0; jj < Hf; jj++) {
      for (var ii = 0; ii < Wf; ii++) {
        var t = 0, n = 0;
        for (var dy = -1; dy <= 1; dy++) { var y = jj + dy; if (y < 0 || y >= Hf) { continue; } for (var dx = -1; dx <= 1; dx++) { var xx = ii + dx; if (xx < 0 || xx >= Wf) { continue; } t += S[y * Wf + xx]; n++; } }
        S2[jj * Wf + ii] = t / n;
      }
    }
    var mpp = v.vw / Wf * 6378137 * Math.cos(Math.atan(Math.sinh(v.y0 - v.vh / 2)));   // metres per píxel al centre
    var az = 315 * rad, el = 38 * rad, Lx = Math.sin(az) * Math.cos(el), Ly = Math.cos(az) * Math.cos(el), Lz = Math.sin(el);
    var im = x.createImageData(Wf, Hf), P = im.data;
    var baix = [16, 30, 50], dalt = [70, 98, 132], fosc = [9, 17, 30], ombraNeu = [150, 172, 204], llumNeu = [255, 255, 255], nuvol = [128, 140, 158];
    for (var k = 0; k < N; k++) {
      var col, a = A[k], q = k % Wf, r = (k - q) / Wf;
      var aW = A[q > 0 ? k - 1 : k], aE = A[q < Wf - 1 ? k + 1 : k], aN = A[r > 0 ? k - Wf : k], aS = A[r < Hf - 1 ? k + Wf : k];
      var gx = (aE - aW) / (2 * mpp) * 1.4, gy = (aN - aS) / (2 * mpp) * 1.4;   // relleu una mica realçat perquè es llegeixi
      var nn = Math.sqrt(gx * gx + gy * gy + 1), hs = Math.max(0, (-gx * Lx - gy * Ly + Lz) / nn);
      if (a <= 0) { col = mesclaRGB(baix, fosc, 1 - 0.3 * Math.min(1, prop[k * 4 + 3] / 160)); } else {   // sense model del terreny: com el terreny pla de fora
        var te = Math.min(1, Math.max(0, (a - 300) / 2700));
        col = mesclaRGB(baix, dalt, Math.pow(te, 0.85));
        var f = 0.38 + 0.95 * hs; col = [col[0] * f, col[1] * f, col[2] * f];
        if (dins[k * 4 + 3] === 0) { col = mesclaRGB(col, fosc, 1 - 0.3 * Math.min(1, prop[k * 4 + 3] / 160)); }   // fora de les zones, apagat i esvaint-se
        var sn = S2[k];
        if (sn > 0) { col = mesclaRGB(col, mesclaRGB(ombraNeu, llumNeu, Math.min(1, Math.pow(hs / 0.9, 1.2))), Math.min(1, sn * 1.15)); }
        if (Nu[k]) { col = mesclaRGB(col, nuvol, 0.35); }
      }
      var p4 = k * 4; P[p4] = col[0]; P[p4 + 1] = col[1]; P[p4 + 2] = col[2]; P[p4 + 3] = 255;
    }
    x.putImageData(im, 0, 0);
    // vores de les zones: fines; la zona triada, una mica més marcada
    x.lineJoin = 'round';
    x.strokeStyle = 'rgba(255,255,255,.28)'; x.lineWidth = 2; cami(x); x.stroke();
    if (anells.some(function (an) { return an.sel; })) { x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = 3.5; cami(x, function (an) { return an.sel; }); x.stroke(); }
    // ombra de dalt (rellotge) i de baix (text)
    var gT = x.createLinearGradient(0, 0, 0, Hf * 0.3);
    gT.addColorStop(0, 'rgba(5,12,24,.55)'); gT.addColorStop(1, 'rgba(5,12,24,0)');
    x.fillStyle = gT; x.fillRect(0, 0, Wf, Hf * 0.3);
    var gB = x.createLinearGradient(0, Hf * 0.62, 0, Hf);
    gB.addColorStop(0, 'rgba(5,12,24,0)'); gB.addColorStop(0.45, 'rgba(5,12,24,.62)'); gB.addColorStop(1, 'rgba(5,12,24,.9)');
    x.fillStyle = gB; x.fillRect(0, Hf * 0.62, Wf, Hf * 0.38);

    // Text: de baix a dalt, per sobre de la barra de gestos
    var M = 96, maxW = Wf - 2 * M, y = Hf - Math.round(Hf * 0.075);
    x.textBaseline = 'alphabetic';
    x.fillStyle = 'rgba(214,230,250,.62)'; x.font = '400 26px ' + FONT;
    linies(x, window.credit.text('s2 dem') + ' · laneuenxifres.cat', maxW).reverse().forEach(function (t) { x.fillText(t, M, y); y -= 34; });
    y -= 22;
    var avui = window.diesDes ? window.diesDes(dataNeu) === 0 : false;
    var q2 = window.imatgeReserva !== dataNeu && d.notaEst ? quanTot(d, dataNeu) : (window.imatgeReserva === dataNeu ? T.sRes : avui ? T.sAvui : T.sUlt).replace('{0}', dataLlarga(dataNeu));
    x.fillStyle = avui ? 'rgba(214,230,250,.92)' : '#ffd36b'; encaixa(x, q2, 32, '600', maxW); x.fillText(q2, M, y);
    y -= 62;
    if (d.novist) { x.fillStyle = 'rgba(214,230,250,.92)'; encaixa(x, T.novist, 32, '600', maxW); x.fillText(T.novist, M, y); y -= 62; }
    var parts = [];
    if (d.gran && d.gran !== '–') { parts.push(d.gran + ' ' + T.nevat); }
    if (d.cota) { parts.push(d.cota); }
    if (parts.length) { x.fillStyle = '#fff'; var l2 = parts.join(' · '); encaixa(x, l2, 46, '600', maxW); x.fillText(l2, M, y); y -= 84; }
    var mN = encaixa(x, d.nom, 78, '800', maxW), lnN = [d.nom];
    if (mN < 54) { x.font = '800 64px ' + FONT; lnN = linies(x, d.nom, maxW).slice(0, 2); mN = encaixa(x, lnN.reduce(function (a2, b2) { return a2.length > b2.length ? a2 : b2; }), 64, '800', maxW); }
    x.fillStyle = '#fff'; x.font = '800 ' + mN + 'px ' + FONT;
    x.shadowColor = 'rgba(0,0,0,.4)'; x.shadowBlur = 18;
    lnN.slice().reverse().forEach(function (t) { x.fillText(t, M, y); y -= mN * 1.08; });
    x.shadowBlur = 0;
    marca(x, M, y - 14, 38);
    return c;
  }
  // nom: la zona de la fitxa oberta a la portada (o res: tot el Pirineu)
  function fonsPantalla(nom, nomNet) {
    var mida = midaFons();
    var nomV = nomNet || T.tot;
    obre({ nom: nomV, url: canonica().split('#')[0] + (nom ? '#zona=' + encodeURIComponent(nom) : ''), text: T.text.replace('{0}', nomV),
      titol: T.fTitol, story: true, fonsPantalla: true, aspecte: mida.w + ' / ' + mida.h, nota: T.fNota,
      fitxer: nomFitxer(nomV).replace(/^neu-/, 'fons-neu-'),
      fes: function () {
        return Promise.all([zona(nom, nomV), un('dades/zones.geojson'), fresc('dades/actual.json'), document.fonts ? document.fonts.ready : null]).then(function (r) {
          var cv = txt(document.getElementById('fz-cota'));   // la cota de la fitxa, tal com la diu (o res si no n'hi ha)
          r[0].cota = cv && cv !== '–' ? txt(document.getElementById('fz-cota-et')).toLowerCase() + ' ' + cv : '';
          var d = r[0], anells = anellsZona(r[1], nom), lim = r[2].mapa.limits, R = mida.h / mida.w, tot = !anells.some(function (a) { return a.sel; });
          var area = { oest: lim[0][1], est: lim[1][1], sud: lim[0][0], nord: lim[1][0] };
          // Tot el Pirineu no hi cap en vertical: es tria la franja amb més neu (amb la capa de tota l'àrea)
          return (tot ? neu(area) : Promise.resolve(null)).then(function (nvA) {
            var v = vistaFons(anells, lim, R, nvA && nvA.neu), rad = Math.PI / 180;
            var cx = { oest: v.x0 / rad, est: (v.x0 + v.vw) / rad, nord: Math.atan(Math.sinh(v.y0)) / rad, sud: Math.atan(Math.sinh(v.y0 - v.vh)) / rad };
            return Promise.all([relleu(cx), neu(cx, nom)]).then(function (rr) {
              // Sense color, el terreny no vist sembla terreny sense neu: es diu en paraules, com al mapa
              var zz = (r[2].zones || {})[nom || 'Tota l\'àrea'];
              d.novist = !!zz && zz.pct_sense_dades >= 5;
              d.notaEst = tot && window.notaEst ? window.notaEst(r[2]) : null;
              return dibuixaFons(d, rr[0], rr[1].neu, anells, v, mida, mapaDe(r[2], nom).data);
            });
          });
        });
      } });
  }

  // ---------------------------------------------------------------- finestra
  var CSS = '.tg-fons{position:fixed;inset:0;z-index:3000;background:rgba(5,14,30,.78);display:flex;align-items:center;justify-content:center;padding:16px}' +
    '.tg-caixa{position:relative;background:var(--fons,#fff);color:var(--text,#1d2330);border-radius:16px;max-width:min(460px,100%);max-height:100%;overflow:auto;padding:16px;box-shadow:0 20px 60px rgba(0,0,0,.45)}' +
    '.tg-caixa h3{margin:0 40px 10px 2px;font-size:1.05rem}' +
    '.tg-img{display:block;width:100%;aspect-ratio:4/5;border-radius:10px;background:#123a6b;object-fit:cover}' +
    '.tg-carrega{position:absolute;left:16px;right:16px;top:58px;aspect-ratio:4/5;display:flex;align-items:center;justify-content:center;color:#dfe9f7;margin:0;font-weight:600}' +
    '.tg-accions{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}' +
    '.tg-accions>*{flex:1 1 auto;display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:42px;padding:8px 14px;border-radius:10px;border:1px solid var(--targeta-vora,#ccd6e4);background:var(--targeta-a,#f3f7fc);color:inherit;font:inherit;font-weight:700;text-decoration:none;cursor:pointer}' +
    '.tg-accions .tg-principal{background:#1f6feb;border-color:#1f6feb;color:#fff;flex-basis:100%}' +
    '.tg-accions [aria-disabled=true]{opacity:.5;pointer-events:none}' +
    '.tg-story .tg-img,.tg-story .tg-carrega{aspect-ratio:9/16;width:auto;height:min(62vh,640px);max-width:100%;margin:0 auto}.tg-story .tg-carrega{left:50%;right:auto;transform:translateX(-50%)}' +
    '.tg-story.tg-fp .tg-img,.tg-story.tg-fp .tg-carrega{aspect-ratio:var(--tg-ar)}' +
    '.tg-nota{margin:10px 2px 0;font-size:.85rem;opacity:.8}' +
    '.tg-tanca{position:absolute;top:10px;right:10px;width:36px;height:36px;border-radius:50%;border:0;background:transparent;color:inherit;font-size:1.6rem;line-height:1;cursor:pointer}' +
    '.ll-botons button.v3d-obre{text-align:left}';
  var estil = false;

  function nomFitxer(nom) {
    return 'neu-' + String(nom).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) + '.jpg';
  }

  function obre(d) {
    if (!estil) { var s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); estil = true; }
    var anterior = document.activeElement;
    var f = document.createElement('div');
    f.className = 'tg-fons';
    f.innerHTML = '<div class="tg-caixa" role="dialog" aria-modal="true" aria-labelledby="tg-t">' +
      '<button type="button" class="tg-tanca" aria-label="' + T.tanca + '">×</button>' +
      '<h3 id="tg-t"></h3><img class="tg-img" alt=""><p class="tg-carrega">' + T.prepara + '</p>' +
      '<div class="tg-accions"></div></div>';
    document.body.appendChild(f);
    f.querySelector('#tg-t').textContent = d.titol || T.titol;
    if (d.story) { f.querySelector('.tg-caixa').classList.add('tg-story'); }
    if (d.aspecte) { f.querySelector('.tg-caixa').classList.add('tg-fp'); f.querySelector('.tg-caixa').style.setProperty('--tg-ar', d.aspecte); }
    if (d.nota) { var pn = document.createElement('p'); pn.className = 'tg-nota'; pn.textContent = d.nota; f.querySelector('.tg-caixa').appendChild(pn); }
    var surt = null;
    var tanca = function (perEnrere) {
      if (!f.parentNode) { return; }
      f.remove(); document.removeEventListener('keydown', esc); if (anterior && anterior.focus) { anterior.focus(); }
      if (surt && perEnrere !== true) { surt(); } surt = null;
    };
    var esc = function (e) { if (e.key === 'Escape') { tanca(); } };
    document.addEventListener('keydown', esc);
    f.addEventListener('click', function (e) { if (e.target === f) { tanca(); } });
    f.querySelector('.tg-tanca').addEventListener('click', function () { tanca(); });
    // Botó «enrere» del mòbil (app): tanca la targeta en lloc de sortir de la pàgina
    if (window.fullApp && window.fullApp.capa) { surt = window.fullApp.capa(function () { tanca(true); }); }
    f.querySelector('.tg-tanca').focus();

    var text = (d.text || T.text.replace('{0}', d.nom)) + ' · ' + T.web;
    var acc = f.querySelector('.tg-accions');
    var bComp = document.createElement('button'); bComp.type = 'button'; bComp.className = 'tg-principal'; bComp.textContent = T.comp;
    var aBaixa = document.createElement('a'); aBaixa.textContent = '⬇ ' + T.baixa; aBaixa.setAttribute('aria-disabled', 'true');
    var aWa = document.createElement('a'); aWa.textContent = 'WhatsApp'; aWa.target = '_blank'; aWa.rel = 'noopener';
    aWa.href = 'https://wa.me/?text=' + encodeURIComponent(text + ' ' + d.url);
    var bCopia = document.createElement('button'); bCopia.type = 'button'; bCopia.textContent = T.copia;
    bCopia.addEventListener('click', function () {
      var fet = function () { bCopia.textContent = T.copiat; setTimeout(function () { bCopia.textContent = T.copia; }, 1400); };
      if (navigator.clipboard) { navigator.clipboard.writeText(d.url).then(fet, function () {}); }
    });
    bComp.setAttribute('aria-disabled', 'true');
    if (d.fonsPantalla) {   // fons de pantalla: el principal és baixar-la; compartir (al mòbil, «Desa la imatge») al costat
      aBaixa.classList.add('tg-principal'); bComp.classList.remove('tg-principal');
      acc.appendChild(aBaixa); acc.appendChild(bComp);
    } else { acc.appendChild(bComp); acc.appendChild(aBaixa); acc.appendChild(aWa); acc.appendChild(bCopia); }
    if (d.altre) {   // la mateixa imatge en un altre format (gruix-imatge.js)
      var bAltre = document.createElement('button'); bAltre.type = 'button'; bAltre.textContent = d.altre.text;
      bAltre.addEventListener('click', function () { tanca(); d.altre.fes(); }); acc.appendChild(bAltre);
    }

    carregaLogo().then(function () { return d.fes ? d.fes() : fes(d); }).then(function (canvas) {   // d.fes: una altra imatge (p. ex. la galeria de postals)
      if (!document.body.contains(f)) { return; }
      canvas.toBlob(function (blob) {
        if (!blob) { f.querySelector('.tg-carrega').textContent = T.error; return; }
        var u = URL.createObjectURL(blob), img = f.querySelector('.tg-img'), nf = d.fitxer || nomFitxer(d.nom);
        img.src = u; img.alt = T.titol + ': ' + d.nom;
        f.querySelector('.tg-carrega').remove();
        aBaixa.href = u; aBaixa.download = nf; aBaixa.removeAttribute('aria-disabled');
        var fitxer = window.File ? new File([blob], nf, { type: 'image/jpeg' }) : null;
        if (fitxer && navigator.canShare && navigator.canShare({ files: [fitxer] })) {
          bComp.removeAttribute('aria-disabled');
          var comparteix = function () { return navigator.share({ files: [fitxer], title: text, text: text + '\n' + d.url }); };
          bComp.addEventListener('click', function () { comparteix().catch(function () {}); });
          // App al mòbil: el full de compartir del sistema (Instagram, WhatsApp…) s'obre sol amb la imatge ja feta, sense
          // un segon toc, si el toc del botó encara compta (el navegador el permet uns segons). Si no, queda el botó.
          if (document.documentElement.classList.contains('app-mobil') && !d.fonsPantalla && (!d.fes || d.story) && (!navigator.userActivation || navigator.userActivation.isActive)) {
            comparteix().catch(function () {});
          }
        } else { bComp.remove(); aBaixa.classList.add('tg-principal'); }
        f.addEventListener('remove', function () { URL.revokeObjectURL(u); });
      }, 'image/jpeg', 0.93);
    }).catch(function () {
      var p = f.querySelector('.tg-carrega'); if (p) { p.textContent = T.error; }
    });
  }

  // Calcula el panorama i dibuixa la imatge. d.caixa = {oest, est, sud, nord} (la vista) i d.prop = latitud del primer pla
  function fes(d, dib) {
    var cx = d.caixa, mig = d.mig;   // mig: latitud de la carena principal
    var km = 1 / 111.32;
    var fons = d.fons != null ? d.fons : 14 * km;
    // De lluny a prop: dues franges darrere la carena, la carena (on hi ha el cim) i dues al davant
    var g = d.gruix, nordMax = 42.87, sudMin = 42.11;
    var capes = [
      { sud: mig + g + fons / 2, nord: Math.min(nordMax, mig + g + fons), dy: -26, c0: '#a9c3e6', c1: '#6e93c4', neu: 0.8 },
      { sud: mig + g, nord: Math.min(nordMax, mig + g + fons / 2), dy: -12, c0: '#8eaedb', c1: '#5277ab', neu: 0.86 },
      { sud: mig - g, nord: mig + g, dy: 0, c0: '#6d90c2', c1: '#2f5487', neu: 0.96 },
      { sud: Math.max(sudMin, mig - g - d.prop / 2), nord: mig - g, dy: 38, c0: '#4f76ab', c1: '#22446f', neu: 0.92 },
      { sud: Math.max(sudMin, mig - g - d.prop), nord: Math.max(sudMin, mig - g - d.prop / 2), dy: 78, c0: '#36598c', c1: '#16355e', neu: 0.88 }
    ].filter(function (c) { return c.nord > c.sud; });
    var tot = { oest: cx.oest, est: cx.est, sud: capes[capes.length - 1].sud, nord: capes[0].nord };
    return Promise.all([relleu(tot), neu(tot, d.zonaMapa || d.zona), document.fonts ? document.fonts.ready : null]).then(function (r) {
      var pan = panorama(r[0], r[1].neu, cx, capes, 540);
      d.notaEst = r[1].nota;
      return (dib || dibuixa)(d, pan, r[1].data);
    });
  }

  // ---------------------------------------------------------------- pàgines
  function txt(el) { return el ? el.textContent.replace(/\s+/g, ' ').trim() : ''; }
  function canonica() { var l = document.querySelector('link[rel=canonical]'); return l ? l.href : location.href.split('#')[0]; }

  // El perill d'allaus d'una ruta. La imatge es mira qualsevol altre dia: en lloc d'«avui» hi va el dia, i a sota, de quin butlletí
  // de l'ICGC surt i fins quan val. Sense grau (encara carrega, ha caducat o no ha arribat), no hi va res.
  function allaus(el) {
    var emes = txt(el.querySelector('.rt-bpa-emes'));
    if (!el.querySelector('.rt-grau') || !emes) { return null; }
    var dia = new Date().toLocaleDateString(T.loc, { day: 'numeric', month: 'long', timeZone: 'Europe/Madrid' });
    var zones = [].map.call(el.querySelectorAll('.rt-bpa-zona'), function (z) { return z.firstChild.nodeValue; }).join('; ') || el.querySelector('.detall').firstChild.nodeValue.replace(/[\s·]+$/, '');
    return [T.allaus.replace('{0}', lang === 'ca' ? (window.elDia ? window.elDia('el', dia) : dia) : lang === 'es' ? 'el ' + dia : dia), txt(el.querySelector('.valor')).replace(/^(\d)\s*/, '$1\u00a0· '), emes + ' ' + zones.charAt(0).toUpperCase() + zones.slice(1) + '.'];
  }

  // Cims i estacions (pàgines generades per scripts/llocs.py)
  function dadesLloc() {
    var L = window.LLOC, sec = document.getElementById('neu');
    var ind = sec.querySelector('.m-indicador'), gran = ind ? ind.getAttribute('aria-label') : '';
    var pct = parseFloat(String(gran).replace(',', '.'));
    var xifres = [].slice.call(sec.querySelectorAll('.estat .xifra')).map(function (el) {
      if (el.id === 'rt-bpa') { return allaus(el); }
      return [txt(el.querySelector('.etiqueta')), txt(el.querySelector('.valor')).replace(/(\d)(?=[a-zA-Z%°])/, '$1\u00a0'), txt(el.querySelector('.detall'))];
    }).filter(function (f) { return f && f[1] && f[1] !== '–' && !/^\d[\d.,\s]*m$/.test(f[1]); });
    var km = 1 / 111.32, kl = km / Math.cos(L.lat * Math.PI / 180), nom = txt(document.querySelector('header h1'));
    var d = {
      zonaMapa: L.zona,
      nom: nom, sub: txt(document.querySelector('header .subtitol')), gran: gran, pct: isNaN(pct) ? null : pct,
      granD: L.tipus === 'cim' ? T.gCim : L.tipus === 'refugi' ? T.gLloc : L.tipus === 'ruta' ? T.gRuta : T.gPistes, frase: txt(sec.querySelector('.m-frase')), xifres: xifres, url: canonica()
    };
    if (L.tipus === 'cim' || L.tipus === 'refugi') {
      d.caixa = { oest: L.lon - 5.5 * kl, est: L.lon + 5.5 * kl, sud: L.lat - 9 * km, nord: L.lat + 14 * km };
      d.mig = L.lat; d.gruix = 1.2 * km; d.prop = 7 * km;
      var alt = (d.sub.match(/^[\d.,\s]+m/) || [''])[0].trim();
      d.marca = { lat: L.lat, lon: L.lon, cim: L.tipus === 'cim', text: nom + (alt ? ' · ' + alt : '') };
    } else {
      var c = L.caixa || [[L.lat - 0.03, L.lon - 0.04], [L.lat + 0.03, L.lon + 0.04]];
      var mx = (c[0][1] + c[1][1]) / 2, half = Math.max(5.5 * kl, (c[1][1] - c[0][1]) * 0.75);
      d.caixa = { oest: mx - half, est: mx + half, sud: c[0][0] - 8 * km, nord: c[1][0] + 14 * km };
      d.mig = (c[0][0] + c[1][0]) / 2; d.gruix = Math.max(1.5 * km, (c[1][0] - c[0][0]) / 2); d.prop = 6 * km;
    }
    return d;
  }
  function botoLloc() {
    var cont = document.querySelector('#neu .ll-botons');
    if (!cont || !window.LLOC || window.LLOC.lat == null) { return; }
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'v3d-obre tg-obre';
    b.innerHTML = '<span></span><small></small>';
    b.firstChild.textContent = T.boto.replace(/^\S+\s+/, ''); b.lastChild.textContent = T.botoD;   // la icona de línia la posa el CSS (.ll-botons)
    b.addEventListener('click', function () { obre(dadesLloc()); });
    cont.appendChild(b);
  }

  // Fitxa d'un lloc a «A la muntanya» (muntanya.js exposa el lloc obert a window.llocMuntanya)
  function dadesMuntanya() {
    var L = window.llocMuntanya && window.llocMuntanya();
    if (!L || L.lat == null) { return null; }
    var pctT = txt(document.getElementById('f-pct')), pct = parseFloat(pctT.replace(',', '.'));
    var xf = [];
    ['k-cota', 'k-gruix'].forEach(function (id) {
      var v = document.getElementById(id); if (!v) { return; }
      var f = v.parentNode, val = txt(v).replace(/(\d)(?=[a-zA-Z%°])/, '$1\u00a0');   // «49cm» (la unitat va en un span amb marge) -> «49 cm»
      var det = txt(document.getElementById(id + '-d'));
      // A la imatge, «fa 3 h» deixa de ser cert de seguida: hi va el dia de la lectura
      if (id === 'k-gruix') {
        det = det.replace(/(?:fa|hace)\s+(?:menys d'|menos de )?(\d+)\s*h$|(?:less than )?(\d+)\s*h(?:ours?)? ago$/i, function (t, a, b) {
          return new Date(Date.now() - Number(a || b) * 3600000).toLocaleDateString(T.loc, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Madrid' });
        });
      }
      if (val && val !== '–') { xf.push([txt(f.querySelector('.etiqueta')), val, det]); }
    });
    var km = 1 / 111.32, kl = km / Math.cos(L.lat * Math.PI / 180), nom = txt(document.getElementById('f-nom'));
    var url = canonica().split('#')[0] + (L.id ? '#' + L.id : '#punt=' + L.lat.toFixed(4) + ',' + L.lon.toFixed(4));   // no l'adreça del navegador, que canvia amb els enllaços de la pàgina
    var d = {
      zonaMapa: L.av && L.av.zona && L.av.zona.nom,
      nom: nom, sub: txt(document.getElementById('f-sub')), gran: pctT, pct: isNaN(pct) ? null : pct, granD: L.tipus === 'cim' ? T.gCim : T.gLloc,
      frase: txt(document.getElementById('f-frase')), xifres: xf, url: url,
      caixa: { oest: L.lon - 5.5 * kl, est: L.lon + 5.5 * kl, sud: L.lat - 9 * km, nord: L.lat + 14 * km },
      mig: L.lat, gruix: 1.2 * km, prop: 7 * km
    };
    d.marca = { lat: L.lat, lon: L.lon, cim: L.tipus === 'cim', text: nom + (L.alt ? ' · ' + Number(L.alt).toLocaleString(lang === 'en' ? 'en-GB' : 'ca-ES') + '\u00a0m' : '') };
    return d;
  }
  function botoMuntanya() {
    var cont = document.querySelector('#f-veredicte') && document.querySelector('.m-cap-botons');
    if (!cont) { return; }
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'm-comparteix tg-obre'; b.textContent = T.botoC; b.title = T.boto.replace(/^\S+\s/, '');
    b.addEventListener('click', function () { var d = dadesMuntanya(); if (d) { obre(d); } });
    cont.appendChild(b);
    // La finestra de compartir ja porta «Copia l'enllaç»: un sol botó per a totes dues coses
    var cp = document.getElementById('f-comparteix'); if (cp) { cp.hidden = true; }
  }

  // Zones (fitxa de zona de la portada): les xifres de la fitxa oberta
  // Vista d'una zona (o de tota l'àrea): la caixa de la zona i les franges del panorama
  function geoZona(nom) {
    var fsZona = false;
    return un('dades/zones.geojson').then(function (g) {
      var anells = [], fs = g.features.filter(function (f) { return f.properties.nom === nom; });
      (fs.length ? fs : g.features).forEach(function (f) {
        var cs = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
        cs.forEach(function (p) { anells.push(p[0]); });
      });
      var oe = 180, es = -180, su = 90, no = -90;
      anells.forEach(function (a) { a.forEach(function (p) { oe = Math.min(oe, p[0]); es = Math.max(es, p[0]); su = Math.min(su, p[1]); no = Math.max(no, p[1]); }); });
      fsZona = fs.length > 0;
      var b = { oest: Math.max(0.64, oe), est: Math.min(2.41, es), sud: Math.max(42.12, su), nord: Math.min(42.86, no) };
      var km = 1 / 111.32, kl = km / Math.cos(b.nord * Math.PI / 180);
      var mig = (b.oest + b.est) / 2, half = Math.max((b.est - b.oest) / 2 + 1.5 * kl, 8 * kl);
      var fondaria = b.nord - b.sud;
      return { fsZona: fsZona, caixa: { oest: mig - half, est: mig + half, sud: b.sud, nord: b.nord },
        mig: b.sud + fondaria * 0.55, gruix: fondaria * 0.12, prop: fondaria * 0.45, fons: fondaria * 0.35 };
    });
  }
  // Vista d'un lloc: un cim (o un punt) al centre; una estació, la seva caixa de pistes (contorn [[sud, oest], [nord, est]])
  function geoLloc(L) {
    var km = 1 / 111.32, kl = km / Math.cos(L.lat * Math.PI / 180);
    if (L.caixa) {
      var c = L.caixa, mx = (c[0][1] + c[1][1]) / 2, half = Math.max(5.5 * kl, (c[1][1] - c[0][1]) * 0.75);
      return { caixa: { oest: mx - half, est: mx + half, sud: c[0][0] - 8 * km, nord: c[1][0] + 14 * km },
        mig: (c[0][0] + c[1][0]) / 2, gruix: Math.max(1.5 * km, (c[1][0] - c[0][0]) / 2), prop: 6 * km };
    }
    return { caixa: { oest: L.lon - 5.5 * kl, est: L.lon + 5.5 * kl, sud: L.lat - 9 * km, nord: L.lat + 14 * km }, mig: L.lat, gruix: 1.2 * km, prop: 7 * km };
  }

  function zona(nom, nomNet) {
    return geoZona(nom).then(function (gz) {
      var fsZona = gz.fsZona;
      var data = txt(document.getElementById('fz-data'));
      var pctT = txt(document.getElementById('fz-pct')).replace(/%.*$/, '%'), pct = parseFloat(pctT.replace(',', '.'));
      var xf = [];
      // El mateix ordre que la fitxa: la posició entre temporades (amb el % de l'habitual al detall) i la cota
      var hab = txt(document.getElementById('fz-hab')), habD = [].map.call(document.getElementById('fz-hab-d').childNodes, txt).filter(Boolean).join(' · ');
      if (hab && hab !== '–') { xf.push([txt(document.getElementById('fz-hab').previousElementSibling), hab, habD]); }
      var cota = txt(document.getElementById('fz-cota'));
      if (cota && cota !== '–') { xf.push([txt(document.getElementById('fz-cota-et')), cota, txt(document.getElementById('fz-cota-d'))]); }
      var ha = txt(document.getElementById('fz-ha'));
      return {
        nom: fsZona ? nomNet : T.tot, sub: (fsZona ? T.zona + (ha ? ' · ' : '') : '') + (ha ? ha + ' ' + T.km : ''), gran: pctT, pct: isNaN(pct) ? null : pct,
        granD: T.nevat, frase: '', xifres: xf, zonaMapa: nom, url: canonica().split('#')[0] + '#zona=' + encodeURIComponent(nom),
        caixa: gz.caixa, mig: gz.mig, gruix: gz.gruix, prop: gz.prop, fons: gz.fons, dataText: data
      };
    });
  }

  window.TargetaNeu = {
    obre: obre,
    zona: function (nom, nomNet) { zona(nom, nomNet).then(obre); },
    lloc: function () { obre(dadesLloc()); },
    fons: fonsPantalla,
    story: story,
    marca: marca
  };
  if (document.getElementById('f-veredicte')) {
    if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', botoMuntanya); } else { botoMuntanya(); }
  }
  if (window.LLOC) {
    if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', botoLloc); } else { botoLloc(); }
  }
})();
