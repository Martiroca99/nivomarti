// Imatge per compartir del mapa «Gruix de neu» (botó «Comparteix» de la llegenda, gruix.js): 1080 x 1350, o 1080 x 1920 per a una story.
// Dibuixa exactament el que es veu al mapa (mateix llenç, mateixes lectures, mateixa zona) i la finestra és la de targeta.js.
// Fons: dades/timelapse/fons_hd.jpg (Sentinel-2 a l'estiu, del nostre servidor). Res d'Earth Engine.
(function () {
  'use strict';
  var lang = (document.documentElement.lang || 'ca').slice(0, 2);
  var T = {
    ca: { web: 'La neu en xifres', total: 'Gruix de neu estimat', nova: 'Neu nova en 24\u00a0h, estimada', canvi: 'Canvi de gruix en 24\u00a0h, estimat', ara: '{0}, lectures de les {1}', passat: '{0}, gruix del migdia',
      mTotal: 'de mitjana on el satèl·lit veu neu', mTotalP: 'de mitjana on el satèl·lit veia neu', mAlt: 'de mitjana per sobre de 2.000\u00a0m', mTot: 'de mitjana per sobre de 1.000\u00a0m', menys: 'menys de {0}\u00a0cm', and: 'Andorra', tot: 'Pirineu català', totA: 'Andorra',
      zones: 'Mitjana de cada zona, en cm', nota: 'Estimació a partir de les estacions, no una mesura. Error mitjà en un punt: uns {0}\u00a0cm.', nota24: 'Estimació a partir de les estacions, no una mesura. Error mitjà en un punt amb 5\u00a0cm o més: uns {0}\u00a0cm.',
      fonts: 'Dades: Meteocat, SMN d\'Andorra, Météo-France i Sentinel-2 (Copernicus)', titol: 'Mapa per compartir', story: 'Format story', img: 'Format imatge', loc: 'ca-ES' },
    es: { web: 'La nieve en cifras', total: 'Espesor de nieve estimado', nova: 'Nieve nueva en 24\u00a0h, estimada', canvi: 'Cambio de espesor en 24\u00a0h, estimado', ara: '{0}, lecturas de las {1}', passat: '{0}, espesor del mediodía',
      mTotal: 'de media donde el satélite ve nieve', mTotalP: 'de media donde el satélite veía nieve', mAlt: 'de media por encima de 2.000\u00a0m', mTot: 'de media por encima de 1.000\u00a0m', menys: 'menos de {0}\u00a0cm', and: 'Andorra', tot: 'Pirineo catalán', totA: 'Andorra',
      zones: 'Media de cada zona, en cm', nota: 'Estimación a partir de las estaciones, no una medida. Error medio en un punto: unos {0}\u00a0cm.', nota24: 'Estimación a partir de las estaciones, no una medida. Error medio en un punto con 5\u00a0cm o más: unos {0}\u00a0cm.',
      fonts: 'Datos: Meteocat, SMN de Andorra, Météo-France y Sentinel-2 (Copernicus)', titol: 'Mapa para compartir', story: 'Formato story', img: 'Formato imagen', loc: 'es-ES' },
    en: { web: 'Snow in Numbers', total: 'Estimated snow depth', nova: 'Estimated new snow in 24\u00a0h', canvi: 'Estimated depth change in 24\u00a0h', ara: '{0}, readings from {1}', passat: '{0}, midday depth',
      mTotal: 'on average where the satellite sees snow', mTotalP: 'on average where the satellite saw snow', mAlt: 'on average above 2,000\u00a0m', mTot: 'on average above 1,000\u00a0m', menys: 'less than {0}\u00a0cm', and: 'Andorra', tot: 'Catalan Pyrenees', totA: 'Andorra',
      zones: 'Average of each zone, in cm', nota: 'An estimate from the stations, not a measurement. Average error at one point: about {0}\u00a0cm.', nota24: 'An estimate from the stations, not a measurement. Average error at one point with 5\u00a0cm or more: about {0}\u00a0cm.',
      fonts: 'Data: Meteocat, SMN Andorra, Météo-France and Sentinel-2 (Copernicus)', titol: 'Map to share', story: 'Story format', img: 'Image format', loc: 'en-GB' }
  }[lang];
  var FONT = 'Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', W = 1080, M = 64;

  function mercY(lat) { return Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)); }
  function foto(u) { return new Promise(function (ok, ko) { var im = new Image(); im.onload = function () { ok(im); }; im.onerror = ko; im.src = u; }); }
  function cap(x, t, mida, pes, ample) { do { x.font = pes + ' ' + mida + 'px ' + FONT; } while (x.measureText(t).width > ample && (mida -= 1) > 14); return mida; }
  function linies(x, t, ample) {
    var out = [], l = '';
    t.split(' ').forEach(function (p) { var n = l ? l + ' ' + p : p; if (l && x.measureText(n).width > ample) { out.push(l); l = p; } else { l = n; } });
    return out.concat(l);
  }
  function rodo(x, X, Y, w, h, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); }
  function signe(v) { return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v); }

  // e: Gruix.estat()
  function text(e, v, llarg) {
    if (v == null) { return '–'; }
    if (e.mode === 'canvi') { return signe(Math.round(v)) + (llarg ? ' cm' : ''); }
    if (e.mode === 'nova') { return Math.round(v) + (llarg ? ' cm' : ''); }
    return v < 10 ? (llarg ? T.menys.replace('{0}', 10) : '<10') : (llarg ? '≈ ' : '') + Math.round(v / 5) * 5 + (llarg ? ' cm' : '');
  }
  // El tros de mapa que es veu: tot, o la zona triada amb una mica de marge, amb la proporció del requadre
  function finestra(e, w, h) {
    var l = e.limits, X = function (lon) { return (lon - l[0][1]) / (l[1][1] - l[0][1]); }, y1 = mercY(l[1][0]), y0 = mercY(l[0][0]), Y = function (lat) { return (y1 - mercY(lat)) / (y1 - y0); };
    var prop = (l[1][1] - l[0][1]) * Math.PI / 180 / (y1 - y0), q = e.quadre || [0, 0, 1, 1];   // en fraccions del mapa
    var cx = (q[0] + q[2]) / 2, cy = (q[1] + q[3]) / 2, aw = (q[2] - q[0]) * 1.06, ah = (q[3] - q[1]) * 1.06, r = w / h / prop;   // aw / ah en fraccions = r
    if (!e.quadre) { aw = 1; ah = 1; }
    if (aw / ah > r) { ah = aw / r; } else { aw = ah * r; }
    return { x: cx - aw / 2, y: cy - ah / 2, w: aw, h: ah, X: X, Y: Y };
  }
  function dibuixa(e, fons, story) {
    var H = story ? 1920 : 1350, c = document.createElement('canvas'), x = c.getContext('2d'), dalt = story ? 210 : 0, i;
    c.width = W; c.height = H;
    var g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0a1c38'); g.addColorStop(1, '#0c2445'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.textBaseline = 'alphabetic';
    x.fillStyle = '#9cc8ff'; x.font = '700 27px ' + FONT; x.fillText(T.web, M, dalt + 74);
    x.fillStyle = '#fff'; cap(x, T[e.mode], 60, '800', W - 2 * M); x.fillText(T[e.mode], M, dalt + 144);
    var d = new Date(e.t), dia = d.toLocaleDateString(T.loc, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Madrid' });
    var quan = T[e.passat ? 'passat' : 'ara'].replace('{0}', dia).replace('{1}', d.toLocaleTimeString(T.loc, { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' }));
    x.fillStyle = 'rgba(222,235,252,.92)'; cap(x, quan, 31, '500', W - 2 * M); x.fillText(quan, M, dalt + 192);

    // Mapa
    var my = dalt + 226, mh = story ? 620 : 585, f = finestra(e, W, mh);
    x.save(); x.beginPath(); x.rect(0, my, W, mh); x.clip(); x.fillStyle = '#12233a'; x.fillRect(0, my, W, mh);
    x.imageSmoothingQuality = 'high';
    var px = -f.x / f.w * W, py = my - f.y / f.h * mh, pw = W / f.w, ph = mh / f.h;
    if (fons) { x.drawImage(fons, px, py, pw, ph); }
    x.globalAlpha = 0.92; x.drawImage(e.cv, px, py, pw, ph); x.globalAlpha = 1;
    // Lectures: primer les de més gruix; les que s'hi encavalcarien no hi surten
    var posats = [], R = 25;
    e.est.slice().sort(function (a, b) { return Math.abs(b.v) - Math.abs(a.v); }).forEach(function (s) {
      var X = px + f.X(s.lon) * pw, Y = py + f.Y(s.lat) * ph;
      if (X < R || X > W - R || Y < my + R || Y > my + mh - R || posats.some(function (p) { return Math.hypot(p[0] - X, p[1] - Y) < 2 * R + 4; })) { return; }
      posats.push([X, Y]);
      x.beginPath(); x.arc(X, Y, R - 2, 0, 7); x.fillStyle = s.v < 0 ? '#9a3412' : '#0b2a66'; x.fill(); x.lineWidth = 3; x.strokeStyle = '#fff'; x.stroke();
      var t = e.mode === 'canvi' ? signe(s.v) : String(s.v); x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = '700 ' + (t.length > 2 ? 19 : 23) + 'px ' + FONT; x.fillText(t, X, Y + 8); x.textAlign = 'left';
    });
    x.restore();

    // Escala
    var y = my + mh + 34, n = e.classes.length, aw = (W - 2 * M - 60) / n;
    e.classes.forEach(function (k, j) {
      x.fillStyle = k[1]; x.fillRect(M + j * aw, y, aw + 1, 18);
      x.fillStyle = 'rgba(222,235,252,.92)'; x.font = '600 22px ' + FONT; x.fillText(k[0], M + j * aw, y + 46);
    });
    x.fillText('cm', W - M - 44, y + 46);

    // Mitjana i zones
    y += 96;
    var gran = text(e, e.mitjana, true), sota = e.mode !== 'total' ? T.mAlt : e.retallat ? T[e.passat ? 'mTotalP' : 'mTotal'] : T.mTot;
    x.fillStyle = '#fff'; var mg = cap(x, gran, 82, '800', 420); x.fillText(gran, M, y + 66);
    x.fillStyle = 'rgba(222,235,252,.95)'; x.font = '700 29px ' + FONT;
    var yl = y + 112; linies(x, e.nom || (e.andorra ? T.totA : T.tot), 400).slice(0, 2).forEach(function (t) { x.fillText(t, M, yl); yl += 36; });
    x.fillStyle = 'rgba(222,235,252,.8)'; x.font = '500 25px ' + FONT; linies(x, sota, 400).forEach(function (t) { x.fillText(t, M, yl); yl += 32; });
    var zx = M + 450, zw = W - M - zx, pas = story ? 42 : 31, zy = y + 14;
    x.font = '600 22px ' + FONT; x.fillStyle = 'rgba(222,235,252,.75)'; x.fillText(T.zones, zx, zy); zy += pas + 4;
    e.zones.forEach(function (z) {
      var t = text(e, z.v), sel = z.nom === e.nom, nom = z.andorra ? T.and : z.nom;
      x.fillStyle = sel ? '#fff' : 'rgba(222,235,252,.92)'; cap(x, nom, story ? 27 : 24, sel ? '800' : '500', zw - 90); x.fillText(nom, zx, zy);
      x.font = '800 ' + (story ? 28 : 25) + 'px ' + FONT; x.fillStyle = '#fff'; x.textAlign = 'right'; x.fillText(t, W - M, zy); x.textAlign = 'left'; zy += pas;
    });

    // Peu
    var base = H - (story ? 230 : 40);
    x.fillStyle = '#fff'; x.font = '800 30px ' + FONT; x.fillText('laneuenxifres.cat', M, base);
    x.fillStyle = 'rgba(222,235,252,.72)'; x.font = '400 20px ' + FONT;
    var peu = linies(x, T[e.mode === 'total' ? 'nota' : 'nota24'].replace('{0}', e.error), W - 2 * M).concat(T.fonts);
    peu.forEach(function (t, k) { x.fillText(t, M, base - 44 - (peu.length - 1 - k) * 26); });
    return c;
  }

  function obre(e, story) {
    var url = location.href.split('#')[0] + '#gruix' + (e.passat ? '=' + e.passat : '');
    window.TargetaNeu.obre({ nom: T[e.mode], titol: T.titol, story: story, url: url, text: T[e.mode] + (e.nom ? ' · ' + e.nom : ''),
      fitxer: 'gruix-' + e.mode + '-' + (e.passat || new Date(e.t).toISOString().slice(0, 10)) + (story ? '-story' : '') + '.jpg',
      altre: { text: story ? T.img : T.story, fes: function () { obre(e, !story); } },
      fes: function () {
        return Promise.all([foto((e.andorra ? 'andorra/' : './') + 'dades/timelapse/fons_hd.jpg').catch(function () { return null; }), document.fonts ? document.fonts.ready : null])
          .then(function (r) { return dibuixa(e, r[0], story); });
      } });
  }
  window.GruixImatge = { obre: obre };
})();
