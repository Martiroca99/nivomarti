// Línies de gruix al mapa «Gruix de neu» (gruix.js, botó «Línies»): com les corbes de nivell, però de centímetres de neu.
// No calculen res de nou: surten dels mateixos valors que pinten el mapa.
//   1. Es fa la mitjana de cada punt amb el seu entorn (gaussiana d'1 km o més; el terreny sense neu hi compta com a 0). El gruix de cada
//      punt canvia molt en pocs metres i una línia que ho seguís tot semblaria més exacta del que és. Amb el mapa lluny, l'entorn és
//      més gran (SIGMES) i surten menys línies i més llises, com en un mapa topogràfic d'escala petita. Més lluny de LLUNY_KM per
//      píxel no se'n dibuixen: entre els punts de les estacions no hi cabrien els números, i una línia sense número no diu res.
//   2. S'hi busca per on passa cada nivell (marching squares) i es treuen els bocins més curts de LLARG vegades l'entorn.
// Nivells: 25, 50, 100 i 200 cm. Cada salt és més gran que l'error mitjà del mapa a les dues línies que separa (amagant cada estació,
// hiverns 2021-2026: 17, 24, 30 i 44 cm); amb línies cada 10 o 20 cm es dibuixaria soroll. Es refà amb qualitat/gruix/linies_error.js.
// El nucli (GruixLinies.nucli) no toca la pàgina: el comprova .github/scripts/prova_linies.js.
(function (arrel) {
  'use strict';
  var NIVELLS = [25, 50, 100, 200], CELLA_KM = 0.3, SIGMES = [1, 1.5, 2], LLUNY_KM = 0.28, LLARG = 7;

  // =================== NUCLI ===================
  // Mitjana gaussiana de les cel·les bones, sense comptar les de fora de l'àmbit (separable; el radi arriba a 2,5 sigmes)
  function suavitza(suma, pes, w, h, sigma) {
    var r = Math.ceil(2.5 * sigma), k = [], i, x, y;
    for (i = -r; i <= r; i++) { k.push(Math.exp(-i * i / (2 * sigma * sigma))); }
    function passa(a, dx) {
      var o = new Float32Array(w * h);
      for (y = 0; y < h; y++) { for (x = 0; x < w; x++) {
        var s = 0, p = dx ? x : y, n = dx ? w : h, j = Math.max(-r, -p), fi = Math.min(r, n - 1 - p), q = y * w + x, pas = dx ? 1 : w;
        for (; j <= fi; j++) { s += a[q + j * pas] * k[j + r]; }
        o[q] = s;
      } }
      return o;
    }
    var S = passa(passa(suma, true), false), P = passa(passa(pes, true), false), f = new Float32Array(w * h);
    for (i = 0; i < f.length; i++) { f[i] = pes[i] > 0 ? S[i] / P[i] : NaN; }
    return f;
  }
  // sigma: km. m: {val (cm), inf (4 bits baixos: zona; 0, fora de l'àmbit), w, h, km (amplada d'un píxel)}. Torna el camp suavitzat, en cel·les de n píxels
  function camp(m, sigma) {
    var n = Math.max(1, Math.round(CELLA_KM / m.km)), w = Math.ceil(m.w / n), h = Math.ceil(m.h / n), suma = new Float32Array(w * h), pes = new Float32Array(w * h);
    for (var y = 0, i = 0; y < m.h; y++) { var o = (y / n | 0) * w; for (var x = 0; x < m.w; x++, i++) { if (m.inf[i] & 15) { var q = o + (x / n | 0); suma[q] += m.val[i]; pes[q]++; } } }
    return { f: suavitza(suma, pes, w, h, sigma / (m.km * n)), w: w, h: h, n: n };
  }
  // Línies d'un nivell: [[x, y], …] en cel·les (el centre de la primera és 0, 0). On falta una cantonada, la línia s'acaba
  function linies(c, nivell) {
    var w = c.w, h = c.h, f = c.f, veins = {}, pt = {};
    function tall(a, b, xa, ya, xb, yb) {   // punt de l'aresta a-b, amb un nom únic perquè els trossos veïns s'hi trobin
      var id = a * 2 + (b - a === 1 ? 0 : 1);
      if (!pt[id]) { var t = (nivell - f[a]) / (f[b] - f[a]); pt[id] = [xa + (xb - xa) * t, ya + (yb - ya) * t]; veins[id] = []; }
      return id;
    }
    for (var y = 0; y < h - 1; y++) { for (var x = 0; x < w - 1; x++) {
      var a = y * w + x, b = a + 1, d = a + w, e = d + 1;
      if (isNaN(f[a] + f[b] + f[d] + f[e])) { continue; }
      var A = f[a] >= nivell, B = f[b] >= nivell, D = f[d] >= nivell, E = f[e] >= nivell, t = [];
      if (A === B && B === D && D === E) { continue; }
      if (A !== B) { t.push(tall(a, b, x, y, x + 1, y)); }
      if (B !== E) { t.push(tall(b, e, x + 1, y, x + 1, y + 1)); }
      if (D !== E) { t.push(tall(d, e, x, y + 1, x + 1, y + 1)); }
      if (A !== D) { t.push(tall(a, d, x, y, x, y + 1)); }
      if (t.length === 4 && ((f[a] + f[b] + f[d] + f[e]) / 4 >= nivell) !== A) { t = [t[0], t[3], t[1], t[2]]; }   // sella: el valor del mig diu quins costats es toquen
      for (var i = 0; i < t.length; i += 2) { veins[t[i]].push(t[i + 1]); veins[t[i + 1]].push(t[i]); }
    } }
    var out = [];
    function segueix(id) {
      var l = [pt[id]], ara = id, seg;
      while ((seg = veins[ara].pop()) !== undefined) { veins[seg].splice(veins[seg].indexOf(ara), 1); l.push(pt[seg]); ara = seg; }
      out.push(l);
    }
    var tots = Object.keys(veins).map(Number);
    tots.forEach(function (id) { if (veins[id].length === 1) { segueix(id); } });   // primer les obertes, des d'una punta
    tots.forEach(function (id) { if (veins[id].length) { segueix(id); } });
    return out;
  }
  function llarg(l) { var s = 0; for (var i = 1; i < l.length; i++) { s += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); } return s; }
  function arrodoneix(l) {   // talla les cantonades (Chaikin), dues vegades; les puntes no es mouen
    for (var v = 0; v < 2; v++) {
      var tancada = l.length > 3 && l[0] === l[l.length - 1], o = tancada ? [] : [l[0]];
      for (var i = 0; i < l.length - 1; i++) {
        var a = l[i], b = l[i + 1];
        o.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
      }
      o.push(tancada ? o[0] : l[l.length - 1]);
      l = o;
    }
    return l;
  }
  // Totes les línies: [{cm, km, l: [[x, y], …]}], amb x i y de 0 a 1 dins de la imatge del mapa
  function tot(m, sigma) {
    var c = camp(m, sigma), kc = m.km * c.n, out = [];
    NIVELLS.forEach(function (cm) {
      linies(c, cm).forEach(function (l) {
        var km = llarg(l) * kc; if (km < LLARG * sigma) { return; }
        out.push({ cm: cm, km: km, l: arrodoneix(l).map(function (p) { return [(p[0] + 0.5) * c.n / m.w, (p[1] + 0.5) * c.n / m.h]; }) });
      });
    });
    return out;
  }
  var nucli = { NIVELLS: NIVELLS, SIGMES: SIGMES, camp: camp, linies: linies, tot: tot };
  if (typeof module !== 'undefined' && module.exports) { module.exports = nucli; return; }

  // =================== DIBUIX ===================
  var TINTA = '#071536';
  var grup = null, mapa = null, font = null, sigmaAra = 0, fetes = {}, dades = [], retols = [], Linia = null, espera = 0;
  function mercY(lat) { return Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)); }
  function amaga() {
    if (!mapa) { return; }
    mapa.off('moveend', repassa); clearTimeout(espera);
    if (grup) { grup.remove(); grup = null; }
    treuRetols(); dades = []; fetes = {}; font = null; mapa = null; sigmaAra = 0;
  }
  function treuRetols() { retols.forEach(function (r) { r.remove(); }); retols = []; }
  // o: {leaflet, limits, val, inf, w, h}
  function mostra(o) {
    var L = arrel.L;
    amaga(); mapa = o.leaflet; font = o;
    // Per sobre del gruix, per sota dels contorns de zones i de les estacions
    ['gruix-linies', 'gruix-num'].forEach(function (n, i) { if (!mapa.getPane(n)) { mapa.createPane(n).style.zIndex = 415 + i; mapa.getPane(n).style.pointerEvents = 'none'; } });
    // Leaflet arrodoneix els punts a píxels sencers i les corbes suaus surten dentades: aquí, amb decimals
    Linia = Linia || L.Polyline.extend({ _projectLatlngs: function (ll, fora, marc) {
      var m = this._map, q = m.getPixelOrigin();
      fora.push(ll.map(function (x) { var p = m.project(x).subtract(q); marc.extend(p); return p; }));
    } });
    repassa();
    mapa.on('moveend', repassa);   // també salta en canviar de zoom
  }
  // L'entorn que toca per a l'escala d'ara: uns 9 píxels, i mai menys d'1 km
  function repassa() {
    var b = mapa.getBounds(), kmPx = (b.getEast() - b.getWest()) * 82.1 / mapa.getSize().x, vol = 9 * kmPx;
    var s = SIGMES.filter(function (x) { return x >= vol * 0.85; })[0] || SIGMES[SIGMES.length - 1];
    if (kmPx > LLUNY_KM) { s = 0; }
    if (s !== sigmaAra) { sigmaAra = s; if (grup) { grup.remove(); grup = null; } dades = []; if (s) { pinta(s); } }
    treuRetols(); clearTimeout(espera); espera = setTimeout(retola, 150);   // quan els punts de les estacions ja són al seu lloc
  }
  function calcula(sigma) {
    var l = font.limits, y1 = mercY(l[1][0]), y0 = mercY(l[0][0]), L = arrel.L;
    return tot({ val: font.val, inf: font.inf, w: font.w, h: font.h, km: (l[1][1] - l[0][1]) * 82.1 / font.w }, sigma).map(function (d) {
      d.ll = d.l.map(function (p) { return L.latLng((2 * Math.atan(Math.exp(y1 - p[1] * (y1 - y0))) - Math.PI / 2) * 180 / Math.PI, l[0][1] + p[0] * (l[1][1] - l[0][1])); });
      return d;
    });
  }
  function pinta(sigma) {
    var L = arrel.L, svg = L.svg({ pane: 'gruix-linies', padding: 0.3 });
    dades = fetes[sigma] || (fetes[sigma] = calcula(sigma));
    grup = L.layerGroup();
    [true, false].forEach(function (vora) {
      dades.forEach(function (d) {
        var ample = 1.1 + 0.4 * NIVELLS.indexOf(d.cm);   // com més neu, més gruixuda
        new Linia(d.ll, { renderer: svg, interactive: false, smoothFactor: 0.4, color: vora ? '#fff' : TINTA, opacity: vora ? 0.5 : 0.95, weight: ample + (vora ? 2 : 0) }).addTo(grup);
      });
    });
    grup.addTo(mapa);
  }
  // Els números, sobre la línia i girats com ella: pocs, separats entre ells i lluny dels punts de les estacions
  var LLOC = 48, ENTRE = 64;
  function retola() {
    var L = arrel.L, mida = mapa.getSize(), posats = [], caixa = mapa.getContainer().getBoundingClientRect();
    treuRetols();
    var punts = [].map.call(mapa.getContainer().querySelectorAll('.leaflet-marker-pane .leaflet-marker-icon'), function (e) { var r = e.getBoundingClientRect(); return [(r.left + r.right) / 2 - caixa.left, (r.top + r.bottom) / 2 - caixa.top, r.width / 2 + 15]; });
    dades.slice().sort(function (a, b) { return b.cm - a.cm || b.km - a.km; }).forEach(function (d) {
      var p = d.ll.map(function (q) { return mapa.latLngToContainerPoint(q); }), s = [0], i;
      for (i = 1; i < p.length; i++) { s.push(s[i - 1] + p[i].distanceTo(p[i - 1])); }
      var total = s[s.length - 1]; if (total < 1.6 * LLOC) { return; }
      function a(t) { var k = 1; while (k < s.length - 1 && s[k] < t) { k++; } var f = s[k] > s[k - 1] ? (t - s[k - 1]) / (s[k] - s[k - 1]) : 0; return [p[k - 1].x + (p[k].x - p[k - 1].x) * f, p[k - 1].y + (p[k].y - p[k - 1].y) * f]; }
      var cand = [];
      for (var t = LLOC / 2; t < total - LLOC / 2; t += 12) {   // millor on la línia va recta i plana
        var c = a(t), u = a(t - 16), v = a(t + 16);
        if (c[0] < 24 || c[1] < 14 || c[0] > mida.x - 24 || c[1] > mida.y - 14) { continue; }
        cand.push({ c: c, recta: Math.hypot(v[0] - u[0], v[1] - u[1]) / 32 - 0.12 * Math.abs(v[1] - u[1]) / 32, ang: Math.atan2(v[1] - u[1], v[0] - u[0]) });
      }
      cand.sort(function (x, y) { return y.recta - x.recta; });
      var maxim = Math.max(1, Math.round(total / 420)), n = 0;
      for (i = 0; i < cand.length && n < maxim && cand[i].recta > 0.72; i++) {
        var q = cand[i].c;
        if (posats.some(function (z) { return Math.hypot(z[0] - q[0], z[1] - q[1]) < (z[2] === d.cm ? 2.5 * ENTRE : ENTRE); }) || punts.some(function (z) { return Math.hypot(z[0] - q[0], z[1] - q[1]) < z[2]; })) { continue; }
        var g = cand[i].ang * 180 / Math.PI; if (g > 90) { g -= 180; } else if (g < -90) { g += 180; }
        posats.push([q[0], q[1], d.cm]); n++;
        retols.push(L.marker(mapa.containerPointToLatLng(q), { pane: 'gruix-num', interactive: false, keyboard: false,
          icon: L.divIcon({ className: 'gx-num-linia', iconSize: [0, 0], html: '<span translate="no" style="position:absolute;font:800 12px/1 system-ui,sans-serif;color:' + TINTA + ';-webkit-text-stroke:4px #fff;paint-order:stroke;transform:translate(-50%,-50%) rotate(' + g.toFixed(1) + 'deg)">' + d.cm + '</span>' }) }).addTo(mapa));
      }
    });
  }
  arrel.GruixLinies = { nucli: nucli, mostra: mostra, amaga: amaga };
})(typeof window !== 'undefined' ? window : this);
