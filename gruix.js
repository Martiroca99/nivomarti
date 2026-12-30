// Gruix de neu estimat al mapa de la portada i de la pàgina d'Andorra (botó «Gruix de neu», es baixa en tocar-lo).
// Tot al navegador, sense Earth Engine:
//   dades/gruix_v6.json                 càlcul del gruix total (versió 6): paràmetres, estacions i error (qualitat/gruix/v6/)
//   dades/gruix_model.json              càlcul de les 24 h: paràmetres i estacions que no hi entren (qualitat/gruix/calibra_gruix.py)
//   dades/gruix_canvi.json              marge i llindar del canvi en 24 h i en 7 dies i de la neu nova (qualitat/gruix/valida_canvi.js)
//   dades/gruix/relleu_*.webp           altitud, índex d'orientació i zona de cada punt (també de calibra_gruix.py)
//   dades/gruix/patro_*.webp            on s'acumula més o menys neu segons Sentinel-2 i forma del relleu (qualitat/gruix/v6/mapa_web.py)
//   capes de neu dels mapes             on hi havia neu a l'última imatge Sentinel-2 (Pirineu català i Andorra, i les zones de l'est quan en tenen una de més nova: cadascuna amb la seva data)
//   dades/gruix/fiable.webp             on el gruix s'ha pogut comprovar i on no (qualitat/gruix/fiabilitat_mapa.py)
//   gruix-evolucio.js                   el resum per zona i altitud i, a cada punt, l'evolució del gruix i els altres hiverns
//   dades/gruix/encert/AAAA.json        cada dia, què es calculava a cada estació sense la seva lectura i què hi ha mesurat (scripts/gruix_encert.py)
//   estacions XEMA, d'Andorra i Météo-France   les mateixes lectures que els punts del mapa (xema-mapa.js); les franceses, un cop al dia
// Gruix total: mitjana de dos càlculs amb l'arrel del gruix de les estacions. «Cinc» és un krigatge amb deriva externa (altitud fins a 2.200 m
// i latitud); «après», un procés gaussià amb més trets del lloc i també amb les estacions franceses. Tots dos hi sumen el patró del satèl·lit,
// que pesa més com més avançat és l'hivern i, als vessants, encara més. És el mateix càlcul que qualitat/gruix/v6/gruix_v6.py, provat en sis hiverns.
// On l'última imatge (20 dies o menys) no veia neu, no pot haver-hi gaire més del que han guanyat les estacions des d'aquell dia.
// Per sota de 5 cm no es dona cap gruix.
// Neu nova i canvi en 24 h: un krigatge sense arrel ni orientació (qualitat/gruix/calibra_24h.py; paràmetres a «dia»).
// Un dia passat: el mateix càlcul amb el gruix de cada estació aquell dia (dades/gruix/dies/, scripts/gruix_dies.py), retallat amb el
// mapa setmanal del satèl·lit (dades/timelapse/, imatges dels 14 dies anteriors a la seva data).
// El nucli (Gruix.nucli) no toca la pàgina: .github/scripts/prova_gruix.js comprova que dona el mateix que els programes de Python.
// Els camins comencen per «./dades» o «andorra/dades» perquè la pàgina d'Andorra desvia els que comencen per «dades/».
(function (arrel) {
  'use strict';
  function dEl(a, d) { return window.elDia ? window.elDia(a, d) : a + ' ' + d; }      // «l'11 de gener», no «el 11» (comu.js)
  var KM = 111.32, COS = Math.cos(42.5 * Math.PI / 180);

  // =================== NUCLI ===================
  function resol(A, y) {   // eliminació de Gauss amb pivot; A i y es fan malbé
    var n = y.length, i, j, k;
    for (i = 0; i < n; i++) {
      var p = i;
      for (j = i + 1; j < n; j++) { if (Math.abs(A[j][i]) > Math.abs(A[p][i])) { p = j; } }
      if (Math.abs(A[p][i]) < 1e-12) { return null; }
      var t = A[i]; A[i] = A[p]; A[p] = t; t = y[i]; y[i] = y[p]; y[p] = t;
      for (j = i + 1; j < n; j++) {
        var f = A[j][i] / A[i][i];
        if (f) { for (k = i; k < n; k++) { A[j][k] -= f * A[i][k]; } y[j] -= f * y[i]; }
      }
    }
    for (i = n - 1; i >= 0; i--) { for (k = i + 1; k < n; k++) { y[i] -= A[i][k] * y[k]; } y[i] /= A[i][i]; }
    return y;
  }
  // est: [{codi, alt, lat, lon, v (cm)}]. Torna null si no n'hi ha prou
  function ajusta(M, est, minim) {
    var e = est.filter(function (x) { return M.vent.indexOf(x.codi) < 0 && x.alt >= M.z_min && isFinite(x.v); }), n = e.length;
    if (n < (minim || M.min_estacions)) { return null; }
    var P = e.map(function (x) { return { x: x.lon * KM * COS, y: x.lat * KM, d: Math.min(x.alt, M.cap_m) / 1000, l: x.lat - M.lat_0 }; });
    var A = [], y = [], i, j;
    for (i = 0; i < n; i++) {
      A.push([]);
      for (j = 0; j < n; j++) { A[i].push(Math.exp(-Math.hypot(P[i].x - P[j].x, P[i].y - P[j].y) / M.abast_km) + (i === j ? M.pepita : 0)); }
      A[i].push(1, P[i].d, P[i].l);
      y.push(e[i].v);
    }
    [function () { return 1; }, function (p) { return p.d; }, function (p) { return p.l; }].forEach(function (g) { A.push(P.map(g).concat(0, 0, 0)); y.push(0); });
    var s = resol(A, y);
    return s && { M: M, P: P, w: s.slice(0, n), a: s[n], b: s[n + 1], c: s[n + 2], n: n };
  }
  function regional(aj, lat, lon) {   // a + c·latitud + S(x, y)
    var x = lon * KM * COS, y = lat * KM, s = aj.a + aj.c * (lat - aj.M.lat_0);
    for (var i = 0; i < aj.P.length; i++) { s += aj.w[i] * Math.exp(-Math.hypot(aj.P[i].x - x, aj.P[i].y - y) / aj.M.abast_km); }
    return s;
  }
  // Entre quins canvis cauen 8 de cada 10 mesures quan el càlcul dona v cm: una recta per costat, que creix amb v, i v sempre hi queda dins.
  // m: «marge» de dades/gruix_canvi.json (qualitat/gruix/valida_canvi.js)
  function margeCanvi(m, v) { var q = v < 0 ? m.baixa : m.puja; return { p10: q.p10[0] + q.p10[1] * v, p90: q.p90[0] + q.p90[1] * v }; }
  // Canvi que s'escriu d'un lloc, igual a les fitxes («canvis») i a la crònica (scripts/gruix_cims.js). v: canvi calculat, en cm; c: dades/gruix_canvi.json,
  // «dia» o «set». No pot haver pujat més que el gruix d'ara (g1) ni baixat més que el que hi havia (g0; null si no se sap).
  // Torna {v (de 5 en 5, o null si no arriba al llindar), llindar, p10, p90}
  function xifraCanvi(c, v, g1, g0) {
    v = Math.min(g1, v); if (g0 != null) { v = Math.max(-g0, v); }
    var m = margeCanvi(c.marge, v);
    return { v: Math.abs(v) < c.llindar ? null : rodo5(v), llindar: c.llindar, p10: fora5(m.p10, 'floor'), p90: fora5(m.p90, 'ceil') };
  }
  // Paràmetres de les 24 h: sense arrel ni orientació, i sense les estacions irregulars
  function model24(M) {
    return { vent: M.vent.concat(M.dia.irregulars), z_min: M.z_min, min_estacions: M.dia.min_estacions, cap_m: M.cap_m, abast_km: M.abast_km, pepita: M.pepita, lat_0: M.lat_0 };
  }
  function canvi(aj, lat, lon, alt) { return regional(aj, lat, lon) + aj.b * Math.min(alt, aj.M.cap_m) / 1000; }

  // --- Gruix total (versió 6). V: dades/gruix_v6.json. Les mateixes constants de quilòmetres per grau que gruix_v6.py ---
  var KX = 82.1, KY = 111.3;
  function interpola(x, X, Y) {
    if (x <= X[0]) { return Y[0]; }
    for (var i = 1; i < X.length; i++) { if (x <= X[i]) { return Y[i - 1] + (Y[i] - Y[i - 1]) * (x - X[i - 1]) / (X[i] - X[i - 1]); } }
    return Y[Y.length - 1];
  }
  // Dies des de l'1 de desembre. Al novembre i al maig, el primer i l'últim dia amb què s'ha ajustat el model (de desembre a abril)
  function epoca(d) {
    var y = Number(d.slice(0, 4)) - (Number(d.slice(5, 7)) < 9 ? 1 : 0);
    return Math.max(0, Math.min(151, Math.round((Date.parse(d.slice(0, 10)) - Date.parse(y + '-12-01')) / 864e5)));
  }
  // Trets d'un lloc per al càlcul «après». z en metres; p: patró, o null; t: relleu a 250 m, 1 km i 4 km, en desviacions típiques
  function trets(V, z, lat, nord, p, t) {
    var a = V.apres;
    return [a.z * (Math.min(z / 1000 + (p == null ? a.salt * nord : 0), a.cap) - 2), a.lat * (lat - 42.5), p == null ? 0 : a.pat * (p - 1), a.tpi * t[0], a.tpi * t[1], a.tpi * t[2]];
  }
  // Sensors que en aquests mesos mesuren l'herba que creix, no la neu: als dies passats ja no hi són (HERBA, scripts/gruix_sensors.py)
  var HERBA = { CG: [5], DP: [5], YN: [5], 99130026: [5] };
  function esHerba(codi, dia) { return (HERBA[codi] || []).indexOf(Number(dia.slice(5, 7))) >= 0; }
  function rampa(pend) { return Math.max(0, Math.min(1, (pend - 10) / 15)); }
  function donants(V, val, sense, mena) {
    return Object.keys(val).filter(function (c) {
      var e = V.est[c];
      return e && val[c] != null && isFinite(val[c]) && !e.vent && !(sense && sense(c, e)) && (mena === 'cinc' ? !e.fr : e.z >= V.apres.z_min);
    });
  }
  // val: {codi: cm}. pes: funció(estació) amb el pes del patró, o null si es calcula el que s'ha guanyat des d'una data
  function cinc(V, val, sense, pes) {
    var D = donants(V, val, sense, 'cinc'), n = D.length, q = V.v5; if (n < q.min_est) { return null; }
    var e = D.map(function (c) { return V.est[c]; }), y = D.map(function (c) { return Math.sqrt(Math.max(0, val[c])); });
    var niv = y.reduce(function (a, b) { return a + b; }, 0) / n;
    var F = e.map(function (x) { return [1, Math.min(x.z, q.cap) / 1000, x.lat - 42.5]; });
    var A = e.map(function (a, i) { return e.map(function (b, j) { return Math.exp(-Math.hypot((a.lon - b.lon) * KX, (a.lat - b.lat) * KY) / q.abast_km) + (i === j ? q.pepita : 0); }).concat(F[i]); });
    for (var k = 0; k < 3; k++) { A.push(F.map(function (f) { return f[k]; }).concat(0, 0, 0)); }
    var s = resol(A, y.map(function (v, i) { return pes ? v - niv * pes * ((e[i].p == null ? 1 : e[i].p) - 1) : v; }).concat(0, 0, 0));
    return s && { e: e, w: s.slice(0, n), a: s[n], b: s[n + 1], c: s[n + 2], niv: niv, abast: q.abast_km, cap: q.cap };
  }
  function km(e, lat, lon) { var x = (e.lon - lon) * KX, y = (e.lat - lat) * KY; return Math.sqrt(x * x + y * y); }   // Math.hypot és unes quantes vegades més lent
  function lloc5(f, lat, lon) {
    var s = f.a + f.c * (lat - 42.5);
    for (var i = 0; i < f.e.length; i++) { s += f.w[i] * Math.exp(-km(f.e[i], lat, lon) / f.abast); }
    return s;
  }
  function apres(V, val, sense, pes) {
    var D = donants(V, val, sense, 'apres'), n = D.length, q = V.apres; if (n < q.min_est) { return null; }
    var e = D.map(function (c) { return V.est[c]; }), y = D.map(function (c) { return Math.sqrt(Math.max(0, val[c])); });
    var T = e.map(function (x) { return trets(V, x.z, x.lat, x.nord, x.p, x.t.map(function (t, i) { return t / q.tpi_sd[i]; })); });
    var alts = y.filter(function (v, i) { return e[i].z >= q.z_nivell; }), de = alts.length ? alts : y, niv = de.reduce(function (a, b) { return a + b; }, 0) / de.length;
    var A = e.map(function (a, i) { return e.map(function (b, j) {
      var s = 1000 + (i === j ? q.nug * q.nug : 0) + q.s * q.s * Math.exp(-Math.hypot((a.lon - b.lon) * KX, (a.lat - b.lat) * KY) / q.r - Math.abs(a.z - b.z) / 1000 / q.sz);
      for (var k = 0; k < 6; k++) { s += T[i][k] * T[j][k]; }
      return s;
    }); });
    var al = resol(A, y.map(function (v, i) { return pes && e[i].p != null ? v - niv * pes(rampa(e[i].pend)) * (e[i].p - 1) : v; }));
    if (!al) { return null; }
    var beta = [0, 0, 0, 0, 0, 0], s0 = 0;
    al.forEach(function (v, i) { s0 += 1000 * v; for (var k = 0; k < 6; k++) { beta[k] += v * T[i][k]; } });
    return { e: e, al: al, beta: beta, s0: s0, niv: niv, r: q.r, sz: q.sz * 1000, s2: q.s * q.s };
  }
  function llocA(f, lat, lon, z) {   // la part que depèn de la distància i del desnivell amb les estacions
    var s = f.s0;
    for (var i = 0; i < f.e.length; i++) { s += f.s2 * f.al[i] * Math.exp(-km(f.e[i], lat, lon) / f.r - Math.abs(f.e[i].z - z) / f.sz); }
    return s;
  }
  function escalar(a, b) { var s = 0; for (var k = 0; k < 6; k++) { s += a[k] * b[k]; } return s; }
  // Càlcul d'un dia. lect: {codi: cm}; d: AAAA-MM-DD; sense(codi, estació): les que no s'han de fer servir (proves)
  function ajusta6(V, lect, d, sense) {
    var x = epoca(d), q = V.apres, b5 = V.v5.b * x / 150, bA = Math.max(0, Math.min(1.5, q.b0 + q.b1 * x / 120));
    var v5 = Math.max(0, interpola(x, [0].concat(V.izas[0]), [0.2].concat(V.izas[1])) - b5), vA = Math.max(0, interpola(x, V.izas[0], V.izas[1]) - bA);
    function pes5(r) { return b5 + v5 * r; }       // r: de 0 (pla o poc pendent) a 1 (25 graus o més)
    function pesA(r) { return bA + vA * r; }
    var c = cinc(V, lect, sense, b5), a = apres(V, lect, sense, pesA);
    return c && a ? { V: V, c: c, a: a, pes5: pes5, pesA: pesA, n: a.e.length } : null;
  }
  // El que han guanyat les estacions des d'una data
  function guany6(V, inc, sense) { var c = cinc(V, inc, sense), a = apres(V, inc, sense); return c && a ? { c: c, a: a } : null; }
  function quadrat(x) { return x > 0 ? x * x : 0; }
  // o: {lat, lon, alt, nord, p (patró o null), r (pes del vessant), r5, t}. G: guany6, si l'última imatge no hi veia neu.
  // Torna {cinc, apres, cru (la mitjana), g (amb el tall)}
  function punt6(aj, o, G) {
    var V = aj.V, T = trets(V, o.alt, o.lat, o.nord, o.p, o.t), z = Math.min(o.alt, V.v5.cap) / 1000, p = o.p == null ? 0 : o.p - 1;
    var c = quadrat(lloc5(aj.c, o.lat, o.lon) + aj.c.b * z + aj.c.niv * aj.pes5(o.r5 == null ? o.r : o.r5) * p), a = quadrat(llocA(aj.a, o.lat, o.lon, o.alt) + escalar(aj.a.beta, T) + aj.a.niv * aj.pesA(o.r) * p);
    if (G) {
      c = Math.min(c, V.v5.k * quadrat(lloc5(G.c, o.lat, o.lon) + G.c.b * z));
      a = Math.min(a, V.apres.vista_k * quadrat(llocA(G.a, o.lat, o.lon, o.alt) + escalar(G.a.beta, T)));
    }
    var m = (c + a) / 2;
    return { cinc: c, apres: a, cru: m, g: m < V.tall_cm ? 0 : m };
  }
  // Entre quins gruixos cauen 8 de cada 10 mesures quan el mapa dona g cm
  function interval6(V, g) { var k = 0; while (k + 1 < V.classes.length && g >= V.classes[k + 1]) { k++; } return { p10: g < V.tall_cm ? 0 : V.marge[k][0], p90: Math.max(g, V.marge[k][1]) }; }
  // Un píxel de patro_*.webp (qualitat/gruix/v6/mapa_web.py)
  function llegeixPatro(R, G, B) { return { p: R ? (R - 1) / 25 : null, r: (G >> 4) / 7, t: [((G & 15) - 6) / 2, (Math.floor(B / 13) - 6) / 2, (B % 13 - 6) / 2] }; }
  // Mitjana dels punts d'un lloc (llocs.py): [altitud, índex d'orientació x 100, què hi veia la imatge (1 neu; 0 sense neu; 2 sense neu, a la imatge més nova de les zones de l'est), i el píxel de patro_2000.webp]
  function mitjanaPunts(aj, pp, lat, lon, tall) {   // tall(i): el que s'ha guanyat (guany6) si allà no hi veia neu, o null
    return pp.reduce(function (s, p, i) { var q = llegeixPatro(p[3], p[4], p[5]); return s + punt6(aj, { lat: lat, lon: lon, alt: p[0], nord: p[1] / 100, p: q.p, r: q.r, t: q.t }, tall(i)).g; }, 0) / pp.length;
  }
  function dies(a, b) { return Math.round((new Date(b) - new Date(a)) / 864e5); }
  // Gruix al migdia d'un dia passat (d), amb el retall de la imatge d'aquells dies. H: dades/gruix/dies/AAAA.json; imatges: les de dades/gruix/llocs.json.
  // Torna una funció lloc -> cm, amb lloc = {lat, lon, p, v}, o null si falten lectures. Sense v (un refugi) no es retalla: és el màxim que hi podia haver
  function gruixDia(V, H, imatges, d) {
    var k = dies(H.inici, d), val = {}, inc = {}, q = -1, aj, G, k0;
    [H.est, H.fr || {}].forEach(function (E) { Object.keys(E).forEach(function (c) { if (E[c].g[k] != null) { val[c] = E[c].g[k]; } }); });
    aj = ajusta6(V, val, d);
    if (!aj) { return null; }
    imatges.forEach(function (x, i) { if (x <= d) { q = i; } });
    if (q >= 0 && dies(imatges[q], d) > V.apres.vista_dies) { q = -1; }
    if (q >= 0) {   // el que ha pujat cada estació des del mínim que hi ha hagut a partir de 14 dies abans de la imatge
      k0 = Math.max(0, dies(H.inici, imatges[q]) - 14);
      Object.keys(val).forEach(function (c) {
        var s = (H.est[c] || H.fr[c]).g.slice(k0, k), bons = s.filter(function (v) { return v != null; });
        if (bons.length && (s[0] != null || bons.length > 0.6 * s.length)) { inc[c] = val[c] - Math.min(val[c], Math.min.apply(null, bons)); }
      });
      G = guany6(V, inc);
    }
    return function (o) { return mitjanaPunts(aj, o.p, o.lat, o.lon, function (i) { return q < 0 || !o.v || o.v[q].charAt(i) === '1' ? null : G; }); };
  }
  // Quan una imatge més nova només cobreix unes zones (actual.est, scripts/est.py), el mapa de la neu és el de tota l'àrea amb aquelles zones
  // canviades, i el gruix de cada una es retalla amb la seva. deZonesNoves(geo, est) diu si un punt surt de la nova: el seu píxel (de la
  // graella de mapa_neu_capa.png) i els vuit del voltant són dins d'aquelles zones. A la ratlla, la capa nova queda tallada i no se sap si
  // hi havia neu: s'hi manté la data de la imatge de tota l'àrea. La mateixa regla que ZonesNoves a scripts/llocs.py (prova_gruix_est.py)
  var CAPA = { w: 3000, h: 1720 };
  function deZonesNoves(geo, est) {
    var l = est.mapa.limits, y1 = mercY(l[1][0]), ky = CAPA.h / (y1 - mercY(l[0][0])), kx = CAPA.w / (l[1][1] - l[0][1]), pols = [], files = [];
    geo.features.forEach(function (f) {
      if (!est.zones[f.properties.nom]) { return; }
      (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).forEach(function (p) {
        pols.push(p.map(function (a) { return a.map(function (c) { return [(c[0] - l[0][1]) * kx, (y1 - mercY(c[1])) * ky]; }); }));
      });
    });
    function fila(y) {   // 1 als píxels amb el centre dins d'una zona. Se'n guarden vuit: el mapa es recorre de dalt a baix
      var F = files[y & 7]; if (F && F.y === y) { return F.r; }
      var r = new Uint8Array(CAPA.w), c = y + 0.5; files[y & 7] = { y: y, r: r };
      pols.forEach(function (p) {
        var t = [];
        p.forEach(function (a) { for (var i = 1; i < a.length; i++) { var A = a[i - 1], B = a[i]; if ((A[1] <= c) !== (B[1] <= c)) { t.push(A[0] + (c - A[1]) / (B[1] - A[1]) * (B[0] - A[0])); } } });
        t.sort(function (a, b) { return a - b; });
        for (var k = 0; k + 1 < t.length; k += 2) { r.fill(1, Math.max(0, Math.ceil(t[k] - 0.5)), Math.max(0, Math.ceil(t[k + 1] - 0.5))); }
      });
      return r;
    }
    return function (my, lon) {   // my: Mercator (mercY)
      var x = Math.floor((lon - l[0][1]) * kx), y = Math.floor((y1 - my) * ky);
      if (x < 1 || y < 1 || x >= CAPA.w - 1 || y >= CAPA.h - 1) { return false; }
      for (var j = y - 1; j <= y + 1; j++) { var f = fila(j); if (!(f[x - 1] && f[x] && f[x + 1])) { return false; } }
      return true;
    };
  }
  function estValid(est, data) { return !!(est && est.mapa && est.zones && est.data > data); }
  var nucli = { deZonesNoves: deZonesNoves, HERBA: HERBA, esHerba: esHerba, model24: model24, canvi: canvi, margeCanvi: margeCanvi, xifraCanvi: xifraCanvi, gruixDia: gruixDia, ajusta: ajusta, regional: regional, ajusta6: ajusta6, guany6: guany6, guanys: guanys, punt6: punt6, interval6: interval6, rampa: rampa, llegeixPatro: llegeixPatro, rodo5: rodo5, fora5: fora5 };
  if (typeof module !== 'undefined' && module.exports) { module.exports = nucli; return; }

  // =================== DADES ===================
  // Més gruix, més fosc: de blau molt clar a morat i magenta
  var CLASSES = [[5, '#bfe5fd'], [10, '#8fcdf8'], [20, '#5aaef0'], [30, '#2f86e3'], [40, '#2560cc'], [50, '#3f3fb8'], [75, '#6a2fae'], [100, '#94229f'], [150, '#bf2888'], [200, '#e0507a']];
  // Neu nova: els mateixos colors, però arriben abans als foscos, perquè en 24 h els gruixos són més petits. Canvi: blau si puja, taronja si baixa
  var NOVA = [[3, '#e3f5ff'], [5, '#bfe5fd'], [10, '#8fcdf8'], [15, '#5aaef0'], [20, '#2f86e3'], [30, '#2560cc'], [40, '#3f3fb8'], [50, '#6a2fae'], [75, '#94229f']];
  var PUJA = [[3, '#bfe5fd'], [5, '#8fcdf8'], [10, '#5aaef0'], [20, '#2f86e3'], [30, '#2560cc']], BAIXA = [[3, '#fde0c2'], [5, '#fbbd84'], [10, '#ee8a3e'], [20, '#bf4f16']];
  var MODES = [['total', 'Gruix total'], ['nova', 'Neu nova 24\u00a0h'], ['canvi', 'Canvi 24\u00a0h']];
  var MESOS = ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'];
  var op, fix = null, capa = null, cv = null, res = null, caixes = [], engegat = false, viu = false, torn = 0, mode = 'total', dia24 = null, lect = null;
  var passat = null, error = '';   // passat: el dia triat (AAAA-MM-DD), o null si és ara
  var PRIMER = '2021-11-01';   // abans, les lectures de la XEMA no són prou fiables (calibra_gruix.py)

  function json(u) { return fetch(u).then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); }); }
  function nf(x) { return Math.round(x).toLocaleString('ca-ES'); }
  function mercY(lat) { return Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)); }
  function pixels(u) {
    return new Promise(function (ok, ko) {
      var im = new Image();
      im.onload = function () {
        var c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
        var x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
        ok({ w: c.width, h: c.height, d: x.getImageData(0, 0, c.width, c.height).data });
      };
      im.onerror = ko; im.src = u;
    });
  }
  function rodo5(x) { return Math.round(x / 5) * 5; }
  // El marge, arrodonit com el valor però sempre cap enfora: «≈ −10 cm, entre −9 i 0» deixava el valor fora del seu propi marge
  function fora5(x, cap) { return Math[cap](x / 5) * 5 || 0; }
  function respira() { return new Promise(function (ok) { setTimeout(ok, 0); }); }

  // Les dues imatges de satèl·lit: la de les zones del Pirineu català (1-7) i la d'Andorra (parròquies, 8-14). La pàgina d'Andorra
  // només en necessita la seva; a la portada, si la d'Andorra no arriba, el mapa surt igualment sense Andorra.
  var PAR = 8, AND = window.regio === 'andorra', RELLEU = 8;   // RELLEU: versió de relleu_*, patro_* i peces/ (es puja si es refan)
  function llegeixImatge(carpeta, m) {
    return (m ? Promise.resolve(m) : json(carpeta + 'actual.json').then(function (a) { return a.mapa; })).then(function (m) {
      var u = m.capes.neu.replace(/^dades\//, carpeta) + '?v=' + encodeURIComponent(m.v || m.data);
      return pixels(u).then(function (im) {
        return { im: im, data: m.data, l: m.limits, y1: mercY(m.limits[1][0]), y0: mercY(m.limits[0][0]), gran: u };
      });
    });
  }
  function noms(carpeta) { return json(carpeta + 'zones.geojson').then(function (z) { return z.features.map(function (f) { return f.properties.nom; }); }); }

  // op.est: actual.est. La seva capa és la de tota l'àrea amb unes zones canviades: es llegeix en lloc de l'altra, i la tercera imatge només
  // diu quins píxels en surten (te) i de quin dia són. Si no arriba, el mapa es fa com si no hi fos
  function imatgesAra() {
    var m = op.mapa, e = !AND && estValid(op.est, m.data) ? op.est : null;
    var cat = AND ? null : !e ? llegeixImatge('./dades/', m) : Promise.all([llegeixImatge('./dades/', e.mapa), json('./dades/zones.geojson')])
      .then(function (r) { r[0].data = m.data; r[0].est = { data: e.data, noms: Object.keys(e.zones), te: deZonesNoves(r[1], e) }; return r[0]; })
      .catch(function (x) { if (window.console) { console.warn('gruix: imatge de l\'est', x); } return llegeixImatge('./dades/', m); });
    return Promise.all([cat, llegeixImatge('andorra/dades/', AND ? m : null).catch(function (x) { if (AND) { throw x; } return null; })])
      .then(function (I) { return I[0] && I[0].est ? I.concat(I[0].est) : I; });
  }
  // Mapes setmanals per a un dia passat: l'últim fins aquell dia. Si no n'hi ha cap de 20 dies o menys, no es retalla (vella)
  var indexs = {};
  // Si qui demana la imatge ja pinta un mapa d'aquell dia (op.foto, neu3d.js), és aquell: el gruix i la neu que es veu han de sortir
  // de la mateixa foto. De l'altre territori, el mapa setmanal més proper, com neu3d.js (setmanaRegio)
  function triaFoto(carpeta, d) {   // {data, vella, url, l}
    var P = op.foto && op.dia === d ? op.foto : null;
    indexs[carpeta] = indexs[carpeta] || json(carpeta + 'timelapse/index.json').catch(function (e) { delete indexs[carpeta]; throw e; });
    return indexs[carpeta].then(function (j) {
      if (P && P.url && carpeta === './dades/') { return { data: d, l: j.limits, petita: P.url, url: P.url, gran: P.url }; }
      var totes = (j.temporades[temporada(d)] || []).filter(function (x) { return x.f && !x.amaga; }), lluny = function (x) { return Math.abs(dies(P.fins, x.d)); };
      var f = P ? totes.filter(function (x) { return lluny(x) <= 7; }).sort(function (a, b) { return lluny(a) - lluny(b); })[0] : totes.filter(function (x) { return x.d <= d; }).pop();
      return !f || dies(f.d, d) > 20 ? { data: d, vella: true } : { data: f.d > d ? d : f.d, l: j.limits, petita: f.f.replace(/^dades\//, carpeta), url: (op.petit || !f.hd ? f.f : f.hd).replace(/^dades\//, carpeta), gran: (f.hd || f.f).replace(/^dades\//, carpeta) };
    });
  }
  function imatgesDe(d) {
    function una(carpeta) {
      return triaFoto(carpeta, d).then(function (f) {
        return f.vella ? f : pixels(f.url).then(function (im) { return { im: im, data: f.data, l: f.l, y1: mercY(f.l[1][0]), y0: mercY(f.l[0][0]), gran: f.gran }; });
      });
    }
    return Promise.all([AND ? null : una('./dades/'), una('andorra/dades/').catch(function (e) { if (AND) { throw e; } return null; })]);
  }
  function temporada(d) { return Number(d.slice(0, 4)) - (Number(d.slice(5, 7)) < 8 ? 1 : 0); }
  // F.inf, un byte per píxel: la zona (4 bits baixos), què hi veia la imatge (2 bits: 0 sense neu, 1 neu, 2 clapes, 3 núvol) i NOU, si el
  // píxel surt de la imatge més nova de les zones de l'est. imatgeDe: quina de F.im és la seva
  var NOU = 64;
  function vistDe(inf) { return inf >> 4 & 3; }
  function imatgeDe(inf) { return inf & NOU ? 2 : (inf & 15) >= PAR ? 1 : 0; }
  function queVeu(d, q) { return d[q + 3] > 40 ? (d[q + 2] > d[q] + 40 ? (d[q] < 100 ? 1 : 2) : 3) : 0; }
  function pixelImatge(I, w, h, my, lon) {   // [x, y] d'un punt a una imatge de w x h, o null si és a fora
    var x = Math.floor((lon - I.l[0][1]) / (I.l[1][1] - I.l[0][1]) * w), y = Math.floor((I.y1 - my) / (I.y1 - I.y0) * h);
    return x < 0 || y < 0 || x >= w || y >= h ? null : [x, y];
  }
  function retalla(F, ims, ara) {
    var W = F.w, h = F.h, l = F.l, y1 = mercY(l[1][0]), y0 = mercY(l[0][0]), fila = 0;
    function vist(I, my, lon) {
      var p = I.im, x = Math.floor((lon - I.l[0][1]) / (I.l[1][1] - I.l[0][1]) * p.w), y = Math.floor((I.y1 - my) / (I.y1 - I.y0) * p.h);
      if (x < 0 || y < 0 || x >= p.w || y >= p.h) { return 0; }
      return queVeu(p.d, (y * p.w + x) * 4);
    }
    var est = ims[2], meu = F.tall = (F.tall || 0) + 1;   // si mentrestant es tria un altre dia, aquest es deixa estar
    F.im = null; F.ara = false;
    function tros() {
      if (meu !== F.tall) { throw new Error('canvi'); }
      for (var fi = Math.min(h, fila + 200); fila < fi; fila++) {
        var my = y1 - (fila + 0.5) / h * (y1 - y0);
        for (var x = 0, i = fila * W; x < W; x++, i++) {
          var zona = F.inf[i] & 15; if (!zona) { continue; }
          var I = ims[zona >= PAR ? 1 : 0], lon = l[0][1] + (x + 0.5) / W * (l[1][1] - l[0][1]);
          F.inf[i] = zona | (I && I.im ? vist(I, my, lon) << 4 : 0) | (est && zona < PAR && est.te(my, lon) ? NOU : 0);
        }
      }
      if (fila < h) { return respira().then(tros); }
      ims.forEach(function (I) { if (I) { I.im = null; } });   // les imatges ja no calen: s'allibera la memòria
      F.im = ims; F.ara = !!ara;
      return F;
    }
    return tros();
  }

  // Un píxel del mapa, a partir del relleu (d, de w píxels d'ample) i el patró: cau entre els píxels xx i xx + 1, yy i yy + 1
  function posaPixel(F, i, d, w, pat, xx, yy, fx, fy) {
    var k = ((yy + (fy > 0.5 ? 1 : 0)) * w + xx + (fx > 0.5 ? 1 : 0)) * 4, zona = d[k + 2];
    if (!zona) { return; }
    var a = (yy * w + xx) * 4, b = a + w * 4, dins = d[a] && d[a + 4] && d[b] && d[b + 4];
    var w0 = (1 - fx) * (1 - fy), w1 = fx * (1 - fy), w2 = (1 - fx) * fy, w3 = fx * fy;
    F.alt[i] = 570 + 10 * ((dins ? d[a] * w0 + d[a + 4] * w1 + d[b] * w2 + d[b + 4] * w3 : d[k]) - 1);
    F.nord[i] = (dins ? d[a + 1] * w0 + d[a + 5] * w1 + d[b + 1] * w2 + d[b + 5] * w3 : d[k + 1]) - 128;
    F.inf[i] = zona; F.pat[i * 3] = pat[k]; F.pat[i * 3 + 1] = pat[k + 1]; F.pat[i * 3 + 2] = pat[k + 2];
  }
  // Per a cada píxel del mapa: altitud, orientació i zona, que no canvien, i què hi veia la imatge (retalla)
  function prepara() {
    if (fix) { return fix.ara ? Promise.resolve(fix) : imatgesAra().then(function (I) { return retalla(fix, I, true); }); }
    if (!passat) { avanca(op.mapa.data); }
    var petit = op.petit, m = op.mapa, AC = './dades/', AA = 'andorra/dades/';
    var MIDA = (AND ? 'andorra' : petit ? 1000 : 2000) + '.webp?v=' + RELLEU;
    return Promise.all([json(AC + 'gruix_model.json'), pixels(AC + 'gruix/relleu_' + MIDA),
      imatgesAra(), noms(AND ? AA : AC), json(AC + 'cota/hipsometria.json'), json(V6), pixels(AC + 'gruix/patro_' + MIDA), json(CANVI)]).then(function (r) {
      var rel = r[1], pat = r[6].d, cat = r[2][0], and = r[2][1], ref = (cat || and).im, W = petit || AND ? Math.round(ref.w / 2) : ref.w, h = petit || AND ? Math.round(ref.h / 2) : ref.h;
      var l = m.limits, lr = AND ? l : r[4].limits;
      var F = { M: r[0], C: r[7], V: r[5], w: W, h: h, alt: new Int16Array(W * h), nord: new Int8Array(W * h), inf: new Uint8Array(W * h), pat: new Uint8Array(W * h * 3), lat: new Float64Array(h), noms: r[3], l: l,
        sencera: !petit ? null : AND ? { w: W, h: h } : { w: ref.w, h: ref.h, lr: lr } };   // la graella de l'ordinador, si la d'aquí en té menys (puntSencer)
      var y1 = mercY(l[1][0]), y0 = mercY(l[0][0]), r1 = mercY(lr[1][0]), r0 = mercY(lr[0][0]), fila = 0;
      function tros() {
        var fi = Math.min(h, fila + 160);
        for (; fila < fi; fila++) {
          var my = y1 - (fila + 0.5) / h * (y1 - y0);
          F.lat[fila] = (2 * Math.atan(Math.exp(my)) - Math.PI / 2) * 180 / Math.PI;
          var ry = (r1 - my) / (r1 - r0) * rel.h - 0.5, yy = Math.floor(ry), fy = ry - yy;
          if (yy < 0 || yy >= rel.h - 1) { continue; }
          for (var x = 0; x < W; x++) {
            var lon = l[0][1] + (x + 0.5) / W * (l[1][1] - l[0][1]), rx = (lon - lr[0][1]) / (lr[1][1] - lr[0][1]) * rel.w - 0.5, xx = Math.floor(rx);
            if (xx < 0 || xx >= rel.w - 1) { continue; }
            posaPixel(F, fila * W + x, rel.d, rel.w, pat, xx, yy, rx - xx, fy);
          }
        }
        if (fila < h) { return respira().then(tros); }
        fix = F;
        return retalla(F, r[2], true);
      }
      return tros();
    });
  }

  var CANVI = './dades/gruix_canvi.json?v=2', V6 = './dades/gruix_v6.json?v=6', FR_VELL_H = 36;
  // Les lectures que entren al càlcul del gruix total van dins la llista d'estacions: l6 = {codi: cm}, g6 = el que han guanyat des de la imatge
  function estacions(data) {   // «dImg», el canvi des de la imatge, depèn de la data
    var X = window.XemaMapa, avui = new Date().toISOString().slice(0, 10);
    return Promise.all([X.carrega(data, 1000), X.carregaAndorra(data).catch(function () { return []; }), X.carregaVeines().catch(function () { return []; }),
      historia(temporada(avui)).catch(function () { return null; }), json(V6)]).then(function (r) {
      var est = r[0].concat(r[1]).filter(function (e) { return !e.senseDades && !e.vell && !esHerba(e.codi, avui); }), V = r[4], l = {}, imatge = {};
      est.forEach(function (e) { if (V.est[e.codi]) { l[e.codi] = e.gruix; imatge[e.codi] = e.dImg; } });
      // Météo-France publica un cop al dia. Al mapa, algunes hi surten amb un altre codi: es busquen per la posició
      r[2].forEach(function (e) {
        if (e.veina !== 'mf' || Date.now() - e.t > FR_VELL_H * 36e5) { return; }
        var c = Object.keys(V.est).filter(function (k) { return V.est[k].fr; }).map(function (k) { return [Math.hypot((V.est[k].lon - e.lon) * KX, (V.est[k].lat - e.lat) * KY), k]; }).sort(function (a, b) { return a[0] - b[0]; })[0];
        if (c && c[0] < 0.1) { l[c[1]] = e.gruix; }
      });
      est.l6 = l; est.g6 = guanys(l, r[3], data, avui, imatge); est.hist = r[3];
      return est;
    });
  }
  // El primer cop, les lectures es demanen alhora que els mapes, i llegeix() les recull
  var abans = {};
  function avanca(data) { abans[data] = estacions(data); abans[data].catch(function () {}); }
  function estacionsAra(data) { var p = abans[data] || estacions(data); delete abans[data]; return p; }
  // Quant ha pujat cada estació des del mínim que hi ha hagut a partir del dia «des de». H: historial de la temporada (gruix_dies.py).
  // imatge: si no hi ha historial, el canvi des de la imatge
  function guanys(l, H, desde, fins, imatge) {
    var g = {};
    Object.keys(l).forEach(function (c) {
      if (desde >= fins) { g[c] = 0; return; }
      var e = H && (H.est[c] || (H.fr || {})[c]), s = e ? e.g.slice(Math.max(0, dies(H.inici, desde)), dies(H.inici, fins)) : [], bons = s.filter(function (v) { return v != null; });
      if (bons.length && (s[0] != null || bons.length > 0.6 * s.length)) { g[c] = l[c] - Math.min(l[c], Math.min.apply(null, bons)); }
      else if (imatge && imatge[c] != null) { g[c] = Math.max(0, imatge[c]); }
    });
    return g;
  }

  // Les mateixes lectures, amb el que han guanyat les estacions des d'una altra imatge: no cal tornar-les a baixar si hi ha l'historial
  function estacionsDes(est, data) {
    if (!est.hist) { return estacions(data); }
    var e = est.slice(); e.l6 = est.l6; e.hist = est.hist; e.g6 = guanys(est.l6, est.hist, data, avuiIso(), null);
    return Promise.resolve(e);
  }

  // El mateix que estacions(), per a un dia passat. dImg: el que ha pujat des del mínim dels dies de les imatges (14) fins al dia triat.
  // La data exacta de cada píxel del mapa setmanal no se sap; comptar des del mínim és el que menys falla (de 2.047 dies amb neu nova en
  // llocs que el satèl·lit veia sense neu, en troba 1.411; comptant des de la data del mapa setmanal, 686)
  var hist = {};
  function historia(a) {
    return hist[a] || (hist[a] = json('./dades/gruix/dies/' + a + '.json').catch(function (e) { delete hist[a]; throw e; }));
  }
  function estacionsDe(d, dImatge) {
    return historia(temporada(d)).then(function (H) {
      var k = dies(H.inici, d), k0 = Math.max(0, dies(H.inici, dImatge) - 14);
      var l = {}, est = Object.keys(H.est).map(function (c) {
        var e = H.est[c], g = e.g[k]; if (g == null) { return null; }
        var min = Math.min.apply(null, e.g.slice(k0, k + 1).filter(function (v) { return v != null; }));
        return { codi: c, nom: e.n, alt: e.z, lat: e.lat, lon: e.lon, andorra: c.length > 2, gruix: g, d24: e.c[k], nova24: e.p[k], dImg: g - min, t: new Date(d + 'T12:00:00Z').getTime(), dia: d };
      }).filter(Boolean);
      [H.est, H.fr || {}].forEach(function (E) { Object.keys(E).forEach(function (c) { if (E[c].g[k] != null) { l[c] = E[c].g[k]; } }); });
      est.l6 = l; est.g6 = guanys(l, H, new Date(new Date(dImatge) - 14 * 864e5).toISOString().slice(0, 10), d);
      return est;
    });
  }

  // =================== CÀLCUL ===================
  // Més de 20 dies després, la imatge ja no diu on hi ha neu: no es retalla (vella)
  function esVella(V, data) { return (Date.now() - new Date(data + 'T11:00:00Z').getTime()) / 864e5 > V.apres.vista_dies; }
  function avuiIso() { return new Date().toISOString().slice(0, 10); }
  // El càlcul d'ara o d'un dia passat. est: el que tornen estacions() o estacionsDe()
  function ajust(V, est, d) { return ajusta6(V, est.l6, d || avuiIso()); }
  // Canvi de gruix d'un lloc en 24 h i en 7 dies: el mateix càlcul que el mapa «Canvi 24 h», al punt del lloc. C: dades/gruix_canvi.json
  // (qualitat/gruix/valida_canvi.js), amb el llindar per sota del qual no es dona cap número. g: gruix d'ara; g0(n): el de n dies abans
  // Torna {dia, set, mes}: {v (null si no és prou clar), llindar, p10, p90}, o null si falten lectures; mes: l'estació més propera, mesurada
  var ALT_MES = 1900;
  function canvis(M, C, est, lat, lon, alt, g, g0) {
    var P = model24(M), H = est.hist, k = H ? dies(H.inici, avuiIso()) - 7 : -1;
    var bones = est.filter(function (e) { return !e.salt; }).map(function (e) {
      var h = k >= 0 && H.est[e.codi], abans = h ? h.g[k] : null;
      return { codi: e.codi, nom: e.nom, alt: e.alt, lat: e.lat, lon: e.lon, dia: e.d24 != null && e.nova24 != null ? e.d24 : null, set: abans == null ? null : e.gruix - abans };
    });
    function un(quin) {
      var aj = ajusta(P, bones.filter(function (e) { return e[quin] != null; }).map(function (e) { return { codi: e.codi, alt: e.alt, lat: e.lat, lon: e.lon, v: e[quin] }; }));
      if (!aj) { return null; }
      return xifraCanvi(C[quin], canvi(aj, lat, lon, alt), g, g0(quin === 'dia' ? 1 : 7));
    }
    var mes = bones.filter(function (e) { return e.alt >= ALT_MES && M.vent.indexOf(e.codi) < 0 && e.dia != null; })
      .map(function (e) { return { nom: e.nom, alt: e.alt, km: km(e, lat, lon), dia: e.dia, set: e.set }; }).sort(function (a, b) { return a.km - b.km; })[0] || null;
    return { dia: un('dia'), set: un('set'), mes: mes };
  }
  // L'estació alta més propera, mesurada (la mateixa tria que «canvis»): el gruix d'ara, de quan és i el canvi en 24 h i en 7 dies, si se saben
  function propera(V, est, lat, lon) {
    var H = est.hist, k = H ? dies(H.inici, avuiIso()) - 7 : -1;
    var e = est.filter(function (x) { return !x.salt && x.alt >= ALT_MES && V.est[x.codi] && !V.est[x.codi].vent && isFinite(x.gruix); })
      .sort(function (a, b) { return km(a, lat, lon) - km(b, lat, lon); })[0];
    if (!e) { return null; }
    var h = k >= 0 && H.est[e.codi], abans = h ? h.g[k] : null;
    return { codi: e.codi, nom: e.nom, alt: e.alt, km: km(e, lat, lon), g: Math.round(e.gruix), t: e.t, dia: e.d24 == null ? null : e.d24, set: abans == null ? null : e.gruix - abans };
  }
  // Gruix mitjà d'uns quants punts, amb la mateixa regla que el mapa (fitxes de cims, estacions i rutes, llocs.js).
  // data: la de la imatge de tota l'àrea; dataEst: la de les zones de l'est, si algun punt en surt. grups: llistes de punts de llocs.py. alt: si hi és, també el canvi en 24 h i en 7 dies. Torna {t, mes, canvi, grups: [{g, p10, p90}]}
  var lectLlocs = null;
  function llocs(data, lat, lon, grups, alt, dataEst) {
    if (!lectLlocs || lectLlocs.data !== data || Date.now() - lectLlocs.t > 6e5) {   // dos llocs seguits fan servir les mateixes lectures
      lectLlocs = { data: data, t: Date.now(), p: estacions(data) };
      lectLlocs.p.catch(function () { lectLlocs = null; });
    }
    var lectura = lectLlocs.p, nous = dataEst && grups.some(function (pp) { return pp.some(function (p) { return p[2] === 2; }); });
    return Promise.all([json(V6), lectura, nous ? lectura.then(function (e) { return estacionsDes(e, dataEst); }) : null].concat(alt ? [json('./dades/gruix_model.json'), json(CANVI)] : [])).then(function (r) {
      var V = r[0], ara = ajust(V, r[1]), nou = r.splice(2, 1)[0];
      if (!ara) { throw new Error('poques'); }
      function guany(d, e) { return esVella(V, d) ? null : guany6(V, e.g6); }
      var G = [guany(data, r[1]), null, nou && guany(dataEst, nou)];   // per a cada punt[2]: 1, hi veia neu
      var res = grups.map(function (pp) {
        var g = mitjanaPunts(ara, pp, lat, lon, function (i) { return G[pp[i][2]]; }), m = interval6(V, g);
        return { g: g, p10: rodo5(m.p10), p90: rodo5(m.p90) };
      });
      var tot = { t: Math.max.apply(null, r[1].map(function (e) { return e.t; })), grups: res, error: V.prova.error, mes: propera(V, r[1], lat, lon), canvi: null }, H = r[1].hist;
      if (!alt) { return tot; }
      function ambLimit(g0) { tot.canvi = canvis(r[2], r[3], r[1], lat, lon, alt, res[res.length - 1].g, g0); return tot; }
      ambLimit(function () { return null; });
      if (!H || !['dia', 'set'].some(function (q) { return tot.canvi[q] && tot.canvi[q].v < 0; })) { return tot; }
      // Només si baixa: el gruix que hi havia n dies abans n'és el límit. La neu que la imatge veia aquells dies és a llocs.json (els cims)
      return json('./dades/gruix/llocs.json').catch(function () { return { imatges: [], llocs: {} }; }).then(function (L) {
        var o = Object.keys(L.llocs).map(function (k) { return L.llocs[k]; }).filter(function (x) { return x.lat === lat && x.lon === lon; })[0] || { lat: lat, lon: lon, p: grups[grups.length - 1] };
        return ambLimit(function (n) {
          var d = new Date(Date.parse(avuiIso()) - n * 864e5).toISOString().slice(0, 10), f = d >= H.inici ? gruixDia(V, H, L.imatges, d) : null;
          return f ? f(o) : null;
        });
      });
    });
  }
  // Gruix de cada dia de la temporada en uns quants llocs de dades/gruix/llocs.json (laboratori.js), amb la regla del mapa d'un dia passat.
  // Torna {inici, imatges, series: [[cm o null, un per dia fins ahir]]}
  function evolucio(L, ids) {
    return Promise.all([json(V6), historia(L.temporada)]).then(function (r) {
      var V = r[0], H = r[1], n = 0, k = 0, series = ids.map(function () { return []; });
      Object.keys(H.est).forEach(function (c) { n = Math.max(n, H.est[c].g.length); });
      function un() {
        var d = new Date(Date.parse(H.inici) + k * 864e5).toISOString().slice(0, 10), f = gruixDia(V, H, L.imatges, d);
        ids.forEach(function (id, i) { series[i].push(f ? f(L.llocs[id]) : null); });
        return ++k >= n ? { inici: H.inici, imatges: L.imatges, series: series } : k % 10 ? un() : respira().then(un);
      }
      return un();
    });
  }
  // Gruix al llarg d'una ruta (ruta.js), amb la mateixa regla que el mapa. punts: [{lat, lon, alt, neu}], amb neu = 1 si la imatge n'hi
  // veu, 0 si no i null si no se sap (núvol: es dona el gruix calculat, com al mapa). est: actual.est, si «neu» surt del seu mapa.
  // Torna {t, vella, g: [cm o null], dates: la de la imatge que retalla cada punt}
  function ruta(data, punts, est) {
    est = estValid(est, data) ? est : null;
    var lect = estacions(data);
    return Promise.all([json(V6), lect, json('./dades/cota/hipsometria.json').then(function (H) { return peces(punts, H.limits); }),
      est && lect.then(function (e) { return estacionsDes(e, est.data); }), est && json('./dades/zones.geojson')]).then(function (r) {
      var V = r[0], R = r[2], ara = ajust(V, r[1]), vella = esVella(V, data), G = vella ? null : guany6(V, r[1].g6);
      var te = est && deZonesNoves(r[4], est), vellaE = est && esVella(V, est.data), GE = est && !vellaE ? guany6(V, r[3].g6) : null;
      function deNova(p) { return !!te && te(mercY(p.lat), p.lon); }
      if (!ara) { throw new Error('poques'); }
      function nord(p) {   // índex d'orientació: bilineal entre píxels amb relleu
        var x = R.x(p) - 0.5, y = R.y(p) - 0.5, X = Math.floor(x), Y = Math.floor(y), s = 0, w = 0;
        for (var j = 0; j < 2; j++) {
          for (var i = 0; i < 2; i++) {
            var d = R.pixel(X + i, Y + j), q = d && d[2] ? Math.abs(1 - i - (x - X)) * Math.abs(1 - j - (y - Y)) : 0;
            if (q) { s += q * (d[1] - 128); w += q; }
          }
        }
        return w ? s / w / 100 : 0;
      }
      function patro(p) {
        var d = R.pixel(Math.floor(R.x(p)), Math.floor(R.y(p)));
        return d && d[2] ? llegeixPatro(d[3], d[4], d[5]) : { p: null, r: 0, t: [0, 0, 0] };
      }
      return { t: Math.max.apply(null, r[1].map(function (e) { return e.t; })), vella: vella && (!est || vellaE), dates: punts.map(function (p) { return deNova(p) ? est.data : data; }), g: punts.map(function (p) {
        if (p.alt == null) { return null; }
        if (p.alt < V.apres.z_min) { return p.neu === 0 ? 0 : null; }   // per sota de 1.000 m el mapa no pinta gruix
        var q = patro(p);
        return punt6(ara, { lat: p.lat, lon: p.lon, alt: p.alt, nord: nord(p), p: q.p, r: q.r, t: q.t }, p.neu !== 0 ? null : deNova(p) ? GE : G).g;
      }), interval: function (i, g) { return interval6(V, g); } };
    });
  }
  // Longitud del centre d'una columna. F pot ser només una finestra (ox: on comença) d'una graella de F.W columnes (puntSencer)
  function lonDe(F, x) { return F.l[0][1] + (x + (F.ox || 0) + 0.5) / (F.W || F.w) * (F.l[1][1] - F.l[0][1]); }
  function calcula(F, per) {   // per: {data de la imatge: estacions}
    var V = F.V, est = per[Object.keys(per)[0]], ara = ajust(V, est, passat);
    if (!ara) { return Promise.reject(new Error('poques')); }
    var vella = [], nova = [];
    F.im.forEach(function (I, q) {
      if (!I) { return; }
      vella[q] = passat ? !!I.vella : esVella(V, I.data); nova[q] = vella[q] ? null : guany6(V, per[I.data].g6);
    });
    return pinta(F, ara, nova).then(function (r) { r.vella = vella; r.t = Math.max.apply(null, est.map(function (e) { return e.t; })); return r; });
  }
  var PAS = 24;
  function pinta(F, ara, nova) {   // ara, nova: el gruix d'ara i el que ha nevat des de cada imatge (ajusta6 i guany6)
    var V = F.V, W = F.w, h = F.h, nx = Math.ceil(W / PAS) + 2, Z0 = V.apres.z_min, DZ = 100, nz = 24;   // 1.000 a 3.300 m
    var img = cv.getContext('2d').createImageData(W, h), px = new Uint32Array(img.data.buffer), val = new Uint16Array(W * h), color = colors(CLASSES);
    var suma = new Float64Array(16), pes = new Float64Array(16), dalt2 = new Float64Array(16), pes2 = new Float64Array(16), y0 = 0;
    // Les parts que depenen de la distància a les estacions canvien a poc a poc: es calculen cada 24 píxels i cada 100 m, i s'interpolen.
    // Només a les columnes on hi ha mapa: usat[banda][columna]
    if (!F.usat) {
      F.usat = [];
      for (var yb = 0; yb < h; yb += PAS) {
        var u = new Uint8Array(nx); F.usat.push(u);
        for (var yy = yb; yy < Math.min(h, yb + PAS); yy++) { for (var xx = 0, ii = yy * W; xx < W; xx++, ii++) { if (F.inf[ii] && F.alt[ii] >= Z0) { var uc = xx / PAS | 0; u[uc] = u[uc + 1] = 1; } } }
      }
    }
    function linia(f, y) {
      var lat = F.lat[Math.min(F.lat.length - 1, y)], c = new Float64Array(nx), a = new Float64Array(nx * nz), n = f.a.e.length, i, j, k, t;
      f.dz = f.dz || f.a.e.map(function (e) { for (var v = new Float64Array(nz), k = 0; k < nz; k++) { v[k] = Math.exp(-Math.abs(e.z - Z0 - k * DZ) / f.a.sz); } return v; });
      var dalt = F.usat[y / PAS - 1], sota = F.usat[y / PAS];
      for (i = 0; i < nx; i++) {
        if (!(dalt && dalt[i]) && !(sota && sota[i])) { continue; }
        var lon = lonDe(F, i * PAS);
        c[i] = lloc5(f.c, lat, lon);
        for (k = 0; k < nz; k++) { a[i * nz + k] = f.a.s0; }
        for (j = 0; j < n; j++) {
          t = f.a.s2 * f.a.al[j] * Math.exp(-km(f.a.e[j], lat, lon) / f.a.r); var dz = f.dz[j], o = i * nz;
          for (k = 0; k < nz; k++) { a[o + k] += t * dz[k]; }
        }
      }
      return { c: c, a: a };
    }
    var baix = [];   // la línia de sota d'una banda és la de dalt de la següent
    function banda(f, y, q) { if (!f) { return null; } var d = baix[q] && baix[q].y === y ? baix[q].v : linia(f, y), b = linia(f, y + PAS); baix[q] = { y: y + PAS, v: b }; return [d, b]; }
    // Fila del mapa: les dues línies interpolades, a cada graó d'altitud
    function fila(B, fy, f, usat) {
      f.fc = f.fc || new Float64Array(nx); f.fa = f.fa || new Float64Array(nx * nz);
      var a = B[0].a, b = B[1].a, fa = f.fa, g = 1 - fy;
      for (var i = 0; i < nx; i++) {
        if (!usat[i]) { continue; }
        f.fc[i] = B[0].c[i] * g + B[1].c[i] * fy;
        for (var k = i * nz, fi = k + nz; k < fi; k++) { fa[k] = a[k] * g + b[k] * fy; }
      }
      return f;
    }
    // Valors dels dos càlculs en un píxel, encara en arrel i sense el patró
    var P5 = [], PA = []; for (var kr = 0; kr < 8; kr++) { P5.push(ara.pes5(kr / 7)); PA.push(ara.pesA(kr / 7)); }
    var T = new Float64Array(6), ap = V.apres, v5 = V.v5, tall = V.tall_cm;
    function mira5(f, gx, fx, z) { return f.fc[gx] * (1 - fx) + f.fc[gx + 1] * fx + f.c.b * z; }
    function miraA(f, gx, fx, k, fz) {
      var A = f.fa, i = gx * nz + k, j = i + nz, b = f.a.beta;
      return (A[i] * (1 - fx) + A[j] * fx) * (1 - fz) + (A[i + 1] * (1 - fx) + A[j + 1] * fx) * fz + b[0] * T[0] + b[1] * T[1] + b[2] * T[2] + b[3] * T[3] + b[4] * T[4] + b[5] * T[5];
    }
    function tros() {
      for (var b = 0; b < 6 && y0 < h; b++, y0 += PAS) {
        var A = banda(ara, y0, 0), N = [banda(nova[0], y0, 1), banda(nova[1], y0, 2), banda(nova[2], y0, 3)];
        for (var y = y0; y < Math.min(h, y0 + PAS); y++) {
          var fy = (y - y0) / PAS, w2 = Math.pow(Math.cos(F.lat[y] * Math.PI / 180), 2), us = F.usat[y0 / PAS], fA = fila(A, fy, ara, us), fN = [N[0] && fila(N[0], fy, nova[0], us), N[1] && fila(N[1], fy, nova[1], us), N[2] && fila(N[2], fy, nova[2], us)];
          for (var x = 0, i = y * W; x < W; x++, i++) {
            var inf = F.inf[i], alt = F.alt[i]; if (!inf || alt < Z0) { continue; }
            var zona = inf & 15, q = imatgeDe(inf), vist = vistDe(inf), gx = x / PAS | 0, fx = x / PAS - gx;
            var P = F.pat[i * 3], Q = F.pat[i * 3 + 1], S = F.pat[i * 3 + 2], p = P ? (P - 1) / 25 - 1 : 0;   // com llegeixPatro() i trets(), sense crear objectes
            T[0] = ap.z * (Math.min(alt / 1000 + (P ? 0 : ap.salt * F.nord[i] / 100), ap.cap) - 2); T[1] = ap.lat * (F.lat[y] - 42.5); T[2] = ap.pat * p;
            T[3] = ap.tpi * ((Q & 15) - 6) / 2; T[4] = ap.tpi * ((S / 13 | 0) - 6) / 2; T[5] = ap.tpi * (S % 13 - 6) / 2;
            var z = Math.min(alt, v5.cap) / 1000, zz = Math.min(nz - 1.001, (alt - Z0) / DZ), k = zz | 0, fz = zz - k, D = vist ? null : fN[q];
            var c5 = quadrat(mira5(fA, gx, fx, z) + ara.c.niv * P5[Q >> 4] * p), cA = quadrat(miraA(fA, gx, fx, k, fz) + ara.a.niv * PA[Q >> 4] * p);
            if (D) { c5 = Math.min(c5, v5.k * quadrat(mira5(D, gx, fx, z))); cA = Math.min(cA, ap.vista_k * quadrat(miraA(D, gx, fx, k, fz))); }
            var g = (c5 + cA) / 2; if (g < tall) { g = 0; }
            if (vist === 1) { suma[zona] += g * w2; pes[zona] += w2; }
            if (alt >= 2000) { dalt2[zona] += g * w2; pes2[zona] += w2; }
            if (g) { g = Math.min(400, Math.round(g)); val[i] = g; px[i] = color[g]; }
          }
        }
      }
      if (y0 < h) { return respira().then(tros); }
      function mitjana(de, fins, a2000) { var s = 0, p = 0; for (var z = de; z <= fins; z++) { s += (a2000 ? dalt2 : suma)[z]; p += (a2000 ? pes2 : pes)[z]; } return p ? s / p : null; }
      return { img: img, val: val, F: F, n: ara.n, aj: ara, nova: nova, mitjana: mitjana };
    }
    return Promise.resolve().then(tros);
  }

  function rgba(hex) { var n = parseInt(hex.slice(1), 16); return (0xff000000 | (n & 255) << 16 | (n & 0xff00) | n >> 16) >>> 0; }
  function colors(cl) { var t = []; for (var c = 0, k = -1; c <= 400; c++) { while (k + 1 < cl.length && c >= cl[k + 1][0]) { k++; } t.push(k < 0 ? 0 : rgba(cl[k][1])); } return t; }
  // Neu nova o canvi en 24 h a cada punt. quin: 'nova' o 'canvi'; tot: el gruix total ja calculat (on no hi ha neu, no en pot baixar)
  function calcula24(F, per, quin, tot) {
    var bones = per[Object.keys(per)[0]].filter(function (e) { return e.d24 != null && e.nova24 != null && !e.salt; });
    var M = model24(F.M), aj = ajusta(M, bones.map(function (e) { return { codi: e.codi, alt: e.alt, lat: e.lat, lon: e.lon, v: quin === 'nova' ? e.nova24 : e.d24 }; }));
    if (!aj) { return Promise.reject(new Error('poques')); }
    return pinta24(F, aj, quin, tot).then(function (r) {
      r.mes = bones.filter(function (e) { return !AND || e.andorra; }).sort(function (a, b) { return quin === 'nova' ? b.nova24 - a.nova24 : Math.abs(b.d24) - Math.abs(a.d24); });
      return r;
    });
  }
  function pinta24(F, aj, quin, tot) {
    var M = model24(F.M), W = F.w, h = F.h, nx = Math.ceil(W / PAS) + 2, min = F.M.dia.llindar;
    var img = cv.getContext('2d').createImageData(W, h), px = new Uint32Array(img.data.buffer), val = new Int16Array(W * h);
    var puja = colors(quin === 'nova' ? NOVA : PUJA), baixa = colors(BAIXA), suma = new Float64Array(16), pes = new Float64Array(16), y0 = 0;
    function linia(y) {
      var v = new Float64Array(nx), lat = F.lat[Math.min(F.lat.length - 1, y)];
      for (var i = 0; i < nx; i++) { v[i] = regional(aj, lat, lonDe(F, i * PAS)); }
      return v;
    }
    function tros() {
      for (var b = 0; b < 6 && y0 < h; b++, y0 += PAS) {
        var A = linia(y0), B = linia(y0 + PAS);
        for (var y = y0; y < Math.min(h, y0 + PAS); y++) {
          var fy = (y - y0) / PAS, w2 = Math.pow(Math.cos(F.lat[y] * Math.PI / 180), 2);
          for (var x = 0, i = y * W; x < W; x++, i++) {
            var inf = F.inf[i], alt = F.alt[i]; if (!inf || alt < M.z_min) { continue; }
            var gx = x / PAS | 0, fx = x / PAS - gx, zona = inf & 15;
            var g = (A[gx] * (1 - fx) + A[gx + 1] * fx) * (1 - fy) + (B[gx] * (1 - fx) + B[gx + 1] * fx) * fy + aj.b * Math.min(alt, M.cap_m) / 1000;
            if (g < 0 && (quin === 'nova' || !tot.val[i])) { g = 0; }
            if (alt >= 2000) { suma[zona] += g * w2; pes[zona] += w2; }
            g = Math.max(-400, Math.min(400, Math.round(g))); val[i] = g;
            if (g >= min) { px[i] = puja[g]; } else if (g <= -min) { px[i] = baixa[-g]; }
          }
        }
      }
      if (y0 < h) { return respira().then(tros); }
      return { quin: quin, img: img, val: val, n: aj.n, aj: aj, suma: suma, pes: pes };
    }
    return Promise.resolve().then(tros);
  }

  // =================== FIABILITAT I ENCERT ===================
  // Tots dos es demanen quan el mapa ja és pintat. Si no arriben, el mapa funciona igual i no se'n parla.
  // Colors de «On és més fiable». Un píxel de fiable.webp és 40 x motiu: 1 més fiable, 2 menys (2.300-2.700 m), 3 pendent, 4 bosc dens,
  // 5 més de 2.700 m, 6 menys de 1.400 m. Del 3 al 6 no s'ha pogut comprovar
  var FIABLE = ['#1f6fd6', '#f2a33a', '#8b93a1'], fiable = false, mascara = null, mascaraP = null;
  var MOTIUS = { 2: 'Entre 2.300 i 2.700\u00a0m hi ha carenes on el vent s\'emporta la neu: allà el mapa en posa de més.', 3: 'Cap estació no és en un pendent tan costerut: aquí no s\'ha pogut comprovar.',
    4: 'Dins del bosc dens no hi ha cap estació: aquí no s\'ha pogut comprovar.', 5: 'Per sobre de 2.700\u00a0m no hi ha cap estació per comprovar-ho.', 6: 'Per sota de 1.400\u00a0m no s\'ha comprovat.' };
  function demanaMascara() {
    return mascaraP || (mascaraP = Promise.all([pixels('./dades/gruix/fiable.webp?v=2'), json('./dades/cota/hipsometria.json')]).then(function (r) {
      var l = r[1].limits; mascara = { w: r[0].w, h: r[0].h, d: r[0].d, l: l, y1: mercY(l[1][0]), y0: mercY(l[0][0]) };
    }).catch(function (e) { mascaraP = null; throw e; }));
  }
  function motiu(F, i) {   // F: la graella del mapa; i: el píxel
    if (!mascara) { return F.alt[i] > 2700 ? 5 : 0; }
    if (!F.mot) {   // un sol cop: les dues graelles són Web Mercator i no canvien
      var q = mascara, l = F.l, y1 = mercY(l[1][0]), y0 = mercY(l[0][0]), col = new Int32Array(F.w); F.mot = new Uint8Array(F.w * F.h);
      for (var x = 0; x < F.w; x++) { col[x] = Math.floor((l[0][1] + (x + 0.5) / F.w * (l[1][1] - l[0][1]) - q.l[0][1]) / (q.l[1][1] - q.l[0][1]) * q.w); }
      for (var y = 0, k = 0; y < F.h; y++) {
        var Y = Math.floor((q.y1 - (y1 - (y + 0.5) / F.h * (y1 - y0))) / (q.y1 - q.y0) * q.h);
        for (x = 0; x < F.w; x++, k++) { if (F.inf[k] && Y >= 0 && Y < q.h && col[x] >= 0 && col[x] < q.w) { F.mot[k] = Math.round(q.d[(Y * q.w + col[x]) * 4] / 40); } }
      }
    }
    return F.mot[i];
  }
  function motiuPunt(lat, lon, alt) {   // el de la fitxa d'un punt: directament de la màscara, igual al mòbil que a l'ordinador
    var p = mascara && pixelMapa(mascara.l, mascara.w, mascara.h, lat, lon);
    return p ? Math.round(mascara.d[(p[1] * mascara.w + p[0]) * 4] / 40) : alt > 2700 ? 5 : 0;
  }
  function imatgeFiable() {   // només on el mapa dona gruix
    var F = res.F, img = cv.getContext('2d').createImageData(F.w, F.h), px = new Uint32Array(img.data.buffer), c = FIABLE.map(rgba);
    for (var i = 0; i < px.length; i++) { if (res.val[i]) { var m = motiu(F, i); if (m) { px[i] = c[Math.min(m, 3) - 1]; } } }
    return img;
  }
  var ENCERT_DES = '2026-12-24', encerts = {}, encertObert = false;
  function demanaEncert() {
    var d = passat || avuiIso(), mes = Number(d.slice(5, 7)), a = temporada(d);
    if (d < ENCERT_DES || (mes > 4 && mes < 12) || (encerts[a] && (passat || Date.now() - encerts[a].t < 36e5))) { return Promise.resolve(false); }
    return json('./dades/gruix/encert/' + a + '.json').then(function (j) { encerts[a] = { t: Date.now(), j: j }; return j.dies.length > 0; });
  }
  function encertDe() {   // el del dia que es veu; si és ara, l'últim que hi ha
    var e = encerts[temporada(passat || avuiIso())], l = e ? e.j.dies : [];
    return { j: e && e.j, x: (passat ? l.filter(function (x) { return x.d === passat; })[0] : l[l.length - 1]) || null };
  }
  function del(iso) { return (/-(01|11)$/.test(iso) ? 'de l\'' : 'del ') + dia(iso); }   // de l'1 des., del 24 des.
  function net(t) { return String(t).replace(/[<>&"]/g, ''); }
  function htmlEncert() {
    var E = encertDe(), x = E.x; if (!x) { return ''; }
    var T = E.j.temporada, noms = E.j.noms, est = Object.keys(x.est).filter(function (c) { return noms[c] && (!AND || c.length > 2); }).sort(function (a, b) { return noms[b][1] - noms[a][1]; });
    var t = '<details class="plec gx-encert"' + (encertObert ? ' open' : '') + '><summary><span><span>Encert ' + del(x.d) + ':</span> <span>error de ' + nf(x.error) + '\u00a0cm, amb ' + nf(x.mesura) + '\u00a0cm de neu de mitjana</span></span></summary>' +
      '<p><span>Cada estació es calcula sense la seva lectura i es compara amb el que ha mesurat al migdia.</span> <span>A ' + x.dins + ' de ' + x.n + ' estacions, la mesura cau dins del marge.</span>' +
      (T.dies > 1 ? ' <span>Des ' + del(E.j.inici) + ', en ' + T.dies + ' dies: error de ' + nf(T.error) + '\u00a0cm, amb ' + nf(T.mesura) + '\u00a0cm de neu de mitjana.</span>' : '') + '</p>';
    t += '<table><thead><tr><th scope="col">Estació</th><th scope="col">Mesurat</th><th scope="col">Calculat</th><th scope="col">Diferència</th></tr></thead><tbody>' + est.map(function (c) {
      var v = x.est[c], d = v[1] - v[0];
      return '<tr' + (v[2] ? '' : ' class="gx-fora"') + '><th scope="row"><span translate="no">' + net(noms[c][0]) + '</span> <small>' + nf(noms[c][1]) + '\u00a0m</small></th><td>' + v[0] + '</td><td>' + v[1] + '</td><td>' + signe(d) + '</td></tr>';
    }).join('') + '</tbody></table>';
    return t + '<p><span>En centímetres. En negreta, les que queden fora del marge.</span>' + (x.franca ? ' <span>L\'error també compta ' + x.franca + (x.franca === 1 ? ' estació francesa.' : ' estacions franceses.') + '</span>' : '') + ' <a href="com-funciona.html#gruix-encert">Com es comprova</a></p></details>';
  }
  var evolucioP = null;
  function demanaEvolucio() {   // gruix per altitud i evolució d'un punt
    return evolucioP || (evolucioP = new Promise(function (ok, ko) { var s = document.createElement('script'); s.src = 'gruix-evolucio.js?v=4'; s.onload = ok; s.onerror = function () { evolucioP = null; ko(new Error('gruix-evolucio.js')); }; document.head.appendChild(s); })
      .then(function () { return window.GruixEvolucio.llest; }));
  }
  // Un cop pintat el mapa. Si falla, no passa res: es torna a demanar la propera vegada
  function demanaMes() {
    demanaMascara().catch(function () {});
    if (!window.GruixEvolucio) { demanaEvolucio().then(function () { if (engegat && res && !error && mode === 'total' && !(film && film.viu)) { pintaLlegenda(); } }).catch(function () {}); }
    demanaEncert().then(function (hiEs) { if (hiEs && engegat && res && !error && mode === 'total' && !(film && film.viu)) { pintaLlegenda(); } }).catch(function () {});
  }

  // =================== DIBUIX ===================
  function rodo(g) { return g < 10 ? 'menys de 10\u00a0cm' : 'uns ' + nf(Math.round(g / 5) * 5) + '\u00a0cm'; }
  function dia(iso) { var p = iso.split('-'); return Number(p[2]) + ' ' + MESOS[Number(p[1]) - 1]; }
  function diaAny(iso) { return dia(iso) + ' ' + iso.slice(0, 4); }
  function lectures(n) { return '<span>' + n + ' estacions, ' + (passat ? 'gruix del migdia.' : 'lectures de les ' + hores(res.t) + '.') + '</span>'; }
  var BETA = '<a class="beta" href="com-funciona.html#gruix-estimat" title="Estimació amb un error gran, no una mesura. Mira com es calcula.">BETA</a>';
  function escala(cl, nom) {
    return '<div class="gx-escala" role="img" aria-label="' + nom + '">' + cl.map(function (c) { return '<span><i style="background:' + c[1] + '"></i>' + c[0] + '</span>'; }).join('') + '<span class="gx-u">cm</span></div>';
  }
  function hores(t) { return new Date(t).toLocaleTimeString('ca-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' }); }
  function signe(v) { return (v > 0 ? '+' : v < 0 ? '−' : '') + nf(Math.abs(v)); }
  function zonaTriada() { return res.F.noms.indexOf(document.getElementById('sel-zona').value); }
  function nomZona(F, k) { var o = [].filter.call(document.getElementById('sel-zona').options, function (x) { return x.value === F.noms[k]; })[0]; return o ? o.textContent : F.noms[k]; }
  // Per a gruix-evolucio.js: el mapa que es veu, i què és cada fila de la taula per zones i altituds
  function dadesAltituds() {
    var F = res.F;
    return { res: res, base: AND ? PAR : 1, zona: zonaTriada(), noms: F.noms.map(function (_, k) { return nomZona(F, k); }), extra: !AND && F.im[1] ? ['Andorra', PAR, PAR + 6] : null };
  }
  function mitjana24() {
    if (!dia24 || dia24.quin !== mode) { return '<p><span>Calculant…</span></p>'; }
    var nova = mode === 'nova', i = zonaTriada(), base = AND ? PAR : 1, s = 0, p = 0;
    for (var z = i < 0 ? base : base + i; z <= (i < 0 ? base + 6 : base + i); z++) { s += dia24.suma[z]; p += dia24.pes[z]; }
    if (!p) { return ''; }
    var m = Math.round(s / p);
    return '<p><b><span>' + (nova ? (m < 1 ? 'Sense neu nova apreciable de mitjana' : (m === 1 ? "Al voltant d'1" : 'Uns ' + nf(m)) + '\u00a0cm de mitjana') : !m ? 'Gairebé igual de mitjana' :
      (m > 0 ? 'Ha pujat ' : 'Ha baixat ') + (Math.abs(m) === 1 ? "al voltant d'1" : 'uns ' + nf(Math.abs(m))) + '\u00a0cm de mitjana') +
      '</span></b> <span>per sobre de 2.000\u00a0m</span></p>';
  }
  function titol() { return '<b>' + (fiable ? 'On el gruix és més fiable' : mode === 'total' ? 'Gruix de neu estimat' : mode === 'nova' ? 'Neu nova estimada en 24\u00a0h' : 'Canvi de gruix estimat en 24\u00a0h') + '</b> ' + BETA; }
  function escalaMode() {
    if (fiable) { return '<div class="gx-fiable-tira">' + [['Més fiable'], ['Menys'], ['Sense comprovar']].map(function (x, i) { return '<span><i style="background:' + FIABLE[i] + '"></i><span>' + x[0] + '</span></span>'; }).join('') + '</div>'; }
    if (mode === 'total') { return escala(CLASSES, 'Escala de colors del gruix, en centímetres'); }
    if (mode === 'nova') { return escala(NOVA, 'Escala de colors de la neu nova, en centímetres'); }
    return escala(BAIXA.slice().reverse().map(function (c) { return ['−' + c[0], c[1]]; }).concat(PUJA), 'Escala de colors del canvi de gruix, en centímetres');
  }
  function llegendaFiable() {
    return titol() + '<ul class="gx-fiable">' + [
      ['Més fiable:', 'de 1.400 a 2.300\u00a0m.'],
      ['Menys fiable:', 'de 2.300 a 2.700\u00a0m. A les carenes on el vent s\'emporta la neu pot fallar del tot.'],
      ['Sense comprovar:', 'pendents de més de 26°, bosc dens, per sobre de 2.700\u00a0m i per sota de 1.400\u00a0m.']
    ].map(function (x, i) { return '<li><i style="background:' + FIABLE[i] + '"></i><span><b>' + x[0] + '</b> <span>' + x[1] + '</span></span></li>'; }).join('') + '</ul>' +
      '<p><span>Amb poca neu, l\'error pesa més: on el mapa ensenya de 30 a 60\u00a0cm és de la meitat, i on en passa de 100, d\'una quarta part.</span></p>' +
      '<p><button type="button" class="gx-enllac" data-fiable>Torna al gruix</button> · <a href="com-funciona.html#gruix-fiable">Com ho sabem</a></p>';
  }
  function llegenda24() {
    var nova = mode === 'nova', t = titol() + escalaMode();
    if (!dia24 || dia24.quin !== mode) { return t + '<p><span>Calculant…</span></p>'; }
    var i = zonaTriada(), D = res.F.M.dia, mes = dia24.mes[0], v = !mes ? 0 : nova ? mes.nova24 : mes.d24;
    t += mitjana24();
    if (i < 0 && Math.abs(v) >= D.llindar) { t += '<p><span>' + (nova ? 'L\'estació amb més neu nova:' : 'L\'estació amb el canvi més gran:') + '</span> <b translate="no">' + mes.nom.replace(/[<>&]/g, '') + '</b>, ' + (nova ? nf(v) : signe(v)) + '\u00a0cm</p>'; }
    t += '<p><span>Error mitjà en un punt quan ' + (nova ? 'neva' : 'canvia') + ' 5\u00a0cm o més: uns ' + nf(D[mode].mae_5) + '\u00a0cm.</span> ' + lectures(dia24.n) + ' <a href="com-funciona.html#gruix-24h">Com es calcula</a></p>';
    return t;
  }
  function htmlLlegenda() {
    var tria = '<div class="gx-modes" role="group" aria-label="Què pinta el mapa">' + MODES.map(function (m) {
      return '<button type="button" data-mode="' + m[0] + '" aria-pressed="' + (m[0] === mode && !fiable) + '">' + m[1] + '</button>';
    }).join('') + '</div>';
    var ahir = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
    if (film) { return tria + filaFilm() + (error ? '<p role="status"><span>' + error + '</span></p>' : llegendaTotal()); }
    tria += '<div class="gx-dia"><label><span>Dia:</span> <input type="date" data-dia min="' + PRIMER + '" max="' + ahir + '" value="' + (passat || '') + '"></label>' +
      (passat ? '<button type="button" data-ara>Torna a avui</button>' : '<span>o tria un dia passat</span>') + (res && !error && !fiable && window.TargetaNeu ? '<button type="button" data-envia>Comparteix</button>' : '') +
      (res && !error && !fiable && mode === 'total' ? '<button type="button" data-tif>Baixa\'l (GeoTIFF)</button>' : '') +
      (res && !error && !fiable && mode === 'total' ? '<button type="button" data-linies>' + (ambLinies ? 'Amaga les línies' : 'Mostra les línies') + '</button>' : '') +
      (AND || mode !== 'total' || !res ? '' : '<button type="button" data-film>' + ICONA.play + '<span>Reprodueix la temporada</span></button>') + '</div>';
    if (error) { return tria + '<p role="status"><span>' + error + '</span></p>'; }
    return tria + (mode === 'total' ? llegendaTotal() + notaLinies() : llegenda24());
  }
  // Mapa a pantalla completa al mòbil: a sobre del mapa només hi ha una tira amb el que es pinta, la mitjana i els colors.
  // La resta (què pinta, dia, comparteix, baixa, temporada, error) s'obre en un full des de baix (obreFull)
  var IC_OPCIONS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>';
  function htmlTira() {
    var obre = '<button type="button" class="gx-obre" data-obre aria-haspopup="dialog">' + IC_OPCIONS + '<span class="gx-obre-t">Opcions</span></button>', avis = error && '<p role="status"><span>' + error + '</span></p>';
    if (film) {
      return '<button type="button" class="gx-va" data-film aria-label="' + (film.viu ? 'Atura' : film.i >= film.dies.length - 1 ? 'Torna-hi' : 'Continua') + '">' + (film.viu ? ICONA.pausa : ICONA.play) + '</button>' +
        '<div class="gx-text"><b data-film-dia>' + diaAny(film.dies[film.i]) + '</b> ' + BETA + (avis || (film.viu ? '<p data-film-txt>' + textFilm(true) + '</p>' : mitjanaTotal(true))) + '</div>' + obre + liniaFilm() + escalaMode();
    }
    return '<div class="gx-text">' + titol() + (passat ? '<br><b class="gx-quan">' + diaAny(passat) + '</b>' : '') + (avis || (fiable ? '' : mode === 'total' ? mitjanaTotal(true) : mitjana24())) + '</div>' + obre + escalaMode();
  }
  function liniaFilm() {
    var d = film.dies[film.i];
    return '<input type="range" data-film-i min="0" max="' + (film.dies.length - 1) + '" value="' + film.i + '" aria-label="Dia de la temporada" aria-valuetext="' + diaAny(d) + '">';
  }
  // Quina imatge de F.im retalla el que es veu: la de la zona triada, o la de tota l'àrea
  function imatgeTriada() { var i = zonaTriada(), e = res.F.im[2]; return AND ? 1 : e && i >= 0 && e.noms.indexOf(res.F.noms[i]) >= 0 ? 2 : 0; }
  function mitjanaTotal(curta) {
    if (!res) { return '<p><span>Calculant…</span></p>'; }
    var i = zonaTriada(), base = AND ? PAR : 1, q = imatgeTriada(), est = i < 0 && res.F.im[2];
    var m = i < 0 ? res.mitjana(base, base + 6) : res.mitjana(base + i, base + i), ma = AND || i >= 0 || curta ? null : res.mitjana(PAR, PAR + 6);
    return m == null ? '' : '<p><b><span>' + (m < 10 ? 'Menys de 10\u00a0cm' : 'Uns ' + nf(Math.round(m / 5) * 5) + '\u00a0cm') + ' de mitjana</span></b> <span>' + (passat ? (res.vella[q] ? 'per sobre de 1.000\u00a0m' : 'on el satèl·lit veia neu (14 dies fins ' + dEl('al', diaAny(res.F.im[q].data)) + ')') : 'on la imatge ' + (est ? 'veu neu (' + dia(res.F.im[q].data) + '; a l\'est, ' + dia(est.data) + ')' : dEl('del', dia(res.F.im[q].data)) + ' veu neu')) + '</span>' + (ma != null ? ' · <span>a Andorra, ' + rodo(ma) + '</span>' : '') + '</p>';
  }
  function llegendaTotal() {
    if (fiable && res) { return llegendaFiable(); }
    var t = titol() + escalaMode(), q;
    if (film && film.viu) { return t + '<p data-film-txt>' + textFilm() + '</p>'; }
    t += mitjanaTotal();
    if (!res) { return t; }
    q = imatgeTriada();
    if (window.GruixEvolucio) { t += window.GruixEvolucio.altituds(dadesAltituds()); }
    t += '<p><span>Error mitjà en un punt: uns ' + nf(res.F.V.prova.error) + '\u00a0cm.</span> ' + lectures(res.n) + (film ? '' : '<br class="gx-salt">') + ' <a href="com-funciona.html#gruix-estimat">Com es calcula</a>' + (film ? '' : ' · <button type="button" class="gx-enllac" data-fiable>On és més fiable</button>') + '</p>';
    if (res.vella[q]) { t += '<p><span>' + (passat ? 'No hi ha cap mapa del satèl·lit d\'aquells dies: el gruix no està retallat.' : 'L\'última imatge' + (!q && res.F.im[2] && !res.vella[2] ? ' de tota l\'àrea té més de 20 dies: només les zones de l\'est estan retallades amb el satèl·lit.' : ' té més de 20 dies: el mapa no està retallat amb el satèl·lit.')) + '</span></p>'; }
    return t + htmlEncert();
  }
  function pintaLlegenda() { 
    caixes.forEach(function (c) {
      var b = document.activeElement, dins = b && c.contains(b) && (b.hasAttribute('data-fiable') ? 'fiable' : b.hasAttribute('data-linies') ? 'linies' : b.closest('.gx-encert') ? 'encert' : b.getAttribute('data-mode') || (b.closest('.gx-dia') && b.closest('.gx-dia').querySelector('[data-film]') === b ? 'film' : 'dia'));   // qui va amb teclat no perd el lloc
      c.innerHTML = c === caixaTira ? htmlTira() : htmlLlegenda(); c.hidden = !engegat;
      var on = dins && (c.querySelector(dins === 'fiable' ? '[data-fiable]' : dins === 'linies' ? '[data-linies]' : dins === 'encert' ? '.gx-encert summary' : dins === 'film' ? '[data-film]' : dins === 'dia' ? '[data-dia]' : '[data-mode="' + dins + '"]') || c.querySelector('[data-film], [data-dia]'));
      if (on) { on.focus({ preventScroll: true }); }
    });
  }
  // La fitxa d'un punt ja oberta diria el valor del mode d'abans
  function tancaPunt() { op.leaflet.eachLayer(function (l) { if (l.options && l.options.className === 'punt-popup') { op.leaflet.closePopup(l); } }); }
  // Dia passat (AAAA-MM-DD) o null per tornar a ara
  var espera = 0;
  function diaDolent(d) {
    var mes = Number(d.slice(5, 7)), ahir = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
    return d < PRIMER || d > ahir ? 'Hi ha dades des del novembre del 2021 fins ahir.' : mes > 5 && mes < 11 ? 'Només hi ha dies de novembre a maig.' : '';
  }
  function triaDia(d) {
    d = d || null;
    if (!engegat || d === passat && !error && !film) { return; }
    film = null;
    clearTimeout(espera); error = ''; torn++; tancaPunt();
    error = d ? diaDolent(d) : '';
    if (error) { passat = d; res = null; dia24 = null; buida(); pintaLlegenda(); return; }
    passat = d; res = null; dia24 = null; lect = null; tancaFull(); pintaLlegenda();
    refa().catch(function (e) {
      if (window.console) { console.warn('gruix', e); }
      if (!engegat || passat !== d) { return; }
      // Només falten lectures si ho diu el càlcul («poques»); si no, és un fitxer que no ha arribat
      error = d ? 'No hi ha prou lectures d\'aquell dia per calcular-ho.' : e && e.message === 'poques' ? 'Ara no es pot calcular: falten lectures de les estacions.' : 'No s\'ha pogut carregar el gruix. Torna-ho a provar.'; buida(); pintaLlegenda();
    });
  }
  // Sota el mapa, res que no parli del que s'hi veu: ni la data ni la llegenda de la imatge del satèl·lit, amagada mentre es veu el gruix,
  // ni, en un dia passat, les imatges de les altres regions. En 24 h, els cercles són canvis i els punts francesos no hi són
  function peu() {
    var f = document.getElementById('mapa-neu'); if (!f) { return; }
    f.classList.toggle('gruix-es-veu', engegat); f.classList.toggle('gruix-passat', engegat && !!passat);
    f.classList.toggle('gruix-canvi', engegat && mode !== 'total');
  }
  function buida() { peu(); treuLinies(); if (cv) { cv.getContext('2d').clearRect(0, 0, cv.width, cv.height); } if (window.XemaMapa.passat) { window.XemaMapa.passat(passat ? [] : null); } }
  function canviaDia(ev) {   // el selector natiu avisa a cada xifra que s'escriu: s'espera que la data sigui sencera
    var i = ev.target; if (!i.hasAttribute || !i.hasAttribute('data-dia')) { return; }
    clearTimeout(espera); var v = i.value; if (v && v < '2000') { return; }
    espera = setTimeout(function () { triaDia(v); }, 350);
  }
  function tria(ev) {
    if (ev.target.closest('[data-obre]')) { ev.stopPropagation(); obreFull(); return; }
    if (full && ev.currentTarget === full.caixa) {   // el full es tanca perquè es vegi el mapa; baixar el GeoTIFF i els errors s'hi queden
      if (ev.target.closest('[data-envia]')) { ev.stopPropagation(); tancaFull(function () { envia(caixaTira.querySelector('[data-obre]')); }); return; }
      if (ev.target.closest('[data-mode], [data-ara], [data-film], [data-fiable]')) { tancaFull(); }
    }
    if (ev.target.closest('[data-linies]')) { ev.stopPropagation(); canviaLinies(); return; }
    if (ev.target.closest('[data-envia]')) { envia(ev.target.closest('[data-envia]')); return; }
    if (ev.target.closest('[data-fiable]')) { ev.stopPropagation(); canviaFiable(); return; }
    if (ev.target.closest('[data-tif]')) { baixaTif(ev.target.closest('[data-tif]')); return; }
    if (ev.target.closest('[data-ara]')) { triaDia(null); return; }
    if (ev.target.closest('[data-film]')) { ev.stopPropagation(); if (film && film.viu) { pausaFilm(); } else { engegaFilm(); } return; }
    var b = ev.target.closest('[data-mode]'), nou = b && b.getAttribute('data-mode');
    if (b) { ev.stopPropagation(); }   // el botó es refà: si el toc puja, Leaflet ja no el reconeix com a seu i obre la fitxa d'un punt
    if (nou && nou === mode && fiable) { canviaFiable(); return; }
    if (!nou || nou === mode || !engegat) { return; }
    mode = nou; fiable = false; tancaPunt();
    if (film) { var viu24 = film.viu; film = null; if (viu24) { res = null; } }
    pintaLlegenda();
    if (!res && !error) { refa().catch(falla24); return; }
    if (error || !res) { return; }   // encara es baixen les lectures: la primera càrrega ja pintarà el mode triat
    refa(true).catch(function (e) { if (window.console) { console.warn('gruix', e); } if (engegat) { mode = 'total'; pintaMapa(); falla24(); } });
  }
  function canviaFiable() {
    if (!res || error || mode !== 'total') { return; }
    if (fiable) { fiable = false; pintaMapa(); return; }
    var meu = torn;
    demanaMascara().then(function () { if (engegat && res && !error && meu === torn && mode === 'total' && !film) { fiable = true; pintaMapa(); } }).catch(function () {
      caixes.forEach(function (c) { if (!c.querySelector('.gx-ko')) { c.insertAdjacentHTML('beforeend', '<p class="gx-ko" role="status"><span>No s\'ha pogut baixar. Torna-ho a provar.</span></p>'); } });
    });
  }
  function falla24() { caixes.forEach(function (c) { c.insertAdjacentHTML('beforeend', '<p><span>Ara no es pot calcular el que ha canviat en 24\u00a0h: falten lectures de les estacions.</span></p>'); }); }
  function falla(e) {
    var poques = e && e.message === 'poques';   // la resta de fallades són fitxers que no han arribat: no és culpa de les estacions
    caixes.forEach(function (c) { c.hidden = false; c.innerHTML = '<b>Gruix de neu estimat</b><p><span>' + (poques ? 'Ara no es pot calcular: falten lectures de les estacions.' : 'No s\'ha pogut carregar el gruix.') + '</span> <span>Torna-ho a provar d\'aquí a una estona.</span></p>'; });
  }
  function creaCapa() {
    var L = window.L, mapa = op.leaflet, F = fix;
    cv = document.createElement('canvas'); cv.width = F.w; cv.height = F.h;
    mapa.createPane('gruix').style.zIndex = 410;   // per sobre de la neu, per sota dels contorns de zones i dels punts
    mapa.getPane('gruix').style.pointerEvents = 'none';
    var Llenc = L.ImageOverlay.extend({ _initImage: function () {
      var el = this._image = cv; L.DomUtil.addClass(el, 'leaflet-image-layer');
      if (this._zoomAnimated) { L.DomUtil.addClass(el, 'leaflet-zoom-animated'); }
      el.onselectstart = el.onmousemove = L.Util.falseFn;
    } });
    capa = new Llenc('', op.mapa.limits, { pane: 'gruix', opacity: 0.88, attribution: window.credit('xema', 'smn', 'mf') });
  }
  // Full amb totes les opcions (comu.js fullApp). fet: el que s'ha de fer un cop tancat, quan l'historial ja ha tornat enrere
  var caixaTira = null, full = null;
  function obreFull() {
    if (full || !window.fullApp) { return; }
    var c = document.createElement('div'); c.className = 'gx-caixa gx-full';
    escolta(c); caixes.push(c); full = { caixa: c };
    pintaLlegenda();
    window.fullApp.obre(c, { titol: 'Opcions del mapa de gruix', classe: 'fa-full-gruix', enTancar: function () { caixes = caixes.filter(function (x) { return x !== c; }); if (full && full.caixa === c) { full = null; } } });
  }
  function tancaFull(fet) {
    if (!full) { if (fet) { fet(); } return; }
    full = null;
    if (fet) {
      var fets = false, ves = function () { if (!fets) { fets = true; setTimeout(fet, 0); } };
      window.addEventListener('popstate', ves, { once: true }); setTimeout(ves, 400);
    }
    window.fullApp.tanca();
  }
  function escolta(c) { c.addEventListener('click', tria); c.addEventListener('change', canviaDia); c.addEventListener('input', mouFilm); c.addEventListener('toggle', function (ev) { if (ev.target.classList.contains('gx-encert') && ev.target.isConnected) { encertObert = ev.target.open; } }, true); }
  function creaCaixes() {
    if (caixes.length) { return; }
    var L = window.L, dins = L.DomUtil.create('div', 'anom-caixa gx-caixa gx-tira', op.leaflet.getContainer());
    L.DomEvent.disableClickPropagation(dins);
    // Va sota el mapa perquè no el tapi; al mòbil a pantalla completa, a dins hi ha la tira (estil.css .gx-tira)
    var fora = document.createElement('div'), mi = document.getElementById('mapa-int');
    fora.className = 'anom-caixa anom-fora gx-caixa'; mi = mi.closest('.mapa-caixa') && window.matchMedia('(min-width: 801px)').matches ? mi.closest('.mapa-caixa') : mi;   // a l'ordinador, fora del requadre on flota la fitxa de la zona
    mi.parentNode.insertBefore(fora, mi.nextSibling);
    caixaTira = dins; caixes = [dins, fora];
    caixes.forEach(escolta);
  }
  function llegeix() {   // lectures de les estacions per a la data de cada imatge
    var d = passat;
    return (d ? (fix ? Promise.resolve(fix) : prepara()).then(function (F) { return imatgesDe(d).then(function (I) { return passat === d ? retalla(F, I) : F; }); }) : prepara()).then(function (F) {
      if (passat !== d || !F.im) { throw new Error('canvi'); }
      var dates = F.im.slice(0, 2).filter(Boolean).map(function (I) { return I.data; }).filter(function (d, i, l) { return l.indexOf(d) === i; }), nova = F.im[2] && F.im[2].data;
      return Promise.all(dates.map(d ? function (x) { return estacionsDe(d, x); } : estacionsAra)).then(function (l) {
        var per = {}; dates.forEach(function (d, i) { per[d] = l[i]; });
        return !nova || per[nova] ? per : estacionsDes(l[0], nova).then(function (e) { per[nova] = e; return per; });
      });
    });
  }

  // ---------- La temporada en moviment ----------
  // El mateix càlcul que un dia passat, dia rere dia, amb la meitat de punts perquè vagi seguit. En aturar-lo, el dia es torna a calcular sencer.
  var film = null, FILM_MS = 180, FILM_MAX = 75;   // com a molt 75 imatges: una temporada sencera va de tres en tres dies
  var ICONA = { play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg>', pausa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14"/></svg>' };
  function meitat(F) {
    if (F.mig) { return F.mig; }
    var w = F.w >> 1, h = F.h >> 1, G = F.mig = { M: F.M, V: F.V, w: w, h: h, l: F.l, noms: F.noms, alt: new Int16Array(w * h), nord: new Int8Array(w * h), inf: new Uint8Array(w * h), pat: new Uint8Array(w * h * 3), lat: new Float64Array(h) };
    for (var y = 0, i = 0; y < h; y++) {
      G.lat[y] = F.lat[2 * y];
      for (var x = 0; x < w; x++, i++) { var k = 2 * (y * F.w + x); G.alt[i] = F.alt[k]; G.nord[i] = F.nord[k]; G.inf[i] = F.inf[k] & 15; for (var c = 0; c < 3; c++) { G.pat[i * 3 + c] = F.pat[k * 3 + c]; } }
    }
    return G;
  }
  function textFilm(curt) {   // curt: a la tira, on la pastilla BETA ja diu que és una estimació
    if (film.mitja == null) { return '<span>Calculant…</span>'; }
    return '<b><span>' + (film.mitja < 10 ? 'Menys de 10\u00a0cm' : 'Uns ' + nf(rodo5(film.mitja)) + '\u00a0cm') + ' de mitjana</span></b> <span>per sobre de 2.000\u00a0m</span>' + (curt ? '' : '. <span>És una estimació, no una mesura.</span>');
  }
  function filaFilm() {
    var d = film.dies[film.i], fi = film.i >= film.dies.length - 1;
    return '<div class="gx-dia gx-film"><button type="button" data-film>' + (film.viu ? ICONA.pausa + '<span>Atura</span>' : ICONA.play + '<span>' + (fi ? 'Torna-hi' : 'Continua') + '</span>') + '</button>' +
      '<b data-film-dia>' + diaAny(d) + '</b><button type="button" data-ara>Torna a avui</button>' +
      liniaFilm() + '</div>';
  }
  function engegaFilm() {
    fiable = false;
    if (film) {
      if (film.i >= film.dies.length - 1) { film.i = 0; }
      vaFilm(); return;
    }
    var meu = ++torn, a = temporada(passat || avuiIso());
    historia(a).then(function (H) {
      if (!engegat || meu !== torn) { return; }
      var n = 0; Object.keys(H.est).forEach(function (c) { n = Math.max(n, H.est[c].g.length); });
      var pas = Math.ceil(n / FILM_MAX), l = [];
      for (var k = n - 1; k >= 0; k -= pas) { l.unshift(new Date(Date.parse(H.inici) + k * 864e5).toISOString().slice(0, 10)); }
      error = ''; tancaPunt(); film = { dies: l, i: 0, viu: false, mitja: null };
      vaFilm();
    }).catch(function (e) { if (window.console) { console.warn('gruix', e); } });
  }
  function vaFilm() {
    var meu = ++torn, f = film; f.viu = true; mode = 'total'; dia24 = null; res = null; tancaPunt(); treuLinies();
    if (window.XemaMapa.mostra) { window.XemaMapa.mostra('total'); }
    pintaLlegenda();
    var mostra = document.createElement('canvas');
    function segueix() { return engegat && film === f && f.viu && meu === torn; }
    function un() {
      if (!segueix()) { return; }
      var t0 = Date.now();
      return fotograma(f.dies[f.i], mostra, segueix).catch(function (e) { if (e.message !== 'poques') { throw e; } }).then(function () {   // sense prou lectures, se salta el dia
        if (!segueix()) { return; }
        actualitzaFilm();
        if (f.i >= f.dies.length - 1) { pausaFilm(); return; }
        f.i++;
        return new Promise(function (ok) { setTimeout(ok, Math.max(0, FILM_MS - (Date.now() - t0))); }).then(un);
      });
    }
    un().catch(function (e) { if (segueix()) { if (window.console) { console.warn('gruix', e); } pausaFilm(); } });
  }
  function fotograma(d, mostra, segueix) {
    passat = d;
    return (fix ? Promise.resolve(fix) : prepara()).then(function (F) {
      var G = meitat(F);
      return Promise.all([AND ? null : triaFoto('./dades/', d), triaFoto('andorra/dades/', d).catch(function () { return null; })]).then(function (fs) {
        var clau = fs.map(function (x) { return x && x.petita || ''; }).join();
        function info() { G.im = fs.map(function (x) { return x && { data: x.data, vella: x.vella }; }); return G; }
        if (G.clau === clau) { return info(); }
        return Promise.all(fs.map(function (x) { return !x || x.vella ? x : pixels(x.petita).then(function (im) { return { im: im, l: x.l, y1: mercY(x.l[1][0]), y0: mercY(x.l[0][0]) }; }); }))
          .then(function (ims) { return retalla(G, ims); }).then(function () { G.clau = clau; return info(); });
      });
    }).then(function (G) {
      var dates = G.im.filter(Boolean).map(function (I) { return I.data; }).filter(function (x, i, l) { return l.indexOf(x) === i; });
      return Promise.all(dates.map(function (x) { return estacionsDe(d, x); })).then(function (l) {
        var per = {}; dates.forEach(function (x, i) { per[x] = l[i]; });
        return calcula(G, per).then(function (r) {
          if (!segueix()) { return; }
          mostra.width = G.w; mostra.height = G.h; mostra.getContext('2d').putImageData(r.img, 0, 0);
          var x = cv.getContext('2d'); x.clearRect(0, 0, cv.width, cv.height); x.drawImage(mostra, 0, 0, cv.width, cv.height);
          var i = G.noms.indexOf(document.getElementById('sel-zona').value);
          film.mitja = i < 0 ? r.mitjana(1, 7, true) : r.mitjana(1 + i, 1 + i, true);
          if (window.XemaMapa.passat) { window.XemaMapa.passat(l[0]); }
          peu();
        });
      });
    });
  }
  // Mentre va, només es toca el que canvia: si es refés la llegenda, el lliscador i el botó es perdrien sota el dit
  function actualitzaFilm() {
    var d = film.dies[film.i];
    caixes.forEach(function (c) {
      var r = c.querySelector('[data-film-i]'), b = c.querySelector('[data-film-dia]'), t = c.querySelector('[data-film-txt]');
      if (!r || !b) { return; }
      r.value = film.i; r.setAttribute('aria-valuetext', diaAny(d)); b.textContent = diaAny(d); if (t) { t.innerHTML = textFilm(c === caixaTira); }
    });
  }
  function pausaFilm() {   // el dia aturat, sencer: es pot tocar un punt i llegir-ne el gruix
    var f = film; if (!f) { return; }
    f.viu = false; torn++; passat = f.dies[f.i]; res = null; error = ''; pintaLlegenda();
    refa().catch(function () { if (engegat && film === f && !f.viu) { error = 'No hi ha prou lectures d\'aquell dia per calcular-ho.'; buida(); pintaLlegenda(); } });
  }
  var esperaFilm = 0;
  function mouFilm(ev) {
    if (!film || !ev.target.hasAttribute || !ev.target.hasAttribute('data-film-i')) { return; }
    film.i = Number(ev.target.value); film.viu = false; torn++; actualitzaFilm();
    clearTimeout(esperaFilm); esperaFilm = setTimeout(function () { if (film && !film.viu) { pausaFilm(); } }, 250);
  }
  function pintaMapa() {
    cv.getContext('2d').putImageData(mode !== 'total' ? dia24.img : fiable ? imatgeFiable() : res.img, 0, 0);
    if (!op.leaflet.hasLayer(capa)) { capa.addTo(op.leaflet); }
    op.leaflet.getContainer().classList.add('amb-gruix');
    peu();
    if (window.XemaMapa.mostra) { window.XemaMapa.mostra(mode); }
    if (window.XemaMapa.passat) { window.XemaMapa.passat(passat ? lect[Object.keys(lect)[0]] : null); }
    op.amaga();
    pintaLlegenda();
    dibuixaLinies();
  }
  // Línies de gruix (gruix-linies.js, es baixa el primer cop que calen). Només amb el gruix total: en 24 h el mapa ja va a graons petits, i a «On és més fiable» els colors no són centímetres
  var liniesJs = null, ambLinies = true;
  try { ambLinies = localStorage.getItem('gruix-linies') !== 'no'; } catch (e) { /* sense magatzem, les de sempre */ }
  function dibuixaLinies() {
    if (!ambLinies || mode !== 'total' || fiable || !res) { treuLinies(); return; }
    var de = res;
    liniesJs = liniesJs || new Promise(function (ok, ko) { var s = document.createElement('script'); s.src = 'gruix-linies.js?v=1'; s.onload = ok; s.onerror = function () { liniesJs = null; ko(new Error('gruix-linies.js')); }; document.head.appendChild(s); });
    liniesJs.then(respira).then(function () {   // el mapa ja es veu; mentrestant es pot haver triat una altra cosa
      if (!engegat || !ambLinies || mode !== 'total' || fiable || res !== de) { return; }
      window.GruixLinies.mostra({ leaflet: op.leaflet, limits: op.mapa.limits, val: de.val, inf: de.F.inf, w: de.F.w, h: de.F.h });
    }).catch(function (e) { if (window.console) { console.warn('gruix', e); } });
  }
  function notaLinies() {
    return res && ambLinies && !fiable ? '<p><span>Les línies separen les zones amb més i menys de 25, 50, 100 i 200\u00a0cm de mitjana. Surten en apropar el mapa.</span></p>' : '';
  }
  function treuLinies() { if (window.GruixLinies) { window.GruixLinies.amaga(); } }
  function canviaLinies() {
    ambLinies = !ambLinies;
    try { localStorage.setItem('gruix-linies', ambLinies ? 'si' : 'no'); } catch (e) { /* no es recorda */ }
    pintaLlegenda(); dibuixaLinies();
  }
  // mateixes: només ha canviat el que es pinta, les lectures ja hi són. Si l'usuari ha tocat una altra cosa mentrestant, es descarta
  function refa(mateixes) {
    var meu = ++torn;
    function segueix() { return engegat && meu === torn; }
    return (mateixes && lect && res ? Promise.resolve() : llegeix().then(function (per) {
      if (!segueix()) { return; }
      if (!capa) { creaCapa(); }
      return calcula(fix, per).then(function (x) { if (segueix()) { lect = per; res = x; dia24 = null; } });
    })).then(function () {
      var quin = mode;   // el d'ara: es pot haver canviat mentre es baixaven les lectures
      if (!segueix() || quin === 'total' || (dia24 && dia24.quin === quin)) { return; }
      return calcula24(fix, lect, quin, res).then(function (x) { if (segueix()) { dia24 = x; } });
    }).then(function () { if (segueix()) { pintaMapa(); demanaMes(); } }).catch(function (e) { if (segueix()) { throw e; } });
  }
  function engega(o) {
    op = o; engegat = true; mode = 'total'; film = null; fiable = false; passat = o.dia && !diaDolent(o.dia) ? o.dia : null; error = '';
    creaCaixes(); pintaLlegenda();
    if (!viu) {
      viu = true;
      document.getElementById('sel-zona').addEventListener('change', zona);
      if (window.xemaViu) { window.xemaViu(function () { if (engegat && !passat) { refa().catch(function () {}); } }); }   // cada 10 min, com els punts
    }
    return refa().catch(function (e) {
      if (engegat && res && mode !== 'total') { mode = 'total'; pintaMapa(); falla24(); return; }   // el gruix hi és: només falla el de 24 h
      if (engegat) { if (window.console) { console.warn('gruix', e); } atura(); } throw e; });
  }
  // Només la imatge del gruix total, sense mapa ni llegenda (mapa 3D, neu3d.js). o: {mapa, petit, dia (null si és ara)}
  function imatge(o) {
    if (o.dia && diaDolent(o.dia)) { return Promise.reject(new Error('dia')); }
    op = o; passat = o.dia || null;
    return llegeix().then(function (per) {
      cv = document.createElement('canvas'); cv.width = fix.w; cv.height = fix.h;
      return calcula(fix, per);
    }).then(function (r) {
      cv.getContext('2d').putImageData(r.img, 0, 0);
      // F.inf i F.im canvien quan es calcula un altre dia: cada imatge en guarda la seva còpia per poder dir el valor d'un punt
      var F = r.F, C = { F: F, l: o.mapa.limits, val: r.val, vella: r.vella, inf: F.inf.slice(), ara: r.aj, nova: r.nova, im: F.im.map(function (I) { return I && { data: I.data, l: I.l, y1: I.y1, y0: I.y0, gran: I.gran, te: I.te }; }) };
      return { cv: cv, limits: o.mapa.limits, classes: CLASSES, t: r.t, retallat: !r.vella[0], error: F.V.prova.error, punt: function (lat, lon) { return puntMotiu(C, lat, lon); } };   // una promesa
    });
  }
  function zona() { if (engegat && res && !error) { pintaLlegenda(); } }   // també quan la zona es tria tocant el mapa
  function atura() {
    engegat = false; torn++; film = null; fiable = false; tancaFull(); treuLinies();
    if (capa && op.leaflet.hasLayer(capa)) { op.leaflet.removeLayer(capa); }
    if (op) { tancaPunt(); op.leaflet.getContainer().classList.remove('amb-gruix'); }
    if (window.XemaMapa && window.XemaMapa.mostra) { window.XemaMapa.mostra('total'); }
    if (window.XemaMapa && window.XemaMapa.passat) { window.XemaMapa.passat(null); }
    peu();
    caixes.forEach(function (c) { c.hidden = true; });
  }
  function punt24(v, mode, passat) {
    var nova = mode === 'nova', D = res.F.M.dia, m = margeCanvi(res.F.C[nova ? 'nova' : 'dia'].marge, v);
    var cap = '<b><span>' + (nova ? 'Neu nova estimada en 24\u00a0h' : 'Canvi estimat en 24\u00a0h') + (passat ? ' ' + dEl('el', diaAny(passat)) : '') + ':</span> ';
    if (Math.abs(v) < D.llindar) { return cap + '<span>' + (nova ? 'gens o quasi gens' : 'igual o quasi') + '</span></b>'; }
    return cap + '<span>uns ' + (nova ? nf(v) : signe(v)) + '\u00a0cm</span></b> ' + BETA + '<br><small><span>En llocs així, 8 de cada 10 vegades són entre ' + (nova ? nf(Math.max(0, Math.floor(m.p10))) : signe(Math.floor(m.p10))) + ' i ' + (nova ? nf(Math.ceil(m.p90)) : signe(Math.ceil(m.p90))) + '\u00a0cm</span></small>';
  }
  function zonaDe(F, lat, lon) {
    var l = op.mapa.limits, x = Math.floor((lon - l[0][1]) / (l[1][1] - l[0][1]) * F.w), y = Math.floor((mercY(l[1][0]) - mercY(lat)) / (mercY(l[1][0]) - mercY(l[0][0])) * F.h);
    return x < 0 || y < 0 || x >= F.w || y >= F.h ? 0 : F.inf[y * F.w + x] & 15;
  }
  // Imatge per compartir (gruix-imatge.js, es baixa en tocar el botó): el que es veu ara al mapa, tal com és
  function estat() {
    var F = res.F, v = document.getElementById('sel-zona').value, i = F.noms.indexOf(v), base = AND ? PAR : 1, D = F.M.dia, q = imatgeTriada();
    function mitj(de, fins) {
      if (mode === 'total') { return res.mitjana(de, fins); }
      var s = 0, p = 0; for (var z = de; z <= fins; z++) { s += dia24.suma[z]; p += dia24.pes[z]; } return p ? s / p : null;
    }
    function nom(k) { return nomZona(F, k); }
    var c = document.createElement('canvas'), quadre = null; c.width = F.w; c.height = F.h; c.getContext('2d').drawImage(cv, 0, 0);
    if (i >= 0) {
      var x0 = F.w, x1 = 0, y0 = F.h, y1 = 0;
      for (var y = 0, k = 0; y < F.h; y++) { for (var x = 0; x < F.w; x++, k++) { if ((F.inf[k] & 15) === base + i) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = y; } } }
      if (x1 > x0) { quadre = [x0 / F.w, y0 / F.h, x1 / F.w, y1 / F.h]; }
    }
    var zones = F.noms.map(function (n, k) { return { nom: nom(k), v: mitj(base + k, base + k) }; });
    if (!AND && F.im[1]) { zones.push({ andorra: true, v: mitj(PAR, PAR + 6) }); }
    var est = lect[Object.keys(lect)[0]].filter(function (e) { return e.alt >= 1400 && (mode === 'total' || (e.d24 != null && e.nova24 != null && !e.salt)) && (!AND || e.andorra); });
    return { mode: mode, passat: passat, andorra: AND, cv: c, w: F.w, h: F.h, inf: F.inf.slice(), zona: i >= 0 ? base + i : 0, limits: op.mapa.limits, quadre: quadre, nom: i >= 0 ? nom(i) : '', t: res.t, retallat: !res.vella[q],
      mitjana: i >= 0 ? mitj(base + i, base + i) : mitj(base, base + 6), zones: zones, classes: mode === 'total' ? CLASSES : mode === 'nova' ? NOVA : BAIXA.slice().reverse().map(function (k) { return ['−' + k[0], k[1]]; }).concat(PUJA),
      est: est.map(function (e) { return { lat: e.lat, lon: e.lon, dins: i < 0 || zonaDe(F, e.lat, e.lon) === base + i, v: mode === 'total' ? e.gruix : mode === 'nova' ? e.nova24 : e.d24 }; }), error: nf(mode === 'total' ? F.V.prova.error : D[mode].mae_5) };
  }
  var imatgeJs = null;
  function envia(b) {
    if (!res || error || (mode !== 'total' && !(dia24 && dia24.quin === mode))) { return; }
    var e = estat(); b.setAttribute('aria-busy', 'true');
    imatgeJs = imatgeJs || new Promise(function (ok, ko) { var s = document.createElement('script'); s.src = 'gruix-imatge.js?v=8'; s.onload = ok; s.onerror = function () { imatgeJs = null; ko(); }; document.head.appendChild(s); });
    imatgeJs.then(function () { b.removeAttribute('aria-busy'); window.GruixImatge.obre(e, false); }, function () { b.removeAttribute('aria-busy'); });
  }
  // El mapa que es veu, en GeoTIFF (gruix-geotiff.js, es baixa en tocar el botó)
  function dadesTif() {
    var F = res.F, V = F.V, t = new Date(res.t);
    return { w: F.w, h: F.h, limits: op.mapa.limits, val: res.val, inf: F.inf.slice(), alt: F.alt, zMin: V.apres.z_min, par: PAR, vella: res.vella, andorra: AND, passat: !!passat,
      interval: function (g) { return interval6(V, g); }, error: V.prova.error, mitjaProva: V.prova.gruix_mitja, estacionsProva: V.prova.estacions, hivernsProva: V.prova.hiverns,
      quan: passat ? passat + ' 12:00 UTC' : t.toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' }) + ' ' + hores(res.t) + ' Europe/Madrid',
      imatges: F.im.map(function (I, q) { return I && { nom: q === 1 ? 'Andorra' : q ? I.noms.join(', ') : 'Pirineu català', data: I.data, vella: res.vella[q] }; }).filter(Boolean) };
  }
  var tifJs = null;
  function baixaTif(b) {
    if (!res || error || b.getAttribute('aria-busy')) { return; }
    var e = dadesTif(); b.setAttribute('aria-busy', 'true');
    tifJs = tifJs || new Promise(function (ok, ko) { var s = document.createElement('script'); s.src = 'gruix-geotiff.js?v=3'; s.onload = ok; s.onerror = function () { tifJs = null; ko(new Error('gruix-geotiff.js')); }; document.head.appendChild(s); });
    tifJs.then(function () { return window.GruixGeotiff.baixa(e); }).catch(function (x) {
      if (window.console) { console.warn('geotiff', x); }
      b.parentNode.insertAdjacentHTML('beforeend', '<span role="status">No s\'ha pogut baixar. Torna-ho a provar.</span>');
    }).then(function () { b.removeAttribute('aria-busy'); });
  }
  // Valor d'un punt del mapa. C: {F, l (límits), val, val24, vella, inf, im, ara, nova, aj24, quin}. null si allà no es calcula.
  // nord, q (patró) i and (Andorra): per refer-ne el gruix d'un altre dia. vist: què hi veia la imatge (0 = sense neu); nou: ha nevat després de la imatge; p10 i p90: on cauen 8 de cada 10 casos; v24: neu nova o canvi
  function valorDe(C, F, i, inf, g, v24) {
    var q = imatgeDe(inf), m = interval6(F.V, g), vist = vistDe(inf);
    return { g: g, vist: vist, nou: g > 0 && !C.vella[q] && !vist, data: C.im[q] && C.im[q].data, p10: rodo5(m.p10), p90: rodo5(m.p90), alt: F.alt[i], v24: v24,
      nord: F.nord[i] / 100, q: llegeixPatro(F.pat[i * 3], F.pat[i * 3 + 1], F.pat[i * 3 + 2]), and: q === 1 };
  }
  function pixelMapa(l, w, h, lat, lon) {
    var y1 = mercY(l[1][0]), x = Math.floor((lon - l[0][1]) / (l[1][1] - l[0][1]) * w), y = Math.floor((y1 - mercY(lat)) / (y1 - mercY(l[0][0])) * h);
    return x < 0 || y < 0 || x >= w || y >= h ? null : [x, y];
  }
  function valorPunt(C, lat, lon) {   // el del píxel que es pinta
    var F = C.F, p = pixelMapa(C.l, F.w, F.h, lat, lon), i = p && p[1] * F.w + p[0];
    return !p || !C.inf[i] || F.alt[i] < F.M.z_min ? null : valorDe(C, F, i, C.inf[i], C.val[i], C.val24 ? C.val24[i] : null);
  }
  // Al mòbil el mapa es pinta amb la meitat de detall, i el píxel d'un punt no és el mateix que a l'ordinador: el gruix en podia sortir
  // 30 cm diferent. El número que es diu surt sempre de la graella sencera (F.sencera): es refà el càlcul del mapa (pinta) en un sol
  // píxel, amb la peça del relleu on cau (dades/gruix/peces/, scripts/gruix_peces.py) i la imatge del satèl·lit amb tot el detall
  var GRAN = { w: 2000, h: 1152, T: 128 }, baixades = {};
  function foto(u) {   // les últimes, desades: un segon toc a prop no torna a baixar res
    var claus = Object.keys(baixades);
    if (!baixades[u]) {
      if (claus.length > 7) { delete baixades[claus[0]]; }
      baixades[u] = new Promise(function (ok, ko) { var im = new Image(); im.onload = function () { ok(im); }; im.onerror = ko; im.src = u; })
        .then(function (im) { return im.decode ? im.decode().then(function () { return im; }, function () { return im; }) : im; });   // es descodifica sense aturar la pàgina
      baixades[u].catch(function () { delete baixades[u]; });
    }
    return baixades[u];
  }
  function tros(im, x, y, w, h) {
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, x, y, w, h, 0, 0, w, h);
    return g.getImageData(0, 0, w, h).data;
  }
  // El relleu i el patró al voltant d'uns quants punts (ruta), només amb les peces que calen: a tot arreu el mateix detall, i menys de baixar
  // que els fitxers sencers. pixel(x, y): [altitud, orientació, zona i els tres del patró], o null fora del mapa
  function peces(punts, l) {
    var y1 = mercY(l[1][0]), y0 = mercY(l[0][0]), T = GRAN.T, cal = {}, dades = {};
    function X(p) { return (p.lon - l[0][1]) / (l[1][1] - l[0][1]) * GRAN.w; }
    function Y(p) { return (y1 - mercY(p.lat)) / (y1 - y0) * GRAN.h; }
    function dins(x, y) { return x >= 0 && y >= 0 && x < GRAN.w && y < GRAN.h; }
    punts.forEach(function (p) {
      if (p.alt == null) { return; }
      var x = Math.floor(X(p) - 0.5), y = Math.floor(Y(p) - 0.5);
      [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(function (q) { if (dins(x + q[0], y + q[1])) { cal[Math.floor((y + q[1]) / T) + '_' + Math.floor((x + q[0]) / T)] = 1; } });
    });
    return Promise.all(Object.keys(cal).map(function (k) {
      return foto('./dades/gruix/peces/' + k + '.webp?v=' + RELLEU).then(function (im) { dades[k] = tros(im, 0, 0, T + 1, 2 * (T + 1)); });
    })).then(function () {
      return { x: X, y: Y, pixel: function (x, y) {
        if (!dins(x, y)) { return null; }
        var d = dades[Math.floor(y / T) + '_' + Math.floor(x / T)], a = ((y % T) * (T + 1) + x % T) * 4, b = a + (T + 1) * (T + 1) * 4;
        return d ? [d[a], d[a + 1], d[a + 2], d[b], d[b + 1], d[b + 2]] : null;
      } };
    });
  }
  function posaPeca(f, i, my, lon, lr) {   // el que fa prepara(), només al píxel i
    var r1 = mercY(lr[1][0]), r0 = mercY(lr[0][0]), T = GRAN.T, rx = (lon - lr[0][1]) / (lr[1][1] - lr[0][1]) * GRAN.w - 0.5, ry = (r1 - my) / (r1 - r0) * GRAN.h - 0.5;
    var xx = Math.floor(rx), yy = Math.floor(ry), px = Math.floor(xx / T), py = Math.floor(yy / T);
    if (xx < 0 || yy < 0 || xx >= GRAN.w - 1 || yy >= GRAN.h - 1) { return Promise.resolve(); }
    return foto('./dades/gruix/peces/' + py + '_' + px + '.webp?v=' + RELLEU).then(function (im) {
      var x = xx - px * T, y = yy - py * T;
      posaPixel(f, i, tros(im, x, y, 2, 2), 2, tros(im, x, y + T + 1, 2, 2), 0, 0, rx - xx, ry - yy);
    });
  }
  function puntSencer(C, lat, lon) {
    var F = C.F, S = F.sencera, l = C.l, p = pixelMapa(l, S.w, S.h, lat, lon);
    if (!p) { return Promise.resolve(null); }
    var y1 = mercY(l[1][0]), y0 = mercY(l[0][0]), ox = p[0] - p[0] % PAS, oy = p[1] - p[1] % PAS, w = PAS, h = Math.min(PAS, S.h - oy), i = (p[1] - oy) * w + p[0] - ox;
    var f = { M: F.M, V: F.V, l: l, w: w, h: h, W: S.w, ox: ox, alt: new Int16Array(w * h), nord: new Int8Array(w * h), inf: new Uint8Array(w * h), pat: new Uint8Array(w * h * 3), lat: new Float64Array(Math.min(PAS + 1, S.h - oy)) };
    for (var y = 0; y < f.lat.length; y++) { f.lat[y] = (2 * Math.atan(Math.exp(y1 - (oy + y + 0.5) / S.h * (y1 - y0))) - Math.PI / 2) * 180 / Math.PI; }
    var my = y1 - (p[1] + 0.5) / S.h * (y1 - y0), x = lonDe(f, p[0] - ox), k = p[1] * F.w + p[0];
    if (!S.lr) { f.alt[i] = F.alt[k]; f.nord[i] = F.nord[k]; f.inf[i] = F.inf[k] & 15; for (var c = 0; c < 3; c++) { f.pat[i * 3 + c] = F.pat[k * 3 + c]; } }   // Andorra: només canvia la imatge
    return (S.lr ? posaPeca(f, i, my, x, S.lr) : Promise.resolve()).then(function () {
      if (!f.inf[i] || f.alt[i] < F.M.z_min) { return null; }
      var I = C.im[f.inf[i] >= PAR ? 1 : 0];
      return (!I || !I.gran ? Promise.resolve(0) : foto(I.gran).then(function (im) {
        var q = pixelImatge(I, im.naturalWidth, im.naturalHeight, my, x);
        return q ? queVeu(tros(im, q[0], q[1], 1, 1), 0) : 0;
      })).then(function (vist) {
        f.inf[i] |= vist << 4 | (C.im[2] && f.inf[i] < PAR && C.im[2].te(my, x) ? NOU : 0);
        return pinta(f, C.ara, C.nova);
      }).then(function (r) {
        return (C.aj24 ? pinta24(f, C.aj24, C.quin, r) : Promise.resolve(null)).then(function (d) { return valorDe(C, f, i, f.inf[i], r.val[i], d ? d.val[i] : null); });
      });
    });
  }
  // El valor que es diu d'un punt, igual a tot arreu. Sense xarxa, o si tarda massa, el del píxel pintat
  function puntDe(C, lat, lon) {
    if (!C.F.sencera) { return Promise.resolve(valorPunt(C, lat, lon)); }
    return new Promise(function (ok, ko) { puntSencer(C, lat, lon).then(ok, ko); setTimeout(ko, 8000); }).catch(function () { return valorPunt(C, lat, lon); });
  }
  // El valor i per què s'hi pot refiar menys (mot, com a MOTIUS), per a les fitxes que no fa gruix.js (neu3d-punt.js)
  function ambMascara() { return new Promise(function (ok) { demanaMascara().then(ok, ok); setTimeout(ok, 8000); }); }
  function puntMotiu(C, lat, lon) {
    return Promise.all([puntDe(C, lat, lon), ambMascara()]).then(function (r) { if (r[0]) { r[0].mot = motiuPunt(lat, lon, r[0].alt); } return r[0]; });
  }
  function contextPunt() {
    var F = res.F, d = mode !== 'total' && dia24;
    return { F: F, l: op.mapa.limits, val: res.val, vella: res.vella, inf: F.inf, im: F.im, ara: res.aj, nova: res.nova, val24: d && d.val, aj24: d && d.aj, quin: d && d.quin };
  }
  function fitxaOberta() {
    var f = null;
    op.leaflet.eachLayer(function (c) { if (c.options && c.options.className === 'punt-popup') { f = c; } });
    return f;
  }
  // Un punt del mapa, amb tot el que cal per refer-ne el gruix d'un altre dia (gruix-evolucio.js). valor() és una promesa: al mòbil surt,
  // com a la fitxa, de la graella sencera (puntDe). lat i lon, al centre del píxel d'aquesta graella
  function punt(lat, lon) {
    if (!engegat || !res || error) { return null; }
    var C = contextPunt(), S = C.F.sencera || C.F, l = C.l, p = pixelMapa(l, S.w, S.h, lat, lon), d = passat, mida = op.leaflet.getSize(); if (!p) { return null; }
    var y1 = mercY(l[1][0]), y0 = mercY(l[0][0]);
    return { V: C.F.V, lat: (2 * Math.atan(Math.exp(y1 - (p[1] + 0.5) / S.h * (y1 - y0))) - Math.PI / 2) * 180 / Math.PI, lon: l[0][1] + (p[0] + 0.5) / S.w * (l[1][1] - l[0][1]),
      d: d || avuiIso(), passat: !!d, historia: historia, popup: fitxaOberta(), ample: mida.x, alcada: mida.y,
      valor: function () {
        return puntDe(C, lat, lon).then(function (v) {
          if (!v) { throw new Error('punt fora del mapa'); }
          return { g: v.g, alt: v.alt, nord: v.nord, q: v.q, and: v.and, im: d || !v.data ? null : { data: v.data, vist: !!v.vist } };
        });
      } };
  }
  // Línia de la fitxa del punt (punt.js): el gruix i entre quins gruixos cauen 8 de cada 10 casos. Al mòbil s'omple quan arriba la peça
  var nPunt = 0;   // no «espera»: és el temporitzador del dia (canviaDia), i un clearTimeout d'un compte apagaria un altre rellotge de la pàgina
  function htmlPunt(o) {
    if (!engegat || !res || error || (mode !== 'total' && !(dia24 && dia24.quin === mode))) { return ''; }
    var C = contextPunt(), F = C.F;
    if (!F.sencera) { return ambBoto(textPunt(valorPunt(C, o.lat, o.lon), mode, passat, o), mode, passat, o); }
    var p = pixelMapa(C.l, F.w, F.h, o.lat, o.lon), dins = false;
    for (var y = -1; p && y <= 1; y++) { for (var x = -1; x <= 1; x++) { dins = dins || F.inf[(p[1] + y) * F.w + p[0] + x] > 0; } }
    if (!dins) { return ''; }
    var id = ++nPunt, m = mode, d = passat;
    Promise.all([puntDe(C, o.lat, o.lon), ambMascara()]).then(function (r) {
      var v = r[0], el = document.querySelector('[data-gx-punt="' + id + '"]'), t = ambBoto(textPunt(v, m, d, o), m, d, o), pare = el && el.parentNode, f = null, cos;
      if (!el) { return; }
      if (op.leaflet) { f = fitxaOberta(); }
      cos = f && f.getElement() && f.getElement().querySelector('.leaflet-popup-content');
      if (cos && !cos.contains(el)) { cos = null; }
      if (t) { el.innerHTML = t; } else { pare.removeChild(el); if (!pare.firstChild) { pare.parentNode.removeChild(pare); } }
      // Leaflet torna a escriure el text amb què s'ha obert la fitxa cada cop que la recol·loca, i hi sortiria «Calculant…» per sempre
      if (cos) { f.setContent(cos.firstElementChild); }
    });
    return '<span data-gx-punt="' + id + '"><b><span>' + (mode === 'total' ? 'Gruix estimat' : mode === 'nova' ? 'Neu nova estimada en 24\u00a0h' : 'Canvi estimat en 24\u00a0h') + ':</span> <span>Calculant…</span></b></span>';
  }
  // «Com ha evolucionat», de novembre a maig (gruix-evolucio.js)
  function ambBoto(t, mode, passat, o) {
    var mes = Number((passat || avuiIso()).slice(5, 7));
    return t && mode === 'total' && window.GruixEvolucio && (mes < 6 || mes > 10) ? t + '<br>' + window.GruixEvolucio.boto(o.lat, o.lon, o.alt) : t;
  }
  function textPunt(v, mode, passat, o) {   // el dia i el que es mirava en tocar: mentre arriba la peça es poden haver canviat
    if (!v) { return ''; }
    if (v.v24 != null && mode !== 'total') { return punt24(v.v24, mode, passat); }
    // La fitxa diu si hi ha neu amb la imatge de cada zona, que pot ser més nova que la que retalla el gruix: no s'han de contradir (filaGruix, neu3d-punt.js)
    var veu = !passat && (o.neu === 'neu' || o.neu === 'clapes');
    if (!v.g) { return '<b><span>Gruix estimat' + (passat ? ' ' + dEl('el', diaAny(passat)) : '') + ':</span> <span>' + (v.vist || veu ? 'menys de 5\u00a0cm' : 'sense neu o quasi gens') + '</span></b>'; }
    var mot = motiuPunt(o.lat, o.lon, v.alt), cap = '<b><span>Gruix estimat' + (passat ? ' ' + dEl('el', diaAny(passat)) : '') + ':</span> <span>' + rodo(v.g) + '</span></b> ' + BETA + '<br><small>';
    if (v.nou) { return cap + '<span>' + (passat ? 'És neu nova: el satèl·lit no n\'hi veia' : 'És el que hi ha nevat després de la imatge ' + dEl('del', dia(v.data))) + '</span></small>'; }
    return cap + '<span>En llocs així, 8 de cada 10 vegades n\'hi ha entre ' + nf(v.p10) + ' i ' + nf(v.p90) + '\u00a0cm</span>' +
      (MOTIUS[mot] ? ' <span>' + MOTIUS[mot] + '</span>' : '') + '</small>';
  }
  arrel.Gruix = { nucli: nucli, engega: engega, atura: atura, falla: falla, zona: zona, llocs: llocs, evolucio: evolucio, ruta: ruta, imatge: imatge, htmlPunt: htmlPunt, punt: punt };
})(typeof window !== 'undefined' ? window : this);
