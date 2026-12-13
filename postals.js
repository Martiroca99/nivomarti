// Galeria de postals del dia (postals.html).
// - La llista és dades/postals.json, que escriu scripts/postal.py (arxiva) cada cop que hi ha una postal nova:
//   {d: data, cim, nom, alt, y: on queda el cim (fracció de l'alçada), f: 1600x900, p: miniatura 640x360}.
// - Graella per temporades (la més nova, gran), miniatures amb càrrega diferida i un visor amb fletxes, teclat i
//   lliscament. Cada postal té enllaç propi (postals.html#2026-12-07) i es pot compartir com a imatge 1080x1350
//   amb la mateixa finestra de targeta.js. Tot al navegador: cap consulta a l'Earth Engine.
(function () {
  'use strict';
  var lang = (document.documentElement.lang || 'ca').slice(0, 2);
  var LOC = { ca: 'ca-ES', es: 'es-ES', en: 'en-GB' }[lang] || 'ca-ES';
  var T = {
    ca: { temporada: 'Temporada', nova: 'La més nova', compte: '{0} postals des del {1}', una: '1 postal, del {0}', cap: 'Encara no hi ha cap postal.',
      error: "No s'han pogut carregar les postals.", cim: 'Pàgina del cim', comp: '📸 Comparteix', baixa: '⬇ Baixa', tanca: 'Tanca', ant: 'Anterior', seg: 'Següent',
      veure: 'Veure la postal de {0}, {1}', font: 'Sentinel-2 · color real · 10 m per píxel · © Copernicus', titol: 'Postal del dia', web: 'La neu en xifres',
      text: '{0} des de l\'espai, {1}' },
    es: { temporada: 'Temporada', nova: 'La más nueva', compte: '{0} postales desde el {1}', una: '1 postal, del {0}', cap: 'Todavía no hay ninguna postal.',
      error: 'No se han podido cargar las postales.', cim: 'Página de la cumbre', comp: '📸 Comparte', baixa: '⬇ Descarga', tanca: 'Cerrar', ant: 'Anterior', seg: 'Siguiente',
      veure: 'Ver la postal de {0}, {1}', font: 'Sentinel-2 · color real · 10 m por píxel · © Copernicus', titol: 'Postal del día', web: 'La nieve en cifras',
      text: '{0} desde el espacio, {1}' },
    en: { temporada: 'Season', nova: 'Newest', compte: '{0} pictures since {1}', una: '1 picture, from {0}', cap: 'There are no pictures yet.',
      error: 'The pictures could not be loaded.', cim: 'Peak page', comp: '📸 Share', baixa: '⬇ Download', tanca: 'Close', ant: 'Previous', seg: 'Next',
      veure: 'View the picture of {0}, {1}', font: 'Sentinel-2 · true colour · 10 m per pixel · © Copernicus', titol: 'Picture of the day', web: 'Snow in Numbers',
      text: '{0} from space, {1}' }
  }[lang] || null;
  var cont = document.getElementById('postals');
  if (!T || !cont) { return; }

  var llista = [];
  function fmt(s) { var a = arguments; return s.replace(/\{(\d)\}/g, function (m, i) { return a[+i + 1]; }); }
  function dia(d, llarg) {
    return new Date(d + 'T12:00:00').toLocaleDateString(LOC, llarg ? { day: 'numeric', month: 'long', year: 'numeric' } : { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function metres(m) { return Number(m).toLocaleString(lang === 'en' ? 'en-GB' : 'ca-ES') + ' m'; }   // 2.833 m (ca/es), 2,833 m (en), com a la resta del web
  function temporada(d) { var y = +d.slice(0, 4), m = +d.slice(5, 7); var a = m >= 9 ? y : y - 1; return a + '-' + String(a + 1).slice(2); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) { e.className = cls; } if (text != null) { e.textContent = text; } return e; }

  // ------------------------------------------------------------------ graella
  function pinta() {
    cont.textContent = '';
    if (!llista.length) { cont.appendChild(el('p', 'postals-compte', T.cap)); return; }
    var ultima = llista[llista.length - 1].d;
    cont.appendChild(el('p', 'postals-compte', llista.length === 1 ? fmt(T.una, dia(ultima, true)) : fmt(T.compte, llista.length, dia(ultima, true))));
    var grup = null, graella = null;
    var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { carrega(e.target); io.unobserve(e.target); } });
    }, { rootMargin: '300px 0px' }) : null;
    llista.forEach(function (p, i) {
      var t = temporada(p.d);
      if (t !== grup) {
        grup = t;
        cont.appendChild(el('h2', null, T.temporada + ' ' + t));
        graella = el('div', 'postals-graella');
        cont.appendChild(graella);
      }
      var b = el('button', 'postal-t' + (i === 0 ? ' nova' : ''));
      b.type = 'button';
      b.setAttribute('aria-label', fmt(T.veure, p.nom, dia(p.d, true)));
      var img = el('img');
      img.alt = ''; img.decoding = 'async'; img.width = 640; img.height = 360;
      img.dataset.src = i === 0 ? p.f : p.p;
      if (i === 0) { img.fetchPriority = 'high'; }
      if (i === 0) { b.style.setProperty('--cim-y', Math.round(p.y * 100) + '%'); b.appendChild(el('span', 'xip-nova', T.nova)); }
      b.insertBefore(img, b.firstChild);
      var tx = el('span', 'postal-text'), nom = el('b', null, p.nom);
      nom.appendChild(el('small', null, metres(p.alt)));
      var tm = el('time', null, dia(p.d)); tm.dateTime = p.d;
      tx.appendChild(nom); tx.appendChild(tm); b.appendChild(tx);
      b.addEventListener('click', function () { obre(i); });
      graella.appendChild(b);
      if (io && i > 0) { io.observe(img); } else { carrega(img); }
    });
  }
  function carrega(img) {
    if (!img.dataset.src) { return; }
    img.onload = function () { img.classList.add('carregada'); };
    img.src = img.dataset.src; delete img.dataset.src;
    if (img.complete && img.naturalWidth) { img.classList.add('carregada'); }
  }

  // ------------------------------------------------------------------ visor
  var pv = null, actual = -1, anterior = null;
  function obre(i) {
    if (!pv) { construeix(); }
    anterior = anterior || document.activeElement;
    document.body.appendChild(pv);
    document.documentElement.style.overflow = 'hidden';
    mostra(i);
    pv.querySelector('.pv-tanca').focus();
  }
  function tanca() {
    if (!pv || !pv.parentNode) { return; }
    pv.remove(); actual = -1;
    document.documentElement.style.overflow = '';
    if (location.hash) { history.replaceState(null, '', location.pathname + location.search); }
    if (anterior && anterior.focus) { anterior.focus(); }
    anterior = null;
  }
  function construeix() {
    pv = el('div', 'pv');
    pv.setAttribute('role', 'dialog'); pv.setAttribute('aria-modal', 'true'); pv.setAttribute('aria-labelledby', 'pv-t');
    pv.innerHTML = '<span class="pv-compte"></span><button type="button" class="pv-tanca">×</button>' +
      '<button type="button" class="pv-fletxa pv-ant">‹</button><button type="button" class="pv-fletxa pv-seg">›</button>' +
      '<div class="pv-marc"><img alt=""><span class="pv-pin"></span></div>' +
      '<div class="pv-peu"><h3 class="pv-titol" id="pv-t"><a></a><small></small></h3><div class="pv-accions">' +
      '<a class="pv-cim"></a><button type="button" class="pv-principal pv-comp"></button><a class="pv-baixa"></a></div></div>' +
      '<div class="pv-tira"></div>';
    pv.querySelector('.pv-tanca').setAttribute('aria-label', T.tanca);
    pv.querySelector('.pv-ant').setAttribute('aria-label', T.ant);
    pv.querySelector('.pv-seg').setAttribute('aria-label', T.seg);
    pv.querySelector('.pv-cim').textContent = T.cim + ' →';
    pv.querySelector('.pv-comp').textContent = T.comp;
    pv.querySelector('.pv-baixa').textContent = T.baixa;
    pv.querySelector('.pv-tanca').addEventListener('click', tanca);
    pv.querySelector('.pv-ant').addEventListener('click', function () { mou(-1); });
    pv.querySelector('.pv-seg').addEventListener('click', function () { mou(1); });
    pv.querySelector('.pv-comp').addEventListener('click', function () { comparteix(llista[actual]); });
    pv.addEventListener('click', function (e) { if (e.target === pv) { tanca(); } });
    // Tira de miniatures a sota: totes les postals, la que es veu marcada; en tocar-ne una, s'hi salta
    var tira = pv.querySelector('.pv-tira');
    llista.forEach(function (p, i) {
      var b = el('button', 'pv-mini'); b.type = 'button';
      b.setAttribute('aria-label', fmt(T.veure, p.nom, dia(p.d, true)));
      var im = el('img'); im.alt = ''; im.loading = 'lazy'; im.decoding = 'async'; im.src = p.p; im.width = 96; im.height = 54;
      b.appendChild(im);
      b.addEventListener('click', function (e) { e.stopPropagation(); mostra(i); });
      tira.appendChild(b);
    });
    var img = pv.querySelector('.pv-marc img');
    img.addEventListener('load', function () { img.classList.remove('esvaint'); posaPin(); });
    // Lliscar a l'esquerra o a la dreta al mòbil
    var x0 = null, y0 = 0;
    pv.addEventListener('touchstart', function (e) { if (e.touches.length === 1) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; } }, { passive: true });
    pv.addEventListener('touchend', function (e) {
      if (x0 == null) { return; }
      var dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) { mou(dx < 0 ? 1 : -1); }
    }, { passive: true });
    document.addEventListener('keydown', function (e) {
      if (!pv.parentNode || document.querySelector('.tg-fons')) { return; }
      if (e.key === 'Escape') { tanca(); } else if (e.key === 'ArrowRight') { mou(1); } else if (e.key === 'ArrowLeft') { mou(-1); }
    });
    window.addEventListener('resize', posaPin);
  }
  function mou(k) { var i = actual + k; if (i >= 0 && i < llista.length) { mostra(i); } }
  function mostra(i) {
    actual = i;
    var p = llista[i], img = pv.querySelector('.pv-marc img');
    img.classList.add('esvaint');
    img.src = p.f;
    img.alt = p.nom + ', ' + dia(p.d, true) + ' (Sentinel-2)';
    if (img.complete && img.naturalWidth) { img.classList.remove('esvaint'); }
    pv.querySelector('.pv-pin').textContent = p.nom;
    var a = pv.querySelector('.pv-titol a');
    a.textContent = p.nom + ' · ' + metres(p.alt); a.href = 'cims/' + p.cim + '.html';
    pv.querySelector('.pv-titol small').textContent = dia(p.d, true) + ' · ' + T.font;
    pv.querySelector('.pv-cim').href = 'cims/' + p.cim + '.html';
    var bx = pv.querySelector('.pv-baixa');
    bx.href = p.f; bx.setAttribute('download', 'postal-' + p.cim + '-' + p.d + '.webp');
    pv.querySelector('.pv-compte').textContent = (i + 1) + ' / ' + llista.length;
    pv.querySelector('.pv-ant').disabled = i === 0;
    pv.querySelector('.pv-seg').disabled = i === llista.length - 1;
    var minis = pv.querySelectorAll('.pv-mini');
    [].forEach.call(minis, function (m, j) { if (j === i) { m.setAttribute('aria-current', 'true'); } else { m.removeAttribute('aria-current'); } });
    var mi = minis[i], tr = mi && mi.parentNode;
    if (tr && tr.scrollWidth > tr.clientWidth) {
      tr.scrollTo({ left: mi.offsetLeft - (tr.clientWidth - mi.offsetWidth) / 2, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
    history.replaceState(null, '', '#' + p.d);
    posaPin();
    [i - 1, i + 1].forEach(function (j) { if (llista[j]) { new Image().src = llista[j].f; } });   // les veïnes, a punt
  }
  function posaPin() {
    if (!pv || actual < 0) { return; }
    var p = llista[actual], m = pv.querySelector('.pv-marc'), W = m.clientWidth, H = m.clientHeight;
    var s = Math.max(W / 1600, H / 900), ih = 900 * s;            // object-fit: cover, centrat
    var pin = pv.querySelector('.pv-pin');
    pin.style.left = Math.round(W / 2) + 'px';
    pin.style.top = Math.round(H / 2 + (p.y - 0.5) * ih) + 'px';
  }

  // ------------------------------------------------------------------ imatge per compartir (1080 x 1350)
  function arrodonit(x, X, Y, w, h, r) {
    x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r);
    x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath();
  }
  function encaixa(x, text, mida, pes, maxW) {
    var m = mida; do { x.font = pes + ' ' + m + 'px ' + FONT; m -= 2; } while (x.measureText(text).width > maxW && m > 20);
  }
  var FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  function fesTargeta(p) {
    return new Promise(function (ok, ko) {
      var im = new Image(); im.onload = function () { ok(im); }; im.onerror = ko; im.src = p.f;
    }).then(function (im) {
      var W = 1080, H = 1350, FH = 940, c = document.createElement('canvas'); c.width = W; c.height = H;
      var x = c.getContext('2d');
      var g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#12345f'); g.addColorStop(1, '#08162e');
      x.fillStyle = g; x.fillRect(0, 0, W, H);
      // Foto a dalt, sense ampliar: un tall de 900 px d'alçada de la imatge de 1600 x 900, centrat al cim
      var sh = im.naturalHeight, sw = Math.round(sh * W / FH), sx = Math.round((im.naturalWidth - sw) / 2);
      x.imageSmoothingQuality = 'high';
      x.drawImage(im, sx, 0, sw, sh, 0, 0, W, FH);
      var vel = x.createLinearGradient(0, FH - 180, 0, FH); vel.addColorStop(0, 'rgba(8,22,46,0)'); vel.addColorStop(1, 'rgba(10,30,60,.9)');
      x.fillStyle = vel; x.fillRect(0, FH - 180, W, 180);
      var dalt = x.createLinearGradient(0, 0, 0, 150); dalt.addColorStop(0, 'rgba(8,22,46,.55)'); dalt.addColorStop(1, 'rgba(8,22,46,0)');
      x.fillStyle = dalt; x.fillRect(0, 0, W, 150);
      x.fillStyle = '#fff'; x.textBaseline = 'alphabetic';
      x.font = '700 30px ' + FONT; x.fillText('❄ ' + T.web, 54, 70);
      x.font = '600 26px ' + FONT; x.globalAlpha = .85; x.textAlign = 'right'; x.fillText(T.titol, W - 54, 70); x.globalAlpha = 1; x.textAlign = 'left';
      // Marca del cim
      var py = Math.round(p.y * FH), px = W / 2;
      x.font = '700 30px ' + FONT;
      var tw = x.measureText(p.nom).width + 36;
      x.fillStyle = 'rgba(8,22,46,.62)'; arrodonit(x, px - tw / 2, py - 72, tw, 50, 25); x.fill();
      x.fillStyle = '#fff'; x.textAlign = 'center'; x.fillText(p.nom, px, py - 36); x.textAlign = 'left';
      x.beginPath(); x.arc(px, py, 7, 0, Math.PI * 2); x.lineWidth = 3; x.strokeStyle = '#fff'; x.stroke();
      x.fillStyle = 'rgba(255,255,255,.35)'; x.fill();
      // Text a baix
      var M = 54;
      encaixa(x, p.nom, 74, '800', W - 2 * M); x.fillStyle = '#fff'; x.fillText(p.nom, M, FH + 104);
      x.font = '600 38px ' + FONT; x.fillStyle = '#cfe0f7'; x.fillText(metres(p.alt) + ' · ' + dia(p.d, true), M, FH + 160);
      x.font = '500 25px ' + FONT; x.fillStyle = '#9fb7d8'; x.fillText(T.font, M, FH + 212);
      var url = 'martiroca99.github.io/nivomarti';
      x.font = '700 27px ' + FONT; x.fillStyle = '#fff'; x.fillText(url, M, H - 58);
      x.fillStyle = '#5aa2ff'; x.fillRect(M, H - 104, 64, 5);
      return c;
    });
  }
  function comparteix(p) {
    if (!window.TargetaNeu) { return; }
    var url = location.href.split('#')[0] + '#' + p.d;
    window.TargetaNeu.obre({ nom: p.nom, url: url, text: fmt(T.text, p.nom, dia(p.d, true)), fitxer: 'postal-' + p.cim + '-' + p.d + '.jpg',
      fes: function () { return fesTargeta(p); } });
  }

  // ------------------------------------------------------------------ inici
  fetch('dades/postals.json').then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); }).then(function (j) {
    llista = (j.postals || []).filter(function (p) { return p && p.d && p.f; }).sort(function (a, b) { return a.d < b.d ? 1 : -1; });
    pinta();
    var h = decodeURIComponent(location.hash.slice(1)), k = -1;
    llista.forEach(function (p, i) { if (p.d === h) { k = i; } });
    if (k >= 0) { obre(k); }
    window.addEventListener('hashchange', function () {
      var h2 = location.hash.slice(1), j2 = -1;
      llista.forEach(function (p, i) { if (p.d === h2) { j2 = i; } });
      if (j2 >= 0 && j2 !== actual) { obre(j2); }
    });
  }).catch(function () { cont.textContent = ''; if (window.avisError) { window.avisError(cont, T.error); } else { cont.appendChild(el('p', 'postals-compte', T.error)); } });
})();
