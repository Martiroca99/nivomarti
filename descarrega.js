// Descàrrega de dades en CSV. Els fitxers es generen cada dia al procés diari (scripts/dades_csv.py) a
// dades/csv/<idioma>/ i tenen una adreça fixa; aquí només es baixen. «Totes les temporades» de la sèrie diària
// s'enganxa al navegador a partir dels fitxers de cada temporada (així no es desa un fitxer de 6 MB cada dia).
(function () {
  var lang = (document.documentElement.lang || 'ca').slice(0, 2);
  if (['ca', 'es', 'en'].indexOf(lang) < 0) { lang = 'ca'; }
  var DIR = 'dades/csv/' + lang + '/';
  var TT = {
    ca: { carregant: 'Preparant…', error: 'No s\'han pogut carregar les dades. Torna-ho a provar.',
          totes: 'Neu diària per zona, totes les temporades des del 2000: superfície nevada, albedo, aigua a la neu i isoterma' },
    es: { carregant: 'Preparando…', error: 'No se han podido cargar los datos. Vuelve a intentarlo.',
          totes: 'Nieve diaria por zona, todas las temporadas desde 2000: superficie nevada, albedo, agua en la nieve e isoterma' },
    en: { carregant: 'Preparing…', error: 'Could not load the data. Please try again.',
          totes: 'Daily snow by zone, all seasons since 2000: snow-covered area, albedo, snow water and isotherm' }
  };
  var T = TT[lang];
  var FITXER = { serie: 'neu_sentinel2_zones.csv', indicadors: 'indicadors_temporada.csv', swe: 'aigua_neu_conques.csv' };

  function text(u) {
    return fetch(u, { cache: 'no-cache' }).then(function (r) { if (!r.ok) { throw new Error(u); } return r.text(); });
  }
  function temporadaActual() { var d = new Date(); return d.getMonth() >= 9 ? d.getFullYear() : d.getFullYear() - 1; }
  function desa(nom, txt) {
    var blob = new Blob([txt.charAt(0) === '\ufeff' ? txt : '\ufeff' + txt], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = nom;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function baixa(nom) { return text(DIR + nom).then(function (t) { desa(nom, t); }); }

  // Totes les temporades: capçalera de l'última (amb el títol general) + les files de totes, en ordre
  function totes() {
    var anys = []; for (var a = 2000; a <= temporadaActual(); a++) { anys.push(a); }
    return Promise.all(anys.map(function (a) { return text(DIR + 'neu_diaria_temporada_' + a + '.csv').catch(function () { return null; }); }))
      .then(function (ts) {
        ts = ts.filter(Boolean);
        if (!ts.length) { throw new Error('buit'); }
        var cap = [], files = [];
        ts.forEach(function (t, i) {
          var ll = t.replace(/^\ufeff/, '').split(/\r?\n/), j = 0;
          while (j < ll.length && ll[j].charAt(0) === '#') { j++; }
          if (i === ts.length - 1) {
            cap = ll.slice(0, j + 1).map(function (l, k) {
              return k === 0 ? '# ' + T.totes : l.replace(/temporada_\d{4}\.csv/, 'temporada_AAAA.csv');
            });
          }
          files = files.concat(ll.slice(j + 1).filter(Boolean));
        });
        var nom = 'neu_diaria_2000-' + temporadaActual() + '.csv';
        desa(nom, cap.concat(files).join('\r\n') + '\r\n');
      });
  }

  var DATASETS = {
    serie: function () { return baixa(FITXER.serie); },
    indicadors: function () { return baixa(FITXER.indicadors); },
    swe: function () { return baixa(FITXER.swe); },
    diari: function (boto) {
      var sel = document.getElementById(boto.getAttribute('data-select'));
      var tria = sel ? sel.value : String(temporadaActual());
      return tria === 'totes' ? totes() : baixa('neu_diaria_temporada_' + (+tria) + '.csv');
    }
  };

  // Adreces fixes visibles per a qui les vulgui fer servir des d'un programa (com-funciona.html#csv-adreces)
  document.querySelectorAll('[data-csv-adreca]').forEach(function (el) {
    var u = 'https://laneuenxifres.cat/' + DIR + el.getAttribute('data-csv-adreca');
    if (el.tagName === 'A') { el.href = u; }
    el.textContent = u;
  });

  document.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('[data-csv]');
    if (!b || !DATASETS[b.getAttribute('data-csv')]) { return; }
    ev.preventDefault();
    if (b.disabled) { return; }
    var txt = b.textContent;
    b.disabled = true; b.textContent = T.carregant;
    Promise.resolve().then(function () { return DATASETS[b.getAttribute('data-csv')](b); })
      .then(function () { b.disabled = false; b.textContent = txt; },
            function () { b.disabled = false; b.textContent = T.error; setTimeout(function () { b.textContent = txt; }, 4000); });
  });
})();

// Giny per incrustar (com-funciona.html#widget): tria zona i idioma, mostra el codi i una vista prèvia en directe.
(function () {
  var zona = document.getElementById('giny-zona'), idioma = document.getElementById('giny-idioma');
  var codi = document.getElementById('giny-codi'), mostra = document.getElementById('giny-mostra'), boto = document.getElementById('giny-copia');
  if (!zona || !idioma || !codi) { return; }
  var lang = (document.documentElement.lang || 'ca').slice(0, 2);
  if (['ca', 'es', 'en'].indexOf(lang) >= 0) { idioma.value = lang; }
  function actualitza() {
    var q = 'zona=' + zona.value + '&idioma=' + idioma.value;
    codi.textContent = '<iframe src="https://laneuenxifres.cat/widget.html?' + q +
      '" width="100%" height="150" style="border:0;max-width:480px" loading="lazy" title="La neu en xifres"></iframe>';
    if (mostra) { mostra.src = 'widget.html?' + q; }
  }
  zona.addEventListener('change', actualitza);
  idioma.addEventListener('change', actualitza);
  actualitza();
  if (boto && navigator.clipboard) {
    boto.hidden = false;
    var txt0 = boto.textContent;
    boto.addEventListener('click', function () {
      navigator.clipboard.writeText(codi.textContent).then(function () {
        boto.textContent = ({ es: 'Copiado ✓', en: 'Copied ✓' })[lang] || 'Copiat ✓';
        setTimeout(function () { boto.textContent = txt0; }, 2000);
      }, function () { (function (n) { try { var r = document.createRange(); r.selectNodeContents(n); var s = window.getSelection(); s.removeAllRanges(); s.addRange(r); } catch (e) {} })(codi); });   // si el navegador no deixa copiar, queda seleccionat per copiar-ho a mà
    });
  }
})();
