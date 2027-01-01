// App al mòbil: detalls que fan que el web es faci servir com una app (només amb html.app-mobil; comu.js el carrega
// quan munta la barra de pestanyes, així que a l'ordinador no es baixa ni canvia res).
//   1. Vibració suau (Android) en tocar botons i pestanyes i en arribar al final d'una llista que llisca de costat.
//   2. Lliscar amb el dit: entre cims, estacions i rutes (pàgines cims/, estacions/, rutes/, el mateix ordre que les
//      llistes «Altres…»), entre setmanes del timelapse de la portada i entre cròniques i dies a la crònica.
//   3. El teu racó primer: en obrir l'app, la portada d'entrada mostra el racó amb la seva xifra d'avui (la mateixa de
//      la línia «El meu racó», que omple raco.js) i un toc hi porta directament.
//   4. Últim estat sencer sense connexió: un cop per imatge nova es demana al service worker (sw.js, 'desa-estat') que
//      desi la portada, A la muntanya, la crònica i les sortides amb totes les dades.
//   5. Quan hi ha una imatge nova des de l'última visita i les xifres de la portada han canviat: una marca quieta al
//      costat de la xifra («+120 km² des de la teva última visita») i una vibració curta, un sol cop per imatge. Un so
//      molt suau, només si s'ha activat al full «Més» (comu.js, localStorage 'app-so'; per defecte, apagat).
(function () {
  'use strict';
  var html = document.documentElement;
  if (window.appMobil || !html.classList.contains('app-mobil')) { return; }
  var LANG = (html.lang || 'ca').slice(0, 2);
  var T = {
    ca: { cim: 'cim', estacio: 'estació', ruta: 'ruta', refugi: 'refugi', lloc: 'lloc', pista: 'Llisca per canviar de {0}', raco: 'El meu racó', obre: 'Obre el teu racó' },
    es: { cim: 'cima', estacio: 'estación', ruta: 'ruta', refugi: 'refugio', lloc: 'lugar', pista: 'Desliza para cambiar de {0}', raco: 'Mi rincón', obre: 'Abre tu rincón' },
    en: { cim: 'peak', estacio: 'resort', ruta: 'route', refugi: 'hut', lloc: 'place', pista: 'Swipe to change {0}', raco: 'My spot', obre: 'Open your spot' }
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

  // Cims, estacions, refugis i rutes: lliscar canvia de lloc, en el mateix ordre que les llistes d'A la muntanya
  // (scripts/llocs_pagines.py, clau_nom: cims d'alt a baix; la resta, pel nom propi: «Refugi d'Amitges» a la A). La pàgina es mou una mica amb el dit.
  var L0 = window.LLOC;
  if (L0 && L0.id && /^(cim|estacio|refugi|ruta)$/.test(L0.tipus)) {
    var CLAUS = { cim: 'cims', estacio: 'estacions', refugi: 'refugis', ruta: 'rutes' }, clau = CLAUS[L0.tipus], idL = String(L0.id).replace(/^ref-/, ''), ordre = null;
    var main = document.querySelector('main') || document.body, pista = null;
    var PREFIX = { refugis: /^(?:Refugi (?:forestal )?|Masia )(?:de les |de la |de l'|dels |del |dera |de |d')?/, rutes: /^(?:La |(?:Pic|Tuc) (?:de la |de |deth ))/ };
    var propi = function (nom) { return String(nom).replace(PREFIX[clau] || '', ''); };
    var llista = fetch('dades/llocs.json').then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); }).then(function (d) {
      var c = d[clau] || {};
      var ks = Object.keys(c).sort(function (a, b) {
        if (clau === 'cims') { var x = Number(c[b].alt || 0) - Number(c[a].alt || 0); if (x) { return x; } }
        return propi(c[a].nom).localeCompare(propi(c[b].nom), 'ca');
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
      for (var k = 0; k < ordre.length; k++) { if (ordre[k].id === idL) { i = k; } }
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
      p.innerHTML = '<span aria-hidden="true">‹</span> ' + T.pista.replace('{0}', T[L0.tipus] || T.lloc) + ' <span aria-hidden="true">›</span>';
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
  var desant = false, pendent = false, intents = 0, reintent, avisDesament;
  var llenguaEstat = LANG === 'ca' ? '' : LANG + '/', clauEstat = 'app-estat:' + llenguaEstat;
  function mostraIncomplet(si) {
    if (!si) { if (avisDesament) { avisDesament.remove(); avisDesament = null; } return; }
    var pare = document.querySelector('main.cos-pagina') || document.querySelector('main') || document.querySelector('footer');
    if (!pare || avisDesament) { return; }
    avisDesament = document.createElement('p');
    avisDesament.className = 'fora-linia';
    avisDesament.setAttribute('role', 'status');
    avisDesament.setAttribute('translate', 'no');
    avisDesament.textContent = {
      ca: 'Descàrrega incompleta. Poden faltar dades sense cobertura. Ho tornarem a provar quan hi hagi connexió.',
      es: 'Descarga incompleta. Pueden faltar datos sin cobertura. Volveremos a intentarlo cuando haya conexión.',
      en: 'Download incomplete. Some data may be unavailable offline. We’ll retry when connected.'
    }[LANG];
    pare.insertBefore(avisDesament, pare.firstChild);
  }
  function acabaEstat(marca) {
    desant = false; pendent = !marca;
    clearTimeout(reintent);
    mostraIncomplet(pendent);
    if (marca) {
      intents = 0;
      // Només la versió que ha confirmat el servei. Les marques antigues, escrites abans de baixar, no serveixen.
      try { localStorage.setItem(clauEstat, JSON.stringify({ m: marca, t: Date.now(), confirmat: true })); } catch (e) {}
    } else if (navigator.onLine !== false && intents < 2) {
      reintent = setTimeout(desaEstat, ++intents === 1 ? 30000 : 120000);
    }
  }
  function desaEstat() {
    var sw = navigator.serviceWorker, cx = navigator.connection;
    if (desant || !sw || !sw.controller || navigator.onLine === false || document.hidden) { return; }
    if (cx && (cx.saveData || /[23]g$/.test(cx.effectiveType || ''))) { return; }
    desant = true;
    fetch('dades/actual.json').then(function (r) {
      if (!r.ok) { throw new Error('Dades no disponibles'); }
      return r.json();
    }).then(function (a) {
      var marca = (a.data || '') + '|' + (a.actualitzat || ''), ant = null;
      try { ant = JSON.parse(localStorage.getItem(clauEstat)); } catch (e) {}
      if (ant && ant.confirmat && ant.m === marca && Date.now() - ant.t < 12 * 3600e3) {
        desant = pendent = false;
        mostraIncomplet(false);
        return;
      }
      // El port només rep el resultat d'aquesta petició. Si el servei es reinicia, la marca queda intacta.
      var canal = new MessageChannel();
      var limit = setTimeout(function () { canal.port1.close(); acabaEstat(null); }, 120000);
      canal.port1.onmessage = function (e) {
        clearTimeout(limit); canal.port1.close();
        var m = e.data || {};
        acabaEstat(m.tipus === 'estat-desat' && m.llengua === llenguaEstat && m.marca || null);
      };
      try { sw.controller.postMessage({ tipus: 'desa-estat', llengua: llenguaEstat }, [canal.port2]); }
      catch (err) { clearTimeout(limit); canal.port1.close(); throw err; }
    }).catch(function () { acabaEstat(null); });
  }
  window.addEventListener('online', function () { intents = 0; quanPugui(desaEstat); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden && pendent) { quanPugui(desaEstat); } });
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
  (window.desaMesTard || Promise.resolve()).then(function () { quanPugui(desaEstat); });

  // ---------- 5. Les xifres han canviat des de l'última visita ----------
  // Es compara la imatge Sentinel-2 que es veu ara amb la de l'última visita (la mateixa regla d'una sola veritat: les
  // dues xifres de tota l'àrea, la superfície nevada de dades/actual.json i el % de l'habitual de window.habitualS2,
  // que són les mateixes que pinta la portada). La marca es manté tot el dia; la vibració i el so, només el primer cop.
  // Una imatge que només renova algunes zones (actual.est) no canvia el total: la marca diu quant han canviat aquelles zones.
  var X = {
    ca: { est: ['km² a l\'est', 'km² a les zones amb imatge nova'], des: 'des de la teva última visita', img: 'imatge del {0}', pts: ['punt', 'punts'], km: 'km²', mesos: ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'], loc: 'ca-ES' },
    es: { est: ['km² en el este', 'km² en las zonas con imagen nueva'], des: 'desde tu última visita', img: 'imagen del {0}', pts: ['punto', 'puntos'], km: 'km²', mesos: ['ene.', 'feb.', 'mar.', 'abr.', 'may.', 'jun.', 'jul.', 'ago.', 'sept.', 'oct.', 'nov.', 'dic.'], loc: 'es-ES' },
    en: { est: ['km² in the east', 'km² in the zones with a new image'], des: 'since your last visit', img: '{0} image', pts: ['point', 'points'], km: 'km²', mesos: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], loc: 'en-GB' }
  }[LANG];
  function canvisXifres() {
    var eSup = document.getElementById('e-sup'), avT = document.getElementById('avanc-t');
    if (!eSup || !avT) { return; }
    // Una clau per regió: amb una de sola, la visita a Andorra es comparava amb la del Pirineu català
    var CLAU = 'app-xifres-' + (window.regio || 'catala'), avui = new Date().toLocaleDateString('sv');   // AAAA-MM-DD local
    function llegeix(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
    function desa(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
    function dataCurta(iso) { var d = String(iso).split('-'); return Number(d[2]) + ' ' + X.mesos[Number(d[1]) - 1]; }
    var nf = new Intl.NumberFormat(X.loc, { maximumFractionDigits: 0 });
    function signe(v) { return (v > 0 ? '+' : '\u2212') + nf.format(Math.abs(v)); }
    function estil() {
      if (document.getElementById('cx-estil')) { return; }
      var st = document.createElement('style'); st.id = 'cx-estil';
      st.textContent = '.canvi-xifra{display:flex;align-items:flex-start;gap:5px;margin-top:6px;font-size:.78rem;line-height:1.3;font-weight:600;color:var(--suau,#5b6475);text-align:left;hyphens:none}' +
        '.canvi-xifra svg{flex:none;width:12px;height:12px;margin-top:.18em}.canvi-xifra.puja svg{color:var(--neu,#1f6feb)}.canvi-xifra.baixa svg{color:#c2410c;transform:rotate(180deg)}' +
        'html[data-tema="fosc"] .canvi-xifra.baixa svg{color:#ff9e6b}@media (prefers-color-scheme:dark){html:not([data-tema="clar"]) .canvi-xifra.baixa svg{color:#ff9e6b}}' +
        '.canvi-xifra b{display:inline;font-size:inherit;line-height:inherit;font-weight:700;color:var(--text,inherit)}.canvi-xifra .cx-d{font-weight:400}' +
        '.avanc-clima .canvi-xifra{margin:2px 0 0;color:inherit;opacity:.95}.avanc-clima .canvi-xifra b{color:inherit}.avanc-clima .canvi-xifra svg{color:currentColor!important}';
      document.head.appendChild(st);
    }
    var FLETXA = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 1.5 10.5 9h-9z" fill="currentColor"/></svg>';
    function marca(lloc, dif, unitat, dAnt, abans) {
      var el = lloc.parentNode.querySelector('.canvi-xifra');
      if (!el) { el = document.createElement('span'); el.setAttribute('translate', 'no'); lloc.parentNode.insertBefore(el, abans || lloc.nextSibling); }
      el.className = 'canvi-xifra ' + (dif > 0 ? 'puja' : 'baixa');
      el.innerHTML = FLETXA + '<span><b>' + signe(dif) + '\u00a0' + unitat + '</b> ' + X.des + ' <span class="cx-d">(' + (window.elsDies || String)(X.img.replace('{0}', dataCurta(dAnt))) + ')</span></span>';
      return el;
    }
    function pinta(m) {
      estil();
      var sel = document.getElementById('sel-zona'), mSup = null;
      if (m.km) {
        mSup = marca(document.getElementById('e-pct') || eSup, m.km, m.est ? X.est[window.regio ? 1 : 0] : X.km, m.dAnt);
        var tota = function () { mSup.hidden = !!(sel && sel.value && sel.value !== "Tota l'àrea"); };
        tota(); if (sel) { sel.addEventListener('change', tota); }
      }
      if (m.hab) { marca(avT, m.hab, X.pts[Math.abs(m.hab) === 1 ? 0 : 1], m.dAnt, document.getElementById('avanc-r')); }   // després de la frase que diu el %
    }
    // Vibració (i so) quan la marca es veu i la persona ja ha tocat la pantalla: el navegador no deixa vibrar abans
    function avisa() {
      var el = document.querySelector('.canvi-xifra:not([hidden])'); if (!el) { return; }
      var fet = false;
      function ara() {
        if (fet || document.hidden) { return; }
        var ua = navigator.userActivation;
        if (ua && !ua.hasBeenActive) { return; }
        var r = el.getBoundingClientRect();
        if (!r.height || r.bottom < 0 || r.top > innerHeight) { return; }
        fet = true; neteja();
        if (potVibrar && !quiet.matches) { try { navigator.vibrate([14, 90, 22]); } catch (e) {} }
        if (localStorage.getItem('app-so') === '1') { so(); }
      }
      function neteja() { ['scroll', 'pointerup', 'visibilitychange'].forEach(function (t) { document.removeEventListener(t, ara, true); }); }
      ['scroll', 'pointerup', 'visibilitychange'].forEach(function (t) { document.addEventListener(t, ara, { capture: true, passive: true }); });
      setTimeout(ara, 600);
    }
    // Dues notes molt fluixes i curtes (com una gota): ni música ni alarma
    function so() {
      var C = window.AudioContext || window.webkitAudioContext; if (!C) { return; }
      try {
        var ac = new C(), t = ac.currentTime + 0.02;
        [[1046.5, 0], [1568, 0.11]].forEach(function (n) {
          var o = ac.createOscillator(), g = ac.createGain();
          o.type = 'sine'; o.frequency.value = n[0];
          g.gain.setValueAtTime(0.0001, t + n[1]); g.gain.exponentialRampToValueAtTime(0.05, t + n[1] + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + n[1] + 0.22);
          o.connect(g); g.connect(ac.destination); o.start(t + n[1]); o.stop(t + n[1] + 0.25);
        });
        setTimeout(function () { ac.close(); }, 800);
      } catch (e) {}
    }
    var actual = fetch('dades/actual.json').then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); });
    // El % de l'habitual el calcula la pàgina de la sèrie: s'espera fins a 15 s (si no arriba, només la superfície)
    var habitual = new Promise(function (ok) {
      var n = 0, iv = setInterval(function () { if (window.habitualS2 || ++n > 30) { clearInterval(iv); ok(window.habitualS2 || null); } }, 500);
    });
    Promise.all([actual, habitual]).then(function (r) {
      var a = r[0], h = r[1], z = a.zones && a.zones["Tota l'àrea"];
      if (!a.data || !z) { return; }
      var ara = { d: a.data, km: z.neu_est_ha == null ? null : Math.round(z.neu_est_ha / 100), hab: h && h[3] === a.data ? Math.round(h[0]) : null };
      var ez = a.est && a.est.data > a.data && a.est.zones, noms = ez ? Object.keys(ez).sort() : [];
      function suma(zs) { return Math.round(noms.reduce(function (n, k) { return n + ((zs[k] || {}).neu_est_ha || 0); }, 0) / 100); }
      if (ez) { ara.e = a.est.data; ara.ez = noms.join('|'); ara.ekm = suma(ez); }
      var ant = llegeix(CLAU), m = llegeix(CLAU + ':marca');
      // Ja avisat avui per aquesta imatge: només la marca
      if (m && m.d === ara.d && m.e === ara.e && m.dia === avui) { pinta(m); return; }
      if (ant && ant.d && ant.d < ara.d) {
        var nou = { d: ara.d, dAnt: ant.d, dia: avui, e: ara.e,
          km: ara.km != null && ant.km != null ? ara.km - ant.km : 0,
          hab: ara.hab != null && ant.hab != null ? ara.hab - ant.hab : 0 };
        desa(CLAU, ara);
        if (nou.km || nou.hab) { desa(CLAU + ':marca', nou); pinta(nou); avisa(); }
        return;
      }
      if (ant && ant.d === ara.d && ara.e && ara.e > (ant.e || ant.d) && (!ant.e || ant.ez === ara.ez)) {
        var nouE = { d: ara.d, e: ara.e, est: 1, dAnt: ant.e || ant.d, dia: avui, km: ara.ekm - (ant.e ? ant.ekm : suma(a.zones)), hab: 0 };
        desa(CLAU, ara);
        if (nouE.km) { desa(CLAU + ':marca', nouE); pinta(nouE); avisa(); }
        return;
      }
      // Primera visita o la mateixa imatge: es desa (completant el % si abans no havia arribat)
      if (!ant || !ant.d || (ant.d === ara.d && (ant.hab == null && ara.hab != null || ant.e !== ara.e))) { desa(CLAU, ara); }
    }).catch(function () {});
  }
  if (X) { if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', canvisXifres); } else { canvisXifres(); } }

  window.appMobil = { vibra: vibra, gest: gest };
})();
