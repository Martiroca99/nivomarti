/* Pàgina de premsa: xifres clau (les mateixes dades que la portada i la validació) i botons de copiar.
   Només llegeix JSON del web: no fa servir Earth Engine. */
(function () {
  'use strict';
  var lang = (document.documentElement.lang || 'ca').slice(0, 2);
  var loc = lang === 'en' ? 'en-GB' : lang + '-ES';
  function $(id) { return document.getElementById(id); }
  var FMT = {};   // un formatador per a cada nombre de decimals (mateix resultat, molt més ràpid)
  function num(v, dec) { dec = dec || 0; var f = FMT[dec] || (FMT[dec] = new Intl.NumberFormat(loc, { minimumFractionDigits: dec, maximumFractionDigits: dec })); return f.format(Number(v)); }
  function posa(id, html) { var e = $(id); if (e) { e.innerHTML = html; } }
  function json(url) { return fetch(url, { cache: 'no-cache' }).then(function (r) { if (!r.ok) { throw new Error(url); } return r.json(); }); }

  // Última imatge: dades/avui.json, el mateix fitxer (i el mateix % de l'habitual) que la portada i el giny
  json('dades/avui.json').then(function (a) {
    var z = a.zones && a.zones["Tota l'àrea"];
    if (z && z.km2 != null) { posa('px-km2', num(z.km2)); }
    if (a.habitual != null) { posa('px-hab', num(a.habitual) + '<span class="unitat">%</span>'); }
    if (a.data) {
      var d = new Date(a.data + 'T12:00:00');
      posa('px-data', d.toLocaleDateString(loc, { day: 'numeric', month: 'long', year: 'numeric' }));
    }
  }).catch(function () {});

  // Validació amb el gruix de neu de la XEMA (dades/validacio.json, com validacio.html)
  json('dades/validacio.json').then(function (v) {
    var g = v.s2 && v.s2.global;
    if (g) { posa('px-val', num(100 * g.exactitud) + '<span class="unitat">%</span>'); }
    if (v.n_estacions) { posa('px-est', num(v.n_estacions)); }
  }).catch(function () {});

  // Temporades de la sèrie MODIS (dades/clima/resum.json)
  json('dades/clima/resum.json').then(function (c) {
    if (c.temporades && c.temporades.length) { posa('px-temp', num(c.temporades.length)); }
  }).catch(function () {});

  // Botons «Copia»
  var fet = { ca: 'Copiat ✓', es: 'Copiado ✓', en: 'Copied ✓' }[lang] || 'Copiat ✓';
  Array.prototype.forEach.call(document.querySelectorAll('.premsa-copia'), function (b) {
    if (!navigator.clipboard) { b.hidden = true; return; }
    var txt0 = b.textContent;
    b.addEventListener('click', function () {
      var t = $(b.getAttribute('data-copia'));
      if (!t) { return; }
      navigator.clipboard.writeText(t.textContent.replace(/\s+/g, ' ').trim()).then(function () {
        b.textContent = fet;
        setTimeout(function () { b.textContent = txt0; }, 2000);
      }, function () { (function (n) { try { var r = document.createRange(); r.selectNodeContents(n); var s = window.getSelection(); s.removeAllRanges(); s.addRange(r); } catch (e) {} })(t); });   // si el navegador no deixa copiar, queda seleccionat
    });
  });
})();
