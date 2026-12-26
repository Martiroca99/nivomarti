// De quin dia és la neu de cada tros del mapa de la portada, escrit sobre el mapa mateix (com un topònim, sense caixa).
// El mapa ajunta imatges de dies diferents: sense la data, una part més vella sembla que tingui menys neu.
// - Només surt si hi ha dos dies o més i la capa de neu és al mapa. En groc, les imatges de més de 10 dies (comu.js estatDada).
// - Cada text busca un lloc lliure dins del seu tros, sense trepitjar cap número de gruix, cap botó ni cap contorn. Si no hi cap
//   (mòbil), es posa just a fora, al terreny sense dades del costat. Si tampoc, no es pinta: el peu del mapa ho diu igualment.
//   No es repeteix el mateix dia al costat.
(function () {
  'use strict';
  var TXT = {
    ca: { mesos: ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'], neu: function (d) { return d === 1 || d === 11 ? 'neu de l\'' : 'neu del'; } },
    es: { mesos: ['ene.', 'feb.', 'mar.', 'abr.', 'may.', 'jun.', 'jul.', 'ago.', 'sept.', 'oct.', 'nov.', 'dic.'], neu: function () { return 'nieve del'; } },
    en: { mesos: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'June', 'July', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'], neu: function () { return 'snow on'; } }
  };
  // Llocs sense neu gairebé sempre, on el text es llegeix millor: les valls baixes de cada zona
  var MILLORS = { 'Pallaresa': [42.47, 1.17], 'Ter - Freser': [42.27, 2.2], 'Prepirineu': [42.17, 1.66] };
  var PAS = 12, REPETIT = 150, FORA = 16;   // px: malla on es busca lloc; distància mínima entre dos textos del mateix dia; separació màxima si va a fora

  function dins(anell, x, y) {
    var si = false;
    for (var i = 0, j = anell.length - 1; i < anell.length; j = i++) {
      var a = anell[i], b = anell[j];
      if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) { si = !si; }
    }
    return si;
  }

  // op.grups(): [{ dia: 'AAAA-MM-DD', noms: [zones], geos: [geometries GeoJSON] }], per ordre d'importància · op.neu: la capa de neu
  window.MapaDies = function (mapa, op) {
    var L = window.L, T = TXT[(document.documentElement.lang || 'ca').slice(0, 2)] || TXT.ca;
    var capa = L.layerGroup().addTo(mapa), espera = null, posats = [];
    var pane = mapa.createPane('dies');
    pane.style.zIndex = 460;   // per sobre de la neu i dels contorns, per sota dels números
    pane.style.pointerEvents = 'none';

    function marca(g) {
      var p = g.dia.split('-'), e = window.estatDada(g.dia);
      var d = document.createElement('span'), b = document.createElement('b'), s = document.createElement('small');
      b.textContent = Number(p[2]) + '\u00a0' + T.mesos[Number(p[1]) - 1];
      s.textContent = T.neu(Number(p[2])).replace(/ /g, '\u00a0');
      d.className = 'md-dia' + (e && e.estat !== 'recent' ? ' md-vell' : ''); d.setAttribute('translate', 'no');
      d.appendChild(s); d.appendChild(document.createTextNode(' ')); d.appendChild(b);
      return d;
    }
    function pinta() {
      capa.clearLayers(); posats = [];
      var grups = op.grups().filter(function (g) { return g.dia && g.geos.length; }), dies = {};
      grups.forEach(function (g) { dies[g.dia] = 1; });
      if (Object.keys(dies).length < 2 || !mapa.hasLayer(op.neu)) { return; }
      // El que ja hi ha al mapa: els números i els controls. Els números, per les coordenades i no pel dibuix: just després d'un
      // zoom encara es mouen (m.desv: els píxels que xema-mapa.js els ha apartat)
      var cont = mapa.getContainer(), R = cont.getBoundingClientRect(), nosa = [];
      cont.querySelectorAll('.leaflet-control, .mg-boto, .regio-nom a').forEach(function (el) {
        var r = el.getBoundingClientRect();
        if (r.width) { nosa.push([r.left - R.left, r.top - R.top, r.right - R.left, r.bottom - R.top]); }
      });
      mapa.eachLayer(function (m) {
        var e = m.getElement && m.getLatLng && m.options.icon && m.getElement();
        if (!e || e.style.display === 'none') { return; }
        var p = mapa.latLngToContainerPoint(m.getLatLng()), t = m.options.icon.options.iconSize || [26, 26], d = m.desv || { x: 0, y: 0 };
        nosa.push([p.x + d.x - t[0] / 2, p.y + d.y - t[1] / 2, p.x + d.x + t[0] / 2, p.y + d.y + t[1] / 2]);
      });
      grups.forEach(function (g) {
        g.pols = [];
        g.geos.forEach(function (gm) {
          (gm.type === 'Polygon' ? [gm.coordinates] : gm.coordinates).forEach(function (pol) {
            g.pols.push(pol[0].map(function (c) { var p = mapa.latLngToContainerPoint([c[1], c[0]]); return [p.x, p.y]; }));
          });
        });
      });
      grups.forEach(function (g) {
        var el = marca(g);
        cont.appendChild(el);
        var w = el.offsetWidth / 2 + 3, h = el.offsetHeight / 2 + 2, millor = null, x, y;
        el.remove();
        var cx = [Infinity, Infinity, -Infinity, -Infinity];
        g.pols.forEach(function (q) { q.forEach(function (p) { cx = [Math.min(cx[0], p[0]), Math.min(cx[1], p[1]), Math.max(cx[2], p[0]), Math.max(cx[3], p[1])]; }); });
        cx = [Math.max(cx[0], 0), Math.max(cx[1], 0), Math.min(cx[2], R.width), Math.min(cx[3], R.height)];   // la part que es veu
        var mig = [(cx[0] + cx[2]) / 2, (cx[1] + cx[3]) / 2];
        // Vèrtex de contorn dins de la capsa del text (amb un marge)
        var trepitja = function (q, x, y, m) { return q.some(function (p) { return Math.abs(p[0] - x) < w + m && Math.abs(p[1] - y) < h + m; }); };
        var cantons = [[0, 0], [-w, -h], [w, -h], [-w, h], [w, h]];
        var prova = function (x, y, premi, fora) {
          if (x < w + 4 || y < h + 4 || x > R.width - w - 4 || y > R.height - h - 4) { return; }
          var lliure = Infinity;
          nosa.forEach(function (q) { lliure = Math.min(lliure, Math.max(q[0] - x - w, x - w - q[2], q[1] - y - h, y - h - q[3])); });
          if (lliure < 1) { return; }
          var nota = Math.min(lliure, 20) + premi - Math.hypot(x - mig[0], y - mig[1]) * 0.05;
          if (millor && nota <= millor.nota) { return; }
          if (!fora) {   // tot el text dins d'un mateix polígon, sense cap ratlla pel mig
            if (!g.pols.some(function (q) { return cantons.every(function (c) { return dins(q, x + c[0], y + c[1]); }) && !trepitja(q, x, y, 0); })) { return; }
          } else {       // tot el text fora de qualsevol tros amb dades, però a tocar del seu
            if (grups.some(function (o) { return o.pols.some(function (q) { return trepitja(q, x, y, 1) || cantons.some(function (c) { return dins(q, x + c[0], y + c[1]); }); }); })) { return; }
            if (!g.pols.some(function (q) { return trepitja(q, x, y, FORA); })) { return; }
          }
          millor = { x: x, y: y, nota: nota };
        };
        (g.noms || []).forEach(function (n, i) {
          if (!MILLORS[n]) { return; }
          var p = mapa.latLngToContainerPoint(MILLORS[n]);
          for (var dx = -2; dx <= 2; dx++) { for (var dy = -2; dy <= 2; dy++) { prova(p.x + dx * 12, p.y + dy * 12, 60 - 4 * (Math.abs(dx) + Math.abs(dy)) - i); } }
        });
        [0, 1].forEach(function (fora) {
          if (millor || (fora && !g.noms)) { return; }   // a fora, només les zones catalanes
          var m = fora ? 40 : 0;
          for (x = cx[0] - m; x < cx[2] + m; x += PAS) { for (y = cx[1] - m; y < cx[3] + m; y += PAS) { prova(x, y, 0, fora); } }
        });
        if (!millor || posats.some(function (q) { return q.dia === g.dia && Math.hypot(q.x - millor.x, q.y - millor.y) < REPETIT; })) { return; }
        posats.push({ dia: g.dia, x: millor.x, y: millor.y });
        nosa.push([millor.x - w, millor.y - h, millor.x + w, millor.y + h]);
        L.marker(mapa.containerPointToLatLng([millor.x, millor.y]), { pane: 'dies', interactive: false, keyboard: false, icon: L.divIcon({ className: 'md-lloc', html: el, iconSize: [0, 0] }) }).addTo(capa);
      });
    }
    // Després que els números hagin triat el seu lloc (xema-mapa.js, fins a 30 ms)
    function aviat() { clearTimeout(espera); espera = setTimeout(pinta, 160); }
    mapa.on('zoomend moveend resize estacions marques overlayadd overlayremove', aviat);
    aviat();
    return { pinta: aviat };
  };
})();
