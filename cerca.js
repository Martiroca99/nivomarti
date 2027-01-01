// Cercador ràpid de tot el web: escrius «Mont» i surten el Montardo, el Mont-roig, el Monteixo, refugis, rutes, zones i
// pàgines. L'obre la lupa de la capçalera (comu.js), la tecla «/» o Ctrl/⌘ K; al mòbil, la lupa de la capçalera, de la
// barra plegada o del full «Més». Tot passa al navegador: l'índex és dades/cerca.json (scripts/cerca.py, cada dia) i el %
// nevat d'avui surt de dades/llocs.json, el mateix fitxer de les fitxes dels cims, estacions i rutes (una sola veritat).
// Sense accents ni majúscules («colomers» troba Colomèrs), per l'inici de qualsevol paraula, i tolera una lletra
// equivocada o girada (dues en paraules llargues). A l'ordinador és una finestreta al mig; al mòbil, una pantalla sencera amb el camp a dalt (el teclat no tapa
// res). «Enrere» la tanca.
(function () {
  if (window.Cerca) { return; }
  var doc = document, html = doc.documentElement;
  var lang = (html.lang || 'ca').slice(0, 2);
  if (['ca', 'es', 'en'].indexOf(lang) < 0) { lang = 'ca'; }
  var LI = { ca: 0, es: 1, en: 2 }[lang];
  var T = {
    ca: { ph: 'Cerca un cim, una estació, un refugi, una ruta…', tanca: 'Tanca', cancel: 'Cancel·la', buit: 'Cap resultat per a «{0}».', buit2: 'Prova amb una altra paraula o només el començament del nom.',
      recents: 'Cercats fa poc', populars: 'Per començar', esborra: 'Esborra', ajuda: '↑↓ per moure\'t · Intro per obrir · Esc per tancar', error: 'No s\'ha pogut carregar el cercador. Torna-ho a provar.',
      curt: 'nevat', nevat: '% de terreny nevat a l\'última imatge clara (Sentinel-2)', mesos: ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'], titol: 'Cercador', resultats: '{0} resultats', resultat: '1 resultat',
      t: { glacera: 'Glacera', cim: 'Cim', estacio: 'Estació d\'esquí', ruta: 'Ruta d\'esquí de muntanya', refugi: 'Refugi', gruix: 'Estació que mesura el gruix', zona: 'Zona nivoclimàtica', pagina: 'Pàgina', seccio: 'Secció', glossari: 'Glossari' },
      g: { glacera: 'Glaceres', cim: 'Cims', estacio: 'Estacions d\'esquí', ruta: 'Rutes d\'esquí de muntanya', refugi: 'Refugis', gruix: 'Gruix de neu mesurat', zona: 'Zones', pagina: 'Pàgines', seccio: 'Seccions', glossari: 'Glossari' } },
    es: { ph: 'Busca una cima, una estación, un refugio, una ruta…', tanca: 'Cerrar', cancel: 'Cancelar', buit: 'Ningún resultado para «{0}».', buit2: 'Prueba con otra palabra o solo el principio del nombre.',
      recents: 'Buscados hace poco', populars: 'Para empezar', esborra: 'Borrar', ajuda: '↑↓ para moverte · Intro para abrir · Esc para cerrar', error: 'No se ha podido cargar el buscador. Vuelve a probar.',
      curt: 'nevado', nevat: '% de terreno nevado en la última imagen despejada (Sentinel-2)', mesos: ['ene.', 'feb.', 'mar.', 'abr.', 'may.', 'jun.', 'jul.', 'ago.', 'sept.', 'oct.', 'nov.', 'dic.'], titol: 'Buscador', resultats: '{0} resultados', resultat: '1 resultado',
      t: { glacera: 'Glaciar', cim: 'Cima', estacio: 'Estación de esquí', ruta: 'Ruta de esquí de montaña', refugi: 'Refugio', gruix: 'Estación que mide el espesor', zona: 'Zona nivoclimática', pagina: 'Página', seccio: 'Sección', glossari: 'Glosario' },
      g: { glacera: 'Glaciares', cim: 'Cimas', estacio: 'Estaciones de esquí', ruta: 'Rutas de esquí de montaña', refugi: 'Refugios', gruix: 'Espesor de nieve medido', zona: 'Zonas', pagina: 'Páginas', seccio: 'Secciones', glossari: 'Glosario' } },
    en: { ph: 'Search for a peak, ski resort, hut, route…', tanca: 'Close', cancel: 'Cancel', buit: 'No results for “{0}”.', buit2: 'Try another word or just the start of the name.',
      recents: 'Recent searches', populars: 'To get started', esborra: 'Clear', ajuda: '↑↓ to move · Enter to open · Esc to close', error: 'The search could not be loaded. Please try again.',
      curt: 'snow', nevat: '% of ground snow-covered in the latest clear image (Sentinel-2)', mesos: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], titol: 'Search', resultats: '{0} results', resultat: '1 result',
      t: { glacera: 'Glacier', cim: 'Peak', estacio: 'Ski resort', ruta: 'Ski touring route', refugi: 'Mountain hut', gruix: 'Snow depth station', zona: 'Snow-climate zone', pagina: 'Page', seccio: 'Section', glossari: 'Glossary' },
      g: { glacera: 'Glaciers', cim: 'Peaks', estacio: 'Ski resorts', ruta: 'Ski touring routes', refugi: 'Mountain huts', gruix: 'Measured snow depth', zona: 'Zones', pagina: 'Pages', seccio: 'Sections', glossari: 'Glossary' } }
  }[lang];
  function fw(t) { var a = arguments; return t.replace(/\{(\d)\}/g, function (m, k) { return a[Number(k) + 1]; }); }
  var nf = function (x) { return Number(x).toLocaleString(lang === 'en' ? 'en-GB' : lang === 'es' ? 'es-ES' : 'ca-ES'); };
  // Arrel del web (cerca.js hi és): serveix igual a les pàgines dels cims (cims/…) i a es/, en/
  var src = (doc.currentScript && doc.currentScript.src) || '';
  var ARREL = src ? new URL('.', src).href : new URL('./', location.href).href;
  var PRE = lang === 'ca' ? '' : lang + '/';
  var SVG = function (d) { return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>'; };
  var IC = {
    glacera: '<path d="M2 19 9 5l4 5 2-3 7 12zM6 11l4 1 1-3m2 1 2 4 3-2"/>',
    lupa: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>',
    cim: '<path d="M2.5 19.5 9 9.5l3.6 5.2 2.2-3 6.7 7.8z"/><path d="m7.3 12.1 1.7.9 1.6-1.2"/>',
    estacio: '<path d="M3 5.5 21 3"/><path d="M12 4.3v5"/><rect x="8" y="9.3" width="8" height="6.5" rx="1.6"/><path d="M8 12.5h8"/><path d="M3 21h18"/>',
    ruta: '<circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M8 18h6.5a3.5 3.5 0 0 0 0-7h-5a3.5 3.5 0 0 1 0-7H16"/>',
    refugi: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 9.6V20h13V9.6"/><path d="M10 20v-5.5h4V20"/>',
    gruix: '<path d="M7 3v18"/><path d="M7 6h3M7 9.5h2M7 13h3"/><path d="M4 21h16.5v-5c-2.5-2-4.5-1.5-6.5-.3-1 .6-2 .8-3 .6"/>',
    zona: '<path d="M4 6.5 9.5 4l5 2.5L20 4v13.5L14.5 20l-5-2.5L4 20z"/><path d="M9.5 4v13.5M14.5 6.5V20"/>',
    pagina: '<path d="M6 3h8.5L19 7.5V21H6z"/><path d="M14 3v5h5"/><path d="M9 12.5h7M9 16h5"/>',
    seccio: '<path d="M9 4 7 20M17 4l-2 16M4.5 9h16M3.5 15h16"/>',
    glossari: '<path d="M4.5 5.5A2.5 2.5 0 0 1 7 3h12.5v15H7a2.5 2.5 0 0 0-2.5 2.5z"/><path d="M4.5 20.5A2.5 2.5 0 0 1 7 18h12.5v3H7"/>',
    rellotge: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'
  };
  // Ordre dels grups quan empaten
  var ORDRE = { cim: 0, estacio: 1, ruta: 2, refugi: 3, gruix: 4, zona: 5, pagina: 6, seccio: 7, glossari: 8, glacera: 9 };
  var POPULARS = ['cims/pica-estats.html', 'cims/puigmal.html', 'estacions/baqueira.html', 'cims/montardo.html', 'rutes/bastiments-vallter.html', 'refugis/colomers.html'];

  // Text sense accents ni majúscules, lletra a lletra (per saber on marcar la coincidència al nom original)
  function plana(c) {
    var n = c.normalize ? c.normalize('NFD').replace(/[̀-ͯ]/g, '') : c;
    n = n.toLowerCase();
    if (n === '·' || n === '’' || n === '\'') { return n === '·' ? '' : '\''; }
    return n.length === 1 ? n : n.charAt(0);
  }
  function norm(s) { var o = ''; for (var i = 0; i < s.length; i++) { o += plana(s.charAt(i)); } return o; }
  function mapa(s) {   // text pla + on comença cada lletra al text original
    var o = '', idx = [];
    for (var i = 0; i < s.length; i++) { var p = plana(s.charAt(i)); if (p) { o += p; idx.push(i); } }
    idx.push(s.length);
    return { t: o, idx: idx };
  }
  var SEP = /[\s\-'().,/«»"“”:;!?]+/;
  function paraules(t) {   // inici de cada paraula al text pla
    var out = [], re = /[^\s\-'().,/«»"“”:;!?]+/g, m;
    while ((m = re.exec(t))) { out.push([m.index, m[0]]); }
    return out;
  }
  // Distància d'edició (amb lletres girades: «pedrafroca») entre el que escrius i el començament d'una paraula
  function osa(a, b) {
    var d = [], i, j;
    for (i = 0; i <= a.length; i++) { d[i] = [i]; }
    for (j = 1; j <= b.length; j++) { d[0][j] = j; }
    for (i = 1; i <= a.length; i++) {
      for (j = 1; j <= b.length; j++) {
        var c = a[i - 1] === b[j - 1] ? 0 : 1;
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) { d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1); }
      }
    }
    return d[a.length][b.length];
  }
  function semblant(tk, w) {   // 1 lletra de marge a partir de 4 lletres; 2 a partir de 8
    var max = tk.length >= 8 ? 2 : 1, millor = 99;
    for (var l = tk.length - max; l <= tk.length + max; l++) { if (l > 0 && l <= w.length) { millor = Math.min(millor, osa(tk, w.slice(0, l))); } }
    if (w.length < tk.length - max) { return false; }
    return millor <= max;
  }

  // ---------- Dades ----------
  var items = null, pct = null, carregant = null;
  function nomIdioma(n) { return typeof n === 'string' ? n : (n[LI] || n[0]); }
  function carrega() {
    if (carregant) { return carregant; }
    var json = function (u) { return fetch(ARREL + u).then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); }); };
    // El % d'avui no ha de frenar el cercador: si arriba més tard, es pinta quan arriba
    json('dades/llocs.json').then(function (d) {
      d = window.llocsVista ? window.llocsVista(d) : d;
      pct = { cim: d.cims || {}, estacio: d.estacions || {}, refugi: d.refugis || {}, ruta: d.rutes || {}, data: d.data };
      if (ui && ui.obert) { pinta(); }
    }).catch(function () {});
    carregant = json('dades/cerca.json').then(function (d) {
      var zn = (d.zones && d.zones[lang]) || [];
      items = [];
      (d.llocs || []).forEach(function (l) {
        var n = nomIdioma(l[1]);
        items.push({ t: l[0], n: n, m: mapa(n), alt: l[2], z: l[3] != null ? zn[l[3]] : null, u: l[4], id: l[5], osm: l[0] === 'refugi' && /#punt=/.test(l[4]) });
      });
      ((d.pagines && d.pagines[lang]) || []).forEach(function (p) {
        items.push({ t: p[0], n: p[1], m: mapa(p[1]), u: p[2], pag: p[3], kp: paraules(norm(p[4] || '')) });   // p[4]: paraules clau (scripts/cerca.py)
      });
      items.forEach(function (it) { it.p = paraules(it.m.t); it.zp = paraules(norm((it.z || '') + ' ' + T.t[it.t] + ' ' + T.g[it.t])); it.href = ARREL + PRE + it.u; });
      return items;
    }).catch(function (e) { carregant = null; throw e; });
    return carregant;
  }

  // ---------- Cerca ----------
  // Puntuació (com més baixa, millor): el nom comença amb el que escrius (paraula sencera abans que mitja) < una paraula del nom comença amb cada paraula
  // escrita < és a dins del nom < coincideix amb la zona o el tipus («refugi», «glossari») < amb una lletra equivocada
  function puntua(it, q, toks) {
    var t = it.m.t, marques = [], s;
    if (t.indexOf(q) === 0) { s = /[a-z0-9]/.test(t.charAt(q.length)) ? 0.5 : 0; marques.push([0, q.length]); } else {
      s = 1;
      for (var k = 0; k < toks.length; k++) {
        var tk = toks[k], trobat = false;
        for (var w = 0; w < it.p.length; w++) { if (it.p[w][1].indexOf(tk) === 0) { marques.push([it.p[w][0], tk.length]); trobat = true; break; } }
        if (!trobat) {
          var i = t.indexOf(tk);
          if (i >= 0 && tk.length >= 3) { marques.push([i, tk.length]); s = Math.max(s, 2); trobat = true; }
        }
        if (!trobat && tk.length >= 3 && it.kp && it.kp.some(function (p) { return p[1].indexOf(tk) === 0; })) { s = Math.max(s, 2.5); trobat = true; }
        if (!trobat && tk.length >= 3 && it.zp.some(function (p) { return p[1].indexOf(tk) === 0; })) { s = Math.max(s, 3); trobat = true; }
        if (!trobat && tk.length >= 4) {
          for (w = 0; w < it.p.length; w++) { if (semblant(tk, it.p[w][1])) { marques.push([it.p[w][0], Math.min(tk.length, it.p[w][1].length)]); s = Math.max(s, 4); trobat = true; break; } }
        }
        if (!trobat) { return null; }
      }
    }
    // Els refugis d'OSM (fora de la llista principal) i el glossari, una mica més avall
    var extra = (it.osm ? 0.3 : 0) + (it.t === 'seccio' || it.t === 'glossari' ? 0.2 : 0);
    return { it: it, s: s + extra, mq: marques };
  }
  function cerca(q) {
    var qn = norm(q).trim().replace(/\s+/g, ' ');
    if (!qn) { return []; }
    var toks = qn.split(SEP).filter(Boolean);
    if (!toks.length) { return []; }
    var r = tria(qn, toks);
    // Una pregunta sencera («hi ha neu a la Molina?»): sense resultats, es repeteix només amb les paraules que diuen el lloc
    if (!r.length) {
      var nets = toks.filter(function (tk) { return tk.length > 1 && BUIDES.indexOf(' ' + tk + ' ') < 0; });
      if (nets.length && nets.length < toks.length) { r = tria(nets.join(' '), nets); }
    }
    return r.slice(0, 40);
  }
  var BUIDES = ' hi ha hay is there are neu nieve snow el la els les los las lo the al als del dels de en to on at in com como how quant quanta cuanta cuanto much per por para for avui hoy today ara ahora now dema manana tomorrow aquest este this dissabte sabado saturday diumenge domingo sunday cap setmana fin semana weekend ';
  // El que s'ha escrit és el nom d'un tipus sencer («cim», «estacions», «ski resort»)?
  function tipusDe(qn) {
    return Object.keys(T.t).filter(function (k) { return [T.t[k], T.g[k]].some(function (n) { n = norm(n); return n.indexOf(qn) === 0 && !/[a-z]/.test(n.charAt(qn.length)); }); });
  }
  function tria(qn, toks) {
    var r = [], tp = tipusDe(qn);
    items.forEach(function (it) { var p = puntua(it, qn, toks); if (p) { r.push(p); } });
    // Si hi ha coincidències pel nom, les de només la zona o amb una lletra equivocada sobren (fan soroll)
    if (r.some(function (x) { return x.s < 3; })) { r = r.filter(function (x) { return x.s < 3 || tp.indexOf(x.it.t) >= 0; }); }
    r.sort(function (a, b) { return a.s - b.s || ORDRE[a.it.t] - ORDRE[b.it.t] || (b.it.alt || 0) - (a.it.alt || 0) || a.it.n.length - b.it.n.length; });
    return r;
  }

  // ---------- Recents ----------
  function recents() { try { return JSON.parse(localStorage.getItem('cerca-recents') || '[]').filter(function (u) { return typeof u === 'string'; }); } catch (e) { return []; } }
  function desaRecent(u) {
    var r = recents().filter(function (x) { return x !== u; }); r.unshift(u);
    try { localStorage.setItem('cerca-recents', JSON.stringify(r.slice(0, 6))); } catch (e) {}
  }

  // ---------- Finestra ----------
  var ui = null, actiu = -1, files = [], anarA = null;
  var mqMobil = window.matchMedia('(max-width: 700px), (pointer: coarse) and (max-height: 500px)');
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function marca(it, mq) {
    if (!mq || !mq.length) { return esc(it.n); }
    var on = [], n = it.n, ix = it.m.idx;
    mq.forEach(function (m) { on.push([ix[m[0]], ix[Math.min(m[0] + m[1], ix.length - 1)]]); });
    on.sort(function (a, b) { return a[0] - b[0]; });
    var o = '', p = 0;
    on.forEach(function (r) { if (r[0] < p) { return; } o += esc(n.slice(p, r[0])) + '<mark>' + esc(n.slice(r[0], r[1])) + '</mark>'; p = r[1]; });
    return o + esc(n.slice(p));
  }
  function meta(it, agrupat) {   // dins d'un grup («Cims», «Refugis»…) el tipus ja hi és: no es repeteix
    var m = agrupat ? [] : [T.t[it.t]];
    if (agrupat && it.t === 'zona') { m.push(T.t[it.t]); }
    if (it.alt) { m.push(nf(it.alt) + ' m'); }
    if (it.z) { m.push(it.z); }
    if (it.pag) { m.push(it.pag); }
    return m.join(' · ');
  }
  function pctDe(it) {
    if (!pct || !it.id || !pct[it.t]) { return null; }
    var x = pct[it.t][it.id];
    return x && x.pct != null ? Math.round(x.pct) : null;
  }
  // El dia de la imatge d'on surt la xifra: no tots els llocs tenen la mateixa (els de l'est poden dur-ne una de més nova, a x.data)
  function diaDe(it) {
    var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(pct[it.t][it.id].data || pct.data || '');
    return m ? Number(m[3]) + '\u00a0' + T.mesos[Number(m[2]) - 1] : '';
  }
  function fila(it, mq, i, agrupat) {
    var p = pctDe(it);
    var dia = p == null ? '' : diaDe(it);
    var pill = p == null ? '' : '<span class="cr-pct" title="' + esc(T.nevat + (dia ? ', ' + dia : '')) + '"><span class="cr-px"><i style="--p:' + Math.max(0, Math.min(100, p)) + '%"></i>' + nf(p) + '\u00a0% ' + T.curt + '</span>' +
      (dia ? '<span class="cr-dia">' + dia + '</span>' : '') + '</span>';
    return '<a class="cr-r" role="option" id="cr-o' + i + '" aria-selected="false" href="' + esc(it.href) + '" data-u="' + esc(it.u) + '">' +
      '<span class="cr-ic cr-' + it.t + '">' + SVG(IC[it.t] || IC.pagina) + '</span>' +
      '<span class="cr-tx"><span class="cr-n">' + marca(it, mq) + '</span><span class="cr-m">' + esc(meta(it, agrupat)) + '</span></span>' + pill + '</a>';
  }
  function pinta() {
    if (!ui) { return; }
    var q = ui.inp.value, h = '', n = 0;
    files = [];
    if (!items) { ui.llista.innerHTML = ''; ui.viu.textContent = ''; return; }
    if (!q.trim()) {
      var perU = {}; items.forEach(function (it) { perU[it.u] = perU[it.u] || it; });
      var rec = recents().map(function (u) { return perU[u]; }).filter(Boolean);
      if (rec.length) {
        h += '<div class="cr-grup" role="presentation"><span>' + T.recents + '</span><button type="button" class="cr-esborra">' + T.esborra + '</button></div>';
        rec.forEach(function (it) { h += fila(it, null, n++); files.push(it); });
      }
      var pop = POPULARS.map(function (u) { return perU[u]; }).filter(function (it) { return it && rec.indexOf(it) < 0; });
      if (pop.length) {
        h += '<div class="cr-grup" role="presentation"><span>' + T.populars + '</span></div>';
        pop.forEach(function (it) { h += fila(it, null, n++); files.push(it); });
      }
      ui.viu.textContent = '';
    } else {
      var r = cerca(q);
      if (!r.length) {
        h = '<div class="cr-buit"><p><b>' + esc(fw(T.buit, q.trim())) + '</b></p><p>' + T.buit2 + '</p></div>';
      } else {
        // Agrupats per tipus, i els grups en l'ordre del seu millor resultat
        var grups = [], perT = {};
        r.forEach(function (x) { if (!perT[x.it.t]) { perT[x.it.t] = []; grups.push(x.it.t); } perT[x.it.t].push(x); });
        grups.forEach(function (g) {
          h += '<div class="cr-grup" role="presentation"><span>' + T.g[g] + '</span></div>';
          perT[g].forEach(function (x) { h += fila(x.it, x.mq, n++, true); files.push(x.it); });
        });
      }
      ui.viu.textContent = r.length === 1 ? T.resultat : fw(T.resultats, r.length);
    }
    ui.llista.innerHTML = h;
    ui.llista.scrollTop = 0;
    actiu = -1;
    if (files.length && q.trim() && !mqMobil.matches) { activa(0, true); } else { ui.inp.removeAttribute('aria-activedescendant'); }
  }
  function activa(i, sense) {
    var els = ui.llista.querySelectorAll('.cr-r');
    if (!els.length) { return; }
    i = (i + els.length) % els.length;
    if (els[actiu]) { els[actiu].setAttribute('aria-selected', 'false'); }
    actiu = i; els[i].setAttribute('aria-selected', 'true');
    ui.inp.setAttribute('aria-activedescendant', els[i].id);
    if (!sense) { els[i].scrollIntoView({ block: 'nearest' }); }
  }

  function construeix() {
    var fons = doc.createElement('div'); fons.className = 'cr-fons';
    var caixa = doc.createElement('div'); caixa.className = 'cr-caixa';
    caixa.setAttribute('role', 'dialog'); caixa.setAttribute('aria-modal', 'true'); caixa.setAttribute('aria-label', T.titol);
    caixa.innerHTML = '<div class="cr-cap"><span class="cr-lupa">' + SVG(IC.lupa) + '</span>' +
      '<input class="cr-inp" type="search" enterkeyhint="go" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" role="combobox" aria-expanded="true" aria-autocomplete="list" aria-controls="cr-llista" placeholder="' + esc(T.ph) + '" aria-label="' + esc(T.ph) + '">' +
      '<button type="button" class="cr-cancel">' + T.cancel + '</button><kbd class="cr-esc" aria-hidden="true">Esc</kbd></div>' +
      '<div class="cr-llista" id="cr-llista" role="listbox" aria-label="' + esc(T.titol) + '"></div>' +
      '<div class="cr-peu" aria-hidden="true">' + T.ajuda + '</div><div class="cr-viu" aria-live="polite"></div>';
    doc.body.appendChild(fons); doc.body.appendChild(caixa);
    var u = { fons: fons, caixa: caixa, inp: caixa.querySelector('.cr-inp'), llista: caixa.querySelector('.cr-llista'), viu: caixa.querySelector('.cr-viu'), obert: false };
    var temps = null;
    u.inp.addEventListener('input', function () { clearTimeout(temps); temps = setTimeout(pinta, items && items.length > 400 ? 60 : 0); });
    u.inp.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); activa(actiu + 1); } else if (e.key === 'ArrowUp') { e.preventDefault(); activa(actiu - 1); } else if (e.key === 'Enter') {
        e.preventDefault();
        var els = u.llista.querySelectorAll('.cr-r'), el = els[actiu >= 0 ? actiu : 0];
        if (el) { segueix(el, e); }
      }
    });
    caixa.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (u.inp.value && doc.activeElement === u.inp && !mqMobil.matches) { u.inp.value = ''; pinta(); } else { tanca(); } }
      if (e.key === 'Tab') {   // el focus no surt de la finestra
        var f = [].filter.call(caixa.querySelectorAll('input, button, a[href]'), function (x) { return x.offsetParent !== null; });
        if (!f.length) { return; }
        if (e.shiftKey && doc.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && doc.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    });
    u.llista.addEventListener('click', function (e) {
      if (e.target.closest('.cr-esborra')) { try { localStorage.removeItem('cerca-recents'); } catch (er) {} pinta(); u.inp.focus(); return; }
      var a = e.target.closest('.cr-r'); if (a) { segueix(a, e); }
    });
    u.llista.addEventListener('mousemove', function (e) {
      var a = e.target.closest('.cr-r'); if (!a) { return; }
      var i = [].indexOf.call(u.llista.querySelectorAll('.cr-r'), a); if (i !== actiu) { activa(i, true); }
    });
    // Al mòbil, en començar a moure la llista s'amaga el teclat (es veuen més resultats)
    u.llista.addEventListener('touchstart', function () { if (doc.activeElement === u.inp) { u.inp.blur(); } }, { passive: true });
    fons.addEventListener('click', function () { tanca(); });
    caixa.querySelector('.cr-cancel').addEventListener('click', function () { tanca(); });
    return u;
  }

  function segueix(a, e) {
    var u = a.getAttribute('data-u');
    if (e && (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1)) { desaRecent(u); return; }   // pestanya nova: el navegador s'encarrega
    if (e) { e.preventDefault(); }
    desaRecent(u);
    anar(a.href);
  }
  // Primer es tanca (treu l'entrada de l'historial que va posar en obrir-se) i després s'hi va: així «enrere», des de la
  // pàgina nova, torna a la pàgina d'on venies i no a la finestra del cercador
  function anar(href) {
    if (history.state && history.state.cerca) {
      anarA = href; history.back();
      setTimeout(function () { if (anarA) { var h = anarA; anarA = null; tancaJa(); salta(h); } }, 450);
    } else { tancaJa(); salta(href); }
  }
  // Si el destí és d'aquesta mateixa pàgina («/» i «/index.html» ho són), no es torna a carregar: només canvia la secció o la zona
  function salta(href) {
    var u = new URL(href, doc.baseURI), net = function (p) { return p.replace(/index\.html$/, ''); }, z = u.hash.match(/zona=([^&]+)/);
    if (!u.hash || u.origin !== location.origin || u.search !== location.search || net(u.pathname) !== net(location.pathname)) { location.href = href; return; }
    location.hash = u.hash;
    if (z && window.obreZona) { window.obreZona(decodeURIComponent(z[1])); }
  }

  var focusAbans = null, yIos = 0, ios = /iP(hone|ad|od)/.test(navigator.userAgent);
  function obre(q) {
    if (!ui) { ui = construeix(); }
    if (ui.obert) { ui.inp.focus(); return; }
    ui.obert = true;
    focusAbans = doc.activeElement;
    html.classList.add('cr-obert');
    if (ios) { yIos = window.scrollY; }
    ui.caixa.classList.toggle('cr-mobil', mqMobil.matches);
    ui.fons.classList.add('si'); ui.caixa.classList.add('si');
    ui.inp.value = q || '';
    ui.inp.focus({ preventScroll: true });
    // El camp provisional de comu.js (perquè l'iPhone obrís el teclat en el mateix toc) ja no cal
    var prov = doc.getElementById('cr-prov'); if (prov) { prov.remove(); }
    // Una entrada a l'historial perquè «enrere» la tanqui. Si ve del full «Més» (que s'ha tancat sense tornar enrere),
    // reaprofita l'entrada del full
    try {
      var st = history.state;
      if (st && st.fa === 1 && !html.classList.contains('fa-obert')) { history.replaceState({ cerca: 1 }, ''); }
      else if (!(st && st.cerca)) { history.pushState({ cerca: 1 }, ''); }
    } catch (e) {}
    if (items) { pinta(); } else {
      ui.llista.innerHTML = '<div class="cr-carrega"><i></i><i></i><i></i></div>';
      carrega().then(pinta).catch(function () {
        ui.llista.innerHTML = '<div class="cr-buit"><p>' + T.error + '</p></div>';
      });
    }
  }
  function tancaJa() {
    if (!ui || !ui.obert) { return; }
    ui.obert = false;
    ui.fons.classList.remove('si'); ui.caixa.classList.remove('si');
    html.classList.remove('cr-obert');
    if (ios && yIos) { window.scrollTo(0, yIos); }
    if (doc.activeElement === ui.inp) { ui.inp.blur(); }
    if (focusAbans && focusAbans.focus && doc.contains(focusAbans) && !mqMobil.matches) { try { focusAbans.focus({ preventScroll: true }); } catch (e) {} }
  }
  function tanca() {
    if (history.state && history.state.cerca) { history.back(); } else { tancaJa(); }
  }
  // Si el destí era dins d'un bloc plegat (glossari), el navegador l'obre però no hi arriba: s'hi va ara que ja té alçada
  function arriba() {
    var el = location.hash && doc.getElementById(location.hash.slice(1)), r = el && el.getBoundingClientRect();
    if (r && (r.height || r.width) && (r.top > window.innerHeight || r.bottom < 0)) { el.scrollIntoView(); }
  }
  window.addEventListener('popstate', function () {
    if (!ui || !ui.obert) { return; }
    tancaJa();
    // El navegador recupera el desplaçament d'abans després del popstate: si el destí és d'aquesta mateixa pàgina, cal esperar
    if (anarA) { var h = anarA; anarA = null; setTimeout(function () { salta(h); setTimeout(arriba, 400); }, 60); }
  });
  // Tornar a la pàgina amb «enrere» des de la memòria del navegador: cap finestra oberta
  window.addEventListener('pageshow', function (e) { if (e.persisted && ui && ui.obert) { tancaJa(); } });

  window.Cerca = { obre: obre, tanca: tanca, carrega: carrega, cerca: function (q) { return carrega().then(function () { return cerca(q).map(function (x) { return x.it; }); }); } };
})();
