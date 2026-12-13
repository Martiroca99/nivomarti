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
      nevat: 'nevat', pistes: 'a les pistes', cota: 'cota {0} m',
      nova: 'imatge nova del {0}', obre: 'obre la fitxa', tota: 'Tot el Pirineu català', loc: 'ca-ES' },
    es: { desa: '☆ Mi rincón', esMeu: '★ Mi rincón', desaT: 'Guarda este lugar como tu rincón: la portada te lo mostrará primero', esT: 'Es tu rincón. Toca para quitarlo',
      nevat: 'nevado', pistes: 'en las pistas', cota: 'cota {0} m',
      nova: 'imagen nueva del {0}', obre: 'abre la ficha', tota: 'Todo el Pirineo catalán', loc: 'es-ES' },
    en: { desa: '☆ My spot', esMeu: '★ My spot', desaT: 'Save this place as your spot: the home page will show it first', esT: 'This is your spot. Tap to remove it',
      nevat: 'snow-covered', pistes: 'on the slopes', cota: 'snow line {0} m',
      nova: 'new image of {0}', obre: 'open the card', tota: 'Whole Catalan Pyrenees', loc: 'en-GB' }
  }[LANG] || null;
  if (!T) { return; }
  function fw(t) { var a = arguments; return t.replace(/\{(\d)\}/g, function (m, k) { return a[Number(k) + 1]; }); }
  function nf(x) { return Number(x).toLocaleString(T.loc, { maximumFractionDigits: 0 }); }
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
      var l = document.getElementById('rd-raco'); if (l) { mostraPortada(); }
    });
    pinta();
    return pinta;
  }

  // Si A la muntanya torna a calcular el racó (mateix lloc), se'n desa la xifra nova per a la portada
  function actualitza(r) { var a = llegeix(); if (mateix(a, r)) { desa(r); } }

  window.Raco = { llegeix: llegeix, desa: desa, treu: treu, mateix: mateix, boto: boto, actualitza: actualitza, T: T };

  // ---------- Portada: la línia del racó a «Avui al Pirineu» ----------
  var llocsP = null;
  function carregaLlocs() {
    if (!llocsP) { llocsP = fetch('dades/llocs.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) { throw new Error(); } return r.json(); }); }
    return llocsP;
  }
  function actualP() {
    var pre = window.dadesPrecarregades && window.dadesPrecarregades('dades/actual.json');
    return pre || fetch('dades/actual.json', { cache: 'no-cache' }).then(function (r) { return r.json(); });
  }
  function mostraPortada() {
    var a = document.getElementById('rd-raco'); if (!a) { return; }
    var r = llegeix();
    a.hidden = !r;
    if (!r) { return; }
    var nom = a.querySelector('.rr-nom'), v = a.querySelector('.rr-v'), s = a.querySelector('.rr-s');
    nom.textContent = r.nom;
    a.href = r.t === 'zona' ? '#zona=' + encodeURIComponent(r.id) : 'muntanya.html' + (r.id ? '#' + r.id : r.hash || '');
    a.onclick = r.t === 'zona' ? function (e) { if (window.obreZona && window.obreZona(r.id)) { e.preventDefault(); } } : null;
    actualP().then(function (act) {
      if (r.t === 'zona') {
        var z = (act.zones || {})[r.id];
        if (!z || z.pct_nevat == null) { v.textContent = '–'; s.textContent = ''; return; }
        v.textContent = z.pct_nevat.toLocaleString(T.loc) + ' %';     // el mateix format que la fitxa de zona
        // Cota: la mateixa regla que la fitxa de zona (prou neu i ajust fiable)
        var ok = z.pct_nevat >= 2 && (z.r2 == null || z.r2 >= 0.7) && z.cota != null;
        s.textContent = T.nevat + (ok ? ' · ' + fw(T.cota, nf(z.cota)) : '');
        return;
      }
      var k = r.tipus === 'cim' ? 'cims' : r.tipus === 'estacio' ? 'estacions' : null;
      if (k && r.id) {
        return carregaLlocs().then(function (ll) {
          var c = ll[k] && ll[k][r.id];
          if (!c || c.pct == null) { throw new Error(); }
          v.textContent = nf(c.pct) + ' %';
          s.textContent = k === 'estacions' ? T.pistes : T.nevat;
        });
      }
      throw new Error('propi');
    }).catch(function () {
      // Refugis i punts (o sense llocs.json): la xifra calculada a A la muntanya, si és de la imatge d'avui
      actualP().then(function (act) {
        if (r.pct != null && r.data === act.data) { v.textContent = nf(r.pct) + ' %'; s.textContent = T.nevat; }
        else { v.textContent = ''; s.textContent = fw(T.nova, dataC(act.data)) + ' · ' + T.obre; }
      }).catch(function () { v.textContent = ''; s.textContent = T.obre; });
    });
  }
  if (document.getElementById('rd-raco')) { mostraPortada(); }
})();
