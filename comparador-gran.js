/*
 * «Abans i ara» a pantalla completa (portada, botó ⤢ del comparador). Es baixa només quan es fa servir.
 * - Una cortina que segueix el dit (o el ratolí): on poses el dit, hi ha la línia. Les dues imatges en HD.
 * - Al mòbil: pessigar amplia; ampliat, un dit lluny de la línia mou el mapa; doble toc amplia o torna. El botó «enrere» tanca.
 * - A l'ordinador: la roda del ratolí amplia on tens el punter; ampliat, arrossegar lluny de la línia mou el mapa; doble clic amplia/torna, fletxes ←/→ mouen la cortina, Esc tanca.
 * Fluïdesa: cada moviment només canvia un transform i un clip-path, un cop per fotograma (requestAnimationFrame);
 * no es redimensiona ni es torna a descodificar cap imatge mentre arrossegues.
 * window.CompGran.obre({a, b, hdA, hdB, etA, etB, p, enTancar(p)}): a/b = imatges que ja es veuen (es mostren de seguida),
 * hdA/hdB = promeses o URL de les versions HD, que les substitueixen quan arriben; p = posició de la cortina (0-1).
 * capa = dibuix SVG opcional damunt de les dues imatges (límits de les zones): no s'amplia amb la foto, així la ratlla queda nítida.
 */
(function () {
  var lang = (document.documentElement.lang || 'ca').slice(0, 2);
  var T = {
    ca: { titol: 'Abans i ara', tanca: 'Tanca la pantalla completa', pista: 'Llisca el dit per moure la cortina · pessiga per ampliar',
      pistaO: 'Arrossega per moure la cortina · roda del ratolí per ampliar', gira: 'Gira el mòbil per veure-ho més gran',
      cortina: 'Posició de la cortina', mida: 'Torna a la mida sencera', hd: 'Carregant les imatges en alta resolució…' },
    es: { titol: 'Antes y ahora', tanca: 'Cierra la pantalla completa', pista: 'Desliza el dedo para mover la cortina · pellizca para ampliar',
      pistaO: 'Arrastra para mover la cortina · rueda del ratón para ampliar', gira: 'Gira el móvil para verlo más grande',
      cortina: 'Posición de la cortina', mida: 'Vuelve al tamaño completo', hd: 'Cargando las imágenes en alta resolución…' },
    en: { titol: 'Then and now', tanca: 'Close full screen', pista: 'Slide your finger to move the curtain · pinch to zoom',
      pistaO: 'Drag to move the curtain · mouse wheel to zoom', gira: 'Turn your phone to see it bigger',
      cortina: 'Curtain position', mida: 'Back to full size', hd: 'Loading high-resolution images…' }
  }[lang] || null;
  if (!T) { T = { titol: 'Abans i ara', tanca: 'Tanca', pista: '', pistaO: '', gira: '', cortina: '', mida: '', hd: '' }; }
  var SVG = 'viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
  var MAX = 8;
  var obert = null;

  function obre(op) {
    if (obert) { return; }
    var tactil = window.matchMedia('(pointer: coarse)').matches;
    var reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var el = document.createElement('div');
    el.className = 'cg'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', T.titol);
    el.innerHTML =
      '<div class="cg-escena">' +
        '<div class="cg-marc"><img class="cg-a" alt="" draggable="false"><img class="cg-b" alt="" draggable="false"></div>' +
        (op.capa ? '<div class="cg-capa">' + op.capa + '</div>' : '') +
        '<div class="cg-linia" aria-hidden="true"><span class="cg-maneta"></span></div>' +
        '<span class="cg-rot cg-e"></span><span class="cg-rot cg-d"></span>' +
      '</div>' +
      '<button type="button" class="cg-boto cg-tanca" aria-label="' + T.tanca + '" title="' + T.tanca + '"><svg ' + SVG + '><path d="M18 6 6 18M6 6l12 12"/></svg></button>' +
      '<button type="button" class="cg-boto cg-mida" aria-label="' + T.mida + '" title="' + T.mida + '" hidden><svg ' + SVG + '><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg></button>' +
      '<p class="cg-pista">' + (tactil ? T.pista : T.pistaO) + '</p>' +
      '<p class="cg-gira" hidden>' + T.gira + '</p>' +
      '<p class="cg-carrega" hidden>' + T.hd + '</p>' +
      '<input class="cg-rang" type="range" min="0" max="100" step="0.5" aria-label="' + T.cortina + '">';
    var escena = el.querySelector('.cg-escena'), marc = el.querySelector('.cg-marc');
    var ia = el.querySelector('.cg-a'), ib = el.querySelector('.cg-b'), capa = el.querySelector('.cg-capa'), clauCapa = '', linia = el.querySelector('.cg-linia');
    var rotA = el.querySelector('.cg-e'), rotB = el.querySelector('.cg-d');
    var rang = el.querySelector('.cg-rang'), bMida = el.querySelector('.cg-mida'), gira = el.querySelector('.cg-gira'), carrega = el.querySelector('.cg-carrega');
    // Sense les fletxes ◀ ▶ (a pantalla completa ja és clar quin costat és cada una; així caben en una línia)
    var net = function (t) { return String(t || '').replace(/[◀▶]/g, '').trim(); };
    rotA.textContent = net(op.etA); rotB.textContent = net(op.etB);
    ia.src = op.a; ib.src = op.b;

    // Estat: p = cortina (fracció de l'amplada de la imatge), s = ampliació, tx/ty = desplaçament (px de l'escena)
    var p = op.p != null ? op.p : 0.5, s = 1, tx = 0, ty = 0, W = 0, H = 0, w0 = 0, h0 = 0;
    var ratio = op.ratio || (op.amplada && op.alcada ? op.amplada / op.alcada : 2.36);
    var pendent = false;
    function mides() {
      W = escena.clientWidth; H = escena.clientHeight;
      if (W / H > ratio) { h0 = H; w0 = H * ratio; } else { w0 = W; h0 = W / ratio; }
      marc.style.width = w0 + 'px'; marc.style.height = h0 + 'px';
      gira.hidden = !tactil || W > H || ratio < 1.3;
      // Just a sobre de l'altra pista, que en un mòbil estret fa tres o quatre línies
      if (!gira.hidden) { var pi = el.querySelector('.cg-pista'); gira.style.bottom = Math.round(el.getBoundingClientRect().bottom - pi.getBoundingClientRect().top + 8) + 'px'; }
    }
    function limita() {
      var ww = w0 * s, hh = h0 * s;
      tx = ww <= W ? (W - ww) / 2 : Math.min(0, Math.max(W - ww, tx));
      ty = hh <= H ? (H - hh) / 2 : Math.min(0, Math.max(H - hh, ty));
    }
    function pinta() {
      pendent = false;
      marc.style.transform = 'translate3d(' + tx + 'px,' + ty + 'px,0) scale(' + s + ')';
      // Moure la cortina no canvia el dibuix: només es refà quan la foto es mou o s'amplia
      if (capa && clauCapa !== (clauCapa = [tx, ty, s, w0].join())) {
        capa.style.cssText = 'left:' + tx + 'px;top:' + ty + 'px;width:' + w0 * s + 'px;height:' + h0 * s + 'px';
      }
      ib.style.clipPath = 'inset(0 0 0 ' + (p * 100).toFixed(3) + '%)';
      var x = tx + p * w0 * s;
      linia.style.transform = 'translate3d(' + x + 'px,0,0)';
      // La línia només ocupa l'alçada de la imatge
      var top = Math.max(0, ty), baix = Math.min(H, ty + h0 * s);
      linia.style.top = top + 'px'; linia.style.height = Math.max(0, baix - top) + 'px';
      linia.classList.toggle('fora', x < -2 || x > W + 2);
      // Si sobra lloc a dalt (mòbil dret), els rètols van just a sobre de la imatge
      var sobre = ty > 64 + 34;
      el.classList.toggle('sobre', sobre);
      rotA.style.top = rotB.style.top = sobre ? (ty - 34) + 'px' : '';
      el.classList.toggle('nomes-ara', x < 90); el.classList.toggle('nomes-abans', x > W - 90);
      bMida.hidden = s <= 1.01;
      rang.value = (p * 100).toFixed(1);
    }
    function demana() { if (!pendent) { pendent = true; requestAnimationFrame(pinta); } }
    function cortinaA(xPantalla) {
      var r = escena.getBoundingClientRect();
      p = Math.min(1, Math.max(0, (xPantalla - r.left - tx) / (w0 * s)));
      demana();
    }
    // Amplia (o redueix) mantenint quiet el punt (cx, cy) de l'escena
    function zoomA(s2, cx, cy, suau) {
      s2 = Math.min(MAX, Math.max(1, s2));
      var k = s2 / s;
      tx = cx - (cx - tx) * k; ty = cy - (cy - ty) * k; s = s2;
      limita();
      if (suau && !reduit) {
        marc.classList.add('suau'); linia.classList.add('suau'); if (capa) { capa.classList.add('fora'); }
        setTimeout(function () { marc.classList.remove('suau'); linia.classList.remove('suau'); if (capa) { capa.classList.remove('fora'); } }, 260);
      }
      demana();
    }

    // ---- Punter: un dit/ratolí = cortina; dos dits = ampliar i moure ----
    var punts = {}, gest = null, darrerToc = 0, darrerX = 0, darrerY = 0;
    function llista() { return Object.keys(punts).map(function (k) { return punts[k]; }); }
    function inicia2() {
      var l = llista(), r = escena.getBoundingClientRect();
      var cx = (l[0].x + l[1].x) / 2 - r.left, cy = (l[0].y + l[1].y) / 2 - r.top;
      gest = { d: Math.hypot(l[0].x - l[1].x, l[0].y - l[1].y) || 1, s: s, cx: cx, cy: cy, tx: tx, ty: ty };
    }
    escena.addEventListener('pointerdown', function (e) {
      if (e.button > 0) { return; }
      escena.setPointerCapture && escena.setPointerCapture(e.pointerId);
      punts[e.pointerId] = { x: e.clientX, y: e.clientY };
      var n = Object.keys(punts).length;
      if (n === 1) {
        // Doble toc / doble clic: amplia ×2,5 on toques, o torna a la mida sencera
        var ara = Date.now();
        if (ara - darrerToc < 300 && Math.hypot(e.clientX - darrerX, e.clientY - darrerY) < 30) {
          var r = escena.getBoundingClientRect();
          if (s > 1.01) { zoomA(1, W / 2, H / 2, true); } else { zoomA(2.5, e.clientX - r.left, e.clientY - r.top, true); }
          darrerToc = 0; gest = 'doble'; return;
        }
        darrerToc = ara; darrerX = e.clientX; darrerY = e.clientY;
        // Mida sencera: on poses el dit, hi ha la cortina. Ampliat: a prop de la línia, la cortina; lluny, mous el mapa
        // (i un toc sense moure's també hi porta la cortina)
        var re = escena.getBoundingClientRect(), xl = re.left + tx + p * w0 * s;
        if (s > 1.01 && Math.abs(e.clientX - xl) > (tactil ? 40 : 24)) {
          gest = { pan: true, x: e.clientX, y: e.clientY, tx: tx, ty: ty, mogut: false }; el.classList.add('mou');
        } else { gest = 'cortina'; el.classList.add('arrossega'); cortinaA(e.clientX); }
      } else if (n === 2) { el.classList.remove('arrossega', 'mou'); inicia2(); }
      amagaPista();
    });
    escena.addEventListener('pointermove', function (e) {
      if (!punts[e.pointerId]) { return; }
      punts[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (gest === 'cortina') { cortinaA(e.clientX); return; }
      if (gest && gest.pan) {
        var dx = e.clientX - gest.x, dy = e.clientY - gest.y;
        if (Math.abs(dx) + Math.abs(dy) > 6) { gest.mogut = true; }
        tx = gest.tx + dx; ty = gest.ty + dy; limita(); demana(); return;
      }
      if (gest && typeof gest === 'object' && !gest.pan && Object.keys(punts).length >= 2) {
        var l = llista(), r = escena.getBoundingClientRect();
        var d = Math.hypot(l[0].x - l[1].x, l[0].y - l[1].y) || 1;
        var cx = (l[0].x + l[1].x) / 2 - r.left, cy = (l[0].y + l[1].y) / 2 - r.top;
        var s2 = Math.min(MAX, Math.max(1, gest.s * d / gest.d)), k = s2 / gest.s;
        s = s2; tx = cx - (gest.cx - gest.tx) * k; ty = cy - (gest.cy - gest.ty) * k;
        limita(); demana();
      }
    });
    function deixa(e) {
      if (!punts[e.pointerId]) { return; }
      delete punts[e.pointerId];
      var n = Object.keys(punts).length;
      if (n === 0) {
        if (gest && gest.pan && !gest.mogut && e.type === 'pointerup') { cortinaA(e.clientX); }
        gest = null; el.classList.remove('arrossega', 'mou');
      } else if (n === 1 && gest && typeof gest === 'object') { gest = 'res'; }   // aixecar un dels dos dits no mou la cortina de cop
    }
    escena.addEventListener('pointerup', deixa);
    escena.addEventListener('pointercancel', deixa);
    escena.addEventListener('lostpointercapture', deixa);
    escena.addEventListener('wheel', function (e) {
      e.preventDefault();
      var r = escena.getBoundingClientRect(), f = Math.exp(-(e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY) * 0.0018);
      zoomA(s * f, e.clientX - r.left, e.clientY - r.top, false);
      amagaPista();
    }, { passive: false });
    escena.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    bMida.addEventListener('click', function () { zoomA(1, W / 2, H / 2, true); });

    // Teclat: fletxes = cortina, +/- = ampliar, Esc = tanca
    rang.addEventListener('input', function () { p = Number(rang.value) / 100; demana(); });
    function tecla(e) {
      if (e.key === 'Escape') { e.preventDefault(); tanca(); return; }
      if (e.target === rang && e.key !== 'Tab') { return; }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); p = Math.min(1, Math.max(0, p + (e.key === 'ArrowLeft' ? -0.02 : 0.02))); demana(); }
      else if (e.key === '+' || e.key === '=') { zoomA(s * 1.5, W / 2, H / 2, true); }
      else if (e.key === '-') { zoomA(s / 1.5, W / 2, H / 2, true); }
      else if (e.key === 'Tab') {   // el focus queda dins de la pantalla completa
        var f = [].filter.call(el.querySelectorAll('button, input'), function (x) { return !x.hidden; });
        var i = f.indexOf(document.activeElement);
        if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
      }
    }
    document.addEventListener('keydown', tecla);

    var pistaFeta = false;
    function amagaPista() { if (pistaFeta) { return; } pistaFeta = true; el.classList.add('pista-feta'); }
    setTimeout(amagaPista, 4500);

    // HD: les versions grans substitueixen les que ja es veien quan s'han descodificat (sense parpelleig)
    function hd(img, u) {
      if (!u) { return Promise.resolve(); }
      return Promise.resolve(u).then(function (url) {
        if (!url || url === img.getAttribute('src')) { return; }
        var n = new Image(); n.decoding = 'async'; n.src = url;
        return (n.decode ? n.decode() : new Promise(function (ok, ko) { n.onload = ok; n.onerror = ko; })).then(function () {
          if (obert && obert.el === el) { img.src = url; }
        });
      }).catch(function () {});
    }
    var esperaHd = setTimeout(function () { carrega.hidden = false; }, 700);
    Promise.all([hd(ia, op.hdA), hd(ib, op.hdB)]).then(function () { clearTimeout(esperaHd); carrega.hidden = true; });

    function redim() { var cx = W ? (W / 2 - tx) / (w0 * s) : 0.5, cy = H ? (H / 2 - ty) / (h0 * s) : 0.5; mides(); tx = W / 2 - cx * w0 * s; ty = H / 2 - cy * h0 * s; limita(); demana(); }
    var abans = document.activeElement, surt = null;
    function tanca(perEnrere) {
      if (!obert || obert.el !== el) { return; }
      obert = null;
      document.removeEventListener('keydown', tecla);
      window.removeEventListener('resize', redim);
      document.documentElement.classList.remove('cg-obert');
      if (op.enTancar) { op.enTancar(p); }
      el.classList.remove('si');
      setTimeout(function () { el.remove(); }, reduit ? 0 : 200);
      if (abans && abans.focus) { abans.focus({ preventScroll: true }); }
      if (surt && perEnrere !== true) { surt(); } surt = null;
    }
    el.querySelector('.cg-tanca').addEventListener('click', function () { tanca(); });

    document.body.appendChild(el);
    document.documentElement.classList.add('cg-obert');
    obert = { el: el, tanca: tanca };
    mides(); limita(); pinta();
    window.addEventListener('resize', redim);
    requestAnimationFrame(function () { el.classList.add('si'); });
    // Botó «enrere» del mòbil: tanca la pantalla completa en lloc de sortir de la pàgina
    if (window.fullApp && window.fullApp.capa) { surt = window.fullApp.capa(function () { tanca(true); }); }
    setTimeout(function () { el.querySelector('.cg-tanca').focus({ preventScroll: true }); }, 30);
  }

  window.CompGran = { obre: obre, tanca: function () { if (obert) { obert.tanca(); } }, obert: function () { return !!obert; } };
})();
