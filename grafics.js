// grafics.js — aparença comuna dels gràfics de les pàgines de dades (clima, laboratori, hidrologia, validació).
// Es carrega després de vendor/chart.umd.js.
// Gràfics de les pàgines de dades amb el mateix aire que les targetes del web:
//  · globus d'informació («tooltip») com una targeta: fons clar o fosc segons el tema, vora fina, cantons rodons,
//    la mateixa lletra que la pàgina i un punt de color per sèrie;
//  · una línia guia vertical discreta al dia que s'assenyala als gràfics de línies;
//  · els punts assenyalats amb un anell del color del fons, i les barres amb el cap lleugerament arrodonit.
// Només és aparença: dades, escales i textos dels gràfics no canvien.
(function () {
  function fosc() { var t = document.documentElement.getAttribute('data-tema'); return t ? t === 'fosc' : window.matchMedia('(prefers-color-scheme: dark)').matches; }
  // Un color de franja molt transparent no es veuria al globus: el mateix to amb prou opacitat
  function opac(c, a) {
    if (typeof c !== 'string') { return c; }
    var m = c.match(/^#([0-9a-f]{6})([0-9a-f]{2})?$/i), r;
    if (m) { r = [0, 2, 4].map(function (i) { return parseInt(m[1].substr(i, 2), 16); }); }
    else if ((m = c.match(/^rgba?\(([^)]+)\)$/))) { r = m[1].split(',').map(parseFloat).slice(0, 3); }
    return r ? 'rgba(' + r.join(',') + ',' + (a == null ? 0.6 : a) + ')' : c;
  }
  // El globus no pot ser més ample que el gràfic: al mòbil, les línies llargues es parteixen en dues
  function parteix(x, max) {
    if (Array.isArray(x)) { return [].concat.apply([], x.map(function (l) { return parteix(l, max); })); }
    if (typeof x !== 'string' || x.length <= max) { return x; }
    var out = [], resta = x, sagnat = '', i, n = 0;
    while (resta.length > max && n++ < 6) {
      i = resta.lastIndexOf(': ', max); if (i > max * 0.35) { i += 1; } else { i = resta.lastIndexOf(' ', max); }
      if (i <= sagnat.length) { break; }   // una paraula més llarga que la línia: es deixa sencera
      out.push(resta.slice(0, i).replace(/\s+$/, '')); sagnat = '   '; resta = sagnat + resta.slice(i).replace(/^\s+/, '');
    }
    out.push(resta);
    return out;
  }
  var MESOS_CA = ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'];
  // Últim gest sobre la pàgina: dit (tàctil o llapis) o ratolí
  var tactil = false;
  function ditActiu() { return tactil; }
  ['pointerdown', 'pointermove'].forEach(function (ev) {
    window.addEventListener(ev, function (e) { if (e.pointerType) { tactil = e.pointerType !== 'mouse'; } }, { passive: true, capture: true });
  });
  window.addEventListener('touchstart', function () { tactil = true; }, { passive: true, capture: true });
  function inici() {
    if (typeof Chart === 'undefined' || !Chart.defaults) { return; }
    var D = Chart.defaults, T = D.plugins.tooltip;
    var lletra = getComputedStyle(document.body).fontFamily;
    if (lletra) { D.font.family = lletra; }
    // Nombres de l'idioma de la pàgina: els eixos que Chart.js formata sol sortien «0.5» a la pàgina en català
    // (agafava l'idioma del navegador). Ara «0,5» en català i castellà, «0.5» en anglès.
    var llengua = (document.documentElement.lang || 'ca').slice(0, 2);
    D.locale = llengua === 'en' ? 'en-GB' : llengua === 'es' ? 'es-ES' : 'ca-ES';
    // Colors per defecte de textos i reixa segons el tema: un eix que no en tria cap (el gruix de la dreta a
    // «Satèl·lit vs. gruix a l'estació») sortia gris fosc #666 sobre fons fosc. Es tornen a posar si canvia el tema.
    function colorsTema() {
      var f = fosc();
      D.color = f ? '#9aabc2' : '#5b6475';
      D.borderColor = f ? 'rgba(154,171,194,.15)' : 'rgba(91,100,117,.12)';
    }
    colorsTema();
    if (window.MutationObserver) { new MutationObserver(colorsTema).observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema'] }); }
    if (window.matchMedia) { var mq = window.matchMedia('(prefers-color-scheme: dark)'); if (mq.addEventListener) { mq.addEventListener('change', colorsTema); } }
    T.backgroundColor = function () { return fosc() ? 'rgba(18, 32, 54, .97)' : 'rgba(255, 255, 255, .97)'; };
    T.borderColor = function () { return fosc() ? 'rgba(90, 130, 180, .45)' : 'rgba(31, 111, 235, .22)'; };
    T.titleColor = function () { return fosc() ? '#dfe7f2' : '#1d2330'; };
    T.bodyColor = function () { return fosc() ? '#c5d2e4' : '#3b4456'; };
    T.footerColor = T.bodyColor;
    T.borderWidth = 1;
    T.cornerRadius = 10;
    T.padding = { top: 9, bottom: 9, left: 12, right: 12 };
    T.caretSize = 6;
    T.caretPadding = 6;
    T.boxPadding = 5;
    T.boxWidth = 9; T.boxHeight = 9;
    T.usePointStyle = true;
    T.titleMarginBottom = 5;
    T.bodySpacing = 3;
    T.titleFont = { weight: '600', size: 12.5 };
    T.bodyFont = { size: 12 };
    // Al mòbil estret (≤ 400 px) el globus enganxat a dalt tapava gairebé tot el gràfic: lletra i marges una mica
    // més petits. I les llegendes de 3-5 sèries feien una fila per entrada: lletra 11,5 i menys separació.
    if (window.matchMedia && window.matchMedia('(max-width: 400px)').matches) {
      T.titleFont = { weight: '600', size: 12 }; T.bodyFont = { size: 11.5 };
      T.padding = { top: 7, bottom: 7, left: 9, right: 9 }; T.bodySpacing = 2; T.titleMarginBottom = 4;
      D.plugins.legend.labels.font = { size: 11.5 }; D.plugins.legend.labels.padding = 8;
    }
    T.animation = { duration: 160 };
    // Punt de color de cada línia del globus: el color amb què es veu la sèrie (la línia; per a franges i barres, el farciment)
    T.callbacks.labelColor = function (it) {
      var ds = it.dataset || {}, o = (it.element && it.element.options) || {}, t = ds.type || it.chart.config.type, c;
      if (t === 'line' && (ds.borderWidth === 0 || !ds.borderColor)) {
        // Franja: el color del farciment; la vora de dalt d'una franja («Màxim», «P90») no en té i agafa el de la de sota
        var ss = it.chart.data.datasets, s2 = ss[it.datasetIndex + 1];
        c = typeof ds.backgroundColor === 'string' ? ds.backgroundColor : s2 && s2.fill === '-1' ? s2.backgroundColor : null;
        c = opac(c);
      } else if (t === 'line') { c = typeof ds.borderColor === 'string' ? ds.borderColor : o.borderColor; }
      else { c = o.backgroundColor || ds.backgroundColor; }
      if (typeof c !== 'string') { c = '#888'; }
      return { borderColor: c, backgroundColor: c, borderWidth: 0 };
    };
    // Els punts que s'assenyalen: una mica més grans, amb anell del color del fons perquè destaquin sobre la línia
    D.elements.point.hoverRadius = 5;
    D.elements.point.hoverBorderWidth = 2;
    D.elements.bar.borderRadius = 3;
    // Nitidesa HD: el llenç es dibuixa com a mínim a 2 píxels per punt, també a les pantalles d'ordinador d'1x.
    // Les línies i els textos queden suaus, i la imatge que es baixa o es comparteix d'un gràfic ample fa més de 2.000 px.
    D.devicePixelRatio = Math.max(2, Math.min(window.devicePixelRatio || 1, 3));
    // Corbes honestes: interpolació monòtona, la línia mai passa per sobre del valor més alt ni per sota del més baix
    // entre dos punts (amb la corba cúbica normal, un pic podia semblar més alt del que és).
    D.elements.line.cubicInterpolationMode = 'monotone';
    // Eixos nets: sense la línia de l'eix ni les marquetes de fora; només la reixa suau de cada gràfic
    D.scale.border.display = false;
    D.scale.grid.drawTicks = false;
    D.scale.ticks.padding = 7;
    // Mode d'interacció «indexDades»: com «index», però agafa el dia amb dades més proper al dit o al cursor.
    // Amb sèries setmanals (un valor cada 7 dies i buits entremig), «index» de Chart.js 4.4 només responia si
    // queies exactament sobre el dia del valor: al mòbil, el globus gairebé no sortia mai.
    if (Chart.Interaction && Chart.Interaction.modes && Chart.helpers && Chart.helpers.getRelativePosition) {
      Chart.Interaction.modes.indexDades = function (ch, e, opt, final) {
        var pos = Chart.helpers.getRelativePosition(e, ch), metes = ch.getSortedVisibleDatasetMetas(), millor = -1, dist = Infinity;
        if (opt.intersect && !ch.isPointInArea(pos)) { return []; }
        function valid(el) { return el && !el.skip && isFinite(el.y) && isFinite(el.x); }
        metes.forEach(function (m) {
          (m.data || []).forEach(function (el, i) {
            if (!valid(el)) { return; }
            var x = el.getProps(['x'], final).x, d = Math.abs(x - pos.x);
            if (d < dist) { dist = d; millor = i; }
          });
        });
        if (millor < 0) { return []; }
        var out = [];
        metes.forEach(function (m) { var el = m.data[millor]; if (valid(el)) { out.push({ element: el, datasetIndex: m.index, index: millor }); } });
        return out;
      };
    }
    // Mode «index» honest als eixos de temps: Chart.js agafa el mateix número d'ordre de cada sèrie, i això només és
    // el mateix dia si totes comencen el mateix dia i tenen un valor diari. Quan no (una sèrie setmanal de Sentinel-2
    // amb una de diària d'ERA5, tres dies de cota de neu amb l'isoterma diària), el globus barrejava valors de dies
    // diferents, o no hi sortia la sèrie de Sentinel-2. Ara, en un eix de temps o numèric, es busca a cada sèrie el
    // valor del mateix dia; una sèrie més espaiada hi surt si en té un a menys de mig interval (i el globus en diu el dia).
    if (Chart.Interaction && Chart.Interaction.modes && Chart.Interaction.modes.index) {
      var indexOrig = Chart.Interaction.modes.index;
      Chart.Interaction.modes.index = function (ch, e, opt, final) {
        var items = indexOrig.call(this, ch, e, opt, final), sx = ch.scales && ch.scales.x;
        ch.$x0 = null;
        if (!items.length || !sx || !/^(time|timeseries|linear)$/.test(sx.type)) { return items; }
        // La sèrie de referència és la que té el punt més a prop del cursor (la primera pot ser una de pocs dies)
        var px = Chart.helpers.getRelativePosition(e, ch).x, ref = items.reduce(function (a, b) { return Math.abs(b.element.x - px) < Math.abs(a.element.x - px) ? b : a; });
        var m0 = ch.getDatasetMeta(ref.datasetIndex), p0 = m0 && m0._parsed && m0._parsed[ref.index];
        if (!p0 || !isFinite(p0.x)) { return items; }
        var x0 = p0.x, exactes = [], propers = [];
        ch.getSortedVisibleDatasetMetas().forEach(function (m) {
          var ps = m._parsed || [], n = ps.length, millor = -1, dm = Infinity, primer = null, ultim = null, k;
          for (k = 0; k < n; k++) {
            var q = ps[k]; if (!q || !isFinite(q.x) || q.y == null || !isFinite(q.y)) { continue; }
            if (primer === null) { primer = q.x; } ultim = q.x;
            var d = Math.abs(q.x - x0); if (d < dm) { dm = d; millor = k; }
          }
          var el = millor >= 0 && m.data[millor]; if (!el || el.skip) { return; }
          var pas = n > 1 && ultim > primer ? (ultim - primer) / (n - 1) : 0;
          if (dm > Math.min(pas * 0.5, 8 * 864e5) && dm > 1e-6) { return; }
          (dm < 1e-6 ? exactes : propers).push({ element: el, datasetIndex: m.index, index: millor });
        });
        // El títol del globus surt del primer element: primer les sèries que tenen valor just aquell dia
        var out = exactes.concat(propers);
        ch.$x0 = exactes.length ? x0 : null;
        return out.length ? out : items;
      };
    }
    // Mode «perX»: per a cada corba, el punt més proper al dit o al cursor en horitzontal (si cau a prop del dia triat).
    // Al laboratori les corbes tenen dies diferents (sèries setmanals, temporades): amb «nearest» el globus només en
    // mostrava una; ara les mostra totes per comparar-les d'un cop d'ull.
    if (Chart.Interaction && Chart.Interaction.modes && Chart.helpers && Chart.helpers.getRelativePosition) {
      Chart.Interaction.modes.perX = function (ch, e, opt, final) {
        var pos = Chart.helpers.getRelativePosition(e, ch), tria = [], dMin = Infinity;
        if (!ch.isPointInArea(pos)) { return []; }
        ch.getSortedVisibleDatasetMetas().forEach(function (m) {
          var bo = null, bd = Infinity;
          (m.data || []).forEach(function (el, i) {
            if (!el || el.skip) { return; }
            var p = el.getProps(['x', 'y'], final); if (!isFinite(p.x) || !isFinite(p.y)) { return; }
            var d = Math.abs(p.x - pos.x); if (d < bd) { bd = d; bo = { element: el, datasetIndex: m.index, index: i }; }
          });
          if (bo) { bo.d = bd; tria.push(bo); dMin = Math.min(dMin, bd); }
        });
        return tria.filter(function (t) { return t.d <= dMin + 18; });
      };
    }
    // Llegendes amb el dit: cada entrada fa només 12 px d'alt i costava d'encertar. Un toc que cau a prop d'una
    // entrada (fins a 12 px) compta com si fos a sobre. Amb el ratolí, tot igual.
    var gruixut = window.matchMedia && window.matchMedia('(pointer: coarse)');
    Chart.register({
      id: 'llegendaTactil',
      beforeEvent: function (ch, args) {
        var e = args.event, n = e && e.native, lg = ch.legend;
        if (!e || e.type !== 'click' || !lg || !lg.legendHitBoxes || !lg.legendHitBoxes.length || e.x == null) { return; }
        var tactil = n && n.pointerType ? n.pointerType !== 'mouse' : !!(gruixut && gruixut.matches);
        if (!tactil) { return; }
        var hb = lg.legendHitBoxes, dins = hb.some(function (h) { return e.x >= h.left && e.x <= h.left + h.width && e.y >= h.top && e.y <= h.top + h.height; });
        if (dins) { return; }
        var millor = null, dm = 12;
        hb.forEach(function (h) {
          var dx = Math.max(h.left - e.x, 0, e.x - h.left - h.width), dy = Math.max(h.top - e.y, 0, e.y - h.top - h.height), d = Math.max(dx, dy);
          if (d <= dm) { dm = d; millor = h; }
        });
        if (millor) { e.x = millor.left + millor.width / 2; e.y = millor.top + millor.height / 2; }
      }
    });
    // Globus amb el dit: al mòbil, el globus sortia just a sota del dit i tapava el tros de corba que volies llegir.
    // Ara, quan toques o llisques, el globus s'enganxa a dalt del gràfic i al costat del dit on hi ha més lloc;
    // la línia guia marca el dia. Amb el ratolí, tot igual que abans.
    if (Chart.Tooltip && Chart.Tooltip.positioners) {
      var P = Chart.Tooltip.positioners;
      P.dit = function (els, pos) {
        var base = P.average.call(this, els, pos);
        if (!base || !ditActiu()) { return base; }
        var ch = this.chart, ca = ch.chartArea; if (!ca) { return base; }
        var x = base.x, w = this.width || 0, dreta = ca.right - x, esq = x - ca.left;
        // Al costat contrari del dit si hi cap; si no, on hi hagi més lloc
        var aEsq = w && dreta >= w + 12 ? esq >= w + 12 && x > (ca.left + ca.right) / 2 : esq > dreta;
        return { x: x + (aEsq ? -12 : 12), y: ca.top + 2, xAlign: aEsq ? 'right' : 'left', yAlign: 'top' };
      };
      T.position = 'dit';
      T.caretSize = function () { return ditActiu() ? 0 : 6; };
    }
    // Títol de l'eix vertical al mòbil: girat 90° es llegia malament i es menjava uns 20 px d'amplada del gràfic.
    // Ara va en horitzontal a dalt de l'eix, com una etiqueta («km²», «% de la zona nevat»…). A l'ordinador, igual.
    var estret = window.matchMedia ? window.matchMedia('(max-width: 700px)') : { matches: false };
    Chart.register({
      id: 'titolEixDalt',
      beforeInit: function (ch) {
        if (!estret.matches) { return; }
        var o = ch.config.options, sc = o && o.scales, tits = [];
        if (!sc || (ch.config.type === 'bar' && o.indexAxis === 'y')) { return; }
        Object.keys(sc).forEach(function (id) {
          var s = sc[id], t = s && s.title;
          if (!t || !t.display || !t.text || (s.axis || id.charAt(0)) !== 'y' || s.display === false) { return; }
          tits.push({ id: id, text: Array.isArray(t.text) ? t.text.join(' ') : String(t.text), color: t.color, dreta: s.position === 'right' });
          t.display = false;
        });
        if (!tits.length) { return; }
        var caixa = {
          position: 'top', weight: -1, fullSize: true, options: {},
          isHorizontal: function () { return true; },
          update: function (mw) { this.width = mw; this.height = 24; return { width: mw, height: 24 }; },
          draw: function () {
            var c = ch.ctx, D2 = Chart.defaults;
            c.save();
            c.font = '500 11px ' + (D2.font.family || 'sans-serif');
            c.textBaseline = 'middle';
            tits.forEach(function (t) {
              var s = ch.scales[t.id]; if (!s || !s.ticks || !s.ticks.length) { return; }
              var cl = (s.options && s.options.ticks && s.options.ticks.color) || t.color || D2.color;
              c.fillStyle = typeof cl === 'function' ? D2.color : cl;
              c.textAlign = t.dreta ? 'right' : 'left';
              c.fillText(t.text, t.dreta ? s.right : s.left, caixa.top + 6);
            });
            c.restore();
          }
        };
        Chart.layouts.addBox(ch, caixa);
      }
    });
    // Línies per orientació (ds.orient): la lletra al final de cada una. Amb daltonisme o a ple sol el color sol no n'hi ha prou
    var lletresOrient = function (ch) {
      var ca = ch.chartArea, c = ch.ctx, posades = [];
      ch.data.datasets.forEach(function (ds, i) {
        if (!ds.orient || (ds.type || ch.config.type) !== 'line' && !ds.showLine || !ch.isDatasetVisible(i)) { return; }
        var pts = ch.getDatasetMeta(i).data || [], p = null;
        for (var k = pts.length - 1; k >= 0 && !p; k--) { var q = pts[k]; if (q && !q.skip && isFinite(q.y) && q.x >= ca.left && q.x <= ca.right + 1) { p = q; } }
        if (p) { posades.push({ t: ds.orient === 'O' && document.documentElement.lang === 'en' ? 'W' : ds.orient, x: p.x + 11 > ca.right - 5 ? p.x - 11 : p.x + 11, y: Math.min(ca.bottom - 8, Math.max(ca.top + 8, p.y)) }); }
      });
      if (!posades.length) { return; }
      posades.sort(function (a, b) { return a.y - b.y; });
      c.save(); c.font = '700 12px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 4; c.lineJoin = 'round';
      posades.forEach(function (e, n) {
        for (var v = 0; v < n; v++) { var d = posades[v]; if (Math.abs(d.x - e.x) < 12 && e.y - d.y < 13) { e.y = d.y + 13; } }   // si acaben juntes, l'una sota l'altra
        c.strokeStyle = fosc() ? '#122036' : '#ffffff'; c.strokeText(e.t, e.x, e.y);
        c.fillStyle = fosc() ? '#dfe7f2' : '#1d2330'; c.fillText(e.t, e.x, e.y);
      });
      c.restore();
    };
    Chart.register({
      id: 'guiaVertical',
      beforeInit: function (ch) {
        var o = ch.config.options; if (!o) { return; }
        o.plugins = o.plugins || {}; var tt = o.plugins.tooltip = o.plugins.tooltip || {}; tt.callbacks = tt.callbacks || {};
        var orig = tt.callbacks.label || Chart.defaults.plugins.tooltip.callbacks.label;
        if (orig.$partit) { return; }
        var nou = function (it) {
          var r = orig.call(this, it), w = it.chart.width || 999;
          // Una sèrie més espaiada que surt al globus amb el valor d'un altre dia (vegeu el mode «index»): se'n diu el dia
          var x0 = it.chart.$x0, sx = it.chart.scales && it.chart.scales.x;
          if (x0 != null && sx && /^(time|timeseries)$/.test(sx.type) && it.parsed && isFinite(it.parsed.x) &&
              Math.abs(it.parsed.x - x0) >= 864e5 * 0.75 && typeof r === 'string') {
            // (el text es tradueix abans d'afegir-hi el dia: a les pàgines en castellà i anglès, la plantilla «Sèrie: 12» ja no hi casaria)
            var dd = new Date(it.parsed.x); if (typeof window.tradueix === 'function') { r = window.tradueix(r); } r += ' (' + dd.getDate() + ' ' + MESOS_CA[dd.getMonth()] + ')';
          }
          // A les pàgines en castellà i anglès el text es tradueix abans de partir-lo (partit, ja no el reconeixia)
          if (w < 520 && typeof window.tradueix === 'function') { r = Array.isArray(r) ? r.map(function (l) { return typeof l === 'string' ? window.tradueix(l) : l; }) : typeof r === 'string' ? window.tradueix(r) : r; }
          return w < 520 ? parteix(r, Math.max(22, Math.floor((w - 64) / 6.4))) : r;
        };
        nou.$partit = true; tt.callbacks.label = nou;
        // Sèries marcades amb «degradat: true» (la temporada en curs): un vel del seu color que s'esvaeix cap a l'eix
        ((ch.config.data && ch.config.data.datasets) || []).forEach(function (ds) {
          if (!ds.degradat || typeof ds.borderColor !== 'string') { return; }
          var col = ds.borderColor, cache = {};
          ds.fill = ds.fill || 'origin';
          ds.backgroundColor = function (cx) {
            var c = cx.chart, ca = c.chartArea; if (!ca) { return 'transparent'; }
            var k = ca.top + '|' + ca.bottom + '|' + (fosc() ? 1 : 0);
            if (!cache[k]) {
              var g = c.ctx.createLinearGradient(0, ca.top, 0, ca.bottom);
              var a = fosc() ? 0.36 : 0.28; g.addColorStop(0, opac(col, a)); g.addColorStop(0.6, opac(col, a * 0.55)); g.addColorStop(1, opac(col, 0.02));
              cache = {}; cache[k] = g;
            }
            return cache[k];
          };
        });
      },
      afterInit: function (ch) {
        // Anell dels punts assenyalats del color del fons (si el gràfic no en tria cap)
        (ch.config.data.datasets || []).forEach(function (ds) {
          if ((ds.type || ch.config.type) === 'line' && ds.borderWidth === 0 && ds.pointHoverRadius == null) { ds.pointHoverRadius = 0; return; }   // franges (rang, marge): sense punt
          if (ds.pointHoverBorderColor == null && (ds.type || ch.config.type) === 'line') {
            ds.pointHoverBorderColor = function () { return fosc() ? '#122036' : '#ffffff'; };
            if (ds.pointHoverBackgroundColor == null && typeof ds.borderColor === 'string') { ds.pointHoverBackgroundColor = ds.borderColor; }
          }
        });
      },
      // L'últim dia amb dada de la temporada en curs («degradat»): un punt amb halo, com un «som aquí»
      afterDatasetsDraw: function (ch) {
        if (ch.$vista) { return; }
        lletresOrient(ch);
        ch.data.datasets.forEach(function (ds, i) {
          if (!ds.degradat || !ch.isDatasetVisible(i)) { return; }
          var m = ch.getDatasetMeta(i), pts = m.data || [], p = null, ca = ch.chartArea;
          for (var k = pts.length - 1; k >= 0; k--) { if (pts[k] && !pts[k].skip && isFinite(pts[k].y)) { p = pts[k]; break; } }
          if (!p || p.x < ca.left - 1 || p.x > ca.right + 1) { return; }
          var c = ch.ctx, col = ds.borderColor;
          c.save();
          c.beginPath(); c.arc(p.x, p.y, 8, 0, 2 * Math.PI); c.fillStyle = opac(col, 0.18); c.fill();
          c.beginPath(); c.arc(p.x, p.y, 4, 0, 2 * Math.PI); c.fillStyle = col; c.fill();
          c.lineWidth = 2; c.strokeStyle = fosc() ? '#122036' : '#ffffff'; c.stroke();
          c.restore();
        });
      },
      beforeDatasetsDraw: function (ch) {
        if (ch.config.type !== 'line' || !ch.tooltip || !ch.chartArea) { return; }
        var a = ch.tooltip.getActiveElements ? ch.tooltip.getActiveElements() : [];
        if (!a.length || ch.$vista) { return; }
        var x = a[0].element.x, ca = ch.chartArea, ctx = ch.ctx;
        if (x < ca.left || x > ca.right) { return; }
        ctx.save();
        ctx.beginPath(); ctx.moveTo(Math.round(x) + 0.5, ca.top); ctx.lineTo(Math.round(x) + 0.5, ca.bottom);
        ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
        ctx.strokeStyle = fosc() ? 'rgba(154, 171, 194, .55)' : 'rgba(91, 100, 117, .45)';
        ctx.stroke(); ctx.restore();
      }
    });
  }
  // Al mòbil, tocar fora d'un gràfic amaga el globus que hi hagi obert (abans s'hi quedava fins tocar el mateix gràfic)
  document.addEventListener('pointerdown', function (e) {
    if (typeof Chart === 'undefined' || !Chart.instances) { return; }
    Object.keys(Chart.instances).forEach(function (k) {
      var ch = Chart.instances[k];
      if (!ch || ch.canvas === e.target || !ch.tooltip || !ch.tooltip.getActiveElements || !ch.tooltip.getActiveElements().length) { return; }
      ch.tooltip.setActiveElements([], { x: 0, y: 0 }); ch.setActiveElements([]); ch.update('none');
    });
  }, { passive: true });
  // Al mòbil, si el dit llisca en vertical per sobre d'un gràfic és que fas scroll de la pàgina: en aixecar-lo, el globus
  // que s'hi ha anat obrint pel camí es tanca (si llisques en horitzontal o toques, es queda: és per llegir valors)
  var dit = null;
  function amagaGlobus(ch) { if (ch && ch.tooltip && ch.tooltip.getActiveElements && ch.tooltip.getActiveElements().length) { ch.tooltip.setActiveElements([], { x: 0, y: 0 }); ch.setActiveElements([]); ch.update('none'); } }
  document.addEventListener('touchstart', function (e) {
    var t = e.touches[0], c = e.target;
    dit = t && c && c.tagName === 'CANVAS' && window.Chart && Chart.getChart(c) ? { c: c, x: t.clientX, y: t.clientY, dx: 0, dy: 0 } : null;
  }, { passive: true });
  document.addEventListener('touchmove', function (e) {
    var t = e.touches[0]; if (!dit || !t) { return; }
    dit.dx = Math.max(dit.dx, Math.abs(t.clientX - dit.x)); dit.dy = Math.max(dit.dy, Math.abs(t.clientY - dit.y));
  }, { passive: true });
  function aixeca() { if (dit && dit.dy > 24 && dit.dy > dit.dx) { amagaGlobus(Chart.getChart(dit.c)); } dit = null; }
  document.addEventListener('touchend', aixeca, { passive: true });
  document.addEventListener('touchcancel', aixeca, { passive: true });
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', inici); } else { inici(); }

  // Mode app al mòbil (html.app-mobil) i mòbil apaïsat: la barra de tria (zona, temporada…) s'amaga mentre baixes i torna en pujar.
  // Amb la capçalera fina, «En aquesta pàgina» i aquesta barra, a 360×640 quedava tapat gairebé el 40 % de la pantalla.
  function triaAmagable() {
    var t = document.querySelector('.tria-clima'), arrel = document.documentElement;
    if (!t) { return; }
    // També el mòbil apaïsat (més de 700 px d'ample però molt baix): allà la pàgina és la d'ordinador i les barres
    // enganxades ocupaven més d'un terç de l'alçada
    var apaisat = window.matchMedia ? window.matchMedia('(max-height: 500px) and (pointer: coarse)') : { matches: false };
    var y0 = window.scrollY, amagada = false;
    function posa(v) { if (v !== amagada) { amagada = v; t.classList.toggle('tria-amagada', v); } }
    window.addEventListener('scroll', function () {
      var y = window.scrollY, dy = y - y0;
      if (!arrel.classList.contains('app-mobil') && !apaisat.matches) { posa(false); y0 = y; return; }
      if (Math.abs(dy) < 10 && y > 120) { return; }
      // No s'amaga si hi tens un desplegable obert o just a dalt de tot de la pàgina
      posa(dy > 0 && y > 260 && !t.contains(document.activeElement));
      y0 = y;
    }, { passive: true });
    t.addEventListener('focusin', function () { posa(false); });
  }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', triaAmagable); } else { triaAmagable(); }
})();

// Gràfics que es destapen d'esquerra a dreta en aparèixer (comu.js, «destapaVista»): abans es redibuixava el gràfic
// sencer a cada fotograma durant 1,1 s, i en un mòbil modest el primer scroll per la pàgina anava a batzegades.
// Ara es dibuixa dues vegades al principi (sense dades i sencer) i cada fotograma només enganxa les dues imatges,
// la sencera retallada fins on toca. El resultat a la pantalla és el mateix, píxel a píxel.
(function () {
  if (typeof Chart === 'undefined' || !Chart.register) { return; }
  function foto(ch) {
    var cv = ch.canvas, c = document.createElement('canvas');
    c.width = cv.width; c.height = cv.height; c.getContext('2d').drawImage(cv, 0, 0);
    return c;
  }
  Chart.register({
    id: 'destapaRapid',
    beforeDraw: function (ch) {
      var a = ch.$vista, ca = ch.chartArea, cv = ch.canvas;
      if (!a || !ca || ch.$fentFoto || !cv || !cv.width) { ch.$cau = null; return; }
      // Encara no ha començat a destapar-se (sovint, creat fora de la pantalla): sense dades, dibuix normal i prou.
      // Les dues imatges es fan quan comença; abans es feien en crear-lo i a cada canvi, i les primeres no servien.
      if (!a.k) { ch.$cau = null; return; }
      // Mentre el gràfic encara s'anima (Chart.js, en crear-lo o canviar les dades), dibuix normal
      if (Chart.animator && Chart.animator.running(ch)) { ch.$cau = null; return; }
      var c = ch.$cau;
      if (!c || c.vista !== a || c.w !== cv.width || c.h !== cv.height) {
        var k = a.k;
        ch.$fentFoto = true;
        try {
          a.k = 0; ch.draw(); var buit = foto(ch);
          a.k = 1; ch.draw(); var ple = foto(ch);
          c = ch.$cau = { vista: a, w: cv.width, h: cv.height, buit: buit, ple: ple };
        } catch (e) { ch.$cau = null; return; } finally { a.k = k; ch.$fentFoto = false; }
      }
      var ctx = ch.ctx, x = Math.max(0, Math.min(cv.width, Math.round((ca.left + (ca.right - ca.left) * a.k) * (ch.currentDevicePixelRatio || 1))));
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.drawImage(c.buit, 0, 0);
      if (x > 0) { ctx.clearRect(0, 0, x, cv.height); ctx.drawImage(c.ple, 0, 0, x, cv.height, 0, 0, x, cv.height); }
      ctx.restore();
      return false;
    },
    afterUpdate: function (ch) { ch.$cau = null; },
    resize: function (ch) { ch.$cau = null; }
  });
})();

// Taules amples com a targetes al mòbil (dades.css .taula-targetes): cada cel·la porta l'etiqueta de la seva columna
// (data-et), presa de la capçalera ja traduïda. Les files es tornen a pintar sovint: s'hi torna quan canvien.
(function () {
  function etiqueta(t) {
    var ths = [].filter.call(t.querySelectorAll('thead th'), function (th) { return !th.hidden; });
    [].forEach.call(t.querySelectorAll('tbody tr'), function (tr) {
      [].forEach.call(tr.children, function (td, i) {
        var et = i && ths[i] ? ths[i].textContent.replace(/\s*[▲▼]\s*$/, '').trim() : '';
        if (et) { td.setAttribute('data-et', et); } else { td.removeAttribute('data-et'); }
      });
    });
  }
  function inici() {
    [].forEach.call(document.querySelectorAll('table.taula-targetes'), function (t) {
      etiqueta(t);
      if (window.MutationObserver) { new MutationObserver(function () { etiqueta(t); }).observe(t, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] }); }
    });
  }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', inici); } else { inici(); }
})();
