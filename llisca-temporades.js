// llisca-temporades.js — portada: comparar temporades lliscant el dit (o el ratolí) per sota del gràfic
// «Superfície nevada vs. altres temporades» (g-comp).
// Mentre llisques, el gràfic mostra totes les altres temporades en gris fluix i destaca la que tens sota el dit,
// amb la frase «El mateix dia de la temporada … n'hi havia … km²» (la mateixa que surt sota el gràfic).
// Quan aixeques el dit, la temporada queda triada a «Compara amb» i la resta de gràfics s'hi posen (pinta()).
// Les dades i la frase les dona l'index (window.compTemporades, a pintaComparacio): aquí no es calcula res de nou.
// Fluïdesa: les línies es preparen un sol cop en tocar; després cada canvi de temporada és només un ch.draw() per fotograma.
(function () {
  var caixa = document.getElementById('llisca-temp'), pista = document.getElementById('llisca-pista'),
      xifra = document.getElementById('llisca-xifra');
  if (!caixa || !pista) { return; }
  var C = null, opcions = [], actiu = null, llisca = false, pendent = false, nouIdx = -1, idx = -1, ombres = false;

  function curta(t) { return t.slice(2, 4) + '-' + t.slice(-2); }
  function grafic() { var c = document.getElementById('g-comp'); return c && window.Chart && Chart.getChart ? Chart.getChart(c) : null; }

  function construeix() {
    C = window.compTemporades;
    if (!C || !C.temporades.length) { caixa.hidden = true; return; }
    opcions = [''].concat(C.temporades);
    pista.textContent = '';
    opcions.forEach(function (t) {
      var b = document.createElement('span');
      b.className = 'llisca-t' + (t ? '' : ' llisca-cap');
      // «17-18»; al mòbil, els dos anys un sobre l'altre (en una línia no hi caben deu temporades)
      if (t) { var a = curta(t).split('-'); b.innerHTML = '<b>' + a[0] + '</b><s>-</s><i>' + a[1] + '</i>'; } else { b.textContent = 'cap'; }
      b.setAttribute('data-t', t);
      pista.appendChild(b);
    });
    caixa.hidden = false;
    idx = Math.max(0, opcions.indexOf(C.tempB || ''));
    marca(idx);
    xifra.textContent = '';
    caixa.classList.remove('llisca-en-curs');
    ombres = false; llisca = false;
  }

  function marca(i) {
    Array.prototype.forEach.call(pista.children, function (b, j) { b.classList.toggle('triada', j === i); });
    var t = opcions[i];
    pista.setAttribute('aria-valuemin', '0'); pista.setAttribute('aria-valuemax', String(opcions.length - 1));
    pista.setAttribute('aria-valuenow', String(i));
    pista.setAttribute('aria-valuetext', t && pista.children[i] ? pista.children[i].textContent : (window.tradueix ? window.tradueix('cap') : 'cap'));
  }

  // Línies fluixes de totes les altres temporades: es posen en començar a lliscar i se'n van en aixecar el dit
  function filtres(ch) {
    if (ch.$llisca) { return; }
    ch.$llisca = true;
    var lg = ch.options.plugins.legend.labels, fl = lg.filter;
    lg.filter = function (it, d) { var ds = d.datasets[it.datasetIndex]; return !(ds && (ds.ombra || ds.hidden)) && (!fl || fl(it, d)); };
    var tt = ch.options.plugins.tooltip, ft = tt.filter;
    tt.filter = function (it) { return !it.dataset.ombra && (!ft || ft.apply(this, arguments)); };
  }
  function posaOmbres(ch) {
    if (ombres || !ch) { return; }
    filtres(ch);
    var g = C.gris + '59';
    C.temporades.forEach(function (t) {
      var s = C.serie(t); if (!s) { return; }
      ch.data.datasets.push({ label: C.etiqueta(t), ombra: true, data: C.punts(s), borderColor: g, backgroundColor: g,
        borderWidth: 1, pointRadius: 0, pointHoverRadius: 0, fill: false, order: 5, t: t,
        spanGaps: true, segment: { borderDash: function (c) { return c.p0.skip || c.p1.skip ? [2, 5] : undefined; } } });
    });
    ombres = true;
  }
  function trauOmbres(ch) {
    if (!ch) { return; }
    ch.data.datasets = ch.data.datasets.filter(function (ds) { return !ds.ombra; });
    ch.$destaca = -1;
    ombres = false;
  }

  // La temporada sota el dit es dibuixa a sobre de la seva línia fluixa amb els punts que Chart.js ja ha calculat:
  // canviar de temporada només costa un ch.draw(), sense tornar a preparar el gràfic (update) a cada pas del dit.
  if (window.Chart && Chart.register) {
    Chart.register({ id: 'lliscaDestaca', afterDatasetsDraw: function (ch) {
      var i = ch.$destaca; if (i == null || i < 0) { return; }
      var pts = ch.getDatasetMeta(i).data, ctx = ch.ctx, a = ch.chartArea, ant = null;
      ctx.save(); ctx.beginPath(); ctx.rect(a.left, a.top - 2, a.right - a.left, a.bottom - a.top + 4); ctx.clip();
      ctx.beginPath(); ctx.lineWidth = 2.6; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = ch.$destacaColor;
      var forat = false;
      pts.forEach(function (p) {
        if (!p || p.skip || !isFinite(p.y)) { if (ant) { forat = true; } return; }
        // Dies sense imatge clara (més de 15 dies): el tram es fa puntejat, com al gràfic
        if (forat && ant) {
          ctx.stroke(); ctx.beginPath(); ctx.setLineDash([2, 5]); ctx.moveTo(ant.x, ant.y); ctx.lineTo(p.x, p.y); ctx.stroke();
          ctx.setLineDash([]); ctx.beginPath(); ctx.moveTo(p.x, p.y); ant = p; forat = false; return;
        }
        if (!ant) { ctx.moveTo(p.x, p.y); }
        else if (ant.cp2x != null && p.cp1x != null) { ctx.bezierCurveTo(ant.cp2x, ant.cp2y, p.cp1x, p.cp1y, p.x, p.y); }
        else { ctx.lineTo(p.x, p.y); }
        ant = p;
      });
      ctx.stroke(); ctx.restore();
    } });
  }

  function aplica() {
    pendent = false;
    if (nouIdx === idx) { return; }
    idx = nouIdx; marca(idx);
    var t = opcions[idx], ch = grafic();
    if (llisca && navigator.vibrate && window.matchMedia('(pointer: coarse)').matches) { try { navigator.vibrate(4); } catch (e) {} }
    xifra.textContent = t ? (C.frase(t) || C.etiqueta(t)) : '';
    if (!ch) { return; }
    if (!ombres) {
      posaOmbres(ch);
      // La de «Compara amb» (si n'hi havia) s'amaga mentre llisques: la que mana és la de sota el dit
      ch.data.datasets.forEach(function (ds) { if (!ds.ombra && C.tempB && ds.label === C.etiqueta(C.tempB)) { ds.hidden = true; } });
      ch.update('none');
    }
    var k = -1;
    ch.data.datasets.forEach(function (ds, j) { if (ds.ombra && ds.t === t) { k = j; } });
    ch.$destaca = k; ch.$destacaColor = C.colorB;
    ch.draw();
  }
  function demana(i) {
    nouIdx = i;
    if (!pendent) { pendent = true; requestAnimationFrame(aplica); }
  }
  function idxDe(x) {
    var r = pista.getBoundingClientRect();
    var k = Math.floor((x - r.left) / r.width * opcions.length);
    return Math.max(0, Math.min(opcions.length - 1, k));
  }
  function confirma() {
    var t = opcions[idx] || '';
    caixa.classList.remove('llisca-en-curs');
    var s = document.getElementById('sel-compara');
    if (s && s.value !== t) { s.value = t; s.dispatchEvent(new Event('change')); return; }   // pinta() torna a fer els gràfics
    // La mateixa temporada que ja hi havia: només cal treure les línies fluixes
    var ch = grafic(); trauOmbres(ch);
    if (ch) { ch.data.datasets.forEach(function (ds) { ds.hidden = false; }); ch.update('none'); }
    xifra.textContent = '';
  }

  pista.addEventListener('pointerdown', function (e) {
    if (!C || (e.pointerType === 'mouse' && e.button !== 0)) { return; }
    actiu = e.pointerId; llisca = true;
    try { pista.setPointerCapture(e.pointerId); } catch (er) {}
    caixa.classList.add('llisca-en-curs');
    demana(idxDe(e.clientX));
  });
  pista.addEventListener('pointermove', function (e) {
    if (e.pointerId !== actiu) { return; }
    demana(idxDe(e.clientX));
  });
  function acaba(e) {
    if (e.pointerId !== actiu) { return; }
    actiu = null; llisca = false;
    if (pendent) { aplica(); }
    confirma();
  }
  pista.addEventListener('pointerup', acaba);
  pista.addEventListener('pointercancel', acaba);   // el navegador s'ha quedat el gest (desplaçar la pàgina): es queda la de sota el dit
  // Teclat: fletxes per anar d'una temporada a l'altra
  pista.addEventListener('keydown', function (e) {
    if (!C) { return; }
    var i = idx;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { i = Math.min(opcions.length - 1, idx + 1); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { i = Math.max(0, idx - 1); }
    else if (e.key === 'Home') { i = 0; } else if (e.key === 'End') { i = opcions.length - 1; } else { return; }
    e.preventDefault();
    nouIdx = i; aplica(); confirma();
  });

  document.addEventListener('comp-temporades', construeix);
  if (window.compTemporades) { construeix(); }
})();
