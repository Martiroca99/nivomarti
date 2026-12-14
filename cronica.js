// Crònica setmanal (cronica.html). Els textos ja venen escrits en ca/es/en des de scripts/cronica.py:
//   dades/croniques/index.json        [{data, titol:{ca,es,en}}], la més nova primer
//   dades/croniques/AAAA-MM-DD.json   {data, titol, paragrafs:{ca:[...]}, xifres, serie:[[data, km²]]}
// #AAAA-MM-DD a l'adreça obre una crònica concreta.
(function () {
  'use strict';
  var LANG = (document.documentElement.lang || 'ca').slice(0, 2);
  var LOC = { ca: 'ca-ES', es: 'es-ES', en: 'en-GB' }[LANG] || 'ca-ES';
  var T = {
    ca: { pl: '▶ Reprodueix la setmana', at: '⏸ Atura', torna: '↻ Torna-la a veure', km2: 'km² nevats', terr: 'del terreny per sobre de 1.000 m', des: 'km² des del {0}',
          img: 'Imatge Sentinel-2 · {0}', setm: 'Mapa setmanal · fins al {0}', nova: 'sense imatge nova', dia: 'Dia de la setmana', neu: 'Neu',
          peu: 'Com ha canviat la neu durant la setmana, dia a dia, amb els mapes de Sentinel-2. Els dies sense imatge clara es manté l\'última. El mapa setmanal (de diumenge) mostra l\'última vista clara de cada punt dels 14 dies anteriors; les xifres són sempre les del mapa que es veu.',
          setmana: 'Setmana del {0}', imatge: 'Imatge Sentinel-2', copiat: 'Adreça copiada', error: 'No s\'ha pogut carregar la crònica.', cap: 'Encara no hi ha cap crònica.', peu1: 'Mapa de neu de l\'última imatge clara de Sentinel-2: aquesta setmana el satèl·lit no ha vist el terra prou net per fer-ne un de nou.', rec: 'Destacat d\'avui', com: 'Com es decideix' },
    es: { pl: '▶ Reproduce la semana', at: '⏸ Para', torna: '↻ Vuelve a verla', km2: 'km² nevados', terr: 'del terreno por encima de 1.000 m', des: 'km² desde el {0}',
          img: 'Imagen Sentinel-2 · {0}', setm: 'Mapa semanal · hasta el {0}', nova: 'sin imagen nueva', dia: 'Día de la semana', neu: 'Nieve',
          peu: 'Cómo ha cambiado la nieve durante la semana, día a día, con los mapas de Sentinel-2. Los días sin imagen clara se mantiene la última. El mapa semanal (del domingo) muestra la última vista clara de cada punto de los 14 días anteriores; las cifras son siempre las del mapa que se ve.',
          setmana: 'Semana del {0}', imatge: 'Imagen Sentinel-2', copiat: 'Dirección copiada', error: 'No se ha podido cargar la crónica.', cap: 'Aún no hay ninguna crónica.', peu1: 'Mapa de nieve de la última imagen clara de Sentinel-2: esta semana el satélite no ha visto el suelo lo bastante despejado para hacer uno nuevo.', rec: 'Destacado de hoy', com: 'Cómo se decide' },
    en: { pl: '▶ Play the week', at: '⏸ Pause', torna: '↻ Watch again', km2: 'km² of snow', terr: 'of the ground above 1,000 m', des: 'km² since {0}',
          img: 'Sentinel-2 image · {0}', setm: 'Weekly map · up to {0}', nova: 'no new image', dia: 'Day of the week', neu: 'Snow',
          peu: 'How the snow changed during the week, day by day, with Sentinel-2 maps. On days without a clear image the last one is kept. The weekly map (Sunday) shows the last clear view of each point over the previous 14 days; the figures are always those of the map on screen.',
          setmana: 'Week of {0}', imatge: 'Sentinel-2 image', copiat: 'Address copied', error: 'The weekly report could not be loaded.', cap: 'There are no weekly reports yet.', peu1: 'Snow map from the last clear Sentinel-2 image: this week the satellite did not see the ground clearly enough to make a new one.', rec: 'Today\'s highlight', com: 'How it is decided' }
  };
  var L = T[LANG] || T.ca;
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function data(iso, any) { var p = iso.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).toLocaleDateString(LOC, any ? { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' } : { day: 'numeric', month: 'short', timeZone: 'UTC' }); }
  function nf(x) { return Number(x).toLocaleString(LOC, { maximumFractionDigits: 0 }); }
  function fosc() { var t = document.documentElement.getAttribute('data-tema'); return t ? t === 'fosc' : window.matchMedia('(prefers-color-scheme: dark)').matches; }
  function json(u) { return fetch(u).then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); }); }
  function txt(o) { return (o && (o[LANG] || o.ca)) || ''; }

  var index = [], graf = null;

  function obre(dia, desplaca) {
    json('dades/croniques/' + dia + '.json').then(function (c) {
      $('cr-data').innerHTML = '<span translate="no">' + esc(L.setmana.replace('{0}', data(c.data, true))) + '</span>';
      $('cr-titol').textContent = txt(c.titol);
      $('cr-titol').setAttribute('translate', 'no');
      $('cr-cos').innerHTML = (c.paragrafs[LANG] || c.paragrafs.ca).map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('');
      $('cr-cos').setAttribute('translate', 'no');
      grafic(c);
      film(c);
      records(dia === index[0].data);
      var i = index.findIndex(function (e) { return e.data === dia; });
      $('cr-ant').hidden = i < 0 || i >= index.length - 1;
      $('cr-seg').hidden = i <= 0;
      $('cr-ant').onclick = function () { obre(index[i + 1].data, true); };
      $('cr-pdf').href = 'butlleti.html?dia=' + dia + '&idioma=' + LANG;   // dues pàgines A4 per desar en PDF (butlleti.html)
      $('cr-seg').onclick = function () { obre(index[i - 1].data, true); };
      Array.prototype.forEach.call(document.querySelectorAll('#cr-arxiu a'), function (a) { a.classList.toggle('actiu', a.getAttribute('data-dia') === dia); });
      if (history.replaceState) { history.replaceState(null, '', dia === index[0].data ? location.pathname : '#' + dia); }
      if (desplaca) { $('cronica').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    }).catch(errada);
  }

  // No s'ha pogut baixar: fora l'esquelet del mapa i un avís amb «Torna-ho a provar»
  function errada() {
    $('cr-film').hidden = true; $('cr-data').hidden = true; $('cr-titol').hidden = true; $('cr-pdf').hidden = true;
    var cos = $('cr-cos'); cos.textContent = '';
    if (window.avisError) { window.avisError(cos, L.error); } else { cos.textContent = L.error; }
  }

  // La xifra de canvi del títol («+865 km²», «−119 km²») en una càpsula: blava si la neu guanya, ambre si recula
  function delta(t) {
    return t.replace(/([+\u2212-])\s?(\d[\d.,\u00a0]*\s?km²)/, function (m, sg, x) {
      return '<span class="cr-delta ' + (sg === '+' ? 'puja' : 'baixa') + '">' + sg + x + '</span>';
    });
  }

  // Rècords d'ara (dades/records.json, xarxes/records.py), només a la crònica més nova: són de l'última imatge, no de la setmana.
  // El text ja ve escrit en cada idioma i només porta <b>; es deixa passar només aquesta etiqueta.
  function records(mostra) {
    var el = $('cr-records');
    el.hidden = true;
    if (!mostra) { return; }
    json('dades/records.json').then(function (r) {
      var v = (r && r.records) || [];
      if (!v.length) { return; }
      el.innerHTML = '<b>' + esc(L.rec) + ':</b> ' + v.slice(0, 3).map(function (x) {
        return esc(x.text[LANG] || x.text.ca).replace(/&lt;(\/?)b&gt;/g, '<$1b>');
      }).join(' ') + ' <a href="com-funciona.html#glossari-record">' + esc(L.com) + ' →</a>';
      el.setAttribute('translate', 'no');
      el.hidden = false;
    }).catch(function () {});
  }

  // «Com ha anat la setmana» animat: els mapes de neu de la setmana, dia a dia, amb les xifres al costat.
  // Fotogrames: cada imatge clara (dades/timelapse/imatges.json, scripts/timelapse_ara.py) i els setmanals de
  // diumenge del timelapse (dades/timelapse/index.json). Cada dia es veu l'últim mapa fins aquell dia, i les
  // xifres són sempre les del mapa que es veu (una sola veritat). Sense Earth Engine: només imatges que ja hi són.
  var FILM = { cat: null, pas: 650, t: null, i: 0, dies: [], vist: false, num: null };
  var quiet = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function isoMes(iso, n) { var d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function diaSet(iso) { return new Date(iso + 'T00:00:00Z').toLocaleDateString(LOC, { weekday: 'short', timeZone: 'UTC' }); }
  function cataleg() {
    if (FILM.cat) { return FILM.cat; }
    FILM.cat = Promise.all([json('dades/timelapse/index.json'), json('dades/timelapse/imatges.json').catch(function () { return { imatges: [] }; })]).then(function (r) {
      var ix = r[0], im = (r[1].imatges || []).filter(function (e) { return e.f; }), dies = {};
      var fotos = [];
      Object.keys(ix.temporades || {}).forEach(function (a) {
        (ix.temporades[a] || []).forEach(function (f) { if (f.f && !f.ara && !f.amaga) { fotos.push({ d: f.d, f: f.f, ha: f.neu_ha, s: true }); } });
      });
      im.forEach(function (e) { dies[e.d] = 1; });
      fotos = fotos.filter(function (f) { return !dies[f.d]; }).concat(im.map(function (e) { return { d: e.d, f: e.f, ha: e.neu_ha, s: false }; }));
      fotos.sort(function (a, b) { return a.d < b.d ? -1 : 1; });
      return { fotos: fotos, ratio: (ix.mida || [1000, 573]).join(' / '), fons: ix.fons || 'dades/timelapse/fons.jpg' };
    });
    return FILM.cat;
  }
  function film(c) {
    var fig = $('cr-film');
    aturaFilm();
    cataleg().then(function (cat) {
      var fi = c.data, ini = isoMes(fi, -7);
      var dins = cat.fotos.filter(function (f) { return f.d > ini && f.d <= fi; });
      var abans = cat.fotos.filter(function (f) { return f.d <= ini; }).pop();
      var fotos = (abans ? [abans] : []).concat(dins);
      if (!fotos.length) { fig.hidden = true; return; }
      var x = c.xifres || {}, area = x.km2 && x.pct ? x.km2 / x.pct * 100 : null;   // km² de tot l'àmbit
      var d0 = abans ? ini : fotos[0].d, dies = [];
      for (var d = d0; d <= fi; d = isoMes(d, 1)) {
        var f = null;
        for (var k = 0; k < fotos.length; k++) { if (fotos[k].d <= d) { f = fotos[k]; } }
        dies.push({ d: d, f: f, nova: f && f.d === d });
      }
      FILM.dies = dies; FILM.area = area; FILM.ref = fotos[0];
      var mou = fotos.length > 1;
      fig.innerHTML =
        '<div class="cr-film-marc" style="--ratio:' + cat.ratio + '">' +
          '<img class="cr-film-fons" src="' + esc(cat.fons) + '" alt="" decoding="async">' +
          '<img class="cr-film-capa" alt="" decoding="async"><img class="cr-film-capa" alt="" decoding="async">' +
          '<span class="cr-film-dia" id="cf-dia"></span><span class="cr-film-font" id="cf-font"></span>' +
          '<span class="cr-film-ll"><i></i>' + esc(L.neu) + '</span>' +
        '</div>' +
        '<div class="cr-film-xifres">' +
          '<div><b id="cf-km">–</b><span>' + esc(L.km2) + '</span></div>' +
          (area ? '<div><b id="cf-pct">–</b><span>' + esc(L.terr) + '</span></div>' : '') +
          (mou ? '<div><b id="cf-dif">–</b><span>' + esc(L.des.replace('{0}', data(fotos[0].d))) + '</span></div>' : '') +
        '</div>' +
        (mou ? '<div class="cr-film-control"><button type="button" class="m-comparteix cr-film-play" id="cf-play" aria-pressed="false">' + esc(L.pl) + '</button>' +
          '<div class="cr-film-pista" style="--n:' + (dies.length - 1) + '"><input type="range" id="cf-ll" min="0" max="' + (dies.length - 1) + '" step="1" value="0" aria-label="' + esc(L.dia) + '">' +
          '<ol class="cr-film-eix" aria-hidden="true">' + dies.map(function (e, j) {
            return '<li style="--j:' + j + '" class="' + (e.nova ? 'nova' : '') + '">' + esc(diaSet(e.d)) + '</li>';
          }).join('') + '</ol></div></div>' : '') +
        '<figcaption class="peu">' + esc(mou || !abans ? L.peu : L.peu1) + '</figcaption>';
      fig.hidden = false; fig.classList.remove('espera');
      fotos.forEach(function (f) { var im = new Image(); im.src = f.f; });
      FILM.capes = fig.querySelectorAll('.cr-film-capa'); FILM.capa = 0; FILM.num = null; FILM.fCap = null;
      if (!mou) { pinta(dies.length - 1, true); return; }
      var ll = $('cf-ll');
      ll.addEventListener('input', function () { aturaFilm(); pinta(+ll.value); });
      $('cf-play').addEventListener('click', function () { if (FILM.t) { aturaFilm(); } else { juga(); } });
      // Tocar el mapa també el reprodueix o l'atura (com un vídeo)
      var marc = fig.querySelector('.cr-film-marc');
      marc.addEventListener('click', function () { if (FILM.t) { aturaFilm(); } else { juga(); } });
      marc.style.cursor = 'pointer';
      // Al principi es veu el final (la imatge de la crònica, la del text); si es pot animar, la setmana es
      // reprodueix sola una vegada quan el mapa entra a la pantalla.
      pinta(dies.length - 1, true);
      FILM.vist = false;
      if (!quiet && 'IntersectionObserver' in window) {
        var ob = new IntersectionObserver(function (en) {
          if (en[0].isIntersecting && !FILM.vist) { FILM.vist = true; ob.disconnect(); setTimeout(function () { if (!FILM.t && +ll.value === dies.length - 1) { juga(); } }, 500); }
        }, { threshold: 0.6 });
        ob.observe(fig.querySelector('.cr-film-marc'));
      }
    }).catch(function () { fig.hidden = true; });
  }
  function pinta(i, directe) {
    var e = FILM.dies[i];
    if (!e || !e.f) { return; }
    FILM.i = i;
    var ll = $('cf-ll');
    if (ll) { ll.value = i; ll.style.setProperty('--p', (FILM.dies.length > 1 ? i / (FILM.dies.length - 1) * 100 : 100) + '%'); }
    Array.prototype.forEach.call(document.querySelectorAll('.cr-film-eix li'), function (li, j) { li.classList.toggle('actiu', j === i); });
    $('cf-dia').innerHTML = esc(diaSet(e.d) + ' ' + data(e.d)) + (e.nova ? '' : ' <small>· ' + esc(L.nova) + '</small>');
    $('cf-dia').classList.toggle('vell', !e.nova);
    $('cf-font').textContent = (e.f.s ? L.setm : L.img).replace('{0}', data(e.f.d));
    if (FILM.fCap !== e.f.f) {
      FILM.fCap = e.f.f;
      var nova = FILM.capes[1 - FILM.capa], vella = FILM.capes[FILM.capa], src = e.f.f;
      var posa = function () { if (FILM.fCap !== src) { return; } nova.classList.add('vis'); vella.classList.remove('vis'); FILM.capa = 1 - FILM.capa; };
      nova.onload = posa;
      nova.src = src;
      if (nova.complete && nova.naturalWidth) { nova.onload = null; posa(); }
    }
    var km = e.f.ha != null ? e.f.ha / 100 : null;
    compta(km, directe || quiet);
  }
  function compta(km, directe) {
    if (km == null) { return; }
    var de = FILM.num == null ? km : FILM.num, t0 = null, dur = 420;
    FILM.num = km;
    cancelAnimationFrame(FILM.raf);
    var escriu = function (v) {
      $('cf-km').textContent = nf(v);
      if ($('cf-pct')) { $('cf-pct').textContent = (v / FILM.area * 100).toLocaleString(LOC, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' %'; }
      if ($('cf-dif')) {
        var r = Math.round(v - FILM.ref.ha / 100);
        $('cf-dif').textContent = (r > 0 ? '+' : r < 0 ? '−' : '±') + nf(Math.abs(r));
        $('cf-dif').className = r > 0 ? 'puja' : r < 0 ? 'baixa' : '';
      }
    };
    if (directe || de === km) { escriu(km); return; }
    var pas = function (ts) {
      if (t0 == null) { t0 = ts; }
      var u = Math.min(1, (ts - t0) / dur), k = 1 - Math.pow(1 - u, 3);
      escriu(u < 1 ? de + (km - de) * k : km);
      if (u < 1) { FILM.raf = requestAnimationFrame(pas); }
    };
    FILM.raf = requestAnimationFrame(pas);
  }
  function juga() {
    var b = $('cf-play');
    if (!b) { return; }
    if (FILM.i >= FILM.dies.length - 1) { pinta(0, true); }
    b.textContent = L.at; b.setAttribute('aria-pressed', 'true');
    var seg = function () {
      if (FILM.i >= FILM.dies.length - 1) { aturaFilm(true); return; }
      pinta(FILM.i + 1);
      // Més temps als dies amb imatge nova, perquè es vegi el canvi
      FILM.t = setTimeout(seg, FILM.dies[FILM.i].nova ? FILM.pas * 1.8 : FILM.pas);
    };
    FILM.t = setTimeout(seg, FILM.pas * 1.4);
  }
  function aturaFilm(fi) {
    clearTimeout(FILM.t); FILM.t = null;
    var b = $('cf-play');
    if (b) { b.textContent = fi ? L.torna : L.pl; b.setAttribute('aria-pressed', 'false'); }
  }

  function grafic(c) {
    var s = c.serie || [];
    $('cr-grafic').hidden = s.length < 2;
    if (s.length < 2 || !window.Chart) { return; }
    var f = fosc(), col = f ? '#9aabc2' : '#5b6475', gr = f ? 'rgba(154,171,194,.15)' : 'rgba(91,100,117,.12)', blau = f ? '#5aa2ff' : '#1f6feb';
    var im = c.xifres && c.xifres.imatge;
    // Eix x en dies reals (no categories): entre imatges hi pot haver 3 dies o 2 setmanes, i la corba ho ha de mostrar
    var t0 = Date.parse(s[0][0]), dia = function (d) { return Math.round((Date.parse(d) - t0) / 864e5); };
    var dades = {
      datasets: [{ label: 'km²', data: s.map(function (p) { return { x: dia(p[0]), y: p[1], d: p[0] }; }), borderColor: blau, backgroundColor: blau + '22', fill: true, cubicInterpolationMode: 'monotone',
        pointRadius: s.map(function (p) { return p[0] === im ? 6 : 3; }), pointBackgroundColor: s.map(function (p) { return p[0] === im ? blau : '#fff'; }), pointBorderColor: blau, pointBorderWidth: 2 }] };
    var opts = { maintainAspectRatio: false, animation: false, layout: { padding: { left: 6, right: 10 } }, plugins: { legend: { display: false },
        tooltip: { callbacks: { title: function (it) { return L.imatge + ' · ' + data(it[0].raw.d); }, label: function (x) { return nf(x.raw.y) + ' km²'; } } } },
      scales: { x: { type: 'linear', min: -0.6, max: dia(s[s.length - 1][0]) + 0.6, grid: { color: gr },
                     // Una marca a cada imatge (les que no hi caben se salten)
                     afterBuildTicks: function (ax) { ax.ticks = s.map(function (p) { return { value: dia(p[0]) }; }); },
                     ticks: { color: col, maxRotation: 0, autoSkip: true, autoSkipPadding: 10,
                              callback: function (v) { var p = s.filter(function (q) { return dia(q[0]) === v; })[0]; return p ? data(p[0]) : ''; } } },
                y: { min: 0, title: { display: true, text: 'km²', color: col }, ticks: { color: col, callback: function (v) { return nf(v); } }, grid: { color: gr } } } };
    // Al mòbil el dit no ha d'encertar el punt: n'hi ha prou de tocar a prop (la data més propera)
    if (window.matchMedia('(max-width: 700px)').matches) { opts.interaction = { mode: 'index', intersect: false }; }
    if (graf) { graf.data = dades; graf.options = opts; graf.update(); return; }
    graf = new Chart($('cr-graf'), { type: 'line', data: dades, options: opts });
  }

  json('dades/croniques/index.json').then(function (ix) {
    index = ix;
    if (!ix.length) { $('cr-film').hidden = true; $('cr-data').textContent = L.cap; $('cr-arxiu').innerHTML = ''; return; }
    $('cr-arxiu').innerHTML = ix.map(function (e) {
      return '<li><a href="#' + e.data + '" data-dia="' + e.data + '"><span class="cr-arxiu-data">' + esc(data(e.data, true)) + '</span> ' + delta(esc(txt(e.titol))) + '</a></li>';
    }).join('');
    $('cr-arxiu').setAttribute('translate', 'no');
    Array.prototype.forEach.call(document.querySelectorAll('#cr-arxiu a'), function (a) {
      a.addEventListener('click', function (ev) { ev.preventDefault(); obre(a.getAttribute('data-dia'), true); });
    });
    var h = location.hash.slice(1);
    obre(ix.some(function (e) { return e.data === h; }) ? h : ix[0].data, false);
  }).catch(function () { errada(); $('cr-arxiu').innerHTML = ''; });

  $('cr-copia').addEventListener('click', function () {
    var u = new URL('cronica.xml', document.baseURI).href, b = this;
    (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(function () {
      var t = b.textContent; b.textContent = L.copiat; setTimeout(function () { b.textContent = t; }, 1800);
    }).catch(function () { window.prompt('RSS', u); });
  });
})();

// Avisa'm al mòbil (ntfy): un tema per idioma i la llista dels últims avisos (dades/avisos.json)
(function () {
  'use strict';
  var LANG = (document.documentElement.lang || 'ca').slice(0, 2);
  if (['ca', 'es', 'en'].indexOf(LANG) < 0) { LANG = 'ca'; }
  var LOC = { ca: 'ca-ES', es: 'es-ES', en: 'en-GB' }[LANG];
  var M = { ca: { cap: 'Encara no s\'ha enviat cap avís.', copiat: 'Copiat' }, es: { cap: 'Aún no se ha enviado ningún aviso.', copiat: 'Copiado' }, en: { cap: 'No alerts have been sent yet.', copiat: 'Copied' } }[LANG];
  var llista = document.getElementById('av-darrers');
  if (!llista) { return; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function posaTema(base) {
    var tema = base + '-' + LANG;
    Array.prototype.forEach.call(document.querySelectorAll('.av-tema'), function (el) { el.textContent = tema; });
    return tema;
  }
  var tema = posaTema('neu-en-xifres');
  document.getElementById('av-copia').addEventListener('click', function () {
    var b = this, t = b.textContent;
    (navigator.clipboard ? navigator.clipboard.writeText(tema) : Promise.reject()).then(function () {
      b.textContent = M.copiat; setTimeout(function () { b.textContent = t; }, 1800);
    }).catch(function () {});
  });
  fetch('dades/avisos.json').then(function (r) { return r.json(); }).then(function (d) {
    if (d.tema) { tema = posaTema(d.tema); natiu(d.tema + '-' + LANG); } else { natiu(tema); }
    var v = d.darrers || [];
    llista.innerHTML = v.length ? v.map(function (a) {
      var dia = new Date(a.data).toLocaleDateString(LOC, { day: 'numeric', month: 'long', year: 'numeric' });
      var t = (a.titol && (a.titol[LANG] || a.titol.ca)) || '';
      var u = (a.click && (a.click[LANG] || a.click.ca)) || '#';
      return '<li><a href="' + esc(u) + '"><span class="cr-arxiu-data">' + esc(dia) + '</span> ' + esc(t) + '</a></li>';
    }).join('') : '<li class="carregant">' + M.cap + '</li>';
    llista.setAttribute('translate', 'no');
  }).catch(function () { llista.innerHTML = '<li class="carregant">' + M.cap + '</li>'; natiu(tema); });

  // Avisos natius (Web Push): el navegador es subscriu al mateix tema de ntfy, sense app ni servidor propi.
  // ntfy.sh guarda la subscripció i envia cada avís al servei de notificacions del mòbil (Google, Apple, Mozilla).
  var NTFY = 'https://ntfy.sh';
  var T = {
    ca: { activa: '🔔 Activa els avisos en aquest aparell', desactiva: 'Desactiva-ls', fet: '✓ Avisos activats en aquest aparell.', fent: 'Activant…',
      no: 'Aquest navegador no pot rebre avisos. Fes servir l\'app ntfy (a sota).', ios: 'A l\'iPhone primer afegeix el web a la pantalla d\'inici («Instal·la l\'app», al peu) i obre\'l des d\'allà.',
      bloc: 'Has blocat les notificacions d\'aquest web. Activa-les a la configuració del navegador i torna-ho a provar.', error: 'No s\'ha pogut activar. Torna-ho a provar d\'aquí a una estona.', baixa: 'Avisos desactivats en aquest aparell.' },
    es: { activa: '🔔 Activa los avisos en este dispositivo', desactiva: 'Desactívalos', fet: '✓ Avisos activados en este dispositivo.', fent: 'Activando…',
      no: 'Este navegador no puede recibir avisos. Usa la app ntfy (abajo).', ios: 'En el iPhone, primero añade la web a la pantalla de inicio («Instala la app», al pie) y ábrela desde allí.',
      bloc: 'Has bloqueado las notificaciones de esta web. Actívalas en la configuración del navegador y vuelve a probar.', error: 'No se ha podido activar. Vuelve a probar dentro de un rato.', baixa: 'Avisos desactivados en este dispositivo.' },
    en: { activa: '🔔 Turn on alerts on this device', desactiva: 'Turn them off', fet: '✓ Alerts are on for this device.', fent: 'Turning on…',
      no: 'This browser can\'t receive alerts. Use the ntfy app (below).', ios: 'On iPhone, first add the site to your Home Screen («Install the app», at the bottom) and open it from there.',
      bloc: 'You have blocked notifications for this site. Allow them in your browser settings and try again.', error: 'Couldn\'t turn them on. Please try again later.', baixa: 'Alerts are off for this device.' }
  }[LANG];
  var fetNatiu = false;
  // Fa servir avisos-web.js: el mateix permís i la mateixa subscripció que els avisos del teu racó (raco.js)
  function natiu(temaNatiu) {
    if (fetNatiu) { return; }
    fetNatiu = true;
    var boto = document.getElementById('av-activa'), estat = document.getElementById('av-estat'), AW = window.AvisosWeb;
    if (!boto || !AW) { return; }
    boto.setAttribute('translate', 'no'); estat.setAttribute('translate', 'no');
    function diu(t) { estat.textContent = t || ''; }
    if (!AW.pot) { diu(AW.ios && !AW.dins ? T.ios : T.no); return; }
    // Els temes generals (un per idioma): en activar-ne un es treu el d'un altre idioma
    function general(t) { return /^neu-en-xifres-(ca|es|en)$/.test(t) || t === temaNatiu; }
    function mostra(on) {
      boto.hidden = false;
      boto.disabled = false;
      boto.textContent = on ? T.desactiva : T.activa;
      boto.dataset.on = on ? '1' : '';
      diu(on ? T.fet : '');
    }
    AW.estat().then(function (e) {
      mostra(e.on && e.temes.indexOf(temaNatiu) >= 0);
      AW.renova();
    }).catch(function () { diu(T.no); });
    boto.addEventListener('click', function () {
      boto.disabled = true;
      if (boto.dataset.on) {
        AW.canvia([], general).then(function () { mostra(false); diu(T.baixa); }).catch(function () { mostra(true); });
        return;
      }
      diu(T.fent);
      AW.canvia([temaNatiu], general).then(function () {
        mostra(true);
        if (window.goatcounter && window.goatcounter.count) { window.goatcounter.count({ path: 'avisos-natius', event: true }); }
      }).catch(function (e) {
        mostra(false);
        diu(e && e.message === 'bloc' ? T.bloc : (AW.ios && !AW.dins ? T.ios : T.error));
      });
    });
  }
})();
