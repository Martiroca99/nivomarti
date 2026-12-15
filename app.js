// App al mòbil: detalls que fan que el web es faci servir com una app (només amb html.app-mobil; comu.js el carrega
// quan munta la barra de pestanyes, així que a l'ordinador no es baixa ni canvia res).
//   1. Vibració suau (Android) en tocar botons i pestanyes i en arribar al final d'una llista que llisca de costat.
//   2. Lliscar amb el dit: entre cims, estacions i rutes (pàgines cims/, estacions/, rutes/, el mateix ordre que les
//      llistes «Altres…»), entre setmanes del timelapse de la portada i entre cròniques i dies a la crònica.
//   3. El teu racó primer: en obrir l'app, la portada d'entrada mostra el racó amb la seva xifra d'avui (la mateixa de
//      la línia «El meu racó», que omple raco.js) i un toc hi porta directament.
//   4. Últim estat sencer sense connexió: un cop per imatge nova es demana al service worker (sw.js, 'desa-estat') que
//      desi la portada, A la muntanya, la crònica i les sortides amb totes les dades.
(function () {
  'use strict';
  var html = document.documentElement;
  if (window.appMobil || !html.classList.contains('app-mobil')) { return; }
  var LANG = (html.lang || 'ca').slice(0, 2);
  var T = {
    ca: { cim: 'cim', estacio: 'estació', ruta: 'ruta', pista: 'Llisca per canviar de {0}', raco: 'El meu racó', obre: 'Obre el teu racó' },
    es: { cim: 'cima', estacio: 'estación', ruta: 'ruta', pista: 'Desliza para cambiar de {0}', raco: 'Mi rincón', obre: 'Abre tu rincón' },
    en: { cim: 'peak', estacio: 'resort', ruta: 'route', pista: 'Swipe to change {0}', raco: 'My spot', obre: 'Open your spot' }
  }[LANG] || null;
  if (!T) { return; }
  var quiet = window.matchMedia('(prefers-reduced-motion: reduce)');
  function act() { return html.classList.contains('app-mobil'); }

  // ---------- 1. Vibració suau ----------
  // Molt curta (com el «tic» del teclat). Res si el sistema demana menys moviment o el navegador no en té (iPhone).
  var potVibrar = typeof navigator.vibrate === 'function';
  function vibra(ms) {
    if (!potVibrar || quiet.matches || !act()) { return; }
    try { navigator.vibrate(ms || 8); } catch (e) {}
  }
  var BOTONS = 'button:not([disabled]), summary, [role="tab"], [role="button"], .barra-app a, .pest, [data-pest], .m-comparteix, .v3d-obre, label.interruptor';
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest(BOTONS);
    if (!b || b.closest('.leaflet-control-attribution') || b.getAttribute('aria-disabled') === 'true') { return; }
    vibra(b.closest('.barra-app') ? 10 : 7);
  }, true);
  // Final d'una llista horitzontal (targetes que llisquen, «Altres cims», pestanyes…): un tic en arribar-hi
  var alFinal = new WeakMap();
  document.addEventListener('scroll', function (e) {
    var el = e.target;
    if (!el || el === document || !el.scrollWidth || el.scrollWidth <= el.clientWidth + 4 || el.closest('.leaflet-container')) { return; }
    var fi = el.scrollLeft + el.clientWidth >= el.scrollWidth - 2 || el.scrollLeft <= 0;
    var abans = alFinal.get(el);
    alFinal.set(el, fi);
    if (fi && abans === false) { vibra(12); }
  }, { capture: true, passive: true });

  // ---------- 2. Lliscar amb el dit ----------
  // No es llisca mai des d'un mapa, un gràfic, un camp, un control lliscant ni una llista que ja llisca de costat.
  var FORA = 'input, select, textarea, [contenteditable], .leaflet-container, .maplibregl-map, canvas, svg, .fa-full, .fa-fons, #portada, .barra-app, .tg-fons, .presenta, .mapa-gran, .ll-tip';
  function llisca(el) {
    for (; el && el !== document.body; el = el.parentElement) {
      if (el.scrollWidth > el.clientWidth + 4) {
        var o = getComputedStyle(el).overflowX;
        if (o === 'auto' || o === 'scroll') { return true; }
      }
    }
    return false;
  }
  // gest(zona, {abans(dx), mou(dx), fet(dir)}): dir = +1 (cap a l'esquerra: el següent) o -1 (cap a la dreta: l'anterior)
  function gest(zona, o) {
    var x0 = null, y0 = 0, t0 = 0, dx = 0, decidit = false, horitzontal = false;
    zona.addEventListener('touchstart', function (e) {
      x0 = null;
      if (!act() || e.touches.length !== 1 || html.classList.contains('fa-obert')) { return; }
      var t = e.touches[0];
      // Des de la vora, el gest d'enrere del sistema (iPhone, Android): no es toca
      if (t.clientX < 24 || t.clientX > window.innerWidth - 24) { return; }
      if (o.fora !== false && e.target.closest && e.target.closest(o.fora || FORA)) { return; }
      if (o.fora !== false && llisca(e.target)) { return; }
      x0 = t.clientX; y0 = t.clientY; t0 = Date.now(); dx = 0; decidit = false; horitzontal = false;
    }, { passive: true });
    zona.addEventListener('touchmove', function (e) {
      if (x0 === null) { return; }
      var t = e.touches[0], ddx = t.clientX - x0, ddy = t.clientY - y0;
      if (!decidit && (Math.abs(ddx) > 12 || Math.abs(ddy) > 12)) {
        decidit = true; horitzontal = Math.abs(ddx) > Math.abs(ddy) * 1.6;
        if (!horitzontal) { x0 = null; return; }
      }
      if (horitzontal) { dx = ddx; if (o.mou) { o.mou(dx); } }
    }, { passive: true });
    function acaba() {
      if (x0 === null) { return; }
      x0 = null;
      if (!horitzontal) { return; }
      var rapid = Math.abs(dx) > 40 && Date.now() - t0 < 300;
      var dir = (Math.abs(dx) > Math.min(110, window.innerWidth * 0.26) || rapid) ? (dx < 0 ? 1 : -1) : 0;
      if (o.mou) { o.mou(0, true); }
      if (dir) { o.fet(dir); }
    }
    zona.addEventListener('touchend', acaba, { passive: true });
    zona.addEventListener('touchcancel', function () { if (x0 !== null) { x0 = null; if (o.mou) { o.mou(0, true); } } }, { passive: true });
  }
  // Un control lliscant (input range): un pas endavant o enrere, com si s'hagués mogut amb el dit
  function pasRange(r, dir) {
    if (!r || r.disabled) { return false; }
    var v = Number(r.value) + dir * (Number(r.step) || 1);
    if (v < Number(r.min || 0) || v > Number(r.max || 100)) { vibra(18); return false; }
    r.value = v;
    r.dispatchEvent(new Event('input', { bubbles: true }));
    r.dispatchEvent(new Event('change', { bubbles: true }));
    vibra(8);
    return true;
  }
  function amb(id, fn) {
    var el = document.getElementById(id);
    if (el) { fn(el); return; }
    // Blocs que es fan més tard (timelapse, crònica): s'espera que hi siguin
    var mo = new MutationObserver(function () { var e = document.getElementById(id); if (e) { mo.disconnect(); fn(e); } });
    mo.observe(document.body, { childList: true, subtree: true });
    setTimeout(function () { mo.disconnect(); }, 20000);   // si la pàgina no té aquest bloc, no s'espera per sempre
  }

  // Timelapse de la portada: lliscar sobre el mapa canvia de setmana (esquerra: la següent)
  amb('tl-marc', function (m) {
    m.style.touchAction = 'pan-y';
    gest(m, { fora: false, fet: function (dir) { pasRange(document.getElementById('tl-lliscador'), dir); } });
  });
  // Crònica: sobre el mapa animat, el dia; a la resta de l'article, la setmana (els botons ← →, que ja ho fan)
  amb('cr-film', function (f) {
    gest(f, { fora: false, fet: function (dir) { pasRange(document.getElementById('cf-ll'), dir); } });
  });
  amb('cronica', function (art) {
    gest(art, { fora: FORA + ', #cr-film, .cr-grafic', fet: function (dir) {
      // La setmana següent és la més nova: lliscar cap a l'esquerra (dir +1) avança, com a l'arxiu
      var b = document.getElementById(dir > 0 ? 'cr-seg' : 'cr-ant');
      if (b && !b.hidden && !b.disabled) { vibra(10); b.click(); } else { vibra(18); }
    } });
  });

  // Cims, estacions i rutes: lliscar canvia de lloc, en el mateix ordre que les llistes «Altres…» de la pàgina
  // (scripts/llocs_pagines.py: cims d'alt a baix; estacions i rutes per nom). La pàgina es mou una mica amb el dit.
  var L0 = window.LLOC;
  if (L0 && L0.id && /^(cim|estacio|ruta)$/.test(L0.tipus)) {
    var CLAUS = { cim: 'cims', estacio: 'estacions', ruta: 'rutes' }, clau = CLAUS[L0.tipus], ordre = null;
    var main = document.querySelector('main') || document.body, pista = null;
    var llista = fetch('dades/llocs.json').then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); }).then(function (d) {
      var c = d[clau] || {};
      var ks = Object.keys(c).sort(function (a, b) {
        if (clau === 'cims') { var x = Number(c[b].alt || 0) - Number(c[a].alt || 0); if (x) { return x; } }
        return String(c[a].nom).localeCompare(String(c[b].nom), 'ca');
      });
      // Els noms com a la pàgina (traduïts a es/en): de la llista «Altres…», si hi és
      var noms = {};
      [].forEach.call(document.querySelectorAll('.ll-altres a[href]'), function (a) {
        var m = /\/([^/]+)\.html$/.exec(a.getAttribute('href')); var s = a.querySelector('span');
        if (m && s) { noms[m[1]] = s.textContent; }
      });
      ordre = ks.map(function (k) { return { id: k, nom: noms[k] || c[k].nom }; });
      return ordre;
    }).catch(function () { return null; });
    function vei(dir) {
      if (!ordre) { return null; }
      var i = -1;
      for (var k = 0; k < ordre.length; k++) { if (ordre[k].id === L0.id) { i = k; } }
      if (i < 0) { return null; }
      return ordre[(i + dir + ordre.length) % ordre.length];
    }
    function url(o) {
      // Les pàgines tenen <base> a l'arrel: es/ i en/ es mantenen
      var pre = LANG === 'es' || LANG === 'en' ? LANG + '/' : '';
      return pre + clau + '/' + o.id + '.html';
    }
    var animant = null;
    gest(document, {
      mou: function (dx, fi) {
        if (quiet.matches) { return; }
        if (!pista) {
          pista = document.createElement('div'); pista.className = 'app-llisca'; pista.setAttribute('aria-hidden', 'true');
          document.body.appendChild(pista);
        }
        if (fi) {
          main.style.transition = 'transform .22s ease'; main.style.transform = '';
          pista.classList.remove('veu');
          clearTimeout(animant); animant = setTimeout(function () { main.style.transition = ''; }, 240);
          return;
        }
        var o = vei(dx < 0 ? 1 : -1);
        main.style.transition = ''; main.style.transform = 'translate3d(' + Math.round(dx * 0.35) + 'px,0,0)';
        if (o) {
          pista.textContent = (dx < 0 ? '' : '‹ ') + o.nom + (dx < 0 ? ' ›' : '');
          pista.classList.toggle('dreta', dx < 0); pista.classList.add('veu');
          pista.style.opacity = Math.min(1, Math.abs(dx) / 90).toFixed(2);
        }
      },
      fet: function (dir) {
        var o = vei(dir); if (!o) { return; }
        vibra(10);
        if (!quiet.matches) { main.style.transition = 'transform .18s ease, opacity .18s ease'; main.style.transform = 'translate3d(' + (dir > 0 ? -40 : 40) + 'px,0,0)'; main.style.opacity = '.4'; }
        setTimeout(function () { location.href = url(o); }, quiet.matches ? 0 : 120);
      }
    });
    // En tornar enrere (pàgina restaurada de la memòria del navegador), la pàgina torna al seu lloc
    window.addEventListener('pageshow', function () { main.style.transform = ''; main.style.opacity = ''; main.style.transition = ''; });
    // El primer cop, una pista breu que es pot lliscar
    llista.then(function (o) {
      if (!o || o.length < 2) { return; }
      try { if (localStorage.getItem('app-llisca-vist')) { return; } localStorage.setItem('app-llisca-vist', '1'); } catch (e) { return; }
      var p = document.createElement('div'); p.className = 'app-pista'; p.setAttribute('role', 'status');
      p.innerHTML = '<span aria-hidden="true">‹</span> ' + T.pista.replace('{0}', T[L0.tipus]) + ' <span aria-hidden="true">›</span>';
      setTimeout(function () {
        document.body.appendChild(p);
        requestAnimationFrame(function () { p.classList.add('veu'); });
        setTimeout(function () { p.classList.remove('veu'); setTimeout(function () { p.remove(); }, 400); }, 3200);
      }, 1200);
    });
  }

  // ---------- 3. El teu racó primer en obrir l'app ----------
  // A la portada d'entrada (#portada, la que surt en obrir l'app), sota la xifra del Pirineu: el racó amb la xifra
  // d'avui. És una còpia de la línia «El meu racó» de la portada (raco.js l'omple amb les regles d'una sola veritat).
  var portada = document.getElementById('portada'), rd = document.getElementById('rd-raco');
  if (portada && rd && !portada.hidden) {
    var r = window.Raco ? window.Raco.llegeix() : (function () { try { return JSON.parse(localStorage.getItem('raco')); } catch (e) { return null; } })();
    if (r && r.nom) {
      var pr = document.createElement('a');
      pr.className = 'pt-raco'; pr.href = rd.getAttribute('href') || 'muntanya.html'; pr.setAttribute('translate', 'no');
      pr.setAttribute('aria-label', T.obre);
      pr.innerHTML = '<span class="ptr-ic" aria-hidden="true">★</span><span class="ptr-cap"><span class="ptr-et"></span><b class="ptr-nom"></b></span>' +
        '<span class="ptr-dada"><b class="ptr-v"></b><span class="ptr-s"></span></span><span class="ptr-fl" aria-hidden="true">→</span>';
      pr.querySelector('.ptr-et').textContent = T.raco;
      pr.querySelector('.ptr-nom').textContent = r.nom;
      var copia = function () {
        var v = rd.querySelector('.rr-v'), s = rd.querySelector('.rr-s');
        pr.querySelector('.ptr-v').textContent = v ? v.textContent : '';
        pr.querySelector('.ptr-s').textContent = s ? s.textContent : '';
        pr.href = rd.getAttribute('href') || pr.href;
        pr.classList.toggle('amb-dada', !!(v && v.textContent.trim()) || !!(s && s.textContent.trim()));
      };
      copia();
      new MutationObserver(copia).observe(rd, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['href'] });
      // Tocar-lo: entra a la portada i obre el racó (la zona al mapa o la fitxa del lloc), sense passar per la xifra
      pr.addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        vibra(10);
        portada.click();   // tanca la portada d'entrada com un toc normal
        setTimeout(function () { rd.click(); }, 260);
      });
      pr.addEventListener('keydown', function (e) { e.stopPropagation(); });
      var dada = portada.querySelector('.pt-dada');
      (dada ? dada.parentNode : portada).insertBefore(pr, dada ? dada.nextSibling : null);
      requestAnimationFrame(function () { pr.classList.add('veu'); });
    }
  }

  // ---------- 4. Últim estat sencer sense connexió ----------
  // Quan hi ha connexió (i no s'ha demanat estalviar dades), un cop per imatge nova: el service worker ho baixa en
  // segon pla, després que la pàgina hagi acabat de carregar, i ho desa per a quan no hi hagi cobertura.
  function desaEstat() {
    var sw = navigator.serviceWorker;
    if (!sw || !sw.controller || navigator.onLine === false) { return; }
    var cx = navigator.connection;
    if (cx && (cx.saveData || /(^|-)2g$/.test(cx.effectiveType || ''))) { return; }
    var llengua = LANG === 'ca' ? '' : LANG + '/';
    fetch('dades/actual.json').then(function (r) { return r.json(); }).then(function (a) {
      var clauE = 'app-estat:' + llengua, marca = (a.data || '') + '|' + (a.actualitzat || '');
      var ara = Date.now(), ant = null;
      try { ant = JSON.parse(localStorage.getItem(clauE)); } catch (e) {}
      // Una imatge nova, o cada 12 h (la previsió i els JSON de cada dia)
      if (ant && ant.m === marca && ara - ant.t < 12 * 3600e3) { return; }
      try { localStorage.setItem(clauE, JSON.stringify({ m: marca, t: ara })); } catch (e) {}
      sw.controller.postMessage({ tipus: 'desa-estat', llengua: llengua });
    }).catch(function () {});
  }
  // Són més d'1 MB: no han de competir amb els mapes. S'espera que la pàgina estigui quieta (cap rajola ni capa de
  // mapa pendent durant 3 s seguits, i com a mínim 8 s després de carregar) i, amb connexió 3G, no es fa.
  function quanPugui(fn) {
    var cx = navigator.connection;
    if (cx && /3g/.test(cx.effectiveType || '')) { return; }
    var mira = function () {
      var voltes = 0, quiet = 0;
      var iv = setInterval(function () {
        if (document.hidden) { return; }
        voltes++;
        var pendent = [].some.call(document.querySelectorAll('img.leaflet-tile, img.leaflet-image-layer'), function (im) { return !im.complete; });
        quiet = pendent ? 0 : quiet + 1;
        if ((voltes >= 8 && quiet >= 3) || voltes >= 60) { clearInterval(iv); (window.requestIdleCallback || setTimeout)(fn, { timeout: 8000 }); }
      }, 1000);
    };
    if (document.readyState === 'complete') { mira(); } else { window.addEventListener('load', mira); }
  }
  quanPugui(desaEstat);

  window.appMobil = { vibra: vibra, gest: gest };
})();
