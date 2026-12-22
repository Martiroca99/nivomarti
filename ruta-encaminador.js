// Encaminador de «Planifica la sortida» (ruta.js): traça el camí entre els punts que marca l'usuari, fora del fil principal.
// Web Worker clàssic (no mòdul, perquè funcioni a Safari). API: vegeu ruta-traca.js
//   entrada  {tipus:'ruta', id, punts:[{lat,lon},...], mode:'esqui'|'peu', camins:true|false, base:''}
//   sortida  {tipus:'ruta', id, ok:true, trams:[{punts:[[lat,lon],...], font:[{i0,i1,font:'cami'|'fora'|'recte'}], dist, distCami}], avisos:[...]}
//            {tipus:'ruta', id, ok:false, error}
// Graf HÍBRID per a cada tram (parell de punts consecutius):
//   1) la graella del relleu Copernicus GLO-30 (dades/relleu, 1", ~23 × 31 m) amb 16 veïns, per anar fora de camí;
//   2) les vies d'OpenStreetMap (dades/camins/c_FILA_COL.json) amb la geometria real, densificades cada ≤ 25 m;
//   cada vèrtex OSM es connecta amb la seva cel·la i les 8 veïnes (cost de fora de camí); els punts de l'usuari, amb la seva
//   cel·la i amb els vèrtexs OSM a menys de 60 m. Camí de menys cost amb A* (heurística admissible: distància × cost mínim per metre).
// Sortida: per OSM, la geometria de la via; fora de camí, la línia de la graella estirada (línia de visió si el cost no puja
// més d'un 3 %) i suavitzada (Chaikin, 2 iteracions).
// BETA: el mode esquí està calibrat amb les 20 rutes clàssiques (fetes amb el relleu), no amb traces GPS reals.

/* eslint-disable no-var */
(function () {
'use strict';
var COST = {
  // ---- Comuns ----
  margeMin: 1500,          // m de marge al voltant de la caixa dels dos punts (decisió de disseny; si falla, es duplica un cop)
  margeFrac: 0.3,          // o el 30 % de la distància entre els punts, el que sigui més gran
  distMax: 25000,          // m: més enllà, error (cal afegir punts intermedis); límit de memòria/temps al mòbil
  radiUsuari: 60,          // m: un punt de l'usuari s'enganxa als vèrtexs OSM a menys d'aquesta distància
  densifica: 25,           // m: tros màxim d'una via OSM al graf (perquè s'hi pugui entrar i sortir per qualsevol lloc)
  mostra: 15,              // m: pas de mostreig del relleu en un tram recte de fora de camí
  estira: 0.03,            // la línia de visió substitueix la graella si el cost no puja més d'un 3 % (encàrrec)
  chaikin: 2,              // iteracions de Chaikin (1974) sobre els trams de fora de camí
  peu: {
    // Funció de Tobler (1993, «Three presentations on geographical analysis and modeling», NCGIA TR 93-1), a partir d'Imhof (1950):
    // v = 6·exp(−3,5·|g + 0,05|) km/h, g = desnivell/distància. Cost per metre ∝ 1/v, normalitzat a 1 en pla.
    tobler: { a: 3.5, b: 0.05 },
    fora: 1 / 0.6,          // Tobler (1993): fora de camí la velocitat és 0,6 × la del camí
    // Terreny (pendent de Horn de la cel·la): fins a 25° sense recàrrec; després 1 + ((S − 25) / 7)²  (35° ≈ ×3, 40° ≈ ×5,6)
    // i prohibit per sobre de 50° (encàrrec: «penalitzar molt > 35–40°, prohibir > 50°»). Forma quadràtica com rutes_traca.py. BETA.
    terreny: { s0: 25, escala: 7, max: 50 },
    terrenyCami: false,     // sobre un camí OSM no es compta el pendent del vessant (el camí ja hi fa ziga-zagues)
    // Factor per tipus de via (cls de scripts/camins_ruta.py), relatiu a un camí (= 1). null = la via no entra al graf.
    cls: { 1: 1.0, 2: 1.0, 3: 1.0, 4: 1.0, 5: 1.1, 6: null, 7: 1.0, 8: 1.15, 9: 1.3 },   // 8/9 carreteres: acceptables, no preferides. BETA
    // sac_scale 4–6 (alpine_hiking…): grimpades, més lent. BETA (equip COST)
    sac: { 0: 1, 1: 1, 2: 1, 3: 1.1, 4: 1.5, 5: 2.0, 6: 2.5 }
  },
  esqui: {
    // Calibrat (equip COST, des. 2026) contra les 20 rutes clàssiques de dades/rutes/rutes.json, amb 5 rutes fora del calibratge
    // i validació creuada: distància mitjana a la referència 67 m → 44 m. Les referències són traces fetes amb el relleu, no
    // traces GPS reals: BETA fins que es validi amb GPX reals.
    // Terreny (pendent del vessant): recàrrec 1 + ((S − 28°)/5)² a partir de 28°; girs maria des de ~30° i esquís a l'esquena
    // des de ~35° (manual d'esquí de muntanya del DAV; BASPO/J+S); +200 per sobre de 45° (rutes_traca.py).
    terreny: { s0: 28, escala: 5, dret: 45, recarrec: 200, max: null },
    terrenyCami: true,      // com rutes_traca.py: el pendent del vessant compta també sobre els camins (a l'hivern no es veuen)
    // Pujada amb pells: la traça puja en ziga-zaga a un angle a0 = 15° (DAV: traça de 10–15°), de manera que la distància
    // recorreguda creix com sin β / sin a0 (geometria). Esforç vertical: «vert» = 10 → 100 m de desnivell ≡ 1 km (Munter).
    pujada: { a0: 15, escala: 10, forma: 'ziga', vert: 10 },
    fora: 1.0,
    // Factors per tipus de via (calibrats): camins i pistes 0,75; itinerari d'esquí de muntanya (piste:type=skitour) 0,35;
    // graons cars amb esquís; carreteres 8/9 no preferides (BETA, sense dades per calibrar-ho).
    cls: { 1: 0.75, 2: 0.75, 3: 0.75, 4: 0.75, 5: 3.0, 6: 0.35, 7: 0.75, 8: 0.8, 9: 0.95 },
    sac: { 0: 1, 1: 1, 2: 1, 3: 1, 4: 1 / 0.6, 5: 1 / 0.6, 6: 1 / 0.6 }   // alpí: anul·la l'avantatge del camí (rutes_traca.py SAC_ALPI)
  }
};

// =====================================================================================================================
// Funcions pures (també per a Node: module.exports al final)
// =====================================================================================================================

// Multiplicador del cost per metre segons el pendent del tram g (desnivell / distància horitzontal)
function multPendent(mode, g) {
  if (mode === 'peu') {
    var t = COST.peu.tobler;
    return Math.exp(t.a * (Math.abs(g + t.b) - t.b));
  }
  var p = COST.esqui.pujada, a = Math.atan(Math.abs(g));
  if (p.forma === 'ziga') {
    if (g <= 0) { return 1; }
    var a0 = p.a0 * 0.017453292519943295, s = Math.sin(a);
    return (a > a0 ? s / Math.sin(a0) : 1) + (p.vert || 0) * s;
  }
  a *= 57.29577951308232;
  var m = 1;
  if (a > p.a0) { var q = (a - p.a0) / p.escala; m += q * q; }
  return m + (g > 0 ? (p.vert || 0) * Math.sin(Math.atan(g)) : 0);
}
// Mínim de multPendent (per a l'heurística)
function multPendentMin(mode) {
  if (mode === 'peu') { var t = COST.peu.tobler; return Math.exp(-t.a * t.b); }
  return 1;
}
// Multiplicador pel pendent del vessant S (graus); Infinity = prohibit
function multTerreny(mode, S) {
  var c = COST[mode].terreny;
  if (!(S >= 0)) { return Infinity; }
  if (c.max != null && S > c.max) { return Infinity; }
  var m = 1;
  if (S > c.s0) { var q = (S - c.s0) / c.escala; m += q * q; }
  if (c.dret != null && S > c.dret) { m += c.recarrec; }
  return m;
}
// Factor d'una via OSM (null = no hi entra)
function factorVia(mode, cls, sac) {
  var c = COST[mode], f = c.cls[cls];
  if (f == null) { return null; }
  return f * (c.sac[sac] || 1);
}

// Peces (claus "FILA_COL") que toca un rectangle de píxels
function clausCaixa(idx, x0, y0, x1, y1) {
  var P = idx.peca, out = [];
  for (var f = Math.floor(Math.max(0, y0) / P); f <= Math.floor(Math.min(idx.alt - 1, y1) / P); f++) {
    for (var c = Math.floor(Math.max(0, x0) / P); c <= Math.floor(Math.min(idx.ample - 1, x1) / P); c++) { out.push(f + '_' + c); }
  }
  return out;
}

// Descodifica una tessel·la de camins (format a scripts/camins_ruta.py) a [{id, cls, sac, nom, la:Int32Array, lo:Int32Array}]
// v1: [lat0e5, lon0e5, dlat, dlon, ...]; v2: la mateixa llista codificada com a «encoded polyline» de Google (precisió 1e-5)
function polyline(s) {
  var out = [], i = 0, n = s.length;
  while (i < n) {
    var r = 0, sh = 0, b;
    do { b = s.charCodeAt(i++) - 63; r |= (b & 31) << sh; sh += 5; } while (b >= 32 && i < n);
    out.push((r & 1) ? ~(r >> 1) : (r >> 1));
  }
  return out;
}
function llegeixCamins(t) {
  var out = [];
  if (!t || !t.w) { return out; }
  for (var i = 0; i < t.w.length; i++) {
    var w = t.w[i], c = typeof w[4] === 'string' ? polyline(w[4]) : w[4], n = c.length >> 1, la = new Int32Array(n), lo = new Int32Array(n);
    var a = c[0], b = c[1];
    la[0] = a; lo[0] = b;
    for (var k = 1; k < n; k++) { a += c[2 * k]; b += c[2 * k + 1]; la[k] = a; lo[k] = b; }
    out.push({ id: w[0], cls: w[1], sac: w[2] || 0, nom: w[3] >= 0 && t.n ? t.n[w[3]] : null, la: la, lo: lo });
  }
  return out;
}

// Heap binari mínim (f, node) amb typed arrays
function Heap(cap) { this.f = new Float64Array(cap); this.n = new Int32Array(cap); this.len = 0; }
Heap.prototype.push = function (f, v) {
  if (this.len === this.f.length) {
    var f2 = new Float64Array(this.len * 2), n2 = new Int32Array(this.len * 2);
    f2.set(this.f); n2.set(this.n); this.f = f2; this.n = n2;
  }
  var F = this.f, N = this.n, i = this.len++;
  while (i > 0) {
    var p = (i - 1) >> 1;
    if (F[p] <= f) { break; }
    F[i] = F[p]; N[i] = N[p]; i = p;
  }
  F[i] = f; N[i] = v;
};
Heap.prototype.pop = function () {   // retorna el node; el seu f queda a this.top
  var F = this.f, N = this.n, v = N[0];
  this.top = F[0];
  var len = --this.len;
  if (len > 0) {
    var f = F[len], x = N[len], i = 0;
    for (;;) {
      var l = 2 * i + 1;
      if (l >= len) { break; }
      var r = l + 1, m = (r < len && F[r] < F[l]) ? r : l;
      if (F[m] >= f) { break; }
      F[i] = F[m]; N[i] = N[m]; i = m;
    }
    F[i] = f; N[i] = x;
  }
  return v;
};

// ---------------------------------------------------------------------------------------------------------------------
// Regió: graella del relleu al voltant dels dos punts.  alt(x, y) = altitud del píxel absolut o null.
// ---------------------------------------------------------------------------------------------------------------------
function fesRegio(idx, altPix, x0, y0, x1, y1, mode) {
  var W = x1 - x0, H = y1 - y0, N = W * H;
  var latc = idx.nord - (y0 + y1) / 2 * idx.pas_lat;
  var dxm = idx.pas_lon * 111320 * Math.cos(latc * Math.PI / 180), dym = idx.pas_lat * 110574;
  var A = new Float32Array(N), i, j, k;
  for (j = 0; j < H; j++) {
    for (i = 0; i < W; i++) { var v = altPix(x0 + i, y0 + j); A[j * W + i] = v != null && v > 0 ? v : NaN; }
  }
  // Pendent de Horn (1981), com ruta.js pendentPix; vores replicades
  var S = new Float32Array(N), pen = new Float32Array(N);
  for (j = 0; j < H; j++) {
    var jm = j > 0 ? j - 1 : 0, jp = j < H - 1 ? j + 1 : H - 1;
    for (i = 0; i < W; i++) {
      var im = i > 0 ? i - 1 : 0, ip = i < W - 1 ? i + 1 : W - 1;
      var z1 = A[jm * W + im], z2 = A[jm * W + i], z3 = A[jm * W + ip], z4 = A[j * W + im], z6 = A[j * W + ip], z7 = A[jp * W + im], z8 = A[jp * W + i], z9 = A[jp * W + ip];
      var gx = ((z3 + 2 * z6 + z9) - (z1 + 2 * z4 + z7)) / (8 * dxm), gn = ((z1 + 2 * z2 + z3) - (z7 + 2 * z8 + z9)) / (8 * dym);
      k = j * W + i;
      S[k] = Math.atan(Math.sqrt(gx * gx + gn * gn)) * 57.29577951308232;   // NaN si falta alguna altitud
      pen[k] = isNaN(A[k]) ? Infinity : multTerreny(mode, S[k]);
    }
  }
  return { idx: idx, x0: x0, y0: y0, W: W, H: H, N: N, A: A, S: S, pen: pen, dxm: dxm, dym: dym, mode: mode };
}
// Altitud bilineal en coordenades de píxel relatives a la regió (centre de la cel·la i = i + 0.5)
function altB(R, x, y) {
  var X = x - 0.5, Y = y - 0.5, i = Math.floor(X), j = Math.floor(Y), fx = X - i, fy = Y - j, W = R.W, H = R.H;
  if (i < 0) { i = 0; fx = 0; } else if (i >= W - 1) { i = W - 2; fx = 1; }
  if (j < 0) { j = 0; fy = 0; } else if (j >= H - 1) { j = H - 2; fy = 1; }
  var k = j * W + i, A = R.A, a = A[k], b = A[k + 1], c = A[k + W], d = A[k + W + 1];
  var v = (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
  if (v === v) { return v; }
  // alguna cel·la sense dades: la més propera que en tingui
  var cand = [[fx + fy, a], [1 - fx + fy, b], [fx + 1 - fy, c], [2 - fx - fy, d]].filter(function (q) { return q[1] === q[1]; });
  if (!cand.length) { return NaN; }
  cand.sort(function (p, q) { return p[0] - q[0]; });
  return cand[0][1];
}
function penA(R, x, y) {
  var i = Math.floor(x), j = Math.floor(y);
  if (i < 0 || j < 0 || i >= R.W || j >= R.H) { return Infinity; }
  return R.pen[j * R.W + i];
}
// Cost de fora de camí d'una recta (coordenades de píxel de la regió), mostrejant el relleu cada COST.mostra metres
function costRecta(R, xa, ya, xb, yb, fac) {
  var mode = R.mode, ddx = (xb - xa) * R.dxm, ddy = (yb - ya) * R.dym, L = Math.sqrt(ddx * ddx + ddy * ddy);
  if (L < 1e-6) { return 0; }
  var n = Math.max(1, Math.ceil(L / COST.mostra)), h = L / n, tot = 0, za = altB(R, xa, ya);
  for (var s = 1; s <= n; s++) {
    var t = s / n, x = xa + (xb - xa) * t, y = ya + (yb - ya) * t, zb = altB(R, x, y);
    var tm = (s - 0.5) / n, p = penA(R, xa + (xb - xa) * tm, ya + (yb - ya) * tm);
    if (p === Infinity) { return Infinity; }
    var dz = zb - za;
    if (dz !== dz) { return Infinity; }
    tot += Math.sqrt(h * h + dz * dz) * multPendent(mode, dz / h) * p;
    za = zb;
  }
  return tot * fac;
}

// ---------------------------------------------------------------------------------------------------------------------
// Graf OSM de la regió: vèrtexs (els compartits es fusionen per coordenades enteres) + vèrtexs de densificació
// ---------------------------------------------------------------------------------------------------------------------
function fesGrafOsm(R, vies) {
  var idx = R.idx, mode = R.mode, W = R.W, H = R.H;
  var px = [], py = [], la = [], lo = [], sint = [], clau = new Map();
  var eA = [], eB = [], eCab = [], eCba = [];
  var vistes = new Set(), facMin = Infinity;
  function pxDe(lat, lon) { return [(lon - idx.oest) / idx.pas_lon - R.x0, (idx.nord - lat) / idx.pas_lat - R.y0]; }
  function dins(x, y) { return x >= 1 && y >= 1 && x < W - 1 && y < H - 1; }
  function node(a, b, sintetic, lat, lon) {
    var k = a * 1e6 + b;
    if (!sintetic) { var e = clau.get(k); if (e !== undefined) { return e; } }
    if (lat === undefined) { lat = a / 1e5; lon = b / 1e5; }
    var p = pxDe(lat, lon), id = px.length;
    px.push(p[0]); py.push(p[1]); la.push(lat); lo.push(lon); sint.push(sintetic ? 1 : 0);
    if (!sintetic) { clau.set(k, id); }
    return id;
  }
  function aresta(u, v, fac, terr) {
    var xa = px[u], ya = py[u], xb = px[v], yb = py[v];
    var ddx = (xb - xa) * R.dxm, ddy = (yb - ya) * R.dym, h = Math.sqrt(ddx * ddx + ddy * ddy);
    if (h < 0.01) { h = 0.01; }
    var dz = altB(R, xb, yb) - altB(R, xa, ya);
    if (dz !== dz) { return; }
    var L3 = Math.sqrt(h * h + dz * dz), p = 1;
    if (terr) {
      // pendent del vessant sota el camí: el mínim de la cel·la i les 8 veïnes (el camí sol passar per la línia més suau i
      // la posició d'una cel·la de 30 m del GLO-30 té una incertesa d'aquest ordre)
      var mi = Math.floor((xa + xb) / 2), mj = Math.floor((ya + yb) / 2);
      p = Infinity;
      for (var dj = -1; dj <= 1; dj++) { for (var di = -1; di <= 1; di++) { var pp = penA(R, mi + di, mj + dj); if (pp < p) { p = pp; } } }
      if (p === Infinity) { p = multTerreny(mode, 89); if (p === Infinity) { return; } }
    }
    eA.push(u); eB.push(v);
    eCab.push(L3 * multPendent(mode, dz / h) * p * fac);
    eCba.push(L3 * multPendent(mode, -dz / h) * p * fac);
  }
  var terr = COST[mode].terrenyCami;
  for (var w = 0; w < vies.length; w++) {
    var via = vies[w];
    if (vistes.has(via.id)) { continue; }
    vistes.add(via.id);
    var fac = factorVia(mode, via.cls, via.sac);
    if (fac == null) { continue; }
    var prev = -1, n = via.la.length;
    for (var k = 0; k < n; k++) {
      var lat = via.la[k] / 1e5, lon = via.lo[k] / 1e5, p = pxDe(lat, lon), d = dins(p[0], p[1]);
      var cur = d ? node(via.la[k], via.lo[k], false) : -1;
      if (prev >= 0 && cur >= 0) {
        if (fac < facMin) { facMin = fac; }
        var ddx = (px[cur] - px[prev]) * R.dxm, ddy = (py[cur] - py[prev]) * R.dym, L = Math.sqrt(ddx * ddx + ddy * ddy);
        var m = Math.ceil(L / COST.densifica), a = prev;
        for (var s = 1; s < m; s++) {
          var t = s / m, la1 = la[prev] + (la[cur] - la[prev]) * t, lo1 = lo[prev] + (lo[cur] - lo[prev]) * t;
          var b = node(0, 0, true, la1, lo1);
          aresta(a, b, fac, terr); a = b;
        }
        aresta(a, cur, fac, terr);
      }
      prev = cur;
    }
  }
  var M = px.length;
  return {
    M: M, px: Float64Array.from(px), py: Float64Array.from(py), la: Float64Array.from(la), lo: Float64Array.from(lo), sint: Uint8Array.from(sint),
    eA: eA, eB: eB, eCab: eCab, eCba: eCba, facMin: facMin
  };
}

// Llista d'adjacència compacta (CSR) a partir de parelles
function csr(n, from, to, cost) {
  var st = new Int32Array(n + 1), i;
  for (i = 0; i < from.length; i++) { st[from[i] + 1]++; }
  for (i = 0; i < n; i++) { st[i + 1] += st[i]; }
  var pos = st.slice(0, n), T = new Int32Array(from.length), C = new Float64Array(from.length);
  for (i = 0; i < from.length; i++) { var p = pos[from[i]]++; T[p] = to[i]; C[p] = cost[i]; }
  return { st: st, to: T, c: C };
}

// 16 veïns: (di, dj) i les cel·les intermèdies dels salts de cavall
var VEINS = (function () {
  var v = [];
  for (var dj = -2; dj <= 2; dj++) {
    for (var di = -2; di <= 2; di++) {
      var a = Math.abs(di), b = Math.abs(dj);
      if ((a <= 1 && b <= 1 && (a || b)) || (a === 2 && b === 1) || (a === 1 && b === 2)) {
        var mid = null;
        if (a === 2) { mid = [[Math.sign(di), 0], [Math.sign(di), dj]]; }
        if (b === 2) { mid = [[0, Math.sign(dj)], [di, Math.sign(dj)]]; }
        v.push([di, dj, mid]);
      }
    }
  }
  return v;
})();

// ---------------------------------------------------------------------------------------------------------------------
// A* d'un punt a un altre dins la regió (coordenades de píxel relatives). Retorna {cami:[{x,y,osm}], cost} o null.
// Nodes: 0..N-1 cel·les de la graella, N..N+M-1 vèrtexs OSM, N+M el destí (virtual).
// Les connexions graella ↔ OSM (cel·la del vèrtex i les 8 veïnes) es calculen quan s'expandeix el node (no es desen).
// ---------------------------------------------------------------------------------------------------------------------
function aEstrella(R, G, xa, ya, xb, yb) {
  var W = R.W, H = R.H, N = R.N, M = G.M, T = N + M, NT = T + 1, mode = R.mode, A = R.A, pen = R.pen, dxm = R.dxm, dym = R.dym;
  var fora = COST[mode].fora, radi = COST.radiUsuari, gpx = G.px, gpy = G.py;
  var hmin = multPendentMin(mode) * Math.min(fora, G.facMin);
  // Les cel·les dels punts de l'usuari i les veïnes no poden ser prohibides (si no, no s'hi podria arribar)
  [[xa, ya], [xb, yb]].forEach(function (q) {
    for (var dj = -1; dj <= 1; dj++) {
      for (var di = -1; di <= 1; di++) {
        var i = Math.floor(q[0]) + di, j = Math.floor(q[1]) + dj;
        if (i >= 0 && j >= 0 && i < W && j < H && A[j * W + i] === A[j * W + i] && !(pen[j * W + i] < 50)) { pen[j * W + i] = 50; }
      }
    }
  });
  // Vèrtexs OSM per cel·la (CSR) i altitud de cada vèrtex
  var vc = new Int32Array(M), cst = new Int32Array(N + 1), Z = new Float64Array(M), v;
  for (v = 0; v < M; v++) { vc[v] = Math.floor(gpy[v]) * W + Math.floor(gpx[v]); cst[vc[v] + 1]++; Z[v] = altB(R, gpx[v], gpy[v]); }
  for (v = 0; v < N; v++) { cst[v + 1] += cst[v]; }
  var cpos = cst.slice(0, N), cv = new Int32Array(M);
  for (v = 0; v < M; v++) { cv[cpos[vc[v]]++] = v; }
  // Arestes de les vies (CSR per vèrtex)
  var of = [], ot = [], oc = [];
  for (var e = 0; e < G.eA.length; e++) {
    of.push(G.eA[e]); ot.push(N + G.eB[e]); oc.push(G.eCab[e]);
    of.push(G.eB[e]); ot.push(N + G.eA[e]); oc.push(G.eCba[e]);
  }
  var osmAdj = csr(M, of, ot, oc), ost = osmAdj.st, oto = osmAdj.to, oco = osmAdj.c;
  // Cost d'una connexió curta cel·la c ↔ vèrtex v (fora de camí, pendent del tram i terreny de la cel·la)
  function conn(c, v, capV) {
    var ci = c % W, cj = (c - ci) / W, ddx = (gpx[v] - ci - 0.5) * dxm, ddy = (gpy[v] - cj - 0.5) * dym;
    var h = Math.sqrt(ddx * ddx + ddy * ddy); if (h < 1) { h = 1; }
    var dz = capV ? Z[v] - A[c] : A[c] - Z[v];
    if (dz !== dz) { return Infinity; }
    return Math.sqrt(h * h + dz * dz) * multPendent(mode, dz / h) * pen[c] * fora;
  }
  // Destí: node virtual T, des de la cel·la del punt final i dels vèrtexs OSM a < 60 m
  function enganxa(x, y, cap) {   // cost de fora de camí, mai infinit (el punt l'ha posat l'usuari)
    var cR = cap ? costRecta(R, x, y, xb, yb, fora) : costRecta(R, xa, ya, x, y, fora);
    var ddx = (cap ? xb - x : x - xa) * dxm, ddy = (cap ? yb - y : y - ya) * dym;
    return Math.min(cR, Math.sqrt(ddx * ddx + ddy * ddy) * fora * 10);
  }
  var bi = Math.floor(xb), bj = Math.floor(yb), tCel = bj * W + bi, tCelCost = enganxa(bi + 0.5, bj + 0.5, true);
  var tOsm = new Float64Array(M).fill(Infinity);
  var g = new Float64Array(NT).fill(Infinity), par = new Int32Array(NT).fill(-1), tanc = new Uint8Array(NT);
  var heap = new Heap(1 << 14);
  function hc(x, y) { var ddx = (xb - x) * dxm, ddy = (yb - y) * dym; return Math.sqrt(ddx * ddx + ddy * ddy) * hmin; }
  var ai = Math.floor(xa), aj = Math.floor(ya), s0 = aj * W + ai;
  g[s0] = enganxa(ai + 0.5, aj + 0.5, false); par[s0] = -2;
  heap.push(g[s0] + hc(ai + 0.5, aj + 0.5), s0);
  for (v = 0; v < M; v++) {
    var dx1 = (gpx[v] - xa) * dxm, dy1 = (gpy[v] - ya) * dym;
    if (dx1 * dx1 + dy1 * dy1 <= radi * radi) {
      var c0 = enganxa(gpx[v], gpy[v], false);
      if (c0 < g[N + v]) { g[N + v] = c0; par[N + v] = -2; heap.push(c0 + hc(gpx[v], gpy[v]), N + v); }
    }
    var dx2 = (gpx[v] - xb) * dxm, dy2 = (gpy[v] - yb) * dym;
    if (dx2 * dx2 + dy2 * dy2 <= radi * radi) { tOsm[v] = enganxa(gpx[v], gpy[v], true); }
  }
  // Veïns de la graella precalculats
  var nv = VEINS.length, vOff = new Int32Array(nv), vDi = new Int32Array(nv), vDj = new Int32Array(nv), vH = new Float64Array(nv);
  var vM1 = new Int32Array(nv), vM2 = new Int32Array(nv), vMid = new Uint8Array(nv), q;
  for (q = 0; q < nv; q++) {
    var V = VEINS[q];
    vDi[q] = V[0]; vDj[q] = V[1]; vOff[q] = V[1] * W + V[0];
    vH[q] = Math.sqrt(V[0] * V[0] * dxm * dxm + V[1] * V[1] * dym * dym);
    if (V[2]) { vMid[q] = 1; vM1[q] = V[2][0][1] * W + V[2][0][0]; vM2[q] = V[2][1][1] * W + V[2][1][0]; }
  }
  var expand = 0, k, k1, nc, w, di3, dj3, c3;
  while (heap.len) {
    var u = heap.pop();
    if (tanc[u]) { continue; }
    tanc[u] = 1;
    if (u === T) { break; }
    expand++;
    var gu = g[u];
    if (u < N) {
      if (u === tCel) { nc = gu + tCelCost; if (nc < g[T]) { g[T] = nc; par[T] = u; heap.push(nc, T); } }
      var ui = u % W, uj = (u - ui) / W, pu = pen[u], zu = A[u];
      if (pu === Infinity) { continue; }
      for (q = 0; q < nv; q++) {
        var ni = ui + vDi[q], nj = uj + vDj[q];
        if (ni < 0 || nj < 0 || ni >= W || nj >= H) { continue; }
        w = u + vOff[q];
        if (tanc[w]) { continue; }
        var pw = pen[w];
        if (pw === Infinity) { continue; }
        var pm;
        if (vMid[q]) {
          var p1 = pen[u + vM1[q]], p2 = pen[u + vM2[q]];
          if (p1 === Infinity || p2 === Infinity) { continue; }
          pm = (pu + pw + p1 + p2) * 0.25;
        } else { pm = (pu + pw) * 0.5; }
        var h = vH[q], dz = A[w] - zu;
        nc = gu + Math.sqrt(h * h + dz * dz) * multPendent(mode, dz / h) * pm * fora;
        if (nc < g[w]) { g[w] = nc; par[w] = u; heap.push(nc + hc(ni + 0.5, nj + 0.5), w); }
      }
      // vèrtexs OSM de la cel·la i de les 8 veïnes
      if (M) {
        for (dj3 = -1; dj3 <= 1; dj3++) {
          if (uj + dj3 < 0 || uj + dj3 >= H) { continue; }
          for (di3 = -1; di3 <= 1; di3++) {
            if (ui + di3 < 0 || ui + di3 >= W) { continue; }
            c3 = u + dj3 * W + di3;
            for (k = cst[c3], k1 = cst[c3 + 1]; k < k1; k++) {
              v = cv[k]; w = N + v;
              if (tanc[w]) { continue; }
              nc = gu + conn(u, v, true);
              if (nc < g[w]) { g[w] = nc; par[w] = u; heap.push(nc + hc(gpx[v], gpy[v]), w); }
            }
          }
        }
      }
    } else {
      var o = u - N;
      if (tOsm[o] < Infinity) { nc = gu + tOsm[o]; if (nc < g[T]) { g[T] = nc; par[T] = u; heap.push(nc, T); } }
      for (k = ost[o], k1 = ost[o + 1]; k < k1; k++) {
        w = oto[k];
        if (tanc[w]) { continue; }
        nc = gu + oco[k];
        if (nc < g[w]) { g[w] = nc; par[w] = u; heap.push(nc + hc(gpx[w - N], gpy[w - N]), w); }
      }
      // cel·les veïnes
      var oc0 = vc[o], oi = oc0 % W, oj = (oc0 - oi) / W;
      for (dj3 = -1; dj3 <= 1; dj3++) {
        if (oj + dj3 < 0 || oj + dj3 >= H) { continue; }
        for (di3 = -1; di3 <= 1; di3++) {
          if (oi + di3 < 0 || oi + di3 >= W) { continue; }
          w = oc0 + dj3 * W + di3;
          if (tanc[w] || pen[w] === Infinity) { continue; }
          nc = gu + conn(w, o, false);
          if (nc < g[w]) { g[w] = nc; par[w] = u; heap.push(nc + hc(oi + di3 + 0.5, oj + dj3 + 0.5), w); }
        }
      }
    }
  }
  if (!(g[T] < Infinity)) { return null; }
  var nodes = [];
  for (var x = par[T]; x >= 0; x = par[x]) { nodes.push(x); }
  nodes.reverse();
  var out = [{ x: xa, y: ya, osm: -1 }];
  for (var n = 0; n < nodes.length; n++) {
    var z = nodes[n];
    if (z < N) { out.push({ x: z % W + 0.5, y: (z - (z % W)) / W + 0.5, osm: -1 }); } else { out.push({ x: gpx[z - N], y: gpy[z - N], osm: z - N }); }
  }
  out.push({ x: xb, y: yb, osm: -1 });
  return { cami: out, cost: g[T], expand: expand };
}

// Estira una línia de fora de camí: de cada punt, salta al més llunyà que es veu en recta sense que el cost pugi més d'un 3 %
function estira(R, P) {
  var n = P.length;
  if (n < 3) { return P; }
  var fora = COST[R.mode].fora, C = new Float64Array(n);
  for (var k = 1; k < n; k++) { C[k] = C[k - 1] + costRecta(R, P[k - 1].x, P[k - 1].y, P[k].x, P[k].y, fora); }
  var out = [P[0]], i = 0, LOOK = 60;
  while (i < n - 1) {
    var best = i + 1;
    for (var j = i + 2; j < n && j <= i + LOOK; j++) {
      if (!(C[j] - C[i] < Infinity)) { break; }
      var lc = costRecta(R, P[i].x, P[i].y, P[j].x, P[j].y, fora);
      if (lc <= (C[j] - C[i]) * (1 + COST.estira) + 1e-9) { best = j; }
    }
    out.push(P[best]); i = best;
  }
  return out;
}
// Chaikin (1974): talla les cantonades; els extrems queden fixos
function chaikin(P, it) {
  for (var r = 0; r < it; r++) {
    if (P.length < 3) { return P; }
    var Q = [P[0]];
    for (var k = 0; k < P.length - 1; k++) {
      var a = P[k], b = P[k + 1];
      if (k > 0) { Q.push({ x: 0.75 * a.x + 0.25 * b.x, y: 0.75 * a.y + 0.25 * b.y, osm: -1 }); }
      if (k < P.length - 2) { Q.push({ x: 0.25 * a.x + 0.75 * b.x, y: 0.25 * a.y + 0.75 * b.y, osm: -1 }); }
    }
    Q.push(P[P.length - 1]);
    P = Q;
  }
  return P;
}

// Converteix el camí d'A* en un tram de sortida: subtrams 'cami' (geometria OSM) i 'fora' (estirat i suavitzat)
function fesTram(R, G, res, A, B) {
  var P = res.cami, n = P.length, idx = R.idx;
  // aresta k (P[k] → P[k+1]) per camí si els dos extrems són vèrtexs OSM (només hi ha arestes OSM-OSM a les vies)
  var runs = [];
  for (var k = 0; k < n - 1; k++) {
    var f = (P[k].osm >= 0 && P[k + 1].osm >= 0) ? 'cami' : 'fora';
    if (runs.length && runs[runs.length - 1].font === f) { runs[runs.length - 1].b = k + 1; } else { runs.push({ font: f, a: k, b: k + 1 }); }
  }
  var punts = [], font = [], distCami = 0, dist = 0;
  function ll(p) {
    if (p.osm >= 0) { return [G.la[p.osm], G.lo[p.osm]]; }
    return [idx.nord - (p.y + R.y0) * idx.pas_lat, idx.oest + (p.x + R.x0) * idx.pas_lon];
  }
  for (var r = 0; r < runs.length; r++) {
    var run = runs[r], seg = P.slice(run.a, run.b + 1);
    if (run.font === 'fora') {
      seg = chaikin(estira(R, seg), COST.chaikin);
    } else {
      seg = seg.filter(function (p, i) { return i === 0 || i === seg.length - 1 || !G.sint[p.osm]; });
    }
    var i0 = punts.length ? punts.length - 1 : 0;
    for (var s = punts.length ? 1 : 0; s < seg.length; s++) { punts.push(ll(seg[s])); }
    // el primer i l'últim punt són exactament els de l'usuari
    font.push({ i0: i0, i1: punts.length - 1, font: run.font });
  }
  if (punts.length) { punts[0] = [A.lat, A.lon]; punts[punts.length - 1] = [B.lat, B.lon]; }
  // distància total i per camí
  for (var t = 0; t < font.length; t++) {
    for (var q = font[t].i0; q < font[t].i1; q++) {
      var d = distM(punts[q], punts[q + 1]);
      dist += d;
      if (font[t].font === 'cami') { distCami += d; }
    }
  }
  punts = punts.map(function (p) { return [Math.round(p[0] * 1e6) / 1e6, Math.round(p[1] * 1e6) / 1e6]; });
  return { punts: punts, font: font, dist: Math.round(dist), distCami: Math.round(distCami) };
}
function distM(a, b) {
  var dy = (b[0] - a[0]) * 110574, dx = (b[1] - a[1]) * 111320 * Math.cos((a[0] + b[0]) * Math.PI / 360);
  return Math.sqrt(dx * dx + dy * dy);
}
function recta(A, B) {
  return { punts: [[A.lat, A.lon], [B.lat, B.lon]], font: [{ i0: 0, i1: 1, font: 'recte' }], dist: Math.round(distM([A.lat, A.lon], [B.lat, B.lon])), distCami: 0 };
}

// ---------------------------------------------------------------------------------------------------------------------
// Font de dades: {idx (relleu/index.json), idxCamins (camins/index.json o null), peca(k) → Promise<{w, alt}|null>,
//                 camins(k) → Promise<vies de llegeixCamins (o [])>, cauTrams: Map opcional}.
//                 Les implementa el worker (fetch) o la prova (Node + sharp).
// ---------------------------------------------------------------------------------------------------------------------
function encaminaTram(font, A, B, mode, avisos) {
  var idx = font.idx, d = distM([A.lat, A.lon], [B.lat, B.lon]);
  if (d > COST.distMax) {
    return Promise.reject(new Error('El tram fa ' + (d / 1000).toFixed(1).replace('.', ',') + ' km en línia recta: massa llarg per traçar-lo automàticament (màxim ' + COST.distMax / 1000 + ' km). Afegeix punts intermedis.'));
  }
  var xa = (A.lon - idx.oest) / idx.pas_lon, ya = (idx.nord - A.lat) / idx.pas_lat, xb = (B.lon - idx.oest) / idx.pas_lon, yb = (idx.nord - B.lat) / idx.pas_lat;
  if (xa < 0 || ya < 0 || xb < 0 || yb < 0 || xa >= idx.ample || xb >= idx.ample || ya >= idx.alt || yb >= idx.alt) {
    return Promise.reject(new Error('Punt fora de la zona del relleu (Pirineu i Prepirineu de Catalunya).'));
  }
  function prova(marge, intent) {
    var latc = (A.lat + B.lat) / 2, mx = marge / (idx.pas_lon * 111320 * Math.cos(latc * Math.PI / 180)), my = marge / (idx.pas_lat * 110574);
    var x0 = Math.max(0, Math.floor(Math.min(xa, xb) - mx)), x1 = Math.min(idx.ample, Math.ceil(Math.max(xa, xb) + mx));
    var y0 = Math.max(0, Math.floor(Math.min(ya, yb) - my)), y1 = Math.min(idx.alt, Math.ceil(Math.max(ya, yb) + my));
    var claus = clausCaixa(idx, x0, y0, x1 - 1, y1 - 1);
    var ambCamins = font.idxCamins ? claus.filter(function (k) { return font.idxCamins.peces.indexOf(k) >= 0; }) : [];
    return Promise.all([
      Promise.all(claus.map(function (k) { return idx.peces.indexOf(k) >= 0 ? font.peca(k) : Promise.resolve(null); })),
      Promise.all(ambCamins.map(function (k) { return font.camins(k).catch(function () { return null; }); }))
    ]).then(function (r) {
      var peces = {}, P = idx.peca;
      claus.forEach(function (k, i) { peces[k] = r[0][i]; });
      var altPix = function (x, y) {
        var p = peces[Math.floor(y / P) + '_' + Math.floor(x / P)];
        return p ? p.alt[(y % P) * p.w + (x % P)] : null;
      };
      var vies = [];
      r[1].forEach(function (t) { if (t) { vies = vies.concat(t); } });
      if (intent === 0 && !vies.length) { avisos.push('sense-camins'); }
      var t0 = ara();
      var R = fesRegio(idx, altPix, x0, y0, x1, y1, mode);
      var G = fesGrafOsm(R, vies);
      var res = aEstrella(R, G, xa - x0, ya - y0, xb - x0, yb - y0);
      if (!res) {
        if (intent === 0) { return prova(marge * 2, 1); }
        throw new Error('No s\'ha trobat cap pas entre aquests punts sense terreny prohibit (> ' + (COST[mode].terreny.max || COST[mode].terreny.dret) + '°). Prova amb punts intermedis o el mode a mà.');
      }
      var tram = fesTram(R, G, res, A, B);
      tram.ms = Math.round(ara() - t0); tram.expand = res.expand; tram.cel = R.N; tram.vtx = G.M;
      return tram;
    });
  }
  return prova(Math.max(COST.margeMin, COST.margeFrac * d), 0);
}
function ara() { return (typeof performance !== 'undefined' ? performance : Date).now(); }

function encaminaRuta(font, punts, mode, camins) {
  var avisos = [], trams = [];
  mode = mode === 'peu' ? 'peu' : 'esqui';
  var cadena = Promise.resolve();
  punts.slice(1).forEach(function (B, i) {
    var A = punts[i];
    cadena = cadena.then(function () {
      if (!camins) { trams.push(recta(A, B)); return; }
      // cau de trams: en afegir o moure un punt, els altres trams no es tornen a calcular
      var clau = mode + '|' + A.lat + ',' + A.lon + '|' + B.lat + ',' + B.lon, cau = font.cauTrams;
      if (cau && cau.has(clau)) { var c = cau.get(clau); trams.push(c.tram); c.avisos.forEach(function (a) { avisos.push(a); }); return; }
      var av = [];
      return encaminaTram(font, A, B, mode, av).then(function (t) {
        trams.push(t); av.forEach(function (a) { avisos.push(a); });
        if (cau) { cau.set(clau, { tram: t, avisos: av }); while (cau.size > 100) { cau.delete(cau.keys().next().value); } }
      });
    });
  });
  return cadena.then(function () {
    return { trams: trams, avisos: avisos.filter(function (a, i) { return avisos.indexOf(a) === i; }) };
  });
}

// =====================================================================================================================
// Worker
// =====================================================================================================================
if (typeof self !== 'undefined' && typeof importScripts === 'function') {
  (function () {
    var cau = { base: null, idx: null, idxCamins: undefined, peces: new Map(), camins: new Map(), trams: new Map() };
    var MAX_PECES = 60;   // ~ 60 × 512² × 2 B = 31 MB com a màxim
    function url(p) { return new URL(cau.base + p, self.location.href).href; }
    function json(p) { return fetch(url(p)).then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); }); }
    function peca(k) {
      var p = cau.peces.get(k);
      if (p) { cau.peces.delete(k); cau.peces.set(k, p); return p; }   // LRU
      p = fetch(url('dades/relleu/r_' + k + '.webp')).then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.blob(); })
        .then(function (b) { return createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); })
        .then(function (im) {
          var c = new OffscreenCanvas(im.width, im.height), cx = c.getContext('2d', { willReadFrequently: true });
          cx.drawImage(im, 0, 0);
          var d = cx.getImageData(0, 0, im.width, im.height).data, alt = new Int16Array(im.width * im.height);
          for (var i = 0; i < alt.length; i++) { alt[i] = d[i * 4] * 256 + d[i * 4 + 1]; }
          var w = im.width;   // abans de close(): després, width val 0
          if (im.close) { im.close(); }
          return { w: w, alt: alt };
        })
        .catch(function () { cau.peces.delete(k); return null; });
      cau.peces.set(k, p);
      while (cau.peces.size > MAX_PECES) { cau.peces.delete(cau.peces.keys().next().value); }
      return p;
    }
    function camins(k) {
      var p = cau.camins.get(k);
      if (!p) {
        p = fetch(url('dades/camins/c_' + k + '.json')).then(function (r) { if (!r.ok) { return null; } return r.json(); })
          .then(llegeixCamins).catch(function () { return []; });
        cau.camins.set(k, p);
      }
      return p;
    }
    function prepara(base) {
      if (cau.base !== base) { cau.base = base; cau.idx = null; cau.idxCamins = undefined; cau.peces.clear(); cau.camins.clear(); cau.trams.clear(); }
      return Promise.all([
        cau.idx || (cau.idx = json('dades/relleu/index.json').catch(function (e) { cau.idx = null; throw e; })),
        cau.idxCamins !== undefined ? cau.idxCamins : (cau.idxCamins = json('dades/camins/index.json').catch(function () { return null; }))
      ]).then(function (r) { return { idx: r[0], idxCamins: r[1], peca: peca, camins: camins, cauTrams: cau.trams }; });
    }
    var cua = Promise.resolve();
    self.onmessage = function (e) {
      var d = e.data || {};
      if (d.tipus !== 'ruta') { return; }
      cua = cua.then(function () {
        var punts = (d.punts || []).map(function (p) { return { lat: +p.lat, lon: +p.lon }; });
        if (punts.length < 2) { return self.postMessage({ tipus: 'ruta', id: d.id, ok: true, trams: [], avisos: [] }); }
        var feina = d.camins === false ? Promise.resolve({ idx: null }) : prepara(d.base || '');
        return feina.then(function (font) { return encaminaRuta(font, punts, d.mode, d.camins !== false); })
          .then(function (r) { self.postMessage({ tipus: 'ruta', id: d.id, ok: true, trams: r.trams, avisos: r.avisos }); })
          .catch(function (err) { self.postMessage({ tipus: 'ruta', id: d.id, ok: false, error: String(err && err.message || err) }); });
      });
    };
  })();
}

var API = {
    COST: COST, multPendent: multPendent, multTerreny: multTerreny, factorVia: factorVia, llegeixCamins: llegeixCamins, Heap: Heap,
    fesRegio: fesRegio, fesGrafOsm: fesGrafOsm, aEstrella: aEstrella, estira: estira, chaikin: chaikin, fesTram: fesTram,
    costRecta: costRecta, encaminaTram: encaminaTram, encaminaRuta: encaminaRuta, recta: recta, distM: distM, clausCaixa: clausCaixa
};
if (typeof module !== 'undefined') { module.exports = API; }
})();
