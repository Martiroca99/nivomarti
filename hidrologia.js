// Hidrologia nival: equivalent en aigua de la neu (ERA5-Land) com a reserva hídrica, balanç de massa,
// distribució per conques, sèrie 2000–ara i comparació amb els embassaments (ACA).
(function () {
  'use strict';
  function dEl(a, d) { return window.elDia ? window.elDia(a, d) : a + ' ' + d; }      // «l'11 de gener», no «el 11» (comu.js)
  var SOCRATA = 'https://analisi.transparenciacatalunya.cat/resource/';
  var ICGC = 'https://geoserveis.icgc.cat/servei/catalunya/mapa-base/wmts/';
  var MESOS = ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'];
  // Etiquetes de mes de l'eix X: totes a l'ordinador, una de cada dues als gràfics estrets (mòbil) perquè no es trepitgin
  function etiquetaMes(scale, d) {
    if (d.slice(3) !== '01') { return null; }
    var m = Number(d.slice(0, 2)) - 1;
    if (scale.chart.width < 420 && m % 2 && !(scale.max - scale.min < 130)) { return null; }
    return MESOS[m];
  }
  var TOT = "Tota l'àrea";
  // Per sota d'aquesta mitjana (mm d'aigua) el «% del normal» és soroll: es mostra «–»
  var MIN_MITJANA = 5;
  var RIUS = {
    'Aran - Franja Nord de la Pallaresa': ['Garona i capçalera de la Noguera Pallaresa', 'Atlàntic / Ebre'],
    'Ribagorçana - Vall Fosca': ['Noguera Ribagorçana i Flamisell', 'Ebre'],
    'Pallaresa': ['Noguera Pallaresa', 'Ebre'],
    'Perafita - Puigpedrós': ['Segre (Cerdanya) i Valira', 'Ebre'],
    'Vessant Nord del Cadí - Moixeró': ['Segre', 'Ebre'],
    'Ter - Freser': ['Ter i Freser', 'Conques internes'],
    'Prepirineu': ['Llobregat, Cardener i Segre', 'Ebre / conques internes']
  };
  // Escala d'anomalia (% de la mitjana del dia)
  var ESCALA = [[25, '#b45309', '< 25\u00a0%'], [50, '#f59e0b', '25–50\u00a0%'], [75, '#fcd34d', '50–75\u00a0%'], [125, '#e5e7eb', '75–125\u00a0%'], [175, '#60a5fa', '125–175\u00a0%'], [Infinity, '#1d4ed8', '> 175\u00a0%']];
  var EMB_ACA = ['Embassament de la Baells (Cercs)', 'Embassament de la Llosa del Cavall (Navès)', 'Embassament de Sant Ponç (Clariana de Cardener)', 'Embassament de Sau (Vilanova de Sau)', 'Embassament de Susqueda (Osor)'];
  // Capacitats (hm³), de més a menys. Susqueda, Sau, la Baells i la Llosa: les que dona l'ACA (volum / % ple, gn9e-3qhr); la resta, de la conca
  // de l'Ebre, de la taula de l'Idescat (font: CHE). El part diari de la CHE diu el mateix, tret d'Oliana (hi té 84)
  var CAPACITATS = [['Canelles (Noguera Ribagorçana)', 679], ['Rialb (Segre)', 404], ['Santa Anna (Noguera Ribagorçana)', 237], ['Talarn (Noguera Pallaresa)', 227], ['Susqueda (Ter)', 224], ['Sau (Ter)', 166], ['Camarasa (Noguera Pallaresa)', 163], ['Escales (Noguera Ribagorçana)', 152], ['La Baells (Llobregat)', 109], ['Oliana (Segre)', 101], ['La Llosa del Cavall (Cardener)', 72]];

  function $(id) { return document.getElementById(id); }
  // La conclusió, damunt de cada gràfic: una frase per <span>, perquè el traductor (es/en) les tradueixi senceres
  function conclusio(id, frases) {
    var p = $(id); p.textContent = '';
    frases.filter(Boolean).forEach(function (t, i) { if (i) { p.appendChild(document.createTextNode(' ')); } var sp = document.createElement('span'); sp.textContent = (window.elsDies || String)(t); p.appendChild(sp); });
  }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fosc() { var t = document.documentElement.getAttribute('data-tema'); return t ? t === 'fosc' : window.matchMedia('(prefers-color-scheme: dark)').matches; }
  // Un formatador per idioma i decimals, desat a la mateixa funció (crear-ne un per xifra era lent al mòbil; mateix text)
  function nf(x, d) { d = d || 0; var k = 'ca-ES' + '|' + d, f = (nf.c || (nf.c = {}))[k] || (nf.c[k] = new Intl.NumberFormat('ca-ES', { minimumFractionDigits: d, maximumFractionDigits: d })), t = f.format(Number(x)); return /^-/.test(t) ? (/[1-9]/.test(t) ? '−' + t.slice(1) : t.slice(1)) : t; }   // signe menys de debò i mai «-0»
  function kmNeu(x) { return x > 0 && x < 1 ? '<\u00a01' : nf(x); }   // com a la portada: mai «1» ni «0» si n'hi ha menys d'1 km²
  // Temporades acabades de la climatologia (resum.periode_clima [2000, 2025] = 2000-01 a 2025-26 → «2000–2026», com a clima.js)
  function periode() { var p = E.r && E.r.periode_clima; return p ? p[0] + '–' + (p[1] + 1) : ''; }
  function json(u) { return window.dadesPrecarregades && window.dadesPrecarregades(u) || fetch(u).then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); }); }
  function socrata(t, p) { return json(SOCRATA + t + '.json?' + Object.keys(p).map(function (k) { return k + '=' + encodeURIComponent(p[k]); }).join('&')); }
  function dataCat(iso) { var p = iso.slice(0, 10).split('-'); return Number(p[2]) + ' ' + MESOS[Number(p[1]) - 1] + ' ' + p[0]; }
  function nomTemp(a) { return a + '-' + String(a + 1).slice(2); }
  function nomZona(z) { return z === TOT ? 'Tot el Pirineu català' : z; }
  function estil() { var f = fosc(); return { c: f ? '#9aabc2' : '#5b6475', gr: f ? 'rgba(154,171,194,.15)' : 'rgba(91,100,117,.12)', neu: f ? '#5aa2ff' : '#1f6feb' }; }
  function colorAnom(p) { if (p == null) { return '#8a94a6'; } for (var i = 0; i < ESCALA.length; i++) { if (p < ESCALA[i][0]) { return ESCALA[i][1]; } } return ESCALA[ESCALA.length - 1][1]; }
  function diaTemp(a, iso) { return Math.round((new Date(iso + 'T00:00:00') - new Date(a + '-10-01T00:00:00')) / 86400000); }
  // Dia i-èsim d'una sèrie diària, a mitjanit local (sumar 86.400.000 ms restava un dia amb el canvi d'hora d'octubre)
  function diaDe(inici, i) { var p = inici.split('-'); return new Date(+p[0], +p[1] - 1, +p[2] + i); }
  function etDia(md) { var p = md.split('-'); return Number(p[1]) + ' ' + MESOS[Number(p[0]) - 1]; }
  // El 29 de febrer no és a dies_clima (304 dies): de les temporades de traspàs (305) se'n treu, o tot el que ve després surt un dia tard
  function dia29(t) { var y = Number(t.inici.slice(0, 4)) + 1; return y % 4 ? -1 : Math.round((Date.UTC(y, 1, 29) - Date.UTC(y - 1, 9, 1)) / 86400000); }
  function sense29(t, serie) { var k = dia29(t); return k < 0 || serie.length <= k ? serie : serie.slice(0, k).concat(serie.slice(k + 1)); }
  function ultim(s) { for (var i = s.length - 1; i >= 0; i--) { if (s[i] != null) { return i; } } return -1; }

  var E = { zona: TOT, unitat: 'hm3', grafs: {}, temps: {} };

  // =================== ALTA RESOLUCIÓ (Sentinel-2 + ERA5-Land + XEMA) ===================
  // Lila de la sèrie d'alta resolució: en mode fosc, un to més clar (el #7c3aed feia 2,9:1 sobre el fons fosc)
  function lila() { return fosc() ? '#b69cff' : '#7c3aed'; }
  // Volum experimental: només l'ordre de magnitud (una xifra significativa). La mateixa regla que clima.js,
  // butlleti.html i scripts/cronica.py (fmt_aprox): si es canvia aquí, s'ha de canviar a tot arreu
  function fmtAprox(v) {
    if (v == null) { return '–'; }
    if (v < 10) { return nf(Math.max(1, Math.round(v))); }
    var p = Math.pow(10, Math.floor(Math.log(v) / Math.LN10));
    return nf(Math.round(v / p) * p);
  }

  // =================== SENTINEL-2 (serie-s2.js: el mateix càlcul per a totes les pàgines) ===================
  // Última imatge de Sentinel-2 d'una zona i % respecte a l'habitual (mitjana de les altres temporades, mateixa data)
  function araS2(zona) {
    var sr = E.s2;
    if (!sr || !sr.dies || !sr.dies.length) { return null; }
    var dies = sr.dies.filter(function (d) { return neuS2.dinsTemporada(d.data); });
    if (!dies.length) { return null; }
    var ult = null;
    for (var i = dies.length - 1; i >= 0 && !ult; i--) { if (dies[i].zones[zona] && dies[i].zones[zona].neu_est_ha != null) { ult = dies[i]; } }
    if (!ult) { return null; }
    // La sèrie, fins a la imatge d'aquesta zona (com clima.js): els km² i el % de l'habitual, sempre del mateix dia
    var h = neuS2.habitual(dies.slice(0, dies.indexOf(ult) + 1), zona, neuS2.temporadaDe(dies[dies.length - 1].data));
    var z = ult.zones[zona];
    return { data: ult.data, km2: z.neu_est_ha / 100, pct: z.pct_nevat, r: h ? h.r : null, poca: !!h && h.poca, terc: h ? h.terc : null, pos: h ? h.posicio : null, n: h ? h.vals.length : 0, rang: h ? h.rang : '' };
  }
  function alta(a, z) {
    var t = E.alta && E.alta.temporades[String(a)], s = t && t.zones[z || E.zona];
    if (!s) { return null; }
    var ar = E.alta.arees_km2[z || E.zona] || area(z);
    function conv(v) { return v == null ? null : (E.unitat === 'hm3' ? v * ar / 1000 : v); }
    return { t: t, s: s, area: ar, conv: conv };
  }
  function idxDia(iso) { return E.r.dies_clima.indexOf(iso.slice(5, 10) === '02-29' ? '02-28' : iso.slice(5, 10)); }
  function ultimAlta(a, z) {
    var x = alta(a, z);
    if (!x) { return null; }
    for (var i = x.t.dies.length - 1; i >= 0; i--) {
      if (x.s.mm[i] != null) { return { x: x, i: i, d: x.t.dies[i], mm: x.s.mm[i], era5: x.s.era5[i] }; }
    }
    return null;
  }
  function metodeAlta() {
    var v = E.alta.validacio, m = v.estacions.loso, e = v.era5.loso, md = v.estacions.mitjana_diaria;
    function pc(x) { return (x > 0 ? '+' : '') + nf(100 * x) + '\u00a0%'; }
    $('m-alta-v').hidden = false;
    if ($('m-era5-biaix') && e.biaix_rel != null) { $('m-era5-biaix').textContent = Math.round(-100 * e.biaix_rel); }
    $('m-alta-v').innerHTML = '<b>' + esc('Validació amb les estacions') + '.</b> ' + esc('Deixant fora cada estació i predint-la amb les altres') + ' (' + nf(m.n) + ' ' + esc('dies-estació amb neu') + ', ' + E.alta.n_estacions + ' ' + esc('estacions') + '): ' +
      esc('biaix del gruix') + ' ' + pc(m.biaix_rel) + ' (' + esc('ERA5-Land sol') + ': ' + pc(e.biaix_rel) + ') · ' +
      esc('error absolut mitjà') + ' ' + nf(m.mae_cm) + '\u00a0cm (' + esc('ERA5-Land sol') + ': ' + nf(e.mae_cm) + '\u00a0cm) · ' +
      esc('eficiència de Nash-Sutcliffe') + ' ' + nf(m.nse, 2) + ' (' + esc('ERA5-Land sol') + ': ' + nf(e.nse, 2) + '). ' +
      '<span> ' + esc('Un punt concret pot tenir molta més o molta menys neu (vent, ombra, relleu), però l\'error de la mitjana de totes les estacions d\'un dia és molt menor') + '.</span>' +
      '<span> ' + esc('Error de la mitjana diària') + ' (80\u00a0% ' + esc('dels dies') + '): ' + pc(Math.exp(-md.ln_q90) - 1) + ' / ' + pc(Math.exp(-md.ln_q10) - 1) + '.</span>';
    // la mateixa franja a la taula de fiabilitat (una sola xifra a tota la pàgina)
    var eMd = document.getElementById('h-err-md'); if (eMd) { eMd.textContent = pc(Math.exp(-md.ln_q90) - 1) + ' / ' + pc(Math.exp(-md.ln_q10) - 1); }
  }
  function area(z) { return E.r.arees_km2[z || E.zona].total; }
  function u(mm, z) { return mm == null ? null : (E.unitat === 'hm3' ? mm * area(z) / 1000 : mm); }
  function uTxt() { return E.unitat === 'hm3' ? 'hm³' : 'mm'; }
  // L'aigua del model es desa en mm sencers: només porten decimal els valors que en tenen (mitjanes i sumes)
  function decU(v) { return E.unitat === 'mm' && v % 1 ? 1 : 0; }
  function fmtU(mm, z) { var v = u(mm, z); return v == null ? '–' : v > 0 && v < 0.5 ? '< 1 ' + uTxt() : nf(v, v < 10 ? decU(v) : 0) + ' ' + uTxt(); }
  function fmtF(mm) { return fmtU(mm).replace('< 1', 'menys d\'1'); }   // la mateixa xifra dins d'una frase
  function fmtVol(v) { return v > 0 && v < 0.5 ? '< 1' : nf(v); }   // volum d'una zona a partir de mm sencers: sense decimals
  // Una baixada fallida no es desa: es torna a demanar quan es torna a triar la temporada
  function temporada(a) { return E.temps[a] || (E.temps[a] = json('dades/clima/temporada_' + a + '.json').catch(function (e) { delete E.temps[a]; throw e; })); }
  // La d'abans només és per comparar: si falla, la pàgina continua sense la seva línia
  function siHiEs(a) { return temporada(a).catch(function () { return null; }); }
  // Llegenda com a la resta del web: una línia per a les corbes (discontínua si ho és), un quadrat per a les barres
  // i per a les franges de color (marge, rang)
  function llegenda(cfg) {
    var lg = cfg.options && cfg.options.plugins && cfg.options.plugins.legend;
    if (!lg || lg.display === false || !lg.labels || lg.labels.generateLabels || !Chart.defaults.plugins.legend.labels.generateLabels) { return; }
    var base = Chart.defaults.plugins.legend.labels.generateLabels;
    if (!lg.onClick) {   // una entrada que agrupa diverses temporades les amaga o mostra totes alhora
      lg.onClick = function (e, it, l) { var c = l.chart; (it.$tots || [it.datasetIndex]).forEach(function (i) { c.setDatasetVisibility(i, !c.isDatasetVisible(i)); }); c.update(); };
    }
    lg.labels.usePointStyle = true; lg.labels.pointStyleWidth = 22; lg.labels.boxHeight = 10;
    lg.labels.generateLabels = function (ch) {
      var out = [];
      base(ch).forEach(function (l) {
        var ds = ch.data.datasets[l.datasetIndex] || {}, t = ds.type || ch.config.type;
        if (t === 'line' && ds.borderWidth !== 0) { l.pointStyle = 'line'; l.lineWidth = Math.max(2, ds.borderWidth || 2); l.lineDash = ds.borderDash || []; }
        else { l.pointStyle = 'rect'; if (t === 'line') { l.strokeStyle = l.fillStyle; l.lineWidth = 0; } }
        // Temporades seguides amb la mateixa línia (les anteriors, en gris): una sola entrada «2021-22 … 2024-25»
        var p = out[out.length - 1], pd = p && ch.data.datasets[p.datasetIndex], TEMP = /^\d{4}[–-]\d{2}/;
        if (p && pd && TEMP.test(l.text) && TEMP.test(p.$primer || p.text) && pd.borderColor === ds.borderColor && pd.borderWidth === ds.borderWidth && l.hidden === p.hidden) {
          p.$primer = p.$primer || p.text; p.text = p.$primer + ' … ' + l.text; p.$tots = (p.$tots || [p.datasetIndex]).concat(l.datasetIndex); return;
        }
        out.push(l);
      });
      return out;
    };
  }
  // Gràfics de barres: amb el ratolí, el globus surt en passar per sobre d'una barra (com sempre); amb el dit, en tocar
  // la columna de la barra, encara que no s'encerti la barra (són d'uns pocs píxels d'ample i costava molt)
  function barresTactil() {
    var t = window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches;
    return t ? { mode: 'index', intersect: false } : {};
  }
  // Es crea quan és a prop de la pantalla (comu.js graficProper): els de més avall no frenen cada toc
  function graf(id, cfg) {
    llegenda(cfg);
    var crea = function () { if (E.grafs[id]) { E.grafs[id].destroy(); } E.grafs[id] = new Chart($(id), cfg); };
    if (window.graficProper) { graficProper($(id), crea); } else { crea(); }
  }

  // Estat actual (última dada) d'una temporada i zona
  function estat(t, z) {
    var e = t.era5[z], i = ultim(e.swe);
    if (i < 0) { return null; }
    // El dia de l'última dada surt de la data real: les temporades de traspàs tenen un dia més (29-02) que dies_clima
    var dt = diaDe(t.inici, i);
    var md = String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0'), c = E.r.clima[z].swe,
      ic = E.r.dies_clima.indexOf(md === '02-29' ? '02-28' : md);
    var acu = 0, abl = 0;
    for (var k = 0; k <= i; k++) { acu += e.neu[k] || 0; abl += e.fusio[k] || 0; }
    var f7 = e.fusio.slice(Math.max(0, i - 6), i + 1).filter(function (v) { return v != null; });
    return { i: i, md: md, data: dt, swe: e.swe[i], mitjana: c.mitjana[ic], p10: c.p10[ic], p25: c.p25[ic], p75: c.p75[ic], p90: c.p90[ic], min: c.min[ic], max: c.max[ic],
      acu: acu, abl: abl, taxa: f7.length ? f7.reduce(function (x, y) { return x + y; }, 0) / f7.length : null };
  }
  function posicio(s) {
    if (s.max != null && s.swe > s.max) { return 'Rècord: per sobre del màxim ' + periode(); }
    if (s.min != null && s.swe < s.min) { return 'Per sota del mínim ' + periode(); }
    if (s.swe > s.p90) { return 'Més alt que 9 anys de cada 10 (per sobre del P90)'; }
    if (s.swe === 0 && s.p10 === 0) { return 'Per aquestes dates, almenys 1 any de cada 10 tampoc no n\'hi ha'; }
    if (s.swe < s.p10) { return 'Més baix que 9 anys de cada 10 (per sota del P10)'; }
    // Uns quants hiverns de molta neu fan pujar la mitjana: s'hi pot quedar lluny i ser entre el P25 i el P75, un hivern com tants altres
    if (s.swe >= s.p25 && s.swe <= s.p75 && s.mitjana != null && s.swe < 0.75 * s.mitjana) { return 'Per sota de la mitjana, però dins de la meitat central dels hiverns (els anys de molta neu fan pujar la mitjana)'; }
    if (s.mitjana != null && s.swe < 0.5 * s.mitjana) { return 'Molt per sota de la mitjana, tot i que dins del que passa 8 anys de cada 10 (P10–P90)'; }
    if (s.mitjana != null && s.swe > 1.5 * s.mitjana) { return 'Molt per sobre de la mitjana, tot i que dins del que passa 8 anys de cada 10 (P10–P90)'; }
    return 'Dins del que passa 8 anys de cada 10 (P10–P90)';
  }

  // =================== INICI ===================
  dadesNeu.resum().then(function (r) {
    E.r = r; E.actual = r.temporades[r.temporades.length - 1]; E.temp = E.actual;
    r.zones.forEach(function (z) { $('h-zona').add(new Option(nomZona(z), z)); });
    r.temporades.slice().reverse().forEach(function (a) { $('h-temp').add(new Option(nomTemp(a) + (a === E.actual ? ' (actual)' : ''), a)); });
    llegeixAdreca();
    $('h-zona').addEventListener('change', function () { triaZona(this.value); });
    window.addEventListener('hashchange', function () {   // enllaç d'una altra zona amb la pàgina ja oberta
      function tria() { return [E.zona, E.temp, E.unitat].join('|'); }
      var abans = tria();
      if (!llegeixAdreca()) { desaAdreca(true); }   // menú de seccions: la tria no es perd en recarregar
      if (tria() !== abans) { pintaTot(); }         // enrere i endavant també poden dur una altra tria
    });
    $('h-temp').addEventListener('change', function () { E.temp = Number(this.value); desaAdreca(); pintaAlta(); pintaTemporada(); });
    $('h-unitat').addEventListener('change', function () { E.unitat = this.value; desaAdreca(); pintaTot(); });
    $('c-th-max').textContent = 'Màxim ' + nomTemp(E.actual - 1) + ' (model)';
    return Promise.all([temporada(E.actual), siHiEs(E.actual - 1),
      json('dades/swe_alta.json').then(function (a) { E.alta = a && a.temporades && Object.keys(a.temporades).length ? a : null; }, function () { E.altaKo = true; }),
      // Amb el dia de la imatge de l'est (actual.est) per a les seves zones, com fa la portada: la mateixa xifra i la mateixa data
      Promise.all([dadesNeu.serie(), json('dades/actual.json').catch(function () { return null; })]).then(function (x) {
        var est = x[1] && x[1].est;
        E.s2 = x[0]; E.act = x[1];
        if (est && est.zones && E.s2 && E.s2.dies) { E.s2.dies.push({ data: est.data, zones: est.zones }); }
      }, function () {})]);
  }).then(function () {
    if (E.alta) { $('m-alta-p').hidden = false; document.querySelectorAll('.c-alta').forEach(function (x) { x.hidden = false; }); metodeAlta(); }
    pintaTot();
    mapaConques();
    initEmbassaments();
    document.addEventListener('canvitema', function () { pintaTot(); grafAigua(); });
  }).catch(function () {
    avisa('No s\'han pogut carregar les dades d\'ERA5-Land.', function () { location.reload(); });
    $('h-resposta').classList.remove('espera'); $('r-quant').textContent = '–';
    ['c-barres', 'w-comp'].forEach(function (id) { var x = $(id).querySelector('.carregant'); if (x) { x.textContent = '–'; } });
  });
  // La tria és a l'adreça (#zona=…&temporada=…&unitats=mm), com a Clima: recarregar, tornar enrere o passar l'enllaç la conserva.
  // Si l'adreça és la d'una secció (#metode), és a l'historial del navegador
  function llegeixAdreca() {
    var h = location.hash, hz = h.match(/zona=([^&]+)/), ht = h.match(/temporada=(\d{4})/), hu = h.match(/unitats=(\w+)/), st = (history.state || {}).hidro, z = null, a = null, un = null;
    if (hz || ht || hu) { a = ht && Number(ht[1]); un = hu && hu[1]; try { z = hz && decodeURIComponent(hz[1]); } catch (e) { /* enllaç tallat */ } }
    else if (st) { z = st.z; a = st.a; un = st.u; }
    E.zona = E.r.zones.indexOf(z) >= 0 ? z : hz || ht || hu || st ? TOT : E.zona;
    if (hz || ht || hu || st) { E.temp = E.r.temporades.indexOf(a) >= 0 ? a : E.actual; E.unitat = un === 'mm' ? 'mm' : 'hm3'; }
    $('h-zona').value = E.zona; $('h-temp').value = E.temp; $('h-unitat').value = E.unitat;   // en tornar enrere, el navegador hi deixa els d'abans
    return !!(hz || ht || hu);
  }
  function desaAdreca(seccio) {
    var p = [], st = Object.assign({}, history.state, { hidro: { z: E.zona, a: E.temp, u: E.unitat } });
    if (E.zona !== TOT) { p.push('zona=' + encodeURIComponent(E.zona)); }
    if (E.temp !== E.actual) { p.push('temporada=' + E.temp); }
    if (E.unitat === 'mm') { p.push('unitats=mm'); }
    try { if (seccio) { history.replaceState(st, ''); } else { history.replaceState(st, '', location.pathname + location.search + (p.length ? '#' + p.join('&') : '')); } } catch (e) { /* sense historial */ }
  }
  // Avís de dalt amb el botó per tornar-ho a provar (com a la portada i a Clima)
  function avisa(text, fn, el) {
    var a = el || $('h-avis'), sp = document.createElement('span'), b = document.createElement('button');
    sp.textContent = text; b.type = 'button'; b.className = 'rd-boto'; b.textContent = 'Torna-ho a provar';
    b.addEventListener('click', fn);
    a.textContent = ''; a.appendChild(sp); a.appendChild(document.createTextNode(' ')); a.appendChild(b); a.hidden = false;
  }

  function triaZona(z) {
    E.zona = z; $('h-zona').value = z;
    desaAdreca();
    pintaTot();
  }
  // L'avís «Dada del…» segueix la imatge de la zona triada, com a la portada (comu.js llegeix dataVista i zonaAvis)
  function pintaAvis() {
    if (!E.act || !E.act.data || !window.avisDada || !window.vistaZona) { return; }
    window.dataVista = window.vistaZona(E.act, E.zona).data; window.zonaAvis = !!E.act.est && E.zona !== TOT;
    [].forEach.call(document.querySelectorAll('[data-avis-dada]'), function (el) { window.avisDada(el, window.dataVista, window.zonaAvis ? 'zona' : E.act.est && E.act.est.data); });
  }
  // Primer la resposta de dalt; cada bloc de sota, en un torn a part, perquè el toc es vegi de seguida als mòbils lents.
  // Si mentrestant es tria una altra cosa, el que quedava es deixa: ho pinta la tria nova
  var torn = 0;
  function pintaTot() {
    var n = ++torn, blocs = [pintaAlta, pintaTemporada, pintaConques, pintaHistoric];
    pintaAvis(); pintaReserva();
    (function seguent() { setTimeout(function () { if (n !== torn || !blocs.length) { return; } blocs.shift()(); seguent(); }, 0); })();
  }
  function pintaTemporada() {
    var a = E.temp;
    Promise.all([temporada(a), a > E.r.temporades[0] ? siHiEs(a - 1) : null])
      .then(function (t) {
        if (a !== E.temp) { return; }   // mentre es baixava s'ha triat una altra temporada
        $('h-avis').hidden = true;
        if (window.zoomTemporada) {
          var i = E.temp === E.actual ? ultim(sense29(t[0], t[0].era5[E.zona].swe)) : -1, d = E.r.dies_clima;
          zoomTemporada.boto($('h-zoom'), i >= 0 && zoomTemporada.pot(msDia(0), msDia(d.length - 1), msDia(i)), function () { pintaAlta(); pintaTemporada(); });
        }
        pintaCorba(t[0], t[1]); pintaBalanc(t[0]);
      }, function () {
        if (a !== E.temp) { return; }
        // Cap gràfic ni xifra d'una altra temporada sota el nom d'aquesta
        ['g-corba', 'g-balanc'].forEach(function (id) {
          if (window.graficProper) { graficProper.cancela($(id)); }
          if (E.grafs[id]) { E.grafs[id].destroy(); delete E.grafs[id]; }
        });
        ['b-acu', 'b-abl', 'b-emm', 'b-taxa'].forEach(function (id) { $(id).textContent = '–'; $(id + '-d').textContent = ''; });
        var no = 'No s\'han pogut carregar les dades de la temporada ' + nomTemp(a) + '.';
        avisa(no, pintaTemporada, $('f-corba')); $('f-balanc').textContent = ''; $('t-balanc').textContent = 'Neu caiguda, fosa i que queda';
        avisa(no, pintaTemporada);
      });
  }
  // Principi de temporada: l'eix s'apropa a les setmanes amb dades (comu.js zoomTemporada, com a la portada i a Clima).
  // Torna l'índex final de l'eix, o undefined per veure la temporada sencera. i = índex de l'última dada.
  function msDia(k) { var md = E.r.dies_clima[k], m = Number(md.slice(0, 2)); return new Date(m >= 10 ? E.temp : E.temp + 1, m - 1, Number(md.slice(3))).getTime(); }
  function fiEix(i) {
    var d = E.r.dies_clima;
    if (!window.zoomTemporada || E.temp !== E.actual || i == null || i < 0) { return undefined; }
    var mx = zoomTemporada.max(msDia(0), msDia(d.length - 1), msDia(i));
    if (mx == null) { return undefined; }
    var x = new Date(mx), k = d.indexOf(('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2));
    return k >= 0 ? k : undefined;
  }

  // =================== RESERVA ===================
  // Xifra arrodonida a dues xifres significatives (no té més precisió)
  function fmtV(v) { return '≈\u00a0' + fmtAprox(v); }   // ordre de magnitud, la mateixa regla que la targeta de dalt (fmtAprox)
  function fmtZ(v) { return v < 0.5 ? '< 1' : '≈\u00a0' + fmtAprox(v); }   // volum d'una zona (BETA): també només l'ordre de magnitud
  function isoDe(ms) { var d = new Date(ms); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function deN(t) { return (t === '1' ? 'd\'' : 'de ') + t; }   // «de l'ordre d'1 hm³»
  function diaMes(iso) { var d = new Date(iso + 'T00:00:00'); return d.getDate() + ' ' + MESOS[d.getMonth()]; }
  // Amb tot el Pirineu, l'estimació de l'aigua pot ser anterior a la imatge de l'est (actual.est): es diu amb la data
  function anteriorEst(dia) { var n = window.notaEst && window.notaEst(E.act); return n && n.data > dia ? 'anterior a la imatge de l\'est ' + dEl('del', diaMes(n.data)) : ''; }
  function pintaReserva() {
    temporada(E.actual).then(function (t) {
      var s = estat(t, E.zona), a = ultimAlta(E.actual), s2 = araS2(E.zona), hm3 = 0, q = '';
      $('r-zona').textContent = nomZona(E.zona);
      // 1. Quanta aigua: millor estimació (Sentinel-2 + estacions), experimental: només l'ordre de magnitud
      if (a) {
        hm3 = a.mm * a.x.area / 1000;
        $('k-alta-d').textContent = 'Ordre de magnitud · setmana ' + dEl('del', diaMes(a.d)) + ' · satèl·lit + estacions';
        // el mateix rang que el panell tècnic (banda d'error a les estacions, 8 dies de cada 10)
        if (hm3 >= 0.5 && E.alta.factor_baix && E.alta.factor_alt) {
          afegeix('rang 80\u00a0%: ' + nf(Math.max(1, hm3 * E.alta.factor_baix)) + '–' + nf(hm3 * E.alta.factor_alt) + '\u00a0hm³');
        }
        function afegeix(t) { var sp = document.createElement('span'); sp.textContent = t; $('k-alta-d').appendChild(document.createTextNode(' · ')); $('k-alta-d').appendChild(sp); }
        // Part de la zona tapada pels núvols aquella setmana: la neu que hi ha a sota s'estima amb terreny semblant (scripts de swe_alta)
        var vist = (a.x.s.vist || [])[a.i];
        if (vist != null && vist < 0.7) { afegeix(Math.round(100 * (1 - vist)) + '\u00a0% del terreny tapat pels núvols i estimat'); }
        // L'última setmana d'aquesta zona no és l'última de tot el Pirineu: els núvols l'hi tapaven massa
        var uT = ultimAlta(E.actual, TOT), enrere = !!uT && uT.d > a.d;
        if (enrere) { afegeix('La setmana ' + dEl('del', diaMes(uT.d)) + ' els núvols tapaven massa aquesta zona'); }
        // Una zona de l'est pot tenir una imatge més nova que l'estimació de l'aigua: es diu, perquè «66 km² de neu» i «cap aigua» no es contradiguin
        var abans = s2 && s2.data > a.d;
        if (abans) { afegeix('Estimació anterior a la imatge ' + dEl('del', diaMes(s2.data)) + ': els canvis de després no hi surten'); }
        var ne = E.zona === TOT && anteriorEst(a.d);
        if (ne) { afegeix(ne); }
        // Una estimació d'una setmana enrere no es diu en present
        var sd = 'La setmana ' + dEl('del', diaMes(a.d));
        q = hm3 <= 0 ? (abans || enrere ? sd + ', pràcticament no hi havia aigua guardada a la neu.' : 'Pràcticament no hi ha aigua guardada a la neu.') :
          hm3 < 0.5 ? (enrere ? sd + ', la neu guardava menys d\'1\u00a0hm³ d\'aigua (estimació BETA).' : 'La neu guarda menys d\'1\u00a0hm³ d\'aigua (estimació BETA).') :
            (enrere ? sd + ', la neu guardava' : 'La neu guarda') + ' de l\'ordre ' + deN(fmtAprox(hm3)) + '\u00a0hm³ d\'aigua (estimació BETA).';
      } else if (s) {
        hm3 = s.swe * area() / 1000;
        $('k-alta-d').textContent = 'Model ERA5-Land, ' + s.data.getDate() + ' ' + MESOS[s.data.getMonth()] + ', que sol quedar-se curt: ' + (E.altaKo ? 'no s\'ha pogut carregar l\'estimació amb satèl·lit' : 'encara no hi ha estimació amb satèl·lit');
        q = hm3 <= 0 ? 'Pràcticament no hi ha aigua guardada a la neu.' : hm3 < 0.5 ? 'Segons el model ERA5-Land, la neu guarda menys d\'1\u00a0hm³ d\'aigua; probablement n\'hi ha més.' : 'Segons el model ERA5-Land, la neu guarda de l\'ordre ' + deN(fmtAprox(hm3)) + '\u00a0hm³ d\'aigua; probablement n\'hi ha més.';
      } else {
        $('k-alta-d').textContent = '';
        q = 'Encara no hi ha neu.';
      }
      // 2. Molta o poca neu: superfície nevada de Sentinel-2 vs. les altres temporades (la mateixa xifra que la portada)
      if (s2 && s2.poca) {   // serie-s2.js: gairebé mai no hi ha neu en aquesta data; només els km²
        $('k-anom-et').textContent = 'Superfície nevada';
        $('k-anom').innerHTML = kmNeu(s2.km2) + '<span class="unitat">km²</span>';
        $('k-anom-d').textContent = 'Sentinel-2, ' + diaMes(s2.data);
      } else if (s2 && s2.r != null) {
        var rT = window.pctPetit(s2.r, s2.km2);   // mai «0 %» si hi ha neu
        $('k-anom').textContent = (rT || s2.r) + '\u00a0%';
        $('k-anom-d').textContent = kmNeu(s2.km2) + '\u00a0km² nevats ' + dEl('el', diaMes(s2.data)) + (s2.n < 5 ? ' · comparats només amb ' + s2.n + ' temporades anteriors de Sentinel-2' : ' · superfície habitual de Sentinel-2, ' + s2.rang);
        // Amb posició entre temporades: primer els km² i la posició, i el % de l'habitual al detall (l'ordre de tot el web)
        var pT = window.posicioText && window.posicioText(s2.pos);
        $('k-anom-et').textContent = pT ? 'Superfície nevada' : 'Neu comparada amb l\'habitual per a aquesta data';
        if (pT) {
          $('k-anom').innerHTML = kmNeu(s2.km2) + '<span class="unitat">km²</span>';
          $('k-anom-d').textContent = (rT || s2.r) + '\u00a0% de l\'habitual · Sentinel-2, ' + diaMes(s2.data);
          var sp = document.createElement('span'); sp.className = 'pos-temp'; sp.setAttribute('translate', 'no'); sp.textContent = pT.sencer;
          $('k-anom-d').insertBefore(sp, $('k-anom-d').firstChild);
        }
      } else {
        $('k-anom').textContent = '–';
        $('k-anom-d').textContent = s2 ? 'Encara no hi ha prou imatges per comparar' : '';
      }
      $('r-quant').textContent = q;
      $('h-resposta').classList.remove('espera');
    });
  }

  // =================== MILLOR ESTIMACIÓ SETMANAL ===================
  function pintaAlta() {
    if (!E.alta) { return; }
    var dies = E.r.dies_clima, s = estil(), ds = [], anys = Object.keys(E.alta.temporades).map(Number).filter(function (a) { return a <= E.actual; }).sort();
    if (!anys.length) { return; }
    // La temporada anterior que destaca: la triada a dalt o, amb la d'ara, la passada
    var ref = E.temp !== E.actual && anys.indexOf(E.temp) >= 0 ? E.temp : E.actual - 1;
    $('g-alta-g').hidden = false;
    function serie(a, f) {
      var x = alta(a), out = dies.map(function () { return null; });
      if (!x) { return out; }
      x.t.dies.forEach(function (d, i) { var k = idxDia(d); if (k >= 0 && x.s.mm[i] != null) { out[k] = x.conv(x.s.mm[i] * f); } });
      return out;
    }
    anys.forEach(function (a) {
      if (a === E.actual) { return; }
      ds.push({ label: nomTemp(a), data: serie(a, 1), borderColor: a === ref ? (fosc() ? 'rgba(154,171,194,.95)' : 'rgba(71,85,105,.85)') : (fosc() ? 'rgba(154,171,194,.55)' : 'rgba(91,100,117,.3)'), borderWidth: a === ref ? 2 : 1.2, pointRadius: 0, spanGaps: true, tension: 0.2 });
    });
    if (anys.indexOf(E.actual) >= 0) {
      ds.push({ label: 'Marge alt', data: serie(E.actual, E.alta.factor_alt), borderWidth: 0, pointRadius: 0, fill: false, spanGaps: true, tension: 0.2 });
      ds.push({ label: 'Marge orientatiu', nomA11y: 'Marge baix', data: serie(E.actual, E.alta.factor_baix), borderWidth: 0, pointRadius: 0, fill: '-1', spanGaps: true, tension: 0.2, backgroundColor: fosc() ? 'rgba(167,139,250,.25)' : 'rgba(124,58,237,.15)' });
      ds.push({ label: nomTemp(E.actual), data: serie(E.actual, 1), borderColor: lila(), backgroundColor: lila(), borderWidth: 2.5, pointRadius: 2.5, spanGaps: true, tension: 0.2 });
    }
    $('t-alta').textContent = 'Millor estimació setmanal (' + uTxt() + ') · ' + nomZona(E.zona);
    graf('g-alta', {
      type: 'line', data: { labels: dies.map(etDia), datasets: ds },
      // «indexDades» (grafics.js): sèries setmanals amb buits; amb «index» el globus només sortia sobre el dia exacte
      options: { maintainAspectRatio: false, animation: false, interaction: { mode: Chart.Interaction.modes.indexDades ? 'indexDades' : 'index', intersect: false },
        plugins: { legend: { labels: { color: s.c, boxWidth: 12, filter: function (l) { return l.text !== 'Marge alt'; } } },
          tooltip: { filter: function (it) { return it.raw != null && it.dataset.label !== 'Marge alt'; }, callbacks: { label: function (x) { return x.dataset.label.replace('Marge orientatiu', 'Marge baix') + ': ' + nf(x.raw, E.unitat === 'mm' ? 1 : 0) + ' ' + uTxt(); } } } },
        scales: { x: { min: 0, max: fiEix(ultimAlta(E.actual) ? idxDia(ultimAlta(E.actual).d) : -1), ticks: { color: s.c, autoSkip: false, maxRotation: 0, callback: function (v, i) { return etiquetaMes(this, dies[i]); } }, grid: { color: s.gr } },
                  y: { min: 0, title: { display: true, text: uTxt(), color: s.c }, ticks: { color: s.c }, grid: { color: s.gr } } } }
    });
    var u = ultimAlta(E.actual), vU = u && u.x.conv(u.mm);
    // Les altres temporades per les mateixes dates: l'estimació més propera, a 7 dies com a màxim (hi ha setmanes tapades)
    var abans = !u ? [] : anys.filter(function (a) { return a < E.actual; }).map(function (a) {
      var x = alta(a), k0 = idxDia(u.d), m = null;
      if (x) { x.t.dies.forEach(function (d, i) { var dk = Math.abs(idxDia(d) - k0); if (x.s.mm[i] != null && dk <= 7 && (!m || dk < m.dk)) { m = { dk: dk, mm: x.s.mm[i] }; } }); }
      return m && m.mm;
    }).filter(function (v) { return v != null; });
    var mes = abans.filter(function (v) { return v > u.mm; }).length;
    conclusio('f-alta', !u ? ['Encara no hi ha cap estimació aquesta temporada.'] : [
      'Última estimació (' + etDia(u.d.slice(5)) + '): ' + (vU < 0.5 ? 'menys d\'1' : 'de l\'ordre ' + deN(fmtAprox(vU))) + ' ' + uTxt() + ' d\'aigua.',
      abans.length < 3 || (!mes && u.mm <= 0) ? '' : mes === abans.length ? 'Per les mateixes dates n\'hi havia més en totes les ' + mes + ' temporades anteriors.' :
        mes ? 'Per les mateixes dates n\'hi havia més en ' + mes + ' de les ' + abans.length + ' temporades anteriors.' : 'Per les mateixes dates no n\'hi havia tanta en cap de les ' + abans.length + ' temporades anteriors.']);
    conclusio('n-alta', u ? ['No surten les setmanes amb menys del 30\u00a0% del terreny vist.', 'A les altres, la neu de sota els núvols s\'estima amb terreny semblant.'] : []);
  }

  // =================== CORBA SWE ===================
  function pintaCorba(t, ant) {
    var c = E.r.clima[E.zona].swe, s = estil(), dies = E.r.dies_clima;
    function m(arr) { return arr.map(function (v) { return u(v); }); }
    var ds = [
      { label: 'Màxim', data: m(c.max), borderWidth: 0, pointRadius: 0, fill: false },
      { label: 'Rang mínim–màxim', nomA11y: 'Mínim', data: m(c.min), borderWidth: 0, pointRadius: 0, fill: '-1', backgroundColor: fosc() ? 'rgba(154,171,194,.07)' : 'rgba(107,114,128,.06)' },
      { label: 'P90', data: m(c.p90), borderWidth: 0, pointRadius: 0, fill: false },
      { label: '8 de cada 10 temporades', nomA11y: 'P10', data: m(c.p10), borderWidth: 0, pointRadius: 0, fill: '-1', backgroundColor: fosc() ? 'rgba(154,171,194,.16)' : 'rgba(107,114,128,.12)' },
      { label: 'Mitjana ' + periode(), data: m(c.mitjana), borderColor: s.c, borderDash: [5, 4], borderWidth: 1.5, pointRadius: 0 }
    ];
    if (ant) { ds.push({ label: nomTemp(E.temp - 1), data: m(sense29(ant, ant.era5[E.zona].swe)), borderColor: fosc() ? '#94a3b8' : '#64748b', borderWidth: 1.5, pointRadius: 0 }); }
    var swe = sense29(t, t.era5[E.zona].swe);
    ds.push({ label: nomTemp(E.temp), data: m(swe), borderColor: s.neu, borderWidth: 2.5, pointRadius: 0, degradat: true });
    ds.forEach(function (d) { d.tension = 0.2; d.spanGaps = false; });
    $('t-corba').textContent = 'Aigua a la neu segons el model ERA5-Land (' + uTxt() + ') · ' + nomZona(E.zona);
    graf('g-corba', {
      type: 'line', data: { labels: dies.map(etDia), datasets: ds },
      options: { maintainAspectRatio: false, animation: false, interaction: { mode: 'index', intersect: false },
        plugins: { legend: { labels: { color: s.c, boxWidth: 12, filter: function (l) { return l.text !== 'Màxim' && l.text !== 'P90'; } } },
          tooltip: { filter: function (it) { return it.raw != null; }, callbacks: { label: function (x) { return (x.dataset.nomA11y || x.dataset.label) + ': ' + nf(x.raw, decU(x.raw)) + ' ' + uTxt(); } } } },
        scales: { x: { min: 0, max: fiEix(ultim(swe)), ticks: { color: s.c, autoSkip: false, maxRotation: 0, callback: function (v, i) { return etiquetaMes(this, dies[i]); } }, grid: { color: s.gr } },
                  y: { min: 0, title: { display: true, text: uTxt(), color: s.c }, ticks: { color: s.c }, grid: { color: s.gr } } } }
    });
    var st = estat(t, E.zona);
    var pic = (E.r.indicadors[String(E.temp)] || {})[E.zona] || {}, mx = maxims(E.zona);
    if (pic.complet && pic.data_swe_max && mx.mitj != null) {   // temporada acabada: l'última dada (juliol) sempre és zero i no diu res
      var vp = mx.pics[E.r.temporades.indexOf(E.temp)];
      conclusio('f-corba', ['Màxim de la temporada ' + nomTemp(E.temp) + ': ' + nf(vp) + ' ' + uTxt() + ' (' + dataCat(pic.data_swe_max) + '), el ' + Math.round(100 * vp / mx.mitj) + '\u00a0% de la mitjana dels màxims.']);
    } else {
      conclusio('f-corba', !st ? [] : [
        'Última dada (' + etDia(st.md) + '): ' + fmtF(st.swe) + (st.mitjana >= MIN_MITJANA ? ', ' + Math.round(100 * st.swe / st.mitjana) + '\u00a0% de la mitjana.' : '.'),
        st.mitjana >= MIN_MITJANA ? posicio(st) + '.' : 'Per aquestes dates, el model hi sol tenir massa poca neu per donar-ne un percentatge.']);
    }
  }

  // =================== BALANÇ ===================
  function pintaBalanc(t) {
    var e = t.era5[E.zona], s = estil(), i = ultim(e.swe), dies = E.r.dies_clima, k29 = dia29(t);
    var acu = [], abl = [], emm = [], a = 0, b = 0;
    for (var k = 0; acu.length < dies.length; k++) {
      if (k > i) { acu.push(null); abl.push(null); emm.push(null); continue; }
      a += e.neu[k] || 0; b += e.fusio[k] || 0;
      if (k === k29) { continue; }   // el 29 de febrer se suma, però no té lloc a l'eix
      acu.push(u(a)); abl.push(u(b)); emm.push(u(e.swe[k]));
    }
    var st = estat(t, E.zona);
    if (st) {
      var res = st.acu - st.abl - st.swe, diaT = 'Model ERA5-Land, ' + st.data.getDate() + ' ' + MESOS[st.data.getMonth()] + ' ' + st.data.getFullYear();
      $('b-acu').textContent = fmtU(st.acu); $('b-acu-d').textContent = nf(st.acu) + '\u00a0mm de neu (en aigua) des de l\'1 d\'octubre';
      $('b-abl').textContent = fmtU(st.abl); $('b-abl-d').textContent = st.acu > 0 ? (st.abl >= st.acu ? 'Ja s\'ha fos tot el que ha caigut' : Math.round(100 * st.abl / st.acu) + '\u00a0% del que ha caigut ja s\'ha fos') : '';
      $('b-emm').textContent = fmtU(st.swe); // La data de l'última dada, sempre; la diferència, només si es veu en les unitats triades (un «0 hm³» no diu res)
      var de = $('b-emm-d'); de.textContent = '';
      [diaT, Math.abs(u(res)) >= 0.5 ? 'Diferència no explicada (sublimació, pluja sobre neu, model): ' + fmtU(res) : ''].forEach(function (x, n) {
        if (!x) { return; }
        if (n) { de.appendChild(document.createTextNode(' · ')); }
        var sp = document.createElement('span'); sp.textContent = x; de.appendChild(sp);
      });
      $('b-taxa').textContent = st.taxa == null ? '–' : nf(st.taxa, 1) + '\u00a0mm/dia';
      $('b-taxa-d').textContent = st.taxa == null ? '' : '≈\u00a0' + nf(st.taxa * area() / 1000, 1) + '\u00a0hm³/dia d\'aigua de fusió segons el model ERA5-Land (sol quedar-se curt; no és el cabal dels rius)';
    }
    conclusio('f-balanc', !st ? [] : !(st.acu > 0) ? ['Segons el model, encara no hi ha nevat aquesta temporada.'] :
      st.abl >= st.acu ? ['Segons el model, tota la neu caiguda de l\'1 d\'octubre ' + dEl('al', etDia(st.md)) + ' (' + fmtF(st.acu) + ' en aigua) ja s\'ha fos.'] :
      ['Segons el model, de la neu caiguda de l\'1 d\'octubre ' + dEl('al', etDia(st.md)) + ' (' + fmtF(st.acu) + ' en aigua) ja se n\'ha fos el ' + Math.round(100 * st.abl / st.acu) + '\u00a0%.']);
    // En dos trossos: el nom sencer és al diccionari (es/en) i la resta es tradueix sola
    var tb = $('t-balanc'); tb.textContent = '';
    tb.appendChild(document.createTextNode('Neu caiguda, fosa i que queda')); tb.appendChild(document.createTextNode(' (' + uTxt() + ') · ' + nomZona(E.zona) + ' · ' + nomTemp(E.temp)));
    graf('g-balanc', {
      type: 'line', data: { labels: dies.map(etDia), datasets: [
        { label: 'Neu caiguda', data: acu, borderColor: s.neu, backgroundColor: s.neu, borderWidth: 2, pointRadius: 0 },
        { label: 'Neu fosa', data: abl, borderColor: fosc() ? '#f97316' : '#ea580c', backgroundColor: fosc() ? '#f97316' : '#ea580c', borderWidth: 2, pointRadius: 0 },
        { label: 'Neu que queda', data: emm, borderColor: fosc() ? '#10b981' : '#059669', backgroundColor: 'rgba(16,185,129,.2)', fill: 'origin', borderWidth: 2, pointRadius: 0 }
      ] },
      options: { maintainAspectRatio: false, animation: false, interaction: { mode: 'index', intersect: false },
        plugins: { legend: { labels: { color: s.c, boxWidth: 12 } }, tooltip: { filter: function (it) { return it.raw != null; }, callbacks: { label: function (x) { return x.dataset.label + ': ' + nf(x.raw, decU(x.raw)) + ' ' + uTxt(); } } } },
        scales: { x: { min: 0, max: fiEix(ultim(emm)), ticks: { color: s.c, autoSkip: false, maxRotation: 0, callback: function (v, j) { return etiquetaMes(this, dies[j]); } }, grid: { color: s.gr } },
                  y: { min: 0, title: { display: true, text: uTxt() + ' acumulats', color: s.c }, ticks: { color: s.c }, grid: { color: s.gr } } } }
    });
  }

  // =================== CONQUES ===================
  function filesConques(t) {
    return E.r.zones.filter(function (z) { return z !== TOT; }).map(function (z) {
      var s = estat(t, z), ind = E.r.indicadors[String(E.actual - 1)] && E.r.indicadors[String(E.actual - 1)][z];
      var swe = s ? s.swe : 0, mit = s ? s.mitjana : null;
      var a = ultimAlta(E.actual, z);
      return { z: z, swe: swe, vol: swe * area(z) / 1000, pc: mit >= MIN_MITJANA ? Math.round(100 * swe / mit) : null, pic: ind && ind.swe_max_hm3, alta: a ? a.mm * a.x.area / 1000 : null, dia: a && a.d };
    });
  }
  // L'última setmana amb estimació a TOTES les zones. Una setmana amb núvols pot deixar-ne alguna sense: amb l'última de cada zona,
  // les barres sumaven setmanes diferents i sortia per davant la zona amb la dada més nova, no la que tenia més aigua (29-XII-2026)
  function setmanaComuna(zones) {
    var xs = zones.map(function (z) { return alta(E.actual, z); });
    if (!xs.length || !xs.every(Boolean)) { return null; }
    for (var i = xs[0].t.dies.length - 1; i >= 0; i--) {
      if (xs.every(function (x) { return x.s.mm[i] != null; })) {
        return { d: xs[0].t.dies[i], hm3: xs.map(function (x) { return x.s.mm[i] * x.area / 1000; }) };
      }
    }
    return null;
  }
  function pintaConques() {
    temporada(E.actual).then(function (t) {
      var f = filesConques(t); E.files = f;
      var com = setmanaComuna(f.map(function (r) { return r.z; }));
      f.forEach(function (r, i) { r.vb = com ? com.hm3[i] : r.vol; });
      var tot = f.reduce(function (x, y) { return x + y.vb; }, 0), ud = ultimAlta(E.actual);
      var dif = f.some(function (r) { return r.dia !== f[0].dia; });   // zones amb l'última estimació de setmanes diferents: cadascuna amb la seva data
      $('c-taula').querySelector('tbody').innerHTML = f.map(function (r) {
        return '<tr data-z="' + esc(r.z) + '"' + (r.z === E.zona ? ' class="triada"' : '') + '><td>' + esc(r.z) + '</td>' +
          // Primer la millor estimació (Sentinel-2 + estacions); després el model ERA5-Land, com a context
          (E.alta ? '<td class="n c-alta">' + (r.alta == null ? '–' : fmtZ(r.alta) + '\u00a0hm³' + (dif ? '<br><small>' + diaMes(r.dia) + '</small>' : '')) + '</td>' : '') +
          '<td class="n"><span><i style="display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:5px;background:' + colorAnom(r.pc) + '"></i>' + (r.pc == null ? '–' : r.pc + '\u00a0%') + '</span></td>' +
          '<td class="n">' + nf(r.swe) + '\u00a0mm</td><td class="n">' + fmtVol(r.vol) + '\u00a0hm³</td><td class="n">' + (r.pic ? nf(r.pic) + '\u00a0hm³' : '–') + '</td>' +
          '<td class="n">' + nf(area(r.z)) + '\u00a0km²</td><td class="ajusta">' + esc(RIUS[r.z] ? RIUS[r.z][0] : '') + (RIUS[r.z] ? '<br><small>' + esc(RIUS[r.z][1]) + '</small>' : '') + '</td></tr>';
      }).join('');
      $('c-taula').querySelectorAll('tbody tr').forEach(function (tr) { tr.addEventListener('click', function () { triaZona(tr.getAttribute('data-z')); }); });
      var ord = f.slice().sort(function (a, b) { return b.vb - a.vb; }), max = ord.length ? Math.max(ord[0].vb, 0.001) : 1;
      $('c-barres').innerHTML = ord.map(function (r) {
        return '<div class="m-comp-fila' + (r.z === E.zona ? ' m-comp-neu' : '') + '"><span>' + esc(r.z) + '</span><span class="m-barra"><i style="width:' + (100 * r.vb / max) + '%;background:' + (com ? lila() : estil().neu) + '"></i></span><b>' + (com ? fmtZ(r.vb) : fmtVol(r.vb)) + '\u00a0hm³</b>' +
          '<small>' + (tot > 0 && r.vb > 0 ? (100 * r.vb / tot < 1 ? '< 1' : Math.round(100 * r.vb / tot)) + '\u00a0% del total' : '') + '</small></div>';
      }).join('');
      $('c-escala').innerHTML = ESCALA.map(function (e) { return '<span><i style="background:' + e[1] + '"></i>' + e[2] + '</span>'; }).join('') + '<span><i style="background:#8a94a6"></i>Sense referència</span>';
      // Cada quadre amb la seva data: el model i l'estimació setmanal no són del mateix dia
      var em = estat(t, TOT), diaM = em ? 'Model ERA5-Land, ' + em.data.getDate() + ' ' + MESOS[em.data.getMonth()] + ' ' + em.data.getFullYear() : '';
      $('n-mapa').textContent = diaM;
      $('n-barres').textContent = com ? 'Millor estimació, setmana ' + dEl('del', diaMes(com.d)) : diaM;
      var nb = com && anteriorEst(com.d);
      if (nb) { var sb = document.createElement('span'); sb.textContent = nb; $('n-barres').appendChild(document.createTextNode(' · ')); $('n-barres').appendChild(sb); }
      if (com && ud && ud.d !== com.d) {
        var sm = document.createElement('span'), llengua = document.documentElement.lang.slice(0, 2);
        // Les dates varien cada setmana. La frase no depèn de l'arribada del diccionari.
        sm.setAttribute('translate', 'no');
        var diaVolum = new Date(ud.d + 'T00:00:00').toLocaleDateString(llengua === 'en' ? 'en-GB' : 'es-ES', {day:'numeric', month:'short'});
        sm.textContent = llengua === 'en' ? 'The volume above is for the week of ' + diaVolum + '. Clouds obscured too much of some areas to compare all zones.' :
          llengua === 'es' ? 'El volumen de arriba es de la semana del ' + diaVolum + '. Las nubes ocultaban demasiado terreno en algunas zonas para compararlas todas.' :
          'El volum de dalt és de la setmana ' + dEl('del', diaMes(ud.d)) + '. Els núvols hi tapaven massa alguna zona per comparar-les totes.';
        sm.style.display = 'block';   // línia pròpia: la frase d'abans acaba en punt o no segons l'idioma («24 des.», «in the east»)
        $('n-barres').appendChild(document.createTextNode(' ')); $('n-barres').appendChild(sm);
      }
      // Les conclusions del mapa i de les barres: les mateixes xifres que hi ha pintades
      var amb = f.filter(function (r) { return r.pc != null; }), baix = amb.filter(function (r) { return r.pc < 75; }).length, alt = amb.filter(function (r) { return r.pc >= 125; }).length;
      var elD = em ? dEl('El', etDia(em.md)) : '';
      conclusio('f-mapa', !amb.length ? ['Per aquestes dates, el model hi sol tenir massa poca neu per comparar les zones.'] : [
        baix ? elD + ', zones amb menys del 75\u00a0% de la mitjana: ' + baix + ' de ' + f.length + '.' : '',
        alt ? elD + ', zones amb més del 125\u00a0% de la mitjana: ' + alt + ' de ' + f.length + '.' : '',
        !baix && !alt ? elD + ', cap zona no s\'aparta gaire de la mitjana.' : '',
        amb.length < f.length ? 'Zones sense percentatge, perquè el model hi sol tenir massa poca neu: ' + (f.length - amb.length) + '.' : '']);
      conclusio('f-barres', tot > 0 ? [com ? 'La setmana ' + dEl('del', diaMes(com.d)) + ', la zona amb més aigua:' : 'Segons el model ERA5-Land, la zona amb més aigua:', ord[0].z, '(' + Math.round(100 * ord[0].vb / tot) + '\u00a0% del total).'] : ['Pràcticament no hi ha aigua guardada a la neu.']);
      if (E.capa) { E.capa.setStyle(estilZona); }
      pintaFranges();
    });
  }
  function pintaFranges() {
    // La temporada més recent que tingui el repartiment per cota (la en curs pot no tenir-ne encara)
    var anys = E.alta ? Object.keys(E.alta.temporades).sort().reverse() : [], t = null;
    var tAny = null;
    for (var i = 0; i < anys.length && !t; i++) { var x = E.alta.temporades[anys[i]]; if (x.franges) { t = x; tAny = anys[i]; } }
    if (!t) { return; }
    var cl = Object.keys(t.franges).sort(function (a, b) { return a - b; }), s = estil();
    var et = cl.map(function (c) { var c2 = Number(c) + 200; return c2 > 3000 ? '> ' + nf(Number(c)) + '\u00a0m' : nf(Number(c)) + '–' + nf(c2) + '\u00a0m'; });
    var fb = E.alta.factor_baix, fa = E.alta.factor_alt, dd = new Date(t.data_franges + 'T00:00:00');
    $('c-franges-g').hidden = false;
    $('t-franges').textContent = 'On és l\'aigua: volum per franja de cota · Tot el Pirineu català · ' + dd.getDate() + ' ' + MESOS[dd.getMonth()] + ' ' + dd.getFullYear();
    // Si encara no hi ha repartiment d'aquesta temporada, es diu clarament que és d'una altra
    var antiga = Number(tAny) !== E.actual, lloc = $('g-franges').parentNode;
    if (antiga) { $('t-franges').appendChild(document.createTextNode(' (temporada ' + nomTemp(Number(tAny)) + ')')); }
    // A principi de temporada no es mostra d'entrada un gràfic d'una altra temporada: es pot obrir amb un botó
    lloc.hidden = antiga && !E.frAntiga;
    if (lloc.hidden) {
      conclusio('f-franges', []);
      $('t-franges').textContent = 'On és l\'aigua: volum per franja de cota';
      $('n-franges').textContent = 'Aquesta temporada encara no hi ha cap estimació d\'alta resolució per franja de cota. ';
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'm-comparteix';
      b.textContent = 'Mostra la de la temporada ' + nomTemp(Number(tAny));
      b.addEventListener('click', function () { E.frAntiga = true; pintaFranges(); });
      $('n-franges').appendChild(b);
      return;
    }
    graf('g-franges', {
      type: 'bar', data: { labels: et, datasets: [
        { label: 'Alta resolució (Sentinel-2 + estacions)', data: cl.map(function (c) { return t.franges[c].hm3; }), backgroundColor: lila(), borderRadius: 3 },
        { label: 'ERA5-Land', data: cl.map(function (c) { return t.franges[c].era5_hm3; }), backgroundColor: fosc() ? 'rgba(90,162,255,.3)' : 'rgba(31,111,235,.22)', borderColor: s.neu, borderWidth: 1.5, borderRadius: 3 }   // clara i amb vora: es distingeix sense el color
      ] },
      options: { maintainAspectRatio: false, animation: false, interaction: barresTactil(),
        plugins: { legend: { labels: { color: s.c, boxWidth: 12 } },
          tooltip: { callbacks: { label: function (x) { var f = t.franges[cl[x.dataIndex]]; return x.dataset.label + ': ' + nf(x.raw, x.raw < 10 ? 1 : 0) + '\u00a0hm³' + (x.datasetIndex === 0 ? ' · ' + nf(f.neu_km2) + '\u00a0km² nevats' + (f.gruix_cm != null ? ' · ' + nf(f.gruix_cm) + '\u00a0cm de gruix mitjà' : '') : ''); } } } },
        scales: { x: { ticks: { color: s.c, maxRotation: 0, autoSkip: true }, grid: { display: false } }, y: { min: 0, title: { display: true, text: 'hm³', color: s.c }, ticks: { color: s.c }, grid: { color: s.gr } } } }
    });
    var tot = cl.reduce(function (a, c) { return a + (t.franges[c].hm3 || 0); }, 0), e5 = cl.reduce(function (a, c) { return a + (t.franges[c].era5_hm3 || 0); }, 0);
    var alts = cl.filter(function (c) { return Number(c) >= 2200; }).reduce(function (a, c) { return a + (t.franges[c].hm3 || 0); }, 0);
    $('n-franges').textContent = 'Total: ' + fmtV(tot) + '\u00a0hm³ (rang 80\u00a0%: ' + nf(Math.max(1, tot * fb)) + '–' + nf(tot * fa) + '\u00a0hm³; el volum no està validat), davant de ' + fmtV(e5) + '\u00a0hm³ d\'ERA5-Land a la mateixa àrea.';
    conclusio('f-franges', tot > 0 ? ['La setmana ' + dEl('del', diaMes(t.data_franges)) + ', el ' + Math.round(100 * alts / tot) + '\u00a0% de l\'aigua era per sobre dels ' + nf(2200) + '\u00a0m.'] : []);
    // El repartiment per cotes pot ser d'una setmana anterior a la xifra de dalt: es diu, perquè no semblin dues xifres del mateix dia
    var uA = !antiga && ultimAlta(E.actual);
    if (uA && uA.d !== t.data_franges) {
      var sp = document.createElement('span');
      sp.textContent = ' El repartiment és de la setmana ' + dEl('del', diaMes(t.data_franges)) + ', no de la ' + dEl('del', diaMes(uA.d)) + ' com la xifra de dalt.';
      $('n-franges').appendChild(sp);
    }
    // Frase a part (perquè es tradueixi sola): el gràfic és d'una temporada anterior
    if (antiga) { $('n-franges').insertBefore(document.createTextNode('Aquesta temporada encara no hi ha cap estimació d\'alta resolució: el gràfic mostra l\'última disponible, de la temporada ' + nomTemp(Number(tAny)) + '. '), $('n-franges').firstChild); }
  }
  function estilZona(f) {
    var r = (E.files || []).filter(function (x) { return x.z === f.properties.nom; })[0];
    return { color: f.properties.nom === E.zona ? '#e11d48' : '#fff', weight: f.properties.nom === E.zona ? 3 : 1.5, fillColor: colorAnom(r ? r.pc : null), fillOpacity: 0.75 };
  }
  // El mapa (6-7 MB de rajoles) es crea quan s'hi acosta la pantalla
  function mapaConques() {
    var el = $('c-mapa');
    if (!('IntersectionObserver' in window)) { creaMapaConques(); return; }
    var io = new IntersectionObserver(function (es) {
      if (es.some(function (e) { return e.isIntersecting; })) { io.disconnect(); creaMapaConques(); }
    }, { rootMargin: '600px 0px' });
    io.observe(el);
  }
  function creaMapaConques() {
    var el = $('c-mapa');
    // Amb el dit, arrossegar el mapa amb un sol dit atrapava el scroll de la pàgina (i el mapa se n'anava fora de les zones):
    // a les pantalles tàctils sense ratolí, un dit fa scroll de la pàgina i dos dits fan zoom i mouen el mapa
    var tactil = window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches;
    var mapa = L.map('c-mapa', { scrollWheelZoom: false, zoomSnap: 0.25, dragging: !tactil });
    (window.fonsNitid || L.tileLayer)(ICGC + 'topografic/MON3857NW/{z}/{x}/{y}.png', { maxZoom: 18, attribution: window.credit('icgc-mapa') }).addTo(mapa);
    if (window.velFons) { window.velFons(mapa); }   // fons en color amb un vel gris translúcid, perquè la neu ressalti (comu.js)
    Promise.all([json('dades/zones.geojson'), temporada(E.actual)]).then(function (r) {
      E.files = filesConques(r[1]);
      E.capa = L.geoJSON(r[0], {
        style: estilZona,
        onEachFeature: function (f, l) {
          var x = E.files.filter(function (y) { return y.z === f.properties.nom; })[0];
          l.bindTooltip('<b>' + esc(f.properties.nom) + '</b><br>' + (x ? fmtVol(x.vol) + '\u00a0hm³ · ' + nf(x.swe) + '\u00a0mm' + (x.pc != null ? ' · ' + x.pc + '\u00a0% del normal' : '') : ''), { sticky: true });
          l.on('click', function () { triaZona(f.properties.nom); });
        }
      }).addTo(mapa);
      mapa.fitBounds(E.capa.getBounds());
    }).catch(function (e) {      // sense les zones, un mapa buit no s'entén: es diu
      if (window.console) { console.warn('zones', e); }
      mapa.setView([42.45, 1.4], 8);
      var avis = document.createElement('p'); avis.className = 'mapa-falla'; avis.setAttribute('role', 'status');
      avis.textContent = 'No s\'han pogut carregar les zones del mapa.'; el.appendChild(avis);
    });
  }

  // =================== SÈRIE HISTÒRICA ===================
  // Màxim d'aigua de cada temporada en les unitats triades, i la mitjana de les acabades
  function maxims(z) {
    var ind = E.r.temporades.map(function (a) { return (E.r.indicadors[String(a)] || {})[z] || {}; });
    var pics = ind.map(function (x) { return x.swe_max_mm == null ? null : (E.unitat === 'hm3' ? (x.swe_max_hm3 != null ? x.swe_max_hm3 : x.swe_max_mm * area(z) / 1000) : x.swe_max_mm); });
    var compl = pics.filter(function (v, i) { return v != null && ind[i].complet; });
    return { ind: ind, pics: pics, mitj: compl.length ? compl.reduce(function (a, b) { return a + b; }, 0) / compl.length : null };
  }
  // El model i la millor estimació no sempre concorden: si l'hivern més pobre del model és dels dos més rics de l'estimació, es diu
  function minimDubtos(a) {
    if (!E.alta) { return ''; }
    var v = Object.keys(E.alta.temporades).map(Number).filter(function (x) { return x < E.actual; }).map(function (x) { var s = alta(x); return { a: x, m: s ? Math.max.apply(null, s.s.mm.map(function (y) { return y || 0; })) : 0 }; })
      .sort(function (p, q) { return q.m - p.m; }), k = v.map(function (x) { return x.a; }).indexOf(a);
    return v.length < 4 || k < 0 || k > 1 ? '' : 'El mínim del ' + nomTemp(a) + ' és dubtós: segons la millor estimació (satèl·lit i estacions), aquell hivern va ser ' +
      (k ? 'el segon amb més aigua' : 'el que va tenir més aigua') + ' des del ' + nomTemp(Math.min.apply(null, v.map(function (x) { return x.a; }))) + '.';
  }
  function pintaHistoric() {
    var r = E.r, s = estil(), anys = r.temporades, z = E.zona;
    var mxs = maxims(z), ind = mxs.ind, pics = mxs.pics, mitj = mxs.mitj;
    $('t-pic').textContent = 'Màxim d\'aigua a la neu de cada hivern (' + uTxt() + ') · ' + nomZona(z);
    graf('g-pic', {
      type: 'bar', data: { labels: anys.map(nomTemp), datasets: [
        { type: 'line', label: 'Mitjana de les temporades completes', data: anys.map(function () { return mitj; }), borderColor: s.c, borderDash: [5, 4], borderWidth: 1.5, pointRadius: 0 },
        { label: 'Màxim de la temporada', data: pics, backgroundColor: anys.map(function (a, i) { return ind[i].complet ? s.neu : (fosc() ? 'rgba(154,171,194,.5)' : 'rgba(107,114,128,.53)'); }), borderRadius: 3 }
      ] },
      options: { maintainAspectRatio: false, animation: false, interaction: barresTactil(),
        plugins: { legend: { labels: { color: s.c, boxWidth: 12 } },
          tooltip: { callbacks: { label: function (x) { if (x.dataset.type === 'line') { return 'Mitjana: ' + nf(x.raw) + ' ' + uTxt(); } var d = ind[x.dataIndex]; return 'Pic: ' + nf(x.raw) + ' ' + uTxt() + (d.data_swe_max ? ' ' + dEl('el', dataCat(d.data_swe_max)) : '') + (d.complet ? '' : ' (temporada en curs)'); } } } },
        scales: { x: { ticks: { color: s.c, maxRotation: 0, autoSkip: true, autoSkipPadding: 12 }, grid: { display: false } }, y: { min: 0, title: { display: true, text: uTxt(), color: s.c }, ticks: { color: s.c }, grid: { color: s.gr } } } }
    });
    $('n-pic').textContent = 'En gris, la temporada en curs (màxim provisional). Mitjana dels màxims: ' + (mitj == null ? '–' : nf(mitj, E.unitat === 'mm' ? 1 : 0) + ' ' + uTxt()) + '.';
    // Període de fusió (barres flotants en dies des de l'1 d'octubre)
    // L'eix va del mes del màxim més aviat al de la fusió més tardana, amb marques el dia 1 de cada mes
    var MARQ = [31, 61, 92, 123, 151, 182, 212, 243, 273], fus = anys.map(function (a, i) { var d = ind[i]; return d.complet && d.data_swe_max && d.fi_neu_swe ? [diaTemp(a, d.data_swe_max), diaTemp(a, d.fi_neu_swe)] : null; });
    var fb = fus.filter(Boolean), y0 = Math.min.apply(null, fb.map(function (x) { return x[0]; })), y1 = Math.max.apply(null, fb.map(function (x) { return x[1]; }));
    var yA = fb.length && MARQ.filter(function (v) { return v <= y0; }).pop() || 30, yB = fb.length && MARQ.filter(function (v) { return v >= y1; })[0] || 304;
    function etDiaTemp(n) { var d = new Date(2001, 9, 1 + n); return d.getDate() + ' ' + MESOS[d.getMonth()]; }
    graf('g-fusio', {
      type: 'bar', data: { labels: anys.map(nomTemp), datasets: [{ label: 'Del màxim fins que en queda menys del 10\u00a0%', data: fus, backgroundColor: fosc() ? '#f97316' : '#ea580c', borderRadius: 3, borderSkipped: false }] },
      options: { maintainAspectRatio: false, animation: false, interaction: barresTactil(),
        plugins: { legend: { display: false },
          // La temporada en curs encara no té barra: tocar-la donava un error
          tooltip: { filter: function (x) { return !!x.raw; }, callbacks: { label: function (x) { var d = ind[x.dataIndex]; return ['Pic: ' + dataCat(d.data_swe_max), 'Primer dia amb menys del 10\u00a0% del màxim: ' + dataCat(d.fi_neu_swe), (x.raw[1] - x.raw[0]) + ' dies de fusió' + (d.fusio_mm_dia != null ? ' · ' + nf(d.fusio_mm_dia, 1) + '\u00a0mm/dia' : '')]; } } } },
        scales: { x: { ticks: { color: s.c, maxRotation: 0, autoSkip: true, autoSkipPadding: 12 }, grid: { display: false } },
                  y: { min: yA, max: yB, reverse: true, ticks: { color: s.c, callback: function (v) { return etDiaTemp(v); } }, grid: { color: s.gr },
                    afterBuildTicks: function (ax) { ax.ticks = MARQ.filter(function (v) { return v >= yA && v <= yB; }).map(function (v) { return { value: v }; }); } } } }
    });
    // Rècords
    var v = anys.map(function (a, i) { return { a: a, d: ind[i], p: pics[i] }; }).filter(function (x) { return x.d.complet && x.p != null; });
    if (!v.length) { $('h-records').innerHTML = ''; conclusio('f-pic', []); conclusio('f-fusio', []); return; }
    var mx = v.slice().sort(function (a, b) { return b.p - a.p; })[0], mn = v.slice().sort(function (a, b) { return a.p - b.p; })[0];
    var ff = v.filter(function (x) { return x.d.fi_neu_swe; }).map(function (x) { return { a: x.a, n: diaTemp(x.a, x.d.fi_neu_swe), d: x.d.fi_neu_swe }; });
    var tard = ff.slice().sort(function (a, b) { return b.n - a.n; })[0], aviat = ff.slice().sort(function (a, b) { return a.n - b.n; })[0];
    var dub = minimDubtos(mn.a);   // l'hivern més pobre del model, dubtós: es diu a cada lloc on surt
    conclusio('f-pic', ['El màxim de cada hivern va de ' + nf(mn.p) + ' ' + uTxt() + ' (' + nomTemp(mn.a) + (dub ? ', dubtós' : '') + ') a ' + nf(mx.p) + ' ' + uTxt() + ' (' + nomTemp(mx.a) + ').']);
    if (dub) { var sd = document.createElement('span'); sd.textContent = dub; $('n-pic').appendChild(document.createTextNode(' ')); $('n-pic').appendChild(sd); }
    conclusio('f-fusio', tard && aviat ? ['Dia en què en queda menys del 10\u00a0%: el més aviat, ' + dataCat(aviat.d) + (dub && aviat.a === mn.a ? ' (dubtós)' : '') + '; el més tard, ' + dataCat(tard.d) + '.'] : []);
    function rec(et, val, det) { return '<div class="record"><span class="et">' + et + '</span><b>' + val + '</b><span class="det">' + det + '</span></div>'; }
    $('h-records').innerHTML = rec('Reserva més gran', nf(mx.p) + ' ' + uTxt(), nomTemp(mx.a) + ' · ' + dataCat(mx.d.data_swe_max)) +
      rec('Reserva més petita', nf(mn.p) + ' ' + uTxt(), nomTemp(mn.a) + (dub ? ' · dubtós' : '')) +
      (tard ? rec('Fusió més tardana', dataCat(tard.d), nomTemp(tard.a)) : '') +
      (aviat ? rec('Fusió més primerenca', dataCat(aviat.d), nomTemp(aviat.a) + (dub && aviat.a === mn.a ? ' · dubtós' : '')) : '');
  }

  // =================== EMBASSAMENTS ===================
  function initEmbassaments() {
    var a = E.actual, ar = area(TOT);
    Promise.all([siHiEs(a - 1), temporada(a)]).then(function (t) {
      var punts = [];
      t.filter(Boolean).forEach(function (tt) {
        tt.era5[TOT].swe.forEach(function (v, i) { if (v != null) { punts.push({ x: diaDe(tt.inici, i).getTime(), y: v * ar / 1000 }); } });
      });
      E.neu = punts; E.emb = [];
      // Millor estimació setmanal (Sentinel-2 + estacions) dels mateixos mesos: és la línia principal del gràfic
      var pa = [], t0 = punts.length ? punts[0].x : 0;
      [a - 1, a].forEach(function (any) {
        var x = alta(any, TOT);
        if (!x) { return; }
        x.t.dies.forEach(function (d, i) { var ms = new Date(d + 'T00:00:00').getTime(); if (x.s.mm[i] != null && ms >= t0) { pa.push({ x: ms, y: x.s.mm[i] * x.area / 1000 }); } });
      });
      E.neuAlta = pa;
      var hm3 = punts.length ? punts[punts.length - 1].y : 0, ant = E.r.indicadors[String(a - 1)] && E.r.indicadors[String(a - 1)][TOT];
      var ua = ultimAlta(a, TOT), xa = alta(a - 1, TOT);
      if (ua) { hm3 = ua.mm * ua.x.area / 1000; }
      var picAnt = xa ? Math.max.apply(null, xa.s.mm.map(function (v) { return v || 0; })) * xa.area / 1000 : ant && ant.swe_max_hm3;
      comparacio(hm3, picAnt, ua, !!xa);
      grafAigua();
      var desde = new Date(punts[0].x).toISOString().slice(0, 19);
      return socrata('gn9e-3qhr', { $select: 'dia, estaci, volum_embassat, percentatge_volum_embassat', $where: "dia >= '" + desde + "' AND estaci in ('" + EMB_ACA.join("','") + "')", $order: 'dia', $limit: 5000 });
    }).then(function (r) {
      var cap = {}, perDia = {};
      r.forEach(function (l) {
        var v = l.volum_embassat == null ? NaN : Number(l.volum_embassat), p = Number(l.percentatge_volum_embassat);
        if (!isFinite(v)) { return; }   // un dia sense el volum d'algun embassament no surt (sortia «NaN %»)
        if (p > 0) { cap[l.estaci] = v / (p / 100); }
        (perDia[l.dia.slice(0, 10)] = perDia[l.dia.slice(0, 10)] || {})[l.estaci] = v;
      });
      if (!EMB_ACA.every(function (e) { return cap[e]; })) { throw new Error('ACA'); }   // resposta buida o a mitges: sense tots cinc, el % seria fals
      var capTot = EMB_ACA.reduce(function (s, e) { return s + cap[e]; }, 0);
      E.emb = Object.keys(perDia).sort().filter(function (d) { return Object.keys(perDia[d]).length === EMB_ACA.length; })
        .map(function (d) { var v = 0; for (var e in perDia[d]) { v += perDia[d][e]; } return { x: new Date(d + 'T00:00:00').getTime(), y: 100 * v / capTot, v: v, d: d }; });
      var ult = E.emb[E.emb.length - 1];
      if (ult) {
        $('k-emb').textContent = nf(ult.y) + '\u00a0%';
        // En peces separades perquè el traductor (es/en) reconegui «488 de 594 hm³» (abans en anglès sortia «488 de 594»)
        var ke = $('k-emb-d'); ke.textContent = '';
        [nf(ult.v) + ' de ' + nf(capTot) + '\u00a0hm³', ' · ', dataCat(ult.d), ' · ACA'].forEach(function (t) { var e = document.createElement('span'); e.textContent = t; ke.appendChild(e); });
      }
      grafAigua();
    }).catch(function () {
      $('k-emb').classList.remove('esq'); $('k-emb-d').textContent = 'No s\'han pogut carregar les dades de l\'ACA';   // sense l'esquelet de «carregant» (comu.js el treu als 12 s)
      if (E.embKo) { return; }
      E.embKo = true; grafAigua();   // sense la línia ni l'eix dels embassaments, i dient-ho sota el gràfic
      var n = document.createElement('p'); n.className = 'nota-grafic'; n.textContent = 'No s\'han pogut carregar les dades de l\'ACA';
      $('w-graf').parentNode.insertAdjacentElement('afterend', n);
    });
  }
  // ua: l'última estimació (null si la xifra és del model); antAlta: el màxim de la temporada passada és de l'estimació, i no del model
  function comparacio(hm3, maxAnt, ua, antAlta) {
    var max = Math.max.apply(null, CAPACITATS.map(function (c) { return c[1]; }).concat([hm3, maxAnt || 0]));
    // El volum només és un ordre de magnitud: ni decimals ni percentatges d'una precisió que no té
    function quant(v, cap, qui) {
      var n = Math.round(v / cap);
      return v < 0.01 * cap ? qui + ' no n\'ompliria ni l\'1\u00a0%' : v < 0.95 * cap ? qui + ' n\'ompliria un ' + fmtAprox(100 * v / cap) + '\u00a0%' :
        n < 2 ? qui + ' l\'ompliria un cop' : qui + ' l\'ompliria uns ' + nf(n) + ' cops';
    }
    // La resposta a la pregunta del títol, amb el mateix criteri que cada fila (ple a partir del 95 %)
    function plens(v) { return CAPACITATS.filter(function (c) { return v >= 0.95 * c[1]; }).length; }
    // Amb l'estimació, de l'extrem baix a l'alt del mateix rang del 80 % que surt a dalt: una sola xifra seria massa precisa
    var fb = E.alta && E.alta.factor_baix, fa = E.alta && E.alta.factor_alt, nE = CAPACITATS.length;
    function entre(v, rang) { return rang && fb && fa ? [plens(v * fb), plens(v * fa)] : [plens(v), plens(v)]; }
    var p0 = entre(hm3, ua), p1 = maxAnt ? entre(maxAnt, antAlta) : [0, 0], dia = ua ? ' (setmana ' + dEl('del', diaMes(ua.d)) + ')' : ' (model ERA5-Land)';
    conclusio('f-comp', [!p0[1] ? 'La neu d\'ara' + dia + ' no n\'ompliria cap.' : 'La neu d\'ara' + dia + ' ompliria ' + (p0[0] === p0[1] ? p0[0] : 'entre ' + p0[0] + ' i ' + p0[1]) + ' d\'aquests ' + nE + ' embassaments' + (p0[1] > 1 ? ', cadascun per separat' : '') + (p0[0] === p0[1] ? '.' : ', segons el marge d\'error.'),
      p1[0] === nE ? 'El màxim de la temporada passada els hauria omplert tots ' + nE + ', cadascun per separat.' : !p1[1] ? '' : p1[0] !== p1[1] ? 'El màxim de la temporada passada n\'hauria omplert entre ' + p1[0] + ' i ' + p1[1] + '.' :
        'El màxim de la temporada passada n\'hauria omplert ' + p1[0] + (nE === 11 ? ' d\'' : ' de ') + nE + (p1[0] > 1 ? ', cadascun per separat.' : '.')]);
    // fmtV: la mateixa xifra arrodonida que la targeta de dalt
    $('w-comp').innerHTML = '<div class="m-comp-fila m-comp-neu"><span>❄ Neu d\'ara</span><span class="m-barra"><i style="width:' + (100 * hm3 / max) + '%"></i></span><b>' + fmtV(hm3) + '\u00a0hm³</b></div>' +
      (maxAnt ? '<div class="m-comp-fila m-comp-neu2"><span>❄ Màxim de la temporada passada</span><span class="m-barra"><i style="width:' + (100 * maxAnt / max) + '%"></i></span><b>' + fmtV(maxAnt) + '\u00a0hm³</b></div>' : '') +
      (function () {
        var files = CAPACITATS.map(function (c) {
          return '<div class="m-comp-fila"><span>' + esc(c[0]) + '</span><span class="m-barra"><i style="width:' + (100 * c[1] / max) + '%"></i></span><b>' + nf(c[1]) + '\u00a0hm³</b>' +
            // Una frase per <span>: el traductor (es/en) les tradueix senceres
            '<small><span>' + quant(hm3, c[1], 'la neu d\'ara') + '</span>' + (maxAnt ? ' · <span>' + quant(maxAnt, c[1], 'el màxim de la temporada passada') + '</span>' : '') + '</small></div>';
        });
        // Els 4 embassaments més grans a la vista; la resta plegada (la llista sencera feia dues pantalles al mòbil)
        return files.length <= 5 ? files.join('') : files.slice(0, 4).join('') +
          '<details class="plec m-comp-mes"><summary>Mostra els altres ' + (files.length - 4) + ' embassaments</summary>' + files.slice(4).join('') + '</details>';
      })();
  }
  function grafAigua() {
    if (!E.neu) { return; }
    var ue = E.emb && E.emb[E.emb.length - 1], un = E.neuAlta && E.neuAlta[E.neuAlta.length - 1];
    conclusio('f-graf', [ue ? 'Els embassaments de capçalera són al ' + nf(ue.y) + '\u00a0% (' + dataCat(ue.d) + ').' : '',
      un ? 'A la neu de tot el Pirineu català hi ha ' + (un.y < 0.5 ? 'menys d\'1' : 'de l\'ordre ' + deN(fmtAprox(un.y))) + '\u00a0hm³ d\'aigua (setmana ' + dEl('del', diaMes(isoDe(un.x))) + ').' : '']);
    var s = estil();
    graf('w-graf', {
      type: 'line',
      data: { datasets: (E.neuAlta && E.neuAlta.length ? [
        { label: 'Aigua a la neu, millor estimació (hm³)', data: E.neuAlta, yAxisID: 'y', borderColor: lila(), backgroundColor: fosc() ? 'rgba(182,156,255,.18)' : 'rgba(124,58,237,.16)', fill: 'origin', pointRadius: 2, borderWidth: 2.4, tension: 0.2 },
        { label: 'Model ERA5-Land (es queda curt)', data: E.neu, yAxisID: 'y', borderColor: s.neu, borderDash: [5, 4], pointRadius: 0, borderWidth: 1.4, tension: 0.2 }
      ] : [
        { label: 'Aigua a la neu, model ERA5-Land (hm³)', data: E.neu, yAxisID: 'y', borderColor: s.neu, backgroundColor: 'rgba(31,111,235,.18)', fill: 'origin', pointRadius: 0, borderWidth: 2, tension: 0.2 }
      ]).concat(E.embKo ? [] : [
        { label: 'Embassaments de capçalera (% ple)', data: E.emb, yAxisID: 'y2', borderColor: fosc() ? '#10b981' : '#059669', pointRadius: 0, borderWidth: 2, tension: 0.2 }
      ]) },
      options: { maintainAspectRatio: false, animation: false, interaction: { mode: 'index', intersect: false },
        plugins: { legend: { labels: { color: s.c, boxWidth: 14 } },
          tooltip: { callbacks: { title: function (it) { var d = new Date(it[0].raw.x); return d.getDate() + ' ' + MESOS[d.getMonth()] + ' ' + d.getFullYear(); }, label: function (c) { return c.dataset.label + ': ' + nf(c.raw.y); } } } },
        // Al mòbil, les etiquetes dels mesos rectes (inclinades es menjaven la meitat de l'alçada del gràfic)
        scales: { x: { type: 'time', time: { unit: 'month' }, ticks: { color: s.c, maxRotation: function (c) { return c.chart.width < 520 ? 0 : 50; }, autoSkipPadding: 6, callback: function (v) { return MESOS[new Date(v).getMonth()]; } }, grid: { color: s.gr } },
                  y: { min: 0, position: 'left', title: { display: true, text: 'hm³ a la neu', color: s.c }, ticks: { color: s.c }, grid: { color: s.gr } },
                  y2: { display: !E.embKo, min: 0, max: 100, position: 'right', title: { display: true, text: '% embassaments', color: s.c }, ticks: { color: s.c, callback: function (v) { return v + '\u00a0%'; } }, grid: { display: false } } } }
    });
  }
})();
