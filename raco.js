// El meu racó: un lloc (cim, estació, refugi o punt d'A la muntanya) o una zona preferits, desats al navegador
// (localStorage 'raco', cap servidor). L'estrella ☆ és a la fitxa d'A la muntanya i a la fitxa de zona de la portada.
// A la portada, una línia a dalt d'«Avui al Pirineu» en dona la xifra d'avui, la mateixa que a la seva fitxa:
//   cims i estacions: dades/llocs.json (el mateix càlcul que A la muntanya i les pàgines dels cims i estacions);
//   refugis i punts: la xifra que A la muntanya hi va calcular, només si és de la mateixa imatge (si no, «obre-la»);
//   zones: actual.json (% nevat i cota, la mateixa regla que la fitxa de zona).
(function () {
  'use strict';
  var CLAU = 'raco';
  var LANG = (document.documentElement.lang || 'ca').slice(0, 2);
  var T = {
    ca: { desa: '☆ El meu racó', esMeu: '★ El meu racó', desaT: 'Desa aquest lloc com el teu racó: la portada te\'l mostrarà primer', esT: 'És el teu racó. Toca per treure\'l',
      nevat: 'nevat', pistes: 'a les pistes', cota: 'cota {0}\u00a0m',
      nova: 'imatge nova del {0}', obre: 'obre la fitxa', tota: 'Tot el Pirineu català', loc: 'ca-ES',
      gL: 'Aquesta temporada (línia) i el més habitual a la mateixa data, temporades {0} (franja)',
      gZ: 'Superfície nevada d\'aquesta temporada (línia) vs. temporades {0}: mitjana (discontínua) i mínim–màxim (franja)',
      avOn: 'Avisos del racó activats. Toca per desactivar-los', avOff: 'Avisa\'m al mòbil quan nevi al meu racó',
      avFet: '✓ T\'avisarem en aquest aparell quan nevi a {0}: 10\u00a0cm o més mesurats a les estacions, o neu nova vista per Sentinel-2',
      avBaixa: 'Avisos del racó desactivats en aquest aparell.', avFent: 'Activant els avisos…',
      avNo: 'Aquest navegador no pot rebre avisos.', avIos: 'A l\'iPhone primer afegeix el web a la pantalla d\'inici («Instal·la l\'app», al peu) i obre\'l des d\'allà.',
      avBloc: 'Has blocat les notificacions d\'aquest web. Activa-les a la configuració del navegador i torna-ho a provar.', avError: 'No s\'han pogut activar. Torna-ho a provar d\'aquí a una estona.',
      st: 'Fes una story del teu racó per a Instagram', stEt: 'Cota de neu', stZ: 'Zona {0}', stZona: 'Zona nivoclimàtica', stSup: 'Superfície nevada',
      stBL: 'el més habitual, {0}', stBZ: 'mínim–màxim, {0}', stZn: 'nevat a la zona' },
    es: { desa: '☆ Mi rincón', esMeu: '★ Mi rincón', desaT: 'Guarda este lugar como tu rincón: la portada te lo mostrará primero', esT: 'Es tu rincón. Toca para quitarlo',
      nevat: 'nevado', pistes: 'en las pistas', cota: 'cota {0}\u00a0m',
      nova: 'imagen nueva del {0}', obre: 'abre la ficha', tota: 'Todo el Pirineo catalán', loc: 'es-ES',
      gL: 'Esta temporada (línea) y lo más habitual en la misma fecha, temporadas {0} (franja)',
      gZ: 'Superficie nevada de esta temporada (línea) frente a las temporadas {0}: media (discontinua) y mínimo–máximo (franja)',
      avOn: 'Avisos del rincón activados. Toca para desactivarlos', avOff: 'Avísame en el móvil cuando nieve en mi rincón',
      avFet: '✓ Te avisaremos en este dispositivo cuando nieve en {0}: 10\u00a0cm o más medidos en las estaciones, o nieve nueva vista por Sentinel-2',
      avBaixa: 'Avisos del rincón desactivados en este dispositivo.', avFent: 'Activando los avisos…',
      avNo: 'Este navegador no puede recibir avisos.', avIos: 'En el iPhone, primero añade la web a la pantalla de inicio («Instala la app», al pie) y ábrela desde allí.',
      avBloc: 'Has bloqueado las notificaciones de esta web. Actívalas en la configuración del navegador y vuelve a probar.', avError: 'No se han podido activar. Vuelve a probar dentro de un rato.',
      st: 'Haz una story de tu rincón para Instagram', stEt: 'Cota de nieve', stZ: 'Zona {0}', stZona: 'Zona nivoclimática', stSup: 'Superficie nevada',
      stBL: 'lo más habitual, {0}', stBZ: 'mínimo–máximo, {0}', stZn: 'nevado en la zona' },
    en: { desa: '☆ My spot', esMeu: '★ My spot', desaT: 'Save this place as your spot: the home page will show it first', esT: 'This is your spot. Tap to remove it',
      nevat: 'snow-covered', pistes: 'on the slopes', cota: 'snow line {0}\u00a0m',
      nova: 'new image of {0}', obre: 'open the card', tota: 'Whole Catalan Pyrenees', loc: 'en-GB',
      gL: 'This season (line) and the most usual range for the same date, seasons {0} (band)',
      gZ: 'Snow-covered area this season (line) vs. seasons {0}: mean (dashed) and min–max (band)',
      avOn: 'Spot alerts are on. Tap to turn them off', avOff: 'Alert me on my phone when it snows at my spot',
      avFet: '✓ We\'ll alert this device when it snows in {0}: 10\u00a0cm or more measured at the stations, or new snow seen by Sentinel-2',
      avBaixa: 'Spot alerts are off for this device.', avFent: 'Turning on alerts…',
      avNo: 'This browser can\'t receive alerts.', avIos: 'On iPhone, first add the site to your Home Screen (“Install the app”, at the bottom) and open it from there.',
      avBloc: 'You have blocked notifications for this site. Allow them in your browser settings and try again.', avError: 'Couldn\'t turn them on. Please try again later.',
      st: 'Make an Instagram story of your spot', stEt: 'Snow line', stZ: 'Zone: {0}', stZona: 'Snow climate zone', stSup: 'Snow-covered area',
      stBL: 'normal range, {0}', stBZ: 'min–max, {0}', stZn: 'snow-covered in the zone' }
  }[LANG] || null;
  if (!T) { return; }
  function fw(t) { var a = arguments; t = t.replace(/\{(\d)\}/g, function (m, k) { return a[Number(k) + 1]; }); return window.elsDies ? window.elsDies(t) : t; }   // «de l'1 de gener», no «del 1» (comu.js)
  // Un formatador per idioma i decimals, desat a la mateixa funció (crear-ne un per xifra era lent al mòbil; mateix text)
  function nf(x) { var k = T.loc, f = (nf.c || (nf.c = {}))[k] || (nf.c[k] = new Intl.NumberFormat(T.loc, { maximumFractionDigits: 0 })); return f.format(Number(x)); }
  function kmNeu(x) { return x > 0 && x < 1 ? '<\u00a01' : nf(x); }   // com a la portada: mai «1» ni «0» si n'hi ha menys d'1 km²
  function dataC(iso) {
    var p = iso.slice(0, 10).split('-');
    return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).toLocaleDateString(T.loc, { day: 'numeric', month: 'short', timeZone: 'UTC' });
  }

  function llegeix() { try { var r = JSON.parse(localStorage.getItem(CLAU)); return r && r.t && r.nom ? r : null; } catch (e) { return null; } }
  function desa(r) { try { localStorage.setItem(CLAU, JSON.stringify(r)); } catch (e) {} }
  function treu() { try { localStorage.removeItem(CLAU); } catch (e) {} }
  function mateix(a, b) { return !!(a && b && a.t === b.t && (a.id || a.hash) === (b.id || b.hash)); }

  // Botó estrella: dona(): el racó que representa el botó ara mateix (o null si no se'n pot fer)
  function boto(el, dona) {
    if (!el) { return null; }
    el.setAttribute('translate', 'no');
    function pinta() {
      var r = dona(), meu = mateix(r, llegeix());
      el.hidden = !r;
      el.textContent = meu ? T.esMeu : T.desa;
      el.title = meu ? T.esT : T.desaT;
      el.setAttribute('aria-pressed', meu ? 'true' : 'false');
      el.classList.toggle('actiu', meu);
    }
    el.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      var r = dona(); if (!r) { return; }
      if (mateix(r, llegeix())) { treu(); } else { desa(r); }
      pinta();
      var l = document.getElementById('rd-raco'); if (l) { mostraPortada(); } else { sincronitza(); }
    });
    pinta();
    return pinta;
  }

  // Si A la muntanya torna a calcular el racó (mateix lloc), se'n desa la xifra nova per a la portada
  function actualitza(r) { var a = llegeix(); if (mateix(a, r)) { desa(r); } }

  window.Raco = { llegeix: llegeix, desa: desa, treu: treu, mateix: mateix, boto: boto, actualitza: actualitza, T: T };

  // ---------- Portada: la línia del racó a «Avui al Pirineu» ----------
  var llocsP = null;
  // Aquest fitxer és async i pot arribar abans que comu.js (defer), d'on surten cota50 i pctPetit: les xifres s'esperen que hi sigui.
  // Sense esperar-lo, una zona amb cota deia «imatge nova del 15 de des.» en lloc de la seva xifra
  function comuLlest() {
    return new Promise(function (ok) {
      if (window.cota50 || document.readyState === 'complete') { ok(); return; }
      document.addEventListener('DOMContentLoaded', ok); window.addEventListener('load', ok);
    });
  }
  function carregaLlocs() {
    if (!llocsP) { llocsP = Promise.all([fetch('dades/llocs.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) { throw new Error(); } return r.json(); }), comuLlest()]).then(function (r) { return window.llocsVista(r[0]); }); }
    return llocsP;
  }
  // % nevat d'una zona: si hi ha neu però no arriba al 0,1 %, «< 0,1» (comu.js pctPetit, la mateixa regla que la fitxa de zona)
  function pctZona(z) { return window.pctPetit && window.pctPetit(z.pct_nevat, z.neu_est_ha, 0.1) || z.pct_nevat.toLocaleString(T.loc); }
  function actualP() {
    var pre = window.dadesPrecarregades && window.dadesPrecarregades('dades/actual.json');
    return Promise.all([pre || fetch('dades/actual.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }), comuLlest()]).then(function (r) { return r[0]; });
  }
  // Una zona amb una imatge més nova que la de tota l'àrea (actual.est): la seva xifra i la seva data (index.html vistaZona)
  function vista(act, zona) { return window.vistaZona ? window.vistaZona(act, zona) : act; }
  function quan(iso) { return ' · ' + dataC(iso).replace(/ /g, '\u00a0'); }   // de quin dia és la imatge de la xifra
  function mostraPortada() {
    var a = document.getElementById('rd-raco'); if (!a) { return; }
    var r = llegeix();
    a.hidden = !r;
    campana(); botoStory();
    if (!r) { return; }
    var nom = a.querySelector('.rr-nom'), v = a.querySelector('.rr-v'), s = a.querySelector('.rr-s');
    nom.textContent = nomRaco(r);
    a.href = r.t === 'zona' ? '#zona=' + encodeURIComponent(r.id) : 'muntanya.html' + (r.id ? '#' + r.id : r.hash || '');
    a.onclick = r.t === 'zona' ? function (e) { if (window.obreZona && window.obreZona(r.id)) { e.preventDefault(); } } : null;
    actualP().then(function (act) { grafPortada(r, act); return act; }).catch(function () { pintaGraf(a, null); });
    actualP().then(function (act) {
      if (r.t === 'zona') {
        act = vista(act, r.id);
        var z = (act.zones || {})[r.id];
        if (!z || z.pct_nevat == null) { v.textContent = '–'; s.textContent = ''; return; }
        v.textContent = pctZona(z) + '\u00a0%';     // el mateix format que la fitxa de zona
        // Cota: la mateixa regla que la fitxa de zona (prou neu i ajust fiable)
        var ok = z.pct_nevat >= 2 && (z.r2 == null || z.r2 >= 0.7) && z.cota != null;
        s.textContent = T.nevat + (ok ? ' · ' + fw(T.cota, nf(cota50(z.cota))).replace(/ /g, '\u00a0') : '') + quan(act.data);
        return;
      }
      var k = { cim: 'cims', estacio: 'estacions', refugi: 'refugis' }[r.tipus];
      if (k && r.id) {
        return carregaLlocs().then(function (ll) {
          var c = ll[k] && ll[k][String(r.id).replace(/^ref-/, '')];
          if (!c || c.pct == null) { throw new Error(); }
          v.textContent = nf(c.pct) + '\u00a0%';
          s.textContent = (k === 'estacions' ? T.pistes : T.nevat) + quan(c.data || ll.data || act.data);
        });
      }
      throw new Error('propi');
    }).catch(function () {
      // Punts (o sense llocs.json): la xifra calculada a A la muntanya, si és de la imatge d'avui
      actualP().then(function (act) {
        act = vista(act, r.t === 'zona' ? r.id : r.zona);
        if (r.pct != null && r.data === act.data) { v.textContent = nf(r.pct) + '\u00a0%'; s.textContent = T.nevat + quan(act.data); }
        else { v.textContent = ''; s.textContent = fw(T.nova, dataC(act.data)) + ' · ' + T.obre; }
      }).catch(function () { v.textContent = ''; s.textContent = T.obre; });
    });
  }
  // ---------- Mini-gràfic de la temporada (les mateixes dades i regles que el gràfic de la seva fitxa) ----------
  //   cims i estacions: dades/llocs.json corba {meva: [[dia, %]], banda: [[dia, mitjana, terç baix, terç alt]]},
  //     com el gràfic de la pàgina del cim o l'estació (scripts/llocs_pagines.py, svg_temporada);
  //   zones: la funció de la fitxa de zona de la portada (window.racoHabZona = habitualZona: km², mitjana i mínim–màxim).
  //   Dia 0 = 1 de novembre. A principi de temporada s'apropa a les dades amb la mateixa regla que les fitxes.
  function iniTemporada(iso) { var a = +iso.slice(0, 4), m = +iso.slice(5, 7); return Date.UTC(m >= 8 ? a : a - 1, 10, 1); }
  function zoomX1(darrer, data) {
    if (darrer == null || darrer >= 100 || 212 - darrer <= 60) { return 212; }
    var ini = iniTemporada(data), dz = new Date(ini + (darrer + 21) * 864e5);
    var fi = dz.getUTCDate() <= 15 ? Date.UTC(dz.getUTCFullYear(), dz.getUTCMonth(), 15) : Date.UTC(dz.getUTCFullYear(), dz.getUTCMonth() + 1, 1);
    return Math.min(212, Math.round((fi - ini) / 864e5));
  }
  function svgTemporada(g) {
    // g = {meva: [[x, v]], banda: [[x, lo, hi]], mitj: [[x, v]], x1, top, titol}
    var W = 120, H = 34, x1 = g.x1, top = g.top || 1;
    var X = function (x) { return (W * x / x1).toFixed(1); }, Y = function (v) { return (H - 2 - (H - 5) * Math.min(v, top) / top).toFixed(1); };
    var dins = function (p) { return p[0] <= x1; };
    var b = g.banda.filter(dins), m = g.mitj.filter(dins), v = g.meva.filter(dins), h = '';
    if (b.length > 1) {
      h += '<polygon class="rg-banda" points="' + b.map(function (p) { return X(p[0]) + ',' + Y(p[2]); }).join(' ') + ' ' +
        b.slice().reverse().map(function (p) { return X(p[0]) + ',' + Y(p[1]); }).join(' ') + '"/>';
    }
    if (m.length > 1) { h += '<polyline class="rg-mitj" points="' + m.map(function (p) { return X(p[0]) + ',' + Y(p[1]); }).join(' ') + '"/>'; }
    if (v.length) {
      h += '<polyline class="rg-meva" points="' + v.map(function (p) { return X(p[0]) + ',' + Y(p[1]); }).join(' ') + '"/>';
      var u = v[v.length - 1];
      h += '<line class="rg-ara" x1="' + X(u[0]) + '" y1="' + Y(u[1]) + '" x2="' + X(u[0]) + '" y2="' + Y(u[1]) + '"/>';
    }
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" role="img" aria-label="' + g.titol.replace(/"/g, '&quot;') + '"><title>' +
      g.titol.replace(/</g, '&lt;') + '</title>' + h + '</svg>';
  }
  function grafLloc(c, data) {
    var k = c.corba, hb = c.habitual;
    if (!k || !k.meva || !k.meva.length || !k.banda || !k.banda.length) { return null; }
    var rang = hb && hb.des_de ? hb.des_de + '–' + (hb.fins + 1) : '';
    return { meva: k.meva, banda: k.banda.map(function (p) { return [p[0], p[2], p[3]]; }), mitj: k.banda.map(function (p) { return [p[0], p[1]]; }),
      x1: zoomX1(k.meva[k.meva.length - 1][0], data), top: 100, titol: fw(T.gL, rang) };
  }
  // Les sèries de racoHabZona porten un valor per dia des de l'1 de novembre (index.html, PAS_COMP = 1)
  function grafZona(h, data) {
    if (!h || !h.meva) { return null; }
    var pts = function (l) { var o = []; l.forEach(function (v, i) { if (v != null) { o.push([i, v]); } }); return o; };
    var meva = pts(h.meva);
    if (!meva.length) { return null; }
    var x1 = zoomX1(meva[meva.length - 1][0], data), top = 0;
    var banda = [];
    h.maxim.forEach(function (v, i) { if (v != null && h.minim[i] != null) { banda.push([i, h.minim[i], v]); } });
    meva.concat(banda.map(function (p) { return [p[0], p[2]]; })).forEach(function (p) { if (p[0] <= x1 && p[1] > top) { top = p[1]; } });
    return { meva: meva, banda: banda, mitj: pts(h.mitjana), x1: x1, top: top * 1.08 || 1, titol: fw(T.gZ, h.rang) };
  }
  function pintaGraf(a, g) {
    var el = a.querySelector('.rr-graf'); if (!el) { return; }
    el.innerHTML = g ? svgTemporada(g) : '';
    el.hidden = !g;
  }
  function grafPortada(r, act) {
    var a = document.getElementById('rd-raco');
    if (r.t === 'zona') {
      var fes = function () { if (mateix(r, llegeix()) && window.racoHabZona) { var h = window.racoHabZona(r.id); if (h) { pintaGraf(a, grafZona(h, vista(act, r.id).data)); return true; } } return false; };
      if (!fes()) { document.addEventListener('serie-carregada', fes, { once: true }); }
      return;
    }
    var k = { cim: 'cims', estacio: 'estacions', refugi: 'refugis' }[r.tipus];
    if (!k || !r.id) { pintaGraf(a, null); return; }
    carregaLlocs().then(function (ll) { var c = ll[k] && ll[k][String(r.id).replace(/^ref-/, '')]; pintaGraf(a, c ? grafLloc(c, c.data || ll.data || act.data) : null); })
      .catch(function () { pintaGraf(a, null); });
  }


  // ---------- Story del racó (targeta.js dibuixa la imatge 1080 x 1920) ----------
  // Les xifres són les mateixes que la línia del racó i les fitxes (una sola veritat): % nevat del lloc o de la zona,
  // cota de la zona amb la mateixa regla (prou neu i ajust fiable, arrodonida a 50 m) i la corba de la temporada del mini-gràfic.
  function cotaZona(z) {
    var ok = z && z.pct_nevat >= 2 && (z.r2 == null || z.r2 >= 0.7) && z.cota != null;
    return ok ? nf(cota50(z.cota)) + '\u00a0m' : null;
  }
  function arrel() { return new URL(document.querySelector('base') ? document.baseURI : location.href.split('#')[0]).href.split('#')[0]; }
  // El nom es va desar en l'idioma d'aquell moment: «Tot el Pirineu català» i «Punt 42,65…» es diuen en el de la pàgina
  function nomRaco(r) {
    if (r.t === 'zona' && r.id === ZONES_AV[0]) { return T.tota; }
    return r.nom.replace(/^(?:Punt|Punto|Point)(?= -?\d)/, { ca: 'Punt', es: 'Punto', en: 'Point' }[LANG]);
  }
  function nomZona(n) { return n === ZONES_AV[0] ? T.tota : n; }
  function urlRaco(r) {
    return arrel().replace(/[^/]*$/, '') + (LANG === 'ca' ? '' : LANG + '/') +
      (r.t === 'zona' ? 'index.html#zona=' + encodeURIComponent(r.id) : 'muntanya.html' + (r.id ? '#' + r.id : r.hash || ''));
  }
  // La story fa servir sempre les dades del servidor (targeta.js dadesFresques), no les que la pàgina va llegir en obrir-se
  function fresca(u, siNo) { return window.dadesFresques ? window.dadesFresques(u) : siNo(); }
  function dadesStory(r) {
    return fresca('dades/actual.json', actualP).then(function (act) {
      if (r.t === 'zona') { act = vista(act, r.id); }
      var zs = act.zones || {};
      var d = { nom: nomRaco(r), dataImg: act.data, xifres: [] };
      function ambZona(zn, propi) {
        var z = zs[zn];
        if (!propi) {
          d.gran = z && z.pct_nevat != null ? pctZona(z) + '\u00a0%' : '–';
          d.pct = z ? z.pct_nevat : null;
          d.granD = r.t === 'zona' ? T.nevat : T.stZn;
        }
        var ct = cotaZona(z);
        if (ct) { d.xifres.push([T.stEt, ct, r.t === 'zona' ? '' : fw(T.stZ, nomZona(zn))]); }
        if (r.t === 'zona' && z && z.neu_est_ha != null) { d.xifres.push([T.stSup, kmNeu(z.neu_est_ha / 100) + '\u00a0km²', '']); }
        // Un lloc amb xifra pròpia: també el % nevat de la seva zona, amb el mateix format que la fitxa de zona
        if (r.t !== 'zona' && propi && z && z.pct_nevat != null) { d.xifres.push([T.stZn, pctZona(z) + '\u00a0%', ct ? '' : nomZona(zn)]); }
      }
      if (r.t === 'zona') {
        d.zona = r.id; d.sub = r.id === ZONES_AV[0] ? '' : T.stZona; ambZona(r.id);
        var h = window.racoHabZona && window.racoHabZona(r.id), g = h && grafZona(h, act.data);
        if (g) { g.llegenda = fw(T.stBZ, h.rang); d.graf = g; }
        return d;
      }
      var k = { cim: 'cims', estacio: 'estacions', refugi: 'refugis' }[r.tipus];
      var propi = function () {
        if (r.zona) { act = vista(act, r.zona); zs = act.zones || {}; d.dataImg = act.data; }
        // Punts: la xifra d'A la muntanya si és de la mateixa imatge; si no, la de la seva zona
        var m = /^#punt=(-?[\d.]+),(-?[\d.]+)/.exec(r.hash || ''), lat = r.lat != null ? r.lat : m ? +m[1] : null, lon = r.lon != null ? r.lon : m ? +m[2] : null;
        var bo = r.pct != null && r.data === act.data;
        if (bo) { d.gran = nf(r.pct) + '\u00a0%'; d.pct = r.pct; d.granD = T.nevat; }
        if (r.alt) { d.sub = nf(r.alt) + '\u00a0m'; }
        if (r.zona) { ambZona(r.zona, bo); } else if (!bo) { d.gran = '–'; d.granD = ''; }
        if (lat != null) { d.lloc = { lat: lat, lon: lon, marca: { lat: lat, lon: lon, text: nomRaco(r) } }; }
        else { d.zona = r.zona || ZONES_AV[0]; }
        return d;
      };
      if (!k || !r.id) { return propi(); }
      return fresca('dades/llocs.json', carregaLlocs).then(function (ll) {
        ll = window.llocsVista(ll);
        var c = ll[k] && ll[k][String(r.id).replace(/^ref-/, '')];
        if (!c || c.pct == null) { return propi(); }
        d.gran = nf(c.pct) + '\u00a0%'; d.pct = c.pct; d.granD = k === 'estacions' ? T.pistes : T.nevat;
        zs = vista(act, c.zona).zones || zs;
        d.dataImg = c.data || ll.data || act.data;
        var alt = k !== 'estacions' ? nf(c.alt) + '\u00a0m' : (c.alt_min && c.alt_max ? nf(c.alt_min) + '–' + nf(c.alt_max) + '\u00a0m' : '');
        d.sub = [alt, c.zona ? nomZona(c.zona) : ''].filter(Boolean).join(' · ');
        if (c.zona) { ambZona(c.zona, true); }
        d.lloc = { lat: c.lat, lon: c.lon, caixa: k === 'estacions' ? c.contorn : null,
          marca: k !== 'estacions' ? { lat: c.lat, lon: c.lon, cim: k === 'cims', text: c.nom + ' · ' + nf(c.alt) + '\u00a0m' } : null };
        var g = grafLloc(c, d.dataImg);
        if (g) { var hb = c.habitual; g.llegenda = fw(T.stBL, hb && hb.des_de ? hb.des_de + '–' + (hb.fins + 1) : ''); d.graf = g; }
        return d;
      }).catch(propi);
    });
  }
  function botoStory() {
    var b = document.getElementById('rr-story'), r = llegeix();
    if (!b) { return; }
    b.hidden = !r;
    if (!r) { return; }
    b.setAttribute('translate', 'no'); b.title = T.st; b.setAttribute('aria-label', T.st);
    if (!b.firstChild) {
      b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="2.5" width="14" height="19" rx="3.2"/><circle cx="12" cy="11" r="3.4"/><path d="M9 17.5h6"/></svg>';
    }
    b.onclick = function () {
      var rr = llegeix(); if (!rr || !window.TargetaNeu || !window.TargetaNeu.story) { return; }
      // La finestra s'obre al moment (amb «Preparant la imatge…»); a l'app del mòbil el full de compartir surt sol
      window.TargetaNeu.story({ nom: nomRaco(rr), url: urlRaco(rr), dades: dadesStory(rr) });
      if (window.goatcounter && window.goatcounter.count) { window.goatcounter.count({ path: 'story-raco', event: true }); }
    };
  }

  // ---------- Avisos del racó al mòbil (Web Push, avisos-web.js) ----------
  // Un tema per zona i idioma: neu-en-xifres-z<i>-<idioma>, i en el mateix ordre que scripts/avisos.py (ZONES_RACO).
  // Un cim, estació, refugi o punt rep els avisos de la seva zona. Quan canvies de racó, els avisos el segueixen.
  var ZONES_AV = ['Tota l\'àrea', 'Aran - Franja Nord de la Pallaresa', 'Ribagorçana - Vall Fosca', 'Pallaresa', 'Perafita - Puigpedrós',
    'Vessant Nord del Cadí - Moixeró', 'Ter - Freser', 'Prepirineu'];
  // Com es diu cada zona dins d'una frase (els mateixos noms que els avisos de scripts/avisos.py)
  var FRASE_AV = {
    ca: ['tot el Pirineu', 'l\'Aran', 'la Ribagorçana', 'la Pallaresa', 'Perafita-Puigpedrós', 'el Cadí-Moixeró', 'el Ter-Freser', 'el Prepirineu'],
    es: ['todo el Pirineo', 'Arán', 'la Ribagorçana', 'la Pallaresa', 'Perafita-Puigpedrós', 'el Cadí-Moixeró', 'el Ter-Freser', 'el Prepirineo'],
    en: ['the whole Pyrenees', 'Aran', 'Ribagorçana', 'Pallaresa', 'Perafita-Puigpedrós', 'Cadí-Moixeró', 'Ter-Freser', 'the Pre-Pyrenees']
  }[LANG];
  function esTemaRaco(t) { return /^neu-en-xifres-z\d-(ca|es|en)$/.test(t); }
  function temaDe(zona) { var i = ZONES_AV.indexOf(zona); return i < 0 ? null : 'neu-en-xifres-z' + i + '-' + LANG; }
  function zonaDe(r) {
    if (!r) { return Promise.resolve(null); }
    if (r.t === 'zona') { return Promise.resolve(r.id); }
    if (r.zona) { return Promise.resolve(r.zona); }
    var k = { cim: 'cims', estacio: 'estacions', refugi: 'refugis' }[r.tipus];
    if (!k || !r.id) { return Promise.resolve(null); }
    return carregaLlocs().then(function (ll) { return (ll[k] && ll[k][String(r.id).replace(/^ref-/, '')] && ll[k][String(r.id).replace(/^ref-/, '')].zona) || null; }).catch(function () { return undefined; });   // undefined: no s'ha pogut saber (sense xarxa)
  }
  var awP = null;
  function aw() {
    if (window.AvisosWeb) { return Promise.resolve(window.AvisosWeb); }
    if (!awP) {
      awP = new Promise(function (ok, ko) {
        var sc = document.createElement('script'); sc.src = 'avisos-web.js?v=8';
        sc.onload = function () { if (window.AvisosWeb) { ok(window.AvisosWeb); } else { ko(new Error()); } }; sc.onerror = ko;
        document.head.appendChild(sc);
      });
    }
    return awP;
  }
  // Si aquest aparell ja té avisos d'un racó i el racó ha canviat (o s'ha tret), els temes el segueixen
  function sincronitza() {
    if (!('caches' in window)) { return Promise.resolve(); }
    return caches.open('avisos').then(function (c) { return c.match('config'); }).then(function (x) { return x ? x.json() : null; }).then(function (cfg) {
      var temes = cfg ? (cfg.temes || (cfg.tema ? [cfg.tema] : [])) : [], vells = temes.filter(esTemaRaco);
      if (!vells.length) { return; }
      return zonaDe(llegeix()).then(function (z) {
        if (z === undefined) { return; }   // sense saber la zona no es toca cap subscripció
        var nou = temaDe(z);
        if (vells.length === 1 && vells[0] === nou) { return; }
        return aw().then(function (AW) { return AW.estat().then(function (e) { if (e.on) { return AW.canvia(nou ? [nou] : [], esTemaRaco); } }); });
      });
    }).catch(function () {});
  }
  function campana() {
    var b = document.getElementById('rr-avis'), t = document.getElementById('rr-avis-t'), r = llegeix();
    if (!b) { return; }
    function diu(x) { t.textContent = x || ''; t.hidden = !x; }
    function pinta(on) {
      b.classList.toggle('actiu', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.title = on ? T.avOn : T.avOff; b.setAttribute('aria-label', b.title);
      b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a6 6 0 0 0-6 6v3.6L4.3 15.4a1 1 0 0 0 .9 1.6h13.6a1 1 0 0 0 .9-1.6L18 12.6V9a6 6 0 0 0-6-6z"/><path d="M9.8 19.5a2.3 2.3 0 0 0 4.4 0"/>' +
        (on ? '' : '<path class="rr-ratlla" d="M4 4l16 16"/>') + '</svg>';
    }
    b.setAttribute('translate', 'no'); t.setAttribute('translate', 'no');
    if (!r) { b.hidden = true; diu(''); sincronitza(); return; }   // racó tret: també es donen de baixa els seus avisos
    zonaDe(r).then(function (z) {
      var tema = temaDe(z);
      if (!tema) { b.hidden = true; diu(''); if (z !== undefined) { sincronitza(); } return; }
      var nomZ = FRASE_AV[ZONES_AV.indexOf(z)];
      sincronitza().then(aw).then(function (AW) {
        b.hidden = false;
        if (!AW.pot) { pinta(false); b.onclick = function () { diu(AW.ios && !AW.dins ? T.avIos : T.avNo); }; return; }
        return AW.estat().then(function (e) {
          pinta(e.on && e.temes.indexOf(tema) >= 0);
          AW.renova();
          b.onclick = function () {
            var on = b.classList.contains('actiu');
            b.disabled = true;
            if (!on) { diu(T.avFent); }
            AW.canvia(on ? [] : [tema], esTemaRaco).then(function () {
              pinta(!on); diu(on ? T.avBaixa : fw(T.avFet, nomZ).replace(/ a el /g, ' al ') + ' (BETA).');
              if (!on && window.goatcounter && window.goatcounter.count) { window.goatcounter.count({ path: 'avisos-raco', event: true }); }
            }).catch(function (er) {
              pinta(on); diu(er && er.message === 'bloc' ? T.avBloc : (AW.ios && !AW.dins ? T.avIos : T.avError));
            }).then(function () { b.disabled = false; });
          };
        });
      }).catch(function () { b.hidden = true; });
    });
  }

  if (document.getElementById('rd-raco')) { mostraPortada(); }
})();
