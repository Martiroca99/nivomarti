/* Pàgines de les estacions que mesuren el gruix (gruix/*.html, scripts/fitxes_gruix.py): la lectura d'ara, amb la mateixa funció que el mapa
   (xema-mapa.js), el gràfic dels hiverns i el calendari de tot l'historial. Les dades i els textos vénen a window.FITXA. */
(function () {
  'use strict';
  var F = window.FITXA, NS = 'http://www.w3.org/2000/svg';
  if (!F) { return; }
  var T = F.t, ANYS = Object.keys(F.H).map(Number).sort(), ALTRES = ANYS.filter(function (y) { return y !== F.any; });
  var N = 212, DIA = 86400000, LOC = { ca: 'ca-ES', es: 'es-ES', en: 'en-GB' }[F.l], NB = '\u00a0';
  function $(i) { return document.getElementById(i); }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function nf(x, d) { return Number(x).toLocaleString(LOC, { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); }
  function cm(v) { return nf(v) + NB + 'cm'; }
  function hivern(y) { return y + '-' + String((y + 1) % 100).padStart(2, '0'); }
  function data(y, i) { return new Date(Date.UTC(y, 10, 1) + i * DIA); }
  function dataTxt(d, any) { return d.toLocaleDateString(LOC, { day: 'numeric', month: 'long', year: any ? 'numeric' : undefined, timeZone: 'UTC' }).replace(/ del (\d{4})$/, ' de $1'); }
  function el(nom, at, pare) { var n = document.createElementNS(NS, nom); Object.keys(at || {}).forEach(function (k) { n.setAttribute(k, at[k]); }); if (pare) { pare.appendChild(n); } return n; }
  function valor(y, i) { var g = F.H[y]; return g && i < g.length ? g[i] : null; }
  // La posició del mateix dia del calendari: després del febrer, un hivern de traspàs té un dia més
  function trasp(y) { return new Date(Date.UTC(y + 1, 1, 29)).getUTCMonth() === 1; }
  function mateix(y, i, de) { return i < 120 ? i : i - (trasp(de) ? 1 : 0) + (trasp(y) ? 1 : 0); }

  // ===== La lectura d'ara =====
  function posa(id, v, d) {
    var c = $(id); if (!c) { return; }
    c.querySelector('.valor').innerHTML = v;
    if (d != null) { c.querySelector('.detall').innerHTML = d; }
  }
  function hora(t) { return new Date(t).toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' }); }
  // Sense valor (l'estació no ho mesura, com Bonabé amb el vent, o la font no respon): sense casella buida
  function buides() { ['fg-canvi', 'fg-temp', 'fg-vent'].forEach(function (id) { $(id).hidden = $(id).querySelector('.valor').textContent === '–'; }); }
  // El gruix, sempre amb el seu dia i la seva hora; peu: validada, vella o «cap lectura recent»
  var HORA = 3600000, vista = null, torn = 0, represes = 0, CASA = $('fg-ara'), MIGDIA = CASA && CASA.querySelector('.detall').innerHTML;
  function posaGruix(v, t, peu) {
    vista = { v: v, t: t };
    CASA.querySelector('.valor').classList.toggle('fg-txt', v < 1);
    posa('fg-ara', v >= 1 ? cm(v) : esc(T.sense), esc(T.lect.replace('{0}', new Date(t).toLocaleDateString(LOC, { day: 'numeric', month: 'long', timeZone: 'Europe/Madrid' })).replace('{1}', hora(t))) + '<br>' + esc(peu));
  }
  function migdia() {           // l'hora de l'últim migdia que porta la pàgina (les seves lectures són de 8 a 14 h UTC)
    var u = (F.H[F.any] || []).length - 1; while (u >= 0 && valor(F.any, u) == null) { u--; }
    return u < 0 ? 0 : data(F.any, u).getTime() + 14 * HORA;
  }
  function ara() {
    // Només el detall: la xifra pot estar comptant des de zero (comu.js), i tornar-la a escriure la deixaria a mig fer
    var n = ++torn, avis = function (text) { if (!vista) { CASA.querySelector('.detall').innerHTML = MIGDIA + ' · ' + esc(text); } };
    if (!window.XemaMapa) { avis(T.err); buides(); return; }
    // El gruix, així que arriba: el mapa l'espera amb el vent i la llista d'estacions, que de vegades el Meteocat triga molt més a contestar.
    // És la mateixa consulta (lecturesGruix la comparteix), la mateixa neteja i les mateixes hores que xema-mapa.js
    if (!F.andorra && window.lecturesGruix) {
      lecturesGruix(Date.now() - 96 * HORA, F.codi).then(function (r) {
        var u = gruixAra(netejaGruix(r.map(function (l) { return { x: new Date(String(l.data_lectura).replace(/\.\d+$/, '') + 'Z').getTime(), y: Number(l.valor_lectura), v: l.codi_estat === 'V' }; })));
        if (n === torn && u && Date.now() - u.x <= 12 * HORA) {
          if (vista && vista.t !== u.x) { ['fg-canvi', 'fg-temp', 'fg-vent'].forEach(function (id) { posa(id, '–', ''); }); }      // les d'abans no són d'aquesta hora
          posaGruix(Math.max(0, Math.round(u.y)), u.x, Date.now() - u.x > 3 * HORA ? T.fa : u.v ? T.val : T.sv);
        }
      }).catch(function () {});
    }
    (F.andorra ? XemaMapa.carregaAndorra(null) : XemaMapa.carrega(null, 1, F.codi)).then(function (r) {
      if (n !== torn) { return; }
      var e = r.filter(function (x) { return x.codi === F.codi; })[0];
      represes = 0;
      ['fg-canvi', 'fg-temp', 'fg-vent'].forEach(function (id) { posa(id, '–', ''); });      // en tornar a la pàgina, cap xifra d'abans al costat del gruix nou
      if (!e || e.senseDades) {                       // l'última lectura que hi ha, si és posterior al migdia que porta la pàgina; si no, es queda aquell migdia, amb la seva data
        if (vista && Date.now() - vista.t <= 12 * HORA) { buides(); return; }      // el gruix hi és i és recent: només falla la llista d'estacions
        var d = e && e.darrera; if (vista && !(d && d.t > vista.t)) { d = vista; }
        if (d && d.t > migdia() && Date.now() - d.t < 30 * DIA) { posaGruix(d.v, d.t, T.res); } else { avis(T.res); }
        buides();
        return;
      }
      posaGruix(e.gruix, e.t, e.vell ? T.fa : e.valid ? T.val : T.sv);
      if (e.d24 != null) { posa('fg-canvi', e.d24 === 0 ? esc(T.igual) : (e.d24 > 0 ? '+' : '−') + cm(Math.abs(e.d24))); }
      if (e.temp != null) { posa('fg-temp', (e.temp < 0 ? '−' : '') + nf(Math.abs(e.temp), 1) + NB + '°C'); }
      if (e.glacat) { posa('fg-vent', esc(T.glacat), esc(T.glacat_d)); } else if (e.vent != null) {
        posa('fg-vent', nf(e.vent) + NB + 'km/h', (e.dir != null && e.vent >= 5 ? T.dirs[Math.round(e.dir / 45) % 8] : '') +
          (e.ratxa != null && e.ratxa > e.vent ? (e.dir != null && e.vent >= 5 ? ' · ' : '') + esc(T.ratxa.replace('{0}', nf(e.ratxa))) : ''));
      }
      buides();
    }).catch(function () {                            // la font no contesta: es diu, i es torna a provar dues vegades, com el mapa
      if (n !== torn) { return; }
      ['fg-canvi', 'fg-temp', 'fg-vent'].forEach(function (id) { posa(id, '–', ''); });
      avis(T.err); buides();
      if (represes++ < 2) { setTimeout(function () { if (n === torn) { ara(); } }, 40000); }
    });
  }

  // ===== Els altres hiverns, dia a dia =====
  function quantil(v, q) { var k = (v.length - 1) * q, i = Math.floor(k); return v[i] + ((v[i + 1] === undefined ? v[i] : v[i + 1]) - v[i]) * (k - i); }
  var REF = [];
  for (var i = 0; i < N; i++) {
    var v = ALTRES.map(function (y) { return valor(y, mateix(y, i, F.any)); }).filter(function (x) { return x != null; }).sort(function (a, b) { return a - b; });
    REF.push(v.length >= Math.max(2, ALTRES.length / 2) ? { lo: v[0], hi: v[v.length - 1], a: quantil(v, .25), m: quantil(v, .5), b: quantil(v, .75) } : null);
  }
  function trossos(f) {        // punts seguits; un forat talla la línia
    var out = [], t = null;
    for (var k = 0; k < N; k++) { var y = f(k); if (y == null) { t = null; } else { if (!t) { t = []; out.push(t); } t.push([k, y]); } }
    return out;
  }
  function pas(m) { return [10, 20, 25, 50, 100, 200].filter(function (p) { return m / p <= 5; })[0] || 200; }

  function grafic() {
    var cont = $('fg-graf'), tria = $('fg-altre'), W = 0, geo = null, dia = null;
    var tip = cont.parentNode.querySelector('.ll-tip');
    function dibuixa() {
      W = Math.round(cont.clientWidth); if (!W) { return; }
      var H = W < 500 ? 260 : 330, ml = 52, mr = 10, mt = 12, mb = 26, altre = tria.value ? Number(tria.value) : null, max = 20;
      REF.forEach(function (r) { if (r) { max = Math.max(max, r.hi); } });
      [F.any, altre].forEach(function (y) { (F.H[y] || []).forEach(function (x) { max = Math.max(max, x || 0); }); });
      var p = pas(max), dalt = Math.max(Math.ceil(max / 5) * 5, 2 * p), top = Math.floor(dalt / p) * p;      // l'escala acaba al màxim: sense un pis buit a dalt
      var X = function (k) { return ml + (W - ml - mr) * k / (N - 1); }, Y = function (c) { return mt + (H - mt - mb) * (1 - c / dalt); };
      var s = el('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, 'aria-hidden': 'true' });
      for (var c = 0; c <= top; c += p) {
        el('line', { x1: ml, x2: W - mr, y1: Y(c), y2: Y(c), 'class': 'll-reixa' }, s);
        el('text', { x: ml - 6, y: Y(c) + 4, 'class': 'll-eix', 'text-anchor': 'end' }, s).textContent = c === top ? c + '\u00a0cm' : c;
      }
      mesos(s, X, H - 8, W);
      function banda(a, b, cls) {
        trossos(function (k) { return REF[k] && REF[k][a]; }).forEach(function (t) {
          el('polygon', { 'class': cls, points: t.map(function (q) { return X(q[0]).toFixed(1) + ',' + Y(REF[q[0]][b]).toFixed(1); }).concat(t.slice().reverse().map(function (q) { return X(q[0]).toFixed(1) + ',' + Y(q[1]).toFixed(1); })).join(' ') }, s);
        });
      }
      function linia(f, cls) { trossos(f).forEach(function (t) { el('polyline', { 'class': cls, points: (t.length > 1 ? t : [t[0], [t[0][0] + .6, t[0][1]]]).map(function (q) { return X(q[0]).toFixed(1) + ',' + Y(q[1]).toFixed(1); }).join(' ') }, s); }); }
      banda('lo', 'hi', 'll-rang');
      if (F.franja) { banda('a', 'b', 'll-banda'); }
      linia(function (k) { return REF[k] && REF[k].m; }, 'll-mitjana');
      if (altre) { linia(function (k) { return valor(altre, mateix(altre, k, F.any)); }, 'fg-alt'); }
      linia(function (k) { return valor(F.any, k); }, 'll-meva');
      if (F.ara) {                                    // on som: l'últim migdia amb lectura
        var u = (F.H[F.any] || []).length - 1; while (u >= 0 && valor(F.any, u) == null) { u--; }
        if (u >= 0) {
          var ux = X(u), uy = Y(valor(F.any, u)), dreta = ux + 70 < W;
          el('circle', { cx: ux.toFixed(1), cy: uy.toFixed(1), r: 4, 'class': 'fg-ult' }, s);
          el('text', { x: ux + (dreta ? 9 : -9), y: Math.min(uy + 4.5, H - mb - 6), 'class': 'fg-ult-t', 'text-anchor': dreta ? 'start' : 'end' }, s).textContent = cm(valor(F.any, u));
        }
      }
      var guia = el('line', { y1: mt, y2: H - mb, 'class': 'fg-guia', visibility: 'hidden' }, s);
      tria.classList.toggle('fg-on', altre != null);      // el color de la línia, al selector i a la llegenda
      var q = $('fg-q-alt'); q.hidden = altre == null; q.lastChild.textContent = altre == null ? '' : hivern(altre);
      cont.textContent = ''; cont.appendChild(s);
      geo = { X: X, ml: ml, mr: mr, guia: guia };
      if (dia != null && !tip.hidden) { mostra(dia); }
    }
    function mostra(k) {
      dia = Math.max(0, Math.min(N - 1, k));
      var a = valor(F.any, dia), r = REF[dia], altre = tria.value ? Number(tria.value) : null, t = ['<b>' + esc(dataTxt(data(F.any, dia))) + '</b>'];
      var futur = F.ara && dia >= F.H[F.any].length;
      if (!futur) { t.push(hivern(F.any) + ': ' + (a == null ? esc(T.forat) : cm(a))); }
      if (altre) { var b = valor(altre, mateix(altre, dia, F.any)); t.push(hivern(altre) + ': ' + (b == null ? esc(T.forat) : cm(b))); }
      if (r) { t.push(esc(T.altres) + ': ' + nf(r.lo) + '–' + cm(r.hi) + ', ' + esc(T.med) + ' ' + cm(r.m)); }
      if (t.length === 1) { t.push(esc(T.forat)); }
      var x = geo.X(dia); geo.guia.setAttribute('x1', x); geo.guia.setAttribute('x2', x); geo.guia.setAttribute('visibility', 'visible');
      etiqueta(tip, t.join('<br>'), x, 4, W);
    }
    interactiu(cont, tip, function (x) { mostra(Math.round((x - geo.ml) / (W - geo.ml - geo.mr) * (N - 1))); },
      function (dx) { mostra(dia == null ? (F.H[F.any] || []).length - 1 : dia + dx); }, function () { geo.guia.setAttribute('visibility', 'hidden'); }, T.g);
    tria.addEventListener('change', dibuixa);
    return dibuixa;
  }

  // Els mesos sota l'eix; en una pantalla estreta, un de cada dos
  function mesos(s, X, y, W) {
    [0, 30, 61, 92, 120, 151, 181].forEach(function (d, k) {
      if (W < 340 && k % 2) { return; }
      el('text', { x: X(d), y: y, 'class': 'll-eix', 'text-anchor': 'start' }, s).textContent = F.mesos[k];
    });
  }
  function etiqueta(tip, h, x, y, W) {
    tip.innerHTML = h; tip.hidden = false;
    tip.style.maxWidth = (W - 8) + 'px'; tip.style.whiteSpace = 'normal'; tip.style.width = 'max-content';
    tip.style.left = Math.max(0, Math.min(W - tip.offsetWidth, x + 12 + tip.offsetWidth > W ? x - tip.offsetWidth - 12 : x + 12)) + 'px'; tip.style.top = y + 'px';
  }
  // Ratolí, dit (sense prendre el desplaçament de la pàgina) i fletxes del teclat
  function interactiu(cont, tip, enX, mou, amaga, nom) {
    function va(ev) { var r = cont.getBoundingClientRect(); enX(ev.clientX - r.left, ev.clientY - r.top); }
    function fora() { tip.hidden = true; amaga(); }
    cont.setAttribute('tabindex', '0'); cont.setAttribute('role', 'group'); cont.setAttribute('aria-label', nom);
    cont.addEventListener('pointermove', va); cont.addEventListener('pointerdown', va);
    cont.addEventListener('pointerleave', function (ev) { if (ev.pointerType === 'mouse') { fora(); } });
    cont.addEventListener('pointercancel', fora);      // el dit volia moure la pàgina
    cont.addEventListener('blur', fora);
    document.addEventListener('pointerdown', function (ev) { if (!cont.contains(ev.target)) { fora(); } });
    cont.addEventListener('keydown', function (ev) {
      var d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key];
      if (ev.key === 'Escape') { fora(); } else if (d && (d[0] || nom === T.c)) { ev.preventDefault(); mou(d[0], d[1]); }
    });
  }

  // ===== Calendari: una fila per hivern, el més recent a dalt =====
  function calendari() {
    var cont = $('fg-cal'), tip = cont.parentNode.querySelector('.ll-tip'), FILES = ANYS.concat(F.buits).sort().reverse(), W = 0, geo = null, sel = null;
    function fila(y) { return F.H[y] || new Array(N).fill(null); }      // un hivern sencer sense dades bones: tota la fila ratllada
    function classe(v) { var k = -1; F.classes.forEach(function (c, j) { if (v >= c) { k = j; } }); return k; }
    function dibuixa() {
      W = Math.round(cont.clientWidth); if (!W) { return; }
      var ml = 60, h = 18, dalt = 18, H = dalt + h * FILES.length + 2, X = function (k) { return ml + (W - ml) * k / N; };
      var s = el('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, 'aria-hidden': 'true' });
      var pat = el('pattern', { id: 'fg-pat', width: 4, height: 4, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, el('defs', {}, s));
      el('line', { x1: 0, x2: 0, y1: 0, y2: 4, 'class': 'fg-ratlla' }, pat);
      mesos(s, X, 12, W);
      FILES.forEach(function (y, f) {
        var g = fila(y), y0 = dalt + f * h;
        el('text', { x: 0, y: y0 + 12.5, 'class': 'll-eix' }, s).textContent = hivern(y);
        for (var a = 0; a < g.length;) {               // dies seguits del mateix color, un sol rectangle
          var k = g[a] == null ? null : classe(g[a]), b = a + 1;
          while (b < g.length && (g[b] == null ? null : classe(g[b])) === k) { b++; }
          var at = { x: X(a).toFixed(2), y: y0, width: (X(b) - X(a)).toFixed(2), height: h - 3 };
          if (k == null) { at.fill = 'url(#fg-pat)'; } else if (k < 0) { at['class'] = 'fg-buit'; } else { at.fill = F.colors[k]; }
          el('rect', at, s);
          a = b;
        }
      });
      var guia = el('rect', { width: 3, height: h - 1, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, visibility: 'hidden' }, s);
      cont.textContent = ''; cont.appendChild(s);
      geo = { X: X, ml: ml, h: h, dalt: dalt, guia: guia };
      if (sel && !tip.hidden) { mostra(sel[0], sel[1]); }
    }
    function mostra(f, k) {
      f = Math.max(0, Math.min(FILES.length - 1, f)); k = Math.max(0, Math.min(fila(FILES[f]).length - 1, k)); sel = [f, k];
      var v = valor(FILES[f], k), x = geo.X(k), y = geo.dalt + f * geo.h;
      geo.guia.setAttribute('x', x - 1); geo.guia.setAttribute('y', y - 1); geo.guia.setAttribute('visibility', 'visible');
      etiqueta(tip, '<b>' + esc(dataTxt(data(FILES[f], k), true)) + '</b>: ' + (v == null ? esc(T.forat) : cm(v)), x, y + geo.h + 4, W);
    }
    interactiu(cont, tip, function (x, y) { mostra(Math.floor((y - geo.dalt) / geo.h), Math.floor((x - geo.ml) / (W - geo.ml) * N)); },
      function (dx, dy) { if (sel) { mostra(sel[0] + dy, sel[1] + dx); } else { mostra(0, fila(FILES[0]).length - 1); } }, function () { geo.guia.setAttribute('visibility', 'hidden'); }, T.c);
    return dibuixa;
  }

  if (window.matchMedia && matchMedia('(min-width: 701px)').matches) { [].forEach.call(document.querySelectorAll('.fg-anys'), function (d) { d.open = true; }); }      // a l'ordinador, la taula hi cap sencera
  var pinta = [grafic(), calendari()], ample = 0;
  function tot() { var w = $('fg-graf').clientWidth; if (w && w !== ample) { ample = w; pinta.forEach(function (f) { f(); }); } }
  tot();
  if (window.ResizeObserver) { new ResizeObserver(tot).observe($('fg-graf')); } else { window.addEventListener('resize', tot); }
  // En paper, el gràfic i el calendari es tornen a dibuixar a l'amplada del full: encongits, els textos no es llegien
  window.addEventListener('beforeprint', function () { ['fg-graf', 'fg-cal'].forEach(function (i) { $(i).style.width = '600px'; }); pinta.forEach(function (f) { f(); }); });
  window.addEventListener('afterprint', function () { ['fg-graf', 'fg-cal'].forEach(function (i) { $(i).style.width = ''; }); ample = 0; tot(); });
  ara();
  if (window.xemaViu) { window.xemaViu(ara); }
})();
