/* Pàgina de premsa: xifres clau (les mateixes dades que la portada i la validació) i botons de copiar.
   Només llegeix JSON del web: no fa servir Earth Engine. */
(function () {
  'use strict';
  var lang = (document.documentElement.lang || 'ca').slice(0, 2);
  var loc = lang === 'en' ? 'en-GB' : lang + '-ES';
  function $(id) { return document.getElementById(id); }
  function num(v, dec) { dec = dec || 0; var f = (num.c || (num.c = {}))[dec] || (num.c[dec] = new Intl.NumberFormat(loc, { minimumFractionDigits: dec, maximumFractionDigits: dec })); return f.format(Number(v)); }
  function posa(id, html) { var e = $(id); if (e) { e.innerHTML = html; } }
  function json(url) { return fetch(url, { cache: 'no-cache' }).then(function (r) { if (!r.ok) { throw new Error(url); } return r.json(); }); }

  // La posició entre temporades, amb el període dit: al costat de «27 temporades des del 2000», un «8a de 8» sol no s'entén
  var QUE = { ca: 'temporades comparables amb Sentinel-2 (des del 2017), de més a menys neu', es: 'temporadas comparables con Sentinel-2 (desde 2017), de más a menos nieve', en: 'comparable Sentinel-2 seasons (since 2017), most to least snow' }[lang];

  // Última imatge: dades/avui.json, el mateix fitxer (i el mateix % de l'habitual) que la portada i el giny
  json('dades/avui.json').then(function (a) {
    var z = a.zones && a.zones["Tota l'àrea"];
    if (z && z.km2 != null) { posa('px-km2', num(z.km2)); }
    var p = window.posicioText && window.posicioText(z && z.posicio);   // la posició entre temporades va davant del % de l'habitual
    if (p) { posa('px-pos', p.curt); posa('px-pos-t', QUE); if ($('px-pos-x')) { $('px-pos-x').hidden = false; } }
    if (a.habitual != null) { posa('px-hab', num(a.habitual) + '<span class="unitat">%</span>'); }
    if (a.data) {
      var d = new Date(a.data + 'T12:00:00');
      posa('px-data', d.toLocaleDateString(loc, { day: 'numeric', month: 'long', year: 'numeric' }) + (a.origen === 'reserva' ? ', ' + { ca: 'càlcul de reserva', es: 'cálculo de reserva', en: 'backup calculation' }[lang] : ''));
      posa('px-data-h', d.toLocaleDateString(loc, { day: 'numeric', month: 'long' }));
    }
    var n = window.notaEst && window.notaEst(a);   // les zones amb una imatge més nova que aquest total
    if (n) { posa('px-nota', '. ' + n.frase.replace(/\.$/, '')); }
  }).catch(function () {});

  // Validació amb el gruix de neu de la XEMA (dades/validacio.json, com validacio.html)
  json('dades/validacio.json').then(function (v) {
    var g = v.s2 && v.s2.global;
    if (g) { posa('px-val', num(100 * g.exactitud) + '<span class="unitat">%</span>'); }
    if (v.n_estacions) { posa('px-est', num(v.n_estacions)); }
  }).catch(function () {});

  // Temporades de la sèrie MODIS (dades/clima/resum.json)
  dadesNeu.resumAra().then(function (c) {
    if (c.temporades && c.temporades.length) { posa('px-temp', num(c.temporades.length)); }
  }).catch(function () {});

  // Informes mensuals en PDF (scripts/informe_mensual.py): el més nou primer. El ?v= és la data de publicació o de revisió,
  // perquè un informe revisat no surti de la memòria cau
  var INF = { ca: { km: '{0}\u00a0km² nevats el {1}', rev: 'revisat el {0}', no: 'Ara mateix no es pot carregar la llista d\'informes. Torna-ho a provar d\'aquí a una estona.' },
              es: { km: '{0}\u00a0km² nevados el {1}', rev: 'revisado el {0}', no: 'Ahora mismo no se puede cargar la lista de informes. Vuelve a probarlo dentro de un rato.' },
              en: { km: '{0}\u00a0km² of snow cover on {1}', rev: 'revised on {0}', no: 'The list of reports cannot be loaded right now. Please try again in a while.' } }[lang];
  var NOMS = { ca: 'Català', es: 'Castellano', en: 'English' };
  function diaMes(iso) { return new Date(iso + 'T12:00:00').toLocaleDateString(loc, { day: 'numeric', month: 'long' }); }
  if ($('informes')) {
    json('dades/informes/index.json').then(function (ix) {
      if (!ix.length) { throw new Error('buit'); }
      posa('informes', ix.map(function (i) {
        var mes = new Date(i.mes + '-15T12:00:00').toLocaleDateString(loc, { month: 'long', year: 'numeric' });
        var sota = (window.elsDies || String)(INF.km.replace('{0}', num(i.km2)).replace('{1}', diaMes(i.imatge)) + (i.revisat ? ' · ' + INF.rev.replace('{0}', diaMes(i.revisat)) : ''));
        return '<li translate="no"><strong>' + mes.charAt(0).toUpperCase() + mes.slice(1) + '<small>' + sota + '</small></strong>' +
          [lang].concat(['ca', 'es', 'en'].filter(function (l) { return l !== lang; })).map(function (l) {
            return '<a href="informes/neu-pirineu-' + i.mes + '_' + l + '.pdf?v=' + (i.revisat || i.publicat) + '" type="application/pdf" lang="' + l + '">PDF · ' + NOMS[l] + '</a>';
          }).join('') + '</li>';
      }).join(''));
    }).catch(function () { posa('informes', '<li>' + INF.no + '</li>'); });
  }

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
