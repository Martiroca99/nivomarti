// A la muntanya: «La neu als parcs naturals» (#parcs), un plec dins «Estacions, cims i rutes».
// Dades: dades/parcs.json (scripts/parcs.py, sense Earth Engine), amb la mateixa imatge i els mateixos km² que la portada.
// Només es baixa en obrir el plec (o si l'adreça ja hi porta).
(function () {
  'use strict';
  var plec = document.getElementById('parcs');
  if (!plec) { return; }
  var LANG = (document.documentElement.lang || 'ca').slice(0, 2);
  // Les frases es munten aquí en cada idioma, com a fusio.js
  var T = {
    ca: { loc: 'ca-ES', cap: ['Parc', 'Neu', 'A la mateixa data, altres temporades', 'Neu per altitud'],
      noms: {}, mes: '{0} amb més neu', menys: '{0} amb menys', semb: '{0} de semblants', semb1: '{0} de semblant', mitj: 'mitjana, {0}\u00a0km²',
      totesMes: 'Totes ({0}) tenien més neu', totesMenys: 'Totes ({0}) tenien menys neu', poques: 'Encara no es pot comparar',
      ambit: 'Es calcula el {0}\u00a0% del parc; la resta és fora de les zones del web', tapat: '{0}\u00a0% tapat per núvols, estimat', nuvol: 'Massa núvols a l\'última imatge',
      m: '{0}–{1}\u00a0m', sobre: 'més de {0}\u00a0m', imatgeTot: 'Imatge Sentinel-2 del {0}.', tapatEst: 'A la del {0}, els núvols el tapaven', imatge: 'Imatge Sentinel-2 del {0}, la mateixa que el mapa de la portada.', imatgeVella: 'Imatge Sentinel-2 del {0}; el mapa de la portada ja és del {1}.', est: 'Imatge del {0}, més recent', error: 'No s\'han pogut carregar les dades dels parcs.' },
    es: { loc: 'es-ES', cap: ['Parque', 'Nieve', 'En la misma fecha, otras temporadas', 'Nieve por altitud'],
      noms: { aiguestortes: 'Parque Nacional de Aigüestortes i Estany de Sant Maurici', 'aiguestortes-periferica': 'Zona periférica del Parque Nacional de Aigüestortes', 'alt-pirineu': 'Parque Natural del Alt Pirineu', 'cadi-moixero': 'Parque Natural del Cadí-Moixeró', 'ter-freser': 'Parque Natural de las Capçaleres del Ter i del Freser', pedraforca: 'Paraje Natural del Macizo del Pedraforca' },
      mes: '{0} con más nieve', menys: '{0} con menos', semb: '{0} parecidas', semb1: '{0} parecida', mitj: 'media, {0}\u00a0km²',
      totesMes: 'Todas ({0}) tenían más nieve', totesMenys: 'Todas ({0}) tenían menos nieve', poques: 'Aún no se puede comparar',
      ambit: 'Se calcula el {0}\u00a0% del parque; el resto queda fuera de las zonas de la web', tapat: '{0}\u00a0% tapado por nubes, estimado', nuvol: 'Demasiadas nubes en la última imagen',
      m: '{0}–{1}\u00a0m', sobre: 'más de {0}\u00a0m', imatgeTot: 'Imagen Sentinel-2 del {0}.', tapatEst: 'En la del {0}, las nubes lo tapaban', imatge: 'Imagen Sentinel-2 del {0}, la misma que el mapa de la portada.', imatgeVella: 'Imagen Sentinel-2 del {0}; el mapa de la portada ya es del {1}.', est: 'Imagen del {0}, más reciente', error: 'No se han podido cargar los datos de los parques.' },
    en: { loc: 'en-GB', cap: ['Park', 'Snow', 'Same date, other seasons', 'Snow by altitude'],
      noms: { aiguestortes: 'Aigüestortes i Estany de Sant Maurici National Park', 'aiguestortes-periferica': 'Aigüestortes National Park buffer zone', 'alt-pirineu': 'Alt Pirineu Natural Park', 'cadi-moixero': 'Cadí-Moixeró Natural Park', 'ter-freser': 'Capçaleres del Ter i del Freser Natural Park', pedraforca: 'Pedraforca Massif Natural Landscape' },
      mes: '{0} with more snow', menys: '{0} with less', semb: '{0} similar', semb1: '{0} similar', mitj: 'mean, {0}\u00a0km²',
      totesMes: 'All {0} had more snow', totesMenys: 'All {0} had less snow', poques: 'Not comparable yet',
      ambit: '{0}\u00a0% of the park is covered; the rest lies outside the zones on this site', tapat: '{0}\u00a0% hidden by clouds, estimated', nuvol: 'Too cloudy in the latest image',
      m: '{0}–{1}\u00a0m', sobre: 'above {0}\u00a0m', imatgeTot: 'Sentinel-2 image of {0}.', tapatEst: 'Hidden by clouds in the {0} one', imatge: 'Sentinel-2 image of {0}, the same one as the home page map.', imatgeVella: 'Sentinel-2 image of {0}; the home page map is already from {1}.', est: 'Image of {0}, more recent', error: 'Could not load the park data.' }
  };
  var L = T[LANG] || T.ca;
  function f(t) { var a = arguments; t = t.replace(/\{(\d)\}/g, function (m, k) { return a[+k + 1]; }); return window.elsDies ? window.elsDies(t) : t; }   // «de l'1 de gener», no «del 1» (comu.js)
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function n(x, d) { return Number(x).toLocaleString(L.loc, { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); }
  function km2(x) { return x < 10 ? n(x, 1) : n(x); }
  function pct(x) { return (x > 0 && x < 1 ? '<\u00a01' : n(x)) + '\u00a0%'; }
  function data(iso) { var p = iso.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).toLocaleDateString(L.loc, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }); }

  function altres(r) {
    if (!r.altres) { return L.poques; }
    var tot = r.mes + r.menys + r.semblants, t;
    if (r.mes === tot) { t = f(L.totesMes, tot); }
    else if (r.menys === tot) { t = f(L.totesMenys, tot); }
    else { t = [[r.mes, L.mes], [r.semblants, r.semblants === 1 ? L.semb1 : L.semb], [r.menys, L.menys]].filter(function (x) { return x[0]; }).map(function (x) { return f(x[1], x[0]); }).join(', '); }
    return t + ' (' + f(L.mitj, km2(r.mitjana_altres)) + ')';
  }
  function fila(r) {
    var notes = [];
    // Parc sencer dins de zones amb una imatge més nova (scripts/parcs.py): la xifra i la data són les d'aquella
    if (r.est) { r = Object.assign({}, r, r.est); notes.push(f(L.est, data(r.data))); }
    else if (r.tapat_est) { notes.push(f(L.tapatEst, data(r.tapat_est))); }
    if (r.pct_ambit < 98) { notes.push(f(L.ambit, n(r.pct_ambit))); }
    if (r.neu_km2 != null && r.pct_no_vist >= 1) { notes.push(f(L.tapat, n(r.pct_no_vist))); }
    var h = '<tr><td><b>' + esc(L.noms[r.id] || r.nom) + '</b>' + (notes.length ? '<small>' + notes.join('. ') + '.</small>' : '') + '</td>';
    if (r.neu_km2 == null) { return h + '<td>–</td><td>' + L.nuvol + '</td><td></td></tr>'; }
    return h + '<td class="pq-neu"><b>' + km2(r.neu_km2) + '\u00a0km²</b> <span>' + pct(r.pct_nevat) + '</span></td><td>' + altres(r) + '</td><td>' +
      r.bandes.filter(function (b) { return b.pct_nevat != null; }).map(function (b) {
        return '<span class="pq-b">' + (b.a ? f(L.m, n(b.de), n(b.a)) : f(L.sobre, n(b.de))) + ' <b>' + pct(b.pct_nevat) + '</b></span>';
      }).join(' ') + '</td></tr>';
  }
  // La sèrie CSV, en l'idioma de la pàgina
  var csv = plec.querySelector('a[download]');
  if (csv && T[LANG]) { csv.setAttribute('href', 'dades/csv/' + LANG + '/neu_parcs_naturals.csv'); }
  var fet = false;
  function carrega() {
    if (fet) { return; }
    fet = true;
    var el = document.getElementById('parcs-taula');
    function j(u) { return fetch(u).then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); }); }
    Promise.all([j('dades/parcs.json'), j('dades/actual.json').catch(function () { return null; })]).then(function (q) {
      var D = q[0], act = q[1] && q[1].data, nota = act === D.data && window.notaEst ? window.notaEst(q[1]) : null;   // el mapa de la portada ja porta l'est nou
      el.setAttribute('translate', 'no');
      el.innerHTML = '<p class="peu">' + (act && act > D.data ? f(L.imatgeVella, data(D.data), data(act)) : nota ? f(L.imatgeTot, data(D.data)) + ' ' + nota.frase : f(L.imatge, data(D.data))) + '</p>' +
        '<div class="taula-wrap"><table class="taula taula-estat pq-taula"><thead><tr>' + L.cap.map(function (c) { return '<th scope="col">' + c + '</th>'; }).join('') + '</tr></thead><tbody>' + D.parcs.map(fila).join('') + '</tbody></table></div>';
    }).catch(function () { fet = false; el.innerHTML = '<p class="carregant error" translate="no">' + L.error + '</p>'; });
  }
  plec.addEventListener('toggle', function () { if (plec.open) { carrega(); } });
  if (plec.open) { carrega(); }
})();
