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
          img: 'Imatge Sentinel-2 · {0}', nova: 'sense imatge nova', dia: 'Dia de la setmana', neu: 'Neu',
          peu: 'Com ha canviat la neu durant la setmana, dia a dia, amb els mapes de Sentinel-2. Els dies sense imatge clara es manté l\'última. Les xifres són sempre les del mapa que es veu.',
          setmana: 'Setmana del {0}', imatge: 'Imatge Sentinel-2', copiat: 'Adreça copiada', error: 'No s\'ha pogut carregar la crònica.', cap: 'Encara no hi ha cap crònica.', peu1: 'Mapa de neu de l\'última imatge clara de Sentinel-2: aquesta setmana el satèl·lit no ha vist el terra prou net per fer-ne un de nou.', rec: 'Destacat', com: 'Com es decideix' },
    es: { pl: '▶ Reproduce la semana', at: '⏸ Para', torna: '↻ Vuelve a verla', km2: 'km² nevados', terr: 'del terreno por encima de 1.000 m', des: 'km² desde el {0}',
          img: 'Imagen Sentinel-2 · {0}', nova: 'sin imagen nueva', dia: 'Día de la semana', neu: 'Nieve',
          peu: 'Cómo ha cambiado la nieve durante la semana, día a día, con los mapas de Sentinel-2. En los días sin imagen clara se mantiene la última. Las cifras son siempre las del mapa que se ve.',
          setmana: 'Semana del {0}', imatge: 'Imagen Sentinel-2', copiat: 'Dirección copiada', error: 'No se ha podido cargar la crónica.', cap: 'Aún no hay ninguna crónica.', peu1: 'Mapa de nieve de la última imagen clara de Sentinel-2: esta semana el satélite no ha visto el suelo lo bastante despejado para hacer uno nuevo.', rec: 'Destacado', com: 'Cómo se decide' },
    en: { pl: '▶ Play the week', at: '⏸ Pause', torna: '↻ Watch again', km2: 'km² of snow', terr: 'of the ground above 1,000 m', des: 'km² since {0}',
          img: 'Sentinel-2 image · {0}', nova: 'no new image', dia: 'Day of the week', neu: 'Snow',
          peu: 'How the snow changed during the week, day by day, with Sentinel-2 maps. On days without a clear image the last one is kept. The figures are always those of the map on screen.',
          setmana: 'Week of {0}', imatge: 'Sentinel-2 image', copiat: 'Address copied', error: 'The weekly report could not be loaded.', cap: 'There are no weekly reports yet.', peu1: 'Snow map from the last clear Sentinel-2 image: this week the satellite did not see the ground clearly enough to make a new one.', rec: 'Highlight', com: 'How it is decided' }
  };
  var L = T[LANG] || T.ca;
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function data(iso, any) { var p = iso.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).toLocaleDateString(LOC, any ? { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' } : { day: 'numeric', month: 'short', timeZone: 'UTC' }); }
  // Un formatador per idioma i decimals, desat a la mateixa funció (crear-ne un per xifra era lent al mòbil; mateix text)
  function nf(x) { var k = LOC, f = (nf.c || (nf.c = {}))[k] || (nf.c[k] = new Intl.NumberFormat(LOC, { maximumFractionDigits: 0 })); return f.format(Number(x)); }
  function fosc() { var t = document.documentElement.getAttribute('data-tema'); return t ? t === 'fosc' : window.matchMedia('(prefers-color-scheme: dark)').matches; }
  function json(u) { return fetch(u).then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); }); }
  function txt(o) { return (o && (o[LANG] || o.ca)) || ''; }

  var index = [], graf = null, torn = 0;

  function obre(dia, desplaca, llest) {
    var meu = ++torn;      // si mentrestant se n'ha triat una altra, aquesta ja no es pinta
    json('dades/croniques/' + dia + '.json').then(function (c) {
      if (meu !== torn) { return; }
      ['cr-data', 'cr-titol', 'cr-pdf'].forEach(function (id) { $(id).hidden = false; });   // errada() els amaga
      $('cr-data').innerHTML = '<span translate="no">' + esc(L.setmana.replace('{0}', data(c.data, true))) + '</span>';
      $('cr-titol').textContent = txt(c.titol);
      $('cr-titol').setAttribute('translate', 'no');
      // Nota de correcció (scripts/cronica.py, CORRECCIONS): fora del text plegable, perquè al mòbil es vegi sencera
      $('cr-correccio').textContent = txt(c.correccio); $('cr-correccio').hidden = !c.correccio;
      $('cr-cos').innerHTML = (c.paragrafs[LANG] || c.paragrafs.ca).map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('');
      $('cr-cos').setAttribute('translate', 'no');
      grafic(c);
      film(c);
      records(dia === index[0].data);
      botoStories(c);
      var i = index.findIndex(function (e) { return e.data === dia; });
      $('cr-ant').hidden = i < 0 || i >= index.length - 1;
      $('cr-seg').hidden = i <= 0;
      $('cr-ant').onclick = function () { obre(index[i + 1].data, true); };
      $('cr-pdf').href = 'butlleti.html?dia=' + dia + '&idioma=' + LANG;   // dues pàgines A4 per desar en PDF (butlleti.html)
      $('cr-seg').onclick = function () { obre(index[i - 1].data, true); };
      Array.prototype.forEach.call(document.querySelectorAll('#cr-arxiu a'), function (a) { a.classList.toggle('actiu', a.getAttribute('data-dia') === dia); });
      if (history.replaceState) { history.replaceState(null, '', dia === index[0].data ? location.pathname : '#' + dia); }
      if (desplaca) { $('cronica').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
      if (llest) { llest(c); }
    }).catch(function () { if (meu === torn) { errada(); } });
  }

  // No s'ha pogut baixar: fora l'esquelet del mapa i un avís amb «Torna-ho a provar»
  function errada() {
    $('cr-film').hidden = true; $('cr-records').hidden = true; $('cr-data').hidden = true; $('cr-titol').hidden = true; $('cr-pdf').hidden = true; $('cr-correccio').hidden = true;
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
    // A la primera càrrega l'espai ja és reservat (.reserva, gairebé sempre hi ha rècords): així la pel·lícula de sota no salta
    var amaga = function () { el.hidden = true; el.classList.remove('reserva'); };
    if (!el.classList.contains('reserva')) { el.hidden = true; }
    if (!mostra) { amaga(); return; }
    json('dades/records.json').then(function (r) {
      var v = (r && r.records) || [];
      if (!v.length) { amaga(); return; }
      el.innerHTML = '<b>' + esc(L.rec) + ':</b> ' + v.slice(0, 3).map(function (x) {
        return esc(x.text[LANG] || x.text.ca).replace(/&lt;(\/?)b&gt;/g, '<$1b>');
      }).join(' ') + ' <a href="com-funciona.html#glossari-record">' + esc(L.com) + ' →</a>';
      el.setAttribute('translate', 'no');
      el.classList.remove('reserva'); el.hidden = false;
    }).catch(amaga);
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
        (ix.temporades[a] || []).forEach(function (f) { if (f.f && !f.ara && !f.amaga) { fotos.push({ d: f.d, f: f.hd || f.f, ha: f.neu_ha, s: true }); } });
      });
      im.forEach(function (e) { dies[e.d] = 1; });
      fotos = fotos.filter(function (f) { return !dies[f.d]; }).concat(im.map(function (e) { return { d: e.d, f: e.f, ha: e.neu_ha, s: false }; }));
      fotos.sort(function (a, b) { return a.d < b.d ? -1 : 1; });
      // Fons de relleu: el de 3.000 px només quan la pantalla en pot mostrar més de 1.600 (ordinador retina)
      var ample = Math.min(window.innerWidth || 800, 800) * (window.devicePixelRatio || 1);
      var fons = ample > 1600 && ix.fons_hd ? ix.fons_hd : (ix.fons || 'dades/timelapse/fons.jpg');
      return { fotos: fotos, ratio: (ix.mida || [1000, 573]).join(' / '), fons: fons };
    });
    return FILM.cat;
  }
  function film(c) {
    var fig = $('cr-film');
    aturaFilm();
    cataleg().then(function (cat) {
      var fi = c.data, ini = isoMes(fi, -7);
      // Només els mapes d'imatges soles d'aquesta temporada: el mapa setmanal barreja 14 dies i donaria una xifra
      // diferent de la del text (que és sempre la d'una imatge clara). Si no hi ha el de la imatge del text, no surt.
      var t0 = (fi.slice(5) >= '10-01' ? +fi.slice(0, 4) : fi.slice(0, 4) - 1) + '-10-01';
      var llista = cat.fotos.filter(function (f) { return !f.s && f.d >= t0 && f.d <= fi; });
      if (!llista.length || llista[llista.length - 1].d !== (c.xifres || {}).imatge) { fig.hidden = true; return; }
      var dins = llista.filter(function (f) { return f.d > ini && f.d <= fi; });
      var abans = llista.filter(function (f) { return f.d <= ini; }).pop();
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
          if (en.some(function (x) { return x.isIntersecting; }) && !FILM.vist) { FILM.vist = true; ob.disconnect(); setTimeout(function () { if (!FILM.t && +ll.value === dies.length - 1) { juga(); } }, 500); }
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
    $('cf-font').textContent = L.img.replace('{0}', data(e.f.d));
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

  // ===== La crònica en stories (només al mòbil, com l'app) =====
  // Un botó sota el títol obre la crònica a pantalla completa, una història per paràgraf: toca a la dreta per
  // avançar, a l'esquerra per tornar, mantén premut per aturar, llisca avall per tancar. Els textos són els
  // mateixos de la crònica (scripts/cronica.py) i les xifres grans surten de c.xifres, les mateixes que cita el
  // text (una sola veritat). El mapa és el de la imatge de la crònica. Sense dades noves ni Earth Engine.
  var ST = {
    ca: { obre: 'Mira-la en stories', tanca: 'Tanca', km2: 'km² nevats', terr: 'del terreny per sobre de 1.000 m', hab: 'de l\'habitual per aquestes dates',
          zones: 'Terreny nevat per zones', cota: 'Cota de neu', cims: 'Els cims', aigua: 'Aigua a la neu', temp: 'La superfície nevada aquesta temporada (Sentinel-2)',
          sencera: 'Llegeix-la sencera', ant: '← Setmana anterior', toca: 'Toca per continuar', normal: 'normal', img: 'Imatge Sentinel-2 · {0}', story: 'Història {0} de {1}',
          ZN: ['Aran', 'Ribagorçana', 'Pallaresa', 'Perafita', 'Cadí-Moixeró', 'Ter-Freser', 'Prepirineu'] },
    es: { obre: 'Mírala en stories', tanca: 'Cerrar', km2: 'km² nevados', terr: 'del terreno por encima de 1.000 m', hab: 'de lo habitual para estas fechas',
          zones: 'Terreno nevado por zonas', cota: 'Cota de nieve', cims: 'Las cimas', aigua: 'Agua en la nieve', temp: 'La superficie nevada esta temporada (Sentinel-2)',
          sencera: 'Léela entera', ant: '← Semana anterior', toca: 'Toca para continuar', normal: 'normal', img: 'Imagen Sentinel-2 · {0}', story: 'Historia {0} de {1}',
          ZN: ['Arán', 'Ribagorçana', 'Pallaresa', 'Perafita', 'Cadí-Moixeró', 'Ter-Freser', 'Prepirineo'] },
    en: { obre: 'View as stories', tanca: 'Close', km2: 'km² of snow', terr: 'of the ground above 1,000 m', hab: 'of normal for the date',
          zones: 'Snow-covered ground by zone', cota: 'Snow line', cims: 'The peaks', aigua: 'Water in the snow', temp: 'Snow-covered area this season (Sentinel-2)',
          sencera: 'Read it in full', ant: '← Previous week', toca: 'Tap to continue', normal: 'normal', img: 'Sentinel-2 image · {0}', story: 'Story {0} of {1}',
          ZN: ['Aran', 'Ribagorçana', 'Pallaresa', 'Perafita', 'Cadí-Moixeró', 'Ter-Freser', 'Pre-Pyrenees'] }
  }[LANG] || null;
  var ZKEY = ['Aran - Franja Nord de la Pallaresa', 'Ribagorçana - Vall Fosca', 'Pallaresa', 'Perafita - Puigpedrós', 'Vessant Nord del Cadí - Moixeró', 'Ter - Freser', 'Prepirineu'];
  var mqApp = window.matchMedia('(max-width: 700px), (pointer: coarse) and (max-height: 500px)');
  var ACT = null, STO = null;
  // Com scripts/cronica.py pct_txt (round de Python: arrodoniment a parell), perquè la barra digui el mateix que el text
  function rpy(x) { var f = Math.floor(x), d = x - f; return d > 0.5 || (d === 0.5 && f % 2) ? f + 1 : f; }
  function pctTxt(x) { return x >= 10 ? String(rpy(x)) : (Math.round(x * 10) / 10).toFixed(1).replace('.', LANG === 'en' ? '.' : ','); }
  var SVG = {
    cota: '<svg viewBox="0 0 120 64" aria-hidden="true"><path d="M4 60 L38 18 L52 32 L72 8 L116 60 Z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M28 30 H96" stroke="currentColor" stroke-width="2" stroke-dasharray="5 4" opacity=".7"/><path d="M38 18 L31 27 L45 27 Z M72 8 L63 21 L80 21 Z" fill="currentColor" opacity=".85"/></svg>',
    cims: '<svg viewBox="0 0 120 64" aria-hidden="true"><path d="M8 60 L48 12 L66 34 L78 22 L112 60 Z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M48 12 L38 24 L58 24 Z M78 22 L71 30 L85 30 Z" fill="currentColor" opacity=".85"/><path d="M48 12 V2 M44 5 H52" stroke="currentColor" stroke-width="2"/></svg>',
    aigua: '<svg viewBox="0 0 120 64" aria-hidden="true"><path d="M60 4 C60 4 38 30 38 42 A22 22 0 0 0 82 42 C82 30 60 4 60 4 Z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M50 44 A10 10 0 0 0 60 54" fill="none" stroke="currentColor" stroke-width="2" opacity=".7"/></svg>',
    tanca: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6 L18 18 M18 6 L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M10 8.5 L15.5 12 L10 15.5 Z" fill="currentColor"/></svg>'
  };
  function estilStories() {
    if ($('cr-st-css')) { return; }
    var s = document.createElement('style'); s.id = 'cr-st-css';
    s.textContent =
      '.cr-st-obre{display:inline-flex;align-items:center;gap:8px;margin:-.3rem 0 1rem}.cr-st-obre svg{width:20px;height:20px}' +
      '.cr-st{position:fixed;inset:0;z-index:3000;background:#06101f;color:#f2f6fb;display:flex;flex-direction:column;touch-action:none;-webkit-user-select:none;user-select:none;' +
        'padding:calc(env(safe-area-inset-top) + 8px) 0 env(safe-area-inset-bottom);transition:transform .25s ease,opacity .25s ease;overscroll-behavior:contain}' +
      '.cr-st.surt{opacity:0;transform:translateY(40px)}' +
      '.cr-st-barres{display:flex;gap:4px;padding:0 10px}.cr-st-barres i{flex:1;height:3px;border-radius:2px;background:rgba(255,255,255,.3);overflow:hidden}' +
      '.cr-st-barres i b{display:block;height:100%;width:0;background:#fff}.cr-st-barres i.fet b{width:100%}' +
      '.cr-st-barres i.ara b{animation:cr-st-ple var(--dur,8s) linear forwards}.cr-st.pausa .cr-st-barres i.ara b{animation-play-state:paused}' +
      '@keyframes cr-st-ple{to{width:100%}}' +
      '.cr-st-cap{display:flex;align-items:center;gap:10px;padding:10px 6px 4px 16px;font-size:.8rem;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:#b9c6d8}' +
      '.cr-st-cap span{flex:1}.cr-st-x{width:44px;height:44px;display:grid;place-items:center;border:0;background:none;color:#fff;border-radius:50%}.cr-st-x svg{width:24px;height:24px}' +
      '.cr-st-sl{flex:1;min-height:0;display:flex;flex-direction:column;padding:8px 20px 18px;overflow:hidden}' +
      '.cr-st-sl.entra{animation:cr-st-entra .32s ease}@keyframes cr-st-entra{from{opacity:0;transform:translateX(18px)}}' +
      '.cr-st-et,.cr-st-tit{text-align:left;-webkit-hyphens:manual;hyphens:manual}.cr-st-et{margin:0 0 .5rem;font-size:.8rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#8fc0ff}' +
      '.cr-st-tit{margin:.3rem 0 .8rem;font-size:1.75rem;line-height:1.2;font-weight:800;color:#fff}.cr-st-tit::after{display:none}' +
      '.cr-st-text{margin:0;font-size:1.12rem;line-height:1.55;text-align:justify;-webkit-hyphens:auto;hyphens:auto;color:#e7eef7}' +
      '.cr-st-vis{margin:4px 0 18px;flex:0 0 auto}.cr-st-vis svg{display:block;width:120px;height:64px;color:#8fc0ff}' +
      '.cr-st-gran{font-size:3.4rem;font-weight:800;line-height:1;font-variant-numeric:tabular-nums;color:#fff}.cr-st-gran small{font-size:1.1rem;font-weight:600;margin-left:6px;color:#b9c6d8}' +
      '.cr-st-sub{margin-top:6px;font-size:.95rem;color:#b9c6d8}' +
      '.cr-st .cr-delta{font-size:.8em;vertical-align:.1em}' +
      '.cr-st-mapa{position:relative;aspect-ratio:var(--ratio,1000 / 573);margin:0 -20px 18px;background:#5b6372;flex:0 0 auto}' +
      '.cr-st-mapa img{position:absolute;inset:0;width:100%;height:100%;object-fit:fill}' +
      '.cr-st-sl.mig>:first-child{margin-top:auto}.cr-st-sl.mig>:last-child{margin-bottom:auto}.cr-st-sl.mig .cr-st-toca{margin-top:2rem}' +
      '.cr-st-mapa span{position:absolute;left:12px;bottom:10px;padding:3px 11px;border-radius:999px;background:rgba(11,20,36,.72);font-size:.78rem}' +
      '.cr-st-zb{display:grid;grid-template-columns:auto 1fr auto;gap:7px 10px;align-items:center;font-size:.92rem}' +
      '.cr-st-zb i{height:10px;border-radius:5px;background:rgba(255,255,255,.12);overflow:hidden}.cr-st-zb i b{display:block;height:100%;background:#5aa2ff;border-radius:5px}' +
      '.cr-st-zb em{font-style:normal;font-variant-numeric:tabular-nums;font-weight:700;text-align:right}' +
      '.cr-st-hb{position:relative;height:12px;margin:14px 0 4px;border-radius:6px;background:rgba(255,255,255,.14)}.cr-st-hb b{position:absolute;left:0;top:0;bottom:0;border-radius:6px;background:#5aa2ff}' +
      '.cr-st-hb i{position:absolute;top:-5px;bottom:-5px;left:50%;width:2px;background:#fff}.cr-st-hb+small{display:flex;justify-content:space-between;font-size:.75rem;color:#b9c6d8}' +
      '.cr-st-beta{display:inline-block;margin-left:8px;padding:1px 8px;border-radius:999px;border:1px solid #f6c453;color:#f6c453;font-size:.7rem;vertical-align:middle}' +
      '.cr-st-corba{width:100%;height:auto;margin:6px 0 16px}' +
      '.cr-st-bots{display:flex;flex-wrap:wrap;gap:10px;margin-top:auto}.cr-st-bots button{flex:1 1 auto;min-height:46px;padding:10px 16px;border-radius:999px;border:1px solid rgba(255,255,255,.35);background:rgba(255,255,255,.08);color:#fff;font:inherit;font-weight:600}' +
      '.cr-st-bots button.pri{background:#5aa2ff;border-color:#5aa2ff;color:#06101f}' +
      '.cr-st-toca{margin-top:auto;text-align:center;font-size:.8rem;color:#8a98ad}' +
      '@media (max-height:500px){.cr-st-mapa{height:42vh;align-self:center;margin:0 0 8px}.cr-st-tit{font-size:1.3rem;margin:.1rem 0 .3rem}.cr-st-sl.mig .cr-st-toca{margin-top:.2rem}.cr-st-et{margin-bottom:.2rem}}' +
      '@media (prefers-reduced-motion:reduce){.cr-st,.cr-st-sl.entra{animation:none;transition:none}}';
    document.head.appendChild(s);
  }
  function botoStories(c) {
    ACT = c;
    if (!ST || !mqApp.matches) { return; }
    estilStories();
    var b = $('cr-st-obre');
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.id = 'cr-st-obre'; b.className = 'm-comparteix cr-st-obre';
      b.innerHTML = SVG.play + '<span>' + esc(ST.obre) + '</span>';
      b.addEventListener('click', function () { obreStories(ACT, true); });
      var r = $('cr-records'); r.parentNode.insertBefore(b, r);
    }
  }
  function frameDe(dia) {
    return cataleg().then(function (cat) {
      var f = cat.fotos.filter(function (x) { return x.d === dia && !x.s; })[0] || cat.fotos.filter(function (x) { return x.d === dia; })[0];
      return f ? { fons: cat.fons, f: f, ratio: cat.ratio } : null;
    }).catch(function () { return null; });
  }
  function corba(s, im) {
    if (!s || s.length < 2) { return ''; }
    var t0 = Date.parse(s[0][0]), t1 = Date.parse(s[s.length - 1][0]) || t0 + 1, mx = Math.max.apply(null, s.map(function (p) { return p[1]; })) || 1;
    var W = 320, H = 190, x = function (d) { return 6 + (Date.parse(d) - t0) / (t1 - t0 || 1) * (W - 12); }, y = function (v) { return H - 8 - v / mx * (H - 24); };
    var pts = s.map(function (p) { return x(p[0]).toFixed(1) + ',' + y(p[1]).toFixed(1); });
    var cur = s.filter(function (p) { return p[0] === im; })[0];
    return '<svg class="cr-st-corba" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true">' +
      '<path d="M' + pts[0].split(',')[0] + ',' + (H - 8) + ' L' + pts.join(' L') + ' L' + pts[pts.length - 1].split(',')[0] + ',' + (H - 8) + ' Z" fill="rgba(90,162,255,.22)"/>' +
      '<polyline points="' + pts.join(' ') + '" fill="none" stroke="#5aa2ff" stroke-width="2.5" stroke-linejoin="round"/>' +
      (cur ? '<circle cx="' + x(cur[0]).toFixed(1) + '" cy="' + y(cur[1]).toFixed(1) + '" r="6" fill="#fff" stroke="#5aa2ff" stroke-width="3"/>' +
        '<text x="' + (x(cur[0]) > W / 2 ? x(cur[0]) - 12 : x(cur[0]) + 12).toFixed(1) + '" y="' + Math.max(16, y(cur[1]) - 14).toFixed(1) + '" fill="#fff" font-size="15" font-weight="700" text-anchor="' + (x(cur[0]) > W / 2 ? 'end' : 'start') + '">' + esc(nf(cur[1])) + ' km²</text>' : '') +
      '<text x="6" y="' + (H) + '" fill="#8a98ad" font-size="11">' + esc(data(s[0][0])) + '</text><text x="' + (W - 6) + '" y="' + H + '" fill="#8a98ad" font-size="11" text-anchor="end">' + esc(data(s[s.length - 1][0])) + '</text></svg>';
  }
  function histories(c, fr) {
    var x = c.xifres || {}, ps = c.paragrafs[LANG] || c.paragrafs.ca, tp = c.tipus || [], v = [];
    var titol = txt(c.titol), tdel = /([+\u2212-])\s?\d[\d.,\u00a0]*\s?km²/.test(titol);
    var mapa = fr ? '<div class="cr-st-mapa" style="--ratio:' + esc(fr.ratio) + '"><img class="cr-st-f" src="' + esc(fr.fons) + '" alt=""><img src="' + esc(fr.f.f) + '" alt=""><span>' + esc(ST.img.replace('{0}', data(fr.f.d, true))) + '</span></div>' : '';
    v.push({ dur: 6500, html: mapa + '<p class="cr-st-et">' + esc(L.setmana.replace('{0}', data(c.data, true))) + '</p><h2 class="cr-st-tit">' + delta(esc(titol)) + '</h2><p class="cr-st-toca">' + esc(ST.toca) + '</p>' });
    ps.forEach(function (p, i) {
      var t = tp[i], vis = '', et = '';
      if (t === 'setmana' && x.km2 != null) {
        vis = '<div class="cr-st-gran">' + esc(nf(x.km2)) + '<small>' + esc(ST.km2) + '</small></div>' +
          (x.pct != null ? '<div class="cr-st-sub">' + esc(pctTxt(x.pct)) + '\u00a0% ' + esc(ST.terr) + '</div>' : '');
        if (tdel && x.dif_km2 != null) { vis += '<div class="cr-st-sub">' + delta((x.dif_km2 > 0 ? '+' : '\u2212') + nf(Math.abs(x.dif_km2)) + '\u00a0km²') + '</div>'; }
      } else if (t === 'zones' && x.zones) {
        et = ST.zones;
        var zs = ZKEY.map(function (k, j) { return x.zones[k] && x.zones[k].pct != null ? { n: ST.ZN[j], p: x.zones[k].pct } : null; }).filter(Boolean).sort(function (a, b) { return b.p - a.p; });
        vis = '<div class="cr-st-zb">' + zs.map(function (z) { return '<span>' + esc(z.n) + '</span><i><b style="width:' + Math.min(100, z.p).toFixed(1) + '%"></b></i><em>' + esc(pctTxt(z.p)) + '\u00a0%</em>'; }).join('') + '</div>';
      } else if (t === 'habitual' && x.habitual && x.habitual.pct != null) {
        var h = x.habitual.pct;
        var pT = window.posicioText && x.habitual.lloc ? window.posicioText({ lloc: x.habitual.lloc, de: x.habitual.de }) : null, hT = esc(String(h)) + '\u00a0%';
        vis = (pT ? '<div class="cr-st-gran">' + esc(pT.curt) + '</div><div class="cr-st-sub">' + esc(pT.que) + '</div><div class="cr-st-sub">' + hT + ' ' + esc(ST.hab) + '</div>'
          : '<div class="cr-st-gran">' + hT + '</div><div class="cr-st-sub">' + esc(ST.hab) + '</div>') +
          '<div class="cr-st-hb"><b style="width:' + Math.min(100, h / 2).toFixed(1) + '%"></b><i></i></div><small><span>0\u00a0%</span><span>100\u00a0% · ' + esc(ST.normal) + '</span><span>200\u00a0%</span></small>';
      } else if (t === 'cota') { et = ST.cota; vis = SVG.cota; }
      else if (t === 'cims') { et = ST.cims; vis = SVG.cims; }
      else if (t === 'aigua') { et = ST.aigua; vis = SVG.aigua; }
      v.push({ dur: Math.min(16000, 5000 + p.length * 40), html: (et ? '<p class="cr-st-et">' + esc(et) + (t === 'aigua' ? '<span class="cr-st-beta">BETA</span>' : '') + '</p>' : '') +
        (vis ? '<div class="cr-st-vis">' + vis + '</div>' : '') + '<p class="cr-st-text">' + esc(p) + '</p>' });
    });
    var i = index.findIndex(function (e) { return e.data === c.data; }), ant = i >= 0 && i < index.length - 1 ? index[i + 1].data : null;
    v.push({ dur: 0, fi: true, ant: ant, html: '<p class="cr-st-et">' + esc(ST.temp) + '</p>' + corba(c.serie, x.imatge) +
      '<div class="cr-st-bots"><button type="button" class="pri" data-acc="llegeix">' + esc(ST.sencera) + '</button>' +
      (ant ? '<button type="button" data-acc="ant">' + esc(ST.ant) + '</button>' : '') + '</div>' });
    return v;
  }
  function obreStories(c, nou) {
    if (STO) { tancaStories(true); }
    frameDe((c.xifres || {}).imatge).then(function (fr) {
      var sl = histories(c, fr), el = document.createElement('div');
      el.className = 'cr-st'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('translate', 'no');
      el.setAttribute('aria-label', txt(c.titol));
      el.innerHTML = '<div class="cr-st-barres">' + sl.map(function () { return '<i><b></b></i>'; }).join('') + '</div>' +
        '<div class="cr-st-cap"><span>' + esc(L.setmana.replace('{0}', data(c.data, true))) + '</span><button type="button" class="cr-st-x" aria-label="' + esc(ST.tanca) + '">' + SVG.tanca + '</button></div>' +
        '<div class="cr-st-sl" aria-live="polite"></div>';
      document.body.appendChild(el);
      STO = { el: el, sl: sl, i: -1, c: c, focus: document.activeElement, url: location.href };
      document.documentElement.style.overflow = 'hidden';
      if (nou) { try { history.pushState({ crst: 1 }, ''); STO.hist = true; } catch (e) {} }
      else if (history.state && history.state.crst) { STO.hist = true; }
      var bars = el.querySelectorAll('.cr-st-barres i');
      Array.prototype.forEach.call(bars, function (b) { b.querySelector('b').addEventListener('animationend', function () { if (STO && STO.el === el) { mou(1); } }); });
      el.querySelector('.cr-st-x').addEventListener('click', function (e) { e.stopPropagation(); surt(); });
      gestos(el);
      mostra(0);
      el.querySelector('.cr-st-x').focus({ preventScroll: true });
    });
  }
  function mostra(i) {
    var s = STO; if (!s) { return; }
    i = Math.max(0, Math.min(s.sl.length - 1, i)); s.i = i;
    var h = s.sl[i], cont = s.el.querySelector('.cr-st-sl');
    cont.innerHTML = h.html; cont.classList.toggle('mig', !h.fi); cont.classList.remove('entra'); void cont.offsetWidth; cont.classList.add('entra');
    // Paràgrafs llargs en pantalles petites: la lletra s'encongeix una mica fins que hi cap (no hi ha scroll a les stories)
    var tx = cont.querySelector('.cr-st-text'), mida = 1.12;
    while (tx && cont.scrollHeight > cont.clientHeight + 1 && mida > 0.86) { mida -= 0.04; tx.style.fontSize = mida.toFixed(2) + 'rem'; }
    cont.setAttribute('aria-label', ST.story.replace('{0}', i + 1).replace('{1}', s.sl.length));
    Array.prototype.forEach.call(s.el.querySelectorAll('.cr-st-barres i'), function (b, j) {
      b.className = j < i ? 'fet' : j === i ? (h.dur ? 'ara' : 'fet') : '';
      if (j === i && h.dur) { b.style.setProperty('--dur', h.dur + 'ms'); var bb = b.querySelector('b'); bb.style.animation = 'none'; void bb.offsetWidth; bb.style.animation = ''; }
    });
    s.el.classList.remove('pausa');
    Array.prototype.forEach.call(cont.querySelectorAll('[data-acc]'), function (b) {
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        if (b.getAttribute('data-acc') === 'llegeix') { surt(function () { $('cr-cos').scrollIntoView({ behavior: 'smooth', block: 'start' }); }); }
        else { var ant = h.ant, hi = STO.hist; tancaStories(true); obre(ant, false, function (c2) { if (hi) { try { history.replaceState({ crst: 1 }, '', location.href); } catch (er) {} } obreStories(c2, false); }); }
      });
    });
  }
  function mou(d) {
    if (!STO) { return; }
    if (STO.i + d >= STO.sl.length) { surt(); return; }
    if (navigator.vibrate && d) { try { navigator.vibrate(6); } catch (e) {} }
    mostra(STO.i + d);
  }
  // Tancar: si hem afegit una entrada a l'historial, enrere (el popstate la tanca); si no, directe
  function surt(despres) {
    if (!STO) { return; }
    STO.despres = despres;
    if (STO.hist && history.state && history.state.crst) { history.back(); } else { tancaStories(); }
  }
  function tancaStories(directe) {
    var s = STO; if (!s) { return; }
    STO = null;
    document.documentElement.style.overflow = '';
    var fi = function () { s.el.remove(); if (s.despres) { s.despres(); } else if (s.focus && s.focus.focus) { s.focus.focus({ preventScroll: true }); } };
    if (directe || quiet) { fi(); } else { s.el.classList.add('surt'); setTimeout(fi, 260); }
  }
  window.addEventListener('popstate', function () { if (STO) { var u = STO.url; tancaStories(); if (u && u !== location.href) { try { history.replaceState(history.state, '', u); } catch (e) {} } } });
  document.addEventListener('keydown', function (e) {
    if (!STO) { return; }
    if (e.key === 'Escape') { e.preventDefault(); surt(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); mou(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); mou(-1); }
  });
  function gestos(el) {
    var x0, y0, t0, llarg, prem = null;
    el.addEventListener('pointerdown', function (e) {
      if (e.target.closest('button')) { return; }
      x0 = e.clientX; y0 = e.clientY; t0 = Date.now(); llarg = false;
      prem = setTimeout(function () { llarg = true; el.classList.add('pausa'); }, 220);
    });
    el.addEventListener('pointermove', function (e) {
      if (x0 == null) { return; }
      var dy = e.clientY - y0;
      if (dy > 0 && Math.abs(dy) > Math.abs(e.clientX - x0)) { el.style.transform = 'translateY(' + dy * 0.6 + 'px)'; el.style.opacity = String(Math.max(0.4, 1 - dy / 600)); }
    });
    var fi = function (e) {
      if (x0 == null) { return; }
      clearTimeout(prem);
      var dx = e.clientX - x0, dy = e.clientY - y0, w = window.innerWidth;
      x0 = null; el.style.transform = ''; el.style.opacity = '';
      if (e.type === 'pointercancel') { el.classList.remove('pausa'); return; }
      if (dy > 90 && dy > Math.abs(dx)) { surt(); return; }
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) { mou(dx < 0 ? 1 : -1); return; }
      if (llarg || Date.now() - t0 > 500) { el.classList.remove('pausa'); return; }
      if (Math.abs(dx) < 12 && Math.abs(dy) < 12) { mou(e.clientX < w * 0.3 ? -1 : 1); }
    };
    el.addEventListener('pointerup', fi);
    el.addEventListener('pointercancel', fi);
    el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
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
      datasets: [{ label: 'Superfície nevada (km²)', data: s.map(function (p) { return { x: dia(p[0]), y: p[1], d: p[0] }; }), borderColor: blau, backgroundColor: blau + '22', fill: true, cubicInterpolationMode: 'monotone',
        pointRadius: s.map(function (p) { return p[0] === im ? 6 : 3; }), pointBackgroundColor: s.map(function (p) { return p[0] === im ? blau : '#fff'; }), pointBorderColor: blau, pointBorderWidth: 2 }] };
    var opts = { maintainAspectRatio: false, animation: false, layout: { padding: { left: 6, right: 16 } }, plugins: { legend: { display: false },
        tooltip: { callbacks: { title: function (it) { return L.imatge + ' · ' + data(it[0].raw.d); }, label: function (x) { return nf(x.raw.y) + ' km²'; } } } },
      scales: { x: { type: 'linear', min: -0.6, max: dia(s[s.length - 1][0]) + 0.6, grid: { color: gr },
                     // Una marca a cada imatge (les que no hi caben se salten)
                     // Les imatges no estan espaiades igual (3 dies o 2 setmanes): el salt automàtic de Chart.js les trepitjava
                     // («20 nov. 27 nov.30 nov.»). Es deixen només les que estan prou lluny de la següent, començant per la darrera.
                     afterBuildTicks: function (ax) {
                       var v = s.map(function (p) { return dia(p[0]); }), rang = (ax.max - ax.min) || 1, ample = (ax.chart && ax.chart.width) || 300;
                       var gap = rang * 80 / Math.max(120, ample - 60), fets = [], ult = Infinity;
                       for (var i = v.length - 1; i >= 0; i--) { if (ult - v[i] >= gap) { fets.unshift({ value: v[i] }); ult = v[i]; } }
                       ax.ticks = fets;
                     },
                     ticks: { color: col, maxRotation: 0, autoSkip: false,
                              callback: function (v) { var p = s.filter(function (q) { return dia(q[0]) === v; })[0]; return p ? data(p[0]).replace(/^(\d+) (de |d[’'])/, '$1 ') : ''; } } },   // «7 nov.», com als altres gràfics
                y: { min: 0, title: { display: true, text: 'km²', color: col }, ticks: { color: col, callback: function (v) { return nf(v); } }, grid: { color: gr } } } };
    // Al mòbil el dit no ha d'encertar el punt: n'hi ha prou de tocar a prop (la data més propera)
    if (window.matchMedia('(max-width: 700px)').matches) { opts.interaction = { mode: 'index', intersect: false }; }
    if (graf) { graf.destroy(); }      // de nou, perquè s'hi torni a aplicar l'ajust del mòbil (grafics.js)
    graf = new Chart($('cr-graf'), { type: 'line', data: dades, options: opts });
  }

  document.addEventListener('canvitema', function () { if (ACT) { grafic(ACT); } });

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

// Avisa'm al mòbil: un tema per idioma i la llista dels últims avisos (dades/avisos.json)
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
      var x = (a.text && (a.text[LANG] || a.text.ca)) || '';
      return '<li><a href="' + esc(u) + '"><span class="cr-arxiu-data">' + esc(dia) + '</span> ' + esc(t) + (x ? '<span class="av-text">' + esc(x) + '</span>' : '') + '</a></li>';
    }).join('') : '<li class="carregant">' + M.cap + '</li>';
    llista.setAttribute('translate', 'no');
  }).catch(function () { llista.innerHTML = '<li class="carregant">' + M.cap + '</li>'; natiu(tema); });

  // Avisos natius (Web Push), sense instal·lar cap app: avisos-web.js
  // Dos interruptors (els avisos generals i els del teu racó) i un avís de prova de cap a cap.
  var T = {
    ca: { fet: '✓ Avisos activats en aquest aparell.', fent: 'Activant…', baixa: 'Avisos desactivats en aquest aparell.',
      no: 'Aquest navegador no pot rebre avisos. Fes servir l\'app ntfy (a sota).',
      iosVell: 'Aquest iPhone té una versió d\'iOS anterior a la 16.4, que encara no permet avisos web. Fes servir l\'app ntfy (a sota) o actualitza l\'iPhone.',
      bloc: 'Has blocat les notificacions d\'aquest web. Per tornar-les a permetre: {0}',
      blocAndroid: 'toca el cadenat o la icona ⓘ de la barra d\'adreces › Permisos › Notificacions › Permet.',
      blocAndroidApp: 'mantén premuda la icona de l\'app › Informació de l\'aplicació › Notificacions › Permet.',
      blocIos: 'Configuració › Notificacions › La neu en xifres › Permet notificacions.',
      blocPc: 'fes clic a la icona del cadenat de la barra d\'adreces › Notificacions › Permet.',
      error: 'No s\'ha pogut activar. Torna-ho a provar d\'aquí a una estona.',
      racoNo: 'Encara no en tens. Desa\'n un amb l\'estrella ☆ d\'<a href="muntanya.html">A la muntanya</a> o de la fitxa d\'una zona.',
      racoSi: '{0} · neu nova vista per Sentinel-2 a {1}', racoFora: '{0} · fora de les zones amb avisos',
      prova: 'Envia\'m un avís de prova', provant: 'Enviant un avís de prova… (pot trigar uns segons)',
      provaT: 'Avís de prova', provaM: 'Si veus aquest missatge, els avisos de La neu en xifres funcionen en aquest aparell.',
      provaOk: '✓ Ha arribat: els avisos funcionen en aquest aparell.',
      provaTemps: 'No ha arribat en 45 segons. Mira que les notificacions no estiguin silenciades (mode No molestar o estalvi de bateria) i torna-ho a provar.',
      provaXarxa: 'No s\'ha pogut enviar la prova: el servei d\'avisos no accepta enviaments des del web. Pot ser que els avisos sí que arribin.',
      provaServ: 'No s\'ha pogut enviar la prova. Torna-ho a provar d\'aquí a una estona.' },
    es: { fet: '✓ Avisos activados en este dispositivo.', fent: 'Activando…', baixa: 'Avisos desactivados en este dispositivo.',
      no: 'Este navegador no puede recibir avisos. Usa la app ntfy (abajo).',
      iosVell: 'Este iPhone tiene una versión de iOS anterior a la 16.4, que aún no permite avisos web. Usa la app ntfy (abajo) o actualiza el iPhone.',
      bloc: 'Has bloqueado las notificaciones de esta web. Para volver a permitirlas: {0}',
      blocAndroid: 'toca el candado o el icono ⓘ de la barra de direcciones › Permisos › Notificaciones › Permitir.',
      blocAndroidApp: 'mantén pulsado el icono de la app › Información de la aplicación › Notificaciones › Permitir.',
      blocIos: 'Ajustes › Notificaciones › La nieve en cifras › Permitir notificaciones.',
      blocPc: 'haz clic en el icono del candado de la barra de direcciones › Notificaciones › Permitir.',
      error: 'No se ha podido activar. Vuelve a probar dentro de un rato.',
      racoNo: 'Aún no tienes ninguno. Guarda uno con la estrella ☆ de <a href="es/muntanya.html">En la montaña</a> o de la ficha de una zona.',
      racoSi: '{0} · nieve nueva vista por Sentinel-2 en {1}', racoFora: '{0} · fuera de las zonas con avisos',
      prova: 'Envíame un aviso de prueba', provant: 'Enviando un aviso de prueba… (puede tardar unos segundos)',
      provaT: 'Aviso de prueba', provaM: 'Si ves este mensaje, los avisos de La nieve en cifras funcionan en este dispositivo.',
      provaOk: '✓ Ha llegado: los avisos funcionan en este dispositivo.',
      provaTemps: 'No ha llegado en 45 segundos. Mira que las notificaciones no estén silenciadas (modo No molestar o ahorro de batería) y vuelve a probar.',
      provaXarxa: 'No se ha podido enviar la prueba: el servicio de avisos no acepta envíos desde la web. Puede que los avisos sí lleguen.',
      provaServ: 'No se ha podido enviar la prueba. Vuelve a probar dentro de un rato.' },
    en: { fet: '✓ Alerts are on for this device.', fent: 'Turning on…', baixa: 'Alerts are off for this device.',
      no: 'This browser can\'t receive alerts. Use the ntfy app (below).',
      iosVell: 'This iPhone runs an iOS version older than 16.4, which doesn\'t support web alerts yet. Use the ntfy app (below) or update the iPhone.',
      bloc: 'You have blocked notifications for this site. To allow them again: {0}',
      blocAndroid: 'tap the padlock or ⓘ icon in the address bar › Permissions › Notifications › Allow.',
      blocAndroidApp: 'long-press the app icon › App info › Notifications › Allow.',
      blocIos: 'Settings › Notifications › Snow in Numbers › Allow Notifications.',
      blocPc: 'click the padlock icon in the address bar › Notifications › Allow.',
      error: 'Couldn\'t turn them on. Please try again later.',
      racoNo: 'You don\'t have one yet. Save one with the ☆ star in <a href="en/muntanya.html">In the mountains</a> or on a zone card.',
      racoSi: '{0} · new snow seen by Sentinel-2 in {1}', racoFora: '{0} · outside the zones with alerts',
      prova: 'Send me a test alert', provant: 'Sending a test alert… (it may take a few seconds)',
      provaT: 'Test alert', provaM: 'If you can see this, Snow in Numbers alerts work on this device.',
      provaOk: '✓ It arrived: alerts work on this device.',
      provaTemps: 'It didn\'t arrive within 45 seconds. Check that notifications aren\'t muted (Do Not Disturb or battery saver) and try again.',
      provaXarxa: 'Couldn\'t send the test: the alert service doesn\'t accept messages from the website. Alerts themselves may still arrive.',
      provaServ: 'Couldn\'t send the test. Please try again later.' }
  }[LANG];
  function fw(t) { var a = arguments; return t.replace(/\{(\d)\}/g, function (m, k) { return a[Number(k) + 1]; }); }
  var fetNatiu = false;
  // Fa servir avisos-web.js: el mateix permís i la mateixa subscripció que la campaneta del racó (raco.js)
  function natiu(temaNatiu) {
    if (fetNatiu) { return; }
    fetNatiu = true;
    var AW = window.AvisosWeb, panell = document.getElementById('av-panell'), ios = document.getElementById('av-ios');
    var gen = document.getElementById('av-general'), rac = document.getElementById('av-raco'), racD = document.getElementById('av-raco-d');
    var bProva = document.getElementById('av-prova'), estat = document.getElementById('av-estat'), plecNtfy = document.getElementById('av-ntfy');
    if (!panell || !AW) { return; }
    [panell, estat, racD].forEach(function (el) { el.setAttribute('translate', 'no'); });
    function diu(t, html) { if (html) { estat.innerHTML = t; } else { estat.textContent = t || ''; } }
    // iPhone fora de l'app instal·lada: els passos per instal·lar-la (els avisos web només hi funcionen allà)
    if (AW.ios && AW.iosV && AW.iosV < 16.04) { panell.hidden = false; panell.classList.add('av-off'); diu(T.iosVell); if (plecNtfy) { plecNtfy.open = true; } return; }
    if (AW.ios && !AW.dins) {
      ios.hidden = false;
      var bi = document.getElementById('av-instal');
      bi.addEventListener('click', function () { var b = document.querySelector('.boto-app'); if (b) { b.click(); } });
      return;
    }
    panell.hidden = false;
    if (!AW.pot) { panell.classList.add('av-off'); diu(T.no); if (plecNtfy) { plecNtfy.open = true; } return; }
    bProva.textContent = T.prova;
    var racoTema = null;
    function esGeneral(t) { return /^neu-en-xifres-(ca|es|en)$/.test(t) || t === temaNatiu; }
    function pinta(b, on) { b.setAttribute('aria-checked', on ? 'true' : 'false'); }
    function bloc() {
      return fw(T.bloc, AW.ios ? T.blocIos : AW.android ? (AW.dins ? T.blocAndroidApp : T.blocAndroid) : T.blocPc);
    }
    function refresca(missatge) {
      return AW.estat().then(function (e) {
        // En qualsevol idioma: si es van activar en un altre, l'aparell els continua rebent i d'aquí s'han de poder apagar.
        // Sense racó desat però amb un tema de racó encara subscrit, l'interruptor també ha de servir per treure'l.
        var arrel = racoTema && racoTema.replace(/-(ca|es|en)$/, '');
        var g = e.on && e.temes.some(esGeneral), r = e.on && e.temes.some(function (t) { return AW.esTemaRaco(t) && (!arrel || t.replace(/-(ca|es|en)$/, '') === arrel); });
        pinta(gen, g); pinta(rac, r);
        gen.disabled = false; rac.disabled = !racoTema && !r;
        // La prova només pot funcionar amb el servidor propi: ntfy.sh no accepta enviaments des del web
        bProva.hidden = true;
        AW.servidor().then(function (s) { bProva.hidden = !(s.propi && (g || r)); });
        panell.classList.toggle('av-actiu', g || r);
        if (missatge !== undefined) { diu(missatge); } else if (e.permis === 'denied') { diu(bloc()); } else { diu(g || r ? T.fet : ''); }
        return e;
      });
    }
    AW.raco().then(function (r) {
      racoTema = r && r.tema;
      racD.innerHTML = !r ? T.racoNo : '';
      if (r) {
        var d = r.tema ? fw(T.racoSi, r.nom, r.frase).replace(/ a el /g, ' al ') : fw(T.racoFora, r.nom);
        racD.textContent = r.zona && r.tema && (r.nom === r.zona || r.nom === r.frase) ? d.slice(d.indexOf(' · ') + 3).replace(/^./, function (c) { return c.toUpperCase(); }) : d;
      }
      return refresca();
    }).then(function () { AW.renova(); }).catch(function () { diu(T.no); });
    function commuta(b, tema, treure) {
      var on = b.getAttribute('aria-checked') === 'true';
      if (b.disabled || (!tema && !on)) { return; }
      gen.disabled = rac.disabled = true;
      if (!on) { diu(T.fent); }
      AW.canvia(on ? [] : [tema], treure).then(function () {
        return refresca(on ? undefined : T.fet).then(function (e) { if (on && !(e.on && e.temes.length)) { diu(T.baixa); } });
      }).then(function () {
        if (!on && window.goatcounter && window.goatcounter.count) { window.goatcounter.count({ path: b === rac ? 'avisos-raco' : 'avisos-natius', event: true }); }
      }).catch(function (er) {
        refresca(er && er.message === 'bloc' ? bloc() : T.error);
      });
    }
    gen.addEventListener('click', function () { commuta(gen, temaNatiu, esGeneral); });
    rac.addEventListener('click', function () { commuta(rac, racoTema, AW.esTemaRaco); });
    bProva.addEventListener('click', function () {
      bProva.disabled = true;
      diu(T.provant);
      AW.prova(T.provaT, T.provaM).then(function () { diu(T.provaOk); }, function (er) {
        var m = er && er.message;
        diu(m === 'temps' ? T.provaTemps : m === 'xarxa' ? T.provaXarxa : m === 'servidor' ? T.provaServ : m === 'bloc' ? bloc() : T.error);
      }).then(function () { bProva.disabled = false; });
    });
  }
})();

// «Les grans nevades des del 2000»: catàleg de nevades i fusions ràpides (dades/episodis.json, scripts/episodis.py).
// MODIS com a context des del 2000; Sentinel-2 com a confirmació a 20 m des del 2017. Es carrega tard, quan el bloc
// és a prop de la pantalla. Els textos són en ca/es/en aquí mateix (com la resta de la crònica) i van amb translate="no".
(function () {
  'use strict';
  var sec = document.getElementById('grans-nevades');
  if (!sec) { return; }
  var LANG = (document.documentElement.lang || 'ca').slice(0, 2);
  var LOC = { ca: 'ca-ES', es: 'es-ES', en: 'en-GB' }[LANG] || 'ca-ES';
  var ZN = ['Aran - Franja Nord de la Pallaresa', 'Ribagorçana - Vall Fosca', 'Pallaresa', 'Prepirineu', 'Perafita - Puigpedrós', 'Vessant Nord del Cadí - Moixeró', 'Ter - Freser'];   // d'oest a est
  var ZC = {
    ca: ['Aran', 'Ribagorçana', 'Pallaresa', 'Prepirineu', 'Perafita', 'Cadí-Moixeró', 'Ter-Freser'],
    es: ['Arán', 'Ribagorçana', 'Pallaresa', 'Prepirineo', 'Perafita', 'Cadí-Moixeró', 'Ter-Freser'],
    en: ['Aran', 'Ribagorçana', 'Pallaresa', 'Pre-Pyrenees', 'Perafita', 'Cadí-Moixeró', 'Ter-Freser']
  };
  var MES = {
    ca: ['oct.', 'nov.', 'des.', 'gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.'],
    es: ['oct.', 'nov.', 'dic.', 'ene.', 'feb.', 'mar.', 'abr.', 'may.', 'jun.', 'jul.'],
    en: ['Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul']
  };
  var T = {
    ca: { atlantica: 'Atlàntica', mediterrania: 'Mediterrània', general: 'General', local: 'Local', fusio: 'Fusió ràpida',
      atlantica_l: 'atlàntica: ha entrat per l\'oest (Aran i Ribagorçana)', mediterrania_l: 'mediterrània: ha entrat per l\'est (Ter-Freser i Perafita)',
      general_l: 'general: ha nevat a gairebé tot el Pirineu', local_l: 'local: només unes quantes zones',
      nevada: 'Nevada', fus: 'Fusió ràpida', guany: '+{0} km² de terreny nevat (de {1} a {2} km²)', perdua: '−{0} km² de neu (de {1} a {2} km²)',
      rang1n: 'La nevada més gran des del 2000', rangn: 'La {0} nevada més gran des del 2000', rang1f: 'La fusió ràpida més gran des del 2000', rangf: 'La {0} fusió ràpida més gran des del 2000',
      de: 'de {0}', temp: '{0} de la temporada {1}', temp1: 'la més gran de la temporada {0}', entrada: 'Entrada {0}.', zones: 'Zones on ha canviat més que el soroll: {0}.',
      zb: '% de cada zona que ha quedat blanc, d\'oest a est', zbf: '% de cada zona que s\'ha quedat sense neu, d\'oest a est',
      era: 'Neu caiguda segons ERA5-Land: {0} mm d\'aigua de mitjana a tota l\'àrea', fusmm: 'Fusió segons ERA5-Land: {0} mm d\'aigua', iso: 'isoterma de 0 °C (XEMA) cap als {0} m', isomax: 'isoterma de 0 °C (XEMA) fins als {0} m',
      obs: 'MODIS: dia clar del {0} comparat amb el del {1}.', s2si: 'Confirmada per Sentinel-2 a 20 m: {0} km² entre el {1} i el {2}.', s2no: 'Sentinel-2 no ho confirma ({0} km² entre el {1} i el {2}): pot ser soroll de MODIS o neu que s\'ha fos de seguida.',
      s2na: 'Sense imatges Sentinel-2 clares prou a prop per comprovar-ho.', s2pre: 'Abans del 2017 no hi ha Sentinel-2: només MODIS.', tanca: 'Tanca la fitxa',
      tit: 'Des del 2000, MODIS ha vist {0} grans nevades i {1} fusions ràpides al Pirineu català. La més gran: {2}, +{3} km². {4}', ultima: 'L\'última: {0} ({1}).',
      error: 'No s\'ha pogut carregar el catàleg de nevades.', tots: 'Tot el Pirineu català', tipus: 'Tipus d\'episodi', curs: '{0} (en curs)',
      val: 'Validació amb les estacions de neu de la XEMA (≥ {0} m, {1}–{2}): el {3} % de les {4} nevades del catàleg van deixar ≥ {5} cm de neu nova en alguna estació de les zones afectades; en 3 dies qualssevol sense episodi, això passa el {6} % de les vegades. A l\'inrevés, el catàleg recull el {7} % de les nevades de ≥ {8} cm de les estacions: les que cauen sobre neu vella no fan créixer la superfície nevada i no hi surten. Per això és BETA.',
      regpeu: 'En conjunt, des del 2000: {0} % dels km² guanyats amb nevades atlàntiques, {1} % mediterrànies, {2} % generals i {3} % locals. MODIS, context.',
      graf: 'Per temporada i data: {0} grans nevades i {1} fusions ràpides (MODIS, km²). Les més grans: {2}.', y: 'Temporada', pct: '% dels km² guanyats' },
    es: { atlantica: 'Atlántica', mediterrania: 'Mediterránea', general: 'General', local: 'Local', fusio: 'Fusión rápida',
      atlantica_l: 'atlántica: ha entrado por el oeste (Arán y Ribagorçana)', mediterrania_l: 'mediterránea: ha entrado por el este (Ter-Freser y Perafita)',
      general_l: 'general: ha nevado en casi todo el Pirineo', local_l: 'local: solo en algunas zonas',
      nevada: 'Nevada', fus: 'Fusión rápida', guany: '+{0} km² de terreno nevado (de {1} a {2} km²)', perdua: '−{0} km² de nieve (de {1} a {2} km²)',
      rang1n: 'La mayor nevada desde 2000', rangn: 'La {0} mayor nevada desde 2000', rang1f: 'La mayor fusión rápida desde 2000', rangf: 'La {0} mayor fusión rápida desde 2000',
      de: 'de {0}', temp: '{0} de la temporada {1}', temp1: 'la mayor de la temporada {0}', entrada: 'Entrada {0}.', zones: 'Zonas donde ha cambiado más que el ruido: {0}.',
      zb: '% de cada zona que ha quedado blanco, de oeste a este', zbf: '% de cada zona que se ha quedado sin nieve, de oeste a este',
      era: 'Nieve caída según ERA5-Land: {0} mm de agua de media en toda el área', fusmm: 'Fusión según ERA5-Land: {0} mm de agua', iso: 'isoterma de 0 °C (XEMA) hacia los {0} m', isomax: 'isoterma de 0 °C (XEMA) hasta los {0} m',
      obs: 'MODIS: día despejado del {0} comparado con el del {1}.', s2si: 'Confirmada por Sentinel-2 a 20 m: {0} km² entre el {1} y el {2}.', s2no: 'Sentinel-2 no lo confirma ({0} km² entre el {1} y el {2}): puede ser ruido de MODIS o nieve que se ha fundido enseguida.',
      s2na: 'Sin imágenes Sentinel-2 despejadas lo bastante cerca para comprobarlo.', s2pre: 'Antes de 2017 no hay Sentinel-2: solo MODIS.', tanca: 'Cierra la ficha',
      tit: 'Desde 2000, MODIS ha visto {0} grandes nevadas y {1} fusiones rápidas en el Pirineo catalán. La mayor: {2}, +{3} km². {4}', ultima: 'La última: {0} ({1}).',
      error: 'No se ha podido cargar el catálogo de nevadas.', tots: 'Todo el Pirineo catalán', tipus: 'Tipo de episodio', curs: '{0} (en curso)',
      val: 'Validación con las estaciones de nieve de la XEMA (≥ {0} m, {1}–{2}): el {3} % de las {4} nevadas del catálogo dejaron ≥ {5} cm de nieve nueva en alguna estación de las zonas afectadas; en 3 días cualesquiera sin episodio, eso ocurre el {6} % de las veces. Al revés, el catálogo recoge el {7} % de las nevadas de ≥ {8} cm de las estaciones: las que caen sobre nieve vieja no hacen crecer la superficie nevada y no salen. Por eso es BETA.',
      regpeu: 'En conjunto, desde 2000: {0} % de los km² ganados con nevadas atlánticas, {1} % mediterráneas, {2} % generales y {3} % locales. MODIS, contexto.',
      graf: 'Por temporada y fecha: {0} grandes nevadas y {1} fusiones rápidas (MODIS, km²). Las mayores: {2}.', y: 'Temporada', pct: '% de los km² ganados' },
    en: { atlantica: 'Atlantic', mediterrania: 'Mediterranean', general: 'Widespread', local: 'Local', fusio: 'Rapid melt',
      atlantica_l: 'Atlantic: it came in from the west (Aran and Ribagorçana)', mediterrania_l: 'Mediterranean: it came in from the east (Ter-Freser and Perafita)',
      general_l: 'widespread: snow across almost all the Pyrenees', local_l: 'local: only a few zones',
      nevada: 'Snowfall', fus: 'Rapid melt', guany: '+{0} km² of snow-covered ground (from {1} to {2} km²)', perdua: '−{0} km² of snow (from {1} to {2} km²)',
      rang1n: 'The largest snowfall since 2000', rangn: 'The {0} largest snowfall since 2000', rang1f: 'The largest rapid melt since 2000', rangf: 'The {0} largest rapid melt since 2000',
      de: 'of {0}', temp: '{0} of the {1} season', temp1: 'the largest of the {0} season', entrada: 'Pattern: {0}.', zones: 'Zones that changed more than the noise: {0}.',
      zb: '% of each zone that turned white, west to east', zbf: '% of each zone that lost its snow, west to east',
      era: 'Snowfall according to ERA5-Land: {0} mm of water on average over the whole area', fusmm: 'Melt according to ERA5-Land: {0} mm of water', iso: '0 °C level (XEMA) around {0} m', isomax: '0 °C level (XEMA) up to {0} m',
      obs: 'MODIS: clear day of {0} compared with {1}.', s2si: 'Confirmed by Sentinel-2 at 20 m: {0} km² between {1} and {2}.', s2no: 'Sentinel-2 does not confirm it ({0} km² between {1} and {2}): it may be MODIS noise or snow that melted straight away.',
      s2na: 'No clear Sentinel-2 images close enough to check it.', s2pre: 'Before 2017 there is no Sentinel-2: MODIS only.', tanca: 'Close the card',
      tit: 'Since 2000, MODIS has seen {0} major snowfalls and {1} rapid melts in the Catalan Pyrenees. The largest: {2}, +{3} km². {4}', ultima: 'The latest: {0} ({1}).',
      error: 'The snowfall catalogue could not be loaded.', tots: 'All the Catalan Pyrenees', tipus: 'Type of episode', curs: '{0} (in progress)',
      val: 'Validation with the XEMA snow stations (≥ {0} m, {1}–{2}): {3} % of the {4} snowfalls in the catalogue brought ≥ {5} cm of new snow to at least one station in the affected zones; in random 3-day periods without an episode, this happens {6} % of the time. The other way round, the catalogue picks up {7} % of the station snowfalls of ≥ {8} cm: those falling on old snow do not make the snow-covered area grow and do not appear. That is why it is BETA.',
      regpeu: 'Overall, since 2000: {0} % of the km² gained with Atlantic snowfalls, {1} % Mediterranean, {2} % widespread and {3} % local. MODIS, context.',
      graf: 'By season and date: {0} major snowfalls and {1} rapid melts (MODIS, km²). The largest: {2}.', y: 'Season', pct: '% of km² gained' }
  };
  var L = T[LANG] || T.ca;
  var CLASSES = ['atlantica', 'mediterrania', 'general', 'local', 'fusio'];
  // Colors que també es distingeixen amb daltonisme: ho comprova .github/scripts/prova_colors.py
  var COL = { atlantica: ['#1f6feb', '#5aa2ff'], mediterrania: ['#089b81', '#1fd6a8'], general: ['#3529e0', '#6468d6'], local: ['#89a5d2', '#b5c1e3'], fusio: ['#d5710b', '#f3bd16'] };
  function $(id) { return document.getElementById(id); }
  function f() { var a = arguments, t = a[0]; for (var i = 1; i < a.length; i++) { t = t.split('{' + (i - 1) + '}').join(a[i]); } return t; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fosc() { var t = document.documentElement.getAttribute('data-tema'); return t ? t === 'fosc' : window.matchMedia('(prefers-color-scheme: dark)').matches; }
  function col(c) { return COL[c][fosc() ? 1 : 0]; }
  // Text del botó encès: blanc sobre el blau del tema clar i sobre el lila; sobre els altres colors no es llegia (menys de 4,5:1)
  function colText(c) { return c === 'general' || (c === 'atlantica' && !fosc()) ? '#fff' : '#0b1a33'; }
  function nf(x, d) { return Number(x).toLocaleString(LOC, { maximumFractionDigits: d || 0, minimumFractionDigits: d || 0 }); }
  function dt(iso) { var p = iso.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])); }
  function dia(iso, any) { return dt(iso).toLocaleDateString(LOC, any ? { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' } : { day: 'numeric', month: 'short', timeZone: 'UTC' }); }
  function rang(n) {
    if (LANG === 'en') { return n + (n % 100 > 10 && n % 100 < 14 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'); }
    return LANG === 'es' ? n + '.ª' : n + 'a';
  }
  // «27–31 d'octubre de 2018»
  function interval(a, b) {
    var o = { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' };
    if (a === b) { return dia(a, true); }
    try { var df = new Intl.DateTimeFormat(LOC, o); if (df.formatRange) { return df.formatRange(dt(a), dt(b)); } } catch (e) {}
    return dia(a, true) + ' – ' + dia(b, true);
  }
  function nomTemp(a) { return a + '-' + String((a + 1) % 100).padStart(2, '0'); }
  function classe(e) { return e.tipus === 'fusio' ? 'fusio' : e.classe; }
  function x(e) { return Math.round((dt(e.inici) - Date.UTC(e.temporada, 9, 1)) / 864e5); }

  var D = null, graf = null, reg = null, actiu = {}, zona = '', triat = null;
  CLASSES.forEach(function (c) { actiu[c] = true; });

  function visibles() {
    return D.episodis.filter(function (e) { return actiu[classe(e)] && (!zona || e.zones.indexOf(zona) >= 0); });
  }

  function xips() {
    var el = $('gn-xips');
    el.setAttribute('aria-label', L.tipus);
    el.innerHTML = CLASSES.map(function (c) {
      return '<button type="button" class="xip" data-c="' + c + '" aria-pressed="true" style="--c:' + col(c) + ';--ct:' + colText(c) + '">' + esc(L[c]) + '</button>';
    }).join('');
    el.setAttribute('translate', 'no');
    el.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-c]'); if (!b) { return; }
      var c = b.getAttribute('data-c');
      actiu[c] = !actiu[c];
      if (!CLASSES.some(function (k) { return actiu[k]; })) { CLASSES.forEach(function (k) { actiu[k] = k === c; }); }   // mai tot apagat
      Array.prototype.forEach.call(el.querySelectorAll('[data-c]'), function (x) { x.setAttribute('aria-pressed', actiu[x.getAttribute('data-c')] ? 'true' : 'false'); });
      pinta();
    });
    var s = $('gn-zona');
    s.options[0].textContent = L.tots;
    ZN.forEach(function (z, i) { var o = document.createElement('option'); o.value = z; o.textContent = ZC[LANG][i] || ZC.ca[i]; s.appendChild(o); });
    s.setAttribute('translate', 'no');
    s.addEventListener('change', function () { zona = s.value; pinta(); });
  }

  function radi(km2) {
    var ample = (graf && graf.width) || sec.clientWidth || 360, k = ample < 520 ? 0.75 : 1;
    return k * (2.2 + 11 * Math.sqrt(km2 / D.max));
  }

  function dades() {
    var v = visibles();
    return CLASSES.map(function (c) {
      var pts = v.filter(function (e) { return classe(e) === c; }).map(function (e) {
        return { x: x(e), y: e.temporada + (e.tipus === 'fusio' ? -0.22 : 0.18), r: radi(e.km2), e: e };
      });
      var cc = col(c);
      return { label: L[c], data: pts, backgroundColor: cc + 'b3', borderColor: pts.map(function (p) { return p.e === triat ? (fosc() ? '#fff' : '#111') : cc; }),
        borderWidth: pts.map(function (p) { return p.e === triat ? 2.5 : p.e.rang <= 10 ? 1.6 : 0.8; }), hoverBorderWidth: 2 };
    });
  }

  function pinta() {
    if (!graf) { return; }
    graf.data.datasets = dades();
    graf.update('none');
    // Alternativa en text per al lector de pantalla: quants episodis es veuen (amb els filtres) i els cinc més grans
    var v = visibles(), nev = v.filter(function (e) { return e.tipus === 'nevada'; }).length;
    var tops = v.slice().sort(function (a, b) { return b.km2 - a.km2; }).slice(0, 5).map(function (e) { return interval(e.inici, e.fi) + ' (' + (e.tipus === 'fusio' ? '−' : '+') + nf(e.km2) + ' km²)'; });
    $('gn-graf').setAttribute('role', 'img');
    $('gn-graf').setAttribute('aria-label', f(L.graf, nf(nev), nf(v.length - nev), tops.join('; ')));
  }

  // Mesos a l'eix: 1 d'octubre = 0 (any no de traspàs)
  var MES_X = [0, 31, 61, 92, 123, 151, 182, 212, 243, 273];

  function grafic() {
    var fs = fosc(), tc = fs ? '#9aabc2' : '#5b6475', gr = fs ? 'rgba(154,171,194,.15)' : 'rgba(91,100,117,.12)';
    var a0 = D.anys[0], a1 = D.anys[D.anys.length - 1];
    if (graf) { graf.destroy(); }
    graf = new Chart($('gn-graf'), {
      type: 'bubble',
      data: { datasets: dades() },
      options: {
        maintainAspectRatio: false, animation: false,
        layout: { padding: { top: 4, right: 8 } },
        plugins: { legend: { display: false },
          tooltip: { callbacks: {
            title: function (it) { var e = it[0].raw.e; return (e.tipus === 'fusio' ? L.fus : L.nevada) + ' · ' + interval(e.inici, e.fi); },
            label: function (it) { var e = it.raw.e; return (e.tipus === 'fusio' ? '−' : '+') + nf(e.km2) + ' km²' + (e.classe ? ' · ' + L[e.classe] : '') + ' · ' + (e.rang === 1 ? '1' : rang(e.rang)) + ' / ' + (e.tipus === 'fusio' ? D.n.fusions : D.n.nevades); }
          } } },
        onClick: function (ev, el) { if (el && el.length) { var p = graf.data.datasets[el[0].datasetIndex].data[el[0].index]; fitxa(p.e, true); } },
        onHover: function (ev, el) { ev.native && (ev.native.target.style.cursor = el && el.length ? 'pointer' : ''); },
        scales: {
          x: { type: 'linear', min: 0, max: 273, grid: { color: gr }, ticks: { color: tc, autoSkip: false, maxRotation: 0, callback: function (v) { var i = MES_X.indexOf(v); return i >= 0 ? MES[LANG][i] : ''; } },
               afterBuildTicks: function (ax) { var w = ax.chart.width || 400; ax.ticks = MES_X.filter(function (v, i) { return w > 520 || i % 2 === 0; }).map(function (v) { return { value: v }; }); } },
          y: { type: 'linear', min: a0 - 0.6, max: a1 + 0.6, reverse: true, grid: { color: gr },
               title: { display: false, text: L.y },
               ticks: { color: tc, autoSkip: false, font: { size: 11 }, callback: function (v) { return Number.isInteger(v) && v >= a0 && v <= a1 ? nomTemp(v) : ''; } },
               afterBuildTicks: function (ax) { var t = []; for (var a = a0; a <= a1; a++) { t.push({ value: a }); } ax.ticks = t; } }
        }
      }
    });
    pinta();
  }

  function grafRegim() {
    var fs = fosc(), tc = fs ? '#9aabc2' : '#5b6475', gr = fs ? 'rgba(154,171,194,.15)' : 'rgba(91,100,117,.12)';
    var anys = D.anys, ts = D.temporades, estret = (sec.clientWidth || 400) < 600;
    if (reg) { reg.destroy(); }
    reg = new Chart($('gn-reg'), {
      type: 'bar',
      data: {
        labels: anys.map(function (a) { var t = ts[a], n = estret ? nomTemp(a).slice(2) : nomTemp(a); return t && !t.completa ? f(L.curs, n) : n; }),
        datasets: ['atlantica', 'mediterrania', 'general', 'local'].map(function (c) {
          return { label: L[c], data: anys.map(function (a) { var p = (ts[a] || {}).pct_km2 || {}; return p[c] == null ? null : p[c]; }), backgroundColor: col(c), borderWidth: 0, stack: 'r' };
        })
      },
      options: {
        maintainAspectRatio: false, animation: false,
        plugins: { legend: { display: true, position: 'bottom', labels: { color: tc, boxWidth: 12, boxHeight: 12 } },
          tooltip: { callbacks: { label: function (it) { return it.dataset.label + ': ' + nf(it.raw) + ' %'; } } } },
        scales: { x: { stacked: true, grid: { display: false }, ticks: { color: tc, font: { size: 11 }, maxRotation: 90, minRotation: 60, autoSkip: false,
                    // al mòbil, 27 temporades d'11 px se sobreposarien: una sí i una no, comptant des de l'última
                    callback: function (v, i, t) { return estret && (t.length - 1 - i) % 2 ? '' : this.getLabelForValue(v); } } },
                  y: { stacked: true, min: 0, max: 100, grid: { color: gr }, title: { display: !estret, text: L.pct, color: tc }, ticks: { color: tc, callback: function (v) { return v + ' %'; } } } }
      }
    });
    $('gn-graf').setAttribute('translate', 'no'); $('gn-reg').setAttribute('translate', 'no');
    // Peu: el total de totes les temporades
    var tot = { atlantica: 0, mediterrania: 0, general: 0, local: 0 }, s = 0;
    D.episodis.forEach(function (e) { if (e.tipus === 'nevada') { tot[e.classe] += e.km2; s += e.km2; } });
    if (s) {
      var p = $('gn-reg-peu');
      p.textContent = f(L.regpeu, nf(100 * tot.atlantica / s), nf(100 * tot.mediterrania / s), nf(100 * tot.general / s), nf(100 * tot.local / s));
      p.setAttribute('translate', 'no');
    }
  }

  function fitxa(e, desplaca) {
    triat = e;
    var el = $('gn-fitxa'), nev = e.tipus === 'nevada', c = classe(e), n = nev ? D.n.nevades : D.n.fusions;
    var r = e.rang === 1 ? (nev ? L.rang1n : L.rang1f) : f(nev ? L.rangn : L.rangf, rang(e.rang));
    var rt = e.rang_temporada === 1 ? f(L.temp1, nomTemp(e.temporada)) : f(L.temp, rang(e.rang_temporada), nomTemp(e.temporada));
    var zs = ZN.map(function (z, i) { var v = (e.zones_pct || {})[z]; return { n: ZC[LANG][i] || ZC.ca[i], v: v == null ? 0 : (nev ? v : -v) }; });
    var mx = Math.max.apply(null, zs.map(function (z) { return z.v; }).concat([1]));
    var afect = ZN.map(function (z, i) { return e.zones.indexOf(z) >= 0 ? (ZC[LANG][i] || ZC.ca[i]) : null; }).filter(Boolean);
    var meteo = [];
    if (nev && e.neu_mm != null) { meteo.push(f(L.era, nf(e.neu_mm, 1))); }
    if (!nev && e.fusio_mm != null) { meteo.push(f(L.fusmm, nf(e.fusio_mm, 1))); }
    if (e.isoterma) { meteo.push(f(nev ? L.iso : L.isomax, nf(e.isoterma))); }
    var s2 = e.confirmat === 'sí' ? f(L.s2si, (e.s2_km2 > 0 ? '+' : '−') + nf(Math.abs(e.s2_km2)), dia(e.s2_abans), dia(e.s2_despres))
      : e.confirmat === 'no' ? f(L.s2no, (e.s2_km2 > 0 ? '+' : e.s2_km2 < 0 ? '−' : '') + nf(Math.abs(e.s2_km2)), dia(e.s2_abans), dia(e.s2_despres))
      : e.despres < '2017-11-07' ? L.s2pre : L.s2na;
    el.style.setProperty('--c', col(c));
    el.innerHTML = '<button type="button" class="gn-x" aria-label="' + esc(L.tanca) + '">×</button>' +
      '<h4>' + esc((nev ? L.nevada : L.fus) + ' · ' + interval(e.inici, e.fi)) + '</h4>' +
      '<p><b>' + esc(f(nev ? L.guany : L.perdua, nf(e.km2), nf(e.km2_abans), nf(e.km2_despres))) + '</b></p>' +
      '<p class="gn-rang">' + esc(r) + ' (' + esc(nf(e.rang)) + '/' + esc(nf(n)) + ') · ' + esc(rt) + '</p>' +
      (nev ? '<p>' + esc(f(L.entrada, L[e.classe + '_l'])) + '</p>' : '') +
      '<p class="gn-s2">' + esc(nev ? L.zb : L.zbf) + '</p>' +
      '<div class="gn-zb">' + zs.map(function (z) {
        return '<span>' + esc(z.n) + '</span><i><b style="width:' + Math.max(0, 100 * z.v / mx).toFixed(1) + '%"></b></i><em>' + esc(nf(Math.max(0, z.v), z.v < 10 ? 1 : 0)) + '\u00a0%</em>';
      }).join('') + '</div>' +
      (afect.length ? '<p class="gn-s2">' + esc(f(L.zones, afect.join(', '))) + '</p>' : '') +
      (meteo.length ? '<p class="gn-s2">' + esc(meteo.join(' · ')) + '.</p>' : '') +
      '<p class="gn-s2">' + esc((f(L.obs, dia(e.abans), dia(e.despres)) + ' ' + s2).replace(/\.\./g, '.')) + '</p>';
    el.setAttribute('translate', 'no');
    el.hidden = false;
    el.querySelector('.gn-x').addEventListener('click', function () { el.hidden = true; triat = null; pinta(); });
    pinta();
    if (desplaca && el.getBoundingClientRect().top > window.innerHeight - 80) { el.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
  }

  function titular() {
    var nv = D.episodis.filter(function (e) { return e.tipus === 'nevada'; });
    var top = nv.filter(function (e) { return e.rang === 1; })[0];
    var ult = D.episodis[D.episodis.length - 1];
    var p = $('gn-titular');
    p.textContent = f(L.tit, nf(D.n.nevades), nf(D.n.fusions), interval(top.inici, top.fi), nf(top.km2),
      f(L.ultima, ((ult.tipus === 'fusio' ? L.fus : L.nevada) + ' ' + interval(ult.inici, ult.fi)).replace(/^(\S+) /, function (m) { return m.toLowerCase(); }), (ult.tipus === 'fusio' ? '−' : '+') + nf(ult.km2) + ' km²'));
    p.setAttribute('translate', 'no');
    var v = D.validacio, ne = v && v.nevades_estacions;
    if (v && v.nevades && ne) {
      var q = $('gn-validacio'), r5 = ne[v.gruix_cm + '_cm'] || {};
      q.textContent = f(L.val, nf(v.alt_min_m), v.periode[0].slice(0, 4), v.periode[1].slice(0, 4), nf(v.nevades.amb_neu_nova_pct), nf(v.nevades.n), v.gruix_cm, nf(v.atzar_3_dies.amb_neu_nova_pct), nf(r5.dins_episodi_pct), v.gruix_cm);
      q.setAttribute('translate', 'no');
    }
  }

  function engega() {
    fetch('dades/episodis.json').then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); }).then(function (d) {
      D = d;
      D.anys = Object.keys(d.temporades).map(Number).sort(function (a, b) { return a - b; });
      D.max = Math.max.apply(null, d.episodis.map(function (e) { return e.km2; }));
      var espera = function () {
        if (!window.Chart) { setTimeout(espera, 120); return; }
        xips(); titular(); grafic(); grafRegim();
        fitxa(d.episodis[d.episodis.length - 1], false);   // l'últim episodi, obert
        if (window.MutationObserver) {
          new MutationObserver(function () { if (graf) { xipsColor(); grafic(); grafRegim(); if (triat) { fitxa(triat, false); } } }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema'] });
        }
      };
      espera();
    }).catch(function () {
      var el = $('gn-fitxa'); el.hidden = false;
      if (window.avisError) { window.avisError(el, L.error); } else { el.textContent = L.error; }
    });
  }
  function xipsColor() { Array.prototype.forEach.call(document.querySelectorAll('#gn-xips [data-c]'), function (b) { var c = b.getAttribute('data-c'); b.style.setProperty('--c', col(c)); b.style.setProperty('--ct', colText(c)); }); }

  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (en) { if (en.some(function (x) { return x.isIntersecting; })) { io.disconnect(); engega(); } }, { rootMargin: '600px 0px' });
    io.observe(sec);
  } else { engega(); }
})();
