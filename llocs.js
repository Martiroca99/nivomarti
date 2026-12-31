// Pàgines dels cims, les estacions i els refugis (cims/*.html, estacions/*.html, refugis/*.html, generades per scripts/llocs.py):
// el mapa petit amb la neu de l'última imatge Sentinel-2 (la mateixa capa que la resta del web) i, a les estacions, les pistes;
// l'estrella «El meu racó»; el gràfic de la temporada (es dibuixa en aparèixer, apropat a principi de temporada, etiqueta a cada punt);
// l'indicador que s'omple i les barres per altitud que creixen. Les animacions no canvien cap xifra: la pàgina ja les porta escrites.
(function () {
  'use strict';
  var L0 = window.LLOC;
  var mou = !window.matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window;
  if (mou) { document.documentElement.classList.add('ll-anima'); }

  // Als cims, els fitxers grossos (LLOC.js, de llocs_pagines.py) es demanen quan fan falta: Leaflet i punt.js en acostar-se
  // al mapa, i targeta.js quan la foto de la capçalera (només al mòbil vertical) ja hi és, perquè no li prenguin la connexió.
  function carrega(llista) {
    return (llista || []).reduce(function (p, src) {
      return p.then(function () {
        return new Promise(function (ok, ko) {
          var sc = document.createElement('script'); sc.src = src; sc.onload = ok;
          sc.onerror = function () { sc.remove(); ko(new Error(src)); };
          document.head.appendChild(sc);
        });
      });
    }, Promise.resolve());
  }
  function quanFoto(fn) {
    var im = document.querySelector('.ll-foto .lf-bona'), fet = false;
    function va() { if (!fet) { fet = true; fn(); } }
    if (!im || !im.offsetParent || (im.complete && im.naturalWidth)) { va(); return; }
    im.addEventListener('load', va); im.addEventListener('error', va); setTimeout(va, 6000);
  }
  if (L0 && L0.js) { quanFoto(function () { carrega(L0.js.targeta).catch(function () {}); }); }

  // ---------- El meu racó (raco.js): la mateixa estrella que la fitxa d'A la muntanya ----------
  if (L0 && window.Raco && L0.id) {
    window.Raco.boto(document.getElementById('ll-raco'), function () {
      return { t: 'lloc', id: L0.id, hash: null, tipus: L0.tipus, nom: L0.nom, pct: L0.pct, data: L0.data };
    });
  }

  // ---------- Coses que s'animen quan entren a la pantalla ----------
  function quanEsVegi(el, fn, llindar) {
    if (!el) { return; }
    if (!mou) { fn(el); return; }
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (x) { if (x.isIntersecting) { io.disconnect(); fn(el); } });
    }, { threshold: llindar == null ? 0.35 : llindar });
    io.observe(el);
  }
  // Indicador: l'arc s'omple i el número compta fins al valor exacte de la pàgina
  var ind = document.querySelector('.m-indicador'), txt = ind && ind.querySelector('.m-pct');
  if (ind && mou) {
    var fi = parseInt(txt.textContent, 10), orig = txt.textContent;
    if (isFinite(fi) && fi > 0) {
      ind.classList.add('ll-buit');
      txt.textContent = '0\u00a0%';
      quanEsVegi(ind, function () {
        setTimeout(function () { ind.classList.remove('ll-buit'); }, 40);
        var t0 = null;
        (function pas(t) {
          if (t0 === null) { t0 = t; }
          var k = Math.min((t - t0) / 900, 1), e = 1 - Math.pow(1 - k, 3);
          txt.textContent = k < 1 ? Math.round(fi * e) + '\u00a0%' : orig;
          if (k < 1) { requestAnimationFrame(pas); }
        })(performance.now());
      }, 0.2);
    }
  }
  [].forEach.call(document.querySelectorAll('.ll-barres'), function (b) { quanEsVegi(b, function () { b.classList.add('vista'); }); });
  [].forEach.call(document.querySelectorAll('.ll-temp-caixa'), function (c) { quanEsVegi(c, function () { c.classList.add('vista'); }); });
  var tall = document.querySelector('.ll-postal-tall');
  var foto = tall && tall.querySelector('img');
  if (foto) { if (foto.complete && foto.naturalWidth) { foto.classList.add('carregada'); } else { foto.addEventListener('load', function () { foto.classList.add('carregada'); }); } }
  quanEsVegi(tall, function () { tall.classList.add('vista'); }, 0.15);

  // ---------- Gruix estimat ara (gruix.js, la mateixa regla que el mapa «Gruix de neu» de la portada) ----------
  // La pàgina ja porta escrit el de l'últim migdia desat, amb la data (scripts/llocs_pagines.py); si el d'ara no es pot calcular, es queda aquell.
  // Es demana quan la xifra s'acosta a la pantalla. És una estimació amb un error gran: sempre amb el marge al costat.
  // Al costat, el que mesura l'estació alta més propera, que és una lectura i no un càlcul.
  var gx = document.getElementById('ll-gruix');
  if (gx && L0 && L0.gx) {
    var LG = document.documentElement.lang, LOC = { ca: 'ca', es: 'es', en: 'en-GB' }[LG] || 'ca';
    var omple = function (s, l) { return s.replace(/\{(\d)\}/g, function (m, i) { return l[i]; }); };
    var signe = function (v) { return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v); };
    var milers = function (v) { return Math.round(v).toString().replace(/(\d)(?=\d{3}$)/, '$1' + (LG === 'en' ? ',' : '.')); };
    var quan = function (t) {
      var d = new Date(t), z = 'Europe/Madrid';
      return isFinite(t) ? d.toLocaleDateString(LOC, { timeZone: z, day: 'numeric', month: 'long' }) + ', ' + d.toLocaleTimeString(LOC, { timeZone: z, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) : '';
    };
    var files = function (el, textos) {      // cada dada, en una línia
      el.textContent = '';
      textos.forEach(function (x) { if (x) { var s = document.createElement('span'); s.textContent = x; el.appendChild(s); } });
    };
    var mesurat = function (c, m, t) {
      var et = c.querySelector('.etiqueta'), b = document.createElement('b'), parts = t.a_est.split('{0}'), u = window.XemaMapa.fitxa(m.codi);
      var ja = et.querySelector('a'); if (!u || !ja || ja.href !== new URL(u, document.baseURI).href) { ja = null; }      // la mateixa estació que ja hi ha escrita: el nom no canvia («Cadí Nord» → «Cadí Nord - Prat d'Aguiló»)
      var nom = document.createElement(u ? 'a' : 'span'); nom.textContent = ja ? ja.textContent : LG === 'ca' ? m.nom.charAt(0).toUpperCase() + m.nom.slice(1) : m.nom.replace(/^el /, '').replace(/^./, function (x) { return x.toUpperCase(); });
      if (u) { nom.href = u; }
      b.textContent = t.mes; et.textContent = '';
      et.append(b, ' ' + parts[0], nom, parts[1]);
      c.querySelector('.valor').textContent = m.g < 1 ? t.sense : m.g + '\u00a0cm';
      var canvi = [m.dia, m.set].map(function (v, i) { return v == null ? '' : omple(t.dies[i], [v ? signe(Math.round(v)) + '\u00a0cm' : t.zero]); }).filter(Boolean).join(' · ');
      files(c.querySelector('.detall'), [omple(t.lloc, [milers(m.alt), Math.max(1, Math.round(m.km))]), quan(m.t), canvi]);
      c.hidden = false;
      var av = gx.querySelector('.gx-vent'); if (av) { av.hidden = av.dataset.codi !== m.codi; }      // la nota del vent, només al costat de la lectura d'Ulldeter
    };
    var vaGruix = function () {
      var t = L0.gx.t, est = gx.querySelectorAll('.gx-e'), tc = L0.gx.canvi;
      // Refugis i rutes: un grup més, el primer, amb els punts de baix on la imatge no hi veia neu, si són la meitat o més (avis_gruix)
      var amb = L0.tipus === 'refugi' || L0.tipus === 'ruta', pelats = amb ? L0.gx.p[0].filter(function (q) { return q[2] !== 1; }) : [];
      if (2 * pelats.length < L0.gx.p[0].length) { pelats = []; }
      carrega(L0.gx.js).then(function () { return window.Gruix.llocs(L0.gx.data || L0.data, L0.lat, L0.lon, (pelats.length ? [pelats] : []).concat(L0.gx.p), L0.gx.alt, L0.gx.est); }).then(function (r) {
        var pelat = pelats.length ? r.grups.shift().g : 0;
        var v = r.grups.map(function (q) { return q.g < 5 ? 0 : Math.round(q.g / 5) * 5; }), txt = v.map(function (x) { return x ? '≈\u00a0' + x + '\u00a0cm' : t.gens; }), ara = quan(r.t);
        [].forEach.call(est, function (c, i) {
          c.querySelector('.valor').textContent = txt[i];
          files(c.querySelector('.detall'), [omple(t.marge, [r.grups[i].p10, r.grups[i].p90]), ara]);
        });
        if (r.mes) { mesurat(gx.querySelector('.gx-m'), r.mes, t); }
        // La foto del cim (mòbil) porta la mateixa xifra
        var h = document.querySelector('.lh-gx');
        if (h) { h.querySelector('b').textContent = txt[txt.length - 1]; h.querySelector('i').textContent = ara; h.hidden = false; }
        // On la imatge no hi veia neu ara surt gruix: al model només pot ser neu caiguda després. Cal dir-ho, o les dues xifres semblen contradir-se.
        // I al revés: la imatge hi veu neu i de gruix gairebé no n'hi ha. La mateixa regla que avis_gruix (llocs_pagines.py), amb el gruix d'ara.
        var nova = amb ? Math.round(pelat / 5) * 5 >= 10 : L0.pct < 5 && v[v.length - 1] >= 10;
        var poca = (L0.pct >= 40 || L0.tipus === 'ruta' && L0.calca) && Math.min.apply(null, v) === 0 && Math.max.apply(null, v) <= 10;
        gx.querySelector('.gx-nova').textContent = L0.pct == null ? '' : t.nova && nova ? t.nova : t.poca && poca ? t.poca : '';
        // Canvi en 24 h i en 7 dies: el número només surt quan és prou gran per saber si puja o baixa (gruix.js «canvis»)
        [].forEach.call(gx.querySelectorAll('[data-canvi]'), function (c) {
          var x = r.canvi && r.canvi[c.dataset.canvi];
          c.querySelector('.valor').textContent = !x ? '–' : x.v ? '≈\u00a0' + signe(x.v) + '\u00a0cm' : tc.clar;
          c.querySelector('.detall').textContent = !x ? tc.falta : x.v ? omple(tc.marge, [signe(x.p10), signe(x.p90)]) : omple(tc.poc, [x.llindar]);
        });
      }).catch(function () {
        [].forEach.call(gx.querySelectorAll('[data-canvi]'), function (c) { c.hidden = true; });
        if (!gx.dataset.dia) { [].forEach.call(est, function (c) { c.querySelector('.detall').textContent = t.falla; }); }
      });
    };
    quanFoto(function () {      // al mòbil, primer la foto del cim
      if (!('IntersectionObserver' in window)) { vaGruix(); return; }
      var ioGx = new IntersectionObserver(function (es) { if (es.some(function (x) { return x.isIntersecting; })) { ioGx.disconnect(); vaGruix(); } }, { rootMargin: '300px' });
      ioGx.observe(gx);
    });
  }

  // ---------- Gràfic de la temporada: zoom i etiqueta de cada punt ----------
  [].forEach.call(document.querySelectorAll('.ll-temp-caixa'), function (caixa) {
    var bz = caixa.querySelector('.ll-boto-zoom'), tip = caixa.querySelector('.ll-tip');
    if (bz) {
      bz.addEventListener('click', function () {
        var tota = bz.getAttribute('aria-pressed') !== 'true';
        bz.setAttribute('aria-pressed', tota ? 'true' : 'false');
        bz.textContent = bz.getAttribute(tota ? 'data-apropa' : 'data-tota');
        caixa.querySelector('.ll-zoom').toggleAttribute('hidden', tota);
        caixa.querySelector('.ll-tota').toggleAttribute('hidden', !tota);
        amaga();
      });
    }
    function amaga() { tip.hidden = true; [].forEach.call(caixa.querySelectorAll('.ll-sel'), function (c) { c.classList.remove('ll-sel'); }); }
    function mostra(ev) {
      var svg = ev.target.closest && ev.target.closest('svg.ll-temp');
      if (!svg) { amaga(); return; }
      var r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal, x = (ev.clientX - r.left) / r.width * vb.width;
      var punts = svg.querySelectorAll('circle[data-t]'), millor = null, dm = 1e9;
      [].forEach.call(punts, function (c) { var d = Math.abs(c.cx.baseVal.value - x); if (d < dm) { dm = d; millor = c; } });
      if (!millor || dm > 40) { amaga(); return; }
      amaga();
      millor.classList.add('ll-sel');
      tip.textContent = millor.getAttribute('data-t');
      tip.hidden = false;
      tip.style.left = '0px';   // mesura l'amplada sense la posició anterior (al mòbil l'etiqueta pot ocupar dues línies)
      var cr = caixa.getBoundingClientRect(), px = r.left - cr.left + millor.cx.baseVal.value / vb.width * r.width,
          py = r.top - cr.top + millor.cy.baseVal.value / vb.height * r.height;
      var w = tip.offsetWidth;
      tip.style.left = Math.max(0, Math.min(cr.width - w, px - w / 2)) + 'px';
      tip.style.top = (py - tip.offsetHeight - 12 < 0 ? py + 14 : py - tip.offsetHeight - 12) + 'px';
    }
    caixa.addEventListener('pointermove', mostra);
    caixa.addEventListener('pointerdown', mostra);
    caixa.addEventListener('pointerleave', function (ev) { if (ev.pointerType === 'mouse') { amaga(); } });
    // Amb el dit no hi ha «sortir» del gràfic: tocar qualsevol altre lloc de la pàgina amaga l'etiqueta
    document.addEventListener('pointerdown', function (ev) { if (ev.pointerType !== 'mouse' && !tip.hidden && !caixa.contains(ev.target)) { amaga(); } }, true);
  });

  // ---------- GPX amb la neu d'avui (gpx-neu.js): els mateixos estats de cada tram de 25 m que el perfil i el mapa ----------
  var bg = document.querySelector('a[data-gpx-neu]');
  if (bg && L0 && L0.tipus === 'ruta' && L0.a && L0.e) {
    bg.addEventListener('click', function (ev) {
      ev.preventDefault();
      var NOM = { n: 'neu', c: 'clapes', s: 'sense', v: 'nuvol', f: 'fora' };
      var punts = L0.m.map(function (q, i) { return { lat: q[0], lon: q[1], alt: L0.a[i], d: L0.pas[i], pmax: L0.p[i], neu: NOM[L0.e[i]] || 'fora' }; });
      var calca = null;      // «talls»: la mateixa regla que te_talls (llocs_pagines.py), perquè el GPX no digui «neu continuada» si la pàgina no ho diu
      if (L0.calca) { punts.forEach(function (p) { if (!calca && p.d >= L0.calca.d) { calca = { lat: p.lat, lon: p.lon, alt: L0.calca.alt, talls: L0.calca.nu_pct >= 15 || L0.calca.tall_m >= 250 }; } }); }
      var fes = function () { window.GpxNeu.desa({ nom: L0.nom, data: L0.data, punts: punts, calca: calca, fitxer: bg.getAttribute('data-gpx-neu') }); };
      if (window.GpxNeu) { fes(); return; }
      var sc = document.createElement('script'); sc.src = 'gpx-neu.js?v=6'; sc.onload = fes;
      sc.onerror = function () { location.href = bg.getAttribute('href'); };
      document.head.appendChild(sc);
    });
  }

  // ---------- Perill d'allaus de la zona de la ruta (butlletí BPA de l'ICGC, el d'avui; com muntanya-seccions.js) ----------
  var bpa = document.getElementById('rt-bpa');
  if (bpa && L0) {
    var norm = function (t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, ''); };
    var GR = { 1: '#ccff66', 2: '#ffff00', 3: '#ff9900', 4: '#ff0000', 5: '#000000' };
    var valor = bpa.querySelector('.valor'), det = bpa.querySelector('.detall'), zones = String(bpa.getAttribute('data-zona') || '').split('|').map(function (t) { return norm(t).slice(0, 8); });   // una ruta pot tocar dues zones («A|B»)
    // El detall ja porta de fàbrica la zona i l'enllaç al butlletí: aquí només s'hi afegeix, perquè l'enllaç hi sigui sempre, també si falla
    var linia = function (text, classe) { var l = document.createElement('span'); l.className = classe; l.style.display = 'block'; l.textContent = text; det.appendChild(l); return l; };
    valor.textContent = L0.carrega;
    // bpa.js: grau i vigència del butlletí, la mateixa regla a tot el web
    new Promise(function (ok, ko) {
      if (window.Bpa) { ok(); return; }
      var sc = document.createElement('script'); sc.src = 'bpa.js?v=4'; sc.onload = ok; sc.onerror = ko; document.head.appendChild(sc);
    }).then(function () { return fetch('https://bpa.icgc.cat/api/apiext/butlletiglobal?id=512&values=' + Bpa.avui() + ';1'); }).then(function (r) { return r.json(); }).then(function (llista) {
      var hi = Bpa.vigents(llista).filter(function (x) { return zones.indexOf(norm(x.nom_zona).slice(0, 8)) >= 0; })
        .sort(function (a, b) { return Bpa.grau(b) - Bpa.grau(a); });
      var z = hi[0], g = Bpa.grau(z);
      valor.innerHTML = '';
      if (g) {   // amb dues zones, el grau gros és el més alt i a sota hi ha el de cadascuna
        // El grau dins d'un quadrat del color oficial (com a la fitxa d'A la muntanya), i el nom al costat
        var b = document.createElement('i'); b.className = 'rt-grau rt-grau-n g' + g; b.style.background = GR[g]; b.textContent = g; if (g === 5) { b.style.outline = '2px solid #e11d48'; }
        valor.appendChild(b);
        valor.appendChild(document.createTextNode(String(L0.graus[g]).replace(/^\s*\d\s*·\s*/, '')));
        if (zones.length > 1) {
          var noms = String(bpa.getAttribute('data-zona')).split('|');
          noms.forEach(function (nom, i) {
            var q = hi.filter(function (x) { return norm(x.nom_zona).slice(0, 8) === zones[i]; })[0], gq = Bpa.grau(q);
            var l = linia(nom.trim() + ': ' + (gq ? String(L0.graus[gq]) : q ? L0.sense_grau : L0.no_bpa), 'rt-bpa-zona');
            if (q && Bpa.frase(q)) { l.insertAdjacentHTML('beforeend', '<br>' + Bpa.frase(q)); }
          });
        } else if (Bpa.frase(z)) { det.insertAdjacentHTML('beforeend', '<br>' + Bpa.frase(z)); }
        var em = Bpa.emissio(hi);      // de quin butlletí surt el grau
        if (em) { linia(em, 'rt-bpa-emes').setAttribute('translate', 'no'); }
      } else { valor.textContent = z ? L0.sense_grau : L0.no_bpa; }
    }).catch(function (e) {
      var cad = window.Bpa ? Bpa.motiu(e) : '';
      valor.textContent = cad ? '–' : e && e.message === 'buit' ? L0.no_bpa : L0.bpa_falla;
      if (cad) { linia(window.elsDies ? window.elsDies(cad) : cad, 'rt-bpa-emes'); }      // «va caducar l'1 de gener»
    });
  }

  // ---------- Vista des del cim (scripts/panorama.py): dues imatges fixes del relleu (sense neu i nevat) i la màscara de la
  // neu d'avui. Es baixen només quan la vista és a prop de la pantalla; el nevat no es mostra fins que hi ha la màscara.
  var vista = document.getElementById('vista');
  if (vista) {
    var marc = vista.querySelector('.lv-marc'), tira = vista.querySelector('.lv-tira');
    var pano = vista.getAttribute('data-pano'), ver = vista.getAttribute('data-v');
    var terra = tira.querySelector('.lv-terra'), blanc = tira.querySelector('.lv-blanc'), nuvol = tira.querySelector('.lv-nuvol');
    var centra = function () {
      var x = parseFloat(vista.getAttribute('data-inici')) / 100 * tira.offsetWidth - marc.clientWidth / 2;
      marc.scrollLeft = Math.max(0, x);
    };
    centra();
    var carregaVista = function () {
      var fet = function (im) { im.classList.add('carregada'); };
      terra.onload = function () { fet(terra); };
      terra.src = pano + '_terra.webp?v=1';
      var m = new Image();
      m.onload = function () {
        var u = 'url("' + m.src + '")';
        [blanc, nuvol].forEach(function (x) { x.style.webkitMaskImage = u; x.style.maskImage = u; });
        tira.classList.add('amb-mascara');
        blanc.onload = function () { fet(blanc); fet(nuvol); };
        blanc.src = pano + '_blanc.webp?v=1';
      };
      m.src = new URL(pano + '_m.webp?v=' + ver, document.baseURI).href;
    };
    if ('IntersectionObserver' in window) {
      var iov = new IntersectionObserver(function (es) {
        if (es.some(function (x) { return x.isIntersecting; })) { iov.disconnect(); carregaVista(); }
      }, { rootMargin: '400px 0px' });
      iov.observe(vista);
    } else { carregaVista(); }
    // Girar: botons (45°), fletxes del teclat i arrossegar amb el ratolí (amb el dit, el desplaçament natiu)
    var gira = function (d) {
      // Les dues puntes de la tira són el nord: a la punta, el botó continua per l'altra i la volta es tanca
      var fi = marc.scrollWidth - marc.clientWidth;
      if (d > 0 && marc.scrollLeft >= fi - 2) { marc.scrollLeft = 0; return; }
      if (d < 0 && marc.scrollLeft <= 2) { marc.scrollLeft = fi; return; }
      marc.scrollBy({ left: d * tira.offsetWidth / 8, behavior: mou ? 'smooth' : 'auto' });
    };
    [].forEach.call(vista.querySelectorAll('.lv-gira'), function (b) { b.addEventListener('click', function () { gira(+b.getAttribute('data-d')); }); });
    marc.addEventListener('keydown', function (ev) {
      if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') { ev.preventDefault(); gira(ev.key === 'ArrowLeft' ? -0.5 : 0.5); }
    });
    var ar = null;
    marc.addEventListener('pointerdown', function (ev) {
      if (ev.pointerType !== 'mouse' || ev.button !== 0 || ev.target.closest('a')) { return; }
      ar = { x: ev.clientX, s: marc.scrollLeft, mogut: false };
      marc.setPointerCapture(ev.pointerId);
    });
    marc.addEventListener('pointermove', function (ev) {
      if (!ar) { return; }
      var dx = ev.clientX - ar.x;
      if (Math.abs(dx) > 3) { ar.mogut = true; marc.classList.add('arrossega'); }
      marc.scrollLeft = ar.s - dx;
    });
    var deixa = function () { ar = null; marc.classList.remove('arrossega'); };
    marc.addEventListener('pointerup', deixa);
    marc.addEventListener('pointercancel', deixa);
    var ampleAbans = tira.offsetWidth;
    window.addEventListener('resize', function () {
      var w = tira.offsetWidth;
      if (w && ampleAbans && w !== ampleAbans) { marc.scrollLeft = (marc.scrollLeft + marc.clientWidth / 2) * w / ampleAbans - marc.clientWidth / 2; }
      ampleAbans = w;
    });
  }

  // ---------- Setmanes amb neu de cada temporada (scripts/llocs_historia.py, pintat per llocs_pagines.py): l'etiqueta de cada
  // casella (data i %) en passar-hi el ratolí o tocar-la. El text ja ve escrit (i traduït) a data-t.
  [].forEach.call(document.querySelectorAll('.lh-bloc'), function (bloc) {
    var g = bloc.querySelector('.lh-g[role=img]'), tip = bloc.querySelector('.lh-tip'), sel = null;
    if (!g || !tip) { return; }
    function amaga() { tip.hidden = true; if (sel) { sel.classList.remove('sel'); sel = null; } }
    function mostra(ev) {
      // Amb el dit, el navegador continua dient la casella on ha començat el gest: es mira quina hi ha ara a sota
      var q = ev.pointerType === 'mouse' ? ev.target : document.elementFromPoint(ev.clientX, ev.clientY), c = q && q.closest && q.closest('.lh-c[data-t]');
      if (!c) { if (ev.type === 'pointermove' && ev.pointerType === 'mouse') { amaga(); } return; }
      if (c !== sel) { tria(c); }
    }
    function tria(c) {
      amaga();
      sel = c; c.classList.add('sel');
      tip.textContent = c.getAttribute('data-t');
      tip.hidden = false;
      tip.style.left = '0px';
      var br = bloc.getBoundingClientRect(), cr = c.getBoundingClientRect(), w = tip.offsetWidth;
      tip.style.left = Math.max(0, Math.min(br.width - w, cr.left - br.left + cr.width / 2 - w / 2)) + 'px';
      var top = cr.top - br.top - tip.offsetHeight - 8;
      tip.style.top = (top < 0 ? cr.bottom - br.top + 8 : top) + 'px';
    }
    g.addEventListener('pointermove', mostra);
    g.addEventListener('pointerdown', mostra);
    g.addEventListener('pointerleave', function (ev) { if (ev.pointerType === 'mouse') { amaga(); } });
    // Resseguir les setmanes amb el dit no ha de passar a la fitxa del costat (app.js, «lliscar amb el dit»)
    g.addEventListener('touchstart', function (ev) { ev.stopPropagation(); }, { passive: true });
    // Amb el teclat: esquerra i dreta, d'una setmana a l'altra; amunt i avall, la mateixa setmana d'una altra temporada (30 caselles per fila)
    var cs = [].slice.call(g.querySelectorAll('.lh-c'));
    tip.setAttribute('role', 'status'); g.setAttribute('tabindex', '0');
    g.addEventListener('blur', amaga);
    g.addEventListener('keydown', function (ev) {
      if (ev.altKey || ev.ctrlKey || ev.metaKey) { return; }      // Alt o Cmd + fletxa és del navegador (enrere)
      var p = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 30, ArrowUp: -30 }[ev.key], i = cs.indexOf(sel);
      if (ev.key === 'Escape') { amaga(); return; }
      if (!p) { return; }
      ev.preventDefault();
      if (i < 0) { i = 0; p = cs[0].dataset.t ? 0 : 1; }
      for (i += p; p && cs[i] && !cs[i].dataset.t; i += p) {}
      if (cs[i]) { tria(cs[i]); }
    });
    document.addEventListener('pointerdown', function (ev) { if (!tip.hidden && !g.contains(ev.target)) { amaga(); } }, true);
  });

  // ---------- El perfil de la ruta, resseguit amb el dit o el ratolí ----------
  // Cada punt diu el quilòmetre, l'altitud (al 10 més proper), la neu i si toca terreny de 30° o més, i surt també al mapa.
  // Són les mateixes mostres de 25 m amb què es pinten el perfil i el traçat. En vertical, el dit continua fent baixar la pàgina.
  var alMapa = null;   // el mapa la posa quan és fet: function (i) {}, amb null amaga el punt
  (function () {
    var svg = document.querySelector('svg.rt-perfil[data-eix]');
    if (!svg || !L0 || L0.tipus !== 'ruta' || !L0.noms) { return; }
    var q = svg.getAttribute('data-eix').split(' ').map(Number), cursor = svg.querySelector('.rt-cursor'), caixa = svg.parentNode;
    var ratlla = cursor.querySelector('line'), punt = cursor.querySelector('circle'), fi = L0.pas[L0.pas.length - 1] || 1;
    var loc = { ca: 'ca', es: 'es', en: 'en-GB' }[document.documentElement.lang] || 'ca';
    var tip = document.createElement('div'); tip.className = 'll-tip'; tip.hidden = true; caixa.appendChild(tip);
    svg.style.touchAction = 'pan-y'; svg.style.cursor = 'crosshair';
    function amaga() { tip.hidden = true; cursor.setAttribute('visibility', 'hidden'); if (alMapa) { alMapa(null); } }
    function mostra(ev) {
      var r = svg.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * svg.viewBox.baseVal.width;
      var d = Math.max(0, Math.min(1, (x - q[0]) / (q[1] - q[0]))) * fi;
      tecles = false; posa(Math.min(L0.pas.length - 1, Math.round(d / 25)));
    }
    var ara = 0, tecles = false;   // tecles: obert amb el teclat; amb el dit, el punt es queda encara que es toqui el mapa
    function posa(i) {
      ara = i;
      var r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal;
      var cx = q[0] + (q[1] - q[0]) * L0.pas[i] / fi, cy = q[2] + (q[3] - q[2]) * (1 - (L0.a[i] - q[4]) / Math.max(1, q[5] - q[4]));
      ratlla.setAttribute('x1', cx); ratlla.setAttribute('x2', cx);
      punt.setAttribute('cx', cx); punt.setAttribute('cy', cy);
      cursor.setAttribute('visibility', 'visible');
      var alt = Math.round(L0.a[i] / 10) * 10, km = (L0.pas[i] / 1000).toLocaleString(loc, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
      tip.textContent = 'km\u00a0' + km + ' · ' + String(alt).replace(/(\d)(?=\d{3}$)/, '$1' + (loc === 'en-GB' ? ',' : '.')) + '\u00a0m · ' + L0.noms[L0.e[i]] + (L0.p[i] >= 30 ? ' · ' + L0.noms.dret : '');
      tip.hidden = false; tip.style.left = '0px';
      var c = caixa.getBoundingClientRect(), px = r.left - c.left + cx / vb.width * r.width;
      tip.style.left = Math.max(0, Math.min(c.width - tip.offsetWidth, px - tip.offsetWidth / 2)) + 'px';
      tip.style.top = (r.top - c.top - tip.offsetHeight - 6) + 'px';   // per sobre del perfil: el dit no el tapa
      if (alMapa) { alMapa(i); }
    }
    svg.addEventListener('pointerdown', mostra);
    svg.addEventListener('pointermove', mostra);
    // Amb el teclat: les fletxes avancen 100 m; Re Pàg i Av Pàg, 1 km; Inici i Fi, la sortida i el cim
    tip.setAttribute('role', 'status'); svg.setAttribute('tabindex', '0');
    svg.addEventListener('focus', function () { if (svg.matches(':focus-visible')) { tecles = true; posa(ara); } });
    svg.addEventListener('blur', function () { if (tecles) { tecles = false; amaga(); } });
    svg.addEventListener('keydown', function (ev) {
      if (ev.altKey || ev.ctrlKey || ev.metaKey) { return; }
      var n = L0.pas.length - 1, k = { ArrowRight: ara + 4, ArrowLeft: ara - 4, PageUp: ara + 40, PageDown: ara - 40, Home: 0, End: n }[ev.key];
      if (ev.key === 'Escape') { amaga(); return; }
      if (k == null) { return; }
      ev.preventDefault(); tecles = true; posa(Math.max(0, Math.min(n, k)));
    });
    svg.addEventListener('pointerleave', function (ev) { if (ev.pointerType === 'mouse') { amaga(); } });
    // Amb el dit, el punt es queda (per mirar-lo al mapa) fins que es toca una altra banda; si el gest era baixar per la pàgina, no
    svg.addEventListener('pointercancel', amaga);
    document.addEventListener('pointerdown', function (ev) { if (!tip.hidden && ev.pointerType !== 'mouse' && !svg.contains(ev.target) && !(ev.target.closest && ev.target.closest('#ll-mapa'))) { amaga(); } }, true);
  })();

  // ---------- Mapa ----------
  var el = document.getElementById('ll-mapa');
  if (!L0 || !el || !(window.L || L0.js)) { if (el) { el.classList.remove('espera'); } return; }
  // El mapa es fa quan t'hi acostes: les rajoles de l'ICGC pesen, i al mòbil, amb el mapa més avall que la primera
  // pantalla, feien esperar uns quants segons la foto del cim.
  var fet = false;
  function vesMapa() {
    if (fet) { return; }
    fet = true;
    if (window.L) { fesMapa(); return; }
    var css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'vendor/leaflet/leaflet.css';
    var estil = new Promise(function (ok) { css.onload = css.onerror = ok; });
    document.head.insertBefore(css, document.head.querySelector('link[rel="stylesheet"]'));   // abans d'estil.min.css, que en canvia coses
    Promise.all([carrega(L0.js.mapa), estil]).then(fesMapa).catch(function () { el.classList.remove('espera'); });
  }
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) { if (es.some(function (e) { return e.isIntersecting; })) { io.disconnect(); vesMapa(); } }, { rootMargin: '400px 0px' });
    io.observe(el);
    window.addEventListener('beforeprint', vesMapa);
  } else { vesMapa(); }
  function fesMapa() {
    var ICGC = 'https://geoserveis.icgc.cat/servei/catalunya/mapa-base/wmts/';
    var mapa = L.map(el, { scrollWheelZoom: false, zoomSnap: 0.25, maxZoom: 16 });
    if (window.mapaDosDits) { window.mapaDosDits(mapa); }   // al mòbil, un dit fa scroll de la pàgina (comu.js)
    var fons = (window.fonsNitid || L.tileLayer)(ICGC + 'topografic/MON3857NW/{z}/{x}/{y}.png', { maxZoom: 18, attribution: window.credit('icgc-mapa') }).addTo(mapa);
    if (window.mascaraAmbit) { window.mascaraAmbit(mapa); }   // fora de les zones, vel gris (comu.js)
    var orto = window.opcioOrto ? window.opcioOrto(mapa, fons) : null;   // topogràfic o ortofoto (comu.js)
    // Esquelet: el requadre brilla fins que arriba el fons del mapa (o 8 s)
    function llest() { el.classList.remove('espera'); }
    fons.once('load', llest); setTimeout(llest, 8000);
    function enquadra() {
      if (L0.m) {
        mapa.fitBounds(L0.m, { paddingTopLeft: [30, 22], paddingBottomRight: [30, 34], animate: false });
        // Els botons de dalt no poden tapar ni la sortida ni el cim: si hi cauen, el traçat comença més avall
        var ample = mapa.getSize().x;
        if (L0.m.some(function (q) { var p = mapa.latLngToContainerPoint(q); return p.y < 70 && (p.x < 70 || p.x > ample - 70); })) {
          mapa.fitBounds(L0.m, { paddingTopLeft: [30, 70], paddingBottomRight: [30, 34], animate: false });
        }
      } else if (L0.caixa) { mapa.fitBounds(L0.caixa, { padding: [18, 18], animate: false }); } else { mapa.setView([L0.lat, L0.lon], 13.5, { animate: false }); }
    }
    enquadra();
    // En tancar el mapa gran (comu.js): es queda on el miraves, però si el lloc ja no hi surt, hi torna
    mapa.mgEnquadra = function () {
      if (!mapa._mgObert) { return null; }
      var centre = mapa.getCenter(), zoom = mapa.getZoom();
      return function () {
        mapa.setView(centre, zoom, { animate: false });
        if (!(L0.m || L0.caixa ? mapa.getBounds().intersects(L0.m || L0.caixa) : mapa.getBounds().contains([L0.lat, L0.lon]))) { enquadra(); }
      };
    };
    // Si no arriba, l'avís del mapa ho diu i deixa tornar-ho a provar (comu.js, «neu-falla»): un mapa sense neu semblaria que no n'hi ha
    function posaNeu() { fetch('dades/actual.json').then(function (r) { return r.json(); }).then(function (a) {
      if (!a.mapa) { throw new Error('mapa'); }
      // Si no es veu una part de l'àmbit, es diu en paraules (el mapa no hi pinta res)
      if (window.partNoVista && window.partNoVista(window.vistaZona(a, L0.zona), window.vistaZona(a, L0.zona) === a ? null : L0.zona)) { document.querySelectorAll('.llegenda-neu .ln-falta').forEach(function (i) { i.hidden = false; }); }
      if (a.mapa && a.mapa.capes && window.capaNeu) {
        // De prop, la neu una mica transparent: s'hi han de llegir el relleu i els noms
        var neu = window.capaNeu(window.mapaDeZona(a, L0.zona), { noms: true, opacity: 0.62, className: 'capa-neu', attribution: window.credit('s2') }).addTo(mapa);
        if (window.colorNeuSegonsFons && orto) { window.colorNeuSegonsFons(mapa, neu, [orto]); }
      }
    }).catch(function () { el.dispatchEvent(new CustomEvent('neu-falla', { bubbles: true, detail: posaNeu })); }); }
    posaNeu();
    if (L0.tipus === 'ruta') {
      // Traçat pintat amb la neu de cada mostra de 25 m (la mateixa que el perfil), sobre una vora blanca com al planificador (ruta.js):
      // amb la vora fosca d'abans, els trams amb neu es perdien sobre el blau de la neu. El fil fosc de fora el separa de la neu blanca de l'ortofoto
      L.polyline(L0.m, { color: '#0b1d33', weight: 10, opacity: 0.35, interactive: false }).addTo(mapa);
      L.polyline(L0.m, { color: '#fff', weight: 8, opacity: 1, interactive: false }).addTo(mapa);
      var i = 0;
      while (i < L0.m.length - 1) {
        var k = L0.e[i], j = i;
        while (j < L0.m.length - 1 && L0.e[j] === k) { j++; }
        L.polyline(L0.m.slice(i, j + 1), { color: L0.colors[k], weight: 4.5, opacity: 1, interactive: false }).addTo(mapa);
        i = j;
      }
      L.circleMarker(L0.m[0], { radius: 6, weight: 2, color: '#fff', fillColor: '#16a34a', fillOpacity: 1 }).addTo(mapa);
      L.circleMarker(L0.m[L0.m.length - 1], { radius: 6, weight: 2, color: '#fff', fillColor: '#12345f', fillOpacity: 1 }).addTo(mapa);
      // On es calçarien els esquís: la mateixa icona que al planificador
      if (L0.calca && L0.calca.d > 100) {
        var on = L0.pas.findIndex(function (d) { return d >= L0.calca.d; });
        if (on > 0) { L.marker(L0.m[on], { icon: L.divIcon({ className: 'ruta-calca', html: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="#12345f" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="15.5" cy="4.5" r="1.7"/><path d="M3 16.5l17.5 5M7.5 11.5l3.5-3 3.5 1.5-2 4 3.5 3M11 8.5l-.5-2.5"/><path d="M14.5 10l3 1.5"/></svg>', iconSize: [26, 26] }), interactive: false, keyboard: false }).addTo(mapa); }
      }
      // El punt que es ressegueix al perfil; si queda fora del que es veu, el mapa s'hi acosta
      var segueix = L.circleMarker(L0.m[0], { radius: 8, weight: 3, color: '#0b1d33', fillColor: '#fff', fillOpacity: 1, interactive: false });
      alMapa = function (i) {
        if (i === null) { segueix.remove(); return; }
        segueix.setLatLng(L0.m[i]); if (!mapa.hasLayer(segueix)) { segueix.addTo(mapa); } segueix.bringToFront();
        if (!mapa.getBounds().contains(L0.m[i])) { mapa.panTo(L0.m[i], { animate: false }); }
      };
    } else if (L0.tipus === 'cim' || L0.tipus === 'refugi') {
      // El cim (o el refugi) i el seu radi de 500 m en taronja, com a la fitxa d'A la muntanya (el blau marí no es veia en mode fosc ni sobre la neu)
      L.circle([L0.lat, L0.lon], { radius: 500, color: '#f97316', weight: 2, fill: false, dashArray: '5 5', className: 'll-radi' }).addTo(mapa);
      L.circleMarker([L0.lat, L0.lon], { radius: 7, weight: 2, color: '#fff', fillColor: '#f97316', fillOpacity: 1 }).addTo(mapa);
    } else {
      fetch('dades/pistes/' + L0.id + '.json').then(function (r) { return r.json(); }).then(function (ls) {
        // Vora blanca a sota: el mapa de fons pinta les carreteres d'un vermell semblant
        L.polyline(ls, { color: '#fff', weight: 5, opacity: 0.9, interactive: false }).addTo(mapa);
        L.polyline(ls, { color: '#d9363e', weight: 2, opacity: 0.95, interactive: false }).addTo(mapa);
      }).catch(function () {});
    }
    // Toca qualsevol punt: altitud, pendent, orientació i neu (punt.js), com a la resta de mapes
    if (window.Punt) { window.Punt.activa(mapa); }
  }
})();
