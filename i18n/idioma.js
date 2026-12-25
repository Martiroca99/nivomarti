/* Traducció al navegador dels textos que escriuen els scripts (gràfics, fitxes, taules, avisos...).
 * Només es carrega a les pàgines es/ i en/, que genera scripts/idiomes.py. El text fix de la pàgina
 * ja arriba traduït; aquí es tradueix el que s'afegeix després, amb el diccionari window.I18N.
 * Si un text no és al diccionari es deixa tal qual (en català): mai es trenca res.
 * Per veure què falta: afegeix ?i18n=falten a l'adreça i mira la consola (console.table).
 */
(function () {
  var D = window.I18N || { idioma: 'es', t: {} };
  var IDI = D.idioma, T = D.t;
  var LOCALE = IDI === 'en' ? 'en-GB' : 'es-ES';
  var MESOS_CA = ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'];
  var MESOS = IDI === 'en'
    ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    : ['ene.', 'feb.', 'mar.', 'abr.', 'may.', 'jun.', 'jul.', 'ago.', 'sep.', 'oct.', 'nov.', 'dic.'];
  var recull = /[?&]i18n=falten/.test(location.search);
  var falten = window.I18N_FALTEN = {};

  // 1. Números i dates amb el format de l'idioma (els scripts demanen 'ca-ES')
  // 'en' sol (p. ex. document.documentElement.lang) seria anglès americà (December 14): el web fa servir en-GB (14 December)
  function loc(l) { if (l === 'en') { return 'en-GB'; } return (typeof l === 'string' && /^ca\b/i.test(l)) || (Array.isArray(l) && /^ca\b/i.test(l[0])) ? LOCALE : l; }
  // En castellà, els milers sempre amb punt (2.300 m), com els textos fixos de la pàgina i el català
  // (es-ES per defecte no agrupa els números de 4 xifres i sortien «2300 m» al costat de «2.500 m»)
  function opc(l, op) {
    if (IDI !== 'es' || loc(l) !== LOCALE || (op && op.useGrouping != null)) { return op; }
    var o = {}; for (var k in (op || {})) { o[k] = op[k]; } o.useGrouping = 'always'; return o;
  }
  ['toLocaleString'].forEach(function (f) {
    var o = Number.prototype[f];
    Number.prototype[f] = function (l, op) { return o.call(this, loc(l), opc(l, op)); };
  });
  ['toLocaleString', 'toLocaleDateString', 'toLocaleTimeString'].forEach(function (f) {
    var o = Date.prototype[f];
    Date.prototype[f] = function (l, op) { return o.call(this, loc(l), op); };
  });
  var NF = Intl.NumberFormat;
  Intl.NumberFormat = function (l, op) { return new NF(loc(l), opc(l, op)); };
  Intl.NumberFormat.prototype = NF.prototype;
  Intl.NumberFormat.supportedLocalesOf = NF.supportedLocalesOf;
  var DTF = Intl.DateTimeFormat;
  Intl.DateTimeFormat = function (l, op) { return new DTF(loc(l), op); };
  Intl.DateTimeFormat.prototype = DTF.prototype;
  Intl.DateTimeFormat.supportedLocalesOf = DTF.supportedLocalesOf;

  // 2. Diccionari amb plantilles: els números i les dates es tornen {0}, {1}...
  var RE_MES = MESOS_CA.map(function (m) { return m.replace('.', '\\.'); }).join('|');
  var RE_TOK = new RegExp('(\\d{1,2} (?:' + RE_MES + ')(?: \\d{4})?(?![A-Za-zÀ-ÿ])|(?:^|(?<=[^A-Za-zÀ-ÿ0-9]))[-−+]?\\d[\\d.,:]*(?<![.,:]))', 'g');
  function plantilla(s, vals) {
    return s.replace(RE_TOK, function (x) { if (vals) { vals.push(x); } return '{' + (vals ? vals.length - 1 : 0) + '}'; });
  }
  var TP = {};
  // Els números de la traducció es busquen també amb els mesos de l'idioma (7 Dec 2026 = 7 des. 2026)
  var RE_TOK_V = new RegExp('(\\d{1,2} (?:' + MESOS_CA.concat(MESOS).map(function (m) { return m.replace('.', '\\.'); }).join('|') +
    ')(?: \\d{4})?(?![A-Za-zÀ-ÿ])|(?:^|(?<=[^A-Za-zÀ-ÿ0-9]))[-−+]?\\d[\\d.,:]*(?<![.,:]))', 'g');
  function normNum(x) {
    var d = x.match(/^(\d{1,2}) (\S+)(?: (\d{4}))?$/);
    if (d) { var i = MESOS_CA.indexOf(d[2]); if (i < 0) { i = MESOS.indexOf(d[2]); } if (i >= 0) { return d[1] + '/' + i + '/' + (d[3] || ''); } }
    return x.replace(/[.,\s]/g, '').replace('−', '-');
  }
  function plantillaDe(k) {
    if (!/\d/.test(k)) { return; }
    var vk = [], pk = plantilla(k, vk);
    if (!vk.length) { return; }
    // A la traducció, els mateixos números (en qualsevol ordre) passen a ser els mateixos {i}
    // (comparats sense separadors: el català escriu 2.500 i 20,4; l'anglès, 2,500 i 20.4)
    var v = T[k], usat = {};
    var pv = v.replace(RE_TOK_V, function (x) {
      for (var i = 0; i < vk.length; i++) { if (!usat[i] && normNum(vk[i]) === normNum(x)) { usat[i] = 1; return '{' + i + '}'; } }
      return x;
    });
    // Si algun número de la traducció no s'ha pogut lligar, la plantilla no serveix per a altres valors
    if (/\d/.test(pv.replace(/\{\d+\}/g, '')) && Object.keys(usat).length < vk.length) { return; }
    TP[pk] = pv;
  }
  Object.keys(T).forEach(plantillaDe);
  var RE_DATA = new RegExp('\\b\\d{1,2} (?:' + RE_MES + ')(?: \\d{4})?(?![A-Za-zÀ-ÿ])', 'g');
  function data(x) {
    var m = x.match(/^(\d{1,2}) (\S+)(?: (\d{4}))?$/);
    if (!m) { return x; }
    var i = MESOS_CA.indexOf(m[2]);
    if (i < 0) { return x; }
    var mes = MESOS[i];
    return IDI === 'en' ? m[1] + ' ' + mes + (m[3] ? ' ' + m[3] : '') : m[1] + ' ' + mes + (m[3] ? ' ' + m[3] : '');
  }
  function omple(p, vals) {
    return p.replace(/\{(\d+)\}/g, function (x, i) {
      var v = vals[Number(i)];
      if (v == null) { return x; }
      // Decimals escrits a mà en català dins els textos dels scripts (R² ≥ 0,7): en anglès, amb punt.
      // Només 1-2 decimals: «1,998» ja és un número anglès (milers) i no es toca.
      if (IDI === 'en' && /^[-−+]?\d+,\d{1,2}$/.test(v)) { return v.replace(',', '.'); }
      return data(v);
    });
  }
  var SEP = /(\s*(?:[·:;,()|—–\/=]|\{\d+\}|\s-\s|→|←|↑|↓)\s*)/;
  function peca(s) {
    if (T[s]) { return T[s]; }
    var m = s.match(/^(.*?)([.:!?…]+)$/);
    if (m && T[m[1]]) { return T[m[1]] + m[2]; }
    var mm = MESOS_CA.indexOf(s);
    if (mm >= 0) { return MESOS[mm]; }
    return null;
  }
  var cache = {}, trossos = {};   // trossos: textos traduïts només a trossos (pot ser que el diccionari sencer els tingui)
  var complet = !D.resta, pendents = [];   // complet: ja hi és tot el diccionari (secció 6)
  function tr(s) {
    if (!s || s.length > 2000 || !/[A-Za-zÀ-ÿ]/.test(s) || /^\S*laneuenxifres\.cat\/\S*$/.test(s)) { return s; }   // una adreça no es tradueix
    if (cache.hasOwnProperty(s)) { return cache[s]; }
    var m = s.match(/^(\s*)([\s\S]*?)(\s*)$/), cos = m[2].replace(/\s+/g, ' ');
    var r = peca(cos), aTrossos = false;
    if (r == null) {
      var vals = [], p = plantilla(cos, vals);
      if (vals.length && TP[p] != null) { r = omple(TP[p], vals); }
      else {
        // Per trossos: cada part entre signes de puntuació i números
        var parts = p.split(SEP), alguna = false;
        for (var i = 0; i < parts.length; i += 2) {
          var t = parts[i];
          if (!t || !/[A-Za-zÀ-ÿ]{2}/.test(t)) { continue; }
          var q = peca(t);
          if (q != null) { parts[i] = q; alguna = true; }

        }
        var res = omple(parts.join(''), vals);
        r = alguna || res !== cos ? res : null;
        aTrossos = r != null;
        if (recull && !alguna) { falten[cos] = (falten[cos] || 0) + 1; }
      }
    }
    // Xifra i unitat no es parteixen de línia (2.327 m, 4,8 km, 50 %)
    if (r != null) { r = r.replace(RE_DATA, function (x) { return data(x); }).replace(/(\d) (?=(?:%|km²|km\/h|km|m²|m³|m|cm|mm|hm³|ha|h|°C)(?![A-Za-zÀ-ÿ0-9²³°'’-]))/g, '$1\u00a0').replace(/([≈≥≤]) (?=[\d−-])/g, '$1\u00a0'); }
    else if (RE_DATA.test(cos)) { RE_DATA.lastIndex = 0; r = cos.replace(RE_DATA, function (x) { return data(x); }); }
    RE_DATA.lastIndex = 0;
    var out = r == null ? s : m[1] + r + m[3];
    // Es compara amb el text que acaba a la pàgina: s'apunta un cop posats els espais fixos i les dates
    if (aTrossos && !complet) { trossos[out] = true; }
    cache[s] = out;
    cache[out] = out;
    return out;
  }
  window.tradueix = tr;

  // 3. Text del canvas (Chart.js i altres gràfics): es tradueix en mesurar i en dibuixar
  var C2 = window.CanvasRenderingContext2D && CanvasRenderingContext2D.prototype;
  if (C2) {
    ['fillText', 'strokeText', 'measureText'].forEach(function (f) {
      var o = C2[f];
      C2[f] = function (t) { var a = Array.prototype.slice.call(arguments); if (typeof t === 'string') { a[0] = tr(t); } return o.apply(this, a); };
    });
  }

  // 4. Enllaços: amb <base href="../">, les #àncores i les pàgines del web han d'anar a la carpeta de l'idioma
  var pag = location.pathname.split('/' + IDI + '/').pop().replace(/^\/|index\.html$/g, '');   // el que ve darrere d'es/ (també «andorra/»)
  var PAGINES = /^(?:\.\/|index\.html|andorra\/|arago\/|luchon-navarra\/|catalunya-nord-arieja\/|[a-z0-9-]+\.html)?(#.*)?$/;
  var UNA = /^(404|offline|widget|butlleti|panell|full-sortida)\.html/;   // una sola versió, sense es/ ni en/ (EXCLOSES de scripts/idiomes.py)
  function enllac(a) {
    var h = a.getAttribute('href');
    if (h == null || /^[a-z]+:|^\/\/|^\//i.test(h) || h.indexOf(IDI + '/') === 0 || UNA.test(h) || a.closest('.idiomes')) { return; }
    if (h.charAt(0) === '#') { a.setAttribute('href', IDI + '/' + pag + h); return; }
    if (PAGINES.test(h) && !/^(es|en|dades|img|vendor|i18n)\//.test(h)) {
      a.setAttribute('href', IDI + '/' + h.replace(/^\.\/|^index\.html/, ''));
    }
  }
  ['pushState', 'replaceState'].forEach(function (f) {
    var o = history[f];
    history[f] = function (st, ti, url) {
      if (typeof url === 'string' && url.charAt(0) === '#') { url = location.pathname + location.search + url; }
      return o.call(this, st, ti, url);
    };
  });

  // 5. Observa els canvis del document i tradueix el que hi entra
  var ATR = ['title', 'aria-label', 'alt', 'placeholder', 'aria-valuetext'];
  // translate="no": text que ha de quedar en català (p. ex. el text oficial del butlletí d'allaus); traduir-lo a trossos el faria il·legible
  function salta(n) { var p = n.parentNode; return p && (p.nodeName === 'SCRIPT' || p.nodeName === 'STYLE' || p.nodeName === 'TEXTAREA' || (p.closest && p.closest('pre,code')) || (p.closest && p.closest('[translate="no"]'))); }
  function textNode(n) {
    if (salta(n)) { return; }
    var v = n.nodeValue, t = tr(v);
    // Si només s'ha traduït a trossos abans d'arribar la resta del diccionari, es guarda l'original per tornar-hi
    // (p. ex. «Confiança mitjana: la imatge té…» quedava «Confianza media: la imatge té…»)
    if (!complet && pendents.length < 4000 && (t === v ? /[A-Za-zÀ-ÿ]{2}/.test(v) : trossos[t])) { pendents.push({ n: n, v: v, t: t }); }
    if (t !== v) { n.nodeValue = t; }
  }
  function atributs(el) {
    for (var i = 0; i < ATR.length; i++) {
      var v = el.getAttribute(ATR[i]);
      if (v) {
        var t = tr(v);
        if (!complet && pendents.length < 4000 && (t === v || trossos[t])) { pendents.push({ n: el, a: ATR[i], v: v, t: t }); }
        if (t !== v) { el.setAttribute(ATR[i], t); }
      }
    }
    if (el.nodeName === 'A') { enllac(el); }
    if ((el.nodeName === 'INPUT') && (el.type === 'button' || el.type === 'submit') && el.value) { el.value = tr(el.value); }
  }
  function arbre(n) {
    if (n.nodeType === 3) { textNode(n); return; }
    if (n.nodeType !== 1 || n.nodeName === 'SCRIPT' || n.nodeName === 'STYLE') { return; }
    atributs(n);
    var w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, null), x;
    while ((x = w.nextNode())) {
      if (x.nodeType === 3) { textNode(x); } else { atributs(x); }
    }
  }
  var obs = new MutationObserver(function (llista) {
    for (var i = 0; i < llista.length; i++) {
      var m = llista[i];
      if (m.type === 'childList') { for (var j = 0; j < m.addedNodes.length; j++) { arbre(m.addedNodes[j]); } }
      else if (m.type === 'characterData') { textNode(m.target); }
      else if (m.type === 'attributes') { atributs(m.target); }
    }
  });
  obs.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATR.concat(['href']) });

  // 6. La resta del diccionari: els textos que només surten fixos a l'HTML (la pàgina ja arriba traduïda) van en un
  // fitxer a part (scripts/idiomes.py) que es demana quan la pàgina ja s'ha carregat. Si mentrestant algun script
  // havia escrit un d'aquests textos, es torna a traduir (només els que s'havien quedat sense traduir).
  window.I18N_AFEGEIX = function (d) { afegeix(d, true); };
  function afegeix(d, tot) {
    Object.keys(d || {}).forEach(function (k) { if (!T.hasOwnProperty(k)) { T[k] = d[k]; plantillaDe(k); } });
    cache = {}; trossos = {}; complet = tot;
    var ps = pendents; pendents = tot ? [] : ps.slice();   // si encara en falta una part, es tornaran a mirar quan arribi
    ps.forEach(function (p) {
      var n = p.n;
      if (!n.isConnected) { return; }
      if (p.a) {
        // Només si ningú no l'ha canviat mentrestant (l'atribut encara és l'original o la traducció a trossos)
        var ara = n.getAttribute(p.a), t = tr(p.v);
        if (ara !== t && (ara === p.v || ara === p.t)) { n.setAttribute(p.a, t); p.t = t; }
      } else if (n.nodeValue === p.v || n.nodeValue === p.t) { var nt = tr(p.v); if (n.nodeValue !== nt) { n.nodeValue = nt; } p.t = nt; }
    });
    if (document.title) { document.title = tr(document.title); }
  }
  function demanaResta() {
    if (complet || demanaResta.fet) { return; }
    demanaResta.fet = true;
    demana(D.resta);
  }
  // Les pàgines amb un diccionari propi curt (i18n/es-cronica.js) demanen primer el general (i18n/es.js, que torna a
  // escriure window.I18N) i, quan és afegit, la resta d'aquell
  function demana(url) {
    var sc = document.createElement('script'); sc.src = url; sc.async = true;
    sc.onload = function () {
      var G = window.I18N;
      if (G === D) { return; }   // era l'última part (I18N_AFEGEIX)
      D = G; afegeix(G.t, !G.resta);
      if (G.resta) { setTimeout(function () { demana(G.resta); }, 0); }
    };
    document.head.appendChild(sc);
  }
  if (!complet) {
    if (recull) { demanaResta(); }
    else if (document.readyState === 'complete') { setTimeout(demanaResta, 0); }
    else { window.addEventListener('load', function () { setTimeout(demanaResta, 0); }); }
  }

  // Els diàlegs del navegador (alert/confirm) també
  ['alert', 'confirm', 'prompt'].forEach(function (f) {
    var o = window[f];
    if (o) { window[f] = function (t) { var a = Array.prototype.slice.call(arguments); if (typeof t === 'string') { a[0] = tr(t); } return o.apply(window, a); }; }
  });
  document.addEventListener('DOMContentLoaded', function () {
    if (document.title) { document.title = tr(document.title); }
    if (recull) {
      setTimeout(function () { console.log('i18n falten', JSON.stringify(Object.keys(falten))); }, 8000);
    }
  });
})();
