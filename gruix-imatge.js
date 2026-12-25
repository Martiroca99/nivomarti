// Imatge per compartir del mapa «Gruix de neu» (botó «Comparteix» de la llegenda, gruix.js): 1080 x 1350, o 1080 x 1920 per a una story.
// Els colors, les lectures i les mitjanes són els del mapa que es veu (Gruix.estat); la finestra és la de targeta.js. Res d'Earth Engine.
// Disseny «Carena», el mateix de l'Instagram del projecte (xarxes/instagram_carena.py): cel pla amb tot el text, el Pirineu a sota i base blanca.
// El Pirineu és el relleu real (dades/relleu, Copernicus GLO-30) mirat des del sud i de dalt, sense perspectiva, amb les alçades exagerades:
// cada columna de la imatge es recorre de sud a nord i només s'hi pinta el que queda per sobre del que ja hi ha. Hi va el gruix a sobre.
(function () {
  'use strict';
  var lang = (document.documentElement.lang || 'ca').slice(0, 2);
  var T = {
    ca: { web: 'La neu en xifres', total: 'Gruix de neu estimat', nova: 'Neu nova en 24\u00a0h, estimada', canvi: 'Canvi de gruix en 24\u00a0h, estimat',
      ara: '{0}, {1}\u00a0h.', passat: '{0}, al migdia.',
      gTotal: ['de gruix de neu', 'estimat'], gNova: ['de neu nova en 24\u00a0h', 'estimada'], gCanvi: ['de canvi en 24\u00a0h', 'estimat'],
      mTotal: 'Mitjana on el satèl·lit veu neu.', mTotalP: 'Mitjana on el satèl·lit veia neu.', mAlt: 'Mitjana per sobre de 2.000\u00a0m.', mTot: 'Mitjana per sobre de 1.000\u00a0m.', menys: 'menys de {0}\u00a0cm', and: 'Andorra', tot: 'Pirineu català', totA: 'Andorra',
      cm: 'cm', perxes: 'Perxes: mesures de les estacions.', punts: 'Punts: mesures de les estacions.', nota: 'Estimació amb les estacions, no una mesura: l\'error mitjà en un punt és d\'uns {0}\u00a0cm.', nota24: 'Estimació amb les estacions, no una mesura: on canvia 5\u00a0cm o més, l\'error mitjà és d\'uns {0}\u00a0cm.', notaNova: 'Estimació amb les estacions, no una mesura: on neva 5\u00a0cm o més, l\'error mitjà és d\'uns {0}\u00a0cm.',
      fonts: 'Relleu vist des del sud, alçades exagerades.', titol: 'Mapa per compartir', story: 'Format story', img: 'Format imatge', loc: 'ca-ES' },
    es: { web: 'La nieve en cifras', total: 'Espesor de nieve estimado', nova: 'Nieve nueva en 24\u00a0h, estimada', canvi: 'Cambio de espesor en 24\u00a0h, estimado',
      ara: '{0}, {1}\u00a0h.', passat: '{0}, al mediodía.',
      gTotal: ['de espesor de nieve', 'estimado'], gNova: ['de nieve nueva en 24\u00a0h', 'estimada'], gCanvi: ['de cambio en 24\u00a0h', 'estimado'],
      mTotal: 'Media donde el satélite ve nieve.', mTotalP: 'Media donde el satélite veía nieve.', mAlt: 'Media por encima de 2.000\u00a0m.', mTot: 'Media por encima de 1.000\u00a0m.', menys: 'menos de {0}\u00a0cm', and: 'Andorra', tot: 'Pirineo catalán', totA: 'Andorra',
      cm: 'cm', perxes: 'Pértigas: medidas de las estaciones.', punts: 'Puntos: medidas de las estaciones.', nota: 'Estimación con las estaciones, no una medida: el error medio en un punto es de unos {0}\u00a0cm.', nota24: 'Estimación con las estaciones, no una medida: donde cambia 5\u00a0cm o más, el error medio es de unos {0}\u00a0cm.', notaNova: 'Estimación con las estaciones, no una medida: donde nieva 5\u00a0cm o más, el error medio es de unos {0}\u00a0cm.',
      fonts: 'Relieve desde el sur, alturas exageradas.', titol: 'Mapa para compartir', story: 'Formato story', img: 'Formato imagen', loc: 'es-ES' },
    en: { web: 'Snow in Numbers', total: 'Estimated snow depth', nova: 'Estimated new snow in 24\u00a0h', canvi: 'Estimated depth change in 24\u00a0h',
      ara: '{0}, {1}.', passat: '{0}, midday.',
      gTotal: ['estimated', 'snow depth'], gNova: ['estimated new snow', 'in 24\u00a0h'], gCanvi: ['estimated change', 'in 24\u00a0h'],
      mTotal: 'Average where the satellite sees snow.', mTotalP: 'Average where the satellite saw snow.', mAlt: 'Average above 2,000\u00a0m.', mTot: 'Average above 1,000\u00a0m.', menys: 'less than {0}\u00a0cm', and: 'Andorra', tot: 'Catalan Pyrenees', totA: 'Andorra',
      cm: 'cm', perxes: 'Stakes: station readings.', punts: 'Dots: station readings.', nota: 'Estimate from the stations, not a measurement: the average error at one point is about {0}\u00a0cm.', nota24: 'Estimate from the stations, not a measurement: where it changes by 5\u00a0cm or more, the average error is about {0}\u00a0cm.', notaNova: 'Estimate from the stations, not a measurement: where 5\u00a0cm or more falls, the average error is about {0}\u00a0cm.',
      fonts: 'Relief seen from the south, heights exaggerated.', titol: 'Map to share', story: 'Story format', img: 'Image format', loc: 'en-GB' }
  }[lang];
  var W = 1080, M = 70, SS = 2;   // SS: el relleu es dibuixa al doble i es redueix, perquè les carenes surtin netes
  var CEL = '#a9cdee', TINTA = '#0b2046', SUAU = '#223e6c', GRIS = '#3c4c68', VERMELL = '#d64030';
  // Títols i xifres, amb la lletra del web i de l'Instagram; el text petit, amb la del sistema
  var LLETRA = '"Neu Xifres Imatge", "Neu Xifres", system-ui, sans-serif', FONT = 'Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

  function mercY(lat) { return Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)); }
  function foto(u) { return new Promise(function (ok, ko) { var im = new Image(); im.onload = function () { ok(im); }; im.onerror = ko; im.src = u; }); }
  function tl(mida, pes) { return (pes || 750) + ' ' + mida + 'px ' + LLETRA; }
  function tc(mida, pes) { return (pes || 500) + ' ' + mida + 'px ' + FONT; }
  function encaixa(x, t, mida, pes, ample) { do { x.font = tl(mida, pes); } while (x.measureText(t).width > ample && (mida -= 1) > 14); return mida; }
  function linies(x, t, ample) {
    var out = [], l = '';
    t.split(' ').forEach(function (p) { var n = l ? l + ' ' + p : p; if (l && x.measureText(n).width > ample) { out.push(l); l = p; } else { l = n; } });
    return out.concat(l);
  }
  function signe(v) { return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v); }
  // e: Gruix.estat()
  function text(e, v, llarg) {
    if (v == null) { return '–'; }
    if (e.mode === 'canvi') { return signe(Math.round(v)) + (llarg ? '\u00a0cm' : ''); }
    if (e.mode === 'nova') { return Math.round(v) + (llarg ? '\u00a0cm' : ''); }
    return v < 10 ? (llarg ? T.menys.replace('{0}', 10) : '<10') : Math.round(v / 5) * 5 + (llarg ? '\u00a0cm' : '');
  }

  // =================== RELLEU ===================
  var KX = 82.1, KY = 111.3, SINUS = Math.sin(46 * Math.PI / 180), COSINUS = Math.cos(46 * Math.PI / 180);   // es mira 46° cap avall
  // Fins on es dibuixa la terra a cada longitud: les zones i una mica més, amb una vora llisa. Torna {oest, est, sud(lon), nord(lon)} en graus
  function tros(e, idx) {
    var l = e.limits, q = e.quadre, w = e.w, h = e.h, y1 = mercY(l[1][0]), y0 = mercY(l[0][0]), n = 300, a = [], b = [], i, k;
    function lat(f) { return (2 * Math.atan(Math.exp(y1 - f * (y1 - y0))) - Math.PI / 2) * 180 / Math.PI; }
    var oest = l[0][1], est = l[1][1];
    if (q) { var o = l[0][1] + q[0] * (est - oest), p = l[0][1] + q[2] * (est - oest), m = Math.max(0.03, (p - o) * 0.07); oest = o - m; est = p + m; }
    oest = Math.max(idx.oest + 0.002, oest); est = Math.min(idx.oest + idx.ample * idx.pas_lon - 0.002, est);
    for (i = 0; i < n; i++) {   // el punt més al nord i el més al sud de les zones, a cada longitud
      var x = Math.floor((oest + (i + 0.5) / n * (est - oest) - l[0][1]) / (l[1][1] - l[0][1]) * w), dalt = NaN, baix = NaN;
      if (x >= 0 && x < w) { for (k = 0; k < h; k += 2) { if (dins(e, e.inf[k * w + x] & 15)) { if (isNaN(dalt)) { dalt = k; } baix = k; } } }
      a.push(lat(dalt / h)); b.push(lat(baix / h));
    }
    function vora(v, sg, marge) {   // l'envoltant i, després, una mitjana: la vora no segueix cada entrant del límit de zones
      var r = Math.round(n * 0.05), s = v.map(function (_, j) { var m = NaN; for (var t = Math.max(0, j - r); t <= Math.min(n - 1, j + r); t++) { if (!isNaN(v[t]) && !(sg * m >= sg * v[t])) { m = v[t]; } } return m; });
      var bo = NaN; s = s.map(function (z) { return (bo = isNaN(z) ? bo : z); }); bo = NaN; for (var j = n - 1; j >= 0; j--) { bo = s[j] = isNaN(s[j]) ? bo : s[j]; }
      for (var v2 = 0; v2 < 2; v2++) { s = s.map(function (_, c) { var t = 0, d = 0; for (var u = Math.max(0, c - r); u <= Math.min(n - 1, c + r); u++) { t += s[u]; d++; } return t / d; }); }
      return function (lon) { var f = Math.max(0, Math.min(n - 1.001, (lon - oest) / (est - oest) * n - 0.5)), g = f | 0; return (s[g] * (g + 1 - f) + s[g + 1] * (f - g)) + sg * marge; };
    }
    var marge = q ? (est - oest) * 0.03 : 0.022;
    return { oest: oest, est: est, sud: vora(b, -1, marge), nord: vora(a, 1, marge) };
  }
  function dins(e, z) { return z && (!e.zona || z === e.zona); }
  // Altituds d'un rectangle, amb el nivell de detall que cal per a tants metres per píxel
  function altituds(idx, t, sud, nord, mPx) {
    var f = mPx > 95 ? 4 : mPx > 45 ? 2 : 1, P = idx.peca, pl = idx.pas_lon * f, pa = idx.pas_lat * f, claus = f > 1 ? idx.nivells[f] : idx.peces;
    var x0 = Math.max(0, Math.floor((t.oest - idx.oest) / pl) - 1), x1 = Math.min(Math.ceil(idx.ample / f), Math.ceil((t.est - idx.oest) / pl) + 2);
    var y0 = Math.max(0, Math.floor((idx.nord - nord) / pa) - 1), y1 = Math.min(Math.ceil(idx.alt / f), Math.ceil((idx.nord - sud) / pa) + 2), w = x1 - x0, h = y1 - y0, z = new Float32Array(w * h), feina = [];
    claus.forEach(function (k) {
      var r = Number(k.split('_')[0]) * P, c = Number(k.split('_')[1]) * P;
      if (r >= y1 || r + P <= y0 || c >= x1 || c + P <= x0) { return; }
      feina.push(foto('./dades/relleu/' + (f > 1 ? 'n' + f : 'r') + '_' + k + '.webp').then(function (im) {
        var cv = document.createElement('canvas'), W0 = cv.width = im.naturalWidth, H0 = cv.height = im.naturalHeight, x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
        var d = x.getImageData(0, 0, W0, H0).data;
        for (var j = Math.max(0, y0 - r); j < Math.min(H0, y1 - r); j++) { for (var i = Math.max(0, x0 - c); i < Math.min(W0, x1 - c); i++) { var q = (j * W0 + i) * 4; z[(r + j - y0) * w + c + i - x0] = d[q] * 256 + d[q + 1]; } }
      }));
    });
    return Promise.all(feina).then(function () { return { z: z, w: w, h: h, x: function (lon) { return (lon - idx.oest) / pl - 0.5 - x0; }, y: function (lat) { return (idx.nord - lat) / pa - 0.5 - y0; }, mx: pl * KX * 1000, my: pa * KY * 1000 }; });
  }
  function mostra(A, fx, fy) {
    var x = fx < 0 ? 0 : fx > A.w - 1.001 ? A.w - 1.001 : fx, y = fy < 0 ? 0 : fy > A.h - 1.001 ? A.h - 1.001 : fy, i = x | 0, j = y | 0, u = x - i, v = y - j, k = j * A.w + i, z = A.z;
    return (z[k] * (1 - u) + z[k + 1] * u) * (1 - v) + (z[k + A.w] * (1 - u) + z[k + A.w + 1] * u) * v;
  }
  // Torna {cv, lloc(lat, lon)}: la terra pintada en un llenç transparent de W x alt, amb el punt més alt a dalt de tot
  function relleu(e, alt) {
    return fetch('./dades/relleu/index.json').then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); }).then(function (idx) {
      var t = tros(e, idx), n = 300, sud = 90, nord = 0, i;
      for (i = 0; i < n; i++) { var lo = t.oest + i / (n - 1) * (t.est - t.oest); sud = Math.min(sud, t.sud(lo)); nord = Math.max(nord, t.nord(lo)); }
      sud = Math.max(sud, idx.nord - idx.alt * idx.pas_lat + 0.002); nord = Math.min(nord, idx.nord - 0.002);
      var km = (t.est - t.oest) * KX, esc = W / km, exag = Math.max(1.2, Math.min(2.6, 0.9 + km / 90));   // com més lluny, més exagerat, o les muntanyes no es veurien
      var pla = (nord - sud) * KY * SINUS, sobra = 3.1 * exag * COSINUS;
      if ((pla + sobra) * esc > alt) {   // la zona és massa alta per a l'espai: més petita, amb més terreny als costats
        esc = alt / (pla + sobra); var mig = (t.oest + t.est) / 2, half = W / esc / KX / 2, o0 = idx.oest + 0.002, e0 = idx.oest + idx.ample * idx.pas_lon - 0.002;
        t.oest = Math.max(o0, Math.min(e0 - 2 * half, mig - half)); t.est = Math.min(e0, t.oest + 2 * half);
      }
      return altituds(idx, t, sud, nord, 1000 / esc).then(function (A) { return pinta(e, t, A, sud, nord, esc, exag); });
    });
  }
  var LLUM = (function () { var a = 315 * Math.PI / 180, h = 42 * Math.PI / 180; return [Math.sin(a) * Math.cos(h), Math.cos(a) * Math.cos(h), Math.sin(h)]; })();
  function pinta(e, t, A, sud, nord, esc, exag) {
    var s = esc * SS, w = W * SS, zk = exag * COSINUS * s / 1000, pn = KY * SINUS * s, H = Math.ceil((nord - sud) * pn + 3300 * zk) + 4, terra = H - 2;
    var im = new ImageData(w, H), P = im.data, l = e.limits, y1 = mercY(l[1][0]), y0 = mercY(l[0][0]), gw = e.cv.width, gh = e.cv.height;
    var G = e.cv.getContext('2d').getImageData(0, 0, gw, gh).data, pas = 0.8 / pn, primer = H, buit = new Int16Array(w).fill(H);
    for (var x = 0; x < w; x++) {
      var lon = t.oest + (x + 0.5) / w * (t.est - t.oest), ax = A.x(lon), dalt = H, fi = Math.min(nord, t.nord(lon)), nx = (lon - l[0][1]) / (l[1][1] - l[0][1]);
      for (var lat = Math.max(sud, t.sud(lon)); lat <= fi; lat += pas) {
        var ay = A.y(lat), z = mostra(A, ax, ay), sy = terra - (lat - sud) * pn - z * zk | 0;
        if (buit[x] === H) { buit[x] = dalt = sy + 1; }
        if (sy >= dalt) { continue; }
        var gx = (mostra(A, ax + 1, ay) - mostra(A, ax - 1, ay)) / (2 * A.mx) * exag * 0.8, gn = (mostra(A, ax, ay - 1) - mostra(A, ax, ay + 1)) / (2 * A.my) * exag * 0.8;
        var llum = (-gx * LLUM[0] - gn * LLUM[1] + LLUM[2]) / Math.sqrt(gx * gx + gn * gn + 1); if (llum < 0) { llum = 0; }
        var ny = (y1 - mercY(lat)) / (y1 - y0), mx = nx * e.w | 0, my = ny * e.h | 0, ambit = nx >= 0 && ny >= 0 && nx < 1 && ny < 1 && dins(e, e.inf[my * e.w + mx] & 15);
        var r, g, b, f = 0.42 + 0.86 * llum;
        if (ambit) { var c = Math.max(0, Math.min(1, (z - 700) / 2000)); r = 92 + 44 * c; g = 84 + 38 * c; b = 66 + 44 * c; } else { r = 172; g = 183; b = 196; f = 0.62 + 0.5 * llum; }   // fora de les zones, gris: allà no es calcula res
        r *= f; g *= f; b *= f;
        if (ambit) {   // gruix: mitjana dels quatre píxels veïns del mapa, perquè de prop no surtin quadradets
          var qx = nx * gw - 0.5, qy = ny * gh - 0.5, ix = Math.max(0, Math.min(gw - 2, qx | 0)), iy = Math.max(0, Math.min(gh - 2, qy | 0)), u = qx - ix, v = qy - iy, sa = 0, sr = 0, sg = 0, sb = 0;
          for (var k = 0; k < 4; k++) { var o = ((iy + (k >> 1)) * gw + ix + (k & 1)) * 4, pes = (k & 1 ? u : 1 - u) * (k >> 1 ? v : 1 - v) * G[o + 3] / 255; sa += pes; sr += pes * G[o]; sg += pes * G[o + 1]; sb += pes * G[o + 2]; }
          if (sa > 0) { var fn = 0.7 + 0.42 * llum; r = r * (1 - sa) + sr * fn; g = g * (1 - sa) + sg * fn; b = b * (1 - sa) + sb * fn; }
        }
        for (var q = sy < 0 ? 0 : sy; q < dalt; q++) { var j = (q * w + x) * 4; P[j] = r; P[j + 1] = g; P[j + 2] = b; P[j + 3] = 255; }
        dalt = sy;
      }
      primer = Math.min(primer, dalt);
      for (var y = buit[x]; y < H; y++) { var m = (y * w + x) * 4; P[m] = P[m + 1] = P[m + 2] = P[m + 3] = 255; }   // la base blanca puja fins al tall de sud
    }
    primer = Math.max(0, primer);
    var gran = document.createElement('canvas'), cv = document.createElement('canvas'); gran.width = w; gran.height = H - primer; gran.getContext('2d').putImageData(im, 0, -primer);
    cv.width = W; cv.height = Math.ceil(gran.height / SS); var cx = cv.getContext('2d'); cx.imageSmoothingQuality = 'high'; cx.drawImage(gran, 0, 0, W, gran.height / SS);
    return { cv: cv, lloc: function (la, lo) { return [(lo - t.oest) / (t.est - t.oest) * W, (terra - (la - sud) * pn - mostra(A, A.x(lo), A.y(la)) * zk - primer) / SS]; } };
  }

  // =================== IMATGE ===================
  var ALT_CM = 0.6;   // píxels de perxa per centímetre de neu
  function perxa(x, X, Y, v, etiqueta, punt) {   // com les de l'Instagram: una franja cada 10 cm. El canvi en 24 h no és cap gruix: només un punt
    var k = ALT_CM, n = Math.max(1, Math.round(Math.abs(v) / 10)), h = Math.max(1, Math.abs(v)) * k + 12, i;
    if (punt) { h = 12; x.beginPath(); x.arc(X, Y, 8, 0, 7); x.fillStyle = '#fff'; x.fill(); x.beginPath(); x.arc(X, Y, 5, 0, 7); x.fillStyle = TINTA; x.fill(); } else {
      x.fillStyle = '#fff'; x.fillRect(X - 5.5, Y - h - 1.5, 11, h + 1.5);
      for (i = 0; i <= n; i++) { var a = i * 10 * k, b = Math.min(h, a + 10 * k); if (a < h) { x.fillStyle = i % 2 ? TINTA : VERMELL; x.fillRect(X - 4, Y - b, 8, b - a); } }
    }
    x.font = tl(34, 800); x.textAlign = 'center'; x.lineJoin = 'round'; x.lineWidth = 7; x.strokeStyle = '#fff'; x.strokeText(etiqueta, X, Y - h - 9); x.fillStyle = TINTA; x.fillText(etiqueta, X, Y - h - 9); x.textAlign = 'left';
  }
  function dibuixa(e, story) {
    var H = story ? 1920 : 1350, c = document.createElement('canvas'), x = c.getContext('2d'), Y = story ? 230 : 0;
    c.width = W; c.height = H; x.textBaseline = 'alphabetic';
    x.fillStyle = CEL; x.fillRect(0, 0, W, H);
    // Cel: tot el text gran
    var nom = e.nom || (e.andorra ? T.totA : T.tot), d = new Date(e.t), gran = text(e, e.mitjana, true), mida;
    var dia = d.toLocaleDateString(T.loc, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Madrid' });
    var quan = T[e.passat ? 'passat' : 'ara'].replace('{0}', dia).replace('{1}', d.toLocaleTimeString(T.loc, { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' }));
    x.fillStyle = SUAU; x.font = tl(40, 700); x.fillText(T.web, M, Y + 92);
    x.fillStyle = TINTA; encaixa(x, nom, 78, 750, W - 2 * M); x.fillText(nom, M, Y + 182);
    // La xifra i, al costat, què és
    var que = T['g' + e.mode[0].toUpperCase() + e.mode.slice(1)], y = Y + 366;
    encaixa(x, gran, 214, 780, 500); x.fillText(gran, M - 5, y); var xq = M + x.measureText(gran).width + 26;
    mida = Math.min.apply(null, que.map(function (t) { return encaixa(x, t, 56, 700, W - M - xq); })); x.font = tl(mida, 700);
    x.fillText(que[0], xq, y - mida * 1.02); x.fillText(que[1], xq, y);
    var que2 = (e.mode !== 'total' ? T.mAlt : e.retallat ? T[e.passat ? 'mTotalP' : 'mTotal'] : T.mTot) + ' ' + quan;
    mida = 30; do { x.font = tc(mida); } while (x.measureText(que2).width > W - 2 * M && (mida -= 1) > 20);
    y += 56; x.fillStyle = SUAU; x.fillText(que2, M, y);

    // Base: escala, zones i nota, de baix a dalt
    var peu = H - (story ? 250 : 48), i;
    x.font = tc(23); var nota = linies(x, T[e.mode === 'total' ? 'nota' : e.mode === 'nova' ? 'notaNova' : 'nota24'].replace('{0}', e.error) + ' ' + T[e.mode === 'canvi' ? 'punts' : 'perxes'] + ' ' + T.fonts, W - 2 * M);
    x.font = tc(18); var fonts = linies(x, window.credit.text('xema smn mf s2 dem'), W - 2 * M), yFonts = peu - 52 - (fonts.length - 1) * 24;
    var yNota = yFonts - 34 - (nota.length - 1) * 31, files = Math.ceil(e.zones.length / 2), yZones = yNota - 52 - files * 54, yEscala = yZones - 74;
    return relleu(e, yEscala - 26 - (y + 30)).then(function (R) {
      var dalt = Math.round(yEscala - 26 - R.cv.height);
      x.fillStyle = '#fff'; x.fillRect(0, dalt + R.cv.height - 2, W, H);
      x.drawImage(R.cv, 0, dalt);
      var posats = [];
      e.est.slice().sort(function (a, b) { return Math.abs(b.v) - Math.abs(a.v); }).forEach(function (s) {
        var p = R.lloc(s.lat, s.lon), X = p[0], y2 = dalt + p[1];
        if (posats.length >= 6 || !s.v || y2 - (e.mode === 'canvi' ? 0 : Math.abs(s.v) * ALT_CM) - 56 < y || X < 48 || X > W - 48 || (e.zona && !s.dins) || posats.some(function (q) { return Math.abs(q[0] - X) < 84 && Math.abs(q[1] - y2) < 130; })) { return; }
        posats.push([X, y2, s]);
      });
      posats.sort(function (a, b) { return a[1] - b[1]; }).forEach(function (p) { perxa(x, p[0], p[1], p[2].v, e.mode === 'canvi' ? signe(p[2].v) : String(p[2].v), e.mode === 'canvi'); });

      var n = e.classes.length, aw = (W - 2 * M - 56) / n;
      e.classes.forEach(function (k, j) { x.fillStyle = k[1]; x.fillRect(M + j * aw, yEscala, aw + 1, 20); x.fillStyle = GRIS; x.font = tl(28, 650); x.fillText(k[0], M + j * aw, yEscala + 50); });
      x.fillText(T.cm, W - M - 40, yEscala + 50);
      var cw = (W - 2 * M - 50) / 2;
      e.zones.forEach(function (z, j) {
        var X = M + (j / files | 0) * (cw + 50), yy = yZones + (j % files + 1) * 54, t = text(e, z.v) + (z.v == null ? '' : '\u00a0' + T.cm), sel = z.nom && z.nom === e.nom, an;
        x.fillStyle = TINTA; x.font = tl(36, sel ? 800 : 750); an = x.measureText(t).width; x.fillText(t, X + cw - an, yy);
        encaixa(x, z.andorra ? T.and : z.nom, 34, sel ? 800 : 600, cw - an - 16); x.fillText(z.andorra ? T.and : z.nom, X, yy);
        x.fillStyle = sel ? TINTA : '#d5e0ee'; x.fillRect(X, yy + 11, cw, sel ? 3 : 2);
      });
      x.fillStyle = GRIS; x.font = tc(23); nota.forEach(function (t, k) { x.fillText(t, M, yNota + k * 31); });
      x.font = tc(18); fonts.forEach(function (t, k) { x.fillText(t, M, yFonts + k * 24); });
      x.fillStyle = TINTA; x.font = tl(40, 750); x.fillText('laneuenxifres.cat', M, peu);
      return c;
    });
  }

  // La lletra dels títols es baixa aquí perquè la imatge no depengui del full d'estil; si no arriba, amb la del sistema
  var lletra = null;
  function carregaLletra() {
    if (!window.FontFace || !document.fonts) { return Promise.resolve(); }
    lletra = lletra || new FontFace('Neu Xifres Imatge', 'url("./vendor/lletra/sofia-sans-sc.woff2")', { weight: '500 800' }).load().then(function (f) { document.fonts.add(f); }, function () { lletra = null; });
    return lletra;
  }
  function obre(e, story) {
    var url = location.href.split('#')[0] + '#gruix' + (e.passat ? '=' + e.passat : '');
    window.TargetaNeu.obre({ nom: T[e.mode], titol: T.titol, story: story, url: url, text: T[e.mode] + (e.nom ? ' · ' + e.nom : ''),
      fitxer: 'gruix-' + e.mode + '-' + (e.passat || new Date(e.t).toISOString().slice(0, 10)) + (story ? '-story' : '') + '.jpg',
      altre: { text: story ? T.img : T.story, fes: function () { obre(e, !story); } },
      fes: function () { return carregaLletra().then(function () { return dibuixa(e, story); });
      } });
  }
  window.GruixImatge = { obre: obre };
})();
