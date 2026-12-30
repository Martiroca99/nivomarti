// Crònica setmanal (cronica.html). Els textos ja venen escrits en ca/es/en des de scripts/cronica.py:
//   dades/croniques/index.json        [{data, titol:{ca,es,en}}], la més nova primer
//   dades/croniques/AAAA-MM-DD.json   {data, titol, paragrafs:{ca:[...]}, xifres, serie:[[data, km²]]}
// La data, el títol i el mapa de l'última ja vénen escrits a la pàgina (scripts/cronica_portada.py), perquè surtin de seguida.
// #AAAA-MM-DD a l'adreça obre una crònica concreta.
(function () {
  'use strict';
  var LANG = (document.documentElement.lang || 'ca').slice(0, 2);
  var LOC = { ca: 'ca-ES', es: 'es-ES', en: 'en-GB' }[LANG] || 'ca-ES';
  var T = {
    ca: { pl: '▶ Reprodueix la setmana', at: '⏸ Atura', torna: '↻ Torna-la a veure', km2: 'km² nevats', terr: 'del terreny per sobre de 1.000 m', des: 'km² des del {0}',
          img: 'Imatge Sentinel-2 · {0}', nova: 'sense imatge nova', dia: 'Dia de la setmana', neu: 'Neu',
          peu: 'Com ha canviat la neu durant la setmana, dia a dia, amb els mapes de Sentinel-2. Els dies sense imatge clara es manté l\'última. Les xifres són sempre les del mapa que es veu.',
          setmana: 'Setmana del {0} al {1}', imatge: 'Imatge Sentinel-2', copiat: 'Adreça copiada', error: 'No s\'ha pogut carregar la crònica.', cap: 'Encara no hi ha cap crònica.', peu1: 'Mapa de neu de l\'última imatge clara de Sentinel-2: aquesta setmana el satèl·lit no ha vist el terra prou net per fer-ne un de nou.', peuEst: 'Mapa de l\'última imatge que veu tot el Pirineu català, del {0}.',
          imgE: ['Sentinel-2 · {0}', 'a l\'est, {1}'], km2E: 'km² nevats a l\'est', totE: 'km² a tot el Pirineu, el {0}',
          peuE: 'Cada zona hi surt amb la seva última imatge: l\'est, amb la del {1}; la resta, amb la del {0}. Les xifres són de dies diferents i no se sumen.',
          peuEm: 'Des del {1}, l\'est hi surt amb la imatge d\'aquell dia; la resta, amb la del {0}. Les xifres són de dies diferents i no se sumen.', peuNuv: 'Allà on els núvols tapaven l\'est es veu la imatge del {0}.', mapa: 'Mapa de la neu al Pirineu català', carr: 'Carregant…',
          et: { zones: 'Terreny nevat per zones', cota: 'Cota de neu', gruix: 'Gruix mesurat', gruix_cims: 'Gruix estimat als cims', habitual: 'Respecte a l\'habitual', cims: 'Neu als cims', aigua: 'Aigua a la neu' },
          z: ['Zona', 'Terreny nevat', 'De l\'habitual', 'Comparada amb només {0} temporades anteriors.', 'Imatge del {0}'], rec: 'Destacat', com: 'Com es decideix' },
    es: { pl: '▶ Reproduce la semana', at: '⏸ Para', torna: '↻ Vuelve a verla', km2: 'km² nevados', terr: 'del terreno por encima de 1.000 m', des: 'km² desde el {0}',
          img: 'Imagen Sentinel-2 · {0}', nova: 'sin imagen nueva', dia: 'Día de la semana', neu: 'Nieve',
          peu: 'Cómo ha cambiado la nieve durante la semana, día a día, con los mapas de Sentinel-2. En los días sin imagen despejada se mantiene la última. Las cifras son siempre las del mapa que se ve.',
          setmana: 'Semana del {0} al {1}', imatge: 'Imagen Sentinel-2', copiat: 'Dirección copiada', error: 'No se ha podido cargar la crónica.', cap: 'Aún no hay ninguna crónica.', peu1: 'Mapa de nieve de la última imagen despejada de Sentinel-2: esta semana el satélite no ha visto el suelo lo bastante despejado para hacer uno nuevo.', peuEst: 'Mapa de la última imagen que ve todo el Pirineo catalán, del {0}.',
          imgE: ['Sentinel-2 · {0}', 'en el este, {1}'], km2E: 'km² nevados en el este', totE: 'km² en todo el Pirineo, el {0}',
          peuE: 'Cada zona sale con su última imagen: el este, con la del {1}; el resto, con la del {0}. Las cifras son de días distintos y no se suman.',
          peuEm: 'Desde el {1}, el este sale con la imagen de ese día; el resto, con la del {0}. Las cifras son de días distintos y no se suman.', peuNuv: 'Donde las nubes tapaban el este se ve la imagen del {0}.', mapa: 'Mapa de la nieve en el Pirineo catalán', carr: 'Cargando…',
          et: { zones: 'Terreno nevado por zonas', cota: 'Cota de nieve', gruix: 'Espesor medido', gruix_cims: 'Espesor estimado en las cimas', habitual: 'Respecto a lo habitual', cims: 'Nieve en las cimas', aigua: 'Agua en la nieve' },
          z: ['Zona', 'Terreno nevado', 'De lo habitual', 'Comparada con solo {0} temporadas anteriores.', 'Imagen del {0}'], rec: 'Destacado', com: 'Cómo se decide' },
    en: { pl: '▶ Play the week', at: '⏸ Pause', torna: '↻ Watch again', km2: 'km² of snow', terr: 'of the ground above 1,000 m', des: 'km² since {0}',
          img: 'Sentinel-2 image · {0}', nova: 'no new image', dia: 'Day of the week', neu: 'Snow',
          peu: 'How the snow changed during the week, day by day, with Sentinel-2 maps. On days without a clear image the last one is kept. The figures are always those of the map on screen.',
          setmana: 'Week of {0}–{1}', imatge: 'Sentinel-2 image', copiat: 'Address copied', error: 'The weekly report could not be loaded.', cap: 'There are no weekly reports yet.', peu1: 'Snow map from the last clear Sentinel-2 image: this week the satellite did not see the ground clearly enough to make a new one.', peuEst: 'Map from the latest image of the whole Catalan Pyrenees, taken on {0}.',
          imgE: ['Sentinel-2 · {0}', 'east, {1}'], km2E: 'km² of snow in the east', totE: 'km² across the Pyrenees, {0}',
          peuE: 'Each zone is shown with its latest image: the east, from {1}; the rest, from {0}. The figures are from different days and are not added together.',
          peuEm: 'From {1}, the east is shown with that day\'s image; the rest, with the one from {0}. The figures are from different days and are not added together.', peuNuv: 'Where clouds hid the east, the image from {0} is shown.', mapa: 'Snow map of the Catalan Pyrenees', carr: 'Loading…',
          et: { zones: 'Snow-covered ground by zone', cota: 'Snow line', gruix: 'Measured depth', gruix_cims: 'Estimated depth on the peaks', habitual: 'Compared with normal', cims: 'Snow on the peaks', aigua: 'Water in the snow' },
          z: ['Zone', 'Snow-covered ground', 'Of normal', 'Compared with only {0} earlier seasons.', 'Image from {0}'], rec: 'Highlight', com: 'How it is decided' }
  };
  var L = T[LANG] || T.ca;
  // Les zones, amb el nom que tenen a les dades i el curt de cada idioma
  var ZKEY = ['Aran - Franja Nord de la Pallaresa', 'Ribagorçana - Vall Fosca', 'Pallaresa', 'Perafita - Puigpedrós', 'Vessant Nord del Cadí - Moixeró', 'Ter - Freser', 'Prepirineu'];
  var ZNOM = { ca: ['Aran', 'Ribagorçana', 'Pallaresa', 'Perafita', 'Cadí-Moixeró', 'Ter-Freser', 'Prepirineu'], es: ['Arán', 'Ribagorçana', 'Pallaresa', 'Perafita', 'Cadí-Moixeró', 'Ter-Freser', 'Prepirineo'],
    en: ['Aran', 'Ribagorçana', 'Pallaresa', 'Perafita', 'Cadí-Moixeró', 'Ter-Freser', 'Pre-Pyrenees'] };
  function $(id) { return document.getElementById(id); }
  // Els textos de les cròniques i dels rècords venen de dades: xifra i unitat, sempre a la mateixa línia
  function dur(s) { return String(s).replace(/(\d) (?=(?:%|km²|km\/h|km|m|cm|mm|hm³|h|°C)(?![\wà-ú²³]))/g, '$1\u00a0'); }
  // «Setmana del 21 al 28 de desembre del 2026»: la crònica surt el dilluns i parla dels set dies d'abans («Setmana del 28» semblava la que començava)
  // Si canvia l'any, cada data porta el seu. Amb «curt», sense l'any i amb el mes abreujat: una sola línia a dalt de les stories
  function setm(d, curt) {
    var a = isoMes(d, -7), igual = a.slice(0, 7) === d.slice(0, 7), t = L.setmana.replace('{0}', igual ? String(+a.slice(8)) : curt ? data(a) : a.slice(0, 4) !== d.slice(0, 4) ? data(a, true) : dm(a)).replace('{1}', data(d, !curt));
    if (LANG === 'en' && !igual) { t = t.replace('–', ' – '); }
    return LANG === 'ca' ? t.replace(/\b(d?e|a)l (11?) (?=al |de |d['’])/g, function (m, p, n) { return (p === 'e' ? '' : p + ' ') + 'l\'' + n + ' '; }) : t;   // «de l'11 al 18 de gener»
  }
  function esc(s) { return dur(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function data(iso, any) { var p = iso.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).toLocaleDateString(LOC, any ? { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' } : { day: 'numeric', month: 'short', timeZone: 'UTC' }).replace(/\u2019/g, '\''); }
  // Un formatador per idioma i decimals, desat a la mateixa funció (crear-ne un per xifra era lent al mòbil; mateix text)
  function nf(x) { var k = LOC, f = (nf.c || (nf.c = {}))[k] || (nf.c[k] = new Intl.NumberFormat(LOC, { maximumFractionDigits: 0 })); return f.format(Number(x)); }
  function fosc() { var t = document.documentElement.getAttribute('data-tema'); return t ? t === 'fosc' : window.matchMedia('(prefers-color-scheme: dark)').matches; }
  function json(u) { return fetch(u).then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); }); }
  function txt(o) { return dur((o && (o[LANG] || o.ca)) || ''); }

  // Les zones de l'est amb una imatge més nova que la del text (x.est, scripts/cronica.py): la mateixa frase que a tot el web (comu.js, notaEst)
  function notaDe(x) { return x && x.est && window.notaEst ? window.notaEst({ data: x.imatge, est: x.est }) : null; }
  function dm(iso) { return new Date(iso + 'T00:00:00Z').toLocaleDateString(LOC, { day: 'numeric', month: 'long', timeZone: 'UTC' }).replace(/\u2019/g, '\''); }
  function del11(t) { return LANG === 'ca' ? t.replace(/\bdel (11?) (?=d)/g, 'de l\'$1 ') : t; }
  // Un sol mapa (també a les stories), o la setmana dia a dia: abans de la seva imatge, l'est encara s'hi veu amb la d'abans
  function peuCompost(x, mou) { return del11((mou ? L.peuEm : L.peuE).replace('{0}', dm(x.imatge)).replace('{1}', dm(x.est.data))); }
  // La frase del peu: si l'est té una imatge més nova, no es diu que «aquesta setmana el satèl·lit no ha vist el terra»
  // Un tros de l'est tapat pels núvols hi surt amb la imatge d'abans (guarda_est, scripts/timelapse_ara.py): si es nota, es diu
  function peuFilm(x, mou, compost, sol) {
    if (compost) {
      var tapat = Object.keys(x.est.zones || {}).some(function (z) { return x.est.zones[z].pct_sense_dades > 5; });
      return peuCompost(x, mou) + (tapat ? ' ' + del11(L.peuNuv.replace('{0}', dm(x.imatge))) : '');
    }
    var n = notaDe(x);
    if (!n) { return mou ? L.peu : sol ? del11(L.peuEst.replace('{0}', dm(x.imatge))) : L.peu1; }
    return del11(mou ? L.peu : L.peuEst.replace('{0}', dm(x.imatge))) + ' ' + n.frase;
  }

  var index = [], graf = null, torn = 0, demanada = null;      // demanada: la crònica que s'ha triat, encara que no hagi arribat

  // La crònica que ja ve escrita a la pàgina: el seu JSON es demana alhora que l'índex, sense esperar-lo
  var DE_PAG = $('cr-data').getAttribute('data-dia'), avancada = null;
  if (DE_PAG && !location.hash) { avancada = json('dades/croniques/' + DE_PAG + '.json'); avancada.catch(function () {}); }
  // Enllaç a una setmana passada: mentre no arriba no s'hi pot veure l'última, que és la que porta la pàgina
  if (DE_PAG && /^#\d{4}-\d\d-\d\d$/.test(location.hash) && location.hash !== '#' + DE_PAG) {
    $('cr-data').textContent = L.carr; $('cr-titol').textContent = '';
    if ($('cr-st-obre')) { $('cr-st-obre').hidden = true; }
    filmBuit();
  }
  function filmBuit() {
    var fg = $('cr-film'), relleu = fg.querySelector('.cr-film-fons');      // el relleu és el mateix cada setmana: ni es treu ni es torna a baixar
    fg.className = 'cr-film espera'; fg.innerHTML = '<div class="cr-film-marc"></div><div class="cr-film-reserva"></div>';
    if (relleu) { fg.firstChild.appendChild(relleu); }
  }
  // Mentre no arriben les dades, el botó de les stories ja es veu: un toc es recorda i s'obren quan hi són (com a màxim, 15 s després)
  var volStories = 0;
  if ($('cr-st-obre')) { $('cr-st-obre').onclick = function () { volStories = Date.now(); this.setAttribute('aria-busy', 'true'); }; }
  function llegeix(dia) {
    var p = dia === DE_PAG && avancada;
    avancada = null;       // només per a la primera; després, sempre la del servidor
    return p || json('dades/croniques/' + dia + '.json');
  }

  function obre(dia, desplaca, llest) {
    var meu = ++torn;      // si mentrestant se n'ha triat una altra, aquesta ja no es pinta
    demanada = dia;
    llegeix(dia).then(function (c) {
      if (meu !== torn) { return; }
      ['cr-data', 'cr-titol', 'cr-pdf'].forEach(function (id) { $(id).hidden = false; });   // errada() els amaga
      $('cr-data').innerHTML = '<span translate="no">' + esc(setm(c.data)) + '</span>';
      $('cr-titol').textContent = txt(c.titol);
      $('cr-titol').setAttribute('translate', 'no');
      // Nota de correcció (scripts/cronica.py, CORRECCIONS): fora del text plegable, perquè al mòbil es vegi sencera
      $('cr-correccio').textContent = txt(c.correccio); $('cr-correccio').hidden = !c.correccio;
      $('cr-cos').innerHTML = cos(c);
      $('cr-cos').setAttribute('translate', 'no');
      grafic(c);
      film(c);
      records(dia === index[0].data && (c.xifres || {}).imatge);
      botoStories(c);
      $('cr-pdf').href = 'butlleti.html?dia=' + dia + '&idioma=' + LANG;   // dues pàgines A4 per desar en PDF (butlleti.html)
      situa(dia, desplaca);
      if (llest) { llest(c); }
    }).catch(function () { if (meu === torn) { errada(dia, desplaca); } });
  }
  // Els botons, l'arxiu i l'adreça d'una crònica: també si no s'ha pogut baixar, perquè «Torna-ho a provar» torni a demanar la mateixa
  function situa(dia, desplaca) {
    var i = index.findIndex(function (e) { return e.data === dia; });
    $('cr-ant').hidden = i < 0 || i >= index.length - 1;
    $('cr-seg').hidden = i <= 0;
    $('cr-ant').onclick = function () { obre(index[i + 1].data, true); };
    $('cr-seg').onclick = function () { obre(index[i - 1].data, true); };
    Array.prototype.forEach.call(document.querySelectorAll('#cr-arxiu a'), function (a) { a.classList.toggle('actiu', a.getAttribute('data-dia') === dia); });
    // Un enllaç a un altre bloc (#nevada-2024-03-07, #avisos) es queda a l'adreça: fitxa-nevada.js encara l'ha de llegir
    if (history.replaceState && (desplaca || !location.hash || /^#\d{4}-/.test(location.hash))) { history.replaceState(null, '', dia === index[0].data ? location.pathname : '#' + dia); }
    if (!desplaca) { return; }
    $('cronica').scrollIntoView({ behavior: 'smooth', block: 'start' });
    // El focus va al títol: el lector de pantalla el llegeix, i el tabulador continua des d'allà i no des del botó, que queda a baix de tot
    var t = $('cr-titol').hidden ? $('cr-cos') : $('cr-titol');
    t.tabIndex = -1; t.focus({ preventScroll: true });
  }

  // El text, amb l'etiqueta del tema de cada paràgraf. El de les zones es veu en una taula, amb les mateixes xifres (x.zones i, a l'est, x.est)
  function cos(c) {
    var tp = c.tipus || [];
    return (c.paragrafs[LANG] || c.paragrafs.ca).map(function (p, i) {
      var et = L.et[tp[i]];
      // Cada paràgraf, dins la seva capsa: al mòbil es plega sol (comu.js) i el nom de cada tema queda a la vista
      return tp[i] === 'zones' && taulaZones(c.xifres || {}) || '<div><p>' + (et ? '<b class="cr-et">' + esc(et) + '<span>.</span></b> ' : '') + esc(p) + '</p></div>';
    }).join('');
  }
  function taulaZones(x) {
    var est = (x.est || {}).zones || {}, notes = [], grups = [[est, (x.est || {}).data, 'pct_nevat'], [x.zones || {}, x.imatge, 'pct']];
    var hab = grups.some(function (g) { return Object.keys(g[0]).some(function (k) { return g[0][k].hab != null; }); });
    var files = grups.map(function (g) {
      var ks = Object.keys(g[0]).filter(function (k) { return ZKEY.indexOf(k) >= 0 && g[0][k][g[2]] != null && (g[0] === est || !est[k]); }).sort(function (a, b) { return g[0][b][g[2]] - g[0][a][g[2]]; });
      return !ks.length ? '' : '<tbody>' + (x.est ? '<tr class="cr-z-dia"><th scope="rowgroup" colspan="3">' + esc(del11(L.z[4].replace('{0}', dm(g[1])))) + '</th></tr>' : '') + ks.map(function (k) {
        var z = g[0][k], p = z[g[2]], h = z.hab, nota = '';
        if (h != null && z.n) { if (notes.indexOf(z.n) < 0) { notes.push(z.n); } nota = '<sup>' + '*'.repeat(notes.indexOf(z.n) + 1) + '</sup>'; }
        return '<tr><th scope="row">' + esc((ZNOM[LANG] || ZNOM.ca)[ZKEY.indexOf(k)]).replace('Perafita', 'Perafita<span class="cr-z-ll">-Puigpedrós</span>') + '</th><td><div><i aria-hidden="true"><b style="width:' + Math.min(100, p).toFixed(1) + '%"></b></i><span>' + pctTxt(p) + '\u00a0%</span></div></td>' +
          (hab ? '<td>' + (h == null ? '–' : (h === 0 && p > 0 ? '&lt;\u00a01' : h) + '\u00a0%' + nota) + '</td>' : '') + '</tr>';
      }).join('') + '</tbody>';
    }).join('');
    return !files ? '' : '<table class="cr-zones"><caption>' + esc(L.et.zones) + '</caption><thead><tr><th scope="col">' + esc(L.z[0]) + '</th><th scope="col">' + esc(L.z[1]) + '</th>' + (hab ? '<th scope="col">' + esc(L.z[2]) + '</th>' : '') + '</tr></thead>' + files + '</table>' +
      notes.map(function (n, i) { return '<p class="cr-z-nota etiqueta">' + '*'.repeat(i + 1) + ' ' + esc(L.z[3].replace('{0}', n)) + '</p>'; }).join('');
  }

  // No s'ha pogut baixar: fora l'esquelet del mapa i un avís amb «Torna-ho a provar»
  function errada(dia, desplaca) {
    torn++;      // el que encara ha d'arribar (el mapa, els rècords) ja no es pinta
    $('cr-grafic').hidden = true; GRAF = null; ACT = null; $('cr-film').hidden = true; $('cr-rec-lloc').hidden = true; $('cr-data').hidden = true; $('cr-titol').hidden = true; $('cr-pdf').hidden = true; $('cr-correccio').hidden = true;
    if ($('cr-st-obre')) { $('cr-st-obre').hidden = true; }
    var cos = $('cr-cos'); cos.textContent = '';
    if (window.avisError) { window.avisError(cos, L.error); } else { cos.textContent = L.error; }
    if (dia) { situa(dia, desplaca); }
  }

  // La xifra de canvi del títol («+865 km²», «−119 km²») en una càpsula: blava si la neu guanya, ambre si recula
  function delta(t) {
    return t.replace(/([+\u2212-])\s?(\d[\d.,\u00a0]*\s?km²)/, function (m, sg, x) {
      return '<span class="cr-delta ' + (sg === '+' ? 'puja' : 'baixa') + '">' + sg + x + '</span>';
    });
  }

  // Rècords d'ara (dades/records.json, xarxes/records.py), només a la crònica més nova: són de l'última imatge, no de la setmana.
  // El text ja ve escrit en cada idioma i només porta <b>; es deixa passar només aquesta etiqueta.
  // Entre dilluns pot arribar una imatge nova, i el seu rècord pot dir el contrari que la crònica: només hi surt si és la mateixa imatge
  function records(imatge) {
    var el = $('cr-records'), lloc = $('cr-rec-lloc'), meu = torn;
    // A la primera càrrega l'espai ja és reservat (.reserva, gairebé sempre hi ha rècords): així el text de sota no salta
    var amaga = function () { lloc.hidden = true; el.classList.remove('reserva'); };
    if (!el.classList.contains('reserva')) { lloc.hidden = true; }
    if (!imatge) { amaga(); return; }
    json('dades/records.json').then(function (r) {
      if (meu !== torn) { return; }
      var v = (r && r.records) || [];
      if (!v.length || r.imatge !== imatge) { amaga(); return; }
      el.innerHTML = '<b>' + esc(L.rec) + ':</b> ' + v.slice(0, 3).map(function (x) {
        return esc(x.text[LANG] || x.text.ca).replace(/&lt;(\/?)b&gt;/g, '<$1b>');
      }).join(' ') + ' <a href="com-funciona.html#glossari-record">' + esc(L.com) + ' →</a>';
      el.setAttribute('translate', 'no');
      el.classList.remove('reserva'); lloc.hidden = false;
    }).catch(function () { if (meu === torn) { amaga(); } });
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
    var falta = false;
    FILM.cat = Promise.all([json('dades/timelapse/index.json'), json('dades/timelapse/imatges.json').catch(function () { falta = true; return { imatges: [] }; })]).then(function (r) {
      if (falta) { FILM.cat = null; }      // la pròxima crònica el torna a demanar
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
      // Si la pàgina ja en porta un de triat per a aquesta pantalla (srcset), el mateix
      var fp = document.querySelector('.cr-film-fons');
      if (fp && fp.currentSrc) { fons = fp.currentSrc; }
      FILM.llest = true;
      return { fotos: fotos, est: (r[1].est || []).filter(function (e) { return e.f; }), ratio: (ix.mida || [1000, 573]).join(' / '), fons: fons };
    });
    FILM.cat.catch(function () { FILM.cat = null; });      // la xarxa ha fallat: a la pròxima crònica s'hi torna
    return FILM.cat;
  }
  // El mapa amb l'est de la seva imatge més nova (la llista «est» d'imatges.json), si és el de les xifres d'aquesta crònica.
  // Amb «dia», el d'una altra data: el de la crònica passada, quan hi ha dues setmanes seguides amb imatge nova només a l'est (x.est.ref)
  function compostDe(cat, x, dia) {
    var e = x.est && cat.est.filter(function (q) { return q.d === (dia || x.est.data) && q.base === x.imatge; })[0];
    return e ? { d: e.d, f: e.f, est: true, base: e.base } : null;
  }
  // Un mapa que no es pot baixar no pot sortir amb la data i les xifres del que falta: se'n va del catàleg i es torna a pintar la figura
  function trencat(src) {
    if (!FILM.cat || !ACT) { return; }
    FILM.cat = FILM.cat.then(function (cat) {
      var queda = function (e) { return e.f !== src; };
      return { fotos: cat.fotos.filter(queda), est: cat.est.filter(queda), ratio: cat.ratio, fons: cat.fons };
    });
    film(ACT);
  }
  function film(c) {
    var fig = $('cr-film'), meu = torn;
    aturaFilm(); FILM.dies = [];
    if (!FILM.llest && c.data !== DE_PAG) { fig.hidden = false; filmBuit(); }      // el catàleg encara no hi és: que no es quedi el mapa d'una altra setmana
    cataleg().then(function (cat) {
      if (meu !== torn) { return; }
      var fi = c.data, ini = isoMes(fi, -7);
      // Només els mapes d'imatges soles d'aquesta temporada: el mapa setmanal barreja 14 dies i donaria una xifra
      // diferent de la del text (que és sempre la d'una imatge clara). Si no hi ha el de la imatge del text, no surt.
      var t0 = (fi.slice(5) >= '10-01' ? +fi.slice(0, 4) : fi.slice(0, 4) - 1) + '-10-01';
      var llista = cat.fotos.filter(function (f) { return !f.s && f.d >= t0 && f.d <= fi; });
      var x = c.xifres || {}, sencera = llista[llista.length - 1], compost = compostDe(cat, x), previ = compost && x.est.ref ? compostDe(cat, x, x.est.ref) : null;
      if (!sencera || sencera.d !== x.imatge) { fig.hidden = true; return; }
      if (compost) { llista = llista.concat(previ ? [previ, compost] : [compost]); }
      var dins = llista.filter(function (f) { return f.d > ini && f.d <= fi; });
      var abans = llista.filter(function (f) { return f.d <= ini; }).pop();
      var fotos = (abans ? [abans] : []).concat(dins);
      if (!fotos.length) { fig.hidden = true; return; }
      // Setmana amb imatge nova només a l'est: les xifres grans són les de l'est (les del títol) i la de tot el Pirineu va a part, amb
      // el seu dia; no se sumen mai. Si també n'hi ha una de tot el Pirineu, manen les seves i l'est només es veu al mapa.
      var delEst = !!compost && !dins.some(function (f) { return !f.est; });
      // No se sap quanta neu hi havia abans a l'est, o falta el mapa d'aquell dia: res a comparar
      if (delEst && (x.est.km2_ant == null || (x.est.ref && !previ))) { fotos = [compost]; }
      fotos.forEach(function (f) { var ha = (f.est ? sencera : f).ha; f.v = delEst ? (f === compost ? x.est.km2 : x.est.km2_ant) : ha == null ? null : ha / 100; });
      var area = !delEst && x.km2 && x.pct ? x.km2 / x.pct * 100 : null;   // km² de tot l'àmbit
      var d0 = abans ? ini : fotos[0].d, dies = [];
      for (var d = d0; d <= fi; d = isoMes(d, 1)) {
        var f = null;
        for (var k = 0; k < fotos.length; k++) { if (fotos[k].d <= d) { f = fotos[k]; } }
        dies.push({ d: d, f: f, nova: f && f.d === d });
      }
      FILM.dies = dies; FILM.delEst = delEst; FILM.est = !compost && x.est && x.est.data; FILM.area = area; FILM.ref = delEst && x.est.km2_ant != null ? x.est.km2_ant : fotos[0].v;
      var mou = fotos.length > 1;
      var fonsVell = fig.querySelector('.cr-film-fons'), capaVella = fig.querySelector('.cr-film-capa.vis');
      fig.innerHTML =
        '<div class="cr-film-marc" role="img" style="--ratio:' + cat.ratio + '">' +
          '<img class="cr-film-fons" src="' + esc(cat.fons) + '" alt="" decoding="async">' +
          '<img class="cr-film-capa" alt="" decoding="async"><img class="cr-film-capa" alt="" decoding="async">' +
          '<span class="cr-film-dia" id="cf-dia"></span><span class="cr-film-font" id="cf-font"></span>' +
          '<span class="cr-film-ll"><i></i>' + esc(L.neu) + '</span>' +
        '</div>' +
        '<div class="cr-film-xifres">' +
          '<div><b id="cf-km">–</b><span class="etiqueta" id="cf-km-t">' + esc(delEst ? L.km2E : L.km2) + '</span></div>' +
          (area ? '<div><b id="cf-pct">–</b><span class="etiqueta">' + esc(L.terr) + '</span></div>' : '') +
          (mou || delEst && x.est.km2_ant != null ? '<div><b id="cf-dif">–</b><span class="etiqueta">' + esc(del11(L.des.replace('{0}', data(delEst ? x.est.ref || x.imatge : fotos[0].d)))) + '</span></div>' : '') +
          (delEst ? '<div><b>' + esc(nf(x.km2)) + '</b><span class="etiqueta">' + esc(L.totE.replace('{0}', data(x.imatge))) + '</span></div>' : '') +
        '</div>' +
        (mou ? '<div class="cr-film-control"><button type="button" class="m-comparteix cr-film-play" id="cf-play" aria-pressed="false">' + esc(L.pl) + '</button>' +
          '<div class="cr-film-pista" style="--n:' + (dies.length - 1) + '"><input type="range" id="cf-ll" min="0" max="' + (dies.length - 1) + '" step="1" value="0" aria-label="' + esc(L.dia) + '">' +
          '<ol class="cr-film-eix" aria-hidden="true">' + dies.map(function (e, j) {
            return '<li style="--j:' + j + '" class="' + (e.nova ? 'nova' : '') + '">' + esc(diaSet(e.d)) + '</li>';
          }).join('') + '</ol></div></div>' : '') +
        '<figcaption class="peu">' + esc(peuFilm(x, mou, compost, !abans)) + '</figcaption>';
      // Les imatges que ja es veuen es queden (les de la pàgina, o el relleu de la crònica anterior): ni es tornen a baixar ni parpellegen
      if (fonsVell) { fig.querySelector('.cr-film-fons').replaceWith(fonsVell); }
      var ultim = dies[dies.length - 1].f.f, queda = capaVella && capaVella.getAttribute('src') === ultim;
      if (queda) {
        fig.querySelector('.cr-film-capa').replaceWith(capaVella);
        if (capaVella.complete && !capaVella.naturalWidth) { trencat(ultim); return; }
        capaVella.onerror = function () { if (meu === torn) { trencat(ultim); } };
      }
      fig.hidden = false; fig.classList.remove('espera');
      fotos.forEach(function (f) { var im = new Image(); im.src = f.f; });
      FILM.capes = fig.querySelectorAll('.cr-film-capa'); FILM.capa = 0; FILM.num = null; FILM.fCap = queda ? ultim : null;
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
    }).catch(function () { if (meu === torn) { fig.hidden = true; } });
  }
  // En imprimir, el mapa de la crònica (el del títol), encara que la setmana s'estigui reproduint
  window.addEventListener('beforeprint', function () { if (FILM.dies.length > 1 && FILM.i < FILM.dies.length - 1) { aturaFilm(true); pinta(FILM.dies.length - 1, true); } });
  // Quina imatge és el mapa: la data, o les dues dates si l'est és d'una altra
  function peuMapa(f) { return f.est ? esc(L.imgE[0].replace('{0}', data(f.base))) + '<em class="cr-e">' + esc(L.imgE[1].replace('{1}', data(f.d))) + '</em>' : esc(L.img.replace('{0}', data(f.d))); }
  function pinta(i, directe) {
    var e = FILM.dies[i];
    if (!e || !e.f) { return; }
    FILM.i = i;
    var ll = $('cf-ll');
    if (ll) { ll.value = i; ll.setAttribute('aria-valuetext', diaSet(e.d) + ' ' + data(e.d) + (e.f.v == null ? '' : ', ' + nf(e.f.v) + '\u00a0' + (FILM.delEst ? L.km2E : L.km2))); ll.style.setProperty('--p', (FILM.dies.length > 1 ? i / (FILM.dies.length - 1) * 100 : 100) + '%'); }
    Array.prototype.forEach.call(document.querySelectorAll('.cr-film-eix li'), function (li, j) { li.classList.toggle('actiu', j === i); });
    $('cf-dia').innerHTML = esc(diaSet(e.d) + ' ' + data(e.d)) + (e.nova || (FILM.est && e.d >= FILM.est) ? '' : ' <small>· ' + esc(L.nova) + '</small>');
    $('cf-dia').classList.toggle('vell', !e.nova);
    $('cf-dia').hidden = !!FILM.est && !ll;      // un sol mapa, i l'est en té un de més nou: el dia de la crònica no hi diu res, i sol semblaria el del mapa
    $('cf-font').innerHTML = peuMapa(e.f);
    $('cf-font').parentNode.setAttribute('aria-label', L.mapa + '. ' + (e.f.est ? L.imgE.join(', ') : L.img).replace('{0}', data(e.f.est ? e.f.base : e.f.d)).replace('{1}', data(e.f.d)));
    if (FILM.fCap !== e.f.f) {
      FILM.fCap = e.f.f;
      var nova = FILM.capes[1 - FILM.capa], vella = FILM.capes[FILM.capa], src = e.f.f;
      var posa = function () { if (FILM.fCap !== src) { return; } nova.classList.add('vis'); vella.classList.remove('vis'); FILM.capa = 1 - FILM.capa; };
      nova.onload = posa;
      nova.onerror = function () { if (FILM.fCap === src) { trencat(src); } };
      nova.src = src;
      if (nova.complete && nova.naturalWidth) { nova.onload = null; posa(); }
    }
    // La xifra, amb el seu dia quan n'hi ha de dues dates: la de l'est, el del mapa que es veu; si és la de tot el Pirineu, el de la seva imatge
    $('cf-km-t').textContent = FILM.delEst ? L.km2E + ' · ' + data(e.f.d) : L.km2 + (e.f.est ? ' · ' + data(e.f.base) : '');
    compta(e.f.v, directe || quiet);
  }
  function compta(km, directe) {
    if (km == null || isNaN(km)) { return; }
    var de = FILM.num == null ? km : FILM.num, t0 = null, dur = 420;
    FILM.num = km;
    cancelAnimationFrame(FILM.raf);
    var escriu = function (v) {
      $('cf-km').textContent = nf(v);
      if ($('cf-pct')) { $('cf-pct').textContent = (v / FILM.area * 100).toLocaleString(LOC, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '\u00a0%'; }
      if ($('cf-dif')) {
        var r = Math.round(v) - Math.round(FILM.ref);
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
    ca: { obre: 'Mira-la en stories', tanca: 'Tanca', km2: 'km² nevats', terr: 'del terreny per sobre de 1.000\u00a0m', hab: 'de l\'habitual per aquestes dates',
          est: 'a l\'est', tot: 'tot el Pirineu', zones: 'Terreny nevat per zones', cota: 'Cota de neu', gruix: 'Gruix a les estacions', gruixD: 'de mitjana a {0} estacions de 2.000\u00a0m o més', gcims: 'Gruix estimat al mapa', de: 'de', puja: 'cims on puja', baixa: 'cims on baixa', clar: 'Cap canvi prou clar', cims: 'Els cims', aigua: 'Aigua a la neu', temp: 'La superfície nevada aquesta temporada (Sentinel-2)',
          sencera: 'Llegeix-la sencera', ant: '← Setmana anterior', toca: 'Toca per continuar', atura: 'Atura', continua: 'Continua', normal: 'normal', img: 'Imatge Sentinel-2 · {0}', story: 'Història {0} de {1}',
          ZN: ZNOM.ca },
    es: { obre: 'Mírala en stories', tanca: 'Cerrar', km2: 'km² nevados', terr: 'del terreno por encima de 1.000\u00a0m', hab: 'de lo habitual para estas fechas',
          est: 'en el este', tot: 'todo el Pirineo', zones: 'Terreno nevado por zonas', cota: 'Cota de nieve', gruix: 'Espesor en las estaciones', gruixD: 'de media en {0} estaciones de 2.000\u00a0m o más', gcims: 'Espesor estimado en el mapa', de: 'de', puja: 'cimas donde sube', baixa: 'cimas donde baja', clar: 'Ningún cambio claro', cims: 'Las cimas', aigua: 'Agua en la nieve', temp: 'La superficie nevada esta temporada (Sentinel-2)',
          sencera: 'Léela entera', ant: '← Semana anterior', toca: 'Toca para continuar', atura: 'Pausa', continua: 'Continúa', normal: 'normal', img: 'Imagen Sentinel-2 · {0}', story: 'Historia {0} de {1}',
          ZN: ZNOM.es },
    en: { obre: 'View as stories', tanca: 'Close', km2: 'km² of snow', terr: 'of the ground above 1,000\u00a0m', hab: 'of normal for the date',
          est: 'in the east', tot: 'whole Pyrenees', zones: 'Snow-covered ground by zone', cota: 'Snow line', gruix: 'Depth at the stations', gruixD: 'on average at {0} stations at 2,000\u00a0m or higher', gcims: 'Depth estimated on the map', de: 'of', puja: 'peaks where it rises', baixa: 'peaks where it falls', clar: 'No clear change', cims: 'The peaks', aigua: 'Water in the snow', temp: 'Snow-covered area this season (Sentinel-2)',
          sencera: 'Read it in full', ant: '← Previous week', toca: 'Tap to continue', atura: 'Pause', continua: 'Resume', normal: 'normal', img: 'Sentinel-2 image · {0}', story: 'Story {0} of {1}',
          ZN: ZNOM.en }
  }[LANG] || null;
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
    atura: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6 V18 M15 6 V18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
    continua: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 6 L17.5 12 L8.5 18 Z" fill="currentColor"/></svg>',
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M10 8.5 L15.5 12 L10 15.5 Z" fill="currentColor"/></svg>'
  };
  function estilStories() {
    if ($('cr-st-css')) { return; }
    var s = document.createElement('style'); s.id = 'cr-st-css';
    s.textContent =
      '.cr-st{position:fixed;inset:0;z-index:3000;background:#06101f;color:#f2f6fb;display:flex;flex-direction:column;touch-action:none;-webkit-user-select:none;user-select:none;' +
        'padding:calc(env(safe-area-inset-top) + 8px) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);transition:transform .25s ease,opacity .25s ease;overscroll-behavior:contain}' +
      '.cr-st.surt{opacity:0;transform:translateY(40px)}' +
      '.cr-st-barres{display:flex;gap:4px;padding:0 10px}.cr-st-barres i{flex:1;height:3px;border-radius:2px;background:rgba(255,255,255,.3);overflow:hidden}' +
      '.cr-st-barres i b{display:block;height:100%;width:0;background:#fff}.cr-st-barres i.fet b{width:100%}' +
      '.cr-st-barres i.ara b{animation:cr-st-ple var(--dur,8s) linear forwards}.cr-st.pausa .cr-st-barres i.ara b{animation-play-state:paused}' +
      '@keyframes cr-st-ple{to{width:100%}}' +
      '.cr-st-cap{display:flex;align-items:center;gap:10px;padding:10px 6px 4px 16px;font-size:.8rem;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:#b9c6d8}' +
      '.cr-st-cap span{flex:1}.cr-st-x+.cr-st-x{margin-left:-6px}.cr-st-x{width:44px;height:44px;display:grid;place-items:center;border:0;background:none;color:#fff;border-radius:50%}.cr-st-x svg{width:24px;height:24px}' +
      '.cr-st-sl{flex:1;min-height:0;display:flex;flex-direction:column;padding:8px 20px 18px;overflow:hidden}' +
      '.cr-st-sl.corre{overflow:hidden auto;touch-action:pan-y;overscroll-behavior:contain}' +      // si ni amb la lletra petita no hi cap (zoom, mòbil baix), es pot desplaçar
      '.cr-st-sl *{transition:none}' +      // amb «reduir moviment» (estil.css), la lletra nova no es podia mesurar fins al fotograma següent
      '.cr-st-sl.entra{animation:cr-st-entra .32s ease}@keyframes cr-st-entra{from{opacity:0;transform:translateX(18px)}}' +
      '.cr-st-et,.cr-st-tit{text-align:left;-webkit-hyphens:manual;hyphens:manual}.cr-st-et{margin:0 0 .5rem;font-size:.8rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#8fc0ff}' +
      '.cr-st-tit{margin:.3rem 0 .8rem;font-size:1.75rem;line-height:1.2;font-weight:800;color:#fff}.cr-st-tit::after{display:none}' +
      '.cr-st-text{margin:0;font-size:1.12rem;line-height:1.55;text-align:justify;-webkit-hyphens:auto;hyphens:auto;color:#e7eef7}' +
      '.cr-st-vis{margin:4px 0 18px;flex:0 0 auto}.cr-st-vis svg{display:block;width:120px;height:64px;color:#8fc0ff}' +
      '.cr-st-gran{font-size:3.4rem;font-weight:800;line-height:1;font-variant-numeric:tabular-nums;color:#fff}.cr-st-gran small{font-size:1.1rem;font-weight:600;margin-left:6px;color:#b9c6d8}' +
      '.cr-st-sub{margin-top:6px;font-size:.95rem;color:#b9c6d8}' +
      '.cr-st .cr-delta{font-size:.8em;vertical-align:.1em}.cr-st .cr-delta.puja{background:rgba(90,162,255,.18);color:#8fc0ff}.cr-st .cr-delta.baixa{background:rgba(240,165,58,.16);color:#f0a53a}' +      // les stories són sempre fosques
      '.cr-st-mapa{position:relative;aspect-ratio:var(--ratio,1000 / 573);margin:0 -20px 18px;background:#5b6372;flex:0 0 auto}' +
      '.cr-st-mapa img{position:absolute;inset:0;width:100%;height:100%;object-fit:fill}' +
      '.cr-st-sl.mig>:first-child{margin-top:auto}.cr-st-sl.mig>:last-child{margin-bottom:auto}.cr-st-sl.mig .cr-st-toca{margin-top:2rem}' +
      '.cr-st-mapa span{position:absolute;left:12px;bottom:10px;padding:3px 11px;border-radius:999px;background:rgba(11,20,36,.72);font-size:.78rem}' +
      '.cr-st-zb{display:grid;grid-template-columns:auto 1fr auto;gap:7px 10px;align-items:center;font-size:.92rem}' +
      '.cr-st-zb i{height:10px;border-radius:5px;background:rgba(255,255,255,.12);overflow:hidden}.cr-st-zb i b{display:block;height:100%;background:#5aa2ff;border-radius:5px}' +
      '.cr-st-zd{grid-column:1/-1;font-size:.82rem;font-weight:700;color:#8fc0ff}.cr-st-zd:not(:first-child){margin-top:4px}' +
      '.cr-st-gb{margin-top:12px}.cr-st-gb i b.baixa{background:#f0a53a}' +
      '.cr-st-duo{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:14px 18px}.cr-st-duo .cr-st-gran{font-size:min(3.4rem,13vw)}.cr-st-sl.just .cr-st-gran{font-size:2.3rem}.cr-st-sl.just .cr-st-vis{margin-bottom:12px}.cr-st-sl.just .cr-st-sub{font-size:.82rem}.cr-st-sl.just .cr-st-text{line-height:1.42}' +
      '.cr-st-sl.just .cr-st-zb{gap:3px 10px;font-size:.86rem}.cr-st-sl.just .cr-st-tit{font-size:1.45rem;margin-bottom:.4rem}.cr-st-sl.just .cr-st-mapa{margin-bottom:12px}.cr-st-sl.just .cr-st-toca{margin-top:auto}.cr-st-sl.just .cr-st-vis svg{width:90px;height:48px}' +
      '.cr-st-zb em{font-style:normal;font-variant-numeric:tabular-nums;font-weight:700;text-align:right}' +
      '.cr-st-hb{position:relative;height:12px;margin:14px 0 4px;border-radius:6px;background:rgba(255,255,255,.14)}.cr-st-hb b{position:absolute;left:0;top:0;bottom:0;border-radius:6px;background:#5aa2ff}' +
      '.cr-st-hb i{position:absolute;top:-5px;bottom:-5px;left:50%;width:2px;background:#fff}.cr-st-hb+small{display:flex;justify-content:space-between;font-size:.75rem;color:#b9c6d8}' +
      '.cr-st-beta{display:inline-block;margin-left:8px;padding:1px 8px;border-radius:999px;border:1px solid #f6c453;color:#f6c453;font-size:.7rem;vertical-align:middle}' +
      '.cr-st-corba{width:100%;height:auto;margin:6px 0 16px}' +
      '.cr-st-bots{display:flex;flex-wrap:wrap;gap:10px;margin-top:auto}.cr-st-bots button{flex:1 1 auto;min-height:46px;padding:10px 16px;border-radius:999px;border:1px solid rgba(255,255,255,.35);background:rgba(255,255,255,.08);color:#fff;font:inherit;font-weight:600}' +
      '.cr-st-bots button.pri{background:#5aa2ff;border-color:#5aa2ff;color:#06101f}' +
      '.cr-st-toca{margin-top:auto;text-align:center;font-size:.8rem;color:#8a98ad}' +
      '@media (max-height:500px){.cr-st-mapa{height:42vh;align-self:center;margin:0 0 8px}.cr-st-tit{font-size:1.3rem;margin:.1rem 0 .3rem}.cr-st-sl.mig .cr-st-toca{margin-top:.2rem}.cr-st-et{margin-bottom:.2rem}' +
        '.cr-st-vis{margin-bottom:10px}.cr-st-vis svg{height:48px}.cr-st-gran{font-size:2.3rem}.cr-st-sub{margin-top:3px}.cr-st-hb{margin-top:10px}.cr-st-zb{grid-template-columns:auto 1fr auto auto 1fr auto;gap:5px 10px}.cr-st-zb em:nth-of-type(odd){margin-right:16px}.cr-st-sl.just .cr-st-tit{font-size:1.15rem;margin-bottom:.3rem}}' +
      '.cr-st-sl.just .cr-st-mapa~.cr-st-et{display:none}' +      // la setmana ja es llegeix a dalt de tot
      // Mòbil girat: el mapa a l'esquerra, tan alt com la pantalla, i el text al costat
      '@media (orientation:landscape) and (max-height:500px){.cr-st-sl:has(.cr-st-mapa){--cr-m:min(52vw,calc((100svh - 74px) * (var(--ratio-m,1.745))));position:relative;padding-left:calc(var(--cr-m) + 40px)}' +
        '.cr-st-sl .cr-st-mapa{position:absolute;left:20px;top:8px;width:var(--cr-m);height:auto;margin:0;border-radius:10px;overflow:hidden}}' +
      '@media (prefers-reduced-motion:reduce){.cr-st,.cr-st-sl.entra{animation:none;transition:none}}';
    document.head.appendChild(s);
  }
  function botoStories(c) {
    ACT = c;
    if (!ST) { return; }
    var b = $('cr-st-obre'), fa = Date.now() - volStories;
    volStories = 0;
    if (!b) {
      if (!mqApp.matches) { return; }
      b = document.createElement('button'); b.type = 'button'; b.id = 'cr-st-obre'; b.className = 'm-comparteix cr-st-obre';
      b.innerHTML = SVG.play + '<span>' + esc(ST.obre) + '</span>';
      var fm = $('cr-film'); fm.parentNode.insertBefore(b, fm);
    }
    b.hidden = false; b.removeAttribute('aria-busy');
    b.onclick = function () { obreStories(ACT, true); };
    if (fa < 15000 && mqApp.matches) { obreStories(c, true); }      // ja s'havia tocat, abans que arribessin les dades
  }
  function frameDe(x) {
    return cataleg().then(function (cat) {
      var dia = x.imatge, f = compostDe(cat, x) || cat.fotos.filter(function (x) { return x.d === dia && !x.s; })[0] || cat.fotos.filter(function (x) { return x.d === dia; })[0];
      return f ? { fons: cat.fons, f: f, ratio: cat.ratio } : null;
    }).catch(function () { return null; });
  }
  function corba(s, im) {
    if (!s || s.length < 2) { return ''; }
    var t0 = Date.parse(s[0][0]), t1 = Date.parse(s[s.length - 1][0]) || t0 + 1, mx = Math.max.apply(null, s.map(function (p) { return p[1]; })) || 1;
    var W = 320, H = 190, x = function (d) { return 6 + (Date.parse(d) - t0) / (t1 - t0 || 1) * (W - 12); }, y = function (v) { return H - 8 - v / mx * (H - 24); };
    var pts = s.map(function (p) { return x(p[0]).toFixed(1) + ',' + y(p[1]).toFixed(1); });
    var cur = s.filter(function (p) { return p[0] === im; })[0];
    return '<svg class="cr-st-corba" viewBox="0 0 ' + (W + 4) + ' ' + (H + 10) + '" aria-hidden="true">' +
      '<path d="M' + pts[0].split(',')[0] + ',' + (H - 8) + ' L' + pts.join(' L') + ' L' + pts[pts.length - 1].split(',')[0] + ',' + (H - 8) + ' Z" fill="rgba(90,162,255,.22)"/>' +
      '<polyline points="' + pts.join(' ') + '" fill="none" stroke="#5aa2ff" stroke-width="2.5" stroke-linejoin="round"/>' +
      (cur ? '<circle cx="' + x(cur[0]).toFixed(1) + '" cy="' + y(cur[1]).toFixed(1) + '" r="6" fill="#fff" stroke="#5aa2ff" stroke-width="3"/>' +
        '<text x="' + (x(cur[0]) > W / 2 ? x(cur[0]) - 12 : x(cur[0]) + 12).toFixed(1) + '" y="' + Math.max(16, y(cur[1]) - 14).toFixed(1) + '" fill="#fff" stroke="#06101f" stroke-width="5" stroke-linejoin="round" paint-order="stroke" font-size="15" font-weight="700" text-anchor="' + (x(cur[0]) > W / 2 ? 'end' : 'start') + '">' + esc(nf(cur[1])) + '\u00a0km²</text>' : '') +
      '<text x="6" y="' + (H + 6) + '" fill="#8a98ad" font-size="11">' + esc(data(s[0][0])) + '</text><text x="' + (W - 6) + '" y="' + (H + 6) + '" fill="#8a98ad" font-size="11" text-anchor="end">' + esc(data(s[s.length - 1][0])) + '</text></svg>';
  }
  // Les estacions on més ha canviat el gruix mesurat (x.gruix.est, de scripts/gruix_estacions.py): fins a tres que pugen i tres que baixen,
  // les mateixes que diu el text. Les cròniques d'abans del 28-12-2026 no en porten la llista.
  function barresGruix(est) {
    var v = (est || []).map(function (e) { return { n: e[1].replace(/^el /, ''), d: e[3] - e[2] }; });
    v = v.filter(function (e) { return e.d >= 3; }).slice(0, 3).concat(v.filter(function (e) { return e.d <= -3; }).slice(-3));
    if (!v.length) { return ''; }
    var mx = Math.max.apply(null, v.map(function (e) { return Math.abs(e.d); }));
    return '<div class="cr-st-zb cr-st-gb">' + v.map(function (e) {
      return '<span>' + esc(e.n) + '</span><i><b' + (e.d < 0 ? ' class="baixa"' : '') + ' style="width:' + (Math.abs(e.d) / mx * 100).toFixed(1) + '%"></b></i><em>' + (e.d < 0 ? '\u2212' : '+') + Math.abs(e.d) + '\u00a0cm</em>';
    }).join('') + '</div>';
  }
  function histories(c, fr) {
    var x = c.xifres || {}, ps = c.paragrafs[LANG] || c.paragrafs.ca, tp = c.tipus || [], v = [];
    var nE = notaDe(x), curt = function (d) { return ' · ' + data(d).replace(/ /g, '\u00a0'); };
    var titol = txt(c.titol), tdel = /([+\u2212-])\s?\d[\d.,\u00a0]*\s?km²/.test(titol);
    var mapa = fr ? '<div class="cr-st-mapa" style="--ratio:' + esc(fr.ratio) + '"><img class="cr-st-f" src="' + esc(fr.fons) + '" alt=""><img src="' + esc(fr.f.f) + '" alt=""><span>' + (fr.f.est ? peuMapa(fr.f) : esc(ST.img.replace('{0}', data(fr.f.d, true)))) + '</span></div>' : '';
    // Temps per llegir-la: 280 ms per paraula (unes 215 per minut) i dos segons i mig per situar-se
    var temps = function (t) { return Math.max(6500, 2500 + t.split(/\s+/).length * 280); };
    v.push({ dur: temps(titol + (nE ? ' ' + nE.frase : '')), html: mapa + '<p class="cr-st-et">' + esc(setm(c.data)) + '</p><h2 class="cr-st-tit">' + delta(esc(titol)) + '</h2>' + (nE ? '<p class="cr-st-sub">' + esc(fr && fr.f.est ? peuCompost(x).split('. ')[0] + '.' : nE.frase) + '</p>' : '') + '<p class="cr-st-toca">' + esc(ST.toca) + '</p>' });
    ps.forEach(function (p, i) {
      var t = tp[i], vis = '', et = '';
      if (t === 'setmana' && nE && x.est.km2 != null) {
        // Dues xifres de dies diferents, cadascuna amb el seu; mai sumades
        vis = '<div class="cr-st-duo">' + [[x.est.km2, ST.est, x.est.data], [x.km2, ST.tot, x.imatge]].map(function (q) {
          return '<div><div class="cr-st-gran">' + esc(nf(q[0])) + '<small>km²</small></div><div class="cr-st-sub">' + esc(q[1] + curt(q[2])) + '</div></div>';
        }).join('') + '</div>';
      } else if (t === 'setmana' && x.km2 != null) {
        vis = '<div class="cr-st-gran">' + esc(nf(x.km2)) + '<small>' + esc(ST.km2) + '</small></div>' +
          (x.pct != null ? '<div class="cr-st-sub">' + esc(pctTxt(x.pct)) + '\u00a0% ' + esc(ST.terr) + '</div>' : '');
        if (tdel && x.dif_km2 != null) { vis += '<div class="cr-st-sub">' + delta((x.dif_km2 > 0 ? '+' : '\u2212') + nf(Math.abs(x.dif_km2)) + '\u00a0km²') + '</div>'; }
      } else if (t === 'zones' && x.zones) {
        et = ST.zones;
        var ez = nE ? x.est.zones : {}, grup = function (est) {
          return ZKEY.map(function (k, j) { var q = ez[k] ? est && { p: ez[k].pct_nevat } : !est && x.zones[k] && { p: x.zones[k].pct }; return q && q.p != null ? { n: ST.ZN[j], p: q.p } : null; })
            .filter(Boolean).sort(function (a, b) { return b.p - a.p; });
        };
        var dia = function (d) { return nE ? '<div class="cr-st-zd">' + esc(data(d)) + '</div>' : ''; };
        var files = function (zs, d) { return !zs.length ? '' : dia(d) + zs.map(function (z) { return '<span>' + esc(z.n) + '</span><i><b style="width:' + Math.min(100, z.p).toFixed(1) + '%"></b></i><em>' + esc(pctTxt(z.p)) + '\u00a0%</em>'; }).join(''); };
        vis = '<div class="cr-st-zb">' + (nE ? files(grup(true), x.est.data) : '') + files(grup(false), x.imatge) + '</div>';
      } else if (t === 'habitual' && x.habitual && x.habitual.pct != null) {
        var h = x.habitual.pct, dH = nE || (x.habitual.dia && x.habitual.dia !== x.imatge) ? curt(x.habitual.dia || x.imatge) : '';
        var pT = window.posicioText && x.habitual.lloc ? window.posicioText({ lloc: x.habitual.lloc, de: x.habitual.de }) : null, hT = esc(String(h)) + '\u00a0%';
        vis = (pT ? '<div class="cr-st-gran">' + esc(pT.curt) + '</div><div class="cr-st-sub">' + esc(pT.que) + '</div><div class="cr-st-sub">' + hT + ' ' + esc(ST.hab + dH) + '</div>'
          : '<div class="cr-st-gran">' + hT + '</div><div class="cr-st-sub">' + esc(ST.hab + dH) + '</div>') +
          '<div class="cr-st-hb"><b style="width:' + Math.min(100, h / 2).toFixed(1) + '%"></b><i></i></div><small><span>0\u00a0%</span><span>100\u00a0% · ' + esc(ST.normal) + '</span><span>200\u00a0%</span></small>';
      } else if (t === 'gruix' && x.gruix) {
        et = ST.gruix;
        vis = '<div class="cr-st-gran">' + esc(nf(x.gruix.cm)) + '<small>cm</small></div><div class="cr-st-sub">' + esc(ST.gruixD.replace('{0}', x.gruix.n)) + '</div>' + barresGruix(x.gruix.est);
      } else if (t === 'gruix_cims' && x.gruix_cims) {
        et = ST.gcims;
        var gc = Object.keys(x.gruix_cims.cims).map(function (k) { return x.gruix_cims.cims[k].v; });
        vis = [['puja', 1], ['baixa', -1]].map(function (q) {
          var n = gc.filter(function (u) { return u != null && u * q[1] > 0; }).length;
          return n ? '<div><div class="cr-st-gran">' + n + '<small>' + esc(ST.de) + ' ' + gc.length + '</small></div><div class="cr-st-sub">' + esc(ST[q[0]]) + '</div></div>' : '';
        }).join('');
        vis = vis ? '<div class="cr-st-duo">' + vis + '</div>' : '<div class="cr-st-sub">' + esc(ST.clar) + '</div>';
      } else if (t === 'cota') { et = ST.cota; vis = SVG.cota; }
      else if (t === 'cims') { et = ST.cims; vis = SVG.cims; }
      else if (t === 'aigua') { et = ST.aigua; vis = SVG.aigua; }
      v.push({ dur: temps(p), html: (et ? '<p class="cr-st-et">' + esc(et) + (t === 'aigua' || t === 'gruix_cims' ? '<span class="cr-st-beta">BETA</span>' : '') + '</p>' : '') +
        (vis ? '<div class="cr-st-vis">' + vis + '</div>' : '') + '<p class="cr-st-text">' + esc(p) + '</p>' });
    });
    var i = index.findIndex(function (e) { return e.data === c.data; }), ant = i >= 0 && i < index.length - 1 ? index[i + 1].data : null;
    v.push({ dur: 0, fi: true, ant: ant, html: '<p class="cr-st-et">' + esc(ST.temp) + '</p>' + corba(c.serie, x.imatge) +
      '<div class="cr-st-bots"><button type="button" class="pri" data-acc="llegeix">' + esc(ST.sencera) + '</button>' +
      (ant ? '<button type="button" data-acc="ant">' + esc(ST.ant) + '</button>' : '') + '</div>' });
    return v;
  }
  // «obrint»: amb la xarxa lenta, un segon toc n'obria dues, i la de sota no es podia tancar. El mapa s'espera quatre segons; després, sense
  // («obrint» és la data de la crònica). Si mentrestant s'ha triat una altra setmana, les d'aquesta ja no s'obren
  var obrint = null;
  function obreStories(c, nou) {
    if (obrint === c.data || c.data !== demanada) { return; }
    obrint = c.data;
    if (STO) { tancaStories(true); }
    var bo = $('cr-st-obre');
    if (bo) { bo.setAttribute('aria-busy', 'true'); }
    estilStories();
    Promise.race([frameDe(c.xifres || {}), new Promise(function (ok) { setTimeout(ok, 4000, null); })]).then(function (fr) {
      if (obrint !== c.data) { return; }
      obrint = null;
      if (bo) { bo.removeAttribute('aria-busy'); }
      if (c.data !== demanada) { return; }
      var sl = histories(c, fr), el = document.createElement('div');
      el.className = 'cr-st'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('translate', 'no');
      el.setAttribute('aria-label', txt(c.titol));
      el.innerHTML = '<div class="cr-st-barres">' + sl.map(function () { return '<i><b></b></i>'; }).join('') + '</div>' +
        '<div class="cr-st-cap"><span>' + esc(setm(c.data, true)) + '</span><button type="button" class="cr-st-x cr-st-p"></button><button type="button" class="cr-st-x cr-st-t" aria-label="' + esc(ST.tanca) + '">' + SVG.tanca + '</button></div>' +
        '<div class="cr-st-sl" aria-live="polite"></div>';
      document.body.appendChild(el);
      STO = { el: el, sl: sl, i: -1, c: c, focus: document.activeElement, url: location.href, atur: false,
        // La resta de la pàgina, fora de l'abast del tabulador i del lector de pantalla mentre són obertes
        fora: Array.prototype.filter.call(document.body.children, function (e) { return e !== el && !e.inert && !/^(SCRIPT|STYLE)$/.test(e.tagName); }) };
      STO.fora.forEach(function (e) { e.inert = true; });
      document.documentElement.style.overflow = 'hidden';
      if (nou) { try { history.pushState({ crst: 1 }, ''); STO.hist = true; } catch (e) {} }
      else if (history.state && history.state.crst) { STO.hist = true; }
      var bars = el.querySelectorAll('.cr-st-barres i');
      Array.prototype.forEach.call(bars, function (b) { b.querySelector('b').addEventListener('animationend', function () { if (!quiet && STO && STO.el === el) { mou(1); } }); });
      el.querySelector('.cr-st-t').addEventListener('click', function (e) { e.stopPropagation(); surt(); });
      el.querySelector('.cr-st-p').addEventListener('click', function (e) { e.stopPropagation(); commuta(); });
      gestos(el);
      mostra(0);
      el.querySelector('.cr-st-t').focus({ preventScroll: true });
    });
  }
  // Atura o continua el pas automàtic (el botó, o la barra d'espai)
  function commuta() { if (STO && !quiet) { STO.atur = !STO.atur; botoAtura(); } }
  function botoAtura() {
    var b = STO.el.querySelector('.cr-st-p');
    STO.el.classList.toggle('pausa', STO.atur);
    b.innerHTML = STO.atur ? SVG.continua : SVG.atura; b.setAttribute('aria-label', STO.atur ? ST.continua : ST.atura);
    b.hidden = quiet || !STO.sl[STO.i].dur;      // l'última, i amb «reduir moviment» totes, no passen soles
  }
  function mostra(i) {
    var s = STO; if (!s) { return; }
    i = Math.max(0, Math.min(s.sl.length - 1, i)); s.i = i;
    var h = s.sl[i], cont = s.el.querySelector('.cr-st-sl');
    compon();
    cont.classList.remove('entra'); void cont.offsetWidth; cont.classList.add('entra');
    cont.setAttribute('aria-label', ST.story.replace('{0}', i + 1).replace('{1}', s.sl.length));
    Array.prototype.forEach.call(s.el.querySelectorAll('.cr-st-barres i'), function (b, j) {
      b.className = j < i ? 'fet' : j === i ? (h.dur ? 'ara' : 'fet') : '';
      if (j === i && h.dur) { b.style.setProperty('--dur', h.dur + 'ms'); var bb = b.querySelector('b'); bb.style.animation = 'none'; void bb.offsetWidth; bb.style.animation = ''; }
    });
    botoAtura();
  }
  // El contingut de la història d'ara, ajustat a la pantalla (també quan es gira el mòbil: la barra de temps continua)
  function compon() {
    var s = STO, h = s.sl[s.i], cont = s.el.querySelector('.cr-st-sl');
    cont.classList.remove('just', 'corre'); cont.innerHTML = h.html; cont.classList.toggle('mig', !h.fi); cont.scrollTop = 0; s.w = window.innerWidth;
    // Paràgrafs llargs en pantalles petites: la lletra s'encongeix una mica fins que hi cap (no hi ha scroll a les stories)
    var tx = cont.querySelector('.cr-st-text'), mida = 1.12;
    function encongeix() { while (tx && cont.scrollHeight > cont.clientHeight + 1 && mida > 0.86) { mida -= 0.04; tx.style.fontSize = mida.toFixed(2) + 'rem'; } }
    encongeix();
    // Si encara no hi cap, es treuen les barres d'estacions (el text ja diu les mateixes xifres) i la lletra torna a créixer fins on pugui
    if (cont.scrollHeight > cont.clientHeight + 1) { cont.classList.add('just'); }
    // En una pantalla molt baixa, també les de les zones. I si ni així, es pot desplaçar
    ['.cr-st-gb', '.cr-st-zb'].forEach(function (q) {
      var b = tx && cont.classList.contains('just') && cont.querySelector(q);
      if (b && (q === '.cr-st-gb' || cont.scrollHeight > cont.clientHeight + 1)) { b.remove(); mida = 1.12; tx.style.fontSize = ''; encongeix(); }
    });
    if (cont.scrollHeight > cont.clientHeight + 1) { cont.classList.add('corre'); }
    Array.prototype.forEach.call(cont.querySelectorAll('[data-acc]'), function (b) {
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        if (b.getAttribute('data-acc') === 'llegeix') { surt(function () {      // ha demanat llegir-la sencera: els paràgrafs plegats al mòbil (comu.js), oberts
          var t = $('cr-cos');
          Array.prototype.forEach.call(t.querySelectorAll('.plega-boto[aria-expanded="false"]'), function (q) { q.click(); });
          t.tabIndex = -1; t.focus({ preventScroll: true }); t.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }); }
        else {
          // «Enrere» mentre la setmana anterior encara arriba: l'entrada de les stories ja s'ha gastat, i en tancar-les se sortiria de la pàgina
          var ant = h.ant, hi = STO.hist, enrere = false, bo = $('cr-st-obre'), pop = function () { enrere = true; if (bo) { bo.removeAttribute('aria-busy'); } };
          tancaStories(true);
          window.addEventListener('popstate', pop);
          if (bo) { bo.setAttribute('aria-busy', 'true'); }
          obre(ant, false, function (c2) {
            window.removeEventListener('popstate', pop);
            if (enrere) { return; }
            if (hi) { try { history.replaceState({ crst: 1 }, '', location.href); } catch (er) {} }
            obreStories(c2, false);
          });
        }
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
    s.fora.forEach(function (e) { e.inert = false; });
    var fi = function () { s.el.remove(); if (s.despres) { s.despres(); } else if (s.focus && s.focus.focus) { s.focus.focus({ preventScroll: true }); } };
    if (directe || quiet) { fi(); } else { s.el.classList.add('surt'); setTimeout(fi, 260); }
  }
  window.addEventListener('popstate', function () { if (STO) { var u = STO.url; tancaStories(); if (u && u !== location.href) { try { history.replaceState(history.state, '', u); } catch (e) {} } } });
  document.addEventListener('keydown', function (e) {
    if (!STO) { return; }
    if (e.key === 'Escape') { e.preventDefault(); surt(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); mou(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); mou(-1); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { STO.el.querySelector('.cr-st-sl').scrollBy(0, e.key === 'ArrowDown' ? 60 : -60); }
    else if (e.key === ' ' && !(e.target.closest && e.target.closest('button'))) { e.preventDefault(); commuta(); }
  });
  var giraT;
  window.addEventListener('resize', function () { clearTimeout(giraT); giraT = setTimeout(function () {
    var c = STO && STO.el.querySelector('.cr-st-sl');
    // La barra del navegador que entra o surt no fa refer res, si tot continua cabent-hi
    if (c && (STO.w !== window.innerWidth || c.scrollHeight > c.clientHeight + 1 || c.classList.contains('just'))) { compon(); }
  }, 120); });
  function gestos(el) {
    var x0, y0, t0, llarg, prem = null;
    el.addEventListener('pointerdown', function (e) {
      if (e.target.closest('button')) { return; }
      clearTimeout(prem);      // un segon dit: el temps del primer ja no l'ha d'aturar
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
      var segueix = function () { el.classList.toggle('pausa', !!(STO && STO.atur)); };      // aturada amb el botó, s'hi queda
      if (e.type === 'pointercancel') { segueix(); return; }
      if (dy > 90 && dy > Math.abs(dx)) { surt(); return; }
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) { mou(dx < 0 ? 1 : -1); return; }
      if (llarg || Date.now() - t0 > 500) { segueix(); return; }
      if (Math.abs(dx) < 12 && Math.abs(dy) < 12) { mou(e.clientX < w * 0.3 ? -1 : 1); }
    };
    el.addEventListener('pointerup', fi);
    el.addEventListener('pointercancel', fi);
    el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  // Chart.js i grafics.js (les etiquetes text/tard de la pàgina) s'executen en acostar-se al gràfic, o quan la pàgina ja fa
  // una estona que és tranquil·la (per si s'imprimeix sense haver baixat): al principi prenien la connexió al mapa
  var GRAF = null;
  (function () {
    var fet = false, el = $('cr-grafic');
    function va() {
      if (fet) { return; }
      fet = true;
      Array.prototype.reduce.call(document.querySelectorAll('script[type="text/tard"]'), function (p, t) {
        return p.then(function () {
          return new Promise(function (ok, ko) { var s = document.createElement('script'); s.src = t.getAttribute('src'); s.onload = ok; s.onerror = ko; document.head.appendChild(s); });
        });
      }, Promise.resolve()).catch(function () {}).then(function () { if (GRAF && window.Chart) { var c = GRAF; GRAF = null; grafic(c); } });
    }
    if (window.Chart) { return; }
    if (!('IntersectionObserver' in window)) { va(); return; }
    var io = new IntersectionObserver(function (es) { if (es.some(function (e) { return e.isIntersecting; })) { io.disconnect(); va(); } }, { rootMargin: '600px 0px' });
    io.observe(el);
    var tard = function () { setTimeout(function () { (window.requestIdleCallback || setTimeout)(va, { timeout: 4000 }); }, 2500); };
    if (document.readyState === 'complete') { tard(); } else { window.addEventListener('load', tard); }
    window.addEventListener('beforeprint', va);
  })();
  function grafic(c) {
    var s = c.serie || [];
    GRAF = null;      // el d'una altra setmana, que encara esperava Chart.js
    $('cr-grafic').hidden = s.length < 2;
    if (s.length < 2) { return; }
    if (!window.Chart) { GRAF = c; return; }
    var f = fosc(), col = f ? '#9aabc2' : '#5b6475', gr = f ? 'rgba(154,171,194,.15)' : 'rgba(91,100,117,.12)', blau = f ? '#5aa2ff' : '#1f6feb';
    var im = c.xifres && c.xifres.imatge;
    // Eix x en dies reals (no categories): entre imatges hi pot haver 3 dies o 2 setmanes, i la corba ho ha de mostrar
    var t0 = Date.parse(s[0][0]), dia = function (d) { return Math.round((Date.parse(d) - t0) / 864e5); };
    var dades = {
      datasets: [{ label: 'Superfície nevada (km²)', data: s.map(function (p) { return { x: dia(p[0]), y: p[1], d: p[0] }; }), borderColor: blau, backgroundColor: blau + '22', fill: true, cubicInterpolationMode: 'monotone', clip: 9,   // el punt de l'última imatge no surt tallat
        pointRadius: s.map(function (p) { return p[0] === im ? 6 : 3; }), pointBackgroundColor: s.map(function (p) { return p[0] === im ? blau : '#fff'; }), pointBorderColor: blau, pointBorderWidth: 2 }] };
    var opts = { maintainAspectRatio: false, animation: false, layout: { padding: { left: 6, right: 16 } }, plugins: { legend: { display: false },
        tooltip: { callbacks: { title: function (it) { return L.imatge + ' · ' + data(it[0].raw.d); }, label: function (x) { return nf(x.raw.y) + '\u00a0km²'; } } } },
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
    if (!ix.length) {
      ['cr-film', 'cr-titol', 'cr-pdf', 'cr-rec-lloc', 'cr-st-obre', 'cr-correccio', 'cr-grafic'].forEach(function (id) { if ($(id)) { $(id).hidden = true; } });
      $('cr-data').textContent = L.cap; $('cr-arxiu').innerHTML = ''; return;
    }
    $('cr-arxiu').innerHTML = ix.map(function (e) {
      return '<li><a href="#' + e.data + '" data-dia="' + e.data + '"><span class="cr-arxiu-data">' + esc(data(e.data, true)) + '</span> ' + delta(esc(txt(e.titol))) + '</a></li>';
    }).join('');
    $('cr-arxiu').setAttribute('translate', 'no');
    Array.prototype.forEach.call(document.querySelectorAll('#cr-arxiu a'), function (a) {
      a.addEventListener('click', function (ev) { ev.preventDefault(); obre(a.getAttribute('data-dia'), true); });
    });
    window.addEventListener('hashchange', function () {   // enllaç d'una altra setmana amb la pàgina ja oberta
      // Sense #, l'última (enrere després d'obrir-ne una de passada). Si ja és la que es veu, no es torna a demanar
      var d = location.hash.slice(1) || ix[0].data;
      if (d !== demanada && ix.some(function (e) { return e.data === d; })) { obre(d, !!location.hash); }
    });
    // Els últims avisos porten a la crònica de la seva setmana: com l'arxiu, sense tornar a carregar la pàgina. Si és la que ja es veu,
    // l'adreça pot no canviar i no hi hauria «hashchange»
    $('av-darrers').addEventListener('click', function (ev) {
      var a = ev.target.closest('a'), d = a && a.host === location.host && a.pathname === location.pathname && a.hash.slice(1);
      if (!d || ev.ctrlKey || ev.metaKey || ev.shiftKey || !ix.some(function (e) { return e.data === d; })) { return; }
      ev.preventDefault(); obre(d, true);
    });
    var h = location.hash.slice(1);
    obre(ix.some(function (e) { return e.data === h; }) ? h : ix[0].data, false);
  }).catch(function () { errada(); $('cr-arxiu').innerHTML = ''; });

  $('cr-copia').addEventListener('click', function () {
    var u = $('cr-rss').href, b = this;   // el canal de l'idioma de la pàgina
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
  var M = { ca: { cap: 'Encara no s\'ha enviat cap avís.', copiat: 'Copiat', ko: 'No s\'han pogut carregar els avisos. Torna-ho a provar més tard.' }, es: { cap: 'Aún no se ha enviado ningún aviso.', copiat: 'Copiado', ko: 'No se han podido cargar los avisos. Vuelve a intentarlo más tarde.' }, en: { cap: 'No alerts have been sent yet.', copiat: 'Copied', ko: 'The alerts could not be loaded. Try again later.' } }[LANG];
  var llista = document.getElementById('av-darrers');
  if (!llista) { return; }
  // La xifra i la unitat, sempre juntes («−234 km²» no es parteix entre dues línies)
  function esc(s) { return String(s).replace(/(\d) (?=(?:%|km²|km\/h|km|m|cm|mm|hm³|h|°C)(?![\wà-ú²³]))/g, '$1\u00a0').replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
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
  // Dilluns de la setmana de l'avís: la data de la seva crònica
  function dilluns(d) { var x = new Date(String(d).slice(0, 10) + 'T12:00:00Z'); if (isNaN(x)) { return ''; } x.setUTCDate(x.getUTCDate() - (x.getUTCDay() + 6) % 7); return x.toISOString().slice(0, 10); }
  fetch('dades/avisos.json').then(function (r) { return r.json(); }).then(function (d) {
    if (d.tema) { tema = posaTema(d.tema); natiu(d.tema + '-' + LANG); } else { natiu(tema); }
    var v = d.darrers || [];
    llista.innerHTML = v.length ? v.map(function (a) {
      var quan = new Date(a.data), dia = isNaN(quan) ? '' : quan.toLocaleDateString(LOC, { day: 'numeric', month: 'long', year: 'numeric' });
      var t = (a.titol && (a.titol[LANG] || a.titol.ca)) || '';
      var u = (a.click && (a.click[LANG] || a.click.ca)) || '#';
      if (a.tipus === 'cronica' && /cronica\.html$/.test(u) && dilluns(a.data)) { u += '#' + dilluns(a.data); }   // la crònica d'aquella setmana, no l'última
      var x = (a.text && (a.text[LANG] || a.text.ca)) || '';
      return '<li><a href="' + esc(u) + '"><span class="cr-arxiu-data">' + esc(dia) + '</span> ' + esc(t) + (x ? '<span class="av-text">' + esc(x) + '</span>' : '') + '</a></li>';
    }).join('') : '<li class="carregant">' + M.cap + '</li>';
    llista.setAttribute('translate', 'no');
  }).catch(function () { llista.innerHTML = '<li class="carregant">' + M.ko + '</li>'; llista.setAttribute('translate', 'no'); natiu(tema); });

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
      racoSi: '{0} · quan nevi a {1}', racoFora: '{0} · fora de les zones amb avisos',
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
      racoSi: '{0} · cuando nieve en {1}', racoFora: '{0} · fuera de las zonas con avisos',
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
      racoSi: '{0} · when it snows in {1}', racoFora: '{0} · outside the zones with alerts',
      prova: 'Send me a test alert', provant: 'Sending a test alert… (it may take a few seconds)',
      provaT: 'Test alert', provaM: 'If you can see this, Snow in Numbers alerts work on this device.',
      provaOk: '✓ It arrived: alerts work on this device.',
      provaTemps: 'It didn\'t arrive within 45 seconds. Check that notifications aren\'t muted (Do Not Disturb or battery saver) and try again.',
      provaXarxa: 'Couldn\'t send the test: the alert service doesn\'t accept messages from the website. Alerts themselves may still arrive.',
      provaServ: 'Couldn\'t send the test. Please try again later.' }
  }[LANG];
  function fw(t) { var a = arguments; t = t.replace(/\{(\d)\}/g, function (m, k) { return a[Number(k) + 1]; }); return window.elsDies ? window.elsDies(t) : t; }   // «de l'1 de gener», no «del 1» (comu.js)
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
