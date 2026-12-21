// Portada del mòbil com una història en tres capítols: Avui → Aquesta setmana → La temporada (només html.historia,
// que posa l'script de dins de index.html amb la mateixa condició que el mode app: a l'ordinador, res).
//
// No hi ha cap bloc nou ni cap xifra nova: cada bloc de la portada porta data-cap="avui|setmana|temporada" i aquí
// només es tria quin capítol es veu (html[data-hist]); l'estil que els amaga és al <head> de index.html, perquè no
// surtin abans d'hora. Es passa de capítol tocant la barra, lliscant el dit de costat o amb la targeta del final.
// Res es mou sol: no hi ha passi automàtic.
(function () {
  'use strict';
  var html = document.documentElement;
  if (!html.classList.contains('historia') || window.historiaPortada) { return; }
  var LANG = (html.lang || 'ca').slice(0, 2);
  var CAPS = ['avui', 'setmana', 'temporada'];
  var T = {
    ca: { nav: 'La neu en tres capítols', avui: 'Avui', setmana: 'Aquesta setmana', temporada: 'La temporada',
      seg: 'Següent', de: ' de ', inici: 'Torna a l\'inici',
      sub: { avui: 'El mapa i les xifres de l\'última imatge clara', setmana: 'Abans i ara, la cota dia a dia i el gruix a les estacions', temporada: 'Com va la temporada, comparada amb les anteriors i des del 2000' },
      pista: 'Llisca de costat per canviar de capítol' },
    es: { nav: 'La nieve en tres capítulos', avui: 'Hoy', setmana: 'Esta semana', temporada: 'La temporada',
      seg: 'Siguiente', de: ' de ', inici: 'Vuelve al inicio',
      sub: { avui: 'El mapa y las cifras de la última imagen despejada', setmana: 'Antes y ahora, la cota día a día y el espesor en las estaciones', temporada: 'Cómo va la temporada, comparada con las anteriores y desde 2000' },
      pista: 'Desliza de lado para cambiar de capítulo' },
    en: { nav: 'Snow in three chapters', avui: 'Today', setmana: 'This week', temporada: 'The season',
      seg: 'Next', de: ' of ', inici: 'Back to the start',
      sub: { avui: 'The map and figures from the latest clear image', setmana: 'Before and now, the day-by-day snow line and depth at the stations', temporada: 'How the season is going, against past seasons and since 2000' },
      pista: 'Swipe sideways to change chapter' }
  }[LANG] || null;
  if (!T) { return; }
  var lloc = document.getElementById('hist-lloc'), barra = document.getElementById('hist-barra'), seg = document.getElementById('hist-seg');
  if (!lloc || !barra || !seg) { return; }
  var reduit = window.matchMedia('(prefers-reduced-motion: reduce)');
  var mq = window.matchMedia('(max-width: 700px), (pointer: coarse) and (max-height: 500px)');
  var actual = html.getAttribute('data-hist') || 'avui';
  function vibra(ms) { if (window.appMobil && window.appMobil.vibra) { window.appMobil.vibra(ms); } }

  // --- Barra: tres segments amb una línia que s'omple a mesura que avances dins del capítol (com una història)
  barra.setAttribute('aria-label', T.nav);
  var botons = CAPS.map(function (c) {
    var b = barra.querySelector('[data-hist="' + c + '"]');
    b.querySelector('.hb-nom').textContent = T[c];
    b.addEventListener('click', function () { if (c !== actual) { vibra(8); posa(c, { dir: CAPS.indexOf(c) > CAPS.indexOf(actual) ? 1 : -1 }); } else { puja(); } });
    return b;
  });
  var omples = botons.map(function (b) { return b.querySelector('.hb-ple'); });
  barra.hidden = false;

  // La targeta del final del capítol: el següent (o, a l'últim, tornar a Avui)
  function pintaSeg() {
    var i = CAPS.indexOf(actual), n = CAPS[(i + 1) % CAPS.length], ultim = i === CAPS.length - 1;
    seg.querySelector('.hs-et').textContent = ultim ? T.inici : T.seg + ' · ' + (i + 2) + T.de + CAPS.length;
    seg.querySelector('.hs-nom').textContent = T[n];
    seg.querySelector('.hs-sub').textContent = T.sub[n];
    seg.classList.toggle('hs-torna', ultim);
    seg.hidden = false;
  }
  seg.addEventListener('click', function () {
    var i = CAPS.indexOf(actual); vibra(8);
    posa(CAPS[(i + 1) % CAPS.length], { dir: i === CAPS.length - 1 ? -1 : 1 });
  });

  function marcaBotons() {
    var i = CAPS.indexOf(actual);
    botons.forEach(function (b, j) {
      if (j === i) { b.setAttribute('aria-current', 'step'); } else { b.removeAttribute('aria-current'); }
      omples[j].style.transform = 'scaleX(' + (j < i ? 1 : 0) + ')';
    });
    progres();
  }

  // On comença el capítol (la barra al seu lloc, sota la capçalera plegada)
  function cmH() { return parseFloat(getComputedStyle(html).getPropertyValue('--cm-h')) || 52; }
  function iniciY() { return window.scrollY + lloc.getBoundingClientRect().top - cmH(); }
  function puja() {
    var y = iniciY();
    if (window.scrollY > y + 2) { window.scrollTo({ top: Math.max(0, y), behavior: reduit.matches ? 'auto' : 'smooth' }); }
  }

  // Progrés dins del capítol: de la barra fins a la targeta del final (una lectura per fotograma de scroll, sense escriure layout)
  var pend = false;
  function progres() {
    pend = false;
    var i = CAPS.indexOf(actual), r0 = lloc.getBoundingClientRect().top, r1 = seg.getBoundingClientRect().top;
    var total = r1 - r0 - window.innerHeight * 0.55, fet = cmH() - r0;
    var p = total > 0 ? Math.max(0, Math.min(1, fet / total)) : 0;
    omples[i].style.transform = 'scaleX(' + p.toFixed(3) + ')';
  }
  window.addEventListener('scroll', function () { if (!pend) { pend = true; requestAnimationFrame(progres); } }, { passive: true });

  // Barra enganxada a dalt quan el seu lloc surt de la pantalla (IntersectionObserver: res a cada scroll)
  if ('IntersectionObserver' in window) {
    var io = null;
    var observa = function () {
      if (io) { io.disconnect(); }
      io = new IntersectionObserver(function (es) {
        var e = es[0], fora = !e.isIntersecting && e.boundingClientRect.top < cmH() + 1;
        barra.classList.toggle('fixa', fora);
      }, { rootMargin: '-' + Math.round(cmH() + 1) + 'px 0px 0px 0px', threshold: [0, 1] });
      io.observe(lloc);
    };
    observa();
  }

  // --- Canviar de capítol
  var entra = [];
  function posa(c, o) {
    o = o || {};
    if (CAPS.indexOf(c) < 0 || c === actual) { return; }
    // El que s'estava reproduint al capítol que marxa (timelapse, temporada) s'atura: no gasta mentre no es veu
    [].forEach.call(document.querySelectorAll('[data-cap="' + actual + '"] .boto-play[aria-pressed="true"]'), function (b) { b.click(); });
    actual = c;
    html.setAttribute('data-hist', c);
    try { sessionStorage.setItem('hist:' + LANG, JSON.stringify({ c: c, t: Date.now() })); } catch (e) {}
    marcaBotons(); pintaSeg();
    if (!o.quiet) {
      var y = iniciY();
      if (window.scrollY > y + 2) { html.style.scrollBehavior = 'auto'; window.scrollTo(0, Math.max(0, y)); html.style.scrollBehavior = ''; }
      if (!reduit.matches) {
        entra.forEach(function (el) { el.classList.remove('hist-entra', 'hist-entra-e'); });
        entra = [].slice.call(document.querySelectorAll('[data-cap="' + c + '"]'));
        entra.forEach(function (el) { el.classList.add(o.dir < 0 ? 'hist-entra-e' : 'hist-entra'); });
        setTimeout(function () { entra.forEach(function (el) { el.classList.remove('hist-entra', 'hist-entra-e'); }); entra = []; }, 450);
      }
    }
    // Mapes i gràfics del capítol nou s'ajusten a la mida quan ja es veuen (després de pintar el toc, com les pestanyes)
    requestAnimationFrame(function () { setTimeout(function () { window.dispatchEvent(new Event('resize')); }, 0); });
  }

  // Un enllaç o un salt a un bloc d'un altre capítol (p. ex. «Canvi de gruix» → Observació en directe) obre aquell capítol
  function capDe(el) { var b = el && el.closest && el.closest('[data-cap]'); return b ? b.getAttribute('data-cap') : null; }
  function perHash(h) {
    var el = null; try { el = h && h.length > 1 && document.getElementById(decodeURIComponent(h.slice(1))); } catch (e) {}
    var c = capDe(el); if (c && c !== actual) { posa(c, { quiet: true }); return el; }
    return null;
  }
  document.addEventListener('click', function (ev) {
    var a = ev.target.closest && ev.target.closest('a[href*="#"]'); if (!a) { return; }
    var u; try { u = new URL(a.href, location.href); } catch (e) { return; }
    if (u.pathname.replace(/index\.html$/, '') === location.pathname.replace(/index\.html$/, '') && u.search === location.search) { perHash(u.hash); }
  }, true);
  window.addEventListener('hashchange', function () { var el = perHash(location.hash); if (el) { el.scrollIntoView(); } });
  var siv = Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView = function () {
    var c = capDe(this); if (c && c !== actual && html.classList.contains('historia')) { posa(c, { quiet: true }); }
    return siv.apply(this, arguments);
  };

  // --- Lliscar el dit de costat: el capítol segueix el dit i, si passa del llindar, canvia
  var FORA = 'input, select, textarea, [contenteditable], .llisca-temp, [role="slider"], [role="dialog"], .leaflet-container, .mapa-caixa, .maplibregl-map, canvas, .fitxa-zona svg, .comparador, .tl-marc, .pest-barra, .xips, .orients, .fa-full, .fa-fons, #portada, .barra-app, .presenta, .mapa-gran, .ll-tip, .dd-mapa';
  function llisca(el) {
    for (; el && el !== document.body; el = el.parentElement) {
      if (el.scrollWidth > el.clientWidth + 4) { var ov = getComputedStyle(el).overflowX; if (ov === 'auto' || ov === 'scroll') { return true; } }
    }
    return false;
  }
  var x0 = null, y0 = 0, t0 = 0, dx = 0, decidit = false, hor = false, mogut = [];
  function mou(d) {
    if (!mogut.length) { mogut = [].slice.call(document.querySelectorAll('[data-cap="' + actual + '"]')); }
    var i = CAPS.indexOf(actual), vora = (d > 0 && i === 0) || (d < 0 && i === CAPS.length - 1);
    var v = d * (vora ? 0.12 : 0.35);
    mogut.forEach(function (el) { el.style.translate = v.toFixed(1) + 'px 0'; el.style.opacity = vora ? '' : String(1 - Math.min(0.35, Math.abs(d) / 900)); });
  }
  function solta(animat) {
    var els = mogut; mogut = [];
    els.forEach(function (el) {
      if (animat && !reduit.matches) { el.style.transition = 'translate .22s cubic-bezier(.2,.8,.2,1), opacity .22s'; setTimeout(function () { el.style.transition = ''; }, 240); }
      el.style.translate = ''; el.style.opacity = '';
    });
  }
  var main = document.getElementById('contingut') || document.body;
  main.addEventListener('touchstart', function (e) {
    x0 = null;
    if (!html.classList.contains('historia') || e.touches.length !== 1 || html.classList.contains('fa-obert')) { return; }
    var t = e.touches[0];
    if (t.clientX < 24 || t.clientX > window.innerWidth - 24) { return; }   // la vora és el gest d'enrere del sistema
    var dins = e.target.closest && e.target.closest('[data-cap], #hist-lloc, #hist-seg');
    if (!dins || (e.target.closest(FORA) && !e.target.closest('#hist-barra')) || llisca(e.target)) { return; }
    x0 = t.clientX; y0 = t.clientY; t0 = Date.now(); dx = 0; decidit = false; hor = false;
  }, { passive: true });
  main.addEventListener('touchmove', function (e) {
    if (x0 === null) { return; }
    var t = e.touches[0], ddx = t.clientX - x0, ddy = t.clientY - y0;
    if (!decidit && (Math.abs(ddx) > 12 || Math.abs(ddy) > 12)) {
      decidit = true; hor = Math.abs(ddx) > Math.abs(ddy) * 1.6;
      if (!hor) { x0 = null; return; }
    }
    if (hor) { dx = ddx; if (!reduit.matches) { mou(dx); } }
  }, { passive: true });
  function acaba() {
    if (x0 === null) { return; }
    x0 = null;
    if (!hor) { return; }
    var rapid = Math.abs(dx) > 40 && Date.now() - t0 < 300;
    var dir = (Math.abs(dx) > Math.min(110, window.innerWidth * 0.26) || rapid) ? (dx < 0 ? 1 : -1) : 0;
    var i = CAPS.indexOf(actual), n = i + dir;
    if (dir && n >= 0 && n < CAPS.length) { solta(false); vibra(10); posa(CAPS[n], { dir: dir }); }
    else { if (dir) { vibra(18); } solta(true); }
  }
  main.addEventListener('touchend', acaba, { passive: true });
  main.addEventListener('touchcancel', function () { if (x0 !== null) { x0 = null; solta(true); } }, { passive: true });

  // A «Aquesta setmana» primer Sentinel-2 (Abans i ara) i després la cota diària de VIIRS (regla: Sentinel-2 davant)
  var dd = document.getElementById('dia-a-dia'), pm = document.getElementById('pest-mapes'), ddLloc = dd && document.createComment('dia-a-dia');
  function ordena(si) {
    if (!dd || !pm) { return; }
    if (si && dd.nextElementSibling !== pm.nextElementSibling && pm.compareDocumentPosition(dd) & Node.DOCUMENT_POSITION_PRECEDING) { dd.parentNode.insertBefore(ddLloc, dd); pm.parentNode.insertBefore(dd, pm.nextSibling); }
    else if (!si && ddLloc.parentNode) { ddLloc.parentNode.insertBefore(dd, ddLloc); ddLloc.remove(); }
  }
  ordena(true);

  // Si el telèfon passa a mida d'ordinador (o al revés), tot torna a ser una sola pàgina
  function mira() {
    var si = mq.matches;
    ordena(si);
    html.classList.toggle('historia', si);
    if (si) { html.setAttribute('data-hist', actual); } else { html.removeAttribute('data-hist'); barra.classList.remove('fixa'); }
  }
  if (mq.addEventListener) { mq.addEventListener('change', mira); } else if (mq.addListener) { mq.addListener(mira); }

  marcaBotons(); pintaSeg();
  // Arribar amb #bloc d'un altre capítol (p. ex. index.html#observacio)
  var inicial = perHash(location.hash);
  if (inicial) { requestAnimationFrame(function () { inicial.scrollIntoView(); }); }

  window.historiaPortada = { posa: function (c) { posa(c, {}); }, actual: function () { return actual; } };
})();
