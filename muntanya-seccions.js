// A la muntanya: Allaus i condicions (BPA + gruix XEMA). L'Atles és ara a atles.js (Clima i tendències) i Neu i aigua, a hidrologia.js.
// Cada secció es carrega només quan s'hi arriba fent scroll.
(function () {
  'use strict';
  function dEl(a, d) { return window.elDia ? window.elDia(a, d) : a + ' ' + d; }      // «l'11 de gener», no «el 11» (comu.js)
  var SOCRATA = 'https://analisi.transparenciacatalunya.cat/resource/';
  var BPA_API = 'https://bpa.icgc.cat/api/apiext/butlletiglobal?id=512&values=';
  var ICGC = 'https://geoserveis.icgc.cat/servei/catalunya/mapa-base/wmts/';
  var MESOS = ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'];
  var GRAUS = { 1: ['Feble', '#ccff66'], 2: ['Moderat', '#ffff00'], 3: ['Marcat', '#ff9900'], 4: ['Fort', '#ff0000'], 5: ['Molt fort', '#000000'] };
  // 12 colors diferents: amb 11-12 estacions de gruix, els dos últims ja no repeteixen el blau i el taronja dels primers
  // Colors que també es distingeixen amb daltonisme: ho comprova .github/scripts/prova_colors.py
  // Són fins a 12 línies: sis colors, i de la setena en endavant els mateixos amb traç discontinu
  var COLORS_C = ['#1f6feb', '#e8590c', '#3ea354', '#4731c4', '#c41c5d', '#077a88'], COLORS_F = ['#5aa2ff', '#ff8a65', '#9efaa4', '#865ee8', '#f65184', '#4dcfe6'];

  function $(id) { return document.getElementById(id); }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fosc() { var t = document.documentElement.getAttribute('data-tema'); return t ? t === 'fosc' : window.matchMedia('(prefers-color-scheme: dark)').matches; }
  // Un formatador per idioma i decimals, desat a la mateixa funció (crear-ne un per xifra era lent al mòbil; mateix text)
  function nf(x, d) { d = d || 0; var k = 'ca-ES' + '|' + d, f = (nf.c || (nf.c = {}))[k] || (nf.c[k] = new Intl.NumberFormat('ca-ES', { minimumFractionDigits: d, maximumFractionDigits: d })); return f.format(Number(x)); }
  // Amb poca cobertura (muntanya) una API pot no respondre mai: als 20 s es dona per fallada i surt l'avís d'error
  function json(u) {
    var c = window.AbortController ? new AbortController() : null, t = c && setTimeout(function () { c.abort(); }, 20000);
    return fetch(u, c ? { signal: c.signal } : undefined).then(function (r) { clearTimeout(t); if (!r.ok) { throw new Error(r.status); } return r.json(); },
      function (e) { clearTimeout(t); throw e; });
  }
  function socrata(t, p) { return window.insisteix(SOCRATA + t + '.json?' + Object.keys(p).map(function (k) { return k + '=' + encodeURIComponent(p[k]); }).join('&')); }
  function norm(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, ''); }
  function dataCat(iso) { var p = iso.slice(0, 10).split('-'); return Number(p[2]) + ' ' + MESOS[Number(p[1]) - 1] + ' ' + p[0]; }
  function estil() { var f = fosc(); return { c: f ? '#9aabc2' : '#5b6475', gr: f ? 'rgba(154,171,194,.15)' : 'rgba(91,100,117,.12)' }; }
  function quanEsVegi(id, fn, marge) {
    var el = $(id), fet = false;
    function go() { if (!fet) { fet = true; fn(); } }
    if (!('IntersectionObserver' in window)) { go(); return; }
    var io = new IntersectionObserver(function (e) { if (e.some(function (x) { return x.isIntersecting; })) { io.disconnect(); go(); } }, { rootMargin: (marge || 300) + 'px 0px' });
    io.observe(el);
  }

  // =================== ALLAUS ===================
  function initAllaus() {
    var avui = Bpa.avui(), falla = '';
    var mapa = L.map('al-mapa', { scrollWheelZoom: false, zoomSnap: 0.25 });
    if (window.mapaDosDits) { window.mapaDosDits(mapa); }   // creat abans de DOMContentLoaded, comu.js no el veu: al mòbil quedava sense ⤢ i es movia amb un dit
    var topo = new window.TopoNet(ICGC + 'topografic/MON3857NW/{z}/{x}/{y}.png', { maxZoom: 18, attribution: window.credit('icgc-mapa') }).addTo(mapa);
    if (window.mascaraAmbit) { window.mascaraAmbit(mapa); }   // fora de les zones, vel gris (comu.js)
    if (window.opcioOrto) { window.opcioOrto(mapa, topo); }   // topogràfic o ortofoto (comu.js)
    Promise.all([json('dades/zones.geojson'), json(BPA_API + avui + ';1').then(function (b) { return Bpa.vigents(b); }).catch(function (e) { falla = Bpa.motiu(e); return []; })]).then(function (r) {
      var bpa = r[1] || [], perClau = {};
      bpa.forEach(function (z) { perClau[norm(z.nom_zona).slice(0, 8)] = z; });
      if (bpa.length) { $('al-dates').textContent = ('Butlletí emès ' + dEl('el', dataCat(bpa[0].databutlleti)) + (bpa[0].datavalidesabutlleti ? ' · vàlid fins ' + dEl('al', dataCat(bpa[0].datavalidesabutlleti)) : '') + '.').replace(/ (el|al) (?=(1|11) )/g, function (m, a) { return RN_LANG !== 'ca' ? m : a === 'el' ? ' l\'' : ' a l\''; }); }
      var capa = L.geoJSON(r[0], {
        style: function (f) {
          var z = perClau[norm(f.properties.nom).slice(0, 8)], g = Bpa.grau(z);
          return { color: '#fff', weight: 1.5, fillColor: g ? GRAUS[g][1] : '#cfd6e0', fillOpacity: 0.75 };
        },
        onEachFeature: function (f, l) {
          var z = perClau[norm(f.properties.nom).slice(0, 8)], g = Bpa.grau(z);
          l.bindTooltip('<b>' + esc(f.properties.nom) + '</b><br>' + (g ? g + ' · ' + GRAUS[g][0] : 'Sense grau'), { sticky: true });
          l.on('click', function () { var fes = function () { zonaBpa(f.properties.nom, z); vesALaZona(); }; if (window.mapaGran && window.mapaGran.obert()) { window.mapaGran.tanca(fes); } else { fes(); } });
        }
      }).addTo(mapa);
      // El marge de sota és per a la línia de crèdits, que tapava el sud del Prepirineu
      var MARGE = { animate: false, paddingTopLeft: [8, 8], paddingBottomRight: [8, 24] };
      mapa.fitBounds(capa.getBounds(), MARGE);
      // Si canvia de mida (finestra, mòbil girat), es torna a centrar
      if (window.ResizeObserver) { new ResizeObserver(function () { mapa.invalidateSize(); mapa.fitBounds(capa.getBounds(), MARGE); }).observe($('al-mapa')); }
      // Per defecte, la zona amb més perill
      var pitjor = r[0].features.map(function (f) { var z = perClau[norm(f.properties.nom).slice(0, 8)]; return { nom: f.properties.nom, z: z, g: Bpa.grau(z) }; })
        .sort(function (a, b) { return b.g - a.g; })[0];
      if (pitjor) { zonaBpa(pitjor.nom, pitjor.z); }
      // Sense butlletí, l'avís va al lloc del seu text; la rosa de neu (Sentinel-2) s'hi queda
      if (!bpa.length) { var av = $('al-zona').querySelector('.carregant') || $('al-zona'); av.outerHTML = '<p class="carregant error">' + (falla.indexOf('bpa.icgc.cat') >= 0 ? '<span translate="no">' + esc(falla).replace('bpa.icgc.cat', '<a href="https://bpa.icgc.cat/" target="_blank" rel="noopener">bpa.icgc.cat</a>') + '</span>'
        : (falla ? '<span translate="no">' + esc(falla) + '</span>' : 'No s\'ha pogut carregar el butlletí.') + ' <a href="https://bpa.icgc.cat/" target="_blank" rel="noopener">Obre bpa.icgc.cat</a>.') + '</p>'; }
    }).catch(function () {   // sense els límits de les zones no hi ha res per tocar: enllaç al butlletí oficial
      $('al-zona-t').textContent = 'Perill d\'allaus per zona'; $('al-zona').classList.remove('espera');
      $('al-zona').innerHTML = '<p class="carregant error">No s\'han pogut carregar les zones del mapa. <a href="https://bpa.icgc.cat/" target="_blank" rel="noopener">Obre bpa.icgc.cat</a>.</p>';
    });
    gruixXema();
    if (window.xemaViu) { xemaViu(gruixXema); }   // el gràfic de gruix de les estacions, en directe (cada 10 min)
  }
  // En tocar una zona, si el seu text queda més avall de la pantalla, s'hi baixa una mica: si no, semblava que no passava res.
  // El mapa no se'n va del tot, per poder-ne tocar una altra
  function vesALaZona() {
    var y = $('al-zona-t').getBoundingClientRect().top, h = window.innerHeight;
    if (y > h - 120) { window.scrollBy({ top: y - h * 0.55, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
  }
  function zonaBpa(nom, z) {
    $('al-zona-t').textContent = nom;
    if (!z) { $('al-zona').innerHTML = '<p class="carregant">Sense dades del butlletí per a aquesta zona.</p><div class="rosa-nival" data-zona="' + esc(nom) + '"></div>'; rosaNival(nom); return; }
    var g = Bpa.grau(z);
    var probs = (z.problems || []).slice().sort(function (a, b) { return (a.priority || 9) - (b.priority || 9); }).map(function (p) { return '<span>' + esc(p.tipus_situacio) + '</span>'; }).join('');
    var txt = [['Perill', z.perill_text], ['Estat del mantell', z.text_estat_mantell], ['Distribució', z.text_distribucio], ['Tendència', z.text_tendencia], ['', z.nota_text]]
      .filter(function (t) { return t[1] && String(t[1]).trim(); }).map(function (t) { return '<p>' + (t[0] ? '<b>' + t[0] + ':</b> ' : '') + '<span lang="ca" translate="no">' + Bpa.text(String(t[1]).trim()) + '</span></p>'; }).join(''); if (txt) { txt += (document.documentElement.lang || 'ca').slice(0, 2) !== 'ca' ? '<p class="peu bpa-nota-ca">Text oficial de l\'ICGC, només en català.</p>' : ''; }  // el text del butlletí no es tradueix (lang="ca")
    $('al-zona').innerHTML = '<div class="bpa-grau">' + (g ? '<div class="num g' + g + '" style="' + (g < 5 ? 'background:' + GRAUS[g][1] : '') + '">' + g + '</div>' : '<div class="num g0">–</div>') +
      '<div class="nom">' + (g ? GRAUS[g][0] : 'Sense grau') + '<span class="sub">' + (g ? Bpa.frase(z) : 'Nota informativa: llegeix-la al butlletí') + '</span></div></div>' +
      (probs ? '<div class="bpa-problemes">' + probs + '</div>' : '') + '<div class="rosa-nival" data-zona="' + esc(nom) + '"></div>' + (txt ? '<div class="m-bpa-text">' + txt + '</div>' : '') +
      '<p class="peu"><a href="https://bpa.icgc.cat/" target="_blank" rel="noopener">Butlletí complet a bpa.icgc.cat →</a></p>';
    rosaNival(nom);
  }

  // Rosa nival: % de terreny nevat per orientació i franja d'altitud de l'última imatge Sentinel-2,
  // dibuixada com la rosa d'orientacions del butlletí d'allaus (a fora, el terreny baix; al centre, els cims).
  // Mateixes dades que la portada i la fitxa (dades/actual.json · perfil), sense Earth Engine.
  var RN_FRANGES = [[1500, 1800], [1800, 2100], [2100, 2400], [2400, 2700], [2700, 3200]];
  var RN_ORIENT = ['N', 'E', 'S', 'O'];
  var RN_LANG = (document.documentElement.lang || 'ca').slice(0, 2);
  var RN_T = {
    ca: { loc: 'ca-ES', lletra: { N: 'N', E: 'E', S: 'S', O: 'O' }, nom: { N: 'Nord', E: 'Est', S: 'Sud', O: 'Oest' }, titol: 'On hi ha neu, per orientació i altitud', nevat: '{0}\u00a0% nevat', sense: 'sense terreny',
      peu: 'Sentinel-2, {0}. A fora, el terreny més baix ({1}); al centre, el més alt (més de {2}\u00a0m). Com la rosa del butlletí d\'allaus, però amb la neu que veu el satèl·lit.', cota: 'Cota de neu (més de la meitat del terreny nevat):', nomes: 'no arriba al 50\u00a0%', baix: 'per sota de 1.000\u00a0m', algunes: 'només en algunes franges', nd: 'sense dades' },
    es: { loc: 'es-ES', lletra: { N: 'N', E: 'E', S: 'S', O: 'O' }, nom: { N: 'Norte', E: 'Este', S: 'Sur', O: 'Oeste' }, titol: 'Dónde hay nieve, por orientación y altitud', nevat: '{0}\u00a0% nevado', sense: 'sin terreno',
      peu: 'Sentinel-2, {0}. Fuera, el terreno más bajo ({1}); en el centro, el más alto (más de {2}\u00a0m). Como la rosa del boletín de aludes, pero con la nieve que ve el satélite.', cota: 'Cota de nieve (más de la mitad del terreno nevado):', nomes: 'no llega al 50\u00a0%', baix: 'por debajo de 1.000\u00a0m', algunes: 'solo en algunas franjas', nd: 'sin datos' },
    en: { loc: 'en-GB', lletra: { N: 'N', E: 'E', S: 'S', O: 'W' }, nom: { N: 'North', E: 'East', S: 'South', O: 'West' }, titol: 'Where the snow is, by aspect and elevation', nevat: '{0}\u00a0% snow-covered', sense: 'no terrain',
      peu: 'Sentinel-2, {0}. Outside, the lowest terrain ({1}); in the centre, the highest (above {2}\u00a0m). Like the avalanche bulletin rose, but with the snow the satellite sees.', cota: 'Snow line (more than half the ground snow-covered):', nomes: 'below 50\u00a0%', baix: 'below 1,000\u00a0m', algunes: 'only in some bands', nd: 'no data' }
  };
  var rnDades = null;
  function rnFw(t) { var a = arguments; return t.replace(/\{(\d)\}/g, function (m, i) { return a[Number(i) + 1]; }); }
  function rnData(iso, T) { if (T.loc === 'ca-ES') { return dataCat(iso); } var d = new Date(iso + 'T12:00:00'); return d.toLocaleDateString(T.loc, { day: 'numeric', month: 'short', year: 'numeric' }); }
  function rnMitjana(perfil, or, a, b) {
    var v = [];
    perfil.franges.forEach(function (f, i) { var lo = Number(f.split('-')[0]); if (lo >= a && lo < b && perfil[or] && perfil[or][i] != null) { v.push(perfil[or][i]); } });
    return v.length ? v.reduce(function (x, y) { return x + y; }, 0) / v.length : null;
  }
  function rnSector(cx, cy, r1, r2, a1, a2) {
    function p(r, a) { return (cx + r * Math.cos(a)).toFixed(1) + ' ' + (cy + r * Math.sin(a)).toFixed(1); }
    return 'M' + p(r2, a1) + 'A' + r2 + ' ' + r2 + ' 0 0 1 ' + p(r2, a2) + 'L' + p(r1, a2) + 'A' + r1 + ' ' + r1 + ' 0 0 0 ' + p(r1, a1) + 'Z';
  }
  // Cota d'una orientació o, si no n'hi ha, per què (cota_text d'actualitza_neu.py)
  function rnCota(c, T, nfl) {
    var t = String((c && c.cota_text) || '');
    return c && c.cota ? nfl(cota50(c.cota)) + '\u00a0m' : /^</.test(t) ? T.baix : /fiable/.test(t) ? T.algunes : !t || /insuficients/.test(t) ? T.nd : T.nomes;
  }
  function rosaNival(nom) {
    if (!rnDades) { rnDades = json('dades/actual.json').catch(function () { return null; }); }
    rnDades.then(function (act) {
      act = act && window.vistaZona(act, nom);   // les zones de l'est poden tenir una imatge més nova: xifres i data, de la mateixa
      $('al-zona').classList.remove('espera');
      var el = document.querySelector('.rosa-nival[data-zona="' + nom.replace(/"/g, '\\"') + '"]');
      var z = act && act.zones && act.zones[nom];
      if (!el || !z || !z.perfil) { if (el) { el.remove(); } return; }   // sense rosa, el text ocupa tota l'amplada
      var T = RN_T[RN_LANG] || RN_T.ca, cx = 110, cy = 110, r0 = 16, w = 17, svg = '';
      var nfl = function (x) { return Number(x).toLocaleString(T.loc); };
      RN_ORIENT.forEach(function (or, k) {
        var mig = -Math.PI / 2 + k * Math.PI / 2, a1 = mig - Math.PI / 4, a2 = mig + Math.PI / 4;
        RN_FRANGES.forEach(function (fr, j) {
          var v = rnMitjana(z.perfil, or, fr[0], fr[1]);
          var r2 = r0 + (RN_FRANGES.length - j) * w, r1 = r2 - w;
          var txt = T.nom[or] + ', ' + (j === RN_FRANGES.length - 1 ? '> ' + nfl(fr[0]) : nfl(fr[0]) + '–' + nfl(fr[1])) + '\u00a0m: ' + (v == null ? T.sense : rnFw(T.nevat, Math.round(v)));
          svg += '<path d="' + rnSector(cx, cy, r1, r2, a1, a2) + '" class="' + (v == null ? 'rn-buit' : 'rn-cel') + '"' + (v == null ? '' : ' style="fill-opacity:' + (0.06 + 0.94 * v / 100).toFixed(2) + '"') + '><title>' + esc(txt) + '</title></path>';
          if (v != null) { var rm = (r1 + r2) / 2; svg += '<text x="' + (cx + rm * Math.cos(mig)).toFixed(1) + '" y="' + (cy + rm * Math.sin(mig) + 3).toFixed(1) + '" class="rn-num' + (v >= 55 ? ' rn-clar' : '') + '">' + Math.round(v) + '</text>'; }
        });
        var rl = r0 + RN_FRANGES.length * w + 10;
        svg += '<text x="' + (cx + rl * Math.cos(mig)).toFixed(1) + '" y="' + (cy + rl * Math.sin(mig) + 4).toFixed(1) + '" class="rn-lletra">' + T.lletra[or] + '</text>';
      });
      var cotes = RN_ORIENT.map(function (or) { var c = z.orient && z.orient[or]; return '<span><b>' + T.lletra[or] + '</b> ' + rnCota(c, T, nfl) + '</span>'; }).join('');
      var escala = '<div class="rn-escala"><span>0\u00a0%</span><i></i><span>100\u00a0%</span></div>';
      el.innerHTML = '<h4>' + T.titol + '</h4><div class="rn-cos"><svg viewBox="-6 -6 232 232" role="img" aria-label="' + esc(T.titol) + '">' + svg + '</svg>' +
        '<div class="rn-info"><p>' + T.cota + '</p><div class="rn-cotes">' + cotes + '</div>' + escala + '</div></div>' +
        '<p class="peu">' + rnFw(T.peu, rnData(act.data, T), '1.500–1.800\u00a0m'.replace(/\./g, T.loc === 'en-GB' ? ',' : '.'), nfl(2700)) + '</p>';
    });
  }
  function gruixXema() {
    if (!$('al-gruix')) { return; }
    // Per trossos i insistint-hi (comu.js): el servidor té estones molt lentes. L'últim tros és el mateix que fa servir la fitxa del lloc
    window.lecturesGruix(Math.floor(Date.now() / 86400000 - 10) * 86400000)   // des de mitjanit: en refrescar, els trossos vells són els mateixos i no es tornen a baixar
      .then(function (l) {
        var codis = {}; l.forEach(function (x) { codis[x.codi_estacio] = 1; });
        return Promise.all([socrata('yqwd-vj5e', { $where: "codi_estacio in ('" + Object.keys(codis).join("','") + "')", $limit: 500 }), l]);
      }).then(function (r) {
        var est = {};
        r[0].forEach(function (e) { if (window.altXema(e.altitud) >= 1800) { est[e.codi_estacio] = { nom: String(e.nom_estacio).replace(/\s*\([\d.]+ m\)/g, ''), alt: window.altXema(e.altitud), punts: [] }; } });
        r[1].forEach(function (l) { var e = est[l.codi_estacio]; if (e) { e.punts.push({ x: new Date(l.data_lectura.replace(/\.\d+$/, '') + 'Z').getTime(), y: Number(l.valor_lectura), v: l.codi_estat === 'V' }); } });
        var llista = Object.keys(est).map(function (k) { var e = est[k]; e.punts = netejaGruix(e.punts); return e; }).filter(function (e) { return e.punts.length; }).sort(function (a, b) { return b.alt - a.alt; });
        var s = estil(), pal = fosc() ? COLORS_F : COLORS_C;
        var vell = window.Chart && Chart.getChart && Chart.getChart($('al-gruix')); if (vell) { vell.destroy(); }
        // Amb 10-12 estacions la llegenda fa 6-7 files al mòbil: Chart.js en deixava les últimes retallades i el gràfic
        // quedava petit. La caixa creix amb les files que calen (unes 2 estacions per fila a 360-412 px).
        var caixa = $('al-gruix').parentNode, amp = caixa.clientWidth || 320, perFila = Math.max(1, Math.floor(amp / 165));
        if (amp < 640) { caixa.style.height = Math.max(260, 200 + Math.ceil(llista.length / perFila) * 22) + 'px'; }
        new Chart($('al-gruix'), {
          type: 'line',
          data: { datasets: llista.map(function (e, i) { return { label: e.nom + ' (' + nf(e.alt) + '\u00a0m)', data: e.punts, borderColor: pal[i % 6], backgroundColor: pal[i % 6], borderDash: i % 12 < 6 ? [] : [6, 3], pointRadius: 0, borderWidth: 2, tension: 0.2 }; }) },
          options: { maintainAspectRatio: false, animation: false, interaction: { mode: 'nearest', intersect: false }, parsing: false,
            plugins: { legend: { position: 'bottom', maxHeight: 400, labels: { color: s.c, boxWidth: 22, usePointStyle: true, pointStyle: 'line', font: { size: 11 },
              // La marca de la llegenda, amb el mateix traç (continu o discontinu) que la línia
              generateLabels: function (ch) { return Chart.defaults.plugins.legend.labels.generateLabels(ch).map(function (l) { l.lineDash = ch.data.datasets[l.datasetIndex].borderDash; l.lineWidth = 2; return l; }); } } },
              tooltip: { callbacks: { title: function (it) { var d = new Date(it[0].raw.x); return d.getDate() + ' ' + MESOS[d.getMonth()] + ' ' + d.toLocaleTimeString('ca-ES', { hour: '2-digit', minute: '2-digit' }); }, label: function (c) { return c.dataset.label + ': ' + nf(c.raw.y) + '\u00a0cm'; } } } },
            scales: { x: { type: 'time', time: { unit: 'day' }, ticks: { color: s.c, maxRotation: 0, autoSkipPadding: 10, callback: function (v) { var d = new Date(v); return d.getDate() + ' ' + MESOS[d.getMonth()]; } }, grid: { color: s.gr } },
                      y: { min: 0, ticks: { color: s.c, callback: function (v) { return v + '\u00a0cm'; } }, grid: { color: s.gr } } } }
        });
      }).catch(function () {
        var c = $('al-gruix'); if (!c || (window.Chart && Chart.getChart && Chart.getChart(c))) { return; }   // un refresc que falla deixa el gràfic que hi havia
        c.parentNode.innerHTML = '<p class="carregant error">No s\'han pogut carregar les dades de la XEMA.</p>';
      });
  }

  // =================== ZONES (per a l'assistent de sortida) ===================
  // La pàgina no fa previsió pròpia: per al temps, enllacem la predicció oficial del Meteocat (Meteomuntanya).
  // Mateixos noms que zones.geojson / actual.json.
  var CP_ZONES = [
    ['Aran - Franja Nord de la Pallaresa'],
    ['Ribagorçana - Vall Fosca'],
    ['Pallaresa'],
    ['Perafita - Puigpedrós'],
    ['Vessant Nord del Cadí - Moixeró'],
    ['Ter - Freser'],
    ['Prepirineu']
  ];
  // Orientacions amb cota de neu (> 50 % del terreny nevat a l'última imatge Sentinel-2, actual.json · zones[z].orient):
  // la més baixa i les que hi queden a menys de 100 m; cota arrodonida a 50 m
  function fdNeu(o) {
    var amb = RN_ORIENT.filter(function (k) { return o[k] && o[k].cota; }).sort(function (a, b) { return o[a].cota - o[b].cota; });
    var grup = amb.filter(function (k) { return o[k].cota <= o[amb[0]].cota + 100; });
    return { grup: grup, cota: grup.length ? Math.round(Math.max.apply(null, grup.map(function (k) { return o[k].cota; })) / 50) * 50 : null };
  }
  // Per a l'assistent de sortida (assistent.js)
  window.CotaPrev = { zones: CP_ZONES, neuZona: fdNeu, graus: GRAUS, bpaApi: BPA_API, norm: norm };

  quanEsVegi('allaus', initAllaus, 900);   // abans d'arribar-hi: el butlletí de l'ICGC triga a respondre
})();
