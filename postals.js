// Galeria de postals del dia (postals.html).
// - La llista és dades/postals.json, que escriu scripts/postal.py (arxiva) cada cop que hi ha una postal nova:
//   {d: data, cim, nom, alt, y: on queda el cim (fracció de l'alçada), f: 1600x900, p: miniatura 960x540,
//   h: 3200x1800}, i v, la versió del revelat, que va a l'adreça de cada foto.
// - Graella per temporades (la més nova, gran), miniatures amb càrrega diferida i un visor amb fletxes, teclat i
//   lliscament. Cada postal té enllaç propi (postals.html#2026-12-07) i es pot compartir com a imatge 1080x1350
//   amb la mateixa finestra de targeta.js. Tot al navegador: cap consulta a l'Earth Engine.
(function () {
  'use strict';
  var lang = (document.documentElement.lang || 'ca').slice(0, 2);
  var LOC = { ca: 'ca-ES', es: 'es-ES', en: 'en-GB' }[lang] || 'ca-ES';
  var T = {
    ca: { temporada: 'Temporada', nova: 'La més nova', compte: '{0} postals des del {1}', una: '1 postal, del {0}', cap: 'Encara no hi ha cap postal.',
      error: "No s'han pogut carregar les postals.", falla: "La foto no s'ha pogut carregar.", cim: 'Pàgina del cim', comp: 'Comparteix', baixa: 'Baixa en HD', cimC: 'El cim', baixaC: 'Baixa', tanca: 'Tanca', pc: 'Pantalla completa', pcSurt: 'Surt de la pantalla completa',
      pista: 'Llisca per passar de postal · pessiga o fes doble toc per ampliar', pistaO: 'Fletxes per passar de postal · roda del ratolí o doble clic per ampliar', ant: 'Anterior', seg: 'Següent',
      veure: 'Veure la postal de {0}, {1}', font: 'Sentinel-2 · color real · 10\u00a0m per píxel', titol: 'Postal del dia', web: 'La neu en xifres',
      text: '{0} des de l\'espai, {1}' },
    es: { temporada: 'Temporada', nova: 'La más nueva', compte: '{0} postales desde el {1}', una: '1 postal, del {0}', cap: 'Todavía no hay ninguna postal.',
      error: 'No se han podido cargar las postales.', falla: 'La foto no se ha podido cargar.', cim: 'Página de la cumbre', comp: 'Comparte', baixa: 'Descarga en HD', cimC: 'La cumbre', baixaC: 'Descarga', tanca: 'Cerrar', pc: 'Pantalla completa', pcSurt: 'Sal de la pantalla completa',
      pista: 'Desliza para pasar de postal · pellizca o toca dos veces para ampliar', pistaO: 'Flechas para pasar de postal · rueda del ratón o doble clic para ampliar', ant: 'Anterior', seg: 'Siguiente',
      veure: 'Ver la postal de {0}, {1}', font: 'Sentinel-2 · color real · 10\u00a0m por píxel', titol: 'Postal del día', web: 'La nieve en cifras',
      text: '{0} desde el espacio, {1}' },
    en: { temporada: 'Season', nova: 'Newest', compte: '{0} pictures since {1}', una: '1 picture, from {0}', cap: 'There are no pictures yet.',
      error: 'The pictures could not be loaded.', falla: 'The picture could not be loaded.', cim: 'Peak page', comp: 'Share', baixa: 'Download in HD', cimC: 'Peak', baixaC: 'Download', tanca: 'Close', pc: 'Full screen', pcSurt: 'Exit full screen',
      pista: 'Swipe to change picture · pinch or double-tap to zoom', pistaO: 'Arrow keys to change picture · mouse wheel or double-click to zoom', ant: 'Previous', seg: 'Next',
      veure: 'View the picture of {0}, {1}', font: 'Sentinel-2 · true colour · 10\u00a0m per pixel', titol: 'Picture of the day', web: 'Snow in Numbers',
      text: '{0} from space, {1}' }
  }[lang] || null;
  var cont = document.getElementById('postals');
  if (!T || !cont) { return; }

  var llista = [], versio = '';
  function adreca(f) { return f + versio; }   // ?v= de postals.json: si es tornen a revelar les fotos, no surt la vella de la memòria cau
  function fmt(s) { var a = arguments; s = s.replace(/\{(\d)\}/g, function (m, i) { return a[+i + 1]; }); return window.elsDies ? window.elsDies(s) : s; }   // «de l'1 de gener», no «del 1» (comu.js)
  function dia(d, llarg) {
    return new Date(d + 'T12:00:00').toLocaleDateString(LOC, llarg ? { day: 'numeric', month: 'long', year: 'numeric' } : { day: 'numeric', month: 'short', year: 'numeric' });
  }
  var CIMS = (lang === 'es' || lang === 'en' ? lang + '/' : '') + 'cims/';   // la pàgina del cim, en l'idioma de la galeria
  function metres(m) { return Number(m).toLocaleString(lang === 'en' ? 'en-GB' : 'ca-ES') + '\u00a0m'; }   // 2.833 m (ca/es), 2,833 m (en), com a la resta del web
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
      // El nom accessible és el text que es veu (cim, altitud i dia); el «Veure la postal…» va de descripció
      b.title = fmt(T.veure, p.nom, dia(p.d, true));
      var img = el('img');
      img.alt = ''; img.decoding = 'async'; img.width = 640; img.height = 360;
      img.dataset.src = adreca(i === 0 ? p.f : p.p);
      if (i === 0) { img.fetchPriority = 'high'; }
      // La foto neta; el nom, l'altitud i el dia, a sota
      var marc = el('span', 'postal-im'); marc.appendChild(img); b.appendChild(marc);
      var tx = el('span', 'postal-text'), nom = el('b', null, p.nom);
      nom.appendChild(document.createTextNode(' ')); nom.appendChild(el('small', null, metres(p.alt)));
      var tm = el('time', null, dia(p.d)); tm.dateTime = p.d;
      tx.appendChild(nom); tx.appendChild(tm);
      if (i === 0) { tx.appendChild(el('span', 'xip-nova', T.nova)); }
      b.appendChild(tx);
      b.addEventListener('click', function () { obre(i); });
      b.style.setProperty('--cim-y', Math.round(p.y * 100) + '%');
      b._p = p;
      graella.appendChild(b);
    });
    // L'última d'una temporada, si queda sola a la fila de dues, ocupa tota l'amplada (sense forat al costat)
    // i aleshores es carrega la imatge gran (1.600 px) perquè no es vegi borrosa.
    Array.prototype.forEach.call(cont.querySelectorAll('.postals-graella'), function (g) {
      var t = g.querySelectorAll('.postal-t:not(.nova)');
      if (t.length % 2 === 1) { var u = t[t.length - 1]; u.classList.add('sola'); u.querySelector('img').dataset.src = adreca(u._p.f); }
      Array.prototype.forEach.call(g.querySelectorAll('.postal-t'), function (b) {
        var img = b.querySelector('img');
        if (io && !b.classList.contains('nova')) { io.observe(img); } else { carrega(img); }
      });
    });
  }
  function carrega(img) {
    if (!img.dataset.src) { return; }
    img.onload = function () { img.classList.add('carregada'); };
    img.onerror = function () { var m = img.closest('.postal-im'); if (m) { m.dataset.falla = T.falla; } };   // el requadre blau, amb el motiu
    img.src = img.dataset.src; delete img.dataset.src;
    if (img.complete && img.naturalWidth) { img.classList.add('carregada'); }
  }

  // ------------------------------------------------------------------ visor a pantalla completa
  // Com l'app de fotos del mòbil: la postal ocupa tota la pantalla (sencera, sense retallar) i les veïnes hi són al costat.
  // - Lliscar a esquerra/dreta passa de postal (la foto segueix el dit i, en deixar-la anar, continua amb la mateixa empenta);
  //   lliscar avall tanca. Un toc amaga o mostra els botons; doble toc amplia on toques (al mòbil vertical, fins a omplir l'alçada).
  //   Pessigar amplia fins a 6×; ampliada, un dit la mou.
  // - A l'ordinador: fletxes (pantalla i teclat), roda del ratolí per ampliar on hi ha el punter, arrossegar, doble clic,
  //   Esc tanca, F o el botó posa el navegador a pantalla completa.
  // - Alta resolució: primer la de 1.600 px (ja a la memòria cau de la graella); si la pantalla en té més píxels o s'amplia,
  //   la de 3.200 px (p.h) la substitueix quan ja està descodificada. Només es baixen la que es veu i les dues veïnes.
  // Fluïdesa: cada gest només canvia transforms, un cop per fotograma; res no es torna a maquetar mentre arrossegues.
  var IC = 'viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
  var ICONES = {
    tanca: '<svg ' + IC + '><path d="M18 6 6 18M6 6l12 12"/></svg>',
    ant: '<svg ' + IC + '><path d="m15 18-6-6 6-6"/></svg>',
    seg: '<svg ' + IC + '><path d="m9 18 6-6-6-6"/></svg>',
    pc: '<svg ' + IC + '><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
    surt: '<svg ' + IC + '><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>',
    comp: '<svg ' + IC + '><path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>',
    baixa: '<svg ' + IC + '><path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 21h14"/></svg>',
    cim: '<svg ' + IC + '><path d="m3 20 6.5-11 4 6.5L16 12l5 8z"/></svg>'
  };
  var MAXZ = 6;
  var pv = null, actual = -1, anterior = null, diapos = [];
  var W = 0, H = 0;                       // mida de l'escena
  var z = { s: 1, x: 0, y: 0 };            // ampliació de la postal actual (transform: translate(x, y) scale(s), origen al centre)
  var dxPista = 0, enAnim = false, raf = 0;
  var reduit = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // El visor obert és una entrada de l'historial: el botó enrere del mòbil (o el gest) el tanca en lloc de sortir de la galeria
  function obre(i) {
    if (!pv) { construeix(); }
    var jaObert = !!pv.parentNode;
    anterior = anterior || document.activeElement;
    if (!jaObert) {
      pv.classList.remove('net', 'surt', 'tancant', 'ampliada'); pv.style.removeProperty('--pv-op');
      diapos.forEach(function (d) { d.zoom.style.transition = 'none'; d.zoom.style.transform = ''; });
      dxPista = 0;
      document.body.appendChild(pv);
      document.documentElement.classList.add('pv-obert'); fonsInert(true);
      mides();
      if (!(history.state && history.state.pv)) {
        history.replaceState(history.state, '', location.pathname + location.search);   // la galeria, sense #data
        recorda('manual');   // en tornar a la galeria, que el navegador no la desplaci pel seu compte (vegeu tanca())
        history.pushState({ pv: 1 }, '', '#' + llista[i].d);
      }
      pista(true);
    }
    mostra(i, !jaObert);
    if (!jaObert) { pv.querySelector('.pv-tanca').focus({ preventScroll: true }); pista(); }
  }
  // Amb el visor obert, el tabulador i el lector de pantalla no surten a la pàgina de sota (la finestra de compartir s'obre després)
  var inerts = [];
  function fonsInert(si) {
    if (si) { inerts = [].filter.call(document.body.children, function (e) { return e !== pv && !e.inert; }); }
    inerts.forEach(function (e) { e.inert = si; });
    if (!si) { inerts = []; }
  }
  function recorda(com) { try { history.scrollRestoration = com; } catch (e) {} }
  function tanca(desDeHistorial) {
    if (!pv || !pv.parentNode) { return; }
    var era = actual, enrere = false;
    if (document.fullscreenElement === pv && document.exitFullscreen) { document.exitFullscreen().catch(function () {}); }
    pv.remove(); actual = -1;
    document.documentElement.classList.remove('pv-obert'); fonsInert(false);
    if (desDeHistorial !== true) {
      if (history.state && history.state.pv) { enrere = true; history.back(); }
      else if (location.hash) { history.replaceState(null, '', location.pathname + location.search); }
    }
    // Obert des d'un enllaç (postals.html#data): la galeria queda a la postal que es mirava, no a dalt de tot
    var t = anterior === document.body && cont.querySelectorAll('.postal-t')[era];
    var situa = function () { if (t) { t.scrollIntoView({ block: 'center', behavior: 'instant' }); } };
    situa();
    if (t) { t.focus({ preventScroll: true }); } else if (anterior && anterior.focus) { anterior.focus({ preventScroll: true }); }
    // En tornar enrere, el navegador recupera a poc a poc (scroll-behavior: smooth) el desplaçament d'abans d'obrir-la. Amb
    // «manual» a l'entrada de la galeria no ho fa; el popstate dels fulls (comu.js) hi torna a posar «auto», i per això es repeteix
    var torna = function () { recorda('manual'); situa(); requestAnimationFrame(function () { situa(); recorda('auto'); }); };
    if (desDeHistorial === true) { torna(); } else if (enrere) { window.addEventListener('popstate', torna, { once: true }); }
    anterior = null;
  }
  window.addEventListener('popstate', function () {
    if (!pv || !pv.parentNode || (history.state && history.state.pv)) { return; }
    var tg = document.querySelector('.tg-fons .tg-tanca'); if (tg) { tg.click(); }   // la finestra de compartir, si hi era
    tanca(true);
  });

  function boto(cls, icona, etiqueta) {
    return '<button type="button" class="' + cls + '" aria-label="' + etiqueta + '" title="' + etiqueta + '">' + ICONES[icona] + '</button>';
  }
  function construeix() {
    pv = el('div', 'pv');
    pv.setAttribute('role', 'dialog'); pv.setAttribute('aria-modal', 'true'); pv.setAttribute('aria-labelledby', 'pv-t');
    var potPC = !!(document.fullscreenEnabled && pv.requestFullscreen);
    pv.innerHTML = '<div class="pv-escena"><div class="pv-cinta"></div></div>' +
      '<div class="pv-dalt"><span class="pv-compte"></span><span class="pv-botons">' +
        (potPC ? boto('pv-boto pv-pc', 'pc', T.pc) : '') + boto('pv-boto pv-tanca', 'tanca', T.tanca) + '</span></div>' +
      boto('pv-fletxa pv-ant', 'ant', T.ant) + boto('pv-fletxa pv-seg', 'seg', T.seg) +
      '<div class="pv-baix"><div class="pv-peu"><h3 class="pv-titol"><a id="pv-t"></a><small></small></h3><div class="pv-accions">' +
        '<a class="pv-cim">' + ICONES.cim + '<span class="llarg"></span><span class="curt"></span></a>' +
        '<button type="button" class="pv-principal pv-comp">' + ICONES.comp + '<span class="llarg"></span><span class="curt"></span></button>' +
        '<a class="pv-baixa">' + ICONES.baixa + '<span class="llarg"></span><span class="curt"></span></a></div></div><div class="pv-tira"></div></div>' +
      '<p class="pv-pista" aria-hidden="true"></p><p class="nomes-lector" role="status"></p>';
    // Al mòbil vertical, etiquetes curtes sota la icona (tres botons en una fila)
    [['.pv-cim', T.cim, T.cimC], ['.pv-comp', T.comp, T.comp], ['.pv-baixa', T.baixa, T.baixaC]].forEach(function (b) {
      var e = pv.querySelector(b[0]); e.querySelector('.llarg').textContent = b[1]; e.querySelector('.curt').textContent = b[2];
    });
    var cinta = pv.querySelector('.pv-cinta');
    diapos = llista.map(function (p, i) {
      var d = el('div', 'pv-diapo'), zm = el('div', 'pv-zoom'), im = el('img');
      im.alt = p.nom + ', ' + dia(p.d, true) + ' (Sentinel-2)'; im.decoding = 'async'; im.draggable = false; im.width = 1600; im.height = 900;
      var pin = el('span', 'pv-pin', p.nom);
      zm.appendChild(im); zm.appendChild(pin); d.appendChild(zm); cinta.appendChild(d);
      d.setAttribute('aria-hidden', 'true');
      im.addEventListener('load', function () { delete d.dataset.falla; });
      im.addEventListener('error', function () { im.removeAttribute('src'); d.dataset.falla = T.falla; });   // sense src: en tornar-hi, es torna a provar
      return { el: d, zoom: zm, img: im, pin: pin, p: p, hd: false };
    });
    pv.querySelector('.pv-tanca').addEventListener('click', function () { tanca(); });
    pv.querySelector('.pv-ant').addEventListener('click', function () { mou(-1); });
    pv.querySelector('.pv-seg').addEventListener('click', function () { mou(1); });
    pv.querySelector('.pv-comp').addEventListener('click', function () { comparteix(llista[actual]); });
    if (potPC) {
      pv.querySelector('.pv-pc').addEventListener('click', pantallaCompleta);
      document.addEventListener('fullscreenchange', function () {
        var b = pv.querySelector('.pv-pc'), dins = document.fullscreenElement === pv;
        b.innerHTML = ICONES[dins ? 'surt' : 'pc']; b.setAttribute('aria-label', dins ? T.pcSurt : T.pc); b.title = dins ? T.pcSurt : T.pc;
      });
    }
    // Tira de miniatures a sota: totes les postals, la que es veu marcada; en tocar-ne una, s'hi salta
    // (les que no es veuen a la tira no es baixen fins que s'hi acosta: amb mala connexió, primer és la foto gran)
    var tira = pv.querySelector('.pv-tira');
    var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { carrega(e.target); io.unobserve(e.target); } });
    }, { root: tira, rootMargin: '0px 80px' }) : null;
    llista.forEach(function (p, i) {
      var b = el('button', 'pv-mini'); b.type = 'button';
      b.setAttribute('aria-label', fmt(T.veure, p.nom, dia(p.d, true)));
      var im = el('img'); im.alt = ''; im.decoding = 'async'; im.dataset.src = adreca(p.p); im.width = 96; im.height = 54;
      b.appendChild(im);
      if (io) { io.observe(im); } else { carrega(im); }
      b.addEventListener('click', function (e) { e.stopPropagation(); mostra(i); });
      tira.appendChild(b);
    });
    gestos(pv.querySelector('.pv-escena'));
    document.addEventListener('keydown', function (e) {
      if (!pv.parentNode || document.querySelector('.tg-fons') || e.altKey || e.ctrlKey || e.metaKey) { return; }
      var k = e.key;
      if (k === 'Tab') { pv.classList.remove('net'); return; }   // amb els botons amagats, el tabulador els torna a ensenyar
      if (k === 'Escape') { if (document.fullscreenElement !== pv) { tanca(); } }
      else if (k === 'ArrowRight') { if (z.s > 1.01) { panTecla(-1, 0); } else { mou(1); } }
      else if (k === 'ArrowLeft') { if (z.s > 1.01) { panTecla(1, 0); } else { mou(-1); } }
      else if (k === 'ArrowUp' && z.s > 1.01) { panTecla(0, 1); }
      else if (k === 'ArrowDown' && z.s > 1.01) { panTecla(0, -1); }
      else if (k === '+' || k === '=') { ampliaA(z.s * 1.5, 0, 0, true); }
      else if (k === '-') { ampliaA(z.s / 1.5, 0, 0, true); }
      else if (k === '0') { ampliaA(1, 0, 0, true); }
      else if ((k === 'f' || k === 'F') && potPC) { pantallaCompleta(); }
      else { return; }
      e.preventDefault();
    });
    window.addEventListener('resize', function () { if (pv.parentNode) { mides(); z = { s: 1, x: 0, y: 0 }; pintaZoom(false); pintaCinta(false); posaPins(); } });
  }
  function pantallaCompleta() {
    if (document.fullscreenElement === pv) { document.exitFullscreen().catch(function () {}); }
    else { pv.requestFullscreen({ navigationUI: 'hide' }).catch(function () {}); }
  }
  function pista(prepara) {
    var p = pv.querySelector('.pv-pista');
    if (prepara) { p.classList.remove('veu'); return; }
    var clau = 'pv-pista-vista';
    try { if (localStorage.getItem(clau)) { return; } localStorage.setItem(clau, '1'); } catch (e) { /* sense desar */ }
    p.textContent = matchMedia('(pointer: coarse)').matches ? T.pista : T.pistaO;
    requestAnimationFrame(function () { p.classList.add('veu'); });
    setTimeout(function () { p.classList.remove('veu'); }, 3200);
  }

  function mides() { var e = pv.querySelector('.pv-escena'); W = e.clientWidth; H = e.clientHeight; }
  // On es veu la postal sencera dins l'escena (object-fit: contain)
  function caixa() { var s = Math.min(W / 1600, H / 900); return { w: 1600 * s, h: 900 * s }; }
  function posaPins() {
    var c = caixa();
    diapos.forEach(function (d) {
      d.pin.style.left = Math.round(W / 2) + 'px';
      d.pin.style.top = Math.round((H - c.h) / 2 + d.p.y * c.h) + 'px';
    });
  }
  function pintaCinta(anima) {
    var c = pv.querySelector('.pv-cinta');
    c.style.transition = anima && !reduit ? 'transform .34s cubic-bezier(.2, .8, .2, 1)' : 'none';
    c.style.transform = 'translate3d(' + Math.round(-actual * W + dxPista) + 'px, 0, 0)';
  }
  function limita() {
    var c = caixa(), mx = Math.max(0, (c.w * z.s - W) / 2), my = Math.max(0, (c.h * z.s - H) / 2);
    z.x = Math.max(-mx, Math.min(mx, z.x)); z.y = Math.max(-my, Math.min(my, z.y));
  }
  function pintaZoom(anima) {
    var d = diapos[actual]; if (!d) { return; }
    d.zoom.style.transition = anima && !reduit ? 'transform .3s cubic-bezier(.2, .8, .2, 1)' : 'none';
    d.zoom.style.transform = z.s === 1 && !z.x && !z.y ? '' : 'translate3d(' + z.x + 'px,' + z.y + 'px,0) scale(' + z.s + ')';
    pv.classList.toggle('ampliada', z.s > 1.01);
    if (z.s > 1.3) { hd(d, true); }
  }
  // Amplia fins a s mantenint fix el punt (px, py) de l'escena, mesurat des del centre
  function ampliaA(s, px, py, anima) {
    s = Math.max(1, Math.min(MAXZ, s));
    z.x = px - (px - z.x) * (s / z.s); z.y = py - (py - z.y) * (s / z.s); z.s = s;
    if (s === 1) { z.x = 0; z.y = 0; }
    limita(); pintaZoom(anima);
  }
  function panTecla(sx, sy) { z.x += sx * W * 0.2; z.y += sy * H * 0.2; limita(); pintaZoom(true); }

  // Carrega la imatge d'una diapositiva (la de 1.600 px) i, si cal, la de 3.200 px quan ja està descodificada
  function carregaDiapo(d, i) {
    if (!d || d.img.getAttribute('src')) { return; }
    // Mentre no arriba, s'hi veu la miniatura que la graella ja té baixada, i no una pantalla negra
    var mini = cont.querySelectorAll('.postal-t img')[i];
    if (mini && mini.complete && mini.naturalWidth) { d.img.style.backgroundImage = 'url("' + mini.currentSrc + '")'; }
    if (i === actual) { d.img.fetchPriority = 'high'; }
    d.img.src = adreca(d.p.f);
    var dpr = window.devicePixelRatio || 1;
    if (caixa().w * dpr > 1700) { hd(d); }
  }
  function hd(d, ara) {
    if (!d || d.hd || !d.p.h) { return; }
    d.hd = true;
    var im = new Image(); im.decoding = 'async'; im.src = adreca(d.p.h);
    var posa = function () { d.img.src = im.src; };
    (im.decode ? im.decode() : new Promise(function (ok) { im.onload = ok; })).then(posa, function () { /* es queda la de 1.600 px */ });
    if (ara) { im.fetchPriority = 'high'; }
  }

  function mou(k) { var i = actual + k; if (i >= 0 && i < llista.length) { mostra(i); } else { dxPista = 0; pintaCinta(true); } }
  function mostra(i, sensaAnim) {
    var abans = actual;
    if (diapos[abans] && abans !== i) { diapos[abans].zoom.style.transform = ''; diapos[abans].el.setAttribute('aria-hidden', 'true'); }
    actual = i; z = { s: 1, x: 0, y: 0 }; dxPista = 0;
    pv.classList.remove('ampliada');
    var p = llista[i];
    [i, i + 1, i - 1].forEach(function (j) { carregaDiapo(diapos[j], j); });
    diapos[i].el.removeAttribute('aria-hidden');
    posaPins();
    pintaCinta(!sensaAnim && abans >= 0 && Math.abs(abans - i) === 1);
    var a = pv.querySelector('.pv-titol a');
    a.textContent = p.nom + ' · ' + metres(p.alt); a.href = CIMS + p.cim + '.html';
    var sm = pv.querySelector('.pv-titol small'); sm.textContent = '';
    (dia(p.d, true) + ' · ' + T.font + ' · ' + window.credit.text('s2', true)).split(' · ').forEach(function (t, k) {   // talla la línia només entre trossos
      if (k) { sm.appendChild(document.createTextNode(' · ')); }
      sm.appendChild(el('span', null, t));
    });
    pv.querySelector('.pv-cim').href = CIMS + p.cim + '.html';
    var bx = pv.querySelector('.pv-baixa'), fh = p.h || p.f;
    bx.href = adreca(fh); bx.setAttribute('download', 'postal-' + p.cim + '-' + p.d + '.webp');
    pv.querySelector('.pv-compte').textContent = (i + 1) + ' / ' + llista.length;
    var ant = pv.querySelector('.pv-ant'), seg = pv.querySelector('.pv-seg'), focus = document.activeElement;
    ant.disabled = i === 0; seg.disabled = i === llista.length - 1;
    if (focus === ant && ant.disabled) { seg.focus(); } else if (focus === seg && seg.disabled) { ant.focus(); }   // a la primera o la darrera, el focus no es perd
    if (!sensaAnim) { pv.querySelector('[role=status]').textContent = p.nom + ', ' + dia(p.d, true) + ', ' + (i + 1) + ' / ' + llista.length; }
    var minis = pv.querySelectorAll('.pv-mini');
    [].forEach.call(minis, function (m, j) { if (j === i) { m.setAttribute('aria-current', 'true'); } else { m.removeAttribute('aria-current'); } });
    var mi = minis[i], tr = mi && mi.parentNode;
    if (tr && tr.scrollWidth > tr.clientWidth) {
      tr.scrollTo({ left: mi.offsetLeft - (tr.clientWidth - mi.offsetWidth) / 2, behavior: reduit || sensaAnim ? 'auto' : 'smooth' });
    }
    history.replaceState(history.state, '', '#' + p.d);
  }

  // ------------------------------------------------------------------ gestos (dit, ratolí i llapis amb Pointer Events)
  function gestos(esc) {
    var punts = {}, n = 0, mode = null, t0 = 0, x0 = 0, y0 = 0, ux = 0, uy = 0, ut = 0, vx = 0, vy = 0;
    var pin0 = null, z0 = null, toc = { t: 0, x: 0, y: 0 }, tocTimer = 0, dyTanca = 0;
    function rel(x, y) { var r = esc.getBoundingClientRect(); return { x: x - r.left - W / 2, y: y - r.top - H / 2 }; }
    function pinta() {
      raf = 0;
      if (mode === 'cinta') { pintaCinta(false); }
      else if (mode === 'tanca') {
        var d = diapos[actual];
        d.zoom.style.transition = 'none';
        d.zoom.style.transform = 'translate3d(' + (ux - x0) * 0.4 + 'px,' + dyTanca + 'px,0) scale(' + Math.max(0.8, 1 - dyTanca / 2000) + ')';
        pv.style.setProperty('--pv-op', String(Math.max(0, 1 - dyTanca / 400)));
      } else if (mode === 'mou' || mode === 'pessic') { pintaZoom(false); }
    }
    function demana() { if (!raf) { raf = requestAnimationFrame(pinta); } }
    function distancia() { var k = Object.keys(punts); var a = punts[k[0]], b = punts[k[1]]; return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
    esc.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) { return; }
      esc.setPointerCapture(e.pointerId);
      punts[e.pointerId] = { x: e.clientX, y: e.clientY }; n = Object.keys(punts).length;
      if (n === 1) {
        mode = null; t0 = ut = e.timeStamp; x0 = ux = e.clientX; y0 = uy = e.clientY; vx = vy = 0;
        z0 = { s: z.s, x: z.x, y: z.y };
      } else if (n === 2) {
        if (mode === 'cinta') { dxPista = 0; pintaCinta(true); }
        if (mode === 'tanca') { tornaTanca(); }
        mode = 'pessic'; pin0 = distancia(); z0 = { s: z.s, x: z.x, y: z.y };
      }
    });
    esc.addEventListener('pointermove', function (e) {
      var q = punts[e.pointerId]; if (!q) { return; }
      q.x = e.clientX; q.y = e.clientY;
      if (mode === 'pessic' && n >= 2) {
        var m = distancia(), c = rel(m.x, m.y), c0 = rel(pin0.x, pin0.y);
        var s = Math.max(0.85, Math.min(MAXZ * 1.15, z0.s * m.d / pin0.d));
        z.s = s; z.x = c.x - (c0.x - z0.x) * (s / z0.s); z.y = c.y - (c0.y - z0.y) * (s / z0.s);
        demana(); return;
      }
      if (n !== 1) { return; }
      var dt = Math.max(1, e.timeStamp - ut);
      vx = 0.8 * ((e.clientX - ux) / dt) + 0.2 * vx; vy = 0.8 * ((e.clientY - uy) / dt) + 0.2 * vy;
      ux = e.clientX; uy = e.clientY; ut = e.timeStamp;
      var dx = ux - x0, dy = uy - y0;
      if (!mode) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) { return; }
        if (z.s > 1.01) { mode = 'mou'; }
        else if (Math.abs(dx) > Math.abs(dy)) { mode = 'cinta'; }
        else if (dy > 0) { mode = 'tanca'; pv.classList.add('tancant'); }
        else { mode = 'res'; }
        x0 = ux; y0 = uy; dx = 0; dy = 0;
      }
      if (mode === 'cinta') {
        var vora = (dx > 0 && actual === 0) || (dx < 0 && actual === llista.length - 1);   // a la primera o la darrera, resisteix
        dxPista = vora ? dx / 3 : dx;
      } else if (mode === 'tanca') { dyTanca = Math.max(0, dy); }
      else if (mode === 'mou') { z.x = z0.x + dx; z.y = z0.y + dy; limita(); }
      demana();
    });
    function tornaTanca() {
      var d = diapos[actual]; pv.classList.remove('tancant'); pv.style.removeProperty('--pv-op');
      d.zoom.style.transition = reduit ? 'none' : 'transform .25s ease'; d.zoom.style.transform = ''; dyTanca = 0;
    }
    function acaba(e) {
      if (!punts[e.pointerId]) { return; }
      delete punts[e.pointerId]; n = Object.keys(punts).length;
      if (raf) { cancelAnimationFrame(raf); raf = 0; pinta(); }
      var cancel = e.type === 'pointercancel';
      if (mode === 'pessic') {
        if (n === 1) {   // queda un dit: continua movent
          var k = Object.keys(punts)[0]; x0 = ux = punts[k].x; y0 = uy = punts[k].y; z0 = { s: z.s, x: z.x, y: z.y }; mode = z.s > 1.01 ? 'mou' : 'res'; return;
        }
        var c = rel(pin0.x, pin0.y);
        if (z.s < 1) { ampliaA(1, 0, 0, true); } else if (z.s > MAXZ) { ampliaA(MAXZ, c.x, c.y, true); } else { limita(); pintaZoom(true); }
        mode = null; return;
      }
      if (n > 0) { return; }
      var dx = ux - x0, dy = uy - y0, ara = e.timeStamp;
      if (mode === 'cinta') {
        var surt = !cancel && (Math.abs(dx) > W * 0.25 || (Math.abs(vx) > 0.35 && Math.abs(dx) > 20));
        var dir = dx < 0 ? 1 : -1;
        if (surt && actual + dir >= 0 && actual + dir < llista.length) { dxPista = 0; mostra(actual + dir); }
        else { dxPista = 0; pintaCinta(true); }
      } else if (mode === 'tanca') {
        if (!cancel && (dyTanca > 120 || (vy > 0.5 && dyTanca > 30))) { pv.classList.add('surt'); setTimeout(function () { tanca(); }, reduit ? 0 : 160); }
        else { tornaTanca(); }
        dyTanca = 0;
      } else if (mode === 'mou') {
        if (!cancel && !reduit && (Math.abs(vx) > 0.2 || Math.abs(vy) > 0.2)) { z.x += vx * 160; z.y += vy * 160; limita(); pintaZoom(true); }
      } else if (!mode && !cancel && ara - t0 < 350) {
        tap(e.clientX, e.clientY, ara, e.pointerType);
      }
      mode = null;
    }
    esc.addEventListener('pointerup', acaba);
    esc.addEventListener('pointercancel', acaba);
    function tap(x, y, ara, tipus) {
      if (ara - toc.t < 320 && Math.hypot(x - toc.x, y - toc.y) < 40) {   // doble toc o doble clic
        clearTimeout(tocTimer); toc.t = 0;
        var r = rel(x, y);
        if (z.s > 1.01) { ampliaA(1, 0, 0, true); }
        else { var c = caixa(), omple = H / c.h; ampliaA(omple > 1.6 ? omple : 2.5, r.x, r.y, true); }
        return;
      }
      toc = { t: ara, x: x, y: y };
      clearTimeout(tocTimer);
      tocTimer = setTimeout(function () { pv.classList.toggle('net'); }, tipus === 'mouse' ? 260 : 300);
    }
    // Roda del ratolí (i pessic del ratolí tàctil): amplia on hi ha el punter
    esc.addEventListener('wheel', function (e) {
      e.preventDefault();
      var r = rel(e.clientX, e.clientY), f = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0022));
      ampliaA(z.s * f, r.x, r.y, false);
    }, { passive: false });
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
    // La foto en HD (3.200 x 1.800): retallada a la mida de la targeta encara té més píxels dels que calen
    function foto(u) { return new Promise(function (ok, ko) { var im = new Image(); im.onload = function () { ok(im); }; im.onerror = ko; im.src = u; }); }
    return (p.h ? foto(adreca(p.h)).catch(function () { return foto(adreca(p.f)); }) : foto(adreca(p.f))).then(function (im) {
      var W = 1080, H = 1350, FH = 1000, M = 54, c = document.createElement('canvas'); c.width = W; c.height = H;
      var x = c.getContext('2d');
      x.fillStyle = '#0b1f3d'; x.fillRect(0, 0, W, H);
      // Foto a dalt, neta: tota l'alçada de la imatge, centrada al cim. El text va a sota, no a sobre
      var sh = im.naturalHeight, sw = Math.round(sh * W / FH), sx = Math.round((im.naturalWidth - sw) / 2);
      x.imageSmoothingQuality = 'high';
      x.drawImage(im, sx, 0, sw, sh, 0, 0, W, FH);
      x.textBaseline = 'alphabetic';
      // Marca del cim
      var py = Math.round(p.y * FH), px = W / 2;
      x.font = '700 30px ' + FONT;
      var tw = x.measureText(p.nom).width + 36;
      x.fillStyle = 'rgba(8,22,46,.62)'; arrodonit(x, px - tw / 2, py - 72, tw, 50, 25); x.fill();
      x.fillStyle = '#fff'; x.textAlign = 'center'; x.fillText(p.nom, px, py - 36); x.textAlign = 'left';
      x.beginPath(); x.arc(px, py, 7, 0, Math.PI * 2); x.lineWidth = 3; x.strokeStyle = '#fff'; x.stroke();
      x.fillStyle = 'rgba(255,255,255,.35)'; x.fill();
      // Text a baix
      encaixa(x, p.nom, 70, '800', W - 2 * M); x.fillStyle = '#fff'; x.fillText(p.nom, M, FH + 86);
      x.font = '600 36px ' + FONT; x.fillStyle = '#cfe0f7'; x.fillText(metres(p.alt) + ' · ' + dia(p.d, true), M, FH + 140);
      encaixa(x, T.font, 24, '500', W - 2 * M); x.fillStyle = '#a9c0de'; x.fillText(T.font, M, FH + 188);
      var credit = window.credit ? window.credit.text('s2') : '';
      encaixa(x, credit, 22, '400', W - 2 * M); x.fillStyle = '#8fa9cc'; x.fillText(credit, M, FH + 222);
      window.TargetaNeu.marca(x, M, H - 48, 32);
      x.font = '700 28px ' + FONT; x.fillStyle = '#cfe0f7'; x.textAlign = 'right'; x.fillText('laneuenxifres.cat', W - M, H - 48); x.textAlign = 'left';
      return c;
    });
  }
  function comparteix(p) {
    if (!window.TargetaNeu) { return; }
    var url = location.href.split('#')[0] + '#' + p.d;
    window.TargetaNeu.obre({ nom: p.nom, url: url, text: fmt(T.text, p.nom, dia(p.d, true)), fitxer: 'postal-' + p.cim + '-' + p.d + '.jpg',
      fes: function () { return fesTargeta(p); } });
    // La finestra, dins del visor: a pantalla completa només es veu el que hi ha a dins. Mentre és oberta, la resta del visor no rep el focus.
    var f = document.querySelector('.tg-fons'); if (!f) { return; }
    var altres = [].filter.call(pv.children, function (e) { return !e.inert; });
    pv.appendChild(f); altres.forEach(function (e) { e.inert = true; });
    f.querySelector('.tg-tanca').focus();
    var ob = new MutationObserver(function () {
      if (f.parentNode) { return; }
      ob.disconnect(); altres.forEach(function (e) { e.inert = false; });
      if (pv.parentNode) { pv.querySelector('.pv-comp').focus({ preventScroll: true }); }
    });
    ob.observe(pv, { childList: true });
  }

  // ------------------------------------------------------------------ inici
  fetch('dades/postals.json').then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); }).then(function (j) {
    versio = j.v ? '?v=' + encodeURIComponent(j.v) : '';
    llista = (j.postals || []).filter(function (p) { return p && p.d && p.f; }).sort(function (a, b) { return a.d < b.d ? 1 : -1; });
    pinta();
    var h = location.hash.slice(1), k = -1;   // una data (2026-12-24): no hi ha res per descodificar, i un enllaç tallat no ha de deixar la galeria buida
    llista.forEach(function (p, i) { if (p.d === h) { k = i; } });
    if (k >= 0) { obre(k); }
    window.addEventListener('hashchange', function () {
      var h2 = location.hash.slice(1), j2 = -1;
      llista.forEach(function (p, i) { if (p.d === h2) { j2 = i; } });
      if (j2 >= 0 && j2 !== actual) { obre(j2); }
    });
  }).catch(function () { cont.textContent = ''; if (window.avisError) { window.avisError(cont, T.error); } else { cont.appendChild(el('p', 'postals-compte', T.error)); } });
})();
