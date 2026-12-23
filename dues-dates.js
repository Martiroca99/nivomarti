// dues-dates.js — portada: comparar dues dates als gràfics de la temporada («Superfície nevada estimada» i «Cota de neu»).
// Al mòbil: dos dits sobre el gràfic. A l'ordinador: arrossegar el ratolí. Cada dit (o cada extrem) s'enganxa a la
// imatge Sentinel-2 més propera de la temporada triada i a dalt surt la diferència entre les dues.
// Els valors són els mesurats a cada imatge, els que diu el globus del gràfic: aquí no es calcula cap xifra nova.
// En aixecar els dits la comparació es queda; un toc al gràfic (o fora) la treu.
(function () {
  var IDS = { 'g-sup': 'sup', 'g-cota': 'cota' };
  if (!window.Chart || !Chart.register) { return; }
  var MESOS = ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'];
  var tactil = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;

  // Color de fons real darrere del gràfic (per omplir els anells): el primer avantpassat que no sigui transparent
  function fons(el) {
    for (; el && el.nodeType === 1; el = el.parentNode) {
      var b = getComputedStyle(el).backgroundColor;
      if (b && !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(b)) { return b; }
    }
    return '#fff';
  }
  function grafic(c) { return c && Chart.getChart ? Chart.getChart(c) : null; }
  function num(x) { return Math.round(x).toLocaleString('ca-ES'); }
  function dia(x) { var p = String(x).split('-'); return { d: Date.UTC(+p[0], +p[1] - 1, +p[2]), t: Number(p[2]) + ' ' + MESOS[Number(p[1]) - 1] }; }
  function signe(v) { return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toLocaleString('ca-ES'); }

  // Punts de les imatges de la temporada triada (sèrie 0), sense el punt d'inici afegit ni els valors de límit de la cota
  function punts(ch) {
    var ds = ch.data.datasets[0], meta = ch.getDatasetMeta(0), a = ch.chartArea, out = [];
    if (!ds || !meta || meta.hidden || !a) { return out; }
    ds.data.forEach(function (p, i) {
      var el = meta.data[i];
      // La nota d'un episodi (nevada o fusió, posaEpisodis) no treu la imatge; la dels dies sense mesura, sí
      var nota = p && (p.notaEp ? p.notaOrig : p.nota);
      if (!p || p.y == null || nota || typeof p.x !== 'string' || !el || el.skip || !isFinite(el.x) || el.x < a.left - 1 || el.x > a.right + 1) { return; }
      out.push({ p: p, x: el.x, y: el.y });
    });
    return out;
  }
  function proper(pts, x) {
    var m = null, dm = Infinity;
    pts.forEach(function (q) { var d = Math.abs(q.x - x); if (d < dm) { dm = d; m = q; } });
    return m;
  }

  // Banda entre les dues dates, dues línies verticals i un anell a cada punt
  Chart.register({ id: 'duesDates', afterDatasetsDraw: function (ch) {
    var s = ch.$dd; if (!s || !ch.canvas || !IDS[ch.canvas.id]) { return; }
    var a = ch.chartArea, ctx = ch.ctx, col = ch.data.datasets[0].borderColor || '#2b8cbe';
    var x1 = Math.min(s.a.x, s.b.x), x2 = Math.max(s.a.x, s.b.x);
    ctx.save();
    ctx.fillStyle = col + '1f'; ctx.fillRect(x1, a.top, x2 - x1, a.bottom - a.top);
    ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.setLineDash([]);
    [s.a, s.b].forEach(function (q) {
      ctx.beginPath(); ctx.moveTo(Math.round(q.x) + .5, a.top); ctx.lineTo(Math.round(q.x) + .5, a.bottom); ctx.stroke();
    });
    [s.a, s.b].forEach(function (q) {
      ctx.beginPath(); ctx.arc(q.x, q.y, 5, 0, 2 * Math.PI);
      ctx.fillStyle = s.fons; ctx.fill();
      ctx.lineWidth = 2.5; ctx.stroke();
    });
    ctx.restore();
  },
  // Mentre hi ha una comparació (o s'arrossega), el gràfic no obre el globus: tapava la caixa. El clic sí que passa.
  beforeEvent: function (ch, args) {
    if (!ch.canvas || !IDS[ch.canvas.id] || args.event.type === 'click') { return; }
    if (ch.$dd || dits === ch.canvas || (arr && arr.mou && arr.c === ch.canvas)) { return false; }
  }, afterDestroy: function (ch) { var c = ch.canvas && caixes[ch.canvas.id]; if (c) { c.hidden = true; } } });

  var caixes = {}, dits = null, arr = null;   // dits: canvas amb dos dits a sobre; arr: arrossegament amb el ratolí
  function caixa(c) {
    if (caixes[c.id]) { return caixes[c.id]; }
    var d = document.createElement('div');
    d.className = 'dd-caixa'; d.hidden = true; d.setAttribute('aria-live', 'polite');
    c.parentNode.appendChild(d);
    caixes[c.id] = d;
    return d;
  }
  function text(tipus, s, mouse) {
    var a = s.a.p, b = s.b.p;
    if (s.b.x < s.a.x) { var t = a; a = b; b = t; }   // sempre de la data més antiga a la més recent
    var da = dia(a.x), db = dia(b.x), n = Math.round((db.d - da.d) / 864e5);
    if (!n) {
      return '<span class="dd-dates">' + da.t + '</span><span class="dd-det">' +
        (mouse ? 'Arrossega fins a una altra data' : 'Separa els dits per triar dues dates') + '</span>';
    }
    var va = Math.round(a.y), vb = Math.round(b.y), dif = vb - va, l1, l3;
    if (tipus === 'sup') {
      // El % només quan diu alguna cosa: des de gairebé zero (principi de temporada) sortia «+2.700 %»
      var pct = va > 0 && dif ? Math.round(100 * dif / va) : null;
      if (pct != null && Math.abs(pct) > 300) { pct = null; }
      l1 = dif > 0 ? num(dif) + '\u00a0km² més de neu' : dif < 0 ? num(-dif) + '\u00a0km² menys de neu' : 'Sense canvis';
      l3 = 'De ' + num(va) + ' a ' + num(vb) + '\u00a0km²' + (pct != null ? ' (' + signe(pct) + '\u00a0%)' : '');
    } else {
      // Cota: arrodonida a 50 m, com a les targetes (l'error típic és d'uns 165 m: una diferència de 48 m no diu res)
      // i amb el valor mesurat, no el de la línia suavitzada
      var mes = function (p) { return p.real != null ? p.real : p.y; };
      va = Math.round(mes(a) / 50) * 50; vb = Math.round(mes(b) / 50) * 50; dif = vb - va;
      l1 = dif < 0 ? 'Cota ' + num(-dif) + '\u00a0m més baixa' : dif > 0 ? 'Cota ' + num(dif) + '\u00a0m més alta' : 'Sense canvis';
      l3 = 'De ' + num(va) + ' a ' + num(vb) + '\u00a0m';
    }
    return '<span class="dd-dates">' + da.t + ' → ' + db.t + ' · ' + n + (n === 1 ? ' dia' : ' dies') + '</span>' +
      '<b class="dd-dif">' + l1 + '</b><span class="dd-det">' + l3 + '</span>';
  }
  function pinta(ch, mouse) {
    var s = ch.$dd, d = caixa(ch.canvas), a = ch.chartArea;
    if (!s) { d.hidden = true; ch.draw(); return; }
    d.innerHTML = text(IDS[ch.canvas.id], s, mouse);
    d.hidden = false;
    // Centrada sobre la banda, sense sortir del gràfic
    var mig = (s.a.x + s.b.x) / 2, w = d.offsetWidth, W = ch.canvas.clientWidth || ch.width;
    d.style.left = Math.max(a.left, Math.min(W - w - 2, mig - w / 2)) + 'px';
    d.style.top = Math.max(0, a.top + 2) + 'px';
    if (ch.tooltip && ch.tooltip.getActiveElements && ch.tooltip.getActiveElements().length) { ch.tooltip.setActiveElements([], { x: 0, y: 0 }); ch.setActiveElements([]); }
    ch.draw();
  }
  function treu(ch) { if (ch && ch.$dd) { ch.$dd = null; pinta(ch); } }
  function posa(ch, xa, xb, mouse) {
    var r = ch.canvas.getBoundingClientRect(), pts = punts(ch);
    if (pts.length < 2) { return false; }
    var a = proper(pts, xa - r.left), b = proper(pts, xb - r.left);
    var ant = ch.$dd;
    ch.$dd = { a: a, b: b, fons: ant ? ant.fons : fons(ch.canvas) };
    if (ant && ant.a.p === a.p && ant.b.p === b.p) { return true; }
    if (ant && tactil && navigator.vibrate) { try { navigator.vibrate(4); } catch (e) {} }
    pinta(ch, mouse);
    return true;
  }
  function fet() { try { localStorage.setItem('ddFet', '1'); } catch (e) {} var p = document.getElementById('dd-pista'); if (p) { p.hidden = true; } }

  var pendent = null;
  function demana(f) { if (!pendent) { requestAnimationFrame(function () { var g = pendent; pendent = null; if (g) { g(); } }); } pendent = f; }

  // --- Tàctil: dos dits. Escoltadors no passius només al canvas dels dos gràfics (el scroll de la resta de la
  // pàgina no n'ha d'esperar cap)
    Object.keys(IDS).forEach(function (id) {
    var c = document.getElementById(id);
    if (!c) { return; }
    c.addEventListener('touchstart', function (e) {
      var ch = grafic(c);
      if (!ch) { return; }
      if (e.touches.length === 2) {
        e.preventDefault();   // ni zoom de la pàgina ni scroll mentre compares
        dits = c;
        var x0 = e.touches[0].clientX, x1 = e.touches[1].clientX;
        demana(function () { posa(ch, x0, x1, false); fet(); });
      } else if (e.touches.length === 1 && ch.$dd) {
        treu(ch);   // un toc sol treu la comparació (i el gràfic fa el que feia: globus, perfil del dia)
      }
    }, { passive: false });
    c.addEventListener('touchmove', function (e) {
      if (dits !== c || e.touches.length < 2) { return; }
      e.preventDefault();
      var ch = grafic(c), x0 = e.touches[0].clientX, x1 = e.touches[1].clientX;
      if (ch) { demana(function () { posa(ch, x0, x1, false); }); }
    }, { passive: false });
    var aixeca = function (e) { if (dits === c && !(e.touches && e.touches.length)) { dits = null; } };
    c.addEventListener('touchend', aixeca, { passive: true });
    c.addEventListener('touchcancel', aixeca, { passive: true });
  });

  // --- Ratolí: arrossegar
  document.addEventListener('pointerdown', function (e) {
    // Tocar fora dels gràfics treu les comparacions que hi hagi
    Object.keys(IDS).forEach(function (id) { var c = document.getElementById(id); if (c && c !== e.target) { treu(grafic(c)); } });
    if (e.pointerType !== 'mouse' || e.button !== 0 || !e.target || !IDS[e.target.id]) { return; }
    var ch = grafic(e.target);
    if (!ch) { return; }
    arr = { c: e.target, x0: e.clientX, mou: false, tenia: !!ch.$dd };
  }, true);
  document.addEventListener('pointermove', function (e) {
    if (!arr || e.pointerType !== 'mouse') { return; }
    if (!arr.mou && Math.abs(e.clientX - arr.x0) < 8) { return; }
    if (!arr.mou) { arr.mou = true; arr.c.classList.add('dd-arrossega'); try { arr.c.setPointerCapture(e.pointerId); } catch (er) {} }
    var ch = grafic(arr.c), x0 = arr.x0, x1 = e.clientX;
    if (ch) { demana(function () { posa(ch, x0, x1, true); }); }
  }, true);
  document.addEventListener('pointerup', function (e) {
    if (!arr || e.pointerType !== 'mouse') { return; }
    var a = arr; arr = null;
    a.c.classList.remove('dd-arrossega');
    if (a.mou) {
      fet();
      // El clic que ve després d'arrossegar no ha de triar el dia del perfil
      var para = function (ev) { ev.stopImmediatePropagation(); ev.preventDefault(); window.removeEventListener('click', para, true); };
      window.addEventListener('click', para, true);
      setTimeout(function () { window.removeEventListener('click', para, true); }, 0);
    } else if (a.tenia) { treu(grafic(a.c)); }
  }, true);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { Object.keys(IDS).forEach(function (id) { treu(grafic(document.getElementById(id))); }); } });

  // Pista d'una línia sota el primer gràfic fins que la fas servir un cop
  var p = document.getElementById('dd-pista');
  if (p) {
    var vist = false; try { vist = localStorage.getItem('ddFet') === '1'; } catch (e) {}
    p.textContent = tactil ? 'Posa dos dits sobre el gràfic per comparar dues dates.' : 'Arrossega sobre el gràfic per comparar dues dates.';
    p.hidden = vist;
  }
})();
