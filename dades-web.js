/* La neu en xifres · dades de les pàgines, sense tornar a baixar les sèries senceres
 *
 * serie.json, perfils.json i clima/resum.json (els fitxers públics) són grans i cada imatge només hi afegeix un dia.
 * scripts/dades_web.py els parteix a dades/web/: «ara» (temporada en curs, pocs kB, es demana sempre) i «passat»
 * (temporades anteriors, amb l'empremta del contingut al nom: es baixa un sol cop). Aquí es tornen a ajuntar i en surt
 * el mateix objecte que del fitxer públic. Si en falta algun, o no es pot llegir, es fa servir el públic sencer.
 *
 *   dadesNeu.serie()        serie.json
 *   dadesNeu.perfils()      perfils.json
 *   dadesNeu.perfilsAra()   perfils.json només amb la temporada en curs (camp «des»: primer dia que hi pot haver)
 *   dadesNeu.resum()        clima/resum.json
 *   dadesNeu.atles()        de clima/temporada_*.json, només el total nevat de cada zona i les temporades acabades
 *   dadesNeu.resumAra()     clima/resum.json sense «clima» (les corbes habituals, que són el gruix del fitxer)
 *
 * Cada crida retorna un objecte propi: algunes pàgines el modifiquen.
 */
(function () {
  function baixa(f, op) {
    // A la portada, el que ja s'ha demanat des de la capçalera
    var pre = window.dadesPrecarregades && window.dadesPrecarregades(f);
    return pre || fetch(f, op).then(function (r) { if (!r.ok) { throw new Error(f); } return r.json(); });
  }
  function ara(nom) { return baixa('dades/web/' + nom + '_ara.json', { cache: 'no-cache' }); }
  // El nom canvia si canvia el contingut: la còpia del navegador sempre és bona
  function passat(a) { return baixa(a.passat, { cache: 'force-cache' }); }
  function treu(a, camp) { var o = {}; Object.keys(a).forEach(function (k) { if (k !== 'passat' && k !== camp) { o[k] = a[k]; } }); return o; }

  function diesSerie(c) {
    var dies = [], i;
    for (i = 0; i < c.n; i++) { dies.push({}); }
    c.cols.forEach(function (col) {
      var cami = col[0], vals = col[1], n = cami.length - 1, camp = cami[n], esText = camp === 'cota_text';
      for (var i = 0; i < vals.length; i++) {
        var v = vals[i], d = dies[i];
        if (v === '~') { continue; }                  // aquell dia no té el camp
        for (var k = 0; k < n; k++) { d = d[cami[k]] || (d[cami[k]] = {}); }
        if (esText && typeof v === 'number') { v = v ? c.textos[v - 1] : d.cota + ' m'; }
        d[camp] = v;
      }
    });
    return dies;
  }
  function diesPerfils(c) {
    var dies = {};
    c.dies.forEach(function (dia, i) {
      var d = dies[dia] = {};
      c.zones.forEach(function (z, k) {
        if (c.cols[k][0][i] === '~') { return; }
        d[z] = c.cols[k].map(function (o) {           // cada franja, com a diferència amb la de sota
          var s = 0;
          return o[i].map(function (v) { if (v === null) { return null; } s += v; return s; });
        });
      });
    });
    return dies;
  }
  function sencer(nom, public_, ajunta) {
    return function () {
      return ara(nom).then(function (a) { return passat(a).then(function (p) { return ajunta(a, p); }); })
        .catch(function () { return baixa(public_, { cache: 'no-cache' }); });
    };
  }

  window.dadesNeu = {
    serie: sencer('serie', 'dades/serie.json', function (a, p) {
      var s = treu(a); s.dies = diesSerie(p).concat(a.dies); return s;
    }),
    perfils: sencer('perfils', 'dades/perfils.json', function (a, p) {
      var r = treu(a, 'des'), d = r.dies; r.dies = diesPerfils(p);
      Object.keys(d).forEach(function (k) { r.dies[k] = d[k]; });
      return r;
    }),
    perfilsAra: function () { return ara('perfils').then(function (a) { return treu(a); }).catch(function () { return baixa('dades/perfils.json', { cache: 'no-cache' }); }); },
    resum: sencer('resum', 'dades/clima/resum.json', function (a, p) { var r = treu(a); r.clima = p.clima; return r; }),
    // Atles: { any: { inici, complet, modis: { zones: { zona: { total } } } } } de les temporades acabades (de clima/temporada_*.json)
    atles: function () { return ara('atles').then(passat); },
    resumAra: function () { return ara('resum').then(function (a) { return treu(a); }).catch(function () { return baixa('dades/clima/resum.json', { cache: 'no-cache' }); }); }
  };
})();
