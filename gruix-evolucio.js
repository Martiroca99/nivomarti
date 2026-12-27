// Dues peces del mapa «Gruix de neu» (gruix.js el baixa quan el mapa ja és pintat). Cap de les dues canvia el càlcul: només el resumeixen.
//   altituds   quin gruix dona el mapa que es veu a 1.800, 2.100 i 2.400 m, a cada zona, amb el marge
//   obre       a la fitxa d'un punt, el gruix de cada dia de l'hivern i el dels altres hiverns des del 2021-22
// Els altres hiverns es refan amb el mateix càlcul i la mateixa regla que el mapa d'un dia passat: el gruix del migdia de cada estació
// (dades/gruix/dies/) i què hi veia el mapa setmanal del satèl·lit (dades/gruix/vist/, scripts/gruix_vist.py). Es poden comparar perquè
// les estacions són gairebé les mateixes: comprovat a qualitat/gruix/valida_hiverns.py, d'on surt també LLINDAR.
// Textos en ca/es/en aquí mateix, amb translate="no". Estils: gruix-evolucio.css.
(function (arrel) {
  'use strict';
  var ALTITUDS = [1800, 2100, 2400], FRANJA = 50;   // m amunt i avall
  var KM2_MIN = 1, MIN_VIST = 0.3, MIN_NEU = 0.1, MIG = 0.5;
  var LLINDAR = 10;      // cm: per sota no es diu quin hivern té més neu
  var PRIMER = 2021, PRIMER_DIA = '2021-11-15';     // abans, la XEMA és en mil·límetres i les lectures altes no són fiables
  var DIES_FOTO = 14, VELLA = 20, PAS = 3, ULTIM = 211;   // de l'1 de novembre al 31 de maig

  // =================== NUCLI (també per a .github/scripts/prova_evolucio.js) ===================
  // Suma per zona i altitud. F: la graella del mapa; val: el gruix pintat (cm). Els núvols no compten.
  // Torna {zona: [{km2, vist, neu, g}]}, amb vist i neu entre 0 i 1, i g la mitjana (cm) on el mapa dona neu, o null
  function perAltitud(F, val, grups) {
    var n = ALTITUDS.length, a = new Float64Array(16 * n), v = a.slice(), m = a.slice(), s = a.slice();
    var c = Math.pow((F.l[1][1] - F.l[0][1]) / F.w * 111.32, 2);
    for (var y = 0, i = 0; y < F.h; y++) {
      var w = c * Math.pow(Math.cos(F.lat[y] * Math.PI / 180), 2);
      for (var x = 0; x < F.w; x++, i++) {
        var inf = F.inf[i]; if (!inf) { continue; }
        var q = Math.round((F.alt[i] - ALTITUDS[0]) / 300); if (q < 0 || q >= n || Math.abs(F.alt[i] - ALTITUDS[q]) > FRANJA) { continue; }
        var k = (inf & 15) * n + q; a[k] += w;
        if ((inf >> 4 & 3) === 3) { continue; }
        v[k] += w; if (val[i]) { m[k] += w; s[k] += w * val[i]; }
      }
    }
    return grups.map(function (g) {
      return ALTITUDS.map(function (_, q) {
        var A = 0, V = 0, M = 0, S = 0;
        for (var z = g[0]; z <= g[1]; z++) { var k = z * n + q; A += a[k]; V += v[k]; M += m[k]; S += s[k]; }
        return { km2: A, vist: A ? V / A : 0, neu: V ? M / V : 0, g: M ? S / M : null };
      });
    });
  }
  // Què s'escriu a cada casella: 'poc' (gairebé no hi ha terreny), 'nuvol', 'sense' o 'neu'
  function mena(x) { return x.km2 < KM2_MIN ? 'poc' : x.vist < MIN_VIST ? 'nuvol' : x.neu < MIN_NEU ? 'sense' : 'neu'; }

  function mou(d, n) { return new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10); }
  function entre(a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 864e5); }
  function temporada(d) { return Number(d.slice(0, 4)) - (Number(d.slice(5, 7)) < 8 ? 1 : 0); }
  function elMateixDia(d, any) {   // el 29 de febrer, als anys que no n'hi ha, és el 28
    var md = d.slice(5), y = any + (Number(md.slice(0, 2)) < 8 ? 1 : 0);
    return y + '-' + (md === '02-29' && (y % 4 || (y % 100 === 0 && y % 400)) ? '02-28' : md);
  }
  // Gruix d'un punt en un dia passat, com el pinta el mapa. P: {lat, lon, alt, nord, q (patró)}; H: historial de la temporada;
  // fotos: [{d, vist, ara}] per data; ara: la imatge del mapa d'avui, que té una data exacta i no una finestra de 14 dies
  function creaCalcul(N, V) {
    var ajustos = {}, guanys = {};
    return function (P, H, fotos, d) {
      if (d < PRIMER_DIA) { return null; }
      if (!(d in ajustos)) {
        var k = entre(H.inici, d), l = {};
        [H.est, H.fr || {}].forEach(function (E) { Object.keys(E).forEach(function (c) { if (V.est[c] && E[c].g[k] != null) { l[c] = E[c].g[k]; } }); });
        ajustos[d] = { l: l, aj: N.ajusta6(V, l, d) };
      }
      var a = ajustos[d], f = null, G = null; if (!a.aj) { return null; }
      fotos.forEach(function (x) { if (x.d <= d) { f = x; } });
      if (f && entre(f.d, d) <= VELLA && !f.vist) {
        var des = f.ara ? f.d : mou(f.d, -DIES_FOTO), clau = des + d;
        if (!(clau in guanys)) { guanys[clau] = N.guany6(V, N.guanys(a.l, H, des, d)); }
        G = guanys[clau];
      }
      return N.punt6(a.aj, { lat: P.lat, lon: P.lon, alt: P.alt, nord: P.nord, p: P.q.p, r: P.q.r, t: P.q.t }, G).g;
    };
  }
  // Més, menys o semblant: quants dels altres hiverns en tenien menys (mes), més (menys) o gairebé igual
  function compara(g, altres) {
    var r = { n: 0, mes: 0, menys: 0 };
    altres.forEach(function (x) { if (x == null) { return; } r.n++; if (g - x >= LLINDAR) { r.mes++; } else if (x - g >= LLINDAR) { r.menys++; } });
    return r;
  }
  var nucli = { ALTITUDS: ALTITUDS, LLINDAR: LLINDAR, perAltitud: perAltitud, mena: mena, elMateixDia: elMateixDia, creaCalcul: creaCalcul, compara: compara };
  if (typeof module !== 'undefined' && module.exports) { module.exports = nucli; return; }

  // =================== TEXTOS ===================
  var LG = (document.documentElement.lang || 'ca').slice(0, 2), T = {
    ca: { a: 'De mitjana on n\'hi ha, comptant també la neu que el satèl·lit encara no veia. ', marge: 'A sota, el marge: hi cauen 8 de cada 10 mesures.', segons: 'A sota, de la zona que en té menys a la que en té més. El marge és a «Per zones».', dea: 'de {0} a {1}', zones: 'Per zones', zona: 'Zona', entre: 'entre {0} i {1}', menys10: 'menys de 10\u00a0cm', menys5: 'menys de 5\u00a0cm', uns: 'uns {0}\u00a0cm', sense: 'quasi sense neu', nuvol: 'núvols', poc: '–',
      nota: 'A cada altitud es compten 50\u00a0m amunt i avall. A les carenes on el vent s\'emporta la neu n\'hi ha menys de la que surt aquí.', trossos: '* Només n\'hi ha a menys de la meitat del terreny.', guio: '– Gairebé no hi ha terreny tan amunt.', com: 'Com es calcula',
      boto: 'Com ha evolucionat', torna: 'Torna al punt', titol: 'Gruix estimat a {0}\u00a0m', ara: 'Ara', aquell: 'El {0}', hiverns: 'Calculant els altres hiverns…',
      el: 'El mateix dia dels altres {0} hiverns n\'hi havia ', menys: 'menys en\u00a0{0}', mes: 'més en\u00a0{0}', semblant: 'més o menys igual en\u00a0{0}', i: ' i ', tots_menys: 'En els altres {0} hiverns, el mateix dia, sempre n\'hi havia menys.', tots_mes: 'En els altres {0} hiverns, el mateix dia, sempre n\'hi havia més.', tots_igual: 'En els altres {0} hiverns, el mateix dia, n\'hi havia més o menys igual.', aquest: 'Aquest hivern', arrossega: 'Llisca pel gràfic per veure un altre dia. Toca un hivern per ressaltar-lo.',
      peu: 'És una estimació, no una mesura. La franja blava és el marge: hi cauen 8 de cada 10 mesures.', plec: 'Com es comparen els hiverns', metode: 'Tots els hiverns es calculen igual. Si la diferència és de menys de 10\u00a0cm, no la comptem. No hi ha hiverns d\'abans del 2021-22 perquè les lectures no són comparables.',
      ko: 'Ara no es pot calcular l\'evolució. Torna-ho a provar.', torna_ho: 'Torna-ho a provar', falta: 'Els altres hiverns no s\'han pogut baixar.', algun: 'Hi falta algun hivern que no s\'ha pogut baixar.', graf: 'Gruix de neu estimat, dia a dia, de novembre a maig', cm: 'cm', sd: 'sense dada',
      mesos: ['nov.', 'des.', 'gen.', 'febr.', 'març', 'abr.', 'maig'] },
    es: { a: 'De media donde hay, contando también la nieve que el satélite aún no veía. ', marge: 'Debajo, el margen: ahí caen 8 de cada 10 medidas.', segons: 'Debajo, de la zona que menos tiene a la que más. El margen está en «Por zonas».', dea: 'de {0} a {1}', zones: 'Por zonas', zona: 'Zona', entre: 'entre {0} y {1}', menys10: 'menos de 10\u00a0cm', menys5: 'menos de 5\u00a0cm', uns: 'unos {0}\u00a0cm', sense: 'casi sin nieve', nuvol: 'nubes', poc: '–',
      nota: 'En cada altitud se cuentan 50\u00a0m arriba y abajo. En las crestas donde el viento se lleva la nieve hay menos de la que sale aquí.', trossos: '* Solo hay en menos de la mitad del terreno.', guio: '– Casi no hay terreno a esa altitud.', com: 'Cómo se calcula',
      boto: 'Cómo ha evolucionado', torna: 'Volver al punto', titol: 'Espesor estimado a {0}\u00a0m', ara: 'Ahora', aquell: 'El {0}', hiverns: 'Calculando los otros inviernos…',
      el: 'El mismo día de los otros {0} inviernos había ', menys: 'menos en\u00a0{0}', mes: 'más en\u00a0{0}', semblant: 'más o menos igual en\u00a0{0}', i: ' y ', tots_menys: 'En los otros {0} inviernos, el mismo día, siempre había menos.', tots_mes: 'En los otros {0} inviernos, el mismo día, siempre había más.', tots_igual: 'En los otros {0} inviernos, el mismo día, había más o menos igual.', aquest: 'Este invierno', arrossega: 'Desliza por el gráfico para ver otro día. Toca un invierno para resaltarlo.',
      peu: 'Es una estimación, no una medida. La franja azul es el margen: ahí caen 8 de cada 10 medidas.', plec: 'Cómo se comparan los inviernos', metode: 'Todos los inviernos se calculan igual. Si la diferencia es de menos de 10\u00a0cm, no la contamos. No hay inviernos anteriores a 2021-22 porque las lecturas no son comparables.',
      ko: 'Ahora no se puede calcular la evolución.', torna_ho: 'Volver a intentarlo', falta: 'No se han podido descargar los otros inviernos.', algun: 'Falta algún invierno que no se ha podido descargar.', graf: 'Espesor de nieve estimado, día a día, de noviembre a mayo', cm: 'cm', sd: 'sin dato',
      mesos: ['nov.', 'dic.', 'ene.', 'feb.', 'mar.', 'abr.', 'may.'] },
    en: { a: 'Average where there is snow, including snow the satellite had not seen yet. ', marge: 'Below, the margin: 8 out of 10 measurements fall inside it.', segons: 'Below, from the zone with the least to the zone with the most. The margin is under “By zone”.', dea: '{0} to {1}', zones: 'By zone', zona: 'Zone', entre: '{0} to {1}', menys10: 'under 10\u00a0cm', menys5: 'under 5\u00a0cm', uns: 'about {0}\u00a0cm', sense: 'almost no snow', nuvol: 'clouds', poc: '–',
      nota: 'Each altitude covers 50\u00a0m above and below. On ridges where the wind blows the snow away there is less than shown here.', trossos: '* Snow on less than half of the terrain.', guio: '– Almost no terrain that high.', com: 'How it works',
      boto: 'How it has changed', torna: 'Back to the point', titol: 'Estimated depth at {0}\u00a0m', ara: 'Now', aquell: 'On {0}', hiverns: 'Calculating the other winters…',
      el: 'On the same date in the other {0} winters there was ', menys: 'less in\u00a0{0}', mes: 'more in\u00a0{0}', semblant: 'about the same in\u00a0{0}', i: ' and ', tots_menys: 'On the same date, the other {0} winters all had less.', tots_mes: 'On the same date, the other {0} winters all had more.', tots_igual: 'On the same date, the other {0} winters all had about the same.', aquest: 'This winter', arrossega: 'Slide along the chart to see another day. Tap a winter to highlight it.',
      peu: 'This is an estimate, not a measurement. The blue band is the margin: 8 out of 10 measurements fall inside it.', plec: 'How the winters are compared', metode: 'Every winter is calculated the same way. We don\'t count differences under 10\u00a0cm. There are no winters before 2021-22 because the readings are not comparable.',
      ko: 'The history can\'t be calculated right now.', torna_ho: 'Try again', falta: 'The other winters could not be downloaded.', algun: 'Some winters are missing because they could not be downloaded.', graf: 'Estimated snow depth, day by day, from November to May', cm: 'cm', sd: 'no data',
      mesos: ['Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May'] }
  };
  T = T[LG] || T.ca;
  if (LG === 'ca') { T.ko = 'Ara no es pot calcular l\'evolució.'; }
  function t(k) { var a = arguments; return T[k].replace(/\{(\d)\}/g, function (_, i) { return a[Number(i) + 1]; }); }
  function nf(x) { return Math.round(x).toLocaleString('ca-ES'); }
  function net(s) { return String(s).replace(/[<>&"]/g, ''); }
  function rodo5(x) { return Math.round(x / 5) * 5; }
  function dia(iso) { var m = (Number(iso.slice(5, 7)) + 1) % 12; return Number(iso.slice(8)) + ' ' + T.mesos[m]; }   // novembre = 0
  function hivern(a) { return a + '-' + String(a + 1).slice(2); }
  function cm(g) { return g == null ? T.sd : g < 5 ? T.menys5 : g < 10 ? T.menys10 : nf(rodo5(g)) + '\u00a0cm'; }
  function pagina(h) { return 'com-funciona.html#' + h; }

  // =================== PER ALTITUD ===================
  // D: {res, base, zona (índex o -1), noms, extra ([nom, de, fins] o null)}. Va dins la caixa del gruix, sota la mitjana
  var obert = false;
  function casella(V, N, x, entreZones) {
    var m = mena(x); if (m !== 'neu') { return '<span class="ga-' + m + '">' + T[m] + '</span>'; }
    var i = entreZones || N.interval6(V, rodo5(x.g));   // arrodonit: dues caselles amb el mateix gruix tenen el mateix marge
    return '<b>' + (x.g < 10 ? '&lt;\u00a010\u00a0cm' : nf(rodo5(x.g)) + '\u00a0cm') + (x.neu < MIG ? '*' : '') + '</b><small>' + (i.de == null ? t('entre', nf(rodo5(i.p10)), nf(rodo5(i.p90))) : t('dea', nf(i.de), nf(i.a))) + '</small>';
  }
  function altituds(D) {
    var res = D.res, F = res.F, N = arrel.Gruix.nucli, b = D.base, grups = D.noms.map(function (_, i) { return [b + i, b + i]; }), noms = D.noms.slice();
    if (!res.alts) {
      if (D.extra) { grups.push([D.extra[1], D.extra[2]]); }
      res.alts = perAltitud(F, res.val, [[b, b + D.noms.length - 1]].concat(grups));
    }
    if (D.extra) { noms.push(D.extra[0]); }
    var tria = res.alts[D.zona + 1], tot = [].concat.apply([], res.alts);
    if (!tot.some(function (x) { return mena(x) === 'neu'; })) { return ''; }
    function te(l, f) { return l.some(function (r) { return r.some(f); }); }
    function notes(l) {
      return (te(l, function (x) { return mena(x) === 'neu' && x.neu < MIG; }) ? ' <span>' + T.trossos + '</span>' : '') + (te(l, function (x) { return mena(x) === 'poc'; }) ? ' <span>' + T.guio + '</span>' : '');
    }
    // Totes les zones catalanes alhora: el marge d'un punt hi fallaria massa (valida_hiverns.py, altituds.tot) i es diu entre quines zones es mou
    var alhora = D.zona < 0 && b === 1;
    function entreZones(q) {
      var l = res.alts.slice(1, 1 + D.noms.length).map(function (r) { return r[q]; }).filter(function (x) { return /neu|sense/.test(mena(x)); }).map(function (x) { return mena(x) === 'sense' ? 0 : rodo5(x.g); });
      return { de: Math.min.apply(null, l), a: Math.max.apply(null, l) };
    }
    var h = '<div class="ga" translate="no"><p class="ga-cap">' + T.a + (alhora ? T.segons : T.marge) + '</p><dl class="ga-tres">' + ALTITUDS.map(function (a, q) {
      return '<div><dt>' + nf(a) + '\u00a0m</dt><dd>' + casella(F.V, N, tria[q], alhora && mena(tria[q]) === 'neu' && entreZones(q)) + '</dd></div>';
    }).join('') + '</dl>';
    h += '<details class="plec ga-zones"' + (obert ? ' open' : '') + '><summary>' + T.zones + '</summary><table><thead><tr><th scope="col">' + T.zona + '</th>' + ALTITUDS.map(function (a) { return '<th scope="col">' + nf(a) + '\u00a0m</th>'; }).join('') + '</tr></thead><tbody>' +
      res.alts.slice(1).map(function (r, i) { return '<tr' + (i === D.zona ? ' class="ga-tria"' : '') + '><th scope="row">' + net(noms[i]) + '</th>' + r.map(function (x) { return '<td>' + casella(F.V, N, x) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>' +
      '<p>' + notes(res.alts.slice(1)).trim() + ' <span>' + T.nota + '</span> <a href="' + pagina('gruix-altituds') + '">' + T.com + '</a></p></details>';
    return h + (notes([tria]) ? '<p>' + notes([tria]).trim() + '</p>' : '') + '</div>';
  }
  document.addEventListener('toggle', function (ev) { var e = ev.target; if (e.classList && e.classList.contains('ga-zones') && e.isConnected) { obert = e.open; } }, true);

  // =================== EVOLUCIÓ D'UN PUNT ===================
  var memo = {}, calcul = null;
  function un(clau, fes) { return memo[clau] || (memo[clau] = fes().catch(function (e) { delete memo[clau]; throw e; })); }
  function json(u) { return un(u, function () { return fetch(u).then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); }); }); }
  function imatge(u) { return un(u, function () { return new Promise(function (ok, ko) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { ko(new Error(u)); }; i.src = u; }); }); }
  function mercY(lat) { return Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)); }
  function columna(im, x, y, h) {   // l'alfa o el vermell de h píxels d'una columna, sense llegir tota la imatge
    var c = document.createElement('canvas'); c.width = 1; c.height = h;
    var g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, x, y, 1, h, 0, 0, 1, h);
    return g.getImageData(0, 0, 1, h).data;
  }
  function pixel(l, mida, lat, lon) {
    return [Math.floor((lon - l[0][1]) / (l[1][1] - l[0][1]) * mida[0]), Math.floor((mercY(l[1][0]) - mercY(lat)) / (mercY(l[1][0]) - mercY(l[0][0])) * mida[1])];
  }
  // Què hi veia el mapa setmanal del satèl·lit, cada hivern acabat: {any: [{d, vist}]}
  function vistos(o) {
    return json('./dades/gruix/vist/index.json').then(function (ix) {
      var R = ix.regions[o.and ? 'and' : 'cat'], M = ix.T, p = pixel(R.limits, R.mida, o.lat, o.lon), nom = Math.floor(p[1] / M) + '_' + Math.floor(p[0] / M), n = 0, out = {};
      var tots = Object.keys(R.mapes).reduce(function (s, a) { return s + R.mapes[a].length; }, 0);
      return (R.peces.indexOf(nom) < 0 ? Promise.resolve(null) : imatge('./dades/gruix/vist/' + (o.and ? 'and' : 'cat') + '_' + nom + '.png?v=' + ix.signatura)).then(function (im) {
        var v = im && columna(im, p[0] % M, 0, tots * M);
        Object.keys(R.mapes).sort().forEach(function (a) { out[a] = R.mapes[a].map(function (d) { return { d: d, vist: !!v && v[(n++ * M + p[1] % M) * 4] > 127 }; }); });
        return out;
      });
    });
  }
  // L'hivern en curs encara no té peces: es miren els seus mapes setmanals, i des de la imatge del mapa d'ara, aquesta
  function vistosAra(o, any) {
    var base = o.and ? 'andorra/dades/' : './dades/';
    return json(base + 'timelapse/index.json').then(function (j) {
      var l = (j.temporades[any] || []).filter(function (x) { return x.f && !x.amaga; });
      return Promise.all(l.map(function (x) {
        return imatge(x.f.replace(/^dades\//, base)).then(function (im) { var p = pixel(j.limits, [im.naturalWidth, im.naturalHeight], o.lat, o.lon); return { d: x.d, vist: columna(im, p[0], p[1], 1)[3] > 40 }; });
      }));
    }).then(function (l) {
      if (o.im) { l = l.filter(function (x) { return x.d < o.im.data; }).concat({ d: o.im.data, vist: o.im.vist, ara: true }); }
      return l;
    });
  }
  // Un hivern sencer. passos: els dies que es calculen (comptats des de l'1 de novembre). Torna [cm o null] per dia, i undefined on no es calcula
  function serie(o, any, H, fotos, passos, viu) {
    var out = [], n = 0, i = 0;
    Object.keys(H.est).forEach(function (c) { n = Math.max(n, H.est[c].g.length); });
    function tros() {
      var fi = Date.now() + 14;
      for (; i < passos.length && Date.now() < fi; i++) { if (passos[i] < n) { out[passos[i]] = calcul(o, H, fotos, mou(H.inici, passos[i])); } }
      if (!viu()) { throw new Error('tancat'); }
      return i < passos.length ? new Promise(function (ok) { setTimeout(ok, 0); }).then(tros) : out;
    }
    return Promise.resolve().then(tros);
  }
  function calcula(o, viu, avanca) {   // avanca(hiverns): cada cop que n'hi ha un de nou
    calcul = calcul || creaCalcul(arrel.Gruix.nucli, o.V);
    var meu = temporada(o.d), darrer = temporada(new Date().toISOString().slice(0, 10)), S = {}, k0 = entre(meu + '-11-01', o.d);
    function posa(any) {
      var ini = any + '-11-01', k = entre(ini, elMateixDia(o.d, any)), l = [];
      for (var j = any === meu ? 0 : k % PAS; j <= ULTIM; j += any === meu ? 1 : PAS) { l.push(j); }
      return Promise.all([o.historia(any), S.vist]).then(function (r) { return (r[1][any] ? Promise.resolve(r[1][any]) : vistosAra(o, any)).then(function (f) { return serie(o, any, r[0], f, l, viu); }); })
        .then(function (v) { if (any === meu) { v[k0] = o.g; if (!o.passat) { v.length = k0 + 1; } } avanca({ any: any, k: k, v: v }); });
    }
    S.vist = vistos(o);
    return posa(meu).then(function () {
      var p = Promise.resolve(), falten = 0;
      for (var a = darrer; a >= PRIMER; a--) { if (a !== meu) { (function (x) { p = p.then(function () { return posa(x); }).catch(function (e) { if (!viu()) { throw e; } falten++; }); })(a); } }
      return p.then(function () { return falten; });
    });
  }

  function aProp(v, k) { for (var j = 0; j < PAS; j++) { if (v[k - j] != null) { return v[k - j]; } if (v[k + j] != null) { return v[k + j]; } } return null; }
  function frase(o, H) {
    var r = compara(o.g, H.filter(function (h) { return h.any !== temporada(o.d); }).map(function (h) { return h.v[h.k]; }));
    var s = (o.passat ? t('aquell', dia(o.d) + ' ' + o.d.slice(0, 4)) : T.ara) + ', ' + (o.g >= 10 ? t('uns', nf(rodo5(o.g))) : cm(o.g)) + '.';
    if (r.n < 2) { return s; }
    var l = [['menys', r.mes], ['mes', r.menys], ['semblant', r.n - r.mes - r.menys]].filter(function (x) { return x[1]; }).sort(function (a, b) { return b[1] - a[1]; });
    if (l.length === 1) { return s + ' ' + t({ menys: 'tots_menys', mes: 'tots_mes', semblant: 'tots_igual' }[l[0][0]], r.n); }
    l = l.map(function (x) { return t(x[0], x[1]); });
    return s + ' ' + t('el', r.n) + l.slice(0, -1).join(', ') + T.i + l[l.length - 1] + '.';
  }
  function munta(el, o, torna, encaixa) {   // encaixa(): la fitxa ha canviat d'alçada
    var viu = true, H = [], meu = temporada(o.d), kSel = entre(meu + '-11-01', o.d), ressalta = null, V = o.V, N = arrel.Gruix.nucli, acabat = false, W = 0, alt = o.alcada < 560 && !o.full ? 138 : 172;   // als mapes baixos, més petit, perquè hi càpiguen els sis hiverns
    el.className = 'punt-pop ge'; el.setAttribute('translate', 'no');
    el.innerHTML = '<button type="button" class="ge-torna"><span aria-hidden="true">←</span> ' + T.torna + '</button>' +
      '<div class="ge-cap"><b>' + t('titol', nf(o.z || o.alt)) + '</b> <a class="beta" href="' + pagina('gruix-hiverns') + '">BETA</a></div><p class="ge-frase" role="status">' + T.hiverns + '</p>' +
      '<div class="ge-graf" tabindex="0" role="slider" aria-label="' + T.graf + '" aria-valuemin="0" aria-valuemax="' + ULTIM + '"></div>' +
      '<div class="ge-dia"></div><div class="ge-hiverns"></div><p class="ge-nota">' + T.arrossega + '</p><p class="ge-peu">' + T.peu + '</p><details class="plec ge-peu"><summary>' + T.plec + '</summary><p>' + T.metode + ' <a href="' + pagina('gruix-hiverns') + '">' + T.com + '</a></p></details><p class="ge-peu">' + window.credit.text('xema smn mf s2') + '</p>';
    $('details').addEventListener('toggle', encaixa);
    function $(s) { return el.querySelector(s); }
    var graf = $('.ge-graf'), G = {};
    graf.style.minHeight = alt + 'px';
    function ordena() { return H.slice().sort(function (a, b) { return a.any === meu ? 1 : b.any === meu ? -1 : (a.any === ressalta) - (b.any === ressalta) || a.any - b.any; }); }
    function linia(h, f) {   // salta els dies que no es calculen; es talla on falten dades
      var p = '', dins = false; for (var k = 0; k < h.v.length; k++) { if (h.v[k] === undefined) { continue; } if (h.v[k] === null) { dins = false; continue; } p += (dins ? 'L' : 'M') + G.x(k).toFixed(1) + ' ' + G.y(f ? f(h.v[k]) : h.v[k]).toFixed(1); dins = true; } return p;
    }
    function franja(h) {
      var a = [], b = []; h.v.forEach(function (g, k) { if (g == null) { return; } var i = N.interval6(V, g); a.push(G.x(k).toFixed(1) + ' ' + G.y(i.p90).toFixed(1)); b.unshift(G.x(k).toFixed(1) + ' ' + G.y(i.p10).toFixed(1)); });
      return a.length > 1 ? '<path class="ge-marge" d="M' + a.concat(b).join('L') + 'Z"/>' : '';
    }
    function pinta() {
      W = Math.max(220, graf.clientWidth || 300); var hh = alt, e = 30, d = 6, dalt = 10, baix = 20, max = 40;
      H.forEach(function (h) { h.v.forEach(function (g) { if (g != null) { max = Math.max(max, h.any === meu ? N.interval6(V, g).p90 : g); } }); });
      var pas = max > 250 ? 100 : max > 100 ? 50 : max > 50 ? 25 : 10; max = Math.ceil(max / pas) * pas;
      G.x = function (k) { return e + k / ULTIM * (W - e - d); }; G.y = function (g) { return dalt + (1 - Math.min(g, max) / max) * (hh - dalt - baix); }; G.e = e; G.d = d;
      var s = '<svg viewBox="0 0 ' + W + ' ' + hh + '" width="' + W + '" height="' + hh + '" aria-hidden="true">', inicis = [0, 30, 61, 92, 120, 151, 181, 212];
      for (var g = 0; g <= max; g += pas) { s += '<line class="ge-reixa" x1="' + e + '" x2="' + (W - d) + '" y1="' + G.y(g) + '" y2="' + G.y(g) + '"/><text class="ge-t" x="' + (e - 5) + '" y="' + (G.y(g) + 4) + '" text-anchor="end">' + g + '</text>'; }
      T.mesos.forEach(function (m, i) { s += '<text class="ge-t" x="' + G.x((inicis[i] + inicis[i + 1]) / 2).toFixed(1) + '" y="' + (hh - 4) + '" text-anchor="middle">' + m + '</text>' + (i ? '<line class="ge-reixa" x1="' + G.x(inicis[i]).toFixed(1) + '" x2="' + G.x(inicis[i]).toFixed(1) + '" y1="' + G.y(0) + '" y2="' + (G.y(0) + 4) + '"/>' : ''); });
      s += '<text class="ge-t" x="' + (e + 4) + '" y="' + (dalt + 8) + '">cm</text>';
      ordena().forEach(function (h) { s += (h.any === meu ? franja(h) : '') + '<path class="ge-l' + (h.any === meu ? ' ge-meu' : h.any === ressalta ? ' ge-res' : '') + '" d="' + linia(h) + '"/>'; });
      graf.innerHTML = s + '<g class="ge-cursor"></g></svg>'; cursor();
    }
    function cursor() {
      var c = graf.querySelector('.ge-cursor'); if (!c) { return; }
      var x = G.x(kSel).toFixed(1), s = '<line x1="' + x + '" x2="' + x + '" y1="10" y2="' + G.y(0) + '"/>', quan = mou(meu + '-11-01', kSel), text = [];
      ordena().forEach(function (h) { var g = aProp(h.v, kSel); if (g != null && (h.any === meu || h.any === ressalta)) { s += '<circle class="' + (h.any === meu ? 'ge-meu' : 'ge-res') + '" cx="' + x + '" cy="' + G.y(g).toFixed(1) + '" r="4.5"/>'; } });
      c.innerHTML = s;
      $('.ge-dia').textContent = dia(quan);
      var files = [];
      for (var a = Math.max(meu, H.reduce(function (m, h) { return Math.max(m, h.any); }, 0)); a >= PRIMER; a--) { files.push(a); }
      $('.ge-hiverns').innerHTML = files.map(function (a) {
        var h = H.filter(function (q) { return q.any === a; })[0], g = h ? aProp(h.v, kSel) : null, v = !h && !acabat ? '…' : g == null ? '–' : cm(g).replace(T.menys5, '<\u00a05\u00a0cm').replace(T.menys10, '<\u00a010\u00a0cm').replace('<', '&lt;');
        text.push(hivern(a) + ': ' + (g == null ? T.sd : cm(g)));
        return a === meu ? '<div class="ge-h ge-h-meu"><span>' + hivern(a) + '</span><b>' + v + '</b></div>' : '<button type="button" class="ge-h" data-any="' + a + '" aria-pressed="' + (a === ressalta) + '"><span>' + hivern(a) + '</span><b>' + v + '</b></button>';
      }).join('');
      graf.setAttribute('aria-valuenow', kSel); graf.setAttribute('aria-valuetext', dia(quan).replace(/\.$/, '') + '. ' + text.join(', '));
    }
    function ves(k) { k = Math.max(0, Math.min(ULTIM, Math.round(k))); if (k !== kSel) { kSel = k; cursor(); } }
    function deX(ev) { var r = graf.getBoundingClientRect(); ves((ev.clientX - r.left - G.e) / (r.width - G.e - G.d) * ULTIM); }
    var agafat = false;
    graf.addEventListener('pointerdown', function (ev) { agafat = true; try { graf.setPointerCapture(ev.pointerId); } catch (e) {} if (H.length) { deX(ev); } });
    graf.addEventListener('pointermove', function (ev) { if (H.length && (agafat || ev.pointerType === 'mouse')) { deX(ev); } });
    ['pointerup', 'pointercancel'].forEach(function (x) { graf.addEventListener(x, function () { agafat = false; }); });
    graf.addEventListener('keydown', function (ev) {
      var p = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 30, PageDown: -30 }[ev.key]; if (!p || !H.length) { return; }
      ev.preventDefault(); ev.stopPropagation(); ves(kSel + p);
    });
    el.addEventListener('click', function (ev) {
      // Aquests botons desapareixen en prémer-los, i Leaflet, sense trobar-los, es pensa que han tocat el mapa i tanca la fitxa
      if (ev.target.closest('button')) { ev.stopPropagation(); }
      if (ev.target.closest('.ge-torna')) { viu = false; torna(); return; }
      if (ev.target.closest('.ge-refes')) { comenca(); return; }
      var b = ev.target.closest('[data-any]'); if (!b) { return; }
      var a = Number(b.getAttribute('data-any')); ressalta = ressalta === a ? null : a; pinta();
      var nou = el.querySelector('[data-any="' + a + '"]'); if (nou) { nou.focus({ preventScroll: true }); }
    });
    function segueix() { return viu && el.isConnected; }
    function comenca() {
      H = []; acabat = false; $('.ge-frase').textContent = T.hiverns; el.classList.add('ge-espera');
      // El gruix del punt, que al mòbil es calcula amb la graella sencera
      o.valor().then(function (v) { Object.keys(v).forEach(function (k) { o[k] = v[k]; }); return calcula(o, segueix, function (h) { if (!segueix()) { return; } H.push(h); pinta(); }); }).then(function (falten) {
        if (!segueix()) { return; }
        acabat = true; el.classList.remove('ge-espera'); cursor(); $('.ge-frase').textContent = H.length < 2 && falten ? T.falta : frase(o, H) + (falten ? ' ' + T.algun : '');
        $('.ge-frase').hidden = !$('.ge-frase').textContent; encaixa();
      }).catch(function (e) {
        if (!segueix()) { return; }
        if (arrel.console) { console.warn('gruix-evolucio', e); }
        el.classList.remove('ge-espera'); $('.ge-frase').innerHTML = T.ko + ' <button type="button" class="ge-refes">' + T.torna_ho + '</button>';
      });
    }
    if (arrel.ResizeObserver) { new ResizeObserver(function (_, ro) { if (!el.isConnected && !viu) { ro.disconnect(); return; } if (H.length && graf.clientWidth && Math.abs(graf.clientWidth - W) > 2) { pinta(); } }).observe(graf); }
    comenca();
  }

  // El botó de la fitxa del punt (gruix.js htmlPunt). La fitxa es canvia per l'evolució i s'hi torna: els nodes es guarden, amb els seus clics
  function boto(lat, lon, alt) { return '<button type="button" class="ge-obre" translate="no" data-ge="' + [lat, lon, Math.round(alt)] + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 20h18M4 15l5-5 4 3 7-8"/></svg>' + T.boto + '</button>'; }
  // Captura: Leaflet atura els clics de dins de la fitxa abans que arribin al document
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('[data-ge]'); if (!b) { return; }
    ev.stopPropagation(); ev.preventDefault();
    var q = b.getAttribute('data-ge').split(',').map(Number), o = arrel.Gruix.punt(q[0], q[1]); if (!o || !o.popup) { return; }
    if (q[2]) { o.z = q[2]; }   // l'altitud que ja diu la fitxa; o.alt és la de la graella del mapa, amb què es calcula
    var p = o.popup, cont = p.getElement().querySelector('.leaflet-popup-content'), vell = document.createElement('div'), mides = [p.options.maxWidth, p.options.minWidth, p.options.maxHeight, p.options.autoPanPaddingTopLeft], el = document.createElement('div');
    while (cont.firstChild) { vell.appendChild(cont.firstChild); }
    p.options.maxWidth = 380; p.options.minWidth = Math.max(220, Math.min(360, o.ample - 70));
    // A l'ordinador la fitxa va dins del mapa: si no hi cap sencera, es desplaça per dins i no perd el títol
    o.full = !!p.getElement().closest('.fa-pop-envol');
    if (!o.full) {
      p.options.maxHeight = Math.max(200, o.alcada - 70);
      // La fitxa de la zona, a l'esquerra del mapa, hi queda per sobre: el mapa es mou perquè no tapi aquesta, si hi ha prou lloc
      var zona = document.getElementById('fitxa-zona'), rz = zona && zona.getBoundingClientRect(), marge = rz && rz.width ? rz.right - p.getElement().closest('.leaflet-container').getBoundingClientRect().left + 10 : 0;
      if (marge > 0 && o.ample - marge > p.options.maxWidth + 60) { p.options.autoPanPaddingTopLeft = [marge, 16]; }
    }
    p.setContent(el);
    munta(el, o, function () { p.options.maxWidth = mides[0]; p.options.minWidth = mides[1]; p.options.maxHeight = mides[2]; p.options.autoPanPaddingTopLeft = mides[3]; p.setContent(vell); var x = vell.querySelector('[data-ge]'); if (x) { x.focus({ preventScroll: true }); } }, function () { if (el.isConnected) { p.update(); } });
    p.update(); el.querySelector('.ge-torna').focus({ preventScroll: true });
  }, true);

  var estil = document.createElement('link'); estil.rel = 'stylesheet'; estil.href = 'gruix-evolucio.css?v=1';
  var llest = new Promise(function (ok) { estil.onload = estil.onerror = ok; });
  document.head.appendChild(estil);
  arrel.GruixEvolucio = { nucli: nucli, altituds: altituds, boto: boto, llest: llest };
})(typeof window !== 'undefined' ? window : this);
